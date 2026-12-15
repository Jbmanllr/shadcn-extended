import type { CSSProperties, ReactNode } from "react"

import type { GuideLineInterval } from "@/components/ui/shadcn-extended/grid-clipping"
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

export function gridRowProbes(count: number) {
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
  return { variables, nodes }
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

  return guides
}
