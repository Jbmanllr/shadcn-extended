import type { GridResponsiveMode } from "@/components/ui/shadcn-extended/grid-breakpoints"
import type { GridResponsiveCellDescriptor } from "@/components/ui/shadcn-extended/grid-geometry"
import {
  advanceCascade,
  getBreakpointEntry,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-responsive"

export interface GridCutCandidate {
  readonly cellIndex: number
  readonly solid: "both" | "horizontal" | "vertical"
  readonly missingStart: boolean
  readonly cell: GridResponsiveCellDescriptor
}

export interface GridCellCutAssignment {
  readonly solidAttr: "both" | "horizontal" | "vertical"
  readonly vars: Readonly<Record<`--_${string}`, string>>
  readonly classes: readonly string[]
}

interface GuideLineCutSpan {
  readonly start: number
  readonly end: number
  readonly anchorName: string
}

export interface GuideLineInterval {
  readonly start: number
  /** `null` means extend to the trailing edge of the grid (`auto`). */
  readonly end: number | null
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

interface PlanGridClippingOptions {
  readonly columns: ResolvedResponsive<number>
  readonly mode?: GridResponsiveMode | undefined
  readonly tiers?: readonly string[] | undefined
  readonly showVertical: boolean
  readonly showHorizontal: boolean
  readonly candidates: readonly GridCutCandidate[]
}

const EMPTY_CLASSES: readonly string[] = []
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

/**
 * Builds the pure-CSS live cut suppression multiplier (`0` when any covering
 * cell anchor has a live layout box, `1` when all covering anchors are absent,
 * `display: none`, or CSS-suspended).
 */
function buildCutAliveExpression(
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
function partitionGuideLineIntervals(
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

interface AxisCutState {
  baseAnchor: string | undefined
  prevAnchor: string | undefined
  hasAnyActive: boolean
  hasTransition: boolean
}

function createAxisCutState(): AxisCutState {
  return {
    baseAnchor: undefined,
    prevAnchor: undefined,
    hasAnyActive: false,
    hasTransition: false,
  }
}

function stepAxisCut(
  state: AxisCutState,
  axis: "v" | "h",
  mode: GridResponsiveMode,
  tierIndex: number,
  tierKey: string,
  anchor: string | undefined,
  vars: Record<`--_${string}`, string>,
  classes: string[],
): void {
  if (anchor !== undefined) state.hasAnyActive = true
  if (tierIndex === 0) {
    state.baseAnchor = anchor
    state.prevAnchor = anchor
    return
  }
  if (anchor === state.prevAnchor) return
  if (!state.hasTransition) {
    state.hasTransition = true
    if (state.baseAnchor !== undefined) {
      vars[`--_c${axis}-base`] = state.baseAnchor
    } else {
      vars[`--_c${axis}t-base`] = "none"
    }
  }
  vars[`--_c${axis}-${tierKey}`] = anchor ?? "none"
  vars[`--_c${axis}t-${tierKey}`] = anchor !== undefined ? "initial" : "none"
  const entry = getBreakpointEntry(mode, tierKey)
  if (entry !== undefined) {
    classes.push(entry[axis === "v" ? "cutV" : "cutH"])
  }
  state.prevAnchor = anchor
}

function finishAxisCut(
  state: AxisCutState,
  axis: "v" | "h",
  vars: Record<`--_${string}`, string>,
): boolean {
  if (!state.hasAnyActive) return false
  if (!state.hasTransition && state.baseAnchor !== undefined) {
    vars[`--_cut-${axis}`] = state.baseAnchor
  }
  return true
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

  const colsByTier = new Array<number>(tiers.length)
  let cols = columns.base
  for (let t = 0; t < tiers.length; t += 1) {
    cols = advanceCascade(columns, tiers[t], cols)
    colsByTier[t] = cols
  }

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

    const vState = wantsVertical ? createAxisCutState() : undefined
    const hState = wantsHorizontal ? createAxisCutState() : undefined
    const vars: Record<`--_${string}`, string> = {}
    const classes: string[] = []

    const { cell } = candidate
    let colStart = cell.colStart.base
    let rowStart = cell.rowStart.base
    let colSpan = cell.colSpan.base
    let rowSpan = cell.rowSpan.base
    for (let t = 0; t < tiers.length; t += 1) {
      const tierKey = tiers[t]
      const colsAtTier = colsByTier[t]
      colStart = advanceCascade(cell.colStart, tierKey, colStart)
      rowStart = advanceCascade(cell.rowStart, tierKey, rowStart)
      colSpan = advanceCascade(cell.colSpan, tierKey, colSpan)
      rowSpan = advanceCascade(cell.rowSpan, tierKey, rowSpan)

      let vAnchor: string | undefined
      let hAnchor: string | undefined
      if (
        colStart !== "auto" &&
        rowStart !== "auto" &&
        colStart <= colsAtTier
      ) {
        const effColSpan = Math.min(colSpan, colsAtTier - colStart + 1)
        const colEnd = colStart + effColSpan
        const rowEnd = rowStart + rowSpan

        if (vState !== undefined && effColSpan >= 2) {
          vAnchor = makeVerticalAnchorName(colStart, colEnd, rowStart, rowEnd)
          for (let line = colStart + 1; line < colEnd; line += 1) {
            addLineCutSpan(verticalCutsByLine, line, {
              start: rowStart,
              end: rowEnd,
              anchorName: vAnchor,
            })
          }
        }

        if (hState !== undefined && rowSpan >= 2) {
          hAnchor = makeHorizontalAnchorName(rowStart, rowEnd, colStart, colEnd)
          for (let line = rowStart + 1; line < rowEnd; line += 1) {
            addLineCutSpan(horizontalCutsByLine, line, {
              start: colStart,
              end: colEnd,
              anchorName: hAnchor,
            })
          }
        }
      }

      if (vState !== undefined) {
        stepAxisCut(vState, "v", mode, t, tierKey, vAnchor, vars, classes)
      }
      if (hState !== undefined) {
        stepAxisCut(hState, "h", mode, t, tierKey, hAnchor, vars, classes)
      }
    }

    const hasV = vState !== undefined && finishAxisCut(vState, "v", vars)
    const hasH = hState !== undefined && finishAxisCut(hState, "h", vars)
    if (!hasV && !hasH) {
      continue
    }

    const solidAttr = hasV && hasH ? "both" : hasV ? "vertical" : "horizontal"

    cellAssignments.set(candidate.cellIndex, {
      solidAttr,
      vars,
      classes: classes.length > 0 ? classes : EMPTY_CLASSES,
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
