import type { ReactNode, RefObject } from "react"

import {
  createListenerSet,
  EMPTY_STRING_VALUES,
  type FacetedFilterSelectionLimitEvent,
  type FacetedFilterSelectionMode,
} from "@/components/ui/shadcn-extended/faceted-filter-selection"
import {
  isGroupedFacetItems,
  type FacetGroup,
  type FacetHighlightDetails,
  type FacetHighlightReason,
  type FacetInputChangeDetails,
  type FacetInputChangeReason,
  type FacetItemCollection,
  type FacetOption,
  type FacetVirtualModel,
} from "@/lib/facet-items"

export type FacetedFilterSelectedOrder =
  "natural" | "pinned-on-open" | "pinned-unmatched"

export type FacetedFilterSurfaceKind = "popover" | "inline"

export type FacetedFilterVirtualScrollAlign =
  "auto" | "start" | "center" | "end"

export interface FacetedFilterPublicState {
  readonly selectionMode: FacetedFilterSelectionMode
  readonly surface: FacetedFilterSurfaceKind
  readonly open: boolean
  readonly disabled: boolean
  readonly virtualized: boolean
  readonly values: readonly string[]
  readonly committedValues: readonly string[]
  readonly count: number
  readonly isEmpty: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly inputValue: string
  readonly isLoading: boolean
  readonly isInitialLoading: boolean
  readonly isRefetching: boolean
  readonly hasError: boolean
  readonly error: unknown
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly hasMore: boolean
  readonly isIncomplete: boolean
  readonly isLoadingMore: boolean
  readonly loadMoreError: unknown
  readonly hasLoadMoreError: boolean
  readonly totalCount: number | undefined
  readonly ariaSetSize: number | undefined
  readonly title: ReactNode | undefined
  readonly icon: ReactNode | undefined
}

export interface FacetedFilterPublicActions {
  readonly select: (nextValues: readonly string[]) => void
  readonly toggle: (value: string) => void
  readonly clear: () => void
  readonly reset: () => void
  readonly setInputValue: (
    nextQuery: string,
    reason?: FacetInputChangeReason,
  ) => void
  readonly clearInput: () => void
  readonly retry: () => void
  readonly loadMore: () => void
  readonly retryLoadMore: () => void
  readonly close: () => void
}

export interface FacetedFilterPublicMeta {
  readonly collection: FacetItemCollection<FacetOption<string>, string> | null
  readonly resolveItem: (value: string) => FacetOption<string> | undefined
  readonly resolveLabel: (value: string) => string
  readonly scrollContainerRef: RefObject<HTMLDivElement | null>
  readonly getScrollElement: () => HTMLDivElement | null
}

export interface FacetedFilterContextValue {
  readonly state: FacetedFilterPublicState
  readonly actions: FacetedFilterPublicActions
  readonly meta: FacetedFilterPublicMeta
}

const SELECTED_SYNTHETIC_GROUP_VALUE = "__selected__"

export function mapBaseInputReason(reason: string): FacetInputChangeReason {
  switch (reason) {
    case "input-change":
      return "input-change"
    case "clear-press":
    case "input-clear":
      return "clear-button"
    case "escape-key":
      return "escape"
    default:
      return "none"
  }
}

export function mapBaseHighlightReason(reason: string): FacetHighlightReason {
  if (reason === "keyboard" || reason === "pointer") {
    return reason
  }
  return "none"
}

type FacetDataList =
  readonly FacetOption<string>[] | readonly FacetGroup<FacetOption<string>>[]

function hasOptionMetadataChanged(
  prev: FacetOption<string> | undefined,
  next: FacetOption<string>,
): boolean {
  return (
    prev === undefined ||
    prev.label !== next.label ||
    prev.icon !== next.icon ||
    prev.count !== next.count ||
    prev.disabled !== next.disabled
  )
}

type OrderedFacetDataResult =
  | {
      readonly data: readonly FacetGroup<FacetOption<string>>[]
      readonly isGrouped: true
      readonly pinnedOutOfWindowCount: number
      readonly leafCount: number
    }
  | {
      readonly data: readonly FacetOption<string>[]
      readonly isGrouped: false
      readonly pinnedOutOfWindowCount: number
      readonly leafCount: number
    }

function toNaturalOrderedFacetData(
  collection: FacetItemCollection<FacetOption<string>, string>,
): OrderedFacetDataResult {
  const leafCount = collection.items.length
  return collection.isGrouped
    ? {
        data: collection.groups,
        isGrouped: true,
        pinnedOutOfWindowCount: 0,
        leafCount,
      }
    : {
        data: collection.items,
        isGrouped: false,
        pinnedOutOfWindowCount: 0,
        leafCount,
      }
}

function collectUnmatchedOptions(
  collection: FacetItemCollection<FacetOption<string>, string>,
  values: readonly string[],
  resolveOptionForValue: (value: string) => FacetOption<string>,
): FacetOption<string>[] {
  const unmatched: FacetOption<string>[] = []
  for (const val of values) {
    if (!collection.has(val)) {
      unmatched.push(resolveOptionForValue(val))
    }
  }
  return unmatched
}

function partitionByPinned(
  items: readonly FacetOption<string>[],
  pinnedSet: ReadonlySet<string>,
): readonly FacetOption<string>[] {
  const pinned: FacetOption<string>[] = []
  const unpinned: FacetOption<string>[] = []
  for (const item of items) {
    ;(pinnedSet.has(item.value) ? pinned : unpinned).push(item)
  }
  return pinned.length > 0 ? [...pinned, ...unpinned] : items
}

function buildOrderedFacetData(
  collection: FacetItemCollection<FacetOption<string>, string> | null,
  selectedOrder: FacetedFilterSelectedOrder,
  pinnedSnapshot: readonly string[],
  draftValues: readonly string[],
  isEmptyQuery: boolean,
  selectedGroupLabel: ReactNode,
  resolveOptionForValue: (value: string) => FacetOption<string>,
): OrderedFacetDataResult {
  if (collection === null) {
    if (isEmptyQuery && selectedOrder !== "natural") {
      const sourceValues =
        selectedOrder === "pinned-on-open" ? pinnedSnapshot : draftValues
      if (sourceValues.length > 0) {
        const syntheticItems = sourceValues.map(resolveOptionForValue)
        return {
          data: syntheticItems,
          isGrouped: false,
          pinnedOutOfWindowCount: syntheticItems.length,
          leafCount: syntheticItems.length,
        }
      }
    }
    return {
      data: EMPTY_FACET_OPTIONS,
      isGrouped: false,
      pinnedOutOfWindowCount: 0,
      leafCount: 0,
    }
  }

  if (selectedOrder === "natural") {
    return toNaturalOrderedFacetData(collection)
  }

  const syntheticGroup = (
    items: readonly FacetOption<string>[],
  ): FacetGroup<FacetOption<string>> => ({
    value: SELECTED_SYNTHETIC_GROUP_VALUE,
    label: selectedGroupLabel,
    items,
  })

  if (selectedOrder === "pinned-unmatched") {
    if (!isEmptyQuery || draftValues.length === 0) {
      return toNaturalOrderedFacetData(collection)
    }
    const unmatched = collectUnmatchedOptions(
      collection,
      draftValues,
      resolveOptionForValue,
    )
    if (unmatched.length === 0) {
      return toNaturalOrderedFacetData(collection)
    }
    const leafCount = collection.items.length + unmatched.length
    return collection.isGrouped
      ? {
          data: [syntheticGroup(unmatched), ...collection.groups],
          isGrouped: true,
          pinnedOutOfWindowCount: unmatched.length,
          leafCount,
        }
      : {
          data: [...unmatched, ...collection.items],
          isGrouped: false,
          pinnedOutOfWindowCount: unmatched.length,
          leafCount,
        }
  }

  if (pinnedSnapshot.length === 0) {
    return toNaturalOrderedFacetData(collection)
  }

  const pinnedSet = new Set(pinnedSnapshot)
  const unmatchedPinned = isEmptyQuery
    ? collectUnmatchedOptions(collection, pinnedSnapshot, resolveOptionForValue)
    : EMPTY_FACET_OPTIONS
  const leafCount = collection.items.length + unmatchedPinned.length

  if (collection.isGrouped) {
    const reorderedGroups: FacetGroup<FacetOption<string>>[] =
      unmatchedPinned.length > 0 ? [syntheticGroup(unmatchedPinned)] : []
    for (const group of collection.groups) {
      reorderedGroups.push({
        value: group.value,
        label: group.label,
        items: partitionByPinned(group.items, pinnedSet),
      })
    }
    return {
      data: reorderedGroups,
      isGrouped: true,
      pinnedOutOfWindowCount: unmatchedPinned.length,
      leafCount,
    }
  }

  const orderedItems = partitionByPinned(collection.items, pinnedSet)
  return {
    data:
      unmatchedPinned.length > 0
        ? [...unmatchedPinned, ...orderedItems]
        : orderedItems,
    isGrouped: false,
    pinnedOutOfWindowCount: unmatchedPinned.length,
    leafCount,
  }
}

export function countFacetLeafItems(
  items: readonly (FacetOption<string> | FacetGroup<FacetOption<string>>)[],
): number {
  if (items.length === 0) {
    return 0
  }
  if (isGroupedFacetItems(items)) {
    let total = 0
    for (const group of items) {
      total += group.items.length
    }
    return total
  }
  return items.length
}

/**
 * Computes the canonical `aria-setsize` value for virtualized or paginated
 * facet options:
 * - `undefined` when neither `virtualized` nor `hasMore` is active.
 * - `Math.max(leafCount, totalCount + pinnedOutOfWindowCount)` when a valid
 *   server `totalCount` is known (preserving `1 <= posinset <= setsize`).
 * - `-1` when `hasMore` is true and `totalCount` is unknown.
 * - `leafCount` for complete virtualized lists.
 */
export function computeFacetAriaSetSize(params: {
  readonly virtualized: boolean
  readonly hasMore: boolean
  readonly leafCount: number
  readonly totalCount: number | undefined
  readonly pinnedOutOfWindowCount: number
}): number | undefined {
  const {
    virtualized,
    hasMore,
    leafCount,
    totalCount,
    pinnedOutOfWindowCount,
  } = params
  if (!virtualized && !hasMore) {
    return undefined
  }
  if (
    totalCount !== undefined &&
    Number.isFinite(totalCount) &&
    totalCount >= 0
  ) {
    return Math.max(
      leafCount,
      Math.floor(totalCount) + Math.max(0, pinnedOutOfWindowCount),
    )
  }
  if (hasMore) {
    return -1
  }
  return leafCount
}

export function extractFacetLeafItems<TItem extends FacetOption<string>>(
  model: FacetVirtualModel<TItem> | undefined,
  filtered:
    | readonly TItem[]
    | readonly FacetGroup<TItem>[]
    | readonly (TItem | FacetGroup<TItem>)[],
): readonly TItem[] {
  if (model !== undefined) {
    const leaves: TItem[] = []
    for (const row of model.rows) {
      if (row.kind === "item") {
        leaves.push(row.item)
      }
    }
    return leaves
  }
  if (isGroupedFacetItems(filtered)) {
    const leaves: TItem[] = []
    for (const group of filtered) {
      for (const item of group.items) {
        leaves.push(item)
      }
    }
    return leaves
  }
  return filtered as readonly TItem[]
}

export interface FacetedFilterSharedProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  /** Display title used on the default trigger button and accessible popup/region name. */
  readonly title?: ReactNode | undefined
  /** Optional decorative icon rendered on the default trigger button. */
  readonly icon?: ReactNode | undefined
  /** Pre-indexed `createFacetItems(...)` collection or raw flat/grouped array of options. */
  readonly items?:
    | readonly TItem[]
    | readonly FacetGroup<TItem>[]
    | FacetItemCollection<TItem, string>
    | undefined
  /** Custom filter predicate or `null` to disable client-side filtering for controlled async search. */
  readonly filter?: null | ((item: TItem, query: string) => boolean) | undefined
  readonly inputValue?: string | undefined
  readonly defaultInputValue?: string | undefined
  readonly onInputValueChange?:
    ((value: string, details: FacetInputChangeDetails) => void) | undefined
  readonly locale?: Intl.LocalesArgument | undefined
  readonly disabled?: boolean | undefined
  readonly isLoading?: boolean | undefined
  readonly error?: unknown
  readonly onRetry?: (() => void) | undefined
  /** Known option metadata for selected values that may fall outside the current async window. */
  readonly selectedOptions?: readonly FacetOption<string>[] | undefined
  /** Fallback O(1)/lazy option lookup for out-of-window selected values. */
  readonly resolveOption?:
    ((value: string) => FacetOption<string> | undefined) | undefined
  /** Fallback string formatter for out-of-window selected values. */
  readonly formatSelectedLabel?: ((value: string) => string) | undefined
  /** Ordering mode for selected items (`"natural"`, `"pinned-on-open"`, or `"pinned-unmatched"`). */
  readonly selectedOrder?: FacetedFilterSelectedOrder | undefined
  /** Heading for the synthetic pinned group when `selectedOrder` pins out-of-window items on grouped sources. */
  readonly selectedGroupLabel?: ReactNode | undefined
  readonly onSelectionLimit?:
    ((event: FacetedFilterSelectionLimitEvent) => void) | undefined
  readonly formatSelectionLimit?:
    ((event: FacetedFilterSelectionLimitEvent) => string) | undefined
  /** Disables `content-visibility: auto` on items when using an external virtualizer. */
  readonly virtualized?: boolean | undefined
  /** Enables pointer hover highlighting (default `true`; pass `false` on coarse touch inputs). */
  readonly highlightItemOnHover?: boolean | undefined
  readonly onItemHighlighted?:
    | ((value: string | undefined, details: FacetHighlightDetails) => void)
    | undefined
  readonly totalCount?: number | undefined
  readonly hasMore?: boolean | undefined
  readonly isLoadingMore?: boolean | undefined
  readonly loadMoreError?: unknown
  readonly onLoadMore?: (() => void) | undefined
  readonly onRetryLoadMore?: (() => void) | undefined
  readonly children?: ReactNode | undefined
}

export interface FacetedFilterTitleRegistryStore {
  readonly registerTitle: (id?: string) => () => void
  readonly subscribe: (listener: () => void) => () => void
  readonly getHasTitle: () => boolean
  readonly getTitleId: () => string | null
  readonly getServerHasTitle: () => boolean
  readonly getServerTitleId: () => string | null
}

function getServerFalse(): boolean {
  return false
}

function getServerNull(): null {
  return null
}

export function createFacetedFilterTitleRegistryStore(): FacetedFilterTitleRegistryStore {
  const entries: { readonly id: string | undefined }[] = []
  const listenerSet = createListenerSet()
  let hasTitle = false
  let titleId: string | null = null

  function recomputeAndNotify(): void {
    const nextHasTitle = entries.length > 0
    const nextTitleId =
      entries.find((entry) => entry.id !== undefined)?.id ?? null
    if (nextHasTitle === hasTitle && nextTitleId === titleId) {
      return
    }
    hasTitle = nextHasTitle
    titleId = nextTitleId
    listenerSet.notify()
  }

  return {
    registerTitle(id) {
      const entry = { id }
      entries.push(entry)
      recomputeAndNotify()
      let unregistered = false
      return () => {
        if (unregistered) return
        unregistered = true
        const index = entries.indexOf(entry)
        if (index === -1) return
        entries.splice(index, 1)
        recomputeAndNotify()
      }
    },
    subscribe: listenerSet.subscribe,
    getHasTitle: () => hasTitle,
    getTitleId: () => titleId,
    getServerHasTitle: getServerFalse,
    getServerTitleId: getServerNull,
  }
}

export interface FacetedFilterSlotPresenceStore {
  readonly register: () => () => void
  readonly subscribe: (listener: () => void) => () => void
  readonly getHasRegistered: () => boolean
  readonly getServerHasRegistered: () => boolean
}

export function createFacetedFilterSlotPresenceStore(): FacetedFilterSlotPresenceStore {
  let count = 0
  const listenerSet = createListenerSet()

  return {
    register() {
      const wasEmpty = count === 0
      count += 1
      if (wasEmpty) listenerSet.notify()
      let released = false
      return () => {
        if (released) return
        released = true
        count = Math.max(0, count - 1)
        if (count === 0) listenerSet.notify()
      }
    },
    subscribe: listenerSet.subscribe,
    getHasRegistered: () => count > 0,
    getServerHasRegistered: getServerFalse,
  }
}

interface FacetedFilterAnnouncementSnapshot {
  readonly seq: number
  readonly text: string
}

export interface FacetedFilterAnnouncementStore {
  readonly getSnapshot: () => FacetedFilterAnnouncementSnapshot
  readonly subscribe: (listener: () => void) => () => void
  readonly announce: (text: string) => void
}

const INITIAL_ANNOUNCEMENT_SNAPSHOT: FacetedFilterAnnouncementSnapshot =
  /*#__PURE__*/ Object.freeze({ seq: 0, text: "" })

export function createFacetedFilterAnnouncementStore(): FacetedFilterAnnouncementStore {
  let snapshot: FacetedFilterAnnouncementSnapshot =
    INITIAL_ANNOUNCEMENT_SNAPSHOT
  const listenerSet = createListenerSet()

  return {
    getSnapshot: () => snapshot,
    subscribe: listenerSet.subscribe,
    announce(text) {
      if (text.length === 0) return
      snapshot = { seq: snapshot.seq + 1, text }
      listenerSet.notify()
    },
  }
}

const EMPTY_FACET_OPTIONS: readonly FacetOption<string>[] =
  /*#__PURE__*/ Object.freeze([])

const EMPTY_OPTION_MAP: ReadonlyMap<string, FacetOption<string>> = new Map()

function indexFacetOptionsByValue(
  options: readonly FacetOption<string>[] | undefined,
): ReadonlyMap<string, FacetOption<string>> {
  if (options === undefined || options.length === 0) {
    return EMPTY_OPTION_MAP
  }
  const map = new Map<string, FacetOption<string>>()
  for (const option of options) {
    if (!map.has(option.value)) {
      map.set(option.value, option)
    }
  }
  return map
}

export function matchDefaultFacetOption(
  item: FacetOption<string>,
  query: string,
  contains: (haystack: string, needle: string) => boolean,
): boolean {
  if (!query) {
    return true
  }
  if (contains(item.label, query)) {
    return true
  }
  if (item.keywords) {
    for (const keyword of item.keywords) {
      if (contains(keyword, query)) {
        return true
      }
    }
  }
  return false
}

function reconcileSelectedOptionsCache(
  prevCache: ReadonlyMap<string, FacetOption<string>> | null,
  draftValues: readonly string[],
  committedValues: readonly string[],
  resetValues: readonly string[],
  pinnedSnapshot: readonly string[],
  retainPinned: boolean,
  collection: FacetItemCollection<FacetOption<string>, string> | null,
  selectedOptionsByValue: ReadonlyMap<string, FacetOption<string>>,
): ReadonlyMap<string, FacetOption<string>> | null {
  const retainedKeys = new Set<string>(draftValues)
  if (committedValues !== draftValues) {
    for (const val of committedValues) retainedKeys.add(val)
  }
  for (const val of resetValues) retainedKeys.add(val)
  if (retainPinned) {
    for (const val of pinnedSnapshot) retainedKeys.add(val)
  }

  let nextCache: Map<string, FacetOption<string>> | null =
    prevCache === null ? new Map() : null
  for (const val of retainedKeys) {
    const liveOption =
      collection?.getItem(val) ?? selectedOptionsByValue.get(val)
    if (liveOption !== undefined) {
      if (
        prevCache === null ||
        hasOptionMetadataChanged(prevCache.get(val), liveOption)
      ) {
        nextCache ??= new Map(prevCache ?? undefined)
        nextCache.set(val, liveOption)
      }
    }
  }
  if (prevCache !== null && prevCache.size > 0) {
    for (const cachedKey of prevCache.keys()) {
      if (!retainedKeys.has(cachedKey)) {
        nextCache ??= new Map(prevCache)
        nextCache.delete(cachedKey)
      }
    }
  }
  return nextCache
}

function buildExternalKnownFacetData(
  isCollectionNull: boolean,
  orderedData: OrderedFacetDataResult,
  draftValues: readonly string[],
  committedValues: readonly string[],
  resolveOptionForValue: (value: string) => FacetOption<string>,
): {
  readonly knownData: FacetDataList
  readonly filteredData: FacetDataList
} {
  const presentValues = new Set<string>()
  const missingSelected: FacetOption<string>[] = []
  const collectMissing = (values: readonly string[]) => {
    for (const val of values) {
      if (!presentValues.has(val)) {
        presentValues.add(val)
        missingSelected.push(resolveOptionForValue(val))
      }
    }
  }

  if (isCollectionNull && orderedData.leafCount === 0) {
    collectMissing(draftValues)
    if (committedValues !== draftValues) collectMissing(committedValues)
    return { knownData: missingSelected, filteredData: EMPTY_FACET_OPTIONS }
  }

  if (orderedData.isGrouped) {
    for (const group of orderedData.data) {
      for (const item of group.items) presentValues.add(item.value)
    }
  } else {
    for (const item of orderedData.data) presentValues.add(item.value)
  }

  collectMissing(draftValues)
  if (committedValues !== draftValues) collectMissing(committedValues)

  const knownData: FacetDataList =
    missingSelected.length === 0
      ? orderedData.data
      : orderedData.isGrouped
        ? [
            ...orderedData.data,
            {
              value: "__known_selected__",
              label: undefined,
              items: missingSelected,
            },
          ]
        : [...orderedData.data, ...missingSelected]

  return { knownData, filteredData: orderedData.data }
}

interface FacetedFilterQueryProjectionInput {
  readonly collection: FacetItemCollection<FacetOption<string>, string> | null
  readonly selectedOrder?: FacetedFilterSelectedOrder | undefined
  readonly selectedGroupLabel?: ReactNode | undefined
  readonly selectedOptions?: readonly FacetOption<string>[] | undefined
  readonly resolveOption?:
    ((value: string) => FacetOption<string> | undefined) | undefined
  readonly formatSelectedLabel?: ((value: string) => string) | undefined
  readonly prevSelectedCache?:
    ReadonlyMap<string, FacetOption<string>> | null | undefined
  readonly draftValues?: readonly string[] | undefined
  readonly committedValues?: readonly string[] | undefined
  readonly resetValues?: readonly string[] | undefined
  readonly pinnedSnapshot?: readonly string[] | undefined
  readonly isOpen?: boolean | undefined
  readonly isEmptyQuery: boolean
  readonly isExternalFilter?: boolean | undefined
  readonly virtualized?: boolean | undefined
  readonly hasMore?: boolean | undefined
  readonly totalCount?: number | undefined
  readonly isLoading?: boolean | undefined
}

interface FacetedFilterQueryProjection {
  readonly data: FacetDataList
  readonly isGrouped: boolean
  readonly comboboxSourceData: FacetDataList | undefined
  readonly comboboxFilteredData: FacetDataList | undefined
  readonly leafCount: number
  readonly pinnedOutOfWindowCount: number
  readonly isInitialLoading: boolean
  readonly isRefetching: boolean
  readonly ariaSetSize: number | undefined
  readonly selectedCache: ReadonlyMap<string, FacetOption<string>>
  readonly nextSelectedCache: ReadonlyMap<string, FacetOption<string>> | null
  readonly resolveItem: (value: string) => FacetOption<string> | undefined
  readonly resolveLabel: (value: string) => string
}

export function projectFacetedFilterQuery(
  input: FacetedFilterQueryProjectionInput,
): FacetedFilterQueryProjection {
  const {
    collection,
    selectedOrder = "natural",
    selectedGroupLabel = "Selected",
    selectedOptions,
    resolveOption,
    formatSelectedLabel,
    prevSelectedCache = null,
    draftValues = EMPTY_STRING_VALUES,
    committedValues = draftValues,
    resetValues = EMPTY_STRING_VALUES,
    pinnedSnapshot = EMPTY_STRING_VALUES,
    isOpen = true,
    isEmptyQuery,
    isExternalFilter = false,
    virtualized = false,
    hasMore = false,
    totalCount,
    isLoading = false,
  } = input

  const selectedOptionsByValue = indexFacetOptionsByValue(selectedOptions)
  const nextSelectedCache = reconcileSelectedOptionsCache(
    prevSelectedCache,
    draftValues,
    committedValues,
    resetValues,
    pinnedSnapshot,
    isOpen && selectedOrder === "pinned-on-open",
    collection,
    selectedOptionsByValue,
  )
  const selectedCache =
    nextSelectedCache ?? prevSelectedCache ?? EMPTY_OPTION_MAP

  const resolveItem = (value: string): FacetOption<string> | undefined =>
    collection?.getItem(value) ??
    selectedOptionsByValue.get(value) ??
    selectedCache.get(value) ??
    resolveOption?.(value)

  const resolveLabel = (value: string): string => {
    const item = resolveItem(value)
    if (item !== undefined) return item.label
    return formatSelectedLabel !== undefined
      ? formatSelectedLabel(value)
      : String(value)
  }

  const resolveOptionForValue = (value: string): FacetOption<string> =>
    resolveItem(value) ?? { value, label: resolveLabel(value) }

  const orderedData = buildOrderedFacetData(
    collection,
    selectedOrder,
    pinnedSnapshot,
    draftValues,
    isEmptyQuery,
    selectedGroupLabel,
    resolveOptionForValue,
  )

  let comboboxSourceData: FacetDataList | undefined
  let comboboxFilteredData: FacetDataList | undefined
  if (isExternalFilter) {
    const external = buildExternalKnownFacetData(
      collection === null,
      orderedData,
      draftValues,
      committedValues,
      resolveOptionForValue,
    )
    comboboxSourceData = external.knownData
    comboboxFilteredData = external.filteredData
  } else if (collection !== null || orderedData.leafCount > 0) {
    comboboxSourceData = orderedData.data
  }

  const hasVisibleResults = orderedData.leafCount > 0
  return {
    data: orderedData.data,
    isGrouped: orderedData.isGrouped,
    comboboxSourceData,
    comboboxFilteredData,
    leafCount: orderedData.leafCount,
    pinnedOutOfWindowCount: orderedData.pinnedOutOfWindowCount,
    isInitialLoading: isLoading && !hasVisibleResults,
    isRefetching: isLoading && hasVisibleResults,
    ariaSetSize: computeFacetAriaSetSize({
      virtualized,
      hasMore,
      leafCount: orderedData.leafCount,
      totalCount,
      pinnedOutOfWindowCount: orderedData.pinnedOutOfWindowCount,
    }),
    selectedCache,
    nextSelectedCache,
    resolveItem,
    resolveLabel,
  }
}

export function resolveFacetContentAriaProps({
  ariaLabel,
  ariaLabelledBy,
  hasTitle,
  title,
}: {
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly hasTitle: boolean
  readonly title: ReactNode | undefined
}): {
  readonly "aria-label"?: string
  readonly "aria-labelledby"?: string
} {
  let fallbackAriaLabel = ariaLabel
  if (
    fallbackAriaLabel === undefined &&
    ariaLabelledBy === undefined &&
    !hasTitle
  ) {
    fallbackAriaLabel =
      typeof title === "string" && title.length > 0 ? title : "Filter options"
  }
  return {
    ...(fallbackAriaLabel !== undefined
      ? { "aria-label": fallbackAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }
}
