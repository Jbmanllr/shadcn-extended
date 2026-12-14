import type { CSSProperties } from "react"

import type {
  DetectedIntersection,
  GridIntersectionArms,
  GridIntersectionExposed,
  GridIntersectionSnapshot,
} from "@/components/ui/shadcn-extended/grid-intersections-engine"

export const GRID_INTERSECTIONS_FINISHES = [
  "none",
  "crosshair",
  "dots",
  "brackets",
  "extend",
  "crop",
] as const

export type GridIntersectionsFinish =
  (typeof GRID_INTERSECTIONS_FINISHES)[number]

const FINISH_SET: ReadonlySet<string> = new Set(GRID_INTERSECTIONS_FINISHES)

export function resolveGridIntersectionsFinish(
  value: unknown,
): GridIntersectionsFinish {
  if (typeof value === "string" && FINISH_SET.has(value)) {
    return value as GridIntersectionsFinish
  }
  return "crosshair"
}

function encodeArms(arms: GridIntersectionArms): string {
  return (
    (arms.top ? "t" : "") +
    (arms.right ? "r" : "") +
    (arms.bottom ? "b" : "") +
    (arms.left ? "l" : "")
  )
}

function encodeHorizontalArm(
  arms: GridIntersectionArms,
): "both" | "left" | "right" {
  if (arms.left && arms.right) return "both"
  return arms.left ? "left" : "right"
}

function encodeVerticalArm(
  arms: GridIntersectionArms,
): "both" | "top" | "bottom" {
  if (arms.top && arms.bottom) return "both"
  return arms.top ? "top" : "bottom"
}

function encodeExposedHorizontal(
  exposed: GridIntersectionExposed,
): "left" | "right" | undefined {
  if (exposed.left) return "left"
  if (exposed.right) return "right"
  return undefined
}

function encodeExposedVertical(
  exposed: GridIntersectionExposed,
): "top" | "bottom" | undefined {
  if (exposed.top) return "top"
  if (exposed.bottom) return "bottom"
  return undefined
}

function countExposedStrokes(exposed: GridIntersectionExposed): number {
  return (
    (exposed.top ? 1 : 0) +
    (exposed.right ? 1 : 0) +
    (exposed.bottom ? 1 : 0) +
    (exposed.left ? 1 : 0)
  )
}

type MarkPositionStyle = CSSProperties & {
  "--_gi-x": string
  "--_gi-y": string
}

export interface GridIntersectionsMarksProps {
  readonly snapshot: GridIntersectionSnapshot | null
  readonly reservedKeys: ReadonlySet<string>
  readonly finish: GridIntersectionsFinish
}

export function filterMarksForFinish(
  points: readonly DetectedIntersection[],
  reservedKeys: ReadonlySet<string>,
  finish: GridIntersectionsFinish,
): readonly DetectedIntersection[] {
  if (finish === "none" || points.length === 0) {
    return []
  }
  const outwardOnly = finish === "extend" || finish === "crop"
  const out: DetectedIntersection[] = []
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i]
    if (reservedKeys.has(point.key)) {
      continue
    }
    if (outwardOnly && countExposedStrokes(point.exposed) === 0) {
      continue
    }
    out.push(point)
  }
  return out
}

/**
 * Pure presentation layer rendering automatic intersection marks from the
 * Grid's cached geometry snapshot. Changing `finish` or `--mark-*` tokens
 * never re-reads DOM geometry or re-runs intersection detection.
 */
export function GridIntersectionsMarks({
  snapshot,
  reservedKeys,
  finish,
}: GridIntersectionsMarksProps) {
  if (!snapshot || finish === "none") {
    return null
  }

  const visiblePoints = filterMarksForFinish(
    snapshot.points,
    reservedKeys,
    finish,
  )
  if (visiblePoints.length === 0) {
    return null
  }

  const outwardOnly = finish === "extend" || finish === "crop"

  return visiblePoints.map((point) => {
    const posStyle: MarkPositionStyle = {
      "--_gi-x": `${point.x}px`,
      "--_gi-y": `${point.y}px`,
    }

    if (outwardOnly) {
      const eh = encodeExposedHorizontal(point.exposed)
      const ev = encodeExposedVertical(point.exposed)
      const strokes = countExposedStrokes(point.exposed)
      return (
        <span
          key={point.key}
          aria-hidden="true"
          data-slot="grid-intersection-mark"
          data-finish={finish}
          data-point={point.key}
          data-arms={encodeArms(point.arms)}
          data-strokes={strokes}
          {...(eh ? { "data-eh": eh } : {})}
          {...(ev ? { "data-ev": ev } : {})}
          style={posStyle}
        />
      )
    }

    if (finish === "brackets") {
      return (
        <span
          key={point.key}
          aria-hidden="true"
          data-slot="grid-intersection-mark"
          data-finish="brackets"
          data-point={point.key}
          data-arms={encodeArms(point.arms)}
          data-h={encodeHorizontalArm(point.arms)}
          data-v={encodeVerticalArm(point.arms)}
          style={posStyle}
        />
      )
    }

    return (
      <span
        key={point.key}
        aria-hidden="true"
        data-slot="grid-intersection-mark"
        data-finish={finish}
        data-point={point.key}
        data-arms={encodeArms(point.arms)}
        style={posStyle}
      />
    )
  })
}
