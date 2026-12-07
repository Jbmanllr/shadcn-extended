"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from "react"
import {
  Autocomplete,
  type AutocompleteRootChangeEventDetails,
  type AutocompleteRootHighlightEventDetails,
  type AutocompleteRootProps,
} from "@base-ui/react/autocomplete"
import { cn } from "cn"

import {
  hasLabelProp,
  hasValueProp,
  isLabeledItemGroup,
} from "@/lib/picker-value-utils"
import {
  useIsomorphicLayoutEffect,
  useRequiredContext,
} from "@/lib/react-utils"
import { warnDevOnce } from "@/lib/runtime-primitives"

const PUNCTUATION_RE = /[\p{P}\p{S}]+/gu
const warnedCommandKeys = new Set<string>()

const VIRTUALIZED_WITHOUT_ITEMS_WARNING =
  "[shadcn-extended] ResponsiveCommand: `virtualized={true}` requires passing `items` (or `filteredItems`) so Base UI `Autocomplete.Root` can register virtualized indices and keyboard navigation. Pass `items` (and optional `filteredItems` / `itemToStringValue`) alongside `ResponsiveCommandItem index={virtualRow.index}`."

const ITEMS_WITH_STATIC_CHILDREN_WARNING =
  "[shadcn-extended] ResponsiveCommand: Passing `items` alongside static JSX `ResponsiveCommandItem` children without `ResponsiveCommandCollection` (or `useCommandFilteredItems`) bypasses `items`-driven rendering. Wrap item templates in `<ResponsiveCommandCollection>{(item) => ...}</ResponsiveCommandCollection>` or omit `items` for declarative JSX filtering."

const ALWAYS_MATCH_ITEM = (): boolean => true

function warnItemsWithStaticChildren(): void {
  warnDevOnce(
    warnedCommandKeys,
    "items-with-static-children",
    ITEMS_WITH_STATIC_CHILDREN_WARNING,
  )
}

function resetCommandListScroll(listEl: HTMLDivElement | null): void {
  if (listEl !== null) {
    listEl.scrollTop = 0
  }
}

function createProgrammaticSearchChangeEventDetails(): AutocompleteRootChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  const event = new Event("command-search-reset")

  return {
    reason: "none",
    event,
    trigger: undefined,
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
  }
}

export interface ResponsiveCommandItemGroup<ItemValue = string> {
  readonly value?: unknown
  readonly items: readonly ItemValue[]
}

export type ResponsiveCommandItems<ItemValue = string> =
  readonly ItemValue[] | readonly ResponsiveCommandItemGroup<ItemValue>[]

function isGroupedCommandItems<ItemValue>(
  items: ResponsiveCommandItems<ItemValue> | undefined,
): items is readonly ResponsiveCommandItemGroup<ItemValue>[] {
  return items !== undefined && items.length > 0 && isLabeledItemGroup(items[0])
}

function countCommandLeafItems<ItemValue>(
  items: ResponsiveCommandItems<ItemValue> | undefined,
): number {
  if (items === undefined || items.length === 0) {
    return 0
  }
  if (isGroupedCommandItems(items)) {
    let count = 0
    for (const group of items) {
      count += group.items.length
    }
    return count
  }
  return items.length
}

export function stringifyCommandItem<ItemValue>(
  item: ItemValue,
  itemToStringValue?: ((item: ItemValue) => string) | undefined,
): string {
  if (itemToStringValue !== undefined && item != null) {
    return itemToStringValue(item) ?? ""
  }
  if (hasLabelProp(item)) {
    return String(item.label)
  }
  if (hasValueProp(item)) {
    return String(item.value)
  }
  if (item == null) {
    return ""
  }
  return String(item)
}

function extractCommandItemKeywords(
  item: unknown,
): readonly string[] | undefined {
  if (
    typeof item === "object" &&
    item !== null &&
    "keywords" in item &&
    Array.isArray((item as { readonly keywords?: unknown }).keywords)
  ) {
    return (item as { readonly keywords: readonly string[] }).keywords
  }
  return undefined
}

function filterCommandItems<ItemValue>(
  items: ResponsiveCommandItems<ItemValue>,
  matchesItem: (value: string, keywords?: readonly string[]) => boolean,
  itemToStringValue?: ((item: ItemValue) => string) | undefined,
): ResponsiveCommandItems<ItemValue> {
  if (isGroupedCommandItems(items)) {
    const groups: ResponsiveCommandItemGroup<ItemValue>[] = []
    for (const group of items) {
      const matched = group.items.filter((item) =>
        matchesItem(
          stringifyCommandItem(item, itemToStringValue),
          extractCommandItemKeywords(item),
        ),
      )
      if (matched.length > 0) {
        groups.push({ ...group, items: matched })
      }
    }
    return groups
  }

  return items.filter((item) =>
    matchesItem(
      stringifyCommandItem(item, itemToStringValue),
      extractCommandItemKeywords(item),
    ),
  )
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
  getVisibleItemCount(): number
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

    getVisibleItemCount() {
      return visibleItemCount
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

export type ResponsiveCommandSurface =
  "embedded" | "dialog" | "drawer" | "sheet"

export type ResponsiveCommandFilter = (
  value: string,
  search: string,
  keywords?: readonly string[],
) => boolean | number

export interface UseCommandSearchOptions {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    | ((
        value: string,
        eventDetails: AutocompleteRootChangeEventDetails,
      ) => void)
    | undefined
}

export interface CommandSearchSlice {
  readonly search: string
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly listRef: RefObject<HTMLDivElement | null>
  readonly setSearch: (next: string) => void
  readonly handleSearchChange: (
    nextValue: string,
    eventDetails: AutocompleteRootChangeEventDetails,
  ) => void
  readonly resetScroll: () => void
}

export function useCommandSearch({
  value: valueProp,
  defaultValue = "",
  onValueChange,
}: UseCommandSearchOptions): CommandSearchSlice {
  const isSearchControlled = valueProp !== undefined
  const [internalSearch, setInternalSearch] = useState<string>(defaultValue)
  const search = isSearchControlled ? valueProp : internalSearch

  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  const searchRef = useRef<string>(search)
  const onValueChangeRef = useRef(onValueChange)

  useIsomorphicLayoutEffect(() => {
    searchRef.current = search
    onValueChangeRef.current = onValueChange
  }, [onValueChange, search])

  const resetScroll = useCallback(() => {
    resetCommandListScroll(listRef.current)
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

  return useMemo<CommandSearchSlice>(
    () => ({
      search,
      inputRef,
      listRef,
      setSearch,
      handleSearchChange,
      resetScroll,
    }),
    [handleSearchChange, resetScroll, search, setSearch],
  )
}

export interface ResponsiveCommandState {
  readonly search: string
  readonly shouldFilter: boolean
  readonly virtualized: boolean
  readonly isCoarse: boolean
}

export interface ResponsiveCommandActions {
  readonly setSearch: (next: string) => void
  readonly matchesItem: (value: string, keywords?: readonly string[]) => boolean
  readonly resetScroll: () => void
  readonly popPage: (() => void) | undefined
  readonly closeDialog: (() => void) | undefined
}

export interface ResponsiveCommandMeta {
  readonly surface: ResponsiveCommandSurface
  readonly isDialog: boolean
  readonly visibilityStore: CommandVisibilityStore
  readonly hasItemsProp: boolean
  readonly hasActivePage: boolean
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly listRef: RefObject<HTMLDivElement | null>
}

export interface ResponsiveCommandContextValue {
  readonly state: ResponsiveCommandState
  readonly actions: ResponsiveCommandActions
  readonly meta: ResponsiveCommandMeta
}

export type ResponsiveCommandStableActions = Omit<
  ResponsiveCommandActions,
  "matchesItem"
>

interface ResponsiveCommandFilterState {
  readonly shouldFilter: boolean
  readonly virtualized: boolean
  readonly hasItemsProp: boolean
  readonly hasExternalFilteredItems: boolean
  readonly itemToStringValue: ((item: unknown) => string) | undefined
  readonly matchesItem: (value: string, keywords?: readonly string[]) => boolean
}

export interface ResponsiveCommandInternalBridge {
  readonly shouldHighlightItemOnHover: () => boolean
  readonly isProgrammaticHighlightSync: () => boolean
  readonly registerFilteredItemsConsumer: () => () => void
  readonly hasFilteredItemsConsumer: () => boolean
  readonly warnItemsWithStaticChildren: () => void
}

const ResponsiveCommandContext =
  createContext<ResponsiveCommandContextValue | null>(null)

const ResponsiveCommandMetaContext =
  createContext<ResponsiveCommandMeta | null>(null)

const ResponsiveCommandActionsContext =
  createContext<ResponsiveCommandStableActions | null>(null)

const ResponsiveCommandFilterContext =
  createContext<ResponsiveCommandFilterState | null>(null)

const ResponsiveCommandItemsEmptyContext = createContext<boolean | undefined>(
  undefined,
)

const ResponsiveCommandInternalContext =
  createContext<ResponsiveCommandInternalBridge | null>(null)

export function useResponsiveCommand(): ResponsiveCommandContextValue {
  return useRequiredContext(
    ResponsiveCommandContext,
    "ResponsiveCommand sub-components",
    "<ResponsiveCommand>",
  )
}

export function useCommandMeta(): ResponsiveCommandMeta {
  return useRequiredContext(
    ResponsiveCommandMetaContext,
    "ResponsiveCommand sub-components",
    "<ResponsiveCommand>",
  )
}

export function useCommandActions(): ResponsiveCommandStableActions {
  return useRequiredContext(
    ResponsiveCommandActionsContext,
    "ResponsiveCommand sub-components",
    "<ResponsiveCommand>",
  )
}

export function useCommandFilter(): ResponsiveCommandFilterState {
  return useRequiredContext(
    ResponsiveCommandFilterContext,
    "ResponsiveCommand sub-components",
    "<ResponsiveCommand>",
  )
}

export function useCommandItemsEmptyState(): boolean | undefined {
  return use(ResponsiveCommandItemsEmptyContext)
}

export function useCommandInternal(): ResponsiveCommandInternalBridge {
  return useRequiredContext(
    ResponsiveCommandInternalContext,
    "ResponsiveCommand sub-components",
    "<ResponsiveCommand>",
  )
}

export function useOptionalCommandInternal(): ResponsiveCommandInternalBridge | null {
  return use(ResponsiveCommandInternalContext)
}

export interface ResponsiveCommandProps<ItemValue = string> extends Omit<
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
  /**
   * Optional item collection (flat or grouped) forwarded to Base UI
   * `Autocomplete.Root`. Required when `virtualized={true}` so Base UI can
   * size its virtualized list registry and keyboard navigation cleanly.
   */
  readonly items?: ResponsiveCommandItems<ItemValue> | undefined
  /**
   * Optional externally filtered item collection (flat or grouped) forwarded
   * to Base UI `Autocomplete.Root` for async/server-filtered or virtualized lists.
   */
  readonly filteredItems?: ResponsiveCommandItems<ItemValue> | undefined
  /**
   * Converts object `items` entries to their searchable string representation.
   */
  readonly itemToStringValue?: ((item: ItemValue) => string) | undefined
  /**
   * Custom filter predicate overriding default accent- and
   * punctuation-insensitive `Intl.Collator` matching. Return `true` or `> 0`
   * to keep an item visible.
   */
  readonly filter?: ResponsiveCommandFilter | undefined
  /**
   * Whether `ResponsiveCommand` filters declarative or `items`-backed entries
   * client-side. Set to `false` for async/server-filtered or externally
   * filtered lists.
   * @default true
   */
  readonly shouldFilter?: boolean | undefined
  /**
   * Enables Base UI virtualization mode and disables `[content-visibility:auto]`
   * on `ResponsiveCommandItem` so external virtualizers (e.g.
   * `@tanstack/react-virtual`) own row positioning cleanly. Pass `items` (or
   * `filteredItems`) when `virtualized={true}`.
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
   * Defaults to `true` on standalone `ResponsiveCommand` and `!isCoarse`
   * inside `ResponsiveCommandDialog`.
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
    AutocompleteRootProps<ItemValue>["onItemHighlighted"] | undefined
}

export interface ResponsiveCommandBodyProps<ItemValue = string> extends Omit<
  ResponsiveCommandProps<ItemValue>,
  "value" | "defaultValue" | "onValueChange"
> {
  readonly nav: CommandSearchSlice
  readonly surface: ResponsiveCommandSurface
  readonly isCoarse?: boolean | undefined
  readonly pageKey?: string | undefined
  readonly hasActivePage?: boolean | undefined
  readonly onPopPage?: (() => void) | undefined
  readonly closeDialog: (() => void) | undefined
}

export function ResponsiveCommandBody<ItemValue = string>({
  nav,
  surface,
  isCoarse = false,
  pageKey = "",
  hasActivePage = false,
  onPopPage,
  closeDialog,
  items,
  filteredItems,
  itemToStringValue,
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
}: ResponsiveCommandBodyProps<ItemValue>) {
  const [visibilityStore] = useState(createCommandVisibilityStore)
  const lastHighlightedIndexRef = useRef<number>(-1)
  const resolvedHighlightItemOnHover = highlightItemOnHoverProp ?? !isCoarse
  const highlightItemOnHoverRef = useRef<boolean>(resolvedHighlightItemOnHover)
  const isProgrammaticHighlightSyncRef = useRef<boolean>(false)
  const filteredItemsConsumerCountRef = useRef<number>(0)

  const collatorFilter = Autocomplete.useFilter({
    locale,
    sensitivity: "base",
    ignorePunctuation: true,
  })

  const isDialog = surface !== "embedded"
  const { listRef, setSearch, resetScroll } = nav
  const hasItemsProp = items !== undefined || filteredItems !== undefined
  const hasExternalFilteredItems = filteredItems !== undefined

  useIsomorphicLayoutEffect(() => {
    highlightItemOnHoverRef.current = resolvedHighlightItemOnHover
  }, [resolvedHighlightItemOnHover])

  useEffect(() => {
    if (virtualized && !hasItemsProp) {
      warnDevOnce(
        warnedCommandKeys,
        "virtualized-without-items",
        VIRTUALIZED_WITHOUT_ITEMS_WARNING,
      )
    }
  }, [hasItemsProp, virtualized])

  // Resync Base UI's internal `activeIndex` to option 0 in one synchronous
  // pre-paint step without flipping `open` or calling `unmount()`.
  const resyncActiveIndexToFirstOption = useCallback(() => {
    const listEl = listRef.current
    if (listEl === null) {
      return
    }
    const firstOption = listEl.querySelector<HTMLElement>(
      '[role="option"]:not([aria-disabled="true"]):not([data-disabled])',
    )
    if (firstOption === null || !firstOption.isConnected) {
      return
    }
    isProgrammaticHighlightSyncRef.current = true
    try {
      firstOption.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          cancelable: true,
          movementX: 1,
          movementY: 0,
        }),
      )
    } finally {
      isProgrammaticHighlightSyncRef.current = false
    }
  }, [listRef])

  const trimmedSearch = nav.search.trim()
  const strippedSearch =
    trimmedSearch.length > 0 ? trimmedSearch.replace(PUNCTUATION_RE, "") : ""

  const matchesItem = useMemo<
    (itemValue: string, keywords?: readonly string[]) => boolean
  >(() => {
    if (!shouldFilter || trimmedSearch.length === 0) {
      return ALWAYS_MATCH_ITEM
    }
    if (customFilter !== undefined) {
      return (itemValue: string, keywords?: readonly string[]) => {
        const result = customFilter(itemValue, trimmedSearch, keywords)
        return typeof result === "number" ? result > 0 : Boolean(result)
      }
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
          (strippedCandidate !== candidate ||
            strippedSearch !== trimmedSearch) &&
          collatorFilter.contains(strippedCandidate, strippedSearch)
        ) {
          return true
        }
      }
      return false
    }

    return (itemValue: string, keywords?: readonly string[]) => {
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
    }
  }, [
    collatorFilter,
    customFilter,
    shouldFilter,
    strippedSearch,
    trimmedSearch,
  ])

  const effectiveItems = hasItemsProp ? (items ?? filteredItems) : undefined
  const effectiveFilteredItems = useMemo<
    ResponsiveCommandItems<ItemValue> | undefined
  >(() => {
    if (!hasItemsProp) {
      return undefined
    }
    if (filteredItems !== undefined) {
      return filteredItems
    }
    if (items === undefined) {
      return undefined
    }
    if (!shouldFilter || trimmedSearch.length === 0) {
      return items
    }
    return filterCommandItems(items, matchesItem, itemToStringValue)
  }, [
    filteredItems,
    hasItemsProp,
    itemToStringValue,
    items,
    matchesItem,
    shouldFilter,
    trimmedSearch,
  ])

  const filteredLeafCount = hasItemsProp
    ? countCommandLeafItems(effectiveFilteredItems)
    : undefined
  const itemsEmptyState =
    filteredLeafCount !== undefined ? filteredLeafCount === 0 : undefined

  const prevPageKeyRef = useRef<string>(pageKey)
  useIsomorphicLayoutEffect(() => {
    visibilityStore.markCommitted()
    const pageChanged = prevPageKeyRef.current !== pageKey
    prevPageKeyRef.current = pageKey

    const visibleCount =
      filteredLeafCount !== undefined
        ? filteredLeafCount
        : visibilityStore.getVisibleItemCount()

    if (
      visibleCount > 0 &&
      lastHighlightedIndexRef.current >= 0 &&
      (pageChanged || lastHighlightedIndexRef.current >= visibleCount)
    ) {
      resyncActiveIndexToFirstOption()
    }
  }, [
    customFilter,
    filteredLeafCount,
    nav.search,
    pageKey,
    resyncActiveIndexToFirstOption,
    shouldFilter,
    visibilityStore,
  ])

  useIsomorphicLayoutEffect(() => {
    if (hasItemsProp) {
      return
    }
    return visibilityStore.subscribe(() => {
      const visibleCount = visibilityStore.getVisibleItemCount()
      if (
        visibleCount > 0 &&
        lastHighlightedIndexRef.current >= 0 &&
        lastHighlightedIndexRef.current >= visibleCount
      ) {
        resyncActiveIndexToFirstOption()
      }
    })
  }, [hasItemsProp, resyncActiveIndexToFirstOption, visibilityStore])

  const handleItemHighlighted = useCallback(
    (
      highlightedValue: ItemValue | undefined,
      eventDetails: AutocompleteRootHighlightEventDetails,
    ) => {
      lastHighlightedIndexRef.current = eventDetails.index
      onItemHighlighted?.(highlightedValue, eventDetails)
    },
    [onItemHighlighted],
  )

  const meta = useMemo<ResponsiveCommandMeta>(
    () => ({
      surface,
      isDialog,
      visibilityStore,
      hasItemsProp,
      hasActivePage,
      inputRef: nav.inputRef,
      listRef: nav.listRef,
    }),
    [
      hasActivePage,
      hasItemsProp,
      isDialog,
      nav.inputRef,
      nav.listRef,
      surface,
      visibilityStore,
    ],
  )

  const stableActions = useMemo<ResponsiveCommandStableActions>(
    () => ({
      setSearch,
      resetScroll,
      popPage: onPopPage,
      closeDialog,
    }),
    [closeDialog, onPopPage, resetScroll, setSearch],
  )

  const filterState = useMemo<ResponsiveCommandFilterState>(
    () => ({
      shouldFilter,
      virtualized,
      hasItemsProp,
      hasExternalFilteredItems,
      itemToStringValue: itemToStringValue as
        ((item: unknown) => string) | undefined,
      matchesItem,
    }),
    [
      hasExternalFilteredItems,
      hasItemsProp,
      itemToStringValue,
      matchesItem,
      shouldFilter,
      virtualized,
    ],
  )

  const internalBridge = useMemo<ResponsiveCommandInternalBridge>(
    () => ({
      shouldHighlightItemOnHover: () => highlightItemOnHoverRef.current,
      isProgrammaticHighlightSync: () => isProgrammaticHighlightSyncRef.current,
      registerFilteredItemsConsumer: () => {
        filteredItemsConsumerCountRef.current += 1
        return () => {
          filteredItemsConsumerCountRef.current = Math.max(
            0,
            filteredItemsConsumerCountRef.current - 1,
          )
        }
      },
      hasFilteredItemsConsumer: () => filteredItemsConsumerCountRef.current > 0,
      warnItemsWithStaticChildren,
    }),
    [],
  )

  const contextValue = useMemo<ResponsiveCommandContextValue>(
    () => ({
      state: {
        search: nav.search,
        shouldFilter,
        virtualized,
        isCoarse,
      },
      actions: {
        ...stableActions,
        matchesItem,
      },
      meta,
    }),
    [
      isCoarse,
      matchesItem,
      meta,
      nav.search,
      shouldFilter,
      stableActions,
      virtualized,
    ],
  )

  return (
    <ResponsiveCommandInternalContext value={internalBridge}>
      <ResponsiveCommandMetaContext value={meta}>
        <ResponsiveCommandItemsEmptyContext value={itemsEmptyState}>
          <ResponsiveCommandActionsContext value={stableActions}>
            <ResponsiveCommandFilterContext value={filterState}>
              <ResponsiveCommandContext value={contextValue}>
                <Autocomplete.Root<ItemValue>
                  inline
                  open
                  items={effectiveItems as readonly ItemValue[] | undefined}
                  filteredItems={
                    effectiveFilteredItems as Autocomplete.Root.Props<ItemValue>["filteredItems"]
                  }
                  itemToStringValue={itemToStringValue}
                  autoHighlight={autoHighlight}
                  highlightItemOnHover
                  loopFocus={loopFocus}
                  virtualized={virtualized}
                  disabled={disabled}
                  value={nav.search}
                  onValueChange={nav.handleSearchChange}
                  onItemHighlighted={handleItemHighlighted}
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
          </ResponsiveCommandActionsContext>
        </ResponsiveCommandItemsEmptyContext>
      </ResponsiveCommandMetaContext>
    </ResponsiveCommandInternalContext>
  )
}

/**
 * Embedded `ResponsiveCommand` core built directly on
 * `@base-ui/react/autocomplete` (`<Autocomplete.Root inline open autoHighlight>`)
 * per ADR-0007 — zero `cmdk`, zero `@radix-ui/*`, zero overlay/dialog deps,
 * and fixed `"immediate"` Selection Commit (zero `selection-commit` dependency).
 */
export function ResponsiveCommand<ItemValue = string>({
  value,
  defaultValue = "",
  onValueChange,
  ...bodyProps
}: ResponsiveCommandProps<ItemValue>) {
  const nav = useCommandSearch({
    value,
    defaultValue,
    onValueChange,
  })

  return (
    <ResponsiveCommandBody<ItemValue>
      {...bodyProps}
      nav={nav}
      surface="embedded"
      closeDialog={undefined}
    />
  )
}
