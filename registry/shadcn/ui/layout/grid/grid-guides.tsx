import type { CSSProperties, ReactNode } from "react"

import {
  resolveCascadeAtTier,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
import type { GuideLineInterval } from "@/components/ui/shadcn-extended/grid-clipping"
import type { GridDeclarationSummary } from "@/components/ui/shadcn-extended/grid-declarations"
import {
  buildTierGeometrySignature,
  collectRowEnds,
  estimateGridRowCeiling,
  resolveCellsAtTier,
} from "@/components/ui/shadcn-extended/grid-geometry"
import type { GridAxis } from "@/components/ui/shadcn-extended/grid-types"

type GuideLineStyle = CSSProperties & {
  "--_g-line": string
  "--_g-seg-start"?: string | undefined
  "--_g-seg-end"?: string | undefined
  "--_g-cut-alive"?: string | undefined
  "--_g-row"?: string | undefined
  "--_g-next"?: string | undefined
}

// A missing absolute grid line falls back to the full height. Probe the
// line after each candidate row so trailing padding or unused space cannot
// be mistaken for another track. The first row needs no interior boundary.
function rowAnchor(row: number) {
  return `--_g-row-${row}`
}

function gridRowProbes(count: number) {
  // Share each line check across both axes and every segment of its row.
  const variables: Record<string, string> = {}
  const nodes = Array.from({ length: count - 1 }, (_, index) => {
    const row = index + 2
    const anchor = rowAnchor(row)
    variables[anchor] =
      `sign(anchor-size(--_grid-host block) - anchor-size(${anchor} block))`
    const style: GuideLineStyle = {
      "--_g-line": String(row + 1),
      "--_g-row": anchor,
    }
    return <span key={row} style={style} />
  })
  const lineAnchor = (line: number) =>
    line >= 3 && line <= count + 1 ? rowAnchor(line - 1) : undefined
  return { variables, nodes, lineAnchor }
}

interface GridRowInputs {
  declarations: GridDeclarationSummary
  columns: ResolvedResponsive<number>
  rows: ResolvedResponsive<number | undefined>
  orderedModeKeys: readonly string[]
  tiers: readonly string[]
  guideRows: number | undefined
  needsGuides: boolean
  followsEnd: boolean
}

type RowLayout = ReturnType<typeof estimateGridRowCeiling> & {
  columns: number
  rows: number | undefined
}

// A count is safe only when the active CSS tracks identify it uniquely.
// Otherwise let the native lines decide, even with unused block space.
function activeRowCount(layouts: RowLayout[], cellCount: number) {
  if (layouts.every((layout) => layout.rows === layout.ceiling)) {
    return "var(--_grid-rows)"
  }
  if (layouts.every((layout) => layout.autoSingles)) {
    return `max(var(--_grid-rows, 0), round(up, ${cellCount} / var(--_grid-cols)))`
  }
  const byColumns = new Map<number, number>()
  for (const { columns, ceiling, uncertain } of layouts) {
    if (
      uncertain ||
      (byColumns.has(columns) && byColumns.get(columns) !== ceiling)
    )
      return undefined
    byColumns.set(columns, ceiling)
  }
  return Array.from(
    byColumns,
    ([cols, count]) =>
      `${count} * (1 - sign(abs(var(--_grid-cols) - ${cols})))`,
  ).join(" + ")
}

export function planGridRows({
  declarations,
  columns,
  rows,
  orderedModeKeys,
  tiers,
  guideRows,
  needsGuides,
  followsEnd,
}: GridRowInputs) {
  const rowEnds = followsEnd ? new Set<number>() : undefined
  const hint =
    needsGuides && declarations.hasOpaqueChildren ? guideRows : undefined
  let rowCount = hint ?? 0
  let extraSlots = 0
  let activeRows: string | undefined
  let probe = declarations.hasOpaqueChildren || declarations.hasConditionalCells
  if (needsGuides || rowEnds) {
    const seen = tiers.length > 1 ? new Set<string>() : undefined
    const layouts: RowLayout[] = []
    for (const tier of tiers) {
      const cols = resolveCascadeAtTier(columns, tier, orderedModeKeys)
      const explicit = resolveCascadeAtTier(rows, tier, orderedModeKeys)
      const cells = resolveCellsAtTier(
        declarations.cells,
        cols,
        tier,
        orderedModeKeys,
      )
      if (seen) {
        const signature = buildTierGeometrySignature(cols, explicit, cells)
        if (seen.has(signature)) continue
        seen.add(signature)
      }
      const estimate = estimateGridRowCeiling(cols, explicit, cells)
      rowCount = Math.max(rowCount, estimate.ceiling)
      if (rowEnds && estimate.ceiling > (explicit ?? 0)) {
        if (probe || estimate.uncertain)
          collectRowEnds(rowEnds, cells, estimate.ceiling, cols, explicit)
        else rowEnds.add(estimate.ceiling)
      }
      if (seen) layouts.push({ ...estimate, columns: cols, rows: explicit })
      else {
        extraSlots = estimate.extraSlots
        probe ||= !!estimate.uncertain && estimate.ceiling > (explicit ?? 0)
      }
    }
    if (seen && needsGuides && !probe && rowCount > 1) {
      activeRows = activeRowCount(layouts, declarations.cells.length)
      probe = activeRows === undefined
    }
  }

  // A hint only prepares candidates. It cannot create a line in CSS.
  if (rowEnds && hint) {
    for (let row = 2; row <= hint; row++) rowEnds.add(row)
  }
  const needsFlow = declarations.hasOpaqueChildren && hint === undefined
  const probes =
    needsGuides &&
    probe &&
    rowCount > 1 &&
    rowCount > (rows.isResponsive ? 0 : (rows.base ?? 0))
      ? gridRowProbes(rowCount)
      : undefined
  return { rowCount, rowEnds, extraSlots, activeRows, probes, needsFlow }
}

export interface GridGuidesLayerProps {
  readonly verticalLineCount: number
  readonly horizontalLineCount: number
  readonly columnTrackCount: number
  readonly rowTrackCount: number
  readonly segVertical: boolean
  readonly segHorizontal: boolean
  readonly probeRows: boolean
  readonly flowGuides: boolean
  readonly flowSegments: boolean
  readonly trailingRows: number
  readonly verticalIntervalsByLine: ReadonlyMap<
    number,
    readonly GuideLineInterval[]
  >
  readonly horizontalIntervalsByLine: ReadonlyMap<
    number,
    readonly GuideLineInterval[]
  >
}

// A cut partitions the line into intervals. Otherwise a segmented line
// has one interval per track and a continuous line needs only one box.
function renderGuideLine(
  out: ReactNode[],
  axis: GridAxis,
  line: number,
  intervals: readonly GuideLineInterval[] | undefined,
  segmentCount: number | undefined,
  probeRows: boolean,
  flow = false,
): void {
  const vertical = axis === "vertical"
  const segmented = segmentCount !== undefined
  const clipped = !segmented && intervals !== undefined
  const split = segmented || clipped
  const prefix = `${vertical ? "v" : "h"}-${line}`
  const count = intervals?.length ?? Math.max(1, segmentCount ?? 1)
  for (let index = 0; index < count; index += 1) {
    const interval = intervals?.[index]
    const start = interval?.start ?? index + 1
    const end = interval ? interval.end : index + 1 === count ? null : start + 1
    const checkRow = probeRows && (!vertical || segmented)
    const style: GuideLineStyle = {
      "--_g-line": String(line),
      "--_g-seg-start": split ? String(start) : undefined,
      "--_g-seg-end": split ? (end === null ? "auto" : String(end)) : undefined,
      "--_g-cut-alive": interval?.cutAliveExpr,
      "--_g-row":
        checkRow && (!vertical || start > 1)
          ? `var(${rowAnchor(vertical ? start : line)})`
          : undefined,
      "--_g-next":
        checkRow && vertical && end !== null
          ? `var(${rowAnchor(end)})`
          : undefined,
    }
    out.push(
      <span
        key={split ? `${prefix}-${segmented ? "s" : "w"}${start}` : prefix}
        aria-hidden="true"
        data-slot="grid-guide"
        data-axis={axis}
        data-line={line}
        data-flow={flow ? "" : undefined}
        data-segmented={segmented ? "" : undefined}
        data-clipped={clipped ? "" : undefined}
        data-seg-start={split ? (start === 1 ? "edge" : "gutter") : undefined}
        data-seg-end={split ? (end === null ? "edge" : "gutter") : undefined}
        style={style}
      />,
    )
  }
}

/**
 * Renders continuous, segmented, or flat rectangular cut-window interior
 * guides for `Grid`.
 */
export function GridGuidesLayer({
  verticalLineCount,
  horizontalLineCount,
  columnTrackCount,
  rowTrackCount,
  segVertical,
  segHorizontal,
  probeRows,
  flowGuides,
  flowSegments,
  trailingRows,
  verticalIntervalsByLine,
  horizontalIntervalsByLine,
}: GridGuidesLayerProps): readonly ReactNode[] | null {
  if (!flowGuides && verticalLineCount <= 0 && horizontalLineCount <= 0) {
    return null
  }

  const guides: ReactNode[] = []
  // One box resolves percentage insets against the full Grid on both axes.
  // Segmented guides resolve their own insets within each track.
  if (
    (!segVertical && verticalIntervalsByLine.size > 0) ||
    (!segHorizontal && horizontalIntervalsByLine.size > 0)
  ) {
    guides.push(<span key="inset" aria-hidden="true" data-slot="grid-inset" />)
  }

  for (let line = 2; line <= verticalLineCount + 1; line += 1) {
    renderGuideLine(
      guides,
      "vertical",
      line,
      verticalIntervalsByLine.get(line),
      segVertical ? rowTrackCount : undefined,
      probeRows,
    )
    if (flowSegments) {
      // Interior rows include two half gutters. The last row has only one.
      for (const part of ["middle", "last"]) {
        const style: GuideLineStyle = { "--_g-line": String(line) }
        guides.push(
          <span
            key={`v-${line}-${part}`}
            aria-hidden="true"
            data-slot="grid-guide"
            data-axis="vertical"
            data-line={line}
            data-segmented=""
            data-flow={part}
            style={style}
          />,
        )
      }
    }
  }

  // An opaque group may emit more rows than its declarations reveal.
  // Two interleaved runs follow odd and even boundaries independently.
  const lastLine = horizontalLineCount + 1 + (flowGuides ? 2 : 0)
  for (let line = 2; line <= lastLine; line += 1) {
    renderGuideLine(
      guides,
      "horizontal",
      line,
      horizontalIntervalsByLine.get(line),
      segHorizontal ? columnTrackCount : undefined,
      probeRows,
      line > horizontalLineCount + 1,
    )
  }

  // When the opaque group paints irregular rows, its anchors stop at the
  // last grouped cell. Complete the run on native lines from the end.
  for (let i = 0; i < trailingRows; i++) {
    const style: GuideLineStyle = {
      "--_g-line": `calc(var(--_g-flow-rows) - ${i})`,
      "--_g-row":
        "min(sign(anchor-size(--_g-boundary block, 0px)), var(--_g-line) - var(--_g-before-tail))",
    }
    guides.push(
      <span
        key={`tail-${i}`}
        aria-hidden="true"
        data-slot="grid-guide"
        data-axis="horizontal"
        style={style}
      />,
    )
  }

  return guides
}
