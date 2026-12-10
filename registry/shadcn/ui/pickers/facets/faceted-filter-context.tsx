"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import {
  computeFacetAriaSetSize,
  countFacetLeafItems,
  mapBaseHighlightReason,
  mapBaseInputReason,
  resolveFacetItemLock,
  type FacetedFilterContextValue,
  type FacetedFilterHighlightListener,
  type FacetedFilterInternalBridge,
  type FacetedFilterItemLock,
  type FacetedFilterPickerSurface,
  type FacetedFilterSelectionLimitReason,
  type FacetedFilterSelectionMode,
  type FacetedFilterSurfaceKind,
} from "@/lib/faceted-filter-helpers"
import type {
  FacetGroup,
  FacetHighlightDetails,
  FacetInputChangeDetails,
  FacetInputChangeReason,
  FacetItemCollection,
  FacetOption,
} from "@/lib/facet-items"
import {
  useIsomorphicLayoutEffect,
  useSlotPresence,
  useTitleRegistrySelector,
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
  readonly style?: PopoverPrimitive.Trigger.Props["style"]
  readonly triggerProps?:
    | Omit<
        ComponentProps<"button">,
        "className" | "disabled" | "children" | "style"
      >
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

export interface FacetedFilterRenderDescriptionProps extends Omit<
  PopoverPrimitive.Description.Props,
  "id" | "ref"
> {
  readonly id: string
  readonly descriptionRef: Ref<HTMLParagraphElement>
}

export interface FacetedFilterCoreActions {
  readonly resetInputOnClose: () => void
}

/**
 * Static surface & render adapter seam injected by `FacetedFilter`,
 * `FacetedFilterInline`, and `AdaptiveFacetedFilter` so one Combobox engine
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
    ((props: FacetedFilterRenderDescriptionProps) => ReactNode) | undefined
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
  readonly canClearCommitted: boolean
  readonly canReset: boolean
  readonly resolveItem: (value: string) => FacetOption<string> | undefined
  readonly resolveLabel: (value: string) => string
}

export interface FacetedFilterSelectionStoreSnapshot {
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
}

export interface FacetedFilterSelectionStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => FacetedFilterSelectionStoreSnapshot
  readonly getItemLock: (value: string) => FacetedFilterItemLock
  readonly update: (next: FacetedFilterSelectionStoreSnapshot) => void
}

export function createFacetedFilterSelectionStore(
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
        snapshot.canClearCommitted === next.canClearCommitted &&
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

export interface FacetedFilterAnnouncementSnapshot {
  readonly seq: number
  readonly text: string
}

export interface FacetedFilterAnnouncementStore {
  readonly getSnapshot: () => FacetedFilterAnnouncementSnapshot
  readonly subscribe: (listener: () => void) => () => void
  readonly announce: (text: string) => void
}

const INITIAL_ANNOUNCEMENT_SNAPSHOT: FacetedFilterAnnouncementSnapshot =
  Object.freeze({ seq: 0, text: "" })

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
  readonly registerHighlightListener: (
    listener: FacetedFilterHighlightListener,
  ) => () => void
  readonly emitItemHighlight: (
    value: string | undefined,
    details: FacetHighlightDetails,
  ) => void
}

export interface FacetedFilterInternalMeta extends FacetedFilterInternalBridge {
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
  "FacetedFilter sub-components must be used within <FacetedFilter>, <FacetedFilterInline>, or <AdaptiveFacetedFilter>."

export const FacetedFilterStateContext =
  createContext<FacetedFilterInternalState | null>(null)
export const FacetedFilterSelectionContext =
  createContext<FacetedFilterSelectionState | null>(null)
export const FacetedFilterSelectionStoreContext =
  createContext<FacetedFilterSelectionStore | null>(null)
export const FacetedFilterQueryStateContext =
  createContext<FacetedFilterQueryState | null>(null)
export const FacetedFilterAnnouncementContext =
  createContext<FacetedFilterAnnouncementStore | null>(null)
export const FacetedFilterActionsContext =
  createContext<FacetedFilterInternalActions | null>(null)
export const FacetedFilterBridgeContext =
  createContext<FacetedFilterInternalBridge | null>(null)
export const FacetedFilterMetaContext =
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
