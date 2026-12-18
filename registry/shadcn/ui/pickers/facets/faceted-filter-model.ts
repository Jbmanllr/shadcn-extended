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

const EMPTY_STRING_VALUES: readonly string[] = Object.freeze([])

const SELECTED_SYNTHETIC_GROUP_VALUE = "__selected__"

function toFacetValuesArray(value: unknown): readonly string[] {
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

function areSameStringSequence(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a === b) {
    return true
  }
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

function areFacetStringArraysEqual(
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

function normalizeSelectionBound(
  name: "minSelection" | "maxSelection",
  raw: number,
  warnings: string[],
): number {
  if (!Number.isFinite(raw) || raw < 0) {
    warnings.push(
      `[shadcn-extended] FacetedFilter: Invalid ${name} (${String(raw)}); clamping to 0.`,
    )
    return 0
  }
  if (!Number.isInteger(raw)) {
    const floored = Math.floor(raw)
    warnings.push(
      `[shadcn-extended] FacetedFilter: Non-integer ${name} (${String(raw)}); flooring to ${floored}.`,
    )
    return floored
  }
  return raw
}

function normalizeFacetSelectionBounds(
  selectionMode: FacetedFilterSelectionMode,
  minSelectionProp: number | undefined,
  maxSelectionProp: number | undefined,
): NormalizedFacetSelectionBounds {
  const warnings: string[] = []
  let min =
    minSelectionProp !== undefined
      ? normalizeSelectionBound("minSelection", minSelectionProp, warnings)
      : 0

  if (selectionMode === "single") {
    if (min > 1) {
      warnings.push(
        `[shadcn-extended] FacetedFilter: minSelection (${min}) exceeds 1 in single mode; clamping to 1.`,
      )
      min = 1
    }
    return { min, max: 1, isExactCountMultiple: false, warnings }
  }

  const max =
    maxSelectionProp !== undefined
      ? normalizeSelectionBound("maxSelection", maxSelectionProp, warnings)
      : undefined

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

function resolveFacetItemLock(
  active: FacetedFilterSelectionSnapshot,
  value: string,
): FacetedFilterItemLock {
  const isSelected = active.draftValueSet.has(value)
  const selectedCount = active.draftValues.length
  if (active.selectionMode === "single") {
    return active.minSelection === 1 && isSelected ? "min-single" : undefined
  }
  if (
    !isSelected &&
    active.maxSelection !== undefined &&
    selectedCount >= active.maxSelection
  ) {
    return "max"
  }
  if (
    isSelected &&
    !active.isExactCountMultiple &&
    active.minSelection > 0 &&
    selectedCount <= active.minSelection
  ) {
    return "min"
  }
  return undefined
}

function resolveFacetSelectionTransition(
  config: FacetedFilterSelectionInput,
  bounds: NormalizedFacetSelectionBounds,
  snapshot: FacetedFilterSelectionSnapshot,
  rawNextValues: readonly string[],
): FacetedFilterSelectionTransition {
  if (config.disabled ?? false) {
    return { kind: "noop" }
  }
  const selectionMode = config.selectionMode ?? "multiple"
  const { draftValues, draftValueSet } = snapshot

  if (selectionMode === "single") {
    const shouldClose =
      !(config.isInline ?? false) && (config.closeOnSelect ?? true)
    const added = rawNextValues.find((val) => !draftValueSet.has(val))
    if (added !== undefined) {
      return { kind: "commit", values: [added], shouldClose }
    }
    if (rawNextValues.length === 0) {
      return bounds.min >= 1
        ? { kind: "blocked", reason: "min-blocked", value: draftValues[0] }
        : { kind: "commit", values: [], shouldClose }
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
      return {
        kind: "blocked",
        reason: "max-blocked",
        value: dedupedNext.find((val) => !draftValueSet.has(val)),
      }
    }
    const limitReached =
      bounds.max !== undefined &&
      nextCount === bounds.max &&
      prevCount < bounds.max
        ? ({ reason: "max-reached", count: nextCount } as const)
        : undefined
    return bounds.isExactCountMultiple && nextCount !== bounds.min
      ? { kind: "transient", values: dedupedNext }
      : {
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
      return {
        kind: "blocked",
        reason: "min-blocked",
        value: draftValues.find((val) => !nextSet.has(val)),
      }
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

function createListenerSet() {
  const listeners = new Set<() => void>()
  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    notify(): void {
      for (const listener of listeners) {
        listener()
      }
    },
  }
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

export interface FacetedFilterSelectionSnapshot {
  readonly selectionMode: FacetedFilterSelectionMode
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly isExactCountMultiple: boolean
  readonly draftValues: readonly string[]
  readonly draftValueSet: ReadonlySet<string>
  readonly committedValues: readonly string[]
  readonly resetValues: readonly string[]
  readonly isResetTargetValid: boolean
  readonly isEmpty: boolean
  readonly canClear: boolean
  readonly canClearCommitted: boolean
  readonly canReset: boolean
}

export interface FacetedFilterSelectionStateInput {
  readonly selectionMode?: FacetedFilterSelectionMode | undefined
  readonly value?: readonly string[] | string | null | undefined
  readonly defaultValue?: readonly string[] | string | null | undefined
  readonly resetValue?: readonly string[] | string | null | undefined
  readonly minSelection?: number | undefined
  readonly maxSelection?: number | undefined
  readonly open?: boolean | undefined
  readonly isInline?: boolean | undefined
}

export interface FacetedFilterSelectionInput extends FacetedFilterSelectionStateInput {
  readonly disabled?: boolean | undefined
  readonly closeOnSelect?: boolean | undefined
  readonly onValueChange?: ((nextValues: string[]) => void) | undefined
  readonly onRequestClose?: (() => void) | undefined
  readonly onSelectionLimit?:
    ((event: FacetedFilterSelectionLimitEvent) => void) | undefined
  readonly formatSelectionLimit?:
    ((event: FacetedFilterSelectionLimitEvent) => string) | undefined
}

export interface FacetedFilterSelectionRenderOverride {
  readonly revision: number
  readonly snapshot: FacetedFilterSelectionSnapshot
}

export interface FacetedFilterSelectionRenderState {
  readonly snapshot: FacetedFilterSelectionSnapshot
  readonly boundsWarnings: readonly string[]
  readonly renderOverride: FacetedFilterSelectionRenderOverride | null
}

interface FacetedFilterTransientSelection {
  readonly values: readonly string[]
  readonly baseline: readonly string[]
  readonly min: number
  readonly max: number | undefined
}

export interface FacetedFilterSelectionEffects {
  readonly announce: (text: string) => void
}

export interface FacetedFilterSelectionStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => FacetedFilterSelectionSnapshot
  readonly getStoreRevision: () => number
  readonly getBoundsWarnings: () => readonly string[]
  readonly getItemLock: (
    value: string,
    snapshotOverride?: FacetedFilterSelectionSnapshot,
  ) => FacetedFilterItemLock
  readonly deriveRenderState: (
    input: FacetedFilterSelectionStateInput,
    revision: number,
  ) => FacetedFilterSelectionRenderState
  readonly sync: (input: FacetedFilterSelectionInput) => void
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

function reuseStringSequence(
  prev: readonly string[] | undefined,
  next: readonly string[],
): readonly string[] {
  return prev !== undefined && areSameStringSequence(prev, next) ? prev : next
}

function buildSelectionSnapshot(
  stateInput: FacetedFilterSelectionStateInput,
  bounds: NormalizedFacetSelectionBounds,
  uncontrolledValues: readonly string[],
  transientSelection: FacetedFilterTransientSelection | null,
  prev: FacetedFilterSelectionSnapshot | null,
): {
  readonly snapshot: FacetedFilterSelectionSnapshot
  readonly isTransientValid: boolean
} {
  const selectionMode = stateInput.selectionMode ?? "multiple"
  const isOpen =
    (stateInput.isInline ?? false) ? true : (stateInput.open ?? true)
  const rawCommitted =
    stateInput.value !== undefined
      ? toFacetValuesArray(stateInput.value)
      : uncontrolledValues
  const committedValues = reuseStringSequence(
    prev?.committedValues,
    rawCommitted,
  )
  const isTransientValid =
    transientSelection !== null &&
    isOpen &&
    bounds.isExactCountMultiple &&
    transientSelection.min === bounds.min &&
    transientSelection.max === bounds.max &&
    areFacetStringArraysEqual(committedValues, transientSelection.baseline)

  const draftValues = isTransientValid
    ? reuseStringSequence(prev?.draftValues, transientSelection.values)
    : committedValues
  const draftValueSet =
    prev !== null && prev.draftValues === draftValues
      ? prev.draftValueSet
      : new Set(draftValues)

  const rawReset =
    stateInput.resetValue !== undefined
      ? toFacetValuesArray(stateInput.resetValue)
      : stateInput.defaultValue !== undefined
        ? toFacetValuesArray(stateInput.defaultValue)
        : EMPTY_STRING_VALUES
  const resetValues = reuseStringSequence(prev?.resetValues, rawReset)
  const isResetTargetValid =
    resetValues.length >= bounds.min &&
    (bounds.max === undefined || resetValues.length <= bounds.max)
  const isEmpty = draftValues.length === 0
  const canClear = !isEmpty && bounds.min === 0
  const canClearCommitted = committedValues.length > 0 && bounds.min === 0
  const canReset =
    !areFacetStringArraysEqual(draftValues, resetValues) && isResetTargetValid

  if (
    prev !== null &&
    prev.selectionMode === selectionMode &&
    prev.minSelection === bounds.min &&
    prev.maxSelection === bounds.max &&
    prev.isExactCountMultiple === bounds.isExactCountMultiple &&
    prev.draftValues === draftValues &&
    prev.draftValueSet === draftValueSet &&
    prev.committedValues === committedValues &&
    prev.resetValues === resetValues &&
    prev.isResetTargetValid === isResetTargetValid &&
    prev.isEmpty === isEmpty &&
    prev.canClear === canClear &&
    prev.canClearCommitted === canClearCommitted &&
    prev.canReset === canReset
  ) {
    return { snapshot: prev, isTransientValid }
  }

  return {
    snapshot: {
      selectionMode,
      minSelection: bounds.min,
      maxSelection: bounds.max,
      isExactCountMultiple: bounds.isExactCountMultiple,
      draftValues,
      draftValueSet,
      committedValues,
      resetValues,
      isResetTargetValid,
      isEmpty,
      canClear,
      canClearCommitted,
      canReset,
    },
    isTransientValid,
  }
}

export function createFacetedFilterSelectionStore(
  initialInput: FacetedFilterSelectionInput,
  effects?: FacetedFilterSelectionEffects,
): FacetedFilterSelectionStore {
  let config: FacetedFilterSelectionInput = initialInput
  let currentBounds = normalizeFacetSelectionBounds(
    config.selectionMode ?? "multiple",
    config.minSelection,
    config.maxSelection,
  )
  let uncontrolledValues: readonly string[] = toFacetValuesArray(
    initialInput.defaultValue,
  )
  let transientSelection: FacetedFilterTransientSelection | null = null
  let storeRevision = 0
  let snapshot = buildSelectionSnapshot(
    config,
    currentBounds,
    uncontrolledValues,
    transientSelection,
    null,
  ).snapshot
  const listenerSet = createListenerSet()

  function publishSnapshot(
    nextSnapshot: FacetedFilterSelectionSnapshot,
    bumpRevision: boolean,
  ): void {
    if (nextSnapshot === snapshot) {
      return
    }
    if (bumpRevision) {
      storeRevision += 1
    }
    snapshot = nextSnapshot
    listenerSet.notify()
  }

  function resolveBoundsFor(
    input: FacetedFilterSelectionStateInput,
  ): NormalizedFacetSelectionBounds {
    const mode = input.selectionMode ?? "multiple"
    return mode === (config.selectionMode ?? "multiple") &&
      input.minSelection === config.minSelection &&
      input.maxSelection === config.maxSelection
      ? currentBounds
      : normalizeFacetSelectionBounds(
          mode,
          input.minSelection,
          input.maxSelection,
        )
  }

  function notifySelectionLimit(
    reason: FacetedFilterSelectionLimitReason,
    value?: string,
    count?: number,
  ): void {
    const event: FacetedFilterSelectionLimitEvent = {
      reason,
      limit:
        reason === "min-blocked" || reason === "min-reached"
          ? currentBounds.min
          : (currentBounds.max ?? 1),
      count: count ?? snapshot.draftValues.length,
      value,
    }
    config.onSelectionLimit?.(event)
    effects?.announce(
      config.formatSelectionLimit
        ? config.formatSelectionLimit(event)
        : defaultFormatSelectionLimit(event),
    )
  }

  function applyTransientValues(nextValues: readonly string[]): void {
    const candidate: FacetedFilterTransientSelection = {
      values: nextValues,
      baseline: snapshot.committedValues,
      min: currentBounds.min,
      max: currentBounds.max,
    }
    const { snapshot: nextSnapshot, isTransientValid } = buildSelectionSnapshot(
      config,
      currentBounds,
      uncontrolledValues,
      candidate,
      snapshot,
    )
    if (!isTransientValid) {
      return
    }
    transientSelection = candidate
    publishSnapshot(nextSnapshot, true)
  }

  function commitValues(nextValues: string[]): void {
    const hadTransient = transientSelection !== null
    transientSelection = null
    let didChangeStoreState = hadTransient
    if (config.value === undefined) {
      const normalized =
        nextValues.length === 0 ? EMPTY_STRING_VALUES : nextValues
      if (!areSameStringSequence(uncontrolledValues, normalized)) {
        uncontrolledValues = normalized
        didChangeStoreState = true
      }
    }
    if (didChangeStoreState) {
      const { snapshot: nextSnapshot } = buildSelectionSnapshot(
        config,
        currentBounds,
        uncontrolledValues,
        transientSelection,
        snapshot,
      )
      publishSnapshot(nextSnapshot, true)
    }
    config.onValueChange?.(nextValues)
  }

  function select(rawNextValues: readonly string[]): void {
    const transition = resolveFacetSelectionTransition(
      config,
      currentBounds,
      snapshot,
      rawNextValues,
    )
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
          config.onRequestClose?.()
        }
        return
      default: {
        const _exhaustive: never = transition
        void _exhaustive
      }
    }
  }

  function toggle(value: string): void {
    select(
      snapshot.draftValueSet.has(value)
        ? snapshot.draftValues.filter((entry) => entry !== value)
        : [...snapshot.draftValues, value],
    )
  }

  function clear(): void {
    if (!(config.disabled ?? false) && snapshot.canClear) {
      commitValues([])
    }
  }

  function clearCommitted(): void {
    if (!(config.disabled ?? false) && snapshot.canClearCommitted) {
      commitValues([])
    }
  }

  function reset(): void {
    if (!(config.disabled ?? false) && snapshot.canReset) {
      commitValues([...snapshot.resetValues])
    }
  }

  return {
    subscribe: listenerSet.subscribe,
    getSnapshot: () => snapshot,
    getStoreRevision: () => storeRevision,
    getBoundsWarnings: () => currentBounds.warnings,
    getItemLock: (value, snapshotOverride) =>
      resolveFacetItemLock(snapshotOverride ?? snapshot, value),
    deriveRenderState(stateInput, revision) {
      const bounds = resolveBoundsFor(stateInput)
      const { snapshot: nextSnapshot } = buildSelectionSnapshot(
        stateInput,
        bounds,
        uncontrolledValues,
        transientSelection,
        snapshot,
      )
      return {
        snapshot: nextSnapshot,
        boundsWarnings: bounds.warnings,
        renderOverride:
          nextSnapshot === snapshot
            ? null
            : { revision, snapshot: nextSnapshot },
      }
    },
    sync(nextInput) {
      currentBounds = resolveBoundsFor(nextInput)
      config = nextInput
      const { snapshot: nextSnapshot, isTransientValid } =
        buildSelectionSnapshot(
          config,
          currentBounds,
          uncontrolledValues,
          transientSelection,
          snapshot,
        )
      if (transientSelection !== null && !isTransientValid) {
        transientSelection = null
      }
      publishSnapshot(nextSnapshot, false)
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

export interface FacetedFilterQueryProjectionInput {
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

export interface FacetedFilterQueryProjection {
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
