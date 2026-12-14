import {
  cloneElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react"

import {
  getModeBreakpointKeys,
  hasModeResponsiveKeys,
  resolveCascadeAtTier,
  resolveResponsiveSpan,
  resolveResponsiveStart,
  type GridResponsiveMode,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
import type { GridCutCandidate } from "@/components/ui/shadcn-extended/grid-clipping"
import {
  GRID_DECORATION_MARKER,
  resolveGridCellSolid,
  type GridStartValue,
} from "@/components/ui/shadcn-extended/grid-types"

const CLIENT_REFERENCE_SYMBOL = Symbol.for("react.client.reference")

export interface GridCellDescriptor {
  readonly colStart: GridStartValue
  readonly rowStart: GridStartValue
  readonly colSpan: number
  readonly rowSpan: number
  readonly isDirectCell: boolean
  readonly outOfRangeColStart: boolean
}

export interface GridResponsiveCellDescriptor {
  readonly colStart: ResolvedResponsive<GridStartValue>
  readonly rowStart: ResolvedResponsive<GridStartValue>
  readonly colSpan: ResolvedResponsive<number>
  readonly rowSpan: ResolvedResponsive<number>
  readonly isDirectCell: boolean
}

export interface GridDeclarationSummary {
  readonly cells: readonly GridResponsiveCellDescriptor[]
  readonly cutCandidates: readonly GridCutCandidate[]
  readonly declaredModeTiers: readonly string[]
  readonly maxCols: number
  readonly hasContainerQueries: boolean
  readonly hasOutOfRangeStart: boolean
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
 * Read-only recursive walk over direct Grid children (arrays and nested
 * `Fragment`s) without calling `React.Children.*` (ADR-0013 compliant).
 * Treats unknown elements and opaque components as 1x1 auto-placed items and
 * skips null/boolean/empty nodes and marked out-of-flow decorations.
 */
export function collectGridDeclarations(
  children: ReactNode,
  mode: GridResponsiveMode,
  resolvedColumns: ResolvedResponsive<number>,
  resolvedRows: ResolvedResponsive<number | undefined>,
  cellComponentType: unknown,
): GridDeclarationSummary {
  const cells: GridResponsiveCellDescriptor[] = []
  const cutCandidates: GridCutCandidate[] = []
  const modeTierSet = new Set<string>()
  let directCellIndex = 0
  let hasDecorationContainerQueries = false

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
    if (typeof node === "string" || typeof node === "number") {
      if (typeof node === "number" || node.trim().length > 0) {
        cells.push(STATIC_UNIT_CELL)
      }
      return
    }
    if (!isValidElement(node)) {
      return
    }
    if (node.type === Fragment) {
      const props = node.props as { readonly children?: ReactNode }
      visit(props.children)
      return
    }
    if (isGridDecorationElement(node)) {
      if (mode === "container" && !hasDecorationContainerQueries) {
        const props = node.props as {
          readonly x?: unknown
          readonly y?: unknown
        }
        if (
          hasModeResponsiveKeys(props.x, "container") ||
          hasModeResponsiveKeys(props.y, "container")
        ) {
          hasDecorationContainerQueries = true
        }
      }
      return
    }
    if (node.type === cellComponentType) {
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
      const resolvedSolid = resolveGridCellSolid(props.solid)
      if (resolvedSolid !== undefined) {
        cutCandidates.push({
          cellIndex,
          solid: resolvedSolid,
          missingStart:
            props.colStart === undefined || props.rowStart === undefined,
          colStart: props.colStart,
          rowStart: props.rowStart,
          colSpan: props.colSpan,
          rowSpan: props.rowSpan,
        })
      }
      cells.push({
        colStart,
        rowStart,
        colSpan,
        rowSpan,
        isDirectCell: true,
      })
      return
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
    mode === "container" &&
    (declaredModeTiers.length > 0 || hasDecorationContainerQueries)

  return {
    cells,
    cutCandidates,
    declaredModeTiers,
    maxCols,
    hasContainerQueries,
    hasOutOfRangeStart,
  }
}

export function resolveCellsAtTier(
  cells: readonly GridResponsiveCellDescriptor[],
  columnsAtTier: number,
  tier: "base" | string,
  orderedModeKeys: readonly string[],
): readonly GridCellDescriptor[] {
  const result = new Array<GridCellDescriptor>(cells.length)
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]!
    if (!cell.isDirectCell) {
      result[i] = {
        colStart: "auto",
        rowStart: "auto",
        colSpan: 1,
        rowSpan: 1,
        isDirectCell: false,
        outOfRangeColStart: false,
      }
      continue
    }
    const rawColStart = resolveCascadeAtTier(
      cell.colStart,
      tier,
      orderedModeKeys,
    )
    const rawRowStart = resolveCascadeAtTier(
      cell.rowStart,
      tier,
      orderedModeKeys,
    )
    const colSpan = resolveCascadeAtTier(cell.colSpan, tier, orderedModeKeys)
    const rowSpan = resolveCascadeAtTier(cell.rowSpan, tier, orderedModeKeys)
    const outOfRange =
      typeof rawColStart === "number" && rawColStart > columnsAtTier
    result[i] = {
      colStart: outOfRange ? "auto" : rawColStart,
      rowStart: outOfRange ? "auto" : rawRowStart,
      colSpan,
      rowSpan,
      isDirectCell: true,
      outOfRangeColStart: outOfRange,
    }
  }
  return result
}

export function buildTierGeometrySignature(
  columns: number,
  explicitRows: number | undefined,
  cells: readonly GridCellDescriptor[],
): string {
  const parts = new Array<string>(cells.length + 1)
  parts[0] = `${columns}:${explicitRows ?? ""}`
  for (let i = 0; i < cells.length; i += 1) {
    const c = cells[i]!
    const effColSpan = clampColSpan(c.colSpan, c.colStart, columns)
    parts[i + 1] = `${c.colStart},${c.rowStart},${effColSpan},${c.rowSpan}`
  }
  return parts.join("|")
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
    let changed = false
    const mapped = new Array<ReactNode>(node.length)
    for (let i = 0; i < node.length; i += 1) {
      const orig = node[i]
      const next = mapDirectTree(orig, transform)
      mapped[i] = next
      if (next !== orig) {
        changed = true
      }
    }
    return changed ? mapped : node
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
    return cloneElement(node, undefined, nextChildren)
  }
  return transform(node)
}

interface PositionedRect {
  readonly colStart: number
  readonly colEnd: number
  readonly rowStart: number
  readonly rowEnd: number
}

function clampColSpan(
  colSpan: number,
  colStart: GridStartValue,
  columns: number,
): number {
  if (typeof colStart === "number") {
    return Math.max(1, Math.min(colSpan, columns - colStart + 1))
  }
  return Math.max(1, Math.min(colSpan, columns))
}

function countUniqueOccupiedSlots(rects: readonly PositionedRect[]): number {
  if (rects.length === 0) return 0
  if (rects.length === 1) {
    const r = rects[0]
    return (r.colEnd - r.colStart) * (r.rowEnd - r.rowStart)
  }
  const byRow = new Map<number, [number, number][]>()
  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i]
    for (let row = rect.rowStart; row < rect.rowEnd; row += 1) {
      let intervals = byRow.get(row)
      if (!intervals) {
        intervals = []
        byRow.set(row, intervals)
      }
      intervals.push([rect.colStart, rect.colEnd])
    }
  }
  let occupied = 0
  for (const intervals of byRow.values()) {
    intervals.sort((a, b) => a[0] - b[0])
    let curStart = intervals[0][0]
    let curEnd = intervals[0][1]
    for (let i = 1; i < intervals.length; i += 1) {
      const [s, e] = intervals[i]
      if (s <= curEnd) {
        if (e > curEnd) curEnd = e
      } else {
        occupied += curEnd - curStart
        curStart = s
        curEnd = e
      }
    }
    occupied += curEnd - curStart
  }
  return occupied
}

function markGridRange(
  occupied: Map<number, Set<number>>,
  rowStart: number,
  rowEnd: number,
  colStart: number,
  colEnd: number,
): void {
  for (let r = rowStart; r < rowEnd; r += 1) {
    let rowSet = occupied.get(r)
    if (!rowSet) {
      rowSet = new Set<number>()
      occupied.set(r, rowSet)
    }
    for (let c = colStart; c < colEnd; c += 1) {
      rowSet.add(c)
    }
  }
}

function isRangeFree(
  occupied: Map<number, Set<number>>,
  rowStart: number,
  rowEnd: number,
  colStart: number,
  colEnd: number,
): boolean {
  for (let r = rowStart; r < rowEnd; r += 1) {
    const rowSet = occupied.get(r)
    if (!rowSet) continue
    for (let c = colStart; c < colEnd; c += 1) {
      if (rowSet.has(c)) return false
    }
  }
  return true
}

/**
 * Computes the horizontal guide row ceiling once per fixed Grid render.
 *
 * Uses O(1) exact math for empty, regular single-span, first-cell-pinned, and
 * uniform-span grids (keeping 10x10 = 18, 30x30 = 58, 100x100 = 198, and
 * 20x10 100x2-col spans = 28 boundaries), and falls back to sparse row-flow
 * estimation for mixed spans without ever overriding native CSS cell placement.
 */
export function estimateGridRowCeiling(
  columns: number,
  explicitRows: number | undefined,
  cells: readonly GridCellDescriptor[],
): number {
  const minRows = explicitRows ?? 0
  if (cells.length === 0) {
    return minRows
  }

  let maxExplicitRowEnd = 0
  let hasRowOnly = false
  let hasColOnly = false
  let autoCount = 0
  let allAutoSingle = true
  let uniformAutoColSpan: number | null = null
  let allAutoUniformRow1 = true
  const positioned: PositionedRect[] = []

  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]
    const effColSpan = clampColSpan(cell.colSpan, cell.colStart, columns)
    const effRowSpan = cell.rowSpan
    const hasCol = typeof cell.colStart === "number"
    const hasRow = typeof cell.rowStart === "number"

    if (hasCol && hasRow) {
      const colStart = cell.colStart as number
      const rowStart = cell.rowStart as number
      const rowEnd = rowStart + effRowSpan
      if (rowEnd - 1 > maxExplicitRowEnd) {
        maxExplicitRowEnd = rowEnd - 1
      }
      positioned.push({
        colStart,
        colEnd: colStart + effColSpan,
        rowStart,
        rowEnd,
      })
    } else if (hasRow) {
      hasRowOnly = true
      const rowEnd = (cell.rowStart as number) + effRowSpan - 1
      if (rowEnd > maxExplicitRowEnd) {
        maxExplicitRowEnd = rowEnd
      }
    } else if (hasCol) {
      hasColOnly = true
    } else {
      autoCount += 1
      if (effColSpan !== 1 || effRowSpan !== 1) {
        allAutoSingle = false
      }
      if (effRowSpan !== 1) {
        allAutoUniformRow1 = false
      } else if (uniformAutoColSpan === null) {
        uniformAutoColSpan = effColSpan
      } else if (uniformAutoColSpan !== effColSpan) {
        allAutoUniformRow1 = false
      }
    }
  }

  // Case A: No auto or col-only items (all cells have explicit rowStart)
  if (autoCount === 0 && !hasColOnly) {
    return Math.max(minRows, maxExplicitRowEnd)
  }

  // Case B: Regular 1x1 auto cells with zero or more fully positioned rects
  if (allAutoSingle && !hasRowOnly && !hasColOnly) {
    const occupied = countUniqueOccupiedSlots(positioned)
    const freeWithinExplicit = maxExplicitRowEnd * columns - occupied
    if (autoCount <= freeWithinExplicit) {
      return Math.max(minRows, maxExplicitRowEnd)
    }
    const overflow = autoCount - freeWithinExplicit
    return Math.max(minRows, maxExplicitRowEnd + Math.ceil(overflow / columns))
  }

  // Case C: Uniform auto spans (e.g., 100 two-column spans on 20 columns)
  if (
    allAutoUniformRow1 &&
    uniformAutoColSpan !== null &&
    positioned.length === 0 &&
    !hasRowOnly &&
    !hasColOnly
  ) {
    const perRow = Math.max(1, Math.floor(columns / uniformAutoColSpan))
    return Math.max(minRows, Math.ceil(autoCount / perRow))
  }

  // Case D: Mixed spans / partial starts — sparse cursor simulation
  const occupied = new Map<number, Set<number>>()
  let maxRow = Math.max(minRows, maxExplicitRowEnd)

  for (let i = 0; i < positioned.length; i += 1) {
    const r = positioned[i]
    markGridRange(occupied, r.rowStart, r.rowEnd, r.colStart, r.colEnd)
  }

  // Place row-only items next (CSS Grid step 2: items locked to a row)
  const rowCursor = new Map<number, number>()
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]
    if (
      typeof cell.rowStart !== "number" ||
      typeof cell.colStart === "number"
    ) {
      continue
    }
    const rowStart = cell.rowStart
    const rowEnd = rowStart + cell.rowSpan
    const colSpan = clampColSpan(cell.colSpan, "auto", columns)
    let col = rowCursor.get(rowStart) ?? 1
    while (!isRangeFree(occupied, rowStart, rowEnd, col, col + colSpan)) {
      col += 1
    }
    markGridRange(occupied, rowStart, rowEnd, col, col + colSpan)
    rowCursor.set(rowStart, col + colSpan)
  }

  // Place remaining items (col-only and auto) with sparse row-major cursor
  let cursorRow = 1
  let cursorCol = 1
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]
    if (typeof cell.rowStart === "number") {
      continue
    }
    const effColSpan = clampColSpan(cell.colSpan, cell.colStart, columns)
    const effRowSpan = cell.rowSpan
    if (typeof cell.colStart === "number") {
      const colStart = cell.colStart
      if (colStart < cursorCol) {
        cursorRow += 1
      }
      while (
        !isRangeFree(
          occupied,
          cursorRow,
          cursorRow + effRowSpan,
          colStart,
          colStart + effColSpan,
        )
      ) {
        cursorRow += 1
      }
      markGridRange(
        occupied,
        cursorRow,
        cursorRow + effRowSpan,
        colStart,
        colStart + effColSpan,
      )
      if (cursorRow + effRowSpan - 1 > maxRow) {
        maxRow = cursorRow + effRowSpan - 1
      }
      cursorCol = colStart + effColSpan
      if (cursorCol > columns) {
        cursorRow += 1
        cursorCol = 1
      }
    } else {
      for (;;) {
        if (cursorCol + effColSpan - 1 > columns) {
          cursorRow += 1
          cursorCol = 1
        }
        if (
          isRangeFree(
            occupied,
            cursorRow,
            cursorRow + effRowSpan,
            cursorCol,
            cursorCol + effColSpan,
          )
        ) {
          markGridRange(
            occupied,
            cursorRow,
            cursorRow + effRowSpan,
            cursorCol,
            cursorCol + effColSpan,
          )
          if (cursorRow + effRowSpan - 1 > maxRow) {
            maxRow = cursorRow + effRowSpan - 1
          }
          cursorCol += effColSpan
          if (cursorCol > columns) {
            cursorRow += 1
            cursorCol = 1
          }
          break
        }
        cursorCol += 1
      }
    }
  }

  return maxRow
}
