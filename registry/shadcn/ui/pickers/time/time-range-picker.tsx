"use client"

import {
  IMMEDIATE_COMMIT_DEFAULTS,
  type SelectionCommitMode,
} from "@/components/ui/shadcn-extended/selection-commit"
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
} from "@/components/ui/shadcn-extended/time-range-picker-base"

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

/** Props for `<TimeRangePicker>`. */
export interface TimeRangePickerProps extends Omit<
  TimeRangePickerRootBaseProps,
  | "isControlled"
  | "surface"
  | "edge"
  | "renderOverlay"
  | "shellComponent"
  | "scrollBodyAdapter"
  | "componentName"
  | "enableLiveRegion"
  | "defaultCommitMode"
  | "commitMode"
> {
  /** **Selection Commit** policy (`"immediate"` default or `"staged"`). */
  readonly commitMode?: SelectionCommitMode | undefined
}

/**
 * Non-responsive **Time Range** picker supporting Start/End `Tabs`, two-click
 * `Slots`, `Columns`, `List`, and `Input` **Time Views** with **Sticky Duration**,
 * **Overnight Window** support, and **Partial Selection** guards.
 */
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

/** Props for `<TimeRangePickerTrigger>`. */
export type TimeRangePickerTriggerProps = TimeRangePickerTriggerBaseProps
/** Trigger button opening `<TimeRangePickerContent>`. */
export const TimeRangePickerTrigger = TimeRangePickerTriggerBase

/** Props for `<TimeRangePickerValue>`. */
export type TimeRangePickerValueProps = TimeRangePickerValueBaseProps
/** Formatted readout of the committed **Time Range** (or single bound) inside a trigger. */
export const TimeRangePickerValue = TimeRangePickerValueBase

/** Props for `<TimeRangePickerDuration>`. */
export type TimeRangePickerDurationProps = TimeRangePickerDurationBaseProps
/** Live formatted duration readout for the active **Time Range**. */
export const TimeRangePickerDuration = TimeRangePickerDurationBase

/** Props for `<TimeRangePickerInput>`. */
export type TimeRangePickerInputProps = TimeRangePickerInputBaseProps
/** Bound-aware `Input` **Time View** supporting tolerant parsing and arrow-key stepping. */
export const TimeRangePickerInput = TimeRangePickerInputBase

/** Props for `<TimeRangePickerContent>`. */
export type TimeRangePickerContentProps = TimeRangePickerContentBaseProps
/** Popover overlay container for `<TimeRangePicker>`. */
export const TimeRangePickerContent = TimeRangePickerContentBase

/** Props for `<TimeRangePickerPanel>`. */
export type TimeRangePickerPanelProps = TimeRangePickerPanelBaseProps
/** Always-visible inline panel container for `<TimeRangePicker>` without an overlay. */
export const TimeRangePickerPanel = TimeRangePickerPanelBase

/** Props for `<TimeRangePickerHeader>`. */
export type TimeRangePickerHeaderProps = TimeRangePickerHeaderBaseProps
/** Header region for `<TimeRangePickerTitle>` and `<TimeRangePickerDescription>`. */
export const TimeRangePickerHeader = TimeRangePickerHeaderBase

/** Props for `<TimeRangePickerTitle>`. */
export type TimeRangePickerTitleProps = TimeRangePickerTitleBaseProps
/** Accessible title for `<TimeRangePickerContent>`. */
export const TimeRangePickerTitle = TimeRangePickerTitleBase

/** Props for `<TimeRangePickerDescription>`. */
export type TimeRangePickerDescriptionProps =
  TimeRangePickerDescriptionBaseProps
/** Accessible description for `<TimeRangePickerContent>`. */
export const TimeRangePickerDescription = TimeRangePickerDescriptionBase

/** Props for `<TimeRangePickerClose>`. */
export type TimeRangePickerCloseProps = TimeRangePickerCloseBaseProps
/** Overlay close button for `<TimeRangePickerContent>`. */
export const TimeRangePickerClose = TimeRangePickerCloseBase

/** Props for `<TimeRangePickerTabs>`. */
export type TimeRangePickerTabsProps = TimeRangePickerTabsBaseProps
/** Start/End bound switcher coordinating `"from"` and `"to"` **Time Views** with auto-advance. */
export const TimeRangePickerTabs = TimeRangePickerTabsBase

/** Props for `<TimeRangePickerTabsList>`. */
export type TimeRangePickerTabsListProps = TimeRangePickerTabsListBaseProps
/** Tab list rendering `<TimeRangePickerTab>` triggers for `"from"` and `"to"`. */
export const TimeRangePickerTabsList = TimeRangePickerTabsListBase

/** Props for `<TimeRangePickerTab>`. */
export type TimeRangePickerTabProps = TimeRangePickerTabBaseProps
/** Individual Start (`"from"`) or End (`"to"`) tab trigger. */
export const TimeRangePickerTab = TimeRangePickerTabBase

/** Props for `<TimeRangePickerTabPanel>`. */
export type TimeRangePickerTabPanelProps = TimeRangePickerTabPanelBaseProps
/** Tab panel scoping nested **Time Views** to `"from"` or `"to"`. */
export const TimeRangePickerTabPanel = TimeRangePickerTabPanelBase

/** Props for `<TimeRangePickerColumns>`. */
export type TimeRangePickerColumnsProps = TimeRangePickerColumnsBaseProps
/** Multi-column `Columns` **Time View** bound to `"from"` or `"to"`. */
export const TimeRangePickerColumns = TimeRangePickerColumnsBase

/** Props for `<TimeRangePickerColumn>`. */
export type TimeRangePickerColumnProps = TimeRangePickerColumnBaseProps
/** Individual scrollable column inside `<TimeRangePickerColumns>`. */
export const TimeRangePickerColumn = TimeRangePickerColumnBase

/** Props for `<TimeRangePickerSlots>`. */
export type TimeRangePickerSlotsProps = TimeRangePickerSlotsBaseProps
/** Grid `Slots` **Time View** supporting two-click range selection or bound-scoped picking. */
export const TimeRangePickerSlots = TimeRangePickerSlotsBase

/** Props for `<TimeRangePickerSlot>`. */
export type TimeRangePickerSlotProps = TimeRangePickerSlotBaseProps
/** Individual pickable **Time Slot** button inside `<TimeRangePickerSlots>`. */
export const TimeRangePickerSlot = TimeRangePickerSlotBase

/** Props for `<TimeRangePickerList>`. */
export type TimeRangePickerListProps = TimeRangePickerListBaseProps
/** Single-column `List` **Time View** bound to `"from"` or `"to"`. */
export const TimeRangePickerList = TimeRangePickerListBase

/** Props for `<TimeRangePickerPresets>`. */
export type TimeRangePickerPresetsProps = TimeRangePickerPresetsBaseProps
/** Container grouping range and duration presets. */
export const TimeRangePickerPresets = TimeRangePickerPresetsBase

/** Props for `<TimeRangePickerPreset>`. */
export type TimeRangePickerPresetProps = TimeRangePickerPresetBaseProps
/** Quick-select complete **Time Range** preset button. */
export const TimeRangePickerPreset = TimeRangePickerPresetBase

/** Props for `<TimeRangePickerDurationPreset>`. */
export type TimeRangePickerDurationPresetProps =
  TimeRangePickerDurationPresetBaseProps
/** Quick-select duration button computing `to` from the current `from` bound. */
export const TimeRangePickerDurationPreset = TimeRangePickerDurationPresetBase

/** Props for `<TimeRangePickerFooter>`. */
export type TimeRangePickerFooterProps = TimeRangePickerFooterBaseProps
/** Footer container for `<TimeRangePickerNow>`, commit, **Clear**, **Reset**, and cancel actions. */
export const TimeRangePickerFooter = TimeRangePickerFooterBase

/** Props for `<TimeRangePickerNow>`. */
export type TimeRangePickerNowProps = TimeRangePickerNowBaseProps
/** Action button setting the active bound to the nearest enabled **Wall Time** to `getNow()`. */
export const TimeRangePickerNow = TimeRangePickerNowBase

/** Props for `<TimeRangePickerApply>`. */
export type TimeRangePickerApplyProps = TimeRangePickerActionBaseProps
/** Confirms a valid **Staged Draft** **Time Range** and closes the overlay. */
export const TimeRangePickerApply = TimeRangePickerApplyBase

/** Props for `<TimeRangePickerClear>`. */
export type TimeRangePickerClearProps = TimeRangePickerActionBaseProps
/** Empties the current **Time Range** (**Clear**) when permitted without closing the overlay. */
export const TimeRangePickerClear = TimeRangePickerClearBase

/** Props for `<TimeRangePickerReset>`. */
export type TimeRangePickerResetProps = TimeRangePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const TimeRangePickerReset = TimeRangePickerResetBase

/** Props for `<TimeRangePickerCancel>`. */
export type TimeRangePickerCancelProps = TimeRangePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const TimeRangePickerCancel = TimeRangePickerCancelBase
