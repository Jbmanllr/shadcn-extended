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
  buildTransitionQueries,
  compileResponsiveTable,
  type Breakpoint,
  type CompiledResponsiveTable,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
} from "@/lib/responsive-engine"

export { ResponsiveProvider, type ResponsiveProviderProps }

function noop(): void {}

/**
 * Subscribes to a pre-compiled `CompiledResponsiveTable` via a single
 * `useSyncExternalStore` call covering only `compiled.transitions`.
 */
export function useCompiledResponsiveSurface<S extends string>(
  compiled: CompiledResponsiveTable<S, Readonly<Record<string, string>>>,
): ResolvedSurfaceVariant<S> {
  const config = use(ResponsiveConfigContext)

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

  const getSnapshot = useCallback((): ResolvedSurfaceVariant<S> => {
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
    (): ResolvedSurfaceVariant<S> =>
      compiled.table[config.ssrBreakpoint] ?? compiled.table.base,
    [compiled, config.ssrBreakpoint],
  )

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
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
