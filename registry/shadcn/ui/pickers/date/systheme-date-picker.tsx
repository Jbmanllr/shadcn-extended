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
  SysthemePopover,
  SysthemePopoverClose,
  SysthemePopoverContent,
  SysthemePopoverDescription,
  SysthemePopoverHeader,
  SysthemePopoverTitle,
  SysthemePopoverTrigger,
  useSysthemePopoverSurface,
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

/** Reads state, actions, and metadata inside `<SysthemeDatePicker>`. */
export function useDatePicker(): UseDatePickerResult {
  return useDatePickerBaseHook("single")
}

interface SysthemeDatePickerBaseProps extends DatePickerRootSharedProps<
  Date | undefined,
  SysthemePopoverChangeEventDetails
> {
  /** Per-Surface modal configuration. */
  readonly modal?: ResponsiveModalProp<SysthemePopoverSurface> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: SysthemePopoverDrawerProps | undefined
  /** Form field name serialized from the committed `Date`. */
  readonly name?: string | undefined
  /** Ref attached to the committed-value hidden `<input>`. */
  readonly inputRef?: Ref<HTMLInputElement> | undefined
}

/** Props for `<SysthemeDatePicker>`. */
export type SysthemeDatePickerProps<TBreakpoint extends string = Breakpoint> =
  SysthemeDatePickerBaseProps &
    SheetSurfaceOptInProps<
      "popover",
      OverlaySheetSurfaceAdapter,
      SysthemePopoverSheetProps,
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
    <SysthemePopoverTrigger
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
export function SysthemeDatePicker<TBreakpoint extends string = Breakpoint>(
  props: SysthemeDatePickerProps<TBreakpoint>,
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
      warnSheetSurfaceFallbackOnce("SysthemeDatePicker")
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

  const isDraftValid = useCallback(
    (draft: Date | undefined) =>
      draft === undefined ? !required : isValidDate(draft),
    [required],
  )

  return (
    <DatePickerRootBase<"single", SysthemePopoverChangeEventDetails>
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

/** Props for `<SysthemeDatePickerTrigger>`. */
export type SysthemeDatePickerTriggerProps = Omit<
  DatePickerTriggerBaseProps,
  "mode" | "handle"
>

/** Trigger button opening `<SysthemeDatePickerContent>`. */
export function SysthemeDatePickerTrigger({
  ...props
}: SysthemeDatePickerTriggerProps) {
  return <DatePickerTriggerBase mode="single" {...props} />
}

/** Props for `<SysthemeDatePickerValue>`. */
export type SysthemeDatePickerValueProps = DatePickerValueSharedProps<
  Date | undefined,
  Date
>

/** Formatted readout of the committed date inside `<SysthemeDatePickerTrigger>`. */
export function SysthemeDatePickerValue(props: SysthemeDatePickerValueProps) {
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

/** Props for `<SysthemeDatePickerContent>`. */
export interface SysthemeDatePickerContentProps extends SysthemePopoverContentProps {
  readonly frameClassName?: string | undefined
}

/** Adaptive overlay container rendering the calendar on `"popover"`, **Drawer**, or opt-in **Sheet**. */
export function SysthemeDatePickerContent({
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
}: SysthemeDatePickerContentProps) {
  useDatePickerBaseMeta("single")
  const { family } = usePickerShellChrome()
  const isOpen = usePickerShellOpen()
  const { surface, edge } = useSysthemePopoverSurface()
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
          {children}
        </PickerContainerScopeProvider>
      </ResponsivePickerFrame>
    </SysthemePopoverContent>
  )
}

/** Props for `<SysthemeDatePickerHeader>`. */
export type SysthemeDatePickerHeaderProps = SysthemePopoverHeaderProps

/** Header region for `<SysthemeDatePickerTitle>` and `<SysthemeDatePickerDescription>`. */
export function SysthemeDatePickerHeader({
  className,
  ...props
}: SysthemeDatePickerHeaderProps) {
  useDatePickerBaseMeta()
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

/** Props for `<SysthemeDatePickerTitle>`. */
export type SysthemeDatePickerTitleProps = SysthemePopoverTitleProps

/** Accessible title for the date-picker overlay. */
export function SysthemeDatePickerTitle(props: SysthemeDatePickerTitleProps) {
  useDatePickerBaseMeta("single")
  const { family } = usePickerShellChrome()
  return (
    <SysthemePopoverTitle
      {...getPickerShellPartProps(family, "title")}
      {...props}
    />
  )
}

/** Props for `<SysthemeDatePickerDescription>`. */
export type SysthemeDatePickerDescriptionProps = SysthemePopoverDescriptionProps

/** Accessible description for the date-picker overlay. */
export function SysthemeDatePickerDescription({
  id,
  render,
  ref,
  ...props
}: SysthemeDatePickerDescriptionProps) {
  useDatePickerBaseMeta("single")
  const { family } = usePickerShellChrome()
  const {
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLParagraphElement,
    SysthemeDatePickerDescriptionProps["render"]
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

/** Props for `<SysthemeDatePickerClose>`. */
export type SysthemeDatePickerCloseProps = SysthemePopoverCloseProps

/** Overlay close button for `<SysthemeDatePickerContent>`. */
export function SysthemeDatePickerClose(props: SysthemeDatePickerCloseProps) {
  useDatePickerBaseMeta("single")
  const { family } = usePickerShellChrome()
  return (
    <SysthemePopoverClose
      {...getPickerShellPartProps(family, "close")}
      {...props}
    />
  )
}

/** Props for `<SysthemeDatePickerPresets>`. */
export type SysthemeDatePickerPresetsProps = DatePickerPresetsBaseProps
/** Container grouping `<SysthemeDatePickerPreset>` shortcuts. */
export const SysthemeDatePickerPresets = DatePickerPresetsBase

/** Props for `<SysthemeDatePickerPreset>`. */
export type SysthemeDatePickerPresetProps = DatePickerPresetBaseProps<Date>

/** Quick-select single-date preset button (e.g. Today, Next week). */
export function SysthemeDatePickerPreset({
  ...props
}: SysthemeDatePickerPresetProps) {
  return <DatePickerPresetBase<"single"> mode="single" {...props} />
}

/** Props for `<SysthemeDatePickerCalendar>`. */
export type SysthemeDatePickerCalendarProps = DatePickerCalendarBaseProps

/** Single-date calendar grid bound to `<SysthemeDatePicker>`. */
export function SysthemeDatePickerCalendar({
  ...props
}: SysthemeDatePickerCalendarProps) {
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

/** Props for `<SysthemeDatePickerFooter>`. */
export type SysthemeDatePickerFooterProps = DatePickerFooterBaseProps
/** Footer container for commit, **Clear**, **Reset**, and cancel actions. */
export const SysthemeDatePickerFooter = DatePickerFooterBase

/** Props for `<SysthemeDatePickerApply>`. */
export type SysthemeDatePickerApplyProps = DatePickerActionBaseProps
/** Confirms the active **Staged Draft** and closes the overlay. */
export const SysthemeDatePickerApply = DatePickerApplyBase

/** Props for `<SysthemeDatePickerClear>`. */
export type SysthemeDatePickerClearProps = DatePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const SysthemeDatePickerClear = DatePickerClearBase

/** Props for `<SysthemeDatePickerReset>`. */
export type SysthemeDatePickerResetProps = DatePickerActionBaseProps
/** Restores `resetValue ?? defaultValue ?? empty` (**Reset**) without closing the overlay. */
export const SysthemeDatePickerReset = DatePickerResetBase

/** Props for `<SysthemeDatePickerCancel>`. */
export type SysthemeDatePickerCancelProps = DatePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const SysthemeDatePickerCancel = DatePickerCancelBase
