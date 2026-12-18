import fs from "node:fs"
import path from "node:path"
import { createRef, Fragment } from "react"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Container } from "@/components/ui/shadcn-extended/container"
import {
  CORNER_MARKS_FINISHES,
  CornerMarks,
} from "@/components/ui/shadcn-extended/corner-marks"
import {
  GRID_BREAKPOINTS,
  GRID_DECORATION_MARKER,
  Grid,
  GridCell,
  GridMark,
  type GridMarkCoord,
  type GridMarkProps,
  type GridMarkResponsiveCoord,
} from "@/components/ui/shadcn-extended/grid"
import { Section } from "@/components/ui/shadcn-extended/section"

import cornerMarksManifest from "../../../registry/shadcn/ui/layout/corner-marks.manifest.json"
import gridManifest from "../../../registry/shadcn/ui/layout/grid/grid.manifest.json"
import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"
import {
  cornerMarkLimits,
  gridRenderLimits,
  pageEdgeLimits,
} from "../../../scripts/quality/limits"
import { inspectRegistrySourceFile } from "../../../scripts/lib/invariants/source-inspection.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import {
  measureFlight,
  gzip9Bytes,
  clientGzip9Bytes,
} from "../../setup/layout/production"
import {
  bundleFixture,
  findActiveModulesMatching,
} from "../../setup/rolldown-bundle-helper"
import { checkCssMirrors } from "./css-mirrors"
import { inspectGridMarkup, gridTags } from "./grid-markup"

const GRID_DIR = path.join(ROOT_DIR, "registry/shadcn/ui/layout/grid")
const GRID_MANIFEST_REL = "registry/shadcn/ui/layout/grid/grid.manifest.json"

function measureMarkupElements(html: string) {
  const {
    tags,
    gridHosts,
    scopeWrappers,
    contentCells,
    totalGuides,
    gutterRefs,
    markElements,
    cornerMarks,
  } = inspectGridMarkup(html)
  const countAttr = (pattern: RegExp) =>
    tags.filter((m) => pattern.test(m[2] ?? "")).length

  return {
    total: tags.length,
    grids: gridHosts,
    scopes: scopeWrappers,
    cells: contentCells,
    guides: totalGuides,
    gutters: gutterRefs,
    marks: markElements,
    markProbes: countAttr(/\bdata-grid-mark-probe=/),
    cornerMarks,
    cornerGates: countAttr(/\bdata-grid-corner-gate\b/),
    sections: countAttr(/\bdata-slot="section"/),
    containers: countAttr(/\bdata-slot="container"/),
  }
}

function minifyCssForBudget(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>+~])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim()
}

describe("GridMark SSR contract, types, validation, and priority wiring", () => {
  it("reuses line measurements as fixed marks fill the grid beside a responsive mark and corners", () => {
    const renderMarks = (count: number) =>
      measureMarkupElements(
        renderToStaticMarkup(
          <Grid columns={10} rows={10} cornerMarks="dots">
            <GridMark x={{ base: 1, md: "end" }} y={1} />
            {Array.from({ length: count }, (_, i) => (
              <GridMark
                key={i}
                x={(i % 10) + 1}
                y={((i + Math.floor(i / 10)) % 10) + 1}
              />
            ))}
          </Grid>,
        ),
      )
    const diagonal = renderMarks(10)
    const full = renderMarks(100)
    expect(full.marks).toBe(101)
    expect(full.markProbes).toBe(diagonal.markProbes)
    expect(full.total - diagonal.total).toBe(90)
  })

  it("does not probe every empty row before an isolated cell with guides off", () => {
    const probes = (rowStart: number) =>
      measureMarkupElements(
        renderToStaticMarkup(
          <Grid columns={2} guides={false}>
            <GridCell colStart={1} rowStart={rowStart} />
            <GridMark x={1} y="end" />
          </Grid>,
        ),
      ).markProbes
    expect(probes(1000)).toEqual(probes(10))
  })

  it("scales end probes with possible boundaries instead of the height of two equal spans", () => {
    const probes = (span: number) =>
      measureMarkupElements(
        renderToStaticMarkup(
          <Grid columns={1} guides={false}>
            <GridCell rowSpan={span} />
            <GridCell rowSpan={span} />
            <GridMark x={1} y="end" />
          </Grid>,
        ),
      ).markProbes
    expect(probes(1000)).toEqual(probes(10))
  })

  it("ignores an unused guide hint when placing an end mark after grouped cells", () => {
    function Group() {
      return (
        <>
          <GridCell />
          <GridCell />
        </>
      )
    }
    const renderGroup = (guideRows?: number) =>
      renderToStaticMarkup(
        <Grid columns={2} guides={false} guideRows={guideRows}>
          <Group />
          <GridMark x={1} y="end" />
        </Grid>,
      )
    expect(renderGroup(1000).length).toBe(renderGroup().length)
  })

  it("checks a single end for a stack of visible full-width cells", () => {
    const probes = (count: number) =>
      measureMarkupElements(
        renderToStaticMarkup(
          <Grid columns={2} guides={false}>
            {Array.from({ length: count }, (_, i) => (
              <GridCell key={i} colSpan={2} rowSpan={2 ** (i + 2)} />
            ))}
            <GridMark x={1} y="end" />
          </Grid>,
        ),
      ).markProbes
    expect(probes(10)).toEqual(probes(2))
  })

  it("avoids a probe for every subset of tall auto-placed cells", () => {
    const probes = (count: number) =>
      measureMarkupElements(
        renderToStaticMarkup(
          <Grid columns={2} guides={false}>
            {Array.from({ length: count }, (_, i) => (
              <GridCell key={i} rowSpan={2 ** i} />
            ))}
            <GridMark x={1} y="end" />
          </Grid>,
        ),
      ).markProbes
    expect(probes(10)).toBeLessThanOrEqual(probes(5) * 2)
  })

  it("shares moving lines and keeps priority markup proportional as responsive rows fill", () => {
    const renderRows = (count: number) => {
      const html = renderToStaticMarkup(
        <Grid columns={10} rows={10} cornerMarks="dots">
          {Array.from({ length: count }, (_, i) => {
            const x = (i % 10) + 1
            const y = ((i + Math.floor(i / 10)) % 10) + 1
            return (
              <GridMark
                key={i}
                x={{ base: x, md: 11 - x }}
                y={{ base: y, md: 11 - y }}
              />
            )
          })}
        </Grid>,
      )
      return { bytes: Buffer.byteLength(html), ...measureMarkupElements(html) }
    }
    const diagonal = renderRows(10)
    const half = renderRows(50)
    const full = renderRows(100)
    expect(full.marks).toBe(100)
    expect.soft(full.total - diagonal.total).toBe(90)
    expect(full.bytes).toBeLessThan(half.bytes * 2.5)
  })

  it("bounds priority markup when different subsets move at three breakpoints", () => {
    const tiers = ["sm", "md", "lg"] as const
    const renderRows = (count: number) =>
      renderToStaticMarkup(
        <Grid columns={10} rows={10}>
          {Array.from({ length: count }, (_, i) => {
            const destination = (i * 37 + 9) % 100
            return (
              <GridMark
                key={i}
                x={{
                  base: (i % 10) + 1,
                  [tiers[i % 3]]: (destination % 10) + 1,
                }}
                y={{
                  base: Math.floor(i / 10) + 1,
                  [tiers[Math.floor(i / 3) % 3]]:
                    Math.floor(destination / 10) + 1,
                }}
              />
            )
          })}
        </Grid>,
      )
    expect(Buffer.byteLength(renderRows(100))).toBeLessThan(
      Buffer.byteLength(renderRows(50)) * 2.5,
    )
  })

  it("renders aria-hidden grid-mark span with default crosshair, dots, custom children, and spread protection", () => {
    const spanRef = createRef<HTMLSpanElement>()
    const forgedSpread: Record<string, unknown> = {
      "data-slot": "fake-mark",
      "data-finish": "dots",
      "aria-hidden": "false",
      tabIndex: 0,
      inert: false,
      render: "nope",
      asChild: true,
      __gridMarkBinding: { showExpr: "0" },
      "data-testid": "safe-mark",
      "data-category": "accent",
    }
    const narrowedSpread: { readonly id: string; readonly className?: string } =
      Object.assign(
        { id: "mark-narrow", className: "[--mark-color:var(--primary)]" },
        {
          "data-slot": "forged-narrow",
          "data-finish": "custom",
          "aria-hidden": "false",
        },
      )

    const html = renderToStaticMarkup(
      <Grid columns={3} rows={2}>
        <GridMark x={4} y={3} ref={spanRef} {...(forgedSpread as object)} />
        <GridMark x={2} y={2} finish="dots" {...narrowedSpread} />
        <GridMark x="start" y="end">
          <svg width="10" height="10" aria-hidden="true" />
        </GridMark>
      </Grid>,
    )

    expect(html).toContain('data-slot="grid-mark"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('data-finish="crosshair"')
    expect(html).toContain('data-finish="dots"')
    expect(html).toContain('data-finish="custom"')
    expect(html).toContain('data-testid="safe-mark"')
    expect(html).toContain('data-category="accent"')
    expect(html).toContain('id="mark-narrow"')
    expect(html).toContain("<svg")
    expect(html).not.toContain("fake-mark")
    expect(html).not.toContain("forged-narrow")
    expect(html).not.toContain('aria-hidden="false"')
    expect(html).not.toMatch(/tabindex=/i)
    expect(html).not.toContain("__gridMarkBinding")
    expect(html).not.toContain("asChild")
  })

  it("enforces responsive coordinate types, base requirement, registered keys, and explicit mode narrowing", () => {
    const containerKeys = Object.keys(GRID_BREAKPOINTS.container)
    const viewportKeys = Object.keys(GRID_BREAKPOINTS.viewport)
    expect(containerKeys).toEqual([
      "3xs",
      "2xs",
      "xs",
      "sm",
      "md",
      "lg",
      "xl",
      "2xl",
      "3xl",
      "4xl",
      "5xl",
      "6xl",
      "7xl",
    ])
    expect(viewportKeys).toEqual(["sm", "md", "lg", "xl", "2xl"])
    for (const key of containerKeys) {
      const entry =
        GRID_BREAKPOINTS.container[
          key as keyof typeof GRID_BREAKPOINTS.container
        ]
      expect(entry.markX).toContain(`@${key}/grid-space:`)
      expect(entry.markY).toContain(`@${key}/grid-space:`)
      expect(entry.cutV).toContain(`@${key}/grid-space:`)
      expect(entry.cutH).toContain(`@${key}/grid-space:`)
    }
    for (const key of viewportKeys) {
      const entry =
        GRID_BREAKPOINTS.viewport[key as keyof typeof GRID_BREAKPOINTS.viewport]
      expect(entry.markX).toContain(`${key}:`)
      expect(entry.markY).toContain(`${key}:`)
      expect(entry.cutV).toContain(`${key}:`)
      expect(entry.cutH).toContain(`${key}:`)
    }

    const scalarCoord: GridMarkCoord = "end"
    const unionMark: GridMarkProps = {
      x: { base: 2, "3xs": 1, md: 4, "7xl": "end" },
      y: { base: 1, lg: "end" },
    }
    const containerNarrowed: GridMarkProps<"container"> = {
      x: { base: 2, "3xs": 3, md: 4 },
      y: { base: "start", "6xl": "end" },
    }
    const viewportNarrowed: GridMarkProps<"viewport"> = {
      x: { base: 2, md: 4 },
      y: scalarCoord,
    }
    const html = renderToStaticMarkup(
      <>
        <Grid columns={4} rows={3}>
          <GridMark {...unionMark} />
          <GridMark {...containerNarrowed} />
        </Grid>
        <Grid columns={4} rows={3} responsive="viewport">
          <GridMark {...viewportNarrowed} />
        </Grid>
      </>,
    )
    expect(measureMarkupElements(html)).toMatchObject({
      grids: 2,
      scopes: 0,
      marks: 3,
    })

    const defaultCoord: GridMarkResponsiveCoord = {
      base: 1,
      "3xs": 2,
      md: "end",
    }
    const containerCoord: GridMarkResponsiveCoord<"container"> = {
      base: "start",
      "3xs": 2,
      "7xl": "end",
    }
    const viewportCoord: GridMarkResponsiveCoord<"viewport"> = {
      base: 1,
      sm: 2,
      "2xl": "end",
    }
    const narrowedCoordsHtml = renderToStaticMarkup(
      <>
        <Grid columns={4} rows={3}>
          <GridMark<"container"> x={containerCoord} y={defaultCoord} />
        </Grid>
        <Grid columns={4} rows={3} responsive="viewport">
          <GridMark<"viewport"> x={viewportCoord} y={1} />
        </Grid>
      </>,
    )
    expect(measureMarkupElements(narrowedCoordsHtml)).toMatchObject({
      grids: 2,
      scopes: 0,
      marks: 2,
    })

    // @ts-expect-error GridMark requires both x and y coordinates
    void (<GridMark x={2} />)
    // @ts-expect-error GridMark requires both x and y coordinates
    void (<GridMark y={2} />)
    // @ts-expect-error Responsive x requires base key
    void (<GridMark x={{}} y={1} />)
    // @ts-expect-error Responsive y requires base key
    void (<GridMark x={1} y={{ md: 2 }} />)
    // @ts-expect-error Reject unknown breakpoint names
    void (<GridMark x={{ base: 1, tablet: 2 }} y={1} />)
    // @ts-expect-error Reject inline width keys such as 420px
    void (<GridMark x={{ base: 1, "420px": 2 }} y={1} />)
    // @ts-expect-error Container mode GridMark rejects unknown breakpoint names
    void (<GridMark<"container"> x={{ base: 1, tablet: 2 }} y={1} />)
    const badContainerCoord: GridMarkResponsiveCoord<"container"> = {
      base: 1,
      // @ts-expect-error Container mode GridMarkResponsiveCoord rejects inline width keys
      "420px": 2,
    }
    void badContainerCoord
    // @ts-expect-error Viewport mode GridMark rejects container-only key 3xs
    void (<GridMark<"viewport"> x={{ base: 1, "3xs": 2 }} y={1} />)
    // @ts-expect-error Viewport mode GridMark rejects container-only key 7xl
    void (<GridMark<"viewport"> x={{ base: 1, "7xl": 2 }} y={1} />)
    const badViewportCoord: GridMarkResponsiveCoord<"viewport"> = {
      base: 1,
      // @ts-expect-error Viewport mode GridMarkResponsiveCoord rejects container-only key 3xs
      "3xs": 2,
    }
    void badViewportCoord
    // @ts-expect-error GridMark finish only allows crosshair or dots
    void (<GridMark x={1} y={1} finish="crop" />)
    // @ts-expect-error Reserved data-slot cannot be overridden
    void (<GridMark x={1} y={1} data-slot="custom" />)
    // @ts-expect-error Reserved data-finish cannot be overridden
    void (<GridMark x={1} y={1} data-finish="dots" />)
    // @ts-expect-error GridMark owns the sizing mode
    void (<GridMark x={1} y={1} data-grid-mark-sized="" />)
    // @ts-expect-error Reserved aria-hidden cannot be overridden
    void (<GridMark x={1} y={1} aria-hidden={false} />)
    // @ts-expect-error Decorative marks cannot enter the tab order
    void (<GridMark x={1} y={1} tabIndex={0} />)
    // @ts-expect-error V1 omits render prop on GridMark
    void (<GridMark x={1} y={1} render={<div />} />)
    // @ts-expect-error V1 omits asChild prop on GridMark
    void (<GridMark x={1} y={1} asChild />)
  })

  it("warns only in development on invalid scalar/tier coordinates, hides mark, reserves nothing, and recovers at valid tiers", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const originalEnv = process.env.NODE_ENV
    try {
      const invalids: unknown[] = [
        0,
        -2,
        1.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        "middle",
      ]
      for (const bad of invalids) {
        warnSpy.mockClear()
        const html = renderToStaticMarkup(
          <Grid columns={3} rows={2} cornerMarks="crosshair">
            <GridMark x={bad as GridMarkCoord} y={1} />
          </Grid>,
        )
        expect(warnSpy).toHaveBeenCalled()
        expect(html).toContain("--_m-show:0")
        const counts = measureMarkupElements(html)
        expect(counts.markProbes).toBe(0)
        expect(counts.cornerGates).toBe(0)
        expect(counts.cornerMarks).toBe(1)
      }

      // Responsive recovery: invalid base recovers at md; unknown key warns and is ignored.
      warnSpy.mockClear()
      const recoverHtml = renderToStaticMarkup(
        <Grid columns={4} rows={2}>
          <GridMark
            x={
              {
                base: 0,
                sm: -1,
                md: 4,
                "420px": 2,
              } as unknown as GridMarkCoord
            }
            y={{ base: 1, lg: "end" }}
          />
        </Grid>,
      )
      expect(warnSpy).toHaveBeenCalled()
      expect(recoverHtml).toContain("--_mxk-base:0")
      expect(recoverHtml).toContain("--_mxk-c-md:3")
      expect(recoverHtml).toContain("--_mxc-c-md:4")
      expect(recoverHtml).toContain(
        "@md/grid-space:[--_mxc-cq:var(--_mxc-c-md)]",
      )
      expect(recoverHtml).toContain("md:[--_mxc-vp:var(--_mxc-v-md)]")
      expect(recoverHtml).not.toContain("420px")

      process.env.NODE_ENV = "production"
      warnSpy.mockClear()
      const prodHtml = renderToStaticMarkup(
        <Grid columns={3} rows={2}>
          <GridMark x={0} y={Number.NaN} />
        </Grid>,
      )
      expect(warnSpy).not.toHaveBeenCalled()
      expect(prodHtml).toContain("--_m-show:0")
    } finally {
      process.env.NODE_ENV = originalEnv
      warnSpy.mockRestore()
    }
  })

  it("does not attach @container/grid-space when a responsive mark is always invalid", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const invalidResponsiveHtml = renderToStaticMarkup(
        <Grid columns={3}>
          <GridMark x={{ base: 0, md: -1 }} y={1} />
        </Grid>,
      )
      const gridTag = gridTags(invalidResponsiveHtml).find((m) =>
        /\bdata-slot="grid"/.test(m[2] ?? ""),
      )
      expect(gridTag).toBeDefined()
      expect(gridTag![2]).not.toContain("@container/grid-space")
      expect(invalidResponsiveHtml).not.toContain("@container/grid-space")
      expect(invalidResponsiveHtml).toContain("--_m-show:0")

      const invalidOtherAxisHtml = renderToStaticMarkup(
        <Grid columns={3}>
          <GridMark x={{ base: 1, md: 2 }} y={0} />
        </Grid>,
      )
      expect(invalidOtherAxisHtml).not.toContain("@container/grid-space")

      const recoverableResponsiveHtml = renderToStaticMarkup(
        <Grid columns={3}>
          <GridMark x={{ base: 0, md: 2 }} y={1} />
        </Grid>,
      )
      expect(recoverableResponsiveHtml).toContain("@container/grid-space")
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("emits exactly one dev warning across missing/undefined/invalid base cases and keeps element auto separate from probe numeric rewrite", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      // 1. { base: undefined, md: 3 } — exact 1 missing-base warning, element preserves auto, probe rewrites auto -> 1 (single-mode, silent)
      warnSpy.mockClear()
      const undefBaseHtml = renderToStaticMarkup(
        <Grid columns={4} rows={2}>
          <GridMark
            x={{ base: undefined, md: 3 } as unknown as GridMarkCoord}
            y={1}
          />
          <GridMark x={2} y={1} />
        </Grid>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("Missing `base`")
      const markTags = gridTags(undefBaseHtml).filter((m) =>
        /\bdata-slot="grid-mark"/.test(m[2] ?? ""),
      )
      expect(markTags[0]?.[2]).toContain("--_mxc-base:auto")
      expect(markTags[0]?.[2]).toContain("--_mxk-base:0")
      expect(markTags[0]?.[2]).toContain("--_mxc-c-md:3")
      const responsiveProbe = gridTags(undefBaseHtml).find((m) =>
        /\bdata-grid-mark-probe="r"[^>]*--_mxk-base:0/.test(m[2] ?? ""),
      )
      expect(responsiveProbe).toBeDefined()
      expect(responsiveProbe![2]).toContain("--_mxc-base:1")
      expect(responsiveProbe![2]).toContain("--_mxc-c-md:3")
      expect(responsiveProbe![2]).toContain("@md/grid-space:")
      expect(responsiveProbe![2]).not.toContain("--_mxc-v-md")

      // 2. { md: 3 } — exact 1 missing-base warning
      warnSpy.mockClear()
      const omittedBaseHtml = renderToStaticMarkup(
        <Grid columns={4} rows={2}>
          <GridMark x={{ md: 3 } as unknown as GridMarkCoord} y={1} />
        </Grid>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("Missing `base`")
      expect(omittedBaseHtml).toContain("--_mxc-base:auto")
      expect(omittedBaseHtml).toContain("--_mxk-base:0")
      expect(omittedBaseHtml).toContain("--_mxc-c-md:3")

      // 3. scalar x={undefined} — exact 1 invalid-value warning
      warnSpy.mockClear()
      const scalarUndefHtml = renderToStaticMarkup(
        <Grid columns={4} rows={2}>
          <GridMark x={undefined as unknown as GridMarkCoord} y={1} />
        </Grid>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
        "Invalid `GridMark.x`",
      )
      expect(scalarUndefHtml).toContain("--_m-show:0")

      // 4. { base: 0, md: 3 } — exact 1 invalid-base warning (no missing-base warning)
      warnSpy.mockClear()
      const invalidBaseHtml = renderToStaticMarkup(
        <Grid columns={4} rows={2}>
          <GridMark x={{ base: 0, md: 3 }} y={1} />
        </Grid>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
        "Invalid `GridMark.x.base`",
      )
      expect(invalidBaseHtml).toContain("--_mxc-base:auto")
      expect(invalidBaseHtml).toContain("--_mxk-base:0")
      expect(invalidBaseHtml).toContain("--_mxc-c-md:3")

      // 5. Viewport mode probe uses single-mode viewport vars/classes, rewrites "end" auto -> 1, and stays silent on container-only keys
      warnSpy.mockClear()
      const viewportProbeHtml = renderToStaticMarkup(
        <Grid responsive="viewport" columns={4} rows={2}>
          <GridMark x={{ base: "end", "3xs": 2, md: 3 }} y={1} />
          <GridMark x={2} y={1} />
        </Grid>,
      )
      expect(warnSpy).not.toHaveBeenCalled()
      const viewportMarkTags = gridTags(viewportProbeHtml).filter((m) =>
        /\bdata-slot="grid-mark"/.test(m[2] ?? ""),
      )
      expect(viewportMarkTags[0]?.[2]).toContain("--_mxc-base:auto")
      expect(viewportMarkTags[0]?.[2]).toContain("--_mxk-base:2")
      const viewportProbe = gridTags(viewportProbeHtml).find((m) =>
        /\bdata-grid-mark-probe="r"[^>]*--_mxk-base:2/.test(m[2] ?? ""),
      )
      expect(viewportProbe).toBeDefined()
      expect(viewportProbe![2]).toContain("--_mxc-base:1")
      expect(viewportProbe![2]).toContain("--_mxc-v-md:3")
      expect(viewportProbe![2]).toContain("md:[--_mxc-vp:var(--_mxc-v-md)]")
      expect(viewportProbe![2]).not.toContain("--_mxc-c-md")
      expect(viewportProbe![2]).not.toContain("3xs")

      // 6. Non-base invalid tier forwards the tier name into the dev warning
      warnSpy.mockClear()
      const invalidTierHtml = renderToStaticMarkup(
        <Grid columns={4} rows={2}>
          <GridMark x={{ base: 1, sm: -1 }} y={1} />
        </Grid>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
        "Invalid `GridMark.x.sm`",
      )
      expect(invalidTierHtml).toContain("--_mxc-base:1")
      expect(invalidTierHtml).toContain("--_mxc-c-sm:auto")
      expect(invalidTierHtml).toContain("--_mxk-c-sm:0")

      // 7. Out-of-order keys emit canonical breakpoint order and silent probe collection avoids duplicate missing-base/unknown warnings
      warnSpy.mockClear()
      const outOfOrderHtml = renderToStaticMarkup(
        <Grid responsive="viewport" columns={4} rows={2}>
          <GridMark
            x={
              { lg: 4, sm: 2, "3xs": 1, unknown: 9 } as unknown as GridMarkCoord
            }
            y={1}
          />
          <GridMark x={2} y={1} />
        </Grid>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(2)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("Missing `base`")
      expect(String(warnSpy.mock.calls[1]?.[0])).toContain('"unknown"')
      const orderedMarkTag = gridTags(outOfOrderHtml).find((m) =>
        /\bdata-slot="grid-mark"[^>]*--_mxk-base:0/.test(m[2] ?? ""),
      )
      expect(orderedMarkTag).toBeDefined()
      const markSmPos = orderedMarkTag![2].indexOf(
        "sm:[--_mxc-vp:var(--_mxc-v-sm)]",
      )
      const markLgPos = orderedMarkTag![2].indexOf(
        "lg:[--_mxc-vp:var(--_mxc-v-lg)]",
      )
      expect(markSmPos).toBeGreaterThan(-1)
      expect(markSmPos).toBeLessThan(markLgPos)
      const orderedProbe = gridTags(outOfOrderHtml).find((m) =>
        /\bdata-grid-mark-probe="r"[^>]*--_mxk-base:0/.test(m[2] ?? ""),
      )
      expect(orderedProbe).toBeDefined()
      const probeSmPos = orderedProbe![2].indexOf(
        "sm:[--_mxc-vp:var(--_mxc-v-sm)]",
      )
      const probeLgPos = orderedProbe![2].indexOf(
        "lg:[--_mxc-vp:var(--_mxc-v-lg)]",
      )
      expect(probeSmPos).toBeGreaterThan(-1)
      expect(probeSmPos).toBeLessThan(probeLgPos)
      expect(orderedProbe![2]).not.toContain("3xs")
      expect(orderedProbe![2]).not.toContain("unknown")
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("supports direct, array, map, and nested fragment declarations, orders probes ahead of marks, and gates CornerMarks cleanly", () => {
    const coords = [
      { id: "m1", x: 4 as const, y: 1 as const, finish: "dots" as const },
      {
        id: "m2",
        x: "end" as const,
        y: 1 as const,
        finish: "crosshair" as const,
      },
    ]

    const directHtml = renderToStaticMarkup(
      <Grid columns={3} rows={2} cornerMarks="crop">
        <GridMark x={4} y={1} finish="dots" />
        <GridMark x="end" y={1} finish="crosshair" />
      </Grid>,
    )
    const groupedHtml = renderToStaticMarkup(
      <Grid columns={3} rows={2} cornerMarks="crop">
        {[
          <Fragment key="outer">
            <Fragment>
              {coords.map((c) => (
                <GridMark key={c.id} x={c.x} y={c.y} finish={c.finish} />
              ))}
            </Fragment>
          </Fragment>,
        ]}
      </Grid>,
    )
    expect(groupedHtml).toBe(directHtml)

    // Probes must precede GridMark elements in DOM order for legal CSS Anchor Positioning.
    const firstProbeIdx = directHtml.indexOf('data-grid-mark-probe="')
    const firstMarkIdx = directHtml.indexOf('data-slot="grid-mark"')
    const cornerGateIdx = directHtml.indexOf("data-grid-corner-gate")
    expect(firstProbeIdx).toBeGreaterThan(-1)
    expect(firstMarkIdx).toBeGreaterThan(firstProbeIdx)
    expect(cornerGateIdx).toBeGreaterThan(firstMarkIdx)
    expect(directHtml).toContain("anchor-name:--_mp0")
    expect(directHtml).toContain("anchor-name:--_mp1")

    // CSS-hidden winner still emits its probe without `hidden`, reserving its point.
    const cssHiddenWinnerHtml = renderToStaticMarkup(
      <Grid columns={3} rows={2}>
        <GridMark x={2} y={2} finish="dots" className="hidden" />
        <GridMark x={2} y={2} finish="crosshair" />
      </Grid>,
    )
    const probeTags = gridTags(cssHiddenWinnerHtml).filter((m) =>
      /\bdata-grid-mark-probe=/.test(m[2] ?? ""),
    )
    expect(probeTags.length).toBeGreaterThanOrEqual(2)
    for (const tag of probeTags) {
      expect(tag[2]).not.toMatch(/\bclass="[^"]*\bhidden\b/)
    }

    // Separate keyed fragments reusing the same child key emit zero React key warnings
    // and preserve exact child references when removing the only responsive mark.
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const withResponsiveMark = renderToString(
        <Grid columns={3} rows={2}>
          <Fragment key="marks">
            <GridMark key="item" x={{ base: 2, md: 4 }} y={1} finish="dots" />
          </Fragment>
          <Fragment key="fields">
            <GridCell key="item">
              <input defaultValue="hello" />
            </GridCell>
          </Fragment>
        </Grid>,
      )
      const withoutMark = renderToString(
        <Grid columns={3} rows={2}>
          <Fragment key="marks">{null}</Fragment>
          <Fragment key="fields">
            <GridCell key="item">
              <input defaultValue="hello" />
            </GridCell>
          </Fragment>
        </Grid>,
      )
      expect(errorSpy).not.toHaveBeenCalled()
      expect(withResponsiveMark.startsWith("<div ")).toBe(true)
      expect(withoutMark.startsWith("<div ")).toBe(true)
      expect(withResponsiveMark).not.toContain('data-slot="grid-scope"')
      expect(withoutMark).not.toContain('data-slot="grid-scope"')
    } finally {
      errorSpy.mockRestore()
    }

    // Static logical corner claims suppress corners directly on 1 CornerMarks span (0 gates).
    const singleStaticCornerHtml = renderToStaticMarkup(
      <Grid columns={3} rows={2} cornerMarks="crop">
        <GridMark x="start" y="start" finish="dots" />
      </Grid>,
    )
    const singleCounts = measureMarkupElements(singleStaticCornerHtml)
    expect(singleCounts.cornerGates).toBe(0)
    expect(singleCounts.cornerMarks).toBe(1)
    expect(singleCounts.markProbes).toBe(0)
    expect(singleStaticCornerHtml).toContain(
      "--_corner-start-start:transparent",
    )

    const allFourStaticHtml = renderToStaticMarkup(
      <Grid columns={3} rows={2} cornerMarks="crosshair">
        <GridMark x="start" y="start" />
        <GridMark x="end" y="start" />
        <GridMark x="start" y="end" />
        <GridMark x="end" y="end" />
      </Grid>,
    )
    expect(measureMarkupElements(allFourStaticHtml).cornerMarks).toBe(0)
    expect(measureMarkupElements(allFourStaticHtml).cornerGates).toBe(0)
  })

  it("enforces zero scope wrappers for marks, zero unused gutter refs, ADR-0035 3-host corner budgets, and 3-host page-edge budgets (with negative controls)", async () => {
    // 1. Responsive mark alone on fixed tracks adds 0 grid-scope wrappers and 0 duplicate sets.
    const responsiveMarkFixedTracksHtml = renderToStaticMarkup(
      <Grid columns={4} rows={2}>
        <GridCell>A</GridCell>
        <GridCell>B</GridCell>
        <GridMark x={{ base: 2, md: 4 }} y={{ base: 1, lg: "end" }} />
      </Grid>,
    )
    const respCounts = measureMarkupElements(responsiveMarkFixedTracksHtml)
    expect(respCounts.scopes).toBe(gridRenderLimits.GR5)
    expect(respCounts.cells).toBe(2)
    expect(respCounts.marks).toBe(1)
    expect(responsiveMarkFixedTracksHtml).toContain("@container/grid-space")

    const viewportMarkHtml = renderToStaticMarkup(
      <Grid columns={4} rows={2} responsive="viewport">
        <GridMark<"viewport"> x={{ base: 2, md: 4 }} y={2} />
      </Grid>,
    )
    expect(measureMarkupElements(viewportMarkHtml).scopes).toBe(
      gridRenderLimits.GR3,
    )
    expect(viewportMarkHtml).toContain('data-responsive="viewport"')
    expect(viewportMarkHtml).not.toContain("@container/grid-space")

    // 2. Unused gutter ref check: 1x1 grid with guides=false + logical corner mark needs 0 gutters.
    const noGutterMarkHtml = renderToStaticMarkup(
      <Grid columns={1} guides={false}>
        <GridCell>Solo</GridCell>
        <GridMark x="start" y="end" />
      </Grid>,
    )
    expect(measureMarkupElements(noGutterMarkHtml).gutters).toBe(
      gridRenderLimits.GR11,
    )
    expect(measureMarkupElements(noGutterMarkHtml).marks).toBe(1)

    // 3. ADR-0035 3-host corner verification: >=3 standalone boxes, 3 Containers, 3 Grids (with & without marks).
    const threeHostsOffHtml = renderToStaticMarkup(
      <div>
        <div className="relative">Box 1</div>
        <div className="relative">Box 2</div>
        <div className="relative">Box 3</div>
        <Container>C1</Container>
        <Container rails>C2</Container>
        <Container rails="start">C3</Container>
        <Grid columns={2} frame={false}>
          <GridCell>G1</GridCell>
        </Grid>
        <Grid columns={2} frame="horizontal">
          <GridCell>G2</GridCell>
        </Grid>
        <Grid columns={2} frame="vertical">
          <GridCell>G3</GridCell>
        </Grid>
      </div>,
    )
    const offCounts = measureMarkupElements(threeHostsOffHtml)
    expect(offCounts.cornerMarks).toBe(cornerMarkLimits.CM2)
    expect(offCounts.marks).toBe(gridRenderLimits.GR10)
    expect(offCounts.markProbes).toBe(gridRenderLimits.GR10)
    expect(offCounts.scopes).toBe(gridRenderLimits.GR3)

    const threeHostsOnHtml = renderToStaticMarkup(
      <div>
        <div className="relative">
          Box 1<CornerMarks finish="crosshair" />
        </div>
        <div className="relative">
          Box 2<CornerMarks finish="dots" />
        </div>
        <div className="relative">
          Box 3<CornerMarks finish="crop" />
        </div>
        <Container cornerMarks="crosshair">C1</Container>
        <Container rails cornerMarks="brackets">
          C2
        </Container>
        <Container
          rails
          cornerMarks="extend"
          className="[--corner-start-end:transparent]"
        >
          C3
        </Container>
        <Grid columns={2} cornerMarks="crosshair">
          <GridCell>G1</GridCell>
        </Grid>
        <Grid
          columns={2}
          cornerMarks="crop"
          className="[--corner-end-end:transparent]"
        >
          <GridCell>G2</GridCell>
        </Grid>
        <Grid columns={2} cornerMarks="dots" frame={false}>
          <GridCell>G3</GridCell>
        </Grid>
      </div>,
    )
    const onCounts = measureMarkupElements(threeHostsOnHtml)
    expect(onCounts.cornerMarks).toBe(
      9 * cornerMarkLimits.CM1 + cornerMarkLimits.CM3,
    ) // 1 element per enabled box across all 3 hosts (CM1 = 1, CM3 = 0)
    expect(onCounts.cornerGates).toBe(0)

    // Raw HTML bytes per default decoration across all 5 finishes (CM10)
    for (const finish of CORNER_MARKS_FINISHES) {
      for (const hostHtml of [
        renderToStaticMarkup(
          <div className="relative">
            <CornerMarks finish={finish} />
          </div>,
        ),
        renderToStaticMarkup(<Container cornerMarks={finish}>C</Container>),
        renderToStaticMarkup(
          <Grid columns={2} cornerMarks={finish}>
            <GridCell>G</GridCell>
          </Grid>,
        ),
      ]) {
        const match = hostHtml.match(
          /<span\b[^>]*data-slot="corner-marks"[^>]*><\/span>/,
        )
        expect(match).not.toBeNull()
        expect(Buffer.byteLength(match![0], "utf8")).toBeLessThanOrEqual(
          cornerMarkLimits.CM10,
        )
      }
    }

    // Shared corner-marks CSS gzip-9 (CM8)
    const cornerCss = minifyCssForBudget(
      serializeManifestCssTree(
        cornerMarksManifest.css as Record<string, unknown>,
      ),
    )
    const cornerCssGzip9 = gzip9Bytes(cornerCss)
    expect(cornerCssGzip9).toBeLessThanOrEqual(cornerMarkLimits.CM8)

    // Direct client import JS delta at gzip-9 with React external (CM9)
    const baselineClientBytes = await clientGzip9Bytes(
      `export function Box() { return <div className="relative">Host</div> }`,
      "grid-marks",
    )
    const cornerSource = `import { CornerMarks } from "@/components/ui/shadcn-extended/corner-marks"
export function Box() { return <div className="relative">Host<CornerMarks /></div> }`
    const cornerClientBytes = await clientGzip9Bytes(cornerSource, "grid-marks")
    expect(cornerClientBytes - baselineClientBytes).toBeGreaterThan(0)
    expect(cornerClientBytes - baselineClientBytes).toBeLessThanOrEqual(
      cornerMarkLimits.CM9,
    )

    const bloatedClientBytes = await clientGzip9Bytes(
      `${cornerSource}
export const extra = ${JSON.stringify(Array.from({ length: 60 }, (_, i) => `extra-mark-${i}-${i * 997}`))}`,
      "grid-marks",
    )
    expect(bloatedClientBytes - baselineClientBytes).toBeGreaterThan(
      cornerMarkLimits.CM9,
    )

    // 4. 3-host Page Edge verification: Section + Container + Grid separately & together (PE1 = 0, PE2 = 0)
    const composedPageHtml = renderToStaticMarkup(
      <Section as="div" rules>
        <Container rails>
          <Grid columns={3} frame={false}>
            <GridCell>A</GridCell>
            <GridCell>B</GridCell>
            <GridCell>C</GridCell>
          </Grid>
        </Container>
      </Section>,
    )
    const composedCounts = measureMarkupElements(composedPageHtml)
    expect(composedCounts.sections).toBe(1)
    expect(composedCounts.containers).toBe(1)
    expect(composedCounts.grids).toBe(1)
    expect(composedCounts.cells).toBe(3)
    expect(composedCounts.guides).toBe(2)
    expect(composedCounts.gutters).toBe(1)
    expect(composedCounts.total).toBe(
      composedCounts.sections +
        composedCounts.containers +
        composedCounts.grids +
        composedCounts.cells +
        composedCounts.guides +
        composedCounts.gutters +
        pageEdgeLimits.PE1 +
        pageEdgeLimits.PE2,
    ) // 0 edge wrappers, 0 excluded-side elements!

    // Negative controls: +1 extra scope, +1 extra gutter, +1 extra corner span, +1 extra edge wrapper trip counters
    expect(
      measureMarkupElements(
        `<div data-slot="grid-scope">${responsiveMarkFixedTracksHtml}</div>`,
      ).scopes,
    ).toBe(gridRenderLimits.GR5 + 1)
    expect(
      measureMarkupElements(
        noGutterMarkHtml.replace(
          "</div>",
          '<span aria-hidden="true" data-grid-gutter=""></span></div>',
        ),
      ).gutters,
    ).toBe(gridRenderLimits.GR11 + 1)
    expect(
      measureMarkupElements(
        threeHostsOnHtml.replace(
          "</div>",
          '<span aria-hidden="true" data-slot="corner-marks" data-finish="dots"></span></div>',
        ),
      ).cornerMarks,
    ).toBe(9 * cornerMarkLimits.CM1 + 1)
    expect(
      measureMarkupElements(`<div data-edge-wrap="">${composedPageHtml}</div>`)
        .total,
    ).toBe(composedCounts.total + pageEdgeLimits.PE1 + 1)
  })

  it(
    "emits zero React Flight client references for Grid + GridMark + Section + Container against a positive client control, and keeps base grid detector-free",
    { timeout: 25_000 },
    async () => {
      const gridFiles = fs
        .readdirSync(GRID_DIR)
        .filter((f) => /\.(ts|tsx)$/.test(f))
      expect(gridFiles).toContain("grid-marks.tsx")
      for (const file of gridFiles) {
        const relPath = `registry/shadcn/ui/layout/grid/${file}`
        const src = fs.readFileSync(path.join(GRID_DIR, file), "utf8")
        expect(src, `${file} must remain RSC-pure`).not.toMatch(
          /^\s*["']use client["']/m,
        )
        expect(
          inspectRegistrySourceFile(src, relPath).errors,
          `${file} must obey ADR-0013 static JSX ban`,
        ).toEqual([])
      }

      expect(
        checkCssMirrors([{ relPath: GRID_MANIFEST_REL, item: gridManifest }])
          .errors,
      ).toEqual([])

      // React Flight RSC stream check with positive client control
      const [server, control] = await measureFlight(
        `import { createElement as h } from "react"
import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
import { Section } from "@/components/ui/shadcn-extended/section"
import { Container } from "@/components/ui/shadcn-extended/container"
export { Grid, GridCell, GridMark, Section, Container }

export function createTrees(clientControl) {
  const serverTree = h(
    Section,
    { rules: true },
    h(
      Container,
      { rails: true, cornerMarks: "crosshair" },
      h(
        Grid,
        { columns: 3, rows: 2, frame: false, cornerMarks: "crop" },
        h(GridCell, { pattern: "hatched" }, "A"),
        h(GridCell, { colSpan: 2 }, "B"),
        h(GridMark, { x: 4, y: 1, finish: "dots" }),
        h(GridMark, { x: "end", y: 1 }),
        h(GridMark, { x: { base: 2, md: 4 }, y: { base: 1, lg: "end" } }),
      ),
    ),
  );
  const controlTree = h(
    clientControl.Grid,
    { columns: 2 },
    h(clientControl.GridMark, { x: 1, y: 1 }),
  );
  return { trees: [serverTree], control: controlTree, controlId: "grid-marks-client-control" }
}`,
      )
      expect(server.bytes).toBeGreaterThan(0)
      expect(server.refs).toBe(cornerMarkLimits.CM5)
      expect(server.refs === 0 ? 0 : server.bytes).toBeLessThanOrEqual(
        cornerMarkLimits.CM6,
      )
      expect(control.bytes).toBeGreaterThan(0)
      expect(control.refs).toBeGreaterThanOrEqual(cornerMarkLimits.CM5 + 1)
    },
  )

  it(
    "compares empty vs manually marked production hosts and Geist/Cove layouts across installed source, compressed HTML, shared/inline CSS, client JS, and live elements",
    { timeout: 25_000 },
    async () => {
      const gridSourceBytes = gridManifest.files.reduce(
        (sum, f) =>
          sum + fs.readFileSync(path.join(ROOT_DIR, f.path), "utf8").length,
        0,
      )
      const sharedGridCssMin = minifyCssForBudget(
        serializeManifestCssTree(gridManifest.css as Record<string, unknown>),
      )
      const sharedGridCssGzip9 = gzip9Bytes(sharedGridCssMin)

      const emptyBundle = await bundleFixture(
        `export function EmptyHost() { return <main><div className="grid grid-cols-3" /></main> }`,
      )
      const markedBundle = await bundleFixture(`
import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
export function MarkedHost() {
  return (
    <Grid columns={3} rows={2} cornerMarks="crosshair">
      <GridCell>1</GridCell>
      <GridCell>2</GridCell>
      <GridCell>3</GridCell>
      <GridCell>4</GridCell>
      <GridCell>5</GridCell>
      <GridCell>6</GridCell>
      <GridMark x={4} y={3} />
      <GridMark x={2} y={2} finish="dots" />
    </Grid>
  )
}
`)
      expect(
        findActiveModulesMatching(
          markedBundle,
          /(?:grid-intersections|section\.tsx$|container\.tsx$|@base-ui|lucide-react)/i,
        ),
      ).toEqual([])
      expect(markedBundle.code).not.toMatch(
        /ResizeObserver|MutationObserver|IntersectionObserver|matchMedia|getBoundingClientRect/,
      )

      const emptyClientGzip9 = gzip9Bytes(emptyBundle.code)
      const markedClientGzip9 = gzip9Bytes(markedBundle.code)

      // 3. Rendered compressed HTML, inline style bytes, and live elements across Geist/Cove variants
      const emptyGridHtml = renderToStaticMarkup(<Grid columns={3} rows={2} />)
      const sixCellHtml = renderToStaticMarkup(
        <Grid columns={3} rows={2}>
          <GridCell>1</GridCell>
          <GridCell>2</GridCell>
          <GridCell>3</GridCell>
          <GridCell>4</GridCell>
          <GridCell>5</GridCell>
          <GridCell>6</GridCell>
        </Grid>,
      )
      const markedSixCellHtml = renderToStaticMarkup(
        <Grid columns={3} rows={2} cornerMarks="crop">
          <GridCell>1</GridCell>
          <GridCell>2</GridCell>
          <GridCell>3</GridCell>
          <GridCell>4</GridCell>
          <GridCell>5</GridCell>
          <GridCell>6</GridCell>
          <GridMark x={4} y={3} />
          <GridMark x={2} y={2} finish="dots" />
        </Grid>,
      )
      const coveBandsHtml = renderToStaticMarkup(
        <div>
          <Section as="div" rules="top">
            <Container rails cornerMarks="crosshair">
              <Grid columns={12} frame={false}>
                <GridCell colSpan={7}>Project</GridCell>
                <GridCell colSpan={5}>Preview</GridCell>
                <GridMark x={8} y="end" />
              </Grid>
            </Container>
          </Section>
          <Section as="div" rules="top">
            <Container rails>
              <Grid columns={12} frame={false}>
                <GridCell colSpan={4}>One</GridCell>
                <GridCell colSpan={4}>Two</GridCell>
                <GridCell colSpan={4}>Three</GridCell>
                <GridMark x={5} y="start" />
                <GridMark x={9} y="start" />
              </Grid>
            </Container>
          </Section>
          <Section as="div" rules="top">
            <Container rails>
              <Grid columns={12} frame={false}>
                <GridCell colSpan={2} pattern="hatched" />
                <GridCell colSpan={8}>Form</GridCell>
                <GridCell colSpan={2} pattern="hatched" />
              </Grid>
            </Container>
          </Section>
        </div>,
      )

      const measureHtml = (html: string) => {
        const inlineStyleBytes = [...html.matchAll(/style="([^"]*)"/g)].reduce(
          (sum, m) => sum + Buffer.byteLength(m[1] ?? "", "utf8"),
          0,
        )
        return {
          rawBytes: Buffer.byteLength(html, "utf8"),
          gzipBytes: gzip9Bytes(html),
          inlineStyleBytes,
          elements: measureMarkupElements(html),
        }
      }

      const emptyStats = measureHtml(emptyGridHtml)
      const sixCellStats = measureHtml(sixCellHtml)
      const markedStats = measureHtml(markedSixCellHtml)
      const coveStats = measureHtml(coveBandsHtml)

      expect(gridSourceBytes).toBeGreaterThan(0)
      expect(sharedGridCssGzip9).toBeGreaterThan(0)
      expect(sharedGridCssGzip9).toBeLessThan(4096)
      expect(markedClientGzip9).toBeGreaterThan(emptyClientGzip9)
      expect(emptyStats.elements.guides).toBe(3)
      expect(sixCellStats.elements.guides).toBe(3) // cells do not duplicate guides
      expect(markedStats.elements.marks).toBe(2)
      expect(markedStats.elements.cornerMarks).toBe(1)
      expect(markedStats.elements.scopes).toBe(0)
      expect(coveStats.elements.marks).toBe(3) // 3 interior marks at the first join (8 from 7/5 + 5, 9 from 4/4/4)
      expect(coveStats.elements.cornerMarks).toBe(1) // 1 Container owning rail marks
      expect(coveStats.elements.scopes).toBe(0)
    },
  )

  it("keeps styled cells free of row probes and extra end-mark probes while retaining probes for flow-removal cells", () => {
    const plainWithGuides = renderToStaticMarkup(
      <Grid columns={2}>
        {Array.from({ length: 20 }, (_, i) => (
          <GridCell key={i}>{i}</GridCell>
        ))}
        <GridMark x={1} y="end" />
      </Grid>,
    )
    const styledWithGuides = renderToStaticMarkup(
      <Grid columns={2}>
        {Array.from({ length: 20 }, (_, i) => (
          <GridCell
            key={i}
            className="p-4 overflow-hidden backface-hidden md:p-6"
            style={{ display: "flex" }}
          >
            {i}
          </GridCell>
        ))}
        <GridMark x={1} y="end" />
      </Grid>,
    )
    expect(inspectGridMarkup(styledWithGuides).rowProbes).toBe(0)
    expect(measureMarkupElements(styledWithGuides).markProbes).toBe(
      measureMarkupElements(plainWithGuides).markProbes,
    )

    const plainNoGuides = renderToStaticMarkup(
      <Grid columns={2} guides={false}>
        {Array.from({ length: 20 }, (_, i) => (
          <GridCell key={i}>{i}</GridCell>
        ))}
        <GridMark x={1} y="end" />
      </Grid>,
    )
    const styledNoGuides = renderToStaticMarkup(
      <Grid columns={2} guides={false}>
        {Array.from({ length: 20 }, (_, i) => (
          <GridCell key={i} className="p-4 md:p-6" style={{ display: "flex" }}>
            {i}
          </GridCell>
        ))}
        <GridMark x={1} y="end" />
      </Grid>,
    )
    const hiddenNoGuides = renderToStaticMarkup(
      <Grid columns={2} guides={false}>
        {Array.from({ length: 19 }, (_, i) => (
          <GridCell key={i} className="p-4">
            {i}
          </GridCell>
        ))}
        <GridCell className="md:hidden">19</GridCell>
        <GridMark x={1} y="end" />
      </Grid>,
    )
    expect(measureMarkupElements(styledNoGuides).markProbes).toBe(
      measureMarkupElements(plainNoGuides).markProbes,
    )
    expect(measureMarkupElements(hiddenNoGuides).markProbes).toBeGreaterThan(
      measureMarkupElements(plainNoGuides).markProbes,
    )
  })

  it("ignores invalid y=end marks for row probing, reserves gutters for external decorations independently of GridMarks, and preserves end -> padding -> measure probe order", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      // 1. Invalid y="end" mark must not emit gutters or mark probes when guides are off.
      const invalidEndHtml = renderToStaticMarkup(
        <Grid columns={2} guides={false}>
          <GridCell>A</GridCell>
          <GridCell>B</GridCell>
          <GridMark x={0} y="end" />
        </Grid>,
      )
      expect(measureMarkupElements(invalidEndHtml)).toMatchObject({
        gutters: 0,
        markProbes: 0,
      })

      // 2. External GRID_DECORATION_MARKER children reserve a gutter even on a single-track guides={false} Grid,
      // while valid/invalid GridMarks alone do not trigger external-decoration gutter reservation.
      function ExternalDecoration() {
        return null
      }
      Object.assign(ExternalDecoration, { [GRID_DECORATION_MARKER]: true })

      const marksOnlyHtml = renderToStaticMarkup(
        <Grid columns={1} guides={false}>
          <GridCell>Solo</GridCell>
          <GridMark x={1} y={1} />
          <GridMark x={0} y={1} />
        </Grid>,
      )
      expect(measureMarkupElements(marksOnlyHtml).gutters).toBe(0)

      const externalOnSingleTrackHtml = renderToStaticMarkup(
        <Grid columns={1} guides={false}>
          <GridCell>Solo</GridCell>
          <ExternalDecoration />
        </Grid>,
      )
      expect(measureMarkupElements(externalOnSingleTrackHtml).gutters).toBe(1)

      // 3. Consolidated metadata scan preserves exact probe DOM order: end -> padding -> measure -> mark.
      const orderedProbesHtml = renderToStaticMarkup(
        <Grid columns={2} rows={2} cornerMarks="crop">
          <GridCell>A</GridCell>
          <GridMark x={5} y={1} />
          <GridMark x={{ base: 2, md: "end" }} y={{ base: 1, lg: "end" }} />
        </Grid>,
      )
      const endProbeIdx = orderedProbesHtml.indexOf(
        'data-grid-mark-probe="end"',
      )
      const paddingProbeIdx = orderedProbesHtml.indexOf(
        'data-grid-mark-probe="padding"',
      )
      const measureProbeIdx = orderedProbesHtml.indexOf(
        'data-grid-mark-probe="p"',
      )
      const firstMarkIdx = orderedProbesHtml.indexOf('data-slot="grid-mark"')
      expect(endProbeIdx).toBeGreaterThan(-1)
      expect(paddingProbeIdx).toBeGreaterThan(endProbeIdx)
      expect(measureProbeIdx).toBeGreaterThan(paddingProbeIdx)
      expect(firstMarkIdx).toBeGreaterThan(measureProbeIdx)
    } finally {
      warnSpy.mockRestore()
    }
  })
})
