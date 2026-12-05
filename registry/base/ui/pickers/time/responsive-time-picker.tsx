"use client"

import { createContext, use, useMemo, type RefObject } from "react"

import { ResponsivePickerScrollBody } from "@/components/ui/responsive-picker-frame"
import {
  ResponsivePickerShell,
  ResponsivePickerShellClose,
  ResponsivePickerShellContent,
  ResponsivePickerShellDescription,
  ResponsivePickerShellHeader,
  ResponsivePickerShellTitle,
  ResponsivePickerShellTrigger,
  useStabilizedResponsiveInput,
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
  type TimePickerShellRenderProps,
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
import type { TimeValue } from "@/lib/time-grid"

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

const RESPONSIVE_TIME_PICKER_INITIAL_FOCUS_SELECTOR = [
  '[data-slot="time-picker-input"] input:not(:disabled)',
  '[data-slot="time-picker-column-list"] [role="option"][tabindex="0"]',
  '[data-slot="time-picker-list"] [role="option"][tabindex="0"]',
  '[data-slot="time-picker-slots"] [data-slot="time-picker-slot"][tabindex="0"]',
  '[data-slot="time-picker-column-list"][tabindex="0"]',
  '[data-slot="time-picker-list"][tabindex="0"]',
].join(", ")

function getResponsiveTimePickerInitialFocusTarget(
  popup: HTMLDivElement | null,
): HTMLElement | null {
  if (popup === null) {
    return null
  }
  return popup.querySelector<HTMLElement>(
    RESPONSIVE_TIME_PICKER_INITIAL_FOCUS_SELECTOR,
  )
}

function ResponsiveTimePickerTriggerAdapter({
  handle: _handle,
  ...props
}: TimePickerTriggerBaseProps) {
  return <ResponsivePickerShellTrigger {...props} />
}

interface ResponsiveTimePickerShellConfig {
  readonly responsive?: ResponsiveOverlayInput<"popover", string> | undefined
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly drawerProps?: ResponsiveTimePickerDrawerProps | undefined
  readonly sheetProps?: ResponsiveTimePickerSheetProps | undefined
}

const ResponsiveTimePickerShellConfigContext =
  createContext<ResponsiveTimePickerShellConfig>({})

function ResponsiveTimePickerShell({
  surface: _surface,
  edge: _edge,
  modal: _modal,
  renderOverlay: _renderOverlay,
  actionsRef,
  children,
  ...shellRest
}: TimePickerShellRenderProps<ResponsivePopoverChangeEventDetails>) {
  const { responsive, modal, drawerProps, sheetProps } = use(
    ResponsiveTimePickerShellConfigContext,
  )

  return (
    <ResponsivePickerShell<TimeValue, string>
      {...shellRest}
      responsive={responsive}
      modal={modal}
      actionsRef={actionsRef}
      drawerProps={drawerProps}
      sheetProps={sheetProps}
      getInitialFocusTarget={getResponsiveTimePickerInitialFocusTarget}
    >
      {children}
    </ResponsivePickerShell>
  )
}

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
    responsive: responsiveProp,
    modal,
    drawerProps,
    sheetProps,
    dismissPolicy = "discard",
    closeOnSelect = true,
    ...rest
  } = props
  const responsive = useStabilizedResponsiveInput(responsiveProp)

  const shellConfig = useMemo<ResponsiveTimePickerShellConfig>(
    () => ({
      responsive: responsive as
        ResponsiveOverlayInput<"popover", string> | undefined,
      modal,
      drawerProps,
      sheetProps,
    }),
    [drawerProps, modal, responsive, sheetProps],
  )

  return (
    <ResponsiveTimePickerShellConfigContext value={shellConfig}>
      <TimePickerRootBase<ResponsivePopoverChangeEventDetails>
        {...rest}
        isControlled={isControlled}
        defaultCommitMode={IMMEDIATE_COMMIT_DEFAULTS}
        dismissPolicy={dismissPolicy}
        closeOnSelect={closeOnSelect}
        shellComponent={ResponsiveTimePickerShell}
        scrollBodyAdapter={ResponsivePickerScrollBody}
        triggerAdapter={ResponsiveTimePickerTriggerAdapter}
        componentName="ResponsiveTimePicker"
      />
    </ResponsiveTimePickerShellConfigContext>
  )
}

export type ResponsiveTimePickerTriggerProps = Omit<
  TimePickerTriggerBaseProps,
  "handle"
>

export function ResponsiveTimePickerTrigger(
  props: ResponsiveTimePickerTriggerProps,
) {
  return <TimePickerTriggerBase {...props} />
}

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
    <ResponsivePickerShellContent data-time-picker-part="content" {...props}>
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

export function ResponsiveTimePickerHeader(
  props: ResponsiveTimePickerHeaderProps,
) {
  return (
    <ResponsivePickerShellHeader
      dataSlot="time-picker-header"
      data-time-picker-part="header"
      {...props}
    />
  )
}

export type ResponsiveTimePickerTitleProps = ResponsivePickerShellTitleProps

export function ResponsiveTimePickerTitle(
  props: ResponsiveTimePickerTitleProps,
) {
  return <ResponsivePickerShellTitle data-time-picker-part="title" {...props} />
}

export type ResponsiveTimePickerDescriptionProps =
  ResponsivePickerShellDescriptionProps

export function ResponsiveTimePickerDescription(
  props: ResponsiveTimePickerDescriptionProps,
) {
  return (
    <ResponsivePickerShellDescription
      data-time-picker-part="description"
      {...props}
    />
  )
}

export type ResponsiveTimePickerCloseProps = ResponsivePickerShellCloseProps

export function ResponsiveTimePickerClose(
  props: ResponsiveTimePickerCloseProps,
) {
  return <ResponsivePickerShellClose data-time-picker-part="close" {...props} />
}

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
