"use client"

export {
  DefaultScrollBodyAdapter,
  TimePickerActionsContext,
  TimePickerCommittedContext,
  TimePickerConfigContext,
  TimePickerContainerContext,
  TimePickerDisplayContext,
  TimePickerRootBase,
  isEditableEventTarget,
  readCurrentWallTimeParts,
  shouldIgnorePickerKeyEvent,
  useLatestCallback,
  useStabilizedFlatLabels,
  useTimeLocaleFormatting,
  useTimeOverlayOpenState,
  useTimePickerActions,
  useTimePickerCommitted,
  useTimePickerConfig,
  useTimePickerContainer,
  useTimePickerDisplay,
  type TimePickerActionsContextValue,
  type TimePickerActionsHandle,
  type TimePickerCommittedContextValue,
  type TimePickerConfigContextValue,
  type TimePickerDisplayContextValue,
  type TimePickerExternalEnterDetails,
  type TimePickerFormatFn,
  type TimePickerResolveTypedWallTimeFn,
  type TimePickerRootBaseProps,
  type TimePickerScrollBodyAdapter,
  type TimePickerScrollBodyProps,
  type TimePickerSegmentFormatFn,
  type TimePickerSelectOptions,
  type TimePickerShellRenderProps,
  type TimePickerTriggerAdapter,
} from "@/components/ui/time-picker-base-core"

export {
  TimePickerColumnBase,
  TimePickerColumnsBase,
  TimePickerInputBase,
  type TimePickerColumnBaseProps,
  type TimePickerColumnsBaseProps,
  type TimePickerInputBaseProps,
} from "@/components/ui/time-picker-base-views"

export {
  DEFAULT_TIME_VIEW_MAX_ITEMS,
  TimePickerSlotBase,
  TimePickerSlotsBase,
  type TimeListDisabledBehavior,
  type TimePickerSlotBaseProps,
  type TimePickerSlotsBaseProps,
  type TimeSlotDescriptor,
  type TimeSlotDisabledBehavior,
  type TimeSlotRangeDecoration,
} from "@/components/ui/time-picker-base-items"

import {
  memo,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type UIEvent,
} from "react"
import { cn } from "cn"
import { CheckIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  PickerApply,
  PickerCancel,
  PickerClear,
  PickerFooter,
  PickerPreset,
  PickerPresets,
  PickerReset,
  PickerShellClose,
  PickerShellContent,
  PickerShellDescription,
  PickerShellHeader,
  PickerShellPanel,
  PickerShellTitle,
  PickerShellTrigger,
  PickerValue,
  usePickerContainerActivation,
  usePickerShellChrome,
  type PickerActionProps,
  type PickerFooterProps,
  type PickerPresetProps,
  type PickerPresetsProps,
  type PickerShellCloseProps,
  type PickerShellContentProps,
  type PickerShellDescriptionProps,
  type PickerShellHeaderProps,
  type PickerShellPanelProps,
  type PickerShellTitleProps,
  type PickerShellTriggerProps,
  type PickerValueProps,
} from "@/components/ui/picker-shell"
import type {
  SelectionCommitMode,
  SelectionCommitSelectOptions,
} from "@/components/ui/selection-commit"
import {
  TimePickerContainerContext,
  readCurrentWallTimeParts,
  shouldIgnorePickerKeyEvent,
  useTimePickerActions,
  useTimePickerCommitted,
  useTimePickerConfig,
  useTimePickerContainer,
  useTimePickerDisplay,
  type TimePickerFormatFn,
} from "@/components/ui/time-picker-base-core"
import {
  OVERFLOW_FADE_MASK_CLASS,
  SlotNextDayBadge,
  decorateGeneratedEntries,
  findNearestValueInCandidates,
  getCommonDecoratedProps,
  toSlotDescriptor,
  useGeneratedTimeEntries,
  useInlinePanelRootId,
  useIsActiveOption,
  usePickTimeItem,
  useSyncScrollOverflowOnResize,
  type CommonDecoratedItemProps,
  type TimeListDisabledBehavior,
  type TimeSlotDescriptor,
  type TimeSlotRangeDecoration,
} from "@/components/ui/time-picker-base-items"
import {
  DEFAULT_OPTION_SELECTOR,
  computeCenterScrollTop,
  createActiveOptionStore,
  createCenteredOffsetTopFocusStrategy,
  createTypeaheadMatcher,
  handleRovingKeyDown,
  syncScrollOverflowAttributes,
  type ActiveOptionStore,
} from "@/lib/picker-roving-navigation"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import {
  normalizeSurfaceKind,
  type EdgeDirection,
} from "@/lib/responsive-engine"
import {
  formatTimeValue,
  isTimeEnabled,
  parseTimeValue,
  type TimeGranularity,
  type TimeGrid,
  type TimeHourCycle,
  type TimeParts,
  type TimePeriodPosition,
  type TimeValue,
} from "@/lib/time-grid"

export interface TimePickerHookState {
  readonly value: TimeValue
  readonly committedValue: TimeValue
  readonly parts: TimeParts | null
  readonly committedParts: TimeParts | null
  readonly open: boolean
  readonly surface: string
  readonly edge: EdgeDirection | undefined
  readonly mode: SelectionCommitMode
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly invalid: boolean
}

export interface TimePickerHookActions {
  readonly select: (
    next: TimeValue,
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly setValue: (next: TimeValue) => void
  readonly now: () => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (nextOpen: boolean) => void
}

export interface TimePickerHookMeta {
  readonly id: string | undefined
  readonly granularity: TimeGranularity
  readonly hourCycle: TimeHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly format: TimePickerFormatFn
}

export interface UseTimePickerResult {
  readonly state: TimePickerHookState
  readonly actions: TimePickerHookActions
  readonly meta: TimePickerHookMeta
}

export function useTimePicker(): UseTimePickerResult {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const committed = useTimePickerCommitted()
  const display = useTimePickerDisplay()

  const state = useMemo<TimePickerHookState>(
    () => ({
      value: display.displayValue,
      committedValue: committed.committedValue,
      parts: display.displayParts,
      committedParts: committed.committedParts,
      open: committed.open,
      surface: config.surface,
      edge: config.edge,
      mode: display.mode,
      isDirty: display.isDirty,
      isEmpty: display.isEmpty,
      canCommit: display.canCommit,
      canClear: display.canClear,
      canReset: display.canReset,
      disabled: config.disabled,
      readOnly: config.readOnly,
      required: config.required,
      invalid: config.ariaInvalid,
    }),
    [committed, config, display],
  )

  const publicSelect = useCallback(
    (next: TimeValue, options?: SelectionCommitSelectOptions) => {
      actions.select(next, { close: options?.close ?? false })
    },
    [actions],
  )

  const hookActions = useMemo<TimePickerHookActions>(
    () => ({
      select: publicSelect,
      setValue: actions.setValue,
      now: actions.now,
      clear: actions.clear,
      reset: actions.reset,
      commit: actions.commit,
      discard: actions.discard,
      cancel: actions.cancel,
      setOpen: actions.setOpen,
    }),
    [actions, publicSelect],
  )

  const meta = useMemo<TimePickerHookMeta>(
    () => ({
      id: config.id,
      granularity: config.granularity,
      hourCycle: config.hourCycle,
      periodPosition: config.periodPosition,
      format: config.format,
    }),
    [
      config.format,
      config.granularity,
      config.hourCycle,
      config.id,
      config.periodPosition,
    ],
  )

  return useMemo<UseTimePickerResult>(
    () => ({ state, actions: hookActions, meta }),
    [hookActions, meta, state],
  )
}

const CENTERED_LIST_FOCUS = createCenteredOffsetTopFocusStrategy<HTMLElement>({
  behavior: "auto",
  syncOverflow: true,
})

interface TimeListOptionProps extends CommonDecoratedItemProps {
  readonly id: string
  readonly slotPrefix: string
  readonly bound: "from" | "to" | undefined
  readonly secondaryLabel: ReactNode | undefined
  readonly customContent: ReactNode | undefined
  readonly store: ActiveOptionStore
  readonly onPick: (value: string, id: string) => void
  readonly onFocusOption: (id: string) => void
}

const TimeListOption = memo(function TimeListOption({
  id,
  slotPrefix,
  bound,
  value,
  label,
  disabled,
  selected,
  isNextDay,
  isNonexistent,
  isRangeStart,
  isRangeMiddle,
  isRangeEnd,
  secondaryLabel,
  nextDayLabel,
  nextDayAnnouncement,
  customContent,
  store,
  onPick,
  onFocusOption,
}: TimeListOptionProps) {
  const isActive = useIsActiveOption(store, id)

  return (
    <div
      id={id}
      role="option"
      data-slot={`${slotPrefix}-list-item`}
      data-list-value={value}
      data-select-label={label}
      data-bound={bound}
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      data-selected={selected ? "" : undefined}
      data-highlighted={isActive ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      data-dst-nonexistent={isNonexistent ? "" : undefined}
      data-range-start={isRangeStart ? "" : undefined}
      data-range-middle={isRangeMiddle ? "" : undefined}
      data-range-end={isRangeEnd ? "" : undefined}
      data-next-day={isNextDay ? "" : undefined}
      tabIndex={isActive && !disabled ? 0 : -1}
      onFocus={() => {
        if (!disabled) onFocusOption(id)
      }}
      onClick={
        disabled
          ? undefined
          : () => {
              onFocusOption(id)
              onPick(value, id)
            }
      }
      className="relative flex min-h-[var(--time-picker-list-row-height,var(--_tp-row-h))] w-full shrink-0 cursor-default items-center gap-2 rounded-md py-0 pe-9 ps-3 text-sm whitespace-nowrap tabular-nums outline-none select-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-popover aria-disabled:pointer-events-none aria-disabled:opacity-40 aria-selected:bg-accent aria-selected:font-medium aria-selected:text-accent-foreground"
    >
      {customContent !== undefined ? (
        <span className="flex min-w-0 flex-1 items-center gap-2 whitespace-nowrap [&>*:not(:first-child)]:min-w-0 [&>*:not(:first-child)]:truncate">
          {customContent}
        </span>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-1.5 whitespace-nowrap">
          <span className="shrink-0">{label}</span>
          {secondaryLabel !== undefined ? (
            <span className="min-w-0 truncate text-muted-foreground">
              {secondaryLabel}
            </span>
          ) : null}
          <SlotNextDayBadge
            isNextDay={isNextDay}
            nextDayLabel={nextDayLabel}
            nextDayAnnouncement={nextDayAnnouncement}
          />
        </span>
      )}
      {selected ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute end-3 flex size-4 items-center justify-center"
        >
          <CheckIcon aria-hidden="true" className="size-4" />
        </span>
      ) : null}
    </div>
  )
})

export interface TimePickerListBaseProps extends Omit<
  ComponentProps<"div">,
  "children"
> {
  readonly disabledBehavior?: TimeListDisabledBehavior | undefined
  readonly maxItems?: number | undefined
  readonly decorateEntry?:
    ((entry: TimeSlotDescriptor) => TimeSlotRangeDecoration) | undefined
  readonly onSelectOption?: ((value: string) => void) | undefined
  readonly children?: ((slot: TimeSlotDescriptor) => ReactNode) | undefined
}

export function TimePickerListBase({
  disabledBehavior = "disable",
  maxItems,
  decorateEntry,
  onSelectOption,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  onScroll,
  onKeyDown,
  className,
  children,
  ref,
  ...props
}: TimePickerListBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()
  const container = useTimePickerContainer()

  const baseId = useId()
  const listRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(listRef, ref)
  const normalizedSurface = normalizeSurfaceKind(config.surface)
  const isAdapted = normalizedSurface !== "native"
  const slotPrefix = config.dataSlotPrefix ?? "time-picker"
  const panelRootId = useInlinePanelRootId(container)

  const { items } = useGeneratedTimeEntries({
    enabled: true,
    grid: config.grid,
    format: config.format,
    isTimeNonexistent: config.isTimeNonexistent,
    includeDisabled: disabledBehavior !== "hide",
    maxItems,
    componentName: config.componentName,
    viewName: "list",
  })

  const decoratedListItems = useMemo(
    () =>
      decorateGeneratedEntries(
        items,
        config.disabled,
        display.displayValue,
        decorateEntry,
      ),
    [config.disabled, decorateEntry, display.displayValue, items],
  )

  const enabledItems = useMemo(
    () =>
      decoratedListItems
        .filter((item) => !item.disabled)
        .map((item) => item.entry),
    [decoratedListItems],
  )
  const hasEnabledOptions = enabledItems.length > 0

  const targetActiveValue = useMemo<string | null>(() => {
    if (!hasEnabledOptions) return null
    if (
      display.displayValue !== null &&
      enabledItems.some((item) => item.value === display.displayValue)
    ) {
      return display.displayValue
    }
    if (display.displayParts !== null) {
      return findNearestValueInCandidates(
        config.grid,
        display.displayParts,
        enabledItems,
      )
    }
    return enabledItems[0]?.value ?? null
  }, [
    config.grid,
    display.displayParts,
    display.displayValue,
    enabledItems,
    hasEnabledOptions,
  ])

  const resolveOptionId = useCallback(
    (optionValue: string): string =>
      panelRootId !== undefined && optionValue === targetActiveValue
        ? panelRootId
        : `${baseId}-opt-${optionValue}`,
    [baseId, panelRootId, targetActiveValue],
  )

  const targetActiveId =
    targetActiveValue !== null ? resolveOptionId(targetActiveValue) : null
  const [store] = useState<ActiveOptionStore>(() =>
    createActiveOptionStore(targetActiveId),
  )
  const typeahead = useMemo(
    () =>
      createTypeaheadMatcher({
        mode: "text",
        locale: config.localeCode,
        timeoutMs: 500,
      }),
    [config.localeCode],
  )

  useIsomorphicLayoutEffect(() => {
    store.setActiveId(targetActiveId)
  }, [store, targetActiveId])

  const centerTargetOption = useCallback(() => {
    const scroller = listRef.current
    if (scroller === null) return
    const valueToCenter =
      display.displayValue !== null &&
      items.some((item) => item.value === display.displayValue)
        ? display.displayValue
        : targetActiveValue
    if (valueToCenter !== null) {
      const targetEl = scroller.querySelector<HTMLElement>(
        `[data-list-value="${valueToCenter}"]`,
      )
      if (targetEl !== null) {
        scroller.scrollTo({
          top: computeCenterScrollTop(scroller, targetEl),
          behavior: "auto",
        })
      }
    }
    syncScrollOverflowAttributes(scroller)
  }, [display.displayValue, items, targetActiveValue])

  const getListScroller = useCallback(() => listRef.current, [])
  usePickerContainerActivation(centerTargetOption, listRef)
  useSyncScrollOverflowOnResize(getListScroller, items.length)

  const selectOption = usePickTimeItem(
    store,
    config.disabled,
    config.readOnly,
    config.closeOnSelect,
    actions.select,
    onSelectOption,
  )

  const handleScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      onScroll?.(event)
      syncScrollOverflowAttributes(event.currentTarget)
    },
    [onScroll],
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event)
      if (event.defaultPrevented || shouldIgnorePickerKeyEvent(event)) return
      if (event.altKey && event.key === "ArrowUp") {
        event.preventDefault()
        actions.requestClose()
        return
      }
      handleRovingKeyDown<HTMLElement>(event, {
        container: listRef.current,
        store,
        mode: "linear",
        itemSelector: DEFAULT_OPTION_SELECTOR,
        loop: false,
        pageStep: 10,
        horizontalKeys: "ignore",
        typeahead,
        fallbackToStoreActiveId: true,
        focusItem: CENTERED_LIST_FOCUS,
        activateOnEnter: true,
        activateOnSpace: true,
        onActivate: (item) => {
          const pickedValue = item.getAttribute("data-list-value")
          if (pickedValue !== null) selectOption(pickedValue, item.id)
        },
      })
    },
    [actions, onKeyDown, selectOption, store, typeahead],
  )

  const resolvedAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp === undefined ? config.labels.list : undefined)

  const listNode = (
    <div
      ref={mergedRef}
      role="listbox"
      aria-label={resolvedAriaLabel}
      aria-labelledby={ariaLabelledByProp}
      aria-readonly={config.readOnly ? "true" : undefined}
      data-slot={`${slotPrefix}-list`}
      data-surface={config.surface}
      data-bound={config.bound}
      data-readonly={config.readOnly ? "" : undefined}
      data-disabled={config.disabled ? "" : undefined}
      tabIndex={hasEnabledOptions ? -1 : 0}
      onScroll={handleScroll}
      onKeyDown={handleKeyDown}
      className={cn(
        "relative flex flex-col gap-0.5 overflow-y-auto overscroll-contain px-2 py-1 outline-none",
        isAdapted
          ? "min-h-0 flex-1 [--_tp-row-h:3rem]"
          : "max-h-60 [--_tp-row-h:2.25rem] any-pointer-coarse:[--_tp-row-h:2.75rem]",
        normalizedSurface === "drawer" && "max-h-72",
        "[--time-picker-fade-size:calc(var(--time-picker-list-row-height,var(--_tp-row-h))*0.75)]",
        OVERFLOW_FADE_MASK_CLASS,
        className,
      )}
      {...props}
    >
      {decoratedListItems.map((item) => (
        <TimeListOption
          key={item.entry.value}
          id={resolveOptionId(item.entry.value)}
          slotPrefix={slotPrefix}
          bound={config.bound}
          secondaryLabel={item.decoration?.secondaryLabel}
          customContent={
            children !== undefined
              ? children(toSlotDescriptor(item))
              : undefined
          }
          store={store}
          onPick={selectOption}
          onFocusOption={store.setActiveId}
          {...getCommonDecoratedProps(item)}
        />
      ))}
    </div>
  )

  if (isAdapted) {
    const ScrollBody = config.scrollBodyAdapter
    return (
      <ScrollBody className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {listNode}
      </ScrollBody>
    )
  }

  return listNode
}

const DEFAULT_TRIGGER_RENDER = <Button variant="outline" />

function hasTimeValue(value: TimeValue): value is string {
  return typeof value === "string" && value.length > 0
}

export type TimePickerTriggerBaseProps = PickerShellTriggerProps

export function TimePickerTriggerBase({
  render,
  nativeButton,
  disabled: disabledProp,
  "aria-invalid": ariaInvalidProp,
  "aria-required": ariaRequiredProp,
  className,
  ref,
  ...props
}: TimePickerTriggerBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const TriggerComponent = config.triggerAdapter ?? PickerShellTrigger

  const registerTriggerRef = useCallback(
    (node: HTMLElement | null) => actions.registerFocusTarget("trigger", node),
    [actions],
  )
  const mergedRef = useMergedRefs(registerTriggerRef, ref)

  const resolvedDisabled = disabledProp ?? config.disabled
  const resolvedAriaInvalid =
    ariaInvalidProp ?? (config.ariaInvalid ? true : undefined)
  const resolvedAriaRequired =
    ariaRequiredProp ?? (config.required ? true : undefined)
  const isInvalid =
    resolvedAriaInvalid === true || resolvedAriaInvalid === "true"

  return (
    <TriggerComponent
      ref={mergedRef}
      data-time-picker-part="trigger"
      data-readonly={config.readOnly ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      disabled={resolvedDisabled}
      aria-invalid={resolvedAriaInvalid}
      aria-required={resolvedAriaRequired}
      render={render ?? DEFAULT_TRIGGER_RENDER}
      nativeButton={
        nativeButton !== undefined
          ? nativeButton
          : render === undefined
            ? true
            : undefined
      }
      className={cn("justify-start font-normal tabular-nums", className)}
      {...props}
    />
  )
}

export type TimePickerValueBaseProps = Omit<
  PickerValueProps<TimeValue, string>,
  "dataSlot" | "value" | "open" | "hasValue" | "defaultFormat"
>

export function TimePickerValueBase({
  className,
  ...props
}: TimePickerValueBaseProps) {
  const config = useTimePickerConfig()
  const { committedValue, open } = useTimePickerCommitted()

  return (
    <PickerValue<TimeValue, string>
      dataSlot="time-picker-value"
      value={committedValue}
      open={open}
      hasValue={hasTimeValue}
      defaultFormat={config.format}
      className={cn("tabular-nums", className)}
      {...props}
    />
  )
}

export type TimePickerContentBaseProps = PickerShellContentProps

export function TimePickerContentBase({
  className,
  children,
  ...props
}: TimePickerContentBaseProps) {
  const config = useTimePickerConfig()

  return (
    <PickerShellContent
      data-time-picker-part="content"
      data-surface={config.surface}
      // overflow-x-auto: standalone popover caps width to viewport on narrow mobile; inner header/views/footer own horizontal and vertical padding.
      className={cn(
        "w-auto max-w-[calc(100vw-1rem)] overflow-x-auto p-0 has-[>[data-presets-layout=side]]:grid has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
        className,
      )}
      {...props}
    >
      <TimePickerContainerContext value="overlay">
        {children}
      </TimePickerContainerContext>
    </PickerShellContent>
  )
}

export type TimePickerPanelBaseProps = Omit<PickerShellPanelProps, "dataSlot">

export function TimePickerPanelBase({
  className,
  children,
  ref,
  ...props
}: TimePickerPanelBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()

  const registerPanelRef = useCallback(
    (node: HTMLDivElement | null) => actions.registerFocusTarget("panel", node),
    [actions],
  )
  const mergedRef = useMergedRefs(registerPanelRef, ref)

  return (
    <PickerShellPanel
      ref={mergedRef}
      dataSlot="time-picker-panel"
      data-readonly={config.readOnly ? "" : undefined}
      data-disabled={config.disabled ? "" : undefined}
      data-invalid={config.ariaInvalid ? "" : undefined}
      className={cn(
        "sm:has-[>[data-presets-layout=side]]:grid sm:has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
        className,
      )}
      {...props}
    >
      <TimePickerContainerContext value="inline">
        {children}
      </TimePickerContainerContext>
    </PickerShellPanel>
  )
}

export type TimePickerHeaderBaseProps = Omit<PickerShellHeaderProps, "dataSlot">

export function TimePickerHeaderBase({
  className,
  ...props
}: TimePickerHeaderBaseProps) {
  return (
    <PickerShellHeader
      dataSlot="time-picker-header"
      data-time-picker-part="header"
      className={cn("col-span-full", className)}
      {...props}
    />
  )
}

export type TimePickerTitleBaseProps = Omit<PickerShellTitleProps, "dataSlot">

export function TimePickerTitleBase(props: TimePickerTitleBaseProps) {
  return (
    <PickerShellTitle
      dataSlot="time-picker-title"
      data-time-picker-part="title"
      {...props}
    />
  )
}

export type TimePickerDescriptionBaseProps = Omit<
  PickerShellDescriptionProps,
  "dataSlot"
>

export function TimePickerDescriptionBase(
  props: TimePickerDescriptionBaseProps,
) {
  return (
    <PickerShellDescription
      dataSlot="time-picker-description"
      data-time-picker-part="description"
      {...props}
    />
  )
}

export type TimePickerCloseBaseProps = PickerShellCloseProps

export function TimePickerCloseBase(props: TimePickerCloseBaseProps) {
  return <PickerShellClose data-time-picker-part="close" {...props} />
}

export type TimePickerPresetsBaseProps = Omit<PickerPresetsProps, "dataSlot">

export function TimePickerPresetsBase(props: TimePickerPresetsBaseProps) {
  return <PickerPresets dataSlot="time-picker-presets" {...props} />
}

export interface TimePickerPresetResolveContext {
  readonly now: () => TimeParts
  readonly grid: TimeGrid
}

export interface TimePickerPresetBaseProps extends Omit<
  PickerPresetProps<TimeValue>,
  "dataSlot" | "value" | "resolveOnSelect" | "isActive" | "onSelectPreset"
> {
  readonly value?: TimeValue | undefined
  readonly resolveOnSelect?:
    ((context: TimePickerPresetResolveContext) => TimeValue) | undefined
}

export function TimePickerPresetBase({
  value,
  resolveOnSelect,
  disabled: disabledProp,
  children,
  ...props
}: TimePickerPresetBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()

  const normalizedStaticValue = useMemo<TimeValue | undefined>(() => {
    if (resolveOnSelect !== undefined || value === undefined) {
      return undefined
    }
    if (value === null) {
      return null
    }
    const parsed = parseTimeValue(value)
    if (parsed === null) {
      return undefined
    }
    return formatTimeValue(parsed, config.grid.granularity)
  }, [config.grid.granularity, resolveOnSelect, value])

  const isStaticPresetValid = useMemo(() => {
    if (resolveOnSelect !== undefined) {
      return true
    }
    if (value === undefined) {
      return false
    }
    if (value === null) {
      return !config.required
    }
    return isTimeEnabled(config.grid, value)
  }, [config.grid, config.required, resolveOnSelect, value])

  const isActive =
    resolveOnSelect === undefined &&
    normalizedStaticValue !== undefined &&
    display.displayValue === normalizedStaticValue

  const isDisabled =
    disabledProp ?? (config.disabled || config.readOnly || !isStaticPresetValid)

  const handleSelectPreset = useCallback(() => {
    if (config.disabled || config.readOnly) {
      return
    }
    if (resolveOnSelect !== undefined) {
      const resolved = resolveOnSelect({
        now: () => readCurrentWallTimeParts(config.getNow),
        grid: config.grid,
      })
      if (resolved === null) {
        if (!config.required) {
          actions.select(null, { close: config.closeOnSelect })
        }
        return
      }
      if (!isTimeEnabled(config.grid, resolved)) {
        return
      }
      const parsed = parseTimeValue(resolved)
      if (parsed === null) {
        return
      }
      actions.select(formatTimeValue(parsed, config.grid.granularity), {
        close: config.closeOnSelect,
      })
      return
    }
    if (normalizedStaticValue === undefined || !isStaticPresetValid) {
      return
    }
    actions.select(normalizedStaticValue, { close: config.closeOnSelect })
  }, [
    actions,
    config.closeOnSelect,
    config.disabled,
    config.getNow,
    config.grid,
    config.readOnly,
    config.required,
    isStaticPresetValid,
    normalizedStaticValue,
    resolveOnSelect,
  ])

  const defaultLabel: ReactNode =
    children ??
    (normalizedStaticValue != null
      ? config.format(normalizedStaticValue)
      : null)

  return (
    <PickerPreset<TimeValue>
      dataSlot="time-picker-preset"
      value={normalizedStaticValue}
      isActive={isActive}
      disabled={isDisabled}
      onSelectPreset={handleSelectPreset}
      {...props}
    >
      {defaultLabel}
    </PickerPreset>
  )
}

export type TimePickerNowBaseProps = Omit<
  ComponentProps<typeof Button>,
  "className"
> & {
  readonly className?: string | undefined
}

type NowButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

type NowButtonMouseDownEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onMouseDown"]>
>[0]

export function TimePickerNowBase({
  variant = "ghost",
  size,
  disabled: disabledProp,
  onClick,
  onMouseDown,
  className,
  children,
  ...props
}: TimePickerNowBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const shell = usePickerShellChrome()
  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"
  const resolvedSize = size ?? (isAdapted ? "default" : "sm")
  const isDisabled =
    disabledProp ??
    (config.disabled || config.readOnly || config.firstEnabled === null)

  const handleMouseDown = (event: NowButtonMouseDownEvent) => {
    onMouseDown?.(event)
    if (
      !event.defaultPrevented &&
      event.button === 0 &&
      shell.actions.hasRegisteredPendingInputs()
    ) {
      event.preventDefault()
    }
  }

  const handleClick = (event: NowButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      actions.now()
    }
  }

  return (
    <Button
      data-slot="time-picker-now"
      data-surface={config.surface}
      data-time-picker-discard-input=""
      variant={variant}
      size={resolvedSize}
      disabled={isDisabled}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      className={cn(
        "any-pointer-coarse:min-h-11",
        isAdapted && "min-h-11 px-3",
        className,
      )}
      {...props}
    >
      {children ?? config.labels.now}
    </Button>
  )
}

export type TimePickerActionBaseProps = PickerActionProps

type ActionClickEvent = Parameters<NonNullable<PickerActionProps["onClick"]>>[0]

export function TimePickerApplyBase({
  disabled: disabledProp,
  onClick,
  children,
  ...props
}: TimePickerActionBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.commit()
    }
  }

  return (
    <PickerApply
      disabled={
        disabledProp ??
        (config.disabled || config.readOnly || !display.canCommit)
      }
      onClick={handleClick}
      {...props}
    >
      {children ?? config.labels.apply}
    </PickerApply>
  )
}

export function TimePickerClearBase({
  disabled: disabledProp,
  onClick,
  children,
  ...props
}: TimePickerActionBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.clear()
    }
  }

  return (
    <PickerClear
      disabled={
        disabledProp ??
        (config.disabled || config.readOnly || !display.canClear)
      }
      onClick={handleClick}
      {...props}
    >
      {children ?? config.labels.clear}
    </PickerClear>
  )
}

export function TimePickerResetBase({
  disabled: disabledProp,
  onClick,
  children,
  ...props
}: TimePickerActionBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.reset()
    }
  }

  return (
    <PickerReset
      disabled={
        disabledProp ??
        (config.disabled || config.readOnly || !display.canReset)
      }
      onClick={handleClick}
      {...props}
    >
      {children ?? config.labels.reset}
    </PickerReset>
  )
}

export function TimePickerCancelBase({
  onClick,
  children,
  ...props
}: TimePickerActionBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.cancel()
    }
  }

  return (
    <PickerCancel onClick={handleClick} {...props}>
      {children ?? config.labels.cancel}
    </PickerCancel>
  )
}

const DEFAULT_TIME_PICKER_FOOTER_ACTIONS = (
  <>
    <TimePickerClearBase className="me-auto" />
    <TimePickerApplyBase />
  </>
)

export type TimePickerFooterBaseProps = PickerFooterProps

export function TimePickerFooterBase({
  children,
  ...props
}: TimePickerFooterBaseProps) {
  return (
    <PickerFooter {...props}>
      {children ?? DEFAULT_TIME_PICKER_FOOTER_ACTIONS}
    </PickerFooter>
  )
}
