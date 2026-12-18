import { Fragment, useState, type CSSProperties } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  Grid,
  GridCell,
  type GridCellPattern,
  type GridGuides,
  type GridSolid,
} from "@/components/ui/shadcn-extended/grid"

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
  await resetEmulation()
})

function buildScriptsDisabledClippingSrcDoc(): string {
  const markup = renderToStaticMarkup(
    <div style={{ width: "300px" }}>
      {/* Whole 300px horizontal guide with 10% inset and middle 100px cut */}
      <Grid
        id="ssr-whole-cut"
        columns={3}
        rows={2}
        guides="horizontal"
        style={
          {
            "--guide-horizontal-inset": "10%",
          } as CSSProperties
        }
      >
        <GridCell
          colStart={2}
          rowStart={1}
          colSpan={1}
          rowSpan={2}
          solid="horizontal"
          style={{ height: "60px" }}
        >
          Cut middle
        </GridCell>
      </Grid>

      {/* Segmented 300px horizontal guide (3x100px) with 10% inset and middle cut */}
      <Grid
        id="ssr-seg-cut"
        columns={3}
        rows={2}
        guides="horizontal"
        segmentedGuides="horizontal"
        style={
          {
            marginTop: "12px",
            "--guide-horizontal-inset": "10%",
          } as CSSProperties
        }
      >
        <GridCell
          colStart={2}
          rowStart={1}
          colSpan={1}
          rowSpan={2}
          solid="horizontal"
          style={{ height: "60px" }}
        >
          Seg cut middle
        </GridCell>
      </Grid>

      {/* visibility: hidden retains cut & keeps neighbor visible vs display: none releases cut */}
      <Grid
        id="ssr-visibility-cut"
        columns={3}
        rows={2}
        style={{ marginTop: "12px", columnGap: "16px" }}
      >
        <GridCell
          colStart={1}
          rowStart={1}
          colSpan={2}
          solid="vertical"
          style={{ height: "40px", visibility: "hidden" }}
        >
          Hidden box
        </GridCell>
        <GridCell style={{ height: "40px" }}>Neighbor</GridCell>
      </Grid>

      <Grid
        id="ssr-display-none-cut"
        columns={3}
        rows={2}
        style={{ marginTop: "12px", columnGap: "16px" }}
      >
        <GridCell
          colStart={1}
          rowStart={1}
          colSpan={2}
          solid="vertical"
          style={{ height: "40px", display: "none" }}
        >
          None box
        </GridCell>
        <GridCell style={{ height: "40px" }}>Neighbor</GridCell>
      </Grid>
    </div>,
  )

  const css = [
    serializeManifestCssTree(patternsManifest.css as Record<string, unknown>),
    serializeManifestCssTree(
      cornerMarksManifest.css as Record<string, unknown>,
    ),
    serializeManifestCssTree(gridManifest.css as Record<string, unknown>),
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
  body { margin: 16px; background: var(--background); color: var(--foreground); font: 12px/1.2 sans-serif; }
  ${css}
</style>
</head>
<body>
  <script>window.__GRID_CLIP_SCRIPT_RAN = true;</script>
  ${markup}
</body>
</html>`
}

async function sampleGrid(grid: Element) {
  const shot = await page
    .elementLocator(grid)
    .screenshot({ save: false, base64: true })
  const img = new Image()
  img.src = `data:image/png;base64,${typeof shot === "string" ? shot : shot.base64}`
  await img.decode()
  const canvas = document.createElement("canvas")
  canvas.width = grid.clientWidth
  canvas.height = grid.clientHeight
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return ctx
}

describe("Grid clipping & inset browser runtime", () => {
  it("paints whole-guide insets before vertical cuts, including unequal implicit rows", async () => {
    const screen = await render(
      <div
        style={
          {
            width: 200,
            background: "white",
            "--guide-width": "4px",
            "--guide-color": "red",
          } as CSSProperties
        }
      >
        <Grid
          data-testid="vertical"
          columns={2}
          rows={3}
          guides="vertical"
          style={
            { height: 300, "--guide-vertical-inset": "10%" } as CSSProperties
          }
        >
          <GridCell colStart={1} rowStart={2} colSpan={2} solid />
        </Grid>
        <Grid
          data-testid="unequal"
          columns={2}
          style={
            {
              "--guide-vertical-inset": "20%",
              "--guide-horizontal-color": "blue",
            } as CSSProperties
          }
        >
          <GridCell
            colStart={1}
            rowStart={1}
            colSpan={2}
            solid
            style={{ height: 20 }}
          />
          <GridCell style={{ height: 180 }} />
        </Grid>
      </div>,
    )

    for (const [id, intervals] of [
      [
        "vertical",
        [
          [30, 100],
          [200, 270],
        ],
      ],
      ["unequal", [[40, 160]]],
    ] as const) {
      const grid = screen.getByTestId(id).element()
      const ctx = await sampleGrid(grid)
      const pixels = ctx.getImageData(100, 0, 1, grid.clientHeight).data
      const painted = Array.from(
        { length: grid.clientHeight },
        (_, y) => y,
      ).filter(
        (y) =>
          pixels[4 * y] > 220 &&
          pixels[4 * y + 1] < 30 &&
          pixels[4 * y + 2] < 30,
      )
      const expected = intervals.flatMap(([start, end]) =>
        Array.from({ length: end - start }, (_, y) => start + y),
      )
      expect(painted, id).toEqual(expected)
    }
  })

  it("keeps the whole stroke pattern through cuts, scrolling and CSS restoration", async () => {
    const screen = await render(
      <div style={{ overflow: "auto", height: 300 }} data-testid="scroller">
        <div style={{ paddingTop: 40 }}>
          <Grid
            columns={3}
            rows={3}
            data-testid="pattern"
            frame={false}
            style={
              {
                width: 300,
                height: 300,
                background: "white",
                "--guide-inset": "10%",
                "--guide-width": "4px",
                "--guide-horizontal-color": "red",
                "--guide-vertical-color": "blue",
                "--guide-style": "dash-dot",
              } as CSSProperties
            }
          >
            <GridCell colStart={2} rowStart={1} rowSpan={2} solid />
            <GridCell colStart={1} rowStart={2} colSpan={2} solid />
          </Grid>
        </div>
      </div>,
    )
    screen.getByTestId("scroller").element().scrollTop = 40
    const grid = screen.getByTestId("pattern").element() as HTMLElement
    for (const cut of ["active", "none", "active"]) {
      grid.style.setProperty("--grid-cut", cut)
      await nextFrames(2)
      const context = await sampleGrid(grid)
      for (const vertical of [false, true]) {
        const sample = (line: number) => {
          const { data } = vertical
            ? context.getImageData(line, 0, 1, 300)
            : context.getImageData(0, line, 300, 1)
          return Array.from({ length: 300 }, (_, i) => i).filter(
            (i) =>
              data[4 * i + 1] < 30 &&
              Math.abs(i - 100) > 3 &&
              Math.abs(i - 200) > 3,
          )
        }
        const reference = sample(200)
        expect(reference[0]).toBe(30)
        expect(reference.at(-1)).toBeGreaterThan(240)
        expect(reference.at(-1)).toBeLessThan(270)
        expect(sample(100)).toEqual(
          cut === "none"
            ? reference
            : reference.filter((i) => i < 100 || i >= 200),
        )
      }
    }
  })

  it("applies length, percentage, exhausted, and asymmetric LTR/RTL guide insets before clipping and measures from gutter centers", async () => {
    function InsetHarness() {
      const [dir, setDir] = useState<"ltr" | "rtl">("ltr")
      const [inset, setInset] = useState("16px")
      return (
        <div dir={dir} className="p-6 space-y-6">
          <button
            type="button"
            data-testid="toggle-dir"
            onClick={() => setDir((d) => (d === "ltr" ? "rtl" : "ltr"))}
          >
            Dir
          </button>
          <button
            type="button"
            data-testid="set-exhausted"
            onClick={() => setInset("50%")}
          >
            Exhaust
          </button>
          <button
            type="button"
            data-testid="set-zero"
            onClick={() => setInset("0px")}
          >
            Zero
          </button>

          {/* 120px track with 16px per end -> 88px stroke; 50% -> 0px */}
          <div style={{ width: "120px" }}>
            <Grid
              data-testid="grid-120"
              columns={1}
              rows={2}
              style={{ "--guide-horizontal-inset": inset } as CSSProperties}
            >
              <GridCell style={{ height: "40px" }}>A</GridCell>
              <GridCell style={{ height: "40px" }}>B</GridCell>
            </Grid>
          </div>

          {/* 300px whole guide with 10% inset + middle 100px cut -> 30-100 & 200-270px */}
          <div style={{ width: "300px" }}>
            <Grid
              data-testid="grid-300-whole"
              columns={3}
              rows={3}
              guides="horizontal"
              style={
                {
                  "--guide-horizontal-inset": "10%",
                  "--guide-style": "dash-dot",
                } as CSSProperties
              }
            >
              <GridCell
                colStart={2}
                rowStart={1}
                colSpan={1}
                rowSpan={2}
                solid="horizontal"
                style={{ height: "60px" }}
              >
                Middle
              </GridCell>
            </Grid>
          </div>

          {/* 300px 3x100px segmented guide with 10% inset + middle cut -> 10-90 & 210-290px */}
          <div style={{ width: "300px" }}>
            <Grid
              data-testid="grid-300-seg"
              columns={3}
              rows={2}
              guides="horizontal"
              segmentedGuides="horizontal"
              style={{ "--guide-horizontal-inset": "10%" } as CSSProperties}
            >
              <GridCell
                colStart={2}
                rowStart={1}
                colSpan={1}
                rowSpan={2}
                solid="horizontal"
                style={{ height: "60px" }}
              >
                Middle seg
              </GridCell>
            </Grid>
          </div>

          {/* Positive gap 24px with 8px inset each side -> 16px opening from gutter center */}
          <div style={{ width: "348px" }}>
            <Grid
              data-testid="grid-gap-inset"
              columns={3}
              rows={2}
              segmentedGuides={true}
              style={
                {
                  columnGap: "24px",
                  rowGap: "16px",
                  "--guide-inset": "8px",
                } as CSSProperties
              }
            >
              <GridCell style={{ height: "50px" }}>1</GridCell>
              <GridCell style={{ height: "50px" }}>2</GridCell>
              <GridCell style={{ height: "50px" }}>3</GridCell>
              <GridCell style={{ height: "50px" }}>4</GridCell>
              <GridCell style={{ height: "50px" }}>5</GridCell>
              <GridCell style={{ height: "50px" }}>6</GridCell>
            </Grid>
          </div>

          {/* Asymmetric logical insets (inline-start mirrors in RTL) */}
          <div style={{ width: "200px" }}>
            <Grid
              data-testid="grid-asym"
              columns={2}
              rows={2}
              style={
                {
                  "--guide-horizontal-inset-start": "24px",
                  "--guide-horizontal-inset-end": "8px",
                  "--guide-vertical-inset-start": "12px",
                  "--guide-vertical-inset-end": "4px",
                } as CSSProperties
              }
            >
              <GridCell style={{ height: "60px" }}>1</GridCell>
              <GridCell style={{ height: "60px" }}>2</GridCell>
              <GridCell style={{ height: "60px" }}>3</GridCell>
              <GridCell style={{ height: "60px" }}>4</GridCell>
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<InsetHarness />)
    await nextFrames(2)

    // 120px guide with 16px per end -> 88px painted pseudo-element
    const g120 = screen.getByTestId("grid-120").element() as HTMLElement
    const hGuide120 = g120.querySelector(
      '[data-slot="grid-guide"][data-axis="horizontal"]',
    )!
    expect(
      parseFloat(getComputedStyle(hGuide120, "::before").width),
    ).toBeCloseTo(88, 1)

    // Exhausted 50% inset -> 0px stroke
    await userEvent.click(screen.getByTestId("set-exhausted"))
    await nextFrames(1)
    expect(
      parseFloat(getComputedStyle(hGuide120, "::before").width),
    ).toBeCloseTo(0, 1)

    // Zero inset restores full 120px stroke
    await userEvent.click(screen.getByTestId("set-zero"))
    await nextFrames(1)
    expect(
      parseFloat(getComputedStyle(hGuide120, "::before").width),
    ).toBeCloseTo(120, 1)

    g120.style.setProperty("--guide-horizontal-inset", "0")
    expect(
      parseFloat(getComputedStyle(hGuide120, "::before").width),
    ).toBeCloseTo(120, 1)

    // 300px whole guide with 10% inset + middle 100px cut -> 30-100 & 200-270px
    const gWhole = screen.getByTestId("grid-300-whole").element()
    const wholeRect = gWhole.getBoundingClientRect()
    const wholeWindows = gWhole.querySelectorAll(
      '[data-slot="grid-guide"][data-axis="horizontal"][data-clipped]',
    )
    expect(wholeWindows).toHaveLength(3)
    const w0Rect = wholeWindows[0].getBoundingClientRect()
    const w1Rect = wholeWindows[1].getBoundingClientRect()
    const w2Rect = wholeWindows[2].getBoundingClientRect()
    expect(w0Rect.left - wholeRect.left).toBeCloseTo(0, 1)
    expect(w0Rect.width).toBeCloseTo(100, 1)
    expect(w1Rect.width).toBeCloseTo(0, 1)
    expect(w2Rect.left - wholeRect.left).toBeCloseTo(200, 1)
    expect(w2Rect.width).toBeCloseTo(100, 1)

    // The uninterrupted second guide is the 30..270px reference.
    const stroke0 = gWhole.querySelector(
      '[data-slot="grid-guide"][data-line="3"]',
    )!
    expect(stroke0.getBoundingClientRect().width).toBeCloseTo(300, 1)
    const stroke0Before = getComputedStyle(stroke0, "::before")
    expect(parseFloat(stroke0Before.left)).toBeCloseTo(30, 1)
    expect(parseFloat(stroke0Before.width)).toBeCloseTo(240, 1)
    // The clipped guide keeps that inset and the same dash-dot paint.
    expect(stroke0Before.backgroundImage).toContain("repeating-linear-gradient")

    for (const interval of wholeWindows) {
      const stroke = getComputedStyle(interval, "::before")
      expect(parseFloat(stroke.width)).toBeCloseTo(240, 1)
      expect(stroke.backgroundImage).toBe(stroke0Before.backgroundImage)
    }

    // 300px segmented 3x100px guide with 10% inset + middle cut -> 10-90 & 210-290px
    const gSeg = screen.getByTestId("grid-300-seg").element()
    const segWindows = gSeg.querySelectorAll(
      '[data-slot="grid-guide"][data-axis="horizontal"]',
    )
    expect(segWindows).toHaveLength(3)
    expect(segWindows[0].getBoundingClientRect().width).toBeCloseTo(100, 1)
    expect(segWindows[1].getBoundingClientRect().width).toBeCloseTo(0, 1)
    expect(segWindows[2].getBoundingClientRect().width).toBeCloseTo(100, 1)
    const seg0Before = getComputedStyle(segWindows[0], "::before")
    expect(parseFloat(seg0Before.left)).toBeCloseTo(10, 1)
    expect(parseFloat(seg0Before.width)).toBeCloseTo(80, 1)

    // Positive 24px gap + 8px inset each side -> exact 16px opening across gutter midpoint
    const gGap = screen.getByTestId("grid-gap-inset").element()
    const gapSegs = gGap.querySelectorAll(
      '[data-slot="grid-guide"][data-axis="horizontal"]',
    )
    expect(gapSegs).toHaveLength(3)
    const s0Rect = gapSegs[0].getBoundingClientRect()
    const s1Rect = gapSegs[1].getBoundingClientRect()
    // Segment 0 ends at exact gutter center where Segment 1 begins
    expect(s0Rect.right).toBeCloseTo(s1Rect.left, 1)
    const s0Before = getComputedStyle(gapSegs[0], "::before")
    const s1Before = getComputedStyle(gapSegs[1], "::before")
    const paintedS0Right =
      s0Rect.left + parseFloat(s0Before.left) + parseFloat(s0Before.width)
    const paintedS1Left = s1Rect.left + parseFloat(s1Before.left)
    expect(paintedS1Left - paintedS0Right).toBeCloseTo(16, 1)

    // Asymmetric logical insets in LTR vs RTL
    const gAsym = screen.getByTestId("grid-asym").element()
    const hAsym = gAsym.querySelector(
      '[data-slot="grid-guide"][data-axis="horizontal"]',
    )!
    expect(parseFloat(getComputedStyle(hAsym, "::before").left)).toBeCloseTo(
      24,
      1,
    )
    expect(parseFloat(getComputedStyle(hAsym, "::before").width)).toBeCloseTo(
      168,
      1,
    )

    await userEvent.click(screen.getByTestId("toggle-dir"))
    await nextFrames(2)
    expect(parseFloat(getComputedStyle(hAsym, "::before").right)).toBeCloseTo(
      24,
      1,
    )
    expect(parseFloat(getComputedStyle(hAsym, "::before").width)).toBeCloseTo(
      168,
      1,
    )
  })

  it("clips positioned 2x2 spans per axis, transitions 4->2->1->4 columns and tall-to-wide cards, and matches V1 clipping over transparent backgrounds", async () => {
    function TransitionHarness() {
      const [solidMode, setSolidMode] = useState<GridSolid>(false)
      const [cols, setCols] = useState(4)
      const [wide, setWide] = useState(false)

      return (
        <div className="p-6 space-y-6">
          <button
            type="button"
            data-testid="solid-false"
            onClick={() => setSolidMode(false)}
          >
            Off
          </button>
          <button
            type="button"
            data-testid="solid-h"
            onClick={() => setSolidMode("horizontal")}
          >
            H
          </button>
          <button
            type="button"
            data-testid="solid-v"
            onClick={() => setSolidMode("vertical")}
          >
            V
          </button>
          <button
            type="button"
            data-testid="solid-both"
            onClick={() => setSolidMode(true)}
          >
            Both
          </button>
          <button type="button" data-testid="cols-4" onClick={() => setCols(4)}>
            4
          </button>
          <button type="button" data-testid="cols-2" onClick={() => setCols(2)}>
            2
          </button>
          <button type="button" data-testid="cols-1" onClick={() => setCols(1)}>
            1
          </button>
          <button
            type="button"
            data-testid="flip-card"
            onClick={() => setWide((w) => !w)}
          >
            Flip
          </button>

          {/* 2x2 positioned span over linear gradient background */}
          <div
            style={{
              width: "300px",
              background:
                "linear-gradient(135deg, rgb(254, 215, 170), rgb(186, 230, 253))",
            }}
          >
            <Grid data-testid="grid-2x2" columns={3} rows={3}>
              <GridCell
                data-testid="cell-2x2"
                colStart={1}
                rowStart={1}
                colSpan={2}
                rowSpan={2}
                solid={solidMode}
                style={{ height: "100px" }}
              >
                <button
                  type="button"
                  data-testid="fixed-descendant"
                  style={{ position: "fixed", top: "12px", right: "12px" }}
                >
                  Pinned
                </button>
                Span 2x2
              </GridCell>
              <GridCell style={{ height: "50px" }}>R1C3</GridCell>
              <GridCell style={{ height: "50px" }}>R2C3</GridCell>
              <GridCell style={{ height: "50px" }}>R3C1</GridCell>
              <GridCell style={{ height: "50px" }}>R3C2</GridCell>
              <GridCell style={{ height: "50px" }}>R3C3</GridCell>
            </Grid>
          </div>

          {/* A at (1, 1) + B at (3, 1) colSpan=2 solid across 4 -> 2 -> 1 -> 4 */}
          <div style={{ width: "320px" }}>
            <Grid data-testid="grid-seq" columns={cols}>
              <GridCell
                data-testid="seq-a"
                colStart={1}
                rowStart={1}
                style={{ height: "40px" }}
              >
                A
              </GridCell>
              <GridCell
                data-testid="seq-b"
                colStart={3}
                rowStart={1}
                colSpan={2}
                solid
                style={{ height: "40px" }}
              >
                B
              </GridCell>
            </Grid>
          </div>

          {/* Tall-to-wide card flip */}
          <div style={{ width: "300px" }}>
            <Grid data-testid="grid-flip" columns={3} rows={2}>
              <GridCell
                colStart={1}
                rowStart={1}
                colSpan={wide ? 2 : 1}
                rowSpan={wide ? 1 : 2}
                solid
                style={{ height: wide ? "40px" : "80px" }}
              >
                Card
              </GridCell>
              <GridCell style={{ height: "40px" }}>2</GridCell>
              <GridCell style={{ height: "40px" }}>3</GridCell>
            </Grid>
          </div>

          {/* V1 clipping example: A, B (2, 1) colSpan=2 solid, C auto colSpan=2 */}
          <div style={{ width: "300px" }}>
            <Grid data-testid="grid-v1" columns={3}>
              <GridCell style={{ height: "40px" }}>A</GridCell>
              <GridCell
                colStart={2}
                rowStart={1}
                colSpan={2}
                solid
                style={{ height: "40px" }}
              >
                B
              </GridCell>
              <GridCell colSpan={2} style={{ height: "40px" }}>
                C
              </GridCell>
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<TransitionHarness />)
    await nextFrames(2)

    // Transparent cell background preserved; fixed descendant retains viewport position
    expect(
      getComputedStyle(screen.getByTestId("cell-2x2").element())
        .backgroundColor,
    ).toBe("rgba(0, 0, 0, 0)")
    const fixedRect = screen
      .getByTestId("fixed-descendant")
      .element()
      .getBoundingClientRect()
    expect(fixedRect.top).toBeCloseTo(12, 1)

    const g2x2 = screen.getByTestId("grid-2x2").element()
    const countCollapsed = (axis: "vertical" | "horizontal") =>
      Array.from(
        g2x2.querySelectorAll(
          `[data-slot="grid-guide"][data-axis="${axis}"][data-clipped]`,
        ),
      ).filter((el) => {
        const r = el.getBoundingClientRect()
        return axis === "vertical" ? r.height < 0.5 : r.width < 0.5
      }).length

    // solid=false -> 0 clipped
    expect(countCollapsed("vertical")).toBe(0)
    expect(countCollapsed("horizontal")).toBe(0)

    // solid="horizontal" -> only horizontal line 2 clipped in cols 1..2; vertical line 2 unclipped
    await userEvent.click(screen.getByTestId("solid-h"))
    await nextFrames(2)
    expect(countCollapsed("horizontal")).toBe(1)
    expect(countCollapsed("vertical")).toBe(0)

    // solid="vertical" -> only vertical line 2 clipped in rows 1..2; horizontal line 2 unclipped
    await userEvent.click(screen.getByTestId("solid-v"))
    await nextFrames(2)
    expect(countCollapsed("vertical")).toBe(1)
    expect(countCollapsed("horizontal")).toBe(0)

    // solid=true -> both vertical line 2 and horizontal line 2 clipped inside 2x2 while neighboring row 3 / col 3 remain visible
    await userEvent.click(screen.getByTestId("solid-both"))
    await nextFrames(2)
    expect(countCollapsed("vertical")).toBe(1)
    expect(countCollapsed("horizontal")).toBe(1)
    const vNeighbor = Array.from(
      g2x2.querySelectorAll(
        '[data-slot="grid-guide"][data-axis="vertical"][data-line="2"]',
      ),
    ).find((el) => el.getBoundingClientRect().height > 10)
    expect(vNeighbor).toBeDefined()

    // 4 -> 2 -> 1 -> 4 columns transition for B at (3, 1) colSpan=2 solid
    const gSeq = screen.getByTestId("grid-seq").element()
    expect(
      gSeq.querySelectorAll(
        '[data-slot="grid-guide"][data-axis="vertical"][data-line="4"][data-clipped]',
      ).length,
    ).toBeGreaterThanOrEqual(1)

    await userEvent.click(screen.getByTestId("cols-2"))
    await nextFrames(2)
    const bAt2 = screen.getByTestId("seq-b").element().getBoundingClientRect()
    const aAt2 = screen.getByTestId("seq-a").element().getBoundingClientRect()
    // B fills row 2 across full 320px with center vertical guide visible
    expect(bAt2.top).toBeGreaterThanOrEqual(aAt2.bottom - 0.5)
    expect(bAt2.width).toBeCloseTo(320, 1)
    const vCenterAt2 = gSeq
      .querySelector(
        '[data-slot="grid-guide"][data-axis="vertical"][data-line="2"]',
      )!
      .getBoundingClientRect()
    expect(vCenterAt2.height).toBeGreaterThan(40)

    await userEvent.click(screen.getByTestId("cols-1"))
    await nextFrames(2)
    expect(
      gSeq.querySelectorAll('[data-slot="grid-guide"][data-axis="vertical"]'),
    ).toHaveLength(0)

    await userEvent.click(screen.getByTestId("cols-4"))
    await nextFrames(2)
    const clippedV4 = gSeq.querySelector(
      '[data-slot="grid-guide"][data-axis="vertical"][data-line="4"][data-clipped]',
    )!
    expect(clippedV4.getBoundingClientRect().height).toBeCloseTo(0, 1)

    // Tall-to-wide flip and back
    const gFlip = screen.getByTestId("grid-flip").element()
    expect(
      gFlip
        .querySelector(
          '[data-slot="grid-guide"][data-axis="horizontal"][data-clipped]',
        )!
        .getBoundingClientRect().width,
    ).toBeCloseTo(0, 1)

    await userEvent.click(screen.getByTestId("flip-card"))
    await nextFrames(2)
    expect(
      gFlip
        .querySelector(
          '[data-slot="grid-guide"][data-axis="vertical"][data-clipped]',
        )!
        .getBoundingClientRect().height,
    ).toBeCloseTo(0, 1)

    await userEvent.click(screen.getByTestId("flip-card"))
    await nextFrames(2)
    expect(
      gFlip
        .querySelector(
          '[data-slot="grid-guide"][data-axis="horizontal"][data-clipped]',
        )!
        .getBoundingClientRect().width,
    ).toBeCloseTo(0, 1)

    // V1 clipping example: only B clips line 3 in row 1; line 2 stays unclipped across C in row 2
    const gV1 = screen.getByTestId("grid-v1").element()
    const v1Line2 = gV1.querySelector(
      '[data-slot="grid-guide"][data-axis="vertical"][data-line="2"]',
    )!
    expect(v1Line2.hasAttribute("data-clipped")).toBe(false)
    expect(v1Line2.getBoundingClientRect().height).toBeCloseTo(80, 1)
    const v1Line3Windows = gV1.querySelectorAll(
      '[data-slot="grid-guide"][data-axis="vertical"][data-line="3"]',
    )
    expect(v1Line3Windows[0].getBoundingClientRect().height).toBeCloseTo(0, 1)
    expect(v1Line3Windows[1].getBoundingClientRect().height).toBeCloseTo(40, 1)
  })

  it("handles CSS cut suspend/restore, overlaps, hiding modes, scripts-disabled first paint, and input focus across toggles", async () => {
    // 1. Scripts-disabled iframe verification
    const iframe = document.createElement("iframe")
    iframe.setAttribute("sandbox", "allow-same-origin")
    iframe.style.width = "380px"
    iframe.style.height = "380px"
    iframe.srcdoc = buildScriptsDisabledClippingSrcDoc()
    document.body.appendChild(iframe)
    try {
      await new Promise<void>((resolve) => {
        iframe.addEventListener("load", () => resolve(), { once: true })
      })
      const doc = iframe.contentDocument!
      const win = iframe.contentWindow as unknown as {
        __GRID_CLIP_SCRIPT_RAN?: boolean
      }
      expect(win.__GRID_CLIP_SCRIPT_RAN).toBeUndefined()

      // Whole 300px cut
      const ssrWholeWindows = doc
        .getElementById("ssr-whole-cut")!
        .querySelectorAll('[data-slot="grid-guide"][data-axis="horizontal"]')
      expect(ssrWholeWindows[0].getBoundingClientRect().width).toBeCloseTo(
        100,
        1,
      )
      expect(ssrWholeWindows[1].getBoundingClientRect().width).toBeCloseTo(0, 1)
      expect(ssrWholeWindows[2].getBoundingClientRect().width).toBeCloseTo(
        100,
        1,
      )

      // Segmented 300px cut
      const ssrSegWindows = doc
        .getElementById("ssr-seg-cut")!
        .querySelectorAll('[data-slot="grid-guide"][data-axis="horizontal"]')
      expect(ssrSegWindows[1].getBoundingClientRect().width).toBeCloseTo(0, 1)

      // visibility: hidden retains cut & keeps neighboring guide visible
      const visGrid = doc.getElementById("ssr-visibility-cut")!
      const visCutWindows = visGrid.querySelectorAll(
        '[data-slot="grid-guide"][data-axis="vertical"][data-line="2"]',
      )
      expect(visCutWindows[0].getBoundingClientRect().height).toBeCloseTo(0, 1)
      const visNeighbor = visGrid.querySelector(
        '[data-slot="grid-guide"][data-axis="vertical"][data-line="3"]',
      )!
      expect(visNeighbor.getBoundingClientRect().height).toBeGreaterThan(30)

      // display: none releases cut
      const noneGrid = doc.getElementById("ssr-display-none-cut")!
      const noneCutWindows = noneGrid.querySelectorAll(
        '[data-slot="grid-guide"][data-axis="vertical"][data-line="2"]',
      )
      expect(noneCutWindows[0].getBoundingClientRect().height).toBeGreaterThan(
        30,
      )
    } finally {
      iframe.remove()
    }

    // 2. Live CSS suspend/restore, overlapping cuts, hiding modes, and input identity across solid + pattern toggles
    function InteractiveClipHarness() {
      const [gridSuspend, setGridSuspend] = useState(false)
      const [cell1Suspend, setCell1Suspend] = useState(false)
      const [cell2Suspend, setCell2Suspend] = useState(false)
      const [hideMode, setHideMode] = useState<
        | "visible"
        | "display-none"
        | "visibility-hidden"
        | "opacity-0"
        | "content-hidden"
      >("visible")
      const [solid, setSolid] = useState<GridSolid>(true)
      const [guides, setGuides] = useState<GridGuides>(true)
      const [pattern, setPattern] = useState<GridCellPattern | undefined>(
        "hatched",
      )

      return (
        <div className="p-6 space-y-6">
          <button
            type="button"
            data-testid="toggle-grid-suspend"
            onClick={() => setGridSuspend((v) => !v)}
          >
            GridSuspend
          </button>
          <button
            type="button"
            data-testid="toggle-c1-suspend"
            onClick={() => setCell1Suspend((v) => !v)}
          >
            C1Suspend
          </button>
          <button
            type="button"
            data-testid="toggle-c2-suspend"
            onClick={() => setCell2Suspend((v) => !v)}
          >
            C2Suspend
          </button>
          <button
            type="button"
            data-testid="hide-display-none"
            onClick={() => setHideMode("display-none")}
          >
            DisplayNone
          </button>
          <button
            type="button"
            data-testid="hide-visibility"
            onClick={() => setHideMode("visibility-hidden")}
          >
            VisHidden
          </button>
          <button
            type="button"
            data-testid="hide-opacity"
            onClick={() => setHideMode("opacity-0")}
          >
            Opacity0
          </button>
          <button
            type="button"
            data-testid="hide-content"
            onClick={() => setHideMode("content-hidden")}
          >
            ContentHidden
          </button>
          <button
            type="button"
            data-testid="toggle-solid-pattern"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setSolid((s) => (s === true ? false : true))
              setGuides((g) => (g === true ? "vertical" : true))
              setPattern((p) => (p === "hatched" ? "dotted" : "hatched"))
            }}
          >
            ToggleAll
          </button>

          {/* Overlapping cuts: C1 [1..3) and C2 [2..4) on horizontal line 2 */}
          <div style={{ width: "300px" }}>
            <Grid
              data-testid="overlap-grid"
              columns={3}
              rows={2}
              style={
                gridSuspend
                  ? ({ "--grid-cut": "none" } as CSSProperties)
                  : undefined
              }
            >
              <GridCell
                colStart={1}
                rowStart={1}
                colSpan={2}
                rowSpan={2}
                solid="horizontal"
                style={
                  {
                    height: "80px",
                    ...(cell1Suspend
                      ? { "--grid-cut-horizontal": "none" }
                      : {}),
                  } as CSSProperties
                }
              >
                C1
              </GridCell>
              <GridCell
                colStart={2}
                rowStart={1}
                colSpan={2}
                rowSpan={2}
                solid="horizontal"
                style={
                  {
                    height: "80px",
                    ...(cell2Suspend
                      ? { "--grid-cut-horizontal": "none" }
                      : {}),
                  } as CSSProperties
                }
              >
                C2
              </GridCell>
            </Grid>
          </div>

          {/* Box vs content hiding modes */}
          <div style={{ width: "300px" }}>
            <Grid data-testid="hide-grid" columns={3} rows={2}>
              <GridCell
                colStart={1}
                rowStart={1}
                colSpan={2}
                solid="vertical"
                style={{
                  height: "40px",
                  display: hideMode === "display-none" ? "none" : undefined,
                  visibility:
                    hideMode === "visibility-hidden" ? "hidden" : undefined,
                  opacity: hideMode === "opacity-0" ? 0 : undefined,
                }}
              >
                <span
                  style={{
                    display: hideMode === "content-hidden" ? "none" : undefined,
                  }}
                >
                  Inner content
                </span>
              </GridCell>
              <GridCell style={{ height: "40px" }}>Side</GridCell>
            </Grid>
          </div>

          {/* Toggling solid, guides, and pattern preserves focused input identity, edits, and selection inside keyed fragments */}
          <div style={{ width: "300px" }}>
            <Grid data-testid="focus-grid" columns={3} rows={2} guides={guides}>
              <Fragment key="f1">
                <GridCell
                  key="item"
                  colStart={1}
                  rowStart={1}
                  colSpan={2}
                  solid={solid}
                  pattern={pattern}
                  className="p-2"
                >
                  <input
                    data-testid="clip-input"
                    aria-label="Clipped input"
                    defaultValue="alpha"
                  />
                </GridCell>
              </Fragment>
              <Fragment key="f2">
                <GridCell key="item" className="p-2">
                  Peer
                </GridCell>
              </Fragment>
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<InteractiveClipHarness />)
    await nextFrames(2)

    const overlapGrid = screen.getByTestId("overlap-grid").element()
    const overlapWindows = () =>
      Array.from(
        overlapGrid.querySelectorAll(
          '[data-slot="grid-guide"][data-axis="horizontal"][data-line="2"]',
        ),
      ).map((el) => el.getBoundingClientRect().width)

    // Initially all 3 segments [0,0,0] hidden by C1 + C2
    expect(overlapWindows().every((w) => w < 0.5)).toBe(true)

    // Suspend C1 only -> segment 0 restores (> 90), shared middle segment 1 stays hidden (< 0.5)!
    await userEvent.click(screen.getByTestId("toggle-c1-suspend"))
    await nextFrames(2)
    expect(overlapWindows()[0]).toBeGreaterThan(90)
    expect(overlapWindows()[1]).toBeLessThan(0.5)
    expect(overlapWindows()[2]).toBeLessThan(0.5)

    // Suspend C2 too -> shared middle segment 1 and segment 2 restore!
    await userEvent.click(screen.getByTestId("toggle-c2-suspend"))
    await nextFrames(2)
    expect(overlapWindows().every((w) => w > 90)).toBe(true)

    // Restore C1 & C2, then suspend at Grid level and restore
    await userEvent.click(screen.getByTestId("toggle-c1-suspend"))
    await userEvent.click(screen.getByTestId("toggle-c2-suspend"))
    await nextFrames(2)
    expect(overlapWindows().every((w) => w < 0.5)).toBe(true)

    await userEvent.click(screen.getByTestId("toggle-grid-suspend"))
    await nextFrames(2)
    expect(overlapWindows().every((w) => w > 90)).toBe(true)

    // Hiding modes on hide-grid
    const hideGrid = screen.getByTestId("hide-grid").element()
    const cutWindowHeight = () =>
      hideGrid
        .querySelector(
          '[data-slot="grid-guide"][data-axis="vertical"][data-line="2"][data-clipped]',
        )!
        .getBoundingClientRect().height
    const neighborHeight = () =>
      hideGrid
        .querySelector(
          '[data-slot="grid-guide"][data-axis="vertical"][data-line="3"]',
        )!
        .getBoundingClientRect().height

    expect(cutWindowHeight()).toBeLessThan(0.5)
    await userEvent.click(screen.getByTestId("hide-visibility"))
    await nextFrames(2)
    expect(cutWindowHeight()).toBeLessThan(0.5)
    expect(neighborHeight()).toBeGreaterThan(30)

    await userEvent.click(screen.getByTestId("hide-opacity"))
    await nextFrames(2)
    expect(cutWindowHeight()).toBeLessThan(0.5)

    await userEvent.click(screen.getByTestId("hide-content"))
    await nextFrames(2)
    expect(cutWindowHeight()).toBeLessThan(0.5)

    await userEvent.click(screen.getByTestId("hide-display-none"))
    await nextFrames(2)
    expect(cutWindowHeight()).toBeGreaterThan(30)

    // Focused input identity, edited value, selection, and pattern survive solid/guides/pattern toggles
    const input = screen.getByTestId("clip-input").element() as HTMLInputElement
    input.focus()
    input.value = "preserved-edit"
    input.setSelectionRange(3, 9)

    await userEvent.click(screen.getByTestId("toggle-solid-pattern"))
    await nextFrames(2)
    await userEvent.click(screen.getByTestId("toggle-solid-pattern"))
    await nextFrames(2)

    const afterInput = screen
      .getByTestId("clip-input")
      .element() as HTMLInputElement
    expect(afterInput).toBe(input)
    expect(afterInput.value).toBe("preserved-edit")
    expect(afterInput.selectionStart).toBe(3)
    expect(afterInput.selectionEnd).toBe(9)
    expect(document.activeElement).toBe(input)
  })

  it("benchmarks 0, 2, 10, 50, and 100 positioned cuts on 20x10 and counts zero client geometry reads, observers, and subscriptions with +1 negative controls", async () => {
    const counter = createLayoutRuntimeCounter()
    try {
      function ScaleHarness() {
        const [cutCount, setCutCount] = useState(0)
        const [width, setWidth] = useState(600)

        const cells = Array.from({ length: 100 }, (_, i) => {
          const row = Math.floor(i / 10) + 1
          const col = (i % 10) * 2 + 1
          if (i < cutCount) {
            return (
              <GridCell
                key={i}
                colStart={col}
                rowStart={row}
                colSpan={2}
                solid="vertical"
                style={{ height: "24px" }}
              >
                {i}
              </GridCell>
            )
          }
          return (
            <GridCell key={i} colSpan={2} style={{ height: "24px" }}>
              {i}
            </GridCell>
          )
        })

        return (
          <div style={{ width: `${width}px` }}>
            {[0, 2, 10, 50, 100].map((n) => (
              <button
                key={n}
                type="button"
                data-testid={`cuts-${n}`}
                onClick={() => setCutCount(n)}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              data-testid="resize-scale"
              onClick={() => setWidth((w) => (w === 600 ? 480 : 600))}
            >
              Resize
            </button>
            <Grid data-testid="grid-20x10" columns={20} rows={10}>
              {cells}
            </Grid>
          </div>
        )
      }

      const screen = await render(<ScaleHarness />)
      await nextFrames(2)

      const diagnostics: Array<{
        cuts: number
        clippedWindows: number
        frameMs: number
      }> = []

      for (const n of [0, 2, 10, 50, 100] as const) {
        await userEvent.click(screen.getByTestId(`cuts-${n}`))
        await nextFrames(2)
        const start = performance.now()
        await userEvent.click(screen.getByTestId("resize-scale"))
        await nextFrames(2)
        const frameMs = performance.now() - start

        const gridEl = counter.whilePaused(() =>
          screen.getByTestId("grid-20x10").element(),
        )
        const clippedWindows = counter.whilePaused(
          () =>
            gridEl.querySelectorAll('[data-slot="grid-guide"][data-clipped]')
              .length,
        )
        const anchors = counter.whilePaused(
          () =>
            gridEl.querySelectorAll('[data-slot="grid-cell"][data-solid]')
              .length,
        )
        expect(anchors).toBe(n)
        diagnostics.push({ cuts: n, clippedWindows, frameMs })
      }

      expect(diagnostics[0].clippedWindows).toBe(0)
      expect(diagnostics[4].clippedWindows).toBe(100)

      // Zero client geometry reads, observers, or subscriptions across all 5 cut densities and resizes
      expect(counter.snapshot()).toEqual({
        geometryReads: gridRenderLimits.GR15,
        observers: gridRenderLimits.GR15,
        subscriptions: gridRenderLimits.GR15,
      })

      // +1 Negative controls prove each counter detects an extra operation
      screen.getByTestId("grid-20x10").element().getBoundingClientRect()
      const ro = new ResizeObserver(() => {})
      ro.observe(screen.getByTestId("grid-20x10").element())
      ro.disconnect()
      window.matchMedia("(min-width: 768px)")
      const afterNeg = counter.snapshot()
      expect(afterNeg.geometryReads).toBeGreaterThanOrEqual(
        gridRenderLimits.GR15 + 1,
      )
      expect(afterNeg.observers).toBeGreaterThanOrEqual(
        gridRenderLimits.GR15 + 1,
      )
      expect(afterNeg.subscriptions).toBeGreaterThanOrEqual(
        gridRenderLimits.GR15 + 1,
      )
    } finally {
      counter.restore()
    }
  })

  it("suspends responsive solid cuts on auto/clamped/out-of-range tiers and relocates anchors across container breakpoints", async () => {
    function ResponsiveClippingHarness() {
      const [width, setWidth] = useState(360)
      return (
        <div className="p-4">
          <button
            type="button"
            data-testid="rc-narrow"
            onClick={() => setWidth(360)}
          >
            Narrow
          </button>
          <button
            type="button"
            data-testid="rc-wide"
            onClick={() => setWidth(520)}
          >
            Wide
          </button>

          {/* 1. ADR-0032 auto-start deferral + out-of-range suspension */}
          <div style={{ width: `${width}px` }}>
            <Grid data-testid="rc-defer" columns={{ base: 1, md: 3 }} rows={2}>
              <GridCell style={{ height: "48px" }}>A</GridCell>
              <GridCell
                data-testid="rc-defer-cell"
                colStart={{ base: "auto", md: 2 }}
                rowStart={{ base: "auto", md: 1 }}
                colSpan={{ base: 1, md: 2 }}
                solid
                style={{ height: "48px" }}
              >
                B
              </GridCell>
            </Grid>
          </div>

          {/* 2. Tall-to-wide flip: horizontal cut at base (2x3), vertical cut at md (3x2) */}
          <div style={{ width: `${width}px`, marginTop: "16px" }}>
            <Grid
              data-testid="rc-flip"
              columns={{ base: 2, md: 3 }}
              rows={{ base: 3, md: 2 }}
            >
              <GridCell
                data-testid="rc-flip-cell"
                colStart={{ base: 1, md: 2 }}
                rowStart={1}
                colSpan={{ base: 1, md: 2 }}
                rowSpan={{ base: 2, md: 1 }}
                solid
                style={{ minHeight: "48px" }}
              >
                Flip
              </GridCell>
              <GridCell style={{ height: "48px" }}>S1</GridCell>
              <GridCell style={{ height: "48px" }}>S2</GridCell>
              <GridCell style={{ height: "48px" }}>S3</GridCell>
            </Grid>
          </div>

          {/* 3. Relocating vertical anchor: (1..3) at base, (3..5) at md */}
          <div style={{ width: `${width}px`, marginTop: "16px" }}>
            <Grid
              data-testid="rc-relocate"
              columns={{ base: 2, md: 4 }}
              rows={2}
            >
              <GridCell
                data-testid="rc-relocate-cell"
                colStart={{ base: 1, md: 3 }}
                rowStart={1}
                colSpan={2}
                solid
                style={{ height: "48px" }}
              >
                Move
              </GridCell>
              <GridCell style={{ height: "48px" }}>R1</GridCell>
              <GridCell style={{ height: "48px" }}>R2</GridCell>
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<ResponsiveClippingHarness />)
    await nextFrames(3)

    const deferCell = screen.getByTestId("rc-defer-cell").element()
    const flipGrid = screen.getByTestId("rc-flip").element()
    const flipCell = screen.getByTestId("rc-flip-cell").element()
    const relocGrid = screen.getByTestId("rc-relocate").element()
    const relocCell = screen.getByTestId("rc-relocate-cell").element()

    const guideHeight = (
      grid: Element,
      axis: "vertical" | "horizontal",
      line: number,
      segStart: string,
    ) => {
      const el = grid.querySelector(
        `[data-slot="grid-guide"][data-axis="${axis}"][data-line="${line}"][data-seg-start="${segStart}"]`,
      )
      return el
        ? axis === "vertical"
          ? el.getBoundingClientRect().height
          : el.getBoundingClientRect().width
        : -1
    }

    // At 360px (< md 448px):
    // 1. Defer cell vertical cut is suspended (::before content === "none")
    expect(getComputedStyle(deferCell, "::before").content).toBe("none")
    // 2. Flip cell cuts horizontal line 2 (width === 0) and suspends vertical cut (line 3 edge visible or vertical ::before none)
    expect(getComputedStyle(flipCell, "::before").content).toBe("none")
    expect(getComputedStyle(flipCell, "::after").content).not.toBe("none")
    expect(guideHeight(flipGrid, "horizontal", 2, "edge")).toBeLessThanOrEqual(
      0.5,
    )
    // 3. Relocate cell cuts vertical line 2 at base (height === 0)
    expect(
      getComputedStyle(relocCell).getPropertyValue("--_cut-v").trim(),
    ).toBe("--_cv-1-3-1-2")
    expect(guideHeight(relocGrid, "vertical", 2, "edge")).toBeLessThanOrEqual(
      0.5,
    )

    // Widen to 520px (>= md 448px):
    await userEvent.click(screen.getByTestId("rc-wide"))
    await nextFrames(3)

    // 1. Defer cell vertical cut activates
    expect(getComputedStyle(deferCell, "::before").content).not.toBe("none")
    expect(
      getComputedStyle(deferCell).getPropertyValue("--_cut-v").trim(),
    ).toBe("--_cv-2-4-1-2")
    // 2. Flip cell activates vertical cut at line 3 and suspends horizontal cut at line 2 (horizontal line 2 restores!)
    expect(getComputedStyle(flipCell, "::before").content).not.toBe("none")
    expect(getComputedStyle(flipCell, "::after").content).toBe("none")
    expect(guideHeight(flipGrid, "horizontal", 2, "edge")).toBeGreaterThan(20)
    expect(guideHeight(flipGrid, "vertical", 3, "edge")).toBeLessThanOrEqual(
      0.5,
    )
    // 3. Relocate cell moves cut from line 2 to line 4: line 2 restores (> 20px), line 4 clips (<= 0.5px)
    expect(
      getComputedStyle(relocCell).getPropertyValue("--_cut-v").trim(),
    ).toBe("--_cv-3-5-1-2")
    expect(guideHeight(relocGrid, "vertical", 2, "edge")).toBeGreaterThan(20)
    expect(guideHeight(relocGrid, "vertical", 4, "edge")).toBeLessThanOrEqual(
      0.5,
    )

    // Return to 360px: original base clipping restores cleanly
    await userEvent.click(screen.getByTestId("rc-narrow"))
    await nextFrames(3)
    expect(getComputedStyle(deferCell, "::before").content).toBe("none")
    expect(getComputedStyle(flipCell, "::before").content).toBe("none")
    expect(getComputedStyle(flipCell, "::after").content).not.toBe("none")
    expect(guideHeight(flipGrid, "horizontal", 2, "edge")).toBeLessThanOrEqual(
      0.5,
    )
    expect(guideHeight(relocGrid, "vertical", 2, "edge")).toBeLessThanOrEqual(
      0.5,
    )
  })
})
