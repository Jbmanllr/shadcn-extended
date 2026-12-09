"use client"

import { useCallback, useMemo, type Ref } from "react"
import type { DateRange, PropsRange } from "react-day-picker"

import type { DatePickerCalendarBaseProps } from "@/components/ui/calendar-adapter"
import {
  DatePickerApplyBase,
  DatePickerCalendarAdapter,
  DatePickerCancelBase,
  DatePickerClearBase,
  DatePickerCloseBase,
  DatePickerContentBase,
  DatePickerDescriptionBase,
  DatePickerFooterBase,
  DatePickerHeaderBase,
  DatePickerPresetBase,
  DatePickerPresetsBase,
  DatePickerResetBase,
  DatePickerRootBase,
  DatePickerTitleBase,
  DatePickerTriggerBase,
  DatePickerValueBase,
  isOrderedDateRange,
  useDatePickerBaseActions,
  useDatePickerBaseHook,
  useDatePickerBaseMeta,
  useDatePickerSelectionValue,
  type DatePickerActionBaseProps,
  type DatePickerCalendarSelectionProps,
  type DatePickerCloseBaseProps,
  type DatePickerContentBaseProps,
  type DatePickerDescriptionBaseProps,
  type DatePickerFooterBaseProps,
  type DatePickerFormValueFormat,
  type DatePickerHeaderBaseProps,
  type DatePickerHookBaseActions,
  type DatePickerHookBaseMeta,
  type DatePickerHookBaseState,
  type DatePickerPresetBaseProps,
  type DatePickerPresetsBaseProps,
  type DatePickerRootSharedProps,
  type DatePickerTitleBaseProps,
  type DatePickerTriggerBaseProps,
  type DatePickerValueSharedProps,
} from "@/components/ui/date-picker-base"
import {
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  areDateRangesEqual,
} from "@/components/ui/selection-commit"
import {
  DATE_RANGE_DEFAULT_MONTHS,
  formatDateRangeValue,
  resolveDateRangePresetMonth,
} from "@/lib/date-picker-helpers"
import { isValidDate, normalizeTimeZone } from "@systheme/time/dst"
import type { Breakpoint } from "@/lib/responsive-engine"

export type { DatePickerFormValueFormat }

/** Active state returned by `useDateRangePicker()`, including `isPartial` for **Partial Selection**. */
export interface DateRangePickerHookState extends DatePickerHookBaseState<
  DateRange | undefined
> {
  /** True when only one bound (`from` or `to`) is currently selected (**Partial Selection**). */
  readonly isPartial: boolean
}

/** Imperative actions returned by `useDateRangePicker()`. */
export type DateRangePickerHookActions = DatePickerHookBaseActions<
  DateRange | undefined
>
/** Configuration metadata returned by `useDateRangePicker()`. */
export type DateRangePickerHookMeta = DatePickerHookBaseMeta

/** Return shape of `useDateRangePicker()`. */
export interface UseDateRangePickerResult {
  readonly state: DateRangePickerHookState
  readonly actions: DateRangePickerHookActions
  readonly meta: DateRangePickerHookMeta
}

/** Reads state, actions, and metadata inside `<SysthemeDateRangePicker>`. */
export function useDateRangePicker(): UseDateRangePickerResult {
  const base = useDatePickerBaseHook("range")
  const activeRange = base.state.value
  const isPartial =
    activeRange !== undefined &&
    isValidDate(activeRange.from) !== isValidDate(activeRange.to)

  const state = useMemo<DateRangePickerHookState>(
    () => ({ ...base.state, isPartial }),
    [base.state, isPartial],
  )

  return useMemo(
    () => ({ state, actions: base.actions, meta: base.meta }),
    [base.actions, base.meta, state],
  )
}

/** Props for `<SysthemeDateRangePicker>`. */
export interface SysthemeDateRangePickerProps<
  TBreakpoint extends string = Breakpoint,
> extends DatePickerRootSharedProps<DateRange | undefined, TBreakpoint> {
  /** Form field name for the committed start (`from`) date. */
  readonly startName?: string | undefined
  /** Form field name for the committed end (`to`) date. */
  readonly endName?: string | undefined
  /** Ref attached to the start (`from`) hidden `<input>`. */
  readonly startInputRef?: Ref<HTMLInputElement> | undefined
  /** Ref attached to the end (`to`) hidden `<input>`. */
  readonly endInputRef?: Ref<HTMLInputElement> | undefined
}

function isDateRangeEmpty(value: DateRange | undefined): boolean {
  return (
    value === undefined || (!isValidDate(value.from) && !isValidDate(value.to))
  )
}

function hasDateRangeValue(value: DateRange | undefined): value is DateRange {
  return value !== undefined && isValidDate(value.from)
}

function getRangeInitialMonthDate(
  value: DateRange | undefined,
): Date | undefined {
  if (isValidDate(value?.from)) {
    return value.from
  }
  if (isValidDate(value?.to)) {
    return value.to
  }
  return undefined
}

/**
 * Date-range picker adapting across `"popover"` (**Native Surface**), **Drawer**,
 * and **Sheet** with staged **Selection Commit** defaults on adapted Surfaces
 * and **Partial Selection** guards preventing incomplete range commits.
 */
export function SysthemeDateRangePicker<
  TBreakpoint extends string = Breakpoint,
>(props: SysthemeDateRangePickerProps<TBreakpoint>) {
  const isControlled = Object.hasOwn(props, "value")
  const { required = false, ...rest } = props
  const resolvedTimeZone = normalizeTimeZone(rest.timeZone)

  const isDraftValid = useCallback(
    (draft: DateRange | undefined) => {
      if (
        draft === undefined ||
        (draft.from === undefined && draft.to === undefined)
      ) {
        return !required
      }
      return isOrderedDateRange(draft, resolvedTimeZone)
    },
    [required, resolvedTimeZone],
  )

  return (
    <DatePickerRootBase<"range", TBreakpoint>
      {...rest}
      mode="range"
      required={required}
      isControlled={isControlled}
      emptyValue={undefined}
      defaultCommitMode={STAGED_ADAPTED_COMMIT_DEFAULTS}
      defaultNumberOfMonths={DATE_RANGE_DEFAULT_MONTHS}
      isEqual={areDateRangesEqual}
      isEmpty={isDateRangeEmpty}
      isDraftValid={isDraftValid}
      getInitialMonthDate={getRangeInitialMonthDate}
      resolvePresetMonth={resolveDateRangePresetMonth}
    />
  )
}

/** Props for `<SysthemeDateRangePickerTrigger>`. */
export type SysthemeDateRangePickerTriggerProps = Omit<
  DatePickerTriggerBaseProps,
  "mode"
>

/** Trigger button opening `<SysthemeDateRangePickerContent>`. */
export function SysthemeDateRangePickerTrigger({
  ...props
}: SysthemeDateRangePickerTriggerProps) {
  return <DatePickerTriggerBase mode="range" {...props} />
}

/** Props for `<SysthemeDateRangePickerValue>`. */
export type SysthemeDateRangePickerValueProps = DatePickerValueSharedProps<
  DateRange | undefined,
  DateRange
>

/** Formatted readout of the committed date range inside `<SysthemeDateRangePickerTrigger>`. */
export function SysthemeDateRangePickerValue(
  props: SysthemeDateRangePickerValueProps,
) {
  return (
    <DatePickerValueBase<"range", DateRange>
      mode="range"
      dataSlot="date-range-picker-value"
      hasValue={hasDateRangeValue}
      defaultFormat={formatDateRangeValue}
      {...props}
    />
  )
}

/** Props for `<SysthemeDateRangePickerContent>`. */
export type SysthemeDateRangePickerContentProps = Omit<
  DatePickerContentBaseProps,
  "mode"
>

/** Adaptive overlay container rendering the range calendar on `"popover"`, **Drawer**, or **Sheet**. */
export function SysthemeDateRangePickerContent({
  ...props
}: SysthemeDateRangePickerContentProps) {
  return <DatePickerContentBase mode="range" {...props} />
}

/** Props for `<SysthemeDateRangePickerHeader>`. */
export type SysthemeDateRangePickerHeaderProps = DatePickerHeaderBaseProps
/** Header region for `<SysthemeDateRangePickerTitle>` and `<SysthemeDateRangePickerDescription>`. */
export const SysthemeDateRangePickerHeader = DatePickerHeaderBase

/** Props for `<SysthemeDateRangePickerTitle>`. */
export type SysthemeDateRangePickerTitleProps = Omit<
  DatePickerTitleBaseProps,
  "mode"
>

/** Accessible title for the date-range picker overlay. */
export function SysthemeDateRangePickerTitle({
  ...props
}: SysthemeDateRangePickerTitleProps) {
  return <DatePickerTitleBase mode="range" {...props} />
}

/** Props for `<SysthemeDateRangePickerDescription>`. */
export type SysthemeDateRangePickerDescriptionProps = Omit<
  DatePickerDescriptionBaseProps,
  "mode"
>

/** Accessible description for the date-range picker overlay. */
export function SysthemeDateRangePickerDescription({
  ...props
}: SysthemeDateRangePickerDescriptionProps) {
  return <DatePickerDescriptionBase mode="range" {...props} />
}

/** Props for `<SysthemeDateRangePickerClose>`. */
export type SysthemeDateRangePickerCloseProps = Omit<
  DatePickerCloseBaseProps,
  "mode"
>

/** Overlay close button for `<SysthemeDateRangePickerContent>`. */
export function SysthemeDateRangePickerClose({
  ...props
}: SysthemeDateRangePickerCloseProps) {
  return <DatePickerCloseBase mode="range" {...props} />
}

/** Props for `<SysthemeDateRangePickerPresets>`. */
export type SysthemeDateRangePickerPresetsProps = DatePickerPresetsBaseProps
/** Container grouping `<SysthemeDateRangePickerPreset>` shortcuts. */
export const SysthemeDateRangePickerPresets = DatePickerPresetsBase

/** Props for `<SysthemeDateRangePickerPreset>`. */
export type SysthemeDateRangePickerPresetProps =
  DatePickerPresetBaseProps<DateRange>

/** Quick-select date-range preset button (e.g. Last 7 days). */
export function SysthemeDateRangePickerPreset({
  ...props
}: SysthemeDateRangePickerPresetProps) {
  return <DatePickerPresetBase<"range"> mode="range" {...props} />
}

/** Props for `<SysthemeDateRangePickerCalendar>`. */
export type SysthemeDateRangePickerCalendarProps =
  DatePickerCalendarBaseProps & {
    /** Disallows selecting ranges that span disabled dates. */
    readonly excludeDisabled?: PropsRange["excludeDisabled"]
    /** Resets the active range when clicking inside an existing selection. Defaults to `true`. */
    readonly resetOnSelect?: PropsRange["resetOnSelect"]
    /** Minimum number of nights/days required for a valid range. */
    readonly min?: PropsRange["min"]
    /** Maximum number of nights/days permitted for a valid range. */
    readonly max?: PropsRange["max"]
  }

/** Multi-month range calendar grid bound to `<SysthemeDateRangePicker>`. */
export function SysthemeDateRangePickerCalendar({
  excludeDisabled,
  resetOnSelect = true,
  min,
  max,
  ...props
}: SysthemeDateRangePickerCalendarProps) {
  const meta = useDatePickerBaseMeta("range")
  const actions = useDatePickerBaseActions("range")
  const selectedValue = useDatePickerSelectionValue("range")

  const fromEpochMs = isValidDate(selectedValue?.from)
    ? selectedValue.from.getTime()
    : undefined
  const toEpochMs = isValidDate(selectedValue?.to)
    ? selectedValue.to.getTime()
    : undefined

  const selection = useMemo<DatePickerCalendarSelectionProps>(
    () => ({
      mode: "range",
      required: meta.required,
      selected:
        fromEpochMs !== undefined || toEpochMs !== undefined
          ? {
              from:
                fromEpochMs !== undefined ? new Date(fromEpochMs) : undefined,
              to: toEpochMs !== undefined ? new Date(toEpochMs) : undefined,
            }
          : undefined,
      onSelect: actions.select,
      excludeDisabled,
      resetOnSelect,
      min,
      max,
    }),
    [
      actions.select,
      excludeDisabled,
      fromEpochMs,
      max,
      meta.required,
      min,
      resetOnSelect,
      toEpochMs,
    ],
  )

  return <DatePickerCalendarAdapter {...props} selection={selection} />
}

/** Props for `<SysthemeDateRangePickerFooter>`. */
export type SysthemeDateRangePickerFooterProps = DatePickerFooterBaseProps
/** Footer container for commit, **Clear**, **Reset**, and cancel actions. */
export const SysthemeDateRangePickerFooter = DatePickerFooterBase

/** Props for `<SysthemeDateRangePickerApply>`. */
export type SysthemeDateRangePickerApplyProps = DatePickerActionBaseProps
/** Confirms the active **Staged Draft** and closes the overlay. */
export const SysthemeDateRangePickerApply = DatePickerApplyBase

/** Props for `<SysthemeDateRangePickerClear>`. */
export type SysthemeDateRangePickerClearProps = DatePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const SysthemeDateRangePickerClear = DatePickerClearBase

/** Props for `<SysthemeDateRangePickerReset>`. */
export type SysthemeDateRangePickerResetProps = DatePickerActionBaseProps
/** Restores `resetValue ?? defaultValue ?? empty` (**Reset**) without closing the overlay. */
export const SysthemeDateRangePickerReset = DatePickerResetBase

/** Props for `<SysthemeDateRangePickerCancel>`. */
export type SysthemeDateRangePickerCancelProps = DatePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const SysthemeDateRangePickerCancel = DatePickerCancelBase
