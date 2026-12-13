"use client"

import { useState, type ReactElement, type ReactNode } from "react"

import {
  useBreakpointValue,
  type Breakpoint,
} from "@/hooks/use-responsive-surface"

export interface AdaptiveOverlaySwapState {
  readonly swapPhase: "idle" | "withdrawing"
  readonly renderBranch?: (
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

  if (overlay?.renderBranch) {
    return overlay.renderBranch(resolvedTier, branchRecord)
  }
  if (overlay) {
    return (
      <HeldBranch
        withdrawing={overlay.swapPhase === "withdrawing"}
        tier={resolvedTier}
        branches={branchRecord}
      />
    )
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
  readonly overlay: AdaptiveOverlaySwapState & { readonly surface: string }
  readonly drawer: ReactElement
  readonly fallback: ReactElement
}) {
  return overlay.surface === "drawer" ? drawer : fallback
}

function HeldBranch({
  withdrawing,
  tier,
  branches,
}: {
  withdrawing: boolean
  tier: string | null
  branches: Readonly<Record<string, ReactNode>>
}) {
  const [held, setHeld] = useState(tier)
  if (!withdrawing && held !== tier) setHeld(tier)
  return held !== null && Object.hasOwn(branches, held)
    ? (branches[held] ?? null)
    : null
}
