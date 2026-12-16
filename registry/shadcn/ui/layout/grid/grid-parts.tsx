import {
  cloneElement,
  createElement,
  type CSSProperties,
  type ReactElement,
} from "react"
import { cn } from "cn"

import type { GridResponsiveMode } from "@/components/ui/shadcn-extended/grid-breakpoints"
import type { GridCellCutAssignment } from "@/components/ui/shadcn-extended/grid-clipping"
import {
  advanceCascade,
  getBreakpointEntry,
  getModeBreakpointKeys,
  resolveResponsiveSpan,
  resolveResponsiveStart,
  type GridStartValue,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-responsive"
import {
  isFinitePositiveInt,
  resolveGridCellElement,
  resolveGridCellPattern,
  resolveGridCellSolid,
  warnGridDev,
  type GridCellElement,
  type GridCellProps,
} from "@/components/ui/shadcn-extended/grid-types"

declare const process: { readonly env: { readonly NODE_ENV?: string } }

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

const ALL_MODES: readonly GridResponsiveMode[] = ["container", "viewport"]

export interface GridCellBinding {
  readonly mode: GridResponsiveMode
  readonly cut?: GridCellCutAssignment | undefined
  readonly protectDirect?: boolean | undefined
  readonly colStart?: ResolvedResponsive<GridStartValue> | undefined
  readonly rowStart?: ResolvedResponsive<GridStartValue> | undefined
}

const INTERNAL_CELL_BINDING_PROP = "__gridCellBinding"
const VALID_CELL_BINDINGS = new WeakSet<object>()

function isValidCellBinding(value: unknown): value is GridCellBinding {
  return (
    typeof value === "object" &&
    value !== null &&
    VALID_CELL_BINDINGS.has(value)
  )
}

export function bindGridCell(
  element: ReactElement,
  binding: GridCellBinding,
): ReactElement {
  VALID_CELL_BINDINGS.add(binding)
  const updates: Record<string, unknown> = {
    [INTERNAL_CELL_BINDING_PROP]: binding,
  }
  return cloneElement(element, updates)
}

function warnReleasedStart(value: unknown, propName: "colStart" | "rowStart") {
  if (
    isDevEnvironment() &&
    value !== undefined &&
    value !== "auto" &&
    !isFinitePositiveInt(value)
  ) {
    resolveResponsiveStart(value, propName)
  }
}

type GridCellCssVars = CSSProperties & Record<`--_${string}`, string>

const PLACEMENT_VARS = {
  colStart: "--_cs",
  colSpan: "--_cp",
  rowStart: "--_rs",
  rowSpan: "--_rp",
} as const

function applyResponsivePlacement(
  slot: keyof typeof PLACEMENT_VARS,
  resolved: ResolvedResponsive<GridStartValue>,
  modes: readonly GridResponsiveMode[],
  vars: GridCellCssVars,
  classes: string[],
) {
  const prefix = PLACEMENT_VARS[slot]
  vars[`${prefix}-base`] = String(resolved.base)
  if (slot === "colStart")
    vars["--_csn-base"] = resolved.base === "auto" ? "1" : String(resolved.base)

  for (const tier of resolved.tierKeys) {
    const value = resolved.tiers[tier]
    vars[`${prefix}-${tier}`] = String(value)
    if (slot === "colStart")
      vars[`--_csn-${tier}`] = value === "auto" ? "1" : String(value)
    for (const mode of modes) {
      const entry = getBreakpointEntry(mode, tier)
      if (entry) classes.push(entry[slot])
    }
  }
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
  const {
    [INTERNAL_CELL_BINDING_PROP]: rawBinding,
    __gridCut: _ignoredLegacyCut,
    ...restProps
  } = props as Record<string, unknown>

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

  const binding = isValidCellBinding(rawBinding) ? rawBinding : undefined
  const resolvedColStart =
    binding?.colStart ?? resolveResponsiveStart(colStart, "colStart")
  const resolvedRowStart =
    binding?.rowStart ?? resolveResponsiveStart(rowStart, "rowStart")
  if (binding?.colStart !== undefined) warnReleasedStart(colStart, "colStart")
  if (binding?.rowStart !== undefined) warnReleasedStart(rowStart, "rowStart")
  const resolvedColSpan = resolveResponsiveSpan(colSpan, "colSpan")
  const resolvedRowSpan = resolveResponsiveSpan(rowSpan, "rowSpan")
  const resolvedPattern = resolveGridCellPattern(pattern)
  const cut = binding?.cut

  // A verified Grid binding tells the cell which query mode its grid uses.
  const modes = binding ? [binding.mode] : ALL_MODES
  const placementVars: GridCellCssVars = {}
  const responsiveClasses: string[] = []
  let hasPlacementVars = false

  if (resolvedColStart.isResponsive) {
    applyResponsivePlacement(
      "colStart",
      resolvedColStart,
      modes,
      placementVars,
      responsiveClasses,
    )
    hasPlacementVars = true
  } else if (typeof resolvedColStart.base === "number") {
    placementVars["--_c-start"] = String(resolvedColStart.base)
    placementVars["--_c-start-num"] = String(resolvedColStart.base)
    hasPlacementVars = true
  }

  if (resolvedColSpan.isResponsive) {
    applyResponsivePlacement(
      "colSpan",
      resolvedColSpan,
      modes,
      placementVars,
      responsiveClasses,
    )
    hasPlacementVars = true
  } else if (resolvedColSpan.base > 1) {
    placementVars["--_c-span"] = String(resolvedColSpan.base)
    hasPlacementVars = true
  }

  if (resolvedRowStart.isResponsive) {
    applyResponsivePlacement(
      "rowStart",
      resolvedRowStart,
      modes,
      placementVars,
      responsiveClasses,
    )
    hasPlacementVars = true
  } else if (typeof resolvedRowStart.base === "number") {
    placementVars["--_r-start"] = String(resolvedRowStart.base)
    hasPlacementVars = true
  }

  if (resolvedRowSpan.isResponsive) {
    applyResponsivePlacement(
      "rowSpan",
      resolvedRowSpan,
      modes,
      placementVars,
      responsiveClasses,
    )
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
    const entries: {
      mode: GridResponsiveMode
      tier: string
      isUnit: boolean
    }[] = []
    let unitChanges = false
    for (const mode of modes) {
      let columns = resolvedColSpan.base
      let rows = resolvedRowSpan.base
      for (const tier of getModeBreakpointKeys(mode)) {
        if (
          !Object.hasOwn(resolvedColSpan.tiers, tier) &&
          !Object.hasOwn(resolvedRowSpan.tiers, tier)
        )
          continue
        columns = advanceCascade(resolvedColSpan, tier, columns)
        rows = advanceCascade(resolvedRowSpan, tier, rows)
        const isUnit = columns === 1 && rows === 1
        if (isUnit !== baseIsUnit) unitChanges = true
        entries.push({ mode, tier, isUnit })
      }
    }

    if (unitChanges) {
      placementVars["--_sqa-base"] = baseIsUnit ? "1" : "auto"
      for (const { mode, tier, isUnit } of entries) {
        const suffix = mode === "container" ? "cq" : "vp"
        placementVars[`--_sqa-${suffix}-${tier}`] = isUnit ? "1" : "auto"
        const bp = getBreakpointEntry(mode, tier)
        if (bp !== undefined) {
          responsiveClasses.push(bp.unitCell)
        }
      }
      hasPlacementVars = true
    } else if (!baseIsUnit) {
      placementVars["--_sq-a"] = "auto"
      hasPlacementVars = true
    }
  }
  if (cut !== undefined) {
    Object.assign(placementVars, cut.vars)
    if (cut.classes.length > 0) {
      responsiveClasses.push(...cut.classes)
    }
    hasPlacementVars = true
  }

  const mergedStyle = hasPlacementVars
    ? style
      ? { ...placementVars, ...style }
      : placementVars
    : style

  const directClass = binding?.protectDirect ? "_grid-direct" : undefined
  const mergedClassName =
    responsiveClasses.length > 0 || directClass !== undefined
      ? cn(responsiveClasses, className, directClass)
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
    ...(cut !== undefined ? { "data-solid": cut.solidAttr } : {}),
    ...(resolvedPattern !== undefined
      ? { "data-pattern": resolvedPattern }
      : {}),
  })
}
