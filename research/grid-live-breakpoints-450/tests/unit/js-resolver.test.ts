// @vitest-environment jsdom
import { act, createElement, type CSSProperties } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest"

import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"

import { createTestRoot } from "../../../../tests/setup/react-client"
import {
  getJsResolverMetrics,
  JsGridBreakpointScope,
  parseCssLengthToPx,
} from "../../prototypes/js-resolver-scope"

const MATCH_MEDIA_WIDTH_RE =
  /\(\s*(?:width\s*>=\s*|min-width\s*:\s*)(\+?(?:\d+(?:\.\d+)?|\.\d+))\s*(px|rem|em)\s*\)/i

function installViewportMatchMedia(initialWidthPx: number) {
  let viewportWidthPx = initialWidthPx
  const created = new Map<
    string,
    Set<{
      readonly query: string
      readonly listeners: Set<EventListener>
      readonly mql: MediaQueryList
    }>
  >()

  const evaluateQuery = (query: string): boolean => {
    const match = MATCH_MEDIA_WIDTH_RE.exec(query)
    if (match === null) {
      return false
    }
    const px = parseCssLengthToPx(`${match[1]}${match[2]}`, 16, 16)
    return px !== null && viewportWidthPx >= px
  }

  const matchMedia = vi.fn((query: string): MediaQueryList => {
    const listeners = new Set<EventListener>()
    const mql = {
      media: query,
      get matches() {
        return evaluateQuery(query)
      },
      onchange: null,
      addEventListener(type: string, listener: EventListener) {
        if (type === "change") {
          listeners.add(listener)
        }
      },
      removeEventListener(type: string, listener: EventListener) {
        if (type === "change") {
          listeners.delete(listener)
        }
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    } as unknown as MediaQueryList

    const record = { query, listeners, mql }
    let bucket = created.get(query)
    if (bucket === undefined) {
      bucket = new Set()
      created.set(query, bucket)
    }
    bucket.add(record)
    return mql
  })

  vi.stubGlobal("matchMedia", matchMedia)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  return {
    matchMedia,
    setWidth(nextWidthPx: number) {
      const prevMatches = new Map<string, boolean>()
      for (const query of created.keys()) {
        prevMatches.set(query, evaluateQuery(query))
      }
      viewportWidthPx = nextWidthPx
      for (const [query, bucket] of created) {
        const nextMatches = evaluateQuery(query)
        if (prevMatches.get(query) === nextMatches) {
          continue
        }
        const event = {
          type: "change",
          matches: nextMatches,
          media: query,
        } as unknown as MediaQueryListEvent
        for (const record of [...bucket]) {
          for (const listener of [...record.listeners]) {
            listener(event)
          }
        }
      }
    },
    getQueries(): string[] {
      return [...created.keys()]
    },
    getActiveNativeListenerCount(): number {
      let total = 0
      for (const bucket of created.values()) {
        for (const record of bucket) {
          total += record.listeners.size
        }
      }
      return total
    },
  }
}

interface FakeResizeObserverRecord {
  readonly callback: ResizeObserverCallback
  readonly observed: Set<Element>
  disconnected: boolean
}

function installFakeResizeObserver() {
  const instances = new Set<FakeResizeObserverRecord>()

  class FakeResizeObserver implements ResizeObserver {
    private readonly record: FakeResizeObserverRecord

    constructor(callback: ResizeObserverCallback) {
      this.record = {
        callback,
        observed: new Set(),
        disconnected: false,
      }
      instances.add(this.record)
    }

    observe(target: Element): void {
      if (!this.record.disconnected) {
        this.record.observed.add(target)
      }
    }

    unobserve(target: Element): void {
      this.record.observed.delete(target)
    }

    disconnect(): void {
      this.record.disconnected = true
      this.record.observed.clear()
      instances.delete(this.record)
    }
  }

  vi.stubGlobal("ResizeObserver", FakeResizeObserver)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  return {
    emit(target: Element, inlineSize: number, blockSize = 200) {
      const entry = {
        target,
        contentRect: {
          x: 0,
          y: 0,
          width: inlineSize,
          height: blockSize,
          top: 0,
          left: 0,
          right: inlineSize,
          bottom: blockSize,
          toJSON: () => ({}),
        },
        contentBoxSize: [{ inlineSize, blockSize }],
        borderBoxSize: [{ inlineSize, blockSize }],
        devicePixelContentBoxSize: [{ inlineSize, blockSize }],
      } as unknown as ResizeObserverEntry

      for (const record of [...instances]) {
        if (!record.disconnected && record.observed.has(target)) {
          record.callback([entry], {} as ResizeObserver)
        }
      }
    },
    getObservedElements(): Element[] {
      const out: Element[] = []
      for (const record of instances) {
        for (const el of record.observed) {
          out.push(el)
        }
      }
      return out
    },
    getActiveInstanceCount(): number {
      return instances.size
    },
  }
}

afterEach(() => {
  document.documentElement.style.fontSize = ""
  document.documentElement.style.removeProperty("--breakpoint-sm")
  getJsResolverMetrics().reset()
})

describe("parseCssLengthToPx", () => {
  it("converts px, rem (at 16px and 20px), and em lengths to pixels", () => {
    expect(parseCssLengthToPx("816px", 16, 16)).toBe(816)
    expect(parseCssLengthToPx("0px", 16, 16)).toBe(0)
    expect(parseCssLengthToPx(" 48.5px ", 20, 14)).toBe(48.5)
    expect(parseCssLengthToPx("48rem", 16, 14)).toBe(768)
    expect(parseCssLengthToPx("48rem", 20, 14)).toBe(960)
    expect(parseCssLengthToPx("28rem", 20, 16)).toBe(560)
    expect(parseCssLengthToPx("28em", 16, 16)).toBe(448)
    expect(parseCssLengthToPx("28em", 16, 20)).toBe(560)
    expect(parseCssLengthToPx(".5rem", 16, 16)).toBe(8)
    expect(parseCssLengthToPx("+40rem", 16, 16)).toBe(640)
    expect(parseCssLengthToPx("48REM", 16, 16)).toBe(768)
    // Defaults to 16px root and element font size when omitted.
    expect(parseCssLengthToPx("48rem")).toBe(768)
    expect(parseCssLengthToPx("28em", 20)).toBe(560)
  })

  it("rejects invalid, negative, unitless, percentage, calc, and injection lengths", () => {
    expect(parseCssLengthToPx("")).toBeNull()
    expect(parseCssLengthToPx("   ")).toBeNull()
    expect(parseCssLengthToPx("816")).toBeNull()
    expect(parseCssLengthToPx("-10px")).toBeNull()
    expect(parseCssLengthToPx("-1rem")).toBeNull()
    expect(parseCssLengthToPx("48re")).toBeNull()
    expect(parseCssLengthToPx("48.px")).toBeNull()
    expect(parseCssLengthToPx("50%")).toBeNull()
    expect(parseCssLengthToPx("40vw")).toBeNull()
    expect(parseCssLengthToPx("calc(48rem + 1px)")).toBeNull()
    expect(parseCssLengthToPx("48rem; color: red")).toBeNull()
    expect(parseCssLengthToPx("NaNpx")).toBeNull()
    expect(parseCssLengthToPx("Infinitypx")).toBeNull()
    expect(parseCssLengthToPx("48rem", 0, 16)).toBeNull()
    expect(parseCssLengthToPx("48rem", Number.NaN, 16)).toBeNull()
    expect(parseCssLengthToPx("28em", 16, 0)).toBeNull()
  })
})

describe("JsGridBreakpointScope — viewport mode (matchMedia)", () => {
  it("isolates Preview 1 at 790px when md moves 768px -> 816px, incurs O(descendants) writes per crossing, restores cleanly, and creates zero stylesheets", () => {
    const media = installViewportMatchMedia(790)
    const root = createTestRoot()
    const styleTagsBefore = document.querySelectorAll("style").length
    const adoptedBefore = document.adoptedStyleSheets?.length ?? 0

    const renderPreview = (overrideMd: string | undefined) =>
      createElement(
        "div",
        null,
        createElement(
          JsGridBreakpointScope,
          {
            viewport: overrideMd ? { md: overrideMd } : undefined,
            "data-testid": "preview-scope",
          },
          createElement(
            Grid,
            {
              responsive: "viewport",
              columns: { base: 1, sm: 2, md: 3, lg: 4 },
              id: "preview-grid",
            },
            createElement(GridCell, {
              colStart: { base: 1, md: 2 },
              rowStart: { base: 1, md: 2 },
              colSpan: { base: 1, sm: 1, md: 2, lg: 3 },
              rowSpan: { base: 1, md: 2 },
              id: "preview-cell",
            }),
            createElement(GridMark, {
              x: { base: 1, sm: 2, md: 3 },
              y: { base: "start", md: "end" },
              id: "preview-mark",
            }),
          ),
        ),
        createElement(
          Grid,
          {
            responsive: "viewport",
            columns: { base: 1, sm: 2, md: 3, lg: 4 },
            id: "sibling-grid",
          },
          createElement(GridCell, {
            colSpan: { base: 1, md: 2 },
            id: "sibling-cell",
          }),
        ),
      )

    root.render(renderPreview("816px"))

    const previewGrid =
      root.container.querySelector<HTMLElement>("#preview-grid")!
    const previewCell =
      root.container.querySelector<HTMLElement>("#preview-cell")!
    const previewMark =
      root.container.querySelector<HTMLElement>("#preview-mark")!
    const siblingGrid =
      root.container.querySelector<HTMLElement>("#sibling-grid")!

    // Zero <style> tags and zero adoptedStyleSheets in Mechanism B.
    expect(document.querySelectorAll("style").length).toBe(styleTagsBefore)
    expect(document.adoptedStyleSheets?.length ?? 0).toBe(adoptedBefore)

    // Raw CSS length queries passed to matchMedia for UA font-size parity.
    expect(media.getQueries()).toContain("(width >= 40rem)")
    expect(media.getQueries()).toContain("(width >= 816px)")
    expect(media.getQueries()).toContain("(width >= 64rem)")

    // At 790px with md=816px, Preview 1 drops to sm (not base!), sibling untouched.
    expect(previewGrid.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-sm)",
    )
    expect(previewCell.style.getPropertyValue("--_c-span-vp")).toBe(
      "var(--_cp-sm)",
    )
    expect(previewCell.style.getPropertyValue("--_c-start-vp")).toBe(
      "var(--_cs-base, auto)",
    )
    expect(previewCell.style.getPropertyValue("--_c-start-num-vp")).toBe(
      "var(--_csn-base, 1)",
    )
    expect(previewCell.style.getPropertyValue("--_r-start-vp")).toBe(
      "var(--_rs-base, auto)",
    )
    expect(previewCell.style.getPropertyValue("--_r-span-vp")).toBe(
      "var(--_rp-base, 1)",
    )
    expect(previewCell.style.getPropertyValue("--_sq-a-vp")).toBe(
      "var(--_sqa-vp-sm)",
    )
    expect(previewMark.style.getPropertyValue("--_mxc-vp")).toBe(
      "var(--_mxc-v-sm)",
    )
    expect(previewMark.style.getPropertyValue("--_mxk-vp")).toBe(
      "var(--_mxk-v-sm)",
    )
    expect(previewMark.style.getPropertyValue("--_myc-vp")).toBe(
      "var(--_myc-base, auto)",
    )
    expect(siblingGrid.style.getPropertyValue("--_grid-cols")).toBe("")

    // Resize up across 816px (exact boundary): md takes over with O(descendants) writes.
    getJsResolverMetrics().reset()
    act(() => {
      media.setWidth(816)
    })
    expect(previewGrid.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-md)",
    )
    expect(previewCell.style.getPropertyValue("--_c-span-vp")).toBe(
      "var(--_cp-md)",
    )
    expect(previewCell.style.getPropertyValue("--_c-start-vp")).toBe(
      "var(--_cs-md)",
    )
    expect(previewCell.style.getPropertyValue("--_r-span-vp")).toBe(
      "var(--_rp-md)",
    )
    expect(previewCell.style.getPropertyValue("--_sq-a-vp")).toBe(
      "var(--_sqa-vp-md)",
    )
    expect(previewMark.style.getPropertyValue("--_mxc-vp")).toBe(
      "var(--_mxc-v-md)",
    )
    expect(previewMark.style.getPropertyValue("--_myc-vp")).toBe(
      "var(--_myc-v-md)",
    )
    expect(getJsResolverMetrics().domPropertyWrites).toBeGreaterThanOrEqual(8)

    // Resize up across lg (1024px): lg beats overridden md.
    act(() => {
      media.setWidth(1024)
    })
    expect(previewGrid.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-lg)",
    )
    expect(previewCell.style.getPropertyValue("--_c-span-vp")).toBe(
      "var(--_cp-lg)",
    )
    // Mark has no lg tier -> retains md (highest matching tier declared on mark).
    expect(previewMark.style.getPropertyValue("--_mxc-vp")).toBe(
      "var(--_mxc-v-md)",
    )

    // Resize down below sm (639px): falls back to base.
    act(() => {
      media.setWidth(639)
    })
    expect(previewGrid.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-base, 1)",
    )
    expect(previewCell.style.getPropertyValue("--_c-span-vp")).toBe(
      "var(--_cp-base, 1)",
    )

    // Clear override: restores original inline styles and drops listeners/observers to 0.
    root.render(renderPreview(undefined))
    expect(previewGrid.style.getPropertyValue("--_grid-cols")).toBe("")
    expect(previewCell.style.getPropertyValue("--_c-span-vp")).toBe("")
    expect(previewMark.style.getPropertyValue("--_mxc-vp")).toBe("")
    expect(media.getActiveNativeListenerCount()).toBe(0)
    expect(getJsResolverMetrics().activeMatchMediaListeners).toBe(0)
    expect(getJsResolverMetrics().activeMutationObservers).toBe(0)
  })

  it("preserves static React-owned inline props (columns={3}) and saves/restores inline styles without clobbering React updates", () => {
    installViewportMatchMedia(790)
    const root = createTestRoot()

    const renderCase = (responsiveCols: boolean, active: boolean) =>
      createElement(
        JsGridBreakpointScope,
        { viewport: active ? { md: "816px" } : undefined },
        createElement(Grid, {
          responsive: "viewport",
          columns: 3,
          rows: 2,
          id: "static-grid",
        }),
        createElement(Grid, {
          responsive: "viewport",
          columns: responsiveCols ? { base: 1, md: 2 } : 4,
          id: "switching-grid",
        }),
        createElement(Grid, {
          responsive: "viewport",
          columns: { base: 1, md: 2 },
          style: { "--_grid-cols": "9" } as CSSProperties,
          id: "custom-inline-grid",
        }),
      )

    root.render(renderCase(true, true))

    const staticGrid =
      root.container.querySelector<HTMLElement>("#static-grid")!
    const switchingGrid =
      root.container.querySelector<HTMLElement>("#switching-grid")!
    const customInlineGrid = root.container.querySelector<HTMLElement>(
      "#custom-inline-grid",
    )!

    // Static columns={3} and rows={2} are never clobbered.
    expect(staticGrid.style.getPropertyValue("--_grid-cols")).toBe("3")
    expect(staticGrid.style.getPropertyValue("--_grid-rows")).toBe("2")

    // Responsive grid gets overridden to base at 790px (md=816px).
    expect(switchingGrid.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-base, 1)",
    )

    // Pre-existing inline --_grid-cols on a responsive grid is saved and overridden while active...
    expect(customInlineGrid.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-base, 1)",
    )

    // Switching responsive Grid to static columns={4} while scope stays active must NOT be clobbered!
    root.render(renderCase(false, true))
    expect(switchingGrid.style.getPropertyValue("--_grid-cols")).toBe("4")

    // Clearing the scope restores static grids cleanly and restores saved original inline value ("9").
    root.render(renderCase(false, false))
    expect(staticGrid.style.getPropertyValue("--_grid-cols")).toBe("3")
    expect(switchingGrid.style.getPropertyValue("--_grid-cols")).toBe("4")
    expect(customInlineGrid.style.getPropertyValue("--_grid-cols")).toBe("9")
  })

  it("resets [data-grid-mark-tiers] to initial (never var(--_mxk-base, 0)) and catches dynamically added tier probes and cells via MutationObserver", async () => {
    const media = installViewportMatchMedia(790)
    const root = createTestRoot()

    root.render(
      createElement(
        JsGridBreakpointScope,
        { viewport: { md: "816px" } },
        createElement(
          Grid,
          {
            responsive: "viewport",
            columns: { base: 1, md: 2 },
            id: "grid-with-probe",
          },
          createElement(GridCell, {
            solid: true,
            colStart: 1,
            rowStart: 1,
            colSpan: { base: 1, md: 2 },
            rowSpan: 2,
            id: "solid-cell",
          }),
          createElement(GridMark, {
            x: { base: 1, md: 2 },
            y: 1,
          }),
        ),
      ),
    )

    const gridEl =
      root.container.querySelector<HTMLElement>("#grid-with-probe")!
    const solidCell = root.container.querySelector<HTMLElement>("#solid-cell")!

    expect(getJsResolverMetrics().activeMutationObservers).toBe(1)

    // Solid cell Guide Clipping custom properties track the active tier.
    expect(solidCell.style.getPropertyValue("--_cut-v")).toBe(
      "var(--_cv-base, none)",
    )
    expect(solidCell.style.getPropertyValue("--_cut-v-tier")).toBe(
      "var(--_cvt-base)",
    )

    // Simulate GridIntersections appending a [data-grid-mark-tiers] probe after mount.
    const detector = document.createElement("span")
    detector.setAttribute("data-slot", "grid-intersections")
    const probeHost = document.createElement("span")
    probeHost.setAttribute("data-grid-probes", "")
    const tierProbe = document.createElement("span")
    tierProbe.dataset.gridMarkTiers = "viewport:md"
    tierProbe.style.width = "var(--_mxk-vp, 1px)"
    tierProbe.style.setProperty("--_mxk-v-md", "2px")
    probeHost.appendChild(tierProbe)
    detector.appendChild(probeHost)
    gridEl.appendChild(detector)

    // Flush MutationObserver microtask.
    await Promise.resolve()

    // Critical Trap #1: below md (790px < 816px), reset to "initial" so width falls back to 1px.
    expect(tierProbe.style.getPropertyValue("--_mxk-vp")).toBe("initial")

    // Crossing 816px switches tier probe to var(--_mxk-v-md) and solid cell to md cut.
    act(() => {
      media.setWidth(816)
    })
    expect(tierProbe.style.getPropertyValue("--_mxk-vp")).toBe(
      "var(--_mxk-v-md)",
    )
    expect(solidCell.style.getPropertyValue("--_cut-v")).toBe("var(--_cv-md)")
    expect(solidCell.style.getPropertyValue("--_cut-v-tier")).toBe(
      "var(--_cvt-md)",
    )
  })

  it("warns in dev on invalid transient lengths, unknown keys, and non-ascending overrides while preserving static key cascade order", () => {
    const media = installViewportMatchMedia(1150)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const root = createTestRoot()

    // Invalid transient input & unknown key fall back gracefully without crashing.
    root.render(
      createElement(
        JsGridBreakpointScope,
        { viewport: { md: "48re", nonexistent: "700px" } },
        createElement(Grid, {
          responsive: "viewport",
          columns: { base: 1, md: 2, lg: 3 },
          id: "warn-grid",
        }),
      ),
    )
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Invalid viewport breakpoint length "48re"'),
    )
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Unknown viewport breakpoint "nonexistent"'),
    )
    // Because no valid override remained, zero matchMedia listeners are attached.
    expect(getJsResolverMetrics().activeMatchMediaListeners).toBe(0)

    warnSpy.mockClear()

    // Non-ascending override: md (1100px) >= lg (64rem = 1024px).
    // At 1150px, BOTH md and lg match; static key cascade order keeps lg beating md!
    root.render(
      createElement(
        JsGridBreakpointScope,
        { viewport: { md: "1100px" } },
        createElement(Grid, {
          responsive: "viewport",
          columns: { base: 1, md: 2, lg: 3 },
          id: "warn-grid",
        }),
      ),
    )
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("non-ascending"),
    )
    const gridEl = root.container.querySelector<HTMLElement>("#warn-grid")!
    expect(gridEl.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-lg)")

    // At 1050px: lg (1024px) matches while overridden md (1100px) does not -> lg still wins.
    act(() => {
      media.setWidth(1050)
    })
    expect(gridEl.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-lg)")
  })
})

describe("JsGridBreakpointScope — container mode (ResizeObserver) & structural limits", () => {
  it("observes [data-slot='grid-scope'] and fixed-column container Grids with a single shared ResizeObserver without touching viewport Grids", () => {
    installViewportMatchMedia(1280)
    const ro = installFakeResizeObserver()
    const root = createTestRoot()

    root.render(
      createElement(
        JsGridBreakpointScope,
        { container: { md: "500px" } },
        createElement(
          Grid,
          {
            columns: { base: 1, sm: 2, md: 3 },
            id: "cq-responsive-grid",
          },
          createElement(GridCell, {
            colSpan: { base: 1, md: 2 },
            id: "cq-cell",
          }),
        ),
        // Fixed-column Grid with NO outer [data-slot="grid-scope"], carrying responsive GridMark.
        createElement(
          Grid,
          {
            columns: 3,
            id: "cq-fixed-grid",
          },
          createElement(GridMark, {
            x: { base: 1, md: 3 },
            y: 1,
            id: "cq-fixed-mark",
          }),
        ),
        // Viewport Grid inside container-only scope must stay completely untouched.
        createElement(Grid, {
          responsive: "viewport",
          columns: { base: 1, md: 3 },
          id: "vp-untouched-grid",
        }),
      ),
    )

    const cqGrid = root.container.querySelector<HTMLElement>(
      "#cq-responsive-grid",
    )!
    const cqScope = cqGrid.parentElement!
    const cqCell = root.container.querySelector<HTMLElement>("#cq-cell")!
    const cqFixedGrid =
      root.container.querySelector<HTMLElement>("#cq-fixed-grid")!
    const cqFixedMark =
      root.container.querySelector<HTMLElement>("#cq-fixed-mark")!
    const vpGrid =
      root.container.querySelector<HTMLElement>("#vp-untouched-grid")!

    expect(cqScope.getAttribute("data-slot")).toBe("grid-scope")
    // Single shared ResizeObserver per scope observing both query roots (grid-scope + fixed grid).
    expect(ro.getActiveInstanceCount()).toBe(1)
    expect(getJsResolverMetrics().activeResizeObservers).toBe(1)
    expect(getJsResolverMetrics().activeMatchMediaListeners).toBe(0)
    expect(ro.getObservedElements()).toContain(cqScope)
    expect(ro.getObservedElements()).toContain(cqFixedGrid)

    // Viewport Grid is completely untouched by container-only override.
    expect(vpGrid.style.getPropertyValue("--_grid-cols")).toBe("")
    // Fixed-column Grid's static columns={3} is never clobbered.
    expect(cqFixedGrid.style.getPropertyValue("--_grid-cols")).toBe("3")

    // Emit 499px (< 500px overridden md, >= 24rem=384px sm) on responsive grid scope.
    act(() => {
      ro.emit(cqScope, 499)
    })
    expect(cqGrid.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-sm)")
    expect(cqCell.style.getPropertyValue("--_c-span-cq")).toBe(
      "var(--_cp-base, 1)",
    )

    // Emit 500px (exact boundary) on responsive grid scope -> md activates.
    act(() => {
      ro.emit(cqScope, 500)
    })
    expect(cqGrid.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-md)")
    expect(cqCell.style.getPropertyValue("--_c-span-cq")).toBe("var(--_cp-md)")

    // Fixed-column Grid's responsive GridMark responds to cqFixedGrid's own box width.
    act(() => {
      ro.emit(cqFixedGrid, 480)
    })
    expect(cqFixedMark.style.getPropertyValue("--_mxc-cq")).toBe(
      "var(--_mxc-base, auto)",
    )
    act(() => {
      ro.emit(cqFixedGrid, 500)
    })
    expect(cqFixedMark.style.getPropertyValue("--_mxc-cq")).toBe(
      "var(--_mxc-c-md)",
    )
    expect(cqFixedGrid.style.getPropertyValue("--_grid-cols")).toBe("3")

    // Unmount disconnects the shared ResizeObserver and MutationObserver with zero leaks.
    root.unmount()
    expect(ro.getActiveInstanceCount()).toBe(0)
    expect(getJsResolverMetrics().activeResizeObservers).toBe(0)
    expect(getJsResolverMetrics().activeMutationObservers).toBe(0)
  })

  it("exposes Mechanism B's structural limitation: live html { font-size } changes on a fixed-px container do not re-trigger ResizeObserver", () => {
    const ro = installFakeResizeObserver()
    const root = createTestRoot()
    document.documentElement.style.fontSize = "16px"

    root.render(
      createElement(
        JsGridBreakpointScope,
        { container: { md: "29rem" } },
        createElement(Grid, {
          columns: { base: 1, sm: 2, md: 3 },
          id: "cq-font-grid",
        }),
      ),
    )

    const gridEl = root.container.querySelector<HTMLElement>("#cq-font-grid")!
    const scopeEl = gridEl.parentElement!

    // At 16px root font-size: 29rem = 464px <= 500px -> md activates (3 cols).
    act(() => {
      ro.emit(scopeEl, 500)
    })
    expect(gridEl.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-md)")

    // Mutate html { font-size: 20px } while the container stays fixed at 500px.
    // Now 29rem = 580px > 500px (and sm 24rem = 480px <= 500px), so native CSS
    // @container would immediately drop to sm — but ResizeObserver never fires
    // because the container box is still 500px, leaving Mechanism B stale at md!
    document.documentElement.style.fontSize = "20px"
    expect(gridEl.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-md)")

    // Only once a new ResizeObserver delivery arrives does Mechanism B re-read
    // getComputedStyle(documentElement).fontSize and drop to sm.
    act(() => {
      ro.emit(scopeEl, 500)
    })
    expect(gridEl.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-sm)")
  })
})

describe("JsGridBreakpointScope — nested scopes, null reset, stability & multi-grid metrics", () => {
  it("supports partial inheritance, outer-mutation isolation, null reset, single-key null reset, and independent viewport/container nesting", () => {
    const media = installViewportMatchMedia(790)
    const ro = installFakeResizeObserver()
    const root = createTestRoot()

    const renderNested = (outerMd: string) =>
      createElement(
        JsGridBreakpointScope,
        { viewport: { sm: "600px", md: outerMd } },
        createElement(Grid, {
          responsive: "viewport",
          columns: { base: 1, sm: 2, md: 3 },
          id: "outer-vp",
        }),
        // Inner 1: overrides only md -> inherits outer sm=600px, immune to outer md mutations.
        createElement(
          JsGridBreakpointScope,
          { viewport: { md: "780px" } },
          createElement(Grid, {
            responsive: "viewport",
            columns: { base: 1, sm: 2, md: 3 },
            id: "inner-override-vp",
          }),
        ),
        // Inner 2: viewport={null} resets viewport back to host CSS (zero inline override).
        createElement(
          JsGridBreakpointScope,
          { viewport: null },
          createElement(Grid, {
            responsive: "viewport",
            columns: { base: 1, sm: 2, md: 3 },
            id: "inner-reset-vp",
          }),
        ),
        // Inner 3: single-key reset viewport={{ md: null }} inherits sm=600px, resets md to host 48rem (768px).
        createElement(
          JsGridBreakpointScope,
          { viewport: { md: null } },
          createElement(Grid, {
            responsive: "viewport",
            columns: { base: 1, sm: 2, md: 3 },
            id: "inner-key-reset-vp",
          }),
        ),
        // Inner 4: container-only scope inherits outer viewport overrides AND applies container override.
        createElement(
          JsGridBreakpointScope,
          { container: { md: "480px" } },
          createElement(Grid, {
            responsive: "viewport",
            columns: { base: 1, sm: 2, md: 3 },
            id: "inner-inherited-vp",
          }),
          createElement(Grid, {
            columns: { base: 1, sm: 2, md: 3 },
            id: "inner-cq",
          }),
        ),
      )

    root.render(renderNested("816px"))

    const outerVp = root.container.querySelector<HTMLElement>("#outer-vp")!
    const innerOverrideVp =
      root.container.querySelector<HTMLElement>("#inner-override-vp")!
    const innerResetVp =
      root.container.querySelector<HTMLElement>("#inner-reset-vp")!
    const innerKeyResetVp = root.container.querySelector<HTMLElement>(
      "#inner-key-reset-vp",
    )!
    const innerInheritedVp = root.container.querySelector<HTMLElement>(
      "#inner-inherited-vp",
    )!
    const innerCq = root.container.querySelector<HTMLElement>("#inner-cq")!

    // At 790px:
    // - Outer: md=816px (misses), sm=600px (matches) -> sm
    expect(outerVp.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-sm)")
    // - Inner 1: md=780px (matches) -> md
    expect(innerOverrideVp.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-md)",
    )
    // - Inner 2 (viewport={null}): untouched by outer -> host CSS applies
    expect(innerResetVp.style.getPropertyValue("--_grid-cols")).toBe("")
    // - Inner 3 (md: null): inherits sm=600px, md falls back to host 48rem=768px (matches at 790px) -> md
    expect(innerKeyResetVp.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-md)",
    )
    // - Inner 4: inherited outer viewport md=816px -> sm; container md=480px independent
    expect(innerInheritedVp.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-sm)",
    )
    act(() => {
      ro.emit(innerCq.parentElement!, 479)
    })
    expect(innerCq.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-sm)")
    act(() => {
      ro.emit(innerCq.parentElement!, 480)
    })
    expect(innerCq.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-md)")

    // Mutating outer md to 900px after inner mounted must NOT leak into Inner 1 or Inner 2.
    root.render(renderNested("900px"))
    expect(outerVp.style.getPropertyValue("--_grid-cols")).toBe("var(--_gc-sm)")
    expect(innerOverrideVp.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-md)",
    )
    expect(innerResetVp.style.getPropertyValue("--_grid-cols")).toBe("")

    // Resize down to 620px: proves Inner 1 & Inner 3 both inherited outer sm=600px!
    act(() => {
      media.setWidth(620)
    })
    expect(innerOverrideVp.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-sm)",
    )
    expect(innerKeyResetVp.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-sm)",
    )
  })

  it("keeps wrapper DOM stable (display: contents) so input identity, focus, value, and selection survive toggles, and avoids churn on semantically equal object literals", () => {
    installViewportMatchMedia(790)
    const root = createTestRoot()

    const renderWithInput = (
      override: { readonly md: string } | undefined,
      tick: number,
    ) =>
      createElement(
        JsGridBreakpointScope,
        { viewport: override, "data-testid": "stable-scope" },
        createElement(
          Grid,
          {
            responsive: "viewport",
            columns: { base: 1, sm: 2, md: 3 },
            title: String(tick),
          },
          createElement(
            GridCell,
            { colSpan: { base: 1, md: 2 } },
            createElement("input", {
              id: "editor-input",
              defaultValue: "breakpoint-md",
            }),
          ),
        ),
      )

    root.render(renderWithInput(undefined, 0))

    const wrapper = root.container.querySelector<HTMLElement>(
      '[data-testid="stable-scope"]',
    )!
    const inputBefore =
      root.container.querySelector<HTMLInputElement>("#editor-input")!
    expect(wrapper.style.display).toBe("contents")

    inputBefore.focus()
    inputBefore.value = "edited-value"
    inputBefore.setSelectionRange(2, 6)

    // Activate override: node identity, focus, value, and selection stay intact.
    root.render(renderWithInput({ md: "816px" }, 1))
    const inputDuring =
      root.container.querySelector<HTMLInputElement>("#editor-input")!
    expect(inputDuring).toBe(inputBefore)
    expect(document.activeElement).toBe(inputBefore)
    expect(inputDuring.value).toBe("edited-value")
    expect(inputDuring.selectionStart).toBe(2)
    expect(inputDuring.selectionEnd).toBe(6)

    // Re-render with a fresh semantically equal object literal -> zero redundant DOM writes!
    getJsResolverMetrics().reset()
    root.render(renderWithInput({ md: "816px" }, 2))
    expect(getJsResolverMetrics().domPropertyWrites).toBe(0)

    // Clear override: node identity, focus, value, and selection still survive.
    root.render(renderWithInput(undefined, 3))
    const inputAfter =
      root.container.querySelector<HTMLInputElement>("#editor-input")!
    expect(inputAfter).toBe(inputBefore)
    expect(document.activeElement).toBe(inputBefore)
    expect(inputAfter.value).toBe("edited-value")
    expect(inputAfter.selectionStart).toBe(2)
    expect(inputAfter.selectionEnd).toBe(6)
  })

  it("shares native matchMedia listeners across multiple opted-in Grids with zero per-cell subscriptions and zero leaks on teardown", () => {
    const media = installViewportMatchMedia(790)
    const ro = installFakeResizeObserver()
    const root = createTestRoot()

    const makeCells = (count: number) =>
      Array.from({ length: count }, (_, idx) =>
        createElement(GridCell, {
          key: idx,
          colSpan: { base: 1, sm: 1, md: 2 },
        }),
      )

    root.render(
      createElement(
        "div",
        null,
        createElement(
          JsGridBreakpointScope,
          { viewport: { md: "816px" } },
          createElement(
            Grid,
            { responsive: "viewport", columns: { base: 1, sm: 2, md: 3 } },
            ...makeCells(12),
          ),
        ),
        createElement(
          JsGridBreakpointScope,
          { viewport: { md: "840px" } },
          createElement(
            Grid,
            { responsive: "viewport", columns: { base: 1, sm: 2, md: 3 } },
            ...makeCells(12),
          ),
        ),
        createElement(
          JsGridBreakpointScope,
          { container: { md: "30rem" } },
          createElement(
            Grid,
            { columns: { base: 1, sm: 2, md: 3 } },
            ...makeCells(12),
          ),
        ),
      ),
    )

    const metrics = getJsResolverMetrics()
    // 2 viewport scopes share sm/lg/xl/2xl (4) + 2 distinct md thresholds (816px, 840px) = 6 listeners
    // across 36 total cells -> strictly O(unique active queries), zero per-cell subscriptions.
    expect(metrics.activeMatchMediaListeners).toBe(6)
    expect(media.getActiveNativeListenerCount()).toBe(6)
    expect(metrics.activeResizeObservers).toBe(1)
    expect(ro.getActiveInstanceCount()).toBe(1)
    expect(metrics.activeMutationObservers).toBe(3)

    // Crossing 816px writes to Grid 1 + its 12 responsive cells (O(descendants)), not Grid 2.
    getJsResolverMetrics().reset()
    act(() => {
      media.setWidth(820)
    })
    expect(getJsResolverMetrics().domPropertyWrites).toBeGreaterThanOrEqual(13)

    // Teardown cleans up every listener and observer cleanly.
    root.unmount()
    const after = getJsResolverMetrics()
    expect(after.activeMatchMediaListeners).toBe(0)
    expect(media.getActiveNativeListenerCount()).toBe(0)
    expect(after.activeResizeObservers).toBe(0)
    expect(ro.getActiveInstanceCount()).toBe(0)
    expect(after.activeMutationObservers).toBe(0)
  })

  it("evaluates container em thresholds against container font-size, respects :root baseline tokens, skips work when targetDocument={null}, and renders cleanly in SSR", () => {
    const media = installViewportMatchMedia(610)
    const ro = installFakeResizeObserver()
    const root = createTestRoot()

    // :root --breakpoint-sm = 38rem (608px) is preserved when overriding only md.
    document.documentElement.style.setProperty("--breakpoint-sm", "38rem")
    document.documentElement.style.fontSize = "16px"

    root.render(
      createElement(
        "div",
        null,
        createElement(
          JsGridBreakpointScope,
          { viewport: { md: "816px" } },
          createElement(Grid, {
            responsive: "viewport",
            columns: { base: 1, sm: 2, md: 3 },
            id: "root-token-vp",
          }),
        ),
        createElement(
          JsGridBreakpointScope,
          { container: { md: "25em" } },
          createElement(
            "div",
            { style: { fontSize: "20px" } },
            createElement(Grid, {
              columns: { base: 1, sm: 2, md: 3 },
              id: "em-cq-grid",
            }),
          ),
        ),
        createElement(
          JsGridBreakpointScope,
          { viewport: { md: "816px" }, targetDocument: null },
          createElement(Grid, {
            responsive: "viewport",
            columns: { base: 1, md: 3 },
            id: "null-doc-vp",
          }),
        ),
      ),
    )

    // At 610px: default sm (40rem = 640px) would miss, but :root sm (38rem = 608px) matches!
    expect(media.getQueries()).toContain("(width >= 38rem)")
    const rootTokenVp =
      root.container.querySelector<HTMLElement>("#root-token-vp")!
    expect(rootTokenVp.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-sm)",
    )

    // Container em threshold (25em at element fontSize 20px = 500px; html stays 16px).
    const emCqGrid = root.container.querySelector<HTMLElement>("#em-cq-grid")!
    const emScope = emCqGrid.parentElement!
    emScope.style.fontSize = "20px"
    act(() => {
      ro.emit(emScope, 499)
    })
    expect(emCqGrid.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-sm)",
    )
    act(() => {
      ro.emit(emScope, 500)
    })
    expect(emCqGrid.style.getPropertyValue("--_grid-cols")).toBe(
      "var(--_gc-md)",
    )

    // targetDocument={null} opts out cleanly without writing styles.
    const nullDocVp = root.container.querySelector<HTMLElement>("#null-doc-vp")!
    expect(nullDocVp.style.getPropertyValue("--_grid-cols")).toBe("")

    // SSR renderToString emits stable display:contents wrapper with zero console errors.
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const html = renderToString(
      createElement(
        JsGridBreakpointScope,
        { viewport: { md: "816px" } },
        createElement(Grid, {
          responsive: "viewport",
          columns: { base: 1, md: 3 },
        }),
      ),
    )
    expect(html).toContain('data-js-grid-bp-scope=""')
    expect(html).toContain("display:contents")
    expect(errorSpy).not.toHaveBeenCalled()
  })
})
