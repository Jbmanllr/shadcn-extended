"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"

import {
  isGroupedFacetItems,
  type FacetGroup,
  type FacetHighlightDetails,
  type FacetHighlightReason,
  type FacetInputChangeReason,
  type FacetItemCollection,
  type FacetOption,
  type FacetVirtualModel,
} from "@/lib/facet-items"

declare const process: {
  readonly env: {
    readonly NODE_ENV?: string
  }
}

export function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

function mergeRefs<T>(
  ...refs: ReadonlyArray<Ref<T> | undefined>
): (value: T | null) => () => void {
  return (value: T | null) => {
    const cleanups: Array<() => void> = []

    for (const ref of refs) {
      if (ref == null) {
        continue
      }
      if (typeof ref === "function") {
        const cleanup = ref(value)
        if (typeof cleanup === "function") {
          cleanups.push(cleanup)
        } else if (value !== null) {
          cleanups.push(() => {
            ref(null)
          })
        }
      } else {
        ref.current = value
        if (value !== null) {
          cleanups.push(() => {
            ref.current = null
          })
        }
      }
    }

    return () => {
      for (const cleanup of cleanups) {
        cleanup()
      }
    }
  }
}

export function scrollElementWithinContainer(
  element: HTMLElement,
  container: HTMLElement,
  block: ScrollLogicalPosition = "nearest",
): void {
  const containerRect = container.getBoundingClientRect()
  const elementRect = element.getBoundingClientRect()
  const viewTop = containerRect.top + container.clientTop
  const viewBottom = viewTop + container.clientHeight

  if (block === "start") {
    container.scrollTop += elementRect.top - viewTop
    return
  }
  if (block === "end") {
    container.scrollTop += elementRect.bottom - viewBottom
    return
  }
  if (block === "center") {
    const elementCenter = elementRect.top + elementRect.height / 2
    const viewCenter = viewTop + container.clientHeight / 2
    container.scrollTop += elementCenter - viewCenter
    return
  }

  if (elementRect.top < viewTop) {
    container.scrollTop += elementRect.top - viewTop
  } else if (elementRect.bottom > viewBottom) {
    container.scrollTop += elementRect.bottom - viewBottom
  }
}

/**
 * Confines `scrollIntoView` calls on inline `<FacetedFilterItem>` options to the
 * filter's own scroll viewport so `@base-ui/react`'s initial selected-item sync
 * (and keyboard navigation inside bounded lists) never hijacks host `window.scrollY`.
 * Falls back to native ancestor scrolling only when focus is actively inside the
 * inline filter panel and the list viewport itself does not overflow.
 */
export function attachInlineScrollIntoViewGuard(
  node: HTMLElement,
  getScrollElement: () => HTMLElement | null,
): () => void {
  if (typeof node.scrollIntoView !== "function") {
    return () => {}
  }

  const hadOwn = Object.hasOwn(node, "scrollIntoView")
  const originalScrollIntoView = node.scrollIntoView

  const scopedScrollIntoView: Element["scrollIntoView"] = (arg) => {
    const block: ScrollLogicalPosition =
      typeof arg === "object" && arg !== null
        ? (arg.block ?? "start")
        : arg === false
          ? "end"
          : "start"
    const scrollContainer = getScrollElement()
    if (
      scrollContainer !== null &&
      scrollContainer.scrollHeight > scrollContainer.clientHeight
    ) {
      scrollElementWithinContainer(node, scrollContainer, block)
      return
    }
    const panel = node.closest('[data-slot="faceted-filter-inline"]')
    const root = node.getRootNode()
    const activeEl =
      typeof ShadowRoot !== "undefined" && root instanceof ShadowRoot
        ? root.activeElement
        : node.ownerDocument.activeElement
    if (panel !== null && activeEl !== null && panel.contains(activeEl)) {
      originalScrollIntoView.call(node, arg)
    }
  }

  node.scrollIntoView = scopedScrollIntoView
  return () => {
    if (node.scrollIntoView !== scopedScrollIntoView) {
      return
    }
    if (hadOwn) {
      node.scrollIntoView = originalScrollIntoView
    } else {
      Reflect.deleteProperty(node, "scrollIntoView")
    }
  }
}

export function useMergedRefs<T>(
  refA: Ref<T> | undefined,
  refB?: Ref<T> | undefined,
  refC?: Ref<T> | undefined,
  refD?: Ref<T> | undefined,
): (value: T | null) => () => void {
  return useMemo(
    () => mergeRefs(refA, refB, refC, refD),
    [refA, refB, refC, refD],
  )
}

interface TitleRegistrationEntry {
  readonly id?: string | undefined
}

export interface TitleRegistryResult {
  readonly titleIds: readonly string[]
  readonly titleId: string | null
  readonly hasMountedTitle: boolean
  readonly registerTitle: (id?: string) => () => void
}

export function useTitleRegistry(): TitleRegistryResult {
  const [entries, setEntries] = useState<readonly TitleRegistrationEntry[]>(
    () => [],
  )

  const registerTitle = useCallback((id?: string) => {
    const entry: TitleRegistrationEntry = { id }
    setEntries((previous) => {
      if (id !== undefined && previous.some((item) => item.id === id)) {
        return previous
      }
      return [...previous, entry]
    })

    let unregistered = false
    return () => {
      if (unregistered) {
        return
      }
      unregistered = true
      setEntries((previous) => {
        const next =
          id !== undefined
            ? previous.filter((item) => item.id !== id)
            : previous.filter((item) => item !== entry)
        return next.length === previous.length ? previous : next
      })
    }
  }, [])

  const titleIds = useMemo<readonly string[]>(() => {
    const ids: string[] = []
    for (const entry of entries) {
      if (entry.id !== undefined) {
        ids.push(entry.id)
      }
    }
    return ids
  }, [entries])

  return {
    titleIds,
    titleId: titleIds[0] ?? null,
    hasMountedTitle: entries.length > 0,
    registerTitle,
  }
}

export type FacetedFilterSelectionMode = "multiple" | "single"

export type FacetedFilterSelectedOrder =
  "natural" | "pinned-on-open" | "pinned-unmatched"

export type FacetedFilterSurfaceKind = "popover" | "drawer" | "sheet" | "inline"

export type FacetedFilterPickerSurface = "native" | "drawer" | "sheet"

export type FacetedFilterSelectionLimitReason =
  "min-reached" | "min-blocked" | "max-reached" | "max-blocked"

export interface FacetedFilterSelectionLimitEvent {
  readonly reason: FacetedFilterSelectionLimitReason
  readonly limit: number
  readonly count: number
  readonly value?: string | undefined
}

export type FacetedFilterItemLock = "min" | "max" | undefined

export interface NormalizedFacetSelectionBounds {
  readonly min: number
  readonly max: number | undefined
  readonly isExactCountMultiple: boolean
  readonly warnings: readonly string[]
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

export function defaultFormatSelectionLimit(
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

export function hasOptionMetadataChanged(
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

export type OrderedFacetDataResult =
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

export function resolveFacetItemLock(params: {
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
    return minSelection === 1 && isSelected ? "min" : undefined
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
  if (
    isGroupedFacetItems(items as readonly FacetGroup<FacetOption<string>>[])
  ) {
    let total = 0
    for (const group of items as readonly FacetGroup<FacetOption<string>>[]) {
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

const MAX_ACTIVE_INDEX_SYNC_FRAMES = 4

export function scheduleFacetSyncFrames(
  attemptSync: () => boolean,
  deferToNextFrame = false,
): () => void {
  if (!deferToNextFrame && attemptSync()) {
    return () => {}
  }

  if (typeof requestAnimationFrame !== "function") {
    attemptSync()
    return () => {}
  }

  let cancelled = false
  let frameId: number | null = null
  let remainingFrames = MAX_ACTIVE_INDEX_SYNC_FRAMES

  const tick = () => {
    frameId = null
    if (cancelled) {
      return
    }
    if (attemptSync()) {
      return
    }
    remainingFrames -= 1
    if (remainingFrames > 0) {
      frameId = requestAnimationFrame(tick)
    }
  }

  frameId = requestAnimationFrame(tick)

  return () => {
    cancelled = true
    if (frameId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(frameId)
      frameId = null
    }
  }
}

export function extractFacetErrorAnnouncement(
  error: unknown,
  errorLabel: ReactNode | ((err: unknown) => ReactNode) | undefined,
): string {
  if (typeof errorLabel === "string" && errorLabel.length > 0) {
    return errorLabel
  }
  if (typeof errorLabel === "function") {
    const rendered = errorLabel(error)
    if (typeof rendered === "string" && rendered.length > 0) {
      return rendered
    }
  }
  if (error instanceof Error && error.message.length > 0) {
    return `Failed to load more options: ${error.message}`
  }
  return "Failed to load more options."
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
  if (isGroupedFacetItems(filtered as readonly FacetGroup<TItem>[])) {
    const leaves: TItem[] = []
    for (const group of filtered as readonly FacetGroup<TItem>[]) {
      for (const item of group.items) {
        leaves.push(item)
      }
    }
    return leaves
  }
  return filtered as readonly TItem[]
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

export function findCyclicTypeaheadMatchIndex<T>(
  items: readonly T[],
  currentIndex: number,
  query: string,
  getLabel: (item: T) => string,
  startsWith: (label: string, query: string) => boolean,
): number {
  if (items.length === 0) {
    return -1
  }
  const startIndex =
    query.length === 1 && currentIndex >= 0
      ? (currentIndex + 1) % items.length
      : Math.max(0, currentIndex)

  for (let offset = 0; offset < items.length; offset += 1) {
    const candidateIndex = (startIndex + offset) % items.length
    const candidate = items[candidateIndex]
    if (candidate !== undefined && startsWith(getLabel(candidate), query)) {
      return candidateIndex
    }
  }
  return -1
}

export interface FacetedFilterContextValue {
  readonly state: FacetedFilterPublicState
  readonly actions: FacetedFilterPublicActions
  readonly meta: FacetedFilterPublicMeta
}

export function resolveFacetContentAriaProps({
  ariaLabel,
  ariaLabelledBy,
  hasTitle,
  title,
  name,
}: {
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly hasTitle: boolean
  readonly title: ReactNode | undefined
  readonly name: string | undefined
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
      typeof title === "string" && title.length > 0
        ? title
        : (name ?? "Filter options")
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

export interface FacetedFilterHighlightListenerMeta {
  readonly suppressAutoScroll?: boolean | undefined
}

export interface FacetedFilterHighlightListener {
  (
    value: string | undefined,
    details: FacetHighlightDetails,
    meta?: FacetedFilterHighlightListenerMeta,
  ): void
}

export interface FacetedFilterSearchlessTypeaheadHandler {
  (query: string, event: KeyboardEvent): boolean
}

export interface FacetedFilterVirtualKeyDownHandler {
  (event: KeyboardEvent, source: "input" | "list"): boolean
}

export interface FacetedFilterVirtualWindowSnapshot {
  readonly lastRenderedLeafIndex: number
  readonly leafCount: number
}

export interface FacetedFilterVirtualWindowListener {
  (snapshot: FacetedFilterVirtualWindowSnapshot): void
}

export interface FacetedFilterSyncActiveIndexOptions {
  readonly reason?: FacetHighlightReason | undefined
  readonly suppressAutoScroll?: boolean | undefined
}

export interface FacetedFilterInternalBridge {
  readonly scrollContainerRef: RefObject<HTMLDivElement | null>
  readonly attachInput: (element: HTMLInputElement | null) => void
  readonly attachList: (element: HTMLDivElement | null) => void
  readonly attachScrollContainer: (element: HTMLDivElement | null) => void
  readonly getInputElement: () => HTMLInputElement | null
  readonly getListElement: () => HTMLDivElement | null
  readonly getInitialFocusTarget: () => HTMLElement | null
  readonly focusFallbackTarget: () => void
  readonly getScrollElement: () => HTMLDivElement | null
  readonly getActiveIndex: () => number
  readonly syncActiveIndex: (
    targetIndex: number,
    options?: FacetedFilterSyncActiveIndexOptions,
  ) => boolean
  readonly registerVirtualScroller: (
    scroller: (
      leafIndex: number,
      align?: FacetedFilterVirtualScrollAlign,
    ) => void,
  ) => () => void
  readonly scrollToLeafIndex: (
    leafIndex: number,
    align?: FacetedFilterVirtualScrollAlign,
  ) => boolean
  readonly registerSearchlessTypeahead: (
    handler: FacetedFilterSearchlessTypeaheadHandler,
  ) => () => void
  readonly runSearchlessTypeahead: (
    query: string,
    event: KeyboardEvent,
  ) => boolean
  readonly registerVirtualKeyDown: (
    handler: FacetedFilterVirtualKeyDownHandler,
  ) => () => void
  readonly runVirtualKeyDown: (
    event: KeyboardEvent,
    source: "input" | "list",
  ) => boolean
  readonly registerVirtualWindowListener: (
    listener: FacetedFilterVirtualWindowListener,
  ) => () => void
  readonly notifyVirtualWindow: (
    lastRenderedLeafIndex: number,
    leafCount: number,
  ) => void
  readonly getLastVirtualWindow: () => FacetedFilterVirtualWindowSnapshot | null
}

export interface FacetedFilterBridgeControllerResult {
  readonly bridgeValue: FacetedFilterInternalBridge
  readonly scrollContainerElement: HTMLDivElement | null
  readonly registerHighlightListener: (
    listener: FacetedFilterHighlightListener,
  ) => () => void
  readonly emitItemHighlight: (
    value: string | undefined,
    details: FacetHighlightDetails,
  ) => void
}

export function useFacetedFilterBridgeController(
  getOnItemHighlighted: () =>
    | ((value: string | undefined, details: FacetHighlightDetails) => void)
    | undefined,
): FacetedFilterBridgeControllerResult {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const [scrollContainerElement, setScrollContainerElement] =
    useState<HTMLDivElement | null>(null)
  const activeIndexRef = useRef<number>(-1)
  const programmaticHighlightRef = useRef<{
    readonly reason: FacetHighlightReason
    readonly suppressAutoScroll: boolean
  } | null>(null)
  const virtualScrollerRef = useRef<
    | ((leafIndex: number, align?: FacetedFilterVirtualScrollAlign) => void)
    | null
  >(null)
  const searchlessTypeaheadHandlerRef =
    useRef<FacetedFilterSearchlessTypeaheadHandler | null>(null)
  const virtualKeyDownHandlerRef =
    useRef<FacetedFilterVirtualKeyDownHandler | null>(null)
  const highlightListenersRef = useRef<Set<FacetedFilterHighlightListener>>(
    new Set(),
  )
  const virtualWindowListenersRef = useRef<
    Set<FacetedFilterVirtualWindowListener>
  >(new Set())
  const lastVirtualWindowRef =
    useRef<FacetedFilterVirtualWindowSnapshot | null>(null)
  const getOnItemHighlightedRef = useRef(getOnItemHighlighted)

  useIsomorphicLayoutEffect(() => {
    getOnItemHighlightedRef.current = getOnItemHighlighted
  })

  const attachInput = useCallback((element: HTMLInputElement | null) => {
    inputRef.current = element
  }, [])

  const attachList = useCallback((element: HTMLDivElement | null) => {
    listRef.current = element
  }, [])

  const attachScrollContainer = useCallback(
    (element: HTMLDivElement | null) => {
      scrollContainerRef.current = element
      setScrollContainerElement((prev) => (prev === element ? prev : element))
    },
    [],
  )

  const getInputElement = useCallback(() => inputRef.current, [])
  const getListElement = useCallback(() => listRef.current, [])

  const getInitialFocusTarget = useCallback(
    () => inputRef.current ?? listRef.current,
    [],
  )

  const focusFallbackTarget = useCallback(() => {
    const target = inputRef.current ?? listRef.current
    if (target !== null && target.isConnected) {
      target.focus()
    }
  }, [])

  const getScrollElement = useCallback(() => scrollContainerRef.current, [])
  const getActiveIndex = useCallback(() => activeIndexRef.current, [])

  const syncActiveIndex = useCallback(
    (
      targetIndex: number,
      options?: FacetedFilterSyncActiveIndexOptions,
    ): boolean => {
      const listEl = listRef.current
      if (listEl === null || targetIndex < 0) {
        return false
      }
      const indexedOption = listEl.querySelector<HTMLElement>(
        `[role="option"][data-faceted-filter-index="${targetIndex}"]`,
      )
      const optionEl =
        indexedOption ??
        listEl.querySelectorAll<HTMLElement>('[role="option"]')[targetIndex] ??
        null
      if (optionEl === null || !optionEl.isConnected) {
        return false
      }

      const desiredReason = options?.reason ?? "keyboard"
      const suppressAutoScroll = options?.suppressAutoScroll ?? true
      if (desiredReason === "keyboard") {
        const keyHost = inputRef.current ?? listEl
        keyHost.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Shift",
            bubbles: true,
            cancelable: true,
          }),
        )
      }
      programmaticHighlightRef.current = {
        reason: desiredReason,
        suppressAutoScroll,
      }
      try {
        optionEl.dispatchEvent(
          new MouseEvent("mousemove", {
            bubbles: true,
            cancelable: true,
            movementX: 1,
            movementY: 0,
          }),
        )
      } finally {
        programmaticHighlightRef.current = null
      }

      return (
        activeIndexRef.current === targetIndex ||
        optionEl.hasAttribute("data-highlighted")
      )
    },
    [],
  )

  const registerVirtualScroller = useCallback(
    (
      scroller: (
        leafIndex: number,
        align?: FacetedFilterVirtualScrollAlign,
      ) => void,
    ) => {
      virtualScrollerRef.current = scroller
      return () => {
        if (virtualScrollerRef.current === scroller) {
          virtualScrollerRef.current = null
        }
      }
    },
    [],
  )

  const scrollToLeafIndex = useCallback(
    (
      leafIndex: number,
      align: FacetedFilterVirtualScrollAlign = "auto",
    ): boolean => {
      if (leafIndex < 0) {
        return false
      }
      if (virtualScrollerRef.current !== null) {
        virtualScrollerRef.current(leafIndex, align)
        return true
      }
      const listEl = listRef.current
      if (listEl === null) {
        return false
      }
      const indexedOption = listEl.querySelector<HTMLElement>(
        `[role="option"][data-faceted-filter-index="${leafIndex}"]`,
      )
      const optionEl =
        indexedOption ??
        listEl.querySelectorAll<HTMLElement>('[role="option"]')[leafIndex] ??
        null
      if (optionEl !== null) {
        const block =
          align === "start" ? "start" : align === "end" ? "end" : "nearest"
        const scrollContainer = scrollContainerRef.current
        if (
          scrollContainer !== null &&
          scrollContainer.scrollHeight > scrollContainer.clientHeight
        ) {
          scrollElementWithinContainer(optionEl, scrollContainer, block)
          return true
        }
        if (typeof optionEl.scrollIntoView === "function") {
          optionEl.scrollIntoView({ block })
          return true
        }
      }
      return false
    },
    [],
  )

  const registerSearchlessTypeahead = useCallback(
    (handler: FacetedFilterSearchlessTypeaheadHandler) => {
      searchlessTypeaheadHandlerRef.current = handler
      return () => {
        if (searchlessTypeaheadHandlerRef.current === handler) {
          searchlessTypeaheadHandlerRef.current = null
        }
      }
    },
    [],
  )

  const runSearchlessTypeahead = useCallback(
    (query: string, event: KeyboardEvent): boolean =>
      searchlessTypeaheadHandlerRef.current?.(query, event) ?? false,
    [],
  )

  const registerVirtualKeyDown = useCallback(
    (handler: FacetedFilterVirtualKeyDownHandler) => {
      virtualKeyDownHandlerRef.current = handler
      return () => {
        if (virtualKeyDownHandlerRef.current === handler) {
          virtualKeyDownHandlerRef.current = null
        }
      }
    },
    [],
  )

  const runVirtualKeyDown = useCallback(
    (event: KeyboardEvent, source: "input" | "list"): boolean =>
      virtualKeyDownHandlerRef.current?.(event, source) ?? false,
    [],
  )

  const registerHighlightListener = useCallback(
    (listener: FacetedFilterHighlightListener) => {
      highlightListenersRef.current.add(listener)
      return () => {
        highlightListenersRef.current.delete(listener)
      }
    },
    [],
  )

  const emitItemHighlight = useCallback(
    (value: string | undefined, details: FacetHighlightDetails) => {
      activeIndexRef.current = details.index
      const override = programmaticHighlightRef.current
      const effectiveDetails: FacetHighlightDetails =
        override !== null
          ? {
              reason: override.reason,
              index: details.index,
              event: details.event,
            }
          : details
      const listenerMeta: FacetedFilterHighlightListenerMeta | undefined =
        override !== null
          ? { suppressAutoScroll: override.suppressAutoScroll }
          : undefined
      getOnItemHighlightedRef.current()?.(value, effectiveDetails)
      for (const listener of highlightListenersRef.current) {
        listener(value, effectiveDetails, listenerMeta)
      }
    },
    [],
  )

  const registerVirtualWindowListener = useCallback(
    (listener: FacetedFilterVirtualWindowListener) => {
      virtualWindowListenersRef.current.add(listener)
      return () => {
        virtualWindowListenersRef.current.delete(listener)
      }
    },
    [],
  )

  const notifyVirtualWindow = useCallback(
    (lastRenderedLeafIndex: number, leafCount: number) => {
      const snapshot: FacetedFilterVirtualWindowSnapshot = {
        lastRenderedLeafIndex,
        leafCount,
      }
      lastVirtualWindowRef.current = snapshot
      for (const listener of virtualWindowListenersRef.current) {
        listener(snapshot)
      }
    },
    [],
  )

  const getLastVirtualWindow = useCallback(
    () => lastVirtualWindowRef.current,
    [],
  )

  const bridgeValue = useMemo<FacetedFilterInternalBridge>(
    () => ({
      scrollContainerRef,
      attachInput,
      attachList,
      attachScrollContainer,
      getInputElement,
      getListElement,
      getInitialFocusTarget,
      focusFallbackTarget,
      getScrollElement,
      getActiveIndex,
      syncActiveIndex,
      registerVirtualScroller,
      scrollToLeafIndex,
      registerSearchlessTypeahead,
      runSearchlessTypeahead,
      registerVirtualKeyDown,
      runVirtualKeyDown,
      registerVirtualWindowListener,
      notifyVirtualWindow,
      getLastVirtualWindow,
    }),
    [
      attachInput,
      attachList,
      attachScrollContainer,
      focusFallbackTarget,
      getActiveIndex,
      getInitialFocusTarget,
      getInputElement,
      getLastVirtualWindow,
      getListElement,
      getScrollElement,
      notifyVirtualWindow,
      registerSearchlessTypeahead,
      registerVirtualKeyDown,
      registerVirtualScroller,
      registerVirtualWindowListener,
      runSearchlessTypeahead,
      runVirtualKeyDown,
      scrollToLeafIndex,
      syncActiveIndex,
    ],
  )

  return {
    bridgeValue,
    scrollContainerElement,
    registerHighlightListener,
    emitItemHighlight,
  }
}
