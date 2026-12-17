import { describe, expect, it, onTestFinished, vi } from "vitest"

import * as media from "@/lib/media-query-store"
import * as engine from "@/lib/responsive-engine"
import { checkOverflow } from "../../setup/overflow-budget"
import {
  createOverflowMeasurement,
  SCROLLABLE_OVERFLOW,
  type OverflowLayout,
} from "@/lib/overflow-measurement"

function* suffix(count: number) {
  for (let start = count - 1; start >= 0; start--) {
    yield { start, end: count }
  }
}

function createMeasurementHarness(columnGap = "2px") {
  const observed = new Map<Element, ResizeObserverOptions | undefined>()
  let resize: ((entries: ResizeObserverEntry[]) => void) | undefined
  class Observer {
    constructor(callback: ResizeObserverCallback) {
      resize = (entries) => callback(entries, this)
    }
    observe(target: Element, options?: ResizeObserverOptions) {
      observed.set(target, options)
    }
    unobserve(target: Element) {
      observed.delete(target)
    }
    disconnect() {
      observed.clear()
    }
  }
  let gapStyle = columnGap
  vi.stubGlobal("ResizeObserver", Observer)
  vi.stubGlobal("getComputedStyle", () => ({ columnGap: gapStyle }))
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  const deliver = (
    target: Element,
    inlineSize: number,
  ): ResizeObserverEntry => ({
    target,
    get contentBoxSize() {
      return [{ inlineSize, blockSize: 1 }]
    },
    borderBoxSize: [{ inlineSize, blockSize: 1 }],
    devicePixelContentBoxSize: [],
    get contentRect(): DOMRectReadOnly {
      throw new Error("Use the reported inline size")
    },
  })
  return {
    observed,
    deliver,
    resize: (entries: ResizeObserverEntry[]) => resize!(entries),
    setColumnGap: (value: string) => {
      gapStyle = value
    },
  }
}

describe("Core overflow measurement", () => {
  it("tries the entire row before reserving a trigger, including fractional gaps", () => {
    const harness = createMeasurementHarness("2.5px")
    const row = {} as Element
    const gapProbe = {} as Element
    const trigger = {} as Element
    const entryWidths = [50.25, 40, 30]
    const entries = entryWidths.map(() => ({}) as Element)
    let latest: OverflowLayout = SCROLLABLE_OVERFLOW
    const list = createOverflowMeasurement(row, (layout) => {
      latest = layout
    })
    list.update({ entries, trigger, gapProbe, policy: suffix })
    harness.resize([
      harness.deliver(gapProbe, 2.5),
      harness.deliver(trigger, 20),
      ...entries.map((entry, index) =>
        harness.deliver(entry, entryWidths[index]),
      ),
    ])
    const fit = (inlineSize: number) => {
      harness.resize([harness.deliver(row, inlineSize)])
      return latest
    }
    expect(fit(125.25)).toEqual({ start: 0, end: 0, scrollable: false })
    expect(fit(125)).toEqual({ start: 2, end: 3, scrollable: false })
    expect(fit(115)).toEqual({ start: 1, end: 3, scrollable: false })
    expect(fit(20)).toEqual({ start: 0, end: 3, scrollable: false })
    expect(fit(19.75)).toEqual({ start: 0, end: 0, scrollable: true })
    list.disconnect()
  })
  it("counts a separator and two gaps at each retained boundary", () => {
    const harness = createMeasurementHarness("2.5px")
    const row = {} as Element
    const gapProbe = {} as Element
    const trigger = {} as Element
    const separator = {} as Element
    const entryWidths = [30, 40, 50, 60]
    const entries = entryWidths.map(() => ({}) as Element)
    let latest: OverflowLayout = SCROLLABLE_OVERFLOW
    const list = createOverflowMeasurement(row, (layout) => {
      latest = layout
    })
    list.update({
      entries,
      trigger,
      separator: { element: separator, box: "border-box" },
      gapProbe,
      policy: () => [
        { start: 1, end: 2 },
        { start: 1, end: 3 },
        { start: 0, end: 3 },
      ],
    })
    harness.resize([
      harness.deliver(gapProbe, 2.5),
      harness.deliver(trigger, 20),
      harness.deliver(separator, 5),
      ...entries.map((entry, index) =>
        harness.deliver(entry, entryWidths[index]),
      ),
    ])
    const fit = (inlineSize: number) => {
      harness.resize([harness.deliver(row, inlineSize)])
      return latest
    }
    expect(fit(210)).toEqual({ start: 0, end: 0, scrollable: false })
    expect(fit(209.75)).toEqual({ start: 1, end: 2, scrollable: false })
    expect(fit(189.75)).toEqual({ start: 1, end: 3, scrollable: false })
    expect(fit(129.75)).toEqual({ start: 0, end: 3, scrollable: false })
    expect(fit(89.75)).toEqual({ start: 0, end: 0, scrollable: true })
    list.disconnect()
  })
  it("observes separator with its requested box option and defers remounted trigger or separator until delivery", () => {
    const harness = createMeasurementHarness("2px")
    const row = {} as Element
    const gapProbe = {} as Element
    const trigger = {} as Element
    const separator = {} as Element
    const entries = [{} as Element, {} as Element]
    const change = vi.fn()
    const list = createOverflowMeasurement(row, change)
    list.update({
      entries,
      trigger,
      separator: { element: separator, box: "border-box" },
      gapProbe,
      policy: suffix,
    })
    expect(harness.observed.get(separator)).toEqual({ box: "border-box" })
    expect(harness.observed.get(trigger)).toBeUndefined()

    harness.resize([
      harness.deliver(row, 120),
      harness.deliver(gapProbe, 2),
      harness.deliver(trigger, 20),
      harness.deliver(separator, 6),
      harness.deliver(entries[0], 40),
      harness.deliver(entries[1], 40),
    ])
    expect(change).toHaveBeenCalledTimes(1)
    expect(change).toHaveBeenLastCalledWith({
      start: 0,
      end: 0,
      scrollable: false,
    })

    // Remount trigger while entries remain cached: no spurious SCROLLABLE_OVERFLOW before delivery.
    const nextTrigger = {} as Element
    list.update({
      entries,
      trigger: nextTrigger,
      separator: { element: separator, box: "border-box" },
      gapProbe,
      policy: suffix,
    })
    expect(change).toHaveBeenCalledTimes(1)
    harness.resize([harness.deliver(nextTrigger, 20)])
    expect(change).toHaveBeenCalledTimes(1)

    // Remount separator while entries remain cached: also waits for observer delivery.
    const nextSeparator = {} as Element
    list.update({
      entries,
      trigger: nextTrigger,
      separator: { element: nextSeparator, box: "border-box" },
      gapProbe,
      policy: suffix,
    })
    expect(harness.observed.get(nextSeparator)).toEqual({ box: "border-box" })
    expect(change).toHaveBeenCalledTimes(1)
    harness.resize([harness.deliver(nextSeparator, 6)])
    expect(change).toHaveBeenCalledTimes(1)

    // A delivered 0 width on the trigger still falls back to SCROLLABLE_OVERFLOW.
    harness.resize([harness.deliver(nextTrigger, 0)])
    expect(change).toHaveBeenCalledTimes(2)
    expect(change).toHaveBeenLastCalledWith(SCROLLABLE_OVERFLOW)

    // Recover with positive trigger width, then switch columnGap to a percentage (gap = NaN).
    harness.resize([harness.deliver(nextTrigger, 20)])
    expect(change).toHaveBeenLastCalledWith({
      start: 0,
      end: 0,
      scrollable: false,
    })
    harness.setColumnGap("5%")
    harness.resize([harness.deliver(gapProbe, 10)])
    expect(change).toHaveBeenLastCalledWith(SCROLLABLE_OVERFLOW)

    list.disconnect()
  })
  it("uses the reported allocation without rebuilding configuration or subscribing per entry", () => {
    const row = {} as Element
    const gapProbe = {} as Element
    const trigger = {} as Element
    const entries = Array.from({ length: 6 }, () => ({}) as Element)
    const observed = new Set<Element>()
    let resize: (entries: ResizeObserverEntry[]) => void
    class Observer {
      constructor(callback: ResizeObserverCallback) {
        resize = (entries) => callback(entries, this)
      }
      observe(target: Element) {
        observed.add(target)
      }
      unobserve(target: Element) {
        observed.delete(target)
      }
      disconnect() {
        observed.clear()
      }
    }
    const add = vi.fn()
    vi.stubGlobal("window", {
      matchMedia: () => ({
        addEventListener: add,
        removeEventListener: vi.fn(),
      }),
    })
    vi.stubGlobal("ResizeObserver", Observer)
    vi.stubGlobal("getComputedStyle", () => ({ columnGap: "2px" }))
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    const parses = vi.spyOn(globalThis, "parseFloat")
    const compilations = [
      vi.spyOn(engine, "compileResponsiveTable"),
      vi.spyOn(engine, "compileBreakpointTierTable"),
      vi.spyOn(engine, "compileBreakpointCascade"),
    ]
    const subscribe = vi.spyOn(media, "subscribeMediaQuery")
    const change = vi.fn()
    const list = createOverflowMeasurement(row, change)
    function addEntries(count: number) {
      list.update({
        entries: entries.slice(0, count),
        trigger,
        gapProbe,
        policy: suffix,
      })
      checkOverflow("Core", `add up to ${count}`, {
        subscriptions: subscribe.mock.calls.length,
        listeners: add.mock.calls.length,
      })
    }
    addEntries(2)
    addEntries(6)
    expect(observed.size).toBe(9)
    const deliver = (
      target: Element,
      inlineSize: number,
    ): ResizeObserverEntry => ({
      target,
      get contentBoxSize() {
        return [{ inlineSize, blockSize: 1 }]
      },
      borderBoxSize: [{ inlineSize, blockSize: 1 }],
      devicePixelContentBoxSize: [],
      get contentRect(): DOMRectReadOnly {
        throw new Error("Use the reported inline size")
      },
    })
    const spacing = deliver(gapProbe, 2)
    const delivery = vi.spyOn(spacing, "contentBoxSize", "get")
    resize!([
      deliver(row, 250),
      spacing,
      deliver(trigger, 20),
      ...entries.map((entry) => deliver(entry, 40)),
    ])
    expect(parses).not.toHaveBeenCalled()
    expect(delivery).toHaveBeenCalledOnce()
    for (const [width, start, end] of [
      [249, 5, 6],
      [110, 2, 6],
      [250, 0, 0],
    ]) {
      parses.mockClear()
      resize!([deliver(row, width)])
      expect(change).toHaveBeenLastCalledWith({ start, end, scrollable: false })
      checkOverflow("Core", `allocate ${width}`, {
        parses: parses.mock.calls.length,
        compilations: compilations.reduce(
          (total, spy) => total + spy.mock.calls.length,
          0,
        ),
        subscriptions: subscribe.mock.calls.length,
        listeners: add.mock.calls.length,
      })
    }
    expect(delivery).toHaveBeenCalledOnce()
    list.disconnect()
    expect(observed.size).toBe(0)

    // Seed each operation through the same instrumentation used by the row.
    parseFloat("2px")
    engine.compileBreakpointCascade({
      allTiers: ["base"],
      fallbackValue: "dropdown",
      getExplicitValue: () => undefined,
      getValueKey: String,
    })
    expect(() =>
      checkOverflow("controlled", "shrink", {
        parses: parses.mock.calls.length,
      }),
    ).toThrow("OV5 parses measured 1")
    expect(() =>
      checkOverflow("controlled", "shrink", {
        compilations: compilations.reduce(
          (total, spy) => total + spy.mock.calls.length,
          0,
        ),
      }),
    ).toThrow("OV5 compilations measured 1")

    // Two logical subscriptions share one browser listener.
    const release = media.subscribeMediaQuery("(min-width: 20rem)", vi.fn())
    expect(() =>
      checkOverflow("controlled", "add entry", {
        subscriptions: subscribe.mock.calls.length,
      }),
    ).toThrow("OV6 subscriptions measured 1")
    expect(() =>
      checkOverflow("controlled", "add entry", {
        listeners: add.mock.calls.length,
      }),
    ).toThrow("OV6 listeners measured 1")
    const releaseSecond = media.subscribeMediaQuery(
      "(min-width: 20rem)",
      vi.fn(),
    )
    expect(subscribe).toHaveBeenCalledTimes(2)
    expect(add).toHaveBeenCalledTimes(1)
    release()
    releaseSecond()
  })
})
