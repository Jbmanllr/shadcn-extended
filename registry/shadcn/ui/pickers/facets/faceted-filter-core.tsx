"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import { Combobox } from "@base-ui/react/combobox"

import {
  FacetedFilterActionsContext,
  FacetedFilterAnnouncementContext,
  FacetedFilterBridgeContext,
  FacetedFilterComboboxEngine,
  FacetedFilterMetaContext,
  FacetedFilterQueryStateContext,
  FacetedFilterSelectionContext,
  FacetedFilterSelectionStoreContext,
  FacetedFilterStateContext,
  FacetedFilterViewportContext,
  createFacetedFilterAnnouncementStore,
  createFacetedFilterSelectionStore,
  useFacetedFilter,
  useFacetedFilterActions,
  useFacetedFilterBridge,
  useFacetedFilterFilteredCount,
  useFacetedFilterHasInput,
  useFacetedFilterHasTitle,
  useFacetedFilterItemLock,
  useFacetedFilterMeta,
  useFacetedFilterQueryState,
  useFacetedFilterSelection,
  useFacetedFilterSelectionFlag,
  useFacetedFilterState,
  useFacetedFilterTitleId,
  type FacetedFilterActions,
  type FacetedFilterAnnouncementStore,
  type FacetedFilterCoreActions,
  type FacetedFilterInternalActions,
  type FacetedFilterInternalMeta,
  type FacetedFilterInternalState,
  type FacetedFilterOpenChangeDetails,
  type FacetedFilterQueryState,
  type FacetedFilterRenderAdapter,
  type FacetedFilterRenderDescriptionProps,
  type FacetedFilterRenderFooterWrapperProps,
  type FacetedFilterRenderScrollWrapperProps,
  type FacetedFilterRenderTitleProps,
  type FacetedFilterRenderTriggerProps,
  type FacetedFilterSelectionState,
  type FacetedFilterSelectionStore,
} from "@/components/ui/faceted-filter-context"
import {
  EMPTY_STRING_VALUES,
  areFacetStringArraysEqual,
  buildOrderedFacetData,
  computeFacetAriaSetSize,
  defaultFormatSelectionLimit,
  hasOptionMetadataChanged,
  isDevEnvironment,
  isFacetValueValidForBounds,
  normalizeFacetSelectionBounds,
  toFacetValuesArray,
  useFacetedFilterBridgeController,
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
  useSlotRegistrationStore,
  useTitleRegistryStore,
} from "@/lib/react-utils"

export {
  FacetedFilterComboboxEngine,
  FacetedFilterViewportContext,
  useFacetedFilter,
  useFacetedFilterActions,
  useFacetedFilterBridge,
  useFacetedFilterFilteredCount,
  useFacetedFilterHasInput,
  useFacetedFilterHasTitle,
  useFacetedFilterItemLock,
  useFacetedFilterMeta,
  useFacetedFilterQueryState,
  useFacetedFilterSelection,
  useFacetedFilterSelectionFlag,
  useFacetedFilterState,
  useFacetedFilterTitleId,
  type FacetedFilterActions,
  type FacetedFilterCoreActions,
  type FacetedFilterInternalState,
  type FacetedFilterOpenChangeDetails,
  type FacetedFilterQueryState,
  type FacetedFilterRenderAdapter,
  type FacetedFilterRenderDescriptionProps,
  type FacetedFilterRenderFooterWrapperProps,
  type FacetedFilterRenderScrollWrapperProps,
  type FacetedFilterRenderTitleProps,
  type FacetedFilterRenderTriggerProps,
  type FacetedFilterSelectionState,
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
  readonly canClearCommittedOverride?: boolean | undefined
  readonly canResetOverride?: boolean | undefined
  readonly onSelectValues?: ((nextValues: string[]) => void) | undefined
  readonly onClearOverride?: (() => void) | undefined
  readonly onClearCommittedOverride?: (() => void) | undefined
  readonly onResetOverride?: (() => void) | undefined
  readonly onRequestClose?: (() => void) | undefined
  readonly adapter?: FacetedFilterRenderAdapter | undefined
  readonly coreActionsRef?:
    RefObject<FacetedFilterCoreActions | null> | undefined
}

interface FacetedFilterTransientSelection {
  readonly values: readonly string[]
  readonly baseline: readonly string[]
  readonly min: number
  readonly max: number | undefined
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
  highlightItemOnHover = true,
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
  canClearCommittedOverride,
  canResetOverride,
  onSelectValues,
  onClearOverride,
  onClearCommittedOverride,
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
  const isCoarse = adapter.isCoarse ?? !highlightItemOnHover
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
  // Paired with the committed baseline and bounds snapshot so external controlled value
  // or bound replacements automatically invalidate stale transient subsets (even in inline mode).
  const [transientSelection, setTransientSelection] =
    useState<FacetedFilterTransientSelection | null>(null)

  const isTransientSelectionValid =
    transientSelection !== null &&
    bounds.isExactCountMultiple &&
    commitMode === "immediate" &&
    transientSelection.min === bounds.min &&
    transientSelection.max === bounds.max &&
    areFacetStringArraysEqual(baseDraftValues, transientSelection.baseline)

  if (transientSelection !== null && !isTransientSelectionValid) {
    setTransientSelection(null)
  }

  const activeTransientValues = isTransientSelectionValid
    ? transientSelection.values
    : null
  const draftValues =
    activeTransientValues !== null ? activeTransientValues : baseDraftValues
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
  const canClearCommitted =
    canClearCommittedOverride ??
    (committedValues.length > 0 && bounds.min === 0)
  const canReset =
    activeTransientValues !== null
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
    baseDraftValues,
    bounds,
    canClear,
    canClearCommitted,
    canClearOverride,
    canReset,
    canResetOverride,
    closeOnSelect,
    commitMode,
    disabled,
    draftValues,
    draftValueSet,
    formatSelectionLimit,
    isInline,
    isOpen,
    isResetTargetValid,
    isValueControlled,
    onClearCommittedOverride,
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
    live.baseDraftValues = baseDraftValues
    live.bounds = bounds
    live.canClear = canClear
    live.canClearCommitted = canClearCommitted
    live.canClearOverride = canClearOverride
    live.canReset = canReset
    live.canResetOverride = canResetOverride
    live.closeOnSelect = closeOnSelect
    live.commitMode = commitMode
    live.disabled = disabled
    live.draftValues = draftValues
    live.draftValueSet = draftValueSet
    live.formatSelectionLimit = formatSelectionLimit
    live.isInline = isInline
    live.isOpen = isOpen
    live.isResetTargetValid = isResetTargetValid
    live.isValueControlled = isValueControlled
    live.onClearCommittedOverride = onClearCommittedOverride
    live.onClearOverride = onClearOverride
    live.onRequestClose = onRequestClose
    live.onResetOverride = onResetOverride
    live.onSelectValues = onSelectValues
    live.onSelectionLimit = onSelectionLimit
    live.onValueChange = onValueChange
    live.resolvedResetValues = resolvedResetValues
    live.selectionMode = selectionMode
  }, [
    baseDraftValues,
    bounds,
    canClear,
    canClearCommitted,
    canClearOverride,
    canReset,
    canResetOverride,
    closeOnSelect,
    commitMode,
    disabled,
    draftValueSet,
    draftValues,
    formatSelectionLimit,
    isInline,
    isOpen,
    isResetTargetValid,
    isValueControlled,
    onClearCommittedOverride,
    onClearOverride,
    onRequestClose,
    onResetOverride,
    onSelectValues,
    onSelectionLimit,
    onValueChange,
    resolvedResetValues,
    selectionMode,
  ])

  const syncLiveDraftSnapshot = useCallback(
    (nextValues: readonly string[], isTransient: boolean) => {
      const live = latestSelectionRef.current
      live.draftValues = nextValues
      live.draftValueSet = new Set(nextValues)
      if (live.canClearOverride === undefined) {
        live.canClear = nextValues.length > 0 && live.bounds.min === 0
      }
      if (isTransient || live.canResetOverride === undefined) {
        live.canReset =
          !areFacetStringArraysEqual(nextValues, live.resolvedResetValues) &&
          live.isResetTargetValid
      }
    },
    [],
  )

  const applyTransientValues = useCallback(
    (nextValues: readonly string[]) => {
      const live = latestSelectionRef.current
      setTransientSelection({
        values: nextValues,
        baseline: live.baseDraftValues,
        min: live.bounds.min,
        max: live.bounds.max,
      })
      syncLiveDraftSnapshot(nextValues, true)
    },
    [syncLiveDraftSnapshot],
  )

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

  const commitValues = useCallback(
    (nextValues: string[]) => {
      const live = latestSelectionRef.current
      setTransientSelection(null)
      if (live.onSelectValues !== undefined) {
        if (live.commitMode === "staged" || !live.isValueControlled) {
          syncLiveDraftSnapshot(nextValues, false)
        }
        live.onSelectValues(nextValues)
        return
      }
      if (!live.isValueControlled) {
        setUncontrolledValues(nextValues)
        live.baseDraftValues = nextValues
        syncLiveDraftSnapshot(nextValues, false)
      } else {
        // Transient cleared while controlled prop has not yet re-rendered:
        // restore ref to authoritative baseDraftValues until render commit.
        syncLiveDraftSnapshot(live.baseDraftValues, false)
      }
      live.onValueChange?.(nextValues)
    },
    [syncLiveDraftSnapshot],
  )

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
            applyTransientValues(dedupedNext)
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
              applyTransientValues(dedupedNext)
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
    [applyTransientValues, commitValues, notifySelectionLimit, requestClose],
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
    setTransientSelection(null)
    if (live.onClearOverride !== undefined) {
      if (live.commitMode === "staged" || !live.isValueControlled) {
        syncLiveDraftSnapshot(EMPTY_STRING_VALUES, false)
      }
      live.onClearOverride()
      return
    }
    commitValues([])
  }, [commitValues, syncLiveDraftSnapshot])

  const clearCommitted = useCallback(() => {
    const live = latestSelectionRef.current
    if (
      live.disabled ||
      !live.canClearCommitted ||
      (live.commitMode === "staged" && live.isOpen)
    ) {
      return
    }
    setTransientSelection(null)
    if (live.onClearCommittedOverride !== undefined) {
      live.onClearCommittedOverride()
      return
    }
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
    setTransientSelection(null)
    if (live.onResetOverride !== undefined) {
      if (live.commitMode === "staged" || !live.isValueControlled) {
        syncLiveDraftSnapshot(live.resolvedResetValues, false)
      }
      live.onResetOverride()
      return
    }
    commitValues([...live.resolvedResetValues])
  }, [commitValues, syncLiveDraftSnapshot])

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
      canClearCommitted,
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
      canClearCommitted,
      canReset,
    })
  }, [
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
      canClearCommitted,
      canReset,
      resolveItem,
      resolveLabel,
    }),
    [
      canClear,
      canClearCommitted,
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
      registerHighlightListener,
      emitItemHighlight,
    }),
    [
      announce,
      clear,
      clearCommitted,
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
