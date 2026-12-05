"use client"

import {
  use,
  useCallback,
  useMemo,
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
  MINIMIZED_SLOT_HIDE_CLASSES,
  NAVBAR_CONTENT_STATE_MAPPING,
  NavbarContentScopeContext,
  NavbarMinimizedContext,
  useNavbarActions,
  useNavbarLayout,
  useNavbarRuntime,
  useNavbarScroll,
  type NavbarMinimizeBehavior,
} from "@/components/ui/navbar-core"
import {
  getBarEdgeOffsetValue,
  type BarBorder,
  type BarChrome,
  type BarDensity,
  type BarEdgeOffset,
  type BarFill,
  type BarFlow,
  type BarItemDisplay,
  type BarOrientation,
  type BarRailMode,
  type BarShadow,
} from "@/lib/bar-axis-engine"
import {
  getBarBackdropClasses,
  getNavbarSurfaceTransformClass,
} from "@/lib/bar-backdrop"
import {
  useBarHidingLifecycle,
  useIsomorphicLayoutEffect,
} from "@/lib/bar-hiding"
import type { EdgeDirection } from "@/lib/responsive-config"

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

function getHidingAttributes(hiding: {
  readonly domHidden: boolean
  readonly startingStyle: boolean
  readonly endingStyle: boolean
}): {
  readonly hidden?: true | undefined
  readonly "data-starting-style"?: ""
  readonly "data-ending-style"?: ""
} {
  return {
    hidden: hiding.domHidden || undefined,
    ...(hiding.startingStyle ? { "data-starting-style": "" } : {}),
    ...(hiding.endingStyle ? { "data-ending-style": "" } : {}),
  }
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

export type NavbarContentState = {
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly edgeOffset: BarEdgeOffset
  readonly density: BarDensity | undefined
  readonly itemDisplay: BarItemDisplay
  readonly railMode: BarRailMode | undefined
  readonly scrolled: boolean
  readonly retracted: boolean
  readonly minimized: boolean
  readonly hidden: boolean
}

export type NavbarContentProps = useRender.ComponentProps<
  "div",
  NavbarContentState
>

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

  const handlePointerDownCapture = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      wasMinimizedOnPointerDownRef.current = scroll.minimized
      onPointerDownCapture?.(event)
    },
    [onPointerDownCapture, scroll.minimized],
  )

  const handlePointerCancel = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      wasMinimizedOnPointerDownRef.current = false
      onPointerCancel?.(event)
    },
    [onPointerCancel],
  )

  const handleKeyDownCapture = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      wasMinimizedOnPointerDownRef.current = false
      onKeyDownCapture?.(event)
    },
    [onKeyDownCapture],
  )

  const handleClickCapture = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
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
    },
    [actions, onClickCapture, scroll.minimized],
  )

  const { registerContentMount, notifyContentHidingSettled } = runtime

  useIsomorphicLayoutEffect(() => {
    return registerContentMount()
  }, [registerContentMount])

  const hiding = useBarHidingLifecycle({
    hidden: scroll.hidden,
    elementRef: contentRef,
    onTransitionComplete: notifyContentHidingSettled,
  })

  const state = useMemo<NavbarContentState>(
    () => ({
      edge: layout.edge,
      orientation: layout.orientation,
      chrome: scroll.chrome,
      fill: scroll.fill,
      border: scroll.border,
      shadow: scroll.shadow,
      edgeOffset: scroll.edgeOffset,
      density: scroll.density,
      itemDisplay: scroll.itemDisplay,
      railMode: layout.railMode,
      scrolled: scroll.scrolled,
      retracted: scroll.retracted,
      minimized: scroll.minimized,
      hidden: scroll.hidden,
    }),
    [layout, scroll],
  )

  const mergedStyle = useMemo<NavbarTokenStyle>(
    () => ({
      "--navbar-edge-offset": getBarEdgeOffsetValue(scroll.edgeOffset),
      ...style,
    }),
    [scroll.edgeOffset, style],
  )

  let radiusClass = "rounded-none"
  if (scroll.chrome === "pill" || scroll.minimized) {
    radiusClass = "rounded-(--navbar-pill-radius)"
  } else if (scroll.chrome === "contained" && scroll.edgeOffset !== "none") {
    radiusClass = "rounded-xl"
  }

  const isHorizontal = layout.orientation === "horizontal"
  const isOffscreen =
    scroll.hidden || hiding.startingStyle || hiding.endingStyle

  let geometryClass: string
  if (isHorizontal) {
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

    geometryClass = cn(
      "row-start-2 col-start-2 mx-auto flex shrink-0 items-center justify-between gap-(--navbar-gap,calc(var(--spacing)*2)) not-supports-[interpolate-size:allow-keywords]:data-[minimized]:gap-0",
      scroll.minimized
        ? "w-fit max-w-(--navbar-pill-max-width)"
        : cn("w-full", HORIZONTAL_CHROME_WIDTH_CLASS[effectiveChrome]),
      safeHeightClass,
      horizontalSafePadding,
    )
  } else {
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
    const verticalSizingClass =
      scroll.chrome === "pill"
        ? "row-start-2 col-start-2 w-(--navbar-track-width) max-h-[calc(100%-2*var(--navbar-pill-gutter))] py-3 px-2"
        : layout.edge === "left" && layout.safeArea.left
          ? `${layout.flow === "overlay" ? "row-start-2 col-start-2 " : ""}${verticalHeightFill} ${fullWidthClass} pl-[calc(var(--spacing)*2+var(--navbar-safe-area-left,0px))] pr-2 py-3`
          : layout.edge === "right" && layout.safeArea.right
            ? `${layout.flow === "overlay" ? "row-start-2 col-start-2 " : ""}${verticalHeightFill} ${fullWidthClass} pr-[calc(var(--spacing)*2+var(--navbar-safe-area-right,0px))] pl-2 py-3`
            : `${layout.flow === "overlay" ? "row-start-2 col-start-2 " : ""}${verticalHeightFill} ${fullWidthClass} py-3 px-2`

    geometryClass = cn(
      "flex shrink-0 flex-col gap-(--navbar-gap,calc(var(--spacing)*2))",
      railAlignClass,
      verticalSizingClass,
    )
  }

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

  const refs = ref !== undefined ? [setContentElement, ref] : setContentElement

  const element = useRender<NavbarContentState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_CONTENT_STATE_MAPPING,
    props: {
      "data-slot": "navbar-content",
      ...getHidingAttributes(hiding),
      className: cn(
        "relative isolate",
        scroll.hidden ? "pointer-events-none" : "pointer-events-auto",
        geometryClass,
        radiusClass,
        transformClass,
        transitionClass,
        className,
      ),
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
  const inlineVerticalRailOrderClass =
    placement !== "below"
      ? "group-[[data-orientation=vertical][data-flow=inline]]/navbar:order-first"
      : ""

  if (orientation === "vertical") {
    if (flow === "inline") {
      return placement === "below"
        ? "w-full justify-center px-2 pt-1 pb-3"
        : "order-first w-full justify-center px-2 pt-3 pb-1"
    }
    const lateralAlign =
      edge === "left" ? "justify-self-start" : "justify-self-end"
    if (placement === "above") {
      return `row-start-1 col-start-2 mb-2 ${lateralAlign} ${inlineVerticalRailOrderClass}`.trim()
    }
    if (placement === "below") {
      return `row-start-3 col-start-2 mt-2 ${lateralAlign}`
    }
    if (placement === "leading") {
      return `row-start-2 col-start-1 me-2 self-center ${inlineVerticalRailOrderClass}`.trim()
    }
    return `row-start-2 col-start-3 ms-2 self-center ${inlineVerticalRailOrderClass}`.trim()
  }

  // Horizontal orientation (top / bottom)
  if (placement === "leading") {
    return `row-start-2 col-start-1 me-2 self-center ${inlineVerticalRailOrderClass}`.trim()
  }
  if (placement === "trailing") {
    return `row-start-2 col-start-4 ms-2 self-center ${inlineVerticalRailOrderClass}`.trim()
  }
  if (placement === "below") {
    return "row-start-3 col-span-full mt-2"
  }

  // placement === "above"
  const inlineCollapseClass =
    edge === "bottom" && minimizeBehavior === "auto"
      ? "data-[minimized]:row-start-2 data-[minimized]:col-start-3 data-[minimized]:col-end-4 data-[minimized]:mb-0 data-[minimized]:ms-2 data-[minimized]:w-auto data-[minimized]:self-center"
      : ""

  return `row-start-1 col-span-full mb-2 ${inlineCollapseClass} ${inlineVerticalRailOrderClass}`.trim()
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

  const state = useMemo<NavbarAccessoryState>(
    () => ({
      edge: layout.edge,
      orientation: layout.orientation,
      placement,
      minimizeBehavior,
      inContent: true,
      railMode: layout.railMode,
      minimized,
      hidden: false,
    }),
    [
      layout.edge,
      layout.orientation,
      layout.railMode,
      minimizeBehavior,
      minimized,
      placement,
    ],
  )

  const accessoryClassName = cn(
    "flex shrink-0 items-center justify-center gap-(--navbar-gap,calc(var(--spacing)*2)) [&_input]:text-base [&_select]:text-base [&_textarea]:text-base",
    "data-[orientation=vertical]:min-w-0 data-[orientation=vertical]:max-w-full data-[rail-mode=collapsed]:[&_[data-slot=navbar-label]]:sr-only",
    "data-[rail-mode=expanded]:w-full data-[rail-mode=expanded]:justify-stretch",
    minimizeBehavior === "hide" && MINIMIZED_SLOT_HIDE_CLASSES,
    className,
  )

  return useRender<NavbarAccessoryState, HTMLDivElement>({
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

  const state = useMemo<NavbarAccessoryState>(
    () => ({
      edge: layout.edge,
      orientation: layout.orientation,
      placement,
      minimizeBehavior,
      inContent: false,
      railMode: layout.railMode,
      minimized: scroll.minimized,
      hidden: siblingHidden,
    }),
    [
      layout.edge,
      layout.orientation,
      layout.railMode,
      minimizeBehavior,
      placement,
      scroll.minimized,
      siblingHidden,
    ],
  )

  const refs =
    ref !== undefined ? [setAccessoryElement, ref] : setAccessoryElement

  const mergedStyle = useMemo<CSSProperties>(() => {
    const tokenStyle: NavbarTokenStyle = {
      "--navbar-edge-offset": getBarEdgeOffsetValue(scroll.edgeOffset),
      ...style,
    }
    return tokenStyle
  }, [scroll.edgeOffset, style])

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

  const isOffscreen =
    siblingHidden || hiding.startingStyle || hiding.endingStyle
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
    "data-[orientation=vertical]:min-w-0 data-[rail-mode=collapsed]:[&_[data-slot=navbar-label]]:sr-only",
    siblingHidden ? "pointer-events-none" : "pointer-events-auto",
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
    minimizeBehavior === "hide" && MINIMIZED_SLOT_HIDE_CLASSES,
    className,
  )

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

  return useRender<NavbarAccessoryState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_ACCESSORY_STATE_MAPPING,
    props: {
      "data-slot": "navbar-accessory",
      inert: siblingHidden ? true : undefined,
      ...getHidingAttributes(hiding),
      className: accessoryClassName,
      style: mergedStyle,
      ...props,
      children: renderedChildren,
    },
  })
}

export function NavbarAccessory(props: NavbarAccessoryProps) {
  const inContent = use(NavbarContentScopeContext)
  if (inContent) {
    return <NavbarInContentAccessory {...props} />
  }
  return <NavbarSiblingAccessory {...props} />
}
