"use client"

import { createContext, use, useMemo } from "react"
import { DateFormatter, type CalendarDate } from "@internationalized/date"
import { useLocale } from "react-aria-components/I18nProvider"
import type { RangeValue } from "react-aria-components/RangeCalendar"

import {
  DateFieldControl,
  RangeCalendarAdapter,
  type CalendarViewProps,
  type DateViewProps,
} from "@/components/ui/shadcn-extended/calendar-adapter"
import {
  isDateAllowed,
  type DateRules,
} from "@/components/ui/shadcn-extended/date-field"
import {
  TemporalPicker,
  TemporalPickerValue,
  useTemporalPicker,
  type TemporalPickerProps,
} from "@/components/ui/shadcn-extended/temporal-picker"

export {
  TemporalPickerTrigger as DateRangePickerTrigger,
  TemporalPickerContent as DateRangePickerContent,
  TemporalPickerPanel as DateRangePickerPanel,
  TemporalPickerHeader as DateRangePickerHeader,
  TemporalPickerTitle as DateRangePickerTitle,
  TemporalPickerDescription as DateRangePickerDescription,
  TemporalPickerApply as DateRangePickerApply,
  TemporalPickerCancel as DateRangePickerCancel,
  TemporalPickerClear as DateRangePickerClear,
  TemporalPickerReset as DateRangePickerReset,
  TemporalPickerFooter as DateRangePickerFooter,
  TemporalPickerClose as DateRangePickerClose,
} from "@/components/ui/shadcn-extended/temporal-picker"

export const DateRangePickerValue = TemporalPickerValue<DateRange>

export type DateRange = RangeValue<CalendarDate>
type Draft = RangeValue<CalendarDate | null>

export interface DateRangePickerProps
  extends Omit<TemporalPickerProps<DateRange>, "name">, DateRules {}

function resolveRange({ start, end }: Draft, rules: DateRules) {
  if (!start && !end) return { value: null }
  if (!start || !end) return { value: null, error: "Choose both dates." }
  if (start.compare(end) > 0)
    return {
      value: null,
      error: "The end date must be on or after the start date.",
    }
  if (!isDateAllowed(start, rules) || !isDateAllowed(end, rules)) {
    return { value: null, error: "Choose available dates." }
  }
  // RangeCalendar enforces contiguity itself. Segmented edits must obey the same rule.
  if (rules.isDateUnavailable) {
    for (
      let day = start.add({ days: 1 });
      day.compare(end) < 0;
      day = day.add({ days: 1 })
    ) {
      if (rules.isDateUnavailable(day))
        return { value: null, error: "The range contains unavailable dates." }
    }
  }
  return { value: { start, end } }
}

const RulesContext = createContext<DateRules>({})

export function DateRangePicker({
  minValue,
  maxValue,
  isDateUnavailable,
  ...props
}: DateRangePickerProps) {
  const { locale } = useLocale()
  const resolvedLocale = props.locale ?? locale
  const rules = useMemo<DateRules>(
    () => ({ minValue, maxValue, isDateUnavailable }),
    [isDateUnavailable, maxValue, minValue],
  )
  const format = useMemo(() => {
    const formatter = new DateFormatter(resolvedLocale, {
      dateStyle: "medium",
      timeZone: "UTC",
    })
    return ({ start, end }: DateRange) =>
      formatter.formatRange(start.toDate("UTC"), end.toDate("UTC"))
  }, [resolvedLocale])
  return (
    <RulesContext value={rules}>
      <TemporalPicker<DateRange, Draft>
        {...props}
        slot="date-range-picker"
        toDraft={(value) => value ?? { start: null, end: null }}
        resolve={(draft) => resolveRange(draft, rules)}
        format={format}
        serialize={(range) => [
          range?.start.toString() ?? "",
          range?.end.toString() ?? "",
        ]}
      />
    </RulesContext>
  )
}

export interface DateRangePickerFieldProps extends DateViewProps {
  bound: "start" | "end"
}

export function DateRangePickerField({
  bound,
  ...props
}: DateRangePickerFieldProps) {
  const { draft, setDraft, error, disabled, readOnly, required, resetKey } =
    useTemporalPicker<DateRange, Draft>()
  return (
    <DateFieldControl
      key={resetKey}
      aria-label={bound === "start" ? "Start date" : "End date"}
      {...props}
      {...use(RulesContext)}
      focusKey={`date-${bound}`}
      value={draft[bound]}
      onChange={(date) =>
        setDraft((current) => ({ ...current, [bound]: date }))
      }
      isDisabled={disabled}
      isReadOnly={readOnly}
      isRequired={required}
      isInvalid={Boolean(error)}
    />
  )
}

export function DateRangePickerCalendar(props: CalendarViewProps) {
  const { draft, setDraft, disabled, readOnly, resetKey } = useTemporalPicker<
    DateRange,
    Draft
  >()
  const { start, end } = draft
  return (
    <RangeCalendarAdapter
      key={resetKey}
      {...props}
      {...use(RulesContext)}
      value={start && end && start.compare(end) <= 0 ? { start, end } : null}
      onChange={(dates) => setDraft(dates, true)}
      isDisabled={disabled}
      isReadOnly={readOnly}
    />
  )
}
