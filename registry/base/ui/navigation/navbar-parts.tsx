"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react"
import { Separator as SeparatorPrimitive } from "@base-ui/react/separator"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  getNavbarOffsetTokenStyle,
  NavbarContentScopeContext,
  NavbarInsetScopeContext,
  NavbarLayoutScopeContext,
  NavbarMinimizedContext,
  useNavbarLayout,
  useNavbarRuntime,
  useNavbarScroll,
  useOptionalNavbarDisclosure,
  useOptionalNavbarLayout,
  useOptionalNavbarRuntime,
  warnRedundantNavigationLabel,
} from "@/components/ui/navbar-core"
import {
  getBarEdgeOffsetValue,
  type BarBehavior,
  type BarChrome,
  type BarFlow,
  type BarOrientation,
  type BarRailMode,
} from "@/lib/bar-axis-engine"
import {
  getBarBackdropClasses,
  getNavbarSurfaceTransformClass,
} from "@/lib/bar-backdrop"
import { useBarHidingLifecycle } from "@/lib/bar-hiding"
import {
  useNavbarHandleSnapshot,
  type BarOpenInteractionModality,
  type NavbarHandle,
} from "@/lib/navbar-handle"
import type { EdgeDirection } from "@/lib/responsive-config"
import { isDevEnvironment, warnDevOnce } from "@/lib/responsive-engine"
import {
  NAV_INDICATOR_ELEMENT_CLASS,
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
  useNavIndicator,
  type NavIndicatorActivePolicy,
  type NavIndicatorReason,
  type NavIndicatorState,
  type NavIndicatorStore,
} from "@/hooks/use-nav-indicator"

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

const EMPTY_STATE: Readonly<Record<string, never>> = Object.freeze({})
const MAX_WARNED_LINK_ENTRIES = 64
const warnedUnnamedLinks = new Set<string>()

export type NavbarMinimizeBehavior = "auto" | "keep" | "hide"

const NAVBAR_MINIMIZABLE_PART_STATE_MAPPING = {
  minimized: (value: boolean) => (value ? { "data-minimized": "" } : null),
}

// Chrome/Edge 129+ & Safari 26+ (@supports interpolate-size: allow-keywords) hide via
// `display: none` while NavbarContent smoothly interpolates `w-full` <-> `w-fit`.
// Firefox & older Safari (@supports not) collapse via pure-CSS 2B (`max-w-0 opacity-0 invisible`)
// so hidden slots animate smoothly and stay removed from Tab order and the a11y tree.
const MINIMIZED_SLOT_HIDE_CLASSES =
  "data-[minimized]:hidden not-supports-[interpolate-size:allow-keywords]:max-w-96 not-supports-[interpolate-size:allow-keywords]:transition-[max-width,opacity,visibility,padding,margin] not-supports-[interpolate-size:allow-keywords]:duration-300 not-supports-[interpolate-size:allow-keywords]:ease-out not-supports-[interpolate-size:allow-keywords]:motion-reduce:transition-none not-supports-[interpolate-size:allow-keywords]:data-[minimized]:flex not-supports-[interpolate-size:allow-keywords]:data-[minimized]:max-w-0 not-supports-[interpolate-size:allow-keywords]:data-[minimized]:opacity-0 not-supports-[interpolate-size:allow-keywords]:data-[minimized]:invisible not-supports-[interpolate-size:allow-keywords]:data-[minimized]:overflow-hidden not-supports-[interpolate-size:allow-keywords]:data-[minimized]:pointer-events-none not-supports-[interpolate-size:allow-keywords]:data-[minimized]:m-0 not-supports-[interpolate-size:allow-keywords]:data-[minimized]:p-0"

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
        "flex shrink-0 items-center gap-(--navbar-gap,calc(var(--spacing)*2)) text-(length:--navbar-text,inherit) font-semibold group-data-[density]/navbar:[&_svg:not([class*='size-'])]:size-(--navbar-brand-height)",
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
  const scroll = useNavbarScroll()

  const resolvedActivePolicy: NavIndicatorActivePolicy =
    indicatorActivePolicy ?? (layout.edge === "top" ? "separate" : "rest")

  const deduplicateLandmark = layout.landmark === "navigation"

  if (
    isDevEnvironment() &&
    !deduplicateLandmark &&
    ariaLabel !== undefined &&
    ariaLabel.trim().length > 0
  ) {
    warnRedundantNavigationLabel("NavbarNav", ariaLabel)
  }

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
    enabled: indicator && !scroll.minimized,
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
    itemDisplay: scroll.itemDisplay,
    minimized: scroll.minimized,
  })

  useIsomorphicLayoutEffect(() => {
    const prev = prevStructuralRef.current
    if (!hasMountedStructuralRef.current) {
      hasMountedStructuralRef.current = true
      prevStructuralRef.current = {
        edge: layout.edge,
        orientation: layout.orientation,
        railMode: layout.railMode,
        itemDisplay: scroll.itemDisplay,
        minimized: scroll.minimized,
      }
      return
    }
    const changed =
      prev.edge !== layout.edge ||
      prev.orientation !== layout.orientation ||
      prev.railMode !== layout.railMode ||
      prev.itemDisplay !== scroll.itemDisplay ||
      prev.minimized !== scroll.minimized
    if (!changed) {
      return
    }
    prevStructuralRef.current = {
      edge: layout.edge,
      orientation: layout.orientation,
      railMode: layout.railMode,
      itemDisplay: scroll.itemDisplay,
      minimized: scroll.minimized,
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
    scroll.itemDisplay,
    scroll.minimized,
  ])

  const navContextValue = useMemo<NavbarNavContextValue>(
    () => ({
      indicatorEnabled: indicator && !scroll.minimized,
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
      registerCustomIndicator,
      resolvedActivePolicy,
      scroll.minimized,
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

const REST_ACTIVE_BG_RESET_CLASS =
  "**:data-[slot=navbar-link]:data-[active]:bg-transparent"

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
 * `"rest"` policy, and serves as the sole vertical scroll container
 * (`overflow-y-auto px-1.5`) on vertical rails.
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
          : "items-center p-0",
        layout.edge === "bottom" &&
          "w-full justify-around group-data-[minimized]/navbar:w-auto group-data-[minimized]/navbar:justify-center",
        NAVBAR_LIST_MINIMIZED_ITEM_CLASSES,
        usePseudoIndicator && NAV_INDICATOR_PSEUDO_CLASS,
        resetTriggerBg && NAV_INDICATOR_TRIGGER_RESET_CLASS,
        resetActiveBg && REST_ACTIVE_BG_RESET_CLASS,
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
        "relative flex min-w-0 items-center group-data-[orientation=vertical]/navbar:w-full group-data-[orientation=vertical]/navbar:justify-center group-data-[rail-mode=expanded]/navbar:justify-stretch",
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

const NAVBAR_LINK_COARSE_HIT_AREA_CLASS =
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
        NAVBAR_LINK_COARSE_HIT_AREA_CLASS,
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
        "truncate",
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
        "flex shrink-0 items-center gap-(--navbar-gap,calc(var(--spacing)*2)) text-(length:--navbar-text,inherit) [&_button:has(>[data-slot=navbar-badge])]:relative group-data-[orientation=vertical]/navbar:mt-auto group-data-[orientation=vertical]/navbar:flex-col group-data-[density]/navbar:[&_svg:not([class*='size-'])]:size-(--navbar-icon-size) group-data-[density]/navbar:**:data-[slot=button]:h-(--navbar-control-h) group-data-[density]/navbar:**:data-[slot=button]:px-(--navbar-control-px) group-data-[density]/navbar:**:data-[slot=button]:text-(length:--navbar-text)",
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

type AccessoryTokenStyle = CSSProperties & {
  [key: `--navbar-${string}`]: string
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
export function NavbarAccessory({
  placement = "trailing",
  minimizeBehavior = "auto",
  className,
  style,
  render,
  ref,
  children,
  ...props
}: NavbarAccessoryProps) {
  const inContent = use(NavbarContentScopeContext)
  const layout = useNavbarLayout()
  const scroll = useNavbarScroll()
  const runtime = useNavbarRuntime()
  const { registerAccessoryElement } = runtime

  const accessoryRef = useRef<HTMLDivElement | null>(null)
  const setAccessoryElement = useCallback(
    (el: HTMLDivElement | null) => {
      accessoryRef.current = el
      if (el === null || inContent) {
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
    [inContent, registerAccessoryElement],
  )

  const siblingHidden = !inContent && scroll.hidden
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
      inContent,
      railMode: layout.railMode,
      minimized: scroll.minimized,
      hidden: siblingHidden,
    }),
    [
      inContent,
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

  const mergedStyle = useMemo<AccessoryTokenStyle>(
    () =>
      inContent
        ? ({ ...style } as AccessoryTokenStyle)
        : {
            "--navbar-edge-offset": getBarEdgeOffsetValue(scroll.edgeOffset),
            ...style,
          },
    [inContent, scroll.edgeOffset, style],
  )

  let accessoryClassName: string
  let renderedChildren: ReactNode = children

  if (inContent) {
    accessoryClassName = cn(
      "flex shrink-0 items-center justify-center gap-(--navbar-gap,calc(var(--spacing)*2)) [&_input]:text-base [&_select]:text-base [&_textarea]:text-base",
      "data-[rail-mode=expanded]:w-full data-[rail-mode=expanded]:justify-stretch",
      minimizeBehavior === "hide" && MINIMIZED_SLOT_HIDE_CLASSES,
      className,
    )
  } else {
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
        ? "transition-[max-width,border-radius,height,transform] duration-300 ease-in-out motion-reduce:transition-none group-data-[keyboard-open]/navbar:transition-none"
        : "transition-[width,max-height,border-radius,transform] duration-300 ease-in-out motion-reduce:transition-none"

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
        ? "w-full min-h-11 px-(--navbar-px,calc(var(--spacing)*4))"
        : placement === "above" && layout.edge === "bottom" && !scroll.minimized
          ? `w-full min-h-12 px-3 ${horizontalPillBandMaxWidth}`.trim()
          : `${horizontalPillBandMaxWidth} min-h-(--navbar-bar-height) min-w-(--navbar-bar-height) px-2.5`.trim()

    const backdrop = getBarBackdropClasses({
      edge: layout.edge,
      chrome: effectiveChrome,
      fill: scroll.fill,
      border: scroll.border,
      shadow: scroll.shadow,
      tierUsesGlass: runtime.tierUsesGlass,
      radiusClass,
    })

    accessoryClassName = cn(
      "relative isolate flex shrink-0 items-center justify-center gap-(--navbar-gap,calc(var(--spacing)*2)) [&_input]:text-base [&_select]:text-base [&_textarea]:text-base",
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

    renderedChildren = (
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
    )
  }

  return useRender<NavbarAccessoryState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_ACCESSORY_STATE_MAPPING,
    props: {
      "data-slot": "navbar-accessory",
      ...(!inContent
        ? {
            inert: siblingHidden ? true : undefined,
            hidden: hiding.domHidden || undefined,
            ...(hiding.startingStyle ? { "data-starting-style": "" } : {}),
            ...(hiding.endingStyle ? { "data-ending-style": "" } : {}),
          }
        : {}),
      className: accessoryClassName,
      style: mergedStyle,
      ...props,
      children: renderedChildren,
    },
  })
}

export type NavbarTriggerState = {
  readonly open: boolean
  readonly toggleable: boolean
}

export type NavbarCloseState = {
  readonly open: boolean
  readonly toggleable: boolean
}

const NAVBAR_DISCLOSURE_CONTROL_STATE_MAPPING = {
  open: (value: boolean): Record<string, string> =>
    value ? { "data-open": "" } : { "data-closed": "" },
  toggleable: (value: boolean): Record<string, string> | null =>
    value ? { "data-toggleable": "" } : null,
}

const DEFAULT_NAVBAR_CONTROL_BUTTON_CLASS =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-foreground transition-colors outline-none select-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

function resolveControlButtonType(
  explicitType: "button" | "submit" | "reset" | undefined,
  render: unknown,
): "button" | "submit" | "reset" | undefined {
  if (explicitType !== undefined) {
    return explicitType
  }
  if (
    render === undefined ||
    (isValidElement(render) && render.type === "button")
  ) {
    return "button"
  }
  return undefined
}

function isNonNativeButtonRender(render: unknown): boolean {
  if (render === undefined) {
    return false
  }
  if (isValidElement(render)) {
    return render.type !== "button" && render.type !== "a"
  }
  return false
}

function isNativeKeyboardActivableElement(element: Element): boolean {
  if (element instanceof HTMLButtonElement) {
    return true
  }
  if (element instanceof HTMLAnchorElement && element.hasAttribute("href")) {
    return true
  }
  return false
}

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
}

interface NavbarTriggerViewProps extends Omit<NavbarTriggerProps, "handle"> {
  readonly isDetached: boolean
  readonly isOpen: boolean
  readonly isToggleable: boolean
  readonly resolvedBarId: string | null
  readonly onActivate: (
    triggerEl: HTMLElement | null,
    nativeEvent: Event,
    modality: BarOpenInteractionModality,
  ) => void
}

function NavbarTriggerView({
  isDetached,
  isOpen,
  isToggleable,
  resolvedBarId,
  onActivate,
  type,
  disabled,
  "aria-expanded": ariaExpandedProp,
  "aria-controls": ariaControlsProp,
  className,
  render,
  ref,
  onPointerDown,
  onKeyDown,
  onKeyUp,
  onClick,
  ...props
}: NavbarTriggerViewProps) {
  const lastPointerTypeRef = useRef<"mouse" | "touch" | null>(null)
  const lastKeyboardTriggerRef = useRef(false)
  const spaceKeyDownRef = useRef(false)

  const state = useMemo<NavbarTriggerState>(
    () => ({ open: isOpen, toggleable: isToggleable }),
    [isOpen, isToggleable],
  )

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      lastKeyboardTriggerRef.current = false
      lastPointerTypeRef.current =
        event.pointerType === "touch" ? "touch" : "mouse"
      onPointerDown?.(event)
    },
    [onPointerDown],
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      onKeyDown?.(event)
      if (event.defaultPrevented || disabled) {
        return
      }
      if (event.key === "Enter" || event.key === " ") {
        lastKeyboardTriggerRef.current = true
        lastPointerTypeRef.current = null
        if (!isNativeKeyboardActivableElement(event.currentTarget)) {
          event.preventDefault()
          if (event.key === " ") {
            spaceKeyDownRef.current = true
            return
          }
          lastKeyboardTriggerRef.current = false
          onActivate(event.currentTarget, event.nativeEvent, "keyboard")
        }
      }
    },
    [disabled, onActivate, onKeyDown],
  )

  const handleKeyUp = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      onKeyUp?.(event)
      if (event.key !== " " || !spaceKeyDownRef.current) {
        return
      }
      spaceKeyDownRef.current = false
      lastKeyboardTriggerRef.current = false
      if (event.defaultPrevented || disabled) {
        return
      }
      if (!isNativeKeyboardActivableElement(event.currentTarget)) {
        event.preventDefault()
        onActivate(event.currentTarget, event.nativeEvent, "keyboard")
      }
    },
    [disabled, onActivate, onKeyUp],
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
        wasKeyboard ||
        (pointerType === null &&
          event.nativeEvent.isTrusted &&
          event.detail === 0)
          ? "keyboard"
          : pointerType === "touch"
            ? "touch"
            : "mouse"
      onActivate(event.currentTarget, event.nativeEvent, modality)
    },
    [disabled, onActivate, onClick],
  )

  const resolvedType = resolveControlButtonType(type, render)
  const nonNativeButton = isNonNativeButtonRender(render)

  return useRender<NavbarTriggerState, HTMLButtonElement, boolean>({
    defaultTagName: "button",
    render,
    ref,
    enabled: isDetached || isToggleable,
    state,
    stateAttributesMapping: NAVBAR_DISCLOSURE_CONTROL_STATE_MAPPING,
    props: {
      "data-slot": "navbar-trigger",
      ...(resolvedType !== undefined ? { type: resolvedType } : {}),
      ...(nonNativeButton
        ? { role: "button", tabIndex: disabled ? undefined : 0 }
        : {}),
      disabled,
      "aria-expanded": ariaExpandedProp ?? isOpen,
      ...(ariaControlsProp !== undefined
        ? { "aria-controls": ariaControlsProp }
        : resolvedBarId !== null
          ? { "aria-controls": resolvedBarId }
          : {}),
      className: cn(
        render === undefined && DEFAULT_NAVBAR_CONTROL_BUTTON_CLASS,
        className,
      ),
      ...props,
      onPointerDown: handlePointerDown,
      onKeyDown: handleKeyDown,
      onKeyUp: handleKeyUp,
      onClick: handleClick,
    },
  })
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
      handle.dispatchTriggerPress(triggerEl, nativeEvent, modality)
    },
    [handle],
  )
  return (
    <NavbarTriggerView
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

  const { dispatchTriggerPress } = ambientRuntime

  return (
    <NavbarTriggerView
      isDetached={false}
      isOpen={ambientDisclosure.open}
      isToggleable={ambientDisclosure.toggleable}
      resolvedBarId={ambientLayout.barId}
      onActivate={dispatchTriggerPress}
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

export interface NavbarCloseProps extends useRender.ComponentProps<
  "button",
  NavbarCloseState
> {
  /** Optional detached `NavbarHandle` overriding any ambient `<NavbarProvider>`. */
  readonly handle?: NavbarHandle | undefined
}

interface NavbarCloseViewProps extends Omit<NavbarCloseProps, "handle"> {
  readonly isDetached: boolean
  readonly isOpen: boolean
  readonly isToggleable: boolean
  readonly resolvedBarId: string | null
  readonly onActivateClose: (nativeEvent: Event) => void
}

function NavbarCloseView({
  isDetached,
  isOpen,
  isToggleable,
  resolvedBarId,
  onActivateClose,
  type,
  disabled,
  "aria-expanded": ariaExpandedProp,
  "aria-controls": ariaControlsProp,
  className,
  render,
  ref,
  onKeyDown,
  onKeyUp,
  onClick,
  ...props
}: NavbarCloseViewProps) {
  const spaceKeyDownRef = useRef(false)
  const state = useMemo<NavbarCloseState>(
    () => ({ open: isOpen, toggleable: isToggleable }),
    [isOpen, isToggleable],
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      onKeyDown?.(event)
      if (event.defaultPrevented || disabled) {
        return
      }
      if (
        (event.key === "Enter" || event.key === " ") &&
        !isNativeKeyboardActivableElement(event.currentTarget)
      ) {
        event.preventDefault()
        if (event.key === " ") {
          spaceKeyDownRef.current = true
          return
        }
        onActivateClose(event.nativeEvent)
      }
    },
    [disabled, onActivateClose, onKeyDown],
  )

  const handleKeyUp = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      onKeyUp?.(event)
      if (event.key !== " " || !spaceKeyDownRef.current) {
        return
      }
      spaceKeyDownRef.current = false
      if (event.defaultPrevented || disabled) {
        return
      }
      if (!isNativeKeyboardActivableElement(event.currentTarget)) {
        event.preventDefault()
        onActivateClose(event.nativeEvent)
      }
    },
    [disabled, onActivateClose, onKeyUp],
  )

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      onClick?.(event)
      if (event.defaultPrevented || disabled) {
        return
      }
      onActivateClose(event.nativeEvent)
    },
    [disabled, onActivateClose, onClick],
  )

  const resolvedType = resolveControlButtonType(type, render)
  const nonNativeButton = isNonNativeButtonRender(render)

  return useRender<NavbarCloseState, HTMLButtonElement, boolean>({
    defaultTagName: "button",
    render,
    ref,
    enabled: isDetached || isToggleable,
    state,
    stateAttributesMapping: NAVBAR_DISCLOSURE_CONTROL_STATE_MAPPING,
    props: {
      "data-slot": "navbar-close",
      ...(resolvedType !== undefined ? { type: resolvedType } : {}),
      ...(nonNativeButton
        ? { role: "button", tabIndex: disabled ? undefined : 0 }
        : {}),
      disabled,
      ...(ariaExpandedProp !== undefined
        ? { "aria-expanded": ariaExpandedProp }
        : {}),
      ...(ariaControlsProp !== undefined
        ? { "aria-controls": ariaControlsProp }
        : resolvedBarId !== null
          ? { "aria-controls": resolvedBarId }
          : {}),
      className: cn(
        render === undefined && DEFAULT_NAVBAR_CONTROL_BUTTON_CLASS,
        className,
      ),
      ...props,
      onKeyDown: handleKeyDown,
      onKeyUp: handleKeyUp,
      onClick: handleClick,
    },
  })
}

function NavbarDetachedClose({
  handle,
  ...props
}: Omit<NavbarCloseProps, "handle"> & { readonly handle: NavbarHandle }) {
  const handleSnapshot = useNavbarHandleSnapshot(handle)
  const activate = useCallback(
    (nativeEvent: Event) => {
      handle.dispatchClosePress(nativeEvent)
    },
    [handle],
  )
  return (
    <NavbarCloseView
      isDetached
      isOpen={handleSnapshot.open}
      isToggleable={handleSnapshot.toggleable}
      resolvedBarId={handleSnapshot.barId}
      onActivateClose={activate}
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

  return (
    <NavbarCloseView
      isDetached={false}
      isOpen={ambientDisclosure.open}
      isToggleable={ambientDisclosure.toggleable}
      resolvedBarId={ambientLayout.barId}
      onActivateClose={dispatchClosePress}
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
