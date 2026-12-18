// @vitest-environment jsdom
import { createElement, StrictMode, useSyncExternalStore } from "react"
import { describe, expect, it, onTestFinished, vi } from "vitest"

import {
  IDLE_NAV_INDICATOR_STATE,
  useNavIndicator,
  type NavIndicatorState,
  type NavIndicatorStore,
  type UseNavIndicatorReturn,
} from "@/hooks/use-nav-indicator"
import { createTestRoot, renderHook } from "../../../setup/react-client"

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

  it("survives React StrictMode remounts, late listRef attachment, enabled toggles, and keeps handle/store identity stable for useSyncExternalStore subscribers", async () => {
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
    const link = list
      .appendChild(document.createElement("li"))
      .appendChild(document.createElement("a"))
    link.href = "#home"
    link.setAttribute("aria-current", "page")

    vi.spyOn(list, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 400, 40),
    )
    vi.spyOn(link, "getBoundingClientRect").mockReturnValue(
      new DOMRect(16, 4, 84, 32),
    )

    const seenHandles: UseNavIndicatorReturn[] = []
    const changes: NavIndicatorState[] = []
    let latestLeafState: NavIndicatorState = IDLE_NAV_INDICATOR_STATE

    function Leaf({ store }: { readonly store: NavIndicatorStore }) {
      latestLeafState = useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        store.getServerSnapshot,
      )
      return null
    }

    function Host({
      listElement,
      enabled,
    }: {
      readonly listElement: HTMLElement | null
      readonly enabled: boolean
    }) {
      const indicator = useNavIndicator({
        listRef: { current: listElement },
        enabled,
        activePolicy: "rest",
        onIndicatorChange: (next) => changes.push(next),
      })
      seenHandles.push(indicator)
      return createElement(Leaf, { store: indicator.store })
    }

    const root = createTestRoot()
    const renderTree = (listElement: HTMLElement | null, enabled: boolean) =>
      root.render(
        createElement(
          StrictMode,
          null,
          createElement(Host, { listElement, enabled }),
        ),
      )

    // 1. Late listRef attachment starts idle cleanly under StrictMode.
    renderTree(null, true)
    await ready
    expect(latestLeafState).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(changes).toEqual([])
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)

    // 2. Attaching listRef activates DOM vars and updates the useSyncExternalStore leaf.
    renderTree(list, true)
    await ready
    expect(latestLeafState).toMatchObject({
      visible: true,
      reason: "active",
      rect: { x: 16, y: 4, width: 84, height: 32 },
    })
    expect(list.hasAttribute("data-indicator-visible")).toBe(true)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("16px")

    // 3. Disabling clears DOM vars and notifies both onIndicatorChange and the subscribed leaf once.
    changes.length = 0
    renderTree(list, false)
    await ready
    expect(latestLeafState).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(changes).toEqual([IDLE_NAV_INDICATOR_STATE])
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")

    // 4. Re-enabling re-attaches without dropping the leaf subscription.
    changes.length = 0
    renderTree(list, true)
    await ready
    expect(latestLeafState).toMatchObject({
      visible: true,
      reason: "active",
      rect: { x: 16, y: 4, width: 84, height: 32 },
    })
    expect(changes).toHaveLength(1)
    expect(list.hasAttribute("data-indicator-visible")).toBe(true)

    // Handle and store references stay stable across every render.
    const firstHandle = seenHandles[0]
    expect(firstHandle).toBeDefined()
    for (const handle of seenHandles) {
      expect(handle).toBe(firstHandle)
      expect(handle.store).toBe(firstHandle?.store)
    }

    // 5. Unmounting disposes cleanly and removes DOM state without firing onIndicatorChange.
    changes.length = 0
    root.unmount()
    expect(changes).toEqual([])
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")
  })
})
