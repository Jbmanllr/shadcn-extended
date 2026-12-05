"use client"

import { useState, type FormEvent } from "react"
import { ClockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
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
  TimePickerSlots,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/time-picker"
import type { TimeValue } from "@/lib/time-grid"

export function TimePickerDemo() {
  const [popoverTime, setPopoverTime] = useState<TimeValue>("09:30")
  const [slotTime, setSlotTime] = useState<TimeValue>("10:00")
  const [submittedTime, setSubmittedTime] = useState<string | null>(null)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const raw = formData.get("standupTime")
    setSubmittedTime(typeof raw === "string" ? raw : "")
  }

  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h4 className="text-sm font-medium text-foreground">
            Columns Popover
          </h4>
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
            <TimePickerTrigger className="w-44">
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

        <form
          onSubmit={handleSubmit}
          onReset={() => {
            setSubmittedTime(null)
          }}
          className="mt-2 flex flex-col gap-3 rounded-lg border border-border p-3"
        >
          <div className="flex flex-col gap-1">
            <h4 className="text-sm font-medium text-foreground">
              External Input &amp; Form Submission
            </h4>
            <p className="text-xs text-muted-foreground">
              Tolerant typing (930, 14.15, 2:30p), arrow stepping, Alt+Down
              popover, and native form reset.
            </p>
          </div>
          <TimePicker
            id="time-picker-demo-standup"
            name="standupTime"
            defaultValue="10:00"
            minuteStep={15}
            required
          >
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="time-picker-demo-standup"
                className="text-xs font-medium text-foreground"
              >
                Daily standup (24h)
              </label>
              <TimePickerInput containerClassName="max-w-56" />
            </div>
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
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h4 className="text-sm font-medium text-foreground">
            2D Slots Inline Panel
          </h4>
          <p className="text-xs text-muted-foreground">
            Embedded panel using an overridable CSS grid of Time Slots with 2D
            arrow roving, Presets, and Now without an overlay.
          </p>
        </div>
        <TimePicker
          value={slotTime}
          onValueChange={setSlotTime}
          min="09:00"
          max="14:30"
          minuteStep={30}
          isTimeDisabled={(parts) => parts.hour === 12 && parts.minute === 0}
        >
          <TimePickerPanel className="w-full max-w-sm">
            <TimePickerHeader>
              <TimePickerTitle render={<h5 />}>
                Available appointment slots
              </TimePickerTitle>
              <TimePickerDescription>
                Use arrow keys to navigate the 2D grid and Enter or Space to
                select.
              </TimePickerDescription>
            </TimePickerHeader>
            <TimePickerPresets aria-label="TimePicker Inline Slots quick times">
              <TimePickerPreset value="09:00">09:00</TimePickerPreset>
              <TimePickerPreset value="11:30">11:30</TimePickerPreset>
              <TimePickerPreset value="14:00">14:00</TimePickerPreset>
            </TimePickerPresets>
            <TimePickerSlots
              aria-label="TimePicker Inline 2D Slots"
              className="grid-cols-3"
            />
            <TimePickerFooter visibility="always">
              <TimePickerNow className="me-auto" />
              <span className="text-xs text-muted-foreground tabular-nums">
                Selected: {slotTime ?? "empty"}
              </span>
            </TimePickerFooter>
          </TimePickerPanel>
        </TimePicker>
      </div>
    </div>
  )
}
