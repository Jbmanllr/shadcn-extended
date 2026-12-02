"use client"

import { useCallback } from "react"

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
  IMMEDIATE_COMMIT_DEFAULTS,
  SINGLE_DATE_DEFAULT_MONTHS,
  areDatesEqual,
  formatDateValue,
  resolveDatePresetMonth,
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

export type ResponsiveDatePickerProps<TBreakpoint extends string = Breakpoint> =
  DatePickerRootSharedProps<Date | undefined, TBreakpoint>

function isSingleDateEmpty(value: Date | undefined): boolean {
  return value === undefined
}

function hasSingleDateValue(value: Date | undefined): value is Date {
  return value !== undefined
}

function getSingleInitialMonthDate(value: Date | undefined): Date | undefined {
  return value
}

/**
 * 3-way responsive single-date picker (`Date | undefined`) composing Tier 1
 * `ResponsivePopover` and `date-picker-base` around unmodified host `Calendar`
 * (`react-day-picker` v10). Defaults `numberOfMonths` to `1` and `commitMode`
 * to `"immediate"` across `"popover"`, `"drawer"`, and `"sheet"`, with full
 * opt-in `"staged"` Selection Commit support.
 */
export function ResponsiveDatePicker<TBreakpoint extends string = Breakpoint>(
  props: ResponsiveDatePickerProps<TBreakpoint>,
) {
  const isControlled = Object.prototype.hasOwnProperty.call(props, "value")
  const { required = false, ...rest } = props

  const isDraftValid = useCallback(
    (draft: Date | undefined) => (required ? draft !== undefined : true),
    [required],
  )

  return (
    <DatePickerRootBase<"single", TBreakpoint>
      {...rest}
      mode="single"
      required={required}
      isControlled={isControlled}
      emptyValue={undefined}
      defaultCommitMode={IMMEDIATE_COMMIT_DEFAULTS}
      defaultNumberOfMonths={SINGLE_DATE_DEFAULT_MONTHS}
      isEqual={areDatesEqual}
      isEmpty={isSingleDateEmpty}
      isDraftValid={isDraftValid}
      getInitialMonthDate={getSingleInitialMonthDate}
      resolvePresetMonth={resolveDatePresetMonth}
    />
  )
}

export type ResponsiveDatePickerTriggerProps = Omit<
  DatePickerTriggerBaseProps,
  "mode"
>

export function ResponsiveDatePickerTrigger({
  ...props
}: ResponsiveDatePickerTriggerProps) {
  return <DatePickerTriggerBase mode="single" {...props} />
}

export type ResponsiveDatePickerValueProps = DatePickerValueSharedProps<
  Date | undefined,
  Date
>

/**
 * Displays the committed `Date` formatted via `date-picker-base`'s cached
 * `Intl.DateTimeFormat` honoring `locale` and IANA `timeZone`, with `format`
 * and `children` overrides and zero hardcoded English strings. Always reads
 * `committedValue` so staged edits never cause background trigger flicker.
 */
export function ResponsiveDatePickerValue(
  props: ResponsiveDatePickerValueProps,
) {
  return (
    <DatePickerValueBase<"single", Date>
      mode="single"
      dataSlot="date-picker-value"
      hasValue={hasSingleDateValue}
      defaultFormat={formatDateValue}
      {...props}
    />
  )
}

export type ResponsiveDatePickerContentProps = Omit<
  DatePickerContentBaseProps,
  "mode"
>

export function ResponsiveDatePickerContent({
  ...props
}: ResponsiveDatePickerContentProps) {
  return <DatePickerContentBase mode="single" {...props} />
}

export type ResponsiveDatePickerHeaderProps = DatePickerHeaderBaseProps

export function ResponsiveDatePickerHeader({
  ...props
}: ResponsiveDatePickerHeaderProps) {
  return <DatePickerHeaderBase {...props} />
}

export type ResponsiveDatePickerTitleProps = Omit<
  DatePickerTitleBaseProps,
  "mode"
>

export function ResponsiveDatePickerTitle({
  ...props
}: ResponsiveDatePickerTitleProps) {
  return <DatePickerTitleBase mode="single" {...props} />
}

export type ResponsiveDatePickerDescriptionProps = Omit<
  DatePickerDescriptionBaseProps,
  "mode"
>

export function ResponsiveDatePickerDescription({
  ...props
}: ResponsiveDatePickerDescriptionProps) {
  return <DatePickerDescriptionBase mode="single" {...props} />
}

export type ResponsiveDatePickerCloseProps = Omit<
  DatePickerCloseBaseProps,
  "mode"
>

export function ResponsiveDatePickerClose({
  ...props
}: ResponsiveDatePickerCloseProps) {
  return <DatePickerCloseBase mode="single" {...props} />
}

export type ResponsiveDatePickerPresetsProps = DatePickerPresetsBaseProps

export function ResponsiveDatePickerPresets({
  ...props
}: ResponsiveDatePickerPresetsProps) {
  return <DatePickerPresetsBase {...props} />
}

export type ResponsiveDatePickerPresetProps = DatePickerPresetBaseProps<Date>

export function ResponsiveDatePickerPreset({
  ...props
}: ResponsiveDatePickerPresetProps) {
  return <DatePickerPresetBase<"single"> mode="single" {...props} />
}

export type ResponsiveDatePickerCalendarProps = DatePickerCalendarBaseProps

export function ResponsiveDatePickerCalendar({
  ...props
}: ResponsiveDatePickerCalendarProps) {
  const { state, actions } = useDatePickerBase("single")
  const commit = useSelectionCommitContext<Date | undefined>()

  const handleSelect = useCallback(
    (next: Date | undefined) => {
      commit.actions.select(next)
      if (commit.state.mode === "staged") {
        actions.announce(next)
      }
    },
    [actions, commit.actions, commit.state.mode],
  )

  return (
    <DatePickerCalendarAdapter
      {...props}
      selection={{
        mode: "single",
        required: state.required,
        selected: commit.state.value,
        onSelect: handleSelect,
      }}
    />
  )
}

export type ResponsiveDatePickerFooterProps = DatePickerFooterBaseProps

export function ResponsiveDatePickerFooter({
  ...props
}: ResponsiveDatePickerFooterProps) {
  return <DatePickerFooterBase {...props} />
}

export type ResponsiveDatePickerApplyProps = DatePickerActionBaseProps

export function ResponsiveDatePickerApply({
  ...props
}: ResponsiveDatePickerApplyProps) {
  return <DatePickerApplyBase {...props} />
}

export type ResponsiveDatePickerClearProps = DatePickerActionBaseProps

export function ResponsiveDatePickerClear({
  ...props
}: ResponsiveDatePickerClearProps) {
  return <DatePickerClearBase {...props} />
}

export type ResponsiveDatePickerResetProps = DatePickerActionBaseProps

export function ResponsiveDatePickerReset({
  ...props
}: ResponsiveDatePickerResetProps) {
  return <DatePickerResetBase {...props} />
}

export type ResponsiveDatePickerCancelProps = DatePickerActionBaseProps

export function ResponsiveDatePickerCancel({
  ...props
}: ResponsiveDatePickerCancelProps) {
  return <DatePickerCancelBase {...props} />
}
