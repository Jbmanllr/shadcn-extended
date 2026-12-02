"use client"

import { useCallback } from "react"
import type { DateRange, PropsRange } from "react-day-picker"

import {
  DATE_RANGE_DEFAULT_MONTHS,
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
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  areDateRangesEqual,
  formatDateRangeValue,
  resolveDateRangePresetMonth,
  useDatePickerBase,
  type DatePickerActionBaseProps,
  type DatePickerCalendarBaseProps,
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
import { useSelectionCommitContext } from "@/components/ui/selection-commit"
import type { Breakpoint } from "@/lib/responsive-engine"

export type ResponsiveDateRangePickerProps<
  TBreakpoint extends string = Breakpoint,
> = DatePickerRootSharedProps<DateRange | undefined, TBreakpoint>

function isDateRangeEmpty(value: DateRange | undefined): boolean {
  return (
    value === undefined || (value.from === undefined && value.to === undefined)
  )
}

function hasDateRangeValue(value: DateRange | undefined): value is DateRange {
  return value !== undefined && value.from !== undefined
}

function isDateRangeComplete(value: DateRange | undefined): boolean {
  return value?.from !== undefined && value?.to !== undefined
}

function isHalfRange(value: DateRange | undefined): boolean {
  return value?.from !== undefined && value?.to === undefined
}

function getRangeInitialMonthDate(
  value: DateRange | undefined,
): Date | undefined {
  return value?.from ?? value?.to
}

/**
 * 3-way responsive date-range picker (`DateRange | undefined`) composing Tier 1
 * `ResponsivePopover` and `date-picker-base` around unmodified host `Calendar`
 * (`react-day-picker` v10). Defaults `numberOfMonths` to `{ popover: 2,
 * drawer: 1, sheet: 1 }`, `commitMode` to `{ native: "immediate", drawer:
 * "staged", sheet: "staged" }`, and protects incomplete half-ranges across both
 * immediate and staged Selection Commit flows.
 */
export function ResponsiveDateRangePicker<
  TBreakpoint extends string = Breakpoint,
>(props: ResponsiveDateRangePickerProps<TBreakpoint>) {
  const isControlled = Object.prototype.hasOwnProperty.call(props, "value")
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

/**
 * Displays the committed `DateRange` formatted via `date-picker-base`'s cached
 * `Intl.DateTimeFormat.formatRange` honoring `locale` and IANA `timeZone`, with
 * `format` and `children` overrides and zero hardcoded English strings. Always
 * reads `committedValue` so transient half-ranges and staged edits never cause
 * background trigger flicker.
 */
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

export function ResponsiveDateRangePickerHeader({
  ...props
}: ResponsiveDateRangePickerHeaderProps) {
  return <DatePickerHeaderBase {...props} />
}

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

export function ResponsiveDateRangePickerPresets({
  ...props
}: ResponsiveDateRangePickerPresetsProps) {
  return <DatePickerPresetsBase {...props} />
}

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

  return (
    <DatePickerCalendarAdapter
      {...props}
      selection={{
        mode: "range",
        required: state.required,
        selected: commit.state.value,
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

export function ResponsiveDateRangePickerFooter({
  ...props
}: ResponsiveDateRangePickerFooterProps) {
  return <DatePickerFooterBase {...props} />
}

export type ResponsiveDateRangePickerApplyProps = DatePickerActionBaseProps

export function ResponsiveDateRangePickerApply({
  ...props
}: ResponsiveDateRangePickerApplyProps) {
  return <DatePickerApplyBase {...props} />
}

export type ResponsiveDateRangePickerClearProps = DatePickerActionBaseProps

export function ResponsiveDateRangePickerClear({
  ...props
}: ResponsiveDateRangePickerClearProps) {
  return <DatePickerClearBase {...props} />
}

export type ResponsiveDateRangePickerResetProps = DatePickerActionBaseProps

export function ResponsiveDateRangePickerReset({
  ...props
}: ResponsiveDateRangePickerResetProps) {
  return <DatePickerResetBase {...props} />
}

export type ResponsiveDateRangePickerCancelProps = DatePickerActionBaseProps

export function ResponsiveDateRangePickerCancel({
  ...props
}: ResponsiveDateRangePickerCancelProps) {
  return <DatePickerCancelBase {...props} />
}
