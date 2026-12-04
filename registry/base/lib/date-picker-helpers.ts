import { isSameMonth } from "date-fns/isSameMonth"
import { startOfDay } from "date-fns/startOfDay"
import { startOfMonth } from "date-fns/startOfMonth"
import { subMonths } from "date-fns/subMonths"
import { TZDate, type DateRange, type Locale } from "react-day-picker"

import type { EdgeDirection } from "@/lib/responsive-engine"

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

export const FULL_DATE_FORMAT_OPTIONS: Intl.DateTimeFormatOptions =
  Object.freeze({
    dateStyle: "full",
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

/**
 * Resolves start-of-day for "today" (or an explicit reference instant) in the
 * requested IANA `timeZone`, preserving `TZDate` so downstream `date-fns/*`
 * operations stay anchored in that zone.
 */
export function getTodayInTimeZone(
  timeZone?: string,
  referenceDate?: Date,
): Date {
  if (timeZone) {
    const zoned =
      referenceDate !== undefined
        ? new TZDate(referenceDate, timeZone)
        : TZDate.tz(timeZone)
    return startOfDay(zoned)
  }
  return startOfDay(
    referenceDate !== undefined
      ? new Date(referenceDate.getTime())
      : new Date(),
  )
}

export function resolveDatePresetMonth(
  value: Date | undefined,
): Date | undefined {
  if (value === undefined) {
    return undefined
  }
  return startOfMonth(value)
}

export interface ResolveDateRangePresetMonthOptions {
  readonly numberOfMonths?: number | undefined
  readonly today?: Date | undefined
}

/**
 * Computes the calendar month window to display when a date-range preset is
 * applied. On multi-month layouts (`numberOfMonths >= 2`), retroactive
 * same-month ranges align to `[M - 1, M]` via `subMonths(startOfMonth(to), 1)`
 * so recent history fills the left pane rather than exposing an empty future
 * month on the right.
 */
export function resolveDateRangePresetMonth(
  range: DateRange | undefined,
  options?: ResolveDateRangePresetMonthOptions,
): Date | undefined {
  if (range?.from === undefined) {
    return undefined
  }

  const numberOfMonths = options?.numberOfMonths ?? 1
  if (
    range.to !== undefined &&
    numberOfMonths >= 2 &&
    isSameMonth(range.from, range.to)
  ) {
    const referenceToday = options?.today ?? new Date()
    const targetMonthStart = startOfMonth(range.to)
    const todayMonthStart = startOfMonth(referenceToday)
    if (targetMonthStart.getTime() <= todayMonthStart.getTime()) {
      return subMonths(targetMonthStart, 1)
    }
  }

  return startOfMonth(range.from)
}

const MAX_FORMATTER_CACHE_SIZE = 64
const DATE_TIME_FORMAT_CACHE = new Map<string, Intl.DateTimeFormat>()
const FORMAT_OPTIONS_KEY_CACHE = new WeakMap<
  Intl.DateTimeFormatOptions,
  string
>()

function normalizeLocaleCode(
  locale: string | Partial<Locale> | undefined,
): string | undefined {
  if (typeof locale === "string") {
    return locale.length > 0 ? locale : undefined
  }
  return locale?.code && locale.code.length > 0 ? locale.code : undefined
}

function serializeFormatOptions(
  options: Intl.DateTimeFormatOptions | undefined,
): string {
  if (options === undefined) {
    return ""
  }
  const cached = FORMAT_OPTIONS_KEY_CACHE.get(options)
  if (cached !== undefined) {
    return cached
  }
  const entries = Object.entries(options).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  )
  const parts: string[] = []
  for (const [key, value] of entries) {
    if (value !== undefined) {
      parts.push(`${key}=${String(value)}`)
    }
  }
  const serialized = parts.join("&")
  FORMAT_OPTIONS_KEY_CACHE.set(options, serialized)
  return serialized
}

export function getCachedDateTimeFormat(
  locale?: string | Partial<Locale>,
  timeZone?: string,
  formatOptions?: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const localeCode = normalizeLocaleCode(locale)
  const optionsSuffix = serializeFormatOptions(formatOptions)
  const cacheKey = optionsSuffix
    ? `${localeCode ?? ""}|${timeZone ?? ""}|${optionsSuffix}`
    : `${localeCode ?? ""}|${timeZone ?? ""}`

  const cached = DATE_TIME_FORMAT_CACHE.get(cacheKey)
  if (cached !== undefined) {
    return cached
  }

  let resolvedOptions: Intl.DateTimeFormatOptions
  if (formatOptions !== undefined) {
    resolvedOptions =
      timeZone !== undefined && formatOptions.timeZone === undefined
        ? { ...formatOptions, timeZone }
        : formatOptions
  } else {
    resolvedOptions =
      timeZone !== undefined
        ? { dateStyle: "medium", timeZone }
        : { dateStyle: "medium" }
  }

  const formatter = new Intl.DateTimeFormat(localeCode, resolvedOptions)

  if (DATE_TIME_FORMAT_CACHE.size >= MAX_FORMATTER_CACHE_SIZE) {
    const oldestKey = DATE_TIME_FORMAT_CACHE.keys().next().value
    if (oldestKey !== undefined) {
      DATE_TIME_FORMAT_CACHE.delete(oldestKey)
    }
  }
  DATE_TIME_FORMAT_CACHE.set(cacheKey, formatter)

  return formatter
}

export interface DatePickerFormatOptions {
  readonly locale?: string | Partial<Locale> | undefined
  readonly timeZone?: string | undefined
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined
}

export function formatDateValue(
  date: Date,
  options?: DatePickerFormatOptions,
): string {
  const formatter = getCachedDateTimeFormat(
    options?.locale,
    options?.timeZone,
    options?.formatOptions,
  )
  return formatter.format(date)
}

export function formatDateRangeValue(
  range: DateRange,
  options?: DatePickerFormatOptions,
): string {
  if (range.from === undefined) {
    return ""
  }
  const formatter = getCachedDateTimeFormat(
    options?.locale,
    options?.timeZone,
    options?.formatOptions,
  )
  if (range.to === undefined) {
    return formatter.format(range.from)
  }
  return formatter.formatRange(range.from, range.to)
}

export function isPresetResolver<TValue>(
  value: TValue | ((today: Date) => TValue),
): value is (today: Date) => TValue {
  return typeof value === "function"
}

export type DatePickerPresetsLayout = "auto" | "side" | "rail" | "wrap"
export type DatePickerResolvedPresetsLayout =
  "side" | "bottom" | "rail" | "wrap"
export type DatePickerPresetsPopoverPlacement = "side" | "bottom"

export function resolveDatePickerPresetsLayout(
  layout: DatePickerPresetsLayout,
  popoverPlacement: DatePickerPresetsPopoverPlacement,
  surface: DatePickerSurface,
  edge: EdgeDirection | undefined,
): DatePickerResolvedPresetsLayout {
  if (layout !== "auto") {
    return layout
  }
  if (surface === "popover") {
    return popoverPlacement === "bottom" ? "bottom" : "side"
  }
  if (
    surface === "drawer" &&
    (edge === undefined || edge === "bottom" || edge === "top")
  ) {
    return "rail"
  }
  return "wrap"
}
