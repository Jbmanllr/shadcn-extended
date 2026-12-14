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
  collectGridDeclarations,
  estimateGridRowCeiling,
  mapDirectTree,
} from "@/components/ui/shadcn-extended/grid-geometry"
import { GridGuidesLayer } from "@/components/ui/shadcn-extended/grid-guides"
import {
  GRID_CONTAINER_BREAKPOINTS,
  GRID_VIEWPORT_BREAKPOINTS,
  GridMark,
  prepareGridMarks,
  type GridContainerBreakpoint,
  type GridMarkCoord,
  type GridMarkProps,
  type GridMarkResponsiveCoord,
  type GridRegisteredBreakpoint,
  type GridViewportBreakpoint,
} from "@/components/ui/shadcn-extended/grid-marks"
import { GridCell } from "@/components/ui/shadcn-extended/grid-parts"
import {
  GRID_CELL_ELEMENTS,
  GRID_DECORATION_MARKER,
  GRID_ELEMENTS,
  resolveGridCornerMarks,
  resolveGridElement,
  resolveGridFrame,
  resolveGridGuides,
  resolveGridResponsive,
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
  type GridResponsiveMode,
  type GridStartValue,
} from "@/components/ui/shadcn-extended/grid-types"

export {
  GRID_CELL_ELEMENTS,
  GRID_CONTAINER_BREAKPOINTS,
  GRID_DECORATION_MARKER,
  GRID_ELEMENTS,
  GRID_VIEWPORT_BREAKPOINTS,
  GridCell,
  GridMark,
  type GridAxis,
  type GridCellElement,
  type GridCellPattern,
  type GridCellProps,
  type GridContainerBreakpoint,
  type GridCornerMarks,
  type GridElement,
  type GridFrame,
  type GridGuides,
  type GridMarkCoord,
  type GridMarkFinish,
  type GridMarkProps,
  type GridMarkResponsiveCoord,
  type GridProps,
  type GridRegisteredBreakpoint,
  type GridResponsiveMode,
  type GridStartValue,
  type GridViewportBreakpoint,
}

type GridCssVars = CSSProperties & {
  "--_grid-cols"?: string
  "--_grid-rows"?: string
}

function releaseOutOfRangeCell(
  element: ReactElement,
  columns: number,
): ReactElement {
  if (element.type !== GridCell) {
    return element
  }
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
  return element
}

/**
 * Native CSS Grid layout primitive with an independent CSS perimeter frame,
 * continuous interior guides, and optional shared corner marks.
 *
 * Works in React Server Components and renders identical placement, frame,
 * guides, patterns, and corner marks with page scripts disabled.
 */
export function Grid<T extends GridElement = "div">({
  as,
  columns,
  rows,
  frame,
  guides,
  cornerMarks,
  responsive,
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
  const resolvedCornerMarks = resolveGridCornerMarks(cornerMarks)
  const resolvedResponsive = resolveGridResponsive(responsive)

  const showVertical =
    resolvedGuides === "both" || resolvedGuides === "vertical"
  const showHorizontal =
    resolvedGuides === "both" || resolvedGuides === "horizontal"

  const declarations = collectGridDeclarations(
    children,
    resolvedColumns,
    GridCell,
  )

  const verticalLineCount = showVertical ? Math.max(0, resolvedColumns - 1) : 0
  const rowCeiling = showHorizontal
    ? estimateGridRowCeiling(resolvedColumns, resolvedRows, declarations.cells)
    : 0
  const horizontalLineCount = showHorizontal ? Math.max(0, rowCeiling - 1) : 0

  const cellsProcessedChildren = declarations.hasOutOfRangeStart
    ? mapDirectTree(children, (el) =>
        releaseOutOfRangeCell(el, resolvedColumns),
      )
    : children

  const preparedMarks = prepareGridMarks(
    cellsProcessedChildren,
    resolvedCornerMarks,
    resolvedResponsive,
  )

  const needsGutter =
    verticalLineCount > 0 ||
    horizontalLineCount > 0 ||
    preparedMarks.needsGutterForMarks

  const gutterNode = needsGutter
    ? createElement("span", {
        key: "grid-gutter",
        "aria-hidden": "true",
        "data-grid-gutter": "",
      })
    : null

  const markProbesNode =
    preparedMarks.markProbeNodes.length > 0
      ? preparedMarks.markProbeNodes
      : null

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
    cornerMarks: resolvedCornerMarks,
    omitGutter: true,
    omitCornerMarks: true,
  })

  const childArgs = Array.isArray(preparedMarks.renderedChildren)
    ? preparedMarks.renderedChildren
    : [preparedMarks.renderedChildren]

  const mergedClassName =
    cn(
      preparedMarks.needsContainerQueryOnGrid
        ? "@container/grid-space"
        : undefined,
      className,
    ) || undefined

  return createElement(
    tag,
    {
      ...props,
      ...(mergedClassName !== undefined ? { className: mergedClassName } : {}),
      style: mergedStyle,
      "data-slot": "grid",
      ...(resolvedFrame !== undefined ? { "data-frame": resolvedFrame } : {}),
      ...(resolvedGuides !== undefined
        ? { "data-guides": resolvedGuides }
        : {}),
      ...(resolvedResponsive === "viewport"
        ? { "data-responsive": "viewport" }
        : {}),
      ...(resolvedCornerMarks !== undefined
        ? { "data-corner-marks": resolvedCornerMarks }
        : {}),
    },
    gutterNode,
    markProbesNode,
    ...childArgs,
    decorationNodes,
    preparedMarks.cornerMarksNode,
  )
}
