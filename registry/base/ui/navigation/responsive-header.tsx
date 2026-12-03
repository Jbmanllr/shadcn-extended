"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  getHeaderLayoutTokenClasses,
  ResponsiveHeader,
  ResponsiveHeaderBar,
  ResponsiveHeaderProvider,
  useIsomorphicLayoutEffect,
  useResponsiveHeaderLayout,
  useResponsiveHeaderScroll,
  type ResponsiveHeaderBarProps,
  type ResponsiveHeaderBarState,
  type ResponsiveHeaderConfigProps,
  type ResponsiveHeaderDomProps,
  type ResponsiveHeaderLayoutContextValue,
  type ResponsiveHeaderProps,
  type ResponsiveHeaderProviderProps,
  type ResponsiveHeaderScrollContextValue,
  type ResponsiveHeaderScrollCssVarsOption,
  type ResponsiveHeaderState,
} from "@/components/ui/responsive-header-core"
import type {
  CompiledHeaderLandmarkAxes,
  CompiledHeaderTable,
  CompiledHeaderTier,
  HeaderAxisConfigInput,
  HeaderBehavior,
  HeaderBorder,
  HeaderBreakpointValue,
  HeaderChrome,
  HeaderDensity,
  HeaderFill,
  HeaderFlow,
  HeaderPreset,
  HeaderPresetDefinition,
  HeaderScrollAxisMap,
  HeaderScrollPaddingOptions,
  HeaderShadow,
  HeaderTopOffset,
  HeaderVisualAxisValue,
  ResolvedHeaderVisualAxes,
} from "@/components/ui/responsive-header-engine"
import {
  IDLE_NAV_INDICATOR_STATE,
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
  useNavIndicator,
  type NavIndicatorActivePolicy,
  type NavIndicatorElementRef,
  type NavIndicatorReason,
  type NavIndicatorRect,
  type NavIndicatorState,
  type NavIndicatorStore,
  type NavIndicatorSyncOptions,
} from "@/hooks/use-nav-indicator"

export {
  ResponsiveHeader,
  ResponsiveHeaderBar,
  ResponsiveHeaderProvider,
  useResponsiveHeaderLayout,
  useResponsiveHeaderScroll,
  type CompiledHeaderLandmarkAxes,
  type CompiledHeaderTable,
  type CompiledHeaderTier,
  type HeaderAxisConfigInput,
  type HeaderBehavior,
  type HeaderBorder,
  type HeaderBreakpointValue,
  type HeaderChrome,
  type HeaderDensity,
  type HeaderFill,
  type HeaderFlow,
  type HeaderPreset,
  type HeaderPresetDefinition,
  type HeaderScrollAxisMap,
  type HeaderScrollPaddingOptions,
  type HeaderShadow,
  type HeaderTopOffset,
  type HeaderVisualAxisValue,
  type NavIndicatorActivePolicy,
  type NavIndicatorReason,
  type NavIndicatorRect,
  type NavIndicatorState,
  type NavIndicatorStore,
  type NavIndicatorSyncOptions,
  type ResolvedHeaderVisualAxes,
  type ResponsiveHeaderBarProps,
  type ResponsiveHeaderBarState,
  type ResponsiveHeaderConfigProps,
  type ResponsiveHeaderDomProps,
  type ResponsiveHeaderLayoutContextValue,
  type ResponsiveHeaderProps,
  type ResponsiveHeaderProviderProps,
  type ResponsiveHeaderScrollContextValue,
  type ResponsiveHeaderScrollCssVarsOption,
  type ResponsiveHeaderState,
}

interface ElementRefHolder<TElement extends HTMLElement> {
  readonly ref: NavIndicatorElementRef
  readonly setElement: (element: TElement | null) => void
  readonly getElement: () => TElement | null
}

function createElementRefHolder<
  TElement extends HTMLElement,
>(): ElementRefHolder<TElement> {
  let current: TElement | null = null
  return Object.freeze({
    ref: {
      get current() {
        return current
      },
    },
    setElement(element: TElement | null) {
      current = element
    },
    getElement() {
      return current
    },
  })
}

function createMountTracker() {
  let mounted = false
  return Object.freeze({
    markMounted() {
      mounted = true
    },
    markUnmounted() {
      mounted = false
    },
    isMounted() {
      return mounted
    },
  })
}

interface ResponsiveHeaderNavContextValue {
  readonly indicatorEnabled: boolean
  readonly hasCustomIndicator: boolean
  readonly setListElement: (element: HTMLUListElement | null) => void
  readonly registerCustomIndicator: () => () => void
  readonly indicatorStore: NavIndicatorStore
}

const ResponsiveHeaderNavContext =
  createContext<ResponsiveHeaderNavContextValue | null>(null)

function useResponsiveHeaderNavContext(
  partName: string,
): ResponsiveHeaderNavContextValue {
  const ctx = use(ResponsiveHeaderNavContext)
  if (ctx === null) {
    throw new Error(`${partName} must be used within <ResponsiveHeaderNav>.`)
  }
  return ctx
}

export type ResponsiveHeaderBrandState = Readonly<Record<string, never>>

export type ResponsiveHeaderBrandProps = useRender.ComponentProps<
  "div",
  ResponsiveHeaderBrandState
>

const EMPTY_STATE: Readonly<Record<string, never>> = Object.freeze({})

/**
 * Brand slot inside `<ResponsiveHeaderBar>`. Leaves typography and logo
 * dimensions untouched unless opt-in Header Density is active on the header.
 */
export function ResponsiveHeaderBrand({
  className,
  render,
  ref,
  ...props
}: ResponsiveHeaderBrandProps) {
  return useRender<ResponsiveHeaderBrandState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state: EMPTY_STATE,
    props: {
      "data-slot": "responsive-header-brand",
      className: cn(
        "flex shrink-0 items-center gap-(--header-gap,calc(var(--spacing)*2)) text-(length:--header-text,inherit) font-semibold group-data-[density]/header:[&_svg:not([class*='size-'])]:size-(--header-brand-height)",
        className,
      ),
      ...props,
    },
  })
}

export type ResponsiveHeaderNavState = {
  readonly indicator: boolean
}

const RESPONSIVE_HEADER_NAV_STATE_MAPPING = {
  indicator: (value: boolean) => (value ? { "data-indicator": "" } : null),
}

export interface ResponsiveHeaderNavProps extends Omit<
  useRender.ComponentProps<"nav", ResponsiveHeaderNavState>,
  "indicator"
> {
  /** Enables the native CSS/DOM Nav Indicator on the list. Defaults to `true`. */
  readonly indicator?: boolean | undefined
  /**
   * Controls how the Nav Indicator interacts with active links:
   * - `"separate"` (default): transient hover/focus indicator; active links keep independent styling.
   * - `"rest"`: indicator rests on the active link on mount and returns to it on leave.
   * - `"none"`: indicator ignores active links.
   */
  readonly indicatorActivePolicy?: NavIndicatorActivePolicy | undefined
  /** Optional key (e.g. current pathname) that re-syncs Nav Indicator geometry when changed. */
  readonly indicatorSyncKey?: unknown
  /** Optional ref-stabilized imperative callback invoked on Nav Indicator state changes at zero re-renders. */
  readonly onIndicatorChange?: ((state: NavIndicatorState) => void) | undefined
}

/**
 * Navigation landmark container inside `<ResponsiveHeaderBar>` coordinating the
 * native `::before` Nav Indicator on `<ResponsiveHeaderNavList>` and the
 * optional `<ResponsiveHeaderNavIndicator>` custom-renderer escape hatch via
 * context registration (zero static JSX child inspection).
 */
export function ResponsiveHeaderNav({
  indicator = true,
  indicatorActivePolicy = "separate",
  indicatorSyncKey,
  onIndicatorChange,
  className,
  render,
  ref,
  children,
  ...props
}: ResponsiveHeaderNavProps) {
  const [navHolder] = useState(() => createElementRefHolder<HTMLElement>())
  const [listHolder] = useState(() =>
    createElementRefHolder<HTMLUListElement>(),
  )
  const [customIndicatorCount, setCustomIndicatorCount] = useState(0)
  const [listGeneration, setListGeneration] = useState(0)
  const [mountTracker] = useState(createMountTracker)

  useIsomorphicLayoutEffect(() => {
    mountTracker.markMounted()
    return () => {
      mountTracker.markUnmounted()
    }
  }, [mountTracker])

  const setListElement = useCallback(
    (element: HTMLUListElement | null) => {
      const previous = listHolder.getElement()
      if (previous === element) {
        return
      }
      listHolder.setElement(element)
      if (mountTracker.isMounted()) {
        setListGeneration((count) => count + 1)
      }
    },
    [listHolder, mountTracker],
  )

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
    listRef: listHolder.ref,
    measureContainerRef: hasCustomIndicator ? navHolder.ref : undefined,
    enabled: indicator,
    activePolicy: indicatorActivePolicy,
    syncKey:
      indicatorSyncKey !== undefined
        ? `${listGeneration}:${String(indicatorSyncKey)}`
        : listGeneration,
    onIndicatorChange,
    writeCssVars: true,
  })

  const navContextValue = useMemo<ResponsiveHeaderNavContextValue>(
    () =>
      Object.freeze({
        indicatorEnabled: indicator,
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
      setListElement,
    ],
  )

  const state = useMemo<ResponsiveHeaderNavState>(
    () => ({ indicator }),
    [indicator],
  )

  const refs =
    ref !== undefined ? [navHolder.setElement, ref] : navHolder.setElement

  return useRender<ResponsiveHeaderNavState, HTMLElement>({
    defaultTagName: "nav",
    render,
    ref: refs,
    state,
    stateAttributesMapping: RESPONSIVE_HEADER_NAV_STATE_MAPPING,
    props: {
      "data-slot": "responsive-header-nav",
      className: cn("relative isolate flex items-center", className),
      ...props,
      children: (
        <ResponsiveHeaderNavContext value={navContextValue}>
          {children}
        </ResponsiveHeaderNavContext>
      ),
    },
  })
}

export type ResponsiveHeaderNavListState = Readonly<Record<string, never>>

export type ResponsiveHeaderNavListProps = useRender.ComponentProps<
  "ul",
  ResponsiveHeaderNavListState
>

/**
 * Navigation `<ul>` container. Renders the native CSS `::before` Nav Indicator
 * by default and automatically disables `::before` when a sibling
 * `<ResponsiveHeaderNavIndicator>` registers via `<ResponsiveHeaderNav>` context.
 */
export function ResponsiveHeaderNavList({
  className,
  render,
  ref,
  ...props
}: ResponsiveHeaderNavListProps) {
  const navCtx = use(ResponsiveHeaderNavContext)
  const usePseudoIndicator =
    navCtx !== null && navCtx.indicatorEnabled && !navCtx.hasCustomIndicator
  const resetTriggerBg = navCtx !== null && navCtx.indicatorEnabled

  const refs =
    navCtx !== null
      ? ref !== undefined
        ? [navCtx.setListElement, ref]
        : navCtx.setListElement
      : ref

  return useRender<ResponsiveHeaderNavListState, HTMLUListElement>({
    defaultTagName: "ul",
    render,
    ref: refs,
    state: EMPTY_STATE,
    props: {
      "data-slot": "responsive-header-nav-list",
      className: cn(
        "m-0 flex list-none items-center gap-(--header-gap,calc(var(--spacing)*1)) p-0",
        usePseudoIndicator && NAV_INDICATOR_PSEUDO_CLASS,
        resetTriggerBg && NAV_INDICATOR_TRIGGER_RESET_CLASS,
        className,
      ),
      ...props,
    },
  })
}

export type ResponsiveHeaderNavItemState = Readonly<Record<string, never>>

export type ResponsiveHeaderNavItemProps = useRender.ComponentProps<
  "li",
  ResponsiveHeaderNavItemState
>

/**
 * List item wrapper (`<li>`) inside `<ResponsiveHeaderNavList>`.
 */
export function ResponsiveHeaderNavItem({
  className,
  render,
  ref,
  ...props
}: ResponsiveHeaderNavItemProps) {
  return useRender<ResponsiveHeaderNavItemState, HTMLLIElement>({
    defaultTagName: "li",
    render,
    ref,
    state: EMPTY_STATE,
    props: {
      "data-slot": "responsive-header-nav-item",
      className: cn("relative flex items-center", className),
      ...props,
    },
  })
}

export type ResponsiveHeaderNavLinkState = {
  readonly active: boolean
}

const RESPONSIVE_HEADER_NAV_LINK_STATE_MAPPING = {
  active: (value: boolean) => (value ? { "data-active": "" } : null),
}

export interface ResponsiveHeaderNavLinkProps extends useRender.ComponentProps<
  "a",
  ResponsiveHeaderNavLinkState
> {
  /** Marks the link as representing the current page (`data-active` + `aria-current="page"`). */
  readonly active?: boolean | undefined
}

// Guarantees >= 44px touch hit-area on coarse pointers even at "xs" / "sm" Header Density.
const NAV_LINK_COARSE_HIT_AREA_CLASS =
  "pointer-coarse:after:absolute pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 pointer-coarse:after:size-full pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:content-['']"

/**
 * Navigation link (`<a>`) inside `<ResponsiveHeaderNavItem>` supporting Base UI
 * `useRender` (for framework routers), presence-based `data-active`, opt-in
 * Header Density tokens, and >= 44px coarse-pointer tap target expansion.
 */
export function ResponsiveHeaderNavLink({
  active = false,
  "aria-current": ariaCurrent,
  className,
  render,
  ref,
  ...props
}: ResponsiveHeaderNavLinkProps) {
  const state = useMemo<ResponsiveHeaderNavLinkState>(
    () => ({ active }),
    [active],
  )

  return useRender<ResponsiveHeaderNavLinkState, HTMLAnchorElement>({
    defaultTagName: "a",
    render,
    ref,
    state,
    stateAttributesMapping: RESPONSIVE_HEADER_NAV_LINK_STATE_MAPPING,
    props: {
      "data-slot": "responsive-header-nav-link",
      "aria-current": ariaCurrent ?? (active ? "page" : undefined),
      className: cn(
        "relative inline-flex h-(--header-control-h,calc(var(--spacing)*9)) items-center justify-center gap-(--header-gap,calc(var(--spacing)*1.5)) rounded-lg px-(--header-control-px,calc(var(--spacing)*3)) text-(length:--header-text,var(--text-sm)) font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-[active]:bg-muted/50 data-[active]:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--header-icon-size,calc(var(--spacing)*4))",
        NAV_LINK_COARSE_HIT_AREA_CLASS,
        className,
      ),
      ...props,
    },
  })
}

export type ResponsiveHeaderNavIndicatorState = {
  readonly visible: boolean
  readonly instant: boolean
  readonly rect: NavIndicatorRect | null
  readonly reason: NavIndicatorReason
}

const RESPONSIVE_HEADER_NAV_INDICATOR_STATE_MAPPING = {
  visible: (value: boolean) => (value ? { "data-visible": "" } : null),
  instant: (value: boolean) => (value ? { "data-instant": "" } : null),
  rect: () => null,
  reason: (value: NavIndicatorReason) => ({ "data-reason": value }),
}

export type ResponsiveHeaderNavIndicatorProps = useRender.ComponentProps<
  "span",
  ResponsiveHeaderNavIndicatorState
>

const FALLBACK_INDICATOR_STORE: NavIndicatorStore = Object.freeze({
  subscribe: () => () => {},
  getSnapshot: () => IDLE_NAV_INDICATOR_STATE,
  getServerSnapshot: () => IDLE_NAV_INDICATOR_STATE,
})

/**
 * Optional Nav Indicator escape hatch mounted inside `<ResponsiveHeaderNav>`
 * outside `<ul>`. Registers via layout effect to disable `::before` on
 * `<ResponsiveHeaderNavList>`, switches the measurement reference frame to
 * `<nav>`, subscribes via `useSyncExternalStore` (isolating re-renders to this
 * leaf), and exposes `{ visible, instant, rect, reason }` to `useRender`.
 */
export function ResponsiveHeaderNavIndicator({
  className,
  render,
  ref,
  ...props
}: ResponsiveHeaderNavIndicatorProps) {
  const navCtx = useResponsiveHeaderNavContext("ResponsiveHeaderNavIndicator")
  const { registerCustomIndicator, indicatorStore } = navCtx

  useIsomorphicLayoutEffect(() => {
    return registerCustomIndicator()
  }, [registerCustomIndicator])

  const store = indicatorStore ?? FALLBACK_INDICATOR_STORE
  const indicatorState = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  )

  return useRender<ResponsiveHeaderNavIndicatorState, HTMLSpanElement>({
    defaultTagName: "span",
    render,
    ref,
    state: indicatorState as ResponsiveHeaderNavIndicatorState,
    stateAttributesMapping: RESPONSIVE_HEADER_NAV_INDICATOR_STATE_MAPPING,
    props: {
      "data-slot": "responsive-header-nav-indicator",
      "aria-hidden": true,
      className: cn(
        "pointer-events-none absolute top-0 left-0 -z-1 h-(--nav-indicator-h,0px) w-(--nav-indicator-w,0px) rounded-lg bg-muted opacity-0 [transform:translate3d(var(--nav-indicator-x,0px),var(--nav-indicator-y,0px),0)] motion-safe:transition-all motion-safe:duration-200 motion-safe:ease-out data-[visible]:opacity-100 motion-safe:data-[instant]:transition-opacity motion-reduce:transition-none",
        className,
      ),
      ...props,
    },
  })
}

export type ResponsiveHeaderActionsState = Readonly<Record<string, never>>

export type ResponsiveHeaderActionsProps = useRender.ComponentProps<
  "div",
  ResponsiveHeaderActionsState
>

/**
 * Trailing actions slot inside `<ResponsiveHeaderBar>`. Applies local Header
 * Density tokens strictly when `density` is opted in on the header.
 */
export function ResponsiveHeaderActions({
  className,
  render,
  ref,
  ...props
}: ResponsiveHeaderActionsProps) {
  return useRender<ResponsiveHeaderActionsState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state: EMPTY_STATE,
    props: {
      "data-slot": "responsive-header-actions",
      className: cn(
        "flex shrink-0 items-center gap-(--header-gap,calc(var(--spacing)*2)) text-(length:--header-text,inherit) group-data-[density]/header:[&_svg:not([class*='size-'])]:size-(--header-icon-size) group-data-[density]/header:**:data-[slot=button]:h-(--header-control-h) group-data-[density]/header:**:data-[slot=button]:px-(--header-control-px) group-data-[density]/header:**:data-[slot=button]:text-(length:--header-text)",
        className,
      ),
      ...props,
    },
  })
}

export type ResponsiveHeaderInsetState = {
  readonly behavior: HeaderBehavior
  readonly flow: HeaderFlow
}

const RESPONSIVE_HEADER_INSET_STATE_MAPPING = {
  behavior: (value: HeaderBehavior) => ({ "data-header-behavior": value }),
  flow: (value: HeaderFlow) => ({ "data-header-flow": value }),
}

export type ResponsiveHeaderInsetProps = useRender.ComponentProps<
  "div",
  ResponsiveHeaderInsetState
>

/**
 * Scroll-invariant sibling content wrapper paired with
 * `<ResponsiveHeaderProvider>`. Subscribes exclusively to
 * `useResponsiveHeaderLayout()` (incurring zero re-renders during scroll) and
 * exposes local `--header-track-height` and `--header-scroll-padding-top` CSS
 * custom properties for `#section` anchor clearance without mutating `<html>`.
 */
export function ResponsiveHeaderInset({
  className,
  render,
  ref,
  ...props
}: ResponsiveHeaderInsetProps) {
  const layout = useResponsiveHeaderLayout()

  const state = useMemo<ResponsiveHeaderInsetState>(
    () => ({
      behavior: layout.behavior,
      flow: layout.flow,
    }),
    [layout.behavior, layout.flow],
  )

  return useRender<ResponsiveHeaderInsetState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: RESPONSIVE_HEADER_INSET_STATE_MAPPING,
    props: {
      "data-slot": "responsive-header-inset",
      className: cn("min-w-0", getHeaderLayoutTokenClasses(layout), className),
      ...props,
    },
  })
}
