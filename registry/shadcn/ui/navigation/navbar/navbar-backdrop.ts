import type {
  BarBehavior,
  BarBorder,
  BarChrome,
  BarFill,
  BarFlow,
  BarShadow,
} from "@/lib/bar-axis-engine"
import type { EdgeDirection } from "@/lib/responsive-config"

interface BarBackdropOptions {
  readonly edge: EdgeDirection
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly tierUsesGlass: boolean
  readonly radiusClass: string
}

interface BarBackdropClasses {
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

interface BarTrackLayoutOptions {
  readonly edge: EdgeDirection
  readonly behavior: BarBehavior
  readonly flow: BarFlow
  readonly isCustomScrollContainer: boolean
  readonly safeArea: Readonly<Record<EdgeDirection, boolean>>
  readonly parentTopOffset: string | undefined
}

export function getNavbarSafeAreaTokenClasses(
  safeArea: Readonly<Record<EdgeDirection, boolean>>,
): string {
  return joinClasses(
    safeArea.top
      ? "[--navbar-safe-area-top:env(safe-area-inset-top,0px)]"
      : "[--navbar-safe-area-top:0px]",
    safeArea.bottom
      ? "[--navbar-safe-area-bottom:env(safe-area-inset-bottom,0px)] data-[keyboard-open]:[--navbar-safe-area-bottom:0px]"
      : "[--navbar-safe-area-bottom:0px]",
    safeArea.left
      ? "[--navbar-safe-area-left:env(safe-area-inset-left,0px)]"
      : "[--navbar-safe-area-left:0px]",
    safeArea.right
      ? "[--navbar-safe-area-right:env(safe-area-inset-right,0px)]"
      : "[--navbar-safe-area-right:0px]",
  )
}

const HORIZONTAL_PILL_BASE_GRID_CLASS =
  "[:where(&)]:grid-cols-[auto_minmax(0,1fr)_0px_auto]"

const HORIZONTAL_PILL_ACCESSORY_GRID_CLASSES = [
  "[:where(&:has(>[data-slot=navbar-accessory]:is([data-placement=leading],[data-placement=trailing])))]:px-(--navbar-pill-gutter)",
  "[:where(&:has(>[data-slot=navbar-accessory]:is([data-placement=leading],[data-placement=trailing])))]:justify-center",
  "[:where(&:has(>[data-slot=navbar-accessory]:is([data-placement=leading],[data-placement=trailing])))]:grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]",
  "[:where(&:has(>[data-slot=navbar-accessory]:is([data-placement=leading],[data-placement=trailing])))]:[--navbar-pill-content-gutter:0px]",
].join(" ")

const BOTTOM_MINIMIZED_ACCESSORY_GRID_CLASSES = [
  "has-[>[data-slot=navbar-accessory]]:px-(--navbar-pill-gutter)",
  "has-[>[data-slot=navbar-accessory]]:justify-center",
  "has-[>[data-slot=navbar-accessory]]:grid-cols-[auto_auto_auto_auto]",
  "has-[>[data-slot=navbar-accessory]]:[--navbar-pill-content-gutter:0px]",
].join(" ")

export function getNavbarTrackLayoutClasses(
  layout: BarTrackLayoutOptions,
  chrome: BarChrome,
  minimized: boolean,
  inNavbarLayout: boolean,
): string {
  const { edge, behavior, flow, isCustomScrollContainer, safeArea } = layout
  const useCustomSticky = isCustomScrollContainer && inNavbarLayout

  if (edge === "top") {
    const pos =
      behavior === "static" ? "relative w-full" : "sticky top-0 w-full"
    const gridCols =
      chrome === "pill"
        ? `${HORIZONTAL_PILL_BASE_GRID_CLASS} ${HORIZONTAL_PILL_ACCESSORY_GRID_CLASSES}`
        : "grid-cols-[auto_minmax(0,1fr)_0px_auto]"
    if (flow === "overlay") {
      return inNavbarLayout
        ? `${pos} col-start-1 row-start-1 self-start h-0 overflow-visible grid gap-0 content-start ${gridCols}`
        : `${pos} h-0 overflow-visible grid gap-0 content-start ${gridCols}`
    }
    const heightClass = safeArea.top
      ? "h-[calc(var(--navbar-track-height)+var(--navbar-safe-area-top))]"
      : "h-(--navbar-track-height)"
    return `${pos} ${heightClass} overflow-visible grid gap-0 content-start ${gridCols}`
  }

  if (edge === "bottom") {
    const pos = useCustomSticky
      ? "sticky bottom-0 self-end col-start-1 row-start-1 w-full h-0 overflow-visible"
      : "fixed inset-x-0 bottom-0 h-0 overflow-visible"
    const gridCols = minimized
      ? `grid-cols-[auto_minmax(0,1fr)_0px_auto] ${BOTTOM_MINIMIZED_ACCESSORY_GRID_CLASSES}`
      : chrome === "pill"
        ? `${HORIZONTAL_PILL_BASE_GRID_CLASS} ${HORIZONTAL_PILL_ACCESSORY_GRID_CLASSES}`
        : "grid-cols-[auto_minmax(0,1fr)_0px_auto]"
    return `${pos} grid gap-0 content-end ${gridCols}`
  }

  if (flow === "overlay") {
    if (edge === "left") {
      return useCustomSticky
        ? "sticky top-0 self-start col-start-1 row-start-1 justify-self-start rtl:justify-self-end w-0 h-(--navbar-scrollport-height,100%) overflow-visible grid gap-0 content-center justify-start rtl:justify-end"
        : "fixed inset-y-0 left-0 w-0 overflow-visible grid gap-0 content-center justify-start rtl:justify-end"
    }
    return useCustomSticky
      ? "sticky top-0 self-start col-start-1 row-start-1 justify-self-end rtl:justify-self-start w-0 h-(--navbar-scrollport-height,100%) overflow-visible grid gap-0 content-center justify-end rtl:justify-start"
      : "fixed inset-y-0 right-0 w-0 overflow-visible grid gap-0 content-center justify-end rtl:justify-start"
  }

  const heightClass = isCustomScrollContainer
    ? "h-(--navbar-scrollport-height,100%)"
    : layout.parentTopOffset !== undefined
      ? "h-[calc(100dvh-var(--navbar-offset-top,0px))]"
      : "h-dvh"
  const pos =
    behavior === "static"
      ? "relative self-stretch"
      : `sticky top-0 self-start ${heightClass}`
  const placement =
    edge === "right"
      ? "col-start-2 row-start-1 rtl:col-start-1"
      : "col-start-1 row-start-1 rtl:col-start-2"
  const widthClass =
    edge === "left" && safeArea.left
      ? "w-[calc(var(--navbar-track-width)+var(--navbar-safe-area-left))]"
      : edge === "right" && safeArea.right
        ? "w-[calc(var(--navbar-track-width)+var(--navbar-safe-area-right))]"
        : "w-(--navbar-track-width)"

  return `${placement} ${pos} ${widthClass} flex flex-col`.trim()
}

export function getNavbarSurfaceTransformClass(
  edge: EdgeDirection,
  flow: BarFlow,
  chrome: BarChrome,
  safeArea: Readonly<Record<EdgeDirection, boolean>>,
  isOffscreen: boolean,
  stackedCompanion = false,
): string {
  if (edge === "top") {
    if (isOffscreen) {
      return stackedCompanion
        ? "[transform:translate3d(0,calc(-100%-var(--navbar-bar-height,3.5rem)-var(--navbar-edge-offset,0px)-var(--navbar-safe-area-top,0px)-1.5rem),0)]"
        : "[transform:translate3d(0,calc(-100%-var(--navbar-edge-offset,0px)-var(--navbar-safe-area-top,0px)-1rem),0)]"
    }
    if (safeArea.top && chrome === "pill") {
      return "[transform:translate3d(0,max(var(--navbar-edge-offset,0px),var(--navbar-safe-area-top,0px)),0)]"
    }
    return "[transform:translate3d(0,var(--navbar-edge-offset,0px),0)]"
  }

  if (edge === "bottom") {
    if (isOffscreen) {
      return stackedCompanion
        ? "[transform:translate3d(0,calc(100%+var(--navbar-bar-height,3.5rem)+var(--navbar-edge-offset,0px)+var(--navbar-safe-area-bottom,0px)+1.5rem),0)]"
        : "[transform:translate3d(0,calc(100%+var(--navbar-edge-offset,0px)+var(--navbar-safe-area-bottom,0px)+1rem),0)]"
    }
    if (safeArea.bottom && chrome === "pill") {
      return "[transform:translate3d(0,calc(-1*max(var(--navbar-edge-offset,0px),var(--navbar-safe-area-bottom,0px))-var(--navbar-keyboard-inset,0px)),0)]"
    }
    return "[transform:translate3d(0,calc(-1*var(--navbar-edge-offset,0px)-var(--navbar-keyboard-inset,0px)),0)]"
  }

  if (flow === "inline") {
    return isOffscreen
      ? edge === "left"
        ? "[transform:translate3d(calc(-100%-1rem),0,0)]"
        : "[transform:translate3d(calc(100%+1rem),0,0)]"
      : "[transform:translate3d(0,0,0)]"
  }

  if (edge === "left") {
    if (isOffscreen) {
      return "[transform:translate3d(calc(-100%-var(--navbar-edge-offset,0px)-var(--navbar-safe-area-left,0px)-1rem),0,0)]"
    }
    if (safeArea.left && chrome === "pill") {
      return "[transform:translate3d(max(var(--navbar-edge-offset,0px),var(--navbar-safe-area-left,0px)),0,0)]"
    }
    return "[transform:translate3d(var(--navbar-edge-offset,0px),0,0)]"
  }

  if (isOffscreen) {
    return "[transform:translate3d(calc(100%+var(--navbar-edge-offset,0px)+var(--navbar-safe-area-right,0px)+1rem),0,0)]"
  }
  if (safeArea.right && chrome === "pill") {
    return "[transform:translate3d(calc(-1*max(var(--navbar-edge-offset,0px),var(--navbar-safe-area-right,0px))),0,0)]"
  }
  return "[transform:translate3d(calc(-1*var(--navbar-edge-offset,0px)),0,0)]"
}
