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

const DAY_MS = 86_400_000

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

export function timeToMs(time: Time): number {
  return (
    ((time.hour * 60 + time.minute) * 60 + time.second) * 1000 +
    time.millisecond
  )
}

function isTimeInIntervals(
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
