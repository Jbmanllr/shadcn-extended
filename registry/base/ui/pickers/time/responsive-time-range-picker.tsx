"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  type RefObject,
} from "react"

import { findPickerTabsInitialFocusTarget } from "@/components/ui/picker-tabs"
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
  type TimeRangePickerShellRenderProps,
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
import type {
  Breakpoint,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import type { CompleteTimeRange, TimeRangeValue } from "@/lib/time-grid"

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

const RESPONSIVE_TIME_RANGE_PICKER_INITIAL_FOCUS_SELECTOR = [
  '[data-slot="time-range-picker-input"] input:not(:disabled)',
  '[data-slot="time-range-picker-column-list"] [role="option"][tabindex="0"]',
  '[data-slot="time-range-picker-list"] [role="option"][tabindex="0"]',
  '[data-slot="time-range-picker-slots"] [data-slot="time-range-picker-slot"][tabindex="0"]',
  '[data-slot="time-range-picker-column-list"][tabindex="0"]',
  '[data-slot="time-range-picker-list"][tabindex="0"]',
].join(", ")

function getResponsiveTimeRangePickerInitialFocusTarget(
  popup: HTMLDivElement | null,
): HTMLElement | null {
  if (popup === null) {
    return null
  }
  const tabbedTarget = findPickerTabsInitialFocusTarget(
    popup,
    RESPONSIVE_TIME_RANGE_PICKER_INITIAL_FOCUS_SELECTOR,
  )
  if (tabbedTarget !== null) {
    return tabbedTarget
  }
  const activePanelTarget = findPickerTabsInitialFocusTarget(popup)
  if (activePanelTarget !== null) {
    return activePanelTarget
  }
  return popup.querySelector<HTMLElement>(
    RESPONSIVE_TIME_RANGE_PICKER_INITIAL_FOCUS_SELECTOR,
  )
}

function ResponsiveTimeRangePickerTriggerAdapter({
  handle: _handle,
  ...props
}: TimeRangePickerTriggerBaseProps) {
  return <ResponsivePickerShellTrigger {...props} />
}

interface ResponsiveTimeRangePickerShellConfig {
  readonly responsive?: ResponsiveOverlayInput<"popover", string> | undefined
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly drawerProps?: ResponsiveTimeRangePickerDrawerProps | undefined
  readonly sheetProps?: ResponsiveTimeRangePickerSheetProps | undefined
}

const ResponsiveTimeRangePickerShellConfigContext =
  createContext<ResponsiveTimeRangePickerShellConfig>({})

function ResponsiveTimeRangePickerShell({
  surface: _surface,
  edge: _edge,
  modal: _modal,
  renderOverlay: _renderOverlay,
  actionsRef,
  triggerId: triggerIdProp,
  defaultTriggerId,
  onOpenChange,
  children,
  ...shellRest
}: TimeRangePickerShellRenderProps<ResponsivePopoverChangeEventDetails>) {
  const { responsive, modal, drawerProps, sheetProps } = use(
    ResponsiveTimeRangePickerShellConfigContext,
  )
  const [trackedTriggerId, setTrackedTriggerId] = useState<string | null>(
    defaultTriggerId ?? null,
  )

  const handleOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      onOpenChange?.(nextOpen, details)
      if (nextOpen && !details.isCanceled && triggerIdProp === undefined) {
        const trigger = (
          details as unknown as { readonly trigger?: { readonly id?: string } }
        ).trigger
        if (typeof trigger?.id === "string" && trigger.id.length > 0) {
          setTrackedTriggerId(trigger.id)
        }
      }
    },
    [onOpenChange, triggerIdProp],
  )

  const effectiveTriggerId =
    triggerIdProp !== undefined ? triggerIdProp : trackedTriggerId

  return (
    <ResponsivePickerShell<TimeRangeValue, string>
      {...shellRest}
      responsive={responsive}
      modal={modal}
      actionsRef={actionsRef}
      triggerId={effectiveTriggerId}
      defaultTriggerId={defaultTriggerId}
      onOpenChange={handleOpenChange}
      drawerProps={drawerProps}
      sheetProps={sheetProps}
      getInitialFocusTarget={getResponsiveTimeRangePickerInitialFocusTarget}
    >
      {children}
    </ResponsivePickerShell>
  )
}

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
    responsive: responsiveProp,
    modal,
    drawerProps,
    sheetProps,
    dismissPolicy = "discard",
    closeOnSelect = true,
    ...rest
  } = props
  const responsive = useStabilizedResponsiveInput(responsiveProp)

  const shellConfig = useMemo<ResponsiveTimeRangePickerShellConfig>(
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
    <ResponsiveTimeRangePickerShellConfigContext value={shellConfig}>
      <TimeRangePickerRootBase<ResponsivePopoverChangeEventDetails>
        {...rest}
        isControlled={isControlled}
        defaultCommitMode={STAGED_ADAPTED_COMMIT_DEFAULTS}
        dismissPolicy={dismissPolicy}
        closeOnSelect={closeOnSelect}
        shellComponent={ResponsiveTimeRangePickerShell}
        scrollBodyAdapter={ResponsivePickerScrollBody}
        triggerAdapter={ResponsiveTimeRangePickerTriggerAdapter}
        componentName="ResponsiveTimeRangePicker"
      />
    </ResponsiveTimeRangePickerShellConfigContext>
  )
}

export type ResponsiveTimeRangePickerTriggerProps = Omit<
  TimeRangePickerTriggerBaseProps,
  "handle"
>

export function ResponsiveTimeRangePickerTrigger(
  props: ResponsiveTimeRangePickerTriggerProps,
) {
  return <TimeRangePickerTriggerBase {...props} />
}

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
      data-time-range-picker-part="content"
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

export function ResponsiveTimeRangePickerHeader(
  props: ResponsiveTimeRangePickerHeaderProps,
) {
  return (
    <ResponsivePickerShellHeader
      dataSlot="time-range-picker-header"
      data-time-range-picker-part="header"
      {...props}
    />
  )
}

export type ResponsiveTimeRangePickerTitleProps =
  ResponsivePickerShellTitleProps

export function ResponsiveTimeRangePickerTitle(
  props: ResponsiveTimeRangePickerTitleProps,
) {
  return (
    <ResponsivePickerShellTitle
      data-time-range-picker-part="title"
      {...props}
    />
  )
}

export type ResponsiveTimeRangePickerDescriptionProps =
  ResponsivePickerShellDescriptionProps

export function ResponsiveTimeRangePickerDescription(
  props: ResponsiveTimeRangePickerDescriptionProps,
) {
  return (
    <ResponsivePickerShellDescription
      data-time-range-picker-part="description"
      {...props}
    />
  )
}

export type ResponsiveTimeRangePickerCloseProps =
  ResponsivePickerShellCloseProps

export function ResponsiveTimeRangePickerClose(
  props: ResponsiveTimeRangePickerCloseProps,
) {
  return (
    <ResponsivePickerShellClose
      data-time-range-picker-part="close"
      {...props}
    />
  )
}

export type ResponsiveTimeRangePickerTabsProps = TimeRangePickerTabsBaseProps
export const ResponsiveTimeRangePickerTabs = TimeRangePickerTabsBase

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
