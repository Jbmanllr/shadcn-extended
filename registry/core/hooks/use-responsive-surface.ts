"use client"

import { use, useCallback, useMemo, useSyncExternalStore } from "react"

import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"
import {
  ResponsiveBreakpointConfigContext,
  ResponsiveDefaultEdgeContext,
  ResponsiveDefaultResponsiveContext,
  type ResponsiveBreakpointConfig,
} from "@/lib/responsive-config-context"
import {
  buildTransitionQueries,
  compileBreakpointTierTable,
  compileResponsiveTable,
  type Breakpoint,
  type BreakpointValueMap,
  type CompiledBreakpointTable,
  type CompiledResponsiveTable,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
} from "@/lib/responsive-engine"

export type { Breakpoint, BreakpointValueMap }

const EMPTY_TRANSITIONS: readonly string[] = Object.freeze([])

function noop(): void {}

export interface UseCompiledBreakpointValueOptions<TValue> {
  /** When true, skips all media-query subscriptions and returns `disabledValue` on both client and server. */
  readonly disabled?: boolean | undefined
  readonly disabledValue?: TValue | undefined
  /** Optional pre-read Breakpoint/SSR config so callers already holding it avoid a duplicate context read. */
  readonly breakpointConfig?: ResponsiveBreakpointConfig | undefined
}

export function useCompiledBreakpointValue<TValue>(
  compiled: CompiledBreakpointTable<TValue, Readonly<Record<string, string>>>,
  options?: UseCompiledBreakpointValueOptions<TValue>,
): TValue {
  const breakpointConfig =
    options?.breakpointConfig ?? use(ResponsiveBreakpointConfigContext)
  const isDisabled =
    options !== undefined &&
    options.disabled === true &&
    "disabledValue" in options
  const disabledValue = isDisabled
    ? (options.disabledValue as TValue)
    : undefined
  const activeTransitions = isDisabled
    ? EMPTY_TRANSITIONS
    : compiled.transitions

  const transitionQueries = useMemo(
    () =>
      buildTransitionQueries(activeTransitions, breakpointConfig.breakpoints),
    [activeTransitions, breakpointConfig.breakpoints],
  )

  const subscribe = useCallback(
    (onStoreChange: () => void): (() => void) => {
      if (transitionQueries.length === 0) {
        return noop
      }

      const unsubscribes = transitionQueries.map(({ query }) =>
        subscribeMediaQuery(query, onStoreChange),
      )

      return () => {
        for (const unsubscribe of unsubscribes) {
          unsubscribe()
        }
      }
    },
    [transitionQueries],
  )

  const getSnapshot = useCallback((): TValue => {
    if (isDisabled) {
      return disabledValue as TValue
    }
    for (let i = transitionQueries.length - 1; i >= 0; i -= 1) {
      const entry = transitionQueries[i]
      if (entry !== undefined && getMediaQuerySnapshot(entry.query, false)) {
        const matched = Object.hasOwn(compiled.table, entry.tier)
          ? compiled.table[entry.tier]
          : undefined
        if (matched !== undefined) {
          return matched
        }
      }
    }
    return compiled.table.base
  }, [compiled, disabledValue, isDisabled, transitionQueries])

  const getServerSnapshot = useCallback((): TValue => {
    if (isDisabled) {
      return disabledValue as TValue
    }
    const matched = Object.hasOwn(
      compiled.table,
      breakpointConfig.ssrBreakpoint,
    )
      ? compiled.table[breakpointConfig.ssrBreakpoint]
      : undefined
    return matched !== undefined ? matched : compiled.table.base
  }, [breakpointConfig.ssrBreakpoint, compiled, disabledValue, isDisabled])

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

export function useCompiledResponsiveSurface<S extends string>(
  compiled: CompiledResponsiveTable<S, Readonly<Record<string, string>>>,
  options?: Pick<
    UseCompiledBreakpointValueOptions<ResolvedSurfaceVariant<S>>,
    "breakpointConfig"
  >,
): ResolvedSurfaceVariant<S> {
  return useCompiledBreakpointValue(compiled, options)
}

/**
 * Resolves the active Surface and Edge Direction for the current viewport via a
 * single `useSyncExternalStore` subscription covering only `compiled.transitions`.
 *
 * Reads Tailwind CSS v4 `--breakpoint-*` custom properties lazily from `:root`
 * with fallback to configured `rem` defaults, returns referentially stable frozen
 * `ResolvedSurfaceVariant` snapshots on the client, and returns deterministic
 * `ssrBreakpoint` snapshots on the server.
 */
export function useResponsiveSurface<
  S extends string,
  TBreakpoint extends string = Breakpoint,
>(
  input: ResponsiveInput<S, TBreakpoint>,
  nativeSurface: S,
): ResolvedSurfaceVariant<S | "drawer">
export function useResponsiveSurface<
  S extends string,
  TBreakpoint extends string = Breakpoint,
>(
  input: ResponsiveInput<S, TBreakpoint> | undefined,
  nativeSurface: S,
): ResolvedSurfaceVariant<S | "drawer" | "sheet">
export function useResponsiveSurface<
  S extends string,
  TBreakpoint extends string = Breakpoint,
>(
  input: ResponsiveInput<S, TBreakpoint> | undefined,
  nativeSurface: S,
): ResolvedSurfaceVariant<S | "drawer" | "sheet"> {
  const breakpointConfig = use(ResponsiveBreakpointConfigContext)
  const defaultEdge = use(ResponsiveDefaultEdgeContext)
  const defaultResponsive =
    input === undefined ? use(ResponsiveDefaultResponsiveContext) : undefined

  const compiled = compileResponsiveTable<S, Readonly<Record<string, string>>>(
    input,
    nativeSurface,
    {
      breakpoints: breakpointConfig.breakpoints,
      defaultEdge,
      defaultResponsive,
      ssrBreakpoint: breakpointConfig.ssrBreakpoint,
    },
  )

  return useCompiledResponsiveSurface(compiled, { breakpointConfig })
}

/**
 * Resolves a Breakpoint-keyed value map using the shared cached tier-name
 * Resolution Cascade table.
 *
 * Omitted or `undefined` tiers inherit from the nearest lower configured
 * Breakpoint; explicit `null` values are returned verbatim from that tier
 * upward; tiers below the lowest configured Breakpoint return `undefined`.
 */
export function useBreakpointValue<
  TValue,
  TBreakpoint extends string = Breakpoint,
>(
  map: BreakpointValueMap<TValue, NoInfer<TBreakpoint>> & {
    readonly base: TValue
  },
): TValue
export function useBreakpointValue<
  TValue,
  TBreakpoint extends string = Breakpoint,
>(map: BreakpointValueMap<TValue, NoInfer<TBreakpoint>>): TValue | undefined
export function useBreakpointValue<
  TValue,
  TBreakpoint extends string = Breakpoint,
>(map: BreakpointValueMap<TValue, NoInfer<TBreakpoint>>): TValue | undefined {
  const breakpointConfig = use(ResponsiveBreakpointConfigContext)
  const compiled = compileBreakpointTierTable(map, breakpointConfig.breakpoints)
  const activeTier = useCompiledBreakpointValue(compiled, { breakpointConfig })
  if (activeTier === null) {
    return undefined
  }
  const record: Readonly<Record<string, TValue | undefined>> = map
  return Object.hasOwn(record, activeTier) ? record[activeTier] : undefined
}
