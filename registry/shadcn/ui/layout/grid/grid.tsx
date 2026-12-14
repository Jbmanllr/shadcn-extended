import {
  cloneElement,
  createElement,
  type CSSProperties,
  type ReactElement,
} from "react"
import { cn } from "cn"

import {
  getBreakpointEntry,
  getModeBreakpointKeys,
  GRID_BREAKPOINTS,
  resolveCascadeAtTier,
  resolveGridResponsiveMode,
  resolveResponsiveColumns,
  resolveResponsiveRows,
  resolveResponsiveStart,
  type GridAnyBreakpoint,
  type GridBreakpointClasses,
  type GridContainerBreakpoint,
  type GridModeBreakpoint,
  type GridResponsiveMode,
  type GridResponsiveObject,
  type GridResponsiveValue,
  type GridViewportBreakpoint,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
import {
  buildTierGeometrySignature,
  collectGridDeclarations,
  estimateGridRowCeiling,
  mapDirectTree,
  resolveCellsAtTier,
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
  type GridStartValue,
} from "@/components/ui/shadcn-extended/grid-types"

export {
  GRID_BREAKPOINTS,
  GRID_CELL_ELEMENTS,
  GRID_DECORATION_MARKER,
  GRID_ELEMENTS,
  GridCell,
  type GridAnyBreakpoint,
  type GridAxis,
  type GridBreakpointClasses,
  type GridCellElement,
  type GridCellPattern,
  type GridCellProps,
  type GridContainerBreakpoint,
  type GridCornerMarks,
  type GridElement,
  type GridFrame,
  type GridGuides,
  type GridMarkFinish,
  type GridModeBreakpoint,
  type GridProps,
  type GridResponsiveMode,
  type GridResponsiveObject,
  type GridResponsiveValue,
  type GridStartValue,
  type GridViewportBreakpoint,
}

type GridCssVars = CSSProperties & Record<`--_${string}`, string>

function releaseOutOfRangeCell(
  element: ReactElement,
  mode: GridResponsiveMode,
  resolvedColumns: ResolvedResponsive<number>,
  orderedModeKeys: readonly string[],
): ReactElement {
  if (element.type !== GridCell) {
    return element
  }
  const props = element.props as {
    readonly colStart?: unknown
    readonly rowStart?: unknown
  }

  const colStart = resolveResponsiveStart(
    props.colStart,
    "colStart",
    [mode],
    true,
  )
  const rowStart = resolveResponsiveStart(
    props.rowStart,
    "rowStart",
    [mode],
    true,
  )

  const tierSet = new Set<string>([
    ...resolvedColumns.tierKeys,
    ...colStart.tierKeys,
    ...rowStart.tierKeys,
  ])
  const relevantTiers =
    tierSet.size > 0 ? orderedModeKeys.filter((key) => tierSet.has(key)) : []

  const allTiers: readonly string[] = ["base", ...relevantTiers]
  let hasOutOfRange = false
  let allOutOfRange = true

  const effColByTier: Record<string, GridStartValue> = {}
  const effRowByTier: Record<string, GridStartValue> = {}

  for (let i = 0; i < allTiers.length; i += 1) {
    const tier = allTiers[i]!
    const colsAtTier = resolveCascadeAtTier(
      resolvedColumns,
      tier,
      orderedModeKeys,
    )
    const rawCol = resolveCascadeAtTier(colStart, tier, orderedModeKeys)
    const rawRow = resolveCascadeAtTier(rowStart, tier, orderedModeKeys)
    const outOfRange = typeof rawCol === "number" && rawCol > colsAtTier
    if (outOfRange) {
      hasOutOfRange = true
      effColByTier[tier] = "auto"
      effRowByTier[tier] = "auto"
    } else {
      allOutOfRange = false
      effColByTier[tier] = rawCol
      effRowByTier[tier] = rawRow
    }
  }

  if (!hasOutOfRange) {
    return element
  }

  // Emit any dev warnings for invalid entries in colStart/rowStart once before
  // substituting clean released values on the cloned element.
  resolveResponsiveStart(props.colStart, "colStart", ["container", "viewport"])
  resolveResponsiveStart(props.rowStart, "rowStart", ["container", "viewport"])

  if (allOutOfRange || relevantTiers.length === 0) {
    return cloneElement(element, {
      colStart: "auto",
      rowStart: "auto",
    } as Partial<GridCellProps>)
  }

  return cloneElement(element, {
    colStart: effColByTier,
    rowStart: effRowByTier,
  } as Partial<GridCellProps>)
}

/**
 * Native CSS Grid layout primitive with responsive Tailwind v4 container or
 * viewport queries, an independent CSS perimeter frame, continuous interior
 * guides, and optional shared corner marks.
 *
 * Works in React Server Components and renders identical placement, reflow,
 * frame, guides, patterns, and corner marks with page scripts disabled.
 */
export function Grid<
  T extends GridElement = "div",
  M extends GridResponsiveMode = "container",
>({
  as,
  responsive,
  columns,
  rows,
  scopeClassName,
  frame,
  guides,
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
}: GridProps<T, M>) {
  const tag = resolveGridElement(as)
  const resolvedResponsive = resolveGridResponsiveMode(responsive)
  const orderedModeKeys = getModeBreakpointKeys(resolvedResponsive)
  const resolvedColumns = resolveResponsiveColumns(columns, resolvedResponsive)
  const resolvedRows = resolveResponsiveRows(rows, resolvedResponsive)
  const resolvedFrame = resolveGridFrame(frame)
  const resolvedGuides = resolveGridGuides(guides)
  const resolvedCornerMarks = resolveGridCornerMarks(cornerMarks)

  const showVertical =
    resolvedGuides === "both" || resolvedGuides === "vertical"
  const showHorizontal =
    resolvedGuides === "both" || resolvedGuides === "horizontal"

  const declarations = collectGridDeclarations(
    children,
    resolvedResponsive,
    resolvedColumns,
    resolvedRows,
    GridCell,
  )

  const verticalLineCount = showVertical
    ? Math.max(0, declarations.maxCols - 1)
    : 0

  let rowCeiling = 0
  if (showHorizontal) {
    if (declarations.declaredModeTiers.length === 0) {
      const baseCells = resolveCellsAtTier(
        declarations.cells,
        resolvedColumns.base,
        "base",
        orderedModeKeys,
      )
      rowCeiling = estimateGridRowCeiling(
        resolvedColumns.base,
        resolvedRows.base,
        baseCells,
      )
    } else {
      const evaluatedGeometries = new Set<string>()
      const allTiers: readonly string[] = [
        "base",
        ...declarations.declaredModeTiers,
      ]
      for (let t = 0; t < allTiers.length; t += 1) {
        const tier = allTiers[t]!
        const colsAtTier = resolveCascadeAtTier(
          resolvedColumns,
          tier,
          orderedModeKeys,
        )
        const rowsAtTier = resolveCascadeAtTier(
          resolvedRows,
          tier,
          orderedModeKeys,
        )
        const cellsAtTier = resolveCellsAtTier(
          declarations.cells,
          colsAtTier,
          tier,
          orderedModeKeys,
        )
        const signature = buildTierGeometrySignature(
          colsAtTier,
          rowsAtTier,
          cellsAtTier,
        )
        if (evaluatedGeometries.has(signature)) {
          continue
        }
        evaluatedGeometries.add(signature)
        const tierRows = estimateGridRowCeiling(
          colsAtTier,
          rowsAtTier,
          cellsAtTier,
        )
        if (tierRows > rowCeiling) {
          rowCeiling = tierRows
        }
      }
    }
  }
  const horizontalLineCount = showHorizontal ? Math.max(0, rowCeiling - 1) : 0

  const renderedChildren = declarations.hasOutOfRangeStart
    ? mapDirectTree(children, (el) =>
        releaseOutOfRangeCell(
          el,
          resolvedResponsive,
          resolvedColumns,
          orderedModeKeys,
        ),
      )
    : children

  const gridVars: GridCssVars = {}
  const responsiveClasses: string[] = []

  if (resolvedColumns.isResponsive) {
    gridVars["--_gc-base"] = String(resolvedColumns.base)
    for (let i = 0; i < resolvedColumns.tierKeys.length; i += 1) {
      const tier = resolvedColumns.tierKeys[i]!
      gridVars[`--_gc-${tier}`] = String(resolvedColumns.tiers[tier]!)
      const entry = getBreakpointEntry(resolvedResponsive, tier)
      if (entry !== undefined) {
        responsiveClasses.push(entry.columns)
      }
    }
  } else {
    gridVars["--_grid-cols"] = String(resolvedColumns.base)
  }

  if (resolvedRows.isResponsive) {
    gridVars["--_gr-base"] =
      resolvedRows.base !== undefined ? String(resolvedRows.base) : "initial"
    for (let i = 0; i < resolvedRows.tierKeys.length; i += 1) {
      const tier = resolvedRows.tierKeys[i]!
      const tierVal = resolvedRows.tiers[tier]
      gridVars[`--_gr-${tier}`] =
        tierVal !== undefined ? String(tierVal) : "initial"
      const entry = getBreakpointEntry(resolvedResponsive, tier)
      if (entry !== undefined) {
        responsiveClasses.push(entry.rows)
      }
    }
  } else if (resolvedRows.base !== undefined) {
    gridVars["--_grid-rows"] = String(resolvedRows.base)
  }

  const mergedStyle = style ? { ...gridVars, ...style } : gridVars
  const mergedClassName =
    responsiveClasses.length > 0
      ? cn(responsiveClasses, className)
      : className
        ? cn(className)
        : undefined

  const decorationNodes = GridGuidesLayer({
    verticalLineCount,
    horizontalLineCount,
    cornerMarks: resolvedCornerMarks,
  })

  const childArgs = Array.isArray(renderedChildren)
    ? renderedChildren
    : [renderedChildren]

  const gridElement = createElement(
    tag,
    {
      ...props,
      ...(mergedClassName !== undefined ? { className: mergedClassName } : {}),
      style: mergedStyle,
      "data-slot": "grid",
      ...(resolvedResponsive === "viewport"
        ? { "data-responsive": "viewport" }
        : {}),
      ...(resolvedFrame !== undefined ? { "data-frame": resolvedFrame } : {}),
      ...(resolvedGuides !== undefined
        ? { "data-guides": resolvedGuides }
        : {}),
      ...(resolvedCornerMarks !== undefined
        ? { "data-corner-marks": resolvedCornerMarks }
        : {}),
    },
    ...childArgs,
    decorationNodes,
  )

  if (!declarations.hasContainerQueries) {
    return gridElement
  }

  return createElement(
    "div",
    {
      "data-slot": "grid-scope",
      className: cn("@container/grid-space", scopeClassName),
    },
    gridElement,
  )
}
