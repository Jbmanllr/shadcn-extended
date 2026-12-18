import { Fragment, useState } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  CORNER_MARKS_FINISHES,
  CornerMarks,
} from "@/components/ui/shadcn-extended/corner-marks"
import {
  Grid,
  GridCell,
  GridMark,
  type GridCellPattern,
  type GridCornerMarks,
  type GridFrame,
  type GridGuides,
} from "@/components/ui/shadcn-extended/grid"

import cornerMarksManifest from "../../../registry/shadcn/ui/layout/corner-marks.manifest.json"
import gridManifest from "../../../registry/shadcn/ui/layout/grid/grid.manifest.json"
import patternsManifest from "../../../registry/shadcn/styles/patterns.manifest.json"
import {
  buildScriptsDisabledSrcDoc,
  withScriptsDisabledIframe,
} from "../../setup/layout/scripts-disabled"
import {
  cornerMarkLimits,
  gridRenderLimits,
  pageEdgeLimits,
} from "../../../scripts/quality/limits"
import { runAxe } from "../../setup/axe"
import {
  expectFocusRingUnclipped,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"
import { createLayoutRuntimeCounter } from "../../setup/layout-runtime-counter"

afterEach(async () => {
  document.documentElement.classList.remove("dark")
  document.documentElement.dir = ""
  await resetEmulation()
})

function parseRgb(color: string): readonly [number, number, number, number] {
  const rgbMatch = color.match(
    /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/i,
  )
  if (rgbMatch) {
    return [
      Number(rgbMatch[1]),
      Number(rgbMatch[2]),
      Number(rgbMatch[3]),
      rgbMatch[4] === undefined ? 1 : Number(rgbMatch[4]),
    ]
  }
  const srgbMatch = color.match(
    /color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/i,
  )
  if (srgbMatch) {
    return [
      Number(srgbMatch[1]) * 255,
      Number(srgbMatch[2]) * 255,
      Number(srgbMatch[3]) * 255,
      srgbMatch[4] === undefined ? 1 : Number(srgbMatch[4]),
    ]
  }
  const canvas = document.createElement("canvas")
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext("2d")
  if (ctx) {
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  throw new Error(`Could not parse RGB color: ${color}`)
}

function relativeLuminance(r: number, g: number, b: number): number {
  const channel = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrastRatioOverBackground(
  fg: readonly [number, number, number, number],
  bg: readonly [number, number, number, number],
): number {
  const alpha = fg[3]
  const r = fg[0] * alpha + bg[0] * (1 - alpha)
  const g = fg[1] * alpha + bg[1] * (1 - alpha)
  const b = fg[2] * alpha + bg[2] * (1 - alpha)
  const l1 = relativeLuminance(r, g, b)
  const l2 = relativeLuminance(bg[0], bg[1], bg[2])
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

function assertHtmlValidity(container: Element): void {
  // Separate structural HTML validity assertions beyond axe-core:
  // 1. No ul/ol contains decorative span/div direct children.
  for (const list of container.querySelectorAll("ul, ol")) {
    for (const child of Array.from(list.children)) {
      expect(["LI", "SCRIPT", "TEMPLATE"]).toContain(child.tagName)
    }
  }
  // 2. No nested interactive anchors or buttons.
  for (const interactive of container.querySelectorAll("a[href], button")) {
    expect(interactive.querySelector("a[href], button")).toBeNull()
  }
  // 3. Every Grid decoration is aria-hidden="true", non-focusable, and pointer-transparent.
  for (const deco of container.querySelectorAll(
    '[data-slot="grid-guide"], [data-grid-gutter], [data-slot="corner-marks"]',
  )) {
    expect(deco.getAttribute("aria-hidden")).toBe("true")
    expect(deco.getAttribute("tabindex")).toBeNull()
    const cs = getComputedStyle(deco)
    if (cs.display !== "contents") {
      expect(cs.pointerEvents).toBe("none")
    }
  }
}

function buildGridScriptsDisabledSrcDoc(): string {
  function EmptySibling() {
    return null
  }
  function Group({ count = 6 }: { count?: number }) {
    return Array.from({ length: count }, (_, i) => (
      <GridCell key={i} style={{ minHeight: 30 }} />
    ))
  }
  function WideCards() {
    return (
      <>
        <GridCell colSpan={2} />
        <GridCell colSpan={2} />
      </>
    )
  }
  function Cards({ plain }: { plain: boolean }) {
    return Array.from({ length: 11 }, (_, i) =>
      plain ? (
        <article role="listitem" key={i} />
      ) : (
        <GridCell role="listitem" key={i} />
      ),
    )
  }
  const markup = renderToStaticMarkup(
    <div style={{ width: "331px" }}>
      <div id="opaque" style={{ display: "flex" }}>
        {(["ltr", "rtl"] as const).map((dir) => (
          <Grid
            key={dir}
            dir={dir}
            columns={2}
            rows={dir === "rtl" ? 1 : undefined}
            guides="horizontal"
            frame={false}
            style={{
              width: 160,
              gridAutoRows: dir === "rtl" ? "60px 30px" : "30px 60px",
              gap: 14,
            }}
          >
            <Group />
            <EmptySibling />
          </Grid>
        ))}
      </div>
      <div id="cards" style={{ display: "flex" }}>
        {(["ltr", "rtl"] as const).map((dir) => (
          <Grid
            key={dir}
            role="list"
            dir={dir}
            columns={2}
            rows={dir === "rtl" ? 1 : undefined}
            guides={dir === "rtl" ? true : "horizontal"}
            segmentedGuides={dir === "rtl"}
            frame={false}
            style={{
              width: 160,
              gridAutoRows: dir === "rtl" ? "25px" : "20px 30px",
              rowGap: 10,
              columnGap: 12,
            }}
          >
            <Cards plain={dir === "ltr"} />
            <EmptySibling />
          </Grid>
        ))}
      </div>
      <Grid
        id="banner"
        columns={2}
        segmentedGuides
        frame={false}
        style={{ gridAutoRows: "40px" }}
      >
        <GridCell colStart={1} rowStart={1} colSpan={2} solid />
        <Group count={3} />
      </Grid>
      <div id="uneven" style={{ display: "flex", alignItems: "start" }}>
        {["irregular", "tail", "hinted", "spanning"].map((id) => (
          <Grid
            key={id}
            id={id}
            columns={2}
            guideRows={id === "irregular" || id === "tail" ? undefined : 6}
            guides={id === "irregular" || id === "tail" ? "horizontal" : true}
            segmentedGuides={id !== "irregular" && id !== "tail"}
            frame={false}
            style={{
              width: id === "tail" ? 50 : 110,
              flexShrink: 0,
              gridAutoRows: "30px 40px 60px",
              rowGap: 10,
              paddingBlockEnd: id === "spanning" ? "10%" : undefined,
            }}
          >
            {id === "spanning" ? (
              <WideCards />
            ) : id === "tail" ? (
              <>
                <Group count={10} />
                <GridCell />
                <GridCell />
              </>
            ) : (
              <Group count={12} />
            )}
          </Grid>
        ))}
        {/* The last stroke separates two rows of direct cells. */}
        {[false, true].map((segmented) => (
          <Grid
            key={String(segmented)}
            id={segmented ? "hinted-tail" : "continuous-tail"}
            columns={2}
            guideRows={segmented ? 6 : undefined}
            guides="horizontal"
            segmentedGuides={segmented}
            frame={false}
            style={{
              width: 60,
              flexShrink: 0,
              gridAutoRows: "30px 40px 60px",
              rowGap: 10,
            }}
          >
            <Group count={8} />
            <GridCell />
            <GridCell />
            <GridCell />
            <GridCell />
          </Grid>
        ))}
      </div>
      <div style={{ display: "flex" }}>
        {["mixed-span", "with-mark", "pinned", "no-guides"].map((id) => (
          <Grid
            key={id}
            id={id}
            columns={2}
            guides={id === "no-guides" ? false : "horizontal"}
            style={{
              width: 50,
              height: 200,
              gridAutoRows: id === "pinned" ? "30px" : "40px",
            }}
          >
            {id === "pinned" ? (
              <>
                <GridCell colStart={1} rowStart={1} />
                <GridCell />
                <GridCell colSpan={2} />
              </>
            ) : id === "no-guides" ? (
              <GridCell rowSpan={3} />
            ) : (
              <>
                <GridCell rowSpan={2} />
                <GridCell />
                <GridCell />
              </>
            )}
            <GridMark x={1} y="end" />
            {id === "with-mark" && <GridMark x={2} y={3} />}
          </Grid>
        ))}
        <div id="shortened" style={{ display: "flex" }}>
          {["group", "span-group", "hidden"].map((id) => (
            <Grid
              key={id}
              id={id}
              columns={2}
              style={{ width: 50, height: 100, gridAutoRows: "20px" }}
            >
              {id === "span-group" ? (
                <GridCell rowSpan={2} />
              ) : (
                <>
                  <GridCell />
                  <GridCell />
                </>
              )}
              <GridCell />
              <GridCell />
              {id === "hidden" ? (
                <GridCell style={{ display: "none" }} />
              ) : (
                <Group count={0} />
              )}
            </Grid>
          ))}
        </div>
      </div>
      <Grid
        id="ssr-grid"
        columns={3}
        rows={2}
        cornerMarks="crosshair"
        style={{ columnGap: "15.5px", rowGap: "9.5px" }}
      >
        {[
          <GridCell key="c1" style={{ height: "40px" }}>
            One
          </GridCell>,
          <Fragment key="grp">
            <Fragment>
              <GridCell key="c2" pattern="hatched" style={{ height: "40px" }}>
                Two
              </GridCell>
              <GridCell key="c3" style={{ height: "40px" }}>
                Three
              </GridCell>
            </Fragment>
            {null}
          </Fragment>,
        ]}
        <GridCell style={{ height: "40px" }}>Four</GridCell>
        <GridCell colSpan={2} pattern="dotted" style={{ height: "40px" }}>
          Five+Six
        </GridCell>
        <EmptySibling />
      </Grid>
      <Grid
        id="mixed"
        columns={5}
        style={{ width: 500, gridAutoRows: "100px" }}
      >
        <GridCell rowSpan={3} />
        <GridCell colSpan={2} />
        <GridCell colSpan={3} />
        <GridCell colStart={4} rowStart={2} colSpan={2} />
      </Grid>
    </div>,
  )
  return buildScriptsDisabledSrcDoc({
    manifests: [patternsManifest, cornerMarksManifest, gridManifest],
    scriptSentinel: "__GRID_SCRIPT_RAN",
    baseCss: `
  :root {
    --background: rgb(255, 255, 255);
    --foreground: rgb(20, 20, 20);
    --border: rgb(225, 225, 225);
  }
  * { box-sizing: border-box; }
  body { margin: 20px; background: var(--background); color: var(--foreground); font: 12px/1.2 sans-serif; }
  #opaque, #cards, #uneven, #banner { --guide-width: 2px; --guide-color: red; --guide-horizontal-inset-start: 10%; }
  #cards, #uneven { --guide-vertical-color: blue; --guide-vertical-inset: 5px; }
  #mixed-span, #with-mark, #pinned, #shortened { --guide-width: 2px; --guide-color: red; }
  #cards [role=listitem] { position: relative; min-height: 25px; }
  #cards [role=listitem]::after { content: "x"; color: transparent; }`,
    markup,
  })
}

describe("Grid browser runtime", () => {
  it("preserves a direct cell badge beside an opaque group with or without a row hint", async () => {
    function Cards({ count }: { count: number }) {
      return Array.from({ length: count }, (_, i) => <GridCell key={i} />)
    }
    const sample = (count: number, guideRows?: number) => (
      <>
        <style>
          {
            '[data-testid="badge"]::after { content: "New"; display: inline-block; }'
          }
        </style>
        <Grid
          columns={2}
          guideRows={guideRows}
          style={{ gridAutoRows: "30px" }}
        >
          <GridCell data-testid="first" />
          <GridCell as="button" data-testid="badge">
            Inbox
          </GridCell>
          <Cards count={count} />
        </Grid>
      </>
    )
    const view = await render(sample(0))
    const badge = view.getByTestId("badge").element() as HTMLElement
    badge.focus()
    for (const [count, rows] of [[0], [4], [4, 6], [0]] as const) {
      await view.rerender(sample(count, rows))
      const after = getComputedStyle(badge, "::after")
      expect(document.activeElement).toBe(badge)
      expect(after.content).toBe('"New"')
      expect.soft(parseFloat(after.width)).toBeGreaterThan(0)
      expect.soft(parseFloat(after.height)).toBeGreaterThan(0)
      expect
        .soft(
          getComputedStyle(view.getByTestId("first").element(), "::after")
            .content,
        )
        .toBe("none")
    }
  })

  it("starts transparent and unpadded, flows 6 cards into 3x2, extends rows={2} to 4 and restores, and clamps/releases placement in LTR and RTL with centered fractional unequal gaps", async () => {
    function PlacementHarness() {
      const [showTailSpan, setShowTailSpan] = useState(true)
      const [dir, setDir] = useState<"ltr" | "rtl">("ltr")
      return (
        <div dir={dir} className="p-6">
          <button
            type="button"
            data-testid="toggle-tail"
            onClick={() => setShowTailSpan((v) => !v)}
          >
            Toggle tail
          </button>
          <button
            type="button"
            data-testid="toggle-dir"
            onClick={() => setDir((d) => (d === "ltr" ? "rtl" : "ltr"))}
          >
            Toggle dir
          </button>

          {/* Bare Grid inside an ordinary narrow sidebar */}
          <div style={{ width: "280px" }}>
            <Grid data-testid="bare-grid" columns={3}>
              <GridCell data-testid="bare-cell">Solo</GridCell>
            </Grid>
          </div>

          {/* 3x2 six-card flow with fractional unequal gaps vs undecorated native CSS Grid control */}
          <div style={{ width: "331px", marginTop: "16px" }}>
            <Grid
              data-testid="flow-grid"
              columns={3}
              rows={2}
              style={{ columnGap: "15.5px", rowGap: "9.5px" }}
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <GridCell
                  key={n}
                  data-testid={`flow-cell-${n}`}
                  style={{ height: "40px" }}
                >
                  Card {n}
                </GridCell>
              ))}
            </Grid>

            <div
              data-testid="native-control"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gridTemplateRows: "repeat(2, minmax(0, 1fr))",
                columnGap: "15.5px",
                rowGap: "9.5px",
                marginTop: "8px",
              }}
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  data-testid={`native-cell-${n}`}
                  style={{ height: "40px" }}
                >
                  Card {n}
                </div>
              ))}
            </div>
          </div>

          {/* Extending rows={2} via rowStart=3 rowSpan=2 -> 4 rows (3 h-guides), then restoring */}
          <div style={{ width: "240px", marginTop: "16px" }}>
            <Grid data-testid="extend-grid" columns={2} rows={2}>
              <GridCell style={{ height: "30px" }}>A</GridCell>
              <GridCell style={{ height: "30px" }}>B</GridCell>
              {showTailSpan && (
                <GridCell rowStart={3} rowSpan={2} style={{ height: "60px" }}>
                  Tail
                </GridCell>
              )}
            </Grid>
          </div>

          {/* Clamping, out-of-range release, overlaps, and row-only implicit columns */}
          <div style={{ width: "200px", marginTop: "16px" }}>
            <Grid data-testid="clamp-grid" columns={2}>
              <GridCell
                data-testid="clamp-auto"
                colSpan={3}
                style={{ height: "30px" }}
              >
                Auto clamp
              </GridCell>
              <GridCell
                data-testid="clamp-explicit"
                colStart={2}
                colSpan={3}
                style={{ height: "30px" }}
              >
                Explicit clamp
              </GridCell>
              <GridCell
                data-testid="released-cell"
                colStart={4}
                rowStart={1}
                colSpan={2}
                style={{ height: "30px" }}
              >
                Released
              </GridCell>
            </Grid>

            <Grid
              data-testid="implicit-col-grid"
              columns={1}
              style={{ marginTop: "8px" }}
            >
              <GridCell rowStart={1} style={{ height: "30px" }}>
                One
              </GridCell>
              <GridCell rowStart={1} style={{ height: "30px" }}>
                Two
              </GridCell>
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<PlacementHarness />)
    await nextFrames(2)

    const bareGrid = screen.getByTestId("bare-grid").element()
    const bareStyle = getComputedStyle(bareGrid)
    expect(bareStyle.backgroundColor).toBe("rgba(0, 0, 0, 0)")
    expect(bareStyle.paddingTop).toBe("0px")
    expect(bareStyle.paddingLeft).toBe("0px")
    expect(bareStyle.columnGap).toBe("0px")
    expect(bareStyle.rowGap).toBe("0px")
    expect(bareGrid.getBoundingClientRect().width).toBeCloseTo(280, 0)

    // Compare 6-card 3x2 flow against native CSS Grid control + verify centered fractional unequal gaps
    const flowGrid = screen.getByTestId("flow-grid").element()
    const nativeCtrl = screen.getByTestId("native-control").element()
    expect(flowGrid.getBoundingClientRect().width).toBeCloseTo(
      nativeCtrl.getBoundingClientRect().width,
      1,
    )
    expect(flowGrid.getBoundingClientRect().height).toBeCloseTo(
      nativeCtrl.getBoundingClientRect().height,
      1,
    )
    for (let i = 1; i <= 6; i += 1) {
      const gCell = screen
        .getByTestId(`flow-cell-${i}`)
        .element()
        .getBoundingClientRect()
      const nCell = screen
        .getByTestId(`native-cell-${i}`)
        .element()
        .getBoundingClientRect()
      expect(gCell.width).toBeCloseTo(nCell.width, 1)
      expect(gCell.height).toBeCloseTo(nCell.height, 1)
    }

    const c1 = screen
      .getByTestId("flow-cell-1")
      .element()
      .getBoundingClientRect()
    const c2 = screen
      .getByTestId("flow-cell-2")
      .element()
      .getBoundingClientRect()
    const c4 = screen
      .getByTestId("flow-cell-4")
      .element()
      .getBoundingClientRect()
    const vGuide2 = flowGrid
      .querySelector(
        '[data-slot="grid-guide"][data-axis="vertical"][data-line="2"]',
      )!
      .getBoundingClientRect()
    const hGuide2 = flowGrid
      .querySelector(
        '[data-slot="grid-guide"][data-axis="horizontal"][data-line="2"]',
      )!
      .getBoundingClientRect()
    expect(vGuide2.left + vGuide2.width / 2).toBeCloseTo(
      (c1.right + c2.left) / 2,
      1,
    )
    expect(hGuide2.top + hGuide2.height / 2).toBeCloseTo(
      (c1.bottom + c4.top) / 2,
      1,
    )

    // Switch to RTL and verify mirrored columns & centered guides
    await userEvent.click(screen.getByTestId("toggle-dir"))
    await nextFrames(2)
    const rtlC1 = screen
      .getByTestId("flow-cell-1")
      .element()
      .getBoundingClientRect()
    const rtlC2 = screen
      .getByTestId("flow-cell-2")
      .element()
      .getBoundingClientRect()
    expect(rtlC1.left).toBeGreaterThan(rtlC2.left)
    const rtlVGuide2 = flowGrid
      .querySelector(
        '[data-slot="grid-guide"][data-axis="vertical"][data-line="2"]',
      )!
      .getBoundingClientRect()
    expect(rtlVGuide2.left + rtlVGuide2.width / 2).toBeCloseTo(
      (rtlC2.right + rtlC1.left) / 2,
      1,
    )

    // Row extension -> 3 horizontal guides; remove -> 1 horizontal guide
    const extendGrid = screen.getByTestId("extend-grid").element()
    expect(
      extendGrid.querySelectorAll(
        '[data-slot="grid-guide"][data-axis="horizontal"]',
      ),
    ).toHaveLength(3)
    await userEvent.click(screen.getByTestId("toggle-tail"))
    await nextFrames(1)
    expect(
      extendGrid.querySelectorAll(
        '[data-slot="grid-guide"][data-axis="horizontal"]',
      ),
    ).toHaveLength(1)

    // Column clamping & out-of-range colStart release (no unwanted implicit columns!)
    const clampGrid = screen.getByTestId("clamp-grid").element()
    expect(
      getComputedStyle(clampGrid).gridTemplateColumns.split(" "),
    ).toHaveLength(2)
    expect(
      screen.getByTestId("clamp-auto").element().getBoundingClientRect().width,
    ).toBeCloseTo(200, 0)
    expect(
      screen.getByTestId("clamp-explicit").element().getBoundingClientRect()
        .width,
    ).toBeCloseTo(100, 0)
    expect(
      screen.getByTestId("released-cell").element().getBoundingClientRect()
        .width,
    ).toBeCloseTo(200, 0)

    // Row-only implicit column: 1 declared column gets 0 vertical guides
    const implicitColGrid = screen.getByTestId("implicit-col-grid").element()
    expect(
      implicitColGrid.querySelectorAll(
        '[data-slot="grid-guide"][data-axis="vertical"]',
      ),
    ).toHaveLength(0)
  })

  it("renders independent frame and guides, stroke styles, inherited/local tokens, logical side visibility, nested geometry reset, 3:1 guide contrast, patterns, and CornerMarks", async () => {
    function StylingHarness() {
      const [pattern, setPattern] = useState<GridCellPattern | undefined>(
        undefined,
      )
      const [finish, setFinish] = useState<GridCornerMarks>("crosshair")
      const [frame, setFrame] = useState<GridFrame>(true)
      const [guides, setGuides] = useState<GridGuides>(true)

      return (
        <div
          className="p-8"
          style={
            {
              "--guide-color": "rgb(14, 116, 144)",
            } as React.CSSProperties
          }
        >
          <button
            type="button"
            data-testid="cycle-pattern"
            onClick={() =>
              setPattern((p) =>
                p === undefined
                  ? "hatched"
                  : p === "hatched"
                    ? "dotted"
                    : undefined,
              )
            }
          >
            Pattern
          </button>
          <button
            type="button"
            data-testid="set-frame-h"
            onClick={() => setFrame("horizontal")}
          >
            Frame H
          </button>
          <button
            type="button"
            data-testid="set-guides-v"
            onClick={() => setGuides("vertical")}
          >
            Guides V
          </button>
          <button
            type="button"
            data-testid="set-finish-crop"
            onClick={() => setFinish("crop")}
          >
            Crop
          </button>

          {/* Default-token Grid outside the custom --guide-color scope via initial */}
          <Grid
            data-testid="default-token-grid"
            columns={2}
            rows={2}
            style={
              {
                width: "200px",
                "--guide-color": "initial",
              } as React.CSSProperties
            }
          >
            <GridCell style={{ height: "40px" }}>1</GridCell>
            <GridCell style={{ height: "40px" }}>2</GridCell>
            <GridCell style={{ height: "40px" }}>3</GridCell>
            <GridCell style={{ height: "40px" }}>4</GridCell>
          </Grid>

          {/* Styled Grid with dash-dot, logical side hiding, nested Grid, patterns, and CornerMarks */}
          <Grid
            data-testid="styled-grid"
            columns={2}
            rows={2}
            frame={frame}
            guides={guides}
            cornerMarks={finish}
            className="mt-6 [--frame-block-start-visibility:hidden] [--frame-inline-start-visibility:visible] [--guide-horizontal-style:dash-dot] [--guide-vertical-style:dashed] [--corner-start-end:transparent]"
            style={{ width: "260px" }}
          >
            <GridCell
              data-testid="pattern-cell"
              pattern={pattern}
              className="bg-card"
              style={{ height: "48px" }}
            >
              Cell A
            </GridCell>
            <GridCell className="bg-card p-2">
              <Grid data-testid="nested-grid" columns={3}>
                <GridCell style={{ height: "20px" }}>N1</GridCell>
                <GridCell style={{ height: "20px" }}>N2</GridCell>
                <GridCell style={{ height: "20px" }}>N3</GridCell>
              </Grid>
            </GridCell>
            <GridCell style={{ height: "48px" }}>Cell C</GridCell>
            <GridCell style={{ height: "48px" }}>Cell D</GridCell>
          </Grid>

          {/* All 5 CornerMarks finishes over opaque cells with frame=false */}
          <div className="mt-6 flex gap-6">
            {CORNER_MARKS_FINISHES.map((f) => (
              <Grid
                key={f}
                data-testid={`corner-grid-${f}`}
                columns={2}
                frame={false}
                guides={false}
                cornerMarks={f}
                style={{ width: "80px" }}
              >
                <GridCell className="bg-card" style={{ height: "32px" }}>
                  {f}
                </GridCell>
                <GridCell className="bg-card" style={{ height: "32px" }}>
                  2
                </GridCell>
              </Grid>
            ))}
          </div>
        </div>
      )
    }

    const screen = await render(<StylingHarness />)
    await nextFrames(2)

    // Verify 3:1 default guide contrast on light theme
    const defaultGrid = screen.getByTestId("default-token-grid").element()
    const defaultVGuide = defaultGrid.querySelector(
      '[data-slot="grid-guide"][data-axis="vertical"]',
    )!
    const lightGuideColor = parseRgb(
      getComputedStyle(defaultVGuide, "::before").borderLeftColor,
    )
    const lightBg = parseRgb(getComputedStyle(document.body).backgroundColor)
    expect(
      contrastRatioOverBackground(lightGuideColor, lightBg),
    ).toBeGreaterThanOrEqual(3)

    // Verify 3:1 default guide contrast on dark theme
    document.documentElement.classList.add("dark")
    await nextFrames(2)
    const darkGuideColor = parseRgb(
      getComputedStyle(defaultVGuide, "::before").borderLeftColor,
    )
    const darkBg = parseRgb(getComputedStyle(document.body).backgroundColor)
    expect(
      contrastRatioOverBackground(darkGuideColor, darkBg),
    ).toBeGreaterThanOrEqual(3)
    document.documentElement.classList.remove("dark")
    await nextFrames(1)

    // Verify logical frame side visibility, dash-dot horizontal guide, dashed vertical guide, and nested geometry reset
    const styledGrid = screen.getByTestId("styled-grid").element()
    const styledFrameBefore = getComputedStyle(styledGrid, "::before")
    expect(styledFrameBefore.borderTopStyle).toBe("none")
    expect(styledFrameBefore.borderBottomStyle).toBe("solid")

    const hGuide = styledGrid.querySelector(
      '[data-slot="grid-guide"][data-axis="horizontal"]',
    )!
    expect(getComputedStyle(hGuide, "::before").backgroundImage).toContain(
      "repeating-linear-gradient",
    )
    const vGuide = styledGrid.querySelector(
      '[data-slot="grid-guide"][data-axis="vertical"]',
    )!
    expect(getComputedStyle(vGuide, "::before").borderLeftStyle).toBe("dashed")

    // Nested Grid inherits --guide-color while resetting --_grid-cols (3 cols) & --_grid-rows (auto -> 1 row)
    const nestedGrid = screen.getByTestId("nested-grid").element()
    expect(
      getComputedStyle(nestedGrid).gridTemplateColumns.split(" "),
    ).toHaveLength(3)
    expect(
      getComputedStyle(nestedGrid).gridTemplateRows.split(" "),
    ).toHaveLength(1)
    const nestedVGuide = nestedGrid.querySelector(
      '[data-slot="grid-guide"][data-axis="vertical"]',
    )!
    expect(getComputedStyle(nestedVGuide, "::before").borderLeftColor).toBe(
      "rgb(14, 116, 144)",
    )

    // Toggle cell pattern plain -> hatched -> dotted -> plain without adding DOM nodes or shifting bounds
    const patternCell = screen.getByTestId("pattern-cell").element()
    const initialRect = patternCell.getBoundingClientRect()
    const initialNodes = styledGrid.querySelectorAll("*").length
    expect(getComputedStyle(patternCell).backgroundImage).toBe("none")

    await userEvent.click(screen.getByTestId("cycle-pattern"))
    await nextFrames(1)
    expect(getComputedStyle(patternCell).backgroundImage).toContain(
      "repeating-linear-gradient",
    )
    expect(patternCell.getBoundingClientRect().height).toBeCloseTo(
      initialRect.height,
      1,
    )
    expect(styledGrid.querySelectorAll("*").length).toBe(initialNodes)

    await userEvent.click(screen.getByTestId("cycle-pattern"))
    await nextFrames(1)
    expect(getComputedStyle(patternCell).backgroundImage).toContain(
      "radial-gradient",
    )
    expect(styledGrid.querySelectorAll("*").length).toBe(initialNodes)

    // Switch frame="horizontal" -> excluded inline-start side cannot be restored by --frame-inline-start-visibility:visible
    await userEvent.click(screen.getByTestId("set-frame-h"))
    await userEvent.click(screen.getByTestId("set-guides-v"))
    await userEvent.click(screen.getByTestId("set-finish-crop"))
    await nextFrames(1)
    expect(getComputedStyle(styledGrid, "::before").borderLeftStyle).toBe(
      "none",
    )
    expect(
      styledGrid.querySelectorAll(
        '[data-slot="grid-guide"][data-axis="horizontal"]',
      ),
    ).toHaveLength(0)

    // All 5 CornerMarks finishes sit at z-index 3 above opaque cells with 1 span each
    for (const f of CORNER_MARKS_FINISHES) {
      const cg = screen.getByTestId(`corner-grid-${f}`).element()
      const spans = cg.querySelectorAll('[data-slot="corner-marks"]')
      expect(spans).toHaveLength(1)
      expect(getComputedStyle(spans[0]).zIndex).toBe("3")
    }
  })

  it("preserves HTML validity, axe accessibility, paired list roles, interactive links/buttons, form defaults, reading order, and focus clearance", async () => {
    function AccessibilityHarness() {
      const [events, setEvents] = useState<string[]>([])
      const [inputVal, setInputVal] = useState("draft")
      return (
        <main className="overflow-hidden p-6 space-y-6">
          <h1>Grid accessibility harness</h1>
          <output data-testid="events">{events.join(",")}</output>

          {/* Form with edited field + default button cell, explicit submit/reset, anchor cell, and multi-control non-interactive cell */}
          <form
            data-testid="grid-form"
            onSubmit={(e) => {
              e.preventDefault()
              setEvents((prev) => [...prev, "submit"])
            }}
            onReset={() => {
              setInputVal("initial")
              setEvents((prev) => [...prev, "reset"])
            }}
          >
            <label htmlFor="form-field">Title</label>
            <input
              id="form-field"
              data-testid="form-field"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
            />
            <Grid columns={3} cornerMarks="crosshair" className="mt-4">
              <GridCell
                as="a"
                href="#grid-link-target"
                data-testid="link-cell"
                className="p-3 focus-visible:outline-2"
                onClick={(e) => {
                  e.preventDefault()
                  setEvents((prev) => [...prev, "link"])
                }}
              >
                Navigate
              </GridCell>
              <GridCell
                as="button"
                data-testid="default-btn-cell"
                data-grid-inset=""
                className="p-3 focus-visible:outline-2"
                onClick={() => setEvents((prev) => [...prev, "default-btn"])}
              >
                Inspect
              </GridCell>
              <GridCell
                as="button"
                type="submit"
                data-testid="submit-btn-cell"
                className="p-3 focus-visible:outline-2"
              >
                Submit
              </GridCell>
              <GridCell
                as="button"
                type="reset"
                data-testid="reset-btn-cell"
                className="p-3 focus-visible:outline-2"
              >
                Reset
              </GridCell>
              <GridCell
                as="button"
                disabled
                data-testid="disabled-btn-cell"
                className="p-3"
                onClick={() => setEvents((prev) => [...prev, "disabled-hit"])}
              >
                Disabled
              </GridCell>
              <GridCell className="p-3 flex gap-2">
                <button
                  type="button"
                  data-testid="inner-btn-1"
                  onClick={() => setEvents((prev) => [...prev, "inner-1"])}
                >
                  First
                </button>
                <button
                  type="button"
                  data-testid="inner-btn-2"
                  onClick={() => setEvents((prev) => [...prev, "inner-2"])}
                >
                  Second
                </button>
              </GridCell>
            </Grid>
          </form>

          {/* Optional paired role=list / role=listitem + :nth-last-child(1 of [role="listitem"]) + native <ol> inside cell */}
          <style>{`[data-testid="list-grid"] > [role="listitem"]:nth-last-child(1 of [role="listitem"]) { font-weight: 700; }`}</style>
          <Grid
            data-testid="list-grid"
            columns={3}
            role="list"
            cornerMarks="dots"
          >
            <GridCell role="listitem" data-testid="list-item-1" className="p-3">
              Item 1
            </GridCell>
            <GridCell role="listitem" data-testid="list-item-2" className="p-3">
              <ol start={3} reversed>
                <li>Step C</li>
                <li>Step B</li>
              </ol>
            </GridCell>
            <GridCell role="listitem" data-testid="list-item-3" className="p-3">
              Item 3
            </GridCell>
          </Grid>
        </main>
      )
    }

    const screen = await render(<AccessibilityHarness />)
    await nextFrames(2)

    assertHtmlValidity(screen.container)
    const axeResults = await runAxe(screen.container)
    expect(axeResults.violations).toEqual([])

    // Link under decoration receives clicks; default button preserves edited input without submitting
    await userEvent.click(screen.getByTestId("link-cell"))
    expect(
      getComputedStyle(screen.getByTestId("default-btn-cell").element())
        .pointerEvents,
    ).toBe("auto")
    await userEvent.click(screen.getByTestId("default-btn-cell"))
    expect(screen.getByTestId("events").element().textContent).toBe(
      "link,default-btn",
    )
    expect(
      (screen.getByTestId("form-field").element() as HTMLInputElement).value,
    ).toBe("draft")

    // Keyboard Enter/Space on button cell + visible focus clearance
    const defaultBtn = screen
      .getByTestId("default-btn-cell")
      .element() as HTMLButtonElement
    defaultBtn.focus()
    expectFocusRingUnclipped(defaultBtn)
    await userEvent.keyboard("{Enter}")
    await userEvent.keyboard(" ")
    expect(screen.getByTestId("events").element().textContent).toBe(
      "link,default-btn,default-btn,default-btn",
    )

    // Explicit submit & reset + inner independent controls
    await userEvent.click(screen.getByTestId("submit-btn-cell"))
    await userEvent.click(screen.getByTestId("reset-btn-cell"))
    await userEvent.click(screen.getByTestId("inner-btn-1"))
    await userEvent.click(screen.getByTestId("inner-btn-2"))
    expect(screen.getByTestId("events").element().textContent).toBe(
      "link,default-btn,default-btn,default-btn,submit,reset,inner-1,inner-2",
    )
    expect(
      (screen.getByTestId("disabled-btn-cell").element() as HTMLButtonElement)
        .disabled,
    ).toBe(true)

    // :nth-last-child(1 of [role="listitem"]) targets final cell despite trailing decorative siblings
    expect(
      getComputedStyle(screen.getByTestId("list-item-1").element()).fontWeight,
    ).not.toBe("700")
    expect(
      getComputedStyle(screen.getByTestId("list-item-3").element()).fontWeight,
    ).toBe("700")
  })

  it("matches scripts-disabled first paint, preserves focused input identity/edits/selection across hydration and updates, and counts zero runtime reads, observers, and subscriptions", async () => {
    // WebKit clips element screenshots at the viewport edge.
    const { innerWidth, innerHeight } = window
    await page.viewport(600, 1100)
    try {
      await withScriptsDisabledIframe(
        {
          srcDoc: buildGridScriptsDisabledSrcDoc(),
          width: 560,
          height: 1060,
        },
        async ({ iframe, doc, win }) => {
          expect(win.__GRID_SCRIPT_RAN).toBeUndefined()
          // Group renders three actual rows per grid. Each gap gets one
          // horizontal stroke, inset on the inline start only.
          const shot = await page
            .elementLocator(iframe)
            .screenshot({ save: false, base64: true })
          const image = new Image()
          image.src = `data:image/png;base64,${typeof shot === "string" ? shot : shot.base64}`
          await image.decode()
          const canvas = document.createElement("canvas")
          canvas.width = iframe.offsetWidth
          canvas.height = iframe.offsetHeight
          const ctx = canvas.getContext("2d")!
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
          const box = doc.getElementById("opaque")!.getBoundingClientRect()
          expect(box.height).toBe(148)
          for (const x of [8, 24, 152, 168, 296, 312]) {
            const pixels = ctx.getImageData(
              iframe.clientLeft + box.x + x,
              iframe.clientTop + box.y,
              1,
              box.height,
            ).data
            const redRows = Array.from(
              { length: box.height },
              (_, y) => y,
            ).filter((y) => pixels[4 * y + 1] < 30)
            expect
              .soft(redRows, `x=${x}`)
              .toEqual(x === 8 || x === 312 ? [] : [36, 37, 110, 111])
          }
          const cards = doc.getElementById("cards")!
          expect(
            cards.querySelectorAll('[role="list"] > [role="listitem"]'),
          ).toHaveLength(22)
          const cardBox = cards.getBoundingClientRect()
          expect(cardBox.height).toBe(200)
          for (const x of [8, 24, 152, 164, 236, 244, 316]) {
            const pixels = ctx.getImageData(
              iframe.clientLeft + cardBox.x + x,
              iframe.clientTop + cardBox.y,
              1,
              cardBox.height,
            ).data
            const redRows = Array.from(
              { length: cardBox.height },
              (_, y) => y,
            ).filter((y) => pixels[4 * y + 1] < 30)
            expect
              .soft(redRows, `cards x=${x}`)
              .toEqual(
                [8, 236, 316].includes(x)
                  ? []
                  : x < 160
                    ? [24, 25, 64, 65, 94, 95, 134, 135, 164, 165]
                    : [29, 30, 64, 65, 99, 100, 134, 135, 169, 170],
              )
          }
          const vertical = ctx.getImageData(
            iframe.clientLeft + cardBox.x + 240,
            iframe.clientTop + cardBox.y,
            1,
            200,
          ).data
          const blue = Array.from(
            { length: 200 },
            (_, y) => vertical[4 * y] < 30,
          )
          expect(
            blue.flatMap((on, y) => (on !== (blue[y - 1] ?? false) ? [y] : [])),
          ).toEqual([5, 25, 35, 60, 70, 95, 105, 130, 140, 165, 175, 195])
          const paintedRows = (id: string, offset = 40) => {
            const grid = doc.getElementById(id)!.getBoundingClientRect()
            const column = ctx.getImageData(
              iframe.clientLeft + grid.x + offset,
              iframe.clientTop + grid.y,
              1,
              grid.height,
            ).data
            return Array.from({ length: grid.height }, (_, y) => y).filter(
              (y) => column[4 * y + 1] < 30,
            )
          }
          expect(paintedRows("irregular")).toEqual([
            34, 35, 84, 85, 154, 155, 194, 195, 244, 245,
          ])
          expect(paintedRows("tail", 20)).toEqual(paintedRows("irregular"))
          for (const id of ["continuous-tail", "hinted-tail"]) {
            for (const x of [15, 45]) {
              expect(paintedRows(id, x)).toEqual(paintedRows("irregular"))
            }
          }
          expect(paintedRows("hinted")).toEqual(paintedRows("irregular"))
          expect(paintedRows("spanning")).toEqual([34, 35])
          const spanning = doc
            .getElementById("spanning")!
            .getBoundingClientRect()
          expect(spanning.height).toBeCloseTo(113.1, 1)
          const center = ctx.getImageData(
            iframe.clientLeft + spanning.x + 55,
            iframe.clientTop + spanning.y,
            1,
            spanning.height,
          ).data
          const segments = Array.from(
            { length: spanning.height },
            (_, y) => center[4 * y] < 30,
          )
          expect(
            segments.flatMap((on, y) =>
              on !== (segments[y - 1] ?? false) ? [y] : [],
            ),
          ).toEqual([5, 30, 40, 108])
          expect(paintedRows("banner")).toEqual([39, 40, 79, 80])
          for (const [id, end] of [
            ["mixed-span", 80],
            ["with-mark", 80],
            ["pinned", 60],
            ["no-guides", 120],
          ] as const) {
            const grid = doc.getElementById(id)!
            const mark = grid
              .querySelector('[data-slot="grid-mark"]')!
              .getBoundingClientRect()
            expect
              .soft(
                mark.y + mark.height / 2 - grid.getBoundingClientRect().y,
                id,
              )
              .toBe(end)
            expect
              .soft(paintedRows(id, 10), id)
              .toEqual(
                id === "no-guides" ? [] : id === "pinned" ? [29, 30] : [39, 40],
              )
          }
          for (const id of ["group", "span-group", "hidden"]) {
            expect.soft(paintedRows(id, 10), id).toEqual([19, 20])
          }
          const ssrGrid = doc.getElementById("ssr-grid")!
          expect(ssrGrid).not.toBeNull()
          const ssrCells = ssrGrid.querySelectorAll('[data-slot="grid-cell"]')
          expect(ssrCells).toHaveLength(5)
          // EmptySibling emitted an extra horizontal line 3 that collapses to 0px without adding a 3rd row
          const hGuides = ssrGrid.querySelectorAll(
            '[data-slot="grid-guide"][data-axis="horizontal"]',
          )
          expect(hGuides[0].getBoundingClientRect().height).toBeCloseTo(1, 0)
          if (hGuides[1]) {
            expect(hGuides[1].getBoundingClientRect().height).toBe(0)
          }
          expect(
            ssrGrid.querySelectorAll('[data-slot="corner-marks"]'),
          ).toHaveLength(1)

          // CSS places the third cell in row four in Chromium and row three
          // in WebKit. Match the actual tracks without forcing either result.
          const mixed = doc.getElementById("mixed")!
          const rect = mixed.getBoundingClientRect()
          expect([300, 400]).toContain(rect.height)
          const lines = [
            ...mixed.querySelectorAll(
              '[data-slot="grid-guide"][data-axis="horizontal"]',
            ),
          ]
            .map((guide) => guide.getBoundingClientRect())
            .filter((guide) => guide.height > 0)
            .map((guide) => guide.top + guide.height / 2 - rect.top)
          expect(lines).toEqual(
            rect.height === 400 ? [100, 200, 300] : [100, 200],
          )
          // The final track edge still has space after it with padding, but
          // must not acquire an extra interior guide.
          mixed.style.padding = "8px"
          const paddedLines = [
            ...mixed.querySelectorAll(
              '[data-slot="grid-guide"][data-axis="horizontal"]',
            ),
          ]
            .map((guide) => guide.getBoundingClientRect())
            .filter((guide) => guide.height > 0)
            .map((guide) => guide.top + guide.height / 2 - rect.top - 8)
          expect(paddedLines).toEqual(lines)
        },
      )
    } finally {
      await page.viewport(innerWidth, innerHeight)
    }

    // 2. Live runtime counter across 3 installed Grids (with & without frame/corners), bounds stability at 0/1/4px, and focused input identity/edits/selection
    const counter = createLayoutRuntimeCounter()
    try {
      function LiveHarness() {
        const [hostWidth, setHostWidth] = useState(448)
        const [frameWidth, setFrameWidth] = useState("1px")
        const [guides, setGuides] = useState<GridGuides>(true)
        const [cornerMarks, setCornerMarks] =
          useState<GridCornerMarks>("crosshair")
        const [pattern, setPattern] = useState<GridCellPattern | undefined>(
          "hatched",
        )
        const [color, setColor] = useState("rgb(15, 23, 42)")

        return (
          <div style={{ width: `${hostWidth}px` }} className="p-4 space-y-4">
            <button
              type="button"
              data-testid="step-width"
              onClick={() => setHostWidth((w) => (w === 448 ? 360 : 448))}
            >
              Resize
            </button>
            <button
              type="button"
              data-testid="step-frame-0"
              onClick={() => setFrameWidth("0px")}
            >
              Frame 0
            </button>
            <button
              type="button"
              data-testid="step-frame-4"
              onClick={() => setFrameWidth("4px")}
            >
              Frame 4
            </button>
            <button
              type="button"
              data-testid="step-visuals"
              onClick={() => {
                setGuides((g) => (g === true ? "vertical" : true))
                setCornerMarks((c) =>
                  c === "crosshair" ? "dots" : "crosshair",
                )
                setPattern((p) => (p === "hatched" ? "dotted" : "hatched"))
                setColor((c) =>
                  c === "rgb(15, 23, 42)"
                    ? "rgb(29, 78, 216)"
                    : "rgb(15, 23, 42)",
                )
              }}
            >
              Visuals
            </button>

            <Grid
              data-testid="live-grid-1"
              columns={2}
              rows={2}
              guides={guides}
              cornerMarks={cornerMarks}
              style={
                {
                  "--frame-width": frameWidth,
                  "--frame-color": color,
                  "--guide-color": color,
                  "--mark-color": color,
                } as React.CSSProperties
              }
            >
              <Fragment key="f1">
                <GridCell key="item" pattern={pattern} className="p-2">
                  <input
                    data-testid="live-input"
                    aria-label="Editable field"
                    defaultValue="initial"
                  />
                </GridCell>
              </Fragment>
              <Fragment key="f2">
                <GridCell key="item" className="p-2">
                  Sibling
                </GridCell>
              </Fragment>
            </Grid>

            <Grid data-testid="live-grid-2" columns={3} frame={false}>
              <GridCell>A</GridCell>
              <GridCell>B</GridCell>
              <GridCell>C</GridCell>
            </Grid>

            <Grid
              data-testid="live-grid-3"
              columns={2}
              cornerMarks="brackets"
              style={{ "--frame-width": frameWidth } as React.CSSProperties}
            >
              <GridCell>X</GridCell>
              <GridCell>Y</GridCell>
            </Grid>
          </div>
        )
      }

      const screen = await render(<LiveHarness />)
      await nextFrames(2)

      // Focus input, edit text, and select substring (paused so test setup doesn't count)
      const inputEl = counter.whilePaused(() => {
        const el = screen
          .getByTestId("live-input")
          .element() as HTMLInputElement
        el.focus()
        el.value = "edited-text"
        el.setSelectionRange(2, 6)
        return el
      })

      const bounds1px = counter.whilePaused(() =>
        screen.getByTestId("live-grid-1").element().getBoundingClientRect(),
      )

      // Consecutive resizes, 0px/4px frame width changes, and visual/color toggles
      await userEvent.click(screen.getByTestId("step-frame-0"))
      await nextFrames(1)
      const bounds0px = counter.whilePaused(() =>
        screen.getByTestId("live-grid-1").element().getBoundingClientRect(),
      )
      expect(bounds0px.width).toBeCloseTo(bounds1px.width, 2)
      expect(bounds0px.height).toBeCloseTo(bounds1px.height, 2)

      await userEvent.click(screen.getByTestId("step-frame-4"))
      await nextFrames(1)
      const bounds4px = counter.whilePaused(() =>
        screen.getByTestId("live-grid-1").element().getBoundingClientRect(),
      )
      expect(bounds4px.width).toBeCloseTo(bounds1px.width, 2)
      expect(bounds4px.height).toBeCloseTo(bounds1px.height, 2)

      await userEvent.click(screen.getByTestId("step-visuals"))
      await userEvent.click(screen.getByTestId("step-width"))
      await userEvent.click(screen.getByTestId("step-width"))
      await nextFrames(2)

      // Exact input identity, edited value, and selection survived every update
      counter.whilePaused(() => {
        const afterInput = screen
          .getByTestId("live-input")
          .element() as HTMLInputElement
        expect(afterInput).toBe(inputEl)
        expect(afterInput.value).toBe("edited-text")
        expect(afterInput.selectionStart).toBe(2)
        expect(afterInput.selectionEnd).toBe(6)
      })

      const counts = counter.snapshot()
      expect(counts).toEqual({
        geometryReads: gridRenderLimits.GR15,
        observers: gridRenderLimits.GR15,
        subscriptions: gridRenderLimits.GR15,
      })
      expect(counts).toEqual({
        geometryReads: pageEdgeLimits.PE3,
        observers: pageEdgeLimits.PE3,
        subscriptions: pageEdgeLimits.PE3,
      })
      expect(counts).toEqual({
        geometryReads: cornerMarkLimits.CM4,
        observers: cornerMarkLimits.CM4,
        subscriptions: cornerMarkLimits.CM4,
      })

      // Negative controls: +1 extra operation trips each live runtime counter
      screen.getByTestId("live-grid-1").element().getBoundingClientRect()
      const ro = new ResizeObserver(() => {})
      ro.observe(screen.getByTestId("live-grid-1").element())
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

  it("scopes --_corner-border-* strictly to Grid's own corner marks so descendant standalone CornerMarks keeps its own border width", async () => {
    const view = await render(
      <div style={{ width: "320px", padding: "16px" }}>
        <Grid
          data-testid="corner-scope-grid"
          columns={2}
          cornerMarks
          style={{ "--frame-width": "1px" } as React.CSSProperties}
        >
          <GridCell className="p-4">
            <button
              type="button"
              data-testid="inner-corner-btn"
              className="relative border-4 border-border px-3 py-2"
              style={{ "--corner-border-width": "4px" } as React.CSSProperties}
            >
              Inner action
              <CornerMarks finish="crosshair" />
            </button>
          </GridCell>
          <GridCell className="p-4">Plain cell</GridCell>
        </Grid>
      </div>,
    )
    await nextFrames(2)

    const gridEl = view.getByTestId("corner-scope-grid").element()
    const gridCorner = gridEl.querySelector(
      ':scope > [data-slot="corner-marks"]',
    )
    const btnCorner = view
      .getByTestId("inner-corner-btn")
      .element()
      .querySelector(':scope > [data-slot="corner-marks"]')

    expect(gridCorner).not.toBeNull()
    expect(btnCorner).not.toBeNull()

    const gridCornerCs = getComputedStyle(gridCorner!)
    const btnCornerCs = getComputedStyle(btnCorner!)

    // Grid's own CornerMarks receives Grid's frame width (calc(-1 * 1px))
    expect(gridCornerCs.getPropertyValue("--_corner-border-block").trim()).toBe(
      "calc(-1 * 1px)",
    )
    expect(
      gridCornerCs.getPropertyValue("--_corner-border-inline").trim(),
    ).toBe("calc(-1 * 1px)")

    // Descendant standalone CornerMarks inside GridCell does NOT inherit Grid's override and resolves its own 4px border width
    expect(btnCornerCs.getPropertyValue("--_corner-border-block").trim()).toBe(
      "",
    )
    expect(btnCornerCs.getPropertyValue("--_corner-border-inline").trim()).toBe(
      "",
    )
    expect(btnCornerCs.getPropertyValue("--corner-border-width").trim()).toBe(
      "4px",
    )
    // Verify actual computed inset on the standalone CornerMarks reflects its own 4px border rather than Grid's -1px:
    // Default crosshair: --_outer=(12-1)/2=5.5px, --_line=1px -> -(5.5 + (1 + 4)/2) = -8px (vs -5.5px on Grid's own corner marks!)
    expect(Number.parseFloat(gridCornerCs.top)).toBeCloseTo(-5.5, 1)
    expect(Number.parseFloat(btnCornerCs.top)).toBeCloseTo(-8, 1)
    expect(Number.parseFloat(btnCornerCs.left)).toBeCloseTo(-8, 1)
  })
})
