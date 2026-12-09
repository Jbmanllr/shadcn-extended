"use client"

import { use, useCallback, type ComponentType, type RefObject } from "react"

import { findPickerTabsInitialFocusTarget } from "@/components/ui/picker-tabs"
import { ResponsivePickerScrollBody } from "@/components/ui/responsive-picker-frame"
import {
  ResponsivePickerShellAdapter,
  ResponsivePickerShellAdapterProvider,
  ResponsivePickerShellClose,
  ResponsivePickerShellContent,
  ResponsivePickerShellDescription,
  ResponsivePickerShellHeader,
  ResponsivePickerShellTitle,
  ResponsivePickerTriggerAdapter,
  createTimeViewInitialFocusTarget,
  type ResponsivePickerShellCloseProps,
  type ResponsivePickerShellContentProps,
  type ResponsivePickerShellDescriptionProps,
  type ResponsivePickerShellHeaderProps,
  type ResponsivePickerShellTitleProps,
} from "@/components/ui/responsive-picker-shell"
import type {
  SysthemePopoverActions,
  SysthemePopoverChangeEventDetails,
  SysthemePopoverDrawerProps,
  SysthemePopoverSheetProps,
  SysthemePopoverSurface,
} from "@/components/ui/systheme-popover"
import { STAGED_ADAPTED_COMMIT_DEFAULTS } from "@/components/ui/selection-commit"
import {
  TimeRangePickerApplyBase,
  TimeRangePickerCancelBase,
  TimeRangePickerClearBase,
  TimeRangePickerColumnBase,
  TimeRangePickerColumnsBase,
  TimeRangePickerDurationBase,
  TimeRangePickerDurationPresetBase,
  TimeRangePickerFooterBase,
  TimeRangePickerInputBase,
  TimeRangePickerListBase,
  TimeRangePickerNowBase,
  TimeRangePickerOverlayScope,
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
  TimeRangePickerTriggerBase,
  TimeRangePickerValueBase,
  useTimeRangeActions,
  useTimeRangePicker,
  type TimeListDisabledBehavior,
  type TimeRangeBound,
  type TimeRangeDurationPolicy,
  type TimeRangeFormatDurationFn,
  type TimeRangeParts,
  type TimeRangePickerActionBaseProps,
  type TimeRangePickerColumnBaseProps,
  type TimeRangePickerColumnsBaseProps,
  type TimeRangePickerDurationBaseProps,
  type TimeRangePickerDurationPresetBaseProps,
  type TimeRangePickerFooterBaseProps,
  type TimeRangePickerInputBaseProps,
  type TimeRangePickerListBaseProps,
  type TimeRangePickerNowBaseProps,
  type TimeRangePickerPresetBaseProps,
  type TimeRangePickerPresetsBaseProps,
  type TimeRangePickerRootBaseProps,
  type TimeRangePickerSlotBaseProps,
  type TimeRangePickerSlotsBaseProps,
  type TimeRangePickerTabBaseProps,
  type TimeRangePickerTabPanelBaseProps,
  type TimeRangePickerTabsBaseProps,
  type TimeRangePickerTabsListBaseProps,
  type TimeRangePickerTriggerBaseProps,
  type TimeRangePickerValueBaseProps,
  type TimeRangePresetResolveContext,
  type TimeRangeSlotDescriptor,
  type TimeSlotDisabledBehavior,
  type UseTimeRangePickerResult,
} from "@/components/ui/time-range-picker-base"
import { InputCapabilityContext } from "@/lib/input-capability-context"
import type {
  Breakpoint,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import type { CompleteTimeRange, TimeRangeValue } from "@systheme/time/range"

export { useTimeRangePicker }

/** Active presentation **Surface** rendered by `<SysthemeTimeRangePicker>`. */
export type SysthemeTimeRangePickerSurface = SysthemePopoverSurface
/** Imperative overlay actions handle for `<SysthemeTimeRangePicker>`. */
export type SysthemeTimeRangePickerActions = SysthemePopoverActions
/** Change-event details emitted by `<SysthemeTimeRangePicker>` across Popover, **Drawer**, and **Sheet**. */
export type SysthemeTimeRangePickerChangeEventDetails =
  SysthemePopoverChangeEventDetails
/** Options forwarded to the adapted **Drawer** surface. */
export type SysthemeTimeRangePickerDrawerProps = SysthemePopoverDrawerProps
/** Options forwarded to the adapted **Sheet** surface. */
export type SysthemeTimeRangePickerSheetProps = SysthemePopoverSheetProps

export type {
  CompleteTimeRange,
  TimeListDisabledBehavior,
  TimeRangeBound,
  TimeRangeDurationPolicy,
  TimeRangeFormatDurationFn,
  TimeRangeParts,
  TimeRangePresetResolveContext,
  TimeRangeSlotDescriptor,
  TimeRangeValue,
  TimeSlotDisabledBehavior,
  UseTimeRangePickerResult,
}

const getResponsiveTimeRangePickerInitialFocusTarget =
  createTimeViewInitialFocusTarget("time-range-picker", {
    resolveInTabs: findPickerTabsInitialFocusTarget,
  })

/** Props for `<SysthemeTimeRangePicker>`. */
export interface SysthemeTimeRangePickerProps<
  TBreakpoint extends string = Breakpoint,
> extends Omit<
  TimeRangePickerRootBaseProps<SysthemePopoverChangeEventDetails>,
  | "isControlled"
  | "surface"
  | "edge"
  | "modal"
  | "actionsRef"
  | "renderOverlay"
  | "shellComponent"
  | "scrollBodyAdapter"
  | "triggerAdapter"
  | "componentName"
  | "enableLiveRegion"
  | "defaultCommitMode"
> {
  /** Breakpoint-to-Surface map adapting between `"popover"` (**Native Surface**), **Drawer**, and **Sheet**. */
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  /** Per-Surface modal configuration. */
  readonly modal?: ResponsiveModalProp<SysthemePopoverSurface> | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?:
    RefObject<SysthemeTimeRangePickerActions | null> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: SysthemeTimeRangePickerDrawerProps | undefined
  /** Props forwarded to the adapted **Sheet** surface. */
  readonly sheetProps?: SysthemeTimeRangePickerSheetProps | undefined
}

/**
 * Responsive **Time Range** picker adapting across `"popover"` (**Native Surface**),
 * **Drawer**, and **Sheet** with staged **Selection Commit** defaults on adapted
 * Surfaces, **Sticky Duration**, **Overnight Window** support, and **Partial Selection** guards.
 */
export function SysthemeTimeRangePicker<
  TBreakpoint extends string = Breakpoint,
>(props: SysthemeTimeRangePickerProps<TBreakpoint>) {
  const isControlled = Object.hasOwn(props, "value")
  const {
    responsive,
    modal,
    drawerProps,
    sheetProps,
    dismissPolicy = "discard",
    closeOnSelect = true,
    ...rest
  } = props

  return (
    <ResponsivePickerShellAdapterProvider
      responsive={responsive}
      modal={modal}
      drawerProps={drawerProps}
      sheetProps={sheetProps}
      getInitialFocusTarget={getResponsiveTimeRangePickerInitialFocusTarget}
      trackTriggerId
    >
      <TimeRangePickerRootBase<SysthemePopoverChangeEventDetails>
        {...rest}
        isControlled={isControlled}
        defaultCommitMode={STAGED_ADAPTED_COMMIT_DEFAULTS}
        dismissPolicy={dismissPolicy}
        closeOnSelect={closeOnSelect}
        shellComponent={ResponsivePickerShellAdapter}
        scrollBodyAdapter={ResponsivePickerScrollBody}
        triggerAdapter={ResponsivePickerTriggerAdapter}
        componentName="SysthemeTimeRangePicker"
      />
    </ResponsivePickerShellAdapterProvider>
  )
}

/** Props for `<SysthemeTimeRangePickerTrigger>`. */
export type SysthemeTimeRangePickerTriggerProps = Omit<
  TimeRangePickerTriggerBaseProps,
  "handle"
>
/** Trigger button opening `<SysthemeTimeRangePickerContent>`. */
export const SysthemeTimeRangePickerTrigger: ComponentType<SysthemeTimeRangePickerTriggerProps> =
  TimeRangePickerTriggerBase

/** Props for `<SysthemeTimeRangePickerValue>`. */
export type SysthemeTimeRangePickerValueProps = TimeRangePickerValueBaseProps
/** Formatted readout of the committed **Time Range** (or single bound) inside a trigger. */
export const SysthemeTimeRangePickerValue = TimeRangePickerValueBase

/** Props for `<SysthemeTimeRangePickerDuration>`. */
export type SysthemeTimeRangePickerDurationProps =
  TimeRangePickerDurationBaseProps
/** Live formatted duration readout for the active **Time Range**. */
export const SysthemeTimeRangePickerDuration = TimeRangePickerDurationBase

/** Props for `<SysthemeTimeRangePickerInput>`. */
export type SysthemeTimeRangePickerInputProps = TimeRangePickerInputBaseProps
/** Bound-aware `Input` **Time View** supporting tolerant parsing and arrow-key stepping. */
export const SysthemeTimeRangePickerInput = TimeRangePickerInputBase

/** Props for `<SysthemeTimeRangePickerContent>`. */
export type SysthemeTimeRangePickerContentProps =
  ResponsivePickerShellContentProps

/** Adaptive overlay container rendering **Time Range** views on `"popover"`, **Drawer**, or **Sheet**. */
export function SysthemeTimeRangePickerContent({
  finalFocus,
  children,
  ...props
}: SysthemeTimeRangePickerContentProps) {
  const actions = useTimeRangeActions()
  const resolvedFinalFocus = useCallback(
    () => actions.getLastTriggerElement() ?? true,
    [actions],
  )

  return (
    <ResponsivePickerShellContent
      finalFocus={finalFocus ?? resolvedFinalFocus}
      {...props}
    >
      <TimeRangePickerOverlayScope>{children}</TimeRangePickerOverlayScope>
    </ResponsivePickerShellContent>
  )
}

/** Props for `<SysthemeTimeRangePickerHeader>`. */
export type SysthemeTimeRangePickerHeaderProps = Omit<
  ResponsivePickerShellHeaderProps,
  "dataSlot" | "wrapperClassName"
>
/** Header region for `<SysthemeTimeRangePickerTitle>` and `<SysthemeTimeRangePickerDescription>`. */
export const SysthemeTimeRangePickerHeader: ComponentType<SysthemeTimeRangePickerHeaderProps> =
  ResponsivePickerShellHeader

/** Props for `<SysthemeTimeRangePickerTitle>`. */
export type SysthemeTimeRangePickerTitleProps = ResponsivePickerShellTitleProps
/** Accessible title for `<SysthemeTimeRangePickerContent>`. */
export const SysthemeTimeRangePickerTitle = ResponsivePickerShellTitle

/** Props for `<SysthemeTimeRangePickerDescription>`. */
export type SysthemeTimeRangePickerDescriptionProps =
  ResponsivePickerShellDescriptionProps
/** Accessible description for `<SysthemeTimeRangePickerContent>`. */
export const SysthemeTimeRangePickerDescription =
  ResponsivePickerShellDescription

/** Props for `<SysthemeTimeRangePickerClose>`. */
export type SysthemeTimeRangePickerCloseProps = ResponsivePickerShellCloseProps
/** Overlay close button for `<SysthemeTimeRangePickerContent>`. */
export const SysthemeTimeRangePickerClose = ResponsivePickerShellClose

/** Props for `<SysthemeTimeRangePickerTabs>`. */
export type SysthemeTimeRangePickerTabsProps = TimeRangePickerTabsBaseProps

/** Start/End bound switcher coordinating `"from"` and `"to"` **Time Views** with **Input Capability**-aware auto-advance. */
export function SysthemeTimeRangePickerTabs({
  inputCapability,
  ...props
}: SysthemeTimeRangePickerTabsProps) {
  const inputCapabilityContext = use(InputCapabilityContext)
  return (
    <TimeRangePickerTabsBase
      inputCapability={
        inputCapability ?? inputCapabilityContext.inputCapability
      }
      {...props}
    />
  )
}

/** Props for `<SysthemeTimeRangePickerTabsList>`. */
export type SysthemeTimeRangePickerTabsListProps =
  TimeRangePickerTabsListBaseProps
/** Tab list rendering `<SysthemeTimeRangePickerTab>` triggers for `"from"` and `"to"`. */
export const SysthemeTimeRangePickerTabsList = TimeRangePickerTabsListBase

/** Props for `<SysthemeTimeRangePickerTab>`. */
export type SysthemeTimeRangePickerTabProps = TimeRangePickerTabBaseProps
/** Individual Start (`"from"`) or End (`"to"`) tab trigger. */
export const SysthemeTimeRangePickerTab = TimeRangePickerTabBase

/** Props for `<SysthemeTimeRangePickerTabPanel>`. */
export type SysthemeTimeRangePickerTabPanelProps =
  TimeRangePickerTabPanelBaseProps
/** Tab panel scoping nested **Time Views** to `"from"` or `"to"`. */
export const SysthemeTimeRangePickerTabPanel = TimeRangePickerTabPanelBase

/** Props for `<SysthemeTimeRangePickerColumns>`. */
export type SysthemeTimeRangePickerColumnsProps =
  TimeRangePickerColumnsBaseProps
/** Multi-column `Columns` **Time View** bound to `"from"` or `"to"`. */
export const SysthemeTimeRangePickerColumns = TimeRangePickerColumnsBase

/** Props for `<SysthemeTimeRangePickerColumn>`. */
export type SysthemeTimeRangePickerColumnProps = TimeRangePickerColumnBaseProps
/** Individual scrollable column inside `<SysthemeTimeRangePickerColumns>`. */
export const SysthemeTimeRangePickerColumn = TimeRangePickerColumnBase

/** Props for `<SysthemeTimeRangePickerSlots>`. */
export type SysthemeTimeRangePickerSlotsProps = TimeRangePickerSlotsBaseProps
/** Grid `Slots` **Time View** supporting two-click range selection or bound-scoped picking. */
export const SysthemeTimeRangePickerSlots = TimeRangePickerSlotsBase

/** Props for `<SysthemeTimeRangePickerSlot>`. */
export type SysthemeTimeRangePickerSlotProps = TimeRangePickerSlotBaseProps
/** Individual pickable **Time Slot** button inside `<SysthemeTimeRangePickerSlots>`. */
export const SysthemeTimeRangePickerSlot = TimeRangePickerSlotBase

/** Props for `<SysthemeTimeRangePickerList>`. */
export type SysthemeTimeRangePickerListProps = TimeRangePickerListBaseProps
/** Single-column `List` **Time View** bound to `"from"` or `"to"`. */
export const SysthemeTimeRangePickerList = TimeRangePickerListBase

/** Props for `<SysthemeTimeRangePickerPresets>`. */
export type SysthemeTimeRangePickerPresetsProps =
  TimeRangePickerPresetsBaseProps
/** Container grouping range and duration presets. */
export const SysthemeTimeRangePickerPresets = TimeRangePickerPresetsBase

/** Props for `<SysthemeTimeRangePickerPreset>`. */
export type SysthemeTimeRangePickerPresetProps = TimeRangePickerPresetBaseProps
/** Quick-select complete **Time Range** preset button. */
export const SysthemeTimeRangePickerPreset = TimeRangePickerPresetBase

/** Props for `<SysthemeTimeRangePickerDurationPreset>`. */
export type SysthemeTimeRangePickerDurationPresetProps =
  TimeRangePickerDurationPresetBaseProps
/** Quick-select duration button computing `to` from the current `from` bound. */
export const SysthemeTimeRangePickerDurationPreset =
  TimeRangePickerDurationPresetBase

/** Props for `<SysthemeTimeRangePickerFooter>`. */
export type SysthemeTimeRangePickerFooterProps = TimeRangePickerFooterBaseProps
/** Footer container for `<SysthemeTimeRangePickerNow>`, commit, **Clear**, **Reset**, and cancel actions. */
export const SysthemeTimeRangePickerFooter = TimeRangePickerFooterBase

/** Props for `<SysthemeTimeRangePickerNow>`. */
export type SysthemeTimeRangePickerNowProps = TimeRangePickerNowBaseProps
/** Action button setting the active bound to the nearest enabled **Wall Time** to `getNow()`. */
export const SysthemeTimeRangePickerNow = TimeRangePickerNowBase

/** Props for `<SysthemeTimeRangePickerApply>`. */
export type SysthemeTimeRangePickerApplyProps = TimeRangePickerActionBaseProps
/** Confirms a valid **Staged Draft** **Time Range** and closes the overlay. */
export const SysthemeTimeRangePickerApply = TimeRangePickerApplyBase

/** Props for `<SysthemeTimeRangePickerClear>`. */
export type SysthemeTimeRangePickerClearProps = TimeRangePickerActionBaseProps
/** Empties the current **Time Range** (**Clear**) when permitted without closing the overlay. */
export const SysthemeTimeRangePickerClear = TimeRangePickerClearBase

/** Props for `<SysthemeTimeRangePickerReset>`. */
export type SysthemeTimeRangePickerResetProps = TimeRangePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const SysthemeTimeRangePickerReset = TimeRangePickerResetBase

/** Props for `<SysthemeTimeRangePickerCancel>`. */
export type SysthemeTimeRangePickerCancelProps = TimeRangePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const SysthemeTimeRangePickerCancel = TimeRangePickerCancelBase
