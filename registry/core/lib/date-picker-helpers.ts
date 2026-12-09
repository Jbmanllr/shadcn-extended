import type { DateRange } from "react-day-picker"

import {
  getCachedDateTimeFormat,
  normalizeValidDate,
  resolveCivilDateInTimeZone,
  startOfMonthInTimeZone,
  type DatePickerFormatOptions,
} from "@/lib/calendar-date-helpers"
import { getWallDateTimeParts, normalizeTimeZone } from "@systheme/time/dst"

export type DatePickerSurface = "popover" | "drawer" | "sheet"

export type DatePickerMode = "single" | "range"

export interface DatePickerModeValueMap {
  readonly single: Date | undefined
  readonly range: DateRange | undefined
}

export type ResponsiveNumberOfMonths =
  number | Partial<Record<DatePickerSurface, number>>

export const SINGLE_DATE_DEFAULT_MONTHS = 1

export const DATE_RANGE_DEFAULT_MONTHS: Readonly<
  Record<DatePickerSurface, number>
> = Object.freeze({
  popover: 2,
  drawer: 1,
  sheet: 1,
})

function clampMonths(value: number): number {
  if (!Number.isFinite(value) || value < 1) {
    return 1
  }
  return Math.floor(value)
}

export function resolveNumberOfMonths(
  numberOfMonths: ResponsiveNumberOfMonths | undefined,
  surface: DatePickerSurface,
  defaults:
    | number
    | Readonly<Record<DatePickerSurface, number>> = SINGLE_DATE_DEFAULT_MONTHS,
): number {
  const fallback = typeof defaults === "number" ? defaults : defaults[surface]

  if (numberOfMonths === undefined) {
    return clampMonths(fallback)
  }
  if (typeof numberOfMonths === "number") {
    return clampMonths(numberOfMonths)
  }
  return clampMonths(numberOfMonths[surface] ?? fallback)
}

export interface ResolveDatePresetMonthOptions {
  readonly timeZone?: string | undefined
}

export function resolveDatePresetMonth(
  value: Date | undefined,
  options?: ResolveDatePresetMonthOptions,
): Date | undefined {
  return startOfMonthInTimeZone(value, options?.timeZone)
}

export interface ResolveDateRangePresetMonthOptions {
  readonly numberOfMonths?: number | undefined
  readonly today?: Date | undefined
  readonly timeZone?: string | undefined
}

/**
 * Computes the calendar month window to display when a date-range preset is
 * applied. On multi-month layouts (`numberOfMonths >= 2`), retroactive
 * same-month ranges align to `[M - 1, M]` via pure civil year-month arithmetic
 * so recent history fills the left pane rather than exposing an empty future
 * month on the right, without host-TZ DST leakage.
 */
export function resolveDateRangePresetMonth(
  range: DateRange | undefined,
  options?: ResolveDateRangePresetMonthOptions,
): Date | undefined {
  const validFrom = normalizeValidDate(range?.from)
  if (validFrom === undefined) {
    return undefined
  }

  const resolvedTimeZone = normalizeTimeZone(options?.timeZone)
  const fromParts = getWallDateTimeParts(validFrom, resolvedTimeZone)
  if (fromParts === undefined) {
    return undefined
  }

  const numberOfMonths = options?.numberOfMonths ?? 1
  const validTo = normalizeValidDate(range?.to)
  if (validTo !== undefined && numberOfMonths >= 2) {
    const toParts = getWallDateTimeParts(validTo, resolvedTimeZone)
    if (
      toParts !== undefined &&
      fromParts.year === toParts.year &&
      fromParts.month === toParts.month
    ) {
      const validToday = normalizeValidDate(options?.today) ?? new Date()
      const todayParts = getWallDateTimeParts(validToday, resolvedTimeZone)
      if (
        todayParts !== undefined &&
        (toParts.year < todayParts.year ||
          (toParts.year === todayParts.year &&
            (toParts.month < todayParts.month ||
              (toParts.month === todayParts.month &&
                toParts.day <= todayParts.day))))
      ) {
        const prevYear = toParts.month === 1 ? toParts.year - 1 : toParts.year
        const prevMonth = toParts.month === 1 ? 12 : toParts.month - 1
        return resolveCivilDateInTimeZone(
          prevYear,
          prevMonth,
          1,
          resolvedTimeZone,
        )
      }
    }
  }

  return resolveCivilDateInTimeZone(
    fromParts.year,
    fromParts.month,
    1,
    resolvedTimeZone,
  )
}

export function formatDateRangeValue(
  range: DateRange,
  options?: DatePickerFormatOptions,
): string {
  const validFrom = normalizeValidDate(range.from)
  if (validFrom === undefined) {
    return ""
  }
  const formatter = getCachedDateTimeFormat(
    options?.locale,
    options?.timeZone,
    options?.formatOptions,
  )
  const validTo = normalizeValidDate(range.to)
  if (validTo === undefined) {
    return formatter.format(validFrom)
  }
  return formatter.formatRange(validFrom, validTo)
}

export type DatePickerFormValueFormat =
  | "iso-date"
  | "iso-utc"
  | ((
      value: Date,
      context: { readonly timeZone: string | undefined },
    ) => string)

function pad2(n: number): string {
  return n < 10 ? `0${String(n)}` : String(n)
}

function pad4(n: number): string {
  if (n < 0) {
    return `-${String(Math.abs(n)).padStart(4, "0")}`
  }
  return String(n).padStart(4, "0")
}

/**
 * Serializes a single civil `Date` for native HTML `<form>` submission.
 * Defaults to `"iso-date"` (`YYYY-MM-DD`) evaluated in the active IANA
 * `timeZone` (or host local calendar when omitted) so civil dates never drift
 * to the UTC calendar day.
 */
export function formatDateFormValue(
  value: Date | undefined,
  format: DatePickerFormValueFormat = "iso-date",
  timeZone?: string | undefined,
): string {
  const validDate = normalizeValidDate(value)
  if (validDate === undefined) {
    return ""
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  if (typeof format === "function") {
    return format(validDate, { timeZone: resolvedTimeZone })
  }
  if (format === "iso-utc") {
    return Date.prototype.toISOString.call(validDate)
  }
  const parts = getWallDateTimeParts(validDate, resolvedTimeZone)
  if (parts === undefined) {
    return ""
  }
  return `${pad4(parts.year)}-${pad2(parts.month)}-${pad2(parts.day)}`
}

export function isPresetResolver<TValue>(
  value: TValue | ((today: Date) => TValue),
): value is (today: Date) => TValue {
  return typeof value === "function"
}
