"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import {
  Autocomplete,
  type AutocompleteRootChangeEventDetails,
  type AutocompleteRootProps,
} from "@base-ui/react/autocomplete"
import { cn } from "cn"
import { SearchIcon } from "lucide-react"

import { InputGroup, InputGroupAddon } from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import { useInputCapability } from "@/hooks/use-input-capability"

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

const EMPTY_PAGES: readonly string[] = Object.freeze([])

const PUNCTUATION_RE = /[\p{P}\p{S}]+/gu

function getFalseServerSnapshot(): boolean {
  return false
}

function noop(): void {}

function extractTextContent(node: ReactNode): string {
  if (typeof node === "string") {
    return node
  }
  if (typeof node === "number") {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(extractTextContent).join(" ").trim()
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    return extractTextContent(node.props.children)
  }
  return ""
}

function mergeRefCallbacks<T>(
  internalRef: RefObject<T | null>,
  externalRef: Ref<T> | undefined,
): (node: T | null) => () => void {
  return (node) => {
    internalRef.current = node
    let externalCleanup: (() => void) | void
    if (typeof externalRef === "function") {
      externalCleanup = externalRef(node)
    } else if (externalRef !== undefined && externalRef !== null) {
      externalRef.current = node
    }
    return () => {
      internalRef.current = null
      if (typeof externalCleanup === "function") {
        externalCleanup()
      } else if (typeof externalRef === "function") {
        externalRef(null)
      } else if (externalRef !== undefined && externalRef !== null) {
        externalRef.current = null
      }
    }
  }
}

export type ResponsiveCommandSurface =
  "embedded" | "dialog" | "drawer" | "sheet"

export type ResponsiveCommandFilter = (
  value: string,
  search: string,
  keywords?: readonly string[],
) => boolean | number

interface VisibilityItemRecord {
  readonly groupId: string | null
  readonly visible: boolean
}

export interface CommandVisibilityStore {
  subscribe(listener: () => void): () => void
  markCommitted(): void
  setItem(itemId: string, groupId: string | null, visible: boolean): void
  deleteItem(itemId: string): void
  registerLoading(): () => void
  getIsListEmpty(): boolean
  getIsGroupEmpty(groupId: string): boolean
  getIsLoading(): boolean
}

/**
 * Commit-phase item/group/loading visibility registry backing declarative JSX
 * `ResponsiveCommand` children via `useSyncExternalStore` (zero DOM mutation,
 * zero render-phase mutation, zero `useEffect` syncing).
 */
export function createCommandVisibilityStore(): CommandVisibilityStore {
  const listeners = new Set<() => void>()
  const items = new Map<string, VisibilityItemRecord>()
  const groupVisibleCounts = new Map<string, number>()

  let hasCommitted = false
  let visibleItemCount = 0
  let loadingCount = 0

  function emit(): void {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  function adjustGroupCount(groupId: string | null, delta: number): void {
    if (groupId === null || delta === 0) {
      return
    }
    const next = (groupVisibleCounts.get(groupId) ?? 0) + delta
    if (next <= 0) {
      groupVisibleCounts.delete(groupId)
    } else {
      groupVisibleCounts.set(groupId, next)
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    markCommitted() {
      if (hasCommitted) {
        return
      }
      hasCommitted = true
      emit()
    },

    setItem(itemId, groupId, visible) {
      const prev = items.get(itemId)
      if (
        prev !== undefined &&
        prev.groupId === groupId &&
        prev.visible === visible
      ) {
        return
      }

      if (prev !== undefined && prev.visible) {
        visibleItemCount -= 1
        adjustGroupCount(prev.groupId, -1)
      }

      items.set(itemId, { groupId, visible })

      if (visible) {
        visibleItemCount += 1
        adjustGroupCount(groupId, 1)
      }

      emit()
    },

    deleteItem(itemId) {
      const prev = items.get(itemId)
      if (prev === undefined) {
        return
      }
      items.delete(itemId)
      if (prev.visible) {
        visibleItemCount -= 1
        adjustGroupCount(prev.groupId, -1)
      }
      emit()
    },

    registerLoading() {
      loadingCount += 1
      emit()
      let released = false
      return () => {
        if (released) {
          return
        }
        released = true
        loadingCount = Math.max(0, loadingCount - 1)
        emit()
      }
    },

    getIsListEmpty() {
      return hasCommitted && visibleItemCount === 0
    },

    getIsGroupEmpty(groupId) {
      return hasCommitted && (groupVisibleCounts.get(groupId) ?? 0) === 0
    },

    getIsLoading() {
      return loadingCount > 0
    },
  }
}

export interface ResponsiveCommandHostBridge {
  readonly surface: Exclude<ResponsiveCommandSurface, "embedded">
  readonly closeDialog: () => void
  readonly inputRef?: RefObject<HTMLInputElement | null> | undefined
  readonly pages?: readonly string[] | undefined
  readonly onPushPage?: ((page: string) => void) | undefined
  readonly onPopPage?: (() => void) | undefined
  readonly onResetPages?: (() => void) | undefined
}

/**
 * Optional host bridge provided by overlay wrappers (such as
 * `ResponsiveCommandDialog`) so `ResponsiveCommand` core integrates cleanly
 * with 3-way Surfaces and nested sub-pages without rewriting filtering or
 * visibility logic.
 */
export const ResponsiveCommandHostContext =
  createContext<ResponsiveCommandHostBridge | null>(null)

export interface ResponsiveCommandState {
  readonly search: string
  readonly shouldFilter: boolean
  readonly virtualized: boolean
  readonly isCoarse: boolean
  readonly pages: readonly string[]
  readonly activePage: string | undefined
}

export interface ResponsiveCommandActions {
  readonly setSearch: (next: string) => void
  readonly matchesItem: (value: string, keywords?: readonly string[]) => boolean
  readonly pushPage: (page: string) => void
  readonly popPage: () => void
  readonly resetPages: () => void
  readonly resetScroll: () => void
  readonly closeDialog: (() => void) | undefined
}

export interface ResponsiveCommandMeta {
  readonly surface: ResponsiveCommandSurface
  readonly isDialog: boolean
  readonly visibilityStore: CommandVisibilityStore
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly listRef: RefObject<HTMLDivElement | null>
}

export interface ResponsiveCommandContextValue {
  readonly state: ResponsiveCommandState
  readonly actions: ResponsiveCommandActions
  readonly meta: ResponsiveCommandMeta
}

export const ResponsiveCommandContext =
  createContext<ResponsiveCommandContextValue | null>(null)

const ResponsiveCommandGroupContext = createContext<string | null>(null)

export function useResponsiveCommand(): ResponsiveCommandContextValue {
  const ctx = use(ResponsiveCommandContext)
  if (ctx === null) {
    throw new Error(
      "ResponsiveCommand sub-components must be rendered inside <ResponsiveCommand>.",
    )
  }
  return ctx
}

export interface ResponsiveCommandProps extends Omit<
  ComponentProps<"div">,
  "defaultValue" | "onChange"
> {
  /** Controlled search query value. */
  readonly value?: string | undefined
  /** Uncontrolled initial search query value. */
  readonly defaultValue?: string | undefined
  /** Called whenever the user edits the search query (ignores `item-press`). */
  readonly onValueChange?:
    | ((
        value: string,
        eventDetails: AutocompleteRootChangeEventDetails,
      ) => void)
    | undefined
  /**
   * Custom filter predicate overriding default accent- and
   * punctuation-insensitive `Intl.Collator` matching. Return `true` or `> 0`
   * to keep an item visible.
   */
  readonly filter?: ResponsiveCommandFilter | undefined
  /**
   * Whether `ResponsiveCommand` filters declarative items client-side.
   * Set to `false` for async/server-filtered or externally filtered lists.
   * @default true
   */
  readonly shouldFilter?: boolean | undefined
  /**
   * Enables Base UI virtualization mode and disables `[content-visibility:auto]`
   * on `ResponsiveCommandItem` so external virtualizers (e.g.
   * `@tanstack/react-virtual`) own row positioning cleanly.
   * @default false
   */
  readonly virtualized?: boolean | undefined
  /**
   * Controls whether the first matching item is highlighted automatically.
   * @default true
   */
  readonly autoHighlight?: boolean | "always" | undefined
  /**
   * Controls whether moving the pointer highlights items.
   * Defaults to `!isCoarse` via Tier 1 `useInputCapability`.
   */
  readonly highlightItemOnHover?: boolean | undefined
  /**
   * Whether keyboard navigation loops from the last item back to the first.
   * @default true
   */
  readonly loopFocus?: boolean | undefined
  /** Locale forwarded to `Autocomplete.useFilter`. */
  readonly locale?: Intl.LocalesArgument | undefined
  /** Disables interaction across the command palette. */
  readonly disabled?: boolean | undefined
  /** Forwarded to `@base-ui/react/autocomplete` `Autocomplete.Root`. */
  readonly onItemHighlighted?:
    AutocompleteRootProps<string>["onItemHighlighted"] | undefined
}

/**
 * Embedded `ResponsiveCommand` core built directly on
 * `@base-ui/react/autocomplete` (`<Autocomplete.Root inline open autoHighlight>`)
 * per ADR-0007 — zero `cmdk`, zero `@radix-ui/*`, fixed `"immediate"`
 * Selection Commit (zero `selection-commit` dependency).
 */
export function ResponsiveCommand({
  value: valueProp,
  defaultValue = "",
  onValueChange,
  filter: customFilter,
  shouldFilter = true,
  virtualized = false,
  autoHighlight = true,
  highlightItemOnHover: highlightItemOnHoverProp,
  loopFocus = true,
  locale,
  disabled = false,
  onItemHighlighted,
  className,
  children,
  ...divProps
}: ResponsiveCommandProps) {
  const hostBridge = use(ResponsiveCommandHostContext)
  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"

  const isControlled = valueProp !== undefined
  const [internalSearch, setInternalSearch] = useState(defaultValue)
  const search = isControlled ? valueProp : internalSearch

  const [visibilityStore] = useState(createCommandVisibilityStore)
  const fallbackInputRef = useRef<HTMLInputElement | null>(null)
  const inputRef = hostBridge?.inputRef ?? fallbackInputRef
  const listRef = useRef<HTMLDivElement | null>(null)

  const collatorFilter = Autocomplete.useFilter({
    locale,
    sensitivity: "base",
    ignorePunctuation: true,
  })

  useIsomorphicLayoutEffect(() => {
    visibilityStore.markCommitted()
  }, [visibilityStore])

  const setSearch = useCallback(
    (next: string) => {
      if (!isControlled) {
        setInternalSearch(next)
      }
    },
    [isControlled],
  )

  const handleAutocompleteValueChange = useCallback(
    (nextValue: string, eventDetails: AutocompleteRootChangeEventDetails) => {
      // Prevent item activation (`item-press`) from overwriting the search query.
      if (eventDetails.reason === "item-press") {
        eventDetails.cancel()
        return
      }
      if (!isControlled) {
        setInternalSearch(nextValue)
      }
      onValueChange?.(nextValue, eventDetails)
    },
    [isControlled, onValueChange],
  )

  const matchesItem = useCallback(
    (itemValue: string, keywords?: readonly string[]): boolean => {
      if (!shouldFilter) {
        return true
      }
      const trimmed = search.trim()
      if (trimmed.length === 0) {
        return true
      }
      if (customFilter !== undefined) {
        const result = customFilter(itemValue, trimmed, keywords)
        return typeof result === "number" ? result > 0 : Boolean(result)
      }

      const strippedQuery = trimmed.replace(PUNCTUATION_RE, "")

      const matchesCandidate = (candidate: string): boolean => {
        if (candidate.length === 0) {
          return false
        }
        if (collatorFilter.contains(candidate, trimmed)) {
          return true
        }
        if (strippedQuery.length > 0) {
          const strippedCandidate = candidate.replace(PUNCTUATION_RE, "")
          if (
            strippedCandidate.length > 0 &&
            collatorFilter.contains(strippedCandidate, strippedQuery)
          ) {
            return true
          }
        }
        return false
      }

      if (matchesCandidate(itemValue)) {
        return true
      }
      if (keywords !== undefined) {
        for (const keyword of keywords) {
          if (matchesCandidate(keyword)) {
            return true
          }
        }
      }
      return false
    },
    [collatorFilter, customFilter, search, shouldFilter],
  )

  const resetScroll = useCallback(() => {
    if (listRef.current !== null) {
      listRef.current.scrollTop = 0
    }
  }, [])

  const surface: ResponsiveCommandSurface = hostBridge?.surface ?? "embedded"
  const pages = hostBridge?.pages ?? EMPTY_PAGES
  const activePage = pages.length > 0 ? pages[pages.length - 1] : undefined
  const pushPage = hostBridge?.onPushPage ?? noop
  const popPage = hostBridge?.onPopPage ?? noop
  const resetPages = hostBridge?.onResetPages ?? noop
  const closeDialog = hostBridge?.closeDialog

  const contextValue = useMemo<ResponsiveCommandContextValue>(
    () => ({
      state: {
        search,
        shouldFilter,
        virtualized,
        isCoarse,
        pages,
        activePage,
      },
      actions: {
        setSearch,
        matchesItem,
        pushPage,
        popPage,
        resetPages,
        resetScroll,
        closeDialog,
      },
      meta: {
        surface,
        isDialog: surface !== "embedded",
        visibilityStore,
        inputRef,
        listRef,
      },
    }),
    [
      activePage,
      closeDialog,
      inputRef,
      isCoarse,
      matchesItem,
      pages,
      popPage,
      pushPage,
      resetPages,
      resetScroll,
      search,
      setSearch,
      shouldFilter,
      surface,
      virtualized,
      visibilityStore,
    ],
  )

  const resolvedHighlightItemOnHover = highlightItemOnHoverProp ?? !isCoarse

  return (
    <ResponsiveCommandContext value={contextValue}>
      <Autocomplete.Root
        inline
        open
        autoHighlight={autoHighlight}
        highlightItemOnHover={resolvedHighlightItemOnHover}
        loopFocus={loopFocus}
        virtualized={virtualized}
        disabled={disabled}
        value={search}
        onValueChange={handleAutocompleteValueChange}
        onItemHighlighted={onItemHighlighted}
        filter={null}
      >
        <div
          data-slot="responsive-command"
          data-virtualized={virtualized ? "" : undefined}
          className={cn(
            "flex size-full flex-col overflow-hidden rounded-xl bg-popover p-1 text-popover-foreground",
            className,
          )}
          {...divProps}
        >
          {children}
        </div>
      </Autocomplete.Root>
    </ResponsiveCommandContext>
  )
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
 * `Autocomplete.Input` and host `InputGroup` + `InputGroupAddon`.
 * Marks `data-base-ui-swipe-ignore` and enforces `16px` (`text-base`) on
 * coarse pointers to prevent iOS Safari focus auto-zoom.
 */
export function ResponsiveCommandInput({
  ref,
  className,
  wrapperClassName,
  placeholder,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: ResponsiveCommandInputProps) {
  const { meta } = useResponsiveCommand()

  const isEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsListEmpty,
    getFalseServerSnapshot,
  )

  const mergedRef = useMemo(
    () => mergeRefCallbacks(meta.inputRef, ref),
    [meta.inputRef, ref],
  )

  return (
    <div
      data-slot="responsive-command-input-wrapper"
      className={cn("shrink-0 p-1 pb-0", wrapperClassName)}
    >
      <InputGroup>
        <InputGroupAddon align="inline-start">
          <SearchIcon className="shrink-0 opacity-50" />
        </InputGroupAddon>
        <Autocomplete.Input
          ref={mergedRef}
          data-slot="input-group-control"
          data-base-ui-swipe-ignore=""
          placeholder={placeholder}
          aria-label={
            ariaLabel ??
            (ariaLabelledBy ? undefined : (placeholder ?? "Search commands"))
          }
          aria-labelledby={ariaLabelledBy}
          className={cn(
            "flex h-full w-full min-w-0 flex-1 bg-transparent py-1.5 pr-2.5 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 any-pointer-coarse:text-base",
            className,
          )}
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
  const { meta } = useResponsiveCommand()

  const isEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsListEmpty,
    getFalseServerSnapshot,
  )

  const mergedRef = useMemo(
    () => mergeRefCallbacks(meta.listRef, ref),
    [meta.listRef, ref],
  )

  return (
    <Autocomplete.List
      ref={mergedRef}
      data-slot="responsive-command-list"
      data-empty={isEmpty ? "" : undefined}
      aria-label={ariaLabel ?? (ariaLabelledBy ? undefined : "Commands")}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        "max-h-72 min-h-0 flex-1 touch-auto scroll-py-1 overflow-x-hidden overflow-y-auto overscroll-contain outline-none data-empty:hidden",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveCommandEmptyProps = ComponentProps<"div">

/**
 * Empty state rendered outside `ResponsiveCommandList` (`role="listbox"`) so
 * screen readers receive polite announcements without triggering `axe`
 * `aria-required-children` violations.
 */
export function ResponsiveCommandEmpty({
  className,
  children,
  ...props
}: ResponsiveCommandEmptyProps) {
  const { meta } = useResponsiveCommand()

  const shouldShow = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    () =>
      meta.visibilityStore.getIsListEmpty() &&
      !meta.visibilityStore.getIsLoading(),
    getFalseServerSnapshot,
  )

  return (
    <div
      data-slot="responsive-command-empty"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={cn(
        "py-6 text-center text-sm text-muted-foreground empty:hidden",
        className,
      )}
      {...props}
    >
      {shouldShow ? children : null}
    </div>
  )
}

export interface ResponsiveCommandLoadingProps extends ComponentProps<"div"> {
  /** Optional determinate progress value (0-100). */
  readonly progress?: number | undefined
  /** Accessible label used when `progress` renders a `progressbar` role. */
  readonly label?: string | undefined
}

/**
 * Loading state rendered outside `ResponsiveCommandList` (`role="listbox"`).
 * Automatically suppresses `ResponsiveCommandEmpty` while mounted.
 */
export function ResponsiveCommandLoading({
  progress,
  label,
  className,
  children,
  ...props
}: ResponsiveCommandLoadingProps) {
  const { meta } = useResponsiveCommand()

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
        {...props}
      >
        {children}
      </div>
    )
  }

  return (
    <div
      data-slot="responsive-command-loading"
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "py-6 text-center text-sm text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export interface ResponsiveCommandGroupProps extends Omit<
  ComponentProps<typeof Autocomplete.Group>,
  "className"
> {
  /** Optional group heading rendered via `Autocomplete.GroupLabel`. */
  readonly heading?: ReactNode | undefined
  /** Keeps the group visible even when zero child items match the query. */
  readonly forceMount?: boolean | undefined
  readonly className?: string | undefined
}

/**
 * Declarative command group backed by the commit-phase visibility store.
 * Automatically hides via the `hidden` attribute when zero child items match.
 */
export function ResponsiveCommandGroup({
  heading,
  forceMount = false,
  className,
  children,
  ...props
}: ResponsiveCommandGroupProps) {
  const { meta } = useResponsiveCommand()
  const groupId = useId()

  const isGroupEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    () => !forceMount && meta.visibilityStore.getIsGroupEmpty(groupId),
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

export interface ResponsiveCommandItemProps extends Omit<
  ComponentProps<typeof Autocomplete.Item>,
  "className" | "value" | "onSelect"
> {
  /** Searchable item value (falls back to extracted text from `children`). */
  readonly value?: string | undefined
  /** Additional search keywords matched alongside `value`. */
  readonly keywords?: readonly string[] | undefined
  /** Invoked on pointer click or `Enter` activation when not disabled. */
  readonly onSelect?: ((value: string) => void) | undefined
  /**
   * Whether activating this item closes an enclosing `ResponsiveCommandDialog`.
   * Defaults to `true` when rendered inside a dialog overlay.
   */
  readonly closeOnSelect?: boolean | undefined
  /** Keeps this item visible regardless of the current search query. */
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
export function ResponsiveCommandItem({
  value: valueProp,
  keywords,
  onSelect,
  closeOnSelect,
  disabled = false,
  forceMount = false,
  onClick,
  className,
  children,
  ...props
}: ResponsiveCommandItemProps) {
  const { state, actions, meta } = useResponsiveCommand()
  const groupId = use(ResponsiveCommandGroupContext)
  const itemId = useId()

  const resolvedValue = useMemo(
    () => valueProp ?? extractTextContent(children),
    [children, valueProp],
  )

  const isVisible =
    forceMount ||
    !state.shouldFilter ||
    actions.matchesItem(resolvedValue, keywords)

  useIsomorphicLayoutEffect(() => {
    meta.visibilityStore.setItem(itemId, groupId, isVisible)
  }, [meta.visibilityStore, itemId, groupId, isVisible])

  useIsomorphicLayoutEffect(() => {
    return () => {
      meta.visibilityStore.deleteItem(itemId)
    }
  }, [meta.visibilityStore, itemId])

  if (!isVisible) {
    return null
  }

  const shouldCloseOnSelect = closeOnSelect ?? meta.isDialog

  return (
    <Autocomplete.Item
      data-slot="responsive-command-item"
      value={resolvedValue}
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
        !state.virtualized &&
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
  /** Keeps the separator visible even while the list is empty. */
  readonly alwaysRender?: boolean | undefined
  readonly className?: string | undefined
}

/**
 * Presentational separator (`role="presentation"` via `Autocomplete.Separator`)
 * safe inside `role="listbox"` with zero `axe` violations.
 */
export function ResponsiveCommandSeparator({
  alwaysRender = false,
  className,
  ...props
}: ResponsiveCommandSeparatorProps) {
  const { meta } = useResponsiveCommand()
  const groupId = use(ResponsiveCommandGroupContext)

  const isHidden = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    () => {
      if (alwaysRender) {
        return false
      }
      if (meta.visibilityStore.getIsListEmpty()) {
        return true
      }
      return groupId !== null && meta.visibilityStore.getIsGroupEmpty(groupId)
    },
    getFalseServerSnapshot,
  )

  return (
    <Autocomplete.Separator
      data-slot="responsive-command-separator"
      hidden={isHidden}
      className={cn("-mx-1 h-px bg-border", className)}
      {...props}
    />
  )
}

export type ResponsiveCommandShortcutProps = ComponentProps<typeof Kbd>

/**
 * Keyboard shortcut hint inside `ResponsiveCommandItem` wrapping host `Kbd`.
 * Hidden via CSS `[@media(any-hover:none)]:hidden` on embedded/dialog/sheet
 * Surfaces and omitted (`null`) on Drawer Surfaces.
 */
export function ResponsiveCommandShortcut({
  className,
  ...props
}: ResponsiveCommandShortcutProps) {
  const { meta } = useResponsiveCommand()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <Kbd
      data-slot="responsive-command-shortcut"
      className={cn(
        "ml-auto bg-transparent tracking-widest text-muted-foreground group-data-highlighted/command-item:text-accent-foreground [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveCommandFooterProps = ComponentProps<"div">

/**
 * Optional keyboard hint footer bar for `ResponsiveCommand`.
 * Hidden via CSS `[@media(any-hover:none)]:hidden` on embedded/dialog/sheet
 * Surfaces and omitted (`null`) on Drawer Surfaces.
 */
export function ResponsiveCommandFooter({
  className,
  ...props
}: ResponsiveCommandFooterProps) {
  const { meta } = useResponsiveCommand()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <div
      data-slot="responsive-command-footer"
      className={cn(
        "flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}
