"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import { cn } from "cn"

import {
  FacetedFilterClear,
  FacetedFilterClose,
  FacetedFilterCollection,
  FacetedFilterEmpty,
  FacetedFilterError,
  FacetedFilterGroup,
  FacetedFilterGroupLabel,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterLoading,
  FacetedFilterReset,
  FacetedFilterRetry,
  FacetedFilterSelectAll,
  FacetedFilterSeparator,
  FacetedFilterStatus,
  FacetedFilterTrigger,
  FacetedFilterTriggerBadges,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  FacetedFilterViewport,
  createFacetItems,
  flattenFacetVirtualRows,
  groupFacetOptions,
  isFacetItemCollection,
  isGroupedFacetItems,
  mergeFacetPages,
  useFacetedFilter,
  useFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync,
  type CreateFacetItemsOptions,
  type FacetGroup,
  type FacetHighlightDetails,
  type FacetHighlightReason,
  type FacetInputChangeDetails,
  type FacetInputChangeReason,
  type FacetItemCollection,
  type FacetOption,
  type FacetVirtualGroupRow,
  type FacetVirtualItemRow,
  type FacetVirtualModel,
  type FacetVirtualRow,
  type FacetedFilterClearProps,
  type FacetedFilterCloseProps,
  type FacetedFilterCollectionProps,
  type FacetedFilterContextValue,
  type FacetedFilterEmptyContext,
  type FacetedFilterEmptyProps,
  type FacetedFilterErrorProps,
  type FacetedFilterGroupLabelProps,
  type FacetedFilterGroupProps,
  type FacetedFilterInputProps,
  type FacetedFilterItemProps,
  type FacetedFilterListProps,
  type FacetedFilterLoadMoreMode,
  type FacetedFilterLoadMoreProps,
  type FacetedFilterLoadingProps,
  type FacetedFilterPublicActions,
  type FacetedFilterPublicMeta,
  type FacetedFilterPublicState,
  type FacetedFilterResetProps,
  type FacetedFilterRetryProps,
  type FacetedFilterSelectAllProps,
  type FacetedFilterSelectedOrder,
  type FacetedFilterSelectionLimitEvent,
  type FacetedFilterSelectionLimitReason,
  type FacetedFilterSelectionMode,
  type FacetedFilterSeparatorProps,
  type FacetedFilterSharedProps,
  type FacetedFilterStatusProps,
  type FacetedFilterTriggerBadgesProps,
  type FacetedFilterTriggerClearProps,
  type FacetedFilterTriggerGroupProps,
  type FacetedFilterTriggerProps,
  type FacetedFilterViewportProps,
  type FlatFacetItemCollection,
  type GroupFacetOptionsConfig,
  type GroupedFacetItemCollection,
  type RawFacetGroup,
  type UseFacetedFilterVirtualSyncOptions,
} from "@/components/ui/faceted-filter"
import {
  FacetedFilterComboboxEngine,
  FacetedFilterCore,
  useFacetedFilterInternal,
  type FacetedFilterAdapter,
  type FacetedFilterCoreActions,
  type FacetedFilterRenderFooterWrapperProps,
  type FacetedFilterRenderScrollWrapperProps,
  type FacetedFilterRenderTriggerProps,
} from "@/components/ui/faceted-filter-core"
import {
  ResponsivePickerFooter,
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  useTouchSafeInitialFocus,
  type PickerSurfaceKind,
} from "@/components/ui/responsive-picker-frame"
import {
  ResponsivePopover,
  ResponsivePopoverClose,
  ResponsivePopoverContent,
  ResponsivePopoverDescription,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
  type ResponsivePopoverActions,
  type ResponsivePopoverChangeEventDetails,
  type ResponsivePopoverContentProps,
  type ResponsivePopoverDescriptionProps,
  type ResponsivePopoverDrawerProps,
  type ResponsivePopoverHeaderProps,
  type ResponsivePopoverProps,
  type ResponsivePopoverSheetProps,
  type ResponsivePopoverTitleProps,
} from "@/components/ui/responsive-popover"
import {
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitFooter,
  SelectionCommitProvider,
  areSetValuesEqual,
  areValuesEqual,
  useSelectionCommit,
  type SelectionCommitActionButtonProps,
  type SelectionCommitContextValue,
  type SelectionCommitFooterProps,
  type SelectionCommitInput,
  type SelectionCommitOpenChangeDetails,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import {
  EMPTY_STRING_VALUES,
  isDevEnvironment,
  isFacetValueValidForBounds,
  normalizeFacetSelectionBounds,
  toFacetValuesArray,
  useIsomorphicLayoutEffect,
  useMergedRefs,
} from "@/lib/faceted-filter-helpers"
import { useInputCapability } from "@/hooks/use-input-capability"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  normalizeSurfaceKind,
  type EdgeDirection,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  ResponsiveFiltersActionsContext,
  ResponsiveFiltersStoreContext,
  useOptionalResponsiveFiltersMeta,
  useResponsiveFilterSlice,
  useResponsiveFiltersSelector,
  type HubFacetShellComponent,
  type ResponsiveFiltersState,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"

export {
  createFacetItems,
  flattenFacetVirtualRows,
  groupFacetOptions,
  isFacetItemCollection,
  isGroupedFacetItems,
  mergeFacetPages,
  useFacetedFilter,
  useFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync,
  type CreateFacetItemsOptions,
  type FacetGroup,
  type FacetHighlightDetails,
  type FacetHighlightReason,
  type FacetInputChangeDetails,
  type FacetInputChangeReason,
  type FacetItemCollection,
  type FacetOption,
  type FacetVirtualGroupRow,
  type FacetVirtualItemRow,
  type FacetVirtualModel,
  type FacetVirtualRow,
  type FacetedFilterContextValue,
  type FacetedFilterPublicActions,
  type FacetedFilterPublicMeta,
  type FacetedFilterPublicState,
  type FacetedFilterSelectedOrder,
  type FacetedFilterSelectionLimitEvent,
  type FacetedFilterSelectionLimitReason,
  type FlatFacetItemCollection,
  type GroupFacetOptionsConfig,
  type GroupedFacetItemCollection,
  type RawFacetGroup,
  type UseFacetedFilterVirtualSyncOptions,
}

export type ResponsiveFacetedFilterSelectionMode = FacetedFilterSelectionMode

export type ResponsiveFacetedFilterActions = ResponsivePopoverActions

type FacetValue = readonly string[] | string | null

const LOCKED_POPOVER_RESPONSIVE: ResponsiveOverlayInput<"popover"> =
  Object.freeze({ base: "popover" })

interface FacetHubShellSnapshot {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: EdgeDirection | undefined
  readonly isFacetActive: boolean
}

function areFacetHubShellSnapshotsEqual(
  a: FacetHubShellSnapshot,
  b: FacetHubShellSnapshot,
): boolean {
  return (
    a.surface === b.surface &&
    a.edge === b.edge &&
    a.isFacetActive === b.isFacetActive
  )
}

function areUnknownFacetValuesEqual(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return areSetValuesEqual(a, b)
  }
  return areValuesEqual(a, b)
}

function isUnknownFacetValueEmpty(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length === 0
  }
  return value === null || value === undefined || value === ""
}

function renderResponsiveInputWrapper(children: ReactNode): ReactNode {
  return (
    <ResponsivePickerHeader
      data-slot="faceted-filter-input-wrapper"
      className="border-b border-border p-2"
    >
      {children}
    </ResponsivePickerHeader>
  )
}

function renderResponsiveScrollWrapper({
  children,
  className,
  scrollRef,
  ...props
}: FacetedFilterRenderScrollWrapperProps): ReactNode {
  return (
    <ResponsivePickerScrollBody
      ref={scrollRef}
      data-slot="faceted-filter-viewport"
      className={className}
      {...props}
    >
      {children}
    </ResponsivePickerScrollBody>
  )
}

function renderResponsiveFooterWrapper({
  children,
  className,
  ...props
}: FacetedFilterRenderFooterWrapperProps): ReactNode {
  return (
    <ResponsivePickerFooter
      data-slot="faceted-filter-footer"
      className={className}
      {...props}
    >
      {children}
    </ResponsivePickerFooter>
  )
}

function renderResponsiveTriggerPrimitive({
  disabled,
  active,
  render,
  nativeButton,
  className,
  triggerProps,
  children,
}: FacetedFilterRenderTriggerProps): ReactNode {
  return (
    <ResponsivePopoverTrigger
      data-faceted-filter-part="trigger"
      data-active={active ? "" : undefined}
      disabled={disabled}
      nativeButton={nativeButton}
      render={render}
      className={className}
      {...triggerProps}
    >
      {children}
    </ResponsivePopoverTrigger>
  )
}

function renderResponsiveClosePrimitive(
  props: FacetedFilterCloseProps,
): ReactNode {
  return <ResponsivePopoverClose data-faceted-filter-part="close" {...props} />
}

function renderNullClosePrimitive(): ReactNode {
  return null
}

interface ResponsiveFacetedFilterShellContextValue {
  readonly edge: EdgeDirection | undefined
  readonly HubFacetShell: HubFacetShellComponent | null
}

const ResponsiveFacetedFilterShellContext =
  createContext<ResponsiveFacetedFilterShellContextValue | null>(null)

function useResponsiveFacetedFilterShell(): ResponsiveFacetedFilterShellContextValue {
  const ctx = use(ResponsiveFacetedFilterShellContext)
  if (ctx === null) {
    throw new Error(
      "ResponsiveFacetedFilter shell sub-components must be used within <ResponsiveFacetedFilter>.",
    )
  }
  return ctx
}

export interface ResponsiveFacetedFilterBaseProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> extends FacetedFilterSharedProps<TItem> {
  /** Filter slice key when nested inside `<ResponsiveFilters>`. */
  readonly name?: string | undefined
  /** Responsive Breakpoint -> Surface map (`"popover" | "drawer" | "sheet"`). Ignored when nested inside `<ResponsiveFilters>` (locked to `"popover"` on `"bar"` and delegated to `HubFacetShell` on Drawer/Sheet). */
  readonly responsive?: ResponsiveOverlayInput<"popover"> | undefined
  /** Selection Commit policy (`"immediate" | "staged"` or per-Surface map). Defaults to `{ native: "immediate", drawer: "staged", sheet: "staged" }`. */
  readonly commitMode?: SelectionCommitInput | undefined
  /** Staged dismissal policy (`"discard" | "commit" | "prevent"`). Defaults to `"discard"`. */
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsivePopoverChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveFacetedFilterActions | null> | undefined
  readonly modal?: ResponsivePopoverProps["modal"]
  readonly drawerProps?: ResponsivePopoverDrawerProps | undefined
  readonly sheetProps?: ResponsivePopoverSheetProps | undefined
  /** Resets search query on close (default `true`; deferred to `onOpenChangeComplete(false)` on Drawer/Sheet). */
  readonly resetInputOnClose?: boolean | undefined
  readonly onCancel?:
    | ((draft: unknown, details?: SelectionCommitOpenChangeDetails) => void)
    | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
}

export interface ResponsiveFacetedFilterMultipleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> extends ResponsiveFacetedFilterBaseProps<TItem> {
  readonly selectionMode?: "multiple" | undefined
  readonly value?: readonly string[] | undefined
  readonly defaultValue?: readonly string[] | undefined
  readonly resetValue?: readonly string[] | undefined
  readonly onValueChange?: ((value: string[]) => void) | undefined
  readonly minSelection?: number | undefined
  readonly maxSelection?: number | undefined
  readonly closeOnSelect?: never
}

export interface ResponsiveFacetedFilterSingleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> extends ResponsiveFacetedFilterBaseProps<TItem> {
  readonly selectionMode: "single"
  readonly value?: string | null | undefined
  readonly defaultValue?: string | null | undefined
  readonly resetValue?: string | null | undefined
  readonly onValueChange?: ((value: string | null) => void) | undefined
  readonly minSelection?: 0 | 1 | undefined
  readonly maxSelection?: never
  /** Automatically close overlay after single-mode selection in `immediate` commit mode (default `true`). */
  readonly closeOnSelect?: boolean | undefined
}

export type ResponsiveFacetedFilterProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> =
  | ResponsiveFacetedFilterMultipleProps<TItem>
  | ResponsiveFacetedFilterSingleProps<TItem>

/**
 * Thin responsive adapter shell composed over `FacetedFilterCore`:
 * - Standalone (outside `<ResponsiveFiltersProvider>`): owns `useSelectionCommit`
 *   and composes `ResponsivePopover` (`"popover" | "drawer" | "sheet"`),
 *   defaulting to `"immediate"` on `"popover"` and `"staged"` on Drawer/Sheet.
 * - Inside `<ResponsiveFilters>`: subscribes to its own slice via
 *   `useOptionalResponsiveFilterSlice` / `useOptionalResponsiveFiltersSelector`,
 *   registers `minSelection`/`maxSelection` constraints via `registerSliceConstraint`,
 *   locks `responsive` to `"popover"` on `"bar"`, and delegates to `HubFacetShell`
 *   on Drawer/Sheet.
 */
interface ResponsiveFacetedFilterCoreBridgeProps<
  TItem extends FacetOption<string>,
> {
  readonly props: ResponsiveFacetedFilterProps<TItem>
  readonly selectionMode: ResponsiveFacetedFilterSelectionMode
  readonly minSelection: number | undefined
  readonly maxSelection: number | undefined
  readonly closeOnSelect: boolean
  readonly commitContext: SelectionCommitContextValue<FacetValue>
  readonly surface: "popover" | "drawer" | "sheet" | "bar"
  readonly edge: EdgeDirection | undefined
  readonly effectiveResponsive: ResponsiveOverlayInput<"popover"> | undefined
  readonly isHubMode: boolean
  readonly isHubAdapted: boolean
  readonly isHubFacetActive: boolean
  readonly HubFacetShell: HubFacetShellComponent | null
  readonly isOpen: boolean
  readonly effectivePopoverActionsRef: RefObject<ResponsivePopoverActions | null>
  readonly requestClose: () => void
  readonly handlePopoverOpenChange: (
    nextOpen: boolean,
    details: ResponsivePopoverChangeEventDetails,
  ) => void
}

function ResponsiveFacetedFilterCoreBridge<
  TItem extends FacetOption<string> = FacetOption<string>,
>({
  props,
  selectionMode,
  minSelection,
  maxSelection,
  closeOnSelect,
  commitContext,
  surface,
  edge,
  effectiveResponsive,
  isHubMode,
  isHubAdapted,
  isHubFacetActive,
  HubFacetShell,
  isOpen,
  effectivePopoverActionsRef,
  requestClose,
  handlePopoverOpenChange,
}: ResponsiveFacetedFilterCoreBridgeProps<TItem>) {
  const {
    name,
    title,
    icon,
    items,
    onOpenChangeComplete,
    modal,
    drawerProps,
    sheetProps,
    filter: filterProp,
    inputValue: inputValueProp,
    defaultInputValue = "",
    onInputValueChange,
    resetInputOnClose = true,
    locale,
    disabled = false,
    isLoading,
    error,
    onRetry,
    selectedOptions,
    resolveOption,
    formatSelectedLabel,
    selectedOrder,
    selectedGroupLabel,
    onSelectionLimit,
    formatSelectionLimit,
    virtualized = false,
    onItemHighlighted,
    totalCount,
    hasMore,
    isLoadingMore,
    loadMoreError,
    onLoadMore,
    onRetryLoadMore,
    children,
  } = props

  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"
  const coreActionsRef = useRef<FacetedFilterCoreActions | null>(null)

  const draftValues = useMemo(
    () => toFacetValuesArray(commitContext.state.value),
    [commitContext.state.value],
  )
  const committedValues = useMemo(
    () => toFacetValuesArray(commitContext.state.committedValue),
    [commitContext.state.committedValue],
  )

  const commitSelect = commitContext.actions.select
  const commitClear = commitContext.actions.clear
  const commitReset = commitContext.actions.reset

  const handleSelectValues = useCallback(
    (nextValues: string[]) => {
      if (selectionMode === "single") {
        commitSelect(nextValues[0] ?? null)
      } else {
        commitSelect(nextValues)
      }
    },
    [commitSelect, selectionMode],
  )

  const pickerSurface: PickerSurfaceKind = normalizeSurfaceKind(surface)
  const deferInputResetToCloseComplete =
    !isHubAdapted && pickerSurface !== "native"

  const handlePopoverOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && deferInputResetToCloseComplete) {
        coreActionsRef.current?.resetInputOnClose()
      }
      onOpenChangeComplete?.(nextOpen)
    },
    [deferInputResetToCloseComplete, onOpenChangeComplete],
  )

  const effectiveCoreSurface = surface === "bar" ? "popover" : surface
  const effectiveOpen = isHubAdapted ? isHubFacetActive : isOpen

  const adapter = useMemo<FacetedFilterAdapter>(
    () => ({
      surface: effectiveCoreSurface,
      pickerSurface,
      isCoarse,
      isHubMode,
      isHubAdapted,
      commitMode: commitContext.state.mode,
      open: effectiveOpen,
      deferInputResetToCloseComplete,
      draftValuesOverride: draftValues,
      committedValuesOverride: committedValues,
      canClearOverride: commitContext.state.canClear,
      canResetOverride: commitContext.state.canReset,
      onSelectValues: handleSelectValues,
      onClearOverride: commitClear,
      onResetOverride: commitReset,
      onRequestClose: requestClose,
      renderInputWrapper: renderResponsiveInputWrapper,
      renderScrollWrapper: renderResponsiveScrollWrapper,
      renderFooterWrapper: renderResponsiveFooterWrapper,
      renderTriggerPrimitive: renderResponsiveTriggerPrimitive,
      renderClosePrimitive: isHubAdapted
        ? renderNullClosePrimitive
        : renderResponsiveClosePrimitive,
    }),
    [
      commitClear,
      commitContext.state.canClear,
      commitContext.state.canReset,
      commitContext.state.mode,
      commitReset,
      committedValues,
      deferInputResetToCloseComplete,
      draftValues,
      effectiveCoreSurface,
      effectiveOpen,
      handleSelectValues,
      isCoarse,
      isHubAdapted,
      isHubMode,
      pickerSurface,
      requestClose,
    ],
  )

  const shellContextValue = useMemo<ResponsiveFacetedFilterShellContextValue>(
    () => ({
      edge,
      HubFacetShell,
    }),
    [HubFacetShell, edge],
  )

  const coreResetValue = isHubMode
    ? commitContext.state.resetValue
    : props.resetValue

  const contentTree = isHubAdapted ? (
    children
  ) : (
    <ResponsivePopover
      responsive={effectiveResponsive}
      open={isOpen}
      onOpenChange={handlePopoverOpenChange}
      onOpenChangeComplete={handlePopoverOpenChangeComplete}
      actionsRef={effectivePopoverActionsRef}
      modal={modal}
      drawerProps={drawerProps}
      sheetProps={sheetProps}
    >
      {children}
    </ResponsivePopover>
  )

  return (
    <SelectionCommitProvider value={commitContext}>
      <ResponsiveFacetedFilterShellContext value={shellContextValue}>
        <FacetedFilterCore<TItem>
          name={name}
          title={title}
          icon={icon}
          selectionMode={selectionMode}
          items={items}
          value={isHubMode ? undefined : props.value}
          defaultValue={isHubMode ? undefined : props.defaultValue}
          resetValue={coreResetValue}
          minSelection={minSelection}
          maxSelection={maxSelection}
          closeOnSelect={closeOnSelect}
          onSelectionLimit={onSelectionLimit}
          formatSelectionLimit={formatSelectionLimit}
          filter={filterProp}
          inputValue={inputValueProp}
          defaultInputValue={defaultInputValue}
          onInputValueChange={onInputValueChange}
          resetInputOnClose={resetInputOnClose}
          locale={locale}
          disabled={disabled}
          isLoading={isLoading}
          error={error}
          onRetry={onRetry}
          selectedOptions={selectedOptions}
          resolveOption={resolveOption}
          formatSelectedLabel={formatSelectedLabel}
          selectedOrder={selectedOrder}
          selectedGroupLabel={selectedGroupLabel}
          virtualized={virtualized}
          onItemHighlighted={onItemHighlighted}
          totalCount={totalCount}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          loadMoreError={loadMoreError}
          onLoadMore={onLoadMore}
          onRetryLoadMore={onRetryLoadMore}
          adapter={adapter}
          coreActionsRef={coreActionsRef}
        >
          {contentTree}
        </FacetedFilterCore>
      </ResponsiveFacetedFilterShellContext>
    </SelectionCommitProvider>
  )
}

function useFacetedFilterSelectionModel<TItem extends FacetOption<string>>(
  props: ResponsiveFacetedFilterProps<TItem>,
) {
  const selectionMode: ResponsiveFacetedFilterSelectionMode =
    props.selectionMode ?? "multiple"
  const minSelection = props.minSelection
  const maxSelection =
    props.selectionMode === "single" ? undefined : props.maxSelection
  const closeOnSelect =
    props.selectionMode === "single" ? (props.closeOnSelect ?? true) : false

  const bounds = useMemo(
    () =>
      normalizeFacetSelectionBounds(selectionMode, minSelection, maxSelection),
    [maxSelection, minSelection, selectionMode],
  )
  const hasBounds =
    bounds.min > 0 || (selectionMode === "multiple" && bounds.max !== undefined)

  const isFacetDraftValid = useCallback(
    (candidate: FacetValue): boolean =>
      isFacetValueValidForBounds(toFacetValuesArray(candidate), bounds),
    [bounds],
  )

  const emptyValue: FacetValue =
    selectionMode === "multiple" ? EMPTY_STRING_VALUES : null

  return {
    selectionMode,
    minSelection,
    maxSelection,
    closeOnSelect,
    bounds,
    hasBounds,
    isFacetDraftValid,
    emptyValue,
  }
}

function useHubFacetDevWarnings({
  enabled,
  name,
  title,
  hasPerFacetState,
  hasHubState,
  warnMissingName,
}: {
  readonly enabled: boolean
  readonly name: string | undefined
  readonly title: ReactNode | undefined
  readonly hasPerFacetState: boolean
  readonly hasHubState: boolean
  readonly warnMissingName: boolean
}) {
  const warnedHubConflictRef = useRef(false)
  const warnedMissingNameRef = useRef(false)
  const facetTitleString = typeof title === "string" ? title : undefined

  useEffect(() => {
    if (!isDevEnvironment() || !enabled) {
      return
    }
    if (hasPerFacetState && !warnedHubConflictRef.current) {
      warnedHubConflictRef.current = true
      const facetLabel = name ?? facetTitleString ?? "unnamed"
      if (!hasHubState) {
        console.warn(
          `[shadcn-extended] ResponsiveFacetedFilter: \`value\`/\`defaultValue\`/\`onValueChange\` was supplied on facet "${facetLabel}" inside a ResponsiveFilters hub without hub-level state. Lift filter state to <ResponsiveFilters value={...} onValueChange={...}> instead; per-facet state props are ignored inside a hub.`,
        )
      } else {
        console.warn(
          `[shadcn-extended] ResponsiveFacetedFilter: \`value\`/\`defaultValue\`/\`onValueChange\` was supplied on facet "${facetLabel}" inside a ResponsiveFilters hub. Per-facet state props are ignored because the enclosing hub owns filter state.`,
        )
      }
    }
    if (warnMissingName && !warnedMissingNameRef.current) {
      warnedMissingNameRef.current = true
      console.warn(
        "[shadcn-extended] ResponsiveFacetedFilter: Missing `name` prop while nested inside a ResponsiveFilters hub. Pass `name` matching a key of the hub filter record to bind slice state.",
      )
    }
  }, [
    enabled,
    facetTitleString,
    hasHubState,
    hasPerFacetState,
    name,
    warnMissingName,
  ])
}

function useResponsiveFacetedFilterPopoverState({
  open: openProp,
  defaultOpen = false,
  actionsRef,
}: {
  readonly open: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly actionsRef: RefObject<ResponsivePopoverActions | null> | undefined
}) {
  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isOpen = isOpenControlled ? openProp : uncontrolledOpen

  const internalPopoverActionsRef = useRef<ResponsivePopoverActions | null>(
    null,
  )
  const effectivePopoverActionsRef = actionsRef ?? internalPopoverActionsRef

  const requestClose = useCallback(() => {
    if (!isOpenControlled) {
      setUncontrolledOpen(false)
    }
    effectivePopoverActionsRef.current?.close()
  }, [effectivePopoverActionsRef, isOpenControlled])

  const commitOpenState = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      if (details.isCanceled) {
        return
      }
      if (!isOpenControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [isOpenControlled],
  )

  return {
    isOpen,
    effectivePopoverActionsRef,
    requestClose,
    commitOpenState,
  }
}

function HubResponsiveFacetedFilter<
  TItem extends FacetOption<string> = FacetOption<string>,
>({
  props,
  name,
}: {
  readonly props: ResponsiveFacetedFilterProps<TItem>
  readonly name: string
}) {
  const { title, open: openProp, defaultOpen, onOpenChange, actionsRef } = props
  const {
    selectionMode,
    minSelection,
    maxSelection,
    closeOnSelect,
    bounds,
    hasBounds,
    isFacetDraftValid,
    emptyValue,
  } = useFacetedFilterSelectionModel(props)

  const selectHubShellSnapshot = useCallback(
    (state: ResponsiveFiltersState): FacetHubShellSnapshot => ({
      surface: state.surface,
      edge: state.edge,
      isFacetActive:
        (state.surface === "drawer" || state.surface === "sheet") &&
        state.open &&
        state.activeFacet === name,
    }),
    [name],
  )

  const hubSnapshot = useResponsiveFiltersSelector(
    selectHubShellSnapshot,
    areFacetHubShellSnapshotsEqual,
  )
  const hubMeta = useOptionalResponsiveFiltersMeta()
  const hubActions = use(ResponsiveFiltersActionsContext)

  const hubSurface = hubSnapshot.surface
  const isHubAdapted = hubSurface === "drawer" || hubSurface === "sheet"
  const HubFacetShell: HubFacetShellComponent | null = isHubAdapted
    ? (hubMeta?.HubFacetShell ?? null)
    : null

  useHubFacetDevWarnings({
    enabled: true,
    name,
    title,
    hasPerFacetState:
      props.value !== undefined ||
      props.defaultValue !== undefined ||
      props.onValueChange !== undefined,
    hasHubState: hubMeta?.hasHubState ?? false,
    warnMissingName: false,
  })

  const registerSliceConstraint = hubActions?.registerSliceConstraint
  useEffect(() => {
    if (registerSliceConstraint === undefined || !hasBounds) {
      return
    }
    return registerSliceConstraint(name, {
      isValid: (candidate) =>
        isFacetValueValidForBounds(toFacetValuesArray(candidate), bounds),
      canClearEmpty: bounds.min === 0,
    })
  }, [bounds, hasBounds, name, registerSliceConstraint])

  const hubActiveSurface = normalizeSurfaceKind(hubSurface)
  const hubSliceOptions = useMemo(
    () => ({
      emptyValue,
      isEqual: areUnknownFacetValuesEqual,
      isEmpty: isUnknownFacetValueEmpty,
      isDraftValid: hasBounds ? isFacetDraftValid : undefined,
      activeSurface: hubActiveSurface,
    }),
    [emptyValue, hasBounds, hubActiveSurface, isFacetDraftValid],
  )

  const hubSliceCommit = useResponsiveFilterSlice<
    Record<string, FacetValue>,
    string
  >(name, hubSliceOptions)

  const { isOpen, effectivePopoverActionsRef, requestClose, commitOpenState } =
    useResponsiveFacetedFilterPopoverState({
      open: openProp,
      defaultOpen,
      actionsRef,
    })

  const handlePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      onOpenChange?.(nextOpen, details)
      commitOpenState(nextOpen, details)
    },
    [commitOpenState, onOpenChange],
  )

  return (
    <ResponsiveFacetedFilterCoreBridge<TItem>
      props={props}
      selectionMode={selectionMode}
      minSelection={minSelection}
      maxSelection={maxSelection}
      closeOnSelect={closeOnSelect}
      commitContext={hubSliceCommit}
      surface={hubSurface}
      edge={hubSnapshot.edge}
      effectiveResponsive={LOCKED_POPOVER_RESPONSIVE}
      isHubMode={true}
      isHubAdapted={isHubAdapted}
      isHubFacetActive={hubSnapshot.isFacetActive}
      HubFacetShell={HubFacetShell}
      isOpen={isOpen}
      effectivePopoverActionsRef={effectivePopoverActionsRef}
      requestClose={requestClose}
      handlePopoverOpenChange={handlePopoverOpenChange}
    />
  )
}

function StandaloneResponsiveFacetedFilter<
  TItem extends FacetOption<string> = FacetOption<string>,
>({
  props,
  isMissingHubName,
}: {
  readonly props: ResponsiveFacetedFilterProps<TItem>
  readonly isMissingHubName: boolean
}) {
  const {
    title,
    responsive,
    commitMode,
    dismissPolicy = "discard",
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    actionsRef,
    onCancel,
    onDirtyDismissAttempt,
  } = props

  const {
    selectionMode,
    minSelection,
    maxSelection,
    closeOnSelect,
    hasBounds,
    isFacetDraftValid,
    emptyValue,
  } = useFacetedFilterSelectionModel(props)

  const hubMeta = useOptionalResponsiveFiltersMeta()
  useHubFacetDevWarnings({
    enabled: isMissingHubName,
    name: undefined,
    title,
    hasPerFacetState:
      props.value !== undefined ||
      props.defaultValue !== undefined ||
      props.onValueChange !== undefined,
    hasHubState: hubMeta?.hasHubState ?? false,
    warnMissingName: isMissingHubName,
  })

  const effectiveResponsive: ResponsiveOverlayInput<"popover"> | undefined =
    isMissingHubName ? LOCKED_POPOVER_RESPONSIVE : responsive
  const resolvedSurface = useResponsiveSurface(effectiveResponsive, "popover")
  const edge: EdgeDirection | undefined =
    "edge" in resolvedSurface ? resolvedSurface.edge : undefined

  const { isOpen, effectivePopoverActionsRef, requestClose, commitOpenState } =
    useResponsiveFacetedFilterPopoverState({
      open: openProp,
      defaultOpen,
      actionsRef,
    })

  const singleOnValueChange =
    props.selectionMode === "single" ? props.onValueChange : undefined
  const multipleOnValueChange =
    props.selectionMode === "single" ? undefined : props.onValueChange

  const handleStandaloneValueChange = useCallback(
    (next: FacetValue) => {
      if (selectionMode === "single") {
        const normalized =
          typeof next === "string" && next.length > 0 ? next : null
        singleOnValueChange?.(normalized)
      } else {
        const normalized = Array.isArray(next) ? [...next] : []
        multipleOnValueChange?.(normalized)
      }
    },
    [multipleOnValueChange, selectionMode, singleOnValueChange],
  )

  const standaloneCommit = useSelectionCommit<FacetValue>({
    value: props.value,
    defaultValue: props.defaultValue,
    resetValue: props.resetValue,
    isControlled: props.value !== undefined,
    emptyValue,
    onValueChange: handleStandaloneValueChange,
    surface: resolvedSurface.surface,
    edge,
    commitMode,
    defaultCommitMode: STAGED_ADAPTED_COMMIT_DEFAULTS,
    dismissPolicy,
    isEqual: areUnknownFacetValuesEqual,
    isEmpty: isUnknownFacetValueEmpty,
    isDraftValid: hasBounds ? isFacetDraftValid : undefined,
    closeOnCommit: true,
    closeOnImmediateSelect: false,
    requestClose,
    onCancel,
    onDirtyDismissAttempt,
  })

  const { handleOpenChange: handleStandaloneOpenChange } = standaloneCommit

  const handlePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      if (!isMissingHubName) {
        handleStandaloneOpenChange(nextOpen, details, onOpenChange)
      } else {
        onOpenChange?.(nextOpen, details)
      }
      commitOpenState(nextOpen, details)
    },
    [
      commitOpenState,
      handleStandaloneOpenChange,
      isMissingHubName,
      onOpenChange,
    ],
  )

  return (
    <ResponsiveFacetedFilterCoreBridge<TItem>
      props={props}
      selectionMode={selectionMode}
      minSelection={minSelection}
      maxSelection={maxSelection}
      closeOnSelect={closeOnSelect}
      commitContext={standaloneCommit.contextValue}
      surface={resolvedSurface.surface}
      edge={edge}
      effectiveResponsive={effectiveResponsive}
      isHubMode={isMissingHubName}
      isHubAdapted={false}
      isHubFacetActive={false}
      HubFacetShell={null}
      isOpen={isOpen}
      effectivePopoverActionsRef={effectivePopoverActionsRef}
      requestClose={requestClose}
      handlePopoverOpenChange={handlePopoverOpenChange}
    />
  )
}

export function ResponsiveFacetedFilter<
  TItem extends FacetOption<string> = FacetOption<string>,
>(props: ResponsiveFacetedFilterProps<TItem>) {
  const hasHub = use(ResponsiveFiltersStoreContext) !== null

  if (hasHub && props.name !== undefined) {
    return <HubResponsiveFacetedFilter<TItem> props={props} name={props.name} />
  }

  return (
    <StandaloneResponsiveFacetedFilter<TItem>
      props={props}
      isMissingHubName={hasHub}
    />
  )
}

export type ResponsiveFacetedFilterTriggerProps = FacetedFilterTriggerProps
export const ResponsiveFacetedFilterTrigger = FacetedFilterTrigger

export type ResponsiveFacetedFilterTriggerGroupProps =
  FacetedFilterTriggerGroupProps
export const ResponsiveFacetedFilterTriggerGroup = FacetedFilterTriggerGroup

export type ResponsiveFacetedFilterTriggerClearProps =
  FacetedFilterTriggerClearProps
export const ResponsiveFacetedFilterTriggerClear = FacetedFilterTriggerClear

export type ResponsiveFacetedFilterTriggerBadgesProps =
  FacetedFilterTriggerBadgesProps
export const ResponsiveFacetedFilterTriggerBadges = FacetedFilterTriggerBadges

export interface ResponsiveFacetedFilterContentProps extends Omit<
  ResponsivePopoverContentProps,
  "initialFocus" | "finalFocus" | "showCloseButton"
> {
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: ResponsivePopoverContentProps["initialFocus"]
  readonly finalFocus?: ResponsivePopoverContentProps["finalFocus"]
}

export function ResponsiveFacetedFilterContent({
  align = "start",
  side = "bottom",
  sideOffset = 4,
  showCloseButton = true,
  initialFocus: initialFocusProp,
  finalFocus,
  className,
  innerClassName,
  ref,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: ResponsiveFacetedFilterContentProps) {
  const { state, actions, meta } = useFacetedFilterInternal()
  const shell = useResponsiveFacetedFilterShell()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)
  const initialFocus = useTouchSafeInitialFocus(
    meta.getInitialFocusTarget,
    popupRef,
  )

  if (state.isHubAdapted && shell.HubFacetShell !== null) {
    const HubFacetShell = shell.HubFacetShell
    const activeCount = state.draftValues.length
    const summary =
      activeCount > 0 && activeCount <= 2
        ? state.draftValues.map((val) => meta.resolveLabel(val)).join(", ")
        : undefined

    return (
      <HubFacetShell
        name={state.name ?? ""}
        title={state.title ?? state.name ?? "Filter"}
        icon={state.icon}
        activeCount={activeCount}
        summary={summary}
        canClear={state.canClear && !state.disabled}
        onClear={actions.clear}
        initialFocusTargetRef={meta.getInitialFocusTarget}
      >
        <ResponsivePickerFrame
          surface={state.pickerSurface}
          edge={shell.edge}
          data-slot="responsive-faceted-filter-frame"
        >
          <FacetedFilterComboboxEngine>{children}</FacetedFilterComboboxEngine>
        </ResponsivePickerFrame>
      </HubFacetShell>
    )
  }

  let fallbackAriaLabel: string | undefined = ariaLabelProp
  if (
    fallbackAriaLabel === undefined &&
    ariaLabelledByProp === undefined &&
    !state.hasTitle
  ) {
    fallbackAriaLabel =
      typeof state.title === "string" && state.title.length > 0
        ? state.title
        : (state.name ?? "Filter options")
  }
  const contentAriaProps = {
    ...(fallbackAriaLabel !== undefined
      ? { "aria-label": fallbackAriaLabel }
      : {}),
    ...(ariaLabelledByProp !== undefined
      ? { "aria-labelledby": ariaLabelledByProp }
      : {}),
  }

  return (
    <ResponsivePopoverContent
      ref={mergedPopupRef}
      align={align}
      side={side}
      sideOffset={sideOffset}
      showCloseButton={showCloseButton}
      initialFocus={initialFocusProp ?? initialFocus}
      finalFocus={finalFocus}
      {...contentAriaProps}
      data-faceted-filter-part="content"
      className={cn(
        "gap-0 overflow-hidden p-0 data-[surface=popover]:w-64",
        className,
      )}
      innerClassName={cn("data-[edge=bottom]:pb-0", innerClassName)}
      {...props}
    >
      <ResponsivePickerFrame
        surface={state.pickerSurface}
        edge={shell.edge}
        data-slot="responsive-faceted-filter-frame"
        className={state.pickerSurface === "native" ? "max-h-80" : undefined}
      >
        <FacetedFilterComboboxEngine>{children}</FacetedFilterComboboxEngine>
      </ResponsivePickerFrame>
    </ResponsivePopoverContent>
  )
}

export type ResponsiveFacetedFilterHeaderProps = ResponsivePopoverHeaderProps

export function ResponsiveFacetedFilterHeader({
  className,
  ...props
}: ResponsiveFacetedFilterHeaderProps) {
  const { state } = useFacetedFilterInternal()
  if (state.isHubAdapted) {
    return null
  }
  return (
    <ResponsivePopoverHeader
      data-faceted-filter-part="header"
      className={cn("shrink-0 px-3 pt-3 pb-1", className)}
      {...props}
    />
  )
}

export type ResponsiveFacetedFilterTitleProps = ResponsivePopoverTitleProps

export function ResponsiveFacetedFilterTitle({
  id: idProp,
  className,
  ...props
}: ResponsiveFacetedFilterTitleProps) {
  const { state, actions } = useFacetedFilterInternal()
  const { registerTitle } = actions
  const { isHubAdapted } = state
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId

  useIsomorphicLayoutEffect(() => {
    if (isHubAdapted) {
      return
    }
    return registerTitle(resolvedId)
  }, [isHubAdapted, registerTitle, resolvedId])

  if (isHubAdapted) {
    return null
  }
  return (
    <ResponsivePopoverTitle
      id={resolvedId}
      data-faceted-filter-part="title"
      className={className}
      {...props}
    />
  )
}

export type ResponsiveFacetedFilterDescriptionProps =
  ResponsivePopoverDescriptionProps

export function ResponsiveFacetedFilterDescription({
  className,
  ...props
}: ResponsiveFacetedFilterDescriptionProps) {
  const { state } = useFacetedFilterInternal()
  if (state.isHubAdapted) {
    return null
  }
  return (
    <ResponsivePopoverDescription
      data-faceted-filter-part="description"
      className={className}
      {...props}
    />
  )
}

export type ResponsiveFacetedFilterInputProps = FacetedFilterInputProps
export const ResponsiveFacetedFilterInput = FacetedFilterInput

export type ResponsiveFacetedFilterViewportProps = FacetedFilterViewportProps
export const ResponsiveFacetedFilterViewport = FacetedFilterViewport

export type ResponsiveFacetedFilterListProps = FacetedFilterListProps
export const ResponsiveFacetedFilterList = FacetedFilterList

export type ResponsiveFacetedFilterItemProps = FacetedFilterItemProps
export const ResponsiveFacetedFilterItem = FacetedFilterItem

export type ResponsiveFacetedFilterGroupProps = FacetedFilterGroupProps
export const ResponsiveFacetedFilterGroup = FacetedFilterGroup

export type ResponsiveFacetedFilterGroupLabelProps =
  FacetedFilterGroupLabelProps
export const ResponsiveFacetedFilterGroupLabel = FacetedFilterGroupLabel

export type ResponsiveFacetedFilterCollectionProps =
  FacetedFilterCollectionProps
export const ResponsiveFacetedFilterCollection = FacetedFilterCollection

export type ResponsiveFacetedFilterSeparatorProps = FacetedFilterSeparatorProps
export const ResponsiveFacetedFilterSeparator = FacetedFilterSeparator

export type ResponsiveFacetedFilterEmptyContext = FacetedFilterEmptyContext
export type ResponsiveFacetedFilterEmptyProps = FacetedFilterEmptyProps
export const ResponsiveFacetedFilterEmpty = FacetedFilterEmpty

export type ResponsiveFacetedFilterLoadingProps = FacetedFilterLoadingProps
export const ResponsiveFacetedFilterLoading = FacetedFilterLoading

export type ResponsiveFacetedFilterStatusProps = FacetedFilterStatusProps
export const ResponsiveFacetedFilterStatus = FacetedFilterStatus

export type ResponsiveFacetedFilterErrorProps = FacetedFilterErrorProps
export const ResponsiveFacetedFilterError = FacetedFilterError

export type ResponsiveFacetedFilterRetryProps = FacetedFilterRetryProps
export const ResponsiveFacetedFilterRetry = FacetedFilterRetry

export type ResponsiveFacetedFilterSelectAllProps = FacetedFilterSelectAllProps
export const ResponsiveFacetedFilterSelectAll = FacetedFilterSelectAll

export type ResponsiveFacetedFilterLoadMoreMode = FacetedFilterLoadMoreMode
export type ResponsiveFacetedFilterLoadMoreProps = FacetedFilterLoadMoreProps
export const ResponsiveFacetedFilterLoadMore = FacetedFilterLoadMore

export type ResponsiveFacetedFilterClearProps = FacetedFilterClearProps
export const ResponsiveFacetedFilterClear = FacetedFilterClear

export type ResponsiveFacetedFilterResetProps = FacetedFilterResetProps
export const ResponsiveFacetedFilterReset = FacetedFilterReset

export type ResponsiveFacetedFilterFooterProps = SelectionCommitFooterProps

export function ResponsiveFacetedFilterFooter({
  visibility = "staged",
  className,
  children,
  ...props
}: ResponsiveFacetedFilterFooterProps) {
  const { state } = useFacetedFilterInternal()
  if (state.isHubMode && visibility === "staged") {
    return null
  }

  let defaultFooterContent: ReactNode = null
  if (children === undefined) {
    defaultFooterContent = (
      <>
        {state.minSelection > 0 ? (
          state.isResetTargetValid ? (
            <FacetedFilterReset className="mr-auto flex-none" />
          ) : null
        ) : (
          <FacetedFilterClear className="mr-auto flex-none" />
        )}
        <ResponsiveFacetedFilterApply />
      </>
    )
  }

  return (
    <SelectionCommitFooter
      data-slot="responsive-faceted-filter-footer"
      visibility={visibility}
      className={className}
      {...props}
    >
      {children ?? defaultFooterContent}
    </SelectionCommitFooter>
  )
}

export function ResponsiveFacetedFilterApply(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitApply
      data-slot="responsive-faceted-filter-apply"
      {...props}
    />
  )
}

export function ResponsiveFacetedFilterCancel(
  props: SelectionCommitActionButtonProps,
) {
  return (
    <SelectionCommitCancel
      data-slot="responsive-faceted-filter-cancel"
      {...props}
    />
  )
}

export type ResponsiveFacetedFilterCloseProps = FacetedFilterCloseProps
export const ResponsiveFacetedFilterClose = FacetedFilterClose
