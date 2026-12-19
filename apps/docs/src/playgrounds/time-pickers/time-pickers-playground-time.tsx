"use client"

import { useState } from "react"
import { Time, CalendarDate } from "@internationalized/date"
import { I18nProvider } from "react-aria-components/I18nProvider"

import {
  Card,
  CardContent,
  CardHeader,
  CardDescription,
  CardTitle,
} from "@/components/ui/card"
import { DateField } from "@/components/ui/shadcn-extended/date-field"
import {
  DatePicker,
  DatePickerCalendar,
  DatePickerContent,
  DatePickerField,
  DatePickerHeader,
  DatePickerTitle,
  DatePickerTrigger,
  DatePickerValue,
} from "@/components/ui/shadcn-extended/date-picker"
import {
  DateRangePicker,
  DateRangePickerApply,
  DateRangePickerCalendar,
  DateRangePickerCancel,
  DateRangePickerContent,
  DateRangePickerField,
  DateRangePickerFooter,
  DateRangePickerHeader,
  DateRangePickerTitle,
  DateRangePickerTrigger,
  DateRangePickerValue,
} from "@/components/ui/shadcn-extended/date-range-picker"
import { TimeField } from "@/components/ui/shadcn-extended/time-field"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerClear,
  TimePickerContent,
  TimePickerField,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerList,
  TimePickerSlots,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
  TimePickerWheel,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerClear,
  TimeRangePickerContent,
  TimeRangePickerField,
  TimeRangePickerFooter,
  TimeRangePickerHeader,
  TimeRangePickerSlots,
  TimeRangePickerList,
  TimeRangePickerTitle,
  TimeRangePickerTrigger,
  TimeRangePickerValue,
  TimeRangePickerWheel,
} from "@/components/ui/shadcn-extended/time-range-picker"

import { OptionGroup } from "../option-group"

const date = new CalendarDate(2026, 6, 15)
const morning = new Time(9, 30)
const appointments = [
  new Time(9),
  morning,
  new Time(10),
  new Time(10, 30),
  new Time(11),
  new Time(11, 30),
]
const evening = [new Time(18), new Time(20), new Time(22)]
const night = [new Time(23), new Time(0), new Time(2)]

function DateSection() {
  const [day, setDay] = useState<CalendarDate | null>(date)
  const [time, setTime] = useState<Time | null>(morning)
  const [locale, setLocale] = useState("en-US")
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Dates and segmented fields</h2>
        </CardTitle>
        <CardDescription>
          Select a segment and use ↑ or ↓ to change it. Editing DateField also
          updates DatePicker. Switch language to change the display while
          keeping the same submitted values.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-4">
          <OptionGroup
            ariaLabel="Field language"
            value={locale}
            options={[
              { value: "en-US", label: "English (US)" },
              { value: "fr-FR", label: "Français" },
              { value: "ja-JP", label: "日本語" },
            ]}
            wrap
            onValueChange={setLocale}
          />
          <I18nProvider locale={locale}>
            <form
              aria-label="Date and time fields"
              className="flex flex-wrap items-end gap-4"
              onSubmit={(event) => event.preventDefault()}
            >
              <div className="grid gap-1.5">
                <span className="text-sm font-medium">DateField</span>
                <DateField
                  name="date"
                  aria-label="Date"
                  value={day}
                  onChange={setDay}
                />
              </div>
              <div className="grid gap-1.5">
                <span className="text-sm font-medium">TimeField</span>
                <TimeField
                  name="time"
                  aria-label="Time"
                  value={time}
                  onChange={setTime}
                />
              </div>
              <output className="rounded-md bg-muted px-3 py-2 font-mono text-xs">
                {day?.toString() ?? "—"} · {time?.toString() ?? "—"}
              </output>
            </form>
            <div className="flex flex-wrap gap-4">
              <div className="grid gap-1.5">
                <span className="text-sm font-medium">DatePicker</span>
                <DatePicker value={day} onValueChange={setDay}>
                  <DatePickerTrigger>
                    <DatePickerValue placeholder="Choose a date" />
                  </DatePickerTrigger>
                  <DatePickerContent>
                    <DatePickerHeader>
                      <DatePickerTitle>Choose a date</DatePickerTitle>
                    </DatePickerHeader>
                    <DatePickerField aria-label="Selected date" />
                    <DatePickerCalendar />
                  </DatePickerContent>
                </DatePicker>
              </div>
              <div className="grid gap-1.5">
                <span className="text-sm font-medium">DateRangePicker</span>
                <DateRangePicker
                  defaultValue={{ start: date, end: date.add({ days: 4 }) }}
                  commitMode="staged"
                >
                  <DateRangePickerTrigger>
                    <DateRangePickerValue placeholder="Choose a stay" />
                  </DateRangePickerTrigger>
                  <DateRangePickerContent>
                    <DateRangePickerHeader>
                      <DateRangePickerTitle>Choose a stay</DateRangePickerTitle>
                    </DateRangePickerHeader>
                    <span className="text-sm font-medium">Check-in</span>
                    <DateRangePickerField bound="start" aria-label="Check-in" />
                    <span className="text-sm font-medium">Check-out</span>
                    <DateRangePickerField bound="end" aria-label="Check-out" />
                    <DateRangePickerCalendar />
                    <DateRangePickerFooter>
                      <DateRangePickerCancel />
                      <DateRangePickerApply />
                    </DateRangePickerFooter>
                  </DateRangePickerContent>
                </DateRangePicker>
              </div>
            </div>
          </I18nProvider>
        </div>
      </CardContent>
    </Card>
  )
}

type TimePlaygroundView = "slots" | "list" | "wheel" | "field"

const PLAYGROUND_MIN_TIME = new Time(9)
const PLAYGROUND_MAX_TIME = new Time(12)
const NIGHT_SHIFT_DEFAULT = { start: new Time(22), end: new Time(2) }
const DAY_SHIFT_END = new Time(11)

function TimePickerViewControl({
  view,
}: {
  readonly view: TimePlaygroundView
}) {
  if (view === "field") return null
  if (view === "wheel") {
    return <TimePickerWheel aria-label="Meeting time wheel" />
  }
  const Control = view === "list" ? TimePickerList : TimePickerSlots
  return <Control aria-label="Available appointments" items={appointments} />
}

function TimeRangePickerViewControl({
  view,
  bound,
  items,
}: {
  readonly view: TimePlaygroundView
  readonly bound: "start" | "end"
  readonly items: readonly Time[]
}) {
  if (view === "field") return null
  if (view === "wheel") {
    return (
      <TimeRangePickerWheel
        bound={bound}
        aria-label={bound === "start" ? "Start time wheel" : "End time wheel"}
      />
    )
  }
  const Control = view === "list" ? TimeRangePickerList : TimeRangePickerSlots
  return (
    <Control
      bound={bound}
      aria-label={bound === "start" ? "Start options" : "End options"}
      items={items}
    />
  )
}

export function TimeWorkbenchSection() {
  const [view, setView] = useState<TimePlaygroundView>("slots")
  const [hourCycle, setHourCycle] = useState<"12" | "24">("24")
  const [granularity, setGranularity] = useState<"minute" | "second">("minute")
  const [commitMode, setCommitMode] = useState<"staged" | "immediate">("staged")
  const [dismissPolicy, setDismissPolicy] = useState<
    "discard" | "prevent" | "commit"
  >("discard")
  const [overnight, setOvernight] = useState<"day" | "overnight">("day")
  const shared = {
    hourCycle: hourCycle === "12" ? 12 : 24,
    granularity,
    commitMode,
    dismissPolicy,
    locale: "en-US",
  } as const
  const isNight = overnight === "overnight"
  return (
    <>
      <DateSection />
      <Card data-testid="time-playground-stage">
        <CardHeader>
          <CardTitle>
            <h2>Time and availability</h2>
          </CardTitle>
          <CardDescription>
            Try keyboard entry alongside available times. The 10:30 appointment
            is unavailable. Switch to an overnight shift to choose an end time
            after midnight.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap gap-3">
              <OptionGroup
                ariaLabel="Time view"
                value={view}
                options={[
                  { value: "slots", label: "Slots" },
                  { value: "list", label: "List" },
                  { value: "wheel", label: "Wheel" },
                  { value: "field", label: "Field only" },
                ]}
                wrap
                onValueChange={setView}
              />
              <OptionGroup
                ariaLabel="Hour cycle"
                value={hourCycle}
                options={[
                  { value: "12", label: "12h" },
                  { value: "24", label: "24h" },
                ]}
                onValueChange={setHourCycle}
              />
              <OptionGroup
                ariaLabel="Precision"
                value={granularity}
                options={[
                  { value: "minute", label: "Minutes" },
                  { value: "second", label: "Seconds" },
                ]}
                onValueChange={setGranularity}
              />
              <OptionGroup
                ariaLabel="Commit mode"
                value={commitMode}
                options={[
                  { value: "staged", label: "Staged" },
                  { value: "immediate", label: "Immediate" },
                ]}
                onValueChange={setCommitMode}
              />
              {commitMode === "staged" && (
                <OptionGroup
                  ariaLabel="Staged dismissal"
                  value={dismissPolicy}
                  options={[
                    { value: "discard", label: "Discard on dismiss" },
                    { value: "prevent", label: "Prevent dismissal" },
                    { value: "commit", label: "Apply on dismiss" },
                  ]}
                  wrap
                  onValueChange={setDismissPolicy}
                />
              )}
              <OptionGroup
                ariaLabel="Shift"
                value={overnight}
                options={[
                  { value: "day", label: "Day" },
                  { value: "overnight", label: "Overnight" },
                ]}
                onValueChange={setOvernight}
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <div className="grid gap-1.5">
                <span className="text-sm font-medium">TimePicker</span>
                <TimePicker
                  {...shared}
                  defaultValue={morning}
                  minValue={PLAYGROUND_MIN_TIME}
                  maxValue={PLAYGROUND_MAX_TIME}
                  isTimeUnavailable={(value) =>
                    value.hour === 10 && value.minute === 30
                  }
                >
                  <TimePickerTrigger data-testid="time-picker-trigger">
                    <TimePickerValue placeholder="Choose a time" />
                  </TimePickerTrigger>
                  <TimePickerContent>
                    <TimePickerHeader>
                      <TimePickerTitle>Meeting time</TimePickerTitle>
                    </TimePickerHeader>
                    <TimePickerField aria-label="Meeting time" />
                    <TimePickerViewControl view={view} />
                    <TimePickerFooter>
                      <TimePickerClear className="me-auto" />
                      <TimePickerCancel />
                      <TimePickerApply />
                    </TimePickerFooter>
                  </TimePickerContent>
                </TimePicker>
              </div>
              <div className="grid min-w-0 gap-1.5">
                <span className="text-sm font-medium">TimeRangePicker</span>
                <TimeRangePicker
                  key={overnight}
                  {...shared}
                  allowOvernight={isNight}
                  minDurationSeconds={1800}
                  defaultValue={
                    isNight
                      ? NIGHT_SHIFT_DEFAULT
                      : { start: morning, end: DAY_SHIFT_END }
                  }
                >
                  <TimeRangePickerTrigger data-testid="time-range-picker-trigger">
                    <TimeRangePickerValue placeholder="Choose a shift" />
                  </TimeRangePickerTrigger>
                  <TimeRangePickerContent>
                    <TimeRangePickerHeader>
                      <TimeRangePickerTitle>
                        {isNight ? "Overnight shift" : "Day shift"}
                      </TimeRangePickerTitle>
                    </TimeRangePickerHeader>
                    <span className="text-sm font-medium">Start time</span>
                    <TimeRangePickerField
                      bound="start"
                      aria-label="Start time"
                    />
                    <TimeRangePickerViewControl
                      view={view}
                      bound="start"
                      items={isNight ? evening : appointments}
                    />
                    <span className="text-sm font-medium">End time</span>
                    <TimeRangePickerField bound="end" aria-label="End time" />
                    <TimeRangePickerViewControl
                      view={view}
                      bound="end"
                      items={isNight ? night : appointments}
                    />
                    <TimeRangePickerFooter>
                      <TimeRangePickerClear className="me-auto" />
                      <TimeRangePickerCancel />
                      <TimeRangePickerApply />
                    </TimeRangePickerFooter>
                  </TimeRangePickerContent>
                </TimeRangePicker>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  )
}
