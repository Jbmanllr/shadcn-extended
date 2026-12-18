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
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { Separator as SeparatorPrimitive } from "@base-ui/react/separator"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  getNavbarOffsetTokenStyle,
  MINIMIZED_SLOT_HIDE_CLASSES,
  NavbarHideLabelInCollapsedRailContext,
  NavbarInsetScopeContext,
  NavbarLayoutScopeContext,
  NavbarMinimizedContext,
  useNavbarLayout,
  useNavbarNavState,
  useOptionalNavbarDisclosure,
  useOptionalNavbarDisclosureRuntime,
  warnRedundantNavigationLabel,
  type NavbarMinimizeBehavior,
} from "@/components/ui/shadcn-extended/navbar-core"
import { Separator } from "@/components/ui/separator"
import type {
  BarBehavior,
  BarFlow,
  BarItemDisplay,
  BarOrientation,
  BarRailMode,
} from "@/lib/bar-axis-engine"
import {
  dispatchNavbarHandleClosePress,
  dispatchNavbarHandleTriggerPress,
  useNavbarHandleSnapshot,
  type BarOpenInteractionModality,
  type NavbarHandle,
} from "@/lib/navbar-handle"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/responsive-config"
import { isDevEnvironment, warnDevOnce } from "@/lib/runtime-primitives"
import {
  useNavIndicator,
  type NavIndicatorActivePolicy,
  type NavIndicatorReason,
  type NavIndicatorState,
  type NavIndicatorStore,
} from "@/hooks/use-nav-indicator"

const EMPTY_STATE: Readonly<Record<string, never>> = Object.freeze({})

/**
 * Shared Tailwind v4 `::before` pseudo-element classes for native CSS/DOM
 * Nav Indicator rendering on `NavbarList`.
 *
 * Uses physical `left-0 top-0`, `translate3d`, and explicit `width`/`height`
 * (never `scaleX`/`scaleY`) for uniform LTR/RTL geometry and crisp border radius.
 */
export const NAV_INDICATOR_PSEUDO_CLASS =
  "relative isolate before:pointer-events-none before:absolute before:top-0 before:left-0 before:-z-1 before:h-(--nav-indicator-h,0px) before:w-(--nav-indicator-w,0px) before:rounded-lg before:bg-muted before:opacity-0 before:content-[''] before:[transform:translate3d(var(--nav-indicator-x,0px),var(--nav-indicator-y,0px),0)] motion-safe:before:transition-[transform,width,height,opacity] motion-safe:before:duration-200 motion-safe:before:ease-out data-[indicator-visible]:before:opacity-100 motion-safe:data-[indicator-instant]:before:transition-opacity motion-reduce:before:transition-none forced-colors:before:border forced-colors:before:border-[Highlight]"

/**
 * Shared Tailwind v4 element classes for custom Nav Indicator elements
 * (such as `<NavbarIndicator>`), mirroring `NAV_INDICATOR_PSEUDO_CLASS`
 * geometry, transform, and scoped transitions.
 */
export const NAV_INDICATOR_ELEMENT_CLASS =
  "pointer-events-none absolute top-0 left-0 -z-1 h-(--nav-indicator-h,0px) w-(--nav-indicator-w,0px) rounded-lg bg-muted opacity-0 [transform:translate3d(var(--nav-indicator-x,0px),var(--nav-indicator-y,0px),0)] motion-safe:transition-[transform,width,height,opacity] motion-safe:duration-200 motion-safe:ease-out data-[visible]:opacity-100 motion-safe:data-[instant]:transition-opacity motion-reduce:transition-none forced-colors:border forced-colors:border-[Highlight]"

/**
 * Scoped hover/focus/popup-open background reset for top-level navigation
 * triggers and links when a Nav Indicator is active on the list container.
 * Portaled `NavigationMenuContent` links sit outside the `<ul>` and remain
 * unaffected.
 */
export const NAV_INDICATOR_TRIGGER_RESET_CLASS =
  "**:data-[slot=navigation-menu-trigger]:hover:bg-transparent **:data-[slot=navigation-menu-trigger]:focus:bg-transparent **:data-[slot=navigation-menu-trigger]:data-popup-open:bg-transparent **:data-[slot=navigation-menu-trigger]:data-popup-open:hover:bg-transparent **:data-[slot=navigation-menu-trigger]:data-open:bg-transparent **:data-[slot=navigation-menu-trigger]:data-open:hover:bg-transparent **:data-[slot=navigation-menu-trigger]:data-open:focus:bg-transparent **:data-[slot=navigation-menu-link]:hover:bg-transparent **:data-[slot=navigation-menu-link]:focus:bg-transparent **:data-[slot=navigation-menu-link]:data-active:hover:bg-transparent **:data-[slot=navigation-menu-link]:data-active:focus:bg-transparent **:data-[slot=navbar-link]:hover:bg-transparent **:data-[slot=navbar-link]:focus:bg-transparent **:data-[slot=navbar-link]:data-active:hover:bg-transparent **:data-[slot=navbar-link]:data-active:focus:bg-transparent"

/**
 * Scoped resting active-link background reset applied when `activePolicy="rest"`
 * so the sliding Nav Indicator provides the sole active highlight without
 * stacking a second translucent background fill on top-level links.
 */
export const NAV_INDICATOR_REST_ACTIVE_RESET_CLASS =
  "**:data-[slot=navbar-link]:data-active:bg-transparent **:data-[slot=navbar-link]:aria-[current]:bg-transparent **:data-[slot=navigation-menu-link]:data-active:bg-transparent **:data-[slot=navigation-menu-link]:aria-[current]:bg-transparent"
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
    return "relative grid grid-cols-[auto_minmax(0,1fr)] rtl:grid-cols-[minmax(0,1fr)_auto]"
  }
  if (edge === "right") {
    return "relative grid grid-cols-[minmax(0,1fr)_auto] rtl:grid-cols-[auto_minmax(0,1fr)]"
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

  const state: NavbarLayoutState = {
    edge: layout.edge,
    orientation: layout.orientation,
    behavior: layout.behavior,
    flow: layout.flow,
    railMode: layout.railMode,
  }

  const mergedStyle: CSSProperties = {
    ...getNavbarOffsetTokenStyle(layout),
    ...style,
  }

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

  const state: NavbarInsetState = {
    edge: layout.edge,
    orientation: layout.orientation,
    behavior: layout.behavior,
    flow: layout.flow,
  }

  const mergedStyle: CSSProperties = {
    ...getNavbarOffsetTokenStyle(layout),
    ...style,
  }

  const insetPlacementClass =
    layout.flow === "overlay"
      ? "col-start-1 row-start-1"
      : layout.flow === "inline" && layout.edge === "right"
        ? "col-start-1 row-start-1 rtl:col-start-2"
        : layout.flow === "inline" && layout.edge === "left"
          ? "col-start-2 row-start-1 rtl:col-start-1"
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
  const state: NavbarBrandState = { minimized }

  const element = useRender<NavbarBrandState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_MINIMIZABLE_PART_STATE_MAPPING,
    props: {
      "data-slot": "navbar-brand",
      "data-minimize-behavior": minimizeBehavior,
      className: cn(
        "flex shrink-0 items-center gap-(--navbar-gap,calc(var(--spacing)*2)) text-(length:--navbar-text,inherit) font-semibold group-data-[density]/navbar:[&>svg:not([class*='size-'])]:size-(--navbar-brand-height) group-data-[orientation=vertical]/navbar:min-w-0 group-data-[orientation=vertical]/navbar:max-w-full group-data-[rail-mode=collapsed]/navbar:justify-center",
        minimizeBehavior !== "keep" && MINIMIZED_SLOT_HIDE_CLASSES,
        className,
      ),
      ...props,
    },
  })

  return (
    <NavbarHideLabelInCollapsedRailContext value={true}>
      {element}
    </NavbarHideLabelInCollapsedRailContext>
  )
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

function resolveNavbarNavLandmark(params: {
  readonly landmark: string
  readonly render: NavbarNavProps["render"]
  readonly role: NavbarNavProps["role"]
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
}): {
  readonly defaultTagName: "div" | "nav"
  readonly isNavLandmarkHost: boolean
  readonly landmarkAriaProps: {
    readonly role?: NavbarNavProps["role"]
    readonly "aria-label"?: string
    readonly "aria-labelledby"?: string
  }
} {
  const { landmark, render, role, ariaLabel, ariaLabelledBy } = params
  const isExplicitGenericDivRender =
    isValidElement<{ readonly role?: unknown }>(render) &&
    render.type === "div" &&
    render.props.role === undefined
  const deduplicateLandmark = landmark === "navigation" && render === undefined
  const isNavLandmarkHost =
    !deduplicateLandmark &&
    (render === undefined || (isValidElement(render) && render.type === "nav"))
  const hasExplicitLabel =
    (ariaLabel !== undefined && ariaLabel.trim().length > 0) ||
    (ariaLabelledBy !== undefined && ariaLabelledBy.trim().length > 0)
  const applyImplicitGroupRole =
    landmark === "navigation" &&
    hasExplicitLabel &&
    (render === undefined || isExplicitGenericDivRender)
  const resolvedRole = role ?? (applyImplicitGroupRole ? "group" : undefined)

  return {
    defaultTagName: deduplicateLandmark ? "div" : "nav",
    isNavLandmarkHost,
    landmarkAriaProps: {
      ...(resolvedRole !== undefined ? { role: resolvedRole } : {}),
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    },
  }
}

function getNavbarNavClassName(
  orientation: BarOrientation,
  edge: EdgeDirection,
  hasCustomIndicator: boolean,
  className: NavbarNavProps["className"],
): string {
  return cn(
    "relative isolate flex",
    orientation === "vertical"
      ? "min-h-0 w-full flex-1 flex-col items-stretch"
      : "min-w-0 items-center overflow-hidden",
    orientation === "vertical" && hasCustomIndicator && "overflow-hidden",
    edge === "bottom" &&
      "flex-1 justify-center group-data-[minimized]/navbar:flex-none group-data-[minimized]/navbar:w-auto",
    className,
  )
}

function useNavbarNavStructuralSync(params: {
  readonly indicator: boolean
  readonly syncIndicator: (options?: { readonly instant?: boolean }) => void
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly railMode: BarRailMode | undefined
  readonly itemDisplay: BarItemDisplay
  readonly minimized: boolean
}): void {
  const {
    indicator,
    syncIndicator,
    edge,
    orientation,
    railMode,
    itemDisplay,
    minimized,
  } = params
  const hasMountedStructuralRef = useRef(false)
  const prevStructuralRef = useRef({
    edge,
    orientation,
    railMode,
    itemDisplay,
    minimized,
  })

  useIsomorphicLayoutEffect(() => {
    const prev = prevStructuralRef.current
    if (!hasMountedStructuralRef.current) {
      hasMountedStructuralRef.current = true
      prevStructuralRef.current = {
        edge,
        orientation,
        railMode,
        itemDisplay,
        minimized,
      }
      return
    }
    const changed =
      prev.edge !== edge ||
      prev.orientation !== orientation ||
      prev.railMode !== railMode ||
      prev.itemDisplay !== itemDisplay ||
      prev.minimized !== minimized
    if (!changed) {
      return
    }
    prevStructuralRef.current = {
      edge,
      orientation,
      railMode,
      itemDisplay,
      minimized,
    }
    if (indicator) {
      syncIndicator({ instant: true })
    }
  }, [
    edge,
    indicator,
    itemDisplay,
    minimized,
    orientation,
    railMode,
    syncIndicator,
  ])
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

  const { defaultTagName, isNavLandmarkHost, landmarkAriaProps } =
    resolveNavbarNavLandmark({
      landmark: layout.landmark,
      render,
      role,
      ariaLabel,
      ariaLabelledBy,
    })

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !isNavLandmarkHost ||
      ariaLabel === undefined ||
      ariaLabel.trim().length === 0
    ) {
      return
    }
    warnRedundantNavigationLabel("NavbarNav", ariaLabel)
  }, [ariaLabel, isNavLandmarkHost])

  const navRef = useRef<HTMLElement | null>(null)
  const listRef = useRef<HTMLUListElement | null>(null)
  const measureContainerRef = useRef<HTMLElement | null>(null)
  const customIndicatorCountRef = useRef(0)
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
    measureContainerRef.current =
      customIndicatorCountRef.current > 0 ? element : null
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
    customIndicatorCountRef.current += 1
    measureContainerRef.current = navRef.current
    setCustomIndicatorCount(customIndicatorCountRef.current)
    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      customIndicatorCountRef.current = Math.max(
        0,
        customIndicatorCountRef.current - 1,
      )
      measureContainerRef.current =
        customIndicatorCountRef.current > 0 ? navRef.current : null
      setCustomIndicatorCount(customIndicatorCountRef.current)
    }
  }, [])

  const hasCustomIndicator = customIndicatorCount > 0

  const indicatorHandle = useNavIndicator({
    listRef,
    measureContainerRef,
    enabled: indicator && !navState.minimized,
    activePolicy: resolvedActivePolicy,
    syncKey: indicatorSyncKey,
    onIndicatorChange,
    writeCssVars: true,
  })

  // Structural layout transitions snap instantaneously without diagonal sliding.
  useNavbarNavStructuralSync({
    indicator,
    syncIndicator: indicatorHandle.sync,
    edge: layout.edge,
    orientation: layout.orientation,
    railMode: layout.railMode,
    itemDisplay: navState.itemDisplay,
    minimized: navState.minimized,
  })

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

  const state: NavbarNavState = {
    indicator,
    orientation: layout.orientation,
  }

  const refs = ref !== undefined ? [setNavElement, ref] : setNavElement

  const element = useRender<NavbarNavState, HTMLElement>({
    defaultTagName,
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_NAV_STATE_MAPPING,
    props: {
      "data-slot": "navbar-nav",
      ...landmarkAriaProps,
      className: getNavbarNavClassName(
        layout.orientation,
        layout.edge,
        hasCustomIndicator,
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

/**
 * Navigation `<ul>` container. Renders the 2D `::before` **Nav Indicator** by
 * default, disables `::before` when a custom `<NavbarIndicator>` registers or
 * while minimized, selects visible items in `data-minimized` strictly via
 * low-specificity `:where()` `:has()` CSS rules shipped in `navbar` manifest
 * `"css"` (with a `:nth-child(1 of ...)` first-auto-item fallback and a
 * `@supports not (interpolate-size: allow-keywords)` transition fallback),
 * resets active link backgrounds under `"rest"` policy, serves as the sole
 * vertical scroll container (`overflow-y-auto px-1.5`) on vertical rails, and
 * defensively contains horizontal overflow (`overflow-x-auto`) with focus-ring
 * clearance strictly on `edge="top"` (never `edge="bottom"`).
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

  const state: NavbarListState = {
    orientation: layout.orientation,
    minimized,
  }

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
            ? "min-w-0 max-w-full items-center overflow-x-auto scroll-px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-1 py-1 group-data-[density=sm]/navbar:py-1.5 group-data-[density=xs]/navbar:py-2"
            : "min-w-0 items-center p-1",
        layout.edge === "bottom" &&
          "w-full justify-around group-data-[minimized]/navbar:w-auto group-data-[minimized]/navbar:justify-center",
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
  const state: NavbarItemState = { minimized }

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
        "relative flex min-w-0 items-center group-data-[edge=top]/navbar:shrink-0 group-data-[orientation=vertical]/navbar:w-full group-data-[orientation=vertical]/navbar:flex-col group-data-[rail-mode=expanded]/navbar:items-stretch",
        minimizeBehavior === "auto" &&
          "group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:max-w-(--navbar-slot-max-width,24rem) group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:transition-[max-width,opacity,visibility] group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:duration-300 group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:ease-out group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:motion-reduce:transition-none",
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

  const state: NavbarLinkState = { active: isActive }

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
        "group/nav-link relative inline-flex h-(--navbar-control-h,calc(var(--spacing)*9)) items-center justify-center gap-(--navbar-gap,calc(var(--spacing)*1.5)) rounded-lg px-(--navbar-control-px,calc(var(--spacing)*3)) text-(length:--navbar-text,var(--text-sm)) font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-[active]:bg-muted/50 data-[active]:text-foreground data-[active]:forced-colors:bg-[Highlight] data-[active]:forced-colors:text-[HighlightText] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&>svg:not([class*='size-'])]:size-(--navbar-icon-size,calc(var(--spacing)*4))",
        "group-data-[item-display=stacked]/navbar:h-auto group-data-[item-display=stacked]/navbar:flex-col group-data-[item-display=stacked]/navbar:gap-0.5 group-data-[item-display=stacked]/navbar:px-2 group-data-[item-display=stacked]/navbar:py-1.5",
        "group-data-[item-display=icon]/navbar:px-2.5",
        "group-[[data-minimized][data-item-display=stacked]]/navbar:h-(--navbar-control-h,calc(var(--spacing)*9)) group-[[data-minimized][data-item-display=stacked]]/navbar:flex-row group-[[data-minimized][data-item-display=stacked]]/navbar:px-2.5 group-[[data-minimized][data-item-display=stacked]]/navbar:py-0",
        "group-[[data-minimized][data-item-display=icon-label]]/navbar:px-2.5",
        "group-data-[orientation=vertical]/navbar:min-w-0 group-data-[orientation=vertical]/navbar:max-w-full group-data-[edge=bottom]/navbar:min-w-0 group-data-[edge=bottom]/navbar:max-w-full",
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
 * `NavigationMenu`, and `NavList` without JSX inspection.
 */
export function NavbarLabel({
  className,
  render,
  ref,
  ...props
}: NavbarLabelProps) {
  const hideInCollapsedRail = use(NavbarHideLabelInCollapsedRailContext)

  return useRender<NavbarLabelState, HTMLSpanElement>({
    defaultTagName: "span",
    render,
    ref,
    state: EMPTY_STATE,
    props: {
      "data-slot": "navbar-label",
      className: cn(
        "max-w-full truncate",
        hideInCollapsedRail &&
          "group-data-[rail-mode=collapsed]/navbar:sr-only",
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
  const state: NavbarActionsState = { minimized }

  const element = useRender<NavbarActionsState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_MINIMIZABLE_PART_STATE_MAPPING,
    props: {
      "data-slot": "navbar-actions",
      "data-minimize-behavior": minimizeBehavior,
      className: cn(
        "flex shrink-0 items-center gap-(--navbar-gap,calc(var(--spacing)*2)) text-(length:--navbar-text,inherit) [&_button:has(>[data-slot=navbar-badge])]:relative group-data-[orientation=vertical]/navbar:mt-auto group-data-[orientation=vertical]/navbar:min-w-0 group-data-[orientation=vertical]/navbar:max-w-full group-data-[orientation=vertical]/navbar:flex-col",
        minimizeBehavior !== "keep" && MINIMIZED_SLOT_HIDE_CLASSES,
        className,
      ),
      ...props,
    },
  })

  return (
    <NavbarHideLabelInCollapsedRailContext value={true}>
      {element}
    </NavbarHideLabelInCollapsedRailContext>
  )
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
  /** Stock `Badge` visual variant (`"default" | "secondary" | "destructive" | "outline" | "ghost" | "link"`). Defaults to `"default"`. */
  readonly variant?: ComponentProps<typeof Badge>["variant"] | undefined
  /** Renders a compact indicator dot without visible text content. Defaults to `false`. */
  readonly dot?: boolean | undefined
  /** Optional numeric badge count formatted against `max` (e.g. `120` -> `"99+"`). */
  readonly count?: number | undefined
  /** Maximum numeric count before displaying `"{max}+"`. Defaults to `99`. */
  readonly max?: number | undefined
  /** Optional screen-reader-only announcement text (e.g. `"3 unread messages"`). */
  readonly srLabel?: string | undefined
}

const NAVBAR_BADGE_COMPACT_POSITION_CLASSES =
  "group-data-[minimized]/navbar:absolute group-data-[minimized]/navbar:top-0.5 group-data-[minimized]/navbar:end-0.5 group-data-[minimized]/navbar:z-10 group-data-[minimized]/navbar:ms-0 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:absolute group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:top-0.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:end-0.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:z-10 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:ms-0 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:absolute group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:top-0.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:end-0.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:z-10 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:ms-0"

const NAVBAR_BADGE_COUNTER_SIZE_CLASSES =
  "min-w-5 group-data-[minimized]/navbar:h-4.5 group-data-[minimized]/navbar:min-w-4.5 group-data-[minimized]/navbar:px-1 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:h-4.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:min-w-4.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:px-1 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:h-4.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:min-w-4.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:px-1"

const NAVBAR_BADGE_DOT_VARIANT_CLASSES: Readonly<
  Record<NonNullable<ComponentProps<typeof Badge>["variant"]>, string>
> = Object.freeze({
  default: "bg-primary",
  secondary: "bg-secondary",
  destructive: "bg-destructive",
  outline: "border border-border bg-background",
  ghost: "bg-muted-foreground",
  link: "bg-primary",
})

interface NavbarDotBadgeProps extends Omit<
  NavbarBadgeProps,
  "dot" | "count" | "max" | "srLabel" | "children"
> {
  readonly state: NavbarBadgeState
  readonly resolvedAriaHidden: NavbarBadgeProps["aria-hidden"]
  readonly renderedChildren: ReactNode
}

function NavbarDotBadge({
  variant = "default",
  state,
  resolvedAriaHidden,
  renderedChildren,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  render,
  ref,
  ...props
}: NavbarDotBadgeProps) {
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
        "pointer-events-none ms-auto inline-flex size-2 min-w-0 shrink-0 items-center justify-center rounded-full p-0 select-none forced-colors:border forced-colors:border-current",
        NAVBAR_BADGE_DOT_VARIANT_CLASSES[variant ?? "default"],
        NAVBAR_BADGE_COMPACT_POSITION_CLASSES,
        className,
      ),
      ...props,
      children: renderedChildren,
    },
  })
}

function resolveNavbarBadgePresentation(params: {
  readonly dot: boolean
  readonly count: number | undefined
  readonly max: number
  readonly srLabel: string | undefined
  readonly ariaHidden: NavbarBadgeProps["aria-hidden"]
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly children: ReactNode
}): {
  readonly visualContent: ReactNode
  readonly hasSrLabel: boolean
  readonly resolvedAriaHidden: NavbarBadgeProps["aria-hidden"]
  readonly ariaProps: {
    readonly "aria-hidden"?: NavbarBadgeProps["aria-hidden"]
    readonly "aria-label"?: string
    readonly "aria-labelledby"?: string
  }
} {
  const {
    dot,
    count,
    max,
    srLabel,
    ariaHidden,
    ariaLabel,
    ariaLabelledBy,
    children,
  } = params
  const formattedCount =
    count !== undefined ? (count > max ? `${max}+` : String(count)) : null
  const visualContent = dot ? null : (children ?? formattedCount)
  const hasSrLabel = srLabel !== undefined && srLabel.trim().length > 0
  const hasExplicitAriaName =
    (ariaLabel !== undefined && ariaLabel.trim().length > 0) ||
    (ariaLabelledBy !== undefined && ariaLabelledBy.trim().length > 0)
  const resolvedAriaHidden =
    ariaHidden ??
    (dot && !hasSrLabel && children === undefined && !hasExplicitAriaName
      ? true
      : undefined)

  return {
    visualContent,
    hasSrLabel,
    resolvedAriaHidden,
    ariaProps: {
      ...(resolvedAriaHidden !== undefined
        ? { "aria-hidden": resolvedAriaHidden }
        : {}),
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    },
  }
}

/**
 * Status counter or indicator dot (`<span>`, `data-slot="navbar-badge"`)
 * wrapping unmodified stock `<Badge>` for counter/text badges (inheriting host
 * preset radii and variants) while keeping compact `dot` indicators as a minimal
 * semantic `<span>`. Switches via `group/navbar` CSS between an inline trailing
 * pill (`icon-label` / `label` and `railMode="expanded"`) and a corner-anchored
 * dot/counter (`icon` / `stacked` and `data-minimized`).
 */
export function NavbarBadge({
  variant = "default",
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
  const { visualContent, hasSrLabel, resolvedAriaHidden, ariaProps } =
    resolveNavbarBadgePresentation({
      dot,
      count,
      max,
      srLabel,
      ariaHidden: ariaHiddenProp,
      ariaLabel,
      ariaLabelledBy,
      children,
    })

  const renderedChildren = hasSrLabel ? (
    <>
      {visualContent != null ? (
        <span aria-hidden="true">{visualContent}</span>
      ) : null}
      <span className="sr-only">{srLabel}</span>
    </>
  ) : (
    visualContent
  )

  const state: NavbarBadgeState = { dot }

  if (dot) {
    return (
      <NavbarDotBadge
        variant={variant}
        state={state}
        resolvedAriaHidden={resolvedAriaHidden}
        renderedChildren={renderedChildren}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={className}
        render={render}
        ref={ref}
        {...props}
      />
    )
  }

  const resolvedRender: ComponentProps<typeof Badge>["render"] =
    typeof render === "function"
      ? (renderProps) => render(renderProps, state)
      : render

  return (
    <Badge
      variant={variant}
      ref={ref}
      render={resolvedRender}
      data-slot="navbar-badge"
      {...ariaProps}
      className={cn(
        "pointer-events-none ms-auto leading-none tabular-nums select-none forced-colors:border forced-colors:border-current",
        NAVBAR_BADGE_COMPACT_POSITION_CLASSES,
        NAVBAR_BADGE_COUNTER_SIZE_CLASSES,
        className,
      )}
      {...props}
    >
      {renderedChildren}
    </Badge>
  )
}

export type NavbarSeparatorState = SeparatorPrimitive.State
export type NavbarSeparatorProps = ComponentProps<typeof Separator>

/**
 * Visual divider wrapping unmodified stock `<Separator>`
 * (`data-slot="navbar-separator"`). Automatically inverts its orientation from
 * `useNavbarLayout().orientation` (`vertical` centered divider in horizontal
 * bars; `horizontal` divider in vertical rails), allows explicit `orientation`
 * overrides, supports `useRender`, and hides in `data-minimized`.
 */
const NAVBAR_SEPARATOR_BASE_CLASS =
  "data-horizontal:my-1 data-vertical:mx-1 data-vertical:h-5 data-vertical:self-center group-data-[minimized]/navbar:hidden group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:transition-[width,opacity,visibility,margin] group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:duration-300 group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:ease-out group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:motion-reduce:transition-none not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:mx-0 not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:block not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:w-0 not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:opacity-0 not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:invisible"

export function NavbarSeparator({
  orientation,
  className,
  ...props
}: NavbarSeparatorProps) {
  const layout = useNavbarLayout()
  const resolvedOrientation: BarOrientation =
    orientation ??
    (layout.orientation === "horizontal" ? "vertical" : "horizontal")

  const resolvedClassName =
    typeof className === "function"
      ? // eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity before stock Separator passes it through cn()
        className({ orientation: resolvedOrientation })
      : className

  return (
    <Separator
      data-slot="navbar-separator"
      orientation={resolvedOrientation}
      className={cn(NAVBAR_SEPARATOR_BASE_CLASS, resolvedClassName)}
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

type NavbarDisclosureButtonStyleProps = Pick<
  ComponentProps<typeof Button>,
  "variant" | "size"
>

type NavbarDisclosureRenderVariantProps<TState> =
  | ({
      readonly render?: undefined
    } & NavbarDisclosureButtonStyleProps)
  | {
      readonly render: NonNullable<
        useRender.ComponentProps<"button", TState>["render"]
      >
      readonly variant?: never
      readonly size?: never
    }

interface NavbarDisclosureCommonProps<TState> extends Omit<
  useRender.ComponentProps<"button", TState>,
  "render" | "style"
> {
  /** Inline style object or state-derived style callback receiving `{ open, toggleable }`. */
  readonly style?:
    CSSProperties | ((state: TState) => CSSProperties | undefined) | undefined
  /**
   * Whether the rendered element is a native `<button>`. Defaults to `true`
   * (automatically inferred as `false` for non-button intrinsic elements such
   * as `render={<div />}`). Pass `false` when rendering a non-`<button>` via a
   * function-form `render` prop or custom wrapper component.
   */
  readonly nativeButton?: boolean | undefined
}

interface NavbarTriggerBaseProps extends NavbarDisclosureCommonProps<NavbarTriggerState> {
  /**
   * Optional detached `NavbarHandle` (`createNavbarHandle()`). Overrides any
   * ambient `<NavbarProvider>` (enabling cross-bar triggers with zero scroll
   * re-renders), stays mounted across SSR and hydration with `data-toggleable`,
   * and executes safe no-op clicks when non-`toggleable` or unattached.
   */
  readonly handle?: NavbarHandle | undefined
}

export type NavbarTriggerProps = NavbarTriggerBaseProps &
  NavbarDisclosureRenderVariantProps<NavbarTriggerState>

interface NavbarCloseBaseProps extends NavbarDisclosureCommonProps<NavbarCloseState> {
  /** Optional detached `NavbarHandle` overriding any ambient `<NavbarProvider>`. */
  readonly handle?: NavbarHandle | undefined
}

export type NavbarCloseProps = NavbarCloseBaseProps &
  NavbarDisclosureRenderVariantProps<NavbarCloseState>

interface NavbarDisclosureInternalProps
  extends
    NavbarDisclosureCommonProps<NavbarTriggerState>,
    NavbarDisclosureButtonStyleProps {
  readonly render?:
    useRender.ComponentProps<"button", NavbarTriggerState>["render"] | undefined
}

function resolveDisclosureStyle(
  style: NavbarTriggerProps["style"],
  state: NavbarTriggerState,
): CSSProperties | undefined {
  return typeof style === "function" ? style(state) : style
}

interface NavbarDisclosureControlProps extends NavbarDisclosureInternalProps {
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

function resolveDisclosureModality(
  kind: "trigger" | "close",
  wasKeyboard: boolean,
  pointerType: "mouse" | "touch" | null,
  event: MouseEvent<HTMLButtonElement>,
): BarOpenInteractionModality {
  if (kind !== "trigger") {
    return "mouse"
  }
  if (
    wasKeyboard ||
    (pointerType === null && event.nativeEvent.isTrusted && event.detail === 0)
  ) {
    return "keyboard"
  }
  return pointerType === "touch" ? "touch" : "mouse"
}

function buildDisclosureControlAttributes(params: {
  readonly kind: "trigger" | "close"
  readonly isOpen: boolean
  readonly isToggleable: boolean
  readonly resolvedBarId: string | null
  readonly nativeButton: boolean | undefined
  readonly render: NavbarTriggerProps["render"]
  readonly type: NavbarTriggerProps["type"]
  readonly ariaExpandedProp: NavbarTriggerProps["aria-expanded"]
  readonly ariaControlsProp: NavbarTriggerProps["aria-controls"]
  readonly style: NavbarTriggerProps["style"]
  readonly state: NavbarTriggerState
}) {
  const {
    kind,
    isOpen,
    isToggleable,
    resolvedBarId,
    nativeButton,
    render,
    type,
    ariaExpandedProp,
    ariaControlsProp,
    style,
    state,
  } = params
  const slotName = kind === "trigger" ? "navbar-trigger" : "navbar-close"
  const resolvedNativeButton =
    nativeButton ??
    !(
      isValidElement(render) &&
      typeof render.type === "string" &&
      render.type !== "button"
    )
  const ariaExpanded =
    kind === "trigger" ? (ariaExpandedProp ?? isOpen) : ariaExpandedProp
  const ariaControls =
    ariaControlsProp !== undefined
      ? ariaControlsProp
      : (resolvedBarId ?? undefined)
  const resolvedStyle = resolveDisclosureStyle(style, state)

  return {
    "data-slot": slotName,
    "data-open": isOpen ? "" : undefined,
    "data-closed": !isOpen ? "" : undefined,
    "data-toggleable": isToggleable ? "" : undefined,
    nativeButton: resolvedNativeButton,
    ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
    ...(type !== undefined ? { type } : {}),
    ...(ariaExpanded !== undefined ? { "aria-expanded": ariaExpanded } : {}),
    ...(ariaControls !== undefined ? { "aria-controls": ariaControls } : {}),
  }
}

function NavbarDisclosureControl({
  kind,
  isDetached,
  isOpen,
  isToggleable,
  resolvedBarId,
  onActivate,
  variant = "ghost",
  size = "default",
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

  const state: NavbarTriggerState = {
    open: isOpen,
    toggleable: isToggleable,
  }

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (kind === "trigger") {
      lastKeyboardTriggerRef.current = false
      lastPointerTypeRef.current =
        event.pointerType === "touch" ? "touch" : "mouse"
    }
    onPointerDown?.(event)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      kind === "trigger" &&
      !disabled &&
      (event.key === "Enter" || event.key === " ")
    ) {
      lastKeyboardTriggerRef.current = true
      lastPointerTypeRef.current = null
    }
    onKeyDown?.(event)
  }

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event)
    const wasKeyboard = lastKeyboardTriggerRef.current
    const pointerType = lastPointerTypeRef.current
    lastKeyboardTriggerRef.current = false
    lastPointerTypeRef.current = null
    if (event.defaultPrevented || disabled) {
      return
    }
    const modality = resolveDisclosureModality(
      kind,
      wasKeyboard,
      pointerType,
      event,
    )
    onActivate(event.currentTarget, event.nativeEvent, modality)
  }

  if (!isDetached && !isToggleable) {
    return null
  }

  const controlProps = {
    ...buildDisclosureControlAttributes({
      kind,
      isOpen,
      isToggleable,
      resolvedBarId,
      nativeButton,
      render,
      type,
      ariaExpandedProp,
      ariaControlsProp,
      style,
      state,
    }),
    ref,
    disabled,
    ...props,
    onPointerDown: handlePointerDown,
    onKeyDown: handleKeyDown,
    onClick: handleClick,
  }
  if (render === undefined) {
    return (
      <Button
        variant={variant}
        size={size}
        className={cn("relative", NAVBAR_COARSE_HIT_AREA_CLASS, className)}
        {...controlProps}
      />
    )
  }

  const resolvedRender: ButtonPrimitive.Props["render"] =
    typeof render === "function"
      ? (renderProps) => render(renderProps, state)
      : render

  return (
    <ButtonPrimitive
      render={resolvedRender}
      className={className}
      {...controlProps}
    />
  )
}

function NavbarDetachedDisclosure({
  kind,
  handle,
  ...props
}: NavbarDisclosureInternalProps & {
  readonly kind: "trigger" | "close"
  readonly handle: NavbarHandle
}) {
  const handleSnapshot = useNavbarHandleSnapshot(handle)
  const activate = (
    controlEl: HTMLElement | null,
    nativeEvent: Event,
    modality: BarOpenInteractionModality,
  ) => {
    if (kind === "trigger") {
      dispatchNavbarHandleTriggerPress(handle, controlEl, nativeEvent, modality)
    } else {
      dispatchNavbarHandleClosePress(handle, nativeEvent)
    }
  }
  return (
    <NavbarDisclosureControl
      kind={kind}
      isDetached
      isOpen={handleSnapshot.open}
      isToggleable={handleSnapshot.toggleable}
      resolvedBarId={handleSnapshot.barId}
      onActivate={activate}
      {...props}
    />
  )
}

function NavbarAmbientDisclosure({
  kind,
  ...props
}: NavbarDisclosureInternalProps & { readonly kind: "trigger" | "close" }) {
  const ambientDisclosure = useOptionalNavbarDisclosure()
  const ambientDisclosureRuntime = useOptionalNavbarDisclosureRuntime()

  if (ambientDisclosure === null || ambientDisclosureRuntime === null) {
    const partName = kind === "trigger" ? "NavbarTrigger" : "NavbarClose"
    throw new Error(
      `<${partName}> must be used within <NavbarProvider> or <Navbar>, or receive an explicit \`handle\` prop.`,
    )
  }

  const { barId, dispatchTriggerPress, dispatchClosePress } =
    ambientDisclosureRuntime
  const activate = (
    controlEl: HTMLElement | null,
    nativeEvent: Event,
    modality: BarOpenInteractionModality,
  ) => {
    if (kind === "trigger") {
      dispatchTriggerPress(controlEl, nativeEvent, modality)
    } else {
      dispatchClosePress(nativeEvent)
    }
  }

  return (
    <NavbarDisclosureControl
      kind={kind}
      isDetached={false}
      isOpen={ambientDisclosure.open}
      isToggleable={ambientDisclosure.toggleable}
      resolvedBarId={barId}
      onActivate={activate}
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
    return (
      <NavbarDetachedDisclosure kind="trigger" handle={handle} {...props} />
    )
  }
  return <NavbarAmbientDisclosure kind="trigger" {...props} />
}

/**
 * Voluntary dismissal button (`<button type="button">`, `data-slot="navbar-close"`)
 * for `<Navbar behavior="toggleable">`. Restores focus to the last activated
 * `triggerRef` when focus was inside the bar prior to dismissal.
 */
export function NavbarClose({ handle, ...props }: NavbarCloseProps) {
  if (handle !== undefined) {
    return <NavbarDetachedDisclosure kind="close" handle={handle} {...props} />
  }
  return <NavbarAmbientDisclosure kind="close" {...props} />
}
