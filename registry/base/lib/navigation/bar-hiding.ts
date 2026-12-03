"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"

export interface BarHidingElementRef {
  readonly current: HTMLElement | null
}

export interface UseBarHidingLifecycleOptions {
  /** Whether the bar surface is logically hidden (retracted, closed, or keyboard-hidden). */
  readonly hidden: boolean
  /** Ref to the inner animated element (`NavbarContent` or sibling `NavbarAccessory`) that receives `hidden`, `data-starting-style`, and `data-ending-style`. */
  readonly elementRef: BarHidingElementRef
  /** Optional callback invoked when a show or hide transition completes. */
  readonly onTransitionComplete?: ((hidden: boolean) => void) | undefined
}

export interface BarHidingLifecycleState {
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
const MAX_FALLBACK_TIMEOUT_MS = 1200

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
    if (prop !== "transform" && prop !== "all") {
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

export function prefersReducedMotion(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/**
 * Complete reusable Safari 26 Liquid Glass hiding lifecycle hook shared by
 * `NavbarContent` and sibling `NavbarAccessory` surfaces (never applied to the
 * outer inline track).
 *
 * - Initial hidden mounts start directly with `domHidden: true` (zero flash,
 *   zero Safari 26 compositor ghost tint).
 * - Exit sets `endingStyle: true` (`data-ending-style`) immediately, then
 *   commits `domHidden: true` (`hidden`) on filtered `transform` `transitionend`
 *   or a computed-style-bounded fallback timeout (immediate when
 *   `prefers-reduced-motion: reduce` or zero transition duration).
 * - Re-entry cancels in-flight exit listeners/timers, removes `hidden` with
 *   `startingStyle: true` (`data-starting-style`), and clears `startingStyle`
 *   on the next animation frame (immediate under `prefers-reduced-motion`).
 */
export function useBarHidingLifecycle({
  hidden,
  elementRef,
  onTransitionComplete,
}: UseBarHidingLifecycleOptions): BarHidingLifecycleState {
  const [state, setState] = useState<InternalHidingState>(() => ({
    prevHidden: hidden,
    domHidden: hidden,
    startingStyle: false,
    endingStyle: false,
    entering: false,
  }))

  let effectiveState = state
  if (hidden !== state.prevHidden) {
    const reduced = prefersReducedMotion()
    if (hidden) {
      effectiveState = reduced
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
      effectiveState = reduced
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
      effectiveState = reduced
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
  const lastSettledHiddenRef = useRef(hidden)

  useEffect(() => {
    const isSettled =
      !effectiveState.startingStyle &&
      !effectiveState.endingStyle &&
      !effectiveState.entering &&
      effectiveState.domHidden === effectiveState.prevHidden
    if (
      isSettled &&
      lastSettledHiddenRef.current !== effectiveState.prevHidden
    ) {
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

  // Exit lifecycle: wait for filtered `transform` transitionend or computed-style-bounded fallback.
  useEffect(() => {
    if (!effectiveState.endingStyle) {
      return
    }
    const el = elementRef.current
    let settled = false

    const finishHide = () => {
      if (settled) {
        return
      }
      settled = true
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
    }

    if (
      el === null ||
      typeof window === "undefined" ||
      prefersReducedMotion()
    ) {
      const microtaskTimer = setTimeout(finishHide, 0)
      return () => {
        settled = true
        clearTimeout(microtaskTimer)
      }
    }

    const transformMs = parseTransformTransitionMs(window.getComputedStyle(el))
    if (transformMs <= 0) {
      const immediateTimer = setTimeout(finishHide, 0)
      return () => {
        settled = true
        clearTimeout(immediateTimer)
      }
    }

    const handleTransitionEnd = (event: TransitionEvent) => {
      if (event.target === el && event.propertyName === "transform") {
        finishHide()
      }
    }

    const fallbackMs = Math.min(
      Math.ceil(transformMs) + FALLBACK_PADDING_MS,
      MAX_FALLBACK_TIMEOUT_MS,
    )
    el.addEventListener("transitionend", handleTransitionEnd)
    const fallbackTimer = setTimeout(finishHide, fallbackMs)

    return () => {
      settled = true
      el.removeEventListener("transitionend", handleTransitionEnd)
      clearTimeout(fallbackTimer)
    }
  }, [effectiveState.endingStyle, elementRef])

  // Re-entry lifecycle: flush starting-style geometry, then clear data-starting-style on next rAF.
  useEffect(() => {
    if (!effectiveState.startingStyle) {
      return
    }
    const el = elementRef.current
    if (el !== null) {
      // Force layout commit so the browser registers the starting transform
      // before transitioning to the resting position on the next frame.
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

    const rafId = requestAnimationFrame(() => {
      clearStartingStyle()
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
    }
  }, [effectiveState.startingStyle, elementRef])

  // Entrance completion lifecycle: settle `entering` after `transform` transitionend or bounded fallback.
  useEffect(() => {
    if (effectiveState.startingStyle || !effectiveState.entering) {
      return
    }
    const el = elementRef.current
    let settled = false

    const finishEnter = () => {
      if (settled) {
        return
      }
      settled = true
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
    }

    if (
      el === null ||
      typeof window === "undefined" ||
      prefersReducedMotion()
    ) {
      const microtaskTimer = setTimeout(finishEnter, 0)
      return () => {
        settled = true
        clearTimeout(microtaskTimer)
      }
    }

    const transformMs = parseTransformTransitionMs(window.getComputedStyle(el))
    if (transformMs <= 0) {
      const immediateTimer = setTimeout(finishEnter, 0)
      return () => {
        settled = true
        clearTimeout(immediateTimer)
      }
    }

    const handleTransitionEnd = (event: TransitionEvent) => {
      if (event.target === el && event.propertyName === "transform") {
        finishEnter()
      }
    }

    const fallbackMs = Math.min(
      Math.ceil(transformMs) + FALLBACK_PADDING_MS,
      MAX_FALLBACK_TIMEOUT_MS,
    )
    el.addEventListener("transitionend", handleTransitionEnd)
    const fallbackTimer = setTimeout(finishEnter, fallbackMs)

    return () => {
      settled = true
      el.removeEventListener("transitionend", handleTransitionEnd)
      clearTimeout(fallbackTimer)
    }
  }, [effectiveState.entering, effectiveState.startingStyle, elementRef])

  return {
    domHidden: effectiveState.domHidden,
    startingStyle: effectiveState.startingStyle,
    endingStyle: effectiveState.endingStyle,
  }
}
