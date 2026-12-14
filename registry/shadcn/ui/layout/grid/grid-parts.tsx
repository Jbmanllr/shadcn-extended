import { createElement, type CSSProperties } from "react"
import { cn } from "cn"

import {
  getBreakpointEntry,
  getModeBreakpointKeys,
  resolveCascadeAtTier,
  resolveResponsiveSpan,
  resolveResponsiveStart,
  type GridResponsiveMode,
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

const ALL_MODES: readonly GridResponsiveMode[] = ["container", "viewport"]

type GridCellCssVars = CSSProperties & Record<`--_${string}`, string>

function appendModeClasses(
  classes: string[],
  tier: string,
  slot: "colStart" | "rowStart" | "colSpan" | "rowSpan",
): void {
  const cq = getBreakpointEntry("container", tier)
  if (cq !== undefined) {
    classes.push(cq[slot])
  }
  const vp = getBreakpointEntry("viewport", tier)
  if (vp !== undefined) {
    classes.push(vp[slot])
  }
}

function applyAxisCutVars(
  axis: "v" | "h",
  mode: GridResponsiveMode,
  tiers: readonly string[],
  anchor: string | undefined,
  inactiveTiers: readonly string[],
  anchorByTier: Readonly<Record<string, string>> | undefined,
  placementVars: GridCellCssVars,
  responsiveClasses: string[],
): boolean {
  if (anchor === undefined) {
    return false
  }
  const isResponsiveCut = inactiveTiers.length > 0 || anchorByTier !== undefined
  if (!isResponsiveCut) {
    placementVars[`--_cut-${axis}`] = anchor
    return true
  }

  const inactiveSet = new Set(inactiveTiers)
  const slot = axis === "v" ? "cutV" : "cutH"
  let prevActive = !inactiveSet.has("base")
  let prevAnchor = prevActive ? (anchorByTier?.base ?? anchor) : "none"

  if (prevActive) {
    placementVars[`--_c${axis}-base`] = prevAnchor
  } else {
    placementVars[`--_c${axis}t-base`] = "none"
  }

  for (let i = 1; i < tiers.length; i += 1) {
    const tier = tiers[i]!
    const isActive = !inactiveSet.has(tier)
    const tierAnchor = isActive ? (anchorByTier?.[tier] ?? anchor) : "none"
    if (isActive === prevActive && tierAnchor === prevAnchor) {
      continue
    }
    placementVars[`--_c${axis}-${tier}`] = tierAnchor
    placementVars[`--_c${axis}t-${tier}`] = isActive ? "initial" : "none"
    const entry = getBreakpointEntry(mode, tier)
    if (entry !== undefined) {
      responsiveClasses.push(entry[slot])
    }
    prevActive = isActive
    prevAnchor = tierAnchor
  }

  return true
}

/**
 * Native CSS Grid cell with polymorphic host selection (`div` default, all 9
 * ADR-0032 structural hosts plus `a` and `button`), optional responsive
 * placement starts and spans, and optional `hatched` / `dotted` CSS background
 * patterns.
 */
export function GridCell<
  M extends GridResponsiveMode = GridResponsiveMode,
  T extends GridCellElement = "div",
>({
  as,
  colStart,
  rowStart,
  colSpan,
  rowSpan,
  solid,
  pattern,
  className,
  style,
  render: _ignoredRender,
  asChild: _ignoredAsChild,
  "data-slot": _ignoredSlot,
  "data-pattern": _ignoredPattern,
  "data-solid": _ignoredSolid,
  "data-unit-cell": _ignoredUnitCell,
  ...props
}: GridCellProps<T, M>) {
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

  const resolvedColStart = resolveResponsiveStart(
    colStart,
    "colStart",
    ALL_MODES,
  )
  const resolvedRowStart = resolveResponsiveStart(
    rowStart,
    "rowStart",
    ALL_MODES,
  )
  const resolvedColSpan = resolveResponsiveSpan(colSpan, "colSpan", ALL_MODES)
  const resolvedRowSpan = resolveResponsiveSpan(rowSpan, "rowSpan", ALL_MODES)
  const resolvedPattern = resolveGridCellPattern(pattern)
  const verifiedCut = isGridCellCutAssignment(__gridCut) ? __gridCut : undefined

  const placementVars: GridCellCssVars = {}
  const responsiveClasses: string[] = []
  let hasPlacementVars = false

  if (resolvedColStart.isResponsive) {
    const baseStart = resolvedColStart.base
    placementVars["--_cs-base"] = String(baseStart)
    placementVars["--_csn-base"] =
      typeof baseStart === "number" ? String(baseStart) : "1"
    for (let i = 0; i < resolvedColStart.tierKeys.length; i += 1) {
      const tier = resolvedColStart.tierKeys[i]!
      const value = resolvedColStart.tiers[tier]!
      placementVars[`--_cs-${tier}`] = String(value)
      placementVars[`--_csn-${tier}`] =
        typeof value === "number" ? String(value) : "1"
      appendModeClasses(responsiveClasses, tier, "colStart")
    }
    hasPlacementVars = true
  } else if (typeof resolvedColStart.base === "number") {
    placementVars["--_c-start"] = String(resolvedColStart.base)
    placementVars["--_c-start-num"] = String(resolvedColStart.base)
    hasPlacementVars = true
  }

  if (resolvedColSpan.isResponsive) {
    placementVars["--_cp-base"] = String(resolvedColSpan.base)
    for (let i = 0; i < resolvedColSpan.tierKeys.length; i += 1) {
      const tier = resolvedColSpan.tierKeys[i]!
      placementVars[`--_cp-${tier}`] = String(resolvedColSpan.tiers[tier]!)
      appendModeClasses(responsiveClasses, tier, "colSpan")
    }
    hasPlacementVars = true
  } else if (resolvedColSpan.base > 1) {
    placementVars["--_c-span"] = String(resolvedColSpan.base)
    hasPlacementVars = true
  }

  if (resolvedRowStart.isResponsive) {
    placementVars["--_rs-base"] = String(resolvedRowStart.base)
    for (let i = 0; i < resolvedRowStart.tierKeys.length; i += 1) {
      const tier = resolvedRowStart.tierKeys[i]!
      placementVars[`--_rs-${tier}`] = String(resolvedRowStart.tiers[tier]!)
      appendModeClasses(responsiveClasses, tier, "rowStart")
    }
    hasPlacementVars = true
  } else if (typeof resolvedRowStart.base === "number") {
    placementVars["--_r-start"] = String(resolvedRowStart.base)
    hasPlacementVars = true
  }

  if (resolvedRowSpan.isResponsive) {
    placementVars["--_rp-base"] = String(resolvedRowSpan.base)
    for (let i = 0; i < resolvedRowSpan.tierKeys.length; i += 1) {
      const tier = resolvedRowSpan.tierKeys[i]!
      placementVars[`--_rp-${tier}`] = String(resolvedRowSpan.tiers[tier]!)
      appendModeClasses(responsiveClasses, tier, "rowSpan")
    }
    hasPlacementVars = true
  } else if (resolvedRowSpan.base > 1) {
    placementVars["--_r-span"] = String(resolvedRowSpan.base)
    hasPlacementVars = true
  }

  // Native `.grid-square` Form 1 unit-cell reference (`1` only when declared
  // `colSpan === 1 && rowSpan === 1`; never a clamped multi-span).
  const baseIsUnit = resolvedColSpan.base === 1 && resolvedRowSpan.base === 1
  if (!resolvedColSpan.isResponsive && !resolvedRowSpan.isResponsive) {
    if (!baseIsUnit) {
      placementVars["--_sq-a"] = "auto"
      hasPlacementVars = true
    }
  } else {
    const cqKeys = getModeBreakpointKeys("container")
    const vpKeys = getModeBreakpointKeys("viewport")
    const spanTierSet = new Set<string>([
      ...resolvedColSpan.tierKeys,
      ...resolvedRowSpan.tierKeys,
    ])
    const cqEntries: { readonly tier: string; readonly isUnit: boolean }[] = []
    const vpEntries: { readonly tier: string; readonly isUnit: boolean }[] = []
    let allUnit = baseIsUnit
    let allNonUnit = !baseIsUnit

    for (let i = 0; i < cqKeys.length; i += 1) {
      const tier = cqKeys[i]!
      if (!spanTierSet.has(tier)) continue
      const isUnit =
        resolveCascadeAtTier(resolvedColSpan, tier, cqKeys) === 1 &&
        resolveCascadeAtTier(resolvedRowSpan, tier, cqKeys) === 1
      cqEntries.push({ tier, isUnit })
      if (isUnit) allNonUnit = false
      else allUnit = false
    }
    for (let i = 0; i < vpKeys.length; i += 1) {
      const tier = vpKeys[i]!
      if (!spanTierSet.has(tier)) continue
      const isUnit =
        resolveCascadeAtTier(resolvedColSpan, tier, vpKeys) === 1 &&
        resolveCascadeAtTier(resolvedRowSpan, tier, vpKeys) === 1
      vpEntries.push({ tier, isUnit })
      if (isUnit) allNonUnit = false
      else allUnit = false
    }

    if (allNonUnit) {
      placementVars["--_sq-a"] = "auto"
      hasPlacementVars = true
    } else if (!allUnit) {
      placementVars["--_sqa-base"] = baseIsUnit ? "1" : "auto"
      for (let i = 0; i < cqEntries.length; i += 1) {
        const entry = cqEntries[i]!
        placementVars[`--_sqa-cq-${entry.tier}`] = entry.isUnit ? "1" : "auto"
        const bp = getBreakpointEntry("container", entry.tier)
        if (bp !== undefined) {
          responsiveClasses.push(bp.unitCell)
        }
      }
      for (let i = 0; i < vpEntries.length; i += 1) {
        const entry = vpEntries[i]!
        placementVars[`--_sqa-vp-${entry.tier}`] = entry.isUnit ? "1" : "auto"
        const bp = getBreakpointEntry("viewport", entry.tier)
        if (bp !== undefined) {
          responsiveClasses.push(bp.unitCell)
        }
      }
      hasPlacementVars = true
    }
  }
  if (verifiedCut !== undefined) {
    const hasVerticalCut = applyAxisCutVars(
      "v",
      verifiedCut.mode,
      verifiedCut.tiers,
      verifiedCut.verticalAnchor,
      verifiedCut.verticalInactiveTiers,
      verifiedCut.verticalAnchorByTier,
      placementVars,
      responsiveClasses,
    )
    const hasHorizontalCut = applyAxisCutVars(
      "h",
      verifiedCut.mode,
      verifiedCut.tiers,
      verifiedCut.horizontalAnchor,
      verifiedCut.horizontalInactiveTiers,
      verifiedCut.horizontalAnchorByTier,
      placementVars,
      responsiveClasses,
    )
    if (hasVerticalCut || hasHorizontalCut) {
      hasPlacementVars = true
    }
  }

  const mergedStyle = hasPlacementVars
    ? style
      ? { ...placementVars, ...style }
      : placementVars
    : style

  const mergedClassName =
    responsiveClasses.length > 0
      ? cn(responsiveClasses, className)
      : className
        ? cn(className)
        : undefined
  const buttonDefaults =
    tag === "button" && restProps.type === undefined ? { type: "button" } : {}

  return createElement(tag, {
    ...restProps,
    ...buttonDefaults,
    ...(mergedClassName !== undefined ? { className: mergedClassName } : {}),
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
