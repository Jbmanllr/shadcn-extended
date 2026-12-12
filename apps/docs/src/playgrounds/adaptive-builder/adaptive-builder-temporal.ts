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

interface TemporalSpec {
  readonly prefix: string
  readonly popupParts: string
  readonly inlineParts: string
  readonly overlayParts: string
  readonly popupExtra: string
  readonly panelExtra: string
  readonly triggerW: string
  readonly placeholder: string
  readonly title: string
  readonly popupBody: readonly string[]
  readonly inlineBody: readonly string[]
  readonly overlayBody: readonly string[]
  readonly lead: string
  readonly leadSingle: string
}

export const TEMPORAL_SPECS: Readonly<Record<TemporalContentId, TemporalSpec>> =
  Object.freeze({
    "time-picker": {
      prefix: "TimePicker",
      popupParts: ". Columns Content Footer Header Now Title Trigger Value",
      inlineParts: ". Columns Footer Header Now Panel Title",
      overlayParts: ". Columns Panel",
      popupExtra: " hourCycle={12} minuteStep={5}",
      panelExtra: " hourCycle={12} minuteStep={15}",
      triggerW: "w-44",
      placeholder: "Pick time",
      title: "Meeting time",
      popupBody: [
        "    <TimePickerHeader><TimePickerTitle>Meeting time</TimePickerTitle></TimePickerHeader>",
        "    <TimePickerColumns />",
      ],
      inlineBody: [
        "    <TimePickerHeader><TimePickerTitle>Meeting time</TimePickerTitle></TimePickerHeader>",
        "    <TimePickerColumns />",
        '    <TimePickerFooter visibility="always"><TimePickerNow className="me-auto" /></TimePickerFooter>',
      ],
      overlayBody: ["    <TimePickerColumns />"],
      lead: '<TimePickerNow className="me-auto" />',
      leadSingle: '<TimePickerNow className="me-auto" />',
    },
    "time-range-picker": {
      prefix: "TimeRangePicker",
      popupParts: ". Content Duration Footer Header Slots Title Trigger Value",
      inlineParts: ". Duration Footer Header Panel Slots Title",
      overlayParts: ". Duration Footer Panel Slots",
      popupExtra: ' min="08:00" max="18:00" minuteStep={15}',
      panelExtra: ' min="08:00" max="18:00" minuteStep={30}',
      triggerW: "w-56",
      placeholder: "Pick range",
      title: "Focus block",
      popupBody: [
        "    <TimeRangePickerHeader><TimeRangePickerTitle>Focus block</TimeRangePickerTitle></TimeRangePickerHeader>",
        '    <TimeRangePickerSlots className="grid-cols-4" />',
      ],
      inlineBody: [
        "    <TimeRangePickerHeader><TimeRangePickerTitle>Focus block</TimeRangePickerTitle></TimeRangePickerHeader>",
        '    <TimeRangePickerSlots className="grid-cols-4" />',
        '    <TimeRangePickerFooter visibility="always"><TimeRangePickerDuration /></TimeRangePickerFooter>',
      ],
      overlayBody: [
        '    <TimeRangePickerSlots className="grid-cols-4" />',
        '    <TimeRangePickerFooter visibility="always"><TimeRangePickerDuration /></TimeRangePickerFooter>',
      ],
      lead: '<TimeRangePickerDuration className="me-auto" />',
      leadSingle: "<TimeRangePickerDuration />",
    },
    "date-time-picker": {
      prefix: "DateTimePicker",
      popupParts: ". Calendar Content Footer Now TimeColumns Trigger Value",
      inlineParts: ". Calendar Footer Now Panel TimeColumns",
      overlayParts: ". Calendar Panel TimeColumns",
      popupExtra: ' timeZone="America/New_York" minuteStep={15}',
      panelExtra: ' timeZone="America/New_York" minuteStep={15}',
      triggerW: "w-60",
      placeholder: "Pick date & time",
      title: "Schedule event",
      popupBody: [
        '    <div className="flex flex-col sm:flex-row">',
        "      <DateTimePickerCalendar />",
        "      <DateTimePickerTimeColumns />",
        "    </div>",
      ],
      inlineBody: [
        '    <div className="flex flex-col sm:flex-row">',
        "      <DateTimePickerCalendar />",
        "      <DateTimePickerTimeColumns />",
        "    </div>",
        '    <DateTimePickerFooter visibility="always"><DateTimePickerNow className="me-auto" /></DateTimePickerFooter>',
      ],
      overlayBody: [
        "    <DateTimePickerCalendar />",
        "    <DateTimePickerTimeColumns />",
      ],
      lead: '<DateTimePickerNow className="me-auto" />',
      leadSingle: '<DateTimePickerNow className="me-auto" />',
    },
  })
