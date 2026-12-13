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
  "[systheme] CommandPanel: `virtualized={true}` requires passing `items` (or `filteredItems`) so Base UI `Autocomplete.Root` can register virtualized indices and keyboard navigation. Pass `items` (and optional `filteredItems` / `itemToStringValue`) alongside `CommandPanelItem index={virtualRow.index}`."

const ITEMS_WITH_STATIC_CHILDREN_WARNING =
  "[systheme] CommandPanel: Passing `items` alongside static JSX `CommandPanelItem` children without `CommandPanelCollection` (or `useCommandFilteredItems`) bypasses `items`-driven rendering. Wrap item templates in `<CommandPanelCollection>{(item) => ...}</CommandPanelCollection>` or omit `items` for declarative JSX filtering."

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

export interface CommandPanelItemGroup<ItemValue = string> {
  readonly value?: unknown
  readonly items: readonly ItemValue[]
}

export type CommandPanelItems<ItemValue = string> =
  readonly ItemValue[] | readonly CommandPanelItemGroup<ItemValue>[]

function isGroupedCommandItems<ItemValue>(
  items: CommandPanelItems<ItemValue> | undefined,
): items is readonly CommandPanelItemGroup<ItemValue>[] {
  return items !== undefined && items.length > 0 && isLabeledItemGroup(items[0])
}

function countCommandLeafItems<ItemValue>(
  items: CommandPanelItems<ItemValue> | undefined,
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

export function extractCommandItemKeywords(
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
  items: CommandPanelItems<ItemValue>,
  matchesItem: (value: string, keywords?: readonly string[]) => boolean,
  itemToStringValue?: ((item: ItemValue) => string) | undefined,
): CommandPanelItems<ItemValue> {
  if (isGroupedCommandItems(items)) {
    const groups: CommandPanelItemGroup<ItemValue>[] = []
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
 * `CommandPanel` children via `useSyncExternalStore` (zero DOM mutation,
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

export type CommandPanelSurface = "embedded" | "dialog" | "drawer" | "sheet"

export type CommandPanelFilter = (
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

export interface CommandPanelState {
  readonly search: string
  readonly shouldFilter: boolean
  readonly virtualized: boolean
  readonly isCoarse: boolean
}

export interface CommandPanelActions {
  readonly setSearch: (next: string) => void
  readonly matchesItem: (value: string, keywords?: readonly string[]) => boolean
  readonly resetScroll: () => void
  readonly closeDialog: (() => void) | undefined
}

export interface CommandPanelMeta {
  readonly surface: CommandPanelSurface
  readonly isDialog: boolean
  readonly visibilityStore: CommandVisibilityStore
  readonly hasItemsProp: boolean
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly listRef: RefObject<HTMLDivElement | null>
}

export interface CommandPanelContextValue {
  readonly state: CommandPanelState
  readonly actions: CommandPanelActions
  readonly meta: CommandPanelMeta
}

export type CommandPanelStableActions = Omit<CommandPanelActions, "matchesItem">

interface CommandPanelFilterState {
  readonly shouldFilter: boolean
  readonly virtualized: boolean
  readonly hasItemsProp: boolean
  readonly hasExternalFilteredItems: boolean
  readonly itemToStringValue: ((item: unknown) => string) | undefined
  readonly matchesItem: (value: string, keywords?: readonly string[]) => boolean
}

export interface CommandPanelInternalBridge {
  readonly onListUnmount: (list: HTMLElement) => void
  readonly shouldHighlightItemOnHover: () => boolean
  readonly isProgrammaticHighlightSync: () => boolean
  readonly registerFilteredItemsConsumer: () => () => void
  readonly subscribeFilteredItemsConsumer: (listener: () => void) => () => void
  readonly hasFilteredItemsConsumer: () => boolean
  readonly warnItemsWithStaticChildren: () => void
}

const CommandPanelContext = createContext<CommandPanelContextValue | null>(null)

const CommandPanelMetaContext = createContext<CommandPanelMeta | null>(null)

const CommandPanelActionsContext =
  createContext<CommandPanelStableActions | null>(null)

const CommandPanelFilterContext = createContext<CommandPanelFilterState | null>(
  null,
)

const CommandPanelItemsEmptyContext = createContext<boolean | undefined>(
  undefined,
)

const CommandPanelInternalContext =
  createContext<CommandPanelInternalBridge | null>(null)

export function useCommandPanel(): CommandPanelContextValue {
  return useRequiredContext(
    CommandPanelContext,
    "CommandPanel sub-components",
    "<CommandPanel>",
  )
}

export function useCommandMeta(): CommandPanelMeta {
  return useRequiredContext(
    CommandPanelMetaContext,
    "CommandPanel sub-components",
    "<CommandPanel>",
  )
}

export function useCommandActions(): CommandPanelStableActions {
  return useRequiredContext(
    CommandPanelActionsContext,
    "CommandPanel sub-components",
    "<CommandPanel>",
  )
}

export function useCommandFilter(): CommandPanelFilterState {
  return useRequiredContext(
    CommandPanelFilterContext,
    "CommandPanel sub-components",
    "<CommandPanel>",
  )
}

export function useCommandItemsEmptyState(): boolean | undefined {
  return use(CommandPanelItemsEmptyContext)
}

export function useCommandInternal(): CommandPanelInternalBridge {
  return useRequiredContext(
    CommandPanelInternalContext,
    "CommandPanel sub-components",
    "<CommandPanel>",
  )
}

export function useOptionalCommandInternal(): CommandPanelInternalBridge | null {
  return use(CommandPanelInternalContext)
}

export interface CommandPanelProps<ItemValue = string> extends Omit<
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
  readonly items?: CommandPanelItems<ItemValue> | undefined
  /**
   * Optional externally filtered item collection (flat or grouped) forwarded
   * to Base UI `Autocomplete.Root` for async/server-filtered or virtualized lists.
   */
  readonly filteredItems?: CommandPanelItems<ItemValue> | undefined
  /**
   * Converts object `items` entries to their searchable string representation.
   */
  readonly itemToStringValue?: ((item: ItemValue) => string) | undefined
  /**
   * Custom filter predicate overriding default accent- and
   * punctuation-insensitive `Intl.Collator` matching. Return `true` or `> 0`
   * to keep an item visible.
   */
  readonly filter?: CommandPanelFilter | undefined
  /**
   * Whether `CommandPanel` filters declarative or `items`-backed entries
   * client-side. Set to `false` for async/server-filtered or externally
   * filtered lists.
   * @default true
   */
  readonly shouldFilter?: boolean | undefined
  /**
   * Enables Base UI virtualization mode and disables `[content-visibility:auto]`
   * on `CommandPanelItem` so external virtualizers (e.g.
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
   * Defaults to `true` on standalone `CommandPanel` and `!isCoarse`
   * inside modal command overlays.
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

export interface CommandPanelBodyProps<ItemValue = string> extends Omit<
  CommandPanelProps<ItemValue>,
  "value" | "defaultValue" | "onValueChange"
> {
  readonly nav: CommandSearchSlice
  readonly surface: CommandPanelSurface
  readonly isCoarse?: boolean | undefined
  readonly closeDialog: (() => void) | undefined
}

export function CommandPanelBody<ItemValue = string>({
  nav,
  surface,
  isCoarse = false,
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
}: CommandPanelBodyProps<ItemValue>) {
  const [visibilityStore] = useState(createCommandVisibilityStore)
  const lastHighlightedIndexRef = useRef<number>(-1)
  const resolvedHighlightItemOnHover = highlightItemOnHoverProp ?? !isCoarse
  const highlightItemOnHoverRef = useRef<boolean>(resolvedHighlightItemOnHover)
  const isProgrammaticHighlightSyncRef = useRef<boolean>(false)
  const filteredItemsConsumerCountRef = useRef<number>(0)
  const filteredItemsConsumerListenersRef = useRef<Set<() => void>>(new Set())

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

  // Keep the visual highlight, active descendant and Base UI keyboard
  // navigation on the same option.
  const syncHighlight = useCallback((option: HTMLElement) => {
    isProgrammaticHighlightSyncRef.current = true
    try {
      option.dispatchEvent(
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
  }, [])

  const resyncActiveIndexToFirstOption = useCallback(() => {
    const firstOption = listRef.current?.querySelector<HTMLElement>(
      '[role="option"]:not([aria-disabled="true"]):not([data-disabled])',
    )
    if (firstOption?.isConnected) syncHighlight(firstOption)
  }, [listRef, syncHighlight])

  const onListUnmount = useCallback(
    (list: HTMLElement) => {
      // When just the host changes, Base UI unregisters every option before
      // registering the replacement list. Restore only a matching command,
      // never a new result at the same index or a later reopening.
      const active = list.querySelector('[role="option"][data-highlighted]')
      if (!active?.id) return
      const { id, textContent } = active
      queueMicrotask(() => {
        const next = listRef.current
        if (next === list || !next?.closest("[data-adaptive-swapped]")) return
        const option = next.ownerDocument.getElementById(id)
        if (
          option &&
          next.contains(option) &&
          option.textContent === textContent &&
          !option.matches('[aria-disabled="true"], [data-disabled]')
        ) {
          syncHighlight(option)
        }
      })
    },
    [listRef, syncHighlight],
  )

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
    CommandPanelItems<ItemValue> | undefined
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

  useIsomorphicLayoutEffect(() => {
    visibilityStore.markCommitted()

    const visibleCount =
      filteredLeafCount !== undefined
        ? filteredLeafCount
        : visibilityStore.getVisibleItemCount()

    if (
      visibleCount > 0 &&
      lastHighlightedIndexRef.current >= 0 &&
      lastHighlightedIndexRef.current >= visibleCount
    ) {
      resyncActiveIndexToFirstOption()
    }
  }, [
    customFilter,
    filteredLeafCount,
    nav.search,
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

  const meta = useMemo<CommandPanelMeta>(
    () => ({
      surface,
      isDialog,
      visibilityStore,
      hasItemsProp,
      inputRef: nav.inputRef,
      listRef: nav.listRef,
    }),
    [
      hasItemsProp,
      isDialog,
      nav.inputRef,
      nav.listRef,
      surface,
      visibilityStore,
    ],
  )

  const stableActions = useMemo<CommandPanelStableActions>(
    () => ({
      setSearch,
      resetScroll,
      closeDialog,
    }),
    [closeDialog, resetScroll, setSearch],
  )

  const filterState = useMemo<CommandPanelFilterState>(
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

  const internalBridge = useMemo<CommandPanelInternalBridge>(
    () => ({
      onListUnmount,
      shouldHighlightItemOnHover: () => highlightItemOnHoverRef.current,
      isProgrammaticHighlightSync: () => isProgrammaticHighlightSyncRef.current,
      registerFilteredItemsConsumer: () => {
        const prevHasConsumer = filteredItemsConsumerCountRef.current > 0
        filteredItemsConsumerCountRef.current += 1
        if (!prevHasConsumer) {
          for (const listener of [
            ...filteredItemsConsumerListenersRef.current,
          ]) {
            if (filteredItemsConsumerListenersRef.current.has(listener)) {
              listener()
            }
          }
        }
        return () => {
          filteredItemsConsumerCountRef.current = Math.max(
            0,
            filteredItemsConsumerCountRef.current - 1,
          )
          if (filteredItemsConsumerCountRef.current === 0) {
            for (const listener of [
              ...filteredItemsConsumerListenersRef.current,
            ]) {
              if (filteredItemsConsumerListenersRef.current.has(listener)) {
                listener()
              }
            }
          }
        }
      },
      subscribeFilteredItemsConsumer: (listener: () => void) => {
        filteredItemsConsumerListenersRef.current.add(listener)
        return () => {
          filteredItemsConsumerListenersRef.current.delete(listener)
        }
      },
      hasFilteredItemsConsumer: () => filteredItemsConsumerCountRef.current > 0,
      warnItemsWithStaticChildren,
    }),
    [onListUnmount],
  )

  const contextValue = useMemo<CommandPanelContextValue>(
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
    <CommandPanelInternalContext value={internalBridge}>
      <CommandPanelMetaContext value={meta}>
        <CommandPanelItemsEmptyContext value={itemsEmptyState}>
          <CommandPanelActionsContext value={stableActions}>
            <CommandPanelFilterContext value={filterState}>
              <CommandPanelContext value={contextValue}>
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
                    data-slot="command-panel"
                    data-surface={surface}
                    data-disabled={disabled ? "" : undefined}
                    data-virtualized={virtualized ? "" : undefined}
                    className={cn(
                      "flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-(color:--command-background,var(--popover)) p-(--command-inset,--spacing(1)) text-popover-foreground",
                      !isDialog && "rounded-(--command-inset,var(--radius-xl))",
                      "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--command-inset:0px]",
                      "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--command-background:transparent]",
                      "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--command-target:2.75rem]",
                      className,
                    )}
                    {...divProps}
                  >
                    {children}
                  </div>
                </Autocomplete.Root>
              </CommandPanelContext>
            </CommandPanelFilterContext>
          </CommandPanelActionsContext>
        </CommandPanelItemsEmptyContext>
      </CommandPanelMetaContext>
    </CommandPanelInternalContext>
  )
}

/**
 * Embedded `CommandPanel` core built directly on
 * `@base-ui/react/autocomplete` (`<Autocomplete.Root inline open autoHighlight>`)
 * per ADR-0007 — zero `cmdk`, zero `@radix-ui/*`, zero overlay/dialog deps,
 * and fixed `"immediate"` Selection Commit (zero `selection-commit` dependency).
 */
export function CommandPanel<ItemValue = string>({
  value,
  defaultValue = "",
  onValueChange,
  ...bodyProps
}: CommandPanelProps<ItemValue>) {
  const nav = useCommandSearch({
    value,
    defaultValue,
    onValueChange,
  })

  return (
    <CommandPanelBody<ItemValue>
      {...bodyProps}
      nav={nav}
      surface="embedded"
      closeDialog={undefined}
    />
  )
}
