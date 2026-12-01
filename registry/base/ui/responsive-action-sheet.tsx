"use client"

import {
  createContext,
  use,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import { Separator } from "@base-ui/react/separator"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  mergeRefs,
  useIsomorphicLayoutEffect,
  useOptionalResponsiveOverlay,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import {
  toDrawerSwipeDirection,
  type EdgeDirection,
} from "@/lib/responsive-engine"

function noop(): void {}

const ACTION_SHEET_ROW_BASE_CLASS =
  "group/action-sheet-item relative flex min-h-11 w-full cursor-default items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-popover-foreground outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground active:bg-accent/80 data-inset:pl-9 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

const ACTION_SHEET_DESTRUCTIVE_CLASS =
  "data-[variant=destructive]:text-destructive data-[variant=destructive]:hover:bg-destructive/10 data-[variant=destructive]:hover:text-destructive data-[variant=destructive]:focus-visible:bg-destructive/10 data-[variant=destructive]:focus-visible:text-destructive data-[variant=destructive]:*:[svg]:text-destructive"

const ACTION_SHEET_BACK_BUTTON_CLASS =
  "inline-flex min-h-11 min-w-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium text-foreground outline-hidden transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground"

const MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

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

// ---------------------------------------------------------------------------
// Sheet Drill-down Escape Interception & Controller Bridge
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
  closeAll: closeAllProp,
  closeCurrent: closeCurrentProp,
  drilldownController: drilldownControllerProp,
  children,
}: ResponsiveMenuProviderProps<S>) {
  const overlayContext = useOptionalResponsiveOverlay()
  const parentMenuContext = useOptionalResponsiveMenu()
  const parentBridge = use(ActionSheetDrilldownBridgeContext)

  const resolvedSurface = (surfaceProp ??
    parentMenuContext?.state.surface ??
    overlayContext?.state.surface ??
    "drawer") as S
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

  const resolvedCloseAll =
    closeAllProp ??
    parentMenuContext?.actions.closeAll ??
    overlayContext?.actions.close ??
    noop
  const resolvedCloseCurrent =
    closeCurrentProp ??
    parentMenuContext?.actions.closeCurrent ??
    resolvedCloseAll

  const value = useMemo<ResponsiveMenuContextValue<S>>(
    () => ({
      state: {
        surface: resolvedSurface,
        edge: resolvedEdge,
        open: resolvedOpen,
        isSubmenu: resolvedIsSubmenu,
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
      resolvedOpen,
      resolvedSurface,
    ],
  )

  const bridgeController = drilldownControllerProp ?? parentBridge

  const content = (
    <ResponsiveMenuContext value={value as ResponsiveMenuContextValue<string>}>
      {children}
    </ResponsiveMenuContext>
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
  readonly remove: (id: string) => boolean
  readonly reset: () => void
}

export interface ActionSheetDrilldownMeta {
  readonly slotElement: HTMLDivElement | null
  readonly setBackButtonElement: (
    id: string,
    element: HTMLButtonElement | null,
  ) => void
}

export interface ActionSheetDrilldownContextValue {
  readonly state: ActionSheetDrilldownState
  readonly actions: ActionSheetDrilldownActions
  readonly meta: ActionSheetDrilldownMeta
}

const ActionSheetDrilldownContext =
  createContext<ActionSheetDrilldownContextValue | null>(null)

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
    readonly ActionSheetDrilldownEntry[]
  >(() =>
    initialSectionId != null && initialSectionId.length > 0
      ? [{ id: initialSectionId, title: "", triggerElement: null }]
      : EMPTY_DRILLDOWN_PATH,
  )
  const [entryMetadata, setEntryMetadata] = useState<
    Readonly<Record<string, ActionSheetDrilldownEntry>>
  >({})
  const [slotElement, setSlotElement] = useState<HTMLDivElement | null>(null)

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
    const cached = entryMetadata[controlledSectionId]
    return [
      cached ?? {
        id: controlledSectionId,
        title: "",
        triggerElement: null,
      },
    ]
  }, [controlledSectionId, entryMetadata, internalPath, isControlled])

  const effectivePathRef =
    useRef<readonly ActionSheetDrilldownEntry[]>(effectivePath)
  const prevPathRef =
    useRef<readonly ActionSheetDrilldownEntry[]>(effectivePath)
  const pendingPopFocusRef = useRef<HTMLElement | null>(null)
  const backButtonsRef = useRef<Map<string, HTMLButtonElement>>(new Map())
  const onRootSectionChangeRef = useRef(onRootSectionChange)

  useIsomorphicLayoutEffect(() => {
    onRootSectionChangeRef.current = onRootSectionChange
  }, [onRootSectionChange])

  useIsomorphicLayoutEffect(() => {
    effectivePathRef.current = effectivePath
  }, [effectivePath])

  useIsomorphicLayoutEffect(() => {
    const prevPath = prevPathRef.current
    prevPathRef.current = effectivePath

    if (effectivePath.length < prevPath.length) {
      const target =
        pendingPopFocusRef.current ??
        prevPath[prevPath.length - 1]?.triggerElement ??
        null
      pendingPopFocusRef.current = null
      if (target !== null && target.isConnected) {
        target.focus()
      }
      return
    }

    const nextTop = effectivePath[effectivePath.length - 1]
    const prevTop = prevPath[prevPath.length - 1]
    if (
      nextTop !== undefined &&
      (effectivePath.length > prevPath.length || nextTop.id !== prevTop?.id)
    ) {
      pendingPopFocusRef.current = null
      const backButton = backButtonsRef.current.get(nextTop.id)
      if (backButton !== undefined && backButton.isConnected) {
        backButton.focus()
      }
    }
  }, [effectivePath])

  const push = useCallback(
    (entry: ActionSheetDrilldownEntry) => {
      const currentPath = effectivePathRef.current
      if (currentPath[currentPath.length - 1]?.id === entry.id) {
        return
      }
      pendingPopFocusRef.current = null

      if (currentPath.length === 0) {
        setEntryMetadata((prev) => ({ ...prev, [entry.id]: entry }))
        if (!isControlled) {
          setInternalPath([entry])
        }
        onRootSectionChangeRef.current?.(entry.id)
        return
      }

      setInternalPath([...currentPath, entry])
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
    pendingPopFocusRef.current = popped?.triggerElement ?? null

    if (currentPath.length === 1) {
      if (!isControlled) {
        setInternalPath(EMPTY_DRILLDOWN_PATH)
      }
      onRootSectionChangeRef.current?.(null)
      return true
    }

    setInternalPath(currentPath.slice(0, -1))
    return true
  }, [isControlled])

  const remove = useCallback(
    (targetId: string): boolean => {
      const currentPath = effectivePathRef.current
      const index = currentPath.findIndex((entry) => entry.id === targetId)
      if (index === -1) {
        return false
      }
      const removed = currentPath[index]
      pendingPopFocusRef.current = removed?.triggerElement ?? null

      if (index === 0) {
        if (!isControlled) {
          setInternalPath(EMPTY_DRILLDOWN_PATH)
        }
        onRootSectionChangeRef.current?.(null)
        return true
      }

      setInternalPath(currentPath.slice(0, index))
      return true
    },
    [isControlled],
  )

  const reset = useCallback(() => {
    const currentPath = effectivePathRef.current
    pendingPopFocusRef.current = null
    setInternalPath(EMPTY_DRILLDOWN_PATH)
    if (!isControlled && currentPath.length > 0) {
      onRootSectionChangeRef.current?.(null)
    }
  }, [isControlled])

  const setBackButtonElement = useCallback(
    (id: string, element: HTMLButtonElement | null) => {
      if (element === null) {
        backButtonsRef.current.delete(id)
      } else {
        backButtonsRef.current.set(id, element)
      }
    },
    [],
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

  const contextValue = useMemo<ActionSheetDrilldownContextValue>(
    () => ({
      state: {
        path: effectivePath,
        depth,
        activeId,
        rootSectionId,
      },
      actions: {
        push,
        pop,
        remove,
        reset,
      },
      meta: {
        slotElement,
        setBackButtonElement,
      },
    }),
    [
      activeId,
      depth,
      effectivePath,
      pop,
      push,
      remove,
      reset,
      rootSectionId,
      setBackButtonElement,
      slotElement,
    ],
  )

  return (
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
  )
}

// ---------------------------------------------------------------------------
// ActionSheetList, ActionSheetGroup, ActionSheetLabel
// ---------------------------------------------------------------------------

export type ActionSheetListProps = ComponentProps<"div">

export function ActionSheetList({
  className,
  onKeyDown,
  ...props
}: ActionSheetListProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) {
      return
    }

    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return
    }

    const items = getEnabledMenuItems(event.currentTarget)
    if (items.length === 0) {
      return
    }

    event.preventDefault()

    if (event.key === "Home") {
      items[0]?.focus()
      return
    }
    if (event.key === "End") {
      items[items.length - 1]?.focus()
      return
    }

    const active = document.activeElement
    const currentIndex =
      active instanceof HTMLElement ? items.indexOf(active) : -1

    if (event.key === "ArrowDown") {
      const nextIndex =
        currentIndex === -1 ? 0 : (currentIndex + 1) % items.length
      items[nextIndex]?.focus()
      return
    }

    const prevIndex =
      currentIndex === -1
        ? items.length - 1
        : (currentIndex - 1 + items.length) % items.length
    items[prevIndex]?.focus()
  }

  return (
    <div
      role="menu"
      data-slot="action-sheet-list"
      className={cn("flex w-full flex-col gap-0.5 p-1 outline-none", className)}
      onKeyDown={handleKeyDown}
      {...props}
    />
  )
}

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
  const [labelId, setLabelId] = useState<string | undefined>(undefined)

  return (
    <ActionSheetGroupContext value={setLabelId}>
      <div
        role="group"
        data-slot="action-sheet-group"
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
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const setLabelId = use(ActionSheetGroupContext)

  useIsomorphicLayoutEffect(() => {
    if (setLabelId === null) {
      return
    }
    setLabelId(resolvedId)
    return () => {
      setLabelId((current) => (current === resolvedId ? undefined : current))
    }
  }, [resolvedId, setLabelId])

  return (
    <div
      id={resolvedId}
      aria-hidden="true"
      data-slot="action-sheet-label"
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
  type,
  tabIndex,
  ref,
  ...props
}: ActionSheetItemProps) {
  const menuContext = useOptionalResponsiveMenu()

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
      "aria-disabled": disabled ? "true" : undefined,
      tabIndex: disabled ? -1 : tabIndex,
      className: cn(
        ACTION_SHEET_ROW_BASE_CLASS,
        ACTION_SHEET_DESTRUCTIVE_CLASS,
        className,
      ),
      ...defaultButtonProps,
      ...props,
      onClick: handleClick,
    },
  })
}

// ---------------------------------------------------------------------------
// ActionSheetCheckboxItem
// ---------------------------------------------------------------------------

export interface ActionSheetCheckboxItemProps extends Omit<
  ComponentProps<"button">,
  "type"
> {
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?:
    | ((checked: boolean, event: MouseEvent<HTMLButtonElement>) => void)
    | undefined
  readonly closeOnClick?: boolean | undefined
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

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault()
      return
    }
    const nextChecked = !isChecked
    if (!isControlled) {
      setUncontrolledChecked(nextChecked)
    }
    onCheckedChange?.(nextChecked, event)
    onClick?.(event)
    if (closeOnClick) {
      menuContext?.actions.closeAll()
    }
  }

  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={isChecked}
      disabled={disabled}
      data-slot="action-sheet-checkbox-item"
      data-checked={isChecked ? "" : undefined}
      data-unchecked={isChecked ? undefined : ""}
      data-disabled={disabled ? "" : undefined}
      data-inset={inset ? "" : undefined}
      className={cn(ACTION_SHEET_ROW_BASE_CLASS, "pr-10", className)}
      onClick={handleClick}
      {...props}
    >
      <span
        data-slot="action-sheet-checkbox-item-indicator"
        className="pointer-events-none absolute right-3 flex items-center justify-center"
      >
        {isChecked ? <CheckIcon aria-hidden="true" /> : null}
      </span>
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------------
// ActionSheetRadioGroup & ActionSheetRadioItem
// ---------------------------------------------------------------------------

interface ActionSheetRadioGroupContextValue {
  readonly value: string | undefined
  readonly disabled: boolean
  readonly selectValue: (
    nextValue: string,
    event: MouseEvent<HTMLButtonElement>,
  ) => void
}

const ActionSheetRadioGroupContext =
  createContext<ActionSheetRadioGroupContextValue | null>(null)

export interface ActionSheetRadioGroupProps extends ComponentProps<"div"> {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    ((value: string, event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly disabled?: boolean | undefined
}

export function ActionSheetRadioGroup({
  className,
  value: valueProp,
  defaultValue,
  onValueChange,
  disabled = false,
  ...props
}: ActionSheetRadioGroupProps) {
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

  const contextValue = useMemo<ActionSheetRadioGroupContextValue>(
    () => ({
      value: currentValue,
      disabled,
      selectValue,
    }),
    [currentValue, disabled, selectValue],
  )

  return (
    <ActionSheetRadioGroupContext value={contextValue}>
      <div
        role="group"
        data-slot="action-sheet-radio-group"
        data-disabled={disabled ? "" : undefined}
        className={cn("flex w-full flex-col gap-0.5", className)}
        {...props}
      />
    </ActionSheetRadioGroupContext>
  )
}

export interface ActionSheetRadioItemProps extends Omit<
  ComponentProps<"button">,
  "type" | "value"
> {
  readonly value: string
  readonly closeOnClick?: boolean | undefined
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
  const radioGroup = use(ActionSheetRadioGroupContext)
  const isDisabled = disabled || Boolean(radioGroup?.disabled)
  const isChecked = radioGroup !== null && radioGroup.value === value

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      event.preventDefault()
      return
    }
    radioGroup?.selectValue(value, event)
    onClick?.(event)
    if (closeOnClick) {
      menuContext?.actions.closeAll()
    }
  }

  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={isChecked}
      disabled={isDisabled}
      data-slot="action-sheet-radio-item"
      data-checked={isChecked ? "" : undefined}
      data-unchecked={isChecked ? undefined : ""}
      data-disabled={isDisabled ? "" : undefined}
      data-inset={inset ? "" : undefined}
      className={cn(ACTION_SHEET_ROW_BASE_CLASS, "pr-10", className)}
      onClick={handleClick}
      {...props}
    >
      <span
        data-slot="action-sheet-radio-item-indicator"
        className="pointer-events-none absolute right-3 flex items-center justify-center"
      >
        {isChecked ? <CheckIcon aria-hidden="true" /> : null}
      </span>
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------------
// ActionSheetSeparator (via @base-ui/react/separator)
// ---------------------------------------------------------------------------

export type ActionSheetSeparatorProps = Separator.Props

export function ActionSheetSeparator({
  className,
  ...props
}: ActionSheetSeparatorProps) {
  return (
    <Separator
      data-slot="action-sheet-separator"
      className={cn("-mx-1 my-1 h-px bg-border", className)}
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

  return (
    <span
      data-slot="action-sheet-shortcut"
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground group-focus-visible/action-sheet-item:text-accent-foreground [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// ActionSheetSub, ActionSheetSubTrigger, ActionSheetSubContent
// ---------------------------------------------------------------------------

interface ActionSheetSubContextValue {
  readonly id: string
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly open: boolean
  readonly isActive: boolean
  readonly title: ReactNode | undefined
  readonly capturedTitle: string
  readonly setCapturedTitle: (title: string) => void
  readonly setTriggerElement: (element: HTMLButtonElement | null) => void
  readonly getTriggerElement: () => HTMLButtonElement | null
  readonly openSub: (
    capturedLabel: string,
    triggerElement: HTMLButtonElement | null,
  ) => void
  readonly closeSub: () => void
}

const ActionSheetSubContext = createContext<ActionSheetSubContextValue | null>(
  null,
)

function useActionSheetSub(): ActionSheetSubContextValue {
  const context = use(ActionSheetSubContext)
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
  readonly onOpenChange?: ((open: boolean) => void) | undefined
  readonly children: ReactNode
}

export function ActionSheetSub({
  id: idProp,
  title,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
}: ActionSheetSubProps) {
  const menuContext = useOptionalResponsiveMenu()
  const drilldown = useOptionalActionSheetDrilldown()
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
  const [uncontrolledDrawerOpen, setUncontrolledDrawerOpen] =
    useState<boolean>(defaultOpen)
  const drawerOpen = isControlled ? openProp : uncontrolledDrawerOpen

  const [capturedTitle, setCapturedTitle] = useState<string>("")
  const triggerElementRef = useRef<HTMLButtonElement | null>(null)
  const initializedSheetDefaultOpenRef = useRef<boolean>(false)
  const onOpenChangeRef = useRef(onOpenChange)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
  }, [onOpenChange])

  const setTriggerElement = useCallback((element: HTMLButtonElement | null) => {
    triggerElementRef.current = element
  }, [])

  const getTriggerElement = useCallback(() => triggerElementRef.current, [])

  const handleDrawerOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) {
        setUncontrolledDrawerOpen(nextOpen)
      }
      onOpenChangeRef.current?.(nextOpen)
    },
    [isControlled],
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

  const prevSheetOpenRef = useRef(sheetInPath)
  useIsomorphicLayoutEffect(() => {
    if (resolvedSurface !== "sheet" || isControlled) {
      return
    }
    if (prevSheetOpenRef.current !== sheetInPath) {
      prevSheetOpenRef.current = sheetInPath
      onOpenChangeRef.current?.(sheetInPath)
    }
  }, [isControlled, resolvedSurface, sheetInPath])

  useIsomorphicLayoutEffect(() => {
    if (
      resolvedSurface !== "sheet" ||
      drilldown === null ||
      isControlled ||
      !defaultOpen ||
      initializedSheetDefaultOpenRef.current
    ) {
      return
    }
    initializedSheetDefaultOpenRef.current = true
    if (sheetInPath) {
      prevSheetOpenRef.current = true
      return
    }
    prevSheetOpenRef.current = true
    const entryTitle =
      typeof title === "string" && title.length > 0
        ? title
        : (triggerElementRef.current?.textContent?.trim() ?? "")
    drilldown.actions.push({
      id: subId,
      title: entryTitle,
      triggerElement: triggerElementRef.current,
    })
  }, [
    defaultOpen,
    drilldown,
    isControlled,
    resolvedSurface,
    sheetInPath,
    subId,
    title,
  ])

  useIsomorphicLayoutEffect(() => {
    if (resolvedSurface !== "sheet" || drilldown === null || !isControlled) {
      return
    }
    if (openProp && !sheetInPath) {
      const entryTitle =
        typeof title === "string" && title.length > 0
          ? title
          : capturedTitle.length > 0
            ? capturedTitle
            : (triggerElementRef.current?.textContent?.trim() ?? "")
      drilldown.actions.push({
        id: subId,
        title: entryTitle,
        triggerElement: triggerElementRef.current,
        onRequestClose: () => {
          onOpenChangeRef.current?.(false)
        },
      })
    } else if (!openProp && sheetInPath) {
      drilldown.actions.remove(subId)
    }
  }, [
    capturedTitle,
    drilldown,
    isControlled,
    openProp,
    resolvedSurface,
    sheetInPath,
    subId,
    title,
  ])

  const openSub = useCallback(
    (capturedLabel: string, triggerElement: HTMLButtonElement | null) => {
      if (resolvedSurface === "sheet") {
        if (isControlled) {
          onOpenChangeRef.current?.(true)
          return
        }
        const entryTitle =
          typeof title === "string" && title.length > 0 ? title : capturedLabel
        drilldown?.actions.push({
          id: subId,
          title: entryTitle,
          triggerElement,
        })
        return
      }
      handleDrawerOpenChange(true)
    },
    [
      drilldown,
      handleDrawerOpenChange,
      isControlled,
      resolvedSurface,
      subId,
      title,
    ],
  )

  const closeSub = useCallback(() => {
    if (resolvedSurface === "sheet") {
      if (isControlled) {
        onOpenChangeRef.current?.(false)
        return
      }
      drilldown?.actions.pop()
      return
    }
    handleDrawerOpenChange(false)
  }, [drilldown, handleDrawerOpenChange, isControlled, resolvedSurface])

  const subOpen =
    resolvedSurface === "sheet"
      ? isControlled
        ? openProp && sheetInPath
        : sheetInPath
      : drawerOpen
  const subIsActive =
    resolvedSurface === "sheet"
      ? isControlled
        ? openProp && sheetIsActive
        : sheetIsActive
      : drawerOpen

  const contextValue = useMemo<ActionSheetSubContextValue>(
    () => ({
      id: subId,
      surface: resolvedSurface,
      edge: resolvedEdge,
      open: subOpen,
      isActive: subIsActive,
      title,
      capturedTitle,
      setCapturedTitle,
      setTriggerElement,
      getTriggerElement,
      openSub,
      closeSub,
    }),
    [
      capturedTitle,
      closeSub,
      getTriggerElement,
      openSub,
      resolvedEdge,
      resolvedSurface,
      setTriggerElement,
      subId,
      subIsActive,
      subOpen,
      title,
    ],
  )

  if (resolvedSurface === "drawer") {
    return (
      <ActionSheetSubContext value={contextValue}>
        <Drawer
          open={drawerOpen}
          onOpenChange={(nextOpen) => {
            handleDrawerOpenChange(nextOpen)
          }}
          swipeDirection={toDrawerSwipeDirection(resolvedEdge)}
        >
          {children}
        </Drawer>
      </ActionSheetSubContext>
    )
  }

  return (
    <ActionSheetSubContext value={contextValue}>
      {children}
    </ActionSheetSubContext>
  )
}

export interface ActionSheetSubTriggerProps extends Omit<
  ComponentProps<"button">,
  "type"
> {
  readonly inset?: boolean | undefined
}

export function ActionSheetSubTrigger({
  className,
  children,
  inset = false,
  disabled = false,
  onClick,
  ref,
  ...props
}: ActionSheetSubTriggerProps) {
  const subContext = useActionSheetSub()

  const handleRef = useMemo(
    () =>
      mergeRefs<HTMLButtonElement>(ref, (node) => {
        subContext.setTriggerElement(node)
      }),
    [ref, subContext],
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault()
      return
    }
    const label = event.currentTarget.textContent?.trim() ?? ""
    subContext.setCapturedTitle(label)
    onClick?.(event)

    if (subContext.surface === "sheet") {
      subContext.openSub(label, event.currentTarget)
    }
  }

  if (subContext.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={handleRef}
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={subContext.open}
        disabled={disabled}
        data-inset={inset ? "" : undefined}
        data-disabled={disabled ? "" : undefined}
        className={cn(ACTION_SHEET_ROW_BASE_CLASS, className)}
        onClick={handleClick}
        {...props}
      >
        {children}
        <ChevronRightIcon aria-hidden="true" className="ml-auto" />
      </DrawerTrigger>
    )
  }

  return (
    <button
      ref={handleRef}
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      aria-expanded={subContext.open}
      disabled={disabled}
      data-slot="action-sheet-sub-trigger"
      data-inset={inset ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      className={cn(ACTION_SHEET_ROW_BASE_CLASS, className)}
      onClick={handleClick}
      {...props}
    >
      {children}
      <ChevronRightIcon aria-hidden="true" className="ml-auto" />
    </button>
  )
}

export interface ActionSheetSubContentProps extends Omit<
  ComponentProps<"div">,
  "title"
> {
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
}

export function ActionSheetSubContent({
  className,
  children,
  title: titleProp,
  backLabel = "Back",
  finalFocus: finalFocusProp,
  ...props
}: ActionSheetSubContentProps) {
  const subContext = useActionSheetSub()
  const menuContext = useOptionalResponsiveMenu()
  const drilldown = useOptionalActionSheetDrilldown()

  const closingAllRef = useRef(false)
  const rootOpenRef = useRef(menuContext?.state.open ?? true)

  useIsomorphicLayoutEffect(() => {
    rootOpenRef.current = menuContext?.state.open ?? true
    if (subContext.open) {
      closingAllRef.current = false
    }
  }, [menuContext?.state.open, subContext.open])

  const closeAllFromSub = useCallback((): boolean => {
    const parentResult = menuContext?.actions.closeAll()
    if (parentResult === false) {
      return false
    }
    closingAllRef.current = true
    if (subContext.surface === "sheet") {
      drilldown?.actions.reset()
    } else {
      subContext.closeSub()
    }
    return true
  }, [drilldown, menuContext, subContext])

  const resolveNestedDrawerFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    if (closingAllRef.current || !rootOpenRef.current) {
      return false
    }
    const triggerEl = subContext.getTriggerElement()
    if (triggerEl !== null && triggerEl.isConnected) {
      return triggerEl
    }
    return true
  }, [subContext])

  const resolvedFinalFocus: ResponsiveOverlayFinalFocus =
    finalFocusProp !== undefined
      ? finalFocusProp
      : resolveNestedDrawerFinalFocus

  const stackEntry =
    subContext.surface === "sheet" && drilldown !== null
      ? drilldown.state.path.find((entry) => entry.id === subContext.id)
      : undefined

  const resolvedTitle =
    titleProp ??
    subContext.title ??
    (subContext.capturedTitle.length > 0
      ? subContext.capturedTitle
      : stackEntry?.title && stackEntry.title.length > 0
        ? stackEntry.title
        : undefined)

  const accessibleListLabel =
    typeof resolvedTitle === "string" && resolvedTitle.length > 0
      ? resolvedTitle
      : backLabel

  if (subContext.surface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        edge={subContext.edge}
        open={subContext.open}
        finalFocus={resolvedFinalFocus}
        componentName="ActionSheetSub"
      >
        <ResponsiveMenuProvider
          isSubmenu
          open={subContext.open}
          closeCurrent={subContext.closeSub}
          closeAll={closeAllFromSub}
        >
          <div
            data-slot="action-sheet-sub-header"
            className="flex shrink-0 items-center gap-1 border-b px-2 py-1"
          >
            <DrawerClose
              type="button"
              className={ACTION_SHEET_BACK_BUTTON_CLASS}
              aria-label={backLabel}
            >
              <ChevronLeftIcon aria-hidden="true" className="size-4 shrink-0" />
              <span>{backLabel}</span>
            </DrawerClose>
            <DrawerTitle className="min-w-0 flex-1 truncate pr-2">
              {resolvedTitle ?? <span className="sr-only">{backLabel}</span>}
            </DrawerTitle>
          </div>
          <ResponsiveOverlayBody dataSlot="action-sheet-sub-body">
            <ActionSheetList
              aria-label={accessibleListLabel}
              className={cn("p-2", className)}
              {...props}
            >
              {children}
            </ActionSheetList>
          </ResponsiveOverlayBody>
        </ResponsiveMenuProvider>
      </ResponsiveDrawerContentShell>
    )
  }

  if (
    drilldown === null ||
    !subContext.open ||
    drilldown.meta.slotElement === null
  ) {
    return null
  }

  return createPortal(
    <ResponsiveMenuProvider
      isSubmenu
      open={subContext.open}
      closeCurrent={subContext.closeSub}
      closeAll={closeAllFromSub}
    >
      <div
        data-slot="action-sheet-sub-content"
        data-state={subContext.isActive ? "active" : "inactive"}
        hidden={!subContext.isActive}
        className="flex min-h-0 flex-1 flex-col transition duration-150 ease-out starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0"
      >
        <div
          data-slot="action-sheet-sub-header"
          className="flex shrink-0 items-center gap-1 border-b px-2 py-1 pr-12"
        >
          <Button
            ref={(node) => {
              drilldown.meta.setBackButtonElement(subContext.id, node)
            }}
            type="button"
            variant="ghost"
            size="lg"
            data-slot="action-sheet-sub-back"
            aria-label={backLabel}
            onClick={subContext.closeSub}
            className="min-h-11 min-w-11 shrink-0 gap-1 px-2"
          >
            <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
            <span>{backLabel}</span>
          </Button>
          <span
            data-slot="action-sheet-sub-title"
            className="min-w-0 flex-1 truncate font-heading text-sm font-medium text-foreground"
          >
            {resolvedTitle}
          </span>
        </div>
        <ResponsiveOverlayBody dataSlot="action-sheet-sub-body">
          <ActionSheetList
            aria-label={accessibleListLabel}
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
