import {
  cloneElement,
  createElement,
  Fragment,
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
  collectGridDeclarations,
  mapDirectTree,
} from "@/components/ui/shadcn-extended/grid-geometry"
import {
  GridGuidesLayer,
  planGridRows,
} from "@/components/ui/shadcn-extended/grid-guides"
import {
  collectDirectGridMarks,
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
  const marks = collectDirectGridMarks(children, resolvedResponsive)
  const tiers = ["base", ...declarations.declaredModeTiers]
  const { rowCount, rowEnds, extraSlots, activeRows, probes, needsFlow } =
    planGridRows({
      declarations,
      columns: resolvedColumns,
      rows: resolvedRows,
      orderedModeKeys,
      tiers,
      guideRows: resolveGridGuideRows(guideRows),
      needsGuides: showHorizontal || (segVertical && verticalLineCount > 0),
      followsEnd: marks.some((mark) => !mark.isAlwaysInvalid && mark.y.hasEnd),
    })
  const horizontalLineCount = showHorizontal ? Math.max(0, rowCount - 1) : 0
  const clippingPlan =
    declarations.cutCandidates.length > 0 && (showVertical || showHorizontal)
      ? planGridClipping({
          columns: resolvedColumns,
          mode: resolvedResponsive,
          tiers,
          showVertical,
          showHorizontal,
          candidates: declarations.cutCandidates,
        })
      : EMPTY_GRID_CLIPPING_PLAN

  const verticalIntervalsByLine = clippingPlan.hasVerticalCuts
    ? partitionAxisGuideIntervals(
        clippingPlan.verticalCutsByLine,
        rowCount,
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

  const flowGuides = showHorizontal && needsFlow
  const flowSegments = segVertical && verticalLineCount > 0 && needsFlow
  const protectCells = flowGuides && !segHorizontal
  let trailingCells = 0
  if (protectCells) {
    while (declarations.cells.at(-1 - trailingCells)?.isDirectCell)
      trailingCells++
  }
  const updatePlacement =
    declarations.hasOutOfRangeStart || clippingPlan.hasAnyCut
  let cellsProcessedChildren = children
  if (updatePlacement || protectCells) {
    let directCellIndex = 0
    cellsProcessedChildren = mapDirectTree(children, (el) => {
      if (el.type !== GridCell) {
        return el
      }
      const idx = directCellIndex
      directCellIndex += 1
      const cell = updatePlacement
        ? transformDirectCell(
            el,
            resolvedResponsive,
            resolvedColumns,
            orderedModeKeys,
            idx,
            clippingPlan.cellAssignments,
          )
        : el
      // Only cells hidden inside an opaque group can supply the fallback
      // row anchors. Direct declarations keep their own pseudo-elements.
      if (!protectCells) return cell
      const direct = cell as ReactElement<{ className?: string }>
      return cloneElement(direct, {
        className: cn(direct.props.className, "_grid-direct"),
      })
    })
  }

  const preparedMarks = prepareGridMarks(
    cellsProcessedChildren,
    marks,
    resolvedCornerMarks,
    resolvedResponsive,
    resolvedColumns,
    resolvedRows,
    declarations.cells.length,
    rowEnds,
    declarations.hasOpaqueChildren,
    probes?.lineAnchor,
  )

  // A detector also needs the native lines for frame priority, even on a
  // single track. All direct marks, including invalid ones, count separately.
  const needsGutter =
    declarations.decorationCount > marks.length ||
    flowGuides ||
    verticalLineCount > 0 ||
    horizontalLineCount > 0 ||
    preparedMarks.needsGutterForMarks

  const gutterNode = needsGutter
    ? createElement("span", {
        key: "grid-gutter",
        "aria-hidden": "true",
        "data-grid-gutter":
          flowGuides && !segHorizontal
            ? "flow"
            : probes || activeRows
              ? "rows"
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
    rowTrackCount: rowCount,
    segVertical,
    segHorizontal,
    probeRows: probes !== undefined,
    flowGuides,
    flowSegments,
    trailingRows: trailingCells
      ? Math.ceil(
          trailingCells /
            Math.min(
              resolvedColumns.base,
              ...Object.values(resolvedColumns.tiers),
            ),
        )
      : 0,
    verticalIntervalsByLine,
    horizontalIntervalsByLine,
  })

  if (activeRows) gridVars["--_g-rows"] = activeRows
  if (trailingCells)
    gridVars["--_g-before-tail"] =
      `max(var(--_g-flow-row), round(up, (sibling-count() - var(--_g-decorations) - ${trailingCells}) / var(--_grid-cols)))`
  if (flowSegments) gridVars["--_g-first-extra"] = String(rowCount + 1)
  if (flowGuides && !segHorizontal) gridVars["--_g-flow-row"] = String(rowCount)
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
    // Keep the guide layer mounted as keyed marks enter or leave the list.
    createElement(Fragment, null, ...childArgs),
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
