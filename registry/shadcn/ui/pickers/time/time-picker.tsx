"use client"

import { useMemo, type ReactNode } from "react"
import type { Time } from "@internationalized/date"
import { useLocale } from "react-aria-components/I18nProvider"

import {
  TemporalPicker,
  TemporalPickerValue,
  useTemporalPicker,
  type TemporalPickerProps,
} from "@/components/ui/shadcn-extended/temporal-picker"
import {
  isTimeAllowed,
  timeFormatter,
  TimeViewField,
  TimeViewList,
  TimeViewProvider,
  TimeViewSlots,
  TimeViewWheel,
  useTimeViewBinding,
  type TimeOptionsViewProps,
  type TimeRules,
  type TimeViewBindings,
  type TimeViewProps,
  type TimeWheelViewProps,
} from "@/components/ui/shadcn-extended/time-picker-base"

export {
  TemporalPickerApply as TimePickerApply,
  TemporalPickerCancel as TimePickerCancel,
  TemporalPickerClear as TimePickerClear,
  TemporalPickerClose as TimePickerClose,
  TemporalPickerContent as TimePickerContent,
  TemporalPickerDescription as TimePickerDescription,
  TemporalPickerFooter as TimePickerFooter,
  TemporalPickerHeader as TimePickerHeader,
  TemporalPickerPanel as TimePickerPanel,
  TemporalPickerReset as TimePickerReset,
  TemporalPickerTitle as TimePickerTitle,
  TemporalPickerTrigger as TimePickerTrigger,
} from "@/components/ui/shadcn-extended/temporal-picker"

export interface TimePickerProps
  extends Omit<TemporalPickerProps<Time>, "startName" | "endName">, TimeRules {}

export const TimePickerValue = TemporalPickerValue<Time>

function TimePickerViewBridge({
  rules,
  children,
}: {
  readonly rules: TimeRules
  readonly children: ReactNode
}) {
  const picker = useTemporalPicker<Time, Time | null>()
  const binding = useTimeViewBinding({
    rules,
    value: picker.draft,
    onChange: picker.setDraft,
    resetKey: picker.resetKey,
    isDisabled: picker.disabled,
    isReadOnly: picker.readOnly,
    isRequired: picker.required,
    isInvalid: Boolean(picker.error),
    finishOnOptionSelect: true,
  })
  const bindings = useMemo<TimeViewBindings>(
    () => ({ kind: "single", binding }),
    [binding],
  )
  return <TimeViewProvider bindings={bindings}>{children}</TimeViewProvider>
}

/** Choose a local time with segments and an optional grid, list, or scroll wheel. */
export function TimePicker({
  minValue,
  maxValue,
  minuteStep,
  isTimeUnavailable,
  granularity,
  hourCycle,
  children,
  ...props
}: TimePickerProps) {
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
    }),
    [granularity, hourCycle, isTimeUnavailable, maxValue, minValue, minuteStep],
  )
  const format = useMemo(
    () => timeFormatter({ granularity, hourCycle }, resolvedLocale),
    [granularity, hourCycle, resolvedLocale],
  )
  return (
    <TemporalPicker<Time, Time | null>
      {...props}
      slot="time-picker"
      toDraft={(value) => value}
      resolve={(value) =>
        value === null || isTimeAllowed(value, rules)
          ? { value }
          : { value: null, error: "Choose an available time." }
      }
      format={format}
      serialize={(value) => value?.toString() ?? ""}
    >
      <TimePickerViewBridge rules={rules}>{children}</TimePickerViewBridge>
    </TemporalPicker>
  )
}

export type TimePickerFieldProps = TimeViewProps

export function TimePickerField(props: TimePickerFieldProps) {
  return <TimeViewField {...props} />
}

export type TimePickerOptionsProps = TimeOptionsViewProps

export function TimePickerSlots(props: TimePickerOptionsProps) {
  return <TimeViewSlots {...props} />
}

export function TimePickerList(props: TimePickerOptionsProps) {
  return <TimeViewList {...props} />
}

export type TimePickerWheelProps = TimeWheelViewProps

export function TimePickerWheel(props: TimePickerWheelProps) {
  return <TimeViewWheel {...props} />
}
