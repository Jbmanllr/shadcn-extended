"use client"

import { use } from "react"
import { DateFormatter, type CalendarDate } from "@internationalized/date"
import { useLocale } from "react-aria-components/I18nProvider"

import {
  CalendarAdapter,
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
  TemporalPickerTrigger as DatePickerTrigger,
  TemporalPickerContent as DatePickerContent,
  TemporalPickerPanel as DatePickerPanel,
  TemporalPickerHeader as DatePickerHeader,
  TemporalPickerTitle as DatePickerTitle,
  TemporalPickerDescription as DatePickerDescription,
  TemporalPickerApply as DatePickerApply,
  TemporalPickerCancel as DatePickerCancel,
  TemporalPickerClear as DatePickerClear,
  TemporalPickerReset as DatePickerReset,
  TemporalPickerFooter as DatePickerFooter,
  TemporalPickerClose as DatePickerClose,
} from "@/components/ui/shadcn-extended/temporal-picker"

export const DatePickerValue = TemporalPickerValue<CalendarDate>

export interface DatePickerProps
  extends
    Omit<TemporalPickerProps<CalendarDate>, "startName" | "endName">,
    DateRules {}

export function DatePicker({
  minValue,
  maxValue,
  isDateUnavailable,
  ...props
}: DatePickerProps) {
  const { locale } = useLocale()
  const rules = { minValue, maxValue, isDateUnavailable }
  const formatter = new DateFormatter(props.locale ?? locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  })
  return (
    <DateRulesContext value={rules}>
      <TemporalPicker<CalendarDate, CalendarDate | null>
        {...props}
        slot="date-picker"
        toDraft={(value) => value}
        resolve={(value) =>
          value && !isDateAllowed(value, rules)
            ? { value: null, error: "Choose an available date." }
            : { value }
        }
        format={(date) => formatter.format(date.toDate("UTC"))}
        serialize={(date) => date?.toString() ?? ""}
      />
    </DateRulesContext>
  )
}

export function DatePickerField(props: DateViewProps) {
  const { draft, setDraft, disabled, readOnly, required, resetKey } =
    useTemporalPicker<CalendarDate, CalendarDate | null>()
  return (
    <DateField
      key={resetKey}
      {...props}
      {...use(DateRulesContext)}
      value={draft}
      onChange={(date) => setDraft(date)}
      validationBehavior="aria"
      isDisabled={disabled}
      isReadOnly={readOnly}
      isRequired={required}
    />
  )
}

export function DatePickerCalendar(props: CalendarViewProps) {
  const { draft, setDraft, disabled, readOnly, resetKey } = useTemporalPicker<
    CalendarDate,
    CalendarDate | null
  >()
  return (
    <CalendarAdapter
      key={resetKey}
      {...props}
      {...use(DateRulesContext)}
      value={draft}
      onChange={(date) => setDraft(date, true)}
      isDisabled={disabled}
      isReadOnly={readOnly}
    />
  )
}
