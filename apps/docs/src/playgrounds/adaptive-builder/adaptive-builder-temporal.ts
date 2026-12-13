import type { ResolvedBuilderTier } from "./adaptive-builder-catalog"

export type TemporalContentId =
  "time-picker" | "time-range-picker" | "date-time-picker"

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

// These same bounds drive native columns, embedded slots and the copied JSX.
export const STUDIO_TIMES = {
  "time-picker": { min: "09:00", max: "14:30", minuteStep: 30, hourCycle: 24 },
  "time-range-picker": { min: "08:00", max: "18:00", minuteStep: 30 },
  "date-time-picker": {
    timeZone: "America/New_York",
    locale: "en-US",
    hourCycle: 24,
    minTime: "09:00",
    maxTime: "12:30",
    minuteStep: 30,
  },
} as const

export function temporalAttributes(kind: TemporalContentId) {
  return Object.entries(STUDIO_TIMES[kind])
    .map(
      ([key, value]) =>
        ` ${key}=${typeof value === "number" ? `{${value}}` : JSON.stringify(value)}`,
    )
    .join("")
}

interface TemporalSpec {
  readonly prefix: string
  readonly popupParts: string
  readonly panelParts: string
  readonly triggerW: string
  readonly placeholder: string
  readonly title: string
  readonly popupBody: readonly string[]
  readonly panelBody: (inline: boolean) => readonly string[]
  readonly lead: string
  readonly leadSingle: string
}

export const TEMPORAL_SPECS: Readonly<Record<TemporalContentId, TemporalSpec>> =
  Object.freeze({
    "time-picker": {
      prefix: "TimePicker",
      popupParts: ". Columns Content Footer Header Now Title Trigger Value",
      panelParts: ". Footer Now Panel Slots",
      triggerW: "w-44",
      placeholder: "Pick a time",
      title: "Meeting time",
      popupBody: [
        "    <TimePickerHeader><TimePickerTitle>Meeting time</TimePickerTitle></TimePickerHeader>",
        "    <TimePickerColumns />",
      ],
      panelBody: (inline: boolean) => [
        `    <TimePickerSlots aria-label="Available times"${inline ? ' className="grid-cols-3"' : ""} />`,
        '    <TimePickerFooter visibility="always"><TimePickerNow className="me-auto" /></TimePickerFooter>',
      ],
      lead: '<TimePickerNow className="me-auto" />',
      leadSingle: '<TimePickerNow className="me-auto" />',
    },
    "time-range-picker": {
      prefix: "TimeRangePicker",
      popupParts: ". Content Duration Footer Header Slots Title Trigger Value",
      panelParts: ". Duration Footer Panel Slots Value",
      triggerW: "w-56",
      placeholder: "Pick a time range",
      title: "Focus block",
      popupBody: [
        "    <TimeRangePickerHeader><TimeRangePickerTitle>Focus block</TimeRangePickerTitle></TimeRangePickerHeader>",
        '    <TimeRangePickerSlots aria-label="Time range slots" className="grid-cols-3" />',
      ],
      panelBody: (inline: boolean) => [
        `    <TimeRangePickerSlots aria-label="Time range slots"${inline ? ' className="grid-cols-3"' : ""} />`,
        '    <TimeRangePickerFooter visibility="always"><TimeRangePickerValue className="me-auto" /><TimeRangePickerDuration /></TimeRangePickerFooter>',
      ],
      lead: '<TimeRangePickerDuration className="me-auto" />',
      leadSingle: "<TimeRangePickerDuration />",
    },
    "date-time-picker": {
      prefix: "DateTimePicker",
      popupParts:
        ". Calendar Content Footer Header Now TimeColumns Title Trigger Value",
      panelParts: ". Calendar Footer Now Panel TimeSlots",
      triggerW: "w-60",
      placeholder: "Pick date & time",
      title: "Schedule event",
      popupBody: [
        "    <DateTimePickerHeader><DateTimePickerTitle>Schedule event</DateTimePickerTitle></DateTimePickerHeader>",
        '    <div className="flex flex-col sm:flex-row">',
        "      <DateTimePickerCalendar />",
        "      <DateTimePickerTimeColumns />",
        "    </div>",
      ],
      panelBody: () => [
        "    <DateTimePickerCalendar />",
        '    <DateTimePickerTimeSlots aria-label="Available times" />',
        '    <DateTimePickerFooter visibility="always"><DateTimePickerNow className="me-auto" /></DateTimePickerFooter>',
      ],
      lead: '<DateTimePickerNow className="me-auto" />',
      leadSingle: '<DateTimePickerNow className="me-auto" />',
    },
  })
