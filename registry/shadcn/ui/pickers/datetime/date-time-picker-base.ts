import {
  toCalendarDateTime,
  toZoned,
  type CalendarDate,
  type Time,
  type ZonedDateTime,
} from "@internationalized/date"

export interface DateTimeBounds {
  timeZone: string
  minValue?: ZonedDateTime
  maxValue?: ZonedDateTime
}

type Resolution =
  | { kind: "gap" }
  | { kind: "exact"; value: ZonedDateTime }
  | { kind: "ambiguous"; values: readonly [ZonedDateTime, ZonedDateTime] }
  | { kind: "unavailable" }

export function resolveDateTime(
  date: CalendarDate,
  time: Time,
  { timeZone, minValue, maxValue }: DateTimeBounds,
): Resolution {
  const local = toCalendarDateTime(date, time)
  const earlier = toZoned(local, timeZone, "earlier")
  // The library shifts a skipped clock time across the gap. A shift changes what was entered.
  if (toCalendarDateTime(earlier).compare(local) !== 0) return { kind: "gap" }
  const later = toZoned(local, timeZone, "later")
  const withinBounds = (value: ZonedDateTime) =>
    (!minValue || minValue.compare(value) <= 0) &&
    (!maxValue || maxValue.compare(value) >= 0)
  if (
    earlier.compare(later) !== 0 &&
    withinBounds(earlier) &&
    withinBounds(later)
  ) {
    return { kind: "ambiguous", values: [earlier, later] }
  }
  if (withinBounds(earlier)) return { kind: "exact", value: earlier }
  if (withinBounds(later)) return { kind: "exact", value: later }
  return { kind: "unavailable" }
}
