import fs from "node:fs"
import path from "node:path"
import { gzipSync } from "node:zlib"
import { Fragment, isValidElement, Suspense, type ReactNode } from "react"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  Grid,
  GridCell,
  type GridGuides,
  type GridSolid,
} from "@/components/ui/shadcn-extended/grid"
import * as gridClipping from "@/components/ui/shadcn-extended/grid-clipping"
import * as gridGeometry from "@/components/ui/shadcn-extended/grid-geometry"

import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"
import { inspectRegistrySourceFile } from "../../../scripts/lib/invariants/source-inspection.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { gridRenderLimits } from "../../../scripts/quality/limits"
import { checkCssMirrors } from "./css-mirrors"
import { inspectGridMarkup } from "./grid-markup"

const GRID_DIR = path.join(ROOT_DIR, "registry/shadcn/ui/layout/grid")
const GRID_MANIFEST_REL = "registry/shadcn/ui/layout/grid/grid.manifest.json"
const GRID_MANIFEST_PATH = path.join(ROOT_DIR, GRID_MANIFEST_REL)

interface ClippingMarkupCensus {
  readonly scopeWrappers: number
  readonly contentCells: number
  readonly continuousGuides: number
  readonly segmentedGuides: number
  readonly clippedWindows: number
  readonly totalElements: number
  readonly cutCellAnchors: number
  readonly cutInlineStyles: number
  readonly liveCutBindings: number
  readonly gutterRefs: number
}

function inspectClippingMarkup(html: string): ClippingMarkupCensus {
  const {
    tags: openTags,
    guideTags,
    scopeWrappers,
    contentCells,
    gutterRefs,
  } = inspectGridMarkup(html)
  const segmentedGuides = guideTags.filter((m) =>
    /\bdata-segmented(?:="")?/.test(m[2] ?? ""),
  ).length
  const clippedWindows = guideTags.filter((m) =>
    /\bdata-clipped(?:="")?/.test(m[2] ?? ""),
  ).length
  const continuousGuides = guideTags.length - segmentedGuides - clippedWindows
  const cutCellAnchors = openTags.filter((m) =>
    /\bdata-solid="/.test(m[2] ?? ""),
  ).length
  const cutInlineStyles = openTags.filter((m) =>
    /--_cut-[vh]:/.test(m[2] ?? ""),
  ).length
  const liveCutBindings = openTags.filter((m) =>
    /--_g-cut-alive:/.test(m[2] ?? ""),
  ).length
  return {
    scopeWrappers,
    contentCells,
    continuousGuides,
    segmentedGuides,
    clippedWindows,
    totalElements: openTags.length,
    cutCellAnchors,
    cutInlineStyles,
    liveCutBindings,
    gutterRefs,
  }
}

describe("Grid clipping & segmentedGuides contracts", () => {
  it("resolves segmentedGuides only on enabled guide axes and emits 3, 3, 5, 5, and 7 runs on 3x2 including empty tracks", () => {
    const countGuides = (html: string) =>
      [...html.matchAll(/data-slot="grid-guide"/g)].length

    const omitted = renderToString(<Grid columns={3} rows={2} />)
    const off = renderToString(
      <Grid columns={3} rows={2} segmentedGuides={false} />,
    )
    const vertical = renderToString(
      <Grid columns={3} rows={2} segmentedGuides="vertical" />,
    )
    const horizontal = renderToString(
      <Grid columns={3} rows={2} segmentedGuides="horizontal" />,
    )
    const both = renderToString(
      <Grid columns={3} rows={2} segmentedGuides={true} />,
    )

    expect(countGuides(omitted)).toBe(3)
    expect(countGuides(off)).toBe(3)
    expect(countGuides(vertical)).toBe(5)
    expect(countGuides(horizontal)).toBe(5)
    expect(countGuides(both)).toBe(7)

    expect(omitted).not.toContain("data-segmented-guides")
    expect(off).not.toContain("data-segmented-guides")
    expect(vertical).toContain('data-segmented-guides="vertical"')
    expect(horizontal).toContain('data-segmented-guides="horizontal"')
    expect(both).toContain('data-segmented-guides="both"')

    const zeroInsetSegmented = renderToString(
      <Grid
        columns={3}
        rows={2}
        segmentedGuides={true}
        style={{ "--guide-inset": "0px" } as React.CSSProperties}
      />,
    )
    expect(countGuides(zeroInsetSegmented)).toBe(7)

    // Excluded axis cannot be segmented: guides="vertical" + segmentedGuides="horizontal" stays 2 whole lines
    const rowSpy = vi.spyOn(gridGeometry, "estimateGridRowCeiling")
    try {
      const excludedAxis = renderToString(
        <Grid
          columns={3}
          rows={2}
          guides="vertical"
          segmentedGuides="horizontal"
        />,
      )
      expect(countGuides(excludedAxis)).toBe(2)
      expect(excludedAxis).not.toContain("data-segmented-guides")
      expect(excludedAxis).not.toContain("data-segmented=")
      expect(rowSpy).toHaveBeenCalledTimes(0)
    } finally {
      rowSpy.mockRestore()
    }
  })

  it.each([
    { colStart: 1, explicitAuto: false },
    { colStart: 3, explicitAuto: false },
    { colStart: 1, explicitAuto: true },
    { colStart: 3, explicitAuto: true },
  ])(
    "distinguishes omitted and automatic row starts at column $colStart (explicitAuto=$explicitAuto)",
    ({ colStart, explicitAuto }) => {
      const props: object = {
        solid: true,
        colStart,
        colSpan: 2,
        ...(explicitAuto ? { rowStart: "auto" } : {}),
      }
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
      try {
        const html = renderToStaticMarkup(
          <Grid columns={2}>
            <GridCell {...props}>Draft</GridCell>
          </Grid>,
        )
        expect(html).toContain("Draft")
        expect(html).toContain("--_c-span:2")
        if (colStart === 1) expect(html).toContain("--_c-start:1")
        else expect(html).not.toContain("--_c-start:")
        expect(html).not.toContain("--_r-start:")
        expect(inspectClippingMarkup(html)).toMatchObject({
          continuousGuides: 1,
          clippedWindows: 0,
          cutCellAnchors: 0,
        })
        expect(warn).toHaveBeenCalledTimes(explicitAuto ? 0 : 1)
        if (!explicitAuto)
          expect(warn).toHaveBeenCalledWith(
            expect.stringContaining("requires both `colStart` and `rowStart`"),
          )
      } finally {
        warn.mockRestore()
      }
    },
  )

  it("enforces solid start requirements in types, warns in dev only for untyped missing starts, accepts explicit auto silently, and rejects forged cut props", () => {
    const validSolid: GridSolid = true
    const validAxis: GridGuides = "vertical"

    const okElements = (
      <Fragment>
        <GridCell>Plain</GridCell>
        <GridCell solid={false}>False</GridCell>
        <GridCell solid={validSolid} colStart={2} rowStart={1} colSpan={2}>
          Clipped
        </GridCell>
        <GridCell solid="vertical" colStart={1} rowStart={1} colSpan={2}>
          Vertical
        </GridCell>
        <GridCell solid="horizontal" colStart={1} rowStart={1} rowSpan={2}>
          Horizontal
        </GridCell>
        <GridCell solid colStart="auto" rowStart={1} colSpan={2}>
          Explicit auto col
        </GridCell>
        <GridCell solid colStart={2} rowStart="auto" colSpan={2}>
          Explicit auto row
        </GridCell>
      </Fragment>
    )
    const html = renderToStaticMarkup(
      <Grid columns={3} rows={2} guides={validAxis}>
        {okElements}
      </Grid>,
    )
    expect(inspectGridMarkup(html).contentCells).toBe(7)
    expect(html).toContain('data-solid="vertical"')

    // @ts-expect-error GridCell solid true requires both colStart and rowStart
    void (<GridCell solid colSpan={2} />)
    // @ts-expect-error GridCell solid true requires rowStart
    void (<GridCell solid colStart={2} colSpan={2} />)
    // @ts-expect-error GridCell solid true requires colStart
    void (<GridCell solid rowStart={1} colSpan={2} />)
    // @ts-expect-error GridCell solid horizontal requires colStart
    void (<GridCell solid="horizontal" rowStart={1} rowSpan={2} />)
    // @ts-expect-error GridCell solid vertical requires rowStart
    void (<GridCell solid="vertical" colStart={2} colSpan={2} />)
    const dynamicSolid: boolean = true
    // @ts-expect-error GridCell boolean solid may clip and requires both starts
    void (<GridCell solid={dynamicSolid} colSpan={2} />)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const missingStartHtml = renderToStaticMarkup(
        <Grid columns={3} rows={2}>
          <GridCell {...({ solid: true, colStart: 2, colSpan: 2 } as object)}>
            Untyped missing row
          </GridCell>
        </Grid>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(missingStartHtml).toContain("Untyped missing row")
      expect(missingStartHtml).toContain("--_c-start:2")
      expect(missingStartHtml).toContain("--_c-span:2")
      expect(missingStartHtml).not.toContain("data-solid")
      expect(missingStartHtml).not.toContain("data-clipped")

      // Explicit "auto" needs no warning and suspends both cuts
      warnSpy.mockClear()
      const explicitAutoHtml = renderToStaticMarkup(
        <Grid columns={3} rows={2}>
          <GridCell solid colStart="auto" rowStart={1} colSpan={2} rowSpan={2}>
            Explicit auto
          </GridCell>
        </Grid>,
      )
      expect(warnSpy).not.toHaveBeenCalled()
      expect(explicitAutoHtml).toContain("Explicit auto")
      expect(explicitAutoHtml).not.toContain("data-solid")
      expect(explicitAutoHtml).not.toContain("data-clipped")

      for (const bad of [0, -1, 1.5, Number.NaN, Infinity, -Infinity]) {
        warnSpy.mockClear()
        const invalidStartHtml = renderToStaticMarkup(
          <Grid columns={3} rows={2}>
            <GridCell solid colStart={bad} rowStart={1} colSpan={2} rowSpan={2}>
              Bad start
            </GridCell>
          </Grid>,
        )
        expect(warnSpy).toHaveBeenCalled()
        expect(invalidStartHtml).toContain("Bad start")
        expect(invalidStartHtml).not.toContain("data-solid")
        expect(invalidStartHtml).not.toContain("data-clipped")
      }

      const forgedHtml = renderToStaticMarkup(
        <Grid columns={3} rows={2}>
          <GridCell
            {...({
              "data-solid": "both",
              __gridCellBinding: {
                mode: "viewport",
                protectDirect: true,
                colStart: {
                  base: 2,
                  tiers: {},
                  tierKeys: [],
                  isResponsive: false,
                },
                cut: {
                  solidAttr: "both",
                  vars: { "--_cut-v": "--_forged-binding" },
                  classes: ["md:[--_cut-v:var(--_cv-md)]"],
                },
              },
            } as object)}
          >
            Forged
          </GridCell>
        </Grid>,
      )
      expect(forgedHtml).not.toContain("data-solid")
      expect(forgedHtml).not.toContain("--_forged")
      expect(forgedHtml).not.toContain("--_cut-v")
      expect(forgedHtml).not.toContain("__gridCellBinding")
      expect(forgedHtml).not.toContain("_grid-direct")
      expect(forgedHtml).not.toContain("--_c-start:2")
      expect(forgedHtml).not.toContain("md:[--_cut-v")
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("clips only enabled axes on a positioned 2x2 span, enforces V1 clipping, out-of-range release, and tall-to-wide flips", () => {
    const renderSolidMode = (solid: GridSolid | undefined) =>
      renderToString(
        <Grid columns={3} rows={3}>
          {solid === undefined || solid === false ? (
            <GridCell
              colStart={1}
              rowStart={1}
              colSpan={2}
              rowSpan={2}
              solid={solid}
            >
              Card
            </GridCell>
          ) : (
            <GridCell
              colStart={1}
              rowStart={1}
              colSpan={2}
              rowSpan={2}
              solid={solid}
            >
              Card
            </GridCell>
          )}
        </Grid>,
      )

    const omittedHtml = renderSolidMode(undefined)
    const falseHtml = renderSolidMode(false)
    const hOnlyHtml = renderSolidMode("horizontal")
    const vOnlyHtml = renderSolidMode("vertical")
    const bothHtml = renderSolidMode(true)

    expect(inspectClippingMarkup(omittedHtml).cutCellAnchors).toBe(0)
    expect(inspectClippingMarkup(falseHtml).cutCellAnchors).toBe(0)

    expect(hOnlyHtml).toContain('data-solid="horizontal"')
    expect(hOnlyHtml).toContain("--_cut-h:--_ch-1-3-1-3")
    expect(hOnlyHtml).not.toContain("--_cut-v:")

    expect(vOnlyHtml).toContain('data-solid="vertical"')
    expect(vOnlyHtml).toContain("--_cut-v:--_cv-1-3-1-3")
    expect(vOnlyHtml).not.toContain("--_cut-h:")

    expect(bothHtml).toContain('data-solid="both"')
    expect(bothHtml).toContain("--_cut-v:--_cv-1-3-1-3")
    expect(bothHtml).toContain("--_cut-h:--_ch-1-3-1-3")

    // V1 clipping example: A, B at (2, 1) colSpan=2 solid, C auto colSpan=2 -> only B cuts
    const v1Html = renderToString(
      <Grid columns={3}>
        <GridCell>A</GridCell>
        <GridCell colStart={2} rowStart={1} colSpan={2} solid>
          B
        </GridCell>
        <GridCell colSpan={2}>C</GridCell>
      </Grid>,
    )
    const v1Census = inspectClippingMarkup(v1Html)
    expect(v1Census.cutCellAnchors).toBe(1)
    expect(v1Html).toContain('data-solid="vertical"')
    expect(v1Html).toContain("--_cut-v:--_cv-2-4-1-2")
    expect(v1Html).not.toContain("--_cut-h:")

    // B at (3, 1) colSpan=2 solid across 4 -> 2 -> 1 -> 4 columns
    const renderColSequence = (cols: number) =>
      renderToString(
        <Grid columns={cols}>
          <GridCell colStart={1} rowStart={1}>
            A
          </GridCell>
          <GridCell colStart={3} rowStart={1} colSpan={2} solid>
            B
          </GridCell>
        </Grid>,
      )

    const at4 = renderColSequence(4)
    const at2 = renderColSequence(2)
    const at1 = renderColSequence(1)
    const backAt4 = renderColSequence(4)

    expect(at4).toContain("--_cut-v:--_cv-3-5-1-2")
    expect(inspectClippingMarkup(at2).cutCellAnchors).toBe(0)
    expect(at2).not.toContain("--_c-start:3")
    expect(inspectClippingMarkup(at1).cutCellAnchors).toBe(0)
    expect(backAt4).toBe(at4)

    const tallHtml = renderToString(
      <Grid columns={3} rows={3}>
        <GridCell colStart={1} rowStart={1} colSpan={1} rowSpan={2} solid>
          Feature
        </GridCell>
      </Grid>,
    )
    const wideHtml = renderToString(
      <Grid columns={3} rows={3}>
        <GridCell colStart={1} rowStart={1} colSpan={2} rowSpan={1} solid>
          Feature
        </GridCell>
      </Grid>,
    )
    expect(tallHtml).toContain('data-solid="horizontal"')
    expect(tallHtml).toContain("--_cut-h:--_ch-1-3-1-2")
    expect(tallHtml).not.toContain("--_cut-v:")

    expect(wideHtml).toContain('data-solid="vertical"')
    expect(wideHtml).toContain("--_cut-v:--_cv-1-3-1-2")
    expect(wideHtml).not.toContain("--_cut-h:")
  })

  it("uses the same own starts and invalid-value defaults for placement and clipping", () => {
    class Starts {
      get base() {
        return 2
      }
      sm = 1
      lg = 0
    }

    const warnings = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const html = renderToStaticMarkup(
        <Grid columns={3} rows={{ base: 1, md: 2 }}>
          <GridCell colStart={new Starts()} rowStart={1} colSpan={2} solid />
        </Grid>,
      )
      expect(warnings).toHaveBeenCalledTimes(2)
      expect(html).toContain("--_cvt-base:none")
      expect(html).toContain("--_cv-sm:--_cv-1-3-1-2")
      expect(html).not.toContain("--_cvt-md:")
      expect(html).toContain("--_cvt-lg:none")
    } finally {
      warnings.mockRestore()
    }
  })

  it("resolves responsive Resolution Cascade tiers, inherited starts, tall-to-wide flips, and widest-only eligibility in planGridClipping", () => {
    // 1. Inherited rowStart + responsive colStart & columns: B at (3, 1) colSpan=2 across base(1) -> sm(2) -> md(4)
    const widestOnlyHtml = renderToString(
      <Grid columns={{ base: 1, sm: 2, md: 4 }}>
        <GridCell />
        <GridCell solid colStart={3} rowStart={{ base: 1 }} colSpan={2} />
      </Grid>,
    )
    expect(inspectClippingMarkup(widestOnlyHtml)).toMatchObject({
      cutCellAnchors: 1,
      liveCutBindings: 1,
    })
    expect(widestOnlyHtml).toContain('data-solid="vertical"')
    expect(widestOnlyHtml).toContain("--_cvt-base:none")
    expect(widestOnlyHtml).not.toContain("--_cvt-sm:")
    expect(widestOnlyHtml).toContain("--_cv-md:--_cv-3-5-1-2")
    expect(widestOnlyHtml).toContain("--_cvt-md:initial")
    expect(widestOnlyHtml).toContain("@md/grid-space:[--_cut-v:var(--_cv-md)]")
    expect(widestOnlyHtml).toContain(
      "@md/grid-space:[--_cut-v-tier:var(--_cvt-md)]",
    )
    expect(widestOnlyHtml).toContain(
      "--_g-cut-alive:calc(1 - sign(anchor-size(--_cv-3-5-1-2 width, 0px)))",
    )
    expect(widestOnlyHtml).not.toContain("--_cut-h")
    expect(widestOnlyHtml).not.toContain("--_ch-")
    expect(widestOnlyHtml).not.toContain("--_cht-")
    expect(widestOnlyHtml).not.toContain("md:[--_")

    // 2. Responsive auto start suspends both cuts at base, inherits numeric rowStart at md
    const inheritedHtml = renderToString(
      <Grid columns={{ base: 1, md: 3 }}>
        <GridCell
          solid
          colStart={{ base: "auto", md: 2 }}
          rowStart={{ base: 1 }}
          colSpan={{ base: 1, md: 2 }}
          rowSpan={2}
        />
      </Grid>,
    )
    expect(inheritedHtml).toContain('data-solid="both"')
    expect(inheritedHtml).toContain("--_cvt-base:none")
    expect(inheritedHtml).toContain("--_cv-md:--_cv-2-4-1-3")
    expect(inheritedHtml).toContain("--_cvt-md:initial")
    expect(inheritedHtml).toContain("--_cht-base:none")
    expect(inheritedHtml).toContain("--_ch-md:--_ch-1-3-2-4")
    expect(inheritedHtml).toContain("--_cht-md:initial")
    expect(inheritedHtml).toContain("@md/grid-space:[--_cut-v:var(--_cv-md)]")
    expect(inheritedHtml).toContain("@md/grid-space:[--_cut-h:var(--_ch-md)]")
    expect(inheritedHtml).toContain(
      "--_g-cut-alive:calc(1 - sign(anchor-size(--_cv-2-4-1-3 width, 0px)))",
    )
    expect(inheritedHtml).toContain(
      "--_g-cut-alive:calc(1 - sign(anchor-size(--_ch-1-3-2-4 width, 0px)))",
    )

    // 3. Responsive tall-to-wide flip: horizontal at base, vertical at md
    const flipHtml = renderToString(
      <Grid columns={{ base: 2, md: 3 }}>
        <GridCell
          solid
          colStart={1}
          rowStart={1}
          colSpan={{ base: 1, md: 2 }}
          rowSpan={{ base: 2, md: 1 }}
        />
      </Grid>,
    )
    expect(flipHtml).toContain('data-solid="both"')
    expect(flipHtml).toContain("--_cvt-base:none")
    expect(flipHtml).toContain("--_cv-md:--_cv-1-3-1-2")
    expect(flipHtml).toContain("--_cvt-md:initial")
    expect(flipHtml).toContain("@md/grid-space:[--_cut-v:var(--_cv-md)]")
    expect(flipHtml).toContain("--_ch-base:--_ch-1-3-1-2")
    expect(flipHtml).toContain("--_ch-md:none")
    expect(flipHtml).toContain("--_cht-md:none")
    expect(flipHtml).toContain("@md/grid-space:[--_cut-h:var(--_ch-md)]")
    expect(flipHtml).toContain(
      "--_g-cut-alive:calc(1 - sign(anchor-size(--_cv-1-3-1-2 width, 0px)))",
    )
    expect(flipHtml).toContain(
      "--_g-cut-alive:calc(1 - sign(anchor-size(--_ch-1-3-1-2 width, 0px)))",
    )

    // 4. Rendered responsive solid cell wires --_cvt-base / --_cv-md / cutV / cutH classes
    const responsiveCutHtml = renderToString(
      <Grid columns={{ base: 1, md: 3 }}>
        <GridCell>A</GridCell>
        <GridCell
          colStart={{ base: "auto", md: 2 }}
          rowStart={{ base: "auto", md: 1 }}
          colSpan={{ base: 1, md: 2 }}
          solid
        >
          B
        </GridCell>
      </Grid>,
    )
    expect(responsiveCutHtml).toContain("--_cvt-base:none")
    expect(responsiveCutHtml).toContain("--_cv-md:--_cv-2-4-1-2")
    expect(responsiveCutHtml).toContain("--_cvt-md:initial")
    expect(responsiveCutHtml).toContain(
      "@md/grid-space:[--_cut-v:var(--_cv-md)]",
    )
    expect(responsiveCutHtml).toContain(
      "@md/grid-space:[--_cut-v-tier:var(--_cvt-md)]",
    )

    // 5. Anchor relocation across tiers emits distinct anchor vars & cutV tier class
    const relocateHtml = renderToString(
      <Grid columns={{ base: 2, md: 4 }}>
        <GridCell colStart={{ base: 1, md: 3 }} rowStart={1} colSpan={2} solid>
          Move
        </GridCell>
      </Grid>,
    )
    expect(relocateHtml).toContain("--_cv-base:--_cv-1-3-1-2")
    expect(relocateHtml).toContain("--_cv-md:--_cv-3-5-1-2")
    expect(relocateHtml).toContain("@md/grid-space:[--_cut-v:var(--_cv-md)]")
  })

  it.each([
    ["container", "@md/grid-space", "cq", "md", "vp"],
    ["viewport", "md", "vp", "@md/grid-space", "cq"],
  ] as const)(
    "emits only %s placement, square and clipping utilities for a clipped cell",
    (responsive, prefix, mode, inactivePrefix, inactiveMode) => {
      const html = renderToString(
        <Grid
          columns={3}
          rows={3}
          responsive={responsive}
          className="grid-square"
        >
          <GridCell
            colStart={{ base: 1, md: 2 }}
            rowStart={{ base: 1, md: 2 }}
            colSpan={{ base: 1, md: 2 }}
            rowSpan={{ base: 1, md: 2 }}
            solid
          />
          <GridCell colStart={3} rowStart={1} />
        </Grid>,
      )
      expect(html).toContain(`${prefix}:[--_c-start-${mode}:var(--_cs-md)]`)
      expect(html).toContain(`${prefix}:[--_r-start-${mode}:var(--_rs-md)]`)
      expect(html).toContain(`${prefix}:[--_c-span-${mode}:var(--_cp-md)]`)
      expect(html).toContain(`${prefix}:[--_r-span-${mode}:var(--_rp-md)]`)
      expect(html).toContain(
        `${prefix}:[--_sq-a-${mode}:var(--_sqa-${mode}-md)]`,
      )
      expect(html).toContain(`--_sqa-${mode}-md:auto`)
      expect(html).toContain(`${prefix}:[--_cut-v:var(--_cv-md)]`)
      expect(html).toContain(`${prefix}:[--_cut-h:var(--_ch-md)]`)
      expect(html).not.toContain(`${inactivePrefix}:[--_`)
      expect(html).not.toContain(`--_sqa-${inactiveMode}-md`)
    },
  )

  it("supports direct declarations, arrays, .map(), nested fragments with repeated local keys, async children inside cell, and conceals custom wrapper components", () => {
    function CustomWrapper() {
      return (
        <GridCell colStart={2} rowStart={1} colSpan={2} solid>
          Concealed
        </GridCell>
      )
    }

    const groupedHtml = renderToString(
      <Grid columns={3} rows={2}>
        {[
          <Fragment key="grp-a">
            <GridCell key="item">A</GridCell>
          </Fragment>,
          <Fragment key="grp-b">
            <Fragment key="inner">
              {["B"].map((label) => (
                <GridCell
                  key="item"
                  colStart={2}
                  rowStart={1}
                  colSpan={2}
                  solid
                >
                  <Suspense fallback={<span>Loading</span>}>
                    <span>{label}</span>
                  </Suspense>
                </GridCell>
              ))}
            </Fragment>
          </Fragment>,
        ]}
      </Grid>,
    )
    expect(groupedHtml).toContain('data-solid="vertical"')
    expect(groupedHtml).toContain("--_cut-v:--_cv-2-4-1-2")
    expect(groupedHtml).toContain("B")

    const keepCell = <GridCell key="item">Keep</GridCell>
    const clipCell = (
      <GridCell key="item" colStart={2} rowStart={1} colSpan={2} solid>
        Clip
      </GridCell>
    )
    const fragA = <Fragment key="a">{keepCell}</Fragment>
    const fragB = <Fragment key="b">{clipCell}</Fragment>
    const gridTree = Grid({
      columns: 3,
      rows: 2,
      children: [fragA, fragB],
    })
    const gridChildren =
      isValidElement<{ readonly children?: readonly ReactNode[] }>(gridTree) &&
      Array.isArray(gridTree.props.children)
        ? gridTree.props.children
        : []
    const content = gridChildren.find(
      (child) => isValidElement(child) && child.type === Fragment,
    )
    const mapped =
      isValidElement<{ readonly children?: readonly ReactNode[] }>(content) &&
      Array.isArray(content.props.children)
        ? content.props.children
        : []
    expect(mapped[0]).toBe(fragA)
    expect(mapped[1]).not.toBe(fragB)
    expect(isValidElement(mapped[1]) ? mapped[1].key : null).toBe("b")
    const mappedClipCell = isValidElement<{ readonly children?: ReactNode }>(
      mapped[1],
    )
      ? mapped[1].props.children
      : undefined
    expect(mappedClipCell).not.toBe(clipCell)
    expect(isValidElement(mappedClipCell) ? mappedClipCell.key : null).toBe(
      "item",
    )

    // Custom component returning a GridCell conceals its clipping declaration while still rendering cleanly without dangling cut styles
    const concealedHtml = renderToString(
      <Grid columns={3} rows={2}>
        <CustomWrapper />
      </Grid>,
    )
    expect(concealedHtml).toContain("Concealed")
    expect(concealedHtml).not.toContain("data-solid")
    expect(concealedHtml).not.toContain("data-clipped")
    expect(concealedHtml).not.toContain("--_cut-v")
  })

  it("keeps overlapping cuts combined cleanly, preserves ADR-0013 purity, and keeps manifest CSS mirrored with zero polygons", () => {
    // Partially overlapping horizontal cuts on a 3x2 grid: [1, 3) and [2, 4) -> middle [2, 3) requires BOTH anchors to release
    const overlapHtml = renderToString(
      <Grid columns={3} rows={2}>
        <GridCell
          colStart={1}
          rowStart={1}
          colSpan={2}
          rowSpan={2}
          solid="horizontal"
        >
          Left
        </GridCell>
        <GridCell
          colStart={2}
          rowStart={1}
          colSpan={2}
          rowSpan={2}
          solid="horizontal"
        >
          Right
        </GridCell>
      </Grid>,
    )
    expect(overlapHtml).toContain("--_ch-1-3-1-3")
    expect(overlapHtml).toContain("--_ch-1-3-2-4")
    expect(overlapHtml).toContain(
      "min(1, sign(anchor-size(--_ch-1-3-1-3 width, 0px)) + sign(anchor-size(--_ch-1-3-2-4 width, 0px)))",
    )

    // Identical overlapping rects share the exact same anchor name (deduplicated)
    const identicalOverlapHtml = renderToString(
      <Grid columns={3} rows={2}>
        <GridCell colStart={2} rowStart={1} colSpan={2} solid="vertical">
          Back
        </GridCell>
        <GridCell colStart={2} rowStart={1} colSpan={2} solid="vertical">
          Front
        </GridCell>
      </Grid>,
    )
    expect(identicalOverlapHtml.match(/--_cut-v:--_cv-2-4-1-2/g)?.length).toBe(
      2,
    )
    expect(identicalOverlapHtml).toContain(
      "calc(1 - sign(anchor-size(--_cv-2-4-1-2 width, 0px)))",
    )

    // ADR-0013 [no-static-jsx-inspection] across every file in grid/
    const files = fs
      .readdirSync(GRID_DIR)
      .filter((name) => name.endsWith(".ts") || name.endsWith(".tsx"))
    for (const file of files) {
      const rel = `registry/shadcn/ui/layout/grid/${file}`
      const source = fs.readFileSync(path.join(GRID_DIR, file), "utf8")
      expect(inspectRegistrySourceFile(source, rel).errors).toEqual([])
    }

    const manifest = JSON.parse(fs.readFileSync(GRID_MANIFEST_PATH, "utf8"))
    const cssText = serializeManifestCssTree(
      manifest.css as Record<string, unknown>,
    )
    expect(cssText).not.toContain("polygon(")
    expect(cssText).toContain("position-visibility: always")
    expect(cssText).toContain("--guide-horizontal-inset-start")
    expect(cssText).toContain("--guide-vertical-inset-end")
    expect(cssText).toContain("--grid-cut-vertical")
    expect(cssText).toContain("--grid-cut-horizontal")

    expect(
      checkCssMirrors([{ relPath: GRID_MANIFEST_REL, item: manifest }]).errors,
    ).toEqual([])
  })
})

describe("Grid clipping & inset budgets (GR9, GR14, 20x10 census)", () => {
  it("enforces zero scopes, zero ineligible cut geometry/elements/inline styles, and zero asymmetric-inset extra elements with +1 negative controls", () => {
    const planSpy = vi.spyOn(gridClipping, "planGridClipping")
    const partitionSpy = vi.spyOn(gridClipping, "partitionAxisGuideIntervals")
    try {
      planSpy.mockClear()
      partitionSpy.mockClear()
      const omittedHtml = renderToString(
        <Grid columns={3} rows={2}>
          <GridCell colStart={1} rowStart={1} colSpan={2} rowSpan={2}>
            Plain
          </GridCell>
          <GridCell
            colStart={2}
            rowStart={1}
            colSpan={2}
            rowSpan={2}
            solid={false}
          >
            Off
          </GridCell>
        </Grid>,
      )
      const omittedCensus = inspectClippingMarkup(omittedHtml)
      expect(planSpy).toHaveBeenCalledTimes(gridRenderLimits.GR9)
      expect(partitionSpy).toHaveBeenCalledTimes(gridRenderLimits.GR9)
      expect(omittedCensus.scopeWrappers).toBe(gridRenderLimits.GR5)
      expect(omittedCensus.clippedWindows).toBe(gridRenderLimits.GR9)
      expect(omittedCensus.totalElements).toBe(7)
      expect(omittedCensus.cutCellAnchors).toBe(gridRenderLimits.GR9)
      expect(omittedCensus.cutInlineStyles).toBe(gridRenderLimits.GR9)
      expect(omittedCensus.liveCutBindings).toBe(gridRenderLimits.GR9)

      // 2. Permanently clamped 1-track span (colStart=2, colSpan=2 on columns=2 -> 1 col; plus 1x1 solid)
      partitionSpy.mockClear()
      const clampedHtml = renderToString(
        <Grid columns={2} rows={2}>
          <GridCell
            colStart={2}
            rowStart={1}
            colSpan={2}
            rowSpan={1}
            solid="vertical"
          >
            Clamped
          </GridCell>
          <GridCell colStart={1} rowStart={2} colSpan={1} rowSpan={1} solid>
            Single
          </GridCell>
        </Grid>,
      )
      const clampedCensus = inspectClippingMarkup(clampedHtml)
      expect(partitionSpy).toHaveBeenCalledTimes(gridRenderLimits.GR9)
      expect(clampedCensus.clippedWindows).toBe(gridRenderLimits.GR9)
      expect(clampedCensus.cutCellAnchors).toBe(gridRenderLimits.GR9)
      expect(clampedCensus.cutInlineStyles).toBe(gridRenderLimits.GR9)

      // 3. Inactive guide axis (guides="vertical" with solid="horizontal", and guides={false} with solid={true})
      partitionSpy.mockClear()
      const inactiveAxisHtml = renderToString(
        <Grid columns={3} rows={2} guides="vertical">
          <GridCell
            colStart={1}
            rowStart={1}
            colSpan={2}
            rowSpan={2}
            solid="horizontal"
          >
            Inactive H
          </GridCell>
        </Grid>,
      )
      const guidesOffHtml = renderToString(
        <Grid columns={3} rows={2} guides={false}>
          <GridCell colStart={1} rowStart={1} colSpan={2} rowSpan={2} solid>
            Guides off
          </GridCell>
        </Grid>,
      )
      expect(partitionSpy).toHaveBeenCalledTimes(gridRenderLimits.GR9)
      expect(inspectClippingMarkup(inactiveAxisHtml).cutCellAnchors).toBe(
        gridRenderLimits.GR9,
      )
      expect(inspectClippingMarkup(inactiveAxisHtml).cutInlineStyles).toBe(
        gridRenderLimits.GR9,
      )
      expect(inspectClippingMarkup(guidesOffHtml).cutCellAnchors).toBe(
        gridRenderLimits.GR9,
      )
      expect(inspectClippingMarkup(guidesOffHtml).cutInlineStyles).toBe(
        gridRenderLimits.GR9,
      )

      const symHtml = renderToString(<Grid columns={3} rows={2} />)
      const asymHtml = renderToString(
        <Grid
          columns={3}
          rows={2}
          style={
            {
              "--guide-horizontal-inset-start": "16px",
              "--guide-horizontal-inset-end": "4px",
              "--guide-vertical-inset-start": "12px",
              "--guide-vertical-inset-end": "0px",
            } as React.CSSProperties
          }
        />,
      )
      const symCensus = inspectClippingMarkup(symHtml)
      const asymCensus = inspectClippingMarkup(asymHtml)
      expect(asymCensus).toEqual(symCensus)
      expect(asymCensus.totalElements - symCensus.totalElements).toBe(
        gridRenderLimits.GR14,
      )

      // +1 Negative control: adding one eligible cut triggers exact partitionAxisGuideIntervals work and is caught
      planSpy.mockClear()
      partitionSpy.mockClear()
      const positiveHtml = renderToString(
        <Grid columns={3} rows={2}>
          <GridCell
            colStart={1}
            rowStart={1}
            colSpan={2}
            rowSpan={1}
            solid="vertical"
          >
            Active cut
          </GridCell>
        </Grid>,
      )
      expect(planSpy).toHaveBeenCalledTimes(gridRenderLimits.GR9 + 1)
      expect(partitionSpy).toHaveBeenCalledTimes(gridRenderLimits.GR9 + 1)
      expect(partitionSpy).toHaveBeenCalledWith(expect.anything(), 2, false)
      const positiveCensus = inspectClippingMarkup(positiveHtml)
      expect(positiveCensus.scopeWrappers).toBe(gridRenderLimits.GR5)
      expect(positiveCensus.cutCellAnchors).toBe(gridRenderLimits.GR9 + 1)
      expect(positiveCensus.cutInlineStyles).toBe(gridRenderLimits.GR9 + 1)
      expect(positiveCensus.liveCutBindings).toBe(gridRenderLimits.GR9 + 1)
    } finally {
      planSpy.mockRestore()
      partitionSpy.mockRestore()
    }
  })

  it("separates content, guide, cut, shared CSS, and inline costs across 0, 2, 10, 50, and 100 positioned cuts on 20x10", () => {
    const manifest = JSON.parse(fs.readFileSync(GRID_MANIFEST_PATH, "utf8"))
    const sharedCss = serializeManifestCssTree(
      manifest.css as Record<string, unknown>,
    )
    const sharedCssGzipBytes = gzipSync(Buffer.from(sharedCss, "utf8"), {
      level: 9,
    }).byteLength
    expect(sharedCssGzipBytes).toBeGreaterThan(0)

    const counts = [0, 2, 10, 50, 100] as const
    const results = counts.map((cutCount) => {
      const cells: ReactNode[] = []
      for (let i = 0; i < 100; i += 1) {
        const row = Math.floor(i / 10) + 1
        const col = (i % 10) * 2 + 1
        if (i < cutCount) {
          cells.push(
            <GridCell
              key={i}
              colStart={col}
              rowStart={row}
              colSpan={2}
              solid="vertical"
            >
              {i}
            </GridCell>,
          )
        } else {
          cells.push(
            <GridCell key={i} colSpan={2}>
              {i}
            </GridCell>,
          )
        }
      }
      const html = renderToString(
        <Grid columns={20} rows={10}>
          {cells}
        </Grid>,
      )
      return {
        cutCount,
        census: inspectClippingMarkup(html),
        htmlGzipBytes: gzipSync(Buffer.from(html, "utf8"), { level: 9 })
          .byteLength,
      }
    })

    // 0 cuts: exact 28 continuous interior guides (19 V + 9 H), 0 cut windows, 0 cut anchors
    expect(results[0].census.contentCells).toBe(100)
    expect(results[0].census.continuousGuides).toBe(28)
    expect(results[0].census.clippedWindows).toBe(0)
    expect(results[0].census.cutCellAnchors).toBe(0)
    expect(results[0].census.cutInlineStyles).toBe(0)

    // 2, 10, 50, 100 cuts: each keeps 100 content cells, 0 scope wrappers, exact cutCellAnchors === cutCount, and strictly flat depth-1 windows
    for (const entry of results) {
      expect(entry.census.contentCells).toBe(100)
      expect(entry.census.scopeWrappers).toBe(gridRenderLimits.GR5)
      expect(entry.census.cutCellAnchors).toBe(entry.cutCount)
      expect(entry.census.cutInlineStyles).toBe(entry.cutCount)
      expect(entry.census.liveCutBindings).toBe(entry.cutCount)
      // Host, gutter, cells and guides plus one shared inset reference for any cuts.
      const guides = entry.census.continuousGuides + entry.census.clippedWindows
      expect(entry.census.totalElements).toBe(
        102 + guides + (entry.cutCount > 0 ? 1 : 0),
      )
    }

    // At 100 cuts: 9 unclipped vertical lines + 9 unclipped horizontal lines = 18 continuous guides; 10 clipped vertical lines x 10 rows = 100 flat windows
    expect(results[4].census.continuousGuides).toBe(18)
    expect(results[4].census.clippedWindows).toBe(100)
    expect(results[4].census.totalElements).toBe(221)
  })
})
