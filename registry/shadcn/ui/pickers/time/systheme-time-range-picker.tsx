"use client"

import {
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type RefObject,
} from "react"
import { cn } from "cn"

import {
  PickerContainerScopeProvider,
  getPickerShellPartProps,
  usePickerRootIdOwner,
  usePickerShellChrome,
  usePickerShellOpen,
  useRegisterPickerOverlayContent,
  useSyncedBaseUiElementProps,
  type PickerShellOverlayRenderProps,
  type PickerShellTriggerProps,
} from "@/components/ui/picker-shell"
import { findPickerTabsInitialFocusTarget } from "@/components/ui/picker-tabs"
import {
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import { STAGED_ADAPTED_COMMIT_DEFAULTS } from "@/components/ui/selection-commit"
import {
  SysthemePopover,
  SysthemePopoverClose,
  SysthemePopoverContent,
  SysthemePopoverDescription,
  SysthemePopoverHeader,
  SysthemePopoverTitle,
  SysthemePopoverTrigger,
  useSysthemePopoverSurface,
  type SysthemePopoverActions,
  type SysthemePopoverChangeEventDetails,
  type SysthemePopoverCloseProps,
  type SysthemePopoverContentProps,
  type SysthemePopoverDescriptionProps,
  type SysthemePopoverDrawerProps,
  type SysthemePopoverHeaderProps,
  type SysthemePopoverSheetProps,
  type SysthemePopoverSurface,
  type SysthemePopoverTitleProps,
} from "@/components/ui/systheme-popover"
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
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import { InputCapabilityContext } from "@/lib/input-capability-context"
import {
  resolveSheetSurfaceFallback,
  warnSheetSurfaceFallbackOnce,
  type OverlaySheetSurfaceAdapter,
  type ResponsiveOverlayInputWithoutSheet,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  createTimeViewInitialFocusTarget,
  useStabilizedOverlayOptions,
  useStabilizedResponsiveInput,
} from "@/lib/picker-overlay-helpers"
import { useMergedRefs } from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  getResolvedSurfaceEdge,
  normalizeSurfaceKind,
  type Breakpoint,
  type EdgeDirection,
  type ResponsiveModalProp,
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

function TimeRangePickerPopoverTriggerAdapter({
  id: idProp,
  handle: _handle,
  ...props
}: PickerShellTriggerProps) {
  const resolvedId = usePickerRootIdOwner("trigger", idProp)

  return (
    <SysthemePopoverTrigger
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      {...props}
    />
  )
}

interface SysthemeTimeRangePickerBaseProps extends Omit<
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
  /** Per-Surface modal configuration. */
  readonly modal?: ResponsiveModalProp<SysthemePopoverSurface> | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?:
    RefObject<SysthemeTimeRangePickerActions | null> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: SysthemeTimeRangePickerDrawerProps | undefined
}

/** Props for `<SysthemeTimeRangePicker>`. */
export type SysthemeTimeRangePickerProps<
  TBreakpoint extends string = Breakpoint,
> = SysthemeTimeRangePickerBaseProps &
  SheetSurfaceOptInProps<
    "popover",
    OverlaySheetSurfaceAdapter,
    SysthemeTimeRangePickerSheetProps,
    TBreakpoint
  >

/**
 * Responsive **Time Range** picker adapting across `"popover"` (**Native Surface**)
 * and **Drawer** by default (`0 B` stock **Sheet**, opt-in `sheetSurface`) with
 * staged **Selection Commit** defaults on adapted Surfaces, **Sticky Duration**,
 * **Overnight Window** support, and **Partial Selection** guards.
 */
export function SysthemeTimeRangePicker<
  TBreakpoint extends string = Breakpoint,
>(props: SysthemeTimeRangePickerProps<TBreakpoint>) {
  const isControlled = Object.hasOwn(props, "value")
  const {
    responsive: responsiveProp,
    sheetSurface,
    modal,
    drawerProps: drawerPropsProp,
    sheetProps: sheetPropsProp,
    triggerId,
    defaultTriggerId,
    dismissPolicy = "discard",
    closeOnSelect = true,
    ...rest
  } = props

  const responsive = useStabilizedResponsiveInput(responsiveProp)
  const drawerProps = useStabilizedOverlayOptions(drawerPropsProp)
  const sheetProps = useStabilizedOverlayOptions(sheetPropsProp)
  const rawResolved = useResponsiveSurface(responsive, "popover")
  const defaultEdge = useResponsiveDefaultEdge()
  const { resolved, didFallback } = resolveSheetSurfaceFallback(rawResolved, {
    allowSheet: sheetSurface !== undefined,
    defaultDrawerEdge: defaultEdge.drawer,
  })

  useEffect(() => {
    if (didFallback) {
      warnSheetSurfaceFallbackOnce("SysthemeTimeRangePicker")
    }
  }, [didFallback])

  const surface: SysthemePopoverSurface = resolved.surface
  const edge: EdgeDirection | undefined = getResolvedSurfaceEdge(resolved)

  const [trackedTriggerId, setTrackedTriggerId] = useState<string | null>(
    defaultTriggerId ?? null,
  )
  const effectiveTriggerId =
    triggerId !== undefined ? triggerId : trackedTriggerId

  const renderOverlay = useCallback(
    ({
      open,
      onOpenChange,
      onOpenChangeComplete,
      actionsRef,
      children: overlayChildren,
    }: PickerShellOverlayRenderProps<SysthemePopoverChangeEventDetails>) => {
      const handleOverlayOpenChange = (
        nextOpen: boolean,
        details: SysthemePopoverChangeEventDetails,
      ) => {
        onOpenChange(nextOpen, details)
        if (nextOpen && !details.isCanceled && triggerId === undefined) {
          const trigger = (
            details as unknown as {
              readonly trigger?: { readonly id?: string }
            }
          ).trigger
          if (typeof trigger?.id === "string" && trigger.id.length > 0) {
            setTrackedTriggerId(trigger.id)
          }
        }
      }

      if (sheetSurface !== undefined) {
        return (
          <SysthemePopover<unknown, TBreakpoint>
            responsive={responsive}
            sheetSurface={sheetSurface}
            sheetProps={sheetProps}
            open={open}
            onOpenChange={handleOverlayOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={actionsRef}
            modal={modal}
            triggerId={effectiveTriggerId}
            defaultTriggerId={defaultTriggerId}
            drawerProps={drawerProps}
          >
            {overlayChildren}
          </SysthemePopover>
        )
      }

      return (
        <SysthemePopover<unknown, TBreakpoint>
          responsive={
            responsive as
              | ResponsiveOverlayInputWithoutSheet<"popover", TBreakpoint>
              | undefined
          }
          open={open}
          onOpenChange={handleOverlayOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={actionsRef}
          modal={modal}
          triggerId={effectiveTriggerId}
          defaultTriggerId={defaultTriggerId}
          drawerProps={drawerProps}
        >
          {overlayChildren}
        </SysthemePopover>
      )
    },
    [
      defaultTriggerId,
      drawerProps,
      effectiveTriggerId,
      modal,
      responsive,
      sheetProps,
      sheetSurface,
      triggerId,
    ],
  )

  return (
    <TimeRangePickerRootBase<SysthemePopoverChangeEventDetails>
      {...rest}
      surface={surface}
      edge={edge}
      triggerId={effectiveTriggerId}
      defaultTriggerId={defaultTriggerId}
      renderOverlay={renderOverlay}
      isControlled={isControlled}
      defaultCommitMode={STAGED_ADAPTED_COMMIT_DEFAULTS}
      dismissPolicy={dismissPolicy}
      closeOnSelect={closeOnSelect}
      scrollBodyAdapter={ResponsivePickerScrollBody}
      triggerAdapter={TimeRangePickerPopoverTriggerAdapter}
      componentName="SysthemeTimeRangePicker"
    />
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
export interface SysthemeTimeRangePickerContentProps extends SysthemePopoverContentProps {
  readonly frameClassName?: string | undefined
}

/** Adaptive overlay container rendering **Time Range** views on `"popover"`, **Drawer**, or opt-in **Sheet**. */
export function SysthemeTimeRangePickerContent({
  align = "start",
  sideOffset = 4,
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  frameClassName,
  ref,
  children,
  ...props
}: SysthemeTimeRangePickerContentProps) {
  const { family } = usePickerShellChrome()
  const isOpen = usePickerShellOpen()
  const { surface, edge } = useSysthemePopoverSurface()
  const actions = useTimeRangeActions()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)

  const resolveInitialFocusTarget = useCallback(
    () => getResponsiveTimeRangePickerInitialFocusTarget(popupRef.current),
    [],
  )
  const defaultInitialFocus = useTouchSafeInitialFocus(
    resolveInitialFocusTarget,
    popupRef,
  )
  const resolvedFinalFocus = useCallback(
    () => actions.getLastTriggerElement() ?? true,
    [actions],
  )

  useRegisterPickerOverlayContent()

  return (
    <SysthemePopoverContent
      ref={mergedPopupRef}
      {...getPickerShellPartProps(family, "content")}
      align={align}
      sideOffset={sideOffset}
      initialFocus={initialFocus ?? defaultInitialFocus}
      finalFocus={finalFocus ?? resolvedFinalFocus}
      className={cn(surface === "popover" ? "w-auto p-0" : "p-0", className)}
      innerClassName={innerClassName}
      {...props}
    >
      <ResponsivePickerFrame
        surface={normalizeSurfaceKind(surface)}
        edge={edge}
        className={cn(
          "data-[surface=native]:has-[>[data-presets-layout=side]]:grid data-[surface=native]:has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
          frameClassName,
        )}
      >
        <PickerContainerScopeProvider container="overlay" isVisible={isOpen}>
          <TimeRangePickerOverlayScope>{children}</TimeRangePickerOverlayScope>
        </PickerContainerScopeProvider>
      </ResponsivePickerFrame>
    </SysthemePopoverContent>
  )
}

/** Props for `<SysthemeTimeRangePickerHeader>`. */
export type SysthemeTimeRangePickerHeaderProps = SysthemePopoverHeaderProps

/** Header region for `<SysthemeTimeRangePickerTitle>` and `<SysthemeTimeRangePickerDescription>`. */
export function SysthemeTimeRangePickerHeader({
  className,
  ...props
}: SysthemeTimeRangePickerHeaderProps) {
  const { family } = usePickerShellChrome()
  const { surface } = useSysthemePopoverSurface()
  const resolvedDataSlot =
    family !== undefined ? `${family.slotPrefix}-header` : "picker-header"

  return (
    <ResponsivePickerHeader
      data-slot={resolvedDataSlot}
      className="col-span-full"
    >
      <SysthemePopoverHeader
        {...getPickerShellPartProps(family, "header")}
        className={cn(
          surface === "popover" && "border-b border-border px-3 py-2.5",
          className,
        )}
        {...props}
      />
    </ResponsivePickerHeader>
  )
}

/** Props for `<SysthemeTimeRangePickerTitle>`. */
export type SysthemeTimeRangePickerTitleProps = SysthemePopoverTitleProps
/** Accessible title for `<SysthemeTimeRangePickerContent>`. */
export function SysthemeTimeRangePickerTitle(
  props: SysthemeTimeRangePickerTitleProps,
) {
  const { family } = usePickerShellChrome()
  return (
    <SysthemePopoverTitle
      {...getPickerShellPartProps(family, "title")}
      {...props}
    />
  )
}

/** Props for `<SysthemeTimeRangePickerDescription>`. */
export type SysthemeTimeRangePickerDescriptionProps =
  SysthemePopoverDescriptionProps
/** Accessible description for `<SysthemeTimeRangePickerContent>`. */
export function SysthemeTimeRangePickerDescription({
  id,
  render,
  ref,
  ...props
}: SysthemeTimeRangePickerDescriptionProps) {
  const { family } = usePickerShellChrome()
  const {
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLParagraphElement,
    SysthemeTimeRangePickerDescriptionProps["render"]
  >({
    render,
    id,
    ref,
  })

  return (
    <SysthemePopoverDescription
      {...getPickerShellPartProps(family, "description")}
      ref={mergedRef}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      render={effectiveRender}
      {...props}
    />
  )
}

/** Props for `<SysthemeTimeRangePickerClose>`. */
export type SysthemeTimeRangePickerCloseProps = SysthemePopoverCloseProps
/** Overlay close button for `<SysthemeTimeRangePickerContent>`. */
export function SysthemeTimeRangePickerClose(
  props: SysthemeTimeRangePickerCloseProps,
) {
  const { family } = usePickerShellChrome()
  return (
    <SysthemePopoverClose
      {...getPickerShellPartProps(family, "close")}
      {...props}
    />
  )
}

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
