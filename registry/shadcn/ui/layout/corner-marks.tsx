import type { CSSProperties } from "react"

export const CORNER_MARKS_FINISHES = [
  "crosshair",
  "dots",
  "brackets",
  "extend",
  "crop",
] as const

export type CornerMarksFinish = (typeof CORNER_MARKS_FINISHES)[number]

export type CornerMarksOption = CornerMarksFinish | "none"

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
