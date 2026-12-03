import type {
  BarBorder,
  BarChrome,
  BarFill,
  BarShadow,
} from "@/lib/bar-axis-engine"
import type { EdgeDirection } from "@/lib/responsive-config"

export interface BarBackdropOptions {
  readonly edge: EdgeDirection
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly tierUsesGlass: boolean
  readonly radiusClass: string
}

export interface BarBackdropClasses {
  readonly backdropClassName: string
  readonly frameClassName: string
  readonly hasFrameDecoration: boolean
}

const FULL_INWARD_HAIRLINE_BORDER: Readonly<Record<EdgeDirection, string>> =
  Object.freeze({
    top: "border-b border-border/60 contrast-more:border-border",
    bottom: "border-t border-border/60 contrast-more:border-border",
    left: "border-r border-border/60 contrast-more:border-border",
    right: "border-l border-border/60 contrast-more:border-border",
  })

const FULL_INWARD_CONTRAST_BORDER: Readonly<Record<EdgeDirection, string>> =
  Object.freeze({
    top: "contrast-more:border-b contrast-more:border-border",
    bottom: "contrast-more:border-t contrast-more:border-border",
    left: "contrast-more:border-r contrast-more:border-border",
    right: "contrast-more:border-l contrast-more:border-border",
  })

const BAR_SHADOW_CLASSES: Readonly<Record<BarShadow, string>> = Object.freeze({
  none: "",
  sm: "shadow-sm",
  md: "shadow-md",
})

function joinClasses(...parts: readonly (string | false)[]): string {
  let result = ""
  for (const part of parts) {
    if (part && part.length > 0) {
      result = result.length > 0 ? `${result} ${part}` : part
    }
  }
  return result
}

/**
 * Pure zero-`cn` double-layer backdrop class generator for 4-edge navigation
 * bars and sibling accessories.
 *
 * - Layer 1 (`backdropClassName`): constant `backdrop-blur-md` whenever a
 *   Breakpoint tier can render glass, `opacity`-only transitions, and all four
 *   accessibility media queries (`prefers-reduced-motion`,
 *   `prefers-contrast: more`, `prefers-reduced-transparency: reduce`, and
 *   `forced-colors`).
 * - Layer 2 (`frameClassName`): inward physical hairline border on
 *   `chrome="full"`, 4-sided border on `pill`/`contained`, `contrast-more`
 *   edge contrast, `forced-colors` transparent border on pills/contained, and
 *   shadow tokens.
 */
export function getBarBackdropClasses(
  options: BarBackdropOptions,
): BarBackdropClasses {
  const { edge, chrome, fill, border, shadow, tierUsesGlass, radiusClass } =
    options

  const useTranslucentFill = fill !== "solid" && tierUsesGlass

  const backdropClassName = joinClasses(
    "pointer-events-none absolute inset-0 -z-10",
    radiusClass,
    "motion-safe:transition-opacity motion-safe:duration-200 motion-safe:ease-out motion-reduce:transition-none",
    tierUsesGlass &&
      "backdrop-blur-md contrast-more:backdrop-blur-none [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none forced-colors:backdrop-blur-none",
    useTranslucentFill
      ? "bg-background/80 contrast-more:bg-background [@media(prefers-reduced-transparency:reduce)]:bg-background"
      : "bg-background",
    fill === "transparent" ? "opacity-0" : "opacity-100",
  )

  let borderClass = ""
  if (border === "hairline") {
    borderClass =
      chrome === "full"
        ? FULL_INWARD_HAIRLINE_BORDER[edge]
        : "border border-border/60 contrast-more:border-border"
  } else if (fill !== "transparent") {
    borderClass =
      chrome === "full"
        ? FULL_INWARD_CONTRAST_BORDER[edge]
        : "contrast-more:border contrast-more:border-border"
  }

  const forcedColorsBorderClass =
    chrome === "pill" || chrome === "contained"
      ? "forced-colors:border forced-colors:border-transparent"
      : ""

  const shadowClass = BAR_SHADOW_CLASSES[shadow]
  const hasFrameDecoration =
    borderClass.length > 0 ||
    forcedColorsBorderClass.length > 0 ||
    shadowClass.length > 0

  const frameClassName = hasFrameDecoration
    ? joinClasses(
        "pointer-events-none absolute inset-0 -z-10",
        radiusClass,
        borderClass,
        forcedColorsBorderClass,
        shadowClass,
      )
    : ""

  return Object.freeze({
    backdropClassName,
    frameClassName,
    hasFrameDecoration,
  })
}
