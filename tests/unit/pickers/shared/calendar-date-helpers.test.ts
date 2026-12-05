import { TZDate } from "react-day-picker"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  FULL_DATE_FORMAT_OPTIONS,
  MAX_FORMATTER_CACHE_SIZE,
  formatDateValue,
  getCachedDateTimeFormat,
  getTodayInTimeZone,
  startOfMonthInTimeZone,
} from "@/lib/calendar-date-helpers"
import {
  formatDateRangeValue,
  resolveDatePresetMonth,
  resolveDateRangePresetMonth,
} from "@/lib/date-picker-helpers"
import { areDatesEqual } from "@/lib/selection-commit-core"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("calendar-date-helpers", () => {
  it("exports FULL_DATE_FORMAT_OPTIONS and bounded MAX_FORMATTER_CACHE_SIZE = 64", () => {
    expect(FULL_DATE_FORMAT_OPTIONS).toEqual({ dateStyle: "full" })
    expect(Object.isFrozen(FULL_DATE_FORMAT_OPTIONS)).toBe(true)
    expect(MAX_FORMATTER_CACHE_SIZE).toBe(64)
  })

  it("evicts oldest cached Intl.DateTimeFormat entries beyond MAX_FORMATTER_CACHE_SIZE", () => {
    const first = getCachedDateTimeFormat("en-US", "UTC", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
    })
    expect(
      getCachedDateTimeFormat("en-US", "UTC", {
        year: "numeric",
        month: "numeric",
        day: "numeric",
      }),
    ).toBe(first)

    for (let i = 0; i < MAX_FORMATTER_CACHE_SIZE + 4; i += 1) {
      const hourOffset = String(Math.floor(i / 6)).padStart(2, "0")
      const minuteOffset = String((i % 6) * 10).padStart(2, "0")
      getCachedDateTimeFormat("en-US", `+${hourOffset}:${minuteOffset}`, {
        dateStyle: "short",
      })
    }

    const recreated = getCachedDateTimeFormat("en-US", "UTC", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
    })
    expect(recreated).not.toBe(first)
  })

  it("does not return a stale formatter when caller mutates formatOptions in place (S6)", () => {
    const sample = new Date("2026-07-15T12:00:00.000Z")
    const opts: Intl.DateTimeFormatOptions = {
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }

    const numericFmt = getCachedDateTimeFormat("en-US", "UTC", opts)
    expect(numericFmt.format(sample)).toBe("7/15/2026")

    // In-place value mutation
    opts.month = "long"
    const longMonthFmt = getCachedDateTimeFormat("en-US", "UTC", opts)
    expect(longMonthFmt).not.toBe(numericFmt)
    expect(longMonthFmt.format(sample)).toBe("July 15, 2026")

    // In-place key addition
    opts.weekday = "short"
    const withWeekdayFmt = getCachedDateTimeFormat("en-US", "UTC", opts)
    expect(withWeekdayFmt).not.toBe(longMonthFmt)
    expect(withWeekdayFmt.format(sample)).toBe("Wed, July 15, 2026")

    // In-place key deletion
    delete opts.weekday
    const withoutWeekdayFmt = getCachedDateTimeFormat("en-US", "UTC", opts)
    expect(withoutWeekdayFmt).toBe(longMonthFmt)
    expect(withoutWeekdayFmt.format(sample)).toBe("July 15, 2026")
  })

  it("guards invalid Date and invalid timeZone inputs in formatDateValue and formatDateRangeValue without throwing RangeError", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const invalid = new Date(Number.NaN)
    const valid = new Date("2026-07-15T23:30:00.000Z")

    expect(formatDateValue(invalid, { locale: "en-US", timeZone: "UTC" })).toBe(
      "",
    )
    expect(
      formatDateValue(valid, {
        locale: "en-US",
        timeZone: "Invalid/CalendarDateHelpersZone",
      }),
    ).toBe(
      new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(valid),
    )
    expect(
      formatDateValue(valid, {
        locale: "en-US",
        formatOptions: { dateStyle: "short", timeZone: "UTC+99" },
      }),
    ).toBe(
      new Intl.DateTimeFormat("en-US", { dateStyle: "short" }).format(valid),
    )

    expect(
      formatDateRangeValue(
        { from: invalid, to: valid },
        { locale: "en-US", timeZone: "UTC" },
      ),
    ).toBe("")
    expect(
      formatDateRangeValue(
        { from: valid, to: invalid },
        { locale: "en-US", timeZone: "UTC" },
      ),
    ).toBe(
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(valid),
    )
    expect(
      formatDateRangeValue(
        { from: valid, to: new Date("2026-07-20T23:30:00.000Z") },
        { locale: "en-US", timeZone: "-00:47" },
      ),
    ).toBe(
      new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).formatRange(
        valid,
        new Date("2026-07-20T23:30:00.000Z"),
      ),
    )
    expect(warnSpy).toHaveBeenCalled()
  })

  it("guards invalid referenceDate and invalid timeZone in getTodayInTimeZone", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})

    const fromInvalidRef = getTodayInTimeZone(
      "Asia/Tokyo",
      new Date(Number.NaN),
    )
    expect(Number.isFinite(fromInvalidRef.getTime())).toBe(true)
    expect(fromInvalidRef).toBeInstanceOf(TZDate)
    expect((fromInvalidRef as TZDate).timeZone).toBe("Asia/Tokyo")

    const fromInvalidTz = getTodayInTimeZone(
      "UTC+2",
      new Date("2026-07-15T12:00:00.000Z"),
    )
    expect(Number.isFinite(fromInvalidTz.getTime())).toBe(true)
    expect(fromInvalidTz.getHours()).toBe(0)
  })

  it("re-zones UTC instants in resolvedTimeZone before startOfMonth across startOfMonthInTimeZone and preset month helpers", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})

    // 2026-12-01T00:00:00.000Z is Dec 1 09:00 in Asia/Tokyo and Nov 30 19:00 in America/New_York
    const boundaryInstant = new Date("2026-12-01T00:00:00.000Z")

    const tokyoMonth = startOfMonthInTimeZone(boundaryInstant, "Asia/Tokyo")
    expect(tokyoMonth).toBeInstanceOf(TZDate)
    expect((tokyoMonth as TZDate).timeZone).toBe("Asia/Tokyo")
    expect(tokyoMonth?.getFullYear()).toBe(2026)
    expect(tokyoMonth?.getMonth()).toBe(11)
    expect(tokyoMonth?.getDate()).toBe(1)

    const nyMonth = startOfMonthInTimeZone(boundaryInstant, "America/New_York")
    expect(nyMonth).toBeInstanceOf(TZDate)
    expect((nyMonth as TZDate).timeZone).toBe("America/New_York")
    expect(nyMonth?.getFullYear()).toBe(2026)
    expect(nyMonth?.getMonth()).toBe(10)
    expect(nyMonth?.getDate()).toBe(1)

    expect(
      startOfMonthInTimeZone(new Date(Number.NaN), "Asia/Tokyo"),
    ).toBeUndefined()

    const singlePresetTokyo = resolveDatePresetMonth(boundaryInstant, {
      timeZone: "Asia/Tokyo",
    })
    expect(singlePresetTokyo).toBeInstanceOf(TZDate)
    expect(singlePresetTokyo?.getMonth()).toBe(11)

    const singlePresetNy = resolveDatePresetMonth(boundaryInstant, {
      timeZone: "America/New_York",
    })
    expect(singlePresetNy).toBeInstanceOf(TZDate)
    expect(singlePresetNy?.getMonth()).toBe(10)

    expect(
      resolveDatePresetMonth(new Date(Number.NaN), { timeZone: "Asia/Tokyo" }),
    ).toBeUndefined()

    // Retroactive same-month range in Asia/Tokyo (Dec 1 -> Dec 5) aligns to [Nov, Dec] when numberOfMonths=2
    const rangePresetTokyo = resolveDateRangePresetMonth(
      {
        from: new Date("2026-12-01T00:00:00.000Z"),
        to: new Date("2026-12-05T00:00:00.000Z"),
      },
      {
        numberOfMonths: 2,
        today: new Date("2026-12-10T00:00:00.000Z"),
        timeZone: "Asia/Tokyo",
      },
    )
    expect(rangePresetTokyo).toBeInstanceOf(TZDate)
    expect(rangePresetTokyo?.getMonth()).toBe(10)

    expect(
      resolveDateRangePresetMonth(
        {
          from: new Date(Number.NaN),
          to: new Date("2026-12-05T00:00:00.000Z"),
        },
        { numberOfMonths: 2, timeZone: "Asia/Tokyo" },
      ),
    ).toBeUndefined()
  })

  it("preserves SelectionCommitCore.areDatesEqual(new Date(NaN), new Date(NaN)) === true untouched", () => {
    expect(areDatesEqual(new Date(Number.NaN), new Date(Number.NaN))).toBe(true)
    expect(areDatesEqual(new Date(Number.NaN), undefined)).toBe(false)
    expect(areDatesEqual(undefined, new Date(Number.NaN))).toBe(false)
  })
})
