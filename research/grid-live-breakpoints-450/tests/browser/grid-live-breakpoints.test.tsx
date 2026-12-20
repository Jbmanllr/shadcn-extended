import { useState, type CSSProperties } from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  GRID_BREAKPOINTS,
  Grid,
  GridCell,
  GridMark,
  type GridBreakpointClasses,
} from "@/components/ui/shadcn-extended/grid"
import { GridIntersections } from "@/components/ui/shadcn-extended/grid-intersections"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import { useBreakpointTier } from "@/hooks/use-responsive-surface"

import cornerMarksManifest from "../../../../registry/shadcn/ui/layout/corner-marks.manifest.json"
import gridManifest from "../../../../registry/shadcn/ui/layout/grid/grid.manifest.json"
import patternsManifest from "../../../../registry/shadcn/styles/patterns.manifest.json"
import { serializeManifestCssTree } from "../../../../scripts/lib/css-syntax.mjs"
import {
  nextFrames,
  resetEmulation,
} from "../../../../tests/setup/browser-helpers"
import { checkGridIntersections } from "../../../../tests/setup/layout/grid-intersections-budget"
import { trackGridIntersectionsReads } from "../../../../tests/setup/layout/grid-intersections-reads"
import { createLayoutRuntimeCounter } from "../../../../tests/setup/layout/runtime-counter"
import {
  buildScriptsDisabledSrcDoc,
  withScriptsDisabledIframe,
} from "../../../../tests/setup/layout/scripts-disabled"

import {
  GridBreakpointScope,
  useGridBreakpointScope,
  type GridBreakpointScopeProps,
} from "../../prototypes/grid-breakpoint-scope"
import { ResponsiveProviderGridBridge } from "../../prototypes/responsive-provider-grid-bridge"
import {
  JsGridBreakpointScope,
  getJsResolverMetrics,
} from "../../prototypes/js-resolver-scope"
import {
  generateScopeCss,
  getActiveScopeRuleCount,
  getAdoptedScopeSheetCount,
  removeScopeRule,
  upsertScopeRule,
} from "../../prototypes/scope-engine"

type ViewportOverrideProp = GridBreakpointScopeProps["viewport"]
type ContainerOverrideProp = GridBreakpointScopeProps["container"]

afterEach(async () => {
  document.documentElement.classList.remove("dark")
  document.documentElement.dir = ""
  document.documentElement.style.fontSize = ""
  document.documentElement.style.removeProperty("--breakpoint-sm")
  document.documentElement.style.removeProperty("--breakpoint-md")
  document.documentElement.style.removeProperty("--breakpoint-lg")
  vi.restoreAllMocks()
  getJsResolverMetrics().reset()
  await page.viewport(1280, 800)
  await resetEmulation()
})

function countColumnTracks(el: Element): number {
  const gtc = getComputedStyle(el).gridTemplateColumns.trim()
  if (!gtc || gtc === "none") return 0
  return gtc.split(/\s+/).length
}

function countRowTracks(el: Element): number {
  const gtr = getComputedStyle(el).gridTemplateRows.trim()
  if (!gtr || gtr === "none") return 0
  return gtr.split(/\s+/).length
}

function visibleGuideHeightAtLine(
  grid: Element,
  axis: "vertical" | "horizontal",
  line: number,
): number {
  const guides = grid.querySelectorAll(
    `:scope > [data-slot="grid-guide"][data-axis="${axis}"][data-line="${line}"]`,
  )
  let total = 0
  for (const guide of guides) {
    const rect = guide.getBoundingClientRect()
    if (rect.width >= 0.5 && rect.height >= 0.5) {
      total += axis === "vertical" ? rect.height : rect.width
    }
  }
  return total
}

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

function getAutoMarkPoints(gridEl: Element): string[] {
  return queryAutoMarks(gridEl)
    .map((el) => el.getAttribute("data-point") ?? "")
    .filter(Boolean)
    .sort()
}

function getMarkOffsetInGrid(
  gridEl: Element,
  markEl: Element,
): { readonly x: number; readonly y: number } {
  const gridRect = gridEl.getBoundingClientRect()
  const markRect = markEl.getBoundingClientRect()
  return {
    x: markRect.left + markRect.width / 2 - gridRect.left,
    y: markRect.top + markRect.height / 2 - gridRect.top,
  }
}

function requireHtmlInput(el: Element): HTMLInputElement {
  if (!(el instanceof HTMLInputElement)) {
    throw new Error(
      `Expected HTMLInputElement, got <${el.tagName.toLowerCase()}>`,
    )
  }
  return el
}

function assertInputPreserved(
  inputEl: HTMLInputElement,
  expectedValue: string,
  expectedStart: number,
  expectedEnd: number,
  currentEl: Element,
): void {
  expect(currentEl).toBe(inputEl)
  expect(inputEl.value).toBe(expectedValue)
  expect(document.activeElement).toBe(inputEl)
  expect(inputEl.selectionStart).toBe(expectedStart)
  expect(inputEl.selectionEnd).toBe(expectedEnd)
}

const CUSTOM_CARD_BREAKPOINT_CLASSES: GridBreakpointClasses = {
  columns: "@card/grid-space:[--_grid-cols:var(--_gc-card)]",
  rows: "@card/grid-space:[--_grid-rows:var(--_gr-card)]",
  colStart:
    "@card/grid-space:[--_c-start-cq:var(--_cs-card)] @card/grid-space:[--_c-start-num-cq:var(--_csn-card)]",
  rowStart: "@card/grid-space:[--_r-start-cq:var(--_rs-card)]",
  colSpan: "@card/grid-space:[--_c-span-cq:var(--_cp-card)]",
  rowSpan: "@card/grid-space:[--_r-span-cq:var(--_rp-card)]",
  unitCell: "@card/grid-space:[--_sq-a-cq:var(--_sqa-cq-card)]",
  cutV: "@card/grid-space:[--_cut-v:var(--_cv-card)] @card/grid-space:[--_cut-v-tier:var(--_cvt-card)]",
  cutH: "@card/grid-space:[--_cut-h:var(--_ch-card)] @card/grid-space:[--_cut-h-tier:var(--_cht-card)]",
  markX:
    "@card/grid-space:[--_mxc-cq:var(--_mxc-c-card)] @card/grid-space:[--_mxk-cq:var(--_mxk-c-card)]",
  markY:
    "@card/grid-space:[--_myc-cq:var(--_myc-c-card)] @card/grid-space:[--_myk-cq:var(--_myk-c-card)]",
}

const CUSTOM_HOST_BREAKPOINT_TABLE = {
  viewport: GRID_BREAKPOINTS.viewport,
  container: {
    "3xs": GRID_BREAKPOINTS.container["3xs"],
    "2xs": GRID_BREAKPOINTS.container["2xs"],
    xs: GRID_BREAKPOINTS.container.xs,
    card: CUSTOM_CARD_BREAKPOINT_CLASSES,
    sm: GRID_BREAKPOINTS.container.sm,
    md: GRID_BREAKPOINTS.container.md,
    lg: GRID_BREAKPOINTS.container.lg,
    xl: GRID_BREAKPOINTS.container.xl,
    "2xl": GRID_BREAKPOINTS.container["2xl"],
    "3xl": GRID_BREAKPOINTS.container["3xl"],
    "4xl": GRID_BREAKPOINTS.container["4xl"],
    "5xl": GRID_BREAKPOINTS.container["5xl"],
    "6xl": GRID_BREAKPOINTS.container["6xl"],
    "7xl": GRID_BREAKPOINTS.container["7xl"],
  },
} as const satisfies Readonly<
  Record<
    "container" | "viewport",
    Readonly<Record<string, GridBreakpointClasses>>
  >
>

interface DetachedStyleNode {
  readonly node: Element
  readonly parent: Node
  readonly nextSibling: ChildNode | null
}

function detachDocumentStylesheets(): DetachedStyleNode[] {
  const detached: DetachedStyleNode[] = []
  const candidates = Array.from(
    document.querySelectorAll('style, link[rel="stylesheet"]'),
  )
  for (const node of candidates) {
    const parent = node.parentNode
    if (!parent) continue
    detached.push({ node, parent, nextSibling: node.nextSibling })
    node.remove()
  }
  return detached
}

function restoreDocumentStylesheets(detached: readonly DetachedStyleNode[]) {
  for (let i = detached.length - 1; i >= 0; i -= 1) {
    const entry = detached[i]
    if (!entry) continue
    entry.parent.insertBefore(entry.node, entry.nextSibling)
  }
}

describe("Issue #450 — Live breakpoint overrides for Grid (Chromium + WebKit proofs)", () => {
  it("Proof 1: neutralizes host md at fixed 790px without dropping to base, cascades base/sm/md/lg, preserves input identity/focus/selection, and compares Mechanism A vs B", async () => {
    await page.viewport(790, 800)
    await nextFrames(2)

    function MultiTierPreviewGrid({
      prefix,
      withInput,
    }: {
      readonly prefix: string
      readonly withInput?: boolean
    }) {
      return (
        <div style={{ width: "240px" }}>
          <Grid
            data-testid={`${prefix}-grid`}
            responsive="viewport"
            columns={{ base: 1, sm: 2, md: 3, lg: 4 }}
            rows={{ base: 3, sm: 2, md: 2, lg: 2 }}
            className="grid-square"
          >
            <GridCell
              data-testid={`${prefix}-hero`}
              solid
              colStart={{ base: 1, sm: 1, md: 1, lg: 2 }}
              rowStart={{ base: 1, sm: 1, md: 1, lg: 1 }}
              colSpan={{ base: 1, sm: 1, md: 2, lg: 2 }}
              rowSpan={{ base: 1, sm: 1, md: 2, lg: 1 }}
              className="p-1"
            >
              {withInput ? (
                <input
                  data-testid="preview-1-input"
                  aria-label="Preview 1 field"
                  defaultValue="Draft"
                  className="w-full text-xs"
                />
              ) : (
                <span>Hero</span>
              )}
            </GridCell>
            <GridCell data-testid={`${prefix}-unit`}>Unit</GridCell>
            <GridCell data-testid={`${prefix}-c3`}>C3</GridCell>
            <GridMark
              data-testid={`${prefix}-mark`}
              x={{ base: 1, sm: 2, md: 3, lg: 4 }}
              y={{ base: 1, sm: 2, md: 2, lg: 2 }}
              finish="dots"
            />
            <GridIntersections finish="crosshair" />
          </Grid>
        </div>
      )
    }

    function Proof1Harness() {
      const [override, setOverride] = useState<ViewportOverrideProp>(undefined)

      return (
        <div className="p-4 space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              data-testid="set-md-816"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOverride({ md: "816px" })}
            >
              md=816px
            </button>
            <button
              type="button"
              data-testid="set-md-850"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOverride({ md: "850px" })}
            >
              md=850px
            </button>
            <button
              type="button"
              data-testid="clear-override"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOverride(undefined)}
            >
              Clear
            </button>
          </div>

          <div className="flex gap-6 items-start">
            <GridBreakpointScope
              data-testid="preview-1-scope"
              viewport={override}
            >
              <MultiTierPreviewGrid prefix="preview-1" withInput />
            </GridBreakpointScope>
            <MultiTierPreviewGrid prefix="preview-2" />
          </div>
        </div>
      )
    }

    const view = await render(<Proof1Harness />)
    await nextFrames(4)

    const p1Grid = view.getByTestId("preview-1-grid").element()
    const p2Grid = view.getByTestId("preview-2-grid").element()
    const p1Hero = view.getByTestId("preview-1-hero").element()
    const p1Mark = view.getByTestId("preview-1-mark").element()
    const inputEl = requireHtmlInput(
      view.getByTestId("preview-1-input").element(),
    )

    // Initial state at 790px (host md = 768px): both grids at md (3 cols x 2 rows)
    expect(countColumnTracks(p1Grid)).toBe(3)
    expect(countRowTracks(p1Grid)).toBe(2)
    expect(countColumnTracks(p2Grid)).toBe(3)
    expect(p1Hero.getBoundingClientRect().width).toBeCloseTo(160, 0)
    expect(p1Hero.getBoundingClientRect().height).toBeCloseTo(160, 0)
    expect(getComputedStyle(p1Hero).getPropertyValue("--_sq-a").trim()).toBe(
      "auto",
    )
    // Solid 2x2 hero at (1,1) clips vertical line 2 completely across rows 1..3
    expect(visibleGuideHeightAtLine(p1Grid, "vertical", 2)).toBe(0)
    expect(visibleGuideHeightAtLine(p1Grid, "vertical", 3)).toBeGreaterThan(100)
    // Responsive GridMark at md = (3, 2) -> (160, 80)
    const initialMarkPos = getMarkOffsetInGrid(p1Grid, p1Mark)
    expect(initialMarkPos.x).toBeCloseTo(160, 1)
    expect(initialMarkPos.y).toBeCloseTo(80, 1)
    await expect
      .poll(() => {
        const pts = getAutoMarkPoints(p1Grid)
        return (
          pts.includes("4:1") && !pts.includes("2:2") && !pts.includes("3:2")
        )
      })
      .toBe(true)

    // Edit uncontrolled input, focus it, and set selection [1, 4]
    inputEl.focus()
    inputEl.value = "Edited"
    inputEl.setSelectionRange(1, 4)
    assertInputPreserved(
      inputEl,
      "Edited",
      1,
      4,
      view.getByTestId("preview-1-input").element(),
    )

    // 1. Toggle md -> 816px on Preview 1 ONLY at fixed 790px
    await userEvent.click(view.getByTestId("set-md-816"))
    await nextFrames(4)

    // Preview 1 drops to sm (2 cols x 2 rows, NOT base 1 col!), Preview 2 stays md (3 cols)
    expect(countColumnTracks(p1Grid)).toBe(2)
    expect(countRowTracks(p1Grid)).toBe(2)
    expect(countColumnTracks(p2Grid)).toBe(3)
    // Hero shrinks to 1x1 unitCell (120x120), --_sq-a flips back to "1"
    expect(p1Hero.getBoundingClientRect().width).toBeCloseTo(120, 0)
    expect(p1Hero.getBoundingClientRect().height).toBeCloseTo(120, 0)
    expect(getComputedStyle(p1Hero).getPropertyValue("--_sq-a").trim()).toBe(
      "1",
    )
    // Guide clipping lifts: vertical line 2 unclips across the 2-row grid (~240px)!
    expect(visibleGuideHeightAtLine(p1Grid, "vertical", 2)).toBeGreaterThan(200)
    // GridMark moves to sm = (2, 2) -> (120, 120)
    const smMarkPos = getMarkOffsetInGrid(p1Grid, p1Mark)
    expect(smMarkPos.x).toBeCloseTo(120, 1)
    expect(smMarkPos.y).toBeCloseTo(120, 1)
    // GridIntersections updates in lockstep: 4:1 gone, 2:2 reserved by mark, 3:2 active
    await expect
      .poll(() => {
        const pts = getAutoMarkPoints(p1Grid)
        return (
          pts.includes("3:2") && !pts.includes("4:1") && !pts.includes("2:2")
        )
      })
      .toBe(true)
    // Exact input DOM node, value, focus, and selection survive!
    assertInputPreserved(
      inputEl,
      "Edited",
      1,
      4,
      view.getByTestId("preview-1-input").element(),
    )

    // 2. Change override to md = 850px and resize across 600 -> 700 -> 860 -> 1100 -> 790
    await userEvent.click(view.getByTestId("set-md-850"))
    await nextFrames(3)
    expect(countColumnTracks(p1Grid)).toBe(2) // 790 < 850 -> sm

    await page.viewport(600, 800)
    await nextFrames(4)
    expect(countColumnTracks(p1Grid)).toBe(1) // base
    expect(countRowTracks(p1Grid)).toBe(3)
    expect(countColumnTracks(p2Grid)).toBe(1)
    expect(getMarkOffsetInGrid(p1Grid, p1Mark).x).toBeCloseTo(0, 1)
    assertInputPreserved(
      inputEl,
      "Edited",
      1,
      4,
      view.getByTestId("preview-1-input").element(),
    )

    await page.viewport(700, 800)
    await nextFrames(4)
    expect(countColumnTracks(p1Grid)).toBe(2) // sm
    expect(countColumnTracks(p2Grid)).toBe(2)
    assertInputPreserved(
      inputEl,
      "Edited",
      1,
      4,
      view.getByTestId("preview-1-input").element(),
    )

    await page.viewport(860, 800)
    await nextFrames(4)
    expect(countColumnTracks(p1Grid)).toBe(3) // md (>= 850px)
    expect(countColumnTracks(p2Grid)).toBe(3)
    expect(visibleGuideHeightAtLine(p1Grid, "vertical", 2)).toBe(0) // re-clipped at md
    assertInputPreserved(
      inputEl,
      "Edited",
      1,
      4,
      view.getByTestId("preview-1-input").element(),
    )

    await page.viewport(1100, 800)
    await nextFrames(4)
    // lg (1024px) STILL beats overridden md (850px)!
    expect(countColumnTracks(p1Grid)).toBe(4)
    expect(countColumnTracks(p2Grid)).toBe(4)
    // Hero colStart=2, colSpan=2, rowSpan=1 -> left = +60px, width = 120px, height = 60px (unitCell auto)
    const p1GridRectLg = p1Grid.getBoundingClientRect()
    const p1HeroRectLg = p1Hero.getBoundingClientRect()
    expect(p1HeroRectLg.left - p1GridRectLg.left).toBeCloseTo(60, 1)
    expect(p1HeroRectLg.width).toBeCloseTo(120, 1)
    expect(p1HeroRectLg.height).toBeCloseTo(60, 1)
    expect(getComputedStyle(p1Hero).getPropertyValue("--_sq-a").trim()).toBe(
      "auto",
    )
    // Vertical line 2 unclipped (full 120px), line 3 clipped over row 1 (~60px visible on row 2)
    expect(visibleGuideHeightAtLine(p1Grid, "vertical", 2)).toBeCloseTo(120, 0)
    expect(visibleGuideHeightAtLine(p1Grid, "vertical", 3)).toBeCloseTo(60, 0)
    expect(getMarkOffsetInGrid(p1Grid, p1Mark).x).toBeCloseTo(180, 1)
    await expect
      .poll(() => {
        const pts = getAutoMarkPoints(p1Grid)
        return pts.includes("5:1") && !pts.includes("4:2")
      })
      .toBe(true)
    assertInputPreserved(
      inputEl,
      "Edited",
      1,
      4,
      view.getByTestId("preview-1-input").element(),
    )

    // Resize back down to 790px (Preview 1 returns to sm, Preview 2 returns to md)
    await page.viewport(790, 800)
    await nextFrames(4)
    expect(countColumnTracks(p1Grid)).toBe(2)
    expect(countColumnTracks(p2Grid)).toBe(3)
    assertInputPreserved(
      inputEl,
      "Edited",
      1,
      4,
      view.getByTestId("preview-1-input").element(),
    )

    // 3. Clear override -> Preview 1 immediately restores md (3 cols) with input intact
    await userEvent.click(view.getByTestId("clear-override"))
    await nextFrames(4)
    expect(countColumnTracks(p1Grid)).toBe(3)
    expect(countRowTracks(p1Grid)).toBe(2)
    expect(visibleGuideHeightAtLine(p1Grid, "vertical", 2)).toBe(0)
    expect(getMarkOffsetInGrid(p1Grid, p1Mark).x).toBeCloseTo(160, 1)
    await expect
      .poll(() => {
        const pts = getAutoMarkPoints(p1Grid)
        return (
          pts.includes("4:1") && !pts.includes("2:2") && !pts.includes("3:2")
        )
      })
      .toBe(true)
    assertInputPreserved(
      inputEl,
      "Edited",
      1,
      4,
      view.getByTestId("preview-1-input").element(),
    )

    await view.unmount()

    // 4. Mechanism B (JsGridBreakpointScope) sibling neutralization & metrics comparison at 790px
    getJsResolverMetrics().reset()
    function MechBProof1Harness() {
      const [override, setOverride] = useState<ViewportOverrideProp>(undefined)
      return (
        <div className="p-4 space-y-4">
          <button
            type="button"
            data-testid="mech-b-set-816"
            onClick={() => setOverride({ md: "816px" })}
          >
            Set 816
          </button>
          <button
            type="button"
            data-testid="mech-b-clear"
            onClick={() => setOverride(undefined)}
          >
            Clear
          </button>
          <JsGridBreakpointScope viewport={override}>
            <Grid
              data-testid="mech-b-p1"
              responsive="viewport"
              columns={{ base: 1, sm: 2, md: 3, lg: 4 }}
            >
              <GridCell>1</GridCell>
              <GridCell>2</GridCell>
              <GridCell>3</GridCell>
              <GridCell>4</GridCell>
            </Grid>
          </JsGridBreakpointScope>
          <Grid
            data-testid="mech-b-p2"
            responsive="viewport"
            columns={{ base: 1, sm: 2, md: 3, lg: 4 }}
          >
            <GridCell>1</GridCell>
            <GridCell>2</GridCell>
            <GridCell>3</GridCell>
            <GridCell>4</GridCell>
          </Grid>
        </div>
      )
    }

    const mechBView = await render(<MechBProof1Harness />)
    await nextFrames(3)
    const mechBP1 = mechBView.getByTestId("mech-b-p1").element()
    const mechBP2 = mechBView.getByTestId("mech-b-p2").element()
    expect(countColumnTracks(mechBP1)).toBe(3)
    expect(countColumnTracks(mechBP2)).toBe(3)

    await userEvent.click(mechBView.getByTestId("mech-b-set-816"))
    await nextFrames(3)
    expect(countColumnTracks(mechBP1)).toBe(2)
    expect(countColumnTracks(mechBP2)).toBe(3)

    const mechBMetrics = getJsResolverMetrics()
    expect(mechBMetrics.domPropertyWrites).toBeGreaterThan(0)
    expect(
      mechBMetrics.activeMatchMediaListeners +
        mechBMetrics.activeResizeObservers,
    ).toBeGreaterThan(0)

    await userEvent.click(mechBView.getByTestId("mech-b-clear"))
    await nextFrames(3)
    expect(countColumnTracks(mechBP1)).toBe(3)

    await mechBView.unmount()
    const afterMechB = getJsResolverMetrics()
    expect(afterMechB.activeMatchMediaListeners).toBe(0)
    expect(afterMechB.activeResizeObservers).toBe(0)
    expect(afterMechB.activeMutationObservers).toBe(0)
  })

  it("Proof 2: isolates nested donut scopes, keeps viewport and container modes independent, inherits partially, resets via null, and stays order-independent when outer mutates", async () => {
    await page.viewport(790, 800)
    await nextFrames(2)

    function NestedDonutHarness() {
      const [outerMd, setOuterMd] = useState("816px")
      const [cqWidth, setCqWidth] = useState(460)

      return (
        <div className="p-4 space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              data-testid="mutate-outer-840"
              onClick={() => setOuterMd("840px")}
            >
              Outer md=840px
            </button>
            <button
              type="button"
              data-testid="set-cq-460"
              onClick={() => setCqWidth(460)}
            >
              CQ 460
            </button>
            <button
              type="button"
              data-testid="set-cq-480"
              onClick={() => setCqWidth(480)}
            >
              CQ 480
            </button>
          </div>

          <GridBreakpointScope
            data-testid="outer-scope"
            viewport={{ sm: "600px", md: outerMd }}
            container={{ md: "30rem" }}
          >
            <Grid
              data-testid="outer-vp"
              responsive="viewport"
              columns={{ base: 1, sm: 2, md: 3 }}
            >
              <GridCell>O1</GridCell>
              <GridCell>O2</GridCell>
              <GridCell>O3</GridCell>
            </Grid>

            <div style={{ width: `${cqWidth}px` }}>
              <Grid data-testid="outer-cq" columns={{ base: 1, sm: 2, md: 3 }}>
                <GridCell>OC1</GridCell>
                <GridCell>OC2</GridCell>
                <GridCell>OC3</GridCell>
              </Grid>
            </div>

            {/* Child A: overrides md back to 768px while inheriting outer sm=600px & container md=30rem */}
            <GridBreakpointScope
              data-testid="child-a-scope"
              viewport={{ md: "768px" }}
            >
              <Grid
                data-testid="child-a-vp"
                responsive="viewport"
                columns={{ base: 1, sm: 2, md: 3 }}
              >
                <GridCell>A1</GridCell>
                <GridCell>A2</GridCell>
                <GridCell>A3</GridCell>
              </Grid>
              <div style={{ width: `${cqWidth}px` }}>
                <Grid
                  data-testid="child-a-cq"
                  columns={{ base: 1, sm: 2, md: 3 }}
                >
                  <GridCell>AC1</GridCell>
                  <GridCell>AC2</GridCell>
                  <GridCell>AC3</GridCell>
                </Grid>
              </div>
            </GridBreakpointScope>

            {/* Child B: viewport={null} resets viewport completely to host compiled defaults (sm=640px, md=768px) while container stays independent */}
            <GridBreakpointScope data-testid="child-b-scope" viewport={null}>
              <Grid
                data-testid="child-b-vp"
                responsive="viewport"
                columns={{ base: 1, sm: 2, md: 3 }}
              >
                <GridCell>B1</GridCell>
                <GridCell>B2</GridCell>
                <GridCell>B3</GridCell>
              </Grid>
              <div style={{ width: `${cqWidth}px` }}>
                <Grid
                  data-testid="child-b-cq"
                  columns={{ base: 1, sm: 2, md: 3 }}
                >
                  <GridCell>BC1</GridCell>
                  <GridCell>BC2</GridCell>
                  <GridCell>BC3</GridCell>
                </Grid>
              </div>
            </GridBreakpointScope>

            {/* Child C: viewport={{ md: null }} clears only md back to host 768px while inheriting outer sm=600px */}
            <GridBreakpointScope
              data-testid="child-c-scope"
              viewport={{ md: null }}
            >
              <Grid
                data-testid="child-c-vp"
                responsive="viewport"
                columns={{ base: 1, sm: 2, md: 3 }}
              >
                <GridCell>C1</GridCell>
                <GridCell>C2</GridCell>
                <GridCell>C3</GridCell>
              </Grid>
            </GridBreakpointScope>
          </GridBreakpointScope>
        </div>
      )
    }

    const view = await render(<NestedDonutHarness />)
    await nextFrames(3)

    const outerVp = view.getByTestId("outer-vp").element()
    const outerCq = view.getByTestId("outer-cq").element()
    const childAVp = view.getByTestId("child-a-vp").element()
    const childACq = view.getByTestId("child-a-cq").element()
    const childBVp = view.getByTestId("child-b-vp").element()
    const childBCq = view.getByTestId("child-b-cq").element()
    const childCVp = view.getByTestId("child-c-vp").element()

    // Initial check at 790px with outer md=816px and cqWidth=460px (< 30rem=480px)
    expect(countColumnTracks(outerVp)).toBe(2)
    expect(countColumnTracks(childAVp)).toBe(3)
    expect(countColumnTracks(childBVp)).toBe(3)
    expect(countColumnTracks(childCVp)).toBe(3)
    expect(countColumnTracks(outerCq)).toBe(2)
    expect(countColumnTracks(childACq)).toBe(2)
    expect(countColumnTracks(childBCq)).toBe(2)

    // Mutate outer md from 816px -> 840px AFTER inner scopes are mounted (reversing update order)
    await userEvent.click(view.getByTestId("mutate-outer-840"))
    await nextFrames(3)

    // At 620px (600 <= 620 < 640): outer, Child A, Child C inherit sm=600px (2 cols); Child B reset to host sm=640px (1 col)
    await page.viewport(620, 800)
    await nextFrames(3)
    expect(countColumnTracks(outerVp)).toBe(2)
    expect(countColumnTracks(childAVp)).toBe(2)
    expect(countColumnTracks(childBVp)).toBe(1)
    expect(countColumnTracks(childCVp)).toBe(2)

    // At 790px (768 <= 790 < 840): outer stays sm (2); Child A/B/C never leak outer's 840px (all 3)
    await page.viewport(790, 800)
    await nextFrames(3)
    expect(countColumnTracks(outerVp)).toBe(2)
    expect(countColumnTracks(childAVp)).toBe(3)
    expect(countColumnTracks(childBVp)).toBe(3)
    expect(countColumnTracks(childCVp)).toBe(3)

    // At 825px (816 < 825 < 840): proves outer actually shifted to 840px (still 2), while Child A/B/C stay 3
    await page.viewport(825, 800)
    await nextFrames(3)
    expect(countColumnTracks(outerVp)).toBe(2)
    expect(countColumnTracks(childAVp)).toBe(3)
    expect(countColumnTracks(childBVp)).toBe(3)
    expect(countColumnTracks(childCVp)).toBe(3)

    // At 850px (>= 840px): outer switches to md (3); Child A/B/C remain 3
    await page.viewport(850, 800)
    await nextFrames(3)
    expect(countColumnTracks(outerVp)).toBe(3)
    expect(countColumnTracks(childAVp)).toBe(3)
    expect(countColumnTracks(childBVp)).toBe(3)
    expect(countColumnTracks(childCVp)).toBe(3)

    // Container mode stays strictly independent of viewport width & viewport={null}
    expect(countColumnTracks(outerCq)).toBe(2) // 460px < 30rem (480px)
    expect(countColumnTracks(childACq)).toBe(2)
    expect(countColumnTracks(childBCq)).toBe(2)

    await userEvent.click(view.getByTestId("set-cq-480"))
    await nextFrames(3)
    expect(countColumnTracks(outerCq)).toBe(3) // 480px >= 30rem (480px)
    expect(countColumnTracks(childACq)).toBe(3)
    expect(countColumnTracks(childBCq)).toBe(3)

    // Even when viewport drops back to 620px, container Grids at 480px keep 3 cols
    await page.viewport(620, 800)
    await nextFrames(3)
    expect(countColumnTracks(outerCq)).toBe(3)
    expect(countColumnTracks(childACq)).toBe(3)
    expect(countColumnTracks(childBCq)).toBe(3)

    await view.unmount()
  })

  it("Proof 3: supports @scope on display: contents inside flex parents and zero-wrapper useGridBreakpointScope host attachment", async () => {
    await page.viewport(790, 800)
    await nextFrames(2)

    function HookFlexHost({
      viewport,
    }: {
      readonly viewport: ViewportOverrideProp
    }) {
      const { scopeProps, activeViewportScopeId, effectiveViewportOverrides } =
        useGridBreakpointScope({ viewport })

      return (
        <div
          {...scopeProps}
          data-testid="hook-flex-host"
          data-active-vp-id={activeViewportScopeId ?? ""}
          data-effective-md={String(effectiveViewportOverrides?.md ?? "")}
          className="flex items-stretch"
          style={{ width: "600px" }}
        >
          <div style={{ width: "120px", flexShrink: 0 }}>Sidebar</div>
          <Grid
            data-testid="hook-flex-grid"
            responsive="viewport"
            columns={{ base: 1, sm: 2, md: 3 }}
            className="min-w-0 flex-1"
          >
            <GridCell style={{ height: "32px" }}>H1</GridCell>
            <GridCell style={{ height: "32px" }}>H2</GridCell>
            <GridCell style={{ height: "32px" }}>H3</GridCell>
          </Grid>
        </div>
      )
    }

    function DirectGridHookHost({
      viewport,
      container,
    }: {
      readonly viewport: ViewportOverrideProp
      readonly container: ContainerOverrideProp
    }) {
      const vpScope = useGridBreakpointScope({ viewport })
      const cqScope = useGridBreakpointScope({ container })

      return (
        <div className="space-y-4">
          <Grid
            {...vpScope.scopeProps}
            data-testid="direct-vp-grid"
            responsive="viewport"
            columns={{ base: 1, sm: 2, md: 3 }}
          >
            <GridCell style={{ height: "24px" }}>DV1</GridCell>
            <GridCell style={{ height: "24px" }}>DV2</GridCell>
            <GridCell style={{ height: "24px" }}>DV3</GridCell>
          </Grid>
          <div style={{ width: "460px" }}>
            <Grid
              {...cqScope.scopeProps}
              data-testid="direct-cq-grid"
              columns={{ base: 1, sm: 2, md: 3 }}
            >
              <GridCell style={{ height: "24px" }}>DC1</GridCell>
              <GridCell style={{ height: "24px" }}>DC2</GridCell>
              <GridCell style={{ height: "24px" }}>DC3</GridCell>
            </Grid>
          </div>
        </div>
      )
    }

    function FlexScopeHarness() {
      const [override, setOverride] = useState<ViewportOverrideProp>(undefined)
      const [cqOverride, setCqOverride] =
        useState<ContainerOverrideProp>(undefined)

      return (
        <div className="p-4 space-y-6">
          <div className="flex gap-2">
            <button
              type="button"
              data-testid="flex-enable-816"
              onClick={() => {
                setOverride({ md: "816px" })
                setCqOverride({ md: "30rem" })
              }}
            >
              Enable 816px
            </button>
            <button
              type="button"
              data-testid="flex-clear"
              onClick={() => {
                setOverride(undefined)
                setCqOverride(undefined)
              }}
            >
              Clear
            </button>
          </div>

          <div
            data-testid="contents-flex-parent"
            className="flex items-stretch"
            style={{ width: "600px" }}
          >
            <div style={{ width: "120px", flexShrink: 0 }}>Sidebar</div>
            <GridBreakpointScope
              data-testid="contents-scope"
              viewport={override}
            >
              <Grid
                data-testid="contents-flex-grid"
                responsive="viewport"
                columns={{ base: 1, sm: 2, md: 3 }}
                className="min-w-0 flex-1"
              >
                <GridCell style={{ height: "32px" }}>C1</GridCell>
                <GridCell style={{ height: "32px" }}>C2</GridCell>
                <GridCell style={{ height: "32px" }}>C3</GridCell>
              </Grid>
            </GridBreakpointScope>
          </div>

          <HookFlexHost viewport={override} />
          <DirectGridHookHost viewport={override} container={cqOverride} />
        </div>
      )
    }

    const view = await render(<FlexScopeHarness />)
    await nextFrames(3)

    const contentsScope = view.getByTestId("contents-scope").element()
    const contentsGrid = view.getByTestId("contents-flex-grid").element()
    const hookHost = view.getByTestId("hook-flex-host").element()
    const hookGrid = view.getByTestId("hook-flex-grid").element()
    const directVpGrid = view.getByTestId("direct-vp-grid").element()
    const directCqGrid = view.getByTestId("direct-cq-grid").element()

    // Default wrapper uses display: contents so Grid stays direct flex-1 item (480px)
    expect(getComputedStyle(contentsScope).display).toBe("contents")
    expect(contentsGrid.getBoundingClientRect().width).toBeCloseTo(480, 0)
    // Hook attaches directly to host with 0 extra wrapper DOM nodes
    expect(hookGrid.parentElement).toBe(hookHost)
    expect(hookGrid.getBoundingClientRect().width).toBeCloseTo(480, 0)
    expect(hookHost.getAttribute("data-active-vp-id")).toBe("")

    // Baseline at 790px (vp) and 460px (cq) -> md (3 cols)
    expect(countColumnTracks(contentsGrid)).toBe(3)
    expect(countColumnTracks(hookGrid)).toBe(3)
    expect(countColumnTracks(directVpGrid)).toBe(3)
    expect(countColumnTracks(directCqGrid)).toBe(3)

    // Toggle undefined -> { md: "816px" } / { md: "30rem" }
    await userEvent.click(view.getByTestId("flex-enable-816"))
    await nextFrames(3)
    expect(countColumnTracks(contentsGrid)).toBe(2)
    expect(countColumnTracks(hookGrid)).toBe(2)
    expect(countColumnTracks(directVpGrid)).toBe(2)
    expect(countColumnTracks(directCqGrid)).toBe(2)
    expect(directVpGrid.hasAttribute("data-grid-bp-vp")).toBe(true)
    expect(directCqGrid.hasAttribute("data-grid-bp-cq")).toBe(true)
    expect(contentsGrid.getBoundingClientRect().width).toBeCloseTo(480, 0)
    expect(hookGrid.getBoundingClientRect().width).toBeCloseTo(480, 0)
    expect(hookHost.getAttribute("data-active-vp-id")).not.toBe("")
    expect(hookHost.getAttribute("data-effective-md")).toBe("816px")

    // Toggle { md: "816px" } -> undefined
    await userEvent.click(view.getByTestId("flex-clear"))
    await nextFrames(3)
    expect(countColumnTracks(contentsGrid)).toBe(3)
    expect(countColumnTracks(hookGrid)).toBe(3)
    expect(countColumnTracks(directVpGrid)).toBe(3)
    expect(countColumnTracks(directCqGrid)).toBe(3)
    expect(directVpGrid.hasAttribute("data-grid-bp-vp")).toBe(false)
    expect(directCqGrid.hasAttribute("data-grid-bp-cq")).toBe(false)
    expect(contentsGrid.getBoundingClientRect().width).toBeCloseTo(480, 0)
    expect(hookGrid.getBoundingClientRect().width).toBeCloseTo(480, 0)
    expect(hookHost.getAttribute("data-active-vp-id")).toBe("")

    await view.unmount()
  })

  it("Proof 4: verifies exact px/rem boundaries and 16px <-> 20px root font-size parity across viewport vs container and Mechanism A vs B", async () => {
    try {
      await page.viewport(815, 800)
      await nextFrames(2)

      function BoundaryAndFontSizeHarness() {
        const [cqBoundaryWidth, setCqBoundaryWidth] = useState(479)

        return (
          <div className="p-4 space-y-6">
            <div className="flex gap-2">
              <button
                type="button"
                data-testid="cq-479"
                onClick={() => setCqBoundaryWidth(479)}
              >
                479px
              </button>
              <button
                type="button"
                data-testid="cq-480"
                onClick={() => setCqBoundaryWidth(480)}
              >
                480px
              </button>
            </div>

            {/* Exact px / rem threshold check at 16px root font-size */}
            <GridBreakpointScope
              viewport={{ md: "816px" }}
              container={{ md: "30rem" }}
            >
              <Grid
                data-testid="vp-px-boundary"
                responsive="viewport"
                columns={{ base: 1, sm: 2, md: 3 }}
              >
                <GridCell>1</GridCell>
                <GridCell>2</GridCell>
                <GridCell>3</GridCell>
              </Grid>
              <div style={{ width: `${cqBoundaryWidth}px` }}>
                <Grid
                  data-testid="cq-rem-boundary"
                  columns={{ base: 1, sm: 2, md: 3 }}
                >
                  <GridCell>1</GridCell>
                  <GridCell>2</GridCell>
                  <GridCell>3</GridCell>
                </Grid>
              </div>
            </GridBreakpointScope>

            {/* Mechanism A: rem thresholds for 16px <-> 20px root font-size parity */}
            <GridBreakpointScope
              viewport={{ md: "51rem" }}
              container={{ md: "29rem" }}
            >
              <Grid
                data-testid="mech-a-vp-rem"
                responsive="viewport"
                columns={{ base: 1, sm: 2, md: 3 }}
              >
                <GridCell>1</GridCell>
                <GridCell>2</GridCell>
                <GridCell>3</GridCell>
              </Grid>
              <div
                style={{ width: "500px", height: "80px", overflow: "hidden" }}
              >
                <Grid
                  data-testid="mech-a-cq-rem"
                  columns={{ base: 1, sm: 2, md: 3 }}
                >
                  <GridCell style={{ height: "32px" }}>1</GridCell>
                  <GridCell style={{ height: "32px" }}>2</GridCell>
                  <GridCell style={{ height: "32px" }}>3</GridCell>
                </Grid>
              </div>
            </GridBreakpointScope>
          </div>
        )
      }

      const view = await render(<BoundaryAndFontSizeHarness />)
      await nextFrames(3)

      const vpPxBoundary = view.getByTestId("vp-px-boundary").element()
      const cqRemBoundary = view.getByTestId("cq-rem-boundary").element()
      const mechAVpRem = view.getByTestId("mech-a-vp-rem").element()
      const mechACqRem = view.getByTestId("mech-a-cq-rem").element()

      // Exact boundary at 16px root font-size: 815px vs 816px, 479px vs 480px
      expect(countColumnTracks(vpPxBoundary)).toBe(2)
      expect(countColumnTracks(mechAVpRem)).toBe(2)
      expect(countColumnTracks(cqRemBoundary)).toBe(2) // 479 < 30rem (480px)

      await page.viewport(816, 800)
      await userEvent.click(view.getByTestId("cq-480"))
      await nextFrames(3)
      expect(countColumnTracks(vpPxBoundary)).toBe(3)
      expect(countColumnTracks(mechAVpRem)).toBe(3) // 51 * 16 = 816px
      expect(countColumnTracks(cqRemBoundary)).toBe(3) // 480 >= 30rem (480px)

      // Mechanism A starts at md (29 * 16 = 464px <= 500px)
      expect(countColumnTracks(mechACqRem)).toBe(3)

      // Switch root font-size 16px -> 20px (container stays fixed 500px x 80px!)
      // Measured in isolation from Mechanism B so page-global runtime counters only reflect Mechanism A.
      const counter = createLayoutRuntimeCounter()
      try {
        document.documentElement.style.fontSize = "20px"
        await nextFrames(3)

        // Viewport @media follows UA initial font size (16px): 51rem STILL switches at 816px!
        expect(counter.whilePaused(() => countColumnTracks(mechAVpRem))).toBe(3)
        await page.viewport(815, 800)
        await nextFrames(3)
        expect(counter.whilePaused(() => countColumnTracks(mechAVpRem))).toBe(2)
        await page.viewport(816, 800)
        await nextFrames(3)
        expect(counter.whilePaused(() => countColumnTracks(mechAVpRem))).toBe(3)

        // Mechanism A container @container follows computed <html> font-size (29 * 20 = 580px > 500px -> drops to sm = 2) with 0 JS work!
        expect(counter.whilePaused(() => countColumnTracks(mechACqRem))).toBe(2)
        expect(counter.snapshot()).toEqual({
          geometryReads: 0,
          observers: 0,
          subscriptions: 0,
        })

        // Restore root font-size 20px -> 16px: Mechanism A immediately returns to md (3 cols)
        document.documentElement.style.fontSize = "16px"
        await nextFrames(3)
        expect(counter.whilePaused(() => countColumnTracks(mechACqRem))).toBe(3)
      } finally {
        counter.restore()
      }

      await view.unmount()

      // Mechanism B behavioral gap: ResizeObserver on a fixed-box container (500px x 80px)
      // does NOT fire on html { font-size: 16px -> 20px } because neither inlineSize nor blockSize
      // changes, leaving the Grid stale at md (3 cols) even though 29rem = 580px > 500px!
      document.documentElement.style.fontSize = "16px"
      const mechBView = await render(
        <JsGridBreakpointScope container={{ md: "29rem" }}>
          <div style={{ width: "500px", height: "80px", overflow: "hidden" }}>
            <Grid
              data-testid="mech-b-cq-rem"
              columns={{ base: 1, sm: 2, md: 3 }}
            >
              <GridCell style={{ height: "32px" }}>1</GridCell>
              <GridCell style={{ height: "32px" }}>2</GridCell>
              <GridCell style={{ height: "32px" }}>3</GridCell>
            </Grid>
          </div>
        </JsGridBreakpointScope>,
      )
      await nextFrames(3)
      const mechBCqRem = mechBView.getByTestId("mech-b-cq-rem").element()
      expect(countColumnTracks(mechBCqRem)).toBe(3)

      document.documentElement.style.fontSize = "20px"
      await nextFrames(3)
      expect(countColumnTracks(mechBCqRem)).toBe(3)

      await mechBView.unmount()
    } finally {
      document.documentElement.style.fontSize = ""
    }
  })

  it("Proof 5: preserves host @theme sm (42rem), deleted host lg variant, custom registered card key (22rem), and falls back cleanly on cross-origin SecurityError", async () => {
    const detached = detachDocumentStylesheets()
    const customThemeStyle = document.createElement("style")
    const crossOriginProbeStyle = document.createElement("style")

    try {
      const gridBaseCss = serializeManifestCssTree(gridManifest.css)
      customThemeStyle.setAttribute("data-testid", "custom-host-theme")
      customThemeStyle.textContent = `
${gridBaseCss}
@layer utilities {
  .\\@container\\/grid-space {
    container-type: inline-size;
    container-name: grid-space;
  }
  @media (width >= 42rem) {
    .sm\\:\\[--_grid-cols\\:var\\(--_gc-sm\\)\\] {
      --_grid-cols: var(--_gc-sm);
    }
  }
  @media (width >= 48rem) {
    .md\\:\\[--_grid-cols\\:var\\(--_gc-md\\)\\] {
      --_grid-cols: var(--_gc-md);
    }
  }
  /* lg intentionally omitted to simulate @theme { --breakpoint-lg: initial; } */
  @container grid-space (width >= 22rem) {
    .\\@card\\/grid-space\\:\\[--_grid-cols\\:var\\(--_gc-card\\)\\] {
      --_grid-cols: var(--_gc-card);
    }
  }
  @container grid-space (width >= 28rem) {
    .\\@md\\/grid-space\\:\\[--_grid-cols\\:var\\(--_gc-md\\)\\] {
      --_grid-cols: var(--_gc-md);
    }
  }
}
`
      document.head.appendChild(customThemeStyle)

      await page.viewport(660, 800)
      await nextFrames(2)

      function HostThemeHarness() {
        const [cqWidth, setCqWidth] = useState(351)
        const [cqOverride, setCqOverride] = useState<ContainerOverrideProp>({
          md: "480px",
        })

        return (
          <div>
            <button
              type="button"
              data-testid="card-w-351"
              onClick={() => setCqWidth(351)}
            >
              351
            </button>
            <button
              type="button"
              data-testid="card-w-352"
              onClick={() => setCqWidth(352)}
            >
              352
            </button>
            <button
              type="button"
              data-testid="card-w-380"
              onClick={() => setCqWidth(380)}
            >
              380
            </button>
            <button
              type="button"
              data-testid="card-w-400"
              onClick={() => setCqWidth(400)}
            >
              400
            </button>
            <button
              type="button"
              data-testid="card-w-480"
              onClick={() => setCqWidth(480)}
            >
              480
            </button>
            <button
              type="button"
              data-testid="override-card-400"
              onClick={() => setCqOverride({ card: "400px" })}
            >
              card=400px
            </button>

            <GridBreakpointScope
              viewport={{ md: "816px" }}
              container={cqOverride}
              breakpointTable={CUSTOM_HOST_BREAKPOINT_TABLE}
            >
              <Grid
                data-testid="p5-vp-grid"
                responsive="viewport"
                columns={{ base: 1, sm: 2, md: 3, lg: 4 }}
              >
                <GridCell>1</GridCell>
                <GridCell>2</GridCell>
                <GridCell>3</GridCell>
                <GridCell>4</GridCell>
              </Grid>

              <div style={{ width: `${cqWidth}px` }}>
                <Grid
                  data-testid="p5-cq-grid"
                  columns={{ base: 1, md: 4 }}
                  className="@card/grid-space:[--_grid-cols:var(--_gc-card)]"
                  style={{ "--_gc-card": "2" } as CSSProperties}
                >
                  <GridCell>C1</GridCell>
                  <GridCell>C2</GridCell>
                  <GridCell>C3</GridCell>
                  <GridCell>C4</GridCell>
                </Grid>
              </div>
            </GridBreakpointScope>
          </div>
        )
      }

      const view = await render(<HostThemeHarness />)
      await nextFrames(3)

      const vpGrid = view.getByTestId("p5-vp-grid").element()
      const cqGrid = view.getByTestId("p5-cq-grid").element()

      // Overriding ONLY md: "816px" preserves custom host sm (42rem = 672px, NOT default 640px)
      expect(countColumnTracks(vpGrid)).toBe(1) // 660px < 672px -> base

      await page.viewport(672, 800)
      await nextFrames(3)
      expect(countColumnTracks(vpGrid)).toBe(2) // 672px == 42rem -> sm

      await page.viewport(790, 800)
      await nextFrames(3)
      expect(countColumnTracks(vpGrid)).toBe(2) // 790px < 816px -> sm

      await page.viewport(816, 800)
      await nextFrames(3)
      expect(countColumnTracks(vpGrid)).toBe(3) // 816px -> overridden md

      // Deleted host lg variant (--breakpoint-lg: initial) MUST stay inactive even at 1200px!
      await page.viewport(1200, 800)
      await nextFrames(3)
      expect(countColumnTracks(vpGrid)).toBe(3) // never resurrected to 4 at 64rem!

      // Custom registered container key `card` (22rem = 352px) preserved when only md is overridden
      expect(countColumnTracks(cqGrid)).toBe(1) // 351px < 352px
      await userEvent.click(view.getByTestId("card-w-352"))
      await nextFrames(2)
      expect(countColumnTracks(cqGrid)).toBe(2) // 352px -> card
      await userEvent.click(view.getByTestId("card-w-480"))
      await nextFrames(2)
      expect(countColumnTracks(cqGrid)).toBe(4) // 480px -> overridden md

      // Shift custom key `card` to 400px
      await userEvent.click(view.getByTestId("override-card-400"))
      await userEvent.click(view.getByTestId("card-w-380"))
      await nextFrames(3)
      expect(countColumnTracks(cqGrid)).toBe(1) // 380px < 400px -> base
      await userEvent.click(view.getByTestId("card-w-400"))
      await nextFrames(2)
      expect(countColumnTracks(cqGrid)).toBe(2) // 400px -> card

      await view.unmount()

      // Cross-origin stylesheet SecurityError fallback: replace custom theme sheet with
      // base Grid CSS + :root token only (no readable @media rules) + cross-origin sheet throwing SecurityError
      customThemeStyle.textContent = `${gridBaseCss}\n:root { --breakpoint-sm: 42rem; }\n`
      crossOriginProbeStyle.textContent = "/* simulated cross-origin sheet */"
      document.head.appendChild(crossOriginProbeStyle)
      if (crossOriginProbeStyle.sheet) {
        Object.defineProperty(crossOriginProbeStyle.sheet, "cssRules", {
          configurable: true,
          get() {
            throw new DOMException(
              "Cannot access rules from cross-origin stylesheet",
              "SecurityError",
            )
          },
        })
      }

      await page.viewport(660, 800)
      const crossOriginView = await render(
        <GridBreakpointScope viewport={{ md: "832px" }}>
          <Grid
            data-testid="cross-origin-grid"
            responsive="viewport"
            columns={{ base: 1, sm: 2, md: 3 }}
          >
            <GridCell>1</GridCell>
            <GridCell>2</GridCell>
            <GridCell>3</GridCell>
          </Grid>
        </GridBreakpointScope>,
      )
      await nextFrames(3)
      const crossOriginGrid = crossOriginView
        .getByTestId("cross-origin-grid")
        .element()
      // Falls back to :root --breakpoint-sm: 42rem (672px) without throwing on SecurityError
      expect(countColumnTracks(crossOriginGrid)).toBe(1)
      await page.viewport(790, 800)
      await nextFrames(3)
      expect(countColumnTracks(crossOriginGrid)).toBe(2) // 672 <= 790 < 832 -> sm
      await page.viewport(832, 800)
      await nextFrames(3)
      expect(countColumnTracks(crossOriginGrid)).toBe(3) // 832 -> overridden md
      await crossOriginView.unmount()
    } finally {
      crossOriginProbeStyle.remove()
      customThemeStyle.remove()
      restoreDocumentStylesheets(detached)
    }
  })

  it("Proof 6: GridIntersections sync, GI1-GI19 ceilings, 3-Grid runtime counters, and teardown", async () => {
    await page.viewport(790, 800)
    await nextFrames(2)

    const tracker = trackGridIntersectionsReads()
    try {
      function IntersectionsSyncHarness() {
        const [fixedVpOverride, setFixedVpOverride] =
          useState<ViewportOverrideProp>(undefined)
        const [respVpOverride, setRespVpOverride] =
          useState<ViewportOverrideProp>(undefined)
        const [cqOverride, setCqOverride] =
          useState<ContainerOverrideProp>(undefined)

        return (
          <div className="p-4 space-y-6">
            <div className="flex gap-2">
              <button
                type="button"
                data-testid="gi-fixed-vp-816"
                onClick={() => setFixedVpOverride({ md: "816px" })}
              >
                Fixed VP md=816px
              </button>
              <button
                type="button"
                data-testid="gi-fixed-vp-clear"
                onClick={() => setFixedVpOverride(undefined)}
              >
                Fixed VP Clear
              </button>
              <button
                type="button"
                data-testid="gi-resp-vp-816"
                onClick={() => setRespVpOverride({ md: "816px" })}
              >
                Resp VP md=816px
              </button>
              <button
                type="button"
                data-testid="gi-resp-vp-clear"
                onClick={() => setRespVpOverride(undefined)}
              >
                Resp VP Clear
              </button>
              <button
                type="button"
                data-testid="gi-cq-30rem"
                onClick={() => setCqOverride({ md: "30rem" })}
              >
                CQ md=30rem
              </button>
              <button
                type="button"
                data-testid="gi-cq-clear"
                onClick={() => setCqOverride(undefined)}
              >
                CQ Clear
              </button>
            </div>

            {/* 1. Fixed-column container Grid (NO [data-slot="grid-scope"]; [data-slot="grid"] carries @container/grid-space) */}
            <GridBreakpointScope container={cqOverride}>
              <div style={{ width: "460px" }}>
                <Grid data-testid="fixed-cq-gi" columns={3} rows={2}>
                  {Array.from({ length: 6 }, (_, i) => (
                    <GridCell key={i} style={{ height: "48px" }}>
                      FC{i + 1}
                    </GridCell>
                  ))}
                  <GridMark
                    data-testid="fixed-cq-mark"
                    x={{ base: 1, md: 3 }}
                    y={1}
                    finish="dots"
                  />
                  <GridIntersections finish="crosshair" />
                </Grid>
              </div>
            </GridBreakpointScope>

            {/* 2. Fixed-column viewport Grid with responsive GridMark + GridIntersections */}
            <GridBreakpointScope viewport={fixedVpOverride}>
              <div style={{ width: "360px" }}>
                <Grid
                  data-testid="fixed-vp-gi"
                  responsive="viewport"
                  columns={3}
                  rows={2}
                >
                  {Array.from({ length: 6 }, (_, i) => (
                    <GridCell key={i} style={{ height: "48px" }}>
                      FV{i + 1}
                    </GridCell>
                  ))}
                  <GridMark
                    data-testid="fixed-vp-mark"
                    x={{ base: 1, md: 3 }}
                    y={1}
                    finish="dots"
                  />
                  <GridIntersections finish="crosshair" />
                </Grid>
              </div>
            </GridBreakpointScope>

            {/* 3. Responsive multi-column viewport Grid with solid cell + GridIntersections */}
            <GridBreakpointScope viewport={respVpOverride}>
              <div style={{ width: "360px" }}>
                <Grid
                  data-testid="resp-vp-gi"
                  responsive="viewport"
                  columns={{ base: 1, sm: 2, md: 3 }}
                  rows={2}
                >
                  <GridCell
                    solid
                    colStart={1}
                    rowStart={1}
                    colSpan={{ base: 1, md: 2 }}
                    rowSpan={{ base: 1, md: 2 }}
                    style={{ minHeight: "48px" }}
                  >
                    Solid
                  </GridCell>
                  <GridCell style={{ height: "48px" }}>R2</GridCell>
                  <GridCell style={{ height: "48px" }}>R3</GridCell>
                  <GridIntersections finish="crosshair" />
                </Grid>
              </div>
            </GridBreakpointScope>
          </div>
        )
      }

      const view = await render(<IntersectionsSyncHarness />)
      await tracker.waitFrames(5)

      const fixedCqGrid = view.getByTestId("fixed-cq-gi").element()
      const fixedVpGrid = view.getByTestId("fixed-vp-gi").element()
      const respVpGrid = view.getByTestId("resp-vp-gi").element()

      // Fixed-column Grid has NO [data-slot="grid-scope"] wrapper; Grid itself carries @container/grid-space
      expect(fixedCqGrid.parentElement?.getAttribute("data-slot")).not.toBe(
        "grid-scope",
      )
      expect(fixedCqGrid.className).toContain("@container/grid-space")

      // Initial state: at 460px (>= 448px) and 790px (>= 768px), md is active so mark reserves 3:1 (not 1:1)
      await expect
        .poll(() =>
          tracker.whilePaused(() => {
            const pts = getAutoMarkPoints(fixedCqGrid)
            return pts.includes("1:1") && !pts.includes("3:1")
          }),
        )
        .toBe(true)
      await expect
        .poll(() =>
          tracker.whilePaused(() => {
            const pts = getAutoMarkPoints(fixedVpGrid)
            return pts.includes("1:1") && !pts.includes("3:1")
          }),
        )
        .toBe(true)
      // Responsive solid Grid at md (3 cols, 2x2 solid cut): 2:2 clipped out, 4:1 present
      await expect
        .poll(() =>
          tracker.whilePaused(() => {
            const pts = getAutoMarkPoints(respVpGrid)
            return pts.includes("4:1") && !pts.includes("2:2")
          }),
        )
        .toBe(true)

      // Probe width starts >= 1px (never 0px)
      tracker.whilePaused(() => {
        const cqProbe = fixedCqGrid.querySelector("[data-grid-mark-tiers]")
        const vpProbe = fixedVpGrid.querySelector("[data-grid-mark-tiers]")
        expect(cqProbe).not.toBeNull()
        expect(vpProbe).not.toBeNull()
        expect(cqProbe!.getBoundingClientRect().width).toBeGreaterThanOrEqual(1)
        expect(vpProbe!.getBoundingClientRect().width).toBeGreaterThanOrEqual(1)
      })

      // 1. Toggle container md -> 30rem (480px > 460px) on fixed-column Grid (priority-only flip!)
      tracker.reset()
      await userEvent.click(view.getByTestId("gi-cq-30rem"))
      await tracker.waitFrames(4)

      tracker.whilePaused(() => {
        const cqProbe = fixedCqGrid.querySelector("[data-grid-mark-tiers]")!
        // Resetting --_mxk-cq to `initial` keeps probe at 1px fallback (NEVER 0px!)
        expect(cqProbe.getBoundingClientRect().width).toBeCloseTo(1, 0)
        const points = getAutoMarkPoints(fixedCqGrid)
        expect(points).toContain("3:1")
        expect(points).not.toContain("1:1")
        // Manual mark moved from line 3 to line 1
        expect(
          getMarkOffsetInGrid(
            fixedCqGrid,
            view.getByTestId("fixed-cq-mark").element(),
          ).x,
        ).toBeCloseTo(0, 1)
      })
      const fixedCqSnap = tracker.snapshot(fixedCqGrid)
      checkGridIntersections("FixedCqGrid", "container-md-override", {
        liveResizeObservers: fixedCqSnap.liveResizeObservers,
        cellOwnedObservers: fixedCqSnap.cellOwnedObservers,
        calculationsPerFrame: fixedCqSnap.maxRafCallbacksPerFrame,
        affectedCellReads: fixedCqSnap.maxAffectedCellReads,
        unaffectedCellReads: fixedCqSnap.maxUnaffectedCellReads,
        priorityReads: fixedCqSnap.totalReads,
        priorityRecalculations: fixedCqSnap.rafExecuted,
        priorityNewObservers: fixedCqSnap.newObserversCreated,
      })

      // 2. Toggle viewport md -> 816px on fixed-column Grid alone (priority-only flip -> GI15/GI16/GI17 = 0!)
      tracker.reset()
      await userEvent.click(view.getByTestId("gi-fixed-vp-816"))
      await tracker.waitFrames(5)

      tracker.whilePaused(() => {
        const vpProbe = fixedVpGrid.querySelector("[data-grid-mark-tiers]")!
        expect(vpProbe.getBoundingClientRect().width).toBeCloseTo(1, 0)
        const fixedPoints = getAutoMarkPoints(fixedVpGrid)
        expect(fixedPoints).toContain("3:1")
        expect(fixedPoints).not.toContain("1:1")
      })

      const fixedVpSnap = tracker.snapshot(fixedVpGrid)
      checkGridIntersections("FixedVpGrid", "viewport-md-override", {
        liveResizeObservers: fixedVpSnap.liveResizeObservers,
        cellOwnedObservers: fixedVpSnap.cellOwnedObservers,
        calculationsPerFrame: fixedVpSnap.maxRafCallbacksPerFrame,
        affectedCellReads: fixedVpSnap.maxAffectedCellReads,
        unaffectedCellReads: fixedVpSnap.maxUnaffectedCellReads,
        priorityReads: fixedVpSnap.totalReads,
        priorityRecalculations: fixedVpSnap.rafExecuted,
        priorityNewObservers: fixedVpSnap.newObserversCreated,
      })

      // 3. Toggle viewport md -> 816px on responsive solid Grid (tracks + guide cut + intersections recalculate in 1 batched rAF!)
      tracker.reset()
      await userEvent.click(view.getByTestId("gi-resp-vp-816"))
      await tracker.waitFrames(5)

      tracker.whilePaused(() => {
        const respPoints = getAutoMarkPoints(respVpGrid)
        expect(respPoints).toContain("2:2")
        expect(respPoints).not.toContain("4:1")
      })

      const respVpSnap = tracker.snapshot(respVpGrid)
      checkGridIntersections("RespVpGrid", "viewport-md-override", {
        liveResizeObservers: respVpSnap.liveResizeObservers,
        cellOwnedObservers: respVpSnap.cellOwnedObservers,
        calculationsPerFrame: respVpSnap.maxRafCallbacksPerFrame,
        affectedCellReads: respVpSnap.maxAffectedCellReads,
        unaffectedCellReads: respVpSnap.maxUnaffectedCellReads,
      })

      // Clear all overrides and verify restoration
      await userEvent.click(view.getByTestId("gi-cq-clear"))
      await userEvent.click(view.getByTestId("gi-fixed-vp-clear"))
      await userEvent.click(view.getByTestId("gi-resp-vp-clear"))
      await tracker.waitFrames(5)
      tracker.whilePaused(() => {
        expect(getAutoMarkPoints(fixedCqGrid)).toContain("1:1")
        expect(getAutoMarkPoints(fixedCqGrid)).not.toContain("3:1")
        expect(getAutoMarkPoints(fixedVpGrid)).toContain("1:1")
        expect(getAutoMarkPoints(fixedVpGrid)).not.toContain("3:1")
        expect(getAutoMarkPoints(respVpGrid)).toContain("4:1")
        expect(getAutoMarkPoints(respVpGrid)).not.toContain("2:2")
      })

      await view.unmount()
      await tracker.waitFrames(2)

      // GI19 teardown check: 0 live observers and 0 reads after unmount
      tracker.reset()
      await tracker.waitFrames(2)
      for (const [label, el] of [
        ["FixedCqGrid", fixedCqGrid],
        ["FixedVpGrid", fixedVpGrid],
        ["RespVpGrid", respVpGrid],
      ] as const) {
        const afterSnap = tracker.snapshot(el)
        checkGridIntersections(label, "teardown", {
          disabledOrTeardownObservers: afterSnap.liveResizeObservers,
          disabledOrTeardownReads: afterSnap.totalReads,
        })
      }
      expect(getAdoptedScopeSheetCount()).toBe(0)
      expect(getActiveScopeRuleCount()).toBe(0)
    } finally {
      tracker.restore()
    }

    // Runtime counter across 3 independent opted-in Grids over 3 consecutive resizes (600 -> 790 -> 900 -> 790)
    await page.viewport(600, 800)
    await nextFrames(2)

    const counter = createLayoutRuntimeCounter()
    try {
      const threeMechA = await render(
        <div className="space-y-4">
          <GridBreakpointScope viewport={{ md: "816px" }}>
            <Grid
              data-testid="opt-a-1"
              responsive="viewport"
              columns={{ base: 1, sm: 2, md: 3, lg: 4 }}
            >
              <GridCell>1</GridCell>
              <GridCell>2</GridCell>
              <GridCell>3</GridCell>
              <GridCell>4</GridCell>
            </Grid>
          </GridBreakpointScope>
          <GridBreakpointScope viewport={{ sm: "680px", md: "840px" }}>
            <Grid
              data-testid="opt-a-2"
              responsive="viewport"
              columns={{ base: 1, sm: 2, md: 3 }}
            >
              <GridCell>1</GridCell>
              <GridCell>2</GridCell>
              <GridCell>3</GridCell>
            </Grid>
          </GridBreakpointScope>
          <GridBreakpointScope container={{ md: "30rem" }}>
            <div style={{ width: "460px" }}>
              <Grid data-testid="opt-a-3" columns={{ base: 1, sm: 2, md: 3 }}>
                <GridCell>1</GridCell>
                <GridCell>2</GridCell>
                <GridCell>3</GridCell>
              </Grid>
            </div>
          </GridBreakpointScope>
        </div>,
      )
      await nextFrames(3)

      // Mechanism A creates 0 observers and 0 matchMedia/resize subscriptions even on mount,
      // and shares 1 adopted CSSStyleSheet across all 3 independent active scopes.
      const mountCounts = counter.snapshot()
      expect(mountCounts.observers).toBe(0)
      expect(mountCounts.subscriptions).toBe(0)
      expect(getAdoptedScopeSheetCount()).toBe(1)
      expect(getActiveScopeRuleCount()).toBe(3)

      // Measure across 3 consecutive viewport resizes: 600 -> 790 -> 900 -> 790
      counter.reset()
      const a1 = threeMechA.getByTestId("opt-a-1").element()
      const a2 = threeMechA.getByTestId("opt-a-2").element()
      const a3 = threeMechA.getByTestId("opt-a-3").element()

      await page.viewport(790, 800)
      await nextFrames(2)
      counter.whilePaused(() => {
        expect(countColumnTracks(a1)).toBe(2)
        expect(countColumnTracks(a2)).toBe(2)
        expect(countColumnTracks(a3)).toBe(2)
      })

      await page.viewport(900, 800)
      await nextFrames(2)
      counter.whilePaused(() => {
        expect(countColumnTracks(a1)).toBe(3)
        expect(countColumnTracks(a2)).toBe(3)
        expect(countColumnTracks(a3)).toBe(2)
      })

      await page.viewport(790, 800)
      await nextFrames(2)
      counter.whilePaused(() => {
        expect(countColumnTracks(a1)).toBe(2)
        expect(countColumnTracks(a2)).toBe(2)
        expect(countColumnTracks(a3)).toBe(2)
      })

      expect(counter.snapshot()).toEqual({
        geometryReads: 0,
        observers: 0,
        subscriptions: 0,
      })

      // Teardown cleans up all adopted scope stylesheets & active rules
      await threeMechA.unmount()
      await nextFrames(2)
      expect(getAdoptedScopeSheetCount()).toBe(0)
      expect(getActiveScopeRuleCount()).toBe(0)

      // Mechanism B comparison on the same 3 opted-in Grids across 600 -> 790 -> 900 -> 790
      await page.viewport(600, 800)
      await nextFrames(2)
      getJsResolverMetrics().reset()
      counter.reset()

      const threeMechB = await render(
        <div className="space-y-4">
          <JsGridBreakpointScope viewport={{ md: "816px" }}>
            <Grid
              data-testid="opt-b-1"
              responsive="viewport"
              columns={{ base: 1, sm: 2, md: 3, lg: 4 }}
            >
              <GridCell>1</GridCell>
              <GridCell>2</GridCell>
              <GridCell>3</GridCell>
              <GridCell>4</GridCell>
            </Grid>
          </JsGridBreakpointScope>
          <JsGridBreakpointScope viewport={{ sm: "680px", md: "840px" }}>
            <Grid
              data-testid="opt-b-2"
              responsive="viewport"
              columns={{ base: 1, sm: 2, md: 3 }}
            >
              <GridCell>1</GridCell>
              <GridCell>2</GridCell>
              <GridCell>3</GridCell>
            </Grid>
          </JsGridBreakpointScope>
          <JsGridBreakpointScope container={{ md: "30rem" }}>
            <div style={{ width: "460px" }}>
              <Grid data-testid="opt-b-3" columns={{ base: 1, sm: 2, md: 3 }}>
                <GridCell>1</GridCell>
                <GridCell>2</GridCell>
                <GridCell>3</GridCell>
              </Grid>
            </div>
          </JsGridBreakpointScope>
        </div>,
      )
      await nextFrames(3)

      for (const width of [790, 900, 790]) {
        await page.viewport(width, 800)
        await nextFrames(2)
      }

      const mechBCounts = counter.snapshot()
      const mechBMetrics = getJsResolverMetrics()
      expect(mechBCounts.observers).toBe(4) // 1 ResizeObserver + 3 MutationObservers
      expect(mechBCounts.subscriptions).toBe(7) // 5 shared + 2 distinct viewport matchMedia queries
      expect(mechBMetrics.activeMatchMediaListeners).toBe(7)
      expect(mechBMetrics.activeResizeObservers).toBe(1)
      expect(mechBMetrics.activeMutationObservers).toBe(3)
      expect(mechBMetrics.domPropertyWrites).toBe(9) // 3 mount + 6 resize writes across 3 Grids

      await threeMechB.unmount()
      const mechBAfter = getJsResolverMetrics()
      expect(mechBAfter.activeMatchMediaListeners).toBe(0)
      expect(mechBAfter.activeResizeObservers).toBe(0)
      expect(mechBAfter.activeMutationObservers).toBe(0)
    } finally {
      counter.restore()
    }
  })

  it("Proof 7: strict CSP, SSR/hydration, scripts-disabled base Grid, validation, and Mechanism C bridge", async () => {
    // 1. Strict CSP (`style-src 'self'` without `'unsafe-inline'` or `nonce`)
    const cspIframe = document.createElement("iframe")
    cspIframe.style.width = "790px"
    cspIframe.style.height = "240px"
    cspIframe.style.border = "0"
    document.body.appendChild(cspIframe)
    try {
      await new Promise<void>((resolve) => {
        cspIframe.addEventListener("load", () => resolve(), { once: true })
        cspIframe.srcdoc = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self';" />
  <style id="blocked-inline">#inline-probe { color: rgb(255, 0, 0); }</style>
</head>
<body>
  <div id="inline-probe">Inline blocked</div>
  <div data-grid-bp-vp="csp-vp-1" data-grid-bp-cq="csp-cq-1">
    <div id="csp-vp-grid" data-slot="grid" data-responsive="viewport" class="sm:[--_grid-cols:var(--_gc-sm)] md:[--_grid-cols:var(--_gc-md)]">
      <div>1</div><div>2</div><div>3</div>
    </div>
    <div id="csp-cq-box">
      <div id="csp-cq-scope" data-slot="grid-scope">
        <div id="csp-cq-grid" data-slot="grid" class="@sm/grid-space:[--_grid-cols:var(--_gc-sm)] @md/grid-space:[--_grid-cols:var(--_gc-md)]">
          <div>1</div><div>2</div><div>3</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`
      })

      const iframeDoc = cspIframe.contentDocument!
      const iframeWin = cspIframe.contentWindow as Window & {
        readonly CSSStyleSheet: typeof CSSStyleSheet
      }

      // Inline <style> tag is blocked under strict CSP `style-src 'self'`
      const inlineProbe = iframeDoc.getElementById("inline-probe")!
      expect(iframeWin.getComputedStyle(inlineProbe).color).not.toBe(
        "rgb(255, 0, 0)",
      )

      // Constructable CSSStyleSheet adopted via scope-engine `upsertScopeRule` succeeds under strict CSP
      const baseSheet = new iframeWin.CSSStyleSheet()
      baseSheet.replaceSync(`
@layer components, utilities;
@layer components {
  [data-slot="grid"] {
    --_gc-base: 1;
    --_gc-sm: 2;
    --_gc-md: 3;
    --_grid-cols: var(--_gc-base, 1);
    display: grid;
    grid-template-columns: repeat(var(--_grid-cols), minmax(0, 1fr));
  }
  #csp-cq-box { width: 460px; }
  #csp-cq-scope { container-type: inline-size; container-name: grid-space; }
}
@layer utilities {
  @media (width >= 40rem) {
    .sm\\:\\[--_grid-cols\\:var\\(--_gc-sm\\)\\] { --_grid-cols: var(--_gc-sm); }
  }
  @media (width >= 48rem) {
    .md\\:\\[--_grid-cols\\:var\\(--_gc-md\\)\\] { --_grid-cols: var(--_gc-md); }
  }
  @container grid-space (width >= 24rem) {
    .\\@sm\\/grid-space\\:\\[--_grid-cols\\:var\\(--_gc-sm\\)\\] { --_grid-cols: var(--_gc-sm); }
  }
  @container grid-space (width >= 28rem) {
    .\\@md\\/grid-space\\:\\[--_grid-cols\\:var\\(--_gc-md\\)\\] { --_grid-cols: var(--_gc-md); }
  }
}
`)
      iframeDoc.adoptedStyleSheets = [baseSheet]
      await nextFrames(2)

      const cspVpGrid = iframeDoc.getElementById("csp-vp-grid")!
      const cspCqGrid = iframeDoc.getElementById("csp-cq-grid")!

      // Baseline under compiled host queries: both at md (3 cols)
      expect(
        iframeWin
          .getComputedStyle(cspVpGrid)
          .gridTemplateColumns.trim()
          .split(/\s+/).length,
      ).toBe(3)
      expect(
        iframeWin
          .getComputedStyle(cspCqGrid)
          .gridTemplateColumns.trim()
          .split(/\s+/).length,
      ).toBe(3)

      // Adopt real scope-engine CSS under strict CSP (style-src 'self', zero <style> tags)
      upsertScopeRule(
        iframeDoc,
        "viewport",
        "csp-vp-1",
        generateScopeCss({
          mode: "viewport",
          scopeId: "csp-vp-1",
          overrides: { md: "816px" },
        }),
      )
      upsertScopeRule(
        iframeDoc,
        "container",
        "csp-cq-1",
        generateScopeCss({
          mode: "container",
          scopeId: "csp-cq-1",
          overrides: { md: "30rem" },
        }),
      )
      await nextFrames(2)

      expect(getAdoptedScopeSheetCount(iframeDoc)).toBe(1)
      expect(iframeDoc.adoptedStyleSheets).toHaveLength(2)
      expect(
        iframeWin
          .getComputedStyle(cspVpGrid)
          .gridTemplateColumns.trim()
          .split(/\s+/).length,
      ).toBe(2) // 790px < 816px -> sm
      expect(
        iframeWin
          .getComputedStyle(cspCqGrid)
          .gridTemplateColumns.trim()
          .split(/\s+/).length,
      ).toBe(2) // 460px < 30rem (480px) -> sm

      cspIframe.style.width = "816px"
      await nextFrames(2)
      expect(
        iframeWin
          .getComputedStyle(cspVpGrid)
          .gridTemplateColumns.trim()
          .split(/\s+/).length,
      ).toBe(3) // 816px >= 816px -> md
      expect(
        iframeWin
          .getComputedStyle(cspCqGrid)
          .gridTemplateColumns.trim()
          .split(/\s+/).length,
      ).toBe(2) // container remains independent at 460px -> sm

      // Teardown restores host compiled md (3 cols) and detaches managed sheet cleanly
      removeScopeRule(iframeDoc, "viewport", "csp-vp-1")
      removeScopeRule(iframeDoc, "container", "csp-cq-1")
      await nextFrames(2)
      expect(getAdoptedScopeSheetCount(iframeDoc)).toBe(0)
      expect(iframeDoc.adoptedStyleSheets).toHaveLength(1)
      expect(
        iframeWin
          .getComputedStyle(cspCqGrid)
          .gridTemplateColumns.trim()
          .split(/\s+/).length,
      ).toBe(3)
    } finally {
      cspIframe.remove()
    }

    // 2. SSR + Hydration zero-mismatch + post-hydration activation
    await page.viewport(790, 800)
    await nextFrames(2)

    const createSsrTree = () => (
      <GridBreakpointScope viewport={{ md: "816px" }}>
        <Grid
          id="hydrated-vp-grid"
          responsive="viewport"
          columns={{ base: 1, sm: 2, md: 3 }}
        >
          <GridCell>H1</GridCell>
          <GridCell>H2</GridCell>
          <GridCell>H3</GridCell>
        </Grid>
      </GridBreakpointScope>
    )

    const ssrHtml = renderToString(createSsrTree())
    const hydrateHost = document.createElement("div")
    hydrateHost.innerHTML = ssrHtml
    document.body.appendChild(hydrateHost)

    let hydratedRoot: Root | null = null
    const recoverableErrors: unknown[] = []
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    try {
      // Before hydration, base Grid works with host compiled md (768px -> 3 cols at 790px)
      const preHydrateGrid = hydrateHost.querySelector("#hydrated-vp-grid")!
      expect(countColumnTracks(preHydrateGrid)).toBe(3)

      hydratedRoot = hydrateRoot(hydrateHost, createSsrTree(), {
        onRecoverableError(error) {
          recoverableErrors.push(error)
        },
      })
      await nextFrames(4)

      expect(recoverableErrors).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
      expect(hydrateHost.querySelector("#hydrated-vp-grid")).toBe(
        preHydrateGrid,
      )
      // Post-hydration override activates seamlessly -> 2 cols (sm) at 790px
      expect(countColumnTracks(preHydrateGrid)).toBe(2)
    } finally {
      hydratedRoot?.unmount()
      hydrateHost.remove()
      errorSpy.mockRestore()
    }

    // 3. Scripts-disabled base Grid invariance (zero client JS, zero override wrappers)
    const noJsMarkup = renderToStaticMarkup(
      <Grid
        id="scripts-disabled-vp-grid"
        responsive="viewport"
        columns={{ base: 1, sm: 2, md: 3 }}
      >
        <GridCell>N1</GridCell>
        <GridCell>N2</GridCell>
        <GridCell>N3</GridCell>
      </Grid>,
    )
    const noJsSrcDoc = buildScriptsDisabledSrcDoc({
      manifests: [patternsManifest, cornerMarksManifest, gridManifest],
      scriptSentinel: "__SPIKE_NO_JS_RAN",
      extraCss: [
        `@media (width >= 40rem) { .sm\\:\\[--_grid-cols\\:var\\(--_gc-sm\\)\\] { --_grid-cols: var(--_gc-sm); } }`,
        `@media (width >= 48rem) { .md\\:\\[--_grid-cols\\:var\\(--_gc-md\\)\\] { --_grid-cols: var(--_gc-md); } }`,
      ].join("\n"),
      markup: noJsMarkup,
    })
    await withScriptsDisabledIframe(
      { srcDoc: noJsSrcDoc, width: 790, height: 200 },
      ({ doc, win }) => {
        expect(win.__SPIKE_NO_JS_RAN).toBeUndefined()
        const gridEl = doc.getElementById("scripts-disabled-vp-grid")!
        expect(
          win.getComputedStyle(gridEl).gridTemplateColumns.trim().split(/\s+/)
            .length,
        ).toBe(3)
        expect(doc.querySelector("[data-grid-bp-vp]")).toBeNull()
        expect(doc.querySelector("[data-grid-bp-cq]")).toBeNull()
      },
    )

    // 4. Invalid transient inputs & non-ascending (`md >= lg`) inputs with dev warnings
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    function ValidationHarness() {
      const [override, setOverride] = useState<ViewportOverrideProp>(undefined)

      return (
        <div className="p-4 space-y-4">
          <button
            type="button"
            data-testid="inv-empty"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOverride({ md: "" })}
          >
            Empty
          </button>
          <button
            type="button"
            data-testid="inv-abc"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOverride({ md: "abc" })}
          >
            Abc
          </button>
          <button
            type="button"
            data-testid="inv-neg"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOverride({ md: "-5px" })}
          >
            Neg
          </button>
          <button
            type="button"
            data-testid="non-ascending"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOverride({ md: "70rem" })}
          >
            md=70rem
          </button>

          <GridBreakpointScope viewport={override}>
            <Grid
              data-testid="val-grid"
              responsive="viewport"
              columns={{ base: 1, sm: 2, md: 3, lg: 4 }}
            >
              <GridCell>
                <input
                  data-testid="val-input"
                  aria-label="Validation field"
                  defaultValue="Safe"
                />
              </GridCell>
              <GridCell>2</GridCell>
              <GridCell>3</GridCell>
              <GridCell>4</GridCell>
            </Grid>
          </GridBreakpointScope>
        </div>
      )
    }

    await page.viewport(790, 800)
    const valView = await render(<ValidationHarness />)
    await nextFrames(3)

    const valGrid = valView.getByTestId("val-grid").element()
    const valInput = requireHtmlInput(
      valView.getByTestId("val-input").element(),
    )
    valInput.focus()
    valInput.value = "Keep"
    valInput.setSelectionRange(1, 3)

    for (const btnId of ["inv-empty", "inv-abc", "inv-neg"] as const) {
      warnSpy.mockClear()
      await userEvent.click(valView.getByTestId(btnId))
      await nextFrames(3)
      expect(warnSpy).toHaveBeenCalled()
      // Falls back cleanly to host compiled md (768px -> 3 cols at 790px) without losing focus
      expect(countColumnTracks(valGrid)).toBe(3)
      assertInputPreserved(
        valInput,
        "Keep",
        1,
        3,
        valView.getByTestId("val-input").element(),
      )
    }

    // Non-ascending override: md = 70rem (1120px) >= lg (64rem = 1024px)
    warnSpy.mockClear()
    await userEvent.click(valView.getByTestId("non-ascending"))
    await nextFrames(3)
    expect(warnSpy).toHaveBeenCalled()

    // Below both lg (1024) and md (1120) -> sm (2 cols)
    await page.viewport(900, 800)
    await nextFrames(3)
    expect(countColumnTracks(valGrid)).toBe(2)

    // Between lg (1024) and md (1120) -> lg (4 cols)
    await page.viewport(1060, 800)
    await nextFrames(3)
    expect(countColumnTracks(valGrid)).toBe(4)

    // Above BOTH lg (1024) and md (1120) -> static key cascade order preserved so lg STILL wins (4 cols, NOT 3)!
    await page.viewport(1200, 800)
    await nextFrames(3)
    expect(countColumnTracks(valGrid)).toBe(4)
    assertInputPreserved(
      valInput,
      "Keep",
      1,
      3,
      valView.getByTestId("val-input").element(),
    )

    await valView.unmount()
    warnSpy.mockRestore()

    // 5. Mechanism C (`ResponsiveProviderGridBridge` on #483): :root --breakpoint-md=51rem (816px) vs local ResponsiveProvider md=55rem (880px)
    function BridgePanel({ prefix }: { readonly prefix: string }) {
      const tier = useBreakpointTier({
        base: true,
        sm: true,
        md: true,
        lg: true,
      })
      return (
        <div>
          <span data-testid={`${prefix}-tier`}>{tier ?? "none"}</span>
          <Grid
            data-testid={`${prefix}-grid`}
            responsive="viewport"
            columns={{ base: 1, sm: 2, md: 3 }}
          >
            <GridCell>1</GridCell>
            <GridCell>2</GridCell>
            <GridCell>3</GridCell>
          </Grid>
        </div>
      )
    }

    document.documentElement.style.setProperty("--breakpoint-md", "51rem")
    await page.viewport(840, 800)
    await nextFrames(2)

    const bridgeView = await render(
      <div className="p-4 space-y-4">
        <BridgePanel prefix="outside" />
        <ResponsiveProvider breakpoints={{ md: "55rem" }}>
          <ResponsiveProviderGridBridge data-testid="provider-bridge">
            <BridgePanel prefix="inside" />
          </ResponsiveProviderGridBridge>
        </ResponsiveProvider>
      </div>,
    )
    await nextFrames(3)

    const outsideTier = bridgeView.getByTestId("outside-tier").element()
    const outsideGrid = bridgeView.getByTestId("outside-grid").element()
    const insideTier = bridgeView.getByTestId("inside-tier").element()
    const insideGrid = bridgeView.getByTestId("inside-grid").element()

    // At 840px (> 51rem=816px, < 55rem=880px): outside is md (3 cols), inside bridge BOTH hook & Grid stay sm (2 cols)!
    await expect.poll(() => outsideTier.textContent).toBe("md")
    expect(countColumnTracks(outsideGrid)).toBe(3)
    await expect.poll(() => insideTier.textContent).toBe("sm")
    expect(countColumnTracks(insideGrid)).toBe(2)

    // At 880px (== 55rem): BOTH inside hook & inside Grid switch to md (3 cols) together!
    await page.viewport(880, 800)
    await nextFrames(3)
    await expect.poll(() => outsideTier.textContent).toBe("md")
    expect(countColumnTracks(outsideGrid)).toBe(3)
    await expect.poll(() => insideTier.textContent).toBe("md")
    expect(countColumnTracks(insideGrid)).toBe(3)

    await bridgeView.unmount()
    expect(getAdoptedScopeSheetCount()).toBe(0)
    expect(getActiveScopeRuleCount()).toBe(0)

    // Default ResponsiveProvider without overrides adopts 0 stylesheets
    const inertBridgeView = await render(
      <ResponsiveProvider>
        <ResponsiveProviderGridBridge data-testid="inert-bridge">
          <Grid responsive="viewport" columns={{ base: 1, sm: 2, md: 3 }}>
            <GridCell>1</GridCell>
            <GridCell>2</GridCell>
          </Grid>
        </ResponsiveProviderGridBridge>
      </ResponsiveProvider>,
    )
    await nextFrames(2)
    expect(getAdoptedScopeSheetCount()).toBe(0)
    expect(getActiveScopeRuleCount()).toBe(0)
    await inertBridgeView.unmount()
  })
})
