"use client"

import { useCallback } from "react"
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
  useDatePickerBase,
  type DatePickerActionBaseProps,
  type DatePickerCloseBaseProps,
  type DatePickerContentBaseProps,
  type DatePickerDescriptionBaseProps,
  type DatePickerFooterBaseProps,
  type DatePickerHeaderBaseProps,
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
  useSelectionCommitContext,
} from "@/components/ui/selection-commit"
import {
  DATE_RANGE_DEFAULT_MONTHS,
  formatDateRangeValue,
  resolveDateRangePresetMonth,
} from "@/lib/date-picker-helpers"
import { isValidDate } from "@/lib/datetime-helpers"
import type { Breakpoint } from "@/lib/responsive-engine"

export type ResponsiveDateRangePickerProps<
  TBreakpoint extends string = Breakpoint,
> = DatePickerRootSharedProps<DateRange | undefined, TBreakpoint>

function isDateRangeEmpty(value: DateRange | undefined): boolean {
  return (
    value === undefined || (!isValidDate(value.from) && !isValidDate(value.to))
  )
}

function hasDateRangeValue(value: DateRange | undefined): value is DateRange {
  return value !== undefined && isValidDate(value.from)
}

function isDateRangeComplete(value: DateRange | undefined): boolean {
  return isValidDate(value?.from) && isValidDate(value?.to)
}

function isHalfRange(value: DateRange | undefined): boolean {
  return isValidDate(value?.from) && !isValidDate(value?.to)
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

export function ResponsiveDateRangePicker<
  TBreakpoint extends string = Breakpoint,
>(props: ResponsiveDateRangePickerProps<TBreakpoint>) {
  const isControlled = Object.hasOwn(props, "value")
  const { required = false, ...rest } = props

  const isDraftValid = useCallback(
    (draft: DateRange | undefined) => {
      if (isDateRangeEmpty(draft)) {
        return !required
      }
      return isDateRangeComplete(draft)
    },
    [required],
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

export type ResponsiveDateRangePickerTriggerProps = Omit<
  DatePickerTriggerBaseProps,
  "mode"
>

export function ResponsiveDateRangePickerTrigger({
  ...props
}: ResponsiveDateRangePickerTriggerProps) {
  return <DatePickerTriggerBase mode="range" {...props} />
}

export type ResponsiveDateRangePickerValueProps = DatePickerValueSharedProps<
  DateRange | undefined,
  DateRange
>

export function ResponsiveDateRangePickerValue(
  props: ResponsiveDateRangePickerValueProps,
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

export type ResponsiveDateRangePickerContentProps = Omit<
  DatePickerContentBaseProps,
  "mode"
>

export function ResponsiveDateRangePickerContent({
  ...props
}: ResponsiveDateRangePickerContentProps) {
  return <DatePickerContentBase mode="range" {...props} />
}

export type ResponsiveDateRangePickerHeaderProps = DatePickerHeaderBaseProps
export const ResponsiveDateRangePickerHeader = DatePickerHeaderBase

export type ResponsiveDateRangePickerTitleProps = Omit<
  DatePickerTitleBaseProps,
  "mode"
>

export function ResponsiveDateRangePickerTitle({
  ...props
}: ResponsiveDateRangePickerTitleProps) {
  return <DatePickerTitleBase mode="range" {...props} />
}

export type ResponsiveDateRangePickerDescriptionProps = Omit<
  DatePickerDescriptionBaseProps,
  "mode"
>

export function ResponsiveDateRangePickerDescription({
  ...props
}: ResponsiveDateRangePickerDescriptionProps) {
  return <DatePickerDescriptionBase mode="range" {...props} />
}

export type ResponsiveDateRangePickerCloseProps = Omit<
  DatePickerCloseBaseProps,
  "mode"
>

export function ResponsiveDateRangePickerClose({
  ...props
}: ResponsiveDateRangePickerCloseProps) {
  return <DatePickerCloseBase mode="range" {...props} />
}

export type ResponsiveDateRangePickerPresetsProps = DatePickerPresetsBaseProps
export const ResponsiveDateRangePickerPresets = DatePickerPresetsBase

export type ResponsiveDateRangePickerPresetProps =
  DatePickerPresetBaseProps<DateRange>

export function ResponsiveDateRangePickerPreset({
  ...props
}: ResponsiveDateRangePickerPresetProps) {
  return <DatePickerPresetBase<"range"> mode="range" {...props} />
}

export type ResponsiveDateRangePickerCalendarProps =
  DatePickerCalendarBaseProps & {
    readonly excludeDisabled?: PropsRange["excludeDisabled"]
    readonly resetOnSelect?: PropsRange["resetOnSelect"]
    readonly min?: PropsRange["min"]
    readonly max?: PropsRange["max"]
  }

export function ResponsiveDateRangePickerCalendar({
  excludeDisabled,
  resetOnSelect = true,
  min,
  max,
  ...props
}: ResponsiveDateRangePickerCalendarProps) {
  const { state, actions } = useDatePickerBase("range")
  const commit = useSelectionCommitContext<DateRange | undefined>()

  const handleSelect = useCallback(
    (next: DateRange | undefined) => {
      commit.actions.select(next)
      if (commit.state.mode === "staged" || isHalfRange(next)) {
        actions.announce(next)
      }
    },
    [actions, commit.actions, commit.state.mode],
  )

  const selectedRange =
    commit.state.value !== undefined &&
    (isValidDate(commit.state.value.from) || isValidDate(commit.state.value.to))
      ? {
          from: isValidDate(commit.state.value.from)
            ? commit.state.value.from
            : undefined,
          to: isValidDate(commit.state.value.to)
            ? commit.state.value.to
            : undefined,
        }
      : undefined

  return (
    <DatePickerCalendarAdapter
      {...props}
      selection={{
        mode: "range",
        required: state.required,
        selected: selectedRange,
        onSelect: handleSelect,
        excludeDisabled,
        resetOnSelect,
        min,
        max,
      }}
    />
  )
}

export type ResponsiveDateRangePickerFooterProps = DatePickerFooterBaseProps
export const ResponsiveDateRangePickerFooter = DatePickerFooterBase

export type ResponsiveDateRangePickerApplyProps = DatePickerActionBaseProps
export const ResponsiveDateRangePickerApply = DatePickerApplyBase

export type ResponsiveDateRangePickerClearProps = DatePickerActionBaseProps
export const ResponsiveDateRangePickerClear = DatePickerClearBase

export type ResponsiveDateRangePickerResetProps = DatePickerActionBaseProps
export const ResponsiveDateRangePickerReset = DatePickerResetBase

export type ResponsiveDateRangePickerCancelProps = DatePickerActionBaseProps
export const ResponsiveDateRangePickerCancel = DatePickerCancelBase
