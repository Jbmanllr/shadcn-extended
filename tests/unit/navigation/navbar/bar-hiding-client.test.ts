// @vitest-environment jsdom
import { act } from "react"
import { describe, expect, it, onTestFinished, vi } from "vitest"

import { useBarHidingLifecycle } from "@/lib/bar-hiding"
import { installMediaQueries } from "../../../setup/media-queries"
import { renderHook } from "../../../setup/react-client"

function mountBar(property: "transform" | "translate") {
  vi.useFakeTimers()
  onTestFinished(() => {
    vi.useRealTimers()
  })
  installMediaQueries()
  const bar = document.body.appendChild(document.createElement("nav"))
  onTestFinished(() => bar.remove())
  bar.style.transitionProperty = property
  bar.style.transitionDuration = "2s"
  bar.style.transitionDelay = "0s"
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
      domHidden: false,
      startingStyle: false,
      endingStyle: false,
    })
    hide()
    const exiting = {
      domHidden: false,
      startingStyle: false,
      endingStyle: true,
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
    expect(state.current.domHidden).toBe(false)
    expect(completions).toEqual([])

    await act(async () => {
      finish()
    })
    expect(state.current).toEqual({
      domHidden: true,
      startingStyle: false,
      endingStyle: false,
    })
    expect(completions).toEqual([true])
  })

  it("honors full finite duration and propertyName='translate' in the non-WAAPI transitionend fallback", () => {
    const { bar, hide, state, completions } = mountBar("translate")
    hide()
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(state.current.domHidden).toBe(false)
    expect(completions).toEqual([])

    act(() => {
      bar.dispatchEvent(
        new TransitionEvent("transitionend", { propertyName: "translate" }),
      )
    })
    expect(state.current).toEqual({
      domHidden: true,
      startingStyle: false,
      endingStyle: false,
    })
    expect(completions).toEqual([true])
  })

  it("settles via the full finite fallback timeout when non-WAAPI transitionend never fires", () => {
    const { hide, state, completions } = mountBar("transform")
    hide()
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(state.current.domHidden).toBe(false)
    act(() => {
      vi.advanceTimersByTime(80)
    })
    expect(state.current.domHidden).toBe(true)
    expect(completions).toEqual([true])
  })
})
