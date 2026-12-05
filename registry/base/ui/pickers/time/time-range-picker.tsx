"use client"

import {
  IMMEDIATE_COMMIT_DEFAULTS,
  type SelectionCommitMode,
} from "@/components/ui/selection-commit"
import {
  TimeRangePickerApplyBase,
  TimeRangePickerCancelBase,
  TimeRangePickerClearBase,
  TimeRangePickerCloseBase,
  TimeRangePickerColumnBase,
  TimeRangePickerColumnsBase,
  TimeRangePickerContentBase,
  TimeRangePickerDescriptionBase,
  TimeRangePickerDurationBase,
  TimeRangePickerDurationPresetBase,
  TimeRangePickerFooterBase,
  TimeRangePickerHeaderBase,
  TimeRangePickerInputBase,
  TimeRangePickerListBase,
  TimeRangePickerNowBase,
  TimeRangePickerPanelBase,
  TimeRangePickerPresetBase,
  TimeRangePickerPresetsBase,
  TimeRangePickerResetBase,
  TimeRangePickerRootBase,
  TimeRangePickerSlotBase,
  TimeRangePickerSlotsBase,
  TimeRangePickerTabBase,
  TimeRangePickerTabPanelBase,
  TimeRangePickerTabsBase,
  TimeRangePickerTabsListBase,
  TimeRangePickerTitleBase,
  TimeRangePickerTriggerBase,
  TimeRangePickerValueBase,
  useTimeRangePicker,
  type TimeListDisabledBehavior,
  type TimeRangeBound,
  type TimeRangeDurationPolicy,
  type TimeRangeFormatDurationFn,
  type TimeRangeParts,
  type TimeRangePickerActionBaseProps,
  type TimeRangePickerActionsHandle,
  type TimeRangePickerCloseBaseProps,
  type TimeRangePickerColumnBaseProps,
  type TimeRangePickerColumnsBaseProps,
  type TimeRangePickerContentBaseProps,
  type TimeRangePickerDescriptionBaseProps,
  type TimeRangePickerDurationBaseProps,
  type TimeRangePickerDurationPresetBaseProps,
  type TimeRangePickerFooterBaseProps,
  type TimeRangePickerHeaderBaseProps,
  type TimeRangePickerInputBaseProps,
  type TimeRangePickerListBaseProps,
  type TimeRangePickerNowBaseProps,
  type TimeRangePickerPanelBaseProps,
  type TimeRangePickerPresetBaseProps,
  type TimeRangePickerPresetsBaseProps,
  type TimeRangePickerRootBaseProps,
  type TimeRangePickerSlotBaseProps,
  type TimeRangePickerSlotsBaseProps,
  type TimeRangePickerTabBaseProps,
  type TimeRangePickerTabPanelBaseProps,
  type TimeRangePickerTabsBaseProps,
  type TimeRangePickerTabsListBaseProps,
  type TimeRangePickerTitleBaseProps,
  type TimeRangePickerTriggerBaseProps,
  type TimeRangePickerValueBaseProps,
  type TimeRangePresetResolveContext,
  type TimeRangeSlotDescriptor,
  type TimeSlotDisabledBehavior,
  type UseTimeRangePickerResult,
} from "@/components/ui/time-range-picker-base"

export { useTimeRangePicker }
export type {
  TimeListDisabledBehavior,
  TimeRangeBound,
  TimeRangeDurationPolicy,
  TimeRangeFormatDurationFn,
  TimeRangeParts,
  TimeRangePickerActionsHandle as TimeRangePickerActions,
  TimeRangePresetResolveContext,
  TimeRangeSlotDescriptor,
  TimeSlotDisabledBehavior,
  UseTimeRangePickerResult,
}

export interface TimeRangePickerProps extends Omit<
  TimeRangePickerRootBaseProps,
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
  | "commitMode"
> {
  readonly commitMode?: SelectionCommitMode | undefined
}

export function TimeRangePicker(props: TimeRangePickerProps) {
  const isControlled = Object.hasOwn(props, "value")
  const { dismissPolicy = "discard", closeOnSelect = true, ...rest } = props

  return (
    <TimeRangePickerRootBase
      {...rest}
      isControlled={isControlled}
      surface="popover"
      defaultCommitMode={IMMEDIATE_COMMIT_DEFAULTS}
      dismissPolicy={dismissPolicy}
      closeOnSelect={closeOnSelect}
      componentName="TimeRangePicker"
    />
  )
}

export type TimeRangePickerTriggerProps = TimeRangePickerTriggerBaseProps
export const TimeRangePickerTrigger = TimeRangePickerTriggerBase

export type TimeRangePickerValueProps = TimeRangePickerValueBaseProps
export const TimeRangePickerValue = TimeRangePickerValueBase

export type TimeRangePickerDurationProps = TimeRangePickerDurationBaseProps
export const TimeRangePickerDuration = TimeRangePickerDurationBase

export type TimeRangePickerInputProps = TimeRangePickerInputBaseProps
export const TimeRangePickerInput = TimeRangePickerInputBase

export type TimeRangePickerContentProps = TimeRangePickerContentBaseProps
export const TimeRangePickerContent = TimeRangePickerContentBase

export type TimeRangePickerPanelProps = TimeRangePickerPanelBaseProps
export const TimeRangePickerPanel = TimeRangePickerPanelBase

export type TimeRangePickerHeaderProps = TimeRangePickerHeaderBaseProps
export const TimeRangePickerHeader = TimeRangePickerHeaderBase

export type TimeRangePickerTitleProps = TimeRangePickerTitleBaseProps
export const TimeRangePickerTitle = TimeRangePickerTitleBase

export type TimeRangePickerDescriptionProps =
  TimeRangePickerDescriptionBaseProps
export const TimeRangePickerDescription = TimeRangePickerDescriptionBase

export type TimeRangePickerCloseProps = TimeRangePickerCloseBaseProps
export const TimeRangePickerClose = TimeRangePickerCloseBase

export type TimeRangePickerTabsProps = TimeRangePickerTabsBaseProps
export const TimeRangePickerTabs = TimeRangePickerTabsBase

export type TimeRangePickerTabsListProps = TimeRangePickerTabsListBaseProps
export const TimeRangePickerTabsList = TimeRangePickerTabsListBase

export type TimeRangePickerTabProps = TimeRangePickerTabBaseProps
export const TimeRangePickerTab = TimeRangePickerTabBase

export type TimeRangePickerTabPanelProps = TimeRangePickerTabPanelBaseProps
export const TimeRangePickerTabPanel = TimeRangePickerTabPanelBase

export type TimeRangePickerColumnsProps = TimeRangePickerColumnsBaseProps
export const TimeRangePickerColumns = TimeRangePickerColumnsBase

export type TimeRangePickerColumnProps = TimeRangePickerColumnBaseProps
export const TimeRangePickerColumn = TimeRangePickerColumnBase

export type TimeRangePickerSlotsProps = TimeRangePickerSlotsBaseProps
export const TimeRangePickerSlots = TimeRangePickerSlotsBase

export type TimeRangePickerSlotProps = TimeRangePickerSlotBaseProps
export const TimeRangePickerSlot = TimeRangePickerSlotBase

export type TimeRangePickerListProps = TimeRangePickerListBaseProps
export const TimeRangePickerList = TimeRangePickerListBase

export type TimeRangePickerPresetsProps = TimeRangePickerPresetsBaseProps
export const TimeRangePickerPresets = TimeRangePickerPresetsBase

export type TimeRangePickerPresetProps = TimeRangePickerPresetBaseProps
export const TimeRangePickerPreset = TimeRangePickerPresetBase

export type TimeRangePickerDurationPresetProps =
  TimeRangePickerDurationPresetBaseProps
export const TimeRangePickerDurationPreset = TimeRangePickerDurationPresetBase

export type TimeRangePickerFooterProps = TimeRangePickerFooterBaseProps
export const TimeRangePickerFooter = TimeRangePickerFooterBase

export type TimeRangePickerNowProps = TimeRangePickerNowBaseProps
export const TimeRangePickerNow = TimeRangePickerNowBase

export type TimeRangePickerApplyProps = TimeRangePickerActionBaseProps
export const TimeRangePickerApply = TimeRangePickerApplyBase

export type TimeRangePickerClearProps = TimeRangePickerActionBaseProps
export const TimeRangePickerClear = TimeRangePickerClearBase

export type TimeRangePickerResetProps = TimeRangePickerActionBaseProps
export const TimeRangePickerReset = TimeRangePickerResetBase

export type TimeRangePickerCancelProps = TimeRangePickerActionBaseProps
export const TimeRangePickerCancel = TimeRangePickerCancelBase
