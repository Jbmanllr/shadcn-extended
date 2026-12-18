import { useState, type CSSProperties } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

import { Container } from "@/components/ui/shadcn-extended/container"
import { CornerMarks } from "@/components/ui/shadcn-extended/corner-marks"
import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
import { Section } from "@/components/ui/shadcn-extended/section"

import containerManifest from "../../../registry/shadcn/ui/layout/container.manifest.json"
import cornerMarksManifest from "../../../registry/shadcn/ui/layout/corner-marks.manifest.json"
import gridManifest from "../../../registry/shadcn/ui/layout/grid/grid.manifest.json"
import patternsManifest from "../../../registry/shadcn/styles/patterns.manifest.json"
import sectionManifest from "../../../registry/shadcn/ui/layout/section.manifest.json"
import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"
import {
  cornerMarkLimits,
  gridRenderLimits,
  pageEdgeLimits,
} from "../../../scripts/quality/limits"
import { runAxe } from "../../setup/axe"
import { nextFrames, resetEmulation } from "../../setup/browser-helpers"
import { createLayoutRuntimeCounter } from "../../setup/layout-runtime-counter"

afterEach(async () => {
  document.documentElement.classList.remove("dark")
  document.documentElement.dir = ""
  await resetEmulation()
})

function buildScriptsDisabledCoveSrcDoc(): string {
  const markup = renderToStaticMarkup(
    <div>
      <Section id="ssr-sec-1" as="div" rules="top">
        <Container id="ssr-con-1" rails cornerMarks="crosshair">
          <Grid id="ssr-grid-75" columns={12} frame={false}>
            <GridCell colSpan={7} style={{ height: "48px" }}>
              Project
            </GridCell>
            <GridCell colSpan={5} style={{ height: "48px" }}>
              Preview
            </GridCell>
            <GridMark id="ssr-cove-m1" x={8} y="end" />
          </Grid>
        </Container>
      </Section>
      <Section id="ssr-sec-2" as="div" rules="top">
        <Container id="ssr-con-2" rails>
          <Grid id="ssr-grid-444" columns={12} frame={false}>
            <GridCell colSpan={4} style={{ height: "48px" }}>
              One
            </GridCell>
            <GridCell colSpan={4} style={{ height: "48px" }}>
              Two
            </GridCell>
            <GridCell colSpan={4} style={{ height: "48px" }}>
              Three
            </GridCell>
            <GridMark id="ssr-cove-m2" x={5} y="start" />
            <GridMark id="ssr-cove-m3" x={9} y="start" />
          </Grid>
        </Container>
      </Section>
    </div>,
  )

  const css = [
    serializeManifestCssTree(patternsManifest.css as Record<string, unknown>),
    serializeManifestCssTree(
      cornerMarksManifest.css as Record<string, unknown>,
    ),
    serializeManifestCssTree(sectionManifest.css as Record<string, unknown>),
    serializeManifestCssTree(containerManifest.css as Record<string, unknown>),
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
    --border: rgba(15, 23, 42, 0.25);
  }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 16px; background: var(--background); color: var(--foreground); }
  ${css}
</style>
</head>
<body>
  <script>window.__COVE_SCRIPT_RAN = true;</script>
  ${markup}
</body>
</html>`
}

describe("Page composition and Cove browser runtime", () => {
  it("composes optional Section, Container, and Grid edges, keeps 448px query width at 0/1/4px strokes, and clears outward marks", async () => {
    function EdgeCompositionHarness() {
      const [rails, setRails] = useState(true)
      const [rules, setRules] = useState(true)
      const [strokeWidth, setStrokeWidth] = useState("1px")

      return (
        <div
          className="px-4 py-6"
          style={
            {
              "--section-rule-width": strokeWidth,
              "--rail-width": strokeWidth,
              "--frame-width": strokeWidth,
              "--section-rule-color": "rgba(15, 23, 42, 0.35)",
              "--rail-color": "rgba(15, 23, 42, 0.35)",
              "--frame-color": "rgba(15, 23, 42, 0.35)",
            } as CSSProperties
          }
        >
          <button
            type="button"
            data-testid="toggle-rails"
            onClick={() => setRails((v) => !v)}
          >
            Rails
          </button>
          <button
            type="button"
            data-testid="toggle-rules"
            onClick={() => setRules((v) => !v)}
          >
            Rules
          </button>
          <button
            type="button"
            data-testid="stroke-0"
            onClick={() => setStrokeWidth("0px")}
          >
            0px
          </button>
          <button
            type="button"
            data-testid="stroke-4"
            onClick={() => setStrokeWidth("4px")}
          >
            4px
          </button>

          {/* 448px host: flush frame={false} between Section rules and Container rails */}
          <div style={{ width: "448px", marginTop: "12px" }}>
            <Section data-testid="flush-section" as="div" rules={rules}>
              <Container data-testid="flush-container" rails={rails}>
                <Grid data-testid="flush-grid" columns={3} frame={false}>
                  <GridCell className="bg-card p-3">A</GridCell>
                  <GridCell className="bg-card p-3">B</GridCell>
                  <GridCell className="bg-card p-3">C</GridCell>
                </Grid>
              </Container>
            </Section>
          </div>

          {/* Horizontal frame between rails; vertical frame between rules; full frame inset */}
          <div style={{ width: "448px", marginTop: "16px" }}>
            <Container rails>
              <Grid data-testid="horiz-grid" columns={3} frame="horizontal">
                <GridCell className="bg-card p-2">H1</GridCell>
                <GridCell className="bg-card p-2">H2</GridCell>
                <GridCell className="bg-card p-2">H3</GridCell>
              </Grid>
            </Container>
          </div>

          <div style={{ width: "448px", marginTop: "16px" }}>
            <Section as="div" rules="top">
              <Grid data-testid="vert-grid" columns={3} frame="vertical">
                <GridCell className="bg-card p-2">V1</GridCell>
                <GridCell className="bg-card p-2">V2</GridCell>
                <GridCell className="bg-card p-2">V3</GridCell>
              </Grid>
            </Section>
          </div>

          <div style={{ width: "448px", marginTop: "16px" }}>
            <Section as="div" rules>
              <Container rails className="px-4 py-0">
                <Grid data-testid="inset-grid" columns={2}>
                  <GridCell className="bg-card p-2">I1</GridCell>
                  <GridCell className="bg-card p-2">I2</GridCell>
                </Grid>
              </Container>
            </Section>
          </div>

          {/* Outward marks clearance at narrow 320px host with reserved room */}
          <div
            data-testid="viewport-edge-box"
            style={{ width: "320px", paddingInline: "16px", marginTop: "16px" }}
          >
            <Grid columns={2} cornerMarks="crop">
              <GridCell className="p-2">Left</GridCell>
              <GridCell className="p-2">Right</GridCell>
            </Grid>
          </div>
        </div>
      )
    }

    const screen = await render(<EdgeCompositionHarness />)
    await nextFrames(2)

    const flushGrid = screen.getByTestId("flush-grid").element()
    expect(flushGrid.getAttribute("data-frame")).toBeNull()
    expect(flushGrid.getBoundingClientRect().width).toBeCloseTo(448, 1)

    // Toggling parent rails/rules leaves Grid's frame setting unchanged
    await userEvent.click(screen.getByTestId("toggle-rails"))
    await userEvent.click(screen.getByTestId("toggle-rules"))
    await nextFrames(1)
    expect(flushGrid.getAttribute("data-frame")).toBeNull()
    await userEvent.click(screen.getByTestId("toggle-rails"))
    await userEvent.click(screen.getByTestId("toggle-rules"))

    // 0px, 1px, and 4px strokes preserve the exact 448px query width
    await userEvent.click(screen.getByTestId("stroke-0"))
    await nextFrames(1)
    expect(flushGrid.getBoundingClientRect().width).toBeCloseTo(448, 1)

    await userEvent.click(screen.getByTestId("stroke-4"))
    await nextFrames(1)
    expect(flushGrid.getBoundingClientRect().width).toBeCloseTo(448, 1)

    // Partial & full frame attributes stay independent of neighbors
    expect(
      screen.getByTestId("horiz-grid").element().getAttribute("data-frame"),
    ).toBe("horizontal")
    expect(
      screen.getByTestId("vert-grid").element().getAttribute("data-frame"),
    ).toBe("vertical")
    expect(
      screen.getByTestId("inset-grid").element().getAttribute("data-frame"),
    ).toBe("all")

    // Outward crop marks with reserved side room add zero horizontal overflow at 320px
    const edgeBox = screen.getByTestId("viewport-edge-box").element()
    expect(edgeBox.scrollWidth).toBe(edgeBox.clientWidth)
  })

  it("compares 6-column single grid (2/3/1 spans of 3/2/6) against independent frameless bands under ordinary parent sides and bottom with a text-only band", async () => {
    function BandsHarness() {
      const [showMiddleBand, setShowMiddleBand] = useState(true)

      return (
        <div className="p-8">
          <button
            type="button"
            data-testid="toggle-middle"
            onClick={() => setShowMiddleBand((v) => !v)}
          >
            Toggle middle
          </button>

          {/* 6-column single grid: rows of 2 (span 3), 3 (span 2), 1 (span 6) */}
          <div style={{ width: "480px", marginTop: "12px" }}>
            <Grid data-testid="six-col-grid" columns={6} rows={3}>
              <GridCell colStart={1} rowStart={1} colSpan={3} className="p-3">
                Row 1 A
              </GridCell>
              <GridCell colStart={4} rowStart={1} colSpan={3} className="p-3">
                Row 1 B
              </GridCell>
              <GridCell colStart={1} rowStart={2} colSpan={2} className="p-3">
                Row 2 A
              </GridCell>
              <GridCell colStart={3} rowStart={2} colSpan={2} className="p-3">
                Row 2 B
              </GridCell>
              <GridCell colStart={5} rowStart={2} colSpan={2} className="p-3">
                Row 2 C
              </GridCell>
              <GridCell colStart={1} rowStart={3} colSpan={6} className="p-3">
                Row 3 Full
              </GridCell>
            </Grid>
          </div>

          {/* Independent frameless bands under ordinary parent sides & bottom */}
          <div
            data-testid="ordinary-parent"
            className="mt-6 border-x border-b border-border"
            style={{ width: "480px" }}
          >
            <Section as="div" rules="top">
              <Grid data-testid="band-top" columns={2} frame={false}>
                <GridCell className="bg-card p-3">Top A</GridCell>
                <GridCell className="bg-card p-3">Top B</GridCell>
                <GridMark data-testid="join-mark" x={2} y="end" />
              </Grid>
            </Section>

            {showMiddleBand ? (
              <Section data-testid="band-middle-sec" as="div" rules="top">
                <Grid data-testid="band-middle" columns={3} frame={false}>
                  <GridCell className="bg-card p-3">Mid A</GridCell>
                  <GridCell className="bg-card p-3">Mid B</GridCell>
                  <GridCell className="bg-card p-3">Mid C</GridCell>
                </Grid>
              </Section>
            ) : null}

            <Section data-testid="band-text" as="div" rules="top">
              <p className="bg-card p-3 text-sm">
                Text-only band with no Grid or placeholder cells.
              </p>
            </Section>
          </div>
        </div>
      )
    }

    const screen = await render(<BandsHarness />)
    await nextFrames(2)

    const sixCol = screen.getByTestId("six-col-grid").element()
    expect(sixCol.querySelectorAll('[data-slot="grid-cell"]').length).toBe(6)

    const parent = screen.getByTestId("ordinary-parent").element()
    expect(parent.querySelectorAll('[data-slot="section"]').length).toBe(3)

    // Join mark sits at z-index >= 4 above opaque neighbor without stacking-context trap
    const joinMark = screen.getByTestId("join-mark").element()
    expect(Number(getComputedStyle(joinMark).zIndex)).toBeGreaterThanOrEqual(4)
    expect(
      getComputedStyle(screen.getByTestId("band-top").element()).zIndex,
    ).toBe("auto")

    // Remove middle Grid: 2 bands remain, 1 top separator per remaining band, join mark intact
    await userEvent.click(screen.getByTestId("toggle-middle"))
    await nextFrames(1)
    expect(parent.querySelectorAll('[data-slot="section"]').length).toBe(2)
    expect(parent.querySelector('[data-testid="band-middle"]')).toBeNull()
    expect(joinMark.getBoundingClientRect().width).toBeGreaterThan(0)
  })

  it("renders Cove 7/5, 4/4/4, and 2/8/2 bands with collapsing patterned sides, 3 interior + 2 rail marks, rail modes, and 74rem caps", async () => {
    function CoveHarness() {
      const [railsMode, setRailsMode] = useState<
        "continuous" | "interrupted" | "hidden"
      >("continuous")
      const [showRailMarks, setShowRailMarks] = useState(true)
      const [narrowForm, setNarrowForm] = useState(false)

      const railsOn = railsMode !== "hidden"
      const spacerRails = railsMode === "continuous"

      return (
        <div className="p-6">
          <button
            type="button"
            data-testid="rails-interrupted"
            onClick={() => setRailsMode("interrupted")}
          >
            Interrupted
          </button>
          <button
            type="button"
            data-testid="rails-hidden"
            onClick={() => setRailsMode("hidden")}
          >
            Hidden
          </button>
          <button
            type="button"
            data-testid="toggle-rail-marks"
            onClick={() => setShowRailMarks((v) => !v)}
          >
            Rail marks
          </button>
          <button
            type="button"
            data-testid="toggle-narrow-form"
            onClick={() => setNarrowForm((v) => !v)}
          >
            Narrow form
          </button>

          <div data-testid="cove-root">
            {/* Band 1: 7/5 project split */}
            <Section as="div" rules="top">
              <Container
                data-testid="cove-c1"
                rails={railsOn}
                cornerMarks={showRailMarks ? "crosshair" : "none"}
              >
                <Grid columns={12} frame={false}>
                  <GridCell colSpan={7} className="p-4">
                    Project 7
                  </GridCell>
                  <GridCell colSpan={5} className="p-4">
                    Preview 5
                  </GridCell>
                  <GridMark data-testid="cove-m-75" x={8} y="end" />
                </Grid>
              </Container>
            </Section>

            {/* Band 2: 4/4/4 summary split — owns 2 interior marks at first join */}
            <Section as="div" rules="top">
              <Container data-testid="cove-c2" rails={railsOn}>
                <Grid columns={12} frame={false}>
                  <GridCell colSpan={4} className="p-4">
                    Summary A
                  </GridCell>
                  <GridCell colSpan={4} className="p-4">
                    Summary B
                  </GridCell>
                  <GridCell colSpan={4} className="p-4">
                    Summary C
                  </GridCell>
                  <GridMark data-testid="cove-m-4a" x={5} y="start" />
                  <GridMark data-testid="cove-m-4b" x={9} y="start" />
                </Grid>
              </Container>
            </Section>

            {/* Patterned spacer with continuous vs interrupted rails */}
            <Section as="div" rules="top">
              <Container
                data-testid="cove-spacer"
                rails={spacerRails}
                className="pattern-hatched h-8"
              />
            </Section>

            {/* Full-width frameless feature band */}
            <Section data-testid="cove-feature" as="div" rules="top">
              <div className="bg-muted/40 p-4">Frameless feature</div>
            </Section>

            {/* Narrower centered text without Grid */}
            <Section as="div" rules="top">
              <Container rails={railsOn} className="py-4">
                <p
                  data-testid="cove-narrow-text"
                  className="mx-auto max-w-md text-sm"
                >
                  Centered editorial text without a Grid.
                </p>
              </Container>
            </Section>

            {/* Band 3: 2/8/2 form with patterned sides collapsing at narrow widths */}
            <Section as="div" rules>
              <Container rails={railsOn}>
                <Grid
                  data-testid="cove-form-grid"
                  columns={narrowForm ? 1 : 12}
                  frame={false}
                >
                  {narrowForm ? null : (
                    <GridCell
                      data-testid="cove-side-start"
                      colSpan={2}
                      pattern="hatched"
                    />
                  )}
                  <GridCell colSpan={narrowForm ? 1 : 8} className="p-4">
                    Form content
                  </GridCell>
                  {narrowForm ? null : (
                    <GridCell
                      data-testid="cove-side-end"
                      colSpan={2}
                      pattern="hatched"
                    />
                  )}
                </Grid>
              </Container>
            </Section>
          </div>

          {/* 74rem ancestor --layout-max-width cap vs stock 80rem --container-7xl */}
          <div style={{ width: "1400px", marginTop: "24px" }}>
            <div style={{ "--layout-max-width": "74rem" } as CSSProperties}>
              <Container data-testid="cap-74rem">Ancestor 74rem</Container>
            </div>
            <Container data-testid="cap-stock-80rem">Stock 80rem</Container>
            <div style={{ "--container-7xl": "74rem" } as CSSProperties}>
              <Container data-testid="theme-74rem">Theme 74rem</Container>
            </div>
          </div>
        </div>
      )
    }

    const screen = await render(<CoveHarness />)
    await nextFrames(2)

    const root = screen.getByTestId("cove-root").element()
    // At first join: 3 distinct interior marks (x=8, x=5, x=9) + 1 Container owning rail corner marks
    expect(root.querySelectorAll('[data-slot="grid-mark"]').length).toBe(3)
    expect(
      screen
        .getByTestId("cove-c1")
        .element()
        .querySelectorAll('[data-slot="corner-marks"]').length,
    ).toBe(1)
    expect(
      screen.getByTestId("cove-spacer").element().getAttribute("data-rails"),
    ).toBe("start end")

    // Switch to interrupted rails: spacer drops rails while band 1 keeps independently requested cornerMarks
    await userEvent.click(screen.getByTestId("rails-interrupted"))
    await nextFrames(1)
    expect(
      screen.getByTestId("cove-spacer").element().getAttribute("data-rails"),
    ).toBeNull()

    // Hide rails: rail marks stay until explicitly toggled
    await userEvent.click(screen.getByTestId("rails-hidden"))
    await nextFrames(1)
    expect(
      screen
        .getByTestId("cove-c1")
        .element()
        .querySelectorAll('[data-slot="corner-marks"]').length,
    ).toBe(1)

    // Explicitly toggle rail marks off
    await userEvent.click(screen.getByTestId("toggle-rail-marks"))
    await nextFrames(1)
    expect(
      screen
        .getByTestId("cove-c1")
        .element()
        .querySelectorAll('[data-slot="corner-marks"]').length,
    ).toBe(0)

    // Collapse patterned sides on narrow form layout
    await userEvent.click(screen.getByTestId("toggle-narrow-form"))
    await nextFrames(1)
    expect(root.querySelector('[data-testid="cove-side-start"]')).toBeNull()
    expect(root.querySelector('[data-testid="cove-side-end"]')).toBeNull()

    // 74rem ancestor --layout-max-width leaves stock 80rem --container-7xl intact; 74rem theme moves Container
    const cap74 = screen
      .getByTestId("cap-74rem")
      .element()
      .getBoundingClientRect().width
    const cap80 = screen
      .getByTestId("cap-stock-80rem")
      .element()
      .getBoundingClientRect().width
    const theme74 = screen
      .getByTestId("theme-74rem")
      .element()
      .getBoundingClientRect().width
    expect(cap74).toBeCloseTo(74 * 16, 0)
    expect(cap80).toBeCloseTo(80 * 16, 0)
    expect(theme74).toBeCloseTo(74 * 16, 0)
  })

  it("enforces 3-host page edge and ADR-0035 corner runtime budgets (zero reads, observers, subscriptions) with scripts-disabled parity", async () => {
    const counter = createLayoutRuntimeCounter()
    try {
      function ThreeHostBudgetHarness() {
        const [width, setWidth] = useState(448)
        const [color, setColor] = useState("rgb(15, 23, 42)")

        return (
          <main
            style={
              { width: `${width}px`, "--mark-color": color } as CSSProperties
            }
          >
            <button
              type="button"
              data-testid="resize-step"
              onClick={() => setWidth((w) => (w === 448 ? 380 : 448))}
            >
              Resize
            </button>
            <button
              type="button"
              data-testid="color-step"
              onClick={() =>
                setColor((c) =>
                  c === "rgb(15, 23, 42)"
                    ? "rgb(37, 99, 235)"
                    : "rgb(15, 23, 42)",
                )
              }
            >
              Color
            </button>

            <div className="relative p-2">
              Box 1<CornerMarks finish="crosshair" />
            </div>
            <div className="relative p-2">
              Box 2<CornerMarks finish="dots" />
            </div>
            <div className="relative p-2">
              Box 3<CornerMarks finish="crop" />
            </div>

            <Section as="div" rules>
              <Container rails cornerMarks="crosshair">
                <Grid columns={3} frame={false} cornerMarks="dots">
                  <GridCell>A</GridCell>
                  <GridCell>B</GridCell>
                  <GridCell>C</GridCell>
                </Grid>
              </Container>
            </Section>
            <Section as="div" rules="top">
              <Container rails="start" cornerMarks="brackets">
                <Grid columns={2} frame="horizontal" cornerMarks="crop">
                  <GridCell>D</GridCell>
                  <GridCell>E</GridCell>
                </Grid>
              </Container>
            </Section>
            <Section as="div" rules="bottom">
              <Container rails="end" cornerMarks="extend">
                <Grid columns={2} frame="vertical" cornerMarks="crosshair">
                  <GridCell>F</GridCell>
                  <GridCell>G</GridCell>
                </Grid>
              </Container>
            </Section>
          </main>
        )
      }

      const screen = await render(<ThreeHostBudgetHarness />)
      await nextFrames(2)

      await userEvent.click(screen.getByTestId("color-step"))
      await userEvent.click(screen.getByTestId("resize-step"))
      await userEvent.click(screen.getByTestId("resize-step"))
      await nextFrames(2)

      const runtimeCounts = counter.snapshot()
      expect(runtimeCounts).toEqual({
        geometryReads: pageEdgeLimits.PE3,
        observers: pageEdgeLimits.PE3,
        subscriptions: pageEdgeLimits.PE3,
      })
      expect(runtimeCounts).toEqual({
        geometryReads: cornerMarkLimits.CM4,
        observers: cornerMarkLimits.CM4,
        subscriptions: cornerMarkLimits.CM4,
      })
      expect(runtimeCounts).toEqual({
        geometryReads: gridRenderLimits.GR15,
        observers: gridRenderLimits.GR15,
        subscriptions: gridRenderLimits.GR15,
      })

      // Negative control
      screen.getByTestId("resize-step").element().getBoundingClientRect()
      expect(counter.snapshot().geometryReads).toBeGreaterThanOrEqual(
        pageEdgeLimits.PE3 + 1,
      )

      // Scripts-disabled Cove srcDoc parity & axe check
      const axeResults = await counter.whilePaused(() => runAxe(document.body))
      expect(axeResults.violations).toEqual([])

      const iframe = document.createElement("iframe")
      iframe.setAttribute("sandbox", "allow-same-origin")
      iframe.style.width = "640px"
      iframe.style.height = "260px"
      document.body.appendChild(iframe)
      try {
        await new Promise<void>((resolve) => {
          iframe.addEventListener("load", () => resolve(), { once: true })
          iframe.srcdoc = buildScriptsDisabledCoveSrcDoc()
        })
        const doc = iframe.contentDocument!
        const win = iframe.contentWindow as Window & {
          __COVE_SCRIPT_RAN?: boolean
        }
        expect(win.__COVE_SCRIPT_RAN).toBeUndefined()
        expect(
          doc.getElementById("ssr-cove-m1")!.getBoundingClientRect().width,
        ).toBeGreaterThan(0)
        expect(
          doc.getElementById("ssr-cove-m2")!.getBoundingClientRect().width,
        ).toBeGreaterThan(0)
        expect(
          doc.getElementById("ssr-cove-m3")!.getBoundingClientRect().width,
        ).toBeGreaterThan(0)
      } finally {
        iframe.remove()
      }
    } finally {
      counter.restore()
    }
  })
})
