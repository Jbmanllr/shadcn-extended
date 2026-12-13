// @vitest-environment jsdom
import { describe, expect, it, onTestFinished, vi } from "vitest"

import {
  IDLE_NAV_INDICATOR_STATE,
  useNavIndicator,
  type NavIndicatorState,
} from "@/hooks/use-nav-indicator"
import { renderHook } from "../../setup/react-client"

describe("useNavIndicator controller replacement lifecycle (F30)", () => {
  it("notifies onIndicatorChange with IDLE_NAV_INDICATOR_STATE once when replacing a visible controller with an idle one, without double-emitting on idle->idle or visible->visible swaps", async () => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame"],
    })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const ready = Promise.resolve()
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready },
    })
    onTestFinished(() => {
      Reflect.deleteProperty(document, "fonts")
    })
    const list = document.body.appendChild(document.createElement("ul"))
    onTestFinished(() => list.remove())
    const first = list
      .appendChild(document.createElement("li"))
      .appendChild(document.createElement("a"))
    const second = list
      .appendChild(document.createElement("li"))
      .appendChild(document.createElement("a"))
    first.href = "#a"
    first.setAttribute("aria-current", "page")
    second.href = "#b"
    second.className = "alt-active"
    vi.spyOn(list, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 400, 40),
    )
    vi.spyOn(first, "getBoundingClientRect").mockReturnValue(
      new DOMRect(10, 4, 80, 32),
    )
    vi.spyOn(second, "getBoundingClientRect").mockReturnValue(
      new DOMRect(120, 4, 90, 32),
    )

    const changes: NavIndicatorState[] = []
    const options = {
      listRef: { current: list },
      onIndicatorChange(next: NavIndicatorState) {
        changes.push(next)
      },
    }
    const indicator = renderHook(useNavIndicator, {
      ...options,
      activePolicy: "rest",
    })
    await ready
    expect(indicator.current.getSnapshot().visible).toBe(true)
    expect(changes).toHaveLength(1)
    expect(changes[0]).toMatchObject({ visible: true, reason: "active" })

    changes.length = 0
    indicator.rerender({ ...options, activePolicy: "none" })
    await ready
    expect(indicator.current.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(changes).toEqual([IDLE_NAV_INDICATOR_STATE])

    changes.length = 0
    indicator.rerender({ ...options, activePolicy: "separate" })
    await ready
    expect(changes).toEqual([])

    indicator.rerender({ ...options, activePolicy: "rest" })
    await ready
    expect(indicator.current.getSnapshot().rect?.x).toBe(10)

    changes.length = 0
    indicator.rerender({
      ...options,
      activePolicy: "rest",
      activeSelector: ".alt-active",
    })
    await ready
    expect(indicator.current.getSnapshot().rect?.x).toBe(120)
    expect(changes).toHaveLength(1)
    expect(changes[0]).toMatchObject({
      visible: true,
      reason: "active",
      rect: { x: 120, y: 4, width: 90, height: 32 },
    })
  })
})
