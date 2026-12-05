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
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type Ref,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { Separator as SeparatorPrimitive } from "@base-ui/react/separator"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  getNavbarOffsetTokenStyle,
  MINIMIZED_SLOT_HIDE_CLASSES,
  NavbarInsetScopeContext,
  NavbarLayoutScopeContext,
  NavbarMinimizedContext,
  useNavbarLayout,
  useNavbarNavState,
  useOptionalNavbarDisclosure,
  useOptionalNavbarLayout,
  useOptionalNavbarRuntime,
  warnRedundantNavigationLabel,
  type NavbarMinimizeBehavior,
} from "@/components/ui/navbar-core"
import type {
  BarBehavior,
  BarFlow,
  BarOrientation,
  BarRailMode,
} from "@/lib/bar-axis-engine"
import { useIsomorphicLayoutEffect } from "@/lib/bar-hiding"
import {
  dispatchNavbarHandleClosePress,
  dispatchNavbarHandleTriggerPress,
  useNavbarHandleSnapshot,
  type BarOpenInteractionModality,
  type NavbarHandle,
} from "@/lib/navbar-handle"
import type { EdgeDirection } from "@/lib/responsive-config"
import { isDevEnvironment, warnDevOnce } from "@/lib/responsive-engine"
import {
  NAV_INDICATOR_ELEMENT_CLASS,
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_REST_ACTIVE_RESET_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
  useNavIndicator,
  type NavIndicatorActivePolicy,
  type NavIndicatorReason,
  type NavIndicatorState,
  type NavIndicatorStore,
} from "@/hooks/use-nav-indicator"

const EMPTY_STATE: Readonly<Record<string, never>> = Object.freeze({})
const MAX_WARNED_LINK_ENTRIES = 64
const warnedUnnamedLinks = new Set<string>()

const NAVBAR_MINIMIZABLE_PART_STATE_MAPPING = {
  minimized: (value: boolean) => (value ? { "data-minimized": "" } : null),
}

interface NavbarNavContextValue {
  readonly indicatorEnabled: boolean
  readonly activePolicy: NavIndicatorActivePolicy
  readonly hasCustomIndicator: boolean
  readonly setListElement: (element: HTMLUListElement | null) => void
  readonly registerCustomIndicator: () => () => void
  readonly indicatorStore: NavIndicatorStore
}

const NavbarNavContext = createContext<NavbarNavContextValue | null>(null)

function useNavbarNavContext(partName: string): NavbarNavContextValue {
  const ctx = use(NavbarNavContext)
  if (ctx === null) {
    throw new Error(`${partName} must be used within <NavbarNav>.`)
  }
  return ctx
}

export type NavbarLayoutState = {
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly behavior: BarBehavior
  readonly flow: BarFlow
  readonly railMode: BarRailMode | undefined
}

const NAVBAR_LAYOUT_STATE_MAPPING = {
  edge: (value: EdgeDirection) => ({ "data-edge": value }),
  orientation: (value: BarOrientation) => ({ "data-orientation": value }),
  behavior: (value: BarBehavior) => ({ "data-behavior": value }),
  flow: (value: BarFlow) => ({ "data-flow": value }),
  railMode: (value: BarRailMode | undefined) =>
    value !== undefined ? { "data-rail-mode": value } : null,
}

export type NavbarLayoutProps = useRender.ComponentProps<
  "div",
  NavbarLayoutState
>

function getNavbarLayoutGridClass(edge: EdgeDirection, flow: BarFlow): string {
  if (flow === "overlay") {
    return "relative grid grid-cols-[minmax(0,1fr)]"
  }
  if (edge === "left") {
    return "relative grid grid-cols-[auto_minmax(0,1fr)]"
  }
  if (edge === "right") {
    return "relative grid grid-cols-[minmax(0,1fr)_auto]"
  }
  return "relative grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)]"
}

/**
 * Scroll-invariant 4-edge 0-CLS CSS Grid shell pairing `<Navbar>` and
 * `<NavbarInset>` in constant DOM order (`Navbar` then `NavbarInset`) across
 * all Breakpoints and custom scroll containers. Zero scroll re-renders.
 */
export function NavbarLayout({
  className,
  style,
  render,
  ref,
  children,
  ...props
}: NavbarLayoutProps) {
  const layout = useNavbarLayout()

  const state = useMemo<NavbarLayoutState>(
    () => ({
      edge: layout.edge,
      orientation: layout.orientation,
      behavior: layout.behavior,
      flow: layout.flow,
      railMode: layout.railMode,
    }),
    [
      layout.behavior,
      layout.edge,
      layout.flow,
      layout.orientation,
      layout.railMode,
    ],
  )

  const mergedStyle = useMemo<CSSProperties>(
    () => ({
      ...getNavbarOffsetTokenStyle(layout),
      ...style,
    }),
    [layout, style],
  )

  const element = useRender<NavbarLayoutState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_LAYOUT_STATE_MAPPING,
    props: {
      "data-slot": "navbar-layout",
      className: cn(
        getNavbarLayoutGridClass(layout.edge, layout.flow),
        layout.isCustomScrollContainer && "min-h-full overflow-x-clip",
        className,
      ),
      style: mergedStyle,
      ...props,
      children,
    },
  })

  return (
    <NavbarLayoutScopeContext value={true}>{element}</NavbarLayoutScopeContext>
  )
}

export type NavbarInsetState = {
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly behavior: BarBehavior
  readonly flow: BarFlow
}

const NAVBAR_INSET_STATE_MAPPING = {
  edge: (value: EdgeDirection) => ({ "data-navbar-edge": value }),
  orientation: (value: BarOrientation) => ({
    "data-navbar-orientation": value,
  }),
  behavior: (value: BarBehavior) => ({ "data-navbar-behavior": value }),
  flow: (value: BarFlow) => ({ "data-navbar-flow": value }),
}

export type NavbarInsetProps = useRender.ComponentProps<"div", NavbarInsetState>

/**
 * Scroll-invariant content wrapper paired with `<NavbarProvider>` /
 * `<NavbarLayout>`. Subscribes exclusively to `useNavbarLayout()` (zero
 * scroll re-renders), emits merged `--navbar-offset-*` tokens, reserves bottom
 * clearance (`pb-(--navbar-offset-bottom,0px)`), and applies local
 * `scroll-padding` inside custom scroll containers.
 */
export function NavbarInset({
  className,
  style,
  render,
  ref,
  ...props
}: NavbarInsetProps) {
  const layout = useNavbarLayout()

  const state = useMemo<NavbarInsetState>(
    () => ({
      edge: layout.edge,
      orientation: layout.orientation,
      behavior: layout.behavior,
      flow: layout.flow,
    }),
    [layout.behavior, layout.edge, layout.flow, layout.orientation],
  )

  const mergedStyle = useMemo<CSSProperties>(
    () => ({
      ...getNavbarOffsetTokenStyle(layout),
      ...style,
    }),
    [layout, style],
  )

  const insetPlacementClass =
    layout.flow === "overlay"
      ? "col-start-1 row-start-1"
      : layout.edge === "right" && layout.flow === "inline"
        ? "col-start-1 row-start-1"
        : ""

  const element = useRender<NavbarInsetState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_INSET_STATE_MAPPING,
    props: {
      "data-slot": "navbar-inset",
      className: cn(
        "min-w-0 scroll-pt-(--navbar-offset-top,0px) scroll-pr-(--navbar-offset-right,0px) scroll-pb-(--navbar-offset-bottom,0px) scroll-pl-(--navbar-offset-left,0px) pb-(--navbar-offset-bottom,0px)",
        insetPlacementClass,
        className,
      ),
      style: mergedStyle,
      ...props,
    },
  })

  return (
    <NavbarInsetScopeContext value={true}>{element}</NavbarInsetScopeContext>
  )
}

export type NavbarBrandState = {
  readonly minimized: boolean
}

export interface NavbarBrandProps extends useRender.ComponentProps<
  "div",
  NavbarBrandState
> {
  /** Controls visibility when `<Navbar>` is minimized (`"auto"` hides, `"keep"` stays visible, `"hide"` hides). Defaults to `"auto"`. */
  readonly minimizeBehavior?: NavbarMinimizeBehavior | undefined
}

/**
 * Brand slot inside `<NavbarContent>`. Leaves typography and logo dimensions
 * untouched unless opt-in **Bar Density** is active, and honors per-slot
 * `minimizeBehavior`.
 */
export function NavbarBrand({
  minimizeBehavior = "auto",
  className,
  render,
  ref,
  ...props
}: NavbarBrandProps) {
  const minimized = use(NavbarMinimizedContext)
  const state = useMemo<NavbarBrandState>(() => ({ minimized }), [minimized])

  return useRender<NavbarBrandState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_MINIMIZABLE_PART_STATE_MAPPING,
    props: {
      "data-slot": "navbar-brand",
      "data-minimize-behavior": minimizeBehavior,
      className: cn(
        "flex shrink-0 items-center gap-(--navbar-gap,calc(var(--spacing)*2)) text-(length:--navbar-text,inherit) font-semibold group-data-[density]/navbar:[&_svg:not([class*='size-'])]:size-(--navbar-brand-height) group-data-[orientation=vertical]/navbar:min-w-0 group-data-[orientation=vertical]/navbar:max-w-full group-data-[rail-mode=collapsed]/navbar:justify-center group-data-[rail-mode=collapsed]/navbar:[&_[data-slot=navbar-label]]:sr-only",
        minimizeBehavior !== "keep" && MINIMIZED_SLOT_HIDE_CLASSES,
        className,
      ),
      ...props,
    },
  })
}

export type NavbarNavState = {
  readonly indicator: boolean
  readonly orientation: BarOrientation
}

const NAVBAR_NAV_STATE_MAPPING = {
  indicator: (value: boolean) => (value ? { "data-indicator": "" } : null),
  orientation: (value: BarOrientation) => ({ "data-orientation": value }),
}

export interface NavbarNavProps extends Omit<
  useRender.ComponentProps<"nav", NavbarNavState>,
  "indicator"
> {
  /** Enables the 2D CSS/DOM **Nav Indicator** on `<NavbarList>`. Defaults to `true`. */
  readonly indicator?: boolean | undefined
  /**
   * Controls how the **Nav Indicator** interacts with active links.
   * Defaults to `"separate"` on `edge="top"` and `"rest"` on `bottom`, `left`, and `right`.
   */
  readonly indicatorActivePolicy?: NavIndicatorActivePolicy | undefined
  /** Optional key (e.g. pathname) that triggers an animated **Nav Indicator** re-sync when changed. */
  readonly indicatorSyncKey?: unknown
  /** Optional ref-stabilized imperative callback invoked on **Nav Indicator** state changes at zero re-renders. */
  readonly onIndicatorChange?: ((state: NavIndicatorState) => void) | undefined
}

/**
 * Navigation container inside `<NavbarContent>`. Automatically deduplicates
 * `<nav>` to `<div>` when `<Navbar>` already uses `landmark="navigation"`
 * (adding `role="group"` strictly on that deduplicated `<div>` when an
 * explicit `aria-label` or `aria-labelledby` is supplied without an explicit
 * `role`), coordinates the 2D **Nav Indicator**, and snaps instantaneously on
 * structural layout changes.
 */
export function NavbarNav({
  indicator = true,
  indicatorActivePolicy,
  indicatorSyncKey,
  onIndicatorChange,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  role,
  className,
  render,
  ref,
  children,
  ...props
}: NavbarNavProps) {
  const layout = useNavbarLayout()
  const navState = useNavbarNavState()

  const resolvedActivePolicy: NavIndicatorActivePolicy =
    indicatorActivePolicy ?? (layout.edge === "top" ? "separate" : "rest")

  const deduplicateLandmark = layout.landmark === "navigation"

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      deduplicateLandmark ||
      ariaLabel === undefined ||
      ariaLabel.trim().length === 0
    ) {
      return
    }
    warnRedundantNavigationLabel("NavbarNav", ariaLabel)
  }, [ariaLabel, deduplicateLandmark])

  const navRef = useRef<HTMLElement | null>(null)
  const listRef = useRef<HTMLUListElement | null>(null)
  const mountedRef = useRef(false)
  const [, setElementVersion] = useState(0)
  const [customIndicatorCount, setCustomIndicatorCount] = useState(0)

  useIsomorphicLayoutEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const setNavElement = useCallback((element: HTMLElement | null) => {
    if (navRef.current === element) {
      return
    }
    navRef.current = element
    if (mountedRef.current) {
      setElementVersion((v) => v + 1)
    }
  }, [])

  const setListElement = useCallback((element: HTMLUListElement | null) => {
    if (listRef.current === element) {
      return
    }
    listRef.current = element
    if (mountedRef.current) {
      setElementVersion((v) => v + 1)
    }
  }, [])

  const registerCustomIndicator = useCallback(() => {
    setCustomIndicatorCount((count) => count + 1)
    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      setCustomIndicatorCount((count) => Math.max(0, count - 1))
    }
  }, [])

  const hasCustomIndicator = customIndicatorCount > 0

  const indicatorHandle = useNavIndicator({
    listRef,
    measureContainerRef: hasCustomIndicator ? navRef : undefined,
    enabled: indicator && !navState.minimized,
    activePolicy: resolvedActivePolicy,
    syncKey: indicatorSyncKey,
    onIndicatorChange,
    writeCssVars: true,
  })

  // Structural layout transitions snap instantaneously without diagonal sliding.
  const hasMountedStructuralRef = useRef(false)
  const prevStructuralRef = useRef({
    edge: layout.edge,
    orientation: layout.orientation,
    railMode: layout.railMode,
    itemDisplay: navState.itemDisplay,
    minimized: navState.minimized,
  })

  useIsomorphicLayoutEffect(() => {
    const prev = prevStructuralRef.current
    if (!hasMountedStructuralRef.current) {
      hasMountedStructuralRef.current = true
      prevStructuralRef.current = {
        edge: layout.edge,
        orientation: layout.orientation,
        railMode: layout.railMode,
        itemDisplay: navState.itemDisplay,
        minimized: navState.minimized,
      }
      return
    }
    const changed =
      prev.edge !== layout.edge ||
      prev.orientation !== layout.orientation ||
      prev.railMode !== layout.railMode ||
      prev.itemDisplay !== navState.itemDisplay ||
      prev.minimized !== navState.minimized
    if (!changed) {
      return
    }
    prevStructuralRef.current = {
      edge: layout.edge,
      orientation: layout.orientation,
      railMode: layout.railMode,
      itemDisplay: navState.itemDisplay,
      minimized: navState.minimized,
    }
    if (indicator) {
      indicatorHandle.sync({ instant: true })
    }
  }, [
    indicator,
    indicatorHandle,
    layout.edge,
    layout.orientation,
    layout.railMode,
    navState.itemDisplay,
    navState.minimized,
  ])

  const navContextValue = useMemo<NavbarNavContextValue>(
    () => ({
      indicatorEnabled: indicator && !navState.minimized,
      activePolicy: resolvedActivePolicy,
      hasCustomIndicator,
      setListElement,
      registerCustomIndicator,
      indicatorStore: indicatorHandle.store,
    }),
    [
      hasCustomIndicator,
      indicator,
      indicatorHandle.store,
      navState.minimized,
      registerCustomIndicator,
      resolvedActivePolicy,
      setListElement,
    ],
  )

  const state = useMemo<NavbarNavState>(
    () => ({
      indicator,
      orientation: layout.orientation,
    }),
    [indicator, layout.orientation],
  )

  const hasExplicitLabel =
    (ariaLabel !== undefined && ariaLabel.trim().length > 0) ||
    (ariaLabelledBy !== undefined && ariaLabelledBy.trim().length > 0)
  const resolvedRole =
    role ?? (deduplicateLandmark && hasExplicitLabel ? "group" : undefined)

  const refs = ref !== undefined ? [setNavElement, ref] : setNavElement

  const element = useRender<NavbarNavState, HTMLElement>({
    defaultTagName: deduplicateLandmark ? "div" : "nav",
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_NAV_STATE_MAPPING,
    props: {
      "data-slot": "navbar-nav",
      ...(resolvedRole !== undefined ? { role: resolvedRole } : {}),
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
      className: cn(
        "relative isolate flex",
        layout.orientation === "vertical"
          ? "min-h-0 w-full flex-1 flex-col items-stretch"
          : "min-w-0 items-center",
        layout.orientation === "vertical" &&
          hasCustomIndicator &&
          "overflow-hidden",
        layout.edge === "bottom" &&
          "w-full justify-center group-data-[minimized]/navbar:w-auto",
        className,
      ),
      ...props,
      children,
    },
  })

  return <NavbarNavContext value={navContextValue}>{element}</NavbarNavContext>
}

export type NavbarListState = {
  readonly orientation: BarOrientation
  readonly minimized: boolean
}

const NAVBAR_LIST_STATE_MAPPING = {
  orientation: (value: BarOrientation) => ({ "data-orientation": value }),
  minimized: (value: boolean) => (value ? { "data-minimized": "" } : null),
}

export type NavbarListProps = useRender.ComponentProps<"ul", NavbarListState>

// Static complete Tailwind class literals (required for Tailwind v4 static scanner).
// Uses `:is([data-active],[aria-current]:not([aria-current=false]))` and
// `:nth-child(1_of_[data-slot=navbar-item][data-minimize-behavior=auto])` so the
// fallback never hides all items when the first child has `minimizeBehavior="hide"`.
const NAVBAR_LIST_MINIMIZED_ITEM_CLASSES = [
  "data-[minimized]:[&:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false])))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:has(:is([data-active],[aria-current]:not([aria-current=false]))))]:hidden",
  "data-[minimized]:[&:not(:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false]))))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:nth-child(1_of_[data-slot=navbar-item][data-minimize-behavior=auto]))]:hidden",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:gap-0",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false])))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:has(:is([data-active],[aria-current]:not([aria-current=false]))))]:flex",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false])))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:has(:is([data-active],[aria-current]:not([aria-current=false]))))]:max-w-0",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false])))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:has(:is([data-active],[aria-current]:not([aria-current=false]))))]:opacity-0",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false])))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:has(:is([data-active],[aria-current]:not([aria-current=false]))))]:invisible",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false])))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:has(:is([data-active],[aria-current]:not([aria-current=false]))))]:overflow-hidden",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false])))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:has(:is([data-active],[aria-current]:not([aria-current=false]))))]:pointer-events-none",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:not(:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false]))))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:nth-child(1_of_[data-slot=navbar-item][data-minimize-behavior=auto]))]:flex",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:not(:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false]))))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:nth-child(1_of_[data-slot=navbar-item][data-minimize-behavior=auto]))]:max-w-0",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:not(:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false]))))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:nth-child(1_of_[data-slot=navbar-item][data-minimize-behavior=auto]))]:opacity-0",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:not(:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false]))))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:nth-child(1_of_[data-slot=navbar-item][data-minimize-behavior=auto]))]:invisible",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:not(:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false]))))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:nth-child(1_of_[data-slot=navbar-item][data-minimize-behavior=auto]))]:overflow-hidden",
  "not-supports-[interpolate-size:allow-keywords]:data-[minimized]:[&:not(:has([data-slot=navbar-item]:not([data-minimize-behavior=hide])_:is([data-active],[aria-current]:not([aria-current=false]))))>[data-slot=navbar-item][data-minimize-behavior=auto]:not(:nth-child(1_of_[data-slot=navbar-item][data-minimize-behavior=auto]))]:pointer-events-none",
].join(" ")

/**
 * Navigation `<ul>` container. Renders the 2D `::before` **Nav Indicator** by
 * default, disables `::before` when a custom `<NavbarIndicator>` registers or
 * while minimized, selects visible items in `data-minimized` strictly via CSS
 * `:has()` with a `:first-child` fallback, resets active link backgrounds under
 * `"rest"` policy, serves as the sole vertical scroll container
 * (`overflow-y-auto px-1.5`) on vertical rails, and defensively contains
 * horizontal overflow (`overflow-x-auto`) with focus-ring clearance strictly on
 * `edge="top"` (never `edge="bottom"`).
 */
export function NavbarList({
  className,
  render,
  ref,
  ...props
}: NavbarListProps) {
  const layout = useNavbarLayout()
  const minimized = use(NavbarMinimizedContext)
  const navCtx = use(NavbarNavContext)
  const usePseudoIndicator =
    navCtx !== null && navCtx.indicatorEnabled && !navCtx.hasCustomIndicator
  const resetTriggerBg = navCtx !== null && navCtx.indicatorEnabled
  const resetActiveBg =
    navCtx !== null && navCtx.indicatorEnabled && navCtx.activePolicy === "rest"

  let refs: Ref<HTMLUListElement> | Ref<HTMLUListElement>[] | undefined = ref
  if (navCtx !== null) {
    refs =
      ref !== undefined ? [navCtx.setListElement, ref] : navCtx.setListElement
  }

  const state = useMemo<NavbarListState>(
    () => ({ orientation: layout.orientation, minimized }),
    [layout.orientation, minimized],
  )

  return useRender<NavbarListState, HTMLUListElement>({
    defaultTagName: "ul",
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_LIST_STATE_MAPPING,
    props: {
      "data-slot": "navbar-list",
      className: cn(
        "m-0 flex list-none gap-(--navbar-gap,calc(var(--spacing)*1))",
        layout.orientation === "vertical"
          ? "min-h-0 w-full flex-1 flex-col overflow-y-auto scroll-py-1 px-1.5 py-1"
          : layout.edge === "top"
            ? "min-w-0 max-w-[calc(100%+var(--spacing)*2)] items-center overflow-x-auto scroll-px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-1 -my-1 px-1 py-1 group-data-[density=sm]/navbar:-my-1.5 group-data-[density=sm]/navbar:py-1.5 group-data-[density=xs]/navbar:-my-2 group-data-[density=xs]/navbar:py-2"
            : "items-center p-0",
        layout.edge === "bottom" &&
          "w-full justify-around group-data-[minimized]/navbar:w-auto group-data-[minimized]/navbar:justify-center",
        NAVBAR_LIST_MINIMIZED_ITEM_CLASSES,
        usePseudoIndicator && NAV_INDICATOR_PSEUDO_CLASS,
        resetTriggerBg && NAV_INDICATOR_TRIGGER_RESET_CLASS,
        resetActiveBg && NAV_INDICATOR_REST_ACTIVE_RESET_CLASS,
        className,
      ),
      ...props,
    },
  })
}

export type NavbarItemState = {
  readonly minimized: boolean
}

export interface NavbarItemProps extends useRender.ComponentProps<
  "li",
  NavbarItemState
> {
  /** Controls visibility when `<Navbar>` is minimized (`"auto"` keeps active item or `:first-child` fallback, `"keep"` stays visible, `"hide"` hides). Defaults to `"auto"`. */
  readonly minimizeBehavior?: NavbarMinimizeBehavior | undefined
}

/**
 * List item wrapper (`<li>`) inside `<NavbarList>`.
 */
export function NavbarItem({
  minimizeBehavior = "auto",
  className,
  render,
  ref,
  ...props
}: NavbarItemProps) {
  const minimized = use(NavbarMinimizedContext)
  const state = useMemo<NavbarItemState>(() => ({ minimized }), [minimized])

  return useRender<NavbarItemState, HTMLLIElement>({
    defaultTagName: "li",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_MINIMIZABLE_PART_STATE_MAPPING,
    props: {
      "data-slot": "navbar-item",
      "data-minimize-behavior": minimizeBehavior,
      className: cn(
        "relative flex min-w-0 items-center group-data-[orientation=horizontal]/navbar:shrink-0 group-data-[orientation=vertical]/navbar:w-full group-data-[orientation=vertical]/navbar:justify-center group-data-[rail-mode=expanded]/navbar:justify-stretch",
        minimizeBehavior === "auto" &&
          "not-supports-[interpolate-size:allow-keywords]:max-w-96 not-supports-[interpolate-size:allow-keywords]:transition-[max-width,opacity,visibility] not-supports-[interpolate-size:allow-keywords]:duration-300 not-supports-[interpolate-size:allow-keywords]:ease-out not-supports-[interpolate-size:allow-keywords]:motion-reduce:transition-none",
        minimizeBehavior === "hide" && MINIMIZED_SLOT_HIDE_CLASSES,
        className,
      ),
      ...props,
    },
  })
}

export type NavbarLinkState = {
  readonly active: boolean
}

const NAVBAR_LINK_STATE_MAPPING = {
  active: (value: boolean) => (value ? { "data-active": "" } : null),
}

export interface NavbarLinkProps extends useRender.ComponentProps<
  "a",
  NavbarLinkState
> {
  /** Marks the link as representing the current destination (`data-active` + `aria-current="page"`). */
  readonly active?: boolean | undefined
}

const NAVBAR_COARSE_HIT_AREA_CLASS =
  "pointer-coarse:after:absolute pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 pointer-coarse:after:size-full pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:content-['']"

function warnUnnamedIconOnlyLink(key: string): void {
  warnDevOnce(
    warnedUnnamedLinks,
    key,
    "[shadcn-extended] <NavbarLink> appears to render without an accessible name. Provide a `<NavbarLabel>` child, text content, `aria-label`, or `aria-labelledby`.",
    MAX_WARNED_LINK_ENTRIES,
  )
}

/**
 * Navigation link (`<a>`) inside `<NavbarItem>` supporting Base UI `useRender`,
 * `active`/`aria-current`, **Bar Item Display**, `>= 44x44px` coarse-pointer
 * hit targets, `forced-colors` system active highlight styling, and zero scroll
 * re-renders.
 */
export function NavbarLink({
  active = false,
  "aria-current": ariaCurrent,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  title,
  href,
  className,
  render,
  ref,
  children,
  ...props
}: NavbarLinkProps) {
  const linkRef = useRef<HTMLAnchorElement | null>(null)
  const setLinkElement = useCallback((el: HTMLAnchorElement | null) => {
    linkRef.current = el
  }, [])

  const isActive =
    active ||
    (ariaCurrent !== undefined &&
      ariaCurrent !== false &&
      ariaCurrent !== "false")

  const hasExplicitName =
    (ariaLabel !== undefined && ariaLabel.trim().length > 0) ||
    (ariaLabelledBy !== undefined && ariaLabelledBy.trim().length > 0) ||
    (title !== undefined && title.trim().length > 0)

  useEffect(() => {
    if (!isDevEnvironment() || hasExplicitName) {
      return
    }
    const el = linkRef.current
    if (el === null) {
      return
    }
    const domLabel =
      el.getAttribute("aria-label")?.trim() ||
      el.getAttribute("aria-labelledby")?.trim() ||
      el.getAttribute("title")?.trim() ||
      el.textContent?.trim() ||
      ""
    const hasAccessibleDescendant =
      domLabel.length > 0 ||
      el.querySelector(
        '[aria-label]:not([aria-label=""]), [aria-labelledby]:not([aria-labelledby=""]), img[alt]:not([alt=""]), svg title',
      ) !== null
    if (!hasAccessibleDescendant) {
      warnUnnamedIconOnlyLink(href ?? "no-href")
    }
  }, [hasExplicitName, href, children])

  const state = useMemo<NavbarLinkState>(
    () => ({ active: isActive }),
    [isActive],
  )

  const refs = ref !== undefined ? [setLinkElement, ref] : setLinkElement

  return useRender<NavbarLinkState, HTMLAnchorElement>({
    defaultTagName: "a",
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_LINK_STATE_MAPPING,
    props: {
      "data-slot": "navbar-link",
      ...(href !== undefined ? { href } : {}),
      "aria-current": ariaCurrent ?? (active ? "page" : undefined),
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
      ...(title !== undefined ? { title } : {}),
      className: cn(
        "group/nav-link relative inline-flex h-(--navbar-control-h,calc(var(--spacing)*9)) items-center justify-center gap-(--navbar-gap,calc(var(--spacing)*1.5)) rounded-lg px-(--navbar-control-px,calc(var(--spacing)*3)) text-(length:--navbar-text,var(--text-sm)) font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-[active]:bg-muted/50 data-[active]:text-foreground data-[active]:forced-colors:bg-[Highlight] data-[active]:forced-colors:text-[HighlightText] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--navbar-icon-size,calc(var(--spacing)*4))",
        "group-data-[item-display=stacked]/navbar:h-auto group-data-[item-display=stacked]/navbar:flex-col group-data-[item-display=stacked]/navbar:gap-0.5 group-data-[item-display=stacked]/navbar:px-2 group-data-[item-display=stacked]/navbar:py-1.5",
        "group-data-[item-display=icon]/navbar:px-2.5",
        "group-[[data-minimized][data-item-display=stacked]]/navbar:h-(--navbar-control-h,calc(var(--spacing)*9)) group-[[data-minimized][data-item-display=stacked]]/navbar:flex-row group-[[data-minimized][data-item-display=stacked]]/navbar:px-2.5 group-[[data-minimized][data-item-display=stacked]]/navbar:py-0",
        "group-[[data-minimized][data-item-display=icon-label]]/navbar:px-2.5",
        "group-data-[orientation=vertical]/navbar:min-w-0 group-data-[orientation=vertical]/navbar:max-w-full",
        "group-data-[rail-mode=expanded]/navbar:w-full group-data-[rail-mode=expanded]/navbar:justify-start",
        NAVBAR_COARSE_HIT_AREA_CLASS,
        className,
      ),
      ...props,
      children,
    },
  })
}

export type NavbarLabelState = Readonly<Record<string, never>>
export type NavbarLabelProps = useRender.ComponentProps<
  "span",
  NavbarLabelState
>

/**
 * Lightweight text label (`<span>`, `data-slot="navbar-label"`) that adapts
 * cleanly to **Bar Item Display** (`icon-label`, `stacked`, `icon`, `label`)
 * and minimized states across `<NavbarLink>`, stock `Button`, stock
 * `NavigationMenu`, and `ResponsiveNavigationMenu` without JSX inspection.
 */
export function NavbarLabel({
  className,
  render,
  ref,
  ...props
}: NavbarLabelProps) {
  return useRender<NavbarLabelState, HTMLSpanElement>({
    defaultTagName: "span",
    render,
    ref,
    state: EMPTY_STATE,
    props: {
      "data-slot": "navbar-label",
      className: cn(
        "max-w-full truncate",
        "group-data-[item-display=icon]/navbar:sr-only",
        "group-data-[item-display=stacked]/navbar:text-xs group-data-[item-display=stacked]/navbar:leading-tight",
        "group-[[data-minimized][data-item-display=icon-label]]/navbar:sr-only",
        "group-[[data-minimized][data-item-display=stacked]]/navbar:sr-only",
        className,
      ),
      ...props,
    },
  })
}

export type NavbarIndicatorState = NavIndicatorState

const NAVBAR_INDICATOR_STATE_MAPPING = {
  visible: (value: boolean) => (value ? { "data-visible": "" } : null),
  instant: (value: boolean) => (value ? { "data-instant": "" } : null),
  rect: () => null,
  reason: (value: NavIndicatorReason) => ({ "data-reason": value }),
}

export type NavbarIndicatorProps = useRender.ComponentProps<
  "span",
  NavbarIndicatorState
>

/**
 * Optional custom 2D **Nav Indicator** renderer mounted inside `<NavbarNav>`
 * outside `<NavbarList>`. Registers via layout effect to disable `::before` on
 * `<NavbarList>`, switches the measurement reference frame to `<NavbarNav>`,
 * subscribes via `useSyncExternalStore`, and exposes `{ visible, instant, rect,
 * reason }` to `useRender`.
 */
export function NavbarIndicator({
  className,
  render,
  ref,
  ...props
}: NavbarIndicatorProps) {
  const navCtx = useNavbarNavContext("NavbarIndicator")
  const { registerCustomIndicator, indicatorStore } = navCtx

  useIsomorphicLayoutEffect(() => {
    return registerCustomIndicator()
  }, [registerCustomIndicator])

  const needsRectUpdates = typeof render === "function"
  const cachedStateRef = useRef<NavIndicatorState | null>(null)

  const getFilteredSnapshot = useCallback((): NavIndicatorState => {
    const next = indicatorStore.getSnapshot()
    if (needsRectUpdates) {
      cachedStateRef.current = next
      return next
    }
    const prev = cachedStateRef.current
    if (
      prev !== null &&
      prev.visible === next.visible &&
      prev.instant === next.instant &&
      prev.reason === next.reason
    ) {
      return prev
    }
    cachedStateRef.current = next
    return next
  }, [indicatorStore, needsRectUpdates])

  const indicatorState = useSyncExternalStore(
    indicatorStore.subscribe,
    getFilteredSnapshot,
    indicatorStore.getServerSnapshot,
  )

  return useRender<NavbarIndicatorState, HTMLSpanElement>({
    defaultTagName: "span",
    render,
    ref,
    state: indicatorState,
    stateAttributesMapping: NAVBAR_INDICATOR_STATE_MAPPING,
    props: {
      "data-slot": "navbar-indicator",
      "aria-hidden": true,
      className: cn(NAV_INDICATOR_ELEMENT_CLASS, className),
      ...props,
    },
  })
}

export type NavbarActionsState = {
  readonly minimized: boolean
}

export interface NavbarActionsProps extends useRender.ComponentProps<
  "div",
  NavbarActionsState
> {
  /** Controls visibility when `<Navbar>` is minimized (`"auto"` hides, `"keep"` stays visible, `"hide"` hides). Defaults to `"auto"`. */
  readonly minimizeBehavior?: NavbarMinimizeBehavior | undefined
}

/**
 * Trailing actions slot inside `<NavbarContent>`. Adapts to vertical rail
 * placement (`mt-auto flex-col`), opt-in **Bar Density** tokens, and per-slot
 * `minimizeBehavior`.
 */
export function NavbarActions({
  minimizeBehavior = "auto",
  className,
  render,
  ref,
  ...props
}: NavbarActionsProps) {
  const minimized = use(NavbarMinimizedContext)
  const state = useMemo<NavbarActionsState>(() => ({ minimized }), [minimized])

  return useRender<NavbarActionsState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_MINIMIZABLE_PART_STATE_MAPPING,
    props: {
      "data-slot": "navbar-actions",
      "data-minimize-behavior": minimizeBehavior,
      className: cn(
        "flex shrink-0 items-center gap-(--navbar-gap,calc(var(--spacing)*2)) text-(length:--navbar-text,inherit) [&_button:has(>[data-slot=navbar-badge])]:relative group-data-[orientation=vertical]/navbar:mt-auto group-data-[orientation=vertical]/navbar:min-w-0 group-data-[orientation=vertical]/navbar:max-w-full group-data-[orientation=vertical]/navbar:flex-col group-data-[rail-mode=collapsed]/navbar:[&_[data-slot=navbar-label]]:sr-only group-data-[density]/navbar:[&_svg:not([class*='size-'])]:size-(--navbar-icon-size) group-data-[density]/navbar:**:data-[slot=button]:h-(--navbar-control-h) group-data-[density]/navbar:**:data-[slot=button]:px-(--navbar-control-px) group-data-[density]/navbar:**:data-[slot=button]:text-(length:--navbar-text)",
        minimizeBehavior !== "keep" && MINIMIZED_SLOT_HIDE_CLASSES,
        className,
      ),
      ...props,
    },
  })
}

export type NavbarBadgeState = {
  readonly dot: boolean
}

const NAVBAR_BADGE_STATE_MAPPING = {
  dot: (value: boolean) => (value ? { "data-dot": "" } : null),
}

export interface NavbarBadgeProps extends useRender.ComponentProps<
  "span",
  NavbarBadgeState
> {
  /** Renders a compact indicator dot without visible text content. Defaults to `false`. */
  readonly dot?: boolean | undefined
  /** Optional numeric badge count formatted against `max` (e.g. `120` -> `"99+"`). */
  readonly count?: number | undefined
  /** Maximum numeric count before displaying `"{max}+"`. Defaults to `99`. */
  readonly max?: number | undefined
  /** Optional screen-reader-only announcement text (e.g. `"3 unread messages"`). */
  readonly srLabel?: string | undefined
}

const NAVBAR_BADGE_COMPACT_POSITION_CLASSES = [
  "group-data-[minimized]/navbar:absolute group-data-[minimized]/navbar:top-0.5 group-data-[minimized]/navbar:end-0.5 group-data-[minimized]/navbar:z-10 group-data-[minimized]/navbar:ms-0",
  "group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:absolute group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:top-0.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:end-0.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:z-10 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:ms-0",
  "group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:absolute group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:top-0.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:end-0.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:z-10 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:ms-0",
].join(" ")

const NAVBAR_BADGE_COUNTER_SIZE_CLASSES = [
  "h-5 min-w-5 px-1.5",
  "group-data-[minimized]/navbar:h-4.5 group-data-[minimized]/navbar:min-w-4.5 group-data-[minimized]/navbar:px-1",
  "group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:h-4.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:min-w-4.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:px-1",
  "group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:h-4.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:min-w-4.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:px-1",
].join(" ")

/**
 * Zero-dependency status counter or indicator dot (`<span>`,
 * `data-slot="navbar-badge"`) that switches via `group/navbar` CSS between an
 * inline trailing pill (`icon-label` / `label` and `railMode="expanded"`) and a
 * corner-anchored dot/counter (`icon` / `stacked` and `data-minimized`).
 */
export function NavbarBadge({
  dot = false,
  count,
  max = 99,
  srLabel,
  "aria-hidden": ariaHiddenProp,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  render,
  ref,
  children,
  ...props
}: NavbarBadgeProps) {
  const formattedCount =
    count !== undefined ? (count > max ? `${max}+` : String(count)) : null
  const visualContent = dot ? null : (children ?? formattedCount)
  const hasSrLabel = srLabel !== undefined && srLabel.trim().length > 0
  const hasExplicitAriaName =
    (ariaLabel !== undefined && ariaLabel.trim().length > 0) ||
    (ariaLabelledBy !== undefined && ariaLabelledBy.trim().length > 0)

  const resolvedAriaHidden =
    ariaHiddenProp ??
    (dot && !hasSrLabel && children === undefined && !hasExplicitAriaName
      ? true
      : undefined)

  const renderedChildren = hasSrLabel ? (
    <>
      {visualContent !== null && visualContent !== undefined ? (
        <span aria-hidden="true">{visualContent}</span>
      ) : null}
      <span className="sr-only">{srLabel}</span>
    </>
  ) : (
    visualContent
  )

  const state = useMemo<NavbarBadgeState>(() => ({ dot }), [dot])

  return useRender<NavbarBadgeState, HTMLSpanElement>({
    defaultTagName: "span",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_BADGE_STATE_MAPPING,
    props: {
      "data-slot": "navbar-badge",
      ...(resolvedAriaHidden !== undefined
        ? { "aria-hidden": resolvedAriaHidden }
        : {}),
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
      className: cn(
        "pointer-events-none ms-auto inline-flex shrink-0 items-center justify-center rounded-full bg-primary text-xs leading-none font-medium tabular-nums text-primary-foreground select-none forced-colors:border forced-colors:border-current",
        NAVBAR_BADGE_COMPACT_POSITION_CLASSES,
        dot ? "size-2 min-w-0 p-0" : NAVBAR_BADGE_COUNTER_SIZE_CLASSES,
        className,
      ),
      ...props,
      children: renderedChildren,
    },
  })
}

export type NavbarSeparatorState = SeparatorPrimitive.State
export type NavbarSeparatorProps = SeparatorPrimitive.Props

/**
 * Zero-dependency visual divider built directly on `@base-ui/react/separator`
 * (`data-slot="navbar-separator"`). Automatically inverts its orientation from
 * `useNavbarLayout().orientation` (`vertical` centered divider in horizontal
 * bars; `horizontal` divider in vertical rails), allows explicit `orientation`
 * overrides, supports `useRender`, and hides in `data-minimized`.
 */
const NAVBAR_SEPARATOR_BASE_CLASS =
  "shrink-0 bg-border data-horizontal:my-1 data-horizontal:h-px data-horizontal:w-full data-vertical:mx-1 data-vertical:h-5 data-vertical:w-px data-vertical:self-center group-data-[minimized]/navbar:hidden not-supports-[interpolate-size:allow-keywords]:transition-[width,opacity,visibility,margin] not-supports-[interpolate-size:allow-keywords]:duration-300 not-supports-[interpolate-size:allow-keywords]:ease-out not-supports-[interpolate-size:allow-keywords]:motion-reduce:transition-none not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:mx-0 not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:block not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:w-0 not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:opacity-0 not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:invisible"

export function NavbarSeparator({
  orientation,
  className,
  ...props
}: NavbarSeparatorProps) {
  const layout = useNavbarLayout()
  const resolvedOrientation: BarOrientation =
    orientation ??
    (layout.orientation === "horizontal" ? "vertical" : "horizontal")

  return (
    <SeparatorPrimitive
      data-slot="navbar-separator"
      orientation={resolvedOrientation}
      className={
        typeof className === "function"
          ? (state) => cn(NAVBAR_SEPARATOR_BASE_CLASS, className(state))
          : cn(NAVBAR_SEPARATOR_BASE_CLASS, className)
      }
      {...props}
    />
  )
}

export type NavbarTriggerState = {
  readonly open: boolean
  readonly toggleable: boolean
}

export type NavbarCloseState = {
  readonly open: boolean
  readonly toggleable: boolean
}

const DEFAULT_NAVBAR_CONTROL_BUTTON_CLASS = [
  "relative inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-foreground transition-colors outline-none select-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  NAVBAR_COARSE_HIT_AREA_CLASS,
].join(" ")

export interface NavbarTriggerProps extends useRender.ComponentProps<
  "button",
  NavbarTriggerState
> {
  /**
   * Optional detached `NavbarHandle` (`createNavbarHandle()`). Overrides any
   * ambient `<NavbarProvider>` (enabling cross-bar triggers with zero scroll
   * re-renders), stays mounted across SSR and hydration with `data-toggleable`,
   * and executes safe no-op clicks when non-`toggleable` or unattached.
   */
  readonly handle?: NavbarHandle | undefined
  /**
   * Whether the rendered element is a native `<button>`. Defaults to `true`
   * (automatically inferred as `false` for non-button intrinsic elements such
   * as `render={<div />}`). Pass `false` when rendering a non-`<button>` via a
   * function-form `render` prop or custom wrapper component.
   */
  readonly nativeButton?: boolean | undefined
}

export interface NavbarCloseProps extends useRender.ComponentProps<
  "button",
  NavbarCloseState
> {
  /** Optional detached `NavbarHandle` overriding any ambient `<NavbarProvider>`. */
  readonly handle?: NavbarHandle | undefined
  /**
   * Whether the rendered element is a native `<button>`. Defaults to `true`
   * (automatically inferred as `false` for non-button intrinsic elements such
   * as `render={<div />}`). Pass `false` when rendering a non-`<button>` via a
   * function-form `render` prop or custom wrapper component.
   */
  readonly nativeButton?: boolean | undefined
}

interface NavbarDisclosureControlProps extends Omit<
  NavbarTriggerProps,
  "handle"
> {
  readonly kind: "trigger" | "close"
  readonly isDetached: boolean
  readonly isOpen: boolean
  readonly isToggleable: boolean
  readonly resolvedBarId: string | null
  readonly onActivate: (
    controlEl: HTMLElement | null,
    nativeEvent: Event,
    modality: BarOpenInteractionModality,
  ) => void
}

function NavbarDisclosureControl({
  kind,
  isDetached,
  isOpen,
  isToggleable,
  resolvedBarId,
  onActivate,
  nativeButton,
  type,
  disabled,
  "aria-expanded": ariaExpandedProp,
  "aria-controls": ariaControlsProp,
  className,
  style,
  render,
  ref,
  onPointerDown,
  onKeyDown,
  onClick,
  ...props
}: NavbarDisclosureControlProps) {
  const lastPointerTypeRef = useRef<"mouse" | "touch" | null>(null)
  const lastKeyboardTriggerRef = useRef(false)

  const state = useMemo<NavbarTriggerState>(
    () => ({ open: isOpen, toggleable: isToggleable }),
    [isOpen, isToggleable],
  )

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      if (kind === "trigger") {
        lastKeyboardTriggerRef.current = false
        lastPointerTypeRef.current =
          event.pointerType === "touch" ? "touch" : "mouse"
      }
      onPointerDown?.(event)
    },
    [kind, onPointerDown],
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (
        kind === "trigger" &&
        !disabled &&
        (event.key === "Enter" || event.key === " ")
      ) {
        lastKeyboardTriggerRef.current = true
        lastPointerTypeRef.current = null
      }
      onKeyDown?.(event)
    },
    [disabled, kind, onKeyDown],
  )

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      onClick?.(event)
      const wasKeyboard = lastKeyboardTriggerRef.current
      const pointerType = lastPointerTypeRef.current
      lastKeyboardTriggerRef.current = false
      lastPointerTypeRef.current = null
      if (event.defaultPrevented || disabled) {
        return
      }
      const modality: BarOpenInteractionModality =
        kind === "trigger"
          ? wasKeyboard ||
            (pointerType === null &&
              event.nativeEvent.isTrusted &&
              event.detail === 0)
            ? "keyboard"
            : pointerType === "touch"
              ? "touch"
              : "mouse"
          : "mouse"
      onActivate(event.currentTarget, event.nativeEvent, modality)
    },
    [disabled, kind, onActivate, onClick],
  )

  if (!isDetached && !isToggleable) {
    return null
  }

  const resolvedNativeButton =
    nativeButton ??
    !(
      isValidElement(render) &&
      typeof render.type === "string" &&
      render.type !== "button"
    )

  const resolvedClassName = cn(
    render === undefined && DEFAULT_NAVBAR_CONTROL_BUTTON_CLASS,
    className,
  )
  const resolvedRender: ButtonPrimitive.Props["render"] =
    typeof render === "function"
      ? (renderProps) => render(renderProps, state)
      : render

  const ariaExpanded =
    kind === "trigger" ? (ariaExpandedProp ?? isOpen) : ariaExpandedProp
  const ariaControls =
    ariaControlsProp !== undefined
      ? ariaControlsProp
      : (resolvedBarId ?? undefined)

  return (
    <ButtonPrimitive
      data-slot={kind === "trigger" ? "navbar-trigger" : "navbar-close"}
      data-open={isOpen ? "" : undefined}
      data-closed={!isOpen ? "" : undefined}
      data-toggleable={isToggleable ? "" : undefined}
      ref={ref}
      disabled={disabled}
      nativeButton={resolvedNativeButton}
      render={resolvedRender}
      className={resolvedClassName}
      style={style}
      {...(type !== undefined ? { type } : {})}
      {...(ariaExpanded !== undefined ? { "aria-expanded": ariaExpanded } : {})}
      {...(ariaControls !== undefined ? { "aria-controls": ariaControls } : {})}
      {...props}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      onClick={handleClick}
    />
  )
}

function NavbarDetachedTrigger({
  handle,
  ...props
}: Omit<NavbarTriggerProps, "handle"> & { readonly handle: NavbarHandle }) {
  const handleSnapshot = useNavbarHandleSnapshot(handle)
  const activate = useCallback(
    (
      triggerEl: HTMLElement | null,
      nativeEvent: Event,
      modality: BarOpenInteractionModality,
    ) => {
      dispatchNavbarHandleTriggerPress(handle, triggerEl, nativeEvent, modality)
    },
    [handle],
  )
  return (
    <NavbarDisclosureControl
      kind="trigger"
      isDetached
      isOpen={handleSnapshot.open}
      isToggleable={handleSnapshot.toggleable}
      resolvedBarId={handleSnapshot.barId}
      onActivate={activate}
      {...props}
    />
  )
}

function NavbarAmbientTrigger(props: Omit<NavbarTriggerProps, "handle">) {
  const ambientLayout = useOptionalNavbarLayout()
  const ambientDisclosure = useOptionalNavbarDisclosure()
  const ambientRuntime = useOptionalNavbarRuntime()

  if (
    ambientLayout === null ||
    ambientDisclosure === null ||
    ambientRuntime === null
  ) {
    throw new Error(
      "<NavbarTrigger> must be used within <NavbarProvider> or <Navbar>, or receive an explicit `handle` prop.",
    )
  }

  return (
    <NavbarDisclosureControl
      kind="trigger"
      isDetached={false}
      isOpen={ambientDisclosure.open}
      isToggleable={ambientDisclosure.toggleable}
      resolvedBarId={ambientLayout.barId}
      onActivate={ambientRuntime.dispatchTriggerPress}
      {...props}
    />
  )
}

/**
 * Disclosure trigger (`<button type="button">`, `data-slot="navbar-trigger"`)
 * for `<Navbar behavior="toggleable">`.
 *
 * - **Ambient context-wired (`handle` omitted):** resolves deterministically on
 *   SSR via `ssrBreakpoint` and returns `null` on non-`toggleable` **Breakpoints**.
 * - **Handle-wired (`handle` provided):** overrides any ambient `<NavbarProvider>`
 *   with zero ambient context subscriptions, stays mounted across SSR and
 *   hydration with `data-toggleable` when active, acts as a safe no-op when
 *   non-`toggleable` or unattached, and pairs with CSS responsive utilities
 *   (such as `md:hidden`) to avoid hydration CLS.
 */
export function NavbarTrigger({ handle, ...props }: NavbarTriggerProps) {
  if (handle !== undefined) {
    return <NavbarDetachedTrigger handle={handle} {...props} />
  }
  return <NavbarAmbientTrigger {...props} />
}

function NavbarDetachedClose({
  handle,
  ...props
}: Omit<NavbarCloseProps, "handle"> & { readonly handle: NavbarHandle }) {
  const handleSnapshot = useNavbarHandleSnapshot(handle)
  const activate = useCallback(
    (_el: HTMLElement | null, nativeEvent: Event) => {
      dispatchNavbarHandleClosePress(handle, nativeEvent)
    },
    [handle],
  )
  return (
    <NavbarDisclosureControl
      kind="close"
      isDetached
      isOpen={handleSnapshot.open}
      isToggleable={handleSnapshot.toggleable}
      resolvedBarId={handleSnapshot.barId}
      onActivate={activate}
      {...props}
    />
  )
}

function NavbarAmbientClose(props: Omit<NavbarCloseProps, "handle">) {
  const ambientLayout = useOptionalNavbarLayout()
  const ambientDisclosure = useOptionalNavbarDisclosure()
  const ambientRuntime = useOptionalNavbarRuntime()

  if (
    ambientLayout === null ||
    ambientDisclosure === null ||
    ambientRuntime === null
  ) {
    throw new Error(
      "<NavbarClose> must be used within <NavbarProvider> or <Navbar>, or receive an explicit `handle` prop.",
    )
  }

  const { dispatchClosePress } = ambientRuntime
  const activate = useCallback(
    (_el: HTMLElement | null, nativeEvent: Event) => {
      dispatchClosePress(nativeEvent)
    },
    [dispatchClosePress],
  )

  return (
    <NavbarDisclosureControl
      kind="close"
      isDetached={false}
      isOpen={ambientDisclosure.open}
      isToggleable={ambientDisclosure.toggleable}
      resolvedBarId={ambientLayout.barId}
      onActivate={activate}
      {...props}
    />
  )
}

/**
 * Voluntary dismissal button (`<button type="button">`, `data-slot="navbar-close"`)
 * for `<Navbar behavior="toggleable">`. Restores focus to the last activated
 * `triggerRef` when focus was inside the bar prior to dismissal.
 */
export function NavbarClose({ handle, ...props }: NavbarCloseProps) {
  if (handle !== undefined) {
    return <NavbarDetachedClose handle={handle} {...props} />
  }
  return <NavbarAmbientClose {...props} />
}
