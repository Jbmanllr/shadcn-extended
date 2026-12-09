/**
 * Zero-dependency, RSC-safe **Wall Time** parsing, canonical 24-hour formatting,
 * bounded-cache `Intl` **Hour Cycle** detection, and label stabilization helpers.
 */

import {
  getLruMapEntry,
  MAX_FORMATTER_CACHE_SIZE,
  setBoundedMapEntry,
} from "./_internal/cache.js"

export { MAX_FORMATTER_CACHE_SIZE }

/** Canonical 24-hour **Wall Time** string (`"HH:mm"` or `"HH:mm:ss"`) or `null` when empty. */
export type TimeValue = string | null

/** Decomposed 24-hour **Wall Time** components (`0..23`, `0..59`, `0..59`). */
export interface TimeParts {
  readonly hour: number
  readonly minute: number
  readonly second: number
}

/** Finest selectable and formatted **Time Granularity** unit. */
export type TimeGranularity = "hour" | "minute" | "second"

/** Display **Hour Cycle** (`12` or `24`), independent of canonical 24-hour **Wall Time** values. */
export type TimeHourCycle = 12 | 24

/** 12-hour meridiem period (`"am"` or `"pm"`). */
export type TimePeriod = "am" | "pm"

/** Placement of the localized `AM`/`PM` token relative to digits. */
export type TimePeriodPosition = "start" | "end"

/** Number of seconds in one minute (`60`). */
export const SECONDS_PER_MINUTE = 60
/** Number of seconds in one hour (`3600`). */
export const SECONDS_PER_HOUR = 3_600
/** Number of seconds in one 24-hour day (`86400`). */
export const SECONDS_PER_DAY = 86_400

const STRICT_TIME_VALUE_RE = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/

/** Zero-pads a non-negative integer to at least two digits. */
export function pad2(value: number): string {
  return String(value).padStart(2, "0")
}

function isValidTimeParts(parts: TimeParts): boolean {
  return (
    Number.isInteger(parts.hour) &&
    Number.isInteger(parts.minute) &&
    Number.isInteger(parts.second) &&
    parts.hour >= 0 &&
    parts.hour <= 23 &&
    parts.minute >= 0 &&
    parts.minute <= 59 &&
    parts.second >= 0 &&
    parts.second <= 59
  )
}

/** Strictly parses a canonical `"HH:mm"` or `"HH:mm:ss"` **Wall Time** string (accepting optional 1–3 digit fractional seconds `"HH:mm:ss.s"`..`"HH:mm:ss.sss"`, truncated to whole seconds), returning `null` on invalid input. */
export function parseTimeValue(value: TimeValue | undefined): TimeParts | null {
  if (typeof value !== "string" || value.length === 0) {
    return null
  }
  const match = STRICT_TIME_VALUE_RE.exec(value)
  if (match === null) {
    return null
  }
  const hour = Number(match[1])
  const minute = Number(match[2])
  const second = match[3] !== undefined ? Number(match[3]) : 0
  if (hour > 23 || minute > 59 || second > 59) {
    return null
  }
  return { hour, minute, second }
}

/** Zeros out sub-granularity fields on `TimeParts` (`minute`/`second` for `"hour"`, `second` for `"minute"`). */
export function truncateTimeParts(
  parts: TimeParts,
  granularity: TimeGranularity,
): TimeParts {
  if (granularity === "hour") {
    return { hour: parts.hour, minute: 0, second: 0 }
  }
  if (granularity === "minute") {
    return { hour: parts.hour, minute: parts.minute, second: 0 }
  }
  return { hour: parts.hour, minute: parts.minute, second: parts.second }
}

/** Formats `TimeParts` as a canonical 24-hour **Wall Time** string (`"HH:mm"` or `"HH:mm:ss"`). */
export function formatTimeValue(
  parts: TimeParts,
  granularity: TimeGranularity = "minute",
): string {
  const truncated = truncateTimeParts(parts, granularity)
  if (granularity === "second") {
    return `${pad2(truncated.hour)}:${pad2(truncated.minute)}:${pad2(truncated.second)}`
  }
  return `${pad2(truncated.hour)}:${pad2(truncated.minute)}`
}

/** Converts `TimeParts` to total seconds elapsed since `00:00:00`. */
export function timePartsToSeconds(parts: TimeParts): number {
  return (
    parts.hour * SECONDS_PER_HOUR +
    parts.minute * SECONDS_PER_MINUTE +
    parts.second
  )
}

/** Converts a second offset (wrapped modulo 86,400) back into normalized `TimeParts`. */
export function secondsToTimeParts(seconds: number): TimeParts {
  const normalized =
    ((Math.trunc(seconds) % SECONDS_PER_DAY) + SECONDS_PER_DAY) %
    SECONDS_PER_DAY
  const hour = Math.floor(normalized / SECONDS_PER_HOUR)
  const minute = Math.floor(
    (normalized % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE,
  )
  const second = normalized % SECONDS_PER_MINUTE
  return { hour, minute, second }
}

/** Returns `a - b` in seconds since midnight for sorting or ordering `TimeParts`. */
export function compareTimeParts(a: TimeParts, b: TimeParts): number {
  return timePartsToSeconds(a) - timePartsToSeconds(b)
}

/** Compares two nullable `TimeParts` values by `hour`, `minute`, and `second`. */
export function areTimePartsEqual(
  a: TimeParts | null | undefined,
  b: TimeParts | null | undefined,
): boolean {
  if (a == null || b == null) {
    return (a ?? null) === (b ?? null)
  }
  return a.hour === b.hour && a.minute === b.minute && a.second === b.second
}

/** Converts a 24-hour integer (`0..23`) into 12-hour `{ hour12, period }`. */
export function to12Hour(hour24: number): {
  readonly hour12: number
  readonly period: TimePeriod
} {
  const normalized = ((Math.trunc(hour24) % 24) + 24) % 24
  const period: TimePeriod = normalized >= 12 ? "pm" : "am"
  const remainder = normalized % 12
  return {
    hour12: remainder === 0 ? 12 : remainder,
    period,
  }
}

/** Converts a 12-hour integer (`1..12`) and `TimePeriod` into a 24-hour integer (`0..23`). */
export function to24Hour(hour12: number, period: TimePeriod): number {
  const clamped = Math.trunc(hour12)
  if (period === "am") {
    return clamped === 12 ? 0 : clamped
  }
  return clamped === 12 ? 12 : clamped + 12
}

/** Normalizes either a canonical **Wall Time** string or `TimeParts` object into validated `TimeParts`. */
export function resolveTimeParts(
  input: TimeValue | TimeParts | undefined,
): TimeParts | null {
  if (input == null) {
    return null
  }
  if (typeof input === "string") {
    return parseTimeValue(input)
  }
  return isValidTimeParts(input)
    ? { hour: input.hour, minute: input.minute, second: input.second }
    : null
}

// ---------------------------------------------------------------------------
// Structural Locale, Bounded UTC Intl Formatting & Label Stabilization
// ---------------------------------------------------------------------------

/** BCP-47 locale tag or `{ code }` object accepted by time formatting helpers. */
export type TimeLocale = string | { readonly code?: string | undefined }

/** Resolved ECMAScript `Intl` hour-cycle identifier. */
export type TimeIntlHourCycle = "h11" | "h12" | "h23"

/** Locale-derived **Hour Cycle** metadata (`hourCycle`, `periodPosition`, and localized `AM`/`PM` labels). */
export interface ResolvedLocaleTimeFormat {
  readonly hourCycle: TimeHourCycle
  readonly intlHourCycle: TimeIntlHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly amLabel: string
  readonly pmLabel: string
}

/** Options controlling localized **Wall Time** display formatting. */
export interface TimeDisplayFormatOptions {
  /** Finest displayed unit (`"hour"`, `"minute"`, or `"second"`). Defaults to `"minute"`. */
  readonly granularity?: TimeGranularity | undefined
  /** Explicit 12-hour or 24-hour **Hour Cycle** override. */
  readonly hourCycle?: TimeHourCycle | undefined
  /** BCP-47 locale or `{ code }` descriptor used for period labels and cycle defaults. */
  readonly locale?: TimeLocale | undefined
}

/** Individual time-picker column or segment identifier. */
export type TimeSegmentKind = "hour" | "minute" | "second" | "period"

/** Localizable labels, ARIA strings, and validation messages for single-time pickers. */
export interface TimePickerLabels {
  readonly hour?: string | undefined
  readonly minute?: string | undefined
  readonly second?: string | undefined
  readonly period?: string | undefined
  readonly columns?: string | undefined
  readonly slots?: string | undefined
  readonly list?: string | undefined
  readonly input?: string | undefined
  readonly openPicker?: string | undefined
  readonly now?: string | undefined
  readonly apply?: string | undefined
  readonly clear?: string | undefined
  readonly reset?: string | undefined
  readonly cancel?: string | undefined
  readonly nextDay?: string | undefined
  readonly invalidTimeError?: string | undefined
  readonly requiredError?: string | undefined
}

/** Default English labels and validation strings for time pickers. */
export const DEFAULT_TIME_PICKER_LABELS: Readonly<Required<TimePickerLabels>> =
  Object.freeze({
    hour: "Hour",
    minute: "Minute",
    second: "Second",
    period: "Period",
    columns: "Time columns",
    slots: "Time slots",
    list: "Time options",
    input: "Time input",
    openPicker: "Open time picker",
    now: "Now",
    apply: "Apply",
    clear: "Clear",
    reset: "Reset",
    cancel: "Cancel",
    nextDay: "+1d",
    invalidTimeError: "Enter a valid time",
    requiredError: "Time is required",
  })

const DEFAULT_LOCALE_FORMAT_24: ResolvedLocaleTimeFormat = Object.freeze({
  hourCycle: 24,
  intlHourCycle: "h23",
  periodPosition: "end",
  amLabel: "AM",
  pmLabel: "PM",
})

const DEFAULT_LOCALE_FORMAT_12: ResolvedLocaleTimeFormat = Object.freeze({
  hourCycle: 12,
  intlHourCycle: "h12",
  periodPosition: "end",
  amLabel: "AM",
  pmLabel: "PM",
})

interface LocaleProbeEntry {
  readonly defaultCycle: TimeIntlHourCycle
  readonly twelveHourCycle: "h11" | "h12"
  readonly periodPosition: TimePeriodPosition
  readonly amLabel: string
  readonly pmLabel: string
}

const UTC_AM_PROBE_DATE = new Date(Date.UTC(2000, 0, 1, 0, 30, 0))
const UTC_PM_PROBE_DATE = new Date(Date.UTC(2000, 0, 1, 12, 30, 0))

const LOCALE_PROBE_CACHE = new Map<string, LocaleProbeEntry | null>()
const TIME_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>()
const NATIVE_SUPPORTED_DATE_TIME_LOCALES_OF =
  typeof Intl.DateTimeFormat.supportedLocalesOf === "function"
    ? Intl.DateTimeFormat.supportedLocalesOf.bind(Intl.DateTimeFormat)
    : undefined

function isSupportedDateTimeLocale(localeCode: string): boolean {
  if (typeof Intl.DateTimeFormat.supportedLocalesOf === "function") {
    return Intl.DateTimeFormat.supportedLocalesOf([localeCode]).length > 0
  }
  if (NATIVE_SUPPORTED_DATE_TIME_LOCALES_OF !== undefined) {
    return NATIVE_SUPPORTED_DATE_TIME_LOCALES_OF([localeCode]).length > 0
  }
  return true
}

function getUtcTimeFormatterCacheKey(
  localeCode: string,
  hour12: boolean | undefined,
): string {
  return `${localeCode}|${hour12 === undefined ? "default" : hour12 ? "12" : "24"}`
}

function getCachedUtcTimeFormatter(
  localeCode: string,
  hour12: boolean | undefined,
): Intl.DateTimeFormat {
  const cacheKey = getUtcTimeFormatterCacheKey(localeCode, hour12)
  const cached = getLruMapEntry(TIME_FORMATTER_CACHE, cacheKey)
  if (cached !== undefined) {
    return cached
  }
  const options: Intl.DateTimeFormatOptions =
    hour12 === undefined
      ? { hour: "numeric", minute: "2-digit", timeZone: "UTC" }
      : { hour: "numeric", minute: "2-digit", hour12, timeZone: "UTC" }
  const formatter = new Intl.DateTimeFormat(localeCode, options)
  setBoundedMapEntry(
    TIME_FORMATTER_CACHE,
    cacheKey,
    formatter,
    MAX_FORMATTER_CACHE_SIZE,
  )
  return formatter
}

function normalizeIntlSpaces(value: string): string {
  return value.replace(/[\u00A0\u202F]+/g, " ").trim()
}

function normalizeIntlHourCycle(
  resolved: Intl.ResolvedDateTimeFormatOptions,
): TimeIntlHourCycle {
  if (resolved.hourCycle === "h11") {
    return "h11"
  }
  if (resolved.hourCycle === "h12") {
    return "h12"
  }
  if (resolved.hourCycle === "h23" || resolved.hourCycle === "h24") {
    return "h23"
  }
  return resolved.hour12 === true ? "h12" : "h23"
}

function probeLocaleTimeFormat(localeCode: string): LocaleProbeEntry | null {
  const cached = getLruMapEntry(LOCALE_PROBE_CACHE, localeCode)
  if (cached !== undefined) {
    if (cached !== null) {
      getLruMapEntry(
        TIME_FORMATTER_CACHE,
        getUtcTimeFormatterCacheKey(localeCode, undefined),
      )
      if (cached.defaultCycle === "h23") {
        getLruMapEntry(
          TIME_FORMATTER_CACHE,
          getUtcTimeFormatterCacheKey(localeCode, true),
        )
      }
    }
    return cached
  }

  try {
    if (!isSupportedDateTimeLocale(localeCode)) {
      setBoundedMapEntry(
        LOCALE_PROBE_CACHE,
        localeCode,
        null,
        MAX_FORMATTER_CACHE_SIZE,
      )
      return null
    }
    const defaultFormatter = getCachedUtcTimeFormatter(localeCode, undefined)
    const defaultResolved = defaultFormatter.resolvedOptions()
    const defaultCycle = normalizeIntlHourCycle(defaultResolved)

    const h12Formatter =
      defaultCycle === "h11" || defaultCycle === "h12"
        ? defaultFormatter
        : getCachedUtcTimeFormatter(localeCode, true)
    const h12Resolved = h12Formatter.resolvedOptions()
    const twelveHourCycle: "h11" | "h12" =
      h12Resolved.hourCycle === "h11" ? "h11" : "h12"

    const amParts = h12Formatter.formatToParts(UTC_AM_PROBE_DATE)
    const pmParts = h12Formatter.formatToParts(UTC_PM_PROBE_DATE)

    const hourIdx = amParts.findIndex((part) => part.type === "hour")
    const periodIdx = amParts.findIndex((part) => part.type === "dayPeriod")
    const periodPosition: TimePeriodPosition =
      periodIdx !== -1 && hourIdx !== -1 && periodIdx < hourIdx
        ? "start"
        : "end"

    const rawAm = amParts.find((part) => part.type === "dayPeriod")?.value
    const rawPm = pmParts.find((part) => part.type === "dayPeriod")?.value
    const amLabel =
      rawAm !== undefined && normalizeIntlSpaces(rawAm).length > 0
        ? normalizeIntlSpaces(rawAm)
        : "AM"
    const pmLabel =
      rawPm !== undefined && normalizeIntlSpaces(rawPm).length > 0
        ? normalizeIntlSpaces(rawPm)
        : "PM"

    const entry: LocaleProbeEntry = Object.freeze({
      defaultCycle,
      twelveHourCycle,
      periodPosition,
      amLabel,
      pmLabel,
    })
    setBoundedMapEntry(
      LOCALE_PROBE_CACHE,
      localeCode,
      entry,
      MAX_FORMATTER_CACHE_SIZE,
    )
    return entry
  } catch {
    setBoundedMapEntry(
      LOCALE_PROBE_CACHE,
      localeCode,
      null,
      MAX_FORMATTER_CACHE_SIZE,
    )
    return null
  }
}

/** Extracts a trimmed BCP-47 locale code string from a `TimeLocale`, or `undefined` when empty. */
export function normalizeTimeLocaleCode(
  locale: TimeLocale | undefined,
): string | undefined {
  if (typeof locale === "string") {
    const trimmed = locale.trim()
    return trimmed.length > 0 ? trimmed : undefined
  }
  if (locale !== undefined) {
    const { code } = locale
    if (typeof code === "string") {
      const trimmed = code.trim()
      return trimmed.length > 0 ? trimmed : undefined
    }
  }
  return undefined
}

/** Resolves **Hour Cycle**, `periodPosition`, and localized `AM`/`PM` tokens via bounded `Intl` probing. */
export function resolveLocaleTimeFormat(
  locale?: TimeLocale,
  hourCycleOverride?: TimeHourCycle,
): ResolvedLocaleTimeFormat {
  const localeCode = normalizeTimeLocaleCode(locale)
  if (localeCode === undefined) {
    return hourCycleOverride === 12
      ? DEFAULT_LOCALE_FORMAT_12
      : DEFAULT_LOCALE_FORMAT_24
  }

  const probed = probeLocaleTimeFormat(localeCode)
  if (probed === null) {
    return hourCycleOverride === 12
      ? DEFAULT_LOCALE_FORMAT_12
      : DEFAULT_LOCALE_FORMAT_24
  }

  if (hourCycleOverride === 24) {
    return {
      hourCycle: 24,
      intlHourCycle: "h23",
      periodPosition: probed.periodPosition,
      amLabel: probed.amLabel,
      pmLabel: probed.pmLabel,
    }
  }

  if (hourCycleOverride === 12) {
    return {
      hourCycle: 12,
      intlHourCycle: probed.twelveHourCycle,
      periodPosition: probed.periodPosition,
      amLabel: probed.amLabel,
      pmLabel: probed.pmLabel,
    }
  }

  return {
    hourCycle: probed.defaultCycle === "h23" ? 24 : 12,
    intlHourCycle: probed.defaultCycle,
    periodPosition: probed.periodPosition,
    amLabel: probed.amLabel,
    pmLabel: probed.pmLabel,
  }
}

function formatHourSegmentWithFormat(
  hour: number,
  format: ResolvedLocaleTimeFormat,
): string {
  if (format.intlHourCycle === "h23") {
    return pad2(((Math.trunc(hour) % 24) + 24) % 24)
  }
  const mod12 = ((Math.trunc(hour) % 12) + 12) % 12
  if (format.intlHourCycle === "h11") {
    return pad2(mod12)
  }
  return pad2(mod12 === 0 ? 12 : mod12)
}

/** Formats a single hour, minute, second, or meridiem period segment for display. */
export function formatTimeSegment(
  segment: "period",
  value: TimePeriod,
  options?: Pick<TimeDisplayFormatOptions, "hourCycle" | "locale">,
): string
/** Formats a single hour, minute, second, or meridiem period segment for display. */
export function formatTimeSegment(
  segment: "hour" | "minute" | "second",
  value: number,
  options?: Pick<TimeDisplayFormatOptions, "hourCycle" | "locale">,
): string
/** Formats a single hour, minute, second, or meridiem period segment for display. */
export function formatTimeSegment(
  segment: TimeSegmentKind,
  value: number | TimePeriod,
  options?: Pick<TimeDisplayFormatOptions, "hourCycle" | "locale">,
): string {
  if (segment === "period") {
    const format = resolveLocaleTimeFormat(options?.locale, options?.hourCycle)
    return value === "pm" ? format.pmLabel : format.amLabel
  }
  const numeric = typeof value === "number" ? value : 0
  if (segment === "hour") {
    const format = resolveLocaleTimeFormat(options?.locale, options?.hourCycle)
    return formatHourSegmentWithFormat(numeric, format)
  }
  return pad2(((Math.trunc(numeric) % 60) + 60) % 60)
}

/** Formats a canonical **Wall Time** for display using locale **Hour Cycle** and **Time Granularity**. */
export function formatDisplayTime(
  value: TimeValue | TimeParts | undefined,
  options?: TimeDisplayFormatOptions,
): string {
  const parts = resolveTimeParts(value)
  if (parts === null) {
    return ""
  }
  const granularity = options?.granularity ?? "minute"
  const truncated = truncateTimeParts(parts, granularity)
  const format = resolveLocaleTimeFormat(options?.locale, options?.hourCycle)

  const hourStr = formatHourSegmentWithFormat(truncated.hour, format)
  const minuteStr = pad2(truncated.minute)
  const digits =
    granularity === "second"
      ? `${hourStr}:${minuteStr}:${pad2(truncated.second)}`
      : `${hourStr}:${minuteStr}`

  if (format.hourCycle === 24) {
    return digits
  }

  const periodLabel = truncated.hour >= 12 ? format.pmLabel : format.amLabel
  return format.periodPosition === "start"
    ? `${periodLabel} ${digits}`
    : `${digits} ${periodLabel}`
}

/** Shallowly compares two flat string-keyed records by key order and `Object.is` values. */
export function areFlatRecordsEqual(
  a: Readonly<Record<string, unknown>> | undefined,
  b: Readonly<Record<string, unknown>> | undefined,
): boolean {
  if (a === undefined || b === undefined) {
    return a === b
  }
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) {
    return false
  }
  for (let i = 0; i < keysA.length; i += 1) {
    const key = keysA[i]
    if (key !== keysB[i] || !Object.is(a[key], b[key])) {
      return false
    }
  }
  return true
}

/** Returns `previousSnapshot` when shallowly equal to `next`, preventing spurious label re-renders. */
export function stabilizeTimeLabels<T extends TimePickerLabels>(
  previousSnapshot: Readonly<T> | undefined,
  next: T | undefined,
): Readonly<T> | undefined {
  if (next === undefined) {
    return undefined
  }
  if (
    previousSnapshot !== undefined &&
    areFlatRecordsEqual(
      previousSnapshot as Readonly<Record<string, unknown>>,
      next as Readonly<Record<string, unknown>>,
    )
  ) {
    return previousSnapshot
  }
  return Object.freeze({ ...next })
}

/** Returns `previousSnapshot` when structurally equal to `next` locale descriptors. */
export function stabilizeTimeLocale(
  previousSnapshot: TimeLocale | undefined,
  next: TimeLocale | undefined,
): TimeLocale | undefined {
  if (next === undefined || typeof next === "string") {
    return next
  }
  if (
    previousSnapshot !== undefined &&
    typeof previousSnapshot !== "string" &&
    areFlatRecordsEqual(
      previousSnapshot as Readonly<Record<string, unknown>>,
      next as Readonly<Record<string, unknown>>,
    )
  ) {
    return previousSnapshot
  }
  return Object.freeze({ ...next })
}

/** Merges partial `TimePickerLabels` overrides with `DEFAULT_TIME_PICKER_LABELS`. */
export function resolveTimePickerLabels(
  overrides?: TimePickerLabels,
): Readonly<Required<TimePickerLabels>> {
  if (overrides === undefined) {
    return DEFAULT_TIME_PICKER_LABELS
  }
  return {
    hour: overrides.hour ?? DEFAULT_TIME_PICKER_LABELS.hour,
    minute: overrides.minute ?? DEFAULT_TIME_PICKER_LABELS.minute,
    second: overrides.second ?? DEFAULT_TIME_PICKER_LABELS.second,
    period: overrides.period ?? DEFAULT_TIME_PICKER_LABELS.period,
    columns: overrides.columns ?? DEFAULT_TIME_PICKER_LABELS.columns,
    slots: overrides.slots ?? DEFAULT_TIME_PICKER_LABELS.slots,
    list: overrides.list ?? DEFAULT_TIME_PICKER_LABELS.list,
    input: overrides.input ?? DEFAULT_TIME_PICKER_LABELS.input,
    openPicker: overrides.openPicker ?? DEFAULT_TIME_PICKER_LABELS.openPicker,
    now: overrides.now ?? DEFAULT_TIME_PICKER_LABELS.now,
    apply: overrides.apply ?? DEFAULT_TIME_PICKER_LABELS.apply,
    clear: overrides.clear ?? DEFAULT_TIME_PICKER_LABELS.clear,
    reset: overrides.reset ?? DEFAULT_TIME_PICKER_LABELS.reset,
    cancel: overrides.cancel ?? DEFAULT_TIME_PICKER_LABELS.cancel,
    nextDay: overrides.nextDay ?? DEFAULT_TIME_PICKER_LABELS.nextDay,
    invalidTimeError:
      overrides.invalidTimeError ?? DEFAULT_TIME_PICKER_LABELS.invalidTimeError,
    requiredError:
      overrides.requiredError ?? DEFAULT_TIME_PICKER_LABELS.requiredError,
  }
}

// ---------------------------------------------------------------------------
// Tolerant Localized Input Parsing
// ---------------------------------------------------------------------------

/** Options for `parseTimeInput`. */
export interface ParseTimeInputOptions {
  readonly locale?: TimeLocale | undefined
  readonly hourCycle?: TimeHourCycle | undefined
}

/** Parsed tolerant input result with normalized 24-hour `TimeParts` and explicit meridiem metadata. */
export interface ParsedTimeInput {
  readonly parts: TimeParts
  readonly explicitPeriod: TimePeriod | null
  readonly hadSeconds: boolean
}

interface PeriodTokenEntry {
  readonly token: string
  readonly period: TimePeriod
}

const STANDARD_PERIOD_TOKENS: readonly PeriodTokenEntry[] = Object.freeze([
  { token: "a. m.", period: "am" },
  { token: "p. m.", period: "pm" },
  { token: "a.m.", period: "am" },
  { token: "p.m.", period: "pm" },
  { token: "am", period: "am" },
  { token: "pm", period: "pm" },
  { token: "a", period: "am" },
  { token: "p", period: "pm" },
])

const SEPARATED_TIME_RE =
  /^(\d{1,2})[:.h](\d{1,2})(?:[:.h](\d{1,2})(?:\.\d{1,3})?)?$/
const HOUR_ONLY_H_RE = /^(\d{1,2})\s*h$/
const COMPACT_DIGITS_RE = /^\d{1,6}$/

function normalizeInputText(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u00A0\u202F\s]+/g, " ")
    .trim()
    .toLowerCase()
}

function isDigitOrSpace(ch: string | undefined): boolean {
  if (ch === undefined) {
    return false
  }
  return ch === " " || (ch >= "0" && ch <= "9")
}

function buildPeriodTokens(
  localeFormat: ResolvedLocaleTimeFormat,
): readonly PeriodTokenEntry[] {
  const seen = new Set<string>()
  const entries: PeriodTokenEntry[] = []

  const addToken = (rawToken: string, period: TimePeriod) => {
    const normalized = normalizeInputText(rawToken)
    if (normalized.length === 0 || seen.has(normalized)) {
      return
    }
    seen.add(normalized)
    entries.push({ token: normalized, period })
  }

  addToken(localeFormat.amLabel, "am")
  addToken(localeFormat.pmLabel, "pm")
  for (const entry of STANDARD_PERIOD_TOKENS) {
    addToken(entry.token, entry.period)
  }

  entries.sort((a, b) => b.token.length - a.token.length)
  return entries
}

function stripPeriodToken(
  normalized: string,
  tokens: readonly PeriodTokenEntry[],
): { readonly body: string; readonly period: TimePeriod | null } {
  for (const { token, period } of tokens) {
    if (normalized.startsWith(token) && normalized.length > token.length) {
      const nextChar = normalized[token.length]
      if (isDigitOrSpace(nextChar)) {
        return {
          body: normalized.slice(token.length).trim(),
          period,
        }
      }
    }
    if (normalized.endsWith(token) && normalized.length > token.length) {
      const prevChar = normalized[normalized.length - token.length - 1]
      if (isDigitOrSpace(prevChar)) {
        return {
          body: normalized.slice(0, normalized.length - token.length).trim(),
          period,
        }
      }
    }
  }
  return { body: normalized, period: null }
}

/**
 * Tolerantly parses free-form user time input (12h/24h, separated or compact
 * digits, ASCII or Arabic-Indic numerals, localized `AM`/`PM` tokens).
 */
export function parseTimeInput(
  raw: string,
  options?: ParseTimeInputOptions,
): ParsedTimeInput | null {
  if (typeof raw !== "string") {
    return null
  }
  const normalized = normalizeInputText(raw)
  if (normalized.length === 0) {
    return null
  }

  const locale12 = resolveLocaleTimeFormat(options?.locale, 12)
  const tokens = buildPeriodTokens(locale12)
  const { body, period } = stripPeriodToken(normalized, tokens)
  if (body.length === 0) {
    return null
  }

  let hour: number
  let minute: number
  let second = 0
  let hadSeconds = false

  const sepMatch = SEPARATED_TIME_RE.exec(body)
  if (sepMatch !== null) {
    hour = Number(sepMatch[1])
    minute = Number(sepMatch[2])
    if (sepMatch[3] !== undefined) {
      second = Number(sepMatch[3])
      hadSeconds = true
    }
  } else {
    const hourOnlyMatch = HOUR_ONLY_H_RE.exec(body)
    if (hourOnlyMatch !== null) {
      hour = Number(hourOnlyMatch[1])
      minute = 0
    } else if (COMPACT_DIGITS_RE.test(body)) {
      if (body.length <= 2) {
        hour = Number(body)
        minute = 0
      } else if (body.length === 3) {
        hour = Number(body.slice(0, 1))
        minute = Number(body.slice(1, 3))
      } else if (body.length === 4) {
        hour = Number(body.slice(0, 2))
        minute = Number(body.slice(2, 4))
      } else if (body.length === 5) {
        hour = Number(body.slice(0, 1))
        minute = Number(body.slice(1, 3))
        second = Number(body.slice(3, 5))
        hadSeconds = true
      } else {
        hour = Number(body.slice(0, 2))
        minute = Number(body.slice(2, 4))
        second = Number(body.slice(4, 6))
        hadSeconds = true
      }
    } else {
      return null
    }
  }

  if (minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null
  }

  if (period !== null) {
    const minHour = locale12.intlHourCycle === "h11" ? 0 : 1
    if (hour < minHour || hour > 12) {
      return null
    }
    if (hour === 0) {
      hour = period === "pm" ? 12 : 0
    } else {
      hour = to24Hour(hour, period)
    }
  } else if (hour < 0 || hour > 23) {
    return null
  }

  return {
    parts: { hour, minute, second },
    explicitPeriod: period,
    hadSeconds,
  }
}
