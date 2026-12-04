"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  NAVBAR_CONTENT_STATE_MAPPING,
  NavbarContentScopeContext,
  useNavbarActions,
  useNavbarLayout,
  useNavbarRuntime,
  useNavbarScroll,
} from "@/components/ui/navbar-core"
import {
  getBarEdgeOffsetValue,
  type BarBorder,
  type BarChrome,
  type BarDensity,
  type BarEdgeOffset,
  type BarFill,
  type BarItemDisplay,
  type BarOrientation,
  type BarRailMode,
  type BarShadow,
} from "@/lib/bar-axis-engine"
import {
  getBarBackdropClasses,
  getNavbarSurfaceTransformClass,
} from "@/lib/bar-backdrop"
import { useBarHidingLifecycle } from "@/lib/bar-hiding"
import type { EdgeDirection } from "@/lib/responsive-config"

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

type NavbarTokenStyle = CSSProperties & {
  [key: `--navbar-${string}`]: string | undefined
}

const HORIZONTAL_CHROME_WIDTH_CLASS: Readonly<Record<BarChrome, string>> =
  Object.freeze({
    full: "max-w-full",
    contained: "max-w-[min(var(--navbar-contained-max-width),100%)]",
    pill: "max-w-[min(calc(100%-2*var(--navbar-pill-content-gutter,var(--navbar-pill-gutter))),var(--navbar-pill-max-width))]",
  })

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
    ? "transition-[max-width,border-radius,height,transform] supports-[interpolate-size:allow-keywords]:[interpolate-size:allow-keywords] supports-[interpolate-size:allow-keywords]:transition-[width,max-width,border-radius,height,transform] group-has-[>[data-slot=navbar-accessory]]/navbar:transition-[max-width,border-radius,height,transform] duration-300 ease-in-out motion-reduce:transition-none group-data-[keyboard-open]/navbar:transition-none"
    : "transition-[width,max-height,border-radius,transform] duration-300 ease-in-out motion-reduce:transition-none"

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

  const backdrop = getBarBackdropClasses({
    edge: layout.edge,
    chrome: effectiveBackdropChrome,
    fill: scroll.fill,
    border: scroll.border,
    shadow: scroll.shadow,
    tierUsesGlass: runtime.tierUsesGlass,
    radiusClass,
  })

  const refs = ref !== undefined ? [setContentElement, ref] : setContentElement

  const element = useRender<NavbarContentState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_CONTENT_STATE_MAPPING,
    props: {
      "data-slot": "navbar-content",
      hidden: hiding.domHidden || undefined,
      ...(hiding.startingStyle ? { "data-starting-style": "" } : {}),
      ...(hiding.endingStyle ? { "data-ending-style": "" } : {}),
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
          <div
            data-slot="navbar-backdrop"
            aria-hidden="true"
            className={backdrop.backdropClassName}
          />
          {backdrop.hasFrameDecoration ? (
            <div aria-hidden="true" className={backdrop.frameClassName} />
          ) : null}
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
