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
  useDatePickerBase,
  type DatePickerActionBaseProps,
  type DatePickerCalendarSelectionProps,
  type DatePickerCloseBaseProps,
  type DatePickerContentBaseProps,
  type DatePickerDescriptionBaseProps,
  type DatePickerFooterBaseProps,
  type DatePickerFormValueFormat,
  type DatePickerHeaderBaseProps,
  type DatePickerLocale,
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
  type SelectionCommitMode,
  type SelectionCommitSelectOptions,
} from "@/components/ui/selection-commit"
import {
  DATE_RANGE_DEFAULT_MONTHS,
  formatDateRangeValue,
  resolveDateRangePresetMonth,
  type DatePickerSurface,
} from "@/lib/date-picker-helpers"
import { isValidDate } from "@/lib/datetime-helpers"
import type { Breakpoint, EdgeDirection } from "@/lib/responsive-engine"

export type { DatePickerFormValueFormat }

export interface DateRangePickerHookState {
  readonly value: DateRange | undefined
  readonly committedValue: DateRange | undefined
  readonly isPartial: boolean
  readonly open: boolean
  readonly month: Date
  readonly surface: DatePickerSurface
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

export interface DateRangePickerHookActions {
  readonly select: (
    next: DateRange | undefined,
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly setValue: (next: DateRange | undefined) => void
  readonly setMonth: (nextMonth: Date) => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (nextOpen: boolean) => void
}

export interface DateRangePickerHookMeta {
  readonly id: string | undefined
  readonly locale: DatePickerLocale
  readonly timeZone: string | undefined
  readonly today: Date
}

export interface UseDateRangePickerResult {
  readonly state: DateRangePickerHookState
  readonly actions: DateRangePickerHookActions
  readonly meta: DateRangePickerHookMeta
}

export function useDateRangePicker(): UseDateRangePickerResult {
  const base = useDatePickerBase("range")
  const commit = useSelectionCommitContext<DateRange | undefined>()

  const activeRange = commit.state.value
  const isPartial =
    activeRange !== undefined &&
    isValidDate(activeRange.from) !== isValidDate(activeRange.to)

  const state = useMemo<DateRangePickerHookState>(
    () => ({
      value: commit.state.value,
      committedValue: commit.state.committedValue,
      isPartial,
      open: base.state.open,
      month: base.state.month,
      surface: base.state.surface,
      edge: base.state.edge,
      mode: commit.state.mode,
      isDirty: commit.state.isDirty,
      isEmpty: commit.state.isEmpty,
      canCommit: commit.state.canCommit,
      canClear: commit.state.canClear,
      canReset: commit.state.canReset,
      disabled: base.state.disabled,
      readOnly: base.state.readOnly,
      required: base.state.required,
      invalid: base.state.ariaInvalid,
    }),
    [base.state, commit.state, isPartial],
  )

  const actions = useMemo<DateRangePickerHookActions>(
    () => ({
      select: base.actions.select,
      setValue: base.actions.setValue,
      setMonth: base.actions.setMonth,
      clear: base.actions.clear,
      reset: base.actions.reset,
      commit: base.actions.commit,
      discard: base.actions.discard,
      cancel: base.actions.cancel,
      setOpen: base.actions.setOpen,
    }),
    [base.actions],
  )

  const meta = useMemo<DateRangePickerHookMeta>(
    () => ({
      id: base.meta.id,
      locale: base.state.locale,
      timeZone: base.state.timeZone,
      today: base.state.resolvedToday,
    }),
    [
      base.meta.id,
      base.state.locale,
      base.state.resolvedToday,
      base.state.timeZone,
    ],
  )

  return useMemo(() => ({ state, actions, meta }), [actions, meta, state])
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
  const { state, actions } = useDatePickerBase("range")
  const commit = useSelectionCommitContext<DateRange | undefined>()

  const fromEpochMs = isValidDate(commit.state.value?.from)
    ? commit.state.value.from.getTime()
    : undefined
  const toEpochMs = isValidDate(commit.state.value?.to)
    ? commit.state.value.to.getTime()
    : undefined

  const selection = useMemo<DatePickerCalendarSelectionProps>(
    () => ({
      mode: "range",
      required: state.required,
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
      min,
      resetOnSelect,
      state.required,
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
