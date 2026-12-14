import {
  normalizeColumns,
  normalizeSpan,
  normalizeStart,
  type GridResponsiveMode,
  type GridStartValue,
} from "@/components/ui/shadcn-extended/grid-types"

const INTERNAL_CUT_BRAND = Symbol("shadcn-extended.grid.internal-cut")

export interface GridCutCandidate {
  readonly cellIndex: number
  readonly solid: "both" | "horizontal" | "vertical"
  readonly missingStart: boolean
  readonly colStart: unknown
  readonly rowStart: unknown
  readonly colSpan: unknown
  readonly rowSpan: unknown
}

export interface GridCellCutAssignment {
  readonly [INTERNAL_CUT_BRAND]: true
  readonly mode: GridResponsiveMode
  readonly tiers: readonly string[]
  readonly verticalAnchor: string | undefined
  readonly horizontalAnchor: string | undefined
  readonly solidAttr: "both" | "horizontal" | "vertical"
  readonly verticalInactiveTiers: readonly string[]
  readonly horizontalInactiveTiers: readonly string[]
  readonly verticalAnchorByTier: Readonly<Record<string, string>> | undefined
  readonly horizontalAnchorByTier: Readonly<Record<string, string>> | undefined
}

export interface GuideLineCutSpan {
  readonly start: number
  readonly end: number
  readonly anchorName: string
}

export interface GuideLineInterval {
  readonly start: number
  /** `null` means extend to the trailing edge of the grid (`auto`). */
  readonly end: number | null
  readonly cutAnchors: readonly string[]
  readonly cutAliveExpr: string | undefined
}

export interface GridClippingPlan {
  readonly verticalCutsByLine: ReadonlyMap<number, readonly GuideLineCutSpan[]>
  readonly horizontalCutsByLine: ReadonlyMap<
    number,
    readonly GuideLineCutSpan[]
  >
  readonly cellAssignments: ReadonlyMap<number, GridCellCutAssignment>
  readonly hasAnyCut: boolean
  readonly hasVerticalCuts: boolean
  readonly hasHorizontalCuts: boolean
}

export interface PlanGridClippingOptions {
  readonly columns: unknown
  readonly mode?: GridResponsiveMode | undefined
  readonly tiers?: readonly string[] | undefined
  readonly showVertical: boolean
  readonly showHorizontal: boolean
  readonly candidates: readonly GridCutCandidate[]
}

const EMPTY_CUTS_MAP: ReadonlyMap<number, readonly GuideLineCutSpan[]> =
  new Map()
export const EMPTY_INTERVAL_MAP: ReadonlyMap<
  number,
  readonly GuideLineInterval[]
> = new Map()
const EMPTY_ASSIGNMENT_MAP: ReadonlyMap<number, GridCellCutAssignment> =
  new Map()

export const EMPTY_GRID_CLIPPING_PLAN: GridClippingPlan = {
  verticalCutsByLine: EMPTY_CUTS_MAP,
  horizontalCutsByLine: EMPTY_CUTS_MAP,
  cellAssignments: EMPTY_ASSIGNMENT_MAP,
  hasAnyCut: false,
  hasVerticalCuts: false,
  hasHorizontalCuts: false,
}

export function isGridCellCutAssignment(
  value: unknown,
): value is GridCellCutAssignment {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as Record<symbol, unknown>)[INTERNAL_CUT_BRAND] === true
  )
}

function isResponsiveMap(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Resolves a scalar or responsive breakpoint map at each ordered tier using the
 * ascending Resolution Cascade (inheriting the nearest lower configured tier).
 */
export function resolveCascadeValues<T>(
  input: unknown,
  tiers: readonly string[],
  normalize: (raw: unknown) => T,
): readonly T[] {
  if (!isResponsiveMap(input)) {
    const scalar = normalize(input)
    return tiers.map(() => scalar)
  }
  const out = new Array<T>(tiers.length)
  let current = normalize(input.base)
  for (let i = 0; i < tiers.length; i += 1) {
    const key = tiers[i]
    if (i > 0 && Object.hasOwn(input, key) && input[key] !== undefined) {
      current = normalize(input[key])
    }
    out[i] = current
  }
  return out
}

/**
 * Builds the pure-CSS live cut suppression multiplier (`0` when any covering
 * cell anchor has a live layout box, `1` when all covering anchors are absent,
 * `display: none`, or CSS-suspended).
 */
export function buildCutAliveExpression(
  anchors: readonly string[],
): string | undefined {
  if (anchors.length === 0) {
    return undefined
  }
  const unique: string[] = []
  const seen = new Set<string>()
  for (let i = 0; i < anchors.length; i += 1) {
    const name = anchors[i]
    if (!seen.has(name)) {
      seen.add(name)
      unique.push(name)
    }
  }
  if (unique.length === 1) {
    return `calc(1 - sign(anchor-size(${unique[0]} width, 0px)))`
  }
  const sum = unique
    .map((name) => `sign(anchor-size(${name} width, 0px))`)
    .join(" + ")
  return `calc(1 - min(1, ${sum}))`
}

/**
 * Partitions a single guide line into flat, depth-1 elementary track intervals
 * bounded by cut edges (or 1-track segments when `segmented` is true).
 *
 * Only invoked for guide lines that actually have eligible cuts (or when
 * segmentation is active on that axis), keeping ineligible axes at 0 geometry
 * work.
 */
export function partitionGuideLineIntervals(
  cuts: readonly GuideLineCutSpan[],
  crossTrackCount: number,
  segmented: boolean,
): readonly GuideLineInterval[] {
  if (segmented) {
    const trackCount = Math.max(1, crossTrackCount)
    const intervals: GuideLineInterval[] = []
    for (let track = 1; track <= trackCount; track += 1) {
      const covering: string[] = []
      for (let i = 0; i < cuts.length; i += 1) {
        const cut = cuts[i]
        if (cut.start <= track && track < cut.end) {
          covering.push(cut.anchorName)
        }
      }
      intervals.push({
        start: track,
        end: track === trackCount ? null : track + 1,
        cutAnchors: covering,
        cutAliveExpr: buildCutAliveExpression(covering),
      })
    }
    return intervals
  }

  const boundarySet = new Set<number>([1])
  const limit = crossTrackCount > 0 ? crossTrackCount + 1 : Infinity
  for (let i = 0; i < cuts.length; i += 1) {
    const cut = cuts[i]
    if (cut.start > 1 && cut.start < limit) {
      boundarySet.add(cut.start)
    }
    if (cut.end > 1 && cut.end < limit) {
      boundarySet.add(cut.end)
    }
  }
  const sorted = [...boundarySet].sort((a, b) => a - b)
  const intervals: GuideLineInterval[] = []

  for (let i = 0; i < sorted.length; i += 1) {
    const segStart = sorted[i]
    const nextBoundary = i + 1 < sorted.length ? sorted[i + 1] : null
    const segEndExclusive = nextBoundary ?? Infinity
    const covering: string[] = []
    for (let j = 0; j < cuts.length; j += 1) {
      const cut = cuts[j]
      if (cut.start <= segStart && cut.end >= segEndExclusive) {
        covering.push(cut.anchorName)
      } else if (
        nextBoundary === null &&
        cut.start <= segStart &&
        cut.end >= limit
      ) {
        covering.push(cut.anchorName)
      }
    }
    intervals.push({
      start: segStart,
      end: nextBoundary,
      cutAnchors: covering,
      cutAliveExpr: buildCutAliveExpression(covering),
    })
  }

  return intervals
}

function makeVerticalAnchorName(
  colStart: number,
  colEnd: number,
  rowStart: number,
  rowEnd: number,
): string {
  return `--_cv-${colStart}-${colEnd}-${rowStart}-${rowEnd}`
}

function makeHorizontalAnchorName(
  rowStart: number,
  rowEnd: number,
  colStart: number,
  colEnd: number,
): string {
  return `--_ch-${rowStart}-${rowEnd}-${colStart}-${colEnd}`
}

function addLineCutSpan(
  map: Map<number, GuideLineCutSpan[]>,
  line: number,
  span: GuideLineCutSpan,
): void {
  let list = map.get(line)
  if (!list) {
    list = []
    map.set(line, list)
  }
  list.push(span)
}

export function partitionAxisGuideIntervals(
  cutsByLine: ReadonlyMap<number, readonly GuideLineCutSpan[]>,
  crossTrackCount: number,
  segmented: boolean,
): ReadonlyMap<number, readonly GuideLineInterval[]> {
  if (cutsByLine.size === 0) {
    return EMPTY_INTERVAL_MAP
  }
  const result = new Map<number, readonly GuideLineInterval[]>()
  for (const [line, cuts] of cutsByLine) {
    result.set(
      line,
      partitionGuideLineIntervals(cuts, crossTrackCount, segmented),
    )
  }
  return result
}

/**
 * Evaluates clipping eligibility across all declared layout tiers (both scalar
 * and responsive maps) using the Resolution Cascade.
 *
 * Guarantees zero cut geometry, zero cut elements, and zero cut inline styles
 * for omitted `solid`, missing/auto/invalid starts, permanently clamped 1-track
 * spans, and guide axes excluded by `guides`.
 */
export function planGridClipping({
  columns,
  mode = "container",
  tiers = ["base"],
  showVertical,
  showHorizontal,
  candidates,
}: PlanGridClippingOptions): GridClippingPlan {
  if (candidates.length === 0 || (!showVertical && !showHorizontal)) {
    return EMPTY_GRID_CLIPPING_PLAN
  }

  const colsByTier = resolveCascadeValues(columns, tiers, (v) =>
    normalizeColumns(v, true),
  )

  const verticalCutsByLine = new Map<number, GuideLineCutSpan[]>()
  const horizontalCutsByLine = new Map<number, GuideLineCutSpan[]>()
  const cellAssignments = new Map<number, GridCellCutAssignment>()

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i]
    if (candidate.missingStart) {
      continue
    }

    const wantsVertical =
      showVertical &&
      (candidate.solid === "both" || candidate.solid === "vertical")
    const wantsHorizontal =
      showHorizontal &&
      (candidate.solid === "both" || candidate.solid === "horizontal")

    if (!wantsVertical && !wantsHorizontal) {
      continue
    }

    const colStarts = resolveCascadeValues<GridStartValue>(
      candidate.colStart,
      tiers,
      (v) => normalizeStart(v, "colStart", true),
    )
    const rowStarts = resolveCascadeValues<GridStartValue>(
      candidate.rowStart,
      tiers,
      (v) => normalizeStart(v, "rowStart", true),
    )
    const colSpans = resolveCascadeValues(candidate.colSpan, tiers, (v) =>
      normalizeSpan(v, "colSpan", true),
    )
    const rowSpans = resolveCascadeValues(candidate.rowSpan, tiers, (v) =>
      normalizeSpan(v, "rowSpan", true),
    )

    const vAnchorsByTier: Record<string, string> = {}
    const hAnchorsByTier: Record<string, string> = {}
    const vInactiveTiers: string[] = []
    const hInactiveTiers: string[] = []
    let firstVAnchor: string | undefined
    let firstHAnchor: string | undefined
    let hasDistinctVAnchors = false
    let hasDistinctHAnchors = false

    for (let t = 0; t < tiers.length; t += 1) {
      const tierKey = tiers[t]
      const cols = colsByTier[t]
      const rawColStart = colStarts[t]
      const rawRowStart = rowStarts[t]
      const outOfRange = typeof rawColStart === "number" && rawColStart > cols
      const bothNumeric =
        !outOfRange &&
        typeof rawColStart === "number" &&
        typeof rawRowStart === "number"

      if (!bothNumeric) {
        if (wantsVertical) vInactiveTiers.push(tierKey)
        if (wantsHorizontal) hInactiveTiers.push(tierKey)
        continue
      }

      const colStart = rawColStart
      const rowStart = rawRowStart
      const effColSpan = Math.max(1, Math.min(colSpans[t], cols - colStart + 1))
      const effRowSpan = rowSpans[t]
      const colEnd = colStart + effColSpan
      const rowEnd = rowStart + effRowSpan

      if (wantsVertical) {
        if (effColSpan >= 2) {
          const anchor = makeVerticalAnchorName(
            colStart,
            colEnd,
            rowStart,
            rowEnd,
          )
          vAnchorsByTier[tierKey] = anchor
          if (firstVAnchor === undefined) {
            firstVAnchor = anchor
          } else if (firstVAnchor !== anchor) {
            hasDistinctVAnchors = true
          }
          for (let line = colStart + 1; line < colEnd; line += 1) {
            addLineCutSpan(verticalCutsByLine, line, {
              start: rowStart,
              end: rowEnd,
              anchorName: anchor,
            })
          }
        } else {
          vInactiveTiers.push(tierKey)
        }
      }

      if (wantsHorizontal) {
        if (effRowSpan >= 2) {
          const anchor = makeHorizontalAnchorName(
            rowStart,
            rowEnd,
            colStart,
            colEnd,
          )
          hAnchorsByTier[tierKey] = anchor
          if (firstHAnchor === undefined) {
            firstHAnchor = anchor
          } else if (firstHAnchor !== anchor) {
            hasDistinctHAnchors = true
          }
          for (let line = rowStart + 1; line < rowEnd; line += 1) {
            addLineCutSpan(horizontalCutsByLine, line, {
              start: colStart,
              end: colEnd,
              anchorName: anchor,
            })
          }
        } else {
          hInactiveTiers.push(tierKey)
        }
      }
    }

    const hasV = firstVAnchor !== undefined
    const hasH = firstHAnchor !== undefined
    if (!hasV && !hasH) {
      continue
    }

    const solidAttr = hasV && hasH ? "both" : hasV ? "vertical" : "horizontal"

    cellAssignments.set(candidate.cellIndex, {
      [INTERNAL_CUT_BRAND]: true,
      mode,
      tiers,
      verticalAnchor: firstVAnchor,
      horizontalAnchor: firstHAnchor,
      solidAttr,
      verticalInactiveTiers: hasV ? vInactiveTiers : [],
      horizontalInactiveTiers: hasH ? hInactiveTiers : [],
      verticalAnchorByTier: hasDistinctVAnchors ? vAnchorsByTier : undefined,
      horizontalAnchorByTier: hasDistinctHAnchors ? hAnchorsByTier : undefined,
    })
  }

  if (cellAssignments.size === 0) {
    return EMPTY_GRID_CLIPPING_PLAN
  }

  return {
    verticalCutsByLine,
    horizontalCutsByLine,
    cellAssignments,
    hasAnyCut: true,
    hasVerticalCuts: verticalCutsByLine.size > 0,
    hasHorizontalCuts: horizontalCutsByLine.size > 0,
  }
}
