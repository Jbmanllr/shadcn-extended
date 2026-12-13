import { createElement, useSyncExternalStore, type KeyboardEvent } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  DEFAULT_OPTION_SELECTOR,
  activatePreferredOption,
  computeCenterScrollTop,
  createActiveOptionStore,
  createCenteredOffsetTopFocusStrategy,
  createCenteredScrollBatcher,
  createPlainFocusStrategy,
  createScrollIntoViewFocusStrategy,
  createTextTypeaheadMatcher,
  createTypeaheadMatcher,
  ensureValidActiveOption,
  getRovingItemLabel,
  getRovingItems,
  getTypeaheadCollator,
  handleRovingKeyDown,
  resolveGridRovingIndex,
  resolveLinearRovingIndex,
  scheduleCenteredScrollBatch,
  startsWithCollator,
  syncScrollOverflowAttributes,
  type ActiveOptionStore,
  type RovingContainerElementLike,
  type RovingItemElementLike,
  type RovingItemRect,
  type RovingKeyboardEventLike,
  type ScrollOverflowContainerLike,
} from "@/lib/picker-roving-navigation"

describe("PickerRovingNavigation — ActiveOptionStore", () => {
  it("supports initial active id, idempotent setActiveId, and subscribe/unsubscribe compatible with useSyncExternalStore", () => {
    const store: ActiveOptionStore = createActiveOptionStore()
    expect(store.getActiveId()).toBeNull()

    const listenerA = vi.fn()
    const listenerB = vi.fn()
    const unsubA = store.subscribe(listenerA)
    const unsubB = store.subscribe(listenerB)

    // Setting same value is a no-op
    store.setActiveId(null)
    expect(listenerA).not.toHaveBeenCalled()
    expect(listenerB).not.toHaveBeenCalled()

    store.setActiveId("opt-1")
    expect(store.getActiveId()).toBe("opt-1")
    expect(listenerA).toHaveBeenCalledTimes(1)
    expect(listenerB).toHaveBeenCalledTimes(1)

    // Setting identical value does not notify
    store.setActiveId("opt-1")
    expect(listenerA).toHaveBeenCalledTimes(1)

    // Unsubscribing one listener preserves remaining listeners
    unsubA()
    store.setActiveId("opt-2")
    expect(store.getActiveId()).toBe("opt-2")
    expect(listenerA).toHaveBeenCalledTimes(1)
    expect(listenerB).toHaveBeenCalledTimes(2)

    // Re-subscribing after full unsubscribe continues receiving notifications (StrictMode-safe)
    unsubB()
    const listenerC = vi.fn()
    const unsubC = store.subscribe(listenerC)
    store.setActiveId(null)
    expect(store.getActiveId()).toBeNull()
    expect(listenerC).toHaveBeenCalledTimes(1)
    unsubC()
  })

  it("accepts a non-null initial active id", () => {
    const store = createActiveOptionStore("hour-09")
    expect(store.getActiveId()).toBe("hour-09")
  })
})

describe("PickerRovingNavigation — 1D linear roving", () => {
  it("resolves ArrowDown, ArrowUp, Home, End, PageDown, PageUp with clamping by default", () => {
    expect(resolveLinearRovingIndex("ArrowDown", 0, 5)).toBe(1)
    expect(resolveLinearRovingIndex("ArrowDown", 4, 5)).toBe(4)
    expect(resolveLinearRovingIndex("ArrowUp", 4, 5)).toBe(3)
    expect(resolveLinearRovingIndex("ArrowUp", 0, 5)).toBe(0)
    expect(resolveLinearRovingIndex("Home", 3, 5)).toBe(0)
    expect(resolveLinearRovingIndex("End", 1, 5)).toBe(4)

    // Default pageStep is 10
    expect(resolveLinearRovingIndex("PageDown", 2, 25)).toBe(12)
    expect(resolveLinearRovingIndex("PageDown", 20, 25)).toBe(24)
    expect(resolveLinearRovingIndex("PageUp", 15, 25)).toBe(5)
    expect(resolveLinearRovingIndex("PageUp", 3, 25)).toBe(0)
  })

  it("supports configurable pageStep and loop behavior", () => {
    expect(resolveLinearRovingIndex("PageDown", 2, 24, { pageStep: 5 })).toBe(7)
    expect(resolveLinearRovingIndex("PageUp", 7, 24, { pageStep: 5 })).toBe(2)

    expect(resolveLinearRovingIndex("ArrowDown", 4, 5, { loop: true })).toBe(0)
    expect(resolveLinearRovingIndex("ArrowUp", 0, 5, { loop: true })).toBe(4)
    // PageUp/PageDown still clamp to ends even with loop: true
    expect(
      resolveLinearRovingIndex("PageDown", 3, 5, { pageStep: 5, loop: true }),
    ).toBe(4)
    expect(
      resolveLinearRovingIndex("PageUp", 1, 5, { pageStep: 5, loop: true }),
    ).toBe(0)
  })

  it("handles uninitialized index (-1), empty lists, and unrelated keys", () => {
    expect(resolveLinearRovingIndex("ArrowDown", -1, 5)).toBe(0)
    expect(resolveLinearRovingIndex("ArrowUp", -1, 5)).toBe(4)
    expect(resolveLinearRovingIndex("Home", -1, 5)).toBe(0)
    expect(resolveLinearRovingIndex("End", -1, 5)).toBe(4)
    expect(resolveLinearRovingIndex("PageDown", -1, 20, { pageStep: 5 })).toBe(
      5,
    )
    expect(resolveLinearRovingIndex("PageUp", -1, 20, { pageStep: 5 })).toBe(0)

    expect(resolveLinearRovingIndex("ArrowDown", 0, 0)).toBeNull()
    expect(resolveLinearRovingIndex("ArrowLeft", 1, 5)).toBeNull()
    expect(resolveLinearRovingIndex("ArrowRight", 1, 5)).toBeNull()
    expect(resolveLinearRovingIndex("Enter", 1, 5)).toBeNull()
  })
})

describe("PickerRovingNavigation — 2D spatial grid roving", () => {
  // 3-column grid with ragged last row (8 items):
  // Row 0: [0, 1, 2]
  // Row 1: [3, 4, 5]
  // Row 2: [6, 7]
  const grid3Col: readonly RovingItemRect[] = [
    { top: 0, left: 0, width: 80, height: 36 },
    { top: 0, left: 88, width: 80, height: 36 },
    { top: 0, left: 176, width: 80, height: 36 },
    { top: 44, left: 0, width: 80, height: 36 },
    { top: 44, left: 88, width: 80, height: 36 },
    { top: 44, left: 176, width: 80, height: 36 },
    { top: 88, left: 0, width: 80, height: 36 },
    { top: 88, left: 88, width: 80, height: 36 },
  ]

  it("navigates horizontally, vertically, Home/End, and snaps to nearest column on ragged rows", () => {
    expect(resolveGridRovingIndex(grid3Col, 0, "ArrowRight")).toBe(1)
    expect(resolveGridRovingIndex(grid3Col, 2, "ArrowRight")).toBe(3)
    expect(resolveGridRovingIndex(grid3Col, 7, "ArrowRight")).toBe(7)
    expect(resolveGridRovingIndex(grid3Col, 0, "ArrowLeft")).toBe(0)
    expect(resolveGridRovingIndex(grid3Col, 3, "ArrowLeft")).toBe(2)

    expect(resolveGridRovingIndex(grid3Col, 1, "ArrowDown")).toBe(4)
    expect(resolveGridRovingIndex(grid3Col, 4, "ArrowUp")).toBe(1)
    // From col 2 in row 1 (index 5) down to ragged row 2 -> nearest horizontal center is index 7
    expect(resolveGridRovingIndex(grid3Col, 5, "ArrowDown")).toBe(7)
    // Top row ArrowUp and bottom row ArrowDown clamp when loop is false
    expect(resolveGridRovingIndex(grid3Col, 1, "ArrowUp")).toBe(1)
    expect(resolveGridRovingIndex(grid3Col, 7, "ArrowDown")).toBe(7)

    expect(resolveGridRovingIndex(grid3Col, 5, "Home")).toBe(0)
    expect(resolveGridRovingIndex(grid3Col, 2, "End")).toBe(7)
  })

  it("supports loop, RTL horizontal direction, 1D column grids, and uninitialized/empty inputs", () => {
    expect(
      resolveGridRovingIndex(grid3Col, 7, "ArrowRight", { loop: true }),
    ).toBe(0)
    expect(
      resolveGridRovingIndex(grid3Col, 0, "ArrowLeft", { loop: true }),
    ).toBe(7)
    expect(resolveGridRovingIndex(grid3Col, 1, "ArrowUp", { loop: true })).toBe(
      7,
    )
    expect(
      resolveGridRovingIndex(grid3Col, 6, "ArrowDown", { loop: true }),
    ).toBe(0)

    // RTL flips horizontal key direction along DOM order
    expect(
      resolveGridRovingIndex(grid3Col, 1, "ArrowLeft", { dir: "rtl" }),
    ).toBe(2)
    expect(
      resolveGridRovingIndex(grid3Col, 1, "ArrowRight", { dir: "rtl" }),
    ).toBe(0)

    // 1-column vertical grid
    const singleCol: readonly RovingItemRect[] = [
      { top: 0, left: 0, width: 120, height: 36 },
      { top: 44, left: 0, width: 120, height: 36 },
      { top: 88, left: 0, width: 120, height: 36 },
    ]
    expect(resolveGridRovingIndex(singleCol, 0, "ArrowDown")).toBe(1)
    expect(resolveGridRovingIndex(singleCol, 2, "ArrowUp")).toBe(1)

    // Uninitialized index (-1)
    expect(resolveGridRovingIndex(grid3Col, -1, "ArrowRight")).toBe(0)
    expect(resolveGridRovingIndex(grid3Col, -1, "ArrowLeft")).toBe(7)

    // Empty / non-navigation keys
    expect(resolveGridRovingIndex([], 0, "ArrowDown")).toBeNull()
    expect(resolveGridRovingIndex(grid3Col, 0, "Enter")).toBeNull()
  })

  it("groups spatial rows in O(N log N) across subpixel jitter, reordered DOM rows, and large grids", () => {
    // Reordered visual rows with subpixel vertical jitter within each row
    const jitteredAndReordered: readonly RovingItemRect[] = [
      { top: 88.6, left: 0, width: 80, height: 36 }, // index 0 -> visual row 2, col 0
      { top: 0.4, left: 88, width: 80, height: 36 }, // index 1 -> visual row 0, col 1
      { top: 44.0, left: 0, width: 80, height: 36 }, // index 2 -> visual row 1, col 0
      { top: 0.0, left: 0, width: 80, height: 36 }, // index 3 -> visual row 0, col 0
      { top: 45.2, left: 88, width: 80, height: 36 }, // index 4 -> visual row 1, col 1
      { top: 87.8, left: 88, width: 80, height: 36 }, // index 5 -> visual row 2, col 1
    ]

    // Visual row 0 col 0 (index 3) -> ArrowDown -> visual row 1 col 0 (index 2) -> ArrowDown -> visual row 2 col 0 (index 0)
    expect(resolveGridRovingIndex(jitteredAndReordered, 3, "ArrowDown")).toBe(2)
    expect(resolveGridRovingIndex(jitteredAndReordered, 2, "ArrowDown")).toBe(0)
    // Visual row 2 col 1 (index 5) -> ArrowUp -> visual row 1 col 1 (index 4) -> ArrowUp -> visual row 0 col 1 (index 1)
    expect(resolveGridRovingIndex(jitteredAndReordered, 5, "ArrowUp")).toBe(4)
    expect(resolveGridRovingIndex(jitteredAndReordered, 4, "ArrowUp")).toBe(1)

    // Large 4,000-row 1-column grid (previously O(N^2) = ~8M row comparisons)
    const largeCount = 4_000
    const largeColumn: RovingItemRect[] = Array.from(
      { length: largeCount },
      (_, idx) => ({
        top: idx * 40,
        left: 0,
        width: 120,
        height: 36,
      }),
    )
    expect(resolveGridRovingIndex(largeColumn, 1_999, "ArrowDown")).toBe(2_000)
    expect(resolveGridRovingIndex(largeColumn, 2_000, "ArrowUp")).toBe(1_999)
    expect(
      resolveGridRovingIndex(largeColumn, largeCount - 1, "ArrowDown", {
        loop: true,
      }),
    ).toBe(0)
  })
})

describe("PickerRovingNavigation — Typeahead & Collator", () => {
  it("builds Intl.Collator once per locale and reuses it across options and keypresses", () => {
    const defaultA = getTypeaheadCollator()
    const defaultB = getTypeaheadCollator(undefined)
    expect(defaultA).toBe(defaultB)

    const collatorSpy = vi.spyOn(Intl, "Collator")
    try {
      const uniqueLocale = "fr-CA"
      const matcherA = createTypeaheadMatcher({ locale: uniqueLocale })
      const matcherB = createTypeaheadMatcher({ locale: uniqueLocale })
      expect(matcherA.collator).toBe(matcherB.collator)
      expect(collatorSpy).toHaveBeenCalledTimes(1)
      expect(collatorSpy).toHaveBeenCalledWith(uniqueLocale, {
        usage: "search",
        sensitivity: "base",
      })

      const labels = ["Café", "Crème", "Croissant", "Éclair"]
      matcherA.match("c", labels, -1)
      matcherA.match("r", labels, 0)
      matcherA.match("e", labels, 1)
      // Zero additional Collator instantiations per option or keypress
      expect(collatorSpy).toHaveBeenCalledTimes(1)
    } finally {
      collatorSpy.mockRestore()
    }
  })

  it("normalizes NFC/NFD inputs and matches base letters case- and accent-insensitively", () => {
    // NFD "Cafe\u0301" vs NFC "Café" and plain ASCII "cafe"
    expect(startsWithCollator("Cafe\u0301 Noir", "cafe")).toBe(true)
    expect(startsWithCollator("Café Noir", "cafe\u0301")).toBe(true)
    expect(startsWithCollator("E\u0301clair", "e")).toBe(true)
    expect(startsWithCollator("Éclair", "e\u0301c")).toBe(true)
    expect(startsWithCollator("Apple", "Apricot")).toBe(false)
    expect(startsWithCollator("Apple", "")).toBe(true)
  })

  it("supports 500 ms buffer, repeated-character cycling, and mid-query Space in text mode", () => {
    let now = 1_000
    const matcher = createTypeaheadMatcher({
      mode: "text",
      timeoutMs: 500,
      now: () => now,
    })

    const fruits = ["Apple", "Banana", "Blueberry", "Blackberry", "New York"]

    // Repeated-character cycling within 500 ms
    expect(matcher.match("b", fruits, -1)).toEqual({
      matchedIndex: 1,
      consumed: true,
      query: "b",
    })
    now += 200
    expect(matcher.match("b", fruits, 1)).toEqual({
      matchedIndex: 2,
      consumed: true,
      query: "b",
    })
    now += 200
    expect(matcher.match("b", fruits, 2)).toEqual({
      matchedIndex: 3,
      consumed: true,
      query: "b",
    })
    now += 200
    expect(matcher.match("b", fruits, 3)).toEqual({
      matchedIndex: 1,
      consumed: true,
      query: "b",
    })

    // After 500 ms timeout, buffer expires and multi-char query starts fresh
    now += 500
    expect(matcher.getBuffer()).toBe("")

    // Leading Space with empty buffer is NOT consumed by typeahead
    expect(matcher.match(" ", fruits, 1)).toEqual({
      matchedIndex: -1,
      consumed: false,
      query: "",
    })

    // Mid-query Space keeps buffer alive when an option matches ("New York")
    expect(matcher.match("n", fruits, 0).matchedIndex).toBe(4)
    now += 100
    expect(matcher.match("e", fruits, 4).matchedIndex).toBe(4)
    now += 100
    expect(matcher.match("w", fruits, 4).matchedIndex).toBe(4)
    now += 100
    expect(matcher.match(" ", fruits, 4)).toEqual({
      matchedIndex: 4,
      consumed: true,
      query: "new ",
    })
    now += 100
    expect(matcher.match("y", fruits, 4)).toEqual({
      matchedIndex: 4,
      consumed: true,
      query: "new y",
    })

    // Mid-query Space with no matching option clears buffer and returns consumed: false
    now += 500
    expect(matcher.match("a", fruits, 0).matchedIndex).toBe(0)
    now += 100
    expect(matcher.match(" ", fruits, 0)).toEqual({
      matchedIndex: -1,
      consumed: false,
      query: "",
    })
    expect(matcher.getBuffer()).toBe("")

    // Time list "02:30 p" with mid-query Space distinguishes AM vs PM
    const times = ["02:15 AM", "02:30 AM", "02:30 PM", "02:45 PM"]
    matcher.reset()
    let active = 0
    for (const ch of ["0", "2", ":", "3", "0", " ", "p"]) {
      now += 80
      const res = matcher.match(ch, times, active)
      expect(res.consumed).toBe(true)
      active = res.matchedIndex
    }
    expect(active).toBe(2)
  })

  it.each([
    { mode: "numeric", labels: ["01", "10"], key: "1", timeout: 700 },
    { mode: "period", labels: ["AM", "PM"], key: "p", timeout: 500 },
  ] as const)(
    "preserves the $mode buffer without extending it on ignored keys",
    ({ mode, labels, key, timeout }) => {
      let now = 0
      const matcher = createTypeaheadMatcher({
        mode,
        timeoutMs: Number.NaN,
        now: () => now,
      })
      expect(matcher.match(key, labels, -1).consumed).toBe(true)
      now = timeout - 1
      expect(matcher.match("x", labels, -1).consumed).toBe(false)
      expect(matcher.getBuffer()).toBe(key)
      expect(matcher.isActive(timeout)).toBe(false)
      expect(matcher.isActive()).toBe(true)
      now = timeout
      expect(matcher.getBuffer()).toBe("")
      matcher.match(key, labels, -1)
      matcher.reset()
      expect(matcher.isActive()).toBe(false)
      expect(matcher.getBuffer()).toBe("")
    },
  )

  it("supports 2-digit numeric entry (500-1000 ms window) and prefix matching (e.g. 3 -> 30)", () => {
    let now = 5_000
    const matcher = createTypeaheadMatcher({
      mode: "numeric",
      timeoutMs: 700,
      now: () => now,
    })

    const steppedMinutes = ["00", "15", "30", "45"]
    expect(matcher.isActive()).toBe(false)
    // Single digit "3" prefix-matches "30" when "03" is absent
    expect(matcher.match("3", steppedMinutes, 0)).toEqual({
      matchedIndex: 2,
      consumed: true,
      query: "3",
    })
    expect(matcher.isActive()).toBe(true)
    expect(matcher.isActive(5_699)).toBe(true)
    expect(matcher.isActive(5_700)).toBe(false)

    // Within 700 ms window, "3" + "0" stays on "30"
    now += 400
    expect(matcher.isActive()).toBe(true)
    expect(matcher.match("0", steppedMinutes, 2)).toEqual({
      matchedIndex: 2,
      consumed: true,
      query: "30",
    })

    // After 700 ms window expires, new digit starts fresh
    now += 700
    expect(matcher.isActive()).toBe(false)
    expect(matcher.match("4", steppedMinutes, 2)).toEqual({
      matchedIndex: 3,
      consumed: true,
      query: "4",
    })

    // 24-hour column: "1" -> "01", then "4" -> "14"; next "0"+"9" starts fresh 2-digit entry
    const hours24 = Array.from({ length: 24 }, (_, h) =>
      String(h).padStart(2, "0"),
    )
    matcher.reset()
    expect(matcher.match("1", hours24, 0)).toEqual({
      matchedIndex: 1,
      consumed: true,
      query: "1",
    })
    now += 250
    expect(matcher.match("4", hours24, 1)).toEqual({
      matchedIndex: 14,
      consumed: true,
      query: "14",
    })
    now += 250
    expect(matcher.match("0", hours24, 14)).toEqual({
      matchedIndex: 0,
      consumed: true,
      query: "0",
    })
    now += 250
    expect(matcher.match("9", hours24, 0)).toEqual({
      matchedIndex: 9,
      consumed: true,
      query: "09",
    })

    // Out-of-range 2-digit fallback: "2" -> "02", then "9" ("29" invalid) falls back to "9" -> "09"
    matcher.reset()
    expect(matcher.match("2", hours24, 0).matchedIndex).toBe(2)
    now += 200
    expect(matcher.match("9", hours24, 2)).toEqual({
      matchedIndex: 9,
      consumed: true,
      query: "9",
    })

    // 12-hour unpadded column: "1" prefers exact "1" over prefix "12", then "2" matches "12"
    const hours12 = [
      "12",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
    ]
    matcher.reset()
    expect(matcher.match("1", hours12, 0).matchedIndex).toBe(1)
    now += 200
    expect(matcher.match("2", hours12, 1).matchedIndex).toBe(0)

    // Non-digit keys are not consumed in numeric mode
    expect(matcher.match("a", hours24, 0)).toEqual({
      matchedIndex: -1,
      consumed: false,
      query: "",
    })
    expect(matcher.match(" ", hours24, 0)).toEqual({
      matchedIndex: -1,
      consumed: false,
      query: "",
    })
  })

  it("supports localized AM/PM first-letter matching including rapid switches and shared-initial cycling", () => {
    let now = 2_000
    const enMatcher = createTypeaheadMatcher({
      mode: "period",
      locale: "en-US",
      now: () => now,
    })
    const enPeriods = ["AM", "PM"]
    expect(enMatcher.match("p", enPeriods, 0)).toEqual({
      matchedIndex: 1,
      consumed: true,
      query: "p",
    })
    // Immediate switch back without waiting for buffer expiry
    now += 50
    expect(enMatcher.match("A", enPeriods, 1)).toEqual({
      matchedIndex: 0,
      consumed: true,
      query: "A",
    })

    // Localized German / Spanish / CJK / Korean shared-initial periods
    const esMatcher = createTypeaheadMatcher({
      mode: "period",
      locale: "es-ES",
    })
    expect(esMatcher.match("p", ["a. m.", "p. m."], 0).matchedIndex).toBe(1)

    const deMatcher = createTypeaheadMatcher({
      mode: "period",
      locale: "de-DE",
    })
    expect(deMatcher.match("n", ["vorm.", "nachm."], 0).matchedIndex).toBe(1)
    expect(deMatcher.match("v", ["vorm.", "nachm."], 1).matchedIndex).toBe(0)

    const zhMatcher = createTypeaheadMatcher({
      mode: "period",
      locale: "zh-CN",
    })
    expect(zhMatcher.match("下", ["上午", "下午"], 0).matchedIndex).toBe(1)

    // Korean "오전" / "오후" share the initial character "오" -> repeated press cycles
    const koMatcher = createTypeaheadMatcher({
      mode: "period",
      locale: "ko-KR",
    })
    const koPeriods = ["오전", "오후"]
    expect(koMatcher.match("오", koPeriods, 0).matchedIndex).toBe(1)
    expect(koMatcher.match("오", koPeriods, 1).matchedIndex).toBe(0)
  })
})

interface MockRovingItem extends RovingItemElementLike {
  attrs: Map<string, string>
  focusCalls: Array<FocusOptions | undefined>
  scrollIntoViewCalls: Array<boolean | ScrollIntoViewOptions | undefined>
  clickCount: number
  rect: RovingItemRect
  offsetTop: number
  offsetHeight: number
}

function createMockItem(options: {
  id: string
  text: string
  attrs?: Record<string, string>
  offsetTop?: number
  offsetHeight?: number
  rect?: RovingItemRect
}): MockRovingItem {
  const attrs = new Map<string, string>(Object.entries(options.attrs ?? {}))
  const item: MockRovingItem = {
    id: options.id,
    textContent: options.text,
    attrs,
    focusCalls: [],
    scrollIntoViewCalls: [],
    clickCount: 0,
    offsetTop: options.offsetTop ?? 0,
    offsetHeight: options.offsetHeight ?? 40,
    rect: options.rect ?? { top: 0, left: 0, width: 80, height: 36 },
    getAttribute(name: string) {
      return attrs.get(name) ?? null
    },
    focus(focusOptions?: FocusOptions) {
      item.focusCalls.push(focusOptions)
    },
    click() {
      item.clickCount += 1
    },
    scrollIntoView(scrollOptions?: boolean | ScrollIntoViewOptions) {
      item.scrollIntoViewCalls.push(scrollOptions)
    },
    getBoundingClientRect() {
      return item.rect
    },
  }
  return item
}

interface MockContainer
  extends RovingContainerElementLike, ScrollOverflowContainerLike {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
  scrollToCalls: ScrollToOptions[]
  attrs: Map<string, string>
  lastSelector: string | null
}

function createMockContainer(
  itemsBySelector: (selector: string) => readonly MockRovingItem[],
  scroll: {
    scrollTop?: number
    scrollHeight?: number
    clientHeight?: number
  } = {},
): MockContainer {
  const attrs = new Map<string, string>()
  const container: MockContainer = {
    scrollTop: scroll.scrollTop ?? 0,
    scrollHeight: scroll.scrollHeight ?? 400,
    clientHeight: scroll.clientHeight ?? 200,
    scrollToCalls: [],
    attrs,
    lastSelector: null,
    querySelectorAll(selector: string) {
      container.lastSelector = selector
      return itemsBySelector(selector)
    },
    scrollTo(options: ScrollToOptions) {
      container.scrollToCalls.push(options)
      if (typeof options.top === "number") {
        container.scrollTop = options.top
      }
    },
    toggleAttribute(qualifiedName: string, force?: boolean) {
      const next = force ?? !attrs.has(qualifiedName)
      if (next) {
        attrs.set(qualifiedName, "")
      } else {
        attrs.delete(qualifiedName)
      }
      return next
    },
  }
  return container
}

function createMockKeyEvent(
  key: string,
  mods: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {},
): RovingKeyboardEventLike & { prevented: boolean } {
  const event = {
    key,
    ctrlKey: mods.ctrlKey ?? false,
    metaKey: mods.metaKey ?? false,
    altKey: mods.altKey ?? false,
    defaultPrevented: false,
    prevented: false,
    preventDefault() {
      event.prevented = true
      event.defaultPrevented = true
    },
  }
  return event
}

describe("PickerRovingNavigation — Duck-typed DOM adapters (zero instanceof Element)", () => {
  it("enforces strict data-select-label precedence even when empty string", () => {
    const withEmptyLabel = createMockItem({
      id: "opt-empty",
      text: "Visible Fallback",
      attrs: { "data-select-label": "" },
    })
    const withExplicitLabel = createMockItem({
      id: "opt-explicit",
      text: "Icon + Text",
      attrs: { "data-select-label": "  Custom Label  " },
    })
    const withoutLabel = createMockItem({
      id: "opt-text",
      text: "  Plain Text  ",
    })

    expect(getRovingItemLabel(withEmptyLabel)).toBe("")
    expect(getRovingItemLabel(withExplicitLabel)).toBe("Custom Label")
    expect(getRovingItemLabel(withoutLabel)).toBe("Plain Text")
  })

  it("supports configurable enabled-item selectors ([role=option] vs <button aria-pressed>) in pure Node", () => {
    expect(typeof (globalThis as { Element?: unknown }).Element).toBe(
      "undefined",
    )

    const optA = createMockItem({
      id: "opt-a",
      text: "Alpha",
      attrs: { role: "option" },
    })
    const slotA = createMockItem({
      id: "slot-a",
      text: "09:00",
      attrs: { "aria-pressed": "false" },
    })
    const slotDisabled = createMockItem({
      id: "slot-b",
      text: "09:30",
      attrs: { "aria-pressed": "false", "aria-disabled": "true" },
    })

    const enabledSlotSelector =
      'button[aria-pressed]:not(:disabled):not([aria-disabled="true"])'
    const focusableSlotSelector = "button[aria-pressed]:not(:disabled)"

    const container = createMockContainer((selector) => {
      if (selector === DEFAULT_OPTION_SELECTOR) return [optA]
      if (selector === enabledSlotSelector) return [slotA]
      if (selector === focusableSlotSelector) {
        return [slotA, slotDisabled]
      }
      return []
    })

    expect(getRovingItems(container)).toEqual([optA])
    expect(container.lastSelector).toBe(DEFAULT_OPTION_SELECTOR)

    expect(getRovingItems(container, enabledSlotSelector)).toEqual([slotA])
    expect(getRovingItems(container, focusableSlotSelector)).toEqual([
      slotA,
      slotDisabled,
    ])
    expect(getRovingItems(null)).toEqual([])
  })

  it("handles disabled items via ensureValidActiveOption on unmount/disable vs Slots focusable mode", () => {
    const store = createActiveOptionStore("opt-2")
    const opt1 = createMockItem({
      id: "opt-1",
      text: "One",
      attrs: { role: "option" },
    })
    const opt2 = createMockItem({
      id: "opt-2",
      text: "Two",
      attrs: { role: "option", "aria-disabled": "true" },
    })
    const opt3 = createMockItem({
      id: "opt-3",
      text: "Three",
      attrs: { role: "option", "aria-selected": "true" },
    })

    // Standard listbox mode: disabling or unmounting active item promotes preferred selected option
    const listboxContainer = createMockContainer(() => [opt1, opt3])
    const promoted = ensureValidActiveOption(store, listboxContainer, "opt-2", {
      reason: "disabled",
    })
    expect(promoted).toBe(opt3)
    expect(store.getActiveId()).toBe("opt-3")

    // Calling ensureValidActiveOption for a non-active id is a no-op
    expect(ensureValidActiveOption(store, listboxContainer, "opt-1")).toBeNull()
    expect(store.getActiveId()).toBe("opt-3")

    // Unmounting opt-3 falls back to first remaining item (opt-1)
    const afterUnmount = ensureValidActiveOption(
      store,
      createMockContainer(() => [opt1, opt3]),
      "opt-3",
      { reason: "unmount" },
    )
    expect(afterUnmount).toBe(opt1)
    expect(store.getActiveId()).toBe("opt-1")

    // Slots "focusable" mode: disabling active slot keeps it focusable and active while mounted
    const focusableSlotSelector = "button[aria-pressed]:not(:disabled)"
    const slotStore = createActiveOptionStore("opt-2")
    const focusableContainer = createMockContainer(() => [opt1, opt2, opt3])
    const kept = ensureValidActiveOption(
      slotStore,
      focusableContainer,
      "opt-2",
      {
        itemSelector: focusableSlotSelector,
        disabledBehavior: "focusable",
        reason: "disabled",
      },
    )
    expect(kept).toBe(opt2)
    expect(slotStore.getActiveId()).toBe("opt-2")

    // Unmounting even in "focusable" mode still evicts the unmounted id
    const evictedOnUnmount = ensureValidActiveOption(
      slotStore,
      focusableContainer,
      "opt-2",
      {
        itemSelector: focusableSlotSelector,
        disabledBehavior: "focusable",
        reason: "unmount",
      },
    )
    expect(evictedOnUnmount).toBe(opt3)
    expect(slotStore.getActiveId()).toBe("opt-3")

    // activatePreferredOption with empty list resets store to null
    expect(activatePreferredOption(slotStore, [])).toBeNull()
    expect(slotStore.getActiveId()).toBeNull()
  })

  it("supports injectable focus/scroll strategies (scrollIntoView vs preventScroll + reduced-motion-safe offsetTop)", () => {
    const item = createMockItem({
      id: "opt-5",
      text: "05",
      offsetTop: 220,
      offsetHeight: 40,
    })
    const container = createMockContainer(() => [item], {
      scrollTop: 0,
      scrollHeight: 600,
      clientHeight: 200,
    })

    // Strategy 1: option.focus() + scrollIntoView({ block: "nearest" })
    const scrollIntoViewStrategy = createScrollIntoViewFocusStrategy({
      block: "nearest",
    })
    scrollIntoViewStrategy(item, { container, index: 0, reason: "linear" })
    expect(item.focusCalls).toEqual([undefined])
    expect(item.scrollIntoViewCalls).toEqual([{ block: "nearest" }])

    // computeCenterScrollTop centers item in viewport and clamps to [0, maxScroll]
    expect(computeCenterScrollTop(container, item)).toBe(140)
    const topItem = createMockItem({
      id: "opt-0",
      text: "00",
      offsetTop: 0,
      offsetHeight: 40,
    })
    expect(computeCenterScrollTop(container, topItem)).toBe(0)
    const bottomItem = createMockItem({
      id: "opt-last",
      text: "59",
      offsetTop: 560,
      offsetHeight: 40,
    })
    expect(computeCenterScrollTop(container, bottomItem)).toBe(400)

    // Strategy 2: focus({ preventScroll: true }) + smooth offsetTop when motion allowed
    let reduced = false
    const centeredStrategy = createCenteredOffsetTopFocusStrategy({
      behavior: "smooth",
      prefersReducedMotion: () => reduced,
    })
    item.focusCalls.length = 0
    centeredStrategy(item, { container, index: 5, reason: "linear" })
    expect(item.focusCalls).toEqual([{ preventScroll: true }])
    expect(container.scrollToCalls).toEqual([{ top: 140, behavior: "smooth" }])
    expect(container.attrs.has("data-overflow-start")).toBe(true)
    expect(container.attrs.has("data-overflow-end")).toBe(true)

    // Under prefers-reduced-motion, behavior downgrades to "auto"
    reduced = true
    centeredStrategy(item, { container, index: 5, reason: "linear" })
    expect(container.scrollToCalls.at(-1)).toEqual({
      top: 140,
      behavior: "auto",
    })

    // Strategy 3: plain focus
    const plainStrategy = createPlainFocusStrategy()
    item.focusCalls.length = 0
    plainStrategy(item, { container, index: 0, reason: "grid" })
    expect(item.focusCalls).toEqual([undefined])
  })

  it("handles horizontal keys per configuration (ignore without preventDefault vs inter-column callback vs 2D grid)", () => {
    const items = [
      createMockItem({
        id: "a",
        text: "Alpha",
        rect: { top: 0, left: 0, width: 80, height: 36 },
      }),
      createMockItem({
        id: "b",
        text: "Beta",
        rect: { top: 0, left: 88, width: 80, height: 36 },
      }),
      createMockItem({
        id: "c",
        text: "Gamma",
        rect: { top: 44, left: 0, width: 80, height: 36 },
      }),
      createMockItem({
        id: "d",
        text: "Delta",
        rect: { top: 44, left: 88, width: 80, height: 36 },
      }),
    ]
    const container = createMockContainer(() => items)
    let activeEl: MockRovingItem | null = items[0] ?? null
    const store = createActiveOptionStore("a")

    // 1. Listbox mode: horizontalKeys: "ignore" leaves ArrowLeft/ArrowRight unprevented
    const leftIgnored = createMockKeyEvent("ArrowLeft")
    const rightIgnored = createMockKeyEvent("ArrowRight")
    expect(
      handleRovingKeyDown(leftIgnored, {
        container,
        store,
        horizontalKeys: "ignore",
        getActiveElement: () => activeEl,
      }).handled,
    ).toBe(false)
    expect(leftIgnored.prevented).toBe(false)
    expect(
      handleRovingKeyDown(rightIgnored, {
        container,
        store,
        horizontalKeys: "ignore",
        getActiveElement: () => activeEl,
      }).handled,
    ).toBe(false)
    expect(rightIgnored.prevented).toBe(false)

    // 2. Columns inter-column mode: horizontalKeys: "callback" prevents default and emits direction
    const shifts: Array<-1 | 1> = []
    const rightCol = createMockKeyEvent("ArrowRight")
    const leftCol = createMockKeyEvent("ArrowLeft")
    handleRovingKeyDown(rightCol, {
      container,
      store,
      horizontalKeys: "callback",
      onHorizontalNavigate: (dir) => shifts.push(dir),
      getActiveElement: () => activeEl,
    })
    handleRovingKeyDown(leftCol, {
      container,
      store,
      horizontalKeys: "callback",
      onHorizontalNavigate: (dir) => shifts.push(dir),
      getActiveElement: () => activeEl,
    })
    expect(rightCol.prevented).toBe(true)
    expect(leftCol.prevented).toBe(true)
    expect(shifts).toEqual([1, -1])

    // 3. Slots 2D grid mode: ArrowRight moves to index 1, ArrowDown moves to index 3
    const gridRight = createMockKeyEvent("ArrowRight")
    const resRight = handleRovingKeyDown(gridRight, {
      container,
      store,
      mode: "grid",
      getActiveElement: () => activeEl,
      focusItem: (item) => {
        activeEl = item as MockRovingItem
        item.focus()
      },
    })
    expect(gridRight.prevented).toBe(true)
    expect(resRight.index).toBe(1)
    expect(store.getActiveId()).toBe("b")

    const gridDown = createMockKeyEvent("ArrowDown")
    const resDown = handleRovingKeyDown(gridDown, {
      container,
      store,
      mode: "grid",
      getActiveElement: () => activeEl,
      focusItem: (item) => {
        activeEl = item as MockRovingItem
        item.focus()
      },
    })
    expect(gridDown.prevented).toBe(true)
    expect(resDown.index).toBe(3)
    expect(store.getActiveId()).toBe("d")
  })

  it("integrates linear roving, typeahead with strict data-select-label, mid-Space, disabled-activation guard, and popup entry", () => {
    let now = 10_000
    const optNewHaven = createMockItem({
      id: "nh",
      text: "New Haven",
      attrs: { role: "option" },
    })
    const optHiddenLabel = createMockItem({
      id: "hidden",
      text: "New York",
      attrs: { role: "option", "data-select-label": "" },
    })
    const optNewYork = createMockItem({
      id: "ny",
      text: "NYC",
      attrs: { role: "option", "data-select-label": "New York" },
    })
    const optDisabled = createMockItem({
      id: "dis",
      text: "Disabled",
      attrs: { "aria-pressed": "false", "aria-disabled": "true" },
    })
    const items = [optNewHaven, optHiddenLabel, optNewYork, optDisabled]
    const container = createMockContainer(() => items)
    const store = createActiveOptionStore(null)
    const typeahead = createTypeaheadMatcher({
      mode: "text",
      timeoutMs: 500,
      now: () => now,
    })

    let activeEl: MockRovingItem | null = null
    const focusStrategy = createScrollIntoViewFocusStrategy({
      block: "nearest",
    })
    const focusItem = (item: RovingItemElementLike) => {
      activeEl = item as MockRovingItem
      focusStrategy(item, { container, index: 0, reason: "linear" })
    }

    // Initial ArrowDown activates first item (none selected)
    const initialDown = createMockKeyEvent("ArrowDown")
    const initialRes = handleRovingKeyDown(initialDown, {
      container,
      store,
      typeahead,
      getActiveElement: () => activeEl,
      focusItem,
    })
    expect(initialRes.handled).toBe(true)
    expect(initialRes.item).toBe(optNewHaven)
    expect(initialDown.prevented).toBe(true)
    expect(store.getActiveId()).toBe("nh")

    // Type "n", "e", "w", " ", "y" -> skips optHiddenLabel (data-select-label="") and focuses optNewYork!
    for (const ch of ["n", "e", "w", " ", "y"]) {
      now += 60
      const ev = createMockKeyEvent(ch)
      const res = handleRovingKeyDown(ev, {
        container,
        store,
        typeahead,
        getActiveElement: () => activeEl,
        focusItem,
      })
      expect(res.handled).toBe(true)
      expect(ev.prevented).toBe(true)
    }
    expect(store.getActiveId()).toBe("ny")
    expect(optNewYork.clickCount).toBe(0)

    // After timeout expires, Space activates the currently focused option
    now += 600
    const spaceActivate = createMockKeyEvent(" ")
    handleRovingKeyDown(spaceActivate, {
      container,
      store,
      typeahead,
      getActiveElement: () => activeEl,
      focusItem,
    })
    expect(spaceActivate.prevented).toBe(true)
    expect(optNewYork.clickCount).toBe(1)

    // Focusable disabled item does NOT trigger click on Enter/Space
    activeEl = optDisabled
    const enterDisabled = createMockKeyEvent("Enter")
    handleRovingKeyDown(enterDisabled, {
      container,
      store,
      getActiveElement: () => activeEl,
      focusItem,
    })
    expect(optDisabled.clickCount).toBe(0)
  })
})

describe("PickerRovingNavigation — syncScrollOverflowAttributes", () => {
  it("toggles data-overflow-start and data-overflow-end directly on the scroll container across scroll positions", () => {
    const container = createMockContainer(() => [], {
      scrollTop: 0,
      scrollHeight: 400,
      clientHeight: 200,
    })

    // At top: only end overflows
    expect(syncScrollOverflowAttributes(container)).toEqual({
      overflowStart: false,
      overflowEnd: true,
    })
    expect(container.attrs.has("data-overflow-start")).toBe(false)
    expect(container.attrs.has("data-overflow-end")).toBe(true)

    // In middle: both start and end overflow
    container.scrollTop = 100
    expect(syncScrollOverflowAttributes(container)).toEqual({
      overflowStart: true,
      overflowEnd: true,
    })
    expect(container.attrs.has("data-overflow-start")).toBe(true)
    expect(container.attrs.has("data-overflow-end")).toBe(true)

    // At bottom (within 1 px subpixel tolerance): only start overflows
    container.scrollTop = 199.5
    expect(syncScrollOverflowAttributes(container)).toEqual({
      overflowStart: true,
      overflowEnd: false,
    })
    expect(container.attrs.has("data-overflow-start")).toBe(true)
    expect(container.attrs.has("data-overflow-end")).toBe(false)

    // Non-scrollable container: clears both attributes
    container.scrollHeight = 180
    container.scrollTop = 0
    expect(syncScrollOverflowAttributes(container)).toEqual({
      overflowStart: false,
      overflowEnd: false,
    })
    expect(container.attrs.has("data-overflow-start")).toBe(false)
    expect(container.attrs.has("data-overflow-end")).toBe(false)

    // Null/undefined container safely returns false without throwing
    expect(syncScrollOverflowAttributes(null)).toEqual({
      overflowStart: false,
      overflowEnd: false,
    })

    // Fallback path when container implements setAttribute/removeAttribute instead of toggleAttribute
    const attrMap = new Map<string, string>()
    const fallbackContainer: ScrollOverflowContainerLike = {
      scrollTop: 50,
      scrollHeight: 300,
      clientHeight: 100,
      setAttribute(name, value) {
        attrMap.set(name, value)
      },
      removeAttribute(name) {
        attrMap.delete(name)
      },
    }
    expect(syncScrollOverflowAttributes(fallbackContainer)).toEqual({
      overflowStart: true,
      overflowEnd: true,
    })
    expect(attrMap.get("data-overflow-start")).toBe("")
    expect(attrMap.get("data-overflow-end")).toBe("")
  })
})

describe("PickerRovingNavigation — React compatibility, modifier guards, and DOM type assignability", () => {
  it("works directly with React useSyncExternalStore in SSR and ignores modified navigation keys", () => {
    const store = createActiveOptionStore("slot-09-00")

    function Probe() {
      const activeId = useSyncExternalStore(
        store.subscribe,
        store.getActiveId,
        store.getActiveId,
      )
      return createElement("span", null, activeId ?? "none")
    }

    expect(renderToStaticMarkup(createElement(Probe))).toBe(
      "<span>slot-09-00</span>",
    )

    // Modifier combos (e.g. Alt+ArrowUp, Meta+ArrowDown, Ctrl+Home) are never hijacked
    const item = createMockItem({ id: "opt-1", text: "One" })
    const container = createMockContainer(() => [item])
    for (const ev of [
      createMockKeyEvent("ArrowUp", { altKey: true }),
      createMockKeyEvent("ArrowDown", { metaKey: true }),
      createMockKeyEvent("Home", { ctrlKey: true }),
    ]) {
      const res = handleRovingKeyDown(ev, {
        container,
        store,
        getActiveElement: () => item,
      })
      expect(res.handled).toBe(false)
      expect(ev.prevented).toBe(false)
    }

    // iOS overscroll bounds stay well-behaved
    const scroller = createMockContainer(() => [], {
      scrollTop: -12,
      scrollHeight: 400,
      clientHeight: 200,
    })
    expect(syncScrollOverflowAttributes(scroller)).toEqual({
      overflowStart: false,
      overflowEnd: true,
    })
    scroller.scrollTop = 215
    expect(syncScrollOverflowAttributes(scroller)).toEqual({
      overflowStart: true,
      overflowEnd: false,
    })
  })

  it("satisfies real DOM and React KeyboardEvent structural types with zero casts", () => {
    const checkDomTypes = (
      div: HTMLDivElement,
      btn: HTMLButtonElement,
      reactEvent: KeyboardEvent<HTMLDivElement>,
    ) => {
      const containerLike: RovingContainerElementLike = div
      const overflowLike: ScrollOverflowContainerLike = div
      const itemLike: RovingItemElementLike = btn
      const keyEventLike: RovingKeyboardEventLike = reactEvent
      return { containerLike, overflowLike, itemLike, keyEventLike }
    }
    expect(typeof checkDomTypes).toBe("function")
  })

  it("re-exports createTextTypeaheadMatcher from roving-core cleanly", () => {
    const now = 500
    const matcher = createTextTypeaheadMatcher({ now: () => now })
    expect(matcher.match("c", ["Apple", "Café", "Cherry"], -1)).toEqual({
      matchedIndex: 1,
      consumed: true,
      query: "c",
    })
  })

  it("handles malformed locale in getTypeaheadCollator safely and short-circuits ignored/horizontal grid keys without DOM or layout reads", () => {
    // 1. Malformed locales never throw RangeError and cache fallback collator
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const badCollator = getTypeaheadCollator("fr_FR")
      expect(badCollator.compare("abc", "ABC")).toBe(0)
      expect(getTypeaheadCollator("fr_FR")).toBe(badCollator)
      const wsCollator = getTypeaheadCollator("   ")
      expect(wsCollator.compare("a", "A")).toBe(0)
    } finally {
      warnSpy.mockRestore()
    }

    // 2. O(1) key pre-check skips querySelectorAll on ignored keys and non-Space chars without typeahead
    let queryCount = 0
    let rectCount = 0
    const makeGridItem = (id: string, top: number, left: number) => {
      const base = createMockItem({
        id,
        text: id,
        rect: { top, left, width: 60, height: 32 },
      })
      return {
        ...base,
        getBoundingClientRect() {
          rectCount += 1
          return { top, left, width: 60, height: 32 }
        },
      }
    }
    const items = [
      makeGridItem("g-0", 0, 0),
      makeGridItem("g-1", 0, 70),
      makeGridItem("g-2", 40, 0),
      makeGridItem("g-3", 40, 70),
    ]
    const container = createMockContainer(() => {
      queryCount += 1
      return items
    })

    for (const key of ["Tab", "Escape", "Shift", "Backspace", "a"]) {
      const ev = createMockKeyEvent(key)
      const res = handleRovingKeyDown(ev, {
        container,
        mode: "grid",
        getActiveElement: () => items[0],
      })
      expect(res.handled).toBe(false)
    }
    expect(queryCount).toBe(0)
    expect(rectCount).toBe(0)

    // 3. In grid mode, Home / End / ArrowRight / ArrowLeft perform ZERO getBoundingClientRect() calls
    for (const [key, expectedIdx] of [
      ["ArrowRight", 1],
      ["ArrowLeft", 0],
      ["End", 3],
      ["Home", 0],
    ] as const) {
      const ev = createMockKeyEvent(key)
      const res = handleRovingKeyDown(ev, {
        container,
        mode: "grid",
        getActiveElement: () => items[key === "ArrowLeft" ? 1 : 0],
      })
      expect(res.handled).toBe(true)
      expect(res.index).toBe(expectedIdx)
    }
    expect(rectCount).toBe(0)

    // 4. Vertical ArrowDown invokes spatial getBoundingClientRect() and lands on row below
    const downEv = createMockKeyEvent("ArrowDown")
    const downRes = handleRovingKeyDown(downEv, {
      container,
      mode: "grid",
      getActiveElement: () => items[0],
    })
    expect(downRes.handled).toBe(true)
    expect(downRes.index).toBe(2)
    expect(rectCount).toBeGreaterThan(0)
  })

  it("ignores IME composition events (isComposing or keyCode === 229) in handleRovingKeyDown without polluting typeahead", () => {
    const items = [
      createMockItem({ id: "opt-a", text: "Alpha" }),
      createMockItem({ id: "opt-b", text: "Bravo" }),
      createMockItem({ id: "opt-c", text: "Charlie" }),
    ]
    const container = createMockContainer(() => items)
    const store = createActiveOptionStore("opt-a")
    const matcher = createTypeaheadMatcher({ mode: "text" })

    const imeEvents: Array<RovingKeyboardEventLike & { prevented: boolean }> = [
      { ...createMockKeyEvent("b"), isComposing: true },
      { ...createMockKeyEvent("Enter"), isComposing: true },
      { ...createMockKeyEvent("ArrowDown"), isComposing: true },
      { ...createMockKeyEvent("b"), keyCode: 229 },
      { ...createMockKeyEvent("Enter"), keyCode: 229 },
      { ...createMockKeyEvent("ArrowDown"), keyCode: 229 },
      { ...createMockKeyEvent("c"), nativeEvent: { isComposing: true } },
      { ...createMockKeyEvent("c"), nativeEvent: { keyCode: 229 } },
    ]

    for (const ev of imeEvents) {
      const res = handleRovingKeyDown(ev, {
        container,
        store,
        typeahead: matcher,
        getActiveElement: () => items[0],
      })
      expect(res.handled).toBe(false)
      expect(res.kind).toBe("ignored")
      expect(ev.prevented).toBe(false)
    }

    expect(store.getActiveId()).toBe("opt-a")
    expect(items[0]!.clickCount).toBe(0)
    expect(matcher.getBuffer()).toBe("")

    // Normal non-IME typeahead still works cleanly right afterwards
    const normalEv = createMockKeyEvent("b")
    const normalRes = handleRovingKeyDown(normalEv, {
      container,
      store,
      typeahead: matcher,
      getActiveElement: () => items[0],
    })
    expect(normalRes.handled).toBe(true)
    expect(normalRes.kind).toBe("typeahead")
    expect(normalRes.index).toBe(1)
    expect(store.getActiveId()).toBe("opt-b")
  })

  it("batches initial centered scroll geometry reads strictly before scroll and overflow writes and cancels cleanly", async () => {
    const ops: string[] = []
    const makeTrackedColumn = (
      name: string,
      opts: {
        scrollHeight: number
        clientHeight: number
        targetOffsetTop: number
        targetOffsetHeight: number
      },
    ) => {
      const attrs = new Set<string>()
      let scrollTopVal = 0
      const target = {
        get offsetTop() {
          ops.push(`read:${name}:offsetTop`)
          return opts.targetOffsetTop
        },
        get offsetHeight() {
          ops.push(`read:${name}:offsetHeight`)
          return opts.targetOffsetHeight
        },
      }
      const container = {
        isConnected: true,
        get scrollHeight() {
          ops.push(`read:${name}:scrollHeight`)
          return opts.scrollHeight
        },
        get clientHeight() {
          ops.push(`read:${name}:clientHeight`)
          return opts.clientHeight
        },
        get scrollTop() {
          ops.push(`read:${name}:scrollTop`)
          return scrollTopVal
        },
        scrollTo(scrollOpts: ScrollToOptions) {
          ops.push(`write:${name}:scrollTo:${scrollOpts.top}`)
          scrollTopVal = scrollOpts.top ?? 0
        },
        toggleAttribute(attr: string, force?: boolean) {
          ops.push(`write:${name}:attr:${attr}=${Boolean(force)}`)
          if (force) attrs.add(attr)
          else attrs.delete(attr)
          return Boolean(force)
        },
        attrs,
      }
      return { container, target }
    }

    const hour = makeTrackedColumn("hour", {
      scrollHeight: 800,
      clientHeight: 200,
      targetOffsetTop: 320,
      targetOffsetHeight: 32,
    })
    const minute = makeTrackedColumn("minute", {
      scrollHeight: 600,
      clientHeight: 200,
      targetOffsetTop: 240,
      targetOffsetHeight: 32,
    })
    const cancelled = makeTrackedColumn("cancelled", {
      scrollHeight: 600,
      clientHeight: 200,
      targetOffsetTop: 180,
      targetOffsetHeight: 32,
    })

    const batcher = createCenteredScrollBatcher()
    batcher.schedule(hour.container, { getTarget: () => hour.target })
    batcher.schedule(minute.container, { getTarget: () => minute.target })
    const cancelThird = batcher.schedule(cancelled.container, {
      getTarget: () => cancelled.target,
    })
    // Overflow-only sync on same container must not clobber pending target centering
    batcher.schedule(hour.container, { syncOverflow: true })
    cancelThird()

    // Flush occurs in a microtask (before first paint)
    expect(ops).toHaveLength(0)
    await Promise.resolve()

    const firstWriteIdx = ops.findIndex((op) => op.startsWith("write:"))
    const lastReadIdx = ops.reduce(
      (last, op, idx) => (op.startsWith("read:") ? idx : last),
      -1,
    )
    expect(firstWriteIdx).toBeGreaterThan(0)
    expect(lastReadIdx).toBeLessThan(firstWriteIdx)
    // Cancelled column was never read or written
    expect(ops.some((op) => op.includes(":cancelled:"))).toBe(false)
    // Centered scrollTop & overflow attributes settled cleanly
    expect(hour.container.attrs.has("data-overflow-start")).toBe(true)
    expect(hour.container.attrs.has("data-overflow-end")).toBe(true)
    expect(minute.container.attrs.has("data-overflow-start")).toBe(true)
    expect(minute.container.attrs.has("data-overflow-end")).toBe(true)
    expect(ops).toContain("write:hour:scrollTo:236")
    expect(ops).toContain("write:minute:scrollTo:156")

    // Default shared scheduler works with onlyIfScrollable
    const nonScrollable = makeTrackedColumn("short", {
      scrollHeight: 160,
      clientHeight: 200,
      targetOffsetTop: 40,
      targetOffsetHeight: 32,
    })
    ops.length = 0
    scheduleCenteredScrollBatch(nonScrollable.container, {
      getTarget: () => nonScrollable.target,
      onlyIfScrollable: true,
    })
    await Promise.resolve()
    expect(ops.some((op) => op.includes(":scrollTo:"))).toBe(false)
    expect(nonScrollable.container.attrs.has("data-overflow-start")).toBe(false)
    expect(nonScrollable.container.attrs.has("data-overflow-end")).toBe(false)
  })
})
