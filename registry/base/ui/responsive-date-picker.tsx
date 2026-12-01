"use client"

import { useCallback, type ComponentProps, type ReactNode } from "react"
import { cn } from "cn"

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
} from "@/components/ui/date-picker-base"
import { useSelectionCommitContext } from "@/components/ui/selection-commit"
import type { Breakpoint } from "@/lib/responsive-engine"

export type ResponsiveDatePickerProps<TBreakpoint extends string = Breakpoint> =
  DatePickerRootSharedProps<Date | undefined, TBreakpoint>

function isSingleDateEmpty(value: Date | undefined): boolean {
  return value === undefined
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
    <DatePickerRootBase<Date | undefined, TBreakpoint>
      {...rest}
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

export type ResponsiveDatePickerTriggerProps = DatePickerTriggerBaseProps

export function ResponsiveDatePickerTrigger({
  ...props
}: ResponsiveDatePickerTriggerProps) {
  return <DatePickerTriggerBase {...props} />
}

export interface ResponsiveDatePickerValueProps extends Omit<
  ComponentProps<"span">,
  "children"
> {
  readonly placeholder?: ReactNode | undefined
  readonly format?: ((value: Date) => ReactNode) | undefined
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined
  readonly children?:
    ReactNode | ((value: Date | undefined) => ReactNode) | undefined
}

/**
 * Displays the committed `Date` formatted via `date-picker-base`'s cached
 * `Intl.DateTimeFormat` honoring `locale` and IANA `timeZone`, with `format`
 * and `children` overrides and zero hardcoded English strings. Always reads
 * `committedValue` so staged edits never cause background trigger flicker.
 */
export function ResponsiveDatePickerValue({
  placeholder,
  format,
  formatOptions,
  className,
  children,
  ...props
}: ResponsiveDatePickerValueProps) {
  const { state } = useDatePickerBase<Date | undefined>()
  const commit = useSelectionCommitContext<Date | undefined>()
  const committed = commit.state.committedValue

  let content: ReactNode
  let isPlaceholder = false

  if (typeof children === "function") {
    content = children(committed)
  } else if (children !== undefined) {
    content = children
  } else if (committed !== undefined) {
    content =
      format !== undefined
        ? format(committed)
        : formatDateValue(committed, {
            locale: state.locale,
            timeZone: state.timeZone,
            formatOptions,
          })
  } else {
    content = placeholder ?? null
    isPlaceholder = true
  }

  return (
    <span
      data-slot="date-picker-value"
      data-placeholder={isPlaceholder ? "" : undefined}
      className={cn(
        "truncate",
        isPlaceholder && !state.open && "text-muted-foreground",
        className,
      )}
      {...props}
    >
      {content}
    </span>
  )
}

export type ResponsiveDatePickerContentProps = DatePickerContentBaseProps

export function ResponsiveDatePickerContent({
  ...props
}: ResponsiveDatePickerContentProps) {
  return <DatePickerContentBase {...props} />
}

export type ResponsiveDatePickerHeaderProps = DatePickerHeaderBaseProps

export function ResponsiveDatePickerHeader({
  ...props
}: ResponsiveDatePickerHeaderProps) {
  return <DatePickerHeaderBase {...props} />
}

export type ResponsiveDatePickerTitleProps = DatePickerTitleBaseProps

export function ResponsiveDatePickerTitle({
  ...props
}: ResponsiveDatePickerTitleProps) {
  return <DatePickerTitleBase {...props} />
}

export type ResponsiveDatePickerDescriptionProps =
  DatePickerDescriptionBaseProps

export function ResponsiveDatePickerDescription({
  ...props
}: ResponsiveDatePickerDescriptionProps) {
  return <DatePickerDescriptionBase {...props} />
}

export type ResponsiveDatePickerCloseProps = DatePickerCloseBaseProps

export function ResponsiveDatePickerClose({
  ...props
}: ResponsiveDatePickerCloseProps) {
  return <DatePickerCloseBase {...props} />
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
  return <DatePickerPresetBase<Date> {...props} />
}

export type ResponsiveDatePickerCalendarProps = DatePickerCalendarBaseProps

export function ResponsiveDatePickerCalendar({
  ...props
}: ResponsiveDatePickerCalendarProps) {
  const { state, actions } = useDatePickerBase<Date | undefined>()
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
