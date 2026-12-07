"use client"

import type { ComponentType, RefObject } from "react"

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
import { IMMEDIATE_COMMIT_DEFAULTS } from "@/components/ui/selection-commit"
import {
  TimePickerApplyBase,
  TimePickerCancelBase,
  TimePickerClearBase,
  TimePickerColumnBase,
  TimePickerColumnsBase,
  TimePickerContainerContext,
  TimePickerFooterBase,
  TimePickerInputBase,
  TimePickerListBase,
  TimePickerNowBase,
  TimePickerPresetBase,
  TimePickerPresetsBase,
  TimePickerResetBase,
  TimePickerRootBase,
  TimePickerSlotBase,
  TimePickerSlotsBase,
  TimePickerTriggerBase,
  TimePickerValueBase,
  useTimePicker,
  type TimeListDisabledBehavior,
  type TimePickerActionBaseProps,
  type TimePickerColumnBaseProps,
  type TimePickerColumnsBaseProps,
  type TimePickerFooterBaseProps,
  type TimePickerInputBaseProps,
  type TimePickerListBaseProps,
  type TimePickerNowBaseProps,
  type TimePickerPresetBaseProps,
  type TimePickerPresetResolveContext,
  type TimePickerPresetsBaseProps,
  type TimePickerRootBaseProps,
  type TimePickerSlotBaseProps,
  type TimePickerSlotsBaseProps,
  type TimePickerTriggerBaseProps,
  type TimePickerValueBaseProps,
  type TimeSlotDescriptor,
  type TimeSlotDisabledBehavior,
  type UseTimePickerResult,
} from "@/components/ui/time-picker-base"
import type {
  Breakpoint,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export { useTimePicker }

export type ResponsiveTimePickerSurface = ResponsivePopoverSurface
export type ResponsiveTimePickerActions = ResponsivePopoverActions
export type ResponsiveTimePickerChangeEventDetails =
  ResponsivePopoverChangeEventDetails
export type ResponsiveTimePickerDrawerProps = ResponsivePopoverDrawerProps
export type ResponsiveTimePickerSheetProps = ResponsivePopoverSheetProps

export type {
  TimeListDisabledBehavior,
  TimePickerPresetResolveContext,
  TimeSlotDescriptor,
  TimeSlotDisabledBehavior,
  UseTimePickerResult,
}

const getResponsiveTimePickerInitialFocusTarget =
  createTimeViewInitialFocusTarget("time-picker")

export interface ResponsiveTimePickerProps<
  TBreakpoint extends string = Breakpoint,
> extends Omit<
  TimePickerRootBaseProps<ResponsivePopoverChangeEventDetails>,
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
  | "onResolveTypedWallTime"
> {
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly actionsRef?:
    RefObject<ResponsiveTimePickerActions | null> | undefined
  readonly drawerProps?: ResponsiveTimePickerDrawerProps | undefined
  readonly sheetProps?: ResponsiveTimePickerSheetProps | undefined
}

export function ResponsiveTimePicker<TBreakpoint extends string = Breakpoint>(
  props: ResponsiveTimePickerProps<TBreakpoint>,
) {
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
      getInitialFocusTarget={getResponsiveTimePickerInitialFocusTarget}
    >
      <TimePickerRootBase<ResponsivePopoverChangeEventDetails>
        {...rest}
        isControlled={isControlled}
        defaultCommitMode={IMMEDIATE_COMMIT_DEFAULTS}
        dismissPolicy={dismissPolicy}
        closeOnSelect={closeOnSelect}
        shellComponent={ResponsivePickerShellAdapter}
        scrollBodyAdapter={ResponsivePickerScrollBody}
        triggerAdapter={ResponsivePickerTriggerAdapter}
        componentName="ResponsiveTimePicker"
      />
    </ResponsivePickerShellAdapterProvider>
  )
}

export type ResponsiveTimePickerTriggerProps = Omit<
  TimePickerTriggerBaseProps,
  "handle"
>
export const ResponsiveTimePickerTrigger: ComponentType<ResponsiveTimePickerTriggerProps> =
  TimePickerTriggerBase

export type ResponsiveTimePickerValueProps = TimePickerValueBaseProps
export const ResponsiveTimePickerValue = TimePickerValueBase

export type ResponsiveTimePickerInputProps = TimePickerInputBaseProps
export const ResponsiveTimePickerInput = TimePickerInputBase

export type ResponsiveTimePickerContentProps = ResponsivePickerShellContentProps

export function ResponsiveTimePickerContent({
  children,
  ...props
}: ResponsiveTimePickerContentProps) {
  return (
    <ResponsivePickerShellContent {...props}>
      <TimePickerContainerContext value="overlay">
        {children}
      </TimePickerContainerContext>
    </ResponsivePickerShellContent>
  )
}

export type ResponsiveTimePickerHeaderProps = Omit<
  ResponsivePickerShellHeaderProps,
  "dataSlot" | "wrapperClassName"
>
export const ResponsiveTimePickerHeader: ComponentType<ResponsiveTimePickerHeaderProps> =
  ResponsivePickerShellHeader

export type ResponsiveTimePickerTitleProps = ResponsivePickerShellTitleProps
export const ResponsiveTimePickerTitle = ResponsivePickerShellTitle

export type ResponsiveTimePickerDescriptionProps =
  ResponsivePickerShellDescriptionProps
export const ResponsiveTimePickerDescription = ResponsivePickerShellDescription

export type ResponsiveTimePickerCloseProps = ResponsivePickerShellCloseProps
export const ResponsiveTimePickerClose = ResponsivePickerShellClose

export type ResponsiveTimePickerColumnsProps = TimePickerColumnsBaseProps
export const ResponsiveTimePickerColumns = TimePickerColumnsBase

export type ResponsiveTimePickerColumnProps = TimePickerColumnBaseProps
export const ResponsiveTimePickerColumn = TimePickerColumnBase

export type ResponsiveTimePickerSlotsProps = TimePickerSlotsBaseProps
export const ResponsiveTimePickerSlots = TimePickerSlotsBase

export type ResponsiveTimePickerSlotProps = TimePickerSlotBaseProps
export const ResponsiveTimePickerSlot = TimePickerSlotBase

export type ResponsiveTimePickerListProps = TimePickerListBaseProps
export const ResponsiveTimePickerList = TimePickerListBase

export type ResponsiveTimePickerPresetsProps = TimePickerPresetsBaseProps
export const ResponsiveTimePickerPresets = TimePickerPresetsBase

export type ResponsiveTimePickerPresetProps = TimePickerPresetBaseProps
export const ResponsiveTimePickerPreset = TimePickerPresetBase

export type ResponsiveTimePickerFooterProps = TimePickerFooterBaseProps
export const ResponsiveTimePickerFooter = TimePickerFooterBase

export type ResponsiveTimePickerNowProps = TimePickerNowBaseProps
export const ResponsiveTimePickerNow = TimePickerNowBase

export type ResponsiveTimePickerApplyProps = TimePickerActionBaseProps
export const ResponsiveTimePickerApply = TimePickerApplyBase

export type ResponsiveTimePickerClearProps = TimePickerActionBaseProps
export const ResponsiveTimePickerClear = TimePickerClearBase

export type ResponsiveTimePickerResetProps = TimePickerActionBaseProps
export const ResponsiveTimePickerReset = TimePickerResetBase

export type ResponsiveTimePickerCancelProps = TimePickerActionBaseProps
export const ResponsiveTimePickerCancel = TimePickerCancelBase
