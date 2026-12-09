"use client"

import { TZDate, type Matcher } from "react-day-picker"

import { areDatesEqual } from "@/components/ui/selection-commit"
import {
  EMPTY_DST_FOLDS,
  EMPTY_DST_GAPS,
  getDstFoldsForDay,
  getDstGapsForDay,
  getWallDateTimeParts,
  isValidDate,
  normalizeTimeZone,
  resolveWallDateTime,
  wallPartsToUtcMs,
  type DstDisambiguation,
  type DstFold,
  type DstGap,
  type ResolveWallDateTimeResult,
  type WallDateParts,
  type WallDateTimeInput,
  type WallDateTimeParts,
} from "@shadcn-extended/time/dst"
import { warnDevOnce } from "@/lib/runtime-primitives"
import {
  DEFAULT_TIME_PICKER_LABELS,
  SECONDS_PER_DAY,
  areTimePartsEqual,
  formatTimeValue,
  pad2,
  parseTimeValue,
  resolveTimeParts,
  resolveTimePickerLabels,
  secondsToTimeParts,
  timePartsToSeconds,
  truncateTimeParts,
  type TimeGranularity,
  type TimeIntlHourCycle,
  type TimeParts,
  type TimePickerLabels,
  type TimeValue,
} from "@shadcn-extended/time/format"
import {
  createTimeGrid,
  nearestEnabledTime,
  stepEnabledTime,
  type TimeDisabledPredicate,
  type TimeGrid,
} from "@shadcn-extended/time/grid"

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

const DST_STATE_UNIQUE: DateTimeDstState = Object.freeze({ status: "unique" })
const DST_STATE_SHIFTED: DateTimeDstState = Object.freeze({ status: "shifted" })
const DST_STATE_REJECTED_NONEXISTENT: DateTimeDstState = Object.freeze({
  status: "rejected-nonexistent",
})

const EMPTY_BOUNDED_CANDIDATES: readonly Date[] = Object.freeze([])
const MS_PER_SECOND = 1_000
const MS_PER_DAY = 86_400_000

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

function detectOccurrencePreference(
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
      const beforeYmd =
        entry.before instanceof Date
          ? getWallDateTimeParts(entry.before, resolvedTimeZone)
          : undefined
      const afterYmd =
        entry.after instanceof Date
          ? getWallDateTimeParts(entry.after, resolvedTimeZone)
          : undefined
      if (beforeYmd !== undefined && afterYmd !== undefined) {
        const isClosed = compareWallDates(beforeYmd, afterYmd) > 0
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

export interface BuildDateTimeDayGridOptions {
  readonly ymd: WallDateParts | null
  readonly timeZone?: string | undefined
  readonly granularity?: TimeGranularity | undefined
  readonly hourStep?: number | undefined
  readonly minuteStep?: number | undefined
  readonly secondStep?: number | undefined
  readonly minTime?: TimeValue | TimeParts | undefined
  readonly maxTime?: TimeValue | TimeParts | undefined
  readonly minDateTime?: Date | undefined
  readonly maxDateTime?: Date | undefined
  readonly isTimeDisabled?: TimeDisabledPredicate | undefined
  readonly disabledDates?: Matcher | Matcher[] | undefined
}

export interface DateTimeDayGridResult {
  readonly grid: TimeGrid
  readonly dstGaps: readonly DstGap[]
  readonly isTimeNonexistent: ((parts: TimeParts) => boolean) | undefined
  readonly dayFullyDisabled: boolean
}

export interface ResolveBoundedWallDateTimeOptions {
  readonly timeZone?: string | undefined
  readonly disambiguation?: DstDisambiguation | undefined
  readonly minDateTime?: Date | undefined
  readonly maxDateTime?: Date | undefined
}

export interface ResolveBoundedWallDateTimeResult {
  readonly resolution: ResolveWallDateTimeResult
  readonly epochMs: number | undefined
  readonly occurrencePreference: AmbiguousOccurrence | null
  readonly outOfBounds: boolean
  readonly inBoundsCandidates: readonly Date[]
}

/**
 * Resolves a wall date-time against `[minDateTime, maxDateTime]` bounds:
 * - On an ambiguous fall-back wall time, auto-selects the sole in-bounds
 *   occurrence when bounds leave 1 legal instant, follows `disambiguation`
 *   when both occurrences are in bounds, and rejects cleanly (`outOfBounds: true`)
 *   when neither occurrence is in bounds.
 * - On unique or shifted nonexistent wall times, rejects cleanly when the
 *   resolved instant falls outside bounds (or when `minDateTime > maxDateTime`).
 */
export function resolveBoundedWallDateTime(
  parts: WallDateTimeInput,
  options: ResolveBoundedWallDateTimeOptions = {},
): ResolveBoundedWallDateTimeResult {
  const resolvedTimeZone = normalizeTimeZone(options.timeZone)
  const disambiguation = options.disambiguation ?? "compatible"
  const minMs = isValidDate(options.minDateTime)
    ? options.minDateTime.getTime()
    : Number.NEGATIVE_INFINITY
  const maxMs = isValidDate(options.maxDateTime)
    ? options.maxDateTime.getTime()
    : Number.POSITIVE_INFINITY

  const resolution = resolveWallDateTime(parts, {
    timeZone: resolvedTimeZone,
    disambiguation,
  })

  if (minMs > maxMs) {
    return {
      resolution,
      epochMs: undefined,
      occurrencePreference: null,
      outOfBounds: true,
      inBoundsCandidates: EMPTY_BOUNDED_CANDIDATES,
    }
  }

  const isInBounds = (ms: number) => ms >= minMs && ms <= maxMs

  if (resolution.status === "ambiguous") {
    const first = resolution.candidates[0]
    const second = resolution.candidates[1]
    const firstIn = isInBounds(first.getTime())
    const secondIn = isInBounds(second.getTime())

    if (!firstIn && !secondIn) {
      return {
        resolution,
        epochMs: undefined,
        occurrencePreference: null,
        outOfBounds: true,
        inBoundsCandidates: EMPTY_BOUNDED_CANDIDATES,
      }
    }
    if (firstIn && !secondIn) {
      return {
        resolution,
        epochMs: first.getTime(),
        occurrencePreference: "earlier",
        outOfBounds: false,
        inBoundsCandidates: Object.freeze([first]),
      }
    }
    if (!firstIn && secondIn) {
      return {
        resolution,
        epochMs: second.getTime(),
        occurrencePreference: "later",
        outOfBounds: false,
        inBoundsCandidates: Object.freeze([second]),
      }
    }
    return {
      resolution,
      epochMs: resolution.epochMs,
      occurrencePreference: null,
      outOfBounds: false,
      inBoundsCandidates: resolution.candidates,
    }
  }

  if (resolution.status === "unique") {
    if (isInBounds(resolution.epochMs)) {
      return {
        resolution,
        epochMs: resolution.epochMs,
        occurrencePreference: null,
        outOfBounds: false,
        inBoundsCandidates: resolution.candidates,
      }
    }
    return {
      resolution,
      epochMs: undefined,
      occurrencePreference: null,
      outOfBounds: true,
      inBoundsCandidates: EMPTY_BOUNDED_CANDIDATES,
    }
  }

  if (resolution.status === "nonexistent") {
    if (resolution.rejected || resolution.epochMs === undefined) {
      return {
        resolution,
        epochMs: undefined,
        occurrencePreference: null,
        outOfBounds: false,
        inBoundsCandidates: EMPTY_BOUNDED_CANDIDATES,
      }
    }
    if (isInBounds(resolution.epochMs)) {
      return {
        resolution,
        epochMs: resolution.epochMs,
        occurrencePreference: null,
        outOfBounds: false,
        inBoundsCandidates: Object.freeze([
          resolution.date ?? new Date(resolution.epochMs),
        ]),
      }
    }
    return {
      resolution,
      epochMs: undefined,
      occurrencePreference: null,
      outOfBounds: true,
      inBoundsCandidates: EMPTY_BOUNDED_CANDIDATES,
    }
  }

  return {
    resolution,
    epochMs: undefined,
    occurrencePreference: null,
    outOfBounds: false,
    inBoundsCandidates: EMPTY_BOUNDED_CANDIDATES,
  }
}

interface WallSecondInterval {
  readonly startSecond: number
  readonly endSecond: number
}

function computeFoldAllowedWallIntervals(
  ymd: WallDateParts,
  folds: readonly DstFold[],
  minMs: number,
  maxMs: number,
  minTimeSec: number,
  maxTimeSec: number,
): readonly WallSecondInterval[] {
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
    return []
  }
  const dayEndUtcMs = dayStartUtcMs + MS_PER_DAY

  // Build piecewise-constant UTC offset segments across the day's fall-back transitions.
  const segments: { startMs: number; endMs: number; offsetMs: number }[] = []
  let segStart = Number.NEGATIVE_INFINITY
  for (let i = 0; i < folds.length; i += 1) {
    const fold = folds[i]!
    segments.push({
      startMs: segStart,
      endMs: fold.transitionMs,
      offsetMs: fold.beforeOffsetMs,
    })
    segStart = fold.transitionMs
  }
  const lastFold = folds[folds.length - 1]!
  segments.push({
    startMs: segStart,
    endMs: Number.POSITIVE_INFINITY,
    offsetMs: lastFold.afterOffsetMs,
  })

  const rawIntervals: WallSecondInterval[] = []
  for (const seg of segments) {
    const daySegStart = Math.max(seg.startMs, dayStartUtcMs - seg.offsetMs)
    const daySegEnd = Math.min(seg.endMs, dayEndUtcMs - seg.offsetMs)
    if (daySegStart >= daySegEnd) {
      continue
    }

    const loMs = Math.max(daySegStart, minMs)
    const hiMs = Math.min(daySegEnd - 1, maxMs)
    if (loMs > hiMs) {
      continue
    }

    const wallLoSec = Math.max(
      minTimeSec,
      Math.ceil((loMs + seg.offsetMs - dayStartUtcMs) / MS_PER_SECOND),
    )
    const wallHiSec = Math.min(
      maxTimeSec,
      Math.floor((hiMs + seg.offsetMs - dayStartUtcMs) / MS_PER_SECOND),
    )
    if (wallLoSec <= wallHiSec) {
      rawIntervals.push({ startSecond: wallLoSec, endSecond: wallHiSec })
    }
  }

  if (rawIntervals.length <= 1) {
    return rawIntervals
  }

  rawIntervals.sort((a, b) => a.startSecond - b.startSecond)
  const merged: WallSecondInterval[] = [rawIntervals[0]!]
  for (let i = 1; i < rawIntervals.length; i += 1) {
    const next = rawIntervals[i]!
    const prev = merged[merged.length - 1]!
    if (next.startSecond <= prev.endSecond + 1) {
      merged[merged.length - 1] = {
        startSecond: prev.startSecond,
        endSecond: Math.max(prev.endSecond, next.endSecond),
      }
    } else {
      merged.push(next)
    }
  }
  return merged
}

export function buildDateTimeDayGrid({
  ymd,
  timeZone,
  granularity = "minute",
  hourStep,
  minuteStep,
  secondStep,
  minTime,
  maxTime,
  minDateTime,
  maxDateTime,
  isTimeDisabled: consumerIsTimeDisabled,
  disabledDates,
}: BuildDateTimeDayGridOptions): DateTimeDayGridResult {
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const dstGaps =
    ymd !== null ? getDstGapsForDay(ymd, resolvedTimeZone) : EMPTY_DST_GAPS
  const dstFolds =
    ymd !== null ? getDstFoldsForDay(ymd, resolvedTimeZone) : EMPTY_DST_FOLDS
  const isTimeNonexistent =
    dstGaps.length > 0
      ? (parts: TimeParts) => isTimeInDstGaps(parts, dstGaps)
      : undefined

  const minMs = isValidDate(minDateTime)
    ? minDateTime.getTime()
    : Number.NEGATIVE_INFINITY
  const maxMs = isValidDate(maxDateTime)
    ? maxDateTime.getTime()
    : Number.POSITIVE_INFINITY

  const minTimeParts = resolveTimeParts(minTime)
  const maxTimeParts = resolveTimeParts(maxTime)
  let lowerSec = minTimeParts !== null ? timePartsToSeconds(minTimeParts) : 0
  let upperSec =
    maxTimeParts !== null
      ? timePartsToSeconds(maxTimeParts)
      : SECONDS_PER_DAY - 1

  let dayFullyDisabled = minMs > maxMs || lowerSec > upperSec
  let allowedIntervals: readonly WallSecondInterval[] | undefined

  if (!dayFullyDisabled && ymd !== null) {
    if (disabledDates !== undefined) {
      const anchor = createNoonAnchorForYmd(ymd, resolvedTimeZone)
      if (
        anchor !== undefined &&
        isDateDisabledByMatcher(anchor, disabledDates, resolvedTimeZone)
      ) {
        dayFullyDisabled = true
      }
    }

    if (
      !dayFullyDisabled &&
      dstFolds.length > 0 &&
      (Number.isFinite(minMs) || Number.isFinite(maxMs))
    ) {
      const intervals = computeFoldAllowedWallIntervals(
        ymd,
        dstFolds,
        minMs,
        maxMs,
        lowerSec,
        upperSec,
      )
      if (intervals.length === 0) {
        dayFullyDisabled = true
      } else {
        lowerSec = intervals[0]!.startSecond
        upperSec = intervals[intervals.length - 1]!.endSecond
        if (intervals.length > 1) {
          allowedIntervals = intervals
        }
      }
    } else if (!dayFullyDisabled) {
      if (isValidDate(minDateTime)) {
        const minParts = getWallDateTimeParts(minDateTime, resolvedTimeZone)
        if (minParts !== undefined) {
          const cmp = compareWallDates(ymd, minParts)
          if (cmp < 0) {
            dayFullyDisabled = true
          } else if (cmp === 0) {
            const minSec =
              timePartsToSeconds(minParts) + (minParts.millisecond > 0 ? 1 : 0)
            lowerSec = Math.max(lowerSec, minSec)
          }
        }
      }

      if (!dayFullyDisabled && isValidDate(maxDateTime)) {
        const maxParts = getWallDateTimeParts(maxDateTime, resolvedTimeZone)
        if (maxParts !== undefined) {
          const cmp = compareWallDates(ymd, maxParts)
          if (cmp > 0) {
            dayFullyDisabled = true
          } else if (cmp === 0) {
            const maxSec = timePartsToSeconds(maxParts)
            upperSec = Math.min(upperSec, maxSec)
          }
        }
      }
    }
  }

  if (dayFullyDisabled || lowerSec > upperSec) {
    const emptyGrid = createTimeGrid({
      granularity,
      hourStep,
      minuteStep,
      secondStep,
      min: "00:00:00",
      max: "23:59:59",
      isTimeDisabled: () => true,
    })
    return {
      grid: emptyGrid,
      dstGaps,
      isTimeNonexistent,
      dayFullyDisabled: true,
    }
  }

  const combinedDisabled: TimeDisabledPredicate | undefined =
    isTimeNonexistent !== undefined ||
    allowedIntervals !== undefined ||
    consumerIsTimeDisabled !== undefined
      ? (parts, formatted) => {
          if (isTimeNonexistent !== undefined && isTimeNonexistent(parts)) {
            return true
          }
          if (allowedIntervals !== undefined) {
            const sec = timePartsToSeconds(parts)
            let inAnyInterval = false
            for (const interval of allowedIntervals) {
              if (sec >= interval.startSecond && sec <= interval.endSecond) {
                inAnyInterval = true
                break
              }
            }
            if (!inAnyInterval) {
              return true
            }
          }
          if (
            consumerIsTimeDisabled !== undefined &&
            consumerIsTimeDisabled(parts, formatted)
          ) {
            return true
          }
          return false
        }
      : undefined

  const grid = createTimeGrid({
    granularity,
    hourStep,
    minuteStep,
    secondStep,
    min: secondsToTimeParts(lowerSec),
    max: secondsToTimeParts(upperSec),
    isTimeDisabled: combinedDisabled,
  })

  return {
    grid,
    dstGaps,
    isTimeNonexistent,
    dayFullyDisabled: false,
  }
}

export function computeDateTimeDstState(
  draft: DateTimeDraft,
  timeZone: string | undefined,
  disambiguation: DstDisambiguation = "compatible",
): DateTimeDstState {
  if (draft.rejectedNonexistent === true) {
    return DST_STATE_REJECTED_NONEXISTENT
  }
  if (draft.ymd === null || draft.wallTime === null) {
    return DST_STATE_UNIQUE
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const effectivePolicy: DstDisambiguation =
    draft.occurrencePreference ?? disambiguation
  const result = resolveWallDateTime(
    {
      year: draft.ymd.year,
      month: draft.ymd.month,
      day: draft.ymd.day,
      hour: draft.wallTime.hour,
      minute: draft.wallTime.minute,
      second: draft.wallTime.second,
      millisecond: 0,
    },
    { timeZone: resolvedTimeZone, disambiguation: effectivePolicy },
  )
  if (result.status === "unique") {
    return DST_STATE_UNIQUE
  }
  if (result.status === "ambiguous") {
    return Object.freeze({
      status: "ambiguous",
      ambiguousCandidates: Object.freeze([
        createEmittedDate(result.candidates[0].getTime(), resolvedTimeZone),
        createEmittedDate(result.candidates[1].getTime(), resolvedTimeZone),
      ]) as readonly [Date, Date],
    })
  }
  if (result.status === "nonexistent") {
    return result.rejected ? DST_STATE_REJECTED_NONEXISTENT : DST_STATE_SHIFTED
  }
  return DST_STATE_UNIQUE
}

export interface DateTimeAllowedConfig {
  readonly timeZone?: string | undefined
  readonly granularity?: TimeGranularity | undefined
  readonly hourStep?: number | undefined
  readonly minuteStep?: number | undefined
  readonly secondStep?: number | undefined
  readonly minTime?: TimeValue | TimeParts | undefined
  readonly maxTime?: TimeValue | TimeParts | undefined
  readonly minDateTime?: Date | undefined
  readonly maxDateTime?: Date | undefined
  readonly isTimeDisabled?: TimeDisabledPredicate | undefined
  readonly disabledDates?: Matcher | Matcher[] | undefined
}

export function isDateTimeAllowedForConfig(
  candidate: Date | undefined,
  config: DateTimeAllowedConfig,
): boolean {
  if (!isValidDate(candidate)) {
    return false
  }
  if (
    !isDateTimeWithinBounds(candidate, {
      minDateTime: config.minDateTime,
      maxDateTime: config.maxDateTime,
    })
  ) {
    return false
  }
  const resolvedTimeZone = normalizeTimeZone(config.timeZone)
  if (
    config.disabledDates !== undefined &&
    isDateDisabledByMatcher(candidate, config.disabledDates, resolvedTimeZone)
  ) {
    return false
  }
  const wall = getWallDateTimeParts(candidate, resolvedTimeZone)
  if (wall === undefined) {
    return false
  }
  const granularity = config.granularity ?? "minute"
  const { grid, dayFullyDisabled } = buildDateTimeDayGrid({
    ymd: { year: wall.year, month: wall.month, day: wall.day },
    timeZone: resolvedTimeZone,
    granularity,
    hourStep: config.hourStep,
    minuteStep: config.minuteStep,
    secondStep: config.secondStep,
    minTime: config.minTime,
    maxTime: config.maxTime,
    minDateTime: config.minDateTime,
    maxDateTime: config.maxDateTime,
    isTimeDisabled: config.isTimeDisabled,
    disabledDates: config.disabledDates,
  })
  if (dayFullyDisabled) {
    return false
  }
  const truncated = truncateTimeParts(
    { hour: wall.hour, minute: wall.minute, second: wall.second },
    granularity,
  )
  const sec = timePartsToSeconds(truncated)
  if (sec < grid.minSeconds || sec > grid.maxSeconds) {
    return false
  }
  if (
    grid.isTimeDisabled !== undefined &&
    grid.isTimeDisabled(truncated, formatTimeValue(truncated, granularity))
  ) {
    return false
  }
  return true
}

export interface ResolveDateTimeNowOptions extends DateTimeAllowedConfig {
  readonly disambiguation?: DstDisambiguation | undefined
}

/**
 * Resolves the canonical `DateTimeDraft` produced by `Now` for `nowInstant`,
 * or returns `null` when `nowInstant` falls outside `[minDateTime, maxDateTime]`,
 * matches `disabledDates` / `isTimeDisabled`, or has no valid snapped instant.
 */
export function resolveDateTimeNowCandidate(
  nowInstant: Date | undefined,
  options: ResolveDateTimeNowOptions,
): DateTimeDraft | null {
  if (!isDateTimeAllowedForConfig(nowInstant, options)) {
    return null
  }
  const resolvedTimeZone = normalizeTimeZone(options.timeZone)
  const wall = getWallDateTimeParts(nowInstant!, resolvedTimeZone)
  if (wall === undefined) {
    return null
  }
  const todayYmd: WallDateParts = Object.freeze({
    year: wall.year,
    month: wall.month,
    day: wall.day,
  })
  const granularity = options.granularity ?? "minute"
  const { grid: todayGrid, dayFullyDisabled } = buildDateTimeDayGrid({
    ymd: todayYmd,
    timeZone: resolvedTimeZone,
    granularity,
    hourStep: options.hourStep,
    minuteStep: options.minuteStep,
    secondStep: options.secondStep,
    minTime: options.minTime,
    maxTime: options.maxTime,
    minDateTime: options.minDateTime,
    maxDateTime: options.maxDateTime,
    isTimeDisabled: options.isTimeDisabled,
    disabledDates: options.disabledDates,
  })
  if (dayFullyDisabled) {
    return null
  }
  const truncated = truncateTimeParts(
    { hour: wall.hour, minute: wall.minute, second: wall.second },
    granularity,
  )
  const snapped = nearestEnabledTime(todayGrid, truncated)
  if (snapped === null) {
    return null
  }
  const bounded = resolveBoundedWallDateTime(
    {
      year: todayYmd.year,
      month: todayYmd.month,
      day: todayYmd.day,
      hour: snapped.hour,
      minute: snapped.minute,
      second: snapped.second,
      millisecond: 0,
    },
    {
      timeZone: resolvedTimeZone,
      disambiguation: options.disambiguation ?? "compatible",
      minDateTime: options.minDateTime,
      maxDateTime: options.maxDateTime,
    },
  )
  if (bounded.epochMs === undefined) {
    return null
  }
  return Object.freeze({
    ymd: todayYmd,
    wallTime: Object.freeze(snapped),
    occurrencePreference: bounded.occurrencePreference,
    resolvedDate: createEmittedDate(bounded.epochMs, resolvedTimeZone),
  })
}

export interface StepDateTimeWallTimeOptions {
  readonly ymd: WallDateParts | null
  readonly timeZone?: string | undefined
  readonly disambiguation?: DstDisambiguation | undefined
  readonly minDateTime?: Date | undefined
  readonly maxDateTime?: Date | undefined
}

/**
 * Steps a wall time along `grid` in `direction` (`1` or `-1`), advancing past
 * any nonexistent DST gap candidates or out-of-bounds instants without mutating
 * picker state.
 */
export function stepDateTimeWallTime(
  grid: TimeGrid,
  baseParts: TimeParts | null,
  direction: 1 | -1,
  options: StepDateTimeWallTimeOptions,
): TimeParts | null {
  let candidate = stepEnabledTime(grid, baseParts ?? undefined, direction)
  if (candidate === null) {
    return null
  }
  if (options.ymd === null) {
    return candidate
  }
  const resolvedTimeZone = normalizeTimeZone(options.timeZone)
  const disambiguation = options.disambiguation ?? "compatible"
  const maxAttempts =
    grid.hours.length * grid.minutes.length * grid.seconds.length + 1

  for (
    let attempt = 0;
    attempt < maxAttempts && candidate !== null;
    attempt += 1
  ) {
    const bounded = resolveBoundedWallDateTime(
      {
        year: options.ymd.year,
        month: options.ymd.month,
        day: options.ymd.day,
        hour: candidate.hour,
        minute: candidate.minute,
        second: candidate.second,
        millisecond: 0,
      },
      {
        timeZone: resolvedTimeZone,
        disambiguation,
        minDateTime: options.minDateTime,
        maxDateTime: options.maxDateTime,
      },
    )
    const isRejectedNonexistent =
      bounded.resolution.status === "nonexistent" && bounded.resolution.rejected
    if (!isRejectedNonexistent && !bounded.outOfBounds) {
      return candidate
    }
    const nextCandidate = stepEnabledTime(grid, candidate, direction)
    if (nextCandidate === null || areTimePartsEqual(nextCandidate, candidate)) {
      return null
    }
    candidate = nextCandidate
  }

  return null
}

export interface DateTimeTransitionOptions {
  readonly timeZone?: string | undefined
  readonly granularity?: TimeGranularity | undefined
  readonly disambiguation?: DstDisambiguation | undefined
  readonly defaultTime?: TimeValue | undefined
  readonly hourStep?: number | undefined
  readonly minuteStep?: number | undefined
  readonly secondStep?: number | undefined
  readonly minTime?: TimeValue | TimeParts | undefined
  readonly maxTime?: TimeValue | TimeParts | undefined
  readonly minDateTime?: Date | undefined
  readonly maxDateTime?: Date | undefined
  readonly isTimeDisabled?: TimeDisabledPredicate | undefined
  readonly disabledDates?: Matcher | Matcher[] | undefined
}

export interface DateTimeDaySelectResult {
  readonly changed: boolean
  readonly draft: DateTimeDraft
}

/**
 * Resolves a calendar day click against the current `DateTimeDraft`:
 * - Extracts `(year, month, day)` exclusively via `getWallDateTimeParts`.
 * - Treats same-day re-clicks as a strict no-op preserving Wall Time and any
 *   chosen 2nd fall-back DST occurrence.
 * - Preserves full existing Wall Time (including out-of-grid seconds & ms) and
 *   original wall intent across spring-forward shifts.
 * - Drops cleanly to date-only Partial Selection under `disambiguation="reject"`
 *   with `rejectedNonexistent: true` and zero console warnings.
 */
export function applyDateTimeDaySelect(
  currentDraft: DateTimeDraft,
  clickedDate: Date | undefined,
  options: DateTimeTransitionOptions,
): DateTimeDaySelectResult {
  if (!isValidDate(clickedDate)) {
    return { changed: false, draft: currentDraft }
  }
  const resolvedTimeZone = normalizeTimeZone(options.timeZone)
  const clickedParts = getWallDateTimeParts(clickedDate, resolvedTimeZone)
  if (clickedParts === undefined) {
    return { changed: false, draft: currentDraft }
  }

  const clickedYmd: WallDateParts = Object.freeze({
    year: clickedParts.year,
    month: clickedParts.month,
    day: clickedParts.day,
  })

  if (
    currentDraft.ymd !== null &&
    areWallDatesEqual(currentDraft.ymd, clickedYmd)
  ) {
    return { changed: false, draft: currentDraft }
  }

  if (options.disabledDates !== undefined) {
    const anchor = createNoonAnchorForYmd(clickedYmd, resolvedTimeZone)
    if (
      anchor !== undefined &&
      isDateDisabledByMatcher(anchor, options.disabledDates, resolvedTimeZone)
    ) {
      return { changed: false, draft: currentDraft }
    }
  }

  const granularity = options.granularity ?? "minute"
  const disambiguation = options.disambiguation ?? "compatible"

  let candidateWallTime: TimeParts | null = currentDraft.wallTime
  let preservedMillisecond = 0
  if (candidateWallTime !== null && isValidDate(currentDraft.resolvedDate)) {
    preservedMillisecond =
      getWallDateTimeParts(currentDraft.resolvedDate, resolvedTimeZone)
        ?.millisecond ?? 0
  } else if (candidateWallTime === null && options.defaultTime != null) {
    const parsedDefault = parseTimeValue(options.defaultTime)
    if (parsedDefault !== null) {
      candidateWallTime = Object.freeze(
        truncateTimeParts(parsedDefault, granularity),
      )
    }
  }

  if (candidateWallTime === null) {
    return {
      changed: true,
      draft: Object.freeze({
        ymd: clickedYmd,
        wallTime: null,
        occurrencePreference: null,
        resolvedDate: undefined,
      }),
    }
  }

  const bounded = resolveBoundedWallDateTime(
    {
      year: clickedYmd.year,
      month: clickedYmd.month,
      day: clickedYmd.day,
      hour: candidateWallTime.hour,
      minute: candidateWallTime.minute,
      second: candidateWallTime.second,
      millisecond: preservedMillisecond,
    },
    {
      timeZone: resolvedTimeZone,
      disambiguation,
      minDateTime: options.minDateTime,
      maxDateTime: options.maxDateTime,
    },
  )

  if (
    bounded.resolution.status === "nonexistent" &&
    bounded.resolution.rejected
  ) {
    return {
      changed: true,
      draft: Object.freeze({
        ymd: clickedYmd,
        wallTime: null,
        occurrencePreference: null,
        resolvedDate: undefined,
        rejectedNonexistent: true,
      }),
    }
  }

  if (
    bounded.epochMs === undefined &&
    bounded.resolution.status === "ambiguous" &&
    bounded.resolution.rejected &&
    !bounded.outOfBounds
  ) {
    return {
      changed: true,
      draft: Object.freeze({
        ymd: clickedYmd,
        wallTime: candidateWallTime,
        occurrencePreference: null,
        resolvedDate: undefined,
      }),
    }
  }

  if (bounded.epochMs !== undefined) {
    return {
      changed: true,
      draft: Object.freeze({
        ymd: clickedYmd,
        wallTime: candidateWallTime,
        occurrencePreference: bounded.occurrencePreference,
        resolvedDate: createEmittedDate(bounded.epochMs, resolvedTimeZone),
      }),
    }
  }

  // If the preserved wall time falls outside minDateTime/maxDateTime on a limit
  // day, snap within that day's TimeGrid so day clicks never produce out-of-bounds instants.
  if (bounded.outOfBounds) {
    const { grid, dayFullyDisabled } = buildDateTimeDayGrid({
      ymd: clickedYmd,
      timeZone: resolvedTimeZone,
      granularity,
      hourStep: options.hourStep,
      minuteStep: options.minuteStep,
      secondStep: options.secondStep,
      minTime: options.minTime,
      maxTime: options.maxTime,
      minDateTime: options.minDateTime,
      maxDateTime: options.maxDateTime,
      isTimeDisabled: options.isTimeDisabled,
      disabledDates: options.disabledDates,
    })
    if (dayFullyDisabled) {
      return { changed: false, draft: currentDraft }
    }
    const snapped = nearestEnabledTime(
      grid,
      truncateTimeParts(candidateWallTime, granularity),
    )
    if (snapped === null) {
      return {
        changed: true,
        draft: Object.freeze({
          ymd: clickedYmd,
          wallTime: null,
          occurrencePreference: null,
          resolvedDate: undefined,
        }),
      }
    }
    const snappedBounded = resolveBoundedWallDateTime(
      {
        year: clickedYmd.year,
        month: clickedYmd.month,
        day: clickedYmd.day,
        hour: snapped.hour,
        minute: snapped.minute,
        second: snapped.second,
        millisecond: 0,
      },
      {
        timeZone: resolvedTimeZone,
        disambiguation,
        minDateTime: options.minDateTime,
        maxDateTime: options.maxDateTime,
      },
    )
    if (
      snappedBounded.epochMs === undefined &&
      snappedBounded.resolution.status === "ambiguous" &&
      snappedBounded.resolution.rejected &&
      !snappedBounded.outOfBounds
    ) {
      return {
        changed: true,
        draft: Object.freeze({
          ymd: clickedYmd,
          wallTime: Object.freeze(snapped),
          occurrencePreference: null,
          resolvedDate: undefined,
        }),
      }
    }
    if (snappedBounded.epochMs === undefined) {
      return {
        changed: true,
        draft: Object.freeze({
          ymd: clickedYmd,
          wallTime: null,
          occurrencePreference: null,
          resolvedDate: undefined,
          ...(snappedBounded.resolution.status === "nonexistent" &&
          snappedBounded.resolution.rejected
            ? { rejectedNonexistent: true }
            : {}),
        }),
      }
    }
    return {
      changed: true,
      draft: Object.freeze({
        ymd: clickedYmd,
        wallTime: Object.freeze(snapped),
        occurrencePreference: snappedBounded.occurrencePreference,
        resolvedDate: createEmittedDate(
          snappedBounded.epochMs,
          resolvedTimeZone,
        ),
      }),
    }
  }

  return {
    changed: true,
    draft: Object.freeze({
      ymd: clickedYmd,
      wallTime: null,
      occurrencePreference: null,
      resolvedDate: undefined,
    }),
  }
}

/**
 * Applies a time edit: zeroes milliseconds, truncates to **Time Granularity**,
 * and resolves against the draft's `ymd` (or updates time-only Partial
 * Selection when `ymd === null`).
 */
export function applyDateTimeTimeEdit(
  currentDraft: DateTimeDraft,
  nextTime: TimeParts | TimeValue | null,
  options: Pick<
    DateTimeTransitionOptions,
    | "timeZone"
    | "granularity"
    | "disambiguation"
    | "minDateTime"
    | "maxDateTime"
  >,
): DateTimeDraft {
  const granularity = options.granularity ?? "minute"
  const disambiguation = options.disambiguation ?? "compatible"
  const resolvedTimeZone = normalizeTimeZone(options.timeZone)

  if (nextTime === null) {
    if (currentDraft.ymd === null) {
      return EMPTY_DATETIME_DRAFT
    }
    return Object.freeze({
      ymd: currentDraft.ymd,
      wallTime: null,
      occurrencePreference: null,
      resolvedDate: undefined,
    })
  }

  const parsed = resolveTimeParts(nextTime)
  if (parsed === null) {
    return currentDraft
  }

  const truncated: TimeParts = Object.freeze(
    truncateTimeParts(parsed, granularity),
  )

  if (currentDraft.ymd === null) {
    return Object.freeze({
      ymd: null,
      wallTime: truncated,
      occurrencePreference: null,
      resolvedDate: undefined,
    })
  }

  const bounded = resolveBoundedWallDateTime(
    {
      year: currentDraft.ymd.year,
      month: currentDraft.ymd.month,
      day: currentDraft.ymd.day,
      hour: truncated.hour,
      minute: truncated.minute,
      second: truncated.second,
      millisecond: 0,
    },
    {
      timeZone: resolvedTimeZone,
      disambiguation,
      minDateTime: options.minDateTime,
      maxDateTime: options.maxDateTime,
    },
  )

  if (
    bounded.resolution.status === "nonexistent" &&
    bounded.resolution.rejected
  ) {
    return Object.freeze({
      ymd: currentDraft.ymd,
      wallTime: null,
      occurrencePreference: null,
      resolvedDate: undefined,
      rejectedNonexistent: true,
    })
  }

  if (
    bounded.epochMs === undefined &&
    bounded.resolution.status === "ambiguous" &&
    bounded.resolution.rejected &&
    !bounded.outOfBounds
  ) {
    return Object.freeze({
      ymd: currentDraft.ymd,
      wallTime: truncated,
      occurrencePreference: null,
      resolvedDate: undefined,
    })
  }

  if (bounded.outOfBounds) {
    return currentDraft
  }

  if (bounded.epochMs === undefined) {
    return Object.freeze({
      ymd: currentDraft.ymd,
      wallTime: null,
      occurrencePreference: null,
      resolvedDate: undefined,
    })
  }

  return Object.freeze({
    ymd: currentDraft.ymd,
    wallTime: truncated,
    occurrencePreference: bounded.occurrencePreference,
    resolvedDate: createEmittedDate(bounded.epochMs, resolvedTimeZone),
  })
}

/**
 * Switches between `"earlier"` and `"later"` DST fall-back occurrences on the
 * current draft without duplicating rows in the 24 h `TimeGrid`, rejecting
 * switches whose target occurrence lies outside `[minDateTime, maxDateTime]`.
 */
export function applyDateTimeAmbiguousOccurrence(
  currentDraft: DateTimeDraft,
  occurrence: AmbiguousOccurrence,
  options: {
    readonly timeZone?: string | undefined
    readonly minDateTime?: Date | undefined
    readonly maxDateTime?: Date | undefined
  },
): DateTimeDraft | null {
  if (currentDraft.ymd === null || currentDraft.wallTime === null) {
    return null
  }
  const resolvedTimeZone = normalizeTimeZone(options.timeZone)
  const existingMs = isValidDate(currentDraft.resolvedDate)
    ? (getWallDateTimeParts(currentDraft.resolvedDate, resolvedTimeZone)
        ?.millisecond ?? 0)
    : 0

  const bounded = resolveBoundedWallDateTime(
    {
      year: currentDraft.ymd.year,
      month: currentDraft.ymd.month,
      day: currentDraft.ymd.day,
      hour: currentDraft.wallTime.hour,
      minute: currentDraft.wallTime.minute,
      second: currentDraft.wallTime.second,
      millisecond: existingMs,
    },
    {
      timeZone: resolvedTimeZone,
      disambiguation: occurrence,
      minDateTime: options.minDateTime,
      maxDateTime: options.maxDateTime,
    },
  )
  if (
    bounded.resolution.status !== "ambiguous" ||
    bounded.epochMs === undefined ||
    (bounded.occurrencePreference !== null &&
      bounded.occurrencePreference !== occurrence)
  ) {
    return null
  }

  return Object.freeze({
    ymd: currentDraft.ymd,
    wallTime: currentDraft.wallTime,
    occurrencePreference: occurrence,
    resolvedDate: createEmittedDate(bounded.epochMs, resolvedTimeZone),
  })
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
