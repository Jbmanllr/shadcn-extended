import type { CSSProperties, ReactNode } from "react"

import {
  CornerMarks,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"
import type { GuideLineInterval } from "@/components/ui/shadcn-extended/grid-clipping"
import type { GridAxis } from "@/components/ui/shadcn-extended/grid-types"

type GuideLineStyle = CSSProperties & {
  "--_g-line": string
  "--_g-seg-start"?: string
  "--_g-seg-end"?: string
  "--_g-seg-span"?: string
  "--_g-tracks"?: string
  "--_g-cut-alive"?: string
}

export interface GridGuidesLayerProps {
  readonly verticalLineCount: number
  readonly horizontalLineCount: number
  readonly columnTrackCount: number
  readonly rowTrackCount: number
  readonly segVertical: boolean
  readonly segHorizontal: boolean
  readonly verticalIntervalsByLine: ReadonlyMap<
    number,
    readonly GuideLineInterval[]
  >
  readonly horizontalIntervalsByLine: ReadonlyMap<
    number,
    readonly GuideLineInterval[]
  >
  readonly cornerMarks: CornerMarksFinish | undefined
  readonly omitGutter?: boolean
  readonly omitCornerMarks?: boolean
}

function renderSegmentedTrackRun(
  axis: GridAxis,
  line: number,
  trackCount: number,
  out: ReactNode[],
): void {
  const prefix = axis === "vertical" ? "v" : "h"
  const count = Math.max(1, trackCount)
  for (let track = 1; track <= count; track += 1) {
    const isLast = track === count
    const style: GuideLineStyle = {
      "--_g-line": String(line),
      "--_g-seg-start": String(track),
      "--_g-seg-end": isLast ? "auto" : String(track + 1),
    }
    out.push(
      <span
        key={`${prefix}-${line}-s${track}`}
        aria-hidden="true"
        data-slot="grid-guide"
        data-axis={axis}
        data-line={line}
        data-segmented=""
        data-seg-start={track === 1 ? "edge" : "gutter"}
        data-seg-end={isLast ? "edge" : "gutter"}
        style={style}
      />,
    )
  }
}

function renderIntervalRun(
  axis: GridAxis,
  line: number,
  intervals: readonly GuideLineInterval[],
  segmented: boolean,
  trackCount: number,
  out: ReactNode[],
): void {
  const prefix = axis === "vertical" ? "v" : "h"
  for (let idx = 0; idx < intervals.length; idx += 1) {
    const interval = intervals[idx]
    const segEnd = interval.end === null ? "auto" : String(interval.end)
    const segSpan =
      !segmented && interval.end !== null
        ? String(interval.end - interval.start)
        : undefined
    const tracks =
      !segmented && axis === "vertical"
        ? String(Math.max(1, trackCount))
        : undefined
    const style: GuideLineStyle = {
      "--_g-line": String(line),
      "--_g-seg-start": String(interval.start),
      "--_g-seg-end": segEnd,
      "--_g-seg-span": segSpan,
      "--_g-tracks": tracks,
      "--_g-cut-alive": interval.cutAliveExpr,
    }
    if (segmented) {
      out.push(
        <span
          key={`${prefix}-${line}-s${interval.start}`}
          aria-hidden="true"
          data-slot="grid-guide"
          data-axis={axis}
          data-line={line}
          data-segmented=""
          data-seg-start={interval.start === 1 ? "edge" : "gutter"}
          data-seg-end={interval.end === null ? "edge" : "gutter"}
          style={style}
        />,
      )
    } else {
      out.push(
        <span
          key={`${prefix}-${line}-w${idx}`}
          aria-hidden="true"
          data-slot="grid-guide"
          data-axis={axis}
          data-line={line}
          data-clipped=""
          data-seg-start={interval.start === 1 ? "edge" : "gutter"}
          data-seg-end={interval.end === null ? "edge" : "gutter"}
          style={style}
        >
          <span aria-hidden="true" data-grid-stroke="" />
        </span>,
      )
    }
  }
}

/**
 * Renders the shared gutter anchor (only when at least one guide exists and not
 * hoisted ahead of mark children), continuous, segmented, or flat rectangular
 * cut-window interior guides, and optional `CornerMarks` via the shared
 * `corner-marks` renderer.
 */
export function GridGuidesLayer({
  verticalLineCount,
  horizontalLineCount,
  columnTrackCount,
  rowTrackCount,
  segVertical,
  segHorizontal,
  verticalIntervalsByLine,
  horizontalIntervalsByLine,
  cornerMarks,
  omitGutter = false,
  omitCornerMarks = false,
}: GridGuidesLayerProps): ReactNode {
  const needsGutter =
    !omitGutter && (verticalLineCount > 0 || horizontalLineCount > 0)
  const hasGuides = verticalLineCount > 0 || horizontalLineCount > 0
  const showCornerMarks = !omitCornerMarks && cornerMarks !== undefined
  if (!needsGutter && !hasGuides && !showCornerMarks) {
    return null
  }

  const guides: ReactNode[] = []

  if (needsGutter) {
    guides.push(
      <span key="grid-gutter" aria-hidden="true" data-grid-gutter="" />,
    )
  }

  for (let line = 2; line <= verticalLineCount + 1; line += 1) {
    const intervals = verticalIntervalsByLine.get(line)
    if (intervals !== undefined) {
      renderIntervalRun(
        "vertical",
        line,
        intervals,
        segVertical,
        rowTrackCount,
        guides,
      )
    } else if (segVertical) {
      renderSegmentedTrackRun("vertical", line, rowTrackCount, guides)
    } else {
      const lineStyle: GuideLineStyle = { "--_g-line": String(line) }
      guides.push(
        <span
          key={`v-${line}`}
          aria-hidden="true"
          data-slot="grid-guide"
          data-axis="vertical"
          data-line={line}
          style={lineStyle}
        />,
      )
    }
  }

  for (let line = 2; line <= horizontalLineCount + 1; line += 1) {
    const intervals = horizontalIntervalsByLine.get(line)
    if (intervals !== undefined) {
      renderIntervalRun(
        "horizontal",
        line,
        intervals,
        segHorizontal,
        columnTrackCount,
        guides,
      )
    } else if (segHorizontal) {
      renderSegmentedTrackRun("horizontal", line, columnTrackCount, guides)
    } else {
      const lineStyle: GuideLineStyle = { "--_g-line": String(line) }
      guides.push(
        <span
          key={`h-${line}`}
          aria-hidden="true"
          data-slot="grid-guide"
          data-axis="horizontal"
          data-line={line}
          style={lineStyle}
        />,
      )
    }
  }

  if (showCornerMarks) {
    guides.push(<CornerMarks key="grid-corners" finish={cornerMarks} />)
  }

  return guides
}
