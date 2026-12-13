"use client"

import { useState, type FormEvent } from "react"
import { ClockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  TimeRangePicker,
  TimeRangePickerContent,
  TimeRangePickerDescription,
  TimeRangePickerDuration,
  TimeRangePickerDurationPreset,
  TimeRangePickerFooter,
  TimeRangePickerHeader,
  TimeRangePickerInput,
  TimeRangePickerList,
  TimeRangePickerNow,
  TimeRangePickerPanel,
  TimeRangePickerPresets,
  TimeRangePickerSlots,
  TimeRangePickerTab,
  TimeRangePickerTabPanel,
  TimeRangePickerTabs,
  TimeRangePickerTabsList,
  TimeRangePickerTitle,
  TimeRangePickerTrigger,
  TimeRangePickerValue,
} from "@/components/ui/shadcn-extended/time-range-picker"
import type { CompleteTimeRange } from "@shadcn-extended/time/range"

const INITIAL_SHIFT_RANGE: CompleteTimeRange = { from: "09:00", to: "10:00" }
const INITIAL_SLOT_RANGE: CompleteTimeRange = { from: "09:30", to: "11:00" }

function ShiftRangeFormSection() {
  const [submittedRange, setSubmittedRange] = useState<{
    readonly start: string
    readonly end: string
  } | null>(null)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const start = formData.get("shiftStart")
    const end = formData.get("shiftEnd")
    setSubmittedRange({
      start: typeof start === "string" ? start : "",
      end: typeof end === "string" ? end : "",
    })
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <form
        onSubmit={handleSubmit}
        onReset={() => {
          setSubmittedRange(null)
        }}
        className="flex flex-col gap-3 rounded-lg border border-border p-3"
      >
        <div className="flex flex-col gap-1">
          <h4 className="text-sm font-medium text-foreground">
            Dual Inputs, Sticky Duration &amp; Form Submission
          </h4>
          <p className="text-xs text-muted-foreground">
            Paired start/end inputs with durationPolicy=&quot;preserve&quot;,
            live duration badge, quick duration presets, and tabbed List
            Popover.
          </p>
        </div>

        <TimeRangePicker
          id="time-range-picker-demo-shift"
          startName="shiftStart"
          endName="shiftEnd"
          defaultValue={INITIAL_SHIFT_RANGE}
          min="08:00"
          max="18:00"
          minuteStep={15}
          durationPolicy="preserve"
          required
        >
          <div className="flex flex-wrap items-end gap-2">
            <Field className="w-36">
              <FieldLabel htmlFor="time-range-picker-demo-shift">
                Start (24h)
              </FieldLabel>
              <TimeRangePickerInput bound="from" containerClassName="w-36" />
            </Field>
            <Field className="w-36">
              <FieldLabel htmlFor="time-range-picker-demo-shift-end">
                End (24h)
              </FieldLabel>
              <TimeRangePickerInput
                bound="to"
                id="time-range-picker-demo-shift-end"
                containerClassName="w-36"
              />
            </Field>
            <TimeRangePickerDuration className="mb-2" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TimeRangePickerTrigger className="w-56 max-w-full">
              <ClockIcon data-icon="inline-start" aria-hidden="true" />
              <TimeRangePickerValue placeholder="Pick a time range" />
            </TimeRangePickerTrigger>
            <TimeRangePickerPresets
              layout="wrap"
              aria-label="TimeRangePicker quick duration presets"
            >
              <TimeRangePickerDurationPreset durationSeconds={1800}>
                30m
              </TimeRangePickerDurationPreset>
              <TimeRangePickerDurationPreset durationSeconds={3600}>
                1h
              </TimeRangePickerDurationPreset>
              <TimeRangePickerDurationPreset durationSeconds={7200}>
                2h
              </TimeRangePickerDurationPreset>
            </TimeRangePickerPresets>
          </div>

          <TimeRangePickerContent align="start" className="w-72">
            <TimeRangePickerHeader>
              <TimeRangePickerTitle>Shift window</TimeRangePickerTitle>
              <TimeRangePickerDescription>
                Select Start then End; Sticky Duration keeps your chosen length
                when Start shifts.
              </TimeRangePickerDescription>
            </TimeRangePickerHeader>
            <TimeRangePickerTabs>
              <TimeRangePickerTabsList>
                <TimeRangePickerTab bound="from" />
                <TimeRangePickerTab bound="to" />
              </TimeRangePickerTabsList>
              <TimeRangePickerTabPanel bound="from">
                <TimeRangePickerList />
              </TimeRangePickerTabPanel>
              <TimeRangePickerTabPanel bound="to">
                <TimeRangePickerList />
              </TimeRangePickerTabPanel>
            </TimeRangePickerTabs>
            <TimeRangePickerFooter visibility="always">
              <TimeRangePickerNow className="me-auto" />
              <TimeRangePickerDuration />
            </TimeRangePickerFooter>
          </TimeRangePickerContent>
        </TimeRangePicker>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm">
            Submit Range
          </Button>
          <Button type="reset" size="sm" variant="outline">
            Reset Form
          </Button>
          {submittedRange !== null ? (
            <span className="text-xs text-muted-foreground tabular-nums">
              Submitted: {submittedRange.start || "(empty)"} –{" "}
              {submittedRange.end || "(empty)"}
            </span>
          ) : null}
        </div>
      </form>
    </div>
  )
}

function InlineSlotsRangeSection() {
  const [slotRange, setSlotRange] = useState<CompleteTimeRange | null>(
    INITIAL_SLOT_RANGE,
  )

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          2-Click Slots Inline Panel
        </h4>
        <p className="text-xs text-muted-foreground">
          Standalone TimeRangePickerSlots in an inline TimeRangePickerPanel with
          minDurationSeconds and maxDurationSeconds bounds.
        </p>
      </div>

      <TimeRangePicker
        value={slotRange}
        onValueChange={setSlotRange}
        min="09:00"
        max="14:30"
        minuteStep={30}
        minDurationSeconds={1800}
        maxDurationSeconds={7200}
      >
        <TimeRangePickerPanel className="w-full max-w-md">
          <TimeRangePickerHeader>
            <TimeRangePickerTitle render={<h5 />}>
              Book a focus block
            </TimeRangePickerTitle>
            <TimeRangePickerDescription>
              Pick a start slot and an end slot (30 min – 2 h).
            </TimeRangePickerDescription>
          </TimeRangePickerHeader>
          <TimeRangePickerSlots
            aria-label="TimeRangePicker inline 2-click slots"
            className="grid-cols-4"
          />
          <TimeRangePickerFooter visibility="always">
            <TimeRangePickerNow bound="from" className="me-auto" />
            <span className="text-xs text-muted-foreground tabular-nums">
              {slotRange !== null
                ? `${slotRange.from} – ${slotRange.to}`
                : "No range"}
            </span>
            <TimeRangePickerDuration />
          </TimeRangePickerFooter>
        </TimeRangePickerPanel>
      </TimeRangePicker>
    </div>
  )
}

export function TimeRangePickerDemo() {
  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <ShiftRangeFormSection />
      <InlineSlotsRangeSection />
    </div>
  )
}
