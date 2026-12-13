import {
  parseDate,
  parseTime,
  parseZonedDateTime,
} from "@internationalized/date"
import { describe, expect, it } from "vitest"

import { resolveDateTime } from "@/components/ui/shadcn-extended/date-time-picker-base"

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
