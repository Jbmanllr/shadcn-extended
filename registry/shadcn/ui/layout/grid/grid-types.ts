import type { ComponentProps, CSSProperties } from "react"

import {
  CORNER_MARKS_FINISHES,
  type CornerMarksFinish,
  type CornerMarksOption,
} from "@/components/ui/shadcn-extended/corner-marks"
import {
  isFinitePositiveInt,
  normalizeColumns,
  normalizeRows,
  normalizeSpan,
  normalizeStart,
  warnGridDev,
  type GridModeBreakpoint,
  type GridResponsiveMode,
  type GridResponsiveValue,
  type GridStartValue,
} from "@/components/ui/shadcn-extended/grid-breakpoints"

export {
  isFinitePositiveInt,
  normalizeColumns,
  normalizeRows,
  normalizeSpan,
  normalizeStart,
  warnGridDev,
  type GridResponsiveMode,
  type GridStartValue,
}

export const GRID_ELEMENTS = [
  "div",
  "section",
  "article",
  "aside",
  "header",
  "footer",
  "main",
  "nav",
  "form",
] as const

export type GridElement = (typeof GRID_ELEMENTS)[number]

export const GRID_CELL_ELEMENTS = [...GRID_ELEMENTS, "a", "button"] as const

export type GridCellElement = (typeof GRID_CELL_ELEMENTS)[number]

export type GridAxis = "horizontal" | "vertical"

export type GridFrame = boolean | GridAxis

export type GridGuides = boolean | GridAxis

export type GridSolid = boolean | GridAxis

export type GridCornerMarks = CornerMarksOption

export type GridCellPattern = "hatched" | "dotted"

export type GridMarkFinish = "crosshair" | "dots"

/**
 * Public decoration marker symbol used by optional out-of-flow Grid children
 * (such as `GridIntersections`) so `Grid` skips them when estimating row
 * boundaries without importing detector code.
 */
export const GRID_DECORATION_MARKER: unique symbol = Symbol.for(
  "shadcn-extended.grid.decoration",
) as typeof GRID_DECORATION_MARKER

type GridOwnProps<
  T extends GridElement = "div",
  M extends GridResponsiveMode = "container",
> = {
  /** Native HTML element rendered for the track host. Defaults to `"div"`. */
  readonly as?: T | undefined
  /** Responsive query mode (`"container"` default, or `"viewport"`). */
  readonly responsive?: M | undefined
  /** Declared column count (finite positive integer or responsive object requiring `base`). Defaults to `1`. */
  readonly columns?:
    GridResponsiveValue<number, GridModeBreakpoint<NoInfer<M>>> | undefined
  /** Minimum explicit row count (finite positive integer or responsive object requiring `base`). Omit for content-created rows. */
  readonly rows?:
    GridResponsiveValue<number, GridModeBreakpoint<NoInfer<M>>> | undefined
  /** Maximum rows across layouts when a child component returns multiple cells. Does not reserve tracks. */
  readonly guideRows?: number | undefined
  /** Class name applied to the outer `[data-slot="grid-scope"]` wrapper when container queries are active. */
  readonly scopeClassName?: string | undefined
  /** Outer perimeter strokes. Defaults to `true` (all four sides). */
  readonly frame?: GridFrame | undefined
  /** Continuous interior guide axes. Defaults to `true` (both axes). */
  readonly guides?: GridGuides | undefined
  /** Segments enabled guide axes per track so insets open at crossings. Defaults to `false`. */
  readonly segmentedGuides?: GridGuides | undefined
  /** Corner marks finish rendered via the shared `CornerMarks` renderer. Defaults to `"none"`. */
  readonly cornerMarks?: GridCornerMarks | undefined
  /** Optional inline styles merged with Grid's private track custom properties. */
  readonly style?: CSSProperties | undefined
  /** Omitted in V1 per ADR-0032; use `as` with a supported native host. */
  readonly render?: never
  /** Omitted in V1 per ADR-0032; use `as` with a supported native host. */
  readonly asChild?: never
  /** Reserved public slot attribute managed by `Grid`. */
  readonly "data-slot"?: never
  /** Reserved frame eligibility attribute managed by `Grid`. */
  readonly "data-frame"?: never
  /** Reserved guide eligibility attribute managed by `Grid`. */
  readonly "data-guides"?: never
  /** Reserved segmented guides attribute managed by `Grid`. */
  readonly "data-segmented-guides"?: never
  /** Reserved responsive mode attribute managed by `Grid`. */
  readonly "data-responsive"?: never
  /** Reserved corner marks finish attribute managed by `Grid`. */
  readonly "data-corner-marks"?: never
}

export type GridProps<
  T extends GridElement = "div",
  M extends GridResponsiveMode = "container",
> = Omit<ComponentProps<T>, keyof GridOwnProps<T, M>> & GridOwnProps<T, M>

type GridCellBaseOwnProps<
  T extends GridCellElement = "div",
  M extends GridResponsiveMode = GridResponsiveMode,
> = {
  /** Native HTML element rendered for the cell. Defaults to `"div"`. */
  readonly as?: T | undefined
  /** Requested column span (finite positive integer or responsive object requiring `base`, clamped to available columns). */
  readonly colSpan?:
    GridResponsiveValue<number, GridModeBreakpoint<NoInfer<M>>> | undefined
  /** Requested row span (finite positive integer or responsive object requiring `base`). */
  readonly rowSpan?:
    GridResponsiveValue<number, GridModeBreakpoint<NoInfer<M>>> | undefined
  /** Optional cell background pattern (`"hatched"` or `"dotted"`). Plain when omitted. */
  readonly pattern?: GridCellPattern | undefined
  /** Optional class name merged with GridCell's responsive placement utilities. */
  readonly className?: string | undefined
  /** Optional inline styles merged with GridCell's private placement custom properties. */
  readonly style?: CSSProperties | undefined
  /** Omitted in V1 per ADR-0032; use `as` with a supported native host. */
  readonly render?: never
  /** Omitted in V1 per ADR-0032; use `as` with a supported native host. */
  readonly asChild?: never
  /** Reserved public slot attribute managed by `GridCell`. */
  readonly "data-slot"?: never
  /** Reserved pattern attribute managed by `GridCell`. */
  readonly "data-pattern"?: never
  /** Reserved clipping attribute managed by `GridCell`. */
  readonly "data-solid"?: never
  /** Reserved square unit-cell reference attribute managed by `GridCell`. */
  readonly "data-unit-cell"?: never
}

type GridCellPlacementProps<M extends GridResponsiveMode = GridResponsiveMode> =
  | {
      /** Clips enabled interior guides inside the cell's effective span. Omitted or `false` keeps both axes visible. */
      readonly solid?: false | undefined
      /** 1-based column start line or `"auto"` (scalar or responsive object requiring `base`). */
      readonly colStart?:
        | GridResponsiveValue<GridStartValue, GridModeBreakpoint<NoInfer<M>>>
        | undefined
      /** 1-based row start line or `"auto"` (scalar or responsive object requiring `base`). */
      readonly rowStart?:
        | GridResponsiveValue<GridStartValue, GridModeBreakpoint<NoInfer<M>>>
        | undefined
    }
  | {
      /** Clips enabled interior guides inside the cell's effective span. Requires explicit `colStart` and `rowStart`. */
      readonly solid: GridSolid
      /** Required 1-based column start line or `"auto"` (scalar or responsive object requiring `base`) whenever `solid` can request a cut. */
      readonly colStart: GridResponsiveValue<
        GridStartValue,
        GridModeBreakpoint<NoInfer<M>>
      >
      /** Required 1-based row start line or `"auto"` (scalar or responsive object requiring `base`) whenever `solid` can request a cut. */
      readonly rowStart: GridResponsiveValue<
        GridStartValue,
        GridModeBreakpoint<NoInfer<M>>
      >
    }

export type GridCellProps<
  T extends GridCellElement = "div",
  M extends GridResponsiveMode = GridResponsiveMode,
> = Omit<
  ComponentProps<T>,
  | keyof GridCellBaseOwnProps<T, M>
  | "solid"
  | "colStart"
  | "rowStart"
  | (T extends "a" ? "href" : never)
> &
  GridCellBaseOwnProps<T, M> &
  GridCellPlacementProps<M> &
  (T extends "a" ? { readonly href: string } : unknown)

const GRID_ELEMENT_BY_NAME: Readonly<Record<string, GridElement>> = {
  div: "div",
  section: "section",
  article: "article",
  aside: "aside",
  header: "header",
  footer: "footer",
  main: "main",
  nav: "nav",
  form: "form",
}

const GRID_CELL_ELEMENT_BY_NAME: Readonly<Record<string, GridCellElement>> = {
  ...GRID_ELEMENT_BY_NAME,
  a: "a",
  button: "button",
}

const CORNER_MARKS_FINISH_SET: ReadonlySet<string> = new Set(
  CORNER_MARKS_FINISHES,
)

export function resolveGridElement(value: unknown): GridElement {
  if (typeof value === "string" && Object.hasOwn(GRID_ELEMENT_BY_NAME, value)) {
    return GRID_ELEMENT_BY_NAME[value]
  }
  return "div"
}

export function resolveGridCellElement(value: unknown): GridCellElement {
  if (
    typeof value === "string" &&
    Object.hasOwn(GRID_CELL_ELEMENT_BY_NAME, value)
  ) {
    return GRID_CELL_ELEMENT_BY_NAME[value]
  }
  return "div"
}

export function resolveGridFrame(
  value: unknown,
): "all" | "horizontal" | "vertical" | undefined {
  if (value === undefined || value === true) {
    return "all"
  }
  if (value === "horizontal" || value === "vertical") {
    return value
  }
  return undefined
}

export function resolveGridGuides(
  value: unknown,
): "both" | "horizontal" | "vertical" | undefined {
  if (value === undefined || value === true) {
    return "both"
  }
  if (value === "horizontal" || value === "vertical") {
    return value
  }
  return undefined
}

export function resolveGridGuideRows(value: unknown): number | undefined {
  if (value === undefined || isFinitePositiveInt(value)) return value
  warnGridDev(
    "Expected a finite positive integer for `guideRows`. Using automatic guide placement.",
  )
  return undefined
}

export function resolveGridSegmentedGuides(
  value: unknown,
  guides: "both" | "horizontal" | "vertical" | undefined,
): "both" | "horizontal" | "vertical" | undefined {
  if (guides === undefined || value === undefined || value === false) {
    return undefined
  }
  const showVertical = guides === "both" || guides === "vertical"
  const showHorizontal = guides === "both" || guides === "horizontal"
  const segVertical = showVertical && (value === true || value === "vertical")
  const segHorizontal =
    showHorizontal && (value === true || value === "horizontal")
  if (segVertical && segHorizontal) {
    return "both"
  }
  if (segVertical) {
    return "vertical"
  }
  if (segHorizontal) {
    return "horizontal"
  }
  return undefined
}

export function resolveGridCellSolid(
  value: unknown,
): "both" | "horizontal" | "vertical" | undefined {
  if (value === true) {
    return "both"
  }
  if (value === "horizontal" || value === "vertical") {
    return value
  }
  return undefined
}

export function resolveGridCornerMarks(
  value: unknown,
): CornerMarksFinish | undefined {
  if (value === true) {
    return "crosshair"
  }
  if (typeof value === "string" && CORNER_MARKS_FINISH_SET.has(value)) {
    return value as CornerMarksFinish
  }
  return undefined
}

export function resolveGridCellPattern(
  value: unknown,
): GridCellPattern | undefined {
  if (value === "hatched" || value === "dotted") {
    return value
  }
  return undefined
}
