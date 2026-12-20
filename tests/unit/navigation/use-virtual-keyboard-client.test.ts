// @vitest-environment jsdom
import { act, Activity, createElement, StrictMode, useRef } from "react"
import { describe, expect, it, onTestFinished, vi } from "vitest"

import { useVirtualKeyboard } from "@/hooks/use-virtual-keyboard"
import { createTestRoot } from "../../setup/react-client"

function installFakeVisualViewport(initial: {
  readonly innerWidth: number
  readonly innerHeight: number
}) {
  const vvListeners = new Map<string, Set<EventListener>>()
  const visualViewport = {
    width: initial.innerWidth,
    height: initial.innerHeight,
    offsetTop: 0,
    scale: 1,
    addEventListener(type: string, listener: EventListener) {
      let bucket = vvListeners.get(type)
      if (bucket === undefined) {
        bucket = new Set()
        vvListeners.set(type, bucket)
      }
      bucket.add(listener)
    },
    removeEventListener(type: string, listener: EventListener) {
      vvListeners.get(type)?.delete(listener)
    },
  }

  const prevInnerWidth = window.innerWidth
  const prevInnerHeight = window.innerHeight
  const prevVisualViewport = Object.getOwnPropertyDescriptor(
    window,
    "visualViewport",
  )

  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: initial.innerWidth,
  })
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: initial.innerHeight,
  })
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: visualViewport,
  })

  onTestFinished(() => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: prevInnerWidth,
    })
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      writable: true,
      value: prevInnerHeight,
    })
    if (prevVisualViewport !== undefined) {
      Object.defineProperty(window, "visualViewport", prevVisualViewport)
    } else {
      Reflect.deleteProperty(window, "visualViewport")
    }
  })

  return {
    visualViewport,
    dispatchResize() {
      for (const listener of [...(vvListeners.get("resize") ?? [])]) {
        listener(new Event("resize"))
      }
    },
  }
}

describe("useVirtualKeyboard React lifecycle", () => {
  it("syncs keyboardOpen across React Activity hide/show, StrictMode, and unmount while open without React warnings", () => {
    const errorSpy = vi.spyOn(console, "error")
    const warnSpy = vi.spyOn(console, "warn")
    onTestFinished(() => {
      errorSpy.mockRestore()
      warnSpy.mockRestore()
    })

    const env = installFakeVisualViewport({
      innerWidth: 390,
      innerHeight: 844,
    })

    let latestKeyboardOpen = false

    function Probe() {
      const targetRef = useRef<HTMLDivElement | null>(null)
      const { keyboardOpen } = useVirtualKeyboard({
        targetRef,
        subscribeKeyboardOpen: true,
        cssVarName: "--navbar-keyboard-inset",
      })
      latestKeyboardOpen = keyboardOpen
      return createElement("div", {
        ref: targetRef,
        "data-testid": "vk-probe",
        "data-open-state": String(keyboardOpen),
      })
    }

    const probeElement = createElement(Probe)
    const root = createTestRoot()
    const renderMode = (mode: "visible" | "hidden") =>
      root.render(
        createElement(
          StrictMode,
          null,
          createElement(Activity, { mode, children: probeElement }),
        ),
      )

    renderMode("visible")
    expect(latestKeyboardOpen).toBe(false)

    // Keyboard opens while visible -> React state updates to true
    act(() => {
      env.visualViewport.height = 544
      env.dispatchResize()
    })
    expect(latestKeyboardOpen).toBe(true)

    // Hide Activity while keyboard is open -> dispose() resets snapshot & notifies subscriber
    renderMode("hidden")

    // Keyboard closes while Activity is hidden, then Activity reappears -> must render false, not stale true
    env.visualViewport.height = 844
    renderMode("visible")
    expect(latestKeyboardOpen).toBe(false)

    // Open again and unmount while open -> zero React errors/warnings
    act(() => {
      env.visualViewport.height = 544
      env.dispatchResize()
    })
    expect(latestKeyboardOpen).toBe(true)

    root.unmount()
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })
})
