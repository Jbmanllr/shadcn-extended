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
  EMPTY_GRID_CLIPPING_PLAN,
  EMPTY_INTERVAL_MAP,
  partitionAxisGuideIntervals,
  planGridClipping,
  type GridCellCutAssignment,
} from "@/components/ui/shadcn-extended/grid-clipping"
import {
  buildTierGeometrySignature,
  collectGridDeclarations,
  estimateGridRowCeiling,
  mapDirectTree,
  resolveCellsAtTier,
} from "@/components/ui/shadcn-extended/grid-geometry"
import {
  GridGuidesLayer,
  gridRowProbes,
} from "@/components/ui/shadcn-extended/grid-guides"
import {
  GridMark,
  prepareGridMarks,
  type GridMarkCoord,
  type GridMarkProps,
  type GridMarkResponsiveCoord,
  type GridRegisteredBreakpoint,
} from "@/components/ui/shadcn-extended/grid-marks"
import { GridCell } from "@/components/ui/shadcn-extended/grid-parts"
import {
  GRID_CELL_ELEMENTS,
  GRID_DECORATION_MARKER,
  GRID_ELEMENTS,
  resolveGridCornerMarks,
  resolveGridElement,
  resolveGridFrame,
  resolveGridGuideRows,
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
  GRID_BREAKPOINTS,
  GRID_CELL_ELEMENTS,
  GRID_DECORATION_MARKER,
  GRID_ELEMENTS,
  GridCell,
  GridMark,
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
  type GridMarkCoord,
  type GridMarkFinish,
  type GridMarkProps,
  type GridMarkResponsiveCoord,
  type GridModeBreakpoint,
  type GridProps,
  type GridRegisteredBreakpoint,
  type GridResponsiveMode,
  type GridResponsiveObject,
  type GridResponsiveValue,
  type GridSolid,
  type GridStartValue,
  type GridViewportBreakpoint,
}

type GridCssVars = CSSProperties & Record<`--_${string}`, string>

function transformDirectCell(
  element: ReactElement,
  mode: GridResponsiveMode,
  resolvedColumns: ResolvedResponsive<number>,
  orderedModeKeys: readonly string[],
  cellIndex: number,
  cutAssignments: ReadonlyMap<number, GridCellCutAssignment>,
): ReactElement {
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

  const assignment = cutAssignments.get(cellIndex)

  if (!hasOutOfRange && assignment === undefined) {
    return element
  }

  const updates: Record<string, unknown> = {}
  if (hasOutOfRange) {
    // Emit any dev warnings for invalid entries in colStart/rowStart once before
    // substituting clean released values on the cloned element.
    resolveResponsiveStart(props.colStart, "colStart", [
      "container",
      "viewport",
    ])
    resolveResponsiveStart(props.rowStart, "rowStart", [
      "container",
      "viewport",
    ])

    if (allOutOfRange || relevantTiers.length === 0) {
      updates.colStart = "auto"
      updates.rowStart = "auto"
    } else {
      updates.colStart = effColByTier
      updates.rowStart = effRowByTier
    }
  }
  if (assignment !== undefined) {
    updates.__gridCut = assignment
  }

  return cloneElement(element, updates)
}

/**
 * Native CSS Grid layout primitive with responsive Tailwind v4 container or
 * viewport queries, an independent CSS perimeter frame, continuous or
 * segmented interior guides, transparent guide clipping, and optional shared
 * corner marks.
 *
 * Works in React Server Components and renders identical placement, reflow,
 * frame, guides, insets, clipping, patterns, and corner marks with page
 * scripts disabled.
 */
export function Grid<
  T extends GridElement = "div",
  M extends GridResponsiveMode = "container",
>({
  as,
  responsive,
  columns,
  rows,
  guideRows,
  scopeClassName,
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
  ...props
}: GridProps<T, M>) {
  const tag = resolveGridElement(as)
  const resolvedResponsive = resolveGridResponsiveMode(responsive)
  const orderedModeKeys = getModeBreakpointKeys(resolvedResponsive)
  const resolvedColumns = resolveResponsiveColumns(columns, resolvedResponsive)
  const resolvedRows = resolveResponsiveRows(rows, resolvedResponsive)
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
    resolvedResponsive,
    resolvedColumns,
    resolvedRows,
    GridCell,
  )

  const verticalLineCount = showVertical
    ? Math.max(0, declarations.maxCols - 1)
    : 0
  const needsRowCeiling =
    showHorizontal || (segVertical && verticalLineCount > 0)

  let rowCeiling = 0
  let extraSlots = 0
  let countAutoRows = false
  if (needsRowCeiling) {
    if (declarations.declaredModeTiers.length === 0) {
      const baseCells = resolveCellsAtTier(
        declarations.cells,
        resolvedColumns.base,
        "base",
        orderedModeKeys,
      )
      const estimate = estimateGridRowCeiling(
        resolvedColumns.base,
        resolvedRows.base,
        baseCells,
      )
      rowCeiling = estimate.ceiling
      extraSlots = estimate.extraSlots
    } else {
      const evaluatedGeometries = new Set<string>()
      countAutoRows = !declarations.hasOpaqueChildren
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
        const { ceiling: tierRows, autoSingles } = estimateGridRowCeiling(
          colsAtTier,
          rowsAtTier,
          cellsAtTier,
        )
        countAutoRows &&= autoSingles === true
        if (tierRows > rowCeiling) {
          rowCeiling = tierRows
        }
      }
    }
  }
  // An opaque group can declare its maximum without changing track sizing
  // or telling marks that a line is guaranteed to exist.
  const declaredGuideRows = resolveGridGuideRows(guideRows)
  const hinted =
    needsRowCeiling &&
    declarations.hasOpaqueChildren &&
    declaredGuideRows !== undefined
  const guideRowCount = hinted
    ? Math.max(rowCeiling, declaredGuideRows)
    : rowCeiling
  const probes =
    hinted && guideRowCount > 1 ? gridRowProbes(guideRowCount) : undefined
  const guardRows = countAutoRows && guideRowCount > 1
  const horizontalLineCount = showHorizontal
    ? Math.max(0, guideRowCount - 1)
    : 0

  const clippingTiers: readonly string[] =
    declarations.declaredModeTiers.length > 0
      ? ["base", ...declarations.declaredModeTiers]
      : ["base"]
  const clippingPlan =
    declarations.cutCandidates.length > 0 && (showVertical || showHorizontal)
      ? planGridClipping({
          columns,
          mode: resolvedResponsive,
          tiers: clippingTiers,
          showVertical,
          showHorizontal,
          candidates: declarations.cutCandidates,
        })
      : EMPTY_GRID_CLIPPING_PLAN

  const verticalIntervalsByLine = clippingPlan.hasVerticalCuts
    ? partitionAxisGuideIntervals(
        clippingPlan.verticalCutsByLine,
        guideRowCount,
        segVertical,
      )
    : EMPTY_INTERVAL_MAP
  const horizontalIntervalsByLine = clippingPlan.hasHorizontalCuts
    ? partitionAxisGuideIntervals(
        clippingPlan.horizontalCutsByLine,
        declarations.maxCols,
        segHorizontal,
      )
    : EMPTY_INTERVAL_MAP

  let cellsProcessedChildren = children
  if (declarations.hasOutOfRangeStart || clippingPlan.hasAnyCut) {
    let directCellIndex = 0
    cellsProcessedChildren = mapDirectTree(children, (el) => {
      if (el.type !== GridCell) {
        return el
      }
      const idx = directCellIndex
      directCellIndex += 1
      return transformDirectCell(
        el,
        resolvedResponsive,
        resolvedColumns,
        orderedModeKeys,
        idx,
        clippingPlan.cellAssignments,
      )
    })
  }

  const preparedMarks = prepareGridMarks(
    cellsProcessedChildren,
    resolvedCornerMarks,
    resolvedResponsive,
    resolvedColumns,
    resolvedRows,
    declarations.cells.length,
    rowCeiling,
    declarations.hasOpaqueChildren,
  )

  const needsFlow = declarations.hasOpaqueChildren && !hinted
  const flowGuides = showHorizontal && needsFlow
  const flowSegments = segVertical && verticalLineCount > 0 && needsFlow
  const needsGutter =
    flowGuides ||
    verticalLineCount > 0 ||
    horizontalLineCount > 0 ||
    preparedMarks.needsGutterForMarks

  const gutterNode = needsGutter
    ? createElement("span", {
        key: "grid-gutter",
        "aria-hidden": "true",
        "data-grid-gutter":
          probes || guardRows
            ? "rows"
            : flowGuides && !segHorizontal
              ? "flow"
              : "",
        children: probes?.nodes,
      })
    : null

  const markProbesNode =
    preparedMarks.markProbeNodes.length > 0
      ? preparedMarks.markProbeNodes
      : null

  const gridVars: GridCssVars = probes?.variables ?? {}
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

  const hasOuterScope = declarations.hasContainerQueries
  const decorationNodes = GridGuidesLayer({
    verticalLineCount,
    horizontalLineCount,
    columnTrackCount: declarations.maxCols,
    rowTrackCount: guideRowCount,
    segVertical,
    segHorizontal,
    probeRows: probes !== undefined,
    flowGuides,
    flowSegments,
    verticalIntervalsByLine,
    horizontalIntervalsByLine,
  })

  // Bound the candidates by the active CSS columns. Hidden cells can
  // reduce this count further, so keep the size checks on each guide.
  if (guardRows) {
    gridVars["--_g-rows"] =
      `max(var(--_grid-rows, 0), round(up, ${declarations.cells.length} / var(--_grid-cols)))`
  }
  if (flowSegments) gridVars["--_g-first-extra"] = String(rowCeiling + 1)
  if (flowGuides && !segHorizontal)
    gridVars["--_g-flow-row"] = String(rowCeiling)
  if (flowGuides || flowSegments || preparedMarks.needsDecorationCount) {
    // Convert the DOM sibling count to occupied slots. Only elements
    // count as siblings, even when text or a span fills extra slots.
    gridVars["--_g-decorations"] = String(
      declarations.decorationCount +
        Number(needsGutter) +
        preparedMarks.markProbeNodes.length +
        Number(preparedMarks.cornerMarksNode !== null) +
        (decorationNodes?.length ?? 0) -
        declarations.textCount -
        extraSlots,
    )
  }
  const mergedStyle = style ? { ...gridVars, ...style } : gridVars

  const childArgs = Array.isArray(preparedMarks.renderedChildren)
    ? preparedMarks.renderedChildren
    : [preparedMarks.renderedChildren]

  const mergedClassName =
    cn(
      responsiveClasses.length > 0 ? responsiveClasses : undefined,
      !hasOuterScope && preparedMarks.needsContainerQueryOnGrid
        ? "@container/grid-space"
        : undefined,
      className,
    ) || undefined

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
      ...(resolvedSegmentedGuides !== undefined
        ? { "data-segmented-guides": resolvedSegmentedGuides }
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

  if (!hasOuterScope) {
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
