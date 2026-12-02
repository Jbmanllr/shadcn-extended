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
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import {
  isDevEnvironment,
  useIsomorphicLayoutEffect,
  useMergedRefs,
} from "@/components/ui/responsive-overlay"
import { Separator } from "@/components/ui/separator"
import {
  subscribeNoop,
  CHECK_ICON,
  ACTION_SHEET_ROW_BASE_CLASS,
  ACTION_SHEET_DESTRUCTIVE_CLASS,
  MENU_ITEM_SELECTOR,
  TYPEAHEAD_RESET_MS,
  isEditableElement,
  getEnabledMenuItems,
  getItemTypeaheadLabel,
  handleActionSheetRowKeyDown,
  resolveMenuSurfaceAttrs,
  useOptionalResponsiveMenu,
  type ActionSheetRovingStore,
} from "@/components/ui/responsive-action-sheet-core"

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

export const ActionSheetGroupContext =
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
