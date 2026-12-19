"use client"

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react"
import { flushSync } from "react-dom"

import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"

interface UseBarHidingLifecycleOptions {
  /** Whether the bar surface is logically hidden (retracted, closed, or keyboard-hidden). */
  readonly hidden: boolean
  /** Ref to the inner animated element (`NavbarContent` or sibling `NavbarAccessory`) that receives `hidden`, `data-starting-style`, and `data-ending-style`. */
  readonly elementRef: RefObject<HTMLElement | null>
  /** Optional callback invoked when a show or hide transition completes. */
  readonly onTransitionComplete?: ((hidden: boolean) => void) | undefined
}

interface BarHidingDomProps {
  readonly hidden?: true
  readonly "data-starting-style"?: ""
  readonly "data-ending-style"?: ""
}

interface BarHidingLifecycleState {
  /** Whether the surface should apply its offscreen transform (hidden, starting entry, or ending exit). */
  readonly isOffscreen: boolean
  /** Frozen DOM attributes (`hidden`, `data-starting-style`, or `data-ending-style`) ready to spread onto `useRender`. */
  readonly hidingProps: BarHidingDomProps
}

type HidingPhase = "visible" | "hidden" | "starting" | "entering" | "ending"

interface InternalHidingState {
  readonly prevHidden: boolean
  readonly phase: HidingPhase
}

const EMPTY_HIDING_PROPS: BarHidingDomProps = Object.freeze({})
const HIDDEN_PROPS: BarHidingDomProps = Object.freeze({ hidden: true })
const STARTING_STYLE_PROPS: BarHidingDomProps = Object.freeze({
  "data-starting-style": "",
})
const ENDING_STYLE_PROPS: BarHidingDomProps = Object.freeze({
  "data-ending-style": "",
})

const FALLBACK_PADDING_MS = 80
// Maximum signed 32-bit timer delay in JS runtimes (avoids setTimeout overflow
// without truncating finite CSS transitions longer than 1.2s).
const MAX_FALLBACK_TIMEOUT_MS = 2_147_483_647

function noop(): void {}

function parseCssTimeToMs(raw: string): number {
  const trimmed = raw.trim().toLowerCase()
  if (trimmed.length === 0) {
    return 0
  }
  if (trimmed.endsWith("ms")) {
    const value = Number.parseFloat(trimmed.slice(0, -2))
    return Number.isFinite(value) && value > 0 ? value : 0
  }
  if (trimmed.endsWith("s")) {
    const value = Number.parseFloat(trimmed.slice(0, -1))
    return Number.isFinite(value) && value > 0 ? value * 1000 : 0
  }
  return 0
}

/**
 * Computes the effective CSS transition time (`duration + delay` in ms) for
 * the `transform` property from a computed style declaration. Returns `0` when
 * `transform` is not transitioned or has zero duration.
 */
function parseTransformTransitionMs(
  style: Pick<
    CSSStyleDeclaration,
    "transitionProperty" | "transitionDuration" | "transitionDelay"
  >,
): number {
  const properties = style.transitionProperty
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0)

  if (properties.length === 0 || properties.every((prop) => prop === "none")) {
    return 0
  }

  const durations = style.transitionDuration.split(",").map(parseCssTimeToMs)
  const delays = style.transitionDelay.split(",").map(parseCssTimeToMs)

  let maxMs = 0
  for (let i = 0; i < properties.length; i += 1) {
    const prop = properties[i]
    if (prop !== "transform" && prop !== "translate" && prop !== "all") {
      continue
    }
    const duration =
      durations.length > 0 ? (durations[i % durations.length] ?? 0) : 0
    const delay = delays.length > 0 ? (delays[i % delays.length] ?? 0) : 0
    const total = duration + delay
    if (total > maxMs) {
      maxMs = total
    }
  }
  return maxMs
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"

function prefersReducedMotion(): boolean {
  return getMediaQuerySnapshot(REDUCED_MOTION_QUERY, false)
}

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  return subscribeMediaQuery(REDUCED_MOTION_QUERY, onStoreChange)
}

function getReducedMotionServerSnapshot(): boolean {
  return false
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    getReducedMotionServerSnapshot,
  )
}

function getActiveFiniteTransformAnimations(el: HTMLElement): Animation[] {
  if (typeof el.getAnimations !== "function") {
    return []
  }
  return el.getAnimations().filter((anim) => {
    if (
      (!anim.pending && anim.playState !== "running") ||
      anim.playbackRate === 0
    ) {
      return false
    }
    const timing = anim.effect?.getTiming()
    if (timing?.duration === Infinity || timing?.iterations === Infinity) {
      return false
    }
    return (
      "transitionProperty" in anim &&
      (anim.transitionProperty === "transform" ||
        anim.transitionProperty === "translate")
    )
  })
}

/**
 * Waits for active finite `transform` CSS transitions on `el` to finish using
 * the Web Animations API (`el.getAnimations()` + `animation.finished`),
 * matching Base UI's `useAnimationsFinished` lifecycle.
 *
 * Unlike `addEventListener("transitionend")`, awaiting `animation.finished`
 * after one animation frame is immune to stale `transitionend` events queued
 * by an earlier transition (e.g., an `edgeOffset` or reveal transition ending
 * on the same frame an exit begins) and cleanly re-awaits replacement
 * transitions when interrupted mid-flight.
 */
function watchTransformTransition(
  el: HTMLElement | null,
  onSettled: () => void,
): () => void {
  let aborted = false
  let settled = false

  const finish = () => {
    if (aborted || settled) {
      return
    }
    settled = true
    onSettled()
  }

  const view =
    el?.ownerDocument?.defaultView ??
    (typeof window !== "undefined" ? window : null)
  const transformMs =
    el === null ||
    typeof view?.getComputedStyle !== "function" ||
    prefersReducedMotion()
      ? 0
      : parseTransformTransitionMs(view.getComputedStyle(el))
  if (el === null || transformMs <= 0) {
    const immediateTimer = setTimeout(finish, 0)
    return () => {
      aborted = true
      settled = true
      clearTimeout(immediateTimer)
    }
  }

  let fallbackTimer: ReturnType<typeof setTimeout> | null = null
  const clearFallbackTimer = () => {
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer)
      fallbackTimer = null
    }
  }

  const fallbackMs = Math.min(
    Math.ceil(transformMs) + FALLBACK_PADDING_MS,
    MAX_FALLBACK_TIMEOUT_MS,
  )
  fallbackTimer = setTimeout(finish, fallbackMs)

  if (
    typeof el.getAnimations === "function" &&
    typeof requestAnimationFrame === "function"
  ) {
    let activeRafId: number | null = null

    const awaitAnimations = () => {
      activeRafId = null
      if (aborted || settled) {
        return
      }
      const animations = getActiveFiniteTransformAnimations(el)
      if (animations.length === 0) {
        clearFallbackTimer()
        finish()
        return
      }
      // Confirmed finite WAAPI transitions own settlement via animation.finished.
      clearFallbackTimer()
      const recheckOrFinish = () => {
        if (aborted || settled) {
          return
        }
        const current = getActiveFiniteTransformAnimations(el)
        if (current.length > 0) {
          awaitAnimations()
          return
        }
        finish()
      }
      void Promise.all(animations.map((anim) => anim.finished.then(noop))).then(
        recheckOrFinish,
        recheckOrFinish,
      )
    }

    // Wait two animation frames before inspecting `getAnimations()`: in the HTML
    // rendering pipeline, rAF #1 runs at Step 10 before Step 11/12 recalculates
    // styles and starts the CSS transition for `data-ending-style` (especially in
    // WebKit when an earlier enter transition is finishing on the exact same
    // frame). By rAF #2, Frame 1's style recalculation and transition startup
    // have unconditionally committed.
    activeRafId = requestAnimationFrame(() => {
      if (aborted || settled) {
        return
      }
      activeRafId = requestAnimationFrame(awaitAnimations)
    })
    return () => {
      aborted = true
      settled = true
      if (activeRafId !== null) {
        cancelAnimationFrame(activeRafId)
      }
      clearFallbackTimer()
    }
  }

  // Fallback for non-WAAPI DOM test environments (e.g. JSDOM).
  const handleTransitionEnd = (event: TransitionEvent) => {
    if (
      event.target === el &&
      (event.propertyName === "transform" || event.propertyName === "translate")
    ) {
      el.removeEventListener("transitionend", handleTransitionEnd)
      clearFallbackTimer()
      finish()
    }
  }
  el.addEventListener("transitionend", handleTransitionEnd)

  return () => {
    aborted = true
    settled = true
    el.removeEventListener("transitionend", handleTransitionEnd)
    clearFallbackTimer()
  }
}

function deriveNextHidingState(
  prev: InternalHidingState,
  hidden: boolean,
  reducedMotion: boolean,
): InternalHidingState {
  if (hidden) {
    return {
      prevHidden: true,
      phase: !reducedMotion && prev.phase !== "starting" ? "ending" : "hidden",
    }
  }
  if (reducedMotion) {
    return { prevHidden: false, phase: "visible" }
  }
  return {
    prevHidden: false,
    phase: prev.phase === "hidden" ? "starting" : "entering",
  }
}

function resolveHidingProps(phase: HidingPhase): BarHidingDomProps {
  switch (phase) {
    case "hidden":
      return HIDDEN_PROPS
    case "starting":
      return STARTING_STYLE_PROPS
    case "ending":
      return ENDING_STYLE_PROPS
    case "visible":
    case "entering":
      return EMPTY_HIDING_PROPS
    default: {
      const _exhaustive: never = phase
      return _exhaustive
    }
  }
}

/**
 * Complete reusable Safari 26 Liquid Glass hiding lifecycle hook shared by
 * `NavbarContent` and sibling `NavbarAccessory` surfaces (never applied to the
 * outer inline track).
 *
 * - Initial hidden mounts start directly with `hidden: true` (zero flash,
 *   zero Safari 26 compositor ghost tint).
 * - Exit sets `data-ending-style` immediately, then commits `hidden: true`
 *   once active `transform` animations settle via `el.getAnimations()` /
 *   `animation.finished` (or a computed-style-bounded fallback timeout).
 * - Re-entry aborts in-flight exit watchers, removes `hidden` with
 *   `data-starting-style`, flushes starting geometry in a layout effect, and
 *   clears `data-starting-style` on the next animation frame (immediate under
 *   `prefers-reduced-motion`).
 */
export function useBarHidingLifecycle({
  hidden,
  elementRef,
  onTransitionComplete,
}: UseBarHidingLifecycleOptions): BarHidingLifecycleState {
  const reducedMotion = useReducedMotion()
  const [state, setState] = useState<InternalHidingState>(() => ({
    prevHidden: hidden,
    phase: hidden ? "hidden" : "visible",
  }))

  let effectiveState = state
  if (hidden !== state.prevHidden) {
    effectiveState = deriveNextHidingState(state, hidden, reducedMotion)
    setState(effectiveState)
  }

  const notifyComplete = useEffectEvent((nextHidden: boolean) => {
    onTransitionComplete?.(nextHidden)
  })
  const lastSettledHiddenRef = useRef<boolean | null>(hidden)
  const latestStateRef = useRef(effectiveState)
  useIsomorphicLayoutEffect(() => {
    latestStateRef.current = effectiveState
  }, [effectiveState])

  const { phase } = effectiveState
  const isSettled =
    (phase === "hidden" && hidden) || (phase === "visible" && !hidden)

  // Immediate settlement (e.g., `prefers-reduced-motion: reduce` or closing while
  // still in the 1-frame `startingStyle` mount phase) notifies completion on a
  // cancellable microtask; animated exits and entries notify directly from their
  // transition watcher below.
  useEffect(() => {
    if (!isSettled || lastSettledHiddenRef.current === hidden) {
      return
    }
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled || lastSettledHiddenRef.current === hidden) {
        return
      }
      lastSettledHiddenRef.current = hidden
      notifyComplete(hidden)
    })
    return () => {
      cancelled = true
    }
  }, [hidden, isSettled])

  useIsomorphicLayoutEffect(() => {
    if (phase !== "starting") {
      return
    }
    lastSettledHiddenRef.current = null
    const el = elementRef.current
    if (el !== null) {
      void el.offsetWidth
    }

    let cancelled = false
    const clearStartingStyle = () => {
      if (cancelled) {
        return
      }
      setState((prev) =>
        !prev.prevHidden && prev.phase === "starting"
          ? { prevHidden: false, phase: "entering" }
          : prev,
      )
    }

    if (typeof requestAnimationFrame !== "function" || prefersReducedMotion()) {
      const timer = setTimeout(clearStartingStyle, 0)
      return () => {
        cancelled = true
        clearTimeout(timer)
      }
    }

    const rafId = requestAnimationFrame(clearStartingStyle)
    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
    }
  }, [phase, elementRef])

  // Mirrors Base UI's `useAnimationsFinished` (`flushSync` prevents a 1-frame post-animation flicker).
  useEffect(() => {
    if (phase !== "ending" && phase !== "entering") {
      return
    }
    const settledHidden = phase === "ending"
    const settledPhase: HidingPhase = settledHidden ? "hidden" : "visible"
    lastSettledHiddenRef.current = null
    return watchTransformTransition(elementRef.current, () => {
      const current = latestStateRef.current
      if (current.prevHidden !== settledHidden || current.phase !== phase) {
        return
      }
      flushSync(() => {
        setState((prev) =>
          prev.prevHidden === settledHidden && prev.phase === phase
            ? { prevHidden: settledHidden, phase: settledPhase }
            : prev,
        )
      })
      if (lastSettledHiddenRef.current !== settledHidden) {
        lastSettledHiddenRef.current = settledHidden
        notifyComplete(settledHidden)
      }
    })
  }, [phase, elementRef])

  return {
    isOffscreen: hidden || phase === "starting" || phase === "ending",
    hidingProps: resolveHidingProps(phase),
  }
}
