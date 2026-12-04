"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  readScrollMetrics,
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

type MetricsSubscriber = (metrics: ScrollMetrics) => void

interface ScrollProgressContextValue {
  readonly subscribe: (subscriber: MetricsSubscriber) => () => void
  readonly getMetrics: () => ScrollMetrics
}

const ZERO_METRICS: ScrollMetrics = Object.freeze({
  y: 0,
  progress: 0,
  maxScroll: 0,
  velocity: 0,
})

const ScrollProgressContext = createContext<ScrollProgressContextValue | null>(
  null,
)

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

function resolveCurrentContainer(
  container: ScrollContainerInput,
): ResolvedScrollContainer | null {
  if (typeof window === "undefined") {
    return null
  }
  if (container === undefined) {
    return window
  }
  if (container === null) {
    return null
  }
  if ("current" in container) {
    return container.current
  }
  return container
}

function isInteractiveRenderElement(
  render: useRender.RenderProp<ScrollProgressRingState> | undefined,
): boolean {
  if (!isValidElement(render)) {
    return false
  }
  return render.type === "button" || render.type === "a"
}

/**
 * Shared imperative scroll-progress subscription hook handling:
 * - Primitive `range?.start` / `range?.end` comparison (no inline-object churn)
 * - Late `container={ref}` attachment (syncs when `.current` becomes non-null)
 * - Explicit child overrides (`container`, `range`, `enabled`) bypassing ambient context
 * - Child `onProgress` callbacks invoked cleanly even when sharing ambient context
 */
function useScrollProgressSubscription(
  onMetrics: (metrics: ScrollMetrics) => void,
  config?: ScrollProgressConfigProps,
): () => ScrollMetrics {
  const ambient = use(ScrollProgressContext)
  const container = config?.container
  const rangeStart = config?.range?.start
  const rangeEnd = config?.range?.end
  const enabledProp = config?.enabled
  const onProgressProp = config?.onProgress

  const hasExplicitSourceOverride =
    container !== undefined ||
    rangeStart !== undefined ||
    rangeEnd !== undefined ||
    enabledProp !== undefined
  const useAmbient = ambient !== null && !hasExplicitSourceOverride

  const enabled = enabledProp ?? true
  const onMetricsRef = useRef(onMetrics)
  const onProgressRef = useRef(onProgressProp)
  const latestMetricsRef = useRef<ScrollMetrics>(ZERO_METRICS)

  // Track active standalone subscription so late `container={ref}` attachment
  // cleanly binds without tearing down healthy subscriptions on unrelated renders.
  const activeSubRef = useRef<{
    container: ResolvedScrollContainer | null
    enabled: boolean
    rangeStart: number | undefined
    rangeEnd: number | undefined
    cleanup: (() => void) | null
  }>({
    container: null,
    enabled: false,
    rangeStart: undefined,
    rangeEnd: undefined,
    cleanup: null,
  })

  useEffect(() => {
    onMetricsRef.current = onMetrics
    onProgressRef.current = onProgressProp
  })

  // Ambient context subscription path
  useEffect(() => {
    if (!useAmbient || ambient === null) {
      return
    }
    return ambient.subscribe((metrics) => {
      latestMetricsRef.current = metrics
      onMetricsRef.current(metrics)
      onProgressRef.current?.(metrics)
    })
  }, [ambient, useAmbient])

  // Standalone subscription path (supports late ref attachment)
  useEffect(() => {
    if (useAmbient) {
      if (activeSubRef.current.cleanup !== null) {
        activeSubRef.current.cleanup()
        activeSubRef.current.cleanup = null
        activeSubRef.current.container = null
      }
      return
    }

    const resolved = enabled ? resolveCurrentContainer(container) : null
    const sub = activeSubRef.current
    if (
      sub.cleanup !== null &&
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

    sub.container = resolved
    sub.enabled = enabled
    sub.rangeStart = rangeStart
    sub.rangeEnd = rangeEnd

    if (!enabled || resolved === null) {
      latestMetricsRef.current = ZERO_METRICS
      onMetricsRef.current(ZERO_METRICS)
      return
    }

    const range: ScrollRange | undefined =
      rangeStart !== undefined || rangeEnd !== undefined
        ? { start: rangeStart, end: rangeEnd }
        : undefined

    const handleFrame = (metrics: ScrollMetrics) => {
      latestMetricsRef.current = metrics
      onMetricsRef.current(metrics)
      onProgressRef.current?.(metrics)
    }

    const initial = readScrollMetrics(resolved, range)
    handleFrame(initial)
    sub.cleanup = subscribeScrollProgress(handleFrame, {
      container: resolved,
      range,
      immediate: false,
    })
  })

  // Unmount cleanup for standalone subscription
  useEffect(() => {
    const sub = activeSubRef.current
    return () => {
      if (sub.cleanup !== null) {
        sub.cleanup()
        sub.cleanup = null
        sub.container = null
      }
    }
  }, [])

  return useCallback(
    () =>
      useAmbient && ambient !== null
        ? ambient.getMetrics()
        : latestMetricsRef.current,
    [ambient, useAmbient],
  )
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
  const onProgressRef = useRef(onProgress)
  const rangeStart = range?.start
  const rangeEnd = range?.end

  const activeSubRef = useRef<{
    container: ResolvedScrollContainer | null
    enabled: boolean
    rangeStart: number | undefined
    rangeEnd: number | undefined
    cleanup: (() => void) | null
  }>({
    container: null,
    enabled: false,
    rangeStart: undefined,
    rangeEnd: undefined,
    cleanup: null,
  })

  const emitMetrics = useCallback(
    (metrics: ScrollMetrics, notifyConsumer: boolean) => {
      latestMetricsRef.current = metrics
      for (const subscriber of [...subscribers]) {
        if (subscribers.has(subscriber)) {
          subscriber(metrics)
        }
      }
      if (notifyConsumer) {
        onProgressRef.current?.(metrics)
      }
    },
    [subscribers],
  )

  useEffect(() => {
    onProgressRef.current = onProgress
  })

  // Sync subscription on config changes and late `container={ref}` attachment.
  useEffect(() => {
    const resolved = enabled ? resolveCurrentContainer(container) : null
    const sub = activeSubRef.current
    if (
      sub.cleanup !== null &&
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

    sub.container = resolved
    sub.enabled = enabled
    sub.rangeStart = rangeStart
    sub.rangeEnd = rangeEnd

    if (!enabled || resolved === null) {
      emitMetrics(ZERO_METRICS, false)
      return
    }

    const effectiveRange: ScrollRange | undefined =
      rangeStart !== undefined || rangeEnd !== undefined
        ? { start: rangeStart, end: rangeEnd }
        : undefined

    const initial = readScrollMetrics(resolved, effectiveRange)
    emitMetrics(initial, true)
    sub.cleanup = subscribeScrollProgress(
      (metrics) => {
        emitMetrics(metrics, true)
      },
      { container: resolved, range: effectiveRange, immediate: false },
    )
  })

  useEffect(() => {
    const sub = activeSubRef.current
    return () => {
      if (sub.cleanup !== null) {
        sub.cleanup()
        sub.cleanup = null
        sub.container = null
      }
    }
  }, [])

  const contextValue = useMemo<ScrollProgressContextValue>(
    () => ({
      subscribe: (subscriber: MetricsSubscriber) => {
        subscribers.add(subscriber)
        subscriber(latestMetricsRef.current)
        return () => {
          subscribers.delete(subscriber)
        }
      },
      getMetrics: () => latestMetricsRef.current,
    }),
    [subscribers],
  )

  return (
    <ScrollProgressContext value={contextValue}>
      {children}
    </ScrollProgressContext>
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
  /** Positioning mode (`"sticky"` default on top/bottom, `"fixed"` default on left/right, or `"static"` inline). */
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

function getBarTrackPlacementClasses(
  edge: ScrollProgressEdge,
  position: ScrollProgressPosition,
  size: ScrollProgressBarSize,
): string {
  const isVertical = edge === "left" || edge === "right"
  const thickness = isVertical
    ? BAR_VERTICAL_SIZE_CLASSES[size]
    : BAR_HORIZONTAL_SIZE_CLASSES[size]

  if (position === "static") {
    return isVertical
      ? `relative h-full ${thickness}`
      : `relative w-full ${thickness}`
  }

  if (position === "fixed") {
    if (edge === "top") {
      return `fixed inset-x-0 top-0 z-50 ${thickness}`
    }
    if (edge === "bottom") {
      return `fixed inset-x-0 bottom-0 z-50 ${thickness}`
    }
    if (edge === "left") {
      return `fixed inset-y-0 left-0 z-50 ${thickness}`
    }
    return `fixed inset-y-0 right-0 z-50 ${thickness}`
  }

  if (edge === "top") {
    return `sticky top-0 z-50 w-full ${thickness}`
  }
  if (edge === "bottom") {
    return `sticky bottom-0 z-50 w-full ${thickness}`
  }
  if (edge === "left") {
    return `sticky top-0 left-0 z-50 h-full max-h-dvh self-start ${thickness}`
  }
  return `sticky top-0 right-0 z-50 h-full max-h-dvh self-start ${thickness}`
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
  const effectiveRole = role ?? "progressbar"
  const isProgressbar = effectiveRole === "progressbar"
  const resolvedAriaLabel =
    ariaLabel ??
    (isProgressbar && props["aria-labelledby"] === undefined
      ? "Reading progress"
      : undefined)

  const trackRef = useRef<HTMLDivElement | null>(null)
  const indicatorRef = useRef<HTMLDivElement | null>(null)
  const lastPercentRef = useRef<number>(-1)

  const applyMetrics = useCallback(
    (metrics: ScrollMetrics) => {
      const progress = clampUnit(metrics.progress)
      const indicatorEl = indicatorRef.current
      if (indicatorEl !== null) {
        indicatorEl.style.scale = isVertical ? `1 ${progress}` : `${progress} 1`
      }
      if (!isProgressbar) {
        return
      }
      const percent = Math.round(progress * 100)
      const trackEl = trackRef.current
      if (trackEl !== null && lastPercentRef.current !== percent) {
        lastPercentRef.current = percent
        trackEl.setAttribute("aria-valuenow", String(percent))
      }
    },
    [isProgressbar, isVertical],
  )

  const getLatestMetrics = useScrollProgressSubscription(applyMetrics, {
    container,
    range,
    enabled,
    onProgress,
  })

  // Re-apply latest metrics immediately when orientation or role changes.
  useEffect(() => {
    lastPercentRef.current = -1
    applyMetrics(getLatestMetrics())
  }, [applyMetrics, getLatestMetrics])

  const setTrackElement = useCallback(
    (el: HTMLDivElement | null) => {
      trackRef.current = el
      if (el !== null) {
        lastPercentRef.current = -1
        applyMetrics(getLatestMetrics())
      }
    },
    [applyMetrics, getLatestMetrics],
  )

  const state = useMemo<ScrollProgressBarState>(
    () => ({ edge, orientation, position, size }),
    [edge, orientation, position, size],
  )

  const refs = ref !== undefined ? [setTrackElement, ref] : setTrackElement

  return useRender<ScrollProgressBarState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: refs,
    state,
    stateAttributesMapping: SCROLL_PROGRESS_BAR_STATE_MAPPING,
    props: {
      "data-slot": "scroll-progress-bar",
      role: effectiveRole,
      "aria-label": resolvedAriaLabel,
      ...(isProgressbar
        ? {
            "aria-valuemin": 0,
            "aria-valuemax": 100,
            "aria-valuenow": 0,
          }
        : {}),
      className: cn(
        "pointer-events-none overflow-hidden bg-muted/60 forced-colors:border forced-colors:border-transparent",
        getBarTrackPlacementClasses(edge, position, size),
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
}

const RING_SIZE_CLASSES: Readonly<Record<ScrollProgressRingSize, string>> =
  Object.freeze({
    sm: "size-9 text-xs",
    md: "size-11 text-xs",
    lg: "size-14 text-sm",
  })

const RING_PLACEMENT_CLASSES: Readonly<
  Record<ScrollProgressRingPlacement, string>
> = Object.freeze({
  inline: "relative",
  "top-left":
    "fixed top-[calc(1rem+env(safe-area-inset-top,0px))] left-[calc(1rem+env(safe-area-inset-left,0px))] z-50",
  "top-right":
    "fixed top-[calc(1rem+env(safe-area-inset-top,0px))] right-[calc(1rem+env(safe-area-inset-right,0px))] z-50",
  "bottom-left":
    "fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-[calc(1rem+env(safe-area-inset-left,0px))] z-50",
  "bottom-right":
    "fixed right-[calc(1rem+env(safe-area-inset-right,0px))] bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-50",
})

/**
 * Circular SVG scroll progress ring filling clockwise from 12 o'clock via
 * normalized `pathLength={100}` `stroke-dashoffset` with zero React re-renders.
 * Composes centered children (such as `<ScrollProgressValue />` or an icon)
 * and supports `render={<button />}` for Back-to-Top actions without clobbering
 * native button semantics or accessible names.
 */
export function ScrollProgressRing({
  size = "md",
  placement = "inline",
  strokeWidth = 3,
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
  children,
  ...props
}: ScrollProgressRingProps) {
  const isInteractive = isInteractiveRenderElement(render) || role === "button"
  const effectiveRole = role ?? (isInteractive ? undefined : "progressbar")
  const isProgressbar = effectiveRole === "progressbar"
  const resolvedAriaLabel =
    ariaLabel ??
    (isProgressbar && props["aria-labelledby"] === undefined
      ? "Reading progress"
      : undefined)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const circleRef = useRef<SVGCircleElement | null>(null)
  const lastPercentRef = useRef<number>(-1)

  const applyMetrics = useCallback(
    (metrics: ScrollMetrics) => {
      const progress = clampUnit(metrics.progress)
      const circleEl = circleRef.current
      if (circleEl !== null) {
        circleEl.style.strokeDashoffset = String(100 - progress * 100)
      }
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
    [isProgressbar],
  )

  const getLatestMetrics = useScrollProgressSubscription(applyMetrics, {
    container,
    range,
    enabled,
    onProgress,
  })

  useEffect(() => {
    lastPercentRef.current = -1
    applyMetrics(getLatestMetrics())
  }, [applyMetrics, getLatestMetrics])

  const setRootElement = useCallback(
    (el: HTMLDivElement | null) => {
      rootRef.current = el
      if (el !== null) {
        lastPercentRef.current = -1
        applyMetrics(getLatestMetrics())
      }
    },
    [applyMetrics, getLatestMetrics],
  )

  const clampedStroke = Math.min(6, Math.max(1, strokeWidth))
  const radius = 20 - clampedStroke / 2

  const state = useMemo<ScrollProgressRingState>(
    () => ({ size, placement }),
    [placement, size],
  )

  const refs = ref !== undefined ? [setRootElement, ref] : setRootElement

  const element = useRender<ScrollProgressRingState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: refs,
    state,
    stateAttributesMapping: SCROLL_PROGRESS_RING_STATE_MAPPING,
    props: {
      "data-slot": "scroll-progress-ring",
      role: effectiveRole,
      "aria-label": resolvedAriaLabel,
      ...(isProgressbar
        ? {
            "aria-valuemin": 0,
            "aria-valuemax": 100,
            "aria-valuenow": 0,
          }
        : {}),
      className: cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-background/80 font-medium text-foreground shadow-sm backdrop-blur-md contrast-more:bg-background contrast-more:backdrop-blur-none forced-colors:backdrop-blur-none [@media(prefers-reduced-transparency:reduce)]:bg-background [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none",
        isInteractive
          ? "cursor-pointer transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          : "pointer-events-none",
        RING_SIZE_CLASSES[size],
        RING_PLACEMENT_CLASSES[placement],
        className,
      ),
      ...props,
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
            <span className="relative z-10 inline-flex items-center justify-center">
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
  /** Positioning mode (`"sticky"` default on top/bottom, `"fixed"` default on left/right, or `"static"` inline). */
  readonly position?: ScrollProgressPosition | undefined
  /** Track thickness scale (`"xs"`, `"sm"`, `"md"`). Defaults to `"sm"`. */
  readonly size?: ScrollProgressBarSize | undefined
  /** Optional class name applied to each segment track. */
  readonly trackClassName?: string | undefined
  /** Optional class name applied to each segment's GPU-scaled fill indicator. */
  readonly indicatorClassName?: string | undefined
}

function getSegmentsPlacementClasses(
  edge: ScrollProgressEdge,
  position: ScrollProgressPosition,
): string {
  const isVertical = edge === "left" || edge === "right"
  if (position === "static") {
    return isVertical
      ? "relative flex h-full flex-col gap-1"
      : "relative flex w-full flex-row gap-1"
  }
  if (position === "fixed") {
    if (edge === "top") {
      return "fixed inset-x-0 top-0 z-50 flex flex-row gap-1 px-1"
    }
    if (edge === "bottom") {
      return "fixed inset-x-0 bottom-0 z-50 flex flex-row gap-1 px-1"
    }
    if (edge === "left") {
      return "fixed inset-y-0 left-0 z-50 flex flex-col gap-1 py-1"
    }
    return "fixed inset-y-0 right-0 z-50 flex flex-col gap-1 py-1"
  }
  if (edge === "top") {
    return "sticky top-0 z-50 flex w-full flex-row gap-1"
  }
  if (edge === "bottom") {
    return "sticky bottom-0 z-50 flex w-full flex-row gap-1"
  }
  if (edge === "left") {
    return "sticky top-0 left-0 z-50 flex h-full max-h-dvh flex-col gap-1 self-start"
  }
  return "sticky top-0 right-0 z-50 flex h-full max-h-dvh flex-col gap-1 self-start"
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
  const segmentCount = Math.min(24, Math.max(2, Math.round(rawSegments)))
  const orientation = getEdgeOrientation(edge)
  const position = resolveDefaultPosition(edge, positionProp)
  const isVertical = orientation === "vertical"
  const effectiveRole = role ?? "progressbar"
  const isProgressbar = effectiveRole === "progressbar"
  const resolvedAriaLabel =
    ariaLabel ??
    (isProgressbar && props["aria-labelledby"] === undefined
      ? "Reading progress"
      : undefined)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const segmentNodesRef = useRef<HTMLElement[]>([])
  const lastPercentRef = useRef<number>(-1)

  const applyMetrics = useCallback(
    (metrics: ScrollMetrics) => {
      const progress = clampUnit(metrics.progress)
      const scaled = progress * segmentCount
      const nodes = segmentNodesRef.current
      for (let i = 0; i < segmentCount; i += 1) {
        const fillEl = nodes[i]
        if (fillEl !== undefined) {
          const slice = clampUnit(scaled - i)
          fillEl.style.scale = isVertical ? `1 ${slice}` : `${slice} 1`
        }
      }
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
    [isProgressbar, isVertical, segmentCount],
  )

  const getLatestMetrics = useScrollProgressSubscription(applyMetrics, {
    container,
    range,
    enabled,
    onProgress,
  })

  const refreshSegmentNodes = useCallback((root: HTMLDivElement | null) => {
    if (root === null) {
      segmentNodesRef.current = []
      return
    }
    segmentNodesRef.current = Array.from(
      root.querySelectorAll<HTMLElement>(
        '[data-slot="scroll-progress-segment-indicator"]',
      ),
    )
  }, [])

  // Sync cached segment DOM nodes & reapply when `segmentCount`, orientation, or role changes.
  useEffect(() => {
    refreshSegmentNodes(rootRef.current)
    lastPercentRef.current = -1
    applyMetrics(getLatestMetrics())
  }, [applyMetrics, getLatestMetrics, refreshSegmentNodes])

  const setRootElement = useCallback(
    (el: HTMLDivElement | null) => {
      rootRef.current = el
      refreshSegmentNodes(el)
      if (el !== null) {
        lastPercentRef.current = -1
        applyMetrics(getLatestMetrics())
      }
    },
    [applyMetrics, getLatestMetrics, refreshSegmentNodes],
  )

  const state = useMemo<ScrollProgressSegmentsState>(
    () => ({ edge, orientation, position, size, segments: segmentCount }),
    [edge, orientation, position, segmentCount, size],
  )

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
      role: effectiveRole,
      "aria-label": resolvedAriaLabel,
      ...(isProgressbar
        ? {
            "aria-valuemin": 0,
            "aria-valuemax": 100,
            "aria-valuenow": 0,
          }
        : {}),
      className: cn(
        "pointer-events-none",
        getSegmentsPlacementClasses(edge, position),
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
              "size-full rounded-full bg-primary forced-colors:bg-[Highlight]",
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
  const spanRef = useRef<HTMLSpanElement | null>(null)
  const lastTextRef = useRef<string>("")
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

  useEffect(() => {
    formatRef.current = format
    lastTextRef.current = ""
    applyMetrics(getLatestMetrics())
  }, [applyMetrics, format, getLatestMetrics])

  const setSpanElement = useCallback(
    (el: HTMLSpanElement | null) => {
      spanRef.current = el
      if (el !== null) {
        lastTextRef.current = ""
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
      children: format(0),
    },
  })
}
