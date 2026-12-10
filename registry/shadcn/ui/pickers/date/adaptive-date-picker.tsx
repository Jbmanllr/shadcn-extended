"use client"

import { useCallback, useEffect, useMemo, useRef, type Ref } from "react"
import { cn } from "cn"

import type { DatePickerCalendarBaseProps } from "@/components/ui/calendar-adapter"
import {
  DatePickerApplyBase,
  DatePickerCalendarAdapter,
  DatePickerCancelBase,
  DatePickerClearBase,
  DatePickerFooterBase,
  DatePickerPresetBase,
  DatePickerPresetsBase,
  DatePickerResetBase,
  DatePickerRootBase,
  DatePickerTriggerBase,
  DatePickerValueBase,
  useDatePickerBaseActions,
  useDatePickerBaseHook,
  useDatePickerBaseMeta,
  useDatePickerSelectionValue,
  type DatePickerActionBaseProps,
  type DatePickerCalendarSelectionProps,
  type DatePickerFooterBaseProps,
  type DatePickerFormValueFormat,
  type DatePickerHookBaseActions,
  type DatePickerHookBaseMeta,
  type DatePickerHookBaseState,
  type DatePickerPresetBaseProps,
  type DatePickerPresetsBaseProps,
  type DatePickerRootSharedProps,
  type DatePickerTriggerBaseProps,
  type DatePickerValueSharedProps,
  type UseDatePickerBaseResult,
} from "@/components/ui/date-picker-base"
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
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  areDatesEqual,
} from "@/components/ui/selection-commit"
import {
  AdaptivePickerOverlay,
  AdaptivePickerOverlayClose,
  AdaptivePickerOverlayContent,
  AdaptivePickerOverlayDescription,
  AdaptivePickerOverlayHeader,
  AdaptivePickerOverlayTitle,
  AdaptivePickerOverlayTrigger,
  useAdaptivePickerOverlaySurface,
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
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import { formatDateValue } from "@/lib/calendar-date-helpers"
import {
  SINGLE_DATE_DEFAULT_MONTHS,
  resolveDatePresetMonth,
} from "@/lib/date-picker-helpers"
import {
  resolveSheetSurfaceFallback,
  warnSheetSurfaceFallbackOnce,
  type OverlaySheetSurfaceAdapter,
  type ResponsiveOverlayInputWithoutSheet,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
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
import { isValidDate } from "@systheme/time/dst"

export type { DatePickerFormValueFormat }

/** Active state returned by `useDatePicker()`. */
export type DatePickerHookState = DatePickerHookBaseState<Date | undefined>
/** Imperative actions returned by `useDatePicker()`. */
export type DatePickerHookActions = DatePickerHookBaseActions<Date | undefined>
/** Configuration metadata returned by `useDatePicker()`. */
export type DatePickerHookMeta = DatePickerHookBaseMeta
/** Return shape of `useDatePicker()`. */
export type UseDatePickerResult = UseDatePickerBaseResult<Date | undefined>

/** Reads state, actions, and metadata inside `<AdaptiveDatePicker>`. */
export function useDatePicker(): UseDatePickerResult {
  return useDatePickerBaseHook("single")
}

interface AdaptiveDatePickerBaseProps extends DatePickerRootSharedProps<
  Date | undefined,
  AdaptivePickerOverlayChangeEventDetails
> {
  /** Per-Surface modal configuration. */
  readonly modal?: ResponsiveModalProp<AdaptivePickerOverlaySurface> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: AdaptivePickerOverlayDrawerProps | undefined
  /** Form field name serialized from the committed `Date`. */
  readonly name?: string | undefined
  /** Ref attached to the committed-value hidden `<input>`. */
  readonly inputRef?: Ref<HTMLInputElement> | undefined
}

/** Props for `<AdaptiveDatePicker>`. */
export type AdaptiveDatePickerProps<TBreakpoint extends string = Breakpoint> =
  AdaptiveDatePickerBaseProps &
    SheetSurfaceOptInProps<
      "popover",
      OverlaySheetSurfaceAdapter,
      AdaptivePickerOverlaySheetProps,
      TBreakpoint
    >

function isSingleDateEmpty(value: Date | undefined): boolean {
  return !isValidDate(value)
}

function hasSingleDateValue(value: Date | undefined): value is Date {
  return isValidDate(value)
}

function getSingleInitialMonthDate(value: Date | undefined): Date | undefined {
  return isValidDate(value) ? value : undefined
}

function getCalendarInitialFocusTarget(
  popup: HTMLDivElement | null,
): HTMLElement | null {
  if (popup === null) {
    return null
  }
  return popup.querySelector<HTMLElement>(
    '[data-slot="calendar"] button[tabindex="0"]',
  )
}

function DatePickerPopoverTriggerAdapter({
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

/**
 * Single-date picker adapting across `"popover"` (**Native Surface**) and
 * **Drawer** by default (`0 B` stock **Sheet**, opt-in `sheetSurface`) with
 * `"immediate"` **Selection Commit** defaults and committed-value `<form>`
 * serialization.
 */
export function AdaptiveDatePicker<TBreakpoint extends string = Breakpoint>(
  props: AdaptiveDatePickerProps<TBreakpoint>,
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
    required = false,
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
      warnSheetSurfaceFallbackOnce("AdaptiveDatePicker")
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

  const isDraftValid = useCallback(
    (draft: Date | undefined) =>
      draft === undefined ? !required : isValidDate(draft),
    [required],
  )

  return (
    <DatePickerRootBase<"single", AdaptivePickerOverlayChangeEventDetails>
      {...rest}
      mode="single"
      surface={surface}
      edge={edge}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
      renderOverlay={renderOverlay}
      scrollBodyAdapter={ResponsivePickerScrollBody}
      triggerAdapter={DatePickerPopoverTriggerAdapter}
      required={required}
      isControlled={isControlled}
      emptyValue={undefined}
      defaultCommitMode={IMMEDIATE_COMMIT_DEFAULTS}
      defaultNumberOfMonths={SINGLE_DATE_DEFAULT_MONTHS}
      isEqual={areDatesEqual}
      isEmpty={isSingleDateEmpty}
      isDraftValid={isDraftValid}
      getInitialMonthDate={getSingleInitialMonthDate}
      resolvePresetMonth={resolveDatePresetMonth}
    />
  )
}

/** Props for `<AdaptiveDatePickerTrigger>`. */
export type AdaptiveDatePickerTriggerProps = Omit<
  DatePickerTriggerBaseProps,
  "mode" | "handle"
>

/** Trigger button opening `<AdaptiveDatePickerContent>`. */
export function AdaptiveDatePickerTrigger({
  ...props
}: AdaptiveDatePickerTriggerProps) {
  return <DatePickerTriggerBase mode="single" {...props} />
}

/** Props for `<AdaptiveDatePickerValue>`. */
export type AdaptiveDatePickerValueProps = DatePickerValueSharedProps<
  Date | undefined,
  Date
>

/** Formatted readout of the committed date inside `<AdaptiveDatePickerTrigger>`. */
export function AdaptiveDatePickerValue(props: AdaptiveDatePickerValueProps) {
  return (
    <DatePickerValueBase<"single", Date>
      mode="single"
      dataSlot="date-picker-value"
      hasValue={hasSingleDateValue}
      defaultFormat={formatDateValue}
      {...props}
    />
  )
}

/** Props for `<AdaptiveDatePickerContent>`. */
export interface AdaptiveDatePickerContentProps extends AdaptivePickerOverlayContentProps {
  readonly frameClassName?: string | undefined
}

/** Adaptive overlay container rendering the calendar on `"popover"`, **Drawer**, or opt-in **Sheet**. */
export function AdaptiveDatePickerContent({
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
}: AdaptiveDatePickerContentProps) {
  useDatePickerBaseMeta("single")
  const { family } = usePickerShellChrome()
  const isOpen = usePickerShellOpen()
  const { surface, edge } = useAdaptivePickerOverlaySurface()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)

  const resolveInitialFocusTarget = useCallback(
    () => getCalendarInitialFocusTarget(popupRef.current),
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
          {children}
        </PickerContainerScopeProvider>
      </ResponsivePickerFrame>
    </AdaptivePickerOverlayContent>
  )
}

/** Props for `<AdaptiveDatePickerHeader>`. */
export type AdaptiveDatePickerHeaderProps = AdaptivePickerOverlayHeaderProps

/** Header region for `<AdaptiveDatePickerTitle>` and `<AdaptiveDatePickerDescription>`. */
export function AdaptiveDatePickerHeader({
  className,
  ...props
}: AdaptiveDatePickerHeaderProps) {
  useDatePickerBaseMeta()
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

/** Props for `<AdaptiveDatePickerTitle>`. */
export type AdaptiveDatePickerTitleProps = AdaptivePickerOverlayTitleProps

/** Accessible title for the date-picker overlay. */
export function AdaptiveDatePickerTitle(props: AdaptiveDatePickerTitleProps) {
  useDatePickerBaseMeta("single")
  const { family } = usePickerShellChrome()
  return (
    <AdaptivePickerOverlayTitle
      {...getPickerShellPartProps(family, "title")}
      {...props}
    />
  )
}

/** Props for `<AdaptiveDatePickerDescription>`. */
export type AdaptiveDatePickerDescriptionProps =
  AdaptivePickerOverlayDescriptionProps

/** Accessible description for the date-picker overlay. */
export function AdaptiveDatePickerDescription({
  id,
  render,
  ref,
  ...props
}: AdaptiveDatePickerDescriptionProps) {
  useDatePickerBaseMeta("single")
  const { family } = usePickerShellChrome()
  const {
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLParagraphElement,
    AdaptiveDatePickerDescriptionProps["render"]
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

/** Props for `<AdaptiveDatePickerClose>`. */
export type AdaptiveDatePickerCloseProps = AdaptivePickerOverlayCloseProps

/** Overlay close button for `<AdaptiveDatePickerContent>`. */
export function AdaptiveDatePickerClose(props: AdaptiveDatePickerCloseProps) {
  useDatePickerBaseMeta("single")
  const { family } = usePickerShellChrome()
  return (
    <AdaptivePickerOverlayClose
      {...getPickerShellPartProps(family, "close")}
      {...props}
    />
  )
}

/** Props for `<AdaptiveDatePickerPresets>`. */
export type AdaptiveDatePickerPresetsProps = DatePickerPresetsBaseProps
/** Container grouping `<AdaptiveDatePickerPreset>` shortcuts. */
export const AdaptiveDatePickerPresets = DatePickerPresetsBase

/** Props for `<AdaptiveDatePickerPreset>`. */
export type AdaptiveDatePickerPresetProps = DatePickerPresetBaseProps<Date>

/** Quick-select single-date preset button (e.g. Today, Next week). */
export function AdaptiveDatePickerPreset({
  ...props
}: AdaptiveDatePickerPresetProps) {
  return <DatePickerPresetBase<"single"> mode="single" {...props} />
}

/** Props for `<AdaptiveDatePickerCalendar>`. */
export type AdaptiveDatePickerCalendarProps = DatePickerCalendarBaseProps

/** Single-date calendar grid bound to `<AdaptiveDatePicker>`. */
export function AdaptiveDatePickerCalendar({
  ...props
}: AdaptiveDatePickerCalendarProps) {
  const meta = useDatePickerBaseMeta("single")
  const actions = useDatePickerBaseActions("single")
  const selectedValue = useDatePickerSelectionValue("single")

  const selectedEpochMs = isValidDate(selectedValue)
    ? selectedValue.getTime()
    : undefined

  const selection = useMemo<DatePickerCalendarSelectionProps>(
    () => ({
      mode: "single",
      required: meta.required,
      selected:
        selectedEpochMs !== undefined ? new Date(selectedEpochMs) : undefined,
      onSelect: actions.select,
    }),
    [actions.select, meta.required, selectedEpochMs],
  )

  return <DatePickerCalendarAdapter {...props} selection={selection} />
}

/** Props for `<AdaptiveDatePickerFooter>`. */
export type AdaptiveDatePickerFooterProps = DatePickerFooterBaseProps
/** Footer container for commit, **Clear**, **Reset**, and cancel actions. */
export const AdaptiveDatePickerFooter = DatePickerFooterBase

/** Props for `<AdaptiveDatePickerApply>`. */
export type AdaptiveDatePickerApplyProps = DatePickerActionBaseProps
/** Confirms the active **Staged Draft** and closes the overlay. */
export const AdaptiveDatePickerApply = DatePickerApplyBase

/** Props for `<AdaptiveDatePickerClear>`. */
export type AdaptiveDatePickerClearProps = DatePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const AdaptiveDatePickerClear = DatePickerClearBase

/** Props for `<AdaptiveDatePickerReset>`. */
export type AdaptiveDatePickerResetProps = DatePickerActionBaseProps
/** Restores `resetValue ?? defaultValue ?? empty` (**Reset**) without closing the overlay. */
export const AdaptiveDatePickerReset = DatePickerResetBase

/** Props for `<AdaptiveDatePickerCancel>`. */
export type AdaptiveDatePickerCancelProps = DatePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const AdaptiveDatePickerCancel = DatePickerCancelBase
