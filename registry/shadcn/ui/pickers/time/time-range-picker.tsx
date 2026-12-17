"use client"

import { useCallback, useMemo, type ReactNode } from "react"
import type { Time } from "@internationalized/date"
import { useLocale } from "react-aria-components/I18nProvider"

import {
  TemporalPicker,
  TemporalPickerValue,
  useTemporalPicker,
  type TemporalPickerProps,
} from "@/components/ui/shadcn-extended/temporal-picker"
import {
  DAY_MS,
  elapsedTime,
  isTimeAllowed,
  MAX_TIME_MS,
  normalizeTimeIntervals,
  timeFormatter,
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
  TemporalPickerApply as TimeRangePickerApply,
  TemporalPickerCancel as TimeRangePickerCancel,
  TemporalPickerClear as TimeRangePickerClear,
  TemporalPickerClose as TimeRangePickerClose,
  TemporalPickerContent as TimeRangePickerContent,
  TemporalPickerDescription as TimeRangePickerDescription,
  TemporalPickerFooter as TimeRangePickerFooter,
  TemporalPickerHeader as TimeRangePickerHeader,
  TemporalPickerPanel as TimeRangePickerPanel,
  TemporalPickerReset as TimeRangePickerReset,
  TemporalPickerTitle as TimeRangePickerTitle,
  TemporalPickerTrigger as TimeRangePickerTrigger,
} from "@/components/ui/shadcn-extended/temporal-picker"

export interface TimeRange {
  start: Time
  end: Time
}

interface Draft {
  start: Time | null
  end: Time | null
}

interface RangeRules extends TimeRules {
  minDurationSeconds?: number
  maxDurationSeconds?: number
  allowOvernight?: boolean
}

export interface TimeRangePickerProps
  extends Omit<TemporalPickerProps<TimeRange>, "name">, RangeRules {}

export const TimeRangePickerValue = TemporalPickerValue<TimeRange>

function normalizeWrappedSpan(
  rawStart: number,
  rawEnd: number,
): readonly TimeInterval[] {
  if (rawEnd < DAY_MS) {
    return [{ startMs: rawStart, endMs: rawEnd }]
  }
  if (rawStart >= DAY_MS) {
    return [{ startMs: rawStart - DAY_MS, endMs: rawEnd - DAY_MS }]
  }
  return normalizeTimeIntervals([
    { startMs: 0, endMs: rawEnd - DAY_MS },
    { startMs: rawStart, endMs: MAX_TIME_MS },
  ])
}

/** Narrow monotonic end-bound clock intervals for a chosen start time and duration policy. */
function getEndBoundAllowedIntervals(
  start: Time,
  rules: RangeRules,
): readonly TimeInterval[] {
  const {
    minValue,
    maxValue,
    allowOvernight,
    minDurationSeconds = 1,
    maxDurationSeconds,
  } = rules
  if (minDurationSeconds >= 86_400) return []
  if (maxDurationSeconds != null && maxDurationSeconds < 0) return []

  const minDurMs = Number.isNaN(minDurationSeconds)
    ? 0
    : Math.max(0, Math.ceil(minDurationSeconds * 1000))
  const maxDurMs =
    maxDurationSeconds == null || Number.isNaN(maxDurationSeconds)
      ? MAX_TIME_MS
      : Math.min(MAX_TIME_MS, Math.floor(maxDurationSeconds * 1000))
  if (minDurMs > maxDurMs) return []

  const wraps = Boolean(minValue && maxValue && maxValue.compare(minValue) < 0)
  if (wraps && minValue && maxValue) {
    const minMs = timeToMs(minValue)
    const windowSpan = elapsedTime(minValue, maxValue)
    const startOffset = elapsedTime(minValue, start)
    const lo = startOffset + minDurMs
    const hi = Math.min(windowSpan, startOffset + maxDurMs)
    if (lo > hi) return []
    return normalizeWrappedSpan(minMs + lo, minMs + hi)
  }

  const startMs = timeToMs(start)
  if (!allowOvernight) {
    const lo = startMs + minDurMs
    const hi = Math.min(MAX_TIME_MS, startMs + maxDurMs)
    return lo <= hi ? [{ startMs: lo, endMs: hi }] : []
  }
  return normalizeWrappedSpan(startMs + minDurMs, startMs + maxDurMs)
}

function durationError({ start, end }: TimeRange, rules: RangeRules) {
  const {
    minValue,
    maxValue,
    allowOvernight,
    minDurationSeconds = 1,
    maxDurationSeconds,
  } = rules
  const wraps = minValue && maxValue && maxValue.compare(minValue) < 0
  const reversed = wraps
    ? elapsedTime(minValue, end) < elapsedTime(minValue, start)
    : !allowOvernight && end.compare(start) < 0
  if (reversed) return "Choose an end time after the start."
  const seconds = elapsedTime(start, end) / 1000
  if (seconds < minDurationSeconds) return "Choose a longer time range."
  if (maxDurationSeconds != null && seconds > maxDurationSeconds)
    return "Choose a shorter time range."
}

function resolveTimeRange({ start, end }: Draft, rules: RangeRules) {
  if (!start && !end) return { value: null }
  if (!start || !end)
    return {
      value: null,
      error: start ? "Choose an end time." : "Choose a start time.",
    }
  if (!isTimeAllowed(start, rules) || !isTimeAllowed(end, rules)) {
    return { value: null, error: "Choose available start and end times." }
  }
  const error = durationError({ start, end }, rules)
  return error ? { value: null, error } : { value: { start, end } }
}

function TimeRangeViewBridge({
  rules,
  children,
}: {
  readonly rules: RangeRules
  readonly children: ReactNode
}) {
  const picker = useTemporalPicker<TimeRange, Draft>()
  const { start, end } = picker.draft
  const { setDraft } = picker

  const endAllowedIntervals = useMemo(
    () => (start ? getEndBoundAllowedIntervals(start, rules) : undefined),
    [rules, start],
  )
  const handleStartChange = useCallback(
    (time: Time | null, finish: boolean) =>
      setDraft({ start: time, end }, finish),
    [end, setDraft],
  )
  const handleEndChange = useCallback(
    (time: Time | null, finish: boolean) =>
      setDraft({ start, end: time }, finish),
    [setDraft, start],
  )

  const invalid = Boolean(picker.error)
  const startBinding = useTimeViewBinding({
    rules,
    value: start,
    onChange: handleStartChange,
    resetKey: picker.resetKey,
    isDisabled: picker.disabled,
    isReadOnly: picker.readOnly,
    isRequired: picker.required,
    isInvalid: invalid,
    focusKey: "time-start",
    "aria-label": "Start time",
    finishOnOptionSelect: false,
  })
  const endBinding = useTimeViewBinding({
    rules,
    allowedIntervals: endAllowedIntervals,
    value: end,
    onChange: handleEndChange,
    resetKey: picker.resetKey,
    isDisabled: picker.disabled,
    isReadOnly: picker.readOnly,
    isRequired: picker.required,
    isInvalid: invalid,
    focusKey: "time-end",
    "aria-label": "End time",
    finishOnOptionSelect: true,
  })
  const bindings = useMemo<TimeViewBindings>(
    () => ({ kind: "range", start: startBinding, end: endBinding }),
    [endBinding, startBinding],
  )
  return <TimeViewProvider bindings={bindings}>{children}</TimeViewProvider>
}

/** A pair of local times, committed together once both endpoints are valid. */
export function TimeRangePicker({
  minValue,
  maxValue,
  minuteStep,
  isTimeUnavailable,
  granularity,
  hourCycle,
  minDurationSeconds,
  maxDurationSeconds,
  allowOvernight,
  children,
  ...props
}: TimeRangePickerProps) {
  const { locale } = useLocale()
  const resolvedLocale = props.locale ?? locale
  const rules = useMemo(
    () => ({
      minValue,
      maxValue,
      minuteStep,
      isTimeUnavailable,
      granularity,
      hourCycle,
      minDurationSeconds,
      maxDurationSeconds,
      allowOvernight,
    }),
    [
      allowOvernight,
      granularity,
      hourCycle,
      isTimeUnavailable,
      maxDurationSeconds,
      maxValue,
      minDurationSeconds,
      minValue,
      minuteStep,
    ],
  )
  const format = useMemo(() => {
    const formatTime = timeFormatter({ granularity, hourCycle }, resolvedLocale)
    return ({ start, end }: TimeRange) =>
      `${formatTime(start)} – ${formatTime(end)}${end.compare(start) < 0 ? " (+1d)" : ""}`
  }, [granularity, hourCycle, resolvedLocale])
  return (
    <TemporalPicker<TimeRange, Draft>
      {...props}
      slot="time-range-picker"
      toDraft={(range) => range ?? { start: null, end: null }}
      resolve={(draft) => resolveTimeRange(draft, rules)}
      format={format}
      serialize={(range) => [
        range?.start.toString() ?? "",
        range?.end.toString() ?? "",
      ]}
    >
      <TimeRangeViewBridge rules={rules}>{children}</TimeRangeViewBridge>
    </TemporalPicker>
  )
}

export interface TimeRangePickerFieldProps extends TimeViewProps {
  bound: keyof TimeRange
}

export function TimeRangePickerField(props: TimeRangePickerFieldProps) {
  return <TimeViewField {...props} />
}

export interface TimeRangePickerOptionsProps extends TimeOptionsViewProps {
  bound: keyof TimeRange
}

export function TimeRangePickerSlots(props: TimeRangePickerOptionsProps) {
  return <TimeViewSlots {...props} />
}

export function TimeRangePickerList(props: TimeRangePickerOptionsProps) {
  return <TimeViewList {...props} />
}

export interface TimeRangePickerWheelProps extends TimeWheelViewProps {
  bound: keyof TimeRange
}

export function TimeRangePickerWheel(props: TimeRangePickerWheelProps) {
  return <TimeViewWheel {...props} />
}
