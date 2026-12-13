"use client"

import { useState, type FormEvent } from "react"
import { Field as BaseField } from "@base-ui/react/field"
import { CalendarClockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerClear,
  DateTimePickerContent,
  DateTimePickerDescription,
  DateTimePickerFooter,
  DateTimePickerHeader,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerPreset,
  DateTimePickerPresets,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  DateTimePickerTimeSlots,
  DateTimePickerTitle,
  DateTimePickerTrigger,
  DateTimePickerValue,
  type DateTimePickerPresetResolveContext,
} from "@/components/ui/shadcn-extended/date-time-picker"
import {
  resolveWallDateTime,
  type WallDateParts,
} from "@shadcn-extended/time/dst"

const DEMO_TIME_ZONE = "America/New_York"
// 2026-06-15 10:30 EDT in America/New_York
const INITIAL_POPOVER_INSTANT = new Date("2026-06-15T14:30:00.000Z")
// 2026-06-16 09:00 EDT in America/New_York
const INITIAL_INLINE_INSTANT = new Date("2026-06-16T13:00:00.000Z")
// 2026-06-18 14:00 EDT in America/New_York
const INITIAL_FORM_INSTANT = new Date("2026-06-18T18:00:00.000Z")

function resolveRelativeWallDate(
  todayParts: WallDateParts,
  dayOffset: number,
  hour: number,
  minute: number,
  timeZone: string | undefined,
): Date | undefined {
  const shifted = new Date(
    Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day + dayOffset),
  )
  const resolved = resolveWallDateTime(
    {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour,
      minute,
      second: 0,
    },
    { timeZone },
  )
  return resolved.epochMs !== undefined ? new Date(resolved.epochMs) : undefined
}

function resolveToday9Am({
  todayParts,
  timeZone,
}: DateTimePickerPresetResolveContext): Date | undefined {
  return resolveRelativeWallDate(todayParts, 0, 9, 0, timeZone)
}

function resolveTomorrow2Pm({
  todayParts,
  timeZone,
}: DateTimePickerPresetResolveContext): Date | undefined {
  return resolveRelativeWallDate(todayParts, 1, 14, 0, timeZone)
}

function resolveNextWeek10Am({
  todayParts,
  timeZone,
}: DateTimePickerPresetResolveContext): Date | undefined {
  return resolveRelativeWallDate(todayParts, 7, 10, 0, timeZone)
}

function DateTimePopoverSection() {
  const [popoverValue, setPopoverValue] = useState<Date | undefined>(
    INITIAL_POPOVER_INSTANT,
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          Side-by-Side Popover &amp; Pure Presets
        </h4>
        <p className="text-xs text-muted-foreground">
          Immediate Selection Commit pairing Calendar, TimeColumns, and
          TimeInput with click-only resolveOnSelect presets and an explicit
          Clear action outside the hidden footer.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <DateTimePicker
          value={popoverValue}
          onValueChange={setPopoverValue}
          timeZone={DEMO_TIME_ZONE}
          locale="en-US"
          hourCycle={12}
          minuteStep={15}
        >
          <DateTimePickerTrigger className="w-60 max-w-full">
            <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
            <DateTimePickerValue placeholder="Pick date & time" />
          </DateTimePickerTrigger>
          <DateTimePickerContent align="start">
            <DateTimePickerHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <DateTimePickerTitle>Schedule kickoff</DateTimePickerTitle>
                  <DateTimePickerDescription>
                    America/New_York · 12-hour format
                  </DateTimePickerDescription>
                </div>
                <DateTimePickerClear size="sm" variant="ghost" />
              </div>
            </DateTimePickerHeader>
            <DateTimePickerPresets aria-label="DateTimePicker Popover quick schedules">
              <DateTimePickerPreset resolveOnSelect={resolveToday9Am}>
                Today 9:00 AM
              </DateTimePickerPreset>
              <DateTimePickerPreset resolveOnSelect={resolveTomorrow2Pm}>
                Tomorrow 2:00 PM
              </DateTimePickerPreset>
              <DateTimePickerPreset resolveOnSelect={resolveNextWeek10Am}>
                Next week 10:00 AM
              </DateTimePickerPreset>
            </DateTimePickerPresets>
            <div className="flex flex-col sm:flex-row">
              <DateTimePickerCalendar />
              <div className="flex flex-col gap-2 border-t border-border p-3 sm:border-t-0 sm:border-s">
                <DateTimePickerTimeInput
                  aria-label="DateTimePicker Popover wall time"
                  containerClassName="w-full sm:w-44"
                />
                <DateTimePickerTimeColumns />
              </div>
            </div>
            <DateTimePickerFooter visibility="always">
              <DateTimePickerNow className="me-auto" />
            </DateTimePickerFooter>
          </DateTimePickerContent>
        </DateTimePicker>
        <span className="text-xs text-muted-foreground tabular-nums">
          UTC:{" "}
          {popoverValue
            ? Date.prototype.toISOString.call(popoverValue)
            : "empty"}
        </span>
      </div>
    </div>
  )
}

function DateTimeUtcFormSection() {
  const [submittedIsoUtc, setSubmittedIsoUtc] = useState<string | null>(null)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const raw = formData.get("publishAt")
    setSubmittedIsoUtc(typeof raw === "string" ? raw : "")
  }

  return (
    <form
      onSubmit={handleSubmit}
      onReset={() => {
        setSubmittedIsoUtc(null)
      }}
      className="flex flex-col gap-3 rounded-lg border border-border p-3"
    >
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          Native Form Submission (&quot;iso-utc&quot;)
        </h4>
        <p className="text-xs text-muted-foreground">
          Submits a canonical UTC ISO timestamp via the single proxy field and
          restores the default instant on native form reset.
        </p>
      </div>
      <DateTimePicker
        id="date-time-picker-demo-publish"
        name="publishAt"
        defaultValue={INITIAL_FORM_INSTANT}
        timeZone={DEMO_TIME_ZONE}
        locale="en-US"
        hourCycle={24}
        minuteStep={15}
        required
      >
        <Field>
          <FieldLabel htmlFor="date-time-picker-demo-publish">
            Publish window (America/New_York)
          </FieldLabel>
          <DateTimePickerTrigger className="w-full max-w-60">
            <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
            <DateTimePickerValue placeholder="Choose publish time" />
          </DateTimePickerTrigger>
        </Field>
        <DateTimePickerContent align="start">
          <DateTimePickerHeader>
            <DateTimePickerTitle>Publish window</DateTimePickerTitle>
          </DateTimePickerHeader>
          <div className="flex flex-col sm:flex-row">
            <DateTimePickerCalendar />
            <div className="flex flex-col gap-2 border-t border-border p-3 sm:border-t-0 sm:border-s">
              <DateTimePickerTimeInput
                aria-label="DateTimePicker Form wall time"
                containerClassName="w-full sm:w-44"
              />
              <DateTimePickerTimeColumns />
            </div>
          </div>
          <DateTimePickerFooter visibility="always">
            <DateTimePickerNow className="me-auto" />
          </DateTimePickerFooter>
        </DateTimePickerContent>
      </DateTimePicker>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm">
          Submit
        </Button>
        <Button type="reset" size="sm" variant="outline">
          Reset Form
        </Button>
        {submittedIsoUtc !== null ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            Submitted: {submittedIsoUtc || "(empty)"}
          </span>
        ) : null}
      </div>
    </form>
  )
}

function DateTimeOffsetFormSection() {
  const [submittedIsoOffset, setSubmittedIsoOffset] = useState<string | null>(
    null,
  )

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const raw = formData.get("publishOffsetAt")
    setSubmittedIsoOffset(typeof raw === "string" ? raw : "")
  }

  return (
    <form
      onSubmit={handleSubmit}
      onReset={() => {
        setSubmittedIsoOffset(null)
      }}
      className="flex flex-col gap-3 rounded-lg border border-border p-3"
    >
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          Base UI Field.Root (&quot;iso-offset&quot;) &amp; defaultTime
        </h4>
        <p className="text-xs text-muted-foreground">
          This optional field submits an ISO timestamp with its New York offset.
          Clear the field and select a day to start at 09:00.
        </p>
      </div>
      <BaseField.Root name="publishOffsetAt" className="flex flex-col gap-1.5">
        <BaseField.Label className="text-sm leading-snug font-medium">
          Offset schedule (America/New_York)
        </BaseField.Label>
        <DateTimePicker
          defaultValue={INITIAL_FORM_INSTANT}
          defaultTime="09:00"
          formValueFormat="iso-offset"
          timeZone={DEMO_TIME_ZONE}
          locale="en-US"
          hourCycle={24}
          minuteStep={15}
        >
          <DateTimePickerTrigger className="w-full max-w-60">
            <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
            <DateTimePickerValue placeholder="Choose offset time" />
          </DateTimePickerTrigger>
          <DateTimePickerContent align="start">
            <DateTimePickerHeader>
              <DateTimePickerTitle>Offset schedule</DateTimePickerTitle>
            </DateTimePickerHeader>
            <div className="flex flex-col sm:flex-row">
              <DateTimePickerCalendar />
              <div className="flex flex-col gap-2 border-t border-border p-3 sm:border-t-0 sm:border-s">
                <DateTimePickerTimeColumns />
              </div>
            </div>
            <DateTimePickerFooter visibility="always">
              <DateTimePickerNow className="me-auto" />
              <DateTimePickerClear />
            </DateTimePickerFooter>
          </DateTimePickerContent>
        </DateTimePicker>
      </BaseField.Root>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm">
          Submit Offset
        </Button>
        <Button type="reset" size="sm" variant="outline">
          Reset Offset
        </Button>
        {submittedIsoOffset !== null ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            Submitted: {submittedIsoOffset || "(empty)"}
          </span>
        ) : null}
      </div>
    </form>
  )
}

function DateTimeInlineSection() {
  const [inlineValue, setInlineValue] = useState<Date | undefined>(
    INITIAL_INLINE_INSTANT,
  )

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          Inline DateTimePickerPanel
        </h4>
        <p className="text-xs text-muted-foreground">
          Embedded group combining Calendar and 2D TimeSlots with always-shown
          Now and Clear actions and zero overlay portal.
        </p>
      </div>
      <DateTimePicker
        value={inlineValue}
        onValueChange={setInlineValue}
        timeZone={DEMO_TIME_ZONE}
        locale="en-US"
        hourCycle={24}
        minTime="09:00"
        maxTime="12:30"
        minuteStep={30}
        defaultTime="09:00"
      >
        <DateTimePickerPanel className="w-full max-w-full overflow-hidden">
          <DateTimePickerHeader>
            <DateTimePickerTitle render={<h5 />}>
              Inline consultation slot
            </DateTimePickerTitle>
            <DateTimePickerDescription>
              Pick a day and morning slot (America/New_York).
            </DateTimePickerDescription>
          </DateTimePickerHeader>
          <div className="flex flex-col sm:flex-row">
            <DateTimePickerCalendar className="mx-auto sm:mx-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-2 border-t border-border p-3 sm:border-t-0 sm:border-s">
              <DateTimePickerTimeSlots
                aria-label="DateTimePicker Inline consultation slots"
                className="grid-cols-2"
              />
            </div>
          </div>
          <DateTimePickerFooter visibility="always">
            <DateTimePickerNow className="me-auto" />
            <DateTimePickerClear />
          </DateTimePickerFooter>
        </DateTimePickerPanel>
      </DateTimePicker>
      <span className="text-xs text-muted-foreground tabular-nums">
        Inline UTC:{" "}
        {inlineValue ? Date.prototype.toISOString.call(inlineValue) : "empty"}
      </span>
    </div>
  )
}

export function DateTimePickerDemo() {
  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <DateTimePopoverSection />
        <DateTimeUtcFormSection />
        <DateTimeOffsetFormSection />
      </div>
      <DateTimeInlineSection />
    </div>
  )
}
