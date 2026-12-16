import type { CSSProperties, ReactNode } from "react"

import type { GridResponsiveMode } from "@/components/ui/shadcn-extended/grid-breakpoints"
import {
  EMPTY_GRID_CLIPPING_PLAN,
  EMPTY_INTERVAL_MAP,
  partitionAxisGuideIntervals,
  planGridClipping,
  type GuideLineInterval,
} from "@/components/ui/shadcn-extended/grid-clipping"
import type { GridDeclarationSummary } from "@/components/ui/shadcn-extended/grid-declarations"
import {
  buildTierGeometrySignature,
  collectRowEnds,
  createTierCellCursor,
  estimateGridRowCeiling,
  type GridAxis,
  type ResolvedGridAxis,
} from "@/components/ui/shadcn-extended/grid-geometry"
import {
  advanceCascade,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-responsive"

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
function rowAnchor(row: number): `--_g-row-${number}` {
  return `--_g-row-${row}`
}

function gridRowProbes(count: number) {
  // Share each line check across both axes and every segment of its row.
  const variables: Record<`--_${string}`, string> = {}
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

interface GridGuideInputs {
  declarations: GridDeclarationSummary
  rows: ResolvedResponsive<number | undefined>
  mode: GridResponsiveMode
  guides: ResolvedGridAxis
  segmentedGuides: ResolvedGridAxis
  guideRows: number | undefined
  followsEnd: boolean
}

type RowLayout = ReturnType<typeof estimateGridRowCeiling> & {
  columns: number
  rows: number | undefined
}

// A count is safe only when the active CSS tracks identify it uniquely.
// Otherwise let the native lines decide, even with unused block space.
function activeRowCount(layouts: RowLayout[], cellCount: number) {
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

function planGridRows(
  { declarations, rows, guideRows, followsEnd }: GridGuideInputs,
  needsGuides: boolean,
) {
  const { tiers, colsByTier } = declarations
  const rowEnds = followsEnd ? new Set<number>() : undefined
  const hint =
    needsGuides && declarations.hasOpaqueChildren ? guideRows : undefined
  let rowCount = hint ?? 0
  let extraSlots = 0
  let activeRows: string | undefined
  let probe = declarations.hasOpaqueChildren || declarations.hasConditionalCells
  if (needsGuides || rowEnds) {
    const seen = tiers.length > 1 ? new Set<string>() : undefined
    const layouts: RowLayout[] | undefined = seen ? [] : undefined
    const nextTierCells = createTierCellCursor(declarations.cells)
    let explicit = rows.base
    for (let t = 0; t < tiers.length; t += 1) {
      const tier = tiers[t]!
      const cols = colsByTier[t]!
      if (t > 0) explicit = advanceCascade(rows, tier, explicit)
      const cells = nextTierCells(tier, cols)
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
      if (layouts) layouts.push({ ...estimate, columns: cols, rows: explicit })
      else {
        extraSlots = estimate.extraSlots
        probe ||= !!estimate.uncertain && estimate.ceiling > (explicit ?? 0)
      }
    }
    if (layouts && needsGuides && rowCount > 1) {
      // Explicit grid-template-rows covering every tier's ceiling cannot
      // collapse when conditional cells are hidden.
      if (
        !declarations.hasOpaqueChildren &&
        layouts.every((layout) => layout.rows === layout.ceiling)
      ) {
        activeRows = "var(--_grid-rows)"
        probe = false
      } else if (!probe) {
        activeRows = activeRowCount(layouts, declarations.cells.length)
        probe = activeRows === undefined
      }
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

// Only the declaration module applies cuts and protection to children.
// End marks need row ends even without guides and reuse any available probes.
export function planGridGuides(inputs: GridGuideInputs) {
  const { declarations, mode, guides, segmentedGuides } = inputs
  const showVertical = guides === "both" || guides === "vertical"
  const showHorizontal = guides === "both" || guides === "horizontal"
  const segVertical =
    segmentedGuides === "both" || segmentedGuides === "vertical"
  const segHorizontal =
    segmentedGuides === "both" || segmentedGuides === "horizontal"

  const verticalLineCount = showVertical
    ? Math.max(0, declarations.maxCols - 1)
    : 0
  const needsVerticalRows = segVertical && verticalLineCount > 0
  const { rowCount, rowEnds, extraSlots, activeRows, probes, needsFlow } =
    planGridRows(inputs, showHorizontal || needsVerticalRows)
  const horizontalLineCount = showHorizontal ? Math.max(0, rowCount - 1) : 0
  const clippingPlan =
    declarations.cutCandidates.length > 0 && (showVertical || showHorizontal)
      ? planGridClipping({
          colsByTier: declarations.colsByTier,
          mode,
          tiers: declarations.tiers,
          showVertical,
          showHorizontal,
          candidates: declarations.cutCandidates,
        })
      : EMPTY_GRID_CLIPPING_PLAN

  const verticalIntervalsByLine = clippingPlan.hasVerticalCuts
    ? partitionAxisGuideIntervals(
        clippingPlan.verticalCutsByLine,
        rowCount,
        segVertical,
      )
    : EMPTY_INTERVAL_MAP
  const horizontalIntervalsByLine = clippingPlan.hasHorizontalCuts
    ? partitionAxisGuideIntervals(
        clippingPlan.horizontalCutsByLine,
        declarations.maxCols,
        segHorizontal,
      )
    : EMPTY_INTERVAL_MAP

  const flowGuides = showHorizontal && needsFlow
  const flowSegments = needsVerticalRows && needsFlow
  const anchorCells = flowGuides && !segHorizontal
  const protectCells = anchorCells && declarations.directCellCount > 0
  let trailingCells = 0
  if (protectCells) {
    while (declarations.cells.at(-1 - trailingCells)?.isDirectCell)
      trailingCells++
  }

  const hasGuides =
    flowGuides || verticalLineCount > 0 || horizontalLineCount > 0
  const gutterMode = anchorCells ? "flow" : probes || activeRows ? "rows" : ""

  let variables: Record<`--_${string}`, string> | undefined
  let nodes: readonly ReactNode[] | null = null

  if (hasGuides) {
    const guideVars: Record<`--_${string}`, string> = {}
    const probeRows = probes !== undefined
    if (activeRows) guideVars["--_g-rows"] = activeRows
    if (trailingCells)
      guideVars["--_g-before-tail"] =
        `max(var(--_g-flow-row), round(up, (sibling-count() - var(--_g-decorations) - ${trailingCells}) / var(--_grid-cols)))`
    if (flowSegments) guideVars["--_g-first-extra"] = String(rowCount + 1)
    if (anchorCells) guideVars["--_g-flow-row"] = String(rowCount)
    variables = guideVars

    const guideNodes: ReactNode[] = []
    // One box resolves percentage insets against the full Grid on both axes.
    // Segmented guides resolve their own insets within each track.
    if (
      (!segVertical && verticalIntervalsByLine.size > 0) ||
      (!segHorizontal && horizontalIntervalsByLine.size > 0)
    ) {
      guideNodes.push(
        <span key="inset" aria-hidden="true" data-slot="grid-inset" />,
      )
    }

    for (let line = 2; line <= verticalLineCount + 1; line += 1) {
      renderGuideLine(
        guideNodes,
        "vertical",
        line,
        verticalIntervalsByLine.get(line),
        segVertical ? rowCount : undefined,
        probeRows,
      )
      if (flowSegments) appendVerticalFlow(guideNodes, line)
    }

    // An opaque group may emit more rows than its declarations reveal.
    // Two interleaved runs follow odd and even boundaries independently.
    const lastLine = horizontalLineCount + 1 + (flowGuides ? 2 : 0)
    for (let line = 2; line <= lastLine; line += 1) {
      renderGuideLine(
        guideNodes,
        "horizontal",
        line,
        horizontalIntervalsByLine.get(line),
        segHorizontal ? declarations.maxCols : undefined,
        probeRows,
        line > horizontalLineCount + 1,
      )
    }

    if (trailingCells)
      appendTrailingGuides(guideNodes, trailingCells, declarations.colsByTier)
    nodes = guideNodes
  }

  return {
    clippingPlan,
    protectCells,
    rowEnds,
    probes,
    extraSlots,
    needsDecorationCount: flowGuides || flowSegments,
    gutterMode: hasGuides ? gutterMode : undefined,
    variables,
    nodes,
  }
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

function appendVerticalFlow(guides: ReactNode[], line: number) {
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

function appendTrailingGuides(
  guides: ReactNode[],
  trailingCells: number,
  colsByTier: readonly number[],
) {
  // When the opaque group paints irregular rows, its anchors stop at the
  // last grouped cell. Complete the run on native lines from the end.
  const trailingRows = Math.ceil(trailingCells / Math.min(...colsByTier))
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
}
