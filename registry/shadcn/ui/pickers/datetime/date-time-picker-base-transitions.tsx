"use client"

import type { Matcher } from "react-day-picker"

import {
  EMPTY_DATETIME_DRAFT,
  areWallDatesEqual,
  compareWallDates,
  createEmittedDate,
  createNoonAnchorForYmd,
  detectOccurrencePreference,
  isDateDisabledByMatcher,
  isDateTimeWithinBounds,
  isTimeInDstGaps,
  type AmbiguousOccurrence,
  type DateTimeDraft,
  type DateTimeDstState,
} from "@/components/ui/shadcn-extended/date-time-picker-base-core"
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
} from "@shadcn-extended/time/dst"
import {
  SECONDS_PER_DAY,
  areTimePartsEqual,
  formatTimeValue,
  parseTimeValue,
  resolveTimeParts,
  secondsToTimeParts,
  timePartsToSeconds,
  truncateTimeParts,
  type TimeGranularity,
  type TimeParts,
  type TimeValue,
} from "@shadcn-extended/time/format"
import {
  createTimeGrid,
  firstEnabledTime,
  nearestEnabledTime,
  stepEnabledTime,
  type TimeDisabledPredicate,
  type TimeGrid,
} from "@shadcn-extended/time/grid"

const DST_STATE_UNIQUE: DateTimeDstState = Object.freeze({ status: "unique" })
const DST_STATE_SHIFTED: DateTimeDstState = Object.freeze({ status: "shifted" })
const DST_STATE_REJECTED_NONEXISTENT: DateTimeDstState = Object.freeze({
  status: "rejected-nonexistent",
})

const EMPTY_BOUNDED_CANDIDATES: readonly Date[] = Object.freeze([])
const MS_PER_SECOND = 1_000
const MS_PER_DAY = 86_400_000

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
  const existingMs = isValidDate(draft.resolvedDate)
    ? (getWallDateTimeParts(draft.resolvedDate, resolvedTimeZone)
        ?.millisecond ?? 0)
    : 0
  const result = resolveWallDateTime(
    {
      year: draft.ymd.year,
      month: draft.ymd.month,
      day: draft.ymd.day,
      hour: draft.wallTime.hour,
      minute: draft.wallTime.minute,
      second: draft.wallTime.second,
      millisecond: existingMs,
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

function isWallTimeAllowedByDailyConstraints(
  wall: {
    readonly hour: number
    readonly minute: number
    readonly second: number
    readonly millisecond: number
  },
  options: {
    readonly granularity: TimeGranularity
    readonly minTime?: TimeValue | TimeParts | undefined
    readonly maxTime?: TimeValue | TimeParts | undefined
    readonly isTimeDisabled?: TimeDisabledPredicate | undefined
  },
): boolean {
  const minTimeParts = resolveTimeParts(options.minTime)
  const maxTimeParts = resolveTimeParts(options.maxTime)
  const minTimeSec =
    minTimeParts !== null ? timePartsToSeconds(minTimeParts) : 0
  const maxTimeSec =
    maxTimeParts !== null
      ? timePartsToSeconds(maxTimeParts)
      : SECONDS_PER_DAY - 1
  if (minTimeSec > maxTimeSec) {
    return false
  }
  const exactSec = timePartsToSeconds({
    hour: wall.hour,
    minute: wall.minute,
    second: wall.second,
  })
  if (exactSec < minTimeSec) {
    return false
  }
  if (
    maxTimeParts !== null &&
    (exactSec > maxTimeSec || (exactSec === maxTimeSec && wall.millisecond > 0))
  ) {
    return false
  }
  if (options.isTimeDisabled !== undefined) {
    const truncated = truncateTimeParts(
      { hour: wall.hour, minute: wall.minute, second: wall.second },
      options.granularity,
    )
    if (
      options.isTimeDisabled(
        truncated,
        formatTimeValue(truncated, options.granularity),
      )
    ) {
      return false
    }
  }
  return true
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
  return isWallTimeAllowedByDailyConstraints(wall, {
    granularity: config.granularity ?? "minute",
    minTime: config.minTime,
    maxTime: config.maxTime,
    isTimeDisabled: config.isTimeDisabled,
  })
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
  const nowOccurrence = detectOccurrencePreference(
    nowInstant!.getTime(),
    wall,
    resolvedTimeZone,
  )
  const snappedWallInput = {
    year: todayYmd.year,
    month: todayYmd.month,
    day: todayYmd.day,
    hour: snapped.hour,
    minute: snapped.minute,
    second: snapped.second,
    millisecond: 0,
  }
  let bounded = resolveBoundedWallDateTime(snappedWallInput, {
    timeZone: resolvedTimeZone,
    disambiguation: nowOccurrence ?? options.disambiguation ?? "compatible",
    minDateTime: options.minDateTime,
    maxDateTime: options.maxDateTime,
  })
  let usedNowOccurrence = nowOccurrence !== null
  if (bounded.epochMs === undefined && nowOccurrence !== null) {
    usedNowOccurrence = false
    bounded = resolveBoundedWallDateTime(snappedWallInput, {
      timeZone: resolvedTimeZone,
      disambiguation: options.disambiguation ?? "compatible",
      minDateTime: options.minDateTime,
      maxDateTime: options.maxDateTime,
    })
  }
  if (bounded.epochMs === undefined) {
    return null
  }
  const resolvedOccurrencePreference =
    bounded.occurrencePreference ??
    (usedNowOccurrence && bounded.resolution.status === "ambiguous"
      ? nowOccurrence
      : null)
  return Object.freeze({
    ymd: todayYmd,
    wallTime: Object.freeze(snapped),
    occurrencePreference: resolvedOccurrencePreference,
    resolvedDate: createEmittedDate(bounded.epochMs, resolvedTimeZone),
  })
}

function getNextCivilYmd(ymd: WallDateParts): WallDateParts {
  const probe = new Date(0)
  probe.setUTCFullYear(ymd.year, ymd.month - 1, ymd.day + 1)
  probe.setUTCHours(12, 0, 0, 0)
  return {
    year: probe.getUTCFullYear(),
    month: probe.getUTCMonth() + 1,
    day: probe.getUTCDate(),
  }
}

/**
 * Computes the UTC epoch timestamp (ms) of the next local civil midnight in
 * `timeZone` strictly after `nowInstant`, or `null` when unavailable.
 */
export function computeNextCivilMidnightMs(
  nowInstant: Date,
  timeZone: string | undefined,
): number | null {
  if (!isValidDate(nowInstant)) {
    return null
  }
  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const wall = getWallDateTimeParts(nowInstant, resolvedTimeZone)
  if (wall === undefined) {
    return null
  }
  const nextYmd = getNextCivilYmd(wall)
  const resolved = resolveWallDateTime(
    {
      year: nextYmd.year,
      month: nextYmd.month,
      day: nextYmd.day,
      hour: 0,
      minute: 0,
      second: 0,
      millisecond: 0,
    },
    { timeZone: resolvedTimeZone, disambiguation: "compatible" },
  )
  if (resolved.epochMs === undefined) {
    return null
  }
  return resolved.epochMs > nowInstant.getTime() ? resolved.epochMs : null
}

function pushWallTimeBoundaryCandidates(
  candidates: number[],
  ymd: WallDateParts,
  parts: TimeParts,
  offsetMs: number,
  nowMs: number,
  resolvedTimeZone: string | undefined,
): void {
  const res = resolveWallDateTime(
    {
      year: ymd.year,
      month: ymd.month,
      day: ymd.day,
      hour: parts.hour,
      minute: parts.minute,
      second: parts.second,
      millisecond: 0,
    },
    { timeZone: resolvedTimeZone, disambiguation: "compatible" },
  )
  if (res.candidates.length > 0) {
    for (const candidate of res.candidates) {
      const boundary = candidate.getTime() + offsetMs
      if (boundary > nowMs) {
        candidates.push(boundary)
      }
    }
    return
  }
  if (res.epochMs !== undefined) {
    const boundary = res.epochMs + offsetMs
    if (boundary > nowMs) {
      candidates.push(boundary)
    }
  }
}

/**
 * Computes the earliest future UTC epoch timestamp (ms) at which
 * `resolveDateTimeNowCandidate` availability can change for `options`.
 */
export function computeNextNowBoundaryMs(
  nowInstant: Date,
  options: ResolveDateTimeNowOptions,
): number | null {
  if (!isValidDate(nowInstant)) {
    return null
  }
  const nowMs = nowInstant.getTime()
  const resolvedTimeZone = normalizeTimeZone(options.timeZone)
  const candidates: number[] = []

  if (
    isValidDate(options.minDateTime) &&
    options.minDateTime.getTime() > nowMs
  ) {
    candidates.push(options.minDateTime.getTime())
  }
  if (
    isValidDate(options.maxDateTime) &&
    options.maxDateTime.getTime() >= nowMs
  ) {
    candidates.push(options.maxDateTime.getTime() + 1)
  }

  const wall = getWallDateTimeParts(nowInstant, resolvedTimeZone)
  if (wall !== undefined) {
    const todayYmd: WallDateParts = {
      year: wall.year,
      month: wall.month,
      day: wall.day,
    }
    const tomorrowYmd = getNextCivilYmd(todayYmd)

    const minTimeParts = resolveTimeParts(options.minTime)
    if (minTimeParts !== null) {
      pushWallTimeBoundaryCandidates(
        candidates,
        todayYmd,
        minTimeParts,
        0,
        nowMs,
        resolvedTimeZone,
      )
      pushWallTimeBoundaryCandidates(
        candidates,
        tomorrowYmd,
        minTimeParts,
        0,
        nowMs,
        resolvedTimeZone,
      )
    }

    const maxTimeParts = resolveTimeParts(options.maxTime)
    if (maxTimeParts !== null) {
      pushWallTimeBoundaryCandidates(
        candidates,
        todayYmd,
        maxTimeParts,
        1,
        nowMs,
        resolvedTimeZone,
      )
      pushWallTimeBoundaryCandidates(
        candidates,
        tomorrowYmd,
        maxTimeParts,
        1,
        nowMs,
        resolvedTimeZone,
      )
    }

    if (
      options.disabledDates !== undefined ||
      options.minDateTime !== undefined ||
      options.maxDateTime !== undefined
    ) {
      const nextMidnight = computeNextCivilMidnightMs(
        nowInstant,
        resolvedTimeZone,
      )
      if (nextMidnight !== null) {
        candidates.push(nextMidnight)
      }
    }

    if (options.isTimeDisabled !== undefined) {
      const granularity = options.granularity ?? "minute"
      let deltaMs: number
      if (granularity === "second") {
        deltaMs = MS_PER_SECOND - wall.millisecond
      } else if (granularity === "hour") {
        const remainingSeconds = 3_600 - (wall.minute * 60 + wall.second)
        deltaMs = remainingSeconds * MS_PER_SECOND - wall.millisecond
      } else {
        deltaMs = (60 - wall.second) * MS_PER_SECOND - wall.millisecond
      }
      if (deltaMs > 0) {
        candidates.push(nowMs + deltaMs)
      }
    }
  }

  if (candidates.length === 0) {
    return null
  }
  return Math.min(...candidates)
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

  const granularity = options.granularity ?? "minute"
  const disambiguation = options.disambiguation ?? "compatible"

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
  if (dayFullyDisabled || firstEnabledTime(grid) === null) {
    return { changed: false, draft: currentDraft }
  }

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

  const candidateSatisfiesDaily = isWallTimeAllowedByDailyConstraints(
    {
      hour: candidateWallTime.hour,
      minute: candidateWallTime.minute,
      second: candidateWallTime.second,
      millisecond: preservedMillisecond,
    },
    {
      granularity,
      minTime: options.minTime,
      maxTime: options.maxTime,
      isTimeDisabled: options.isTimeDisabled,
    },
  )

  if (
    bounded.resolution.status === "nonexistent" &&
    bounded.resolution.rejected &&
    candidateSatisfiesDaily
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
    !bounded.outOfBounds &&
    candidateSatisfiesDaily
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
    const emitted = createEmittedDate(bounded.epochMs, resolvedTimeZone)
    if (isDateTimeAllowedForConfig(emitted, options)) {
      return {
        changed: true,
        draft: Object.freeze({
          ymd: clickedYmd,
          wallTime: candidateWallTime,
          occurrencePreference: bounded.occurrencePreference,
          resolvedDate: emitted,
        }),
      }
    }
  }

  // When the preserved or default wall time falls outside absolute bounds,
  // daily minTime/maxTime, or isTimeDisabled, snap within that day's TimeGrid
  // so day clicks never emit disallowed instants.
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
      resolvedDate: createEmittedDate(snappedBounded.epochMs, resolvedTimeZone),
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
