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
  SysthemePopoverActions,
  SysthemePopoverChangeEventDetails,
  SysthemePopoverDrawerProps,
  SysthemePopoverSheetProps,
  SysthemePopoverSurface,
} from "@/components/ui/systheme-popover"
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

/** Active presentation **Surface** rendered by `<SysthemeTimePicker>`. */
export type SysthemeTimePickerSurface = SysthemePopoverSurface
/** Imperative overlay actions handle for `<SysthemeTimePicker>`. */
export type SysthemeTimePickerActions = SysthemePopoverActions
/** Change-event details emitted by `<SysthemeTimePicker>` across Popover, **Drawer**, and **Sheet**. */
export type SysthemeTimePickerChangeEventDetails =
  SysthemePopoverChangeEventDetails
/** Options forwarded to the adapted **Drawer** surface. */
export type SysthemeTimePickerDrawerProps = SysthemePopoverDrawerProps
/** Options forwarded to the adapted **Sheet** surface. */
export type SysthemeTimePickerSheetProps = SysthemePopoverSheetProps

export type {
  TimeListDisabledBehavior,
  TimePickerPresetResolveContext,
  TimeSlotDescriptor,
  TimeSlotDisabledBehavior,
  UseTimePickerResult,
}

const getResponsiveTimePickerInitialFocusTarget =
  createTimeViewInitialFocusTarget("time-picker")

/** Props for `<SysthemeTimePicker>`. */
export interface SysthemeTimePickerProps<
  TBreakpoint extends string = Breakpoint,
> extends Omit<
  TimePickerRootBaseProps<SysthemePopoverChangeEventDetails>,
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
  readonly modal?: ResponsiveModalProp<SysthemePopoverSurface> | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?: RefObject<SysthemeTimePickerActions | null> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: SysthemeTimePickerDrawerProps | undefined
  /** Props forwarded to the adapted **Sheet** surface. */
  readonly sheetProps?: SysthemeTimePickerSheetProps | undefined
}

/**
 * Responsive **Wall Time** picker adapting across `"popover"` (**Native Surface**),
 * **Drawer**, and **Sheet** with `Columns`, `Slots`, `List`, and `Input` **Time Views**.
 */
export function SysthemeTimePicker<TBreakpoint extends string = Breakpoint>(
  props: SysthemeTimePickerProps<TBreakpoint>,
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
      <TimePickerRootBase<SysthemePopoverChangeEventDetails>
        {...rest}
        isControlled={isControlled}
        defaultCommitMode={IMMEDIATE_COMMIT_DEFAULTS}
        dismissPolicy={dismissPolicy}
        closeOnSelect={closeOnSelect}
        shellComponent={ResponsivePickerShellAdapter}
        scrollBodyAdapter={ResponsivePickerScrollBody}
        triggerAdapter={ResponsivePickerTriggerAdapter}
        componentName="SysthemeTimePicker"
      />
    </ResponsivePickerShellAdapterProvider>
  )
}

/** Props for `<SysthemeTimePickerTrigger>`. */
export type SysthemeTimePickerTriggerProps = Omit<
  TimePickerTriggerBaseProps,
  "handle"
>
/** Trigger button opening `<SysthemeTimePickerContent>`. */
export const SysthemeTimePickerTrigger: ComponentType<SysthemeTimePickerTriggerProps> =
  TimePickerTriggerBase

/** Props for `<SysthemeTimePickerValue>`. */
export type SysthemeTimePickerValueProps = TimePickerValueBaseProps
/** Formatted readout of the committed **Wall Time** inside `<SysthemeTimePickerTrigger>`. */
export const SysthemeTimePickerValue = TimePickerValueBase

/** Props for `<SysthemeTimePickerInput>`. */
export type SysthemeTimePickerInputProps = TimePickerInputBaseProps
/** `Input` **Time View** supporting tolerant localized parsing and arrow-key stepping. */
export const SysthemeTimePickerInput = TimePickerInputBase

/** Props for `<SysthemeTimePickerContent>`. */
export type SysthemeTimePickerContentProps = ResponsivePickerShellContentProps

/** Adaptive overlay container rendering time views on `"popover"`, **Drawer**, or **Sheet**. */
export function SysthemeTimePickerContent({
  children,
  ...props
}: SysthemeTimePickerContentProps) {
  return (
    <ResponsivePickerShellContent {...props}>
      <TimePickerContainerContext value="overlay">
        {children}
      </TimePickerContainerContext>
    </ResponsivePickerShellContent>
  )
}

/** Props for `<SysthemeTimePickerHeader>`. */
export type SysthemeTimePickerHeaderProps = Omit<
  ResponsivePickerShellHeaderProps,
  "dataSlot" | "wrapperClassName"
>
/** Header region for `<SysthemeTimePickerTitle>` and `<SysthemeTimePickerDescription>`. */
export const SysthemeTimePickerHeader: ComponentType<SysthemeTimePickerHeaderProps> =
  ResponsivePickerShellHeader

/** Props for `<SysthemeTimePickerTitle>`. */
export type SysthemeTimePickerTitleProps = ResponsivePickerShellTitleProps
/** Accessible title for `<SysthemeTimePickerContent>`. */
export const SysthemeTimePickerTitle = ResponsivePickerShellTitle

/** Props for `<SysthemeTimePickerDescription>`. */
export type SysthemeTimePickerDescriptionProps =
  ResponsivePickerShellDescriptionProps
/** Accessible description for `<SysthemeTimePickerContent>`. */
export const SysthemeTimePickerDescription = ResponsivePickerShellDescription

/** Props for `<SysthemeTimePickerClose>`. */
export type SysthemeTimePickerCloseProps = ResponsivePickerShellCloseProps
/** Overlay close button for `<SysthemeTimePickerContent>`. */
export const SysthemeTimePickerClose = ResponsivePickerShellClose

/** Props for `<SysthemeTimePickerColumns>`. */
export type SysthemeTimePickerColumnsProps = TimePickerColumnsBaseProps
/** Multi-column `Columns` **Time View** (`hour`, `minute`, `second`, `period`). */
export const SysthemeTimePickerColumns = TimePickerColumnsBase

/** Props for `<SysthemeTimePickerColumn>`. */
export type SysthemeTimePickerColumnProps = TimePickerColumnBaseProps
/** Individual scrollable column inside `<SysthemeTimePickerColumns>`. */
export const SysthemeTimePickerColumn = TimePickerColumnBase

/** Props for `<SysthemeTimePickerSlots>`. */
export type SysthemeTimePickerSlotsProps = TimePickerSlotsBaseProps
/** Grid `Slots` **Time View** rendering pickable **Time Slot** buttons. */
export const SysthemeTimePickerSlots = TimePickerSlotsBase

/** Props for `<SysthemeTimePickerSlot>`. */
export type SysthemeTimePickerSlotProps = TimePickerSlotBaseProps
/** Individual pickable **Time Slot** button inside `<SysthemeTimePickerSlots>`. */
export const SysthemeTimePickerSlot = TimePickerSlotBase

/** Props for `<SysthemeTimePickerList>`. */
export type SysthemeTimePickerListProps = TimePickerListBaseProps
/** Single-column `List` **Time View** rendering scrollable time options. */
export const SysthemeTimePickerList = TimePickerListBase

/** Props for `<SysthemeTimePickerPresets>`. */
export type SysthemeTimePickerPresetsProps = TimePickerPresetsBaseProps
/** Container grouping `<SysthemeTimePickerPreset>` shortcuts. */
export const SysthemeTimePickerPresets = TimePickerPresetsBase

/** Props for `<SysthemeTimePickerPreset>`. */
export type SysthemeTimePickerPresetProps = TimePickerPresetBaseProps
/** Quick-select **Wall Time** preset button. */
export const SysthemeTimePickerPreset = TimePickerPresetBase

/** Props for `<SysthemeTimePickerFooter>`. */
export type SysthemeTimePickerFooterProps = TimePickerFooterBaseProps
/** Footer container for `<SysthemeTimePickerNow>`, commit, **Clear**, **Reset**, and cancel actions. */
export const SysthemeTimePickerFooter = TimePickerFooterBase

/** Props for `<SysthemeTimePickerNow>`. */
export type SysthemeTimePickerNowProps = TimePickerNowBaseProps
/** Action button selecting the nearest enabled **Wall Time** to `getNow()`. */
export const SysthemeTimePickerNow = TimePickerNowBase

/** Props for `<SysthemeTimePickerApply>`. */
export type SysthemeTimePickerApplyProps = TimePickerActionBaseProps
/** Confirms the active **Staged Draft** and closes the overlay. */
export const SysthemeTimePickerApply = TimePickerApplyBase

/** Props for `<SysthemeTimePickerClear>`. */
export type SysthemeTimePickerClearProps = TimePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const SysthemeTimePickerClear = TimePickerClearBase

/** Props for `<SysthemeTimePickerReset>`. */
export type SysthemeTimePickerResetProps = TimePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const SysthemeTimePickerReset = TimePickerResetBase

/** Props for `<SysthemeTimePickerCancel>`. */
export type SysthemeTimePickerCancelProps = TimePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const SysthemeTimePickerCancel = TimePickerCancelBase
