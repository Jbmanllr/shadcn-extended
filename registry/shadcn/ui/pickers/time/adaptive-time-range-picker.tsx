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
  AdaptivePickerOverlay,
  AdaptivePickerOverlayClose,
  AdaptivePickerOverlayContent,
  AdaptivePickerOverlayDescription,
  AdaptivePickerOverlayHeader,
  AdaptivePickerOverlayTitle,
  AdaptivePickerOverlayTrigger,
  useAdaptivePickerOverlaySurface,
  type AdaptivePickerOverlayActions,
  type AdaptivePickerOverlayChangeEventDetails,
  type AdaptivePickerOverlayCloseProps,
  type AdaptivePickerOverlayContentProps,
  type AdaptivePickerOverlayDescriptionProps,
  type AdaptivePickerOverlayDrawerProps,
  type AdaptivePickerOverlayHeaderProps,
  type AdaptivePickerOverlaySheetProps,
  type AdaptivePickerOverlaySurface,
  type AdaptivePickerOverlayTitleProps,
} from "@/components/ui/adaptive-picker-overlay"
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

/** Active presentation **Surface** rendered by `<AdaptiveTimeRangePicker>`. */
export type AdaptiveTimeRangePickerSurface = AdaptivePickerOverlaySurface
/** Imperative overlay actions handle for `<AdaptiveTimeRangePicker>`. */
export type AdaptiveTimeRangePickerActions = AdaptivePickerOverlayActions
/** Change-event details emitted by `<AdaptiveTimeRangePicker>` across Popover, **Drawer**, and **Sheet**. */
export type AdaptiveTimeRangePickerChangeEventDetails =
  AdaptivePickerOverlayChangeEventDetails
/** Options forwarded to the adapted **Drawer** surface. */
export type AdaptiveTimeRangePickerDrawerProps =
  AdaptivePickerOverlayDrawerProps
/** Options forwarded to the adapted **Sheet** surface. */
export type AdaptiveTimeRangePickerSheetProps = AdaptivePickerOverlaySheetProps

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
    <AdaptivePickerOverlayTrigger
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      {...props}
    />
  )
}

interface AdaptiveTimeRangePickerBaseProps extends Omit<
  TimeRangePickerRootBaseProps<AdaptivePickerOverlayChangeEventDetails>,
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
  readonly modal?: ResponsiveModalProp<AdaptivePickerOverlaySurface> | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?:
    RefObject<AdaptiveTimeRangePickerActions | null> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: AdaptiveTimeRangePickerDrawerProps | undefined
}

/** Props for `<AdaptiveTimeRangePicker>`. */
export type AdaptiveTimeRangePickerProps<
  TBreakpoint extends string = Breakpoint,
> = AdaptiveTimeRangePickerBaseProps &
  SheetSurfaceOptInProps<
    "popover",
    OverlaySheetSurfaceAdapter,
    AdaptiveTimeRangePickerSheetProps,
    TBreakpoint
  >

/**
 * Responsive **Time Range** picker adapting across `"popover"` (**Native Surface**)
 * and **Drawer** by default (`0 B` stock **Sheet**, opt-in `sheetSurface`) with
 * staged **Selection Commit** defaults on adapted Surfaces, **Sticky Duration**,
 * **Overnight Window** support, and **Partial Selection** guards.
 */
export function AdaptiveTimeRangePicker<
  TBreakpoint extends string = Breakpoint,
>(props: AdaptiveTimeRangePickerProps<TBreakpoint>) {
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
      warnSheetSurfaceFallbackOnce("AdaptiveTimeRangePicker")
    }
  }, [didFallback])

  const surface: AdaptivePickerOverlaySurface = resolved.surface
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
    }: PickerShellOverlayRenderProps<AdaptivePickerOverlayChangeEventDetails>) => {
      const handleOverlayOpenChange = (
        nextOpen: boolean,
        details: AdaptivePickerOverlayChangeEventDetails,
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
          <AdaptivePickerOverlay<TBreakpoint>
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
          </AdaptivePickerOverlay>
        )
      }

      return (
        <AdaptivePickerOverlay<TBreakpoint>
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
        </AdaptivePickerOverlay>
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
    <TimeRangePickerRootBase<AdaptivePickerOverlayChangeEventDetails>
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
      componentName="AdaptiveTimeRangePicker"
    />
  )
}

/** Props for `<AdaptiveTimeRangePickerTrigger>`. */
export type AdaptiveTimeRangePickerTriggerProps = Omit<
  TimeRangePickerTriggerBaseProps,
  "handle"
>
/** Trigger button opening `<AdaptiveTimeRangePickerContent>`. */
export const AdaptiveTimeRangePickerTrigger: ComponentType<AdaptiveTimeRangePickerTriggerProps> =
  TimeRangePickerTriggerBase

/** Props for `<AdaptiveTimeRangePickerValue>`. */
export type AdaptiveTimeRangePickerValueProps = TimeRangePickerValueBaseProps
/** Formatted readout of the committed **Time Range** (or single bound) inside a trigger. */
export const AdaptiveTimeRangePickerValue = TimeRangePickerValueBase

/** Props for `<AdaptiveTimeRangePickerDuration>`. */
export type AdaptiveTimeRangePickerDurationProps =
  TimeRangePickerDurationBaseProps
/** Live formatted duration readout for the active **Time Range**. */
export const AdaptiveTimeRangePickerDuration = TimeRangePickerDurationBase

/** Props for `<AdaptiveTimeRangePickerInput>`. */
export type AdaptiveTimeRangePickerInputProps = TimeRangePickerInputBaseProps
/** Bound-aware `Input` **Time View** supporting tolerant parsing and arrow-key stepping. */
export const AdaptiveTimeRangePickerInput = TimeRangePickerInputBase

/** Props for `<AdaptiveTimeRangePickerContent>`. */
export interface AdaptiveTimeRangePickerContentProps extends AdaptivePickerOverlayContentProps {
  readonly frameClassName?: string | undefined
}

/** Adaptive overlay container rendering **Time Range** views on `"popover"`, **Drawer**, or opt-in **Sheet**. */
export function AdaptiveTimeRangePickerContent({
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
}: AdaptiveTimeRangePickerContentProps) {
  const { family } = usePickerShellChrome()
  const isOpen = usePickerShellOpen()
  const { surface, edge } = useAdaptivePickerOverlaySurface()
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
    <AdaptivePickerOverlayContent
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
    </AdaptivePickerOverlayContent>
  )
}

/** Props for `<AdaptiveTimeRangePickerHeader>`. */
export type AdaptiveTimeRangePickerHeaderProps =
  AdaptivePickerOverlayHeaderProps

/** Header region for `<AdaptiveTimeRangePickerTitle>` and `<AdaptiveTimeRangePickerDescription>`. */
export function AdaptiveTimeRangePickerHeader({
  className,
  ...props
}: AdaptiveTimeRangePickerHeaderProps) {
  const { family } = usePickerShellChrome()
  const { surface } = useAdaptivePickerOverlaySurface()
  const resolvedDataSlot =
    family !== undefined ? `${family.slotPrefix}-header` : "picker-header"

  return (
    <ResponsivePickerHeader
      data-slot={resolvedDataSlot}
      className="col-span-full"
    >
      <AdaptivePickerOverlayHeader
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

/** Props for `<AdaptiveTimeRangePickerTitle>`. */
export type AdaptiveTimeRangePickerTitleProps = AdaptivePickerOverlayTitleProps
/** Accessible title for `<AdaptiveTimeRangePickerContent>`. */
export function AdaptiveTimeRangePickerTitle(
  props: AdaptiveTimeRangePickerTitleProps,
) {
  const { family } = usePickerShellChrome()
  return (
    <AdaptivePickerOverlayTitle
      {...getPickerShellPartProps(family, "title")}
      {...props}
    />
  )
}

/** Props for `<AdaptiveTimeRangePickerDescription>`. */
export type AdaptiveTimeRangePickerDescriptionProps =
  AdaptivePickerOverlayDescriptionProps
/** Accessible description for `<AdaptiveTimeRangePickerContent>`. */
export function AdaptiveTimeRangePickerDescription({
  id,
  render,
  ref,
  ...props
}: AdaptiveTimeRangePickerDescriptionProps) {
  const { family } = usePickerShellChrome()
  const {
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLParagraphElement,
    AdaptiveTimeRangePickerDescriptionProps["render"]
  >({
    render,
    id,
    ref,
  })

  return (
    <AdaptivePickerOverlayDescription
      {...getPickerShellPartProps(family, "description")}
      ref={mergedRef}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      render={effectiveRender}
      {...props}
    />
  )
}

/** Props for `<AdaptiveTimeRangePickerClose>`. */
export type AdaptiveTimeRangePickerCloseProps = AdaptivePickerOverlayCloseProps
/** Overlay close button for `<AdaptiveTimeRangePickerContent>`. */
export function AdaptiveTimeRangePickerClose(
  props: AdaptiveTimeRangePickerCloseProps,
) {
  const { family } = usePickerShellChrome()
  return (
    <AdaptivePickerOverlayClose
      {...getPickerShellPartProps(family, "close")}
      {...props}
    />
  )
}

/** Props for `<AdaptiveTimeRangePickerTabs>`. */
export type AdaptiveTimeRangePickerTabsProps = TimeRangePickerTabsBaseProps

/** Start/End bound switcher coordinating `"from"` and `"to"` **Time Views** with **Input Capability**-aware auto-advance. */
export function AdaptiveTimeRangePickerTabs({
  inputCapability,
  ...props
}: AdaptiveTimeRangePickerTabsProps) {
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

/** Props for `<AdaptiveTimeRangePickerTabsList>`. */
export type AdaptiveTimeRangePickerTabsListProps =
  TimeRangePickerTabsListBaseProps
/** Tab list rendering `<AdaptiveTimeRangePickerTab>` triggers for `"from"` and `"to"`. */
export const AdaptiveTimeRangePickerTabsList = TimeRangePickerTabsListBase

/** Props for `<AdaptiveTimeRangePickerTab>`. */
export type AdaptiveTimeRangePickerTabProps = TimeRangePickerTabBaseProps
/** Individual Start (`"from"`) or End (`"to"`) tab trigger. */
export const AdaptiveTimeRangePickerTab = TimeRangePickerTabBase

/** Props for `<AdaptiveTimeRangePickerTabPanel>`. */
export type AdaptiveTimeRangePickerTabPanelProps =
  TimeRangePickerTabPanelBaseProps
/** Tab panel scoping nested **Time Views** to `"from"` or `"to"`. */
export const AdaptiveTimeRangePickerTabPanel = TimeRangePickerTabPanelBase

/** Props for `<AdaptiveTimeRangePickerColumns>`. */
export type AdaptiveTimeRangePickerColumnsProps =
  TimeRangePickerColumnsBaseProps
/** Multi-column `Columns` **Time View** bound to `"from"` or `"to"`. */
export const AdaptiveTimeRangePickerColumns = TimeRangePickerColumnsBase

/** Props for `<AdaptiveTimeRangePickerColumn>`. */
export type AdaptiveTimeRangePickerColumnProps = TimeRangePickerColumnBaseProps
/** Individual scrollable column inside `<AdaptiveTimeRangePickerColumns>`. */
export const AdaptiveTimeRangePickerColumn = TimeRangePickerColumnBase

/** Props for `<AdaptiveTimeRangePickerSlots>`. */
export type AdaptiveTimeRangePickerSlotsProps = TimeRangePickerSlotsBaseProps
/** Grid `Slots` **Time View** supporting two-click range selection or bound-scoped picking. */
export const AdaptiveTimeRangePickerSlots = TimeRangePickerSlotsBase

/** Props for `<AdaptiveTimeRangePickerSlot>`. */
export type AdaptiveTimeRangePickerSlotProps = TimeRangePickerSlotBaseProps
/** Individual pickable **Time Slot** button inside `<AdaptiveTimeRangePickerSlots>`. */
export const AdaptiveTimeRangePickerSlot = TimeRangePickerSlotBase

/** Props for `<AdaptiveTimeRangePickerList>`. */
export type AdaptiveTimeRangePickerListProps = TimeRangePickerListBaseProps
/** Single-column `List` **Time View** bound to `"from"` or `"to"`. */
export const AdaptiveTimeRangePickerList = TimeRangePickerListBase

/** Props for `<AdaptiveTimeRangePickerPresets>`. */
export type AdaptiveTimeRangePickerPresetsProps =
  TimeRangePickerPresetsBaseProps
/** Container grouping range and duration presets. */
export const AdaptiveTimeRangePickerPresets = TimeRangePickerPresetsBase

/** Props for `<AdaptiveTimeRangePickerPreset>`. */
export type AdaptiveTimeRangePickerPresetProps = TimeRangePickerPresetBaseProps
/** Quick-select complete **Time Range** preset button. */
export const AdaptiveTimeRangePickerPreset = TimeRangePickerPresetBase

/** Props for `<AdaptiveTimeRangePickerDurationPreset>`. */
export type AdaptiveTimeRangePickerDurationPresetProps =
  TimeRangePickerDurationPresetBaseProps
/** Quick-select duration button computing `to` from the current `from` bound. */
export const AdaptiveTimeRangePickerDurationPreset =
  TimeRangePickerDurationPresetBase

/** Props for `<AdaptiveTimeRangePickerFooter>`. */
export type AdaptiveTimeRangePickerFooterProps = TimeRangePickerFooterBaseProps
/** Footer container for `<AdaptiveTimeRangePickerNow>`, commit, **Clear**, **Reset**, and cancel actions. */
export const AdaptiveTimeRangePickerFooter = TimeRangePickerFooterBase

/** Props for `<AdaptiveTimeRangePickerNow>`. */
export type AdaptiveTimeRangePickerNowProps = TimeRangePickerNowBaseProps
/** Action button setting the active bound to the nearest enabled **Wall Time** to `getNow()`. */
export const AdaptiveTimeRangePickerNow = TimeRangePickerNowBase

/** Props for `<AdaptiveTimeRangePickerApply>`. */
export type AdaptiveTimeRangePickerApplyProps = TimeRangePickerActionBaseProps
/** Confirms a valid **Staged Draft** **Time Range** and closes the overlay. */
export const AdaptiveTimeRangePickerApply = TimeRangePickerApplyBase

/** Props for `<AdaptiveTimeRangePickerClear>`. */
export type AdaptiveTimeRangePickerClearProps = TimeRangePickerActionBaseProps
/** Empties the current **Time Range** (**Clear**) when permitted without closing the overlay. */
export const AdaptiveTimeRangePickerClear = TimeRangePickerClearBase

/** Props for `<AdaptiveTimeRangePickerReset>`. */
export type AdaptiveTimeRangePickerResetProps = TimeRangePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const AdaptiveTimeRangePickerReset = TimeRangePickerResetBase

/** Props for `<AdaptiveTimeRangePickerCancel>`. */
export type AdaptiveTimeRangePickerCancelProps = TimeRangePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const AdaptiveTimeRangePickerCancel = TimeRangePickerCancelBase
