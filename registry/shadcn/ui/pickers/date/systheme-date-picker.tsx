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
import { isValidDate } from "@systheme/time/dst"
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

/** Reads state, actions, and metadata inside `<SysthemeDatePicker>`. */
export function useDatePicker(): UseDatePickerResult {
  return useDatePickerBaseHook("single")
}

/** Props for `<SysthemeDatePicker>`. */
export interface SysthemeDatePickerProps<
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
export function SysthemeDatePicker<TBreakpoint extends string = Breakpoint>(
  props: SysthemeDatePickerProps<TBreakpoint>,
) {
  const isControlled = Object.hasOwn(props, "value")
  const { required = false, ...rest } = props

  const isDraftValid = useCallback(
    (draft: Date | undefined) =>
      draft === undefined ? !required : isValidDate(draft),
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

/** Props for `<SysthemeDatePickerTrigger>`. */
export type SysthemeDatePickerTriggerProps = Omit<
  DatePickerTriggerBaseProps,
  "mode"
>

/** Trigger button opening `<SysthemeDatePickerContent>`. */
export function SysthemeDatePickerTrigger({
  ...props
}: SysthemeDatePickerTriggerProps) {
  return <DatePickerTriggerBase mode="single" {...props} />
}

/** Props for `<SysthemeDatePickerValue>`. */
export type SysthemeDatePickerValueProps = DatePickerValueSharedProps<
  Date | undefined,
  Date
>

/** Formatted readout of the committed date inside `<SysthemeDatePickerTrigger>`. */
export function SysthemeDatePickerValue(props: SysthemeDatePickerValueProps) {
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

/** Props for `<SysthemeDatePickerContent>`. */
export type SysthemeDatePickerContentProps = Omit<
  DatePickerContentBaseProps,
  "mode"
>

/** Adaptive overlay container rendering the calendar on `"popover"`, **Drawer**, or **Sheet**. */
export function SysthemeDatePickerContent({
  ...props
}: SysthemeDatePickerContentProps) {
  return <DatePickerContentBase mode="single" {...props} />
}

/** Props for `<SysthemeDatePickerHeader>`. */
export type SysthemeDatePickerHeaderProps = DatePickerHeaderBaseProps
/** Header region for `<SysthemeDatePickerTitle>` and `<SysthemeDatePickerDescription>`. */
export const SysthemeDatePickerHeader = DatePickerHeaderBase

/** Props for `<SysthemeDatePickerTitle>`. */
export type SysthemeDatePickerTitleProps = Omit<
  DatePickerTitleBaseProps,
  "mode"
>

/** Accessible title for the date-picker overlay. */
export function SysthemeDatePickerTitle({
  ...props
}: SysthemeDatePickerTitleProps) {
  return <DatePickerTitleBase mode="single" {...props} />
}

/** Props for `<SysthemeDatePickerDescription>`. */
export type SysthemeDatePickerDescriptionProps = Omit<
  DatePickerDescriptionBaseProps,
  "mode"
>

/** Accessible description for the date-picker overlay. */
export function SysthemeDatePickerDescription({
  ...props
}: SysthemeDatePickerDescriptionProps) {
  return <DatePickerDescriptionBase mode="single" {...props} />
}

/** Props for `<SysthemeDatePickerClose>`. */
export type SysthemeDatePickerCloseProps = Omit<
  DatePickerCloseBaseProps,
  "mode"
>

/** Overlay close button for `<SysthemeDatePickerContent>`. */
export function SysthemeDatePickerClose({
  ...props
}: SysthemeDatePickerCloseProps) {
  return <DatePickerCloseBase mode="single" {...props} />
}

/** Props for `<SysthemeDatePickerPresets>`. */
export type SysthemeDatePickerPresetsProps = DatePickerPresetsBaseProps
/** Container grouping `<SysthemeDatePickerPreset>` shortcuts. */
export const SysthemeDatePickerPresets = DatePickerPresetsBase

/** Props for `<SysthemeDatePickerPreset>`. */
export type SysthemeDatePickerPresetProps = DatePickerPresetBaseProps<Date>

/** Quick-select single-date preset button (e.g. Today, Next week). */
export function SysthemeDatePickerPreset({
  ...props
}: SysthemeDatePickerPresetProps) {
  return <DatePickerPresetBase<"single"> mode="single" {...props} />
}

/** Props for `<SysthemeDatePickerCalendar>`. */
export type SysthemeDatePickerCalendarProps = DatePickerCalendarBaseProps

/** Single-date calendar grid bound to `<SysthemeDatePicker>`. */
export function SysthemeDatePickerCalendar({
  ...props
}: SysthemeDatePickerCalendarProps) {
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

/** Props for `<SysthemeDatePickerFooter>`. */
export type SysthemeDatePickerFooterProps = DatePickerFooterBaseProps
/** Footer container for commit, **Clear**, **Reset**, and cancel actions. */
export const SysthemeDatePickerFooter = DatePickerFooterBase

/** Props for `<SysthemeDatePickerApply>`. */
export type SysthemeDatePickerApplyProps = DatePickerActionBaseProps
/** Confirms the active **Staged Draft** and closes the overlay. */
export const SysthemeDatePickerApply = DatePickerApplyBase

/** Props for `<SysthemeDatePickerClear>`. */
export type SysthemeDatePickerClearProps = DatePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const SysthemeDatePickerClear = DatePickerClearBase

/** Props for `<SysthemeDatePickerReset>`. */
export type SysthemeDatePickerResetProps = DatePickerActionBaseProps
/** Restores `resetValue ?? defaultValue ?? empty` (**Reset**) without closing the overlay. */
export const SysthemeDatePickerReset = DatePickerResetBase

/** Props for `<SysthemeDatePickerCancel>`. */
export type SysthemeDatePickerCancelProps = DatePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const SysthemeDatePickerCancel = DatePickerCancelBase
