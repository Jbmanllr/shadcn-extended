"use client"

import { Time } from "@internationalized/date"
import { ClockIcon } from "lucide-react"

import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerContent,
  TimePickerDescription,
  TimePickerField,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerList,
  TimePickerPanel,
  TimePickerSlots,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
  TimePickerWheel,
} from "@/components/ui/shadcn-extended/time-picker"

const departures = [
  new Time(8, 12),
  new Time(9, 43),
  new Time(11, 7),
  new Time(12, 21),
]

export function TimePickerDemo() {
  return (
    <div className="grid w-full max-w-3xl min-w-0 grid-cols-1 items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">
      <div className="flex min-w-0 flex-col items-start gap-2">
        <h4 className="text-sm font-medium">Appointment time</h4>
        <p className="text-sm text-muted-foreground">
          Edit the hour and minutes or choose a half-hour slot. Apply to
          confirm.
        </p>
        <TimePicker
          defaultValue={new Time(9, 30)}
          minValue={new Time(9)}
          maxValue={new Time(13)}
          isTimeUnavailable={(time) => time.hour === 12}
          minuteStep={30}
          hourCycle={24}
          commitMode="staged"
        >
          <TimePickerTrigger className="w-full">
            <ClockIcon aria-hidden="true" />
            <TimePickerValue placeholder="Choose a time" />
          </TimePickerTrigger>
          <TimePickerContent className="w-72 max-w-full">
            <TimePickerHeader>
              <TimePickerTitle render={<h4 />}>
                Appointment time
              </TimePickerTitle>
              <TimePickerDescription>
                Closed from noon to 1 PM.
              </TimePickerDescription>
            </TimePickerHeader>
            <TimePickerField aria-label="Appointment time" />
            <TimePickerSlots aria-label="Appointments" />
            <TimePickerFooter>
              <TimePickerCancel>Cancel</TimePickerCancel>
              <TimePickerApply>Apply</TimePickerApply>
            </TimePickerFooter>
          </TimePickerContent>
        </TimePicker>
      </div>
      <TimePicker defaultValue={new Time(8, 30)} minuteStep={5} hourCycle={24}>
        <TimePickerPanel className="w-full min-w-0">
          <TimePickerHeader>
            <TimePickerTitle render={<h4 />}>Scroll wheel</TimePickerTitle>
            <TimePickerDescription>
              Scroll, tap, or use arrow keys to dial a time.
            </TimePickerDescription>
          </TimePickerHeader>
          <TimePickerWheel aria-label="Reminder time" />
          <TimePickerValue />
        </TimePickerPanel>
      </TimePicker>
      <TimePicker defaultValue={departures[1]} hourCycle={24}>
        <TimePickerPanel className="w-full min-w-0">
          <TimePickerHeader>
            <TimePickerTitle render={<h4 />}>Departures</TimePickerTitle>
            <TimePickerDescription>
              Choose a train. The selection applies immediately.
            </TimePickerDescription>
          </TimePickerHeader>
          <TimePickerList aria-label="Departures" items={departures} />
        </TimePickerPanel>
      </TimePicker>
    </div>
  )
}
