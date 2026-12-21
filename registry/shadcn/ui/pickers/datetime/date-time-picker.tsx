"use client"

import { createContext, use, useCallback, useMemo, type ReactNode } from "react"
import {
  DateFormatter,
  toCalendarDate,
  today,
  toTime,
  toTimeZone,
  type CalendarDate,
  type Time,
  type ZonedDateTime,
} from "@internationalized/date"
import { useLocale } from "react-aria-components/I18nProvider"

import { Button } from "@/components/ui/button"
import {
  CalendarAdapter,
  DateFieldControl,
  type CalendarViewProps,
  type DateViewProps,
} from "@/components/ui/shadcn-extended/calendar-adapter"
import {
  isDateAllowed,
  type DateRules,
} from "@/components/ui/shadcn-extended/date-field"
import {
  projectDateTimeWallTime,
  resolveDateTime,
  type DateTimeBounds,
} from "@/components/ui/shadcn-extended/date-time-picker-base"
import {
  TemporalPicker,
  TemporalPickerValue,
  useTemporalPicker,
  type TemporalPickerProps,
} from "@/components/ui/shadcn-extended/temporal-picker"
import {
  isTimeAllowed,
  resolveTimeFormatOptions,
  TimeViewField,
  TimeViewList,
  TimeViewProvider,
  TimeViewSlots,
  TimeViewWheel,
  useTimeViewBinding,
  type TimeInterval,
  type TimeOptionsViewProps,
  type TimeRules,
  type TimeViewBindings,
  type TimeViewProps,
  type TimeWheelViewProps,
} from "@/components/ui/shadcn-extended/time-picker-base"

export {
  TemporalPickerTrigger as DateTimePickerTrigger,
  TemporalPickerContent as DateTimePickerContent,
  TemporalPickerPanel as DateTimePickerPanel,
  TemporalPickerHeader as DateTimePickerHeader,
  TemporalPickerTitle as DateTimePickerTitle,
  TemporalPickerDescription as DateTimePickerDescription,
  TemporalPickerApply as DateTimePickerApply,
  TemporalPickerCancel as DateTimePickerCancel,
  TemporalPickerClear as DateTimePickerClear,
  TemporalPickerReset as DateTimePickerReset,
  TemporalPickerFooter as DateTimePickerFooter,
  TemporalPickerClose as DateTimePickerClose,
} from "@/components/ui/shadcn-extended/temporal-picker"

export const DateTimePickerValue = TemporalPickerValue<ZonedDateTime>

export interface DateTimePickerProps
  extends
    Omit<TemporalPickerProps<ZonedDateTime>, "startName" | "endName">,
    DateTimeBounds,
    Omit<TimeRules, "minValue" | "maxValue"> {
  minTime?: Time
  maxTime?: Time
  isDateUnavailable?: DateRules["isDateUnavailable"]
}

interface Rules {
  instants: DateTimeBounds
  dates: DateRules
  times: TimeRules
}
const RulesContext = createContext<Rules | null>(null)

interface Draft {
  date: CalendarDate | null
  time: Time | null
  offset?: number
}

interface DateTimeWallConstraints {
  readonly allowedIntervals?: readonly TimeInterval[]
  readonly isTimeUnavailable?: (time: Time) => boolean
}

function resolveDateTimeWallConstraints(
  date: CalendarDate | null,
  rules: Rules,
): DateTimeWallConstraints {
  const userUnavailable = rules.times.isTimeUnavailable
  if (!date) {
    return { isTimeUnavailable: userUnavailable }
  }
  if (!isDateAllowed(date, rules.dates)) {
    return { allowedIntervals: [] }
  }

  const projection = projectDateTimeWallTime(date, rules.instants)
  switch (projection.kind) {
    case "unconstrained":
      return { isTimeUnavailable: userUnavailable }
    case "intervals":
      return {
        allowedIntervals: projection.intervals,
        isTimeUnavailable: userUnavailable,
      }
    case "predicate":
      return {
        isTimeUnavailable: (time: Time) =>
          Boolean(userUnavailable?.(time)) || projection.isUnavailable(time),
      }
    default: {
      const _exhaustive: never = projection
      return _exhaustive
    }
  }
}

function toDraft(value: ZonedDateTime | null, timeZone: string): Draft {
  if (!value) return { date: null, time: null }
  const local = toTimeZone(value, timeZone)
  return {
    date: toCalendarDate(local),
    time: toTime(local),
    offset: local.offset,
  }
}

function resolveDraft(
  { date, time, offset }: Draft,
  { dates, times, instants }: Rules,
) {
  if (!date && !time) return { value: null }
  if (!date || !time)
    return { value: null, error: "Choose both a date and a time." }
  if (!isDateAllowed(date, dates))
    return { value: null, error: "Choose an available date." }
  if (!isTimeAllowed(time, times))
    return { value: null, error: "Choose an available time." }
  const result = resolveDateTime(date, time, instants)
  if (result.kind === "gap") {
    return {
      value: null,
      error: `This time does not exist in ${instants.timeZone}. Choose another time.`,
    }
  }
  if (result.kind === "ambiguous") {
    const occurrences = result.values
    const value = occurrences.find((candidate) => candidate.offset === offset)
    return value
      ? { value, occurrences }
      : {
          value: null,
          occurrences,
          error:
            "This time occurs twice. Choose the first or second occurrence.",
        }
  }
  if (
    result.kind === "unavailable" ||
    (offset !== undefined && offset !== result.value.offset)
  ) {
    return {
      value: null,
      error: "Choose a date and time within the allowed interval.",
    }
  }
  return { value: result.value }
}

function DateTimeViewBridge({
  rules,
  children,
}: {
  readonly rules: Rules
  readonly children: ReactNode
}) {
  const picker = useTemporalPicker<ZonedDateTime, Draft>()
  const { date, time } = picker.draft
  const { setDraft } = picker

  const wallConstraints = useMemo(
    () => resolveDateTimeWallConstraints(date, rules),
    [date, rules],
  )
  const handleTimeChange = useCallback(
    (nextTime: Time | null, finish: boolean) =>
      setDraft((current) => ({ date: current.date, time: nextTime }), finish),
    [setDraft],
  )

  const binding = useTimeViewBinding({
    rules: rules.times,
    allowedIntervals: wallConstraints.allowedIntervals,
    isTimeUnavailable: wallConstraints.isTimeUnavailable,
    value: time,
    onChange: handleTimeChange,
    resetKey: picker.resetKey,
    isDisabled: picker.disabled,
    isReadOnly: picker.readOnly,
    isRequired: picker.required,
    isInvalid: Boolean(date && time && picker.error),
    finishOnOptionSelect: true,
  })
  const bindings = useMemo<TimeViewBindings>(
    () => ({ kind: "single", binding }),
    [binding],
  )
  return <TimeViewProvider bindings={bindings}>{children}</TimeViewProvider>
}

export function DateTimePicker({
  timeZone,
  minValue,
  maxValue,
  minTime,
  maxTime,
  isDateUnavailable,
  isTimeUnavailable,
  granularity,
  hourCycle,
  minuteStep,
  children,
  ...props
}: DateTimePickerProps) {
  const { locale } = useLocale()
  const rules = useMemo<Rules>(
    () => ({
      instants: { timeZone, minValue, maxValue },
      dates: {
        minValue: minValue && toCalendarDate(toTimeZone(minValue, timeZone)),
        maxValue: maxValue && toCalendarDate(toTimeZone(maxValue, timeZone)),
        isDateUnavailable,
      },
      times: {
        minValue: minTime,
        maxValue: maxTime,
        minuteStep,
        granularity,
        hourCycle,
        isTimeUnavailable,
      },
    }),
    [
      granularity,
      hourCycle,
      isDateUnavailable,
      isTimeUnavailable,
      maxTime,
      maxValue,
      minTime,
      minValue,
      minuteStep,
      timeZone,
    ],
  )
  const resolvedLocale = props.locale ?? locale
  const formatter = useMemo(
    () =>
      new DateFormatter(resolvedLocale, {
        timeZone,
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        ...resolveTimeFormatOptions({ granularity, hourCycle }),
        timeZoneName: "shortOffset",
      }),
    [granularity, hourCycle, resolvedLocale, timeZone],
  )
  const format = useCallback(
    (value: ZonedDateTime) => formatter.format(value.toDate()),
    [formatter],
  )
  return (
    <RulesContext value={rules}>
      <TemporalPicker<ZonedDateTime, Draft>
        {...props}
        slot="date-time-picker"
        toDraft={(value) => toDraft(value, timeZone)}
        resolve={(draft) => resolveDraft(draft, rules)}
        format={format}
        serialize={(value) => value?.toAbsoluteString() ?? ""}
      >
        <DateTimeViewBridge rules={rules}>{children}</DateTimeViewBridge>
      </TemporalPicker>
    </RulesContext>
  )
}

function useDateTime() {
  const rules = use(RulesContext)
  const picker = useTemporalPicker<ZonedDateTime, Draft>()
  if (!rules) throw new Error("DateTimePicker parts require a DateTimePicker.")
  return { rules, ...picker }
}

function useDateControl() {
  const {
    rules,
    draft,
    setDraft,
    error,
    disabled,
    readOnly,
    required,
    resetKey,
  } = useDateTime()
  const todayInZone = useMemo(
    () => today(rules.instants.timeZone),
    [rules.instants.timeZone],
  )
  return {
    ...rules.dates,
    value: draft.date,
    onChange: (date: CalendarDate | null) => {
      setDraft((current) => {
        if (date && current.date && date.compare(current.date) === 0) {
          return current
        }
        return { date, time: current.time }
      })
    },
    isDisabled: disabled,
    isReadOnly: readOnly,
    required,
    error,
    resetKey,
    todayInZone,
  }
}

export function DateTimePickerCalendar(props: CalendarViewProps) {
  const {
    resetKey,
    todayInZone,
    required: _required,
    error: _error,
    ...control
  } = useDateControl()
  return (
    <CalendarAdapter
      key={resetKey}
      {...control}
      defaultFocusedValue={control.value ?? todayInZone}
      {...props}
    />
  )
}

export function DateTimePickerDateField(props: DateViewProps) {
  const { resetKey, todayInZone, required, error, ...control } =
    useDateControl()
  return (
    <DateFieldControl
      key={resetKey}
      {...control}
      {...props}
      placeholderValue={todayInZone}
      isRequired={required}
      isInvalid={Boolean(error)}
    />
  )
}

export type DateTimePickerTimeFieldProps = TimeViewProps
export type DateTimePickerTimeOptionsProps = TimeOptionsViewProps
export type DateTimePickerTimeWheelProps = TimeWheelViewProps

export function DateTimePickerTimeField(props: DateTimePickerTimeFieldProps) {
  return <TimeViewField {...props} />
}

export function DateTimePickerTimeSlots(props: DateTimePickerTimeOptionsProps) {
  return <TimeViewSlots {...props} />
}

export function DateTimePickerTimeList(props: DateTimePickerTimeOptionsProps) {
  return <TimeViewList {...props} />
}

export function DateTimePickerTimeWheel(props: DateTimePickerTimeWheelProps) {
  return <TimeViewWheel {...props} />
}

export function DateTimePickerOccurrence() {
  const { rules, draft, setDraft, disabled, readOnly } = useDateTime()
  const { locale } = useLocale()
  const { occurrences } = useMemo(
    () => resolveDraft(draft, rules),
    [draft, rules],
  )
  const hasOccurrences = Boolean(occurrences)
  const formatter = useMemo(
    () =>
      hasOccurrences
        ? new DateFormatter(locale, {
            timeZone: rules.instants.timeZone,
            timeZoneName: "longOffset",
          })
        : null,
    [hasOccurrences, locale, rules.instants.timeZone],
  )
  if (!occurrences || !formatter) return null
  return (
    <div
      role="group"
      aria-label="Time occurrence"
      className="flex flex-wrap gap-2"
    >
      {occurrences.map((value, index) => {
        const offset = formatter
          .formatToParts(value.toDate())
          .find((part) => part.type === "timeZoneName")?.value
        const pressed = draft.offset === value.offset
        return (
          <Button
            key={value.offset}
            type="button"
            size="sm"
            disabled={disabled || readOnly}
            variant={pressed ? "default" : "outline"}
            aria-pressed={pressed}
            data-adaptive-focus={`occurrence-${value.offset}`}
            className="[--occurrence-target:auto] any-pointer-coarse:[--occurrence-target:2.75rem] min-h-(--picker-target,var(--occurrence-target)) min-w-(--picker-target,var(--occurrence-target))"
            onClick={() =>
              setDraft(
                (current) => ({ ...current, offset: value.offset }),
                true,
              )
            }
          >
            {index === 0 ? "First" : "Second"} ({offset})
          </Button>
        )
      })}
    </div>
  )
}
