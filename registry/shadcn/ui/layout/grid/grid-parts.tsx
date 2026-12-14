import { createElement, type CSSProperties } from "react"

import {
  resolveScalarSpan,
  resolveScalarStart,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
import { isGridCellCutAssignment } from "@/components/ui/shadcn-extended/grid-clipping"
import {
  resolveGridCellElement,
  resolveGridCellPattern,
  resolveGridCellSolid,
  warnGridDev,
  type GridCellElement,
  type GridCellProps,
} from "@/components/ui/shadcn-extended/grid-types"

type GridCellCssVars = CSSProperties & {
  "--_c-start"?: string
  "--_c-start-num"?: string
  "--_c-span"?: string
  "--_r-start"?: string
  "--_r-span"?: string
  "--_cut-v"?: string
  "--_cut-h"?: string
}

/**
 * Native CSS Grid cell with polymorphic host selection (`div` default, all 9
 * ADR-0032 structural hosts plus `a` and `button`), optional placement starts
 * and spans, and optional `hatched` / `dotted` CSS background patterns.
 */
export function GridCell<T extends GridCellElement = "div">({
  as,
  colStart,
  rowStart,
  colSpan,
  rowSpan,
  solid,
  pattern,
  style,
  render: _ignoredRender,
  asChild: _ignoredAsChild,
  "data-slot": _ignoredSlot,
  "data-pattern": _ignoredPattern,
  "data-solid": _ignoredSolid,
  "data-unit-cell": _ignoredUnitCell,
  ...props
}: GridCellProps<T>) {
  const { __gridCut, ...restProps } = props as Record<string, unknown>

  const tag = resolveGridCellElement(as)
  const resolvedSolid = resolveGridCellSolid(solid)
  if (
    resolvedSolid !== undefined &&
    (colStart === undefined || rowStart === undefined)
  ) {
    warnGridDev(
      '`GridCell` with `solid` requires both `colStart` and `rowStart` (pass `"auto"` to defer clipping). Preserving placement without clipping.',
    )
  }

  const resolvedColStart = resolveScalarStart(colStart, "colStart")
  const resolvedRowStart = resolveScalarStart(rowStart, "rowStart")
  const resolvedColSpan = resolveScalarSpan(colSpan, "colSpan")
  const resolvedRowSpan = resolveScalarSpan(rowSpan, "rowSpan")
  const resolvedPattern = resolveGridCellPattern(pattern)
  const verifiedCut = isGridCellCutAssignment(__gridCut) ? __gridCut : undefined

  const placementVars: GridCellCssVars = {}
  let hasPlacementVars = false

  if (typeof resolvedColStart === "number") {
    placementVars["--_c-start"] = String(resolvedColStart)
    placementVars["--_c-start-num"] = String(resolvedColStart)
    hasPlacementVars = true
  }
  if (resolvedColSpan > 1) {
    placementVars["--_c-span"] = String(resolvedColSpan)
    hasPlacementVars = true
  }
  if (typeof resolvedRowStart === "number") {
    placementVars["--_r-start"] = String(resolvedRowStart)
    hasPlacementVars = true
  }
  if (resolvedRowSpan > 1) {
    placementVars["--_r-span"] = String(resolvedRowSpan)
    hasPlacementVars = true
  }
  if (verifiedCut?.verticalAnchor !== undefined) {
    placementVars["--_cut-v"] = verifiedCut.verticalAnchor
    hasPlacementVars = true
  }
  if (verifiedCut?.horizontalAnchor !== undefined) {
    placementVars["--_cut-h"] = verifiedCut.horizontalAnchor
    hasPlacementVars = true
  }

  const mergedStyle = hasPlacementVars
    ? style
      ? { ...placementVars, ...style }
      : placementVars
    : style

  const buttonDefaults =
    tag === "button" && restProps.type === undefined ? { type: "button" } : {}

  return createElement(tag, {
    ...restProps,
    ...buttonDefaults,
    ...(mergedStyle !== undefined ? { style: mergedStyle } : {}),
    "data-slot": "grid-cell",
    ...(verifiedCut !== undefined
      ? { "data-solid": verifiedCut.solidAttr }
      : {}),
    ...(resolvedPattern !== undefined
      ? { "data-pattern": resolvedPattern }
      : {}),
  })
}
