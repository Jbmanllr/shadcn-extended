import {
  cloneElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react"

import type { GridResponsiveMode } from "@/components/ui/shadcn-extended/grid-breakpoints"
import type {
  GridClippingPlan,
  GridCutCandidate,
} from "@/components/ui/shadcn-extended/grid-clipping"
import {
  isColStartOutOfRange,
  type GridResponsiveCellDescriptor,
} from "@/components/ui/shadcn-extended/grid-geometry"
import {
  bindGridMark,
  createGridMarkCollector,
  EMPTY_COLLECTED_MARKS,
  GRID_DECORATION_MARKER,
  GridMark,
  type GridCollectedMarks,
  type GridMarkCollector,
  type PreparedGridMarks,
} from "@/components/ui/shadcn-extended/grid-marks"
import {
  bindGridCell,
  GridCell,
  resolveGridCellSolid,
} from "@/components/ui/shadcn-extended/grid-parts"
import {
  advanceCascade,
  AUTO_START,
  getModeBreakpointKeys,
  resolveResponsiveSpan,
  resolveResponsiveStart,
  UNIT_SPAN,
  type GridStartValue,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-responsive"

const CLIENT_REFERENCE_SYMBOL = Symbol.for("react.client.reference")

export interface GridDeclarationSummary {
  readonly marks: GridCollectedMarks
  readonly directCellCount: number
  readonly cells: readonly GridResponsiveCellDescriptor[]
  readonly cutCandidates: readonly GridCutCandidate[]
  readonly tiers: readonly string[]
  readonly colsByTier: readonly number[]
  readonly maxCols: number
  readonly hasContainerQueries: boolean
  readonly hasOutOfRangeStart: boolean
  readonly hasOpaqueChildren: boolean
  readonly hasConditionalCells: boolean
  readonly decorationCount: number
  readonly hasExternalDecorations: boolean
  readonly textCount: number
}

const BASE_TIERS = ["base"] as const

const WHITESPACE_CHAR_RE = /\s/
const FLOW_REMOVAL_UTILITY_RE = /^(?:hidden|contents|sr-only|absolute|fixed)$/
const FLOW_REMOVAL_ARBITRARY_RE = /^\[(?:display|position):/
const MIN_FLOW_REMOVAL_UTILITY_LENGTH = 5

function isWhitespaceCode(code: number): boolean {
  return (
    code === 32 ||
    (code >= 9 && code <= 13) ||
    (code >= 0xa0 && WHITESPACE_CHAR_RE.test(String.fromCharCode(code)))
  )
}

function isFlowRemovalToken(
  className: string,
  start: number,
  end: number,
): boolean {
  let bracketDepth = 0
  let lastVariantColon = -1
  for (let i = start; i < end; i += 1) {
    const code = className.charCodeAt(i)
    if (code === 91) {
      bracketDepth += 1
    } else if (code === 93) {
      if (bracketDepth > 0) bracketDepth -= 1
    } else if (code === 58 && bracketDepth === 0) {
      lastVariantColon = i
    }
  }
  let baseStart = lastVariantColon >= 0 ? lastVariantColon + 1 : start
  let baseEnd = end
  if (baseStart < baseEnd && className.charCodeAt(baseStart) === 33) {
    baseStart += 1
  }
  if (baseStart < baseEnd && className.charCodeAt(baseEnd - 1) === 33) {
    baseEnd -= 1
  }
  if (baseEnd - baseStart < MIN_FLOW_REMOVAL_UTILITY_LENGTH) {
    return false
  }
  const base = className.slice(baseStart, baseEnd)
  return (
    FLOW_REMOVAL_UTILITY_RE.test(base) || FLOW_REMOVAL_ARBITRARY_RE.test(base)
  )
}

function hasFlowRemovalClass(className: string): boolean {
  const len = className.length
  let i = 0
  while (i < len) {
    while (i < len && isWhitespaceCode(className.charCodeAt(i))) {
      i += 1
    }
    if (i >= len) break
    const start = i
    while (i < len && !isWhitespaceCode(className.charCodeAt(i))) {
      i += 1
    }
    if (isFlowRemovalToken(className, start, i)) {
      return true
    }
  }
  return false
}

function normalizeStyleKeyword(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim().toLowerCase() : undefined
}

function isDisplayNoneStyle(style: unknown): boolean {
  return (
    typeof style === "object" &&
    style !== null &&
    normalizeStyleKeyword((style as { readonly display?: unknown }).display) ===
      "none"
  )
}

function isFlowRemovalStyleValue(
  value: unknown,
  first: string,
  second: string,
): boolean {
  const normalized = normalizeStyleKeyword(value)
  return (
    normalized !== undefined &&
    (normalized === first ||
      normalized === second ||
      normalized.includes("var("))
  )
}

function hasConditionalCellProps(
  hidden: unknown,
  className: unknown,
  style: unknown,
): boolean {
  if (hidden) return true
  if (typeof style === "object" && style !== null) {
    const { display, position } = style as {
      readonly display?: unknown
      readonly position?: unknown
    }
    if (
      isFlowRemovalStyleValue(display, "none", "contents") ||
      isFlowRemovalStyleValue(position, "absolute", "fixed")
    ) {
      return true
    }
  }
  return typeof className === "string" && hasFlowRemovalClass(className)
}

const STATIC_UNIT_CELL: GridResponsiveCellDescriptor = {
  colStart: AUTO_START,
  rowStart: AUTO_START,
  colSpan: UNIT_SPAN,
  rowSpan: UNIT_SPAN,
  isDirectCell: false,
}

/**
 * Flight-safe detector for non-flow Grid decorative children (such as
 * `GridIntersections` or `GridMark`) without reverse-importing detector code.
 */
function isGridDecorationElement(element: ReactElement): boolean {
  const { type } = element
  if (
    (typeof type === "function" || typeof type === "object") &&
    type !== null
  ) {
    if (
      Object.getOwnPropertyDescriptor(type, "$$typeof")?.value ===
      CLIENT_REFERENCE_SYMBOL
    ) {
      const id = Object.getOwnPropertyDescriptor(type, "$$id")?.value
      return typeof id === "string" && id.endsWith("#GridIntersections")
    }
    if (typeof type === "function") {
      return (
        Object.getOwnPropertyDescriptor(type, GRID_DECORATION_MARKER)?.value ===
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
  let markCollector: GridMarkCollector | undefined
  const cells: GridResponsiveCellDescriptor[] = []
  const cutCandidates: GridCutCandidate[] = []
  const modeTierSet = new Set<string>()
  let directCellIndex = 0
  let hasOpaqueChildren = false
  let hasConditionalCells = false
  let decorationCount = 0
  let hasExternalDecorations = false
  let textCount = 0

  const addModeKeys = (resolved: ResolvedResponsive<unknown>): void => {
    for (let i = 0; i < resolved.tierKeys.length; i += 1) {
      modeTierSet.add(resolved.tierKeys[i]!)
    }
  }

  addModeKeys(resolvedColumns)
  addModeKeys(resolvedRows)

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
    if (!isValidElement<{ readonly children?: ReactNode }>(node)) {
      hasOpaqueChildren = true
      cells.push(STATIC_UNIT_CELL)
      return
    }
    if (node.type === Fragment) {
      visit(node.props.children)
      return
    }
    if (isGridDecorationElement(node)) {
      decorationCount += 1
      if (node.type === GridMark) {
        markCollector ??= createGridMarkCollector(mode)
        markCollector.add(node)
      } else {
        hasExternalDecorations = true
      }
      return
    }
    const { className, hidden, style } = node.props as {
      readonly className?: unknown
      readonly hidden?: unknown
      readonly style?: {
        readonly display?: unknown
        readonly position?: unknown
      }
    }
    if (!hasConditionalCells) {
      hasConditionalCells = hasConditionalCellProps(hidden, className, style)
    }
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
        mode,
        true,
      )
      const rowStart = resolveResponsiveStart(
        props.rowStart,
        "rowStart",
        mode,
        true,
      )
      const colSpan = resolveResponsiveSpan(
        props.colSpan,
        "colSpan",
        mode,
        true,
      )
      const rowSpan = resolveResponsiveSpan(
        props.rowSpan,
        "rowSpan",
        mode,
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
        hidden: Boolean(hidden) || isDisplayNoneStyle(style),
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
  // Placement, row estimates and clipping use the same layout tiers.
  // Breakpoints used only by marks never enter this set.
  const tiers = modeTierSet.size
    ? ["base", ...orderedModeKeys.filter((key) => modeTierSet.has(key))]
    : BASE_TIERS

  const colsByTier = new Array<number>(tiers.length)
  let colsAtTier = resolvedColumns.base
  let maxCols = colsAtTier
  colsByTier[0] = colsAtTier
  for (let t = 1; t < tiers.length; t += 1) {
    colsAtTier = advanceCascade(resolvedColumns, tiers[t]!, colsAtTier)
    colsByTier[t] = colsAtTier
    if (colsAtTier > maxCols) {
      maxCols = colsAtTier
    }
  }

  let hasOutOfRangeStart = false
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]!
    if (!cell.isDirectCell) continue
    const { colStart } = cell
    if (!colStart.isResponsive && colStart.base === "auto") continue
    let cs = colStart.base
    if (isColStartOutOfRange(cs, colsByTier[0]!)) {
      hasOutOfRangeStart = true
      break
    }
    for (let t = 1; t < tiers.length; t += 1) {
      if (colStart.isResponsive) {
        cs = advanceCascade(colStart, tiers[t]!, cs)
      }
      if (isColStartOutOfRange(cs, colsByTier[t]!)) {
        hasOutOfRangeStart = true
        break
      }
    }
    if (hasOutOfRangeStart) break
  }

  const hasContainerQueries = mode === "container" && tiers.length > 1

  const marks = markCollector ? markCollector.finish() : EMPTY_COLLECTED_MARKS

  return {
    marks,
    directCellCount: directCellIndex,
    cells,
    cutCandidates,
    tiers,
    colsByTier,
    maxCols,
    hasContainerQueries,
    hasOutOfRangeStart,
    hasOpaqueChildren,
    hasConditionalCells,
    decorationCount,
    hasExternalDecorations,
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
function mapDirectTree(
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
  if (!isValidElement<{ readonly children?: ReactNode }>(node)) {
    return node
  }
  if (node.type === Fragment) {
    const nextChildren = mapDirectTree(node.props.children, transform)
    if (nextChildren === node.props.children) {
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
  tiers: readonly string[],
  colsByTier: readonly number[],
):
  | {
      readonly colStart: ResolvedResponsive<GridStartValue>
      readonly rowStart?: ResolvedResponsive<GridStartValue> | undefined
    }
  | undefined {
  if (!colStart.isResponsive && colStart.base === "auto") return undefined

  let hasOutOfRange = false
  let colAllAuto = true
  let rowAllAuto = true
  let colBase: GridStartValue = "auto"
  let rowBase: GridStartValue = "auto"
  const colTiers: Record<string, GridStartValue> = {}
  const rowTiers: Record<string, GridStartValue> = {}
  const tierKeys: string[] = []

  let rawCol = colStart.base
  let rawRow = rowStart.base
  for (let t = 0; t < tiers.length; t += 1) {
    const tier = tiers[t]!
    // A sibling's placement must not introduce a breakpoint on this cell.
    if (t > 0) {
      if (
        !Object.hasOwn(resolvedColumns.tiers, tier) &&
        !Object.hasOwn(colStart.tiers, tier) &&
        !Object.hasOwn(rowStart.tiers, tier)
      )
        continue
      rawCol = advanceCascade(colStart, tier, rawCol)
      rawRow = advanceCascade(rowStart, tier, rawRow)
    }
    let effCol: GridStartValue
    let effRow: GridStartValue
    if (isColStartOutOfRange(rawCol, colsByTier[t]!)) {
      hasOutOfRange = true
      effCol = "auto"
      effRow = "auto"
    } else {
      effCol = rawCol
      effRow = rawRow
      if (effCol !== "auto") colAllAuto = false
      if (effRow !== "auto") rowAllAuto = false
    }
    if (tier === "base") {
      colBase = effCol
      rowBase = effRow
    } else {
      colTiers[tier] = effCol
      rowTiers[tier] = effRow
      tierKeys.push(tier)
    }
  }

  if (!hasOutOfRange) return undefined

  const releasedColStart: ResolvedResponsive<GridStartValue> = colAllAuto
    ? AUTO_START
    : {
        base: colBase,
        tiers: colTiers,
        tierKeys,
        isResponsive: tierKeys.length > 0,
      }

  const props = element.props as {
    readonly rowStart?: unknown
  }
  // An omitted row stays omitted so GridCell distinguishes a missing solid
  // start from an explicit "auto" opt-out.
  if (props.rowStart === undefined) return { colStart: releasedColStart }

  const releasedRowStart: ResolvedResponsive<GridStartValue> = rowAllAuto
    ? AUTO_START
    : {
        base: rowBase,
        tiers: rowTiers,
        tierKeys,
        isResponsive: tierKeys.length > 0,
      }

  return {
    colStart: releasedColStart,
    rowStart: releasedRowStart,
  }
}

interface GridApplication {
  children: ReactNode
  declarations: GridDeclarationSummary
  mode: GridResponsiveMode
  resolvedColumns: ResolvedResponsive<number>
  protectCells: boolean
  clippingPlan: GridClippingPlan
  bindings: PreparedGridMarks["bindings"]
}

export function applyGridDeclarations({
  children,
  declarations,
  mode,
  resolvedColumns,
  protectCells,
  clippingPlan,
  bindings,
}: GridApplication) {
  const updateCells =
    declarations.hasOutOfRangeStart || clippingPlan.hasAnyCut || protectCells
  if (!updateCells && bindings.length === 0) return children

  let directCellIndex = 0
  let descriptorIndex = 0
  let markIndex = 0
  return mapDirectTree(children, (el) => {
    if (el.type === GridMark) {
      // Invalid and unbound marks still occupy a slot in the sparse plan.
      const binding = bindings[markIndex++]
      return binding ? bindGridMark(el, binding) : el
    }
    if (!updateCells || el.type !== GridCell) return el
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
        declarations.tiers,
        declarations.colsByTier,
      )
    }
    if (!placement && !assignment && !protectCells) return el
    return bindGridCell(el, {
      mode,
      ...(assignment ? { cut: assignment } : {}),
      ...(protectCells ? { protectDirect: true } : {}),
      ...placement,
    })
  })
}
