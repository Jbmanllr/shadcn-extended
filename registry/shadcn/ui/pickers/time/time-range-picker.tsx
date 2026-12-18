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

const MAX_DURATION_SECONDS = MAX_TIME_MS / 1000

interface TimeRangePolicy {
  readonly getEndAllowedIntervals: (start: Time) => readonly TimeInterval[]
  readonly resolve: (draft: Draft) => {
    readonly value: TimeRange | null
    readonly error?: string
  }
}

function resolveMinDurationMs(minDurationSeconds: number): number {
  if (Number.isNaN(minDurationSeconds) || minDurationSeconds <= 0) return 0
  if (minDurationSeconds > MAX_DURATION_SECONDS) return DAY_MS
  let ms = Math.min(DAY_MS, Math.max(0, Math.ceil(minDurationSeconds * 1000)))
  while (ms > 0 && (ms - 1) / 1000 >= minDurationSeconds) ms -= 1
  while (ms < DAY_MS && ms / 1000 < minDurationSeconds) ms += 1
  return ms
}

function resolveMaxDurationMs(maxDurationSeconds: number | undefined): number {
  if (maxDurationSeconds == null || Number.isNaN(maxDurationSeconds)) {
    return MAX_TIME_MS
  }
  if (maxDurationSeconds < 0) return -1
  if (maxDurationSeconds >= MAX_DURATION_SECONDS) return MAX_TIME_MS
  let ms = Math.min(
    MAX_TIME_MS,
    Math.max(-1, Math.floor(maxDurationSeconds * 1000)),
  )
  while (ms < MAX_TIME_MS && (ms + 1) / 1000 <= maxDurationSeconds) ms += 1
  while (ms >= 0 && ms / 1000 > maxDurationSeconds) ms -= 1
  return ms
}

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

/**
 * Single owner for Time Range ordering, Overnight Window semantics, exact
 * millisecond duration bounds, eligible end intervals, and commit validation.
 */
function createTimeRangePolicy(rules: RangeRules): TimeRangePolicy {
  const {
    minValue,
    maxValue,
    allowOvernight = false,
    minDurationSeconds = 1,
    maxDurationSeconds,
  } = rules
  const minDurMs = resolveMinDurationMs(minDurationSeconds)
  const maxDurMs = resolveMaxDurationMs(maxDurationSeconds)
  const overnightWindow =
    minValue != null && maxValue != null && maxValue.compare(minValue) < 0
      ? {
          minValue,
          minMs: timeToMs(minValue),
          spanMs: elapsedTime(minValue, maxValue),
        }
      : null

  const isReversed = (start: Time, end: Time): boolean => {
    if (overnightWindow) {
      return (
        elapsedTime(overnightWindow.minValue, end) <
        elapsedTime(overnightWindow.minValue, start)
      )
    }
    return !allowOvernight && end.compare(start) < 0
  }

  const getEndAllowedIntervals = (start: Time): readonly TimeInterval[] => {
    if (minDurMs > maxDurMs) return []
    if (overnightWindow) {
      const startOffset = elapsedTime(overnightWindow.minValue, start)
      const lo = startOffset + minDurMs
      const hi = Math.min(overnightWindow.spanMs, startOffset + maxDurMs)
      if (lo > hi) return []
      return normalizeWrappedSpan(
        overnightWindow.minMs + lo,
        overnightWindow.minMs + hi,
      )
    }
    const startMs = timeToMs(start)
    if (!allowOvernight) {
      const lo = startMs + minDurMs
      const hi = Math.min(MAX_TIME_MS, startMs + maxDurMs)
      return lo <= hi ? [{ startMs: lo, endMs: hi }] : []
    }
    return normalizeWrappedSpan(startMs + minDurMs, startMs + maxDurMs)
  }

  const resolve = ({ start, end }: Draft) => {
    if (!start && !end) return { value: null }
    if (!start || !end) {
      return {
        value: null,
        error: start ? "Choose an end time." : "Choose a start time.",
      }
    }
    if (!isTimeAllowed(start, rules) || !isTimeAllowed(end, rules)) {
      return { value: null, error: "Choose available start and end times." }
    }
    if (isReversed(start, end)) {
      return { value: null, error: "Choose an end time after the start." }
    }
    const durationMs = elapsedTime(start, end)
    if (durationMs < minDurMs) {
      return { value: null, error: "Choose a longer time range." }
    }
    if (durationMs > maxDurMs) {
      return { value: null, error: "Choose a shorter time range." }
    }
    return { value: { start, end } }
  }

  return { getEndAllowedIntervals, resolve }
}

function TimeRangeViewBridge({
  rules,
  policy,
  children,
}: {
  readonly rules: RangeRules
  readonly policy: TimeRangePolicy
  readonly children: ReactNode
}) {
  const picker = useTemporalPicker<TimeRange, Draft>()
  const { start, end } = picker.draft
  const { setDraft } = picker

  const endAllowedIntervals = useMemo(
    () => (start ? policy.getEndAllowedIntervals(start) : undefined),
    [policy, start],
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
  const policy = useMemo(() => createTimeRangePolicy(rules), [rules])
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
      resolve={policy.resolve}
      format={format}
      serialize={(range) => [
        range?.start.toString() ?? "",
        range?.end.toString() ?? "",
      ]}
    >
      <TimeRangeViewBridge rules={rules} policy={policy}>
        {children}
      </TimeRangeViewBridge>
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
