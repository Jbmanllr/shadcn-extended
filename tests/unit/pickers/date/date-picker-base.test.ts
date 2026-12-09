import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { DayPicker } from "react-day-picker"
import { describe, expect, expectTypeOf, it } from "vitest"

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
  SysthemeDatePickerCalendarProps,
  SysthemeDatePickerPresetsProps,
  SysthemeDatePickerProps,
} from "@/components/ui/systheme-date-picker"
import type {
  SysthemeDateRangePickerCalendarProps,
  SysthemeDateRangePickerPresetsProps,
  SysthemeDateRangePickerProps,
} from "@/components/ui/systheme-date-range-picker"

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
        keyof SysthemeDatePickerCalendarProps
      >()
      expectTypeOf<"defaultMonth">().not.toExtend<
        keyof SysthemeDateRangePickerCalendarProps
      >()

      expectTypeOf<"defaultMonth">().toExtend<keyof SysthemeDatePickerProps>()
      expectTypeOf<"defaultMonth">().toExtend<
        keyof SysthemeDateRangePickerProps
      >()

      const invalidBaseProps: DatePickerCalendarBaseProps = {
        // @ts-expect-error defaultMonth is owned solely by the picker root
        defaultMonth: new Date(2026, 6, 1),
      }
      const invalidSingleProps: SysthemeDatePickerCalendarProps = {
        // @ts-expect-error defaultMonth is owned solely by SysthemeDatePicker root
        defaultMonth: new Date(2026, 6, 1),
      }
      const invalidRangeProps: SysthemeDateRangePickerCalendarProps = {
        // @ts-expect-error defaultMonth is owned solely by SysthemeDateRangePicker root
        defaultMonth: new Date(2026, 6, 1),
      }

      expect(invalidBaseProps).toBeDefined()
      expect(invalidSingleProps).toBeDefined()
      expect(invalidRangeProps).toBeDefined()
    })

    it("supports layout='bottom' on both date picker Presets props and removes dead resolveDatePickerPresetsLayout", () => {
      expectTypeOf<"bottom">().toExtend<
        NonNullable<SysthemeDatePickerPresetsProps["layout"]>
      >()
      expectTypeOf<"bottom">().toExtend<
        NonNullable<SysthemeDateRangePickerPresetsProps["layout"]>
      >()
      expect("resolveDatePickerPresetsLayout" in datePickerHelpers).toBe(false)
    })
  })
})
