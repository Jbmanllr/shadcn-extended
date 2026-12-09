import { ALL_DISABLED_TIME_PREDICATE } from "./_internal/empty-grid.js"
import {
  areTimePartsEqual,
  DEFAULT_TIME_PICKER_LABELS,
  SECONDS_PER_DAY,
  SECONDS_PER_HOUR,
  SECONDS_PER_MINUTE,
  formatTimeValue,
  parseTimeValue,
  resolveTimeParts,
  resolveTimePickerLabels,
  secondsToTimeParts,
  timePartsToSeconds,
  type TimeGranularity,
  type TimeParts,
  type TimePickerLabels,
  type TimeValue,
} from "./format.js"
import {
  createTimeGrid,
  firstEnabledTime,
  hasEnabledTime,
  isOvernightWindow,
  isTimeEnabled,
  isTimeInWindow,
  lastEnabledTime,
  offsetInWindow,
  stepEnabledTime,
  type TimeDisabledPredicate,
  type TimeGrid,
} from "./grid.js"

/** Complete **Time Range** with both `from` and `to` canonical 24-hour **Wall Time** strings. */
export interface CompleteTimeRange {
  readonly from: string
  readonly to: string
}

/** Nullable **Time Range** state allowing **Partial Selection** (`from` or `to` may be `null`). */
export type TimeRangeValue = {
  readonly from: TimeValue
  readonly to: TimeValue
} | null

/** Localizable labels, announcements, and validation errors for **Time Range** pickers. */
export interface TimeRangePickerLabels extends TimePickerLabels {
  readonly start?: string | undefined
  readonly end?: string | undefined
  readonly rangeSeparator?: string | undefined
  readonly nextDayAnnouncement?: string | undefined
  readonly incompleteRangeError?: string | undefined
  readonly startInputLabel?: string | undefined
  readonly endInputLabel?: string | undefined
  readonly rangeStart?: string | undefined
  readonly rangeEnd?: string | undefined
  readonly inRange?: string | undefined
}

/** Default English labels and ARIA strings for **Time Range** pickers. */
export const DEFAULT_TIME_RANGE_PICKER_LABELS: Readonly<
  Required<TimeRangePickerLabels>
> = Object.freeze({
  ...DEFAULT_TIME_PICKER_LABELS,
  start: "Start",
  end: "End",
  rangeSeparator: "–",
  nextDayAnnouncement: "next day",
  incompleteRangeError: "Select both start and end times",
  startInputLabel: "Start time",
  endInputLabel: "End time",
  rangeStart: "Range start",
  rangeEnd: "Range end",
  inRange: "In selected range",
})

/** Merges partial `TimeRangePickerLabels` overrides with `DEFAULT_TIME_RANGE_PICKER_LABELS`. */
export function resolveTimeRangePickerLabels(
  overrides?: TimeRangePickerLabels,
): Readonly<Required<TimeRangePickerLabels>> {
  if (overrides === undefined) {
    return DEFAULT_TIME_RANGE_PICKER_LABELS
  }
  const base = resolveTimePickerLabels(overrides)
  return {
    ...base,
    start: overrides.start ?? DEFAULT_TIME_RANGE_PICKER_LABELS.start,
    end: overrides.end ?? DEFAULT_TIME_RANGE_PICKER_LABELS.end,
    rangeSeparator:
      overrides.rangeSeparator ??
      DEFAULT_TIME_RANGE_PICKER_LABELS.rangeSeparator,
    nextDayAnnouncement:
      overrides.nextDayAnnouncement ??
      DEFAULT_TIME_RANGE_PICKER_LABELS.nextDayAnnouncement,
    incompleteRangeError:
      overrides.incompleteRangeError ??
      DEFAULT_TIME_RANGE_PICKER_LABELS.incompleteRangeError,
    startInputLabel:
      overrides.startInputLabel ??
      DEFAULT_TIME_RANGE_PICKER_LABELS.startInputLabel,
    endInputLabel:
      overrides.endInputLabel ?? DEFAULT_TIME_RANGE_PICKER_LABELS.endInputLabel,
    rangeStart:
      overrides.rangeStart ?? DEFAULT_TIME_RANGE_PICKER_LABELS.rangeStart,
    rangeEnd: overrides.rangeEnd ?? DEFAULT_TIME_RANGE_PICKER_LABELS.rangeEnd,
    inRange: overrides.inRange ?? DEFAULT_TIME_RANGE_PICKER_LABELS.inRange,
  }
}

/** Formats a non-negative duration in seconds (e.g. `"1 h 30 min"`) according to `granularity`. */
export function formatDuration(
  durationSeconds: number,
  granularity: TimeGranularity = "minute",
): string {
  if (!Number.isFinite(durationSeconds) || durationSeconds < 0) {
    return ""
  }
  const total = Math.floor(durationSeconds)
  if (total === 0) {
    if (granularity === "second") {
      return "0 s"
    }
    if (granularity === "hour") {
      return "0 h"
    }
    return "0 min"
  }
  const hours = Math.floor(total / SECONDS_PER_HOUR)
  const minutes = Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)
  const seconds = total % SECONDS_PER_MINUTE
  const tokens: string[] = []
  if (hours > 0) {
    tokens.push(`${hours} h`)
  }
  if (minutes > 0) {
    tokens.push(`${minutes} min`)
  }
  if (seconds > 0) {
    tokens.push(`${seconds} s`)
  }
  return tokens.join(" ")
}

/** Returns `true` when `from > to`, indicating a **Time Range** crossing midnight. */
export function isOvernightTimeRange(
  from: TimeValue | TimeParts | undefined,
  to: TimeValue | TimeParts | undefined,
): boolean {
  const fromParts = resolveTimeParts(from)
  const toParts = resolveTimeParts(to)
  if (fromParts === null || toParts === null) {
    return false
  }
  return timePartsToSeconds(fromParts) > timePartsToSeconds(toParts)
}

/** Options for `computeTimeRangeDurationSeconds`. */
export interface ComputeTimeRangeDurationOptions {
  /** Whether a range with `from > to` is treated as crossing midnight (`+24 h`). */
  readonly allowOvernight?: boolean | undefined
}

/** Computes elapsed duration in seconds between `from` and `to`, or `null` if invalid or overnight-disallowed. */
export function computeTimeRangeDurationSeconds(
  from: TimeValue | TimeParts | undefined,
  to: TimeValue | TimeParts | undefined,
  options?: ComputeTimeRangeDurationOptions,
): number | null {
  const fromParts = resolveTimeParts(from)
  const toParts = resolveTimeParts(to)
  if (fromParts === null || toParts === null) {
    return null
  }
  const fromSec = timePartsToSeconds(fromParts)
  const toSec = timePartsToSeconds(toParts)
  if (fromSec === toSec) {
    return 0
  }
  if (toSec > fromSec) {
    return toSec - fromSec
  }
  return options?.allowOvernight === true
    ? SECONDS_PER_DAY - fromSec + toSec
    : null
}

/** Result of `shiftTimeBySeconds` including normalized `TimeParts` and signed day rollover offset. */
export interface ShiftedTime {
  readonly time: TimeParts
  readonly dayOffset: number
}

/** Shifts `time` by `deltaSeconds` and reports both the wrapped `TimeParts` and integer `dayOffset`. */
export function shiftTimeBySeconds(
  time: TimeParts,
  deltaSeconds: number,
): ShiftedTime {
  const raw = timePartsToSeconds(time) + Math.trunc(deltaSeconds)
  const dayOffset = Math.floor(raw / SECONDS_PER_DAY)
  return {
    time: secondsToTimeParts(raw),
    dayOffset,
  }
}

/** Returns `true` when shifting `from` by `stickyDurationSeconds` stays inside `grid`'s window. */
export function isStickyDurationWithinWindow(
  grid: TimeGrid,
  from: TimeValue | TimeParts | undefined,
  stickyDurationSeconds: number,
): boolean {
  if (!Number.isFinite(stickyDurationSeconds) || stickyDurationSeconds < 0) {
    return false
  }
  const offset = offsetInWindow(grid, from)
  if (offset === null) {
    return false
  }
  return offset + stickyDurationSeconds <= grid.windowLengthSeconds
}

/** Collapses `{ from: null, to: null }` or `undefined` to `null` for canonical **Time Range** comparison. */
export function normalizeTimeRangeValue(
  value: TimeRangeValue | undefined,
): TimeRangeValue {
  if (value == null) {
    return null
  }
  const from = value.from ?? null
  const to = value.to ?? null
  if (from === null && to === null) {
    return null
  }
  return { from, to }
}

/** Compares two `TimeRangeValue` inputs after canonical normalization. */
export function areTimeRangesEqual(
  a: TimeRangeValue | undefined,
  b: TimeRangeValue | undefined,
): boolean {
  const normA = normalizeTimeRangeValue(a)
  const normB = normalizeTimeRangeValue(b)
  if (normA === null || normB === null) {
    return normA === normB
  }
  return normA.from === normB.from && normA.to === normB.to
}

/** Bound identifier (`"from"` or `"to"`) inside a **Time Range**. */
export type TimeRangeBound = "from" | "to"
/** Editing policy governing **Sticky Duration** (`"preserve"`) vs independent end-time selection (`"free"`). */
export type TimeRangeDurationPolicy = "free" | "preserve"

/** Parsed `TimeParts` pair for an active **Time Range** (or **Partial Selection**). */
export interface TimeRangeParts {
  readonly from: TimeParts | null
  readonly to: TimeParts | null
}

/** Normalized validation rules shared across **Time Range** duration, grid derivation, and slot evaluation. */
export interface TimeRangeValidationRules {
  readonly baseGrid: TimeGrid
  readonly minDurationSeconds: number
  readonly maxDurationSeconds: number | undefined
  readonly effectiveAllowOvernight: boolean
}

/** Returns `true` when `value` normalizes to `null` (neither bound set). */
export function isTimeRangeEmpty(value: TimeRangeValue): boolean {
  return normalizeTimeRangeValue(value) === null
}

/** Returns `true` when `value` is a **Partial Selection** (exactly one of `from` or `to` is populated). */
export function isTimeRangeHalf(value: TimeRangeValue): boolean {
  const norm = normalizeTimeRangeValue(value)
  return norm !== null && (norm.from === null) !== (norm.to === null)
}

/** Parses both bounds of a `TimeRangeValue` into `TimeRangeParts`, or `null` when empty. */
export function parseTimeRangeParts(
  value: TimeRangeValue,
): TimeRangeParts | null {
  const norm = normalizeTimeRangeValue(value)
  if (norm === null) {
    return null
  }
  return { from: parseTimeValue(norm.from), to: parseTimeValue(norm.to) }
}

/** Computes duration in seconds when `(from, to)` satisfies `rules`; otherwise returns `null`. */
export function computeValidatedTimeRangeDuration(
  rules: TimeRangeValidationRules,
  from: TimeValue | TimeParts | undefined,
  to: TimeValue | TimeParts | undefined,
  requireWindowContainment = true,
): number | null {
  const fromParts = resolveTimeParts(from)
  const toParts = resolveTimeParts(to)
  if (fromParts === null || toParts === null) {
    return null
  }
  const {
    baseGrid,
    minDurationSeconds,
    maxDurationSeconds,
    effectiveAllowOvernight,
  } = rules

  let duration: number | null
  if (baseGrid.isOvernight) {
    const fromOff = offsetInWindow(baseGrid, fromParts)
    const toOff = offsetInWindow(baseGrid, toParts)
    if (fromOff === null || toOff === null || toOff < fromOff) {
      return null
    }
    duration = toOff - fromOff
  } else {
    if (
      requireWindowContainment &&
      (!isTimeInWindow(baseGrid, fromParts) ||
        !isTimeInWindow(baseGrid, toParts))
    ) {
      return null
    }
    duration = computeTimeRangeDurationSeconds(fromParts, toParts, {
      allowOvernight: effectiveAllowOvernight,
    })
  }

  if (duration === null || duration < minDurationSeconds) {
    return null
  }
  if (maxDurationSeconds !== undefined && duration > maxDurationSeconds) {
    return null
  }
  return duration
}

/** Type guard returning `true` when `range` is complete and satisfies all `rules`. */
export function isCompleteTimeRangeValid(
  rules: TimeRangeValidationRules,
  range: TimeRangeValue,
): range is CompleteTimeRange {
  const norm = normalizeTimeRangeValue(range)
  if (norm === null || norm.from === null || norm.to === null) {
    return false
  }
  return (
    computeValidatedTimeRangeDuration(rules, norm.from, norm.to, true) !== null
  )
}

function createAllDisabledGrid(baseGrid: TimeGrid): TimeGrid {
  return createTimeGrid({
    granularity: baseGrid.granularity,
    hourStep: baseGrid.hourStep,
    minuteStep: baseGrid.minuteStep,
    secondStep: baseGrid.secondStep,
    min: formatTimeValue(secondsToTimeParts(baseGrid.minSeconds), "second"),
    max: formatTimeValue(secondsToTimeParts(baseGrid.maxSeconds), "second"),
    isTimeDisabled: ALL_DISABLED_TIME_PREDICATE,
  })
}

function isToRangeArithmeticallyEmpty(
  rules: TimeRangeValidationRules,
  fromParts: TimeParts,
  forceSameDay = false,
): boolean {
  const {
    baseGrid,
    minDurationSeconds,
    maxDurationSeconds,
    effectiveAllowOvernight,
  } = rules
  const maxDur =
    maxDurationSeconds !== undefined
      ? Math.min(maxDurationSeconds, SECONDS_PER_DAY - 1)
      : SECONDS_PER_DAY - 1
  if (maxDur < minDurationSeconds) {
    return true
  }
  if (baseGrid.isOvernight) {
    const fromOff = offsetInWindow(baseGrid, fromParts)
    if (fromOff === null) {
      return true
    }
    const minToOff = fromOff + minDurationSeconds
    const maxToOff = Math.min(baseGrid.windowLengthSeconds, fromOff + maxDur)
    return minToOff > maxToOff
  }
  if (!isTimeInWindow(baseGrid, fromParts)) {
    return true
  }
  if (!effectiveAllowOvernight || forceSameDay) {
    const fromSec = timePartsToSeconds(fromParts)
    const minSec = Math.max(baseGrid.minSeconds, fromSec + minDurationSeconds)
    const maxSec = Math.min(baseGrid.maxSeconds, fromSec + maxDur)
    return minSec > maxSec
  }
  return false
}

/** Derives the permitted `TimeGrid` for the `to` bound given `fromParts` and `rules`. */
export function deriveTimeRangeToGrid(
  rules: TimeRangeValidationRules,
  fromParts: TimeParts | null,
  forceSameDay = false,
): TimeGrid {
  const {
    baseGrid,
    minDurationSeconds,
    maxDurationSeconds,
    effectiveAllowOvernight,
  } = rules
  if (fromParts === null) {
    return baseGrid
  }
  const maxDur =
    maxDurationSeconds !== undefined
      ? Math.min(maxDurationSeconds, SECONDS_PER_DAY - 1)
      : SECONDS_PER_DAY - 1
  if (maxDur < minDurationSeconds) {
    return createAllDisabledGrid(baseGrid)
  }

  if (baseGrid.isOvernight) {
    const fromOff = offsetInWindow(baseGrid, fromParts)
    if (fromOff === null) {
      return createAllDisabledGrid(baseGrid)
    }
    const minToOff = fromOff + minDurationSeconds
    const maxToOff = Math.min(baseGrid.windowLengthSeconds, fromOff + maxDur)
    if (minToOff > maxToOff) {
      return createAllDisabledGrid(baseGrid)
    }
    return createTimeGrid({
      granularity: baseGrid.granularity,
      hourStep: baseGrid.hourStep,
      minuteStep: baseGrid.minuteStep,
      secondStep: baseGrid.secondStep,
      min: formatTimeValue(
        secondsToTimeParts((baseGrid.minSeconds + minToOff) % SECONDS_PER_DAY),
        "second",
      ),
      max: formatTimeValue(
        secondsToTimeParts((baseGrid.minSeconds + maxToOff) % SECONDS_PER_DAY),
        "second",
      ),
      isTimeDisabled: baseGrid.isTimeDisabled,
    })
  }

  if (!isTimeInWindow(baseGrid, fromParts)) {
    return createAllDisabledGrid(baseGrid)
  }

  const fromSec = timePartsToSeconds(fromParts)
  if (!effectiveAllowOvernight || forceSameDay) {
    const minSec = Math.max(baseGrid.minSeconds, fromSec + minDurationSeconds)
    const maxSec = Math.min(baseGrid.maxSeconds, fromSec + maxDur)
    if (minSec > maxSec) {
      return createAllDisabledGrid(baseGrid)
    }
    return createTimeGrid({
      granularity: baseGrid.granularity,
      hourStep: baseGrid.hourStep,
      minuteStep: baseGrid.minuteStep,
      secondStep: baseGrid.secondStep,
      min: formatTimeValue(secondsToTimeParts(minSec), "second"),
      max: formatTimeValue(secondsToTimeParts(maxSec), "second"),
      isTimeDisabled: baseGrid.isTimeDisabled,
    })
  }

  const fullDayMaxThreshold =
    baseGrid.granularity === "second"
      ? SECONDS_PER_DAY - 1
      : baseGrid.granularity === "hour"
        ? SECONDS_PER_DAY - 3_600
        : SECONDS_PER_DAY - 60
  const isFullDayBase =
    baseGrid.minSeconds === 0 && baseGrid.maxSeconds >= fullDayMaxThreshold
  return createTimeGrid({
    granularity: baseGrid.granularity,
    hourStep: baseGrid.hourStep,
    minuteStep: baseGrid.minuteStep,
    secondStep: baseGrid.secondStep,
    min: formatTimeValue(
      secondsToTimeParts((fromSec + minDurationSeconds) % SECONDS_PER_DAY),
      "second",
    ),
    max: formatTimeValue(
      secondsToTimeParts((fromSec + maxDur) % SECONDS_PER_DAY),
      "second",
    ),
    isTimeDisabled: isFullDayBase
      ? baseGrid.isTimeDisabled
      : (parts) => !isTimeEnabled(baseGrid, parts),
  })
}

/** Returns a memoized predicate checking whether a `from` candidate has zero reachable valid `to` times. */
export function createMemoizedRangeFromDisabledChecker(
  rules: TimeRangeValidationRules,
): (parts: TimeParts, canonical?: string) => boolean {
  const cache = new Map<string, boolean>()
  return (parts: TimeParts, canonical?: string): boolean => {
    if (isToRangeArithmeticallyEmpty(rules, parts)) {
      return true
    }
    if (!isTimeEnabled(rules.baseGrid, parts)) {
      return true
    }
    const key = canonical ?? formatTimeValue(parts, rules.baseGrid.granularity)
    const cached = cache.get(key)
    if (cached !== undefined) {
      return cached
    }
    const unreachable = !hasEnabledTime(deriveTimeRangeToGrid(rules, parts))
    cache.set(key, unreachable)
    return unreachable
  }
}

function nearestEnabledByElapsedDuration(
  targetGrid: TimeGrid,
  targetTime: TimeParts,
  newFromParts: TimeParts,
  targetDurationSeconds: number,
): TimeParts | null {
  const prev = stepEnabledTime(targetGrid, targetTime, -1, { loop: false })
  const next = stepEnabledTime(targetGrid, targetTime, 1, { loop: false })
  if (prev === null) {
    return next
  }
  if (next === null) {
    return prev
  }
  const prevDur = computeTimeRangeDurationSeconds(newFromParts, prev, {
    allowOvernight: true,
  })
  const nextDur = computeTimeRangeDurationSeconds(newFromParts, next, {
    allowOvernight: true,
  })
  if (prevDur === null) {
    return next
  }
  if (nextDur === null) {
    return prev
  }
  const prevDiff = Math.abs(prevDur - targetDurationSeconds)
  const nextDiff = Math.abs(nextDur - targetDurationSeconds)
  if (prevDiff !== nextDiff) {
    return prevDiff < nextDiff ? prev : next
  }
  return prevDur <= nextDur ? prev : next
}

/** Computes the clamped `to` target when shifting `from` under **Sticky Duration** (`durationPolicy="preserve"`). */
export function computeStickyDurationTarget(
  rules: TimeRangeValidationRules,
  newFromParts: TimeParts,
  targetDurationSeconds: number,
): TimeParts | null {
  if (!Number.isFinite(targetDurationSeconds) || targetDurationSeconds < 0) {
    return null
  }
  const { baseGrid } = rules
  const keepSameDay = !baseGrid.isOvernight && !rules.effectiveAllowOvernight
  const targetGrid = deriveTimeRangeToGrid(rules, newFromParts, keepSameDay)
  const maxAllowed =
    rules.maxDurationSeconds !== undefined
      ? Math.min(rules.maxDurationSeconds, SECONDS_PER_DAY - 1)
      : SECONDS_PER_DAY - 1

  if (targetDurationSeconds < rules.minDurationSeconds) {
    return firstEnabledTime(targetGrid)
  }
  if (targetDurationSeconds > maxAllowed) {
    return lastEnabledTime(targetGrid)
  }

  if (baseGrid.isOvernight || keepSameDay) {
    if (
      isStickyDurationWithinWindow(
        baseGrid,
        newFromParts,
        targetDurationSeconds,
      )
    ) {
      const shifted = shiftTimeBySeconds(newFromParts, targetDurationSeconds)
      if (!keepSameDay || shifted.dayOffset === 0) {
        return isTimeEnabled(targetGrid, shifted.time)
          ? shifted.time
          : nearestEnabledByElapsedDuration(
              targetGrid,
              shifted.time,
              newFromParts,
              targetDurationSeconds,
            )
      }
    }
    return lastEnabledTime(targetGrid)
  }

  const shifted = shiftTimeBySeconds(newFromParts, targetDurationSeconds)
  return isTimeEnabled(targetGrid, shifted.time)
    ? shifted.time
    : nearestEnabledByElapsedDuration(
        targetGrid,
        shifted.time,
        newFromParts,
        targetDurationSeconds,
      )
}

/** Returns `true` when `candidateParts` lies strictly between `fromParts` and `toParts` (including overnight ranges). */
export function isTimeBetweenRange(
  baseGrid: TimeGrid,
  candidateParts: TimeParts,
  fromParts: TimeParts | null,
  toParts: TimeParts | null,
  isOvernight: boolean,
): boolean {
  if (fromParts === null || toParts === null) {
    return false
  }
  if (baseGrid.isOvernight) {
    const cOff = offsetInWindow(baseGrid, candidateParts)
    const fOff = offsetInWindow(baseGrid, fromParts)
    const tOff = offsetInWindow(baseGrid, toParts)
    return (
      cOff !== null &&
      fOff !== null &&
      tOff !== null &&
      cOff > fOff &&
      cOff < tOff
    )
  }
  const cSec = timePartsToSeconds(candidateParts)
  const fSec = timePartsToSeconds(fromParts)
  const tSec = timePartsToSeconds(toParts)
  return isOvernight ? cSec > fSec || cSec < tSec : cSec > fSec && cSec < tSec
}

/** Returns `true` when a `Time Slot` represents the next calendar day (`+1d`) in an overnight range or **Overnight Window**. */
export function isSlotNextDayForRange(
  baseGrid: TimeGrid,
  candidateParts: TimeParts,
  fromParts: TimeParts | null,
  effectiveAllowOvernight: boolean,
): boolean {
  const cSec = timePartsToSeconds(candidateParts)
  if (baseGrid.isOvernight) {
    return cSec <= baseGrid.maxSeconds
  }
  return effectiveAllowOvernight && fromParts !== null
    ? cSec < timePartsToSeconds(fromParts)
    : false
}

/** Outcome of updating a single bound on a **Time Range** (including **Sticky Duration** shifts). */
export interface BoundRangeTransitionResult {
  readonly nextRange: TimeRangeValue
  readonly nextStickyDurationSeconds: number | null
  readonly wasStickyShift: boolean
  readonly clearedToByInvalidation: boolean
}

/** Parameters for `resolveBoundRangeTransition`. */
export interface ResolveBoundRangeTransitionParams {
  readonly currentRange: TimeRangeValue
  readonly bound: TimeRangeBound
  readonly next: TimeValue
  readonly rules: TimeRangeValidationRules
  readonly durationPolicy: TimeRangeDurationPolicy
  readonly stickyDurationSeconds: number | null
  readonly granularity: TimeGranularity
  readonly source: "overlay" | "external" | "inline"
}

/** Resolves the next **Time Range** and **Sticky Duration** state after editing `from` or `to`. */
export function resolveBoundRangeTransition(
  params: ResolveBoundRangeTransitionParams,
): BoundRangeTransitionResult {
  const {
    currentRange,
    bound,
    next,
    rules,
    durationPolicy,
    granularity,
    source,
  } = params
  const current = normalizeTimeRangeValue(currentRange)
  const currentFrom = current?.from ?? null
  const currentTo = current?.to ?? null
  let nextFrom = currentFrom
  let nextTo = currentTo
  let nextSticky = params.stickyDurationSeconds
  let wasStickyShift = false
  let clearedToByInvalidation = false

  if (bound === "from") {
    nextFrom = next
    if (next === null) {
      nextSticky = null
    } else {
      const nextFromParts = parseTimeValue(next)
      if (nextFromParts !== null && currentTo !== null) {
        if (durationPolicy === "preserve") {
          const currentDur =
            currentFrom !== null
              ? computeValidatedTimeRangeDuration(
                  rules,
                  currentFrom,
                  currentTo,
                  false,
                )
              : null
          if (nextSticky === null && currentDur !== null) {
            nextSticky = currentDur
          }
          if (nextSticky !== null) {
            const shiftedTo = computeStickyDurationTarget(
              rules,
              nextFromParts,
              nextSticky,
            )
            if (shiftedTo !== null) {
              const formattedTo = formatTimeValue(shiftedTo, granularity)
              wasStickyShift = formattedTo !== currentTo
              nextTo = formattedTo
            } else {
              nextTo = null
              clearedToByInvalidation = true
            }
          }
        } else {
          const stillValid =
            computeValidatedTimeRangeDuration(
              rules,
              nextFromParts,
              currentTo,
              true,
            ) !== null
          if (!stillValid && source !== "external") {
            nextTo = null
            clearedToByInvalidation = true
          }
        }
      } else if (
        nextFromParts !== null &&
        currentTo === null &&
        durationPolicy === "preserve" &&
        nextSticky !== null
      ) {
        const shiftedTo = computeStickyDurationTarget(
          rules,
          nextFromParts,
          nextSticky,
        )
        if (shiftedTo !== null) {
          nextTo = formatTimeValue(shiftedTo, granularity)
          wasStickyShift = true
        }
      }
    }
  } else {
    nextTo = next
    if (next !== null && nextFrom !== null) {
      const newDur = computeValidatedTimeRangeDuration(
        rules,
        nextFrom,
        next,
        false,
      )
      if (newDur !== null) {
        nextSticky = newDur
      }
    } else if (next === null) {
      nextSticky = null
    }
  }

  return {
    nextRange: normalizeTimeRangeValue({ from: nextFrom, to: nextTo }),
    nextStickyDurationSeconds: nextSticky,
    wasStickyShift,
    clearedToByInvalidation,
  }
}

/** Outcome of a two-click **Time Slot** interaction on a unified **Time Range** grid. */
export interface TwoClickSlotTransitionResult {
  readonly handled: boolean
  readonly nextRange: TimeRangeValue
  readonly completed: boolean
  readonly resetStickyDuration: boolean
}

/** Parameters for `resolveTwoClickSlotTransition`. */
export interface ResolveTwoClickSlotTransitionParams {
  readonly currentRange: TimeRangeValue
  readonly clickedValue: string
  readonly rules: TimeRangeValidationRules
  readonly isRangeDisabled: (parts: TimeParts, canonical?: string) => boolean
}

/** Resolves start/end selection transitions when clicking a **Time Slot** in standalone two-click mode. */
export function resolveTwoClickSlotTransition(
  params: ResolveTwoClickSlotTransitionParams,
): TwoClickSlotTransitionResult {
  const { currentRange, clickedValue, rules, isRangeDisabled } = params
  const clickedParts = parseTimeValue(clickedValue)
  if (clickedParts === null || !isTimeEnabled(rules.baseGrid, clickedParts)) {
    return {
      handled: false,
      nextRange: currentRange,
      completed: false,
      resetStickyDuration: false,
    }
  }

  const current = normalizeTimeRangeValue(currentRange)
  const fromValue =
    current !== null && current.to === null ? current.from : null
  const fromParts = fromValue !== null ? parseTimeValue(fromValue) : null

  if (fromValue === null || fromParts === null) {
    if (isRangeDisabled(clickedParts, clickedValue)) {
      return {
        handled: false,
        nextRange: currentRange,
        completed: false,
        resetStickyDuration: false,
      }
    }
    return {
      handled: true,
      nextRange: { from: clickedValue, to: null },
      completed: false,
      resetStickyDuration: true,
    }
  }

  if (areTimePartsEqual(clickedParts, fromParts)) {
    const allowZero = rules.minDurationSeconds === 0
    return {
      handled: true,
      nextRange: allowZero ? { from: clickedValue, to: clickedValue } : null,
      completed: allowZero,
      resetStickyDuration: false,
    }
  }

  const clickedBeforeFrom = rules.baseGrid.isOvernight
    ? (offsetInWindow(rules.baseGrid, clickedParts) ?? -1) <
      (offsetInWindow(rules.baseGrid, fromParts) ?? -1)
    : timePartsToSeconds(clickedParts) < timePartsToSeconds(fromParts)

  if (clickedBeforeFrom) {
    if (
      !rules.baseGrid.isOvernight &&
      rules.effectiveAllowOvernight &&
      computeValidatedTimeRangeDuration(
        rules,
        fromParts,
        clickedParts,
        true,
      ) !== null
    ) {
      return {
        handled: true,
        nextRange: { from: fromValue, to: clickedValue },
        completed: true,
        resetStickyDuration: false,
      }
    }
    if (!isRangeDisabled(clickedParts, clickedValue)) {
      return {
        handled: true,
        nextRange: { from: clickedValue, to: null },
        completed: false,
        resetStickyDuration: false,
      }
    }
    return {
      handled: false,
      nextRange: currentRange,
      completed: false,
      resetStickyDuration: false,
    }
  }

  if (
    computeValidatedTimeRangeDuration(rules, fromParts, clickedParts, true) !==
    null
  ) {
    return {
      handled: true,
      nextRange: { from: fromValue, to: clickedValue },
      completed: true,
      resetStickyDuration: false,
    }
  }

  if (!isRangeDisabled(clickedParts, clickedValue)) {
    return {
      handled: true,
      nextRange: { from: clickedValue, to: null },
      completed: false,
      resetStickyDuration: false,
    }
  }
  return {
    handled: false,
    nextRange: currentRange,
    completed: false,
    resetStickyDuration: false,
  }
}

/** Precomputed grids and validation rules produced by `createTimeRangeGridSet`. */
export interface TimeRangeGridSet {
  readonly baseGrid: TimeGrid
  readonly fromGrid: TimeGrid
  readonly rules: TimeRangeValidationRules
  readonly isRangeDisabled: (parts: TimeParts, canonical?: string) => boolean
  readonly minDurationSeconds: number
  readonly maxDurationSeconds: number | undefined
  readonly allowOvernight: boolean
}

/** Parameters for `createTimeRangeGridSet`. */
export interface CreateTimeRangeGridSetParams {
  readonly granularity: TimeGranularity
  readonly hourStep?: number | undefined
  readonly minuteStep?: number | undefined
  readonly secondStep?: number | undefined
  readonly minKey?: string | undefined
  readonly maxKey?: string | undefined
  readonly isTimeDisabled?: TimeDisabledPredicate | undefined
  readonly minDurationSeconds?: number | undefined
  readonly maxDurationSeconds?: number | undefined
  readonly allowOvernight?: boolean | undefined
}

/** Creates the base/from `TimeGrid` pair, validation rules, and memoized reachability checker for a **Time Range** picker. */
export function createTimeRangeGridSet(
  options: CreateTimeRangeGridSetParams,
): TimeRangeGridSet {
  const baseGrid = createTimeGrid({
    granularity: options.granularity,
    hourStep: options.hourStep,
    minuteStep: options.minuteStep,
    secondStep: options.secondStep,
    min: options.minKey,
    max: options.maxKey,
    isTimeDisabled: options.isTimeDisabled,
  })
  const minDurationSeconds =
    options.minDurationSeconds === undefined
      ? 1
      : Number.isFinite(options.minDurationSeconds)
        ? Math.max(0, Math.floor(options.minDurationSeconds))
        : 1
  const maxDurationSeconds =
    options.maxDurationSeconds !== undefined &&
    Number.isFinite(options.maxDurationSeconds)
      ? Math.max(0, Math.floor(options.maxDurationSeconds))
      : undefined
  const allowOvernight =
    (options.allowOvernight ?? false) ||
    isOvernightWindow(options.minKey, options.maxKey)
  const rules: TimeRangeValidationRules = {
    baseGrid,
    minDurationSeconds,
    maxDurationSeconds,
    effectiveAllowOvernight: allowOvernight,
  }
  const isRangeDisabled = createMemoizedRangeFromDisabledChecker(rules)
  const fromGrid = createTimeGrid({
    granularity: options.granularity,
    hourStep: options.hourStep,
    minuteStep: options.minuteStep,
    secondStep: options.secondStep,
    min: options.minKey,
    max: options.maxKey,
    isTimeDisabled: (parts, canonical) => isRangeDisabled(parts, canonical),
  })
  return {
    baseGrid,
    fromGrid,
    rules,
    isRangeDisabled,
    minDurationSeconds,
    maxDurationSeconds,
    allowOvernight,
  }
}

/** Follow-up action emitted when pressing `Enter` in an external range input. */
export type ExternalRangeEnterAction =
  | { readonly kind: "sync"; readonly from: string; readonly to: string }
  | { readonly kind: "focus-other"; readonly otherBound: TimeRangeBound }

/** Parameters for `resolveExternalRangeEnterAction`. */
export interface ResolveExternalRangeEnterActionParams {
  readonly bound: TimeRangeBound
  readonly nextCanonical: TimeValue
  readonly currentRange: TimeRangeValue
  readonly rules: TimeRangeValidationRules
}

/** Determines whether pressing `Enter` in an external range input commits/syncs or focuses the missing bound. */
export function resolveExternalRangeEnterAction(
  params: ResolveExternalRangeEnterActionParams,
): ExternalRangeEnterAction {
  const normCurrent = normalizeTimeRangeValue(params.currentRange)
  const fromVal =
    params.bound === "from" ? params.nextCanonical : (normCurrent?.from ?? null)
  const toVal =
    params.bound === "to" ? params.nextCanonical : (normCurrent?.to ?? null)
  const resolved = normalizeTimeRangeValue({ from: fromVal, to: toVal })
  if (resolved !== null && isCompleteTimeRangeValid(params.rules, resolved)) {
    return { kind: "sync", from: resolved.from, to: resolved.to }
  }
  if (
    (params.bound === "from" && toVal === null) ||
    (params.bound === "to" && fromVal === null)
  ) {
    return {
      kind: "focus-other",
      otherBound: params.bound === "from" ? "to" : "from",
    }
  }
  return { kind: "sync", from: "", to: "" }
}

/** Parameters for `formatStickyShiftAnnouncement`. */
export interface FormatStickyShiftAnnouncementParams {
  readonly nextRange: CompleteTimeRange
  readonly rules: TimeRangeValidationRules
  readonly granularity: TimeGranularity
  readonly format: (value: string) => string
  readonly formatDuration: (
    durationSeconds: number,
    granularity: TimeGranularity,
  ) => string
  readonly rangeSeparator: string
  readonly nextDayAnnouncement: string
}

/** Formats an `aria-live` announcement describing a range shifted by **Sticky Duration**. */
export function formatStickyShiftAnnouncement(
  params: FormatStickyShiftAnnouncementParams,
): string {
  const dur = computeValidatedTimeRangeDuration(
    params.rules,
    params.nextRange.from,
    params.nextRange.to,
    false,
  )
  const nextDayText = isOvernightTimeRange(
    params.nextRange.from,
    params.nextRange.to,
  )
    ? ` ${params.nextDayAnnouncement}`
    : ""
  const durText =
    dur !== null ? ` (${params.formatDuration(dur, params.granularity)})` : ""
  return `${params.format(params.nextRange.from)} ${params.rangeSeparator} ${params.format(params.nextRange.to)}${nextDayText}${durText}`
}

/** Parameters for `computeAppliedDurationRange`. */
export interface ComputeAppliedDurationRangeParams {
  readonly currentRange: TimeRangeValue
  readonly durationSeconds: number
  readonly rules: TimeRangeValidationRules
  readonly granularity: TimeGranularity
}

/** Computes a complete validated **Time Range** by adding `durationSeconds` to the current `from` bound. */
export function computeAppliedDurationRange(
  params: ComputeAppliedDurationRangeParams,
): CompleteTimeRange | null {
  const current = normalizeTimeRangeValue(params.currentRange)
  const fromParts = parseTimeValue(current?.from)
  if (
    fromParts === null ||
    !Number.isFinite(params.durationSeconds) ||
    params.durationSeconds < 0 ||
    params.durationSeconds >= SECONDS_PER_DAY
  ) {
    return null
  }
  const toGrid = deriveTimeRangeToGrid(params.rules, fromParts)
  const shifted = shiftTimeBySeconds(fromParts, params.durationSeconds)
  if (
    shifted.dayOffset < 0 ||
    shifted.dayOffset > (params.rules.effectiveAllowOvernight ? 1 : 0)
  ) {
    return null
  }
  if (!isTimeEnabled(toGrid, shifted.time)) {
    return null
  }
  const computedDuration = computeValidatedTimeRangeDuration(
    params.rules,
    fromParts,
    shifted.time,
    false,
  )
  if (computedDuration !== params.durationSeconds) {
    return null
  }
  const nextRange: CompleteTimeRange = {
    from: current!.from!,
    to: formatTimeValue(shifted.time, params.granularity),
  }
  return isCompleteTimeRangeValid(params.rules, nextRange) ? nextRange : null
}

/** Computed selection, range-position, and accessibility flags for a **Time Range** **Time Slot**. */
export interface EvaluatedTimeRangeSlotState {
  readonly isRangeStart: boolean
  readonly isRangeMiddle: boolean
  readonly isRangeEnd: boolean
  readonly isNextDay: boolean
  readonly derivedDisabled: boolean
  readonly durationSeconds: number | null
  readonly selected: boolean
  readonly ariaPressed: boolean
}

/** Parameters for `evaluateTimeRangeSlotState`. */
export interface EvaluateTimeRangeSlotStateParams {
  readonly value: string
  readonly parts: TimeParts
  readonly entryIsNextDay: boolean
  readonly range: TimeRangeValue
  readonly rangeParts: TimeRangeParts | null
  readonly isOvernight: boolean
  readonly derivedToGrid: TimeGrid
  readonly rules: TimeRangeValidationRules
  readonly isRangeDisabled: (parts: TimeParts, canonical?: string) => boolean
  readonly mode: "standalone" | TimeRangeBound
}

/** Evaluates range-boundary, middle-span, next-day, and disabled flags for a single **Time Slot**. */
export function evaluateTimeRangeSlotState(
  params: EvaluateTimeRangeSlotStateParams,
): EvaluatedTimeRangeSlotState {
  const {
    value,
    parts,
    entryIsNextDay,
    range,
    rangeParts,
    isOvernight,
    derivedToGrid,
    rules,
    isRangeDisabled,
    mode,
  } = params
  const toVal = range?.to ?? null
  const fromParts =
    rangeParts !== null ? rangeParts.from : parseTimeValue(range?.from)
  const toParts =
    rangeParts !== null ? rangeParts.to : parseTimeValue(range?.to)

  const isRangeStart = fromParts !== null && areTimePartsEqual(parts, fromParts)
  const isRangeEnd = toParts !== null && areTimePartsEqual(parts, toParts)
  const isRangeMiddle =
    !isRangeStart &&
    !isRangeEnd &&
    isTimeBetweenRange(rules.baseGrid, parts, fromParts, toParts, isOvernight)

  const isNextDay =
    entryIsNextDay ||
    (mode === "to"
      ? isSlotNextDayForRange(
          rules.baseGrid,
          parts,
          fromParts,
          rules.effectiveAllowOvernight,
        )
      : mode === "standalone" &&
          fromParts !== null &&
          (isRangeEnd || toParts === null)
        ? isSlotNextDayForRange(
            rules.baseGrid,
            parts,
            fromParts,
            rules.effectiveAllowOvernight,
          )
        : false)

  const baseEnabled = isTimeEnabled(rules.baseGrid, parts)
  const durationSeconds =
    baseEnabled &&
    fromParts !== null &&
    (mode === "to" || mode === "standalone")
      ? computeValidatedTimeRangeDuration(rules, fromParts, parts, true)
      : null

  let derivedDisabled = false
  if (!baseEnabled) {
    derivedDisabled = true
  } else if (mode === "from") {
    derivedDisabled = isRangeDisabled(parts, value)
  } else if (mode === "to") {
    derivedDisabled = !isTimeEnabled(derivedToGrid, parts)
  } else {
    const hasOpenStartOnly = fromParts !== null && toVal === null
    if (!hasOpenStartOnly) {
      derivedDisabled = isRangeDisabled(parts, value)
    } else if (!isRangeStart) {
      derivedDisabled =
        durationSeconds === null && isRangeDisabled(parts, value)
    }
  }
  const selected =
    mode === "from"
      ? isRangeStart
      : mode === "to"
        ? isRangeEnd
        : isRangeStart || isRangeEnd
  const ariaPressed =
    mode === "standalone"
      ? isRangeStart || isRangeEnd || isRangeMiddle
      : selected

  return {
    isRangeStart,
    isRangeMiddle,
    isRangeEnd,
    isNextDay,
    derivedDisabled,
    durationSeconds,
    selected,
    ariaPressed,
  }
}

/** Subset of `TimeRangePickerLabels` required to format **Time Slot** secondary and screen-reader labels. */
export interface TimeRangeSlotLabelsSubset {
  readonly rangeStart: string
  readonly rangeEnd: string
  readonly inRange: string
  readonly nextDay: string
  readonly nextDayAnnouncement: string
}

/** Parameters for `resolveTimeRangeSlotDisplayMeta`. */
export interface ResolveTimeRangeSlotDisplayMetaParams {
  readonly state: EvaluatedTimeRangeSlotState
  readonly mode: "standalone" | TimeRangeBound
  readonly granularity: TimeGranularity
  readonly formatDuration: (
    durationSeconds: number,
    granularity: TimeGranularity,
  ) => string
  readonly labels: TimeRangeSlotLabelsSubset
}

/** Derives formatted duration and screen-reader suffix metadata for an evaluated **Time Range** slot. */
export function resolveTimeRangeSlotDisplayMeta(
  params: ResolveTimeRangeSlotDisplayMetaParams,
): {
  readonly durationLabel: string | null
  readonly secondaryLabel: string | undefined
  readonly srOnlySuffix: string | undefined
} {
  const { state: s, mode, granularity, formatDuration, labels } = params
  const durationLabel =
    s.durationSeconds !== null
      ? formatDuration(s.durationSeconds, granularity)
      : null
  const srOnlySuffix =
    mode === "standalone"
      ? s.isRangeStart && s.isRangeEnd
        ? `${labels.rangeStart}, ${labels.rangeEnd}`
        : s.isRangeStart
          ? labels.rangeStart
          : s.isRangeEnd
            ? labels.rangeEnd
            : s.isRangeMiddle
              ? labels.inRange
              : undefined
      : undefined
  return {
    durationLabel,
    secondaryLabel:
      mode === "to" && durationLabel !== null
        ? `(${durationLabel})`
        : undefined,
    srOnlySuffix,
  }
}

/** Parameters for `resolveEnabledTimeRangePreset`. */
export interface ResolveEnabledTimeRangePresetParams {
  readonly raw: TimeRangeValue | undefined
  readonly rules: TimeRangeValidationRules
  readonly granularity: TimeGranularity
  readonly required: boolean
}

/** Canonicalizes and validates a static or dynamic **Time Range** preset against active `rules`. */
export function resolveEnabledTimeRangePreset(
  params: ResolveEnabledTimeRangePresetParams,
): {
  readonly valid: boolean
  readonly canonical: TimeRangeValue | undefined
} {
  const { raw, rules, granularity, required } = params
  if (raw === undefined) return { valid: false, canonical: undefined }
  const norm = normalizeTimeRangeValue(raw)
  if (norm === null) return { valid: !required, canonical: null }
  const f = parseTimeValue(norm.from)
  const t = parseTimeValue(norm.to)
  if (f === null || t === null) return { valid: false, canonical: undefined }
  const canonical: TimeRangeValue = {
    from: formatTimeValue(f, granularity),
    to: formatTimeValue(t, granularity),
  }
  const valid =
    isCompleteTimeRangeValid(rules, canonical) &&
    isTimeEnabled(rules.baseGrid, canonical.from) &&
    isTimeEnabled(rules.baseGrid, canonical.to)
  return { valid, canonical }
}
