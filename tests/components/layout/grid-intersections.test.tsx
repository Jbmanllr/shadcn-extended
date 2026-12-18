import { Fragment, Profiler, useState } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

import {
  Grid,
  GridCell,
  GridMark,
  type GridCellPattern,
  type GridCornerMarks,
  type GridFrame,
  type GridGuides,
  type GridMarkCoord,
} from "@/components/ui/shadcn-extended/grid"
import {
  GridIntersections,
  type GridIntersectionsFinish,
} from "@/components/ui/shadcn-extended/grid-intersections"
import { Section } from "@/components/ui/shadcn-extended/section"

import cornerMarksManifest from "../../../registry/shadcn/ui/layout/corner-marks.manifest.json"
import gridIntersectionsManifest from "../../../registry/shadcn/ui/layout/grid-intersections/grid-intersections.manifest.json"
import gridManifest from "../../../registry/shadcn/ui/layout/grid/grid.manifest.json"
import patternsManifest from "../../../registry/shadcn/styles/patterns.manifest.json"
import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"
import { gridIntersectionLimits } from "../../../scripts/quality/limits"
import { runAxe } from "../../setup/axe"
import {
  expectFocusRingUnclipped,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"
import { checkGridIntersections } from "../../setup/layout/grid-intersections-budget"
import { trackGridIntersectionsReads } from "../../setup/layout/grid-intersections-reads"

afterEach(async () => {
  document.documentElement.classList.remove("dark")
  document.documentElement.dir = ""
  vi.restoreAllMocks()
  await resetEmulation()
})

function queryAutoMarks(gridEl: Element): HTMLElement[] {
  const host = gridEl.querySelector(
    ':scope > [data-slot="grid-intersections"][data-active="true"]',
  )
  if (!host) return []
  return Array.from(
    host.querySelectorAll<HTMLElement>(
      ':scope > [data-slot="grid-intersection-mark"]',
    ),
  )
}

function buildScriptsDisabledDetectorSrcDoc(): string {
  const markup = renderToStaticMarkup(
    <div style={{ width: "300px" }}>
      <Grid id="ssr-gi-grid" columns={3} rows={2} cornerMarks="crop">
        <GridCell style={{ height: "40px" }}>One</GridCell>
        <GridCell style={{ height: "40px" }}>Two</GridCell>
        <GridCell style={{ height: "40px" }}>Three</GridCell>
        <GridCell style={{ height: "40px" }}>Four</GridCell>
        <GridCell style={{ height: "40px" }}>Five</GridCell>
        <GridCell style={{ height: "40px" }}>Six</GridCell>
        <GridIntersections finish="crosshair" />
      </Grid>
    </div>,
  )
  const css = [
    serializeManifestCssTree(patternsManifest.css as Record<string, unknown>),
    serializeManifestCssTree(
      cornerMarksManifest.css as Record<string, unknown>,
    ),
    serializeManifestCssTree(gridManifest.css as Record<string, unknown>),
    serializeManifestCssTree(
      gridIntersectionsManifest.css as Record<string, unknown>,
    ),
  ].join("\n")

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  :root { --background: rgb(255, 255, 255); --foreground: rgb(20, 20, 20); --border: rgb(220, 220, 220); }
  * { box-sizing: border-box; }
  body { margin: 20px; background: var(--background); color: var(--foreground); }
  ${css}
</style>
</head>
<body>
  <script>window.__GI_SCRIPT_RAN = true;</script>
  ${markup}
</body>
</html>`
}

describe("GridIntersections browser runtime", () => {
  it("detects 12/6/4/2 frame and 12/8/6/4 guide counts, ignores Section rules, honors visibility, opacity-zero, and stroke gaps", async () => {
    function FrameAndGuideHarness() {
      const [frame, setFrame] = useState<GridFrame>(true)
      const [guides, setGuides] = useState<GridGuides>(true)
      const [topHidden, setTopHidden] = useState(false)
      const [zeroOpacity, setZeroOpacity] = useState(false)
      const [guideStyle, setGuideStyle] = useState<
        "solid" | "dashed" | "dotted" | "dash-dot"
      >("solid")
      const [width, setWidth] = useState(300)

      return (
        <div className="p-6">
          <button
            type="button"
            data-testid="frame-all"
            onClick={() => setFrame(true)}
          >
            All
          </button>
          <button
            type="button"
            data-testid="frame-h"
            onClick={() => setFrame("horizontal")}
          >
            H
          </button>
          <button
            type="button"
            data-testid="frame-v"
            onClick={() => setFrame("vertical")}
          >
            V
          </button>
          <button
            type="button"
            data-testid="frame-none"
            onClick={() => setFrame(false)}
          >
            None
          </button>
          <button
            type="button"
            data-testid="guides-both"
            onClick={() => setGuides(true)}
          >
            Both
          </button>
          <button
            type="button"
            data-testid="guides-v"
            onClick={() => setGuides("vertical")}
          >
            VGuides
          </button>
          <button
            type="button"
            data-testid="guides-h"
            onClick={() => setGuides("horizontal")}
          >
            HGuides
          </button>
          <button
            type="button"
            data-testid="guides-none"
            onClick={() => setGuides(false)}
          >
            NoGuides
          </button>
          <button
            type="button"
            data-testid="toggle-top"
            onClick={() => setTopHidden((v) => !v)}
          >
            Top
          </button>
          <button
            type="button"
            data-testid="toggle-opacity"
            onClick={() => setZeroOpacity((v) => !v)}
          >
            Opacity
          </button>
          <button
            type="button"
            data-testid="cycle-style"
            onClick={() =>
              setGuideStyle((s) =>
                s === "solid"
                  ? "dashed"
                  : s === "dashed"
                    ? "dotted"
                    : s === "dotted"
                      ? "dash-dot"
                      : "solid",
              )
            }
          >
            Style
          </button>
          <button
            type="button"
            data-testid="widen"
            onClick={() => setWidth((w) => w + 7)}
          >
            Widen
          </button>

          {/* Aligned Section rules & adjacent sibling Grid must not affect counts */}
          <Section rules style={{ width: `${width}px` }}>
            <Grid
              data-testid="gi-grid"
              columns={3}
              rows={2}
              frame={frame}
              guides={guides}
              style={
                {
                  "--frame-block-start-visibility": topHidden
                    ? "hidden"
                    : "visible",
                  "--frame-opacity": zeroOpacity ? "0" : "1",
                  "--guide-opacity": zeroOpacity ? "0" : "1",
                  "--guide-style": guideStyle,
                } as React.CSSProperties
              }
            >
              {Array.from({ length: 6 }, (_, i) => (
                <GridCell key={i} style={{ height: "48px" }}>
                  C{i + 1}
                </GridCell>
              ))}
              <GridIntersections />
            </Grid>
            <Grid data-testid="neighbor-grid" columns={3} rows={2}>
              {Array.from({ length: 6 }, (_, i) => (
                <GridCell key={i} style={{ height: "48px" }}>
                  N{i + 1}
                </GridCell>
              ))}
            </Grid>
          </Section>
        </div>
      )
    }

    const view = await render(<FrameAndGuideHarness />)
    await nextFrames(4)
    const grid = view.getByTestId("gi-grid").element()
    const neighbor = view.getByTestId("neighbor-grid").element()

    // Full 3x2 frame + both guides -> 12 points; unopted neighbor -> 0 marks
    expect(queryAutoMarks(grid)).toHaveLength(12)
    expect(queryAutoMarks(neighbor)).toHaveLength(0)

    await view.getByTestId("frame-h").click()
    await nextFrames(3)
    expect(queryAutoMarks(grid)).toHaveLength(6)

    await view.getByTestId("frame-v").click()
    await nextFrames(3)
    expect(queryAutoMarks(grid)).toHaveLength(4)

    await view.getByTestId("frame-none").click()
    await nextFrames(3)
    expect(queryAutoMarks(grid)).toHaveLength(2)

    await view.getByTestId("frame-all").click()
    await nextFrames(3)
    expect(queryAutoMarks(grid)).toHaveLength(12)

    await view.getByTestId("guides-v").click()
    await nextFrames(3)
    expect(queryAutoMarks(grid)).toHaveLength(8)

    await view.getByTestId("guides-h").click()
    await nextFrames(3)
    expect(queryAutoMarks(grid)).toHaveLength(6)

    await view.getByTestId("guides-none").click()
    await nextFrames(3)
    expect(queryAutoMarks(grid)).toHaveLength(4)

    await view.getByTestId("guides-both").click()
    await nextFrames(3)
    expect(queryAutoMarks(grid)).toHaveLength(12)

    // Hiding top edge via CSS leaves 8 points
    await view.getByTestId("toggle-top").click()
    await nextFrames(4)
    expect(queryAutoMarks(grid)).toHaveLength(8)

    // Restoring top edge and fading frame+guides to opacity 0 keeps all 12
    await view.getByTestId("toggle-top").click()
    await nextFrames(4)
    expect(queryAutoMarks(grid)).toHaveLength(12)

    await view.getByTestId("toggle-opacity").click()
    await nextFrames(3)
    expect(queryAutoMarks(grid)).toHaveLength(12)

    // Dashed, dotted, and dash-dot gaps never drop intersections across resizes
    for (let i = 0; i < 3; i += 1) {
      await view.getByTestId("cycle-style").click()
      await view.getByTestId("widen").click()
      await nextFrames(3)
      expect(queryAutoMarks(grid)).toHaveLength(12)
    }

    await view.unmount()
  })

  it("renders all six finishes with 14 outward strokes at 10 points, six tokens, cached switches, and resize during crop", async () => {
    const tracker = trackGridIntersectionsReads()
    try {
      function FinishHarness() {
        const [finish, setFinish] = useState<GridIntersectionsFinish>("crop")
        const [width, setWidth] = useState(300)
        const [customTokens, setCustomTokens] = useState(false)

        return (
          <div style={{ width: `${width}px`, padding: "24px" }}>
            <button
              type="button"
              data-testid="f-crop"
              onClick={() => setFinish("crop")}
            >
              Crop
            </button>
            <button
              type="button"
              data-testid="f-dots"
              onClick={() => setFinish("dots")}
            >
              Dots
            </button>
            <button
              type="button"
              data-testid="f-brackets"
              onClick={() => setFinish("brackets")}
            >
              Brackets
            </button>
            <button
              type="button"
              data-testid="f-extend"
              onClick={() => setFinish("extend")}
            >
              Extend
            </button>
            <button
              type="button"
              data-testid="f-none"
              onClick={() => setFinish("none")}
            >
              None
            </button>
            <button
              type="button"
              data-testid="resize-wide"
              onClick={() => setWidth(420)}
            >
              Wide
            </button>
            <button
              type="button"
              data-testid="toggle-tokens"
              onClick={() => setCustomTokens((v) => !v)}
            >
              Tokens
            </button>

            <Grid
              data-testid="finish-grid"
              columns={3}
              rows={2}
              style={
                customTokens
                  ? ({
                      "--mark-size": "18px",
                      "--mark-stroke": "3px",
                      "--mark-color": "rgb(14, 165, 233)",
                      "--mark-opacity": "0.6",
                      "--mark-dot-size": "10px",
                      "--mark-offset": "8px",
                    } as React.CSSProperties)
                  : undefined
              }
            >
              {Array.from({ length: 6 }, (_, i) => (
                <GridCell key={i} style={{ height: "48px" }}>
                  {i}
                </GridCell>
              ))}
              <GridIntersections finish={finish} />
            </Grid>
          </div>
        )
      }

      const view = await render(<FinishHarness />)
      await tracker.waitFrames(4)
      const grid = view.getByTestId("finish-grid").element()

      // Crop on 3x2 full frame -> 10 perimeter points, 14 outward strokes
      const initialCrop = queryAutoMarks(grid)
      expect(initialCrop).toHaveLength(10)
      const cropStrokes = initialCrop.reduce(
        (sum, el) => sum + Number(el.getAttribute("data-strokes") ?? "0"),
        0,
      )
      expect(cropStrokes).toBe(14)

      // Switch crop -> dots -> brackets -> extend -> none -> crop with 0 reads/recalcs/observers
      tracker.reset()
      await view.getByTestId("f-dots").click()
      await tracker.waitFrames(2)
      expect(queryAutoMarks(grid)).toHaveLength(12)

      await view.getByTestId("f-brackets").click()
      await tracker.waitFrames(2)
      const brackets = queryAutoMarks(grid)
      expect(brackets).toHaveLength(12)
      expect(
        brackets
          .find((m) => m.getAttribute("data-point") === "1:1")
          ?.getAttribute("data-arms"),
      ).toBe("rb")
      expect(
        brackets
          .find((m) => m.getAttribute("data-point") === "2:2")
          ?.getAttribute("data-arms"),
      ).toBe("trbl")

      await view.getByTestId("f-extend").click()
      await tracker.waitFrames(2)
      const extendMarks = queryAutoMarks(grid)
      expect(extendMarks).toHaveLength(10)
      expect(
        extendMarks.reduce(
          (sum, el) => sum + Number(el.getAttribute("data-strokes") ?? "0"),
          0,
        ),
      ).toBe(14)

      await view.getByTestId("f-none").click()
      await tracker.waitFrames(2)
      expect(queryAutoMarks(grid)).toHaveLength(0)

      await view.getByTestId("f-crop").click()
      await tracker.waitFrames(2)
      expect(queryAutoMarks(grid)).toHaveLength(10)

      const finishSnap = tracker.snapshot(grid)
      checkGridIntersections("FinishGrid", "finish-switches", {
        appearanceReads: finishSnap.totalReads,
        appearanceRecalculations: finishSnap.rafExecuted,
        appearanceNewObservers: finishSnap.newObserversCreated,
      })

      // Resize during crop, then switch to dots: interior dots MUST reflect updated positions with 0 extra reads!
      await view.getByTestId("resize-wide").click()
      await tracker.waitFrames(4)
      tracker.reset()

      await view.getByTestId("f-dots").click()
      await tracker.waitFrames(2)
      const afterResizeDots = queryAutoMarks(grid)
      expect(afterResizeDots).toHaveLength(12)
      const interiorDot = afterResizeDots.find(
        (m) => m.getAttribute("data-point") === "2:2",
      )
      expect(
        Number.parseFloat(
          interiorDot?.style.getPropertyValue("--_gi-x") ?? "0",
        ),
      ).toBeGreaterThan(110)
      const postResizeSwitch = tracker.snapshot(grid)
      checkGridIntersections("FinishGrid", "post-resize-crop-to-dots", {
        appearanceReads: postResizeSwitch.totalReads,
        appearanceRecalculations: postResizeSwitch.rafExecuted,
        appearanceNewObservers: postResizeSwitch.newObserversCreated,
      })

      // Verify dot size token defaults & independent overrides (0 extra measurement)
      tracker.whilePaused(() => {
        const dotCs = getComputedStyle(interiorDot!)
        expect(dotCs.width).toBe("6px")
        expect(dotCs.opacity).toBe("1")
      })

      tracker.reset()
      await view.getByTestId("toggle-tokens").click()
      await tracker.waitFrames(2)
      const tokenSnap = tracker.snapshot(grid)
      checkGridIntersections("FinishGrid", "token-overrides", {
        appearanceReads: tokenSnap.totalReads,
        appearanceRecalculations: tokenSnap.rafExecuted,
        appearanceNewObservers: tokenSnap.newObserversCreated,
      })

      tracker.whilePaused(() => {
        const dotCs = getComputedStyle(interiorDot!)
        expect(dotCs.width).toBe("10px")
        expect(dotCs.opacity).toBe("0.6")
        expect(dotCs.backgroundColor).toBe("rgb(14, 165, 233)")
      })

      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("honors asymmetric segmented insets on frameless 2x2 in LTR and RTL, unequal gutters, and whole vs segmented insets", async () => {
    function InsetHarness() {
      const [dir, setDir] = useState<"ltr" | "rtl">("ltr")
      const [hStart, setHStart] = useState("0px")
      const [hEnd, setHEnd] = useState("0px")

      return (
        <div dir={dir} style={{ width: "240px", padding: "16px" }}>
          <button
            type="button"
            data-testid="trim-start"
            onClick={() => setHStart("16px")}
          >
            TrimStart
          </button>
          <button
            type="button"
            data-testid="trim-both"
            onClick={() => {
              setHStart("16px")
              setHEnd("16px")
            }}
          >
            TrimBoth
          </button>
          <button
            type="button"
            data-testid="restore-insets"
            onClick={() => {
              setHStart("0px")
              setHEnd("0px")
            }}
          >
            Restore
          </button>
          <button
            type="button"
            data-testid="set-rtl"
            onClick={() => setDir("rtl")}
          >
            RTL
          </button>

          <Grid
            data-testid="inset-grid"
            columns={2}
            rows={2}
            frame={false}
            style={
              {
                columnGap: "20px",
                rowGap: "10px",
                "--guide-horizontal-inset-start": hStart,
                "--guide-horizontal-inset-end": hEnd,
              } as React.CSSProperties
            }
          >
            {Array.from({ length: 4 }, (_, i) => (
              <GridCell key={i} style={{ height: "50px" }}>
                {i}
              </GridCell>
            ))}
            <GridIntersections finish="brackets" />
          </Grid>
        </div>
      )
    }

    const view = await render(<InsetHarness />)
    await nextFrames(4)
    const grid = view.getByTestId("inset-grid").element()
    // Enable segmented horizontal attribute to exercise live segmented inset probes
    grid.setAttribute("data-segmented-guides", "horizontal")
    await nextFrames(4)

    // Initial 4-arm crossing centered in unequal gutters (20px col gap, 10px row gap)
    const initial = queryAutoMarks(grid)
    expect(initial).toHaveLength(1)
    expect(initial[0]?.getAttribute("data-arms")).toBe("trbl")
    expect(
      Number.parseFloat(initial[0]?.style.getPropertyValue("--_gi-y") ?? "0"),
    ).toBeCloseTo(55, 0)

    // Trim horizontal start by 16px -> 3-arm T in LTR (right arm lost)
    await view.getByTestId("trim-start").click()
    await nextFrames(4)
    const ltrT = queryAutoMarks(grid)
    expect(ltrT).toHaveLength(1)
    expect(ltrT[0]?.getAttribute("data-arms")).toBe("tbl")

    // Trim both ends -> 0 automatic marks
    await view.getByTestId("trim-both").click()
    await nextFrames(4)
    expect(queryAutoMarks(grid)).toHaveLength(0)

    // Restore -> 4 arms
    await view.getByTestId("restore-insets").click()
    await nextFrames(4)
    expect(queryAutoMarks(grid)[0]?.getAttribute("data-arms")).toBe("trbl")

    // Mirror in RTL with 16px start inset -> left arm lost, right arm survives ("trb")
    await view.getByTestId("set-rtl").click()
    await view.getByTestId("trim-start").click()
    await nextFrames(4)
    expect(queryAutoMarks(grid)[0]?.getAttribute("data-arms")).toBe("trb")

    await view.unmount()
  })

  it("enforces GridMark > cornerMarks > automatic priority with CSS-hidden winners, suppressed corners, and zero reads", async () => {
    const tracker = trackGridIntersectionsReads()
    try {
      function PriorityHarness() {
        const [cornerMarks, setCornerMarks] = useState<GridCornerMarks>("crop")
        const [suppressStartEnd, setSuppressStartEnd] = useState(false)
        const [markSpec, setMarkSpec] = useState<{
          readonly x: GridMarkCoord
          readonly y: GridMarkCoord
          readonly hidden?: boolean
        } | null>({ x: 2, y: 2 })

        return (
          <div style={{ width: "300px", padding: "16px" }}>
            <button
              type="button"
              data-testid="move-to-corner"
              onClick={() => setMarkSpec({ x: 1, y: 1 })}
            >
              Corner
            </button>
            <button
              type="button"
              data-testid="hide-mark"
              onClick={() => setMarkSpec({ x: 2, y: 2, hidden: true })}
            >
              Hide
            </button>
            <button
              type="button"
              data-testid="suppress-se"
              onClick={() => {
                setSuppressStartEnd(true)
                setMarkSpec(null)
              }}
            >
              SuppressSE
            </button>
            <button
              type="button"
              data-testid="claim-suppressed-se"
              onClick={() => {
                setSuppressStartEnd(true)
                setMarkSpec({ x: "end", y: "start" })
              }}
            >
              ClaimSE
            </button>
            <button
              type="button"
              data-testid="invalid-mark"
              onClick={() => setMarkSpec({ x: 99, y: 1 })}
            >
              Invalid
            </button>
            <button
              type="button"
              data-testid="remove-mark"
              onClick={() => {
                setSuppressStartEnd(false)
                setMarkSpec(null)
              }}
            >
              Remove
            </button>
            <button
              type="button"
              data-testid="toggle-corners"
              onClick={() =>
                setCornerMarks((c) => (c === "crop" ? "none" : "crop"))
              }
            >
              ToggleCorners
            </button>

            <Grid
              data-testid="priority-grid"
              columns={3}
              rows={2}
              cornerMarks={cornerMarks}
              className={
                suppressStartEnd
                  ? "[--corner-start-end:transparent]"
                  : undefined
              }
            >
              {Array.from({ length: 6 }, (_, i) => (
                <GridCell key={i} style={{ height: "48px" }}>
                  {i}
                </GridCell>
              ))}
              {markSpec ? (
                <GridMark
                  data-testid="live-dot"
                  x={markSpec.x}
                  y={markSpec.y}
                  finish="dots"
                  style={markSpec.hidden ? { display: "none" } : undefined}
                />
              ) : null}
              <GridIntersections finish="crosshair" />
            </Grid>
          </div>
        )
      }

      const view = await render(<PriorityHarness />)
      await tracker.waitFrames(4)
      const grid = view.getByTestId("priority-grid").element()

      const activeCropCornerCount = () =>
        tracker.whilePaused(() => {
          const cm = grid.querySelector('[data-slot="corner-marks"]')
          if (!cm) return 0
          const cs = getComputedStyle(cm)
          const vars = [
            "--_corner-start-start",
            "--_corner-start-end",
            "--_corner-end-start",
            "--_corner-end-end",
          ]
          return vars.filter(
            (v) => cs.getPropertyValue(v).trim() !== "transparent",
          ).length
        })

      // 3x2 full frame + cornerMarks="crop" + live <GridMark x={2} y={2} finish="dots" /> + <GridIntersections finish="crosshair" />:
      // 4 crop corners, 1 dot, 7 automatic crosses
      expect(activeCropCornerCount()).toBe(4)
      expect(
        grid.querySelectorAll('[data-slot="grid-mark"][data-finish="dots"]'),
      ).toHaveLength(1)
      expect(queryAutoMarks(grid)).toHaveLength(7)

      // Move live <GridMark> dot to (1, 1) -> 3 crop corners, 1 dot, 8 crosses with 0 geometry reads / recalcs / observers!
      tracker.reset()
      await view.getByTestId("move-to-corner").click()
      await tracker.waitFrames(2)
      expect(activeCropCornerCount()).toBe(3)
      expect(
        grid.querySelectorAll('[data-slot="grid-mark"][data-finish="dots"]'),
      ).toHaveLength(1)
      expect(queryAutoMarks(grid)).toHaveLength(8)

      // CSS-hidden live <GridMark> winner at (2, 2) STILL blocks detector -> 7 crosses
      await view.getByTestId("hide-mark").click()
      await tracker.waitFrames(2)
      expect(queryAutoMarks(grid)).toHaveLength(7)

      // Suppressed corner (--corner-start-end: transparent) STILL blocks detector at (4, 1) -> 8 crosses;
      // live <GridMark x="end" y="start" /> still claims (4, 1) visibly while keeping 8 crosses!
      await view.getByTestId("suppress-se").click()
      await tracker.waitFrames(2)
      expect(queryAutoMarks(grid)).toHaveLength(8)
      expect(
        queryAutoMarks(grid).find(
          (m) => m.getAttribute("data-point") === "4:1",
        ),
      ).toBeUndefined()

      await view.getByTestId("claim-suppressed-se").click()
      await tracker.waitFrames(2)
      expect(queryAutoMarks(grid)).toHaveLength(8)
      tracker.whilePaused(() => {
        const claimedDot = view.getByTestId("live-dot").element()
        expect(claimedDot.getBoundingClientRect().width).toBeGreaterThan(0)
      })

      // Out-of-range coordinate reserves nothing -> 8 crosses (4 corners reserved)
      await view.getByTestId("invalid-mark").click()
      await tracker.waitFrames(2)
      expect(queryAutoMarks(grid)).toHaveLength(8)

      // JSX removal of <GridMark> releases point; disabling corners yields all 12 automatic crosses
      await view.getByTestId("remove-mark").click()
      await tracker.waitFrames(2)
      expect(queryAutoMarks(grid)).toHaveLength(8)
      await view.getByTestId("toggle-corners").click()
      await tracker.waitFrames(2)
      expect(queryAutoMarks(grid)).toHaveLength(12)

      const prioSnap = tracker.snapshot(grid)
      checkGridIntersections("PriorityGrid", "priority-transitions", {
        priorityReads: prioSnap.totalReads,
        priorityRecalculations: prioSnap.rafExecuted,
        priorityNewObservers: prioSnap.newObserversCreated,
      })

      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("keeps first detector active with dev warning, transfers ownership, isolates nested Grids, and skips scripts-disabled marks", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const tracker = trackGridIntersectionsReads()
    try {
      function OwnershipHarness() {
        const [showFirst, setShowFirst] = useState(true)
        const [showSecond, setShowSecond] = useState(true)

        return (
          <div style={{ width: "360px", padding: "16px", overflow: "hidden" }}>
            <button
              type="button"
              data-testid="remove-first"
              onClick={() => setShowFirst(false)}
            >
              RemoveFirst
            </button>
            <button
              type="button"
              data-testid="remove-all"
              onClick={() => {
                setShowFirst(false)
                setShowSecond(false)
              }}
            >
              RemoveAll
            </button>

            <Grid data-testid="outer-grid" columns={2} rows={2}>
              <GridCell style={{ padding: "8px" }}>
                <Grid data-testid="inner-grid" columns={2} rows={1}>
                  <GridCell style={{ height: "32px" }}>In1</GridCell>
                  <GridCell style={{ height: "32px" }}>In2</GridCell>
                  <GridIntersections finish="dots" />
                </Grid>
              </GridCell>
              <GridCell style={{ height: "56px" }}>Out2</GridCell>
              <GridCell style={{ height: "56px" }}>Out3</GridCell>
              <GridCell style={{ height: "56px" }}>Out4</GridCell>
              {showFirst ? <GridIntersections finish="crosshair" /> : null}
              {showSecond ? <GridIntersections finish="brackets" /> : null}
            </Grid>
          </div>
        )
      }

      const view = await render(<OwnershipHarness />)
      await tracker.waitFrames(4)
      const outer = view.getByTestId("outer-grid").element()
      const inner = view.getByTestId("inner-grid").element()

      // Duplicate warning logged in dev; outer uses first finish ("crosshair"), inner uses "dots"
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("Duplicate <GridIntersections />"),
      )
      expect(
        queryAutoMarks(outer).every(
          (m) => m.getAttribute("data-finish") === "crosshair",
        ),
      ).toBe(true)
      expect(
        queryAutoMarks(inner).every(
          (m) => m.getAttribute("data-finish") === "dots",
        ),
      ).toBe(true)

      const dupSnap = tracker.snapshot(outer)
      checkGridIntersections("OuterGrid", "with-duplicate", {
        liveResizeObservers: dupSnap.liveResizeObservers,
        cellOwnedObservers: dupSnap.cellOwnedObservers,
        duplicateObservers: Math.max(0, dupSnap.liveResizeObservers - 1),
      })

      // Remove first detector -> second takes over seamlessly with 0 new observers and 0 overlapping observers
      tracker.reset()
      await view.getByTestId("remove-first").click()
      await tracker.waitFrames(3)
      expect(
        queryAutoMarks(outer).every(
          (m) => m.getAttribute("data-finish") === "brackets",
        ),
      ).toBe(true)
      const takeoverSnap = tracker.snapshot(outer)
      checkGridIntersections("OuterGrid", "ownership-takeover", {
        liveResizeObservers: takeoverSnap.liveResizeObservers,
        appearanceNewObservers: takeoverSnap.newObserversCreated,
      })

      // Remove last detector -> clean teardown (0 live observers, 0 automatic marks, inner Grid untouched)
      tracker.reset()
      await view.getByTestId("remove-all").click()
      await tracker.waitFrames(3)
      expect(queryAutoMarks(outer)).toHaveLength(0)
      expect(queryAutoMarks(inner).length).toBeGreaterThan(0)
      const teardownSnap = tracker.snapshot(outer)
      checkGridIntersections("OuterGrid", "teardown", {
        disabledOrTeardownObservers: teardownSnap.liveResizeObservers,
        disabledOrTeardownReads: teardownSnap.totalReads,
      })

      // Verify scripts-disabled sandboxed iframe renders zero automatic marks while keeping cornerMarks
      const iframe = document.createElement("iframe")
      iframe.setAttribute("sandbox", "allow-same-origin")
      iframe.srcdoc = buildScriptsDisabledDetectorSrcDoc()
      document.body.appendChild(iframe)
      try {
        await new Promise<void>((resolve) => {
          iframe.addEventListener("load", () => resolve(), { once: true })
        })
        const doc = iframe.contentDocument!
        expect(
          (iframe.contentWindow as unknown as { __GI_SCRIPT_RAN?: boolean })
            .__GI_SCRIPT_RAN,
        ).toBeUndefined()
        const ssrGrid = doc.getElementById("ssr-gi-grid")!
        expect(
          ssrGrid.querySelectorAll('[data-slot="corner-marks"]'),
        ).toHaveLength(1)
        expect(
          ssrGrid.querySelectorAll('[data-slot="grid-intersection-mark"]'),
        ).toHaveLength(0)
      } finally {
        iframe.remove()
      }

      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("follows cell layout changes, preserves focused input/selection across keyed fragments and patterns, links, focus, and axe", async () => {
    const tracker = trackGridIntersectionsReads()
    try {
      function InteractionHarness() {
        const [pattern, setPattern] = useState<GridCellPattern | undefined>(
          "hatched",
        )
        const [showMark, setShowMark] = useState(true)
        const [showDetector, setShowDetector] = useState(true)
        const [clicked, setClicked] = useState(0)
        const [hideLeading, setHideLeading] = useState(false)

        return (
          <div style={{ width: "360px", padding: "16px", overflow: "hidden" }}>
            <button
              type="button"
              data-testid="cycle-pattern"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                setPattern((p) =>
                  p === "hatched"
                    ? "dotted"
                    : p === "dotted"
                      ? undefined
                      : "hatched",
                )
              }
            >
              Pattern
            </button>
            <button
              type="button"
              data-testid="toggle-mark"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowMark((v) => !v)}
            >
              Mark
            </button>
            <button
              type="button"
              data-testid="toggle-detector"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowDetector((v) => !v)}
            >
              Detector
            </button>
            <button
              type="button"
              data-testid="toggle-leading"
              onClick={() => setHideLeading((v) => !v)}
            >
              HideLeading
            </button>

            <Grid data-testid="interactive-grid" columns={3} rows={2}>
              <Fragment key="group-a">
                <GridCell
                  key="item"
                  style={{
                    height: "56px",
                    display: hideLeading ? "none" : undefined,
                  }}
                >
                  Lead
                </GridCell>
              </Fragment>
              <Fragment key="group-b">
                <GridCell
                  key="item"
                  colSpan={2}
                  pattern={pattern}
                  className="p-2"
                >
                  <label htmlFor="gi-note" className="sr-only">
                    Note
                  </label>
                  <input
                    id="gi-note"
                    data-testid="note-input"
                    defaultValue="Draft note"
                    className="w-full border border-border px-2 py-1 text-xs"
                  />
                </GridCell>
              </Fragment>
              <Fragment key="group-marks">
                {showMark ? (
                  <GridMark key="item" x={2} y={2} finish="dots" />
                ) : null}
              </Fragment>
              <GridCell
                as="a"
                href="#target-link"
                data-testid="under-mark-link"
                className="block p-3 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onClick={(e) => {
                  e.preventDefault()
                  setClicked((c) => c + 1)
                }}
              >
                Open link ({clicked})
              </GridCell>
              <GridCell style={{ height: "56px" }}>Four</GridCell>
              <GridCell style={{ height: "56px" }}>Five</GridCell>
              {showDetector ? <GridIntersections finish="crosshair" /> : null}
            </Grid>
          </div>
        )
      }

      const view = await render(<InteractionHarness />)
      await tracker.waitFrames(4)
      const grid = view.getByTestId("interactive-grid").element()
      const input = view.getByTestId("note-input").element() as HTMLInputElement

      // Focus input, edit text, select substring, then cycle patterns, remove GridMark, and remove detector ->
      // DOM identity, edited value, active focus, and selection range MUST all survive!
      input.focus()
      input.value = "Edited draft"
      input.setSelectionRange(0, 6)

      tracker.reset()
      await view.getByTestId("cycle-pattern").click()
      await view.getByTestId("cycle-pattern").click()
      await tracker.waitFrames(3)
      const patSnap = tracker.snapshot(grid)
      checkGridIntersections("InteractiveGrid", "pattern-switch", {
        appearanceReads: patSnap.totalReads,
        appearanceRecalculations: patSnap.rafExecuted,
        appearanceNewObservers: patSnap.newObserversCreated,
      })

      await view.getByTestId("toggle-mark").click()
      await tracker.waitFrames(3)
      const inputAfterMarkRemove = view
        .getByTestId("note-input")
        .element() as HTMLInputElement
      expect(inputAfterMarkRemove).toBe(input)
      expect(inputAfterMarkRemove.value).toBe("Edited draft")
      expect(document.activeElement).toBe(input)
      expect(inputAfterMarkRemove.selectionStart).toBe(0)
      expect(inputAfterMarkRemove.selectionEnd).toBe(6)

      await view.getByTestId("toggle-detector").click()
      await tracker.waitFrames(3)
      const inputAfter = view
        .getByTestId("note-input")
        .element() as HTMLInputElement
      expect(inputAfter).toBe(input)
      expect(inputAfter.value).toBe("Edited draft")
      expect(document.activeElement).toBe(input)
      expect(inputAfter.selectionStart).toBe(0)
      expect(inputAfter.selectionEnd).toBe(6)

      // Re-enable detector and verify link beneath marks remains clickable & focusable with unclipped focus ring + 0 axe violations
      await view.getByTestId("toggle-detector").click()
      await tracker.waitFrames(4)
      const link = view.getByTestId("under-mark-link").element() as HTMLElement
      await userEvent.click(link)
      expect(link.textContent).toContain("Open link (1)")

      link.focus()
      tracker.whilePaused(() => {
        expectFocusRingUnclipped(link, 2)
      })

      // Toggling display:none on leading cell refreshes layout intersections cleanly
      await view.getByTestId("toggle-leading").click()
      await tracker.waitFrames(4)
      expect(queryAutoMarks(grid).length).toBeGreaterThan(0)

      const axeResult = await tracker.whilePaused(() => runAxe(grid))
      expect(axeResult.violations).toEqual([])

      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("enforces ADR-0036 GI1-GI19 limits across mount, resizes, paint/opacity/token controls, teardown, and +1 negative controls", async () => {
    const tracker = trackGridIntersectionsReads()
    let profilerCommits = 0

    try {
      function BudgetHarness() {
        const [width, setWidth] = useState(320)
        const [color, setColor] = useState("rgb(30, 41, 59)")
        const [guideOpacity, setGuideOpacity] = useState("1")
        const [markSize, setMarkSize] = useState("12px")
        const [mounted, setMounted] = useState(true)

        return (
          <div style={{ width: `${width}px`, padding: "16px" }}>
            <button
              type="button"
              data-testid="r1"
              onClick={() => setWidth(360)}
            >
              R1
            </button>
            <button
              type="button"
              data-testid="r2"
              onClick={() => setWidth(400)}
            >
              R2
            </button>
            <button
              type="button"
              data-testid="r3"
              onClick={() => setWidth(440)}
            >
              R3
            </button>
            <button
              type="button"
              data-testid="color-only"
              onClick={() => setColor("rgb(220, 38, 38)")}
            >
              Color
            </button>
            <button
              type="button"
              data-testid="opacity-only"
              onClick={() => setGuideOpacity("0")}
            >
              Opacity
            </button>
            <button
              type="button"
              data-testid="mark-only"
              onClick={() => setMarkSize("16px")}
            >
              Mark
            </button>
            <button
              type="button"
              data-testid="unmount-gi"
              onClick={() => setMounted(false)}
            >
              UnmountGI
            </button>

            <Grid
              data-testid="budget-grid"
              columns={3}
              rows={2}
              style={
                {
                  "--guide-color": color,
                  "--guide-opacity": guideOpacity,
                  "--mark-size": markSize,
                } as React.CSSProperties
              }
            >
              {Array.from({ length: 6 }, (_, i) => (
                <GridCell key={i} style={{ height: "48px" }}>
                  B{i}
                </GridCell>
              ))}
              {mounted ? (
                <Profiler
                  id="gi-profiler"
                  onRender={() => {
                    profilerCommits += 1
                  }}
                >
                  <GridIntersections finish="crosshair" />
                </Profiler>
              ) : null}
            </Grid>
          </div>
        )
      }

      const view = await render(<BudgetHarness />)
      await tracker.waitFrames(4)
      const grid = view.getByTestId("budget-grid").element()

      // 1. Mount check
      const mountSnap = tracker.snapshot(grid)
      checkGridIntersections("BudgetGrid", "mount", {
        liveResizeObservers: mountSnap.liveResizeObservers,
        cellOwnedObservers: mountSnap.cellOwnedObservers,
        calculationsPerFrame: mountSnap.maxRafCallbacksPerFrame,
        perMarkGeometryReads: mountSnap.markReads,
        affectedCellReads: mountSnap.maxAffectedCellReads,
        unaffectedCellReads: mountSnap.maxUnaffectedCellReads,
      })

      // 2. Three consecutive resizes
      for (const btnId of ["r1", "r2", "r3"] as const) {
        tracker.reset()
        await view.getByTestId(btnId).click()
        await tracker.waitFrames(3)
        const snap = tracker.snapshot(grid)
        checkGridIntersections("BudgetGrid", `resize-${btnId}`, {
          liveResizeObservers: snap.liveResizeObservers,
          cellOwnedObservers: snap.cellOwnedObservers,
          calculationsPerFrame: snap.maxRafCallbacksPerFrame,
          perMarkGeometryReads: snap.markReads,
          affectedCellReads: snap.maxAffectedCellReads,
          unaffectedCellReads: snap.maxUnaffectedCellReads,
        })
      }

      // 3. Color-only change: 0 reads, 0 recalcs, 0 new observers, 0 React commits
      tracker.reset()
      const commitsBeforeColor = profilerCommits
      await view.getByTestId("color-only").click()
      await tracker.waitFrames(2)
      const colorSnap = tracker.snapshot(grid)
      checkGridIntersections("BudgetGrid", "color-only", {
        colorRecalculations: colorSnap.rafExecuted,
        appearanceReads: colorSnap.totalReads,
        appearanceNewObservers: colorSnap.newObserversCreated,
        unchangedReactUpdates: Math.max(
          0,
          profilerCommits - commitsBeforeColor - 1,
        ),
      })

      // 4. Guide opacity change: 0 reads, 0 recalcs, 0 new observers
      tracker.reset()
      await view.getByTestId("opacity-only").click()
      await tracker.waitFrames(2)
      const opacitySnap = tracker.snapshot(grid)
      checkGridIntersections("BudgetGrid", "guide-opacity", {
        opacityReads: opacitySnap.totalReads,
        opacityRecalculations: opacitySnap.rafExecuted,
        opacityNewObservers: opacitySnap.newObserversCreated,
      })

      // 5. Mark appearance change: 0 reads, 0 recalcs, 0 new observers
      tracker.reset()
      await view.getByTestId("mark-only").click()
      await tracker.waitFrames(2)
      const markSnap = tracker.snapshot(grid)
      checkGridIntersections("BudgetGrid", "mark-appearance", {
        appearanceReads: markSnap.totalReads,
        appearanceRecalculations: markSnap.rafExecuted,
        appearanceNewObservers: markSnap.newObserversCreated,
      })

      // 6. Teardown check: 0 live observers, 0 reads
      tracker.reset()
      await view.getByTestId("unmount-gi").click()
      await tracker.waitFrames(3)
      const teardownSnap = tracker.snapshot(grid)
      checkGridIntersections("BudgetGrid", "teardown", {
        disabledOrTeardownObservers: teardownSnap.liveResizeObservers,
        disabledOrTeardownReads: teardownSnap.totalReads,
      })

      // 7. Live browser +1 negative controls: deliberate excess calls MUST be caught by tracker + checker!
      const cell0 = grid.querySelector('[data-slot="grid-cell"]')!
      const rogueRo = new ResizeObserver(() => {})
      rogueRo.observe(cell0)
      const leakedSnap = tracker.snapshot(grid)
      expect(() =>
        checkGridIntersections("BudgetGrid", "negative-cell-observer", {
          cellOwnedObservers: leakedSnap.cellOwnedObservers,
        }),
      ).toThrow(
        `GI2 cellOwnedObservers measured 1, permitted ${gridIntersectionLimits.GI2}`,
      )
      rogueRo.disconnect()

      tracker.reset()
      cell0.getBoundingClientRect()
      const singleReadSnap = tracker.snapshot(grid, new Set([cell0]))
      expect(() =>
        checkGridIntersections("BudgetGrid", "negative-single-cell-read", {
          affectedCellReads: singleReadSnap.maxAffectedCellReads,
        }),
      ).toThrow(
        `GI6 affectedCellReads measured 1, permitted ${gridIntersectionLimits.GI6}`,
      )

      cell0.getBoundingClientRect()
      const doubleReadSnap = tracker.snapshot(grid, new Set([cell0]))
      expect(() =>
        checkGridIntersections("BudgetGrid", "negative-double-cell-read", {
          affectedCellReads: doubleReadSnap.maxAffectedCellReads,
        }),
      ).toThrow(
        `GI6 affectedCellReads measured 2, permitted ${gridIntersectionLimits.GI6}`,
      )

      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("follows actual cuts through container queries, CSS suspension, restoration and removal at fixed size", async () => {
    const tracker = trackGridIntersectionsReads()
    try {
      const fixture = (
        width: number,
        state?: "suspended" | "restored" | "removed" | "hidden",
      ) => (
        <div style={{ width }}>
          <Grid
            columns={{ base: 2, md: 2 }}
            rows={2}
            style={{ width: 200, height: 200 }}
            data-testid="cut"
            className={state === "restored" ? "[--grid-cut:none]" : undefined}
          >
            {state !== "removed" && (
              <GridCell
                colStart={{ base: "auto", md: 1 }}
                rowStart={1}
                colSpan={2}
                solid
                className={
                  state === "restored"
                    ? "[--grid-cut-vertical:active]"
                    : state === "suspended"
                      ? "[--grid-cut:none]"
                      : state === "hidden"
                        ? "hidden"
                        : undefined
                }
              />
            )}
            <GridIntersections finish="brackets" />
          </Grid>
        </div>
      )
      const view = await render(fixture(320))
      const grid = view.getByTestId("cut").element()
      const expectCut = async (clipped: boolean) => {
        await tracker.waitFrames(4)
        const guide = grid.querySelector(
          '[data-slot="grid-guide"][data-axis="vertical"]',
        )!
        const length = tracker.whilePaused(
          () => guide.getBoundingClientRect().height,
        )
        expect(length === 0).toBe(clipped)
        expect(queryAutoMarks(grid)).toHaveLength(clipped ? 8 : 9)
        expect(grid.querySelector('[data-point="2:1"]') !== null).toBe(!clipped)
        expect(
          grid.querySelector('[data-point="2:2"]')?.getAttribute("data-arms"),
        ).toBe(clipped ? "rbl" : "trbl")
        const snap = tracker.snapshot(grid)
        checkGridIntersections("Cuts", "changed", {
          affectedCellReads: snap.maxAffectedCellReads,
          calculationsPerFrame: snap.maxRafCallbacksPerFrame,
        })
        tracker.reset()
      }
      await expectCut(false)
      grid.classList.add("[--guide-opacity:0]", "[--frame-opacity:0]")
      await tracker.waitFrames(3)
      const opacity = tracker.snapshot(grid)
      expect(opacity.liveResizeObservers).toBe(1)
      checkGridIntersections("Cuts", "class-opacity", {
        opacityReads: opacity.totalReads,
        opacityRecalculations: opacity.rafExecuted,
        opacityNewObservers: opacity.newObserversCreated,
      })
      await view.rerender(fixture(500))
      await expectCut(true)
      await view.rerender(fixture(500, "suspended"))
      await expectCut(false)
      await view.rerender(fixture(500, "restored"))
      await expectCut(true)
      await view.rerender(fixture(320))
      await expectCut(false)
      await view.rerender(fixture(500))
      await expectCut(true)
      await view.rerender(fixture(500, "hidden"))
      await expectCut(false)
      await view.rerender(fixture(500))
      await expectCut(true)
      await view.rerender(fixture(500, "removed"))
      await expectCut(false)
      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("centers marks after gap and frame changes on an empty fixed-size grid", async () => {
    const view = await render(
      <Grid
        data-testid="geometry"
        columns={3}
        rows={2}
        style={{ width: 300, height: 160 }}
      >
        <GridIntersections />
      </Grid>,
    )
    const grid = view.getByTestId("geometry").element() as HTMLElement
    const x = (point: string) =>
      grid
        .querySelector('[data-point="' + point + '"]')!
        .getBoundingClientRect().left - grid.getBoundingClientRect().left
    await nextFrames(4)
    expect(x("2:1")).toBeCloseTo(100, 1)
    grid.classList.add("gap-10")
    await nextFrames(4)
    const guide = grid
      .querySelector('[data-slot="grid-guide"][data-axis="vertical"]')!
      .getBoundingClientRect()
    expect(
      guide.left + guide.width / 2 - grid.getBoundingClientRect().left,
    ).toBeCloseTo(93.33, 1)
    expect(x("2:1")).toBeCloseTo(93.33, 1)
    for (const width of [2, 10, 2]) {
      grid.style.setProperty("--frame-width", width + "px")
      await nextFrames(4)
      expect(x("1:1")).toBe(width / 2)
      expect(x("4:3")).toBe(300 - width / 2)
    }
    grid.classList.remove("gap-10")
    await nextFrames(4)
    expect(x("2:1")).toBeCloseTo(100, 1)
    await view.unmount()
  })

  it("keeps observing cells with custom data attributes alongside tier probes", async () => {
    const view = await render(
      <Grid
        data-testid="custom"
        columns={1}
        style={{ width: 300, height: 200, alignContent: "start" }}
      >
        <GridCell data-grid-mark-tiers="container:md" style={{ height: 40 }} />
        <GridCell style={{ height: 40 }} />
        <GridMark x={{ base: 1, md: 2 }} y={1} />
        <GridIntersections />
      </Grid>,
    )
    const grid = view.getByTestId("custom").element()
    const cell = grid.querySelector<HTMLElement>('[data-slot="grid-cell"]')!
    for (const height of [40, 80, 40]) {
      cell.style.height = height + "px"
      await nextFrames(4)
      const point = grid.querySelector('[data-point="1:2"]')!
      expect(point.getBoundingClientRect().top).toBeCloseTo(
        cell.getBoundingClientRect().bottom,
        1,
      )
    }
    await view.unmount()
  })

  it("tracks responsive counts edited without resizing or changing guide capacity", async () => {
    const fixture = (columns: number, rows: number) => (
      <div style={{ width: 300 }}>
        <Grid
          data-testid="tracks"
          columns={{ base: columns, md: 4 }}
          rows={{ base: rows, md: 4 }}
          style={{ height: 200 }}
        >
          <GridIntersections />
        </Grid>
      </div>
    )
    const view = await render(fixture(2, 2))
    const grid = view.getByTestId("tracks").element()
    for (const [columns, rows] of [
      [2, 2],
      [3, 2],
      [3, 3],
      [2, 2],
    ] as const) {
      await view.rerender(fixture(columns, rows))
      await nextFrames(4)
      expect(view.getByTestId("tracks").element()).toBe(grid)
      expect(queryAutoMarks(grid)).toHaveLength((columns + 1) * (rows + 1))
    }
    await view.unmount()
  })

  it("keeps all 121 points during alternating frame-by-frame resizes", async () => {
    const view = await render(
      <Grid
        data-testid="animated"
        columns={10}
        rows={10}
        style={{ width: 480, height: 500 }}
      >
        <GridIntersections />
      </Grid>,
    )
    const grid = view.getByTestId("animated").element() as HTMLElement
    await nextFrames(4)
    for (let frame = 0; frame < 12; frame++) {
      await new Promise(requestAnimationFrame)
      expect(queryAutoMarks(grid)).toHaveLength(121)
      grid.style.width = frame % 2 ? "480px" : "600px"
    }
    await view.unmount()
  })

  it("transfers cached marks when stable detector keys change order", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const tracker = trackGridIntersectionsReads()
    try {
      const fixture = (reversed: boolean) => (
        <Grid
          data-testid="owners"
          columns={2}
          rows={2}
          style={{ width: 200, height: 200 }}
        >
          {(reversed
            ? (["dots", "brackets"] as const)
            : (["brackets", "dots"] as const)
          ).map((finish) => (
            <GridIntersections key={finish} finish={finish} />
          ))}
        </Grid>
      )
      const view = await render(fixture(false))
      await tracker.waitFrames(4)
      const grid = view.getByTestId("owners").element()
      const originalFirst = grid.querySelector("[data-active]")
      for (const reversed of [true, false]) {
        tracker.reset()
        await view.rerender(fixture(reversed))
        await tracker.waitFrames(3)
        const active = grid.querySelector("[data-active]")
        expect(active?.getAttribute("data-finish")).toBe(
          reversed ? "dots" : "brackets",
        )
        expect(grid.querySelector('[data-finish="brackets"]')).toBe(
          originalFirst,
        )
        expect(queryAutoMarks(grid)).toHaveLength(9)
        const snap = tracker.snapshot(grid)
        checkGridIntersections("Reordered", "takeover", {
          liveResizeObservers: snap.liveResizeObservers,
          duplicateObservers: snap.newObserversCreated,
          duplicateCalculations: snap.rafExecuted,
          duplicateReads: snap.totalReads,
          duplicateMarks: grid.querySelectorAll("[data-point]").length - 9,
        })
      }
      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("finds the frame and two T junctions before any rows exist", async () => {
    const view = await render(
      <Grid data-testid="empty" columns={2} style={{ width: 200, height: 200 }}>
        <GridIntersections finish="brackets" />
      </Grid>,
    )
    await nextFrames(4)
    const grid = view.getByTestId("empty").element()
    expect(getComputedStyle(grid).gridTemplateRows).toBe("none")
    expect(
      queryAutoMarks(grid).map((m) => [m.dataset.point, m.dataset.arms]),
    ).toEqual([
      ["1:1", "rb"],
      ["2:1", "rbl"],
      ["3:1", "bl"],
      ["1:2", "tr"],
      ["2:2", "trl"],
      ["3:2", "tl"],
    ])
    await view.unmount()
  })

  it("moves responsive reservations on both sides of md with zero priority reads", async () => {
    const tracker = trackGridIntersectionsReads()
    try {
      const fixture = (width: number, n: number | null) => (
        <Grid
          data-testid="responsive"
          columns={2}
          rows={2}
          style={{ width, height: 200 }}
        >
          {n !== null && (
            <GridMark
              className="hidden"
              x={{ base: n, md: "end" }}
              y={{ base: n, md: n, lg: 3 }}
            />
          )}
          <GridIntersections />
        </Grid>
      )
      const view = await render(fixture(320, 1))
      const grid = view.getByTestId("responsive").element()
      const expectReserved = async (point: string | null) => {
        await tracker.waitFrames(4)
        expect(queryAutoMarks(grid)).toHaveLength(point ? 8 : 9)
        if (point)
          expect(grid.querySelector('[data-point="' + point + '"]')).toBeNull()
      }
      const priority = async (
        width: number,
        n: number | null,
        point: string | null,
      ) => {
        tracker.reset()
        await view.rerender(fixture(width, n))
        await expectReserved(point)
        const snap = tracker.snapshot(grid)
        checkGridIntersections("PriorityGrid", "responsive", {
          priorityReads: snap.totalReads,
          priorityRecalculations: snap.rafExecuted,
          priorityNewObservers: snap.newObserversCreated,
        })
      }
      await expectReserved("1:1")
      await priority(320, 2, "2:2")
      await view.rerender(fixture(480, 2))
      await expectReserved("3:2")
      await priority(480, 1, "3:1")
      await priority(480, null, null)
      await priority(480, 2, "3:2")
      await view.rerender(fixture(320, 2))
      await expectReserved("2:2")
      await view.unmount()
    } finally {
      tracker.restore()
    }
  })

  it("suspends cuts in GridIntersections on grid-level and per-cell --grid-cut*: none and resolves responsive GridMark via live CSS", async () => {
    function CutAndResponsiveMarkHarness() {
      const [gridSuspend, setGridSuspend] = useState(false)
      const [cellSuspend, setCellSuspend] = useState(false)
      const [width, setWidth] = useState(360)

      return (
        <div className="p-4 space-y-4">
          <button
            type="button"
            data-testid="gi-toggle-grid-cut"
            onClick={() => setGridSuspend((v) => !v)}
          >
            GridCut
          </button>
          <button
            type="button"
            data-testid="gi-toggle-cell-cut"
            onClick={() => setCellSuspend((v) => !v)}
          >
            CellCut
          </button>
          <button
            type="button"
            data-testid="gi-set-wide"
            onClick={() => setWidth(520)}
          >
            Wide
          </button>
          <button
            type="button"
            data-testid="gi-set-narrow"
            onClick={() => setWidth(360)}
          >
            Narrow
          </button>

          {/* 3x2 grid with solid 2-col span at (1,1): clips top perimeter T (2,1) unless suspended by --grid-cut*: none */}
          <div style={{ width: "300px" }}>
            <Grid
              data-testid="gi-cut-grid"
              columns={3}
              rows={2}
              style={
                gridSuspend
                  ? ({ "--grid-cut": "none" } as React.CSSProperties)
                  : undefined
              }
            >
              <GridCell
                colStart={1}
                rowStart={1}
                colSpan={2}
                solid="vertical"
                style={
                  {
                    height: "48px",
                    ...(cellSuspend ? { "--grid-cut-vertical": "none" } : {}),
                  } as React.CSSProperties
                }
              >
                Span
              </GridCell>
              <GridCell style={{ height: "48px" }}>C3</GridCell>
              <GridCell style={{ height: "48px" }}>C4</GridCell>
              <GridCell style={{ height: "48px" }}>C5</GridCell>
              <GridCell style={{ height: "48px" }}>C6</GridCell>
              <GridIntersections finish="crosshair" />
            </Grid>
          </div>

          {/* Responsive GridMark reserving (2,2) below md and (4,2) at md+ without hardcoded px tables */}
          <div style={{ width: `${width}px` }}>
            <Grid data-testid="gi-resp-mark-grid" columns={3} rows={2}>
              {Array.from({ length: 6 }, (_, i) => (
                <GridCell key={i} style={{ height: "48px" }}>
                  M{i}
                </GridCell>
              ))}
              <GridMark x={{ base: 2, md: 4 }} y={2} finish="dots" />
              <GridIntersections finish="crosshair" />
            </Grid>
          </div>
        </div>
      )
    }

    const view = await render(<CutAndResponsiveMarkHarness />)
    await nextFrames(4)

    const cutGrid = view.getByTestId("gi-cut-grid").element()
    const respGrid = view.getByTestId("gi-resp-mark-grid").element()
    const pointsOf = (grid: Element) =>
      queryAutoMarks(grid).map((m) => m.getAttribute("data-point"))

    // Active solid cut clips vertical guide at colLine=2 in row 1 -> point "2:1" absent (11 marks)
    expect(pointsOf(cutGrid)).not.toContain("2:1")
    expect(queryAutoMarks(cutGrid)).toHaveLength(11)

    // Grid-level --grid-cut: none suspends cut -> point "2:1" restored (12 marks)
    await view.getByTestId("gi-toggle-grid-cut").click()
    await nextFrames(4)
    expect(pointsOf(cutGrid)).toContain("2:1")
    expect(queryAutoMarks(cutGrid)).toHaveLength(12)

    // Turn grid-level suspension off -> back to 11 marks
    await view.getByTestId("gi-toggle-grid-cut").click()
    await nextFrames(4)
    expect(pointsOf(cutGrid)).not.toContain("2:1")
    expect(queryAutoMarks(cutGrid)).toHaveLength(11)

    // Per-cell --grid-cut-vertical: none suspends cut on that cell -> point "2:1" restored (12 marks)
    await view.getByTestId("gi-toggle-cell-cut").click()
    await nextFrames(4)
    expect(pointsOf(cutGrid)).toContain("2:1")
    expect(queryAutoMarks(cutGrid)).toHaveLength(12)

    // Responsive GridMark: below md (360px) reserves "2:2", leaves "4:2" automatic
    expect(pointsOf(respGrid)).not.toContain("2:2")
    expect(pointsOf(respGrid)).toContain("4:2")

    // Widen to 520px (>= md 448px): reserves "4:2", restores automatic mark at "2:2"
    await view.getByTestId("gi-set-wide").click()
    await nextFrames(4)
    expect(pointsOf(respGrid)).toContain("2:2")
    expect(pointsOf(respGrid)).not.toContain("4:2")

    // Return to 360px: restores reservation at "2:2"
    await view.getByTestId("gi-set-narrow").click()
    await nextFrames(4)
    expect(pointsOf(respGrid)).not.toContain("2:2")
    expect(pointsOf(respGrid)).toContain("4:2")
  })
})
