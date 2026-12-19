"use client"

import {
  toCalendarDate,
  type CalendarDate,
  type DateValue,
} from "@internationalized/date"
import {
  DateField as AriaDateField,
  FieldError,
  type DateFieldProps as AriaDateFieldProps,
} from "react-aria-components/DateField"
import { I18nProvider } from "react-aria-components/I18nProvider"

import {
  TemporalSegments,
  useIncompleteField,
} from "@/components/ui/shadcn-extended/temporal-segments"

export interface DateRules {
  minValue?: CalendarDate
  maxValue?: CalendarDate
  isDateUnavailable?: (date: CalendarDate) => boolean
}

export function isDateAllowed(date: CalendarDate, rules: DateRules) {
  return (
    (!rules.minValue || date.compare(rules.minValue) >= 0) &&
    (!rules.maxValue || date.compare(rules.maxValue) <= 0) &&
    !rules.isDateUnavailable?.(date)
  )
}

export function adaptCalendarDateUnavailable(
  isDateUnavailable: ((date: CalendarDate) => boolean) | undefined,
): ((date: DateValue) => boolean) | undefined {
  return isDateUnavailable
    ? (date) => isDateUnavailable(toCalendarDate(date))
    : undefined
}

export interface DateFieldProps
  extends
    Omit<
      AriaDateFieldProps<CalendarDate>,
      | "children"
      | "className"
      | "granularity"
      | "hourCycle"
      | "hideTimeZone"
      | keyof DateRules
    >,
    DateRules {
  locale?: string
  className?: string
  focusKey?: string
}

export function DateField({
  locale,
  className,
  focusKey = "date",
  "aria-label": label = "Date",
  isDateUnavailable,
  ...props
}: DateFieldProps) {
  const { incomplete, registerIncomplete } = useIncompleteField()
  const field = (
    <AriaDateField<CalendarDate>
      {...props}
      data-slot="date-field"
      isRequired={incomplete || props.isRequired}
      validate={incomplete ? () => "Complete the date." : props.validate}
      aria-label={props["aria-labelledby"] ? undefined : label}
      isDateUnavailable={adaptCalendarDateUnavailable(isDateUnavailable)}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <TemporalSegments
        registerIncomplete={registerIncomplete}
        focusKey={focusKey}
        className={className}
      />
      <FieldError className="text-sm text-destructive" />
    </AriaDateField>
  )
  return locale ? <I18nProvider locale={locale}>{field}</I18nProvider> : field
}
