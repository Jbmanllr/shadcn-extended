import {
  parseDate,
  parseTime,
  parseZonedDateTime,
  Time,
} from "@internationalized/date"
import { describe, expect, it } from "vitest"

import {
  projectDateTimeWallTime,
  resolveDateTime,
} from "@/components/ui/shadcn-extended/date-time-picker-base"

function wallMs(hour: number, minute = 0, second = 0, millisecond = 0): number {
  return ((hour * 60 + minute) * 60 + second) * 1000 + millisecond
}

const END_OF_DAY_MS = wallMs(23, 59, 59, 999)

describe("date and time conversion", () => {
  it.each([
    ["Europe/Paris", "2026-03-29", "02:30"],
    ["Australia/Lord_Howe", "2026-10-04", "02:15"],
    ["Pacific/Apia", "2011-12-30", "12:00"],
  ])(
    "rejects a missing local time in %s without shifting it",
    (timeZone, date, time) => {
      expect(
        resolveDateTime(parseDate(date), parseTime(time), { timeZone }),
      ).toEqual({ kind: "gap" })
    },
  )
})

describe("instant bounds during a repeated hour", () => {
  const date = parseDate("2026-10-25")
  const time = parseTime("02:30")
  const timeZone = "Europe/Paris"

  it("offers both instants in chronological order", () => {
    const result = resolveDateTime(date, time, { timeZone })
    expect(result.kind).toBe("ambiguous")
    if (result.kind === "ambiguous") {
      expect(result.values.map((value) => value.toAbsoluteString())).toEqual([
        "2026-10-25T00:30:00.000Z",
        "2026-10-25T01:30:00.000Z",
      ])
    }
  })

  it("only keeps occurrences within the inclusive interval", () => {
    const later = parseZonedDateTime("2026-10-25T02:30+01:00[Europe/Paris]")
    expect(resolveDateTime(date, time, { timeZone, minValue: later })).toEqual({
      kind: "exact",
      value: later,
    })
    expect(
      resolveDateTime(date, time, {
        timeZone,
        minValue: later.add({ minutes: 1 }),
      }),
    ).toEqual({
      kind: "unavailable",
    })
  })
})

describe("day Wall Time projection", () => {
  it("returns unconstrained for normal days when unbounded or enclosed by wider instant bounds", () => {
    const date = parseDate("2026-06-15")
    expect(projectDateTimeWallTime(date, { timeZone: "Europe/Paris" })).toEqual(
      { kind: "unconstrained" },
    )
    expect(
      projectDateTimeWallTime(date, {
        timeZone: "Europe/Paris",
        minValue: parseZonedDateTime("2026-06-14T23:00+02:00[Europe/Paris]"),
        maxValue: parseZonedDateTime("2026-06-16T01:00+02:00[Europe/Paris]"),
      }),
    ).toEqual({ kind: "unconstrained" })
  })

  it("projects same-day instant bounds, single-instant bounds, inverted bounds, and out-of-range dates", () => {
    const date = parseDate("2026-06-15")
    const timeZone = "Europe/Paris"

    expect(
      projectDateTimeWallTime(date, {
        timeZone,
        minValue: parseZonedDateTime("2026-06-15T14:00:00+02:00[Europe/Paris]"),
        maxValue: parseZonedDateTime("2026-06-15T16:30:15+02:00[Europe/Paris]"),
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [{ startMs: wallMs(14, 0, 0), endMs: wallMs(16, 30, 15) }],
    })

    // Min-only and max-only same-day bounds.
    expect(
      projectDateTimeWallTime(date, {
        timeZone,
        minValue: parseZonedDateTime("2026-06-15T09:15+02:00[Europe/Paris]"),
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [{ startMs: wallMs(9, 15), endMs: END_OF_DAY_MS }],
    })
    expect(
      projectDateTimeWallTime(date, {
        timeZone,
        maxValue: parseZonedDateTime("2026-06-15T18:45+02:00[Europe/Paris]"),
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [{ startMs: 0, endMs: wallMs(18, 45) }],
    })

    // Single exact instant bound (min === max).
    const instant = parseZonedDateTime(
      "2026-06-15T12:34:56+02:00[Europe/Paris]",
    )
    expect(
      projectDateTimeWallTime(date, {
        timeZone,
        minValue: instant,
        maxValue: instant,
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [{ startMs: wallMs(12, 34, 56), endMs: wallMs(12, 34, 56) }],
    })

    // Cross-timezone instant bounds project by UTC instant onto target zone Wall Time:
    // 2026-06-15T08:00-04:00[America/New_York] (12:00Z) = 14:00+02:00[Europe/Paris].
    expect(
      projectDateTimeWallTime(date, {
        timeZone,
        minValue: parseZonedDateTime(
          "2026-06-15T08:00-04:00[America/New_York]",
        ),
        maxValue: parseZonedDateTime(
          "2026-06-15T10:30-04:00[America/New_York]",
        ),
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [{ startMs: wallMs(14, 0), endMs: wallMs(16, 30) }],
    })

    // Inverted instant bounds yield empty intervals.
    expect(
      projectDateTimeWallTime(date, {
        timeZone,
        minValue: parseZonedDateTime("2026-06-15T16:00+02:00[Europe/Paris]"),
        maxValue: parseZonedDateTime("2026-06-15T14:00+02:00[Europe/Paris]"),
      }),
    ).toEqual({ kind: "intervals", intervals: [] })

    // Out-of-range dates (before minValue and after maxValue).
    expect(
      projectDateTimeWallTime(parseDate("2026-06-14"), {
        timeZone,
        minValue: parseZonedDateTime("2026-06-15T00:00+02:00[Europe/Paris]"),
      }),
    ).toEqual({ kind: "intervals", intervals: [] })
    expect(
      projectDateTimeWallTime(parseDate("2026-06-16"), {
        timeZone,
        maxValue: parseZonedDateTime("2026-06-15T23:59:59+02:00[Europe/Paris]"),
      }),
    ).toEqual({ kind: "intervals", intervals: [] })

    // Entirely skipped calendar date across the International Date Line.
    expect(
      projectDateTimeWallTime(parseDate("2011-12-30"), {
        timeZone: "Pacific/Apia",
      }),
    ).toEqual({ kind: "intervals", intervals: [] })
  })

  it("excludes 1-hour interior spring-forward gap in Europe/Paris and intersects instant bounds", () => {
    const date = parseDate("2026-03-29")
    const timeZone = "Europe/Paris"

    expect(projectDateTimeWallTime(date, { timeZone })).toEqual({
      kind: "intervals",
      intervals: [
        { startMs: 0, endMs: wallMs(1, 59, 59, 999) },
        { startMs: wallMs(3, 0, 0), endMs: END_OF_DAY_MS },
      ],
    })

    expect(
      projectDateTimeWallTime(date, {
        timeZone,
        minValue: parseZonedDateTime("2026-03-29T01:15+01:00[Europe/Paris]"),
        maxValue: parseZonedDateTime("2026-03-29T03:45+02:00[Europe/Paris]"),
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [
        { startMs: wallMs(1, 15), endMs: wallMs(1, 59, 59, 999) },
        { startMs: wallMs(3, 0), endMs: wallMs(3, 45) },
      ],
    })
  })

  it("excludes 30-minute interior spring-forward gap in Australia/Lord_Howe", () => {
    const date = parseDate("2026-10-04")
    const timeZone = "Australia/Lord_Howe"

    expect(projectDateTimeWallTime(date, { timeZone })).toEqual({
      kind: "intervals",
      intervals: [
        { startMs: 0, endMs: wallMs(1, 59, 59, 999) },
        { startMs: wallMs(2, 30, 0), endMs: END_OF_DAY_MS },
      ],
    })

    expect(
      projectDateTimeWallTime(date, {
        timeZone,
        minValue: parseZonedDateTime(
          "2026-10-04T02:30+11:00[Australia/Lord_Howe]",
        ),
        maxValue: parseZonedDateTime(
          "2026-10-04T03:15+11:00[Australia/Lord_Howe]",
        ),
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [{ startMs: wallMs(2, 30), endMs: wallMs(3, 15) }],
    })
  })

  it("excludes midnight spring-forward gap in America/Sao_Paulo", () => {
    const date = parseDate("2018-11-04")
    const timeZone = "America/Sao_Paulo"

    expect(projectDateTimeWallTime(date, { timeZone })).toEqual({
      kind: "intervals",
      intervals: [{ startMs: wallMs(1, 0, 0), endMs: END_OF_DAY_MS }],
    })

    expect(
      projectDateTimeWallTime(date, {
        timeZone,
        minValue: parseZonedDateTime(
          "2018-11-04T01:30-02:00[America/Sao_Paulo]",
        ),
        maxValue: parseZonedDateTime(
          "2018-11-04T04:00-02:00[America/Sao_Paulo]",
        ),
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [{ startMs: wallMs(1, 30), endMs: wallMs(4, 0) }],
    })
  })

  it("projects fall-back days across unbounded, out-of-range, disjoint, merged, and end-of-day repeated hours", () => {
    const parisDate = parseDate("2026-10-25")
    const paris = "Europe/Paris"

    // Unbounded fall-back day: every Wall Time exists (02:xx twice).
    expect(projectDateTimeWallTime(parisDate, { timeZone: paris })).toEqual({
      kind: "unconstrained",
    })

    // Out-of-range fall-back day.
    expect(
      projectDateTimeWallTime(parisDate, {
        timeZone: paris,
        minValue: parseZonedDateTime("2026-10-26T00:00+01:00[Europe/Paris]"),
      }),
    ).toEqual({ kind: "intervals", intervals: [] })

    // Interior bounds spanning both occurrences with an excluded middle gap in Wall Time:
    // 02:30+02:00 (00:30Z) .. 02:15+01:00 (01:15Z) -> [02:00..02:15] U [02:30..02:59:59.999].
    expect(
      projectDateTimeWallTime(parisDate, {
        timeZone: paris,
        minValue: parseZonedDateTime("2026-10-25T02:30+02:00[Europe/Paris]"),
        maxValue: parseZonedDateTime("2026-10-25T02:15+01:00[Europe/Paris]"),
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [
        { startMs: wallMs(2, 0), endMs: wallMs(2, 15) },
        { startMs: wallMs(2, 30), endMs: wallMs(2, 59, 59, 999) },
      ],
    })

    // Overlapping occurrences merge into one normalized Wall Time interval:
    // 02:15+02:00 (00:15Z) .. 02:45+01:00 (01:45Z) -> [02:00..02:59:59.999].
    expect(
      projectDateTimeWallTime(parisDate, {
        timeZone: paris,
        minValue: parseZonedDateTime("2026-10-25T02:15+02:00[Europe/Paris]"),
        maxValue: parseZonedDateTime("2026-10-25T02:45+01:00[Europe/Paris]"),
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [{ startMs: wallMs(2, 0), endMs: wallMs(2, 59, 59, 999) }],
    })

    // End-of-day repeated hour (America/Scoresbysund 2026-10-24: 23:00..23:59:59.999 occurs twice).
    expect(
      projectDateTimeWallTime(parseDate("2026-10-24"), {
        timeZone: "America/Scoresbysund",
        minValue: parseZonedDateTime(
          "2026-10-24T23:40-01:00[America/Scoresbysund]",
        ),
        maxValue: parseZonedDateTime(
          "2026-10-24T23:10-02:00[America/Scoresbysund]",
        ),
      }),
    ).toEqual({
      kind: "intervals",
      intervals: [
        { startMs: wallMs(23, 0), endMs: wallMs(23, 10) },
        { startMs: wallMs(23, 40), endMs: END_OF_DAY_MS },
      ],
    })
  })

  it("falls back to a per-time predicate for end-of-day spring-forward gaps and matches resolveDateTime", () => {
    const date = parseDate("2026-03-28")
    const bounds = {
      timeZone: "America/Scoresbysund",
      minValue: parseZonedDateTime(
        "2026-03-28T10:00-02:00[America/Scoresbysund]",
      ),
      maxValue: parseZonedDateTime(
        "2026-03-28T22:30-02:00[America/Scoresbysund]",
      ),
    }

    const projection = projectDateTimeWallTime(date, bounds)
    expect(projection.kind).toBe("predicate")
    if (projection.kind === "predicate") {
      expect(projection.isUnavailable(new Time(9, 59))).toBe(true)
      expect(projection.isUnavailable(new Time(10, 0))).toBe(false)
      expect(projection.isUnavailable(new Time(22, 30))).toBe(false)
      expect(projection.isUnavailable(new Time(22, 31))).toBe(true)
      // 23:00..23:59 is skipped on 2026-03-28 in America/Scoresbysund.
      expect(projection.isUnavailable(new Time(23, 0))).toBe(true)
      expect(projection.isUnavailable(new Time(23, 30))).toBe(true)

      // Unbounded fallback still rejects only the skipped 23:xx hour.
      const unbounded = projectDateTimeWallTime(date, {
        timeZone: "America/Scoresbysund",
      })
      expect(unbounded.kind).toBe("predicate")
      if (unbounded.kind === "predicate") {
        expect(unbounded.isUnavailable(new Time(22, 59, 59))).toBe(false)
        expect(unbounded.isUnavailable(new Time(23, 0, 0))).toBe(true)
      }
    }
  })
})
