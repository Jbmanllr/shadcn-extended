"use client"

import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { cn } from "cn"
import { PlusCircleIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  FacetedFilterComboboxEngine,
  FacetedFilterCore,
  FacetedFilterViewportContext,
  isFacetValueValidForBounds,
  normalizeFacetSelectionBounds,
  toFacetValuesArray,
  useFacetedFilter,
  useFacetedFilterInternal,
  useIsomorphicLayoutEffect,
  type FacetedFilterActions,
  type FacetedFilterAdapter,
  type FacetedFilterContextValue,
  type FacetedFilterCoreActions,
  type FacetedFilterCoreProps,
  type FacetedFilterHighlightListener,
  type FacetedFilterInternalActions,
  type FacetedFilterInternalContextValue,
  type FacetedFilterInternalMeta,
  type FacetedFilterInternalState,
  type FacetedFilterItemLock,
  type FacetedFilterOpenChangeDetails,
  type FacetedFilterPickerSurface,
  type FacetedFilterPublicActions,
  type FacetedFilterPublicMeta,
  type FacetedFilterPublicState,
  type FacetedFilterRenderScrollWrapperProps,
  type FacetedFilterRenderTriggerProps,
  type FacetedFilterSearchlessTypeaheadHandler,
  type FacetedFilterSelectedOrder,
  type FacetedFilterSelectionLimitEvent,
  type FacetedFilterSelectionLimitReason,
  type FacetedFilterSelectionMode,
  type FacetedFilterSurfaceKind,
  type NormalizedFacetSelectionBounds,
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
  FacetedFilterLoading,
  FacetedFilterReset,
  FacetedFilterRetry,
  FacetedFilterSelectAll,
  FacetedFilterSeparator,
  FacetedFilterStatus,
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
  type FacetedFilterLoadingProps,
  type FacetedFilterResetProps,
  type FacetedFilterRetryProps,
  type FacetedFilterSelectAllProps,
  type FacetedFilterSeparatorProps,
  type FacetedFilterStatusProps,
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
  FacetedFilterComboboxEngine,
  FacetedFilterCore,
  FacetedFilterEmpty,
  FacetedFilterError,
  FacetedFilterFooter,
  FacetedFilterGroup,
  FacetedFilterGroupLabel,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoading,
  FacetedFilterReset,
  FacetedFilterRetry,
  FacetedFilterSelectAll,
  FacetedFilterSeparator,
  FacetedFilterStatus,
  FacetedFilterViewportContext,
  createFacetItems,
  flattenFacetVirtualRows,
  groupFacetOptions,
  isFacetItemCollection,
  isFacetValueValidForBounds,
  isGroupedFacetItems,
  mergeFacetPages,
  normalizeFacetSelectionBounds,
  toFacetValuesArray,
  useFacetedFilter,
  useFacetedFilterInternal,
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
  type FacetedFilterAdapter,
  type FacetedFilterClearProps,
  type FacetedFilterCollectionProps,
  type FacetedFilterContextValue,
  type FacetedFilterCoreActions,
  type FacetedFilterCoreProps,
  type FacetedFilterEmptyContext,
  type FacetedFilterEmptyProps,
  type FacetedFilterErrorProps,
  type FacetedFilterFooterProps,
  type FacetedFilterGroupLabelProps,
  type FacetedFilterGroupProps,
  type FacetedFilterHighlightListener,
  type FacetedFilterInputProps,
  type FacetedFilterInternalActions,
  type FacetedFilterInternalContextValue,
  type FacetedFilterInternalMeta,
  type FacetedFilterInternalState,
  type FacetedFilterItemLock,
  type FacetedFilterItemProps,
  type FacetedFilterListProps,
  type FacetedFilterLoadingProps,
  type FacetedFilterOpenChangeDetails,
  type FacetedFilterPickerSurface,
  type FacetedFilterPublicActions,
  type FacetedFilterPublicMeta,
  type FacetedFilterPublicState,
  type FacetedFilterRenderScrollWrapperProps,
  type FacetedFilterRenderTriggerProps,
  type FacetedFilterResetProps,
  type FacetedFilterRetryProps,
  type FacetedFilterSearchlessTypeaheadHandler,
  type FacetedFilterSelectAllProps,
  type FacetedFilterSelectedOrder,
  type FacetedFilterSelectionLimitEvent,
  type FacetedFilterSelectionLimitReason,
  type FacetedFilterSelectionMode,
  type FacetedFilterSeparatorProps,
  type FacetedFilterStatusProps,
  type FacetedFilterSurfaceKind,
  type FlatFacetItemCollection,
  type GroupFacetOptionsConfig,
  type GroupedFacetItemCollection,
  type NormalizedFacetSelectionBounds,
  type RawFacetGroup,
}

const PLUS_CIRCLE_ICON = (
  <PlusCircleIcon aria-hidden="true" data-icon="inline-start" />
)
const CLEAR_ICON = <XIcon aria-hidden="true" />

type ButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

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
  readonly children?: ReactNode | undefined
}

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

export interface FacetedFilterMultipleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
>
  extends FacetedFilterSharedProps<TItem>, FacetedFilterOverlayProps {
  readonly selectionMode?: "multiple" | undefined
  readonly value?: readonly string[] | undefined
  readonly defaultValue?: readonly string[] | undefined
  readonly resetValue?: readonly string[] | undefined
  readonly onValueChange?: ((value: string[]) => void) | undefined
  readonly minSelection?: number | undefined
  readonly maxSelection?: number | undefined
  readonly closeOnSelect?: never
}

export interface FacetedFilterSingleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
>
  extends FacetedFilterSharedProps<TItem>, FacetedFilterOverlayProps {
  readonly selectionMode: "single"
  readonly value?: string | null | undefined
  readonly defaultValue?: string | null | undefined
  readonly resetValue?: string | null | undefined
  readonly onValueChange?: ((value: string | null) => void) | undefined
  readonly minSelection?: 0 | 1 | undefined
  readonly maxSelection?: never
  /** Automatically close popover after single-mode selection (default `true`). */
  readonly closeOnSelect?: boolean | undefined
}

export type FacetedFilterProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> = FacetedFilterMultipleProps<TItem> | FacetedFilterSingleProps<TItem>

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

export interface FacetedFilterInlineMultipleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
>
  extends
    FacetedFilterSharedProps<TItem>,
    FacetedFilterInlineContainerProps,
    FacetedFilterDisallowedOverlayProps {
  readonly selectionMode?: "multiple" | undefined
  readonly value?: readonly string[] | undefined
  readonly defaultValue?: readonly string[] | undefined
  readonly resetValue?: readonly string[] | undefined
  readonly onValueChange?: ((value: string[]) => void) | undefined
  readonly minSelection?: number | undefined
  readonly maxSelection?: number | undefined
}

export interface FacetedFilterInlineSingleProps<
  TItem extends FacetOption<string> = FacetOption<string>,
>
  extends
    FacetedFilterSharedProps<TItem>,
    FacetedFilterInlineContainerProps,
    FacetedFilterDisallowedOverlayProps {
  readonly selectionMode: "single"
  readonly value?: string | null | undefined
  readonly defaultValue?: string | null | undefined
  readonly resetValue?: string | null | undefined
  readonly onValueChange?: ((value: string | null) => void) | undefined
  readonly minSelection?: 0 | 1 | undefined
  readonly maxSelection?: never
}

export type FacetedFilterInlineProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> =
  | FacetedFilterInlineMultipleProps<TItem>
  | FacetedFilterInlineSingleProps<TItem>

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
    children,
  } = props

  const selectionMode: FacetedFilterSelectionMode =
    props.selectionMode ?? "multiple"

  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isOpen = isOpenControlled ? openProp : uncontrolledOpen

  const internalActionsRef = useRef<FacetedFilterActions | null>(null)
  const effectiveActionsRef = actionsRef ?? internalActionsRef

  const handleOpenChange = useCallback(
    (nextOpen: boolean, details: FacetedFilterOpenChangeDetails) => {
      onOpenChange?.(nextOpen, details)
      if (details.isCanceled) {
        return
      }
      if (!isOpenControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [isOpenControlled, onOpenChange],
  )

  const handleRequestClose = useCallback(() => {
    if (!isOpenControlled) {
      setUncontrolledOpen(false)
    }
    effectiveActionsRef.current?.close()
  }, [effectiveActionsRef, isOpenControlled])

  const singleOnValueChange =
    props.selectionMode === "single" ? props.onValueChange : undefined
  const multipleOnValueChange =
    props.selectionMode === "single" ? undefined : props.onValueChange

  const handleCoreValueChange = useCallback(
    (nextValues: string[]) => {
      if (selectionMode === "single") {
        singleOnValueChange?.(nextValues[0] ?? null)
      } else {
        multipleOnValueChange?.(nextValues)
      }
    },
    [multipleOnValueChange, selectionMode, singleOnValueChange],
  )

  const adapter = useMemo<FacetedFilterAdapter>(
    () => ({
      surface: "popover",
      pickerSurface: "native",
      commitMode: "immediate",
      open: isOpen,
      onRequestClose: handleRequestClose,
    }),
    [handleRequestClose, isOpen],
  )

  return (
    <FacetedFilterCore<TItem>
      title={props.title}
      icon={props.icon}
      selectionMode={selectionMode}
      items={props.items}
      value={props.value}
      defaultValue={props.defaultValue}
      resetValue={props.resetValue}
      onValueChange={handleCoreValueChange}
      minSelection={props.minSelection}
      maxSelection={
        props.selectionMode === "single" ? undefined : props.maxSelection
      }
      closeOnSelect={
        props.selectionMode === "single" ? (props.closeOnSelect ?? true) : false
      }
      onSelectionLimit={props.onSelectionLimit}
      formatSelectionLimit={props.formatSelectionLimit}
      filter={props.filter}
      inputValue={props.inputValue}
      defaultInputValue={props.defaultInputValue}
      onInputValueChange={props.onInputValueChange}
      resetInputOnClose={resetInputOnClose}
      locale={props.locale}
      disabled={props.disabled}
      isLoading={props.isLoading}
      error={props.error}
      onRetry={props.onRetry}
      selectedOptions={props.selectedOptions}
      resolveOption={props.resolveOption}
      formatSelectedLabel={props.formatSelectedLabel}
      selectedOrder={props.selectedOrder}
      selectedGroupLabel={props.selectedGroupLabel}
      virtualized={props.virtualized}
      onItemHighlighted={props.onItemHighlighted}
      totalCount={props.totalCount}
      hasMore={props.hasMore}
      adapter={adapter}
    >
      <Popover
        open={isOpen}
        onOpenChange={handleOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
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
  const { state } = useFacetedFilterInternal()

  const resolvedAriaLabelledBy =
    ariaLabelledByProp ?? (state.titleId !== null ? state.titleId : undefined)
  let resolvedAriaLabel: string | undefined = ariaLabelProp
  if (resolvedAriaLabel === undefined && resolvedAriaLabelledBy === undefined) {
    resolvedAriaLabel =
      typeof state.title === "string" && state.title.length > 0
        ? state.title
        : "Filter options"
  }

  return (
    <div
      ref={ref}
      id={id}
      role="region"
      data-slot="faceted-filter-inline"
      aria-label={resolvedAriaLabel}
      aria-labelledby={resolvedAriaLabelledBy}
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
>({
  id,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ref,
  title,
  icon,
  items,
  value,
  defaultValue,
  resetValue,
  minSelection,
  onSelectionLimit,
  formatSelectionLimit,
  filter,
  inputValue,
  defaultInputValue,
  onInputValueChange,
  locale,
  disabled,
  isLoading,
  error,
  onRetry,
  selectedOptions,
  resolveOption,
  formatSelectedLabel,
  selectedOrder,
  selectedGroupLabel,
  virtualized,
  onItemHighlighted,
  totalCount,
  hasMore,
  children,
  ...modeProps
}: FacetedFilterInlineProps<TItem>) {
  const selectionMode: FacetedFilterSelectionMode =
    modeProps.selectionMode ?? "multiple"

  const singleOnValueChange =
    modeProps.selectionMode === "single" ? modeProps.onValueChange : undefined
  const multipleOnValueChange =
    modeProps.selectionMode === "single" ? undefined : modeProps.onValueChange

  const handleCoreValueChange = useCallback(
    (nextValues: string[]) => {
      if (selectionMode === "single") {
        singleOnValueChange?.(nextValues[0] ?? null)
      } else {
        multipleOnValueChange?.(nextValues)
      }
    },
    [multipleOnValueChange, selectionMode, singleOnValueChange],
  )

  const adapter = useMemo<FacetedFilterAdapter>(
    () => ({
      surface: "inline",
      pickerSurface: "native",
      commitMode: "immediate",
      open: true,
    }),
    [],
  )

  return (
    <FacetedFilterCore<TItem>
      title={title}
      icon={icon}
      selectionMode={selectionMode}
      items={items}
      value={value}
      defaultValue={defaultValue}
      resetValue={resetValue}
      onValueChange={handleCoreValueChange}
      minSelection={minSelection}
      maxSelection={
        modeProps.selectionMode === "single"
          ? undefined
          : modeProps.maxSelection
      }
      closeOnSelect={false}
      onSelectionLimit={onSelectionLimit}
      formatSelectionLimit={formatSelectionLimit}
      filter={filter}
      inputValue={inputValue}
      defaultInputValue={defaultInputValue}
      onInputValueChange={onInputValueChange}
      resetInputOnClose={false}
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
      adapter={adapter}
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
  const { state } = useFacetedFilterInternal()
  if (state.isHubAdapted) {
    return null
  }
  return (
    <div
      data-slot="faceted-filter-trigger-group"
      className={cn(
        "inline-flex items-center [&>[data-faceted-filter-part=trigger]:has(+[data-slot=faceted-filter-trigger-clear])]:rounded-r-none [&>[data-faceted-filter-part=trigger]:has(+[data-slot=faceted-filter-trigger-clear])]:border-r-0",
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
 * Sibling quick-clear button for split-button trigger composition. Renders only
 * when `state.canClear && !state.disabled` and maintains `>= 24x24px` fine and
 * `>= 44x44px` coarse touch targets.
 */
export function FacetedFilterTriggerClear({
  variant = "outline",
  size = "icon-sm",
  "aria-label": ariaLabelProp,
  onClick,
  className,
  children,
  ...props
}: FacetedFilterTriggerClearProps) {
  const { state, actions } = useFacetedFilterInternal()

  if (!state.canClear || state.disabled || state.isHubAdapted) {
    return null
  }

  const facetLabel =
    typeof state.title === "string" && state.title.length > 0
      ? state.title
      : (state.name ?? "filter")
  const resolvedAriaLabel = ariaLabelProp ?? `Clear ${facetLabel}`

  const handleClick = (event: ButtonClickEvent) => {
    onClick?.(event)
    if (event.defaultPrevented) {
      return
    }
    const wasFocused = document.activeElement === event.currentTarget
    const groupEl = event.currentTarget.closest(
      '[data-slot="faceted-filter-trigger-group"]',
    )
    actions.clear()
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
      data-slot="faceted-filter-trigger-clear"
      aria-label={resolvedAriaLabel}
      onClick={handleClick}
      className={cn(
        "relative rounded-l-none border-dashed any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-2.5",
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
  const { state, meta } = useFacetedFilterInternal()
  const committed = state.committedValues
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
          <Badge variant="secondary" className="rounded-sm font-normal">
            {meta.resolveLabel(singleValue)}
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
        className="rounded-sm font-normal tabular-nums lg:hidden"
      >
        <span aria-hidden="true">{count}</span>
        <span className="sr-only">{formattedCount}</span>
      </Badge>
      <span
        data-slot="faceted-filter-trigger-badges"
        className={cn("hidden items-center gap-1 lg:inline-flex", className)}
      >
        {count > maxBadges ? (
          <Badge variant="secondary" className="rounded-sm font-normal">
            {formattedCount}
          </Badge>
        ) : (
          committed.map((val) => (
            <Badge
              key={val}
              variant="secondary"
              className="rounded-sm font-normal"
            >
              {meta.resolveLabel(val)}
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
  children,
  ...props
}: FacetedFilterTriggerProps) {
  const { state, meta } = useFacetedFilterInternal()

  if (state.isHubAdapted) {
    return null
  }

  const count = state.committedValues.length
  const resolvedDisabled = disabledProp ?? state.disabled

  const defaultContent = (
    <>
      {state.icon ?? PLUS_CIRCLE_ICON}
      <span>{state.title ?? state.name ?? "Filter"}</span>
      <FacetedFilterTriggerBadges
        maxBadges={maxBadges}
        formatCount={formatCount}
      />
    </>
  )

  const resolvedRender = render ?? (
    <Button
      data-faceted-filter-part="trigger"
      data-active={count > 0 ? "" : undefined}
      variant={variant}
      size={size}
      disabled={resolvedDisabled}
      className={cn(
        "relative border-dashed any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-y-2 any-pointer-coarse:after:inset-x-0",
        className,
      )}
      {...props}
    />
  )

  if (meta.adapter.renderTriggerPrimitive !== undefined) {
    return meta.adapter.renderTriggerPrimitive({
      disabled: resolvedDisabled,
      render: resolvedRender,
      nativeButton,
      children: children ?? defaultContent,
    })
  }

  return (
    <PopoverTrigger
      disabled={resolvedDisabled}
      nativeButton={nativeButton}
      render={resolvedRender}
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
  const { state, meta } = useFacetedFilterInternal()

  const defaultInitialFocus = useCallback(
    () => meta.getInitialFocusTarget() ?? true,
    [meta],
  )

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
    <PopoverContent
      ref={ref}
      align={align}
      side={side}
      sideOffset={sideOffset}
      initialFocus={initialFocusProp ?? defaultInitialFocus}
      {...contentAriaProps}
      data-faceted-filter-part="content"
      className={cn(
        "flex max-h-80 w-64 flex-col gap-0 overflow-hidden p-0",
        className,
      )}
      {...props}
    >
      <FacetedFilterComboboxEngine>{children}</FacetedFilterComboboxEngine>
    </PopoverContent>
  )
}

export interface FacetedFilterHeaderProps extends ComponentProps<"div"> {
  readonly className?: string | undefined
}

export function FacetedFilterHeader({
  className,
  ...props
}: FacetedFilterHeaderProps) {
  const { state } = useFacetedFilterInternal()
  if (state.isHubAdapted) {
    return null
  }
  if (state.isInline) {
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

export interface FacetedFilterTitleProps extends ComponentProps<"h2"> {
  readonly className?: string | undefined
}

export function FacetedFilterTitle({
  id: idProp,
  className,
  ...props
}: FacetedFilterTitleProps) {
  const { state, actions } = useFacetedFilterInternal()
  const { registerTitle } = actions
  const { isHubAdapted, isInline } = state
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
  if (isInline) {
    return (
      <h2
        id={resolvedId}
        data-slot="faceted-filter-title"
        data-faceted-filter-part="title"
        className={cn("font-medium", className)}
        {...props}
      />
    )
  }
  return (
    <PopoverTitle
      id={resolvedId}
      data-faceted-filter-part="title"
      className={className}
      {...props}
    />
  )
}

export interface FacetedFilterDescriptionProps extends ComponentProps<"p"> {
  readonly className?: string | undefined
}

export function FacetedFilterDescription({
  className,
  ...props
}: FacetedFilterDescriptionProps) {
  const { state } = useFacetedFilterInternal()
  if (state.isHubAdapted) {
    return null
  }
  if (state.isInline) {
    return (
      <p
        data-slot="faceted-filter-description"
        data-faceted-filter-part="description"
        className={cn("text-muted-foreground", className)}
        {...props}
      />
    )
  }
  return (
    <PopoverDescription
      data-faceted-filter-part="description"
      className={className}
      {...props}
    />
  )
}

export type FacetedFilterCloseProps = PopoverPrimitive.Close.Props

/**
 * Overlay close button wrapping `Popover.Close` (or adapter close primitive).
 * Returns `null` inside `<FacetedFilterInline>`.
 */
export function FacetedFilterClose(props: FacetedFilterCloseProps) {
  const { state, meta } = useFacetedFilterInternal()
  if (state.isInline) {
    return null
  }
  if (meta.adapter.renderClosePrimitive !== undefined) {
    return meta.adapter.renderClosePrimitive(props)
  }
  return <PopoverPrimitive.Close data-faceted-filter-part="close" {...props} />
}
