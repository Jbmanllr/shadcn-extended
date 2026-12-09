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

/** Active state returned by `useDatePicker()`. */
export type DatePickerHookState = DatePickerHookBaseState<Date | undefined>
/** Imperative actions returned by `useDatePicker()`. */
export type DatePickerHookActions = DatePickerHookBaseActions<Date | undefined>
/** Configuration metadata returned by `useDatePicker()`. */
export type DatePickerHookMeta = DatePickerHookBaseMeta
/** Return shape of `useDatePicker()`. */
export type UseDatePickerResult = UseDatePickerBaseResult<Date | undefined>

/** Reads state, actions, and metadata inside `<ResponsiveDatePicker>`. */
export function useDatePicker(): UseDatePickerResult {
  return useDatePickerBaseHook("single")
}

/** Props for `<ResponsiveDatePicker>`. */
export interface ResponsiveDatePickerProps<
  TBreakpoint extends string = Breakpoint,
> extends DatePickerRootSharedProps<Date | undefined, TBreakpoint> {
  /** Form field name serialized from the committed `Date`. */
  readonly name?: string | undefined
  /** Ref attached to the committed-value hidden `<input>`. */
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

/**
 * Single-date picker adapting across `"popover"` (**Native Surface**), **Drawer**,
 * and **Sheet** with `"immediate"` **Selection Commit** defaults and committed-value
 * `<form>` serialization.
 */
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

/** Props for `<ResponsiveDatePickerTrigger>`. */
export type ResponsiveDatePickerTriggerProps = Omit<
  DatePickerTriggerBaseProps,
  "mode"
>

/** Trigger button opening `<ResponsiveDatePickerContent>`. */
export function ResponsiveDatePickerTrigger({
  ...props
}: ResponsiveDatePickerTriggerProps) {
  return <DatePickerTriggerBase mode="single" {...props} />
}

/** Props for `<ResponsiveDatePickerValue>`. */
export type ResponsiveDatePickerValueProps = DatePickerValueSharedProps<
  Date | undefined,
  Date
>

/** Formatted readout of the committed date inside `<ResponsiveDatePickerTrigger>`. */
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

/** Props for `<ResponsiveDatePickerContent>`. */
export type ResponsiveDatePickerContentProps = Omit<
  DatePickerContentBaseProps,
  "mode"
>

/** Adaptive overlay container rendering the calendar on `"popover"`, **Drawer**, or **Sheet**. */
export function ResponsiveDatePickerContent({
  ...props
}: ResponsiveDatePickerContentProps) {
  return <DatePickerContentBase mode="single" {...props} />
}

/** Props for `<ResponsiveDatePickerHeader>`. */
export type ResponsiveDatePickerHeaderProps = DatePickerHeaderBaseProps
/** Header region for `<ResponsiveDatePickerTitle>` and `<ResponsiveDatePickerDescription>`. */
export const ResponsiveDatePickerHeader = DatePickerHeaderBase

/** Props for `<ResponsiveDatePickerTitle>`. */
export type ResponsiveDatePickerTitleProps = Omit<
  DatePickerTitleBaseProps,
  "mode"
>

/** Accessible title for the date-picker overlay. */
export function ResponsiveDatePickerTitle({
  ...props
}: ResponsiveDatePickerTitleProps) {
  return <DatePickerTitleBase mode="single" {...props} />
}

/** Props for `<ResponsiveDatePickerDescription>`. */
export type ResponsiveDatePickerDescriptionProps = Omit<
  DatePickerDescriptionBaseProps,
  "mode"
>

/** Accessible description for the date-picker overlay. */
export function ResponsiveDatePickerDescription({
  ...props
}: ResponsiveDatePickerDescriptionProps) {
  return <DatePickerDescriptionBase mode="single" {...props} />
}

/** Props for `<ResponsiveDatePickerClose>`. */
export type ResponsiveDatePickerCloseProps = Omit<
  DatePickerCloseBaseProps,
  "mode"
>

/** Overlay close button for `<ResponsiveDatePickerContent>`. */
export function ResponsiveDatePickerClose({
  ...props
}: ResponsiveDatePickerCloseProps) {
  return <DatePickerCloseBase mode="single" {...props} />
}

/** Props for `<ResponsiveDatePickerPresets>`. */
export type ResponsiveDatePickerPresetsProps = DatePickerPresetsBaseProps
/** Container grouping `<ResponsiveDatePickerPreset>` shortcuts. */
export const ResponsiveDatePickerPresets = DatePickerPresetsBase

/** Props for `<ResponsiveDatePickerPreset>`. */
export type ResponsiveDatePickerPresetProps = DatePickerPresetBaseProps<Date>

/** Quick-select single-date preset button (e.g. Today, Next week). */
export function ResponsiveDatePickerPreset({
  ...props
}: ResponsiveDatePickerPresetProps) {
  return <DatePickerPresetBase<"single"> mode="single" {...props} />
}

/** Props for `<ResponsiveDatePickerCalendar>`. */
export type ResponsiveDatePickerCalendarProps = DatePickerCalendarBaseProps

/** Single-date calendar grid bound to `<ResponsiveDatePicker>`. */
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

/** Props for `<ResponsiveDatePickerFooter>`. */
export type ResponsiveDatePickerFooterProps = DatePickerFooterBaseProps
/** Footer container for commit, **Clear**, **Reset**, and cancel actions. */
export const ResponsiveDatePickerFooter = DatePickerFooterBase

/** Props for `<ResponsiveDatePickerApply>`. */
export type ResponsiveDatePickerApplyProps = DatePickerActionBaseProps
/** Confirms the active **Staged Draft** and closes the overlay. */
export const ResponsiveDatePickerApply = DatePickerApplyBase

/** Props for `<ResponsiveDatePickerClear>`. */
export type ResponsiveDatePickerClearProps = DatePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const ResponsiveDatePickerClear = DatePickerClearBase

/** Props for `<ResponsiveDatePickerReset>`. */
export type ResponsiveDatePickerResetProps = DatePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const ResponsiveDatePickerReset = DatePickerResetBase

/** Props for `<ResponsiveDatePickerCancel>`. */
export type ResponsiveDatePickerCancelProps = DatePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const ResponsiveDatePickerCancel = DatePickerCancelBase
