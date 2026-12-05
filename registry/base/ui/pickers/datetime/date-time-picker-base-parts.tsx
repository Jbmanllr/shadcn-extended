"use client"

import {
  isValidElement,
  useCallback,
  useId,
  useMemo,
  type ComponentProps,
  type ReactNode,
} from "react"
import { cn } from "cn"
import type { Matcher } from "react-day-picker"

import { Button } from "@/components/ui/button"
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
} from "@/components/ui/date-time-picker-base-content"
import {
  createNoonAnchorForYmd,
  deserializeMatcherSignature,
  isDateTimeAllowedForConfig,
  readCurrentDateInstant,
  serializeMatcherSignature,
  warnExternalTimeInputOnce,
  type DateTimeDraft,
} from "@/components/ui/date-time-picker-base-core"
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
  PickerShellPanel,
  PickerShellTitle,
  PickerShellTrigger,
  PickerValue,
  usePickerShellChrome,
  type PickerActionProps,
  type PickerFooterProps,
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
  type TimePickerColumnBaseProps,
  type TimePickerColumnsBaseProps,
  type TimePickerInputBaseProps,
  type TimePickerListBaseProps,
  type TimePickerSlotBaseProps,
  type TimePickerSlotsBaseProps,
} from "@/components/ui/time-picker-base"
import {
  getWallDateTimeParts,
  isValidDate,
  type WallDateParts,
} from "@/lib/datetime-helpers"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { normalizeSurfaceKind } from "@/lib/responsive-engine"

const DEFAULT_TRIGGER_RENDER = <Button variant="outline" />

function hasDateValue(value: Date | undefined): value is Date {
  return isValidDate(value)
}

// ---------------------------------------------------------------------------
// Overlay Shell & Inline Panel Parts
// ---------------------------------------------------------------------------

export type DateTimePickerTriggerBaseProps = PickerShellTriggerProps

export function DateTimePickerTriggerBase({
  render,
  nativeButton,
  disabled: disabledProp,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  "aria-invalid": ariaInvalidProp,
  "aria-required": ariaRequiredProp,
  className,
  ref,
  ...props
}: DateTimePickerTriggerBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const isPartial = useDateTimePickerPartial()
  const TriggerComponent = config.triggerAdapter ?? PickerShellTrigger

  const registerTriggerRef = useCallback(
    (node: HTMLElement | null) => actions.registerFocusTarget("trigger", node),
    [actions],
  )
  const mergedRef = useMergedRefs(registerTriggerRef, ref)

  const resolvedDisabled = disabledProp ?? config.disabled
  const resolvedAriaLabel = ariaLabelProp ?? config.ariaLabel
  const resolvedAriaLabelledBy = ariaLabelledByProp ?? config.ariaLabelledBy
  const resolvedAriaDescribedBy = ariaDescribedByProp ?? config.ariaDescribedBy
  const resolvedAriaInvalid =
    ariaInvalidProp ?? (config.ariaInvalid ? true : undefined)
  const isInvalid =
    resolvedAriaInvalid === true || resolvedAriaInvalid === "true"

  return (
    <TriggerComponent
      ref={mergedRef}
      data-date-time-picker-part="trigger"
      data-readonly={config.readOnly ? "" : undefined}
      data-required={config.required ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      data-incomplete={isPartial ? "" : undefined}
      disabled={resolvedDisabled}
      {...(resolvedAriaLabel !== undefined
        ? { "aria-label": resolvedAriaLabel }
        : {})}
      {...(resolvedAriaLabelledBy !== undefined
        ? { "aria-labelledby": resolvedAriaLabelledBy }
        : {})}
      {...(resolvedAriaDescribedBy !== undefined
        ? { "aria-describedby": resolvedAriaDescribedBy }
        : {})}
      aria-invalid={resolvedAriaInvalid}
      {...(ariaRequiredProp !== undefined
        ? { "aria-required": ariaRequiredProp }
        : {})}
      render={render ?? DEFAULT_TRIGGER_RENDER}
      nativeButton={
        nativeButton !== undefined
          ? nativeButton
          : render === undefined
            ? true
            : undefined
      }
      className={cn("justify-between font-normal tabular-nums", className)}
      {...props}
    />
  )
}

export interface DateTimePickerValueBaseProps extends Omit<
  PickerValueProps<Date | undefined, Date>,
  "dataSlot" | "value" | "open" | "hasValue" | "defaultFormat"
> {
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
  const config = useDateTimePickerConfig()
  const isPartial = useDateTimePickerPartial()

  return (
    <PickerShellContent
      data-date-time-picker-part="content"
      data-surface={config.surface}
      data-incomplete={isPartial ? "" : undefined}
      // overflow-y-auto: viewport-capped Popover scrolls on narrow/short screens while inner Calendar, Time views, Header, and Footer own horizontal/vertical padding.
      className={cn(
        "max-h-[calc(100dvh-1rem)] w-auto max-w-[calc(100vw-1rem)] overflow-auto p-0 has-[>[data-presets-layout=side]]:grid has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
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
  ref,
  ...props
}: DateTimePickerPanelBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const isPartial = useDateTimePickerPartial()
  const timeConfig = useTimePickerConfig()

  const registerPanelRef = useCallback(
    (node: HTMLDivElement | null) => actions.registerFocusTarget("panel", node),
    [actions],
  )
  const mergedRef = useMergedRefs(registerPanelRef, ref)

  // Inline Panel always passes `{ close: false }` across every interactive view.
  const inlineTimeConfig = useMemo(
    () =>
      timeConfig.closeOnSelect
        ? { ...timeConfig, closeOnSelect: false }
        : timeConfig,
    [timeConfig],
  )

  const resolvedAriaLabel = ariaLabelProp ?? config.ariaLabel
  const resolvedAriaLabelledBy = ariaLabelledByProp ?? config.ariaLabelledBy
  const resolvedAriaDescribedBy = ariaDescribedByProp ?? config.ariaDescribedBy

  return (
    <PickerShellPanel
      ref={mergedRef}
      dataSlot="date-time-picker-panel"
      data-readonly={config.readOnly ? "" : undefined}
      data-disabled={config.disabled ? "" : undefined}
      data-invalid={config.ariaInvalid ? "" : undefined}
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

export function DateTimePickerHeaderBase({
  className,
  ...props
}: DateTimePickerHeaderBaseProps) {
  return (
    <PickerShellHeader
      dataSlot="date-time-picker-header"
      data-date-time-picker-part="header"
      className={cn("col-span-full", className)}
      {...props}
    />
  )
}

export type DateTimePickerTitleBaseProps = Omit<
  PickerShellTitleProps,
  "dataSlot"
>

export function DateTimePickerTitleBase(props: DateTimePickerTitleBaseProps) {
  return (
    <PickerShellTitle
      dataSlot="date-time-picker-title"
      data-date-time-picker-part="title"
      {...props}
    />
  )
}

export type DateTimePickerDescriptionBaseProps = Omit<
  PickerShellDescriptionProps,
  "dataSlot"
>

export function DateTimePickerDescriptionBase(
  props: DateTimePickerDescriptionBaseProps,
) {
  return (
    <PickerShellDescription
      dataSlot="date-time-picker-description"
      data-date-time-picker-part="description"
      {...props}
    />
  )
}

export type DateTimePickerCloseBaseProps = PickerShellCloseProps

export function DateTimePickerCloseBase(props: DateTimePickerCloseBaseProps) {
  return <PickerShellClose data-date-time-picker-part="close" {...props} />
}

// ---------------------------------------------------------------------------
// Calendar Adapter Part (`required={true}` internally)
// ---------------------------------------------------------------------------

export type DateTimePickerCalendarBaseProps = Omit<
  DatePickerCalendarBaseProps,
  "numberOfMonths"
> & {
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

  const disabledSignature = serializeMatcherSignature(disabledProp)
  const fallbackDisabled = disabledSignature === null ? disabledProp : undefined
  const stabilizedDisabledProp = useMemo(
    () =>
      disabledSignature === null
        ? fallbackDisabled
        : deserializeMatcherSignature(disabledSignature),
    [disabledSignature, fallbackDisabled],
  )

  useIsomorphicLayoutEffect(() => {
    actions.setCalendarDisabled(calendarId, stabilizedDisabledProp)
  }, [actions, calendarId, stabilizedDisabledProp])

  useIsomorphicLayoutEffect(
    () => () => {
      actions.unregisterCalendarDisabled(calendarId)
    },
    [actions, calendarId],
  )

  const resolvedTimeZone = timeZoneProp ?? config.timeZone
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
    if (isValidDate(config.minDateTime)) {
      const minParts = getWallDateTimeParts(
        config.minDateTime,
        resolvedTimeZone,
      )
      if (minParts !== undefined) {
        const minAnchor = createNoonAnchorForYmd(
          { year: minParts.year, month: minParts.month, day: minParts.day },
          resolvedTimeZone,
        )
        if (minAnchor !== undefined) {
          matchers.push({ before: minAnchor })
        }
      }
    }
    if (isValidDate(config.maxDateTime)) {
      const maxParts = getWallDateTimeParts(
        config.maxDateTime,
        resolvedTimeZone,
      )
      if (maxParts !== undefined) {
        const maxAnchor = createNoonAnchorForYmd(
          { year: maxParts.year, month: maxParts.month, day: maxParts.day },
          resolvedTimeZone,
        )
        if (maxAnchor !== undefined) {
          matchers.push({ after: maxAnchor })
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
    pushMatcher(config.disabledDates)
    pushMatcher(stabilizedDisabledProp)
    return matchers.length === 0 ? undefined : matchers
  }, [
    config.disabled,
    config.disabledDates,
    config.maxDateTime,
    config.minDateTime,
    resolvedTimeZone,
    stabilizedDisabledProp,
  ])

  const handleSelect = useCallback(
    (next: Date | undefined) => {
      actions.selectDate(next, container)
    },
    [actions, container],
  )

  const handleMonthChange = useCallback(
    (nextMonth: Date) => {
      actions.setMonth(nextMonth)
      onMonthChangeProp?.(nextMonth)
    },
    [actions, onMonthChangeProp],
  )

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
      month={monthProp ?? committed.month}
      onMonthChange={handleMonthChange}
      locale={resolvedLocale}
      timeZone={resolvedTimeZone}
      today={todayProp ?? config.today}
      resolvedToday={config.resolvedToday}
      disabled={mergedDisabled}
      selection={selection}
    />
  )
}

// ---------------------------------------------------------------------------
// Four Spec 1 Time Views under `Time*` Prefix
// ---------------------------------------------------------------------------

export type DateTimePickerTimeColumnsBaseProps = TimePickerColumnsBaseProps

export function DateTimePickerTimeColumnsBase(
  props: DateTimePickerTimeColumnsBaseProps,
) {
  return <TimePickerColumnsBase {...props} />
}

export type DateTimePickerTimeColumnBaseProps = TimePickerColumnBaseProps

export function DateTimePickerTimeColumnBase(
  props: DateTimePickerTimeColumnBaseProps,
) {
  return <TimePickerColumnBase {...props} />
}

export type DateTimePickerTimeSlotsBaseProps = TimePickerSlotsBaseProps

export function DateTimePickerTimeSlotsBase(
  props: DateTimePickerTimeSlotsBaseProps,
) {
  return <TimePickerSlotsBase {...props} />
}

export type DateTimePickerTimeSlotBaseProps = TimePickerSlotBaseProps

export function DateTimePickerTimeSlotBase(
  props: DateTimePickerTimeSlotBaseProps,
) {
  return <TimePickerSlotBase {...props} />
}

export type DateTimePickerTimeListBaseProps = TimePickerListBaseProps

export function DateTimePickerTimeListBase(
  props: DateTimePickerTimeListBaseProps,
) {
  return <TimePickerListBase {...props} />
}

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
  ref,
  ...props
}: DateTimePickerTimeInputBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const container = useDateTimePickerContainer()

  const registerInputRef = useCallback(
    (node: HTMLInputElement | null) =>
      actions.registerVisibleTimeInput(node, container),
    [actions, container],
  )
  const mergedRef = useMergedRefs(registerInputRef, ref)

  if (container === "external") {
    warnExternalTimeInputOnce(config.componentName)
    return null
  }

  return <TimePickerInputBase ref={mergedRef} trigger={null} {...props} />
}

// ---------------------------------------------------------------------------
// Pure Presets & Now
// ---------------------------------------------------------------------------

export type DateTimePickerPresetsBaseProps = Omit<
  PickerPresetsProps,
  "dataSlot"
>

export function DateTimePickerPresetsBase(
  props: DateTimePickerPresetsBaseProps,
) {
  return <PickerPresets dataSlot="date-time-picker-presets" {...props} />
}

export interface DateTimePickerPresetResolveContext {
  readonly now: () => Date
  readonly todayParts: WallDateParts
  readonly timeZone: string | undefined
}

export interface DateTimePickerPresetBaseProps extends Omit<
  PickerPresetProps<DateTimeDraft>,
  "dataSlot" | "value" | "resolveOnSelect" | "isActive" | "onSelectPreset"
> {
  readonly value?: Date | undefined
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
      dataSlot="date-time-picker-preset"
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
  ComponentProps<typeof Button>,
  "className"
> & {
  readonly className?: string | undefined
}

type NowButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]
type NowButtonMouseDownEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onMouseDown"]>
>[0]

export function DateTimePickerNowBase({
  variant = "ghost",
  size,
  type: typeProp,
  render,
  disabled: disabledProp,
  onClick,
  onMouseDown,
  className,
  children,
  ...props
}: DateTimePickerNowBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const shell = usePickerShellChrome()
  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"
  const resolvedSize = size ?? (isAdapted ? "default" : "sm")
  const isDisabled = disabledProp ?? (config.disabled || config.readOnly)

  // Retro learning #18: default `type="button"` ONLY when `render === undefined`
  // or `isValidElement(render) && render.type === "button"`.
  const resolvedType =
    typeProp !== undefined
      ? typeProp
      : render === undefined ||
          (isValidElement(render) && render.type === "button")
        ? "button"
        : undefined

  const handleMouseDown = (event: NowButtonMouseDownEvent) => {
    onMouseDown?.(event)
    if (
      !event.defaultPrevented &&
      event.button === 0 &&
      shell.actions.hasRegisteredPendingInputs()
    ) {
      event.preventDefault()
    }
  }

  const handleClick = (event: NowButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      actions.now()
    }
  }

  return (
    <Button
      data-slot="date-time-picker-now"
      data-surface={config.surface}
      {...(resolvedType !== undefined ? { type: resolvedType } : {})}
      render={render}
      variant={variant}
      size={resolvedSize}
      disabled={isDisabled}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      className={cn(
        "any-pointer-coarse:min-h-11",
        isAdapted && "min-h-11 px-3",
        className,
      )}
      {...props}
      data-time-picker-discard-input=""
    >
      {children ?? config.labels.now}
    </Button>
  )
}

// ---------------------------------------------------------------------------
// Selection Commit Action Parts & Footer
// ---------------------------------------------------------------------------

export type DateTimePickerActionBaseProps = PickerActionProps

type ActionClickEvent = Parameters<NonNullable<PickerActionProps["onClick"]>>[0]

export function DateTimePickerApplyBase({
  disabled: disabledProp,
  onClick,
  children,
  ...props
}: DateTimePickerActionBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const display = useDateTimePickerDisplay()

  useIsomorphicLayoutEffect(() => actions.registerApplyButton(), [actions])

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.commit()
    }
  }

  return (
    <PickerApply
      disabled={
        disabledProp ??
        (config.disabled || config.readOnly || !display.canCommit)
      }
      onClick={handleClick}
      {...props}
    >
      {children ?? config.labels.apply}
    </PickerApply>
  )
}

export function DateTimePickerClearBase({
  disabled: disabledProp,
  onClick,
  children,
  ...props
}: DateTimePickerActionBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const display = useDateTimePickerDisplay()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.clear()
    }
  }

  return (
    <PickerClear
      disabled={
        disabledProp ??
        (config.disabled || config.readOnly || !display.canClear)
      }
      onClick={handleClick}
      {...props}
    >
      {children ?? config.labels.clear}
    </PickerClear>
  )
}

export function DateTimePickerResetBase({
  disabled: disabledProp,
  onClick,
  children,
  ...props
}: DateTimePickerActionBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const display = useDateTimePickerDisplay()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.reset()
    }
  }

  return (
    <PickerReset
      disabled={
        disabledProp ??
        (config.disabled || config.readOnly || !display.canReset)
      }
      onClick={handleClick}
      {...props}
    >
      {children ?? config.labels.reset}
    </PickerReset>
  )
}

export function DateTimePickerCancelBase({
  onClick,
  children,
  ...props
}: DateTimePickerActionBaseProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.cancel()
    }
  }

  return (
    <PickerCancel onClick={handleClick} {...props}>
      {children ?? config.labels.cancel}
    </PickerCancel>
  )
}

const DEFAULT_DATE_TIME_PICKER_FOOTER_ACTIONS = (
  <>
    <DateTimePickerClearBase className="me-auto" />
    <DateTimePickerApplyBase />
  </>
)

export type DateTimePickerFooterBaseProps = PickerFooterProps

export function DateTimePickerFooterBase({
  children,
  ...props
}: DateTimePickerFooterBaseProps) {
  return (
    <PickerFooter {...props}>
      {children ?? DEFAULT_DATE_TIME_PICKER_FOOTER_ACTIONS}
    </PickerFooter>
  )
}
