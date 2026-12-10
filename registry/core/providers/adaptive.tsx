"use client"

import { useState, type ReactNode } from "react"

import {
  useBreakpointValue,
  type Breakpoint,
} from "@/hooks/use-responsive-surface"

export interface AdaptiveOverlaySwapState {
  readonly swapPhase: "idle" | "withdrawing"
}

export type AdaptiveProps<TBreakpoint extends string = Breakpoint> = Readonly<
  Partial<Record<TBreakpoint, ReactNode>>
> & {
  /**
   * Optional overlay swap controller state (such as the object returned by
   * `useAdaptiveOverlay()`). While `overlay.swapPhase === "withdrawing"`,
   * `<Adaptive>` keeps the departing Breakpoint branch mounted for the 1
   * pre-paint withdrawal commit so `FloatingFocusManager` focus suppression
   * finishes before unmount, then swaps cleanly once `swapPhase` returns to
   * `"idle"`.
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
 * When `overlay` is provided, holds the departing Breakpoint branch during
 * `overlay.swapPhase === "withdrawing"` so live open Surface Swaps finish
 * pre-paint focus withdrawal cleanly.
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

  const [heldTier, setHeldTier] = useState<string | null>(resolvedTier)

  if (
    overlay !== undefined &&
    overlay.swapPhase !== "withdrawing" &&
    heldTier !== resolvedTier
  ) {
    setHeldTier(resolvedTier)
  }

  const activeTier =
    overlay !== undefined && overlay.swapPhase === "withdrawing"
      ? heldTier
      : resolvedTier

  return activeTier !== null && Object.hasOwn(branchRecord, activeTier)
    ? (branchRecord[activeTier] ?? null)
    : null
}
