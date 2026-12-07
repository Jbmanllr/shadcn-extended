"use client"

import {
  createContext,
  isValidElement,
  use,
  useId,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react"
import { Autocomplete } from "@base-ui/react/autocomplete"
import { cn } from "cn"
import { SearchIcon } from "lucide-react"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import {
  ResponsiveCommand,
  ResponsiveCommandBody,
  useCommandActions,
  useCommandFilter,
  useCommandMeta,
  useCommandSearch,
  useResponsiveCommand,
  type CommandSearchSlice,
  type ResponsiveCommandActions,
  type ResponsiveCommandBodyProps,
  type ResponsiveCommandContextValue,
  type ResponsiveCommandFilter,
  type ResponsiveCommandItemGroup,
  type ResponsiveCommandItems,
  type ResponsiveCommandMeta,
  type ResponsiveCommandProps,
  type ResponsiveCommandState,
  type ResponsiveCommandSurface,
  type UseCommandSearchOptions,
} from "@/components/ui/responsive-command-core"
import { Separator } from "@/components/ui/separator"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"

const COMMAND_INPUT_ELEMENT = <InputGroupInput />
const COMMAND_SEPARATOR_ELEMENT = (
  <Separator role="presentation" aria-hidden="true" />
)
const SEARCH_ICON = (
  <SearchIcon aria-hidden="true" className="shrink-0 opacity-50" />
)

// overflow-y-auto: scrollable command listbox; ResponsiveCommandGroup and ResponsiveCommandItem supply horizontal padding
const COMMAND_SCROLL_BODY_CLASS =
  "min-h-0 flex-1 touch-auto overflow-y-auto overscroll-contain"

function getFalseServerSnapshot(): boolean {
  return false
}

function extractCommandPlainText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return ""
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(extractCommandPlainText).join(" ").trim()
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    return extractCommandPlainText(node.props.children)
  }
  return ""
}

const ResponsiveCommandGroupContext = createContext<string | null>(null)

export const ResponsiveCommandCollection = Autocomplete.Collection
export const useCommandFilteredItems = Autocomplete.useFilteredItems

export {
  ResponsiveCommand,
  ResponsiveCommandBody,
  useCommandSearch,
  useResponsiveCommand,
  type CommandSearchSlice,
  type ResponsiveCommandActions,
  type ResponsiveCommandBodyProps,
  type ResponsiveCommandContextValue,
  type ResponsiveCommandFilter,
  type ResponsiveCommandItemGroup,
  type ResponsiveCommandItems,
  type ResponsiveCommandMeta,
  type ResponsiveCommandProps,
  type ResponsiveCommandState,
  type ResponsiveCommandSurface,
  type UseCommandSearchOptions,
}

function useCommandIsListEmpty(meta: ResponsiveCommandMeta): boolean {
  const storeIsEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsListEmpty,
    getFalseServerSnapshot,
  )
  return meta.itemsEmptyState !== undefined
    ? meta.itemsEmptyState
    : storeIsEmpty
}

export interface ResponsiveCommandInputProps extends Omit<
  ComponentProps<typeof Autocomplete.Input>,
  "className"
> {
  readonly className?: string | undefined
  readonly wrapperClassName?: string | undefined
}

/**
 * Search input inside `ResponsiveCommand` backed by `@base-ui/react/autocomplete`
 * `Autocomplete.Input` composed with host `InputGroup` + `InputGroupAddon` +
 * `InputGroupInput`.
 * Marks `data-base-ui-swipe-ignore` and enforces `16px` (`text-base`) on
 * coarse pointers to prevent iOS Safari focus auto-zoom.
 */
export function ResponsiveCommandInput({
  ref,
  className,
  wrapperClassName,
  placeholder,
  onKeyDown,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: ResponsiveCommandInputProps) {
  const meta = useCommandMeta()
  const actions = useCommandActions()

  const isEmpty = useCommandIsListEmpty(meta)
  const mergedRef = useMergedRefs(meta.inputRef, ref)

  return (
    <div
      data-slot="responsive-command-input-wrapper"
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
          ref={mergedRef}
          render={COMMAND_INPUT_ELEMENT}
          data-base-ui-swipe-ignore=""
          placeholder={placeholder}
          aria-label={
            ariaLabel ??
            (ariaLabelledBy ? undefined : (placeholder ?? "Search commands"))
          }
          aria-labelledby={ariaLabelledBy}
          onKeyDown={(event) => {
            onKeyDown?.(event)
            if (event.defaultPrevented) {
              return
            }
            if (event.nativeEvent.isComposing || event.keyCode === 229) {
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
          {...props}
          {...(isEmpty ? { "aria-activedescendant": undefined } : {})}
        />
      </InputGroup>
    </div>
  )
}

export interface ResponsiveCommandListProps extends Omit<
  ComponentProps<typeof Autocomplete.List>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Scrollable `role="listbox"` container for `ResponsiveCommandGroup` and
 * `ResponsiveCommandItem` nodes. Hides itself via `data-empty:hidden` when zero
 * items match so `ResponsiveCommandEmpty` and `ResponsiveCommandLoading` render
 * outside `role="listbox"` with zero `axe` `aria-required-children` errors.
 */
export function ResponsiveCommandList({
  ref,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: ResponsiveCommandListProps) {
  const meta = useCommandMeta()
  const isEmpty = useCommandIsListEmpty(meta)

  const isLoading = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsLoading,
    getFalseServerSnapshot,
  )

  const mergedRef = useMergedRefs(meta.listRef, ref)

  return (
    <Autocomplete.List
      ref={mergedRef}
      data-slot="responsive-command-list"
      data-surface={meta.surface}
      data-picker-zone="body"
      data-responsive-overlay-body={meta.isDialog ? "" : undefined}
      data-empty={isEmpty ? "" : undefined}
      aria-busy={isLoading ? true : undefined}
      aria-label={ariaLabel ?? (ariaLabelledBy ? undefined : "Commands")}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        COMMAND_SCROLL_BODY_CLASS,
        "scroll-py-1 overflow-x-hidden outline-none data-empty:hidden",
        (meta.surface === "embedded" || meta.surface === "dialog") &&
          "max-h-72",
        (meta.surface === "drawer" || meta.surface === "sheet") && "p-1 pb-2",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveCommandEmptyProps extends Omit<
  ComponentProps<typeof Autocomplete.Status>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Empty state backed by `@base-ui/react/autocomplete` `Autocomplete.Status`
 * rendered outside `ResponsiveCommandList` (`role="listbox"`) so screen readers
 * receive polite announcements without triggering `axe` `aria-required-children`
 * violations. Keeps the live region mounted (`empty:h-0 empty:overflow-hidden
 * empty:p-0`) so dynamic empty-state transitions announce reliably.
 */
export function ResponsiveCommandEmpty({
  className,
  children,
  ...props
}: ResponsiveCommandEmptyProps) {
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
      data-slot="responsive-command-empty"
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

export interface ResponsiveCommandLoadingProps extends Omit<
  ComponentProps<typeof Autocomplete.Status>,
  "className"
> {
  readonly progress?: number | undefined
  readonly label?: string | undefined
  readonly className?: string | undefined
}

export function ResponsiveCommandLoading({
  progress,
  label,
  className,
  children,
  ...props
}: ResponsiveCommandLoadingProps) {
  const meta = useCommandMeta()

  useIsomorphicLayoutEffect(() => {
    return meta.visibilityStore.registerLoading()
  }, [meta.visibilityStore])

  if (progress !== undefined) {
    return (
      <div
        data-slot="responsive-command-loading"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Loading"}
        className={cn(
          "py-6 text-center text-sm text-muted-foreground",
          className,
        )}
        {...(props as ComponentProps<"div">)}
      >
        {children}
      </div>
    )
  }

  return (
    <Autocomplete.Status
      data-slot="responsive-command-loading"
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

export interface ResponsiveCommandGroupProps extends Omit<
  ComponentProps<typeof Autocomplete.Group>,
  "className"
> {
  readonly heading?: ReactNode | undefined
  readonly forceMount?: boolean | undefined
  readonly className?: string | undefined
}

export function ResponsiveCommandGroup({
  heading,
  forceMount = false,
  className,
  children,
  ...props
}: ResponsiveCommandGroupProps) {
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
    <ResponsiveCommandGroupContext value={groupId}>
      <Autocomplete.Group
        data-slot="responsive-command-group"
        hidden={isGroupEmpty}
        className={cn("overflow-hidden p-1 text-foreground", className)}
        {...props}
      >
        {heading !== undefined ? (
          <Autocomplete.GroupLabel
            data-slot="responsive-command-group-heading"
            className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
          >
            {heading}
          </Autocomplete.GroupLabel>
        ) : null}
        {children}
      </Autocomplete.Group>
    </ResponsiveCommandGroupContext>
  )
}

export interface ResponsiveCommandItemProps<ItemValue = string> extends Omit<
  ComponentProps<typeof Autocomplete.Item>,
  "className" | "value" | "onSelect" | "index"
> {
  readonly value?: ItemValue | undefined
  readonly index?: number | undefined
  readonly keywords?: readonly string[] | undefined
  readonly onSelect?: ((value: ItemValue) => void) | undefined
  /**
   * Whether activating this item closes an enclosing `ResponsiveCommandDialog`.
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
export function ResponsiveCommandItem<ItemValue = string>({
  value: valueProp,
  index,
  keywords,
  onSelect,
  closeOnSelect,
  disabled = false,
  forceMount = false,
  onClick,
  className,
  children,
  ...props
}: ResponsiveCommandItemProps<ItemValue>) {
  const filter = useCommandFilter()
  const actions = useCommandActions()
  const meta = useCommandMeta()
  const groupId = use(ResponsiveCommandGroupContext)
  const itemId = useId()

  const resolvedValue = (
    valueProp !== undefined ? valueProp : extractCommandPlainText(children)
  ) as ItemValue

  const isVisible =
    filter.hasItemsProp ||
    forceMount ||
    !filter.shouldFilter ||
    filter.matchesItem(
      typeof resolvedValue === "string"
        ? resolvedValue
        : String(resolvedValue ?? ""),
      keywords,
    )

  useIsomorphicLayoutEffect(() => {
    if (filter.hasItemsProp) {
      return
    }
    meta.visibilityStore.setItem(itemId, groupId, isVisible)
  }, [filter.hasItemsProp, meta.visibilityStore, itemId, groupId, isVisible])

  useIsomorphicLayoutEffect(() => {
    if (filter.hasItemsProp) {
      return
    }
    return () => {
      meta.visibilityStore.deleteItem(itemId)
    }
  }, [filter.hasItemsProp, meta.visibilityStore, itemId])

  if (!isVisible) {
    return null
  }

  const shouldCloseOnSelect = closeOnSelect ?? meta.isDialog

  return (
    <Autocomplete.Item
      data-slot="responsive-command-item"
      value={resolvedValue}
      index={index}
      disabled={disabled}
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
        "group/command-item relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground any-pointer-coarse:min-h-11 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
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

export interface ResponsiveCommandSeparatorProps extends Omit<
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
export function ResponsiveCommandSeparator({
  alwaysRender = false,
  className,
  render,
  ...props
}: ResponsiveCommandSeparatorProps) {
  const meta = useCommandMeta()
  const groupId = use(ResponsiveCommandGroupContext)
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
      data-slot="responsive-command-separator"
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

export type ResponsiveCommandShortcutProps = ComponentProps<typeof Kbd>

export function ResponsiveCommandShortcut({
  className,
  ...props
}: ResponsiveCommandShortcutProps) {
  const meta = useCommandMeta()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <Kbd
      data-slot="responsive-command-shortcut"
      className={cn(
        "ms-auto bg-transparent tracking-widest text-muted-foreground group-data-highlighted/command-item:text-accent-foreground [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveCommandFooterProps = ComponentProps<"div">

export function ResponsiveCommandFooter({
  className,
  ...props
}: ResponsiveCommandFooterProps) {
  const meta = useCommandMeta()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <div
      data-slot="responsive-command-footer"
      data-picker-zone="footer"
      className={cn(
        "flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}
