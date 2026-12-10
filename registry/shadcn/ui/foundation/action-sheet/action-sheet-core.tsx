"use client"

import {
  createContext,
  createElement,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type ComponentType,
  type CSSProperties,
  type FocusEvent,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type {
  BaseUIEvent,
  ComponentRenderFn,
  HTMLProps,
} from "@base-ui/react/types"
import type { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import type { AdaptiveOverlayHandleLike } from "@/hooks/use-adaptive-overlay"
import { isEditableEventTarget, isRtlElement } from "@/lib/dom-utils"
import {
  isVerticalEdge,
  resolveEmptyStateClassName,
  type OverlayDrawerOptions,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySheetOptions,
  type OverlayShowCloseButton,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfacePrimitiveActions,
  type OverlaySurfaceRenderProp,
  type OverlaySurfaceTriggerHandleLike,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useRequiredContext,
  type TitleRegistryStore,
} from "@/lib/react-utils"
import {
  ResponsiveDefaultResponsiveContext,
  useResponsiveBreakpointConfig,
  useResponsiveDefaultEdge,
} from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  resolveSurfaceEdge,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveConfig,
  type ResponsiveInput,
} from "@/lib/responsive-engine"
import { isDevEnvironment, NOOP, warnDevOnce } from "@/lib/runtime-primitives"

export const NATIVE_MENU_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

export const DEFAULT_NATIVE_MENU_ITEM_CLASS = "any-pointer-coarse:min-h-11"

export const NATIVE_SHORTCUT_HIDE_CLASS = "[@media(any-hover:none)]:hidden"

export const MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

const warnedStandaloneActionSheetChrome = /*#__PURE__*/ new Set<string>()
const warnedDroppedPortalProps = /*#__PURE__*/ new Set<string>()
const SR_ONLY_TOKEN_RE = /(?:^|\s)sr-only(?=$|\s)/
const NOT_SR_ONLY_TOKEN_RE = /(?:^|\s)not-sr-only(?=$|\s)/

export interface ActionSheetSyntheticChangeEventDetails<
  TReason extends string = string,
  TEvent extends Event = Event,
> {
  readonly reason: TReason
  readonly event: TEvent
  readonly trigger: Element | undefined
  cancel(): void
  allowPropagation(): void
  readonly isCanceled: boolean
  readonly isPropagationAllowed: boolean
}

export interface CreateActionSheetChangeEventDetailsOptions<
  TReason extends string = string,
  TEvent extends Event = Event,
> {
  readonly reason?: TReason | undefined
  readonly event?: TEvent | undefined
  readonly trigger?: Element | undefined
}

export function createActionSheetChangeEventDetails<
  TReason extends string = "none",
  TEvent extends Event = Event,
>(
  options: CreateActionSheetChangeEventDetailsOptions<TReason, TEvent> = {},
): ActionSheetSyntheticChangeEventDetails<TReason, TEvent> {
  const {
    reason = "none" as TReason,
    event = new Event("change") as TEvent,
    trigger,
  } = options
  let canceled = false
  let propagationAllowed = false

  return {
    reason,
    event,
    trigger,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

export type ActionSheetItemChangeEventDetails =
  ActionSheetSyntheticChangeEventDetails<"item-press", globalThis.MouseEvent>

export type ActionSheetSubChangeEventReason =
  | "trigger-press"
  | "close-press"
  | "escape-key"
  | "close-watcher"
  | "outside-press"
  | "item-press"
  | "imperative-action"
  | "none"

export type ActionSheetSubChangeEventDetails =
  | DrawerPrimitive.Root.ChangeEventDetails
  | ActionSheetSyntheticChangeEventDetails<ActionSheetSubChangeEventReason>

export interface ActionSheetMenuHandleSurfaceSnapshot {
  readonly activeSurface: string | null
  readonly activeEdge: EdgeDirection | null
}

/**
 * Structural handle interface extending `AdaptiveOverlayHandleLike` so menus
 * never statically import `@/lib/adaptive-handle` (`0 B` bundled and `0` files
 * written to consumer disk when `handle` is omitted).
 */
export interface ActionSheetMenuHandleLike<
  Payload = unknown,
> extends AdaptiveOverlayHandleLike<Payload> {
  getPrimitiveHandle<THandle>(key: string, factory: () => THandle): THandle
  subscribeSurface(listener: () => void): () => void
  getSurfaceSnapshot(): ActionSheetMenuHandleSurfaceSnapshot
  getServerSurfaceSnapshot(): ActionSheetMenuHandleSurfaceSnapshot
}

export function toBooleanModal(mode: OverlayModalMode): boolean {
  return mode !== false
}

export function isEscapeDismissReason(reason: string): boolean {
  return reason === "escape-key" || reason === "close-watcher"
}

const EMPTY_SNAP_POINTS_CONFIG: OverlayDrawerSnapPointsConfig =
  /*#__PURE__*/ Object.freeze({})

export function resolveDrawerSnapPointsForEdge(
  drawerProps: OverlayDrawerOptions | undefined,
  edge: EdgeDirection | undefined,
): OverlayDrawerSnapPointsConfig {
  if (
    drawerProps === undefined ||
    drawerProps.snapPoints === undefined ||
    drawerProps.snapPoints.length === 0 ||
    !isVerticalEdge(edge)
  ) {
    return EMPTY_SNAP_POINTS_CONFIG
  }
  return {
    snapPoints: drawerProps.snapPoints,
    snapPoint: drawerProps.snapPoint,
    defaultSnapPoint: drawerProps.defaultSnapPoint ?? drawerProps.snapPoints[0],
    onSnapPointChange: drawerProps.onSnapPointChange,
    snapToSequentialPoints: drawerProps.snapToSequentialPoints,
  }
}

export function useActionSheetSnapPointsDevWarning<TNative extends string>({
  componentName,
  responsive,
  nativeSurface,
  defaultDrawerEdge,
  drawerProps,
}: {
  readonly componentName: string
  readonly responsive:
    ResponsiveInput<TNative | "drawer" | "sheet", string> | undefined
  readonly nativeSurface: TNative
  readonly defaultDrawerEdge?: EdgeDirection | undefined
  readonly drawerProps: OverlayDrawerOptions | undefined
}): void {
  const breakpointConfig = useResponsiveBreakpointConfig()
  const contextDefaultEdge = useResponsiveDefaultEdge()
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined
  const hasSnapPoints =
    drawerProps?.snapPoints !== undefined && drawerProps.snapPoints.length > 0
  const warnedRef = useRef(false)

  useEffect(() => {
    if (!isDevEnvironment() || !hasSnapPoints || warnedRef.current) {
      return
    }
    const defaultEdge =
      defaultDrawerEdge !== undefined
        ? { ...contextDefaultEdge, drawer: defaultDrawerEdge }
        : contextDefaultEdge
    const compiled = compileResponsiveTable<
      TNative | "drawer" | "sheet",
      Readonly<Record<string, string>>
    >(responsive, nativeSurface, {
      breakpoints: breakpointConfig.breakpoints,
      defaultEdge,
      defaultResponsive,
      ssrBreakpoint: breakpointConfig.ssrBreakpoint,
    })
    const hasVerticalDrawer = Object.values(compiled.table).some(
      (variant) =>
        variant.surface === "drawer" &&
        isVerticalEdge(getResolvedSurfaceEdge(variant)),
    )
    if (hasVerticalDrawer) {
      return
    }
    warnedRef.current = true
    console.warn(
      `[systheme] ${componentName}: \`snapPoints\` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. \`snapPoints\` props have been ignored.`,
    )
  }, [
    breakpointConfig.breakpoints,
    breakpointConfig.ssrBreakpoint,
    componentName,
    contextDefaultEdge,
    defaultDrawerEdge,
    defaultResponsive,
    hasSnapPoints,
    nativeSurface,
    responsive,
  ])
}

export function warnDroppedMenuPortalProps(
  portalName: string,
  isNative: boolean,
  nativeSurface: string,
  container: unknown,
  keepMounted: unknown,
): void {
  const droppedProps: string[] = []
  if (container !== undefined) {
    droppedProps.push("container")
  }
  if (keepMounted !== undefined) {
    droppedProps.push("keepMounted")
  }
  if (droppedProps.length === 0) {
    return
  }
  const surfaceLabel = isNative
    ? `native "${nativeSurface}"`
    : "adapted Drawer/Sheet"
  warnDevOnce(
    warnedDroppedPortalProps,
    `${portalName}:${isNative ? nativeSurface : "adapted"}:${droppedProps.join(",")}`,
    `[systheme] <${portalName}> ignores \`${droppedProps.join("`, `")}\` on ${surfaceLabel} because stock Content and adapted Drawer/Sheet shells own their own portals.`,
  )
}

/**
 * Shared wrapper for host native menu Content surfaces (`ContextMenuContent`,
 * `DropdownMenuContent`, `MenubarContent`) applying the `w-auto` upstream
 * `shadcn-ui/ui#12330` anchor-width fix, `overscroll-contain` scroll-chaining
 * containment, and reduced-motion classes from one static site.
 */
export function NativeMenuContentSurface<TProps extends object>({
  as: NativeContent,
  className,
  ...props
}: Omit<TProps, "className"> & {
  readonly as: ComponentType<TProps>
  readonly className?: string | undefined
}) {
  const nextProps = Object.assign<Record<string, unknown>, object>({}, props)
  nextProps.className = cn(
    "w-auto overscroll-contain",
    NATIVE_MENU_REDUCED_MOTION_CLASS,
    className,
  )
  return createElement(
    NativeContent as ComponentType<Record<string, unknown>>,
    nextProps,
  )
}

function hasSrOnlyClassString(className: unknown): boolean {
  return (
    typeof className === "string" &&
    SR_ONLY_TOKEN_RE.test(className) &&
    !NOT_SR_ONLY_TOKEN_RE.test(className)
  )
}

export function isVisuallyHiddenActionSheetChrome(
  element: HTMLElement | null,
  className: unknown,
  hidden?: boolean | undefined,
  render?: unknown,
): boolean {
  if (hidden === true) {
    return true
  }
  if (element !== null) {
    return (
      element.hidden ||
      (element.classList.contains("sr-only") &&
        !element.classList.contains("not-sr-only"))
    )
  }
  const resolvedClassName = resolveEmptyStateClassName(
    className as
      | string
      | ((state: Record<string, never>) => string | undefined)
      | undefined,
  )
  if (hasSrOnlyClassString(resolvedClassName)) {
    return true
  }
  if (
    isValidElement<{
      readonly className?: unknown
      readonly hidden?: unknown
    }>(render)
  ) {
    if (render.props.hidden === true) {
      return true
    }
    const resolvedRenderClassName = resolveEmptyStateClassName(
      render.props.className as
        | string
        | ((state: Record<string, never>) => string | undefined)
        | undefined,
    )
    if (hasSrOnlyClassString(resolvedRenderClassName)) {
      return true
    }
  }
  return false
}

export function useWarnStandaloneActionSheetChrome(
  part: "ActionSheetTitle" | "ActionSheetDescription",
  insideHeader: boolean,
  canRender: boolean,
  elementRef: RefObject<HTMLElement | null>,
  className: unknown,
): void {
  useEffect(() => {
    if (!isDevEnvironment() || insideHeader || !canRender) {
      return
    }
    const element = elementRef.current
    if (isVisuallyHiddenActionSheetChrome(element, className)) {
      return
    }
    warnDevOnce(
      warnedStandaloneActionSheetChrome,
      part,
      `[systheme] <${part}> rendered outside <ActionSheetHeader> without \`sr-only\`. Wrap visible Action Sheet titles and descriptions inside <ActionSheetHeader> (or the corresponding *Header part) so Drawer/Sheet chrome padding and close-button clearance apply.`,
    )
  }, [canRender, className, elementRef, insideHeader, part])
}

export function isNodeInRealm(
  target: unknown,
  doc: Document | null | undefined,
): target is Node {
  if (target === null || target === undefined || typeof target !== "object") {
    return false
  }
  const realmNode = doc?.defaultView?.Node
  if (realmNode !== undefined && target instanceof realmNode) {
    return true
  }
  if (
    "ownerDocument" in target &&
    target.ownerDocument !== null &&
    typeof target.ownerDocument === "object"
  ) {
    const targetRealmNode = (target.ownerDocument as Document).defaultView?.Node
    if (targetRealmNode !== undefined && target instanceof targetRealmNode) {
      return true
    }
  }
  return typeof Node !== "undefined" && target instanceof Node
}

export function isElementInRealm(
  target: Node,
  doc: Document | null | undefined,
): target is Element {
  const realmElement = doc?.defaultView?.Element
  if (realmElement !== undefined && target instanceof realmElement) {
    return true
  }
  const targetRealmElement = target.ownerDocument?.defaultView?.Element
  if (
    targetRealmElement !== undefined &&
    target instanceof targetRealmElement
  ) {
    return true
  }
  return typeof Element !== "undefined" && target instanceof Element
}

export function isHTMLElementInRealm(
  target: unknown,
  doc: Document | null | undefined,
): target is HTMLElement {
  if (target === null || target === undefined || typeof target !== "object") {
    return false
  }
  const targetDoc =
    "ownerDocument" in target &&
    target.ownerDocument !== null &&
    typeof target.ownerDocument === "object"
      ? (target.ownerDocument as Document)
      : doc
  const realmHTMLElement = targetDoc?.defaultView?.HTMLElement
  if (realmHTMLElement !== undefined && target instanceof realmHTMLElement) {
    return true
  }
  const fallbackRealmHTMLElement = doc?.defaultView?.HTMLElement
  if (
    fallbackRealmHTMLElement !== undefined &&
    target instanceof fallbackRealmHTMLElement
  ) {
    return true
  }
  return typeof HTMLElement !== "undefined" && target instanceof HTMLElement
}

function isHiddenByCssWithinMenu(
  candidate: HTMLElement,
  container: HTMLElement,
  cssHiddenCache: Map<HTMLElement, boolean>,
): boolean {
  const ownerWindow =
    candidate.ownerDocument?.defaultView ?? container.ownerDocument?.defaultView
  if (typeof ownerWindow?.getComputedStyle !== "function") {
    return false
  }
  const visited: HTMLElement[] = []
  let current: HTMLElement | null = candidate
  let hidden = false
  while (current !== null && current !== container) {
    const cached = cssHiddenCache.get(current)
    if (cached !== undefined) {
      hidden = cached
      break
    }
    const computed = ownerWindow.getComputedStyle(current)
    if (
      computed.display === "none" ||
      computed.visibility === "hidden" ||
      computed.visibility === "collapse"
    ) {
      cssHiddenCache.set(current, true)
      hidden = true
      break
    }
    visited.push(current)
    current = current.parentElement
  }
  for (const node of visited) {
    cssHiddenCache.set(node, hidden)
  }
  return hidden
}

export function getEnabledMenuItems(container: HTMLElement): HTMLElement[] {
  const candidates = container.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)
  const items: HTMLElement[] = []
  const cssHiddenCache = new Map<HTMLElement, boolean>()

  for (const candidate of candidates) {
    if (candidate.closest('[role="menu"]') !== container) {
      continue
    }
    if (
      candidate.closest("[hidden]") !== null ||
      candidate.closest("[inert]") !== null
    ) {
      continue
    }
    if (
      candidate.hasAttribute("disabled") ||
      candidate.getAttribute("aria-disabled") === "true" ||
      candidate.hasAttribute("data-disabled")
    ) {
      continue
    }
    if (
      typeof candidate.matches === "function" &&
      candidate.matches(":disabled")
    ) {
      continue
    }
    if (isHiddenByCssWithinMenu(candidate, container, cssHiddenCache)) {
      continue
    }
    items.push(candidate)
  }

  return items
}

function resolveMenuSurfaceAttrs(
  menuContext: {
    readonly state: {
      readonly surface: string
      readonly edge: EdgeDirection | undefined
    }
  } | null,
  defaultEdge?: ResponsiveConfig["defaultEdge"],
): {
  readonly "data-surface"?: string | undefined
  readonly "data-edge"?: EdgeDirection | undefined
} {
  if (menuContext === null) {
    return {}
  }
  const { surface, edge } = menuContext.state
  const resolvedEdge =
    surface === "drawer" || surface === "sheet"
      ? resolveSurfaceEdge(surface, edge, defaultEdge)
      : edge
  return {
    "data-surface": surface,
    ...(resolvedEdge !== undefined ? { "data-edge": resolvedEdge } : {}),
  }
}

export function useMenuSurfaceAttrs(
  menuContext: {
    readonly state: {
      readonly surface: string
      readonly edge: EdgeDirection | undefined
    }
  } | null,
): {
  readonly "data-surface"?: string | undefined
  readonly "data-edge"?: EdgeDirection | undefined
} {
  const defaultEdge = useResponsiveDefaultEdge()
  return resolveMenuSurfaceAttrs(menuContext, defaultEdge)
}

export function syncActionSheetTitleAria(options: {
  readonly popup: HTMLElement | null
  readonly list: HTMLElement | null
  readonly hasMountedTitle: boolean
  readonly titleId: string | null
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly fallbackAriaLabel: string | undefined
}): void {
  const {
    popup,
    list,
    hasMountedTitle,
    titleId,
    ariaLabel,
    ariaLabelledBy,
    fallbackAriaLabel,
  } = options

  if (
    popup !== null &&
    ariaLabel === undefined &&
    ariaLabelledBy === undefined
  ) {
    if (hasMountedTitle || fallbackAriaLabel === undefined) {
      popup.removeAttribute("aria-label")
    } else {
      popup.setAttribute("aria-label", fallbackAriaLabel)
    }
  }

  if (list !== null) {
    if (ariaLabel === undefined && ariaLabelledBy === undefined) {
      if (titleId !== null) {
        list.setAttribute("aria-labelledby", titleId)
        list.removeAttribute("aria-label")
      } else {
        list.removeAttribute("aria-labelledby")
        if (fallbackAriaLabel !== undefined) {
          list.setAttribute("aria-label", fallbackAriaLabel)
        } else {
          list.removeAttribute("aria-label")
        }
      }
    } else if (ariaLabelledBy === undefined) {
      list.removeAttribute("aria-labelledby")
    }
  }
}

export function useActionSheetSubContainerKeyDown(
  closeSub: (eventDetails?: ActionSheetSubChangeEventDetails) => void,
): (event: KeyboardEvent<HTMLDivElement>) => void {
  return useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const doc = event.currentTarget.ownerDocument
      if (
        event.defaultPrevented ||
        !isNodeInRealm(event.target, doc) ||
        !event.currentTarget.contains(event.target) ||
        isEditableEventTarget(event.target)
      ) {
        return
      }

      const closeKey = isRtlElement(event.currentTarget)
        ? "ArrowRight"
        : "ArrowLeft"

      if (event.key === closeKey) {
        event.preventDefault()
        event.stopPropagation()
        closeSub(
          createActionSheetChangeEventDetails({
            reason: "none",
            event: event.nativeEvent,
          }),
        )
        return
      }

      if (
        event.key === "ArrowDown" &&
        isHTMLElementInRealm(event.target, doc) &&
        event.target.closest('[data-drilldown-part="sub-header"]') !== null
      ) {
        const listEl = event.currentTarget.querySelector<HTMLElement>(
          '[data-slot="action-sheet-list"][role="menu"]',
        )
        if (listEl === null) {
          return
        }
        const items = getEnabledMenuItems(listEl)
        if (items.length === 0) {
          return
        }
        event.preventDefault()
        const rovingTarget =
          items.find((item) => item.tabIndex === 0) ?? items[0]
        rovingTarget?.focus()
      }
    },
    [closeSub],
  )
}

// ---------------------------------------------------------------------------
// Action Sheet Slots Context (replaces OverlaySlotsProvider without importing
// monolithic responsive-overlay.tsx)
// ---------------------------------------------------------------------------

export interface ActionSheetSlotElements {
  readonly leadingSlot: HTMLDivElement | null
  readonly trailingSlot: HTMLDivElement | null
}

export interface ActionSheetSlotActions {
  readonly registerLeading?: (() => () => void) | undefined
  readonly registerTrailing?: (() => () => void) | undefined
  readonly registerTitle: ((id?: string) => () => void) | undefined
}

const ActionSheetSlotElementsContext =
  /*#__PURE__*/ createContext<ActionSheetSlotElements | null>(null)
const ActionSheetSlotActionsContext =
  /*#__PURE__*/ createContext<ActionSheetSlotActions | null>(null)
const ActionSheetShowCloseContext = /*#__PURE__*/ createContext<
  boolean | undefined
>(undefined)

export const ActionSheetInsideHeaderContext =
  /*#__PURE__*/ createContext<boolean>(false)
export const ActionSheetInsideFooterContext =
  /*#__PURE__*/ createContext<boolean>(false)

export interface ActionSheetSlotsProviderProps {
  readonly leadingSlot: HTMLDivElement | null
  readonly trailingSlot: HTMLDivElement | null
  readonly showCloseButton?: boolean | undefined
  readonly registerTitle?: ((id?: string) => () => void) | undefined
  readonly children: ReactNode
}

export function ActionSheetSlotsProvider({
  leadingSlot,
  trailingSlot,
  showCloseButton,
  registerTitle,
  children,
}: ActionSheetSlotsProviderProps) {
  const elementsValue = useMemo<ActionSheetSlotElements>(
    () => ({
      leadingSlot,
      trailingSlot,
    }),
    [leadingSlot, trailingSlot],
  )

  const actionsValue = useMemo<ActionSheetSlotActions>(
    () => ({
      registerTitle,
    }),
    [registerTitle],
  )

  return (
    <ActionSheetShowCloseContext value={showCloseButton}>
      <ActionSheetSlotActionsContext value={actionsValue}>
        <ActionSheetSlotElementsContext value={elementsValue}>
          {children}
        </ActionSheetSlotElementsContext>
      </ActionSheetSlotActionsContext>
    </ActionSheetShowCloseContext>
  )
}

export function useActionSheetSlotElements(
  subscribe = true,
): ActionSheetSlotElements | null {
  return subscribe ? use(ActionSheetSlotElementsContext) : null
}

export function useActionSheetSlotActions(): ActionSheetSlotActions | null {
  return use(ActionSheetSlotActionsContext)
}

export function useActionSheetShowCloseButton(): boolean | undefined {
  return use(ActionSheetShowCloseContext)
}

// ---------------------------------------------------------------------------
// Action Sheet Surface Adapter Contracts (0 B Drawer/Sheet/Drilldown)
// ---------------------------------------------------------------------------

export interface ActionSheetRovingStoreLike {
  readonly getActiveId: () => string | null
  readonly setActiveId: (id: string | null) => void
  readonly subscribe: (listener: () => void) => () => void
  readonly requestSync: () => void
  readonly bindSync: (syncFn: (() => void) | null) => void
}

export interface ActionSheetListRuntime {
  readonly getListElement: () => HTMLDivElement | null
  readonly rovingStore: ActionSheetRovingStoreLike
  readonly handleFocus: (event: FocusEvent<HTMLDivElement>) => void
  readonly handleBlur: (event: FocusEvent<HTMLDivElement>) => void
  readonly handleKeyDownCapture: (event: KeyboardEvent<HTMLDivElement>) => void
  readonly handleKeyUpCapture: (event: KeyboardEvent<HTMLDivElement>) => void
  readonly handleKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
}

export interface ActionSheetContentIdentity {
  readonly componentName: string
  readonly innerDataSlot: string
  readonly bodyDataSlot: string
}

export const ActionSheetDefaultDrawerEdgeContext = /*#__PURE__*/ createContext<
  EdgeDirection | undefined
>(undefined)

export const ActionSheetContentIdentityContext =
  /*#__PURE__*/ createContext<ActionSheetContentIdentity | null>(null)

export interface ActionSheetPopupState {
  readonly open: boolean
  readonly transitionStatus: DrawerPrimitive.Popup.State["transitionStatus"]
}

export interface ActionSheetSurfaceRootProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly edge?: EdgeDirection | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly swipeDirection?: DrawerSwipeDirection | undefined
  readonly disabled?: boolean | undefined
  readonly isOpenControlled?: boolean | undefined
  readonly drawerProps?: OverlayDrawerOptions | undefined
  readonly sheetProps?: OverlaySheetOptions | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
  readonly handle?: unknown
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly children?: ReactNode | undefined
  readonly _payloadType?: Payload | undefined
}

export interface ActionSheetSurfaceTriggerState {
  readonly disabled: boolean
  readonly open: boolean
}

export interface ActionSheetSurfaceTriggerProps<Payload = unknown> extends Omit<
  ComponentProps<"button">,
  "className" | "style" | "ref"
> {
  readonly edge?: EdgeDirection | undefined
  readonly handle?: unknown
  readonly payload?: Payload | undefined
  readonly nativeButton?: boolean | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?:
    | string
    | ((state: ActionSheetSurfaceTriggerState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetSurfaceTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ActionSheetSurfaceTriggerState>
    | OverlaySurfaceRenderProp
    | undefined
}

export interface ActionSheetSurfaceContentProps extends Omit<
  ComponentProps<"div">,
  "className" | "style" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly edge?: EdgeDirection | undefined
  readonly open?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly showCloseButton?:
    OverlayShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly defaultAriaLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly componentName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly bodyDataSlot?: string | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: OverlaySurfaceFinalFocus | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOutsideDismissOpenChange?:
    | ((open: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => void)
    | undefined
  readonly outsideDismissHandle?: OverlaySurfaceTriggerHandleLike | undefined
  readonly getDismissTriggerElement?: (() => HTMLElement | null) | undefined
  readonly leadingSlotRef?: Ref<HTMLDivElement> | undefined
  readonly trailingSlotRef?: Ref<HTMLDivElement> | undefined
  readonly titleStore?: TitleRegistryStore | undefined
  readonly rovingStore?: ActionSheetRovingStoreLike | undefined
  readonly listRuntimeRef?: RefObject<ActionSheetListRuntime | null> | undefined
  readonly "data-adaptive-swapped"?: "" | undefined
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLDivElement>,
        state: ActionSheetPopupState,
      ) => ReactElement)
    | undefined
}

export interface ActionSheetChromeHeaderProps extends ComponentProps<"div"> {
  readonly edge?: EdgeDirection | undefined
  readonly clearSheetCloseButton?: boolean | undefined
}

export interface ActionSheetChromeTitleProps
  extends DrawerPrimitive.Title.Props {
  readonly edge?: EdgeDirection | undefined
}

export interface ActionSheetChromeDescriptionProps
  extends DrawerPrimitive.Description.Props {
  readonly edge?: EdgeDirection | undefined
}

export interface ActionSheetChromeFooterProps extends ComponentProps<"div"> {
  readonly edge?: EdgeDirection | undefined
}

export type ActionSheetChromeCloseProps = Omit<
  DrawerPrimitive.Close.Props,
  "onClick" | "onKeyDown"
> & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly edge?: EdgeDirection | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly onKeyDown?:
    ((event: KeyboardEvent<HTMLButtonElement>) => void) | undefined
}

export interface ActionSheetSubProps {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: ActionSheetSubChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
  readonly children: ReactNode
}

export type ActionSheetSubTriggerState = {
  readonly open: boolean
  readonly disabled: boolean
}

export interface ActionSheetSubTriggerProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetSubTriggerState>,
  "disabled" | "className" | "style" | "onClick" | "onKeyDown"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetSubTriggerState) => CSSProperties | undefined)
    | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?:
    ((event: BaseUIEvent<MouseEvent<HTMLButtonElement>>) => void) | undefined
  readonly onKeyDown?:
    ((event: BaseUIEvent<KeyboardEvent<HTMLButtonElement>>) => void) | undefined
}

export type ActionSheetSubContentState = {
  readonly open: boolean
  readonly nested: boolean
}

export interface ActionSheetSubContentProps extends Omit<
  useRender.ComponentProps<"div", ActionSheetSubContentState>,
  "title" | "className" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetSubContentState) => CSSProperties | undefined)
    | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly finalFocus?: OverlaySurfaceFinalFocus | undefined
}

/**
 * Default Drawer Action Sheet surface adapter. Deliberately omits `Sub*` and
 * optional chrome properties (Spike 1 Constraint #1) so flat menus drop
 * submenu/chrome code and icons to literal `0 B`.
 */
export interface ActionSheetDrawerSurfaceAdapter {
  readonly kind: "drawer"
  readonly Root: <Payload = unknown>(
    props: ActionSheetSurfaceRootProps<Payload>,
  ) => ReactNode
  readonly Trigger: <Payload = unknown>(
    props: ActionSheetSurfaceTriggerProps<Payload>,
  ) => ReactNode
  readonly Content: (props: ActionSheetSurfaceContentProps) => ReactNode
}

/**
 * Opt-in Sheet Action Sheet surface adapter (`sheetSurface={actionSheetSheetSurface}`)
 * owning stock `Sheet`, `responsive-drilldown`, and `Escape` level-pop
 * interception with zero static coupling to default Drawer menus.
 */
export interface ActionSheetSheetSurfaceAdapter {
  readonly kind: "sheet"
  readonly Root: <Payload = unknown>(
    props: ActionSheetSurfaceRootProps<Payload>,
  ) => ReactNode
  readonly Trigger: <Payload = unknown>(
    props: ActionSheetSurfaceTriggerProps<Payload>,
  ) => ReactNode
  readonly Content: (props: ActionSheetSurfaceContentProps) => ReactNode
  readonly Header: (props: ActionSheetChromeHeaderProps) => ReactNode
  readonly Title: (props: ActionSheetChromeTitleProps) => ReactNode
  readonly Description: (props: ActionSheetChromeDescriptionProps) => ReactNode
  readonly Footer: (props: ActionSheetChromeFooterProps) => ReactNode
  readonly Close: (props: ActionSheetChromeCloseProps) => ReactNode
  readonly Sub: (props: ActionSheetSubProps) => ReactNode
  readonly SubTrigger: (props: ActionSheetSubTriggerProps) => ReactNode
  readonly SubContent: (props: ActionSheetSubContentProps) => ReactNode
}

export const ActionSheetSheetSurfaceContext =
  /*#__PURE__*/ createContext<ActionSheetSheetSurfaceAdapter | null>(null)

export function useOptionalActionSheetSheetSurface(): ActionSheetSheetSurfaceAdapter | null {
  return use(ActionSheetSheetSurfaceContext)
}

// ---------------------------------------------------------------------------
// Action Sheet Menu Context (0 B Drilldown, 0 B responsive-overlay)
// ---------------------------------------------------------------------------

export interface ActionSheetMenuStableState<S extends string = string> {
  readonly surface: S
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
  readonly isSubmenu: boolean
  readonly loopFocus: boolean
  readonly closeParentOnEsc: boolean
  readonly isOpenControlled: boolean
}

export interface ActionSheetMenuState<
  S extends string = string,
> extends ActionSheetMenuStableState<S> {
  readonly open: boolean
}

export interface ActionSheetMenuActions {
  readonly setOpen: (open: boolean) => boolean | void
  readonly closeAll: () => boolean | void
  readonly closeCurrent: () => void
}

export interface ActionSheetMenuMeta {
  readonly resolveFinalFocus: (
    userFinalFocus?: OverlaySurfaceFinalFocus,
  ) => OverlaySurfaceFinalFocus
  readonly getTriggerElement: () => HTMLElement | null
}

export interface ActionSheetMenuStableContextValue<S extends string = string> {
  readonly state: ActionSheetMenuStableState<S>
  readonly actions: ActionSheetMenuActions
  readonly meta: ActionSheetMenuMeta
}

export interface ActionSheetMenuContextValue<S extends string = string> {
  readonly state: ActionSheetMenuState<S>
  readonly actions: ActionSheetMenuActions
  readonly meta: ActionSheetMenuMeta
}

const DEFAULT_RESOLVE_FINAL_FOCUS = (
  userFinalFocus?: OverlaySurfaceFinalFocus,
): OverlaySurfaceFinalFocus => userFinalFocus ?? true

const DEFAULT_GET_TRIGGER_ELEMENT = (): HTMLElement | null => null

const DEFAULT_META: ActionSheetMenuMeta = /*#__PURE__*/ Object.freeze({
  resolveFinalFocus: DEFAULT_RESOLVE_FINAL_FOCUS,
  getTriggerElement: DEFAULT_GET_TRIGGER_ELEMENT,
})

const ActionSheetMenuStableContext =
  /*#__PURE__*/ createContext<ActionSheetMenuStableContextValue | null>(null)

const ActionSheetMenuContext =
  /*#__PURE__*/ createContext<ActionSheetMenuContextValue | null>(null)

export const ActionSheetMenuDisabledContext =
  /*#__PURE__*/ createContext<boolean>(false)

export function useActionSheetMenu<
  S extends string = string,
>(): ActionSheetMenuContextValue<S> {
  return useRequiredContext(
    ActionSheetMenuContext,
    "useActionSheetMenu",
    "an ActionSheetMenuProvider",
  ) as ActionSheetMenuContextValue<S>
}

export function useOptionalActionSheetMenu<
  S extends string = string,
>(): ActionSheetMenuContextValue<S> | null {
  return use(ActionSheetMenuContext) as ActionSheetMenuContextValue<S> | null
}

export function useOptionalActionSheetMenuStable<
  S extends string = string,
>(): ActionSheetMenuStableContextValue<S> | null {
  return use(
    ActionSheetMenuStableContext,
  ) as ActionSheetMenuStableContextValue<S> | null
}

export function useActionSheetMenuDisabled(): boolean {
  return use(ActionSheetMenuDisabledContext)
}

export interface ActionSheetMenuProviderProps<S extends string = string> {
  readonly surface?: S | undefined
  readonly edge?: EdgeDirection | undefined
  readonly open?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly isOpenControlled?: boolean | undefined
  readonly isSubmenu?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly setOpen?: ((open: boolean) => boolean | void) | undefined
  readonly closeAll?: (() => boolean | void) | undefined
  readonly closeCurrent?: (() => void) | undefined
  readonly resolveFinalFocus?:
    | ((userFinalFocus?: OverlaySurfaceFinalFocus) => OverlaySurfaceFinalFocus)
    | undefined
  readonly getTriggerElement?: (() => HTMLElement | null) | undefined
  readonly sheetSurface?: ActionSheetSheetSurfaceAdapter | null | undefined
  readonly children: ReactNode
}

export function ActionSheetMenuProvider<S extends string = string>({
  surface: surfaceProp,
  edge: edgeProp,
  open: openProp,
  modal: modalProp,
  isOpenControlled: isOpenControlledProp,
  isSubmenu: isSubmenuProp,
  loopFocus: loopFocusProp,
  closeParentOnEsc: closeParentOnEscProp,
  disabled: disabledProp,
  setOpen: setOpenProp,
  closeAll: closeAllProp,
  closeCurrent: closeCurrentProp,
  resolveFinalFocus: resolveFinalFocusProp,
  getTriggerElement: getTriggerElementProp,
  sheetSurface: sheetSurfaceProp,
  children,
}: ActionSheetMenuProviderProps<S>) {
  const defaultEdge = useResponsiveDefaultEdge()
  const parentMenuStable = useOptionalActionSheetMenuStable()
  const parentMenu = useOptionalActionSheetMenu()
  const parentDisabled = use(ActionSheetMenuDisabledContext)
  const parentSheetSurface = use(ActionSheetSheetSurfaceContext)

  const resolvedSurface: string =
    surfaceProp ?? parentMenuStable?.state.surface ?? "drawer"
  const rawEdge =
    edgeProp !== undefined ? edgeProp : parentMenuStable?.state.edge
  const resolvedEdge =
    resolvedSurface === "drawer" || resolvedSurface === "sheet"
      ? resolveSurfaceEdge(resolvedSurface, rawEdge, defaultEdge)
      : rawEdge
  const resolvedOpen = openProp ?? parentMenu?.state.open ?? false
  const resolvedModal = modalProp ?? parentMenuStable?.state.modal ?? true
  const resolvedIsSubmenu =
    isSubmenuProp ?? parentMenuStable?.state.isSubmenu ?? false
  const resolvedLoopFocus =
    loopFocusProp ?? parentMenuStable?.state.loopFocus ?? true
  const resolvedCloseParentOnEsc =
    closeParentOnEscProp ?? parentMenuStable?.state.closeParentOnEsc ?? false
  const resolvedIsOpenControlled =
    isOpenControlledProp ?? parentMenuStable?.state.isOpenControlled ?? false
  const resolvedDisabled = parentDisabled || Boolean(disabledProp)

  const resolvedSetOpen =
    setOpenProp ?? parentMenuStable?.actions.setOpen ?? NOOP
  const resolvedCloseAll =
    closeAllProp ?? parentMenuStable?.actions.closeAll ?? NOOP
  const resolvedCloseCurrent =
    closeCurrentProp ??
    parentMenuStable?.actions.closeCurrent ??
    resolvedCloseAll

  const actionsValue = useMemo<ActionSheetMenuActions>(
    () => ({
      setOpen: resolvedSetOpen,
      closeAll: resolvedCloseAll,
      closeCurrent: resolvedCloseCurrent,
    }),
    [resolvedCloseAll, resolvedCloseCurrent, resolvedSetOpen],
  )

  const resolvedFinalFocusFn =
    resolveFinalFocusProp ??
    parentMenuStable?.meta.resolveFinalFocus ??
    DEFAULT_META.resolveFinalFocus
  const resolvedGetTriggerElementFn =
    getTriggerElementProp ??
    parentMenuStable?.meta.getTriggerElement ??
    DEFAULT_META.getTriggerElement

  const metaValue = useMemo<ActionSheetMenuMeta>(
    () => ({
      resolveFinalFocus: resolvedFinalFocusFn,
      getTriggerElement: resolvedGetTriggerElementFn,
    }),
    [resolvedFinalFocusFn, resolvedGetTriggerElementFn],
  )

  const stableValue = useMemo<ActionSheetMenuStableContextValue>(
    () => ({
      state: {
        surface: resolvedSurface,
        edge: resolvedEdge,
        modal: resolvedModal,
        isSubmenu: resolvedIsSubmenu,
        loopFocus: resolvedLoopFocus,
        closeParentOnEsc: resolvedCloseParentOnEsc,
        isOpenControlled: resolvedIsOpenControlled,
      },
      actions: actionsValue,
      meta: metaValue,
    }),
    [
      actionsValue,
      metaValue,
      resolvedCloseParentOnEsc,
      resolvedEdge,
      resolvedIsOpenControlled,
      resolvedIsSubmenu,
      resolvedLoopFocus,
      resolvedModal,
      resolvedSurface,
    ],
  )

  const value = useMemo<ActionSheetMenuContextValue>(
    () => ({
      state: {
        ...stableValue.state,
        open: resolvedOpen,
      },
      actions: actionsValue,
      meta: metaValue,
    }),
    [actionsValue, metaValue, resolvedOpen, stableValue.state],
  )

  const resolvedSheetSurface =
    sheetSurfaceProp !== undefined ? sheetSurfaceProp : parentSheetSurface

  const content = (
    <ActionSheetMenuDisabledContext value={resolvedDisabled}>
      <ActionSheetMenuStableContext value={stableValue}>
        <ActionSheetMenuContext value={value}>
          {children}
        </ActionSheetMenuContext>
      </ActionSheetMenuStableContext>
    </ActionSheetMenuDisabledContext>
  )

  if (resolvedSheetSurface !== parentSheetSurface) {
    return (
      <ActionSheetSheetSurfaceContext value={resolvedSheetSurface}>
        {content}
      </ActionSheetSheetSurfaceContext>
    )
  }

  return content
}

// ---------------------------------------------------------------------------
// Inline multi-trigger registry (supports multi-trigger payload & trigger
// recovery across Surface Swaps without importing responsive-overlay)
// ---------------------------------------------------------------------------

const EMPTY_INLINE_TRIGGER_IDS: readonly string[] = /*#__PURE__*/ Object.freeze(
  [],
)

function areTriggerIdListsEqual(
  prev: readonly string[],
  next: readonly string[],
): boolean {
  if (prev.length !== next.length) {
    return false
  }
  for (let i = 0; i < prev.length; i += 1) {
    if (prev[i] !== next[i]) {
      return false
    }
  }
  return true
}

export interface InlineMenuTriggerEntry<Payload = unknown> {
  readonly id: string
  readonly element: HTMLElement | null
  readonly payload: Payload | undefined
}

export function useActionSheetCloseAll(
  onOpenChange: (
    open: boolean,
    eventDetails?: ActionSheetSyntheticChangeEventDetails,
  ) => void,
): () => boolean {
  const onOpenChangeRef = useRef(onOpenChange)
  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
  }, [onOpenChange])

  return useCallback((): boolean => {
    const details = createActionSheetChangeEventDetails({
      reason: "imperative-action",
    })
    onOpenChangeRef.current(false, details)
    return !details.isCanceled
  }, [])
}

export interface ActionSheetInlineTriggerRegistry<Payload = unknown> {
  readonly register: (
    id: string,
    entry: {
      readonly element: HTMLElement | null
      readonly payload: Payload | undefined
    },
  ) => () => void
  readonly registerId: (id: string) => () => void
  readonly getById: (id: string) => InlineMenuTriggerEntry<Payload> | undefined
  readonly findByElement: (
    element: Element | null | undefined,
  ) => InlineMenuTriggerEntry<Payload> | undefined
  readonly getFirstConnectedElement: () => HTMLElement | null
  readonly getIds: () => readonly string[]
  readonly subscribe: (listener: () => void) => () => void
}

export function useActionSheetInlineTriggerRegistry<
  Payload = unknown,
>(): ActionSheetInlineTriggerRegistry<Payload> {
  const entriesRef = useRef(new Map<string, InlineMenuTriggerEntry<Payload>>())
  const mountedIdCountsRef = useRef(new Map<string, number>())
  const idsSnapshotRef = useRef<readonly string[]>(EMPTY_INLINE_TRIGGER_IDS)
  const listenersRef = useRef(new Set<() => void>())

  const syncIdsSnapshot = useCallback(() => {
    const nextIds = Array.from(mountedIdCountsRef.current.keys())
    if (areTriggerIdListsEqual(idsSnapshotRef.current, nextIds)) {
      return
    }
    idsSnapshotRef.current =
      nextIds.length === 0 ? EMPTY_INLINE_TRIGGER_IDS : Object.freeze(nextIds)
    for (const listener of [...listenersRef.current]) {
      if (listenersRef.current.has(listener)) {
        listener()
      }
    }
  }, [])

  const registerId = useCallback(
    (id: string) => {
      const nextCount = (mountedIdCountsRef.current.get(id) ?? 0) + 1
      mountedIdCountsRef.current.set(id, nextCount)
      if (nextCount === 1) {
        syncIdsSnapshot()
      }
      let unregistered = false
      return () => {
        if (unregistered) {
          return
        }
        unregistered = true
        const currentCount = mountedIdCountsRef.current.get(id) ?? 0
        if (currentCount <= 1) {
          mountedIdCountsRef.current.delete(id)
          syncIdsSnapshot()
        } else {
          mountedIdCountsRef.current.set(id, currentCount - 1)
        }
      }
    },
    [syncIdsSnapshot],
  )

  const register = useCallback(
    (
      id: string,
      entry: {
        readonly element: HTMLElement | null
        readonly payload: Payload | undefined
      },
    ) => {
      if (entry.element === null) {
        entriesRef.current.delete(id)
        return NOOP
      }
      const record: InlineMenuTriggerEntry<Payload> = {
        id,
        element: entry.element,
        payload: entry.payload,
      }
      entriesRef.current.set(id, record)
      return () => {
        if (entriesRef.current.get(id) === record) {
          entriesRef.current.delete(id)
        }
      }
    },
    [],
  )

  const getById = useCallback((id: string) => entriesRef.current.get(id), [])

  const findByElement = useCallback((element: Element | null | undefined) => {
    if (element == null) {
      return undefined
    }
    for (const entry of entriesRef.current.values()) {
      if (entry.element === element) {
        return entry
      }
    }
    if (element.id.length > 0) {
      return entriesRef.current.get(element.id)
    }
    return undefined
  }, [])

  const getFirstConnectedElement = useCallback(() => {
    for (const entry of entriesRef.current.values()) {
      if (entry.element !== null && entry.element.isConnected) {
        return entry.element
      }
    }
    return null
  }, [])

  const getIds = useCallback(() => idsSnapshotRef.current, [])

  const subscribe = useCallback((listener: () => void) => {
    listenersRef.current.add(listener)
    return () => {
      listenersRef.current.delete(listener)
    }
  }, [])

  return useMemo(
    () => ({
      register,
      registerId,
      getById,
      findByElement,
      getFirstConnectedElement,
      getIds,
      subscribe,
    }),
    [
      findByElement,
      getById,
      getFirstConnectedElement,
      getIds,
      register,
      registerId,
      subscribe,
    ],
  )
}

export function useActionSheetMenuTriggerSync(
  callback: () => void,
  deps: readonly unknown[],
): void {
  useIsomorphicLayoutEffect(callback, deps)
}
