import type {
  BarBehavior,
  BarToggleableScrollBehavior,
  BarVisibility,
} from "@/lib/bar-axis-engine"
import type { EdgeDirection } from "@/lib/responsive-config"
import type { ScrollRetractConfig } from "@/lib/scroll-state-store"

export type ActiveBarScrollMode = "retractable" | "minimizable" | "none"

export interface BarVisibilityInput {
  readonly edge: EdgeDirection
  readonly behavior: BarBehavior
  readonly scrollBehavior: BarToggleableScrollBehavior
  readonly effectiveOpen: boolean
  readonly visibility: BarVisibility
  readonly scrollRetracted: boolean
  readonly manualRevealActive: boolean
  readonly effectiveLocked: boolean
  readonly keyboardHidden: boolean
}

export interface BarVisibilityState {
  readonly retracted: boolean
  readonly hidden: boolean
  readonly minimized: boolean
}

export interface BarRevealState {
  readonly prevOpen: boolean
  readonly active: boolean
  readonly signature: string
}

export interface BarEffectiveRetractInput {
  readonly behavior: BarBehavior
  readonly scrollBehavior: BarToggleableScrollBehavior
  readonly effectiveOpen: boolean
  readonly retract: ScrollRetractConfig | undefined
  readonly minimizeConfig: ScrollRetractConfig
}

export interface BarTrackDirectionInput {
  readonly trackDirection: boolean | undefined
  readonly tierUsesDirection: boolean
  readonly behavior: BarBehavior
  readonly scrollBehavior: BarToggleableScrollBehavior
  readonly effectiveOpen: boolean
  readonly revealActive: boolean
  readonly reopenedInRender: boolean
}

/**
 * Resolves the active scroll-driven **Bar Behavior** (`"retractable"`,
 * `"minimizable"`, or `"none"`), activating `toggleable` `scrollBehavior`
 * strictly while the bar is open.
 */
export function resolveActiveBarScrollMode(
  behavior: BarBehavior,
  scrollBehavior: BarToggleableScrollBehavior,
  effectiveOpen: boolean,
): ActiveBarScrollMode {
  if (behavior === "retractable" || behavior === "minimizable") {
    return behavior
  }
  if (
    behavior === "toggleable" &&
    effectiveOpen &&
    (scrollBehavior === "retractable" || scrollBehavior === "minimizable")
  ) {
    return scrollBehavior
  }
  return "none"
}

/**
 * Derives the `useScrollState` `retract` option from active **Bar Behavior**
 * and disclosure state.
 */
export function resolveBarEffectiveRetract(
  params: BarEffectiveRetractInput,
): boolean | ScrollRetractConfig {
  const scrollMode = resolveActiveBarScrollMode(
    params.behavior,
    params.scrollBehavior,
    params.effectiveOpen,
  )
  if (scrollMode === "retractable") {
    return params.retract ?? true
  }
  if (scrollMode === "minimizable") {
    return params.minimizeConfig
  }
  return false
}

/**
 * Resolves whether directional scroll tracking must stay active for visual
 * axes or transient manual-reveal clearance on dynamic scroll modes.
 */
export function resolveEffectiveTrackDirection(
  params: BarTrackDirectionInput,
): boolean {
  const hasDynamicRetractionOrMinimize =
    resolveActiveBarScrollMode(
      params.behavior,
      params.scrollBehavior,
      params.effectiveOpen,
    ) !== "none" || params.tierUsesDirection
  return (
    Boolean(params.trackDirection) ||
    params.tierUsesDirection ||
    ((params.revealActive || params.reopenedInRender) &&
      hasDynamicRetractionOrMinimize)
  )
}

/**
 * Reconciles transient manual-reveal override state during render: activates
 * on `open: false -> true`, clears automatically on the next discrete scroll,
 * direction, threshold, or **Scroll Landmark** transition, and preserves
 * object identity when unchanged.
 */
export function reconcileBarRevealState(
  prev: BarRevealState,
  effectiveOpen: boolean,
  scrollSignature: string,
): {
  readonly nextState: BarRevealState
  readonly changed: boolean
} {
  const reopenedInRender = !prev.prevOpen && effectiveOpen
  const openChangedInRender = prev.prevOpen !== effectiveOpen
  const manualRevealActive = reopenedInRender
    ? true
    : prev.active && prev.signature !== scrollSignature
      ? false
      : prev.active
  const nextRevealSignature =
    reopenedInRender || (prev.active && prev.signature !== scrollSignature)
      ? scrollSignature
      : prev.signature
  const changed =
    openChangedInRender ||
    manualRevealActive !== prev.active ||
    nextRevealSignature !== prev.signature

  return {
    changed,
    nextState: changed
      ? {
          prevOpen: effectiveOpen,
          active: manualRevealActive,
          signature: nextRevealSignature,
        }
      : prev,
  }
}

/**
 * Pure **Bar Behavior** visibility state machine combining open disclosure,
 * resolved `visibility` axis, scroll retraction, transient manual reveal,
 * **Retraction Lock**, and bottom-edge virtual-keyboard hiding.
 */
export function resolveBarVisibilityState(
  params: BarVisibilityInput,
): BarVisibilityState {
  const scrollMode = resolveActiveBarScrollMode(
    params.behavior,
    params.scrollBehavior,
    params.effectiveOpen,
  )

  let rawRetracted = false
  if (params.effectiveOpen) {
    if (params.visibility === "retracted") {
      rawRetracted = !params.manualRevealActive
    } else if (params.visibility === "auto") {
      rawRetracted = scrollMode === "retractable" && params.scrollRetracted
    }
  }

  let rawMinimized = false
  if (params.effectiveOpen && params.edge === "bottom") {
    if (params.visibility === "minimized") {
      rawMinimized = !params.manualRevealActive
    } else if (params.visibility === "auto") {
      rawMinimized = scrollMode === "minimizable" && params.scrollRetracted
    }
  }

  const retracted = rawRetracted && !params.effectiveLocked
  const hidden = !params.effectiveOpen || retracted || params.keyboardHidden
  const minimized = !hidden && rawMinimized && !params.effectiveLocked

  return { retracted, hidden, minimized }
}
