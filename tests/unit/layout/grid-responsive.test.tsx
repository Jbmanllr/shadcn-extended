// @vitest-environment jsdom
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { act, createRef, Fragment } from "react"
import tailwindcss from "@tailwindcss/vite"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import ts from "typescript"
import { build } from "vite"
import { describe, expect, it, vi } from "vitest"

import {
  GRID_BREAKPOINTS,
  Grid,
  GridCell,
  type GridContainerBreakpoint,
  type GridResponsiveMode,
  type GridResponsiveValue,
  type GridViewportBreakpoint,
} from "@/components/ui/shadcn-extended/grid"
import * as gridResponsive from "@/components/ui/shadcn-extended/grid-responsive"
import * as gridGeometry from "@/components/ui/shadcn-extended/grid-geometry"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"
import { responsiveBreakpoints } from "@/lib/responsive-config"

import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { measureFlight } from "../../setup/layout/production"
import { installMediaQueries } from "../../setup/media-queries"
import { createTestRoot } from "../../setup/react-client"
import {
  bundleFixture,
  findActiveModulesMatching,
} from "../../setup/rolldown-bundle-helper"
import { inspectGridMarkup } from "./grid-markup"

const GRID_BREAKPOINTS_FILE = path.join(
  ROOT_DIR,
  "registry/shadcn/ui/layout/grid/grid-breakpoints.ts",
)

function countResponsiveMarkup(
  html: string,
  expectedHosts: number,
  expectedCells: number,
) {
  const counts = inspectGridMarkup(html)
  expect(counts.gridHosts).toBe(expectedHosts)
  const accounted =
    counts.gridHosts +
    counts.scopeWrappers +
    expectedCells +
    counts.totalGuides +
    counts.gutterRefs +
    counts.cornerMarks
  return {
    ...counts,
    extraSquareOrEdgeNodes: Math.max(0, counts.totalElements - accounted),
  }
}

async function compileTailwindCssFixture(
  cssSource: string,
  extraSources: readonly {
    readonly filename: string
    readonly content: string
  }[] = [],
): Promise<string> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "grid-tw4-"))
  try {
    const cssPath = path.join(tmpDir, "app.css")
    const entryPath = path.join(tmpDir, "entry.ts")
    const sourceLines = [
      `@import "${path.join(ROOT_DIR, "node_modules/tailwindcss/index.css").replaceAll("\\", "/")}";`,
      `@source "${GRID_BREAKPOINTS_FILE.replaceAll("\\", "/")}";`,
    ]
    for (const extra of extraSources) {
      const target = path.join(tmpDir, extra.filename)
      fs.writeFileSync(target, extra.content, "utf8")
      sourceLines.push(`@source "${target.replaceAll("\\", "/")}";`)
    }
    fs.writeFileSync(cssPath, `${sourceLines.join("\n")}\n${cssSource}`, "utf8")
    fs.writeFileSync(entryPath, `import "./app.css"\n`, "utf8")

    const result = await build({
      configFile: false,
      root: tmpDir,
      mode: "production",
      logLevel: "silent",
      plugins: [tailwindcss()],
      build: {
        write: false,
        minify: false,
        cssMinify: false,
        rollupOptions: {
          input: entryPath,
        },
      },
    })

    const outputs = Array.isArray(result) ? result : [result]
    const first = outputs[0]
    if (!first || !("output" in first)) {
      throw new Error("Expected Vite build output")
    }
    const cssAssets = first.output.filter(
      (chunk) => chunk.type === "asset" && chunk.fileName.endsWith(".css"),
    )
    return cssAssets
      .map((asset) =>
        asset.type === "asset" && typeof asset.source === "string"
          ? asset.source
          : "",
      )
      .join("\n")
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

describe("Grid responsive breakpoints, Resolution Cascade, and type contracts", () => {
  it("exposes one typed GRID_BREAKPOINTS table with 13 container keys (3xs..7xl) and 5 viewport keys (sm..2xl)", () => {
    expect(Object.keys(GRID_BREAKPOINTS)).toEqual(["container", "viewport"])
    expect(Object.keys(GRID_BREAKPOINTS.container)).toEqual([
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
    expect(Object.keys(GRID_BREAKPOINTS.viewport)).toEqual([
      "sm",
      "md",
      "lg",
      "xl",
      "2xl",
    ])

    for (const [tier, entry] of Object.entries(GRID_BREAKPOINTS.container)) {
      expect(entry.columns).toBe(
        `@${tier}/grid-space:[--_grid-cols:var(--_gc-${tier})]`,
      )
      expect(entry.rows).toBe(
        `@${tier}/grid-space:[--_grid-rows:var(--_gr-${tier})]`,
      )
      expect(entry.colStart).toContain(`@${tier}/grid-space:`)
      expect(entry.rowStart).toContain(`@${tier}/grid-space:`)
      expect(entry.colSpan).toContain(`@${tier}/grid-space:`)
      expect(entry.rowSpan).toContain(`@${tier}/grid-space:`)
      expect(entry.unitCell).toContain(`@${tier}/grid-space:`)
    }

    for (const [tier, entry] of Object.entries(GRID_BREAKPOINTS.viewport)) {
      expect(entry.columns).toBe(`${tier}:[--_grid-cols:var(--_gc-${tier})]`)
      expect(entry.rows).toBe(`${tier}:[--_grid-rows:var(--_gr-${tier})]`)
      expect(entry.colStart).toContain(`${tier}:`)
      expect(entry.rowStart).toContain(`${tier}:`)
      expect(entry.colSpan).toContain(`${tier}:`)
      expect(entry.rowSpan).toContain(`${tier}:`)
      expect(entry.unitCell).toContain(`${tier}:`)
    }
  })

  it("enforces type contracts for scalars, required base, mode keys, explicit GridCell narrowing, and rejected unknown/inline keys", () => {
    const modeDefault: GridResponsiveMode = "container"
    const modeViewport: GridResponsiveMode = "viewport"
    const containerKey: GridContainerBreakpoint = "3xs"
    const viewportKey: GridViewportBreakpoint = "2xl"
    const scalarOrObj: GridResponsiveValue<number, GridViewportBreakpoint> = {
      base: 1,
      sm: 2,
      md: 3,
      lg: 4,
      xl: 5,
      [viewportKey]: 6,
    }
    const gridRef = createRef<HTMLElement>()
    const validElements = [
      <Grid key="omitted" />,
      <Grid key="scalar" as="section" ref={gridRef} columns={3} rows={2}>
        <GridCell colStart={1} rowStart={1} colSpan={2} rowSpan={1}>
          Scalar
        </GridCell>
      </Grid>,
      <Grid
        key="all-cq"
        responsive={modeDefault}
        columns={{
          base: 1,
          [containerKey]: 1,
          "2xs": 2,
          xs: 2,
          sm: 2,
          md: 3,
          lg: 3,
          xl: 4,
          "2xl": 4,
          "3xl": 5,
          "4xl": 5,
          "5xl": 6,
          "6xl": 6,
          "7xl": 8,
        }}
        rows={{ base: 1, "3xs": 2, "7xl": 4 }}
        scopeClassName="min-w-0 flex-1"
      >
        <GridCell
          colStart={{ base: "auto", "3xs": 1, md: 2 }}
          rowStart={{ base: "auto", sm: 1, "7xl": 2 }}
          colSpan={{ base: 1, xs: 2, xl: 3 }}
          rowSpan={{ base: 1, md: 2 }}
        >
          Container cell
        </GridCell>
      </Grid>,
      <Grid
        key="all-vp"
        responsive={modeViewport}
        columns={scalarOrObj}
        rows={{ base: 2, md: 3 }}
      >
        <GridCell<"viewport">
          colStart={{ base: "auto", sm: 1, md: 2, lg: 1, xl: 2, "2xl": 3 }}
          rowStart={{ base: "auto", md: 1 }}
          colSpan={{ base: 1, sm: 2, "2xl": 3 }}
          rowSpan={{ base: 1, lg: 2 }}
        >
          Narrowed viewport cell
        </GridCell>
        <GridCell colSpan={{ base: 1, "3xs": 2, md: 3 }}>
          Union child cell
        </GridCell>
      </Grid>,
      <Grid key="cq-narrow" columns={{ base: 1, "3xs": 2 }}>
        <GridCell<"container"> colSpan={{ base: 1, "3xs": 2, "7xl": 2 }}>
          Narrowed container cell
        </GridCell>
      </Grid>,
    ]
    const html = renderToString(validElements)
    expect(inspectGridMarkup(html)).toMatchObject({
      gridHosts: 5,
      scopeWrappers: 2,
      contentCells: 5,
    })
    expect(html).toContain('data-responsive="viewport"')

    void [
      // @ts-expect-error responsive columns requires base
      <Grid key="e1" columns={{}} />,
      // @ts-expect-error responsive columns requires base
      <Grid key="e2" columns={{ md: 2 }} />,
      // @ts-expect-error responsive rows requires base
      <Grid key="e3" rows={{}} />,
      // @ts-expect-error responsive rows requires base
      <Grid key="e4" rows={{ md: 2 }} />,
      // @ts-expect-error responsive colStart requires base
      <GridCell key="e5" colStart={{}} />,
      // @ts-expect-error responsive colStart requires base
      <GridCell key="e6" colStart={{ md: 2 }} />,
      // @ts-expect-error responsive rowStart requires base
      <GridCell key="e7" rowStart={{}} />,
      // @ts-expect-error responsive rowStart requires base
      <GridCell key="e8" rowStart={{ md: 1 }} />,
      // @ts-expect-error responsive colSpan requires base
      <GridCell key="e9" colSpan={{}} />,
      // @ts-expect-error responsive colSpan requires base
      <GridCell key="e10" colSpan={{ md: 2 }} />,
      // @ts-expect-error responsive rowSpan requires base
      <GridCell key="e11" rowSpan={{}} />,
      // @ts-expect-error responsive rowSpan requires base
      <GridCell key="e12" rowSpan={{ md: 2 }} />,
      // @ts-expect-error unknown breakpoint name rejected on Grid
      <Grid key="e13" columns={{ base: 1, tablet: 2 }} />,
      // @ts-expect-error inline width key rejected on Grid
      <Grid key="e14" columns={{ base: 1, "420px": 2 }} />,
      // @ts-expect-error unknown breakpoint name rejected on GridCell
      <GridCell key="e15" colSpan={{ base: 1, tablet: 2 }} />,
      // @ts-expect-error inline width key rejected on GridCell
      <GridCell key="e16" colSpan={{ base: 1, "420px": 2 }} />,
      // @ts-expect-error container key 3xs rejected on viewport Grid
      <Grid key="e17" responsive="viewport" columns={{ base: 1, "3xs": 2 }} />,
      // @ts-expect-error container key 7xl rejected on viewport Grid rows
      <Grid key="e18" responsive="viewport" rows={{ base: 1, "7xl": 2 }} />,
      // @ts-expect-error container key 3xs rejected on GridCell<"viewport">
      <GridCell<"viewport"> key="e19" colSpan={{ base: 1, "3xs": 2 }} />,
      // @ts-expect-error container key 3xl rejected on GridCell<"viewport"> colStart
      <GridCell<"viewport"> key="e20" colStart={{ base: "auto", "3xl": 2 }} />,
    ]
  })

  it("warns in development on invalid numeric entries at responsive tiers, falls back cleanly, and recovers at the next tier while keeping positive out-of-range values valid", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const invalidCases = [0, -2, 1.5, Number.NaN, Infinity, -Infinity]

    try {
      for (const bad of invalidCases) {
        warnSpy.mockClear()
        const html = renderToString(
          <Grid
            columns={{ base: 2, sm: bad, md: 4 }}
            rows={{ base: 2, sm: bad, md: 3 }}
          >
            <GridCell
              colStart={{ base: 1, sm: bad, md: 2 }}
              rowStart={{ base: 1, sm: bad, md: 2 }}
              colSpan={{ base: 2, sm: bad, md: 3 }}
              rowSpan={{ base: 2, sm: bad, md: 2 }}
            >
              Cell
            </GridCell>
          </Grid>,
        )

        expect(warnSpy.mock.calls.length).toBeGreaterThanOrEqual(6)
        expect(html).toContain("--_gc-base:2")
        expect(html).toContain("--_gc-sm:1")
        expect(html).toContain("--_gc-md:4")
        expect(html).toContain("--_gr-base:2")
        expect(html).toContain("--_gr-sm:initial")
        expect(html).toContain("--_gr-md:3")
        expect(html).toContain("--_cs-base:1")
        expect(html).toContain("--_cs-sm:auto")
        expect(html).toContain("--_cs-md:2")
        expect(html).toContain("--_rs-base:1")
        expect(html).toContain("--_rs-sm:auto")
        expect(html).toContain("--_rs-md:2")
        expect(html).toContain("--_cp-base:2")
        expect(html).toContain("--_cp-sm:1")
        expect(html).toContain("--_cp-md:3")
        expect(html).toContain("--_rp-base:2")
        expect(html).toContain("--_rp-sm:1")
        expect(html).toContain("--_rp-md:2")
      }

      warnSpy.mockClear()
      const missingBaseHtml = renderToString(
        <Grid
          responsive="viewport"
          columns={
            { md: 3, "3xs": 2, "420px": 4 } as unknown as {
              base: number
              md: number
            }
          }
        >
          <GridCell
            colSpan={
              { md: 2, tablet: 4 } as unknown as {
                base: number
                md: number
              }
            }
          >
            Recovered
          </GridCell>
        </Grid>,
      )
      expect(warnSpy.mock.calls.length).toBeGreaterThanOrEqual(4)
      expect(missingBaseHtml).toContain("--_gc-base:1")
      expect(missingBaseHtml).toContain("--_gc-md:3")
      expect(missingBaseHtml).not.toContain("--_gc-3xs")
      expect(missingBaseHtml).not.toContain("420px")
      expect(missingBaseHtml).toContain("--_cp-md:2")

      warnSpy.mockClear()
      renderToString(
        <Grid columns={{ base: 2, md: 4 }}>
          <GridCell colStart={6} rowStart={1} colSpan={10} rowSpan={5}>
            Valid out of range
          </GridCell>
        </Grid>,
      )
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("keeps cell placement current when the same breakpoint map changes between renders", () => {
    const span = { base: 1, md: 2, sm: 1 }
    const render = () =>
      renderToStaticMarkup(
        <Grid columns={4}>
          <GridCell colSpan={span} />
          <GridCell />
        </Grid>,
      )

    expect(render()).toContain("--_cp-md:2")
    span.md = 3
    const updated = render()
    expect(updated).toContain("--_cp-md:3")
    expect(updated).not.toContain("--_cp-md:2")
  })

  it("enforces scope wrapper budgets (0 static/viewport, 1 container including responsive child in fixed Grid), styles grid-scope via scopeClassName, and releases out-of-range colStart per tier without flattening keyed fragments", () => {
    const staticHtml = renderToStaticMarkup(
      <Grid columns={3} scopeClassName="flex-1">
        <GridCell>A</GridCell>
      </Grid>,
    )
    expect(countResponsiveMarkup(staticHtml, 1, 1).scopeWrappers).toBe(0)
    expect(staticHtml).not.toContain("scopeClassName")
    expect(staticHtml).not.toContain("flex-1")

    const viewportHtml = renderToStaticMarkup(
      <Grid
        responsive="viewport"
        columns={{ base: 1, md: 3 }}
        scopeClassName="flex-1"
      >
        <GridCell colSpan={{ base: 1, "3xs": 2, md: 2 }}>VP</GridCell>
      </Grid>,
    )
    expect(countResponsiveMarkup(viewportHtml, 1, 1).scopeWrappers).toBe(0)
    expect(viewportHtml).toContain('data-responsive="viewport"')
    expect(viewportHtml).toContain("md:[--_grid-cols:var(--_gc-md)]")
    expect(viewportHtml).not.toContain("@md/grid-space:[--_grid-cols:")

    const containerHtml = renderToStaticMarkup(
      <Grid
        id="cards-grid"
        dir="rtl"
        aria-label="Responsive cards"
        columns={{ base: 1, sm: 2, md: 3 }}
        scopeClassName="min-w-0 flex-1"
        className="gap-4"
        style={{ backgroundColor: "rgb(1, 2, 3)" }}
      >
        <GridCell>One</GridCell>
      </Grid>,
    )
    expect(countResponsiveMarkup(containerHtml, 1, 1).scopeWrappers).toBe(1)
    expect(containerHtml).toMatch(
      /^<div data-slot="grid-scope" class="@container\/grid-space min-w-0 flex-1"><div [^>]*id="cards-grid"/,
    )
    expect(containerHtml).toContain('dir="rtl"')
    expect(containerHtml).toContain('aria-label="Responsive cards"')
    expect(containerHtml).toContain("gap-4")
    expect(containerHtml).toContain("background-color:rgb(1, 2, 3)")
    expect(containerHtml).not.toContain('data-responsive="viewport"')

    const responsiveChildHtml = renderToStaticMarkup(
      <Grid columns={3} scopeClassName="flex-1">
        <GridCell colSpan={{ base: 1, md: 2 }}>Adaptive child</GridCell>
      </Grid>,
    )
    expect(countResponsiveMarkup(responsiveChildHtml, 1, 1).scopeWrappers).toBe(
      1,
    )

    // 5. Out-of-range colStart releases BOTH starts at narrow tiers and restores at wide tiers,
    // while keeping keyed Fragments and unrelated siblings intact
    const releaseHtml = renderToStaticMarkup(
      <Grid columns={{ base: 1, sm: 2, lg: 4 }}>
        <Fragment key="grp-a">
          <GridCell
            key="item"
            colStart={1}
            rowStart={1}
            rowSpan={{ base: 1, md: 2 }}
          >
            A
          </GridCell>
        </Fragment>
        <Fragment key="grp-b">
          <GridCell key="item" colStart={3} rowStart={1} colSpan={2}>
            B
          </GridCell>
        </Fragment>
      </Grid>,
    )
    expect(countResponsiveMarkup(releaseHtml, 1, 2).scopeWrappers).toBe(1)
    // Cell B gets released to auto at base and sm, restored to (3, 1) at lg, preserving colSpan=2
    expect(releaseHtml).toContain("--_cs-base:auto")
    expect(releaseHtml).toContain("--_cs-sm:auto")
    expect(releaseHtml).toContain("--_cs-lg:3")
    expect(releaseHtml).toContain("--_rs-base:auto")
    expect(releaseHtml).toContain("--_rs-sm:auto")
    expect(releaseHtml).toContain("--_rs-lg:1")
    // The other cell's md span must not insert a placement step on B.
    expect(releaseHtml).not.toContain("--_cs-md:")
    expect(releaseHtml).not.toContain("--_rs-md:")
    expect(releaseHtml).toContain("--_c-span:2")
  })

  it("emits single-mode utilities and omits redundant auto rowStart vars on released non-solid cells while preserving dev warnings", () => {
    const containerHtml = renderToStaticMarkup(
      <Grid columns={{ base: 2, md: 4 }} className="grid-square">
        <GridCell colStart={3} colSpan={{ base: 1, md: 2 }}>
          Released container
        </GridCell>
      </Grid>,
    )
    expect(containerHtml).toContain("--_cs-base:auto")
    expect(containerHtml).toContain("--_cs-md:3")
    expect(containerHtml).toContain(
      "@md/grid-space:[--_c-start-cq:var(--_cs-md)]",
    )
    expect(containerHtml).toContain(
      "@md/grid-space:[--_c-span-cq:var(--_cp-md)]",
    )
    expect(containerHtml).toContain(
      "@md/grid-space:[--_sq-a-cq:var(--_sqa-cq-md)]",
    )
    expect(containerHtml).not.toContain("md:[--_")
    expect(containerHtml).not.toContain("--_sqa-vp-md")

    const viewportHtml = renderToStaticMarkup(
      <Grid responsive="viewport" columns={{ base: 2, md: 4 }}>
        <GridCell colStart={3} colSpan={{ base: 1, md: 2 }}>
          Released viewport
        </GridCell>
      </Grid>,
    )
    expect(viewportHtml).toContain("md:[--_c-start-vp:var(--_cs-md)]")
    expect(viewportHtml).toContain("md:[--_c-span-vp:var(--_cp-md)]")
    expect(viewportHtml).not.toContain("@md/grid-space:[--_")

    const explicitAutoRowHtml = renderToStaticMarkup(
      <Grid columns={{ base: 2, md: 4 }}>
        <GridCell colStart={3} rowStart="auto">
          Auto row
        </GridCell>
      </Grid>,
    )
    expect(explicitAutoRowHtml).toContain("--_cs-base:auto")
    expect(explicitAutoRowHtml).toContain("--_cs-md:3")
    expect(explicitAutoRowHtml).not.toContain("--_rs-")
    expect(explicitAutoRowHtml).not.toContain("--_r-start")

    const startSpy = vi.spyOn(gridResponsive, "resolveResponsiveStart")
    try {
      const parsedOnceHtml = renderToStaticMarkup(
        <Grid columns={{ base: 2, md: 4 }}>
          <GridCell colStart={3} rowStart={1}>
            Parsed once
          </GridCell>
        </Grid>,
      )
      expect(startSpy).toHaveBeenCalledTimes(2)
      expect(parsedOnceHtml).toContain("--_cs-base:auto")
      expect(parsedOnceHtml).toContain("--_cs-md:3")
      expect(parsedOnceHtml).toContain("--_rs-base:auto")
      expect(parsedOnceHtml).toContain("--_rs-md:1")
      expect(parsedOnceHtml).not.toContain("md:[--_")
    } finally {
      startSpy.mockRestore()
    }

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const invalidReleasedHtml = renderToStaticMarkup(
        <Grid columns={{ base: 2, sm: 2, md: 4 }}>
          <GridCell
            colStart={{ base: 3, sm: -1, md: 2 }}
            rowStart={{ base: 1, sm: 0, md: 2 }}
          >
            Invalid released
          </GridCell>
        </Grid>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(2)
      expect(invalidReleasedHtml).toContain("--_cs-base:auto")
      expect(invalidReleasedHtml).toContain("--_cs-sm:auto")
      expect(invalidReleasedHtml).toContain("--_cs-md:2")
      expect(invalidReleasedHtml).toContain("--_rs-base:auto")
      expect(invalidReleasedHtml).toContain("--_rs-sm:auto")
      expect(invalidReleasedHtml).toContain("--_rs-md:2")
      expect(invalidReleasedHtml).not.toContain("sm:[--_")
      expect(invalidReleasedHtml).not.toContain("md:[--_")
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("keeps starts pinned while suspending clamped cuts at 3 columns, releases both starts at 2 columns, and preserves raw placement across ascending tiers (4->3->2->4)", () => {
    const html = renderToStaticMarkup(
      <Grid columns={{ base: 2, sm: 3, md: 4 }} className="grid-square">
        <GridCell>A</GridCell>
        <GridCell>B</GridCell>
        <GridCell solid colStart={3} rowStart={1} colSpan={2}>
          C
        </GridCell>
      </Grid>,
    )

    // base (2 cols): colStart=3 > 2 releases both starts to auto and suspends vertical cut
    expect(html).toContain("--_cs-base:auto")
    expect(html).toContain("--_rs-base:auto")
    expect(html).toContain("--_cvt-base:none")
    // sm (3 cols): colStart=3 <= 3 keeps starts (3, 1); colSpan=2 clamps 2->1 in CSS so cut stays suspended
    expect(html).toContain("--_cs-sm:3")
    expect(html).toContain("--_rs-sm:1")
    expect(html).not.toContain("--_cvt-sm:")
    expect(html).not.toContain("@sm/grid-space:[--_cut-v:")
    // md (4 cols): starts (3, 1), effective span 2, vertical cut activates
    expect(html).toContain("--_cs-md:3")
    expect(html).toContain("--_rs-md:1")
    expect(html).toContain("--_c-span:2")
    expect(html).toContain('data-solid="vertical"')
    expect(html).toContain("--_cv-md:--_cv-3-5-1-2")
    expect(html).toContain("--_cvt-md:initial")
    expect(html).toContain("@md/grid-space:[--_cut-v:var(--_cv-md)]")
    // .grid-square uses requested colSpan (2), never the sm-clamped effective span (1)
    expect(html).toContain("--_sq-a:auto")
    expect(html).not.toContain("--_sqa-cq-sm")

    // Releasing out-of-range starts at base (2 cols) must not poison raw rowStart/colStart at sm/md (3/4 cols)
    const recoveredStartHtml = renderToStaticMarkup(
      <Grid columns={{ base: 2, sm: 3, md: 4 }}>
        <GridCell solid colStart={3} rowStart={2} colSpan={2}>
          Pinned row 2
        </GridCell>
      </Grid>,
    )
    expect(
      countResponsiveMarkup(recoveredStartHtml, 1, 1).horizontalGuides,
    ).toBe(1)

    // Clamping colSpan (3->1) at base (3 cols) must not poison raw colSpan (3) when md widens to 4 cols
    const recoveredSpanHtml = renderToStaticMarkup(
      <Grid columns={{ base: 3, md: 4 }}>
        <GridCell colStart={{ base: 3, md: 2 }} rowStart={1} colSpan={3}>
          Wide
        </GridCell>
        <GridCell>B</GridCell>
        <GridCell>C</GridCell>
      </Grid>,
    )
    expect(
      countResponsiveMarkup(recoveredSpanHtml, 1, 3).horizontalGuides,
    ).toBe(1)
  })

  it("enforces responsive Grid render budgets (single guide set, unchanged-geometry reuse, 0 corner/square extras, 0 subscriptions, 0 Flight client refs) with +1 negative controls", async () => {
    const rowEvalSpy = vi.spyOn(gridGeometry, "estimateGridRowCeiling")
    try {
      // Unchanged geometry across 3 tiers reuses 1 row evaluation (not 3)
      renderToStaticMarkup(
        <Grid columns={{ base: 2, sm: 2, md: 2 }} cornerMarks="crosshair">
          <GridCell>1</GridCell>
          <GridCell>2</GridCell>
          <GridCell>3</GridCell>
          <GridCell>4</GridCell>
        </Grid>,
      )
      expect(rowEvalSpy).toHaveBeenCalledTimes(1)

      // 4 tiers with lg duplicating md -> 3 distinct row evaluations (base, sm, md)
      rowEvalSpy.mockClear()
      const reflowHtml = renderToStaticMarkup(
        <Grid columns={{ base: 1, sm: 2, md: 3, lg: 3 }} cornerMarks="brackets">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <GridCell key={n}>Card {n}</GridCell>
          ))}
        </Grid>,
      )
      expect(rowEvalSpy).toHaveBeenCalledTimes(3)
      // Single guide set across all widths: maxCols=3 (2 vertical), maxRows=6 (5 horizontal) -> 7 total, NOT 11
      const reflowCounts = countResponsiveMarkup(reflowHtml, 1, 6)
      expect(reflowCounts.verticalGuides).toBe(2)
      expect(reflowCounts.horizontalGuides).toBe(5)
      expect(reflowCounts.totalGuides).toBe(7)
      expect(reflowCounts.scopeWrappers).toBe(1)
      expect(reflowCounts.cornerMarks).toBe(1)
      expect(reflowCounts.extraSquareOrEdgeNodes).toBe(0)

      // +1 negative control on row evaluation reuse
      rowEvalSpy.mockClear()
      gridGeometry.estimateGridRowCeiling(2, undefined, [])
      expect(rowEvalSpy).toHaveBeenCalledTimes(1)

      const threeHostsHtml = renderToStaticMarkup(
        <>
          <Grid columns={5} rows={2} className="grid-square gap-5" />
          <Grid
            responsive="viewport"
            columns={{ base: 2, md: 5 }}
            className="grid-square [--grid-gap:20px]"
          >
            <GridCell colSpan={2}>Span 2</GridCell>
            <GridCell colSpan={3}>Span 3</GridCell>
          </Grid>
          <Grid
            columns={{ base: 1, sm: 2, md: 3 }}
            className="grid-square [--grid-gap:16px]"
            cornerMarks="crop"
          >
            <GridCell>One</GridCell>
            <GridCell>Two</GridCell>
            <GridCell>Three</GridCell>
          </Grid>
        </>,
      )
      const threeCounts = countResponsiveMarkup(threeHostsHtml, 3, 5)
      expect(threeCounts.scopeWrappers).toBe(1)
      expect(threeCounts.cornerMarks).toBe(1)
      // 0 extra square DOM nodes across both forms (including empty 5x2 ::after)
      expect(threeCounts.extraSquareOrEdgeNodes).toBe(0)

      // +1 negative controls for scope wrapper, duplicate guide, extra corner mark, extra square element
      const plusOneScope = countResponsiveMarkup(
        `${threeHostsHtml}<div data-slot="grid-scope"></div>`,
        3,
        5,
      )
      expect(plusOneScope.scopeWrappers).toBe(2)

      const plusOneGuide = countResponsiveMarkup(
        `${threeHostsHtml}<span data-slot="grid-guide" data-axis="vertical"></span>`,
        3,
        5,
      )
      expect(plusOneGuide.totalGuides).toBe(threeCounts.totalGuides + 1)

      const plusOneCorner = countResponsiveMarkup(
        `${threeHostsHtml}<span data-slot="corner-marks"></span>`,
        3,
        5,
      )
      expect(plusOneCorner.cornerMarks).toBe(2)

      const plusOneSquareNode = countResponsiveMarkup(
        `${threeHostsHtml}<span data-square-spacer=""></span>`,
        3,
        5,
      )
      expect(plusOneSquareNode.extraSquareOrEdgeNodes).toBe(1)
    } finally {
      rowEvalSpy.mockRestore()
    }

    // Zero React Flight client references (against a positive client control) and zero matchMedia/runtime-width-table imports in production bundle
    const [server, control] = await measureFlight(
      `import { createElement as h } from "react"
import { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"
export { Grid, GridCell }

export function createTrees(clientControl, controlUrl) {
  const serverTree = h(
    Grid,
    {
      columns: { base: 1, sm: 2, md: 3 },
      rows: { base: 2, md: 3 },
      scopeClassName: "min-w-0 flex-1",
      className: "grid-square [--grid-gap:20px]",
      cornerMarks: "crosshair",
    },
    h(GridCell, { colSpan: { base: 1, md: 2 } }, "One"),
    h(GridCell, { colStart: { base: "auto", md: 3 }, rowStart: { base: "auto", md: 1 } }, "Two"),
  );
  const controlTree = h(clientControl.Grid, { columns: { base: 1, md: 2 } }, h(clientControl.GridCell, null, "C"));
  const manifest = {
    [controlUrl + "#Grid"]: { id: "grid-client", chunks: [], name: "Grid" },
    [controlUrl + "#GridCell"]: { id: "grid-client", chunks: [], name: "GridCell" },
  };
  return { trees: [serverTree], control: controlTree, manifest }
}`,
    )
    expect(server.bytes).toBeGreaterThan(0)
    expect(server.refs).toBe(0)
    expect(control.bytes).toBeGreaterThan(0)
    expect(control.refs).toBeGreaterThanOrEqual(1)

    const bundle = await bundleFixture(`
      import { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"
      export { Grid, GridCell }
    `)
    expect(
      findActiveModulesMatching(
        bundle,
        /(?:responsive-engine|responsive-provider|media-query-store|use-responsive-surface)/,
      ),
    ).toEqual([])
    expect(bundle.code).not.toContain("matchMedia")
    expect(bundle.code).not.toContain("ResizeObserver")
  })

  it("skips row probes when explicit responsive rows cover every tier, and retains probes for implicit rows or opaque children", () => {
    const coveredHtml = renderToStaticMarkup(
      <Grid columns={{ base: 2, md: 3 }} rows={{ base: 3, md: 2 }}>
        <GridCell>1</GridCell>
        <GridCell>2</GridCell>
        <GridCell>3</GridCell>
        <GridCell>4</GridCell>
        <GridCell>5</GridCell>
        <GridCell hidden>6</GridCell>
      </Grid>,
    )
    expect(inspectGridMarkup(coveredHtml)).toMatchObject({
      rowProbes: 0,
      markProbes: 0,
      horizontalGuides: 2,
      verticalGuides: 2,
    })
    expect(coveredHtml).toContain("--_g-rows:var(--_grid-rows)")
    expect(coveredHtml).not.toContain("--_g-row-2:")

    const coveredSegmentedHtml = renderToStaticMarkup(
      <Grid columns={2} rows={{ base: 3, md: 2 }} segmentedGuides>
        <GridCell>1</GridCell>
        <GridCell>2</GridCell>
        <GridCell style={{ display: "none" }}>3</GridCell>
        <GridCell>4</GridCell>
      </Grid>,
    )
    expect(inspectGridMarkup(coveredSegmentedHtml)).toMatchObject({
      rowProbes: 0,
      markProbes: 0,
    })
    expect(coveredSegmentedHtml).toContain("--_g-rows:var(--_grid-rows)")
    expect(coveredSegmentedHtml).toContain('data-grid-gutter="rows"')

    // Implicit row 3 at base (6 cells in 2 cols > explicit 2 rows) must keep probes.
    const implicitOverflowHtml = renderToStaticMarkup(
      <Grid columns={{ base: 2, md: 3 }} rows={{ base: 2, md: 2 }}>
        <GridCell>1</GridCell>
        <GridCell>2</GridCell>
        <GridCell>3</GridCell>
        <GridCell>4</GridCell>
        <GridCell>5</GridCell>
        <GridCell hidden>6</GridCell>
      </Grid>,
    )
    expect(inspectGridMarkup(implicitOverflowHtml).rowProbes).toBe(2)
    expect(implicitOverflowHtml).toContain("--_g-row-2:")
    expect(implicitOverflowHtml).not.toContain("--_g-rows:var(--_grid-rows)")

    // Opaque children cannot prove every tier fits inside explicit rows.
    function OpaqueCards() {
      return (
        <>
          <GridCell>1</GridCell>
          <GridCell>2</GridCell>
        </>
      )
    }
    const opaqueHtml = renderToStaticMarkup(
      <Grid
        columns={{ base: 2, md: 3 }}
        rows={{ base: 3, md: 2 }}
        guideRows={3}
      >
        <OpaqueCards />
      </Grid>,
    )
    expect(inspectGridMarkup(opaqueHtml).rowProbes).toBe(2)
    expect(opaqueHtml).not.toContain("--_g-rows:var(--_grid-rows)")

    // When a responsive rows tier falls back to undefined, explicit rows do not cover it.
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const uncoveredTierHtml = renderToStaticMarkup(
        <Grid columns={{ base: 2, md: 3 }} rows={{ base: 3, md: 0 }}>
          <GridCell>1</GridCell>
          <GridCell>2</GridCell>
          <GridCell>3</GridCell>
          <GridCell>4</GridCell>
          <GridCell>5</GridCell>
          <GridCell hidden>6</GridCell>
        </Grid>,
      )
      expect(inspectGridMarkup(uncoveredTierHtml).rowProbes).toBe(2)
      expect(uncoveredTierHtml).not.toContain("--_g-rows:var(--_grid-rows)")
    } finally {
      warnSpy.mockRestore()
    }

    // Responsive auto-placed grid with non-hiding classes/styles emits zero row probes.
    const styledResponsiveHtml = renderToStaticMarkup(
      <Grid columns={{ base: 1, sm: 2, md: 3 }} segmentedGuides>
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <GridCell
            key={n}
            className="p-4 overflow-hidden backface-hidden md:p-6"
            style={{ display: "flex" }}
          >
            Card {n}
          </GridCell>
        ))}
      </Grid>,
    )
    expect(inspectGridMarkup(styledResponsiveHtml)).toMatchObject({
      rowProbes: 0,
      markProbes: 0,
    })
    expect(styledResponsiveHtml).toContain(
      "--_g-rows:max(var(--_grid-rows, 0), round(up, 6 / var(--_grid-cols)))",
    )
    expect(styledResponsiveHtml).not.toContain("--_g-row-2:")
  })

  it("compiles Tailwind v4 default, overridden (29rem/51rem), removed-variant, and custom container keys (card 22rem / wide 40rem) and verifies @theme static publication against useBreakpointValue", async () => {
    const hasContainerQuery = (css: string, rem: string) =>
      new RegExp(
        `@container\\s+grid-space\\s*\\((?:min-width:\\s*|width\\s*>=\\s*)${rem}\\)`,
      ).test(css)
    const hasMediaQuery = (css: string, rem: string) =>
      new RegExp(
        `@media\\s*\\((?:min-width:\\s*|width\\s*>=\\s*)${rem}\\)`,
      ).test(css)

    // 1. Default Tailwind v4 theme compiles all 13 container (16rem..80rem) and 5 viewport (40rem..96rem) thresholds
    const defaultCss = await compileTailwindCssFixture("")
    for (const rem of [
      "16rem",
      "18rem",
      "20rem",
      "24rem",
      "28rem",
      "32rem",
      "36rem",
      "42rem",
      "48rem",
      "56rem",
      "64rem",
      "72rem",
      "80rem",
    ]) {
      expect(hasContainerQuery(defaultCss, rem), `container ${rem}`).toBe(true)
    }
    for (const rem of ["40rem", "48rem", "64rem", "80rem", "96rem"]) {
      expect(hasMediaQuery(defaultCss, rem), `viewport ${rem}`).toBe(true)
    }

    // 2. Ordinary @theme override moves md to 29rem (container) and 51rem (viewport) without publishing :root --breakpoint-md
    const overrideCss = await compileTailwindCssFixture(`
      @theme {
        --container-md: 29rem;
        --breakpoint-md: 51rem;
      }
    `)
    expect(hasContainerQuery(overrideCss, "29rem")).toBe(true)
    expect(hasMediaQuery(overrideCss, "51rem")).toBe(true)
    expect(overrideCss).not.toContain("--breakpoint-md: 51rem")

    // 3. Removing md (--container-md: initial; --breakpoint-md: initial) compiles cleanly and drops md rules
    // so preceding sm (24rem / 40rem) remains active until lg (32rem / 64rem)
    const removedCss = await compileTailwindCssFixture(`
      @theme {
        --container-md: initial;
        --breakpoint-md: initial;
      }
    `)
    expect(hasContainerQuery(removedCss, "28rem")).toBe(false)
    expect(hasMediaQuery(removedCss, "48rem")).toBe(false)
    expect(hasContainerQuery(removedCss, "24rem")).toBe(true)
    expect(hasContainerQuery(removedCss, "32rem")).toBe(true)
    expect(hasMediaQuery(removedCss, "40rem")).toBe(true)
    expect(hasMediaQuery(removedCss, "64rem")).toBe(true)

    // 4. Registering container-only card (22rem) and wide (40rem) in host @theme + GRID_BREAKPOINTS.container
    const baseTableSource = fs.readFileSync(GRID_BREAKPOINTS_FILE, "utf8")
    const extendedTableSource = baseTableSource.replace(
      '"7xl": {',
      `card: {
      columns: "@card/grid-space:[--_grid-cols:var(--_gc-card)]",
      rows: "@card/grid-space:[--_grid-rows:var(--_gr-card)]",
      colStart: "@card/grid-space:[--_c-start-cq:var(--_cs-card)] @card/grid-space:[--_c-start-num-cq:var(--_csn-card)]",
      rowStart: "@card/grid-space:[--_r-start-cq:var(--_rs-card)]",
      colSpan: "@card/grid-space:[--_c-span-cq:var(--_cp-card)]",
      rowSpan: "@card/grid-space:[--_r-span-cq:var(--_rp-card)]",
      unitCell: "@card/grid-space:[--_sq-a-cq:var(--_sqa-cq-card)]",
      cutV: "@card/grid-space:[--_cut-v:var(--_cv-card)] @card/grid-space:[--_cut-v-tier:var(--_cvt-card)]",
      cutH: "@card/grid-space:[--_cut-h:var(--_ch-card)] @card/grid-space:[--_cut-h-tier:var(--_cht-card)]",
      markX: "@card/grid-space:[--_mxc-cq:var(--_mxc-c-card)] @card/grid-space:[--_mxk-cq:var(--_mxk-c-card)]",
      markY: "@card/grid-space:[--_myc-cq:var(--_myc-c-card)] @card/grid-space:[--_myk-cq:var(--_myk-c-card)]",
    },
    wide: {
      columns: "@wide/grid-space:[--_grid-cols:var(--_gc-wide)]",
      rows: "@wide/grid-space:[--_grid-rows:var(--_gr-wide)]",
      colStart: "@wide/grid-space:[--_c-start-cq:var(--_cs-wide)] @wide/grid-space:[--_c-start-num-cq:var(--_csn-wide)]",
      rowStart: "@wide/grid-space:[--_r-start-cq:var(--_rs-wide)]",
      colSpan: "@wide/grid-space:[--_c-span-cq:var(--_cp-wide)]",
      rowSpan: "@wide/grid-space:[--_r-span-cq:var(--_rp-wide)]",
      unitCell: "@wide/grid-space:[--_sq-a-cq:var(--_sqa-cq-wide)]",
      cutV: "@wide/grid-space:[--_cut-v:var(--_cv-wide)] @wide/grid-space:[--_cut-v-tier:var(--_cvt-wide)]",
      cutH: "@wide/grid-space:[--_cut-h:var(--_ch-wide)] @wide/grid-space:[--_cut-h-tier:var(--_cht-wide)]",
      markX: "@wide/grid-space:[--_mxc-cq:var(--_mxc-c-wide)] @wide/grid-space:[--_mxk-cq:var(--_mxk-c-wide)]",
      markY: "@wide/grid-space:[--_myc-cq:var(--_myc-c-wide)] @wide/grid-space:[--_myk-cq:var(--_myk-c-wide)]",
    },
    "7xl": {`,
    )
    expect(extendedTableSource).not.toBe(baseTableSource)
    const customCss = await compileTailwindCssFixture(
      `
      @theme {
        --container-card: 22rem;
        --container-wide: 40rem;
      }
      `,
      [
        {
          filename: "custom-grid-breakpoints.ts",
          content: extendedTableSource,
        },
      ],
    )
    expect(hasContainerQuery(customCss, "22rem")).toBe(true)
    expect(hasContainerQuery(customCss, "40rem")).toBe(true)
    expect(hasMediaQuery(customCss, "22rem")).toBe(false)

    // Type-check an installed copy of grid-breakpoints.ts with container-only card & wide added:
    // accepted on container Grid and rejected on viewport Grid & GridCell<"viewport">
    const virtualCheckFile = path.join(
      ROOT_DIR,
      "tests/unit/layout/__virtual-grid-custom-breakpoints.tsx",
    )
    const virtualCheckSource = `
      import { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"
      export const ok = (
        <Grid columns={{ base: 1, card: 2, wide: 4 }}>
          <GridCell colSpan={{ base: 1, card: 2, wide: 2 }}>A</GridCell>
        </Grid>
      )
      export const badViewportGrid = (
        // @ts-expect-error card is container-only and rejected on viewport Grid
        <Grid responsive="viewport" columns={{ base: 1, card: 2 }} />
      )
      export const badViewportCell = (
        // @ts-expect-error wide is container-only and rejected on GridCell<"viewport">
        <GridCell<"viewport"> colSpan={{ base: 1, wide: 2 }} />
      )
    `
    const rootTsconfig = ts.readConfigFile(
      path.join(ROOT_DIR, "tsconfig.json"),
      ts.sys.readFile,
    )
    const parsed = ts.parseJsonConfigFileContent(
      rootTsconfig.config,
      ts.sys,
      ROOT_DIR,
    )
    const compilerOptions: ts.CompilerOptions = {
      ...parsed.options,
      noEmit: true,
    }
    const baseHost = ts.createCompilerHost(compilerOptions)
    const virtualFiles = new Map<string, string>([
      [path.resolve(GRID_BREAKPOINTS_FILE), extendedTableSource],
      [path.resolve(virtualCheckFile), virtualCheckSource],
    ])
    const host: ts.CompilerHost = {
      ...baseHost,
      fileExists: (fileName) =>
        virtualFiles.has(path.resolve(fileName)) ||
        baseHost.fileExists(fileName),
      readFile: (fileName) =>
        virtualFiles.get(path.resolve(fileName)) ?? baseHost.readFile(fileName),
      getSourceFile: (fileName, languageVersion, ...rest) => {
        const overridden = virtualFiles.get(path.resolve(fileName))
        if (overridden !== undefined) {
          return ts.createSourceFile(fileName, overridden, languageVersion)
        }
        return baseHost.getSourceFile(fileName, languageVersion, ...rest)
      },
    }
    const program = ts.createProgram([virtualCheckFile], compilerOptions, host)
    const breakpointsSourceFile = program.getSourceFile(GRID_BREAKPOINTS_FILE)
    const virtualCheckSourceFile = program.getSourceFile(virtualCheckFile)
    expect(breakpointsSourceFile).toBeDefined()
    expect(virtualCheckSourceFile).toBeDefined()
    const diagnostics = [
      ...ts.getPreEmitDiagnostics(program, breakpointsSourceFile),
      ...ts.getPreEmitDiagnostics(program, virtualCheckSourceFile),
    ].map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))
    expect(diagnostics).toEqual([])

    // 5. @theme static publishes :root --breakpoint-md: 51rem AND moves useBreakpointValue to 816px
    const staticCss = await compileTailwindCssFixture(`
      @theme static {
        --container-md: 29rem;
        --breakpoint-md: 51rem;
      }
    `)
    expect(hasContainerQuery(staticCss, "29rem")).toBe(true)
    expect(hasMediaQuery(staticCss, "51rem")).toBe(true)
    expect(staticCss).toContain("--breakpoint-md: 51rem")

    // Compare useBreakpointValue at 767, 768, 815, 816, 879, 880px (16px root font)
    // against provider set to md="880px", with and without published :root --breakpoint-md: 51rem
    document.documentElement.style.removeProperty("--breakpoint-md")
    const media = installMediaQueries()
    media.setWidth(767)
    const providerBreakpoints = { ...responsiveBreakpoints, md: "880px" }

    function mountHookPair() {
      let defaultVal: string | undefined = ""
      let providerVal: string | undefined = ""
      function DefaultProbe() {
        defaultVal = useBreakpointValue({ base: "base", md: "md" })
        return null
      }
      function ProviderProbe() {
        providerVal = useBreakpointValue({ base: "base", md: "md" })
        return null
      }
      const root = createTestRoot()
      root.render(
        <>
          <DefaultProbe />
          <ResponsiveProvider breakpoints={providerBreakpoints}>
            <ProviderProbe />
          </ResponsiveProvider>
        </>,
      )
      return {
        get defaultVal() {
          return defaultVal
        },
        get providerVal() {
          return providerVal
        },
        unmount: root.unmount,
      }
    }

    const noRootPair = mountHookPair()
    try {
      // Without published root tokens: default switches at 768px, provider switches at 880px
      expect(noRootPair.defaultVal).toBe("base")
      expect(noRootPair.providerVal).toBe("base")

      act(() => media.setWidth(768))
      expect(noRootPair.defaultVal).toBe("md")
      expect(noRootPair.providerVal).toBe("base")

      act(() => media.setWidth(815))
      expect(noRootPair.defaultVal).toBe("md")
      expect(noRootPair.providerVal).toBe("base")

      act(() => media.setWidth(816))
      expect(noRootPair.defaultVal).toBe("md")
      expect(noRootPair.providerVal).toBe("base")

      act(() => media.setWidth(880))
      expect(noRootPair.defaultVal).toBe("md")
      expect(noRootPair.providerVal).toBe("md")
    } finally {
      noRootPair.unmount()
    }

    // With static publication (:root --breakpoint-md: 51rem = 816px): both switch at 816px
    document.documentElement.style.setProperty("--breakpoint-md", "51rem")
    media.setWidth(815)
    const staticPair = mountHookPair()
    try {
      expect(staticPair.defaultVal).toBe("base")
      expect(staticPair.providerVal).toBe("base")

      act(() => media.setWidth(816))
      expect(staticPair.defaultVal).toBe("md")
      expect(staticPair.providerVal).toBe("md")

      // Changing only the root variable moves the hook alone (never alters Grid)
      document.documentElement.style.setProperty("--breakpoint-md", "55rem")
      const movedRootPair = mountHookPair()
      try {
        expect(movedRootPair.defaultVal).toBe("base")
        expect(movedRootPair.providerVal).toBe("base")
        act(() => media.setWidth(880))
        expect(movedRootPair.defaultVal).toBe("md")
        expect(movedRootPair.providerVal).toBe("md")
      } finally {
        movedRootPair.unmount()
      }

      // Changing ResponsiveProvider never changes Grid's compiled markup or viewport utilities
      const gridWithoutProvider = renderToStaticMarkup(
        <Grid responsive="viewport" columns={{ base: 1, md: 3 }}>
          <GridCell>Item</GridCell>
        </Grid>,
      )
      const gridWithProvider = renderToStaticMarkup(
        <ResponsiveProvider breakpoints={providerBreakpoints}>
          <Grid responsive="viewport" columns={{ base: 1, md: 3 }}>
            <GridCell>Item</GridCell>
          </Grid>
        </ResponsiveProvider>,
      )
      expect(gridWithProvider).toBe(gridWithoutProvider)
    } finally {
      staticPair.unmount()
      document.documentElement.style.removeProperty("--breakpoint-md")
    }
  }, 30_000)

  it("exports resolveResponsiveProp with explicit missingBaseFallback and exact single-warning semantics", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const seenCalls: Array<{ raw: unknown; tier: string | undefined }> = []
      const normalize = (raw: unknown, tier?: string): string => {
        seenCalls.push({ raw, tier })
        if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1) {
          return String(raw)
        }
        gridResponsive.warnGridDev(
          `Invalid value (${String(raw)}) at ${tier ?? "scalar"}`,
        )
        return "invalid"
      }

      // 1. { base: undefined, md: 3 }: 1 missing-base warning, normalize NOT called for base
      warnSpy.mockClear()
      seenCalls.length = 0
      const undefBase = gridResponsive.resolveResponsiveProp({
        input: { base: undefined, md: 3 },
        propName: "testProp",
        mode: "container",
        missingBaseFallback: "fallback",
        normalize,
      })
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(undefBase).toEqual({
        base: "fallback",
        tiers: { md: "3" },
        tierKeys: ["md"],
        isResponsive: true,
      })
      expect(seenCalls).toEqual([{ raw: 3, tier: "md" }])

      // 2. { md: 3 }: 1 missing-base warning, normalize NOT called for base
      warnSpy.mockClear()
      seenCalls.length = 0
      const omittedBase = gridResponsive.resolveResponsiveProp({
        input: { md: 3 },
        propName: "testProp",
        mode: "container",
        missingBaseFallback: "fallback",
        normalize,
      })
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(omittedBase).toEqual({
        base: "fallback",
        tiers: { md: "3" },
        tierKeys: ["md"],
        isResponsive: true,
      })
      expect(seenCalls).toEqual([{ raw: 3, tier: "md" }])

      // 3. scalar undefined: 1 normalizer warning with tier === undefined
      warnSpy.mockClear()
      seenCalls.length = 0
      const scalarUndef = gridResponsive.resolveResponsiveProp({
        input: undefined,
        propName: "testProp",
        mode: "container",
        missingBaseFallback: "fallback",
        normalize,
      })
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(scalarUndef).toEqual({
        base: "invalid",
        tiers: {},
        tierKeys: [],
        isResponsive: false,
      })
      expect(seenCalls).toEqual([{ raw: undefined, tier: undefined }])

      // 4. { base: 0, md: 3 }: 1 normalizer warning with tier === "base", no missing-base warning
      warnSpy.mockClear()
      seenCalls.length = 0
      const invalidBase = gridResponsive.resolveResponsiveProp({
        input: { base: 0, md: 3 },
        propName: "testProp",
        mode: "container",
        missingBaseFallback: "fallback",
        normalize,
      })
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(invalidBase).toEqual({
        base: "invalid",
        tiers: { md: "3" },
        tierKeys: ["md"],
        isResponsive: true,
      })
      expect(seenCalls).toEqual([
        { raw: 0, tier: "base" },
        { raw: 3, tier: "md" },
      ])

      // 5. silent: true suppresses missing-base and unknown-key warnings, and orders tiers by mode table
      warnSpy.mockClear()
      const silentResolved = gridResponsive.resolveResponsiveProp({
        input: { lg: 4, sm: 2, "3xs": 1, unknown: 9 },
        propName: "testProp",
        mode: "viewport",
        missingBaseFallback: "fallback",
        normalize: (raw) => String(raw),
        silent: true,
      })
      expect(warnSpy).not.toHaveBeenCalled()
      expect(silentResolved).toEqual({
        base: "fallback",
        tiers: { sm: "2", lg: "4" },
        tierKeys: ["sm", "lg"],
        isResponsive: true,
      })
    } finally {
      warnSpy.mockRestore()
    }
  })
})
