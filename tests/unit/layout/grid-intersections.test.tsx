import fs from "node:fs"
import path from "node:path"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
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
  encodeArms,
  filterMarksForFinish,
  resolveReservedIntersections,
  type GridGeometryInput,
} from "@/components/ui/shadcn-extended/grid-intersections-geometry"

import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import {
  cornerMarkLimits,
  gridIntersectionLimits,
} from "../../../scripts/quality/limits"
import { measureFlight, gzip9Bytes } from "../../setup/layout/production"
import {
  checkGridIntersections,
  GRID_INTERSECTION_COUNTER_RULES,
  type GridIntersectionsCounts,
} from "../../setup/layout/grid-intersections-budget"
import {
  bundleFixture,
  findActiveModulesMatching,
} from "../../setup/rolldown-bundle-helper"

const GI_DIR = path.join(
  ROOT_DIR,
  "registry/shadcn/ui/layout/grid-intersections",
)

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
    expect(Object.isFrozen(GRID_INTERSECTIONS_FINISHES)).toBe(true)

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
  it("shares segmented insets across parallel guides but clips coincident lines independently", () => {
    let reads = 0
    const inset = {
      px: 0,
      get ratio() {
        reads++
        return 0.1
      },
    }
    const zero = { px: 0, ratio: 0 }
    const { points } = computeGridIntersections(
      make3x2Geometry({
        dir: "rtl",
        frame: "none",
        segmentedGuides: "both",
        insets: { hStart: inset, hEnd: zero, vStart: zero, vEnd: inset },
        colTrackSizes: [100, 0, 100, 100],
        rowTrackSizes: [80, 80, 80, 80],
        boxHeight: 320,
        cuts: [
          { vertical: false, line: 2, start: 1, end: 2 },
          { vertical: true, line: 2, start: 3, end: null },
          { vertical: true, line: 3, start: 4, end: null },
        ],
      }),
    )
    // At row line 3 only the second of the coincident guides reaches down.
    // Column 4 is implicit, so there is no vertical guide at its start.
    expect(points.map(({ key }) => key)).toEqual(["2:3"])
    expect(points[0]?.aliases).toEqual(["3:3"])
    expect(points[0]?.arms).toEqual({
      top: false,
      right: true,
      bottom: true,
      left: false,
    })
    // One nonzero inset per orientation, three nonempty columns and four rows.
    expect(reads).toBeLessThanOrEqual(7)
  })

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

  it("keeps a guide distinct from a wide frame crossing its track while merging guides past the frame centerline", () => {
    // 24px wide right frame covers [276, 300] (centerline 288): a guide at 280
    // crosses the frame stroke before its centerline and stays distinct and monotonic.
    const distinct = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [280, 20],
        frameWidth: 24,
      }),
    )
    expect(
      distinct.points.filter(({ rowLine }) => rowLine === 1).map(({ x }) => x),
    ).toEqual([12, 280, 288])
    const distinctInterior = distinct.points.find(({ key }) => key === "2:2")
    expect(distinctInterior?.x).toBe(280)
    expect(encodeArms(distinctInterior!.arms)).toBe("trbl")
    const distinctRightT = distinct.points.find(({ key }) => key === "3:2")
    expect(distinctRightT).toBeDefined()
    expect(distinctRightT?.x).toBe(288)
    expect(distinctRightT?.arms.left).toBe(true)

    // When the outer track is narrower than halfFrame (5px < 12px), the guide at 295
    // lies past the frame centerline (288) and merges monotonically onto 288 without inversion.
    const merged = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [295, 5],
        frameWidth: 24,
      }),
    )
    expect(
      merged.points.filter(({ rowLine }) => rowLine === 1).map(({ x }) => x),
    ).toEqual([12, 288])
    const mergedRightT = merged.points.find(
      ({ key, aliases }) => key === "3:2" || aliases?.includes("3:2"),
    )
    expect(mergedRightT).toBeDefined()
    expect(mergedRightT?.x).toBe(288)
    expect(mergedRightT?.arms.left).toBe(true)
    expect(mergedRightT?.exposed.right).toBe(true)
  })

  it("keeps coordinates in-box and preserves frame T-junctions on overflowing and sub-half-frame tracks (M-14)", () => {
    // 1. Overflowing fixed tracks: line 2 at 150 > boxWidth 100 is out of box; right-edge T-junction 3:2 survives.
    const overflow = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [150, 150],
        rowTrackSizes: [100, 100],
        boxWidth: 100,
        boxHeight: 200,
        frameWidth: 2,
        declaredCols: 2,
      }),
    )
    expect(
      overflow.points.every(
        (p) => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 200,
      ),
    ).toBe(true)
    expect(overflow.points.find((p) => p.key === "2:1")).toBeUndefined()
    const rightT = overflow.points.find((p) => p.key === "3:2")
    expect(rightT).toBeDefined()
    expect(rightT?.x).toBe(99)
    expect(rightT?.y).toBe(100)
    expect(encodeArms(rightT!.arms)).toBe("tbl")
    expect(rightT?.exposed.right).toBe(true)

    // 2. Partial overflow (first track inside box, second overflows): all 9 points stay inside [0, 100].
    const partialOverflow = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [60, 150],
        rowTrackSizes: [100, 100],
        boxWidth: 100,
        boxHeight: 200,
        frameWidth: 2,
        declaredCols: 2,
      }),
    )
    expect(partialOverflow.points).toHaveLength(9)
    expect(partialOverflow.points.every((p) => p.x >= 0 && p.x <= 100)).toBe(
      true,
    )
    expect(
      encodeArms(partialOverflow.points.find((p) => p.key === "2:2")!.arms),
    ).toBe("trbl")

    // 3. Sub-EPS outer track (0.2px <= 0.25): merges monotonically into start frame and retains left-edge T-junction 1:2.
    const tiny = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [0.2, 100],
        rowTrackSizes: [100, 100],
        boxWidth: 100.2,
        boxHeight: 200,
        frameWidth: 2,
        declaredCols: 2,
      }),
    )
    expect(tiny.points.filter((p) => p.rowLine === 1).map((p) => p.x)).toEqual([
      1, 99.2,
    ])
    const tinyLeftT = tiny.points.find((p) => p.key === "1:2")
    expect(tinyLeftT).toBeDefined()
    expect(tinyLeftT?.x).toBe(1)
    expect(tinyLeftT?.arms.right).toBe(true)

    // 4. Sub-half-frame leading outer track (0.5px in (EPS, halfFrame=1)): merges monotonically into start frame and retains 1:2 (aliased to 2:2).
    const subHalf = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [0.5, 100],
        rowTrackSizes: [100, 100],
        boxWidth: 100.5,
        boxHeight: 200,
        frameWidth: 2,
        declaredCols: 2,
      }),
    )
    expect(
      subHalf.points.filter((p) => p.rowLine === 1).map((p) => p.x),
    ).toEqual([1, 99.5])
    const subHalfLeftT = subHalf.points.find((p) => p.key === "1:2")
    expect(subHalfLeftT).toBeDefined()
    expect(subHalfLeftT?.x).toBe(1)
    expect(subHalfLeftT?.arms.right).toBe(true)
    expect(subHalfLeftT?.aliases).toContain("2:2")

    // 5. Sub-half-frame trailing outer track ([100, 0.5], halfFrame=1): merges monotonically into end frame without inversion.
    const subHalfEnd = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [100, 0.5],
        rowTrackSizes: [100, 100],
        boxWidth: 100.5,
        boxHeight: 200,
        frameWidth: 2,
        declaredCols: 2,
      }),
    )
    expect(
      subHalfEnd.points.filter((p) => p.rowLine === 1).map((p) => p.x),
    ).toEqual([1, 99.5])
    const subHalfRightT = subHalfEnd.points.find(
      (p) => p.key === "3:2" || p.aliases?.includes("3:2"),
    )
    expect(subHalfRightT).toBeDefined()
    expect(subHalfRightT?.x).toBe(99.5)
    expect(encodeArms(subHalfRightT!.arms)).toBe("tbl")
    expect(subHalfRightT?.exposed.right).toBe(true)

    // 6. Overflowing outer track with guide in (frameEnd, boxWidth] ([99.5, 100] in 100px box, halfFrame=1): merges monotonically onto frameEnd=99.
    const nearEdgeOverflow = computeGridIntersections(
      make3x2Geometry({
        colTrackSizes: [99.5, 100],
        rowTrackSizes: [100, 100],
        boxWidth: 100,
        boxHeight: 200,
        frameWidth: 2,
        declaredCols: 2,
      }),
    )
    expect(
      nearEdgeOverflow.points.filter((p) => p.rowLine === 1).map((p) => p.x),
    ).toEqual([1, 99])
    const nearEdgeRightT = nearEdgeOverflow.points.find(
      (p) => p.key === "3:2" || p.aliases?.includes("3:2"),
    )
    expect(nearEdgeRightT).toBeDefined()
    expect(nearEdgeRightT?.x).toBe(99)
    expect(encodeArms(nearEdgeRightT!.arms)).toBe("tbl")
    expect(nearEdgeRightT?.exposed.right).toBe(true)
  })

  it("guards lower bounds on cut.line and cut.start so invalid cuts never corrupt adjacent lines (L-5)", () => {
    const guarded = computeGridIntersections(
      make3x2Geometry({
        cuts: [
          { vertical: true, line: 3, start: -1, end: 2 },
          { vertical: true, line: 1, start: 1, end: 2 },
          { vertical: false, line: 0, start: -5, end: 3 },
        ],
      }),
    )
    expect(encodeArms(guarded.points.find((p) => p.key === "2:2")!.arms)).toBe(
      "trbl",
    )
    // Valid portion [1, 2) of line 3 vertical cut still clips row 1 on line 3
    expect(guarded.points.find((p) => p.key === "3:1")).toBeUndefined()
    expect(encodeArms(guarded.points.find((p) => p.key === "3:2")!.arms)).toBe(
      "rbl",
    )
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

  it("resolves GridMark > cornerMarks > automatic priority with pure mark records, invalid coords, detached edges, and purified module seams", () => {
    const snap = computeGridIntersections(make3x2Geometry())

    // 4 crop corners + dot at (2, 2) -> 7 automatic crosses
    const reservedA = resolveReservedIntersections({
      colCount: 3,
      rowCount: 2,
      hasCornerMarks: true,
      marks: [{ x: 2, y: 2 }],
    })
    expect(
      filterMarksForFinish(snap.points, reservedA, "crosshair"),
    ).toHaveLength(7)

    // Move dot to (1, 1) -> 8 automatic crosses (3 other corners + (1,1) reserved = 4 reserved)
    const reservedB = resolveReservedIntersections({
      colCount: 3,
      rowCount: 2,
      hasCornerMarks: true,
      marks: [{ x: "start", y: "start" }],
    })
    expect(
      filterMarksForFinish(snap.points, reservedB, "crosshair"),
    ).toHaveLength(8)

    const reservedInvalid = resolveReservedIntersections({
      colCount: 3,
      rowCount: 2,
      hasCornerMarks: false,
      marks: [
        { x: 5, y: "start" },
        { x: null, y: 2 },
        { x: 0, y: "start" },
      ],
    })
    expect(reservedInvalid.size).toBe(0)

    // Pure coordinate resolution handles numeric, "start", and "end" without DOM elements.
    expect([
      ...resolveReservedIntersections({
        colCount: 3,
        rowCount: 2,
        marks: [{ x: 2, y: "start" }],
      }),
    ]).toEqual(["2:1"])

    expect([
      ...resolveReservedIntersections({
        colCount: 3,
        rowCount: 2,
        marks: [{ x: "end", y: 2 }],
      }),
    ]).toEqual(["4:2"])

    // Empty row box (rowCount=0): y="end" resolves to bottom frame line 2 while numeric y=2 is out of range.
    expect([
      ...resolveReservedIntersections({
        colCount: 3,
        rowCount: 0,
        marks: [
          { x: "start", y: "end" },
          { x: 2, y: 2 },
        ],
      }),
    ]).toEqual(["1:2"])

    // Detached frame edges prevent a mark on a padded outer track from claiming the box frame corner.
    const paddedSnap = computeGridIntersections(
      make3x2Geometry({
        paddingLeft: 16,
        boxWidth: 316,
      }),
    )
    expect([
      ...resolveReservedIntersections({
        colCount: paddedSnap.colCount,
        rowCount: paddedSnap.rowCount,
        detachedEdges: paddedSnap.detachedEdges,
        marks: [
          { x: "start", y: 2 },
          { x: 2, y: 2 },
        ],
      }),
    ]).toEqual(["2:2"])

    expect(
      filterMarksForFinish(
        snap.points,
        resolveReservedIntersections({
          colCount: 3,
          rowCount: 2,
          hasCornerMarks: true,
          marks: [{ x: "start", y: "start" }],
        }),
        "crosshair",
      ),
    ).toHaveLength(8)
  })
})

describe("GridIntersections Flight control and Rolldown bundle budgets", () => {
  it(
    "serves as the positive React Flight client control while base Grid emits zero client references",
    { timeout: 20_000 },
    async () => {
      const giSource = fs.readFileSync(
        path.join(GI_DIR, "grid-intersections.tsx"),
        "utf8",
      )
      expect(giSource).toMatch(/^\s*["']use client["']/m)

      const [base, detector] = await measureFlight(
        `import { createElement as h } from "react"
import { Grid, GridCell } from "@/components/ui/shadcn-extended/grid"
export { Grid, GridCell }

export function createTrees(clientControl, controlUrl) {
  const baseTree = h(
    Grid,
    { columns: 3, rows: 2, cornerMarks: "crop" },
    h(GridCell, null, "A"),
  );
  const detectorTree = h(
    Grid,
    { columns: 3, rows: 2, cornerMarks: "crop" },
    h(GridCell, null, "A"),
    h(clientControl.GridIntersections, { finish: "crosshair" }),
  );
  const manifest = {
    [controlUrl]: {
      id: "grid-intersections",
      chunks: ["1", "grid-intersections.js"],
      name: "*",
    },
    [controlUrl + "#GridIntersections"]: {
      id: "grid-intersections",
      chunks: ["1", "grid-intersections.js"],
      name: "GridIntersections",
    },
  };
  return { trees: [baseTree], control: detectorTree, manifest }
}`,
        `export { GridIntersections } from "@/components/ui/shadcn-extended/grid-intersections"`,
      )
      expect(base.bytes).toBeGreaterThan(0)
      expect(base.refs).toBe(cornerMarkLimits.CM5)
      expect(base.refs === 0 ? 0 : base.bytes).toBeLessThanOrEqual(
        cornerMarkLimits.CM6,
      )
      expect(detector.bytes).toBeGreaterThan(0)
      expect(detector.refs).toBeGreaterThanOrEqual(cornerMarkLimits.CM5 + 1)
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

      const emptyJsGz = gzip9Bytes(emptyBundle.code)
      const baseJsGz = gzip9Bytes(baseGridBundle.code)
      const detectorJsGz = gzip9Bytes(detectorBundle.code)
      expect(detectorJsGz).toBeGreaterThan(baseJsGz)
      expect(baseJsGz).toBeGreaterThanOrEqual(emptyJsGz)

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
      expect(gzip9Bytes(largeHtml)).toBeGreaterThan(gzip9Bytes(smallHtml))
    },
  )
})

describe("GridIntersections ADR-0036 counter controls (GI1-GI19)", () => {
  const zeroBaseline: GridIntersectionsCounts = {
    liveResizeObservers: gridIntersectionLimits.GI1,
    cellOwnedObservers: gridIntersectionLimits.GI2,
    duplicateObservers: gridIntersectionLimits.GI3,
    duplicateReads: gridIntersectionLimits.GI3,
    duplicateCalculations: gridIntersectionLimits.GI3,
    duplicateMarks: gridIntersectionLimits.GI3,
    calculationsPerFrame: gridIntersectionLimits.GI4,
    perMarkGeometryReads: gridIntersectionLimits.GI5,
    affectedCellReads: gridIntersectionLimits.GI6,
    unaffectedCellReads: gridIntersectionLimits.GI7,
    colorRecalculations: gridIntersectionLimits.GI8,
    opacityReads: gridIntersectionLimits.GI9,
    opacityRecalculations: gridIntersectionLimits.GI10,
    opacityNewObservers: gridIntersectionLimits.GI11,
    appearanceReads: gridIntersectionLimits.GI12,
    appearanceRecalculations: gridIntersectionLimits.GI13,
    appearanceNewObservers: gridIntersectionLimits.GI14,
    priorityReads: gridIntersectionLimits.GI15,
    priorityRecalculations: gridIntersectionLimits.GI16,
    priorityNewObservers: gridIntersectionLimits.GI17,
    unchangedReactUpdates: gridIntersectionLimits.GI18,
    disabledOrTeardownObservers: gridIntersectionLimits.GI19,
    disabledOrTeardownReads: gridIntersectionLimits.GI19,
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
