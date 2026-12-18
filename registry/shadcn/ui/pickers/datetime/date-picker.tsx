"use client"

import { createContext, use, useMemo } from "react"
import { DateFormatter, type CalendarDate } from "@internationalized/date"
import { useLocale } from "react-aria-components/I18nProvider"

import {
  CalendarAdapter,
  DateFieldControl,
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

const RulesContext = createContext<DateRules>({})

export function DatePicker({
  minValue,
  maxValue,
  isDateUnavailable,
  ...props
}: DatePickerProps) {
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
    return (date: CalendarDate) => formatter.format(date.toDate("UTC"))
  }, [resolvedLocale])
  return (
    <RulesContext value={rules}>
      <TemporalPicker<CalendarDate, CalendarDate | null>
        {...props}
        slot="date-picker"
        toDraft={(value) => value}
        resolve={(value) =>
          value && !isDateAllowed(value, rules)
            ? { value: null, error: "Choose an available date." }
            : { value }
        }
        format={format}
        serialize={(date) => date?.toString() ?? ""}
      />
    </RulesContext>
  )
}

export function DatePickerField(props: DateViewProps) {
  const { draft, setDraft, error, disabled, readOnly, required, resetKey } =
    useTemporalPicker<CalendarDate, CalendarDate | null>()
  return (
    <DateFieldControl
      key={resetKey}
      {...props}
      {...use(RulesContext)}
      value={draft}
      onChange={(date) => setDraft(date)}
      isDisabled={disabled}
      isReadOnly={readOnly}
      isRequired={required}
      isInvalid={Boolean(error)}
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
      {...use(RulesContext)}
      value={draft}
      onChange={(date) => setDraft(date, true)}
      isDisabled={disabled}
      isReadOnly={readOnly}
    />
  )
}
