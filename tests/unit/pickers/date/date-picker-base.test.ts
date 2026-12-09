import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { DayPicker } from "react-day-picker"
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest"

import {
  STABLE_CALENDAR_COMPONENTS,
  type DatePickerCalendarBaseProps,
} from "@/components/ui/calendar-adapter"
import {
  areDateRangesEqual,
  areDatesEqual,
} from "@/components/ui/selection-commit"
import {
  formatDateValue,
  getCachedDateTimeFormat,
  getTodayInTimeZone,
} from "@/lib/calendar-date-helpers"
import * as datePickerHelpers from "@/lib/date-picker-helpers"
import {
  DATE_RANGE_DEFAULT_MONTHS,
  SINGLE_DATE_DEFAULT_MONTHS,
  formatDateRangeValue,
  resolveDatePresetMonth,
  resolveDateRangePresetMonth,
  resolveNumberOfMonths,
} from "@/lib/date-picker-helpers"
import type {
  AdaptiveDatePickerCalendarProps,
  AdaptiveDatePickerPresetsProps,
  AdaptiveDatePickerProps,
} from "@/components/ui/adaptive-date-picker"
import type {
  AdaptiveDateRangePickerCalendarProps,
  AdaptiveDateRangePickerPresetsProps,
  AdaptiveDateRangePickerProps,
} from "@/components/ui/adaptive-date-range-picker"

describe("date-picker-base pure helpers", () => {
  describe("resolveNumberOfMonths", () => {
    it("uses single-date and date-range defaults when numberOfMonths is omitted", () => {
      expect(
        resolveNumberOfMonths(undefined, "popover", SINGLE_DATE_DEFAULT_MONTHS),
      ).toBe(1)
      expect(
        resolveNumberOfMonths(undefined, "drawer", SINGLE_DATE_DEFAULT_MONTHS),
      ).toBe(1)
      expect(
        resolveNumberOfMonths(undefined, "sheet", SINGLE_DATE_DEFAULT_MONTHS),
      ).toBe(1)

      expect(
        resolveNumberOfMonths(undefined, "popover", DATE_RANGE_DEFAULT_MONTHS),
      ).toBe(2)
      expect(
        resolveNumberOfMonths(undefined, "drawer", DATE_RANGE_DEFAULT_MONTHS),
      ).toBe(1)
      expect(
        resolveNumberOfMonths(undefined, "sheet", DATE_RANGE_DEFAULT_MONTHS),
      ).toBe(1)
    })

    it("resolves scalar and per-Surface overrides and clamps invalid values to 1", () => {
      expect(
        resolveNumberOfMonths(2, "drawer", SINGLE_DATE_DEFAULT_MONTHS),
      ).toBe(2)
      expect(
        resolveNumberOfMonths(
          { popover: 3, sheet: 2 },
          "popover",
          DATE_RANGE_DEFAULT_MONTHS,
        ),
      ).toBe(3)
      expect(
        resolveNumberOfMonths(
          { popover: 3, sheet: 2 },
          "sheet",
          DATE_RANGE_DEFAULT_MONTHS,
        ),
      ).toBe(2)
      expect(
        resolveNumberOfMonths(
          { popover: 3, sheet: 2 },
          "drawer",
          DATE_RANGE_DEFAULT_MONTHS,
        ),
      ).toBe(1)
      expect(
        resolveNumberOfMonths(0, "popover", SINGLE_DATE_DEFAULT_MONTHS),
      ).toBe(1)
      expect(
        resolveNumberOfMonths(-2, "popover", DATE_RANGE_DEFAULT_MONTHS),
      ).toBe(1)
    })
  })

  describe("getTodayInTimeZone", () => {
    it("resolves start-of-day in the requested IANA timeZone", () => {
      // 2026-07-15T23:30:00Z is July 16 in Asia/Tokyo (+09:00) and July 15 in America/New_York (-04:00)
      const instant = new Date("2026-07-15T23:30:00.000Z")
      const tokyoToday = getTodayInTimeZone("Asia/Tokyo", instant)
      const newYorkToday = getTodayInTimeZone("America/New_York", instant)

      expect(tokyoToday.getFullYear()).toBe(2026)
      expect(tokyoToday.getMonth()).toBe(6)
      expect(tokyoToday.getDate()).toBe(16)
      expect(tokyoToday.getHours()).toBe(0)
      expect(tokyoToday.getMinutes()).toBe(0)

      expect(newYorkToday.getFullYear()).toBe(2026)
      expect(newYorkToday.getMonth()).toBe(6)
      expect(newYorkToday.getDate()).toBe(15)
      expect(newYorkToday.getHours()).toBe(0)
      expect(newYorkToday.getMinutes()).toBe(0)
    })
  })

  describe("controlled month preset alignment", () => {
    it("aligns single-date presets to startOfMonth(date)", () => {
      const target = new Date(2026, 6, 18)
      const aligned = resolveDatePresetMonth(target)
      expect(aligned).toBeDefined()
      expect(aligned?.getFullYear()).toBe(2026)
      expect(aligned?.getMonth()).toBe(6)
      expect(aligned?.getDate()).toBe(1)
      expect(resolveDatePresetMonth(undefined)).toBeUndefined()
    })

    it("aligns retroactive same-month range presets on 2-month popover to [M-1, M]", () => {
      const today = new Date(2026, 6, 20) // July 20, 2026
      const last7Days = {
        from: new Date(2026, 6, 14),
        to: new Date(2026, 6, 20),
      }

      // 2-month popover: aligns to June 2026 so [June, July] is displayed
      const twoMonthAligned = resolveDateRangePresetMonth(last7Days, {
        numberOfMonths: 2,
        today,
      })
      expect(twoMonthAligned?.getFullYear()).toBe(2026)
      expect(twoMonthAligned?.getMonth()).toBe(5)
      expect(twoMonthAligned?.getDate()).toBe(1)

      // 1-month Drawer/Sheet: aligns directly to July 2026
      const oneMonthAligned = resolveDateRangePresetMonth(last7Days, {
        numberOfMonths: 1,
        today,
      })
      expect(oneMonthAligned?.getFullYear()).toBe(2026)
      expect(oneMonthAligned?.getMonth()).toBe(6)
      expect(oneMonthAligned?.getDate()).toBe(1)
    })

    it("aligns cross-month and future range presets to startOfMonth(from)", () => {
      const today = new Date(2026, 6, 20)

      // Cross-month retroactive range (June 21 - July 20) starts at June
      const last30Days = {
        from: new Date(2026, 5, 21),
        to: new Date(2026, 6, 20),
      }
      const crossMonth = resolveDateRangePresetMonth(last30Days, {
        numberOfMonths: 2,
        today,
      })
      expect(crossMonth?.getFullYear()).toBe(2026)
      expect(crossMonth?.getMonth()).toBe(5)

      // Future same-month preset (July 21 - July 23 when today is July 20) starts at July (astra:F44)
      const laterThisMonth = {
        from: new Date(2026, 6, 21),
        to: new Date(2026, 6, 23),
      }
      const futureSameMonth = resolveDateRangePresetMonth(laterThisMonth, {
        numberOfMonths: 2,
        today,
      })
      expect(futureSameMonth?.getFullYear()).toBe(2026)
      expect(futureSameMonth?.getMonth()).toBe(6)

      // Same-month preset extending past today (July 18 - July 25) also starts at July
      const spanningFutureSameMonth = resolveDateRangePresetMonth(
        {
          from: new Date(2026, 6, 18),
          to: new Date(2026, 6, 25),
        },
        { numberOfMonths: 2, today },
      )
      expect(spanningFutureSameMonth?.getFullYear()).toBe(2026)
      expect(spanningFutureSameMonth?.getMonth()).toBe(6)

      // Future next-month preset (August 1 - August 31) starts at August
      const nextMonth = {
        from: new Date(2026, 7, 1),
        to: new Date(2026, 7, 31),
      }
      const future = resolveDateRangePresetMonth(nextMonth, {
        numberOfMonths: 2,
        today,
      })
      expect(future?.getFullYear()).toBe(2026)
      expect(future?.getMonth()).toBe(7)

      // Partial half-range aligns to startOfMonth(from)
      const halfRange = { from: new Date(2026, 8, 12), to: undefined }
      const half = resolveDateRangePresetMonth(halfRange, {
        numberOfMonths: 2,
        today,
      })
      expect(half?.getFullYear()).toBe(2026)
      expect(half?.getMonth()).toBe(8)

      expect(resolveDateRangePresetMonth(undefined)).toBeUndefined()
    })
  })

  describe("Date and DateRange timestamp comparators", () => {
    it("compares Date and DateRange values by timestamp", () => {
      const a1 = new Date("2026-07-15T00:00:00.000Z")
      const a2 = new Date("2026-07-15T00:00:00.000Z")
      const b = new Date("2026-07-16T00:00:00.000Z")

      expect(areDatesEqual(a1, a2)).toBe(true)
      expect(areDatesEqual(a1, b)).toBe(false)
      expect(areDatesEqual(undefined, undefined)).toBe(true)
      expect(areDatesEqual(a1, undefined)).toBe(false)

      expect(
        areDateRangesEqual({ from: a1, to: b }, { from: a2, to: new Date(b) }),
      ).toBe(true)
      expect(
        areDateRangesEqual({ from: a1, to: undefined }, { from: a1, to: b }),
      ).toBe(false)
    })
  })

  describe("cached Intl.DateTimeFormat formatting", () => {
    it("caches Intl.DateTimeFormat instances keyed by locale and IANA timeZone", () => {
      const f1 = getCachedDateTimeFormat("en-US", "UTC")
      const f2 = getCachedDateTimeFormat("en-US", "UTC")
      const f3 = getCachedDateTimeFormat("fr-FR", "UTC")
      const f4 = getCachedDateTimeFormat("en-US", "Asia/Tokyo")

      expect(f1).toBe(f2)
      expect(f1).not.toBe(f3)
      expect(f1).not.toBe(f4)
    })

    it("formats single dates and date ranges honoring locale and IANA timeZone", () => {
      // 2026-07-15T23:30:00Z -> July 16 in Asia/Tokyo, July 15 in America/New_York
      const instant = new Date("2026-07-15T23:30:00.000Z")
      const expectedTokyo = new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeZone: "Asia/Tokyo",
      }).format(instant)
      const expectedNY = new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeZone: "America/New_York",
      }).format(instant)
      const expectedFr = new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(instant)

      expect(
        formatDateValue(instant, { locale: "en-US", timeZone: "Asia/Tokyo" }),
      ).toBe(expectedTokyo)
      expect(
        formatDateValue(instant, {
          locale: { code: "en-US" },
          timeZone: "America/New_York",
        }),
      ).toBe(expectedNY)
      expect(expectedTokyo).not.toBe(expectedNY)
      expect(
        formatDateValue(instant, {
          locale: { code: "fr-FR" },
          timeZone: "UTC",
        }),
      ).toBe(expectedFr)

      const start = new Date("2026-07-10T12:00:00.000Z")
      const end = new Date("2026-07-15T12:00:00.000Z")
      const expectedRange = new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).formatRange(start, end)
      const expectedFrRange = new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).formatRange(start, end)

      expect(
        formatDateRangeValue(
          { from: start, to: end },
          { locale: "en-US", timeZone: "UTC" },
        ),
      ).toBe(expectedRange)
      expect(
        formatDateRangeValue(
          { from: start, to: end },
          { locale: { code: "fr-FR" }, timeZone: "UTC" },
        ),
      ).toBe(expectedFrRange)
      expect(
        formatDateRangeValue(
          { from: start, to: undefined },
          { locale: "en-US", timeZone: "UTC" },
        ),
      ).toBe(
        new Intl.DateTimeFormat("en-US", {
          dateStyle: "medium",
          timeZone: "UTC",
        }).format(start),
      )
      expect(formatDateRangeValue({ from: undefined, to: undefined })).toBe("")
    })

    it("caches Intl.DateTimeFormat options via WeakMap and canonicalizes key order", () => {
      const sharedOptions: Intl.DateTimeFormatOptions = Object.freeze({
        dateStyle: "full",
      })
      const a = getCachedDateTimeFormat("en-US", "UTC", sharedOptions)
      const b = getCachedDateTimeFormat("en-US", "UTC", sharedOptions)
      expect(a).toBe(b)

      const c = getCachedDateTimeFormat("en-US", "UTC", {
        month: "short",
        year: "numeric",
      })
      const d = getCachedDateTimeFormat("en-US", "UTC", {
        year: "numeric",
        month: "short",
      })
      expect(c).toBe(d)
    })
  })

  describe("STABLE_CALENDAR_COMPONENTS", () => {
    it("omits dark:hover:text-foreground on StableCalendarDayButton and resolves dropdown chevron sizing cleanly", () => {
      const html = renderToString(
        createElement(DayPicker, {
          mode: "single",
          month: new Date(2026, 6, 1),
          selected: new Date(2026, 6, 15),
          captionLayout: "dropdown",
          startMonth: new Date(2025, 0, 1),
          endMonth: new Date(2027, 11, 1),
          components: STABLE_CALENDAR_COMPONENTS,
        }),
      )

      expect(html).not.toContain("dark:hover:text-foreground")
      expect(html).toContain('data-selected-single="true"')
      expect(html).toContain("size-3.5")
      expect(html).not.toContain('width="18"')
    })
  })

  describe("DatePickerCalendarBaseProps type contract", () => {
    it("omits defaultMonth from calendar props while preserving root defaultMonth ownership", () => {
      expectTypeOf<"defaultMonth">().not.toExtend<
        keyof DatePickerCalendarBaseProps
      >()
      expectTypeOf<"defaultMonth">().not.toExtend<
        keyof AdaptiveDatePickerCalendarProps
      >()
      expectTypeOf<"defaultMonth">().not.toExtend<
        keyof AdaptiveDateRangePickerCalendarProps
      >()

      expectTypeOf<"defaultMonth">().toExtend<keyof AdaptiveDatePickerProps>()
      expectTypeOf<"defaultMonth">().toExtend<
        keyof AdaptiveDateRangePickerProps
      >()

      const invalidBaseProps: DatePickerCalendarBaseProps = {
        // @ts-expect-error defaultMonth is owned solely by the picker root
        defaultMonth: new Date(2026, 6, 1),
      }
      const invalidSingleProps: AdaptiveDatePickerCalendarProps = {
        // @ts-expect-error defaultMonth is owned solely by AdaptiveDatePicker root
        defaultMonth: new Date(2026, 6, 1),
      }
      const invalidRangeProps: AdaptiveDateRangePickerCalendarProps = {
        // @ts-expect-error defaultMonth is owned solely by AdaptiveDateRangePicker root
        defaultMonth: new Date(2026, 6, 1),
      }

      expect(invalidBaseProps).toBeDefined()
      expect(invalidSingleProps).toBeDefined()
      expect(invalidRangeProps).toBeDefined()
    })

    it("supports layout='bottom' on both date picker Presets props and removes dead resolveDatePickerPresetsLayout", () => {
      expectTypeOf<"bottom">().toExtend<
        NonNullable<AdaptiveDatePickerPresetsProps["layout"]>
      >()
      expectTypeOf<"bottom">().toExtend<
        NonNullable<AdaptiveDateRangePickerPresetsProps["layout"]>
      >()
      expect("resolveDatePickerPresetsLayout" in datePickerHelpers).toBe(false)
    })
  })

  describe("unpinned today civil-day refresh", () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it("computes exact delay to next civil midnight across time zones, leap years, and DST transitions", async () => {
      const baseMod = await import("@/components/ui/date-picker-base")

      // Ordinary UTC day: 30s before midnight
      expect(
        baseMod.computeMsUntilNextCivilMidnight(
          Date.parse("2026-06-15T23:59:30.000Z"),
          "UTC",
        ),
      ).toBe(30_000)

      // Asia/Tokyo (+09:00): 2026-06-15T14:59:00Z is 23:59 JST -> 60s until June 16 00:00 JST
      expect(
        baseMod.computeMsUntilNextCivilMidnight(
          Date.parse("2026-06-15T14:59:00.000Z"),
          "Asia/Tokyo",
        ),
      ).toBe(60_000)

      // Leap year rollover: 2024-02-28 23:00Z -> 1h to Feb 29, 2024-02-29 23:00Z -> 1h to Mar 1
      expect(
        baseMod.computeMsUntilNextCivilMidnight(
          Date.parse("2024-02-28T23:00:00.000Z"),
          "UTC",
        ),
      ).toBe(3_600_000)
      expect(
        baseMod.computeMsUntilNextCivilMidnight(
          Date.parse("2024-02-29T23:00:00.000Z"),
          "UTC",
        ),
      ).toBe(3_600_000)

      // Year rollover: 2026-12-31 23:30Z -> 30m to 2027-01-01
      expect(
        baseMod.computeMsUntilNextCivilMidnight(
          Date.parse("2026-12-31T23:30:00.000Z"),
          "UTC",
        ),
      ).toBe(1_800_000)

      // DST spring-forward 23h day in America/New_York (2026-03-08 00:00 EST -> 2026-03-09 00:00 EDT)
      expect(
        baseMod.computeMsUntilNextCivilMidnight(
          Date.parse("2026-03-08T05:00:00.000Z"),
          "America/New_York",
        ),
      ).toBe(23 * 3_600_000)

      // DST fall-back 25h day in America/New_York (2026-11-01 00:00 EDT -> 2026-11-02 00:00 EST)
      expect(
        baseMod.computeMsUntilNextCivilMidnight(
          Date.parse("2026-11-01T04:00:00.000Z"),
          "America/New_York",
        ),
      ).toBe(25 * 3_600_000)

      // Midnight spring-forward gap in America/Havana (2026-03-07 23:00 CST -> 1h to 2026-03-08 01:00 CDT)
      expect(
        baseMod.computeMsUntilNextCivilMidnight(
          Date.parse("2026-03-08T04:00:00.000Z"),
          "America/Havana",
        ),
      ).toBe(3_600_000)
    })

    it("refreshes CivilTodayStore only when civil day advances and fires on midnight and visibilitychange with clean teardown", async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-06-15T14:59:30.000Z")) // 2026-06-15 23:59:30 Asia/Tokyo

      const baseMod = await import("@/components/ui/date-picker-base")
      const store = baseMod.createCivilTodayStore("Asia/Tokyo")
      const listener = vi.fn()
      const unsubscribeStore = store.subscribe(listener)

      const initialSnapshot = store.getSnapshot()
      expect(initialSnapshot.getFullYear()).toBe(2026)
      expect(initialSnapshot.getMonth()).toBe(5)
      expect(initialSnapshot.getDate()).toBe(15)

      // Refresh within the same civil day keeps snapshot identity and notifies zero listeners
      store.refresh()
      expect(store.getSnapshot()).toBe(initialSnapshot)
      expect(listener).not.toHaveBeenCalled()

      // Fake Document supporting visibilitychange
      let visibilityState: DocumentVisibilityState = "visible"
      const visibilityListeners = new Set<() => void>()
      const fakeDoc = {
        get visibilityState() {
          return visibilityState
        },
        addEventListener: (_type: "visibilitychange", fn: () => void) => {
          visibilityListeners.add(fn)
        },
        removeEventListener: (_type: "visibilitychange", fn: () => void) => {
          visibilityListeners.delete(fn)
        },
      }

      const stopRefresh = baseMod.subscribeCivilDayRefresh(
        "Asia/Tokyo",
        store.refresh,
        fakeDoc,
      )

      // 1ms before Tokyo midnight: still June 15
      vi.advanceTimersByTime(29_999)
      expect(store.getSnapshot()).toBe(initialSnapshot)
      expect(listener).not.toHaveBeenCalled()

      // At exact Tokyo midnight: advances to June 16 and notifies listener
      vi.advanceTimersByTime(1)
      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getSnapshot().getDate()).toBe(16)

      // Reschedules across a second full day automatically -> June 17
      vi.advanceTimersByTime(86_400_000)
      expect(listener).toHaveBeenCalledTimes(2)
      expect(store.getSnapshot().getDate()).toBe(17)

      // Clock jumps across midnight while tab was hidden; visibilitychange -> visible refreshes immediately
      vi.setSystemTime(new Date("2026-06-18T12:00:00.000Z")) // June 18 21:00 JST
      visibilityState = "hidden"
      for (const fn of visibilityListeners) {
        fn()
      }
      expect(store.getSnapshot().getDate()).toBe(17)

      visibilityState = "visible"
      for (const fn of visibilityListeners) {
        fn()
      }
      expect(listener).toHaveBeenCalledTimes(3)
      expect(store.getSnapshot().getDate()).toBe(18)

      // Cleanup removes timers and visibilitychange listener
      stopRefresh()
      expect(visibilityListeners.size).toBe(0)
      vi.advanceTimersByTime(86_400_000)
      expect(listener).toHaveBeenCalledTimes(3)

      unsubscribeStore()
    })
  })
})
