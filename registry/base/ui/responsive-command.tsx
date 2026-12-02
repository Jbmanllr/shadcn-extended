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
  type RefObject,
} from "react"
import {
  Autocomplete,
  type AutocompleteRootChangeEventDetails,
  type AutocompleteRootProps,
} from "@base-ui/react/autocomplete"
import { cn } from "cn"
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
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
  createOverlayChangeEventDetails,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
} from "@/components/ui/responsive-overlay"
import {
  PICKER_FOOTER_CLASS,
  PICKER_SCROLL_BODY_CLASS,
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

const COMMAND_INPUT_ELEMENT = <InputGroupInput />
const SEARCH_ICON = (
  <SearchIcon aria-hidden="true" className="shrink-0 opacity-50" />
)
const CHEVRON_LEFT_ICON = (
  <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
)
const CHEVRON_RIGHT_TRIGGER_ICON = (
  <ChevronRightIcon
    aria-hidden="true"
    className="ml-auto text-muted-foreground"
  />
)
const CHEVRON_RIGHT_BREADCRUMB_ICON = (
  <ChevronRightIcon
    aria-hidden="true"
    className="size-3.5 shrink-0 opacity-50"
  />
)

const PUNCTUATION_RE = /[\p{P}\p{S}]+/gu

function getFalseServerSnapshot(): boolean {
  return false
}

function noop(): void {}

function createProgrammaticSearchChangeEventDetails(): AutocompleteRootChangeEventDetails {
  return createOverlayChangeEventDetails({
    reason: "none",
    event: new Event("command-search-reset"),
  })
}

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
  flush(): void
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
 *
 * Batches item/loading mutations so filtering hundreds of items triggers a
 * single synchronous `flush()` in the parent's `useIsomorphicLayoutEffect`
 * (before paint) or a single microtask flush for dynamic child mounts/unmounts.
 */
export function createCommandVisibilityStore(): CommandVisibilityStore {
  const listeners = new Set<() => void>()
  const items = new Map<string, VisibilityItemRecord>()
  const groupVisibleCounts = new Map<string, number>()

  let hasCommitted = false
  let dirty = false
  let flushScheduled = false
  let visibleItemCount = 0
  let loadingCount = 0

  function emit(): void {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  function flush(): void {
    flushScheduled = false
    if (!dirty) {
      return
    }
    dirty = false
    emit()
  }

  function scheduleFlush(): void {
    dirty = true
    if (!hasCommitted || flushScheduled) {
      return
    }
    flushScheduled = true
    queueMicrotask(flush)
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
      if (!hasCommitted) {
        hasCommitted = true
        dirty = true
      }
      flush()
    },

    flush,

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

      scheduleFlush()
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
      scheduleFlush()
    },

    registerLoading() {
      loadingCount += 1
      scheduleFlush()
      let released = false
      return () => {
        if (released) {
          return
        }
        released = true
        loadingCount = Math.max(0, loadingCount - 1)
        scheduleFlush()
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

interface UseCommandNavigationOptions {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    | ((
        value: string,
        eventDetails: AutocompleteRootChangeEventDetails,
      ) => void)
    | undefined
  readonly pages?: readonly string[] | undefined
  readonly defaultPages?: readonly string[] | undefined
  readonly onPagesChange?: ((pages: readonly string[]) => void) | undefined
  readonly inputRef?: RefObject<HTMLInputElement | null> | undefined
  readonly listRef?: RefObject<HTMLDivElement | null> | undefined
}

interface CommandNavigationController {
  readonly search: string
  readonly pages: readonly string[]
  readonly pageLabels: Readonly<Record<string, string>>
  readonly isSearchControlled: boolean
  readonly isPagesControlled: boolean
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly listRef: RefObject<HTMLDivElement | null>
  readonly searchRef: RefObject<string>
  readonly pagesRef: RefObject<readonly string[]>
  readonly setSearch: (next: string) => void
  readonly handleSearchChange: (
    nextValue: string,
    eventDetails: AutocompleteRootChangeEventDetails,
  ) => void
  readonly pushPage: (page: string, label?: string) => void
  readonly popPage: () => void
  readonly goToPage: (index: number) => void
  readonly resetPages: () => void
  readonly resetScroll: () => void
  readonly resetUncontrolledForExternalClose: () => void
}

/**
 * Shared search, nested page-stack, scroll-reset, and input-focus controller
 * reused by both `ResponsiveCommand` and `ResponsiveCommandDialog`.
 */
function useCommandNavigation({
  value: valueProp,
  defaultValue = "",
  onValueChange,
  pages: pagesProp,
  defaultPages,
  onPagesChange,
  inputRef: externalInputRef,
  listRef: externalListRef,
}: UseCommandNavigationOptions): CommandNavigationController {
  const isSearchControlled = valueProp !== undefined
  const [internalSearch, setInternalSearch] = useState<string>(defaultValue)
  const search = isSearchControlled ? valueProp : internalSearch

  const isPagesControlled = pagesProp !== undefined
  const [internalPages, setInternalPages] = useState<readonly string[]>(
    () => defaultPages ?? EMPTY_PAGES,
  )
  const pages = isPagesControlled ? pagesProp : internalPages
  const [pageLabels, setPageLabels] = useState<
    Readonly<Record<string, string>>
  >(() => EMPTY_PAGE_LABELS)

  const localInputRef = useRef<HTMLInputElement | null>(null)
  const localListRef = useRef<HTMLDivElement | null>(null)
  const inputRef = externalInputRef ?? localInputRef
  const listRef = externalListRef ?? localListRef

  const searchRef = useRef<string>(search)
  const pagesRef = useRef<readonly string[]>(pages)

  useIsomorphicLayoutEffect(() => {
    searchRef.current = search
    pagesRef.current = pages
  }, [pages, search])

  const resetScroll = useCallback(() => {
    if (listRef.current !== null) {
      listRef.current.scrollTop = 0
    }
  }, [listRef])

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
      // Prevent item activation (`item-press`) from overwriting the search query.
      if (eventDetails.reason === "item-press") {
        eventDetails.cancel()
        return
      }
      if (!isSearchControlled) {
        searchRef.current = nextValue
        setInternalSearch(nextValue)
      }
      onValueChange?.(nextValue, eventDetails)
    },
    [isSearchControlled, onValueChange],
  )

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
    inputRef.current?.focus({ preventScroll: true })
  }, [inputRef, resetScroll, setSearch, updatePages])

  const goToPage = useCallback(
    (index: number) => {
      if (index < 0) {
        updatePages(() => EMPTY_PAGES)
      } else {
        updatePages((prev) => prev.slice(0, index + 1))
      }
      setSearch("")
      resetScroll()
      inputRef.current?.focus({ preventScroll: true })
    },
    [inputRef, resetScroll, setSearch, updatePages],
  )

  const resetPages = useCallback(() => {
    if (pagesRef.current.length > 0) {
      updatePages(() => EMPTY_PAGES)
    }
    setPageLabels((prev) =>
      Object.keys(prev).length > 0 ? EMPTY_PAGE_LABELS : prev,
    )
  }, [updatePages])

  const resetUncontrolledForExternalClose = () => {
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

  return {
    search,
    pages,
    pageLabels,
    isSearchControlled,
    isPagesControlled,
    inputRef,
    listRef,
    searchRef,
    pagesRef,
    setSearch,
    handleSearchChange,
    pushPage,
    popPage,
    goToPage,
    resetPages,
    resetScroll,
    resetUncontrolledForExternalClose,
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

type ResponsiveCommandStableActions = Omit<
  ResponsiveCommandActions,
  "matchesItem"
>

interface ResponsiveCommandPagesState {
  readonly pages: readonly string[]
  readonly pageLabels: Readonly<Record<string, string>>
  readonly activePage: string | undefined
}

interface ResponsiveCommandFilterState {
  readonly shouldFilter: boolean
  readonly virtualized: boolean
  readonly matchesItem: (value: string, keywords?: readonly string[]) => boolean
}

export const ResponsiveCommandContext =
  createContext<ResponsiveCommandContextValue | null>(null)

const ResponsiveCommandMetaContext =
  createContext<ResponsiveCommandMeta | null>(null)

const ResponsiveCommandActionsContext =
  createContext<ResponsiveCommandStableActions | null>(null)

const ResponsiveCommandPagesContext =
  createContext<ResponsiveCommandPagesState | null>(null)

const ResponsiveCommandFilterContext =
  createContext<ResponsiveCommandFilterState | null>(null)

const ResponsiveCommandGroupContext = createContext<string | null>(null)

const COMMAND_CONTEXT_ERROR =
  "ResponsiveCommand sub-components must be rendered inside <ResponsiveCommand>."

export function useResponsiveCommand(): ResponsiveCommandContextValue {
  const ctx = use(ResponsiveCommandContext)
  if (ctx === null) {
    throw new Error(COMMAND_CONTEXT_ERROR)
  }
  return ctx
}

function useCommandMeta(): ResponsiveCommandMeta {
  const meta = use(ResponsiveCommandMetaContext)
  if (meta === null) {
    throw new Error(COMMAND_CONTEXT_ERROR)
  }
  return meta
}

function useCommandActions(): ResponsiveCommandStableActions {
  const actions = use(ResponsiveCommandActionsContext)
  if (actions === null) {
    throw new Error(COMMAND_CONTEXT_ERROR)
  }
  return actions
}

function useCommandPages(): ResponsiveCommandPagesState {
  const pages = use(ResponsiveCommandPagesContext)
  if (pages === null) {
    throw new Error(COMMAND_CONTEXT_ERROR)
  }
  return pages
}

function useCommandFilter(): ResponsiveCommandFilterState {
  const filter = use(ResponsiveCommandFilterContext)
  if (filter === null) {
    throw new Error(COMMAND_CONTEXT_ERROR)
  }
  return filter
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
  /** Controlled nested sub-page stack. */
  readonly pages?: readonly string[] | undefined
  /** Uncontrolled initial sub-page stack. */
  readonly defaultPages?: readonly string[] | undefined
  /** Called whenever the nested sub-page stack changes. */
  readonly onPagesChange?: ((pages: readonly string[]) => void) | undefined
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
  pages: pagesProp,
  defaultPages,
  onPagesChange,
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

  const [visibilityStore] = useState(createCommandVisibilityStore)

  const nav = useCommandNavigation({
    value: valueProp,
    defaultValue,
    onValueChange,
    pages: pagesProp,
    defaultPages,
    onPagesChange,
    inputRef: hostBridge?.inputRef,
    listRef: hostBridge?.listRef,
  })

  const collatorFilter = Autocomplete.useFilter({
    locale,
    sensitivity: "base",
    ignorePunctuation: true,
  })

  const surface: ResponsiveCommandSurface = hostBridge?.surface ?? "embedded"
  const isDialog = surface !== "embedded"
  const pages = hostBridge?.pages ?? nav.pages
  const pageLabels = hostBridge?.pageLabels ?? nav.pageLabels
  const activePage = pages.length > 0 ? pages[pages.length - 1] : undefined
  const setSearch = hostBridge?.onSetSearch ?? nav.setSearch
  const pushPage =
    hostBridge?.onPushPage ?? (hostBridge !== null ? noop : nav.pushPage)
  const popPage =
    hostBridge?.onPopPage ?? (hostBridge !== null ? noop : nav.popPage)
  const goToPage =
    hostBridge?.onGoToPage ?? (hostBridge !== null ? noop : nav.goToPage)
  const resetPages =
    hostBridge?.onResetPages ?? (hostBridge !== null ? noop : nav.resetPages)
  const closeDialog = hostBridge?.closeDialog

  useIsomorphicLayoutEffect(() => {
    visibilityStore.markCommitted()
  }, [visibilityStore])

  useIsomorphicLayoutEffect(() => {
    visibilityStore.flush()
  }, [visibilityStore, nav.search, shouldFilter, customFilter, activePage])

  const trimmedSearch = nav.search.trim()
  const strippedSearch = useMemo(
    () =>
      trimmedSearch.length > 0 ? trimmedSearch.replace(PUNCTUATION_RE, "") : "",
    [trimmedSearch],
  )

  const matchesItem = useCallback(
    (itemValue: string, keywords?: readonly string[]): boolean => {
      if (!shouldFilter || trimmedSearch.length === 0) {
        return true
      }
      if (customFilter !== undefined) {
        const result = customFilter(itemValue, trimmedSearch, keywords)
        return typeof result === "number" ? result > 0 : Boolean(result)
      }

      const matchesCandidate = (candidate: string): boolean => {
        if (candidate.length === 0) {
          return false
        }
        if (collatorFilter.contains(candidate, trimmedSearch)) {
          return true
        }
        if (strippedSearch.length > 0) {
          const strippedCandidate = candidate.replace(PUNCTUATION_RE, "")
          if (
            strippedCandidate.length > 0 &&
            collatorFilter.contains(strippedCandidate, strippedSearch)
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
    [collatorFilter, customFilter, shouldFilter, strippedSearch, trimmedSearch],
  )

  const meta = useMemo<ResponsiveCommandMeta>(
    () => ({
      surface,
      isDialog,
      visibilityStore,
      inputRef: nav.inputRef,
      listRef: nav.listRef,
    }),
    [isDialog, nav.inputRef, nav.listRef, surface, visibilityStore],
  )

  const stableActions = useMemo<ResponsiveCommandStableActions>(
    () => ({
      setSearch,
      pushPage,
      popPage,
      goToPage,
      resetPages,
      resetScroll: nav.resetScroll,
      closeDialog,
    }),
    [
      closeDialog,
      goToPage,
      nav.resetScroll,
      popPage,
      pushPage,
      resetPages,
      setSearch,
    ],
  )

  const pagesState = useMemo<ResponsiveCommandPagesState>(
    () => ({
      pages,
      pageLabels,
      activePage,
    }),
    [activePage, pageLabels, pages],
  )

  const filterState = useMemo<ResponsiveCommandFilterState>(
    () => ({
      shouldFilter,
      virtualized,
      matchesItem,
    }),
    [matchesItem, shouldFilter, virtualized],
  )

  const contextValue = useMemo<ResponsiveCommandContextValue>(
    () => ({
      state: {
        search: nav.search,
        shouldFilter,
        virtualized,
        isCoarse,
        pages,
        pageLabels,
        activePage,
      },
      actions: {
        ...stableActions,
        matchesItem,
      },
      meta,
    }),
    [
      activePage,
      isCoarse,
      matchesItem,
      meta,
      nav.search,
      pageLabels,
      pages,
      shouldFilter,
      stableActions,
      virtualized,
    ],
  )

  const resolvedHighlightItemOnHover = highlightItemOnHoverProp ?? !isCoarse

  return (
    <ResponsiveCommandMetaContext value={meta}>
      <ResponsiveCommandActionsContext value={stableActions}>
        <ResponsiveCommandPagesContext value={pagesState}>
          <ResponsiveCommandFilterContext value={filterState}>
            <ResponsiveCommandContext value={contextValue}>
              <Autocomplete.Root
                inline
                open
                autoHighlight={autoHighlight}
                highlightItemOnHover={resolvedHighlightItemOnHover}
                loopFocus={loopFocus}
                virtualized={virtualized}
                disabled={disabled}
                value={nav.search}
                onValueChange={nav.handleSearchChange}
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
          </ResponsiveCommandFilterContext>
        </ResponsiveCommandPagesContext>
      </ResponsiveCommandActionsContext>
    </ResponsiveCommandMetaContext>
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
  const pagesState = useCommandPages()

  const isEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsListEmpty,
    getFalseServerSnapshot,
  )

  const mergedRef = useMergedRefs(meta.inputRef, ref)

  return (
    <div
      data-slot="responsive-command-input-wrapper"
      data-picker-zone="header"
      className={cn("shrink-0 p-1 pb-0", wrapperClassName)}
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
            if (
              event.key === "Backspace" &&
              event.currentTarget.value.length === 0 &&
              pagesState.pages.length > 0
            ) {
              event.preventDefault()
              actions.popPage()
              return
            }
            // In embedded mode (outside ResponsiveCommandDialog), pop one sub-page on Escape.
            // Inside ResponsiveCommandDialog, Escape propagates to ResponsiveDialog's
            // onOpenChange handler where `details.cancel()` + `popPage()` intercepts it.
            if (
              !meta.isDialog &&
              event.key === "Escape" &&
              pagesState.pages.length > 0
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

  const isEmpty = useSyncExternalStore(
    meta.visibilityStore.subscribe,
    meta.visibilityStore.getIsListEmpty,
    getFalseServerSnapshot,
  )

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
        PICKER_SCROLL_BODY_CLASS,
        "scroll-py-1 overflow-x-hidden outline-none data-empty:hidden",
        (meta.surface === "embedded" || meta.surface === "dialog") &&
          "max-h-72",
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
 * `aria-required-children` violations. Keeps the live region mounted in the
 * accessibility tree (using `empty:h-0 empty:overflow-hidden empty:p-0` rather
 * than `display: none`) so dynamic empty-state transitions announce reliably.
 */
export function ResponsiveCommandEmpty({
  className,
  children,
  ...props
}: ResponsiveCommandEmptyProps) {
  const meta = useCommandMeta()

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
        "py-6 text-center text-sm text-muted-foreground empty:h-0 empty:overflow-hidden empty:p-0",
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
  const meta = useCommandMeta()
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
  const filter = useCommandFilter()
  const actions = useCommandActions()
  const meta = useCommandMeta()
  const groupId = use(ResponsiveCommandGroupContext)
  const itemId = useId()

  const resolvedValue = useMemo(
    () => valueProp ?? extractTextContent(children),
    [children, valueProp],
  )

  const isVisible =
    forceMount ||
    !filter.shouldFilter ||
    filter.matchesItem(resolvedValue, keywords)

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
  const meta = useCommandMeta()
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
  const meta = useCommandMeta()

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
  const meta = useCommandMeta()

  if (meta.surface === "drawer") {
    return null
  }

  return (
    <div
      data-slot="responsive-command-footer"
      data-picker-zone="footer"
      className={cn(
        PICKER_FOOTER_CLASS,
        "flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground [@media(any-hover:none)]:hidden",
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
  const pagesState = useCommandPages()

  if (page === undefined) {
    return pagesState.activePage === undefined ? <>{children}</> : null
  }

  return pagesState.activePage === page ? <>{children}</> : null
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
  const actions = useCommandActions()
  const meta = useCommandMeta()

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
      {CHEVRON_RIGHT_TRIGGER_ICON}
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
 * segments using stock `Button` for navigating nested sub-pages without closing
 * the overlay.
 */
export function ResponsiveCommandBreadcrumb({
  backLabel = "Back",
  getPageLabel,
  "aria-label": ariaLabel,
  className,
  ...props
}: ResponsiveCommandBreadcrumbProps) {
  const pagesState = useCommandPages()
  const actions = useCommandActions()

  if (pagesState.pages.length === 0) {
    return null
  }

  return (
    <nav
      data-slot="responsive-command-breadcrumb"
      data-picker-zone="header"
      data-base-ui-swipe-ignore="x"
      aria-label={ariaLabel ?? "Command breadcrumb"}
      className={cn(
        "flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-2 py-1 text-xs",
        className,
      )}
      {...props}
    >
      <Button
        type="button"
        variant="ghost"
        size="xs"
        data-slot="responsive-command-breadcrumb-back"
        onClick={() => {
          actions.popPage()
        }}
        className="min-h-11 shrink-0"
      >
        {CHEVRON_LEFT_ICON}
        <span>{backLabel}</span>
      </Button>
      <ol className="flex min-w-0 items-center gap-1 text-muted-foreground">
        {pagesState.pages.map((pageId, index) => {
          const isCurrent = index === pagesState.pages.length - 1
          const label =
            getPageLabel?.(pageId) ?? pagesState.pageLabels[pageId] ?? pageId

          return (
            <li
              key={`${pageId}-${index}`}
              className="flex shrink-0 items-center gap-1"
            >
              {CHEVRON_RIGHT_BREADCRUMB_ICON}
              {isCurrent ? (
                <span
                  aria-current="page"
                  data-slot="responsive-command-breadcrumb-current"
                  className="px-1 font-medium text-foreground"
                >
                  {label}
                </span>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  data-slot="responsive-command-breadcrumb-segment"
                  onClick={() => {
                    actions.goToPage(index)
                  }}
                  className="min-h-11"
                >
                  {label}
                </Button>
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

interface ResponsiveCommandDialogState {
  readonly search: string
  readonly pages: readonly string[]
  readonly pageLabels: Readonly<Record<string, string>>
}

interface ResponsiveCommandDialogActions {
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

interface ResponsiveCommandDialogMeta extends Omit<
  ForwardedCommandProps,
  "value" | "defaultValue" | "onValueChange"
> {
  readonly title: ReactNode
  readonly description: ReactNode
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly listRef: RefObject<HTMLDivElement | null>
}

interface ResponsiveCommandDialogContextValue {
  readonly state: ResponsiveCommandDialogState
  readonly actions: ResponsiveCommandDialogActions
  readonly meta: ResponsiveCommandDialogMeta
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
  /**
   * Accessible dialog title rendered inside an `sr-only` header.
   * Defaults to `"Command Palette"`. Pass `null` to omit the default `sr-only`
   * header when rendering a custom visible `ResponsiveDialogHeader`.
   */
  readonly title?: ReactNode | undefined
  /**
   * Accessible dialog description rendered inside an `sr-only` header.
   * Defaults to `"Search for a command to run..."`. Pass `null` to omit.
   */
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

  const nav = useCommandNavigation({
    value: valueProp,
    defaultValue,
    onValueChange,
    pages: pagesProp,
    defaultPages,
    onPagesChange,
  })

  const isOpenRef = useRef<boolean>(isOpen)
  const prevCommittedOpenRef = useRef<boolean>(isOpen)
  const prevCommittedPagesLenRef = useRef<number>(nav.pages.length)
  const prevCommittedSearchRef = useRef<string>(nav.search)
  const handledCloseResetRef = useRef<boolean>(false)

  // Reset uncontrolled pages/search if a controlled parent closes the overlay externally.
  const [prevOpen, setPrevOpen] = useState<boolean>(isOpen)
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen)
    if (!isOpen) {
      nav.resetUncontrolledForExternalClose()
    }
  }

  useIsomorphicLayoutEffect(() => {
    isOpenRef.current = isOpen
    const wasOpen = prevCommittedOpenRef.current
    const prevPagesLen = prevCommittedPagesLenRef.current
    const prevSearch = prevCommittedSearchRef.current

    prevCommittedOpenRef.current = isOpen
    prevCommittedPagesLenRef.current = nav.pages.length
    prevCommittedSearchRef.current = nav.search

    if (wasOpen && !isOpen) {
      const alreadyResetInHandler = handledCloseResetRef.current
      handledCloseResetRef.current = false
      if (!alreadyResetInHandler) {
        if (prevPagesLen > 0) {
          onPagesChange?.(EMPTY_PAGES)
        }
        if (prevSearch !== defaultValue) {
          onValueChange?.(
            defaultValue,
            createProgrammaticSearchChangeEventDetails(),
          )
        }
      }
    } else if (isOpen) {
      handledCloseResetRef.current = false
    }
  }, [
    defaultValue,
    isOpen,
    nav.pages.length,
    nav.search,
    onPagesChange,
    onValueChange,
  ])

  const {
    pagesRef: navPagesRef,
    popPage: navPopPage,
    resetPages: navResetPages,
    setSearch: navSetSearch,
  } = nav

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveDialogChangeEventDetails) => {
      // Intercept non-root Escape / Android close-watcher via details.cancel()
      // (never React e.stopPropagation(), because Base UI useDismiss listens on document).
      if (
        !nextOpen &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "close-watcher") &&
        navPagesRef.current.length > 0
      ) {
        eventDetails.cancel()
        navPopPage()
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
        handledCloseResetRef.current = true
        navResetPages()
        navSetSearch(defaultValue)
      }
    },
    [
      defaultValue,
      handle,
      isOpenControlled,
      navPagesRef,
      navPopPage,
      navResetPages,
      navSetSearch,
      onOpenChangeProp,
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
    const details: ResponsiveDialogChangeEventDetails =
      createOverlayChangeEventDetails({
        reason: "none",
        event,
      })
    onOpenChangeProp?.(nextOpen, details)
    if (details.isCanceled) {
      return
    }

    if (!isOpenControlled) {
      setUncontrolledOpen(nextOpen)
    }

    if (!nextOpen) {
      handledCloseResetRef.current = true
      nav.resetPages()
      nav.setSearch(defaultValue)
    }
  })

  const dialogState = useMemo<ResponsiveCommandDialogState>(
    () => ({
      search: nav.search,
      pages: nav.pages,
      pageLabels: nav.pageLabels,
    }),
    [nav.pageLabels, nav.pages, nav.search],
  )

  const dialogActions = useMemo<ResponsiveCommandDialogActions>(
    () => ({
      setSearch: nav.setSearch,
      handleSearchChange: nav.handleSearchChange,
      pushPage: nav.pushPage,
      popPage: nav.popPage,
      goToPage: nav.goToPage,
      resetPages: nav.resetPages,
    }),
    [
      nav.goToPage,
      nav.handleSearchChange,
      nav.popPage,
      nav.pushPage,
      nav.resetPages,
      nav.setSearch,
    ],
  )

  const dialogMeta = useMemo<ResponsiveCommandDialogMeta>(
    () => ({
      title,
      description,
      inputRef: nav.inputRef,
      listRef: nav.listRef,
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
      highlightItemOnHover,
      locale,
      loopFocus,
      nav.inputRef,
      nav.listRef,
      onItemHighlighted,
      shouldFilter,
      title,
      virtualized,
    ],
  )

  const dialogContextValue = useMemo<ResponsiveCommandDialogContextValue>(
    () => ({
      state: dialogState,
      actions: dialogActions,
      meta: dialogMeta,
    }),
    [dialogActions, dialogMeta, dialogState],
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
  /**
   * Optional override for the `sr-only` accessible dialog title.
   * Pass `null` to suppress the default `sr-only` header when rendering a
   * custom visible `ResponsiveDialogHeader` inside `children`.
   */
  readonly title?: ReactNode | undefined
  /** Optional override for the `sr-only` accessible dialog description. Pass `null` to omit. */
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
  innerClassName,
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
  const mergedPopupRef = useMergedRefs(popupRef, ref)

  const touchSafeInitialFocus = useTouchSafeInitialFocus(
    dialogCtx.meta.inputRef,
    popupRef,
  )

  const closeDialog = useCallback(() => {
    overlay.actions.close()
  }, [overlay.actions])

  const hostBridge = useMemo<ResponsiveCommandHostBridge>(
    () => ({
      surface: overlay.state.surface,
      closeDialog,
      inputRef: dialogCtx.meta.inputRef,
      listRef: dialogCtx.meta.listRef,
      pages: dialogCtx.state.pages,
      pageLabels: dialogCtx.state.pageLabels,
      onSetSearch: dialogCtx.actions.setSearch,
      onPushPage: dialogCtx.actions.pushPage,
      onPopPage: dialogCtx.actions.popPage,
      onGoToPage: dialogCtx.actions.goToPage,
      onResetPages: dialogCtx.actions.resetPages,
    }),
    [
      closeDialog,
      dialogCtx.actions.goToPage,
      dialogCtx.actions.popPage,
      dialogCtx.actions.pushPage,
      dialogCtx.actions.resetPages,
      dialogCtx.actions.setSearch,
      dialogCtx.meta.inputRef,
      dialogCtx.meta.listRef,
      dialogCtx.state.pageLabels,
      dialogCtx.state.pages,
      overlay.state.surface,
    ],
  )

  const resolvedTitle =
    titleProp !== undefined ? titleProp : dialogCtx.meta.title
  const resolvedDescription =
    descriptionProp !== undefined ? descriptionProp : dialogCtx.meta.description

  return (
    <ResponsiveDialogContent
      ref={mergedPopupRef}
      showCloseButton={showCloseButton}
      initialFocus={initialFocus ?? touchSafeInitialFocus}
      innerClassName={cn(
        overlay.state.surface !== "dialog" && "gap-0 pb-0",
        innerClassName,
      )}
      className={cn(
        overlay.state.surface === "dialog" &&
          "flex max-h-[min(32rem,85dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg",
        overlay.state.surface === "drawer" &&
          "data-[edge=bottom]:max-h-[85dvh]",
        className,
      )}
      {...props}
    >
      {resolvedTitle !== null ? (
        <ResponsiveDialogHeader className="sr-only">
          <ResponsiveDialogTitle>{resolvedTitle}</ResponsiveDialogTitle>
          {resolvedDescription !== null ? (
            <ResponsiveDialogDescription>
              {resolvedDescription}
            </ResponsiveDialogDescription>
          ) : null}
        </ResponsiveDialogHeader>
      ) : null}
      <ResponsivePickerFrame
        surface={normalizePickerSurface(overlay.state.surface)}
        edge={overlay.state.edge}
      >
        <ResponsiveCommandHostContext value={hostBridge}>
          <ResponsiveCommand
            value={dialogCtx.state.search}
            onValueChange={dialogCtx.actions.handleSearchChange}
            filter={dialogCtx.meta.filter}
            shouldFilter={dialogCtx.meta.shouldFilter}
            virtualized={dialogCtx.meta.virtualized}
            autoHighlight={dialogCtx.meta.autoHighlight}
            highlightItemOnHover={dialogCtx.meta.highlightItemOnHover}
            loopFocus={dialogCtx.meta.loopFocus}
            locale={dialogCtx.meta.locale}
            disabled={dialogCtx.meta.disabled}
            onItemHighlighted={dialogCtx.meta.onItemHighlighted}
          >
            {children}
          </ResponsiveCommand>
        </ResponsiveCommandHostContext>
      </ResponsivePickerFrame>
    </ResponsiveDialogContent>
  )
}
