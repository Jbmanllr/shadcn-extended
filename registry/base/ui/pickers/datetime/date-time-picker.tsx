"use client"

import {
  DateTimePickerApplyBase,
  DateTimePickerCalendarBase,
  DateTimePickerCancelBase,
  DateTimePickerClearBase,
  DateTimePickerCloseBase,
  DateTimePickerContentBase,
  DateTimePickerDescriptionBase,
  DateTimePickerFooterBase,
  DateTimePickerHeaderBase,
  DateTimePickerNowBase,
  DateTimePickerPanelBase,
  DateTimePickerPresetBase,
  DateTimePickerPresetsBase,
  DateTimePickerResetBase,
  DateTimePickerRootBase,
  DateTimePickerTimeColumnBase,
  DateTimePickerTimeColumnsBase,
  DateTimePickerTimeInputBase,
  DateTimePickerTimeListBase,
  DateTimePickerTimeSlotBase,
  DateTimePickerTimeSlotsBase,
  DateTimePickerTitleBase,
  DateTimePickerTriggerBase,
  DateTimePickerValueBase,
  useDateTimePicker,
  type AmbiguousOccurrence,
  type DateTimeDstState,
  type DateTimeDstStatus,
  type DateTimeFormValueFormat,
  type DateTimePickerActionBaseProps,
  type DateTimePickerActionsHandle,
  type DateTimePickerCalendarBaseProps,
  type DateTimePickerCloseBaseProps,
  type DateTimePickerContentBaseProps,
  type DateTimePickerDescriptionBaseProps,
  type DateTimePickerFooterBaseProps,
  type DateTimePickerHeaderBaseProps,
  type DateTimePickerLabels,
  type DateTimePickerNowBaseProps,
  type DateTimePickerPanelBaseProps,
  type DateTimePickerPresetBaseProps,
  type DateTimePickerPresetResolveContext,
  type DateTimePickerPresetsBaseProps,
  type DateTimePickerRootBaseProps,
  type DateTimePickerTimeColumnBaseProps,
  type DateTimePickerTimeColumnsBaseProps,
  type DateTimePickerTimeInputBaseProps,
  type DateTimePickerTimeListBaseProps,
  type DateTimePickerTimeSlotBaseProps,
  type DateTimePickerTimeSlotsBaseProps,
  type DateTimePickerTitleBaseProps,
  type DateTimePickerTriggerBaseProps,
  type DateTimePickerValueBaseProps,
  type DateTimeSelectionDraft,
  type UseDateTimePickerResult,
} from "@/components/ui/date-time-picker-base"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  type SelectionCommitMode,
} from "@/components/ui/selection-commit"

export { useDateTimePicker }
export type {
  AmbiguousOccurrence,
  DateTimeDstState,
  DateTimeDstStatus,
  DateTimeFormValueFormat,
  DateTimePickerActionsHandle as DateTimePickerActions,
  DateTimePickerLabels,
  DateTimePickerPresetResolveContext,
  DateTimeSelectionDraft,
  UseDateTimePickerResult,
}

export interface DateTimePickerProps extends Omit<
  DateTimePickerRootBaseProps,
  | "isControlled"
  | "surface"
  | "edge"
  | "renderOverlay"
  | "shellComponent"
  | "scrollBodyAdapter"
  | "triggerAdapter"
  | "componentName"
  | "enableLiveRegion"
  | "defaultCommitMode"
  | "onApplyCountChange"
  | "onDaySelect"
  | "commitMode"
> {
  readonly commitMode?: SelectionCommitMode | undefined
}

export function DateTimePicker(props: DateTimePickerProps) {
  const isControlled = Object.hasOwn(props, "value")
  const { dismissPolicy = "discard", closeOnSelect = true, ...rest } = props

  return (
    <DateTimePickerRootBase
      {...rest}
      isControlled={isControlled}
      surface="popover"
      defaultCommitMode={IMMEDIATE_COMMIT_DEFAULTS}
      dismissPolicy={dismissPolicy}
      closeOnSelect={closeOnSelect}
      componentName="DateTimePicker"
    />
  )
}

export type DateTimePickerTriggerProps = DateTimePickerTriggerBaseProps
export const DateTimePickerTrigger = DateTimePickerTriggerBase

export type DateTimePickerValueProps = DateTimePickerValueBaseProps
export const DateTimePickerValue = DateTimePickerValueBase

export type DateTimePickerContentProps = DateTimePickerContentBaseProps
export const DateTimePickerContent = DateTimePickerContentBase

export type DateTimePickerPanelProps = DateTimePickerPanelBaseProps
export const DateTimePickerPanel = DateTimePickerPanelBase

export type DateTimePickerHeaderProps = DateTimePickerHeaderBaseProps
export const DateTimePickerHeader = DateTimePickerHeaderBase

export type DateTimePickerTitleProps = DateTimePickerTitleBaseProps
export const DateTimePickerTitle = DateTimePickerTitleBase

export type DateTimePickerDescriptionProps = DateTimePickerDescriptionBaseProps
export const DateTimePickerDescription = DateTimePickerDescriptionBase

export type DateTimePickerCloseProps = DateTimePickerCloseBaseProps
export const DateTimePickerClose = DateTimePickerCloseBase

export type DateTimePickerCalendarProps = DateTimePickerCalendarBaseProps
export const DateTimePickerCalendar = DateTimePickerCalendarBase

export type DateTimePickerTimeColumnsProps = DateTimePickerTimeColumnsBaseProps
export const DateTimePickerTimeColumns = DateTimePickerTimeColumnsBase

export type DateTimePickerTimeColumnProps = DateTimePickerTimeColumnBaseProps
export const DateTimePickerTimeColumn = DateTimePickerTimeColumnBase

export type DateTimePickerTimeSlotsProps = DateTimePickerTimeSlotsBaseProps
export const DateTimePickerTimeSlots = DateTimePickerTimeSlotsBase

export type DateTimePickerTimeSlotProps = DateTimePickerTimeSlotBaseProps
export const DateTimePickerTimeSlot = DateTimePickerTimeSlotBase

export type DateTimePickerTimeListProps = DateTimePickerTimeListBaseProps
export const DateTimePickerTimeList = DateTimePickerTimeListBase

export type DateTimePickerTimeInputProps = DateTimePickerTimeInputBaseProps
export const DateTimePickerTimeInput = DateTimePickerTimeInputBase

export type DateTimePickerPresetsProps = DateTimePickerPresetsBaseProps
export const DateTimePickerPresets = DateTimePickerPresetsBase

export type DateTimePickerPresetProps = DateTimePickerPresetBaseProps
export const DateTimePickerPreset = DateTimePickerPresetBase

export type DateTimePickerFooterProps = DateTimePickerFooterBaseProps
export const DateTimePickerFooter = DateTimePickerFooterBase

export type DateTimePickerNowProps = DateTimePickerNowBaseProps
export const DateTimePickerNow = DateTimePickerNowBase

export type DateTimePickerApplyProps = DateTimePickerActionBaseProps
export const DateTimePickerApply = DateTimePickerApplyBase

export type DateTimePickerClearProps = DateTimePickerActionBaseProps
export const DateTimePickerClear = DateTimePickerClearBase

export type DateTimePickerResetProps = DateTimePickerActionBaseProps
export const DateTimePickerReset = DateTimePickerResetBase

export type DateTimePickerCancelProps = DateTimePickerActionBaseProps
export const DateTimePickerCancel = DateTimePickerCancelBase
