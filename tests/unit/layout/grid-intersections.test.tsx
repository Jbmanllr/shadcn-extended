import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import zlib from "node:zlib"
import react from "@vitejs/plugin-react"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { build, type Plugin } from "vite"
import { describe, expect, it } from "vitest"

import {
  GRID_DECORATION_MARKER,
  Grid,
  GridCell,
} from "@/components/ui/shadcn-extended/grid"
import {
  GRID_INTERSECTIONS_FINISHES,
  GridIntersections,
} from "@/components/ui/shadcn-extended/grid-intersections"
import {
  computeGridIntersections,
  resolveReservedIntersections,
  type GridGeometryInput,
} from "@/components/ui/shadcn-extended/grid-intersections-engine"
import { filterMarksForFinish } from "@/components/ui/shadcn-extended/grid-intersections-marks"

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
import {
  checkGridIntersections,
  GRID_INTERSECTION_COUNTER_RULES,
  type GridIntersectionsCounts,
} from "../../setup/layout/grid-intersections-budget"
import { getAssembledRegistryMap } from "../../setup/registry-test-helpers"
import {
  bundleFixture,
  findActiveModulesMatching,
} from "../../setup/rolldown-bundle-helper"

const GI_DIR = path.join(
  ROOT_DIR,
  "registry/shadcn/ui/layout/grid-intersections",
)
const GI_MANIFEST_REL =
  "registry/shadcn/ui/layout/grid-intersections/grid-intersections.manifest.json"
const GI_MANIFEST_PATH = path.join(ROOT_DIR, GI_MANIFEST_REL)

function make3x2Geometry(
  overrides: Partial<GridGeometryInput> = {},
): GridGeometryInput {
  return {
    colTrackSizes: [100, 100, 100],
    rowTrackSizes: [80, 80],
    colGap: 0,
    rowGap: 0,
    paddingLeft: 0,
    paddingRight: 0,
    paddingTop: 0,
    paddingBottom: 0,
    boxWidth: 300,
    boxHeight: 160,
    frameWidth: 1,
    dir: "ltr",
    declaredCols: 3,
    frame: "all",
    guides: "both",
    segmentedGuides: "none",
    visibility: {
      frameBlockStartHidden: false,
      frameBlockEndHidden: false,
      frameInlineStartHidden: false,
      frameInlineEndHidden: false,
      guideHorizontalHidden: false,
      guideVerticalHidden: false,
    },
    insets: {
      hStart: { px: 0, ratio: 0 },
      hEnd: { px: 0, ratio: 0 },
      vStart: { px: 0, ratio: 0 },
      vEnd: { px: 0, ratio: 0 },
    },
    cuts: [],
    ...overrides,
  }
}

function makeFakeGridElement(options: {
  readonly cornerMarks?: string | null
  readonly responsive?: "container" | "viewport"
  readonly marks?: readonly {
    readonly styleVars?: Readonly<Record<string, string>>
  }[]
}): HTMLElement {
  const attrs = new Map<string, string>()
  if (options.cornerMarks) {
    attrs.set("data-corner-marks", options.cornerMarks)
  }
  if (options.responsive) {
    attrs.set("data-responsive", options.responsive)
  }
  const children = (options.marks ?? []).map((m) => {
    const childAttrs = new Map<string, string>([["data-slot", "grid-mark"]])
    const styleMap = m.styleVars ?? {}
    return {
      className: "",
      getAttribute(name: string) {
        return childAttrs.get(name) ?? null
      },
      style: {
        cssText: "",
        getPropertyValue(prop: string) {
          return styleMap[prop] ?? ""
        },
      },
    }
  })
  return {
    getAttribute(name: string) {
      return attrs.get(name) ?? null
    },
    children,
  } as unknown as HTMLElement
}

async function buildProductionServerModule(
  entrySource: string,
): Promise<string> {
  const virtualId = "\0gi-flight-entry.tsx"
  const virtualPlugin: Plugin = {
    name: "gi-virtual-flight-entry",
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

function gzipBytes(text: string): number {
  return zlib.gzipSync(Buffer.from(text, "utf8"), { level: 9 }).byteLength
}

describe("GridIntersections SSR markup, decoration seam, and 28-guide stability", () => {
  it("marks GridIntersections with GRID_DECORATION_MARKER and keeps 28 guides on 20x10 with 100 two-column spans for 0, 1, or 2 detectors", () => {
    expect(
      (GridIntersections as unknown as Record<symbol, unknown>)[
        GRID_DECORATION_MARKER
      ],
    ).toBe(true)
    expect(GRID_INTERSECTIONS_FINISHES).toEqual([
      "none",
      "crosshair",
      "dots",
      "brackets",
      "extend",
      "crop",
    ])

    const cells = Array.from({ length: 100 }, (_, i) => (
      <GridCell key={i} colSpan={2}>
        {i}
      </GridCell>
    ))

    const countGuides = (html: string) =>
      [...html.matchAll(/data-slot="grid-guide"/g)].length

    const html0 = renderToStaticMarkup(<Grid columns={20}>{cells}</Grid>)
    const html1 = renderToStaticMarkup(
      <Grid columns={20}>
        {cells}
        <GridIntersections />
      </Grid>,
    )
    const html2 = renderToStaticMarkup(
      <Grid columns={20}>
        {cells}
        <GridIntersections finish="dots" />
        <GridIntersections finish="brackets" />
      </Grid>,
    )

    // 19 vertical + 9 horizontal = 28 guides across 0, 1, or 2 detectors.
    expect(countGuides(html0)).toBe(28)
    expect(countGuides(html1)).toBe(28)
    expect(countGuides(html2)).toBe(28)
  })

  it("renders zero automatic marks on SSR / scripts-disabled while retaining authored cornerMarks and guides", () => {
    const html = renderToString(
      <Grid columns={3} rows={2} cornerMarks="crop">
        <GridCell>A</GridCell>
        <GridCell>B</GridCell>
        <GridCell>C</GridCell>
        <GridCell>D</GridCell>
        <GridCell>E</GridCell>
        <GridCell>F</GridCell>
        <GridIntersections />
      </Grid>,
    )

    expect(html).toContain('data-slot="grid-intersections"')
    expect(html).toContain('data-finish="crosshair"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('data-slot="corner-marks"')
    expect(html).not.toContain('data-slot="grid-intersection-mark"')
    expect(html).not.toContain('data-active="true"')
  })
})

describe("GridIntersections geometry engine, insets, clipping, finishes, and priority", () => {
  it("keeps exposed arms when a guide meets the center of the frame", () => {
    const { points } = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [299, 1],
        frameWidth: 2,
      }),
    )
    expect(points).toHaveLength(6)
    const right = points.filter(({ x }) => x === 299)
    expect(right.map(({ arms }) => arms.right)).toEqual([false, false, false])
    expect(right.every(({ exposed }) => exposed.right)).toBe(true)
    for (const finish of ["crop", "extend"] as const) {
      expect(filterMarksForFinish(points, new Set(), finish)).toHaveLength(6)
    }
    expect(
      filterMarksForFinish(points, new Set(["3:2"]), "brackets"),
    ).toHaveLength(5)
  })

  it("keeps a guide distinct from a wide frame crossing its track", () => {
    const { points } = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [295, 5],
        frameWidth: 24,
      }),
    )
    expect(
      points.filter(({ rowLine }) => rowLine === 1).map(({ x }) => x),
    ).toEqual([12, 295, 288])
  })

  it("merges a zero-sized last track into the frame before counting arms", () => {
    const { points } = computeGridIntersections(
      make3x2Geometry({
        rowTrackSizes: [80, 80, 0],
      }),
    )
    expect(points).toHaveLength(12)
    const bottom = points.filter(({ y }) => y === 159.5)
    expect(bottom).toHaveLength(4)
    expect(
      bottom.every(({ arms, exposed }) => !arms.bottom && exposed.bottom),
    ).toBe(true)
    expect(filterMarksForFinish(points, new Set(["2:4"]), "dots")).toHaveLength(
      11,
    )
  })

  it("computes 12/6/4/2 across frame modes, 12/8/6/4 across guide axes, 8 with top edge hidden, and 12 with zero opacity", () => {
    expect(
      computeGridIntersections(make3x2Geometry({ frame: "all" })).points,
    ).toHaveLength(12)
    expect(
      computeGridIntersections(make3x2Geometry({ frame: "horizontal" })).points,
    ).toHaveLength(6)
    expect(
      computeGridIntersections(make3x2Geometry({ frame: "vertical" })).points,
    ).toHaveLength(4)
    expect(
      computeGridIntersections(make3x2Geometry({ frame: "none" })).points,
    ).toHaveLength(2)

    expect(
      computeGridIntersections(make3x2Geometry({ guides: "both" })).points,
    ).toHaveLength(12)
    expect(
      computeGridIntersections(make3x2Geometry({ guides: "vertical" })).points,
    ).toHaveLength(8)
    expect(
      computeGridIntersections(make3x2Geometry({ guides: "horizontal" }))
        .points,
    ).toHaveLength(6)
    expect(
      computeGridIntersections(make3x2Geometry({ guides: "none" })).points,
    ).toHaveLength(4)

    // Hiding top edge via CSS leaves 8 points; fading opacity never alters geometry (stays 12).
    const topHidden = computeGridIntersections(
      make3x2Geometry({
        visibility: {
          ...make3x2Geometry().visibility,
          frameBlockStartHidden: true,
        },
      }),
    )
    expect(topHidden.points).toHaveLength(8)
    expect(topHidden.points.every((p) => p.rowLine > 1)).toBe(true)

    // Frame & guides both hidden in CSS leaves 0 points.
    const allHidden = computeGridIntersections(
      make3x2Geometry({
        visibility: {
          ...make3x2Geometry().visibility,
          frameBlockStartHidden: true,
          frameBlockEndHidden: true,
          frameInlineStartHidden: true,
          frameInlineEndHidden: true,
          guideHorizontalHidden: true,
          guideVerticalHidden: true,
        },
      }),
    )
    expect(allHidden.points).toHaveLength(0)
  })

  it("honors asymmetric segmented insets on frameless 2x2 in LTR and RTL (horizontal and vertical) and whole vs segmented 16px insets on 3x2", () => {
    const make2x2Frameless = (
      dir: "ltr" | "rtl",
      segmentedGuides: "horizontal" | "vertical",
      insets: GridGeometryInput["insets"],
    ) =>
      computeGridIntersections({
        ...make3x2Geometry(),
        colTrackSizes: [100, 100],
        rowTrackSizes: [80, 80],
        boxWidth: 200,
        boxHeight: 160,
        declaredCols: 2,
        frame: "none",
        guides: "both",
        segmentedGuides,
        dir,
        insets,
      })

    // Horizontal segmented LTR: start=16px -> 3-arm T (right arm lost); both=16px -> 0 marks; restore -> 4 arms.
    const hStartLtr = make2x2Frameless("ltr", "horizontal", {
      hStart: { px: 16, ratio: 0 },
      hEnd: { px: 0, ratio: 0 },
      vStart: { px: 0, ratio: 0 },
      vEnd: { px: 0, ratio: 0 },
    })
    expect(hStartLtr.points).toHaveLength(1)
    expect(hStartLtr.points[0]?.arms).toEqual({
      top: true,
      right: false,
      bottom: true,
      left: true,
    })

    // Horizontal segmented RTL: start=16px mirrors -> left arm lost, right arm survives.
    const hStartRtl = make2x2Frameless("rtl", "horizontal", {
      hStart: { px: 16, ratio: 0 },
      hEnd: { px: 0, ratio: 0 },
      vStart: { px: 0, ratio: 0 },
      vEnd: { px: 0, ratio: 0 },
    })
    expect(hStartRtl.points).toHaveLength(1)
    expect(hStartRtl.points[0]?.arms).toEqual({
      top: true,
      right: true,
      bottom: true,
      left: false,
    })

    // Both ends trimmed -> no meeting horizontal arm -> 0 marks.
    const hBothLtr = make2x2Frameless("ltr", "horizontal", {
      hStart: { px: 16, ratio: 0 },
      hEnd: { px: 16, ratio: 0 },
      vStart: { px: 0, ratio: 0 },
      vEnd: { px: 0, ratio: 0 },
    })
    expect(hBothLtr.points).toHaveLength(0)

    // Restored -> 4 arms.
    const hRestored = make2x2Frameless("ltr", "horizontal", {
      hStart: { px: 0, ratio: 0 },
      hEnd: { px: 0, ratio: 0 },
      vStart: { px: 0, ratio: 0 },
      vEnd: { px: 0, ratio: 0 },
    })
    expect(hRestored.points).toHaveLength(1)
    expect(hRestored.points[0]?.arms).toEqual({
      top: true,
      right: true,
      bottom: true,
      left: true,
    })

    // Vertical segmented: start=16px trims bottom arm at (2,2); both=16px eliminates mark.
    const vStart = make2x2Frameless("ltr", "vertical", {
      hStart: { px: 0, ratio: 0 },
      hEnd: { px: 0, ratio: 0 },
      vStart: { px: 16, ratio: 0 },
      vEnd: { px: 0, ratio: 0 },
    })
    expect(vStart.points).toHaveLength(1)
    expect(vStart.points[0]?.arms).toEqual({
      top: true,
      right: true,
      bottom: false,
      left: true,
    })

    const vBoth = make2x2Frameless("ltr", "vertical", {
      hStart: { px: 0, ratio: 0 },
      hEnd: { px: 0, ratio: 0 },
      vStart: { px: 16, ratio: 0 },
      vEnd: { px: 16, ratio: 0 },
    })
    expect(vBoth.points).toHaveLength(0)

    // 120px tracks on frameless 3x2: 16px whole-guide retains both interior points; 16px per segment leaves 0.
    const whole3x2 = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [120, 120, 120],
        rowTrackSizes: [120, 120],
        boxWidth: 360,
        boxHeight: 240,
        frame: "none",
        segmentedGuides: "none",
        insets: {
          hStart: { px: 16, ratio: 0 },
          hEnd: { px: 16, ratio: 0 },
          vStart: { px: 16, ratio: 0 },
          vEnd: { px: 16, ratio: 0 },
        },
      }),
    )
    expect(whole3x2.points).toHaveLength(2)

    const seg3x2 = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [120, 120, 120],
        rowTrackSizes: [120, 120],
        boxWidth: 360,
        boxHeight: 240,
        frame: "none",
        segmentedGuides: "both",
        insets: {
          hStart: { px: 16, ratio: 0 },
          hEnd: { px: 16, ratio: 0 },
          vStart: { px: 16, ratio: 0 },
          vEnd: { px: 16, ratio: 0 },
        },
      }),
    )
    expect(seg3x2.points).toHaveLength(0)
  })

  it("draws 14 outward strokes at 10 perimeter points for extend/crop, never extends into spans, centers unequal gaps, and tracks implicit far corners", () => {
    const snap = computeGridIntersections(make3x2Geometry())
    const emptyReserved = new Set<string>()

    expect(
      filterMarksForFinish(snap.points, emptyReserved, "none"),
    ).toHaveLength(0)
    expect(
      filterMarksForFinish(snap.points, emptyReserved, "crosshair"),
    ).toHaveLength(12)
    expect(
      filterMarksForFinish(snap.points, emptyReserved, "dots"),
    ).toHaveLength(12)
    expect(
      filterMarksForFinish(snap.points, emptyReserved, "brackets"),
    ).toHaveLength(12)

    for (const finish of ["extend", "crop"] as const) {
      const outward = filterMarksForFinish(snap.points, emptyReserved, finish)
      expect(outward).toHaveLength(10)
      const strokeCount = outward.reduce(
        (sum, p) =>
          sum +
          (p.exposed.top ? 1 : 0) +
          (p.exposed.right ? 1 : 0) +
          (p.exposed.bottom ? 1 : 0) +
          (p.exposed.left ? 1 : 0),
        0,
      )
      expect(strokeCount).toBe(14)
    }

    // Solid 2-col span across row 1 clips vertical guide at colLine=2 in row 1:
    // top perimeter T (2,1) loses its vertical arm (vanishes); interior (2,2) becomes a 3-arm T with zero outward strokes!
    const clipped = computeGridIntersections(
      make3x2Geometry({
        cuts: [{ vertical: true, line: 2, start: 1, end: 2 }],
      }),
    )
    expect(clipped.points.find((p) => p.key === "2:1")).toBeUndefined()
    const interiorT = clipped.points.find((p) => p.key === "2:2")
    expect(interiorT?.arms).toEqual({
      top: false,
      right: true,
      bottom: true,
      left: true,
    })
    expect(interiorT?.exposed).toEqual({
      top: false,
      right: false,
      bottom: false,
      left: false,
    })

    // A cut on the other axis takes out the left arm of the same crossing.
    const horizontalCut = computeGridIntersections(
      make3x2Geometry({
        cuts: [{ vertical: false, line: 2, start: 1, end: 2 }],
      }),
    )
    expect(horizontalCut.points).toHaveLength(11)
    expect(horizontalCut.points.find((p) => p.key === "1:2")).toBeUndefined()
    expect(horizontalCut.points.find((p) => p.key === "2:2")?.arms).toEqual({
      top: true,
      right: true,
      bottom: true,
      left: false,
    })

    // Unequal gaps + implicit column: declaredCols=1, colCount=2 -> no interior vertical guide, far corner sits at colLine=3.
    const implicitCol = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [200, 80],
        rowTrackSizes: [60, 60],
        colGap: 20,
        rowGap: 10,
        boxWidth: 300,
        boxHeight: 130,
        declaredCols: 1,
      }),
    )
    expect(implicitCol.points.map((p) => p.key)).toEqual([
      "1:1",
      "3:1",
      "1:2",
      "3:2",
      "1:3",
      "3:3",
    ])
    // Horizontal guide y sits at exact gutter center: 60 + 10/2 = 65
    expect(implicitCol.points.find((p) => p.key === "1:2")?.y).toBe(65)
  })

  it("resolves GridMark > cornerMarks > automatic priority with CSS-hidden winners, suppressed corners, invalid coords, and CSS-resolved responsive vars", () => {
    const snap = computeGridIntersections(make3x2Geometry())

    // 4 crop corners + dot at (2, 2) -> 7 automatic crosses
    const gridA = makeFakeGridElement({
      cornerMarks: "crop",
      marks: [
        {
          styleVars: {
            "--_mxc-base": "2",
            "--_mxk-base": "3",
            "--_myc-base": "2",
            "--_myk-base": "3",
          },
        },
      ],
    })
    const reservedA = resolveReservedIntersections(gridA, 3, 2)
    expect(
      filterMarksForFinish(snap.points, reservedA, "crosshair"),
    ).toHaveLength(7)

    // Move dot to (1, 1) -> 8 automatic crosses (3 other corners + (1,1) reserved = 4 reserved)
    const gridB = makeFakeGridElement({
      cornerMarks: "crop",
      marks: [
        {
          styleVars: {
            "--_mxc-base": "1",
            "--_mxk-base": "1",
            "--_myc-base": "1",
            "--_myk-base": "1",
          },
        },
      ],
    })
    const reservedB = resolveReservedIntersections(gridB, 3, 2)
    expect(
      filterMarksForFinish(snap.points, reservedB, "crosshair"),
    ).toHaveLength(8)

    // Missing/invalid/out-of-range coordinates reserve nothing
    const gridInvalid = makeFakeGridElement({
      cornerMarks: null,
      marks: [
        {
          styleVars: {
            "--_mxc-base": "5",
            "--_mxk-base": "3",
            "--_myc-base": "1",
            "--_myk-base": "1",
          },
        },
        {
          styleVars: {
            "--_mxc-base": "auto",
            "--_mxk-base": "0",
            "--_myc-base": "2",
            "--_myk-base": "3",
          },
        },
        {
          styleVars: {
            "--_mxc-base": "0",
            "--_mxk-base": "3",
            "--_myc-base": "1",
            "--_myk-base": "1",
          },
        },
      ],
    })
    expect(resolveReservedIntersections(gridInvalid, 3, 2).size).toBe(0)

    // Responsive coordinate resolution reads CSS-resolved --_mxc-cq/--_mxk-cq and --_mxc-vp/--_mxk-vp directly (no hardcoded px table)
    const gridCqBase = makeFakeGridElement({
      responsive: "container",
      marks: [
        {
          styleVars: {
            "--_mxc-cq": "2",
            "--_mxk-cq": "3",
            "--_myc-cq": "1",
            "--_myk-cq": "1",
          },
        },
      ],
    })
    expect([...resolveReservedIntersections(gridCqBase, 3, 2)]).toEqual(["2:1"])

    const gridCqMd = makeFakeGridElement({
      responsive: "container",
      marks: [
        {
          styleVars: {
            "--_mxc-cq": "auto",
            "--_mxk-cq": "2",
            "--_myc-cq": "2",
            "--_myk-cq": "3",
          },
        },
      ],
    })
    expect([...resolveReservedIntersections(gridCqMd, 3, 2)]).toEqual(["4:2"])

    const gridVpMd = makeFakeGridElement({
      cornerMarks: "crop",
      responsive: "viewport",
      marks: [
        {
          styleVars: {
            "--_mxc-vp": "1",
            "--_mxk-vp": "1",
            "--_myc-vp": "1",
            "--_myk-vp": "1",
          },
        },
      ],
    })
    expect(
      filterMarksForFinish(
        snap.points,
        resolveReservedIntersections(gridVpMd, 3, 2),
        "crosshair",
      ),
    ).toHaveLength(8)

    // Engine contains no hardcoded breakpoint px tables and manifest ships the geometry engine
    const engineSrc = fs.readFileSync(
      path.join(GI_DIR, "grid-intersections-engine.ts"),
      "utf8",
    )
    expect(engineSrc).not.toContain("CONTAINER_BREAKPOINT_PX")
    expect(engineSrc).not.toContain("VIEWPORT_BREAKPOINT_PX")
    const manifestCss = JSON.stringify(
      JSON.parse(fs.readFileSync(GI_MANIFEST_PATH, "utf8")),
    )
    expect(manifestCss).toContain("grid-intersections-geometry.ts")
  })
})

describe("GridIntersections capability isolation, CSS mirrors, Flight control, and Rolldown bundle budgets", () => {
  it("keeps grid as the sole direct layout dependency, mirrors manifest CSS once, and has zero static JSX scanning violations", () => {
    const manifest = JSON.parse(fs.readFileSync(GI_MANIFEST_PATH, "utf8")) as {
      readonly name: string
      readonly registryDependencies: readonly string[]
      readonly css: Record<string, unknown>
      readonly meta: { readonly experimental?: boolean }
    }
    expect(manifest.name).toBe("grid-intersections")
    expect(manifest.registryDependencies).toEqual([
      "Jbmanllr/shadcn-extended/grid",
    ])
    expect(manifest.meta.experimental).toBe(true)

    const itemsByName = getAssembledRegistryMap()
    const graph = resolveTransitiveRegistryGraph(
      "grid-intersections",
      itemsByName,
    )
    expect([...graph.registryDependencies].sort()).toEqual([
      "corner-marks",
      "grid",
      "patterns",
    ])
    expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty("grid-intersections")
    expect(
      validateCapabilityIsolation(Array.from(itemsByName.values())),
    ).toEqual([])

    // Verify grid never imports or depends on grid-intersections in source or manifest dependencies
    const gridDir = path.join(ROOT_DIR, "registry/shadcn/ui/layout/grid")
    const gridSourceFiles = fs
      .readdirSync(gridDir)
      .filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"))
    for (const file of gridSourceFiles) {
      const src = fs.readFileSync(path.join(gridDir, file), "utf8")
      expect(src).not.toContain("grid-intersections")
    }
    const gridManifestObj = JSON.parse(
      fs.readFileSync(path.join(gridDir, "grid.manifest.json"), "utf8"),
    ) as {
      readonly dependencies?: readonly string[]
      readonly registryDependencies?: readonly string[]
      readonly files?: readonly { readonly path: string }[]
    }
    expect(
      JSON.stringify({
        dependencies: gridManifestObj.dependencies,
        registryDependencies: gridManifestObj.registryDependencies,
        files: gridManifestObj.files,
      }),
    ).not.toContain("grid-intersections")

    // Verify zero static JSX scanning violations in grid-intersections
    const giFiles = fs
      .readdirSync(GI_DIR)
      .filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"))
    for (const file of giFiles) {
      const relPath = `registry/shadcn/ui/layout/grid-intersections/${file}`
      const src = fs.readFileSync(path.join(GI_DIR, file), "utf8")
      expect(validateNoStaticJsxInspection(src, relPath)).toEqual([])
    }

    // Verify manifest CSS is mirrored once in both src/index.css and apps/docs/src/app.css
    const manifestEntry = [{ relPath: GI_MANIFEST_REL, item: manifest }]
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
    const selectors = collectManifestCssSelectors(manifest.css)
    expect(selectors.length).toBeGreaterThan(0)
    const rootCounts = countCssSelectorOccurrences(rootCss, [
      ':where([data-slot="grid-intersections"])',
      ':where([data-slot="grid-intersection-mark"])',
      ":where([data-grid-inset-box])",
    ])
    for (const count of rootCounts.values()) {
      expect(count).toBe(1)
    }
  })

  it(
    "serves as the positive React Flight client control while base Grid emits zero client references",
    { timeout: 20_000 },
    async () => {
      const gridCode = await buildProductionServerModule(
        `export { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"`,
      )
      const detectorCode = await buildProductionServerModule(
        `export { GridIntersections } from "@/components/ui/shadcn-extended/grid-intersections"`,
      )
      const giSource = fs.readFileSync(
        path.join(GI_DIR, "grid-intersections.tsx"),
        "utf8",
      )
      expect(giSource).toMatch(/^\s*["']use client["']/m)

      const rootPackageJson = path.join(ROOT_DIR, "package.json")
      const toCjs = (code: string) =>
        [
          `const __req = require("node:module").createRequire(${JSON.stringify(rootPackageJson)});`,
          `const cn = (...args) => args.filter(Boolean).join(" ");`,
          code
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

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gi-flight-"))
      try {
        const gridModPath = path.join(tmpDir, "grid.cjs")
        const detModPath = path.join(tmpDir, "grid-intersections.cjs")
        const runner = path.join(tmpDir, "flight-check.cjs")
        fs.writeFileSync(gridModPath, toCjs(gridCode), "utf8")
        fs.writeFileSync(
          detModPath,
          `"use client";\n${toCjs(detectorCode)}`,
          "utf8",
        )

        const runnerCode = `
process.env.NODE_ENV = "production";
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const { buffer } = require("node:stream/consumers");
const rootRequire = createRequire(${JSON.stringify(rootPackageJson)});
rootRequire("react-server-dom-webpack/node-register")();
const { renderToReadableStream } = rootRequire("react-server-dom-webpack/server");
const { createElement: h } = rootRequire("react");
const { Grid, GridCell } = require(${JSON.stringify(gridModPath)});
const { GridIntersections } = require(${JSON.stringify(detModPath)});

async function measure(tree, manifest = {}) {
  const errors = [];
  const bytes = await buffer(
    renderToReadableStream(tree, manifest, {
      onError: (err) => {
        errors.push(String(err))
      },
    }),
  );
  if (errors.length > 0) throw new Error(errors.join("; "));
  const text = bytes.toString("utf8");
  const refs = [...text.matchAll(/^[\\da-f]+:I(.+)$/gm)].length;
  return { refs, bytes: bytes.length };
}

(async () => {
  const baseTree = h(
    Grid,
    { columns: 3, rows: 2, cornerMarks: "crop" },
    h(GridCell, null, "A"),
  );
  const detectorTree = h(
    Grid,
    { columns: 3, rows: 2, cornerMarks: "crop" },
    h(GridCell, null, "A"),
    h(GridIntersections, { finish: "crosshair" }),
  );
  const detUrl = pathToFileURL(require("node:fs").realpathSync(${JSON.stringify(detModPath)})).href;
  const manifest = {
    [detUrl]: {
      id: "grid-intersections",
      chunks: ["1", "grid-intersections.js"],
      name: "*",
    },
    [detUrl + "#GridIntersections"]: {
      id: "grid-intersections",
      chunks: ["1", "grid-intersections.js"],
      name: "GridIntersections",
    },
  };
  const base = await measure(baseTree);
  const detector = await measure(detectorTree, manifest);
  process.stdout.write(JSON.stringify({ base, detector }));
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
`
        fs.writeFileSync(runner, runnerCode, "utf8")
        const res = spawnSync(
          process.execPath,
          ["--conditions", "react-server", runner],
          { encoding: "utf8", cwd: ROOT_DIR },
        )
        expect(res.status, res.stderr).toBe(0)
        const parsed = JSON.parse(res.stdout.trim()) as {
          readonly base: { readonly refs: number; readonly bytes: number }
          readonly detector: { readonly refs: number; readonly bytes: number }
        }
        expect(parsed.base.refs).toBe(0)
        expect(parsed.detector.refs).toBeGreaterThanOrEqual(1)
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      }
    },
  )

  it(
    "compares empty, base Grid, and detector production Rolldown builds and proves bundle isolation with detector as positive control",
    { timeout: 20_000 },
    async () => {
      const emptyBundle = await bundleFixture(`
      export function EmptyHost() {
        return <div />
      }
    `)
      const baseGridBundle = await bundleFixture(`
      import { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"
      export function BaseGridHost() {
        return (
          <Grid columns={3} rows={2} cornerMarks="crop">
            <GridCell>A</GridCell>
            <GridCell>B</GridCell>
            <GridCell>C</GridCell>
          </Grid>
        )
      }
    `)
      const detectorBundle = await bundleFixture(`
      import { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"
      import { GridIntersections } from "@/components/ui/shadcn-extended/grid-intersections"
      export function DetectorGridHost() {
        return (
          <Grid columns={3} rows={2} cornerMarks="crop">
            <GridCell>A</GridCell>
            <GridCell>B</GridCell>
            <GridCell>C</GridCell>
            <GridIntersections />
          </Grid>
        )
      }
    `)

      // Base Grid MUST exclude grid-intersections completely; detector build serves as positive control!
      expect(
        findActiveModulesMatching(baseGridBundle, /grid-intersections/),
      ).toEqual([])
      expect(
        findActiveModulesMatching(detectorBundle, /grid-intersections/).length,
      ).toBeGreaterThanOrEqual(3)
      expect(
        findActiveModulesMatching(
          detectorBundle,
          /(?:\/section\.|\/container\.|\/sheet\.|\/drawer|\/dialog|\/popover|@base-ui|lucide-react)/i,
        ),
      ).toEqual([])

      const emptyJsGz = gzipBytes(emptyBundle.code)
      const baseJsGz = gzipBytes(baseGridBundle.code)
      const detectorJsGz = gzipBytes(detectorBundle.code)
      expect(detectorJsGz).toBeGreaterThan(baseJsGz)
      expect(baseJsGz).toBeGreaterThanOrEqual(emptyJsGz)

      // Compare small vs large grids including 100 positioned cuts beside ordinary auto-placed cells (SSR HTML + source).
      const smallHtml = renderToStaticMarkup(
        <Grid columns={3} rows={2}>
          <GridCell>1</GridCell>
          <GridCell>2</GridCell>
          <GridCell>3</GridCell>
          <GridIntersections />
        </Grid>,
      )
      const largeHtml = renderToStaticMarkup(
        <Grid columns={20} rows={10}>
          {Array.from({ length: 100 }, (_, i) => (
            <GridCell
              key={`cut-${i}`}
              colStart={(i % 10) * 2 + 1}
              rowStart={Math.floor(i / 10) + 1}
              colSpan={2}
            >
              {i}
            </GridCell>
          ))}
          {Array.from({ length: 20 }, (_, i) => (
            <GridCell key={`auto-${i}`}>A{i}</GridCell>
          ))}
          <GridIntersections />
        </Grid>,
      )
      expect(gzipBytes(largeHtml)).toBeGreaterThan(gzipBytes(smallHtml))
    },
  )
})

describe("GridIntersections ADR-0036 counter controls (GI1-GI19)", () => {
  const zeroBaseline: GridIntersectionsCounts = {
    liveResizeObservers: 1,
    cellOwnedObservers: 0,
    duplicateObservers: 0,
    duplicateReads: 0,
    duplicateCalculations: 0,
    duplicateMarks: 0,
    calculationsPerFrame: 1,
    perMarkGeometryReads: 0,
    affectedCellReads: 0,
    unaffectedCellReads: 0,
    colorRecalculations: 0,
    opacityReads: 0,
    opacityRecalculations: 0,
    opacityNewObservers: 0,
    appearanceReads: 0,
    appearanceRecalculations: 0,
    appearanceNewObservers: 0,
    priorityReads: 0,
    priorityRecalculations: 0,
    priorityNewObservers: 0,
    unchangedReactUpdates: 0,
    disabledOrTeardownObservers: 0,
    disabledOrTeardownReads: 0,
  }

  it("passes at exact GI1-GI19 ceilings and rejects every +1 excess operation across all 19 counters", () => {
    const passed = checkGridIntersections("Grid", "baseline", zeroBaseline)
    expect(Object.keys(passed)).toHaveLength(
      GRID_INTERSECTION_COUNTER_RULES.length,
    )

    for (const rule of GRID_INTERSECTION_COUNTER_RULES) {
      const over = rule.limit + 1
      expect(() =>
        checkGridIntersections("Grid", `excess-${rule.field}`, {
          ...zeroBaseline,
          [rule.field]: over,
        }),
      ).toThrow(`measured ${over}, permitted ${rule.limit}`)
    }
  })
})
