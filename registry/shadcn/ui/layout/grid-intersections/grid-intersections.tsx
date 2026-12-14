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
  GRID_INTERSECTIONS_FINISHES,
  GridIntersectionsMarks,
  resolveGridIntersectionsFinish,
  type GridIntersectionsFinish,
} from "@/components/ui/shadcn-extended/grid-intersections-marks"

export { GRID_INTERSECTIONS_FINISHES, type GridIntersectionsFinish }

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
