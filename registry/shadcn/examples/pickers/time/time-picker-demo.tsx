"use client"

import { useState, type FormEvent } from "react"
import { Field as BaseField } from "@base-ui/react/field"
import { ClockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  TimePicker,
  TimePickerColumns,
  TimePickerContent,
  TimePickerDescription,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerInput,
  TimePickerNow,
  TimePickerPanel,
  TimePickerPreset,
  TimePickerPresets,
  TimePickerSlot,
  TimePickerSlots,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
  type TimeSlotDescriptor,
} from "@/components/ui/shadcn-extended/time-picker"
import type { TimeParts, TimeValue } from "@shadcn-extended/time/format"

function isNoonDisabled(parts: TimeParts): boolean {
  return parts.hour === 12 && parts.minute === 0
}

function renderAppointmentSlot(slot: TimeSlotDescriptor) {
  return (
    <TimePickerSlot value={slot.value} className="justify-center">
      <span>{slot.label}</span>
      {slot.disabled ? <span className="sr-only"> (Unavailable)</span> : null}
    </TimePickerSlot>
  )
}

function TimePickerColumnsSection() {
  const [popoverTime, setPopoverTime] = useState<TimeValue>("09:30")

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">Columns Popover</h4>
        <p className="text-xs text-muted-foreground">
          Scrollable hour, minute, and period columns with presets and Now
          shortcut.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <TimePicker
          value={popoverTime}
          onValueChange={setPopoverTime}
          locale="en-US"
          hourCycle={12}
          minuteStep={5}
        >
          <TimePickerTrigger className="w-44 max-w-full">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <TimePickerValue placeholder="Pick a time" />
          </TimePickerTrigger>
          <TimePickerContent align="start">
            <TimePickerHeader>
              <TimePickerTitle>Meeting time</TimePickerTitle>
              <TimePickerDescription>
                Select an hour and minute in 12-hour format.
              </TimePickerDescription>
            </TimePickerHeader>
            <TimePickerPresets aria-label="TimePicker Popover quick times">
              <TimePickerPreset value="09:00">9:00 AM</TimePickerPreset>
              <TimePickerPreset value="12:30">12:30 PM</TimePickerPreset>
              <TimePickerPreset value="16:00">4:00 PM</TimePickerPreset>
            </TimePickerPresets>
            <TimePickerColumns />
            <TimePickerFooter visibility="always">
              <TimePickerNow className="me-auto" />
            </TimePickerFooter>
          </TimePickerContent>
        </TimePicker>
        <span className="text-xs text-muted-foreground tabular-nums">
          Canonical: {popoverTime ?? "empty"}
        </span>
      </div>
    </div>
  )
}

function TimePickerFormSection() {
  const [submittedTime, setSubmittedTime] = useState<string | null>(null)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const raw = formData.get("standupTime")
    setSubmittedTime(typeof raw === "string" ? raw : "")
  }

  return (
    <form
      onSubmit={handleSubmit}
      onReset={() => {
        setSubmittedTime(null)
      }}
      className="flex flex-col gap-3 rounded-lg border border-border p-3"
    >
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          External Input &amp; Form Submission
        </h4>
        <p className="text-xs text-muted-foreground">
          Tolerant typing (930, 14.15, 2:30p), arrow stepping, Alt+Down popover,
          and native form reset.
        </p>
      </div>
      <TimePicker
        id="time-picker-demo-standup"
        name="standupTime"
        defaultValue="10:00"
        minuteStep={15}
        required
      >
        <Field>
          <FieldLabel htmlFor="time-picker-demo-standup">
            Daily standup (24h)
          </FieldLabel>
          <TimePickerInput containerClassName="max-w-56" />
        </Field>
        <TimePickerContent align="start">
          <TimePickerColumns />
        </TimePickerContent>
      </TimePicker>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm">
          Submit
        </Button>
        <Button type="reset" size="sm" variant="outline">
          Reset Form
        </Button>
        {submittedTime !== null ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            Submitted: {submittedTime || "(empty)"}
          </span>
        ) : null}
      </div>
    </form>
  )
}

function HourStepFieldPicker() {
  const [hourTime, setHourTime] = useState<TimeValue>("08:00")

  return (
    <BaseField.Root name="deliveryHour" className="flex flex-col gap-1.5">
      <BaseField.Label className="text-xs font-medium text-foreground">
        Hour-only (hourStep=2 · Base UI Field.Root)
      </BaseField.Label>
      <div className="flex flex-wrap items-center gap-2">
        <TimePicker
          value={hourTime}
          onValueChange={setHourTime}
          locale="en-US"
          hourCycle={24}
          granularity="hour"
          hourStep={2}
        >
          <TimePickerTrigger className="w-36 max-w-full">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <TimePickerValue placeholder="Pick hour" />
          </TimePickerTrigger>
          <TimePickerContent align="start">
            <TimePickerHeader>
              <TimePickerTitle>Delivery hour</TimePickerTitle>
              <TimePickerDescription>
                2-hour intervals via granularity=&quot;hour&quot; and
                hourStep=&#123;2&#125;.
              </TimePickerDescription>
            </TimePickerHeader>
            <TimePickerColumns />
          </TimePickerContent>
        </TimePicker>
        <span className="text-xs text-muted-foreground tabular-nums">
          {hourTime ?? "empty"}
        </span>
      </div>
    </BaseField.Root>
  )
}

function SecondsGranularityPicker() {
  const [secondTime, setSecondTime] = useState<TimeValue>("09:30:15")

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-foreground">
        Seconds precision (granularity=&quot;second&quot;)
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <TimePicker
          value={secondTime}
          onValueChange={setSecondTime}
          locale="en-US"
          hourCycle={24}
          granularity="second"
          minuteStep={5}
          secondStep={15}
        >
          <TimePickerTrigger className="w-40 max-w-full">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <TimePickerValue placeholder="HH:mm:ss" />
          </TimePickerTrigger>
          <TimePickerContent align="start">
            <TimePickerHeader>
              <TimePickerTitle>Precise timestamp</TimePickerTitle>
              <TimePickerDescription>
                Hour, minute, and 15-second columns.
              </TimePickerDescription>
            </TimePickerHeader>
            <TimePickerColumns />
          </TimePickerContent>
        </TimePicker>
        <span className="text-xs text-muted-foreground tabular-nums">
          {secondTime ?? "empty"}
        </span>
      </div>
    </div>
  )
}

function TimePickerGranularitySection() {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          Granularity (hour / second) &amp; Base UI Field.Root
        </h4>
        <p className="text-xs text-muted-foreground">
          Exercises granularity=&quot;hour&quot; with hourStep,
          granularity=&quot;second&quot;, and native Base UI Field.Root name
          inheritance.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <HourStepFieldPicker />
        <SecondsGranularityPicker />
      </div>
    </div>
  )
}

function TimePickerSlotsSection() {
  const [slotTime, setSlotTime] = useState<TimeValue>("10:00")

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          2D Slots Inline Panel
        </h4>
        <p className="text-xs text-muted-foreground">
          Embedded 2D grid using disabledBehavior=&quot;focusable&quot;, custom
          TimePickerSlot render prop, Presets, and Now without an overlay.
        </p>
      </div>
      <TimePicker
        value={slotTime}
        onValueChange={setSlotTime}
        min="09:00"
        max="14:30"
        minuteStep={30}
        isTimeDisabled={isNoonDisabled}
      >
        <TimePickerPanel className="w-full max-w-sm">
          <TimePickerHeader>
            <TimePickerTitle render={<h5 />}>
              Available appointment slots
            </TimePickerTitle>
            <TimePickerDescription>
              Use arrow keys to navigate the 2D grid (12:00 stays focusable
              while unavailable).
            </TimePickerDescription>
          </TimePickerHeader>
          <TimePickerPresets aria-label="TimePicker Inline Slots quick times">
            <TimePickerPreset value="09:00">09:00</TimePickerPreset>
            <TimePickerPreset value="11:30">11:30</TimePickerPreset>
            <TimePickerPreset value="14:00">14:00</TimePickerPreset>
          </TimePickerPresets>
          <TimePickerSlots
            aria-label="TimePicker Inline 2D Slots"
            disabledBehavior="focusable"
            className="grid-cols-3"
          >
            {renderAppointmentSlot}
          </TimePickerSlots>
          <TimePickerFooter visibility="always">
            <TimePickerNow className="me-auto" />
            <span className="text-xs text-muted-foreground tabular-nums">
              Selected: {slotTime ?? "empty"}
            </span>
          </TimePickerFooter>
        </TimePickerPanel>
      </TimePicker>
    </div>
  )
}

export function TimePickerDemo() {
  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <TimePickerColumnsSection />
        <TimePickerFormSection />
        <TimePickerGranularitySection />
      </div>
      <TimePickerSlotsSection />
    </div>
  )
}
