import type {
  BarBehavior,
  BarToggleableScrollBehavior,
  BarVisibility,
} from "@/lib/bar-axis-engine"
import type { EdgeDirection } from "@/lib/responsive-config"
import type { ScrollRetractConfig } from "@/lib/scroll-state-store"

type ActiveBarScrollMode = "retractable" | "minimizable" | "none"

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

interface BarVisibilityState {
  readonly retracted: boolean
  readonly hidden: boolean
  readonly minimized: boolean
}

export interface BarRevealState {
  readonly prevToggleable: boolean
  readonly prevOpen: boolean
  readonly active: boolean
  readonly signature: string
}

interface BarEffectiveRetractInput {
  readonly behavior: BarBehavior
  readonly scrollBehavior: BarToggleableScrollBehavior
  readonly effectiveOpen: boolean
  readonly retract: ScrollRetractConfig | undefined
  readonly minimizeConfig: ScrollRetractConfig
}

interface BarTrackDirectionInput {
  readonly trackDirection: boolean | undefined
  readonly tierUsesDirection: boolean
  readonly behavior: BarBehavior
  readonly scrollBehavior: BarToggleableScrollBehavior
  readonly effectiveOpen: boolean
  readonly revealActive: boolean
  readonly reopenedInRender: boolean
}

function resolveActiveBarScrollMode(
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

export function isBarToggleableReopen(
  prev: BarRevealState,
  toggleable: boolean,
  effectiveOpen: boolean,
): boolean {
  return toggleable && prev.prevToggleable && !prev.prevOpen && effectiveOpen
}

/**
 * Reconciles transient manual-reveal override state during render: activates
 * on genuine toggleable `open: false -> true`, clears when closed or on the
 * next discrete scroll, direction, threshold, or **Scroll Landmark**
 * transition, and preserves object identity when unchanged.
 */
export function reconcileBarRevealState(
  prev: BarRevealState,
  toggleable: boolean,
  effectiveOpen: boolean,
  scrollSignature: string,
): {
  readonly nextState: BarRevealState
  readonly changed: boolean
} {
  const reopenedInRender = isBarToggleableReopen(
    prev,
    toggleable,
    effectiveOpen,
  )
  const toggleableChangedInRender = prev.prevToggleable !== toggleable
  const openChangedInRender = prev.prevOpen !== effectiveOpen
  const manualRevealActive = !effectiveOpen
    ? false
    : reopenedInRender
      ? true
      : prev.active && prev.signature !== scrollSignature
        ? false
        : prev.active
  const nextRevealSignature =
    reopenedInRender ||
    (effectiveOpen && prev.active && prev.signature !== scrollSignature)
      ? scrollSignature
      : prev.signature
  const changed =
    toggleableChangedInRender ||
    openChangedInRender ||
    manualRevealActive !== prev.active ||
    nextRevealSignature !== prev.signature

  return {
    changed,
    nextState: changed
      ? {
          prevToggleable: toggleable,
          prevOpen: effectiveOpen,
          active: manualRevealActive,
          signature: nextRevealSignature,
        }
      : prev,
  }
}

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
