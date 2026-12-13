"use client"

import { TZDate, type Matcher } from "react-day-picker"

import { areDatesEqual } from "@/components/ui/shadcn-extended/selection-commit"
import {
  getWallDateTimeParts,
  isValidDate,
  normalizeTimeZone,
  resolveWallDateTime,
  wallPartsToUtcMs,
  type DstGap,
  type WallDateParts,
  type WallDateTimeParts,
} from "@shadcn-extended/time/dst"
import { warnDevOnce } from "@/lib/runtime-primitives"
import {
  DEFAULT_TIME_PICKER_LABELS,
  areTimePartsEqual,
  pad2,
  resolveTimePickerLabels,
  timePartsToSeconds,
  type TimeGranularity,
  type TimeIntlHourCycle,
  type TimeParts,
  type TimePickerLabels,
} from "@shadcn-extended/time/format"

const warnedFormValueFormats = new Set<string>()
const warnedExternalTimeInput = new Set<string>()

// ---------------------------------------------------------------------------
// Public Domain Types, Draft Model, DST & Form-Value Helpers
// ---------------------------------------------------------------------------

/** Explicit fold choice (`"earlier"` or `"later"`) during an ambiguous fall-back DST transition. */
export type AmbiguousOccurrence = "earlier" | "later"

export interface DateTimeDraft {
  readonly ymd: WallDateParts | null
  readonly wallTime: TimeParts | null
  readonly occurrencePreference: AmbiguousOccurrence | null
  readonly resolvedDate: Date | undefined
  readonly rejectedNonexistent?: boolean | undefined
}

/** Public snapshot of the active **Partial Selection** or resolved date-time draft. */
export interface DateTimeSelectionDraft {
  readonly ymd: WallDateParts | null
  readonly wallTime: TimeParts | null
  readonly occurrencePreference: AmbiguousOccurrence | null
  readonly resolvedDate: Date | undefined
  readonly isPartial: boolean
}

/** Resolution status emitted by **DST Disambiguation** for the selected calendar date and **Wall Time**. */
export type DateTimeDstStatus =
  "unique" | "ambiguous" | "shifted" | "rejected-nonexistent"

/** Active DST transition diagnostics and fold candidate instants for the selected date-time. */
export interface DateTimeDstState {
  readonly status: DateTimeDstStatus
  readonly ambiguousCandidates?: readonly [Date, Date] | undefined
}

/** Form serialization format (`"iso-utc"`, `"iso-offset"`, or custom formatter) for `<DateTimePicker>`. */
export type DateTimeFormValueFormat =
  | "iso-utc"
  | "iso-offset"
  | ((value: Date, ctx: { readonly timeZone?: string | undefined }) => string)

/** Localizable labels, tab titles, DST notices, and validation errors for date-time pickers. */
export interface DateTimePickerLabels extends TimePickerLabels {
  readonly calendar?: string | undefined
  readonly dateTab?: string | undefined
  readonly timeTab?: string | undefined
  readonly incompleteDateTimeError?: string | undefined
  readonly dstAmbiguous?: string | undefined
  readonly dstEarlierOccurrence?: string | undefined
  readonly dstLaterOccurrence?: string | undefined
  readonly dstShifted?: string | undefined
  readonly dstRejectedNonexistent?: string | undefined
}

export const DEFAULT_DATE_TIME_PICKER_LABELS: Readonly<
  Required<DateTimePickerLabels>
> = Object.freeze({
  ...DEFAULT_TIME_PICKER_LABELS,
  openPicker: "Open date and time picker",
  calendar: "Calendar",
  dateTab: "Date",
  timeTab: "Time",
  incompleteDateTimeError: "Select both date and time",
  dstAmbiguous: "Ambiguous time during daylight saving transition",
  dstEarlierOccurrence: "Earlier occurrence",
  dstLaterOccurrence: "Later occurrence",
  dstShifted: "Time adjusted for daylight saving transition",
  dstRejectedNonexistent: "Selected time does not exist on this date",
})

export function resolveDateTimePickerLabels(
  overrides?: DateTimePickerLabels,
): Readonly<Required<DateTimePickerLabels>> {
  if (overrides === undefined) {
    return DEFAULT_DATE_TIME_PICKER_LABELS
  }
  const base = resolveTimePickerLabels(overrides)
  return {
    ...base,
    openPicker:
      overrides.openPicker ?? DEFAULT_DATE_TIME_PICKER_LABELS.openPicker,
    calendar: overrides.calendar ?? DEFAULT_DATE_TIME_PICKER_LABELS.calendar,
    dateTab: overrides.dateTab ?? DEFAULT_DATE_TIME_PICKER_LABELS.dateTab,
    timeTab: overrides.timeTab ?? DEFAULT_DATE_TIME_PICKER_LABELS.timeTab,
    incompleteDateTimeError:
      overrides.incompleteDateTimeError ??
      DEFAULT_DATE_TIME_PICKER_LABELS.incompleteDateTimeError,
    dstAmbiguous:
      overrides.dstAmbiguous ?? DEFAULT_DATE_TIME_PICKER_LABELS.dstAmbiguous,
    dstEarlierOccurrence:
      overrides.dstEarlierOccurrence ??
      DEFAULT_DATE_TIME_PICKER_LABELS.dstEarlierOccurrence,
    dstLaterOccurrence:
      overrides.dstLaterOccurrence ??
      DEFAULT_DATE_TIME_PICKER_LABELS.dstLaterOccurrence,
    dstShifted:
      overrides.dstShifted ?? DEFAULT_DATE_TIME_PICKER_LABELS.dstShifted,
    dstRejectedNonexistent:
      overrides.dstRejectedNonexistent ??
      DEFAULT_DATE_TIME_PICKER_LABELS.dstRejectedNonexistent,
  }
}

export const EMPTY_DATETIME_DRAFT: DateTimeDraft = Object.freeze({
  ymd: null,
  wallTime: null,
  occurrencePreference: null,
  resolvedDate: undefined,
})

export function areWallDatesEqual(
  a: WallDateParts | null | undefined,
  b: WallDateParts | null | undefined,
): boolean {
  if (a == null || b == null) {
    return (a ?? null) === (b ?? null)
  }
  return a.year === b.year && a.month === b.month && a.day === b.day
}

export function compareWallDates(a: WallDateParts, b: WallDateParts): number {
  if (a.year !== b.year) {
    return a.year - b.year
  }
  if (a.month !== b.month) {
    return a.month - b.month
  }
  return a.day - b.day
}

export function areDateTimeDraftsEqual(
  a: DateTimeDraft,
  b: DateTimeDraft,
): boolean {
  if (a === b) {
    return true
  }
  return (
    areWallDatesEqual(a.ymd, b.ymd) &&
    areTimePartsEqual(a.wallTime, b.wallTime) &&
    a.occurrencePreference === b.occurrencePreference &&
    Boolean(a.rejectedNonexistent) === Boolean(b.rejectedNonexistent) &&
    areDatesEqual(a.resolvedDate, b.resolvedDate)
  )
}

export function isDateTimeDraftEmpty(draft: DateTimeDraft): boolean {
  return (
    draft.ymd === null &&
    draft.wallTime === null &&
    !isValidDate(draft.resolvedDate)
  )
}

export function isDateTimeDraftPartial(draft: DateTimeDraft): boolean {
  return !isDateTimeDraftEmpty(draft) && !isValidDate(draft.resolvedDate)
}

export function toPublicSelectionDraft(
  draft: DateTimeDraft,
): DateTimeSelectionDraft {
  return Object.freeze({
    ymd: draft.ymd,
    wallTime: draft.wallTime,
    occurrencePreference: draft.occurrencePreference,
    resolvedDate: draft.resolvedDate,
    isPartial: isDateTimeDraftPartial(draft),
  })
}

/**
 * Wraps a resolved UTC epoch timestamp as a read-only `TZDate` when a valid
 * `timeZone` is active, or a native `Date` otherwise. Never constructs
 * wall-clock `new TZDate(y, m, d, ...)`.
 */
export function createEmittedDate(
  epochMs: number,
  resolvedTimeZone: string | undefined,
): Date {
  return resolvedTimeZone !== undefined
    ? new TZDate(epochMs, resolvedTimeZone)
    : new Date(epochMs)
}

export function detectOccurrencePreference(
  epochMs: number,
  wall: WallDateTimeParts,
  resolvedTimeZone: string | undefined,
): AmbiguousOccurrence | null {
  const probe = resolveWallDateTime(
    {
      year: wall.year,
      month: wall.month,
      day: wall.day,
      hour: wall.hour,
      minute: wall.minute,
      second: wall.second,
      millisecond: wall.millisecond,
    },
    { timeZone: resolvedTimeZone, disambiguation: "compatible" },
  )
  if (probe.status !== "ambiguous") {
    return null
  }
  if (probe.candidates[1].getTime() === epochMs) {
    return "later"
  }
  if (probe.candidates[0].getTime() === epochMs) {
    return "earlier"
  }
  return null
}

/**
 * Creates a `DateTimeDraft` from an existing valid `Date` instant without
 * mutating its timestamp or truncating out-of-grid seconds/milliseconds.
 */
export function createDateTimeDraftFromDate(
  date: Date,
  timeZone?: string,
  preservedIntent?: {
    readonly ymd: WallDateParts
    readonly wallTime: TimeParts
    readonly occurrencePreference: AmbiguousOccurrence | null
  },
): DateTimeDraft {
  if (!isValidDate(date)) {
    return EMPTY_DATETIME_DRAFT
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const epochMs = date.getTime()
  const emitted = createEmittedDate(epochMs, resolvedTimeZone)
  const wall = getWallDateTimeParts(emitted, resolvedTimeZone)
  if (wall === undefined) {
    return EMPTY_DATETIME_DRAFT
  }
  if (preservedIntent !== undefined) {
    return Object.freeze({
      ymd: preservedIntent.ymd,
      wallTime: preservedIntent.wallTime,
      occurrencePreference: preservedIntent.occurrencePreference,
      resolvedDate: emitted,
    })
  }
  const ymd: WallDateParts = Object.freeze({
    year: wall.year,
    month: wall.month,
    day: wall.day,
  })
  const wallTime: TimeParts = Object.freeze({
    hour: wall.hour,
    minute: wall.minute,
    second: wall.second,
  })
  const occurrencePreference = detectOccurrencePreference(
    epochMs,
    wall,
    resolvedTimeZone,
  )
  return Object.freeze({
    ymd,
    wallTime,
    occurrencePreference,
    resolvedDate: emitted,
  })
}

export interface DateTimeWallYearMonth {
  readonly year: number
  /** 1-based calendar month (`1` .. `12`). */
  readonly month: number
}

export function toDateTimeWallYearMonth(
  date: Date | undefined,
  resolvedTimeZone: string | undefined,
): DateTimeWallYearMonth | undefined {
  if (!isValidDate(date)) {
    return undefined
  }
  const parts = getWallDateTimeParts(date, resolvedTimeZone)
  return parts !== undefined
    ? { year: parts.year, month: parts.month }
    : undefined
}

/**
 * Reprojects a resolved `DateTimeDraft` into `timeZone` when its embedded
 * `resolvedDate` belongs to a different zone, preserving same-zone wall intent
 * (e.g. spring-forward shifted wall time) intact.
 */
export function reprojectResolvedDateTimeDraft(
  draft: DateTimeDraft,
  timeZone: string | undefined,
): DateTimeDraft {
  if (!isValidDate(draft.resolvedDate)) {
    return draft
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const currentZone =
    draft.resolvedDate instanceof TZDate
      ? draft.resolvedDate.timeZone
      : undefined
  if (currentZone === resolvedTimeZone) {
    return draft
  }
  return createDateTimeDraftFromDate(draft.resolvedDate, resolvedTimeZone)
}

export function createNoonAnchorForYmd(
  ymd: WallDateParts,
  resolvedTimeZone: string | undefined,
): Date | undefined {
  const resolved = resolveWallDateTime(
    {
      year: ymd.year,
      month: ymd.month,
      day: ymd.day,
      hour: 12,
      minute: 0,
      second: 0,
      millisecond: 0,
    },
    { timeZone: resolvedTimeZone, disambiguation: "compatible" },
  )
  if (resolved.epochMs !== undefined) {
    return createEmittedDate(resolved.epochMs, resolvedTimeZone)
  }
  return undefined
}

export function isTimeInDstGaps(
  parts: TimeParts,
  gaps: readonly DstGap[],
): boolean {
  if (gaps.length === 0) {
    return false
  }
  const sec = timePartsToSeconds(parts)
  for (const gap of gaps) {
    if (sec >= gap.startSecond && sec < gap.endSecond) {
      return true
    }
  }
  return false
}

export interface DateTimeBoundsOptions {
  readonly minDateTime?: Date | undefined
  readonly maxDateTime?: Date | undefined
}

export function isDateTimeWithinBounds(
  date: Date | undefined,
  bounds?: DateTimeBoundsOptions,
): boolean {
  if (!isValidDate(date)) {
    return false
  }
  const ms = date.getTime()
  if (isValidDate(bounds?.minDateTime) && ms < bounds.minDateTime.getTime()) {
    return false
  }
  if (isValidDate(bounds?.maxDateTime) && ms > bounds.maxDateTime.getTime()) {
    return false
  }
  return true
}

function getDayOfWeekFromWallDate(ymd: WallDateParts): number {
  const probe = new Date(0)
  probe.setUTCFullYear(ymd.year, ymd.month - 1, ymd.day)
  probe.setUTCHours(12, 0, 0, 0)
  return probe.getUTCDay()
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

/**
 * Evaluates `react-day-picker` `Matcher | Matcher[]` disabled matchers in the
 * normalized `timeZone` without leaking host-timezone `Date` getters.
 */
export function isDateDisabledByMatcher(
  date: Date,
  matcher: Matcher | Matcher[] | undefined,
  timeZone?: string,
): boolean {
  if (matcher === undefined || !isValidDate(date)) {
    return false
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const targetYmd = getWallDateTimeParts(date, resolvedTimeZone)
  if (targetYmd === undefined) {
    return false
  }

  const matchers: readonly Matcher[] = Array.isArray(matcher)
    ? matcher
    : [matcher]

  for (const entry of matchers) {
    if (typeof entry === "boolean") {
      if (entry) {
        return true
      }
      continue
    }
    if (typeof entry === "function") {
      if (entry(createEmittedDate(date.getTime(), resolvedTimeZone))) {
        return true
      }
      continue
    }
    if (entry instanceof Date) {
      const mYmd = getWallDateTimeParts(entry, resolvedTimeZone)
      if (mYmd !== undefined && compareWallDates(targetYmd, mYmd) === 0) {
        return true
      }
      continue
    }
    if (Array.isArray(entry)) {
      for (const candidate of entry) {
        if (candidate instanceof Date) {
          const mYmd = getWallDateTimeParts(candidate, resolvedTimeZone)
          if (mYmd !== undefined && compareWallDates(targetYmd, mYmd) === 0) {
            return true
          }
        }
      }
      continue
    }
    if (!isObjectRecord(entry)) {
      continue
    }

    if ("dayOfWeek" in entry) {
      const dow = getDayOfWeekFromWallDate(targetYmd)
      const raw = entry.dayOfWeek
      if (Array.isArray(raw)) {
        if (raw.includes(dow)) {
          return true
        }
      } else if (raw === dow) {
        return true
      }
      continue
    }

    if ("before" in entry && "after" in entry) {
      const beforeDate = entry.before instanceof Date ? entry.before : undefined
      const afterDate = entry.after instanceof Date ? entry.after : undefined
      const beforeYmd =
        beforeDate !== undefined
          ? getWallDateTimeParts(beforeDate, resolvedTimeZone)
          : undefined
      const afterYmd =
        afterDate !== undefined
          ? getWallDateTimeParts(afterDate, resolvedTimeZone)
          : undefined
      if (
        beforeDate !== undefined &&
        afterDate !== undefined &&
        beforeYmd !== undefined &&
        afterYmd !== undefined
      ) {
        const isClosed = beforeDate.getTime() > afterDate.getTime()
        const isBefore = compareWallDates(targetYmd, beforeYmd) < 0
        const isAfter = compareWallDates(targetYmd, afterYmd) > 0
        if (isClosed ? isAfter && isBefore : isBefore || isAfter) {
          return true
        }
      }
      continue
    }

    if ("before" in entry && entry.before instanceof Date) {
      const beforeYmd = getWallDateTimeParts(entry.before, resolvedTimeZone)
      if (
        beforeYmd !== undefined &&
        compareWallDates(targetYmd, beforeYmd) < 0
      ) {
        return true
      }
      continue
    }

    if ("after" in entry && entry.after instanceof Date) {
      const afterYmd = getWallDateTimeParts(entry.after, resolvedTimeZone)
      if (afterYmd !== undefined && compareWallDates(targetYmd, afterYmd) > 0) {
        return true
      }
      continue
    }

    if ("from" in entry) {
      const fromYmd =
        entry.from instanceof Date
          ? getWallDateTimeParts(entry.from, resolvedTimeZone)
          : undefined
      const toYmd =
        entry.to instanceof Date
          ? getWallDateTimeParts(entry.to, resolvedTimeZone)
          : undefined
      if (fromYmd !== undefined && toYmd !== undefined) {
        const [lo, hi] =
          compareWallDates(fromYmd, toYmd) <= 0
            ? [fromYmd, toYmd]
            : [toYmd, fromYmd]
        if (
          compareWallDates(targetYmd, lo) >= 0 &&
          compareWallDates(targetYmd, hi) <= 0
        ) {
          return true
        }
      } else if (
        toYmd !== undefined &&
        compareWallDates(targetYmd, toYmd) === 0
      ) {
        return true
      } else if (
        fromYmd !== undefined &&
        compareWallDates(targetYmd, fromYmd) === 0
      ) {
        return true
      }
    }
  }

  return false
}

function pad3(n: number): string {
  return String(n).padStart(3, "0")
}

function formatIsoYear(year: number): string {
  if (year < 0) {
    return `-${String(Math.abs(year)).padStart(6, "0")}`
  }
  if (year > 9999) {
    return `+${String(year).padStart(6, "0")}`
  }
  return String(year).padStart(4, "0")
}

/**
 * Formats a committed `Date` for native `<form>` submission:
 * - `"iso-utc"` (default): `Date.prototype.toISOString.call(value)`
 * - `"iso-offset"`: ISO-8601 with explicit offset derived via `Intl.formatToParts`
 *   (requires valid `timeZone`; emits `warnDevOnce` and falls back to `"iso-utc"` if absent)
 * - custom render-pure function: `(value, { timeZone }) => string`
 * - Rejects `"iso-local"` with `warnDevOnce` fallback to `"iso-utc"`.
 */
export function formatDateTimeFormValue(
  value: Date | undefined,
  formValueFormat: DateTimeFormValueFormat = "iso-utc",
  timeZone?: string,
): string {
  if (!isValidDate(value)) {
    return ""
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)

  if (typeof formValueFormat === "function") {
    return formValueFormat(value, { timeZone: resolvedTimeZone })
  }

  if (formValueFormat === "iso-utc") {
    return Date.prototype.toISOString.call(value)
  }

  if (formValueFormat === "iso-offset") {
    if (resolvedTimeZone === undefined) {
      warnDevOnce(
        warnedFormValueFormats,
        "iso-offset-missing-timezone",
        '[shadcn-extended] DateTimePicker formValueFormat="iso-offset" requires a valid timeZone prop; falling back to "iso-utc".',
      )
      return Date.prototype.toISOString.call(value)
    }

    const wall = getWallDateTimeParts(value, resolvedTimeZone)
    if (wall === undefined) {
      return Date.prototype.toISOString.call(value)
    }
    const wallUtcMs = wallPartsToUtcMs(wall)
    if (wallUtcMs === undefined) {
      return Date.prototype.toISOString.call(value)
    }
    const offsetMs = wallUtcMs - value.getTime()
    const sign = offsetMs < 0 ? "-" : "+"
    const absSeconds = Math.round(Math.abs(offsetMs) / 1_000)
    const offHours = Math.floor(absSeconds / 3_600)
    const offMinutes = Math.floor((absSeconds % 3_600) / 60)
    const offSeconds = absSeconds % 60
    const offsetStr =
      offSeconds !== 0
        ? `${sign}${pad2(offHours)}:${pad2(offMinutes)}:${pad2(offSeconds)}`
        : `${sign}${pad2(offHours)}:${pad2(offMinutes)}`
    const msSuffix = wall.millisecond > 0 ? `.${pad3(wall.millisecond)}` : ""
    return `${formatIsoYear(wall.year)}-${pad2(wall.month)}-${pad2(wall.day)}T${pad2(wall.hour)}:${pad2(wall.minute)}:${pad2(wall.second)}${msSuffix}${offsetStr}`
  }

  warnDevOnce(
    warnedFormValueFormats,
    `unsupported-format:${String(formValueFormat)}`,
    `[shadcn-extended] DateTimePicker formValueFormat ${JSON.stringify(formValueFormat)} is not supported (use "iso-utc", "iso-offset", or a pure formatter function); falling back to "iso-utc".`,
  )
  return Date.prototype.toISOString.call(value)
}

export function buildDefaultDateTimeFormatOptions(
  granularity: TimeGranularity,
  intlHourCycle: TimeIntlHourCycle,
): Intl.DateTimeFormatOptions {
  if (granularity === "second") {
    return {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: intlHourCycle,
    }
  }
  if (granularity === "hour") {
    return {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      hourCycle: intlHourCycle,
    }
  }
  return {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: intlHourCycle,
  }
}

export function readCurrentDateInstant(
  getNow?: (() => Date) | undefined,
): Date {
  if (getNow !== undefined) {
    const candidate = getNow()
    if (isValidDate(candidate)) {
      return candidate
    }
  }
  return new Date()
}

export function warnExternalTimeInputOnce(componentName: string): void {
  warnDevOnce(
    warnedExternalTimeInput,
    `${componentName}:external-time-input`,
    `[shadcn-extended] ${componentName}TimeInput is supported only inside Content or inline Panel in v1 and returned null outside them.`,
  )
}

function encodeMatcherNode(value: unknown): unknown {
  if (value === undefined) {
    return { $u: true }
  }
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "number" ||
    typeof value === "string"
  ) {
    return value
  }
  if (typeof value === "function") {
    return null
  }
  if (value instanceof Date) {
    const time = value.getTime()
    return { $d: Number.isNaN(time) ? null : time }
  }
  if (Array.isArray(value)) {
    const result: unknown[] = []
    for (const item of value) {
      const encoded = encodeMatcherNode(item)
      if (encoded === null && item !== null) {
        return null
      }
      result.push(encoded)
    }
    return result
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>
    const keys = Object.keys(record).sort()
    const encoded: Record<string, unknown> = {}
    for (const key of keys) {
      const val = record[key]
      const next = encodeMatcherNode(val)
      if (next === null && val !== null) {
        return null
      }
      encoded[key] = next
    }
    return encoded
  }
  return null
}

function decodeMatcherNode(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(decodeMatcherNode)
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>
    if (Object.hasOwn(record, "$u")) {
      return undefined
    }
    if (Object.hasOwn(record, "$d")) {
      const time = record.$d
      return typeof time === "number" ? new Date(time) : new Date(Number.NaN)
    }
    const decoded: Record<string, unknown> = {}
    for (const key of Object.keys(record)) {
      decoded[key] = decodeMatcherNode(record[key])
    }
    return decoded
  }
  return value
}

/**
 * Serializes a JSON-representable `Matcher | Matcher[]` into a stable key so
 * fresh inline objects (e.g. `disabled={{ dayOfWeek: [0, 6] }}`) keep referential
 * identity across parent renders. Returns `null` when any function matcher is
 * present (falling back to reference identity).
 */
export function serializeMatcherSignature(
  matcher: Matcher | Matcher[] | undefined,
): string | null {
  if (matcher === undefined) {
    return ""
  }
  const encoded = encodeMatcherNode(matcher)
  if (encoded === null) {
    return null
  }
  return JSON.stringify(encoded)
}

export function deserializeMatcherSignature(
  signature: string,
): Matcher | Matcher[] | undefined {
  if (signature.length === 0) {
    return undefined
  }
  return decodeMatcherNode(JSON.parse(signature)) as Matcher | Matcher[]
}

export function areMatchersStructurallyEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (a instanceof Date || b instanceof Date) {
    if (!(a instanceof Date) || !(b instanceof Date)) {
      return false
    }
    return Object.is(a.getTime(), b.getTime())
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false
    }
    for (let i = 0; i < a.length; i += 1) {
      if (!areMatchersStructurallyEqual(a[i], b[i])) {
        return false
      }
    }
    return true
  }
  if (
    a !== null &&
    b !== null &&
    typeof a === "object" &&
    typeof b === "object"
  ) {
    const recA = a as Record<string, unknown>
    const recB = b as Record<string, unknown>
    const keysA = Object.keys(recA)
    const keysB = Object.keys(recB)
    if (keysA.length !== keysB.length) {
      return false
    }
    for (let i = 0; i < keysA.length; i += 1) {
      const key = keysA[i]!
      if (
        !Object.hasOwn(recB, key) ||
        !areMatchersStructurallyEqual(recA[key], recB[key])
      ) {
        return false
      }
    }
    return true
  }
  return false
}
