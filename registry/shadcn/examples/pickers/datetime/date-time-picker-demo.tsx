"use client"

import { useState } from "react"
import {
  parseZonedDateTime,
  Time,
  type ZonedDateTime,
} from "@internationalized/date"

import {
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerCancel,
  DateTimePickerDateField,
  DateTimePickerDescription,
  DateTimePickerHeader,
  DateTimePickerOccurrence,
  DateTimePickerPanel,
  DateTimePickerTimeField,
  DateTimePickerTimeSlots,
  DateTimePickerTimeWheel,
  DateTimePickerTitle,
  DateTimePickerValue,
} from "@/components/ui/shadcn-extended/date-time-picker"

const firstSlot = parseZonedDateTime("2026-10-25T01:30+02:00[Europe/Paris]")
const wheelStart = parseZonedDateTime("2026-06-15T09:30+02:00[Europe/Paris]")

export function DateTimePickerDemo() {
  const [appointment, setAppointment] = useState<ZonedDateTime | null>(
    firstSlot,
  )
  return (
    <div className="grid w-full max-w-3xl min-w-0 grid-cols-1 items-start gap-6 md:grid-cols-2">
      <DateTimePicker
        locale="en-GB"
        timeZone="Europe/Paris"
        hourCycle={24}
        minuteStep={5}
        defaultValue={wheelStart}
      >
        <DateTimePickerPanel
          aria-label="Scroll wheel appointment"
          className="w-full min-w-0"
        >
          <DateTimePickerHeader>
            <DateTimePickerTitle render={<h4 />}>
              Scroll wheel
            </DateTimePickerTitle>
            <DateTimePickerDescription>
              Scroll, tap, or use arrow keys to pick a zoned time.
            </DateTimePickerDescription>
          </DateTimePickerHeader>
          <DateTimePickerDateField aria-label="Wheel date" />
          <DateTimePickerTimeWheel aria-label="Zoned time wheel" />
          <DateTimePickerValue />
        </DateTimePickerPanel>
      </DateTimePicker>
      <div className="@container w-full min-w-0">
        <DateTimePicker
          locale="en-GB"
          timeZone="Europe/Paris"
          hourCycle={24}
          minTime={new Time(1, 30)}
          maxTime={new Time(4)}
          minuteStep={30}
          value={appointment}
          onValueChange={setAppointment}
          commitMode="staged"
          required
        >
          <DateTimePickerPanel aria-label="Paris appointment">
            <div className="flex flex-col gap-1">
              <h4 className="text-sm font-medium">Paris appointment</h4>
              <p className="text-sm text-muted-foreground">
                On 25 October 2026 the clocks go back. Pick 2:30 to see both
                occurrences.
              </p>
            </div>
            <div className="grid items-start gap-3 @xs:grid-cols-2">
              <DateTimePickerDateField aria-label="Appointment date" />
              <DateTimePickerTimeField aria-label="Paris time" />
            </div>
            <DateTimePickerTimeSlots
              aria-label="Appointment times"
              className="grid-cols-3"
            />
            <DateTimePickerOccurrence />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <output className="me-auto text-xs text-muted-foreground tabular-nums">
                {appointment?.toAbsoluteString()}
              </output>
              <DateTimePickerCancel>Cancel</DateTimePickerCancel>
              <DateTimePickerApply>Apply</DateTimePickerApply>
            </div>
          </DateTimePickerPanel>
        </DateTimePicker>
      </div>
    </div>
  )
}
