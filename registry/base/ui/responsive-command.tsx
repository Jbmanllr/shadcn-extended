"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useId,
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
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from "lucide-react"

import { InputGroup, InputGroupAddon } from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
  type ResponsiveDialogChangeEventDetails,
  type ResponsiveDialogContentProps,
  type ResponsiveDialogProps,
  type ResponsiveDialogSurface,
  type ResponsiveDialogTriggerProps,
} from "@/components/ui/responsive-dialog"
import {
  useIsomorphicLayoutEffect,
  useResponsiveOverlay,
} from "@/components/ui/responsive-overlay"
import {
  ResponsivePickerFrame,
  normalizePickerSurface,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  useCommandShortcut,
  type CommandShortcutOptions,
} from "@/lib/keyboard-shortcut-store"
import type { Breakpoint } from "@/lib/responsive-engine"

const EMPTY_PAGES: readonly string[] = Object.freeze([])
const EMPTY_PAGE_LABELS: Readonly<Record<string, string>> = Object.freeze({})

const DEFAULT_COMMAND_DIALOG_TITLE = "Command Palette"
const DEFAULT_COMMAND_DIALOG_DESCRIPTION = "Search for a command to run..."

function createProgrammaticSearchChangeEventDetails(): AutocompleteRootChangeEventDetails {
  let canceled = false
  let propagationAllowed = false

  return {
    reason: "none",
    event: new Event("command-search-reset"),
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
    trigger: undefined,
  }
}

function createShortcutChangeEventDetails(
  event: KeyboardEvent,
): ResponsiveDialogChangeEventDetails {
  let canceled = false
  let propagationAllowed = false

  return {
    reason: "none",
    event,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose: noop,
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
    trigger: undefined,
  }
}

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
  readonly listRef?: RefObject<HTMLDivElement | null> | undefined
  readonly pages?: readonly string[] | undefined
  readonly pageLabels?: Readonly<Record<string, string>> | undefined
  readonly onSetSearch?: ((next: string) => void) | undefined
  readonly onPushPage?: ((page: string, label?: string) => void) | undefined
  readonly onPopPage?: (() => void) | undefined
  readonly onGoToPage?: ((index: number) => void) | undefined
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
  readonly pageLabels: Readonly<Record<string, string>>
  readonly activePage: string | undefined
}

export interface ResponsiveCommandActions {
  readonly setSearch: (next: string) => void
  readonly matchesItem: (value: string, keywords?: readonly string[]) => boolean
  readonly pushPage: (page: string, label?: string) => void
  readonly popPage: () => void
  readonly goToPage: (index: number) => void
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
  const fallbackListRef = useRef<HTMLDivElement | null>(null)
  const inputRef = hostBridge?.inputRef ?? fallbackInputRef
  const listRef = hostBridge?.listRef ?? fallbackListRef

  const [internalPages, setInternalPages] = useState<readonly string[]>(
    () => EMPTY_PAGES,
  )
  const [internalPageLabels, setInternalPageLabels] = useState<
    Readonly<Record<string, string>>
  >(() => EMPTY_PAGE_LABELS)

  const collatorFilter = Autocomplete.useFilter({
    locale,
    sensitivity: "base",
    ignorePunctuation: true,
  })

  const searchRef = useRef(search)

  useIsomorphicLayoutEffect(() => {
    searchRef.current = search
    visibilityStore.markCommitted()
  }, [search, visibilityStore])

  const hostOnSetSearch = hostBridge?.onSetSearch
  const setSearch = useCallback(
    (next: string) => {
      if (hostOnSetSearch !== undefined) {
        hostOnSetSearch(next)
        return
      }
      if (next === searchRef.current) {
        return
      }
      if (!isControlled) {
        searchRef.current = next
        setInternalSearch(next)
      }
      onValueChange?.(next, createProgrammaticSearchChangeEventDetails())
    },
    [hostOnSetSearch, isControlled, onValueChange],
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
  }, [listRef])

  const localPushPage = useCallback((page: string, label?: string) => {
    setInternalPages((prev) => [...prev, page])
    if (label !== undefined) {
      setInternalPageLabels((prev) =>
        prev[page] === label ? prev : { ...prev, [page]: label },
      )
    }
  }, [])

  const localPopPage = useCallback(() => {
    setInternalPages((prev) =>
      prev.length > 0 ? prev.slice(0, prev.length - 1) : prev,
    )
    setSearch("")
  }, [setSearch])

  const localGoToPage = useCallback(
    (index: number) => {
      if (index < 0) {
        setInternalPages(EMPTY_PAGES)
      } else {
        setInternalPages((prev) => prev.slice(0, index + 1))
      }
      setSearch("")
    },
    [setSearch],
  )

  const localResetPages = useCallback(() => {
    setInternalPages(EMPTY_PAGES)
    setInternalPageLabels(EMPTY_PAGE_LABELS)
  }, [])

  const surface: ResponsiveCommandSurface = hostBridge?.surface ?? "embedded"
  const isDialog = surface !== "embedded"
  const pages = hostBridge?.pages ?? internalPages
  const pageLabels = hostBridge?.pageLabels ?? internalPageLabels
  const activePage = pages.length > 0 ? pages[pages.length - 1] : undefined
  const pushPage =
    hostBridge?.onPushPage ?? (hostBridge !== null ? noop : localPushPage)
  const popPage =
    hostBridge?.onPopPage ?? (hostBridge !== null ? noop : localPopPage)
  const goToPage =
    hostBridge?.onGoToPage ?? (hostBridge !== null ? noop : localGoToPage)
  const resetPages =
    hostBridge?.onResetPages ?? (hostBridge !== null ? noop : localResetPages)
  const closeDialog = hostBridge?.closeDialog

  const contextValue = useMemo<ResponsiveCommandContextValue>(
    () => ({
      state: {
        search,
        shouldFilter,
        virtualized,
        isCoarse,
        pages,
        pageLabels,
        activePage,
      },
      actions: {
        setSearch,
        matchesItem,
        pushPage,
        popPage,
        goToPage,
        resetPages,
        resetScroll,
        closeDialog,
      },
      meta: {
        surface,
        isDialog,
        visibilityStore,
        inputRef,
        listRef,
      },
    }),
    [
      activePage,
      closeDialog,
      goToPage,
      inputRef,
      isCoarse,
      isDialog,
      listRef,
      matchesItem,
      pageLabels,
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
          data-surface={surface}
          data-virtualized={virtualized ? "" : undefined}
          className={cn(
            "flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-popover p-1 text-popover-foreground",
            !isDialog && "rounded-xl",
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
  onKeyDown,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: ResponsiveCommandInputProps) {
  const { state, actions, meta } = useResponsiveCommand()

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
      data-picker-zone="header"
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
          onKeyDown={(event) => {
            onKeyDown?.(event)
            if (event.defaultPrevented) {
              return
            }
            if (
              event.key === "Backspace" &&
              state.search.length === 0 &&
              state.pages.length > 0
            ) {
              event.preventDefault()
              actions.popPage()
              actions.resetScroll()
              return
            }
            // In embedded mode (outside ResponsiveCommandDialog), pop one sub-page on Escape.
            // Inside ResponsiveCommandDialog, Escape propagates to ResponsiveDialog's
            // onOpenChange handler where `details.cancel()` + `popPage()` intercepts it.
            if (
              !meta.isDialog &&
              event.key === "Escape" &&
              state.pages.length > 0
            ) {
              event.preventDefault()
              actions.popPage()
              actions.resetScroll()
            }
          }}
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
      data-surface={meta.surface}
      data-picker-zone="body"
      data-responsive-overlay-body={meta.isDialog ? "" : undefined}
      data-empty={isEmpty ? "" : undefined}
      aria-label={ariaLabel ?? (ariaLabelledBy ? undefined : "Commands")}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        "min-h-0 flex-1 touch-auto scroll-py-1 overflow-x-hidden overflow-y-auto overscroll-contain outline-none data-empty:hidden",
        (meta.surface === "embedded" || meta.surface === "dialog") &&
          "max-h-72",
        "group-[[data-surface=drawer][data-edge=bottom]:not(:has([data-picker-zone=footer]))]/picker-frame:pb-[max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))]",
        "group-[[data-surface=sheet]:not(:has([data-picker-zone=footer]))]/picker-frame:pb-[env(safe-area-inset-bottom,0px)]",
        "[@media(any-hover:none)]:group-[[data-surface=sheet]:has([data-slot=responsive-command-footer])]/picker-frame:pb-[env(safe-area-inset-bottom,0px)]",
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
      data-picker-zone="footer"
      className={cn(
        "flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground [@media(any-hover:none)]:hidden",
        "group-data-[surface=sheet]/picker-frame:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveCommandPageProps {
  /**
   * Sub-page identifier. Omit (or pass `undefined`) for the root page rendered
   * when `pages.length === 0`.
   */
  readonly page?: string | undefined
  readonly children?: ReactNode | undefined
}

/**
 * In-place command sub-page container rendered under the pinned search input.
 * Mounts its children only when `page` matches `state.activePage` (or at root
 * when `page === undefined` and `state.pages.length === 0`).
 */
export function ResponsiveCommandPage({
  page,
  children,
}: ResponsiveCommandPageProps) {
  const { state } = useResponsiveCommand()

  if (page === undefined) {
    return state.activePage === undefined ? <>{children}</> : null
  }

  return state.activePage === page ? <>{children}</> : null
}

export interface ResponsiveCommandPageTriggerProps extends Omit<
  ResponsiveCommandItemProps,
  "closeOnSelect"
> {
  /** Target sub-page identifier pushed onto the page stack on activation. */
  readonly page: string
  /** Optional display label shown in `ResponsiveCommandBreadcrumb`. */
  readonly pageLabel?: string | undefined
}

/**
 * Explicit command item variant that pushes a nested `ResponsiveCommandPage`
 * in place without closing the overlay, clearing search, resetting list scroll,
 * and retaining focus on `ResponsiveCommandInput` inside the event handler.
 */
export function ResponsiveCommandPageTrigger({
  page,
  pageLabel,
  onSelect,
  children,
  ...props
}: ResponsiveCommandPageTriggerProps) {
  const { actions, meta } = useResponsiveCommand()

  return (
    <ResponsiveCommandItem
      data-slot="responsive-command-page-trigger"
      closeOnSelect={false}
      onSelect={(selectedValue) => {
        onSelect?.(selectedValue)
        actions.pushPage(page, pageLabel)
        actions.setSearch("")
        actions.resetScroll()
        meta.inputRef.current?.focus({ preventScroll: true })
      }}
      {...props}
    >
      {children}
      <ChevronRightIcon
        aria-hidden="true"
        className="ml-auto size-4 shrink-0 text-muted-foreground"
      />
    </ResponsiveCommandItem>
  )
}

export interface ResponsiveCommandBreadcrumbProps extends ComponentProps<"nav"> {
  /** Accessible label for the Back button. Defaults to `"Back"`. */
  readonly backLabel?: string | undefined
  /** Optional formatter resolving display labels for page identifiers. */
  readonly getPageLabel?: ((page: string) => ReactNode) | undefined
}

/**
 * Zone 1 breadcrumb bar rendered whenever `state.pages.length > 0`.
 * Provides a `>= 44px` (`min-h-11`) touch-safe Back button and clickable parent
 * segments for navigating nested sub-pages without closing the overlay.
 */
export function ResponsiveCommandBreadcrumb({
  backLabel = "Back",
  getPageLabel,
  "aria-label": ariaLabel,
  className,
  ...props
}: ResponsiveCommandBreadcrumbProps) {
  const { state, actions, meta } = useResponsiveCommand()

  if (state.pages.length === 0) {
    return null
  }

  return (
    <nav
      data-slot="responsive-command-breadcrumb"
      data-picker-zone="header"
      data-base-ui-swipe-ignore="x"
      aria-label={ariaLabel ?? "Command breadcrumb"}
      className={cn(
        "flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-2 py-1 text-xs text-muted-foreground",
        className,
      )}
      {...props}
    >
      <button
        type="button"
        data-slot="responsive-command-breadcrumb-back"
        onClick={() => {
          actions.popPage()
          actions.resetScroll()
          meta.inputRef.current?.focus({ preventScroll: true })
        }}
        className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-foreground transition hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <ChevronLeftIcon aria-hidden="true" className="size-4 shrink-0" />
        <span>{backLabel}</span>
      </button>
      <ol className="flex min-w-0 items-center gap-1">
        {state.pages.map((pageId, index) => {
          const isCurrent = index === state.pages.length - 1
          const label =
            getPageLabel?.(pageId) ?? state.pageLabels[pageId] ?? pageId

          return (
            <li
              key={`${pageId}-${index}`}
              className="flex shrink-0 items-center gap-1"
            >
              <ChevronRightIcon
                aria-hidden="true"
                className="size-3.5 shrink-0 opacity-50"
              />
              {isCurrent ? (
                <span
                  aria-current="page"
                  data-slot="responsive-command-breadcrumb-current"
                  className="px-1 font-medium text-foreground"
                >
                  {label}
                </span>
              ) : (
                <button
                  type="button"
                  data-slot="responsive-command-breadcrumb-segment"
                  onClick={() => {
                    actions.goToPage(index)
                    actions.resetScroll()
                    meta.inputRef.current?.focus({ preventScroll: true })
                  }}
                  className="inline-flex min-h-11 items-center rounded-md px-1.5 text-muted-foreground transition hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {label}
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

type ForwardedCommandProps = Pick<
  ResponsiveCommandProps,
  | "value"
  | "defaultValue"
  | "onValueChange"
  | "filter"
  | "shouldFilter"
  | "virtualized"
  | "autoHighlight"
  | "highlightItemOnHover"
  | "loopFocus"
  | "locale"
  | "disabled"
  | "onItemHighlighted"
>

interface ResponsiveCommandDialogContextValue extends Omit<
  ForwardedCommandProps,
  "value" | "defaultValue" | "onValueChange"
> {
  readonly title: ReactNode
  readonly description: ReactNode
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly listRef: RefObject<HTMLDivElement | null>
  readonly pages: readonly string[]
  readonly pageLabels: Readonly<Record<string, string>>
  readonly search: string
  readonly setSearch: (next: string) => void
  readonly handleSearchChange: (
    nextValue: string,
    eventDetails: AutocompleteRootChangeEventDetails,
  ) => void
  readonly pushPage: (page: string, label?: string) => void
  readonly popPage: () => void
  readonly goToPage: (index: number) => void
  readonly resetPages: () => void
}

const ResponsiveCommandDialogContext =
  createContext<ResponsiveCommandDialogContextValue | null>(null)

export interface ResponsiveCommandDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>
  extends ResponsiveDialogProps<Payload, TBreakpoint>, ForwardedCommandProps {
  /**
   * Opt-in global keyboard shortcut (e.g. `"mod+k"` or `{ key: "mod+k", ignoreEditable: "contenteditable" }`).
   * Defaults to `undefined` (no global listener attached unless opted in).
   */
  readonly shortcut?: string | CommandShortcutOptions | false | undefined
  /** Accessible dialog title rendered inside an `sr-only` header. Defaults to `"Command Palette"`. */
  readonly title?: ReactNode | undefined
  /** Accessible dialog description rendered inside an `sr-only` header. Defaults to `"Search for a command to run..."`. */
  readonly description?: ReactNode | undefined
  /** Controlled nested sub-page stack. */
  readonly pages?: readonly string[] | undefined
  /** Uncontrolled initial sub-page stack. */
  readonly defaultPages?: readonly string[] | undefined
  /** Called whenever the nested sub-page stack changes. */
  readonly onPagesChange?: ((pages: readonly string[]) => void) | undefined
}

/**
 * 3-way responsive command palette composing Tier 1 `ResponsiveDialog`
 * (`"dialog" | "drawer" | "sheet"`), Tier 2 `ResponsivePickerFrame`, opt-in
 * deduplicated `useCommandShortcut`, and in-place nested sub-page navigation
 * with `onOpenChange` `details.cancel()` Escape / `close-watcher` interception.
 */
export function ResponsiveCommandDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open: openProp,
  defaultOpen,
  modal,
  disablePointerDismissal,
  onOpenChange: onOpenChangeProp,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  drawerProps,
  sheetProps,
  shortcut,
  title = DEFAULT_COMMAND_DIALOG_TITLE,
  description = DEFAULT_COMMAND_DIALOG_DESCRIPTION,
  pages: pagesProp,
  defaultPages,
  onPagesChange,
  value: valueProp,
  defaultValue = "",
  onValueChange,
  filter,
  shouldFilter,
  virtualized,
  autoHighlight,
  highlightItemOnHover,
  loopFocus,
  locale,
  disabled,
  onItemHighlighted,
  children,
}: ResponsiveCommandDialogProps<Payload, TBreakpoint>) {
  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )
  const isOpen = isOpenControlled ? openProp : uncontrolledOpen

  const isPagesControlled = pagesProp !== undefined
  const [internalPages, setInternalPages] = useState<readonly string[]>(
    () => defaultPages ?? EMPTY_PAGES,
  )
  const pages = isPagesControlled ? pagesProp : internalPages
  const [pageLabels, setPageLabels] = useState<
    Readonly<Record<string, string>>
  >(() => EMPTY_PAGE_LABELS)

  const isSearchControlled = valueProp !== undefined
  const [internalSearch, setInternalSearch] = useState<string>(defaultValue)
  const search = isSearchControlled ? valueProp : internalSearch

  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const pagesRef = useRef<readonly string[]>(pages)
  const isOpenRef = useRef<boolean>(isOpen)
  const searchRef = useRef<string>(search)

  // Reset uncontrolled pages/search if a controlled parent closes the overlay externally.
  const [prevOpen, setPrevOpen] = useState<boolean>(isOpen)
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen)
    if (!isOpen) {
      if (!isPagesControlled && internalPages.length > 0) {
        setInternalPages(EMPTY_PAGES)
      }
      if (Object.keys(pageLabels).length > 0) {
        setPageLabels(EMPTY_PAGE_LABELS)
      }
      if (!isSearchControlled && internalSearch !== defaultValue) {
        setInternalSearch(defaultValue)
      }
    }
  }

  useIsomorphicLayoutEffect(() => {
    pagesRef.current = pages
    isOpenRef.current = isOpen
    searchRef.current = search
  }, [isOpen, pages, search])

  const setSearch = useCallback(
    (next: string) => {
      if (next === searchRef.current) {
        return
      }
      if (!isSearchControlled) {
        searchRef.current = next
        setInternalSearch(next)
      }
      onValueChange?.(next, createProgrammaticSearchChangeEventDetails())
    },
    [isSearchControlled, onValueChange],
  )

  const handleSearchChange = useCallback(
    (nextValue: string, eventDetails: AutocompleteRootChangeEventDetails) => {
      if (!isSearchControlled) {
        setInternalSearch(nextValue)
      }
      onValueChange?.(nextValue, eventDetails)
    },
    [isSearchControlled, onValueChange],
  )

  const resetScroll = useCallback(() => {
    if (listRef.current !== null) {
      listRef.current.scrollTop = 0
    }
  }, [])

  const updatePages = useCallback(
    (updater: (prev: readonly string[]) => readonly string[]) => {
      const next = updater(pagesRef.current)
      pagesRef.current = next
      if (!isPagesControlled) {
        setInternalPages(next)
      }
      onPagesChange?.(next)
    },
    [isPagesControlled, onPagesChange],
  )

  const pushPage = useCallback(
    (page: string, label?: string) => {
      updatePages((prev) => [...prev, page])
      if (label !== undefined) {
        setPageLabels((prev) =>
          prev[page] === label ? prev : { ...prev, [page]: label },
        )
      }
    },
    [updatePages],
  )

  const popPage = useCallback(() => {
    if (pagesRef.current.length === 0) {
      return
    }
    updatePages((prev) =>
      prev.length > 0 ? prev.slice(0, prev.length - 1) : prev,
    )
    setSearch("")
    resetScroll()
  }, [resetScroll, setSearch, updatePages])

  const goToPage = useCallback(
    (index: number) => {
      if (index < 0) {
        updatePages(() => EMPTY_PAGES)
      } else {
        updatePages((prev) => prev.slice(0, index + 1))
      }
      setSearch("")
      resetScroll()
    },
    [resetScroll, setSearch, updatePages],
  )

  const resetPages = useCallback(() => {
    if (pagesRef.current.length > 0) {
      updatePages(() => EMPTY_PAGES)
    }
    setPageLabels(EMPTY_PAGE_LABELS)
  }, [updatePages])

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveDialogChangeEventDetails) => {
      // Intercept non-root Escape / Android close-watcher via details.cancel()
      // (never React e.stopPropagation(), because Base UI useDismiss listens on document).
      if (
        !nextOpen &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "close-watcher") &&
        pagesRef.current.length > 0
      ) {
        eventDetails.cancel()
        popPage()
        return
      }

      onOpenChangeProp?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }

      if (!isOpenControlled && handle === undefined) {
        setUncontrolledOpen(nextOpen)
      }

      if (!nextOpen) {
        resetPages()
        setSearch(defaultValue)
      }
    },
    [
      defaultValue,
      handle,
      isOpenControlled,
      onOpenChangeProp,
      popPage,
      resetPages,
      setSearch,
    ],
  )

  useCommandShortcut(shortcut, (event) => {
    if (handle !== undefined && !isOpenControlled) {
      if (handle.isOpen) {
        handle.close()
      } else {
        handle.open(null)
      }
      return
    }

    const nextOpen = !isOpenRef.current
    const details = createShortcutChangeEventDetails(event)
    onOpenChangeProp?.(nextOpen, details)
    if (details.isCanceled) {
      return
    }

    if (!isOpenControlled) {
      setUncontrolledOpen(nextOpen)
    }

    if (!nextOpen) {
      resetPages()
      setSearch(defaultValue)
    }
  })

  const dialogContextValue = useMemo<ResponsiveCommandDialogContextValue>(
    () => ({
      title,
      description,
      inputRef,
      listRef,
      pages,
      pageLabels,
      search,
      setSearch,
      handleSearchChange,
      pushPage,
      popPage,
      goToPage,
      resetPages,
      filter,
      shouldFilter,
      virtualized,
      autoHighlight,
      highlightItemOnHover,
      loopFocus,
      locale,
      disabled,
      onItemHighlighted,
    }),
    [
      autoHighlight,
      description,
      disabled,
      filter,
      goToPage,
      handleSearchChange,
      highlightItemOnHover,
      locale,
      loopFocus,
      onItemHighlighted,
      pageLabels,
      pages,
      popPage,
      pushPage,
      resetPages,
      search,
      setSearch,
      shouldFilter,
      title,
      virtualized,
    ],
  )

  return (
    <ResponsiveCommandDialogContext value={dialogContextValue}>
      <ResponsiveDialog
        responsive={responsive}
        open={handle !== undefined && !isOpenControlled ? undefined : isOpen}
        defaultOpen={defaultOpen}
        modal={modal}
        disablePointerDismissal={disablePointerDismissal}
        onOpenChange={handleDialogOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
        handle={handle}
        triggerId={triggerId}
        defaultTriggerId={defaultTriggerId}
        drawerProps={drawerProps}
        sheetProps={sheetProps}
      >
        {children}
      </ResponsiveDialog>
    </ResponsiveCommandDialogContext>
  )
}

export type ResponsiveCommandTriggerProps<Payload = unknown> =
  ResponsiveDialogTriggerProps<Payload>

/**
 * Optional visible trigger opening `ResponsiveCommandDialog` (supporting Base UI
 * `render`, `nativeButton`, and detached `ResponsiveOverlayHandle`). Touch taps
 * focus the dialog popup via `useTouchSafeInitialFocus` to prevent unwanted
 * software keyboard pop-up.
 */
export function ResponsiveCommandTrigger<Payload = unknown>(
  props: ResponsiveCommandTriggerProps<Payload>,
) {
  return <ResponsiveDialogTrigger {...props} />
}

export interface ResponsiveCommandDialogContentProps extends Omit<
  ResponsiveDialogContentProps,
  "title"
> {
  /** Optional override for the `sr-only` accessible dialog title. */
  readonly title?: ReactNode | undefined
  /** Optional override for the `sr-only` accessible dialog description. */
  readonly description?: ReactNode | undefined
}

/**
 * 3-way overlay content container for `ResponsiveCommandDialog`.
 * Composes `ResponsiveDialogContent`, `sr-only` accessible header,
 * `ResponsivePickerFrame`, `useTouchSafeInitialFocus(inputRef, popupRef)`, and
 * `ResponsiveCommand` bridged via `ResponsiveCommandHostContext`.
 */
export function ResponsiveCommandDialogContent({
  ref,
  title: titleProp,
  description: descriptionProp,
  showCloseButton = false,
  initialFocus,
  className,
  children,
  ...props
}: ResponsiveCommandDialogContentProps) {
  const dialogCtx = use(ResponsiveCommandDialogContext)
  if (dialogCtx === null) {
    throw new Error(
      "ResponsiveCommandDialogContent must be rendered inside <ResponsiveCommandDialog>.",
    )
  }

  const overlay = useResponsiveOverlay<ResponsiveDialogSurface>()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMemo(() => mergeRefCallbacks(popupRef, ref), [ref])

  const touchSafeInitialFocus = useTouchSafeInitialFocus(
    dialogCtx.inputRef,
    popupRef,
  )

  const closeDialog = useCallback(() => {
    overlay.actions.close()
  }, [overlay.actions])

  const hostBridge = useMemo<ResponsiveCommandHostBridge>(
    () => ({
      surface: overlay.state.surface,
      closeDialog,
      inputRef: dialogCtx.inputRef,
      listRef: dialogCtx.listRef,
      pages: dialogCtx.pages,
      pageLabels: dialogCtx.pageLabels,
      onSetSearch: dialogCtx.setSearch,
      onPushPage: dialogCtx.pushPage,
      onPopPage: dialogCtx.popPage,
      onGoToPage: dialogCtx.goToPage,
      onResetPages: dialogCtx.resetPages,
    }),
    [
      closeDialog,
      dialogCtx.goToPage,
      dialogCtx.inputRef,
      dialogCtx.listRef,
      dialogCtx.pageLabels,
      dialogCtx.pages,
      dialogCtx.popPage,
      dialogCtx.pushPage,
      dialogCtx.resetPages,
      dialogCtx.setSearch,
      overlay.state.surface,
    ],
  )

  const resolvedTitle = titleProp ?? dialogCtx.title
  const resolvedDescription = descriptionProp ?? dialogCtx.description

  return (
    <ResponsiveDialogContent
      ref={mergedPopupRef}
      showCloseButton={showCloseButton}
      initialFocus={initialFocus ?? touchSafeInitialFocus}
      className={cn(
        overlay.state.surface === "dialog" &&
          "flex max-h-[min(32rem,85dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg",
        overlay.state.surface === "drawer" &&
          "data-[edge=bottom]:max-h-[85dvh] [&_[data-slot=responsive-dialog-inner]]:gap-0 [&_[data-slot=responsive-dialog-inner]]:pb-0",
        overlay.state.surface === "sheet" &&
          "[&_[data-slot=responsive-dialog-inner]]:gap-0 [&_[data-slot=responsive-dialog-inner]]:pb-0",
        className,
      )}
      {...props}
    >
      <ResponsiveDialogHeader className="sr-only">
        <ResponsiveDialogTitle>{resolvedTitle}</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          {resolvedDescription}
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <ResponsivePickerFrame
        surface={normalizePickerSurface(overlay.state.surface)}
        edge={overlay.state.edge}
      >
        <ResponsiveCommandHostContext value={hostBridge}>
          <ResponsiveCommand
            value={dialogCtx.search}
            onValueChange={dialogCtx.handleSearchChange}
            filter={dialogCtx.filter}
            shouldFilter={dialogCtx.shouldFilter}
            virtualized={dialogCtx.virtualized}
            autoHighlight={dialogCtx.autoHighlight}
            highlightItemOnHover={dialogCtx.highlightItemOnHover}
            loopFocus={dialogCtx.loopFocus}
            locale={dialogCtx.locale}
            disabled={dialogCtx.disabled}
            onItemHighlighted={dialogCtx.onItemHighlighted}
          >
            {children}
          </ResponsiveCommand>
        </ResponsiveCommandHostContext>
      </ResponsivePickerFrame>
    </ResponsiveDialogContent>
  )
}
