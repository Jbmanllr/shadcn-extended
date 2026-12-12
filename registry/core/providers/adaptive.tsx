"use client"

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react"

import {
  useBreakpointValue,
  type Breakpoint,
} from "@/hooks/use-responsive-surface"

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

export interface AdaptiveOverlaySwapState {
  readonly swapPhase: "idle" | "withdrawing"
  readonly hostGeneration?: number | undefined
  readonly isSwapActive?: boolean | undefined
  readonly registerBranchDriver?:
    ((hasDestination: boolean) => () => void) | undefined
  readonly requestBranchSwap?: (() => void) | undefined
}

export type AdaptiveProps<TBreakpoint extends string = Breakpoint> = Readonly<
  Partial<Record<TBreakpoint, ReactNode>>
> & {
  /**
   * Optional overlay swap controller state (such as the object returned by
   * `useAdaptiveOverlay()`). When the active Breakpoint branch changes while
   * the overlay is open or exiting, `<Adaptive>` holds the departing branch
   * and triggers a 1-frame pre-paint S1 withdrawal (`finalFocus: false` ->
   * `hostGeneration + 1`, `data-adaptive-swapped`) before swapping to the new
   * branch.
   */
  readonly overlay?: AdaptiveOverlaySwapState | undefined
  /** Disallowed: pass flat Breakpoint props (`base`, `sm`, `md`, `lg`, `xl`, `2xl`) instead of `children`. */
  readonly children?: never
}

/**
 * Stateless Breakpoint branch switcher following mobile-first Resolution
 * Cascade semantics with deterministic SSR snapshots and zero wrapper DOM
 * elements.
 *
 * Omitted or `undefined` Breakpoint props inherit from the nearest lower
 * configured Breakpoint; explicit `null` renders empty from that tier upward;
 * tiers below the lowest configured Breakpoint render `null`.
 *
 * When `overlay` is provided, coordinates 1-frame pre-paint S1 withdrawal with
 * `useAdaptiveOverlay()` (or holds the departing branch during legacy
 * `overlay.swapPhase === "withdrawing"`) so live open Surface Swaps finish
 * focus withdrawal cleanly before unmount.
 */
export function Adaptive<TBreakpoint extends string = Breakpoint>(
  props: AdaptiveProps<NoInfer<TBreakpoint>>,
): ReactNode {
  const { overlay, ...branchProps } = props
  const branchRecord = branchProps as Readonly<Record<string, ReactNode>>

  const tierKeyMap: Record<string, string> = {}
  for (const key of Object.keys(branchRecord)) {
    if (branchRecord[key] !== undefined) {
      tierKeyMap[key] = key
    }
  }

  const resolvedTier =
    useBreakpointValue<string, TBreakpoint>(
      tierKeyMap as Partial<Record<NoInfer<TBreakpoint>, string>>,
    ) ?? null

  const currentGen = overlay?.hostGeneration
  const [held, setHeld] = useState<{
    readonly tier: string | null
    readonly gen: number | undefined
  }>(() => ({ tier: resolvedTier, gen: currentGen }))

  const registerBranchDriver = overlay?.registerBranchDriver
  const hasDestination =
    resolvedTier !== null && branchRecord[resolvedTier] != null
  useIsomorphicLayoutEffect(() => {
    return registerBranchDriver?.(hasDestination)
  }, [hasDestination, registerBranchDriver])

  const requestBranchSwap = overlay?.requestBranchSwap
  const hasBranchDriver = requestBranchSwap !== undefined

  let activeTier: string | null
  if (overlay === undefined) {
    if (held.tier !== resolvedTier || held.gen !== undefined) {
      setHeld({ tier: resolvedTier, gen: undefined })
    }
    activeTier = resolvedTier
  } else if (!hasBranchDriver) {
    // Legacy minimal `{ swapPhase }` fallback
    if (
      overlay.swapPhase !== "withdrawing" &&
      (held.tier !== resolvedTier || held.gen !== currentGen)
    ) {
      setHeld({ tier: resolvedTier, gen: currentGen })
    }
    activeTier = overlay.swapPhase === "withdrawing" ? held.tier : resolvedTier
  } else if (held.tier === resolvedTier) {
    if (overlay.swapPhase === "idle" && held.gen !== currentGen) {
      setHeld({ tier: resolvedTier, gen: currentGen })
    }
    activeTier = resolvedTier
  } else {
    const canCommitNow =
      (!overlay.isSwapActive && overlay.swapPhase !== "withdrawing") ||
      (overlay.swapPhase === "idle" && currentGen !== held.gen)
    if (canCommitNow) {
      setHeld({ tier: resolvedTier, gen: currentGen })
      activeTier = resolvedTier
    } else {
      activeTier = held.tier
    }
  }

  const needsBranchSwap =
    hasBranchDriver &&
    held.tier !== resolvedTier &&
    overlay?.swapPhase === "idle" &&
    overlay?.isSwapActive === true &&
    currentGen === held.gen

  useIsomorphicLayoutEffect(() => {
    if (needsBranchSwap) {
      requestBranchSwap()
    }
  }, [needsBranchSwap, requestBranchSwap])

  return activeTier !== null && Object.hasOwn(branchRecord, activeTier)
    ? (branchRecord[activeTier] ?? null)
    : null
}
