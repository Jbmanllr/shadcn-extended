"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Combobox } from "@base-ui/react/combobox"
import { mergeProps } from "@base-ui/react/merge-props"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { PlusCircleIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  FacetedFilterComboboxEngine,
  FacetedFilterCore,
  useFacetedFilter,
  useFacetedFilterActions,
  useFacetedFilterBridge,
  useFacetedFilterHasTitle,
  useFacetedFilterMeta,
  useFacetedFilterQueryState,
  useFacetedFilterSelection,
  useFacetedFilterSelectionFlag,
  useFacetedFilterState,
  useFacetedFilterTitleId,
  type FacetedFilterActions,
  type FacetedFilterCoreActions,
  type FacetedFilterOpenChangeDetails,
  type FacetedFilterRenderAdapter,
  type FacetedFilterSharedProps,
} from "@/components/ui/faceted-filter-core"
import {
  FacetedFilterClear,
  FacetedFilterCollection,
  FacetedFilterEmpty,
  FacetedFilterError,
  FacetedFilterFooter,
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
  FacetedFilterViewport,
  type FacetedFilterClearProps,
  type FacetedFilterCollectionProps,
  type FacetedFilterEmptyContext,
  type FacetedFilterEmptyProps,
  type FacetedFilterErrorProps,
  type FacetedFilterFooterProps,
  type FacetedFilterGroupLabelProps,
  type FacetedFilterGroupProps,
  type FacetedFilterInputProps,
  type FacetedFilterItemProps,
  type FacetedFilterListProps,
  type FacetedFilterLoadMoreMode,
  type FacetedFilterLoadMoreProps,
  type FacetedFilterLoadingProps,
  type FacetedFilterResetProps,
  type FacetedFilterRetryProps,
  type FacetedFilterSelectAllProps,
  type FacetedFilterSeparatorProps,
  type FacetedFilterStatusProps,
  type FacetedFilterViewportProps,
} from "@/components/ui/faceted-filter-parts"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import {
  extractFacetLeafItems,
  findCyclicTypeaheadMatchIndex,
  resolveFacetContentAriaProps,
  scheduleFacetSyncFrames,
  type FacetedFilterContextValue,
  type FacetedFilterPublicActions,
  type FacetedFilterPublicMeta,
  type FacetedFilterPublicState,
  type FacetedFilterSelectedOrder,
  type FacetedFilterSelectionLimitEvent,
  type FacetedFilterSelectionLimitReason,
  type FacetedFilterSelectionMode,
  type FacetedFilterSurfaceKind,
  type FacetedFilterVirtualScrollAlign,
} from "@/lib/faceted-filter-helpers"
import {
  useIsomorphicLayoutEffect,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import {
  createFacetItems,
  flattenFacetVirtualRows,
  groupFacetOptions,
  isFacetItemCollection,
  isGroupedFacetItems,
  mergeFacetPages,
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
  type FlatFacetItemCollection,
  type GroupFacetOptionsConfig,
  type GroupedFacetItemCollection,
  type RawFacetGroup,
} from "@/lib/facet-items"

export {
  FacetedFilterClear,
  FacetedFilterCollection,
  FacetedFilterEmpty,
  FacetedFilterError,
  FacetedFilterFooter,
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
  FacetedFilterViewport,
  createFacetItems,
  flattenFacetVirtualRows,
  groupFacetOptions,
  isFacetItemCollection,
  isGroupedFacetItems,
  mergeFacetPages,
  useFacetedFilter,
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
  type FacetedFilterActions,
  type FacetedFilterClearProps,
  type FacetedFilterCollectionProps,
  type FacetedFilterContextValue,
  type FacetedFilterEmptyContext,
  type FacetedFilterEmptyProps,
  type FacetedFilterErrorProps,
  type FacetedFilterFooterProps,
  type FacetedFilterGroupLabelProps,
  type FacetedFilterGroupProps,
  type FacetedFilterInputProps,
  type FacetedFilterItemProps,
  type FacetedFilterListProps,
  type FacetedFilterLoadMoreMode,
  type FacetedFilterLoadMoreProps,
  type FacetedFilterLoadingProps,
  type FacetedFilterOpenChangeDetails,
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
  type FacetedFilterSurfaceKind,
  type FacetedFilterViewportProps,
  type FacetedFilterVirtualScrollAlign,
  type FlatFacetItemCollection,
  type GroupFacetOptionsConfig,
  type GroupedFacetItemCollection,
  type RawFacetGroup,
}

const PLUS_CIRCLE_ICON = (
  <PlusCircleIcon aria-hidden="true" data-icon="inline-start" />
)
const CLEAR_ICON = <XIcon aria-hidden="true" />
const selectCanClearCommitted = (snapshot: {
  readonly canClearCommitted: boolean
}) => snapshot.canClearCommitted
const selectHasCommittedSelection = (snapshot: {
  readonly committedValues: readonly string[]
}) => snapshot.committedValues.length > 0

type ButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

export type FacetedFilterMultipleModeProps<
  TBase,
  TMultipleExtra = object,
> = TBase & {
  readonly selectionMode?: "multiple" | undefined
  readonly value?: readonly string[] | undefined
  readonly defaultValue?: readonly string[] | undefined
  readonly resetValue?: readonly string[] | undefined
  readonly onValueChange?: ((value: string[]) => void) | undefined
  readonly minSelection?: number | undefined
  readonly maxSelection?: number | undefined
} & TMultipleExtra

export type FacetedFilterSingleModeProps<
  TBase,
  TSingleExtra = object,
> = TBase & {
  readonly selectionMode: "single"
  readonly value?: string | null | undefined
  readonly defaultValue?: string | null | undefined
  readonly resetValue?: string | null | undefined
  readonly onValueChange?: ((value: string | null) => void) | undefined
  readonly minSelection?: 0 | 1 | undefined
  readonly maxSelection?: never
} & TSingleExtra

export type FacetedFilterModeProps<
  TBase,
  TSingleExtra = object,
  TMultipleExtra = object,
> =
  | FacetedFilterMultipleModeProps<TBase, TMultipleExtra>
  | FacetedFilterSingleModeProps<TBase, TSingleExtra>

export interface FacetedFilterOverlayProps {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, details: FacetedFilterOpenChangeDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<FacetedFilterActions | null> | undefined
  readonly modal?: PopoverPrimitive.Root.Props["modal"]
  /** Resets input value on overlay close (default `true`, emitting `reason: "close-reset"`). */
  readonly resetInputOnClose?: boolean | undefined
}

interface FacetedFilterPopoverMultipleExtra {
  readonly closeOnSelect?: never
}

interface FacetedFilterPopoverSingleExtra {
  /** Automatically close popover after single-mode selection (default `true`). */
  readonly closeOnSelect?: boolean | undefined
}

type FacetedFilterPopoverBaseProps<TItem extends FacetOption<string>> =
  FacetedFilterSharedProps<TItem> & FacetedFilterOverlayProps

/** Props for `<FacetedFilter>` in `"multiple"` selection mode (default). */
export type FacetedFilterMultipleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> = FacetedFilterMultipleModeProps<
  FacetedFilterPopoverBaseProps<TItem>,
  FacetedFilterPopoverMultipleExtra
>

/** Props for `<FacetedFilter>` in `"single"` selection mode (`selectionMode="single"`). */
export type FacetedFilterSingleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> = FacetedFilterSingleModeProps<
  FacetedFilterPopoverBaseProps<TItem>,
  FacetedFilterPopoverSingleExtra
>

export type FacetedFilterProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> = FacetedFilterModeProps<
  FacetedFilterPopoverBaseProps<TItem>,
  FacetedFilterPopoverSingleExtra,
  FacetedFilterPopoverMultipleExtra
>

interface FacetedFilterDisallowedOverlayProps {
  readonly open?: never
  readonly defaultOpen?: never
  readonly onOpenChange?: never
  readonly onOpenChangeComplete?: never
  readonly actionsRef?: never
  readonly modal?: never
  readonly resetInputOnClose?: never
  readonly closeOnSelect?: never
}

export interface FacetedFilterInlineContainerProps {
  readonly id?: string | undefined
  readonly className?: string | undefined
  readonly "aria-label"?: string | undefined
  readonly "aria-labelledby"?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

type FacetedFilterInlineBaseProps<TItem extends FacetOption<string>> =
  FacetedFilterSharedProps<TItem> &
    FacetedFilterInlineContainerProps &
    FacetedFilterDisallowedOverlayProps

/** Props for `<FacetedFilterInline>` in `"multiple"` selection mode (default). */
export type FacetedFilterInlineMultipleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> = FacetedFilterMultipleModeProps<FacetedFilterInlineBaseProps<TItem>>

/** Props for `<FacetedFilterInline>` in `"single"` selection mode (`selectionMode="single"`). */
export type FacetedFilterInlineSingleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> = FacetedFilterSingleModeProps<FacetedFilterInlineBaseProps<TItem>>

export type FacetedFilterInlineProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> = FacetedFilterModeProps<FacetedFilterInlineBaseProps<TItem>>

type FacetedFilterModeChangeProps =
  | {
      readonly selectionMode: "single"
      readonly onValueChange?: ((value: string | null) => void) | undefined
    }
  | {
      readonly selectionMode?: "multiple" | undefined
      readonly onValueChange?: ((value: string[]) => void) | undefined
    }

function useFacetedFilterModeValueChange(props: FacetedFilterModeChangeProps) {
  const selectionMode: FacetedFilterSelectionMode =
    props.selectionMode ?? "multiple"
  const singleOnValueChange =
    props.selectionMode === "single" ? props.onValueChange : undefined
  const multipleOnValueChange =
    props.selectionMode === "single" ? undefined : props.onValueChange

  return useCallback(
    (nextValues: string[]) => {
      if (selectionMode === "single") {
        singleOnValueChange?.(nextValues[0] ?? null)
      } else {
        multipleOnValueChange?.(nextValues)
      }
    },
    [multipleOnValueChange, selectionMode, singleOnValueChange],
  )
}

const POPOVER_RENDER_ADAPTER: FacetedFilterRenderAdapter = Object.freeze({
  surface: "popover",
  pickerSurface: "native",
})

const INLINE_RENDER_ADAPTER: FacetedFilterRenderAdapter = Object.freeze({
  surface: "inline",
  pickerSurface: "native",
})

function isImeDismissEvent(event: unknown): boolean {
  if (event === null || typeof event !== "object") {
    return false
  }
  return (
    ("isComposing" in event && event.isComposing === true) ||
    ("keyCode" in event && event.keyCode === 229)
  )
}

/**
 * Standalone, non-responsive Popover faceted filter built on host `Popover`
 * and `<Combobox.Root multiple inline open>` with zero responsive/Drawer/Sheet/
 * SelectionCommit dependencies.
 */
export function FacetedFilter<
  TItem extends FacetOption<string> = FacetOption<string>,
>(props: FacetedFilterProps<TItem>) {
  const {
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    onOpenChangeComplete,
    actionsRef,
    modal,
    resetInputOnClose = true,
    selectionMode: selectionModeProp,
    onValueChange: _onValueChange,
    maxSelection: maxSelectionProp,
    closeOnSelect: closeOnSelectProp,
    children,
    ...sharedCoreProps
  } = props

  const selectionMode: FacetedFilterSelectionMode =
    selectionModeProp ?? "multiple"

  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isOpen = isOpenControlled ? openProp : uncontrolledOpen

  const internalActionsRef = useRef<FacetedFilterActions | null>(null)
  const effectiveActionsRef = actionsRef ?? internalActionsRef
  const effectiveActionsRefHolder = useRef(effectiveActionsRef)
  const coreActionsRef = useRef<FacetedFilterCoreActions | null>(null)
  const isOpenRef = useRef(isOpen)

  useIsomorphicLayoutEffect(() => {
    effectiveActionsRefHolder.current = effectiveActionsRef
  }, [effectiveActionsRef])

  useIsomorphicLayoutEffect(() => {
    isOpenRef.current = isOpen
  }, [isOpen])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, details: FacetedFilterOpenChangeDetails) => {
      if (
        !nextOpen &&
        details.reason === "escape-key" &&
        isImeDismissEvent(details.event)
      ) {
        details.cancel()
        return
      }
      onOpenChange?.(nextOpen, details)
      if (details.isCanceled) {
        return
      }
      if (!isOpenControlled) {
        setUncontrolledOpen(nextOpen)
        if (!nextOpen) {
          coreActionsRef.current?.resetInputOnClose()
        }
      }
    },
    [isOpenControlled, onOpenChange],
  )

  const handleOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && !isOpenRef.current) {
        coreActionsRef.current?.resetInputOnClose()
      }
      onOpenChangeComplete?.(nextOpen)
    },
    [onOpenChangeComplete],
  )

  const handleRequestClose = useCallback(() => {
    const activeActions = effectiveActionsRefHolder.current.current
    if (activeActions !== null) {
      activeActions.close()
      return
    }
    if (!isOpenControlled) {
      setUncontrolledOpen(false)
      coreActionsRef.current?.resetInputOnClose()
    }
  }, [isOpenControlled])

  const handleCoreValueChange = useFacetedFilterModeValueChange(props)

  return (
    <FacetedFilterCore<TItem>
      {...sharedCoreProps}
      selectionMode={selectionMode}
      onValueChange={handleCoreValueChange}
      maxSelection={selectionMode === "single" ? undefined : maxSelectionProp}
      closeOnSelect={
        selectionMode === "single" ? (closeOnSelectProp ?? true) : false
      }
      resetInputOnClose={resetInputOnClose}
      open={isOpen}
      commitMode="immediate"
      onRequestClose={handleRequestClose}
      adapter={POPOVER_RENDER_ADAPTER}
      coreActionsRef={coreActionsRef}
    >
      <Popover
        open={isOpen}
        onOpenChange={handleOpenChange}
        onOpenChangeComplete={handleOpenChangeComplete}
        actionsRef={effectiveActionsRef}
        modal={modal}
      >
        {children}
      </Popover>
    </FacetedFilterCore>
  )
}

function FacetedFilterInlinePanel({
  id,
  className,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ref,
  children,
}: FacetedFilterInlineContainerProps & { readonly children?: ReactNode }) {
  const state = useFacetedFilterState()
  const titleId = useFacetedFilterTitleId()
  const panelAriaProps = resolveFacetContentAriaProps({
    ariaLabel: ariaLabelProp,
    ariaLabelledBy: ariaLabelledByProp ?? titleId ?? undefined,
    hasTitle: false,
    title: state.title,
    name: undefined,
  })

  return (
    <div
      ref={ref}
      id={id}
      role="region"
      data-slot="faceted-filter-inline"
      {...panelAriaProps}
      className={cn(
        "flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-popover text-sm text-popover-foreground",
        className,
      )}
    >
      <FacetedFilterComboboxEngine>{children}</FacetedFilterComboboxEngine>
    </div>
  )
}

/**
 * Always-visible embedded faceted filter panel with zero Popover or overlay
 * wrapper, sharing the exact same `<Combobox.Root multiple inline open>` engine
 * and sub-components as `<FacetedFilter>`.
 */
export function FacetedFilterInline<
  TItem extends FacetOption<string> = FacetOption<string>,
>(props: FacetedFilterInlineProps<TItem>) {
  const {
    id,
    className,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    ref,
    selectionMode: selectionModeProp,
    onValueChange: _onValueChange,
    maxSelection: maxSelectionProp,
    open: _open,
    defaultOpen: _defaultOpen,
    onOpenChange: _onOpenChange,
    onOpenChangeComplete: _onOpenChangeComplete,
    actionsRef: _actionsRef,
    modal: _modal,
    resetInputOnClose: _resetInputOnClose,
    closeOnSelect: _closeOnSelect,
    children,
    ...sharedCoreProps
  } = props

  const selectionMode: FacetedFilterSelectionMode =
    selectionModeProp ?? "multiple"

  const handleCoreValueChange = useFacetedFilterModeValueChange(props)

  return (
    <FacetedFilterCore<TItem>
      {...sharedCoreProps}
      selectionMode={selectionMode}
      onValueChange={handleCoreValueChange}
      maxSelection={selectionMode === "single" ? undefined : maxSelectionProp}
      closeOnSelect={false}
      resetInputOnClose={false}
      open
      commitMode="immediate"
      adapter={INLINE_RENDER_ADAPTER}
    >
      <FacetedFilterInlinePanel
        id={id}
        className={className}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        ref={ref}
      >
        {children}
      </FacetedFilterInlinePanel>
    </FacetedFilterCore>
  )
}

export interface FacetedFilterTriggerGroupProps extends ComponentProps<"div"> {
  readonly className?: string | undefined
}

/**
 * Sibling split-button wrapper joining `<FacetedFilterTrigger>` and
 * `<FacetedFilterTriggerClear>` without nesting interactive buttons.
 */
export function FacetedFilterTriggerGroup({
  className,
  ...props
}: FacetedFilterTriggerGroupProps) {
  const meta = useFacetedFilterMeta()
  if (meta.adapter.isHubAdapted) {
    return null
  }
  return (
    <div
      data-slot="faceted-filter-trigger-group"
      className={cn(
        "inline-flex items-center [&>[data-faceted-filter-part=trigger]:has(+[data-slot=faceted-filter-trigger-clear])]:rounded-e-none [&>[data-faceted-filter-part=trigger]:has(+[data-slot=faceted-filter-trigger-clear])]:border-e-0",
        className,
      )}
      {...props}
    />
  )
}

export interface FacetedFilterTriggerClearProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  readonly className?: string | undefined
}

/**
 * Sibling quick-clear button for split-button trigger composition. Derives
 * visibility from committed selection state (`committedValues.length > 0 &&
 * minSelection === 0 && !state.disabled`), locks while a non-modal staged
 * overlay is open, commits clear directly when closed on staged surfaces, and
 * maintains `>= 24x24px` fine and `>= 44x44px` coarse touch targets.
 */
export function FacetedFilterTriggerClear({
  variant = "outline",
  size = "icon-sm",
  disabled: disabledProp,
  "aria-label": ariaLabelProp,
  onClick,
  className,
  children,
  ...props
}: FacetedFilterTriggerClearProps) {
  const state = useFacetedFilterState()
  const canClearCommitted = useFacetedFilterSelectionFlag(
    selectCanClearCommitted,
  )
  const actions = useFacetedFilterActions()

  if (!canClearCommitted || state.disabled || state.isHubAdapted) {
    return null
  }

  const isStagedOpenLocked = state.commitMode === "staged" && state.open
  const resolvedDisabled = Boolean(disabledProp) || isStagedOpenLocked

  const facetLabel =
    typeof state.title === "string" && state.title.length > 0
      ? state.title
      : (state.name ?? "filter")
  const resolvedAriaLabel =
    ariaLabelProp ?? (children == null ? `Clear ${facetLabel}` : undefined)

  const handleClick = (event: ButtonClickEvent) => {
    onClick?.(event)
    if (event.defaultPrevented || resolvedDisabled) {
      return
    }
    const wasFocused = document.activeElement === event.currentTarget
    const groupEl = event.currentTarget.closest(
      '[data-slot="faceted-filter-trigger-group"]',
    )
    actions.clearCommitted()
    if (wasFocused && groupEl !== null) {
      const siblingTrigger = groupEl.querySelector<HTMLElement>(
        '[data-faceted-filter-part="trigger"]',
      )
      if (siblingTrigger !== null && siblingTrigger.isConnected) {
        siblingTrigger.focus()
      }
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={resolvedDisabled}
      data-slot="faceted-filter-trigger-clear"
      aria-label={resolvedAriaLabel}
      onClick={handleClick}
      className={cn(
        "relative rounded-s-none border-dashed any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-y-2.5 any-pointer-coarse:after:start-0 any-pointer-coarse:after:min-h-11 any-pointer-coarse:after:min-w-11",
        className,
      )}
      {...props}
    >
      {children ?? CLEAR_ICON}
    </Button>
  )
}

export interface FacetedFilterTriggerBadgesProps {
  /** Maximum individual badges rendered at `>= lg` before collapsing to `formatCount`. Defaults to `2`. */
  readonly maxBadges?: number | undefined
  /** Localizable count formatter used for `< lg` SR text and `> maxBadges` overflow badge. */
  readonly formatCount?: ((count: number) => ReactNode) | undefined
  /** Whether to render a vertical separator before the badges. Defaults to `true`. */
  readonly showSeparator?: boolean | undefined
  readonly className?: string | undefined
}

/**
 * Reusable O(1) active selection badge renderer for both default and custom
 * triggers. Reads `state.committedValues` so staged overlays never flicker
 * before commit.
 */
export function FacetedFilterTriggerBadges({
  maxBadges = 2,
  formatCount,
  showSeparator = true,
  className,
}: FacetedFilterTriggerBadgesProps) {
  const state = useFacetedFilterState()
  const selection = useFacetedFilterSelection()
  const committed = selection.committedValues
  const count = committed.length

  if (count === 0) {
    return null
  }

  const formattedCount = formatCount ? formatCount(count) : `${count} selected`

  if (state.selectionMode === "single") {
    const singleValue = committed[0]
    if (singleValue === undefined) {
      return null
    }
    return (
      <>
        {showSeparator ? (
          <Separator
            orientation="vertical"
            className="mx-1 h-4 data-vertical:self-center"
          />
        ) : null}
        <span
          data-slot="faceted-filter-trigger-badges"
          className={cn("inline-flex items-center gap-1", className)}
        >
          <Badge variant="secondary">
            {selection.resolveLabel(singleValue)}
          </Badge>
        </span>
      </>
    )
  }

  return (
    <>
      {showSeparator ? (
        <Separator
          orientation="vertical"
          className="mx-1 h-4 data-vertical:self-center"
        />
      ) : null}
      <Badge
        variant="secondary"
        data-faceted-filter-part="count-mobile"
        className="tabular-nums lg:hidden"
      >
        <span aria-hidden="true">{count}</span>
        <span className="sr-only">{formattedCount}</span>
      </Badge>
      <span
        data-slot="faceted-filter-trigger-badges"
        className={cn("hidden items-center gap-1 lg:inline-flex", className)}
      >
        {count > maxBadges ? (
          <Badge variant="secondary">{formattedCount}</Badge>
        ) : (
          committed.map((val) => (
            <Badge key={val} variant="secondary">
              {selection.resolveLabel(val)}
            </Badge>
          ))
        )}
      </span>
    </>
  )
}

export interface FacetedFilterTriggerProps extends Omit<
  ComponentProps<typeof Button>,
  "className" | "render" | "nativeButton"
> {
  /** Maximum individual value badges rendered before collapsing into a count badge. Defaults to `2`. */
  readonly maxBadges?: number | undefined
  /** Localizable formatter for the collapsed count badge and `< lg` SR label. */
  readonly formatCount?: ((count: number) => ReactNode) | undefined
  /** Base UI `render` prop for custom trigger composition (replaces default dashed `<Button>`). */
  readonly render?: PopoverPrimitive.Trigger.Props["render"]
  /** Base UI `nativeButton` prop when passing a non-button element to `render`. */
  readonly nativeButton?: boolean | undefined
  readonly className?: string | undefined
}

export function FacetedFilterTrigger({
  variant = "outline",
  size = "sm",
  maxBadges = 2,
  formatCount,
  disabled: disabledProp,
  render,
  nativeButton,
  className,
  style,
  children,
  ...props
}: FacetedFilterTriggerProps) {
  const state = useFacetedFilterState()
  const isActive = useFacetedFilterSelectionFlag(selectHasCommittedSelection)
  const meta = useFacetedFilterMeta()

  if (state.isHubAdapted) {
    return null
  }

  const resolvedDisabled = Boolean(disabledProp) || state.disabled

  const defaultContent = (
    <>
      {state.icon ? (
        <span
          aria-hidden="true"
          data-icon="inline-start"
          className="inline-flex shrink-0 items-center"
        >
          {state.icon}
        </span>
      ) : (
        PLUS_CIRCLE_ICON
      )}
      <span>{state.title ?? state.name ?? "Filter"}</span>
      <FacetedFilterTriggerBadges
        maxBadges={maxBadges}
        formatCount={formatCount}
      />
    </>
  )

  const hasCustomRender = render !== undefined

  const resolvedRender = render ?? (
    <Button
      variant={variant}
      size={size}
      disabled={resolvedDisabled}
      style={style}
      className={cn(
        "relative border-dashed any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-y-2 any-pointer-coarse:after:inset-x-0",
        className,
      )}
      {...props}
    />
  )

  const customTriggerProps = hasCustomRender ? props : undefined

  if (meta.adapter.renderTriggerPrimitive !== undefined) {
    return meta.adapter.renderTriggerPrimitive({
      disabled: resolvedDisabled,
      active: isActive,
      render: resolvedRender,
      nativeButton,
      ...(hasCustomRender
        ? {
            className,
            style,
            triggerProps: customTriggerProps,
          }
        : {}),
      children: children ?? defaultContent,
    })
  }

  return (
    <PopoverTrigger
      data-faceted-filter-part="trigger"
      data-active={isActive ? "" : undefined}
      disabled={resolvedDisabled}
      nativeButton={nativeButton}
      render={resolvedRender}
      className={hasCustomRender ? className : undefined}
      style={hasCustomRender ? style : undefined}
      {...customTriggerProps}
    >
      {children ?? defaultContent}
    </PopoverTrigger>
  )
}

export interface FacetedFilterContentProps extends Omit<
  ComponentProps<typeof PopoverContent>,
  "className"
> {
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export function FacetedFilterContent({
  align = "start",
  side = "bottom",
  sideOffset = 4,
  initialFocus: initialFocusProp,
  className,
  children,
  ref,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  ...props
}: FacetedFilterContentProps) {
  const state = useFacetedFilterState()
  const hasTitle = useFacetedFilterHasTitle()
  const meta = useFacetedFilterMeta()

  const defaultInitialFocus = useCallback(
    () => meta.getInitialFocusTarget() ?? true,
    [meta],
  )

  const contentAriaProps = resolveFacetContentAriaProps({
    ariaLabel: ariaLabelProp,
    ariaLabelledBy: ariaLabelledByProp,
    hasTitle,
    title: state.title,
    name: state.name,
  })

  return (
    <PopoverContent
      ref={ref}
      align={align}
      side={side}
      sideOffset={sideOffset}
      initialFocus={initialFocusProp ?? defaultInitialFocus}
      {...contentAriaProps}
      data-faceted-filter-part="content"
      className={cn(
        "flex max-h-[min(20rem,var(--available-height))] w-64 flex-col gap-0 overflow-hidden p-0",
        className,
      )}
      {...props}
    >
      <FacetedFilterComboboxEngine>{children}</FacetedFilterComboboxEngine>
    </PopoverContent>
  )
}

export type FacetedFilterHeaderProps = ComponentProps<"div">

export function FacetedFilterHeader({
  className,
  ...props
}: FacetedFilterHeaderProps) {
  const meta = useFacetedFilterMeta()
  if (meta.adapter.isHubAdapted) {
    return null
  }
  if (meta.adapter.renderHeaderPrimitive !== undefined) {
    return meta.adapter.renderHeaderPrimitive({ className, ...props })
  }
  if (meta.adapter.surface === "inline") {
    return (
      <div
        data-slot="faceted-filter-header"
        data-faceted-filter-part="header"
        className={cn(
          "flex shrink-0 flex-col gap-0.5 px-3 pt-3 pb-1 text-sm",
          className,
        )}
        {...props}
      />
    )
  }
  return (
    <PopoverHeader
      data-faceted-filter-part="header"
      className={cn("shrink-0 px-3 pt-3 pb-1", className)}
      {...props}
    />
  )
}

const EMPTY_INLINE_TEXT_STATE: Record<string, never> = Object.freeze({})

export type FacetedFilterTitleProps = PopoverPrimitive.Title.Props

function resolveEmptyPopoverTextClassName<TState extends object>(
  className: string | ((state: TState) => string | undefined) | undefined,
): string | undefined {
  return typeof className === "function"
    ? className(EMPTY_INLINE_TEXT_STATE as TState)
    : className
}

function FacetedFilterInlineTitle({
  id,
  className,
  style,
  render,
  ref,
  ...props
}: FacetedFilterTitleProps & { readonly id: string }) {
  const resolvedClassName = resolveEmptyPopoverTextClassName(className)
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_INLINE_TEXT_STATE) : style

  return useRender({
    defaultTagName: "h2",
    render,
    ref,
    state: EMPTY_INLINE_TEXT_STATE,
    props: {
      "data-slot": "faceted-filter-title",
      "data-faceted-filter-part": "title",
      ...mergeProps<"h2">(
        {
          id,
          className: cn("font-medium", resolvedClassName),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        },
        props,
      ),
    },
  })
}

export function FacetedFilterTitle({
  id: idProp,
  className,
  render,
  ref,
  ...props
}: FacetedFilterTitleProps) {
  const meta = useFacetedFilterMeta()
  const { registerTitle } = useFacetedFilterActions()
  const isHubAdapted = meta.adapter.isHubAdapted ?? false
  const isInline = meta.adapter.surface === "inline"
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({
    render,
    id: idProp,
    ref,
    ready: !isHubAdapted,
  })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const attachTitle = useCallback(
    (element: HTMLHeadingElement | null) => mergedRef(element),
    [mergedRef],
  )

  useIsomorphicLayoutEffect(() => {
    if (isHubAdapted) {
      return
    }
    return registerTitle(syncedId)
  }, [isHubAdapted, registerTitle, syncedId])

  if (isHubAdapted) {
    return null
  }
  if (meta.adapter.renderTitlePrimitive !== undefined) {
    return meta.adapter.renderTitlePrimitive({
      id: fallbackId,
      titleRef: attachTitle,
      render,
      className,
      ...props,
    })
  }
  if (isInline) {
    return (
      <FacetedFilterInlineTitle
        ref={mergedRef}
        id={fallbackId}
        className={className}
        render={render}
        {...props}
      />
    )
  }

  const resolvedClassName = resolveEmptyPopoverTextClassName(className)
  const titleClassProps =
    resolvedClassName !== undefined ? { className: resolvedClassName } : {}

  return (
    <PopoverTitle
      ref={mergedRef}
      id={syncedId}
      data-faceted-filter-part="title"
      render={effectiveRender}
      {...props}
      {...titleClassProps}
    />
  )
}

export type FacetedFilterDescriptionProps = PopoverPrimitive.Description.Props

function FacetedFilterInlineDescription({
  id,
  className,
  style,
  render,
  ref,
  ...props
}: FacetedFilterDescriptionProps & { readonly id: string }) {
  const resolvedClassName = resolveEmptyPopoverTextClassName(className)
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_INLINE_TEXT_STATE) : style

  return useRender({
    defaultTagName: "p",
    render,
    ref,
    state: EMPTY_INLINE_TEXT_STATE,
    props: {
      "data-slot": "faceted-filter-description",
      "data-faceted-filter-part": "description",
      ...mergeProps<"p">(
        {
          id,
          className: cn("text-muted-foreground", resolvedClassName),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
        },
        props,
      ),
    },
  })
}

export function FacetedFilterDescription({
  id: idProp,
  className,
  render,
  ref,
  ...props
}: FacetedFilterDescriptionProps) {
  const meta = useFacetedFilterMeta()
  const isHubAdapted = meta.adapter.isHubAdapted ?? false
  const isInline = meta.adapter.surface === "inline"
  const hasAdapterDescription =
    meta.adapter.renderDescriptionPrimitive !== undefined
  const shouldSyncPopoverId =
    !isHubAdapted && !isInline && !hasAdapterDescription
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLParagraphElement>({
    render,
    id: idProp,
    ref,
    ready: shouldSyncPopoverId,
  })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const attachDescription = useCallback(
    (element: HTMLParagraphElement | null) => mergedRef(element),
    [mergedRef],
  )

  if (isHubAdapted) {
    return null
  }
  if (meta.adapter.renderDescriptionPrimitive !== undefined) {
    return meta.adapter.renderDescriptionPrimitive({
      id: fallbackId,
      descriptionRef: attachDescription,
      className,
      render,
      ...props,
    })
  }
  if (isInline) {
    return (
      <FacetedFilterInlineDescription
        ref={mergedRef}
        id={fallbackId}
        className={className}
        render={render}
        {...props}
      />
    )
  }
  const resolvedClassName = resolveEmptyPopoverTextClassName(className)
  const descriptionClassProps =
    resolvedClassName !== undefined ? { className: resolvedClassName } : {}

  return (
    <PopoverDescription
      ref={mergedRef}
      id={syncedId}
      data-faceted-filter-part="description"
      render={effectiveRender}
      {...props}
      {...descriptionClassProps}
    />
  )
}

export type FacetedFilterCloseProps = PopoverPrimitive.Close.Props

/**
 * Overlay close button wrapping `Popover.Close` (or adapter close primitive).
 * Returns `null` inside `<FacetedFilterInline>`.
 */
export function FacetedFilterClose(props: FacetedFilterCloseProps) {
  const meta = useFacetedFilterMeta()
  if (meta.adapter.surface === "inline") {
    return null
  }
  if (meta.adapter.renderClosePrimitive !== undefined) {
    return meta.adapter.renderClosePrimitive(props)
  }
  return <PopoverPrimitive.Close data-faceted-filter-part="close" {...props} />
}

const DEFAULT_VIRTUAL_ITEM_HEIGHT = 32
const DEFAULT_VIRTUAL_PAGE_SIZE = 10

/**
 * Returns the internally filtered flat or grouped items from the active
 * `FacetedFilter` Combobox engine without requiring direct `@base-ui/react`
 * imports. Pass directly to `useVirtualFacetList` or `flattenFacetVirtualRows`.
 */
export function useFacetedFilterFilteredItems<
  TItem extends FacetOption<string> = FacetOption<string>,
>(): readonly TItem[] | readonly FacetGroup<TItem>[] {
  const raw = Combobox.useFilteredItems<TItem | FacetGroup<TItem>>()
  if (isGroupedFacetItems<TItem>(raw)) {
    return raw
  }
  return raw as readonly TItem[]
}

export interface UseFacetedFilterVirtualSyncOptions<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  /**
   * Flattened virtual row model (`useVirtualFacetList().model` or
   * `flattenFacetVirtualRows(filteredItems)`). Required for searchless
   * virtualized typeahead and grouped row resolution.
   */
  readonly model?: FacetVirtualModel<TItem> | undefined
  /** Total filtered leaf count. Defaults to `model?.leafCount ?? filteredLeafCount`. */
  readonly leafCount?: number | undefined
  /** Scrolls the viewport so the leaf option at `leafIndex` is visible. */
  readonly scrollToIndex: (
    leafIndex: number,
    align?: FacetedFilterVirtualScrollAlign,
  ) => void
  /** Optional scroll-offset callback used when resetting scroll position on query changes. */
  readonly scrollToOffset?: ((offset: number) => void) | undefined
  /** Highest `leafIndex` currently mounted in the virtual window (or `-1` when empty). */
  readonly lastRenderedLeafIndex?: number | undefined
  /** Leaf count jumped per `PageDown`/`PageUp` key press (inferred from viewport height when omitted). */
  readonly pageSize?: number | undefined
  /** Estimated leaf option height in pixels used to infer `pageSize`. Defaults to `32`. */
  readonly estimateItemHeight?: number | undefined
}

/**
 * Connects any virtualizer (`useVirtualFacetList`, `@tanstack/react-virtual`,
 * or custom) to `FacetedFilter`'s keyboard navigation, scroll container,
 * searchless typeahead, query scroll reset, and infinite-scroll window signals:
 * - Keyboard/`"none"` `onItemHighlighted` -> microtask `scrollToIndex` (never on pointer hover).
 * - Query-change `scrollTop = 0` reset.
 * - `PageDown`/`PageUp` (and searchless or empty-input `Home`/`End`) without scrolling the host page.
 * - Searchless virtualized typeahead scanning in-memory filtered items and syncing `activeIndex`.
 * - Post-`Load more` scroll to `firstNewIndex` and virtualized infinite-scroll threshold triggers.
 */
export function useFacetedFilterVirtualSync<
  TItem extends FacetOption<string> = FacetOption<string>,
>(options: UseFacetedFilterVirtualSyncOptions<TItem>): void {
  const {
    model,
    leafCount: leafCountProp,
    scrollToIndex,
    scrollToOffset,
    lastRenderedLeafIndex,
    pageSize,
    estimateItemHeight = DEFAULT_VIRTUAL_ITEM_HEIGHT,
  } = options

  const queryState = useFacetedFilterQueryState()
  const { registerHighlightListener } = useFacetedFilterActions()
  const meta = useFacetedFilterMeta()
  const bridge = useFacetedFilterBridge()
  const filteredItems = useFacetedFilterFilteredItems<TItem>()
  const collatorFilter = Combobox.useFilter({ locale: meta.locale })

  const leafItems = useMemo(
    () => extractFacetLeafItems(model, filteredItems),
    [filteredItems, model],
  )
  const resolvedLeafCount =
    leafCountProp ?? model?.leafCount ?? leafItems.length

  const scrollToIndexRef = useRef(scrollToIndex)
  const scrollToOffsetRef = useRef(scrollToOffset)
  const leafItemsRef = useRef(leafItems)
  const leafCountRef = useRef(resolvedLeafCount)
  const inputValueRef = useRef(queryState.inputValue)
  const pageSizeRef = useRef(pageSize)
  const estimateItemHeightRef = useRef(estimateItemHeight)
  const activeSyncCleanupRef = useRef<(() => void) | null>(null)

  useIsomorphicLayoutEffect(() => {
    scrollToIndexRef.current = scrollToIndex
    scrollToOffsetRef.current = scrollToOffset
    leafItemsRef.current = leafItems
    leafCountRef.current = resolvedLeafCount
    inputValueRef.current = queryState.inputValue
    pageSizeRef.current = pageSize
    estimateItemHeightRef.current = estimateItemHeight
  }, [
    estimateItemHeight,
    leafItems,
    pageSize,
    queryState.inputValue,
    resolvedLeafCount,
    scrollToIndex,
    scrollToOffset,
  ])

  const jumpToLeafIndex = useCallback(
    (
      targetIndex: number,
      align: FacetedFilterVirtualScrollAlign,
      reason: FacetHighlightReason,
    ) => {
      if (targetIndex < 0 || targetIndex >= leafCountRef.current) {
        return
      }
      scrollToIndexRef.current(targetIndex, align)
      activeSyncCleanupRef.current?.()
      activeSyncCleanupRef.current = scheduleFacetSyncFrames(() =>
        bridge.syncActiveIndex(targetIndex, {
          reason,
          suppressAutoScroll: true,
          exactIndex: true,
        }),
      )
    },
    [bridge],
  )

  useEffect(() => {
    return () => {
      activeSyncCleanupRef.current?.()
      activeSyncCleanupRef.current = null
    }
  }, [])

  useEffect(() => {
    return bridge.registerVirtualScroller((leafIndex, align) => {
      scrollToIndexRef.current(leafIndex, align)
    })
  }, [bridge])

  useEffect(() => {
    let active = true
    const unsubscribe = registerHighlightListener(
      (_value, details, listenerMeta) => {
        if (
          details.reason === "pointer" ||
          details.index < 0 ||
          listenerMeta?.suppressAutoScroll === true
        ) {
          return
        }
        const targetIndex = details.index
        queueMicrotask(() => {
          if (
            !active ||
            targetIndex < 0 ||
            targetIndex >= leafCountRef.current
          ) {
            return
          }
          scrollToIndexRef.current(targetIndex, "auto")
        })
      },
    )

    return () => {
      active = false
      unsubscribe()
    }
  }, [registerHighlightListener])

  const prevInputValueRef = useRef(queryState.inputValue)
  useEffect(() => {
    if (prevInputValueRef.current === queryState.inputValue) {
      return
    }
    prevInputValueRef.current = queryState.inputValue
    scrollToOffsetRef.current?.(0)
    const scrollEl = bridge.getScrollElement()
    if (scrollEl !== null && scrollEl.scrollTop !== 0) {
      scrollEl.scrollTop = 0
    }
  }, [bridge, queryState.inputValue])

  useEffect(() => {
    return bridge.registerVirtualKeyDown((event, source) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return false
      }
      const total = leafCountRef.current
      if (total <= 0) {
        return false
      }

      if (event.key === "PageDown" || event.key === "PageUp") {
        const configuredPageSize = pageSizeRef.current
        let step = DEFAULT_VIRTUAL_PAGE_SIZE
        if (configuredPageSize !== undefined && configuredPageSize > 0) {
          step = Math.floor(configuredPageSize)
        } else {
          const scrollEl = bridge.getScrollElement()
          const viewportHeight = scrollEl?.clientHeight ?? 0
          const itemHeight =
            estimateItemHeightRef.current > 0
              ? estimateItemHeightRef.current
              : DEFAULT_VIRTUAL_ITEM_HEIGHT
          if (viewportHeight > 0) {
            step = Math.max(1, Math.floor(viewportHeight / itemHeight))
          }
        }

        const currentIndex = bridge.getActiveIndex()
        const targetIndex =
          event.key === "PageDown"
            ? currentIndex < 0
              ? Math.min(step, total - 1)
              : Math.min(total - 1, currentIndex + step)
            : currentIndex < 0
              ? 0
              : Math.max(0, currentIndex - step)

        jumpToLeafIndex(
          targetIndex,
          event.key === "PageDown" ? "end" : "start",
          "keyboard",
        )
        return true
      }

      if (
        (source === "list" ||
          (source === "input" && inputValueRef.current.length === 0)) &&
        (event.key === "Home" || event.key === "End")
      ) {
        const targetIndex = event.key === "Home" ? 0 : total - 1
        jumpToLeafIndex(
          targetIndex,
          event.key === "Home" ? "start" : "end",
          "keyboard",
        )
        return true
      }

      return false
    })
  }, [bridge, jumpToLeafIndex])

  useEffect(() => {
    return bridge.registerSearchlessTypeahead((query) => {
      const items = leafItemsRef.current
      if (items.length === 0) {
        return true
      }
      const currentIndex = bridge.getActiveIndex()
      const matchIndex = findCyclicTypeaheadMatchIndex(
        items,
        currentIndex,
        query,
        (candidate) => candidate.label,
        (label, prefix) => collatorFilter.startsWith(label, prefix),
      )

      if (matchIndex !== -1) {
        jumpToLeafIndex(matchIndex, "auto", "keyboard")
      }
      return true
    })
  }, [bridge, collatorFilter, jumpToLeafIndex])

  useIsomorphicLayoutEffect(() => {
    if (lastRenderedLeafIndex === undefined) {
      return
    }
    bridge.notifyVirtualWindow(lastRenderedLeafIndex, resolvedLeafCount)
  }, [bridge, lastRenderedLeafIndex, resolvedLeafCount])
}
