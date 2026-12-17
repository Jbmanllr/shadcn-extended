import type { ReactNode, RefObject } from "react"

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

export type FacetedFilterSelectionMode = "multiple" | "single"

export type FacetedFilterSelectedOrder =
  "natural" | "pinned-on-open" | "pinned-unmatched"

export type FacetedFilterSurfaceKind = "popover" | "inline"

export type FacetedFilterSelectionLimitReason =
  "min-reached" | "min-blocked" | "max-reached" | "max-blocked"

export interface FacetedFilterSelectionLimitEvent {
  readonly reason: FacetedFilterSelectionLimitReason
  readonly limit: number
  readonly count: number
  readonly value?: string | undefined
}

export type FacetedFilterItemLock = "min" | "min-single" | "max" | undefined

interface NormalizedFacetSelectionBounds {
  readonly min: number
  readonly max: number | undefined
  readonly isExactCountMultiple: boolean
  readonly warnings: readonly string[]
}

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

type FacetedFilterSelectionTransition =
  | { readonly kind: "noop" }
  | {
      readonly kind: "blocked"
      readonly reason: "min-blocked" | "max-blocked"
      readonly value: string | undefined
    }
  | {
      readonly kind: "transient"
      readonly values: readonly string[]
    }
  | {
      readonly kind: "commit"
      readonly values: string[]
      readonly shouldClose: boolean
      readonly limitReached?:
        | {
            readonly reason: "min-reached" | "max-reached"
            readonly count: number
          }
        | undefined
    }

export const EMPTY_STRING_VALUES: readonly string[] = Object.freeze([])

const SELECTED_SYNTHETIC_GROUP_VALUE = "__selected__"

export function toFacetValuesArray(value: unknown): readonly string[] {
  if (Array.isArray(value)) {
    const deduped: string[] = []
    const seen = new Set<string>()
    for (const entry of value) {
      if (typeof entry === "string" && !seen.has(entry)) {
        seen.add(entry)
        deduped.push(entry)
      }
    }
    return deduped.length === 0 ? EMPTY_STRING_VALUES : deduped
  }
  if (typeof value === "string" && value.length > 0) {
    return [value]
  }
  return EMPTY_STRING_VALUES
}

export function areFacetStringArraysEqual(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a === b) {
    return true
  }
  if (a.length !== b.length) {
    return false
  }
  const setA = new Set(a)
  const setB = new Set(b)
  if (setA.size !== setB.size) {
    return false
  }
  for (const entry of setB) {
    if (!setA.has(entry)) {
      return false
    }
  }
  return true
}

export function normalizeFacetSelectionBounds(
  selectionMode: FacetedFilterSelectionMode,
  minSelectionProp: number | undefined,
  maxSelectionProp: number | undefined,
): NormalizedFacetSelectionBounds {
  const warnings: string[] = []

  let min = 0
  if (minSelectionProp !== undefined) {
    if (!Number.isFinite(minSelectionProp) || minSelectionProp < 0) {
      warnings.push(
        `[shadcn-extended] FacetedFilter: Invalid minSelection (${String(minSelectionProp)}); clamping to 0.`,
      )
      min = 0
    } else if (!Number.isInteger(minSelectionProp)) {
      min = Math.floor(minSelectionProp)
      warnings.push(
        `[shadcn-extended] FacetedFilter: Non-integer minSelection (${String(minSelectionProp)}); flooring to ${min}.`,
      )
    } else {
      min = minSelectionProp
    }
  }

  if (selectionMode === "single") {
    if (min > 1) {
      warnings.push(
        `[shadcn-extended] FacetedFilter: minSelection (${min}) exceeds 1 in single mode; clamping to 1.`,
      )
      min = 1
    }
    return {
      min,
      max: 1,
      isExactCountMultiple: false,
      warnings,
    }
  }

  let max: number | undefined
  if (maxSelectionProp !== undefined) {
    if (!Number.isFinite(maxSelectionProp) || maxSelectionProp < 0) {
      warnings.push(
        `[shadcn-extended] FacetedFilter: Invalid maxSelection (${String(maxSelectionProp)}); clamping to 0.`,
      )
      max = 0
    } else if (!Number.isInteger(maxSelectionProp)) {
      max = Math.floor(maxSelectionProp)
      warnings.push(
        `[shadcn-extended] FacetedFilter: Non-integer maxSelection (${String(maxSelectionProp)}); flooring to ${max}.`,
      )
    } else {
      max = maxSelectionProp
    }
  }

  if (max !== undefined && min > max) {
    warnings.push(
      `[shadcn-extended] FacetedFilter: minSelection (${min}) exceeds maxSelection (${max}); clamping effective minimum to ${max}.`,
    )
    min = max
  }

  return {
    min,
    max,
    isExactCountMultiple: max !== undefined && min === max && min > 1,
    warnings,
  }
}

export function isFacetValueValidForBounds(
  values: readonly string[],
  bounds: Pick<NormalizedFacetSelectionBounds, "min" | "max">,
): boolean {
  if (values.length < bounds.min) {
    return false
  }
  if (bounds.max !== undefined && values.length > bounds.max) {
    return false
  }
  return true
}

function defaultFormatSelectionLimit(
  event: FacetedFilterSelectionLimitEvent,
): string {
  const unit = event.limit === 1 ? "option" : "options"
  switch (event.reason) {
    case "max-reached":
      return `Maximum of ${event.limit} ${unit} selected.`
    case "max-blocked":
      return `You can select at most ${event.limit} ${unit}.`
    case "min-reached":
      return `Minimum of ${event.limit} ${unit} selected.`
    case "min-blocked":
      return `Select at least ${event.limit} ${unit}.`
  }
}

function resolveFacetItemLock(params: {
  readonly selectionMode: FacetedFilterSelectionMode
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly isExactCountMultiple: boolean
  readonly selectedCount: number
  readonly isSelected: boolean
}): FacetedFilterItemLock {
  const {
    selectionMode,
    minSelection,
    maxSelection,
    isExactCountMultiple,
    selectedCount,
    isSelected,
  } = params
  if (selectionMode === "single") {
    return minSelection === 1 && isSelected ? "min-single" : undefined
  }
  if (
    !isSelected &&
    maxSelection !== undefined &&
    selectedCount >= maxSelection
  ) {
    return "max"
  }
  if (
    isSelected &&
    !isExactCountMultiple &&
    minSelection > 0 &&
    selectedCount <= minSelection
  ) {
    return "min"
  }
  return undefined
}

function resolveFacetSelectionTransition(params: {
  readonly disabled: boolean
  readonly selectionMode: FacetedFilterSelectionMode
  readonly bounds: Pick<
    NormalizedFacetSelectionBounds,
    "min" | "max" | "isExactCountMultiple"
  >
  readonly isInline: boolean
  readonly closeOnSelect: boolean
  readonly draftValues: readonly string[]
  readonly draftValueSet: ReadonlySet<string>
  readonly rawNextValues: readonly string[]
}): FacetedFilterSelectionTransition {
  const {
    disabled,
    selectionMode,
    bounds,
    isInline,
    closeOnSelect,
    draftValues,
    draftValueSet,
    rawNextValues,
  } = params

  if (disabled) {
    return { kind: "noop" }
  }

  if (selectionMode === "single") {
    const shouldClose = !isInline && closeOnSelect
    const added = rawNextValues.find((val) => !draftValueSet.has(val))
    if (added !== undefined) {
      return { kind: "commit", values: [added], shouldClose }
    }

    if (rawNextValues.length === 0) {
      if (bounds.min >= 1) {
        return {
          kind: "blocked",
          reason: "min-blocked",
          value: draftValues[0],
        }
      }
      return { kind: "commit", values: [], shouldClose }
    }

    const latest = rawNextValues[rawNextValues.length - 1]
    return {
      kind: "commit",
      values: latest !== undefined ? [latest] : [],
      shouldClose,
    }
  }

  const dedupedNext = [...toFacetValuesArray(rawNextValues)]
  const prevCount = draftValues.length
  const nextCount = dedupedNext.length

  if (nextCount > prevCount) {
    if (bounds.max !== undefined && nextCount > bounds.max) {
      const attempted = dedupedNext.find((val) => !draftValueSet.has(val))
      return { kind: "blocked", reason: "max-blocked", value: attempted }
    }
    const limitReached =
      bounds.max !== undefined &&
      nextCount === bounds.max &&
      prevCount < bounds.max
        ? ({ reason: "max-reached", count: nextCount } as const)
        : undefined
    if (bounds.isExactCountMultiple && nextCount !== bounds.min) {
      return { kind: "transient", values: dedupedNext }
    }
    return {
      kind: "commit",
      values: dedupedNext,
      shouldClose: false,
      limitReached,
    }
  }

  if (nextCount < prevCount) {
    if (bounds.min > 0 && nextCount < bounds.min) {
      if (bounds.isExactCountMultiple) {
        return { kind: "transient", values: dedupedNext }
      }
      const nextSet = new Set(dedupedNext)
      const attempted = draftValues.find((val) => !nextSet.has(val))
      return { kind: "blocked", reason: "min-blocked", value: attempted }
    }
    const limitReached =
      bounds.min > 0 && nextCount === bounds.min && prevCount > bounds.min
        ? ({ reason: "min-reached", count: nextCount } as const)
        : undefined
    return {
      kind: "commit",
      values: dedupedNext,
      shouldClose: false,
      limitReached,
    }
  }

  return { kind: "commit", values: dedupedNext, shouldClose: false }
}

interface FacetedFilterSelectionFlags {
  readonly isEmpty: boolean
  readonly canClear: boolean
  readonly canClearCommitted: boolean
  readonly canReset: boolean
}

export function deriveFacetSelectionFlags(params: {
  readonly draftValues: readonly string[]
  readonly committedValues: readonly string[]
  readonly bounds: Pick<NormalizedFacetSelectionBounds, "min">
  readonly resolvedResetValues: readonly string[]
  readonly isResetTargetValid: boolean
}): FacetedFilterSelectionFlags {
  const {
    draftValues,
    committedValues,
    bounds,
    resolvedResetValues,
    isResetTargetValid,
  } = params
  const isEmpty = draftValues.length === 0
  return {
    isEmpty,
    canClear: !isEmpty && bounds.min === 0,
    canClearCommitted: committedValues.length > 0 && bounds.min === 0,
    canReset:
      !areFacetStringArraysEqual(draftValues, resolvedResetValues) &&
      isResetTargetValid,
  }
}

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

function hasOptionMetadataChanged(
  prev: FacetOption<string> | undefined,
  next: FacetOption<string>,
): boolean {
  if (prev === undefined) {
    return true
  }
  return (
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
  if (collection.isGrouped) {
    return {
      data: collection.groups,
      isGrouped: true,
      pinnedOutOfWindowCount: 0,
      leafCount: collection.items.length,
    }
  }
  return {
    data: collection.items,
    isGrouped: false,
    pinnedOutOfWindowCount: 0,
    leafCount: collection.items.length,
  }
}

export function buildOrderedFacetData(params: {
  readonly collection: FacetItemCollection<FacetOption<string>, string> | null
  readonly selectedOrder: FacetedFilterSelectedOrder
  readonly pinnedSnapshot: readonly string[]
  readonly draftValues: readonly string[]
  readonly inputValue: string
  readonly selectedGroupLabel: ReactNode
  readonly resolveOptionForValue: (value: string) => FacetOption<string>
}): OrderedFacetDataResult {
  const {
    collection,
    selectedOrder,
    pinnedSnapshot,
    draftValues,
    inputValue,
    selectedGroupLabel,
    resolveOptionForValue,
  } = params

  const isEmptyQuery = inputValue.trim().length === 0

  if (collection === null) {
    if (
      isEmptyQuery &&
      (selectedOrder === "pinned-unmatched" ||
        selectedOrder === "pinned-on-open")
    ) {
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
      data: [],
      isGrouped: false,
      pinnedOutOfWindowCount: 0,
      leafCount: 0,
    }
  }

  if (selectedOrder === "natural") {
    return toNaturalOrderedFacetData(collection)
  }

  if (selectedOrder === "pinned-unmatched") {
    if (!isEmptyQuery || draftValues.length === 0) {
      return toNaturalOrderedFacetData(collection)
    }

    const unmatchedItems: FacetOption<string>[] = []
    for (const val of draftValues) {
      if (!collection.has(val)) {
        unmatchedItems.push(resolveOptionForValue(val))
      }
    }

    if (unmatchedItems.length === 0) {
      return toNaturalOrderedFacetData(collection)
    }

    if (collection.isGrouped) {
      const syntheticGroup: FacetGroup<FacetOption<string>> = {
        value: SELECTED_SYNTHETIC_GROUP_VALUE,
        label: selectedGroupLabel,
        items: unmatchedItems,
      }
      return {
        data: [syntheticGroup, ...collection.groups],
        isGrouped: true,
        pinnedOutOfWindowCount: unmatchedItems.length,
        leafCount: collection.items.length + unmatchedItems.length,
      }
    }

    return {
      data: [...unmatchedItems, ...collection.items],
      isGrouped: false,
      pinnedOutOfWindowCount: unmatchedItems.length,
      leafCount: collection.items.length + unmatchedItems.length,
    }
  }

  if (pinnedSnapshot.length === 0) {
    return toNaturalOrderedFacetData(collection)
  }

  const pinnedSet = new Set(pinnedSnapshot)
  const unmatchedPinned: FacetOption<string>[] = []
  if (isEmptyQuery) {
    for (const val of pinnedSnapshot) {
      if (!collection.has(val)) {
        unmatchedPinned.push(resolveOptionForValue(val))
      }
    }
  }

  if (collection.isGrouped) {
    const reorderedGroups: FacetGroup<FacetOption<string>>[] = []
    if (unmatchedPinned.length > 0) {
      reorderedGroups.push({
        value: SELECTED_SYNTHETIC_GROUP_VALUE,
        label: selectedGroupLabel,
        items: unmatchedPinned,
      })
    }
    for (const group of collection.groups) {
      const pinnedInGroup: FacetOption<string>[] = []
      const unpinnedInGroup: FacetOption<string>[] = []
      for (const item of group.items) {
        if (pinnedSet.has(item.value)) {
          pinnedInGroup.push(item)
        } else {
          unpinnedInGroup.push(item)
        }
      }
      reorderedGroups.push({
        value: group.value,
        label: group.label,
        items:
          pinnedInGroup.length > 0
            ? [...pinnedInGroup, ...unpinnedInGroup]
            : group.items,
      })
    }
    return {
      data: reorderedGroups,
      isGrouped: true,
      pinnedOutOfWindowCount: unmatchedPinned.length,
      leafCount: collection.items.length + unmatchedPinned.length,
    }
  }

  const pinnedFlat: FacetOption<string>[] = []
  const unpinnedFlat: FacetOption<string>[] = []
  for (const item of collection.items) {
    if (pinnedSet.has(item.value)) {
      pinnedFlat.push(item)
    } else {
      unpinnedFlat.push(item)
    }
  }

  return {
    data: [...unmatchedPinned, ...pinnedFlat, ...unpinnedFlat],
    isGrouped: false,
    pinnedOutOfWindowCount: unmatchedPinned.length,
    leafCount: collection.items.length + unmatchedPinned.length,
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

export interface FacetedFilterSelectionSnapshot {
  readonly selectionMode: FacetedFilterSelectionMode
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly isExactCountMultiple: boolean
  readonly draftValues: readonly string[]
  readonly draftValueSet: ReadonlySet<string>
  readonly committedValues: readonly string[]
  readonly isEmpty: boolean
  readonly canClear: boolean
  readonly canClearCommitted: boolean
  readonly canReset: boolean
  readonly resolveItem: (value: string) => FacetOption<string> | undefined
  readonly resolveLabel: (value: string) => string
}

export interface FacetedFilterSelectionLiveConfig {
  readonly committedValues: readonly string[]
  readonly bounds: NormalizedFacetSelectionBounds
  readonly resolvedResetValues: readonly string[]
  readonly isResetTargetValid: boolean
  readonly isValueControlled: boolean
  readonly disabled: boolean
  readonly isInline: boolean
  readonly closeOnSelect: boolean
  readonly selectionMode: FacetedFilterSelectionMode
  readonly onValueChange: ((nextValues: string[]) => void) | undefined
  readonly onRequestClose: (() => void) | undefined
  readonly onSelectionLimit:
    ((event: FacetedFilterSelectionLimitEvent) => void) | undefined
  readonly formatSelectionLimit:
    ((event: FacetedFilterSelectionLimitEvent) => string) | undefined
}

interface FacetedFilterSelectionLiveState extends FacetedFilterSelectionLiveConfig {
  readonly draftValues: readonly string[]
  readonly draftValueSet: ReadonlySet<string>
  readonly canClear: boolean
  readonly canClearCommitted: boolean
  readonly canReset: boolean
}

export interface FacetedFilterTransientSelection {
  readonly values: readonly string[]
  readonly baseline: readonly string[]
  readonly min: number
  readonly max: number | undefined
}

export interface FacetedFilterSelectionEffects {
  readonly setTransientSelection: (
    next: FacetedFilterTransientSelection | null,
  ) => void
  readonly setUncontrolledValues: (next: readonly string[]) => void
  readonly announce: (text: string) => void
}

export interface FacetedFilterSelectionStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => FacetedFilterSelectionSnapshot
  readonly getItemLock: (value: string) => FacetedFilterItemLock
  readonly sync: (
    nextSnapshot: FacetedFilterSelectionSnapshot,
    nextConfig: FacetedFilterSelectionLiveConfig,
  ) => void
  readonly select: (nextValues: readonly string[]) => void
  readonly toggle: (value: string) => void
  readonly clear: () => void
  readonly clearCommitted: () => void
  readonly reset: () => void
  readonly notifySelectionLimit: (
    reason: FacetedFilterSelectionLimitReason,
    value?: string,
    count?: number,
  ) => void
}

export function createFacetedFilterSelectionStore(
  initialSnapshot: FacetedFilterSelectionSnapshot,
  initialConfig: FacetedFilterSelectionLiveConfig,
  effects: FacetedFilterSelectionEffects,
): FacetedFilterSelectionStore {
  let snapshot = initialSnapshot
  let live: FacetedFilterSelectionLiveState = {
    ...initialConfig,
    draftValues: initialSnapshot.draftValues,
    draftValueSet: initialSnapshot.draftValueSet,
    canClear: initialSnapshot.canClear,
    canClearCommitted: initialSnapshot.canClearCommitted,
    canReset: initialSnapshot.canReset,
  }
  const listeners = new Set<() => void>()

  function applyPendingLocalDraft(
    nextValues: readonly string[],
    nextCommittedValues?: readonly string[],
  ): void {
    const committedValues = nextCommittedValues ?? live.committedValues
    const flags = deriveFacetSelectionFlags({
      draftValues: nextValues,
      committedValues,
      bounds: live.bounds,
      resolvedResetValues: live.resolvedResetValues,
      isResetTargetValid: live.isResetTargetValid,
    })
    live = {
      ...live,
      committedValues,
      draftValues: nextValues,
      draftValueSet: new Set(nextValues),
      canClear: flags.canClear,
      canClearCommitted: flags.canClearCommitted,
      canReset: flags.canReset,
    }
  }

  function notifySelectionLimit(
    reason: FacetedFilterSelectionLimitReason,
    value?: string,
    count?: number,
  ): void {
    const resolvedCount = count ?? live.draftValues.length
    const limit =
      reason === "min-blocked" || reason === "min-reached"
        ? live.bounds.min
        : (live.bounds.max ?? 1)
    const event: FacetedFilterSelectionLimitEvent = {
      reason,
      limit,
      count: resolvedCount,
      value,
    }
    live.onSelectionLimit?.(event)
    const formatted = live.formatSelectionLimit
      ? live.formatSelectionLimit(event)
      : defaultFormatSelectionLimit(event)
    effects.announce(formatted)
  }

  function applyTransientValues(nextValues: readonly string[]): void {
    effects.setTransientSelection({
      values: nextValues,
      baseline: live.committedValues,
      min: live.bounds.min,
      max: live.bounds.max,
    })
    applyPendingLocalDraft(nextValues)
  }

  function commitValues(nextValues: string[]): void {
    const { isValueControlled, committedValues, onValueChange } = live
    effects.setTransientSelection(null)
    if (!isValueControlled) {
      effects.setUncontrolledValues(nextValues)
      applyPendingLocalDraft(nextValues, nextValues)
    } else {
      // Transient cleared while controlled prop has not yet re-rendered:
      // restore live draft to authoritative committedValues until render commit.
      applyPendingLocalDraft(committedValues)
    }
    onValueChange?.(nextValues)
  }

  function select(rawNextValues: readonly string[]): void {
    const transition = resolveFacetSelectionTransition({
      disabled: live.disabled,
      selectionMode: live.selectionMode,
      bounds: live.bounds,
      isInline: live.isInline,
      closeOnSelect: live.closeOnSelect,
      draftValues: live.draftValues,
      draftValueSet: live.draftValueSet,
      rawNextValues,
    })
    switch (transition.kind) {
      case "noop":
        return
      case "blocked":
        notifySelectionLimit(transition.reason, transition.value)
        return
      case "transient":
        applyTransientValues(transition.values)
        return
      case "commit":
        commitValues(transition.values)
        if (transition.limitReached !== undefined) {
          notifySelectionLimit(
            transition.limitReached.reason,
            undefined,
            transition.limitReached.count,
          )
        }
        if (transition.shouldClose) {
          live.onRequestClose?.()
        }
        return
      default: {
        const _exhaustive: never = transition
        void _exhaustive
      }
    }
  }

  function toggle(value: string): void {
    if (live.draftValueSet.has(value)) {
      select(live.draftValues.filter((entry) => entry !== value))
    } else {
      select([...live.draftValues, value])
    }
  }

  function clear(): void {
    if (live.disabled || !live.canClear) {
      return
    }
    commitValues([])
  }

  function clearCommitted(): void {
    if (live.disabled || !live.canClearCommitted) {
      return
    }
    commitValues([])
  }

  function reset(): void {
    if (live.disabled || !live.canReset) {
      return
    }
    commitValues([...live.resolvedResetValues])
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return snapshot
    },
    getItemLock(value) {
      return resolveFacetItemLock({
        selectionMode: snapshot.selectionMode,
        minSelection: snapshot.minSelection,
        maxSelection: snapshot.maxSelection,
        isExactCountMultiple: snapshot.isExactCountMultiple,
        selectedCount: snapshot.draftValues.length,
        isSelected: snapshot.draftValueSet.has(value),
      })
    },
    sync(nextSnapshot, nextConfig) {
      live = {
        ...nextConfig,
        draftValues: nextSnapshot.draftValues,
        draftValueSet: nextSnapshot.draftValueSet,
        canClear: nextSnapshot.canClear,
        canClearCommitted: nextSnapshot.canClearCommitted,
        canReset: nextSnapshot.canReset,
      }
      if (
        snapshot.selectionMode === nextSnapshot.selectionMode &&
        snapshot.minSelection === nextSnapshot.minSelection &&
        snapshot.maxSelection === nextSnapshot.maxSelection &&
        snapshot.isExactCountMultiple === nextSnapshot.isExactCountMultiple &&
        snapshot.draftValues === nextSnapshot.draftValues &&
        snapshot.draftValueSet === nextSnapshot.draftValueSet &&
        snapshot.committedValues === nextSnapshot.committedValues &&
        snapshot.isEmpty === nextSnapshot.isEmpty &&
        snapshot.canClear === nextSnapshot.canClear &&
        snapshot.canClearCommitted === nextSnapshot.canClearCommitted &&
        snapshot.canReset === nextSnapshot.canReset &&
        snapshot.resolveItem === nextSnapshot.resolveItem &&
        snapshot.resolveLabel === nextSnapshot.resolveLabel
      ) {
        return
      }
      snapshot = nextSnapshot
      for (const listener of listeners) {
        listener()
      }
    },
    select,
    toggle,
    clear,
    clearCommitted,
    reset,
    notifySelectionLimit,
  }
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
  const listeners = new Set<() => void>()
  let hasTitle = false
  let titleId: string | null = null

  function recomputeAndNotify(): void {
    const nextHasTitle = entries.length > 0
    let nextTitleId: string | null = null
    for (const entry of entries) {
      if (entry.id !== undefined) {
        nextTitleId = entry.id
        break
      }
    }
    if (nextHasTitle === hasTitle && nextTitleId === titleId) {
      return
    }
    hasTitle = nextHasTitle
    titleId = nextTitleId
    for (const listener of listeners) {
      listener()
    }
  }

  return {
    registerTitle(id) {
      const entry = { id }
      entries.push(entry)
      recomputeAndNotify()

      let unregistered = false
      return () => {
        if (unregistered) {
          return
        }
        unregistered = true
        const index = entries.indexOf(entry)
        if (index === -1) {
          return
        }
        entries.splice(index, 1)
        recomputeAndNotify()
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getHasTitle() {
      return hasTitle
    },
    getTitleId() {
      return titleId
    },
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
  const listeners = new Set<() => void>()

  function notify(): void {
    for (const listener of listeners) {
      listener()
    }
  }

  return {
    register() {
      const wasEmpty = count === 0
      count += 1
      if (wasEmpty) {
        notify()
      }

      let released = false
      return () => {
        if (released) {
          return
        }
        released = true
        count = Math.max(0, count - 1)
        if (count === 0) {
          notify()
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getHasRegistered() {
      return count > 0
    },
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
  const listeners = new Set<() => void>()

  return {
    getSnapshot() {
      return snapshot
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    announce(text) {
      if (text.length === 0) {
        return
      }
      snapshot = { seq: snapshot.seq + 1, text }
      for (const listener of listeners) {
        listener()
      }
    },
  }
}

const EMPTY_FACET_OPTIONS: readonly FacetOption<string>[] =
  /*#__PURE__*/ Object.freeze([])

export function indexFacetOptionsByValue(
  options: readonly FacetOption<string>[] | undefined,
): ReadonlyMap<string, FacetOption<string>> {
  const map = new Map<string, FacetOption<string>>()
  if (options !== undefined) {
    for (const option of options) {
      if (!map.has(option.value)) {
        map.set(option.value, option)
      }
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

export function reconcileSelectedOptionsCache(params: {
  readonly prevCache: ReadonlyMap<string, FacetOption<string>> | null
  readonly draftValues: readonly string[]
  readonly committedValues: readonly string[]
  readonly resetValues: readonly string[]
  readonly pinnedSnapshot: readonly string[]
  readonly retainPinned: boolean
  readonly collection: FacetItemCollection<FacetOption<string>, string> | null
  readonly selectedOptionsByValue: ReadonlyMap<string, FacetOption<string>>
}): ReadonlyMap<string, FacetOption<string>> | null {
  const {
    prevCache,
    draftValues,
    committedValues,
    resetValues,
    pinnedSnapshot,
    retainPinned,
    collection,
    selectedOptionsByValue,
  } = params

  const retainedKeys = new Set<string>(draftValues)
  if (committedValues !== draftValues) {
    for (const val of committedValues) {
      retainedKeys.add(val)
    }
  }
  for (const val of resetValues) {
    retainedKeys.add(val)
  }
  if (retainPinned) {
    for (const val of pinnedSnapshot) {
      retainedKeys.add(val)
    }
  }

  if (prevCache === null) {
    const initial = new Map<string, FacetOption<string>>()
    for (const val of retainedKeys) {
      const found = collection?.getItem(val) ?? selectedOptionsByValue.get(val)
      if (found !== undefined) {
        initial.set(val, found)
      }
    }
    return initial
  }

  let nextCache: Map<string, FacetOption<string>> | null = null
  for (const val of retainedKeys) {
    const liveOption =
      collection?.getItem(val) ?? selectedOptionsByValue.get(val)
    if (liveOption !== undefined) {
      const existing = prevCache.get(val)
      if (hasOptionMetadataChanged(existing, liveOption)) {
        nextCache ??= new Map(prevCache)
        nextCache.set(val, liveOption)
      }
    }
  }
  if (prevCache.size > 0) {
    for (const cachedKey of prevCache.keys()) {
      if (!retainedKeys.has(cachedKey)) {
        nextCache ??= new Map(prevCache)
        nextCache.delete(cachedKey)
      }
    }
  }
  return nextCache
}

export function buildExternalKnownFacetData(params: {
  readonly isCollectionNull: boolean
  readonly orderedData: OrderedFacetDataResult
  readonly draftValues: readonly string[]
  readonly committedValues: readonly string[]
  readonly resolveOptionForValue: (value: string) => FacetOption<string>
}): {
  readonly knownData:
    readonly FacetOption<string>[] | readonly FacetGroup<FacetOption<string>>[]
  readonly filteredData:
    readonly FacetOption<string>[] | readonly FacetGroup<FacetOption<string>>[]
} {
  const {
    isCollectionNull,
    orderedData,
    draftValues,
    committedValues,
    resolveOptionForValue,
  } = params

  if (isCollectionNull && orderedData.leafCount === 0) {
    const knownOnlyValues = new Map<string, FacetOption<string>>()
    for (const val of draftValues) {
      knownOnlyValues.set(val, resolveOptionForValue(val))
    }
    for (const val of committedValues) {
      if (!knownOnlyValues.has(val)) {
        knownOnlyValues.set(val, resolveOptionForValue(val))
      }
    }
    return {
      knownData: Array.from(knownOnlyValues.values()),
      filteredData: EMPTY_FACET_OPTIONS,
    }
  }

  const presentValues = new Set<string>()
  if (orderedData.isGrouped) {
    for (const group of orderedData.data) {
      for (const item of group.items) {
        presentValues.add(item.value)
      }
    }
  } else {
    for (const item of orderedData.data) {
      presentValues.add(item.value)
    }
  }

  const missingSelected: FacetOption<string>[] = []
  const addedMissing = new Set<string>()
  for (const val of [...draftValues, ...committedValues]) {
    if (!presentValues.has(val) && !addedMissing.has(val)) {
      addedMissing.add(val)
      missingSelected.push(resolveOptionForValue(val))
    }
  }

  const knownData =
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
