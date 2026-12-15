import {
  cloneElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react"

import {
  getModeBreakpointKeys,
  resolveCascadeAtTier,
  resolveResponsiveSpan,
  resolveResponsiveStart,
  type GridResponsiveMode,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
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
  readonly hidden?: boolean
  readonly outOfRangeColStart: boolean
}

export interface GridResponsiveCellDescriptor {
  readonly colStart: ResolvedResponsive<GridStartValue>
  readonly rowStart: ResolvedResponsive<GridStartValue>
  readonly colSpan: ResolvedResponsive<number>
  readonly rowSpan: ResolvedResponsive<number>
  readonly isDirectCell: boolean
  readonly hidden?: boolean
}

export interface GridCutCandidate {
  readonly cellIndex: number
  readonly solid: "both" | "horizontal" | "vertical"
  readonly missingStart: boolean
  readonly cell: GridResponsiveCellDescriptor
}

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
  cellComponentType: unknown,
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
      hidden: cell.hidden,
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

// For single-column spans only, the next cell starts on the shortest
// column. This gives one candidate for long stacks without enumerating
// every subset of spans. Browser lines still decide which end exists.
function stackEnd(cells: readonly GridCellDescriptor[], columns: number) {
  const heights: number[] = []
  let end = 0
  for (const cell of cells) {
    if (cell.hidden) continue
    let index = heights.length
    if (index >= columns) {
      index = 0
      for (let i = 1; i < columns; i++) {
        if (heights[i] < heights[index]) index = i
      }
    }
    const row = (heights[index] ?? 0) + cell.rowSpan
    heights[index] = row
    end = Math.max(end, row)
  }
  return end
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
  let stack = true
  for (const cell of cells) {
    if (cell.rowStart !== "auto") {
      const row = cell.rowStart - 1 + cell.rowSpan
      candidates.add(row)
      maxPinned = Math.max(maxPinned, row)
      if (row > explicitRows) ends.add(row)
    } else {
      autoRows += cell.rowSpan
      stack &&=
        cell.colStart === "auto" && (columns === 1 || cell.colSpan === 1)
      spans.set(cell.rowSpan, (spans.get(cell.rowSpan) ?? 0) + 1)
      if (cell.colStart !== "auto" && cell.rowSpan > 1) columnStarts++
    }
  }
  // A column start before the cursor advances one row, irrespective of span.
  if (columnStarts)
    spans.set(1, (spans.get(1) ?? 0) + Math.min(cells.length - 1, columnStarts))
  ends.add(ceiling)
  // A pin can push two otherwise adjacent spans into the same column.
  const limit = maxPinned && spans.size > 1 ? maxPinned + autoRows : ceiling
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
          if (!maxPinned && stack) ends.add(stackEnd(cells, columns))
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
 * 20x10 100x2-col spans = 28 boundaries), and bounds mixed spans without
 * predicting individual placements, which can differ between browsers.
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
      rowOnlyArea += effColSpan * effRowSpan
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

  // Case D: mixed spans / partial starts. Beyond the last occupied row,
  // consecutive cells that fit side by side need at most the height
  // of the tallest one. Starting before the cursor forces a new row.
  // CSS collapses guides for boundaries the browser doesn't actually use.
  let ceiling = maxExplicitRowEnd
  let width = 0
  let height = 0
  let fullWidth = true
  let stack = !maxExplicitRowEnd && !hasColOnly
  let extraSlots = 0
  for (const cell of cells) {
    if (cell.rowStart !== "auto") continue
    const span = clampColSpan(cell.colSpan, cell.colStart, columns)
    fullWidth &&= span === columns
    stack &&= span === 1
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
  return {
    ceiling: Math.max(minRows, ceiling + height),
    extraSlots: stack ? extraSlots : 0,
    uncertain:
      maxExplicitRowEnd > 0 ||
      (!fullWidth && cells.some((cell) => cell.rowSpan > 1)),
  }
}
