import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { createRef, Fragment, type ReactNode } from "react"
import react from "@vitejs/plugin-react"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { build, type Plugin } from "vite"
import { describe, expect, it, vi } from "vitest"

import { CORNER_MARKS_FINISHES } from "@/components/ui/shadcn-extended/corner-marks"
import {
  GRID_CELL_ELEMENTS,
  GRID_DECORATION_MARKER,
  GRID_ELEMENTS,
  Grid,
  GridCell,
  type GridCellElement,
  type GridElement,
} from "@/components/ui/shadcn-extended/grid"
import * as gridGeometry from "@/components/ui/shadcn-extended/grid-geometry"

import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import {
  collectManifestCssSelectors,
  countCssSelectorOccurrences,
} from "../../../scripts/lib/css-syntax.mjs"
import {
  validateManifestCssMirrorSync,
  validateNoStaticJsxInspection,
} from "../../../scripts/lib/governance-invariants.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { registryAliasPlugin } from "../../../scripts/lib/vite-aliases.mjs"
import { getAssembledRegistryMap } from "../../setup/registry-test-helpers"
import {
  bundleFixture,
  findActiveModulesMatching,
} from "../../setup/rolldown-bundle-helper"

const GRID_DIR = path.join(ROOT_DIR, "registry/shadcn/ui/layout/grid")
const GRID_MANIFEST_REL = "registry/shadcn/ui/layout/grid/grid.manifest.json"
const GRID_MANIFEST_PATH = path.join(ROOT_DIR, GRID_MANIFEST_REL)

interface GridMarkupCounts {
  readonly gridHosts: number
  readonly scopeWrappers: number
  readonly verticalGuides: number
  readonly horizontalGuides: number
  readonly totalGuides: number
  readonly gutterRefs: number
  readonly cornerMarks: number
  readonly edgeWrappers: number
  readonly cutElements: number
  readonly markElements: number
}

function countGridMarkup(
  html: string,
  expectedHosts: number,
  expectedCells: number,
): GridMarkupCounts {
  const openTags = [...html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)]
  const gridHosts = openTags.filter((m) =>
    /\bdata-slot="grid"/.test(m[2] ?? ""),
  ).length
  const scopeWrappers = openTags.filter((m) =>
    /\bdata-slot="grid-scope"/.test(m[2] ?? ""),
  ).length
  const guideTags = openTags.filter((m) =>
    /\bdata-slot="grid-guide"/.test(m[2] ?? ""),
  )
  const verticalGuides = guideTags.filter((m) =>
    /\bdata-axis="vertical"/.test(m[2] ?? ""),
  ).length
  const horizontalGuides = guideTags.filter((m) =>
    /\bdata-axis="horizontal"/.test(m[2] ?? ""),
  ).length
  const gutterRefs = openTags.filter((m) =>
    /\bdata-grid-gutter\b/.test(m[2] ?? ""),
  ).length
  const cornerMarks = openTags.filter((m) =>
    /\bdata-slot="corner-marks"/.test(m[2] ?? ""),
  ).length
  const cutElements = openTags.filter((m) =>
    /\bdata-slot="grid-cut"/.test(m[2] ?? ""),
  ).length
  const markElements = openTags.filter((m) =>
    /\bdata-slot="grid-mark"/.test(m[2] ?? ""),
  ).length

  const accountedElements =
    gridHosts +
    scopeWrappers +
    expectedCells +
    guideTags.length +
    gutterRefs +
    cornerMarks +
    cutElements +
    markElements
  const edgeWrappers = Math.max(0, openTags.length - accountedElements)

  expect(gridHosts).toBe(expectedHosts)
  return {
    gridHosts,
    scopeWrappers,
    verticalGuides,
    horizontalGuides,
    totalGuides: guideTags.length,
    gutterRefs,
    cornerMarks,
    edgeWrappers,
    cutElements,
    markElements,
  }
}

async function buildProductionServerModule(
  entrySource: string,
): Promise<string> {
  const virtualId = "\0grid-flight-entry.tsx"
  const virtualPlugin: Plugin = {
    name: "grid-virtual-flight-entry",
    resolveId(id) {
      return id === virtualId ? id : null
    },
    load(id) {
      return id === virtualId ? entrySource : null
    },
  }
  const result = await build({
    configFile: false,
    mode: "production",
    logLevel: "silent",
    oxc: { jsx: { development: false } },
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    plugins: [registryAliasPlugin(), react(), virtualPlugin],
    build: {
      write: false,
      minify: false,
      target: "es2022",
      rolldownOptions: {
        input: virtualId,
        preserveEntrySignatures: "strict",
        external: ["react", "react-dom", "react/jsx-runtime", "cn"],
      },
    },
  })
  const outputs = Array.isArray(result) ? result : [result]
  const firstOutput = outputs[0]
  if (firstOutput === undefined || !("output" in firstOutput)) {
    throw new Error("Expected Vite/Rolldown build output")
  }
  const entryChunk = firstOutput.output.find(
    (entry) => entry.type === "chunk" && entry.isEntry,
  )
  if (!entryChunk || entryChunk.type !== "chunk") {
    throw new Error("Expected entry chunk")
  }
  return entryChunk.code
}

describe("Grid SSR markup, polymorphism, placement, and validation", () => {
  it("defaults Grid and GridCell to div with complete frame and continuous guides, and omits unused helpers on 1x1", () => {
    const bareHtml = renderToString(
      <Grid>
        <GridCell>Solo</GridCell>
      </Grid>,
    )
    expect(bareHtml.startsWith("<div ")).toBe(true)
    expect(bareHtml).toContain('data-slot="grid"')
    expect(bareHtml).toContain('data-frame="all"')
    expect(bareHtml).toContain('data-guides="both"')
    expect(bareHtml).not.toContain("data-corner-marks")
    expect(bareHtml).toContain('<div data-slot="grid-cell">Solo</div>')

    const bareCounts = countGridMarkup(bareHtml, 1, 1)
    expect(bareCounts.totalGuides).toBe(0)
    expect(bareCounts.gutterRefs).toBe(0)
    expect(bareCounts.scopeWrappers).toBe(0)
    expect(bareCounts.cornerMarks).toBe(0)
    expect(bareCounts.edgeWrappers).toBe(0)
    expect(bareCounts.cutElements).toBe(0)
    expect(bareCounts.markElements).toBe(0)

    const threeByTwoHtml = renderToString(
      <Grid columns={3} rows={2}>
        <GridCell>1</GridCell>
        <GridCell>2</GridCell>
        <GridCell>3</GridCell>
        <GridCell>4</GridCell>
        <GridCell>5</GridCell>
        <GridCell>6</GridCell>
      </Grid>,
    )
    const threeByTwoCounts = countGridMarkup(threeByTwoHtml, 1, 6)
    expect(threeByTwoCounts.verticalGuides).toBe(2)
    expect(threeByTwoCounts.horizontalGuides).toBe(1)
    expect(threeByTwoCounts.gutterRefs).toBe(1)
    expect(threeByTwoCounts.scopeWrappers).toBe(0)
  })

  it("supports all 9 ADR-0032 structural hosts on Grid and GridCell, plus a and button only on GridCell", () => {
    expect(GRID_ELEMENTS).toEqual([
      "div",
      "section",
      "article",
      "aside",
      "header",
      "footer",
      "main",
      "nav",
      "form",
    ])
    expect(GRID_CELL_ELEMENTS).toEqual([...GRID_ELEMENTS, "a", "button"])

    for (const tag of GRID_ELEMENTS) {
      const html = renderToString(
        <Grid as={tag} id={`g-${tag}`} dir="rtl" columns={2}>
          <GridCell as={tag} id={`c-${tag}`}>
            {tag}
          </GridCell>
        </Grid>,
      )
      expect(html.startsWith(`<${tag} `)).toBe(true)
      expect(html.endsWith(`</${tag}>`)).toBe(true)
      expect(html).toContain('data-slot="grid"')
      expect(html).toContain('data-slot="grid-cell"')
      expect(html).toContain(`id="g-${tag}"`)
      expect(html).toContain(`id="c-${tag}"`)
    }

    const interactiveHtml = renderToString(
      <Grid columns={3}>
        <GridCell as="a" href="/projects">
          Projects
        </GridCell>
        <GridCell as="button">Action</GridCell>
        <GridCell as="button" type="submit">
          Save
        </GridCell>
        <GridCell as="button" type="reset" disabled>
          Reset
        </GridCell>
      </Grid>,
    )
    expect(interactiveHtml).toContain(
      '<a href="/projects" data-slot="grid-cell">Projects</a>',
    )
    expect(interactiveHtml).toContain(
      '<button type="button" data-slot="grid-cell">Action</button>',
    )
    expect(interactiveHtml).toContain(
      '<button type="submit" data-slot="grid-cell">Save</button>',
    )
    expect(interactiveHtml).toContain('type="reset"')
    expect(interactiveHtml).toContain("disabled")

    // Untyped anchor missing href leaves destination unset
    const untypedAnchor = renderToStaticMarkup(
      <Grid columns={1}>
        <GridCell {...({ as: "a" } as object)}>No destination</GridCell>
      </Grid>,
    )
    expect(untypedAnchor).toContain(
      '<a data-slot="grid-cell">No destination</a>',
    )
    expect(untypedAnchor).not.toContain("href=")

    // Untyped unsupported host falls back safely to <div>
    const badHost = renderToStaticMarkup(
      <Grid {...({ as: "ul" } as object)}>
        <GridCell {...({ as: "li" } as object)}>Fallback</GridCell>
      </Grid>,
    )
    expect(badHost.startsWith("<div ")).toBe(true)
    expect(badHost).toContain('<div data-slot="grid-cell">Fallback</div>')
  })

  it("protects reserved data-* slots and states against untyped and narrowed spreads while forwarding unrelated attributes", () => {
    const forgedGrid: Record<string, unknown> = {
      "data-slot": "fake-grid",
      "data-frame": "all",
      "data-guides": "both",
      "data-corner-marks": "crop",
      "data-segmented-guides": "both",
      "data-responsive": "viewport",
      render: "nope",
      asChild: true,
      "data-testid": "real-grid",
      "data-category": "overview",
    }
    const forgedCell: Record<string, unknown> = {
      "data-slot": "fake-cell",
      "data-pattern": "hatched",
      "data-solid": "both",
      "data-unit-cell": "",
      render: "nope",
      asChild: true,
      "data-testid": "real-cell",
      "data-category": "metric",
    }

    const html = renderToString(
      <Grid
        columns={2}
        frame={false}
        guides={false}
        {...(forgedGrid as object)}
      >
        <GridCell {...(forgedCell as object)}>Plain</GridCell>
      </Grid>,
    )
    expect(html).toContain('data-slot="grid"')
    expect(html).not.toContain("fake-grid")
    expect(html).not.toContain("data-frame")
    expect(html).not.toContain("data-guides")
    expect(html).not.toContain("data-corner-marks")
    expect(html).not.toContain("data-segmented-guides")
    expect(html).not.toContain("data-responsive")
    expect(html).toContain('data-testid="real-grid"')
    expect(html).toContain('data-category="overview"')
    expect(html).toContain('data-slot="grid-cell"')
    expect(html).not.toContain("fake-cell")
    expect(html).not.toContain("data-pattern")
    expect(html).not.toContain("data-solid")
    expect(html).not.toContain("data-unit-cell")
    expect(html).not.toContain("asChild")
    expect(html).toContain('data-testid="real-cell"')
    expect(html).toContain('data-category="metric"')

    // Narrowed TypeScript spread carrying conflicting active states
    const narrowedSpread: { readonly id: string; readonly className?: string } =
      {
        id: "narrow-grid",
        className: "gap-4",
        ...({
          "data-slot": "hijack",
          "data-frame": "horizontal",
          "data-guides": "vertical",
        } as object),
      }
    const narrowedHtml = renderToString(
      <Grid
        columns={2}
        frame="vertical"
        guides="horizontal"
        {...narrowedSpread}
      >
        <GridCell pattern="dotted">Dotted</GridCell>
      </Grid>,
    )
    expect(narrowedHtml).toContain('data-slot="grid"')
    expect(narrowedHtml).toContain('data-frame="vertical"')
    expect(narrowedHtml).toContain('data-guides="horizontal"')
    expect(narrowedHtml).toContain('data-pattern="dotted"')
    expect(narrowedHtml).toContain('id="narrow-grid"')
  })

  it("handles grouped arrays, mapped cells, nested fragments, opaque children, null siblings, and out-of-range colStart release", () => {
    function EmptySibling() {
      return null
    }
    const groupedHtml = renderToString(
      <Grid columns={3} rows={2}>
        {[
          <GridCell key="a">A</GridCell>,
          <Fragment key="grp">
            <Fragment>
              {["B", "C"].map((label) => (
                <GridCell key={label}>{label}</GridCell>
              ))}
            </Fragment>
            {null}
            {false}
          </Fragment>,
        ]}
        <div data-opaque="">Opaque</div>
        <EmptySibling />
      </Grid>,
    )
    expect(groupedHtml).toContain("A")
    expect(groupedHtml).toContain("B")
    expect(groupedHtml).toContain("C")
    expect(groupedHtml).toContain("Opaque")

    // Verify mapDirectTree preserves Fragment keys and exact object references for unchanged branches
    const unchangedFrag = (
      <Fragment key="f1">
        <GridCell key="item">First</GridCell>
      </Fragment>
    )
    const changedFrag = (
      <Fragment key="f2">
        <GridCell key="item" colStart={5} rowStart={2} colSpan={2}>
          Released
        </GridCell>
      </Fragment>
    )
    const tree: ReactNode = [unchangedFrag, changedFrag]
    const mapped = gridGeometry.mapDirectTree(tree, (el) => {
      const p = el.props as { readonly colStart?: number }
      return p.colStart === 5 ? (
        <GridCell key="item" colSpan={2}>
          Released
        </GridCell>
      ) : (
        el
      )
    }) as ReactNode[]
    expect(mapped[0]).toBe(unchangedFrag)
    expect(mapped[1]).not.toBe(changedFrag)

    // Out-of-range colStart releases both starts to auto and keeps span
    const releasedHtml = renderToString(
      <Grid columns={2}>
        <GridCell colStart={1} rowStart={1}>
          First
        </GridCell>
        <GridCell colStart={3} rowStart={1} colSpan={2}>
          Released
        </GridCell>
      </Grid>,
    )
    expect(releasedHtml).toContain("--_c-start:1")
    expect(releasedHtml).not.toContain("--_c-start:3")
    expect(releasedHtml).toContain("--_c-span:2")

    // Extension of rows={2} by a 2-row span starting at row 3 -> 4 rows (3 horizontal guides); removal restores 1
    const extendedHtml = renderToString(
      <Grid columns={2} rows={2}>
        <GridCell rowStart={3} rowSpan={2}>
          Tall
        </GridCell>
      </Grid>,
    )
    expect(countGridMarkup(extendedHtml, 1, 1).horizontalGuides).toBe(3)

    const restoredHtml = renderToString(<Grid columns={2} rows={2} />)
    expect(countGridMarkup(restoredHtml, 1, 0).horizontalGuides).toBe(1)

    // Row-only implicit column: 1 declared column gets 0 interior vertical guides
    const implicitColHtml = renderToString(
      <Grid columns={1}>
        <GridCell rowStart={1}>One</GridCell>
        <GridCell rowStart={1}>Two</GridCell>
      </Grid>,
    )
    const implicitCounts = countGridMarkup(implicitColHtml, 1, 2)
    expect(implicitCounts.verticalGuides).toBe(0)
    expect(implicitCounts.horizontalGuides).toBe(0)
    expect(implicitCounts.gutterRefs).toBe(0)
  })

  it("prepares guide rows without declaring tracks or removing known boundaries", () => {
    function Group() {
      return <GridCell colSpan={2} />
    }
    const html = renderToStaticMarkup(
      <Grid columns={2} guideRows={6} segmentedGuides>
        <Group />
      </Grid>,
    )
    expect(countGridMarkup(html, 1, 1)).toMatchObject({
      horizontalGuides: 10,
      verticalGuides: 6,
      scopeWrappers: 0,
    })
    expect(html).not.toMatch(/guiderows|--_grid-rows/i)
    const minimum = renderToStaticMarkup(
      <Grid columns={2} rows={3} guideRows={1} />,
    )
    expect(countGridMarkup(minimum, 1, 0).horizontalGuides).toBe(2)
    const empty = renderToStaticMarkup(<Grid guideRows={6} />)
    expect(countGridMarkup(empty, 1, 0)).toMatchObject({
      totalGuides: 0,
      gutterRefs: 0,
    })
    const vertical = renderToStaticMarkup(
      <Grid columns={2} guides="vertical" guideRows={6} />,
    )
    expect(countGridMarkup(vertical, 1, 0).totalGuides).toBe(1)
  })

  it("warns in development only on invalid numeric inputs and applies ADR-0032 fallbacks while retaining content", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const invalidValues = [
        0,
        -2,
        1.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
      ]
      for (const bad of invalidValues) {
        const html = renderToString(
          <Grid columns={bad} rows={bad} guideRows={bad}>
            <GridCell colStart={bad} rowStart={bad} colSpan={bad} rowSpan={bad}>
              Kept
            </GridCell>
          </Grid>,
        )
        expect(html).toContain("Kept")
        expect(html).toContain("--_grid-cols:1")
        expect(html).not.toContain("--_grid-rows:")
        expect(countGridMarkup(html, 1, 1).totalGuides).toBe(0)
      }
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("guideRows"))
      expect(warnSpy.mock.calls.length).toBeGreaterThanOrEqual(
        invalidValues.length * 4,
      )

      warnSpy.mockClear()
      const prevEnv = process.env.NODE_ENV
      process.env.NODE_ENV = "production"
      try {
        const prodHtml = renderToString(
          <Grid columns={0} rows={-1} guideRows={Object.create(null)}>
            <GridCell
              colStart={0}
              rowStart={1.5}
              colSpan={Number.NaN}
              rowSpan={Number.POSITIVE_INFINITY}
            >
              ProdKept
            </GridCell>
          </Grid>,
        )
        expect(prodHtml).toContain("ProdKept")
        expect(warnSpy).not.toHaveBeenCalled()
      } finally {
        process.env.NODE_ENV = prevEnv
      }
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("enforces compile-time polymorphic types, required href on links, and rejects list/custom/render/asChild/reserved props", () => {
    const _typeChecks = () => {
      function Custom({ children }: { readonly children?: string }) {
        return <div>{children}</div>
      }
      const gridDivRef = createRef<HTMLDivElement>()
      const gridFormRef = createRef<HTMLFormElement>()
      const cellAnchorRef = createRef<HTMLAnchorElement>()
      const cellButtonRef = createRef<HTMLButtonElement>()

      const okGrid = (
        <Grid
          ref={gridDivRef}
          columns={3}
          rows={2}
          frame="horizontal"
          guides="vertical"
          cornerMarks="crop"
          data-testid="ok-grid"
        >
          <GridCell as="a" ref={cellAnchorRef} href="/docs">
            Docs
          </GridCell>
          <GridCell
            as="button"
            ref={cellButtonRef}
            type="submit"
            pattern="hatched"
            onClick={(e) => e.currentTarget.form}
          >
            Submit
          </GridCell>
        </Grid>
      )
      const okFormGrid = (
        <Grid as="form" ref={gridFormRef} action="/save">
          <GridCell as="article" pattern="dotted">
            Body
          </GridCell>
        </Grid>
      )

      // @ts-expect-error Grid rejects anchor host
      const badGridAnchor = <Grid as="a" href="/x" />
      // @ts-expect-error Grid rejects button host
      const badGridButton = <Grid as="button" />
      // @ts-expect-error Grid rejects ul list host
      const badGridUl = <Grid as="ul" />
      // @ts-expect-error Grid rejects ol list host
      const badGridOl = <Grid as="ol" />
      // @ts-expect-error Grid rejects li list host
      const badGridLi = <Grid as="li" />
      // @ts-expect-error Grid rejects custom component host
      const badGridCustom = <Grid as={Custom} />
      // @ts-expect-error Grid rejects render prop
      const badGridRender = <Grid render={<div />} />
      // @ts-expect-error Grid rejects asChild prop
      const badGridAsChild = <Grid asChild />
      // @ts-expect-error Grid rejects data-slot override
      const badGridSlot = <Grid data-slot="custom" />
      // @ts-expect-error Grid rejects data-frame override
      const badGridFrame = <Grid data-frame="all" />
      // @ts-expect-error Grid rejects data-guides override
      const badGridGuides = <Grid data-guides="both" />
      // @ts-expect-error Grid rejects data-corner-marks override
      const badGridCorners = <Grid data-corner-marks="crop" />

      // @ts-expect-error GridCell anchor requires href
      const badCellAnchor = <GridCell as="a">No href</GridCell>
      // @ts-expect-error GridCell rejects ul list host
      const badCellUl = <GridCell as="ul" />
      // @ts-expect-error GridCell rejects ol list host
      const badCellOl = <GridCell as="ol" />
      // @ts-expect-error GridCell rejects li list host
      const badCellLi = <GridCell as="li" />
      // @ts-expect-error GridCell rejects custom component host
      const badCellCustom = <GridCell as={Custom} />
      // @ts-expect-error GridCell rejects render prop
      const badCellRender = <GridCell render={<div />} />
      // @ts-expect-error GridCell rejects asChild prop
      const badCellAsChild = <GridCell asChild />
      // @ts-expect-error GridCell rejects data-slot override
      const badCellSlot = <GridCell data-slot="custom" />
      // @ts-expect-error GridCell rejects data-pattern override
      const badCellPattern = <GridCell data-pattern="hatched" />
      // @ts-expect-error GridCell rejects data-solid override
      const badCellSolid = <GridCell data-solid="both" />

      const _elGrid: GridElement = "section"
      const _elCell: GridCellElement = "a"
      return [
        okGrid,
        okFormGrid,
        badGridAnchor,
        badGridButton,
        badGridUl,
        badGridOl,
        badGridLi,
        badGridCustom,
        badGridRender,
        badGridAsChild,
        badGridSlot,
        badGridFrame,
        badGridGuides,
        badGridCorners,
        badCellAnchor,
        badCellUl,
        badCellOl,
        badCellLi,
        badCellCustom,
        badCellRender,
        badCellAsChild,
        badCellSlot,
        badCellPattern,
        badCellSolid,
        _elGrid,
        _elCell,
        GRID_DECORATION_MARKER,
      ]
    }
    expect(typeof _typeChecks).toBe("function")
    // Boolean shorthand <Grid cornerMarks /> defaults to "crosshair" (matching Container & ADR-0032)
    const boolCornerHtml = renderToString(
      <Grid columns={2} cornerMarks>
        <GridCell>A</GridCell>
        <GridCell>B</GridCell>
      </Grid>,
    )
    expect(boolCornerHtml).toContain('data-corner-marks="crosshair"')
    expect(boolCornerHtml).toContain(
      '<span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair"></span>',
    )

    const boolCornerFalseHtml = renderToString(
      <Grid columns={2} cornerMarks={false}>
        <GridCell>A</GridCell>
        <GridCell>B</GridCell>
      </Grid>,
    )
    expect(boolCornerFalseHtml).not.toContain("data-corner-marks")
    expect(boolCornerFalseHtml).not.toContain('data-slot="corner-marks"')

    // Manifest scopes --_corner-border-* strictly to Grid's own corner marks (no leak into descendant CornerMarks)
    const parsedGridManifest = JSON.parse(
      fs.readFileSync(GRID_MANIFEST_PATH, "utf8"),
    ) as {
      readonly css: {
        readonly "@layer components": Record<string, Record<string, string>>
      }
    }
    const gridHostRule =
      parsedGridManifest.css["@layer components"][':where([data-slot="grid"])']
    expect(gridHostRule).not.toHaveProperty("--_corner-border-block")
    expect(gridHostRule).not.toHaveProperty("--_corner-border-inline")

    // Empty .grid-square::after excludes GridIntersections, mark probes, and corner gates
    const cssKeys = Object.keys(parsedGridManifest.css["@layer components"])
    const emptySquareKey = cssKeys.find((k) =>
      k.includes('.grid-square[data-slot="grid"]:not(:has('),
    )
    expect(emptySquareKey).toContain('[data-slot="grid-intersections"]')
    expect(emptySquareKey).toContain("[data-grid-mark-probe]")
    expect(emptySquareKey).toContain("[data-grid-corner-gate]")
  })
})

describe("Grid render, page-edge, and CornerMarks budgets (GR, PE, CM)", () => {
  it("keeps 10x10=18, 30x30=58, 100x100=198 boundaries across empty, full, and first-cell-pinned grids, and 20x10 100x2-col spans=28", () => {
    for (const [size, expectedBoundaries] of [
      [10, 18],
      [30, 58],
      [100, 198],
    ] as const) {
      const emptyHtml = renderToStaticMarkup(
        <Grid columns={size} rows={size} />,
      )
      const emptyCounts = countGridMarkup(emptyHtml, 1, 0)
      expect(emptyCounts.totalGuides).toBe(expectedBoundaries)
      expect(emptyCounts.verticalGuides).toBe(size - 1)
      expect(emptyCounts.horizontalGuides).toBe(size - 1)

      const totalCells = size * size
      const fullHtml = renderToStaticMarkup(
        <Grid columns={size}>
          {Array.from({ length: totalCells }, (_, i) => (
            <GridCell key={i}>{i}</GridCell>
          ))}
        </Grid>,
      )
      const fullCounts = countGridMarkup(fullHtml, 1, totalCells)
      expect(fullCounts.totalGuides).toBe(expectedBoundaries)

      const pinnedHtml = renderToStaticMarkup(
        <Grid columns={size}>
          <GridCell colStart={1} rowStart={1}>
            0
          </GridCell>
          {Array.from({ length: totalCells - 1 }, (_, i) => (
            <GridCell key={i + 1}>{i + 1}</GridCell>
          ))}
        </Grid>,
      )
      const pinnedCounts = countGridMarkup(pinnedHtml, 1, totalCells)
      expect(pinnedCounts.totalGuides).toBe(expectedBoundaries)
      // GR12: zero extra guide elements after pinning the first cell
      expect(pinnedCounts.totalGuides - fullCounts.totalGuides).toBe(0)
    }

    for (const pinned of [1, 100]) {
      const byColumn = renderToStaticMarkup(
        <Grid columns={10}>
          {Array.from({ length: 100 }, (_, i) => (
            <GridCell key={i} colStart={i < pinned ? (i % 10) + 1 : "auto"} />
          ))}
        </Grid>,
      )
      expect.soft(countGridMarkup(byColumn, 1, 100).totalGuides).toBe(18)
    }

    // 20x10 with 100 two-column spans = 28 boundaries (19 vertical + 9 horizontal)
    const twoColCells = Array.from({ length: 100 }, (_, i) => (
      <GridCell key={i} colSpan={2}>
        {i}
      </GridCell>
    ))
    const span20x10Html = renderToStaticMarkup(
      <Grid columns={20}>{twoColCells}</Grid>,
    )
    const span20x10Counts = countGridMarkup(span20x10Html, 1, 100)
    expect(span20x10Counts.totalGuides).toBe(28)
    expect(span20x10Counts.verticalGuides).toBe(19)
    expect(span20x10Counts.horizontalGuides).toBe(9)

    // Seam verification for #465: GRID_DECORATION_MARKER-tagged & RSC client-ref decorations add 0 guides
    const MockDetector = Object.assign(
      function MockDetector() {
        return null
      },
      { [GRID_DECORATION_MARKER]: true as const },
    )
    const withTwoDetectors = renderToStaticMarkup(
      <Grid columns={20}>
        {twoColCells}
        <MockDetector />
        <MockDetector />
      </Grid>,
    )
    expect(countGridMarkup(withTwoDetectors, 1, 100).totalGuides).toBe(28)

    const fakeFlightRef = {
      $$typeof: Symbol.for("react.client.reference"),
      $$id: "file:///grid-intersections.tsx#GridIntersections",
    }
    const flightElement = {
      $$typeof: Symbol.for("react.transitional.element"),
      type: fakeFlightRef,
      key: null,
      props: {},
    } as unknown as React.ReactElement
    expect(gridGeometry.isGridDecorationElement(flightElement)).toBe(true)
  })

  it("enforces GR1 row evaluation ceiling, GR7 excluded-axis counts on 12x3 (13/11/2/0), GR11/GR13, PE1/PE2, and CM1-CM3 across three Grids with +1 negative controls", () => {
    const rowEvalSpy = vi.spyOn(gridGeometry, "estimateGridRowCeiling")
    try {
      const bothHtml = renderToStaticMarkup(<Grid columns={12} rows={3} />)
      expect(rowEvalSpy).toHaveBeenCalledTimes(1)
      expect(countGridMarkup(bothHtml, 1, 0).totalGuides).toBe(13)

      rowEvalSpy.mockClear()
      const verticalHtml = renderToStaticMarkup(
        <Grid columns={12} rows={3} guides="vertical" />,
      )
      // GR7: excluded horizontal axis skips row evaluation completely
      expect(rowEvalSpy).toHaveBeenCalledTimes(0)
      const verticalCounts = countGridMarkup(verticalHtml, 1, 0)
      expect(verticalCounts.verticalGuides).toBe(11)
      expect(verticalCounts.horizontalGuides).toBe(0)

      rowEvalSpy.mockClear()
      const horizontalHtml = renderToStaticMarkup(
        <Grid columns={12} rows={3} guides="horizontal" />,
      )
      expect(rowEvalSpy).toHaveBeenCalledTimes(1)
      const horizontalCounts = countGridMarkup(horizontalHtml, 1, 0)
      expect(horizontalCounts.verticalGuides).toBe(0)
      expect(horizontalCounts.horizontalGuides).toBe(2)

      rowEvalSpy.mockClear()
      const offHtml = renderToStaticMarkup(
        <Grid columns={12} rows={3} guides={false} />,
      )
      expect(rowEvalSpy).toHaveBeenCalledTimes(0)
      const offCounts = countGridMarkup(offHtml, 1, 0)
      expect(offCounts.totalGuides).toBe(0)
      expect(offCounts.gutterRefs).toBe(0)
    } finally {
      rowEvalSpy.mockRestore()
    }

    // Placement conflict adds zero extra elements (GR13)
    const conflictHtml = renderToStaticMarkup(
      <Grid columns={2} rows={2}>
        <GridCell colStart={1} rowStart={1}>
          A
        </GridCell>
        <GridCell colStart={1} rowStart={1}>
          B
        </GridCell>
      </Grid>,
    )
    const conflictCounts = countGridMarkup(conflictHtml, 1, 2)
    expect(conflictCounts.totalGuides).toBe(2)
    expect(conflictCounts.edgeWrappers).toBe(0)

    // Three Grids with frame/corners off vs on under ADR-0035 & page-edge budgets
    const threeWithoutCorners = renderToStaticMarkup(
      <div>
        <Grid columns={2} frame={false}>
          <GridCell>A</GridCell>
          <GridCell>B</GridCell>
        </Grid>
        <Grid columns={2} frame="horizontal">
          <GridCell>C</GridCell>
          <GridCell>D</GridCell>
        </Grid>
        <Grid columns={2} frame="vertical">
          <GridCell>E</GridCell>
          <GridCell>F</GridCell>
        </Grid>
      </div>,
    )
    const withoutCounts = countGridMarkup(threeWithoutCorners, 3, 6)
    expect(withoutCounts.cornerMarks).toBe(0)
    expect(withoutCounts.edgeWrappers).toBe(1) // outer container <div>

    const threeWithCorners = renderToStaticMarkup(
      <div>
        <Grid columns={2} cornerMarks="crosshair">
          <GridCell>A</GridCell>
          <GridCell>B</GridCell>
        </Grid>
        <Grid
          columns={2}
          cornerMarks="crop"
          className="[--corner-start-end:transparent]"
        >
          <GridCell>C</GridCell>
          <GridCell>D</GridCell>
        </Grid>
        <Grid columns={2} cornerMarks="dots" frame={false}>
          <GridCell>E</GridCell>
          <GridCell>F</GridCell>
        </Grid>
      </div>,
    )
    const withCounts = countGridMarkup(threeWithCorners, 3, 6)
    expect(withCounts.cornerMarks).toBe(3)
    expect(withCounts.edgeWrappers).toBe(1)

    // All 5 CornerMarks finishes render 1 span <= 96 raw HTML bytes (CM1, CM10)
    for (const finish of CORNER_MARKS_FINISHES) {
      const html = renderToStaticMarkup(
        <Grid columns={2} cornerMarks={finish}>
          <GridCell>Cell</GridCell>
        </Grid>,
      )
      const cornerMatch = html.match(
        /<span\b[^>]*data-slot="corner-marks"[^>]*><\/span>/,
      )
      expect(cornerMatch).not.toBeNull()
      expect(Buffer.byteLength(cornerMatch![0], "utf8")).toBeLessThanOrEqual(96)
    }

    // Negative controls: +1 extra element trips each counter
    const extraGuideHtml = `${renderToStaticMarkup(<Grid columns={1} />).replace("</div>", '<span aria-hidden="true" data-slot="grid-guide" data-axis="vertical" data-line="2"></span></div>')}`
    expect(countGridMarkup(extraGuideHtml, 1, 0).totalGuides).toBe(1)
    const extraGutterHtml = `${renderToStaticMarkup(<Grid columns={1} />).replace("</div>", '<span aria-hidden="true" data-grid-gutter=""></span></div>')}`
    expect(countGridMarkup(extraGutterHtml, 1, 0).gutterRefs).toBe(1)
    const extraCornerHtml = `${renderToStaticMarkup(<Grid columns={2} cornerMarks="crosshair" />).replace("</div>", '<span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair"></span></div>')}`
    expect(countGridMarkup(extraCornerHtml, 1, 0).cornerMarks).toBe(2)
    const extraWrapperHtml = `<div data-edge-wrapper="">${renderToStaticMarkup(<Grid columns={1} />)}</div>`
    expect(countGridMarkup(extraWrapperHtml, 1, 0).edgeWrappers).toBe(1)
  })

  it(
    "emits zero React Flight client references against a positive client control",
    { timeout: 20_000 },
    async () => {
      const files = fs
        .readdirSync(GRID_DIR)
        .filter((f) => /\.(ts|tsx)$/.test(f))
      for (const file of files) {
        const relPath = `registry/shadcn/ui/layout/grid/${file}`
        const src = fs.readFileSync(path.join(GRID_DIR, file), "utf8")
        expect(src, `${file} must remain RSC-pure`).not.toMatch(
          /^\s*["']use client["']/m,
        )
        expect(
          validateNoStaticJsxInspection(src, relPath),
          `${file} must obey ADR-0013 static JSX ban`,
        ).toEqual([])
      }

      const compiledCode = await buildProductionServerModule(
        `export { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"`,
      )
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "grid-flight-"))
      try {
        const serverMod = path.join(tempDir, "grid.cjs")
        const controlMod = path.join(tempDir, "grid-client-control.cjs")
        const runner = path.join(tempDir, "flight-check.cjs")
        const rootPackageJson = path.join(ROOT_DIR, "package.json")

        const cjsBody = [
          `const __req = require("node:module").createRequire(${JSON.stringify(rootPackageJson)});`,
          `const cn = (...args) => args.filter(Boolean).join(" ");`,
          compiledCode
            .replace(
              /import\s*\{([^}]+)\}\s*from\s*["']react\/jsx-runtime["'];?/g,
              (_, spec: string) =>
                `const {${spec.replace(/\bas\b/g, ":")}} = __req("react/jsx-runtime");`,
            )
            .replace(
              /import\s*\{([^}]+)\}\s*from\s*["']react["'];?/g,
              (_, spec: string) =>
                `const {${spec.replace(/\bas\b/g, ":")}} = __req("react");`,
            )
            .replace(/import\s*\{[^}]*\}\s*from\s*["']cn["'];?/g, "")
            .replace(/export\s*\{([^}]+)\};?/g, (_, spec: string) => {
              const entries = spec
                .split(",")
                .map((part) => part.trim())
                .filter(Boolean)
                .map((part) => {
                  const [local, exported] = part.split(/\s+as\s+/)
                  return `${exported ?? local}: ${local}`
                })
                .join(", ")
              return `module.exports = { ${entries} };`
            }),
        ].join("\n")

        fs.writeFileSync(serverMod, cjsBody, "utf8")
        fs.writeFileSync(controlMod, `"use client";\n${cjsBody}`, "utf8")

        const runnerCode = `
process.env.NODE_ENV = "production";
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const { buffer } = require("node:stream/consumers");
const rootRequire = createRequire(${JSON.stringify(rootPackageJson)});
rootRequire("react-server-dom-webpack/node-register")();
const { renderToReadableStream } = rootRequire("react-server-dom-webpack/server");
const { createElement: h } = rootRequire("react");
const { Grid, GridCell } = require(${JSON.stringify(serverMod)});
const clientControl = require(${JSON.stringify(controlMod)});

async function measure(tree, manifest = {}) {
  const errors = [];
  const bytes = await buffer(
    renderToReadableStream(tree, manifest, {
      onError: (err) => errors.push(String(err)),
    }),
  );
  if (errors.length > 0) throw new Error(errors.join("; "));
  const text = bytes.toString("utf8");
  const refs = [...text.matchAll(/^[\\da-f]+:I(.+)$/gm)].length;
  return { refs, bytes: bytes.length };
}

(async () => {
  const serverTree = h(
    "main",
    null,
    h(
      Grid,
      { columns: 3, rows: 2, cornerMarks: "crosshair" },
      h(GridCell, { pattern: "hatched" }, "A"),
      h(GridCell, { colSpan: 2, pattern: "dotted" }, "B"),
      h(GridCell, { as: "a", href: "/docs" }, "Docs"),
      h(GridCell, { as: "button" }, "Action"),
    ),
  );
  const controlTree = h(
    clientControl.Grid,
    { columns: 2 },
    h(clientControl.GridCell, null, "Client"),
  );
  const manifest = {
    [pathToFileURL(require("node:fs").realpathSync(${JSON.stringify(controlMod)})).href]: {
      id: "grid-client-control",
      chunks: ["1", "grid-client-control.js"],
    },
  };
  const server = await measure(serverTree);
  const control = await measure(controlTree, manifest);
  process.stdout.write(JSON.stringify({ server, control }));
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
`
        fs.writeFileSync(runner, runnerCode, "utf8")

        const run = spawnSync(
          process.execPath,
          ["--conditions", "react-server", runner],
          { cwd: ROOT_DIR, encoding: "utf8" },
        )
        expect(run.status, run.stderr).toBe(0)
        const payload = JSON.parse(run.stdout) as {
          server: { refs: number; bytes: number }
          control: { refs: number; bytes: number }
        }
        expect(payload.server.refs).toBe(0)
        expect(payload.control.refs).toBeGreaterThanOrEqual(1)
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true })
      }
    },
  )

  it(
    "ships zero detector, Section, Container, Sheet, or Base UI bytes in production Rolldown bundles",
    { timeout: 20_000 },
    async () => {
      const bundle = await bundleFixture(`
import { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"

export function GridPage() {
  return (
    <Grid columns={3} rows={2} cornerMarks="crosshair">
      <GridCell pattern="hatched">One</GridCell>
      <GridCell colSpan={2} pattern="dotted">Two</GridCell>
      <GridCell as="a" href="/docs">Docs</GridCell>
      <GridCell as="button">Save</GridCell>
    </Grid>
  )
}
`)
      expect(
        findActiveModulesMatching(
          bundle,
          /registry\/shadcn\/ui\/layout\/grid\//,
        ).length,
      ).toBeGreaterThan(0)
      expect(
        findActiveModulesMatching(
          bundle,
          /registry\/shadcn\/ui\/layout\/corner-marks\.tsx$/,
        ).length,
      ).toBeGreaterThan(0)
      expect(
        findActiveModulesMatching(
          bundle,
          /(?:section|container|grid-intersections|sheet|drawer|dialog|popover|adaptive|by-input|responsive-engine|@base-ui|lucide-react)/i,
        ),
      ).toEqual([])
      expect(bundle.code).not.toMatch(
        /ResizeObserver|MutationObserver|IntersectionObserver|matchMedia|getBoundingClientRect/,
      )
    },
  )

  it("enforces exact patterns + corner-marks dependency closure and mirrors grid.manifest.json CSS once in src/index.css and apps/docs/src/app.css", () => {
    const manifest = JSON.parse(fs.readFileSync(GRID_MANIFEST_PATH, "utf8"))
    const itemsByName = getAssembledRegistryMap()
    const closure = resolveTransitiveRegistryGraph(
      "grid",
      itemsByName,
      ROOT_DIR,
    )
    expect(closure.found).toBe(true)
    expect(Array.from(closure.registryDependencies).sort()).toEqual([
      "corner-marks",
      "patterns",
    ])

    expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty("grid")
    expect(
      validateCapabilityIsolation(Array.from(itemsByName.values())),
    ).toEqual([])

    // Reject missing patterns or corner-marks or extra forbidden edges
    const missingPatterns = new Map(itemsByName)
    missingPatterns.set("grid", {
      ...manifest,
      registryDependencies: ["corner-marks"],
    })
    expect(
      Array.from(
        resolveTransitiveRegistryGraph("grid", missingPatterns, ROOT_DIR)
          .registryDependencies,
      ),
    ).not.toContain("patterns")

    for (const forbidden of [
      "section",
      "container",
      "grid-intersections",
      "sheet",
      "drawer",
      "dialog",
      "popover",
      "button",
    ]) {
      const errors = validateCapabilityIsolation([
        {
          name: "grid",
          type: "registry:ui",
          dependencies: ["cn"],
          registryDependencies: ["patterns", "corner-marks", forbidden],
          files: [],
        },
        ...Array.from(itemsByName.values()).filter(
          (item) => item.name !== "grid",
        ),
      ])
      expect(
        errors.some((err) => err.includes("grid") && err.includes(forbidden)),
        `Expected capability isolation failure for forbidden edge "${forbidden}"`,
      ).toBe(true)
    }

    // Root & docs CSS mirror parity + negative controls
    const manifestEntry = [{ relPath: GRID_MANIFEST_REL, item: manifest }]
    const rootCss = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )
    const docsCss = fs.readFileSync(
      path.join(ROOT_DIR, "apps/docs/src/app.css"),
      "utf8",
    )
    expect(
      validateManifestCssMirrorSync(manifestEntry, rootCss, {
        indexCssPath: "src/index.css",
      }),
    ).toEqual([])
    expect(
      validateManifestCssMirrorSync(manifestEntry, docsCss, {
        indexCssPath: "apps/docs/src/app.css",
      }),
    ).toEqual([])

    // Negative control: missing or duplicated rule is caught
    const missingCss = rootCss.replaceAll(
      'data-slot="grid-guide"',
      'data-slot="removed"',
    )
    expect(
      validateManifestCssMirrorSync(manifestEntry, missingCss, {
        indexCssPath: "src/index.css",
      }).length,
    ).toBeGreaterThan(0)
    const duplicateCss = `${rootCss}\n@layer components { :where([data-slot="grid-cell"]) { padding: 0px; } }`
    expect(
      validateManifestCssMirrorSync(manifestEntry, duplicateCss, {
        indexCssPath: "src/index.css",
      }).length,
    ).toBeGreaterThan(0)

    const uniqueSelectors = collectManifestCssSelectors(manifest.css)
    expect(uniqueSelectors.length).toBeGreaterThan(0)
    const rootCounts = countCssSelectorOccurrences(rootCss, [
      ':where([data-slot="grid"])',
      ':where([data-slot="grid-cell"])',
      ":where([data-grid-gutter])",
    ])
    for (const count of rootCounts.values()) {
      expect(count).toBe(1)
    }
  })
})
