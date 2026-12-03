"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  compileResponsiveHeaderTable,
  getHeaderScrollPaddingTop,
  getHeaderTopOffsetValue,
  getHeaderTrackHeight,
  resolveHeaderVisualAxes,
  type HeaderAxisConfigInput,
  type HeaderBehavior,
  type HeaderBorder,
  type HeaderChrome,
  type HeaderDensity,
  type HeaderFill,
  type HeaderFlow,
  type HeaderPreset,
  type HeaderShadow,
  type HeaderTopOffset,
} from "@/components/ui/responsive-header-engine"
import { useCompiledBreakpointValue } from "@/hooks/use-responsive-surface"
import {
  useScrollState,
  type ScrollContainerInput,
  type ScrollCssVarsConfig,
  type ScrollDirection,
  type ScrollElementRef,
  type ScrollLandmarkInput,
  type ScrollLandmarkPhase,
  type ScrollMetrics,
  type ScrollPrimaryThresholdOption,
  type ScrollRange,
  type ScrollRetractConfig,
  type ScrollThresholdConfig,
} from "@/hooks/use-scroll-state"
import {
  createHeaderRetractionLockController,
  HeaderRetractionLockContext,
  type HeaderPositionMethod,
  type HeaderRetractionLockController,
} from "@/lib/header-retraction-lock-context"
import type { Breakpoint } from "@/lib/responsive-config"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import { isDevEnvironment } from "@/lib/responsive-engine"

export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

export type ResponsiveHeaderScrollCssVarsOption =
  | boolean
  | (Omit<ScrollCssVarsConfig, "element"> & {
      readonly element?: ScrollCssVarsConfig["element"] | undefined
    })

export interface ResponsiveHeaderConfigProps<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
> extends HeaderAxisConfigInput<TBreakpoint, TLandmarks> {
  /** Scroll container (`undefined` -> `window`, `null` or `.current === null` -> idle). */
  readonly container?: ScrollContainerInput
  /** Primary scroll threshold (`number | { enter, exit } | false`). Defaults to `{ enter: 8, exit: 0 }`. */
  readonly scrollThreshold?: ScrollPrimaryThresholdOption | undefined
  /** Optional named pixel thresholds with optional hysteresis. */
  readonly thresholds?:
    Readonly<Record<TThresholds, ScrollThresholdConfig>> | undefined
  /** Optional named Scroll Landmarks observed via pooled `IntersectionObserver` instances. */
  readonly landmarks?:
    Readonly<Record<TLandmarks, ScrollLandmarkInput>> | undefined
  /** Whether to track scroll direction (`"idle" | "up" | "down"`). Defaults to `false`. */
  readonly trackDirection?: boolean | undefined
  /** Cumulative pixel deadband before `direction` transitions. Defaults to `8`. */
  readonly directionDeadband?: number | undefined
  /** Optional fine-tuning for retractable Header Behavior (`threshold`, `revealAtTop`, `hideDelta`, `showDelta`, `minVelocity`, `showOnScrollUp`). */
  readonly retract?: ScrollRetractConfig | undefined
  /** Explicit external Retraction Lock. Combines with `HeaderRetractionLockContext` and internal `hasFocusWithin`. */
  readonly retractionLocked?: boolean | undefined
  /** Continuous scroll range `{ start?, end? }` used when `scrollCssVars` or `onScrollProgress` is opted in. */
  readonly range?: ScrollRange | undefined
  /**
   * Opt-in imperative CSS custom properties (`--header-scroll-y`,
   * `--header-scroll-progress`) written directly onto `<ResponsiveHeader>`
   * (or a custom target element) with zero React re-renders.
   */
  readonly scrollCssVars?: ResponsiveHeaderScrollCssVarsOption | undefined
  /** Opt-in imperative scroll progress callback invoked inside the store rAF pipeline. */
  readonly onScrollProgress?: ((metrics: ScrollMetrics) => void) | undefined
  /**
   * Single-owner top safe-area clearance (`env(safe-area-inset-top)`).
   * Defaults to `true` on `window` and `false` on custom scroll containers.
   */
  readonly safeAreaTop?: boolean | undefined
}

export interface ResponsiveHeaderLayoutContextValue {
  readonly behavior: HeaderBehavior
  readonly flow: HeaderFlow
  readonly container: ScrollContainerInput
  readonly trackHeightDensity: HeaderDensity | undefined
  readonly maxScrollTopOffset: HeaderTopOffset
  readonly safeAreaTop: boolean
}

export interface ResponsiveHeaderScrollContextValue<
  TThresholds extends string = string,
  TLandmarks extends string = string,
> {
  readonly preset: HeaderPreset
  readonly scrolled: boolean
  readonly retracted: boolean
  readonly locked: boolean
  readonly direction: ScrollDirection
  readonly thresholds: Readonly<Record<TThresholds, boolean>>
  readonly landmarks: Readonly<Record<TLandmarks, ScrollLandmarkPhase>>
  readonly passedLandmarks: readonly TLandmarks[]
  readonly activeLandmark: TLandmarks | null
  readonly chrome: HeaderChrome
  readonly fill: HeaderFill
  readonly border: HeaderBorder
  readonly shadow: HeaderShadow
  readonly topOffset: HeaderTopOffset
  readonly density: HeaderDensity | undefined
}

interface ResponsiveHeaderRuntimeContextValue {
  readonly tierUsesGlass: boolean
  readonly headerLockController: HeaderRetractionLockController
  readonly setHasFocusWithin: (active: boolean) => void
  readonly setHeaderElement: (element: HTMLElement | null) => void
}

const ResponsiveHeaderLayoutContext =
  createContext<ResponsiveHeaderLayoutContextValue | null>(null)

const ResponsiveHeaderScrollContext =
  createContext<ResponsiveHeaderScrollContextValue | null>(null)

const ResponsiveHeaderRuntimeContext =
  createContext<ResponsiveHeaderRuntimeContextValue | null>(null)

/**
 * Reads scroll-invariant header layout metadata (`behavior`, `flow`,
 * `container`, `trackHeightDensity`, `maxScrollTopOffset`, `safeAreaTop`).
 * Consumers such as `<ResponsiveHeaderInset>` incur zero re-renders during scroll.
 */
export function useResponsiveHeaderLayout(): ResponsiveHeaderLayoutContextValue {
  const layout = use(ResponsiveHeaderLayoutContext)
  if (layout === null) {
    throw new Error(
      "useResponsiveHeaderLayout must be used within <ResponsiveHeaderProvider> or <ResponsiveHeader>.",
    )
  }
  return layout
}

/**
 * Reads discrete header scroll state, Retraction Lock state, and resolved
 * visual axes (`chrome`, `fill`, `border`, `shadow`, `topOffset`, `density`).
 */
export function useResponsiveHeaderScroll<
  TThresholds extends string = string,
  TLandmarks extends string = string,
>(): ResponsiveHeaderScrollContextValue<TThresholds, TLandmarks> {
  const scroll = use(ResponsiveHeaderScrollContext)
  if (scroll === null) {
    throw new Error(
      "useResponsiveHeaderScroll must be used within <ResponsiveHeaderProvider> or <ResponsiveHeader>.",
    )
  }
  return scroll as ResponsiveHeaderScrollContextValue<TThresholds, TLandmarks>
}

function useResponsiveHeaderRuntime(): ResponsiveHeaderRuntimeContextValue {
  const runtime = use(ResponsiveHeaderRuntimeContext)
  if (runtime === null) {
    throw new Error(
      "ResponsiveHeader parts must be used within <ResponsiveHeaderProvider> or <ResponsiveHeader>.",
    )
  }
  return runtime
}

interface HeaderElementTarget {
  readonly ref: ScrollElementRef<HTMLElement>
  readonly setElement: (element: HTMLElement | null) => void
}

function createHeaderElementTarget(): HeaderElementTarget {
  let current: HTMLElement | null = null
  return Object.freeze({
    ref: {
      get current() {
        return current
      },
    },
    setElement(element: HTMLElement | null) {
      current = element
    },
  })
}

function resolveDefaultSafeAreaTop(container: ScrollContainerInput): boolean {
  if (container === undefined) {
    return true
  }
  if (typeof window !== "undefined" && container === window) {
    return true
  }
  return false
}

type HeaderTokenStyle = CSSProperties & {
  readonly [key: `--header-${string}`]: string
}

/**
 * Shared local CSS custom property tokens (`--header-track-height`,
 * `--header-safe-area-top`, and `--header-scroll-padding-top`) computed from
 * the canonical engine helpers and applied identically on `<ResponsiveHeader>`
 * and `<ResponsiveHeaderInset>` without mutating `<html>`.
 */
export function getHeaderLayoutTokenStyle(
  layout: ResponsiveHeaderLayoutContextValue,
): HeaderTokenStyle {
  return {
    "--header-track-height": getHeaderTrackHeight(layout.trackHeightDensity),
    "--header-safe-area-top": layout.safeAreaTop
      ? "env(safe-area-inset-top, 0px)"
      : "0px",
    "--header-scroll-padding-top": getHeaderScrollPaddingTop({
      behavior: layout.behavior,
      trackHeightDensity: layout.trackHeightDensity,
      maxScrollTopOffset: layout.maxScrollTopOffset,
      safeAreaTop: layout.safeAreaTop,
    }),
  }
}

function getHeaderOffsetTokenStyle(
  topOffset: HeaderTopOffset,
): HeaderTokenStyle {
  return {
    "--header-offset-y": getHeaderTopOffsetValue(topOffset),
  }
}

const MAX_WARNED_IGNORED_CONFIG_ENTRIES = 64
const warnedIgnoredHeaderProps = new Set<string>()

function warnIgnoredNestedConfigProps(propNames: readonly string[]): void {
  if (!isDevEnvironment() || propNames.length === 0) {
    return
  }
  const key = propNames.join(",")
  if (warnedIgnoredHeaderProps.has(key)) {
    return
  }
  if (warnedIgnoredHeaderProps.size >= MAX_WARNED_IGNORED_CONFIG_ENTRIES) {
    const oldest = warnedIgnoredHeaderProps.keys().next().value
    if (oldest !== undefined) {
      warnedIgnoredHeaderProps.delete(oldest)
    }
  }
  warnedIgnoredHeaderProps.add(key)
  console.warn(
    `[shadcn-extended] <ResponsiveHeader> ignored config prop(s) (${propNames.join(", ")}) because it is rendered inside <ResponsiveHeaderProvider>. Pass configuration props on <ResponsiveHeaderProvider> instead.`,
  )
}

const HEADER_BASE_TOKEN_CLASSES =
  "[--header-bar-height:calc(var(--spacing)*14)] [--header-contained-max-width:80rem] [--header-pill-max-width:64rem] [--header-pill-gutter:1rem] [--header-pill-radius:1.5rem]"

const HEADER_DENSITY_TOKEN_CLASSES = [
  "data-[density=xs]:[--header-bar-height:calc(var(--spacing)*11)] data-[density=xs]:[--header-px:calc(var(--spacing)*2.5)] data-[density=xs]:[--header-gap:calc(var(--spacing)*1)] data-[density=xs]:[--header-text:var(--text-xs)] data-[density=xs]:[--header-control-h:calc(var(--spacing)*7)] data-[density=xs]:[--header-control-px:calc(var(--spacing)*2)] data-[density=xs]:[--header-icon-size:calc(var(--spacing)*3.5)] data-[density=xs]:[--header-brand-height:calc(var(--spacing)*5)]",
  "data-[density=sm]:[--header-bar-height:calc(var(--spacing)*12)] data-[density=sm]:[--header-px:calc(var(--spacing)*3)] data-[density=sm]:[--header-gap:calc(var(--spacing)*1.5)] data-[density=sm]:[--header-text:0.8125rem] data-[density=sm]:[--header-control-h:calc(var(--spacing)*8)] data-[density=sm]:[--header-control-px:calc(var(--spacing)*2.5)] data-[density=sm]:[--header-icon-size:calc(var(--spacing)*3.5)] data-[density=sm]:[--header-brand-height:calc(var(--spacing)*6)]",
  "data-[density=md]:[--header-bar-height:calc(var(--spacing)*14)] data-[density=md]:[--header-px:calc(var(--spacing)*4)] data-[density=md]:[--header-gap:calc(var(--spacing)*2)] data-[density=md]:[--header-text:var(--text-sm)] data-[density=md]:[--header-control-h:calc(var(--spacing)*9)] data-[density=md]:[--header-control-px:calc(var(--spacing)*3)] data-[density=md]:[--header-icon-size:calc(var(--spacing)*4)] data-[density=md]:[--header-brand-height:calc(var(--spacing)*7)]",
  "data-[density=lg]:[--header-bar-height:calc(var(--spacing)*16)] data-[density=lg]:[--header-px:calc(var(--spacing)*6)] data-[density=lg]:[--header-gap:calc(var(--spacing)*3)] data-[density=lg]:[--header-text:var(--text-base)] data-[density=lg]:[--header-control-h:calc(var(--spacing)*10)] data-[density=lg]:[--header-control-px:calc(var(--spacing)*3.5)] data-[density=lg]:[--header-icon-size:calc(var(--spacing)*4.5)] data-[density=lg]:[--header-brand-height:calc(var(--spacing)*8)]",
].join(" ")

const BAR_CHROME_WIDTH_CLASS: Readonly<Record<HeaderChrome, string>> =
  Object.freeze({
    full: "max-w-full",
    contained: "max-w-[min(var(--header-contained-max-width),100%)]",
    pill: "max-w-[min(var(--header-pill-max-width),calc(100%-2*var(--header-pill-gutter)))]",
  })

const BAR_SHADOW_CLASS: Readonly<Record<HeaderShadow, string>> = Object.freeze({
  none: "",
  sm: "shadow-sm",
  md: "shadow-md",
})

export interface ResponsiveHeaderProviderProps<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
> extends ResponsiveHeaderConfigProps<TBreakpoint, TThresholds, TLandmarks> {
  readonly children?: ReactNode | undefined
}

/**
 * Optional provider sharing scroll-invariant layout metadata with sibling
 * `<ResponsiveHeaderInset>` (zero re-renders on scroll) and discrete scroll
 * state with `<ResponsiveHeader>` and its descendants.
 */
export function ResponsiveHeaderProvider<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
>({
  preset,
  behavior,
  flow,
  chrome,
  fill,
  border,
  shadow,
  topOffset,
  density,
  container,
  scrollThreshold,
  thresholds,
  landmarks,
  trackDirection,
  directionDeadband,
  retract,
  retractionLocked = false,
  range,
  scrollCssVars,
  onScrollProgress,
  safeAreaTop: safeAreaTopProp,
  children,
}: ResponsiveHeaderProviderProps<TBreakpoint, TThresholds, TLandmarks>) {
  const responsiveConfig = useResponsiveConfig()

  const compiledTable = compileResponsiveHeaderTable(
    {
      preset,
      behavior,
      flow,
      chrome,
      fill,
      border,
      shadow,
      topOffset,
      density,
    } as HeaderAxisConfigInput<string, TLandmarks>,
    responsiveConfig,
  )

  const tier = useCompiledBreakpointValue(compiledTable)
  const safeAreaTop = safeAreaTopProp ?? resolveDefaultSafeAreaTop(container)

  const [baseLockController] = useState(() =>
    createHeaderRetractionLockController(),
  )
  const contextLocked = useSyncExternalStore(
    baseLockController.subscribe,
    baseLockController.getSnapshot,
    baseLockController.getServerSnapshot,
  )
  const [hasFocusWithin, setHasFocusWithinState] = useState(false)
  const setHasFocusWithin = useCallback((active: boolean) => {
    setHasFocusWithinState((prev) => (prev === active ? prev : active))
  }, [])

  const [headerTarget] = useState(createHeaderElementTarget)
  const setHeaderElement = headerTarget.setElement

  const positionMethod: HeaderPositionMethod =
    tier.behavior === "static" ? "absolute" : "fixed"

  const headerLockController = useMemo<HeaderRetractionLockController>(
    () =>
      Object.freeze({
        acquire: baseLockController.acquire,
        isLocked: baseLockController.isLocked,
        subscribe: baseLockController.subscribe,
        getSnapshot: baseLockController.getSnapshot,
        getServerSnapshot: baseLockController.getServerSnapshot,
        positionMethod,
      }),
    [baseLockController, positionMethod],
  )

  const effectiveLocked =
    Boolean(retractionLocked) || contextLocked || hasFocusWithin

  const effectiveCssVars = useMemo<ScrollCssVarsConfig | undefined>(() => {
    if (!scrollCssVars) {
      return undefined
    }
    if (scrollCssVars === true) {
      return {
        element: headerTarget.ref,
        prefix: "header-scroll",
      }
    }
    return {
      element: scrollCssVars.element ?? headerTarget.ref,
      prefix: scrollCssVars.prefix ?? "header-scroll",
      writeY: scrollCssVars.writeY,
      writeProgress: scrollCssVars.writeProgress,
    }
  }, [headerTarget.ref, scrollCssVars])

  const effectiveRetract =
    tier.behavior === "retractable" ? (retract ?? true) : false

  const scrollSnapshot = useScrollState<TThresholds, TLandmarks>({
    container,
    threshold: scrollThreshold,
    thresholds,
    landmarks,
    trackDirection,
    directionDeadband,
    retract: effectiveRetract,
    locked: effectiveLocked,
    range,
    cssVars: effectiveCssVars,
    onProgress: onScrollProgress,
  })

  const visualAxes = useMemo(
    () =>
      resolveHeaderVisualAxes(
        tier,
        scrollSnapshot.scrolled,
        scrollSnapshot.passedLandmarks,
      ),
    [tier, scrollSnapshot.scrolled, scrollSnapshot.passedLandmarks],
  )

  const layoutValue = useMemo<ResponsiveHeaderLayoutContextValue>(
    () =>
      Object.freeze({
        behavior: tier.behavior,
        flow: tier.flow,
        container,
        trackHeightDensity: tier.trackHeightDensity,
        maxScrollTopOffset: tier.maxScrollTopOffset,
        safeAreaTop,
      }),
    [
      tier.behavior,
      tier.flow,
      container,
      tier.trackHeightDensity,
      tier.maxScrollTopOffset,
      safeAreaTop,
    ],
  )

  const scrollValue = useMemo<
    ResponsiveHeaderScrollContextValue<TThresholds, TLandmarks>
  >(
    () =>
      Object.freeze({
        preset: tier.preset,
        scrolled: scrollSnapshot.scrolled,
        retracted: scrollSnapshot.retracted,
        locked: effectiveLocked,
        direction: scrollSnapshot.direction,
        thresholds: scrollSnapshot.thresholds,
        landmarks: scrollSnapshot.landmarks,
        passedLandmarks: scrollSnapshot.passedLandmarks,
        activeLandmark: scrollSnapshot.activeLandmark,
        chrome: visualAxes.chrome,
        fill: visualAxes.fill,
        border: visualAxes.border,
        shadow: visualAxes.shadow,
        topOffset: visualAxes.topOffset,
        density: visualAxes.density,
      }),
    [tier.preset, scrollSnapshot, effectiveLocked, visualAxes],
  )

  const runtimeValue = useMemo<ResponsiveHeaderRuntimeContextValue>(
    () =>
      Object.freeze({
        tierUsesGlass: tier.tierUsesGlass,
        headerLockController,
        setHasFocusWithin,
        setHeaderElement,
      }),
    [
      tier.tierUsesGlass,
      headerLockController,
      setHasFocusWithin,
      setHeaderElement,
    ],
  )

  return (
    <ResponsiveHeaderRuntimeContext value={runtimeValue}>
      <ResponsiveHeaderLayoutContext value={layoutValue}>
        <ResponsiveHeaderScrollContext
          value={scrollValue as ResponsiveHeaderScrollContextValue}
        >
          {children}
        </ResponsiveHeaderScrollContext>
      </ResponsiveHeaderLayoutContext>
    </ResponsiveHeaderRuntimeContext>
  )
}

export type ResponsiveHeaderState = {
  readonly preset: HeaderPreset
  readonly behavior: HeaderBehavior
  readonly flow: HeaderFlow
  readonly chrome: HeaderChrome
  readonly fill: HeaderFill
  readonly border: HeaderBorder
  readonly shadow: HeaderShadow
  readonly topOffset: HeaderTopOffset
  readonly density: HeaderDensity | undefined
  readonly landmark: string | null
  readonly scrolled: boolean
  readonly retracted: boolean
  readonly locked: boolean
}

const RESPONSIVE_HEADER_STATE_MAPPING = {
  preset: (value: HeaderPreset) => ({ "data-preset": value }),
  behavior: (value: HeaderBehavior) => ({ "data-behavior": value }),
  flow: (value: HeaderFlow) => ({ "data-flow": value }),
  chrome: (value: HeaderChrome) => ({ "data-chrome": value }),
  fill: (value: HeaderFill) => ({ "data-fill": value }),
  border: (value: HeaderBorder) => ({ "data-border": value }),
  shadow: (value: HeaderShadow) => ({ "data-shadow": value }),
  topOffset: (value: HeaderTopOffset) => ({ "data-top-offset": value }),
  density: (value: HeaderDensity | undefined) =>
    value !== undefined ? { "data-density": value } : null,
  landmark: (value: string | null) =>
    value !== null ? { "data-landmark": value } : null,
  scrolled: (value: boolean) => (value ? { "data-scrolled": "" } : null),
  retracted: (value: boolean) => (value ? { "data-retracted": "" } : null),
  locked: (value: boolean) => (value ? { "data-locked": "" } : null),
}

export type ResponsiveHeaderDomProps = useRender.ComponentProps<
  "header",
  ResponsiveHeaderState
>

export type ResponsiveHeaderProps<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
> = ResponsiveHeaderConfigProps<TBreakpoint, TThresholds, TLandmarks> &
  Omit<
    ResponsiveHeaderDomProps,
    keyof ResponsiveHeaderConfigProps<TBreakpoint, TThresholds, TLandmarks>
  >

function ResponsiveHeaderLandmark({
  className,
  style,
  render,
  ref,
  onFocus,
  onBlur,
  children,
  ...props
}: ResponsiveHeaderDomProps) {
  const layout = useResponsiveHeaderLayout()
  const scroll = useResponsiveHeaderScroll()
  const runtime = useResponsiveHeaderRuntime()
  const { setHasFocusWithin } = runtime

  useEffect(() => {
    return () => {
      setHasFocusWithin(false)
    }
  }, [setHasFocusWithin])

  const handleFocus = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      setHasFocusWithin(true)
      onFocus?.(event)
    },
    [onFocus, setHasFocusWithin],
  )

  const handleBlur = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const nextTarget = event.relatedTarget
      if (
        typeof Node === "undefined" ||
        !(nextTarget instanceof Node) ||
        !event.currentTarget.contains(nextTarget)
      ) {
        setHasFocusWithin(false)
      }
      onBlur?.(event)
    },
    [onBlur, setHasFocusWithin],
  )

  const state = useMemo<ResponsiveHeaderState>(
    () => ({
      preset: scroll.preset,
      behavior: layout.behavior,
      flow: layout.flow,
      chrome: scroll.chrome,
      fill: scroll.fill,
      border: scroll.border,
      shadow: scroll.shadow,
      topOffset: scroll.topOffset,
      density: scroll.density,
      landmark: scroll.activeLandmark,
      scrolled: scroll.scrolled,
      retracted: scroll.retracted,
      locked: scroll.locked,
    }),
    [layout.behavior, layout.flow, scroll],
  )

  const mergedStyle = useMemo<CSSProperties>(
    () => ({
      ...getHeaderLayoutTokenStyle(layout),
      ...style,
    }),
    [layout, style],
  )

  const positionClass =
    layout.flow === "overlay"
      ? layout.behavior === "static"
        ? "relative h-0 overflow-visible"
        : "sticky top-0 h-0 overflow-visible"
      : cn(
          layout.behavior === "static" ? "relative" : "sticky top-0",
          layout.safeAreaTop
            ? "h-[calc(var(--header-track-height)+var(--header-safe-area-top))]"
            : "h-(--header-track-height)",
        )

  const refs =
    ref !== undefined
      ? [runtime.setHeaderElement, ref]
      : runtime.setHeaderElement

  // Outer <header> remains strictly free of transform, backdrop-filter,
  // will-change, and contain so nested Base UI portals and fixed positioning
  // never suffer containing-block or Backdrop Root bugs.
  return useRender<ResponsiveHeaderState, HTMLElement>({
    defaultTagName: "header",
    render,
    ref: refs,
    state,
    stateAttributesMapping: RESPONSIVE_HEADER_STATE_MAPPING,
    props: {
      "data-slot": "responsive-header",
      inert: scroll.retracted ? true : undefined,
      className: cn(
        "group/header pointer-events-none z-40 w-full",
        positionClass,
        HEADER_BASE_TOKEN_CLASSES,
        HEADER_DENSITY_TOKEN_CLASSES,
        className,
      ),
      style: mergedStyle,
      ...props,
      onFocus: handleFocus,
      onBlur: handleBlur,
      children: (
        <HeaderRetractionLockContext value={runtime.headerLockController}>
          {children}
        </HeaderRetractionLockContext>
      ),
    },
  })
}

/**
 * Outer `<header>` landmark track (`z-40`, `pointer-events-none`, free of
 * `transform`/`backdrop-filter`/`will-change`/`contain`). Automatically wraps
 * itself in `<ResponsiveHeaderProvider>` when rendered standalone and provides
 * `HeaderRetractionLockContext` exclusively to its own subtree.
 */
export function ResponsiveHeader<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
>({
  preset,
  behavior,
  flow,
  chrome,
  fill,
  border,
  shadow,
  topOffset,
  density,
  container,
  scrollThreshold,
  thresholds,
  landmarks,
  trackDirection,
  directionDeadband,
  retract,
  retractionLocked,
  range,
  scrollCssVars,
  onScrollProgress,
  safeAreaTop,
  ...domProps
}: ResponsiveHeaderProps<TBreakpoint, TThresholds, TLandmarks>) {
  const existingLayout = use(ResponsiveHeaderLayoutContext)

  if (existingLayout !== null) {
    if (isDevEnvironment()) {
      const configEntries: ReadonlyArray<readonly [string, unknown]> = [
        ["preset", preset],
        ["behavior", behavior],
        ["flow", flow],
        ["chrome", chrome],
        ["fill", fill],
        ["border", border],
        ["shadow", shadow],
        ["topOffset", topOffset],
        ["density", density],
        ["container", container],
        ["scrollThreshold", scrollThreshold],
        ["thresholds", thresholds],
        ["landmarks", landmarks],
        ["trackDirection", trackDirection],
        ["directionDeadband", directionDeadband],
        ["retract", retract],
        ["retractionLocked", retractionLocked],
        ["range", range],
        ["scrollCssVars", scrollCssVars],
        ["onScrollProgress", onScrollProgress],
        ["safeAreaTop", safeAreaTop],
      ]
      const ignored: string[] = []
      for (const [name, value] of configEntries) {
        if (value !== undefined) {
          ignored.push(name)
        }
      }
      if (ignored.length > 0) {
        warnIgnoredNestedConfigProps(ignored)
      }
    }
    return <ResponsiveHeaderLandmark {...domProps} />
  }

  return (
    <ResponsiveHeaderProvider
      preset={preset}
      behavior={behavior}
      flow={flow}
      chrome={chrome}
      fill={fill}
      border={border}
      shadow={shadow}
      topOffset={topOffset}
      density={density}
      container={container}
      scrollThreshold={scrollThreshold}
      thresholds={thresholds}
      landmarks={landmarks}
      trackDirection={trackDirection}
      directionDeadband={directionDeadband}
      retract={retract}
      retractionLocked={retractionLocked}
      range={range}
      scrollCssVars={scrollCssVars}
      onScrollProgress={onScrollProgress}
      safeAreaTop={safeAreaTop}
    >
      <ResponsiveHeaderLandmark {...domProps} />
    </ResponsiveHeaderProvider>
  )
}

export type ResponsiveHeaderBarState = {
  readonly chrome: HeaderChrome
  readonly fill: HeaderFill
  readonly border: HeaderBorder
  readonly shadow: HeaderShadow
  readonly topOffset: HeaderTopOffset
  readonly density: HeaderDensity | undefined
  readonly scrolled: boolean
  readonly retracted: boolean
}

const RESPONSIVE_HEADER_BAR_STATE_MAPPING = {
  chrome: (value: HeaderChrome) => ({ "data-chrome": value }),
  fill: (value: HeaderFill) => ({ "data-fill": value }),
  border: (value: HeaderBorder) => ({ "data-border": value }),
  shadow: (value: HeaderShadow) => ({ "data-shadow": value }),
  topOffset: (value: HeaderTopOffset) => ({ "data-top-offset": value }),
  density: (value: HeaderDensity | undefined) =>
    value !== undefined ? { "data-density": value } : null,
  scrolled: (value: boolean) => (value ? { "data-scrolled": "" } : null),
  retracted: (value: boolean) => (value ? { "data-retracted": "" } : null),
}

export type ResponsiveHeaderBarProps = useRender.ComponentProps<
  "div",
  ResponsiveHeaderBarState
>

/**
 * Inner morphing bar shell (`isolation: isolate`, `pointer-events-auto` when
 * visible) that transitions bounded `max-width`, bounded `border-radius`
 * (`1.5rem`, never `9999px`), height, and `translate3d`, paired with an
 * internal `aria-hidden` backdrop layer animated strictly in `opacity`.
 */
export function ResponsiveHeaderBar({
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ResponsiveHeaderBarProps) {
  const layout = useResponsiveHeaderLayout()
  const scroll = useResponsiveHeaderScroll()
  const runtime = useResponsiveHeaderRuntime()

  const state = useMemo<ResponsiveHeaderBarState>(
    () => ({
      chrome: scroll.chrome,
      fill: scroll.fill,
      border: scroll.border,
      shadow: scroll.shadow,
      topOffset: scroll.topOffset,
      density: scroll.density,
      scrolled: scroll.scrolled,
      retracted: scroll.retracted,
    }),
    [scroll],
  )

  const mergedStyle = useMemo<CSSProperties>(
    () => ({
      ...getHeaderOffsetTokenStyle(scroll.topOffset),
      ...style,
    }),
    [scroll.topOffset, style],
  )

  const radiusClass =
    scroll.chrome === "pill"
      ? "rounded-(--header-pill-radius)"
      : scroll.chrome === "contained" && scroll.topOffset !== "none"
        ? "rounded-xl"
        : "rounded-none"

  const barHeightAndSafeAreaClass =
    layout.safeAreaTop && scroll.chrome !== "pill"
      ? "h-[calc(var(--header-bar-height)+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top)]"
      : "h-(--header-bar-height)"

  const transformClass = scroll.retracted
    ? "[transform:translate3d(0,calc(-100%-var(--header-offset-y,0px)-var(--header-safe-area-top,0px)-1rem),0)]"
    : layout.safeAreaTop && scroll.chrome === "pill"
      ? "[transform:translate3d(0,calc(var(--header-offset-y,0px)+var(--header-safe-area-top,0px)),0)]"
      : "[transform:translate3d(0,var(--header-offset-y,0px),0)]"

  // Keep backdrop-blur-md constant whenever this Breakpoint tier can render
  // glass so fill transitions animate strictly in opacity without re-activating
  // GPU blur convolutions when border or shadow is active at top.
  const backdropFillClass = cn(
    runtime.tierUsesGlass && "backdrop-blur-md",
    scroll.fill === "solid"
      ? "bg-background"
      : runtime.tierUsesGlass
        ? "bg-background/80"
        : "bg-background",
    scroll.fill === "transparent" ? "opacity-0" : "opacity-100",
  )

  const backdropBorderClass =
    scroll.border === "hairline"
      ? scroll.chrome === "full"
        ? "border-b border-border/60"
        : "border border-border/60"
      : ""

  const backdropShadowClass = BAR_SHADOW_CLASS[scroll.shadow]
  const hasFrameDecoration =
    backdropBorderClass !== "" || backdropShadowClass !== ""

  return useRender<ResponsiveHeaderBarState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: RESPONSIVE_HEADER_BAR_STATE_MAPPING,
    props: {
      "data-slot": "responsive-header-bar",
      className: cn(
        "relative isolate mx-auto flex w-full items-center justify-between gap-(--header-gap,calc(var(--spacing)*2)) px-(--header-px,calc(var(--spacing)*4))",
        scroll.retracted ? "pointer-events-none" : "pointer-events-auto",
        BAR_CHROME_WIDTH_CLASS[scroll.chrome],
        radiusClass,
        barHeightAndSafeAreaClass,
        transformClass,
        "motion-safe:transition-[max-width,border-radius,height,transform] motion-safe:duration-300 motion-safe:ease-out motion-reduce:transition-none",
        className,
      ),
      style: mergedStyle,
      ...props,
      children: (
        <>
          <div
            data-slot="responsive-header-backdrop"
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0 -z-10",
              radiusClass,
              "motion-safe:transition-opacity motion-safe:duration-200 motion-safe:ease-out motion-reduce:transition-none",
              backdropFillClass,
            )}
          />
          {hasFrameDecoration ? (
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 -z-10",
                radiusClass,
                backdropBorderClass,
                backdropShadowClass,
              )}
            />
          ) : null}
          {children}
        </>
      ),
    },
  })
}
