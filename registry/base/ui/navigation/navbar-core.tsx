"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  compileBarTable,
  getBarEdgeOffsetToken,
  getBarEdgeOffsetValue,
  getBarTrackSize,
  resolveBarSafeArea,
  resolveBarVisualAxes,
  type BarAxisConfigInput,
  type BarBehavior,
  type BarBorder,
  type BarBreakpointValue,
  type BarChrome,
  type BarDensity,
  type BarEdgeOffset,
  type BarFill,
  type BarFlow,
  type BarItemDisplay,
  type BarKeyboardBehavior,
  type BarLandmark,
  type BarOrientation,
  type BarPopupSide,
  type BarPreset,
  type BarRailMode,
  type BarSafeAreaConfig,
  type BarShadow,
  type BarVisibility,
  type UntypedBarAxisConfigInput,
} from "@/lib/bar-axis-engine"
import {
  getBarBackdropClasses,
  getNavbarSafeAreaTokenClasses,
  getNavbarSurfaceTransformClass,
  getNavbarTrackLayoutClasses,
} from "@/lib/bar-backdrop"
import { useBarHidingLifecycle } from "@/lib/bar-hiding"
import {
  BarRetractionLockContext,
  createBarRetractionLockController,
  type BarPositionMethod,
  type BarRetractionLockController,
} from "@/lib/bar-retraction-lock-context"
import { syncElementScrollPadding } from "@/lib/bar-scroll-padding"
import type { CommandShortcutOptions } from "@/lib/keyboard-shortcut-store"
import type {
  BarOpenInteractionModality,
  NavbarCloseOptions,
  NavbarHandle,
  NavbarOpenChangeEventDetails,
} from "@/lib/navbar-handle"
import type { Breakpoint, EdgeDirection } from "@/lib/responsive-config"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import { isDevEnvironment, warnDevOnce } from "@/lib/responsive-engine"
import {
  useBarFocusGuard,
  useBarKeyboardBehavior,
  useNavbarOpenCompleteFallback,
  useNavbarToggleableController,
  type BarFocusOnOpen,
  type UseBarFocusGuardReturn,
} from "@/hooks/use-bar-focus-guard"
import { useCompiledBreakpointValue } from "@/hooks/use-responsive-surface"
import {
  useScrollState,
  type ScrollContainerInput,
  type ScrollCssVarsConfig,
  type ScrollDirection,
  type ScrollLandmarkInput,
  type ScrollLandmarkPhase,
  type ScrollMetrics,
  type ScrollPrimaryThresholdOption,
  type ScrollRange,
  type ScrollRetractConfig,
  type ScrollThresholdConfig,
} from "@/hooks/use-scroll-state"

export type NavbarScrollCssVarsOption =
  | boolean
  | (Omit<ScrollCssVarsConfig, "element"> & {
      readonly element?: ScrollCssVarsConfig["element"] | undefined
    })

export interface NavbarConfigProps<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
  TEdge extends BarBreakpointValue<EdgeDirection, TBreakpoint> | undefined =
    undefined,
  TPreset extends BarBreakpointValue<BarPreset, TBreakpoint> | undefined =
    undefined,
  TFlow extends BarBreakpointValue<BarFlow, TBreakpoint> | undefined =
    undefined,
  TBehavior extends BarBreakpointValue<BarBehavior, TBreakpoint> | undefined =
    undefined,
> extends BarAxisConfigInput<
  TBreakpoint,
  TThresholds,
  TLandmarks,
  TEdge,
  TPreset,
  TFlow,
  TBehavior
> {
  /** Static HTML landmark element for `<Navbar>` (`"navigation"` -> `<nav>`, `"banner"` -> `<header>`, `"none"` -> `<div>`). Defaults to `"navigation"`. */
  readonly landmark?: BarLandmark | undefined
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
  /** Whether to track scroll direction (`"idle" | "up" | "down"`). Auto-enabled when any tier uses `scrollingDown` or `scrollingUp`. */
  readonly trackDirection?: boolean | undefined
  /** Cumulative pixel deadband before `direction` transitions. Defaults to `8`. */
  readonly directionDeadband?: number | undefined
  /** Fine-tuning for retractable **Bar Behavior** (`threshold`, `revealAtTop`, `hideDelta`, `showDelta`, `minVelocity`, `showOnScrollUp`). */
  readonly retract?: ScrollRetractConfig | undefined
  /** Fine-tuning for minimizable **Bar Behavior** on `edge="bottom"`. Defaults to iOS 26 thresholds (`threshold: 64`, `revealAtTop: 32`, `hideDelta: 16`, `showDelta: 10`, `minVelocity: 0`, `showOnScrollUp: true`). */
  readonly minimize?: ScrollRetractConfig | undefined
  /** Explicit external **Retraction Lock**. Combines with `BarRetractionLockContext` and keyboard-aware `hasFocusWithin`. */
  readonly retractionLocked?: boolean | undefined
  /** Continuous scroll range `{ start?, end? }` used when `scrollCssVars` or `onScrollProgress` is opted in. */
  readonly range?: ScrollRange | undefined
  /** Opt-in imperative CSS custom properties (`--navbar-scroll-y`, `--navbar-scroll-progress`) written directly onto `<Navbar>` with zero React re-renders. */
  readonly scrollCssVars?: NavbarScrollCssVarsOption | undefined
  /** Opt-in imperative scroll progress callback invoked inside the store rAF pipeline. */
  readonly onScrollProgress?: ((metrics: ScrollMetrics) => void) | undefined
  /** Single-owner 4-edge safe-area clearance. Defaults to `true` on `window` and `false` on custom scroll containers. */
  readonly safeArea?: BarSafeAreaConfig | undefined
  /**
   * Synchronizes active-edge `scrollPadding*` on `document.documentElement`
   * when scrolling on `window` (with per-edge reference counting and clean
   * restoration) so keyboard `Tab` focus clears pinned and overlay bars
   * (WCAG 2.2 SC 2.4.11). Defaults to `true` on `window`; opt out via `false`.
   */
  readonly syncDocumentScrollPadding?: boolean | undefined
  /** Optional detached external store (`createNavbarHandle()`) for cross-bar triggers and imperative actions. */
  readonly handle?: NavbarHandle | undefined
  /** Controlled open state when `behavior="toggleable"`. */
  readonly open?: boolean | undefined
  /** Initial uncontrolled open state when `behavior="toggleable"`. Defaults to `false`. */
  readonly defaultOpen?: boolean | undefined
  /** Cancelable open-state change callback invoked before mutating uncontrolled state. */
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: NavbarOpenChangeEventDetails) => void)
    | undefined
  /** Callback invoked after an `open` transition finishes (or immediately under `prefers-reduced-motion: reduce`). */
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  /** Opt-in global toggle shortcut (`"mod+j"` or options) wired via `keyboard-shortcut-store`. Defaults to `undefined`. */
  readonly shortcut?: string | CommandShortcutOptions | false | undefined
  /** Dismisses an open `toggleable` bar on global `Escape` in LIFO order. Defaults to `true`. */
  readonly closeOnEscape?: boolean | undefined
  /** Initial focus policy on `open: false -> true` (`"auto"` keyboard-only default, `"first"`, `"container"`, `"none"`). */
  readonly focusOnOpen?: BarFocusOnOpen | undefined
}

export interface NavbarLayoutContextValue {
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly popupSide: BarPopupSide
  readonly behavior: BarBehavior
  readonly flow: BarFlow
  readonly keyboardBehavior: BarKeyboardBehavior
  readonly landmark: BarLandmark
  readonly railMode: BarRailMode | undefined
  readonly container: ScrollContainerInput
  readonly isCustomScrollContainer: boolean
  readonly trackDensity: BarDensity | undefined
  readonly maxScrollEdgeOffset: BarEdgeOffset
  readonly safeArea: Readonly<Record<EdgeDirection, boolean>>
  readonly barId: string
  readonly offsets: Readonly<Record<EdgeDirection, string>>
  readonly parentSameEdgeOffset: string | undefined
  readonly parentTopOffset: string | undefined
}

export interface NavbarDisclosureContextValue {
  readonly open: boolean
  readonly toggleable: boolean
}

export interface NavbarActionsContextValue {
  readonly open: (trigger?: HTMLElement | null) => void
  readonly close: (options?: NavbarCloseOptions) => void
  readonly toggle: (trigger?: HTMLElement | null) => void
  readonly setOpen: (next: boolean) => void
  readonly reveal: () => void
  readonly retract: () => void
  readonly expand: () => void
  readonly minimize: () => void
}

export interface NavbarScrollContextValue<
  TThresholds extends string = string,
  TLandmarks extends string = string,
> {
  readonly preset: BarPreset
  readonly scrolled: boolean
  readonly retracted: boolean
  readonly minimized: boolean
  readonly hidden: boolean
  readonly locked: boolean
  readonly direction: ScrollDirection
  readonly thresholds: Readonly<Record<TThresholds, boolean>>
  readonly landmarks: Readonly<Record<TLandmarks, ScrollLandmarkPhase>>
  readonly passedLandmarks: readonly TLandmarks[]
  readonly activeLandmark: TLandmarks | null
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly edgeOffset: BarEdgeOffset
  readonly density: BarDensity | undefined
  readonly itemDisplay: BarItemDisplay
  readonly visibility: BarVisibility
}

export interface NavbarRuntimeContextValue {
  readonly tierUsesGlass: boolean
  readonly barLockController: BarRetractionLockController
  readonly focusGuard: UseBarFocusGuardReturn
  readonly navbarElementRef: { current: HTMLElement | null }
  readonly setNavbarElement: (element: HTMLElement | null) => void
  readonly accessoryElementsRef: { current: ReadonlySet<HTMLElement> }
  readonly registerAccessoryElement: (element: HTMLElement) => () => void
  readonly dispatchTriggerPress: (
    trigger: HTMLElement | null,
    event: Event,
    modality: BarOpenInteractionModality,
  ) => void
  readonly dispatchClosePress: (event: Event) => void
  readonly registerContentMount: () => () => void
  readonly notifyContentHidingSettled: (settledHidden: boolean) => void
  readonly registerBarId: (id: string) => () => void
}

const NavbarLayoutContext = createContext<NavbarLayoutContextValue | null>(null)
const NavbarDisclosureContext =
  createContext<NavbarDisclosureContextValue | null>(null)
const NavbarActionsContext = createContext<NavbarActionsContextValue | null>(
  null,
)
const NavbarScrollContext = createContext<NavbarScrollContextValue | null>(null)
const NavbarRuntimeContext = createContext<NavbarRuntimeContextValue | null>(
  null,
)

export const NavbarLayoutScopeContext = createContext<boolean>(false)
export const NavbarContentScopeContext = createContext<boolean>(false)
export const NavbarMinimizedContext = createContext<boolean>(false)

/**
 * Reads scroll-invariant 4-edge layout metadata (`edge`, `orientation`,
 * `popupSide`, `behavior`, `flow`, `landmark`, `railMode`, `safeArea`,
 * `offsets`). Consumers such as `<NavbarLayout>` and `<NavbarInset>` incur
 * zero re-renders on scroll.
 */
export function useNavbarLayout(): NavbarLayoutContextValue {
  const layout = use(NavbarLayoutContext)
  if (layout === null) {
    throw new Error(
      "useNavbarLayout must be used within <NavbarProvider> or <Navbar>.",
    )
  }
  return layout
}

/**
 * Reads disclosure state (`open`, `toggleable`). Re-renders strictly on open
 * or toggleable-tier transitions.
 */
export function useNavbarDisclosure(): NavbarDisclosureContextValue {
  const disclosure = use(NavbarDisclosureContext)
  if (disclosure === null) {
    throw new Error(
      "useNavbarDisclosure must be used within <NavbarProvider> or <Navbar>.",
    )
  }
  return disclosure
}

/**
 * Reads referentially stable imperative actions (`open`, `close`, `toggle`,
 * `setOpen`, `reveal`, `retract`, `expand`, `minimize`). Causes zero
 * re-renders on triggers and controls.
 */
export function useNavbarActions(): NavbarActionsContextValue {
  const actions = use(NavbarActionsContext)
  if (actions === null) {
    throw new Error(
      "useNavbarActions must be used within <NavbarProvider> or <Navbar>.",
    )
  }
  return actions
}

/**
 * Reads discrete scroll state, Retraction Lock state, and resolved visual
 * axes (`chrome`, `fill`, `border`, `shadow`, `edgeOffset`, `density`,
 * `itemDisplay`, `visibility`, `retracted`, `minimized`, `hidden`).
 */
export function useNavbarScroll<
  TThresholds extends string = string,
  TLandmarks extends string = string,
>(): NavbarScrollContextValue<TThresholds, TLandmarks> {
  const scroll = use(NavbarScrollContext)
  if (scroll === null) {
    throw new Error(
      "useNavbarScroll must be used within <NavbarProvider> or <Navbar>.",
    )
  }
  return scroll as NavbarScrollContextValue<TThresholds, TLandmarks>
}

export function useNavbarRuntime(): NavbarRuntimeContextValue {
  const runtime = use(NavbarRuntimeContext)
  if (runtime === null) {
    throw new Error(
      "Navbar parts must be used within <NavbarProvider> or <Navbar>.",
    )
  }
  return runtime
}

export function useOptionalNavbarLayout(): NavbarLayoutContextValue | null {
  return use(NavbarLayoutContext)
}

export function useOptionalNavbarDisclosure(): NavbarDisclosureContextValue | null {
  return use(NavbarDisclosureContext)
}

export function useOptionalNavbarRuntime(): NavbarRuntimeContextValue | null {
  return use(NavbarRuntimeContext)
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

function isWindowScrollContainer(container: ScrollContainerInput): boolean {
  return (
    container === undefined ||
    (typeof window !== "undefined" && container === window)
  )
}

function addCssOffsetValues(parentOffset: string, ownOffset: string): string {
  if (parentOffset === "0px") {
    return ownOffset
  }
  if (ownOffset === "0px") {
    return parentOffset
  }
  return `calc(${parentOffset} + ${ownOffset})`
}

type NavbarTokenStyle = CSSProperties & {
  [key: `--navbar-${string}`]: string
}

export function getNavbarOffsetTokenStyle(
  layout: NavbarLayoutContextValue,
): NavbarTokenStyle {
  const style: NavbarTokenStyle = {}
  const edges: readonly EdgeDirection[] = ["top", "bottom", "left", "right"]
  for (const edge of edges) {
    const value = layout.offsets[edge]
    if (value !== "0px") {
      style[`--navbar-offset-${edge}`] = value
    }
  }
  return style
}

function resolveCustomScrollContainerElement(
  container: ScrollContainerInput,
): HTMLElement | null {
  if (
    container === undefined ||
    container === null ||
    typeof HTMLElement === "undefined"
  ) {
    return null
  }
  if (typeof window !== "undefined" && container === window) {
    return null
  }
  if (container instanceof HTMLElement) {
    return container
  }
  if (
    typeof container === "object" &&
    "current" in container &&
    container.current instanceof HTMLElement
  ) {
    return container.current
  }
  return null
}

function getNavbarTrackTokenStyle(
  layout: NavbarLayoutContextValue,
  inNavbarLayout: boolean,
): NavbarTokenStyle {
  const style: NavbarTokenStyle = {
    ...getNavbarOffsetTokenStyle(layout),
    "--navbar-track-height": getBarTrackSize(
      "top",
      layout.trackDensity,
      undefined,
    ),
  }

  if (layout.parentSameEdgeOffset !== undefined) {
    style["--navbar-parent-offset"] = layout.parentSameEdgeOffset
    if (layout.behavior !== "static") {
      if (layout.edge === "top") {
        style.top = layout.parentSameEdgeOffset
      } else if (layout.edge === "bottom") {
        style.bottom = layout.parentSameEdgeOffset
      } else if (layout.flow === "overlay") {
        const useCustomSticky = layout.isCustomScrollContainer && inNavbarLayout
        if (useCustomSticky) {
          if (layout.edge === "left") {
            style.marginLeft = layout.parentSameEdgeOffset
          } else {
            style.marginRight = layout.parentSameEdgeOffset
          }
        } else if (layout.edge === "left") {
          style.left = layout.parentSameEdgeOffset
        } else {
          style.right = layout.parentSameEdgeOffset
        }
      }
    }
  } else if (
    (layout.edge === "left" || layout.edge === "right") &&
    layout.flow === "inline" &&
    layout.behavior !== "static" &&
    !layout.isCustomScrollContainer &&
    layout.parentTopOffset !== undefined
  ) {
    style.top = layout.parentTopOffset
  }

  return style
}

const MAX_WARNED_ENTRIES = 64
const warnedIgnoredNavbarProps = new Set<string>()
const warnedNavbarLandmarks = new Set<string>()
const REDUNDANT_NAVIGATION_WORD_RE = /\bnavigation\b/i

function warnIgnoredNestedConfigProps(propNames: readonly string[]): void {
  if (propNames.length === 0) {
    return
  }
  warnDevOnce(
    warnedIgnoredNavbarProps,
    propNames.join(","),
    `[shadcn-extended] <Navbar> ignored config prop(s) (${propNames.join(", ")}) because it is rendered inside <NavbarProvider>. Pass configuration props on <NavbarProvider> instead.`,
    MAX_WARNED_ENTRIES,
  )
}

export function warnRedundantNavigationLabel(
  componentName: string,
  ariaLabel: string,
): void {
  if (!REDUNDANT_NAVIGATION_WORD_RE.test(ariaLabel)) {
    return
  }
  warnDevOnce(
    warnedNavbarLandmarks,
    `redundant:${componentName}:${ariaLabel.toLowerCase()}`,
    `[shadcn-extended] <${componentName}> \`aria-label="${ariaLabel}"\` contains the redundant word "navigation"; assistive technologies already announce the navigation landmark role.`,
    MAX_WARNED_ENTRIES,
  )
}

function warnMissingNavigationLandmarkName(): void {
  warnDevOnce(
    warnedNavbarLandmarks,
    "missing:Navbar:navigation",
    '[shadcn-extended] <Navbar landmark="navigation"> should provide an accessible name via `aria-label` or `aria-labelledby` (e.g. `aria-label="Primary"`).',
    MAX_WARNED_ENTRIES,
  )
}

const NAVBAR_BASE_TOKEN_CLASSES =
  "[--navbar-bar-height:calc(var(--spacing)*14)] [--navbar-contained-max-width:80rem] [--navbar-pill-max-width:64rem] [--navbar-pill-gutter:1rem] [--navbar-pill-radius:1.5rem]"

const NAVBAR_RAIL_TOKEN_CLASSES = [
  "[--navbar-track-width:var(--navbar-rail-collapsed-width,calc(var(--spacing)*20))]",
  "data-[rail-mode=icon]:[--navbar-track-width:var(--navbar-rail-icon-width,calc(var(--spacing)*16))]",
  "data-[rail-mode=collapsed]:[--navbar-track-width:var(--navbar-rail-collapsed-width,calc(var(--spacing)*20))]",
  "data-[rail-mode=expanded]:[--navbar-track-width:var(--navbar-rail-expanded-width,calc(var(--spacing)*60))]",
].join(" ")

const NAVBAR_DENSITY_TOKEN_CLASSES = [
  "data-[density=xs]:[--navbar-bar-height:calc(var(--spacing)*11)] data-[density=xs]:[--navbar-px:calc(var(--spacing)*2.5)] data-[density=xs]:[--navbar-gap:calc(var(--spacing)*1)] data-[density=xs]:[--navbar-text:var(--text-xs)] data-[density=xs]:[--navbar-control-h:calc(var(--spacing)*7)] data-[density=xs]:[--navbar-control-px:calc(var(--spacing)*2)] data-[density=xs]:[--navbar-icon-size:calc(var(--spacing)*3.5)] data-[density=xs]:[--navbar-brand-height:calc(var(--spacing)*5)]",
  "data-[density=sm]:[--navbar-bar-height:calc(var(--spacing)*12)] data-[density=sm]:[--navbar-px:calc(var(--spacing)*3)] data-[density=sm]:[--navbar-gap:calc(var(--spacing)*1.5)] data-[density=sm]:[--navbar-text:0.8125rem] data-[density=sm]:[--navbar-control-h:calc(var(--spacing)*8)] data-[density=sm]:[--navbar-control-px:calc(var(--spacing)*2.5)] data-[density=sm]:[--navbar-icon-size:calc(var(--spacing)*3.5)] data-[density=sm]:[--navbar-brand-height:calc(var(--spacing)*6)]",
  "data-[density=md]:[--navbar-bar-height:calc(var(--spacing)*14)] data-[density=md]:[--navbar-px:calc(var(--spacing)*4)] data-[density=md]:[--navbar-gap:calc(var(--spacing)*2)] data-[density=md]:[--navbar-text:var(--text-sm)] data-[density=md]:[--navbar-control-h:calc(var(--spacing)*9)] data-[density=md]:[--navbar-control-px:calc(var(--spacing)*3)] data-[density=md]:[--navbar-icon-size:calc(var(--spacing)*4)] data-[density=md]:[--navbar-brand-height:calc(var(--spacing)*7)]",
  "data-[density=lg]:[--navbar-bar-height:calc(var(--spacing)*16)] data-[density=lg]:[--navbar-px:calc(var(--spacing)*6)] data-[density=lg]:[--navbar-gap:calc(var(--spacing)*3)] data-[density=lg]:[--navbar-text:var(--text-base)] data-[density=lg]:[--navbar-control-h:calc(var(--spacing)*10)] data-[density=lg]:[--navbar-control-px:calc(var(--spacing)*3.5)] data-[density=lg]:[--navbar-icon-size:calc(var(--spacing)*4.5)] data-[density=lg]:[--navbar-brand-height:calc(var(--spacing)*8)]",
].join(" ")

// In `itemDisplay="label"`, hide only the leading icon directly preceding `NavbarLabel`
// so trailing indicators (e.g. NavigationMenuTrigger chevrons) remain visible.
const NAVBAR_ITEM_DISPLAY_CLASSES =
  "data-[item-display=label]:[&_svg:has(+[data-slot=navbar-label])]:hidden"

const HORIZONTAL_CHROME_WIDTH_CLASS: Readonly<Record<BarChrome, string>> =
  Object.freeze({
    full: "max-w-full",
    contained: "max-w-[min(var(--navbar-contained-max-width),100%)]",
    pill: "max-w-(--navbar-pill-max-width)",
  })

const DEFAULT_MINIMIZE_SCROLL_CONFIG: ScrollRetractConfig = Object.freeze({
  threshold: 64,
  revealAtTop: 32,
  hideDelta: 16,
  showDelta: 10,
  minVelocity: 0,
  showOnScrollUp: true,
})

function getScrollSignature(
  scrolled: boolean,
  direction: ScrollDirection,
  activeLandmark: string | null,
  passedLandmarks: readonly string[],
  thresholds: Readonly<Record<string, boolean>>,
): string {
  let thresholdPart = ""
  for (const [key, passed] of Object.entries(thresholds)) {
    if (passed) {
      thresholdPart += `${key},`
    }
  }
  return `${scrolled ? "1" : "0"}|${direction}|${activeLandmark ?? ""}|${passedLandmarks.join(",")}|${thresholdPart}`
}

export interface NavbarProviderProps<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
  TEdge extends BarBreakpointValue<EdgeDirection, TBreakpoint> | undefined =
    undefined,
  TPreset extends BarBreakpointValue<BarPreset, TBreakpoint> | undefined =
    undefined,
  TFlow extends BarBreakpointValue<BarFlow, TBreakpoint> | undefined =
    undefined,
  TBehavior extends BarBreakpointValue<BarBehavior, TBreakpoint> | undefined =
    undefined,
> extends NavbarConfigProps<
  TBreakpoint,
  TThresholds,
  TLandmarks,
  TEdge,
  TPreset,
  TFlow,
  TBehavior
> {
  /** Optional explicit DOM `id` synchronized to `useNavbarLayout().barId` and `aria-controls`. */
  readonly id?: string | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Split-context provider sharing scroll-invariant layout metadata with
 * `<NavbarLayout>` and `<NavbarInset>` (zero scroll re-renders), disclosure
 * state, stable actions, and discrete scroll state with `<Navbar>` and its
 * descendants. Supports nested multi-bar offset merging across all 4 edges.
 */
export function NavbarProvider<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
  TEdge extends BarBreakpointValue<EdgeDirection, TBreakpoint> | undefined =
    undefined,
  TPreset extends BarBreakpointValue<BarPreset, TBreakpoint> | undefined =
    undefined,
  TFlow extends BarBreakpointValue<BarFlow, TBreakpoint> | undefined =
    undefined,
  TBehavior extends BarBreakpointValue<BarBehavior, TBreakpoint> | undefined =
    undefined,
>({
  edge,
  preset,
  behavior,
  flow,
  chrome,
  fill,
  border,
  shadow,
  edgeOffset,
  density,
  itemDisplay,
  visibility,
  railMode,
  scrollBehavior,
  keyboardBehavior,
  landmark = "navigation",
  container,
  scrollThreshold,
  thresholds,
  landmarks,
  trackDirection,
  directionDeadband,
  retract,
  minimize,
  retractionLocked = false,
  range,
  scrollCssVars,
  onScrollProgress,
  safeArea: safeAreaProp,
  syncDocumentScrollPadding = true,
  handle,
  open: openProp,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  shortcut,
  closeOnEscape = true,
  focusOnOpen = "auto",
  id: idProp,
  children,
}: NavbarProviderProps<
  TBreakpoint,
  TThresholds,
  TLandmarks,
  TEdge,
  TPreset,
  TFlow,
  TBehavior
>) {
  const responsiveConfig = useResponsiveConfig()
  const parentLayout = use(NavbarLayoutContext)
  const reactId = useId()
  const [registeredBarId, setRegisteredBarId] = useState<string | null>(null)
  const explicitProviderId =
    idProp !== undefined && idProp.length > 0 ? idProp : undefined
  const barId = registeredBarId ?? explicitProviderId ?? `navbar-${reactId}`
  const registerBarId = useCallback((explicitId: string) => {
    setRegisteredBarId(explicitId)
    return () => {
      setRegisteredBarId((prev) => (prev === explicitId ? null : prev))
    }
  }, [])

  const compiledTable = useMemo(
    () =>
      compileBarTable(
        {
          edge,
          preset,
          behavior,
          flow,
          chrome,
          fill,
          border,
          shadow,
          edgeOffset,
          density,
          itemDisplay,
          visibility,
          railMode,
          scrollBehavior,
          keyboardBehavior,
        } as UntypedBarAxisConfigInput,
        responsiveConfig,
      ),
    [
      behavior,
      border,
      chrome,
      density,
      edge,
      edgeOffset,
      fill,
      flow,
      itemDisplay,
      keyboardBehavior,
      preset,
      railMode,
      responsiveConfig,
      scrollBehavior,
      shadow,
      visibility,
    ],
  )

  const tier = useCompiledBreakpointValue(compiledTable)
  const isWindowContainer = isWindowScrollContainer(container)
  const isCustomScrollContainer = !isWindowContainer
  const safeArea = useMemo(
    () => resolveBarSafeArea(safeAreaProp, isWindowContainer),
    [isWindowContainer, safeAreaProp],
  )

  const [baseLockController] = useState(() =>
    createBarRetractionLockController(),
  )
  const contextLocked = useSyncExternalStore(
    baseLockController.subscribe,
    baseLockController.getSnapshot,
    baseLockController.getServerSnapshot,
  )

  const navbarElementRef = useRef<HTMLElement | null>(null)
  const setNavbarElement = useCallback((element: HTMLElement | null) => {
    navbarElementRef.current = element
  }, [])

  const accessoryElementsRef = useRef<Set<HTMLElement>>(new Set())
  const registerAccessoryElement = useCallback((element: HTMLElement) => {
    accessoryElementsRef.current.add(element)
    return () => {
      accessoryElementsRef.current.delete(element)
    }
  }, [])

  const focusGuard = useBarFocusGuard(navbarElementRef)

  const positionMethod: BarPositionMethod =
    tier.behavior === "static" ? "absolute" : "fixed"
  const insideNavigationLandmark = landmark === "navigation"

  const barLockController = useMemo<BarRetractionLockController>(
    () =>
      Object.freeze({
        ...baseLockController,
        positionMethod,
        popupSide: tier.popupSide,
        orientation: tier.orientation,
        insideNavigationLandmark,
      }),
    [
      baseLockController,
      insideNavigationLandmark,
      positionMethod,
      tier.orientation,
      tier.popupSide,
    ],
  )

  const effectiveLocked =
    Boolean(retractionLocked) || contextLocked || focusGuard.hasFocusWithin

  const effectiveCssVars = useMemo<ScrollCssVarsConfig | undefined>(() => {
    if (!scrollCssVars) {
      return undefined
    }
    if (scrollCssVars === true) {
      return {
        element: navbarElementRef,
        prefix: "navbar-scroll",
      }
    }
    return {
      element: scrollCssVars.element ?? navbarElementRef,
      prefix: scrollCssVars.prefix ?? "navbar-scroll",
      writeY: scrollCssVars.writeY,
      writeProgress: scrollCssVars.writeProgress,
    }
  }, [scrollCssVars])

  const effectiveMinimizeConfig = useMemo<ScrollRetractConfig>(
    () =>
      minimize === undefined
        ? DEFAULT_MINIMIZE_SCROLL_CONFIG
        : {
            threshold: minimize.threshold ?? 64,
            revealAtTop: minimize.revealAtTop ?? 32,
            hideDelta: minimize.hideDelta ?? 16,
            showDelta: minimize.showDelta ?? 10,
            minVelocity: minimize.minVelocity ?? 0,
            showOnScrollUp: minimize.showOnScrollUp ?? true,
          },
    [minimize],
  )

  const [manualRevealState, setManualRevealState] = useState<{
    readonly active: boolean
    readonly signature: string
  }>({ active: false, signature: "" })

  const scrollSnapshotRef = useRef<{
    readonly reveal: () => void
    readonly retract: () => void
  } | null>(null)
  const scrollSignatureRef = useRef("")

  const revealAction = useCallback(() => {
    scrollSnapshotRef.current?.reveal()
    setManualRevealState({
      active: true,
      signature: scrollSignatureRef.current,
    })
  }, [])

  const retractAction = useCallback(() => {
    setManualRevealState({
      active: false,
      signature: scrollSignatureRef.current,
    })
    scrollSnapshotRef.current?.retract()
  }, [])

  const toggleable = tier.behavior === "toggleable"
  const toggleableController = useNavbarToggleableController({
    barId,
    toggleable,
    open: openProp,
    defaultOpen,
    onOpenChange,
    onOpenChangeComplete,
    handle,
    shortcut,
    closeOnEscape,
    focusOnOpen,
    retractionLocked: Boolean(retractionLocked),
    isChildOverlayLocked: baseLockController.isLocked,
    focusGuard,
    navbarElementRef,
    accessoryElementsRef,
    revealAction,
    retractAction,
  })
  const { effectiveOpen } = toggleableController

  const effectiveRetract: boolean | ScrollRetractConfig =
    tier.behavior === "retractable"
      ? (retract ?? true)
      : tier.behavior === "minimizable"
        ? effectiveMinimizeConfig
        : toggleable && effectiveOpen
          ? tier.scrollBehavior === "retractable"
            ? (retract ?? true)
            : tier.scrollBehavior === "minimizable"
              ? effectiveMinimizeConfig
              : false
          : false
  const effectiveTrackDirection =
    Boolean(trackDirection) ||
    tier.tierUsesDirection ||
    manualRevealState.active

  const scrollSnapshot = useScrollState<TThresholds, TLandmarks>({
    container,
    threshold: scrollThreshold,
    thresholds,
    landmarks,
    trackDirection: effectiveTrackDirection,
    directionDeadband,
    retract: effectiveRetract,
    locked: effectiveLocked,
    range,
    cssVars: effectiveCssVars,
    onProgress: onScrollProgress,
  })

  useIsomorphicLayoutEffect(() => {
    scrollSnapshotRef.current = scrollSnapshot
  }, [scrollSnapshot])

  const scrollSignature = getScrollSignature(
    scrollSnapshot.scrolled,
    scrollSnapshot.direction,
    scrollSnapshot.activeLandmark,
    scrollSnapshot.passedLandmarks,
    scrollSnapshot.thresholds,
  )

  // Transient manual reveal override clears automatically on the next discrete
  // scroll, direction, threshold, or landmark transition (and activates on
  // `open: false -> true` so reopened toggleable bars never start retracted/minimized).
  let manualRevealActive = manualRevealState.active
  if (toggleableController.reopenedInRender) {
    manualRevealActive = true
    setManualRevealState({ active: true, signature: scrollSignature })
  } else if (
    manualRevealState.active &&
    manualRevealState.signature !== scrollSignature
  ) {
    manualRevealActive = false
    setManualRevealState({ active: false, signature: scrollSignature })
  }

  useIsomorphicLayoutEffect(() => {
    scrollSignatureRef.current = scrollSignature
  }, [scrollSignature])

  const visualAxes = useMemo(
    () =>
      resolveBarVisualAxes(tier, {
        scrolled: scrollSnapshot.scrolled,
        direction: scrollSnapshot.direction,
        thresholds: scrollSnapshot.thresholds,
        passedLandmarks: scrollSnapshot.passedLandmarks,
      }),
    [
      tier,
      scrollSnapshot.scrolled,
      scrollSnapshot.direction,
      scrollSnapshot.thresholds,
      scrollSnapshot.passedLandmarks,
    ],
  )

  const keyboardHidden = useBarKeyboardBehavior({
    keyboardBehavior: tier.edge === "bottom" ? tier.keyboardBehavior : "none",
    navbarElementRef,
    accessoryElementsRef,
  })

  const isRetractableActive =
    tier.behavior === "retractable" ||
    (toggleable && effectiveOpen && tier.scrollBehavior === "retractable")
  const isMinimizableActive =
    tier.behavior === "minimizable" ||
    (toggleable && effectiveOpen && tier.scrollBehavior === "minimizable")

  let rawRetracted = false
  if (effectiveOpen) {
    if (visualAxes.visibility === "retracted") {
      rawRetracted = !manualRevealActive
    } else if (visualAxes.visibility === "auto") {
      rawRetracted = isRetractableActive && scrollSnapshot.retracted
    }
  }

  let rawMinimized = false
  if (effectiveOpen && tier.edge === "bottom") {
    if (visualAxes.visibility === "minimized") {
      rawMinimized = !manualRevealActive
    } else if (visualAxes.visibility === "auto") {
      rawMinimized = isMinimizableActive && scrollSnapshot.retracted
    }
  }

  const retracted = rawRetracted && !effectiveLocked
  const effectivelyHidden = !effectiveOpen || retracted || keyboardHidden
  const minimized = !effectivelyHidden && rawMinimized && !effectiveLocked

  useNavbarOpenCompleteFallback(
    effectiveOpen,
    effectivelyHidden,
    toggleableController.flushOpenCompleteIfUnchanged,
  )

  const ownEdgeOffset = getBarEdgeOffsetToken({
    edge: tier.edge,
    behavior: tier.behavior,
    open: effectiveOpen,
    trackDensity: tier.trackDensity,
    railMode: tier.railMode,
    maxScrollEdgeOffset: tier.maxScrollEdgeOffset,
    safeArea: safeArea[tier.edge],
  })

  useEffect(() => {
    if (ownEdgeOffset === "0px") {
      return
    }
    if (isWindowContainer) {
      if (!syncDocumentScrollPadding || typeof document === "undefined") {
        return
      }
      return syncElementScrollPadding(
        document.documentElement,
        tier.edge,
        ownEdgeOffset,
      )
    }
    const customContainerEl = resolveCustomScrollContainerElement(container)
    if (
      customContainerEl === null ||
      customContainerEl.getAttribute("data-slot") === "navbar-inset"
    ) {
      return
    }
    return syncElementScrollPadding(customContainerEl, tier.edge, ownEdgeOffset)
  }, [
    container,
    isWindowContainer,
    ownEdgeOffset,
    syncDocumentScrollPadding,
    tier.edge,
  ])

  const mergedOffsets = useMemo<Readonly<Record<EdgeDirection, string>>>(() => {
    const base: Record<EdgeDirection, string> = {
      top: parentLayout?.offsets.top ?? "0px",
      bottom: parentLayout?.offsets.bottom ?? "0px",
      left: parentLayout?.offsets.left ?? "0px",
      right: parentLayout?.offsets.right ?? "0px",
    }
    base[tier.edge] = addCssOffsetValues(base[tier.edge], ownEdgeOffset)
    return Object.freeze(base)
  }, [parentLayout?.offsets, tier.edge, ownEdgeOffset])

  const parentSameEdgeOffset =
    parentLayout !== null && parentLayout.offsets[tier.edge] !== "0px"
      ? parentLayout.offsets[tier.edge]
      : undefined

  const parentTopOffset =
    parentLayout !== null && parentLayout.offsets.top !== "0px"
      ? parentLayout.offsets.top
      : undefined

  const layoutValue = useMemo<NavbarLayoutContextValue>(
    () =>
      Object.freeze({
        edge: tier.edge,
        orientation: tier.orientation,
        popupSide: tier.popupSide,
        behavior: tier.behavior,
        flow: tier.flow,
        keyboardBehavior: tier.keyboardBehavior,
        landmark,
        railMode: tier.railMode,
        container,
        isCustomScrollContainer,
        trackDensity: tier.trackDensity,
        maxScrollEdgeOffset: tier.maxScrollEdgeOffset,
        safeArea,
        barId,
        offsets: mergedOffsets,
        parentSameEdgeOffset,
        parentTopOffset,
      }),
    [
      barId,
      container,
      isCustomScrollContainer,
      landmark,
      mergedOffsets,
      parentSameEdgeOffset,
      parentTopOffset,
      safeArea,
      tier.behavior,
      tier.edge,
      tier.flow,
      tier.keyboardBehavior,
      tier.maxScrollEdgeOffset,
      tier.orientation,
      tier.popupSide,
      tier.railMode,
      tier.trackDensity,
    ],
  )

  const disclosureValue = useMemo<NavbarDisclosureContextValue>(
    () => Object.freeze({ open: effectiveOpen, toggleable }),
    [effectiveOpen, toggleable],
  )

  const {
    openAction,
    closeAction,
    toggleAction,
    setOpenAction,
    dispatchTriggerPress,
    dispatchClosePress,
    registerContentMount,
    notifyContentHidingSettled,
  } = toggleableController

  const actionsValue = useMemo<NavbarActionsContextValue>(
    () => ({
      open: openAction,
      close: closeAction,
      toggle: toggleAction,
      setOpen: setOpenAction,
      reveal: revealAction,
      retract: retractAction,
      expand: revealAction,
      minimize: retractAction,
    }),
    [
      closeAction,
      openAction,
      retractAction,
      revealAction,
      setOpenAction,
      toggleAction,
    ],
  )

  const scrollValue = useMemo<
    NavbarScrollContextValue<TThresholds, TLandmarks>
  >(
    () =>
      Object.freeze({
        preset: tier.preset,
        scrolled: scrollSnapshot.scrolled,
        retracted,
        minimized,
        hidden: effectivelyHidden,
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
        edgeOffset: visualAxes.edgeOffset,
        density: visualAxes.density,
        itemDisplay: visualAxes.itemDisplay,
        visibility: visualAxes.visibility,
      }),
    [
      effectiveLocked,
      effectivelyHidden,
      minimized,
      retracted,
      scrollSnapshot,
      tier.preset,
      visualAxes,
    ],
  )

  const runtimeValue = useMemo<NavbarRuntimeContextValue>(
    () => ({
      tierUsesGlass: tier.tierUsesGlass,
      barLockController,
      focusGuard,
      navbarElementRef,
      setNavbarElement,
      accessoryElementsRef,
      registerAccessoryElement,
      dispatchTriggerPress,
      dispatchClosePress,
      registerContentMount,
      notifyContentHidingSettled,
      registerBarId,
    }),
    [
      barLockController,
      dispatchClosePress,
      dispatchTriggerPress,
      focusGuard,
      notifyContentHidingSettled,
      registerAccessoryElement,
      registerBarId,
      registerContentMount,
      setNavbarElement,
      tier.tierUsesGlass,
    ],
  )

  return (
    <NavbarRuntimeContext value={runtimeValue}>
      <NavbarLayoutContext value={layoutValue}>
        <NavbarDisclosureContext value={disclosureValue}>
          <NavbarActionsContext value={actionsValue}>
            <NavbarScrollContext
              value={scrollValue as NavbarScrollContextValue}
            >
              <NavbarMinimizedContext value={minimized}>
                {children}
              </NavbarMinimizedContext>
            </NavbarScrollContext>
          </NavbarActionsContext>
        </NavbarDisclosureContext>
      </NavbarLayoutContext>
    </NavbarRuntimeContext>
  )
}

export type NavbarState = {
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly preset: BarPreset
  readonly behavior: BarBehavior
  readonly flow: BarFlow
  readonly keyboardBehavior: BarKeyboardBehavior | undefined
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly edgeOffset: BarEdgeOffset
  readonly density: BarDensity | undefined
  readonly itemDisplay: BarItemDisplay
  readonly railMode: BarRailMode | undefined
  readonly visibility: BarVisibility
  readonly landmark: string | null
  readonly open: boolean
  readonly scrolled: boolean
  readonly retracted: boolean
  readonly minimized: boolean
  readonly hidden: boolean
  readonly locked: boolean
}

const NAVBAR_CONTENT_STATE_MAPPING = {
  edge: (value: EdgeDirection) => ({ "data-edge": value }),
  orientation: (value: BarOrientation) => ({ "data-orientation": value }),
  chrome: (value: BarChrome) => ({ "data-chrome": value }),
  fill: (value: BarFill) => ({ "data-fill": value }),
  border: (value: BarBorder) => ({ "data-border": value }),
  shadow: (value: BarShadow) => ({ "data-shadow": value }),
  edgeOffset: (value: BarEdgeOffset) => ({ "data-edge-offset": value }),
  density: (value: BarDensity | undefined) =>
    value !== undefined ? { "data-density": value } : null,
  itemDisplay: (value: BarItemDisplay) => ({ "data-item-display": value }),
  railMode: (value: BarRailMode | undefined) =>
    value !== undefined ? { "data-rail-mode": value } : null,
  scrolled: (value: boolean) => (value ? { "data-scrolled": "" } : null),
  retracted: (value: boolean) => (value ? { "data-retracted": "" } : null),
  minimized: (value: boolean) => (value ? { "data-minimized": "" } : null),
  hidden: (value: boolean) => (value ? { "data-hidden": "" } : null),
}

const NAVBAR_STATE_MAPPING = {
  ...NAVBAR_CONTENT_STATE_MAPPING,
  preset: (value: BarPreset) => ({ "data-preset": value }),
  behavior: (value: BarBehavior) => ({ "data-behavior": value }),
  flow: (value: BarFlow) => ({ "data-flow": value }),
  keyboardBehavior: (value: BarKeyboardBehavior | undefined) =>
    value !== undefined ? { "data-keyboard-behavior": value } : null,
  visibility: (value: BarVisibility) => ({ "data-visibility": value }),
  landmark: (value: string | null) =>
    value !== null ? { "data-landmark": value } : null,
  open: () => null,
  locked: (value: boolean) => (value ? { "data-locked": "" } : null),
}

export type NavbarDomProps = useRender.ComponentProps<"nav", NavbarState>

export type NavbarProps<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
  TEdge extends BarBreakpointValue<EdgeDirection, TBreakpoint> | undefined =
    undefined,
  TPreset extends BarBreakpointValue<BarPreset, TBreakpoint> | undefined =
    undefined,
  TFlow extends BarBreakpointValue<BarFlow, TBreakpoint> | undefined =
    undefined,
  TBehavior extends BarBreakpointValue<BarBehavior, TBreakpoint> | undefined =
    undefined,
> = NavbarConfigProps<
  TBreakpoint,
  TThresholds,
  TLandmarks,
  TEdge,
  TPreset,
  TFlow,
  TBehavior
> &
  Omit<
    NavbarDomProps,
    keyof NavbarConfigProps<
      TBreakpoint,
      TThresholds,
      TLandmarks,
      TEdge,
      TPreset,
      TFlow,
      TBehavior
    >
  >

function NavbarLandmarkShell({
  id,
  tabIndex,
  className,
  style,
  render,
  ref,
  onPointerDownCapture,
  onKeyDownCapture,
  onFocus,
  onBlur,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  children,
  ...props
}: NavbarDomProps) {
  const layout = useNavbarLayout()
  const disclosure = useNavbarDisclosure()
  const scroll = useNavbarScroll()
  const runtime = useNavbarRuntime()
  const inNavbarLayout = use(NavbarLayoutScopeContext)
  const { focusGuard, registerBarId } = runtime
  const { clearFocusWithin } = focusGuard
  const explicitId = id !== undefined && id.length > 0 ? id : undefined

  useIsomorphicLayoutEffect(() => {
    if (explicitId === undefined) {
      return
    }
    return registerBarId(explicitId)
  }, [explicitId, registerBarId])

  if (isDevEnvironment() && layout.landmark === "navigation") {
    if (
      (ariaLabel === undefined || ariaLabel.trim().length === 0) &&
      (ariaLabelledBy === undefined || ariaLabelledBy.trim().length === 0)
    ) {
      warnMissingNavigationLandmarkName()
    } else if (ariaLabel !== undefined) {
      warnRedundantNavigationLabel("Navbar", ariaLabel)
    }
  }

  useEffect(() => {
    return () => {
      clearFocusWithin()
    }
  }, [clearFocusWithin])

  const handlePointerDownCapture = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      focusGuard.onPointerDownCapture()
      onPointerDownCapture?.(event)
    },
    [focusGuard, onPointerDownCapture],
  )

  const handleKeyDownCapture = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      focusGuard.onKeyDownCapture()
      onKeyDownCapture?.(event)
    },
    [focusGuard, onKeyDownCapture],
  )

  const handleFocus = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      focusGuard.onFocus(event)
      onFocus?.(event)
    },
    [focusGuard, onFocus],
  )

  const handleBlur = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      focusGuard.onBlur(event)
      onBlur?.(event)
    },
    [focusGuard, onBlur],
  )

  const state = useMemo<NavbarState>(
    () => ({
      edge: layout.edge,
      orientation: layout.orientation,
      preset: scroll.preset,
      behavior: layout.behavior,
      flow: layout.flow,
      keyboardBehavior:
        layout.edge === "bottom" ? layout.keyboardBehavior : undefined,
      chrome: scroll.chrome,
      fill: scroll.fill,
      border: scroll.border,
      shadow: scroll.shadow,
      edgeOffset: scroll.edgeOffset,
      density: scroll.density,
      itemDisplay: scroll.itemDisplay,
      railMode: layout.railMode,
      visibility: scroll.visibility,
      landmark: scroll.activeLandmark,
      open: disclosure.open,
      scrolled: scroll.scrolled,
      retracted: scroll.retracted,
      minimized: scroll.minimized,
      hidden: scroll.hidden,
      locked: scroll.locked,
    }),
    [disclosure.open, layout, scroll],
  )

  const { navbarElementRef } = runtime

  useEffect(() => {
    const navEl = navbarElementRef.current
    if (!layout.isCustomScrollContainer || navEl === null) {
      return
    }
    const containerEl = resolveCustomScrollContainerElement(layout.container)
    if (containerEl === null) {
      return
    }
    const syncHeight = () => {
      navEl.style.setProperty(
        "--navbar-scrollport-height",
        `${containerEl.clientHeight}px`,
      )
    }
    syncHeight()
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(syncHeight)
        : null
    observer?.observe(containerEl)
    return () => {
      observer?.disconnect()
      navEl.style.removeProperty("--navbar-scrollport-height")
    }
  }, [layout.container, layout.isCustomScrollContainer, navbarElementRef])

  const mergedStyle = useMemo<CSSProperties>(
    () => ({
      ...getNavbarTrackTokenStyle(layout, inNavbarLayout),
      ...style,
    }),
    [inNavbarLayout, layout, style],
  )

  const defaultTagName: "nav" | "header" | "div" =
    layout.landmark === "navigation"
      ? "nav"
      : layout.landmark === "banner"
        ? "header"
        : "div"

  const refs =
    ref !== undefined
      ? [runtime.setNavbarElement, ref]
      : runtime.setNavbarElement

  // Outer landmark track stays free of transform, backdrop-filter, will-change,
  // contain, and `hidden` so inline track dimensions keep 0 CLS and nested
  // Base UI portals never suffer containing-block or Backdrop Root bugs.
  return useRender<NavbarState, HTMLElement>({
    defaultTagName,
    render,
    ref: refs,
    state,
    stateAttributesMapping: NAVBAR_STATE_MAPPING,
    props: {
      id: explicitId ?? layout.barId,
      "data-slot": "navbar",
      tabIndex: tabIndex ?? (disclosure.toggleable ? -1 : undefined),
      inert: scroll.hidden ? true : undefined,
      ...(disclosure.toggleable
        ? disclosure.open
          ? { "data-open": "" }
          : { "data-closed": "" }
        : {}),
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
      className: cn(
        "group/navbar pointer-events-none z-40 outline-none",
        getNavbarTrackLayoutClasses(
          layout,
          scroll.chrome,
          scroll.minimized,
          inNavbarLayout,
        ),
        NAVBAR_BASE_TOKEN_CLASSES,
        getNavbarSafeAreaTokenClasses(layout.safeArea),
        NAVBAR_RAIL_TOKEN_CLASSES,
        NAVBAR_DENSITY_TOKEN_CLASSES,
        NAVBAR_ITEM_DISPLAY_CLASSES,
        className,
      ),
      style: mergedStyle,
      ...props,
      onPointerDownCapture: handlePointerDownCapture,
      onKeyDownCapture: handleKeyDownCapture,
      onFocus: handleFocus,
      onBlur: handleBlur,
      children: (
        <BarRetractionLockContext value={runtime.barLockController}>
          {children}
        </BarRetractionLockContext>
      ),
    },
  })
}

/**
 * Outer 4-edge navigation bar landmark track (`z-40`, `pointer-events-none`,
 * free of `transform`/`backdrop-filter`/`will-change`/`contain`). Automatically
 * wraps itself in `<NavbarProvider>` when rendered standalone and provides
 * `BarRetractionLockContext` exclusively to its own subtree.
 */
export function Navbar<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
  TEdge extends BarBreakpointValue<EdgeDirection, TBreakpoint> | undefined =
    undefined,
  TPreset extends BarBreakpointValue<BarPreset, TBreakpoint> | undefined =
    undefined,
  TFlow extends BarBreakpointValue<BarFlow, TBreakpoint> | undefined =
    undefined,
  TBehavior extends BarBreakpointValue<BarBehavior, TBreakpoint> | undefined =
    undefined,
>({
  edge,
  preset,
  behavior,
  flow,
  chrome,
  fill,
  border,
  shadow,
  edgeOffset,
  density,
  itemDisplay,
  visibility,
  railMode,
  scrollBehavior,
  keyboardBehavior,
  landmark,
  container,
  scrollThreshold,
  thresholds,
  landmarks,
  trackDirection,
  directionDeadband,
  retract,
  minimize,
  retractionLocked,
  range,
  scrollCssVars,
  onScrollProgress,
  safeArea,
  syncDocumentScrollPadding,
  handle,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  shortcut,
  closeOnEscape,
  focusOnOpen,
  ...domProps
}: NavbarProps<
  TBreakpoint,
  TThresholds,
  TLandmarks,
  TEdge,
  TPreset,
  TFlow,
  TBehavior
>) {
  const existingLayout = use(NavbarLayoutContext)
  const configProps = {
    edge,
    preset,
    behavior,
    flow,
    chrome,
    fill,
    border,
    shadow,
    edgeOffset,
    density,
    itemDisplay,
    visibility,
    railMode,
    scrollBehavior,
    keyboardBehavior,
    landmark,
    container,
    scrollThreshold,
    thresholds,
    landmarks,
    trackDirection,
    directionDeadband,
    retract,
    minimize,
    retractionLocked,
    range,
    scrollCssVars,
    onScrollProgress,
    safeArea,
    syncDocumentScrollPadding,
    handle,
    open,
    defaultOpen,
    onOpenChange,
    onOpenChangeComplete,
    shortcut,
    closeOnEscape,
    focusOnOpen,
  }

  if (existingLayout !== null) {
    if (isDevEnvironment()) {
      const ignored = Object.entries(configProps)
        .filter(([, value]) => value !== undefined)
        .map(([name]) => name)
      warnIgnoredNestedConfigProps(ignored)
    }
    return <NavbarLandmarkShell {...domProps} />
  }

  return (
    <NavbarProvider
      id={domProps.id}
      {...(configProps as unknown as NavbarProviderProps<
        string,
        string,
        string,
        BarBreakpointValue<EdgeDirection, string>,
        BarBreakpointValue<BarPreset, string>,
        BarBreakpointValue<BarFlow, string>,
        BarBreakpointValue<BarBehavior, string>
      >)}
    >
      <NavbarLandmarkShell {...domProps} />
    </NavbarProvider>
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
      const shouldIntercept =
        wasMinimizedOnPointerDownRef.current || scroll.minimized
      wasMinimizedOnPointerDownRef.current = false
      if (shouldIntercept) {
        event.preventDefault()
        event.stopPropagation()
        actions.expand()
        onClickCapture?.(event)
        return
      }
      onClickCapture?.(event)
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
      "row-start-2 col-start-2 mx-auto flex shrink-0 items-center justify-between gap-(--navbar-gap,calc(var(--spacing)*2))",
      scroll.minimized ? "w-auto" : "w-full",
      HORIZONTAL_CHROME_WIDTH_CLASS[effectiveChrome],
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
    ? "motion-safe:transition-[max-width,border-radius,height,transform] motion-safe:duration-300 motion-safe:ease-out motion-reduce:transition-none group-data-[keyboard-open]/navbar:transition-none"
    : "motion-safe:transition-[width,max-height,border-radius,transform] motion-safe:duration-300 motion-safe:ease-out motion-reduce:transition-none"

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

  return useRender<NavbarContentState, HTMLDivElement>({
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
        <NavbarContentScopeContext value={true}>
          <div
            data-slot="navbar-backdrop"
            aria-hidden="true"
            className={backdrop.backdropClassName}
          />
          {backdrop.hasFrameDecoration ? (
            <div aria-hidden="true" className={backdrop.frameClassName} />
          ) : null}
          {children}
        </NavbarContentScopeContext>
      ),
    },
  })
}
