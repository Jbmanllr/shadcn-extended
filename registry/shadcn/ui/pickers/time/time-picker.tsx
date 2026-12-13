"use client"

import {
  IMMEDIATE_COMMIT_DEFAULTS,
  type SelectionCommitMode,
} from "@/components/ui/shadcn-extended/selection-commit"
import {
  TimePickerApplyBase,
  TimePickerCancelBase,
  TimePickerClearBase,
  TimePickerCloseBase,
  TimePickerColumnBase,
  TimePickerColumnsBase,
  TimePickerContentBase,
  TimePickerDescriptionBase,
  TimePickerFooterBase,
  TimePickerHeaderBase,
  TimePickerInputBase,
  TimePickerListBase,
  TimePickerNowBase,
  TimePickerPanelBase,
  TimePickerPresetBase,
  TimePickerPresetsBase,
  TimePickerResetBase,
  TimePickerRootBase,
  TimePickerSlotBase,
  TimePickerSlotsBase,
  TimePickerTitleBase,
  TimePickerTriggerBase,
  TimePickerValueBase,
  useTimePicker,
  type TimeListDisabledBehavior,
  type TimePickerActionBaseProps,
  type TimePickerActionsHandle,
  type TimePickerCloseBaseProps,
  type TimePickerColumnBaseProps,
  type TimePickerColumnsBaseProps,
  type TimePickerContentBaseProps,
  type TimePickerDescriptionBaseProps,
  type TimePickerFooterBaseProps,
  type TimePickerHeaderBaseProps,
  type TimePickerInputBaseProps,
  type TimePickerListBaseProps,
  type TimePickerNowBaseProps,
  type TimePickerPanelBaseProps,
  type TimePickerPresetBaseProps,
  type TimePickerPresetResolveContext,
  type TimePickerPresetsBaseProps,
  type TimePickerRootBaseProps,
  type TimePickerSlotBaseProps,
  type TimePickerSlotsBaseProps,
  type TimePickerTitleBaseProps,
  type TimePickerTriggerBaseProps,
  type TimePickerValueBaseProps,
  type TimeSlotDescriptor,
  type TimeSlotDisabledBehavior,
  type UseTimePickerResult,
} from "@/components/ui/shadcn-extended/time-picker-base"

export { useTimePicker }
export type {
  TimeListDisabledBehavior,
  TimePickerActionsHandle as TimePickerActions,
  TimePickerPresetResolveContext,
  TimeSlotDescriptor,
  TimeSlotDisabledBehavior,
  UseTimePickerResult,
}

/** Props for `<TimePicker>`. */
export interface TimePickerProps extends Omit<
  TimePickerRootBaseProps,
  | "isControlled"
  | "surface"
  | "edge"
  | "renderOverlay"
  | "shellComponent"
  | "scrollBodyAdapter"
  | "componentName"
  | "enableLiveRegion"
  | "defaultCommitMode"
  | "onResolveTypedWallTime"
  | "commitMode"
> {
  /** **Selection Commit** policy (`"immediate"` default or `"staged"`). */
  readonly commitMode?: SelectionCommitMode | undefined
}

/**
 * Non-responsive **Wall Time** picker supporting `Columns`, `Slots`, `List`,
 * and `Input` **Time Views** inside a host `Popover` or inline `Panel`.
 */
export function TimePicker(props: TimePickerProps) {
  const isControlled = Object.hasOwn(props, "value")
  const { dismissPolicy = "discard", closeOnSelect = true, ...rest } = props

  return (
    <TimePickerRootBase
      {...rest}
      isControlled={isControlled}
      surface="popover"
      defaultCommitMode={IMMEDIATE_COMMIT_DEFAULTS}
      dismissPolicy={dismissPolicy}
      closeOnSelect={closeOnSelect}
      componentName="TimePicker"
    />
  )
}

/** Props for `<TimePickerTrigger>`. */
export type TimePickerTriggerProps = TimePickerTriggerBaseProps
/** Trigger button opening `<TimePickerContent>`. */
export const TimePickerTrigger = TimePickerTriggerBase

/** Props for `<TimePickerValue>`. */
export type TimePickerValueProps = TimePickerValueBaseProps
/** Formatted readout of the committed **Wall Time** inside `<TimePickerTrigger>`. */
export const TimePickerValue = TimePickerValueBase

/** Props for `<TimePickerInput>`. */
export type TimePickerInputProps = TimePickerInputBaseProps
/** `Input` **Time View** supporting tolerant localized parsing and arrow-key stepping. */
export const TimePickerInput = TimePickerInputBase

/** Props for `<TimePickerContent>`. */
export type TimePickerContentProps = TimePickerContentBaseProps
/** Popover overlay container for `<TimePicker>`. */
export const TimePickerContent = TimePickerContentBase

/** Props for `<TimePickerPanel>`. */
export type TimePickerPanelProps = TimePickerPanelBaseProps
/** Always-visible inline panel container for `<TimePicker>` without an overlay. */
export const TimePickerPanel = TimePickerPanelBase

/** Props for `<TimePickerHeader>`. */
export type TimePickerHeaderProps = TimePickerHeaderBaseProps
/** Header region for `<TimePickerTitle>` and `<TimePickerDescription>`. */
export const TimePickerHeader = TimePickerHeaderBase

/** Props for `<TimePickerTitle>`. */
export type TimePickerTitleProps = TimePickerTitleBaseProps
/** Accessible title for `<TimePickerContent>`. */
export const TimePickerTitle = TimePickerTitleBase

/** Props for `<TimePickerDescription>`. */
export type TimePickerDescriptionProps = TimePickerDescriptionBaseProps
/** Accessible description for `<TimePickerContent>`. */
export const TimePickerDescription = TimePickerDescriptionBase

/** Props for `<TimePickerClose>`. */
export type TimePickerCloseProps = TimePickerCloseBaseProps
/** Overlay close button for `<TimePickerContent>`. */
export const TimePickerClose = TimePickerCloseBase

/** Props for `<TimePickerColumns>`. */
export type TimePickerColumnsProps = TimePickerColumnsBaseProps
/** Multi-column `Columns` **Time View** (`hour`, `minute`, `second`, `period`). */
export const TimePickerColumns = TimePickerColumnsBase

/** Props for `<TimePickerColumn>`. */
export type TimePickerColumnProps = TimePickerColumnBaseProps
/** Individual scrollable column inside `<TimePickerColumns>`. */
export const TimePickerColumn = TimePickerColumnBase

/** Props for `<TimePickerSlots>`. */
export type TimePickerSlotsProps = TimePickerSlotsBaseProps
/** Grid `Slots` **Time View** rendering pickable **Time Slot** buttons. */
export const TimePickerSlots = TimePickerSlotsBase

/** Props for `<TimePickerSlot>`. */
export type TimePickerSlotProps = TimePickerSlotBaseProps
/** Individual pickable **Time Slot** button inside `<TimePickerSlots>`. */
export const TimePickerSlot = TimePickerSlotBase

/** Props for `<TimePickerList>`. */
export type TimePickerListProps = TimePickerListBaseProps
/** Single-column `List` **Time View** rendering scrollable time options. */
export const TimePickerList = TimePickerListBase

/** Props for `<TimePickerPresets>`. */
export type TimePickerPresetsProps = TimePickerPresetsBaseProps
/** Container grouping `<TimePickerPreset>` shortcuts. */
export const TimePickerPresets = TimePickerPresetsBase

/** Props for `<TimePickerPreset>`. */
export type TimePickerPresetProps = TimePickerPresetBaseProps
/** Quick-select **Wall Time** preset button. */
export const TimePickerPreset = TimePickerPresetBase

/** Props for `<TimePickerFooter>`. */
export type TimePickerFooterProps = TimePickerFooterBaseProps
/** Footer container for `<TimePickerNow>`, commit, **Clear**, **Reset**, and cancel actions. */
export const TimePickerFooter = TimePickerFooterBase

/** Props for `<TimePickerNow>`. */
export type TimePickerNowProps = TimePickerNowBaseProps
/** Action button selecting the nearest enabled **Wall Time** to `getNow()`. */
export const TimePickerNow = TimePickerNowBase

/** Props for `<TimePickerApply>`. */
export type TimePickerApplyProps = TimePickerActionBaseProps
/** Confirms the active **Staged Draft** and closes the overlay. */
export const TimePickerApply = TimePickerApplyBase

/** Props for `<TimePickerClear>`. */
export type TimePickerClearProps = TimePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const TimePickerClear = TimePickerClearBase

/** Props for `<TimePickerReset>`. */
export type TimePickerResetProps = TimePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const TimePickerReset = TimePickerResetBase

/** Props for `<TimePickerCancel>`. */
export type TimePickerCancelProps = TimePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const TimePickerCancel = TimePickerCancelBase
