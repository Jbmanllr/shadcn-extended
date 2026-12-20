import fs from "node:fs"
import path from "node:path"
import {
  createRef,
  Fragment,
  isValidElement,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { CORNER_MARKS_FINISHES } from "@/components/ui/shadcn-extended/corner-marks"
import {
  GRID_CELL_ELEMENTS,
  GRID_DECORATION_MARKER,
  GRID_ELEMENTS,
  Grid,
  GridCell,
  GridMark,
  type GridCellElement,
  type GridElement,
} from "@/components/ui/shadcn-extended/grid"
import * as gridGeometry from "@/components/ui/shadcn-extended/grid-geometry"

import {
  cornerMarkLimits,
  gridRenderLimits,
  pageEdgeLimits,
} from "../../../scripts/quality/limits"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { measureFlight } from "../../setup/layout/production"
import {
  bundleFixture,
  findActiveModulesMatching,
} from "../../setup/rolldown-bundle-helper"
import { inspectGridMarkup } from "./grid-markup"

const GRID_DIR = path.join(ROOT_DIR, "registry/shadcn/ui/layout/grid")
const GRID_MANIFEST_PATH = path.join(
  ROOT_DIR,
  "registry/shadcn/ui/layout/grid/grid.manifest.json",
)

function getElementChildren(node: unknown): ReactNode {
  return isValidElement<{ readonly children?: ReactNode }>(node)
    ? node.props.children
    : undefined
}

function getArrayChildren(node: unknown): readonly unknown[] {
  const children = getElementChildren(node)
  if (!Array.isArray(children)) {
    throw new Error("Expected element to have array children")
  }
  return children
}

function findGridContentFragment(grid: unknown): ReactElement | undefined {
  return getArrayChildren(grid).find(
    (child): child is ReactElement =>
      isValidElement(child) && child.type === Fragment,
  )
}

function findGridGutter(
  grid: unknown,
): ReactElement<{ readonly "data-grid-gutter"?: string }> | undefined {
  return getArrayChildren(grid).find(
    (child): child is ReactElement<{ readonly "data-grid-gutter"?: string }> =>
      isValidElement<{ readonly "data-grid-gutter"?: string }>(child) &&
      child.props["data-grid-gutter"] !== undefined,
  )
}

function findGridDecorationList(grid: unknown): readonly unknown[] | undefined {
  return getArrayChildren(grid).find((child): child is readonly unknown[] =>
    Array.isArray(child),
  )
}

function countGridMarkup(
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
    counts.cornerMarks +
    counts.cutElements +
    counts.markElements
  return {
    ...counts,
    edgeWrappers: Math.max(0, counts.totalElements - accounted),
  }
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

    const untypedAnchor = renderToStaticMarkup(
      <Grid columns={1}>
        <GridCell {...({ as: "a" } as object)}>No destination</GridCell>
      </Grid>,
    )
    expect(untypedAnchor).toContain(
      '<a data-slot="grid-cell">No destination</a>',
    )
    expect(untypedAnchor).not.toContain("href=")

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
    expect(html).not.toContain("render")
    expect(html).not.toContain("asChild")
    expect(html).toContain('data-testid="real-cell"')
    expect(html).toContain('data-category="metric"')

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

    const unchangedFrag = (
      <Fragment key="f1">
        <Fragment key="nested">
          {[<GridCell key="item">First</GridCell>]}
        </Fragment>
      </Fragment>
    )
    const nestedWrapper = (
      <div key="wrap">
        <GridCell colStart={5}>Wrapped</GridCell>
      </div>
    )
    const untouchedSibling = <GridCell key="keep">Keep</GridCell>
    const releasedCell = (
      <GridCell key="item" colStart={5} rowStart={2} colSpan={2}>
        Released
      </GridCell>
    )
    const changedFrag = (
      <Fragment key="f2">
        <Fragment key="nested">{[untouchedSibling, releasedCell]}</Fragment>
      </Fragment>
    )
    const treeGrid = Grid({
      columns: 2,
      children: [unchangedFrag, nestedWrapper, changedFrag],
    })
    const mapped = getArrayChildren(findGridContentFragment(treeGrid))
    expect(mapped[0]).toBe(unchangedFrag)
    expect(mapped[1]).toBe(nestedWrapper)
    expect(mapped[2]).not.toBe(changedFrag)
    expect(isValidElement(mapped[2]) ? mapped[2].key : null).toBe("f2")
    const mappedNested = getElementChildren(mapped[2])
    expect(isValidElement(mappedNested) ? mappedNested.key : null).toBe(
      "nested",
    )
    const mappedInner = getArrayChildren(mappedNested)
    expect(mappedInner[0]).toBe(untouchedSibling)
    expect(mappedInner[1]).not.toBe(releasedCell)
    expect(isValidElement(mappedInner[1]) ? mappedInner[1].key : null).toBe(
      "item",
    )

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
    void (<Grid as="a" href="/x" />)
    // @ts-expect-error Grid rejects button host
    void (<Grid as="button" />)
    // @ts-expect-error Grid rejects ul list host
    void (<Grid as="ul" />)
    // @ts-expect-error Grid rejects ol list host
    void (<Grid as="ol" />)
    // @ts-expect-error Grid rejects li list host
    void (<Grid as="li" />)
    // @ts-expect-error Grid rejects custom component host
    void (<Grid as={Custom} />)
    // @ts-expect-error Grid rejects render prop
    void (<Grid render={<div />} />)
    // @ts-expect-error Grid rejects asChild prop
    void (<Grid asChild />)
    // @ts-expect-error Grid rejects data-slot override
    void (<Grid data-slot="custom" />)
    // @ts-expect-error Grid rejects data-frame override
    void (<Grid data-frame="all" />)
    // @ts-expect-error Grid rejects data-guides override
    void (<Grid data-guides="both" />)
    // @ts-expect-error Grid rejects data-corner-marks override
    void (<Grid data-corner-marks="crop" />)

    // @ts-expect-error GridCell anchor requires href
    void (<GridCell as="a">No href</GridCell>)
    // @ts-expect-error GridCell rejects ul list host
    void (<GridCell as="ul" />)
    // @ts-expect-error GridCell rejects ol list host
    void (<GridCell as="ol" />)
    // @ts-expect-error GridCell rejects li list host
    void (<GridCell as="li" />)
    // @ts-expect-error GridCell rejects custom component host
    void (<GridCell as={Custom} />)
    // @ts-expect-error GridCell rejects render prop
    void (<GridCell render={<div />} />)
    // @ts-expect-error GridCell rejects asChild prop
    void (<GridCell asChild />)
    // @ts-expect-error GridCell rejects data-slot override
    void (<GridCell data-slot="custom" />)
    // @ts-expect-error GridCell rejects data-pattern override
    void (<GridCell data-pattern="hatched" />)
    // @ts-expect-error GridCell rejects data-solid override
    void (<GridCell data-solid="both" />)

    const _elGrid: GridElement = "section"
    const _elCell: GridCellElement = "a"
    expect(renderToString(okGrid)).toContain('href="/docs"')
    expect(renderToString(okFormGrid)).toContain('action="/save"')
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
      expect(pinnedCounts.totalGuides - fullCounts.totalGuides).toBe(
        gridRenderLimits.GR12,
      )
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

    const createFlightElement = (id: string, key: string): ReactElement =>
      ({
        $$typeof: Symbol.for("react.transitional.element"),
        type: {
          $$typeof: Symbol.for("react.client.reference"),
          $$id: id,
        },
        key,
        props: {},
      }) as unknown as ReactElement

    const flightDetector = createFlightElement(
      "file:///grid-intersections.tsx#GridIntersections",
      "flight-detector",
    )
    const flightGrid = Grid({
      columns: 20,
      children: [twoColCells, flightDetector],
    })
    const flightGutter = findGridGutter(flightGrid)
    const flightContent = getArrayChildren(findGridContentFragment(flightGrid))
    const flightDecorations = findGridDecorationList(flightGrid)
    expect(flightGutter?.props["data-grid-gutter"]).toBe("")
    expect(
      isValidElement<{ readonly style?: Record<string, unknown> }>(flightGrid)
        ? flightGrid.props.style
        : undefined,
    ).not.toHaveProperty("--_g-decorations")
    expect(flightDecorations?.length ?? -1).toBe(28)
    expect(flightContent[0]).toBe(twoColCells)
    expect(flightContent[1]).toBe(flightDetector)

    const otherFlightChild = createFlightElement(
      "file:///other-client.tsx#OtherClient",
      "other-client",
    )
    const opaqueFlightGrid = Grid({
      columns: 20,
      children: [twoColCells, otherFlightChild],
    })
    const opaqueGutter = findGridGutter(opaqueFlightGrid)
    const opaqueContent = getArrayChildren(
      findGridContentFragment(opaqueFlightGrid),
    )
    const opaqueDecorations = findGridDecorationList(opaqueFlightGrid)
    expect(opaqueGutter?.props["data-grid-gutter"]).toBe("flow")
    expect(
      isValidElement<{ readonly style?: Record<string, unknown> }>(
        opaqueFlightGrid,
      )
        ? opaqueFlightGrid.props.style
        : undefined,
    ).toHaveProperty("--_g-decorations")
    expect(opaqueDecorations?.length ?? -1).toBe(31)
    expect(opaqueContent[0]).not.toBe(twoColCells)
  })

  it("emits row probes only for flow-removal props and emits zero probes for styled cells across auto and 100x100 grids", () => {
    const nonHidingCases: readonly {
      readonly label: string
      readonly props: {
        readonly className?: string
        readonly style?: CSSProperties
      }
    }[] = [
      { label: "p-4", props: { className: "p-4" } },
      { label: "overflow-hidden", props: { className: "overflow-hidden" } },
      { label: "backface-hidden", props: { className: "backface-hidden" } },
      { label: "md:p-6", props: { className: "md:p-6" } },
      { label: "relative", props: { className: "relative" } },
      { label: "sticky", props: { className: "sticky" } },
      { label: "flex", props: { className: "flex" } },
      { label: "block", props: { className: "block" } },
      {
        label: "custom property with hidden value",
        props: { className: "[--foo:hidden]" },
      },
      { label: "not-sr-only", props: { className: "not-sr-only" } },
      {
        label: "visibility and opacity",
        props: { className: "invisible opacity-0" },
      },
      { label: "style display flex", props: { style: { display: "flex" } } },
      { label: "style display grid", props: { style: { display: "grid" } } },
      { label: "style color red", props: { style: { color: "red" } } },
      {
        label: "style position relative",
        props: { style: { position: "relative" } },
      },
      {
        label: "style position sticky",
        props: { style: { position: "sticky" } },
      },
    ]

    for (const { label, props } of nonHidingCases) {
      const html = renderToStaticMarkup(
        <Grid columns={2}>
          <GridCell {...props}>1</GridCell>
          <GridCell>2</GridCell>
          <GridCell>3</GridCell>
          <GridCell>4</GridCell>
        </Grid>,
      )
      expect(inspectGridMarkup(html).rowProbes, label).toBe(0)
      expect(html, label).not.toContain("--_g-row-2:")
    }

    // Native direct child with non-hiding styling also emits zero row probes.
    const nativeStyledHtml = renderToStaticMarkup(
      <Grid columns={2}>
        <div className="p-4 overflow-hidden">1</div>
        <div>2</div>
        <div>3</div>
        <div>4</div>
      </Grid>,
    )
    expect(inspectGridMarkup(nativeStyledHtml).rowProbes).toBe(0)

    // Large 100x100 styled grid stays at 0 row probes and 198 guides.
    const styled100x100Html = renderToStaticMarkup(
      <Grid columns={100}>
        {Array.from({ length: 10_000 }, (_, i) => (
          <GridCell key={i} className="p-4">
            {i}
          </GridCell>
        ))}
      </Grid>,
    )
    const styled100x100Counts = countGridMarkup(styled100x100Html, 1, 10_000)
    expect(styled100x100Counts.totalGuides).toBe(198)
    expect(styled100x100Counts.rowProbes).toBe(0)
    expect(styled100x100Counts.markProbes).toBe(0)
    expect(styled100x100Counts.edgeWrappers).toBe(0)

    const flowRemovalCases: readonly {
      readonly label: string
      readonly props: {
        readonly hidden?: boolean
        readonly className?: string
        readonly style?: CSSProperties
      }
    }[] = [
      { label: "hidden attr", props: { hidden: true } },
      { label: "hidden class", props: { className: "hidden" } },
      { label: "md:hidden", props: { className: "md:hidden" } },
      { label: "hidden md:block", props: { className: "hidden md:block" } },
      {
        label: "data-[state=closed]:hidden",
        props: { className: "data-[state=closed]:hidden" },
      },
      {
        label: "[&>*:first-child]:hidden",
        props: { className: "[&>*:first-child]:hidden" },
      },
      { label: "!hidden", props: { className: "!hidden" } },
      { label: "hidden!", props: { className: "hidden!" } },
      { label: "contents", props: { className: "contents" } },
      { label: "sr-only", props: { className: "sr-only" } },
      { label: "absolute", props: { className: "absolute" } },
      { label: "fixed", props: { className: "fixed" } },
      { label: "[display:none]", props: { className: "[display:none]" } },
      {
        label: "md:[display:none]",
        props: { className: "md:[display:none]" },
      },
      {
        label: "[position:absolute]",
        props: { className: "[position:absolute]" },
      },
      {
        label: "md:![position:fixed]",
        props: { className: "md:![position:fixed]" },
      },
      {
        label: "style display none",
        props: { style: { display: "none" } },
      },
      {
        label: "style display contents",
        props: { style: { display: "contents" } },
      },
      {
        label: "style display var",
        props: { style: { display: "var(--d)" } },
      },
      {
        label: "style position absolute",
        props: { style: { position: "absolute" } },
      },
      {
        label: "style position fixed",
        props: { style: { position: "fixed" } },
      },
      {
        label: "data-[state=closed]:[display:none]",
        props: { className: "data-[state=closed]:[display:none]" },
      },
      {
        label: "style position var",
        props: {
          style: { position: "var(--pos)" as CSSProperties["position"] },
        },
      },
    ]

    for (const { label, props } of flowRemovalCases) {
      const html = renderToStaticMarkup(
        <Grid columns={2}>
          <GridCell>1</GridCell>
          <GridCell>2</GridCell>
          <GridCell>3</GridCell>
          <GridCell {...props}>4</GridCell>
        </Grid>,
      )
      expect(inspectGridMarkup(html).rowProbes, label).toBe(1)
      expect(html, label).toContain("--_g-row-2:")
    }

    // Native direct child with flow-removal utility also triggers row probes.
    const nativeHiddenHtml = renderToStaticMarkup(
      <Grid columns={2}>
        <div>1</div>
        <div>2</div>
        <div>3</div>
        <div className="md:hidden">4</div>
      </Grid>,
    )
    expect(inspectGridMarkup(nativeHiddenHtml).rowProbes).toBe(1)
    expect(nativeHiddenHtml).toContain("--_g-row-2:")
  })

  it("enforces GR1 row evaluation ceiling, GR7 excluded-axis counts on 12x3 (13/11/2/0), GR11/GR13, PE1/PE2, and CM1-CM3 across three Grids with +1 negative controls", () => {
    const rowEvalSpy = vi.spyOn(gridGeometry, "estimateGridRowCeiling")
    try {
      const bothHtml = renderToStaticMarkup(<Grid columns={12} rows={3} />)
      expect(rowEvalSpy).toHaveBeenCalledTimes(gridRenderLimits.GR1)
      expect(countGridMarkup(bothHtml, 1, 0).totalGuides).toBe(13)

      rowEvalSpy.mockClear()
      const verticalHtml = renderToStaticMarkup(
        <Grid columns={12} rows={3} guides="vertical" />,
      )
      // GR7: excluded horizontal axis skips row evaluation completely
      expect(rowEvalSpy).toHaveBeenCalledTimes(gridRenderLimits.GR7)
      const verticalCounts = countGridMarkup(verticalHtml, 1, 0)
      expect(verticalCounts.verticalGuides).toBe(11)
      expect(verticalCounts.horizontalGuides).toBe(gridRenderLimits.GR7)

      rowEvalSpy.mockClear()
      const horizontalHtml = renderToStaticMarkup(
        <Grid columns={12} rows={3} guides="horizontal" />,
      )
      expect(rowEvalSpy).toHaveBeenCalledTimes(gridRenderLimits.GR1)
      const horizontalCounts = countGridMarkup(horizontalHtml, 1, 0)
      expect(horizontalCounts.verticalGuides).toBe(gridRenderLimits.GR7)
      expect(horizontalCounts.horizontalGuides).toBe(2)

      rowEvalSpy.mockClear()
      const offHtml = renderToStaticMarkup(
        <Grid columns={12} rows={3} guides={false} />,
      )
      expect(rowEvalSpy).toHaveBeenCalledTimes(gridRenderLimits.GR7)
      const offCounts = countGridMarkup(offHtml, 1, 0)
      expect(offCounts.totalGuides).toBe(gridRenderLimits.GR7)
      expect(offCounts.gutterRefs).toBe(gridRenderLimits.GR11)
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
    expect(conflictCounts.totalGuides).toBe(2 + gridRenderLimits.GR13)
    expect(conflictCounts.edgeWrappers).toBe(pageEdgeLimits.PE1)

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
    expect(withoutCounts.cornerMarks).toBe(cornerMarkLimits.CM2)
    expect(withoutCounts.edgeWrappers).toBe(1 + pageEdgeLimits.PE1) // outer container <div>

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
    expect(withCounts.cornerMarks).toBe(
      3 * cornerMarkLimits.CM1 + cornerMarkLimits.CM3,
    )
    expect(withCounts.edgeWrappers).toBe(1 + pageEdgeLimits.PE1)

    // All 5 CornerMarks finishes render 1 span within the raw HTML budget (CM1, CM10)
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
      expect(Buffer.byteLength(cornerMatch![0], "utf8")).toBeLessThanOrEqual(
        cornerMarkLimits.CM10,
      )
    }

    // Negative controls: +1 extra element trips each counter
    const extraGuideHtml = `${renderToStaticMarkup(<Grid columns={1} />).replace("</div>", '<span aria-hidden="true" data-slot="grid-guide" data-axis="vertical" data-line="2"></span></div>')}`
    expect(countGridMarkup(extraGuideHtml, 1, 0).totalGuides).toBe(
      gridRenderLimits.GR7 + 1,
    )
    const extraGutterHtml = `${renderToStaticMarkup(<Grid columns={1} />).replace("</div>", '<span aria-hidden="true" data-grid-gutter=""></span></div>')}`
    expect(countGridMarkup(extraGutterHtml, 1, 0).gutterRefs).toBe(
      gridRenderLimits.GR11 + 1,
    )
    const extraCornerHtml = `${renderToStaticMarkup(<Grid columns={2} cornerMarks="crosshair" />).replace("</div>", '<span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair"></span></div>')}`
    expect(countGridMarkup(extraCornerHtml, 1, 0).cornerMarks).toBe(
      cornerMarkLimits.CM1 + 1,
    )
    const extraWrapperHtml = `<div data-edge-wrapper="">${renderToStaticMarkup(<Grid columns={1} />)}</div>`
    expect(countGridMarkup(extraWrapperHtml, 1, 0).edgeWrappers).toBe(
      pageEdgeLimits.PE1 + 1,
    )
  })

  it(
    "emits zero React Flight client references against a positive client control",
    { timeout: 20_000 },
    async () => {
      const files = fs
        .readdirSync(GRID_DIR)
        .filter((f) => /\.(ts|tsx)$/.test(f))
      for (const file of files) {
        const src = fs.readFileSync(path.join(GRID_DIR, file), "utf8")
        expect(src, `${file} must remain RSC-pure`).not.toMatch(
          /^\s*["']use client["']/m,
        )
      }

      const [server, control] = await measureFlight(
        `import { createElement as h } from "react"
import { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"
export { Grid, GridCell }

export function createTrees(clientControl) {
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
  return { trees: [serverTree], control: controlTree, controlId: "grid-client-control" }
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

  it("never under-estimates CSS Grid sparse row counts or omits actual row ends on mixed pinned/spanning layouts", () => {
    // 3-column non-overlapping 4-cell grid:
    // C1(1,1 3x1) fills row 1; C2(1,2 1x1) occupies (2,1);
    // C3(auto 1x2) lands at (2,2..3,2); C4(auto 2x2) is blocked on row 3 by C3 and lands at (4,1..5,2) -> 5 rows.
    const threeColCells = [
      { colStart: 1, rowStart: 1, colSpan: 3, rowSpan: 1, isDirectCell: true },
      { colStart: 1, rowStart: 2, colSpan: 1, rowSpan: 1, isDirectCell: true },
      {
        colStart: "auto" as const,
        rowStart: "auto" as const,
        colSpan: 1,
        rowSpan: 2,
        isDirectCell: true,
      },
      {
        colStart: "auto" as const,
        rowStart: "auto" as const,
        colSpan: 2,
        rowSpan: 2,
        isDirectCell: true,
      },
    ] as const
    const threeColEst = gridGeometry.estimateGridRowCeiling(
      3,
      undefined,
      threeColCells,
    )
    expect(threeColEst.ceiling).toBeGreaterThanOrEqual(5)
    const threeColEnds = new Set<number>()
    gridGeometry.collectRowEnds(
      threeColEnds,
      threeColCells,
      threeColEst.ceiling,
      3,
      0,
    )
    expect(threeColEnds.has(5)).toBe(true)

    // 2-column variant with colStart=2 rowSpan=2 pushed below C3(2,2..3,2) -> (4,2..5,2) -> 5 rows.
    const twoColCells = [
      { colStart: 1, rowStart: 1, colSpan: 2, rowSpan: 1, isDirectCell: true },
      { colStart: 1, rowStart: 2, colSpan: 1, rowSpan: 1, isDirectCell: true },
      {
        colStart: "auto" as const,
        rowStart: "auto" as const,
        colSpan: 1,
        rowSpan: 2,
        isDirectCell: true,
      },
      {
        colStart: 2,
        rowStart: "auto" as const,
        colSpan: 1,
        rowSpan: 2,
        isDirectCell: true,
      },
    ] as const
    const twoColEst = gridGeometry.estimateGridRowCeiling(
      2,
      undefined,
      twoColCells,
    )
    expect(twoColEst.ceiling).toBeGreaterThanOrEqual(5)
    const twoColEnds = new Set<number>()
    gridGeometry.collectRowEnds(
      twoColEnds,
      twoColCells,
      twoColEst.ceiling,
      2,
      0,
    )
    expect(twoColEnds.has(5)).toBe(true)

    // Zero-pin mixed spanning sequence: C1(1x2) at (1..2,1), C2(2x1) at (1,2..3),
    // C3(1x2) at (2..3,2), C4(2x2) blocked on row 3 -> (4..5,1..2) -> 5 rows.
    const zeroPinCells = [
      {
        colStart: "auto" as const,
        rowStart: "auto" as const,
        colSpan: 1,
        rowSpan: 2,
        isDirectCell: true,
      },
      {
        colStart: "auto" as const,
        rowStart: "auto" as const,
        colSpan: 2,
        rowSpan: 1,
        isDirectCell: true,
      },
      {
        colStart: "auto" as const,
        rowStart: "auto" as const,
        colSpan: 1,
        rowSpan: 2,
        isDirectCell: true,
      },
      {
        colStart: "auto" as const,
        rowStart: "auto" as const,
        colSpan: 2,
        rowSpan: 2,
        isDirectCell: true,
      },
    ] as const
    const zeroPinEst = gridGeometry.estimateGridRowCeiling(
      3,
      undefined,
      zeroPinCells,
    )
    expect(zeroPinEst.ceiling).toBeGreaterThanOrEqual(5)
    const zeroPinEnds = new Set<number>()
    gridGeometry.collectRowEnds(
      zeroPinEnds,
      zeroPinCells,
      zeroPinEst.ceiling,
      3,
      0,
    )
    expect(zeroPinEnds.has(5)).toBe(true)

    // Row-only implicit column + pinned + even spans producing odd row end 13 (missed without sparse end).
    const rowOnlyOddEndCells = [
      {
        colStart: "auto" as const,
        rowStart: 2,
        colSpan: 2,
        rowSpan: 3,
        isDirectCell: true,
      },
      {
        colStart: "auto" as const,
        rowStart: "auto" as const,
        colSpan: 2,
        rowSpan: 2,
        isDirectCell: true,
      },
      { colStart: 2, rowStart: 1, colSpan: 1, rowSpan: 6, isDirectCell: true },
      {
        colStart: "auto" as const,
        rowStart: "auto" as const,
        colSpan: 1,
        rowSpan: 8,
        isDirectCell: true,
      },
    ] as const
    const oddEst = gridGeometry.estimateGridRowCeiling(2, 2, rowOnlyOddEndCells)
    expect(oddEst.ceiling).toBeGreaterThanOrEqual(13)
    const oddEnds = new Set<number>()
    gridGeometry.collectRowEnds(
      oddEnds,
      rowOnlyOddEndCells,
      oddEst.ceiling,
      2,
      2,
    )
    expect(oddEnds.has(13)).toBe(true)

    // Hidden cell revealed by a theme/responsive rule can exceed the subset-sum budget
    // with distinct prime spans: both hidden-skipped (23) and all-visible (24) row ends must be collected.
    const hiddenPrimeSpanCells = [1, 2, 3, 5, 7, 11, 13].map(
      (rowSpan, index) => ({
        colStart: "auto" as const,
        rowStart: "auto" as const,
        colSpan: 1,
        rowSpan,
        isDirectCell: true,
        ...(index === 0 ? { hidden: true } : {}),
      }),
    )
    const hiddenPrimeEst = gridGeometry.estimateGridRowCeiling(
      2,
      undefined,
      hiddenPrimeSpanCells,
    )
    expect(hiddenPrimeEst.ceiling).toBeGreaterThanOrEqual(24)
    const hiddenPrimeEnds = new Set<number>()
    gridGeometry.collectRowEnds(
      hiddenPrimeEnds,
      hiddenPrimeSpanCells,
      hiddenPrimeEst.ceiling,
      2,
      0,
    )
    expect(hiddenPrimeEnds.has(23)).toBe(true)
    expect(hiddenPrimeEnds.has(24)).toBe(true)

    // Uniform 1x2 cells across 10 columns keep exact 20-row ceiling without over-allocation.
    const uniformTallCells = Array.from({ length: 100 }, () => ({
      colStart: "auto" as const,
      rowStart: "auto" as const,
      colSpan: 1,
      rowSpan: 2,
      isDirectCell: true,
    }))
    expect(
      gridGeometry.estimateGridRowCeiling(10, undefined, uniformTallCells)
        .ceiling,
    ).toBe(20)

    // Public <Grid> SSR emits horizontal guide line 5 and probes row 5 for <GridMark y="end">.
    const html = renderToStaticMarkup(
      <Grid columns={3}>
        <GridCell colStart={1} rowStart={1} colSpan={3}>
          C1
        </GridCell>
        <GridCell colStart={1} rowStart={2}>
          C2
        </GridCell>
        <GridCell rowSpan={2}>C3</GridCell>
        <GridCell colSpan={2} rowSpan={2}>
          C4
        </GridCell>
        <GridMark x={1} y="end" />
      </Grid>,
    )
    expect(countGridMarkup(html, 1, 4).horizontalGuides).toBeGreaterThanOrEqual(
      4,
    )
    expect(html).toContain('data-axis="horizontal" data-line="5"')
    expect(html).toContain("--_g-row-5:")
  })
})
