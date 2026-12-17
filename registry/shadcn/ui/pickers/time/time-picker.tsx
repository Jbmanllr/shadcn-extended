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

const RulesContext = createContext<TimeRules>({})

/** Choose a local time with segments and an optional grid, list, or scroll wheel. */
export function TimePicker({
  minValue,
  maxValue,
  minuteStep,
  isTimeUnavailable,
  granularity,
  hourCycle,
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
    <RulesContext value={rules}>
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
      />
    </RulesContext>
  )
}

function useTimeControl() {
  const rules = use(RulesContext)
  const picker = useTemporalPicker<Time, Time | null>()
  return {
    ...rules,
    value: picker.draft,
    onChange: picker.setDraft,
    isInvalid: Boolean(picker.error),
    isDisabled: picker.disabled,
    isReadOnly: picker.readOnly,
    isRequired: picker.required,
    resetKey: picker.resetKey,
  }
}

export type TimePickerFieldProps = TimeViewProps

export function TimePickerField(props: TimePickerFieldProps) {
  const { resetKey, ...control } = useTimeControl()
  return <TimeFieldControl key={resetKey} {...control} {...props} />
}

export type TimePickerOptionsProps = TimeOptionsViewProps

function Options({
  layout,
  ...props
}: TimePickerOptionsProps & { layout: "grid" | "stack" }) {
  const { resetKey, onChange, ...control } = useTimeControl()
  return (
    <TimeOptions
      key={resetKey}
      {...control}
      {...props}
      layout={layout}
      onChange={(time) => onChange(time, true)}
    />
  )
}

export function TimePickerSlots(props: TimePickerOptionsProps) {
  return <Options {...props} layout="grid" />
}

export function TimePickerList(props: TimePickerOptionsProps) {
  return <Options {...props} layout="stack" />
}

export type TimePickerWheelProps = TimeWheelViewProps

export function TimePickerWheel(props: TimePickerWheelProps) {
  const { resetKey, ...control } = useTimeControl()
  return <TimeWheel key={resetKey} {...control} {...props} />
}
