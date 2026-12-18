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
  type Ref,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  MINIMIZED_SLOT_HIDE_CLASSES,
  NAVBAR_MINIMIZABLE_PART_STATE_MAPPING,
  NavbarHideLabelInCollapsedRailContext,
  NavbarMinimizedContext,
  useNavbarLayout,
  useNavbarNavState,
  warnRedundantNavigationLabel,
  type NavbarMinimizeBehavior,
} from "@/components/ui/shadcn-extended/navbar-core"
import type {
  BarItemDisplay,
  BarOrientation,
  BarRailMode,
} from "@/lib/bar-axis-engine"
import {
  useIsomorphicLayoutEffect,
  useRequiredContext,
} from "@/lib/react-utils"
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

interface NavbarNavContextValue {
  readonly indicatorEnabled: boolean
  readonly activePolicy: NavIndicatorActivePolicy
  readonly hasCustomIndicator: boolean
  readonly setListElement: (element: HTMLUListElement | null) => void
  readonly registerCustomIndicator: () => () => void
  readonly indicatorStore: NavIndicatorStore
}

const NavbarNavContext = createContext<NavbarNavContextValue | null>(null)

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

  return useRender<NavbarItemState, HTMLLIElement>({
    defaultTagName: "li",
    render,
    ref,
    state: { minimized },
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
  const { registerCustomIndicator, indicatorStore } = useRequiredContext(
    NavbarNavContext,
    "NavbarIndicator",
    "<NavbarNav>",
  )

  useIsomorphicLayoutEffect(
    () => registerCustomIndicator(),
    [registerCustomIndicator],
  )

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
