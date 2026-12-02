"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveSheetContentShell,
  isDevEnvironment,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOptionalResponsiveOverlay,
  useTitleRegistry,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import { Separator } from "@/components/ui/separator"
import {
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  toDrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
} from "@/lib/responsive-engine"

function noop(): void {}

function subscribeNoop(): () => void {
  return noop
}

const CHECK_ICON = <CheckIcon aria-hidden="true" />
const CHEVRON_RIGHT_ICON = (
  <ChevronRightIcon aria-hidden="true" className="ml-auto" />
)
const CHEVRON_LEFT_ICON = (
  <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
)

const ACTION_SHEET_ROW_BASE_CLASS =
  "group/action-sheet-item relative flex min-h-11 w-full cursor-default items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-popover-foreground outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground not-data-[variant=destructive]:focus-visible:**:text-accent-foreground active:bg-accent/80 data-inset:pl-9 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

const ACTION_SHEET_DESTRUCTIVE_CLASS =
  "data-[variant=destructive]:text-destructive data-[variant=destructive]:hover:bg-destructive/10 data-[variant=destructive]:hover:text-destructive dark:data-[variant=destructive]:hover:bg-destructive/20 data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive dark:data-[variant=destructive]:focus:bg-destructive/20 data-[variant=destructive]:focus-visible:bg-destructive/10 data-[variant=destructive]:focus-visible:text-destructive dark:data-[variant=destructive]:focus-visible:bg-destructive/20 data-[variant=destructive]:*:[svg]:text-destructive"

const ACTION_SHEET_SUB_BACK_BUTTON_CLASS =
  "relative shrink-0 gap-1 px-2 after:absolute after:-inset-1.5"

const MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

const TYPEAHEAD_RESET_MS = 500

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  const tagName = target.tagName
  return (
    tagName === "INPUT" ||
    tagName === "TEXTAREA" ||
    tagName === "SELECT" ||
    target.isContentEditable
  )
}

function isRtlElement(element: HTMLElement): boolean {
  if (typeof window === "undefined") {
    return false
  }
  return window.getComputedStyle(element).direction === "rtl"
}

function getEnabledMenuItems(container: HTMLElement): HTMLElement[] {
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

function getItemTypeaheadLabel(item: HTMLElement): string {
  const explicitLabel = item.getAttribute("data-label")
  if (explicitLabel !== null && explicitLabel.trim().length > 0) {
    return explicitLabel.trim().toLowerCase()
  }
  return (item.textContent ?? "").trim().toLowerCase()
}

function handleActionSheetRowKeyDown(
  event: KeyboardEvent<HTMLElement>,
  disabled: boolean,
): void {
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
  menuContext: ResponsiveMenuContextValue | null,
): {
  readonly "data-surface"?: string | undefined
  readonly "data-edge"?: EdgeDirection | undefined
} {
  if (menuContext === null) {
    return {}
  }
  const { surface, edge } = menuContext.state
  const resolvedEdge =
    edge ??
    (surface === "drawer"
      ? "bottom"
      : surface === "sheet"
        ? "right"
        : undefined)
  return {
    "data-surface": surface,
    ...(resolvedEdge !== undefined ? { "data-edge": resolvedEdge } : {}),
  }
}

// ---------------------------------------------------------------------------
// Sheet Drill-down Escape Interception, Controller Bridge & Lifecycle Hooks
// ---------------------------------------------------------------------------

export interface ActionSheetEscapeDismissTarget<
  TDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
> {
  readonly getDepth: () => number
  readonly pop: () => boolean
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
    target.pop()
    return true
  }

  target.onOpenChange?.(nextOpen, details)
  return false
}

export interface ActionSheetDrilldownControllerBinding {
  readonly getDepth: () => number
  readonly pop: () => boolean
  readonly reset: () => void
}

export interface ActionSheetDrilldownController {
  readonly getDepth: () => number
  readonly pop: () => boolean
  readonly reset: () => void
  readonly handleSheetOpenChange: <
    TDetails extends ResponsiveOverlayChangeEventDetails,
  >(
    nextOpen: boolean,
    details: TDetails,
    onOpenChange?: (open: boolean, details: TDetails) => void,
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
    const pop = () => bindingRef.current?.pop() ?? false
    const reset = () => {
      bindingRef.current?.reset()
    }

    return {
      getDepth,
      pop,
      reset,
      handleSheetOpenChange(nextOpen, details, onOpenChange) {
        const intercepted = interceptActionSheetEscapeDismiss(
          nextOpen,
          details,
          {
            getDepth,
            pop,
            onOpenChange,
          },
        )
        if (!intercepted && !nextOpen && !details.isCanceled) {
          reset()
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

/**
 * Resets an `ActionSheetDrilldownController` strictly when `surface` actually
 * changes across renders — never on initial mount, so `defaultOpen` /
 * controlled `open={true}` submenus on Sheet are preserved on mount.
 */
export function useSafeDrilldownReset(
  drilldownController: ActionSheetDrilldownController,
  surface: string,
): void {
  const prevSurfaceRef = useRef<string>(surface)

  useIsomorphicLayoutEffect(() => {
    if (prevSurfaceRef.current !== surface) {
      prevSurfaceRef.current = surface
      drilldownController.reset()
    }
  }, [drilldownController, surface])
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

// ---------------------------------------------------------------------------
// ResponsiveMenuContext (layered over ResponsiveOverlayContext)
// ---------------------------------------------------------------------------

export interface ResponsiveMenuState<S extends string = string> {
  readonly surface: S
  readonly edge: EdgeDirection | undefined
  readonly open: boolean
  readonly isSubmenu: boolean
  readonly loopFocus: boolean
}

export interface ResponsiveMenuActions {
  readonly closeAll: () => boolean | void
  readonly closeCurrent: () => void
}

export interface ResponsiveMenuContextValue<S extends string = string> {
  readonly state: ResponsiveMenuState<S>
  readonly actions: ResponsiveMenuActions
}

export const ResponsiveMenuContext =
  createContext<ResponsiveMenuContextValue | null>(null)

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
  const overlayContext = useOptionalResponsiveOverlay()
  const parentMenuContext = useOptionalResponsiveMenu()
  const parentBridge = use(ActionSheetDrilldownBridgeContext)

  const resolvedSurface: string =
    surfaceProp ??
    parentMenuContext?.state.surface ??
    overlayContext?.state.surface ??
    "drawer"
  const resolvedEdge =
    edgeProp !== undefined
      ? edgeProp
      : (parentMenuContext?.state.edge ?? overlayContext?.state.edge)
  const resolvedOpen =
    openProp ??
    parentMenuContext?.state.open ??
    overlayContext?.state.open ??
    false
  const resolvedIsSubmenu =
    isSubmenuProp ?? parentMenuContext?.state.isSubmenu ?? false
  const resolvedLoopFocus =
    loopFocusProp ?? parentMenuContext?.state.loopFocus ?? true

  const resolvedCloseAll =
    closeAllProp ??
    parentMenuContext?.actions.closeAll ??
    overlayContext?.actions.close ??
    noop
  const resolvedCloseCurrent =
    closeCurrentProp ??
    parentMenuContext?.actions.closeCurrent ??
    resolvedCloseAll

  const value = useMemo<ResponsiveMenuContextValue>(
    () => ({
      state: {
        surface: resolvedSurface,
        edge: resolvedEdge,
        open: resolvedOpen,
        isSubmenu: resolvedIsSubmenu,
        loopFocus: resolvedLoopFocus,
      },
      actions: {
        closeAll: resolvedCloseAll,
        closeCurrent: resolvedCloseCurrent,
      },
    }),
    [
      resolvedCloseAll,
      resolvedCloseCurrent,
      resolvedEdge,
      resolvedIsSubmenu,
      resolvedLoopFocus,
      resolvedOpen,
      resolvedSurface,
    ],
  )

  const bridgeController = drilldownControllerProp ?? parentBridge

  const content = (
    <ResponsiveMenuContext value={value}>{children}</ResponsiveMenuContext>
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

// ---------------------------------------------------------------------------
// ActionSheetDrilldownProvider (Single-portal Sheet drill-down stack)
// ---------------------------------------------------------------------------

export interface ActionSheetDrilldownEntry {
  readonly id: string
  readonly title: string
  readonly triggerElement: HTMLElement | null
  readonly onRequestClose?: (() => void) | undefined
  readonly onAfterClose?: (() => void) | undefined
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
  readonly pop: () => boolean
  readonly remove: (
    id: string,
    options?: ActionSheetDrilldownRemoveOptions,
  ) => boolean
  readonly reset: () => void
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

const ActionSheetDrilldownContext =
  createContext<ActionSheetDrilldownContextValue | null>(null)

interface ActionSheetDrilldownStableValue {
  readonly actions: ActionSheetDrilldownActions
  readonly setBackButtonElement: (
    id: string,
    element: HTMLButtonElement | null,
  ) => void
  readonly setTriggerElement: (id: string, element: HTMLElement | null) => void
}

const ActionSheetDrilldownStableContext =
  createContext<ActionSheetDrilldownStableValue | null>(null)

export function useActionSheetDrilldown(): ActionSheetDrilldownContextValue {
  const context = use(ActionSheetDrilldownContext)
  if (context === null) {
    throw new Error(
      "useActionSheetDrilldown must be used within an ActionSheetDrilldownProvider.",
    )
  }
  return context
}

export function useOptionalActionSheetDrilldown(): ActionSheetDrilldownContextValue | null {
  return use(ActionSheetDrilldownContext)
}

const EMPTY_DRILLDOWN_PATH: readonly ActionSheetDrilldownEntry[] =
  Object.freeze([])

interface StoredDrilldownEntry {
  readonly id: string
  readonly title: string
  readonly onRequestClose?: (() => void) | undefined
  readonly onAfterClose?: (() => void) | undefined
}

export interface ActionSheetDrilldownProviderProps {
  readonly controlledSectionId?: string | null | undefined
  readonly initialSectionId?: string | null | undefined
  readonly onRootSectionChange?:
    ((sectionId: string | null) => void) | undefined
  readonly controller?: ActionSheetDrilldownController | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}

/**
 * Single-portal drill-down stack mounted inside `<SheetContent>` (zero nested
 * `Sheet` portals or double backdrops). Marks inactive ancestor panels `hidden`
 * to keep React subtrees and checkbox/radio state alive across arbitrary depth,
 * portals active `SubContent` panels into an internal slot, coordinates Back /
 * `SubTrigger` focus handoff, and supports optional root-section sync props.
 */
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
    readonly StoredDrilldownEntry[]
  >(() =>
    initialSectionId != null && initialSectionId.length > 0
      ? [{ id: initialSectionId, title: "" }]
      : EMPTY_DRILLDOWN_PATH,
  )
  const [entryTitles, setEntryTitles] = useState<
    Readonly<Record<string, string>>
  >({})
  const [slotElement, setSlotElement] = useState<HTMLDivElement | null>(null)

  // Clear stale nested internalPath when controlledSectionId changes to null
  // or switches to a different root section.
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

  const effectiveStoredPath = useMemo<readonly StoredDrilldownEntry[]>(() => {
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
      },
    ]
  }, [controlledSectionId, entryTitles, internalPath, isControlled])

  const effectivePath = useMemo<readonly ActionSheetDrilldownEntry[]>(
    () =>
      effectiveStoredPath.map((entry) => ({
        id: entry.id,
        title: entry.title,
        triggerElement: null,
        onRequestClose: entry.onRequestClose,
        onAfterClose: entry.onAfterClose,
      })),
    [effectiveStoredPath],
  )

  const effectivePathRef =
    useRef<readonly StoredDrilldownEntry[]>(effectiveStoredPath)
  const prevPathRef =
    useRef<readonly StoredDrilldownEntry[]>(EMPTY_DRILLDOWN_PATH)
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
    effectivePathRef.current = effectiveStoredPath
  }, [effectiveStoredPath])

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

  // Coordinate Back button & SubTrigger focus handoff, including initial mount
  // with `initialSectionId` / `controlledSectionId` once `slotElement` mounts.
  useIsomorphicLayoutEffect(() => {
    const prevPath = prevPathRef.current
    prevPathRef.current = effectiveStoredPath

    if (effectiveStoredPath.length < prevPath.length) {
      pendingPushFocusIdRef.current = null
      const poppedEntry = prevPath[prevPath.length - 1]
      const target =
        pendingPopFocusRef.current ??
        (poppedEntry !== undefined
          ? (triggerElementsRef.current.get(poppedEntry.id) ?? null)
          : null)
      pendingPopFocusRef.current = null
      if (target !== null && target.isConnected) {
        target.focus()
      }
      return
    }

    const nextTop = effectiveStoredPath[effectiveStoredPath.length - 1]
    const prevTop = prevPath[prevPath.length - 1]
    const pushedOrChanged =
      nextTop !== undefined &&
      (effectiveStoredPath.length > prevPath.length ||
        nextTop.id !== prevTop?.id)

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
  }, [effectiveStoredPath, slotElement])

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

      const stored: StoredDrilldownEntry = {
        id: entry.id,
        title: entry.title,
        onRequestClose: entry.onRequestClose,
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

  const pop = useCallback((): boolean => {
    const currentPath = effectivePathRef.current
    if (currentPath.length === 0) {
      return false
    }
    const popped = currentPath[currentPath.length - 1]
    if (popped?.onRequestClose !== undefined) {
      popped.onRequestClose()
      return true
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
      popped?.onAfterClose?.()
      onRootSectionChangeRef.current?.(null)
      return true
    }

    const nextPath = currentPath.slice(0, -1)
    effectivePathRef.current = nextPath
    setInternalPath(nextPath)
    popped?.onAfterClose?.()
    return true
  }, [isControlled])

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
            removedEntries[i]?.onAfterClose?.()
          }
          onRootSectionChangeRef.current?.(null)
        }
        return true
      }

      const nextPath = currentPath.slice(0, index)
      effectivePathRef.current = nextPath
      setInternalPath(nextPath)
      if (shouldNotify) {
        for (let i = removedEntries.length - 1; i >= 0; i -= 1) {
          removedEntries[i]?.onAfterClose?.()
        }
      }
      return true
    },
    [isControlled],
  )

  const reset = useCallback(() => {
    const currentPath = effectivePathRef.current
    pendingPopFocusRef.current = null
    pendingPushFocusIdRef.current = null
    effectivePathRef.current = EMPTY_DRILLDOWN_PATH
    setInternalPath(EMPTY_DRILLDOWN_PATH)

    for (let i = currentPath.length - 1; i >= 0; i -= 1) {
      const entry = currentPath[i]
      if (entry?.onRequestClose !== undefined) {
        entry.onRequestClose()
      } else {
        entry?.onAfterClose?.()
      }
    }

    if (!isControlled && currentPath.length > 0) {
      onRootSectionChangeRef.current?.(null)
    }
  }, [isControlled])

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
    }),
    [actionsValue, setBackButtonElement, setTriggerElement],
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

// ---------------------------------------------------------------------------
// ActionSheetList Roving TabIndex Store & WAI-ARIA Menu List
// ---------------------------------------------------------------------------

interface ActionSheetRovingStore {
  readonly getActiveId: () => string | null
  readonly setActiveId: (id: string | null) => void
  readonly subscribe: (listener: () => void) => () => void
  readonly requestSync: () => void
  readonly bindSync: (syncFn: (() => void) | null) => void
}

function createActionSheetRovingStore(): ActionSheetRovingStore {
  let activeId: string | null = null
  let syncFn: (() => void) | null = null
  const listeners = new Set<() => void>()

  return {
    getActiveId() {
      return activeId
    },
    setActiveId(nextId: string | null) {
      if (activeId === nextId) {
        return
      }
      activeId = nextId
      for (const listener of listeners) {
        listener()
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    requestSync() {
      syncFn?.()
    },
    bindSync(nextSyncFn: (() => void) | null) {
      syncFn = nextSyncFn
    },
  }
}

const ActionSheetRovingContext = createContext<ActionSheetRovingStore | null>(
  null,
)

function useActionSheetRovingTabIndex(
  disabled: boolean,
  explicitTabIndex: number | undefined,
): {
  readonly itemId: string
  readonly tabIndex: number | undefined
} {
  const itemId = useId()
  const store = use(ActionSheetRovingContext)

  const isActive = useSyncExternalStore(
    store !== null ? store.subscribe : subscribeNoop,
    () => (store !== null ? store.getActiveId() === itemId : false),
    () => false,
  )

  useIsomorphicLayoutEffect(() => {
    if (store === null) {
      return
    }
    store.requestSync()
    return () => {
      store.requestSync()
    }
  }, [disabled, itemId, store])

  const resolvedTabIndex = disabled
    ? -1
    : explicitTabIndex !== undefined
      ? explicitTabIndex
      : store === null
        ? undefined
        : isActive
          ? 0
          : -1

  return {
    itemId,
    tabIndex: resolvedTabIndex,
  }
}

export interface ActionSheetListProps extends ComponentProps<"div"> {
  readonly loopFocus?: boolean | undefined
}

export function ActionSheetList({
  className,
  loopFocus: loopFocusProp,
  onKeyDown,
  onFocus,
  ref,
  ...props
}: ActionSheetListProps) {
  const menuContext = useOptionalResponsiveMenu()
  const resolvedLoopFocus =
    loopFocusProp ?? menuContext?.state.loopFocus ?? true
  const surfaceAttrs = resolveMenuSurfaceAttrs(menuContext)

  const [rovingStore] = useState<ActionSheetRovingStore>(() =>
    createActionSheetRovingStore(),
  )
  const listRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(listRef, ref)

  const typeaheadBufferRef = useRef<string>("")
  const typeaheadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const syncActiveItem = useCallback(() => {
    const container = listRef.current
    if (container === null) {
      return
    }
    const items = getEnabledMenuItems(container)
    if (items.length === 0) {
      rovingStore.setActiveId(null)
      return
    }
    const currentId = rovingStore.getActiveId()
    if (
      currentId !== null &&
      items.some((item) => item.dataset.actionSheetItemId === currentId)
    ) {
      return
    }
    rovingStore.setActiveId(items[0]?.dataset.actionSheetItemId ?? null)
  }, [rovingStore])

  useIsomorphicLayoutEffect(() => {
    rovingStore.bindSync(syncActiveItem)
    syncActiveItem()
    return () => {
      rovingStore.bindSync(null)
    }
  }, [rovingStore, syncActiveItem])

  useEffect(() => {
    return () => {
      if (typeaheadTimerRef.current !== null) {
        clearTimeout(typeaheadTimerRef.current)
        typeaheadTimerRef.current = null
      }
    }
  }, [])

  const focusMenuItem = useCallback(
    (item: HTMLElement | undefined) => {
      if (item === undefined) {
        return
      }
      const itemId = item.dataset.actionSheetItemId
      if (itemId !== undefined && itemId.length > 0) {
        rovingStore.setActiveId(itemId)
      }
      item.focus()
    },
    [rovingStore],
  )

  const handleFocus = (event: React.FocusEvent<HTMLDivElement>) => {
    onFocus?.(event)
    if (!(event.target instanceof HTMLElement)) {
      return
    }
    const item = event.target.closest<HTMLElement>(MENU_ITEM_SELECTOR)
    if (
      item === null ||
      item.closest('[role="menu"]') !== event.currentTarget
    ) {
      return
    }
    const itemId = item.dataset.actionSheetItemId
    if (itemId !== undefined && itemId.length > 0) {
      rovingStore.setActiveId(itemId)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) {
      return
    }

    if (isEditableElement(event.target)) {
      return
    }

    const items = getEnabledMenuItems(event.currentTarget)
    if (items.length === 0) {
      return
    }

    const active = document.activeElement
    const currentIndex =
      active instanceof HTMLElement ? items.indexOf(active) : -1

    if (event.key === "Home") {
      event.preventDefault()
      focusMenuItem(items[0])
      return
    }
    if (event.key === "End") {
      event.preventDefault()
      focusMenuItem(items[items.length - 1])
      return
    }
    if (event.key === "ArrowDown") {
      event.preventDefault()
      const nextIndex =
        currentIndex === -1
          ? 0
          : resolvedLoopFocus
            ? (currentIndex + 1) % items.length
            : Math.min(currentIndex + 1, items.length - 1)
      focusMenuItem(items[nextIndex])
      return
    }
    if (event.key === "ArrowUp") {
      event.preventDefault()
      const prevIndex =
        currentIndex === -1
          ? items.length - 1
          : resolvedLoopFocus
            ? (currentIndex - 1 + items.length) % items.length
            : Math.max(currentIndex - 1, 0)
      focusMenuItem(items[prevIndex])
      return
    }

    // Printable-character typeahead (ignoring initial Space so Space activates).
    if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      if (event.key === " " && typeaheadBufferRef.current.length === 0) {
        return
      }

      const keyLower = event.key.toLowerCase()
      const prevBuffer = typeaheadBufferRef.current
      const isRepeatedSingleChar =
        prevBuffer.length === 1 && prevBuffer === keyLower
      const nextBuffer = isRepeatedSingleChar
        ? keyLower
        : `${prevBuffer}${keyLower}`
      typeaheadBufferRef.current = nextBuffer

      if (typeaheadTimerRef.current !== null) {
        clearTimeout(typeaheadTimerRef.current)
      }
      typeaheadTimerRef.current = setTimeout(() => {
        typeaheadBufferRef.current = ""
        typeaheadTimerRef.current = null
      }, TYPEAHEAD_RESET_MS)

      const startIndex =
        nextBuffer.length === 1 ? currentIndex + 1 : Math.max(currentIndex, 0)

      let match: HTMLElement | undefined
      for (let offset = 0; offset < items.length; offset += 1) {
        const candidate = items[(startIndex + offset) % items.length]
        if (
          candidate !== undefined &&
          getItemTypeaheadLabel(candidate).startsWith(nextBuffer)
        ) {
          match = candidate
          break
        }
      }

      if (match !== undefined) {
        event.preventDefault()
        focusMenuItem(match)
      }
    }
  }

  return (
    <ActionSheetRovingContext value={rovingStore}>
      <div
        ref={mergedRef}
        role="menu"
        data-slot="action-sheet-list"
        {...surfaceAttrs}
        className={cn(
          "flex w-full flex-col gap-0.5 p-1 outline-none",
          className,
        )}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
        {...props}
      />
    </ActionSheetRovingContext>
  )
}

// ---------------------------------------------------------------------------
// ActionSheetGroup & ActionSheetLabel
// ---------------------------------------------------------------------------

type ActionSheetGroupLabelSetter = (
  updater:
    string | undefined | ((prev: string | undefined) => string | undefined),
) => void

const ActionSheetGroupContext =
  createContext<ActionSheetGroupLabelSetter | null>(null)

export type ActionSheetGroupProps = ComponentProps<"div">

export function ActionSheetGroup({
  className,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: ActionSheetGroupProps) {
  const menuContext = useOptionalResponsiveMenu()
  const surfaceAttrs = resolveMenuSurfaceAttrs(menuContext)
  const [labelId, setLabelId] = useState<string | undefined>(undefined)

  return (
    <ActionSheetGroupContext value={setLabelId}>
      <div
        role="group"
        data-slot="action-sheet-group"
        {...surfaceAttrs}
        aria-labelledby={ariaLabelledByProp ?? labelId}
        className={cn("flex w-full flex-col gap-0.5", className)}
        {...props}
      />
    </ActionSheetGroupContext>
  )
}

export interface ActionSheetLabelProps extends ComponentProps<"div"> {
  readonly inset?: boolean | undefined
}

export function ActionSheetLabel({
  className,
  inset,
  id: idProp,
  ...props
}: ActionSheetLabelProps) {
  const menuContext = useOptionalResponsiveMenu()
  const surfaceAttrs = resolveMenuSurfaceAttrs(menuContext)
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const setLabelId = use(ActionSheetGroupContext)
  const warnedOutsideGroupRef = useRef(false)

  useIsomorphicLayoutEffect(() => {
    if (setLabelId === null) {
      return
    }
    setLabelId(resolvedId)
    return () => {
      setLabelId((current) => (current === resolvedId ? undefined : current))
    }
  }, [resolvedId, setLabelId])

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      setLabelId !== null ||
      warnedOutsideGroupRef.current
    ) {
      return
    }
    warnedOutsideGroupRef.current = true
    console.warn(
      "[shadcn-extended] ActionSheetLabel was rendered outside an ActionSheetGroup or ActionSheetRadioGroup. Wrap labels and their items in a group so assistive technologies announce the group name.",
    )
  }, [setLabelId])

  return (
    <div
      id={resolvedId}
      aria-hidden={setLabelId !== null ? "true" : undefined}
      data-slot="action-sheet-label"
      {...surfaceAttrs}
      data-inset={inset ? "" : undefined}
      className={cn(
        "px-3 py-2 text-xs font-medium text-muted-foreground data-inset:pl-9",
        className,
      )}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// ActionSheetItem (via @base-ui/react/use-render)
// ---------------------------------------------------------------------------

export type ActionSheetItemState = {
  readonly disabled: boolean
  readonly variant: "default" | "destructive"
  readonly inset: boolean
}

const ACTION_SHEET_ITEM_STATE_MAPPING = {
  disabled(value: boolean) {
    return value ? { "data-disabled": "" } : null
  },
  variant(value: "default" | "destructive") {
    return { "data-variant": value }
  },
  inset(value: boolean) {
    return value ? { "data-inset": "" } : null
  },
}

export interface ActionSheetItemProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetItemState>,
  "disabled"
> {
  readonly variant?: "default" | "destructive" | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly closeOnClick?: boolean | undefined
}

export function ActionSheetItem({
  render,
  className,
  variant = "default",
  inset = false,
  disabled = false,
  closeOnClick = true,
  onClick,
  onKeyDown,
  type,
  tabIndex: tabIndexProp,
  ref,
  ...props
}: ActionSheetItemProps) {
  const menuContext = useOptionalResponsiveMenu()
  const surfaceAttrs = resolveMenuSurfaceAttrs(menuContext)
  const { itemId, tabIndex } = useActionSheetRovingTabIndex(
    disabled,
    tabIndexProp,
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    onClick?.(event)
    if (closeOnClick) {
      menuContext?.actions.closeAll()
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) {
      return
    }
    handleActionSheetRowKeyDown(event, disabled)
  }

  const state: ActionSheetItemState = {
    disabled,
    variant,
    inset,
  }

  const defaultButtonProps =
    render === undefined
      ? {
          type: type ?? "button",
          disabled,
        }
      : {
          ...(type !== undefined ? { type } : {}),
        }

  return useRender<ActionSheetItemState, HTMLElement>({
    defaultTagName: "button",
    render,
    ref,
    state,
    stateAttributesMapping: ACTION_SHEET_ITEM_STATE_MAPPING,
    props: {
      role: "menuitem",
      "data-slot": "action-sheet-item",
      "data-action-sheet-item-id": itemId,
      ...surfaceAttrs,
      "aria-disabled": disabled ? "true" : undefined,
      tabIndex:
        tabIndex !== undefined
          ? tabIndex
          : render !== undefined && !disabled
            ? 0
            : undefined,
      className: cn(
        ACTION_SHEET_ROW_BASE_CLASS,
        ACTION_SHEET_DESTRUCTIVE_CLASS,
        className,
      ),
      ...defaultButtonProps,
      ...props,
      onClick: handleClick,
      onKeyDown: handleKeyDown,
    },
  })
}

// ---------------------------------------------------------------------------
// Shared Selectable Row Base (ActionSheetCheckboxItem & ActionSheetRadioItem)
// ---------------------------------------------------------------------------

export type ActionSheetSelectableItemState = {
  readonly checked: boolean
  readonly disabled: boolean
  readonly inset: boolean
}

const ACTION_SHEET_SELECTABLE_STATE_MAPPING = {
  checked(value: boolean): Record<string, string> {
    return value ? { "data-checked": "" } : { "data-unchecked": "" }
  },
  disabled(value: boolean): Record<string, string> | null {
    return value ? { "data-disabled": "" } : null
  },
  inset(value: boolean): Record<string, string> | null {
    return value ? { "data-inset": "" } : null
  },
}

interface ActionSheetSelectableRowProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetSelectableItemState>,
  "disabled" | "type"
> {
  readonly itemRole: "menuitemcheckbox" | "menuitemradio"
  readonly dataSlot: string
  readonly indicatorSlot: string
  readonly checked: boolean
  readonly disabled: boolean
  readonly inset: boolean
  readonly onActivate: (event: MouseEvent<HTMLButtonElement>) => void
}

function ActionSheetSelectableRow({
  render,
  itemRole,
  role: roleProp,
  dataSlot,
  indicatorSlot,
  checked,
  disabled,
  inset,
  onActivate,
  onClick,
  onKeyDown,
  tabIndex: tabIndexProp,
  className,
  children,
  ref,
  ...props
}: ActionSheetSelectableRowProps) {
  const menuContext = useOptionalResponsiveMenu()
  const surfaceAttrs = resolveMenuSurfaceAttrs(menuContext)
  const { itemId, tabIndex } = useActionSheetRovingTabIndex(
    disabled,
    tabIndexProp,
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    onActivate(event)
    onClick?.(event)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) {
      return
    }
    handleActionSheetRowKeyDown(event, disabled)
  }

  const state: ActionSheetSelectableItemState = {
    checked,
    disabled,
    inset,
  }

  const defaultButtonProps =
    render === undefined
      ? {
          type: "button" as const,
          disabled,
        }
      : {}

  return useRender<ActionSheetSelectableItemState, HTMLElement>({
    defaultTagName: "button",
    render,
    ref,
    state,
    stateAttributesMapping: ACTION_SHEET_SELECTABLE_STATE_MAPPING,
    props: {
      role: roleProp ?? itemRole,
      "aria-checked": checked,
      "aria-disabled": disabled ? "true" : undefined,
      "data-slot": dataSlot,
      "data-action-sheet-item-id": itemId,
      ...surfaceAttrs,
      tabIndex:
        tabIndex !== undefined
          ? tabIndex
          : render !== undefined && !disabled
            ? 0
            : undefined,
      className: cn(ACTION_SHEET_ROW_BASE_CLASS, "pr-10", className),
      ...defaultButtonProps,
      ...props,
      onClick: handleClick,
      onKeyDown: handleKeyDown,
      children: (
        <>
          <span
            data-slot={indicatorSlot}
            className="pointer-events-none absolute right-3 flex items-center justify-center"
          >
            {checked ? CHECK_ICON : null}
          </span>
          {children}
        </>
      ),
    },
  })
}

// ---------------------------------------------------------------------------
// ActionSheetCheckboxItem
// ---------------------------------------------------------------------------

export interface ActionSheetCheckboxItemProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetSelectableItemState>,
  "type" | "disabled"
> {
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?:
    | ((checked: boolean, event: MouseEvent<HTMLButtonElement>) => void)
    | undefined
  readonly closeOnClick?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly inset?: boolean | undefined
}

export function ActionSheetCheckboxItem({
  className,
  children,
  checked: checkedProp,
  defaultChecked = false,
  onCheckedChange,
  closeOnClick = false,
  disabled = false,
  inset = false,
  onClick,
  ...props
}: ActionSheetCheckboxItemProps) {
  const menuContext = useOptionalResponsiveMenu()
  const isControlled = checkedProp !== undefined
  const [uncontrolledChecked, setUncontrolledChecked] =
    useState<boolean>(defaultChecked)
  const isChecked = isControlled ? checkedProp : uncontrolledChecked

  const handleActivate = (event: MouseEvent<HTMLButtonElement>) => {
    const nextChecked = !isChecked
    if (!isControlled) {
      setUncontrolledChecked(nextChecked)
    }
    onCheckedChange?.(nextChecked, event)
    if (closeOnClick) {
      menuContext?.actions.closeAll()
    }
  }

  return (
    <ActionSheetSelectableRow
      itemRole="menuitemcheckbox"
      dataSlot="action-sheet-checkbox-item"
      indicatorSlot="action-sheet-checkbox-item-indicator"
      checked={isChecked}
      disabled={disabled}
      inset={inset}
      className={className}
      onActivate={handleActivate}
      onClick={onClick}
      {...props}
    >
      {children}
    </ActionSheetSelectableRow>
  )
}

// ---------------------------------------------------------------------------
// ActionSheetRadioGroup & ActionSheetRadioItem (Split State / Actions Context)
// ---------------------------------------------------------------------------

interface ActionSheetRadioGroupStateValue {
  readonly value: string | undefined
  readonly disabled: boolean
}

interface ActionSheetRadioGroupActionsValue {
  readonly selectValue: (
    nextValue: string,
    event: MouseEvent<HTMLButtonElement>,
  ) => void
}

const ActionSheetRadioGroupStateContext =
  createContext<ActionSheetRadioGroupStateValue | null>(null)

const ActionSheetRadioGroupActionsContext =
  createContext<ActionSheetRadioGroupActionsValue | null>(null)

export interface ActionSheetRadioGroupProps extends ComponentProps<"div"> {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    ((value: string, event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly disabled?: boolean | undefined
}

export function ActionSheetRadioGroup({
  className,
  "aria-labelledby": ariaLabelledByProp,
  value: valueProp,
  defaultValue,
  onValueChange,
  disabled = false,
  ...props
}: ActionSheetRadioGroupProps) {
  const menuContext = useOptionalResponsiveMenu()
  const surfaceAttrs = resolveMenuSurfaceAttrs(menuContext)
  const [labelId, setLabelId] = useState<string | undefined>(undefined)

  const isControlled = valueProp !== undefined
  const [uncontrolledValue, setUncontrolledValue] = useState<
    string | undefined
  >(defaultValue)
  const currentValue = isControlled ? valueProp : uncontrolledValue
  const onValueChangeRef = useRef(onValueChange)

  useIsomorphicLayoutEffect(() => {
    onValueChangeRef.current = onValueChange
  }, [onValueChange])

  const selectValue = useCallback(
    (nextValue: string, event: MouseEvent<HTMLButtonElement>) => {
      if (disabled) {
        return
      }
      if (!isControlled) {
        setUncontrolledValue(nextValue)
      }
      onValueChangeRef.current?.(nextValue, event)
    },
    [disabled, isControlled],
  )

  const stateValue = useMemo<ActionSheetRadioGroupStateValue>(
    () => ({
      value: currentValue,
      disabled,
    }),
    [currentValue, disabled],
  )

  const actionsValue = useMemo<ActionSheetRadioGroupActionsValue>(
    () => ({
      selectValue,
    }),
    [selectValue],
  )

  return (
    <ActionSheetGroupContext value={setLabelId}>
      <ActionSheetRadioGroupActionsContext value={actionsValue}>
        <ActionSheetRadioGroupStateContext value={stateValue}>
          <div
            role="group"
            data-slot="action-sheet-radio-group"
            {...surfaceAttrs}
            aria-labelledby={ariaLabelledByProp ?? labelId}
            data-disabled={disabled ? "" : undefined}
            className={cn("flex w-full flex-col gap-0.5", className)}
            {...props}
          />
        </ActionSheetRadioGroupStateContext>
      </ActionSheetRadioGroupActionsContext>
    </ActionSheetGroupContext>
  )
}

export interface ActionSheetRadioItemProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetSelectableItemState>,
  "type" | "value" | "disabled"
> {
  readonly value: string
  readonly closeOnClick?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly inset?: boolean | undefined
}

export function ActionSheetRadioItem({
  className,
  children,
  value,
  closeOnClick = false,
  disabled = false,
  inset = false,
  onClick,
  ...props
}: ActionSheetRadioItemProps) {
  const menuContext = useOptionalResponsiveMenu()
  const radioState = use(ActionSheetRadioGroupStateContext)
  const radioActions = use(ActionSheetRadioGroupActionsContext)
  const isDisabled = disabled || Boolean(radioState?.disabled)
  const isChecked = radioState !== null && radioState.value === value

  const handleActivate = (event: MouseEvent<HTMLButtonElement>) => {
    radioActions?.selectValue(value, event)
    if (closeOnClick) {
      menuContext?.actions.closeAll()
    }
  }

  return (
    <ActionSheetSelectableRow
      itemRole="menuitemradio"
      dataSlot="action-sheet-radio-item"
      indicatorSlot="action-sheet-radio-item-indicator"
      checked={isChecked}
      disabled={isDisabled}
      inset={inset}
      className={className}
      onActivate={handleActivate}
      onClick={onClick}
      {...props}
    >
      {children}
    </ActionSheetSelectableRow>
  )
}

// ---------------------------------------------------------------------------
// ActionSheetSeparator (wrapping stock @/components/ui/separator)
// ---------------------------------------------------------------------------

export type ActionSheetSeparatorProps = ComponentProps<typeof Separator>

export function ActionSheetSeparator({
  className,
  ...props
}: ActionSheetSeparatorProps) {
  const menuContext = useOptionalResponsiveMenu()
  const surfaceAttrs = resolveMenuSurfaceAttrs(menuContext)

  return (
    <Separator
      data-slot="action-sheet-separator"
      {...surfaceAttrs}
      className={cn("-mx-1 my-1 data-horizontal:w-auto", className)}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// ActionSheetShortcut
// ---------------------------------------------------------------------------

export type ActionSheetShortcutProps = ComponentProps<"span">

export function ActionSheetShortcut({
  className,
  ...props
}: ActionSheetShortcutProps) {
  const menuContext = useOptionalResponsiveMenu()

  if (menuContext?.state.surface === "drawer") {
    return null
  }

  const surfaceAttrs = resolveMenuSurfaceAttrs(menuContext)

  return (
    <span
      data-slot="action-sheet-shortcut"
      {...surfaceAttrs}
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground group-hover/action-sheet-item:text-accent-foreground group-focus-visible/action-sheet-item:text-accent-foreground group-data-[variant=destructive]/action-sheet-item:text-destructive [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// ActionSheetSubHeader (Unified Drawer & Sheet Back Header)
// ---------------------------------------------------------------------------

export interface ActionSheetSubHeaderProps extends Omit<
  ComponentProps<"div">,
  "title"
> {
  readonly surface: "drawer" | "sheet"
  readonly title?: ReactNode | undefined
  readonly titleId?: string | undefined
  readonly backLabel?: string | undefined
  readonly onBack?: (() => void) | undefined
  readonly backButtonRef?: Ref<HTMLButtonElement> | undefined
  readonly trailingActions?: ReactNode | undefined
  readonly clearSheetCloseButton?: boolean | undefined
}

/**
 * Unified submenu / drill-down Back header composing stock `<Button variant="ghost" size="lg">`
 * (wrapped in `<DrawerClose render={...}>` on Drawer) with a 44px touch hit target
 * via `after:-inset-1` and `text-base` heading parity across Drawer and Sheet.
 */
export function ActionSheetSubHeader({
  surface,
  title,
  titleId,
  backLabel = "Back",
  onBack,
  backButtonRef,
  trailingActions,
  clearSheetCloseButton = surface === "sheet",
  className,
  ...props
}: ActionSheetSubHeaderProps) {
  return (
    <div
      data-slot="action-sheet-sub-header"
      className={cn(
        "flex shrink-0 items-center gap-1 border-b px-2 py-1",
        clearSheetCloseButton && "pr-12",
        className,
      )}
      {...props}
    >
      {surface === "drawer" ? (
        <>
          <DrawerClose
            data-action-sheet-part="sub-back"
            aria-label={backLabel}
            render={
              <Button
                ref={backButtonRef}
                type="button"
                variant="ghost"
                size="lg"
                className={ACTION_SHEET_SUB_BACK_BUTTON_CLASS}
              />
            }
          >
            {CHEVRON_LEFT_ICON}
            <span>{backLabel}</span>
          </DrawerClose>
          <DrawerTitle
            id={titleId}
            data-action-sheet-part="sub-title"
            className="min-w-0 flex-1 truncate pr-2"
          >
            {title ?? <span className="sr-only">{backLabel}</span>}
          </DrawerTitle>
        </>
      ) : (
        <>
          <Button
            ref={backButtonRef}
            type="button"
            variant="ghost"
            size="lg"
            data-action-sheet-part="sub-back"
            aria-label={backLabel}
            onClick={onBack}
            className={ACTION_SHEET_SUB_BACK_BUTTON_CLASS}
          >
            {CHEVRON_LEFT_ICON}
            <span>{backLabel}</span>
          </Button>
          <h3
            id={titleId}
            data-slot="action-sheet-sub-title"
            data-action-sheet-part="sub-title"
            className="min-w-0 flex-1 truncate font-heading text-base font-medium text-foreground"
          >
            {title ?? <span className="sr-only">{backLabel}</span>}
          </h3>
        </>
      )}
      {trailingActions}
    </div>
  )
}

// ---------------------------------------------------------------------------
// ActionSheetSub, ActionSheetSubTrigger, ActionSheetSubContent
// ---------------------------------------------------------------------------

interface ActionSheetSubStateValue {
  readonly open: boolean
  readonly isActive: boolean
  readonly disabled: boolean
  readonly title: ReactNode | undefined
  readonly capturedTitle: string
}

interface ActionSheetSubActionsValue {
  readonly setCapturedTitle: (title: string) => void
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly getTriggerElement: () => HTMLElement | null
  readonly openSub: (
    capturedLabel: string,
    triggerElement: HTMLElement | null,
  ) => void
  readonly closeSub: () => void
}

interface ActionSheetSubMetaValue {
  readonly id: string
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly loopFocus: boolean | undefined
}

const ActionSheetSubStateContext =
  createContext<ActionSheetSubStateValue | null>(null)
const ActionSheetSubActionsContext =
  createContext<ActionSheetSubActionsValue | null>(null)
const ActionSheetSubMetaContext = createContext<ActionSheetSubMetaValue | null>(
  null,
)

function useActionSheetSubState(): ActionSheetSubStateValue {
  const context = use(ActionSheetSubStateContext)
  if (context === null) {
    throw new Error(
      "ActionSheetSubTrigger and ActionSheetSubContent must be used within an ActionSheetSub.",
    )
  }
  return context
}

function useActionSheetSubActions(): ActionSheetSubActionsValue {
  const context = use(ActionSheetSubActionsContext)
  if (context === null) {
    throw new Error(
      "ActionSheetSubTrigger and ActionSheetSubContent must be used within an ActionSheetSub.",
    )
  }
  return context
}

function useActionSheetSubMeta(): ActionSheetSubMetaValue {
  const context = use(ActionSheetSubMetaContext)
  if (context === null) {
    throw new Error(
      "ActionSheetSubTrigger and ActionSheetSubContent must be used within an ActionSheetSub.",
    )
  }
  return context
}

export interface ActionSheetSubProps {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly onOpenChange?: ((open: boolean) => void) | undefined
  readonly children: ReactNode
}

export function ActionSheetSub({
  id: idProp,
  title,
  open: openProp,
  defaultOpen = false,
  disabled = false,
  loopFocus,
  onOpenChange,
  children,
}: ActionSheetSubProps) {
  const menuContext = useOptionalResponsiveMenu()
  const drilldown = useOptionalActionSheetDrilldown()
  const drilldownStable = use(ActionSheetDrilldownStableContext)
  const generatedId = useId()
  const subId = idProp ?? generatedId

  const resolvedSurface: "drawer" | "sheet" =
    menuContext?.state.surface === "sheet" ||
    (menuContext === null && drilldown !== null)
      ? "sheet"
      : "drawer"
  const resolvedEdge: EdgeDirection =
    menuContext?.state.edge ??
    (resolvedSurface === "sheet" ? "right" : "bottom")

  const isControlled = openProp !== undefined
  const [uncontrolledDrawerOpen, setUncontrolledDrawerOpen] = useState<boolean>(
    () => defaultOpen && !disabled,
  )
  const [sheetDefaultDismissed, setSheetDefaultDismissed] =
    useState<boolean>(false)
  const drawerOpen = isControlled ? openProp : uncontrolledDrawerOpen

  const [capturedTitle, setCapturedTitle] = useState<string>("")
  const triggerElementRef = useRef<HTMLElement | null>(null)
  const onOpenChangeRef = useRef(onOpenChange)
  const titleRef = useRef(title)
  const capturedTitleRef = useRef(capturedTitle)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
    titleRef.current = title
    capturedTitleRef.current = capturedTitle
  }, [capturedTitle, onOpenChange, title])

  const drilldownSetTrigger = drilldownStable?.setTriggerElement
  const drilldownPush = drilldownStable?.actions.push
  const drilldownPop = drilldownStable?.actions.pop
  const drilldownRemove = drilldownStable?.actions.remove

  const setTriggerElement = useCallback(
    (element: HTMLElement | null) => {
      triggerElementRef.current = element
      drilldownSetTrigger?.(subId, element)
    },
    [drilldownSetTrigger, subId],
  )

  const getTriggerElement = useCallback(() => triggerElementRef.current, [])

  const handleDrawerOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (disabled && nextOpen) {
        return
      }
      if (!isControlled) {
        setUncontrolledDrawerOpen(nextOpen)
      }
      onOpenChangeRef.current?.(nextOpen)
    },
    [disabled, isControlled],
  )

  const sheetStackIndex =
    resolvedSurface === "sheet" && drilldown !== null
      ? drilldown.state.path.findIndex((entry) => entry.id === subId)
      : -1
  const sheetInPath = sheetStackIndex !== -1
  const sheetIsActive =
    sheetInPath &&
    drilldown !== null &&
    sheetStackIndex === drilldown.state.path.length - 1

  const resolveSheetEntryTitle = useCallback((fallbackLabel?: string) => {
    const currentTitle = titleRef.current
    if (typeof currentTitle === "string" && currentTitle.length > 0) {
      return currentTitle
    }
    if (fallbackLabel !== undefined && fallbackLabel.length > 0) {
      return fallbackLabel
    }
    if (capturedTitleRef.current.length > 0) {
      return capturedTitleRef.current
    }
    return triggerElementRef.current?.textContent?.trim() ?? ""
  }, [])

  // Unmount cleanup on Sheet: remove subId from drilldown path so unmounting
  // an open submenu never strands the Sheet on a blank hidden root panel.
  useIsomorphicLayoutEffect(() => {
    if (resolvedSurface !== "sheet" || drilldownRemove === undefined) {
      return
    }
    return () => {
      drilldownRemove(subId, { notify: false })
      drilldownSetTrigger?.(subId, null)
    }
  }, [drilldownRemove, drilldownSetTrigger, resolvedSurface, subId])

  // Uncontrolled defaultOpen synchronization on Sheet (Strict Mode safe).
  useIsomorphicLayoutEffect(() => {
    if (
      resolvedSurface !== "sheet" ||
      drilldownPush === undefined ||
      isControlled ||
      !defaultOpen ||
      disabled ||
      sheetDefaultDismissed ||
      sheetInPath
    ) {
      return
    }
    drilldownPush({
      id: subId,
      title: resolveSheetEntryTitle(),
      triggerElement: triggerElementRef.current,
      onAfterClose: () => {
        setSheetDefaultDismissed(true)
        onOpenChangeRef.current?.(false)
      },
    })
  }, [
    defaultOpen,
    disabled,
    drilldownPush,
    isControlled,
    resolveSheetEntryTitle,
    resolvedSurface,
    sheetDefaultDismissed,
    sheetInPath,
    subId,
  ])

  // Controlled `open` synchronization on Sheet.
  useIsomorphicLayoutEffect(() => {
    if (
      resolvedSurface !== "sheet" ||
      drilldownPush === undefined ||
      drilldownRemove === undefined ||
      !isControlled
    ) {
      return
    }
    if (openProp && !disabled && !sheetInPath) {
      drilldownPush({
        id: subId,
        title: resolveSheetEntryTitle(),
        triggerElement: triggerElementRef.current,
        onRequestClose: () => {
          onOpenChangeRef.current?.(false)
        },
      })
    } else if ((!openProp || disabled) && sheetInPath) {
      drilldownRemove(subId, { notify: false })
    }
  }, [
    disabled,
    drilldownPush,
    drilldownRemove,
    isControlled,
    openProp,
    resolveSheetEntryTitle,
    resolvedSurface,
    sheetInPath,
    subId,
  ])

  const openSub = useCallback(
    (capturedLabel: string, triggerElement: HTMLElement | null) => {
      if (disabled) {
        return
      }
      if (resolvedSurface === "sheet") {
        if (isControlled) {
          onOpenChangeRef.current?.(true)
          return
        }
        const entryTitle =
          typeof titleRef.current === "string" && titleRef.current.length > 0
            ? titleRef.current
            : capturedLabel
        drilldownPush?.({
          id: subId,
          title: entryTitle,
          triggerElement,
          onAfterClose: () => {
            setSheetDefaultDismissed(true)
            onOpenChangeRef.current?.(false)
          },
        })
        onOpenChangeRef.current?.(true)
        return
      }
      handleDrawerOpenChange(true)
    },
    [
      disabled,
      drilldownPush,
      handleDrawerOpenChange,
      isControlled,
      resolvedSurface,
      subId,
    ],
  )

  const closeSub = useCallback(() => {
    if (resolvedSurface === "sheet") {
      if (isControlled) {
        onOpenChangeRef.current?.(false)
        return
      }
      drilldownPop?.()
      return
    }
    handleDrawerOpenChange(false)
  }, [drilldownPop, handleDrawerOpenChange, isControlled, resolvedSurface])

  const subOpen =
    resolvedSurface === "sheet"
      ? isControlled
        ? openProp && !disabled && sheetInPath
        : sheetInPath
      : drawerOpen && !disabled
  const subIsActive =
    resolvedSurface === "sheet"
      ? isControlled
        ? openProp && !disabled && sheetIsActive
        : sheetIsActive
      : drawerOpen && !disabled

  const stateValue = useMemo<ActionSheetSubStateValue>(
    () => ({
      open: subOpen,
      isActive: subIsActive,
      disabled,
      title,
      capturedTitle,
    }),
    [capturedTitle, disabled, subIsActive, subOpen, title],
  )

  const actionsValue = useMemo<ActionSheetSubActionsValue>(
    () => ({
      setCapturedTitle,
      setTriggerElement,
      getTriggerElement,
      openSub,
      closeSub,
    }),
    [closeSub, getTriggerElement, openSub, setTriggerElement],
  )

  const metaValue = useMemo<ActionSheetSubMetaValue>(
    () => ({
      id: subId,
      surface: resolvedSurface,
      edge: resolvedEdge,
      loopFocus,
    }),
    [loopFocus, resolvedEdge, resolvedSurface, subId],
  )

  const wrappedChildren = (
    <ActionSheetSubMetaContext value={metaValue}>
      <ActionSheetSubActionsContext value={actionsValue}>
        <ActionSheetSubStateContext value={stateValue}>
          {children}
        </ActionSheetSubStateContext>
      </ActionSheetSubActionsContext>
    </ActionSheetSubMetaContext>
  )

  if (resolvedSurface === "drawer") {
    return (
      <ActionSheetSubMetaContext value={metaValue}>
        <ActionSheetSubActionsContext value={actionsValue}>
          <ActionSheetSubStateContext value={stateValue}>
            <Drawer
              open={drawerOpen && !disabled}
              onOpenChange={handleDrawerOpenChange}
              swipeDirection={toDrawerSwipeDirection(resolvedEdge)}
            >
              {children}
            </Drawer>
          </ActionSheetSubStateContext>
        </ActionSheetSubActionsContext>
      </ActionSheetSubMetaContext>
    )
  }

  return wrappedChildren
}

// ---------------------------------------------------------------------------
// ActionSheetSubTrigger (useRender on Sheet, DrawerTrigger on Drawer)
// ---------------------------------------------------------------------------

export type ActionSheetSubTriggerState = {
  readonly open: boolean
  readonly disabled: boolean
  readonly inset: boolean
}

const ACTION_SHEET_SUB_TRIGGER_STATE_MAPPING = {
  open(value: boolean) {
    return value ? { "data-popup-open": "" } : null
  },
  disabled(value: boolean) {
    return value ? { "data-disabled": "" } : null
  },
  inset(value: boolean) {
    return value ? { "data-inset": "" } : null
  },
}

export interface ActionSheetSubTriggerProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetSubTriggerState>,
  "type" | "disabled"
> {
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
}

interface ActionSheetSheetSubTriggerProps extends Omit<
  ActionSheetSubTriggerProps,
  "disabled" | "inset" | "onClick" | "onKeyDown" | "ref" | "tabIndex"
> {
  readonly open: boolean
  readonly disabled: boolean
  readonly inset: boolean
  readonly itemId: string
  readonly tabIndex: number | undefined
  readonly surfaceAttrs: {
    readonly "data-surface"?: string | undefined
    readonly "data-edge"?: EdgeDirection | undefined
  }
  readonly mergedRef: (value: HTMLButtonElement | null) => () => void
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void
  readonly onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}

function ActionSheetSheetSubTrigger({
  render,
  className,
  children,
  open,
  disabled,
  inset,
  itemId,
  tabIndex,
  surfaceAttrs,
  mergedRef,
  onClick,
  onKeyDown,
  ...props
}: ActionSheetSheetSubTriggerProps) {
  const state: ActionSheetSubTriggerState = {
    open,
    disabled,
    inset,
  }

  const defaultButtonProps =
    render === undefined
      ? {
          type: "button" as const,
          disabled,
        }
      : {}

  return useRender<ActionSheetSubTriggerState, HTMLElement>({
    defaultTagName: "button",
    render,
    ref: mergedRef as Ref<HTMLElement>,
    state,
    stateAttributesMapping: ACTION_SHEET_SUB_TRIGGER_STATE_MAPPING,
    props: {
      role: "menuitem",
      "aria-haspopup": "menu",
      "aria-expanded": open,
      "aria-disabled": disabled ? "true" : undefined,
      "data-slot": "action-sheet-sub-trigger",
      "data-action-sheet-item-id": itemId,
      ...surfaceAttrs,
      tabIndex:
        tabIndex !== undefined
          ? tabIndex
          : render !== undefined && !disabled
            ? 0
            : undefined,
      className: cn(ACTION_SHEET_ROW_BASE_CLASS, className),
      ...defaultButtonProps,
      ...props,
      onClick,
      onKeyDown,
      children: (
        <>
          {children}
          {CHEVRON_RIGHT_ICON}
        </>
      ),
    },
  })
}

export function ActionSheetSubTrigger({
  render,
  className,
  children,
  inset = false,
  disabled = false,
  onClick,
  onKeyDown,
  tabIndex: tabIndexProp,
  ref,
  ...props
}: ActionSheetSubTriggerProps) {
  const menuContext = useOptionalResponsiveMenu()
  const subState = useActionSheetSubState()
  const subActions = useActionSheetSubActions()
  const subMeta = useActionSheetSubMeta()
  const surfaceAttrs = resolveMenuSurfaceAttrs(menuContext)

  const isDisabled = disabled || subState.disabled
  const { itemId, tabIndex } = useActionSheetRovingTabIndex(
    isDisabled,
    tabIndexProp,
  )

  const { setTriggerElement, setCapturedTitle, openSub } = subActions
  const mergedRef = useMergedRefs<HTMLButtonElement>(
    ref,
    setTriggerElement as Ref<HTMLButtonElement>,
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    const label = event.currentTarget.textContent?.trim() ?? ""
    setCapturedTitle(label)
    onClick?.(event)

    if (subMeta.surface === "sheet") {
      openSub(label, event.currentTarget)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) {
      return
    }

    const openKey = isRtlElement(event.currentTarget)
      ? "ArrowLeft"
      : "ArrowRight"

    if (event.key === openKey && !isDisabled) {
      event.preventDefault()
      const label = event.currentTarget.textContent?.trim() ?? ""
      setCapturedTitle(label)
      openSub(label, event.currentTarget)
      return
    }

    handleActionSheetRowKeyDown(event, isDisabled)
  }

  if (subMeta.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergedRef}
        type={render === undefined ? "button" : undefined}
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={subState.open}
        aria-disabled={isDisabled ? "true" : undefined}
        disabled={isDisabled}
        tabIndex={tabIndex}
        data-slot="action-sheet-sub-trigger"
        data-action-sheet-item-id={itemId}
        {...surfaceAttrs}
        data-inset={inset ? "" : undefined}
        data-disabled={isDisabled ? "" : undefined}
        className={cn(ACTION_SHEET_ROW_BASE_CLASS, className)}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        render={render as DrawerPrimitive.Trigger.Props["render"]}
        {...(props as Omit<
          DrawerPrimitive.Trigger.Props,
          | "ref"
          | "type"
          | "role"
          | "disabled"
          | "className"
          | "onClick"
          | "onKeyDown"
          | "render"
          | "children"
        >)}
      >
        {children}
        {CHEVRON_RIGHT_ICON}
      </DrawerTrigger>
    )
  }

  return (
    <ActionSheetSheetSubTrigger
      render={render}
      className={className}
      open={subState.open}
      disabled={isDisabled}
      inset={inset}
      itemId={itemId}
      tabIndex={tabIndex}
      surfaceAttrs={surfaceAttrs}
      mergedRef={mergedRef}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      {...props}
    >
      {children}
    </ActionSheetSheetSubTrigger>
  )
}

// ---------------------------------------------------------------------------
// ActionSheetSubContent
// ---------------------------------------------------------------------------

export interface ActionSheetSubContentProps extends Omit<
  ComponentProps<"div">,
  "title"
> {
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
}

export function ActionSheetSubContent({
  className,
  children,
  title: titleProp,
  backLabel = "Back",
  loopFocus: loopFocusProp,
  finalFocus: finalFocusProp,
  ...props
}: ActionSheetSubContentProps) {
  const subState = useActionSheetSubState()
  const subActions = useActionSheetSubActions()
  const subMeta = useActionSheetSubMeta()
  const menuContext = useOptionalResponsiveMenu()
  const drilldown = useOptionalActionSheetDrilldown()
  const drilldownStable = use(ActionSheetDrilldownStableContext)
  const titleId = useId()

  const closingAllRef = useRef(false)

  useIsomorphicLayoutEffect(() => {
    if (subState.open) {
      closingAllRef.current = false
    }
  }, [subState.open])

  const parentCloseAll = menuContext?.actions.closeAll
  const drilldownReset = drilldownStable?.actions.reset
  const { closeSub, getTriggerElement } = subActions
  const { id: subId, surface: subSurface, edge: subEdge } = subMeta

  const closeAllFromSub = useCallback((): boolean => {
    const parentResult = parentCloseAll?.()
    if (parentResult === false) {
      return false
    }
    closingAllRef.current = true
    if (subSurface === "sheet") {
      drilldownReset?.()
    } else {
      closeSub()
    }
    return true
  }, [closeSub, drilldownReset, parentCloseAll, subSurface])

  const resolvedFinalFocus = useNestedDrawerFinalFocus({
    parentOpen: menuContext?.state.open ?? true,
    getTriggerElement,
    closingAllRef,
    userFinalFocus: finalFocusProp,
  })

  const setBackButtonElement = drilldownStable?.setBackButtonElement
  const attachSheetBackButtonRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setBackButtonElement?.(subId, node)
    },
    [setBackButtonElement, subId],
  )

  const handleSubContainerKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.defaultPrevented || isEditableElement(event.target)) {
        return
      }

      const closeKey = isRtlElement(event.currentTarget)
        ? "ArrowRight"
        : "ArrowLeft"

      if (event.key === closeKey) {
        event.preventDefault()
        event.stopPropagation()
        closeSub()
        return
      }

      if (
        event.key === "ArrowDown" &&
        event.target instanceof HTMLElement &&
        event.target.closest('[data-slot="action-sheet-sub-header"]') !== null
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

  const stackEntry =
    subSurface === "sheet" && drilldown !== null
      ? drilldown.state.path.find((entry) => entry.id === subId)
      : undefined

  const resolvedTitle =
    titleProp ??
    subState.title ??
    (subState.capturedTitle.length > 0
      ? subState.capturedTitle
      : stackEntry?.title && stackEntry.title.length > 0
        ? stackEntry.title
        : undefined)

  const resolvedLoopFocus =
    loopFocusProp ?? subMeta.loopFocus ?? menuContext?.state.loopFocus

  if (subSurface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        edge={subEdge}
        open={subState.open}
        finalFocus={resolvedFinalFocus}
        componentName="ActionSheetSub"
      >
        <ResponsiveMenuProvider
          isSubmenu
          open={subState.open}
          loopFocus={resolvedLoopFocus}
          closeCurrent={closeSub}
          closeAll={closeAllFromSub}
        >
          <div
            data-slot="action-sheet-sub-panel"
            className="flex min-h-0 flex-1 flex-col"
            onKeyDown={handleSubContainerKeyDown}
          >
            <ActionSheetSubHeader
              surface="drawer"
              title={resolvedTitle}
              titleId={titleId}
              backLabel={backLabel}
            />
            <ResponsiveOverlayBody dataSlot="action-sheet-sub-body">
              <ActionSheetList
                aria-labelledby={titleId}
                loopFocus={resolvedLoopFocus}
                className={cn("p-2", className)}
                {...props}
              >
                {children}
              </ActionSheetList>
            </ResponsiveOverlayBody>
          </div>
        </ResponsiveMenuProvider>
      </ResponsiveDrawerContentShell>
    )
  }

  if (
    drilldown === null ||
    !subState.open ||
    drilldown.meta.slotElement === null
  ) {
    return null
  }

  return createPortal(
    <ResponsiveMenuProvider
      isSubmenu
      open={subState.open}
      loopFocus={resolvedLoopFocus}
      closeCurrent={closeSub}
      closeAll={closeAllFromSub}
    >
      <div
        role="region"
        aria-labelledby={titleId}
        data-slot="action-sheet-sub-content"
        data-active={subState.isActive ? "" : undefined}
        hidden={!subState.isActive}
        className="flex min-h-0 flex-1 flex-col transition duration-150 ease-out starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0"
        onKeyDown={handleSubContainerKeyDown}
      >
        <ActionSheetSubHeader
          surface="sheet"
          title={resolvedTitle}
          titleId={titleId}
          backLabel={backLabel}
          onBack={closeSub}
          backButtonRef={attachSheetBackButtonRef}
        />
        <ResponsiveOverlayBody dataSlot="action-sheet-sub-body">
          <ActionSheetList
            aria-labelledby={titleId}
            loopFocus={resolvedLoopFocus}
            className={cn("p-2", className)}
            {...props}
          >
            {children}
          </ActionSheetList>
        </ResponsiveOverlayBody>
      </div>
    </ResponsiveMenuProvider>,
    drilldown.meta.slotElement,
  )
}

// ---------------------------------------------------------------------------
// ActionSheetSurfaceContent & Composable Chrome Slots (Header/Title/Desc/Footer/Close)
// ---------------------------------------------------------------------------

interface ActionSheetSurfaceSlotsContextValue {
  readonly leadingSlot: HTMLDivElement | null
  readonly trailingSlot: HTMLDivElement | null
  readonly registerTitle: (id?: string) => () => void
  readonly registerLeading: () => () => void
}

const ActionSheetSurfaceSlotsContext =
  createContext<ActionSheetSurfaceSlotsContextValue | null>(null)

const ActionSheetInsideHeaderContext = createContext<boolean>(false)
const ActionSheetInsideFooterContext = createContext<boolean>(false)

export interface ActionSheetPopupState {
  readonly open: boolean
  readonly transitionStatus: DrawerPrimitive.Popup.State["transitionStatus"]
}

export interface ActionSheetSurfaceContentProps extends Omit<
  ComponentProps<"div">,
  "className" | "style" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
  readonly open?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly closeLabel?: string | undefined
  readonly defaultAriaLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly componentName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly bodyDataSlot?: string | undefined
  readonly listClassName?: string | undefined
  readonly listProps?: Omit<ActionSheetListProps, "children"> | undefined
  readonly drilldownProps?:
    Omit<ActionSheetDrilldownProviderProps, "children"> | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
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

/**
 * Shared adapted Drawer / Sheet Action Sheet content shell for menu components:
 * - Renders `ResponsiveDrawerContentShell` on `"drawer"` and
 *   `ResponsiveSheetContentShell` + `ActionSheetDrilldownProvider` on `"sheet"`.
 * - Provides portal-based leading/trailing slots so `ActionSheetHeader`,
 *   `ActionSheetTitle`, `ActionSheetDescription`, `ActionSheetFooter`, and
 *   `ActionSheetClose` work cleanly even inside custom React wrapper components
 *   or `React.memo` (zero fragile `node.type ===` child introspection).
 * - Wires `useTitleRegistry()` so mounted Titles name both the dialog popup
 *   and the inner `ActionSheetList` (`aria-labelledby={titleId}`) without
 *   hardcoded `"Menu"` fallback text when a Title is present.
 * - Automatically applies Sheet top-right close button clearance (`pt-12`)
 *   when `showCloseButton` is true and no leading header/title is mounted.
 */
export function ActionSheetSurfaceContent({
  surface: surfaceProp,
  edge: edgeProp,
  open: openProp,
  modal: modalProp,
  showCloseButton = true,
  closeIcon,
  closeLabel,
  defaultAriaLabel = "Menu",
  loopFocus: loopFocusProp,
  componentName = "ActionSheet",
  innerDataSlot = "action-sheet-inner",
  bodyDataSlot = "action-sheet-body",
  listClassName,
  listProps,
  drilldownProps,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ActionSheetSurfaceContentProps) {
  const menuContext = useOptionalResponsiveMenu()
  const overlayContext = useOptionalResponsiveOverlay()

  const resolvedSurface: "drawer" | "sheet" =
    surfaceProp ??
    (menuContext?.state.surface === "sheet" ||
    overlayContext?.state.surface === "sheet"
      ? "sheet"
      : "drawer")
  const resolvedEdge: EdgeDirection =
    edgeProp ??
    menuContext?.state.edge ??
    overlayContext?.state.edge ??
    (resolvedSurface === "sheet" ? "right" : "bottom")
  const resolvedOpen =
    openProp ?? menuContext?.state.open ?? overlayContext?.state.open ?? true
  const resolvedModal = modalProp ?? overlayContext?.state.modal ?? true
  const resolvedLoopFocus =
    loopFocusProp ?? menuContext?.state.loopFocus ?? true

  const titleRegistry = useTitleRegistry()
  const [leadingCount, setLeadingCount] = useState(0)
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)
  const [trailingSlot, setTrailingSlot] = useState<HTMLDivElement | null>(null)

  const registerLeading = useCallback(() => {
    setLeadingCount((count) => count + 1)
    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      setLeadingCount((count) => Math.max(0, count - 1))
    }
  }, [])

  const slotsContextValue = useMemo<ActionSheetSurfaceSlotsContextValue>(
    () => ({
      leadingSlot,
      trailingSlot,
      registerTitle: titleRegistry.registerTitle,
      registerLeading,
    }),
    [leadingSlot, registerLeading, titleRegistry.registerTitle, trailingSlot],
  )

  const resolvedPopupAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : ariaLabelledBy === undefined && !titleRegistry.hasMountedTitle
        ? defaultAriaLabel
        : undefined
  const popupAriaProps = {
    ...(resolvedPopupAriaLabel !== undefined
      ? { "aria-label": resolvedPopupAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }

  const listAriaProps =
    ariaLabelledBy !== undefined
      ? {
          "aria-labelledby": ariaLabelledBy,
          ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
        }
      : ariaLabel !== undefined
        ? { "aria-label": ariaLabel }
        : titleRegistry.titleId !== null
          ? { "aria-labelledby": titleRegistry.titleId }
          : { "aria-label": defaultAriaLabel }

  const leadingSlotNode = (
    <div
      ref={setLeadingSlot}
      data-slot="action-sheet-leading-slot"
      className="contents"
    />
  )

  const trailingSlotNode = (
    <div
      ref={setTrailingSlot}
      data-slot="action-sheet-trailing-slot"
      className="contents"
    />
  )

  if (resolvedSurface === "drawer") {
    return (
      <ActionSheetSurfaceSlotsContext value={slotsContextValue}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={resolvedEdge}
          open={resolvedOpen}
          componentName={componentName}
          warnMissingAccessibleName={false}
          innerDataSlot={innerDataSlot}
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          className={className}
          style={style}
          render={render}
          {...popupAriaProps}
          {...props}
        >
          {leadingSlotNode}
          <ResponsiveOverlayBody dataSlot={bodyDataSlot}>
            <ActionSheetList
              loopFocus={resolvedLoopFocus}
              {...listAriaProps}
              {...listProps}
              className={cn("p-2", listClassName, listProps?.className)}
            >
              {children}
            </ActionSheetList>
          </ResponsiveOverlayBody>
          {trailingSlotNode}
        </ResponsiveDrawerContentShell>
      </ActionSheetSurfaceSlotsContext>
    )
  }

  const needsSheetCloseClearance = leadingCount === 0 && showCloseButton

  return (
    <ActionSheetSurfaceSlotsContext value={slotsContextValue}>
      <ResponsiveSheetContentShell
        ref={ref}
        edge={resolvedEdge}
        modal={resolvedModal}
        showCloseButton={showCloseButton}
        closeIcon={closeIcon}
        closeLabel={closeLabel}
        open={resolvedOpen}
        componentName={componentName}
        warnMissingAccessibleName={false}
        innerDataSlot={innerDataSlot}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={className}
        style={style}
        render={render}
        {...popupAriaProps}
        {...props}
      >
        {leadingSlotNode}
        <ActionSheetDrilldownProvider {...drilldownProps}>
          <ResponsiveOverlayBody dataSlot={bodyDataSlot}>
            <ActionSheetList
              loopFocus={resolvedLoopFocus}
              {...listAriaProps}
              {...listProps}
              className={cn(
                "p-2",
                needsSheetCloseClearance && "pt-12",
                listClassName,
                listProps?.className,
              )}
            >
              {children}
            </ActionSheetList>
          </ResponsiveOverlayBody>
        </ActionSheetDrilldownProvider>
        {trailingSlotNode}
      </ResponsiveSheetContentShell>
    </ActionSheetSurfaceSlotsContext>
  )
}

function useResolvedActionSheetChromeSurface(
  surfaceProp: "drawer" | "sheet" | undefined,
  edgeProp: EdgeDirection | undefined,
): {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
} {
  const menuContext = useOptionalResponsiveMenu()
  const overlayContext = useOptionalResponsiveOverlay()

  const surface: "drawer" | "sheet" =
    surfaceProp ??
    (menuContext?.state.surface === "sheet" ||
    overlayContext?.state.surface === "sheet"
      ? "sheet"
      : "drawer")
  const edge: EdgeDirection =
    edgeProp ??
    menuContext?.state.edge ??
    overlayContext?.state.edge ??
    (surface === "sheet" ? "right" : "bottom")

  return { surface, edge }
}

export interface ActionSheetHeaderProps extends ComponentProps<"div"> {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ActionSheetHeader({
  surface: surfaceProp,
  edge: edgeProp,
  className,
  children,
  ...props
}: ActionSheetHeaderProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const registerLeading = slots?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [registerLeading])

  const content = (
    <ActionSheetInsideHeaderContext value={true}>
      {surface === "drawer" ? (
        <DrawerHeader
          data-surface="drawer"
          data-edge={edge}
          className={className}
          {...props}
        >
          {children}
        </DrawerHeader>
      ) : (
        <SheetHeader
          data-surface="sheet"
          data-edge={edge}
          className={className}
          {...props}
        >
          {children}
        </SheetHeader>
      )}
    </ActionSheetInsideHeaderContext>
  )

  if (slots !== null && slots.leadingSlot !== null) {
    return createPortal(content, slots.leadingSlot)
  }

  return content
}

export interface ActionSheetTitleProps extends DrawerPrimitive.Title.Props {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ActionSheetTitle({
  surface: surfaceProp,
  edge: edgeProp,
  id: idProp,
  className,
  ...props
}: ActionSheetTitleProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId

  const registerTitle = slots?.registerTitle
  const registerLeading = slots?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (registerTitle === undefined) {
      return
    }
    return registerTitle(resolvedId)
  }, [registerTitle, resolvedId])

  useIsomorphicLayoutEffect(() => {
    if (insideHeader || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [insideHeader, registerLeading])

  const content =
    surface === "drawer" ? (
      <DrawerTitle
        id={resolvedId}
        data-surface="drawer"
        data-edge={edge}
        className={className}
        {...props}
      />
    ) : (
      <SheetTitle
        id={resolvedId}
        data-surface="sheet"
        data-edge={edge}
        className={className}
        {...(props as DialogPrimitive.Title.Props)}
      />
    )

  if (!insideHeader && slots !== null && slots.leadingSlot !== null) {
    return createPortal(content, slots.leadingSlot)
  }

  return content
}

export interface ActionSheetDescriptionProps
  extends DrawerPrimitive.Description.Props {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ActionSheetDescription({
  surface: surfaceProp,
  edge: edgeProp,
  className,
  ...props
}: ActionSheetDescriptionProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const registerLeading = slots?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (insideHeader || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [insideHeader, registerLeading])

  const content =
    surface === "drawer" ? (
      <DrawerDescription
        data-surface="drawer"
        data-edge={edge}
        className={className}
        {...props}
      />
    ) : (
      <SheetDescription
        data-surface="sheet"
        data-edge={edge}
        className={className}
        {...(props as DialogPrimitive.Description.Props)}
      />
    )

  if (!insideHeader && slots !== null && slots.leadingSlot !== null) {
    return createPortal(content, slots.leadingSlot)
  }

  return content
}

export interface ActionSheetFooterProps extends ComponentProps<"div"> {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ActionSheetFooter({
  surface: surfaceProp,
  edge: edgeProp,
  className,
  children,
  ...props
}: ActionSheetFooterProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)

  const content = (
    <ActionSheetInsideFooterContext value={true}>
      {surface === "drawer" ? (
        <DrawerFooter
          data-surface="drawer"
          data-edge={edge}
          className={className}
          {...props}
        >
          {children}
        </DrawerFooter>
      ) : (
        <SheetFooter
          data-surface="sheet"
          data-edge={edge}
          className={className}
          {...props}
        >
          {children}
        </SheetFooter>
      )}
    </ActionSheetInsideFooterContext>
  )

  if (slots !== null && slots.trailingSlot !== null) {
    return createPortal(content, slots.trailingSlot)
  }

  return content
}

export type ActionSheetCloseProps = Omit<
  DrawerPrimitive.Close.Props,
  "onClick" | "onKeyDown"
> & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly onKeyDown?:
    ((event: KeyboardEvent<HTMLButtonElement>) => void) | undefined
}

function ActionSheetFallbackClose({
  surface,
  disabled,
  nativeButton = true,
  onClick,
  onKeyDown,
  render,
  type,
  tabIndex,
  ref,
  ...props
}: Omit<ActionSheetCloseProps, "edge"> & { readonly surface: string }) {
  const menuContext = useOptionalResponsiveMenu()
  const isNonNativeButton = nativeButton === false

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented) {
      menuContext?.actions.closeAll()
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) {
      return
    }
    if (!isNonNativeButton) {
      return
    }
    if (disabled) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
      }
      return
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      event.currentTarget.click()
    }
  }

  const buttonAccessibilityProps = isNonNativeButton
    ? {
        role: "button" as const,
        tabIndex: disabled ? -1 : (tabIndex ?? 0),
        "aria-disabled": disabled ? ("true" as const) : undefined,
        "data-disabled": disabled ? "" : undefined,
      }
    : render === undefined
      ? {
          type: type ?? ("button" as const),
          disabled,
          ...(tabIndex !== undefined ? { tabIndex } : {}),
        }
      : {
          ...(type !== undefined ? { type } : {}),
          ...(disabled !== undefined ? { disabled } : {}),
          ...(tabIndex !== undefined ? { tabIndex } : {}),
        }

  return useRender({
    defaultTagName: "button",
    render: render as useRender.ComponentProps<"button">["render"],
    ref,
    props: {
      "data-slot": "action-sheet-close",
      "data-surface": surface,
      ...buttonAccessibilityProps,
      ...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "onKeyDown" | "tabIndex" | "ref"
      >),
      onClick: handleClick,
      onKeyDown: handleKeyDown,
    },
  })
}

/**
 * Shared dismiss control across Native Surface menus and adapted Action Sheets:
 * - `"drawer"`: delegates to unmodified host `DrawerClose`.
 * - `"sheet"`: delegates to unmodified host `SheetClose`.
 * - Any other Native Surface (e.g. `"dropdown"`, `"context-menu"`, `"menubar"`):
 *   renders via `useRender`, supports `nativeButton={false}` (`role="button"`,
 *   `tabIndex`, `aria-disabled`, `Enter`/`Space` activation), and calls
 *   `ResponsiveMenuContext.actions.closeAll()`.
 */
export function ActionSheetClose({
  surface: surfaceProp,
  edge: edgeProp,
  disabled,
  onClick,
  render,
  nativeButton,
  type,
  ref,
  ...props
}: ActionSheetCloseProps) {
  const menuContext = useOptionalResponsiveMenu()
  const overlayContext = useOptionalResponsiveOverlay()
  const slots = use(ActionSheetSurfaceSlotsContext)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const insideFooter = use(ActionSheetInsideFooterContext)
  const insideGroup = use(ActionSheetGroupContext) !== null

  const resolvedSurface =
    surfaceProp ??
    menuContext?.state.surface ??
    overlayContext?.state.surface ??
    "drawer"
  const resolvedEdge =
    edgeProp ??
    menuContext?.state.edge ??
    overlayContext?.state.edge ??
    (resolvedSurface === "sheet" ? "right" : "bottom")

  if (resolvedSurface !== "drawer" && resolvedSurface !== "sheet") {
    return (
      <ActionSheetFallbackClose
        ref={ref}
        surface={resolvedSurface}
        disabled={disabled}
        onClick={onClick}
        render={render}
        nativeButton={nativeButton}
        type={type}
        {...props}
      />
    )
  }

  const content =
    resolvedSurface === "drawer" ? (
      <DrawerClose
        ref={ref}
        disabled={disabled}
        onClick={onClick}
        render={render}
        nativeButton={nativeButton}
        type={type}
        data-surface="drawer"
        data-edge={resolvedEdge}
        {...props}
      />
    ) : (
      <SheetClose
        ref={ref}
        disabled={disabled}
        onClick={onClick}
        render={render}
        nativeButton={nativeButton}
        type={type}
        data-surface="sheet"
        data-edge={resolvedEdge}
        {...(props as DialogPrimitive.Close.Props)}
      />
    )

  if (
    !insideHeader &&
    !insideFooter &&
    !insideGroup &&
    slots !== null &&
    slots.trailingSlot !== null
  ) {
    return createPortal(content, slots.trailingSlot)
  }

  return content
}
