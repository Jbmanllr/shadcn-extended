import { describe, expect, it, onTestFinished, vi } from "vitest"

import * as media from "@/lib/media-query-store"
import * as engine from "@/lib/responsive-engine"
import { checkOverflow } from "../../setup/overflow-budget"
import {
  createOverflowMeasurement,
  fitOverflow,
} from "@/lib/overflow-measurement"

function* suffix(count: number) {
  for (let start = count - 1; start >= 0; start--) {
    yield { start, end: count }
  }
}

describe("Core overflow measurement", () => {
  it("tries the entire row before reserving a trigger, including fractional gaps", () => {
    const fit = (inlineSize: number) =>
      fitOverflow({
        inlineSize,
        entries: [50.25, 40, 30],
        gap: 2.5,
        trigger: 20,
        policy: suffix,
      })
    expect(fit(125.25)).toEqual({ start: 0, end: 0, scrollable: false })
    expect(fit(125)).toEqual({ start: 2, end: 3, scrollable: false })
    expect(fit(115)).toEqual({ start: 1, end: 3, scrollable: false })
    expect(fit(20)).toEqual({ start: 0, end: 3, scrollable: false })
    expect(fit(19.75)).toEqual({ start: 0, end: 0, scrollable: true })
  })
  it("counts a separator and two gaps at each retained boundary", () => {
    const fit = (inlineSize: number) =>
      fitOverflow({
        inlineSize,
        entries: [30, 40, 50, 60],
        gap: 2.5,
        separator: 5,
        trigger: 20,
        policy: () => [
          { start: 1, end: 2 },
          { start: 1, end: 3 },
          { start: 0, end: 3 },
        ],
      })
    expect(fit(210)).toEqual({ start: 0, end: 0, scrollable: false })
    expect(fit(209.75)).toEqual({ start: 1, end: 2, scrollable: false })
    expect(fit(189.75)).toEqual({ start: 1, end: 3, scrollable: false })
    expect(fit(129.75)).toEqual({ start: 0, end: 3, scrollable: false })
    expect(fit(89.75)).toEqual({ start: 0, end: 0, scrollable: true })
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
