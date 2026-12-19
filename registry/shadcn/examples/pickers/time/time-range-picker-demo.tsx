"use client"

import { useState } from "react"
import { Time } from "@internationalized/date"

import { Button } from "@/components/ui/button"
import { Field, FieldTitle } from "@/components/ui/field"
import {
  TimeRangePicker,
  TimeRangePickerDescription,
  TimeRangePickerField,
  TimeRangePickerHeader,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
  TimeRangePickerTitle,
  TimeRangePickerValue,
  TimeRangePickerWheel,
} from "@/components/ui/shadcn-extended/time-range-picker"

const OFFICE_START_TIMES: readonly Time[] = [
  new Time(9),
  new Time(10),
  new Time(11),
]

export function TimeRangePickerDemo() {
  const [submitted, setSubmitted] = useState("")
  return (
    <div className="grid w-full max-w-3xl min-w-0 grid-cols-1 items-start gap-6 sm:grid-cols-2">
      <div className="min-w-0 sm:col-span-2">
        <TimeRangePicker
          defaultValue={{ start: new Time(9, 0), end: new Time(10, 30) }}
          minuteStep={15}
          hourCycle={24}
          minDurationSeconds={1800}
        >
          <TimeRangePickerPanel className="w-full min-w-0">
            <TimeRangePickerHeader>
              <TimeRangePickerTitle render={<h4 />}>
                Scroll wheel
              </TimeRangePickerTitle>
              <TimeRangePickerDescription>
                Dial start and end times with coordinated wheel columns.
              </TimeRangePickerDescription>
            </TimeRangePickerHeader>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldTitle>Start</FieldTitle>
                <TimeRangePickerWheel bound="start" aria-label="Start wheel" />
              </Field>
              <Field>
                <FieldTitle>End</FieldTitle>
                <TimeRangePickerWheel bound="end" aria-label="End wheel" />
              </Field>
            </div>
            <TimeRangePickerValue />
          </TimeRangePickerPanel>
        </TimeRangePicker>
      </div>
      <form
        className="flex min-w-0 flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          setSubmitted(`Saved ${data.get("start")} – ${data.get("end")}`)
        }}
      >
        <h4 className="text-sm font-medium">Night shift</h4>
        <p className="text-sm text-muted-foreground">
          Choose at least one hour between 22:00 and 03:00. The shift can cross
          midnight.
        </p>
        <TimeRangePicker
          startName="start"
          endName="end"
          defaultValue={{ start: new Time(23), end: new Time(1) }}
          minValue={new Time(22)}
          maxValue={new Time(3)}
          minDurationSeconds={3600}
          hourCycle={24}
          required
        >
          <TimeRangePickerPanel
            aria-label="Night shift"
            className="w-full min-w-0"
          >
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldTitle>Start</FieldTitle>
                <TimeRangePickerField
                  bound="start"
                  aria-label="Night shift start"
                />
              </Field>
              <Field>
                <FieldTitle>End</FieldTitle>
                <TimeRangePickerField
                  bound="end"
                  aria-label="Night shift end"
                />
              </Field>
            </div>
            <TimeRangePickerValue />
          </TimeRangePickerPanel>
        </TimeRangePicker>
        <Button type="submit">Save shift</Button>
        {submitted && (
          <output className="text-sm tabular-nums">{submitted}</output>
        )}
      </form>
      <TimeRangePicker
        minValue={new Time(9)}
        maxValue={new Time(14)}
        minuteStep={60}
        hourCycle={24}
        minDurationSeconds={3600}
        maxDurationSeconds={10800}
      >
        <TimeRangePickerPanel className="w-full min-w-0">
          <TimeRangePickerHeader>
            <TimeRangePickerTitle render={<h4 />}>
              Office hours
            </TimeRangePickerTitle>
          </TimeRangePickerHeader>
          <Field>
            <FieldTitle>Start</FieldTitle>
            <TimeRangePickerSlots bound="start" items={OFFICE_START_TIMES} />
          </Field>
          <Field>
            <FieldTitle>End</FieldTitle>
            <TimeRangePickerSlots bound="end" />
          </Field>
          <TimeRangePickerValue placeholder="Choose one to three hours" />
        </TimeRangePickerPanel>
      </TimeRangePicker>
    </div>
  )
}
