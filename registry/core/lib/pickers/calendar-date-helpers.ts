import { TZDate, type Locale } from "react-day-picker"

import {
  getWallDateTimeParts,
  isValidDate,
  MAX_FORMATTER_CACHE_SIZE,
  normalizeTimeZone,
  resolveWallDateTime,
} from "@systheme/time/dst"
import { warnDevOnce } from "@/lib/runtime-primitives"

export const FULL_DATE_FORMAT_OPTIONS: Intl.DateTimeFormatOptions =
  Object.freeze({
    dateStyle: "full",
  })

export { MAX_FORMATTER_CACHE_SIZE }

/**
 * Validates same-realm and cross-realm `Date` instances (e.g. from same-origin
 * iframes or `node:vm` contexts) via `@systheme/time/dst`'s `isValidDate`
 * (checking both intrinsic `[[DateValue]]` and overridden `getTime()` within
 * ECMAScript `TimeClip` bounds). Returns the original same-realm `Date`
 * (preserving `TZDate` subclasses) or a local-realm `Date` wrapper for
 * cross-realm instances, and `undefined` for non-Date or invalid values.
 */
export function normalizeValidDate(value: unknown): Date | undefined {
  if (!isValidDate(value)) {
    return undefined
  }
  if (value instanceof Date) {
    return value
  }
  return new Date(Date.prototype.getTime.call(value))
}

interface CachedImplicitHostTimeZoneKey {
  readonly tzEnv: string | undefined
  readonly offsetSignature: string
  readonly cacheKey: string
}

const HOST_TZ_PROBE_HIST = new Date(Date.UTC(2018, 11, 1, 12, 0, 0))
const HOST_TZ_PROBE_JAN = new Date(Date.UTC(2026, 0, 1, 12, 0, 0))
const HOST_TZ_PROBE_MAR = new Date(Date.UTC(2026, 2, 20, 12, 0, 0))
const HOST_TZ_PROBE_JUL = new Date(Date.UTC(2026, 6, 1, 12, 0, 0))
const HOST_TZ_PROBE_OCT = new Date(Date.UTC(2026, 9, 28, 12, 0, 0))

let cachedImplicitHostTimeZoneKey: CachedImplicitHostTimeZoneKey | undefined

function readRuntimeHostTzEnv(): string | undefined {
  const runtimeProcess = (
    globalThis as {
      readonly process?: {
        readonly env?: Readonly<Record<string, string | undefined>>
      }
    }
  ).process
  if (
    runtimeProcess !== undefined &&
    typeof runtimeProcess.env === "object" &&
    runtimeProcess.env !== null
  ) {
    return runtimeProcess.env.TZ
  }
  return undefined
}

function readHostOffsetSignature(): string {
  return `${Date.prototype.getTimezoneOffset.call(HOST_TZ_PROBE_HIST)}|${Date.prototype.getTimezoneOffset.call(HOST_TZ_PROBE_JAN)}|${Date.prototype.getTimezoneOffset.call(HOST_TZ_PROBE_MAR)}|${Date.prototype.getTimezoneOffset.call(HOST_TZ_PROBE_JUL)}|${Date.prototype.getTimezoneOffset.call(HOST_TZ_PROBE_OCT)}`
}

function resolveImplicitHostTimeZoneKey(): string {
  const tzEnv = readRuntimeHostTzEnv()
  const offsetSignature = readHostOffsetSignature()
  if (
    cachedImplicitHostTimeZoneKey !== undefined &&
    cachedImplicitHostTimeZoneKey.tzEnv === tzEnv &&
    cachedImplicitHostTimeZoneKey.offsetSignature === offsetSignature
  ) {
    return cachedImplicitHostTimeZoneKey.cacheKey
  }
  let resolvedZone: string
  try {
    resolvedZone = new Intl.DateTimeFormat().resolvedOptions().timeZone ?? ""
  } catch {
    resolvedZone = ""
  }
  const cacheKey = `host:${tzEnv ?? ""}:${resolvedZone}:${offsetSignature}`
  cachedImplicitHostTimeZoneKey = {
    tzEnv,
    offsetSignature,
    cacheKey,
  }
  return cacheKey
}

function isPlainFormatOptions(options: Intl.DateTimeFormatOptions): boolean {
  const proto = Object.getPrototypeOf(options) as unknown
  return proto === Object.prototype || proto === null
}

function withInheritedTimeZoneOverride(
  formatOptions: Intl.DateTimeFormatOptions,
  timeZone: string | undefined,
): Intl.DateTimeFormatOptions {
  return Object.create(formatOptions, {
    timeZone: {
      value: timeZone,
      enumerable: true,
      configurable: true,
      writable: true,
    },
  }) as Intl.DateTimeFormatOptions
}

export interface DatePickerFormatOptions {
  readonly locale?: string | Partial<Locale> | undefined
  readonly timeZone?: string | undefined
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined
}

const DEFAULT_DATE_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = Object.freeze({
  dateStyle: "medium",
})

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
      warnedInvalidLocales,
      `invalid-locale:${raw}`,
      `[systheme] Invalid locale ${JSON.stringify(raw)}; falling back to host locale.`,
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
        warnedInvalidLocales,
        `invalid-locale:${safeLocale}`,
        `[systheme] Invalid locale "${safeLocale}"; falling back to host locale.`,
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
          warnedInvalidLocales,
          `invalid-locale:${safeLocale}`,
          `[systheme] Invalid locale "${safeLocale}"; falling back to host locale.`,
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
          warnedInvalidLocales,
          `invalid-locale:${safeLocale}`,
          `[systheme] Invalid locale "${safeLocale}"; falling back to host locale.`,
        )
      }
      return new Intl.DateTimeFormat(undefined, fallbackOptions)
    }
  }
}

function resolveCachedFormatOptions(
  formatOptions: Intl.DateTimeFormatOptions | undefined,
  resolvedTimeZone: string | undefined,
  isPlain: boolean,
): Intl.DateTimeFormatOptions {
  if (formatOptions === undefined) {
    return resolvedTimeZone !== undefined
      ? { dateStyle: "medium", timeZone: resolvedTimeZone }
      : DEFAULT_DATE_FORMAT_OPTIONS
  }
  if (formatOptions.timeZone !== undefined) {
    if (resolvedTimeZone !== undefined) {
      if (resolvedTimeZone === formatOptions.timeZone) {
        return formatOptions
      }
      return isPlain
        ? { ...formatOptions, timeZone: resolvedTimeZone }
        : withInheritedTimeZoneOverride(formatOptions, resolvedTimeZone)
    }
    if (isPlain) {
      const { timeZone: _invalidTimeZone, ...rest } = formatOptions
      return rest
    }
    return withInheritedTimeZoneOverride(formatOptions, undefined)
  }
  if (resolvedTimeZone !== undefined) {
    return isPlain
      ? { ...formatOptions, timeZone: resolvedTimeZone }
      : withInheritedTimeZoneOverride(formatOptions, resolvedTimeZone)
  }
  return formatOptions
}

function insertCachedFormatter(
  cacheKey: string,
  formatter: Intl.DateTimeFormat,
): void {
  if (DATE_TIME_FORMAT_CACHE.size >= MAX_FORMATTER_CACHE_SIZE) {
    const oldestKey = DATE_TIME_FORMAT_CACHE.keys().next().value
    if (oldestKey !== undefined) {
      DATE_TIME_FORMAT_CACHE.delete(oldestKey)
    }
  }
  DATE_TIME_FORMAT_CACHE.set(cacheKey, formatter)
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
  const isPlain =
    formatOptions === undefined || isPlainFormatOptions(formatOptions)

  if (!isPlain) {
    const resolvedOptions = resolveCachedFormatOptions(
      formatOptions,
      resolvedTimeZone,
      false,
    )
    return createSafeDateTimeFormat(
      localeCode,
      resolvedTimeZone,
      resolvedOptions,
    )
  }

  const normalizedOptions =
    formatOptions !== undefined ? formatOptions : DEFAULT_DATE_FORMAT_OPTIONS
  const optionsSuffix = serializeFormatOptions(normalizedOptions)
  const timeZoneCacheKey =
    resolvedTimeZone !== undefined
      ? `tz:${resolvedTimeZone}`
      : resolveImplicitHostTimeZoneKey()
  const cacheKey = `${localeCode ?? ""}|${timeZoneCacheKey}|${optionsSuffix}`

  const cached = DATE_TIME_FORMAT_CACHE.get(cacheKey)
  if (cached !== undefined) {
    DATE_TIME_FORMAT_CACHE.delete(cacheKey)
    DATE_TIME_FORMAT_CACHE.set(cacheKey, cached)
    return cached
  }

  const resolvedOptions = resolveCachedFormatOptions(
    formatOptions,
    resolvedTimeZone,
    true,
  )
  const formatter = createSafeDateTimeFormat(
    localeCode,
    resolvedTimeZone,
    resolvedOptions,
  )
  insertCachedFormatter(cacheKey, formatter)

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
  const validDate = normalizeValidDate(date)
  if (validDate === undefined) {
    return ""
  }
  const formatter = getCachedDateTimeFormat(
    options?.locale,
    options?.timeZone,
    options?.formatOptions,
  )
  return formatter.format(validDate)
}

/**
 * Resolves midnight (`00:00:00.000`) for a civil `(year, month, day)` tuple
 * (`month` 1-based: `1..12`) in the normalized `timeZone` using pure wall-clock
 * arithmetic from `DateTimeHelpers`, returning a `TZDate` when a normalized
 * `timeZone` is active and a `Date` otherwise without host-TZ DST leakage.
 */
export function resolveCivilDateInTimeZone(
  year: number,
  month: number,
  day: number,
  timeZone?: string,
): Date {
  const resolvedTimeZone = normalizeTimeZone(timeZone)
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
  const validReference = normalizeValidDate(referenceDate) ?? new Date()
  const parts = getWallDateTimeParts(validReference, resolvedTimeZone)
  if (parts !== undefined) {
    return resolveCivilDateInTimeZone(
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
  const validDate = normalizeValidDate(date)
  if (validDate === undefined) {
    return undefined
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const parts = getWallDateTimeParts(validDate, resolvedTimeZone)
  if (parts === undefined) {
    return undefined
  }
  return resolveCivilDateInTimeZone(
    parts.year,
    parts.month,
    1,
    resolvedTimeZone,
  )
}
