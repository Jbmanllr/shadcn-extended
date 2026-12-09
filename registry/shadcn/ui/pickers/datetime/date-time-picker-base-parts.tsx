"use client"

import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentType,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { cn } from "cn"
import type { Matcher } from "react-day-picker"

import {
  CalendarAdapter,
  type CalendarAdapterSelectionProps,
  type DatePickerCalendarBaseProps,
} from "@/components/ui/calendar-adapter"
import {
  DateTimePickerContainerContext,
  useDateTimePickerActions,
  useDateTimePickerCommitted,
  useDateTimePickerConfig,
  useDateTimePickerContainer,
  useDateTimePickerDisplay,
  useDateTimePickerPartial,
  useDateTimePickerSelectedDay,
  useStabilizedMatcher,
} from "@/components/ui/date-time-picker-base-content"
import {
  createNoonAnchorForYmd,
  readCurrentDateInstant,
  toDateTimeWallYearMonth,
  warnExternalTimeInputOnce,
  type DateTimeDraft,
} from "@/components/ui/date-time-picker-base-core"
import {
  buildDateTimeDayGrid,
  isDateTimeAllowedForConfig,
  stepDateTimeWallTime,
} from "@/components/ui/date-time-picker-base-transitions"
import {
  PickerApply,
  PickerCancel,
  PickerClear,
  PickerFooter,
  PickerNow,
  PickerPreset,
  PickerPresets,
  PickerReset,
  PickerShellClose,
  PickerShellContent,
  PickerShellDescription,
  PickerShellHeader,
  PickerShellPanel,
  PickerShellTitle,
  PickerTriggerButton,
  PickerValue,
  type PickerActionProps,
  mergePickerStateClassName,
  type PickerFooterProps,
  type PickerNowProps,
  type PickerPresetProps,
  type PickerPresetsProps,
  type PickerShellCloseProps,
  type PickerShellContentProps,
  type PickerShellDescriptionProps,
  type PickerShellHeaderProps,
  type PickerShellPanelProps,
  type PickerShellTitleProps,
  type PickerShellTriggerProps,
  type PickerValueProps,
} from "@/components/ui/picker-shell"
import { areDatesEqual } from "@/components/ui/selection-commit"
import {
  TimePickerColumnBase,
  TimePickerColumnsBase,
  TimePickerConfigContext,
  TimePickerContainerContext,
  TimePickerInputBase,
  TimePickerListBase,
  TimePickerSlotBase,
  TimePickerSlotsBase,
  useTimePickerConfig,
  useTimePickerDisplay,
  type TimePickerColumnBaseProps,
  type TimePickerColumnsBaseProps,
  type TimePickerInputBaseProps,
  type TimePickerListBaseProps,
  type TimePickerSlotBaseProps,
  type TimePickerSlotsBaseProps,
} from "@/components/ui/time-picker-base"
import {
  getTodayInTimeZone,
  resolveCivilDateInTimeZone,
  startOfMonthInTimeZone,
} from "@/lib/calendar-date-helpers"
import {
  getWallDateTimeParts,
  isValidDate,
  normalizeTimeZone,
  type WallDateParts,
} from "@systheme/time/dst"
import { formatTimeValue } from "@systheme/time/format"
import { firstEnabledTime, resolveTypedTime } from "@systheme/time/grid"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { NOOP, normalizeSurfaceKind } from "@/lib/runtime-primitives"

const subscribeNoop = () => NOOP
const returnFalse = () => false

function hasDateValue(value: Date | undefined): value is Date {
  return isValidDate(value)
}

// ---------------------------------------------------------------------------
// Overlay Shell & Inline Panel Parts
// ---------------------------------------------------------------------------

export type DateTimePickerTriggerBaseProps = PickerShellTriggerProps

export function DateTimePickerTriggerBase({
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  ...props
}: DateTimePickerTriggerBaseProps) {
  const config = useDateTimePickerConfig()
  const isPartial = useDateTimePickerPartial()
  const resolvedAriaLabel = ariaLabelProp ?? config.ariaLabel
  const resolvedAriaLabelledBy = ariaLabelledByProp ?? config.ariaLabelledBy
  const resolvedAriaDescribedBy = ariaDescribedByProp ?? config.ariaDescribedBy

  return (
    <PickerTriggerButton
      required={config.required}
      data-incomplete={isPartial ? "" : undefined}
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

/** Shared value-readout props displaying the committed date-time instant. */
export interface DateTimePickerValueBaseProps extends Omit<
  PickerValueProps<Date | undefined, Date>,
  "dataSlot" | "value" | "open" | "hasValue" | "defaultFormat"
> {
  /** `Intl.DateTimeFormatOptions` overriding the root date-time display format. */
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined
}

export function DateTimePickerValueBase({
  formatOptions,
  className,
  ...props
}: DateTimePickerValueBaseProps) {
  const config = useDateTimePickerConfig()
  const { committedValue, open } = useDateTimePickerCommitted()

  const defaultFormat = useCallback(
    (date: Date) => config.format(date, formatOptions),
    [config, formatOptions],
  )

  return (
    <PickerValue<Date | undefined, Date>
      dataSlot="date-time-picker-value"
      value={committedValue}
      open={open}
      hasValue={hasDateValue}
      defaultFormat={defaultFormat}
      className={cn("tabular-nums", className)}
      {...props}
    />
  )
}

export type DateTimePickerContentBaseProps = PickerShellContentProps

export function DateTimePickerContentBase({
  className,
  children,
  ...props
}: DateTimePickerContentBaseProps) {
  useDateTimePickerConfig()
  const isPartial = useDateTimePickerPartial()

  return (
    <PickerShellContent
      data-incomplete={isPartial ? "" : undefined}
      // overflow-y-auto: viewport-capped Popover scrolls on narrow/short screens while inner Calendar, Time views, Header, and Footer own horizontal/vertical padding.
      // eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity across PickerShellContent
      className={mergePickerStateClassName(
        "max-h-[calc(100dvh-1rem)] max-w-[calc(100vw-1rem)] overflow-auto has-[>[data-presets-layout=side]]:grid has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
        className,
      )}
      {...props}
    >
      <DateTimePickerContainerContext value="overlay">
        <TimePickerContainerContext value="overlay">
          {children}
        </TimePickerContainerContext>
      </DateTimePickerContainerContext>
    </PickerShellContent>
  )
}

export type DateTimePickerPanelBaseProps = Omit<
  PickerShellPanelProps,
  "dataSlot"
>

export function DateTimePickerPanelBase({
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  className,
  children,
  ...props
}: DateTimePickerPanelBaseProps) {
  const config = useDateTimePickerConfig()
  const isPartial = useDateTimePickerPartial()
  const timeConfig = useTimePickerConfig()

  // Inline Panel always passes `{ close: false }` across every interactive view.
  const inlineTimeConfig = useMemo(
    () =>
      timeConfig.closeOnSelect
        ? { ...timeConfig, closeOnSelect: false }
        : timeConfig,
    [timeConfig],
  )

  const needsRootAriaLabelGuard =
    ariaLabelProp === undefined && config.ariaLabel !== undefined
  const hasTrigger = useSyncExternalStore(
    needsRootAriaLabelGuard ? config.hasTriggerStore.subscribe : subscribeNoop,
    needsRootAriaLabelGuard ? config.hasTriggerStore.getSnapshot : returnFalse,
    returnFalse,
  )

  const resolvedAriaLabel =
    ariaLabelProp ?? (hasTrigger ? undefined : config.ariaLabel)
  const resolvedAriaLabelledBy = ariaLabelledByProp ?? config.ariaLabelledBy
  const resolvedAriaDescribedBy = ariaDescribedByProp ?? config.ariaDescribedBy

  return (
    <PickerShellPanel
      data-incomplete={isPartial ? "" : undefined}
      {...(resolvedAriaLabel !== undefined
        ? { "aria-label": resolvedAriaLabel }
        : {})}
      {...(resolvedAriaLabelledBy !== undefined
        ? { "aria-labelledby": resolvedAriaLabelledBy }
        : {})}
      {...(resolvedAriaDescribedBy !== undefined
        ? { "aria-describedby": resolvedAriaDescribedBy }
        : {})}
      className={cn(
        "has-[>[data-presets-layout=side]]:grid has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
        className,
      )}
      {...props}
    >
      <DateTimePickerContainerContext value="inline">
        <TimePickerConfigContext value={inlineTimeConfig}>
          <TimePickerContainerContext value="inline">
            {children}
          </TimePickerContainerContext>
        </TimePickerConfigContext>
      </DateTimePickerContainerContext>
    </PickerShellPanel>
  )
}

export type DateTimePickerHeaderBaseProps = Omit<
  PickerShellHeaderProps,
  "dataSlot"
>
export const DateTimePickerHeaderBase: ComponentType<DateTimePickerHeaderBaseProps> =
  PickerShellHeader

export type DateTimePickerTitleBaseProps = Omit<
  PickerShellTitleProps,
  "dataSlot"
>
export const DateTimePickerTitleBase: ComponentType<DateTimePickerTitleBaseProps> =
  PickerShellTitle

export type DateTimePickerDescriptionBaseProps = Omit<
  PickerShellDescriptionProps,
  "dataSlot"
>
export const DateTimePickerDescriptionBase: ComponentType<DateTimePickerDescriptionBaseProps> =
  PickerShellDescription

export type DateTimePickerCloseBaseProps = PickerShellCloseProps
export const DateTimePickerCloseBase = PickerShellClose

// ---------------------------------------------------------------------------
// Calendar Adapter Part (`required={true}` internally)
// ---------------------------------------------------------------------------

/** Shared calendar grid props for date-time pickers (`required={true}` internally). */
export type DateTimePickerCalendarBaseProps = Omit<
  DatePickerCalendarBaseProps,
  "numberOfMonths"
> & {
  /** Number of visible calendar months. Defaults to `1`. */
  readonly numberOfMonths?: number | undefined
}

export function DateTimePickerCalendarBase({
  disabled: disabledProp,
  locale: localeProp,
  timeZone: timeZoneProp,
  month: monthProp,
  onMonthChange: onMonthChangeProp,
  today: todayProp,
  numberOfMonths = 1,
  ...props
}: DateTimePickerCalendarBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const committed = useDateTimePickerCommitted()
  const selectedYmd = useDateTimePickerSelectedDay()
  const container = useDateTimePickerContainer()
  const calendarId = useId()

  const stabilizedDisabledProp = useStabilizedMatcher(disabledProp)
  const hasRegisteredDisabledRef = useRef(false)

  useIsomorphicLayoutEffect(() => {
    if (stabilizedDisabledProp === undefined) {
      if (hasRegisteredDisabledRef.current) {
        hasRegisteredDisabledRef.current = false
        actions.setCalendarDisabled(calendarId, undefined)
      }
      return
    }
    hasRegisteredDisabledRef.current = true
    actions.setCalendarDisabled(calendarId, stabilizedDisabledProp)
  }, [actions, calendarId, stabilizedDisabledProp])

  useIsomorphicLayoutEffect(
    () => () => {
      if (hasRegisteredDisabledRef.current) {
        hasRegisteredDisabledRef.current = false
        actions.unregisterCalendarDisabled(calendarId)
      }
    },
    [actions, calendarId],
  )

  const resolvedTimeZone = normalizeTimeZone(timeZoneProp ?? config.timeZone)
  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"

  const selectedYmdYear = selectedYmd?.year
  const selectedYmdMonth = selectedYmd?.month
  const selectedYmdDay = selectedYmd?.day
  const selectedCalendarDate = useMemo<Date | undefined>(() => {
    if (
      selectedYmdYear !== undefined &&
      selectedYmdMonth !== undefined &&
      selectedYmdDay !== undefined
    ) {
      return createNoonAnchorForYmd(
        {
          year: selectedYmdYear,
          month: selectedYmdMonth,
          day: selectedYmdDay,
        },
        resolvedTimeZone,
      )
    }
    return undefined
  }, [resolvedTimeZone, selectedYmdDay, selectedYmdMonth, selectedYmdYear])

  const mergedDisabled = useMemo<Matcher | Matcher[] | undefined>(() => {
    if (config.disabled) {
      return true
    }
    const matchers: Matcher[] = []
    const isBoundaryDayDisabled = (ymd: WallDateParts): boolean => {
      const result = buildDateTimeDayGrid({
        ymd,
        timeZone: config.timeZone,
        granularity: config.granularity,
        hourStep: config.hourStep,
        minuteStep: config.minuteStep,
        secondStep: config.secondStep,
        minTime: config.minTime,
        maxTime: config.maxTime,
        minDateTime: config.minDateTime,
        maxDateTime: config.maxDateTime,
        isTimeDisabled: config.isTimeDisabled,
        disabledDates: undefined,
      })
      return result.dayFullyDisabled || firstEnabledTime(result.grid) === null
    }
    if (isValidDate(config.minDateTime)) {
      const minParts = getWallDateTimeParts(config.minDateTime, config.timeZone)
      if (minParts !== undefined) {
        const minYmd: WallDateParts = {
          year: minParts.year,
          month: minParts.month,
          day: minParts.day,
        }
        const minAnchor = createNoonAnchorForYmd(minYmd, resolvedTimeZone)
        if (minAnchor !== undefined) {
          matchers.push({ before: minAnchor })
          if (isBoundaryDayDisabled(minYmd)) {
            matchers.push(minAnchor)
          }
        }
      }
    }
    if (isValidDate(config.maxDateTime)) {
      const maxParts = getWallDateTimeParts(config.maxDateTime, config.timeZone)
      if (maxParts !== undefined) {
        const maxYmd: WallDateParts = {
          year: maxParts.year,
          month: maxParts.month,
          day: maxParts.day,
        }
        const maxAnchor = createNoonAnchorForYmd(maxYmd, resolvedTimeZone)
        if (maxAnchor !== undefined) {
          matchers.push({ after: maxAnchor })
          if (isBoundaryDayDisabled(maxYmd)) {
            matchers.push(maxAnchor)
          }
        }
      }
    }
    const pushMatcher = (entry: Matcher | Matcher[] | undefined) => {
      if (entry === undefined) {
        return
      }
      if (Array.isArray(entry)) {
        matchers.push(...entry)
      } else {
        matchers.push(entry)
      }
    }
    pushMatcher(config.rootDisabledDates)
    pushMatcher(stabilizedDisabledProp)
    return matchers.length === 0 ? undefined : matchers
  }, [
    config.disabled,
    config.granularity,
    config.hourStep,
    config.isTimeDisabled,
    config.maxDateTime,
    config.maxTime,
    config.minDateTime,
    config.minTime,
    config.minuteStep,
    config.rootDisabledDates,
    config.secondStep,
    config.timeZone,
    resolvedTimeZone,
    stabilizedDisabledProp,
  ])

  const handleSelect = useCallback(
    (next: Date | undefined) => {
      if (next !== undefined && resolvedTimeZone !== config.timeZone) {
        const parts = getWallDateTimeParts(next, resolvedTimeZone)
        if (parts !== undefined) {
          const translated = createNoonAnchorForYmd(
            { year: parts.year, month: parts.month, day: parts.day },
            config.timeZone,
          )
          actions.selectDate(translated ?? next, container)
          return
        }
      }
      actions.selectDate(next, container)
    },
    [actions, config.timeZone, container, resolvedTimeZone],
  )

  const handleMonthChange = useCallback(
    (nextMonth: Date) => {
      actions.setMonth(nextMonth, resolvedTimeZone)
      onMonthChangeProp?.(nextMonth)
    },
    [actions, onMonthChangeProp, resolvedTimeZone],
  )

  const effectiveTodayInput = todayProp ?? config.today
  const effectiveTodayEpochMs = isValidDate(effectiveTodayInput)
    ? effectiveTodayInput.getTime()
    : undefined
  const stableToday = useMemo(
    () =>
      effectiveTodayEpochMs !== undefined
        ? new Date(effectiveTodayEpochMs)
        : undefined,
    [effectiveTodayEpochMs],
  )

  const hasTodayOverride = todayProp !== undefined || timeZoneProp !== undefined
  const effectiveResolvedToday = useMemo(() => {
    if (!hasTodayOverride) {
      return config.resolvedToday
    }
    return getTodayInTimeZone(resolvedTimeZone, stableToday)
  }, [config.resolvedToday, hasTodayOverride, resolvedTimeZone, stableToday])

  const monthPropEpochMs = isValidDate(monthProp)
    ? monthProp.getTime()
    : undefined
  const effectiveMonth = useMemo(() => {
    if (monthPropEpochMs !== undefined) {
      return (
        startOfMonthInTimeZone(new Date(monthPropEpochMs), resolvedTimeZone) ??
        committed.month
      )
    }
    if (timeZoneProp !== undefined && resolvedTimeZone !== config.timeZone) {
      const wallMonth = toDateTimeWallYearMonth(
        committed.month,
        config.timeZone,
      )
      if (wallMonth !== undefined) {
        return resolveCivilDateInTimeZone(
          wallMonth.year,
          wallMonth.month,
          1,
          resolvedTimeZone,
        )
      }
    }
    return committed.month
  }, [
    committed.month,
    config.timeZone,
    monthPropEpochMs,
    resolvedTimeZone,
    timeZoneProp,
  ])

  const selection = useMemo<CalendarAdapterSelectionProps>(
    () => ({
      mode: "single",
      required: true,
      selected: selectedCalendarDate,
      onSelect: handleSelect,
    }),
    [handleSelect, selectedCalendarDate],
  )

  const resolvedLocale =
    localeProp ??
    (typeof config.locale === "object" ? config.locale : undefined)

  return (
    <CalendarAdapter
      {...props}
      adapted={isAdapted}
      numberOfMonths={numberOfMonths}
      month={effectiveMonth}
      onMonthChange={handleMonthChange}
      locale={resolvedLocale}
      timeZone={resolvedTimeZone}
      today={stableToday}
      resolvedToday={effectiveResolvedToday}
      disabled={mergedDisabled}
      selection={selection}
    />
  )
}

// ---------------------------------------------------------------------------
// Four Spec 1 Time Views under `Time*` Prefix
// ---------------------------------------------------------------------------

export type DateTimePickerTimeColumnsBaseProps = TimePickerColumnsBaseProps
export const DateTimePickerTimeColumnsBase = TimePickerColumnsBase

export type DateTimePickerTimeColumnBaseProps = TimePickerColumnBaseProps
export const DateTimePickerTimeColumnBase = TimePickerColumnBase

export type DateTimePickerTimeSlotsBaseProps = TimePickerSlotsBaseProps
export const DateTimePickerTimeSlotsBase = TimePickerSlotsBase

export type DateTimePickerTimeSlotBaseProps = TimePickerSlotBaseProps
export const DateTimePickerTimeSlotBase = TimePickerSlotBase

export type DateTimePickerTimeListBaseProps = TimePickerListBaseProps
export const DateTimePickerTimeListBase = TimePickerListBase

export type DateTimePickerTimeInputBaseProps = Omit<
  TimePickerInputBaseProps,
  "trigger"
>

/**
 * Contextual `TimeInput` strictly inside overlay `Content` or inline `Panel`
 * (no external `TimeInput` in v1). Registers its mounted `<input>` node so
 * Partial Selection `setCustomValidity` prioritizes the visible input over the
 * `sr-only` form proxy.
 */
export function DateTimePickerTimeInputBase({
  form: formProp,
  disabled: disabledProp,
  readOnly: readOnlyProp,
  onKeyDown,
  ref,
  ...props
}: DateTimePickerTimeInputBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const container = useDateTimePickerContainer()
  const selectedYmd = useDateTimePickerSelectedDay()
  const timeConfig = useTimePickerConfig()
  const timeDisplay = useTimePickerDisplay()

  const inputId = useId()
  const validityOwnerId = useSyncExternalStore(
    config.validityOwnershipStore.subscribe,
    config.validityOwnershipStore.getSnapshot,
    config.validityOwnershipStore.getServerSnapshot,
  )
  const canOwnInputValidity = validityOwnerId === inputId

  const resolvedForm =
    container !== "overlay" ? (formProp ?? timeConfig.form) : formProp
  const effectiveDisabled = disabledProp ?? config.disabled
  const effectiveReadOnly = readOnlyProp ?? config.readOnly

  useIsomorphicLayoutEffect(() => {
    if (container === "external") {
      return
    }
    actions.syncValidityOwnership()
  }, [actions, container, effectiveDisabled, effectiveReadOnly, resolvedForm])

  const bridgedTimeConfig = useMemo(
    () =>
      timeConfig.canOwnInputValidity === canOwnInputValidity
        ? timeConfig
        : { ...timeConfig, canOwnInputValidity },
    [canOwnInputValidity, timeConfig],
  )

  const registerInputRef = useCallback(
    (node: HTMLInputElement | null) => {
      return actions.registerVisibleTimeInput(inputId, node, container)
    },
    [actions, container, inputId],
  )
  const mergedRef = useMergedRefs(registerInputRef, ref)

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event)
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    ) {
      return
    }
    if (
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      (event.key === "ArrowUp" || event.key === "ArrowDown")
    ) {
      if (
        (disabledProp ?? config.disabled) ||
        (readOnlyProp ?? config.readOnly)
      ) {
        return
      }
      event.preventDefault()
      const rawText = event.currentTarget.value.trim()
      const typedBase =
        rawText.length > 0
          ? resolveTypedTime(rawText, {
              grid: timeConfig.grid,
              hourCycle: timeConfig.hourCycle,
              locale: timeConfig.locale,
              referenceTime: timeDisplay.displayParts,
            })
          : null
      const baseParts = typedBase ?? timeDisplay.displayParts
      const stepped = stepDateTimeWallTime(
        timeConfig.grid,
        baseParts,
        event.key === "ArrowUp" ? 1 : -1,
        {
          ymd: selectedYmd,
          timeZone: config.timeZone,
          disambiguation: config.dstDisambiguation,
          minDateTime: config.minDateTime,
          maxDateTime: config.maxDateTime,
        },
      )
      if (stepped !== null) {
        const nextCanonical = formatTimeValue(
          stepped,
          timeConfig.grid.granularity,
        )
        actions.selectTime(nextCanonical, { close: false, container })
      }
    }
  }

  if (container === "external") {
    warnExternalTimeInputOnce(config.componentName)
    return null
  }

  return (
    <TimePickerConfigContext value={bridgedTimeConfig}>
      <TimePickerInputBase
        ref={mergedRef}
        trigger={null}
        form={formProp}
        disabled={disabledProp}
        readOnly={readOnlyProp}
        onKeyDown={handleKeyDown}
        {...props}
      />
    </TimePickerConfigContext>
  )
}

// ---------------------------------------------------------------------------
// Pure Presets & Now
// ---------------------------------------------------------------------------

export type DateTimePickerPresetsBaseProps = Omit<
  PickerPresetsProps,
  "dataSlot"
>
export const DateTimePickerPresetsBase: ComponentType<DateTimePickerPresetsBaseProps> =
  PickerPresets

/** Context passed to `DateTimePickerPreset` `resolveOnSelect` callbacks. */
export interface DateTimePickerPresetResolveContext {
  readonly now: () => Date
  readonly todayParts: WallDateParts
  readonly timeZone: string | undefined
}

/** Shared preset button props accepting a static `Date` or `(context) => Date | undefined` resolver. */
export interface DateTimePickerPresetBaseProps extends Omit<
  PickerPresetProps<DateTimeDraft>,
  "dataSlot" | "value" | "resolveOnSelect" | "isActive" | "onSelectPreset"
> {
  /** Static `Date` instant preset. */
  readonly value?: Date | undefined
  /** Dynamic preset resolver computed on click from `now()`, `todayParts`, and `timeZone`. */
  readonly resolveOnSelect?:
    | ((context: DateTimePickerPresetResolveContext) => Date | undefined)
    | undefined
}

export function DateTimePickerPresetBase({
  value,
  resolveOnSelect,
  disabled: disabledProp,
  children,
  ...props
}: DateTimePickerPresetBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const display = useDateTimePickerDisplay()
  const container = useDateTimePickerContainer()

  const validStaticValue =
    resolveOnSelect === undefined && isValidDate(value) ? value : undefined

  const isStaticPresetValid = useMemo(() => {
    if (resolveOnSelect !== undefined) {
      return true
    }
    if (validStaticValue === undefined) {
      return false
    }
    return isDateTimeAllowedForConfig(validStaticValue, {
      timeZone: config.timeZone,
      granularity: config.granularity,
      hourStep: config.hourStep,
      minuteStep: config.minuteStep,
      secondStep: config.secondStep,
      minTime: config.minTime,
      maxTime: config.maxTime,
      minDateTime: config.minDateTime,
      maxDateTime: config.maxDateTime,
      isTimeDisabled: config.isTimeDisabled,
      disabledDates: config.disabledDates,
    })
  }, [
    config.disabledDates,
    config.granularity,
    config.hourStep,
    config.isTimeDisabled,
    config.maxDateTime,
    config.maxTime,
    config.minDateTime,
    config.minTime,
    config.minuteStep,
    config.secondStep,
    config.timeZone,
    resolveOnSelect,
    validStaticValue,
  ])

  const isActive =
    resolveOnSelect === undefined &&
    validStaticValue !== undefined &&
    isValidDate(display.displayValue) &&
    areDatesEqual(validStaticValue, display.displayValue)

  const isDisabled =
    disabledProp ?? (config.disabled || config.readOnly || !isStaticPresetValid)

  const handleSelectPreset = useCallback(() => {
    if (config.disabled || config.readOnly) {
      return
    }
    if (resolveOnSelect !== undefined) {
      const nowInstant = readCurrentDateInstant(config.getNow)
      const wall = getWallDateTimeParts(nowInstant, config.timeZone)
      if (wall === undefined) {
        return
      }
      const todayParts: WallDateParts = Object.freeze({
        year: wall.year,
        month: wall.month,
        day: wall.day,
      })
      const resolved = resolveOnSelect({
        now: () => readCurrentDateInstant(config.getNow),
        todayParts,
        timeZone: config.timeZone,
      })
      if (!isValidDate(resolved)) {
        return
      }
      actions.selectPreset(resolved, { container })
      return
    }
    if (validStaticValue === undefined || !isStaticPresetValid) {
      return
    }
    actions.selectPreset(validStaticValue, { container })
  }, [
    actions,
    config.disabled,
    config.getNow,
    config.readOnly,
    config.timeZone,
    container,
    isStaticPresetValid,
    resolveOnSelect,
    validStaticValue,
  ])

  const defaultLabel: ReactNode =
    children ??
    (validStaticValue !== undefined ? config.format(validStaticValue) : null)

  return (
    <PickerPreset<DateTimeDraft>
      isActive={isActive}
      disabled={isDisabled}
      onSelectPreset={handleSelectPreset}
      {...props}
    >
      {defaultLabel}
    </PickerPreset>
  )
}

export type DateTimePickerNowBaseProps = Omit<
  PickerNowProps,
  "dataSlot" | "onNow"
>
export function DateTimePickerNowBase({
  disabled: disabledProp,
  ...props
}: DateTimePickerNowBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const container = useDateTimePickerContainer()
  const committed = useDateTimePickerCommitted()
  const isNowActive = container !== "overlay" || committed.open

  useIsomorphicLayoutEffect(() => {
    if (!isNowActive) {
      return
    }
    return actions.registerNowConsumer()
  }, [actions, isNowActive])

  const nowDisabled = useSyncExternalStore(
    config.nowDisabledStore.subscribe,
    config.nowDisabledStore.getSnapshot,
    config.nowDisabledStore.getServerSnapshot,
  )

  return (
    <PickerNow disabled={Boolean(disabledProp) || nowDisabled} {...props} />
  )
}

// ---------------------------------------------------------------------------
// Selection Commit Action Parts & Footer
// ---------------------------------------------------------------------------

export type DateTimePickerActionBaseProps = PickerActionProps
export const DateTimePickerApplyBase = PickerApply
export const DateTimePickerClearBase = PickerClear
export const DateTimePickerResetBase = PickerReset
export const DateTimePickerCancelBase = PickerCancel

export type DateTimePickerFooterBaseProps = PickerFooterProps
export const DateTimePickerFooterBase = PickerFooter
