"use client"

import { use } from "react"
import { DateFormatter, type CalendarDate } from "@internationalized/date"
import { useLocale } from "react-aria-components/I18nProvider"
import type { RangeValue } from "react-aria-components/RangeCalendar"

import {
  RangeCalendarAdapter,
  DateRulesContext,
  type CalendarViewProps,
  type DateViewProps,
} from "@/components/ui/shadcn-extended/calendar-adapter"
import {
  DateField,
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

export function DateRangePicker({
  minValue,
  maxValue,
  isDateUnavailable,
  ...props
}: DateRangePickerProps) {
  const { locale } = useLocale()
  const rules = { minValue, maxValue, isDateUnavailable }
  const formatter = new DateFormatter(props.locale ?? locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  })
  return (
    <DateRulesContext value={rules}>
      <TemporalPicker<DateRange, Draft>
        {...props}
        slot="date-range-picker"
        toDraft={(value) => value ?? { start: null, end: null }}
        resolve={(draft) => resolveRange(draft, rules)}
        format={({ start, end }) =>
          formatter.formatRange(start.toDate("UTC"), end.toDate("UTC"))
        }
        serialize={(range) => [
          range?.start.toString() ?? "",
          range?.end.toString() ?? "",
        ]}
      />
    </DateRulesContext>
  )
}

export interface DateRangePickerFieldProps extends DateViewProps {
  bound: "start" | "end"
}

export function DateRangePickerField({
  bound,
  ...props
}: DateRangePickerFieldProps) {
  const { draft, setDraft, disabled, readOnly, required, resetKey } =
    useTemporalPicker<DateRange, Draft>()
  return (
    <DateField
      key={resetKey}
      aria-label={bound === "start" ? "Start date" : "End date"}
      {...props}
      {...use(DateRulesContext)}
      focusKey={`date-${bound}`}
      value={draft[bound]}
      onChange={(date) => setDraft({ ...draft, [bound]: date })}
      validationBehavior="aria"
      isDisabled={disabled}
      isReadOnly={readOnly}
      isRequired={required}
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
      {...use(DateRulesContext)}
      value={start && end && start.compare(end) <= 0 ? { start, end } : null}
      onChange={(dates) => setDraft(dates, true)}
      isDisabled={disabled}
      isReadOnly={readOnly}
    />
  )
}
