import { createRef, Fragment, useState, type CSSProperties } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
import { GridIntersections } from "@/components/ui/shadcn-extended/grid-intersections"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"
import { responsiveBreakpoints } from "@/lib/responsive-config"

import cornerMarksManifest from "../../../registry/shadcn/ui/layout/corner-marks.manifest.json"
import gridManifest from "../../../registry/shadcn/ui/layout/grid/grid.manifest.json"
import patternsManifest from "../../../registry/shadcn/styles/patterns.manifest.json"
import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"
import { gridRenderLimits } from "../../../scripts/quality/limits"
import { nextFrames, resetEmulation } from "../../setup/browser-helpers"
import { createLayoutRuntimeCounter } from "../../setup/layout-runtime-counter"

afterEach(async () => {
  document.documentElement.classList.remove("dark")
  document.documentElement.dir = ""
  document.documentElement.style.removeProperty("--breakpoint-md")
  await page.viewport(1280, 800)
  await resetEmulation()
})

function countColumnTracks(el: Element): number {
  const gtc = getComputedStyle(el).gridTemplateColumns.trim()
  if (!gtc || gtc === "none") return 0
  return gtc.split(/\s+/).length
}

function parseTrackSizes(value: string): readonly number[] {
  const trimmed = value.trim()
  if (!trimmed || trimmed === "none") return []
  return trimmed.split(/\s+/).map((token) => Number.parseFloat(token))
}

function visibleGuideCount(
  grid: Element,
  axis: "vertical" | "horizontal",
): number {
  const guides = grid.querySelectorAll(
    `:scope > [data-slot="grid-guide"][data-axis="${axis}"]`,
  )
  let count = 0
  for (const guide of guides) {
    const rect = guide.getBoundingClientRect()
    const size = axis === "vertical" ? rect.width : rect.height
    if (size >= 0.5) count += 1
  }
  return count
}

function buildResponsiveScriptsDisabledSrcDoc(): string {
  const markup = renderToStaticMarkup(
    <div id="host" style={{ width: "448px" }}>
      <Grid
        id="ssr-responsive-grid"
        columns={{ base: 1, sm: 2, md: 3 }}
        cornerMarks="crosshair"
        className="grid-square [--grid-gap:16px]"
      >
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <GridCell key={n}>Card {n}</GridCell>
        ))}
      </Grid>
      <Grid
        id="ssr-padded-grid"
        columns={{ base: 1, sm: 2, md: 3 }}
        segmentedGuides
        style={{ gridAutoRows: "40px", rowGap: 12, paddingBottom: "10%" }}
      >
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <GridCell key={n}>Card {n}</GridCell>
        ))}
      </Grid>
    </div>,
  )

  const css = [
    serializeManifestCssTree(patternsManifest.css as Record<string, unknown>),
    serializeManifestCssTree(
      cornerMarksManifest.css as Record<string, unknown>,
    ),
    serializeManifestCssTree(gridManifest.css as Record<string, unknown>),
    `.\\@container\\/grid-space { container-type: inline-size; container-name: grid-space; }`,
    `@container grid-space (width >= 24rem) { .\\@sm\\/grid-space\\:\\[--_grid-cols\\:var\\(--_gc-sm\\)\\] { --_grid-cols: var(--_gc-sm); } }`,
    `@container grid-space (width >= 28rem) { .\\@md\\/grid-space\\:\\[--_grid-cols\\:var\\(--_gc-md\\)\\] { --_grid-cols: var(--_gc-md); } }`,
    `.\\[--grid-gap\\:16px\\] { --grid-gap: 16px; }`,
  ].join("\n")

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  :root {
    --background: rgb(255, 255, 255);
    --foreground: rgb(20, 20, 20);
    --border: rgb(225, 225, 225);
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--background); color: var(--foreground); font: 12px/1.2 sans-serif; }
  ${css}
</style>
</head>
<body>
  <script>window.__GRID_RESP_SCRIPT_RAN = true;</script>
  ${markup}
</body>
</html>`
}

describe("Grid responsive runtime and square tracks", () => {
  it("reflows 1x6, 2x3, and 3x2 across container and viewport thresholds, nested grids, RTL, and scopeClassName", async () => {
    await page.viewport(1024, 800)

    const hostRef = createRef<HTMLDivElement>()

    function ReflowHarness() {
      const [hostAWidth, setHostAWidth] = useState(383)
      const [hostBWidth, setHostBWidth] = useState(448)
      const [fixedChildWidth, setFixedChildWidth] = useState(447)
      const [dir, setDir] = useState<"ltr" | "rtl">("ltr")

      return (
        <div dir={dir} className="p-4 space-y-4">
          <div className="flex gap-2">
            {[255, 256, 383, 384, 385, 447, 448, 449].map((w) => (
              <button
                key={`a-${w}`}
                type="button"
                data-testid={`set-a-${w}`}
                onClick={() => setHostAWidth(w)}
              >
                A:{w}
              </button>
            ))}
            <button
              type="button"
              data-testid="set-b-300"
              onClick={() => setHostBWidth(300)}
            >
              B:300
            </button>
            <button
              type="button"
              data-testid="set-fixed-448"
              onClick={() => setFixedChildWidth(448)}
            >
              Fixed:448
            </button>
            <button
              type="button"
              data-testid="toggle-dir"
              onClick={() => setDir((d) => (d === "ltr" ? "rtl" : "ltr"))}
            >
              Dir
            </button>
          </div>

          {/* Independent Host A: 1x6 -> 2x3 -> 3x2 and back via sm (384px) & md (448px) */}
          <div style={{ width: `${hostAWidth}px` }}>
            <Grid
              ref={hostRef}
              id="host-a-grid"
              aria-label="Host A"
              data-testid="host-a"
              columns={{ base: 1, sm: 2, md: 3 }}
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <GridCell
                  key={n}
                  data-testid={`a-cell-${n}`}
                  style={{ height: "32px" }}
                >
                  A{n}
                </GridCell>
              ))}
            </Grid>
          </div>

          {/* Independent Host B at fixed viewport */}
          <div style={{ width: `${hostBWidth}px` }}>
            <Grid data-testid="host-b" columns={{ base: 1, sm: 2, md: 3 }}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <GridCell key={n} style={{ height: "32px" }}>
                  B{n}
                </GridCell>
              ))}
            </Grid>
          </div>

          {/* Viewport Grid (0 scopes) with 3xs child key ignored in CSS */}
          <div style={{ width: "420px" }}>
            <Grid
              responsive="viewport"
              data-testid="vp-grid"
              columns={{ base: 1, sm: 2, md: 3 }}
            >
              <GridCell
                data-testid="vp-union-cell"
                colSpan={{ base: 1, "3xs": 2, md: 2 }}
                style={{ height: "32px" }}
              >
                VP1
              </GridCell>
              <GridCell style={{ height: "32px" }}>VP2</GridCell>
              <GridCell style={{ height: "32px" }}>VP3</GridCell>
            </Grid>
          </div>

          {/* Nested 2-col Grid inside 4-col Grid */}
          <div style={{ width: "600px" }}>
            <Grid data-testid="outer-grid" columns={{ base: 2, md: 4 }}>
              <GridCell colSpan={2} data-testid="outer-host-cell">
                <Grid data-testid="inner-grid" columns={{ base: 1, "3xs": 2 }}>
                  <GridCell style={{ height: "28px" }}>N1</GridCell>
                  <GridCell style={{ height: "28px" }}>N2</GridCell>
                </Grid>
              </GridCell>
              <GridCell style={{ height: "28px" }}>O3</GridCell>
              <GridCell style={{ height: "28px" }}>O4</GridCell>
            </Grid>
          </div>

          {/* Responsive cell alone inside fixed-count container Grid */}
          <div style={{ width: `${fixedChildWidth}px` }}>
            <Grid data-testid="fixed-grid" columns={3}>
              <GridCell
                data-testid="resp-child"
                colSpan={{ base: 1, md: 2 }}
                style={{ height: "30px" }}
              >
                Grow
              </GridCell>
              <GridCell style={{ height: "30px" }}>Stay</GridCell>
            </Grid>
          </div>

          {/* Flex parent with scopeClassName="min-w-0 flex-1" and track-host gap-4 */}
          <div
            data-testid="flex-parent"
            className="flex items-stretch"
            style={{ width: "600px" }}
          >
            <div style={{ width: "120px" }}>Sidebar</div>
            <Grid
              id="flex-grid"
              data-testid="flex-grid"
              columns={{ base: 1, md: 3 }}
              scopeClassName="min-w-0 flex-1"
              className="gap-4"
            >
              <GridCell data-testid="flex-cell-1" style={{ height: "24px" }}>
                F1
              </GridCell>
              <GridCell data-testid="flex-cell-2" style={{ height: "24px" }}>
                F2
              </GridCell>
              <GridCell data-testid="flex-cell-3" style={{ height: "24px" }}>
                F3
              </GridCell>
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<ReflowHarness />)
    await nextFrames(2)

    const hostA = screen.getByTestId("host-a").element()
    const hostB = screen.getByTestId("host-b").element()
    const vpGrid = screen.getByTestId("vp-grid").element()
    const fixedGrid = screen.getByTestId("fixed-grid").element()

    // Ref and native props land on [data-slot="grid"], not grid-scope
    expect(hostRef.current).toBe(hostA)
    expect(hostA.id).toBe("host-a-grid")
    expect(hostA.getAttribute("aria-label")).toBe("Host A")
    expect(hostA.parentElement?.getAttribute("data-slot")).toBe("grid-scope")
    // Viewport grid has 0 scope wrappers
    expect(vpGrid.parentElement?.getAttribute("data-slot")).not.toBe(
      "grid-scope",
    )
    // Fixed grid with responsive child has 1 scope wrapper
    expect(fixedGrid.parentElement?.getAttribute("data-slot")).toBe(
      "grid-scope",
    )

    // Exact thresholds on Host A (sm=384, md=448) while Host B stays at 3 cols (448px)
    expect(countColumnTracks(hostA)).toBe(1) // 383px -> 1x6
    expect(visibleGuideCount(hostA, "vertical")).toBe(0)
    expect(visibleGuideCount(hostA, "horizontal")).toBe(5)
    expect(countColumnTracks(hostB)).toBe(3)

    await userEvent.click(screen.getByTestId("set-a-384"))
    await nextFrames(1)
    expect(countColumnTracks(hostA)).toBe(2) // 384px -> 2x3
    expect(visibleGuideCount(hostA, "vertical")).toBe(1)
    expect(visibleGuideCount(hostA, "horizontal")).toBe(2)

    await userEvent.click(screen.getByTestId("set-a-447"))
    await nextFrames(1)
    expect(countColumnTracks(hostA)).toBe(2) // 447px -> still 2x3

    await userEvent.click(screen.getByTestId("set-a-448"))
    await nextFrames(1)
    expect(countColumnTracks(hostA)).toBe(3) // 448px -> 3x2
    expect(visibleGuideCount(hostA, "vertical")).toBe(2)
    expect(visibleGuideCount(hostA, "horizontal")).toBe(1)

    await userEvent.click(screen.getByTestId("set-a-449"))
    await nextFrames(1)
    expect(countColumnTracks(hostA)).toBe(3)

    // Resize back down: 448 -> 384 -> 383
    await userEvent.click(screen.getByTestId("set-a-384"))
    await nextFrames(1)
    expect(countColumnTracks(hostA)).toBe(2)
    await userEvent.click(screen.getByTestId("set-a-383"))
    await nextFrames(1)
    expect(countColumnTracks(hostA)).toBe(1)

    // Independent Host B shrinks while Host A stays unchanged
    await userEvent.click(screen.getByTestId("set-b-300"))
    await nextFrames(1)
    expect(countColumnTracks(hostB)).toBe(1)
    expect(countColumnTracks(hostA)).toBe(1)

    // Nested 2-col Grid inside 4-col Grid: outer=4 cols (600px >= 448px), inner=2 cols (300px >= 256px)
    expect(countColumnTracks(screen.getByTestId("outer-grid").element())).toBe(
      4,
    )
    expect(countColumnTracks(screen.getByTestId("inner-grid").element())).toBe(
      2,
    )

    // Responsive child inside fixed 3-col container Grid grows from 1 to 2 cols at 448px
    const respChild = screen.getByTestId("resp-child").element()
    expect(respChild.getBoundingClientRect().width).toBeCloseTo(447 / 3, 0)
    await userEvent.click(screen.getByTestId("set-fixed-448"))
    await nextFrames(1)
    expect(respChild.getBoundingClientRect().width).toBeCloseTo(
      (448 / 3) * 2,
      0,
    )

    // Flex parent with scopeClassName="min-w-0 flex-1" takes remaining 480px (>= 448px -> 3 cols) with gap-4 (16px)
    const flexGrid = screen.getByTestId("flex-grid").element()
    expect(flexGrid.getBoundingClientRect().width).toBeCloseTo(480, 0)
    expect(countColumnTracks(flexGrid)).toBe(3)
    const f1 = screen
      .getByTestId("flex-cell-1")
      .element()
      .getBoundingClientRect()
    const f2 = screen
      .getByTestId("flex-cell-2")
      .element()
      .getBoundingClientRect()
    expect(f2.left - f1.right).toBeCloseTo(16, 0)

    // Viewport mode exact thresholds: sm=640, md=768; 3xs ignored even though container is 420px >= 256px
    await page.viewport(639, 800)
    await nextFrames(2)
    expect(countColumnTracks(vpGrid)).toBe(1)

    await page.viewport(640, 800)
    await nextFrames(2)
    expect(countColumnTracks(vpGrid)).toBe(2)
    // At 640px (< md 768px), vp-union-cell has base colSpan=1 (3xs=2 is ignored in viewport mode!)
    const vpCellAtSm = screen
      .getByTestId("vp-union-cell")
      .element()
      .getBoundingClientRect()
    expect(vpCellAtSm.width).toBeCloseTo(420 / 2, 0)

    await page.viewport(767, 800)
    await nextFrames(2)
    expect(countColumnTracks(vpGrid)).toBe(2)

    await page.viewport(768, 800)
    await nextFrames(2)
    expect(countColumnTracks(vpGrid)).toBe(3)
    const vpCellAtMd = screen
      .getByTestId("vp-union-cell")
      .element()
      .getBoundingClientRect()
    expect(vpCellAtMd.width).toBeCloseTo((420 / 3) * 2, 0)

    // RTL mirroring on reflowed 3-col Grid
    await page.viewport(1024, 800)
    await userEvent.click(screen.getByTestId("set-a-448"))
    await userEvent.click(screen.getByTestId("toggle-dir"))
    await nextFrames(2)
    const c1Rtl = screen
      .getByTestId("a-cell-1")
      .element()
      .getBoundingClientRect()
    const c3Rtl = screen
      .getByTestId("a-cell-3")
      .element()
      .getBoundingClientRect()
    expect(c1Rtl.left).toBeGreaterThan(c3Rtl.left)
  })

  it("clamps 4->2->4 spans, releases out-of-range colStart, and separates implicit columns from rowStart stacking", async () => {
    function PlacementHarness() {
      const [width, setWidth] = useState(480)
      return (
        <div className="p-4 space-y-4">
          <div className="flex gap-2">
            {[320, 400, 480].map((w) => (
              <button
                key={w}
                type="button"
                data-testid={`w-${w}`}
                onClick={() => setWidth(w)}
              >
                {w}
              </button>
            ))}
          </div>

          {/* 4 -> 2 -> 4 span clamping: with colStart={2} (3->1->3) and auto start (3->2->3) */}
          <div style={{ width: `${width}px` }}>
            <Grid data-testid="clamp-grid" columns={{ base: 2, md: 4 }}>
              <GridCell
                data-testid="start2-span3"
                colStart={2}
                colSpan={3}
                style={{ height: "28px" }}
              >
                Start2Span3
              </GridCell>
              <GridCell
                data-testid="auto-span3"
                colSpan={3}
                style={{ height: "28px" }}
              >
                AutoSpan3
              </GridCell>
            </Grid>
          </div>

          {/* Out-of-range colStart={3} rowStart={1} colSpan={2} across 4 -> 2 -> 1 -> 4 */}
          <div style={{ width: `${width}px` }}>
            <Grid
              data-testid="release-grid"
              columns={{ base: 1, sm: 2, md: 4 }}
            >
              <GridCell
                data-testid="rel-a"
                colStart={1}
                rowStart={1}
                style={{ height: "28px" }}
              >
                A
              </GridCell>
              <GridCell
                data-testid="rel-b"
                colStart={3}
                rowStart={1}
                colSpan={2}
                style={{ height: "28px" }}
              >
                B
              </GridCell>
            </Grid>
          </div>

          {/* Two cells pinned to row 1 on 1 col -> implicit column with 0 vertical guides */}
          <div style={{ width: `${width}px` }}>
            <Grid data-testid="implicit-grid" columns={{ base: 1, md: 2 }}>
              <GridCell
                data-testid="imp-a"
                rowStart={1}
                style={{ height: "28px" }}
              >
                ImpA
              </GridCell>
              <GridCell
                data-testid="imp-b"
                rowStart={1}
                style={{ height: "28px" }}
              >
                ImpB
              </GridCell>
            </Grid>
          </div>

          {/* Responsive rowStart={{ base: "auto", md: 1 }} -> stacks on 1 col with 1 horizontal guide */}
          <div style={{ width: `${width}px` }}>
            <Grid data-testid="stack-grid" columns={{ base: 1, md: 2 }}>
              <GridCell
                data-testid="stk-a"
                rowStart={{ base: "auto", md: 1 }}
                style={{ height: "28px" }}
              >
                StkA
              </GridCell>
              <GridCell
                data-testid="stk-b"
                rowStart={{ base: "auto", md: 1 }}
                style={{ height: "28px" }}
              >
                StkB
              </GridCell>
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<PlacementHarness />)
    await nextFrames(2)

    const start2 = screen.getByTestId("start2-span3").element()
    const autoSpan = screen.getByTestId("auto-span3").element()
    const relA = screen.getByTestId("rel-a").element()
    const relB = screen.getByTestId("rel-b").element()
    const implicitGrid = screen.getByTestId("implicit-grid").element()
    const stackGrid = screen.getByTestId("stack-grid").element()

    // At 480px (4 cols): start2 covers 3 tracks (360px), autoSpan covers 3 tracks (360px), relB sits at (3,1) spanning 2 (240px)
    expect(start2.getBoundingClientRect().width).toBeCloseTo(360, 0)
    expect(autoSpan.getBoundingClientRect().width).toBeCloseTo(360, 0)
    expect(relB.getBoundingClientRect().top).toBeCloseTo(
      relA.getBoundingClientRect().top,
      0,
    )
    expect(relB.getBoundingClientRect().width).toBeCloseTo(240, 0)
    expect(visibleGuideCount(implicitGrid, "vertical")).toBe(1)

    // At 400px (2 cols for clamp-grid & release-grid; 1 col for implicit-grid & stack-grid)
    await userEvent.click(screen.getByTestId("w-400"))
    await nextFrames(2)
    // start2 covers 1 track (200px), autoSpan covers 2 tracks (400px)
    expect(start2.getBoundingClientRect().width).toBeCloseTo(200, 0)
    expect(autoSpan.getBoundingClientRect().width).toBeCloseTo(400, 0)
    // relB releases both starts and spans 2 tracks on row 2 (full 400px)
    expect(relB.getBoundingClientRect().top).toBeGreaterThan(
      relA.getBoundingClientRect().top,
    )
    expect(relB.getBoundingClientRect().width).toBeCloseTo(400, 0)

    // At 320px (1 col on release-grid, implicit-grid, stack-grid)
    await userEvent.click(screen.getByTestId("w-320"))
    await nextFrames(2)
    // relB clamps to 1 track (320px) below relA
    expect(relB.getBoundingClientRect().width).toBeCloseTo(320, 0)
    expect(relB.getBoundingClientRect().top).toBeGreaterThan(
      relA.getBoundingClientRect().top,
    )
    // Implicit column: both cells share row 1, creating an implicit col 2 with 0 vertical guides!
    const impA = screen.getByTestId("imp-a").element().getBoundingClientRect()
    const impB = screen.getByTestId("imp-b").element().getBoundingClientRect()
    expect(impA.top).toBeCloseTo(impB.top, 0)
    expect(impB.left).toBeGreaterThan(impA.left)
    expect(visibleGuideCount(implicitGrid, "vertical")).toBe(0)
    // Responsive rowStart release: stacks into 2 rows with 1 horizontal guide
    const stkA = screen.getByTestId("stk-a").element().getBoundingClientRect()
    const stkB = screen.getByTestId("stk-b").element().getBoundingClientRect()
    expect(stkB.top).toBeGreaterThan(stkA.top)
    expect(visibleGuideCount(stackGrid, "horizontal")).toBe(1)

    // Return to 480px (4 cols): original 3/3 spans and (3,1) placement restore
    await userEvent.click(screen.getByTestId("w-480"))
    await nextFrames(2)
    expect(start2.getBoundingClientRect().width).toBeCloseTo(360, 0)
    expect(autoSpan.getBoundingClientRect().width).toBeCloseTo(360, 0)
    expect(relB.getBoundingClientRect().top).toBeCloseTo(
      relA.getBoundingClientRect().top,
      0,
    )
    expect(relB.getBoundingClientRect().width).toBeCloseTo(240, 0)
  })

  it("renders grid-square native 1x1 references, empty 5x2 slot release, and fixed --grid-gap 84px tracks", async () => {
    function SquareHarness() {
      const [emptyFilled, setEmptyFilled] = useState(false)
      const [keepUnitRef, setKeepUnitRef] = useState(true)
      const [emptyWidth, setEmptyWidth] = useState(500)

      return (
        <div className="p-4 space-y-6">
          <div className="flex gap-2">
            <button
              type="button"
              data-testid="fill-empty"
              onClick={() => setEmptyFilled(true)}
            >
              Fill empty
            </button>
            <button
              type="button"
              data-testid="resize-empty"
              onClick={() => setEmptyWidth(350)}
            >
              Resize empty
            </button>
            <button
              type="button"
              data-testid="drop-unit"
              onClick={() => setKeepUnitRef(false)}
            >
              Drop unit
            </button>
          </div>

          {/* 1. Empty 5x2 native square gallery -> ::after keeps 5x2 square and frees slot (1,1) when content arrives */}
          <div style={{ width: `${emptyWidth}px` }}>
            <Grid
              data-testid="empty-square"
              columns={5}
              rows={2}
              className="grid-square"
            >
              {emptyFilled ? (
                <GridCell data-testid="first-arrived">Arrived</GridCell>
              ) : null}
            </Grid>
          </div>

          {/* 2. Native Form 1 (gap-5) with 1x1 reference vs loss of last reference (including clamped span on 1-col) */}
          <div style={{ width: "500px" }}>
            <Grid
              data-testid="native-square"
              columns={5}
              className="grid-square gap-5"
            >
              <GridCell colSpan={2}>Two</GridCell>
              <GridCell colSpan={3}>Three</GridCell>
              {keepUnitRef ? (
                <>
                  <GridCell colSpan={4}>Four</GridCell>
                  <GridCell data-testid="native-unit">One</GridCell>
                </>
              ) : (
                <GridCell colSpan={5}>Five</GridCell>
              )}
            </Grid>
          </div>

          {/* Clamped span on 1-col Grid must NOT act as a native 1x1 square reference */}
          <div style={{ width: "200px" }}>
            <Grid
              data-testid="clamped-square"
              columns={1}
              className="grid-square"
            >
              <GridCell data-testid="clamped-cell" colSpan={2}>
                Clamped
              </GridCell>
            </Grid>
          </div>

          {/* 3. Fixed Form 2: 500px / 5 cols / 20px gap -> 84px fixed tracks even with spans 2, 3, 5 (total height 188px) */}
          <div className="@container" style={{ width: "500px" }}>
            <Grid
              data-testid="fixed-square"
              columns={5}
              className="grid-square [--grid-gap:20px]"
            >
              <GridCell data-testid="fs-span2" colSpan={2}>
                Span 2
              </GridCell>
              <GridCell data-testid="fs-span3" colSpan={3}>
                Span 3
              </GridCell>
              <GridCell
                data-testid="fs-span5"
                colSpan={5}
                className="overflow-auto"
              >
                <div style={{ height: "160px" }}>
                  Long content inside fixed square track
                  <button type="button" data-testid="fs-focus-btn">
                    Focus me
                  </button>
                </div>
              </GridCell>
            </Grid>
          </div>

          {/* Fixed Form 2 with zero gap, unequal gap-y override, fractional gap, and nested ordinary Grid resetting --grid-gap */}
          <div className="@container" style={{ width: "500px" }}>
            <Grid
              data-testid="fixed-zero"
              columns={5}
              rows={2}
              className="grid-square [--grid-gap:0px]"
            >
              <GridCell colSpan={2}>Z1</GridCell>
              <GridCell colSpan={3}>Z2</GridCell>
            </Grid>
          </div>

          <div className="@container" style={{ width: "500px" }}>
            <Grid
              data-testid="fixed-unequal"
              columns={5}
              className="grid-square [--grid-gap:20px] gap-y-2"
            >
              <GridCell data-testid="unequal-2x2" colSpan={2} rowSpan={2}>
                Merged 2x2
              </GridCell>
              <GridCell colSpan={3}>
                <Grid data-testid="nested-reset" columns={2}>
                  <GridCell>ResetA</GridCell>
                  <GridCell>ResetB</GridCell>
                </Grid>
              </GridCell>
            </Grid>
          </div>

          {/* Centered content comparison: five 100px cells padded 8px (84px content inset 8px) vs 16px gap flush */}
          <div className="@container" style={{ width: "500px" }}>
            <Grid
              data-testid="padded-centered"
              columns={5}
              className="grid-square [--grid-gap:0px]"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <GridCell key={n} data-testid={`pad-cell-${n}`} className="p-2">
                  <div
                    data-testid={`pad-box-${n}`}
                    className="flex size-full items-center justify-center"
                  >
                    {n}
                  </div>
                </GridCell>
              ))}
            </Grid>
          </div>

          <div className="@container" style={{ width: "484px" }}>
            <Grid
              data-testid="gapped-flush"
              columns={5}
              className="grid-square [--grid-gap:16px]"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <GridCell key={n} data-testid={`gap-cell-${n}`}>
                  <div
                    data-testid={`gap-box-${n}`}
                    className="flex size-full items-center justify-center"
                  >
                    {n}
                  </div>
                </GridCell>
              ))}
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<SquareHarness />)
    await nextFrames(2)

    // 1. Empty 5x2 square tracks: 100x100 at 500px, resizes to 70x70 at 350px, frees (1,1) on arrival
    const emptySquare = screen.getByTestId("empty-square").element()
    expect(emptySquare.getBoundingClientRect().height).toBeCloseTo(200, 0)
    await userEvent.click(screen.getByTestId("resize-empty"))
    await nextFrames(1)
    expect(emptySquare.getBoundingClientRect().height).toBeCloseTo(140, 0)
    await userEvent.click(screen.getByTestId("fill-empty"))
    await nextFrames(1)
    const arrived = screen.getByTestId("first-arrived").element()
    expect(arrived.getBoundingClientRect().left).toBeCloseTo(
      emptySquare.getBoundingClientRect().left,
      0,
    )
    expect(arrived.getBoundingClientRect().top).toBeCloseTo(
      emptySquare.getBoundingClientRect().top,
      0,
    )

    // 2. Native Form 1 keeps 84px tracks while 1x1 reference exists, drops when last reference is removed
    const nativeSquare = screen.getByTestId("native-square").element()
    expect(
      parseTrackSizes(getComputedStyle(nativeSquare).gridTemplateRows)[0],
    ).toBeCloseTo(84, 0)
    await userEvent.click(screen.getByTestId("drop-unit"))
    await nextFrames(1)
    expect(
      parseTrackSizes(getComputedStyle(nativeSquare).gridTemplateRows)[0],
    ).toBeLessThan(60)

    // Clamped 2-col span on 1-col Grid does NOT become a 200x200 square reference
    const clampedCell = screen.getByTestId("clamped-cell").element()
    expect(clampedCell.getBoundingClientRect().height).toBeLessThan(100)

    // 3. Fixed Form 2: 500px / 5 cols / 20px gap -> 84px rows, total height 188px, rectangular merged bounds, overflow + focus
    const fixedSquare = screen.getByTestId("fixed-square").element()
    const fsRows = parseTrackSizes(
      getComputedStyle(fixedSquare).gridTemplateRows,
    )
    expect(fsRows[0]).toBeCloseTo(84, 0)
    expect(fsRows[1]).toBeCloseTo(84, 0)
    expect(fixedSquare.getBoundingClientRect().height).toBeCloseTo(188, 0)
    // Span 2 covers 84 + 20 + 84 = 188px width x 84px height
    expect(
      screen.getByTestId("fs-span2").element().getBoundingClientRect().width,
    ).toBeCloseTo(188, 0)
    // Accessible overflow & focus inside fixed track
    const fsBtn = screen.getByTestId("fs-focus-btn").element() as HTMLElement
    fsBtn.focus()
    expect(document.activeElement).toBe(fsBtn)

    // Fixed zero gap: 500px / 5 cols -> 100px tracks, 200px total height
    expect(
      screen.getByTestId("fixed-zero").element().getBoundingClientRect().height,
    ).toBeCloseTo(200, 0)

    // Unequal row-gap override (gap-y-2 = 8px): 2x2 merged cell is 188px wide x 176px tall (rectangular!)
    const unequalRect = screen
      .getByTestId("unequal-2x2")
      .element()
      .getBoundingClientRect()
    expect(unequalRect.width).toBeCloseTo(188, 0)
    expect(unequalRect.height).toBeCloseTo(176, 0)
    // Nested ordinary Grid resets --grid-gap (column-gap is 0px, not inherited 20px)
    expect(
      Number.parseFloat(
        getComputedStyle(screen.getByTestId("nested-reset").element())
          .columnGap,
      ),
    ).toBe(0)

    // Centered content recipe: padded 100px cells -> 84px content box inset 8px from frame; 16px gap -> 84px box flush with frame
    const padGridRect = screen
      .getByTestId("padded-centered")
      .element()
      .getBoundingClientRect()
    const padBox1 = screen
      .getByTestId("pad-box-1")
      .element()
      .getBoundingClientRect()
    expect(padBox1.width).toBeCloseTo(84, 0)
    expect(padBox1.left - padGridRect.left).toBeCloseTo(8, 0)

    const gapGridRect = screen
      .getByTestId("gapped-flush")
      .element()
      .getBoundingClientRect()
    const gapBox1 = screen
      .getByTestId("gap-box-1")
      .element()
      .getBoundingClientRect()
    expect(gapBox1.width).toBeCloseTo(84, 0)
    expect(gapBox1.left - gapGridRect.left).toBeCloseTo(0, 0)
  })

  it("matches scripts-disabled paint, preserves input focus and 448px frame invariance, and counts zero reads", async () => {
    // 1. Scripts-disabled first paint in sandboxed iframe at 448px -> 3x2 square layout
    const iframe = document.createElement("iframe")
    iframe.setAttribute("sandbox", "allow-same-origin")
    iframe.style.width = "500px"
    iframe.style.height = "360px"
    iframe.srcdoc = buildResponsiveScriptsDisabledSrcDoc()
    document.body.appendChild(iframe)
    try {
      await new Promise<void>((resolve) => {
        iframe.addEventListener("load", () => resolve(), { once: true })
      })
      const doc = iframe.contentDocument!
      const win = iframe.contentWindow as unknown as {
        __GRID_RESP_SCRIPT_RAN?: boolean
      }
      expect(win.__GRID_RESP_SCRIPT_RAN).toBeUndefined()
      const ssrGrid = doc.getElementById("ssr-responsive-grid")!
      expect(countColumnTracks(ssrGrid)).toBe(3)
      expect(ssrGrid.parentElement?.getAttribute("data-slot")).toBe(
        "grid-scope",
      )
      expect(
        ssrGrid.querySelectorAll('[data-slot="corner-marks"]'),
      ).toHaveLength(1)

      const padded = doc.getElementById("ssr-padded-grid")!
      const segments = (axis: "horizontal" | "vertical") =>
        Array.from(
          padded.querySelectorAll(
            `[data-slot="grid-guide"][data-axis="${axis}"]`,
          ),
          (guide) => guide.getBoundingClientRect(),
        ).filter(({ width, height }) => width > 0 && height > 0)
      for (const [width, columns, rows] of [
        [448, 3, 2],
        [360, 1, 6],
        [400, 2, 3],
      ] as const) {
        doc.getElementById("host")!.style.width = `${width}px`
        expect(segments("horizontal")).toHaveLength((rows - 1) * columns)
        const vertical = segments("vertical")
        expect(vertical).toHaveLength(rows * (columns - 1))
        if (columns > 1) {
          expect(Math.max(...vertical.map((rect) => rect.bottom))).toBeCloseTo(
            padded.getBoundingClientRect().bottom,
            0,
          )
        }
      }

      // CSS can remove tracks without changing the declared cell count.
      padded.style.paddingBottom = "0"
      const cards = padded.querySelectorAll<HTMLElement>(
        '[data-slot="grid-cell"]',
      )
      for (const card of Array.from(cards).slice(2)) {
        card.style.display = "none"
      }
      expect(segments("vertical")).toHaveLength(1)
      expect(segments("horizontal")).toHaveLength(0)
    } finally {
      iframe.remove()
    }

    // 2. ResponsiveProvider isolation vs Grid compiled viewport threshold (md=768px vs provider md=880px)
    const providerBreakpoints = { ...responsiveBreakpoints, md: "880px" }
    function ProviderCompareHarness() {
      const hookVal = useBreakpointValue({ base: "base", md: "md" })
      return (
        <div>
          <span data-testid="hook-val">{hookVal}</span>
          <Grid
            responsive="viewport"
            data-testid="provider-grid"
            columns={{ base: 1, md: 3 }}
          >
            <GridCell>P1</GridCell>
            <GridCell>P2</GridCell>
            <GridCell>P3</GridCell>
          </Grid>
        </div>
      )
    }

    await page.viewport(800, 700)
    document.documentElement.style.setProperty("--breakpoint-md", "880px")
    const providerScreen = await render(
      <ResponsiveProvider breakpoints={providerBreakpoints}>
        <ProviderCompareHarness />
      </ResponsiveProvider>,
    )
    await nextFrames(2)
    // At 800px: Grid compiled viewport md (768px) is 3 cols, while provider hook (880px) is still "base"
    expect(
      countColumnTracks(providerScreen.getByTestId("provider-grid").element()),
    ).toBe(3)
    expect(providerScreen.getByTestId("hook-val").element().textContent).toBe(
      "base",
    )
    await providerScreen.unmount()
    document.documentElement.style.removeProperty("--breakpoint-md")

    // 3. Live runtime counter across 3 responsive Grids, edited input/selection/focus across resizes, and 0/1/4px frame width invariance at 448px
    await page.viewport(1024, 800)
    const counter = createLayoutRuntimeCounter()
    try {
      function LiveResponsiveHarness() {
        const [width, setWidth] = useState(448)
        const [frameWidth, setFrameWidth] = useState("1px")
        return (
          <div className="p-4 space-y-4">
            <button
              type="button"
              data-testid="live-resize"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setWidth((w) => (w === 448 ? 360 : 448))}
            >
              Resize
            </button>
            <button
              type="button"
              data-testid="live-frame-0"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setFrameWidth("0px")}
            >
              Frame 0
            </button>
            <button
              type="button"
              data-testid="live-frame-4"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setFrameWidth("4px")}
            >
              Frame 4
            </button>

            <div style={{ width: `${width}px` }}>
              <Grid
                data-testid="live-resp-1"
                columns={{ base: 1, sm: 2, md: 3 }}
                cornerMarks="crosshair"
                style={{ "--frame-width": frameWidth } as CSSProperties}
              >
                <Fragment key="k1">
                  <GridCell key="item" className="p-2">
                    <input
                      data-testid="live-resp-input"
                      aria-label="Responsive field"
                      defaultValue="hello"
                    />
                  </GridCell>
                </Fragment>
                <Fragment key="k2">
                  <GridCell key="item" colStart={3} rowStart={1} colSpan={1}>
                    Released at narrow
                  </GridCell>
                </Fragment>
              </Grid>
            </div>

            <div style={{ width: `${width}px` }}>
              <Grid
                responsive="viewport"
                data-testid="live-resp-2"
                columns={{ base: 1, md: 3 }}
              >
                <GridCell>V1</GridCell>
                <GridCell>V2</GridCell>
              </Grid>
            </div>

            <div style={{ width: `${width}px` }}>
              <Grid
                data-testid="live-resp-3"
                columns={{ base: 2, md: 4 }}
                className="grid-square [--grid-gap:12px]"
              >
                <GridCell colSpan={2}>S1</GridCell>
                <GridCell colSpan={2}>S2</GridCell>
              </Grid>
            </div>
          </div>
        )
      }

      const liveScreen = await render(<LiveResponsiveHarness />)
      await nextFrames(2)

      const inputEl = counter.whilePaused(() => {
        const el = liveScreen
          .getByTestId("live-resp-input")
          .element() as HTMLInputElement
        el.focus()
        el.value = "edited-resp"
        el.setSelectionRange(1, 5)
        return el
      })

      // 0px, 1px, 4px frame widths at exactly 448px leave bounds and 3-column query threshold unchanged
      const rect1px = counter.whilePaused(() =>
        liveScreen.getByTestId("live-resp-1").element().getBoundingClientRect(),
      )
      expect(
        counter.whilePaused(() =>
          countColumnTracks(liveScreen.getByTestId("live-resp-1").element()),
        ),
      ).toBe(3)

      await userEvent.click(liveScreen.getByTestId("live-frame-0"))
      await nextFrames(1)
      const rect0px = counter.whilePaused(() =>
        liveScreen.getByTestId("live-resp-1").element().getBoundingClientRect(),
      )
      expect(rect0px.width).toBeCloseTo(rect1px.width, 2)
      expect(
        counter.whilePaused(() =>
          countColumnTracks(liveScreen.getByTestId("live-resp-1").element()),
        ),
      ).toBe(3)

      await userEvent.click(liveScreen.getByTestId("live-frame-4"))
      await nextFrames(1)
      const rect4px = counter.whilePaused(() =>
        liveScreen.getByTestId("live-resp-1").element().getBoundingClientRect(),
      )
      expect(rect4px.width).toBeCloseTo(rect1px.width, 2)
      expect(
        counter.whilePaused(() =>
          countColumnTracks(liveScreen.getByTestId("live-resp-1").element()),
        ),
      ).toBe(3)

      // Resize across breakpoints (448 -> 360 -> 448) and verify input identity, value, selection, and focus survive
      await userEvent.click(liveScreen.getByTestId("live-resize"))
      await nextFrames(1)
      await userEvent.click(liveScreen.getByTestId("live-resize"))
      await nextFrames(1)

      counter.whilePaused(() => {
        const afterInput = liveScreen
          .getByTestId("live-resp-input")
          .element() as HTMLInputElement
        expect(afterInput).toBe(inputEl)
        expect(afterInput.value).toBe("edited-resp")
        expect(afterInput.selectionStart).toBe(1)
        expect(afterInput.selectionEnd).toBe(5)
        expect(document.activeElement).toBe(afterInput)
      })

      expect(counter.snapshot()).toEqual({
        geometryReads: gridRenderLimits.GR15,
        observers: gridRenderLimits.GR15,
        subscriptions: gridRenderLimits.GR15,
      })

      // +1 negative controls for each live runtime counter
      liveScreen.getByTestId("live-resp-1").element().getBoundingClientRect()
      const ro = new ResizeObserver(() => {})
      ro.observe(liveScreen.getByTestId("live-resp-1").element())
      ro.disconnect()
      window.matchMedia("(min-width: 768px)")
      const neg = counter.snapshot()
      expect(neg.geometryReads).toBeGreaterThanOrEqual(
        gridRenderLimits.GR15 + 1,
      )
      expect(neg.observers).toBeGreaterThanOrEqual(gridRenderLimits.GR15 + 1)
      expect(neg.subscriptions).toBeGreaterThanOrEqual(
        gridRenderLimits.GR15 + 1,
      )
    } finally {
      counter.restore()
    }
  })

  it("keeps empty grid-square non-collapsed when paired with GridIntersections, GridMark probes, and corner gate", async () => {
    const view = await render(
      <div style={{ width: "500px" }}>
        <Grid
          data-testid="empty-square-decorated"
          columns={5}
          rows={2}
          cornerMarks="crop"
          className="grid-square"
        >
          <GridMark x={2} y={2} finish="dots" />
          <GridIntersections finish="crosshair" />
        </Grid>
      </div>,
    )
    await nextFrames(4)

    const gridEl = view.getByTestId("empty-square-decorated").element()
    const rect = gridEl.getBoundingClientRect()
    const rowTracks = parseTrackSizes(getComputedStyle(gridEl).gridTemplateRows)

    // 500px / 5 columns = 100px per square track -> 2 rows = 200px total height (never 0px)
    expect(rect.width).toBeCloseTo(500, 1)
    expect(rect.height).toBeCloseTo(200, 1)
    expect(rowTracks).toHaveLength(2)
    expect(rowTracks[0]).toBeCloseTo(100, 1)
    expect(rowTracks[1]).toBeCloseTo(100, 1)
  })
})
