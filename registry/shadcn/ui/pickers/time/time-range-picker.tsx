"use client"

import { createContext, use, useMemo } from "react"
import type { Time } from "@internationalized/date"
import { useLocale } from "react-aria-components/I18nProvider"

import {
  TemporalPicker,
  TemporalPickerValue,
  useTemporalPicker,
  type TemporalPickerProps,
} from "@/components/ui/shadcn-extended/temporal-picker"
import {
  elapsedTime,
  isTimeAllowed,
  TimeFieldControl,
  timeFormatter,
  TimeOptions,
  TimeWheel,
  type TimeOptionsViewProps,
  type TimeRules,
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

const RulesContext = createContext<RangeRules>({})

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
    <RulesContext value={rules}>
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
      />
    </RulesContext>
  )
}

export interface TimeRangePickerFieldProps extends TimeViewProps {
  bound: keyof TimeRange
}

function useBoundControl(bound: keyof TimeRange) {
  const rules = use(RulesContext)
  const picker = useTemporalPicker<TimeRange, Draft>()
  const { minValue, maxValue, minuteStep, hourCycle, granularity } = rules
  const { start } = picker.draft
  return {
    minValue,
    maxValue,
    minuteStep,
    hourCycle,
    granularity,
    focusKey: `time-${bound}`,
    "aria-label": bound === "start" ? "Start time" : "End time",
    isDisabled: picker.disabled,
    isReadOnly: picker.readOnly,
    isRequired: picker.required,
    resetKey: picker.resetKey,
    value: picker.draft[bound],
    isTimeUnavailable: (time: Time) =>
      rules.isTimeUnavailable?.(time) ||
      Boolean(
        bound === "end" && start && durationError({ start, end: time }, rules),
      ),
    onChange: (time: Time | null, finish = false) =>
      picker.setDraft({ ...picker.draft, [bound]: time }, finish),
  }
}

export function TimeRangePickerField({
  bound,
  ...props
}: TimeRangePickerFieldProps) {
  const { resetKey, ...control } = useBoundControl(bound)
  return <TimeFieldControl key={resetKey} {...control} {...props} />
}

export interface TimeRangePickerOptionsProps extends TimeOptionsViewProps {
  bound: keyof TimeRange
}

function Options({
  layout,
  bound,
  ...props
}: TimeRangePickerOptionsProps & { layout: "grid" | "stack" }) {
  const { resetKey, onChange, ...control } = useBoundControl(bound)
  return (
    <TimeOptions
      key={resetKey}
      {...control}
      {...props}
      layout={layout}
      onChange={(time) => onChange(time, bound === "end")}
    />
  )
}

export function TimeRangePickerSlots(props: TimeRangePickerOptionsProps) {
  return <Options {...props} layout="grid" />
}

export function TimeRangePickerList(props: TimeRangePickerOptionsProps) {
  return <Options {...props} layout="stack" />
}

export interface TimeRangePickerWheelProps extends TimeWheelViewProps {
  bound: keyof TimeRange
}

export function TimeRangePickerWheel({
  bound,
  ...props
}: TimeRangePickerWheelProps) {
  const { resetKey, onChange, ...control } = useBoundControl(bound)
  return (
    <TimeWheel
      key={resetKey}
      {...control}
      {...props}
      onChange={(time) => onChange(time, false)}
    />
  )
}
