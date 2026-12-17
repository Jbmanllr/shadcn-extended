"use client"

import {
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type CSSProperties,
} from "react"

import { GRID_DECORATION_MARKER } from "@/components/ui/shadcn-extended/grid"
import {
  registerGridDetector,
  type GridIntersectionsState,
} from "@/components/ui/shadcn-extended/grid-intersections-engine"
import {
  encodeArms,
  type DetectedIntersection,
  type GridIntersectionArms,
  type GridIntersectionExposed,
  type GridIntersectionSnapshot,
} from "@/components/ui/shadcn-extended/grid-intersections-geometry"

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

function isGridIntersectionsFinish(
  value: unknown,
): value is GridIntersectionsFinish {
  return typeof value === "string" && FINISH_SET.has(value)
}

function resolveGridIntersectionsFinish(
  value: unknown,
): GridIntersectionsFinish {
  return isGridIntersectionsFinish(value) ? value : "crosshair"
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

interface GridIntersectionsMarksProps {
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
    if (
      reservedKeys.has(point.key) ||
      point.aliases?.some((key) => reservedKeys.has(key))
    ) {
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
function GridIntersectionsMarks({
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

type GridIntersectionsOwnProps = {
  /** Mark finish drawn at eligible automatic junctions. Defaults to `"crosshair"`. */
  readonly finish?: GridIntersectionsFinish | undefined
  /** Optional inline styles (such as `--mark-*` token overrides). */
  readonly style?: CSSProperties | undefined
  /** Decorative void component; accepts no children. */
  readonly children?: never
  /** Omitted in V1 per ADR-0032. */
  readonly render?: never
  /** Omitted in V1 per ADR-0032. */
  readonly asChild?: never
  /** Managed internally for accessibility tree exclusion. */
  readonly "aria-hidden"?: never
  /** Managed internally for tab order exclusion. */
  readonly tabIndex?: never
  /** Reserved public slot attribute managed by `GridIntersections`. */
  readonly "data-slot"?: never
  /** Reserved finish attribute managed by `GridIntersections`. */
  readonly "data-finish"?: never
  /** Reserved ownership attribute managed by `GridIntersections`. */
  readonly "data-active"?: never
}

export type GridIntersectionsProps = Omit<
  ComponentPropsWithoutRef<"span">,
  keyof GridIntersectionsOwnProps
> &
  GridIntersectionsOwnProps

const INITIAL_STATE: GridIntersectionsState = {
  active: false,
  snapshot: null,
  reservedKeys: new Set<string>(),
}

/**
 * Experimental client-only automatic intersection detector for `Grid`
 * (ADR-0032, ADR-0036). Mount inside a `Grid` to mark visible crossings,
 * T-junctions, and corners after hydration while preserving explicit
 * `GridMark` and `CornerMarks` precedence.
 */
export function GridIntersections({
  finish,
  className,
  style,
  children: _ignoredChildren,
  render: _ignoredRender,
  asChild: _ignoredAsChild,
  "aria-hidden": _ignoredAriaHidden,
  tabIndex: _ignoredTabIndex,
  "data-slot": _ignoredSlot,
  "data-finish": _ignoredFinish,
  "data-active": _ignoredActive,
  ...props
}: GridIntersectionsProps) {
  const anchorRef = useRef<HTMLSpanElement | null>(null)
  const [state, setState] = useState<GridIntersectionsState>(INITIAL_STATE)
  const resolvedFinish = resolveGridIntersectionsFinish(finish)

  useEffect(() => {
    const anchorEl = anchorRef.current
    if (!anchorEl) {
      return
    }
    const gridEl = anchorEl.closest<HTMLElement>('[data-slot="grid"]')
    if (!gridEl) {
      return
    }
    const unregister = registerGridDetector(gridEl, {
      anchorEl,
      onState: setState,
    })
    return () => {
      unregister()
    }
  }, [])

  return (
    <span
      {...props}
      ref={anchorRef}
      aria-hidden="true"
      data-slot="grid-intersections"
      data-finish={resolvedFinish}
      {...(state.active ? { "data-active": "true" } : {})}
      className={className}
      style={style}
    >
      {state.active ? (
        <GridIntersectionsMarks
          snapshot={state.snapshot}
          reservedKeys={state.reservedKeys}
          finish={resolvedFinish}
        />
      ) : null}
    </span>
  )
}

Object.assign(GridIntersections, { [GRID_DECORATION_MARKER]: true })
