import { createElement, Fragment, type CSSProperties } from "react"
import { cn } from "cn"

import {
  GRID_BREAKPOINTS,
  type GridAnyBreakpoint,
  type GridBreakpointClasses,
  type GridContainerBreakpoint,
  type GridModeBreakpoint,
  type GridResponsiveMode,
  type GridResponsiveObject,
  type GridResponsiveValue,
  type GridViewportBreakpoint,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
import {
  collectGridDeclarations,
  hasGridSiblings,
  applyGridDeclarations,
} from "@/components/ui/shadcn-extended/grid-declarations"
import { planGridGuides } from "@/components/ui/shadcn-extended/grid-guides"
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
  getBreakpointEntry,
  resolveGridResponsiveMode,
  resolveResponsiveColumns,
  resolveResponsiveRows,
} from "@/components/ui/shadcn-extended/grid-responsive"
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
  const resolvedColumns = resolveResponsiveColumns(columns, resolvedResponsive)
  const resolvedRows = resolveResponsiveRows(rows, resolvedResponsive)
  const resolvedFrame = resolveGridFrame(frame)
  const resolvedGuides = resolveGridGuides(guides)
  const resolvedSegmentedGuides = resolveGridSegmentedGuides(
    segmentedGuides,
    resolvedGuides,
  )
  const resolvedCornerMarks = resolveGridCornerMarks(cornerMarks)

  const declarations = collectGridDeclarations(
    children,
    resolvedResponsive,
    resolvedColumns,
    resolvedRows,
  )

  const { marks } = declarations
  const guidePlan = planGridGuides({
    declarations,
    columns: resolvedColumns,
    rows: resolvedRows,
    mode: resolvedResponsive,
    guides: resolvedGuides,
    segmentedGuides: resolvedSegmentedGuides,
    guideRows: resolveGridGuideRows(guideRows),
    followsEnd: marks.some((mark) => !mark.isAlwaysInvalid && mark.y.hasEnd),
  })
  const preparedMarks = prepareGridMarks(
    marks,
    resolvedCornerMarks,
    resolvedResponsive,
    resolvedColumns,
    resolvedRows,
    declarations.cells.length,
    guidePlan.rowEnds,
    declarations.hasOpaqueChildren,
    guidePlan.probes?.lineAnchor,
  )

  const renderedChildren = applyGridDeclarations({
    children,
    declarations,
    mode: resolvedResponsive,
    resolvedColumns,
    protectCells: guidePlan.protectCells,
    clippingPlan: guidePlan.clippingPlan,
    bindings: preparedMarks.bindings,
  })

  // A detector also needs the native lines for frame priority, even on a
  // single track. All direct marks, including invalid ones, count separately.
  const needsGutter =
    declarations.decorationCount > marks.length ||
    guidePlan.gutterMode !== undefined ||
    preparedMarks.needsGutterForMarks

  const gutterNode = needsGutter
    ? createElement("span", {
        key: "grid-gutter",
        "aria-hidden": "true",
        "data-grid-gutter": guidePlan.gutterMode ?? "",
        children: guidePlan.probes?.nodes,
      })
    : null

  const markProbesNode =
    preparedMarks.markProbeNodes.length > 0
      ? preparedMarks.markProbeNodes
      : null

  const gridVars: GridCssVars = {
    ...guidePlan.probes?.variables,
    ...guidePlan.variables,
  }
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
  const decorationNodes = guidePlan.nodes
  if (guidePlan.needsDecorationCount || preparedMarks.needsDecorationCount) {
    // Convert the DOM sibling count to occupied slots. Only elements
    // count as siblings, even when text or a span fills extra slots.
    gridVars["--_g-decorations"] = String(
      declarations.decorationCount +
        Number(needsGutter) +
        preparedMarks.markProbeNodes.length +
        Number(preparedMarks.cornerMarksNode !== null) +
        (decorationNodes?.length ?? 0) -
        declarations.textCount -
        guidePlan.extraSlots,
    )
  }
  const mergedStyle = style ? { ...gridVars, ...style } : gridVars

  const childArgs = hasGridSiblings(renderedChildren)
    ? renderedChildren
    : [renderedChildren]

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
