"use client"

import {
  cloneElement,
  createContext,
  isValidElement,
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
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
} from "react"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { CheckIcon } from "lucide-react"
import {
  createOverlayChangeEventDetails,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
  type SyntheticOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import { Separator } from "@/components/ui/separator"
import { isDevEnvironment } from "@/lib/responsive-engine"
import {
  subscribeNoop,
  ACTION_SHEET_ROW_BASE_CLASS,
  ACTION_SHEET_DESTRUCTIVE_CLASS,
  MENU_ITEM_SELECTOR,
  isEditableElement,
  getEnabledMenuItems,
  handleActionSheetRowKeyDown,
  useMenuSurfaceAttrs,
  useOptionalResponsiveMenuStable,
} from "@/components/ui/responsive-action-sheet-core"

const CHECK_ICON = <CheckIcon aria-hidden="true" />
const TYPEAHEAD_RESET_MS = 500
const EMPTY_ACTION_SHEET_STATE: Readonly<Record<string, never>> = Object.freeze(
  {},
)

function resolveActionSheetStyle<TState>(
  style:
    CSSProperties | ((state: TState) => CSSProperties | undefined) | undefined,
  state: TState,
): CSSProperties | undefined {
  return typeof style === "function" ? style(state) : style
}

function getItemTypeaheadLabel(item: HTMLElement): string {
  const explicitLabel = item.getAttribute("data-label")
  if (explicitLabel !== null && explicitLabel.trim().length > 0) {
    return explicitLabel.trim().toLowerCase()
  }
  return (item.textContent ?? "").trim().toLowerCase()
}

export interface ActionSheetRovingStore {
  readonly getActiveId: () => string | null
  readonly setActiveId: (id: string | null) => void
  readonly subscribe: (listener: () => void) => () => void
  readonly requestSync: () => void
  readonly bindSync: (syncFn: (() => void) | null) => void
}

export function resolveActionSheetButtonRenderProps<TState>(
  render: ReactElement | ComponentRenderFn<HTMLProps, TState> | undefined,
  nativeButton: boolean | undefined,
  type: "button" | "submit" | "reset" | undefined,
  disabled: boolean,
): {
  readonly render:
    ReactElement | ComponentRenderFn<HTMLProps, TState> | undefined
  readonly defaultButtonProps: Record<string, unknown>
} {
  if (render === undefined) {
    return {
      render: undefined,
      defaultButtonProps: {
        type: type ?? "button",
        disabled,
      },
    }
  }

  if (isValidElement(render)) {
    const targetsNativeButton =
      typeof render.type === "string"
        ? render.type === "button"
        : nativeButton === true
    return {
      render,
      defaultButtonProps: targetsNativeButton
        ? { type: type ?? "button" }
        : type !== undefined
          ? { type }
          : {},
    }
  }

  if (nativeButton === true) {
    return {
      render,
      defaultButtonProps: { type: type ?? "button" },
    }
  }

  if (nativeButton === false) {
    return {
      render,
      defaultButtonProps: type !== undefined ? { type } : {},
    }
  }

  const wrappedRender: ComponentRenderFn<HTMLProps, TState> = (
    renderProps,
    renderState,
  ) => {
    const element = render(renderProps, renderState)
    if (
      isValidElement<{ readonly type?: unknown }>(element) &&
      element.type === "button" &&
      element.props.type === undefined
    ) {
      return cloneElement(element, { type: type ?? "button" })
    }
    return element
  }

  return {
    render: wrappedRender,
    defaultButtonProps: type !== undefined ? { type } : {},
  }
}

export function createActionSheetRovingStore(): ActionSheetRovingStore {
  let activeId: string | null = null
  let syncFn: (() => void) | null = null
  let syncScheduled = false
  let syncGeneration = 0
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
      for (const listener of [...listeners]) {
        if (listeners.has(listener)) {
          listener()
        }
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    requestSync() {
      if (syncFn === null || syncScheduled) {
        return
      }
      syncScheduled = true
      const scheduledGeneration = syncGeneration
      queueMicrotask(() => {
        syncScheduled = false
        if (scheduledGeneration !== syncGeneration || syncFn === null) {
          return
        }
        syncFn()
      })
    },
    bindSync(nextSyncFn: (() => void) | null) {
      syncFn = nextSyncFn
      if (nextSyncFn === null) {
        syncGeneration += 1
        syncScheduled = false
      }
    },
  }
}

export const ActionSheetRovingContext =
  createContext<ActionSheetRovingStore | null>(null)

export function resolveActionSheetRowTabIndex(
  tabIndex: number | undefined,
  hasCustomRender: boolean,
  disabled: boolean,
): number | undefined {
  if (tabIndex !== undefined) {
    return tabIndex
  }
  return hasCustomRender && !disabled ? 0 : undefined
}

export function useActionSheetRovingTabIndex(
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
    if (
      (!disabled && store.getActiveId() === null) ||
      (disabled && store.getActiveId() === itemId)
    ) {
      store.requestSync()
    }
    return () => {
      if (store.getActiveId() === itemId) {
        store.requestSync()
      }
    }
  }, [disabled, itemId, store])

  let resolvedTabIndex: number | undefined
  if (disabled) {
    resolvedTabIndex = -1
  } else if (explicitTabIndex !== undefined) {
    resolvedTabIndex = explicitTabIndex
  } else if (store !== null) {
    resolvedTabIndex = isActive ? 0 : -1
  }

  return {
    itemId,
    tabIndex: resolvedTabIndex,
  }
}

export type ActionSheetListState = Record<string, unknown>

export interface ActionSheetListPortalRuntime {
  readonly listElement: HTMLDivElement
  readonly rovingStore: ActionSheetRovingStore
  readonly handleFocus: (event: FocusEvent<HTMLDivElement>) => void
  readonly handleKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
}

export interface ActionSheetListProps<
  TState extends ActionSheetListState = ActionSheetListState,
> extends Omit<useRender.ComponentProps<"div", TState>, "className" | "style"> {
  readonly className?: string | undefined
  readonly style?:
    CSSProperties | ((state: TState) => CSSProperties | undefined) | undefined
  readonly renderState?: TState | undefined
  readonly loopFocus?: boolean | undefined
  readonly onExternalPortalReady?:
    ((runtime: ActionSheetListPortalRuntime | null) => void) | undefined
}

export function ActionSheetList<
  TState extends ActionSheetListState = ActionSheetListState,
>({
  render,
  renderState,
  className,
  style,
  loopFocus: loopFocusProp,
  onExternalPortalReady,
  onKeyDown,
  onFocus,
  ref,
  ...props
}: ActionSheetListProps<TState>) {
  const menuContext = useOptionalResponsiveMenuStable()
  const resolvedLoopFocus =
    loopFocusProp ?? menuContext?.state.loopFocus ?? true
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)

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

  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    onFocus?.(event)
    const container = listRef.current
    if (container === null || !(event.target instanceof HTMLElement)) {
      return
    }
    const item = event.target.closest<HTMLElement>(MENU_ITEM_SELECTOR)
    if (item === null || item.closest('[role="menu"]') !== container) {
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

    const container = listRef.current
    const target = event.target
    if (
      container === null ||
      !(target instanceof Node) ||
      !container.contains(target)
    ) {
      return
    }
    const targetElement =
      target instanceof Element ? target : target.parentElement
    if (targetElement?.closest('[role="menu"]') !== container) {
      return
    }

    if (isEditableElement(target)) {
      return
    }

    const items = getEnabledMenuItems(container)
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
      let nextIndex: number
      if (currentIndex === -1) {
        nextIndex = 0
      } else if (resolvedLoopFocus) {
        nextIndex = (currentIndex + 1) % items.length
      } else {
        nextIndex = Math.min(currentIndex + 1, items.length - 1)
      }
      focusMenuItem(items[nextIndex])
      return
    }
    if (event.key === "ArrowUp") {
      event.preventDefault()
      let prevIndex: number
      if (currentIndex === -1) {
        prevIndex = items.length - 1
      } else if (resolvedLoopFocus) {
        prevIndex = (currentIndex - 1 + items.length) % items.length
      } else {
        prevIndex = Math.max(currentIndex - 1, 0)
      }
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

  const handleFocusRef = useRef(handleFocus)
  const handleKeyDownRef = useRef(handleKeyDown)
  useIsomorphicLayoutEffect(() => {
    handleFocusRef.current = handleFocus
    handleKeyDownRef.current = handleKeyDown
  })

  const dispatchPortalFocus = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      handleFocusRef.current(event)
    },
    [],
  )
  const dispatchPortalKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      handleKeyDownRef.current(event)
    },
    [],
  )

  useIsomorphicLayoutEffect(() => {
    if (onExternalPortalReady === undefined) {
      return
    }
    const listElement = listRef.current
    if (listElement === null) {
      return
    }
    onExternalPortalReady({
      listElement,
      rovingStore,
      handleFocus: dispatchPortalFocus,
      handleKeyDown: dispatchPortalKeyDown,
    })
    return () => {
      onExternalPortalReady(null)
    }
  }, [
    dispatchPortalFocus,
    dispatchPortalKeyDown,
    onExternalPortalReady,
    rovingStore,
  ])

  const resolvedRenderState =
    renderState ?? (EMPTY_ACTION_SHEET_STATE as TState)
  const listElement = useRender<TState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: mergedRef,
    state: resolvedRenderState,
    props: {
      role: "menu",
      "data-slot": "action-sheet-list",
      ...surfaceAttrs,
      className: cn("flex w-full flex-col gap-0.5 p-1 outline-none", className),
      style: resolveActionSheetStyle(style, resolvedRenderState),
      onFocus: handleFocus,
      onKeyDown: handleKeyDown,
      ...props,
    },
  })

  return (
    <ActionSheetRovingContext value={rovingStore}>
      {listElement}
    </ActionSheetRovingContext>
  )
}

type ActionSheetGroupLabelSetter = (
  updater:
    string | undefined | ((prev: string | undefined) => string | undefined),
) => void

export const ActionSheetGroupContext =
  createContext<ActionSheetGroupLabelSetter | null>(null)

export type ActionSheetGroupState = Record<string, never>

export interface ActionSheetGroupProps extends Omit<
  useRender.ComponentProps<"div", ActionSheetGroupState>,
  "className" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetGroupState) => CSSProperties | undefined)
    | undefined
}

export function ActionSheetGroup({
  render,
  ref,
  className,
  style,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: ActionSheetGroupProps) {
  const menuContext = useOptionalResponsiveMenuStable()
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)
  const [labelId, setLabelId] = useState<string | undefined>(undefined)

  const groupElement = useRender<ActionSheetGroupState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state: EMPTY_ACTION_SHEET_STATE,
    props: {
      role: "group",
      "data-slot": "action-sheet-group",
      ...surfaceAttrs,
      "aria-labelledby": ariaLabelledByProp ?? labelId,
      className: cn("flex w-full flex-col gap-0.5", className),
      style: resolveActionSheetStyle(style, EMPTY_ACTION_SHEET_STATE),
      ...props,
    },
  })

  return (
    <ActionSheetGroupContext value={setLabelId}>
      {groupElement}
    </ActionSheetGroupContext>
  )
}

export type ActionSheetLabelState = Record<string, never>

export interface ActionSheetLabelProps extends Omit<
  useRender.ComponentProps<"div", ActionSheetLabelState>,
  "className" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetLabelState) => CSSProperties | undefined)
    | undefined
  readonly inset?: boolean | undefined
}

export function ActionSheetLabel({
  render,
  ref,
  className,
  style,
  inset,
  id: idProp,
  ...props
}: ActionSheetLabelProps) {
  const menuContext = useOptionalResponsiveMenuStable()
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)
  const {
    fallbackId,
    syncedId,
    ref: syncedRef,
  } = useSyncedRenderElementId<HTMLDivElement>({
    render,
    id: idProp,
    ref,
  })
  const setLabelId = use(ActionSheetGroupContext)
  const warnedOutsideGroupRef = useRef(false)

  useIsomorphicLayoutEffect(() => {
    if (setLabelId === null) {
      return
    }
    setLabelId(syncedId)
    return () => {
      setLabelId((current) => (current === syncedId ? undefined : current))
    }
  }, [syncedId, setLabelId])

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

  return useRender<ActionSheetLabelState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: syncedRef,
    state: EMPTY_ACTION_SHEET_STATE,
    props: {
      id: fallbackId,
      "aria-hidden": setLabelId !== null ? "true" : undefined,
      "data-slot": "action-sheet-label",
      ...surfaceAttrs,
      "data-inset": inset ? "" : undefined,
      className: cn(
        "px-3 py-2 text-xs font-medium text-muted-foreground data-inset:pl-9",
        className,
      ),
      style: resolveActionSheetStyle(style, EMPTY_ACTION_SHEET_STATE),
      ...props,
    },
  })
}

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
  "disabled" | "className" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetItemState) => CSSProperties | undefined)
    | undefined
  readonly variant?: "default" | "destructive" | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly closeOnClick?: boolean | undefined
  readonly nativeButton?: boolean | undefined
}

export function ActionSheetItem({
  render,
  className,
  style,
  variant = "default",
  inset = false,
  disabled = false,
  closeOnClick = true,
  nativeButton,
  onClick,
  onKeyDown,
  type,
  tabIndex: tabIndexProp,
  ref,
  ...props
}: ActionSheetItemProps) {
  const menuContext = useOptionalResponsiveMenuStable()
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)
  const { itemId, tabIndex } = useActionSheetRovingTabIndex(
    disabled,
    tabIndexProp,
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target)
    ) {
      return
    }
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

  const { render: resolvedRender, defaultButtonProps } =
    resolveActionSheetButtonRenderProps(render, nativeButton, type, disabled)

  return useRender<ActionSheetItemState, HTMLElement>({
    defaultTagName: "button",
    render: resolvedRender,
    ref,
    state,
    stateAttributesMapping: ACTION_SHEET_ITEM_STATE_MAPPING,
    props: {
      role: "menuitem",
      "data-slot": "action-sheet-item",
      "data-action-sheet-item-id": itemId,
      ...surfaceAttrs,
      "aria-disabled": disabled ? "true" : undefined,
      tabIndex: resolveActionSheetRowTabIndex(
        tabIndex,
        render !== undefined,
        disabled,
      ),
      className: cn(
        ACTION_SHEET_ROW_BASE_CLASS,
        ACTION_SHEET_DESTRUCTIVE_CLASS,
        className,
      ),
      style: resolveActionSheetStyle(style, state),
      ...defaultButtonProps,
      ...props,
      onClick: handleClick,
      onKeyDown: handleKeyDown,
    },
  })
}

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
  "disabled" | "className" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetSelectableItemState) => CSSProperties | undefined)
    | undefined
  readonly itemRole: "menuitemcheckbox" | "menuitemradio"
  readonly dataSlot: string
  readonly indicatorSlot: string
  readonly checked: boolean
  readonly disabled: boolean
  readonly inset: boolean
  readonly nativeButton?: boolean | undefined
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
  nativeButton,
  type,
  onActivate,
  onClick,
  onKeyDown,
  tabIndex: tabIndexProp,
  className,
  style,
  children,
  ref,
  ...props
}: ActionSheetSelectableRowProps) {
  const menuContext = useOptionalResponsiveMenuStable()
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)
  const { itemId, tabIndex } = useActionSheetRovingTabIndex(
    disabled,
    tabIndexProp,
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target)
    ) {
      return
    }
    if (disabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    onClick?.(event)
    onActivate(event)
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

  const { render: resolvedRender, defaultButtonProps } =
    resolveActionSheetButtonRenderProps(render, nativeButton, type, disabled)

  return useRender<ActionSheetSelectableItemState, HTMLElement>({
    defaultTagName: "button",
    render: resolvedRender,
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
      tabIndex: resolveActionSheetRowTabIndex(
        tabIndex,
        render !== undefined,
        disabled,
      ),
      className: cn(ACTION_SHEET_ROW_BASE_CLASS, "pr-10", className),
      style: resolveActionSheetStyle(style, state),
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

export type ActionSheetItemChangeEventDetails =
  SyntheticOverlayChangeEventDetails<"item-press", globalThis.MouseEvent>

export interface ActionSheetCheckboxItemProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetSelectableItemState>,
  "disabled" | "className" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetSelectableItemState) => CSSProperties | undefined)
    | undefined
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails: ActionSheetItemChangeEventDetails,
      ) => void)
    | undefined
  readonly closeOnClick?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly nativeButton?: boolean | undefined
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
  const menuContext = useOptionalResponsiveMenuStable()
  const isControlled = checkedProp !== undefined
  const [uncontrolledChecked, setUncontrolledChecked] =
    useState<boolean>(defaultChecked)
  const isChecked = isControlled ? checkedProp : uncontrolledChecked

  const handleActivate = (event: MouseEvent<HTMLButtonElement>) => {
    const nextChecked = !isChecked
    const eventDetails = createOverlayChangeEventDetails({
      reason: "item-press",
      event: event.nativeEvent,
      trigger: event.currentTarget,
    })
    onCheckedChange?.(nextChecked, eventDetails)
    if (eventDetails.isCanceled) {
      return
    }
    if (!isControlled) {
      setUncontrolledChecked(nextChecked)
    }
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

interface ActionSheetRadioGroupStateValue {
  readonly value: unknown
  readonly disabled: boolean
}

interface ActionSheetRadioGroupActionsValue {
  readonly selectValue: (
    nextValue: unknown,
    eventDetails: ActionSheetItemChangeEventDetails,
  ) => void
}

const ActionSheetRadioGroupStateContext =
  createContext<ActionSheetRadioGroupStateValue | null>(null)

const ActionSheetRadioGroupActionsContext =
  createContext<ActionSheetRadioGroupActionsValue | null>(null)

export type ActionSheetRadioGroupState = {
  readonly disabled: boolean
}

const ACTION_SHEET_RADIO_GROUP_STATE_MAPPING = {
  disabled(value: boolean): Record<string, string> | null {
    return value ? { "data-disabled": "" } : null
  },
}

export interface ActionSheetRadioGroupProps<TValue = unknown> extends Omit<
  useRender.ComponentProps<"div", ActionSheetRadioGroupState>,
  "className" | "style" | "defaultValue"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetRadioGroupState) => CSSProperties | undefined)
    | undefined
  readonly value?: TValue | undefined
  readonly defaultValue?: TValue | undefined
  readonly onValueChange?:
    | ((value: TValue, eventDetails: ActionSheetItemChangeEventDetails) => void)
    | undefined
  readonly disabled?: boolean | undefined
}

export function ActionSheetRadioGroup<TValue = unknown>({
  render,
  ref,
  className,
  style,
  "aria-labelledby": ariaLabelledByProp,
  value: valueProp,
  defaultValue,
  onValueChange,
  disabled = false,
  ...props
}: ActionSheetRadioGroupProps<TValue>) {
  const menuContext = useOptionalResponsiveMenuStable()
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)
  const [labelId, setLabelId] = useState<string | undefined>(undefined)

  const isControlled = valueProp !== undefined
  const [uncontrolledValue, setUncontrolledValue] = useState<
    TValue | undefined
  >(defaultValue)
  const currentValue = isControlled ? valueProp : uncontrolledValue
  const onValueChangeRef = useRef(onValueChange)

  useIsomorphicLayoutEffect(() => {
    onValueChangeRef.current = onValueChange
  }, [onValueChange])

  const selectValue = useCallback(
    (nextValue: unknown, eventDetails: ActionSheetItemChangeEventDetails) => {
      if (disabled) {
        return
      }
      onValueChangeRef.current?.(nextValue as TValue, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      if (!isControlled) {
        setUncontrolledValue(nextValue as TValue)
      }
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

  const renderState: ActionSheetRadioGroupState = { disabled }

  const radioGroupElement = useRender<
    ActionSheetRadioGroupState,
    HTMLDivElement
  >({
    defaultTagName: "div",
    render,
    ref,
    state: renderState,
    stateAttributesMapping: ACTION_SHEET_RADIO_GROUP_STATE_MAPPING,
    props: {
      role: "group",
      "data-slot": "action-sheet-radio-group",
      ...surfaceAttrs,
      "aria-labelledby": ariaLabelledByProp ?? labelId,
      "aria-disabled": disabled ? "true" : undefined,
      className: cn("flex w-full flex-col gap-0.5", className),
      style: resolveActionSheetStyle(style, renderState),
      ...props,
    },
  })

  return (
    <ActionSheetGroupContext value={setLabelId}>
      <ActionSheetRadioGroupActionsContext value={actionsValue}>
        <ActionSheetRadioGroupStateContext value={stateValue}>
          {radioGroupElement}
        </ActionSheetRadioGroupStateContext>
      </ActionSheetRadioGroupActionsContext>
    </ActionSheetGroupContext>
  )
}

export interface ActionSheetRadioItemProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetSelectableItemState>,
  "value" | "disabled" | "className" | "style"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetSelectableItemState) => CSSProperties | undefined)
    | undefined
  readonly value: unknown
  readonly closeOnClick?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly nativeButton?: boolean | undefined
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
  const menuContext = useOptionalResponsiveMenuStable()
  const radioState = use(ActionSheetRadioGroupStateContext)
  const radioActions = use(ActionSheetRadioGroupActionsContext)
  const isDisabled = disabled || Boolean(radioState?.disabled)
  const isChecked = radioState !== null && Object.is(radioState.value, value)

  const handleActivate = (event: MouseEvent<HTMLButtonElement>) => {
    const eventDetails = createOverlayChangeEventDetails({
      reason: "item-press",
      event: event.nativeEvent,
      trigger: event.currentTarget,
    })
    radioActions?.selectValue(value, eventDetails)
    if (!eventDetails.isCanceled && closeOnClick) {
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

export type ActionSheetSeparatorProps = Omit<
  ComponentProps<typeof Separator>,
  "className"
> & {
  readonly className?: string | undefined
}

export function ActionSheetSeparator({
  className,
  ...props
}: ActionSheetSeparatorProps) {
  const menuContext = useOptionalResponsiveMenuStable()
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)

  return (
    <Separator
      data-slot="action-sheet-separator"
      {...surfaceAttrs}
      className={cn("-mx-1 my-1 data-horizontal:w-auto", className)}
      {...props}
    />
  )
}

export type ActionSheetShortcutProps = ComponentProps<"span">

export function ActionSheetShortcut({
  className,
  ...props
}: ActionSheetShortcutProps) {
  const menuContext = useOptionalResponsiveMenuStable()
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)

  if (menuContext?.state.surface === "drawer") {
    return null
  }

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
