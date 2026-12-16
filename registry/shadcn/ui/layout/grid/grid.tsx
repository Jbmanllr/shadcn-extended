import {
  createElement,
  Fragment,
  type ComponentProps,
  type CSSProperties,
} from "react"
import { cn } from "cn"

import {
  CORNER_MARKS_FINISHES,
  type CornerMarksFinish,
  type CornerMarksOption,
} from "@/components/ui/shadcn-extended/corner-marks"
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
  applyGridDeclarations,
  collectGridDeclarations,
  hasGridSiblings,
} from "@/components/ui/shadcn-extended/grid-declarations"
import type {
  GridAxis,
  ResolvedGridAxis,
} from "@/components/ui/shadcn-extended/grid-geometry"
import { planGridGuides } from "@/components/ui/shadcn-extended/grid-guides"
import {
  GRID_DECORATION_MARKER,
  GridMark,
  prepareGridMarks,
  type GridMarkCoord,
  type GridMarkFinish,
  type GridMarkProps,
  type GridMarkResponsiveCoord,
  type GridRegisteredBreakpoint,
} from "@/components/ui/shadcn-extended/grid-marks"
import {
  GRID_CELL_ELEMENTS,
  GRID_ELEMENTS,
  GridCell,
  type GridCellElement,
  type GridCellPattern,
  type GridCellProps,
  type GridElement,
  type GridSolid,
} from "@/components/ui/shadcn-extended/grid-parts"
import {
  getBreakpointEntry,
  isFinitePositiveInt,
  resolveGridResponsiveMode,
  resolveResponsiveColumns,
  resolveResponsiveRows,
  warnGridDev,
  type GridStartValue,
} from "@/components/ui/shadcn-extended/grid-responsive"

export type GridFrame = boolean | GridAxis

export type GridGuides = boolean | GridAxis

export type GridCornerMarks = CornerMarksOption

type GridOwnProps<
  T extends GridElement = "div",
  M extends GridResponsiveMode = "container",
> = {
  /** Native HTML element rendered for the track host. Defaults to `"div"`. */
  readonly as?: T | undefined
  /** Responsive query mode (`"container"` default, or `"viewport"`). */
  readonly responsive?: M | undefined
  /** Declared column count (finite positive integer or responsive object requiring `base`). Defaults to `1`. */
  readonly columns?:
    GridResponsiveValue<number, GridModeBreakpoint<NoInfer<M>>> | undefined
  /** Minimum explicit row count (finite positive integer or responsive object requiring `base`). Omit for content-created rows. */
  readonly rows?:
    GridResponsiveValue<number, GridModeBreakpoint<NoInfer<M>>> | undefined
  /** Maximum rows across layouts when a child component returns multiple cells. Does not reserve tracks. */
  readonly guideRows?: number | undefined
  /** Class name applied to the outer `[data-slot="grid-scope"]` wrapper when container queries are active. */
  readonly scopeClassName?: string | undefined
  /** Outer perimeter strokes. Defaults to `true` (all four sides). */
  readonly frame?: GridFrame | undefined
  /** Continuous interior guide axes. Defaults to `true` (both axes). */
  readonly guides?: GridGuides | undefined
  /** Segments enabled guide axes per track so insets open at crossings. Defaults to `false`. */
  readonly segmentedGuides?: GridGuides | undefined
  /** Corner marks finish rendered via the shared `CornerMarks` renderer. Defaults to `"none"`. */
  readonly cornerMarks?: GridCornerMarks | undefined
  /** Optional inline styles merged with Grid's private track custom properties. */
  readonly style?: CSSProperties | undefined
  /** Omitted in V1 per ADR-0032; use `as` with a supported native host. */
  readonly render?: never
  /** Omitted in V1 per ADR-0032; use `as` with a supported native host. */
  readonly asChild?: never
  /** Reserved public slot attribute managed by `Grid`. */
  readonly "data-slot"?: never
  /** Reserved frame eligibility attribute managed by `Grid`. */
  readonly "data-frame"?: never
  /** Reserved guide eligibility attribute managed by `Grid`. */
  readonly "data-guides"?: never
  /** Reserved segmented guides attribute managed by `Grid`. */
  readonly "data-segmented-guides"?: never
  /** Reserved responsive mode attribute managed by `Grid`. */
  readonly "data-responsive"?: never
  /** Reserved corner marks finish attribute managed by `Grid`. */
  readonly "data-corner-marks"?: never
}

export type GridProps<
  T extends GridElement = "div",
  M extends GridResponsiveMode = "container",
> = Omit<ComponentProps<T>, keyof GridOwnProps<T, M>> & GridOwnProps<T, M>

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
  type GridElement,
  type GridMarkCoord,
  type GridMarkFinish,
  type GridMarkProps,
  type GridMarkResponsiveCoord,
  type GridModeBreakpoint,
  type GridRegisteredBreakpoint,
  type GridResponsiveMode,
  type GridResponsiveObject,
  type GridResponsiveValue,
  type GridSolid,
  type GridStartValue,
  type GridViewportBreakpoint,
}

function resolveGridElement(value: unknown): GridElement {
  return GRID_ELEMENTS.find((tag) => tag === value) ?? "div"
}

function resolveGridFrame(
  value: unknown,
): "all" | "horizontal" | "vertical" | undefined {
  if (value === undefined || value === true) {
    return "all"
  }
  if (value === "horizontal" || value === "vertical") {
    return value
  }
  return undefined
}

function resolveGridGuides(value: unknown): ResolvedGridAxis {
  if (value === undefined || value === true) {
    return "both"
  }
  if (value === "horizontal" || value === "vertical") {
    return value
  }
  return undefined
}

function resolveGridGuideRows(value: unknown): number | undefined {
  if (value === undefined || isFinitePositiveInt(value)) return value
  warnGridDev(
    "Expected a finite positive integer for `guideRows`. Using automatic guide placement.",
  )
  return undefined
}

function resolveGridSegmentedGuides(
  value: unknown,
  guides: ResolvedGridAxis,
): ResolvedGridAxis {
  if (guides === undefined || value === undefined || value === false) {
    return undefined
  }
  const showVertical = guides === "both" || guides === "vertical"
  const showHorizontal = guides === "both" || guides === "horizontal"
  const segVertical = showVertical && (value === true || value === "vertical")
  const segHorizontal =
    showHorizontal && (value === true || value === "horizontal")
  if (segVertical && segHorizontal) {
    return "both"
  }
  if (segVertical) {
    return "vertical"
  }
  if (segHorizontal) {
    return "horizontal"
  }
  return undefined
}

function resolveGridCornerMarks(value: unknown): CornerMarksFinish | undefined {
  if (value === true) {
    return "crosshair"
  }
  return CORNER_MARKS_FINISHES.find((finish) => finish === value)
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

  const guidePlan = planGridGuides({
    declarations,
    rows: resolvedRows,
    mode: resolvedResponsive,
    guides: resolvedGuides,
    segmentedGuides: resolvedSegmentedGuides,
    guideRows: resolveGridGuideRows(guideRows),
    followsEnd: declarations.marks.followsEndY,
  })
  const preparedMarks = prepareGridMarks({
    marks: declarations.marks,
    cornerMarks: resolvedCornerMarks,
    responsive: resolvedResponsive,
    columns: resolvedColumns,
    rows: resolvedRows,
    cellCount: declarations.cells.length,
    rowEnds: guidePlan.rowEnds,
    hasOpaqueChildren: declarations.hasOpaqueChildren,
    rowAnchor: guidePlan.probes?.lineAnchor,
  })

  const renderedChildren = applyGridDeclarations({
    children,
    declarations,
    mode: resolvedResponsive,
    resolvedColumns,
    protectCells: guidePlan.protectCells,
    clippingPlan: guidePlan.clippingPlan,
    bindings: preparedMarks.bindings,
  })

  // External decorations (such as the intersection detector) also need the
  // native lines for frame priority, even on a single track.
  const needsGutter =
    declarations.hasExternalDecorations ||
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
