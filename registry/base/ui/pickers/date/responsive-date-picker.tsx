"use client"

import { useCallback, useMemo, type Ref } from "react"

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
  type UseDatePickerBaseResult,
} from "@/components/ui/date-picker-base"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  areDatesEqual,
} from "@/components/ui/selection-commit"
import { formatDateValue } from "@/lib/calendar-date-helpers"
import {
  SINGLE_DATE_DEFAULT_MONTHS,
  resolveDatePresetMonth,
} from "@/lib/date-picker-helpers"
import { isValidDate } from "@shadcn-extended/time/dst"
import type { Breakpoint } from "@/lib/responsive-engine"

export type { DatePickerFormValueFormat }

export type DatePickerHookState = DatePickerHookBaseState<Date | undefined>
export type DatePickerHookActions = DatePickerHookBaseActions<Date | undefined>
export type DatePickerHookMeta = DatePickerHookBaseMeta
export type UseDatePickerResult = UseDatePickerBaseResult<Date | undefined>

export function useDatePicker(): UseDatePickerResult {
  return useDatePickerBaseHook("single")
}

export interface ResponsiveDatePickerProps<
  TBreakpoint extends string = Breakpoint,
> extends DatePickerRootSharedProps<Date | undefined, TBreakpoint> {
  readonly name?: string | undefined
  readonly inputRef?: Ref<HTMLInputElement> | undefined
}

function isSingleDateEmpty(value: Date | undefined): boolean {
  return !isValidDate(value)
}

function hasSingleDateValue(value: Date | undefined): value is Date {
  return isValidDate(value)
}

function getSingleInitialMonthDate(value: Date | undefined): Date | undefined {
  return isValidDate(value) ? value : undefined
}

export function ResponsiveDatePicker<TBreakpoint extends string = Breakpoint>(
  props: ResponsiveDatePickerProps<TBreakpoint>,
) {
  const isControlled = Object.hasOwn(props, "value")
  const { required = false, ...rest } = props

  const isDraftValid = useCallback(
    (draft: Date | undefined) => (required ? isValidDate(draft) : true),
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
export const ResponsiveDatePickerHeader = DatePickerHeaderBase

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
export const ResponsiveDatePickerPresets = DatePickerPresetsBase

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
  const meta = useDatePickerBaseMeta("single")
  const actions = useDatePickerBaseActions("single")
  const selectedValue = useDatePickerSelectionValue("single")

  const selectedEpochMs = isValidDate(selectedValue)
    ? selectedValue.getTime()
    : undefined

  const selection = useMemo<DatePickerCalendarSelectionProps>(
    () => ({
      mode: "single",
      required: meta.required,
      selected:
        selectedEpochMs !== undefined ? new Date(selectedEpochMs) : undefined,
      onSelect: actions.select,
    }),
    [actions.select, meta.required, selectedEpochMs],
  )

  return <DatePickerCalendarAdapter {...props} selection={selection} />
}

export type ResponsiveDatePickerFooterProps = DatePickerFooterBaseProps
export const ResponsiveDatePickerFooter = DatePickerFooterBase

export type ResponsiveDatePickerApplyProps = DatePickerActionBaseProps
export const ResponsiveDatePickerApply = DatePickerApplyBase

export type ResponsiveDatePickerClearProps = DatePickerActionBaseProps
export const ResponsiveDatePickerClear = DatePickerClearBase

export type ResponsiveDatePickerResetProps = DatePickerActionBaseProps
export const ResponsiveDatePickerReset = DatePickerResetBase

export type ResponsiveDatePickerCancelProps = DatePickerActionBaseProps
export const ResponsiveDatePickerCancel = DatePickerCancelBase
