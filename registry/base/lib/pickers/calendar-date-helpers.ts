import { startOfDay } from "date-fns/startOfDay"
import { startOfMonth } from "date-fns/startOfMonth"
import { TZDate, type Locale } from "react-day-picker"

import { isValidDate, normalizeTimeZone } from "@/lib/datetime-helpers"

export const FULL_DATE_FORMAT_OPTIONS: Intl.DateTimeFormatOptions =
  Object.freeze({
    dateStyle: "full",
  })

export const MAX_FORMATTER_CACHE_SIZE = 64

export interface DatePickerFormatOptions {
  readonly locale?: string | Partial<Locale> | undefined
  readonly timeZone?: string | undefined
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined
}

const DATE_TIME_FORMAT_CACHE = new Map<string, Intl.DateTimeFormat>()
const FORMAT_OPTIONS_KEY_CACHE = new WeakMap<
  Intl.DateTimeFormatOptions,
  {
    readonly keys: readonly string[]
    readonly values: readonly unknown[]
    readonly serialized: string
  }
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
  const currentKeys = Object.keys(options)
  const record = options as Record<string, unknown>
  const cached = FORMAT_OPTIONS_KEY_CACHE.get(options)
  if (cached !== undefined && cached.keys.length === currentKeys.length) {
    let matches = true
    for (let i = 0; i < currentKeys.length; i += 1) {
      const key = currentKeys[i]!
      if (cached.keys[i] !== key || !Object.is(cached.values[i], record[key])) {
        matches = false
        break
      }
    }
    if (matches) {
      return cached.serialized
    }
  }
  const currentValues = currentKeys.map((key) => record[key])
  const entries = currentKeys
    .map((key, index) => [key, currentValues[index]] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const parts: string[] = []
  for (const [key, value] of entries) {
    if (value !== undefined) {
      parts.push(`${key}=${String(value)}`)
    }
  }
  const serialized = parts.join("&")
  FORMAT_OPTIONS_KEY_CACHE.set(options, {
    keys: currentKeys,
    values: currentValues,
    serialized,
  })
  return serialized
}

/**
 * Returns a cached `Intl.DateTimeFormat` instance keyed by locale, normalized
 * IANA/ISO `timeZone`, and canonicalized format options (bounded to
 * `MAX_FORMATTER_CACHE_SIZE = 64`). Invalid time zones fall back safely to the
 * host time zone via `normalizeTimeZone`.
 */
export function getCachedDateTimeFormat(
  locale?: string | Partial<Locale>,
  timeZone?: string,
  formatOptions?: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const localeCode = normalizeLocaleCode(locale)
  const resolvedTimeZone =
    formatOptions?.timeZone !== undefined
      ? normalizeTimeZone(formatOptions.timeZone)
      : normalizeTimeZone(timeZone)
  const optionsSuffix = serializeFormatOptions(formatOptions)
  const cacheKey = optionsSuffix
    ? `${localeCode ?? ""}|${resolvedTimeZone ?? ""}|${optionsSuffix}`
    : `${localeCode ?? ""}|${resolvedTimeZone ?? ""}`

  const cached = DATE_TIME_FORMAT_CACHE.get(cacheKey)
  if (cached !== undefined) {
    return cached
  }

  let resolvedOptions: Intl.DateTimeFormatOptions
  if (formatOptions !== undefined) {
    if (formatOptions.timeZone !== undefined) {
      if (resolvedTimeZone !== undefined) {
        resolvedOptions =
          resolvedTimeZone === formatOptions.timeZone
            ? formatOptions
            : { ...formatOptions, timeZone: resolvedTimeZone }
      } else {
        const { timeZone: _invalidTimeZone, ...rest } = formatOptions
        resolvedOptions = rest
      }
    } else if (resolvedTimeZone !== undefined) {
      resolvedOptions = { ...formatOptions, timeZone: resolvedTimeZone }
    } else {
      resolvedOptions = formatOptions
    }
  } else {
    resolvedOptions =
      resolvedTimeZone !== undefined
        ? { dateStyle: "medium", timeZone: resolvedTimeZone }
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

/**
 * Formats a `Date` using cached `Intl.DateTimeFormat`. Returns `""` for invalid
 * `Date` instances instead of throwing `RangeError`.
 */
export function formatDateValue(
  date: Date,
  options?: DatePickerFormatOptions,
): string {
  if (!isValidDate(date)) {
    return ""
  }
  const formatter = getCachedDateTimeFormat(
    options?.locale,
    options?.timeZone,
    options?.formatOptions,
  )
  return formatter.format(date)
}

/**
 * Resolves start-of-day for "today" (or an explicit valid reference instant) in
 * the normalized `timeZone`, preserving `TZDate` so downstream `date-fns/*`
 * operations stay anchored in that zone without throwing on invalid inputs.
 */
export function getTodayInTimeZone(
  timeZone?: string,
  referenceDate?: Date,
): Date {
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const validReference = isValidDate(referenceDate) ? referenceDate : undefined

  if (resolvedTimeZone !== undefined) {
    const zoned =
      validReference !== undefined
        ? new TZDate(validReference.getTime(), resolvedTimeZone)
        : TZDate.tz(resolvedTimeZone)
    return startOfDay(zoned)
  }

  return startOfDay(
    validReference !== undefined
      ? new Date(validReference.getTime())
      : new Date(),
  )
}

/**
 * Re-zones a valid `Date` instant into the normalized `timeZone` before
 * computing `startOfMonth`, preventing host-timezone month drift. Returns
 * `undefined` for invalid `Date` inputs.
 */
export function startOfMonthInTimeZone(
  date: Date | undefined,
  timeZone?: string,
): Date | undefined {
  if (!isValidDate(date)) {
    return undefined
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  return startOfMonth(
    resolvedTimeZone !== undefined
      ? new TZDate(date.getTime(), resolvedTimeZone)
      : new Date(date.getTime()),
  )
}
