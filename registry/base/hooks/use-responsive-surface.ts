"use client"

import { use, useCallback, useMemo, useSyncExternalStore } from "react"

import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"
import { ResponsiveConfigContext } from "@/lib/responsive-config-context"
import {
  buildTransitionQueries,
  compileResponsiveTable,
  type Breakpoint,
  type CompiledBreakpointTable,
  type CompiledResponsiveTable,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
} from "@/lib/responsive-engine"

const EMPTY_TRANSITIONS: readonly string[] = Object.freeze([])

function noop(): void {}

export interface UseCompiledBreakpointValueOptions<TValue> {
  /** When true, skips all media-query subscriptions and returns `disabledValue` on both client and server. */
  readonly disabled?: boolean | undefined
  readonly disabledValue?: TValue | undefined
}

export function useCompiledBreakpointValue<TValue>(
  compiled: CompiledBreakpointTable<TValue, Readonly<Record<string, string>>>,
  options?: UseCompiledBreakpointValueOptions<TValue>,
): TValue {
  const config = use(ResponsiveConfigContext)
  const isDisabled =
    options?.disabled === true && options.disabledValue !== undefined
  const activeTransitions = isDisabled
    ? EMPTY_TRANSITIONS
    : compiled.transitions

  const transitionQueries = useMemo(
    () => buildTransitionQueries(activeTransitions, config.breakpoints),
    [activeTransitions, config.breakpoints],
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

  const disabledValue = options?.disabledValue

  const getSnapshot = useCallback((): TValue => {
    if (isDisabled) {
      return disabledValue as TValue
    }
    for (let i = transitionQueries.length - 1; i >= 0; i -= 1) {
      const entry = transitionQueries[i]
      if (entry !== undefined && getMediaQuerySnapshot(entry.query, false)) {
        const matched = compiled.table[entry.tier]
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
    return compiled.table[config.ssrBreakpoint] ?? compiled.table.base
  }, [compiled, config.ssrBreakpoint, disabledValue, isDisabled])

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

export function useCompiledResponsiveSurface<S extends string>(
  compiled: CompiledResponsiveTable<S, Readonly<Record<string, string>>>,
): ResolvedSurfaceVariant<S> {
  return useCompiledBreakpointValue(compiled)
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
  const config = use(ResponsiveConfigContext)

  const compiled = compileResponsiveTable<S, Readonly<Record<string, string>>>(
    input,
    nativeSurface,
    config,
  )

  return useCompiledResponsiveSurface(compiled)
}
