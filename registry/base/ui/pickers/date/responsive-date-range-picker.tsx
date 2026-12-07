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
import { isValidDate } from "@shadcn-extended/time/dst"
import type { Breakpoint } from "@/lib/responsive-engine"

export type { DatePickerFormValueFormat }

export interface DateRangePickerHookState extends DatePickerHookBaseState<
  DateRange | undefined
> {
  readonly isPartial: boolean
}

export type DateRangePickerHookActions = DatePickerHookBaseActions<
  DateRange | undefined
>
export type DateRangePickerHookMeta = DatePickerHookBaseMeta

export interface UseDateRangePickerResult {
  readonly state: DateRangePickerHookState
  readonly actions: DateRangePickerHookActions
  readonly meta: DateRangePickerHookMeta
}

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

export interface ResponsiveDateRangePickerProps<
  TBreakpoint extends string = Breakpoint,
> extends DatePickerRootSharedProps<DateRange | undefined, TBreakpoint> {
  readonly startName?: string | undefined
  readonly endName?: string | undefined
  readonly startInputRef?: Ref<HTMLInputElement> | undefined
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

function isDateRangeComplete(value: DateRange | undefined): boolean {
  return isValidDate(value?.from) && isValidDate(value?.to)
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
