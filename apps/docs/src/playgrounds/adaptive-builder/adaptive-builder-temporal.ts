import { Time } from "@internationalized/date"
import { BUILDER_CONTENT_BY_ID } from "./adaptive-builder-catalog"
import { TEMPORAL_FIELD_SPECS } from "./definitions/payload-specs"

export type TemporalContentId =
  | "date-picker"
  | "date-range-picker"
  | "time-picker"
  | "time-range-picker"
  | "date-time-picker"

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
  id: TemporalContentId,
  prefix: string,
  placeholder: string,
  triggerW: string,
  parts: string,
  body: readonly string[],
) {
  const { title } = BUILDER_CONTENT_BY_ID[id].overlay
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

export function buildTimeRangeFieldLines(indent: string): string[] {
  return TEMPORAL_FIELD_SPECS.timeRangeBounds.flatMap(
    ({ bound, fieldAriaLabel, slotsAriaLabel }) => [
      `${indent}<TimeRangePickerField bound="${bound}" aria-label="${fieldAriaLabel}" />`,
      `${indent}<TimeRangePickerSlots bound="${bound}" aria-label="${slotsAriaLabel}" className="${TEMPORAL_FIELD_SPECS.timeRangeSlotsClassName}" />`,
    ],
  )
}

export const TEMPORAL_SPECS = {
  "date-picker": pickerSpec(
    "date-picker",
    "DatePicker",
    "Pick a date",
    "w-48",
    "Field Calendar",
    [
      `    <DatePickerField aria-label="${TEMPORAL_FIELD_SPECS.dateFieldAriaLabel}" />`,
      "    <DatePickerCalendar />",
    ],
  ),
  "date-range-picker": pickerSpec(
    "date-range-picker",
    "DateRangePicker",
    "Pick a date range",
    "w-64",
    "Field Calendar",
    [
      `    <DateRangePickerField bound="start" aria-label="${TEMPORAL_FIELD_SPECS.dateRangeStartAriaLabel}" />`,
      `    <DateRangePickerField bound="end" aria-label="${TEMPORAL_FIELD_SPECS.dateRangeEndAriaLabel}" />`,
      "    <DateRangePickerCalendar />",
    ],
  ),
  "time-picker": pickerSpec(
    "time-picker",
    "TimePicker",
    "Pick a time",
    "w-44",
    "Field Slots",
    [
      `    <TimePickerField aria-label="${TEMPORAL_FIELD_SPECS.timePickerFieldAriaLabel}" />`,
      `    <TimePickerSlots aria-label="${TEMPORAL_FIELD_SPECS.timePickerSlotsAriaLabel}" className="${TEMPORAL_FIELD_SPECS.timePickerSlotsClassName}" />`,
    ],
  ),
  "time-range-picker": pickerSpec(
    "time-range-picker",
    "TimeRangePicker",
    "Pick a time range",
    "w-56",
    "Field Slots",
    buildTimeRangeFieldLines("    "),
  ),
  "date-time-picker": pickerSpec(
    "date-time-picker",
    "DateTimePicker",
    "Pick date & time",
    "w-60",
    "Calendar TimeField TimeSlots Occurrence",
    [
      "    <DateTimePickerCalendar />",
      `    <DateTimePickerTimeField aria-label="${TEMPORAL_FIELD_SPECS.dateTimeFieldAriaLabel}" />`,
      "    <DateTimePickerOccurrence />",
      `    <DateTimePickerTimeSlots aria-label="${TEMPORAL_FIELD_SPECS.dateTimeSlotsAriaLabel}" />`,
    ],
  ),
} satisfies Record<TemporalContentId, ReturnType<typeof pickerSpec>>
