"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from "react"

import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"
import {
  responsiveConfig,
  type DefaultResponsiveInput,
  type ResponsiveConfig,
} from "@/lib/responsive-config"
import {
  buildTransitionQueries,
  compileBreakpointTierTable,
  compileResponsiveTable,
  type Breakpoint,
  type BreakpointValueMap,
  type CompiledBreakpointTable,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
} from "@/lib/responsive-engine"

export type { Breakpoint, BreakpointValueMap }

export type AnyResponsiveConfig = ResponsiveConfig<
  Readonly<Record<string, string>>
>

export interface ResponsiveBreakpointConfig {
  readonly breakpoints: Readonly<Record<string, string>>
  readonly ssrBreakpoint: string
  readonly overriddenBreakpoints?: ReadonlySet<string> | undefined
}

export type ResponsiveDefaultEdge = ResponsiveConfig["defaultEdge"]

const EMPTY_TRANSITIONS: readonly string[] = /*#__PURE__*/ Object.freeze([])

const EMPTY_OVERRIDDEN_BREAKPOINTS: ReadonlySet<string> =
  /*#__PURE__*/ new Set<string>()

const DEFAULT_BREAKPOINT_CONFIG: ResponsiveBreakpointConfig =
  /*#__PURE__*/ Object.freeze({
    breakpoints: responsiveConfig.breakpoints,
    ssrBreakpoint: responsiveConfig.ssrBreakpoint,
    overriddenBreakpoints: EMPTY_OVERRIDDEN_BREAKPOINTS,
  })

/**
 * React context holding the active responsive configuration.
 * Defaults directly to `responsiveConfig` so zero root Provider is required.
 */
export const ResponsiveConfigContext =
  /*#__PURE__*/ createContext<AnyResponsiveConfig>(responsiveConfig)

/**
 * Narrow internal context carrying only Breakpoint definitions and SSR tier,
 * isolating Breakpoint consumers from unrelated `defaultResponsive` or
 * `defaultEdge` updates on `ResponsiveProvider`.
 */
export const ResponsiveBreakpointConfigContext =
  /*#__PURE__*/ createContext<ResponsiveBreakpointConfig>(
    DEFAULT_BREAKPOINT_CONFIG,
  )

/**
 * Narrow internal context carrying only default Edge Directions (`drawer`, `sheet`),
 * isolating edge-only consumers from `defaultResponsive` and Breakpoint updates.
 */
export const ResponsiveDefaultEdgeContext =
  /*#__PURE__*/ createContext<ResponsiveDefaultEdge>(
    responsiveConfig.defaultEdge,
  )

/**
 * Narrow internal context carrying only `defaultResponsive`, read conditionally
 * by `useResponsiveSurface` only when the caller omits an explicit `responsive` map.
 */
export const ResponsiveDefaultResponsiveContext = /*#__PURE__*/ createContext<
  DefaultResponsiveInput<string>
>(responsiveConfig.defaultResponsive)

export function useResponsiveConfig(): AnyResponsiveConfig {
  return use(ResponsiveConfigContext)
}

export function useResponsiveBreakpointConfig(): ResponsiveBreakpointConfig {
  return use(ResponsiveBreakpointConfigContext)
}

export function useResponsiveDefaultEdge(): ResponsiveDefaultEdge {
  return use(ResponsiveDefaultEdgeContext)
}

function noop(): void {}

interface BreakpointSubscriptionGate {
  readonly isSuspended: () => boolean
  readonly subscribe: (onChange: () => void) => () => void
  readonly read: <T>(live: () => T) => T
  readonly seed: <T>(value: T) => T
}

export interface UseCompiledBreakpointValueOptions<TValue> {
  /** When true, skips all media-query subscriptions and returns `disabledValue` on both client and server. */
  readonly disabled?: boolean | undefined
  readonly disabledValue?: TValue | undefined
  /** Optional pre-read Breakpoint/SSR config so callers already holding it avoid a duplicate context read. */
  readonly breakpointConfig?: ResponsiveBreakpointConfig | undefined
  /** Optional external subscription gate that lazily suspends/resumes listeners without re-rendering on mount. */
  readonly gate?: BreakpointSubscriptionGate | undefined
}

export function useCompiledBreakpointValue<TValue>(
  compiled: CompiledBreakpointTable<TValue, Readonly<Record<string, string>>>,
  options?: UseCompiledBreakpointValueOptions<TValue>,
): TValue {
  const breakpointConfig =
    options?.breakpointConfig ?? use(ResponsiveBreakpointConfigContext)
  const gate = options?.gate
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
      buildTransitionQueries(
        activeTransitions,
        breakpointConfig.breakpoints,
        breakpointConfig.overriddenBreakpoints,
      ),
    [
      activeTransitions,
      breakpointConfig.breakpoints,
      breakpointConfig.overriddenBreakpoints,
    ],
  )

  const subscribe = useCallback(
    (onStoreChange: () => void): (() => void) => {
      if (transitionQueries.length === 0) {
        return noop
      }
      if (gate === undefined) {
        const unsubscribes = transitionQueries.map(({ query }) =>
          subscribeMediaQuery(query, onStoreChange),
        )
        return () => {
          for (const unsubscribe of unsubscribes) {
            unsubscribe()
          }
        }
      }

      let mediaUnsubs: Array<() => void> = []
      let suspended = false
      const detach = () => {
        for (const unsubscribe of mediaUnsubs) {
          unsubscribe()
        }
        mediaUnsubs = []
      }
      const sync = () => {
        if (gate.isSuspended()) {
          suspended = true
          detach()
          return
        }
        if (mediaUnsubs.length === 0) {
          mediaUnsubs = transitionQueries.map(({ query }) =>
            subscribeMediaQuery(query, onStoreChange),
          )
          if (suspended) {
            suspended = false
            onStoreChange()
          }
        }
      }
      sync()
      const unsubGate = gate.subscribe(sync)
      return () => {
        unsubGate()
        detach()
      }
    },
    [gate, transitionQueries],
  )

  const readLive = useCallback((): TValue => {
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

  const getSnapshot = useCallback(
    (): TValue => (gate !== undefined ? gate.read(readLive) : readLive()),
    [gate, readLive],
  )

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
    const value = matched !== undefined ? matched : compiled.table.base
    return gate !== undefined ? gate.seed(value) : value
  }, [
    breakpointConfig.ssrBreakpoint,
    compiled,
    disabledValue,
    gate,
    isDisabled,
  ])

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/**
 * Resolves the active Surface and Edge Direction for the current viewport via a
 * single `useSyncExternalStore` subscription covering only `compiled.transitions`.
 *
 * Resolves per-key viewport Breakpoints with precedence
 * `inner ResponsiveProvider > outer ResponsiveProvider > :root --breakpoint-* > static defaults`,
 * returns referentially stable frozen `ResolvedSurfaceVariant` snapshots on the
 * client, and returns deterministic `ssrBreakpoint` snapshots on the server.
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

  return useCompiledBreakpointValue(compiled, { breakpointConfig })
}

/**
 * Resolves the active Breakpoint for the current viewport via a single
 * `useSyncExternalStore` subscription across all configured Breakpoints in
 * `ResponsiveBreakpointConfigContext`, returning `"base"` below the lowest
 * named Breakpoint and deterministic `ssrBreakpoint` snapshots on the server.
 */
export function useBreakpoint<
  TBreakpoint extends string = Breakpoint,
>(): TBreakpoint {
  const breakpointConfig = use(ResponsiveBreakpointConfigContext)
  const compiled = compileBreakpointTierTable(
    undefined,
    breakpointConfig.breakpoints,
  )
  return useCompiledBreakpointValue(compiled, {
    breakpointConfig,
  }) as TBreakpoint
}

/**
 * Resolves a sparse Breakpoint-keyed map to the active winning configured
 * Breakpoint tier (or `null` below the lowest configured Breakpoint),
 * subscribing strictly to transition Breakpoints where the winning tier changes.
 *
 * Omitted or `undefined` entries inherit from the nearest lower configured
 * Breakpoint; explicit `null` or `false` entries count as configured tiers so
 * callers can intentionally stop Resolution Cascade inheritance.
 */
export function useBreakpointTier<TBreakpoint extends string = Breakpoint>(
  map: Readonly<Partial<Record<NoInfer<TBreakpoint>, unknown>>>,
): TBreakpoint | null {
  const breakpointConfig = use(ResponsiveBreakpointConfigContext)
  const compiled = compileBreakpointTierTable(map, breakpointConfig.breakpoints)
  return useCompiledBreakpointValue(compiled, {
    breakpointConfig,
  }) as TBreakpoint | null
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
  const activeTier = useBreakpointTier<TBreakpoint>(map)
  if (activeTier === null) {
    return undefined
  }
  const record: Readonly<Record<string, TValue | undefined>> = map
  return Object.hasOwn(record, activeTier) ? record[activeTier] : undefined
}
