"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import {
  EMPTY_STRING_VALUES,
  areFacetStringArraysEqual,
  buildOrderedFacetData,
  computeFacetAriaSetSize,
  countFacetLeafItems,
  defaultFormatSelectionLimit,
  hasOptionMetadataChanged,
  isDevEnvironment,
  isFacetValueValidForBounds,
  mapBaseHighlightReason,
  mapBaseInputReason,
  normalizeFacetSelectionBounds,
  resolveFacetItemLock,
  toFacetValuesArray,
  useFacetedFilterBridgeController,
  type FacetedFilterContextValue,
  type FacetedFilterHighlightListener,
  type FacetedFilterInternalBridge,
  type FacetedFilterItemLock,
  type FacetedFilterPickerSurface,
  type FacetedFilterSelectedOrder,
  type FacetedFilterSelectionLimitEvent,
  type FacetedFilterSelectionLimitReason,
  type FacetedFilterSelectionMode,
  type FacetedFilterSurfaceKind,
} from "@/lib/faceted-filter-helpers"
import {
  createFacetItems,
  isFacetItemCollection,
  type FacetGroup,
  type FacetHighlightDetails,
  type FacetInputChangeDetails,
  type FacetInputChangeReason,
  type FacetItemCollection,
  type FacetOption,
} from "@/lib/facet-items"
import {
  useIsomorphicLayoutEffect,
  useSlotPresence,
  useSlotRegistrationStore,
  useTitleRegistrySelector,
  useTitleRegistryStore,
  type SlotRegistrationStore,
  type TitleRegistrySnapshot,
  type TitleRegistryStore,
} from "@/lib/react-utils"

export type FacetedFilterActions = PopoverPrimitive.Root.Actions

export type FacetedFilterOpenChangeDetails =
  PopoverPrimitive.Root.ChangeEventDetails

export interface FacetedFilterRenderTriggerProps {
  readonly disabled: boolean
  readonly active: boolean
  readonly render?: PopoverPrimitive.Trigger.Props["render"]
  readonly nativeButton?: boolean | undefined
  readonly className?: string | undefined
  readonly triggerProps?:
    | Omit<ComponentProps<"button">, "className" | "disabled" | "children">
    | undefined
  readonly children?: ReactNode | undefined
}

export interface FacetedFilterRenderScrollWrapperProps extends Omit<
  ComponentProps<"div">,
  "className" | "children" | "ref"
> {
  readonly children: ReactNode
  readonly className?: string | undefined
  readonly scrollRef?: Ref<HTMLDivElement> | undefined
}

export interface FacetedFilterRenderFooterWrapperProps extends Omit<
  ComponentProps<"div">,
  "className" | "children"
> {
  readonly children: ReactNode
  readonly className?: string | undefined
}

export interface FacetedFilterRenderTitleProps extends Omit<
  PopoverPrimitive.Title.Props,
  "id" | "ref"
> {
  readonly id: string
  readonly titleRef: Ref<HTMLHeadingElement>
}

export interface FacetedFilterCoreActions {
  readonly resetInputOnClose: () => void
}

/**
 * Static surface & render adapter seam injected by `FacetedFilter`,
 * `FacetedFilterInline`, and `ResponsiveFacetedFilter` so one Combobox engine
 * serves every surface without importing `responsive-overlay` or
 * `selection-commit` and without invalidating `FacetedFilterMetaContext` on
 * selection edits.
 */
export interface FacetedFilterRenderAdapter {
  readonly surface?: FacetedFilterSurfaceKind | undefined
  readonly pickerSurface?: FacetedFilterPickerSurface | undefined
  readonly isCoarse?: boolean | undefined
  readonly isHubMode?: boolean | undefined
  readonly isHubAdapted?: boolean | undefined
  readonly renderInputWrapper?: ((children: ReactNode) => ReactNode) | undefined
  readonly renderScrollWrapper?:
    ((props: FacetedFilterRenderScrollWrapperProps) => ReactNode) | undefined
  readonly renderFooterWrapper?:
    ((props: FacetedFilterRenderFooterWrapperProps) => ReactNode) | undefined
  readonly renderTriggerPrimitive?:
    ((props: FacetedFilterRenderTriggerProps) => ReactNode) | undefined
  readonly renderHeaderPrimitive?:
    ((props: ComponentProps<"div">) => ReactNode) | undefined
  readonly renderTitlePrimitive?:
    ((props: FacetedFilterRenderTitleProps) => ReactNode) | undefined
  readonly renderDescriptionPrimitive?:
    ((props: PopoverPrimitive.Description.Props) => ReactNode) | undefined
  readonly renderClosePrimitive?:
    ((props: PopoverPrimitive.Close.Props) => ReactNode) | undefined
}

export interface FacetedFilterInternalState {
  readonly name: string | undefined
  readonly title: ReactNode | undefined
  readonly icon: ReactNode | undefined
  readonly selectionMode: FacetedFilterSelectionMode
  readonly surface: FacetedFilterSurfaceKind
  readonly pickerSurface: FacetedFilterPickerSurface
  readonly isInline: boolean
  readonly isCoarse: boolean
  readonly isHubMode: boolean
  readonly isHubAdapted: boolean
  readonly commitMode: "immediate" | "staged"
  readonly open: boolean
  readonly disabled: boolean
  readonly virtualized: boolean
  readonly resetValues: readonly string[]
  readonly isResetTargetValid: boolean
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly isExactCountMultiple: boolean
}

export interface FacetedFilterSelectionState {
  readonly draftValues: readonly string[]
  readonly draftValueSet: ReadonlySet<string>
  readonly committedValues: readonly string[]
  readonly isEmpty: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly resolveItem: (value: string) => FacetOption<string> | undefined
  readonly resolveLabel: (value: string) => string
}

interface FacetedFilterSelectionStoreSnapshot {
  readonly selectionMode: FacetedFilterSelectionMode
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly isExactCountMultiple: boolean
  readonly draftValues: readonly string[]
  readonly draftValueSet: ReadonlySet<string>
  readonly committedValues: readonly string[]
  readonly isEmpty: boolean
  readonly canClear: boolean
  readonly canReset: boolean
}

interface FacetedFilterSelectionStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => FacetedFilterSelectionStoreSnapshot
  readonly getItemLock: (value: string) => FacetedFilterItemLock
  readonly update: (next: FacetedFilterSelectionStoreSnapshot) => void
}

function createFacetedFilterSelectionStore(
  initialSnapshot: FacetedFilterSelectionStoreSnapshot,
): FacetedFilterSelectionStore {
  let snapshot = initialSnapshot
  const listeners = new Set<() => void>()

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
    update(next) {
      if (
        snapshot.selectionMode === next.selectionMode &&
        snapshot.minSelection === next.minSelection &&
        snapshot.maxSelection === next.maxSelection &&
        snapshot.isExactCountMultiple === next.isExactCountMultiple &&
        snapshot.draftValues === next.draftValues &&
        snapshot.draftValueSet === next.draftValueSet &&
        snapshot.committedValues === next.committedValues &&
        snapshot.isEmpty === next.isEmpty &&
        snapshot.canClear === next.canClear &&
        snapshot.canReset === next.canReset
      ) {
        return
      }
      snapshot = next
      for (const listener of listeners) {
        listener()
      }
    },
  }
}

export interface FacetedFilterQueryState {
  readonly inputValue: string
  readonly isLoading: boolean
  readonly isLoadingControlled: boolean
  readonly isInitialLoading: boolean
  readonly isRefetching: boolean
  readonly hasError: boolean
  readonly error: unknown
  readonly hasMore: boolean
  readonly isIncomplete: boolean
  readonly isLoadingMore: boolean
  readonly loadMoreError: unknown
  readonly hasLoadMoreError: boolean
  readonly totalCount: number | undefined
  readonly ariaSetSize: number | undefined
  readonly pinnedOutOfWindowCount: number
  readonly displayedLeafCount: number
  readonly comboboxItems:
    | ReturnType<typeof Combobox.createItems<FacetOption<string>, string>>
    | undefined
  readonly comboboxFilteredItems:
    | readonly FacetOption<string>[]
    | readonly FacetGroup<FacetOption<string>>[]
    | undefined
}

interface FacetedFilterAnnouncementSnapshot {
  readonly seq: number
  readonly text: string
}

interface FacetedFilterAnnouncementStore {
  readonly getSnapshot: () => FacetedFilterAnnouncementSnapshot
  readonly subscribe: (listener: () => void) => () => void
  readonly announce: (text: string) => void
}

const INITIAL_ANNOUNCEMENT_SNAPSHOT: FacetedFilterAnnouncementSnapshot =
  Object.freeze({ seq: 0, text: "" })

function createFacetedFilterAnnouncementStore(): FacetedFilterAnnouncementStore {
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

interface FacetedFilterInternalActions {
  readonly handleComboboxValueChange: (nextValues: string[]) => void
  readonly handleInputValueChange: (
    nextQuery: string,
    details: FacetInputChangeDetails,
  ) => void
  readonly clearQuery: (reason?: FacetInputChangeReason, event?: Event) => void
  readonly selectValues: (nextValues: readonly string[]) => void
  readonly toggleValue: (value: string) => void
  readonly clear: () => void
  readonly reset: () => void
  readonly retry: () => void
  readonly loadMore: () => void
  readonly retryLoadMore: () => void
  readonly requestClose: () => void
  readonly announce: (text: string) => void
  readonly notifySelectionLimit: (
    reason: FacetedFilterSelectionLimitReason,
    value?: string,
    count?: number,
  ) => void
  readonly registerTitle: (id?: string) => () => void
  readonly registerInput: () => () => void
  readonly registerHighlightListener: (
    listener: FacetedFilterHighlightListener,
  ) => () => void
  readonly emitItemHighlight: (
    value: string | undefined,
    details: FacetHighlightDetails,
  ) => void
}

interface FacetedFilterInternalMeta extends FacetedFilterInternalBridge {
  readonly collection: FacetItemCollection<FacetOption<string>, string> | null
  readonly filter:
    null | ((item: FacetOption<string>, query: string) => boolean) | undefined
  readonly locale: Intl.LocalesArgument | undefined
  readonly adapter: FacetedFilterRenderAdapter
  readonly titleRegistryStore: TitleRegistryStore
  readonly inputSlotStore: SlotRegistrationStore
}

interface FacetedFilterInternalContextValue {
  readonly state: FacetedFilterInternalState
  readonly selection: FacetedFilterSelectionState
  readonly queryState: FacetedFilterQueryState
  readonly actions: FacetedFilterInternalActions
  readonly meta: FacetedFilterInternalMeta
}

const FACETED_FILTER_CONTEXT_ERROR =
  "FacetedFilter sub-components must be used within <FacetedFilter>, <FacetedFilterInline>, or <ResponsiveFacetedFilter>."

const FacetedFilterStateContext =
  createContext<FacetedFilterInternalState | null>(null)
const FacetedFilterSelectionContext =
  createContext<FacetedFilterSelectionState | null>(null)
const FacetedFilterSelectionStoreContext =
  createContext<FacetedFilterSelectionStore | null>(null)
const FacetedFilterQueryStateContext =
  createContext<FacetedFilterQueryState | null>(null)
const FacetedFilterAnnouncementContext =
  createContext<FacetedFilterAnnouncementStore | null>(null)
const FacetedFilterActionsContext =
  createContext<FacetedFilterInternalActions | null>(null)
const FacetedFilterBridgeContext =
  createContext<FacetedFilterInternalBridge | null>(null)
const FacetedFilterMetaContext =
  createContext<FacetedFilterInternalMeta | null>(null)

function selectHasMountedTitle(snapshot: TitleRegistrySnapshot): boolean {
  return snapshot.hasMountedTitle
}

function selectTitleId(snapshot: TitleRegistrySnapshot): string | null {
  return snapshot.titleId
}

export function useFacetedFilterState(): FacetedFilterInternalState {
  const ctx = use(FacetedFilterStateContext)
  if (ctx === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return ctx
}

export function useFacetedFilterSelection(): FacetedFilterSelectionState {
  const ctx = use(FacetedFilterSelectionContext)
  if (ctx === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return ctx
}

function useFacetedFilterSelectionStore(): FacetedFilterSelectionStore {
  const store = use(FacetedFilterSelectionStoreContext)
  if (store === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return store
}

export function useFacetedFilterItemLock(value: string): FacetedFilterItemLock {
  const store = useFacetedFilterSelectionStore()
  const getLockSnapshot = useCallback(
    () => store.getItemLock(value),
    [store, value],
  )
  return useSyncExternalStore(store.subscribe, getLockSnapshot, getLockSnapshot)
}

export function useFacetedFilterSelectionFlag<TSelected>(
  selector: (snapshot: FacetedFilterSelectionStoreSnapshot) => TSelected,
): TSelected {
  const store = useFacetedFilterSelectionStore()
  const getSelectedSnapshot = useCallback(
    () => selector(store.getSnapshot()),
    [selector, store],
  )
  return useSyncExternalStore(
    store.subscribe,
    getSelectedSnapshot,
    getSelectedSnapshot,
  )
}

export function useFacetedFilterHasTitle(): boolean {
  const meta = useFacetedFilterMeta()
  return useTitleRegistrySelector(
    meta.titleRegistryStore,
    selectHasMountedTitle,
  )
}

export function useFacetedFilterTitleId(): string | null {
  const meta = useFacetedFilterMeta()
  return useTitleRegistrySelector(meta.titleRegistryStore, selectTitleId)
}

export function useFacetedFilterHasInput(): boolean {
  const meta = useFacetedFilterMeta()
  return useSlotPresence(meta.inputSlotStore)
}

export function useFacetedFilterQueryState(): FacetedFilterQueryState {
  const ctx = use(FacetedFilterQueryStateContext)
  if (ctx === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return ctx
}

export function useFacetedFilterActions(): FacetedFilterInternalActions {
  const ctx = use(FacetedFilterActionsContext)
  if (ctx === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return ctx
}

export function useFacetedFilterBridge(): FacetedFilterInternalBridge {
  const ctx = use(FacetedFilterBridgeContext)
  if (ctx === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return ctx
}

export function useFacetedFilterMeta(): FacetedFilterInternalMeta {
  const ctx = use(FacetedFilterMetaContext)
  if (ctx === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return ctx
}

function useFacetedFilterInternal(): FacetedFilterInternalContextValue {
  const state = useFacetedFilterState()
  const selection = useFacetedFilterSelection()
  const queryState = useFacetedFilterQueryState()
  const actions = useFacetedFilterActions()
  const meta = useFacetedFilterMeta()
  return { state, selection, queryState, actions, meta }
}

/**
 * Synchronous flag set by `<FacetedFilterViewport>` so `<FacetedFilterList>`
 * avoids creating a nested scroll container.
 */
export const FacetedFilterViewportContext = createContext<boolean>(false)

/**
 * Provides the exact filtered leaf count (`L`) inside `FacetedFilterComboboxEngine`
 * when `virtualized || hasMore` is active so `aria-setsize` reflects client-side
 * filtering without forcing non-virtualized items to subscribe to filtered items.
 */
const FacetedFilterFilteredCountContext = createContext<number | null>(null)

export function useFacetedFilterFilteredCount(): number | null {
  return use(FacetedFilterFilteredCountContext)
}

/**
 * Narrow public facade for custom triggers, filter pills, and composed controls.
 */
export function useFacetedFilter(): FacetedFilterContextValue {
  const { state, selection, queryState, actions, meta } =
    useFacetedFilterInternal()
  const filteredLeafCount = useFacetedFilterFilteredCount()

  const resolvedAriaSetSize =
    filteredLeafCount !== null
      ? computeFacetAriaSetSize({
          virtualized: state.virtualized,
          hasMore: queryState.hasMore,
          leafCount: filteredLeafCount,
          totalCount: queryState.totalCount,
          pinnedOutOfWindowCount: queryState.pinnedOutOfWindowCount,
        })
      : queryState.ariaSetSize

  const setInputValue = useCallback(
    (nextQuery: string, reason: FacetInputChangeReason = "programmatic") => {
      actions.handleInputValueChange(nextQuery, { reason })
    },
    [actions],
  )

  const clearInput = useCallback(() => {
    actions.clearQuery("clear-button")
  }, [actions])

  return useMemo<FacetedFilterContextValue>(
    () => ({
      state: {
        selectionMode: state.selectionMode,
        surface: state.surface,
        open: state.open,
        disabled: state.disabled,
        virtualized: state.virtualized,
        values: selection.draftValues,
        committedValues: selection.committedValues,
        count: selection.committedValues.length,
        isEmpty: selection.isEmpty,
        canClear: selection.canClear,
        canReset: selection.canReset,
        inputValue: queryState.inputValue,
        isLoading: queryState.isLoading,
        isInitialLoading: queryState.isInitialLoading,
        isRefetching: queryState.isRefetching,
        hasError: queryState.hasError,
        error: queryState.error,
        minSelection: state.minSelection,
        maxSelection: state.maxSelection,
        hasMore: queryState.hasMore,
        isIncomplete: queryState.isIncomplete,
        isLoadingMore: queryState.isLoadingMore,
        loadMoreError: queryState.loadMoreError,
        hasLoadMoreError: queryState.hasLoadMoreError,
        totalCount: queryState.totalCount,
        ariaSetSize: resolvedAriaSetSize,
        title: state.title,
        icon: state.icon,
      },
      actions: {
        select: actions.selectValues,
        toggle: actions.toggleValue,
        clear: actions.clear,
        reset: actions.reset,
        setInputValue,
        clearInput,
        retry: actions.retry,
        loadMore: actions.loadMore,
        retryLoadMore: actions.retryLoadMore,
        close: actions.requestClose,
      },
      meta: {
        collection: meta.collection,
        resolveItem: selection.resolveItem,
        resolveLabel: selection.resolveLabel,
        scrollContainerRef: meta.scrollContainerRef,
        getScrollElement: meta.getScrollElement,
      },
    }),
    [
      actions,
      clearInput,
      meta,
      queryState,
      resolvedAriaSetSize,
      selection,
      setInputValue,
      state,
    ],
  )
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

export interface FacetedFilterCoreProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> extends FacetedFilterSharedProps<TItem> {
  readonly name?: string | undefined
  readonly selectionMode: FacetedFilterSelectionMode
  readonly value?: readonly string[] | string | null | undefined
  readonly defaultValue?: readonly string[] | string | null | undefined
  readonly resetValue?: readonly string[] | string | null | undefined
  readonly onValueChange?: ((nextValues: string[]) => void) | undefined
  readonly minSelection?: number | undefined
  readonly maxSelection?: number | undefined
  readonly closeOnSelect?: boolean | undefined
  readonly resetInputOnClose?: boolean | undefined
  readonly open?: boolean | undefined
  readonly commitMode?: "immediate" | "staged" | undefined
  readonly draftValuesOverride?: readonly string[] | undefined
  readonly committedValuesOverride?: readonly string[] | undefined
  readonly canClearOverride?: boolean | undefined
  readonly canResetOverride?: boolean | undefined
  readonly onSelectValues?: ((nextValues: string[]) => void) | undefined
  readonly onClearOverride?: (() => void) | undefined
  readonly onResetOverride?: (() => void) | undefined
  readonly onRequestClose?: (() => void) | undefined
  readonly adapter?: FacetedFilterRenderAdapter | undefined
  readonly coreActionsRef?:
    RefObject<FacetedFilterCoreActions | null> | undefined
}

const DEFAULT_ADAPTER: FacetedFilterRenderAdapter = Object.freeze({})
const EMPTY_FACET_OPTIONS: readonly FacetOption<string>[] = Object.freeze([])

export function FacetedFilterCore<
  TItem extends FacetOption<string> = FacetOption<string>,
>({
  name,
  title,
  icon,
  selectionMode,
  items,
  value: valueProp,
  defaultValue: defaultValueProp,
  resetValue: resetValueProp,
  onValueChange,
  minSelection: minSelectionProp,
  maxSelection: maxSelectionProp,
  closeOnSelect = true,
  onSelectionLimit,
  formatSelectionLimit,
  filter: filterProp,
  inputValue: inputValueProp,
  defaultInputValue = "",
  onInputValueChange,
  resetInputOnClose = true,
  locale,
  disabled = false,
  isLoading: isLoadingProp,
  error,
  onRetry,
  selectedOptions,
  resolveOption,
  formatSelectedLabel,
  selectedOrder = "natural",
  selectedGroupLabel = "Selected",
  virtualized = false,
  onItemHighlighted,
  totalCount,
  hasMore = false,
  isLoadingMore = false,
  loadMoreError,
  onLoadMore,
  onRetryLoadMore,
  open: openProp,
  commitMode: commitModeProp,
  draftValuesOverride,
  committedValuesOverride,
  canClearOverride,
  canResetOverride,
  onSelectValues,
  onClearOverride,
  onResetOverride,
  onRequestClose,
  adapter = DEFAULT_ADAPTER,
  coreActionsRef,
  children,
}: FacetedFilterCoreProps<TItem>) {
  const surface: FacetedFilterSurfaceKind = adapter.surface ?? "popover"
  const pickerSurface: FacetedFilterPickerSurface =
    adapter.pickerSurface ?? "native"
  const isInline = surface === "inline"
  const isCoarse = adapter.isCoarse ?? false
  const isHubMode = adapter.isHubMode ?? false
  const isHubAdapted = adapter.isHubAdapted ?? false
  const commitMode = commitModeProp ?? "immediate"
  const isOpen = isInline ? true : (openProp ?? false)
  const isLoadingControlled = isLoadingProp !== undefined
  const isLoading = isLoadingProp ?? false
  const hasError = error !== undefined && error !== null && error !== false
  const isIncomplete = hasMore === true
  const hasLoadMoreError =
    loadMoreError !== undefined &&
    loadMoreError !== null &&
    loadMoreError !== false

  const bounds = useMemo(
    () =>
      normalizeFacetSelectionBounds(
        selectionMode,
        minSelectionProp,
        maxSelectionProp,
      ),
    [maxSelectionProp, minSelectionProp, selectionMode],
  )

  const warnedBoundsRef = useRef<string>("")
  useEffect(() => {
    if (!isDevEnvironment() || bounds.warnings.length === 0) {
      return
    }
    const key = bounds.warnings.join("\n")
    if (warnedBoundsRef.current === key) {
      return
    }
    warnedBoundsRef.current = key
    for (const warning of bounds.warnings) {
      console.warn(warning)
    }
  }, [bounds.warnings])

  const isValueControlled = valueProp !== undefined
  const [uncontrolledValues, setUncontrolledValues] = useState<
    readonly string[]
  >(() => toFacetValuesArray(defaultValueProp))

  const baseCommittedValues: readonly string[] = useMemo(() => {
    if (committedValuesOverride !== undefined) {
      return committedValuesOverride
    }
    if (isValueControlled) {
      return toFacetValuesArray(valueProp)
    }
    return uncontrolledValues
  }, [
    committedValuesOverride,
    isValueControlled,
    uncontrolledValues,
    valueProp,
  ])

  const baseDraftValues: readonly string[] =
    draftValuesOverride ?? baseCommittedValues

  // Transient uncommitted state for immediate-mode exact-count (min === max && K > 1).
  const [transientValues, setTransientValues] = useState<
    readonly string[] | null
  >(null)

  const draftValues =
    transientValues !== null ? transientValues : baseDraftValues
  const draftValueSet = useMemo<ReadonlySet<string>>(
    () => new Set(draftValues),
    [draftValues],
  )
  const committedValues = baseCommittedValues

  const resolvedResetValues: readonly string[] = useMemo(() => {
    if (resetValueProp !== undefined) {
      return toFacetValuesArray(resetValueProp)
    }
    if (defaultValueProp !== undefined) {
      return toFacetValuesArray(defaultValueProp)
    }
    return EMPTY_STRING_VALUES
  }, [defaultValueProp, resetValueProp])

  const isResetTargetValid = isFacetValueValidForBounds(
    resolvedResetValues,
    bounds,
  )

  const isEmpty = draftValues.length === 0
  const canClear = canClearOverride ?? (!isEmpty && bounds.min === 0)
  const canReset =
    transientValues !== null
      ? !areFacetStringArraysEqual(draftValues, resolvedResetValues) &&
        isResetTargetValid
      : (canResetOverride ??
        (!areFacetStringArraysEqual(draftValues, resolvedResetValues) &&
          isResetTargetValid))

  const isInputControlled = inputValueProp !== undefined
  const [uncontrolledInputValue, setUncontrolledInputValue] =
    useState(defaultInputValue)
  const inputValue = isInputControlled ? inputValueProp : uncontrolledInputValue

  const latestInputConfigRef = useRef({
    isInputControlled,
    onInputValueChange,
  })
  useIsomorphicLayoutEffect(() => {
    latestInputConfigRef.current = {
      isInputControlled,
      onInputValueChange,
    }
  }, [isInputControlled, onInputValueChange])

  const didResetOnCloseRef = useRef(false)
  const setInputValueWithReason = useCallback(
    (nextQuery: string, details: FacetInputChangeDetails) => {
      if (nextQuery !== "") {
        didResetOnCloseRef.current = false
      }
      const cfg = latestInputConfigRef.current
      if (!cfg.isInputControlled) {
        setUncontrolledInputValue(nextQuery)
      }
      cfg.onInputValueChange?.(nextQuery, details)
    },
    [],
  )

  const [pinnedSnapshot, setPinnedSnapshot] = useState<readonly string[]>(() =>
    isOpen && selectedOrder === "pinned-on-open"
      ? draftValues
      : EMPTY_STRING_VALUES,
  )
  const [prevOpen, setPrevOpen] = useState<boolean>(isOpen)

  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen)
    if (isOpen && selectedOrder === "pinned-on-open") {
      setPinnedSnapshot(baseDraftValues)
    }
    if (!isOpen) {
      if (pinnedSnapshot !== EMPTY_STRING_VALUES) {
        setPinnedSnapshot(EMPTY_STRING_VALUES)
      }
      if (transientValues !== null) {
        setTransientValues(null)
      }
    }
  }

  const liveInputValueRef = useRef(inputValue)
  useIsomorphicLayoutEffect(() => {
    liveInputValueRef.current = inputValue
    if (inputValue !== "") {
      didResetOnCloseRef.current = false
    }
  }, [inputValue])

  useIsomorphicLayoutEffect(() => {
    if (!coreActionsRef) {
      return
    }
    coreActionsRef.current = {
      resetInputOnClose() {
        if (
          resetInputOnClose &&
          !didResetOnCloseRef.current &&
          liveInputValueRef.current !== ""
        ) {
          didResetOnCloseRef.current = true
          setInputValueWithReason("", { reason: "close-reset" })
        }
      },
    }
    return () => {
      coreActionsRef.current = null
    }
  }, [coreActionsRef, resetInputOnClose, setInputValueWithReason])

  const typedCollection = useMemo<FacetItemCollection<
    TItem,
    string
  > | null>(() => {
    if (items === undefined) {
      return null
    }
    if (isFacetItemCollection<TItem, string>(items)) {
      return items
    }
    return createFacetItems<TItem, string>(items)
  }, [items])

  const collection: FacetItemCollection<FacetOption<string>, string> | null =
    typedCollection

  const selectedOptionsByValue = useMemo<
    ReadonlyMap<string, FacetOption<string>>
  >(() => {
    const map = new Map<string, FacetOption<string>>()
    if (selectedOptions !== undefined) {
      for (const option of selectedOptions) {
        if (!map.has(option.value)) {
          map.set(option.value, option)
        }
      }
    }
    return map
  }, [selectedOptions])

  const [cachedSelectedByValue, setCachedSelectedByValue] = useState<
    ReadonlyMap<string, FacetOption<string>>
  >(() => {
    const initial = new Map<string, FacetOption<string>>()
    const initialKeys = new Set<string>(baseDraftValues)
    if (committedValues !== baseDraftValues) {
      for (const val of committedValues) {
        initialKeys.add(val)
      }
    }
    for (const val of resolvedResetValues) {
      initialKeys.add(val)
    }
    if (isOpen && selectedOrder === "pinned-on-open") {
      for (const val of pinnedSnapshot) {
        initialKeys.add(val)
      }
    }
    for (const val of initialKeys) {
      const found = collection?.getItem(val) ?? selectedOptionsByValue.get(val)
      if (found !== undefined) {
        initial.set(val, found)
      }
    }
    return initial
  })

  let nextCacheMap: Map<string, FacetOption<string>> | null = null
  const retainedCacheKeys = new Set<string>(draftValues)
  if (committedValues !== draftValues) {
    for (const val of committedValues) {
      retainedCacheKeys.add(val)
    }
  }
  for (const val of resolvedResetValues) {
    retainedCacheKeys.add(val)
  }
  if (isOpen && selectedOrder === "pinned-on-open") {
    for (const val of pinnedSnapshot) {
      retainedCacheKeys.add(val)
    }
  }
  for (const val of retainedCacheKeys) {
    const liveOption =
      collection?.getItem(val) ?? selectedOptionsByValue.get(val)
    if (liveOption !== undefined) {
      const existing = cachedSelectedByValue.get(val)
      if (hasOptionMetadataChanged(existing, liveOption)) {
        if (nextCacheMap === null) {
          nextCacheMap = new Map(cachedSelectedByValue)
        }
        nextCacheMap.set(val, liveOption)
      }
    }
  }
  if (cachedSelectedByValue.size > 0) {
    for (const cachedKey of cachedSelectedByValue.keys()) {
      if (!retainedCacheKeys.has(cachedKey)) {
        if (nextCacheMap === null) {
          nextCacheMap = new Map(cachedSelectedByValue)
        }
        nextCacheMap.delete(cachedKey)
      }
    }
  }
  if (nextCacheMap !== null) {
    setCachedSelectedByValue(nextCacheMap)
  }

  const resolveItem = useCallback(
    (value: string): FacetOption<string> | undefined =>
      collection?.getItem(value) ??
      selectedOptionsByValue.get(value) ??
      cachedSelectedByValue.get(value) ??
      resolveOption?.(value),
    [cachedSelectedByValue, collection, resolveOption, selectedOptionsByValue],
  )

  const resolveLabel = useCallback(
    (value: string): string => {
      const item = resolveItem(value)
      if (item !== undefined) {
        return item.label
      }
      if (formatSelectedLabel !== undefined) {
        return formatSelectedLabel(value)
      }
      return String(value)
    },
    [formatSelectedLabel, resolveItem],
  )

  const resolveOptionForValue = useCallback(
    (value: string): FacetOption<string> =>
      resolveItem(value) ?? {
        value,
        label: resolveLabel(value),
      },
    [resolveItem, resolveLabel],
  )

  const isEmptyQuery = inputValue.trim().length === 0
  const orderPinnedSnapshot =
    selectedOrder === "pinned-on-open" ? pinnedSnapshot : EMPTY_STRING_VALUES
  const orderDraftValues =
    selectedOrder === "pinned-unmatched" ? draftValues : EMPTY_STRING_VALUES
  const orderEmptyQuery = selectedOrder === "natural" ? true : isEmptyQuery
  const hasUnmatchedOrderedValues =
    selectedOrder !== "natural" &&
    orderEmptyQuery &&
    (selectedOrder === "pinned-on-open"
      ? orderPinnedSnapshot.some((val) => !collection?.has(val))
      : orderDraftValues.some((val) => !collection?.has(val)))
  const orderResolveOption = hasUnmatchedOrderedValues
    ? resolveOptionForValue
    : undefined

  const orderedData = useMemo(
    () =>
      buildOrderedFacetData({
        collection,
        selectedOrder,
        pinnedSnapshot: orderPinnedSnapshot,
        draftValues: orderDraftValues,
        inputValue: orderEmptyQuery ? "" : "1",
        selectedGroupLabel,
        resolveOptionForValue:
          orderResolveOption ?? ((value) => ({ value, label: value })),
      }),
    [
      collection,
      orderDraftValues,
      orderEmptyQuery,
      orderPinnedSnapshot,
      orderResolveOption,
      selectedGroupLabel,
      selectedOrder,
    ],
  )

  const isCollectionNull = collection === null
  const isExternalFilter = filterProp === null

  const syncComboboxItems = useMemo(() => {
    if (isExternalFilter || (isCollectionNull && orderedData.leafCount === 0)) {
      return undefined
    }
    return Combobox.createItems<FacetOption<string>, string>(orderedData.data, {
      getValue: (item) => item.value,
      getLabel: (item) => item.label,
    })
  }, [
    isCollectionNull,
    isExternalFilter,
    orderedData.data,
    orderedData.leafCount,
  ])

  const externalComboboxData = useMemo(() => {
    if (!isExternalFilter) {
      return undefined
    }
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
        comboboxItems: Combobox.createItems<FacetOption<string>, string>(
          Array.from(knownOnlyValues.values()),
          {
            getValue: (item) => item.value,
            getLabel: (item) => item.label,
          },
        ),
        comboboxFilteredItems: EMPTY_FACET_OPTIONS,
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

    return {
      comboboxItems: Combobox.createItems<FacetOption<string>, string>(
        knownData,
        {
          getValue: (item) => item.value,
          getLabel: (item) => item.label,
        },
      ),
      comboboxFilteredItems: orderedData.data,
    }
  }, [
    committedValues,
    draftValues,
    isCollectionNull,
    isExternalFilter,
    orderedData.data,
    orderedData.isGrouped,
    orderedData.leafCount,
    resolveOptionForValue,
  ])

  const comboboxItems = isExternalFilter
    ? externalComboboxData?.comboboxItems
    : syncComboboxItems
  const comboboxFilteredItems = isExternalFilter
    ? externalComboboxData?.comboboxFilteredItems
    : undefined

  const normalizedFilter = useMemo<
    null | ((item: FacetOption<string>, query: string) => boolean) | undefined
  >(() => {
    if (filterProp === null || filterProp === undefined) {
      return filterProp
    }
    return (item, query) => {
      if (query.trim().length === 0) {
        return true
      }
      const typedItem = typedCollection?.getItem(item.value)
      if (typedItem === undefined) {
        return false
      }
      return filterProp(typedItem, query)
    }
  }, [filterProp, typedCollection])

  const [announcementStore] = useState<FacetedFilterAnnouncementStore>(
    createFacetedFilterAnnouncementStore,
  )

  const latestSelectionRef = useRef({
    bounds,
    canClear,
    canReset,
    closeOnSelect,
    commitMode,
    disabled,
    draftValues,
    draftValueSet,
    formatSelectionLimit,
    isInline,
    isValueControlled,
    onClearOverride,
    onRequestClose,
    onResetOverride,
    onSelectValues,
    onSelectionLimit,
    onValueChange,
    resolvedResetValues,
    selectionMode,
  })
  useIsomorphicLayoutEffect(() => {
    const live = latestSelectionRef.current
    live.bounds = bounds
    live.canClear = canClear
    live.canReset = canReset
    live.closeOnSelect = closeOnSelect
    live.commitMode = commitMode
    live.disabled = disabled
    live.draftValues = draftValues
    live.draftValueSet = draftValueSet
    live.formatSelectionLimit = formatSelectionLimit
    live.isInline = isInline
    live.isValueControlled = isValueControlled
    live.onClearOverride = onClearOverride
    live.onRequestClose = onRequestClose
    live.onResetOverride = onResetOverride
    live.onSelectValues = onSelectValues
    live.onSelectionLimit = onSelectionLimit
    live.onValueChange = onValueChange
    live.resolvedResetValues = resolvedResetValues
    live.selectionMode = selectionMode
  }, [
    bounds,
    canClear,
    canReset,
    closeOnSelect,
    commitMode,
    disabled,
    draftValueSet,
    draftValues,
    formatSelectionLimit,
    isInline,
    isValueControlled,
    onClearOverride,
    onRequestClose,
    onResetOverride,
    onSelectValues,
    onSelectionLimit,
    onValueChange,
    resolvedResetValues,
    selectionMode,
  ])

  const notifySelectionLimit = useCallback(
    (
      reason: FacetedFilterSelectionLimitReason,
      value?: string,
      count?: number,
    ) => {
      const live = latestSelectionRef.current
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
      announcementStore.announce(formatted)
    },
    [announcementStore],
  )

  const commitValues = useCallback((nextValues: string[]) => {
    const live = latestSelectionRef.current
    setTransientValues(null)
    if (live.onSelectValues !== undefined) {
      live.onSelectValues(nextValues)
      return
    }
    if (!live.isValueControlled) {
      setUncontrolledValues(nextValues)
    }
    live.onValueChange?.(nextValues)
  }, [])

  const requestClose = useCallback(() => {
    latestSelectionRef.current.onRequestClose?.()
  }, [])

  const handleComboboxValueChange = useCallback(
    (rawNextValues: string[]) => {
      const live = latestSelectionRef.current
      if (live.disabled) {
        return
      }

      if (live.selectionMode === "single") {
        const added = rawNextValues.find((val) => !live.draftValueSet.has(val))
        if (added !== undefined) {
          commitValues([added])
          if (
            !live.isInline &&
            live.commitMode === "immediate" &&
            live.closeOnSelect
          ) {
            requestClose()
          }
          return
        }

        if (rawNextValues.length === 0) {
          if (live.bounds.min >= 1) {
            notifySelectionLimit("min-blocked", live.draftValues[0])
            return
          }
          commitValues([])
          if (
            !live.isInline &&
            live.commitMode === "immediate" &&
            live.closeOnSelect
          ) {
            requestClose()
          }
          return
        }

        const latest = rawNextValues[rawNextValues.length - 1]
        commitValues(latest !== undefined ? [latest] : [])
        if (
          !live.isInline &&
          live.commitMode === "immediate" &&
          live.closeOnSelect
        ) {
          requestClose()
        }
        return
      }

      const dedupedNext = [...toFacetValuesArray(rawNextValues)]
      const prevCount = live.draftValues.length
      const nextCount = dedupedNext.length

      if (nextCount > prevCount) {
        if (live.bounds.max !== undefined && nextCount > live.bounds.max) {
          const attempted = dedupedNext.find(
            (val) => !live.draftValueSet.has(val),
          )
          notifySelectionLimit("max-blocked", attempted)
          return
        }
        if (
          live.bounds.isExactCountMultiple &&
          live.commitMode === "immediate"
        ) {
          if (nextCount === live.bounds.min) {
            commitValues(dedupedNext)
          } else {
            setTransientValues(dedupedNext)
          }
        } else {
          commitValues(dedupedNext)
        }
        if (
          live.bounds.max !== undefined &&
          nextCount === live.bounds.max &&
          prevCount < live.bounds.max
        ) {
          notifySelectionLimit("max-reached", undefined, nextCount)
        }
        return
      }

      if (nextCount < prevCount) {
        if (live.bounds.min > 0 && nextCount < live.bounds.min) {
          if (live.bounds.isExactCountMultiple) {
            if (live.commitMode === "immediate") {
              setTransientValues(dedupedNext)
            } else {
              commitValues(dedupedNext)
            }
            return
          }
          const nextSet = new Set(dedupedNext)
          const attempted = live.draftValues.find((val) => !nextSet.has(val))
          notifySelectionLimit("min-blocked", attempted)
          return
        }
        commitValues(dedupedNext)
        if (
          live.bounds.min > 0 &&
          nextCount === live.bounds.min &&
          prevCount > live.bounds.min
        ) {
          notifySelectionLimit("min-reached", undefined, nextCount)
        }
        return
      }

      commitValues(dedupedNext)
    },
    [commitValues, notifySelectionLimit, requestClose],
  )

  const selectValues = useCallback(
    (nextValues: readonly string[]) => {
      handleComboboxValueChange([...nextValues])
    },
    [handleComboboxValueChange],
  )

  const toggleValue = useCallback(
    (value: string) => {
      const live = latestSelectionRef.current
      if (live.draftValueSet.has(value)) {
        handleComboboxValueChange(
          live.draftValues.filter((entry) => entry !== value),
        )
      } else {
        handleComboboxValueChange([...live.draftValues, value])
      }
    },
    [handleComboboxValueChange],
  )

  const clear = useCallback(() => {
    const live = latestSelectionRef.current
    if (live.disabled || !live.canClear) {
      return
    }
    setTransientValues(null)
    if (live.onClearOverride !== undefined) {
      live.onClearOverride()
      return
    }
    commitValues([])
  }, [commitValues])

  const reset = useCallback(() => {
    const live = latestSelectionRef.current
    if (live.disabled || !live.canReset) {
      return
    }
    setTransientValues(null)
    if (live.onResetOverride !== undefined) {
      live.onResetOverride()
      return
    }
    commitValues([...live.resolvedResetValues])
  }, [commitValues])

  const latestAsyncRef = useRef({
    disabled,
    hasMore,
    isLoadingMore,
    onRetry,
    onLoadMore,
    onRetryLoadMore,
    onItemHighlighted,
  })
  useIsomorphicLayoutEffect(() => {
    const live = latestAsyncRef.current
    live.disabled = disabled
    live.hasMore = hasMore
    live.isLoadingMore = isLoadingMore
    live.onRetry = onRetry
    live.onLoadMore = onLoadMore
    live.onRetryLoadMore = onRetryLoadMore
    live.onItemHighlighted = onItemHighlighted
  }, [
    disabled,
    hasMore,
    isLoadingMore,
    onItemHighlighted,
    onLoadMore,
    onRetry,
    onRetryLoadMore,
  ])

  const retry = useCallback(() => {
    if (latestAsyncRef.current.disabled) {
      return
    }
    latestAsyncRef.current.onRetry?.()
  }, [])

  const loadMore = useCallback(() => {
    const live = latestAsyncRef.current
    if (live.disabled || !live.hasMore || live.isLoadingMore) {
      return
    }
    live.onLoadMore?.()
  }, [])

  const retryLoadMore = useCallback(() => {
    const live = latestAsyncRef.current
    if (live.disabled || live.isLoadingMore) {
      return
    }
    ;(live.onRetryLoadMore ?? live.onLoadMore)?.()
  }, [])

  const announce = useCallback(
    (text: string) => {
      announcementStore.announce(text)
    },
    [announcementStore],
  )

  const getOnItemHighlighted = useCallback(
    () => latestAsyncRef.current.onItemHighlighted,
    [],
  )

  const { bridgeValue, registerHighlightListener, emitItemHighlight } =
    useFacetedFilterBridgeController(getOnItemHighlighted)

  const clearQuery = useCallback(
    (reason: FacetInputChangeReason = "clear-button", event?: Event) => {
      setInputValueWithReason("", { reason, event })
      bridgeValue.getInputElement()?.focus()
    },
    [bridgeValue, setInputValueWithReason],
  )

  const titleRegistryStore = useTitleRegistryStore()
  const inputSlotStore = useSlotRegistrationStore()

  const [selectionStore] = useState<FacetedFilterSelectionStore>(() =>
    createFacetedFilterSelectionStore({
      selectionMode,
      minSelection: bounds.min,
      maxSelection: bounds.max,
      isExactCountMultiple: bounds.isExactCountMultiple,
      draftValues,
      draftValueSet,
      committedValues,
      isEmpty,
      canClear,
      canReset,
    }),
  )

  useIsomorphicLayoutEffect(() => {
    selectionStore.update({
      selectionMode,
      minSelection: bounds.min,
      maxSelection: bounds.max,
      isExactCountMultiple: bounds.isExactCountMultiple,
      draftValues,
      draftValueSet,
      committedValues,
      isEmpty,
      canClear,
      canReset,
    })
  }, [
    bounds.isExactCountMultiple,
    bounds.max,
    bounds.min,
    canClear,
    canReset,
    committedValues,
    draftValueSet,
    draftValues,
    isEmpty,
    selectionMode,
    selectionStore,
  ])

  const hasVisibleResults = orderedData.leafCount > 0
  const isInitialLoading = isLoading && !hasVisibleResults
  const isRefetching = isLoading && hasVisibleResults
  const ariaSetSize = computeFacetAriaSetSize({
    virtualized,
    hasMore,
    leafCount: orderedData.leafCount,
    totalCount,
    pinnedOutOfWindowCount: orderedData.pinnedOutOfWindowCount,
  })

  const stateValue = useMemo<FacetedFilterInternalState>(
    () => ({
      name,
      title,
      icon,
      selectionMode,
      surface,
      pickerSurface,
      isInline,
      isCoarse,
      isHubMode,
      isHubAdapted,
      commitMode,
      open: isOpen,
      disabled,
      virtualized,
      resetValues: resolvedResetValues,
      isResetTargetValid,
      minSelection: bounds.min,
      maxSelection: bounds.max,
      isExactCountMultiple: bounds.isExactCountMultiple,
    }),
    [
      bounds.isExactCountMultiple,
      bounds.max,
      bounds.min,
      commitMode,
      disabled,
      icon,
      isCoarse,
      isHubAdapted,
      isHubMode,
      isInline,
      isOpen,
      isResetTargetValid,
      name,
      pickerSurface,
      resolvedResetValues,
      selectionMode,
      surface,
      title,
      virtualized,
    ],
  )

  const selectionValue = useMemo<FacetedFilterSelectionState>(
    () => ({
      draftValues,
      draftValueSet,
      committedValues,
      isEmpty,
      canClear,
      canReset,
      resolveItem,
      resolveLabel,
    }),
    [
      canClear,
      canReset,
      committedValues,
      draftValueSet,
      draftValues,
      isEmpty,
      resolveItem,
      resolveLabel,
    ],
  )

  const queryStateValue = useMemo<FacetedFilterQueryState>(
    () => ({
      inputValue,
      isLoading,
      isLoadingControlled,
      isInitialLoading,
      isRefetching,
      hasError,
      error,
      hasMore,
      isIncomplete,
      isLoadingMore,
      loadMoreError,
      hasLoadMoreError,
      totalCount,
      ariaSetSize,
      pinnedOutOfWindowCount: orderedData.pinnedOutOfWindowCount,
      displayedLeafCount: orderedData.leafCount,
      comboboxItems,
      comboboxFilteredItems,
    }),
    [
      ariaSetSize,
      comboboxFilteredItems,
      comboboxItems,
      error,
      hasError,
      hasLoadMoreError,
      hasMore,
      inputValue,
      isIncomplete,
      isInitialLoading,
      isLoading,
      isLoadingControlled,
      isLoadingMore,
      isRefetching,
      loadMoreError,
      orderedData.leafCount,
      orderedData.pinnedOutOfWindowCount,
      totalCount,
    ],
  )

  const actionsValue = useMemo<FacetedFilterInternalActions>(
    () => ({
      handleComboboxValueChange,
      handleInputValueChange: setInputValueWithReason,
      clearQuery,
      selectValues,
      toggleValue,
      clear,
      reset,
      retry,
      loadMore,
      retryLoadMore,
      requestClose,
      announce,
      notifySelectionLimit,
      registerTitle: titleRegistryStore.registerTitle,
      registerInput: inputSlotStore.register,
      registerHighlightListener,
      emitItemHighlight,
    }),
    [
      announce,
      clear,
      clearQuery,
      emitItemHighlight,
      handleComboboxValueChange,
      inputSlotStore.register,
      loadMore,
      notifySelectionLimit,
      registerHighlightListener,
      requestClose,
      reset,
      retry,
      retryLoadMore,
      selectValues,
      setInputValueWithReason,
      titleRegistryStore.registerTitle,
      toggleValue,
    ],
  )

  const metaValue = useMemo<FacetedFilterInternalMeta>(
    () => ({
      ...bridgeValue,
      collection,
      filter: normalizedFilter,
      locale,
      adapter,
      titleRegistryStore,
      inputSlotStore,
    }),
    [
      adapter,
      bridgeValue,
      collection,
      inputSlotStore,
      locale,
      normalizedFilter,
      titleRegistryStore,
    ],
  )

  return (
    <FacetedFilterStateContext value={stateValue}>
      <FacetedFilterSelectionContext value={selectionValue}>
        <FacetedFilterSelectionStoreContext value={selectionStore}>
          <FacetedFilterQueryStateContext value={queryStateValue}>
            <FacetedFilterAnnouncementContext value={announcementStore}>
              <FacetedFilterActionsContext value={actionsValue}>
                <FacetedFilterBridgeContext value={bridgeValue}>
                  <FacetedFilterMetaContext value={metaValue}>
                    {children}
                  </FacetedFilterMetaContext>
                </FacetedFilterBridgeContext>
              </FacetedFilterActionsContext>
            </FacetedFilterAnnouncementContext>
          </FacetedFilterQueryStateContext>
        </FacetedFilterSelectionStoreContext>
      </FacetedFilterSelectionContext>
    </FacetedFilterStateContext>
  )
}

function FacetedFilterLiveRegion() {
  const store = use(FacetedFilterAnnouncementContext)
  if (store === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  )

  return (
    <div
      data-slot="faceted-filter-live-region"
      data-announcement-seq={snapshot.seq}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
    >
      {snapshot.text ? <span key={snapshot.seq}>{snapshot.text}</span> : null}
    </div>
  )
}

function FacetedFilterFilteredCountBridge({
  active,
  children,
}: {
  readonly active: boolean
  readonly children: ReactNode
}) {
  const rawFiltered = Combobox.useFilteredItems<
    FacetOption<string> | FacetGroup<FacetOption<string>>
  >()
  const filteredLeafCount = active ? countFacetLeafItems(rawFiltered) : null

  return (
    <FacetedFilterFilteredCountContext value={filteredLeafCount}>
      {children}
    </FacetedFilterFilteredCountContext>
  )
}

export function FacetedFilterComboboxEngine({
  children,
}: {
  readonly children: ReactNode
}) {
  const { state, selection, queryState, actions, meta } =
    useFacetedFilterInternal()
  const collatorFilter = Combobox.useFilter({ locale: meta.locale })

  const resolveLabelRef = useRef(selection.resolveLabel)
  useIsomorphicLayoutEffect(() => {
    resolveLabelRef.current = selection.resolveLabel
  }, [selection.resolveLabel])

  const stableItemToStringLabel = useCallback(
    (value: string) => resolveLabelRef.current(value),
    [],
  )

  const handleEngineValueChange = useCallback(
    (next: string[]) => {
      actions.handleComboboxValueChange(next)
    },
    [actions],
  )

  const handleEngineInputValueChange = useCallback(
    (nextQuery: string, eventDetails: Combobox.Root.ChangeEventDetails) => {
      if (eventDetails.reason === "input-clear" && eventDetails.isItemPress) {
        return
      }
      actions.handleInputValueChange(nextQuery, {
        reason: mapBaseInputReason(eventDetails.reason),
        event: eventDetails.event,
      })
    },
    [actions],
  )

  const handleEngineItemHighlighted = useCallback(
    (
      highlightedValue: string | undefined,
      eventDetails: Combobox.Root.HighlightEventDetails,
    ) => {
      actions.emitItemHighlight(highlightedValue, {
        reason: mapBaseHighlightReason(eventDetails.reason),
        index: eventDetails.index,
        event: eventDetails.event,
      })
    },
    [actions],
  )

  const resolvedFilter = useMemo(() => {
    if (meta.filter === null) {
      return null
    }
    if (typeof meta.filter === "function") {
      return meta.filter
    }
    return (item: FacetOption<string>, query: string) => {
      if (!query) {
        return true
      }
      if (collatorFilter.contains(item.label, query)) {
        return true
      }
      if (item.keywords) {
        for (const keyword of item.keywords) {
          if (collatorFilter.contains(keyword, query)) {
            return true
          }
        }
      }
      return false
    }
  }, [collatorFilter, meta.filter])

  return (
    <Combobox.Root<string, true, FacetOption<string>>
      multiple
      inline
      open
      autoHighlight
      highlightItemOnHover
      name={undefined}
      form=""
      required={false}
      disabled={state.disabled}
      items={queryState.comboboxItems}
      filteredItems={queryState.comboboxFilteredItems}
      itemToStringLabel={stableItemToStringLabel}
      value={selection.draftValues}
      onValueChange={handleEngineValueChange}
      inputValue={queryState.inputValue}
      onInputValueChange={handleEngineInputValueChange}
      onItemHighlighted={handleEngineItemHighlighted}
      filter={resolvedFilter}
      locale={meta.locale}
      virtualized={state.virtualized}
    >
      <FacetedFilterFilteredCountBridge
        active={state.virtualized || queryState.hasMore}
      >
        {children}
      </FacetedFilterFilteredCountBridge>
      <FacetedFilterLiveRegion />
    </Combobox.Root>
  )
}
