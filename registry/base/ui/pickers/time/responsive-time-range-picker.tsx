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

export type ResponsiveTimeRangePickerSurface = ResponsivePopoverSurface
export type ResponsiveTimeRangePickerActions = ResponsivePopoverActions
export type ResponsiveTimeRangePickerChangeEventDetails =
  ResponsivePopoverChangeEventDetails
export type ResponsiveTimeRangePickerDrawerProps = ResponsivePopoverDrawerProps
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
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly actionsRef?:
    RefObject<ResponsiveTimeRangePickerActions | null> | undefined
  readonly drawerProps?: ResponsiveTimeRangePickerDrawerProps | undefined
  readonly sheetProps?: ResponsiveTimeRangePickerSheetProps | undefined
}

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

export type ResponsiveTimeRangePickerTriggerProps = Omit<
  TimeRangePickerTriggerBaseProps,
  "handle"
>
export const ResponsiveTimeRangePickerTrigger: ComponentType<ResponsiveTimeRangePickerTriggerProps> =
  TimeRangePickerTriggerBase

export type ResponsiveTimeRangePickerValueProps = TimeRangePickerValueBaseProps
export const ResponsiveTimeRangePickerValue = TimeRangePickerValueBase

export type ResponsiveTimeRangePickerDurationProps =
  TimeRangePickerDurationBaseProps
export const ResponsiveTimeRangePickerDuration = TimeRangePickerDurationBase

export type ResponsiveTimeRangePickerInputProps = TimeRangePickerInputBaseProps
export const ResponsiveTimeRangePickerInput = TimeRangePickerInputBase

export type ResponsiveTimeRangePickerContentProps =
  ResponsivePickerShellContentProps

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

export type ResponsiveTimeRangePickerHeaderProps = Omit<
  ResponsivePickerShellHeaderProps,
  "dataSlot" | "wrapperClassName"
>
export const ResponsiveTimeRangePickerHeader: ComponentType<ResponsiveTimeRangePickerHeaderProps> =
  ResponsivePickerShellHeader

export type ResponsiveTimeRangePickerTitleProps =
  ResponsivePickerShellTitleProps
export const ResponsiveTimeRangePickerTitle = ResponsivePickerShellTitle

export type ResponsiveTimeRangePickerDescriptionProps =
  ResponsivePickerShellDescriptionProps
export const ResponsiveTimeRangePickerDescription =
  ResponsivePickerShellDescription

export type ResponsiveTimeRangePickerCloseProps =
  ResponsivePickerShellCloseProps
export const ResponsiveTimeRangePickerClose = ResponsivePickerShellClose

export type ResponsiveTimeRangePickerTabsProps = TimeRangePickerTabsBaseProps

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

export type ResponsiveTimeRangePickerTabsListProps =
  TimeRangePickerTabsListBaseProps
export const ResponsiveTimeRangePickerTabsList = TimeRangePickerTabsListBase

export type ResponsiveTimeRangePickerTabProps = TimeRangePickerTabBaseProps
export const ResponsiveTimeRangePickerTab = TimeRangePickerTabBase

export type ResponsiveTimeRangePickerTabPanelProps =
  TimeRangePickerTabPanelBaseProps
export const ResponsiveTimeRangePickerTabPanel = TimeRangePickerTabPanelBase

export type ResponsiveTimeRangePickerColumnsProps =
  TimeRangePickerColumnsBaseProps
export const ResponsiveTimeRangePickerColumns = TimeRangePickerColumnsBase

export type ResponsiveTimeRangePickerColumnProps =
  TimeRangePickerColumnBaseProps
export const ResponsiveTimeRangePickerColumn = TimeRangePickerColumnBase

export type ResponsiveTimeRangePickerSlotsProps = TimeRangePickerSlotsBaseProps
export const ResponsiveTimeRangePickerSlots = TimeRangePickerSlotsBase

export type ResponsiveTimeRangePickerSlotProps = TimeRangePickerSlotBaseProps
export const ResponsiveTimeRangePickerSlot = TimeRangePickerSlotBase

export type ResponsiveTimeRangePickerListProps = TimeRangePickerListBaseProps
export const ResponsiveTimeRangePickerList = TimeRangePickerListBase

export type ResponsiveTimeRangePickerPresetsProps =
  TimeRangePickerPresetsBaseProps
export const ResponsiveTimeRangePickerPresets = TimeRangePickerPresetsBase

export type ResponsiveTimeRangePickerPresetProps =
  TimeRangePickerPresetBaseProps
export const ResponsiveTimeRangePickerPreset = TimeRangePickerPresetBase

export type ResponsiveTimeRangePickerDurationPresetProps =
  TimeRangePickerDurationPresetBaseProps
export const ResponsiveTimeRangePickerDurationPreset =
  TimeRangePickerDurationPresetBase

export type ResponsiveTimeRangePickerFooterProps =
  TimeRangePickerFooterBaseProps
export const ResponsiveTimeRangePickerFooter = TimeRangePickerFooterBase

export type ResponsiveTimeRangePickerNowProps = TimeRangePickerNowBaseProps
export const ResponsiveTimeRangePickerNow = TimeRangePickerNowBase

export type ResponsiveTimeRangePickerApplyProps = TimeRangePickerActionBaseProps
export const ResponsiveTimeRangePickerApply = TimeRangePickerApplyBase

export type ResponsiveTimeRangePickerClearProps = TimeRangePickerActionBaseProps
export const ResponsiveTimeRangePickerClear = TimeRangePickerClearBase

export type ResponsiveTimeRangePickerResetProps = TimeRangePickerActionBaseProps
export const ResponsiveTimeRangePickerReset = TimeRangePickerResetBase

export type ResponsiveTimeRangePickerCancelProps =
  TimeRangePickerActionBaseProps
export const ResponsiveTimeRangePickerCancel = TimeRangePickerCancelBase
