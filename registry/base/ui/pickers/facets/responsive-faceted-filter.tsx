"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { cn } from "cn"

import {
  FacetedFilterClear,
  FacetedFilterClose,
  FacetedFilterCollection,
  FacetedFilterDescription,
  FacetedFilterEmpty,
  FacetedFilterError,
  FacetedFilterGroup,
  FacetedFilterGroupLabel,
  FacetedFilterHeader,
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
  FacetedFilterTitle,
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
  type FacetedFilterDescriptionProps,
  type FacetedFilterEmptyContext,
  type FacetedFilterEmptyProps,
  type FacetedFilterErrorProps,
  type FacetedFilterGroupLabelProps,
  type FacetedFilterGroupProps,
  type FacetedFilterHeaderProps,
  type FacetedFilterInputProps,
  type FacetedFilterItemProps,
  type FacetedFilterListProps,
  type FacetedFilterLoadMoreMode,
  type FacetedFilterLoadMoreProps,
  type FacetedFilterLoadingProps,
  type FacetedFilterModeProps,
  type FacetedFilterMultipleModeProps,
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
  type FacetedFilterSingleModeProps,
  type FacetedFilterStatusProps,
  type FacetedFilterSurfaceKind,
  type FacetedFilterTitleProps,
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
  useFacetedFilterActions,
  useFacetedFilterHasTitle,
  useFacetedFilterMeta,
  useFacetedFilterSelection,
  useFacetedFilterState,
  type FacetedFilterCoreActions,
  type FacetedFilterRenderAdapter,
  type FacetedFilterRenderFooterWrapperProps,
  type FacetedFilterRenderScrollWrapperProps,
  type FacetedFilterRenderTitleProps,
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
  createOverlayChangeEventDetails,
  resolveOverlayShowCloseButton,
} from "@/components/ui/responsive-overlay"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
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
  type ResponsivePopoverDrawerProps,
  type ResponsivePopoverProps,
  type ResponsivePopoverSheetProps,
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
  isFacetValueValidForBounds,
  normalizeFacetSelectionBounds,
  resolveFacetContentAriaProps,
  toFacetValuesArray,
} from "@/lib/faceted-filter-helpers"
import { useInputCapability } from "@/hooks/use-input-capability"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  isDevEnvironment,
  normalizeSurfaceKind,
  warnDevOnce,
  type Breakpoint,
  type EdgeDirection,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  FILTER_SLICE_CONSTRAINT_EXTRACTOR,
  useHasResponsiveFiltersHub,
  useOptionalResponsiveFiltersMeta,
  useResponsiveFilterSlice,
  useResponsiveFiltersActions,
  useResponsiveFiltersSelector,
  type ExtractedFilterSliceConstraint,
  type HubFacetShellComponent,
  type HubInitialFocus,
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
  type FacetedFilterSurfaceKind,
  type FlatFacetItemCollection,
  type GroupFacetOptionsConfig,
  type GroupedFacetItemCollection,
  type RawFacetGroup,
  type UseFacetedFilterVirtualSyncOptions,
}

export type ResponsiveFacetedFilterSelectionMode = FacetedFilterSelectionMode

export interface ResponsiveFacetedFilterActions extends ResponsivePopoverActions {
  readonly open: () => void
}

function isImeDismissEvent(event: unknown): boolean {
  if (event === null || typeof event !== "object") {
    return false
  }
  return (
    ("isComposing" in event && event.isComposing === true) ||
    ("keyCode" in event && event.keyCode === 229)
  )
}

type FacetValue = readonly string[] | string | null

const LOCKED_POPOVER_RESPONSIVE: ResponsiveOverlayInput<"popover"> =
  Object.freeze({ base: "popover" })

const LOCKED_POPOVER_SURFACE = Object.freeze({ surface: "popover" as const })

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
    <ResponsivePickerFooter>
      <div data-slot="faceted-filter-footer" className={className} {...props}>
        {children}
      </div>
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

function ResponsiveFacetedFilterHeaderPrimitive({
  className,
  ...props
}: FacetedFilterHeaderProps) {
  const contentMeta = use(ResponsiveFacetedFilterContentMetaContext)
  return (
    <ResponsivePopoverHeader
      data-faceted-filter-part="header"
      data-has-close={contentMeta.showCloseButton ? "" : undefined}
      className={cn(
        "shrink-0 ps-3 pt-3 pb-1",
        !contentMeta.showCloseButton && "pe-3",
        className,
      )}
      {...props}
    />
  )
}

function renderResponsiveHeaderPrimitive(
  props: FacetedFilterHeaderProps,
): ReactNode {
  return <ResponsiveFacetedFilterHeaderPrimitive {...props} />
}

function renderResponsiveTitlePrimitive({
  titleRef,
  ...props
}: FacetedFilterRenderTitleProps): ReactNode {
  return (
    <ResponsivePopoverTitle
      ref={titleRef}
      data-faceted-filter-part="title"
      {...props}
    />
  )
}

function renderResponsiveDescriptionPrimitive(
  props: FacetedFilterDescriptionProps,
): ReactNode {
  return (
    <ResponsivePopoverDescription
      data-faceted-filter-part="description"
      {...props}
    />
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

interface ResponsiveFacetedFilterContentMetaValue {
  readonly showCloseButton: boolean
}

const DEFAULT_CONTENT_META: ResponsiveFacetedFilterContentMetaValue =
  Object.freeze({ showCloseButton: false })

const ResponsiveFacetedFilterContentMetaContext =
  createContext<ResponsiveFacetedFilterContentMetaValue>(DEFAULT_CONTENT_META)

export interface ResponsiveFacetedFilterBaseProps<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
> extends FacetedFilterSharedProps<TItem> {
  /** Filter slice key when nested inside `<ResponsiveFilters>`. */
  readonly name?: string | undefined
  /** Responsive Breakpoint -> Surface map (`"popover" | "drawer" | "sheet"`). Ignored when nested inside `<ResponsiveFilters>` (locked to `"popover"` on `"bar"` and delegated to `HubFacetShell` on Drawer/Sheet). */
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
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
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
}

interface ResponsiveFacetedFilterMultipleExtra {
  readonly onCancel?:
    | ((draft: string[], details?: SelectionCommitOpenChangeDetails) => void)
    | undefined
  readonly closeOnSelect?: never
}

interface ResponsiveFacetedFilterSingleExtra {
  readonly onCancel?:
    | ((
        draft: string | null,
        details?: SelectionCommitOpenChangeDetails,
      ) => void)
    | undefined
  /** Automatically close overlay after single-mode selection in `immediate` commit mode (default `true`). */
  readonly closeOnSelect?: boolean | undefined
}

/**
 * Props for `<ResponsiveFacetedFilter>` in `"multiple"` selection mode (default).
 */
export type ResponsiveFacetedFilterMultipleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
> = FacetedFilterMultipleModeProps<
  ResponsiveFacetedFilterBaseProps<TItem, TBreakpoint>,
  ResponsiveFacetedFilterMultipleExtra
>

/**
 * Props for `<ResponsiveFacetedFilter>` in `"single"` selection mode (`selectionMode="single"`).
 */
export type ResponsiveFacetedFilterSingleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
> = FacetedFilterSingleModeProps<
  ResponsiveFacetedFilterBaseProps<TItem, TBreakpoint>,
  ResponsiveFacetedFilterSingleExtra
>

export type ResponsiveFacetedFilterProps<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
> = FacetedFilterModeProps<
  ResponsiveFacetedFilterBaseProps<TItem, TBreakpoint>,
  ResponsiveFacetedFilterSingleExtra,
  ResponsiveFacetedFilterMultipleExtra
>

type ResponsiveFacetedFilterShellMode<TBreakpoint extends string = Breakpoint> =
  | {
      readonly kind: "standalone"
      readonly responsive:
        ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
    }
  | { readonly kind: "standalone-locked" }
  | { readonly kind: "hub-bar" }
  | {
      readonly kind: "hub-adapted"
      readonly isFacetActive: boolean
      readonly HubFacetShell: HubFacetShellComponent | null
    }

/**
 * Thin responsive adapter shell composed over `FacetedFilterCore`:
 * - Standalone (outside `<ResponsiveFiltersProvider>`): owns `useSelectionCommit`
 *   and composes `ResponsivePopover` (`"popover" | "drawer" | "sheet"`),
 *   defaulting to `"immediate"` on `"popover"` and `"staged"` on Drawer/Sheet.
 * - Inside `<ResponsiveFilters>`: subscribes to its own slice via
 *   `useResponsiveFilterSlice` / `useResponsiveFiltersSelector`,
 *   registers `minSelection`/`maxSelection` constraints via `registerSliceConstraint`,
 *   locks `responsive` to `"popover"` on `"bar"`, and delegates to `HubFacetShell`
 *   on Drawer/Sheet.
 */
interface ResponsiveFacetedFilterCoreBridgeProps<
  TItem extends FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
> {
  readonly props: ResponsiveFacetedFilterProps<TItem, TBreakpoint>
  readonly shellMode: ResponsiveFacetedFilterShellMode<TBreakpoint>
  readonly selectionMode: ResponsiveFacetedFilterSelectionMode
  readonly minSelection: number | undefined
  readonly maxSelection: number | undefined
  readonly closeOnSelect: boolean
  readonly commitContext: SelectionCommitContextValue<FacetValue>
  readonly surface: "popover" | "drawer" | "sheet" | "bar"
  readonly edge: EdgeDirection | undefined
  readonly isOpen: boolean
  readonly internalPopoverActionsRef: RefObject<ResponsivePopoverActions | null>
  readonly requestOpenHub?: (() => void) | undefined
  readonly requestClose: () => void
  readonly handlePopoverOpenChange: (
    nextOpen: boolean,
    details: ResponsivePopoverChangeEventDetails,
  ) => void
}

function ResponsiveFacetedFilterCoreBridge<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
>({
  props,
  shellMode,
  selectionMode,
  minSelection,
  maxSelection,
  closeOnSelect,
  commitContext,
  surface,
  edge,
  isOpen,
  internalPopoverActionsRef,
  requestOpenHub,
  requestClose,
  handlePopoverOpenChange,
}: ResponsiveFacetedFilterCoreBridgeProps<TItem, TBreakpoint>) {
  const {
    responsive: _responsive,
    commitMode: _commitMode,
    dismissPolicy: _dismissPolicy,
    open: _open,
    defaultOpen: _defaultOpen,
    onOpenChange: _onOpenChange,
    onOpenChangeComplete,
    actionsRef,
    modal,
    drawerProps,
    sheetProps,
    onDirtyDismissAttempt: _onDirtyDismissAttempt,
    selectionMode: _selectionMode,
    value,
    defaultValue,
    resetValue,
    onValueChange: _onValueChange,
    onCancel: _onCancel,
    minSelection: _minSelection,
    maxSelection: _maxSelection,
    closeOnSelect: _closeOnSelect,
    resetInputOnClose = true,
    children,
    ...sharedCoreProps
  } = props

  const isDisabled = Boolean(props.disabled)
  const isHubMode =
    shellMode.kind === "hub-bar" || shellMode.kind === "hub-adapted"
  const isHubAdapted = shellMode.kind === "hub-adapted"
  const hubFacetShell = isHubAdapted ? shellMode.HubFacetShell : null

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
  const isOpenControlled = props.open !== undefined
  const effectiveOpen = isDisabled
    ? false
    : isHubAdapted
      ? shellMode.isFacetActive
      : isOpen
  const effectiveOpenRef = useRef(effectiveOpen)
  const isDisabledRef = useRef(isDisabled)
  const isHubAdaptedRef = useRef(isHubAdapted)
  const requestOpenHubRef = useRef(requestOpenHub)
  const requestCloseRef = useRef(requestClose)

  const handleBridgePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      if (
        !nextOpen &&
        details.reason === "escape-key" &&
        isImeDismissEvent(details.event)
      ) {
        details.cancel()
        return
      }
      if (nextOpen && isDisabled) {
        details.cancel()
        return
      }
      handlePopoverOpenChange(nextOpen, details)
      if (
        !nextOpen &&
        !details.isCanceled &&
        !isOpenControlled &&
        !deferInputResetToCloseComplete
      ) {
        coreActionsRef.current?.resetInputOnClose()
      }
    },
    [
      deferInputResetToCloseComplete,
      handlePopoverOpenChange,
      isDisabled,
      isOpenControlled,
    ],
  )

  const handleBridgePopoverOpenChangeRef = useRef(handleBridgePopoverOpenChange)

  useIsomorphicLayoutEffect(() => {
    effectiveOpenRef.current = effectiveOpen
    isDisabledRef.current = isDisabled
    isHubAdaptedRef.current = isHubAdapted
    requestOpenHubRef.current = requestOpenHub
    requestCloseRef.current = requestClose
    handleBridgePopoverOpenChangeRef.current = handleBridgePopoverOpenChange
  }, [
    effectiveOpen,
    handleBridgePopoverOpenChange,
    isDisabled,
    isHubAdapted,
    requestClose,
    requestOpenHub,
  ])

  const bridgeActions = useMemo<ResponsiveFacetedFilterActions>(
    () => ({
      open() {
        if (isDisabledRef.current) {
          return
        }
        if (isHubAdaptedRef.current) {
          requestOpenHubRef.current?.()
          return
        }
        const details = createOverlayChangeEventDetails({
          reason: "none",
        }) as unknown as ResponsivePopoverChangeEventDetails
        handleBridgePopoverOpenChangeRef.current(true, details)
      },
      close() {
        if (isHubAdaptedRef.current) {
          requestCloseRef.current()
          return
        }
        if (internalPopoverActionsRef.current !== null) {
          internalPopoverActionsRef.current.close()
          return
        }
        requestCloseRef.current()
      },
      unmount() {
        if (isHubAdaptedRef.current) {
          requestCloseRef.current()
          return
        }
        internalPopoverActionsRef.current?.unmount()
      },
    }),
    [internalPopoverActionsRef],
  )

  useIsomorphicLayoutEffect(() => {
    if (actionsRef === undefined) {
      return
    }
    actionsRef.current = bridgeActions
    return () => {
      if (actionsRef.current === bridgeActions) {
        actionsRef.current = null
      }
    }
  }, [actionsRef, bridgeActions])

  const handlePopoverOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && !effectiveOpenRef.current) {
        coreActionsRef.current?.resetInputOnClose()
      }
      onOpenChangeComplete?.(nextOpen)
    },
    [onOpenChangeComplete],
  )

  const effectiveCoreSurface = surface === "bar" ? "popover" : surface

  const adapter = useMemo<FacetedFilterRenderAdapter>(
    () => ({
      surface: effectiveCoreSurface,
      pickerSurface,
      isCoarse,
      isHubMode,
      isHubAdapted,
      renderInputWrapper: renderResponsiveInputWrapper,
      renderScrollWrapper: renderResponsiveScrollWrapper,
      renderFooterWrapper: renderResponsiveFooterWrapper,
      renderTriggerPrimitive: renderResponsiveTriggerPrimitive,
      renderHeaderPrimitive: renderResponsiveHeaderPrimitive,
      renderTitlePrimitive: renderResponsiveTitlePrimitive,
      renderDescriptionPrimitive: renderResponsiveDescriptionPrimitive,
      renderClosePrimitive: isHubAdapted
        ? renderNullClosePrimitive
        : renderResponsiveClosePrimitive,
    }),
    [effectiveCoreSurface, isCoarse, isHubAdapted, isHubMode, pickerSurface],
  )

  const shellContextValue = useMemo<ResponsiveFacetedFilterShellContextValue>(
    () => ({
      edge,
      HubFacetShell: hubFacetShell,
    }),
    [edge, hubFacetShell],
  )

  const sharedPopoverProps = {
    open: isOpen,
    onOpenChange: handleBridgePopoverOpenChange,
    onOpenChangeComplete: handlePopoverOpenChangeComplete,
    actionsRef: internalPopoverActionsRef,
    modal,
    drawerProps,
    sheetProps,
  } as const

  let contentTree: ReactNode
  switch (shellMode.kind) {
    case "hub-adapted":
      contentTree = children
      break
    case "hub-bar":
    case "standalone-locked":
      contentTree = (
        <ResponsivePopover
          responsive={LOCKED_POPOVER_RESPONSIVE}
          {...sharedPopoverProps}
        >
          {children}
        </ResponsivePopover>
      )
      break
    case "standalone":
      contentTree = (
        <ResponsivePopover<unknown, TBreakpoint>
          responsive={shellMode.responsive}
          {...sharedPopoverProps}
        >
          {children}
        </ResponsivePopover>
      )
      break
    default: {
      const _exhaustive: never = shellMode
      contentTree = _exhaustive
    }
  }

  return (
    <SelectionCommitProvider value={commitContext}>
      <ResponsiveFacetedFilterShellContext value={shellContextValue}>
        <FacetedFilterCore<TItem>
          {...sharedCoreProps}
          selectionMode={selectionMode}
          value={isHubMode ? undefined : value}
          defaultValue={isHubMode ? undefined : defaultValue}
          resetValue={isHubMode ? commitContext.state.resetValue : resetValue}
          minSelection={minSelection}
          maxSelection={maxSelection}
          closeOnSelect={closeOnSelect}
          resetInputOnClose={resetInputOnClose}
          open={effectiveOpen}
          commitMode={commitContext.state.mode}
          draftValuesOverride={draftValues}
          committedValuesOverride={committedValues}
          canClearOverride={commitContext.state.canClear}
          canResetOverride={commitContext.state.canReset}
          onSelectValues={handleSelectValues}
          onClearOverride={commitClear}
          onResetOverride={commitReset}
          onRequestClose={requestClose}
          adapter={adapter}
          coreActionsRef={coreActionsRef}
        >
          {contentTree}
        </FacetedFilterCore>
      </ResponsiveFacetedFilterShellContext>
    </SelectionCommitProvider>
  )
}

function useFacetedFilterSelectionModel<
  TItem extends FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
>(props: ResponsiveFacetedFilterProps<TItem, TBreakpoint>) {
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

const warnedHubFacetKeys = new Set<string>()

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
  const facetTitleString = typeof title === "string" ? title : undefined

  useEffect(() => {
    if (!isDevEnvironment() || !enabled) {
      return
    }
    if (hasPerFacetState) {
      const facetLabel = name ?? facetTitleString ?? "unnamed"
      if (!hasHubState) {
        warnDevOnce(
          warnedHubFacetKeys,
          `hub-conflict-no-state:${facetLabel}`,
          `[shadcn-extended] ResponsiveFacetedFilter: \`value\`/\`defaultValue\`/\`onValueChange\` was supplied on facet "${facetLabel}" inside a ResponsiveFilters hub without hub-level state. Lift filter state to <ResponsiveFilters value={...} onValueChange={...}> instead; per-facet state props are ignored inside a hub.`,
        )
      } else {
        warnDevOnce(
          warnedHubFacetKeys,
          `hub-conflict:${facetLabel}`,
          `[shadcn-extended] ResponsiveFacetedFilter: \`value\`/\`defaultValue\`/\`onValueChange\` was supplied on facet "${facetLabel}" inside a ResponsiveFilters hub. Per-facet state props are ignored because the enclosing hub owns filter state.`,
        )
      }
    }
    if (warnMissingName) {
      warnDevOnce(
        warnedHubFacetKeys,
        "hub-missing-name",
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
  disabled = false,
}: {
  readonly open: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly disabled?: boolean | undefined
}) {
  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(() =>
    disabled ? false : defaultOpen,
  )
  if (disabled && uncontrolledOpen) {
    setUncontrolledOpen(false)
  }
  const isOpen = disabled
    ? false
    : isOpenControlled
      ? openProp
      : uncontrolledOpen

  const internalPopoverActionsRef = useRef<ResponsivePopoverActions | null>(
    null,
  )

  const requestClose = useCallback(() => {
    if (internalPopoverActionsRef.current !== null) {
      internalPopoverActionsRef.current.close()
      return
    }
    if (!isOpenControlled) {
      setUncontrolledOpen(false)
    }
  }, [isOpenControlled])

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
    internalPopoverActionsRef,
    requestClose,
    commitOpenState,
  }
}

function HubResponsiveFacetedFilter<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
>({
  props,
  name,
}: {
  readonly props: ResponsiveFacetedFilterProps<TItem, TBreakpoint>
  readonly name: string
}) {
  const { title, open: openProp, defaultOpen, onOpenChange, disabled } = props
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
  const hubActions = useResponsiveFiltersActions()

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
  useIsomorphicLayoutEffect(() => {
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

  const {
    isOpen,
    internalPopoverActionsRef,
    requestClose: requestPopoverClose,
    commitOpenState,
  } = useResponsiveFacetedFilterPopoverState({
    open: openProp,
    defaultOpen,
    disabled,
  })

  const openHubFacet = hubActions?.openFacet
  const closeHubFacet = hubActions?.closeFacet
  const requestOpenHub = useCallback(() => {
    if (!disabled) {
      openHubFacet?.(name)
    }
  }, [disabled, name, openHubFacet])

  const requestClose = useCallback(() => {
    if (isHubAdapted) {
      closeHubFacet?.()
      return
    }
    requestPopoverClose()
  }, [closeHubFacet, isHubAdapted, requestPopoverClose])

  const handlePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      onOpenChange?.(nextOpen, details)
      commitOpenState(nextOpen, details)
    },
    [commitOpenState, onOpenChange],
  )

  const shellMode: ResponsiveFacetedFilterShellMode<TBreakpoint> = isHubAdapted
    ? {
        kind: "hub-adapted",
        isFacetActive: !disabled && hubSnapshot.isFacetActive,
        HubFacetShell,
      }
    : { kind: "hub-bar" }

  return (
    <ResponsiveFacetedFilterCoreBridge<TItem, TBreakpoint>
      props={props}
      shellMode={shellMode}
      selectionMode={selectionMode}
      minSelection={minSelection}
      maxSelection={maxSelection}
      closeOnSelect={closeOnSelect}
      commitContext={hubSliceCommit}
      surface={hubSurface}
      edge={hubSnapshot.edge}
      isOpen={isOpen}
      internalPopoverActionsRef={internalPopoverActionsRef}
      requestOpenHub={requestOpenHub}
      requestClose={requestClose}
      handlePopoverOpenChange={handlePopoverOpenChange}
    />
  )
}

function StandaloneResponsiveFacetedFilter<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
>({
  props,
  isMissingHubName,
}: {
  readonly props: ResponsiveFacetedFilterProps<TItem, TBreakpoint>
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
    onDirtyDismissAttempt,
    disabled,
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

  const effectiveResponsive:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined =
    isMissingHubName ? undefined : responsive
  const rawResolvedSurface = useResponsiveSurface<
    "popover" | "drawer" | "sheet",
    TBreakpoint
  >(effectiveResponsive, "popover")
  const resolvedSurface = isMissingHubName
    ? LOCKED_POPOVER_SURFACE
    : rawResolvedSurface
  const edge: EdgeDirection | undefined =
    "edge" in resolvedSurface ? resolvedSurface.edge : undefined

  const { isOpen, internalPopoverActionsRef, requestClose, commitOpenState } =
    useResponsiveFacetedFilterPopoverState({
      open: openProp,
      defaultOpen,
      disabled,
    })

  const singleOnValueChange =
    props.selectionMode === "single" ? props.onValueChange : undefined
  const multipleOnValueChange =
    props.selectionMode === "single" ? undefined : props.onValueChange
  const singleOnCancel =
    props.selectionMode === "single" ? props.onCancel : undefined
  const multipleOnCancel =
    props.selectionMode === "single" ? undefined : props.onCancel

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

  const handleStandaloneCancel = useCallback(
    (draft: FacetValue, details?: SelectionCommitOpenChangeDetails) => {
      if (selectionMode === "single") {
        const normalized =
          typeof draft === "string" && draft.length > 0 ? draft : null
        singleOnCancel?.(normalized, details)
      } else {
        const normalized = Array.isArray(draft) ? [...draft] : []
        multipleOnCancel?.(normalized, details)
      }
    },
    [multipleOnCancel, selectionMode, singleOnCancel],
  )

  const standaloneCommit = useSelectionCommit<FacetValue>({
    value: props.value,
    defaultValue: props.defaultValue,
    resetValue: props.resetValue,
    isControlled: props.value !== undefined,
    open: isOpen,
    isOpenControlled: openProp !== undefined,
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
    onCancel: props.onCancel !== undefined ? handleStandaloneCancel : undefined,
    onDirtyDismissAttempt,
  })

  const { handleOpenChange: handleStandaloneOpenChange } = standaloneCommit

  const handlePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      handleStandaloneOpenChange(nextOpen, details, onOpenChange)
      commitOpenState(nextOpen, details)
    },
    [commitOpenState, handleStandaloneOpenChange, onOpenChange],
  )

  const shellMode: ResponsiveFacetedFilterShellMode<TBreakpoint> =
    isMissingHubName
      ? { kind: "standalone-locked" }
      : { kind: "standalone", responsive: effectiveResponsive }

  return (
    <ResponsiveFacetedFilterCoreBridge<TItem, TBreakpoint>
      props={props}
      shellMode={shellMode}
      selectionMode={selectionMode}
      minSelection={minSelection}
      maxSelection={maxSelection}
      closeOnSelect={closeOnSelect}
      commitContext={standaloneCommit.contextValue}
      surface={resolvedSurface.surface}
      edge={edge}
      isOpen={isOpen}
      internalPopoverActionsRef={internalPopoverActionsRef}
      requestClose={requestClose}
      handlePopoverOpenChange={handlePopoverOpenChange}
    />
  )
}

function extractResponsiveFacetedFilterConstraint(
  rawProps: Record<string, unknown>,
): ExtractedFilterSliceConstraint | null {
  const name = rawProps.name
  if (typeof name !== "string" || name.length === 0) {
    return null
  }
  const selectionMode: ResponsiveFacetedFilterSelectionMode =
    rawProps.selectionMode === "single" ? "single" : "multiple"
  const minSelection =
    typeof rawProps.minSelection === "number"
      ? rawProps.minSelection
      : undefined
  const maxSelection =
    selectionMode === "single"
      ? undefined
      : typeof rawProps.maxSelection === "number"
        ? rawProps.maxSelection
        : undefined
  const bounds = normalizeFacetSelectionBounds(
    selectionMode,
    minSelection,
    maxSelection,
  )
  const hasBounds =
    bounds.min > 0 || (selectionMode === "multiple" && bounds.max !== undefined)
  if (!hasBounds) {
    return null
  }
  return {
    name,
    signature: `${name}:${selectionMode}:${bounds.min}:${bounds.max ?? ""}`,
    constraint: {
      isValid: (candidate) =>
        isFacetValueValidForBounds(toFacetValuesArray(candidate), bounds),
      canClearEmpty: bounds.min === 0,
    },
  }
}

export function ResponsiveFacetedFilter<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
>(props: ResponsiveFacetedFilterProps<TItem, TBreakpoint>) {
  const hasHub = useHasResponsiveFiltersHub()

  if (hasHub && props.name !== undefined) {
    return (
      <HubResponsiveFacetedFilter<TItem, TBreakpoint>
        props={props}
        name={props.name}
      />
    )
  }

  return (
    <StandaloneResponsiveFacetedFilter<TItem, TBreakpoint>
      props={props}
      isMissingHubName={hasHub}
    />
  )
}

;(ResponsiveFacetedFilter as unknown as Record<symbol, unknown>)[
  FILTER_SLICE_CONSTRAINT_EXTRACTOR
] = extractResponsiveFacetedFilterConstraint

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
  "initialFocus" | "finalFocus"
> {
  readonly initialFocus?: ResponsivePopoverContentProps["initialFocus"]
  readonly finalFocus?: ResponsivePopoverContentProps["finalFocus"]
}

function HubAdaptedFacetedFilterContent({
  HubFacetShell,
  initialFocus,
  contentRef,
  contentClassName,
  contentInnerClassName,
  contentAriaLabel,
  contentAriaLabelledBy,
  contentProps,
  children,
}: {
  readonly HubFacetShell: HubFacetShellComponent
  readonly initialFocus?: HubInitialFocus | undefined
  readonly contentRef?: Ref<HTMLDivElement> | undefined
  readonly contentClassName?: string | undefined
  readonly contentInnerClassName?: string | undefined
  readonly contentAriaLabel?: string | undefined
  readonly contentAriaLabelledBy?: string | undefined
  readonly contentProps?:
    | Omit<
        HTMLAttributes<HTMLDivElement>,
        "children" | "className" | "aria-label" | "aria-labelledby"
      >
    | undefined
  readonly children: ReactNode
}) {
  const state = useFacetedFilterState()
  const selection = useFacetedFilterSelection()
  const actions = useFacetedFilterActions()
  const meta = useFacetedFilterMeta()
  const shell = useResponsiveFacetedFilterShell()

  const activeCount = selection.draftValues.length
  const summary =
    activeCount > 0 && activeCount <= 2
      ? selection.draftValues
          .map((val) => selection.resolveLabel(val))
          .join(", ")
      : undefined

  return (
    <HubFacetShell
      name={state.name ?? ""}
      title={state.title ?? state.name ?? "Filter"}
      icon={state.icon}
      activeCount={activeCount}
      summary={summary}
      disabled={state.disabled}
      canClear={selection.canClear && !state.disabled}
      onClear={actions.clear}
      initialFocusTargetRef={meta.getInitialFocusTarget}
      initialFocus={initialFocus}
      contentRef={contentRef}
      contentClassName={contentClassName}
      contentInnerClassName={contentInnerClassName}
      contentAriaLabel={contentAriaLabel}
      contentAriaLabelledBy={contentAriaLabelledBy}
      contentProps={contentProps}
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

export function ResponsiveFacetedFilterContent({
  align = "start",
  alignOffset,
  side = "bottom",
  sideOffset = 4,
  showCloseButton,
  closeIcon,
  initialFocus: initialFocusProp,
  finalFocus,
  className,
  innerClassName,
  style,
  render,
  ref,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: ResponsiveFacetedFilterContentProps) {
  const state = useFacetedFilterState()
  const hasTitle = useFacetedFilterHasTitle()
  const meta = useFacetedFilterMeta()
  const shell = useResponsiveFacetedFilterShell()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)
  const initialFocus = useTouchSafeInitialFocus(
    meta.getInitialFocusTarget,
    popupRef,
  )

  const resolvedShowCloseButton =
    state.surface === "drawer" || state.surface === "sheet"
      ? resolveOverlayShowCloseButton(showCloseButton, state.surface)
      : false

  const contentMeta = useMemo<ResponsiveFacetedFilterContentMetaValue>(
    () => ({ showCloseButton: resolvedShowCloseButton }),
    [resolvedShowCloseButton],
  )

  if (state.isHubAdapted && shell.HubFacetShell !== null) {
    const resolvedStyle: CSSProperties | undefined =
      typeof style === "function"
        ? style({ open: state.open, transitionStatus: undefined })
        : style
    const forwardedContentProps: Omit<
      HTMLAttributes<HTMLDivElement>,
      "children" | "className" | "aria-label" | "aria-labelledby"
    > = resolvedStyle !== undefined
      ? {
          ...(props as HTMLAttributes<HTMLDivElement>),
          style: resolvedStyle,
        }
      : (props as HTMLAttributes<HTMLDivElement>)

    return (
      <HubAdaptedFacetedFilterContent
        HubFacetShell={shell.HubFacetShell}
        initialFocus={initialFocusProp as HubInitialFocus | undefined}
        contentRef={ref}
        contentClassName={className}
        contentInnerClassName={innerClassName}
        contentAriaLabel={ariaLabelProp}
        contentAriaLabelledBy={ariaLabelledByProp}
        contentProps={forwardedContentProps}
      >
        {children}
      </HubAdaptedFacetedFilterContent>
    )
  }

  const contentAriaProps = resolveFacetContentAriaProps({
    ariaLabel: ariaLabelProp,
    ariaLabelledBy: ariaLabelledByProp,
    hasTitle,
    title: state.title,
    name: state.name,
  })

  return (
    <ResponsivePopoverContent
      ref={mergedPopupRef}
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      initialFocus={initialFocusProp ?? initialFocus}
      finalFocus={finalFocus}
      style={style}
      render={render}
      {...contentAriaProps}
      data-faceted-filter-part="content"
      className={cn(
        "gap-0 overflow-hidden p-0 data-[surface=popover]:w-64",
        className,
      )}
      innerClassName={innerClassName}
      {...props}
    >
      <ResponsiveFacetedFilterContentMetaContext value={contentMeta}>
        <ResponsivePickerFrame
          surface={state.pickerSurface}
          edge={shell.edge}
          data-slot="responsive-faceted-filter-frame"
          className={
            state.pickerSurface === "native"
              ? "max-h-[min(20rem,var(--available-height))]"
              : undefined
          }
        >
          <FacetedFilterComboboxEngine>{children}</FacetedFilterComboboxEngine>
        </ResponsivePickerFrame>
      </ResponsiveFacetedFilterContentMetaContext>
    </ResponsivePopoverContent>
  )
}

export type ResponsiveFacetedFilterHeaderProps = FacetedFilterHeaderProps
export const ResponsiveFacetedFilterHeader = FacetedFilterHeader

export type ResponsiveFacetedFilterTitleProps = FacetedFilterTitleProps
export const ResponsiveFacetedFilterTitle = FacetedFilterTitle

export type ResponsiveFacetedFilterDescriptionProps =
  FacetedFilterDescriptionProps
export const ResponsiveFacetedFilterDescription = FacetedFilterDescription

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

function ResponsiveFacetedFilterDefaultFooter() {
  const state = useFacetedFilterState()
  const { adapter } = useFacetedFilterMeta()
  const isHubMode = adapter.isHubMode === true

  return (
    <>
      {state.minSelection > 0 ? (
        state.isResetTargetValid ? (
          <FacetedFilterReset className="me-auto flex-none" />
        ) : null
      ) : (
        <FacetedFilterClear className="me-auto flex-none" />
      )}
      {!isHubMode ? <ResponsiveFacetedFilterApply /> : null}
    </>
  )
}

export function ResponsiveFacetedFilterFooter({
  visibility = "staged",
  className,
  children,
  ...props
}: ResponsiveFacetedFilterFooterProps) {
  const { adapter } = useFacetedFilterMeta()
  if (adapter.isHubMode === true && visibility === "staged") {
    return null
  }

  return (
    <SelectionCommitFooter
      data-slot="responsive-faceted-filter-footer"
      visibility={visibility}
      className={className}
      {...props}
    >
      {children ?? <ResponsiveFacetedFilterDefaultFooter />}
    </SelectionCommitFooter>
  )
}

/** Props for `<ResponsiveFacetedFilterApply>`. */
export type ResponsiveFacetedFilterApplyProps = SelectionCommitActionButtonProps

export function ResponsiveFacetedFilterApply(
  props: ResponsiveFacetedFilterApplyProps,
) {
  const { adapter } = useFacetedFilterMeta()
  if (adapter.isHubMode === true) {
    return null
  }

  return (
    <SelectionCommitApply
      data-slot="responsive-faceted-filter-apply"
      {...props}
    />
  )
}

/** Props for `<ResponsiveFacetedFilterCancel>`. */
export type ResponsiveFacetedFilterCancelProps =
  SelectionCommitActionButtonProps

export function ResponsiveFacetedFilterCancel(
  props: ResponsiveFacetedFilterCancelProps,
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
