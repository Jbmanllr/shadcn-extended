"use client"

import { Time } from "@internationalized/date"
import { I18nProvider } from "react-aria-components/I18nProvider"
import {
  FieldError,
  TimeField as AriaTimeField,
  type TimeFieldProps as AriaTimeFieldProps,
} from "react-aria-components/TimeField"

import {
  TemporalSegments,
  useIncompleteField,
} from "@/components/ui/shadcn-extended/temporal-segments"

export const DAY_MS = 86_400_000
export const MAX_TIME_MS = DAY_MS - 1

export interface TimeInterval {
  readonly startMs: number
  readonly endMs: number
}

export interface TimeRules {
  minValue?: Time
  maxValue?: Time
  isTimeUnavailable?: (time: Time) => boolean
  minuteStep?: number
  granularity?: "hour" | "minute" | "second"
  hourCycle?: 12 | 24
}

export interface TimeConstraint extends TimeRules {
  readonly allowedIntervals?: readonly TimeInterval[]
}

const FULL_DAY_INTERVALS: readonly TimeInterval[] = [
  { startMs: 0, endMs: MAX_TIME_MS },
]

export function timeToMs(time: Time): number {
  return (
    ((time.hour * 60 + time.minute) * 60 + time.second) * 1000 +
    time.millisecond
  )
}

export function msToTime(ms: number): Time {
  const clamped = Math.max(0, Math.min(MAX_TIME_MS, Math.trunc(ms)))
  const millisecond = clamped % 1000
  const totalSeconds = Math.floor(clamped / 1000)
  const second = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minute = totalMinutes % 60
  const hour = Math.floor(totalMinutes / 60)
  return new Time(hour, minute, second, millisecond)
}

export function normalizeTimeIntervals(
  intervals: readonly TimeInterval[],
): readonly TimeInterval[] {
  const clamped: TimeInterval[] = []
  for (const interval of intervals) {
    const startMs = Math.max(0, Math.ceil(interval.startMs))
    const endMs = Math.min(MAX_TIME_MS, Math.floor(interval.endMs))
    if (startMs <= endMs) {
      clamped.push({ startMs, endMs })
    }
  }
  if (clamped.length <= 1) return clamped
  clamped.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
  const merged: TimeInterval[] = [clamped[0]!]
  for (let i = 1; i < clamped.length; i += 1) {
    const next = clamped[i]!
    const prev = merged[merged.length - 1]!
    if (next.startMs <= prev.endMs + 1) {
      merged[merged.length - 1] = {
        startMs: prev.startMs,
        endMs: Math.max(prev.endMs, next.endMs),
      }
    } else {
      merged.push(next)
    }
  }
  return merged
}

export function intersectTimeIntervals(
  a: readonly TimeInterval[],
  b: readonly TimeInterval[],
): readonly TimeInterval[] {
  const left = normalizeTimeIntervals(a)
  const right = normalizeTimeIntervals(b)
  if (left.length === 0 || right.length === 0) return []
  const result: TimeInterval[] = []
  let i = 0
  let j = 0
  while (i < left.length && j < right.length) {
    const curL = left[i]!
    const curR = right[j]!
    const startMs = Math.max(curL.startMs, curR.startMs)
    const endMs = Math.min(curL.endMs, curR.endMs)
    if (startMs <= endMs) {
      result.push({ startMs, endMs })
    }
    if (curL.endMs < curR.endMs) {
      i += 1
    } else {
      j += 1
    }
  }
  return result
}

export function getWindowIntervals(
  minValue?: Time,
  maxValue?: Time,
): readonly TimeInterval[] {
  if (!minValue && !maxValue) return FULL_DAY_INTERVALS
  const minMs = minValue ? timeToMs(minValue) : 0
  const maxMs = maxValue ? timeToMs(maxValue) : MAX_TIME_MS
  if (minMs <= maxMs) {
    return [{ startMs: minMs, endMs: maxMs }]
  }
  return [
    { startMs: 0, endMs: maxMs },
    { startMs: minMs, endMs: MAX_TIME_MS },
  ]
}

export function isTimeInIntervals(
  time: Time,
  intervals: readonly TimeInterval[],
): boolean {
  const ms = timeToMs(time)
  for (const interval of intervals) {
    if (ms >= interval.startMs && ms <= interval.endMs) return true
  }
  return false
}

/** Milliseconds forward on a 24-hour clock, including across midnight. */
export function elapsedTime(start: Time, end: Time) {
  const difference = end.compare(start)
  return difference < 0 ? difference + DAY_MS : difference
}

/** The lower bound anchors a step and can start an overnight window. */
export function isTimeAllowed(time: Time, rules: TimeConstraint) {
  const {
    minValue,
    maxValue,
    minuteStep,
    allowedIntervals,
    isTimeUnavailable,
  } = rules
  const start = minValue ?? new Time()
  const elapsed = elapsedTime(start, time)
  if (
    maxValue ? elapsed > elapsedTime(start, maxValue) : time.compare(start) < 0
  ) {
    return false
  }
  if (allowedIntervals && !isTimeInIntervals(time, allowedIntervals)) {
    return false
  }
  if (
    minuteStep != null &&
    (!Number.isInteger(minuteStep) ||
      minuteStep < 1 ||
      elapsed % (minuteStep * 60_000) !== 0)
  ) {
    return false
  }
  return !isTimeUnavailable?.(time)
}

export interface TimeFieldProps
  extends
    Omit<
      AriaTimeFieldProps<Time>,
      "children" | "className" | "minValue" | "maxValue"
    >,
    TimeRules {
  className?: string
  locale?: string
  focusKey?: string
}

/** A local time edited in locale-aware segments, with native form validation. */
export function TimeField({
  minValue,
  locale,
  maxValue,
  minuteStep,
  isTimeUnavailable,
  validate,
  className,
  focusKey = "time",
  "aria-label": label = "Time",
  ...props
}: TimeFieldProps) {
  const { incomplete, registerIncomplete } = useIncompleteField()
  const overnight = minValue && maxValue && maxValue.compare(minValue) < 0
  const field = (
    <AriaTimeField<Time>
      {...props}
      data-slot="time-field"
      isRequired={incomplete || props.isRequired}
      shouldForceLeadingZeros={
        props.shouldForceLeadingZeros ?? props.hourCycle === 24
      }
      aria-label={props["aria-labelledby"] ? undefined : label}
      minValue={overnight ? undefined : minValue}
      maxValue={overnight ? undefined : maxValue}
      validate={(time) => {
        if (incomplete) return "Complete the time."
        return isTimeAllowed(time, {
          minValue,
          maxValue,
          minuteStep,
          isTimeUnavailable,
        })
          ? validate?.(time)
          : "Choose an available time."
      }}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <TemporalSegments
        registerIncomplete={registerIncomplete}
        focusKey={focusKey}
        className={className}
      />
      <FieldError className="text-sm text-destructive" />
    </AriaTimeField>
  )
  return locale ? <I18nProvider locale={locale}>{field}</I18nProvider> : field
}
