"use client"

import { useState } from "react"
import {
  parseZonedDateTime,
  Time,
  type ZonedDateTime,
} from "@internationalized/date"

import {
  Card,
  CardContent,
  CardHeader,
  CardDescription,
  CardTitle,
} from "@/components/ui/card"
import {
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerCalendar,
  DateTimePickerCancel,
  DateTimePickerContent,
  DateTimePickerFooter,
  DateTimePickerHeader,
  DateTimePickerOccurrence,
  DateTimePickerTimeField,
  DateTimePickerTimeSlots,
  DateTimePickerTimeWheel,
  DateTimePickerTitle,
  DateTimePickerTrigger,
  DateTimePickerValue,
} from "@/components/ui/shadcn-extended/date-time-picker"
import { OptionGroup } from "../option-group"

export const repeatedTime = parseZonedDateTime(
  "2026-10-25T02:30+02:00[Europe/Paris]",
)

const examples = {
  repeat: {
    initial: repeatedTime,
    description:
      "On 25 October 2026 in Paris, 02:30 occurs twice. Choose the second occurrence and compare the two UTC instants.",
  },
  gap: {
    initial: parseZonedDateTime("2026-03-29T01:30[Europe/Paris]"),
    description:
      "On 29 March 2026 in Paris, the clock jumps from 01:59 to 03:00. Edit the hour to 02 and try to apply the missing time.",
  },
  half: {
    initial: parseZonedDateTime("2026-04-05T01:45+11:00[Australia/Lord_Howe]"),
    description:
      "On 5 April 2026 on Lord Howe Island, the clock moves back by 30 minutes. Try both occurrences of 01:45.",
  },
} as const

const MEETING_MIN_TIME = new Time(1)
const MEETING_MAX_TIME = new Time(3, 30)

function ZonedExample({
  initial,
  description,
  timeControl,
}: (typeof examples)[keyof typeof examples] & {
  readonly timeControl: "slots" | "wheel"
}) {
  const [value, setValue] = useState<ZonedDateTime | null>(initial)
  return (
    <form
      className="flex flex-col items-start gap-4"
      onSubmit={(event) => event.preventDefault()}
    >
      <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      <DateTimePicker
        name="meeting"
        timeZone={initial.timeZone}
        locale="en-GB"
        value={value}
        onValueChange={setValue}
        hourCycle={24}
        minTime={MEETING_MIN_TIME}
        maxTime={MEETING_MAX_TIME}
        minuteStep={15}
        commitMode="staged"
        required
      >
        <DateTimePickerTrigger data-testid="datetime-trigger">
          <DateTimePickerValue placeholder="Choose a meeting" />
        </DateTimePickerTrigger>
        <DateTimePickerContent>
          <DateTimePickerHeader>
            <DateTimePickerTitle>{initial.timeZone}</DateTimePickerTitle>
          </DateTimePickerHeader>
          <DateTimePickerCalendar />
          <DateTimePickerTimeField aria-label="Local meeting time" />
          <DateTimePickerOccurrence />
          {timeControl === "wheel" ? (
            <DateTimePickerTimeWheel aria-label="Local time wheel" />
          ) : (
            <DateTimePickerTimeSlots aria-label="Local times" />
          )}
          <DateTimePickerFooter>
            <DateTimePickerCancel />
            <DateTimePickerApply />
          </DateTimePickerFooter>
        </DateTimePickerContent>
      </DateTimePicker>
      <dl className="grid w-full gap-3 rounded-lg bg-muted p-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-medium">Local time and offset</dt>
          <dd className="font-mono text-xs wrap-anywhere">
            {value?.toString() ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="font-medium">Submitted instant (UTC)</dt>
          <dd
            data-testid="datetime-instant"
            className="font-mono text-xs wrap-anywhere"
          >
            {value?.toAbsoluteString() ?? "—"}
          </dd>
        </div>
      </dl>
    </form>
  )
}

export function DateTimeWorkbenchSection() {
  const [example, setExample] = useState<keyof typeof examples>("repeat")
  const [timeControl, setTimeControl] = useState<"slots" | "wheel">("slots")
  return (
    <Card data-testid="datetime-playground-stage">
      <CardHeader>
        <CardTitle>
          <h2>DateTimePicker and daylight saving time</h2>
        </CardTitle>
        <CardDescription>
          A clock time alone has no time zone. Pair it with a date and a place
          to find out which instants exist.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-3">
            <OptionGroup
              ariaLabel="Daylight saving transition"
              value={example}
              wrap
              options={[
                { value: "repeat", label: "Repeated hour" },
                { value: "gap", label: "Missing hour" },
                { value: "half", label: "30-minute change" },
              ]}
              onValueChange={setExample}
            />
            <OptionGroup
              ariaLabel="DateTime time view"
              value={timeControl}
              options={[
                { value: "slots", label: "Slots" },
                { value: "wheel", label: "Wheel" },
              ]}
              onValueChange={setTimeControl}
            />
          </div>
          <ZonedExample
            key={example}
            {...examples[example]}
            timeControl={timeControl}
          />
        </div>
      </CardContent>
    </Card>
  )
}
