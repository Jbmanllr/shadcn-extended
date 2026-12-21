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
  createTimeRangePolicy,
  timeFormatter,
  TimeViewField,
  TimeViewList,
  TimeViewProvider,
  TimeViewSlots,
  TimeViewWheel,
  useTimeViewBinding,
  type TimeOptionsViewProps,
  type TimeRange,
  type TimeRangeDraft,
  type TimeRangePolicy,
  type TimeRangeRules,
  type TimeViewBindings,
  type TimeViewProps,
  type TimeWheelViewProps,
} from "@/components/ui/shadcn-extended/time-picker-base"

export type { TimeRange }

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

export interface TimeRangePickerProps
  extends Omit<TemporalPickerProps<TimeRange>, "name">, TimeRangeRules {}

export const TimeRangePickerValue = TemporalPickerValue<TimeRange>

function TimeRangeViewBridge({
  rules,
  policy,
  children,
}: {
  readonly rules: TimeRangeRules
  readonly policy: TimeRangePolicy
  readonly children: ReactNode
}) {
  const picker = useTemporalPicker<TimeRange, TimeRangeDraft>()
  const { start, end } = picker.draft
  const { setDraft } = picker

  const endAllowedIntervals = useMemo(
    () => (start ? policy.getEndAllowedIntervals(start) : undefined),
    [policy, start],
  )
  const handleStartChange = useCallback(
    (time: Time | null, finish: boolean) =>
      setDraft((current) => ({ ...current, start: time }), finish),
    [setDraft],
  )
  const handleEndChange = useCallback(
    (time: Time | null, finish: boolean) =>
      setDraft((current) => ({ ...current, end: time }), finish),
    [setDraft],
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
    <TemporalPicker<TimeRange, TimeRangeDraft>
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
