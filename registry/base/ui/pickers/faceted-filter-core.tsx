"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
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
  toFacetValuesArray,
  useIsomorphicLayoutEffect,
  useTitleRegistry,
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
  type FacetHighlightReason,
  type FacetInputChangeDetails,
  type FacetInputChangeReason,
  type FacetItemCollection,
  type FacetOption,
} from "@/lib/facet-items"

export type FacetedFilterActions = PopoverPrimitive.Root.Actions

export type FacetedFilterOpenChangeDetails =
  PopoverPrimitive.Root.ChangeEventDetails

export type FacetedFilterVirtualScrollAlign =
  "auto" | "start" | "center" | "end"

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

export interface FacetedFilterCoreActions {
  readonly resetInputOnClose: () => void
}

/**
 * Internal adapter seam injected by `FacetedFilter`, `FacetedFilterInline`,
 * and `ResponsiveFacetedFilter` (#104) so one Combobox engine serves every
 * surface without importing `responsive-overlay` or `selection-commit`.
 */
export interface FacetedFilterAdapter {
  readonly surface?: FacetedFilterSurfaceKind | undefined
  readonly pickerSurface?: FacetedFilterPickerSurface | undefined
  readonly isCoarse?: boolean | undefined
  readonly isHubMode?: boolean | undefined
  readonly isHubAdapted?: boolean | undefined
  readonly commitMode?: "immediate" | "staged" | undefined
  readonly open?: boolean | undefined
  readonly deferInputResetToCloseComplete?: boolean | undefined
  readonly draftValuesOverride?: readonly string[] | undefined
  readonly committedValuesOverride?: readonly string[] | undefined
  readonly canClearOverride?: boolean | undefined
  readonly canResetOverride?: boolean | undefined
  readonly onSelectValues?: ((nextValues: string[]) => void) | undefined
  readonly onClearOverride?: (() => void) | undefined
  readonly onResetOverride?: (() => void) | undefined
  readonly onRequestClose?: (() => void) | undefined
  readonly renderInputWrapper?: ((children: ReactNode) => ReactNode) | undefined
  readonly renderScrollWrapper?:
    ((props: FacetedFilterRenderScrollWrapperProps) => ReactNode) | undefined
  readonly renderFooterWrapper?:
    ((props: FacetedFilterRenderFooterWrapperProps) => ReactNode) | undefined
  readonly renderTriggerPrimitive?:
    ((props: FacetedFilterRenderTriggerProps) => ReactNode) | undefined
  readonly renderClosePrimitive?:
    ((props: PopoverPrimitive.Close.Props) => ReactNode) | undefined
}

interface FacetedFilterHighlightListenerMeta {
  readonly suppressAutoScroll?: boolean | undefined
}

interface FacetedFilterHighlightListener {
  (
    value: string | undefined,
    details: FacetHighlightDetails,
    meta?: FacetedFilterHighlightListenerMeta,
  ): void
}

interface FacetedFilterSearchlessTypeaheadHandler {
  (query: string, event: KeyboardEvent): boolean
}

interface FacetedFilterVirtualKeyDownHandler {
  (event: KeyboardEvent, source: "input" | "list"): boolean
}

interface FacetedFilterVirtualWindowSnapshot {
  readonly lastRenderedLeafIndex: number
  readonly leafCount: number
}

interface FacetedFilterVirtualWindowListener {
  (snapshot: FacetedFilterVirtualWindowSnapshot): void
}

interface FacetedFilterSyncActiveIndexOptions {
  readonly reason?: FacetHighlightReason | undefined
  readonly suppressAutoScroll?: boolean | undefined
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
  readonly hasMore: boolean
  readonly isIncomplete: boolean
  readonly isLoadingMore: boolean
  readonly loadMoreError: unknown
  readonly hasLoadMoreError: boolean
  readonly totalCount: number | undefined
  readonly ariaSetSize: number | undefined
  readonly pinnedOutOfWindowCount: number
  readonly displayedLeafCount: number
  readonly scrollContainerElement: HTMLDivElement | null
  readonly draftValues: readonly string[]
  readonly committedValues: readonly string[]
  readonly resetValues: readonly string[]
  readonly isEmpty: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly isResetTargetValid: boolean
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly isExactCountMultiple: boolean
  readonly inputValue: string
  readonly isLoading: boolean
  readonly isLoadingControlled: boolean
  readonly isInitialLoading: boolean
  readonly isRefetching: boolean
  readonly hasError: boolean
  readonly error: unknown
  readonly hasTitle: boolean
  readonly titleId: string | null
  readonly hasInput: boolean
  readonly isGrouped: boolean
  readonly announcement: { readonly seq: number; readonly text: string }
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

interface FacetedFilterInternalBridge {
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

interface FacetedFilterInternalMeta extends FacetedFilterInternalBridge {
  readonly collection: FacetItemCollection<FacetOption<string>, string> | null
  readonly comboboxItems:
    | ReturnType<typeof Combobox.createItems<FacetOption<string>, string>>
    | undefined
  readonly comboboxFilteredItems:
    | readonly FacetOption<string>[]
    | readonly FacetGroup<FacetOption<string>>[]
    | undefined
  readonly filter:
    null | ((item: FacetOption<string>, query: string) => boolean) | undefined
  readonly locale: Intl.LocalesArgument | undefined
  readonly resolveItem: (value: string) => FacetOption<string> | undefined
  readonly resolveLabel: (value: string) => string
  readonly adapter: FacetedFilterAdapter
}

interface FacetedFilterInternalContextValue {
  readonly state: FacetedFilterInternalState
  readonly actions: FacetedFilterInternalActions
  readonly meta: FacetedFilterInternalMeta
}

const FACETED_FILTER_CONTEXT_ERROR =
  "FacetedFilter sub-components must be used within <FacetedFilter>, <FacetedFilterInline>, or <ResponsiveFacetedFilter>."

const FacetedFilterStateContext =
  createContext<FacetedFilterInternalState | null>(null)
const FacetedFilterActionsContext =
  createContext<FacetedFilterInternalActions | null>(null)
const FacetedFilterBridgeContext =
  createContext<FacetedFilterInternalBridge | null>(null)
const FacetedFilterMetaContext =
  createContext<FacetedFilterInternalMeta | null>(null)

export function useFacetedFilterState(): FacetedFilterInternalState {
  const ctx = use(FacetedFilterStateContext)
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

export function useFacetedFilterInternal(): FacetedFilterInternalContextValue {
  const state = useFacetedFilterState()
  const actions = useFacetedFilterActions()
  const meta = use(FacetedFilterMetaContext)
  if (meta === null) {
    throw new Error(FACETED_FILTER_CONTEXT_ERROR)
  }
  return { state, actions, meta }
}

/**
 * Synchronous flag set by `<FacetedFilterViewport>` (#103) so
 * `<FacetedFilterList>` avoids creating a nested scroll container.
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

export interface FacetedFilterPublicState {
  readonly selectionMode: FacetedFilterSelectionMode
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

/**
 * Narrow public facade for custom triggers, filter pills, and composed controls.
 */
export function useFacetedFilter(): FacetedFilterContextValue {
  const { state, actions, meta } = useFacetedFilterInternal()
  const filteredLeafCount = useFacetedFilterFilteredCount()

  const resolvedAriaSetSize =
    filteredLeafCount !== null
      ? computeFacetAriaSetSize({
          virtualized: state.virtualized,
          hasMore: state.hasMore,
          leafCount: filteredLeafCount,
          totalCount: state.totalCount,
          pinnedOutOfWindowCount: state.pinnedOutOfWindowCount,
        })
      : state.ariaSetSize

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
        open: state.open,
        disabled: state.disabled,
        virtualized: state.virtualized,
        values: state.draftValues,
        committedValues: state.committedValues,
        count: state.committedValues.length,
        isEmpty: state.isEmpty,
        canClear: state.canClear,
        canReset: state.canReset,
        inputValue: state.inputValue,
        isLoading: state.isLoading,
        isInitialLoading: state.isInitialLoading,
        isRefetching: state.isRefetching,
        hasError: state.hasError,
        error: state.error,
        minSelection: state.minSelection,
        maxSelection: state.maxSelection,
        hasMore: state.hasMore,
        isIncomplete: state.isIncomplete,
        isLoadingMore: state.isLoadingMore,
        loadMoreError: state.loadMoreError,
        hasLoadMoreError: state.hasLoadMoreError,
        totalCount: state.totalCount,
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
        resolveItem: meta.resolveItem,
        resolveLabel: meta.resolveLabel,
        scrollContainerRef: meta.scrollContainerRef,
        getScrollElement: meta.getScrollElement,
      },
    }),
    [actions, clearInput, meta, resolvedAriaSetSize, setInputValue, state],
  )
}

export interface FacetedFilterCoreProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  readonly name?: string | undefined
  readonly title?: ReactNode | undefined
  readonly icon?: ReactNode | undefined
  readonly selectionMode: FacetedFilterSelectionMode
  readonly items?:
    | readonly TItem[]
    | readonly FacetGroup<TItem>[]
    | FacetItemCollection<TItem, string>
    | undefined
  readonly value?: readonly string[] | string | null | undefined
  readonly defaultValue?: readonly string[] | string | null | undefined
  readonly resetValue?: readonly string[] | string | null | undefined
  readonly onValueChange?: ((nextValues: string[]) => void) | undefined
  readonly minSelection?: number | undefined
  readonly maxSelection?: number | undefined
  readonly closeOnSelect?: boolean | undefined
  readonly onSelectionLimit?:
    ((event: FacetedFilterSelectionLimitEvent) => void) | undefined
  readonly formatSelectionLimit?:
    ((event: FacetedFilterSelectionLimitEvent) => string) | undefined
  readonly filter?: null | ((item: TItem, query: string) => boolean) | undefined
  readonly inputValue?: string | undefined
  readonly defaultInputValue?: string | undefined
  readonly onInputValueChange?:
    ((value: string, details: FacetInputChangeDetails) => void) | undefined
  readonly resetInputOnClose?: boolean | undefined
  readonly locale?: Intl.LocalesArgument | undefined
  readonly disabled?: boolean | undefined
  readonly isLoading?: boolean | undefined
  readonly error?: unknown
  readonly onRetry?: (() => void) | undefined
  readonly selectedOptions?: readonly FacetOption<string>[] | undefined
  readonly resolveOption?:
    ((value: string) => FacetOption<string> | undefined) | undefined
  readonly formatSelectedLabel?: ((value: string) => string) | undefined
  readonly selectedOrder?: FacetedFilterSelectedOrder | undefined
  readonly selectedGroupLabel?: ReactNode | undefined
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
  readonly adapter?: FacetedFilterAdapter | undefined
  readonly coreActionsRef?:
    RefObject<FacetedFilterCoreActions | null> | undefined
  readonly children?: ReactNode | undefined
}

const DEFAULT_ADAPTER: FacetedFilterAdapter = Object.freeze({})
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
  const commitMode = adapter.commitMode ?? "immediate"
  const isOpen = isInline ? true : (adapter.open ?? false)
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
    if (adapter.committedValuesOverride !== undefined) {
      return adapter.committedValuesOverride
    }
    if (isValueControlled) {
      return toFacetValuesArray(valueProp)
    }
    return uncontrolledValues
  }, [
    adapter.committedValuesOverride,
    isValueControlled,
    uncontrolledValues,
    valueProp,
  ])

  const baseDraftValues: readonly string[] = useMemo(() => {
    if (adapter.draftValuesOverride !== undefined) {
      return adapter.draftValuesOverride
    }
    return baseCommittedValues
  }, [adapter.draftValuesOverride, baseCommittedValues])

  // Transient uncommitted state for immediate-mode exact-count (min === max && K > 1).
  const [transientValues, setTransientValues] = useState<
    readonly string[] | null
  >(null)

  const draftValues =
    transientValues !== null ? transientValues : baseDraftValues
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
  const canClear =
    adapter.canClearOverride ??
    (!isEmpty && bounds.min === 0 && isFacetValueValidForBounds([], bounds))
  const canReset =
    transientValues !== null
      ? !areFacetStringArraysEqual(draftValues, resolvedResetValues) &&
        isResetTargetValid
      : (adapter.canResetOverride ??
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
  })

  const setInputValueWithReason = useCallback(
    (nextQuery: string, details: FacetInputChangeDetails) => {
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
  const [closeResetVersion, setCloseResetVersion] = useState(0)

  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen)
    if (isOpen && selectedOrder === "pinned-on-open") {
      setPinnedSnapshot(baseDraftValues)
    }
    if (!isOpen) {
      if (transientValues !== null) {
        setTransientValues(null)
      }
      if (
        resetInputOnClose &&
        !adapter.deferInputResetToCloseComplete &&
        inputValue !== ""
      ) {
        if (!isInputControlled) {
          setUncontrolledInputValue("")
        }
        if (onInputValueChange !== undefined) {
          setCloseResetVersion((version) => version + 1)
        }
      }
    }
  }

  const lastEmittedCloseResetVersionRef = useRef(0)
  const emitCloseResetInput = useEffectEvent(() => {
    onInputValueChange?.("", { reason: "close-reset" })
  })

  useEffect(() => {
    if (
      closeResetVersion > 0 &&
      lastEmittedCloseResetVersionRef.current !== closeResetVersion
    ) {
      lastEmittedCloseResetVersionRef.current = closeResetVersion
      emitCloseResetInput()
    }
  }, [closeResetVersion])

  const liveInputValueRef = useRef(inputValue)
  useIsomorphicLayoutEffect(() => {
    liveInputValueRef.current = inputValue
  }, [inputValue])

  useIsomorphicLayoutEffect(() => {
    if (!coreActionsRef) {
      return
    }
    coreActionsRef.current = {
      resetInputOnClose() {
        if (resetInputOnClose && liveInputValueRef.current !== "") {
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
    for (const val of baseDraftValues) {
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

  const orderedData = useMemo(
    () =>
      buildOrderedFacetData({
        collection,
        selectedOrder,
        pinnedSnapshot,
        draftValues,
        inputValue,
        selectedGroupLabel,
        resolveOptionForValue,
      }),
    [
      collection,
      draftValues,
      inputValue,
      pinnedSnapshot,
      resolveOptionForValue,
      selectedGroupLabel,
      selectedOrder,
    ],
  )

  const { comboboxItems, comboboxFilteredItems } = useMemo(() => {
    if (collection === null && orderedData.leafCount === 0) {
      if (filterProp === null) {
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
      return {
        comboboxItems: undefined,
        comboboxFilteredItems: undefined,
      }
    }

    if (filterProp === null) {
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
    }

    return {
      comboboxItems: Combobox.createItems<FacetOption<string>, string>(
        orderedData.data,
        {
          getValue: (item) => item.value,
          getLabel: (item) => item.label,
        },
      ),
      comboboxFilteredItems: undefined,
    }
  }, [
    collection,
    committedValues,
    draftValues,
    filterProp,
    orderedData.data,
    orderedData.isGrouped,
    orderedData.leafCount,
    resolveOptionForValue,
  ])

  const normalizedFilter = useMemo<
    null | ((item: FacetOption<string>, query: string) => boolean) | undefined
  >(() => {
    if (filterProp === null || filterProp === undefined) {
      return filterProp
    }
    return (item, query) => {
      const typedItem = typedCollection?.getItem(item.value)
      if (typedItem === undefined) {
        return false
      }
      return filterProp(typedItem, query)
    }
  }, [filterProp, typedCollection])

  const [announcement, setAnnouncement] = useState<{
    readonly seq: number
    readonly text: string
  }>({ seq: 0, text: "" })

  const notifySelectionLimit = useCallback(
    (
      reason: FacetedFilterSelectionLimitReason,
      value?: string,
      count: number = draftValues.length,
    ) => {
      const limit =
        reason === "min-blocked" || reason === "min-reached"
          ? bounds.min
          : (bounds.max ?? 1)
      const event: FacetedFilterSelectionLimitEvent = {
        reason,
        limit,
        count,
        value,
      }
      onSelectionLimit?.(event)
      const formatted = formatSelectionLimit
        ? formatSelectionLimit(event)
        : defaultFormatSelectionLimit(event)
      setAnnouncement((prev) => ({ seq: prev.seq + 1, text: formatted }))
    },
    [
      bounds.max,
      bounds.min,
      draftValues.length,
      formatSelectionLimit,
      onSelectionLimit,
    ],
  )

  const commitValues = useCallback(
    (nextValues: string[]) => {
      setTransientValues(null)
      if (adapter.onSelectValues !== undefined) {
        adapter.onSelectValues(nextValues)
        return
      }
      if (!isValueControlled) {
        setUncontrolledValues(nextValues)
      }
      onValueChange?.(nextValues)
    },
    [adapter, isValueControlled, onValueChange],
  )

  const requestClose = useCallback(() => {
    adapter.onRequestClose?.()
  }, [adapter])

  const handleComboboxValueChange = useCallback(
    (rawNextValues: string[]) => {
      if (disabled) {
        return
      }

      if (selectionMode === "single") {
        const added = rawNextValues.find((val) => !draftValues.includes(val))
        if (added !== undefined) {
          commitValues([added])
          if (!isInline && commitMode === "immediate" && closeOnSelect) {
            requestClose()
          }
          return
        }

        if (rawNextValues.length === 0) {
          if (bounds.min >= 1) {
            notifySelectionLimit("min-blocked", draftValues[0])
            return
          }
          commitValues([])
          if (!isInline && commitMode === "immediate" && closeOnSelect) {
            requestClose()
          }
          return
        }

        const latest = rawNextValues[rawNextValues.length - 1]
        commitValues(latest !== undefined ? [latest] : [])
        if (!isInline && commitMode === "immediate" && closeOnSelect) {
          requestClose()
        }
        return
      }

      const dedupedNext = [...toFacetValuesArray(rawNextValues)]
      const prevCount = draftValues.length
      const nextCount = dedupedNext.length

      if (nextCount > prevCount) {
        if (bounds.max !== undefined && nextCount > bounds.max) {
          const attempted = dedupedNext.find(
            (val) => !draftValues.includes(val),
          )
          notifySelectionLimit("max-blocked", attempted)
          return
        }
        if (bounds.isExactCountMultiple && commitMode === "immediate") {
          if (nextCount === bounds.min) {
            commitValues(dedupedNext)
          } else {
            setTransientValues(dedupedNext)
          }
        } else {
          commitValues(dedupedNext)
        }
        if (
          bounds.max !== undefined &&
          nextCount === bounds.max &&
          prevCount < bounds.max
        ) {
          notifySelectionLimit("max-reached", undefined, nextCount)
        }
        return
      }

      if (nextCount < prevCount) {
        if (bounds.min > 0 && nextCount < bounds.min) {
          if (bounds.isExactCountMultiple) {
            if (commitMode === "immediate") {
              setTransientValues(dedupedNext)
            } else {
              commitValues(dedupedNext)
            }
            return
          }
          const attempted = draftValues.find(
            (val) => !dedupedNext.includes(val),
          )
          notifySelectionLimit("min-blocked", attempted)
          return
        }
        commitValues(dedupedNext)
        if (
          bounds.min > 0 &&
          nextCount === bounds.min &&
          prevCount > bounds.min
        ) {
          notifySelectionLimit("min-reached", undefined, nextCount)
        }
        return
      }

      commitValues(dedupedNext)
    },
    [
      bounds.isExactCountMultiple,
      bounds.max,
      bounds.min,
      closeOnSelect,
      commitMode,
      commitValues,
      disabled,
      draftValues,
      isInline,
      notifySelectionLimit,
      requestClose,
      selectionMode,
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
      if (draftValues.includes(value)) {
        handleComboboxValueChange(
          draftValues.filter((entry) => entry !== value),
        )
      } else {
        handleComboboxValueChange([...draftValues, value])
      }
    },
    [draftValues, handleComboboxValueChange],
  )

  const clear = useCallback(() => {
    if (disabled || !canClear) {
      return
    }
    setTransientValues(null)
    if (adapter.onClearOverride !== undefined) {
      adapter.onClearOverride()
      return
    }
    commitValues([])
  }, [adapter, canClear, commitValues, disabled])

  const reset = useCallback(() => {
    if (disabled || !canReset) {
      return
    }
    setTransientValues(null)
    if (adapter.onResetOverride !== undefined) {
      adapter.onResetOverride()
      return
    }
    commitValues([...resolvedResetValues])
  }, [adapter, canReset, commitValues, disabled, resolvedResetValues])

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
    latestAsyncRef.current = {
      disabled,
      hasMore,
      isLoadingMore,
      onRetry,
      onLoadMore,
      onRetryLoadMore,
      onItemHighlighted,
    }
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

  const announce = useCallback((text: string) => {
    if (text.length === 0) {
      return
    }
    setAnnouncement((prev) => ({ seq: prev.seq + 1, text }))
  }, [])

  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const [scrollContainerRef] = useState<RefObject<HTMLDivElement | null>>(
    () => ({ current: null }),
  )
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
    [scrollContainerRef],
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

  const getScrollElement = useCallback(
    () => scrollContainerRef.current,
    [scrollContainerRef],
  )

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
        // Switch Base UI's list-navigation modality out of pointer mode so a
        // programmatic scroll beneath a stationary cursor does not clear highlight.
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
      if (optionEl !== null && typeof optionEl.scrollIntoView === "function") {
        optionEl.scrollIntoView({
          block:
            align === "start" ? "start" : align === "end" ? "end" : "nearest",
        })
        return true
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
      latestAsyncRef.current.onItemHighlighted?.(value, effectiveDetails)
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

  const clearQuery = useCallback(
    (reason: FacetInputChangeReason = "clear-button", event?: Event) => {
      setInputValueWithReason("", { reason, event })
      inputRef.current?.focus()
    },
    [setInputValueWithReason],
  )

  const {
    hasMountedTitle: hasTitle,
    titleId,
    registerTitle,
  } = useTitleRegistry()

  const [mountedInputCount, setMountedInputCount] = useState(0)
  const registerInput = useCallback(() => {
    setMountedInputCount((count) => count + 1)
    return () => {
      setMountedInputCount((count) => Math.max(0, count - 1))
    }
  }, [])
  const hasInput = mountedInputCount > 0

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
      hasMore,
      isIncomplete,
      isLoadingMore,
      loadMoreError,
      hasLoadMoreError,
      totalCount,
      ariaSetSize,
      pinnedOutOfWindowCount: orderedData.pinnedOutOfWindowCount,
      displayedLeafCount: orderedData.leafCount,
      scrollContainerElement,
      draftValues,
      committedValues,
      resetValues: resolvedResetValues,
      isEmpty,
      canClear,
      canReset,
      isResetTargetValid,
      minSelection: bounds.min,
      maxSelection: bounds.max,
      isExactCountMultiple: bounds.isExactCountMultiple,
      inputValue,
      isLoading,
      isLoadingControlled,
      isInitialLoading,
      isRefetching,
      hasError,
      error,
      hasTitle,
      titleId,
      hasInput,
      isGrouped: orderedData.isGrouped,
      announcement,
    }),
    [
      announcement,
      ariaSetSize,
      bounds.isExactCountMultiple,
      bounds.max,
      bounds.min,
      canClear,
      canReset,
      commitMode,
      committedValues,
      disabled,
      draftValues,
      error,
      hasError,
      hasInput,
      hasLoadMoreError,
      hasMore,
      hasTitle,
      icon,
      inputValue,
      isCoarse,
      isEmpty,
      isHubAdapted,
      isHubMode,
      isIncomplete,
      isInitialLoading,
      isInline,
      isLoading,
      isLoadingControlled,
      isLoadingMore,
      isOpen,
      isRefetching,
      isResetTargetValid,
      loadMoreError,
      name,
      orderedData.isGrouped,
      orderedData.leafCount,
      orderedData.pinnedOutOfWindowCount,
      pickerSurface,
      resolvedResetValues,
      scrollContainerElement,
      selectionMode,
      surface,
      title,
      titleId,
      totalCount,
      virtualized,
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
      registerTitle,
      registerInput,
      registerHighlightListener,
      emitItemHighlight,
    }),
    [
      announce,
      clear,
      clearQuery,
      emitItemHighlight,
      handleComboboxValueChange,
      loadMore,
      notifySelectionLimit,
      registerHighlightListener,
      registerInput,
      registerTitle,
      requestClose,
      reset,
      retry,
      retryLoadMore,
      selectValues,
      setInputValueWithReason,
      toggleValue,
    ],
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
      scrollContainerRef,
      scrollToLeafIndex,
      syncActiveIndex,
    ],
  )

  const metaValue = useMemo<FacetedFilterInternalMeta>(
    () => ({
      ...bridgeValue,
      collection,
      comboboxItems,
      comboboxFilteredItems,
      filter: normalizedFilter,
      locale,
      resolveItem,
      resolveLabel,
      adapter,
    }),
    [
      adapter,
      bridgeValue,
      collection,
      comboboxFilteredItems,
      comboboxItems,
      locale,
      normalizedFilter,
      resolveItem,
      resolveLabel,
    ],
  )

  return (
    <FacetedFilterStateContext value={stateValue}>
      <FacetedFilterActionsContext value={actionsValue}>
        <FacetedFilterBridgeContext value={bridgeValue}>
          <FacetedFilterMetaContext value={metaValue}>
            {children}
          </FacetedFilterMetaContext>
        </FacetedFilterBridgeContext>
      </FacetedFilterActionsContext>
    </FacetedFilterStateContext>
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

/**
 * Mounts the single `<Combobox.Root multiple inline open>` engine and the
 * permanently mounted `sr-only` polite live region for bound announcements.
 * Shared by `FacetedFilterContent`, `FacetedFilterInline`, and
 * `ResponsiveFacetedFilter` (#104).
 */
export function FacetedFilterComboboxEngine({
  children,
}: {
  readonly children: ReactNode
}) {
  const { state, actions, meta } = useFacetedFilterInternal()
  const collatorFilter = Combobox.useFilter({ locale: meta.locale })

  const resolvedFilter = useMemo(() => {
    if (meta.filter === null) {
      return null
    }
    if (typeof meta.filter === "function") {
      const customFilter = meta.filter
      return (item: FacetOption<string>, query: string) =>
        customFilter(item, query)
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
      highlightItemOnHover={!state.isCoarse}
      disabled={state.disabled}
      items={meta.comboboxItems}
      filteredItems={meta.comboboxFilteredItems}
      itemToStringLabel={meta.resolveLabel}
      value={state.draftValues}
      onValueChange={(next) => {
        actions.handleComboboxValueChange(next)
      }}
      inputValue={state.inputValue}
      onInputValueChange={(nextQuery, eventDetails) => {
        if (eventDetails.reason === "input-clear" && eventDetails.isItemPress) {
          return
        }
        actions.handleInputValueChange(nextQuery, {
          reason: mapBaseInputReason(eventDetails.reason),
          event: eventDetails.event,
        })
      }}
      onItemHighlighted={(highlightedValue, eventDetails) => {
        actions.emitItemHighlight(highlightedValue, {
          reason: mapBaseHighlightReason(eventDetails.reason),
          index: eventDetails.index,
          event: eventDetails.event,
        })
      }}
      filter={resolvedFilter}
      locale={meta.locale}
      virtualized={state.virtualized}
    >
      <FacetedFilterFilteredCountBridge
        active={state.virtualized || state.hasMore}
      >
        {children}
      </FacetedFilterFilteredCountBridge>
      <div
        data-slot="faceted-filter-live-region"
        data-announcement-seq={state.announcement.seq}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {state.announcement.text ? (
          <span key={state.announcement.seq}>{state.announcement.text}</span>
        ) : null}
      </div>
    </Combobox.Root>
  )
}
