"use client"

import { parseDate } from "@internationalized/date"
import { CalendarIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldTitle } from "@/components/ui/field"
import {
  DatePicker,
  DatePickerCalendar,
  DatePickerContent,
  DatePickerField,
  DatePickerTrigger,
  DatePickerValue,
} from "@/components/ui/shadcn-extended/date-picker"

export function DatePickerDemo() {
  return (
    <Field className="max-w-xs">
      <FieldTitle>Delivery date</FieldTitle>
      <DatePicker
        locale="en-GB"
        defaultValue={parseDate("2027-06-15")}
        minValue={parseDate("2027-06-01")}
        maxValue={parseDate("2027-06-30")}
        isDateUnavailable={(date) => date.day === 18}
      >
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <DatePickerField aria-label="Delivery date" />
          </div>
          <DatePickerTrigger
            aria-label="Choose a delivery date"
            render={<Button variant="outline" size="icon" />}
          >
            <CalendarIcon />
          </DatePickerTrigger>
        </div>
        <DatePickerContent
          aria-label="Choose a delivery date"
          align="end"
          className="w-72"
        >
          <DatePickerCalendar />
        </DatePickerContent>
        <FieldDescription>
          <DatePickerValue placeholder="Choose a date in June" /> · Closed on 18
          June
        </FieldDescription>
      </DatePicker>
    </Field>
  )
}
