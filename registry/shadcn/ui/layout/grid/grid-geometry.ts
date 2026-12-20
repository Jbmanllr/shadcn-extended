import {
  advanceCascade,
  type GridStartValue,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-responsive"

export type GridAxis = "horizontal" | "vertical"

export type ResolvedGridAxis = "both" | GridAxis | undefined

interface GridCellDescriptor {
  readonly colStart: GridStartValue
  readonly rowStart: GridStartValue
  /** Effective column span clamped to the active column count. */
  readonly colSpan: number
  readonly rowSpan: number
  readonly isDirectCell: boolean
  readonly hidden?: boolean
}

export interface GridResponsiveCellDescriptor {
  readonly colStart: ResolvedResponsive<GridStartValue>
  readonly rowStart: ResolvedResponsive<GridStartValue>
  readonly colSpan: ResolvedResponsive<number>
  readonly rowSpan: ResolvedResponsive<number>
  readonly isDirectCell: boolean
  readonly hidden?: boolean
}

const STATIC_RESOLVED_UNIT_CELL: GridCellDescriptor = Object.freeze({
  colStart: "auto",
  rowStart: "auto",
  colSpan: 1,
  rowSpan: 1,
  isDirectCell: false,
})

interface MutableCellSlot {
  readonly source: GridResponsiveCellDescriptor
  rawColStart: GridStartValue
  rawRowStart: GridStartValue
  rawColSpan: number
  colStart: GridStartValue
  rowStart: GridStartValue
  colSpan: number
  rowSpan: number
  readonly isDirectCell: true
  readonly hidden?: boolean
}

/**
 * Returns whether an explicit 1-based `colStart` exceeds `columns` and must
 * release both `colStart` and `rowStart` to `"auto"` at the active tier.
 */
export function isColStartOutOfRange(
  colStart: GridStartValue,
  columns: number,
): boolean {
  return typeof colStart === "number" && colStart > columns
}

/**
 * Clamps a requested positive column span to the tracks available from an
 * effective (already-released) `colStart` within `columns`.
 */
export function clampColSpan(
  colSpan: number,
  colStart: GridStartValue,
  columns: number,
): number {
  if (typeof colStart === "number") {
    return Math.max(1, Math.min(colSpan, columns - colStart + 1))
  }
  return Math.max(1, Math.min(colSpan, columns))
}

/**
 * Builds a single-pass, `O(N)` ascending-tier cursor over `cells` that advances
 * raw cascaded placement across ascending layout tiers without feeding released
 * `"auto"` starts or clamped spans back into the cascade.
 *
 * Callers must invoke the returned callback in ascending tier order starting
 * with `"base"` (re-invoking `"base"` after a higher tier does not reset raw
 * cascade state) and consume the returned array synchronously—the array and
 * its descriptor entries are mutated in place on every call.
 */
export function createTierCellCursor(
  cells: readonly GridResponsiveCellDescriptor[],
): (tier: string, columnsAtTier: number) => readonly GridCellDescriptor[] {
  const descriptors = new Array<GridCellDescriptor>(cells.length)
  const directSlots: MutableCellSlot[] = []
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]!
    if (!cell.isDirectCell) {
      descriptors[i] = STATIC_RESOLVED_UNIT_CELL
      continue
    }
    const slot: MutableCellSlot = {
      source: cell,
      rawColStart: cell.colStart.base,
      rawRowStart: cell.rowStart.base,
      rawColSpan: cell.colSpan.base,
      colStart: "auto",
      rowStart: "auto",
      colSpan: 1,
      rowSpan: cell.rowSpan.base,
      isDirectCell: true,
      hidden: cell.hidden,
    }
    descriptors[i] = slot
    directSlots.push(slot)
  }

  return (tier, columnsAtTier) => {
    const advance = tier !== "base"
    for (let i = 0; i < directSlots.length; i += 1) {
      const slot = directSlots[i]!
      const { source } = slot
      if (advance) {
        slot.rawColStart = advanceCascade(
          source.colStart,
          tier,
          slot.rawColStart,
        )
        slot.rawRowStart = advanceCascade(
          source.rowStart,
          tier,
          slot.rawRowStart,
        )
        slot.rawColSpan = advanceCascade(source.colSpan, tier, slot.rawColSpan)
        slot.rowSpan = advanceCascade(source.rowSpan, tier, slot.rowSpan)
      }
      if (isColStartOutOfRange(slot.rawColStart, columnsAtTier)) {
        slot.colStart = "auto"
        slot.rowStart = "auto"
      } else {
        slot.colStart = slot.rawColStart
        slot.rowStart = slot.rawRowStart
      }
      slot.colSpan = clampColSpan(slot.rawColSpan, slot.colStart, columnsAtTier)
    }
    return descriptors
  }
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
    parts[i + 1] = `${c.colStart},${c.rowStart},${c.colSpan},${c.rowSpan}`
  }
  return parts.join("|")
}

interface PositionedRect {
  readonly colStart: number
  readonly colEnd: number
  readonly rowStart: number
  readonly rowEnd: number
}

function prunePassedRects(active: PositionedRect[], row: number): void {
  let write = 0
  for (let i = 0; i < active.length; i += 1) {
    if (active[i].rowEnd > row) {
      active[write] = active[i]
      write += 1
    }
  }
  active.length = write
}

function placeRowLockedRect(
  active: PositionedRect[],
  rowStart: number,
  rowSpan: number,
  colSpan: number,
  minColStart: number,
): PositionedRect {
  const rowEnd = rowStart + rowSpan
  let colStart = minColStart
  for (;;) {
    let nextCol = 0
    const colEnd = colStart + colSpan
    for (let i = 0; i < active.length; i += 1) {
      const p = active[i]
      if (
        p.rowStart < rowEnd &&
        rowStart < p.rowEnd &&
        p.colStart < colEnd &&
        colStart < p.colEnd &&
        p.colEnd > nextCol
      ) {
        nextCol = p.colEnd
      }
    }
    if (nextCol === 0) {
      const rect: PositionedRect = { colStart, colEnd, rowStart, rowEnd }
      active.push(rect)
      return rect
    }
    colStart = nextCol
  }
}

function placeAutoRowRect(
  active: PositionedRect[],
  cell: GridCellDescriptor,
  curRow: number,
  curCol: number,
  maxCols: number,
): PositionedRect {
  const { rowSpan, colSpan } = cell
  if (typeof cell.colStart === "number") {
    let rowStart = curRow
    const colStart = cell.colStart
    const colEnd = colStart + colSpan
    for (;;) {
      let nextRow = 0
      const rowEnd = rowStart + rowSpan
      for (let i = 0; i < active.length; i += 1) {
        const p = active[i]
        if (
          p.rowStart < rowEnd &&
          rowStart < p.rowEnd &&
          p.colStart < colEnd &&
          colStart < p.colEnd &&
          p.rowEnd > nextRow
        ) {
          nextRow = p.rowEnd
        }
      }
      if (nextRow === 0) {
        return { colStart, colEnd, rowStart, rowEnd }
      }
      rowStart = nextRow
    }
  }

  let rowStart = curRow
  let colStart = curCol
  let fullRowScan = colStart === 1
  let nextRow = Number.POSITIVE_INFINITY
  for (;;) {
    if (colStart + colSpan - 1 > maxCols) {
      rowStart =
        fullRowScan && nextRow < Number.POSITIVE_INFINITY
          ? nextRow
          : rowStart + 1
      colStart = 1
      fullRowScan = true
      nextRow = Number.POSITIVE_INFINITY
    }
    let bestColEnd = 0
    let bestRowEnd = 0
    const rowEnd = rowStart + rowSpan
    const colEnd = colStart + colSpan
    for (let i = 0; i < active.length; i += 1) {
      const p = active[i]
      if (
        p.rowStart < rowEnd &&
        rowStart < p.rowEnd &&
        p.colStart < colEnd &&
        colStart < p.colEnd &&
        (p.colEnd > bestColEnd ||
          (p.colEnd === bestColEnd && p.rowEnd > bestRowEnd))
      ) {
        bestColEnd = p.colEnd
        bestRowEnd = p.rowEnd
      }
    }
    if (bestColEnd === 0) {
      return { colStart, colEnd, rowStart, rowEnd }
    }
    if (bestRowEnd < nextRow) {
      nextRow = bestRowEnd
    }
    colStart = bestColEnd
  }
}

// Exact W3C CSS Grid Level 1 (§8.5) sparse row-major row count using
// event-jumping over active occupied rectangles (independent of span size).
function sparseRowEnd(
  cells: readonly GridCellDescriptor[],
  columns: number,
  skipHidden: boolean,
): number {
  const active: PositionedRect[] = []
  let maxRow = 0
  let maxCols = columns
  let hasRowOnly = false

  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]
    if (skipHidden && cell.hidden) continue
    if (
      typeof cell.colStart === "number" &&
      typeof cell.rowStart === "number"
    ) {
      const rect: PositionedRect = {
        colStart: cell.colStart,
        colEnd: cell.colStart + cell.colSpan,
        rowStart: cell.rowStart,
        rowEnd: cell.rowStart + cell.rowSpan,
      }
      active.push(rect)
      if (rect.rowEnd - 1 > maxRow) maxRow = rect.rowEnd - 1
      if (rect.colEnd - 1 > maxCols) maxCols = rect.colEnd - 1
    } else if (typeof cell.rowStart === "number") {
      hasRowOnly = true
    }
  }

  if (hasRowOnly) {
    const rowCursor = new Map<number, number>()
    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i]
      if (skipHidden && cell.hidden) continue
      if (cell.colStart === "auto" && typeof cell.rowStart === "number") {
        const rect = placeRowLockedRect(
          active,
          cell.rowStart,
          cell.rowSpan,
          cell.colSpan,
          rowCursor.get(cell.rowStart) ?? 1,
        )
        rowCursor.set(cell.rowStart, rect.colEnd)
        if (rect.rowEnd - 1 > maxRow) maxRow = rect.rowEnd - 1
        if (rect.colEnd - 1 > maxCols) maxCols = rect.colEnd - 1
      }
    }
  }

  let curRow = 1
  let curCol = 1
  let prunedRow = 1
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]
    if ((skipHidden && cell.hidden) || cell.rowStart !== "auto") continue
    if (typeof cell.colStart === "number" && cell.colStart < curCol) {
      curRow += 1
      curCol = 1
      if (curRow > prunedRow && active.length > 0) {
        prunedRow = curRow
        prunePassedRects(active, curRow)
      }
    }
    const rect = placeAutoRowRect(active, cell, curRow, curCol, maxCols)
    if (rect.rowEnd - 1 > maxRow) maxRow = rect.rowEnd - 1
    curRow = rect.rowStart
    curCol = rect.colEnd
    if (curCol > maxCols) {
      curRow += 1
      curCol = 1
    }
    if (curRow > prunedRow && active.length > 0) {
      prunedRow = curRow
      prunePassedRects(active, curRow)
    }
    if (rect.rowEnd > curRow) {
      active.push(rect)
    }
  }

  return maxRow
}

// Hidden cells can shorten a run of automatic rows. Start at the origin
// or a pinned boundary, then advance by whole spans. Keep equal spans
// together so two tall cells have only two non-empty ends to test.
export function collectRowEnds(
  ends: Set<number>,
  cells: readonly GridCellDescriptor[],
  ceiling: number,
  columns: number,
  explicitRows = 0,
) {
  const candidates = new Set([0])
  const spans = new Map<number, number>()
  let columnStarts = 0
  let maxPinned = 0
  let autoRows = 0
  let hasHidden = false
  for (const cell of cells) {
    if (cell.hidden) hasHidden = true
    if (cell.rowStart !== "auto") {
      const row = cell.rowStart - 1 + cell.rowSpan
      candidates.add(row)
      maxPinned = Math.max(maxPinned, row)
      if (row > explicitRows) ends.add(row)
    } else {
      autoRows += cell.rowSpan
      spans.set(cell.rowSpan, (spans.get(cell.rowSpan) ?? 0) + 1)
      if (cell.colStart !== "auto" && cell.rowSpan > 1) columnStarts++
    }
  }
  // A column start before the cursor advances one row, irrespective of span.
  if (columnStarts)
    spans.set(1, (spans.get(1) ?? 0) + Math.min(cells.length - 1, columnStarts))
  ends.add(ceiling)
  const actual = sparseRowEnd(cells, columns, true)
  if (actual > explicitRows) ends.add(actual)
  if (hasHidden) {
    const visibleActual = sparseRowEnd(cells, columns, false)
    if (visibleActual > explicitRows) ends.add(visibleActual)
  }
  // A pin can push two otherwise adjacent spans into the same column.
  const limit =
    maxPinned && spans.size > 1
      ? Math.max(ceiling, maxPinned + autoRows)
      : ceiling
  const budget = 2 * cells.length + columnStarts + 1
  for (const [span, count] of spans) {
    const bases = Array.from(candidates).sort((a, b) => a - b)
    for (let i = 1; i <= count && span * i <= limit; i++) {
      for (const base of bases) {
        const row = base + span * i
        if (row > limit) break
        candidates.add(row)
        if (row > explicitRows) ends.add(row)
        // Bound sparse candidates by two boundaries per declaration.
        if (candidates.size > budget) {
          return
        }
      }
    }
  }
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

/**
 * Computes the horizontal guide row ceiling once per fixed Grid render.
 *
 * Uses exact counts for empty, regular single-span, first-cell-pinned, and
 * uniform-span grids (keeping 10x10 = 18, 30x30 = 58, 100x100 = 198, and
 * 20x10 100x2-col spans = 28 boundaries). For mixed spans or partial starts
 * (Case D), combines the row-group bound with exact W3C CSS Grid Level 1
 * (§8.5) sparse placement (`sparseRowEnd`) whenever multi-row auto cells are
 * present.
 */
export function estimateGridRowCeiling(
  columns: number,
  explicitRows: number | undefined,
  cells: readonly GridCellDescriptor[],
): {
  ceiling: number
  extraSlots: number
  autoSingles?: boolean
  uncertain?: boolean
} {
  const minRows = explicitRows ?? 0
  if (cells.length === 0) {
    return { ceiling: minRows, extraSlots: 0, autoSingles: true }
  }

  let maxExplicitRowEnd = 0
  let rowOnlyArea = 0
  let hasColOnly = false
  let autoCount = 0
  let allAutoSingle = true
  let uniformAutoColSpan: number | null = null
  let allAutoUniformRow1 = true
  const positioned: PositionedRect[] = []

  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]
    const effColSpan = cell.colSpan
    const effRowSpan = cell.rowSpan
    const colStart = cell.colStart
    const rowStart = cell.rowStart
    const hasCol = typeof colStart === "number"
    const hasRow = typeof rowStart === "number"

    if (hasCol && hasRow) {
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
      rowOnlyArea += effColSpan * effRowSpan
      const rowEnd = rowStart + effRowSpan - 1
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

  if (autoCount === 0 && !hasColOnly) {
    return { ceiling: Math.max(minRows, maxExplicitRowEnd), extraSlots: 0 }
  }

  // When every fixed edge lines up with a uniform span, whole spans
  // occupy slots in a narrower grid and still fill every available gap.
  const slot =
    allAutoUniformRow1 &&
    uniformAutoColSpan !== null &&
    columns % uniformAutoColSpan === 0 &&
    !rowOnlyArea &&
    positioned.every(
      (r) =>
        (r.colStart - 1) % uniformAutoColSpan === 0 &&
        (r.colEnd - 1) % uniformAutoColSpan === 0,
    )
      ? uniformAutoColSpan
      : 1
  // Single cells fill every gap. A row-only item can extend the grid
  // sideways, so using the declared column count bounds the rows needed.
  if ((allAutoSingle || slot > 1) && !hasColOnly) {
    const occupied = countUniqueOccupiedSlots(positioned) + rowOnlyArea
    const capacity = maxExplicitRowEnd * columns
    const overflow = Math.max(
      0,
      autoCount * slot - Math.max(0, capacity - occupied),
    )
    // Opaque groups reveal their element count only in CSS. Count the
    // extra slots occupied by known rectangles once, including overlaps.
    return {
      ceiling: Math.max(
        minRows,
        maxExplicitRowEnd + Math.ceil(overflow / columns),
      ),
      extraSlots: occupied - (cells.length - autoCount),
      autoSingles: allAutoSingle && autoCount === cells.length,
      uncertain: rowOnlyArea > 0,
    }
  }

  if (
    allAutoUniformRow1 &&
    uniformAutoColSpan !== null &&
    positioned.length === 0 &&
    rowOnlyArea === 0 &&
    !hasColOnly
  ) {
    const perRow = Math.max(1, Math.floor(columns / uniformAutoColSpan))
    return {
      ceiling: Math.max(minRows, Math.ceil(autoCount / perRow)),
      extraSlots: 0,
    }
  }

  // Case D: mixed spans / partial starts. Combine the single-pass row-group
  // bound with exact W3C CSS Grid Level 1 (§8.5) sparse placement whenever
  // multi-row auto cells can force later spans onto subsequent rows.
  // CSS collapses guides for boundaries the browser doesn't actually use.
  let ceiling = maxExplicitRowEnd
  let width = 0
  let height = 0
  let fullWidth = true
  let hasAutoTall = false
  let hasHidden = false
  let stack = !maxExplicitRowEnd && !hasColOnly
  let extraSlots = 0
  for (const cell of cells) {
    if (cell.hidden) hasHidden = true
    if (cell.rowStart !== "auto") continue
    const span = cell.colSpan
    fullWidth &&= span === columns
    stack &&= span === 1
    if (cell.rowSpan > 1) hasAutoTall = true
    extraSlots += cell.hidden ? -1 : cell.rowSpan - 1
    const start = cell.colStart === "auto" ? width : cell.colStart - 1
    if (start < width || start + span > columns) {
      ceiling += height
      height = 0
      width = cell.colStart === "auto" ? span : start + span
    } else {
      width = start + span
    }
    height = Math.max(height, cell.rowSpan)
  }
  let bound = Math.max(minRows, ceiling + height)
  if (!fullWidth && hasAutoTall) {
    bound = Math.max(bound, sparseRowEnd(cells, columns, false))
    if (hasHidden) {
      bound = Math.max(bound, sparseRowEnd(cells, columns, true))
    }
  }
  return {
    ceiling: bound,
    extraSlots: stack ? extraSlots : 0,
    uncertain: maxExplicitRowEnd > 0 || (!fullWidth && hasAutoTall),
  }
}
