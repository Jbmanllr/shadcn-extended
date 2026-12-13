"use client"

import { parseDate } from "@internationalized/date"
import { CalendarRangeIcon } from "lucide-react"

import { Field, FieldTitle } from "@/components/ui/field"
import {
  DateRangePicker,
  DateRangePickerApply,
  DateRangePickerCalendar,
  DateRangePickerCancel,
  DateRangePickerContent,
  DateRangePickerField,
  DateRangePickerTrigger,
  DateRangePickerValue,
} from "@/components/ui/shadcn-extended/date-range-picker"

export function DateRangePickerDemo() {
  return (
    <DateRangePicker
      locale="en-GB"
      commitMode="staged"
      defaultValue={{
        start: parseDate("2027-06-14"),
        end: parseDate("2027-06-18"),
      }}
    >
      <Field className="max-w-xs">
        <FieldTitle>Travel dates</FieldTitle>
        <DateRangePickerTrigger>
          <CalendarRangeIcon data-icon="inline-start" />
          <DateRangePickerValue placeholder="Choose travel dates" />
        </DateRangePickerTrigger>
      </Field>
      <DateRangePickerContent aria-label="Travel dates" className="w-80">
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldTitle>Arrival</FieldTitle>
            <DateRangePickerField bound="start" aria-label="Arrival" />
          </Field>
          <Field>
            <FieldTitle>Departure</FieldTitle>
            <DateRangePickerField bound="end" aria-label="Departure" />
          </Field>
        </div>
        <DateRangePickerCalendar aria-label="Travel dates" />
        <div className="flex justify-end gap-2">
          <DateRangePickerCancel>Cancel</DateRangePickerCancel>
          <DateRangePickerApply>Apply</DateRangePickerApply>
        </div>
      </DateRangePickerContent>
    </DateRangePicker>
  )
}
