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

/** Active presentation **Surface** rendered by `<ResponsiveTimePicker>`. */
export type ResponsiveTimePickerSurface = ResponsivePopoverSurface
/** Imperative overlay actions handle for `<ResponsiveTimePicker>`. */
export type ResponsiveTimePickerActions = ResponsivePopoverActions
/** Change-event details emitted by `<ResponsiveTimePicker>` across Popover, **Drawer**, and **Sheet**. */
export type ResponsiveTimePickerChangeEventDetails =
  ResponsivePopoverChangeEventDetails
/** Options forwarded to the adapted **Drawer** surface. */
export type ResponsiveTimePickerDrawerProps = ResponsivePopoverDrawerProps
/** Options forwarded to the adapted **Sheet** surface. */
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

/** Props for `<ResponsiveTimePicker>`. */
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
  /** Breakpoint-to-Surface map adapting between `"popover"` (**Native Surface**), **Drawer**, and **Sheet**. */
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  /** Per-Surface modal configuration. */
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?:
    RefObject<ResponsiveTimePickerActions | null> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: ResponsiveTimePickerDrawerProps | undefined
  /** Props forwarded to the adapted **Sheet** surface. */
  readonly sheetProps?: ResponsiveTimePickerSheetProps | undefined
}

/**
 * Responsive **Wall Time** picker adapting across `"popover"` (**Native Surface**),
 * **Drawer**, and **Sheet** with `Columns`, `Slots`, `List`, and `Input` **Time Views**.
 */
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

/** Props for `<ResponsiveTimePickerTrigger>`. */
export type ResponsiveTimePickerTriggerProps = Omit<
  TimePickerTriggerBaseProps,
  "handle"
>
/** Trigger button opening `<ResponsiveTimePickerContent>`. */
export const ResponsiveTimePickerTrigger: ComponentType<ResponsiveTimePickerTriggerProps> =
  TimePickerTriggerBase

/** Props for `<ResponsiveTimePickerValue>`. */
export type ResponsiveTimePickerValueProps = TimePickerValueBaseProps
/** Formatted readout of the committed **Wall Time** inside `<ResponsiveTimePickerTrigger>`. */
export const ResponsiveTimePickerValue = TimePickerValueBase

/** Props for `<ResponsiveTimePickerInput>`. */
export type ResponsiveTimePickerInputProps = TimePickerInputBaseProps
/** `Input` **Time View** supporting tolerant localized parsing and arrow-key stepping. */
export const ResponsiveTimePickerInput = TimePickerInputBase

/** Props for `<ResponsiveTimePickerContent>`. */
export type ResponsiveTimePickerContentProps = ResponsivePickerShellContentProps

/** Adaptive overlay container rendering time views on `"popover"`, **Drawer**, or **Sheet**. */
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

/** Props for `<ResponsiveTimePickerHeader>`. */
export type ResponsiveTimePickerHeaderProps = Omit<
  ResponsivePickerShellHeaderProps,
  "dataSlot" | "wrapperClassName"
>
/** Header region for `<ResponsiveTimePickerTitle>` and `<ResponsiveTimePickerDescription>`. */
export const ResponsiveTimePickerHeader: ComponentType<ResponsiveTimePickerHeaderProps> =
  ResponsivePickerShellHeader

/** Props for `<ResponsiveTimePickerTitle>`. */
export type ResponsiveTimePickerTitleProps = ResponsivePickerShellTitleProps
/** Accessible title for `<ResponsiveTimePickerContent>`. */
export const ResponsiveTimePickerTitle = ResponsivePickerShellTitle

/** Props for `<ResponsiveTimePickerDescription>`. */
export type ResponsiveTimePickerDescriptionProps =
  ResponsivePickerShellDescriptionProps
/** Accessible description for `<ResponsiveTimePickerContent>`. */
export const ResponsiveTimePickerDescription = ResponsivePickerShellDescription

/** Props for `<ResponsiveTimePickerClose>`. */
export type ResponsiveTimePickerCloseProps = ResponsivePickerShellCloseProps
/** Overlay close button for `<ResponsiveTimePickerContent>`. */
export const ResponsiveTimePickerClose = ResponsivePickerShellClose

/** Props for `<ResponsiveTimePickerColumns>`. */
export type ResponsiveTimePickerColumnsProps = TimePickerColumnsBaseProps
/** Multi-column `Columns` **Time View** (`hour`, `minute`, `second`, `period`). */
export const ResponsiveTimePickerColumns = TimePickerColumnsBase

/** Props for `<ResponsiveTimePickerColumn>`. */
export type ResponsiveTimePickerColumnProps = TimePickerColumnBaseProps
/** Individual scrollable column inside `<ResponsiveTimePickerColumns>`. */
export const ResponsiveTimePickerColumn = TimePickerColumnBase

/** Props for `<ResponsiveTimePickerSlots>`. */
export type ResponsiveTimePickerSlotsProps = TimePickerSlotsBaseProps
/** Grid `Slots` **Time View** rendering pickable **Time Slot** buttons. */
export const ResponsiveTimePickerSlots = TimePickerSlotsBase

/** Props for `<ResponsiveTimePickerSlot>`. */
export type ResponsiveTimePickerSlotProps = TimePickerSlotBaseProps
/** Individual pickable **Time Slot** button inside `<ResponsiveTimePickerSlots>`. */
export const ResponsiveTimePickerSlot = TimePickerSlotBase

/** Props for `<ResponsiveTimePickerList>`. */
export type ResponsiveTimePickerListProps = TimePickerListBaseProps
/** Single-column `List` **Time View** rendering scrollable time options. */
export const ResponsiveTimePickerList = TimePickerListBase

/** Props for `<ResponsiveTimePickerPresets>`. */
export type ResponsiveTimePickerPresetsProps = TimePickerPresetsBaseProps
/** Container grouping `<ResponsiveTimePickerPreset>` shortcuts. */
export const ResponsiveTimePickerPresets = TimePickerPresetsBase

/** Props for `<ResponsiveTimePickerPreset>`. */
export type ResponsiveTimePickerPresetProps = TimePickerPresetBaseProps
/** Quick-select **Wall Time** preset button. */
export const ResponsiveTimePickerPreset = TimePickerPresetBase

/** Props for `<ResponsiveTimePickerFooter>`. */
export type ResponsiveTimePickerFooterProps = TimePickerFooterBaseProps
/** Footer container for `<ResponsiveTimePickerNow>`, commit, **Clear**, **Reset**, and cancel actions. */
export const ResponsiveTimePickerFooter = TimePickerFooterBase

/** Props for `<ResponsiveTimePickerNow>`. */
export type ResponsiveTimePickerNowProps = TimePickerNowBaseProps
/** Action button selecting the nearest enabled **Wall Time** to `getNow()`. */
export const ResponsiveTimePickerNow = TimePickerNowBase

/** Props for `<ResponsiveTimePickerApply>`. */
export type ResponsiveTimePickerApplyProps = TimePickerActionBaseProps
/** Confirms the active **Staged Draft** and closes the overlay. */
export const ResponsiveTimePickerApply = TimePickerApplyBase

/** Props for `<ResponsiveTimePickerClear>`. */
export type ResponsiveTimePickerClearProps = TimePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const ResponsiveTimePickerClear = TimePickerClearBase

/** Props for `<ResponsiveTimePickerReset>`. */
export type ResponsiveTimePickerResetProps = TimePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const ResponsiveTimePickerReset = TimePickerResetBase

/** Props for `<ResponsiveTimePickerCancel>`. */
export type ResponsiveTimePickerCancelProps = TimePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const ResponsiveTimePickerCancel = TimePickerCancelBase
