"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type AriaRole,
  type KeyboardEventHandler,
  type ReactNode,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  resolveScrollContainer,
  subscribeScrollProgress,
  type ResolvedScrollContainer,
  type ScrollContainerInput,
  type ScrollMetrics,
  type ScrollRange,
} from "@/hooks/use-scroll-state"

export type ScrollProgressEdge = "top" | "bottom" | "left" | "right"
export type ScrollProgressPosition = "sticky" | "fixed" | "static"
export type ScrollProgressBarSize = "xs" | "sm" | "md"
export type ScrollProgressRingSize = "sm" | "md" | "lg"
export type ScrollProgressRingPlacement =
  "inline" | "top-left" | "top-right" | "bottom-left" | "bottom-right"
export type ScrollProgressOrientation = "horizontal" | "vertical"

export interface ScrollProgressConfigProps {
  /** Scroll container (`undefined` -> `window`, `null` or `.current === null` -> idle). */
  readonly container?: ScrollContainerInput
  /** Optional scroll range `{ start?, end? }` mapped linearly onto `[0, 1]`. */
  readonly range?: ScrollRange | undefined
  /** Enables or disables scroll progress observation. Defaults to `true`. */
  readonly enabled?: boolean | undefined
  /** Optional imperative callback invoked inside the rAF pipeline with zero React re-renders. */
  readonly onProgress?: ((metrics: ScrollMetrics) => void) | undefined
}

export interface ScrollProgressProps extends ScrollProgressConfigProps {
  readonly children?: ReactNode | undefined
}

type MetricsSubscriber = (
  metrics: ScrollMetrics,
  notifyConsumer: boolean,
) => void

interface ScrollProgressContextValue {
  readonly subscribe: (subscriber: MetricsSubscriber) => () => void
  readonly getMetrics: () => ScrollMetrics
}

interface ScrollProgressAmbientConfig {
  readonly container: ScrollContainerInput
  readonly rangeStart: number | undefined
  readonly rangeEnd: number | undefined
  readonly enabled: boolean
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

const ZERO_METRICS: ScrollMetrics = Object.freeze({
  y: 0,
  progress: 0,
  maxScroll: 0,
  velocity: 0,
})

const ScrollProgressContext = createContext<ScrollProgressContextValue | null>(
  null,
)
const ScrollProgressConfigContext =
  createContext<ScrollProgressAmbientConfig | null>(null)

const DEFAULT_INTERACTIVE_RING_RENDER = <Button variant="ghost" size="icon" />

/**
 * Signals that a descendant `<ScrollProgressValue />` lives inside a
 * `role="progressbar"` surface so it defaults to `aria-hidden="true"` (matching
 * Base UI's `Progress.Value`) and avoids duplicate screen-reader readouts.
 */
const ScrollProgressInsideProgressbarContext = createContext<boolean>(false)

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }
  return Math.min(1, Math.max(0, value))
}

function getEdgeOrientation(
  edge: ScrollProgressEdge,
): ScrollProgressOrientation {
  return edge === "left" || edge === "right" ? "vertical" : "horizontal"
}

function resolveDefaultPosition(
  edge: ScrollProgressEdge,
  position: ScrollProgressPosition | undefined,
): ScrollProgressPosition {
  if (position !== undefined) {
    return position
  }
  return edge === "left" || edge === "right" ? "fixed" : "sticky"
}

function isInteractiveRenderElement(
  render: useRender.RenderProp<ScrollProgressRingState> | undefined,
): boolean {
  if (!isValidElement<Record<string, unknown>>(render)) {
    return false
  }
  if (
    render.type === "button" ||
    render.type === "a" ||
    render.type === Button
  ) {
    return true
  }
  const { onClick, href, to, role, type } = render.props
  return (
    onClick !== undefined ||
    href !== undefined ||
    to !== undefined ||
    role === "button" ||
    role === "link" ||
    type === "button" ||
    type === "submit" ||
    type === "reset"
  )
}

interface UseStandaloneScrollProgressOptions {
  readonly active: boolean
  readonly container: ScrollContainerInput
  readonly rangeStart: number | undefined
  readonly rangeEnd: number | undefined
  readonly enabled: boolean
  readonly onMetrics: (metrics: ScrollMetrics, notifyConsumer: boolean) => void
}

/**
 * Shared standalone `subscribeScrollProgress` lifecycle with late
 * `container={ref}` attachment, primitive `rangeStart`/`rangeEnd` diffing,
 * and clean unmount teardown. Reused by both `<ScrollProgress>` and standalone
 * indicator subscriptions.
 */
function useStandaloneScrollProgress({
  active,
  container,
  rangeStart,
  rangeEnd,
  enabled,
  onMetrics,
}: UseStandaloneScrollProgressOptions): void {
  const onMetricsEvent = useEffectEvent(onMetrics)
  const activeSubRef = useRef<{
    synced: boolean
    container: ResolvedScrollContainer | null
    enabled: boolean
    rangeStart: number | undefined
    rangeEnd: number | undefined
    cleanup: (() => void) | null
  }>({
    synced: false,
    container: null,
    enabled: false,
    rangeStart: undefined,
    rangeEnd: undefined,
    cleanup: null,
  })

  useEffect(() => {
    const sub = activeSubRef.current
    if (!active) {
      if (sub.cleanup !== null) {
        sub.cleanup()
        sub.cleanup = null
      }
      sub.container = null
      sub.synced = false
      return
    }

    const resolved = enabled ? resolveScrollContainer(container) : null
    if (
      sub.synced &&
      sub.container === resolved &&
      sub.enabled === enabled &&
      sub.rangeStart === rangeStart &&
      sub.rangeEnd === rangeEnd
    ) {
      return
    }

    if (sub.cleanup !== null) {
      sub.cleanup()
      sub.cleanup = null
    }

    sub.synced = true
    sub.container = resolved
    sub.enabled = enabled
    sub.rangeStart = rangeStart
    sub.rangeEnd = rangeEnd

    if (!enabled || resolved === null) {
      onMetricsEvent(ZERO_METRICS, false)
      return
    }

    const effectiveRange: ScrollRange | undefined =
      rangeStart !== undefined || rangeEnd !== undefined
        ? { start: rangeStart, end: rangeEnd }
        : undefined

    sub.cleanup = subscribeScrollProgress(
      (metrics) => {
        onMetricsEvent(metrics, true)
      },
      { container: resolved, range: effectiveRange, immediate: true },
    )
  })

  useEffect(() => {
    const sub = activeSubRef.current
    return () => {
      if (sub.cleanup !== null) {
        sub.cleanup()
        sub.cleanup = null
      }
      sub.container = null
      sub.synced = false
    }
  }, [])
}

/**
 * Shared imperative scroll-progress subscription hook handling:
 * - Primitive `range?.start` / `range?.end` comparison (no inline-object churn)
 * - Late `container={ref}` attachment (syncs when `.current` becomes non-null)
 * - Partial child overrides (`container`, `range`, `enabled`) inheriting unset
 *   ambient provider defaults instead of falling back to `window`
 * - Child `onProgress` callbacks invoked cleanly even when sharing ambient context
 */
function useScrollProgressSubscription(
  onMetrics: (metrics: ScrollMetrics) => void,
  config?: ScrollProgressConfigProps,
): () => ScrollMetrics {
  const ambient = use(ScrollProgressContext)
  const ambientConfig = use(ScrollProgressConfigContext)
  const containerProp = config?.container
  const rangeStartProp = config?.range?.start
  const rangeEndProp = config?.range?.end
  const enabledProp = config?.enabled
  const onProgressProp = config?.onProgress

  const effectiveContainer =
    containerProp !== undefined ? containerProp : ambientConfig?.container
  const effectiveRangeStart =
    rangeStartProp !== undefined ? rangeStartProp : ambientConfig?.rangeStart
  const effectiveRangeEnd =
    rangeEndProp !== undefined ? rangeEndProp : ambientConfig?.rangeEnd
  const effectiveEnabled =
    enabledProp !== undefined ? enabledProp : (ambientConfig?.enabled ?? true)

  const useAmbient =
    ambient !== null &&
    ambientConfig !== null &&
    effectiveContainer === ambientConfig.container &&
    Object.is(effectiveRangeStart, ambientConfig.rangeStart) &&
    Object.is(effectiveRangeEnd, ambientConfig.rangeEnd) &&
    effectiveEnabled === ambientConfig.enabled

  const latestMetricsRef = useRef<ScrollMetrics>(ZERO_METRICS)

  const applyMetrics = (metrics: ScrollMetrics, notifyConsumer: boolean) => {
    latestMetricsRef.current = metrics
    onMetrics(metrics)
    if (notifyConsumer) {
      onProgressProp?.(metrics)
    }
  }

  const handleAmbientMetrics = useEffectEvent(applyMetrics)

  // Ambient context subscription path
  useEffect(() => {
    if (!useAmbient || ambient === null) {
      return
    }
    return ambient.subscribe((metrics, notifyConsumer) => {
      handleAmbientMetrics(metrics, notifyConsumer)
    })
  }, [ambient, useAmbient])

  useStandaloneScrollProgress({
    active: !useAmbient,
    container: effectiveContainer,
    rangeStart: effectiveRangeStart,
    rangeEnd: effectiveRangeEnd,
    enabled: effectiveEnabled,
    onMetrics: applyMetrics,
  })

  return useCallback(
    () =>
      useAmbient && ambient !== null
        ? ambient.getMetrics()
        : latestMetricsRef.current,
    [ambient, useAmbient],
  )
}

interface UseScrollProgressTargetOptions {
  readonly role: AriaRole | undefined
  readonly defaultRole: AriaRole | undefined
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly config: ScrollProgressConfigProps
  readonly applyVisual: (progress: number) => void
  readonly onRootChange?: ((el: HTMLDivElement | null) => void) | undefined
}

/**
 * Shared DOM progressbar synchronization hook for `ScrollProgressBar`,
 * `ScrollProgressRing`, and `ScrollProgressSegments`. Centralizes ARIA
 * progressbar attributes, deduplicated `aria-valuenow` writes, and pre-paint
 * layout re-application when orientation, segment count, or role changes.
 */
function useScrollProgressTarget({
  role,
  defaultRole,
  ariaLabel,
  ariaLabelledBy,
  config,
  applyVisual,
  onRootChange,
}: UseScrollProgressTargetOptions) {
  const effectiveRole = role ?? defaultRole
  const isProgressbar = effectiveRole === "progressbar"
  const resolvedAriaLabel =
    ariaLabel ??
    (isProgressbar && ariaLabelledBy === undefined
      ? "Reading progress"
      : undefined)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const lastPercentRef = useRef<number>(-1)

  const applyMetrics = useCallback(
    (metrics: ScrollMetrics) => {
      const progress = clampUnit(metrics.progress)
      applyVisual(progress)
      if (!isProgressbar) {
        return
      }
      const percent = Math.round(progress * 100)
      const rootEl = rootRef.current
      if (rootEl !== null && lastPercentRef.current !== percent) {
        lastPercentRef.current = percent
        rootEl.setAttribute("aria-valuenow", String(percent))
      }
    },
    [applyVisual, isProgressbar],
  )

  const getLatestMetrics = useScrollProgressSubscription(applyMetrics, config)

  useIsomorphicLayoutEffect(() => {
    onRootChange?.(rootRef.current)
    lastPercentRef.current = -1
    applyMetrics(getLatestMetrics())
  }, [applyMetrics, getLatestMetrics, onRootChange])

  const setRootElement = useCallback(
    (el: HTMLDivElement | null) => {
      rootRef.current = el
      onRootChange?.(el)
      if (el !== null) {
        lastPercentRef.current = -1
        applyMetrics(getLatestMetrics())
      }
    },
    [applyMetrics, getLatestMetrics, onRootChange],
  )

  const progressbarProps = {
    ...(effectiveRole !== undefined ? { role: effectiveRole } : {}),
    ...(resolvedAriaLabel !== undefined
      ? { "aria-label": resolvedAriaLabel }
      : {}),
    ...(isProgressbar
      ? {
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-valuenow": 0,
        }
      : {}),
  }

  return { setRootElement, isProgressbar, progressbarProps }
}

/**
 * Composable scroll-progress provider sharing a single rAF-batched
 * `subscribeScrollProgress` store across any number of visual indicators
 * (`ScrollProgressBar`, `ScrollProgressRing`, `ScrollProgressSegments`,
 * `ScrollProgressValue`) with zero React re-renders per scroll pixel.
 */
export function ScrollProgress({
  container,
  range,
  enabled = true,
  onProgress,
  children,
}: ScrollProgressProps) {
  const [subscribers] = useState(() => new Set<MetricsSubscriber>())
  const latestMetricsRef = useRef<ScrollMetrics>(ZERO_METRICS)
  const hasActiveMetricsRef = useRef<boolean>(false)

  useEffect(() => {
    return () => {
      hasActiveMetricsRef.current = false
    }
  }, [])

  const rangeStart = range?.start
  const rangeEnd = range?.end

  useStandaloneScrollProgress({
    active: true,
    container,
    rangeStart,
    rangeEnd,
    enabled,
    onMetrics: (metrics, notifyConsumer) => {
      latestMetricsRef.current = metrics
      hasActiveMetricsRef.current = notifyConsumer
      for (const subscriber of [...subscribers]) {
        if (subscribers.has(subscriber)) {
          subscriber(metrics, notifyConsumer)
        }
      }
      if (notifyConsumer) {
        onProgress?.(metrics)
      }
    },
  })

  const configValue = useMemo<ScrollProgressAmbientConfig>(
    () => ({
      container,
      rangeStart,
      rangeEnd,
      enabled,
    }),
    [container, enabled, rangeEnd, rangeStart],
  )

  const contextValue = useMemo<ScrollProgressContextValue>(
    () => ({
      subscribe: (subscriber: MetricsSubscriber) => {
        subscribers.add(subscriber)
        subscriber(latestMetricsRef.current, hasActiveMetricsRef.current)
        return () => {
          subscribers.delete(subscriber)
        }
      },
      getMetrics: () => latestMetricsRef.current,
    }),
    [subscribers],
  )

  return (
    <ScrollProgressConfigContext value={configValue}>
      <ScrollProgressContext value={contextValue}>
        {children}
      </ScrollProgressContext>
    </ScrollProgressConfigContext>
  )
}

export type ScrollProgressBarState = {
  readonly edge: ScrollProgressEdge
  readonly orientation: ScrollProgressOrientation
  readonly position: ScrollProgressPosition
  readonly size: ScrollProgressBarSize
}

const SCROLL_PROGRESS_BAR_STATE_MAPPING = {
  edge: (value: ScrollProgressEdge) => ({ "data-edge": value }),
  orientation: (value: ScrollProgressOrientation) => ({
    "data-orientation": value,
  }),
  position: (value: ScrollProgressPosition) => ({ "data-position": value }),
  size: (value: ScrollProgressBarSize) => ({ "data-size": value }),
}

export interface ScrollProgressBarProps
  extends
    ScrollProgressConfigProps,
    Omit<
      useRender.ComponentProps<"div", ScrollProgressBarState>,
      keyof ScrollProgressConfigProps
    > {
  /** Edge Direction along which the linear bar anchors (`"top"`, `"bottom"`, `"left"`, `"right"`). Defaults to `"top"`. */
  readonly edge?: ScrollProgressEdge | undefined
  /** Flow positioning (`"sticky"` default on top/bottom, `"fixed"` default on left/right, or `"static"` inline). */
  readonly position?: ScrollProgressPosition | undefined
  /** Track thickness scale (`"xs"`, `"sm"`, `"md"`). Defaults to `"sm"`. */
  readonly size?: ScrollProgressBarSize | undefined
  /** Optional class name applied to the inner GPU-scaled fill indicator. */
  readonly indicatorClassName?: string | undefined
}

const BAR_HORIZONTAL_SIZE_CLASSES: Readonly<
  Record<ScrollProgressBarSize, string>
> = Object.freeze({
  xs: "h-0.5",
  sm: "h-1",
  md: "h-1.5",
})

const BAR_VERTICAL_SIZE_CLASSES: Readonly<
  Record<ScrollProgressBarSize, string>
> = Object.freeze({
  xs: "w-0.5",
  sm: "w-1",
  md: "w-1.5",
})

function getEdgeProgressPlacementClasses(
  edge: ScrollProgressEdge,
  position: ScrollProgressPosition,
): string {
  const isVertical = edge === "left" || edge === "right"
  if (position === "static") {
    return isVertical ? "relative h-full" : "relative w-full"
  }
  if (position === "fixed") {
    if (edge === "top") {
      return "fixed top-[env(safe-area-inset-top,0px)] right-[env(safe-area-inset-right,0px)] left-[env(safe-area-inset-left,0px)] z-40"
    }
    if (edge === "bottom") {
      return "fixed right-[env(safe-area-inset-right,0px)] bottom-[env(safe-area-inset-bottom,0px)] left-[env(safe-area-inset-left,0px)] z-40"
    }
    if (edge === "left") {
      return "fixed top-[env(safe-area-inset-top,0px)] bottom-[env(safe-area-inset-bottom,0px)] left-[env(safe-area-inset-left,0px)] z-40"
    }
    return "fixed top-[env(safe-area-inset-top,0px)] right-[env(safe-area-inset-right,0px)] bottom-[env(safe-area-inset-bottom,0px)] z-40"
  }
  if (edge === "top") {
    return "sticky top-0 z-40 w-full"
  }
  if (edge === "bottom") {
    return "sticky bottom-0 z-40 w-full"
  }
  if (edge === "left") {
    return "sticky top-0 left-0 z-40 h-full max-h-dvh self-start"
  }
  return "sticky top-0 right-0 z-40 h-full max-h-dvh self-start"
}

/**
 * Linear GPU-composited scroll progress bar (`scale` on X/Y axis with RTL
 * support and `forced-colors` visibility) supporting all four Edge Directions
 * (`top`, `bottom`, `left`, `right`) and `sticky`, `fixed`, or `static` flow
 * with zero React re-renders per scroll pixel.
 */
export function ScrollProgressBar({
  edge = "top",
  position: positionProp,
  size = "sm",
  indicatorClassName,
  container,
  range,
  enabled,
  onProgress,
  role,
  "aria-label": ariaLabel,
  className,
  render,
  ref,
  ...props
}: ScrollProgressBarProps) {
  const orientation = getEdgeOrientation(edge)
  const position = resolveDefaultPosition(edge, positionProp)
  const isVertical = orientation === "vertical"
  const indicatorRef = useRef<HTMLDivElement | null>(null)

  const applyVisual = useCallback(
    (progress: number) => {
      const indicatorEl = indicatorRef.current
      if (indicatorEl !== null) {
        indicatorEl.style.scale = isVertical ? `1 ${progress}` : `${progress} 1`
      }
    },
    [isVertical],
  )

  const { setRootElement, progressbarProps } = useScrollProgressTarget({
    role,
    defaultRole: "progressbar",
    ariaLabel,
    ariaLabelledBy: props["aria-labelledby"],
    config: { container, range, enabled, onProgress },
    applyVisual,
  })

  const thicknessClass = isVertical
    ? BAR_VERTICAL_SIZE_CLASSES[size]
    : BAR_HORIZONTAL_SIZE_CLASSES[size]

  const state: ScrollProgressBarState = { edge, orientation, position, size }

  const refs = ref !== undefined ? [setRootElement, ref] : setRootElement

  return useRender<ScrollProgressBarState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: refs,
    state,
    stateAttributesMapping: SCROLL_PROGRESS_BAR_STATE_MAPPING,
    props: {
      "data-slot": "scroll-progress-bar",
      ...progressbarProps,
      className: cn(
        "pointer-events-none overflow-hidden bg-muted/60 forced-colors:border forced-colors:border-transparent",
        getEdgeProgressPlacementClasses(edge, position),
        thicknessClass,
        className,
      ),
      ...props,
      children: (
        <div
          ref={indicatorRef}
          data-slot="scroll-progress-indicator"
          aria-hidden="true"
          className={cn(
            "size-full bg-primary forced-colors:bg-[Highlight]",
            isVertical
              ? "origin-top scale-y-0"
              : "origin-left scale-x-0 rtl:origin-right",
            indicatorClassName,
          )}
        />
      ),
    },
  })
}

export type ScrollProgressRingState = {
  readonly size: ScrollProgressRingSize
  readonly placement: ScrollProgressRingPlacement
}

const SCROLL_PROGRESS_RING_STATE_MAPPING = {
  size: (value: ScrollProgressRingSize) => ({ "data-size": value }),
  placement: (value: ScrollProgressRingPlacement) => ({
    "data-placement": value,
  }),
}

export interface ScrollProgressRingProps
  extends
    ScrollProgressConfigProps,
    Omit<
      useRender.ComponentProps<"div", ScrollProgressRingState>,
      keyof ScrollProgressConfigProps
    > {
  /** Visual diameter token (`"sm"`, `"md"`, `"lg"`). Defaults to `"md"`. */
  readonly size?: ScrollProgressRingSize | undefined
  /** Optional viewport corner placement or `"inline"` flow placement. Defaults to `"inline"`. */
  readonly placement?: ScrollProgressRingPlacement | undefined
  /** SVG stroke width in viewBox units (`1`–`6`). Defaults to `3`. */
  readonly strokeWidth?: number | undefined
  /** Optional class name applied to the background ring track `<circle>`. */
  readonly trackClassName?: string | undefined
  /** Optional class name applied to the foreground filling `<circle>`. */
  readonly indicatorClassName?: string | undefined
  /**
   * Explicitly mark the ring as interactive (`true`) or passive progressbar (`false`),
   * overriding automatic inference from `onClick`, `role`, and `render` element props.
   * Useful for function-form `render` callbacks or wrapped link/button components whose
   * click or navigation handler is encapsulated inside the rendered component.
   */
  readonly interactive?: boolean | undefined
}

const RING_SIZE_CLASSES: Readonly<Record<ScrollProgressRingSize, string>> =
  Object.freeze({
    sm: "size-9 text-xs",
    md: "size-11 text-xs",
    lg: "size-14 text-sm",
  })

const RING_INTERACTIVE_TOUCH_CLASS =
  "touch-manipulation pointer-coarse:after:absolute pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:size-full pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:content-['']"

const RING_PLACEMENT_CLASSES: Readonly<
  Record<ScrollProgressRingPlacement, string>
> = Object.freeze({
  inline: "relative",
  "top-left":
    "fixed top-[calc(1rem+env(safe-area-inset-top,0px))] left-[calc(1rem+env(safe-area-inset-left,0px))] z-40",
  "top-right":
    "fixed top-[calc(1rem+env(safe-area-inset-top,0px))] right-[calc(1rem+env(safe-area-inset-right,0px))] z-40",
  "bottom-left":
    "fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-[calc(1rem+env(safe-area-inset-left,0px))] z-40",
  "bottom-right":
    "fixed right-[calc(1rem+env(safe-area-inset-right,0px))] bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-40",
})

/**
 * Circular SVG scroll progress ring filling clockwise from 12 o'clock via
 * normalized `pathLength={100}` `stroke-dashoffset` with zero React re-renders.
 * Composes centered children (such as `<ScrollProgressValue />` or an icon)
 * and supports interactive `render` props (inferred automatically from native
 * button/anchor tags, `onClick`, `href`, `to`, `role`, or button `type`, or
 * controlled explicitly via `interactive`) for Back-to-Top actions without
 * clobbering native semantics or inner accessible names.
 */
export function ScrollProgressRing({
  size = "md",
  placement = "inline",
  strokeWidth = 3,
  trackClassName,
  indicatorClassName,
  interactive,
  container,
  range,
  enabled,
  onProgress,
  role,
  "aria-label": ariaLabel,
  className,
  render,
  ref,
  children,
  ...props
}: ScrollProgressRingProps) {
  const isInteractive =
    interactive ??
    Boolean(
      props.onClick !== undefined ||
      role === "button" ||
      role === "link" ||
      isInteractiveRenderElement(render),
    )
  const circleRef = useRef<SVGCircleElement | null>(null)

  const applyVisual = useCallback((progress: number) => {
    const circleEl = circleRef.current
    if (circleEl !== null) {
      circleEl.style.strokeDashoffset = String(100 - progress * 100)
    }
  }, [])

  const { setRootElement, isProgressbar, progressbarProps } =
    useScrollProgressTarget({
      role,
      defaultRole: isInteractive ? undefined : "progressbar",
      ariaLabel,
      ariaLabelledBy: props["aria-labelledby"],
      config: { container, range, enabled, onProgress },
      applyVisual,
    })

  const normalizedStroke = Number.isFinite(strokeWidth) ? strokeWidth : 3
  const clampedStroke = Math.min(6, Math.max(1, normalizedStroke))
  const radius = 20 - clampedStroke / 2

  const state: ScrollProgressRingState = { size, placement }

  const refs = ref !== undefined ? [setRootElement, ref] : setRootElement
  const isDefaultLinkRole =
    render === undefined && isInteractive && role === "link"
  const effectiveRender =
    render ??
    (isInteractive && role !== "link"
      ? DEFAULT_INTERACTIVE_RING_RENDER
      : undefined)

  const handleLinkKeyDown: KeyboardEventHandler<HTMLDivElement> | undefined =
    isDefaultLinkRole
      ? (event) => {
          props.onKeyDown?.(event)
          if (
            event.defaultPrevented ||
            event.key !== "Enter" ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.repeat ||
            event.nativeEvent?.isComposing ||
            event.keyCode === 229 ||
            event.target !== event.currentTarget
          ) {
            return
          }
          const ariaDisabled = props["aria-disabled"]
          if (
            ariaDisabled === true ||
            ariaDisabled === "true" ||
            ("disabled" in props && Boolean(props.disabled))
          ) {
            return
          }
          event.preventDefault()
          event.currentTarget.click()
        }
      : props.onKeyDown

  const hasExplicitInteractiveName =
    isInteractive &&
    (ariaLabel !== undefined || props["aria-labelledby"] !== undefined)

  const element = useRender<ScrollProgressRingState, HTMLDivElement>({
    defaultTagName: "div",
    render: effectiveRender,
    ref: refs,
    state,
    stateAttributesMapping: SCROLL_PROGRESS_RING_STATE_MAPPING,
    props: {
      "data-slot": "scroll-progress-ring",
      ...progressbarProps,
      className: cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-background/80 font-medium text-foreground shadow-sm backdrop-blur-md contrast-more:bg-background contrast-more:backdrop-blur-none forced-colors:backdrop-blur-none [@media(prefers-reduced-transparency:reduce)]:bg-background [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none",
        isInteractive
          ? cn(
              "cursor-pointer transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              RING_INTERACTIVE_TOUCH_CLASS,
            )
          : "pointer-events-none",
        RING_SIZE_CLASSES[size],
        RING_PLACEMENT_CLASSES[placement],
        className,
      ),
      ...props,
      ...(isDefaultLinkRole
        ? { tabIndex: props.tabIndex ?? 0, onKeyDown: handleLinkKeyDown }
        : {}),
      children: (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 40 40"
            className="pointer-events-none absolute inset-0 size-full -rotate-90"
          >
            <circle
              data-slot="scroll-progress-ring-track"
              cx="20"
              cy="20"
              r={radius}
              fill="none"
              strokeWidth={clampedStroke}
              className={cn(
                "stroke-muted forced-colors:stroke-[GrayText]",
                trackClassName,
              )}
            />
            <circle
              ref={circleRef}
              data-slot="scroll-progress-ring-indicator"
              cx="20"
              cy="20"
              r={radius}
              fill="none"
              pathLength={100}
              strokeDasharray={100}
              strokeDashoffset={100}
              strokeLinecap="round"
              strokeWidth={clampedStroke}
              className={cn(
                "stroke-primary forced-colors:stroke-[Highlight]",
                indicatorClassName,
              )}
            />
          </svg>
          {children !== undefined ? (
            <span
              aria-hidden={hasExplicitInteractiveName ? "true" : undefined}
              className="relative z-10 inline-flex items-center justify-center"
            >
              {children}
            </span>
          ) : null}
        </>
      ),
    },
  })

  return (
    <ScrollProgressInsideProgressbarContext value={isProgressbar}>
      {element}
    </ScrollProgressInsideProgressbarContext>
  )
}

export type ScrollProgressSegmentsState = {
  readonly edge: ScrollProgressEdge
  readonly orientation: ScrollProgressOrientation
  readonly position: ScrollProgressPosition
  readonly size: ScrollProgressBarSize
  readonly segments: number
}

const SCROLL_PROGRESS_SEGMENTS_STATE_MAPPING = {
  edge: (value: ScrollProgressEdge) => ({ "data-edge": value }),
  orientation: (value: ScrollProgressOrientation) => ({
    "data-orientation": value,
  }),
  position: (value: ScrollProgressPosition) => ({ "data-position": value }),
  size: (value: ScrollProgressBarSize) => ({ "data-size": value }),
  segments: (value: number) => ({ "data-segments": String(value) }),
}

export interface ScrollProgressSegmentsProps
  extends
    ScrollProgressConfigProps,
    Omit<
      useRender.ComponentProps<"div", ScrollProgressSegmentsState>,
      keyof ScrollProgressConfigProps
    > {
  /** Number of visual track segments (`2`–`24`). Defaults to `5`. */
  readonly segments?: number | undefined
  /** Edge Direction along which the segmented bar anchors (`"top"`, `"bottom"`, `"left"`, `"right"`). Defaults to `"top"`. */
  readonly edge?: ScrollProgressEdge | undefined
  /** Flow positioning (`"sticky"` default on top/bottom, `"fixed"` default on left/right, or `"static"` inline). */
  readonly position?: ScrollProgressPosition | undefined
  /** Track thickness scale (`"xs"`, `"sm"`, `"md"`). Defaults to `"sm"`. */
  readonly size?: ScrollProgressBarSize | undefined
  /** Optional class name applied to each segment track. */
  readonly trackClassName?: string | undefined
  /** Optional class name applied to each segment's GPU-scaled fill indicator. */
  readonly indicatorClassName?: string | undefined
}

/**
 * Multi-segment stepped scroll progress indicator along any Edge Direction
 * (`top`, `bottom`, `left`, `right`). Each segment fills progressively across
 * its slice `[i / N, (i + 1) / N]` via GPU `scale` with zero React re-renders.
 */
export function ScrollProgressSegments({
  segments: rawSegments = 5,
  edge = "top",
  position: positionProp,
  size = "sm",
  trackClassName,
  indicatorClassName,
  container,
  range,
  enabled,
  onProgress,
  role,
  "aria-label": ariaLabel,
  className,
  render,
  ref,
  ...props
}: ScrollProgressSegmentsProps) {
  const normalizedSegments = Number.isFinite(rawSegments) ? rawSegments : 5
  const segmentCount = Math.min(24, Math.max(2, Math.round(normalizedSegments)))
  const orientation = getEdgeOrientation(edge)
  const position = resolveDefaultPosition(edge, positionProp)
  const isVertical = orientation === "vertical"
  const segmentNodesRef = useRef<HTMLElement[]>([])
  const segmentCacheRef = useRef<{
    root: HTMLDivElement | null
    count: number
  }>({ root: null, count: 0 })

  const applyVisual = useCallback(
    (progress: number) => {
      const scaled = progress * segmentCount
      const nodes = segmentNodesRef.current
      for (let i = 0; i < segmentCount; i += 1) {
        const fillEl = nodes[i]
        if (fillEl !== undefined) {
          const slice = clampUnit(scaled - i)
          fillEl.style.scale = isVertical ? `1 ${slice}` : `${slice} 1`
        }
      }
    },
    [isVertical, segmentCount],
  )

  const refreshSegmentNodes = useCallback(
    (root: HTMLDivElement | null) => {
      if (root === null) {
        segmentCacheRef.current = { root: null, count: 0 }
        segmentNodesRef.current = []
        return
      }
      if (
        segmentCacheRef.current.root === root &&
        segmentCacheRef.current.count === segmentCount
      ) {
        return
      }
      segmentCacheRef.current = { root, count: segmentCount }
      segmentNodesRef.current = Array.from(
        root.querySelectorAll<HTMLElement>(
          '[data-slot="scroll-progress-segment-indicator"]',
        ),
      )
    },
    [segmentCount],
  )

  const { setRootElement, progressbarProps } = useScrollProgressTarget({
    role,
    defaultRole: "progressbar",
    ariaLabel,
    ariaLabelledBy: props["aria-labelledby"],
    config: { container, range, enabled, onProgress },
    applyVisual,
    onRootChange: refreshSegmentNodes,
  })

  const state: ScrollProgressSegmentsState = {
    edge,
    orientation,
    position,
    size,
    segments: segmentCount,
  }

  const segmentIndices = useMemo(
    () => Array.from({ length: segmentCount }, (_, idx) => idx),
    [segmentCount],
  )

  const thicknessClass = isVertical
    ? BAR_VERTICAL_SIZE_CLASSES[size]
    : BAR_HORIZONTAL_SIZE_CLASSES[size]

  const refs = ref !== undefined ? [setRootElement, ref] : setRootElement

  return useRender<ScrollProgressSegmentsState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: refs,
    state,
    stateAttributesMapping: SCROLL_PROGRESS_SEGMENTS_STATE_MAPPING,
    props: {
      "data-slot": "scroll-progress-segments",
      ...progressbarProps,
      className: cn(
        "pointer-events-none flex gap-1",
        isVertical ? "flex-col" : "flex-row",
        position === "fixed" && (isVertical ? "py-1" : "px-1"),
        getEdgeProgressPlacementClasses(edge, position),
        className,
      ),
      ...props,
      children: segmentIndices.map((idx) => (
        <div
          key={idx}
          data-slot="scroll-progress-segment"
          aria-hidden="true"
          className={cn(
            "flex-1 overflow-hidden rounded-full bg-muted/60 forced-colors:border forced-colors:border-transparent",
            thicknessClass,
            trackClassName,
          )}
        >
          <div
            data-slot="scroll-progress-segment-indicator"
            className={cn(
              "size-full bg-primary forced-colors:bg-[Highlight]",
              isVertical
                ? "origin-top scale-y-0"
                : "origin-left scale-x-0 rtl:origin-right",
              indicatorClassName,
            )}
          />
        </div>
      )),
    },
  })
}

export type ScrollProgressValueState = Readonly<Record<string, never>>
const EMPTY_VALUE_STATE: ScrollProgressValueState = Object.freeze({})

export interface ScrollProgressValueProps
  extends
    ScrollProgressConfigProps,
    Omit<
      useRender.ComponentProps<"span", ScrollProgressValueState>,
      keyof ScrollProgressConfigProps
    > {
  /** Custom formatter mapping `[0, 1]` progress to display text. Defaults to `${Math.round(p * 100)}%`. */
  readonly format?: ((progress: number) => string) | undefined
}

function defaultFormatProgress(progress: number): string {
  return `${Math.round(clampUnit(progress) * 100)}%`
}

/**
 * Composable zero-re-render percentage/text readout (`<span>`, `tabular-nums`)
 * that updates imperatively from an ambient `<ScrollProgress>` provider or
 * standalone scroll container. Automatically applies `aria-hidden="true"` when
 * nested inside a `role="progressbar"` ring to avoid duplicate screen-reader
 * announcements.
 */
export function ScrollProgressValue({
  format = defaultFormatProgress,
  container,
  range,
  enabled,
  onProgress,
  "aria-hidden": ariaHiddenProp,
  className,
  render,
  ref,
  ...props
}: ScrollProgressValueProps) {
  const insideProgressbar = use(ScrollProgressInsideProgressbarContext)
  const [initialText] = useState(() => format(0))
  const spanRef = useRef<HTMLSpanElement | null>(null)
  const lastTextRef = useRef<string | null>(null)
  const formatRef = useRef(format)

  const applyMetrics = useCallback((metrics: ScrollMetrics) => {
    const nextText = formatRef.current(metrics.progress)
    const spanEl = spanRef.current
    if (spanEl !== null && lastTextRef.current !== nextText) {
      lastTextRef.current = nextText
      spanEl.textContent = nextText
    }
  }, [])

  const getLatestMetrics = useScrollProgressSubscription(applyMetrics, {
    container,
    range,
    enabled,
    onProgress,
  })

  useIsomorphicLayoutEffect(() => {
    formatRef.current = format
    lastTextRef.current = null
    applyMetrics(getLatestMetrics())
  }, [applyMetrics, format, getLatestMetrics])

  const setSpanElement = useCallback(
    (el: HTMLSpanElement | null) => {
      spanRef.current = el
      if (el !== null) {
        lastTextRef.current = null
        applyMetrics(getLatestMetrics())
      }
    },
    [applyMetrics, getLatestMetrics],
  )

  const refs = ref !== undefined ? [setSpanElement, ref] : setSpanElement

  return useRender<ScrollProgressValueState, HTMLSpanElement>({
    defaultTagName: "span",
    render,
    ref: refs,
    state: EMPTY_VALUE_STATE,
    props: {
      "data-slot": "scroll-progress-value",
      "aria-hidden": ariaHiddenProp ?? (insideProgressbar ? true : undefined),
      className: cn("font-mono tabular-nums", className),
      ...props,
      children: initialText,
    },
  })
}
