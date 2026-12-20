// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  registerGridDetector,
  type GridIntersectionsState,
} from "@/components/ui/shadcn-extended/grid-intersections-engine"

interface MockResizeEntryInput {
  readonly target: Element
  readonly width: number
  readonly height: number
}

interface MockLayoutStyle {
  gridTemplateColumns: string
  gridTemplateRows: string
  width: string
  height: string
  declaredCols: string
  columnGap?: string
  rowGap?: string
}

class MockResizeObserver {
  static instances: MockResizeObserver[] = []

  readonly callback: ResizeObserverCallback
  readonly observed = new Set<Element>()
  readonly observeCalls: Element[] = []
  readonly unobserveCalls: Element[] = []
  disconnected = false

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
    MockResizeObserver.instances.push(this)
  }

  observe(target: Element): void {
    this.observed.add(target)
    this.observeCalls.push(target)
  }

  unobserve(target: Element): void {
    this.observed.delete(target)
    this.unobserveCalls.push(target)
  }

  disconnect(): void {
    this.disconnected = true
    this.observed.clear()
  }

  deliver(items: readonly MockResizeEntryInput[]): void {
    const entries: ResizeObserverEntry[] = items.map(
      ({ target, width, height }) =>
        ({
          target,
          contentRect: {
            width,
            height,
            top: 0,
            left: 0,
            right: width,
            bottom: height,
            x: 0,
            y: 0,
            toJSON: () => ({}),
          } as DOMRectReadOnly,
          borderBoxSize: [{ inlineSize: width, blockSize: height }],
          contentBoxSize: [{ inlineSize: width, blockSize: height }],
          devicePixelContentBoxSize: [{ inlineSize: width, blockSize: height }],
        }) as unknown as ResizeObserverEntry,
    )
    this.callback(entries, this as unknown as ResizeObserver)
  }
}

function setupEngineHarness(initialStyle: MockLayoutStyle) {
  MockResizeObserver.instances = []
  const styleState = { ...initialStyle }

  const rafQueue = new Map<number, FrameRequestCallback>()
  let nextRafId = 1

  const origResizeObserver = globalThis.ResizeObserver
  const origRaf = globalThis.requestAnimationFrame
  const origCancelRaf = globalThis.cancelAnimationFrame
  const origGetComputedStyle = window.getComputedStyle

  globalThis.ResizeObserver =
    MockResizeObserver as unknown as typeof ResizeObserver
  globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
    const id = nextRafId++
    rafQueue.set(id, cb)
    return id
  }
  globalThis.cancelAnimationFrame = (id: number) => {
    rafQueue.delete(id)
  }

  const getComputedStyleSpy = vi
    .spyOn(window, "getComputedStyle")
    .mockImplementation(
      () =>
        ({
          gridTemplateColumns: styleState.gridTemplateColumns,
          gridTemplateRows: styleState.gridTemplateRows,
          width: styleState.width,
          height: styleState.height,
          columnGap: styleState.columnGap ?? "0px",
          rowGap: styleState.rowGap ?? "0px",
          paddingLeft: "0px",
          paddingRight: "0px",
          paddingTop: "0px",
          paddingBottom: "0px",
          borderLeftWidth: "0px",
          borderRightWidth: "0px",
          borderTopWidth: "0px",
          borderBottomWidth: "0px",
          boxSizing: "border-box",
          direction: "ltr",
          getPropertyValue: (name: string) => {
            if (name === "--_grid-cols") return styleState.declaredCols
            if (name === "--_frame-width") return "1px"
            return ""
          },
        }) as unknown as CSSStyleDeclaration,
    )

  const gridEl = document.createElement("div")
  gridEl.setAttribute("data-slot", "grid")
  gridEl.setAttribute("data-frame", "all")
  gridEl.setAttribute("data-guides", "both")

  const gutterEl = document.createElement("span")
  gutterEl.setAttribute("data-grid-gutter", "")
  gridEl.appendChild(gutterEl)

  const anchorEl = document.createElement("span")
  anchorEl.setAttribute("data-slot", "grid-intersections")
  gridEl.appendChild(anchorEl)

  document.body.appendChild(gridEl)

  const states: GridIntersectionsState[] = []
  const flushRaf = () => {
    const pending = Array.from(rafQueue.entries())
    rafQueue.clear()
    for (const [, cb] of pending) {
      cb(16)
    }
  }

  const cleanup = () => {
    gridEl.remove()
    getComputedStyleSpy.mockRestore()
    globalThis.ResizeObserver = origResizeObserver
    globalThis.requestAnimationFrame = origRaf
    globalThis.cancelAnimationFrame = origCancelRaf
    window.getComputedStyle = origGetComputedStyle
  }

  return {
    gridEl,
    gutterEl,
    anchorEl,
    states,
    styleState,
    flushRaf,
    getObserver: () => {
      const ro = MockResizeObserver.instances[0]
      if (!ro) throw new Error("Expected ResizeObserver instance")
      return ro
    },
    getLineProbes: () => Array.from(gutterEl.querySelectorAll("i")),
    cleanup,
  }
}

describe("GridDetectorCoordinator line-probe readiness", () => {
  const cleanups: Array<() => void> = []

  const runCleanup = (fn: () => void) => {
    const index = cleanups.indexOf(fn)
    if (index !== -1) {
      cleanups.splice(index, 1)
    }
    fn()
  }

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()!()
    }
  })

  it("holds publication until every active line probe delivers, even when probes arrive out of order on mount, growth, or shrink", () => {
    const harness = setupEngineHarness({
      gridTemplateColumns: "100px 100px",
      gridTemplateRows: "80px 80px",
      width: "200px",
      height: "160px",
      declaredCols: "2",
    })
    cleanups.push(harness.cleanup)

    const unregister = registerGridDetector(harness.gridEl, {
      anchorEl: harness.anchorEl,
      onState: (state) => {
        harness.states.push(state)
      },
    })
    cleanups.push(unregister)

    const ro = harness.getObserver()
    const initialProbes = harness.getLineProbes()
    expect(initialProbes).toHaveLength(2)

    // Out-of-order initial delivery: line 2 arrives while line 1 (index 0) is still undefined.
    ro.deliver([
      { target: harness.gridEl, width: 200, height: 160 },
      { target: initialProbes[1], width: 100, height: 80 },
    ])
    harness.flushRaf()
    expect(harness.states).toHaveLength(0)

    // Once line 1 arrives, all active line probes are defined and the snapshot publishes.
    ro.deliver([{ target: initialProbes[0], width: 100, height: 80 }])
    harness.flushRaf()
    expect(harness.states).toHaveLength(1)
    expect(harness.states[0]?.snapshot?.colCount).toBe(2)

    // Grow grid from 2 -> 4 columns; syncLineProbes adds line 3 and line 4 probes.
    harness.styleState.gridTemplateColumns = "100px 100px 100px 100px"
    harness.styleState.width = "400px"
    harness.styleState.declaredCols = "4"
    ro.deliver([{ target: harness.gridEl, width: 400, height: 160 }])
    harness.flushRaf()
    expect(harness.states).toHaveLength(1)

    const expandedProbes = harness.getLineProbes()
    expect(expandedProbes).toHaveLength(4)

    // Out-of-order expansion delivery: line 4 arrives before line 3 (sparse hole at index 2).
    ro.deliver([{ target: expandedProbes[3], width: 300, height: 160 }])
    harness.flushRaf()
    expect(harness.states).toHaveLength(1)

    // Once line 3 arrives, every index 0..3 is defined and the 4-column snapshot publishes.
    ro.deliver([{ target: expandedProbes[2], width: 200, height: 160 }])
    harness.flushRaf()
    expect(harness.states).toHaveLength(2)
    expect(harness.states[1]?.snapshot?.colCount).toBe(4)

    // Shrink with a missing intermediate slot: fresh 3-probe grid where line 1 and line 3 arrive
    // (leaving index 1 undefined), then grid shrinks to 2 columns (truncating length to 2 with hole at index 1).
    runCleanup(unregister)
    runCleanup(harness.cleanup)

    const shrinkHarness = setupEngineHarness({
      gridTemplateColumns: "100px 100px 100px",
      gridTemplateRows: "80px 80px",
      width: "300px",
      height: "160px",
      declaredCols: "3",
    })
    cleanups.push(shrinkHarness.cleanup)

    const guide3 = document.createElement("span")
    guide3.setAttribute("data-slot", "grid-guide")
    guide3.setAttribute("data-line", "3")
    shrinkHarness.gridEl.appendChild(guide3)

    const unregisterShrink = registerGridDetector(shrinkHarness.gridEl, {
      anchorEl: shrinkHarness.anchorEl,
      onState: (state) => {
        shrinkHarness.states.push(state)
      },
    })
    cleanups.push(unregisterShrink)

    const roShrink = shrinkHarness.getObserver()
    const threeProbes = shrinkHarness.getLineProbes()
    expect(threeProbes).toHaveLength(3)

    // Deliver line 1 and line 3 only (line 2 at index 1 stays undefined).
    roShrink.deliver([
      { target: shrinkHarness.gridEl, width: 300, height: 160 },
      { target: threeProbes[0], width: 200, height: 80 },
      { target: threeProbes[2], width: 200, height: 160 },
    ])
    shrinkHarness.flushRaf()
    expect(shrinkHarness.states).toHaveLength(0)

    // Shrink grid to 2 columns: columnEnds truncates from [200, undefined, 200] to [200, undefined].
    shrinkHarness.styleState.gridTemplateColumns = "100px 100px"
    shrinkHarness.styleState.width = "200px"
    shrinkHarness.styleState.declaredCols = "2"
    roShrink.deliver([
      { target: shrinkHarness.gridEl, width: 200, height: 160 },
    ])
    shrinkHarness.flushRaf()
    expect(shrinkHarness.states).toHaveLength(0)

    // Delivering line 2 fills the missing slot and publishes.
    roShrink.deliver([{ target: threeProbes[1], width: 100, height: 80 }])
    shrinkHarness.flushRaf()
    expect(shrinkHarness.states).toHaveLength(1)
    expect(shrinkHarness.states[0]?.snapshot?.colCount).toBe(2)
  })

  it("unobserves documentElement when data-responsive leaves viewport mode and preserves root scope/grid ownership", async () => {
    const harness = setupEngineHarness({
      gridTemplateColumns: "100px 100px",
      gridTemplateRows: "80px 80px",
      width: "200px",
      height: "160px",
      declaredCols: "2",
    })
    cleanups.push(harness.cleanup)

    harness.gridEl.setAttribute("data-responsive", "viewport")
    const unregister = registerGridDetector(harness.gridEl, {
      anchorEl: harness.anchorEl,
      onState: (state) => {
        harness.states.push(state)
      },
    })
    cleanups.push(unregister)

    const ro = harness.getObserver()
    expect(ro.observed.has(document.documentElement)).toBe(true)

    // Switch viewport -> container explicitly: documentElement must be unobserved.
    harness.gridEl.setAttribute("data-responsive", "container")
    await Promise.resolve()
    expect(ro.observed.has(document.documentElement)).toBe(false)
    expect(ro.unobserveCalls).toContain(document.documentElement)

    // Settle pending geometry flush, then verify documentElement resizes are ignored in container mode.
    const probes = harness.getLineProbes()
    ro.deliver([
      { target: harness.gridEl, width: 200, height: 160 },
      { target: probes[0], width: 100, height: 80 },
      { target: probes[1], width: 100, height: 80 },
    ])
    harness.flushRaf()
    expect(harness.states).toHaveLength(1)

    const styleCallsBefore = vi.mocked(window.getComputedStyle).mock.calls
      .length
    ro.deliver([{ target: document.documentElement, width: 1280, height: 800 }])
    harness.flushRaf()
    expect(vi.mocked(window.getComputedStyle).mock.calls.length).toBe(
      styleCallsBefore,
    )

    // Switch container -> viewport re-observes documentElement, and removing data-responsive unobserves it again.
    harness.gridEl.setAttribute("data-responsive", "viewport")
    await Promise.resolve()
    expect(ro.observed.has(document.documentElement)).toBe(true)

    harness.gridEl.removeAttribute("data-responsive")
    await Promise.resolve()
    expect(ro.observed.has(document.documentElement)).toBe(false)

    runCleanup(unregister)
    runCleanup(harness.cleanup)

    // Guard check: when document.documentElement is already observed as grid-scope,
    // toggling data-responsive must neither double-observe nor unobserve documentElement.
    document.documentElement.setAttribute("data-slot", "grid-scope")
    try {
      const rootScopeHarness = setupEngineHarness({
        gridTemplateColumns: "100px 100px",
        gridTemplateRows: "80px 80px",
        width: "200px",
        height: "160px",
        declaredCols: "2",
      })
      cleanups.push(rootScopeHarness.cleanup)

      const unregisterRootScope = registerGridDetector(
        rootScopeHarness.gridEl,
        {
          anchorEl: rootScopeHarness.anchorEl,
          onState: (state) => {
            rootScopeHarness.states.push(state)
          },
        },
      )
      cleanups.push(unregisterRootScope)

      const roRoot = rootScopeHarness.getObserver()
      const observeCountBefore = roRoot.observeCalls.filter(
        (el) => el === document.documentElement,
      ).length
      expect(observeCountBefore).toBe(1)
      expect(roRoot.observed.has(document.documentElement)).toBe(true)

      rootScopeHarness.gridEl.setAttribute("data-responsive", "viewport")
      await Promise.resolve()
      expect(
        roRoot.observeCalls.filter((el) => el === document.documentElement)
          .length,
      ).toBe(1)

      rootScopeHarness.gridEl.setAttribute("data-responsive", "container")
      await Promise.resolve()
      expect(roRoot.observed.has(document.documentElement)).toBe(true)
      expect(roRoot.unobserveCalls).not.toContain(document.documentElement)
    } finally {
      document.documentElement.removeAttribute("data-slot")
    }
  })
})
