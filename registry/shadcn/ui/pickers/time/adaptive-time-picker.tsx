"use client"

import {
  useCallback,
  useEffect,
  useRef,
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
import {
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import { IMMEDIATE_COMMIT_DEFAULTS } from "@/components/ui/selection-commit"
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
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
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

export { useTimePicker }

/** Active presentation **Surface** rendered by `<AdaptiveTimePicker>`. */
export type AdaptiveTimePickerSurface = AdaptivePickerOverlaySurface
/** Imperative overlay actions handle for `<AdaptiveTimePicker>`. */
export type AdaptiveTimePickerActions = AdaptivePickerOverlayActions
/** Change-event details emitted by `<AdaptiveTimePicker>` across Popover, **Drawer**, and **Sheet**. */
export type AdaptiveTimePickerChangeEventDetails =
  AdaptivePickerOverlayChangeEventDetails
/** Options forwarded to the adapted **Drawer** surface. */
export type AdaptiveTimePickerDrawerProps = AdaptivePickerOverlayDrawerProps
/** Options forwarded to the adapted **Sheet** surface. */
export type AdaptiveTimePickerSheetProps = AdaptivePickerOverlaySheetProps

export type {
  TimeListDisabledBehavior,
  TimePickerPresetResolveContext,
  TimeSlotDescriptor,
  TimeSlotDisabledBehavior,
  UseTimePickerResult,
}

const getResponsiveTimePickerInitialFocusTarget =
  createTimeViewInitialFocusTarget("time-picker")

function TimePickerPopoverTriggerAdapter({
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

interface AdaptiveTimePickerBaseProps extends Omit<
  TimePickerRootBaseProps<AdaptivePickerOverlayChangeEventDetails>,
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
  /** Per-Surface modal configuration. */
  readonly modal?: ResponsiveModalProp<AdaptivePickerOverlaySurface> | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?: RefObject<AdaptiveTimePickerActions | null> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: AdaptiveTimePickerDrawerProps | undefined
}

/** Props for `<AdaptiveTimePicker>`. */
export type AdaptiveTimePickerProps<TBreakpoint extends string = Breakpoint> =
  AdaptiveTimePickerBaseProps &
    SheetSurfaceOptInProps<
      "popover",
      OverlaySheetSurfaceAdapter,
      AdaptiveTimePickerSheetProps,
      TBreakpoint
    >

/**
 * Responsive **Wall Time** picker adapting across `"popover"` (**Native Surface**)
 * and **Drawer** by default (`0 B` stock **Sheet**, opt-in `sheetSurface`) with
 * `Columns`, `Slots`, `List`, and `Input` **Time Views**.
 */
export function AdaptiveTimePicker<TBreakpoint extends string = Breakpoint>(
  props: AdaptiveTimePickerProps<TBreakpoint>,
) {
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
      warnSheetSurfaceFallbackOnce("AdaptiveTimePicker")
    }
  }, [didFallback])

  const surface: AdaptivePickerOverlaySurface = resolved.surface
  const edge: EdgeDirection | undefined = getResolvedSurfaceEdge(resolved)

  const renderOverlay = useCallback(
    ({
      open,
      onOpenChange,
      onOpenChangeComplete,
      actionsRef,
      children: overlayChildren,
    }: PickerShellOverlayRenderProps<AdaptivePickerOverlayChangeEventDetails>) => {
      if (sheetSurface !== undefined) {
        return (
          <AdaptivePickerOverlay<TBreakpoint>
            responsive={responsive}
            sheetSurface={sheetSurface}
            sheetProps={sheetProps}
            open={open}
            onOpenChange={onOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={actionsRef}
            modal={modal}
            triggerId={triggerId}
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
          onOpenChange={onOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={actionsRef}
          modal={modal}
          triggerId={triggerId}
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
      modal,
      responsive,
      sheetProps,
      sheetSurface,
      triggerId,
    ],
  )

  return (
    <TimePickerRootBase<AdaptivePickerOverlayChangeEventDetails>
      {...rest}
      surface={surface}
      edge={edge}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
      renderOverlay={renderOverlay}
      isControlled={isControlled}
      defaultCommitMode={IMMEDIATE_COMMIT_DEFAULTS}
      dismissPolicy={dismissPolicy}
      closeOnSelect={closeOnSelect}
      scrollBodyAdapter={ResponsivePickerScrollBody}
      triggerAdapter={TimePickerPopoverTriggerAdapter}
      componentName="AdaptiveTimePicker"
    />
  )
}

/** Props for `<AdaptiveTimePickerTrigger>`. */
export type AdaptiveTimePickerTriggerProps = Omit<
  TimePickerTriggerBaseProps,
  "handle"
>
/** Trigger button opening `<AdaptiveTimePickerContent>`. */
export const AdaptiveTimePickerTrigger: ComponentType<AdaptiveTimePickerTriggerProps> =
  TimePickerTriggerBase

/** Props for `<AdaptiveTimePickerValue>`. */
export type AdaptiveTimePickerValueProps = TimePickerValueBaseProps
/** Formatted readout of the committed **Wall Time** inside `<AdaptiveTimePickerTrigger>`. */
export const AdaptiveTimePickerValue = TimePickerValueBase

/** Props for `<AdaptiveTimePickerInput>`. */
export type AdaptiveTimePickerInputProps = TimePickerInputBaseProps
/** `Input` **Time View** supporting tolerant localized parsing and arrow-key stepping. */
export const AdaptiveTimePickerInput = TimePickerInputBase

/** Props for `<AdaptiveTimePickerContent>`. */
export interface AdaptiveTimePickerContentProps extends AdaptivePickerOverlayContentProps {
  readonly frameClassName?: string | undefined
}

/** Adaptive overlay container rendering time views on `"popover"`, **Drawer**, or opt-in **Sheet**. */
export function AdaptiveTimePickerContent({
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
}: AdaptiveTimePickerContentProps) {
  const { family } = usePickerShellChrome()
  const isOpen = usePickerShellOpen()
  const { surface, edge } = useAdaptivePickerOverlaySurface()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)

  const resolveInitialFocusTarget = useCallback(
    () => getResponsiveTimePickerInitialFocusTarget(popupRef.current),
    [],
  )
  const defaultInitialFocus = useTouchSafeInitialFocus(
    resolveInitialFocusTarget,
    popupRef,
  )

  useRegisterPickerOverlayContent()

  return (
    <AdaptivePickerOverlayContent
      ref={mergedPopupRef}
      {...getPickerShellPartProps(family, "content")}
      align={align}
      sideOffset={sideOffset}
      initialFocus={initialFocus ?? defaultInitialFocus}
      finalFocus={finalFocus}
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
          <TimePickerContainerContext value="overlay">
            {children}
          </TimePickerContainerContext>
        </PickerContainerScopeProvider>
      </ResponsivePickerFrame>
    </AdaptivePickerOverlayContent>
  )
}

/** Props for `<AdaptiveTimePickerHeader>`. */
export type AdaptiveTimePickerHeaderProps = AdaptivePickerOverlayHeaderProps

/** Header region for `<AdaptiveTimePickerTitle>` and `<AdaptiveTimePickerDescription>`. */
export function AdaptiveTimePickerHeader({
  className,
  ...props
}: AdaptiveTimePickerHeaderProps) {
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

/** Props for `<AdaptiveTimePickerTitle>`. */
export type AdaptiveTimePickerTitleProps = AdaptivePickerOverlayTitleProps
/** Accessible title for `<AdaptiveTimePickerContent>`. */
export function AdaptiveTimePickerTitle(props: AdaptiveTimePickerTitleProps) {
  const { family } = usePickerShellChrome()
  return (
    <AdaptivePickerOverlayTitle
      {...getPickerShellPartProps(family, "title")}
      {...props}
    />
  )
}

/** Props for `<AdaptiveTimePickerDescription>`. */
export type AdaptiveTimePickerDescriptionProps =
  AdaptivePickerOverlayDescriptionProps
/** Accessible description for `<AdaptiveTimePickerContent>`. */
export function AdaptiveTimePickerDescription({
  id,
  render,
  ref,
  ...props
}: AdaptiveTimePickerDescriptionProps) {
  const { family } = usePickerShellChrome()
  const {
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLParagraphElement,
    AdaptiveTimePickerDescriptionProps["render"]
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

/** Props for `<AdaptiveTimePickerClose>`. */
export type AdaptiveTimePickerCloseProps = AdaptivePickerOverlayCloseProps
/** Overlay close button for `<AdaptiveTimePickerContent>`. */
export function AdaptiveTimePickerClose(props: AdaptiveTimePickerCloseProps) {
  const { family } = usePickerShellChrome()
  return (
    <AdaptivePickerOverlayClose
      {...getPickerShellPartProps(family, "close")}
      {...props}
    />
  )
}

/** Props for `<AdaptiveTimePickerColumns>`. */
export type AdaptiveTimePickerColumnsProps = TimePickerColumnsBaseProps
/** Multi-column `Columns` **Time View** (`hour`, `minute`, `second`, `period`). */
export const AdaptiveTimePickerColumns = TimePickerColumnsBase

/** Props for `<AdaptiveTimePickerColumn>`. */
export type AdaptiveTimePickerColumnProps = TimePickerColumnBaseProps
/** Individual scrollable column inside `<AdaptiveTimePickerColumns>`. */
export const AdaptiveTimePickerColumn = TimePickerColumnBase

/** Props for `<AdaptiveTimePickerSlots>`. */
export type AdaptiveTimePickerSlotsProps = TimePickerSlotsBaseProps
/** Grid `Slots` **Time View** rendering pickable **Time Slot** buttons. */
export const AdaptiveTimePickerSlots = TimePickerSlotsBase

/** Props for `<AdaptiveTimePickerSlot>`. */
export type AdaptiveTimePickerSlotProps = TimePickerSlotBaseProps
/** Individual pickable **Time Slot** button inside `<AdaptiveTimePickerSlots>`. */
export const AdaptiveTimePickerSlot = TimePickerSlotBase

/** Props for `<AdaptiveTimePickerList>`. */
export type AdaptiveTimePickerListProps = TimePickerListBaseProps
/** Single-column `List` **Time View** rendering scrollable time options. */
export const AdaptiveTimePickerList = TimePickerListBase

/** Props for `<AdaptiveTimePickerPresets>`. */
export type AdaptiveTimePickerPresetsProps = TimePickerPresetsBaseProps
/** Container grouping `<AdaptiveTimePickerPreset>` shortcuts. */
export const AdaptiveTimePickerPresets = TimePickerPresetsBase

/** Props for `<AdaptiveTimePickerPreset>`. */
export type AdaptiveTimePickerPresetProps = TimePickerPresetBaseProps
/** Quick-select **Wall Time** preset button. */
export const AdaptiveTimePickerPreset = TimePickerPresetBase

/** Props for `<AdaptiveTimePickerFooter>`. */
export type AdaptiveTimePickerFooterProps = TimePickerFooterBaseProps
/** Footer container for `<AdaptiveTimePickerNow>`, commit, **Clear**, **Reset**, and cancel actions. */
export const AdaptiveTimePickerFooter = TimePickerFooterBase

/** Props for `<AdaptiveTimePickerNow>`. */
export type AdaptiveTimePickerNowProps = TimePickerNowBaseProps
/** Action button selecting the nearest enabled **Wall Time** to `getNow()`. */
export const AdaptiveTimePickerNow = TimePickerNowBase

/** Props for `<AdaptiveTimePickerApply>`. */
export type AdaptiveTimePickerApplyProps = TimePickerActionBaseProps
/** Confirms the active **Staged Draft** and closes the overlay. */
export const AdaptiveTimePickerApply = TimePickerApplyBase

/** Props for `<AdaptiveTimePickerClear>`. */
export type AdaptiveTimePickerClearProps = TimePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const AdaptiveTimePickerClear = TimePickerClearBase

/** Props for `<AdaptiveTimePickerReset>`. */
export type AdaptiveTimePickerResetProps = TimePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const AdaptiveTimePickerReset = TimePickerResetBase

/** Props for `<AdaptiveTimePickerCancel>`. */
export type AdaptiveTimePickerCancelProps = TimePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const AdaptiveTimePickerCancel = TimePickerCancelBase
