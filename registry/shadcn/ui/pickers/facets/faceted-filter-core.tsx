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
  type ReactNode,
  type RefObject,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import {
  EMPTY_STRING_VALUES,
  areFacetStringArraysEqual,
  buildExternalKnownFacetData,
  buildOrderedFacetData,
  computeFacetAriaSetSize,
  countFacetLeafItems,
  createFacetedFilterAnnouncementStore,
  createFacetedFilterSelectionStore,
  defaultFormatSelectionLimit,
  deriveFacetSelectionFlags,
  indexFacetOptionsByValue,
  isFacetValueValidForBounds,
  mapBaseHighlightReason,
  mapBaseInputReason,
  matchDefaultFacetOption,
  normalizeFacetSelectionBounds,
  reconcileSelectedOptionsCache,
  resolveFacetSelectionTransition,
  toFacetValuesArray,
  type FacetedFilterAnnouncementStore,
  type FacetedFilterContextValue,
  type FacetedFilterItemLock,
  type FacetedFilterSelectionLimitEvent,
  type FacetedFilterSelectionLimitReason,
  type FacetedFilterSelectionLiveConfig,
  type FacetedFilterSelectionMode,
  type FacetedFilterSelectionSnapshot,
  type FacetedFilterSelectionStore,
  type FacetedFilterSharedProps,
  type FacetedFilterSurfaceKind,
} from "@/components/ui/shadcn-extended/faceted-filter-model"
import {
  createFacetedFilterNavigator,
  type FacetedFilterNavigator,
} from "@/components/ui/shadcn-extended/faceted-filter-navigator"
import {
  createFacetItems,
  isFacetItemCollection,
  type FacetGroup,
  type FacetInputChangeDetails,
  type FacetInputChangeReason,
  type FacetItemCollection,
  type FacetOption,
} from "@/lib/facet-items"
import {
  useCachedStoreSelector,
  useIsomorphicLayoutEffect,
  useSlotPresence,
  useSlotRegistrationStore,
  useTitleRegistrySelector,
  useTitleRegistryStore,
  type SlotRegistrationStore,
  type TitleRegistrySnapshot,
  type TitleRegistryStore,
} from "@/lib/react-utils"
import { isDevEnvironment } from "@/lib/runtime-primitives"

export type FacetedFilterActions = PopoverPrimitive.Root.Actions

export type FacetedFilterOpenChangeDetails =
  PopoverPrimitive.Root.ChangeEventDetails

export interface FacetedFilterCoreActions {
  readonly resetInputOnClose: () => void
}

interface FacetedFilterInternalState {
  readonly title: ReactNode | undefined
  readonly icon: ReactNode | undefined
  readonly selectionMode: FacetedFilterSelectionMode
  readonly surface: FacetedFilterSurfaceKind
  readonly isInline: boolean
  readonly highlightItemOnHover: boolean
  readonly open: boolean
  readonly disabled: boolean
  readonly virtualized: boolean
  readonly resetValues: readonly string[]
  readonly isResetTargetValid: boolean
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly isExactCountMultiple: boolean
}

export type { FacetedFilterSelectionSnapshot, FacetedFilterSharedProps }

interface FacetedFilterQueryState {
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

export interface FacetedFilterInternalActions {
  readonly handleComboboxValueChange: (nextValues: string[]) => void
  readonly handleInputValueChange: (
    nextQuery: string,
    details: FacetInputChangeDetails,
  ) => void
  readonly clearQuery: (reason?: FacetInputChangeReason, event?: Event) => void
  readonly selectValues: (nextValues: readonly string[]) => void
  readonly toggleValue: (value: string) => void
  readonly clear: () => void
  readonly clearCommitted: () => void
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
}

interface FacetedFilterInternalMeta {
  readonly collection: FacetItemCollection<FacetOption<string>, string> | null
  readonly filter:
    null | ((item: FacetOption<string>, query: string) => boolean) | undefined
  readonly locale: Intl.LocalesArgument | undefined
  readonly surface: FacetedFilterSurfaceKind
}

interface FacetedFilterRuntime {
  readonly selectionStore: FacetedFilterSelectionStore
  readonly announcementStore: FacetedFilterAnnouncementStore
  readonly titleRegistryStore: TitleRegistryStore
  readonly inputSlotStore: SlotRegistrationStore
  readonly navigator: FacetedFilterNavigator
  readonly actions: FacetedFilterInternalActions
}

const FACETED_FILTER_CONTEXT_ERROR =
  "FacetedFilter sub-components must be used within <FacetedFilter> or <FacetedFilterInline>."

const FacetedFilterRuntimeContext =
  /*#__PURE__*/ createContext<FacetedFilterRuntime | null>(null)
const FacetedFilterStateContext =
  /*#__PURE__*/ createContext<FacetedFilterInternalState | null>(null)
const FacetedFilterSelectionContext =
  /*#__PURE__*/ createContext<FacetedFilterSelectionSnapshot | null>(null)
const FacetedFilterQueryStateContext =
  /*#__PURE__*/ createContext<FacetedFilterQueryState | null>(null)
const FacetedFilterMetaContext =
  /*#__PURE__*/ createContext<FacetedFilterInternalMeta | null>(null)

/**
 * Synchronous flag set by `<FacetedFilterViewport>` so `<FacetedFilterList>`
 * avoids creating a nested scroll container.
 */
export const FacetedFilterViewportContext =
  /*#__PURE__*/ createContext<boolean>(false)

/**
 * Provides the exact filtered leaf count (`L`) inside `FacetedFilterComboboxEngine`
 * when `virtualized || hasMore` is active so `aria-setsize` reflects client-side
 * filtering without forcing non-virtualized items to subscribe to filtered items.
 */
const FacetedFilterFilteredCountContext = /*#__PURE__*/ createContext<
  number | null
>(null)

/**
 * Provides the resolved `aria-setsize` (`number | null`) inside
 * `FacetedFilterComboboxEngine` when `virtualized || hasMore` is active so
 * indexed items never subscribe to `FacetedFilterQueryStateContext` or
 * recompute `aria-setsize` per item.
 */
const FacetedFilterAriaSetSizeContext = /*#__PURE__*/ createContext<
  number | null
>(null)

function selectHasMountedTitle(snapshot: TitleRegistrySnapshot): boolean {
  return snapshot.hasMountedTitle
}

function selectTitleId(snapshot: TitleRegistrySnapshot): string | null {
  return snapshot.titleId
}

function useFacetedFilterRuntime(): FacetedFilterRuntime {
  const ctx = use(FacetedFilterRuntimeContext)
  if (ctx === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return ctx
}

export function useFacetedFilterNavigator(): FacetedFilterNavigator {
  return useFacetedFilterRuntime().navigator
}

export function useFacetedFilterActions(): FacetedFilterInternalActions {
  return useFacetedFilterRuntime().actions
}

export function useFacetedFilterState(): FacetedFilterInternalState {
  const ctx = use(FacetedFilterStateContext)
  if (ctx === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return ctx
}

export function useFacetedFilterQueryState(): FacetedFilterQueryState {
  const ctx = use(FacetedFilterQueryStateContext)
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

export function useFacetedFilterSelection(): FacetedFilterSelectionSnapshot {
  const ctx = use(FacetedFilterSelectionContext)
  if (ctx === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return ctx
}

export function useFacetedFilterSelectionSelector<TSelected>(
  selector: (snapshot: FacetedFilterSelectionSnapshot) => TSelected,
  isEqual?: (a: TSelected, b: TSelected) => boolean,
): TSelected {
  const { selectionStore } = useFacetedFilterRuntime()
  return useCachedStoreSelector(
    selectionStore.subscribe,
    selectionStore.getSnapshot,
    selectionStore.getSnapshot,
    selector,
    isEqual,
  )
}

export function useFacetedFilterItemLock(value: string): FacetedFilterItemLock {
  const { selectionStore } = useFacetedFilterRuntime()
  const getLockSnapshot = useCallback(
    () => selectionStore.getItemLock(value),
    [selectionStore, value],
  )
  return useSyncExternalStore(
    selectionStore.subscribe,
    getLockSnapshot,
    getLockSnapshot,
  )
}

export function useFacetedFilterHasTitle(): boolean {
  const { titleRegistryStore } = useFacetedFilterRuntime()
  return useTitleRegistrySelector(titleRegistryStore, selectHasMountedTitle)
}

export function useFacetedFilterTitleId(): string | null {
  const { titleRegistryStore } = useFacetedFilterRuntime()
  return useTitleRegistrySelector(titleRegistryStore, selectTitleId)
}

export function useFacetedFilterHasInput(): boolean {
  const { inputSlotStore } = useFacetedFilterRuntime()
  return useSlotPresence(inputSlotStore)
}

export function useFacetedFilterFilteredCount(): number | null {
  return use(FacetedFilterFilteredCountContext)
}

export function useFacetedFilterAriaSetSize(): number | null {
  return use(FacetedFilterAriaSetSizeContext)
}

/**
 * Narrow public facade for custom triggers, filter pills, and composed controls.
 */
export function useFacetedFilter(): FacetedFilterContextValue {
  const state = useFacetedFilterState()
  const selection = useFacetedFilterSelection()
  const queryState = useFacetedFilterQueryState()
  const meta = useFacetedFilterMeta()
  const { actions, navigator } = useFacetedFilterRuntime()
  const resolvedAriaSetSize =
    useFacetedFilterAriaSetSize() ?? queryState.ariaSetSize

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
        scrollContainerRef: navigator.scrollContainerRef,
        getScrollElement: navigator.getScrollElement,
      },
    }),
    [
      actions,
      clearInput,
      meta.collection,
      navigator.getScrollElement,
      navigator.scrollContainerRef,
      queryState,
      resolvedAriaSetSize,
      selection,
      setInputValue,
      state,
    ],
  )
}

function FacetedFilterLiveRegion() {
  const { announcementStore } = useFacetedFilterRuntime()
  const snapshot = useSyncExternalStore(
    announcementStore.subscribe,
    announcementStore.getSnapshot,
    announcementStore.getSnapshot,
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
  virtualized,
  hasMore,
  totalCount,
  pinnedOutOfWindowCount,
  children,
}: {
  readonly active: boolean
  readonly virtualized: boolean
  readonly hasMore: boolean
  readonly totalCount: number | undefined
  readonly pinnedOutOfWindowCount: number
  readonly children: ReactNode
}) {
  const rawFiltered = Combobox.useFilteredItems<
    FacetOption<string> | FacetGroup<FacetOption<string>>
  >()
  const filteredLeafCount = active ? countFacetLeafItems(rawFiltered) : null
  const ariaSetSize =
    filteredLeafCount !== null
      ? (computeFacetAriaSetSize({
          virtualized,
          hasMore,
          leafCount: filteredLeafCount,
          totalCount,
          pinnedOutOfWindowCount,
        }) ?? null)
      : null

  return (
    <FacetedFilterFilteredCountContext value={filteredLeafCount}>
      <FacetedFilterAriaSetSizeContext value={ariaSetSize}>
        {children}
      </FacetedFilterAriaSetSizeContext>
    </FacetedFilterFilteredCountContext>
  )
}

export function FacetedFilterComboboxEngine({
  children,
}: {
  readonly children: ReactNode
}) {
  const state = useFacetedFilterState()
  const queryState = useFacetedFilterQueryState()
  const meta = useFacetedFilterMeta()
  const { actions, navigator } = useFacetedFilterRuntime()
  const { draftValues, resolveLabel } = useFacetedFilterSelection()
  const collatorFilter = Combobox.useFilter({ locale: meta.locale })

  const resolveLabelRef = useRef(resolveLabel)
  useIsomorphicLayoutEffect(() => {
    resolveLabelRef.current = resolveLabel
  }, [resolveLabel])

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
      navigator.emitHighlight(highlightedValue, {
        reason: mapBaseHighlightReason(eventDetails.reason),
        index: eventDetails.index,
        event: eventDetails.event,
      })
    },
    [navigator],
  )

  const resolvedFilter = useMemo(() => {
    if (meta.filter === null) {
      return null
    }
    if (typeof meta.filter === "function") {
      return meta.filter
    }
    return (item: FacetOption<string>, query: string) =>
      matchDefaultFacetOption(item, query, collatorFilter.contains)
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
      value={draftValues}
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
        virtualized={state.virtualized}
        hasMore={queryState.hasMore}
        totalCount={queryState.totalCount}
        pinnedOutOfWindowCount={queryState.pinnedOutOfWindowCount}
      >
        {children}
      </FacetedFilterFilteredCountBridge>
      <FacetedFilterLiveRegion />
    </Combobox.Root>
  )
}

export interface FacetedFilterCoreProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> extends FacetedFilterSharedProps<TItem> {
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
  readonly onRequestClose?: (() => void) | undefined
  readonly surface?: FacetedFilterSurfaceKind | undefined
  readonly coreActionsRef?:
    RefObject<FacetedFilterCoreActions | null> | undefined
}

interface FacetedFilterTransientSelection {
  readonly values: readonly string[]
  readonly baseline: readonly string[]
  readonly min: number
  readonly max: number | undefined
}

const COMBOBOX_ITEM_ACCESSORS = {
  getValue: (item: FacetOption<string>) => item.value,
  getLabel: (item: FacetOption<string>) => item.label,
}

function isErrorPresent(error: unknown): boolean {
  return error !== undefined && error !== null && error !== false
}

export function FacetedFilterCore<
  TItem extends FacetOption<string> = FacetOption<string>,
>({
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
  highlightItemOnHover = true,
  onItemHighlighted,
  totalCount,
  hasMore = false,
  isLoadingMore = false,
  loadMoreError,
  onLoadMore,
  onRetryLoadMore,
  open: openProp,
  onRequestClose,
  surface = "popover",
  coreActionsRef,
  children,
}: FacetedFilterCoreProps<TItem>) {
  const isInline = surface === "inline"
  const isOpen = isInline ? true : (openProp ?? false)
  const isLoadingControlled = isLoadingProp !== undefined
  const isLoading = isLoadingProp ?? false
  const hasError = isErrorPresent(error)
  const isIncomplete = hasMore === true
  const hasLoadMoreError = isErrorPresent(loadMoreError)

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

  const committedValues: readonly string[] = useMemo(() => {
    if (isValueControlled) {
      return toFacetValuesArray(valueProp)
    }
    return uncontrolledValues
  }, [isValueControlled, uncontrolledValues, valueProp])

  // Transient uncommitted state for immediate-mode exact-count (min === max && K > 1).
  // Paired with the committed baseline and bounds snapshot so external controlled value
  // or bound replacements automatically invalidate stale transient subsets (even in inline mode).
  const [transientSelection, setTransientSelection] =
    useState<FacetedFilterTransientSelection | null>(null)

  const isTransientSelectionValid =
    transientSelection !== null &&
    bounds.isExactCountMultiple &&
    transientSelection.min === bounds.min &&
    transientSelection.max === bounds.max &&
    areFacetStringArraysEqual(committedValues, transientSelection.baseline)

  if (transientSelection !== null && !isTransientSelectionValid) {
    setTransientSelection(null)
  }

  const activeTransientValues = isTransientSelectionValid
    ? transientSelection.values
    : null
  const draftValues =
    activeTransientValues !== null ? activeTransientValues : committedValues
  const draftValueSet = useMemo<ReadonlySet<string>>(
    () => new Set(draftValues),
    [draftValues],
  )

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

  const { isEmpty, canClear, canClearCommitted, canReset } =
    deriveFacetSelectionFlags({
      draftValues,
      committedValues,
      bounds,
      resolvedResetValues,
      isResetTargetValid,
    })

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
      setPinnedSnapshot(committedValues)
    }
    if (!isOpen) {
      if (pinnedSnapshot !== EMPTY_STRING_VALUES) {
        setPinnedSnapshot(EMPTY_STRING_VALUES)
      }
      if (transientSelection !== null) {
        setTransientSelection(null)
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

  const selectedOptionsByValue = useMemo(
    () => indexFacetOptionsByValue(selectedOptions),
    [selectedOptions],
  )

  const retainPinnedInCache = isOpen && selectedOrder === "pinned-on-open"
  const [cachedSelectedByValue, setCachedSelectedByValue] = useState<
    ReadonlyMap<string, FacetOption<string>>
  >(
    () =>
      reconcileSelectedOptionsCache({
        prevCache: null,
        draftValues: committedValues,
        committedValues,
        resetValues: resolvedResetValues,
        pinnedSnapshot,
        retainPinned: retainPinnedInCache,
        collection,
        selectedOptionsByValue,
      }) ?? new Map(),
  )

  const nextCacheMap = reconcileSelectedOptionsCache({
    prevCache: cachedSelectedByValue,
    draftValues,
    committedValues,
    resetValues: resolvedResetValues,
    pinnedSnapshot,
    retainPinned: retainPinnedInCache,
    collection,
    selectedOptionsByValue,
  })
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
    return Combobox.createItems<FacetOption<string>, string>(
      orderedData.data,
      COMBOBOX_ITEM_ACCESSORS,
    )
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
    const { knownData, filteredData } = buildExternalKnownFacetData({
      isCollectionNull,
      orderedData,
      draftValues,
      committedValues,
      resolveOptionForValue,
    })
    return {
      comboboxItems: Combobox.createItems<FacetOption<string>, string>(
        knownData,
        COMBOBOX_ITEM_ACCESSORS,
      ),
      comboboxFilteredItems: filteredData,
    }
  }, [
    committedValues,
    draftValues,
    isCollectionNull,
    isExternalFilter,
    orderedData,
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
  const titleRegistryStore = useTitleRegistryStore()
  const inputSlotStore = useSlotRegistrationStore()
  const [navigator] = useState<FacetedFilterNavigator>(() =>
    createFacetedFilterNavigator({
      hasRegisteredInput: inputSlotStore.getHasRegistered,
    }),
  )

  useEffect(() => {
    return () => {
      navigator.dispose()
    }
  }, [navigator])

  const selectionSnapshot = useMemo<FacetedFilterSelectionSnapshot>(
    () => ({
      selectionMode,
      minSelection: bounds.min,
      maxSelection: bounds.max,
      isExactCountMultiple: bounds.isExactCountMultiple,
      draftValues,
      draftValueSet,
      committedValues,
      isEmpty,
      canClear,
      canClearCommitted,
      canReset,
      resolveItem,
      resolveLabel,
    }),
    [
      bounds.isExactCountMultiple,
      bounds.max,
      bounds.min,
      canClear,
      canClearCommitted,
      canReset,
      committedValues,
      draftValueSet,
      draftValues,
      isEmpty,
      resolveItem,
      resolveLabel,
      selectionMode,
    ],
  )

  const selectionLiveConfig = useMemo<FacetedFilterSelectionLiveConfig>(
    () => ({
      committedValues,
      bounds,
      resolvedResetValues,
      isResetTargetValid,
      isValueControlled,
      disabled,
      isInline,
      closeOnSelect,
      selectionMode,
      onValueChange,
      onRequestClose,
      onSelectionLimit,
      formatSelectionLimit,
    }),
    [
      bounds,
      closeOnSelect,
      committedValues,
      disabled,
      formatSelectionLimit,
      isInline,
      isResetTargetValid,
      isValueControlled,
      onRequestClose,
      onSelectionLimit,
      onValueChange,
      resolvedResetValues,
      selectionMode,
    ],
  )

  const [selectionStore] = useState<FacetedFilterSelectionStore>(() =>
    createFacetedFilterSelectionStore(selectionSnapshot, selectionLiveConfig),
  )
  useIsomorphicLayoutEffect(() => {
    selectionStore.sync(selectionSnapshot, selectionLiveConfig)
  }, [selectionStore, selectionSnapshot, selectionLiveConfig])

  const latestAsyncRef = useRef({
    disabled,
    hasMore,
    isLoadingMore,
    onRetry,
    onLoadMore,
    onRetryLoadMore,
  })
  useIsomorphicLayoutEffect(() => {
    const live = latestAsyncRef.current
    live.disabled = disabled
    live.hasMore = hasMore
    live.isLoadingMore = isLoadingMore
    live.onRetry = onRetry
    live.onLoadMore = onLoadMore
    live.onRetryLoadMore = onRetryLoadMore
    navigator.setOnItemHighlighted(onItemHighlighted)
  }, [
    disabled,
    hasMore,
    isLoadingMore,
    navigator,
    onItemHighlighted,
    onLoadMore,
    onRetry,
    onRetryLoadMore,
  ])

  const notifySelectionLimit = useCallback(
    (
      reason: FacetedFilterSelectionLimitReason,
      value?: string,
      count?: number,
    ) => {
      const live = selectionStore.getLive()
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
    [announcementStore, selectionStore],
  )

  const applyTransientValues = useCallback(
    (nextValues: readonly string[]) => {
      const live = selectionStore.getLive()
      setTransientSelection({
        values: nextValues,
        baseline: live.committedValues,
        min: live.bounds.min,
        max: live.bounds.max,
      })
      selectionStore.applyPendingLocalDraft(nextValues)
    },
    [selectionStore],
  )

  const commitValues = useCallback(
    (nextValues: string[]) => {
      const live = selectionStore.getLive()
      setTransientSelection(null)
      if (!live.isValueControlled) {
        setUncontrolledValues(nextValues)
        selectionStore.applyPendingLocalDraft(nextValues, nextValues)
      } else {
        // Transient cleared while controlled prop has not yet re-rendered:
        // restore live draft to authoritative committedValues until render commit.
        selectionStore.applyPendingLocalDraft(live.committedValues)
      }
      live.onValueChange?.(nextValues)
    },
    [selectionStore],
  )

  const requestClose = useCallback(() => {
    selectionStore.getLive().onRequestClose?.()
  }, [selectionStore])

  const handleComboboxValueChange = useCallback(
    (rawNextValues: string[]) => {
      const live = selectionStore.getLive()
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
            requestClose()
          }
          return
        default: {
          const _exhaustive: never = transition
          void _exhaustive
        }
      }
    },
    [
      applyTransientValues,
      commitValues,
      notifySelectionLimit,
      requestClose,
      selectionStore,
    ],
  )

  const selectValues = useCallback(
    (nextValues: readonly string[]) => {
      handleComboboxValueChange([...nextValues])
    },
    [handleComboboxValueChange],
  )

  const toggleValue = useCallback(
    (value: string) => {
      const live = selectionStore.getLive()
      if (live.draftValueSet.has(value)) {
        handleComboboxValueChange(
          live.draftValues.filter((entry) => entry !== value),
        )
      } else {
        handleComboboxValueChange([...live.draftValues, value])
      }
    },
    [handleComboboxValueChange, selectionStore],
  )

  const clear = useCallback(() => {
    const live = selectionStore.getLive()
    if (live.disabled || !live.canClear) {
      return
    }
    commitValues([])
  }, [commitValues, selectionStore])

  const clearCommitted = useCallback(() => {
    const live = selectionStore.getLive()
    if (live.disabled || !live.canClearCommitted) {
      return
    }
    commitValues([])
  }, [commitValues, selectionStore])

  const reset = useCallback(() => {
    const live = selectionStore.getLive()
    if (live.disabled || !live.canReset) {
      return
    }
    commitValues([...live.resolvedResetValues])
  }, [commitValues, selectionStore])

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

  const clearQuery = useCallback(
    (reason: FacetInputChangeReason = "clear-button", event?: Event) => {
      setInputValueWithReason("", { reason, event })
      navigator.focusInput()
    },
    [navigator, setInputValueWithReason],
  )

  const actionsValue = useMemo<FacetedFilterInternalActions>(
    () => ({
      handleComboboxValueChange,
      handleInputValueChange: setInputValueWithReason,
      clearQuery,
      selectValues,
      toggleValue,
      clear,
      clearCommitted,
      reset,
      retry,
      loadMore,
      retryLoadMore,
      requestClose,
      announce,
      notifySelectionLimit,
      registerTitle: titleRegistryStore.registerTitle,
      registerInput: inputSlotStore.register,
    }),
    [
      announce,
      clear,
      clearCommitted,
      clearQuery,
      handleComboboxValueChange,
      inputSlotStore.register,
      loadMore,
      notifySelectionLimit,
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

  const runtimeValue = useMemo<FacetedFilterRuntime>(
    () => ({
      selectionStore,
      announcementStore,
      titleRegistryStore,
      inputSlotStore,
      navigator,
      actions: actionsValue,
    }),
    [
      actionsValue,
      announcementStore,
      inputSlotStore,
      navigator,
      selectionStore,
      titleRegistryStore,
    ],
  )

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
      title,
      icon,
      selectionMode,
      surface,
      isInline,
      highlightItemOnHover,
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
      disabled,
      highlightItemOnHover,
      icon,
      isInline,
      isOpen,
      isResetTargetValid,
      resolvedResetValues,
      selectionMode,
      surface,
      title,
      virtualized,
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

  const metaValue = useMemo<FacetedFilterInternalMeta>(
    () => ({
      collection,
      filter: normalizedFilter,
      locale,
      surface,
    }),
    [collection, locale, normalizedFilter, surface],
  )

  return (
    <FacetedFilterRuntimeContext value={runtimeValue}>
      <FacetedFilterStateContext value={stateValue}>
        <FacetedFilterSelectionContext value={selectionSnapshot}>
          <FacetedFilterQueryStateContext value={queryStateValue}>
            <FacetedFilterMetaContext value={metaValue}>
              {children}
            </FacetedFilterMetaContext>
          </FacetedFilterQueryStateContext>
        </FacetedFilterSelectionContext>
      </FacetedFilterStateContext>
    </FacetedFilterRuntimeContext>
  )
}
