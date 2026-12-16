"use client"

import {
  use,
  useCallback,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  getNavbarContentState,
  MINIMIZED_SLOT_HIDE_CLASSES,
  NAVBAR_CONTENT_STATE_MAPPING,
  NavbarContentScopeContext,
  NavbarHideLabelInCollapsedRailContext,
  NavbarMinimizedContext,
  useNavbarActions,
  useNavbarLayout,
  useNavbarRuntime,
  useNavbarScroll,
  type NavbarMinimizeBehavior,
} from "@/components/ui/shadcn-extended/navbar-core"
import {
  getBarEdgeOffsetValue,
  type BarBorder,
  type BarChrome,
  type BarFill,
  type BarFlow,
  type BarOrientation,
  type BarRailMode,
  type BarShadow,
} from "@/lib/bar-axis-engine"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/responsive-config"
import { useBarHidingLifecycle } from "@/hooks/use-bar-hiding"

type NavbarTokenStyle = CSSProperties & {
  [key: `--navbar-${string}`]: string | undefined
}

const HORIZONTAL_CHROME_WIDTH_CLASS: Readonly<Record<BarChrome, string>> =
  Object.freeze({
    full: "max-w-full",
    contained: "max-w-[min(var(--navbar-contained-max-width),100%)]",
    pill: "max-w-[min(calc(100%-2*var(--navbar-pill-content-gutter,var(--navbar-pill-gutter))),var(--navbar-pill-max-width))]",
  })

const VERTICAL_SURFACE_TRANSITION_CLASS =
  "transition-[width,max-height,border-radius,transform] duration-300 ease-in-out motion-reduce:transition-none"

const HORIZONTAL_CONTENT_TRANSITION_CLASS =
  "transition-[max-width,border-radius,height,transform] supports-[interpolate-size:allow-keywords]:[interpolate-size:allow-keywords] supports-[interpolate-size:allow-keywords]:transition-[width,max-width,border-radius,height,transform] group-has-[>[data-slot=navbar-accessory]]/navbar:transition-[max-width,border-radius,height,transform] duration-300 ease-in-out motion-reduce:transition-none group-data-[keyboard-open]/navbar:transition-none"

const HORIZONTAL_ACCESSORY_TRANSITION_CLASS =
  "transition-[max-width,border-radius,height,transform] duration-300 ease-in-out motion-reduce:transition-none group-data-[keyboard-open]/navbar:transition-none"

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
function getBarBackdropClasses(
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

function getNavbarSurfaceTransformClass(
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

interface NavbarBackdropLayersProps {
  readonly edge: EdgeDirection
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly tierUsesGlass: boolean
  readonly radiusClass: string
}

function NavbarBackdropLayers({
  edge,
  chrome,
  fill,
  border,
  shadow,
  tierUsesGlass,
  radiusClass,
}: NavbarBackdropLayersProps) {
  const backdrop = getBarBackdropClasses({
    edge,
    chrome,
    fill,
    border,
    shadow,
    tierUsesGlass,
    radiusClass,
  })
  return (
    <>
      <div
        data-slot="navbar-backdrop"
        aria-hidden="true"
        className={backdrop.backdropClassName}
      />
      {backdrop.hasFrameDecoration ? (
        <div aria-hidden="true" className={backdrop.frameClassName} />
      ) : null}
    </>
  )
}

export type NavbarContentState = ReturnType<typeof getNavbarContentState>

export type NavbarContentProps = useRender.ComponentProps<
  "div",
  NavbarContentState
>

type NavbarContentLayout = ReturnType<typeof useNavbarLayout>
type NavbarContentScroll = ReturnType<typeof useNavbarScroll>

function getNavbarContentRadiusClass(scroll: NavbarContentScroll): string {
  if (scroll.chrome === "pill" || scroll.minimized) {
    return "rounded-(--navbar-pill-radius)"
  }
  if (scroll.chrome === "contained" && scroll.edgeOffset !== "none") {
    return "rounded-xl"
  }
  return "rounded-none"
}

function getNavbarContentHorizontalGeometryClass(
  layout: NavbarContentLayout,
  scroll: NavbarContentScroll,
): string {
  const effectiveChrome: BarChrome = scroll.minimized ? "pill" : scroll.chrome
  const safeHeightClass =
    layout.edge === "top" && layout.safeArea.top && effectiveChrome !== "pill"
      ? "h-[calc(var(--navbar-bar-height)+var(--navbar-safe-area-top,0px))] pt-(--navbar-safe-area-top)"
      : layout.edge === "bottom" &&
          layout.safeArea.bottom &&
          effectiveChrome !== "pill"
        ? "h-[calc(var(--navbar-bar-height)+var(--navbar-safe-area-bottom,0px))] pb-(--navbar-safe-area-bottom)"
        : "h-(--navbar-bar-height)"

  const horizontalSafePadding = scroll.minimized
    ? "px-2"
    : effectiveChrome === "full" &&
        (layout.safeArea.left || layout.safeArea.right)
      ? "pl-[max(var(--navbar-px,calc(var(--spacing)*4)),var(--navbar-safe-area-left,0px))] pr-[max(var(--navbar-px,calc(var(--spacing)*4)),var(--navbar-safe-area-right,0px))]"
      : "px-(--navbar-px,calc(var(--spacing)*4))"

  return cn(
    "row-start-2 col-start-2 mx-auto flex shrink-0 items-center justify-between gap-(--navbar-gap,calc(var(--spacing)*2)) not-supports-[interpolate-size:allow-keywords]:data-[minimized]:gap-0",
    scroll.minimized
      ? "w-fit max-w-(--navbar-pill-max-width)"
      : cn("w-full", HORIZONTAL_CHROME_WIDTH_CLASS[effectiveChrome]),
    safeHeightClass,
    horizontalSafePadding,
  )
}

function getNavbarContentVerticalGeometryClass(
  layout: NavbarContentLayout,
  scroll: NavbarContentScroll,
): string {
  const railAlignClass =
    layout.railMode === "expanded" ? "items-stretch" : "items-center"
  const overlayFullWidthClass =
    layout.edge === "left" && layout.safeArea.left
      ? "w-[calc(var(--navbar-track-width)+var(--navbar-safe-area-left,0px))]"
      : layout.edge === "right" && layout.safeArea.right
        ? "w-[calc(var(--navbar-track-width)+var(--navbar-safe-area-right,0px))]"
        : "w-(--navbar-track-width)"
  const fullWidthClass =
    layout.flow === "overlay" ? overlayFullWidthClass : "w-full"
  const verticalHeightFill =
    layout.flow === "overlay" ? "h-full" : "min-h-0 flex-1"
  const gridSlotPrefix =
    layout.flow === "overlay" ? "row-start-2 col-start-2 " : ""
  const verticalSizingClass =
    scroll.chrome === "pill"
      ? "row-start-2 col-start-2 w-(--navbar-track-width) max-h-[calc(100%-2*var(--navbar-pill-gutter))] py-3 px-2"
      : layout.edge === "left" && layout.safeArea.left
        ? `${gridSlotPrefix}${verticalHeightFill} ${fullWidthClass} pl-[calc(var(--spacing)*2+var(--navbar-safe-area-left,0px))] pr-2 py-3`
        : layout.edge === "right" && layout.safeArea.right
          ? `${gridSlotPrefix}${verticalHeightFill} ${fullWidthClass} pr-[calc(var(--spacing)*2+var(--navbar-safe-area-right,0px))] pl-2 py-3`
          : `${gridSlotPrefix}${verticalHeightFill} ${fullWidthClass} py-3 px-2`

  return cn(
    "flex shrink-0 flex-col gap-(--navbar-gap,calc(var(--spacing)*2))",
    railAlignClass,
    verticalSizingClass,
  )
}

function getNavbarContentSurfacePresentation(
  layout: NavbarContentLayout,
  scroll: NavbarContentScroll,
  isOffscreen: boolean,
): {
  readonly radiusClass: string
  readonly effectiveBackdropChrome: BarChrome
  readonly surfaceClassName: string
} {
  const radiusClass = getNavbarContentRadiusClass(scroll)
  const isHorizontal = layout.orientation === "horizontal"
  const geometryClass = isHorizontal
    ? getNavbarContentHorizontalGeometryClass(layout, scroll)
    : getNavbarContentVerticalGeometryClass(layout, scroll)
  const transitionClass = isHorizontal
    ? HORIZONTAL_CONTENT_TRANSITION_CLASS
    : VERTICAL_SURFACE_TRANSITION_CLASS
  const effectiveBackdropChrome: BarChrome = scroll.minimized
    ? "pill"
    : scroll.chrome
  const transformClass = getNavbarSurfaceTransformClass(
    layout.edge,
    layout.flow,
    effectiveBackdropChrome,
    layout.safeArea,
    isOffscreen,
  )

  return {
    radiusClass,
    effectiveBackdropChrome,
    surfaceClassName: cn(
      "relative isolate",
      scroll.hidden ? "pointer-events-none" : "pointer-events-auto",
      geometryClass,
      radiusClass,
      transformClass,
      transitionClass,
    ),
  }
}

/**
 * Inner morphing navigation bar shell (`isolation: isolate`,
 * `pointer-events-auto` when visible) with double-layer `aria-hidden`
 * backdrop, orientation-scoped CSS transitions, 4-edge safe-area padding,
 * and Safari 26 post-transition `hidden` lifecycle.
 */
export function NavbarContent({
  className,
  style,
  render,
  ref,
  onPointerDownCapture,
  onPointerCancel,
  onKeyDownCapture,
  onClickCapture,
  children,
  ...props
}: NavbarContentProps) {
  const layout = useNavbarLayout()
  const scroll = useNavbarScroll()
  const actions = useNavbarActions()
  const runtime = useNavbarRuntime()

  const contentRef = useRef<HTMLDivElement | null>(null)
  const setContentElement = useCallback((el: HTMLDivElement | null) => {
    contentRef.current = el
  }, [])

  const wasMinimizedOnPointerDownRef = useRef(false)

  const handlePointerDownCapture = (event: PointerEvent<HTMLDivElement>) => {
    wasMinimizedOnPointerDownRef.current = scroll.minimized
    onPointerDownCapture?.(event)
  }

  const handlePointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    wasMinimizedOnPointerDownRef.current = false
    onPointerCancel?.(event)
  }

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    wasMinimizedOnPointerDownRef.current = false
    onKeyDownCapture?.(event)
  }

  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    onClickCapture?.(event)
    const shouldIntercept =
      wasMinimizedOnPointerDownRef.current || scroll.minimized
    wasMinimizedOnPointerDownRef.current = false
    if (!shouldIntercept || event.defaultPrevented) {
      return
    }
    // Do not hijack clicks targeting explicit `minimizeBehavior="keep"`
    // controls or `<NavbarClose>` buttons inside the minimized pill.
    if (
      event.target instanceof Element &&
      event.target.closest(
        '[data-minimize-behavior="keep"], [data-slot="navbar-close"]',
      ) !== null
    ) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    actions.expand()
  }

  const { registerContentMount, notifyContentHidingSettled } = runtime

  useIsomorphicLayoutEffect(() => {
    return registerContentMount()
  }, [registerContentMount])

  const hiding = useBarHidingLifecycle({
    hidden: scroll.hidden,
    elementRef: contentRef,
    onTransitionComplete: notifyContentHidingSettled,
  })

  const state = getNavbarContentState(layout, scroll)
  const mergedStyle: NavbarTokenStyle = {
    "--navbar-edge-offset": getBarEdgeOffsetValue(scroll.edgeOffset),
    ...style,
  }
  const { radiusClass, effectiveBackdropChrome, surfaceClassName } =
    getNavbarContentSurfacePresentation(layout, scroll, hiding.isOffscreen)

  const refs = ref !== undefined ? [setContentElement, ref] : setContentElement

  const element = useRender<NavbarContentState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_CONTENT_STATE_MAPPING,
    props: {
      "data-slot": "navbar-content",
      ...hiding.hidingProps,
      className: cn(surfaceClassName, className),
      style: mergedStyle,
      ...props,
      onPointerDownCapture: handlePointerDownCapture,
      onPointerCancel: handlePointerCancel,
      onKeyDownCapture: handleKeyDownCapture,
      onClickCapture: handleClickCapture,
      children: (
        <>
          <NavbarBackdropLayers
            edge={layout.edge}
            chrome={effectiveBackdropChrome}
            fill={scroll.fill}
            border={scroll.border}
            shadow={scroll.shadow}
            tierUsesGlass={runtime.tierUsesGlass}
            radiusClass={radiusClass}
          />
          {children}
        </>
      ),
    },
  })

  return (
    <NavbarContentScopeContext value={true}>
      {element}
    </NavbarContentScopeContext>
  )
}

export type NavbarAccessoryPlacement =
  "trailing" | "leading" | "above" | "below"

export type NavbarAccessoryState = {
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly placement: NavbarAccessoryPlacement
  readonly minimizeBehavior: NavbarMinimizeBehavior
  readonly inContent: boolean
  readonly railMode: BarRailMode | undefined
  readonly minimized: boolean
  readonly hidden: boolean
}

const NAVBAR_ACCESSORY_STATE_MAPPING = {
  edge: (value: EdgeDirection) => ({ "data-edge": value }),
  orientation: (value: BarOrientation) => ({ "data-orientation": value }),
  placement: (value: NavbarAccessoryPlacement) => ({
    "data-placement": value,
  }),
  minimizeBehavior: (value: NavbarMinimizeBehavior) => ({
    "data-minimize-behavior": value,
  }),
  inContent: (value: boolean) => ({
    "data-scope": value ? "content" : "sibling",
  }),
  railMode: (value: BarRailMode | undefined) =>
    value !== undefined ? { "data-rail-mode": value } : null,
  minimized: (value: boolean) => (value ? { "data-minimized": "" } : null),
  hidden: (value: boolean) => (value ? { "data-hidden": "" } : null),
}

export interface NavbarAccessoryProps extends useRender.ComponentProps<
  "div",
  NavbarAccessoryState
> {
  /**
   * Relative placement when `<NavbarAccessory>` is rendered as a sibling of
   * `<NavbarContent>`. Defaults to `"trailing"`.
   */
  readonly placement?: NavbarAccessoryPlacement | undefined
  /**
   * Controls minimized behavior (`"auto"` collapses bottom `"above"` inline
   * beside the pill and keeps `"trailing"`/`"leading"`, `"keep"` keeps
   * `"above"` stacked, `"hide"` hides). Defaults to `"auto"`.
   */
  readonly minimizeBehavior?: NavbarMinimizeBehavior | undefined
}

function getSiblingAccessoryPlacementClass(
  edge: EdgeDirection,
  orientation: BarOrientation,
  flow: BarFlow,
  placement: NavbarAccessoryPlacement,
  minimizeBehavior: NavbarMinimizeBehavior,
): string {
  if (orientation === "vertical") {
    if (flow === "inline") {
      return placement === "below"
        ? "w-full justify-center px-2 pt-1 pb-3"
        : "order-first w-full justify-center px-2 pt-3 pb-1"
    }
    const lateralAlign =
      edge === "left"
        ? "justify-self-start rtl:justify-self-end"
        : "justify-self-end rtl:justify-self-start"
    if (placement === "above") {
      return `row-start-1 col-start-2 mb-2 ${lateralAlign}`
    }
    if (placement === "below") {
      return `row-start-3 col-start-2 mt-2 ${lateralAlign}`
    }
    if (placement === "leading") {
      return "row-start-2 col-start-1 me-2 self-center"
    }
    return "row-start-2 col-start-3 ms-2 self-center"
  }

  if (placement === "leading") {
    return "row-start-2 col-start-1 me-2 self-center"
  }
  if (placement === "trailing") {
    return "row-start-2 col-start-4 ms-2 self-center"
  }
  if (placement === "below") {
    return "row-start-3 col-span-full mt-2"
  }

  const inlineCollapseClass =
    edge === "bottom" && minimizeBehavior === "auto"
      ? "data-[minimized]:row-start-2 data-[minimized]:col-start-3 data-[minimized]:col-end-4 data-[minimized]:mb-0 data-[minimized]:ms-2 data-[minimized]:w-auto data-[minimized]:self-center"
      : ""

  return `row-start-1 col-span-full mb-2 ${inlineCollapseClass}`.trim()
}

/**
 * Dual-scope 4-edge companion slot (`data-slot="navbar-accessory"`).
 *
 * Automatically distinguishes sibling-of-`<NavbarContent>` (`inContent === false`,
 * rendering its own double-layer backdrop, safe-area/retraction/`inert`/post-transition
 * `hidden`/virtual-keyboard handling, `>= 16px` input text sizing, bottom
 * `above -> inline` minimized grid collapse, and single-tree `bottom <-> left`
 * `order-first` repositioning) from inside-`<NavbarContent>` **Navigation Rail**
 * placement (`inContent === true`, rendering without a double backdrop and
 * exposing `data-rail-mode` and `state.railMode`).
 */
function NavbarInContentAccessory({
  placement = "trailing",
  minimizeBehavior = "auto",
  className,
  style,
  render,
  ref,
  children,
  ...props
}: NavbarAccessoryProps) {
  const layout = useNavbarLayout()
  const minimized = use(NavbarMinimizedContext)

  const state: NavbarAccessoryState = {
    edge: layout.edge,
    orientation: layout.orientation,
    placement,
    minimizeBehavior,
    inContent: true,
    railMode: layout.railMode,
    minimized,
    hidden: false,
  }

  const accessoryClassName = cn(
    "flex shrink-0 items-center justify-center gap-(--navbar-gap,calc(var(--spacing)*2)) [&_input]:text-base [&_select]:text-base [&_textarea]:text-base",
    "data-[orientation=vertical]:min-w-0 data-[orientation=vertical]:max-w-full",
    "data-[rail-mode=expanded]:w-full data-[rail-mode=expanded]:justify-stretch",
    minimizeBehavior === "hide" && MINIMIZED_SLOT_HIDE_CLASSES,
    className,
  )

  const element = useRender<NavbarAccessoryState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_ACCESSORY_STATE_MAPPING,
    props: {
      "data-slot": "navbar-accessory",
      className: accessoryClassName,
      style,
      ...props,
      children,
    },
  })

  return (
    <NavbarHideLabelInCollapsedRailContext value={true}>
      {element}
    </NavbarHideLabelInCollapsedRailContext>
  )
}

function getSiblingAccessorySurfacePresentation(params: {
  readonly layout: NavbarContentLayout
  readonly scroll: NavbarContentScroll
  readonly placement: NavbarAccessoryPlacement
  readonly minimizeBehavior: NavbarMinimizeBehavior
  readonly isOffscreen: boolean
  readonly className: NavbarAccessoryProps["className"]
}): {
  readonly effectiveChrome: BarChrome
  readonly radiusClass: string
  readonly accessoryClassName: string
} {
  const {
    layout,
    scroll,
    placement,
    minimizeBehavior,
    isOffscreen,
    className,
  } = params
  const isInlineVerticalRail =
    layout.orientation === "vertical" && layout.flow === "inline"
  const isFullHorizontalBand =
    layout.orientation === "horizontal" &&
    scroll.chrome === "full" &&
    !scroll.minimized &&
    (placement === "above" || placement === "below")

  const effectiveChrome: BarChrome =
    (isInlineVerticalRail && scroll.chrome === "full") || isFullHorizontalBand
      ? "full"
      : "pill"

  const radiusClass =
    effectiveChrome === "pill"
      ? "rounded-(--navbar-pill-radius)"
      : "rounded-none"

  const stackedCompanion =
    (layout.edge === "bottom" && placement === "above") ||
    (layout.edge === "top" && placement === "below")

  const transformClass = getNavbarSurfaceTransformClass(
    layout.edge,
    layout.flow,
    effectiveChrome,
    layout.safeArea,
    isOffscreen,
    stackedCompanion,
  )

  const transitionClass =
    layout.orientation === "horizontal"
      ? HORIZONTAL_ACCESSORY_TRANSITION_CLASS
      : VERTICAL_SURFACE_TRANSITION_CLASS

  const horizontalPillBandMaxWidth =
    layout.orientation === "horizontal" &&
    effectiveChrome === "pill" &&
    !scroll.minimized &&
    (placement === "above" || placement === "below")
      ? "mx-auto max-w-[min(calc(100%-2*var(--navbar-pill-content-gutter,var(--navbar-pill-gutter))),var(--navbar-pill-max-width))]"
      : ""

  const sizingClass = isInlineVerticalRail
    ? layout.edge === "left" && layout.safeArea.left
      ? "pl-[calc(var(--spacing)*2+var(--navbar-safe-area-left,0px))] pr-2"
      : layout.edge === "right" && layout.safeArea.right
        ? "pr-[calc(var(--spacing)*2+var(--navbar-safe-area-right,0px))] pl-2"
        : ""
    : isFullHorizontalBand
      ? "w-full min-w-0 min-h-11 px-(--navbar-px,calc(var(--spacing)*4))"
      : placement === "above" && layout.edge === "bottom" && !scroll.minimized
        ? `w-full min-w-0 min-h-12 px-3 ${horizontalPillBandMaxWidth}`.trim()
        : `${horizontalPillBandMaxWidth} min-h-(--navbar-bar-height) min-w-(--navbar-bar-height) px-2.5`.trim()

  const accessoryClassName = cn(
    "relative isolate flex shrink-0 items-center justify-center gap-(--navbar-gap,calc(var(--spacing)*2)) [&_input]:text-base [&_select]:text-base [&_textarea]:text-base",
    "data-[orientation=vertical]:min-w-0",
    scroll.hidden ? "pointer-events-none" : "pointer-events-auto",
    getSiblingAccessoryPlacementClass(
      layout.edge,
      layout.orientation,
      layout.flow,
      placement,
      minimizeBehavior,
    ),
    sizingClass,
    radiusClass,
    transformClass,
    transitionClass,
    minimizeBehavior === "hide" &&
      (placement === "above" || placement === "below") &&
      "[--navbar-slot-max-width:100vw]",
    minimizeBehavior === "hide" && MINIMIZED_SLOT_HIDE_CLASSES,
    className,
  )

  return { effectiveChrome, radiusClass, accessoryClassName }
}

function NavbarSiblingAccessory({
  placement = "trailing",
  minimizeBehavior = "auto",
  className,
  style,
  render,
  ref,
  children,
  ...props
}: NavbarAccessoryProps) {
  const layout = useNavbarLayout()
  const scroll = useNavbarScroll()
  const runtime = useNavbarRuntime()
  const { registerAccessoryElement } = runtime

  const accessoryRef = useRef<HTMLDivElement | null>(null)
  const setAccessoryElement = useCallback(
    (el: HTMLDivElement | null) => {
      accessoryRef.current = el
      if (el === null) {
        return
      }
      const unregister = registerAccessoryElement(el)
      return () => {
        unregister()
        if (accessoryRef.current === el) {
          accessoryRef.current = null
        }
      }
    },
    [registerAccessoryElement],
  )

  const siblingHidden = scroll.hidden
  const hiding = useBarHidingLifecycle({
    hidden: siblingHidden,
    elementRef: accessoryRef,
  })

  const state: NavbarAccessoryState = {
    edge: layout.edge,
    orientation: layout.orientation,
    placement,
    minimizeBehavior,
    inContent: false,
    railMode: layout.railMode,
    minimized: scroll.minimized,
    hidden: siblingHidden,
  }

  const refs =
    ref !== undefined ? [setAccessoryElement, ref] : setAccessoryElement

  const mergedStyle: NavbarTokenStyle = {
    "--navbar-edge-offset": getBarEdgeOffsetValue(scroll.edgeOffset),
    ...style,
  }

  const { effectiveChrome, radiusClass, accessoryClassName } =
    getSiblingAccessorySurfacePresentation({
      layout,
      scroll,
      placement,
      minimizeBehavior,
      isOffscreen: hiding.isOffscreen,
      className,
    })

  const renderedChildren: ReactNode = (
    <>
      <NavbarBackdropLayers
        edge={layout.edge}
        chrome={effectiveChrome}
        fill={scroll.fill}
        border={scroll.border}
        shadow={scroll.shadow}
        tierUsesGlass={runtime.tierUsesGlass}
        radiusClass={radiusClass}
      />
      {children}
    </>
  )

  const element = useRender<NavbarAccessoryState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_ACCESSORY_STATE_MAPPING,
    props: {
      "data-slot": "navbar-accessory",
      inert: siblingHidden ? true : undefined,
      ...hiding.hidingProps,
      className: accessoryClassName,
      style: mergedStyle,
      ...props,
      children: renderedChildren,
    },
  })

  return (
    <NavbarHideLabelInCollapsedRailContext value={true}>
      {element}
    </NavbarHideLabelInCollapsedRailContext>
  )
}

export function NavbarAccessory(props: NavbarAccessoryProps) {
  const inContent = use(NavbarContentScopeContext)
  if (inContent) {
    return <NavbarInContentAccessory {...props} />
  }
  return <NavbarSiblingAccessory {...props} />
}
