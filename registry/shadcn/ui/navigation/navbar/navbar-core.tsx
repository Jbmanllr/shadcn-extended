"use client"

import {
  createContext,
  use,
  useEffect,
  useRef,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  getNavbarSafeAreaTokenClasses,
  getNavbarTrackLayoutClasses,
} from "@/components/ui/shadcn-extended/navbar-backdrop"
import {
  getBarTrackSize,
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
  type BarOrientation,
  type BarPreset,
  type BarRailMode,
  type BarShadow,
  type BarVisibility,
  type UntypedBarAxisConfigInput,
} from "@/lib/bar-axis-engine"
import { BarRetractionLockContext } from "@/lib/bar-retraction-lock-context"
import {
  getRenderElementId,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import type { Breakpoint, EdgeDirection } from "@/lib/responsive-config"
import { isDevEnvironment, warnDevOnce } from "@/lib/responsive-engine"
import {
  useBarRuntime,
  type BarActions,
  type BarDisclosureSnapshot,
  type BarLayoutSnapshot,
  type BarNavStateSnapshot,
  type BarRuntimeConfigOptions,
  type BarRuntimeInternals,
  type BarScrollCssVarsOption,
  type BarScrollSnapshot,
} from "@/hooks/use-bar-runtime"
import {
  isWindowScrollContainer,
  resolveScrollContainer,
  type ScrollContainerInput,
} from "@/hooks/use-scroll-state"

export type NavbarScrollCssVarsOption = BarScrollCssVarsOption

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
>
  extends
    BarAxisConfigInput<
      TBreakpoint,
      TThresholds,
      TLandmarks,
      TEdge,
      TPreset,
      TFlow,
      TBehavior
    >,
    BarRuntimeConfigOptions<TThresholds, TLandmarks> {}

export type NavbarLayoutContextValue = BarLayoutSnapshot
export type NavbarDisclosureContextValue = BarDisclosureSnapshot
export type NavbarActionsContextValue = BarActions
export type NavbarScrollContextValue<
  TThresholds extends string = string,
  TLandmarks extends string = string,
> = BarScrollSnapshot<TThresholds, TLandmarks>
export type NavbarNavStateContextValue = BarNavStateSnapshot
type NavbarRuntimeContextValue = BarRuntimeInternals

const NavbarLayoutContext = createContext<NavbarLayoutContextValue | null>(null)
const NavbarDisclosureContext =
  createContext<NavbarDisclosureContextValue | null>(null)
const NavbarActionsContext = createContext<NavbarActionsContextValue | null>(
  null,
)
const NavbarScrollContext = createContext<NavbarScrollContextValue | null>(null)
const NavbarNavStateContext = createContext<NavbarNavStateContextValue | null>(
  null,
)
const NavbarRuntimeContext = createContext<NavbarRuntimeContextValue | null>(
  null,
)

export const NavbarLayoutScopeContext = createContext<boolean>(false)
export const NavbarInsetScopeContext = createContext<boolean>(false)
export const NavbarContentScopeContext = createContext<boolean>(false)
export const NavbarMinimizedContext = createContext<boolean>(false)
export const NavbarHideLabelInCollapsedRailContext =
  createContext<boolean>(false)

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

export function useNavbarNavState(): NavbarNavStateContextValue {
  const navState = use(NavbarNavStateContext)
  if (navState === null) {
    throw new Error(
      "NavbarNav must be used within <NavbarProvider> or <Navbar>.",
    )
  }
  return navState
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

export type NavbarMinimizeBehavior = "auto" | "keep" | "hide"

// Chrome/Edge 129+ & Safari 26+ (@supports interpolate-size: allow-keywords) hide via
// `display: none` while NavbarContent smoothly interpolates `w-full` <-> `w-fit`.
// Firefox & older Safari (@supports not) collapse bottom minimizable slots via pure-CSS 2B
// (`max-w-0 opacity-0 invisible`), scoped strictly to `edge="bottom"` so top bars and vertical
// rails are never clamped by the fallback `max-w` token.
export const MINIMIZED_SLOT_HIDE_CLASSES =
  "data-[minimized]:hidden group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:max-w-(--navbar-slot-max-width,24rem) group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:transition-[max-width,opacity,visibility,padding,margin] group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:duration-300 group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:ease-out group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:motion-reduce:transition-none not-supports-[interpolate-size:allow-keywords]:data-[minimized]:flex not-supports-[interpolate-size:allow-keywords]:data-[minimized]:max-w-0 not-supports-[interpolate-size:allow-keywords]:data-[minimized]:opacity-0 not-supports-[interpolate-size:allow-keywords]:data-[minimized]:invisible not-supports-[interpolate-size:allow-keywords]:data-[minimized]:overflow-hidden not-supports-[interpolate-size:allow-keywords]:data-[minimized]:pointer-events-none not-supports-[interpolate-size:allow-keywords]:data-[minimized]:m-0 not-supports-[interpolate-size:allow-keywords]:data-[minimized]:p-0"

export function useOptionalNavbarRuntime(): NavbarRuntimeContextValue | null {
  return use(NavbarRuntimeContext)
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
  const resolved = resolveScrollContainer(container)
  if (resolved === null || isWindowScrollContainer(resolved)) {
    return null
  }
  return resolved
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

const NAVBAR_CONFIG_PROP_KEY_MAP = {
  edge: true,
  preset: true,
  behavior: true,
  flow: true,
  chrome: true,
  fill: true,
  border: true,
  shadow: true,
  edgeOffset: true,
  density: true,
  itemDisplay: true,
  visibility: true,
  railMode: true,
  scrollBehavior: true,
  keyboardBehavior: true,
  landmark: true,
  container: true,
  scrollThreshold: true,
  thresholds: true,
  landmarks: true,
  trackDirection: true,
  directionDeadband: true,
  retract: true,
  minimize: true,
  retractionLocked: true,
  range: true,
  scrollCssVars: true,
  onScrollProgress: true,
  safeArea: true,
  syncDocumentScrollPadding: true,
  handle: true,
  open: true,
  defaultOpen: true,
  onOpenChange: true,
  onOpenChangeComplete: true,
  shortcut: true,
  closeOnEscape: true,
  focusOnOpen: true,
} as const satisfies Record<
  keyof NavbarConfigProps | keyof NavbarProviderConfigProps,
  true
>

const NAVBAR_CONFIG_PROP_KEYS = Object.keys(
  NAVBAR_CONFIG_PROP_KEY_MAP,
) as readonly (keyof typeof NAVBAR_CONFIG_PROP_KEY_MAP)[]

interface SplitNavbarPropsResult {
  readonly configProps: Partial<NavbarProviderConfigProps>
  readonly domProps: NavbarDomProps
  readonly ignoredConfigKey: string
}

function splitNavbarProps(
  props: Readonly<Record<string, unknown>>,
  collectIgnoredKey: boolean,
): SplitNavbarPropsResult {
  const configProps: Record<string, unknown> = {}
  const domProps: Record<string, unknown> = {}
  let hasIgnoredConfig = false

  for (const key of Object.keys(props)) {
    const value = props[key]
    if (Object.hasOwn(NAVBAR_CONFIG_PROP_KEY_MAP, key)) {
      configProps[key] = value
      if (collectIgnoredKey && value !== undefined) {
        hasIgnoredConfig = true
      }
    } else {
      domProps[key] = value
    }
  }

  let ignoredConfigKey = ""
  if (hasIgnoredConfig) {
    for (const name of NAVBAR_CONFIG_PROP_KEYS) {
      if (configProps[name] !== undefined) {
        ignoredConfigKey =
          ignoredConfigKey.length === 0 ? name : `${ignoredConfigKey},${name}`
      }
    }
  }

  return {
    configProps: configProps as Partial<NavbarProviderConfigProps>,
    domProps: domProps as NavbarDomProps,
    ignoredConfigKey,
  }
}

function warnIgnoredNestedConfigProps(ignoredKey: string): void {
  if (ignoredKey.length === 0) {
    return
  }
  warnDevOnce(
    warnedIgnoredNavbarProps,
    ignoredKey,
    `[shadcn-extended] <Navbar> ignored config prop(s) (${ignoredKey.replaceAll(",", ", ")}) because it is rendered inside <NavbarProvider>. Pass configuration props on <NavbarProvider> instead.`,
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

type NavbarProviderConfigProps = UntypedBarAxisConfigInput &
  BarRuntimeConfigOptions

type NavbarProviderCoreProps = NavbarProviderConfigProps & {
  readonly id?: string | undefined
  readonly children?: ReactNode | undefined
}

function NavbarProviderCore({ children, ...options }: NavbarProviderCoreProps) {
  const parentLayout = use(NavbarLayoutContext)
  const { layout, disclosure, actions, scroll, navState, runtime } =
    useBarRuntime({
      ...options,
      parentOffsets: parentLayout?.offsets,
    })

  return (
    <NavbarRuntimeContext value={runtime}>
      <NavbarLayoutContext value={layout}>
        <NavbarDisclosureContext value={disclosure}>
          <NavbarActionsContext value={actions}>
            <NavbarScrollContext value={scroll}>
              <NavbarNavStateContext value={navState}>
                <NavbarMinimizedContext value={scroll.minimized}>
                  {children}
                </NavbarMinimizedContext>
              </NavbarNavStateContext>
            </NavbarScrollContext>
          </NavbarActionsContext>
        </NavbarDisclosureContext>
      </NavbarLayoutContext>
    </NavbarRuntimeContext>
  )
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
>(
  props: NavbarProviderProps<
    TBreakpoint,
    TThresholds,
    TLandmarks,
    TEdge,
    TPreset,
    TFlow,
    TBehavior
  >,
) {
  return <NavbarProviderCore {...(props as NavbarProviderCoreProps)} />
}

type NavbarContentState = {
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

export function getNavbarContentState(
  layout: NavbarLayoutContextValue,
  scroll: NavbarScrollContextValue,
): NavbarContentState {
  return {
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
  }
}

export type NavbarState = NavbarContentState & {
  readonly preset: BarPreset
  readonly behavior: BarBehavior
  readonly flow: BarFlow
  readonly keyboardBehavior: BarKeyboardBehavior | undefined
  readonly visibility: BarVisibility
  readonly landmark: string | null
  readonly open: boolean
  readonly locked: boolean
}

export const NAVBAR_CONTENT_STATE_MAPPING = {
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
  const {
    focusGuard,
    registerBarId,
    registerLandmarkMount,
    defaultBarId,
    navbarElementRef,
  } = runtime
  const explicitId = id !== undefined && id.length > 0 ? id : undefined

  const {
    fallbackId,
    syncedId,
    ref: syncedBarRef,
  } = useSyncedRenderElementId<HTMLElement>({
    render,
    id: explicitId,
    fallbackId: defaultBarId,
    ref,
  })
  const mergedBarRef = useMergedRefs<HTMLElement>(
    runtime.setNavbarElement,
    syncedBarRef,
  )

  useEffect(() => registerLandmarkMount(), [registerLandmarkMount])

  useIsomorphicLayoutEffect(() => {
    if (syncedId === defaultBarId) {
      return
    }
    return registerBarId(syncedId)
  }, [defaultBarId, registerBarId, syncedId])

  useEffect(() => {
    if (!isDevEnvironment() || layout.landmark !== "navigation") {
      return
    }
    const el = navbarElementRef.current
    const effectiveAriaLabel =
      ariaLabel ?? el?.getAttribute("aria-label") ?? undefined
    const effectiveAriaLabelledBy =
      ariaLabelledBy ?? el?.getAttribute("aria-labelledby") ?? undefined
    if (
      (effectiveAriaLabel === undefined ||
        effectiveAriaLabel.trim().length === 0) &&
      (effectiveAriaLabelledBy === undefined ||
        effectiveAriaLabelledBy.trim().length === 0)
    ) {
      warnMissingNavigationLandmarkName()
    } else if (effectiveAriaLabel !== undefined) {
      warnRedundantNavigationLabel("Navbar", effectiveAriaLabel)
    }
  }, [ariaLabel, ariaLabelledBy, layout.landmark, navbarElementRef, render])

  const handlePointerDownCapture = (event: PointerEvent<HTMLElement>) => {
    focusGuard.onPointerDownCapture()
    onPointerDownCapture?.(event)
  }

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLElement>) => {
    focusGuard.onKeyDownCapture()
    onKeyDownCapture?.(event)
  }

  const handleFocus = (event: FocusEvent<HTMLElement>) => {
    focusGuard.onFocus(event)
    onFocus?.(event)
  }

  const handleBlur = (event: FocusEvent<HTMLElement>) => {
    focusGuard.onBlur(event)
    onBlur?.(event)
  }

  const state: NavbarState = {
    ...getNavbarContentState(layout, scroll),
    preset: scroll.preset,
    behavior: layout.behavior,
    flow: layout.flow,
    keyboardBehavior:
      layout.edge === "bottom" ? layout.keyboardBehavior : undefined,
    visibility: scroll.visibility,
    landmark: scroll.activeLandmark,
    open: disclosure.open,
    locked: scroll.locked,
  }

  const scrollportSyncRef = useRef<{
    navEl: HTMLElement | null
    containerEl: HTMLElement | null
    cleanup: (() => void) | null
  }>({ navEl: null, containerEl: null, cleanup: null })

  // Sync `--navbar-scrollport-height` on custom scroll containers (supports late ref attachment).
  useEffect(() => {
    const navEl = navbarElementRef.current
    const containerEl =
      layout.isCustomScrollContainer && navEl !== null
        ? resolveCustomScrollContainerElement(layout.container)
        : null
    const current = scrollportSyncRef.current
    if (current.navEl === navEl && current.containerEl === containerEl) {
      return
    }
    if (current.cleanup !== null) {
      current.cleanup()
      current.cleanup = null
    }
    current.navEl = navEl
    current.containerEl = containerEl
    if (navEl === null || containerEl === null) {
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
    current.cleanup = () => {
      observer?.disconnect()
      navEl.style.removeProperty("--navbar-scrollport-height")
    }
  })

  useEffect(() => {
    const sync = scrollportSyncRef.current
    return () => {
      if (sync.cleanup !== null) {
        sync.cleanup()
        sync.cleanup = null
        sync.navEl = null
        sync.containerEl = null
      }
    }
  }, [])

  const mergedStyle: CSSProperties = {
    ...getNavbarTrackTokenStyle(layout, inNavbarLayout),
    ...style,
  }

  const defaultTagName: "nav" | "header" | "div" =
    layout.landmark === "navigation"
      ? "nav"
      : layout.landmark === "banner"
        ? "header"
        : "div"

  // Outer landmark track stays free of transform, backdrop-filter, will-change,
  // contain, and `hidden` so inline track dimensions keep 0 CLS and nested
  // Base UI portals never suffer containing-block or Backdrop Root bugs.
  // Wrap `BarRetractionLockContext` outside `useRender` (Base UI pattern) so
  // custom `render` props never strip context providers.
  const element = useRender<NavbarState, HTMLElement>({
    defaultTagName,
    render,
    ref: mergedBarRef,
    state,
    stateAttributesMapping: NAVBAR_STATE_MAPPING,
    props: {
      id: fallbackId,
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
        layout.orientation === "vertical" &&
          layout.flow === "overlay" &&
          scroll.chrome === "full" &&
          "grid-rows-[auto_minmax(0,1fr)_auto] content-stretch",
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
      children,
    },
  })

  return (
    <BarRetractionLockContext value={runtime.barLockController}>
      {element}
    </BarRetractionLockContext>
  )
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
>(
  props: NavbarProps<
    TBreakpoint,
    TThresholds,
    TLandmarks,
    TEdge,
    TPreset,
    TFlow,
    TBehavior
  >,
) {
  const existingLayout = use(NavbarLayoutContext)
  const insideInset = use(NavbarInsetScopeContext)
  const isNested = existingLayout !== null && !insideInset
  const { configProps, domProps, ignoredConfigKey } = splitNavbarProps(
    props as Readonly<Record<string, unknown>>,
    isDevEnvironment() && isNested,
  )

  useEffect(() => {
    if (!isDevEnvironment() || ignoredConfigKey.length === 0) {
      return
    }
    warnIgnoredNestedConfigProps(ignoredConfigKey)
  }, [ignoredConfigKey])

  // Only bind to an ambient `<NavbarProvider>` when directly paired with it
  // (not when rendered inside a parent bar's `<NavbarInset>`, where a
  // standalone `<Navbar>` is a second dual-bar instance that needs its own
  // nested `<NavbarProvider>` to merge `--navbar-offset-*` tokens).
  if (isNested) {
    return <NavbarLandmarkShell {...domProps} />
  }

  return (
    <NavbarProviderCore
      id={domProps.id ?? getRenderElementId(domProps.render)}
      {...configProps}
    >
      <NavbarLandmarkShell {...domProps} />
    </NavbarProviderCore>
  )
}
