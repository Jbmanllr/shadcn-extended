import type { ResolvedBuilderTier } from "./adaptive-builder-catalog"

export const STUDIO_TIME_ZONE = "America/New_York"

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

interface TemporalSpec {
  readonly prefix: string
  readonly popupParts: string
  readonly panelParts: string
  readonly popupExtra: string
  readonly panelExtra: string
  readonly triggerW: string
  readonly placeholder: string
  readonly title: string
  readonly popupBody: readonly string[]
  readonly panelBody: readonly string[]
  readonly lead: string
  readonly leadSingle: string
}

export const TEMPORAL_SPECS: Readonly<Record<TemporalContentId, TemporalSpec>> =
  Object.freeze({
    "time-picker": {
      prefix: "TimePicker",
      popupParts: ". Columns Content Footer Header Now Title Trigger Value",
      panelParts: ". Footer Now Panel Slots",
      popupExtra: ' locale="en-US" hourCycle={12} minuteStep={5}',
      panelExtra: ' min="09:00" max="14:30" minuteStep={30}',
      triggerW: "w-44",
      placeholder: "Pick a time",
      title: "Meeting time",
      popupBody: [
        "    <TimePickerHeader><TimePickerTitle>Meeting time</TimePickerTitle></TimePickerHeader>",
        "    <TimePickerColumns />",
      ],
      panelBody: [
        '    <TimePickerSlots aria-label="Available times" className="grid-cols-3" />',
        '    <TimePickerFooter visibility="always"><TimePickerNow className="me-auto" /></TimePickerFooter>',
      ],
      lead: '<TimePickerNow className="me-auto" />',
      leadSingle: '<TimePickerNow className="me-auto" />',
    },
    "time-range-picker": {
      prefix: "TimeRangePicker",
      popupParts: ". Content Duration Footer Header Slots Title Trigger Value",
      panelParts: ". Duration Footer Panel Slots",
      popupExtra: ' min="08:00" max="18:00" minuteStep={30}',
      panelExtra: ' min="09:00" max="14:30" minuteStep={30}',
      triggerW: "w-56",
      placeholder: "Pick a time range",
      title: "Focus block",
      popupBody: [
        "    <TimeRangePickerHeader><TimeRangePickerTitle>Focus block</TimeRangePickerTitle></TimeRangePickerHeader>",
        '    <TimeRangePickerSlots aria-label="Time range slots" className="grid-cols-3" />',
      ],
      panelBody: [
        '    <TimeRangePickerSlots aria-label="Time range slots" className="grid-cols-3" />',
        '    <TimeRangePickerFooter visibility="always"><TimeRangePickerDuration /></TimeRangePickerFooter>',
      ],
      lead: '<TimeRangePickerDuration className="me-auto" />',
      leadSingle: "<TimeRangePickerDuration />",
    },
    "date-time-picker": {
      prefix: "DateTimePicker",
      popupParts:
        ". Calendar Content Footer Header Now TimeColumns Title Trigger Value",
      panelParts: ". Calendar Footer Now Panel TimeSlots",
      popupExtra: ` timeZone="${STUDIO_TIME_ZONE}" locale="en-US" hourCycle={12} minuteStep={15}`,
      panelExtra: ` timeZone="${STUDIO_TIME_ZONE}" locale="en-US" hourCycle={24} minTime="09:00" maxTime="12:30" minuteStep={30}`,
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
      panelBody: [
        '    <div className="flex flex-col sm:flex-row">',
        '      <DateTimePickerCalendar className="mx-auto sm:mx-0" />',
        '      <div className="min-w-0 flex-1 border-t p-2 sm:border-t-0 sm:border-s">',
        '        <DateTimePickerTimeSlots aria-label="Available times" className="grid-cols-2" />',
        "      </div>",
        "    </div>",
        '    <DateTimePickerFooter visibility="always"><DateTimePickerNow className="me-auto" /></DateTimePickerFooter>',
      ],
      lead: '<DateTimePickerNow className="me-auto" />',
      leadSingle: '<DateTimePickerNow className="me-auto" />',
    },
  })
