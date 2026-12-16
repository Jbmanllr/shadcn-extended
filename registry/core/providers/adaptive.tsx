"use client"

import type { ReactElement, ReactNode } from "react"

import {
  useBreakpointValue,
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

  if (overlay) {
    return overlay.renderBranch(resolvedTier, branchRecord)
  }
  return resolvedTier !== null ? (branchRecord[resolvedTier] ?? null) : null
}

/**
 * Choose a live panel from the Surface the controller already committed.
 * The controller handles withdrawal before changing surface. No new
 * Breakpoint resolution or branch registration is needed as items move.
 */
Adaptive.Surface = function Surface({
  overlay,
  drawer,
  fallback,
}: {
  readonly overlay: { readonly surface: string }
  readonly drawer: ReactElement
  readonly fallback: ReactElement
}) {
  return overlay.surface === "drawer" ? drawer : fallback
}
