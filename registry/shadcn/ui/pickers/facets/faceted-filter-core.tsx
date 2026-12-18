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
  computeFacetAriaSetSize,
  countFacetLeafItems,
  createFacetedFilterAnnouncementStore,
  createFacetedFilterSlotPresenceStore,
  createFacetedFilterTitleRegistryStore,
  mapBaseHighlightReason,
  mapBaseInputReason,
  matchDefaultFacetOption,
  projectFacetedFilterQuery,
  type FacetedFilterAnnouncementStore,
  type FacetedFilterContextValue,
  type FacetedFilterSharedProps,
  type FacetedFilterSlotPresenceStore,
  type FacetedFilterSurfaceKind,
  type FacetedFilterTitleRegistryStore,
} from "@/components/ui/shadcn-extended/faceted-filter-model"
import {
  createFacetedFilterNavigator,
  type FacetedFilterNavigator,
} from "@/components/ui/shadcn-extended/faceted-filter-navigator"
import {
  createFacetedFilterSelectionStore,
  EMPTY_STRING_VALUES,
  type FacetedFilterItemLock,
  type FacetedFilterSelectionLimitReason,
  type FacetedFilterSelectionMode,
  type FacetedFilterSelectionRenderOverride,
  type FacetedFilterSelectionSnapshot,
  type FacetedFilterSelectionStateInput,
  type FacetedFilterSelectionStore,
} from "@/components/ui/shadcn-extended/faceted-filter-selection"
import {
  createFacetItems,
  isFacetItemCollection,
  type FacetGroup,
  type FacetInputChangeDetails,
  type FacetInputChangeReason,
  type FacetItemCollection,
  type FacetOption,
} from "@/lib/facet-items"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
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
  readonly registerDescription: (id?: string) => () => void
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
  readonly titleRegistryStore: FacetedFilterTitleRegistryStore
  readonly descriptionRegistryStore: FacetedFilterTitleRegistryStore
  readonly inputSlotStore: FacetedFilterSlotPresenceStore
  readonly navigator: FacetedFilterNavigator
  readonly actions: FacetedFilterInternalActions
}

interface FacetedFilterResolvedSelection extends FacetedFilterSelectionSnapshot {
  readonly resolveItem: (value: string) => FacetOption<string> | undefined
  readonly resolveLabel: (value: string) => string
}

const FACETED_FILTER_CONTEXT_ERROR =
  "FacetedFilter sub-components must be used within <FacetedFilter> or <FacetedFilterInline>."

const FacetedFilterRuntimeContext =
  /*#__PURE__*/ createContext<FacetedFilterRuntime | null>(null)
const FacetedFilterStateContext =
  /*#__PURE__*/ createContext<FacetedFilterInternalState | null>(null)
const FacetedFilterSelectionContext =
  /*#__PURE__*/ createContext<FacetedFilterResolvedSelection | null>(null)
const FacetedFilterRenderOverrideContext =
  /*#__PURE__*/ createContext<FacetedFilterSelectionRenderOverride | null>(null)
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

export function useFacetedFilterSelection(): FacetedFilterResolvedSelection {
  const ctx = use(FacetedFilterSelectionContext)
  if (ctx === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return ctx
}

export function useFacetedFilterSelectionSelector<
  TSelected extends string | number | boolean | null | undefined,
>(
  selector: (snapshot: FacetedFilterSelectionSnapshot) => TSelected,
): TSelected {
  const { selectionStore } = useFacetedFilterRuntime()
  const renderOverride = use(FacetedFilterRenderOverrideContext)
  const getSelectedSnapshot = useCallback(
    () =>
      selector(
        renderOverride !== null &&
          renderOverride.revision === selectionStore.getStoreRevision()
          ? renderOverride.snapshot
          : selectionStore.getSnapshot(),
      ),
    [renderOverride, selectionStore, selector],
  )
  return useSyncExternalStore(
    selectionStore.subscribe,
    getSelectedSnapshot,
    getSelectedSnapshot,
  )
}

export function useFacetedFilterItemLock(value: string): FacetedFilterItemLock {
  const { selectionStore } = useFacetedFilterRuntime()
  const renderOverride = use(FacetedFilterRenderOverrideContext)
  const getLockSnapshot = useCallback(
    () =>
      selectionStore.getItemLock(
        value,
        renderOverride !== null &&
          renderOverride.revision === selectionStore.getStoreRevision()
          ? renderOverride.snapshot
          : undefined,
      ),
    [renderOverride, selectionStore, value],
  )
  return useSyncExternalStore(
    selectionStore.subscribe,
    getLockSnapshot,
    getLockSnapshot,
  )
}

export function useFacetedFilterHasTitle(): boolean {
  const { titleRegistryStore } = useFacetedFilterRuntime()
  return useSyncExternalStore(
    titleRegistryStore.subscribe,
    titleRegistryStore.getHasTitle,
    titleRegistryStore.getServerHasTitle,
  )
}

export function useFacetedFilterTitleId(): string | null {
  const { titleRegistryStore } = useFacetedFilterRuntime()
  return useSyncExternalStore(
    titleRegistryStore.subscribe,
    titleRegistryStore.getTitleId,
    titleRegistryStore.getServerTitleId,
  )
}

export function useFacetedFilterDescriptionId(): string | null {
  const { descriptionRegistryStore } = useFacetedFilterRuntime()
  return useSyncExternalStore(
    descriptionRegistryStore.subscribe,
    descriptionRegistryStore.getTitleId,
    descriptionRegistryStore.getServerTitleId,
  )
}

export function useFacetedFilterHasInput(): boolean {
  const { inputSlotStore } = useFacetedFilterRuntime()
  return useSyncExternalStore(
    inputSlotStore.subscribe,
    inputSlotStore.getHasRegistered,
    inputSlotStore.getServerHasRegistered,
  )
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
      actions.selectValues(next)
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

const COMBOBOX_ITEM_ACCESSORS = {
  getValue: (item: FacetOption<string>) => item.value,
  getLabel: (item: FacetOption<string>) => item.label,
}

function isErrorPresent(error: unknown): boolean {
  return error !== undefined && error !== null && error !== false
}

function useFacetedFilterSelectionState<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  props: FacetedFilterCoreProps<TItem>,
  surface: FacetedFilterSurfaceKind,
  isInline: boolean,
  isOpen: boolean,
  announce: (text: string) => void,
) {
  const {
    title,
    icon,
    selectionMode,
    value: valueProp,
    defaultValue: defaultValueProp,
    resetValue: resetValueProp,
    minSelection: minSelectionProp,
    maxSelection: maxSelectionProp,
    closeOnSelect = true,
    disabled = false,
    virtualized = false,
    highlightItemOnHover = true,
    onValueChange,
    onRequestClose,
    onSelectionLimit,
    formatSelectionLimit,
  } = props

  const selectionStateInput = useMemo<FacetedFilterSelectionStateInput>(
    () => ({
      selectionMode,
      value: valueProp,
      defaultValue: defaultValueProp,
      resetValue: resetValueProp,
      minSelection: minSelectionProp,
      maxSelection: maxSelectionProp,
      open: isOpen,
      isInline,
    }),
    [
      defaultValueProp,
      isInline,
      isOpen,
      maxSelectionProp,
      minSelectionProp,
      resetValueProp,
      selectionMode,
      valueProp,
    ],
  )

  const [selectionStore] = useState<FacetedFilterSelectionStore>(() =>
    createFacetedFilterSelectionStore(
      {
        ...selectionStateInput,
        disabled,
        closeOnSelect,
        onValueChange,
        onRequestClose,
        onSelectionLimit,
        formatSelectionLimit,
      },
      { announce },
    ),
  )

  const storeRevision = useSyncExternalStore(
    selectionStore.subscribe,
    selectionStore.getStoreRevision,
    selectionStore.getStoreRevision,
  )

  const { snapshot, boundsWarnings, renderOverride } = useMemo(
    () => selectionStore.deriveRenderState(selectionStateInput, storeRevision),
    [selectionStateInput, selectionStore, storeRevision],
  )

  useIsomorphicLayoutEffect(() => {
    selectionStore.sync({
      ...selectionStateInput,
      disabled,
      closeOnSelect,
      onValueChange,
      onRequestClose,
      onSelectionLimit,
      formatSelectionLimit,
    })
  }, [
    closeOnSelect,
    disabled,
    formatSelectionLimit,
    onRequestClose,
    onSelectionLimit,
    onValueChange,
    selectionStateInput,
    selectionStore,
  ])

  const warnedBoundsRef = useRef<string>("")
  useEffect(() => {
    if (!isDevEnvironment() || boundsWarnings.length === 0) {
      return
    }
    const key = boundsWarnings.join("\n")
    if (warnedBoundsRef.current === key) {
      return
    }
    warnedBoundsRef.current = key
    for (const warning of boundsWarnings) {
      console.warn(warning)
    }
  }, [boundsWarnings])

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
      isResetTargetValid: snapshot.isResetTargetValid,
      minSelection: snapshot.minSelection,
      maxSelection: snapshot.maxSelection,
      isExactCountMultiple: snapshot.isExactCountMultiple,
    }),
    [
      disabled,
      highlightItemOnHover,
      icon,
      isInline,
      isOpen,
      selectionMode,
      snapshot.isExactCountMultiple,
      snapshot.isResetTargetValid,
      snapshot.maxSelection,
      snapshot.minSelection,
      surface,
      title,
      virtualized,
    ],
  )

  return {
    selectionStore,
    snapshot,
    renderOverride,
    stateValue,
  }
}

function useFacetedFilterInputState<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  props: FacetedFilterCoreProps<TItem>,
  draftValues: readonly string[],
  committedValues: readonly string[],
  isOpen: boolean,
) {
  const {
    inputValue: inputValueProp,
    defaultInputValue = "",
    onInputValueChange,
    resetInputOnClose = true,
    selectedOrder = "natural",
    coreActionsRef,
  } = props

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
    const nextPinned =
      isOpen && selectedOrder === "pinned-on-open"
        ? committedValues
        : EMPTY_STRING_VALUES
    if (nextPinned !== pinnedSnapshot) {
      setPinnedSnapshot(nextPinned)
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

  return {
    inputValue,
    setInputValueWithReason,
    pinnedSnapshot,
  }
}

function useFacetedFilterQueryData<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  props: FacetedFilterCoreProps<TItem>,
  {
    surface,
    isOpen,
    inputValue,
    pinnedSnapshot,
    draftValues,
    committedValues,
    resolvedResetValues,
  }: {
    readonly surface: FacetedFilterSurfaceKind
    readonly isOpen: boolean
    readonly inputValue: string
    readonly pinnedSnapshot: readonly string[]
    readonly draftValues: readonly string[]
    readonly committedValues: readonly string[]
    readonly resolvedResetValues: readonly string[]
  },
) {
  const {
    items,
    filter: filterProp,
    locale,
    virtualized = false,
    isLoading: isLoadingProp,
    error,
    totalCount,
    hasMore = false,
    isLoadingMore = false,
    loadMoreError,
    selectedOrder = "natural",
    selectedGroupLabel = "Selected",
    selectedOptions,
    resolveOption,
    formatSelectedLabel,
  } = props

  const isLoadingControlled = isLoadingProp !== undefined
  const isLoading = isLoadingProp ?? false
  const hasError = isErrorPresent(error)
  const isIncomplete = hasMore === true
  const hasLoadMoreError = isErrorPresent(loadMoreError)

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

  const isEmptyQuery = inputValue.trim().length === 0
  const isExternalFilter = filterProp === null

  const queryBaseInput = useMemo(
    () => ({
      collection,
      selectedOrder,
      selectedGroupLabel,
      selectedOptions,
      resolveOption,
      formatSelectedLabel,
      draftValues,
      committedValues,
      resetValues: resolvedResetValues,
      pinnedSnapshot,
      isOpen,
      isEmptyQuery,
      isExternalFilter,
      virtualized,
      hasMore,
      totalCount,
      isLoading,
    }),
    [
      collection,
      committedValues,
      draftValues,
      formatSelectedLabel,
      hasMore,
      isEmptyQuery,
      isExternalFilter,
      isLoading,
      isOpen,
      pinnedSnapshot,
      resolveOption,
      resolvedResetValues,
      selectedGroupLabel,
      selectedOptions,
      selectedOrder,
      totalCount,
      virtualized,
    ],
  )

  const [cachedSelectedByValue, setCachedSelectedByValue] = useState<
    ReadonlyMap<string, FacetOption<string>>
  >(
    () =>
      projectFacetedFilterQuery({
        ...queryBaseInput,
        draftValues: committedValues,
        prevSelectedCache: null,
      }).selectedCache,
  )

  const projection = useMemo(
    () =>
      projectFacetedFilterQuery({
        ...queryBaseInput,
        prevSelectedCache: cachedSelectedByValue,
      }),
    [cachedSelectedByValue, queryBaseInput],
  )
  if (projection.nextSelectedCache !== null) {
    setCachedSelectedByValue(projection.nextSelectedCache)
  }

  const comboboxItems = useMemo(
    () =>
      projection.comboboxSourceData !== undefined
        ? Combobox.createItems<FacetOption<string>, string>(
            projection.comboboxSourceData,
            COMBOBOX_ITEM_ACCESSORS,
          )
        : undefined,
    [projection.comboboxSourceData],
  )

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

  const queryStateValue = useMemo<FacetedFilterQueryState>(
    () => ({
      inputValue,
      isLoading,
      isLoadingControlled,
      isInitialLoading: projection.isInitialLoading,
      isRefetching: projection.isRefetching,
      hasError,
      error,
      hasMore,
      isIncomplete,
      isLoadingMore,
      loadMoreError,
      hasLoadMoreError,
      totalCount,
      ariaSetSize: projection.ariaSetSize,
      pinnedOutOfWindowCount: projection.pinnedOutOfWindowCount,
      displayedLeafCount: projection.leafCount,
      comboboxItems,
      comboboxFilteredItems: projection.comboboxFilteredData,
    }),
    [
      comboboxItems,
      error,
      hasError,
      hasLoadMoreError,
      hasMore,
      inputValue,
      isIncomplete,
      isLoading,
      isLoadingControlled,
      isLoadingMore,
      loadMoreError,
      projection.ariaSetSize,
      projection.comboboxFilteredData,
      projection.isInitialLoading,
      projection.isRefetching,
      projection.leafCount,
      projection.pinnedOutOfWindowCount,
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

  return {
    queryStateValue,
    metaValue,
    resolveItem: projection.resolveItem,
    resolveLabel: projection.resolveLabel,
  }
}

function useFacetedFilterActionHandlers<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  props: FacetedFilterCoreProps<TItem>,
  {
    selectionStore,
    announcementStore,
    titleRegistryStore,
    descriptionRegistryStore,
    inputSlotStore,
    navigator,
    setInputValueWithReason,
  }: {
    readonly selectionStore: FacetedFilterSelectionStore
    readonly announcementStore: FacetedFilterAnnouncementStore
    readonly titleRegistryStore: FacetedFilterTitleRegistryStore
    readonly descriptionRegistryStore: FacetedFilterTitleRegistryStore
    readonly inputSlotStore: FacetedFilterSlotPresenceStore
    readonly navigator: FacetedFilterNavigator
    readonly setInputValueWithReason: (
      nextQuery: string,
      details: FacetInputChangeDetails,
    ) => void
  },
): FacetedFilterInternalActions {
  const {
    disabled = false,
    hasMore = false,
    isLoadingMore = false,
    onRetry,
    onLoadMore,
    onRetryLoadMore,
    onRequestClose,
    onItemHighlighted,
  } = props

  const latestAsyncRef = useRef({
    disabled,
    hasMore,
    isLoadingMore,
    onRetry,
    onLoadMore,
    onRetryLoadMore,
    onRequestClose,
  })
  useIsomorphicLayoutEffect(() => {
    const live = latestAsyncRef.current
    live.disabled = disabled
    live.hasMore = hasMore
    live.isLoadingMore = isLoadingMore
    live.onRetry = onRetry
    live.onLoadMore = onLoadMore
    live.onRetryLoadMore = onRetryLoadMore
    live.onRequestClose = onRequestClose
    navigator.setOnItemHighlighted(onItemHighlighted)
  }, [
    disabled,
    hasMore,
    isLoadingMore,
    navigator,
    onItemHighlighted,
    onLoadMore,
    onRequestClose,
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

  const requestClose = useCallback(() => {
    latestAsyncRef.current.onRequestClose?.()
  }, [])

  const clearQuery = useCallback(
    (reason: FacetInputChangeReason = "clear-button", event?: Event) => {
      setInputValueWithReason("", { reason, event })
      navigator.focusInput()
    },
    [navigator, setInputValueWithReason],
  )

  return useMemo<FacetedFilterInternalActions>(
    () => ({
      handleInputValueChange: setInputValueWithReason,
      clearQuery,
      selectValues: selectionStore.select,
      toggleValue: selectionStore.toggle,
      clear: selectionStore.clear,
      clearCommitted: selectionStore.clearCommitted,
      reset: selectionStore.reset,
      retry,
      loadMore,
      retryLoadMore,
      requestClose,
      announce: announcementStore.announce,
      notifySelectionLimit: selectionStore.notifySelectionLimit,
      registerTitle: titleRegistryStore.registerTitle,
      registerDescription: descriptionRegistryStore.registerTitle,
      registerInput: inputSlotStore.register,
    }),
    [
      announcementStore,
      clearQuery,
      descriptionRegistryStore,
      inputSlotStore,
      loadMore,
      requestClose,
      retry,
      retryLoadMore,
      selectionStore,
      setInputValueWithReason,
      titleRegistryStore,
    ],
  )
}

export function FacetedFilterCore<
  TItem extends FacetOption<string> = FacetOption<string>,
>(props: FacetedFilterCoreProps<TItem>) {
  const { surface = "popover", open: openProp, children } = props
  const isInline = surface === "inline"
  const isOpen = isInline ? true : (openProp ?? false)

  const [announcementStore] = useState<FacetedFilterAnnouncementStore>(
    createFacetedFilterAnnouncementStore,
  )
  const [titleRegistryStore] = useState<FacetedFilterTitleRegistryStore>(
    createFacetedFilterTitleRegistryStore,
  )
  const [descriptionRegistryStore] = useState<FacetedFilterTitleRegistryStore>(
    createFacetedFilterTitleRegistryStore,
  )
  const [inputSlotStore] = useState<FacetedFilterSlotPresenceStore>(
    createFacetedFilterSlotPresenceStore,
  )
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

  const selection = useFacetedFilterSelectionState(
    props,
    surface,
    isInline,
    isOpen,
    announcementStore.announce,
  )
  const input = useFacetedFilterInputState(
    props,
    selection.snapshot.draftValues,
    selection.snapshot.committedValues,
    isOpen,
  )
  const query = useFacetedFilterQueryData(props, {
    surface,
    isOpen,
    inputValue: input.inputValue,
    pinnedSnapshot: input.pinnedSnapshot,
    draftValues: selection.snapshot.draftValues,
    committedValues: selection.snapshot.committedValues,
    resolvedResetValues: selection.snapshot.resetValues,
  })

  const selectionContextValue = useMemo<FacetedFilterResolvedSelection>(
    () => ({
      ...selection.snapshot,
      resolveItem: query.resolveItem,
      resolveLabel: query.resolveLabel,
    }),
    [query.resolveItem, query.resolveLabel, selection.snapshot],
  )

  const actionsValue = useFacetedFilterActionHandlers(props, {
    selectionStore: selection.selectionStore,
    announcementStore,
    titleRegistryStore,
    descriptionRegistryStore,
    inputSlotStore,
    navigator,
    setInputValueWithReason: input.setInputValueWithReason,
  })

  const runtimeValue = useMemo<FacetedFilterRuntime>(
    () => ({
      selectionStore: selection.selectionStore,
      announcementStore,
      titleRegistryStore,
      descriptionRegistryStore,
      inputSlotStore,
      navigator,
      actions: actionsValue,
    }),
    [
      actionsValue,
      announcementStore,
      descriptionRegistryStore,
      inputSlotStore,
      navigator,
      selection.selectionStore,
      titleRegistryStore,
    ],
  )

  return (
    <FacetedFilterRuntimeContext value={runtimeValue}>
      <FacetedFilterStateContext value={selection.stateValue}>
        <FacetedFilterSelectionContext value={selectionContextValue}>
          <FacetedFilterRenderOverrideContext value={selection.renderOverride}>
            <FacetedFilterQueryStateContext value={query.queryStateValue}>
              <FacetedFilterMetaContext value={query.metaValue}>
                {children}
              </FacetedFilterMetaContext>
            </FacetedFilterQueryStateContext>
          </FacetedFilterRenderOverrideContext>
        </FacetedFilterSelectionContext>
      </FacetedFilterStateContext>
    </FacetedFilterRuntimeContext>
  )
}
