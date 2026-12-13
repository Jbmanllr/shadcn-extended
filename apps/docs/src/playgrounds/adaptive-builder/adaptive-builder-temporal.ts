import { Time } from "@internationalized/date"
import type { ResolvedBuilderTier } from "./adaptive-builder-catalog"

export type TemporalContentId =
  | "date-picker"
  | "date-range-picker"
  | "time-picker"
  | "time-range-picker"
  | "date-time-picker"

// The two bounds and the active slot belong to one public picker root.
// Keep it above Adaptive while its panel changes presentation.
export function sharesTimeRangePicker(tiers: readonly ResolvedBuilderTier[]) {
  const visible = tiers.filter((tier) => tier.effectivePair !== null)
  return (
    visible.length > 1 &&
    visible.every(
      ({ effectivePair: pair }) =>
        pair?.content.id === "time-range-picker" &&
        pair.container.id !== "inline" &&
        pair.container.id !== "hover-card",
    )
  )
}

// The preview and exported JSX share the same bounds.
export const STUDIO_TIMES = {
  "date-picker": {},
  "date-range-picker": {},
  "time-picker": {
    minValue: new Time(9),
    maxValue: new Time(14, 30),
    minuteStep: 30,
    hourCycle: 24,
  },
  "time-range-picker": {
    minValue: new Time(8),
    maxValue: new Time(18),
    minuteStep: 30,
    hourCycle: 24,
  },
  "date-time-picker": {
    timeZone: "America/New_York",
    locale: "en-US",
    hourCycle: 24,
    minTime: new Time(9),
    maxTime: new Time(12, 30),
    minuteStep: 30,
  },
} as const

export function temporalAttributes(kind: TemporalContentId) {
  return Object.entries(STUDIO_TIMES[kind])
    .map(([key, value]) => {
      if (value instanceof Time)
        return ` ${key}={new Time(${value.hour}, ${value.minute})}`
      return ` ${key}=${typeof value === "number" ? `{${value}}` : JSON.stringify(value)}`
    })
    .join("")
}

function pickerSpec(
  prefix: string,
  title: string,
  placeholder: string,
  triggerW: string,
  parts: string,
  body: readonly string[],
) {
  return {
    prefix,
    title,
    placeholder,
    triggerW,
    popupParts: `. Content Footer Header Title Trigger Value Clear ${parts}`,
    panelParts: `. Panel ${parts}`,
    popupBody: [
      `    <${prefix}Header><${prefix}Title>${title}</${prefix}Title></${prefix}Header>`,
      ...body,
    ],
    panelBody: body,
  }
}

export const TEMPORAL_SPECS = {
  "date-picker": pickerSpec(
    "DatePicker",
    "Choose a date",
    "Pick a date",
    "w-48",
    "Field Calendar",
    ['    <DatePickerField aria-label="Date" />', "    <DatePickerCalendar />"],
  ),
  "date-range-picker": pickerSpec(
    "DateRangePicker",
    "Choose a stay",
    "Pick a date range",
    "w-64",
    "Field Calendar",
    [
      '    <DateRangePickerField bound="start" aria-label="Check-in" />',
      '    <DateRangePickerField bound="end" aria-label="Check-out" />',
      "    <DateRangePickerCalendar />",
    ],
  ),
  "time-picker": pickerSpec(
    "TimePicker",
    "Meeting time",
    "Pick a time",
    "w-44",
    "Field Slots",
    [
      '    <TimePickerField aria-label="Meeting time" />',
      '    <TimePickerSlots aria-label="Available times" className="grid-cols-3" />',
    ],
  ),
  "time-range-picker": pickerSpec(
    "TimeRangePicker",
    "Focus block",
    "Pick a time range",
    "w-56",
    "Field Slots",
    [
      '    <TimeRangePickerField bound="start" aria-label="Start time" />',
      '    <TimeRangePickerSlots bound="start" aria-label="Start options" className="max-h-36 grid-cols-3" />',
      '    <TimeRangePickerField bound="end" aria-label="End time" />',
      '    <TimeRangePickerSlots bound="end" aria-label="End options" className="max-h-36 grid-cols-3" />',
    ],
  ),
  "date-time-picker": pickerSpec(
    "DateTimePicker",
    "Schedule event",
    "Pick date & time",
    "w-60",
    "Calendar TimeField TimeSlots Occurrence",
    [
      "    <DateTimePickerCalendar />",
      '    <DateTimePickerTimeField aria-label="Meeting time" />',
      "    <DateTimePickerOccurrence />",
      '    <DateTimePickerTimeSlots aria-label="Available times" />',
    ],
  ),
} satisfies Record<TemporalContentId, ReturnType<typeof pickerSpec>>
