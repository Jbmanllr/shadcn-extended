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
  type FacetedFilterRenderDescriptionProps,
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
  resolveOverlayShowCloseButton,
  resolveSheetSurfaceFallback,
  type OverlaySheetSurfaceAdapter,
  type OverlaySurfaceChangeEventDetails,
  type ResponsiveOverlayInputWithSheet,
  type ResponsiveOverlayInputWithoutSheet,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  SysthemePopover,
  SysthemePopoverClose,
  SysthemePopoverContent,
  SysthemePopoverDescription,
  SysthemePopoverHeader,
  SysthemePopoverTitle,
  SysthemePopoverTrigger,
  useSysthemePopoverSurface,
  type SysthemePopoverActions,
  type SysthemePopoverChangeEventDetails,
  type SysthemePopoverContentProps,
  type SysthemePopoverDrawerProps,
  type SysthemePopoverProps,
  type SysthemePopoverSheetProps,
} from "@/components/ui/systheme-popover"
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

export type SysthemeFacetedFilterSelectionMode = FacetedFilterSelectionMode

export interface SysthemeFacetedFilterActions extends SysthemePopoverActions {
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

function createFacetedFilterOpenDetails(): SysthemePopoverChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  const details: OverlaySurfaceChangeEventDetails = {
    reason: "none",
    event: new Event("close"),
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {},
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
  return details as unknown as SysthemePopoverChangeEventDetails
}

type FacetValue = readonly string[] | string | null

const LOCKED_POPOVER_RESPONSIVE = Object.freeze({
  base: "popover",
}) satisfies ResponsiveOverlayInputWithoutSheet<"popover">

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
  style,
  triggerProps,
  children,
}: FacetedFilterRenderTriggerProps): ReactNode {
  return (
    <SysthemePopoverTrigger
      data-faceted-filter-part="trigger"
      data-active={active ? "" : undefined}
      disabled={disabled}
      nativeButton={nativeButton}
      render={render}
      className={className}
      style={style}
      {...triggerProps}
    >
      {children}
    </SysthemePopoverTrigger>
  )
}

function SysthemeFacetedFilterHeaderPrimitive({
  className,
  ...props
}: FacetedFilterHeaderProps) {
  const contentMeta = use(SysthemeFacetedFilterContentMetaContext)
  return (
    <SysthemePopoverHeader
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
  return <SysthemeFacetedFilterHeaderPrimitive {...props} />
}

function renderResponsiveTitlePrimitive({
  titleRef,
  ...props
}: FacetedFilterRenderTitleProps): ReactNode {
  return (
    <SysthemePopoverTitle
      ref={titleRef}
      data-faceted-filter-part="title"
      {...props}
    />
  )
}

function renderResponsiveDescriptionPrimitive({
  descriptionRef,
  ...props
}: FacetedFilterRenderDescriptionProps): ReactNode {
  return (
    <SysthemePopoverDescription
      ref={descriptionRef}
      data-faceted-filter-part="description"
      {...props}
    />
  )
}

function renderResponsiveClosePrimitive(
  props: FacetedFilterCloseProps,
): ReactNode {
  return <SysthemePopoverClose data-faceted-filter-part="close" {...props} />
}

function renderNullClosePrimitive(): ReactNode {
  return null
}

interface SysthemeFacetedFilterShellContextValue {
  readonly edge: EdgeDirection | undefined
  readonly HubFacetShell: HubFacetShellComponent | null
}

const SysthemeFacetedFilterShellContext =
  createContext<SysthemeFacetedFilterShellContextValue | null>(null)

function useSysthemeFacetedFilterShell(): SysthemeFacetedFilterShellContextValue {
  const ctx = use(SysthemeFacetedFilterShellContext)
  if (ctx === null) {
    throw new Error(
      "SysthemeFacetedFilter shell sub-components must be used within <SysthemeFacetedFilter>.",
    )
  }
  return ctx
}

interface SysthemeFacetedFilterContentMetaValue {
  readonly showCloseButton: boolean
}

const DEFAULT_CONTENT_META: SysthemeFacetedFilterContentMetaValue =
  Object.freeze({ showCloseButton: false })

const SysthemeFacetedFilterContentMetaContext =
  createContext<SysthemeFacetedFilterContentMetaValue>(DEFAULT_CONTENT_META)

export interface SysthemeFacetedFilterBaseProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> extends FacetedFilterSharedProps<TItem> {
  /** Filter slice key when nested inside `<SysthemeFilters>`. */
  readonly name?: string | undefined
  /** Selection Commit policy (`"immediate" | "staged"` or per-Surface map). Defaults to `{ native: "immediate", drawer: "staged", sheet: "staged" }`. */
  readonly commitMode?: SelectionCommitInput | undefined
  /** Staged dismissal policy (`"discard" | "commit" | "prevent"`). Defaults to `"discard"`. */
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: SysthemePopoverChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<SysthemeFacetedFilterActions | null> | undefined
  readonly modal?: SysthemePopoverProps["modal"]
  readonly drawerProps?: SysthemePopoverDrawerProps | undefined
  /** Resets search query on close (default `true`; deferred to `onOpenChangeComplete(false)` on Drawer/Sheet). */
  readonly resetInputOnClose?: boolean | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
}

type SysthemeFacetedFilterOverlayProps<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
> = SysthemeFacetedFilterBaseProps<TItem> &
  SheetSurfaceOptInProps<
    "popover",
    OverlaySheetSurfaceAdapter,
    SysthemePopoverSheetProps,
    TBreakpoint
  >

interface SysthemeFacetedFilterMultipleExtra {
  readonly onCancel?:
    | ((draft: string[], details?: SelectionCommitOpenChangeDetails) => void)
    | undefined
  readonly closeOnSelect?: never
}

interface SysthemeFacetedFilterSingleExtra {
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
 * Props for `<SysthemeFacetedFilter>` in `"multiple"` selection mode (default).
 */
export type SysthemeFacetedFilterMultipleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
> = FacetedFilterMultipleModeProps<
  SysthemeFacetedFilterOverlayProps<TItem, TBreakpoint>,
  SysthemeFacetedFilterMultipleExtra
>

/**
 * Props for `<SysthemeFacetedFilter>` in `"single"` selection mode (`selectionMode="single"`).
 */
export type SysthemeFacetedFilterSingleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
> = FacetedFilterSingleModeProps<
  SysthemeFacetedFilterOverlayProps<TItem, TBreakpoint>,
  SysthemeFacetedFilterSingleExtra
>

export type SysthemeFacetedFilterProps<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
> = FacetedFilterModeProps<
  SysthemeFacetedFilterOverlayProps<TItem, TBreakpoint>,
  SysthemeFacetedFilterSingleExtra,
  SysthemeFacetedFilterMultipleExtra
>

type SysthemeFacetedFilterShellMode<TBreakpoint extends string = Breakpoint> =
  | {
      readonly kind: "standalone"
      readonly sheetSurface: undefined
      readonly responsive:
        ResponsiveOverlayInputWithoutSheet<"popover", TBreakpoint> | undefined
    }
  | {
      readonly kind: "standalone"
      readonly sheetSurface: OverlaySheetSurfaceAdapter
      readonly responsive:
        ResponsiveOverlayInputWithSheet<"popover", TBreakpoint> | undefined
      readonly sheetProps: SysthemePopoverSheetProps | undefined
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
 *   and composes `SysthemePopover` (`"popover" | "drawer" | "sheet"`),
 *   defaulting to `"immediate"` on `"popover"` and `"staged"` on Drawer/Sheet.
 * - Inside `<SysthemeFilters>`: subscribes to its own slice via
 *   `useResponsiveFilterSlice` / `useResponsiveFiltersSelector`,
 *   registers `minSelection`/`maxSelection` constraints via `registerSliceConstraint`,
 *   locks `responsive` to `"popover"` on `"bar"`, and delegates to `HubFacetShell`
 *   on Drawer/Sheet.
 */
interface SysthemeFacetedFilterCoreBridgeProps<
  TItem extends FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
> {
  readonly props: SysthemeFacetedFilterProps<TItem, TBreakpoint>
  readonly shellMode: SysthemeFacetedFilterShellMode<TBreakpoint>
  readonly selectionMode: SysthemeFacetedFilterSelectionMode
  readonly minSelection: number | undefined
  readonly maxSelection: number | undefined
  readonly closeOnSelect: boolean
  readonly commitContext: SelectionCommitContextValue<FacetValue>
  readonly surface: "popover" | "drawer" | "sheet" | "bar"
  readonly edge: EdgeDirection | undefined
  readonly isOpen: boolean
  readonly internalPopoverActionsRef: RefObject<SysthemePopoverActions | null>
  readonly onClearCommitted?: (() => void) | undefined
  readonly requestOpenHub?: (() => void) | undefined
  readonly requestClose: () => void
  readonly handlePopoverOpenChange: (
    nextOpen: boolean,
    details: SysthemePopoverChangeEventDetails,
  ) => void
}

function SysthemeFacetedFilterCoreBridge<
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
  onClearCommitted,
  requestOpenHub,
  requestClose,
  handlePopoverOpenChange,
}: SysthemeFacetedFilterCoreBridgeProps<TItem, TBreakpoint>) {
  const {
    responsive: _responsive,
    sheetSurface: _sheetSurface,
    commitMode: _commitMode,
    dismissPolicy: _dismissPolicy,
    open: _open,
    defaultOpen: _defaultOpen,
    onOpenChange: _onOpenChange,
    onOpenChangeComplete,
    actionsRef,
    modal,
    drawerProps,
    sheetProps: _sheetProps,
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
    (nextOpen: boolean, details: SysthemePopoverChangeEventDetails) => {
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
  const prevHubEffectiveOpenRef = useRef<boolean>(isHubAdapted && effectiveOpen)

  useEffect(() => {
    const wasHubOpen = prevHubEffectiveOpenRef.current
    const isHubNowOpen = isHubAdapted && effectiveOpen
    prevHubEffectiveOpenRef.current = isHubNowOpen
    if (wasHubOpen && !isHubNowOpen) {
      coreActionsRef.current?.resetInputOnClose()
    }
  }, [effectiveOpen, isHubAdapted])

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

  const bridgeActions = useMemo<SysthemeFacetedFilterActions>(
    () => ({
      open() {
        if (isDisabledRef.current) {
          return
        }
        if (isHubAdaptedRef.current) {
          requestOpenHubRef.current?.()
          return
        }
        const details = createFacetedFilterOpenDetails()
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

  const shellContextValue = useMemo<SysthemeFacetedFilterShellContextValue>(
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
  } as const

  let contentTree: ReactNode
  switch (shellMode.kind) {
    case "hub-adapted":
      contentTree = children
      break
    case "hub-bar":
    case "standalone-locked":
      contentTree = (
        <SysthemePopover
          responsive={LOCKED_POPOVER_RESPONSIVE}
          {...sharedPopoverProps}
        >
          {children}
        </SysthemePopover>
      )
      break
    case "standalone":
      contentTree =
        shellMode.sheetSurface !== undefined ? (
          <SysthemePopover<unknown, TBreakpoint>
            responsive={shellMode.responsive}
            sheetSurface={shellMode.sheetSurface}
            sheetProps={shellMode.sheetProps}
            {...sharedPopoverProps}
          >
            {children}
          </SysthemePopover>
        ) : (
          <SysthemePopover<unknown, TBreakpoint>
            responsive={shellMode.responsive}
            {...sharedPopoverProps}
          >
            {children}
          </SysthemePopover>
        )
      break
    default: {
      const _exhaustive: never = shellMode
      contentTree = _exhaustive
    }
  }

  return (
    <SelectionCommitProvider value={commitContext}>
      <SysthemeFacetedFilterShellContext value={shellContextValue}>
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
          onClearCommittedOverride={onClearCommitted}
          onResetOverride={commitReset}
          onRequestClose={requestClose}
          adapter={adapter}
          coreActionsRef={coreActionsRef}
        >
          {contentTree}
        </FacetedFilterCore>
      </SysthemeFacetedFilterShellContext>
    </SelectionCommitProvider>
  )
}

function useFacetedFilterSelectionModel<
  TItem extends FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
>(props: SysthemeFacetedFilterProps<TItem, TBreakpoint>) {
  const selectionMode: SysthemeFacetedFilterSelectionMode =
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
          `[systheme] SysthemeFacetedFilter: \`value\`/\`defaultValue\`/\`onValueChange\` was supplied on facet "${facetLabel}" inside a SysthemeFilters hub without hub-level state. Lift filter state to <SysthemeFilters value={...} onValueChange={...}> instead; per-facet state props are ignored inside a hub.`,
        )
      } else {
        warnDevOnce(
          warnedHubFacetKeys,
          `hub-conflict:${facetLabel}`,
          `[systheme] SysthemeFacetedFilter: \`value\`/\`defaultValue\`/\`onValueChange\` was supplied on facet "${facetLabel}" inside a SysthemeFilters hub. Per-facet state props are ignored because the enclosing hub owns filter state.`,
        )
      }
    }
    if (warnMissingName) {
      warnDevOnce(
        warnedHubFacetKeys,
        "hub-missing-name",
        "[systheme] SysthemeFacetedFilter: Missing `name` prop while nested inside a SysthemeFilters hub. Pass `name` matching a key of the hub filter record to bind slice state.",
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

function useSysthemeFacetedFilterPopoverState({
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

  const internalPopoverActionsRef = useRef<SysthemePopoverActions | null>(null)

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
    (nextOpen: boolean, details: SysthemePopoverChangeEventDetails) => {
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
  readonly props: SysthemeFacetedFilterProps<TItem, TBreakpoint>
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
  } = useSysthemeFacetedFilterPopoverState({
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
    (nextOpen: boolean, details: SysthemePopoverChangeEventDetails) => {
      onOpenChange?.(nextOpen, details)
      commitOpenState(nextOpen, details)
    },
    [commitOpenState, onOpenChange],
  )

  const clearHubCommittedFilter = hubActions?.clearCommittedFilter
  const clearHubFilter = hubActions?.clearFilter
  const latestHubClearRef = useRef({
    disabled: Boolean(disabled),
    minSelection: bounds.min,
    mode: hubSliceCommit.state.mode,
    isOpen: isHubAdapted ? hubSnapshot.isFacetActive : isOpen,
    committedValue: hubSliceCommit.state.committedValue,
    name,
    emptyValue,
    clearCommittedFilter: clearHubCommittedFilter,
    clearFilter: clearHubFilter,
  })
  useIsomorphicLayoutEffect(() => {
    latestHubClearRef.current = {
      disabled: Boolean(disabled),
      minSelection: bounds.min,
      mode: hubSliceCommit.state.mode,
      isOpen: isHubAdapted ? hubSnapshot.isFacetActive : isOpen,
      committedValue: hubSliceCommit.state.committedValue,
      name,
      emptyValue,
      clearCommittedFilter: clearHubCommittedFilter,
      clearFilter: clearHubFilter,
    }
  }, [
    bounds.min,
    clearHubCommittedFilter,
    clearHubFilter,
    disabled,
    emptyValue,
    hubSliceCommit.state.committedValue,
    hubSliceCommit.state.mode,
    hubSnapshot.isFacetActive,
    isHubAdapted,
    isOpen,
    name,
  ])

  const handleHubClearCommitted = useCallback(() => {
    const live = latestHubClearRef.current
    if (
      live.disabled ||
      live.minSelection > 0 ||
      isUnknownFacetValueEmpty(live.committedValue) ||
      (live.mode === "staged" && live.isOpen)
    ) {
      return
    }
    if (live.clearCommittedFilter !== undefined) {
      live.clearCommittedFilter(live.name, live.emptyValue)
      return
    }
    live.clearFilter?.(live.name, live.emptyValue)
  }, [])

  const shellMode: SysthemeFacetedFilterShellMode<TBreakpoint> = isHubAdapted
    ? {
        kind: "hub-adapted",
        isFacetActive: !disabled && hubSnapshot.isFacetActive,
        HubFacetShell,
      }
    : { kind: "hub-bar" }

  return (
    <SysthemeFacetedFilterCoreBridge<TItem, TBreakpoint>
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
      onClearCommitted={handleHubClearCommitted}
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
  readonly props: SysthemeFacetedFilterProps<TItem, TBreakpoint>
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
    bounds,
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

  const defaultEdge = useResponsiveDefaultEdge()
  const effectiveResponsive:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined =
    isMissingHubName ? undefined : responsive
  const rawResolvedSurface = useResponsiveSurface<
    "popover" | "drawer" | "sheet",
    TBreakpoint
  >(effectiveResponsive, "popover")
  const { resolved: fallbackResolved } = useMemo(
    () =>
      resolveSheetSurfaceFallback(rawResolvedSurface, {
        allowSheet: props.sheetSurface !== undefined,
        defaultDrawerEdge: defaultEdge.drawer,
      }),
    [defaultEdge.drawer, props.sheetSurface, rawResolvedSurface],
  )
  const resolvedSurface = isMissingHubName
    ? LOCKED_POPOVER_SURFACE
    : fallbackResolved
  const edge: EdgeDirection | undefined =
    "edge" in resolvedSurface ? resolvedSurface.edge : undefined

  const { isOpen, internalPopoverActionsRef, requestClose, commitOpenState } =
    useSysthemeFacetedFilterPopoverState({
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

  const {
    handleOpenChange: handleStandaloneOpenChange,
    setCommittedValue: setStandaloneCommittedValue,
    state: standaloneCommitState,
  } = standaloneCommit

  const latestStandaloneClearRef = useRef({
    disabled: Boolean(disabled),
    minSelection: bounds.min,
    mode: standaloneCommitState.mode,
    isOpen,
    committedValue: standaloneCommitState.committedValue,
    emptyValue,
    onValueChange: handleStandaloneValueChange,
    setCommittedValue: setStandaloneCommittedValue,
  })
  useIsomorphicLayoutEffect(() => {
    latestStandaloneClearRef.current = {
      disabled: Boolean(disabled),
      minSelection: bounds.min,
      mode: standaloneCommitState.mode,
      isOpen,
      committedValue: standaloneCommitState.committedValue,
      emptyValue,
      onValueChange: handleStandaloneValueChange,
      setCommittedValue: setStandaloneCommittedValue,
    }
  }, [
    bounds.min,
    disabled,
    emptyValue,
    handleStandaloneValueChange,
    isOpen,
    setStandaloneCommittedValue,
    standaloneCommitState.committedValue,
    standaloneCommitState.mode,
  ])

  const handleStandaloneClearCommitted = useCallback(() => {
    const live = latestStandaloneClearRef.current
    if (
      live.disabled ||
      live.minSelection > 0 ||
      isUnknownFacetValueEmpty(live.committedValue) ||
      (live.mode === "staged" && live.isOpen)
    ) {
      return
    }
    live.onValueChange(live.emptyValue)
    live.setCommittedValue(live.emptyValue)
  }, [])

  const handlePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: SysthemePopoverChangeEventDetails) => {
      handleStandaloneOpenChange(nextOpen, details, onOpenChange)
      commitOpenState(nextOpen, details)
    },
    [commitOpenState, handleStandaloneOpenChange, onOpenChange],
  )

  const shellMode: SysthemeFacetedFilterShellMode<TBreakpoint> =
    isMissingHubName
      ? { kind: "standalone-locked" }
      : props.sheetSurface !== undefined
        ? {
            kind: "standalone",
            sheetSurface: props.sheetSurface,
            responsive: props.responsive,
            sheetProps: props.sheetProps,
          }
        : {
            kind: "standalone",
            sheetSurface: undefined,
            responsive: props.responsive,
          }

  return (
    <SysthemeFacetedFilterCoreBridge<TItem, TBreakpoint>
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
      onClearCommitted={handleStandaloneClearCommitted}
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
  const selectionMode: SysthemeFacetedFilterSelectionMode =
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
    signature: JSON.stringify([
      name,
      selectionMode,
      bounds.min,
      bounds.max ?? null,
    ]),
    constraint: {
      isValid: (candidate) =>
        isFacetValueValidForBounds(toFacetValuesArray(candidate), bounds),
      canClearEmpty: bounds.min === 0,
    },
  }
}

export function SysthemeFacetedFilter<
  TItem extends FacetOption<string> = FacetOption<string>,
  TBreakpoint extends string = Breakpoint,
>(props: SysthemeFacetedFilterProps<TItem, TBreakpoint>) {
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

;(SysthemeFacetedFilter as unknown as Record<symbol, unknown>)[
  FILTER_SLICE_CONSTRAINT_EXTRACTOR
] = extractResponsiveFacetedFilterConstraint

export type SysthemeFacetedFilterTriggerProps = FacetedFilterTriggerProps
export const SysthemeFacetedFilterTrigger = FacetedFilterTrigger

export type SysthemeFacetedFilterTriggerGroupProps =
  FacetedFilterTriggerGroupProps
export const SysthemeFacetedFilterTriggerGroup = FacetedFilterTriggerGroup

export type SysthemeFacetedFilterTriggerClearProps =
  FacetedFilterTriggerClearProps
export const SysthemeFacetedFilterTriggerClear = FacetedFilterTriggerClear

export type SysthemeFacetedFilterTriggerBadgesProps =
  FacetedFilterTriggerBadgesProps
export const SysthemeFacetedFilterTriggerBadges = FacetedFilterTriggerBadges

export interface SysthemeFacetedFilterContentProps extends Omit<
  SysthemePopoverContentProps,
  "initialFocus" | "finalFocus"
> {
  readonly initialFocus?: SysthemePopoverContentProps["initialFocus"]
  readonly finalFocus?: SysthemePopoverContentProps["finalFocus"]
}

function HubAdaptedFacetedFilterContent({
  HubFacetShell,
  contentProps,
}: {
  readonly HubFacetShell: HubFacetShellComponent
  readonly contentProps: SysthemeFacetedFilterContentProps
}) {
  const {
    align: _align,
    alignOffset: _alignOffset,
    side: _side,
    sideOffset: _sideOffset,
    showCloseButton: _showCloseButton,
    closeIcon: _closeIcon,
    initialFocus,
    finalFocus: _finalFocus,
    className,
    innerClassName,
    style,
    render,
    ref,
    children,
    "aria-label": ariaLabelProp,
    "aria-labelledby": ariaLabelledByProp,
    ...restProps
  } = contentProps
  const state = useFacetedFilterState()
  const selection = useFacetedFilterSelection()
  const actions = useFacetedFilterActions()
  const meta = useFacetedFilterMeta()
  const shell = useSysthemeFacetedFilterShell()

  const resolvedStyle: CSSProperties | undefined =
    typeof style === "function"
      ? style({ open: state.open, transitionStatus: undefined })
      : style
  const forwardedContentProps: Omit<
    HTMLAttributes<HTMLDivElement>,
    "children" | "className" | "aria-label" | "aria-labelledby"
  > = resolvedStyle !== undefined
    ? { ...(restProps as HTMLAttributes<HTMLDivElement>), style: resolvedStyle }
    : (restProps as HTMLAttributes<HTMLDivElement>)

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
      initialFocus={initialFocus as HubInitialFocus | undefined}
      contentRef={ref}
      contentClassName={className}
      contentInnerClassName={innerClassName}
      contentAriaLabel={ariaLabelProp}
      contentAriaLabelledBy={ariaLabelledByProp}
      contentRender={render}
      contentProps={forwardedContentProps}
    >
      <ResponsivePickerFrame
        surface={state.pickerSurface}
        edge={shell.edge}
        data-slot="systheme-faceted-filter-frame"
      >
        <FacetedFilterComboboxEngine>{children}</FacetedFilterComboboxEngine>
      </ResponsivePickerFrame>
    </HubFacetShell>
  )
}

function StandaloneFacetedFilterContent({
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
}: SysthemeFacetedFilterContentProps) {
  const state = useFacetedFilterState()
  const hasTitle = useFacetedFilterHasTitle()
  const meta = useFacetedFilterMeta()
  const popoverSurface = useSysthemePopoverSurface()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)
  const initialFocus = useTouchSafeInitialFocus(
    meta.getInitialFocusTarget,
    popupRef,
  )

  const activeSurface = popoverSurface.surface
  const activePickerSurface: PickerSurfaceKind =
    normalizeSurfaceKind(activeSurface)
  const resolvedShowCloseButton =
    activeSurface === "drawer" || activeSurface === "sheet"
      ? resolveOverlayShowCloseButton(showCloseButton, activeSurface)
      : false

  const contentMeta = useMemo<SysthemeFacetedFilterContentMetaValue>(
    () => ({ showCloseButton: resolvedShowCloseButton }),
    [resolvedShowCloseButton],
  )

  const contentAriaProps = resolveFacetContentAriaProps({
    ariaLabel: ariaLabelProp,
    ariaLabelledBy: ariaLabelledByProp,
    hasTitle,
    title: state.title,
    name: state.name,
  })

  return (
    <SysthemePopoverContent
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
      <SysthemeFacetedFilterContentMetaContext value={contentMeta}>
        <ResponsivePickerFrame
          surface={activePickerSurface}
          edge={popoverSurface.edge}
          data-slot="systheme-faceted-filter-frame"
          className={
            activePickerSurface === "native"
              ? "max-h-[min(20rem,var(--available-height))]"
              : undefined
          }
        >
          <FacetedFilterComboboxEngine>{children}</FacetedFilterComboboxEngine>
        </ResponsivePickerFrame>
      </SysthemeFacetedFilterContentMetaContext>
    </SysthemePopoverContent>
  )
}

export function SysthemeFacetedFilterContent(
  props: SysthemeFacetedFilterContentProps,
) {
  const state = useFacetedFilterState()
  const shell = useSysthemeFacetedFilterShell()

  if (state.isHubAdapted && shell.HubFacetShell !== null) {
    return (
      <HubAdaptedFacetedFilterContent
        HubFacetShell={shell.HubFacetShell}
        contentProps={props}
      />
    )
  }

  return <StandaloneFacetedFilterContent {...props} />
}

export type SysthemeFacetedFilterHeaderProps = FacetedFilterHeaderProps
export const SysthemeFacetedFilterHeader = FacetedFilterHeader

export type SysthemeFacetedFilterTitleProps = FacetedFilterTitleProps
export const SysthemeFacetedFilterTitle = FacetedFilterTitle

export type SysthemeFacetedFilterDescriptionProps =
  FacetedFilterDescriptionProps
export const SysthemeFacetedFilterDescription = FacetedFilterDescription

export type SysthemeFacetedFilterInputProps = FacetedFilterInputProps
export const SysthemeFacetedFilterInput = FacetedFilterInput

export type SysthemeFacetedFilterViewportProps = FacetedFilterViewportProps
export const SysthemeFacetedFilterViewport = FacetedFilterViewport

export type SysthemeFacetedFilterListProps = FacetedFilterListProps
export const SysthemeFacetedFilterList = FacetedFilterList

export type SysthemeFacetedFilterItemProps = FacetedFilterItemProps
export const SysthemeFacetedFilterItem = FacetedFilterItem

export type SysthemeFacetedFilterGroupProps = FacetedFilterGroupProps
export const SysthemeFacetedFilterGroup = FacetedFilterGroup

export type SysthemeFacetedFilterGroupLabelProps = FacetedFilterGroupLabelProps
export const SysthemeFacetedFilterGroupLabel = FacetedFilterGroupLabel

export type SysthemeFacetedFilterCollectionProps = FacetedFilterCollectionProps
export const SysthemeFacetedFilterCollection = FacetedFilterCollection

export type SysthemeFacetedFilterSeparatorProps = FacetedFilterSeparatorProps
export const SysthemeFacetedFilterSeparator = FacetedFilterSeparator

export type SysthemeFacetedFilterEmptyContext = FacetedFilterEmptyContext
export type SysthemeFacetedFilterEmptyProps = FacetedFilterEmptyProps
export const SysthemeFacetedFilterEmpty = FacetedFilterEmpty

export type SysthemeFacetedFilterLoadingProps = FacetedFilterLoadingProps
export const SysthemeFacetedFilterLoading = FacetedFilterLoading

export type SysthemeFacetedFilterStatusProps = FacetedFilterStatusProps
export const SysthemeFacetedFilterStatus = FacetedFilterStatus

export type SysthemeFacetedFilterErrorProps = FacetedFilterErrorProps
export const SysthemeFacetedFilterError = FacetedFilterError

export type SysthemeFacetedFilterRetryProps = FacetedFilterRetryProps
export const SysthemeFacetedFilterRetry = FacetedFilterRetry

export type SysthemeFacetedFilterSelectAllProps = FacetedFilterSelectAllProps
export const SysthemeFacetedFilterSelectAll = FacetedFilterSelectAll

export type SysthemeFacetedFilterLoadMoreMode = FacetedFilterLoadMoreMode
export type SysthemeFacetedFilterLoadMoreProps = FacetedFilterLoadMoreProps
export const SysthemeFacetedFilterLoadMore = FacetedFilterLoadMore

export type SysthemeFacetedFilterClearProps = FacetedFilterClearProps
export const SysthemeFacetedFilterClear = FacetedFilterClear

export type SysthemeFacetedFilterResetProps = FacetedFilterResetProps
export const SysthemeFacetedFilterReset = FacetedFilterReset

export type SysthemeFacetedFilterFooterProps = SelectionCommitFooterProps

function SysthemeFacetedFilterDefaultFooter() {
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
      {!isHubMode ? <SysthemeFacetedFilterApply /> : null}
    </>
  )
}

export function SysthemeFacetedFilterFooter({
  visibility = "staged",
  className,
  children,
  ...props
}: SysthemeFacetedFilterFooterProps) {
  const { adapter } = useFacetedFilterMeta()
  if (adapter.isHubMode === true && visibility === "staged") {
    return null
  }

  return (
    <SelectionCommitFooter
      data-slot="systheme-faceted-filter-footer"
      visibility={visibility}
      className={className}
      {...props}
    >
      {children ?? <SysthemeFacetedFilterDefaultFooter />}
    </SelectionCommitFooter>
  )
}

/** Props for `<SysthemeFacetedFilterApply>`. */
export type SysthemeFacetedFilterApplyProps = SelectionCommitActionButtonProps

export function SysthemeFacetedFilterApply(
  props: SysthemeFacetedFilterApplyProps,
) {
  const { adapter } = useFacetedFilterMeta()
  if (adapter.isHubMode === true) {
    return null
  }

  return (
    <SelectionCommitApply
      data-slot="systheme-faceted-filter-apply"
      {...props}
    />
  )
}

/** Props for `<SysthemeFacetedFilterCancel>`. */
export type SysthemeFacetedFilterCancelProps = SelectionCommitActionButtonProps

export function SysthemeFacetedFilterCancel(
  props: SysthemeFacetedFilterCancelProps,
) {
  return (
    <SelectionCommitCancel
      data-slot="systheme-faceted-filter-cancel"
      {...props}
    />
  )
}

export type SysthemeFacetedFilterCloseProps = FacetedFilterCloseProps
export const SysthemeFacetedFilterClose = FacetedFilterClose
