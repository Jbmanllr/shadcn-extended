import type { CSSProperties } from "react"

export const CORNER_MARKS_FINISHES = /* @__PURE__ */ Object.freeze([
  "crosshair",
  "dots",
  "brackets",
  "extend",
  "crop",
] as const)

export type CornerMarksFinish = (typeof CORNER_MARKS_FINISHES)[number]

/** Prop value accepted by layout hosts (`Container`, `Grid`) for corner marks. */
export type CornerMarksOption = boolean | "none" | CornerMarksFinish

export function resolveCornerMarksFinish(
  option: unknown,
): CornerMarksFinish | undefined {
  if (option === true) {
    return "crosshair"
  }
  return CORNER_MARKS_FINISHES.find((finish) => finish === option)
}

export interface CornerMarksProps {
  /**
   * Visual treatment drawn at all four corners of the positioned host.
   * Defaults to `"crosshair"`.
   */
  readonly finish?: CornerMarksFinish
  /**
   * Optional classes applied to the decorative span, such as color utilities or
   * CSS custom property overrides (`--mark-*`, `--corner-border-width`,
   * `--corner-start-start`, `--corner-start-end`, `--corner-end-start`,
   * `--corner-end-end`).
   */
  readonly className?: string
  /**
   * Optional inline styles applied to the decorative span.
   */
  readonly style?: CSSProperties
}

/**
 * Decorative corner marks for any positioned host (`relative` button, link, or
 * panel). Renders one empty, pointer-transparent, `aria-hidden` span with CSS
 * content containment so host layout, focus, and pseudo-elements remain intact.
 */
export function CornerMarks({
  finish = "crosshair",
  className,
  style,
}: CornerMarksProps) {
  return (
    <span
      aria-hidden="true"
      data-slot="corner-marks"
      data-finish={finish}
      className={className}
      style={style}
    />
  )
}
