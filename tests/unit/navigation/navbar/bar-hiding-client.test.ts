// @vitest-environment jsdom
import { act } from "react"
import { describe, expect, it, onTestFinished, vi } from "vitest"

import { useBarHidingLifecycle } from "@/hooks/use-bar-hiding"
import { installMediaQueries } from "../../../setup/media-queries"
import { renderHook } from "../../../setup/react-client"

interface MountBarTransitionOptions {
  readonly transitionProperty?: string
  readonly transitionDuration?: string
  readonly transitionDelay?: string
}

function mountBar(
  propertyOrOptions: "transform" | "translate" | MountBarTransitionOptions,
) {
  vi.useFakeTimers()
  onTestFinished(() => {
    vi.useRealTimers()
  })
  installMediaQueries()
  const bar = document.body.appendChild(document.createElement("nav"))
  onTestFinished(() => bar.remove())
  const transition =
    typeof propertyOrOptions === "string"
      ? {
          transitionProperty: propertyOrOptions,
          transitionDuration: "2s",
          transitionDelay: "0s",
        }
      : {
          transitionProperty:
            propertyOrOptions.transitionProperty ?? "transform",
          transitionDuration: propertyOrOptions.transitionDuration ?? "2s",
          transitionDelay: propertyOrOptions.transitionDelay ?? "0s",
        }
  bar.style.transitionProperty = transition.transitionProperty
  bar.style.transitionDuration = transition.transitionDuration
  bar.style.transitionDelay = transition.transitionDelay
  const completions: boolean[] = []
  const options = {
    elementRef: { current: bar },
    onTransitionComplete(hidden: boolean) {
      completions.push(hidden)
    },
  }
  const state = renderHook(useBarHidingLifecycle, { ...options, hidden: false })
  return {
    bar,
    state,
    completions,
    hide() {
      state.rerender({ ...options, hidden: true })
    },
    show() {
      state.rerender({ ...options, hidden: false })
    },
  }
}

describe("bar-hiding exit transition watcher (F31)", () => {
  it("allows active finite WAAPI transform exit transitions longer than 1,200 ms to complete without premature truncation", async () => {
    const { bar, hide, state, completions } = mountBar("transform")
    let finish!: () => void
    let running = true
    const transition = {
      pending: false,
      get playState() {
        return running ? "running" : "finished"
      },
      transitionProperty: "transform",
      effect: { getTiming: () => ({ duration: 2000, iterations: 1 }) },
      finished: new Promise<void>((resolve) => {
        finish = () => {
          running = false
          resolve()
        }
      }),
    }
    const getAnimations = vi.fn(() => (running ? [transition] : []))
    Object.defineProperty(bar, "getAnimations", { value: getAnimations })

    expect(state.current).toEqual({
      isOffscreen: false,
      hidingProps: {},
    })
    hide()
    const exiting = {
      isOffscreen: true,
      hidingProps: { "data-ending-style": "" },
    }
    expect(state.current).toEqual(exiting)

    act(() => {
      vi.advanceTimersToNextFrame()
      vi.advanceTimersToNextFrame()
    })
    expect(getAnimations).toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(state.current).toEqual(exiting)
    expect(completions).toEqual([])

    // Once the animation is running, its promise owns settlement beyond the CSS timeout.
    act(() => {
      vi.advanceTimersByTime(900)
    })
    expect(state.current.hidingProps.hidden).toBeUndefined()
    expect(completions).toEqual([])

    await act(async () => {
      finish()
    })
    expect(state.current).toEqual({
      isOffscreen: true,
      hidingProps: { hidden: true },
    })
    expect(completions).toEqual([true])
  })

  it("honors full finite duration and propertyName='translate' in the non-WAAPI transitionend fallback", () => {
    const { bar, hide, state, completions } = mountBar("translate")
    hide()
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(state.current.hidingProps.hidden).toBeUndefined()
    expect(completions).toEqual([])

    act(() => {
      bar.dispatchEvent(
        new TransitionEvent("transitionend", { propertyName: "translate" }),
      )
    })
    expect(state.current).toEqual({
      isOffscreen: true,
      hidingProps: { hidden: true },
    })
    expect(completions).toEqual([true])
  })

  it("settles via the full finite fallback timeout when non-WAAPI transitionend never fires", () => {
    const { hide, state, completions } = mountBar("transform")
    hide()
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(state.current.hidingProps.hidden).toBeUndefined()
    act(() => {
      vi.advanceTimersByTime(80)
    })
    expect(state.current.hidingProps.hidden).toBe(true)
    expect(completions).toEqual([true])
  })

  it("bounds fallback settlement from multi-property duration+delay, cycled duration, none, opacity-only, and 0s computed styles", () => {
    // 1. Multi-property list with delay on transform: 0.25s + 50ms = 300ms (+80ms fallback padding = 380ms)
    const multiProp = mountBar({
      transitionProperty: "max-width, border-radius, height, transform",
      transitionDuration: "0.3s, 0.3s, 0.3s, 0.25s",
      transitionDelay: "0s, 0s, 0s, 50ms",
    })
    multiProp.hide()
    act(() => {
      vi.advanceTimersByTime(379)
    })
    expect(multiProp.state.current).toEqual({
      isOffscreen: true,
      hidingProps: { "data-ending-style": "" },
    })
    expect(multiProp.completions).toEqual([])
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(multiProp.state.current).toEqual({
      isOffscreen: true,
      hidingProps: { hidden: true },
    })
    expect(multiProp.completions).toEqual([true])

    // Re-entry exposes frozen data-starting-style props while offscreen, then clears on next rAF
    multiProp.show()
    expect(multiProp.state.current).toEqual({
      isOffscreen: true,
      hidingProps: { "data-starting-style": "" },
    })
    act(() => {
      vi.advanceTimersToNextFrame()
    })
    expect(multiProp.state.current).toEqual({
      isOffscreen: false,
      hidingProps: {},
    })

    // 2. Single duration cycling across multi-property list: 300ms (+80ms padding = 380ms)
    const cycled = mountBar({
      transitionProperty: "width, max-height, border-radius, transform",
      transitionDuration: "300ms",
      transitionDelay: "0s",
    })
    cycled.hide()
    act(() => {
      vi.advanceTimersByTime(379)
    })
    expect(cycled.state.current.hidingProps.hidden).toBeUndefined()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(cycled.state.current).toEqual({
      isOffscreen: true,
      hidingProps: { hidden: true },
    })
    expect(cycled.completions).toEqual([true])

    // 3. transitionProperty: "none" settles immediately on 0ms timer
    const noneProp = mountBar({
      transitionProperty: "none",
      transitionDuration: "0.3s",
      transitionDelay: "0s",
    })
    noneProp.hide()
    act(() => {
      vi.advanceTimersByTime(0)
    })
    expect(noneProp.state.current).toEqual({
      isOffscreen: true,
      hidingProps: { hidden: true },
    })
    expect(noneProp.completions).toEqual([true])

    // 4. Non-transform property ("opacity") settles immediately on 0ms timer
    const opacityOnly = mountBar({
      transitionProperty: "opacity",
      transitionDuration: "0.2s",
      transitionDelay: "0s",
    })
    opacityOnly.hide()
    act(() => {
      vi.advanceTimersByTime(0)
    })
    expect(opacityOnly.state.current).toEqual({
      isOffscreen: true,
      hidingProps: { hidden: true },
    })
    expect(opacityOnly.completions).toEqual([true])

    // 5. Transform with 0s duration settles immediately on 0ms timer
    const zeroDuration = mountBar({
      transitionProperty: "transform",
      transitionDuration: "0s",
      transitionDelay: "0s",
    })
    zeroDuration.hide()
    act(() => {
      vi.advanceTimersByTime(0)
    })
    expect(zeroDuration.state.current).toEqual({
      isOffscreen: true,
      hidingProps: { hidden: true },
    })
    expect(zeroDuration.completions).toEqual([true])
  })

  it("fires onTransitionComplete after rapid reduced-motion reversal before the settlement microtask drains (visible -> hidden -> visible and hidden -> visible -> hidden)", async () => {
    installMediaQueries({ "(prefers-reduced-motion: reduce)": true })

    const barA = document.body.appendChild(document.createElement("nav"))
    const barB = document.body.appendChild(document.createElement("nav"))
    onTestFinished(() => {
      barA.remove()
      barB.remove()
    })

    const completionsA: boolean[] = []
    const optionsA = {
      elementRef: { current: barA },
      onTransitionComplete(hidden: boolean) {
        completionsA.push(hidden)
      },
    }
    const hookA = renderHook(useBarHidingLifecycle, {
      ...optionsA,
      hidden: false,
    })

    // Initial mount must stay silent after microtasks drain
    await Promise.resolve()
    expect(completionsA).toEqual([])

    // Rapid visible -> hidden -> visible before microtask drains
    hookA.rerender({ ...optionsA, hidden: true })
    hookA.rerender({ ...optionsA, hidden: false })
    await Promise.resolve()

    expect(hookA.current).toEqual({
      isOffscreen: false,
      hidingProps: {},
    })
    expect(completionsA).toEqual([false])

    // Symmetric rapid hidden -> visible -> hidden before microtask drains
    const completionsB: boolean[] = []
    const optionsB = {
      elementRef: { current: barB },
      onTransitionComplete(hidden: boolean) {
        completionsB.push(hidden)
      },
    }
    const hookB = renderHook(useBarHidingLifecycle, {
      ...optionsB,
      hidden: true,
    })

    await Promise.resolve()
    expect(completionsB).toEqual([])

    hookB.rerender({ ...optionsB, hidden: false })
    hookB.rerender({ ...optionsB, hidden: true })
    await Promise.resolve()

    expect(hookB.current).toEqual({
      isOffscreen: true,
      hidingProps: { hidden: true },
    })
    expect(completionsB).toEqual([true])
  })
})
