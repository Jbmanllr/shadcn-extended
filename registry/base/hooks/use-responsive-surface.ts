"use client"

import { use, useCallback, useMemo, useSyncExternalStore } from "react"

import {
  ResponsiveConfigContext,
  ResponsiveProvider,
  type ResponsiveProviderProps,
} from "@/components/ui/responsive-provider"
import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"
import {
  compileResponsiveTable,
  type Breakpoint,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
} from "@/lib/responsive-engine"

export { ResponsiveProvider, type ResponsiveProviderProps }

interface TransitionQuery {
  readonly tier: string
  readonly query: string
}

const EMPTY_TRANSITION_QUERIES: readonly TransitionQuery[] = Object.freeze([])

function noop(): void {}

function resolveBreakpointValue(
  tier: string,
  fallbackValue: string,
  rootStyle: CSSStyleDeclaration | null,
): string {
  if (rootStyle !== null) {
    const cssValue = rootStyle.getPropertyValue(`--breakpoint-${tier}`).trim()
    if (cssValue.length > 0) {
      return cssValue
    }
  }
  return fallbackValue
}

function buildTransitionQueries(
  transitions: readonly string[],
  breakpoints: Readonly<Record<string, string>>,
): readonly TransitionQuery[] {
  if (transitions.length === 0) {
    return EMPTY_TRANSITION_QUERIES
  }

  const rootStyle =
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    typeof window.getComputedStyle === "function"
      ? window.getComputedStyle(document.documentElement)
      : null

  return transitions.map((tier) => {
    const fallbackValue = breakpoints[tier] ?? "0px"
    const minWidth = resolveBreakpointValue(tier, fallbackValue, rootStyle)
    return {
      tier,
      query: `(min-width: ${minWidth})`,
    }
  })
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
  input: ResponsiveInput<S, TBreakpoint> | undefined,
  nativeSurface: S,
): ResolvedSurfaceVariant<S | "drawer"> {
  const config = use(ResponsiveConfigContext)

  const compiled = compileResponsiveTable<S, Readonly<Record<string, string>>>(
    input,
    nativeSurface,
    config,
  )

  const transitionQueries = useMemo(
    () => buildTransitionQueries(compiled.transitions, config.breakpoints),
    [compiled, config.breakpoints],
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

  const getSnapshot = useCallback((): ResolvedSurfaceVariant<S | "drawer"> => {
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
  }, [compiled, transitionQueries])

  const getServerSnapshot = useCallback(
    (): ResolvedSurfaceVariant<S | "drawer"> =>
      compiled.table[config.ssrBreakpoint] ?? compiled.table.base,
    [compiled, config.ssrBreakpoint],
  )

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
