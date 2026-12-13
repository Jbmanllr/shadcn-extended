/**
 * Zero-dependency, RSC-safe temporal helpers for wall-clock reading,
 * ECMAScript `TimeClip` validation, IANA/ISO timezone normalization,
 * TC39 Temporal-aligned DST Disambiguation, and spring-forward gap / fall-back
 * fold detection.
 */

import {
  getLruMapEntry,
  MAX_FORMATTER_CACHE_SIZE,
  setBoundedMapEntry,
} from "./_internal/cache.js"

export { MAX_FORMATTER_CACHE_SIZE }

/** Maximum absolute timestamp (ms) representable by ECMAScript `Date` (`TimeClip`). */
export const MAX_TIME_CLIP_MS = 8.64e15
/** Maximum number of calendar-day DST envelope entries retained in the shared LRU cache. */
export const MAX_DST_GAP_CACHE_SIZE = 128

export interface WallDateParts {
  /** Full calendar year (astronomical / ISO numbering; e.g. `2026`). */
  readonly year: number
  /** 1-based calendar month (`1` .. `12`). */
  readonly month: number
  /** 1-based day of month (`1` .. `31`). */
  readonly day: number
}

export interface WallDateTimeParts extends WallDateParts {
  /** Hour in 24-hour `h23` cycle (`0` .. `23`). */
  readonly hour: number
  /** Minute (`0` .. `59`). */
  readonly minute: number
  /** Second (`0` .. `59`). */
  readonly second: number
  /** Millisecond (`0` .. `999`). */
  readonly millisecond: number
}

/** Partial or complete calendar date-time wall-clock input passed to `wallPartsToUtcMs` and `resolveWallDateTime`. */
export interface WallDateTimeInput extends WallDateParts {
  /** Hour in 24-hour `h23` cycle (`0` .. `23`). Defaults to `0`. */
  readonly hour?: number | undefined
  /** Minute (`0` .. `59`). Defaults to `0`. */
  readonly minute?: number | undefined
  /** Second (`0` .. `59`). Defaults to `0`. */
  readonly second?: number | undefined
  /** Millisecond (`0` .. `999`). Defaults to `0`. */
  readonly millisecond?: number | undefined
}

/** Policy governing **DST Disambiguation** for ambiguous folds and nonexistent gaps. */
export type DstDisambiguation = "compatible" | "earlier" | "later" | "reject"

/** Options for `resolveWallDateTime`. */
export interface ResolveWallDateTimeOptions {
  /** Target IANA time zone or ISO offset string. Defaults to the host time zone. */
  readonly timeZone?: string | undefined
  /** **DST Disambiguation** policy (`"compatible"` default, `"earlier"`, `"later"`, or `"reject"`). */
  readonly disambiguation?: DstDisambiguation | undefined
}

/** Resolution result when a wall date-time maps to a single unambiguous UTC instant. */
export interface ResolveWallDateTimeUniqueResult {
  readonly status: "unique"
  readonly epochMs: number
  readonly date: Date
  readonly candidates: readonly [Date]
  readonly rejected: false
}

/** Resolution result when a wall date-time occurs twice during a fall-back fold. */
export interface ResolveWallDateTimeAmbiguousResult {
  readonly status: "ambiguous"
  readonly epochMs: number | undefined
  readonly date: Date | undefined
  readonly candidates: readonly [Date, Date]
  readonly rejected: boolean
}

/** Resolution result when a wall date-time falls inside a spring-forward gap or skipped dateline day. */
export interface ResolveWallDateTimeNonexistentResult {
  readonly status: "nonexistent"
  readonly epochMs: number | undefined
  readonly date: Date | undefined
  readonly candidates: readonly []
  readonly rejected: boolean
  /** True when the resolved calendar date differs from the requested `(year, month, day)` (e.g. skipped dateline day). */
  readonly skippedDay: boolean
}

/** Resolution result when input parts fail integer, calendar-range, or `TimeClip` validation. */
export interface ResolveWallDateTimeInvalidResult {
  readonly status: "invalid"
  readonly epochMs: undefined
  readonly date: undefined
  readonly candidates: readonly []
  readonly rejected: true
}

/** Discriminated union returned by `resolveWallDateTime`. */
export type ResolveWallDateTimeResult =
  | ResolveWallDateTimeUniqueResult
  | ResolveWallDateTimeAmbiguousResult
  | ResolveWallDateTimeNonexistentResult
  | ResolveWallDateTimeInvalidResult

/** Contiguous spring-forward gap `[startSecond, endSecond)` on a calendar day. */
export interface DstGap {
  /** Inclusive start of the nonexistent wall-time gap in seconds from midnight (`0` .. `86400`). */
  readonly startSecond: number
  /** Exclusive end of the nonexistent wall-time gap in seconds from midnight (`0` .. `86400`). */
  readonly endSecond: number
}

/** Repeated fall-back fold `[startSecond, endSecond)` on a calendar day. */
export interface DstFold {
  /** Inclusive start of the repeated wall-time fold in seconds from midnight (`0` .. `86400`). */
  readonly startSecond: number
  /** Exclusive end of the repeated wall-time fold in seconds from midnight (`0` .. `86400`). */
  readonly endSecond: number
  /** Exact UTC epoch timestamp (ms) of the fall-back transition. */
  readonly transitionMs: number
  /** UTC offset in milliseconds immediately before the transition (earlier/1st occurrence). */
  readonly beforeOffsetMs: number
  /** UTC offset in milliseconds immediately after the transition (later/2nd occurrence). */
  readonly afterOffsetMs: number
}

interface CachedDayDstEnvelope {
  readonly gaps: readonly DstGap[]
  readonly folds: readonly DstFold[]
}

const MS_PER_SECOND = 1_000
const MS_PER_MINUTE = 60_000
const MS_PER_HOUR = 3_600_000
const MS_PER_DAY = 86_400_000
const MAX_INTERNAL_WALL_MS = MAX_TIME_CLIP_MS + MS_PER_DAY
const MIN_PROLEPTIC_YEAR = -271_822
const MAX_PROLEPTIC_YEAR = 275_761
const ENVELOPE_BEFORE_MS = 14 * MS_PER_HOUR
const ENVELOPE_AFTER_MS = 12 * MS_PER_HOUR
const ENVELOPE_HALF_MS = 25 * MS_PER_HOUR
const PROBE_MIN_MS = -MAX_TIME_CLIP_MS + MS_PER_DAY
const PROBE_MAX_MS = MAX_TIME_CLIP_MS - MS_PER_DAY
const EMPTY_CANDIDATES: readonly [] = Object.freeze([])
/** Shared frozen empty gap list returned when a calendar day has no spring-forward gaps. */
export const EMPTY_DST_GAPS: readonly DstGap[] = Object.freeze([])
/** Shared frozen empty fold list returned when a calendar day has no fall-back folds. */
export const EMPTY_DST_FOLDS: readonly DstFold[] = Object.freeze([])
const EMPTY_DAY_DST_ENVELOPE: CachedDayDstEnvelope = Object.freeze({
  gaps: EMPTY_DST_GAPS,
  folds: EMPTY_DST_FOLDS,
})
const INVALID_RESOLUTION: ResolveWallDateTimeInvalidResult = Object.freeze({
  status: "invalid",
  epochMs: undefined,
  date: undefined,
  candidates: EMPTY_CANDIDATES,
  rejected: true,
})

const dstDayEnvelopeCache = new Map<string, CachedDayDstEnvelope>()

const MAX_WARNED_TIME_ZONES = 256
const NEGATIVE_ZERO_OFFSET_RE = /^[-−]00(?::?\d{2}(?::?\d{2}(?:\.\d+)?)?)?$/

interface CachedHostWallPartsState {
  readonly tzEnv: string | undefined
  readonly offsetSignature: string
  readonly formatter: Intl.DateTimeFormat
  readonly cacheKey: string
}

const HOST_TZ_PROBE_HIST = new Date(Date.UTC(2018, 11, 1, 12, 0, 0))
const HOST_TZ_PROBE_JAN = new Date(Date.UTC(2026, 0, 1, 12, 0, 0))
const HOST_TZ_PROBE_MAR = new Date(Date.UTC(2026, 2, 20, 12, 0, 0))
const HOST_TZ_PROBE_JUL = new Date(Date.UTC(2026, 6, 1, 12, 0, 0))
const HOST_TZ_PROBE_OCT = new Date(Date.UTC(2026, 9, 28, 12, 0, 0))

function readHostOffsetSignature(): string {
  return `${Date.prototype.getTimezoneOffset.call(HOST_TZ_PROBE_HIST)}|${Date.prototype.getTimezoneOffset.call(HOST_TZ_PROBE_JAN)}|${Date.prototype.getTimezoneOffset.call(HOST_TZ_PROBE_MAR)}|${Date.prototype.getTimezoneOffset.call(HOST_TZ_PROBE_JUL)}|${Date.prototype.getTimezoneOffset.call(HOST_TZ_PROBE_OCT)}`
}

const warnedInvalidTimeZones = new Set<string>()
const wallPartsFormatterCache = new Map<string, Intl.DateTimeFormat | null>()
let cachedHostWallPartsState: CachedHostWallPartsState | undefined

declare const console: { readonly warn: (message: string) => void }
declare const process: { readonly env: { readonly NODE_ENV?: string } }

// Read `TZ` via `globalThis` (not bare `process`) so browser/edge/RSC bundlers
// never inject a `process` polyfill while `isDevEnvironment` keeps static
// `process.env.NODE_ENV` production folding intact.
function readRuntimeHostTzEnv(): string | undefined {
  try {
    const maybeProcess = (
      globalThis as {
        readonly process?: {
          readonly env?: Readonly<Record<string, string | undefined>>
        }
      }
    ).process
    const tz = maybeProcess?.env?.TZ
    return typeof tz === "string" ? tz : undefined
  } catch {
    return undefined
  }
}

// Must read `process.env.NODE_ENV` directly (not behind `typeof process`) so
// production bundlers (Vite/Next/Webpack) statically fold it to `false` without
// requiring a global `process` polyfill.
function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

function warnDevOnce(key: string, message: string): void {
  if (!isDevEnvironment() || warnedInvalidTimeZones.has(key)) {
    return
  }
  if (warnedInvalidTimeZones.size >= MAX_WARNED_TIME_ZONES) {
    const oldestKey = warnedInvalidTimeZones.keys().next().value
    if (oldestKey !== undefined) {
      warnedInvalidTimeZones.delete(oldestKey)
    }
  }
  warnedInvalidTimeZones.add(key)
  console.warn(message)
}

function createWallPartsFormatter(timeZone?: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    era: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
}

function getOrCreateTimeZoneFormatter(
  timeZone: string,
): Intl.DateTimeFormat | null {
  const cached = getLruMapEntry(wallPartsFormatterCache, timeZone)
  if (cached !== undefined) {
    return cached
  }

  try {
    const formatter = createWallPartsFormatter(timeZone)
    setBoundedMapEntry(
      wallPartsFormatterCache,
      timeZone,
      formatter,
      MAX_FORMATTER_CACHE_SIZE,
    )
    return formatter
  } catch {
    setBoundedMapEntry(
      wallPartsFormatterCache,
      timeZone,
      null,
      MAX_FORMATTER_CACHE_SIZE,
    )
    return null
  }
}

/**
 * Returns `true` only for `Date` instances (including cross-realm instances)
 * whose finite timestamps fall within ECMAScript `TimeClip` limits
 * (`[-8.64e15, 8.64e15]`).
 */
export function isValidDate(value: unknown): value is Date {
  if (typeof value !== "object" || value === null) {
    return false
  }
  let intrinsicTime: number
  try {
    intrinsicTime = Date.prototype.getTime.call(value)
  } catch {
    return false
  }
  if (!isWithinTimeClip(intrinsicTime)) {
    return false
  }
  const maybeGetTime = (value as { readonly getTime?: unknown }).getTime
  if (typeof maybeGetTime === "function") {
    try {
      const reportedTime = (maybeGetTime as (this: unknown) => unknown).call(
        value,
      )
      if (typeof reportedTime !== "number" || !isWithinTimeClip(reportedTime)) {
        return false
      }
    } catch {
      return false
    }
  }
  return true
}

/**
 * Validates an IANA time zone or ISO offset string through a bounded cache
 * (`MAX_FORMATTER_CACHE_SIZE = 64`). Rejects empty/whitespace strings,
 * malformed identifiers (`"UTC+2"`, `"GMT+2"`, `"Invalid/Zone"`), and `-00:MM`
 * offsets (avoiding upstream `@date-fns/tz` sign inversion), emitting a
 * deduplicated dev warning and returning `undefined` on invalid input.
 */
export function normalizeTimeZone(timeZone?: string): string | undefined {
  if (timeZone === undefined) {
    return undefined
  }
  if (
    typeof timeZone !== "string" ||
    timeZone.length === 0 ||
    timeZone.trim() !== timeZone
  ) {
    warnDevOnce(
      `invalid:${String(timeZone)}`,
      `[shadcn-extended] Invalid timeZone ${JSON.stringify(timeZone)}; falling back to host time zone.`,
    )
    return undefined
  }
  if (NEGATIVE_ZERO_OFFSET_RE.test(timeZone)) {
    warnDevOnce(
      `neg-zero:${timeZone}`,
      `[shadcn-extended] Unsupported negative-zero timeZone offset "${timeZone}"; falling back to host time zone.`,
    )
    return undefined
  }

  const formatter = getOrCreateTimeZoneFormatter(timeZone)
  if (formatter === null) {
    warnDevOnce(
      `unsupported:${timeZone}`,
      `[shadcn-extended] Invalid timeZone "${timeZone}"; falling back to host time zone.`,
    )
    return undefined
  }

  return timeZone
}

function getHostWallPartsState(): CachedHostWallPartsState {
  const currentTzEnv = readRuntimeHostTzEnv()
  const currentOffsetSignature = readHostOffsetSignature()
  if (
    cachedHostWallPartsState === undefined ||
    cachedHostWallPartsState.tzEnv !== currentTzEnv ||
    cachedHostWallPartsState.offsetSignature !== currentOffsetSignature
  ) {
    const formatter = createWallPartsFormatter()
    let resolvedZone: string
    try {
      resolvedZone = formatter.resolvedOptions().timeZone ?? ""
    } catch {
      // Some runtimes can format dates without reporting the zone name.
      resolvedZone = ""
    }
    cachedHostWallPartsState = {
      tzEnv: currentTzEnv,
      offsetSignature: currentOffsetSignature,
      formatter,
      // A missing TZ and an explicitly empty setting can share all offsets.
      cacheKey: `host:${JSON.stringify([currentTzEnv, resolvedZone, currentOffsetSignature])}`,
    }
  }
  return cachedHostWallPartsState
}

/**
 * Opaque key for in-memory caches that use the implicit host time zone.
 * Recheck it on lookup. Explicit time zones should use their own identifier.
 * The key can contain environment data. Never log, persist or parse it.
 */
export function getHostTimeZoneCacheKey(): string {
  return getHostWallPartsState().cacheKey
}

function getWallPartsFormatterForResolvedZone(
  resolvedTimeZone: string | undefined,
): Intl.DateTimeFormat {
  if (resolvedTimeZone === undefined) {
    return getHostWallPartsState().formatter
  }
  return (
    getOrCreateTimeZoneFormatter(resolvedTimeZone) ??
    getHostWallPartsState().formatter
  )
}

function readWallDateTimePartsWithFormatter(
  epochMs: number,
  formatter: Intl.DateTimeFormat,
): WallDateTimeParts {
  const instant = new Date(epochMs)
  const formattedParts = formatter.formatToParts(instant)
  let year = 0
  let month = 0
  let day = 0
  let hour = 0
  let minute = 0
  let second = 0
  let isBc = false

  for (const part of formattedParts) {
    switch (part.type) {
      case "year":
        year = Number(part.value)
        break
      case "month":
        month = Number(part.value)
        break
      case "day":
        day = Number(part.value)
        break
      case "hour":
        hour = Number(part.value)
        break
      case "minute":
        minute = Number(part.value)
        break
      case "second":
        second = Number(part.value)
        break
      case "era":
        isBc = part.value === "BC"
        break
      default:
        break
    }
  }

  if (isBc) {
    year = 1 - year
  }
  if (hour === 24) {
    hour = 0
  }

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    millisecond: instant.getUTCMilliseconds(),
  }
}

/**
 * Reads wall-clock `{ year, month, day, hour, minute, second, millisecond }`
 * exclusively through a bounded-cache (`MAX_FORMATTER_CACHE_SIZE = 64`)
 * `Intl.DateTimeFormat.formatToParts` formatter (`hourCycle: "h23"`,
 * normalizing `hour === 24` to `0`). Returns `undefined` for invalid `Date`
 * inputs without throwing `RangeError`, and never reads host-timezone `Date`
 * getters when `timeZone` is active.
 */
export function getWallDateTimeParts(
  date: Date,
  timeZone?: string,
): WallDateTimeParts | undefined {
  if (!isValidDate(date)) {
    return undefined
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const formatter = getWallPartsFormatterForResolvedZone(resolvedTimeZone)
  return readWallDateTimePartsWithFormatter(
    Date.prototype.getTime.call(date),
    formatter,
  )
}

function isWithinTimeClip(epochMs: number): boolean {
  return (
    Number.isFinite(epochMs) &&
    epochMs >= -MAX_TIME_CLIP_MS &&
    epochMs <= MAX_TIME_CLIP_MS
  )
}

function clampProbeMs(epochMs: number): number {
  if (epochMs < PROBE_MIN_MS) {
    return PROBE_MIN_MS
  }
  if (epochMs > PROBE_MAX_MS) {
    return PROBE_MAX_MS
  }
  return epochMs
}

function isProlepticGregorianLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInProlepticGregorianMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isProlepticGregorianLeapYear(year) ? 29 : 28
    case 4:
    case 6:
    case 9:
    case 11:
      return 30
    default:
      return 31
  }
}

// Howard Hinnant's exact proleptic Gregorian civil-to-days algorithm (days since 1970-01-01).
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year
  const era = Math.floor(y / 400)
  const yoe = y - era * 400
  const doy =
    Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146_097 + doe - 719_468
}

function wallPartsToUtcMsBounded(
  parts: WallDateTimeInput,
  maxAbsMs: number,
): number | undefined {
  const { year, month, day } = parts
  const hour = parts.hour ?? 0
  const minute = parts.minute ?? 0
  const second = parts.second ?? 0
  const millisecond = parts.millisecond ?? 0

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    !Number.isInteger(second) ||
    !Number.isInteger(millisecond)
  ) {
    return undefined
  }

  if (
    year < MIN_PROLEPTIC_YEAR ||
    year > MAX_PROLEPTIC_YEAR ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInProlepticGregorianMonth(year, month) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59 ||
    millisecond < 0 ||
    millisecond > 999
  ) {
    return undefined
  }

  const utcMs =
    daysFromCivil(year, month, day) * MS_PER_DAY +
    hour * MS_PER_HOUR +
    minute * MS_PER_MINUTE +
    second * MS_PER_SECOND +
    millisecond

  if (!Number.isFinite(utcMs) || utcMs < -maxAbsMs || utcMs > maxAbsMs) {
    return undefined
  }

  return utcMs === 0 ? 0 : utcMs
}

/**
 * Converts validated wall-clock date/time parts into a UTC epoch timestamp
 * (ms) without remapping years `0..99` to `1900..1999`, returning `undefined`
 * on non-integer fields, calendar overflow, or values outside `TimeClip`.
 */
export function wallPartsToUtcMs(parts: WallDateTimeInput): number | undefined {
  return wallPartsToUtcMsBounded(parts, MAX_TIME_CLIP_MS)
}

function getOffsetMsAt(
  epochMs: number,
  formatter: Intl.DateTimeFormat,
): number {
  const clampedMs = clampProbeMs(epochMs)
  const wallParts = readWallDateTimePartsWithFormatter(clampedMs, formatter)
  const wallUtcMs = wallPartsToUtcMsBounded(wallParts, MAX_INTERNAL_WALL_MS)
  if (wallUtcMs === undefined) {
    return 0
  }
  return wallUtcMs - clampedMs
}

function roundTripsToWallMs(
  candidateMs: number,
  targetWallMs: number,
  formatter: Intl.DateTimeFormat,
): boolean {
  if (!isWithinTimeClip(candidateMs)) {
    return false
  }
  const actualParts = readWallDateTimePartsWithFormatter(candidateMs, formatter)
  return (
    wallPartsToUtcMsBounded(actualParts, MAX_INTERNAL_WALL_MS) === targetWallMs
  )
}

function isDifferentCalendarDay(
  epochMs: number,
  requested: WallDateParts,
  formatter: Intl.DateTimeFormat,
): boolean {
  if (!isWithinTimeClip(epochMs)) {
    return true
  }
  const resolved = readWallDateTimePartsWithFormatter(epochMs, formatter)
  return (
    resolved.year !== requested.year ||
    resolved.month !== requested.month ||
    resolved.day !== requested.day
  )
}

/**
 * Hardened `±24 h` TC39 Temporal-aligned wall date-time resolver supporting
 * all four **DST Disambiguation** policies (`"compatible"` default,
 * `"earlier"`, `"later"`, `"reject"`). Produces bit-identical results across
 * host time zones without constructing `TZDate` or reading host `Date` getters.
 */
export function resolveWallDateTime(
  parts: WallDateTimeInput,
  options?: ResolveWallDateTimeOptions,
): ResolveWallDateTimeResult {
  const targetWallMs = wallPartsToUtcMsBounded(parts, MAX_INTERNAL_WALL_MS)
  if (targetWallMs === undefined) {
    return INVALID_RESOLUTION
  }

  const resolvedTimeZone = normalizeTimeZone(options?.timeZone)
  const disambiguation: DstDisambiguation =
    options?.disambiguation ?? "compatible"
  const formatter = getWallPartsFormatterForResolvedZone(resolvedTimeZone)

  const beforeOffset = getOffsetMsAt(targetWallMs - MS_PER_DAY, formatter)
  const afterOffset = getOffsetMsAt(targetWallMs + MS_PER_DAY, formatter)

  const candidateEpochs: number[] = []
  const candBefore = targetWallMs - beforeOffset
  if (roundTripsToWallMs(candBefore, targetWallMs, formatter)) {
    candidateEpochs.push(candBefore)
  }

  if (afterOffset !== beforeOffset) {
    const candAfter = targetWallMs - afterOffset
    if (
      candAfter !== candBefore &&
      roundTripsToWallMs(candAfter, targetWallMs, formatter)
    ) {
      candidateEpochs.push(candAfter)
    }
  }

  if (candidateEpochs.length === 1) {
    const epochMs = candidateEpochs[0]
    const date = new Date(epochMs)
    return {
      status: "unique",
      epochMs,
      date,
      candidates: [date],
      rejected: false,
    }
  }

  if (candidateEpochs.length === 2) {
    const firstMs = Math.min(candidateEpochs[0], candidateEpochs[1])
    const secondMs = Math.max(candidateEpochs[0], candidateEpochs[1])
    const firstDate = new Date(firstMs)
    const secondDate = new Date(secondMs)
    const candidates: readonly [Date, Date] = [firstDate, secondDate]

    if (disambiguation === "reject") {
      return {
        status: "ambiguous",
        epochMs: undefined,
        date: undefined,
        candidates,
        rejected: true,
      }
    }

    const chosenMs = disambiguation === "later" ? secondMs : firstMs
    const chosenDate = disambiguation === "later" ? secondDate : firstDate
    return {
      status: "ambiguous",
      epochMs: chosenMs,
      date: chosenDate,
      candidates,
      rejected: false,
    }
  }

  // Zero valid round-trips -> nonexistent spring-forward gap or skipped dateline day.
  const forwardMs = targetWallMs - beforeOffset
  const backwardMs = targetWallMs - afterOffset

  if (!isWithinTimeClip(forwardMs) && !isWithinTimeClip(backwardMs)) {
    return INVALID_RESOLUTION
  }

  if (disambiguation === "reject") {
    return {
      status: "nonexistent",
      epochMs: undefined,
      date: undefined,
      candidates: EMPTY_CANDIDATES,
      rejected: true,
      skippedDay: isDifferentCalendarDay(forwardMs, parts, formatter),
    }
  }

  const shiftedMs = disambiguation === "earlier" ? backwardMs : forwardMs
  if (!isWithinTimeClip(shiftedMs)) {
    return INVALID_RESOLUTION
  }

  return {
    status: "nonexistent",
    epochMs: shiftedMs,
    date: new Date(shiftedMs),
    candidates: EMPTY_CANDIDATES,
    rejected: false,
    skippedDay: isDifferentCalendarDay(shiftedMs, parts, formatter),
  }
}

interface BisectedDstTransition {
  readonly gap?: DstGap | undefined
  readonly fold?: DstFold | undefined
}

function bisectDstTransitionInRange(
  rangeStartMs: number,
  rangeEndMs: number,
  startOffsetMs: number,
  endOffsetMs: number,
  dayStartUtcMs: number,
  dayEndUtcMs: number,
  formatter: Intl.DateTimeFormat,
): BisectedDstTransition | undefined {
  if (startOffsetMs === endOffsetMs) {
    return undefined
  }

  let loSec = Math.floor(rangeStartMs / MS_PER_SECOND)
  let hiSec = Math.ceil(rangeEndMs / MS_PER_SECOND)
  while (hiSec - loSec > 1) {
    const midSec = Math.floor((loSec + hiSec) / 2)
    if (getOffsetMsAt(midSec * MS_PER_SECOND, formatter) === startOffsetMs) {
      loSec = midSec
    } else {
      hiSec = midSec
    }
  }

  const transitionMs = hiSec * MS_PER_SECOND
  const beforeOffset = startOffsetMs
  const afterOffset = getOffsetMsAt(transitionMs, formatter)

  if (afterOffset > beforeOffset) {
    const gapWallStartMs = transitionMs + beforeOffset
    const gapWallEndMs = transitionMs + afterOffset
    const clampedStartMs = Math.max(gapWallStartMs, dayStartUtcMs)
    const clampedEndMs = Math.min(gapWallEndMs, dayEndUtcMs)

    if (clampedStartMs >= clampedEndMs) {
      return undefined
    }

    return {
      gap: Object.freeze({
        startSecond: Math.floor(
          (clampedStartMs - dayStartUtcMs) / MS_PER_SECOND,
        ),
        endSecond: Math.ceil((clampedEndMs - dayStartUtcMs) / MS_PER_SECOND),
      }),
    }
  }

  if (afterOffset < beforeOffset) {
    const foldWallStartMs = transitionMs + afterOffset
    const foldWallEndMs = transitionMs + beforeOffset
    const clampedStartMs = Math.max(foldWallStartMs, dayStartUtcMs)
    const clampedEndMs = Math.min(foldWallEndMs, dayEndUtcMs)

    if (clampedStartMs >= clampedEndMs) {
      return undefined
    }

    return {
      fold: Object.freeze({
        startSecond: Math.floor(
          (clampedStartMs - dayStartUtcMs) / MS_PER_SECOND,
        ),
        endSecond: Math.ceil((clampedEndMs - dayStartUtcMs) / MS_PER_SECOND),
        transitionMs,
        beforeOffsetMs: beforeOffset,
        afterOffsetMs: afterOffset,
      }),
    }
  }

  return undefined
}

function getDstEnvelopeForDay(
  ymd: WallDateParts,
  timeZone?: string,
): CachedDayDstEnvelope {
  const dayStartUtcMs = wallPartsToUtcMs({
    year: ymd.year,
    month: ymd.month,
    day: ymd.day,
    hour: 0,
    minute: 0,
    second: 0,
    millisecond: 0,
  })
  if (dayStartUtcMs === undefined) {
    return EMPTY_DAY_DST_ENVELOPE
  }

  const resolvedTimeZone = normalizeTimeZone(timeZone)
  let cacheKey: string
  let hostFormatter: Intl.DateTimeFormat | undefined
  if (resolvedTimeZone === undefined) {
    const hostState = getHostWallPartsState()
    cacheKey = `${ymd.year}-${ymd.month}-${ymd.day}|${hostState.cacheKey}`
    hostFormatter = hostState.formatter
  } else {
    cacheKey = `${ymd.year}-${ymd.month}-${ymd.day}|${resolvedTimeZone}`
  }

  const cached = getLruMapEntry(dstDayEnvelopeCache, cacheKey)
  if (cached !== undefined) {
    return cached
  }

  const formatter =
    hostFormatter ?? getWallPartsFormatterForResolvedZone(resolvedTimeZone)
  const dayEndUtcMs = dayStartUtcMs + MS_PER_DAY
  const envelopeStartMs = clampProbeMs(dayStartUtcMs - ENVELOPE_BEFORE_MS)
  const envelopeEndMs = clampProbeMs(dayEndUtcMs + ENVELOPE_AFTER_MS)
  const envelopeMidMs = clampProbeMs(envelopeStartMs + ENVELOPE_HALF_MS)

  const startOffset = getOffsetMsAt(envelopeStartMs, formatter)
  const midOffset = getOffsetMsAt(envelopeMidMs, formatter)
  const endOffset = getOffsetMsAt(envelopeEndMs, formatter)

  const gaps: DstGap[] = []
  const folds: DstFold[] = []

  const appendTransition = (transition: BisectedDstTransition | undefined) => {
    if (transition === undefined) {
      return
    }
    if (transition.gap !== undefined) {
      const previous = gaps[gaps.length - 1]
      if (
        previous !== undefined &&
        transition.gap.startSecond <= previous.endSecond
      ) {
        gaps[gaps.length - 1] = Object.freeze({
          startSecond: previous.startSecond,
          endSecond: Math.max(previous.endSecond, transition.gap.endSecond),
        })
      } else {
        gaps.push(transition.gap)
      }
    }
    if (transition.fold !== undefined) {
      folds.push(transition.fold)
    }
  }

  appendTransition(
    bisectDstTransitionInRange(
      envelopeStartMs,
      envelopeMidMs,
      startOffset,
      midOffset,
      dayStartUtcMs,
      dayEndUtcMs,
      formatter,
    ),
  )
  appendTransition(
    bisectDstTransitionInRange(
      envelopeMidMs,
      envelopeEndMs,
      midOffset,
      endOffset,
      dayStartUtcMs,
      dayEndUtcMs,
      formatter,
    ),
  )

  const result: CachedDayDstEnvelope =
    gaps.length === 0 && folds.length === 0
      ? EMPTY_DAY_DST_ENVELOPE
      : Object.freeze({
          gaps: gaps.length === 0 ? EMPTY_DST_GAPS : Object.freeze(gaps),
          folds: folds.length === 0 ? EMPTY_DST_FOLDS : Object.freeze(folds),
        })
  setBoundedMapEntry(
    dstDayEnvelopeCache,
    cacheKey,
    result,
    MAX_DST_GAP_CACHE_SIZE,
  )
  return result
}

/**
 * Envelope spring-forward gap detector for a calendar day `(year, month, day)`.
 * Probes `[UTC(J) - 14 h, UTC(J+1) + 12 h]` split at the `+25 h` midpoint
 * (handling up to two transitions), bisects to second precision whenever
 * `offsetMs(a) !== offsetMs(b)`, intersects `[T + beforeOffset, T + afterOffset)`
 * with `[day0, day1)`, and shares a bounded LRU cache
 * (`MAX_DST_GAP_CACHE_SIZE = 128`) with `getDstFoldsForDay`.
 */
export function getDstGapsForDay(
  ymd: WallDateParts,
  timeZone?: string,
): readonly DstGap[] {
  return getDstEnvelopeForDay(ymd, timeZone).gaps
}

/**
 * Envelope fall-back fold detector for a calendar day `(year, month, day)`.
 * Shares the cached `±25 h` envelope bisection and 128-entry LRU cache with
 * `getDstGapsForDay` (zero extra `Intl` calls) to emit repeated wall-time
 * intervals `[T + afterOffset, T + beforeOffset)` intersected with `[day0, day1)`.
 */
export function getDstFoldsForDay(
  ymd: WallDateParts,
  timeZone?: string,
): readonly DstFold[] {
  return getDstEnvelopeForDay(ymd, timeZone).folds
}
