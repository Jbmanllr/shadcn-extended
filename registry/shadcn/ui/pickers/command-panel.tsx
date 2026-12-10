"use client"

import {
  createContext,
  isValidElement,
  memo,
  use,
  useEffect,
  useId,
  useMemo,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react"
import { Autocomplete } from "@base-ui/react/autocomplete"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { SearchIcon } from "lucide-react"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import {
  CommandPanel,
  CommandPanelBody,
  extractCommandItemKeywords,
  stringifyCommandItem,
  useCommandActions,
  useCommandFilter,
  useCommandInternal,
  useCommandItemsEmptyState,
  useCommandMeta,
  useCommandSearch,
  useOptionalCommandInternal,
  useCommandPanel,
  type CommandSearchSlice,
  type CommandPanelActions,
  type CommandPanelBodyProps,
  type CommandPanelContextValue,
  type CommandPanelFilter,
  type CommandPanelItemGroup,
  type CommandPanelItems,
  type CommandPanelMeta,
  type CommandPanelProps,
  type CommandPanelStableActions,
  type CommandPanelState,
  type CommandPanelSurface,
  type UseCommandSearchOptions,
} from "@/components/ui/command-panel-core"
import { Separator } from "@/components/ui/separator"
import { isEditableEventTarget } from "@/lib/dom-utils"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { subscribeNoop } from "@/lib/runtime-primitives"

const COMMAND_INPUT_ELEMENT = <InputGroupInput />
const COMMAND_SEPARATOR_ELEMENT = (
  <Separator role="presentation" aria-hidden="true" />
)
const SEARCH_ICON = (
  <SearchIcon aria-hidden="true" className="shrink-0 opacity-50" />
)

// overflow-y-auto: scrollable command listbox; CommandPanelGroup and CommandPanelItem supply horizontal padding
const COMMAND_SCROLL_BODY_CLASS =
  "min-h-0 flex-1 touch-auto overflow-y-auto overscroll-contain"

function getFalseServerSnapshot(): boolean {
  return false
}

const EMPTY_COMMAND_LOADING_STATE = Object.freeze({})

function isOutsideCommandList(
  currentTarget: EventTarget | null,
  target: EventTarget | null,
): boolean {
  if (
    currentTarget === null ||
    typeof currentTarget !== "object" ||
    typeof (currentTarget as { readonly contains?: unknown }).contains !==
      "function"
  ) {
    return false
  }
  if (typeof Node !== "undefined" && !(target instanceof Node)) {
    return true
  }
  return !(currentTarget as Node).contains(target as Node | null)
}

const plainTextCache = new WeakMap<object, string>()

function extractCommandPlainText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return ""
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node)
  }
  if (Array.isArray(node)) {
    const cached = plainTextCache.get(node)
    if (cached !== undefined) {
      return cached
    }
    const text = node.map(extractCommandPlainText).join(" ").trim()
    plainTextCache.set(node, text)
    return text
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    const cached = plainTextCache.get(node)
    if (cached !== undefined) {
      return cached
    }
    const text = extractCommandPlainText(node.props.children)
    plainTextCache.set(node, text)
    return text
  }
  return ""
}

const CommandPanelGroupContext = createContext<string | null>(null)
const InsideCommandCollectionContext = createContext<boolean>(false)

/** Props for `<CommandPanelCollection>`. */
export type CommandPanelCollectionProps = ComponentProps<
  typeof Autocomplete.Collection
>

export function CommandPanelCollection({
  children,
}: CommandPanelCollectionProps) {
  return (
    <InsideCommandCollectionContext value={true}>
      <Autocomplete.Collection>{children}</Autocomplete.Collection>
    </InsideCommandCollectionContext>
  )
}

export function useCommandFilteredItems<
  ItemValue = unknown,
>(): readonly ItemValue[] {
  const internal = useOptionalCommandInternal()
  useIsomorphicLayoutEffect(() => {
    if (internal === null) {
      return
    }
    return internal.registerFilteredItemsConsumer()
  }, [internal])
  return Autocomplete.useFilteredItems<ItemValue>()
}

export {
  CommandPanel,
  CommandPanelBody,
  useCommandActions,
  useCommandMeta,
  useCommandSearch,
  useCommandPanel,
  type CommandSearchSlice,
  type CommandPanelActions,
  type CommandPanelBodyProps,
  type CommandPanelContextValue,
  type CommandPanelFilter,
  type CommandPanelItemGroup,
  type CommandPanelItems,
  type CommandPanelMeta,
  type CommandPanelProps,
  type CommandPanelStableActions,
  type CommandPanelState,
  type CommandPanelSurface,
  type UseCommandSearchOptions,
}

function useCommandIsListEmpty(meta: CommandPanelMeta): boolean {
  const itemsEmptyState = useCommandItemsEmptyState()
  const storeIsEmpty = useSyncExternalStore(
    itemsEmptyState !== undefined
      ? subscribeNoop
      : meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsListEmpty,
    getFalseServerSnapshot,
  )
  return itemsEmptyState !== undefined ? itemsEmptyState : storeIsEmpty
}

export interface CommandPanelInputProps extends Omit<
  ComponentProps<typeof Autocomplete.Input>,
  "className"
> {
  readonly className?: string | undefined
  readonly wrapperClassName?: string | undefined
}

/**
 * Search input inside `CommandPanel` backed by `@base-ui/react/autocomplete`
 * `Autocomplete.Input` composed with host `InputGroup` + `InputGroupAddon` +
 * `InputGroupInput`.
 * Marks `data-base-ui-swipe-ignore` and enforces `16px` (`text-base`) on
 * coarse pointers to prevent iOS Safari focus auto-zoom.
 */
export function CommandPanelInput({
  ref,
  className,
  wrapperClassName,
  placeholder,
  onKeyDown,
  render,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-activedescendant": ariaActiveDescendant,
  ...props
}: CommandPanelInputProps) {
  const meta = useCommandMeta()
  const actions = useCommandActions()

  const isEmpty = useCommandIsListEmpty(meta)
  const mergedRef = useMergedRefs(meta.inputRef, ref)

  return (
    <div
      data-slot="command-panel-input-wrapper"
      data-picker-zone="header"
      className={cn(
        "shrink-0 any-pointer-coarse:[&_input]:text-base any-pointer-coarse:[&_select]:text-base",
        meta.surface === "drawer" || meta.surface === "sheet"
          ? "p-2 pb-1"
          : "p-1 pb-0",
        wrapperClassName,
      )}
    >
      <InputGroup>
        <InputGroupAddon align="inline-start">{SEARCH_ICON}</InputGroupAddon>
        <Autocomplete.Input
          data-base-ui-swipe-ignore=""
          {...props}
          ref={mergedRef}
          render={render ?? COMMAND_INPUT_ELEMENT}
          placeholder={placeholder}
          aria-label={
            ariaLabel ??
            (ariaLabelledBy ? undefined : (placeholder ?? "Search commands"))
          }
          {...(ariaLabelledBy !== undefined
            ? { "aria-labelledby": ariaLabelledBy }
            : {})}
          {...(isEmpty
            ? { "aria-activedescendant": undefined }
            : ariaActiveDescendant !== undefined
              ? { "aria-activedescendant": ariaActiveDescendant }
              : {})}
          onKeyDown={(event) => {
            const isComposing =
              event.nativeEvent.isComposing || event.keyCode === 229
            if (isComposing) {
              event.preventBaseUIHandler()
            }
            onKeyDown?.(event)
            if (isComposing || event.defaultPrevented) {
              return
            }
            if (isEmpty && event.key === "Enter") {
              event.preventBaseUIHandler()
              return
            }
            if (
              event.key === "Backspace" &&
              !event.repeat &&
              !event.metaKey &&
              !event.ctrlKey &&
              !event.altKey &&
              event.currentTarget.value.length === 0 &&
              meta.hasActivePage &&
              actions.popPage !== undefined
            ) {
              event.preventDefault()
              actions.popPage()
            }
          }}
          className={cn("any-pointer-coarse:text-base", className)}
        />
      </InputGroup>
    </div>
  )
}

export interface CommandPanelListProps extends Omit<
  ComponentProps<typeof Autocomplete.List>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Scrollable `role="listbox"` container for `CommandPanelGroup` and
 * `CommandPanelItem` nodes. Hides itself via `data-empty:hidden` when zero
 * items match so `CommandPanelEmpty` and `CommandPanelLoading` render
 * outside `role="listbox"` with zero `axe` `aria-required-children` errors.
 */
export function CommandPanelList({
  ref,
  className,
  onKeyDown,
  onPointerMove,
  children,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: CommandPanelListProps) {
  const meta = useCommandMeta()
  const internal = useCommandInternal()
  const isEmpty = useCommandIsListEmpty(meta)

  const isLoading = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsLoading,
    getFalseServerSnapshot,
  )

  const mergedRef = useMergedRefs(meta.listRef, ref)

  const resolvedChildren = useMemo(
    () =>
      typeof children === "function" ? (
        <CommandPanelCollection>{children}</CommandPanelCollection>
      ) : (
        children
      ),
    [children],
  )

  return (
    <Autocomplete.List
      ref={mergedRef}
      data-slot="command-panel-list"
      data-surface={meta.surface}
      data-picker-zone="body"
      data-responsive-overlay-body={meta.isDialog ? "" : undefined}
      data-empty={isEmpty ? "" : undefined}
      aria-busy={isLoading ? true : undefined}
      aria-label={ariaLabel ?? (ariaLabelledBy ? undefined : "Commands")}
      aria-labelledby={ariaLabelledBy}
      onKeyDown={(event) => {
        const isComposing =
          event.nativeEvent.isComposing || event.keyCode === 229
        if (
          isComposing ||
          isOutsideCommandList(event.currentTarget, event.target) ||
          isEditableEventTarget(event.target)
        ) {
          event.preventBaseUIHandler()
        }
        onKeyDown?.(event)
      }}
      onPointerMove={(event) => {
        onPointerMove?.(event)
        if (!internal.shouldHighlightItemOnHover()) {
          event.preventBaseUIHandler()
        }
      }}
      className={cn(
        COMMAND_SCROLL_BODY_CLASS,
        "scroll-py-1 overflow-x-hidden outline-none data-empty:hidden",
        (meta.surface === "embedded" || meta.surface === "dialog") &&
          "max-h-72",
        (meta.surface === "drawer" || meta.surface === "sheet") && "p-1 pb-2",
        className,
      )}
      {...props}
    >
      {resolvedChildren}
    </Autocomplete.List>
  )
}

export interface CommandPanelEmptyProps extends Omit<
  ComponentProps<typeof Autocomplete.Status>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Empty state backed by `@base-ui/react/autocomplete` `Autocomplete.Status`
 * rendered outside `CommandPanelList` (`role="listbox"`) so screen readers
 * receive polite announcements without triggering `axe` `aria-required-children`
 * violations. Keeps the live region mounted (`empty:h-0 empty:overflow-hidden
 * empty:p-0`) so dynamic empty-state transitions announce reliably.
 */
export function CommandPanelEmpty({
  className,
  children,
  ...props
}: CommandPanelEmptyProps) {
  const meta = useCommandMeta()
  const isEmpty = useCommandIsListEmpty(meta)

  const isLoading = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsLoading,
    getFalseServerSnapshot,
  )

  const shouldShow = isEmpty && !isLoading

  return (
    <Autocomplete.Status
      data-slot="command-panel-empty"
      className={cn(
        "py-6 text-center text-sm text-muted-foreground empty:h-0 empty:overflow-hidden empty:p-0",
        className,
      )}
      {...props}
    >
      {shouldShow ? children : null}
    </Autocomplete.Status>
  )
}

export interface CommandPanelLoadingProps extends Omit<
  ComponentProps<typeof Autocomplete.Status>,
  "className"
> {
  readonly progress?: number | undefined
  readonly label?: string | undefined
  readonly className?: string | undefined
}

function CommandPanelDeterminateLoading({
  progress,
  label,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: CommandPanelLoadingProps & { readonly progress: number }) {
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_COMMAND_LOADING_STATE) : style

  return useRender({
    defaultTagName: "div",
    render,
    ref,
    state: EMPTY_COMMAND_LOADING_STATE,
    props: {
      "data-slot": "command-panel-loading",
      ...mergeProps<"div">(
        {
          role: "progressbar",
          ...(progress !== undefined ? { "aria-valuenow": progress } : {}),
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-label": label ?? "Loading",
          className: cn(
            "py-6 text-center text-sm text-muted-foreground",
            className,
          ),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
          ...(children !== undefined ? { children } : {}),
        },
        props,
      ),
    },
  })
}

export function CommandPanelLoading({
  progress,
  label,
  className,
  children,
  ...props
}: CommandPanelLoadingProps) {
  const meta = useCommandMeta()

  useIsomorphicLayoutEffect(() => {
    return meta.visibilityStore.registerLoading()
  }, [meta.visibilityStore])

  if (progress !== undefined) {
    return (
      <CommandPanelDeterminateLoading
        progress={progress}
        label={label}
        className={className}
        {...props}
      >
        {children}
      </CommandPanelDeterminateLoading>
    )
  }

  return (
    <Autocomplete.Status
      data-slot="command-panel-loading"
      aria-busy="true"
      aria-label={label}
      className={cn(
        "py-6 text-center text-sm text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </Autocomplete.Status>
  )
}

export interface CommandPanelGroupProps extends Omit<
  ComponentProps<typeof Autocomplete.Group>,
  "className"
> {
  readonly heading?: ReactNode | undefined
  readonly forceMount?: boolean | undefined
  readonly className?: string | undefined
}

export function CommandPanelGroup({
  heading,
  forceMount = false,
  className,
  children,
  ...props
}: CommandPanelGroupProps) {
  const meta = useCommandMeta()
  const groupId = useId()

  const isGroupEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    () =>
      !forceMount &&
      !meta.hasItemsProp &&
      meta.visibilityStore.getIsGroupEmpty(groupId),
    getFalseServerSnapshot,
  )

  return (
    <CommandPanelGroupContext value={groupId}>
      <Autocomplete.Group
        data-slot="command-panel-group"
        hidden={isGroupEmpty}
        className={cn("overflow-hidden p-1 text-foreground", className)}
        {...props}
      >
        {heading !== undefined ? (
          <Autocomplete.GroupLabel
            data-slot="command-panel-group-heading"
            className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
          >
            {heading}
          </Autocomplete.GroupLabel>
        ) : null}
        {children}
      </Autocomplete.Group>
    </CommandPanelGroupContext>
  )
}

export interface CommandPanelItemProps<ItemValue = string> extends Omit<
  ComponentProps<typeof Autocomplete.Item>,
  "className" | "value" | "onSelect" | "index"
> {
  readonly value?: ItemValue | undefined
  readonly index?: number | undefined
  readonly keywords?: readonly string[] | undefined
  readonly onSelect?: ((value: ItemValue) => void) | undefined
  /**
   * Whether activating this item closes an enclosing `AdaptiveCommandDialog`.
   * Defaults to `true` when rendered inside a dialog overlay.
   */
  readonly closeOnSelect?: boolean | undefined
  readonly forceMount?: boolean | undefined
  readonly className?: string | undefined
}

/**
 * Individual command item backed by `@base-ui/react/autocomplete`
 * `Autocomplete.Item` (`focusableWhenDisabled: true`, `data-highlighted`,
 * `data-disabled`). Registers visibility strictly in the commit phase and
 * applies `content-visibility: auto; contain-intrinsic-size: auto 44px` when
 * not `virtualized`.
 */
function CommandPanelItemInner<ItemValue = string>({
  value: valueProp,
  index,
  keywords,
  onSelect,
  closeOnSelect,
  disabled = false,
  forceMount = false,
  onClick,
  onMouseMove,
  onPointerLeave,
  className,
  children,
  ...props
}: CommandPanelItemProps<ItemValue>) {
  const filter = useCommandFilter()
  const actions = useCommandActions()
  const meta = useCommandMeta()
  const internal = useCommandInternal()
  const groupId = use(CommandPanelGroupContext)
  const isInsideCollection = use(InsideCommandCollectionContext)
  const itemId = useId()

  const extractedPlainText = useMemo(
    () => (valueProp !== undefined ? "" : extractCommandPlainText(children)),
    [children, valueProp],
  )

  const resolvedValue = (
    valueProp !== undefined ? valueProp : extractedPlainText
  ) as ItemValue

  const isStaticItemOutsideCollection =
    filter.hasItemsProp &&
    !filter.hasExternalFilteredItems &&
    !filter.virtualized &&
    !isInsideCollection &&
    index === undefined

  const hasFilteredItemsConsumer = useSyncExternalStore(
    isStaticItemOutsideCollection
      ? internal.subscribeFilteredItemsConsumer
      : subscribeNoop,
    internal.hasFilteredItemsConsumer,
    getFalseServerSnapshot,
  )

  useEffect(() => {
    if (
      isStaticItemOutsideCollection &&
      filter.shouldFilter &&
      !hasFilteredItemsConsumer
    ) {
      internal.warnItemsWithStaticChildren()
    }
  }, [
    filter.shouldFilter,
    hasFilteredItemsConsumer,
    internal,
    isStaticItemOutsideCollection,
  ])

  const needsDeclarativeFilter =
    !filter.hasItemsProp ||
    (isStaticItemOutsideCollection && !hasFilteredItemsConsumer)

  const resolvedKeywords = keywords ?? extractCommandItemKeywords(resolvedValue)

  const isVisible =
    !needsDeclarativeFilter ||
    forceMount ||
    !filter.shouldFilter ||
    filter.matchesItem(
      stringifyCommandItem(resolvedValue, filter.itemToStringValue),
      resolvedKeywords,
    )

  useIsomorphicLayoutEffect(() => {
    if (!needsDeclarativeFilter) {
      return
    }
    meta.visibilityStore.setItem(itemId, groupId, isVisible)
  }, [needsDeclarativeFilter, meta.visibilityStore, itemId, groupId, isVisible])

  useIsomorphicLayoutEffect(() => {
    if (!needsDeclarativeFilter) {
      return
    }
    return () => {
      meta.visibilityStore.deleteItem(itemId)
    }
  }, [needsDeclarativeFilter, meta.visibilityStore, itemId])

  if (!isVisible) {
    return null
  }

  const shouldCloseOnSelect = closeOnSelect ?? meta.isDialog

  return (
    <Autocomplete.Item
      data-slot="command-panel-item"
      data-surface={meta.surface}
      value={resolvedValue}
      index={index}
      disabled={disabled}
      onMouseMove={(event) => {
        onMouseMove?.(event)
        if (
          !internal.shouldHighlightItemOnHover() &&
          !internal.isProgrammaticHighlightSync()
        ) {
          event.preventBaseUIHandler()
        }
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event)
        if (!internal.shouldHighlightItemOnHover()) {
          event.preventBaseUIHandler()
        }
      }}
      onClick={(event) => {
        onClick?.(event)
        if (disabled || event.defaultPrevented) {
          return
        }
        onSelect?.(resolvedValue)
        if (shouldCloseOnSelect) {
          actions.closeDialog?.()
        }
      }}
      className={cn(
        "group/command-item relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground any-pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=sheet]:min-h-11 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        !filter.virtualized &&
          "[content-visibility:auto] [contain-intrinsic-size:auto_44px]",
        className,
      )}
      {...props}
    >
      {children}
    </Autocomplete.Item>
  )
}

export const CommandPanelItem = memo(
  CommandPanelItemInner,
) as typeof CommandPanelItemInner

export interface CommandPanelSeparatorProps extends Omit<
  ComponentProps<typeof Autocomplete.Separator>,
  "className"
> {
  readonly alwaysRender?: boolean | undefined
  readonly className?: string | undefined
}

/**
 * Presentational separator composing unmodified stock `<Separator role="presentation" aria-hidden="true" />`
 * through `Autocomplete.Separator` so it stays safe inside `role="listbox"`
 * with zero `axe` violations.
 */
export function CommandPanelSeparator({
  alwaysRender = false,
  className,
  render,
  ...props
}: CommandPanelSeparatorProps) {
  const meta = useCommandMeta()
  const groupId = use(CommandPanelGroupContext)
  const isListEmpty = useCommandIsListEmpty(meta)

  const isGroupEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    () =>
      !meta.hasItemsProp &&
      groupId !== null &&
      meta.visibilityStore.getIsGroupEmpty(groupId),
    getFalseServerSnapshot,
  )

  const isHidden = !alwaysRender && (isListEmpty || isGroupEmpty)

  return (
    <Autocomplete.Separator
      data-slot="command-panel-separator"
      hidden={isHidden}
      render={render ?? COMMAND_SEPARATOR_ELEMENT}
      className={cn(
        groupId !== null && "-mx-1 data-horizontal:w-auto",
        className,
      )}
      {...props}
    />
  )
}

export type CommandPanelShortcutProps = ComponentProps<typeof Kbd>

export function CommandPanelShortcut({
  dir = "ltr",
  className,
  ...props
}: CommandPanelShortcutProps) {
  const meta = useCommandMeta()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <Kbd
      data-slot="command-panel-shortcut"
      dir={dir}
      className={cn(
        "ms-auto bg-transparent tracking-widest text-muted-foreground [unicode-bidi:isolate] group-data-highlighted/command-item:text-accent-foreground [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}

export type CommandPanelFooterProps = ComponentProps<"div">

export function CommandPanelFooter({
  className,
  ...props
}: CommandPanelFooterProps) {
  const meta = useCommandMeta()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <div
      data-slot="command-panel-footer"
      data-surface={meta.surface}
      data-picker-zone="footer"
      className={cn(
        "flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}
