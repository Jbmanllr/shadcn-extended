"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import {
  DrilldownControllerContext,
  type DrilldownController,
} from "@/components/ui/responsive-drilldown"
import {
  ResponsiveAdaptedOverlayRoot,
  ResponsiveOverlayProvider,
  resolveEmptyStateClassName,
  useIsomorphicLayoutEffect,
  useOptionalResponsiveOverlayActions,
  useOptionalResponsiveOverlayOpen,
  useOptionalResponsiveOverlaySurface,
  type DrawerSnapPointsConfig,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { useRequiredContext } from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  getResolvedSurfaceEdge,
  resolveSurfaceEdge,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveConfig,
} from "@/lib/responsive-engine"
import { NOOP, warnDevOnce } from "@/lib/runtime-primitives"

const warnedStandaloneActionSheetChrome = /*#__PURE__*/ new Set<string>()
const SR_ONLY_TOKEN_RE = /(?:^|\s)sr-only(?=$|\s)/
const NOT_SR_ONLY_TOKEN_RE = /(?:^|\s)not-sr-only(?=$|\s)/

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
    if (insideHeader || !canRender) {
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

export const MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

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

export interface UseMenuAdaptedOpenChangeHandlersOptions<
  TDrawerDetails extends ResponsiveOverlayChangeEventDetails,
  TSheetDetails extends ResponsiveOverlayChangeEventDetails,
> {
  readonly disabled: boolean
  readonly drilldownController: DrilldownController
  readonly onOpenChange: (
    nextOpen: boolean,
    eventDetails: TDrawerDetails | TSheetDetails,
  ) => void
  readonly isOpenControlled?: boolean | undefined
  readonly open?: boolean | undefined
}

/**
 * Shared Drawer & Sheet `onOpenChange` guards for menu overlays:
 * - Blocks opens when `disabled` is true via `eventDetails.cancel()`.
 * - Delegates `Escape` / `close-watcher` on Sheet to `drilldownController`
 *   so the active Action Sheet submenu entry enforces its effective
 *   `closeParentOnEsc` policy and atomic parent/child vetoes before allowing
 *   the root Sheet to dismiss.
 * - Preserves Sheet drill-down depth on ignored controlled dismissal requests
 *   and silently resets drill-down once when controlled `open` transitions
 *   `true -> false` or `disabled` transitions `false -> true`.
 */
export function useMenuAdaptedOpenChangeHandlers<
  TDrawerDetails extends ResponsiveOverlayChangeEventDetails,
  TSheetDetails extends ResponsiveOverlayChangeEventDetails,
>({
  disabled,
  drilldownController,
  onOpenChange,
  isOpenControlled,
  open,
}: UseMenuAdaptedOpenChangeHandlersOptions<TDrawerDetails, TSheetDetails>) {
  const prevControlledOpenRef = useRef<boolean | undefined>(open)
  const prevDisabledRef = useRef<boolean>(disabled)

  useIsomorphicLayoutEffect(() => {
    const wasOpen = prevControlledOpenRef.current
    const wasDisabled = prevDisabledRef.current
    prevControlledOpenRef.current = open
    prevDisabledRef.current = disabled
    if (
      (isOpenControlled === true && wasOpen === true && open === false) ||
      (!wasDisabled && disabled)
    ) {
      drilldownController.reset(undefined, { notify: false })
    }
  }, [disabled, drilldownController, isOpenControlled, open])

  const handleDrawerOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: TDrawerDetails) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      onOpenChange(nextOpen, eventDetails)
    },
    [disabled, onOpenChange],
  )

  const handleSheetOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: TSheetDetails) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      // Always delegate to `drilldownController.handleSheetOpenChange` so that
      // when `depth > 0`, the active submenu entry enforces its effective
      // `closeParentOnEsc` policy (including child `false` overrides when the
      // root has `closeParentOnEsc={true}`) and atomic parent/child vetoes.
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        onOpenChange,
        { isOpenControlled: isOpenControlled === true },
      )
    },
    [disabled, drilldownController, isOpenControlled, onOpenChange],
  )

  return { handleDrawerOpenChange, handleSheetOpenChange }
}

export interface ResponsiveMenuStableState<S extends string = string> {
  readonly surface: S
  readonly edge: EdgeDirection | undefined
  readonly isSubmenu: boolean
  readonly loopFocus: boolean
  readonly closeParentOnEsc: boolean
  readonly isOpenControlled: boolean
}

export interface ResponsiveMenuState<
  S extends string = string,
> extends ResponsiveMenuStableState<S> {
  readonly open: boolean
}

export interface ResponsiveMenuActions {
  readonly closeAll: () => boolean | void
  readonly closeCurrent: () => void
}

export interface ResponsiveMenuStableContextValue<S extends string = string> {
  readonly state: ResponsiveMenuStableState<S>
  readonly actions: ResponsiveMenuActions
}

export interface ResponsiveMenuContextValue<S extends string = string> {
  readonly state: ResponsiveMenuState<S>
  readonly actions: ResponsiveMenuActions
}

const ResponsiveMenuStableContext =
  /*#__PURE__*/ createContext<ResponsiveMenuStableContextValue | null>(null)

const ResponsiveMenuContext =
  /*#__PURE__*/ createContext<ResponsiveMenuContextValue | null>(null)

export function useResponsiveMenu<
  S extends string = string,
>(): ResponsiveMenuContextValue<S> {
  return useRequiredContext(
    ResponsiveMenuContext,
    "useResponsiveMenu",
    "a ResponsiveMenuProvider",
  ) as ResponsiveMenuContextValue<S>
}

export function useOptionalResponsiveMenu<
  S extends string = string,
>(): ResponsiveMenuContextValue<S> | null {
  return use(ResponsiveMenuContext) as ResponsiveMenuContextValue<S> | null
}

export function useOptionalResponsiveMenuStable<
  S extends string = string,
>(): ResponsiveMenuStableContextValue<S> | null {
  return use(
    ResponsiveMenuStableContext,
  ) as ResponsiveMenuStableContextValue<S> | null
}

export const ResponsiveMenuDisabledContext =
  /*#__PURE__*/ createContext<boolean>(false)

export function useResponsiveMenuDisabled(): boolean {
  return use(ResponsiveMenuDisabledContext)
}

export interface ResponsiveMenuProviderProps<S extends string = string> {
  readonly surface?: S | undefined
  readonly edge?: EdgeDirection | undefined
  readonly open?: boolean | undefined
  readonly isOpenControlled?: boolean | undefined
  readonly isSubmenu?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly closeAll?: (() => boolean | void) | undefined
  readonly closeCurrent?: (() => void) | undefined
  readonly drilldownController?: DrilldownController | undefined
  readonly children: ReactNode
}

export function ResponsiveMenuProvider<S extends string = string>({
  surface: surfaceProp,
  edge: edgeProp,
  open: openProp,
  isOpenControlled: isOpenControlledProp,
  isSubmenu: isSubmenuProp,
  loopFocus: loopFocusProp,
  closeParentOnEsc: closeParentOnEscProp,
  disabled: disabledProp,
  closeAll: closeAllProp,
  closeCurrent: closeCurrentProp,
  drilldownController: drilldownControllerProp,
  children,
}: ResponsiveMenuProviderProps<S>) {
  const defaultEdge = useResponsiveDefaultEdge()
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayActions = useOptionalResponsiveOverlayActions()
  const overlayOpen = useOptionalResponsiveOverlayOpen()
  const parentMenuStable = useOptionalResponsiveMenuStable()
  const parentMenuContext = useOptionalResponsiveMenu()
  const parentDisabled = use(ResponsiveMenuDisabledContext)
  const parentBridge = use(DrilldownControllerContext)

  const resolvedSurface: string =
    surfaceProp ??
    parentMenuStable?.state.surface ??
    overlaySurface?.surface ??
    "drawer"
  const rawEdge =
    edgeProp !== undefined
      ? edgeProp
      : (parentMenuStable?.state.edge ??
        getResolvedSurfaceEdge(overlaySurface?.resolved))
  const resolvedEdge =
    resolvedSurface === "drawer" || resolvedSurface === "sheet"
      ? resolveSurfaceEdge(resolvedSurface, rawEdge, defaultEdge)
      : rawEdge
  const resolvedOpen =
    openProp ?? parentMenuContext?.state.open ?? overlayOpen ?? false
  const resolvedIsSubmenu =
    isSubmenuProp ?? parentMenuStable?.state.isSubmenu ?? false
  const resolvedLoopFocus =
    loopFocusProp ?? parentMenuStable?.state.loopFocus ?? true
  const resolvedCloseParentOnEsc =
    closeParentOnEscProp ?? parentMenuStable?.state.closeParentOnEsc ?? false
  const resolvedIsOpenControlled =
    isOpenControlledProp ?? parentMenuStable?.state.isOpenControlled ?? false
  const resolvedDisabled = parentDisabled || Boolean(disabledProp)

  const resolvedCloseAll =
    closeAllProp ??
    parentMenuStable?.actions.closeAll ??
    overlayActions?.actions.close ??
    NOOP
  const resolvedCloseCurrent =
    closeCurrentProp ??
    parentMenuStable?.actions.closeCurrent ??
    resolvedCloseAll

  const actionsValue = useMemo<ResponsiveMenuActions>(
    () => ({
      closeAll: resolvedCloseAll,
      closeCurrent: resolvedCloseCurrent,
    }),
    [resolvedCloseAll, resolvedCloseCurrent],
  )

  const stableValue = useMemo<ResponsiveMenuStableContextValue>(
    () => ({
      state: {
        surface: resolvedSurface,
        edge: resolvedEdge,
        isSubmenu: resolvedIsSubmenu,
        loopFocus: resolvedLoopFocus,
        closeParentOnEsc: resolvedCloseParentOnEsc,
        isOpenControlled: resolvedIsOpenControlled,
      },
      actions: actionsValue,
    }),
    [
      actionsValue,
      resolvedCloseParentOnEsc,
      resolvedEdge,
      resolvedIsOpenControlled,
      resolvedIsSubmenu,
      resolvedLoopFocus,
      resolvedSurface,
    ],
  )

  const value = useMemo<ResponsiveMenuContextValue>(
    () => ({
      state: {
        ...stableValue.state,
        open: resolvedOpen,
      },
      actions: actionsValue,
    }),
    [actionsValue, resolvedOpen, stableValue.state],
  )

  const bridgeController = drilldownControllerProp ?? parentBridge

  const content = (
    <ResponsiveMenuDisabledContext value={resolvedDisabled}>
      <ResponsiveMenuStableContext value={stableValue}>
        <ResponsiveMenuContext value={value}>{children}</ResponsiveMenuContext>
      </ResponsiveMenuStableContext>
    </ResponsiveMenuDisabledContext>
  )

  if (bridgeController !== null) {
    return (
      <DrilldownControllerContext value={bridgeController}>
        {content}
      </DrilldownControllerContext>
    )
  }

  return content
}

export interface ResponsiveAdaptedMenuRootProps<
  S extends string = string,
  Payload = unknown,
> {
  readonly overlayContextValue: ResponsiveOverlayContextValue<S, Payload>
  readonly surface: S
  readonly edge?: EdgeDirection | undefined
  readonly open: boolean
  readonly isOpenControlled?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly swipeDirection?: DrawerSwipeDirection | undefined
  readonly loopFocus?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly closeAll?: (() => boolean | void) | undefined
  readonly drilldownController: DrilldownController
  readonly drawerProps?: ResponsiveDrawerOptions | undefined
  readonly sheetProps?: ResponsiveSheetOptions | undefined
  readonly onDrawerOpenChange?:
    | ((
        open: boolean,
        eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onSheetOpenChange?:
    | ((
        open: boolean,
        eventDetails: DialogPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly drawerHandle?: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle?: DialogPrimitive.Handle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly snapPointsProps?: DrawerSnapPointsConfig | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Shared menu root wiring `<ResponsiveOverlayProvider>`, `<ResponsiveMenuProvider>`
 * (including `disabled` -> `ResponsiveMenuDisabledContext` and `drilldownController`
 * bridging), and `<ResponsiveAdaptedOverlayRoot>` when `surface` is `"drawer"` or
 * `"sheet"`. On a Native Surface, renders `children` directly inside the providers.
 */
export function ResponsiveAdaptedMenuRoot<
  S extends string = string,
  Payload = unknown,
>({
  overlayContextValue,
  surface,
  edge,
  open,
  isOpenControlled,
  modal,
  swipeDirection,
  loopFocus,
  closeParentOnEsc,
  disabled,
  closeAll,
  drilldownController,
  drawerProps,
  sheetProps,
  onDrawerOpenChange,
  onSheetOpenChange,
  onOpenChangeComplete,
  actionsRef,
  drawerHandle,
  sheetHandle,
  triggerId,
  defaultTriggerId,
  snapPointsProps,
  children,
}: ResponsiveAdaptedMenuRootProps<S, Payload>) {
  const adaptedSurface: "drawer" | "sheet" | null =
    surface === "drawer" ? "drawer" : surface === "sheet" ? "sheet" : null

  return (
    <ResponsiveOverlayProvider value={overlayContextValue}>
      <ResponsiveMenuProvider
        surface={surface}
        edge={adaptedSurface !== null ? edge : undefined}
        open={open}
        isOpenControlled={isOpenControlled}
        loopFocus={loopFocus}
        closeParentOnEsc={closeParentOnEsc}
        disabled={disabled}
        closeAll={closeAll}
        drilldownController={drilldownController}
      >
        {adaptedSurface !== null ? (
          <ResponsiveAdaptedOverlayRoot
            surface={adaptedSurface}
            open={open}
            modal={modal}
            swipeDirection={
              adaptedSurface === "drawer" ? swipeDirection : undefined
            }
            showSwipeHandle={drawerProps?.showSwipeHandle}
            drawerDisablePointerDismissal={drawerProps?.disablePointerDismissal}
            sheetDisablePointerDismissal={sheetProps?.disablePointerDismissal}
            onDrawerOpenChange={onDrawerOpenChange}
            onSheetOpenChange={onSheetOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={actionsRef}
            drawerHandle={drawerHandle}
            sheetHandle={sheetHandle}
            triggerId={triggerId}
            defaultTriggerId={defaultTriggerId}
            snapPointsProps={snapPointsProps}
          >
            {children}
          </ResponsiveAdaptedOverlayRoot>
        ) : (
          children
        )}
      </ResponsiveMenuProvider>
    </ResponsiveOverlayProvider>
  )
}
