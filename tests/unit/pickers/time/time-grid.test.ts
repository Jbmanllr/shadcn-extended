import { describe, expect, it, vi } from "vitest"

import {
  areFlatRecordsEqual,
  areTimePartsEqual,
  compareTimeParts,
  DEFAULT_TIME_PICKER_LABELS,
  formatDisplayTime,
  formatTimeSegment,
  formatTimeValue,
  MAX_FORMATTER_CACHE_SIZE,
  normalizeTimeLocaleCode,
  parseTimeInput,
  parseTimeValue,
  resolveLocaleTimeFormat,
  resolveTimePickerLabels,
  SECONDS_PER_DAY,
  secondsToTimeParts,
  stabilizeTimeLabels,
  stabilizeTimeLocale,
  timePartsToSeconds,
  to12Hour,
  to24Hour,
  truncateTimeParts,
  type TimeGranularity,
  type TimeHourCycle,
  type TimeLocale,
  type TimeParts,
  type TimePeriod,
  type TimePeriodPosition,
  type TimePickerLabels,
  type TimeValue,
} from "@shadcn-extended/time/format"
import {
  createTimeGrid,
  disambiguateBare12HourParts,
  getWindowLengthSeconds,
  isOvernightWindow,
  isTimeEnabled,
  offsetInWindow,
  resolveTypedTime,
  stepEnabledTime,
} from "@shadcn-extended/time/grid"
import {
  areTimeRangesEqual,
  computeTimeRangeDurationSeconds,
  deriveTimeRangeToGrid,
  DEFAULT_TIME_RANGE_PICKER_LABELS,
  formatDuration,
  isOvernightTimeRange,
  isStickyDurationWithinWindow,
  normalizeTimeRangeValue,
  resolveTimeRangePickerLabels,
  shiftTimeBySeconds,
  type CompleteTimeRange,
  type TimeRangePickerLabels,
  type TimeRangeValue,
} from "@shadcn-extended/time/range"

describe("TimeGrid canonical types, strict parsing, and formatting", () => {
  it("strictly parses valid 24-hour HH:mm[:ss[.sss]] wall-time strings", () => {
    expect(parseTimeValue("00:00")).toEqual({ hour: 0, minute: 0, second: 0 })
    expect(parseTimeValue("09:30")).toEqual({ hour: 9, minute: 30, second: 0 })
    expect(parseTimeValue("23:59")).toEqual({ hour: 23, minute: 59, second: 0 })
    expect(parseTimeValue("14:05:09")).toEqual({
      hour: 14,
      minute: 5,
      second: 9,
    })
    expect(parseTimeValue("23:59:59.999")).toEqual({
      hour: 23,
      minute: 59,
      second: 59,
    })
    expect(parseTimeValue("08:15:30.5")).toEqual({
      hour: 8,
      minute: 15,
      second: 30,
    })
  })

  it("rejects empty, null, 24:00, non-padded, whitespace-padded, and out-of-bounds values", () => {
    const invalidInputs: ReadonlyArray<TimeValue | undefined> = [
      null,
      undefined,
      "",
      "   ",
      "24:00",
      "24:00:00",
      "25:00",
      "12:60",
      "12:00:60",
      "9:30",
      "09:5",
      "09:30:5",
      " 09:30",
      "09:30 ",
      "09:30:00.",
      "09:30:00.1234",
      "09:30 AM",
      "-01:00",
      "٠٩:٣٠",
      "not-a-time",
    ]
    for (const raw of invalidInputs) {
      expect(
        parseTimeValue(raw),
        `expected rejection for ${String(raw)}`,
      ).toBeNull()
    }
  })

  it("formats canonical 24-hour wall-time strings by granularity", () => {
    const parts: TimeParts = { hour: 14, minute: 35, second: 9 }
    expect(formatTimeValue(parts, "hour")).toBe("14:00")
    expect(formatTimeValue(parts, "minute")).toBe("14:35")
    expect(formatTimeValue(parts)).toBe("14:35")
    expect(formatTimeValue(parts, "second")).toBe("14:35:09")
    expect(formatTimeValue({ hour: 0, minute: 0, second: 0 }, "second")).toBe(
      "00:00:00",
    )
  })

  it("truncates parts and converts between TimeParts, seconds, and 12h/24h hours", () => {
    const parts: TimeParts = { hour: 14, minute: 35, second: 42 }
    expect(truncateTimeParts(parts, "hour")).toEqual({
      hour: 14,
      minute: 0,
      second: 0,
    })
    expect(truncateTimeParts(parts, "minute")).toEqual({
      hour: 14,
      minute: 35,
      second: 0,
    })
    expect(truncateTimeParts(parts, "second")).toEqual(parts)

    expect(SECONDS_PER_DAY).toBe(86_400)
    expect(timePartsToSeconds({ hour: 1, minute: 2, second: 3 })).toBe(3723)
    expect(secondsToTimeParts(3723)).toEqual({ hour: 1, minute: 2, second: 3 })
    expect(secondsToTimeParts(86_399)).toEqual({
      hour: 23,
      minute: 59,
      second: 59,
    })

    expect(
      compareTimeParts({ hour: 8, minute: 0, second: 0 }, parts),
    ).toBeLessThan(0)
    expect(compareTimeParts(parts, parts)).toBe(0)
    expect(areTimePartsEqual(parts, { hour: 14, minute: 35, second: 42 })).toBe(
      true,
    )
    expect(areTimePartsEqual(parts, null)).toBe(false)
    expect(areTimePartsEqual(null, null)).toBe(true)

    expect(to12Hour(0)).toEqual({ hour12: 12, period: "am" })
    expect(to12Hour(11)).toEqual({ hour12: 11, period: "am" })
    expect(to12Hour(12)).toEqual({ hour12: 12, period: "pm" })
    expect(to12Hour(23)).toEqual({ hour12: 11, period: "pm" })
    expect(to24Hour(12, "am")).toBe(0)
    expect(to24Hour(1, "am")).toBe(1)
    expect(to24Hour(12, "pm")).toBe(12)
    expect(to24Hour(11, "pm")).toBe(23)

    // Verify canonical exported type shapes compile cleanly.
    const granularity: TimeGranularity = "minute"
    const cycle: TimeHourCycle = 24
    const period: TimePeriod = "am"
    const periodPos: TimePeriodPosition = "end"
    const complete: CompleteTimeRange = { from: "09:00", to: "17:00" }
    const range: TimeRangeValue = complete
    expect([granularity, cycle, period, periodPos, range.from]).toEqual([
      "minute",
      24,
      "am",
      "end",
      "09:00",
    ])
  })
})

describe("TimeGrid SSR locale formatting, bounded cache, and label stabilization", () => {
  it("defaults deterministically to 24h, end period position, and HH:mm when locale is omitted", () => {
    expect(normalizeTimeLocaleCode(undefined)).toBeUndefined()
    expect(normalizeTimeLocaleCode("")).toBeUndefined()
    expect(normalizeTimeLocaleCode({ code: "  " })).toBeUndefined()
    expect(normalizeTimeLocaleCode({ code: "en-US" })).toBe("en-US")

    expect(resolveLocaleTimeFormat(undefined)).toEqual({
      hourCycle: 24,
      intlHourCycle: "h23",
      periodPosition: "end",
      amLabel: "AM",
      pmLabel: "PM",
    })
    expect(resolveLocaleTimeFormat(undefined, 12)).toEqual({
      hourCycle: 12,
      intlHourCycle: "h12",
      periodPosition: "end",
      amLabel: "AM",
      pmLabel: "PM",
    })

    expect(formatDisplayTime("14:30")).toBe("14:30")
    expect(formatDisplayTime("14:30", { granularity: "hour" })).toBe("14:00")
    expect(formatDisplayTime("14:30:05", { granularity: "second" })).toBe(
      "14:30:05",
    )
    expect(formatDisplayTime("14:30", { hourCycle: 12 })).toBe("02:30 PM")
    expect(formatDisplayTime("00:05", { hourCycle: 12 })).toBe("12:05 AM")
    expect(formatDisplayTime(null)).toBe("")
  })

  it("derives h11, h12, h23, and periodPosition via UTC Intl.DateTimeFormat with fixed ASCII separators", () => {
    const enUs = resolveLocaleTimeFormat("en-US")
    expect(enUs.hourCycle).toBe(12)
    expect(enUs.intlHourCycle).toBe("h12")
    expect(enUs.periodPosition).toBe("end")
    expect(enUs.amLabel).toBe("AM")
    expect(enUs.pmLabel).toBe("PM")

    const frObj: TimeLocale = { code: "fr-FR" }
    const fr = resolveLocaleTimeFormat(frObj)
    expect(fr.hourCycle).toBe(24)
    expect(fr.intlHourCycle).toBe("h23")
    expect(fr.periodPosition).toBe("end")

    const ko = resolveLocaleTimeFormat("ko-KR")
    expect(ko.hourCycle).toBe(12)
    expect(ko.intlHourCycle).toBe("h12")
    expect(ko.periodPosition).toBe("start")
    expect(formatDisplayTime("14:30", { locale: "ko-KR" })).toBe(
      `${ko.pmLabel} 02:30`,
    )

    // ja-JP defaults to h23, and its 12h cycle is h11 (00..11) with leading dayPeriod.
    const ja24 = resolveLocaleTimeFormat("ja-JP")
    expect(ja24.hourCycle).toBe(24)
    expect(ja24.intlHourCycle).toBe("h23")
    expect(ja24.periodPosition).toBe("start")

    const ja12 = resolveLocaleTimeFormat("ja-JP", 12)
    expect(ja12.hourCycle).toBe(12)
    expect(ja12.intlHourCycle).toBe("h11")
    expect(ja12.periodPosition).toBe("start")
    expect(formatDisplayTime("00:30", { locale: "ja-JP", hourCycle: 12 })).toBe(
      `${ja12.amLabel} 00:30`,
    )
    expect(formatDisplayTime("12:30", { locale: "ja-JP", hourCycle: 12 })).toBe(
      `${ja12.pmLabel} 00:30`,
    )
    expect(
      formatTimeSegment("hour", 0, { locale: "ja-JP", hourCycle: 12 }),
    ).toBe("00")
    expect(
      formatTimeSegment("hour", 0, { locale: "en-US", hourCycle: 12 }),
    ).toBe("12")
    expect(formatTimeSegment("minute", 5)).toBe("05")
    expect(formatTimeSegment("period", "pm", { locale: "ja-JP" })).toBe(
      ja12.pmLabel,
    )

    // Fixed ASCII separators even on locales whose ICU output uses NBSP/NNBSP.
    const formattedEn = formatDisplayTime("09:05", { locale: "en-US" })
    expect(formattedEn).toBe("09:05 AM")
    expect(formattedEn).not.toMatch(/[\u00A0\u202F]/)

    // Invalid BCP 47 locale falls back safely without throwing.
    expect(resolveLocaleTimeFormat("invalid_locale_!!!")).toEqual({
      hourCycle: 24,
      intlHourCycle: "h23",
      periodPosition: "end",
      amLabel: "AM",
      pmLabel: "PM",
    })
  })

  it("evicts least-recently-used entries in Intl.DateTimeFormat and locale probe caches at MAX_FORMATTER_CACHE_SIZE (64)", () => {
    expect(MAX_FORMATTER_CACHE_SIZE).toBe(64)
    const OriginalDateTimeFormat = Intl.DateTimeFormat
    let ctorCalls = 0
    const spy = vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (
      this: Intl.DateTimeFormat,
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions,
    ) {
      ctorCalls += 1
      return new OriginalDateTimeFormat(locales, options)
    } as unknown as typeof Intl.DateTimeFormat)

    try {
      // Fill exactly 64 unique 12h locales (1 formatter each since en-US defaults to h12).
      for (let i = 0; i < MAX_FORMATTER_CACHE_SIZE; i += 1) {
        resolveLocaleTimeFormat(`en-US-x-lru${i}`)
      }
      const callsAfterFill = ctorCalls
      expect(callsAfterFill).toBe(MAX_FORMATTER_CACHE_SIZE)

      // Re-reading the oldest entry hits the cache and refreshes its LRU recency.
      resolveLocaleTimeFormat("en-US-x-lru0")
      expect(ctorCalls).toBe(callsAfterFill)

      // Inserting a 65th locale evicts the least-recently-used entry (en-US-x-lru1), not lru0.
      resolveLocaleTimeFormat("en-US-x-lru-overflow")
      expect(ctorCalls).toBe(callsAfterFill + 1)

      // Re-reading the recently accessed oldest entry still hits the cache.
      resolveLocaleTimeFormat("en-US-x-lru0")
      expect(ctorCalls).toBe(callsAfterFill + 1)

      // Re-reading the evicted least-recently-used entry reconstructs a fresh formatter.
      resolveLocaleTimeFormat("en-US-x-lru1")
      expect(ctorCalls).toBe(callsAfterFill + 2)
    } finally {
      spy.mockRestore()
    }
  })

  it("caches failed invalid-locale probes under the 64-entry LRU cap so 96-slot formatting throws at most once", () => {
    const OriginalDateTimeFormat = Intl.DateTimeFormat
    const originalSupportedLocalesOf = Intl.DateTimeFormat.supportedLocalesOf
    let probeCalls = 0
    let ctorCalls = 0
    let rangeErrors = 0
    const supportedSpy = vi
      .spyOn(Intl.DateTimeFormat, "supportedLocalesOf")
      .mockImplementation((locales, options) => {
        probeCalls += 1
        try {
          return originalSupportedLocalesOf.call(
            OriginalDateTimeFormat,
            locales,
            options,
          )
        } catch (err) {
          if (err instanceof RangeError) {
            rangeErrors += 1
          }
          throw err
        }
      })
    const ctorSpy = vi
      .spyOn(Intl, "DateTimeFormat")
      .mockImplementation(function (
        this: Intl.DateTimeFormat,
        locales?: Intl.LocalesArgument,
        options?: Intl.DateTimeFormatOptions,
      ) {
        ctorCalls += 1
        return new OriginalDateTimeFormat(locales, options)
      } as unknown as typeof Intl.DateTimeFormat)
    Object.defineProperty(Intl.DateTimeFormat, "supportedLocalesOf", {
      value: supportedSpy,
      configurable: true,
      writable: true,
    })

    try {
      const invalidLocale = "invalid_locale_96slot!!!"
      const formattedSlots: string[] = []
      for (let hour = 0; hour < 24; hour += 1) {
        for (let minute = 0; minute < 60; minute += 15) {
          formattedSlots.push(
            formatDisplayTime(
              { hour, minute, second: 0 },
              { locale: invalidLocale },
            ),
          )
        }
      }

      expect(formattedSlots).toHaveLength(96)
      expect(formattedSlots[0]).toBe("00:00")
      expect(formattedSlots[95]).toBe("23:45")
      expect(probeCalls).toBe(1)
      expect(ctorCalls).toBe(0)
      expect(rangeErrors).toBe(1)

      // Negative entries share the strict MAX_FORMATTER_CACHE_SIZE (64) LRU ceiling.
      const beforeNegFill = probeCalls
      for (let i = 0; i < MAX_FORMATTER_CACHE_SIZE; i += 1) {
        expect(resolveLocaleTimeFormat(`invalid_neg_lru_${i}!!!`)).toEqual({
          hourCycle: 24,
          intlHourCycle: "h23",
          periodPosition: "end",
          amLabel: "AM",
          pmLabel: "PM",
        })
      }
      const callsAfterNegFill = probeCalls
      expect(callsAfterNegFill - beforeNegFill).toBe(MAX_FORMATTER_CACHE_SIZE)

      // Re-reading the oldest invalid entry hits the cached null and refreshes its recency.
      resolveLocaleTimeFormat("invalid_neg_lru_0!!!")
      expect(probeCalls).toBe(callsAfterNegFill)

      // Inserting a 65th invalid locale evicts invalid_neg_lru_1!!!, keeping invalid_neg_lru_0!!! cached.
      resolveLocaleTimeFormat("invalid_neg_lru_overflow!!!")
      expect(probeCalls).toBe(callsAfterNegFill + 1)

      resolveLocaleTimeFormat("invalid_neg_lru_0!!!")
      expect(probeCalls).toBe(callsAfterNegFill + 1)

      resolveLocaleTimeFormat("invalid_neg_lru_1!!!")
      expect(probeCalls).toBe(callsAfterNegFill + 2)
      expect(ctorCalls).toBe(0)
    } finally {
      ctorSpy.mockRestore()
      supportedSpy.mockRestore()
    }
  })

  it("resolves locale formatting once per formatDisplayTime and parseTimeInput call", () => {
    const createTrackedLocale = (tag: string) => {
      let reads = 0
      const locale: TimeLocale = {
        get code() {
          reads += 1
          return tag
        },
      }
      return {
        locale,
        getReads: () => reads,
        reset: () => {
          reads = 0
        },
      }
    }

    const enTracked = createTrackedLocale("en-US-x-single-lookup")
    expect(formatDisplayTime("14:30", { locale: enTracked.locale })).toBe(
      "02:30 PM",
    )
    expect(enTracked.getReads()).toBe(1)

    enTracked.reset()
    expect(
      formatDisplayTime("14:30:05", {
        locale: enTracked.locale,
        granularity: "second",
        hourCycle: 24,
      }),
    ).toBe("14:30:05")
    expect(enTracked.getReads()).toBe(1)

    const jaTracked = createTrackedLocale("ja-JP-x-single-lookup")
    const ja12 = resolveLocaleTimeFormat("ja-JP-x-single-lookup", 12)
    expect(
      formatDisplayTime("00:30", { locale: jaTracked.locale, hourCycle: 12 }),
    ).toBe(`${ja12.amLabel} 00:30`)
    expect(jaTracked.getReads()).toBe(1)

    // parseTimeInput reuses its resolved 12-hour format when validating a stripped period token.
    enTracked.reset()
    expect(parseTimeInput("2:30 PM", { locale: enTracked.locale })).toEqual({
      parts: { hour: 14, minute: 30, second: 0 },
      explicitPeriod: "pm",
      hadSeconds: false,
    })
    expect(enTracked.getReads()).toBe(1)

    jaTracked.reset()
    expect(
      parseTimeInput(`${ja12.pmLabel} 00:30`, {
        locale: jaTracked.locale,
        hourCycle: 12,
      }),
    ).toEqual({
      parts: { hour: 12, minute: 30, second: 0 },
      explicitPeriod: "pm",
      hadSeconds: false,
    })
    expect(jaTracked.getReads()).toBe(1)

    // Uncached valid locale triggers a single Intl.DateTimeFormat probe in formatDisplayTime.
    const OriginalDateTimeFormat = Intl.DateTimeFormat
    let ctorCalls = 0
    const spy = vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (
      this: Intl.DateTimeFormat,
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions,
    ) {
      ctorCalls += 1
      return new OriginalDateTimeFormat(locales, options)
    } as unknown as typeof Intl.DateTimeFormat)

    try {
      expect(
        formatDisplayTime("09:05", { locale: "en-US-x-single-lookup-dtf" }),
      ).toBe("09:05 AM")
      expect(ctorCalls).toBe(1)
    } finally {
      spy.mockRestore()
    }
  })

  it("stabilizes flat TimePickerLabels, TimeRangePickerLabels, and structural TimeLocale by key length, order, and values", () => {
    expect("am" in DEFAULT_TIME_PICKER_LABELS).toBe(false)
    expect("pm" in DEFAULT_TIME_PICKER_LABELS).toBe(false)
    expect("am" in DEFAULT_TIME_RANGE_PICKER_LABELS).toBe(false)
    expect("pm" in DEFAULT_TIME_RANGE_PICKER_LABELS).toBe(false)
    expect(DEFAULT_TIME_RANGE_PICKER_LABELS.start).toBe("Start")
    expect(DEFAULT_TIME_RANGE_PICKER_LABELS.end).toBe("End")

    const initial: TimePickerLabels = { hour: "H", minute: "M" }
    const snap1 = stabilizeTimeLabels(undefined, initial)
    expect(snap1).toEqual({ hour: "H", minute: "M" })
    expect(snap1).not.toBe(initial)

    // Fresh equal object with same key order reuses reference.
    const snap2 = stabilizeTimeLabels(snap1, { hour: "H", minute: "M" })
    expect(snap2).toBe(snap1)

    // Reordered keys produce a new stabilized snapshot (CODING_STANDARDS §7).
    const snapReordered = stabilizeTimeLabels(snap1, { minute: "M", hour: "H" })
    expect(snapReordered).not.toBe(snap1)

    // In-place key addition on caller object is detected against frozen snapshot.
    const mutable: Record<string, string> = { hour: "H", minute: "M" }
    const snapBeforeMutate = stabilizeTimeLabels(
      undefined,
      mutable as TimePickerLabels,
    )
    mutable.second = "S"
    const snapAfterAdd = stabilizeTimeLabels(
      snapBeforeMutate,
      mutable as TimePickerLabels,
    )
    expect(snapAfterAdd).not.toBe(snapBeforeMutate)
    expect(snapAfterAdd).toEqual({ hour: "H", minute: "M", second: "S" })

    // In-place deletion is detected.
    delete mutable.minute
    const snapAfterDelete = stabilizeTimeLabels(
      snapAfterAdd,
      mutable as TimePickerLabels,
    )
    expect(snapAfterDelete).not.toBe(snapAfterAdd)
    expect(areFlatRecordsEqual({ a: 1, b: 2 }, { a: 1 })).toBe(false)

    // Locale object stabilization preserves identity on identical code & detects mutation.
    const locSnap1 = stabilizeTimeLocale(undefined, { code: "fr-FR" })
    const locSnap2 = stabilizeTimeLocale(locSnap1, { code: "fr-FR" })
    expect(locSnap2).toBe(locSnap1)
    expect(stabilizeTimeLocale(locSnap1, { code: "de-DE" })).not.toBe(locSnap1)
    expect(stabilizeTimeLocale(locSnap1, "en-US")).toBe("en-US")

    // Resolved labels merge defaults without losing overrides.
    const mergedSingle = resolveTimePickerLabels({ hour: "Heure" })
    expect(mergedSingle.hour).toBe("Heure")
    expect(mergedSingle.minute).toBe(DEFAULT_TIME_PICKER_LABELS.minute)

    const rangeOverride: TimeRangePickerLabels = {
      start: "Début",
      end: "Fin",
      nextDay: "+1j",
    }
    const mergedRange = resolveTimeRangePickerLabels(rangeOverride)
    expect(mergedRange.start).toBe("Début")
    expect(mergedRange.end).toBe("Fin")
    expect(mergedRange.nextDay).toBe("+1j")
    expect(mergedRange.rangeSeparator).toBe(
      DEFAULT_TIME_RANGE_PICKER_LABELS.rangeSeparator,
    )
  })
})

describe("TimeGrid tolerant parseTimeInput and resolveTypedTime", () => {
  it("parses NFKC, Arabic-Indic, Persian digits, NBSP/NNBSP, separators (:, ., h), and compact strings", () => {
    // NFKC fullwidth digits, colon, space, and AM/PM
    expect(parseTimeInput("１４：３０")?.parts).toEqual({
      hour: 14,
      minute: 30,
      second: 0,
    })
    expect(parseTimeInput("２：３０\u3000ＰＭ")).toEqual({
      parts: { hour: 14, minute: 30, second: 0 },
      explicitPeriod: "pm",
      hadSeconds: false,
    })

    // Arabic-Indic (٠-٩) and Persian (۰-۹) digits + NBSP/NNBSP
    expect(parseTimeInput("٠٩:٣٠\u202Fpm")?.parts).toEqual({
      hour: 21,
      minute: 30,
      second: 0,
    })
    expect(parseTimeInput("۱۴:۰۵:۰۹")?.parts).toEqual({
      hour: 14,
      minute: 5,
      second: 9,
    })
    expect(parseTimeInput("09:30\u00A0AM")?.parts).toEqual({
      hour: 9,
      minute: 30,
      second: 0,
    })

    // Separators: :, ., h
    expect(parseTimeInput("14.30")?.parts).toEqual({
      hour: 14,
      minute: 30,
      second: 0,
    })
    expect(parseTimeInput("14h30")?.parts).toEqual({
      hour: 14,
      minute: 30,
      second: 0,
    })
    expect(parseTimeInput("14h")?.parts).toEqual({
      hour: 14,
      minute: 0,
      second: 0,
    })
    expect(parseTimeInput("14.30.45")).toEqual({
      parts: { hour: 14, minute: 30, second: 45 },
      explicitPeriod: null,
      hadSeconds: true,
    })

    // Compact digit strings
    expect(parseTimeInput("9")?.parts).toEqual({
      hour: 9,
      minute: 0,
      second: 0,
    })
    expect(parseTimeInput("14")?.parts).toEqual({
      hour: 14,
      minute: 0,
      second: 0,
    })
    expect(parseTimeInput("930")?.parts).toEqual({
      hour: 9,
      minute: 30,
      second: 0,
    })
    expect(parseTimeInput("0930")?.parts).toEqual({
      hour: 9,
      minute: 30,
      second: 0,
    })
    expect(parseTimeInput("93015")?.parts).toEqual({
      hour: 9,
      minute: 30,
      second: 15,
    })
    expect(parseTimeInput("093015")).toEqual({
      parts: { hour: 9, minute: 30, second: 15 },
      explicitPeriod: null,
      hadSeconds: true,
    })
  })

  it("matches longest-first prefix and suffix locale AM/PM tokens and rejects malformed inputs", () => {
    // Prefix and suffix English tokens (longest-first: a.m. / p.m. / am / pm / a / p)
    expect(parseTimeInput("2:30 p.m.")).toEqual({
      parts: { hour: 14, minute: 30, second: 0 },
      explicitPeriod: "pm",
      hadSeconds: false,
    })
    expect(parseTimeInput("12:15 a.m.")).toEqual({
      parts: { hour: 0, minute: 15, second: 0 },
      explicitPeriod: "am",
      hadSeconds: false,
    })
    expect(parseTimeInput("2:30 p")).toEqual({
      parts: { hour: 14, minute: 30, second: 0 },
      explicitPeriod: "pm",
      hadSeconds: false,
    })
    expect(parseTimeInput("PM 2:30")).toEqual({
      parts: { hour: 14, minute: 30, second: 0 },
      explicitPeriod: "pm",
      hadSeconds: false,
    })

    // Locale tokens: Korean, Japanese (including h11 00:30 round-trip), Spanish, Arabic
    const ko = resolveLocaleTimeFormat("ko-KR")
    expect(parseTimeInput(`${ko.pmLabel} 2:30`, { locale: "ko-KR" })).toEqual({
      parts: { hour: 14, minute: 30, second: 0 },
      explicitPeriod: "pm",
      hadSeconds: false,
    })

    const ja = resolveLocaleTimeFormat("ja-JP", 12)
    expect(
      parseTimeInput(`${ja.amLabel} 00:30`, { locale: "ja-JP", hourCycle: 12 }),
    ).toEqual({
      parts: { hour: 0, minute: 30, second: 0 },
      explicitPeriod: "am",
      hadSeconds: false,
    })
    expect(
      parseTimeInput(`${ja.pmLabel} 00:30`, { locale: "ja-JP", hourCycle: 12 }),
    ).toEqual({
      parts: { hour: 12, minute: 30, second: 0 },
      explicitPeriod: "pm",
      hadSeconds: false,
    })

    const es = resolveLocaleTimeFormat("es-ES", 12)
    expect(parseTimeInput(`02:30 ${es.pmLabel}`, { locale: "es-ES" })).toEqual({
      parts: { hour: 14, minute: 30, second: 0 },
      explicitPeriod: "pm",
      hadSeconds: false,
    })

    const ar = resolveLocaleTimeFormat("ar-EG")
    expect(parseTimeInput(`٠٢:٣٠ ${ar.pmLabel}`, { locale: "ar-EG" })).toEqual({
      parts: { hour: 14, minute: 30, second: 0 },
      explicitPeriod: "pm",
      hadSeconds: false,
    })

    // Rejects invalid / contradictory inputs
    for (const invalid of [
      "",
      "   ",
      "24:00",
      "14:00 pm",
      "0:30 am",
      "am 9:30 pm",
      "9:60",
      "9:30:60",
      "1234567",
      "abc",
      "9:30 xyz",
    ]) {
      expect(
        parseTimeInput(invalid),
        `expected null for "${invalid}"`,
      ).toBeNull()
    }
  })

  it("resolves typed times with AM/PM disambiguation, window enforcement, truncation, and snapping", () => {
    const afternoonGrid = createTimeGrid({
      min: "13:00",
      max: "17:00",
      minuteStep: 15,
    })

    // Bare "3:07" in 12h disambiguates to 15:07 PM (inside window) then snaps to 15:00
    expect(
      resolveTypedTime("3:07", { grid: afternoonGrid, hourCycle: 12 }),
    ).toEqual({ hour: 15, minute: 0, second: 0 })
    // Explicit "3:07 AM" is NOT flipped to PM -> rejected by window enforcement
    expect(
      resolveTypedTime("3:07 AM", { grid: afternoonGrid, hourCycle: 12 }),
    ).toBeNull()
    // Out-of-window time is rejected (not silently clamped)
    expect(
      resolveTypedTime("18:00", { grid: afternoonGrid, hourCycle: 24 }),
    ).toBeNull()
    // Truncates seconds before snapping (15:07:45 -> 15:07:00 -> snaps to 15:00, not 15:15)
    expect(
      resolveTypedTime("15:07:45", { grid: afternoonGrid, hourCycle: 24 }),
    ).toEqual({ hour: 15, minute: 0, second: 0 })

    // Preserves referenceTime period when both AM and PM are valid in 12h mode
    const fullDay = createTimeGrid({ minuteStep: 15 })
    expect(
      resolveTypedTime("3:30", {
        grid: fullDay,
        hourCycle: 12,
        referenceTime: { hour: 14, minute: 0, second: 0 },
      }),
    ).toEqual({ hour: 15, minute: 30, second: 0 })
    expect(
      resolveTypedTime("3:30", {
        grid: fullDay,
        hourCycle: 12,
        referenceTime: { hour: 9, minute: 0, second: 0 },
      }),
    ).toEqual({ hour: 3, minute: 30, second: 0 })
    // "12:30" without referenceTime in 12h defaults to noon (12:30),
    // but in an overnight window 22:00..02:00 disambiguates to 00:30 AM!
    expect(resolveTypedTime("12:30", { grid: fullDay, hourCycle: 12 })).toEqual(
      { hour: 12, minute: 30, second: 0 },
    )
    const overnight = createTimeGrid({
      min: "22:00",
      max: "02:00",
      minuteStep: 15,
    })
    expect(
      resolveTypedTime("12:30", { grid: overnight, hourCycle: 12 }),
    ).toEqual({ hour: 0, minute: 30, second: 0 })
    expect(
      resolveTypedTime("11:10", { grid: overnight, hourCycle: 12 }),
    ).toEqual({ hour: 23, minute: 15, second: 0 })

    // snapToGrid: false rejects off-grid times even when inside window
    expect(
      resolveTypedTime("15:07", {
        grid: afternoonGrid,
        hourCycle: 24,
        snapToGrid: false,
      }),
    ).toBeNull()
  })

  it("handles non-finite deltas in stepEnabledTime without returning disabled times or looping forever", () => {
    const grid = createTimeGrid({
      min: "09:00",
      max: "12:00",
      minuteStep: 30,
      isTimeDisabled: (_parts, value) => value === "10:00",
    })

    // NaN treats delta as 0, snapping a disabled current time to nearestEnabledTime (09:30, tie breaks earlier)
    expect(
      stepEnabledTime(grid, { hour: 10, minute: 0, second: 0 }, Number.NaN),
    ).toEqual({ hour: 9, minute: 30, second: 0 })
    expect(
      stepEnabledTime(grid, { hour: 9, minute: 30, second: 0 }, Number.NaN),
    ).toEqual({ hour: 9, minute: 30, second: 0 })
    expect(stepEnabledTime(grid, null, Number.NaN)).toEqual({
      hour: 9,
      minute: 0,
      second: 0,
    })

    // ±Infinity resolves directly to grid boundaries for both loop: false and loop: true
    expect(
      stepEnabledTime(
        grid,
        { hour: 10, minute: 30, second: 0 },
        Number.POSITIVE_INFINITY,
        { loop: false },
      ),
    ).toEqual({ hour: 12, minute: 0, second: 0 })
    expect(
      stepEnabledTime(
        grid,
        { hour: 10, minute: 30, second: 0 },
        Number.NEGATIVE_INFINITY,
        { loop: false },
      ),
    ).toEqual({ hour: 9, minute: 0, second: 0 })
    expect(
      stepEnabledTime(
        grid,
        { hour: 10, minute: 30, second: 0 },
        Number.POSITIVE_INFINITY,
        { loop: true },
      ),
    ).toEqual({ hour: 12, minute: 0, second: 0 })
    expect(
      stepEnabledTime(
        grid,
        { hour: 10, minute: 30, second: 0 },
        Number.NEGATIVE_INFINITY,
        { loop: true },
      ),
    ).toEqual({ hour: 9, minute: 0, second: 0 })
    expect(
      stepEnabledTime(grid, null, Number.POSITIVE_INFINITY, { loop: true }),
    ).toEqual({ hour: 9, minute: 0, second: 0 })
    expect(
      stepEnabledTime(grid, null, Number.NEGATIVE_INFINITY, { loop: true }),
    ).toEqual({ hour: 12, minute: 0, second: 0 })

    const emptyGrid = createTimeGrid({
      min: "09:00",
      max: "10:00",
      isTimeDisabled: () => true,
    })
    expect(
      stepEnabledTime(emptyGrid, "09:30", Number.POSITIVE_INFINITY, {
        loop: true,
      }),
    ).toBeNull()
    expect(stepEnabledTime(emptyGrid, "09:30", Number.NaN)).toBeNull()
  })

  it("disambiguates bare hour 0 in h11 12-hour locales (ja-JP) across afternoon grids and referenceTime", () => {
    const afternoonGrid = createTimeGrid({
      min: "12:00",
      max: "17:00",
      minuteStep: 15,
    })
    // In ja-JP 12h (h11), noon is 午後 00:30 so bare "0:30" on an afternoon grid resolves to 12:30.
    expect(
      resolveTypedTime("0:30", {
        grid: afternoonGrid,
        locale: "ja-JP",
        hourCycle: 12,
      }),
    ).toEqual({ hour: 12, minute: 30, second: 0 })

    const fullDay = createTimeGrid({ minuteStep: 15 })
    // With PM referenceTime in ja-JP h11, bare "0:30" resolves to 12:30; with AM referenceTime -> 00:30.
    expect(
      resolveTypedTime("0:30", {
        grid: fullDay,
        locale: "ja-JP",
        hourCycle: 12,
        referenceTime: "14:00",
      }),
    ).toEqual({ hour: 12, minute: 30, second: 0 })
    expect(
      resolveTypedTime("0:30", {
        grid: fullDay,
        locale: "ja-JP",
        hourCycle: 12,
        referenceTime: "09:00",
      }),
    ).toEqual({ hour: 0, minute: 30, second: 0 })
    // Without referenceTime on a full-day grid, bare "0:30" defaults to AM (00:30).
    expect(
      resolveTypedTime("0:30", {
        grid: fullDay,
        locale: "ja-JP",
        hourCycle: 12,
      }),
    ).toEqual({ hour: 0, minute: 30, second: 0 })

    // Direct disambiguateBare12HourParts with intlHourCycle: "h11" vs default "h12"
    expect(
      disambiguateBare12HourParts(
        { hour: 0, minute: 30, second: 0 },
        { grid: afternoonGrid, intlHourCycle: "h11" },
      ),
    ).toEqual({ hour: 12, minute: 30, second: 0 })
    // In h12 (en-US), bare "0:30" stays 00:30 (not flipped to 12:30)
    expect(
      resolveTypedTime("0:30", {
        grid: fullDay,
        locale: "en-US",
        hourCycle: 12,
        referenceTime: "14:00",
      }),
    ).toEqual({ hour: 0, minute: 30, second: 0 })
    expect(
      resolveTypedTime("0:30", {
        grid: afternoonGrid,
        locale: "en-US",
        hourCycle: 12,
      }),
    ).toBeNull()
  })
})

describe("TimeGrid range, overnight, sticky duration, equality, and duration formatting helpers", () => {
  it("computes range durations with from === to returning 0 s (never 86,400 s) and overnight detection", () => {
    expect(isOvernightWindow("22:00", "02:00")).toBe(true)
    expect(isOvernightWindow("09:00", "17:00")).toBe(false)
    expect(isOvernightWindow("09:00", "09:00")).toBe(false)
    expect(isOvernightWindow("22:00", null)).toBe(false)

    expect(isOvernightTimeRange("23:30", "00:30")).toBe(true)
    expect(isOvernightTimeRange("09:00", "17:00")).toBe(false)
    expect(isOvernightTimeRange("09:00", "09:00")).toBe(false)
    expect(isOvernightTimeRange("09:00", null)).toBe(false)

    // from === to ALWAYS returns 0 s, never 86,400 s, even with allowOvernight
    expect(computeTimeRangeDurationSeconds("09:00", "09:00")).toBe(0)
    expect(
      computeTimeRangeDurationSeconds("09:00", "09:00", {
        allowOvernight: true,
      }),
    ).toBe(0)
    expect(computeTimeRangeDurationSeconds("09:00", "10:30")).toBe(5_400)
    expect(computeTimeRangeDurationSeconds("23:30", "00:30")).toBeNull()
    expect(
      computeTimeRangeDurationSeconds("23:30", "00:30", {
        allowOvernight: true,
      }),
    ).toBe(3_600)
    expect(computeTimeRangeDurationSeconds("09:00", null)).toBeNull()
  })

  it("shifts wall time by seconds with dayOffset (-1 | 0 | 1) and checks Sticky Duration window bounds", () => {
    expect(
      shiftTimeBySeconds({ hour: 9, minute: 0, second: 0 }, 1_800),
    ).toEqual({
      time: { hour: 9, minute: 30, second: 0 },
      dayOffset: 0,
    })
    expect(
      shiftTimeBySeconds({ hour: 23, minute: 30, second: 0 }, 3_600),
    ).toEqual({
      time: { hour: 0, minute: 30, second: 0 },
      dayOffset: 1,
    })
    expect(
      shiftTimeBySeconds({ hour: 0, minute: 30, second: 0 }, -3_600),
    ).toEqual({
      time: { hour: 23, minute: 30, second: 0 },
      dayOffset: -1,
    })

    // Daytime window: 09:00..17:00 (8 h = 28,800 s)
    const daytime = createTimeGrid({ min: "09:00", max: "17:00" })
    expect(getWindowLengthSeconds(daytime)).toBe(28_800)
    expect(offsetInWindow(daytime, "09:00")).toBe(0)
    expect(offsetInWindow(daytime, "16:00")).toBe(25_200)
    expect(offsetInWindow(daytime, "08:00")).toBeNull()
    expect(isStickyDurationWithinWindow(daytime, "16:00", 3_600)).toBe(true)
    expect(isStickyDurationWithinWindow(daytime, "16:01", 3_600)).toBe(false)

    // Overnight window: 22:00..02:00 (4 h = 14,400 s)
    const overnight = createTimeGrid({ min: "22:00", max: "02:00" })
    expect(getWindowLengthSeconds(overnight)).toBe(14_400)
    expect(offsetInWindow(overnight, "22:00")).toBe(0)
    expect(offsetInWindow(overnight, "23:30")).toBe(5_400)
    expect(offsetInWindow(overnight, "00:30")).toBe(9_000)
    expect(offsetInWindow(overnight, "02:00")).toBe(14_400)
    expect(offsetInWindow(overnight, "12:00")).toBeNull()
    expect(isStickyDurationWithinWindow(overnight, "23:30", 3_600)).toBe(true)
    expect(isStickyDurationWithinWindow(overnight, "01:00", 3_600)).toBe(true)
    expect(isStickyDurationWithinWindow(overnight, "01:30", 3_600)).toBe(false)
    expect(isStickyDurationWithinWindow(overnight, "22:00", -1)).toBe(false)
  })

  it("compares TimeRangeValue normalizing { from: null, to: null } to null and formats SSR-safe durations", () => {
    expect(normalizeTimeRangeValue({ from: null, to: null })).toBeNull()
    expect(normalizeTimeRangeValue(null)).toBeNull()
    expect(normalizeTimeRangeValue({ from: "09:00", to: null })).toEqual({
      from: "09:00",
      to: null,
    })

    expect(areTimeRangesEqual({ from: null, to: null }, null)).toBe(true)
    expect(areTimeRangesEqual(null, { from: null, to: null })).toBe(true)
    expect(areTimeRangesEqual(undefined, null)).toBe(true)
    expect(
      areTimeRangesEqual(
        { from: "09:00", to: "10:00" },
        { from: "09:00", to: "10:00" },
      ),
    ).toBe(true)
    expect(
      areTimeRangesEqual(
        { from: "09:00", to: "10:00" },
        { from: "09:00", to: "10:30" },
      ),
    ).toBe(false)
    expect(areTimeRangesEqual({ from: "09:00", to: null }, null)).toBe(false)

    // SSR-safe formatDuration
    expect(formatDuration(1_800)).toBe("30 min")
    expect(formatDuration(3_600)).toBe("1 h")
    expect(formatDuration(5_400)).toBe("1 h 30 min")
    expect(formatDuration(45)).toBe("45 s")
    expect(formatDuration(90)).toBe("1 min 30 s")
    expect(formatDuration(3_645)).toBe("1 h 45 s")
    expect(formatDuration(5_445)).toBe("1 h 30 min 45 s")
    expect(formatDuration(0)).toBe("0 min")
    expect(formatDuration(0, "second")).toBe("0 s")
    expect(formatDuration(0, "hour")).toBe("0 h")
    expect(formatDuration(-10)).toBe("")
    expect(formatDuration(Number.NaN)).toBe("")
  })

  it("enforces max bound on overnight deriveTimeRangeToGrid at second granularity (P6)", () => {
    const baseGrid = createTimeGrid({
      granularity: "second",
      max: "23:59:00",
    })
    const toGrid = deriveTimeRangeToGrid(
      {
        baseGrid,
        minDurationSeconds: 0,
        maxDurationSeconds: undefined,
        effectiveAllowOvernight: true,
      },
      { hour: 23, minute: 58, second: 0 },
    )

    expect(isTimeEnabled(toGrid, { hour: 23, minute: 59, second: 0 })).toBe(
      true,
    )
    expect(isTimeEnabled(toGrid, { hour: 23, minute: 59, second: 1 })).toBe(
      false,
    )
    expect(isTimeEnabled(toGrid, { hour: 23, minute: 59, second: 59 })).toBe(
      false,
    )
    expect(isTimeEnabled(toGrid, { hour: 0, minute: 5, second: 0 })).toBe(true)
  })
})
