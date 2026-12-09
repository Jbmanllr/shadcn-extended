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

function TimePickerPopoverTriggerAdapter({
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

interface SysthemeTimePickerBaseProps extends Omit<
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
  /** Per-Surface modal configuration. */
  readonly modal?: ResponsiveModalProp<SysthemePopoverSurface> | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?: RefObject<SysthemeTimePickerActions | null> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: SysthemeTimePickerDrawerProps | undefined
}

/** Props for `<SysthemeTimePicker>`. */
export type SysthemeTimePickerProps<TBreakpoint extends string = Breakpoint> =
  SysthemeTimePickerBaseProps &
    SheetSurfaceOptInProps<
      "popover",
      OverlaySheetSurfaceAdapter,
      SysthemeTimePickerSheetProps,
      TBreakpoint
    >

/**
 * Responsive **Wall Time** picker adapting across `"popover"` (**Native Surface**)
 * and **Drawer** by default (`0 B` stock **Sheet**, opt-in `sheetSurface`) with
 * `Columns`, `Slots`, `List`, and `Input` **Time Views**.
 */
export function SysthemeTimePicker<TBreakpoint extends string = Breakpoint>(
  props: SysthemeTimePickerProps<TBreakpoint>,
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
      warnSheetSurfaceFallbackOnce("SysthemeTimePicker")
    }
  }, [didFallback])

  const surface: SysthemePopoverSurface = resolved.surface
  const edge: EdgeDirection | undefined = getResolvedSurfaceEdge(resolved)

  const renderOverlay = useCallback(
    ({
      open,
      onOpenChange,
      onOpenChangeComplete,
      actionsRef,
      children: overlayChildren,
    }: PickerShellOverlayRenderProps<SysthemePopoverChangeEventDetails>) => {
      if (sheetSurface !== undefined) {
        return (
          <SysthemePopover<unknown, TBreakpoint>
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
          onOpenChange={onOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={actionsRef}
          modal={modal}
          triggerId={triggerId}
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
      modal,
      responsive,
      sheetProps,
      sheetSurface,
      triggerId,
    ],
  )

  return (
    <TimePickerRootBase<SysthemePopoverChangeEventDetails>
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
      componentName="SysthemeTimePicker"
    />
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
export interface SysthemeTimePickerContentProps extends SysthemePopoverContentProps {
  readonly frameClassName?: string | undefined
}

/** Adaptive overlay container rendering time views on `"popover"`, **Drawer**, or opt-in **Sheet**. */
export function SysthemeTimePickerContent({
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
}: SysthemeTimePickerContentProps) {
  const { family } = usePickerShellChrome()
  const isOpen = usePickerShellOpen()
  const { surface, edge } = useSysthemePopoverSurface()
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
    <SysthemePopoverContent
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
    </SysthemePopoverContent>
  )
}

/** Props for `<SysthemeTimePickerHeader>`. */
export type SysthemeTimePickerHeaderProps = SysthemePopoverHeaderProps

/** Header region for `<SysthemeTimePickerTitle>` and `<SysthemeTimePickerDescription>`. */
export function SysthemeTimePickerHeader({
  className,
  ...props
}: SysthemeTimePickerHeaderProps) {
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

/** Props for `<SysthemeTimePickerTitle>`. */
export type SysthemeTimePickerTitleProps = SysthemePopoverTitleProps
/** Accessible title for `<SysthemeTimePickerContent>`. */
export function SysthemeTimePickerTitle(props: SysthemeTimePickerTitleProps) {
  const { family } = usePickerShellChrome()
  return (
    <SysthemePopoverTitle
      {...getPickerShellPartProps(family, "title")}
      {...props}
    />
  )
}

/** Props for `<SysthemeTimePickerDescription>`. */
export type SysthemeTimePickerDescriptionProps = SysthemePopoverDescriptionProps
/** Accessible description for `<SysthemeTimePickerContent>`. */
export function SysthemeTimePickerDescription({
  id,
  render,
  ref,
  ...props
}: SysthemeTimePickerDescriptionProps) {
  const { family } = usePickerShellChrome()
  const {
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLParagraphElement,
    SysthemeTimePickerDescriptionProps["render"]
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

/** Props for `<SysthemeTimePickerClose>`. */
export type SysthemeTimePickerCloseProps = SysthemePopoverCloseProps
/** Overlay close button for `<SysthemeTimePickerContent>`. */
export function SysthemeTimePickerClose(props: SysthemeTimePickerCloseProps) {
  const { family } = usePickerShellChrome()
  return (
    <SysthemePopoverClose
      {...getPickerShellPartProps(family, "close")}
      {...props}
    />
  )
}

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
