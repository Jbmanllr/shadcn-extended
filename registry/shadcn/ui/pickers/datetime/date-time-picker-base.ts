import {
  Time,
  toCalendarDate,
  toCalendarDateTime,
  toTime,
  toZoned,
  type CalendarDate,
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

export interface WallTimeInterval {
  readonly startMs: number
  readonly endMs: number
}

export type DateTimeWallTimeProjection =
  | { readonly kind: "unconstrained" }
  | {
      readonly kind: "intervals"
      readonly intervals: readonly WallTimeInterval[]
    }
  | {
      readonly kind: "predicate"
      readonly isUnavailable: (time: Time) => boolean
    }

const DAY_MS = 86_400_000
const MAX_TIME_MS = DAY_MS - 1

function timeToMs(time: Time): number {
  return (
    ((time.hour * 60 + time.minute) * 60 + time.second) * 1000 +
    time.millisecond
  )
}

function msToTime(ms: number): Time {
  const clamped = Math.max(0, Math.min(MAX_TIME_MS, Math.trunc(ms)))
  const millisecond = clamped % 1000
  const totalSeconds = Math.floor(clamped / 1000)
  const second = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minute = totalMinutes % 60
  const hour = Math.floor(totalMinutes / 60)
  return new Time(hour, minute, second, millisecond)
}

function normalizeWallTimeIntervals(
  intervals: readonly WallTimeInterval[],
): readonly WallTimeInterval[] {
  const clamped: WallTimeInterval[] = []
  for (const interval of intervals) {
    const startMs = Math.max(0, Math.ceil(interval.startMs))
    const endMs = Math.min(MAX_TIME_MS, Math.floor(interval.endMs))
    if (startMs <= endMs) {
      clamped.push({ startMs, endMs })
    }
  }
  if (clamped.length <= 1) return clamped
  clamped.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
  const merged: WallTimeInterval[] = []
  for (const next of clamped) {
    const prev = merged[merged.length - 1]
    if (prev && next.startMs <= prev.endMs + 1) {
      merged[merged.length - 1] = {
        startMs: prev.startMs,
        endMs: Math.max(prev.endMs, next.endMs),
      }
    } else {
      merged.push(next)
    }
  }
  return merged
}

function intersectConstantOffsetSegment(
  segStartMs: number,
  segEndMs: number,
  segStartEpoch: number,
  minEpoch: number,
  maxEpoch: number,
): readonly WallTimeInterval[] {
  const lo =
    minEpoch === Number.NEGATIVE_INFINITY
      ? segStartMs
      : Math.max(segStartMs, segStartMs + (minEpoch - segStartEpoch))
  const hi =
    maxEpoch === Number.POSITIVE_INFINITY
      ? segEndMs
      : Math.min(segEndMs, segStartMs + (maxEpoch - segStartEpoch))
  return lo <= hi ? [{ startMs: lo, endMs: hi }] : []
}

function findOffsetTransitionSecond(
  date: CalendarDate,
  timeZone: string,
  disambiguation: "earlier" | "later",
  initialOffset: number,
): number {
  let lo = 0
  let hi = 86_399
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    const sample = toZoned(
      toCalendarDateTime(date, msToTime(mid * 1000)),
      timeZone,
      disambiguation,
    )
    if (sample.offset === initialOffset) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}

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

/**
 * Project instant bounds and DST transitions on `date` into exact monotonic
 * Wall Time intervals (O(1) on normal days, O(log 86,400) on single-transition
 * DST days), falling back to a per-time `resolveDateTime` predicate only for
 * multi-transition or end-of-day-gap edge cases.
 */
export function projectDateTimeWallTime(
  date: CalendarDate,
  bounds: DateTimeBounds,
): DateTimeWallTimeProjection {
  const { timeZone, minValue, maxValue } = bounds
  const minEpoch = minValue
    ? minValue.toDate().getTime()
    : Number.NEGATIVE_INFINITY
  const maxEpoch = maxValue
    ? maxValue.toDate().getTime()
    : Number.POSITIVE_INFINITY
  if (minEpoch > maxEpoch) {
    return { kind: "intervals", intervals: [] }
  }

  const localStart = toCalendarDateTime(date, new Time(0, 0, 0, 0))
  const localEnd = toCalendarDateTime(date, new Time(23, 59, 59, 999))
  const dayStart = toZoned(localStart, timeZone, "earlier")
  const dayEnd = toZoned(localEnd, timeZone, "later")

  const startOnDate = toCalendarDate(dayStart).compare(date) === 0
  const endOnDate = toCalendarDate(dayEnd).compare(date) === 0
  if (!startOnDate && !endOnDate) {
    return { kind: "intervals", intervals: [] }
  }

  const dayStartEpoch = dayStart.toDate().getTime()
  const dayEndEpoch = dayEnd.toDate().getTime()
  const startUnshifted = toCalendarDateTime(dayStart).compare(localStart) === 0
  const endUnshifted = toCalendarDateTime(dayEnd).compare(localEnd) === 0

  // Normal non-DST day: wall time maps bijectively and monotonically to UTC epoch.
  if (
    startUnshifted &&
    endUnshifted &&
    dayStart.offset === dayEnd.offset &&
    dayEndEpoch - dayStartEpoch === MAX_TIME_MS
  ) {
    if (minEpoch <= dayStartEpoch && maxEpoch >= dayEndEpoch) {
      return { kind: "unconstrained" }
    }
    return {
      kind: "intervals",
      intervals: intersectConstantOffsetSegment(
        0,
        MAX_TIME_MS,
        dayStartEpoch,
        minEpoch,
        maxEpoch,
      ),
    }
  }

  // Midnight spring-forward gap (e.g. 00:00..00:59 skipped; "later" shifts forward onto the same date).
  if (!startUnshifted && endUnshifted) {
    const dayStartLater = toZoned(localStart, timeZone, "later")
    if (
      toCalendarDate(dayStartLater).compare(date) === 0 &&
      dayStartLater.offset === dayEnd.offset
    ) {
      const gapEndMs = timeToMs(toTime(dayStartLater))
      const startEpoch = dayStartLater.toDate().getTime()
      if (dayEndEpoch - startEpoch === MAX_TIME_MS - gapEndMs) {
        return {
          kind: "intervals",
          intervals: intersectConstantOffsetSegment(
            gapEndMs,
            MAX_TIME_MS,
            startEpoch,
            minEpoch,
            maxEpoch,
          ),
        }
      }
    }
  }

  // Interior spring-forward gap (single positive offset jump; "later" shifts gap times forward to dayEnd.offset).
  if (
    startUnshifted &&
    endUnshifted &&
    dayEnd.offset > dayStart.offset &&
    dayEndEpoch - dayStartEpoch ===
      MAX_TIME_MS - (dayEnd.offset - dayStart.offset)
  ) {
    const gapStartMs =
      findOffsetTransitionSecond(date, timeZone, "later", dayStart.offset) *
      1000
    const gapLocal = toCalendarDateTime(date, msToTime(gapStartMs))
    const shifted = toZoned(gapLocal, timeZone, "later")
    const gapEndMs =
      toCalendarDate(shifted).compare(date) === 0
        ? timeToMs(toTime(shifted))
        : DAY_MS
    const beforeGapLocal =
      gapStartMs > 0 ? toCalendarDateTime(date, msToTime(gapStartMs - 1)) : null
    const beforeGapUnshifted =
      beforeGapLocal !== null &&
      toCalendarDateTime(toZoned(beforeGapLocal, timeZone, "later")).compare(
        beforeGapLocal,
      ) === 0
    if (
      beforeGapUnshifted &&
      toCalendarDateTime(shifted).compare(gapLocal) !== 0 &&
      gapEndMs - gapStartMs === dayEnd.offset - dayStart.offset
    ) {
      const before = intersectConstantOffsetSegment(
        0,
        gapStartMs - 1,
        dayStartEpoch,
        minEpoch,
        maxEpoch,
      )
      const after =
        gapEndMs <= MAX_TIME_MS
          ? intersectConstantOffsetSegment(
              gapEndMs,
              MAX_TIME_MS,
              dayEndEpoch - (MAX_TIME_MS - gapEndMs),
              minEpoch,
              maxEpoch,
            )
          : []
      return {
        kind: "intervals",
        intervals: normalizeWallTimeIntervals([...before, ...after]),
      }
    }
  }

  // Fall-back day (single negative offset jump; every wall time exists, some twice).
  if (
    startUnshifted &&
    endUnshifted &&
    dayStart.offset > dayEnd.offset &&
    dayEndEpoch - dayStartEpoch ===
      MAX_TIME_MS + (dayStart.offset - dayEnd.offset)
  ) {
    if (minEpoch <= dayStartEpoch && maxEpoch >= dayEndEpoch) {
      return { kind: "unconstrained" }
    }
    if (minEpoch > dayEndEpoch || maxEpoch < dayStartEpoch) {
      return { kind: "intervals", intervals: [] }
    }
    const repeatStartMs =
      findOffsetTransitionSecond(date, timeZone, "later", dayStart.offset) *
      1000
    const shift = dayStart.offset - dayEnd.offset
    const repeatEndMs = repeatStartMs + shift
    const repeatStartLocal = toCalendarDateTime(date, msToTime(repeatStartMs))
    const startMatches =
      toZoned(repeatStartLocal, timeZone, "earlier").offset ===
        dayStart.offset &&
      toZoned(repeatStartLocal, timeZone, "later").offset === dayEnd.offset
    const endMatches =
      repeatEndMs > MAX_TIME_MS ||
      toZoned(
        toCalendarDateTime(date, msToTime(repeatEndMs)),
        timeZone,
        "earlier",
      ).offset === dayEnd.offset
    if (startMatches && endMatches) {
      const pass1 = intersectConstantOffsetSegment(
        0,
        Math.min(MAX_TIME_MS, repeatEndMs - 1),
        dayStartEpoch,
        minEpoch,
        maxEpoch,
      )
      const pass2 = intersectConstantOffsetSegment(
        repeatStartMs,
        MAX_TIME_MS,
        dayEndEpoch - (MAX_TIME_MS - repeatStartMs),
        minEpoch,
        maxEpoch,
      )
      return {
        kind: "intervals",
        intervals: normalizeWallTimeIntervals([...pass1, ...pass2]),
      }
    }
  }

  // Fallback for multi-transition or end-of-day-gap edge cases.
  return {
    kind: "predicate",
    isUnavailable: (time: Time) => {
      const result = resolveDateTime(date, time, bounds)
      return result.kind === "gap" || result.kind === "unavailable"
    },
  }
}
