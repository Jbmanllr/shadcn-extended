"use client"

import { useCallback, useEffect, useMemo, useRef, type Ref } from "react"
import { cn } from "cn"
import type { DateRange, PropsRange } from "react-day-picker"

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
  isOrderedDateRange,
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
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  areDateRangesEqual,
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
import {
  DATE_RANGE_DEFAULT_MONTHS,
  formatDateRangeValue,
  resolveDateRangePresetMonth,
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
import { isValidDate, normalizeTimeZone } from "@systheme/time/dst"

export type { DatePickerFormValueFormat }

/** Active state returned by `useDateRangePicker()`, including `isPartial` for **Partial Selection**. */
export interface DateRangePickerHookState extends DatePickerHookBaseState<
  DateRange | undefined
> {
  /** True when only one bound (`from` or `to`) is currently selected (**Partial Selection**). */
  readonly isPartial: boolean
}

/** Imperative actions returned by `useDateRangePicker()`. */
export type DateRangePickerHookActions = DatePickerHookBaseActions<
  DateRange | undefined
>
/** Configuration metadata returned by `useDateRangePicker()`. */
export type DateRangePickerHookMeta = DatePickerHookBaseMeta

/** Return shape of `useDateRangePicker()`. */
export interface UseDateRangePickerResult {
  readonly state: DateRangePickerHookState
  readonly actions: DateRangePickerHookActions
  readonly meta: DateRangePickerHookMeta
}

/** Reads state, actions, and metadata inside `<SysthemeDateRangePicker>`. */
export function useDateRangePicker(): UseDateRangePickerResult {
  const base = useDatePickerBaseHook("range")
  const activeRange = base.state.value
  const isPartial =
    activeRange !== undefined &&
    isValidDate(activeRange.from) !== isValidDate(activeRange.to)

  const state = useMemo<DateRangePickerHookState>(
    () => ({ ...base.state, isPartial }),
    [base.state, isPartial],
  )

  return useMemo(
    () => ({ state, actions: base.actions, meta: base.meta }),
    [base.actions, base.meta, state],
  )
}

interface SysthemeDateRangePickerBaseProps extends DatePickerRootSharedProps<
  DateRange | undefined,
  SysthemePopoverChangeEventDetails
> {
  /** Per-Surface modal configuration. */
  readonly modal?: ResponsiveModalProp<SysthemePopoverSurface> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: SysthemePopoverDrawerProps | undefined
  /** Form field name for the committed start (`from`) date. */
  readonly startName?: string | undefined
  /** Form field name for the committed end (`to`) date. */
  readonly endName?: string | undefined
  /** Ref attached to the start (`from`) hidden `<input>`. */
  readonly startInputRef?: Ref<HTMLInputElement> | undefined
  /** Ref attached to the end (`to`) hidden `<input>`. */
  readonly endInputRef?: Ref<HTMLInputElement> | undefined
}

/** Props for `<SysthemeDateRangePicker>`. */
export type SysthemeDateRangePickerProps<
  TBreakpoint extends string = Breakpoint,
> = SysthemeDateRangePickerBaseProps &
  SheetSurfaceOptInProps<
    "popover",
    OverlaySheetSurfaceAdapter,
    SysthemePopoverSheetProps,
    TBreakpoint
  >

function isDateRangeEmpty(value: DateRange | undefined): boolean {
  return (
    value === undefined || (!isValidDate(value.from) && !isValidDate(value.to))
  )
}

function hasDateRangeValue(value: DateRange | undefined): value is DateRange {
  return value !== undefined && isValidDate(value.from)
}

function getRangeInitialMonthDate(
  value: DateRange | undefined,
): Date | undefined {
  if (isValidDate(value?.from)) {
    return value.from
  }
  if (isValidDate(value?.to)) {
    return value.to
  }
  return undefined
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

function DateRangePickerPopoverTriggerAdapter({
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
 * Date-range picker adapting across `"popover"` (**Native Surface**) and
 * **Drawer** by default (`0 B` stock **Sheet**, opt-in `sheetSurface`) with
 * staged **Selection Commit** defaults on adapted Surfaces and **Partial
 * Selection** guards preventing incomplete range commits.
 */
export function SysthemeDateRangePicker<
  TBreakpoint extends string = Breakpoint,
>(props: SysthemeDateRangePickerProps<TBreakpoint>) {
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
      warnSheetSurfaceFallbackOnce("SysthemeDateRangePicker")
    }
  }, [didFallback])

  const surface: SysthemePopoverSurface = resolved.surface
  const edge: EdgeDirection | undefined = getResolvedSurfaceEdge(resolved)
  const resolvedTimeZone = normalizeTimeZone(rest.timeZone)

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
    (draft: DateRange | undefined) => {
      if (
        draft === undefined ||
        (draft.from === undefined && draft.to === undefined)
      ) {
        return !required
      }
      return isOrderedDateRange(draft, resolvedTimeZone)
    },
    [required, resolvedTimeZone],
  )

  return (
    <DatePickerRootBase<"range", SysthemePopoverChangeEventDetails>
      {...rest}
      mode="range"
      surface={surface}
      edge={edge}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
      renderOverlay={renderOverlay}
      scrollBodyAdapter={ResponsivePickerScrollBody}
      triggerAdapter={DateRangePickerPopoverTriggerAdapter}
      required={required}
      isControlled={isControlled}
      emptyValue={undefined}
      defaultCommitMode={STAGED_ADAPTED_COMMIT_DEFAULTS}
      defaultNumberOfMonths={DATE_RANGE_DEFAULT_MONTHS}
      isEqual={areDateRangesEqual}
      isEmpty={isDateRangeEmpty}
      isDraftValid={isDraftValid}
      getInitialMonthDate={getRangeInitialMonthDate}
      resolvePresetMonth={resolveDateRangePresetMonth}
    />
  )
}

/** Props for `<SysthemeDateRangePickerTrigger>`. */
export type SysthemeDateRangePickerTriggerProps = Omit<
  DatePickerTriggerBaseProps,
  "mode" | "handle"
>

/** Trigger button opening `<SysthemeDateRangePickerContent>`. */
export function SysthemeDateRangePickerTrigger({
  ...props
}: SysthemeDateRangePickerTriggerProps) {
  return <DatePickerTriggerBase mode="range" {...props} />
}

/** Props for `<SysthemeDateRangePickerValue>`. */
export type SysthemeDateRangePickerValueProps = DatePickerValueSharedProps<
  DateRange | undefined,
  DateRange
>

/** Formatted readout of the committed date range inside `<SysthemeDateRangePickerTrigger>`. */
export function SysthemeDateRangePickerValue(
  props: SysthemeDateRangePickerValueProps,
) {
  return (
    <DatePickerValueBase<"range", DateRange>
      mode="range"
      dataSlot="date-range-picker-value"
      hasValue={hasDateRangeValue}
      defaultFormat={formatDateRangeValue}
      {...props}
    />
  )
}

/** Props for `<SysthemeDateRangePickerContent>`. */
export interface SysthemeDateRangePickerContentProps extends SysthemePopoverContentProps {
  readonly frameClassName?: string | undefined
}

/** Adaptive overlay container rendering the range calendar on `"popover"`, **Drawer**, or opt-in **Sheet**. */
export function SysthemeDateRangePickerContent({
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
}: SysthemeDateRangePickerContentProps) {
  useDatePickerBaseMeta("range")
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

/** Props for `<SysthemeDateRangePickerHeader>`. */
export type SysthemeDateRangePickerHeaderProps = SysthemePopoverHeaderProps

/** Header region for `<SysthemeDateRangePickerTitle>` and `<SysthemeDateRangePickerDescription>`. */
export function SysthemeDateRangePickerHeader({
  className,
  ...props
}: SysthemeDateRangePickerHeaderProps) {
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

/** Props for `<SysthemeDateRangePickerTitle>`. */
export type SysthemeDateRangePickerTitleProps = SysthemePopoverTitleProps

/** Accessible title for the date-range picker overlay. */
export function SysthemeDateRangePickerTitle(
  props: SysthemeDateRangePickerTitleProps,
) {
  useDatePickerBaseMeta("range")
  const { family } = usePickerShellChrome()
  return (
    <SysthemePopoverTitle
      {...getPickerShellPartProps(family, "title")}
      {...props}
    />
  )
}

/** Props for `<SysthemeDateRangePickerDescription>`. */
export type SysthemeDateRangePickerDescriptionProps =
  SysthemePopoverDescriptionProps

/** Accessible description for the date-range picker overlay. */
export function SysthemeDateRangePickerDescription({
  id,
  render,
  ref,
  ...props
}: SysthemeDateRangePickerDescriptionProps) {
  useDatePickerBaseMeta("range")
  const { family } = usePickerShellChrome()
  const {
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLParagraphElement,
    SysthemeDateRangePickerDescriptionProps["render"]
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

/** Props for `<SysthemeDateRangePickerClose>`. */
export type SysthemeDateRangePickerCloseProps = SysthemePopoverCloseProps

/** Overlay close button for `<SysthemeDateRangePickerContent>`. */
export function SysthemeDateRangePickerClose(
  props: SysthemeDateRangePickerCloseProps,
) {
  useDatePickerBaseMeta("range")
  const { family } = usePickerShellChrome()
  return (
    <SysthemePopoverClose
      {...getPickerShellPartProps(family, "close")}
      {...props}
    />
  )
}

/** Props for `<SysthemeDateRangePickerPresets>`. */
export type SysthemeDateRangePickerPresetsProps = DatePickerPresetsBaseProps
/** Container grouping `<SysthemeDateRangePickerPreset>` shortcuts. */
export const SysthemeDateRangePickerPresets = DatePickerPresetsBase

/** Props for `<SysthemeDateRangePickerPreset>`. */
export type SysthemeDateRangePickerPresetProps =
  DatePickerPresetBaseProps<DateRange>

/** Quick-select date-range preset button (e.g. Last 7 days). */
export function SysthemeDateRangePickerPreset({
  ...props
}: SysthemeDateRangePickerPresetProps) {
  return <DatePickerPresetBase<"range"> mode="range" {...props} />
}

/** Props for `<SysthemeDateRangePickerCalendar>`. */
export type SysthemeDateRangePickerCalendarProps =
  DatePickerCalendarBaseProps & {
    /** Disallows selecting ranges that span disabled dates. */
    readonly excludeDisabled?: PropsRange["excludeDisabled"]
    /** Resets the active range when clicking inside an existing selection. Defaults to `true`. */
    readonly resetOnSelect?: PropsRange["resetOnSelect"]
    /** Minimum number of nights/days required for a valid range. */
    readonly min?: PropsRange["min"]
    /** Maximum number of nights/days permitted for a valid range. */
    readonly max?: PropsRange["max"]
  }

/** Multi-month range calendar grid bound to `<SysthemeDateRangePicker>`. */
export function SysthemeDateRangePickerCalendar({
  excludeDisabled,
  resetOnSelect = true,
  min,
  max,
  ...props
}: SysthemeDateRangePickerCalendarProps) {
  const meta = useDatePickerBaseMeta("range")
  const actions = useDatePickerBaseActions("range")
  const selectedValue = useDatePickerSelectionValue("range")

  const fromEpochMs = isValidDate(selectedValue?.from)
    ? selectedValue.from.getTime()
    : undefined
  const toEpochMs = isValidDate(selectedValue?.to)
    ? selectedValue.to.getTime()
    : undefined

  const selection = useMemo<DatePickerCalendarSelectionProps>(
    () => ({
      mode: "range",
      required: meta.required,
      selected:
        fromEpochMs !== undefined || toEpochMs !== undefined
          ? {
              from:
                fromEpochMs !== undefined ? new Date(fromEpochMs) : undefined,
              to: toEpochMs !== undefined ? new Date(toEpochMs) : undefined,
            }
          : undefined,
      onSelect: actions.select,
      excludeDisabled,
      resetOnSelect,
      min,
      max,
    }),
    [
      actions.select,
      excludeDisabled,
      fromEpochMs,
      max,
      meta.required,
      min,
      resetOnSelect,
      toEpochMs,
    ],
  )

  return <DatePickerCalendarAdapter {...props} selection={selection} />
}

/** Props for `<SysthemeDateRangePickerFooter>`. */
export type SysthemeDateRangePickerFooterProps = DatePickerFooterBaseProps
/** Footer container for commit, **Clear**, **Reset**, and cancel actions. */
export const SysthemeDateRangePickerFooter = DatePickerFooterBase

/** Props for `<SysthemeDateRangePickerApply>`. */
export type SysthemeDateRangePickerApplyProps = DatePickerActionBaseProps
/** Confirms the active **Staged Draft** and closes the overlay. */
export const SysthemeDateRangePickerApply = DatePickerApplyBase

/** Props for `<SysthemeDateRangePickerClear>`. */
export type SysthemeDateRangePickerClearProps = DatePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const SysthemeDateRangePickerClear = DatePickerClearBase

/** Props for `<SysthemeDateRangePickerReset>`. */
export type SysthemeDateRangePickerResetProps = DatePickerActionBaseProps
/** Restores `resetValue ?? defaultValue ?? empty` (**Reset**) without closing the overlay. */
export const SysthemeDateRangePickerReset = DatePickerResetBase

/** Props for `<SysthemeDateRangePickerCancel>`. */
export type SysthemeDateRangePickerCancelProps = DatePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const SysthemeDateRangePickerCancel = DatePickerCancelBase
