"use client"

import {
  memo,
  useCallback,
  useMemo,
  useRef,
  type ComponentProps,
  type ComponentType,
  type ReactNode,
  type Ref,
} from "react"
import type { DateRange } from "react-day-picker"
import { cn } from "cn"

import {
  CalendarAdapter,
  type CalendarAdapterProps,
  type CalendarAdapterSelectionProps,
  type DatePickerCalendarBaseProps,
} from "@/components/ui/calendar-adapter"
import {
  projectCivilDate,
  projectCivilDateRange,
  toWallYearMonth,
  useDatePickerBase,
  useDatePickerBaseActions,
  useDatePickerBaseMeta,
  useDatePickerCalendarState,
  useDatePickerSurface,
} from "@/components/ui/date-picker-base-core"
import {
  PickerApply,
  PickerCancel,
  PickerClear,
  PickerFooter,
  PickerPreset,
  PickerPresets,
  PickerReset,
  PickerShellClose,
  PickerShellContent,
  PickerShellDescription,
  PickerShellHeader,
  PickerShellTitle,
  PickerShellTrigger,
  PickerValue,
  isAriaInvalidActive,
  resolveTriggerAriaRequired,
  usePickerShellChrome,
  type PickerActionProps,
  type PickerFooterProps,
  type PickerPresetProps,
  type PickerPresetsLayout,
  type PickerPresetsPopoverPlacement,
  type PickerShellCloseProps,
  type PickerShellContentProps,
  type PickerShellDescriptionProps,
  type PickerShellHeaderProps,
  type PickerShellTitleProps,
  type PickerShellTriggerProps,
} from "@/components/ui/picker-shell"
import { useSelectionCommitContext } from "@/components/ui/selection-commit"
import {
  getTodayInTimeZone,
  resolveCivilDateInTimeZone,
  startOfMonthInTimeZone,
  type DatePickerFormatOptions,
} from "@/lib/calendar-date-helpers"
import {
  isPresetResolver,
  resolveNumberOfMonths,
  type DatePickerMode,
  type DatePickerModeValueMap,
  type DatePickerSurface,
} from "@/lib/date-picker-helpers"
import { isValidDate, normalizeTimeZone } from "@systheme/time/dst"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"

/** Shared trigger props for date pickers. */
export interface DatePickerTriggerBaseProps extends PickerShellTriggerProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerTriggerBase({
  mode,
  disabled: disabledProp,
  "aria-invalid": ariaInvalidProp,
  "aria-required": ariaRequiredProp,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  ref,
  ...props
}: DatePickerTriggerBaseProps) {
  const meta = useDatePickerBaseMeta(mode)
  const { family } = usePickerShellChrome()
  const TriggerComponent = family?.triggerAdapter ?? PickerShellTrigger
  const { registerTriggerElement } = meta
  const cleanupRef = useRef<(() => void) | null>(null)
  const registerTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      cleanupRef.current?.()
      cleanupRef.current = null
      if (node !== null) {
        cleanupRef.current = registerTriggerElement(node)
      }
      return () => {
        cleanupRef.current?.()
        cleanupRef.current = null
      }
    },
    [registerTriggerElement],
  )
  const mergedRef = useMergedRefs(registerTriggerRef, ref)
  const resolvedAriaInvalid = ariaInvalidProp ?? meta.ariaInvalidProp
  const resolvedAriaRequired = resolveTriggerAriaRequired(
    meta.required,
    props.role,
    ariaRequiredProp,
  )
  const resolvedAriaLabel = ariaLabelProp ?? meta.ariaLabel
  const resolvedAriaLabelledBy = ariaLabelledByProp ?? meta.ariaLabelledBy
  const resolvedAriaDescribedBy = ariaDescribedByProp ?? meta.ariaDescribedBy

  return (
    <TriggerComponent
      ref={mergedRef}
      {...{
        [`data-date-${meta.mode === "range" ? "range-" : ""}picker-trigger`]:
          "",
      }}
      disabled={meta.disabled ? true : disabledProp}
      data-readonly={meta.readOnly ? "" : undefined}
      data-required={meta.required ? "" : undefined}
      aria-required={resolvedAriaRequired}
      data-invalid={isAriaInvalidActive(resolvedAriaInvalid) ? "" : undefined}
      aria-invalid={resolvedAriaInvalid}
      {...(resolvedAriaLabel !== undefined
        ? { "aria-label": resolvedAriaLabel }
        : {})}
      {...(resolvedAriaLabelledBy !== undefined
        ? { "aria-labelledby": resolvedAriaLabelledBy }
        : {})}
      {...(resolvedAriaDescribedBy !== undefined
        ? { "aria-describedby": resolvedAriaDescribedBy }
        : {})}
      {...props}
    />
  )
}

/** Shared value-readout props for `<SysthemeDatePickerValue>` and `<SysthemeDateRangePickerValue>`. */
export interface DatePickerValueSharedProps<
  TValue,
  TFormatted = NonNullable<TValue>,
> extends Omit<ComponentProps<"span">, "children"> {
  /** Placeholder rendered when no committed date is selected. */
  readonly placeholder?: ReactNode | undefined
  /** Custom formatter receiving the non-null committed date or range. */
  readonly format?: ((value: TFormatted) => ReactNode) | undefined
  /** `Intl.DateTimeFormatOptions` forwarded to the default date formatter. */
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined
  /** Static override or render callback receiving the current committed value. */
  readonly children?: ReactNode | ((value: TValue) => ReactNode) | undefined
}

export interface DatePickerValueBaseProps<
  TMode extends DatePickerMode,
  TFormatted = NonNullable<DatePickerModeValueMap[TMode]>,
> extends DatePickerValueSharedProps<
  DatePickerModeValueMap[TMode],
  TFormatted
> {
  readonly mode: TMode
  readonly dataSlot: string
  readonly hasValue: (
    value: DatePickerModeValueMap[TMode],
  ) => value is TFormatted & DatePickerModeValueMap[TMode]
  readonly defaultFormat: (
    value: TFormatted,
    options: DatePickerFormatOptions,
  ) => string
}

export function DatePickerValueBase<
  TMode extends DatePickerMode,
  TFormatted = NonNullable<DatePickerModeValueMap[TMode]>,
>({
  mode,
  dataSlot,
  hasValue,
  defaultFormat,
  placeholder,
  format,
  formatOptions,
  className,
  children,
  ...props
}: DatePickerValueBaseProps<TMode, TFormatted>) {
  const { state } = useDatePickerBase(mode)

  const formatDefault = useCallback(
    (value: TFormatted) =>
      defaultFormat(value, {
        locale: state.locale,
        timeZone: state.timeZone,
        formatOptions,
      }),
    [defaultFormat, formatOptions, state.locale, state.timeZone],
  )

  return (
    <PickerValue<DatePickerModeValueMap[TMode], TFormatted>
      dataSlot={dataSlot}
      open={state.open}
      placeholder={placeholder}
      hasValue={hasValue}
      format={format}
      defaultFormat={formatDefault}
      className={className}
      {...props}
    >
      {children}
    </PickerValue>
  )
}

export interface DatePickerContentBaseProps extends PickerShellContentProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerContentBase({
  mode,
  ...props
}: DatePickerContentBaseProps) {
  useDatePickerBaseMeta(mode)
  return <PickerShellContent {...props} />
}

export type DatePickerHeaderBaseProps = Omit<PickerShellHeaderProps, "dataSlot">

export function DatePickerHeaderBase(props: DatePickerHeaderBaseProps) {
  useDatePickerBaseMeta()
  return <PickerShellHeader {...props} />
}

export interface DatePickerTitleBaseProps extends Omit<
  PickerShellTitleProps,
  "dataSlot"
> {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerTitleBase({
  mode,
  ...props
}: DatePickerTitleBaseProps) {
  useDatePickerBaseMeta(mode)
  return <PickerShellTitle {...props} />
}

export interface DatePickerDescriptionBaseProps extends Omit<
  PickerShellDescriptionProps,
  "dataSlot"
> {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerDescriptionBase({
  mode,
  ...props
}: DatePickerDescriptionBaseProps) {
  useDatePickerBaseMeta(mode)
  return <PickerShellDescription {...props} />
}

export interface DatePickerCloseBaseProps extends PickerShellCloseProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerCloseBase({
  mode,
  ...props
}: DatePickerCloseBaseProps) {
  useDatePickerBaseMeta(mode)
  return <PickerShellClose {...props} />
}

/** Shared presets container props for date pickers. */
export interface DatePickerPresetsBaseProps extends ComponentProps<"div"> {
  /** Presets layout (`"auto"`, `"side"`, `"bottom"`, `"rail"`, or `"wrap"`). Defaults to `"auto"`. */
  readonly layout?: PickerPresetsLayout | undefined
  /** Placement of presets on the `"popover"` **Native Surface** when `layout="auto"` (`"side"` or `"bottom"`). Defaults to `"side"`. */
  readonly popoverPlacement?: PickerPresetsPopoverPlacement | undefined
}

export function DatePickerPresetsBase(props: DatePickerPresetsBaseProps) {
  useDatePickerBaseMeta()
  return <PickerPresets {...props} />
}

/** Shared preset button props accepting a static date/range or `(today) => value` resolver. */
export interface DatePickerPresetBaseProps<TValue> extends Omit<
  PickerPresetProps<TValue>,
  | "dataSlot"
  | "value"
  | "resolveOnSelect"
  | "isActive"
  | "selectOptions"
  | "onSelectPreset"
> {
  /** Static date/range value or lazy resolver invoked with the configured `today` date. */
  readonly value: TValue | ((today: Date) => TValue)
}

export interface DatePickerModePresetBaseProps<
  TMode extends DatePickerMode,
> extends DatePickerPresetBaseProps<
  NonNullable<DatePickerModeValueMap[TMode]>
> {
  readonly mode: TMode
}

export function DatePickerPresetBase<TMode extends DatePickerMode>({
  mode,
  value,
  variant,
  size,
  disabled: disabledProp,
  onClick,
  className,
  ...props
}: DatePickerModePresetBaseProps<TMode>) {
  type TValue = DatePickerModeValueMap[TMode]

  const { state, actions, meta } = useDatePickerBase(mode)
  const commit = useSelectionCommitContext<TValue>()

  const resolvedPresetValue = isPresetResolver(value)
    ? value(state.resolvedToday)
    : value
  const isActive = meta.isValueEqual(resolvedPresetValue, commit.state.value)

  return (
    <PickerPreset<TValue>
      isActive={isActive}
      disabled={state.disabled || state.readOnly ? true : disabledProp}
      onSelectPreset={() => {
        actions.applyPreset(value)
      }}
      variant={variant}
      size={size}
      onClick={onClick}
      className={className}
      {...props}
    />
  )
}

export type DatePickerCalendarSelectionProps = CalendarAdapterSelectionProps

export interface DatePickerCalendarAdapterProps extends DatePickerCalendarBaseProps {
  readonly selection: DatePickerCalendarSelectionProps
  readonly wrapperRef?: Ref<HTMLDivElement> | undefined
}

type DatePickerCalendarSurfaceFrameProps = Omit<
  CalendarAdapterProps,
  "adapted" | "numberOfMonths"
> & {
  readonly wrapperRef: Ref<HTMLDivElement>
  readonly scrollBodyAdapter: ComponentType<ComponentProps<"div">> | undefined
  readonly numberOfMonthsProp: DatePickerCalendarBaseProps["numberOfMonths"]
  readonly defaultNumberOfMonths:
    number | Readonly<Record<DatePickerSurface, number>>
  readonly syncNumberOfMonths: (months: number | undefined) => void
}

function DatePickerCalendarSurfaceFrame({
  wrapperRef,
  scrollBodyAdapter,
  numberOfMonthsProp,
  defaultNumberOfMonths,
  syncNumberOfMonths,
  ...calendarProps
}: DatePickerCalendarSurfaceFrameProps) {
  const surface = useDatePickerSurface()
  const isAdapted = surface !== "popover"
  const resolvedMonths = resolveNumberOfMonths(
    numberOfMonthsProp,
    surface,
    defaultNumberOfMonths,
  )

  useIsomorphicLayoutEffect(() => {
    syncNumberOfMonths(resolvedMonths)
    return () => {
      syncNumberOfMonths(undefined)
    }
  }, [resolvedMonths, syncNumberOfMonths])

  if (scrollBodyAdapter !== undefined) {
    const ScrollBody = scrollBodyAdapter
    return (
      <ScrollBody
        ref={wrapperRef}
        data-slot="date-picker-calendar"
        data-surface={surface}
        className={cn(isAdapted ? "px-2 py-2" : "order-1")}
      >
        <CalendarAdapter
          {...calendarProps}
          adapted={isAdapted}
          numberOfMonths={resolvedMonths}
        />
      </ScrollBody>
    )
  }

  return (
    <div
      ref={wrapperRef}
      data-slot="date-picker-calendar"
      data-surface={surface}
      className={cn(isAdapted ? "px-2 py-2" : "order-1")}
    >
      <CalendarAdapter
        {...calendarProps}
        adapted={isAdapted}
        numberOfMonths={resolvedMonths}
      />
    </div>
  )
}

/**
 * DatePickerBase-aware wrapper around props-driven `CalendarAdapter` that
 * resolves `numberOfMonths` per Surface, syncs it back for preset alignment,
 * and mounts `CalendarAdapter` inside `ResponsivePickerScrollBody` without
 * subscribing to volatile `open` or `surface` state.
 */
export const DatePickerCalendarAdapter = memo(
  function DatePickerCalendarAdapter({
    selection,
    numberOfMonths: numberOfMonthsProp,
    month: monthProp,
    onMonthChange: onMonthChangeProp,
    locale: localeProp,
    timeZone: timeZoneProp,
    today: todayProp,
    disabled: disabledProp,
    ref,
    wrapperRef,
    ...props
  }: DatePickerCalendarAdapterProps) {
    const calendarState = useDatePickerCalendarState()
    const actions = useDatePickerBaseActions()
    const meta = useDatePickerBaseMeta()

    const resolvedLocale = localeProp ?? calendarState.calendarLocale
    const rootTimeZone = calendarState.timeZone
    const resolvedTimeZone = normalizeTimeZone(timeZoneProp ?? rootTimeZone)
    const hasTimeZoneOverride = resolvedTimeZone !== rootTimeZone
    const resolvedDisabled = calendarState.disabled ? true : disabledProp

    const { setMonth, syncNumberOfMonths } = actions
    const mergedWrapperRef = useMergedRefs(wrapperRef, ref)

    const handleMonthChange = useCallback(
      (nextMonth: Date) => {
        setMonth(nextMonth, resolvedTimeZone)
        onMonthChangeProp?.(nextMonth)
      },
      [onMonthChangeProp, resolvedTimeZone, setMonth],
    )

    const effectiveTodayInput = todayProp ?? calendarState.today
    const effectiveTodayInputEpochMs = isValidDate(effectiveTodayInput)
      ? effectiveTodayInput.getTime()
      : undefined
    const stableToday = useMemo(
      () =>
        effectiveTodayInputEpochMs !== undefined
          ? new Date(effectiveTodayInputEpochMs)
          : undefined,
      [effectiveTodayInputEpochMs],
    )

    const hasTodayOverride =
      todayProp !== undefined || timeZoneProp !== undefined
    const effectiveResolvedToday = useMemo(() => {
      if (!hasTodayOverride) {
        return calendarState.resolvedToday
      }
      return getTodayInTimeZone(resolvedTimeZone, stableToday)
    }, [
      calendarState.resolvedToday,
      hasTodayOverride,
      resolvedTimeZone,
      stableToday,
    ])

    const monthPropEpochMs = isValidDate(monthProp)
      ? monthProp.getTime()
      : undefined
    const effectiveMonth = useMemo(() => {
      if (monthPropEpochMs !== undefined) {
        return (
          startOfMonthInTimeZone(
            new Date(monthPropEpochMs),
            resolvedTimeZone,
          ) ?? calendarState.month
        )
      }
      if (hasTimeZoneOverride) {
        const wallMonth = toWallYearMonth(calendarState.month, rootTimeZone)
        if (wallMonth !== undefined) {
          return resolveCivilDateInTimeZone(
            wallMonth.year,
            wallMonth.month,
            1,
            resolvedTimeZone,
          )
        }
      }
      return calendarState.month
    }, [
      calendarState.month,
      hasTimeZoneOverride,
      monthPropEpochMs,
      resolvedTimeZone,
      rootTimeZone,
    ])

    const adaptedSelection = useMemo<DatePickerCalendarSelectionProps>(() => {
      if (!hasTimeZoneOverride) {
        return selection
      }
      if (selection.mode === "single") {
        return {
          ...selection,
          selected: projectCivilDate(
            selection.selected,
            rootTimeZone,
            resolvedTimeZone,
          ),
          onSelect: (next: Date | undefined) => {
            selection.onSelect(
              projectCivilDate(next, resolvedTimeZone, rootTimeZone),
            )
          },
        }
      }
      return {
        ...selection,
        selected: projectCivilDateRange(
          selection.selected,
          rootTimeZone,
          resolvedTimeZone,
        ),
        onSelect: (next: DateRange | undefined) => {
          selection.onSelect(
            projectCivilDateRange(next, resolvedTimeZone, rootTimeZone),
          )
        },
      }
    }, [hasTimeZoneOverride, resolvedTimeZone, rootTimeZone, selection])

    return (
      <DatePickerCalendarSurfaceFrame
        {...props}
        wrapperRef={mergedWrapperRef}
        scrollBodyAdapter={meta.scrollBodyAdapter}
        numberOfMonthsProp={numberOfMonthsProp}
        defaultNumberOfMonths={meta.defaultNumberOfMonths}
        syncNumberOfMonths={syncNumberOfMonths}
        disabled={resolvedDisabled}
        selection={adaptedSelection}
        month={effectiveMonth}
        onMonthChange={handleMonthChange}
        locale={resolvedLocale}
        timeZone={resolvedTimeZone}
        today={stableToday}
        resolvedToday={effectiveResolvedToday}
      />
    )
  },
)

export type DatePickerFooterBaseProps = PickerFooterProps
export type DatePickerActionBaseProps = PickerActionProps

export const DatePickerApplyBase = PickerApply
export const DatePickerClearBase = PickerClear
export const DatePickerResetBase = PickerReset
export const DatePickerCancelBase = PickerCancel
export const DatePickerFooterBase = PickerFooter
