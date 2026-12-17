"use client"

import { createContext, use, useCallback, useMemo, type ReactNode } from "react"
import {
  DateFormatter,
  Time,
  toCalendarDate,
  toCalendarDateTime,
  today,
  toTime,
  toTimeZone,
  toZoned,
  type CalendarDate,
  type ZonedDateTime,
} from "@internationalized/date"
import { useLocale } from "react-aria-components/I18nProvider"

import { Button } from "@/components/ui/button"
import {
  CalendarAdapter,
  type CalendarViewProps,
  type DateViewProps,
} from "@/components/ui/shadcn-extended/calendar-adapter"
import {
  DateField,
  isDateAllowed,
  type DateRules,
} from "@/components/ui/shadcn-extended/date-field"
import {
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
  DAY_MS,
  isTimeAllowed,
  MAX_TIME_MS,
  msToTime,
  normalizeTimeIntervals,
  timeToMs,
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

function intersectConstantOffsetSegment(
  segStartMs: number,
  segEndMs: number,
  segStartEpoch: number,
  minEpoch: number,
  maxEpoch: number,
): readonly TimeInterval[] {
  const lo =
    minEpoch === Number.NEGATIVE_INFINITY
      ? segStartMs
      : Math.max(segStartMs, segStartMs + (minEpoch - segStartEpoch))
  const hi =
    maxEpoch === Number.POSITIVE_INFINITY
      ? segEndMs
      : Math.min(segEndMs, segStartMs + (maxEpoch - segStartEpoch))
  return lo <= hi ? [{ startMs: lo, endMs: hi }] : []
}

function findOffsetTransitionSecond(
  date: CalendarDate,
  timeZone: string,
  disambiguation: "earlier" | "later",
  initialOffset: number,
): number {
  let lo = 0
  let hi = 86_399
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    const sample = toZoned(
      toCalendarDateTime(date, msToTime(mid * 1000)),
      timeZone,
      disambiguation,
    )
    if (sample.offset === initialOffset) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}

/**
 * Resolve same-day instant bounds and DST transitions on `date` into exact
 * monotonic wall-time intervals (O(1) on normal days, O(log 86,400) on single-
 * transition DST days), falling back to a per-time `resolveDateTime` predicate
 * only for multi-transition edge cases.
 */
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

  const { timeZone, minValue, maxValue } = rules.instants
  const localStart = toCalendarDateTime(date, new Time(0, 0, 0, 0))
  const localEnd = toCalendarDateTime(date, new Time(23, 59, 59, 999))
  const dayStart = toZoned(localStart, timeZone, "earlier")
  const dayEnd = toZoned(localEnd, timeZone, "later")

  const startOnDate = toCalendarDate(dayStart).compare(date) === 0
  const endOnDate = toCalendarDate(dayEnd).compare(date) === 0
  if (!startOnDate && !endOnDate) {
    return { allowedIntervals: [] }
  }

  const minEpoch = minValue
    ? minValue.toDate().getTime()
    : Number.NEGATIVE_INFINITY
  const maxEpoch = maxValue
    ? maxValue.toDate().getTime()
    : Number.POSITIVE_INFINITY
  const dayStartEpoch = dayStart.toDate().getTime()
  const dayEndEpoch = dayEnd.toDate().getTime()
  const startUnshifted = toCalendarDateTime(dayStart).compare(localStart) === 0
  const endUnshifted = toCalendarDateTime(dayEnd).compare(localEnd) === 0

  // Normal non-DST day: wall time maps bijectively and monotonically to UTC epoch.
  if (
    startUnshifted &&
    endUnshifted &&
    dayStart.offset === dayEnd.offset &&
    dayEndEpoch - dayStartEpoch === MAX_TIME_MS
  ) {
    return {
      allowedIntervals: intersectConstantOffsetSegment(
        0,
        MAX_TIME_MS,
        dayStartEpoch,
        minEpoch,
        maxEpoch,
      ),
      isTimeUnavailable: userUnavailable,
    }
  }

  // Midnight spring-forward gap (e.g. 00:00..00:59 skipped; "later" shifts forward onto the same date).
  if (!startUnshifted && endUnshifted) {
    const dayStartLater = toZoned(localStart, timeZone, "later")
    if (
      toCalendarDate(dayStartLater).compare(date) === 0 &&
      dayStartLater.offset === dayEnd.offset
    ) {
      const gapEndMs = timeToMs(toTime(dayStartLater))
      const startEpoch = dayStartLater.toDate().getTime()
      if (dayEndEpoch - startEpoch === MAX_TIME_MS - gapEndMs) {
        return {
          allowedIntervals: intersectConstantOffsetSegment(
            gapEndMs,
            MAX_TIME_MS,
            startEpoch,
            minEpoch,
            maxEpoch,
          ),
          isTimeUnavailable: userUnavailable,
        }
      }
    }
  }

  // Interior spring-forward gap (single positive offset jump; "later" shifts gap times forward to dayEnd.offset).
  if (
    startUnshifted &&
    endUnshifted &&
    dayEnd.offset > dayStart.offset &&
    dayEndEpoch - dayStartEpoch ===
      MAX_TIME_MS - (dayEnd.offset - dayStart.offset)
  ) {
    const gapStartMs =
      findOffsetTransitionSecond(date, timeZone, "later", dayStart.offset) *
      1000
    const gapLocal = toCalendarDateTime(date, msToTime(gapStartMs))
    const shifted = toZoned(gapLocal, timeZone, "later")
    const gapEndMs =
      toCalendarDate(shifted).compare(date) === 0
        ? timeToMs(toTime(shifted))
        : DAY_MS
    const beforeGapLocal =
      gapStartMs > 0 ? toCalendarDateTime(date, msToTime(gapStartMs - 1)) : null
    const beforeGapUnshifted =
      beforeGapLocal !== null &&
      toCalendarDateTime(toZoned(beforeGapLocal, timeZone, "later")).compare(
        beforeGapLocal,
      ) === 0
    if (
      beforeGapUnshifted &&
      toCalendarDateTime(shifted).compare(gapLocal) !== 0 &&
      gapEndMs - gapStartMs === dayEnd.offset - dayStart.offset
    ) {
      const before = intersectConstantOffsetSegment(
        0,
        gapStartMs - 1,
        dayStartEpoch,
        minEpoch,
        maxEpoch,
      )
      const after =
        gapEndMs <= MAX_TIME_MS
          ? intersectConstantOffsetSegment(
              gapEndMs,
              MAX_TIME_MS,
              dayEndEpoch - (MAX_TIME_MS - gapEndMs),
              minEpoch,
              maxEpoch,
            )
          : []
      return {
        allowedIntervals: normalizeTimeIntervals([...before, ...after]),
        isTimeUnavailable: userUnavailable,
      }
    }
  }

  // Fall-back day (single negative offset jump; every wall time exists, some twice).
  if (
    startUnshifted &&
    endUnshifted &&
    dayStart.offset > dayEnd.offset &&
    dayEndEpoch - dayStartEpoch ===
      MAX_TIME_MS + (dayStart.offset - dayEnd.offset)
  ) {
    if (minEpoch <= dayStartEpoch && maxEpoch >= dayEndEpoch) {
      return { isTimeUnavailable: userUnavailable }
    }
    if (minEpoch > dayEndEpoch || maxEpoch < dayStartEpoch) {
      return { allowedIntervals: [] }
    }
    const repeatStartMs =
      findOffsetTransitionSecond(date, timeZone, "later", dayStart.offset) *
      1000
    const shift = dayStart.offset - dayEnd.offset
    const repeatEndMs = repeatStartMs + shift
    const repeatStartLocal = toCalendarDateTime(date, msToTime(repeatStartMs))
    const startMatches =
      toZoned(repeatStartLocal, timeZone, "earlier").offset ===
        dayStart.offset &&
      toZoned(repeatStartLocal, timeZone, "later").offset === dayEnd.offset
    const endMatches =
      repeatEndMs > MAX_TIME_MS ||
      toZoned(
        toCalendarDateTime(date, msToTime(repeatEndMs)),
        timeZone,
        "earlier",
      ).offset === dayEnd.offset
    if (startMatches && endMatches) {
      const pass1 = intersectConstantOffsetSegment(
        0,
        Math.min(MAX_TIME_MS, repeatEndMs - 1),
        dayStartEpoch,
        minEpoch,
        maxEpoch,
      )
      const pass2 = intersectConstantOffsetSegment(
        repeatStartMs,
        MAX_TIME_MS,
        dayEndEpoch - (MAX_TIME_MS - repeatStartMs),
        minEpoch,
        maxEpoch,
      )
      return {
        allowedIntervals: normalizeTimeIntervals([...pass1, ...pass2]),
        isTimeUnavailable: userUnavailable,
      }
    }
  }

  // Fallback for multi-transition or end-of-day-gap edge cases.
  return {
    isTimeUnavailable: (time: Time) => {
      if (userUnavailable?.(time)) return true
      const result = resolveDateTime(date, time, rules.instants)
      return result.kind === "gap" || result.kind === "unavailable"
    },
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
      setDraft({ date, time: nextTime }, finish),
    [date, setDraft],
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
    isInvalid: Boolean(picker.error && Boolean(date) === Boolean(time)),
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
        minute: granularity === "hour" ? undefined : "2-digit",
        second: granularity === "second" ? "2-digit" : undefined,
        hourCycle:
          hourCycle === 24 ? "h23" : hourCycle === 12 ? "h12" : undefined,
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
  const { rules, draft, setDraft, disabled, readOnly, required, resetKey } =
    useDateTime()
  return {
    ...rules.dates,
    value: draft.date,
    onChange: (date: CalendarDate | null) => {
      if (date && draft.date && date.compare(draft.date) === 0) return
      setDraft({ date, time: draft.time })
    },
    isDisabled: disabled,
    isReadOnly: readOnly,
    required,
    resetKey,
    todayInZone: today(rules.instants.timeZone),
  }
}

export function DateTimePickerCalendar(props: CalendarViewProps) {
  const {
    resetKey,
    todayInZone,
    required: _required,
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
  const { resetKey, todayInZone, required, ...control } = useDateControl()
  return (
    <DateField
      key={resetKey}
      {...control}
      {...props}
      placeholderValue={todayInZone}
      isRequired={required}
      validationBehavior="aria"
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
  const { occurrences } = resolveDraft(draft, rules)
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
            onClick={() => setDraft({ ...draft, offset: value.offset }, true)}
          >
            {index === 0 ? "First" : "Second"} ({offset})
          </Button>
        )
      })}
    </div>
  )
}
