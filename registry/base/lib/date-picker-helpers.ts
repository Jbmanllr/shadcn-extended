import { isSameMonth } from "date-fns/isSameMonth"
import { startOfMonth } from "date-fns/startOfMonth"
import { subMonths } from "date-fns/subMonths"
import { TZDate, type DateRange } from "react-day-picker"

import {
  getCachedDateTimeFormat,
  startOfMonthInTimeZone,
  type DatePickerFormatOptions,
} from "@/lib/calendar-date-helpers"
import { isValidDate, normalizeTimeZone } from "@/lib/datetime-helpers"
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
 * same-month ranges align to `[M - 1, M]` via `subMonths(startOfMonth(to), 1)`
 * so recent history fills the left pane rather than exposing an empty future
 * month on the right.
 */
export function resolveDateRangePresetMonth(
  range: DateRange | undefined,
  options?: ResolveDateRangePresetMonthOptions,
): Date | undefined {
  if (!isValidDate(range?.from)) {
    return undefined
  }

  const resolvedTimeZone = normalizeTimeZone(options?.timeZone)
  const zonedFrom =
    resolvedTimeZone !== undefined
      ? new TZDate(range.from.getTime(), resolvedTimeZone)
      : new Date(range.from.getTime())

  const numberOfMonths = options?.numberOfMonths ?? 1
  if (isValidDate(range.to) && numberOfMonths >= 2) {
    const zonedTo =
      resolvedTimeZone !== undefined
        ? new TZDate(range.to.getTime(), resolvedTimeZone)
        : new Date(range.to.getTime())
    if (isSameMonth(zonedFrom, zonedTo)) {
      const validToday = isValidDate(options?.today)
        ? options.today
        : new Date()
      const zonedToday =
        resolvedTimeZone !== undefined
          ? new TZDate(validToday.getTime(), resolvedTimeZone)
          : new Date(validToday.getTime())
      const targetMonthStart = startOfMonth(zonedTo)
      const todayMonthStart = startOfMonth(zonedToday)
      if (targetMonthStart.getTime() <= todayMonthStart.getTime()) {
        return subMonths(targetMonthStart, 1)
      }
    }
  }

  return startOfMonth(zonedFrom)
}

export function formatDateRangeValue(
  range: DateRange,
  options?: DatePickerFormatOptions,
): string {
  if (!isValidDate(range.from)) {
    return ""
  }
  const formatter = getCachedDateTimeFormat(
    options?.locale,
    options?.timeZone,
    options?.formatOptions,
  )
  if (!isValidDate(range.to)) {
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
