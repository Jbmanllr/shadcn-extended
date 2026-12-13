import type { BuilderContentId } from "../adaptive-builder-model"

export type StagedStateKey =
  | "faceted-filter"
  | "framework"
  | "calendar"
  | "calendar-range"
  | "date-picker"
  | "date-range-picker"
  | "time-picker"
  | "time-range-picker"
  | "date-time-picker"

interface StateSpec {
  readonly stateVar: string
  readonly setVar: string
  readonly multiVar: string
  readonly tsType: string
  readonly init: string
  readonly extType?: readonly [string, ...string[]]
}

export const STATE_SPECS: Readonly<Record<StagedStateKey, StateSpec>> =
  Object.freeze({
    "faceted-filter": {
      stateVar: "selectedFacets",
      setVar: "setSelectedFacets",
      multiVar: "stagedFacets",
      tsType: "string[]",
      init: '["todo"]',
    },
    framework: {
      stateVar: "framework",
      setVar: "setFramework",
      multiVar: "stagedFramework",
      tsType: "string | null",
      init: '"React Router"',
    },
    calendar: {
      stateVar: "date",
      setVar: "setDate",
      multiVar: "stagedDate",
      tsType: "Date | undefined",
      init: '() => new Date("2026-06-15T12:00:00.000Z")',
    },
    "calendar-range": {
      stateVar: "dateRange",
      setVar: "setDateRange",
      multiVar: "stagedDateRange",
      tsType: "DateRange | undefined",
      init: '() => ({ from: new Date("2026-06-15T12:00:00.000Z"), to: new Date("2026-06-18T12:00:00.000Z") })',
      extType: ["react-day-picker", "type DateRange"],
    },
    "date-picker": {
      stateVar: "date",
      setVar: "setDate",
      multiVar: "stagedDate",
      tsType: "CalendarDate | null",
      init: "() => new CalendarDate(2026, 6, 15)",
      extType: ["@internationalized/date", "CalendarDate"],
    },
    "date-range-picker": {
      stateVar: "dateRange",
      setVar: "setDateRange",
      multiVar: "stagedDateRange",
      tsType: "{ start: CalendarDate; end: CalendarDate } | null",
      init: "() => ({ start: new CalendarDate(2026, 6, 15), end: new CalendarDate(2026, 6, 19) })",
      extType: ["@internationalized/date", "CalendarDate"],
    },
    "time-picker": {
      stateVar: "time",
      setVar: "setTime",
      multiVar: "stagedTime",
      tsType: "Time | null",
      init: "() => new Time(9, 30)",
      extType: ["@internationalized/date", "Time"],
    },
    "time-range-picker": {
      stateVar: "timeRange",
      setVar: "setTimeRange",
      multiVar: "stagedTimeRange",
      tsType: "{ start: Time; end: Time } | null",
      init: "() => ({ start: new Time(9), end: new Time(10, 30) })",
      extType: ["@internationalized/date", "Time"],
    },
    "date-time-picker": {
      stateVar: "dateTime",
      setVar: "setDateTime",
      multiVar: "stagedDateTime",
      tsType: "ZonedDateTime | null",
      init: '() => parseZonedDateTime("2026-06-15T10:30[America/New_York]")',
      extType: [
        "@internationalized/date",
        "Time",
        "type ZonedDateTime",
        "parseZonedDateTime",
      ],
    },
  })

export const CONTENT_STATE_KEY: Readonly<
  Partial<Record<BuilderContentId, StagedStateKey>>
> = Object.freeze({
  "faceted-filter": "faceted-filter",
  combobox: "framework",
  select: "framework",
  calendar: "calendar",
  "calendar-range": "calendar-range",
  "date-field": "date-picker",
  "time-field": "time-picker",
  "date-picker": "date-picker",
  "date-range-picker": "date-range-picker",
  "time-picker": "time-picker",
  "time-range-picker": "time-range-picker",
  "date-time-picker": "date-time-picker",
})
