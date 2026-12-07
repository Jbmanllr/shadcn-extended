import { execFile } from "node:child_process"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { promisify } from "node:util"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  getDstFoldsForDay,
  getDstGapsForDay,
  getWallDateTimeParts,
  isValidDate,
  MAX_DST_GAP_CACHE_SIZE,
  MAX_FORMATTER_CACHE_SIZE,
  MAX_TIME_CLIP_MS,
  normalizeTimeZone,
  resolveWallDateTime,
} from "@shadcn-extended/time/dst"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

const execFileAsync = promisify(execFile)

afterEach(() => {
  vi.restoreAllMocks()
})

describe("isValidDate", () => {
  it("accepts finite Date instances within ECMAScript TimeClip limits", () => {
    expect(isValidDate(new Date(0))).toBe(true)
    expect(isValidDate(new Date("2026-07-01T12:34:56.789Z"))).toBe(true)
    expect(isValidDate(new Date(MAX_TIME_CLIP_MS))).toBe(true)
    expect(isValidDate(new Date(-MAX_TIME_CLIP_MS))).toBe(true)
  })

  it("rejects Invalid Date, non-Date values, and Date subclasses outside TimeClip limits", () => {
    expect(isValidDate(new Date(Number.NaN))).toBe(false)
    expect(isValidDate(new Date("not-a-date"))).toBe(false)
    expect(isValidDate(new Date(MAX_TIME_CLIP_MS + 1))).toBe(false)
    expect(isValidDate(new Date(-MAX_TIME_CLIP_MS - 1))).toBe(false)

    expect(isValidDate(undefined)).toBe(false)
    expect(isValidDate(null)).toBe(false)
    expect(isValidDate(0)).toBe(false)
    expect(isValidDate("2026-07-01T00:00:00.000Z")).toBe(false)
    expect(isValidDate({ getTime: () => 0 })).toBe(false)

    class OutOfRangeDate extends Date {
      readonly #ms: number
      constructor(ms: number) {
        super(0)
        this.#ms = ms
      }
      override getTime(): number {
        return this.#ms
      }
    }

    expect(isValidDate(new OutOfRangeDate(MAX_TIME_CLIP_MS + 1))).toBe(false)
    expect(isValidDate(new OutOfRangeDate(-MAX_TIME_CLIP_MS - 1))).toBe(false)
    expect(isValidDate(new OutOfRangeDate(Number.POSITIVE_INFINITY))).toBe(
      false,
    )
    expect(isValidDate(new OutOfRangeDate(Number.NEGATIVE_INFINITY))).toBe(
      false,
    )
  })
})

describe("normalizeTimeZone", () => {
  it("returns undefined silently when timeZone is omitted", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    expect(normalizeTimeZone(undefined)).toBeUndefined()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("accepts valid IANA zones and ISO offsets", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    expect(normalizeTimeZone("UTC")).toBe("UTC")
    expect(normalizeTimeZone("utc")).toBe("utc")
    expect(normalizeTimeZone("Europe/Paris")).toBe("Europe/Paris")
    expect(normalizeTimeZone("America/New_York")).toBe("America/New_York")
    expect(normalizeTimeZone("Australia/Lord_Howe")).toBe("Australia/Lord_Howe")
    expect(normalizeTimeZone("Pacific/Chatham")).toBe("Pacific/Chatham")
    expect(normalizeTimeZone("Etc/GMT+2")).toBe("Etc/GMT+2")
    expect(normalizeTimeZone("+00:00")).toBe("+00:00")
    expect(normalizeTimeZone("+00:30")).toBe("+00:30")
    expect(normalizeTimeZone("+02:00")).toBe("+02:00")
    expect(normalizeTimeZone("-05:00")).toBe("-05:00")
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("rejects empty/whitespace strings, malformed zones, and -00:MM offsets with warnDevOnce", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const invalidInputs = [
      "",
      "   ",
      " Europe/Paris ",
      "UTC+3",
      "GMT+3",
      "Invalid/Zone",
      "-00:00",
      "-00:30",
      "-0030",
      "-00",
      "\u221200:30",
    ]

    for (const tz of invalidInputs) {
      expect(normalizeTimeZone(tz), `expected "${tz}" to be rejected`).toBe(
        undefined,
      )
    }

    const callsAfterFirstPass = warnSpy.mock.calls.length
    expect(callsAfterFirstPass).toBe(invalidInputs.length)

    // Repeated calls for the same invalid inputs must not warn again (warnDevOnce).
    for (const tz of invalidInputs) {
      expect(normalizeTimeZone(tz)).toBeUndefined()
    }
    expect(warnSpy.mock.calls.length).toBe(callsAfterFirstPass)
  })

  it("caches validated zones up to MAX_FORMATTER_CACHE_SIZE (64) and evicts older entries", () => {
    expect(MAX_FORMATTER_CACHE_SIZE).toBe(64)

    const allZones = Intl.supportedValuesOf("timeZone")
    expect(allZones.length).toBeGreaterThan(MAX_FORMATTER_CACHE_SIZE)

    const firstZone = allZones[0]
    const next64Zones = allZones.slice(1, MAX_FORMATTER_CACHE_SIZE + 1)
    expect(firstZone).toBeDefined()

    const OriginalDateTimeFormat = Intl.DateTimeFormat
    let ctorCalls = 0
    const SpyDateTimeFormat = vi.fn(function (
      this: unknown,
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions,
    ) {
      ctorCalls += 1
      return new OriginalDateTimeFormat(locales, options)
    }) as unknown as typeof Intl.DateTimeFormat
    vi.stubGlobal("Intl", {
      ...Intl,
      DateTimeFormat: SpyDateTimeFormat,
    })

    try {
      // Prime and verify repeat hit does not reconstruct Intl.DateTimeFormat
      expect(normalizeTimeZone(firstZone)).toBe(firstZone)
      const afterFirst = ctorCalls
      expect(normalizeTimeZone(firstZone)).toBe(firstZone)
      expect(ctorCalls).toBe(afterFirst)

      // Fill cache with 64 distinct zones to evict `firstZone`
      for (const zone of next64Zones) {
        expect(normalizeTimeZone(zone)).toBe(zone)
      }

      const beforeRevalidate = ctorCalls
      expect(normalizeTimeZone(firstZone)).toBe(firstZone)
      expect(ctorCalls).toBe(beforeRevalidate + 1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe("getWallDateTimeParts", () => {
  it("reads exact wall date-time parts via Intl.DateTimeFormat.formatToParts across time zones", () => {
    // 2027-03-28T01:30:45.678Z = 03:30:45.678 in Europe/Paris (+02:00 after spring-forward)
    const instant = new Date("2027-03-28T01:30:45.678Z")
    expect(getWallDateTimeParts(instant, "UTC")).toEqual({
      year: 2027,
      month: 3,
      day: 28,
      hour: 1,
      minute: 30,
      second: 45,
      millisecond: 678,
    })
    expect(getWallDateTimeParts(instant, "Europe/Paris")).toEqual({
      year: 2027,
      month: 3,
      day: 28,
      hour: 3,
      minute: 30,
      second: 45,
      millisecond: 678,
    })
    expect(getWallDateTimeParts(instant, "America/New_York")).toEqual({
      year: 2027,
      month: 3,
      day: 27,
      hour: 21,
      minute: 30,
      second: 45,
      millisecond: 678,
    })
    // Pacific/Chatham is +13:45 in March (DST)
    expect(getWallDateTimeParts(instant, "Pacific/Chatham")).toEqual({
      year: 2027,
      month: 3,
      day: 28,
      hour: 15,
      minute: 15,
      second: 45,
      millisecond: 678,
    })
  })

  it("normalizes hour === 24 returned by Intl formatToParts to 0", () => {
    const spy = vi
      .spyOn(Intl.DateTimeFormat.prototype, "formatToParts")
      .mockReturnValueOnce([
        { type: "month", value: "07" },
        { type: "day", value: "15" },
        { type: "year", value: "2027" },
        { type: "era", value: "AD" },
        { type: "hour", value: "24" },
        { type: "minute", value: "05" },
        { type: "second", value: "09" },
      ])

    const parts = getWallDateTimeParts(
      new Date("2027-07-15T00:05:09.123Z"),
      "UTC",
    )
    expect(spy).toHaveBeenCalledTimes(1)
    expect(parts).toEqual({
      year: 2027,
      month: 7,
      day: 15,
      hour: 0,
      minute: 5,
      second: 9,
      millisecond: 123,
    })
  })

  it("handles negative epoch milliseconds, years 0..99, BCE years, and TimeClip extremes", () => {
    expect(getWallDateTimeParts(new Date(-1), "UTC")).toEqual({
      year: 1969,
      month: 12,
      day: 31,
      hour: 23,
      minute: 59,
      second: 59,
      millisecond: 999,
    })

    const year50 = new Date(0)
    year50.setUTCFullYear(50, 5, 15)
    year50.setUTCHours(8, 9, 10, 11)
    expect(getWallDateTimeParts(year50, "UTC")).toEqual({
      year: 50,
      month: 6,
      day: 15,
      hour: 8,
      minute: 9,
      second: 10,
      millisecond: 11,
    })

    const year0 = new Date(0)
    year0.setUTCFullYear(0, 0, 1)
    year0.setUTCHours(0, 0, 0, 0)
    expect(getWallDateTimeParts(year0, "UTC")).toEqual({
      year: 0,
      month: 1,
      day: 1,
      hour: 0,
      minute: 0,
      second: 0,
      millisecond: 0,
    })

    expect(getWallDateTimeParts(new Date(MAX_TIME_CLIP_MS), "UTC")).toEqual({
      year: 275760,
      month: 9,
      day: 13,
      hour: 0,
      minute: 0,
      second: 0,
      millisecond: 0,
    })
    expect(getWallDateTimeParts(new Date(-MAX_TIME_CLIP_MS), "UTC")).toEqual({
      year: -271821,
      month: 4,
      day: 20,
      hour: 0,
      minute: 0,
      second: 0,
      millisecond: 0,
    })
  })

  it("returns undefined for invalid Date without throwing RangeError", () => {
    expect(getWallDateTimeParts(new Date(Number.NaN), "UTC")).toBeUndefined()
    expect(getWallDateTimeParts(new Date(Number.NaN))).toBeUndefined()
  })

  it("never invokes host-timezone Date getters when timeZone is active", () => {
    const spies = [
      vi.spyOn(Date.prototype, "getFullYear"),
      vi.spyOn(Date.prototype, "getMonth"),
      vi.spyOn(Date.prototype, "getDate"),
      vi.spyOn(Date.prototype, "getHours"),
      vi.spyOn(Date.prototype, "getMinutes"),
      vi.spyOn(Date.prototype, "getSeconds"),
      vi.spyOn(Date.prototype, "getMilliseconds"),
      vi.spyOn(Date.prototype, "getTimezoneOffset"),
    ]

    const parts = getWallDateTimeParts(
      new Date("2027-10-31T00:30:00.250Z"),
      "Europe/Paris",
    )
    expect(parts).toEqual({
      year: 2027,
      month: 10,
      day: 31,
      hour: 2,
      minute: 30,
      second: 0,
      millisecond: 250,
    })
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled()
    }
  })
})

describe("resolveWallDateTime", () => {
  it("resolves unique wall date-times deterministically under all four DST Disambiguation policies", () => {
    const input = {
      year: 2027,
      month: 7,
      day: 15,
      hour: 14,
      minute: 30,
      second: 15,
      millisecond: 250,
    }
    const expectedMs = Date.parse("2027-07-15T12:30:15.250Z")

    for (const disambiguation of [
      undefined,
      "compatible",
      "earlier",
      "later",
      "reject",
    ] as const) {
      const result = resolveWallDateTime(input, {
        timeZone: "Europe/Paris",
        disambiguation,
      })
      expect(result.status).toBe("unique")
      expect(result.rejected).toBe(false)
      expect(result.epochMs).toBe(expectedMs)
      expect(result.date?.getTime()).toBe(expectedMs)
      expect(result.candidates).toHaveLength(1)
      expect(result.candidates[0]?.getTime()).toBe(expectedMs)
    }
  })

  it("disambiguates ambiguous fall-back wall times chronologically across all four policies", () => {
    // Europe/Paris fall-back: 2027-10-31 02:30 occurs at +02:00 (00:30Z) and +01:00 (01:30Z)
    const parisInput = { year: 2027, month: 10, day: 31, hour: 2, minute: 30 }
    const earlierMs = Date.parse("2027-10-31T00:30:00.000Z")
    const laterMs = Date.parse("2027-10-31T01:30:00.000Z")

    const compat = resolveWallDateTime(parisInput, {
      timeZone: "Europe/Paris",
    })
    expect(compat.status).toBe("ambiguous")
    expect(compat.rejected).toBe(false)
    expect(compat.epochMs).toBe(earlierMs)
    expect(compat.candidates.map((d) => d.getTime())).toEqual([
      earlierMs,
      laterMs,
    ])

    const earlier = resolveWallDateTime(parisInput, {
      timeZone: "Europe/Paris",
      disambiguation: "earlier",
    })
    expect(earlier.status).toBe("ambiguous")
    expect(earlier.rejected).toBe(false)
    expect(earlier.epochMs).toBe(earlierMs)

    const later = resolveWallDateTime(parisInput, {
      timeZone: "Europe/Paris",
      disambiguation: "later",
    })
    expect(later.status).toBe("ambiguous")
    expect(later.rejected).toBe(false)
    expect(later.epochMs).toBe(laterMs)

    const rejected = resolveWallDateTime(parisInput, {
      timeZone: "Europe/Paris",
      disambiguation: "reject",
    })
    expect(rejected.status).toBe("ambiguous")
    expect(rejected.rejected).toBe(true)
    expect(rejected.epochMs).toBeUndefined()
    expect(rejected.date).toBeUndefined()
    expect(rejected.candidates.map((d) => d.getTime())).toEqual([
      earlierMs,
      laterMs,
    ])

    // Australia/Lord_Howe 30-min fall-back: 2027-04-04 01:45 (+11:00 -> +10:30)
    const lh = resolveWallDateTime(
      { year: 2027, month: 4, day: 4, hour: 1, minute: 45 },
      { timeZone: "Australia/Lord_Howe", disambiguation: "later" },
    )
    expect(lh.status).toBe("ambiguous")
    expect(lh.candidates.map((d) => d.getTime())).toEqual([
      Date.parse("2027-04-03T14:45:00.000Z"),
      Date.parse("2027-04-03T15:15:00.000Z"),
    ])
    expect(lh.epochMs).toBe(Date.parse("2027-04-03T15:15:00.000Z"))
  })

  it("disambiguates nonexistent spring-forward wall times across standard, midnight, 30-min, and 45-min zones", () => {
    const cases = [
      {
        tz: "America/New_York",
        input: { year: 2027, month: 3, day: 14, hour: 2, minute: 30 },
        forward: "2027-03-14T07:30:00.000Z", // 03:30-04:00
        backward: "2027-03-14T06:30:00.000Z", // 01:30-05:00
      },
      {
        tz: "Europe/Paris",
        input: { year: 2027, month: 3, day: 28, hour: 2, minute: 30 },
        forward: "2027-03-28T01:30:00.000Z", // 03:30+02:00
        backward: "2027-03-28T00:30:00.000Z", // 01:30+01:00
      },
      {
        tz: "America/Havana",
        input: { year: 2027, month: 3, day: 14, hour: 0, minute: 30 },
        forward: "2027-03-14T05:30:00.000Z", // 01:30-04:00
        backward: "2027-03-14T04:30:00.000Z", // 23:30-05:00 (prev day)
      },
      {
        tz: "America/Santiago",
        input: { year: 2026, month: 9, day: 6, hour: 0, minute: 30 },
        forward: "2026-09-06T04:30:00.000Z", // 01:30-03:00
        backward: "2026-09-06T03:30:00.000Z", // 23:30-04:00 (prev day)
      },
      {
        tz: "Australia/Lord_Howe",
        input: { year: 2027, month: 10, day: 3, hour: 2, minute: 15 },
        forward: "2027-10-02T15:45:00.000Z", // 02:45+11:00
        backward: "2027-10-02T15:15:00.000Z", // 01:45+10:30
      },
      {
        tz: "Pacific/Chatham",
        input: { year: 2027, month: 9, day: 26, hour: 3, minute: 0 },
        forward: "2027-09-25T14:15:00.000Z", // 04:00+13:45
        backward: "2027-09-25T13:15:00.000Z", // 02:00+12:45
      },
    ]

    for (const c of cases) {
      const compat = resolveWallDateTime(c.input, { timeZone: c.tz })
      expect(compat.status, `${c.tz} compatible`).toBe("nonexistent")
      expect(compat.rejected).toBe(false)
      expect(compat.epochMs).toBe(Date.parse(c.forward))

      const later = resolveWallDateTime(c.input, {
        timeZone: c.tz,
        disambiguation: "later",
      })
      expect(later.status).toBe("nonexistent")
      expect(later.epochMs).toBe(Date.parse(c.forward))

      const earlier = resolveWallDateTime(c.input, {
        timeZone: c.tz,
        disambiguation: "earlier",
      })
      expect(earlier.status).toBe("nonexistent")
      expect(earlier.epochMs).toBe(Date.parse(c.backward))

      const rejected = resolveWallDateTime(c.input, {
        timeZone: c.tz,
        disambiguation: "reject",
      })
      expect(rejected.status).toBe("nonexistent")
      expect(rejected.rejected).toBe(true)
      expect(rejected.epochMs).toBeUndefined()
      expect(rejected.date).toBeUndefined()
    }
  })

  it("classifies all five skipped dateline days as nonexistent with skippedDay = true", () => {
    const skippedDays = [
      {
        tz: "Pacific/Apia",
        input: { year: 2011, month: 12, day: 30, hour: 12, minute: 0 },
        forward: "2011-12-30T22:00:00.000Z", // 2011-12-31T12:00+14:00
        backward: "2011-12-29T22:00:00.000Z", // 2011-12-29T12:00-10:00
      },
      {
        tz: "Pacific/Fakaofo",
        input: { year: 2011, month: 12, day: 30, hour: 12, minute: 0 },
        forward: "2011-12-30T23:00:00.000Z", // 2011-12-31T12:00+13:00
        backward: "2011-12-29T23:00:00.000Z", // 2011-12-29T12:00-11:00
      },
      {
        tz: "Pacific/Kiritimati",
        input: { year: 1994, month: 12, day: 31, hour: 12, minute: 0 },
        forward: "1994-12-31T22:00:00.000Z", // 1995-01-01T12:00+14:00
        backward: "1994-12-30T22:00:00.000Z", // 1994-12-30T12:00-10:00
      },
      {
        tz: "Pacific/Enderbury",
        input: { year: 1994, month: 12, day: 31, hour: 12, minute: 0 },
        forward: "1994-12-31T23:00:00.000Z", // 1995-01-01T12:00+13:00
        backward: "1994-12-30T23:00:00.000Z", // 1994-12-30T12:00-11:00
      },
      {
        tz: "Pacific/Kwajalein",
        input: { year: 1993, month: 8, day: 21, hour: 12, minute: 0 },
        forward: "1993-08-22T00:00:00.000Z", // 1993-08-22T12:00+12:00
        backward: "1993-08-21T00:00:00.000Z", // 1993-08-20T12:00-12:00
      },
    ]

    for (const s of skippedDays) {
      const compat = resolveWallDateTime(s.input, { timeZone: s.tz })
      expect(compat.status, `${s.tz} compatible`).toBe("nonexistent")
      if (compat.status === "nonexistent") {
        expect(compat.skippedDay).toBe(true)
      }
      expect(compat.epochMs).toBe(Date.parse(s.forward))

      const earlier = resolveWallDateTime(s.input, {
        timeZone: s.tz,
        disambiguation: "earlier",
      })
      expect(earlier.status).toBe("nonexistent")
      if (earlier.status === "nonexistent") {
        expect(earlier.skippedDay).toBe(true)
      }
      expect(earlier.epochMs).toBe(Date.parse(s.backward))

      const rejected = resolveWallDateTime(s.input, {
        timeZone: s.tz,
        disambiguation: "reject",
      })
      expect(rejected.status).toBe("nonexistent")
      expect(rejected.rejected).toBe(true)
      if (rejected.status === "nonexistent") {
        expect(rejected.skippedDay).toBe(true)
      }
    }
  })

  it("constructs years 0..99 via setUTCFullYear (never Date.UTC), rejects calendar overflow, and clamps TimeClip probes", () => {
    const dateUtcSpy = vi.spyOn(Date, "UTC")

    const year50 = resolveWallDateTime(
      { year: 50, month: 6, day: 15, hour: 12, minute: 0 },
      { timeZone: "UTC" },
    )
    expect(year50.status).toBe("unique")
    expect(year50.date?.getUTCFullYear()).toBe(50)
    expect(dateUtcSpy).not.toHaveBeenCalled()

    // Calendar overflow & out-of-range inputs are rejected as "invalid"
    for (const bad of [
      { year: 2026, month: 2, day: 29, hour: 12 }, // 2026 is non-leap
      { year: 2026, month: 4, day: 31, hour: 12 },
      { year: 2026, month: 13, day: 1, hour: 12 },
      { year: 2026, month: 0, day: 1, hour: 12 },
      { year: 2026, month: 1, day: 0, hour: 12 },
      { year: 2026, month: 1, day: 1, hour: 24 },
      { year: 2026, month: 1, day: 1, minute: 60 },
      { year: 2026, month: 1, day: 1, second: 60 },
      { year: 2026, month: 1, day: 1, millisecond: 1000 },
      { year: 2026.5, month: 1, day: 1, hour: 0 },
      { year: Number.NaN, month: 1, day: 1, hour: 0 },
    ]) {
      const res = resolveWallDateTime(bad, { timeZone: "UTC" })
      expect(res.status).toBe("invalid")
      expect(res.date).toBeUndefined()
      expect(res.rejected).toBe(true)
    }

    // TimeClip boundary clamping: +8.64e15 in UTC succeeds without throwing RangeError
    const maxUtc = resolveWallDateTime(
      { year: 275760, month: 9, day: 13, hour: 0, minute: 0, second: 0 },
      { timeZone: "UTC" },
    )
    expect(maxUtc.status).toBe("unique")
    expect(maxUtc.epochMs).toBe(MAX_TIME_CLIP_MS)

    // Pushing past TimeClip in negative-offset zone degrades safely to "invalid"
    const pastMaxNy = resolveWallDateTime(
      { year: 275760, month: 9, day: 13, hour: 0, minute: 0, second: 0 },
      { timeZone: "America/New_York" },
    )
    expect(pastMaxNy.status).toBe("invalid")
    expect(pastMaxNy.date).toBeUndefined()

    const pastMaxNyReject = resolveWallDateTime(
      { year: 275760, month: 9, day: 13, hour: 0, minute: 0, second: 0 },
      { timeZone: "America/New_York", disambiguation: "reject" },
    )
    expect(pastMaxNyReject.status).toBe("invalid")
  })
})

describe("getDstGapsForDay", () => {
  it("detects spring-forward gaps across standard, midnight, 30-min, and 45-min transitions", () => {
    expect(
      getDstGapsForDay({ year: 2027, month: 3, day: 14 }, "America/New_York"),
    ).toEqual([{ startSecond: 7200, endSecond: 10800 }])

    expect(
      getDstGapsForDay({ year: 2027, month: 3, day: 28 }, "Europe/Paris"),
    ).toEqual([{ startSecond: 7200, endSecond: 10800 }])

    expect(
      getDstGapsForDay({ year: 2027, month: 3, day: 14 }, "America/Havana"),
    ).toEqual([{ startSecond: 0, endSecond: 3600 }])

    expect(
      getDstGapsForDay({ year: 2026, month: 9, day: 6 }, "America/Santiago"),
    ).toEqual([{ startSecond: 0, endSecond: 3600 }])

    expect(
      getDstGapsForDay(
        { year: 2027, month: 10, day: 3 },
        "Australia/Lord_Howe",
      ),
    ).toEqual([{ startSecond: 7200, endSecond: 9000 }])

    expect(
      getDstGapsForDay({ year: 2027, month: 9, day: 26 }, "Pacific/Chatham"),
    ).toEqual([{ startSecond: 9900, endSecond: 13500 }])
  })

  it("detects full-day [0, 86400] gaps for all five skipped dateline days without spilling onto adjacent days", () => {
    const skipped = [
      { tz: "Pacific/Apia", ymd: { year: 2011, month: 12, day: 30 } },
      { tz: "Pacific/Fakaofo", ymd: { year: 2011, month: 12, day: 30 } },
      { tz: "Pacific/Kiritimati", ymd: { year: 1994, month: 12, day: 31 } },
      { tz: "Pacific/Enderbury", ymd: { year: 1994, month: 12, day: 31 } },
      { tz: "Pacific/Kwajalein", ymd: { year: 1993, month: 8, day: 21 } },
    ]

    for (const { tz, ymd } of skipped) {
      expect(getDstGapsForDay(ymd, tz), `${tz} skipped day`).toEqual([
        { startSecond: 0, endSecond: 86_400 },
      ])
    }

    // Adjacent days around Pacific/Apia 2011-12-30 have zero gaps
    expect(
      getDstGapsForDay({ year: 2011, month: 12, day: 29 }, "Pacific/Apia"),
    ).toEqual([])
    expect(
      getDstGapsForDay({ year: 2011, month: 12, day: 31 }, "Pacific/Apia"),
    ).toEqual([])
  })

  it("returns empty gaps for fall-back days, DST-free zones, normal days, and invalid dates", () => {
    expect(
      getDstGapsForDay({ year: 2027, month: 10, day: 31 }, "Europe/Paris"),
    ).toEqual([])
    expect(
      getDstGapsForDay({ year: 2027, month: 11, day: 7 }, "America/New_York"),
    ).toEqual([])
    expect(
      getDstGapsForDay({ year: 2027, month: 3, day: 14 }, "America/Phoenix"),
    ).toEqual([])
    expect(getDstGapsForDay({ year: 2027, month: 7, day: 15 }, "UTC")).toEqual(
      [],
    )
    expect(
      getDstGapsForDay({ year: 2026, month: 2, day: 29 }, "Europe/Paris"),
    ).toEqual([])
  })

  it("caches gap results per (ymd, timeZone) up to MAX_DST_GAP_CACHE_SIZE (128) and evicts the oldest entry", () => {
    expect(MAX_DST_GAP_CACHE_SIZE).toBe(128)

    const targetYmd = { year: 2028, month: 3, day: 12 } // America/New_York spring-forward
    const first = getDstGapsForDay(targetYmd, "America/New_York")
    expect(first).toEqual([{ startSecond: 7200, endSecond: 10800 }])

    const formatToPartsSpy = vi.spyOn(
      Intl.DateTimeFormat.prototype,
      "formatToParts",
    )

    // Repeat lookup must hit cache with zero formatToParts calls and identical frozen ref
    const cachedHit = getDstGapsForDay(targetYmd, "America/New_York")
    expect(cachedHit).toBe(first)
    expect(formatToPartsSpy).not.toHaveBeenCalled()

    // Populate 128 distinct other (ymd, timeZone) entries to evict `targetYmd`
    const lastInsertedYmd = { year: 2030, month: 1, day: 1 }
    for (let i = 0; i < MAX_DST_GAP_CACHE_SIZE; i += 1) {
      const d = new Date(Date.UTC(2030, 0, 1 + i))
      const ymd = {
        year: d.getUTCFullYear(),
        month: d.getUTCMonth() + 1,
        day: d.getUTCDate(),
      }
      if (i === MAX_DST_GAP_CACHE_SIZE - 1) {
        lastInsertedYmd.year = ymd.year
        lastInsertedYmd.month = ymd.month
        lastInsertedYmd.day = ymd.day
      }
      getDstGapsForDay(ymd, "UTC")
    }

    // Newest entry stays cached (0 formatToParts calls)
    formatToPartsSpy.mockClear()
    expect(getDstGapsForDay(lastInsertedYmd, "UTC")).toEqual([])
    expect(formatToPartsSpy).not.toHaveBeenCalled()

    // Evicted `targetYmd` must recompute (non-zero formatToParts calls & fresh array ref)
    formatToPartsSpy.mockClear()
    const recomputed = getDstGapsForDay(targetYmd, "America/New_York")
    expect(recomputed).toEqual(first)
    expect(recomputed).not.toBe(first)
    expect(formatToPartsSpy).toHaveBeenCalled()
  })
})

describe("getDstFoldsForDay", () => {
  it("detects standard 1-hour, +30m partial-hour, 00:00, and 23:00 fall-back folds with exact transition and offsets", () => {
    // America/New_York 2026-11-01: 01:00..02:00 repeated (EDT -04:00 -> EST -05:00 at 06:00Z)
    expect(
      getDstFoldsForDay({ year: 2026, month: 11, day: 1 }, "America/New_York"),
    ).toEqual([
      {
        startSecond: 3_600,
        endSecond: 7_200,
        transitionMs: Date.parse("2026-11-01T06:00:00.000Z"),
        beforeOffsetMs: -4 * 3_600_000,
        afterOffsetMs: -5 * 3_600_000,
      },
    ])

    // Australia/Lord_Howe 2026-04-05: 01:30..02:00 repeated (+11:00 -> +10:30 at 2026-04-04T15:00Z)
    expect(
      getDstFoldsForDay(
        { year: 2026, month: 4, day: 5 },
        "Australia/Lord_Howe",
      ),
    ).toEqual([
      {
        startSecond: 5_400,
        endSecond: 7_200,
        transitionMs: Date.parse("2026-04-04T15:00:00.000Z"),
        beforeOffsetMs: 11 * 3_600_000,
        afterOffsetMs: 10.5 * 3_600_000,
      },
    ])

    // America/Havana 2026-11-01: 00:00..01:00 repeated (-04:00 -> -05:00 at 05:00Z)
    expect(
      getDstFoldsForDay({ year: 2026, month: 11, day: 1 }, "America/Havana"),
    ).toEqual([
      {
        startSecond: 0,
        endSecond: 3_600,
        transitionMs: Date.parse("2026-11-01T05:00:00.000Z"),
        beforeOffsetMs: -4 * 3_600_000,
        afterOffsetMs: -5 * 3_600_000,
      },
    ])

    // America/Santiago 2026-04-04: 23:00..24:00 repeated (-03:00 -> -04:00 at 2026-04-05T03:00Z)
    expect(
      getDstFoldsForDay({ year: 2026, month: 4, day: 4 }, "America/Santiago"),
    ).toEqual([
      {
        startSecond: 82_800,
        endSecond: 86_400,
        transitionMs: Date.parse("2026-04-05T03:00:00.000Z"),
        beforeOffsetMs: -3 * 3_600_000,
        afterOffsetMs: -4 * 3_600_000,
      },
    ])
    // Adjacent day in America/Santiago has zero folds
    expect(
      getDstFoldsForDay({ year: 2026, month: 4, day: 5 }, "America/Santiago"),
    ).toEqual([])
  })

  it("returns empty folds for spring-forward days, DST-free zones, normal days, and invalid dates", () => {
    expect(
      getDstFoldsForDay({ year: 2026, month: 3, day: 8 }, "America/New_York"),
    ).toEqual([])
    expect(
      getDstFoldsForDay(
        { year: 2026, month: 10, day: 4 },
        "Australia/Lord_Howe",
      ),
    ).toEqual([])
    expect(
      getDstFoldsForDay({ year: 2026, month: 11, day: 1 }, "America/Phoenix"),
    ).toEqual([])
    expect(getDstFoldsForDay({ year: 2026, month: 7, day: 15 }, "UTC")).toEqual(
      [],
    )
    expect(
      getDstFoldsForDay({ year: 2026, month: 2, day: 29 }, "America/New_York"),
    ).toEqual([])
  })

  it("shares the 128-entry LRU cache with getDstGapsForDay with zero extra Intl calls", () => {
    const foldDay = { year: 2029, month: 11, day: 4 } // America/New_York fall-back
    const formatToPartsSpy = vi.spyOn(
      Intl.DateTimeFormat.prototype,
      "formatToParts",
    )

    // Cold call via getDstGapsForDay computes both gaps and folds in a single envelope pass
    expect(getDstGapsForDay(foldDay, "America/New_York")).toEqual([])
    expect(formatToPartsSpy).toHaveBeenCalled()

    formatToPartsSpy.mockClear()
    const folds = getDstFoldsForDay(foldDay, "America/New_York")
    expect(folds).toHaveLength(1)
    expect(folds[0]?.startSecond).toBe(3_600)
    expect(folds[0]?.endSecond).toBe(7_200)
    // Zero extra Intl calls when reading folds after gaps (and vice-versa)
    expect(formatToPartsSpy).not.toHaveBeenCalled()

    const gapDay = { year: 2029, month: 3, day: 11 }
    expect(getDstFoldsForDay(gapDay, "America/New_York")).toEqual([])
    formatToPartsSpy.mockClear()
    expect(getDstGapsForDay(gapDay, "America/New_York")).toEqual([
      { startSecond: 7_200, endSecond: 10_800 },
    ])
    expect(formatToPartsSpy).not.toHaveBeenCalled()
  })
})

/**
 * Runs dynamic `process.env.TZ` mutation checks inside an isolated Node child
 * process so mutating process-wide `TZ` never races with sibling Vitest worker
 * threads sharing this process (`pool: "threads"`, `isolate: false`).
 */
async function runIsolatedHostTzProbe<T>(body: string): Promise<T> {
  const dstModuleUrl = pathToFileURL(
    path.join(ROOT_DIR, "packages", "time", "dist", "dst.js"),
  ).href
  const script = `
import {
  getDstFoldsForDay,
  getDstGapsForDay,
  getWallDateTimeParts,
  resolveWallDateTime,
} from ${JSON.stringify(dstModuleUrl)};

const result = (() => {
${body}
})();
process.stdout.write(JSON.stringify(result));
`
  const { stdout } = await execFileAsync(process.execPath, [
    "--input-type=module",
    "-e",
    script,
  ])
  return JSON.parse(stdout) as T
}

describe("dynamic host TZ cache invalidation", () => {
  it("refreshes getWallDateTimeParts and resolveWallDateTime when process.env.TZ shifts or is deleted", async () => {
    const result = await runIsolatedHostTzProbe<{
      nyParts: ReturnType<typeof getWallDateTimeParts>
      nyGap: { status: string; epochMs: number | undefined }
      tokyoParts: ReturnType<typeof getWallDateTimeParts>
      tokyoResolved: { status: string; epochMs: number | undefined }
      osDefaultParts: ReturnType<typeof getWallDateTimeParts>
      osDefaultExplicitParts: ReturnType<typeof getWallDateTimeParts>
      osDefaultMiddayEpoch: number | undefined
      osDefaultExplicitMiddayEpoch: number | undefined
    }>(`
      const springInstant = new Date("2027-03-14T12:00:00.000Z");
      const springGapInput = { year: 2027, month: 3, day: 14, hour: 2, minute: 30 };

      process.env.TZ = "America/New_York";
      const nyParts = getWallDateTimeParts(springInstant);
      const nyGapRes = resolveWallDateTime(springGapInput);

      process.env.TZ = "Asia/Tokyo";
      const tokyoParts = getWallDateTimeParts(springInstant);
      const tokyoRes = resolveWallDateTime(springGapInput);

      delete process.env.TZ;
      const osDefaultTz = new Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (osDefaultTz === "Asia/Tokyo") {
        process.env.TZ = "UTC";
        getWallDateTimeParts(springInstant);
        delete process.env.TZ;
      }

      const osDefaultParts = getWallDateTimeParts(springInstant);
      const osDefaultExplicitParts = getWallDateTimeParts(springInstant, osDefaultTz);
      const summerMidday = { year: 2027, month: 7, day: 15, hour: 12, minute: 0 };
      const osDefaultMiddayEpoch = resolveWallDateTime(summerMidday).epochMs;
      const osDefaultExplicitMiddayEpoch = resolveWallDateTime(summerMidday, {
        timeZone: osDefaultTz,
      }).epochMs;

      return {
        nyParts,
        nyGap: { status: nyGapRes.status, epochMs: nyGapRes.epochMs },
        tokyoParts,
        tokyoResolved: { status: tokyoRes.status, epochMs: tokyoRes.epochMs },
        osDefaultParts,
        osDefaultExplicitParts,
        osDefaultMiddayEpoch,
        osDefaultExplicitMiddayEpoch,
      };
    `)

    expect(result.nyParts).toEqual({
      year: 2027,
      month: 3,
      day: 14,
      hour: 8,
      minute: 0,
      second: 0,
      millisecond: 0,
    })
    expect(result.nyGap.status).toBe("nonexistent")
    expect(result.nyGap.epochMs).toBe(Date.parse("2027-03-14T07:30:00.000Z"))

    expect(result.tokyoParts).toEqual({
      year: 2027,
      month: 3,
      day: 14,
      hour: 21,
      minute: 0,
      second: 0,
      millisecond: 0,
    })
    expect(result.tokyoResolved.status).toBe("unique")
    expect(result.tokyoResolved.epochMs).toBe(
      Date.parse("2027-03-13T17:30:00.000Z"),
    )

    expect(result.osDefaultParts).toEqual(result.osDefaultExplicitParts)
    expect(result.osDefaultMiddayEpoch).toBe(
      result.osDefaultExplicitMiddayEpoch,
    )
  })

  it("scopes host-timezone DST envelope cache entries across getDstGapsForDay and getDstFoldsForDay", async () => {
    const result = await runIsolatedHostTzProbe<{
      nyGaps: ReturnType<typeof getDstGapsForDay>
      nyFolds: ReturnType<typeof getDstFoldsForDay>
      tokyoGaps: ReturnType<typeof getDstGapsForDay>
      tokyoFolds: ReturnType<typeof getDstFoldsForDay>
      explicitNyGaps: ReturnType<typeof getDstGapsForDay>
      nyGapsRecovered: ReturnType<typeof getDstGapsForDay>
      nyFoldsRecoveredCount: number
      osGaps: ReturnType<typeof getDstGapsForDay>
      osExplicitGaps: ReturnType<typeof getDstGapsForDay>
      osFolds: ReturnType<typeof getDstFoldsForDay>
      osExplicitFolds: ReturnType<typeof getDstFoldsForDay>
    }>(`
      const nySpringDay = { year: 2027, month: 3, day: 14 };
      const nyFallDay = { year: 2027, month: 11, day: 7 };

      process.env.TZ = "America/New_York";
      const nyGaps = getDstGapsForDay(nySpringDay);
      const nyFolds = getDstFoldsForDay(nyFallDay);

      process.env.TZ = "Asia/Tokyo";
      const tokyoGaps = getDstGapsForDay(nySpringDay);
      const tokyoFolds = getDstFoldsForDay(nyFallDay);
      const explicitNyGaps = getDstGapsForDay(nySpringDay, "America/New_York");

      process.env.TZ = "America/New_York";
      const nyGapsRecovered = getDstGapsForDay(nySpringDay);
      const nyFoldsRecoveredCount = getDstFoldsForDay(nyFallDay).length;

      delete process.env.TZ;
      const osDefaultTz = new Intl.DateTimeFormat().resolvedOptions().timeZone;
      const osGaps = getDstGapsForDay(nySpringDay);
      const osExplicitGaps = getDstGapsForDay(nySpringDay, osDefaultTz);
      const osFolds = getDstFoldsForDay(nyFallDay);
      const osExplicitFolds = getDstFoldsForDay(nyFallDay, osDefaultTz);

      return {
        nyGaps,
        nyFolds,
        tokyoGaps,
        tokyoFolds,
        explicitNyGaps,
        nyGapsRecovered,
        nyFoldsRecoveredCount,
        osGaps,
        osExplicitGaps,
        osFolds,
        osExplicitFolds,
      };
    `)

    expect(result.nyGaps).toEqual([{ startSecond: 7_200, endSecond: 10_800 }])
    expect(result.nyFolds).toEqual([
      {
        startSecond: 3_600,
        endSecond: 7_200,
        transitionMs: Date.parse("2027-11-07T06:00:00.000Z"),
        beforeOffsetMs: -4 * 3_600_000,
        afterOffsetMs: -5 * 3_600_000,
      },
    ])
    expect(result.tokyoGaps).toEqual([])
    expect(result.tokyoFolds).toEqual([])
    expect(result.explicitNyGaps).toEqual([
      { startSecond: 7_200, endSecond: 10_800 },
    ])
    expect(result.nyGapsRecovered).toEqual([
      { startSecond: 7_200, endSecond: 10_800 },
    ])
    expect(result.nyFoldsRecoveredCount).toBe(1)
    expect(result.osGaps).toEqual(result.osExplicitGaps)
    expect(result.osFolds).toEqual(result.osExplicitFolds)
  })

  it("reuses the cached host formatter with zero allocations on steady state and rebuilds once per TZ transition or missing process", async () => {
    const result = await runIsolatedHostTzProbe<{
      steadyUtcHour: number | undefined
      steadyUtcCalls: number
      parisHour: number | undefined
      parisTransitionCalls: number
      parisSteadyCalls: number
      deletedTransitionCalls: number
      deletedSteadyCalls: number
      noProcessFirstCalls: number
      noProcessSteadyCalls: number
      noProcessPartsMatch: boolean
    }>(`
      const instant = new Date("2027-07-15T12:00:00.000Z");
      const day = { year: 2027, month: 7, day: 15 };
      const wallInput = { year: 2027, month: 7, day: 15, hour: 12, minute: 0 };

      process.env.TZ = "UTC";
      getWallDateTimeParts(instant);

      const OriginalDateTimeFormat = Intl.DateTimeFormat;
      let ctorCalls = 0;
      Intl.DateTimeFormat = function DateTimeFormatSpy(locales, options) {
        ctorCalls += 1;
        return new OriginalDateTimeFormat(locales, options);
      };

      const steadyUtcHour = getWallDateTimeParts(instant)?.hour;
      resolveWallDateTime(wallInput);
      getDstGapsForDay(day);
      getDstFoldsForDay(day);
      const steadyUtcCalls = ctorCalls;

      process.env.TZ = "Europe/Paris";
      const parisHour = getWallDateTimeParts(instant)?.hour;
      const parisTransitionCalls = ctorCalls;

      getWallDateTimeParts(instant);
      resolveWallDateTime(wallInput);
      getDstGapsForDay(day);
      getDstFoldsForDay(day);
      const parisSteadyCalls = ctorCalls;

      delete process.env.TZ;
      getWallDateTimeParts(instant);
      const deletedTransitionCalls = ctorCalls;

      getWallDateTimeParts(instant);
      resolveWallDateTime(wallInput);
      getDstGapsForDay(day);
      getDstFoldsForDay(day);
      const deletedSteadyCalls = ctorCalls;

      // Simulate browser/edge/RSC runtime without globalThis.process
      process.env.TZ = "America/New_York";
      getWallDateTimeParts(instant);
      ctorCalls = 0;
      const savedProcess = globalThis.process;
      Object.defineProperty(globalThis, "process", {
        value: undefined,
        configurable: true,
        writable: true,
      });
      const firstNoProc = getWallDateTimeParts(instant);
      const noProcessFirstCalls = ctorCalls;
      const secondNoProc = getWallDateTimeParts(instant);
      resolveWallDateTime(wallInput);
      getDstGapsForDay(day);
      getDstFoldsForDay(day);
      const noProcessSteadyCalls = ctorCalls;
      Object.defineProperty(globalThis, "process", {
        value: savedProcess,
        configurable: true,
        writable: true,
      });

      return {
        steadyUtcHour,
        steadyUtcCalls,
        parisHour,
        parisTransitionCalls,
        parisSteadyCalls,
        deletedTransitionCalls,
        deletedSteadyCalls,
        noProcessFirstCalls,
        noProcessSteadyCalls,
        noProcessPartsMatch: JSON.stringify(firstNoProc) === JSON.stringify(secondNoProc),
      };
    `)

    expect(result.steadyUtcHour).toBe(12)
    expect(result.steadyUtcCalls).toBe(0)
    expect(result.parisHour).toBe(14)
    expect(result.parisTransitionCalls).toBe(1)
    expect(result.parisSteadyCalls).toBe(1)
    expect(result.deletedTransitionCalls).toBe(2)
    expect(result.deletedSteadyCalls).toBe(2)
    expect(result.noProcessFirstCalls).toBe(1)
    expect(result.noProcessSteadyCalls).toBe(1)
    expect(result.noProcessPartsMatch).toBe(true)
  })
})
