import {
  cloneElement,
  createElement,
  type CSSProperties,
  type ReactElement,
} from "react"
import { cn } from "cn"

import {
  resolveScalarColumns,
  resolveScalarRows,
  resolveScalarStart,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
import {
  EMPTY_GRID_CLIPPING_PLAN,
  EMPTY_INTERVAL_MAP,
  partitionAxisGuideIntervals,
  planGridClipping,
  type GridCellCutAssignment,
} from "@/components/ui/shadcn-extended/grid-clipping"
import {
  collectGridDeclarations,
  estimateGridRowCeiling,
  mapDirectTree,
} from "@/components/ui/shadcn-extended/grid-geometry"
import { GridGuidesLayer } from "@/components/ui/shadcn-extended/grid-guides"
import { GridCell } from "@/components/ui/shadcn-extended/grid-parts"
import {
  GRID_CELL_ELEMENTS,
  GRID_DECORATION_MARKER,
  GRID_ELEMENTS,
  resolveGridCornerMarks,
  resolveGridElement,
  resolveGridFrame,
  resolveGridGuides,
  resolveGridSegmentedGuides,
  type GridAxis,
  type GridCellElement,
  type GridCellPattern,
  type GridCellProps,
  type GridCornerMarks,
  type GridElement,
  type GridFrame,
  type GridGuides,
  type GridMarkFinish,
  type GridProps,
  type GridSolid,
  type GridStartValue,
} from "@/components/ui/shadcn-extended/grid-types"

export {
  GRID_CELL_ELEMENTS,
  GRID_DECORATION_MARKER,
  GRID_ELEMENTS,
  GridCell,
  type GridAxis,
  type GridCellElement,
  type GridCellPattern,
  type GridCellProps,
  type GridCornerMarks,
  type GridElement,
  type GridFrame,
  type GridGuides,
  type GridMarkFinish,
  type GridProps,
  type GridSolid,
  type GridStartValue,
}

type GridCssVars = CSSProperties & {
  "--_grid-cols"?: string
  "--_grid-rows"?: string
}

function transformDirectCell(
  element: ReactElement,
  columns: number,
  cellIndex: number,
  cutAssignments: ReadonlyMap<number, GridCellCutAssignment>,
): ReactElement {
  const props = element.props as {
    readonly colStart?: unknown
    readonly rowStart?: unknown
  }
  const colStart = resolveScalarStart(props.colStart, "colStart", true)
  if (typeof colStart === "number" && colStart > columns) {
    // Emit any dev warning for an invalid rowStart before releasing both starts.
    resolveScalarStart(props.rowStart, "rowStart", false)
    return cloneElement(element, {
      colStart: "auto",
      rowStart: "auto",
    } as Partial<GridCellProps>)
  }
  const assignment = cutAssignments.get(cellIndex)
  if (assignment !== undefined) {
    return cloneElement(element, {
      __gridCut: assignment,
    } as Record<string, unknown>)
  }
  return element
}

/**
 * Native CSS Grid layout primitive with an independent CSS perimeter frame,
 * continuous or segmented interior guides, transparent guide clipping, and
 * optional shared corner marks.
 *
 * Works in React Server Components and renders identical placement, frame,
 * guides, insets, clipping, patterns, and corner marks with page scripts disabled.
 */
export function Grid<T extends GridElement = "div">({
  as,
  columns,
  rows,
  frame,
  guides,
  segmentedGuides,
  cornerMarks,
  className,
  style,
  children,
  render: _ignoredRender,
  asChild: _ignoredAsChild,
  "data-slot": _ignoredSlot,
  "data-frame": _ignoredFrame,
  "data-guides": _ignoredGuides,
  "data-segmented-guides": _ignoredSegmentedGuides,
  "data-responsive": _ignoredResponsive,
  "data-corner-marks": _ignoredCornerMarks,
  "data-declared-columns": _ignoredDeclaredColumns,
  ...props
}: GridProps<T>) {
  const tag = resolveGridElement(as)
  const resolvedColumns = resolveScalarColumns(columns)
  const resolvedRows = resolveScalarRows(rows)
  const resolvedFrame = resolveGridFrame(frame)
  const resolvedGuides = resolveGridGuides(guides)
  const resolvedSegmentedGuides = resolveGridSegmentedGuides(
    segmentedGuides,
    resolvedGuides,
  )
  const resolvedCornerMarks = resolveGridCornerMarks(cornerMarks)

  const showVertical =
    resolvedGuides === "both" || resolvedGuides === "vertical"
  const showHorizontal =
    resolvedGuides === "both" || resolvedGuides === "horizontal"
  const segVertical =
    resolvedSegmentedGuides === "both" || resolvedSegmentedGuides === "vertical"
  const segHorizontal =
    resolvedSegmentedGuides === "both" ||
    resolvedSegmentedGuides === "horizontal"

  const declarations = collectGridDeclarations(
    children,
    resolvedColumns,
    GridCell,
  )

  const verticalLineCount = showVertical ? Math.max(0, resolvedColumns - 1) : 0
  const needsRowCeiling =
    showHorizontal || (segVertical && verticalLineCount > 0)
  const rowCeiling = needsRowCeiling
    ? estimateGridRowCeiling(resolvedColumns, resolvedRows, declarations.cells)
    : 0
  const horizontalLineCount = showHorizontal ? Math.max(0, rowCeiling - 1) : 0

  const clippingPlan =
    declarations.cutCandidates.length > 0 && (showVertical || showHorizontal)
      ? planGridClipping({
          columns: resolvedColumns,
          showVertical,
          showHorizontal,
          candidates: declarations.cutCandidates,
        })
      : EMPTY_GRID_CLIPPING_PLAN

  const verticalIntervalsByLine = clippingPlan.hasVerticalCuts
    ? partitionAxisGuideIntervals(
        "vertical",
        clippingPlan.verticalCutsByLine,
        rowCeiling,
        segVertical,
      )
    : EMPTY_INTERVAL_MAP
  const horizontalIntervalsByLine = clippingPlan.hasHorizontalCuts
    ? partitionAxisGuideIntervals(
        "horizontal",
        clippingPlan.horizontalCutsByLine,
        resolvedColumns,
        segHorizontal,
      )
    : EMPTY_INTERVAL_MAP

  let renderedChildren = children
  if (declarations.hasOutOfRangeStart || clippingPlan.hasAnyCut) {
    let directCellIndex = 0
    renderedChildren = mapDirectTree(children, (el) => {
      if (el.type !== GridCell) {
        return el
      }
      const idx = directCellIndex
      directCellIndex += 1
      return transformDirectCell(
        el,
        resolvedColumns,
        idx,
        clippingPlan.cellAssignments,
      )
    })
  }

  const gridVars: GridCssVars = {
    "--_grid-cols": String(resolvedColumns),
    ...(resolvedRows !== undefined
      ? { "--_grid-rows": String(resolvedRows) }
      : {}),
  }

  const mergedStyle = style ? { ...gridVars, ...style } : gridVars

  const decorationNodes = GridGuidesLayer({
    verticalLineCount,
    horizontalLineCount,
    columnTrackCount: resolvedColumns,
    rowTrackCount: rowCeiling,
    segVertical,
    segHorizontal,
    verticalIntervalsByLine,
    horizontalIntervalsByLine,
    cornerMarks: resolvedCornerMarks,
  })

  const childArgs = Array.isArray(renderedChildren)
    ? renderedChildren
    : [renderedChildren]

  return createElement(
    tag,
    {
      ...props,
      className: className ? cn(className) : undefined,
      style: mergedStyle,
      "data-slot": "grid",
      ...(resolvedFrame !== undefined ? { "data-frame": resolvedFrame } : {}),
      ...(resolvedGuides !== undefined
        ? { "data-guides": resolvedGuides }
        : {}),
      ...(resolvedSegmentedGuides !== undefined
        ? { "data-segmented-guides": resolvedSegmentedGuides }
        : {}),
      ...(resolvedCornerMarks !== undefined
        ? { "data-corner-marks": resolvedCornerMarks }
        : {}),
    },
    ...childArgs,
    decorationNodes,
  )
}
