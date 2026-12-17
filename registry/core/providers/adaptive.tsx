"use client"

import type { ReactNode } from "react"

import {
  useBreakpointTier,
  type Breakpoint,
} from "@/hooks/use-responsive-surface"

export interface AdaptiveOverlaySwapState {
  readonly renderBranch: (
    tier: string | null,
    branches: Readonly<Record<string, ReactNode>>,
  ) => ReactNode
}

export type AdaptiveProps<TBreakpoint extends string = Breakpoint> = Readonly<
  Partial<Record<TBreakpoint, ReactNode>>
> & {
  /**
   * Optional overlay swap controller state (such as the object returned by
   * `useAdaptiveOverlay()`). When the active Breakpoint branch changes while
   * the overlay is open or exiting, `<Adaptive>` delegates to
   * `overlay.renderBranch` to hold the departing branch and complete a 1-frame
   * pre-paint S1 withdrawal (`finalFocus: false` -> `data-adaptive-swapped`)
   * before swapping to the new branch.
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
 * When `overlay` is provided, delegates to `overlay.renderBranch` to
 * coordinate 1-frame pre-paint S1 withdrawal with `useAdaptiveOverlay()` so
 * live open Surface Swaps finish focus withdrawal cleanly before unmount.
 */
export function Adaptive<TBreakpoint extends string = Breakpoint>(
  props: AdaptiveProps<NoInfer<TBreakpoint>>,
): ReactNode {
  const { overlay, ...branchProps } = props
  const branchRecord = branchProps as Readonly<Record<string, ReactNode>>
  const resolvedTier = useBreakpointTier<TBreakpoint>(branchRecord)

  if (overlay) {
    return overlay.renderBranch(resolvedTier, branchRecord)
  }
  return resolvedTier !== null && Object.hasOwn(branchRecord, resolvedTier)
    ? (branchRecord[resolvedTier] ?? null)
    : null
}
