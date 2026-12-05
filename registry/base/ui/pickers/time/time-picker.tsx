"use client"

import {
  IMMEDIATE_COMMIT_DEFAULTS,
  type SelectionCommitMode,
} from "@/components/ui/selection-commit"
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
} from "@/components/ui/time-picker-base"

export { useTimePicker }
export type {
  TimeListDisabledBehavior,
  TimePickerActionsHandle as TimePickerActions,
  TimePickerPresetResolveContext,
  TimeSlotDescriptor,
  TimeSlotDisabledBehavior,
  UseTimePickerResult,
}

export interface TimePickerProps extends Omit<
  TimePickerRootBaseProps,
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
  | "onResolveTypedWallTime"
  | "commitMode"
> {
  readonly commitMode?: SelectionCommitMode | undefined
}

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

export type TimePickerTriggerProps = TimePickerTriggerBaseProps
export const TimePickerTrigger = TimePickerTriggerBase

export type TimePickerValueProps = TimePickerValueBaseProps
export const TimePickerValue = TimePickerValueBase

export type TimePickerInputProps = TimePickerInputBaseProps
export const TimePickerInput = TimePickerInputBase

export type TimePickerContentProps = TimePickerContentBaseProps
export const TimePickerContent = TimePickerContentBase

export type TimePickerPanelProps = TimePickerPanelBaseProps
export const TimePickerPanel = TimePickerPanelBase

export type TimePickerHeaderProps = TimePickerHeaderBaseProps
export const TimePickerHeader = TimePickerHeaderBase

export type TimePickerTitleProps = TimePickerTitleBaseProps
export const TimePickerTitle = TimePickerTitleBase

export type TimePickerDescriptionProps = TimePickerDescriptionBaseProps
export const TimePickerDescription = TimePickerDescriptionBase

export type TimePickerCloseProps = TimePickerCloseBaseProps
export const TimePickerClose = TimePickerCloseBase

export type TimePickerColumnsProps = TimePickerColumnsBaseProps
export const TimePickerColumns = TimePickerColumnsBase

export type TimePickerColumnProps = TimePickerColumnBaseProps
export const TimePickerColumn = TimePickerColumnBase

export type TimePickerSlotsProps = TimePickerSlotsBaseProps
export const TimePickerSlots = TimePickerSlotsBase

export type TimePickerSlotProps = TimePickerSlotBaseProps
export const TimePickerSlot = TimePickerSlotBase

export type TimePickerListProps = TimePickerListBaseProps
export const TimePickerList = TimePickerListBase

export type TimePickerPresetsProps = TimePickerPresetsBaseProps
export const TimePickerPresets = TimePickerPresetsBase

export type TimePickerPresetProps = TimePickerPresetBaseProps
export const TimePickerPreset = TimePickerPresetBase

export type TimePickerFooterProps = TimePickerFooterBaseProps
export const TimePickerFooter = TimePickerFooterBase

export type TimePickerNowProps = TimePickerNowBaseProps
export const TimePickerNow = TimePickerNowBase

export type TimePickerApplyProps = TimePickerActionBaseProps
export const TimePickerApply = TimePickerApplyBase

export type TimePickerClearProps = TimePickerActionBaseProps
export const TimePickerClear = TimePickerClearBase

export type TimePickerResetProps = TimePickerActionBaseProps
export const TimePickerReset = TimePickerResetBase

export type TimePickerCancelProps = TimePickerActionBaseProps
export const TimePickerCancel = TimePickerCancelBase
