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

/** Props for `<DateTimePicker>`. */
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
  /** **Selection Commit** policy (`"immediate"` default or `"staged"`). */
  readonly commitMode?: SelectionCommitMode | undefined
}

/**
 * Non-responsive combined date and **Wall Time** picker supporting a calendar,
 * all four **Time Views** (`TimeColumns`, `TimeSlots`, `TimeList`, `TimeInput`),
 * timezone-aware **DST Disambiguation**, and **Partial Selection** guards.
 */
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

/** Props for `<DateTimePickerTrigger>`. */
export type DateTimePickerTriggerProps = DateTimePickerTriggerBaseProps
/** Trigger button opening `<DateTimePickerContent>`. */
export const DateTimePickerTrigger = DateTimePickerTriggerBase

/** Props for `<DateTimePickerValue>`. */
export type DateTimePickerValueProps = DateTimePickerValueBaseProps
/** Formatted readout of the committed date-time inside `<DateTimePickerTrigger>`. */
export const DateTimePickerValue = DateTimePickerValueBase

/** Props for `<DateTimePickerContent>`. */
export type DateTimePickerContentProps = DateTimePickerContentBaseProps
/** Popover overlay container for `<DateTimePicker>`. */
export const DateTimePickerContent = DateTimePickerContentBase

/** Props for `<DateTimePickerPanel>`. */
export type DateTimePickerPanelProps = DateTimePickerPanelBaseProps
/** Always-visible inline panel container for `<DateTimePicker>` without an overlay. */
export const DateTimePickerPanel = DateTimePickerPanelBase

/** Props for `<DateTimePickerHeader>`. */
export type DateTimePickerHeaderProps = DateTimePickerHeaderBaseProps
/** Header region for `<DateTimePickerTitle>` and `<DateTimePickerDescription>`. */
export const DateTimePickerHeader = DateTimePickerHeaderBase

/** Props for `<DateTimePickerTitle>`. */
export type DateTimePickerTitleProps = DateTimePickerTitleBaseProps
/** Accessible title for `<DateTimePickerContent>`. */
export const DateTimePickerTitle = DateTimePickerTitleBase

/** Props for `<DateTimePickerDescription>`. */
export type DateTimePickerDescriptionProps = DateTimePickerDescriptionBaseProps
/** Accessible description for `<DateTimePickerContent>`. */
export const DateTimePickerDescription = DateTimePickerDescriptionBase

/** Props for `<DateTimePickerClose>`. */
export type DateTimePickerCloseProps = DateTimePickerCloseBaseProps
/** Overlay close button for `<DateTimePickerContent>`. */
export const DateTimePickerClose = DateTimePickerCloseBase

/** Props for `<DateTimePickerCalendar>`. */
export type DateTimePickerCalendarProps = DateTimePickerCalendarBaseProps
/** Calendar grid selecting the date part of the combined date-time draft. */
export const DateTimePickerCalendar = DateTimePickerCalendarBase

/** Props for `<DateTimePickerTimeColumns>`. */
export type DateTimePickerTimeColumnsProps = DateTimePickerTimeColumnsBaseProps
/** Multi-column `Columns` **Time View** selecting the **Wall Time** part. */
export const DateTimePickerTimeColumns = DateTimePickerTimeColumnsBase

/** Props for `<DateTimePickerTimeColumn>`. */
export type DateTimePickerTimeColumnProps = DateTimePickerTimeColumnBaseProps
/** Individual scrollable column inside `<DateTimePickerTimeColumns>`. */
export const DateTimePickerTimeColumn = DateTimePickerTimeColumnBase

/** Props for `<DateTimePickerTimeSlots>`. */
export type DateTimePickerTimeSlotsProps = DateTimePickerTimeSlotsBaseProps
/** Grid `Slots` **Time View** rendering pickable **Time Slot** buttons. */
export const DateTimePickerTimeSlots = DateTimePickerTimeSlotsBase

/** Props for `<DateTimePickerTimeSlot>`. */
export type DateTimePickerTimeSlotProps = DateTimePickerTimeSlotBaseProps
/** Individual pickable **Time Slot** button inside `<DateTimePickerTimeSlots>`. */
export const DateTimePickerTimeSlot = DateTimePickerTimeSlotBase

/** Props for `<DateTimePickerTimeList>`. */
export type DateTimePickerTimeListProps = DateTimePickerTimeListBaseProps
/** Single-column `List` **Time View** rendering scrollable time options. */
export const DateTimePickerTimeList = DateTimePickerTimeListBase

/** Props for `<DateTimePickerTimeInput>`. */
export type DateTimePickerTimeInputProps = DateTimePickerTimeInputBaseProps
/** Contextual `Input` **Time View** inside `<DateTimePickerContent>` or `<DateTimePickerPanel>`. */
export const DateTimePickerTimeInput = DateTimePickerTimeInputBase

/** Props for `<DateTimePickerPresets>`. */
export type DateTimePickerPresetsProps = DateTimePickerPresetsBaseProps
/** Container grouping `<DateTimePickerPreset>` shortcuts. */
export const DateTimePickerPresets = DateTimePickerPresetsBase

/** Props for `<DateTimePickerPreset>`. */
export type DateTimePickerPresetProps = DateTimePickerPresetBaseProps
/** Quick-select date-time preset button. */
export const DateTimePickerPreset = DateTimePickerPresetBase

/** Props for `<DateTimePickerFooter>`. */
export type DateTimePickerFooterProps = DateTimePickerFooterBaseProps
/** Footer container for `<DateTimePickerNow>`, commit, **Clear**, **Reset**, and cancel actions. */
export const DateTimePickerFooter = DateTimePickerFooterBase

/** Props for `<DateTimePickerNow>`. */
export type DateTimePickerNowProps = DateTimePickerNowBaseProps
/** Action button selecting the nearest valid date-time to `getNow()`. */
export const DateTimePickerNow = DateTimePickerNowBase

/** Props for `<DateTimePickerApply>`. */
export type DateTimePickerApplyProps = DateTimePickerActionBaseProps
/** Confirms a complete **Staged Draft** and closes the overlay. */
export const DateTimePickerApply = DateTimePickerApplyBase

/** Props for `<DateTimePickerClear>`. */
export type DateTimePickerClearProps = DateTimePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const DateTimePickerClear = DateTimePickerClearBase

/** Props for `<DateTimePickerReset>`. */
export type DateTimePickerResetProps = DateTimePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const DateTimePickerReset = DateTimePickerResetBase

/** Props for `<DateTimePickerCancel>`. */
export type DateTimePickerCancelProps = DateTimePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const DateTimePickerCancel = DateTimePickerCancelBase
