import {
  cloneElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react"
import { cn } from "cn"

import {
  getModeBreakpointKeys,
  resolveCascadeAtTier,
  resolveResponsiveSpan,
  resolveResponsiveStart,
  type GridResponsiveMode,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
import type { GridClippingPlan } from "@/components/ui/shadcn-extended/grid-clipping"
import type {
  GridCutCandidate,
  GridResponsiveCellDescriptor,
} from "@/components/ui/shadcn-extended/grid-geometry"
import {
  GridMark,
  collectGridMark,
  bindGridMark,
  type CollectedMark,
  type PreparedGridMarks,
} from "@/components/ui/shadcn-extended/grid-marks"
import { GridCell } from "@/components/ui/shadcn-extended/grid-parts"
import {
  GRID_DECORATION_MARKER,
  resolveGridCellSolid,
  type GridStartValue,
} from "@/components/ui/shadcn-extended/grid-types"

const CLIENT_REFERENCE_SYMBOL = Symbol.for("react.client.reference")

export interface GridDeclarationSummary {
  readonly cells: readonly GridResponsiveCellDescriptor[]
  readonly cutCandidates: readonly GridCutCandidate[]
  readonly declaredModeTiers: readonly string[]
  readonly maxCols: number
  readonly hasContainerQueries: boolean
  readonly hasOutOfRangeStart: boolean
  readonly hasOpaqueChildren: boolean
  readonly hasConditionalCells: boolean
  readonly decorationCount: number
  readonly textCount: number
}

const STATIC_UNIT_CELL: GridResponsiveCellDescriptor = {
  colStart: { base: "auto", tiers: {}, tierKeys: [], isResponsive: false },
  rowStart: { base: "auto", tiers: {}, tierKeys: [], isResponsive: false },
  colSpan: { base: 1, tiers: {}, tierKeys: [], isResponsive: false },
  rowSpan: { base: 1, tiers: {}, tierKeys: [], isResponsive: false },
  isDirectCell: false,
}

/**
 * Flight-safe detector for non-flow Grid decorative children (such as
 * `GridIntersections` or `GridMark`) without reverse-importing detector code.
 */
export function isGridDecorationElement(element: ReactElement): boolean {
  const { type } = element
  if (
    (typeof type === "function" || typeof type === "object") &&
    type !== null
  ) {
    const ref = type as unknown as Record<string | symbol, unknown>
    if (
      Object.getOwnPropertyDescriptor(ref, "$$typeof")?.value ===
      CLIENT_REFERENCE_SYMBOL
    ) {
      const id = Object.getOwnPropertyDescriptor(ref, "$$id")?.value
      return typeof id === "string" && id.endsWith("#GridIntersections")
    }
    if (typeof type === "function") {
      return (
        Object.getOwnPropertyDescriptor(ref, GRID_DECORATION_MARKER)?.value ===
        true
      )
    }
  }
  return false
}

/**
 * Collect direct declarations through arrays and fragments. An opaque
 * component is one estimate slot, but its rendered cell count is unknown.
 */
export function collectGridDeclarations(
  children: ReactNode,
  mode: GridResponsiveMode,
  resolvedColumns: ResolvedResponsive<number>,
  resolvedRows: ResolvedResponsive<number | undefined>,
): GridDeclarationSummary {
  const cells: GridResponsiveCellDescriptor[] = []
  const cutCandidates: GridCutCandidate[] = []
  const modeTierSet = new Set<string>()
  let directCellIndex = 0
  let hasOpaqueChildren = false
  let hasConditionalCells = false
  let decorationCount = 0
  let textCount = 0

  for (let i = 0; i < resolvedColumns.tierKeys.length; i += 1) {
    modeTierSet.add(resolvedColumns.tierKeys[i]!)
  }
  for (let i = 0; i < resolvedRows.tierKeys.length; i += 1) {
    modeTierSet.add(resolvedRows.tierKeys[i]!)
  }

  const addModeKeys = (resolved: ResolvedResponsive<unknown>): void => {
    for (let i = 0; i < resolved.tierKeys.length; i += 1) {
      modeTierSet.add(resolved.tierKeys[i]!)
    }
  }

  const visit = (node: ReactNode): void => {
    if (node === null || node === undefined || typeof node === "boolean") {
      return
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) {
        visit(node[i])
      }
      return
    }
    if (
      typeof node === "string" ||
      typeof node === "number" ||
      typeof node === "bigint"
    ) {
      if (typeof node !== "string" || node.trim().length > 0) {
        cells.push(STATIC_UNIT_CELL)
        textCount += 1
      }
      return
    }
    if (!isValidElement(node)) {
      hasOpaqueChildren = true
      cells.push(STATIC_UNIT_CELL)
      return
    }
    if (node.type === Fragment) {
      const props = node.props as { readonly children?: ReactNode }
      visit(props.children)
      return
    }
    if (isGridDecorationElement(node)) {
      decorationCount += 1
      return
    }
    const { className, hidden, style } = node.props as {
      className?: string
      hidden?: boolean
      style?: { display?: string }
    }
    hasConditionalCells ||= !!(hidden || className || style?.display)
    if (node.type === GridCell) {
      const cellIndex = directCellIndex
      directCellIndex += 1
      const props = node.props as {
        readonly colStart?: unknown
        readonly rowStart?: unknown
        readonly colSpan?: unknown
        readonly rowSpan?: unknown
        readonly solid?: unknown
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
      const colSpan = resolveResponsiveSpan(
        props.colSpan,
        "colSpan",
        [mode],
        true,
      )
      const rowSpan = resolveResponsiveSpan(
        props.rowSpan,
        "rowSpan",
        [mode],
        true,
      )
      addModeKeys(colStart)
      addModeKeys(rowStart)
      addModeKeys(colSpan)
      addModeKeys(rowSpan)
      const cell: GridResponsiveCellDescriptor = {
        colStart,
        rowStart,
        colSpan,
        rowSpan,
        isDirectCell: true,
        hidden: !!hidden || style?.display === "none",
      }
      cells.push(cell)
      const resolvedSolid = resolveGridCellSolid(props.solid)
      if (resolvedSolid !== undefined) {
        cutCandidates.push({
          cellIndex,
          solid: resolvedSolid,
          missingStart:
            props.colStart === undefined || props.rowStart === undefined,
          cell,
        })
      }
      return
    }
    if (typeof node.type !== "string") {
      hasOpaqueChildren = true
    }
    cells.push(STATIC_UNIT_CELL)
  }

  visit(children)

  const orderedModeKeys = getModeBreakpointKeys(mode)
  const declaredModeTiers =
    modeTierSet.size > 0
      ? orderedModeKeys.filter((key) => modeTierSet.has(key))
      : []

  const allTiers: readonly string[] = ["base", ...declaredModeTiers]
  let maxCols = resolvedColumns.base
  let hasOutOfRangeStart = false

  for (let t = 0; t < allTiers.length; t += 1) {
    const tier = allTiers[t]!
    const colsAtTier = resolveCascadeAtTier(
      resolvedColumns,
      tier,
      orderedModeKeys,
    )
    if (colsAtTier > maxCols) {
      maxCols = colsAtTier
    }
    if (!hasOutOfRangeStart) {
      for (let i = 0; i < cells.length; i += 1) {
        const cell = cells[i]!
        if (!cell.isDirectCell) continue
        const cs = resolveCascadeAtTier(cell.colStart, tier, orderedModeKeys)
        if (typeof cs === "number" && cs > colsAtTier) {
          hasOutOfRangeStart = true
          break
        }
      }
    }
  }

  const hasContainerQueries =
    mode === "container" && declaredModeTiers.length > 0

  return {
    cells,
    cutCandidates,
    declaredModeTiers,
    maxCols,
    hasContainerQueries,
    hasOutOfRangeStart,
    hasOpaqueChildren,
    hasConditionalCells,
    decorationCount,
    textCount,
  }
}

// React treats multiple arguments as static siblings, which avoids false key
// warnings on cloned JSX. Spreading a singleton instead drops an array level.
export function hasGridSiblings(
  children: ReactNode,
): children is [ReactNode, ReactNode, ...ReactNode[]] {
  return Array.isArray(children) && children.length > 1
}

/**
 * Tree-preserving recursive mapper that never flattens arrays or keyed
 * `Fragment`s and preserves exact object references for unchanged branches.
 */
export function mapDirectTree(
  node: ReactNode,
  transform: (element: ReactElement) => ReactElement,
): ReactNode {
  if (node === null || node === undefined || typeof node === "boolean") {
    return node
  }
  if (Array.isArray(node)) {
    let mapped: ReactNode[] | undefined
    for (let i = 0; i < node.length; i += 1) {
      const orig = node[i]
      const next = mapDirectTree(orig, transform)
      if (next !== orig) {
        mapped ??= node.slice()
        mapped[i] = next
      }
    }
    return mapped ?? node
  }
  if (!isValidElement(node)) {
    return node
  }
  if (node.type === Fragment) {
    const props = node.props as { readonly children?: ReactNode }
    const nextChildren = mapDirectTree(props.children, transform)
    if (nextChildren === props.children) {
      return node
    }
    return hasGridSiblings(nextChildren)
      ? cloneElement(node, undefined, ...nextChildren)
      : cloneElement(node, undefined, nextChildren)
  }
  return transform(node)
}

function releaseInvalidStarts(
  element: ReactElement,
  { colStart, rowStart }: GridResponsiveCellDescriptor,
  resolvedColumns: ResolvedResponsive<number>,
  orderedModeKeys: readonly string[],
) {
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

  if (!hasOutOfRange) return
  const props = element.props as {
    readonly colStart?: unknown
    readonly rowStart?: unknown
  }
  // Emit any dev warnings for invalid entries in colStart/rowStart once before
  // substituting clean released values on the cloned element.
  resolveResponsiveStart(props.colStart, "colStart", ["container", "viewport"])
  resolveResponsiveStart(props.rowStart, "rowStart", ["container", "viewport"])

  const releasedColumn = allOutOfRange ? "auto" : effColByTier
  // An omitted row is already automatic. Keep it omitted so GridCell can
  // distinguish a missing solid start from an explicit opt-out.
  if (props.rowStart === undefined) return { colStart: releasedColumn }
  return {
    colStart: releasedColumn,
    rowStart: allOutOfRange ? "auto" : effRowByTier,
  }
}

export function collectDirectGridMarks(
  children: ReactNode,
  mode: GridResponsiveMode,
) {
  const marks: CollectedMark[] = []
  mapDirectTree(children, (node) => {
    if (node.type === GridMark) marks.push(collectGridMark(node, mode))
    return node
  })
  return marks
}

interface GridApplication {
  children: ReactNode
  declarations: GridDeclarationSummary
  resolvedColumns: ResolvedResponsive<number>
  orderedModeKeys: readonly string[]
  protectCells: boolean
  clippingPlan: GridClippingPlan
  bindings: PreparedGridMarks["bindings"]
}

export function applyGridDeclarations({
  children,
  declarations,
  resolvedColumns,
  orderedModeKeys,
  protectCells,
  clippingPlan,
  bindings,
}: GridApplication) {
  const updatePlacement =
    declarations.hasOutOfRangeStart || clippingPlan.hasAnyCut
  let cellsProcessedChildren = children
  if (updatePlacement || protectCells) {
    let directCellIndex = 0
    let descriptorIndex = 0
    cellsProcessedChildren = mapDirectTree(children, (el) => {
      if (el.type !== GridCell) return el
      const assignment = clippingPlan.cellAssignments.get(directCellIndex++)
      let placement
      if (declarations.hasOutOfRangeStart) {
        // Only the geometry list counts text, ordinary elements and opaque groups.
        while (!declarations.cells[descriptorIndex].isDirectCell)
          descriptorIndex++
        placement = releaseInvalidStarts(
          el,
          declarations.cells[descriptorIndex++],
          resolvedColumns,
          orderedModeKeys,
        )
      }
      if (!placement && !assignment && !protectCells) return el
      const updates: Record<string, unknown> = { ...placement }
      if (assignment) updates.__gridCut = assignment
      // Only cells hidden inside an opaque group can supply the fallback
      // row anchors. Direct declarations keep their own pseudo-elements.
      if (protectCells) {
        const { className } = el.props as { className?: string }
        updates.className = cn(className, "_grid-direct")
      }
      return cloneElement(el, updates)
    })
  }

  let markIndex = 0
  return bindings.length > 0
    ? mapDirectTree(cellsProcessedChildren, (el) => {
        if (el.type !== GridMark) return el
        const binding = bindings[markIndex++]
        return binding ? bindGridMark(el, binding) : el
      })
    : cellsProcessedChildren
}
