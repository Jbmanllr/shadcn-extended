"use client"

import {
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
  type ReactNode,
  type Ref,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { mergeProps } from "@base-ui/react/merge-props"
import type {
  BaseUIEvent,
  ComponentRenderFn,
  HTMLProps,
} from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { CheckIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  createOverlayChangeEventDetails,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
  type SyntheticOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import { Separator } from "@/components/ui/separator"
import { isEditableEventTarget } from "@/lib/dom-utils"
import {
  createActiveOptionStore,
  createTextTypeaheadMatcher,
  resolveLinearRovingIndex,
  type ActiveOptionStore,
} from "@/lib/roving-core"
import { isDevEnvironment, subscribeNoop } from "@/lib/runtime-primitives"
import {
  MENU_ITEM_SELECTOR,
  getEnabledMenuItems,
  isElementInRealm,
  isHTMLElementInRealm,
  isNodeInRealm,
  useMenuSurfaceAttrs,
  useOptionalResponsiveMenuStable,
} from "@/components/ui/responsive-action-sheet-core"

export const ACTION_SHEET_ROW_BASE_CLASS =
  "group/action-sheet-item relative flex min-h-11 w-full cursor-default items-center gap-2.5 rounded-md px-3 py-2 text-start text-sm text-popover-foreground outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus-visible:ring-2 focus-visible:ring-foreground/60 focus-visible:ring-inset not-data-[variant=destructive]:focus:**:text-accent-foreground active:bg-accent/80 data-inset:ps-9 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

const ACTION_SHEET_DESTRUCTIVE_CLASS =
  "data-[variant=destructive]:text-destructive data-[variant=destructive]:hover:bg-destructive/15 data-[variant=destructive]:hover:text-destructive data-[variant=destructive]:focus:bg-destructive/15 data-[variant=destructive]:focus:text-destructive data-[variant=destructive]:*:[svg]:text-destructive"

const EMPTY_ACTION_SHEET_STATE: Readonly<Record<string, never>> =
  /*#__PURE__*/ Object.freeze({})

export function resolveActionSheetStyle<TState>(
  style:
    CSSProperties | ((state: TState) => CSSProperties | undefined) | undefined,
  state: TState,
): CSSProperties | undefined {
  return typeof style === "function" ? style(state) : style
}

export function resolveNativeButton(
  render: unknown,
  nativeButton: boolean | undefined,
): boolean {
  if (nativeButton !== undefined) {
    return nativeButton
  }
  if (!isValidElement(render)) {
    return true
  }
  if (typeof render.type === "string") {
    return render.type === "button"
  }
  const renderProps = render.props as {
    readonly nativeButton?: unknown
    readonly render?: unknown
  } | null
  if (typeof renderProps?.nativeButton === "boolean") {
    return renderProps.nativeButton
  }
  if (render.type === Button || render.type === ButtonPrimitive) {
    if (renderProps?.render !== undefined) {
      return resolveNativeButton(renderProps.render, undefined)
    }
    return true
  }
  return false
}

function getItemTypeaheadLabel(item: HTMLElement): string {
  const explicitLabel = item.getAttribute("data-label")
  if (explicitLabel !== null && explicitLabel.trim().length > 0) {
    return explicitLabel.trim()
  }
  return (item.textContent ?? "").trim()
}

function getOwnListTargetElement(
  container: HTMLDivElement | null,
  target: EventTarget | null,
): Element | null {
  if (
    container === null ||
    !isNodeInRealm(target, container.ownerDocument) ||
    !container.contains(target)
  ) {
    return null
  }
  const targetElement = isElementInRealm(target, container.ownerDocument)
    ? target
    : target.parentElement
  return targetElement?.closest('[role="menu"]') === container
    ? targetElement
    : null
}

function isOwnMenuItemTarget(
  container: HTMLDivElement | null,
  target: EventTarget | null,
): boolean {
  const targetElement = getOwnListTargetElement(container, target)
  if (targetElement === null) {
    return false
  }
  const menuItem = targetElement.closest(MENU_ITEM_SELECTOR)
  return menuItem !== null && menuItem.closest('[role="menu"]') === container
}

export const ActionSheetRovingContext =
  /*#__PURE__*/ createContext<ActiveOptionStore | null>(null)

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

export interface ActionSheetListRuntime {
  readonly getListElement: () => HTMLDivElement | null
  readonly rovingStore: ActiveOptionStore
  readonly handleFocus: (event: FocusEvent<HTMLDivElement>) => void
  readonly handleBlur: (event: FocusEvent<HTMLDivElement>) => void
  readonly handleKeyDownCapture: (event: KeyboardEvent<HTMLDivElement>) => void
  readonly handleKeyUpCapture: (event: KeyboardEvent<HTMLDivElement>) => void
  readonly handleKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
}

export const ActionSheetListRuntimeContext =
  /*#__PURE__*/ createContext<ActionSheetListRuntime | null>(null)

export interface ActionSheetListProps<
  TState extends ActionSheetListState = ActionSheetListState,
> extends Omit<useRender.ComponentProps<"div", TState>, "className" | "style"> {
  readonly className?: string | undefined
  readonly style?:
    CSSProperties | ((state: TState) => CSSProperties | undefined) | undefined
  readonly renderState?: TState | undefined
  readonly loopFocus?: boolean | undefined
}

export function ActionSheetList<
  TState extends ActionSheetListState = ActionSheetListState,
>({
  render,
  renderState,
  className,
  style,
  loopFocus: loopFocusProp,
  onKeyDown,
  onKeyDownCapture,
  onKeyUpCapture,
  onFocus,
  onBlur,
  ref,
  ...props
}: ActionSheetListProps<TState>) {
  const menuContext = useOptionalResponsiveMenuStable()
  const resolvedLoopFocus =
    loopFocusProp ?? menuContext?.state.loopFocus ?? true
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)

  const [rovingStore] = useState<ActiveOptionStore>(() =>
    createActiveOptionStore(),
  )
  const [typeaheadMatcher] = useState(() => createTextTypeaheadMatcher())
  const listRef = useRef<HTMLDivElement | null>(null)
  const suppressNextSpaceKeyUpRef = useRef(false)
  const mergedRef = useMergedRefs(listRef, ref)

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
    const container = listRef.current
    const ObserverCtor =
      container?.ownerDocument?.defaultView?.MutationObserver ??
      (typeof MutationObserver !== "undefined" ? MutationObserver : undefined)
    let observer: MutationObserver | null = null
    if (container !== null && ObserverCtor !== undefined) {
      observer = new ObserverCtor(() => {
        syncActiveItem()
      })
      observer.observe(container, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: [
          "hidden",
          "inert",
          "disabled",
          "aria-disabled",
          "data-disabled",
        ],
      })
    }
    return () => {
      observer?.disconnect()
      rovingStore.bindSync(null)
    }
  }, [rovingStore, syncActiveItem])

  const focusMenuItem = (item: HTMLElement | undefined) => {
    if (item === undefined) {
      return
    }
    const itemId = item.dataset.actionSheetItemId
    if (itemId !== undefined && itemId.length > 0) {
      rovingStore.setActiveId(itemId)
    }
    item.focus()
  }

  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    onFocus?.(event)
    const container = listRef.current
    if (
      container === null ||
      !isHTMLElementInRealm(event.target, container.ownerDocument)
    ) {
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

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    onBlur?.(event)
    const container = listRef.current
    const nextTarget = event.relatedTarget
    if (
      container === null ||
      !isNodeInRealm(nextTarget, container.ownerDocument) ||
      !container.contains(nextTarget)
    ) {
      suppressNextSpaceKeyUpRef.current = false
    }
  }

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDownCapture?.(event)
    if (event.key !== " ") {
      suppressNextSpaceKeyUpRef.current = false
      return
    }
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return
    }

    const container = listRef.current
    if (
      container === null ||
      !isOwnMenuItemTarget(container, event.target) ||
      isEditableEventTarget(event.target) ||
      !typeaheadMatcher.isActive()
    ) {
      return
    }

    const items = getEnabledMenuItems(container)
    if (items.length === 0) {
      return
    }

    const active =
      container.ownerDocument?.activeElement ??
      (typeof document !== "undefined" ? document.activeElement : null)
    const currentIndex = isHTMLElementInRealm(active, container.ownerDocument)
      ? items.indexOf(active)
      : -1
    const labels = items.map(getItemTypeaheadLabel)
    const result = typeaheadMatcher.match(" ", labels, currentIndex)
    event.preventDefault()
    event.stopPropagation()
    suppressNextSpaceKeyUpRef.current = true
    if (result.matchedIndex !== -1) {
      focusMenuItem(items[result.matchedIndex])
    }
  }

  const handleKeyUpCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyUpCapture?.(event)
    if (
      event.key === " " &&
      suppressNextSpaceKeyUpRef.current &&
      getOwnListTargetElement(listRef.current, event.target) !== null
    ) {
      suppressNextSpaceKeyUpRef.current = false
      event.preventDefault()
      event.stopPropagation()
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    ) {
      return
    }

    const container = listRef.current
    const target = event.target
    if (
      container === null ||
      getOwnListTargetElement(container, target) === null
    ) {
      return
    }

    if (isEditableEventTarget(target)) {
      return
    }

    const items = getEnabledMenuItems(container)
    if (items.length === 0) {
      return
    }

    const active =
      container.ownerDocument?.activeElement ??
      (typeof document !== "undefined" ? document.activeElement : null)
    const currentIndex = isHTMLElementInRealm(active, container.ownerDocument)
      ? items.indexOf(active)
      : -1

    if (
      event.key === "Home" ||
      event.key === "End" ||
      event.key === "ArrowDown" ||
      event.key === "ArrowUp"
    ) {
      const nextIndex = resolveLinearRovingIndex(
        event.key,
        currentIndex,
        items.length,
        { loop: resolvedLoopFocus },
      )
      if (nextIndex !== null) {
        event.preventDefault()
        focusMenuItem(items[nextIndex])
      }
      return
    }

    // Printable-character NFC accent-insensitive typeahead (zero-timer).
    if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      if (event.key === " " && !typeaheadMatcher.isActive()) {
        return
      }
      const labels = items.map(getItemTypeaheadLabel)
      const result = typeaheadMatcher.match(event.key, labels, currentIndex)
      if (result.matchedIndex !== -1) {
        event.preventDefault()
        focusMenuItem(items[result.matchedIndex])
      }
    }
  }

  const handlersRef = useRef({
    handleFocus,
    handleBlur,
    handleKeyDownCapture,
    handleKeyUpCapture,
    handleKeyDown,
  })
  useIsomorphicLayoutEffect(() => {
    handlersRef.current = {
      handleFocus,
      handleBlur,
      handleKeyDownCapture,
      handleKeyUpCapture,
      handleKeyDown,
    }
  })

  const getListElement = useCallback(() => listRef.current, [])
  const dispatchPortalFocus = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      handlersRef.current.handleFocus(event)
    },
    [],
  )
  const dispatchPortalBlur = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      handlersRef.current.handleBlur(event)
    },
    [],
  )
  const dispatchPortalKeyDownCapture = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      handlersRef.current.handleKeyDownCapture(event)
    },
    [],
  )
  const dispatchPortalKeyUpCapture = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      handlersRef.current.handleKeyUpCapture(event)
    },
    [],
  )
  const dispatchPortalKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      handlersRef.current.handleKeyDown(event)
    },
    [],
  )

  const listRuntime = useMemo<ActionSheetListRuntime>(
    () => ({
      getListElement,
      rovingStore,
      handleFocus: dispatchPortalFocus,
      handleBlur: dispatchPortalBlur,
      handleKeyDownCapture: dispatchPortalKeyDownCapture,
      handleKeyUpCapture: dispatchPortalKeyUpCapture,
      handleKeyDown: dispatchPortalKeyDown,
    }),
    [
      dispatchPortalBlur,
      dispatchPortalFocus,
      dispatchPortalKeyDown,
      dispatchPortalKeyDownCapture,
      dispatchPortalKeyUpCapture,
      getListElement,
      rovingStore,
    ],
  )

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
      className: cn(
        "flex w-full flex-col gap-0.5 p-1 outline-hidden",
        className,
      ),
      style: resolveActionSheetStyle(style, resolvedRenderState),
      onFocus: handleFocus,
      onBlur: handleBlur,
      onKeyDownCapture: handleKeyDownCapture,
      onKeyUpCapture: handleKeyUpCapture,
      onKeyDown: handleKeyDown,
      ...props,
    },
  })

  return (
    <ActionSheetRovingContext value={rovingStore}>
      <ActionSheetListRuntimeContext value={listRuntime}>
        {listElement}
      </ActionSheetListRuntimeContext>
    </ActionSheetRovingContext>
  )
}

type ActionSheetGroupLabelSetter = (
  updater:
    string | undefined | ((prev: string | undefined) => string | undefined),
) => void

export const ActionSheetGroupContext =
  /*#__PURE__*/ createContext<ActionSheetGroupLabelSetter | null>(null)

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
      "[systheme] ActionSheetLabel was rendered outside an ActionSheetGroup or ActionSheetRadioGroup. Wrap labels and their items in a group so assistive technologies announce the group name.",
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
        "px-3 py-2 text-xs font-medium text-muted-foreground data-inset:ps-9",
        className,
      ),
      style: resolveActionSheetStyle(style, EMPTY_ACTION_SHEET_STATE),
      ...props,
    },
  })
}

export interface ActionSheetRowProps<TState> {
  readonly render:
    ReactElement | ComponentRenderFn<HTMLProps, TState> | undefined
  readonly state: TState
  readonly ref?: Ref<HTMLElement> | undefined
  readonly role: string
  readonly dataSlot: string
  readonly disabled: boolean
  readonly inset: boolean
  readonly nativeButton?: boolean | undefined
  readonly type?: "button" | "submit" | "reset" | undefined
  readonly tabIndex?: number | undefined
  readonly className?: string | undefined
  readonly rowClassName?: string | undefined
  readonly style?:
    CSSProperties | ((state: TState) => CSSProperties | undefined) | undefined
  readonly rowAttrs?: Record<string, unknown> | undefined
  readonly onActivate?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly onRowKeyDown?:
    ((event: BaseUIEvent<KeyboardEvent<HTMLElement>>) => void) | undefined
  readonly onClick?:
    ((event: BaseUIEvent<MouseEvent<HTMLButtonElement>>) => void) | undefined
  readonly onKeyDown?:
    ((event: BaseUIEvent<KeyboardEvent<HTMLButtonElement>>) => void) | undefined
  readonly restProps?: Record<string, unknown> | undefined
  readonly children?: ReactNode | undefined
}

export function ActionSheetRow<TState>({
  render,
  state,
  ref,
  role,
  dataSlot,
  disabled,
  inset,
  nativeButton,
  type,
  tabIndex: tabIndexProp,
  className,
  rowClassName,
  style,
  rowAttrs,
  onActivate,
  onRowKeyDown,
  onClick,
  onKeyDown,
  restProps,
  children,
}: ActionSheetRowProps<TState>) {
  const menuContext = useOptionalResponsiveMenuStable()
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)
  const { itemId, tabIndex } = useActionSheetRovingTabIndex(
    disabled,
    tabIndexProp,
  )
  const resolvedNativeButton = resolveNativeButton(render, nativeButton)

  const internalProps: HTMLProps & Record<string, unknown> = {
    role,
    "data-slot": dataSlot,
    "data-action-sheet-item-id": itemId,
    ...surfaceAttrs,
    "data-inset": inset ? "" : undefined,
    ...(disabled ? { "aria-disabled": "true" as const } : {}),
    ...(tabIndex !== undefined ? { tabIndex } : {}),
    ...(type !== undefined ? { type } : {}),
    ...rowAttrs,
    onClick(event: MouseEvent<HTMLElement>) {
      if (
        !isNodeInRealm(event.target, event.currentTarget.ownerDocument) ||
        !event.currentTarget.contains(event.target)
      ) {
        return
      }
      if (disabled) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      onActivate?.(event)
    },
    ...(onRowKeyDown !== undefined ? { onKeyDown: onRowKeyDown } : {}),
  }

  const guardedConsumerOnClick =
    onClick !== undefined
      ? (event: BaseUIEvent<MouseEvent<HTMLElement>>) => {
          if (
            !isNodeInRealm(event.target, event.currentTarget.ownerDocument) ||
            !event.currentTarget.contains(event.target)
          ) {
            event.preventBaseUIHandler()
            return
          }
          onClick(event as BaseUIEvent<MouseEvent<HTMLButtonElement>>)
        }
      : undefined

  const consumerProps: HTMLProps = {
    ...(restProps as HTMLProps | undefined),
    ...(guardedConsumerOnClick !== undefined
      ? { onClick: guardedConsumerOnClick }
      : {}),
    ...(onKeyDown !== undefined
      ? { onKeyDown: onKeyDown as HTMLProps["onKeyDown"] }
      : {}),
  }

  const resolvedStyle = resolveActionSheetStyle(style, state)
  const mergedProps = mergeProps(
    internalProps,
    consumerProps,
    resolvedStyle !== undefined ? { style: resolvedStyle } : undefined,
  )
  const resolvedRender =
    typeof render === "function"
      ? (buttonProps: HTMLProps) => render(buttonProps, state)
      : render
  const childrenProps = children !== undefined ? { children } : {}

  return (
    <ButtonPrimitive
      {...(mergedProps as ComponentProps<typeof ButtonPrimitive>)}
      ref={ref}
      disabled={disabled}
      nativeButton={resolvedNativeButton}
      render={resolvedRender}
      className={cn(ACTION_SHEET_ROW_BASE_CLASS, rowClassName, className)}
      {...childrenProps}
    />
  )
}

export type ActionSheetItemState = {
  readonly disabled: boolean
  readonly variant: "default" | "destructive"
  readonly inset: boolean
}

export interface ActionSheetItemProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetItemState>,
  "disabled" | "className" | "style" | "onClick" | "onKeyDown"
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
  readonly onClick?:
    ((event: BaseUIEvent<MouseEvent<HTMLButtonElement>>) => void) | undefined
  readonly onKeyDown?:
    ((event: BaseUIEvent<KeyboardEvent<HTMLButtonElement>>) => void) | undefined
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
  role: roleProp,
  tabIndex: tabIndexProp,
  ref,
  children,
  ...props
}: ActionSheetItemProps) {
  const menuContext = useOptionalResponsiveMenuStable()
  const state: ActionSheetItemState = {
    disabled,
    variant,
    inset,
  }

  return (
    <ActionSheetRow
      render={render}
      state={state}
      ref={ref as Ref<HTMLElement> | undefined}
      role={roleProp ?? "menuitem"}
      dataSlot="action-sheet-item"
      disabled={disabled}
      inset={inset}
      nativeButton={nativeButton}
      type={type}
      tabIndex={tabIndexProp}
      className={className}
      rowClassName={ACTION_SHEET_DESTRUCTIVE_CLASS}
      style={style}
      rowAttrs={{ "data-variant": variant }}
      onActivate={
        closeOnClick
          ? () => {
              menuContext?.actions.closeAll()
            }
          : undefined
      }
      onClick={onClick}
      onKeyDown={onKeyDown}
      restProps={props}
    >
      {children}
    </ActionSheetRow>
  )
}

export type ActionSheetSelectableItemState = {
  readonly checked: boolean
  readonly disabled: boolean
  readonly inset: boolean
}

interface ActionSheetSelectableRowProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetSelectableItemState>,
  "disabled" | "className" | "style" | "onClick" | "onKeyDown"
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
  readonly onActivate: (event: MouseEvent<HTMLElement>) => void
  readonly onClick?:
    ((event: BaseUIEvent<MouseEvent<HTMLButtonElement>>) => void) | undefined
  readonly onKeyDown?:
    ((event: BaseUIEvent<KeyboardEvent<HTMLButtonElement>>) => void) | undefined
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
  const state: ActionSheetSelectableItemState = {
    checked,
    disabled,
    inset,
  }

  return (
    <ActionSheetRow
      render={render}
      state={state}
      ref={ref as Ref<HTMLElement> | undefined}
      role={roleProp ?? itemRole}
      dataSlot={dataSlot}
      disabled={disabled}
      inset={inset}
      nativeButton={nativeButton}
      type={type}
      tabIndex={tabIndexProp}
      className={className}
      rowClassName="pe-10"
      style={style}
      rowAttrs={{
        "aria-checked": checked,
        "data-checked": checked ? "" : undefined,
        "data-unchecked": !checked ? "" : undefined,
      }}
      onActivate={onActivate}
      onClick={onClick}
      onKeyDown={onKeyDown}
      restProps={props}
    >
      <span
        data-slot={indicatorSlot}
        className="pointer-events-none absolute end-3 flex items-center justify-center"
      >
        {checked ? <CheckIcon aria-hidden="true" /> : null}
      </span>
      {children}
    </ActionSheetRow>
  )
}

export type ActionSheetItemChangeEventDetails =
  SyntheticOverlayChangeEventDetails<"item-press", globalThis.MouseEvent>

export interface ActionSheetCheckboxItemProps extends Omit<
  useRender.ComponentProps<"button", ActionSheetSelectableItemState>,
  "disabled" | "className" | "style" | "onClick" | "onKeyDown"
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
  readonly onClick?:
    ((event: BaseUIEvent<MouseEvent<HTMLButtonElement>>) => void) | undefined
  readonly onKeyDown?:
    ((event: BaseUIEvent<KeyboardEvent<HTMLButtonElement>>) => void) | undefined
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

  const handleActivate = (event: MouseEvent<HTMLElement>) => {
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
  /*#__PURE__*/ createContext<ActionSheetRadioGroupStateValue | null>(null)

const ActionSheetRadioGroupActionsContext =
  /*#__PURE__*/ createContext<ActionSheetRadioGroupActionsValue | null>(null)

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
  "value" | "disabled" | "className" | "style" | "onClick" | "onKeyDown"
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
  readonly onClick?:
    ((event: BaseUIEvent<MouseEvent<HTMLButtonElement>>) => void) | undefined
  readonly onKeyDown?:
    ((event: BaseUIEvent<KeyboardEvent<HTMLButtonElement>>) => void) | undefined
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

  const handleActivate = (event: MouseEvent<HTMLElement>) => {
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
        "ms-auto text-xs tracking-widest text-muted-foreground group-hover/action-sheet-item:text-accent-foreground group-focus/action-sheet-item:text-accent-foreground group-data-[variant=destructive]/action-sheet-item:text-destructive [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}
