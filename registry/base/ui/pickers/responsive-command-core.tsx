"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from "react"
import {
  Autocomplete,
  type AutocompleteRootChangeEventDetails,
  type AutocompleteRootProps,
} from "@base-ui/react/autocomplete"
import { cn } from "cn"

import {
  createOverlayChangeEventDetails,
  useIsomorphicLayoutEffect,
} from "@/components/ui/responsive-overlay"
import { useInputCapability } from "@/hooks/use-input-capability"

function resetCommandListScroll(listEl: HTMLDivElement | null): void {
  if (listEl !== null) {
    listEl.scrollTop = 0
  }
}

function refocusCommandInputIfTouchSafe(
  input: HTMLInputElement | null,
  isCoarse: boolean,
): void {
  if (input === null) {
    return
  }
  const doc = input.ownerDocument
  const isInputFocused =
    doc !== undefined && doc !== null && doc.activeElement === input
  if (!isCoarse || isInputFocused) {
    input.focus({ preventScroll: true })
  }
}
const EMPTY_PAGES: readonly string[] = Object.freeze([])
const EMPTY_PAGE_LABELS: Readonly<Record<string, string>> = Object.freeze({})
const PUNCTUATION_RE = /[\p{P}\p{S}]+/gu

function arePagesEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}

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

function createProgrammaticSearchChangeEventDetails(): AutocompleteRootChangeEventDetails {
  return createOverlayChangeEventDetails({
    reason: "none",
    event: new Event("command-search-reset"),
  })
}

export type ResponsiveCommandSurface =
  "embedded" | "dialog" | "drawer" | "sheet"

export type ResponsiveCommandFilter = (
  value: string,
  search: string,
  keywords?: readonly string[],
) => boolean | number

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

export interface CommandNavigationSlice {
  readonly search: string
  readonly pages: readonly string[]
  readonly pageLabels: Readonly<Record<string, string>>
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly listRef: RefObject<HTMLDivElement | null>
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
}

interface CommandNavigationController extends CommandNavigationSlice {
  readonly isSearchControlled: boolean
  readonly isPagesControlled: boolean
  readonly searchRef: RefObject<string>
  readonly pagesRef: RefObject<readonly string[]>
}

export function useCommandNavigation({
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

  const inputCapability = useInputCapability()
  const isCoarseRef = useRef<boolean>(inputCapability === "coarse")

  const localInputRef = useRef<HTMLInputElement | null>(null)
  const localListRef = useRef<HTMLDivElement | null>(null)
  const inputRef = externalInputRef ?? localInputRef
  const listRef = externalListRef ?? localListRef

  const searchRef = useRef<string>(search)
  const pagesRef = useRef<readonly string[]>(pages)
  const onValueChangeRef = useRef(onValueChange)
  const onPagesChangeRef = useRef(onPagesChange)
  const inputRefHolder = useRef(inputRef)
  const listRefHolder = useRef(listRef)

  useIsomorphicLayoutEffect(() => {
    searchRef.current = search
    pagesRef.current = pages
    onValueChangeRef.current = onValueChange
    onPagesChangeRef.current = onPagesChange
    isCoarseRef.current = inputCapability === "coarse"
    inputRefHolder.current = inputRef
    listRefHolder.current = listRef
  }, [
    inputCapability,
    inputRef,
    listRef,
    onPagesChange,
    onValueChange,
    pages,
    search,
  ])

  const resetScroll = useCallback(() => {
    resetCommandListScroll(listRefHolder.current.current)
  }, [])

  const refocusInputIfTouchSafe = useCallback(() => {
    refocusCommandInputIfTouchSafe(
      inputRefHolder.current.current,
      isCoarseRef.current,
    )
  }, [])

  const setSearch = useCallback(
    (next: string) => {
      if (next === searchRef.current) {
        return
      }
      const eventDetails = createProgrammaticSearchChangeEventDetails()
      onValueChangeRef.current?.(next, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      if (!isSearchControlled) {
        searchRef.current = next
        setInternalSearch(next)
      }
    },
    [isSearchControlled],
  )

  const handleSearchChange = useCallback(
    (nextValue: string, eventDetails: AutocompleteRootChangeEventDetails) => {
      if (eventDetails.isCanceled) {
        return
      }
      // Prevent item activation (`item-press`) from overwriting the search query.
      if (eventDetails.reason === "item-press") {
        eventDetails.cancel()
        return
      }
      onValueChangeRef.current?.(nextValue, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      if (!isSearchControlled) {
        searchRef.current = nextValue
        setInternalSearch(nextValue)
      }
    },
    [isSearchControlled],
  )

  const prevControlledPagesRef = useRef<readonly string[]>(pages)
  const pendingControlledNavRef = useRef<{
    readonly expectedPages: readonly string[]
    readonly label?:
      { readonly page: string; readonly text: string } | undefined
  } | null>(null)

  const runControlledPageTransition = useEffectEvent(
    (label?: { readonly page: string; readonly text: string }) => {
      if (label !== undefined) {
        setPageLabels((prev) =>
          prev[label.page] === label.text
            ? prev
            : { ...prev, [label.page]: label.text },
        )
      }
      setSearch("")
      resetScroll()
      refocusInputIfTouchSafe()
    },
  )

  useEffect(() => {
    const prevPages = prevControlledPagesRef.current
    prevControlledPagesRef.current = pages
    if (!isPagesControlled || arePagesEqual(prevPages, pages)) {
      return
    }
    const pending = pendingControlledNavRef.current
    pendingControlledNavRef.current = null
    if (pending !== null && arePagesEqual(pending.expectedPages, pages)) {
      runControlledPageTransition(pending.label)
    } else if (pages.length === 0) {
      setPageLabels((prev) =>
        Object.keys(prev).length > 0 ? EMPTY_PAGE_LABELS : prev,
      )
    }
  }, [isPagesControlled, pages])

  const updatePages = useCallback(
    (updater: (prev: readonly string[]) => readonly string[]) => {
      const next = updater(pagesRef.current)
      if (!isPagesControlled) {
        pagesRef.current = next
        setInternalPages(next)
      }
      onPagesChangeRef.current?.(next)
    },
    [isPagesControlled],
  )

  const pushPage = useCallback(
    (page: string, label?: string) => {
      const next = [...pagesRef.current, page]
      if (isPagesControlled) {
        pendingControlledNavRef.current = {
          expectedPages: next,
          label: label !== undefined ? { page, text: label } : undefined,
        }
        updatePages(() => next)
        return
      }
      updatePages(() => next)
      if (label !== undefined) {
        setPageLabels((prev) =>
          prev[page] === label ? prev : { ...prev, [page]: label },
        )
      }
      setSearch("")
      resetScroll()
      refocusInputIfTouchSafe()
    },
    [
      isPagesControlled,
      refocusInputIfTouchSafe,
      resetScroll,
      setSearch,
      updatePages,
    ],
  )

  const popPage = useCallback(() => {
    if (pagesRef.current.length === 0) {
      return
    }
    const next = pagesRef.current.slice(0, pagesRef.current.length - 1)
    if (isPagesControlled) {
      pendingControlledNavRef.current = { expectedPages: next }
      updatePages(() => next)
      return
    }
    updatePages(() => next)
    setSearch("")
    resetScroll()
    refocusInputIfTouchSafe()
  }, [
    isPagesControlled,
    refocusInputIfTouchSafe,
    resetScroll,
    setSearch,
    updatePages,
  ])

  const goToPage = useCallback(
    (index: number) => {
      const next =
        index < 0 ? EMPTY_PAGES : pagesRef.current.slice(0, index + 1)
      if (isPagesControlled) {
        pendingControlledNavRef.current = { expectedPages: next }
        updatePages(() => next)
        return
      }
      updatePages(() => next)
      setSearch("")
      resetScroll()
      refocusInputIfTouchSafe()
    },
    [
      isPagesControlled,
      refocusInputIfTouchSafe,
      resetScroll,
      setSearch,
      updatePages,
    ],
  )

  const resetPages = useCallback(() => {
    if (pagesRef.current.length > 0) {
      updatePages(() => EMPTY_PAGES)
    }
    if (!isPagesControlled) {
      setPageLabels((prev) =>
        Object.keys(prev).length > 0 ? EMPTY_PAGE_LABELS : prev,
      )
    }
  }, [isPagesControlled, updatePages])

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
  }
}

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

const ResponsiveCommandContext =
  createContext<ResponsiveCommandContextValue | null>(null)

const ResponsiveCommandMetaContext =
  createContext<ResponsiveCommandMeta | null>(null)

const ResponsiveCommandActionsContext =
  createContext<ResponsiveCommandStableActions | null>(null)

const ResponsiveCommandPagesContext =
  createContext<ResponsiveCommandPagesState | null>(null)

const ResponsiveCommandFilterContext =
  createContext<ResponsiveCommandFilterState | null>(null)

const COMMAND_CONTEXT_ERROR =
  "ResponsiveCommand sub-components must be rendered inside <ResponsiveCommand>."

export function useResponsiveCommand(): ResponsiveCommandContextValue {
  const ctx = use(ResponsiveCommandContext)
  if (ctx === null) {
    throw new Error(COMMAND_CONTEXT_ERROR)
  }
  return ctx
}

export function useCommandMeta(): ResponsiveCommandMeta {
  const meta = use(ResponsiveCommandMetaContext)
  if (meta === null) {
    throw new Error(COMMAND_CONTEXT_ERROR)
  }
  return meta
}

export function useCommandActions(): ResponsiveCommandStableActions {
  const actions = use(ResponsiveCommandActionsContext)
  if (actions === null) {
    throw new Error(COMMAND_CONTEXT_ERROR)
  }
  return actions
}

export function useCommandPages(): ResponsiveCommandPagesState {
  const pages = use(ResponsiveCommandPagesContext)
  if (pages === null) {
    throw new Error(COMMAND_CONTEXT_ERROR)
  }
  return pages
}

export function useCommandFilter(): ResponsiveCommandFilterState {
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
  readonly locale?: Intl.LocalesArgument | undefined
  readonly disabled?: boolean | undefined
  readonly onItemHighlighted?:
    AutocompleteRootProps<string>["onItemHighlighted"] | undefined
}

export interface ResponsiveCommandBodyProps extends Omit<
  ResponsiveCommandProps,
  | "value"
  | "defaultValue"
  | "onValueChange"
  | "pages"
  | "defaultPages"
  | "onPagesChange"
> {
  readonly nav: CommandNavigationSlice
  readonly surface: ResponsiveCommandSurface
  readonly closeDialog: (() => void) | undefined
}

export function ResponsiveCommandBody({
  nav,
  surface,
  closeDialog,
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
}: ResponsiveCommandBodyProps) {
  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"

  const [visibilityStore] = useState(createCommandVisibilityStore)

  const collatorFilter = Autocomplete.useFilter({
    locale,
    sensitivity: "base",
    ignorePunctuation: true,
  })

  const isDialog = surface !== "embedded"
  const {
    pages,
    pageLabels,
    setSearch,
    pushPage,
    popPage,
    goToPage,
    resetPages,
  } = nav
  const activePage = pages.length > 0 ? pages[pages.length - 1] : undefined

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

/**
 * Embedded `ResponsiveCommand` core built directly on
 * `@base-ui/react/autocomplete` (`<Autocomplete.Root inline open autoHighlight>`)
 * per ADR-0007 — zero `cmdk`, zero `@radix-ui/*`, fixed `"immediate"`
 * Selection Commit (zero `selection-commit` dependency).
 */
export function ResponsiveCommand({
  value,
  defaultValue = "",
  onValueChange,
  pages,
  defaultPages,
  onPagesChange,
  ...bodyProps
}: ResponsiveCommandProps) {
  const nav = useCommandNavigation({
    value,
    defaultValue,
    onValueChange,
    pages,
    defaultPages,
    onPagesChange,
  })

  return (
    <ResponsiveCommandBody
      {...bodyProps}
      nav={nav}
      surface="embedded"
      closeDialog={undefined}
    />
  )
}
