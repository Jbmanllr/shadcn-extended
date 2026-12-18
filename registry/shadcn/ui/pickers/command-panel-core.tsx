"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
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
  type AutocompleteRootHighlightEventDetails,
  type AutocompleteRootProps,
} from "@base-ui/react/autocomplete"
import { cn } from "cn"

import {
  createCancelableChangeDetails,
  useIsomorphicLayoutEffect,
  useRequiredContext,
} from "@/lib/react-utils"
import { subscribeNoop, warnDevOnce } from "@/lib/runtime-primitives"

const PUNCTUATION_RE = /[\p{P}\p{S}]+/gu
const warnedCommandKeys = new Set<string>()

function getFalseServerSnapshot(): boolean {
  return false
}

function hasLabelProp(value: unknown): value is { readonly label: ReactNode } {
  return (
    typeof value === "object" &&
    value !== null &&
    "label" in value &&
    value.label != null
  )
}

function hasValueProp(value: unknown): value is { readonly value: unknown } {
  return typeof value === "object" && value !== null && "value" in value
}

function isLabeledItemGroup<TItem = unknown>(
  entry: unknown,
): entry is { readonly items: readonly TItem[] } {
  return (
    typeof entry === "object" &&
    entry !== null &&
    "items" in entry &&
    Array.isArray(entry.items)
  )
}

const VIRTUALIZED_WITHOUT_ITEMS_WARNING =
  "[shadcn-extended] CommandPanel: `virtualized={true}` requires passing `items` (or `filteredItems`) so Base UI `Autocomplete.Root` can register virtualized indices and keyboard navigation. Pass `items` (and optional `filteredItems` / `itemToStringValue`) alongside `CommandPanelItem index={virtualRow.index}`."

const ITEMS_WITH_STATIC_CHILDREN_WARNING =
  "[shadcn-extended] CommandPanel: Passing `items` alongside static JSX `CommandPanelItem` children without `CommandPanelCollection` (or `useCommandFilteredItems`) bypasses `items`-driven rendering. Wrap item templates in `<CommandPanelCollection>{(item) => ...}</CommandPanelCollection>` or omit `items` for declarative JSX filtering."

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

function stringifyCommandItem<ItemValue>(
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
    Array.isArray(item.keywords)
  ) {
    return item.keywords as readonly string[]
  }
  return undefined
}

interface VisibilityItemRecord {
  readonly groupId: string | null
  readonly visible: boolean
}

interface CommandVisibilityStore {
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
function createCommandVisibilityStore(): CommandVisibilityStore {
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

export type CommandPanelFilter = (
  value: string,
  search: string,
  keywords?: readonly string[],
) => boolean | number

export interface CommandPanelState {
  readonly search: string
  readonly shouldFilter: boolean
  readonly virtualized: boolean
}

export interface CommandPanelActions {
  readonly setSearch: (next: string) => void
  readonly matchesItem: (value: string, keywords?: readonly string[]) => boolean
  readonly resetScroll: () => void
}

export interface CommandPanelMeta {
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

interface FilteredItemsConsumerStore {
  register(): () => void
  subscribe(listener: () => void): () => void
  hasConsumer(): boolean
}

interface CommandPanelInternalBridge {
  readonly visibilityStore: CommandVisibilityStore
  readonly filteredItemsConsumerStore: FilteredItemsConsumerStore
  readonly onListUnmount: (list: HTMLElement) => void
  readonly shouldHighlightItemOnHover: () => boolean
  readonly shouldPreventItemMouseMoveHighlight: () => boolean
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

function useCommandFilter(): CommandPanelFilterState {
  return useRequiredContext(
    CommandPanelFilterContext,
    "CommandPanel sub-components",
    "<CommandPanel>",
  )
}

function useCommandInternal(): CommandPanelInternalBridge {
  return useRequiredContext(
    CommandPanelInternalContext,
    "CommandPanel sub-components",
    "<CommandPanel>",
  )
}

function useCommandIsLoading(): boolean {
  const { visibilityStore } = useCommandInternal()
  return useSyncExternalStore(
    visibilityStore.subscribe,
    visibilityStore.getIsLoading,
    getFalseServerSnapshot,
  )
}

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

export function useCommandFilteredItems<
  ItemValue = unknown,
>(): readonly ItemValue[] {
  const internal = use(CommandPanelInternalContext)
  useIsomorphicLayoutEffect(() => {
    if (internal === null) {
      return
    }
    return internal.filteredItemsConsumerStore.register()
  }, [internal])
  return Autocomplete.useFilteredItems<ItemValue>()
}

export function useCommandIsListEmpty(): boolean {
  const { visibilityStore } = useCommandInternal()
  const itemsEmptyState = use(CommandPanelItemsEmptyContext)
  const storeIsEmpty = useSyncExternalStore(
    itemsEmptyState !== undefined ? subscribeNoop : visibilityStore.subscribe,
    visibilityStore.getIsListEmpty,
    getFalseServerSnapshot,
  )
  return itemsEmptyState !== undefined ? itemsEmptyState : storeIsEmpty
}

export interface CommandListState {
  readonly isEmpty: boolean
  readonly isLoading: boolean
}

export function useCommandListState(): CommandListState {
  const isEmpty = useCommandIsListEmpty()
  const isLoading = useCommandIsLoading()
  return { isEmpty, isLoading }
}

export interface CommandListBinding extends CommandListState {
  readonly listRef: RefObject<HTMLDivElement | null>
  readonly shouldHighlightItemOnHover: () => boolean
}

export function useCommandList(): CommandListBinding {
  const meta = useCommandMeta()
  const internal = useCommandInternal()
  const { isEmpty, isLoading } = useCommandListState()

  useIsomorphicLayoutEffect(() => {
    const list = meta.listRef.current
    if (list) return () => internal.onListUnmount(list)
  }, [internal, meta.listRef])

  return {
    isEmpty,
    isLoading,
    listRef: meta.listRef,
    shouldHighlightItemOnHover: internal.shouldHighlightItemOnHover,
  }
}

export function useCommandLoadingRegistration(): void {
  const { visibilityStore } = useCommandInternal()

  useIsomorphicLayoutEffect(() => {
    return visibilityStore.registerLoading()
  }, [visibilityStore])
}

export function useCommandIsGroupEmpty(groupId: string | null): boolean {
  const meta = useCommandMeta()
  const { visibilityStore } = useCommandInternal()
  const shouldSubscribe = !meta.hasItemsProp && groupId !== null

  return useSyncExternalStore(
    shouldSubscribe ? visibilityStore.subscribe : subscribeNoop,
    () => (shouldSubscribe ? visibilityStore.getIsGroupEmpty(groupId) : false),
    getFalseServerSnapshot,
  )
}

export interface UseCommandItemOptions {
  readonly value: unknown
  readonly keywords?: readonly string[] | undefined
  readonly groupId: string | null
  readonly index?: number | undefined
  readonly forceMount?: boolean | undefined
  readonly isInsideCollection: boolean
}

export interface CommandItemBinding {
  readonly isVisible: boolean
  readonly virtualized: boolean
  readonly shouldPreventMouseMoveHighlight: () => boolean
  readonly shouldHighlightItemOnHover: () => boolean
}

export function useCommandItem({
  value,
  keywords,
  groupId,
  index,
  forceMount = false,
  isInsideCollection,
}: UseCommandItemOptions): CommandItemBinding {
  const filter = useCommandFilter()
  const internal = useCommandInternal()
  const itemId = useId()

  const isStaticItemOutsideCollection =
    filter.hasItemsProp &&
    !filter.hasExternalFilteredItems &&
    !filter.virtualized &&
    !isInsideCollection &&
    index === undefined

  const hasFilteredItemsConsumer = useSyncExternalStore(
    isStaticItemOutsideCollection
      ? internal.filteredItemsConsumerStore.subscribe
      : subscribeNoop,
    internal.filteredItemsConsumerStore.hasConsumer,
    getFalseServerSnapshot,
  )

  useEffect(() => {
    if (
      isStaticItemOutsideCollection &&
      filter.shouldFilter &&
      !hasFilteredItemsConsumer
    ) {
      warnItemsWithStaticChildren()
    }
  }, [
    filter.shouldFilter,
    hasFilteredItemsConsumer,
    isStaticItemOutsideCollection,
  ])

  const needsDeclarativeFilter =
    !filter.hasItemsProp ||
    (isStaticItemOutsideCollection && !hasFilteredItemsConsumer)

  const resolvedKeywords = keywords ?? extractCommandItemKeywords(value)

  const isVisible =
    !needsDeclarativeFilter ||
    forceMount ||
    !filter.shouldFilter ||
    filter.matchesItem(
      stringifyCommandItem(value, filter.itemToStringValue),
      resolvedKeywords,
    )

  useIsomorphicLayoutEffect(() => {
    if (!needsDeclarativeFilter) {
      return
    }
    internal.visibilityStore.setItem(itemId, groupId, isVisible)
  }, [
    needsDeclarativeFilter,
    internal.visibilityStore,
    itemId,
    groupId,
    isVisible,
  ])

  useIsomorphicLayoutEffect(() => {
    if (!needsDeclarativeFilter) {
      return
    }
    return () => {
      internal.visibilityStore.deleteItem(itemId)
    }
  }, [needsDeclarativeFilter, internal.visibilityStore, itemId])

  return {
    isVisible,
    virtualized: filter.virtualized,
    shouldPreventMouseMoveHighlight:
      internal.shouldPreventItemMouseMoveHighlight,
    shouldHighlightItemOnHover: internal.shouldHighlightItemOnHover,
  }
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
   * @default true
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

// Read the same results as Autocomplete.Collection, including external groups.
// Only JSX items register their visibility with the local store.
function CommandPanelResults({
  children,
  hasItemsProp,
  visibilityStore,
  ensureHighlight,
}: {
  readonly children: ReactNode
  readonly hasItemsProp: boolean
  readonly visibilityStore: CommandVisibilityStore
  readonly ensureHighlight: (visibleCount: number) => void
}) {
  const results = Autocomplete.useFilteredItems()
  const count = hasItemsProp ? countCommandLeafItems(results) : undefined

  useIsomorphicLayoutEffect(() => {
    visibilityStore.markCommitted()
    if (count !== undefined) {
      ensureHighlight(count)
      return
    }
    const sync = () => ensureHighlight(visibilityStore.getVisibleItemCount())
    sync()
    return visibilityStore.subscribe(sync)
  }, [count, ensureHighlight, visibilityStore])

  return (
    <CommandPanelItemsEmptyContext
      value={count === undefined ? undefined : count === 0}
    >
      {children}
    </CommandPanelItemsEmptyContext>
  )
}

function createFilteredItemsConsumerStore(): FilteredItemsConsumerStore {
  let count = 0
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }
  return {
    register() {
      const prevHasConsumer = count > 0
      count += 1
      if (!prevHasConsumer) {
        notify()
      }
      return () => {
        count = Math.max(0, count - 1)
        if (count === 0) {
          notify()
        }
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    hasConsumer: () => count > 0,
  }
}

function useCommandPanelFilter<ItemValue>({
  search,
  shouldFilter,
  customFilter,
  locale,
  itemToStringValue,
}: {
  readonly search: string
  readonly shouldFilter: boolean
  readonly customFilter: CommandPanelFilter | undefined
  readonly locale: Intl.LocalesArgument | undefined
  readonly itemToStringValue: ((item: ItemValue) => string) | undefined
}) {
  const collatorFilter = Autocomplete.useFilter({
    locale,
    sensitivity: "base",
    ignorePunctuation: true,
  })

  const trimmedSearch = search.trim()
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

  const filterCollection = useCallback(
    (item: ItemValue) =>
      matchesItem(
        stringifyCommandItem(item, itemToStringValue),
        extractCommandItemKeywords(item),
      ),
    [itemToStringValue, matchesItem],
  )

  return { matchesItem, filterCollection }
}

function useCommandPanelHighlightSync<ItemValue>({
  listRef,
  onItemHighlighted,
}: {
  readonly listRef: RefObject<HTMLDivElement | null>
  readonly onItemHighlighted:
    AutocompleteRootProps<ItemValue>["onItemHighlighted"] | undefined
}) {
  const lastHighlightedIndexRef = useRef<number>(-1)
  const isProgrammaticHighlightSyncRef = useRef<boolean>(false)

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

  const ensureHighlight = useCallback(
    (visibleCount: number) => {
      if (visibleCount === 0 || lastHighlightedIndexRef.current < visibleCount)
        return
      const firstOption = listRef.current?.querySelector<HTMLElement>(
        '[role="option"]:not([aria-disabled="true"]):not([data-disabled])',
      )
      if (firstOption?.isConnected) syncHighlight(firstOption)
    },
    [listRef, syncHighlight],
  )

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

  const isProgrammaticHighlightSync = useCallback(
    () => isProgrammaticHighlightSyncRef.current,
    [],
  )

  return {
    ensureHighlight,
    onListUnmount,
    handleItemHighlighted,
    isProgrammaticHighlightSync,
  }
}

/**
 * Embedded `CommandPanel` core built directly on
 * `@base-ui/react/autocomplete` (`<Autocomplete.Root inline open autoHighlight>`)
 * per ADR-0007 — zero `cmdk`, zero `@radix-ui/*`, zero overlay/dialog deps,
 * and fixed `"immediate"` Selection Commit (zero `selection-commit` dependency).
 */
export function CommandPanel<ItemValue = string>({
  value: valueProp,
  defaultValue = "",
  onValueChange,
  items,
  filteredItems,
  itemToStringValue,
  filter: customFilter,
  shouldFilter = true,
  virtualized = false,
  autoHighlight = true,
  highlightItemOnHover = true,
  loopFocus = true,
  locale,
  disabled = false,
  onItemHighlighted,
  className,
  children,
  ...divProps
}: CommandPanelProps<ItemValue>) {
  const isSearchControlled = valueProp !== undefined
  const [internalSearch, setInternalSearch] = useState<string>(defaultValue)
  const search = isSearchControlled ? valueProp : internalSearch

  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<string>(search)
  const onValueChangeRef = useRef(onValueChange)
  const highlightItemOnHoverRef = useRef<boolean>(highlightItemOnHover)

  const [visibilityStore] = useState(createCommandVisibilityStore)
  const [filteredItemsConsumerStore] = useState(
    createFilteredItemsConsumerStore,
  )

  const hasItemsProp = items !== undefined || filteredItems !== undefined
  const hasExternalFilteredItems = filteredItems !== undefined

  useIsomorphicLayoutEffect(() => {
    searchRef.current = search
    onValueChangeRef.current = onValueChange
  }, [onValueChange, search])

  useIsomorphicLayoutEffect(() => {
    highlightItemOnHoverRef.current = highlightItemOnHover
  }, [highlightItemOnHover])

  useEffect(() => {
    if (virtualized && !hasItemsProp) {
      warnDevOnce(
        warnedCommandKeys,
        "virtualized-without-items",
        VIRTUALIZED_WITHOUT_ITEMS_WARNING,
      )
    }
  }, [hasItemsProp, virtualized])

  const resetScroll = useCallback(() => {
    resetCommandListScroll(listRef.current)
  }, [])

  const setSearch = useCallback(
    (next: string) => {
      if (next === searchRef.current) {
        return
      }
      const eventDetails = createCancelableChangeDetails({
        reason: "none",
        event: new Event("command-search-reset"),
        trigger: undefined,
      })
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

  const {
    ensureHighlight,
    onListUnmount,
    handleItemHighlighted,
    isProgrammaticHighlightSync,
  } = useCommandPanelHighlightSync({
    listRef,
    onItemHighlighted,
  })

  const { matchesItem, filterCollection } = useCommandPanelFilter({
    search,
    shouldFilter,
    customFilter,
    locale,
    itemToStringValue,
  })

  const meta = useMemo<CommandPanelMeta>(
    () => ({
      hasItemsProp,
      inputRef,
      listRef,
    }),
    [hasItemsProp],
  )

  const stableActions = useMemo<CommandPanelStableActions>(
    () => ({
      setSearch,
      resetScroll,
    }),
    [resetScroll, setSearch],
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

  const shouldHighlightItemOnHover = useCallback(
    () => highlightItemOnHoverRef.current,
    [],
  )

  const shouldPreventItemMouseMoveHighlight = useCallback(
    () => !highlightItemOnHoverRef.current && !isProgrammaticHighlightSync(),
    [isProgrammaticHighlightSync],
  )

  const internalBridge = useMemo<CommandPanelInternalBridge>(
    () => ({
      visibilityStore,
      filteredItemsConsumerStore,
      onListUnmount,
      shouldHighlightItemOnHover,
      shouldPreventItemMouseMoveHighlight,
    }),
    [
      filteredItemsConsumerStore,
      onListUnmount,
      shouldHighlightItemOnHover,
      shouldPreventItemMouseMoveHighlight,
      visibilityStore,
    ],
  )

  const contextValue = useMemo<CommandPanelContextValue>(
    () => ({
      state: {
        search,
        shouldFilter,
        virtualized,
      },
      actions: {
        ...stableActions,
        matchesItem,
      },
      meta,
    }),
    [matchesItem, meta, search, shouldFilter, stableActions, virtualized],
  )

  return (
    <CommandPanelInternalContext value={internalBridge}>
      <CommandPanelMetaContext value={meta}>
        <CommandPanelActionsContext value={stableActions}>
          <CommandPanelFilterContext value={filterState}>
            <CommandPanelContext value={contextValue}>
              <Autocomplete.Root<ItemValue>
                inline
                open
                items={
                  (items ?? filteredItems) as readonly ItemValue[] | undefined
                }
                filteredItems={
                  filteredItems as AutocompleteRootProps<ItemValue>["filteredItems"]
                }
                itemToStringValue={itemToStringValue}
                autoHighlight={autoHighlight}
                highlightItemOnHover
                loopFocus={loopFocus}
                virtualized={virtualized}
                disabled={disabled}
                value={search}
                onValueChange={handleSearchChange}
                onItemHighlighted={handleItemHighlighted}
                filter={shouldFilter ? filterCollection : null}
              >
                <CommandPanelResults
                  hasItemsProp={hasItemsProp}
                  visibilityStore={visibilityStore}
                  ensureHighlight={ensureHighlight}
                >
                  <div
                    data-slot="command-panel"
                    data-disabled={disabled ? "" : undefined}
                    data-virtualized={virtualized ? "" : undefined}
                    className={cn(
                      "flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-(--command-inset,var(--radius-xl)) bg-(color:--command-background,var(--popover)) p-(--command-inset,--spacing(1)) text-popover-foreground",
                      "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--command-inset:0px]",
                      "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--command-background:transparent]",
                      "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--command-target:2.75rem]",
                      className,
                    )}
                    {...divProps}
                  >
                    {children}
                  </div>
                </CommandPanelResults>
              </Autocomplete.Root>
            </CommandPanelContext>
          </CommandPanelFilterContext>
        </CommandPanelActionsContext>
      </CommandPanelMetaContext>
    </CommandPanelInternalContext>
  )
}
