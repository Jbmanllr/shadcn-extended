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
  SysthemeCommand,
  SysthemeCommandBody,
  extractCommandItemKeywords,
  stringifyCommandItem,
  useCommandActions,
  useCommandFilter,
  useCommandInternal,
  useCommandItemsEmptyState,
  useCommandMeta,
  useCommandSearch,
  useOptionalCommandInternal,
  useSysthemeCommand,
  type CommandSearchSlice,
  type SysthemeCommandActions,
  type SysthemeCommandBodyProps,
  type SysthemeCommandContextValue,
  type SysthemeCommandFilter,
  type SysthemeCommandItemGroup,
  type SysthemeCommandItems,
  type SysthemeCommandMeta,
  type SysthemeCommandProps,
  type SysthemeCommandStableActions,
  type SysthemeCommandState,
  type SysthemeCommandSurface,
  type UseCommandSearchOptions,
} from "@/components/ui/systheme-command-core"
import { Separator } from "@/components/ui/separator"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { subscribeNoop } from "@/lib/runtime-primitives"

const COMMAND_INPUT_ELEMENT = <InputGroupInput />
const COMMAND_SEPARATOR_ELEMENT = (
  <Separator role="presentation" aria-hidden="true" />
)
const SEARCH_ICON = (
  <SearchIcon aria-hidden="true" className="shrink-0 opacity-50" />
)

// overflow-y-auto: scrollable command listbox; SysthemeCommandGroup and SysthemeCommandItem supply horizontal padding
const COMMAND_SCROLL_BODY_CLASS =
  "min-h-0 flex-1 touch-auto overflow-y-auto overscroll-contain"

function getFalseServerSnapshot(): boolean {
  return false
}

const EMPTY_COMMAND_LOADING_STATE = Object.freeze({})

const EDITABLE_ARIA_ROLES: ReadonlySet<string> = new Set([
  "textbox",
  "combobox",
  "searchbox",
  "spinbutton",
])

interface CommandEventElementLike {
  readonly tagName?: unknown
  readonly isContentEditable?: unknown
  readonly parentElement?: unknown
  readonly getAttribute?: unknown
  readonly closest?: unknown
}

function isCommandElementLike(
  value: unknown,
): value is CommandEventElementLike {
  return typeof value === "object" && value !== null
}

function isEditableCommandListTarget(
  target: EventTarget | null | undefined,
): boolean {
  if (!isCommandElementLike(target)) {
    return false
  }
  let current: unknown = target
  let contentEditableBlocked = false
  let walkedParent = false
  while (isCommandElementLike(current)) {
    if (!contentEditableBlocked) {
      if (current.isContentEditable === true) {
        return true
      }
      const ceAttr =
        typeof current.getAttribute === "function"
          ? current.getAttribute("contenteditable")
          : null
      const ceLower = typeof ceAttr === "string" ? ceAttr.toLowerCase() : null
      if (ceLower === "false" || current.isContentEditable === false) {
        contentEditableBlocked = true
      } else if (
        ceLower === "" ||
        ceLower === "true" ||
        ceLower === "plaintext-only"
      ) {
        return true
      }
    }

    const tag =
      typeof current.tagName === "string" ? current.tagName.toUpperCase() : ""
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      return true
    }

    if (typeof current.getAttribute === "function") {
      const rawRole: unknown = current.getAttribute("role")
      if (
        typeof rawRole === "string" &&
        EDITABLE_ARIA_ROLES.has(rawRole.trim().toLowerCase())
      ) {
        return true
      }
    }

    if (current.parentElement !== undefined) {
      walkedParent = true
    }
    current = current.parentElement
  }

  if (
    !walkedParent &&
    !contentEditableBlocked &&
    typeof target.closest === "function"
  ) {
    return (
      target.closest('[contenteditable]:not([contenteditable="false"])') !==
      null
    )
  }

  return false
}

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

const SysthemeCommandGroupContext = createContext<string | null>(null)
const InsideCommandCollectionContext = createContext<boolean>(false)

/** Props for `<SysthemeCommandCollection>`. */
export type SysthemeCommandCollectionProps = ComponentProps<
  typeof Autocomplete.Collection
>

export function SysthemeCommandCollection({
  children,
}: SysthemeCommandCollectionProps) {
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
  SysthemeCommand,
  SysthemeCommandBody,
  useCommandActions,
  useCommandMeta,
  useCommandSearch,
  useSysthemeCommand,
  type CommandSearchSlice,
  type SysthemeCommandActions,
  type SysthemeCommandBodyProps,
  type SysthemeCommandContextValue,
  type SysthemeCommandFilter,
  type SysthemeCommandItemGroup,
  type SysthemeCommandItems,
  type SysthemeCommandMeta,
  type SysthemeCommandProps,
  type SysthemeCommandStableActions,
  type SysthemeCommandState,
  type SysthemeCommandSurface,
  type UseCommandSearchOptions,
}

function useCommandIsListEmpty(meta: SysthemeCommandMeta): boolean {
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

export interface SysthemeCommandInputProps extends Omit<
  ComponentProps<typeof Autocomplete.Input>,
  "className"
> {
  readonly className?: string | undefined
  readonly wrapperClassName?: string | undefined
}

/**
 * Search input inside `SysthemeCommand` backed by `@base-ui/react/autocomplete`
 * `Autocomplete.Input` composed with host `InputGroup` + `InputGroupAddon` +
 * `InputGroupInput`.
 * Marks `data-base-ui-swipe-ignore` and enforces `16px` (`text-base`) on
 * coarse pointers to prevent iOS Safari focus auto-zoom.
 */
export function SysthemeCommandInput({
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
}: SysthemeCommandInputProps) {
  const meta = useCommandMeta()
  const actions = useCommandActions()

  const isEmpty = useCommandIsListEmpty(meta)
  const mergedRef = useMergedRefs(meta.inputRef, ref)

  return (
    <div
      data-slot="systheme-command-input-wrapper"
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

export interface SysthemeCommandListProps extends Omit<
  ComponentProps<typeof Autocomplete.List>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Scrollable `role="listbox"` container for `SysthemeCommandGroup` and
 * `SysthemeCommandItem` nodes. Hides itself via `data-empty:hidden` when zero
 * items match so `SysthemeCommandEmpty` and `SysthemeCommandLoading` render
 * outside `role="listbox"` with zero `axe` `aria-required-children` errors.
 */
export function SysthemeCommandList({
  ref,
  className,
  onKeyDown,
  onPointerMove,
  children,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: SysthemeCommandListProps) {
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
        <SysthemeCommandCollection>{children}</SysthemeCommandCollection>
      ) : (
        children
      ),
    [children],
  )

  return (
    <Autocomplete.List
      ref={mergedRef}
      data-slot="systheme-command-list"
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
          isEditableCommandListTarget(event.target)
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

export interface SysthemeCommandEmptyProps extends Omit<
  ComponentProps<typeof Autocomplete.Status>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Empty state backed by `@base-ui/react/autocomplete` `Autocomplete.Status`
 * rendered outside `SysthemeCommandList` (`role="listbox"`) so screen readers
 * receive polite announcements without triggering `axe` `aria-required-children`
 * violations. Keeps the live region mounted (`empty:h-0 empty:overflow-hidden
 * empty:p-0`) so dynamic empty-state transitions announce reliably.
 */
export function SysthemeCommandEmpty({
  className,
  children,
  ...props
}: SysthemeCommandEmptyProps) {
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
      data-slot="systheme-command-empty"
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

export interface SysthemeCommandLoadingProps extends Omit<
  ComponentProps<typeof Autocomplete.Status>,
  "className"
> {
  readonly progress?: number | undefined
  readonly label?: string | undefined
  readonly className?: string | undefined
}

function SysthemeCommandDeterminateLoading({
  progress,
  label,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: SysthemeCommandLoadingProps & { readonly progress: number }) {
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_COMMAND_LOADING_STATE) : style

  return useRender({
    defaultTagName: "div",
    render,
    ref,
    state: EMPTY_COMMAND_LOADING_STATE,
    props: {
      "data-slot": "systheme-command-loading",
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

export function SysthemeCommandLoading({
  progress,
  label,
  className,
  children,
  ...props
}: SysthemeCommandLoadingProps) {
  const meta = useCommandMeta()

  useIsomorphicLayoutEffect(() => {
    return meta.visibilityStore.registerLoading()
  }, [meta.visibilityStore])

  if (progress !== undefined) {
    return (
      <SysthemeCommandDeterminateLoading
        progress={progress}
        label={label}
        className={className}
        {...props}
      >
        {children}
      </SysthemeCommandDeterminateLoading>
    )
  }

  return (
    <Autocomplete.Status
      data-slot="systheme-command-loading"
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

export interface SysthemeCommandGroupProps extends Omit<
  ComponentProps<typeof Autocomplete.Group>,
  "className"
> {
  readonly heading?: ReactNode | undefined
  readonly forceMount?: boolean | undefined
  readonly className?: string | undefined
}

export function SysthemeCommandGroup({
  heading,
  forceMount = false,
  className,
  children,
  ...props
}: SysthemeCommandGroupProps) {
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
    <SysthemeCommandGroupContext value={groupId}>
      <Autocomplete.Group
        data-slot="systheme-command-group"
        hidden={isGroupEmpty}
        className={cn("overflow-hidden p-1 text-foreground", className)}
        {...props}
      >
        {heading !== undefined ? (
          <Autocomplete.GroupLabel
            data-slot="systheme-command-group-heading"
            className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
          >
            {heading}
          </Autocomplete.GroupLabel>
        ) : null}
        {children}
      </Autocomplete.Group>
    </SysthemeCommandGroupContext>
  )
}

export interface SysthemeCommandItemProps<ItemValue = string> extends Omit<
  ComponentProps<typeof Autocomplete.Item>,
  "className" | "value" | "onSelect" | "index"
> {
  readonly value?: ItemValue | undefined
  readonly index?: number | undefined
  readonly keywords?: readonly string[] | undefined
  readonly onSelect?: ((value: ItemValue) => void) | undefined
  /**
   * Whether activating this item closes an enclosing `SysthemeCommandDialog`.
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
function SysthemeCommandItemInner<ItemValue = string>({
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
}: SysthemeCommandItemProps<ItemValue>) {
  const filter = useCommandFilter()
  const actions = useCommandActions()
  const meta = useCommandMeta()
  const internal = useCommandInternal()
  const groupId = use(SysthemeCommandGroupContext)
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
      data-slot="systheme-command-item"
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

export const SysthemeCommandItem = memo(
  SysthemeCommandItemInner,
) as typeof SysthemeCommandItemInner

export interface SysthemeCommandSeparatorProps extends Omit<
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
export function SysthemeCommandSeparator({
  alwaysRender = false,
  className,
  render,
  ...props
}: SysthemeCommandSeparatorProps) {
  const meta = useCommandMeta()
  const groupId = use(SysthemeCommandGroupContext)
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
      data-slot="systheme-command-separator"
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

export type SysthemeCommandShortcutProps = ComponentProps<typeof Kbd>

export function SysthemeCommandShortcut({
  dir = "ltr",
  className,
  ...props
}: SysthemeCommandShortcutProps) {
  const meta = useCommandMeta()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <Kbd
      data-slot="systheme-command-shortcut"
      dir={dir}
      className={cn(
        "ms-auto bg-transparent tracking-widest text-muted-foreground [unicode-bidi:isolate] group-data-highlighted/command-item:text-accent-foreground [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}

export type SysthemeCommandFooterProps = ComponentProps<"div">

export function SysthemeCommandFooter({
  className,
  ...props
}: SysthemeCommandFooterProps) {
  const meta = useCommandMeta()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <div
      data-slot="systheme-command-footer"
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
