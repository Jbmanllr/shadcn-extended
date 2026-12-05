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
  IMMEDIATE_COMMIT_DEFAULTS,
  areDatesEqual,
  useSelectionCommitContext,
  type SelectionCommitMode,
  type SelectionCommitSelectOptions,
} from "@/components/ui/selection-commit"
import { formatDateValue } from "@/lib/calendar-date-helpers"
import {
  SINGLE_DATE_DEFAULT_MONTHS,
  resolveDatePresetMonth,
  type DatePickerSurface,
} from "@/lib/date-picker-helpers"
import { isValidDate } from "@/lib/datetime-helpers"
import type { Breakpoint, EdgeDirection } from "@/lib/responsive-engine"

export type { DatePickerFormValueFormat }

export interface DatePickerHookState {
  readonly value: Date | undefined
  readonly committedValue: Date | undefined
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

export interface DatePickerHookActions {
  readonly select: (
    next: Date | undefined,
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly setValue: (next: Date | undefined) => void
  readonly setMonth: (nextMonth: Date) => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (nextOpen: boolean) => void
}

export interface DatePickerHookMeta {
  readonly id: string | undefined
  readonly locale: DatePickerLocale
  readonly timeZone: string | undefined
  readonly today: Date
}

export interface UseDatePickerResult {
  readonly state: DatePickerHookState
  readonly actions: DatePickerHookActions
  readonly meta: DatePickerHookMeta
}

export function useDatePicker(): UseDatePickerResult {
  const base = useDatePickerBase("single")
  const commit = useSelectionCommitContext<Date | undefined>()

  const state = useMemo<DatePickerHookState>(
    () => ({
      value: commit.state.value,
      committedValue: commit.state.committedValue,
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
    [base.state, commit.state],
  )

  const actions = useMemo<DatePickerHookActions>(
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

  const meta = useMemo<DatePickerHookMeta>(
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
  const { state, actions } = useDatePickerBase("single")
  const commit = useSelectionCommitContext<Date | undefined>()

  const selectedEpochMs = isValidDate(commit.state.value)
    ? commit.state.value.getTime()
    : undefined

  const selection = useMemo<DatePickerCalendarSelectionProps>(
    () => ({
      mode: "single",
      required: state.required,
      selected:
        selectedEpochMs !== undefined ? new Date(selectedEpochMs) : undefined,
      onSelect: actions.select,
    }),
    [actions.select, selectedEpochMs, state.required],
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
