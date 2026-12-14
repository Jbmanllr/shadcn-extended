import type { ComponentProps, CSSProperties } from "react"

import {
  CORNER_MARKS_FINISHES,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"

declare const process: { readonly env: { readonly NODE_ENV?: string } }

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

export type GridCornerMarks = "none" | CornerMarksFinish

export type GridCellPattern = "hatched" | "dotted"

export type GridStartValue = number | "auto"

export type GridMarkFinish = "crosshair" | "dots"

/**
 * Public decoration marker symbol used by optional out-of-flow Grid children
 * (such as `GridIntersections`) so `Grid` skips them when estimating row
 * boundaries without importing detector code.
 */
export const GRID_DECORATION_MARKER: unique symbol = Symbol.for(
  "shadcn-extended.grid.decoration",
) as typeof GRID_DECORATION_MARKER

type GridOwnProps<T extends GridElement = "div"> = {
  /** Native HTML element rendered for the track host. Defaults to `"div"`. */
  readonly as?: T | undefined
  /** Declared column count (finite positive integer). Defaults to `1`. */
  readonly columns?: number | undefined
  /** Minimum explicit row count (finite positive integer). Omit for content-created rows. */
  readonly rows?: number | undefined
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
  /** Reserved declared column metadata attribute managed by `Grid`. */
  readonly "data-declared-columns"?: never
}

export type GridProps<T extends GridElement = "div"> = Omit<
  ComponentProps<T>,
  keyof GridOwnProps<T>
> &
  GridOwnProps<T>

type GridCellBaseOwnProps<T extends GridCellElement = "div"> = {
  /** Native HTML element rendered for the cell. Defaults to `"div"`. */
  readonly as?: T | undefined
  /** Requested column span (finite positive integer, clamped to available columns). */
  readonly colSpan?: number | undefined
  /** Requested row span (finite positive integer). */
  readonly rowSpan?: number | undefined
  /** Optional cell background pattern (`"hatched"` or `"dotted"`). Plain when omitted. */
  readonly pattern?: GridCellPattern | undefined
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

type GridCellPlacementProps =
  | {
      /** Clips enabled interior guides inside the cell's effective span. Omitted or `false` keeps both axes visible. */
      readonly solid?: false | undefined
      /** 1-based column start line or `"auto"`. */
      readonly colStart?: GridStartValue | undefined
      /** 1-based row start line or `"auto"`. */
      readonly rowStart?: GridStartValue | undefined
    }
  | {
      /** Clips enabled interior guides inside the cell's effective span. Requires explicit `colStart` and `rowStart`. */
      readonly solid: GridSolid
      /** Required 1-based column start line or `"auto"` whenever `solid` can request a cut. */
      readonly colStart: GridStartValue
      /** Required 1-based row start line or `"auto"` whenever `solid` can request a cut. */
      readonly rowStart: GridStartValue
    }

export type GridCellProps<T extends GridCellElement = "div"> = Omit<
  ComponentProps<T>,
  | keyof GridCellBaseOwnProps<T>
  | "solid"
  | "colStart"
  | "rowStart"
  | (T extends "a" ? "href" : never)
> &
  GridCellBaseOwnProps<T> &
  GridCellPlacementProps &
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

// Read `process.env.NODE_ENV` directly so production bundlers statically fold
// it to `false` without requiring a `process` polyfill.
function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

export function warnGridDev(message: string): void {
  if (isDevEnvironment()) {
    console.warn(`[Grid] ${message}`)
  }
}

export function isFinitePositiveInt(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 1
  )
}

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

export function normalizeColumns(value: unknown, silent = false): number {
  if (value === undefined) {
    return 1
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`columns\` value (${String(value)}); expected a finite positive integer. Falling back to 1.`,
    )
  }
  return 1
}

export function normalizeRows(
  value: unknown,
  silent = false,
): number | undefined {
  if (value === undefined) {
    return undefined
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`rows\` value (${String(value)}); expected a finite positive integer. Falling back to content-created rows.`,
    )
  }
  return undefined
}

export function normalizeSpan(
  value: unknown,
  propName: "colSpan" | "rowSpan",
  silent = false,
): number {
  if (value === undefined) {
    return 1
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`${propName}\` value (${String(value)}); expected a finite positive integer. Falling back to 1.`,
    )
  }
  return 1
}

export function normalizeStart(
  value: unknown,
  propName: "colStart" | "rowStart",
  silent = false,
): GridStartValue {
  if (value === undefined || value === "auto") {
    return "auto"
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`${propName}\` value (${String(value)}); expected a finite positive integer or "auto". Falling back to "auto".`,
    )
  }
  return "auto"
}
