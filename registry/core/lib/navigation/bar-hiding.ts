"use client"

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { flushSync } from "react-dom"

import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"

interface BarHidingElementRef {
  readonly current: HTMLElement | null
}

interface UseBarHidingLifecycleOptions {
  /** Whether the bar surface is logically hidden (retracted, closed, or keyboard-hidden). */
  readonly hidden: boolean
  /** Ref to the inner animated element (`NavbarContent` or sibling `NavbarAccessory`) that receives `hidden`, `data-starting-style`, and `data-ending-style`. */
  readonly elementRef: BarHidingElementRef
  /** Optional callback invoked when a show or hide transition completes. */
  readonly onTransitionComplete?: ((hidden: boolean) => void) | undefined
}

interface BarHidingLifecycleState {
  /** Whether the element should carry the native HTML `hidden` attribute (`display: none`). */
  readonly domHidden: boolean
  /** Presence flag for `data-starting-style` on the first frame after removing `hidden`. */
  readonly startingStyle: boolean
  /** Presence flag for `data-ending-style` while sliding out before `hidden` is applied. */
  readonly endingStyle: boolean
}

interface InternalHidingState extends BarHidingLifecycleState {
  readonly prevHidden: boolean
  readonly entering: boolean
}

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
export function parseTransformTransitionMs(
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

  if (el === null || typeof window === "undefined" || prefersReducedMotion()) {
    const immediateTimer = setTimeout(finish, 0)
    return () => {
      aborted = true
      settled = true
      clearTimeout(immediateTimer)
    }
  }

  const transformMs = parseTransformTransitionMs(window.getComputedStyle(el))
  if (transformMs <= 0) {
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

  // Web Animations API path (Chromium, WebKit/Safari, Firefox).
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

/**
 * Complete reusable Safari 26 Liquid Glass hiding lifecycle hook shared by
 * `NavbarContent` and sibling `NavbarAccessory` surfaces (never applied to the
 * outer inline track).
 *
 * - Initial hidden mounts start directly with `domHidden: true` (zero flash,
 *   zero Safari 26 compositor ghost tint).
 * - Exit sets `endingStyle: true` (`data-ending-style`) immediately, then
 *   commits `domHidden: true` (`hidden`) once active `transform` animations
 *   settle via `el.getAnimations()` / `animation.finished` (or a
 *   computed-style-bounded fallback timeout).
 * - Re-entry aborts in-flight exit watchers, removes `hidden` with
 *   `startingStyle: true` (`data-starting-style`), flushes starting geometry
 *   in a layout effect, and clears `startingStyle` on the next animation frame
 *   (immediate under `prefers-reduced-motion`).
 */
export function useBarHidingLifecycle({
  hidden,
  elementRef,
  onTransitionComplete,
}: UseBarHidingLifecycleOptions): BarHidingLifecycleState {
  const reducedMotion = useReducedMotion()
  const [state, setState] = useState<InternalHidingState>(() => ({
    prevHidden: hidden,
    domHidden: hidden,
    startingStyle: false,
    endingStyle: false,
    entering: false,
  }))

  let effectiveState = state
  if (hidden !== state.prevHidden) {
    if (hidden) {
      effectiveState =
        reducedMotion || state.startingStyle
          ? {
              prevHidden: true,
              domHidden: true,
              startingStyle: false,
              endingStyle: false,
              entering: false,
            }
          : {
              prevHidden: true,
              domHidden: false,
              startingStyle: false,
              endingStyle: true,
              entering: false,
            }
    } else if (state.domHidden) {
      effectiveState = reducedMotion
        ? {
            prevHidden: false,
            domHidden: false,
            startingStyle: false,
            endingStyle: false,
            entering: false,
          }
        : {
            prevHidden: false,
            domHidden: false,
            startingStyle: true,
            endingStyle: false,
            entering: true,
          }
    } else {
      effectiveState = reducedMotion
        ? {
            prevHidden: false,
            domHidden: false,
            startingStyle: false,
            endingStyle: false,
            entering: false,
          }
        : {
            prevHidden: false,
            domHidden: false,
            startingStyle: false,
            endingStyle: false,
            entering: true,
          }
    }
    setState(effectiveState)
  }

  const notifyComplete = useEffectEvent((nextHidden: boolean) => {
    onTransitionComplete?.(nextHidden)
  })
  const lastSettledHiddenRef = useRef<boolean | null>(hidden)

  useEffect(() => {
    const isSettled =
      !effectiveState.startingStyle &&
      !effectiveState.endingStyle &&
      !effectiveState.entering &&
      effectiveState.domHidden === effectiveState.prevHidden
    if (!isSettled) {
      lastSettledHiddenRef.current = null
      return
    }
    if (lastSettledHiddenRef.current !== effectiveState.prevHidden) {
      lastSettledHiddenRef.current = effectiveState.prevHidden
      notifyComplete(effectiveState.prevHidden)
    }
  }, [
    effectiveState.domHidden,
    effectiveState.endingStyle,
    effectiveState.entering,
    effectiveState.prevHidden,
    effectiveState.startingStyle,
  ])

  // Exit lifecycle: wait for active `transform` animations via WAAPI before committing `hidden`.
  // Mirrors Base UI's `useAnimationsFinished` (`flushSync` prevents a 1-frame post-animation flicker).
  useEffect(() => {
    if (!effectiveState.endingStyle) {
      return
    }
    return watchTransformTransition(elementRef.current, () => {
      flushSync(() => {
        setState((prev) =>
          prev.prevHidden && prev.endingStyle
            ? {
                prevHidden: true,
                domHidden: true,
                startingStyle: false,
                endingStyle: false,
                entering: false,
              }
            : prev,
        )
      })
    })
  }, [effectiveState.endingStyle, elementRef])

  // Re-entry lifecycle: flush starting-style geometry synchronously in layout,
  // then clear `data-starting-style` on the next animation frame (Base UI pattern).
  useIsomorphicLayoutEffect(() => {
    if (!effectiveState.startingStyle) {
      return
    }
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
        !prev.prevHidden && prev.startingStyle
          ? {
              prevHidden: false,
              domHidden: false,
              startingStyle: false,
              endingStyle: false,
              entering: prev.entering,
            }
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
  }, [effectiveState.startingStyle, elementRef])

  // Entrance completion lifecycle: settle `entering` once active `transform` animations finish.
  useEffect(() => {
    if (effectiveState.startingStyle || !effectiveState.entering) {
      return
    }
    return watchTransformTransition(elementRef.current, () => {
      setState((prev) =>
        !prev.prevHidden && prev.entering
          ? {
              prevHidden: false,
              domHidden: false,
              startingStyle: false,
              endingStyle: false,
              entering: false,
            }
          : prev,
      )
    })
  }, [effectiveState.entering, effectiveState.startingStyle, elementRef])

  return {
    domHidden: effectiveState.domHidden,
    startingStyle: effectiveState.startingStyle,
    endingStyle: effectiveState.endingStyle,
  }
}
