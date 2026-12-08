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
  ResponsivePopoverActions,
  ResponsivePopoverChangeEventDetails,
  ResponsivePopoverDrawerProps,
  ResponsivePopoverSheetProps,
  ResponsivePopoverSurface,
} from "@/components/ui/responsive-popover"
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
import type {
  CompleteTimeRange,
  TimeRangeValue,
} from "@shadcn-extended/time/range"

export { useTimeRangePicker }

/** Active presentation **Surface** rendered by `<ResponsiveTimeRangePicker>`. */
export type ResponsiveTimeRangePickerSurface = ResponsivePopoverSurface
/** Imperative overlay actions handle for `<ResponsiveTimeRangePicker>`. */
export type ResponsiveTimeRangePickerActions = ResponsivePopoverActions
/** Change-event details emitted by `<ResponsiveTimeRangePicker>` across Popover, **Drawer**, and **Sheet**. */
export type ResponsiveTimeRangePickerChangeEventDetails =
  ResponsivePopoverChangeEventDetails
/** Options forwarded to the adapted **Drawer** surface. */
export type ResponsiveTimeRangePickerDrawerProps = ResponsivePopoverDrawerProps
/** Options forwarded to the adapted **Sheet** surface. */
export type ResponsiveTimeRangePickerSheetProps = ResponsivePopoverSheetProps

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

/** Props for `<ResponsiveTimeRangePicker>`. */
export interface ResponsiveTimeRangePickerProps<
  TBreakpoint extends string = Breakpoint,
> extends Omit<
  TimeRangePickerRootBaseProps<ResponsivePopoverChangeEventDetails>,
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
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?:
    RefObject<ResponsiveTimeRangePickerActions | null> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: ResponsiveTimeRangePickerDrawerProps | undefined
  /** Props forwarded to the adapted **Sheet** surface. */
  readonly sheetProps?: ResponsiveTimeRangePickerSheetProps | undefined
}

/**
 * Responsive **Time Range** picker adapting across `"popover"` (**Native Surface**),
 * **Drawer**, and **Sheet** with staged **Selection Commit** defaults on adapted
 * Surfaces, **Sticky Duration**, **Overnight Window** support, and **Partial Selection** guards.
 */
export function ResponsiveTimeRangePicker<
  TBreakpoint extends string = Breakpoint,
>(props: ResponsiveTimeRangePickerProps<TBreakpoint>) {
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
      <TimeRangePickerRootBase<ResponsivePopoverChangeEventDetails>
        {...rest}
        isControlled={isControlled}
        defaultCommitMode={STAGED_ADAPTED_COMMIT_DEFAULTS}
        dismissPolicy={dismissPolicy}
        closeOnSelect={closeOnSelect}
        shellComponent={ResponsivePickerShellAdapter}
        scrollBodyAdapter={ResponsivePickerScrollBody}
        triggerAdapter={ResponsivePickerTriggerAdapter}
        componentName="ResponsiveTimeRangePicker"
      />
    </ResponsivePickerShellAdapterProvider>
  )
}

/** Props for `<ResponsiveTimeRangePickerTrigger>`. */
export type ResponsiveTimeRangePickerTriggerProps = Omit<
  TimeRangePickerTriggerBaseProps,
  "handle"
>
/** Trigger button opening `<ResponsiveTimeRangePickerContent>`. */
export const ResponsiveTimeRangePickerTrigger: ComponentType<ResponsiveTimeRangePickerTriggerProps> =
  TimeRangePickerTriggerBase

/** Props for `<ResponsiveTimeRangePickerValue>`. */
export type ResponsiveTimeRangePickerValueProps = TimeRangePickerValueBaseProps
/** Formatted readout of the committed **Time Range** (or single bound) inside a trigger. */
export const ResponsiveTimeRangePickerValue = TimeRangePickerValueBase

/** Props for `<ResponsiveTimeRangePickerDuration>`. */
export type ResponsiveTimeRangePickerDurationProps =
  TimeRangePickerDurationBaseProps
/** Live formatted duration readout for the active **Time Range**. */
export const ResponsiveTimeRangePickerDuration = TimeRangePickerDurationBase

/** Props for `<ResponsiveTimeRangePickerInput>`. */
export type ResponsiveTimeRangePickerInputProps = TimeRangePickerInputBaseProps
/** Bound-aware `Input` **Time View** supporting tolerant parsing and arrow-key stepping. */
export const ResponsiveTimeRangePickerInput = TimeRangePickerInputBase

/** Props for `<ResponsiveTimeRangePickerContent>`. */
export type ResponsiveTimeRangePickerContentProps =
  ResponsivePickerShellContentProps

/** Adaptive overlay container rendering **Time Range** views on `"popover"`, **Drawer**, or **Sheet**. */
export function ResponsiveTimeRangePickerContent({
  finalFocus,
  children,
  ...props
}: ResponsiveTimeRangePickerContentProps) {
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

/** Props for `<ResponsiveTimeRangePickerHeader>`. */
export type ResponsiveTimeRangePickerHeaderProps = Omit<
  ResponsivePickerShellHeaderProps,
  "dataSlot" | "wrapperClassName"
>
/** Header region for `<ResponsiveTimeRangePickerTitle>` and `<ResponsiveTimeRangePickerDescription>`. */
export const ResponsiveTimeRangePickerHeader: ComponentType<ResponsiveTimeRangePickerHeaderProps> =
  ResponsivePickerShellHeader

/** Props for `<ResponsiveTimeRangePickerTitle>`. */
export type ResponsiveTimeRangePickerTitleProps =
  ResponsivePickerShellTitleProps
/** Accessible title for `<ResponsiveTimeRangePickerContent>`. */
export const ResponsiveTimeRangePickerTitle = ResponsivePickerShellTitle

/** Props for `<ResponsiveTimeRangePickerDescription>`. */
export type ResponsiveTimeRangePickerDescriptionProps =
  ResponsivePickerShellDescriptionProps
/** Accessible description for `<ResponsiveTimeRangePickerContent>`. */
export const ResponsiveTimeRangePickerDescription =
  ResponsivePickerShellDescription

/** Props for `<ResponsiveTimeRangePickerClose>`. */
export type ResponsiveTimeRangePickerCloseProps =
  ResponsivePickerShellCloseProps
/** Overlay close button for `<ResponsiveTimeRangePickerContent>`. */
export const ResponsiveTimeRangePickerClose = ResponsivePickerShellClose

/** Props for `<ResponsiveTimeRangePickerTabs>`. */
export type ResponsiveTimeRangePickerTabsProps = TimeRangePickerTabsBaseProps

/** Start/End bound switcher coordinating `"from"` and `"to"` **Time Views** with **Input Capability**-aware auto-advance. */
export function ResponsiveTimeRangePickerTabs({
  inputCapability,
  ...props
}: ResponsiveTimeRangePickerTabsProps) {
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

/** Props for `<ResponsiveTimeRangePickerTabsList>`. */
export type ResponsiveTimeRangePickerTabsListProps =
  TimeRangePickerTabsListBaseProps
/** Tab list rendering `<ResponsiveTimeRangePickerTab>` triggers for `"from"` and `"to"`. */
export const ResponsiveTimeRangePickerTabsList = TimeRangePickerTabsListBase

/** Props for `<ResponsiveTimeRangePickerTab>`. */
export type ResponsiveTimeRangePickerTabProps = TimeRangePickerTabBaseProps
/** Individual Start (`"from"`) or End (`"to"`) tab trigger. */
export const ResponsiveTimeRangePickerTab = TimeRangePickerTabBase

/** Props for `<ResponsiveTimeRangePickerTabPanel>`. */
export type ResponsiveTimeRangePickerTabPanelProps =
  TimeRangePickerTabPanelBaseProps
/** Tab panel scoping nested **Time Views** to `"from"` or `"to"`. */
export const ResponsiveTimeRangePickerTabPanel = TimeRangePickerTabPanelBase

/** Props for `<ResponsiveTimeRangePickerColumns>`. */
export type ResponsiveTimeRangePickerColumnsProps =
  TimeRangePickerColumnsBaseProps
/** Multi-column `Columns` **Time View** bound to `"from"` or `"to"`. */
export const ResponsiveTimeRangePickerColumns = TimeRangePickerColumnsBase

/** Props for `<ResponsiveTimeRangePickerColumn>`. */
export type ResponsiveTimeRangePickerColumnProps =
  TimeRangePickerColumnBaseProps
/** Individual scrollable column inside `<ResponsiveTimeRangePickerColumns>`. */
export const ResponsiveTimeRangePickerColumn = TimeRangePickerColumnBase

/** Props for `<ResponsiveTimeRangePickerSlots>`. */
export type ResponsiveTimeRangePickerSlotsProps = TimeRangePickerSlotsBaseProps
/** Grid `Slots` **Time View** supporting two-click range selection or bound-scoped picking. */
export const ResponsiveTimeRangePickerSlots = TimeRangePickerSlotsBase

/** Props for `<ResponsiveTimeRangePickerSlot>`. */
export type ResponsiveTimeRangePickerSlotProps = TimeRangePickerSlotBaseProps
/** Individual pickable **Time Slot** button inside `<ResponsiveTimeRangePickerSlots>`. */
export const ResponsiveTimeRangePickerSlot = TimeRangePickerSlotBase

/** Props for `<ResponsiveTimeRangePickerList>`. */
export type ResponsiveTimeRangePickerListProps = TimeRangePickerListBaseProps
/** Single-column `List` **Time View** bound to `"from"` or `"to"`. */
export const ResponsiveTimeRangePickerList = TimeRangePickerListBase

/** Props for `<ResponsiveTimeRangePickerPresets>`. */
export type ResponsiveTimeRangePickerPresetsProps =
  TimeRangePickerPresetsBaseProps
/** Container grouping range and duration presets. */
export const ResponsiveTimeRangePickerPresets = TimeRangePickerPresetsBase

/** Props for `<ResponsiveTimeRangePickerPreset>`. */
export type ResponsiveTimeRangePickerPresetProps =
  TimeRangePickerPresetBaseProps
/** Quick-select complete **Time Range** preset button. */
export const ResponsiveTimeRangePickerPreset = TimeRangePickerPresetBase

/** Props for `<ResponsiveTimeRangePickerDurationPreset>`. */
export type ResponsiveTimeRangePickerDurationPresetProps =
  TimeRangePickerDurationPresetBaseProps
/** Quick-select duration button computing `to` from the current `from` bound. */
export const ResponsiveTimeRangePickerDurationPreset =
  TimeRangePickerDurationPresetBase

/** Props for `<ResponsiveTimeRangePickerFooter>`. */
export type ResponsiveTimeRangePickerFooterProps =
  TimeRangePickerFooterBaseProps
/** Footer container for `<ResponsiveTimeRangePickerNow>`, commit, **Clear**, **Reset**, and cancel actions. */
export const ResponsiveTimeRangePickerFooter = TimeRangePickerFooterBase

/** Props for `<ResponsiveTimeRangePickerNow>`. */
export type ResponsiveTimeRangePickerNowProps = TimeRangePickerNowBaseProps
/** Action button setting the active bound to the nearest enabled **Wall Time** to `getNow()`. */
export const ResponsiveTimeRangePickerNow = TimeRangePickerNowBase

/** Props for `<ResponsiveTimeRangePickerApply>`. */
export type ResponsiveTimeRangePickerApplyProps = TimeRangePickerActionBaseProps
/** Confirms a valid **Staged Draft** **Time Range** and closes the overlay. */
export const ResponsiveTimeRangePickerApply = TimeRangePickerApplyBase

/** Props for `<ResponsiveTimeRangePickerClear>`. */
export type ResponsiveTimeRangePickerClearProps = TimeRangePickerActionBaseProps
/** Empties the current **Time Range** (**Clear**) when permitted without closing the overlay. */
export const ResponsiveTimeRangePickerClear = TimeRangePickerClearBase

/** Props for `<ResponsiveTimeRangePickerReset>`. */
export type ResponsiveTimeRangePickerResetProps = TimeRangePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const ResponsiveTimeRangePickerReset = TimeRangePickerResetBase

/** Props for `<ResponsiveTimeRangePickerCancel>`. */
export type ResponsiveTimeRangePickerCancelProps =
  TimeRangePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const ResponsiveTimeRangePickerCancel = TimeRangePickerCancelBase
