import { TZDate, type Locale } from "react-day-picker"

import {
  getWallDateTimeParts,
  isValidDate,
  normalizeTimeZone,
  resolveWallDateTime,
} from "@/lib/datetime-helpers"

declare const process: {
  readonly env: {
    readonly NODE_ENV?: string
  }
}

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

const DEFAULT_DATE_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = Object.freeze({
  dateStyle: "medium",
})

const MAX_WARNED_LOCALES = 256
const warnedInvalidLocales = new Set<string>()

const DATE_TIME_FORMAT_CACHE = new Map<string, Intl.DateTimeFormat>()
const FORMAT_OPTIONS_KEY_CACHE = new WeakMap<
  Intl.DateTimeFormatOptions,
  {
    readonly keys: readonly string[]
    readonly values: readonly unknown[]
    readonly serialized: string
  }
>()

// Must read `process.env.NODE_ENV` directly (not behind `typeof process`) so
// production bundlers statically fold it to `false` without a `process` polyfill.
function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

function warnDevOnce(key: string, message: string): void {
  if (!isDevEnvironment() || warnedInvalidLocales.has(key)) {
    return
  }
  if (warnedInvalidLocales.size >= MAX_WARNED_LOCALES) {
    const oldestKey = warnedInvalidLocales.keys().next().value
    if (oldestKey !== undefined) {
      warnedInvalidLocales.delete(oldestKey)
    }
  }
  warnedInvalidLocales.add(key)
  console.warn(message)
}

function normalizeLocaleCode(
  locale: string | Partial<Locale> | undefined,
): string | undefined {
  const raw = typeof locale === "string" ? locale : locale?.code
  if (typeof raw !== "string" || raw.length === 0) {
    return undefined
  }
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    warnDevOnce(
      `invalid-locale:${raw}`,
      `[shadcn-extended] Invalid locale ${JSON.stringify(raw)}; falling back to host locale.`,
    )
    return undefined
  }
  return trimmed
}

function serializeFormatOptions(options: Intl.DateTimeFormatOptions): string {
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

function createSafeDateTimeFormat(
  localeCode: string | undefined,
  resolvedTimeZone: string | undefined,
  resolvedOptions: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  let safeLocale = localeCode
  if (safeLocale !== undefined) {
    try {
      Intl.getCanonicalLocales(safeLocale)
    } catch {
      warnDevOnce(
        `invalid-locale:${safeLocale}`,
        `[shadcn-extended] Invalid locale "${safeLocale}"; falling back to host locale.`,
      )
      safeLocale = undefined
    }
  }

  try {
    return new Intl.DateTimeFormat(safeLocale, resolvedOptions)
  } catch {
    if (safeLocale !== undefined) {
      try {
        const hostLocaleFormatter = new Intl.DateTimeFormat(
          undefined,
          resolvedOptions,
        )
        warnDevOnce(
          `invalid-locale:${safeLocale}`,
          `[shadcn-extended] Invalid locale "${safeLocale}"; falling back to host locale.`,
        )
        return hostLocaleFormatter
      } catch {
        // Fall through to safe default options below.
      }
    }

    const fallbackOptions: Intl.DateTimeFormatOptions =
      resolvedTimeZone !== undefined
        ? { dateStyle: "medium", timeZone: resolvedTimeZone }
        : DEFAULT_DATE_FORMAT_OPTIONS
    try {
      return new Intl.DateTimeFormat(safeLocale, fallbackOptions)
    } catch {
      if (safeLocale !== undefined) {
        warnDevOnce(
          `invalid-locale:${safeLocale}`,
          `[shadcn-extended] Invalid locale "${safeLocale}"; falling back to host locale.`,
        )
      }
      return new Intl.DateTimeFormat(undefined, fallbackOptions)
    }
  }
}

/**
 * Returns a cached `Intl.DateTimeFormat` instance keyed by locale, normalized
 * IANA/ISO `timeZone`, and canonicalized format options (bounded to
 * `MAX_FORMATTER_CACHE_SIZE = 64`). Invalid locales, time zones, and option
 * combinations fall back safely without throwing `RangeError`.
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
  const normalizedOptions =
    formatOptions !== undefined ? formatOptions : DEFAULT_DATE_FORMAT_OPTIONS
  const optionsSuffix = serializeFormatOptions(normalizedOptions)
  const cacheKey = `${localeCode ?? ""}|${resolvedTimeZone ?? ""}|${optionsSuffix}`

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
        : DEFAULT_DATE_FORMAT_OPTIONS
  }

  const formatter = createSafeDateTimeFormat(
    localeCode,
    resolvedTimeZone,
    resolvedOptions,
  )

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

function resolveMidnightInTimeZone(
  year: number,
  month: number,
  day: number,
  resolvedTimeZone: string | undefined,
): Date {
  const resolved = resolveWallDateTime(
    {
      year,
      month,
      day,
      hour: 0,
      minute: 0,
      second: 0,
      millisecond: 0,
    },
    { timeZone: resolvedTimeZone, disambiguation: "compatible" },
  )
  if (resolved.epochMs !== undefined) {
    return resolvedTimeZone !== undefined
      ? new TZDate(resolved.epochMs, resolvedTimeZone)
      : new Date(resolved.epochMs)
  }
  return new Date(year, month - 1, day)
}

/**
 * Resolves start-of-day for "today" (or an explicit valid reference instant) in
 * the normalized `timeZone` using pure wall-clock arithmetic from
 * `DateTimeHelpers`, returning a `TZDate` when a normalized `timeZone` is
 * active and a `Date` when omitted without host-TZ DST leakage.
 */
export function getTodayInTimeZone(
  timeZone?: string,
  referenceDate?: Date,
): Date {
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const validReference = isValidDate(referenceDate) ? referenceDate : new Date()
  const parts = getWallDateTimeParts(validReference, resolvedTimeZone)
  if (parts !== undefined) {
    return resolveMidnightInTimeZone(
      parts.year,
      parts.month,
      parts.day,
      resolvedTimeZone,
    )
  }
  return new Date(
    validReference.getFullYear(),
    validReference.getMonth(),
    validReference.getDate(),
  )
}

/**
 * Resolves start-of-month for a valid `Date` instant in the normalized
 * `timeZone` using pure wall-clock arithmetic from `DateTimeHelpers`,
 * preventing host-timezone month and DST drift. Returns `undefined` for invalid
 * `Date` inputs.
 */
export function startOfMonthInTimeZone(
  date: Date | undefined,
  timeZone?: string,
): Date | undefined {
  if (!isValidDate(date)) {
    return undefined
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const parts = getWallDateTimeParts(date, resolvedTimeZone)
  if (parts === undefined) {
    return undefined
  }
  return resolveMidnightInTimeZone(parts.year, parts.month, 1, resolvedTimeZone)
}
