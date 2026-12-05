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
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import { cn } from "cn"
import {
  createOverlayChangeEventDetails,
  useIsomorphicLayoutEffect,
  useOptionalResponsiveOverlay,
  useOptionalResponsiveOverlayActions,
  useOptionalResponsiveOverlaySurface,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  getResolvedSurfaceEdge,
  resolveSurfaceEdge,
  warnDevOnce,
  type EdgeDirection,
  type ResponsiveConfig,
} from "@/lib/responsive-engine"

const warnedStandaloneActionSheetChrome = new Set<string>()
const SR_ONLY_TOKEN_RE = /(?:^|\s)sr-only(?=$|\s)/
const NOT_SR_ONLY_TOKEN_RE = /(?:^|\s)not-sr-only(?=$|\s)/
const EDITABLE_ARIA_ROLES = new Set([
  "textbox",
  "combobox",
  "searchbox",
  "spinbutton",
])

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
  if (hasSrOnlyClassString(className)) {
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
    if (hasSrOnlyClassString(render.props.className)) {
      return true
    }
  }
  return false
}

export function renderInOptionalActionSheetSlot(
  content: ReactNode,
  hasSlotHost: boolean,
  targetSlot: HTMLDivElement | null | undefined,
): ReactNode {
  if (!hasSlotHost) {
    return content
  }
  if (targetSlot !== null && targetSlot !== undefined) {
    return createPortal(content, targetSlot)
  }
  return typeof document === "undefined" ? content : null
}

export function useSlotRegistrationCounter(): {
  readonly count: number
  readonly register: () => () => void
} {
  const [count, setCount] = useState(0)
  const register = useCallback(() => {
    setCount((prev) => prev + 1)
    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      setCount((prev) => Math.max(0, prev - 1))
    }
  }, [])
  return { count, register }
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
      `[shadcn-extended] <${part}> rendered outside <ActionSheetHeader> without \`sr-only\`. Wrap visible Action Sheet titles and descriptions inside <ActionSheetHeader> (or the corresponding *Header part) so Drawer/Sheet chrome padding and close-button clearance apply.`,
    )
  }, [canRender, className, elementRef, insideHeader, part])
}

function noop(): void {}

export function subscribeNoop(): () => void {
  return noop
}

export const ACTION_SHEET_ROW_BASE_CLASS =
  "group/action-sheet-item relative flex min-h-11 w-full cursor-default items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-popover-foreground outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground not-data-[variant=destructive]:focus-visible:**:text-accent-foreground active:bg-accent/80 data-inset:pl-9 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

export const ACTION_SHEET_DESTRUCTIVE_CLASS =
  "data-[variant=destructive]:text-destructive data-[variant=destructive]:hover:bg-destructive/10 data-[variant=destructive]:hover:text-destructive dark:data-[variant=destructive]:hover:bg-destructive/20 data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive dark:data-[variant=destructive]:focus:bg-destructive/20 data-[variant=destructive]:focus-visible:bg-destructive/10 data-[variant=destructive]:focus-visible:text-destructive dark:data-[variant=destructive]:focus-visible:bg-destructive/20 data-[variant=destructive]:*:[svg]:text-destructive"

export const MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) {
    return false
  }
  let current: Element | null =
    target instanceof Element ? target : target.parentElement
  let contentEditableBlocked = false
  while (current !== null) {
    const tagName = current.tagName.toUpperCase()
    if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
      return true
    }
    const role = current.getAttribute("role")?.trim().toLowerCase()
    if (role !== undefined && EDITABLE_ARIA_ROLES.has(role)) {
      return true
    }
    if (!contentEditableBlocked) {
      if (current instanceof HTMLElement && current.isContentEditable) {
        return true
      }
      const attr = current.getAttribute("contenteditable")?.toLowerCase()
      if (attr === "false") {
        contentEditableBlocked = true
      } else if (attr === "" || attr === "true" || attr === "plaintext-only") {
        return true
      }
    }
    current = current.parentElement
  }
  return false
}

export function isRtlElement(element: HTMLElement): boolean {
  if (typeof window === "undefined") {
    return false
  }
  return window.getComputedStyle(element).direction === "rtl"
}

export function getEnabledMenuItems(container: HTMLElement): HTMLElement[] {
  const candidates = container.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)
  const items: HTMLElement[] = []

  for (const candidate of candidates) {
    if (candidate.closest('[role="menu"]') !== container) {
      continue
    }
    if (candidate.closest("[hidden]") !== null) {
      continue
    }
    if (
      candidate.hasAttribute("disabled") ||
      candidate.getAttribute("aria-disabled") === "true" ||
      candidate.hasAttribute("data-disabled")
    ) {
      continue
    }
    items.push(candidate)
  }

  return items
}

export function handleActionSheetRowKeyDown(
  event: KeyboardEvent<HTMLElement>,
  disabled: boolean,
): void {
  if (
    !(event.target instanceof Node) ||
    !event.currentTarget.contains(event.target) ||
    isEditableElement(event.target)
  ) {
    return
  }

  if (disabled) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
    }
    return
  }

  const tagName = event.currentTarget.tagName
  const isButtonEl = tagName === "BUTTON"
  const isAnchorWithHref =
    tagName === "A" && event.currentTarget.hasAttribute("href")

  if (event.key === " " && !isButtonEl) {
    event.preventDefault()
    event.currentTarget.click()
    return
  }

  if (event.key === "Enter" && !isButtonEl && !isAnchorWithHref) {
    event.preventDefault()
    event.currentTarget.click()
  }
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
  const { defaultEdge } = useResponsiveConfig()
  return resolveMenuSurfaceAttrs(menuContext, defaultEdge)
}

export interface ActionSheetEscapeDismissTarget<
  TDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
> {
  readonly getDepth: () => number
  readonly pop: (eventDetails?: ResponsiveOverlayChangeEventDetails) => boolean
  readonly onOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
}

/**
 * Pure Sheet `onOpenChange` Escape / CloseWatcher interceptor (per ADR-0006).
 * Intercepts `!open && (reason === "escape-key" || reason === "close-watcher")`
 * via `details.cancel()` when `depth > 0` to pop a single drill-down level
 * instead of closing the enclosing Sheet. Never relies on React `stopPropagation()`.
 */
export function interceptActionSheetEscapeDismiss<
  TDetails extends ResponsiveOverlayChangeEventDetails,
>(
  nextOpen: boolean,
  details: TDetails,
  target: ActionSheetEscapeDismissTarget<TDetails>,
): boolean {
  if (
    !nextOpen &&
    (details.reason === "escape-key" || details.reason === "close-watcher") &&
    target.getDepth() > 0
  ) {
    details.cancel()
    target.pop(
      createOverlayChangeEventDetails({
        reason:
          details.reason === "close-watcher" ? "close-watcher" : "escape-key",
        event: details.event,
        trigger: details.trigger,
      }),
    )
    return true
  }

  target.onOpenChange?.(nextOpen, details)
  return false
}

export interface ActionSheetDrilldownControllerBinding {
  readonly getDepth: () => number
  readonly pop: (eventDetails?: ResponsiveOverlayChangeEventDetails) => boolean
  readonly reset: (eventDetails?: ResponsiveOverlayChangeEventDetails) => void
}

export interface ActionSheetDrilldownController {
  readonly getDepth: () => number
  readonly pop: (eventDetails?: ResponsiveOverlayChangeEventDetails) => boolean
  readonly reset: (eventDetails?: ResponsiveOverlayChangeEventDetails) => void
  readonly handleSheetOpenChange: <
    TDetails extends ResponsiveOverlayChangeEventDetails,
  >(
    nextOpen: boolean,
    details: TDetails,
    onOpenChange?: (open: boolean, details: TDetails) => void,
    options?: { readonly isOpenControlled?: boolean | undefined },
  ) => boolean
  readonly bind: (
    binding: ActionSheetDrilldownControllerBinding | null,
  ) => () => void
}

/**
 * Stable ref-backed controller connecting an enclosing `<Sheet onOpenChange>`
 * to an `<ActionSheetDrilldownProvider>` mounted inside `<SheetContent>`.
 */
export function useActionSheetDrilldownController(): ActionSheetDrilldownController {
  const bindingRef = useRef<ActionSheetDrilldownControllerBinding | null>(null)

  return useMemo<ActionSheetDrilldownController>(() => {
    const getDepth = () => bindingRef.current?.getDepth() ?? 0
    const pop = (eventDetails?: ResponsiveOverlayChangeEventDetails) =>
      bindingRef.current?.pop(eventDetails) ?? false
    const reset = (eventDetails?: ResponsiveOverlayChangeEventDetails) => {
      bindingRef.current?.reset(eventDetails)
    }

    return {
      getDepth,
      pop,
      reset,
      handleSheetOpenChange(nextOpen, details, onOpenChange, options) {
        const intercepted = interceptActionSheetEscapeDismiss(
          nextOpen,
          details,
          {
            getDepth,
            pop,
            onOpenChange,
          },
        )
        if (
          !intercepted &&
          !nextOpen &&
          !details.isCanceled &&
          options?.isOpenControlled !== true
        ) {
          reset(
            createOverlayChangeEventDetails({
              reason: details.reason,
              event: details.event,
              trigger: details.trigger,
            }),
          )
        }
        return intercepted
      },
      bind(binding) {
        bindingRef.current = binding
        return () => {
          if (bindingRef.current === binding) {
            bindingRef.current = null
          }
        }
      },
    }
  }, [])
}

export interface UseMenuAdaptedOpenChangeHandlersOptions<
  TDrawerDetails extends ResponsiveOverlayChangeEventDetails,
  TSheetDetails extends ResponsiveOverlayChangeEventDetails,
> {
  readonly disabled: boolean
  readonly drilldownController: ActionSheetDrilldownController
  readonly onOpenChange: (
    nextOpen: boolean,
    eventDetails: TDrawerDetails | TSheetDetails,
  ) => void
}

/**
 * Shared Drawer & Sheet `onOpenChange` guards for menu overlays:
 * - Blocks opens when `disabled` is true via `eventDetails.cancel()`.
 * - Intercepts `Escape` / `close-watcher` on Sheet to pop one Action Sheet
 *   drill-down level before allowing the root Sheet to dismiss.
 */
export function useMenuAdaptedOpenChangeHandlers<
  TDrawerDetails extends ResponsiveOverlayChangeEventDetails,
  TSheetDetails extends ResponsiveOverlayChangeEventDetails,
>({
  disabled,
  drilldownController,
  onOpenChange,
}: UseMenuAdaptedOpenChangeHandlersOptions<TDrawerDetails, TSheetDetails>) {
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
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        onOpenChange,
      )
    },
    [disabled, drilldownController, onOpenChange],
  )

  return { handleDrawerOpenChange, handleSheetOpenChange }
}

export interface UseNestedDrawerFinalFocusOptions {
  readonly parentOpen: boolean
  readonly getTriggerElement: () => HTMLElement | null
  readonly closingAllRef?: RefObject<boolean> | undefined
  readonly userFinalFocus?: ResponsiveOverlayFinalFocus | undefined
}

/**
 * Shared nested Drawer `finalFocus` resolver for `ActionSheetSubContent`,
 * `ResponsiveFilters`, and `ResponsiveNavigationMenuDrilldown`:
 * - Returns `false` when closing the entire overlay stack so the root overlay
 *   can restore focus cleanly to the root trigger.
 * - Otherwise restores focus to the originating nested trigger when connected.
 */
export function useNestedDrawerFinalFocus({
  parentOpen,
  getTriggerElement,
  closingAllRef,
  userFinalFocus,
}: UseNestedDrawerFinalFocusOptions): ResponsiveOverlayFinalFocus {
  const parentOpenRef = useRef(parentOpen)
  const getTriggerElementRef = useRef(getTriggerElement)
  const closingAllHolderRef = useRef(closingAllRef)

  useIsomorphicLayoutEffect(() => {
    parentOpenRef.current = parentOpen
    getTriggerElementRef.current = getTriggerElement
    closingAllHolderRef.current = closingAllRef
  }, [closingAllRef, getTriggerElement, parentOpen])

  const defaultFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    if (closingAllHolderRef.current?.current || !parentOpenRef.current) {
      return false
    }
    const triggerEl = getTriggerElementRef.current()
    if (triggerEl !== null && triggerEl.isConnected) {
      return triggerEl
    }
    return true
  }, [])

  return userFinalFocus !== undefined ? userFinalFocus : defaultFinalFocus
}

const ActionSheetDrilldownBridgeContext =
  createContext<ActionSheetDrilldownController | null>(null)

export interface ResponsiveMenuStableState<S extends string = string> {
  readonly surface: S
  readonly edge: EdgeDirection | undefined
  readonly isSubmenu: boolean
  readonly loopFocus: boolean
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
  createContext<ResponsiveMenuStableContextValue | null>(null)

const ResponsiveMenuContext = createContext<ResponsiveMenuContextValue | null>(
  null,
)

export function useResponsiveMenu<
  S extends string = string,
>(): ResponsiveMenuContextValue<S> {
  const context = use(ResponsiveMenuContext)
  if (context === null) {
    throw new Error(
      "useResponsiveMenu must be used within a ResponsiveMenuProvider.",
    )
  }
  return context as ResponsiveMenuContextValue<S>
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

export interface ResponsiveMenuProviderProps<S extends string = string> {
  readonly surface?: S | undefined
  readonly edge?: EdgeDirection | undefined
  readonly open?: boolean | undefined
  readonly isSubmenu?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly closeAll?: (() => boolean | void) | undefined
  readonly closeCurrent?: (() => void) | undefined
  readonly drilldownController?: ActionSheetDrilldownController | undefined
  readonly children: ReactNode
}

export function ResponsiveMenuProvider<S extends string = string>({
  surface: surfaceProp,
  edge: edgeProp,
  open: openProp,
  isSubmenu: isSubmenuProp,
  loopFocus: loopFocusProp,
  closeAll: closeAllProp,
  closeCurrent: closeCurrentProp,
  drilldownController: drilldownControllerProp,
  children,
}: ResponsiveMenuProviderProps<S>) {
  const { defaultEdge } = useResponsiveConfig()
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayActions = useOptionalResponsiveOverlayActions()
  const overlayContext = useOptionalResponsiveOverlay()
  const parentMenuStable = useOptionalResponsiveMenuStable()
  const parentMenuContext = useOptionalResponsiveMenu()
  const parentBridge = use(ActionSheetDrilldownBridgeContext)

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
    openProp ??
    parentMenuContext?.state.open ??
    overlayContext?.state.open ??
    false
  const resolvedIsSubmenu =
    isSubmenuProp ?? parentMenuStable?.state.isSubmenu ?? false
  const resolvedLoopFocus =
    loopFocusProp ?? parentMenuStable?.state.loopFocus ?? true

  const resolvedCloseAll =
    closeAllProp ??
    parentMenuStable?.actions.closeAll ??
    overlayActions?.actions.close ??
    noop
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
      },
      actions: actionsValue,
    }),
    [
      actionsValue,
      resolvedEdge,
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
    <ResponsiveMenuStableContext value={stableValue}>
      <ResponsiveMenuContext value={value}>{children}</ResponsiveMenuContext>
    </ResponsiveMenuStableContext>
  )

  if (bridgeController !== null) {
    return (
      <ActionSheetDrilldownBridgeContext value={bridgeController}>
        {content}
      </ActionSheetDrilldownBridgeContext>
    )
  }

  return content
}

export interface ActionSheetDrilldownEntry {
  readonly id: string
  readonly title: string
  readonly triggerElement: HTMLElement | null
  readonly onRequestClose?:
    | ((
        eventDetails: ResponsiveOverlayChangeEventDetails,
        context?: { readonly isReset?: boolean },
      ) => void)
    | undefined
  readonly onBeforeClose?:
    ((eventDetails: ResponsiveOverlayChangeEventDetails) => void) | undefined
  readonly onAfterClose?:
    ((eventDetails: ResponsiveOverlayChangeEventDetails) => void) | undefined
}

export interface ActionSheetDrilldownRemoveOptions {
  readonly notify?: boolean | undefined
}

export interface ActionSheetDrilldownState {
  readonly path: readonly ActionSheetDrilldownEntry[]
  readonly depth: number
  readonly activeId: string | null
  readonly rootSectionId: string | null
}

export interface ActionSheetDrilldownActions {
  readonly push: (entry: ActionSheetDrilldownEntry) => void
  readonly pop: (eventDetails?: ResponsiveOverlayChangeEventDetails) => boolean
  readonly remove: (
    id: string,
    options?: ActionSheetDrilldownRemoveOptions,
  ) => boolean
  readonly reset: (eventDetails?: ResponsiveOverlayChangeEventDetails) => void
}

export interface ActionSheetDrilldownMeta {
  readonly slotElement: HTMLDivElement | null
  readonly setBackButtonElement: (
    id: string,
    element: HTMLButtonElement | null,
  ) => void
  readonly setTriggerElement: (id: string, element: HTMLElement | null) => void
}

export interface ActionSheetDrilldownContextValue {
  readonly state: ActionSheetDrilldownState
  readonly actions: ActionSheetDrilldownActions
  readonly meta: ActionSheetDrilldownMeta
}

export const ActionSheetDrilldownContext =
  createContext<ActionSheetDrilldownContextValue | null>(null)

export interface ActionSheetDrilldownStableValue {
  readonly actions: ActionSheetDrilldownActions
  readonly setBackButtonElement: (
    id: string,
    element: HTMLButtonElement | null,
  ) => void
  readonly setTriggerElement: (id: string, element: HTMLElement | null) => void
  readonly flushPendingPopFocus: () => void
}

export const ActionSheetDrilldownStableContext =
  createContext<ActionSheetDrilldownStableValue | null>(null)

export function useOptionalActionSheetDrilldown(): ActionSheetDrilldownContextValue | null {
  return use(ActionSheetDrilldownContext)
}

const EMPTY_DRILLDOWN_PATH: readonly ActionSheetDrilldownEntry[] =
  Object.freeze([])

export interface ActionSheetDrilldownProviderProps {
  readonly controlledSectionId?: string | null | undefined
  readonly initialSectionId?: string | null | undefined
  readonly onRootSectionChange?:
    | ((
        sectionId: string | null,
        eventDetails?: ResponsiveOverlayChangeEventDetails,
      ) => void)
    | undefined
  readonly controller?: ActionSheetDrilldownController | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}

export function ActionSheetDrilldownProvider({
  controlledSectionId,
  initialSectionId,
  onRootSectionChange,
  controller: controllerProp,
  className,
  children,
}: ActionSheetDrilldownProviderProps) {
  const bridgeController = use(ActionSheetDrilldownBridgeContext)
  const resolvedController = controllerProp ?? bridgeController
  const isControlled = controlledSectionId !== undefined

  const [internalPath, setInternalPath] = useState<
    readonly ActionSheetDrilldownEntry[]
  >(() =>
    initialSectionId != null && initialSectionId.length > 0
      ? [{ id: initialSectionId, title: "", triggerElement: null }]
      : EMPTY_DRILLDOWN_PATH,
  )
  const [entryTitles, setEntryTitles] = useState<
    Readonly<Record<string, string>>
  >({})
  const [slotElement, setSlotElement] = useState<HTMLDivElement | null>(null)

  const [prevControlledSectionId, setPrevControlledSectionId] =
    useState(controlledSectionId)
  if (isControlled && prevControlledSectionId !== controlledSectionId) {
    setPrevControlledSectionId(controlledSectionId)
    if (
      controlledSectionId === null ||
      internalPath[0]?.id !== controlledSectionId
    ) {
      setInternalPath(EMPTY_DRILLDOWN_PATH)
    }
  }

  const effectivePath = useMemo<readonly ActionSheetDrilldownEntry[]>(() => {
    if (!isControlled) {
      return internalPath
    }
    if (controlledSectionId === null) {
      return EMPTY_DRILLDOWN_PATH
    }
    if (internalPath[0]?.id === controlledSectionId) {
      return internalPath
    }
    return [
      {
        id: controlledSectionId,
        title: entryTitles[controlledSectionId] ?? "",
        triggerElement: null,
      },
    ]
  }, [controlledSectionId, entryTitles, internalPath, isControlled])

  const effectivePathRef =
    useRef<readonly ActionSheetDrilldownEntry[]>(effectivePath)
  const prevPathRef =
    useRef<readonly ActionSheetDrilldownEntry[]>(EMPTY_DRILLDOWN_PATH)
  const pendingPopFocusRef = useRef<HTMLElement | null>(null)
  const pendingPushFocusIdRef = useRef<string | null>(null)
  const backButtonsRef = useRef<Map<string, HTMLButtonElement>>(new Map())
  const triggerElementsRef = useRef<Map<string, HTMLElement>>(new Map())
  const isMountedRef = useRef<boolean>(true)
  const onRootSectionChangeRef = useRef(onRootSectionChange)

  useIsomorphicLayoutEffect(() => {
    onRootSectionChangeRef.current = onRootSectionChange
  }, [onRootSectionChange])

  useIsomorphicLayoutEffect(() => {
    effectivePathRef.current = effectivePath
  }, [effectivePath])

  useIsomorphicLayoutEffect(() => {
    isMountedRef.current = true
    const backButtons = backButtonsRef.current
    const triggerElements = triggerElementsRef.current
    return () => {
      isMountedRef.current = false
      backButtons.clear()
      triggerElements.clear()
    }
  }, [])

  const flushPendingPopFocus = useCallback(() => {
    const target = pendingPopFocusRef.current
    if (target === null) {
      return
    }
    if (!target.isConnected) {
      pendingPopFocusRef.current = null
      return
    }
    if (target.closest("[hidden]") !== null) {
      return
    }
    pendingPopFocusRef.current = null
    if (document.activeElement !== target) {
      target.focus()
    }
  }, [])

  useIsomorphicLayoutEffect(() => {
    const prevPath = prevPathRef.current
    prevPathRef.current = effectivePath

    if (effectivePath.length < prevPath.length) {
      pendingPushFocusIdRef.current = null
      const poppedEntry = prevPath[prevPath.length - 1]
      if (pendingPopFocusRef.current === null && poppedEntry !== undefined) {
        const fallback = triggerElementsRef.current.get(poppedEntry.id) ?? null
        if (fallback !== null && document.activeElement !== fallback) {
          pendingPopFocusRef.current = fallback
        }
      }
      flushPendingPopFocus()
      return
    }

    const nextTop = effectivePath[effectivePath.length - 1]
    const prevTop = prevPath[prevPath.length - 1]
    const pushedOrChanged =
      nextTop !== undefined &&
      (effectivePath.length > prevPath.length || nextTop.id !== prevTop?.id)

    if (pushedOrChanged) {
      pendingPopFocusRef.current = null
      pendingPushFocusIdRef.current = nextTop.id
    }

    const targetPushId = pendingPushFocusIdRef.current
    if (
      targetPushId !== null &&
      slotElement !== null &&
      nextTop?.id === targetPushId
    ) {
      const backButton = backButtonsRef.current.get(targetPushId)
      if (backButton !== undefined && backButton.isConnected) {
        pendingPushFocusIdRef.current = null
        backButton.focus()
      }
    }
  }, [effectivePath, flushPendingPopFocus, slotElement])

  const setTriggerElement = useCallback(
    (id: string, element: HTMLElement | null) => {
      if (element === null) {
        triggerElementsRef.current.delete(id)
      } else {
        triggerElementsRef.current.set(id, element)
      }
    },
    [],
  )

  const setBackButtonElement = useCallback(
    (id: string, element: HTMLButtonElement | null) => {
      if (element === null) {
        backButtonsRef.current.delete(id)
        return
      }
      backButtonsRef.current.set(id, element)
      if (pendingPushFocusIdRef.current === id && element.isConnected) {
        pendingPushFocusIdRef.current = null
        element.focus()
      }
    },
    [],
  )

  const push = useCallback(
    (entry: ActionSheetDrilldownEntry) => {
      const currentPath = effectivePathRef.current
      if (currentPath[currentPath.length - 1]?.id === entry.id) {
        return
      }
      pendingPopFocusRef.current = null
      if (entry.triggerElement !== null) {
        triggerElementsRef.current.set(entry.id, entry.triggerElement)
      }

      const stored: ActionSheetDrilldownEntry = {
        id: entry.id,
        title: entry.title,
        triggerElement: null,
        onRequestClose: entry.onRequestClose,
        onBeforeClose: entry.onBeforeClose,
        onAfterClose: entry.onAfterClose,
      }

      if (currentPath.length === 0) {
        if (entry.title.length > 0) {
          setEntryTitles((prev) =>
            prev[entry.id] === entry.title
              ? prev
              : { ...prev, [entry.id]: entry.title },
          )
        }
        if (!isControlled) {
          const nextPath = [stored]
          effectivePathRef.current = nextPath
          setInternalPath(nextPath)
        }
        onRootSectionChangeRef.current?.(entry.id)
        return
      }

      const nextPath = [...currentPath, stored]
      effectivePathRef.current = nextPath
      setInternalPath(nextPath)
    },
    [isControlled],
  )

  const pop = useCallback(
    (eventDetails?: ResponsiveOverlayChangeEventDetails): boolean => {
      const currentPath = effectivePathRef.current
      if (currentPath.length === 0) {
        return false
      }
      const popped = currentPath[currentPath.length - 1]
      const closeDetails =
        eventDetails ??
        createOverlayChangeEventDetails({ reason: "close-press" })

      if (popped?.onRequestClose !== undefined) {
        popped.onRequestClose(closeDetails)
        return !closeDetails.isCanceled
      }

      if (popped?.onBeforeClose !== undefined) {
        popped.onBeforeClose(closeDetails)
        if (closeDetails.isCanceled) {
          return false
        }
      }

      pendingPopFocusRef.current =
        popped !== undefined
          ? (triggerElementsRef.current.get(popped.id) ?? null)
          : null

      if (currentPath.length === 1) {
        if (!isControlled) {
          effectivePathRef.current = EMPTY_DRILLDOWN_PATH
          setInternalPath(EMPTY_DRILLDOWN_PATH)
        }
        popped?.onAfterClose?.(closeDetails)
        onRootSectionChangeRef.current?.(null, closeDetails)
        return true
      }

      const nextPath = currentPath.slice(0, -1)
      effectivePathRef.current = nextPath
      setInternalPath(nextPath)
      popped?.onAfterClose?.(closeDetails)
      return true
    },
    [isControlled],
  )

  const remove = useCallback(
    (
      targetId: string,
      options?: ActionSheetDrilldownRemoveOptions,
    ): boolean => {
      if (!isMountedRef.current) {
        return false
      }
      const currentPath = effectivePathRef.current
      const index = currentPath.findIndex((entry) => entry.id === targetId)
      if (index === -1) {
        return false
      }
      const shouldNotify = options?.notify ?? true
      const closeDetails = createOverlayChangeEventDetails({ reason: "none" })
      const removedEntries = currentPath.slice(index)
      const removed = currentPath[index]
      pendingPopFocusRef.current =
        removed !== undefined
          ? (triggerElementsRef.current.get(removed.id) ?? null)
          : null

      if (index === 0) {
        if (!isControlled) {
          effectivePathRef.current = EMPTY_DRILLDOWN_PATH
          setInternalPath(EMPTY_DRILLDOWN_PATH)
        }
        if (shouldNotify) {
          for (let i = removedEntries.length - 1; i >= 0; i -= 1) {
            removedEntries[i]?.onBeforeClose?.(closeDetails)
            removedEntries[i]?.onAfterClose?.(closeDetails)
          }
          onRootSectionChangeRef.current?.(null, closeDetails)
        }
        return true
      }

      const nextPath = currentPath.slice(0, index)
      effectivePathRef.current = nextPath
      setInternalPath(nextPath)
      if (shouldNotify) {
        for (let i = removedEntries.length - 1; i >= 0; i -= 1) {
          removedEntries[i]?.onBeforeClose?.(closeDetails)
          removedEntries[i]?.onAfterClose?.(closeDetails)
        }
      }
      return true
    },
    [isControlled],
  )

  const reset = useCallback(
    (eventDetails?: ResponsiveOverlayChangeEventDetails) => {
      const currentPath = effectivePathRef.current
      const closeDetails =
        eventDetails ?? createOverlayChangeEventDetails({ reason: "none" })
      pendingPopFocusRef.current = null
      pendingPushFocusIdRef.current = null
      if (!isControlled) {
        effectivePathRef.current = EMPTY_DRILLDOWN_PATH
        setInternalPath(EMPTY_DRILLDOWN_PATH)
      }

      for (let i = currentPath.length - 1; i >= 0; i -= 1) {
        const entry = currentPath[i]
        if (entry?.onRequestClose !== undefined) {
          entry.onRequestClose(closeDetails, { isReset: true })
        } else {
          entry?.onBeforeClose?.(closeDetails)
          entry?.onAfterClose?.(closeDetails)
        }
      }

      if (!isControlled && currentPath.length > 0) {
        onRootSectionChangeRef.current?.(null, closeDetails)
      }
    },
    [isControlled],
  )

  useIsomorphicLayoutEffect(() => {
    if (resolvedController === null) {
      return
    }
    return resolvedController.bind({
      getDepth: () => effectivePathRef.current.length,
      pop,
      reset,
    })
  }, [pop, reset, resolvedController])

  const depth = effectivePath.length
  const activeId = depth > 0 ? (effectivePath[depth - 1]?.id ?? null) : null
  const rootSectionId = depth > 0 ? (effectivePath[0]?.id ?? null) : null

  const actionsValue = useMemo<ActionSheetDrilldownActions>(
    () => ({
      push,
      pop,
      remove,
      reset,
    }),
    [pop, push, remove, reset],
  )

  const stableValue = useMemo<ActionSheetDrilldownStableValue>(
    () => ({
      actions: actionsValue,
      setBackButtonElement,
      setTriggerElement,
      flushPendingPopFocus,
    }),
    [
      actionsValue,
      flushPendingPopFocus,
      setBackButtonElement,
      setTriggerElement,
    ],
  )

  const contextValue = useMemo<ActionSheetDrilldownContextValue>(
    () => ({
      state: {
        path: effectivePath,
        depth,
        activeId,
        rootSectionId,
      },
      actions: actionsValue,
      meta: {
        slotElement,
        setBackButtonElement,
        setTriggerElement,
      },
    }),
    [
      actionsValue,
      activeId,
      depth,
      effectivePath,
      rootSectionId,
      setBackButtonElement,
      setTriggerElement,
      slotElement,
    ],
  )

  return (
    <ActionSheetDrilldownStableContext value={stableValue}>
      <ActionSheetDrilldownContext value={contextValue}>
        <div
          data-slot="action-sheet-drilldown"
          data-depth={depth}
          className={cn("relative flex min-h-0 flex-1 flex-col", className)}
        >
          <div
            data-slot="action-sheet-drilldown-root"
            hidden={depth > 0}
            className="flex min-h-0 flex-1 flex-col"
          >
            {children}
          </div>
          <div
            ref={setSlotElement}
            data-slot="action-sheet-drilldown-slot"
            hidden={depth === 0}
            className="flex min-h-0 flex-1 flex-col"
          />
        </div>
      </ActionSheetDrilldownContext>
    </ActionSheetDrilldownStableContext>
  )
}
