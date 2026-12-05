import {
  formatTimeValue,
  parseTimeInput,
  resolveLocaleTimeFormat,
  resolveTimeParts,
  SECONDS_PER_DAY,
  SECONDS_PER_HOUR,
  SECONDS_PER_MINUTE,
  secondsToTimeParts,
  timePartsToSeconds,
  to12Hour,
  to24Hour,
  truncateTimeParts,
  type TimeGranularity,
  type TimeHourCycle,
  type TimeLocale,
  type TimeParts,
  type TimePeriod,
  type TimeRangeValue,
  type TimeValue,
} from "@/lib/time-grid-format"

export {
  areFlatRecordsEqual,
  areTimePartsEqual,
  compareTimeParts,
  DEFAULT_TIME_PICKER_LABELS,
  DEFAULT_TIME_RANGE_PICKER_LABELS,
  formatDisplayTime,
  formatDuration,
  formatTimeSegment,
  formatTimeValue,
  MAX_FORMATTER_CACHE_SIZE,
  normalizeTimeLocaleCode,
  parseTimeInput,
  parseTimeValue,
  resolveLocaleTimeFormat,
  resolveTimeParts,
  resolveTimePickerLabels,
  resolveTimeRangePickerLabels,
  SECONDS_PER_DAY,
  SECONDS_PER_HOUR,
  SECONDS_PER_MINUTE,
  secondsToTimeParts,
  stabilizeTimeLabels,
  stabilizeTimeLocale,
  timePartsToSeconds,
  to12Hour,
  to24Hour,
  truncateTimeParts,
  type CompleteTimeRange,
  type ParsedTimeInput,
  type ParseTimeInputOptions,
  type ResolvedLocaleTimeFormat,
  type TimeDisplayFormatOptions,
  type TimeGranularity,
  type TimeHourCycle,
  type TimeIntlHourCycle,
  type TimeLocale,
  type TimeParts,
  type TimePeriod,
  type TimePeriodPosition,
  type TimePickerLabels,
  type TimeRangePickerLabels,
  type TimeRangeValue,
  type TimeSegmentKind,
  type TimeValue,
} from "@/lib/time-grid-format"

// ---------------------------------------------------------------------------
// TimeGrid Engine: 00:00:00-Anchored Steps, Overnight Windows, O(1) Enablement
// ---------------------------------------------------------------------------

export type TimeDisabledPredicate = (parts: TimeParts, value: string) => boolean

export interface TimeGridOptions {
  readonly granularity?: TimeGranularity | undefined
  readonly hourStep?: number | undefined
  readonly minuteStep?: number | undefined
  readonly secondStep?: number | undefined
  readonly min?: TimeValue | TimeParts | undefined
  readonly max?: TimeValue | TimeParts | undefined
  readonly isTimeDisabled?: TimeDisabledPredicate | undefined
}

export interface TimeGridFilter {
  readonly period?: TimePeriod | undefined
  readonly hour?: number | undefined
  readonly minute?: number | undefined
  readonly second?: number | undefined
}

export interface TimeGrid {
  readonly granularity: TimeGranularity
  readonly hourStep: number
  readonly minuteStep: number
  readonly secondStep: number
  readonly hours: readonly number[]
  readonly minutes: readonly number[]
  readonly seconds: readonly number[]
  readonly min: TimeParts
  readonly max: TimeParts
  readonly minSeconds: number
  readonly maxSeconds: number
  readonly isOvernight: boolean
  readonly windowLengthSeconds: number
  readonly isTimeDisabled: TimeDisabledPredicate | undefined
}

interface FieldBounds {
  readonly hMin: number
  readonly hMax: number
  readonly hStep: number
  readonly mMin: number
  readonly mMax: number
  readonly mStep: number
  readonly sMin: number
  readonly sMax: number
  readonly sStep: number
}

const DEFAULT_MIN_PARTS: TimeParts = Object.freeze({
  hour: 0,
  minute: 0,
  second: 0,
})

const DEFAULT_MAX_PARTS: TimeParts = Object.freeze({
  hour: 23,
  minute: 59,
  second: 59,
})

function clampStep(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value < 1) {
    return 1
  }
  return Math.floor(value)
}

function buildStepSeries(
  limitExclusive: number,
  step: number,
): readonly number[] {
  const result: number[] = []
  for (let v = 0; v < limitExclusive; v += step) {
    result.push(v)
  }
  return Object.freeze(result)
}

export function createTimeGrid(options: TimeGridOptions = {}): TimeGrid {
  const granularity: TimeGranularity = options.granularity ?? "minute"
  const hourStep = clampStep(options.hourStep)
  const minuteStep = clampStep(options.minuteStep)
  const secondStep = clampStep(options.secondStep)

  const hours = buildStepSeries(24, hourStep)
  const minutes =
    granularity === "hour"
      ? Object.freeze([0])
      : buildStepSeries(60, minuteStep)
  const seconds =
    granularity === "second"
      ? buildStepSeries(60, secondStep)
      : Object.freeze([0])

  const min = resolveTimeParts(options.min) ?? DEFAULT_MIN_PARTS
  const max = resolveTimeParts(options.max) ?? DEFAULT_MAX_PARTS
  const minSeconds = timePartsToSeconds(min)
  const maxSeconds = timePartsToSeconds(max)
  const isOvernight = minSeconds > maxSeconds
  const windowLengthSeconds = isOvernight
    ? SECONDS_PER_DAY - minSeconds + maxSeconds
    : maxSeconds - minSeconds

  return Object.freeze({
    granularity,
    hourStep,
    minuteStep,
    secondStep,
    hours,
    minutes,
    seconds,
    min,
    max,
    minSeconds,
    maxSeconds,
    isOvernight,
    windowLengthSeconds,
    isTimeDisabled: options.isTimeDisabled,
  })
}

export function isTimeInWindow(
  grid: TimeGrid,
  time: TimeValue | TimeParts | undefined,
): boolean {
  const parts = resolveTimeParts(time)
  if (parts === null) {
    return false
  }
  const sec = timePartsToSeconds(parts)
  if (grid.isOvernight) {
    return sec >= grid.minSeconds || sec <= grid.maxSeconds
  }
  return sec >= grid.minSeconds && sec <= grid.maxSeconds
}

export function isTimeOnGrid(
  grid: TimeGrid,
  time: TimeValue | TimeParts | undefined,
): boolean {
  const parts = resolveTimeParts(time)
  if (parts === null) {
    return false
  }
  if (parts.hour % grid.hourStep !== 0) {
    return false
  }
  if (grid.granularity === "hour") {
    return parts.minute === 0 && parts.second === 0
  }
  if (parts.minute % grid.minuteStep !== 0) {
    return false
  }
  if (grid.granularity === "minute") {
    return parts.second === 0
  }
  return parts.second % grid.secondStep === 0
}

function isPartsDisabledByPredicate(grid: TimeGrid, parts: TimeParts): boolean {
  if (grid.isTimeDisabled === undefined) {
    return false
  }
  return grid.isTimeDisabled(parts, formatTimeValue(parts, grid.granularity))
}

export function isTimeEnabled(
  grid: TimeGrid,
  time: TimeValue | TimeParts | undefined,
): boolean {
  const parts = resolveTimeParts(time)
  if (parts === null) {
    return false
  }
  if (!isTimeOnGrid(grid, parts) || !isTimeInWindow(grid, parts)) {
    return false
  }
  return !isPartsDisabledByPredicate(grid, parts)
}

function resolveFieldBounds(
  grid: TimeGrid,
  filter?: TimeGridFilter,
): FieldBounds | null {
  const hStep = grid.hourStep
  let hMin = 0
  let hMax = Math.floor(23 / hStep) * hStep

  if (filter?.period === "am") {
    hMax = Math.floor(11 / hStep) * hStep
  } else if (filter?.period === "pm") {
    hMin = Math.ceil(12 / hStep) * hStep
  }

  if (filter?.hour !== undefined) {
    const fh = filter.hour
    if (
      !Number.isInteger(fh) ||
      fh < 0 ||
      fh > 23 ||
      fh % hStep !== 0 ||
      fh < hMin ||
      fh > hMax
    ) {
      return null
    }
    hMin = fh
    hMax = fh
  }
  if (hMin > hMax) {
    return null
  }

  const mStep = grid.granularity === "hour" ? 60 : grid.minuteStep
  let mMin = 0
  let mMax = grid.granularity === "hour" ? 0 : Math.floor(59 / mStep) * mStep
  if (filter?.minute !== undefined) {
    const fm = filter.minute
    if (
      !Number.isInteger(fm) ||
      fm < 0 ||
      fm > 59 ||
      (grid.granularity === "hour" ? fm !== 0 : fm % mStep !== 0)
    ) {
      return null
    }
    mMin = fm
    mMax = fm
  }

  const sStep = grid.granularity === "second" ? grid.secondStep : 60
  let sMin = 0
  let sMax = grid.granularity === "second" ? Math.floor(59 / sStep) * sStep : 0
  if (filter?.second !== undefined) {
    const fs = filter.second
    if (
      !Number.isInteger(fs) ||
      fs < 0 ||
      fs > 59 ||
      (grid.granularity === "second" ? fs % sStep !== 0 : fs !== 0)
    ) {
      return null
    }
    sMin = fs
    sMax = fs
  }

  return { hMin, hMax, hStep, mMin, mMax, mStep, sMin, sMax, sStep }
}

function ceilInProgression(
  value: number,
  min: number,
  max: number,
  step: number,
): number | null {
  if (value <= min) {
    return min
  }
  if (value > max) {
    return null
  }
  const next = min + Math.ceil((value - min) / step) * step
  return next <= max ? next : null
}

function floorInProgression(
  value: number,
  min: number,
  max: number,
  step: number,
): number | null {
  if (value < min) {
    return null
  }
  if (value >= max) {
    return max
  }
  return min + Math.floor((value - min) / step) * step
}

/**
 * O(1) field-by-field ceiling with carry: returns the smallest grid time
 * matching `bounds` inside the linear interval `[startSec, endSec]`.
 */
function ceilGridTimeInLinearInterval(
  bounds: FieldBounds,
  startSec: number,
  endSec: number,
): TimeParts | null {
  if (startSec > endSec || endSec < 0 || startSec >= SECONDS_PER_DAY) {
    return null
  }
  const clampedStart = Math.max(0, startSec)
  const clampedEnd = Math.min(SECONDS_PER_DAY - 1, endSec)
  const sh = Math.floor(clampedStart / SECONDS_PER_HOUR)
  const sm = Math.floor((clampedStart % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)
  const ss = clampedStart % SECONDS_PER_MINUTE

  let h = ceilInProgression(sh, bounds.hMin, bounds.hMax, bounds.hStep)
  if (h === null) {
    return null
  }

  let m: number
  let s: number
  if (h > sh) {
    m = bounds.mMin
    s = bounds.sMin
  } else {
    const mCandidate = ceilInProgression(
      sm,
      bounds.mMin,
      bounds.mMax,
      bounds.mStep,
    )
    if (mCandidate === null) {
      const hNext = ceilInProgression(
        h + 1,
        bounds.hMin,
        bounds.hMax,
        bounds.hStep,
      )
      if (hNext === null) {
        return null
      }
      h = hNext
      m = bounds.mMin
      s = bounds.sMin
    } else if (mCandidate > sm) {
      m = mCandidate
      s = bounds.sMin
    } else {
      m = mCandidate
      const sCandidate = ceilInProgression(
        ss,
        bounds.sMin,
        bounds.sMax,
        bounds.sStep,
      )
      if (sCandidate !== null) {
        s = sCandidate
      } else {
        const mNext = ceilInProgression(
          m + 1,
          bounds.mMin,
          bounds.mMax,
          bounds.mStep,
        )
        if (mNext !== null) {
          m = mNext
          s = bounds.sMin
        } else {
          const hNext = ceilInProgression(
            h + 1,
            bounds.hMin,
            bounds.hMax,
            bounds.hStep,
          )
          if (hNext === null) {
            return null
          }
          h = hNext
          m = bounds.mMin
          s = bounds.sMin
        }
      }
    }
  }

  const candidateSec = h * SECONDS_PER_HOUR + m * SECONDS_PER_MINUTE + s
  return candidateSec <= clampedEnd ? { hour: h, minute: m, second: s } : null
}

/**
 * O(1) field-by-field floor with borrow: returns the largest grid time
 * matching `bounds` inside the linear interval `[startSec, endSec]`.
 */
function floorGridTimeInLinearInterval(
  bounds: FieldBounds,
  startSec: number,
  endSec: number,
): TimeParts | null {
  if (startSec > endSec || endSec < 0 || startSec >= SECONDS_PER_DAY) {
    return null
  }
  const clampedStart = Math.max(0, startSec)
  const clampedEnd = Math.min(SECONDS_PER_DAY - 1, endSec)
  const eh = Math.floor(clampedEnd / SECONDS_PER_HOUR)
  const em = Math.floor((clampedEnd % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)
  const es = clampedEnd % SECONDS_PER_MINUTE

  let h = floorInProgression(eh, bounds.hMin, bounds.hMax, bounds.hStep)
  if (h === null) {
    return null
  }

  let m: number
  let s: number
  if (h < eh) {
    m = bounds.mMax
    s = bounds.sMax
  } else {
    const mCandidate = floorInProgression(
      em,
      bounds.mMin,
      bounds.mMax,
      bounds.mStep,
    )
    if (mCandidate === null) {
      const hPrev = floorInProgression(
        h - 1,
        bounds.hMin,
        bounds.hMax,
        bounds.hStep,
      )
      if (hPrev === null) {
        return null
      }
      h = hPrev
      m = bounds.mMax
      s = bounds.sMax
    } else if (mCandidate < em) {
      m = mCandidate
      s = bounds.sMax
    } else {
      m = mCandidate
      const sCandidate = floorInProgression(
        es,
        bounds.sMin,
        bounds.sMax,
        bounds.sStep,
      )
      if (sCandidate !== null) {
        s = sCandidate
      } else {
        const mPrev = floorInProgression(
          m - 1,
          bounds.mMin,
          bounds.mMax,
          bounds.mStep,
        )
        if (mPrev !== null) {
          m = mPrev
          s = bounds.sMax
        } else {
          const hPrev = floorInProgression(
            h - 1,
            bounds.hMin,
            bounds.hMax,
            bounds.hStep,
          )
          if (hPrev === null) {
            return null
          }
          h = hPrev
          m = bounds.mMax
          s = bounds.sMax
        }
      }
    }
  }

  const candidateSec = h * SECONDS_PER_HOUR + m * SECONDS_PER_MINUTE + s
  return candidateSec >= clampedStart ? { hour: h, minute: m, second: s } : null
}

function findFirstEnabledInLinearInterval(
  grid: TimeGrid,
  bounds: FieldBounds,
  startSec: number,
  endSec: number,
): TimeParts | null {
  let current = ceilGridTimeInLinearInterval(bounds, startSec, endSec)
  if (grid.isTimeDisabled === undefined) {
    return current
  }
  while (current !== null) {
    if (!isPartsDisabledByPredicate(grid, current)) {
      return current
    }
    const nextSec = timePartsToSeconds(current) + 1
    current = ceilGridTimeInLinearInterval(bounds, nextSec, endSec)
  }
  return null
}

function findLastEnabledInLinearInterval(
  grid: TimeGrid,
  bounds: FieldBounds,
  startSec: number,
  endSec: number,
): TimeParts | null {
  let current = floorGridTimeInLinearInterval(bounds, startSec, endSec)
  if (grid.isTimeDisabled === undefined) {
    return current
  }
  while (current !== null) {
    if (!isPartsDisabledByPredicate(grid, current)) {
      return current
    }
    const prevSec = timePartsToSeconds(current) - 1
    current = floorGridTimeInLinearInterval(bounds, startSec, prevSec)
  }
  return null
}

function getLinearGridIndex(grid: TimeGrid, parts: TimeParts): number {
  const mCount = grid.minutes.length
  const sCount = grid.seconds.length
  const hIdx = parts.hour / grid.hourStep
  const mIdx = grid.granularity === "hour" ? 0 : parts.minute / grid.minuteStep
  const sIdx =
    grid.granularity === "second" ? parts.second / grid.secondStep : 0
  return hIdx * (mCount * sCount) + mIdx * sCount + sIdx
}

function countGridTimesInLinearInterval(
  grid: TimeGrid,
  bounds: FieldBounds,
  startSec: number,
  endSec: number,
): number {
  const first = ceilGridTimeInLinearInterval(bounds, startSec, endSec)
  if (first === null) {
    return 0
  }
  const last = floorGridTimeInLinearInterval(bounds, startSec, endSec)
  if (last === null) {
    return 0
  }
  return getLinearGridIndex(grid, last) - getLinearGridIndex(grid, first) + 1
}

export function countGridTimes(grid: TimeGrid): number {
  const bounds = resolveFieldBounds(grid)
  if (bounds === null) {
    return 0
  }
  if (!grid.isOvernight) {
    return countGridTimesInLinearInterval(
      grid,
      bounds,
      grid.minSeconds,
      grid.maxSeconds,
    )
  }
  return (
    countGridTimesInLinearInterval(
      grid,
      bounds,
      grid.minSeconds,
      SECONDS_PER_DAY - 1,
    ) + countGridTimesInLinearInterval(grid, bounds, 0, grid.maxSeconds)
  )
}

export function firstEnabledTime(
  grid: TimeGrid,
  filter?: TimeGridFilter,
): TimeParts | null {
  const bounds = resolveFieldBounds(grid, filter)
  if (bounds === null) {
    return null
  }
  if (!grid.isOvernight) {
    return findFirstEnabledInLinearInterval(
      grid,
      bounds,
      grid.minSeconds,
      grid.maxSeconds,
    )
  }
  return (
    findFirstEnabledInLinearInterval(
      grid,
      bounds,
      grid.minSeconds,
      SECONDS_PER_DAY - 1,
    ) ?? findFirstEnabledInLinearInterval(grid, bounds, 0, grid.maxSeconds)
  )
}

export function lastEnabledTime(
  grid: TimeGrid,
  filter?: TimeGridFilter,
): TimeParts | null {
  const bounds = resolveFieldBounds(grid, filter)
  if (bounds === null) {
    return null
  }
  if (!grid.isOvernight) {
    return findLastEnabledInLinearInterval(
      grid,
      bounds,
      grid.minSeconds,
      grid.maxSeconds,
    )
  }
  return (
    findLastEnabledInLinearInterval(grid, bounds, 0, grid.maxSeconds) ??
    findLastEnabledInLinearInterval(
      grid,
      bounds,
      grid.minSeconds,
      SECONDS_PER_DAY - 1,
    )
  )
}

export function hasEnabledTime(
  grid: TimeGrid,
  filter?: TimeGridFilter,
): boolean {
  return firstEnabledTime(grid, filter) !== null
}

function offsetSecondsInWindow(grid: TimeGrid, sec: number): number {
  if (!grid.isOvernight) {
    return sec - grid.minSeconds
  }
  return sec >= grid.minSeconds
    ? sec - grid.minSeconds
    : SECONDS_PER_DAY - grid.minSeconds + sec
}

function circularDistanceSeconds(aSec: number, bSec: number): number {
  const diff = Math.abs(aSec - bSec)
  return Math.min(diff, SECONDS_PER_DAY - diff)
}

export function nearestEnabledTime(
  grid: TimeGrid,
  target: TimeValue | TimeParts | undefined,
  filter?: TimeGridFilter,
): TimeParts | null {
  const targetParts = resolveTimeParts(target)
  if (targetParts === null) {
    return firstEnabledTime(grid, filter)
  }
  const bounds = resolveFieldBounds(grid, filter)
  if (bounds === null) {
    return null
  }
  const targetSec = timePartsToSeconds(targetParts)

  if (!grid.isOvernight) {
    const prev =
      targetSec >= grid.minSeconds
        ? findLastEnabledInLinearInterval(
            grid,
            bounds,
            grid.minSeconds,
            Math.min(targetSec, grid.maxSeconds),
          )
        : null
    const next =
      targetSec <= grid.maxSeconds
        ? findFirstEnabledInLinearInterval(
            grid,
            bounds,
            Math.max(targetSec, grid.minSeconds),
            grid.maxSeconds,
          )
        : null
    if (prev === null) {
      return next
    }
    if (next === null) {
      return prev
    }
    const prevDist = Math.abs(timePartsToSeconds(prev) - targetSec)
    const nextDist = Math.abs(timePartsToSeconds(next) - targetSec)
    // Daytime ties break to the earlier time (prev).
    return prevDist <= nextDist ? prev : next
  }

  const candidates: TimeParts[] = []
  const pushCandidate = (candidate: TimeParts | null) => {
    if (candidate !== null) {
      candidates.push(candidate)
    }
  }

  pushCandidate(
    findFirstEnabledInLinearInterval(
      grid,
      bounds,
      grid.minSeconds,
      SECONDS_PER_DAY - 1,
    ),
  )
  pushCandidate(
    findLastEnabledInLinearInterval(
      grid,
      bounds,
      grid.minSeconds,
      SECONDS_PER_DAY - 1,
    ),
  )
  pushCandidate(
    findFirstEnabledInLinearInterval(grid, bounds, 0, grid.maxSeconds),
  )
  pushCandidate(
    findLastEnabledInLinearInterval(grid, bounds, 0, grid.maxSeconds),
  )

  if (targetSec >= grid.minSeconds) {
    pushCandidate(
      findLastEnabledInLinearInterval(grid, bounds, grid.minSeconds, targetSec),
    )
    pushCandidate(
      findFirstEnabledInLinearInterval(
        grid,
        bounds,
        targetSec,
        SECONDS_PER_DAY - 1,
      ),
    )
  }
  if (targetSec <= grid.maxSeconds) {
    pushCandidate(findLastEnabledInLinearInterval(grid, bounds, 0, targetSec))
    pushCandidate(
      findFirstEnabledInLinearInterval(
        grid,
        bounds,
        targetSec,
        grid.maxSeconds,
      ),
    )
  }

  let best: TimeParts | null = null
  let bestDist = Number.POSITIVE_INFINITY
  let bestOffset = Number.POSITIVE_INFINITY

  for (const candidate of candidates) {
    const candidateSec = timePartsToSeconds(candidate)
    const dist = circularDistanceSeconds(candidateSec, targetSec)
    const offset = offsetSecondsInWindow(grid, candidateSec)
    if (dist < bestDist || (dist === bestDist && offset < bestOffset)) {
      bestDist = dist
      bestOffset = offset
      best = candidate
    }
  }

  return best
}

export interface StepEnabledTimeOptions {
  readonly loop?: boolean | undefined
}

function findNextEnabledAfter(
  grid: TimeGrid,
  bounds: FieldBounds,
  sec: number,
): TimeParts | null {
  if (!grid.isOvernight) {
    return findFirstEnabledInLinearInterval(
      grid,
      bounds,
      Math.max(grid.minSeconds, sec + 1),
      grid.maxSeconds,
    )
  }
  if (sec >= grid.minSeconds) {
    return (
      findFirstEnabledInLinearInterval(
        grid,
        bounds,
        sec + 1,
        SECONDS_PER_DAY - 1,
      ) ?? findFirstEnabledInLinearInterval(grid, bounds, 0, grid.maxSeconds)
    )
  }
  if (sec <= grid.maxSeconds) {
    return findFirstEnabledInLinearInterval(
      grid,
      bounds,
      sec + 1,
      grid.maxSeconds,
    )
  }
  return firstEnabledTime(grid)
}

function findPrevEnabledBefore(
  grid: TimeGrid,
  bounds: FieldBounds,
  sec: number,
): TimeParts | null {
  if (!grid.isOvernight) {
    return findLastEnabledInLinearInterval(
      grid,
      bounds,
      grid.minSeconds,
      Math.min(grid.maxSeconds, sec - 1),
    )
  }
  if (sec <= grid.maxSeconds) {
    return (
      findLastEnabledInLinearInterval(grid, bounds, 0, sec - 1) ??
      findLastEnabledInLinearInterval(
        grid,
        bounds,
        grid.minSeconds,
        SECONDS_PER_DAY - 1,
      )
    )
  }
  if (sec >= grid.minSeconds) {
    return findLastEnabledInLinearInterval(
      grid,
      bounds,
      grid.minSeconds,
      sec - 1,
    )
  }
  return lastEnabledTime(grid)
}

export function stepEnabledTime(
  grid: TimeGrid,
  current: TimeValue | TimeParts | undefined,
  delta: number,
  options?: StepEnabledTimeOptions,
): TimeParts | null {
  const steps = Math.trunc(delta)
  const currentParts = resolveTimeParts(current)
  if (currentParts === null) {
    return steps < 0 ? lastEnabledTime(grid) : firstEnabledTime(grid)
  }
  if (steps === 0) {
    return isTimeEnabled(grid, currentParts)
      ? currentParts
      : nearestEnabledTime(grid, currentParts)
  }

  const bounds = resolveFieldBounds(grid)
  if (bounds === null) {
    return null
  }

  const forward = steps > 0
  const count = Math.abs(steps)
  const loop = options?.loop === true
  let cursor = currentParts
  let moved = false

  for (let i = 0; i < count; i += 1) {
    const cursorSec = timePartsToSeconds(cursor)
    const next = forward
      ? findNextEnabledAfter(grid, bounds, cursorSec)
      : findPrevEnabledBefore(grid, bounds, cursorSec)
    if (next !== null) {
      cursor = next
      moved = true
      continue
    }
    if (loop) {
      const wrapped = forward ? firstEnabledTime(grid) : lastEnabledTime(grid)
      if (wrapped === null) {
        return null
      }
      cursor = wrapped
      moved = true
      continue
    }
    if (!moved && !isTimeEnabled(grid, cursor)) {
      return forward ? lastEnabledTime(grid) : firstEnabledTime(grid)
    }
    return cursor
  }

  return cursor
}

export type TimeColumnKind = "hour" | "minute" | "second" | "period"

export type ColumnPick =
  | { readonly column: "hour"; readonly value: number }
  | { readonly column: "minute"; readonly value: number }
  | { readonly column: "second"; readonly value: number }
  | { readonly column: "period"; readonly value: TimePeriod }

export interface ColumnGoal {
  readonly hour?: number | undefined
  readonly hour12?: number | undefined
  readonly minute?: number | undefined
  readonly second?: number | undefined
  readonly period?: TimePeriod | undefined
}

export function updateColumnGoal(
  goal: ColumnGoal | null | undefined,
  pick: ColumnPick,
  resolved?: TimeParts | null,
): ColumnGoal {
  const prev = goal ?? {}
  if (pick.column === "hour") {
    const { hour12, period } = to12Hour(pick.value)
    return {
      ...prev,
      hour: pick.value,
      hour12,
      period,
    }
  }
  if (pick.column === "minute") {
    return {
      ...prev,
      minute: pick.value,
      ...(prev.hour === undefined && resolved != null
        ? {
            hour: resolved.hour,
            hour12: to12Hour(resolved.hour).hour12,
            period: to12Hour(resolved.hour).period,
          }
        : {}),
    }
  }
  if (pick.column === "second") {
    return {
      ...prev,
      second: pick.value,
    }
  }
  const desiredHour =
    prev.hour12 !== undefined
      ? to24Hour(prev.hour12, pick.value)
      : prev.hour !== undefined
        ? (prev.hour % 12) + (pick.value === "pm" ? 12 : 0)
        : resolved?.hour
  return {
    ...prev,
    period: pick.value,
    ...(desiredHour !== undefined ? { hour: desiredHour } : {}),
  }
}

export function resolveColumnPick(
  grid: TimeGrid,
  current: TimeValue | TimeParts | undefined,
  pick: ColumnPick,
  goal?: ColumnGoal | null,
): TimeParts | null {
  const currentParts = resolveTimeParts(current)
  const baseHour = goal?.hour ?? currentParts?.hour ?? 0
  const baseMinute = goal?.minute ?? currentParts?.minute ?? 0
  const baseSecond = goal?.second ?? currentParts?.second ?? 0

  if (pick.column === "hour") {
    const target = truncateTimeParts(
      { hour: pick.value, minute: baseMinute, second: baseSecond },
      grid.granularity,
    )
    return nearestEnabledTime(grid, target, { hour: pick.value })
  }

  if (pick.column === "minute") {
    if (currentParts !== null) {
      const sameHourTarget = truncateTimeParts(
        { hour: currentParts.hour, minute: pick.value, second: baseSecond },
        grid.granularity,
      )
      const sameHour = nearestEnabledTime(grid, sameHourTarget, {
        hour: currentParts.hour,
        minute: pick.value,
      })
      if (sameHour !== null) {
        return sameHour
      }
    }
    const target = truncateTimeParts(
      { hour: baseHour, minute: pick.value, second: baseSecond },
      grid.granularity,
    )
    return nearestEnabledTime(grid, target, { minute: pick.value })
  }

  if (pick.column === "second") {
    if (currentParts !== null) {
      const sameMinTarget: TimeParts = {
        hour: currentParts.hour,
        minute: currentParts.minute,
        second: pick.value,
      }
      const sameMin = nearestEnabledTime(grid, sameMinTarget, {
        hour: currentParts.hour,
        minute: currentParts.minute,
        second: pick.value,
      })
      if (sameMin !== null) {
        return sameMin
      }
      const sameHour = nearestEnabledTime(grid, sameMinTarget, {
        hour: currentParts.hour,
        second: pick.value,
      })
      if (sameHour !== null) {
        return sameHour
      }
    }
    const target: TimeParts = {
      hour: baseHour,
      minute: baseMinute,
      second: pick.value,
    }
    return nearestEnabledTime(grid, target, { second: pick.value })
  }

  const desiredHour =
    goal?.hour12 !== undefined
      ? to24Hour(goal.hour12, pick.value)
      : goal?.hour !== undefined
        ? (goal.hour % 12) + (pick.value === "pm" ? 12 : 0)
        : currentParts !== null
          ? (currentParts.hour % 12) + (pick.value === "pm" ? 12 : 0)
          : pick.value === "pm"
            ? 12
            : 0
  const target = truncateTimeParts(
    { hour: desiredHour, minute: baseMinute, second: baseSecond },
    grid.granularity,
  )
  return nearestEnabledTime(grid, target, { period: pick.value })
}

export interface TimeGridEntry {
  readonly parts: TimeParts
  readonly value: string
  readonly seconds: number
  readonly disabled: boolean
  readonly isNextDay: boolean
}

export interface EnumerateGridTimesOptions {
  readonly maxCount?: number | undefined
  readonly includeDisabled?: boolean | undefined
}

function collectSegmentEntries(
  grid: TimeGrid,
  bounds: FieldBounds,
  startSec: number,
  endSec: number,
  isNextDay: boolean,
  includeDisabled: boolean,
  maxCount: number,
  output: TimeGridEntry[],
): void {
  if (output.length >= maxCount) {
    return
  }
  let current = ceilGridTimeInLinearInterval(bounds, startSec, endSec)
  while (current !== null && output.length < maxCount) {
    const value = formatTimeValue(current, grid.granularity)
    const disabled =
      grid.isTimeDisabled !== undefined
        ? grid.isTimeDisabled(current, value)
        : false
    if (includeDisabled || !disabled) {
      output.push({
        parts: current,
        value,
        seconds: timePartsToSeconds(current),
        disabled,
        isNextDay,
      })
    }
    const nextSec = timePartsToSeconds(current) + 1
    current = ceilGridTimeInLinearInterval(bounds, nextSec, endSec)
  }
}

export function enumerateGridTimes(
  grid: TimeGrid,
  options?: EnumerateGridTimesOptions,
): readonly TimeGridEntry[] {
  const maxCount =
    options?.maxCount === undefined
      ? Number.POSITIVE_INFINITY
      : !Number.isFinite(options.maxCount)
        ? Number.POSITIVE_INFINITY
        : Math.max(0, Math.floor(options.maxCount))
  if (maxCount === 0) {
    return []
  }

  const bounds = resolveFieldBounds(grid)
  if (bounds === null) {
    return []
  }

  const includeDisabled = options?.includeDisabled !== false
  const entries: TimeGridEntry[] = []

  if (!grid.isOvernight) {
    collectSegmentEntries(
      grid,
      bounds,
      grid.minSeconds,
      grid.maxSeconds,
      false,
      includeDisabled,
      maxCount,
      entries,
    )
    return entries
  }

  collectSegmentEntries(
    grid,
    bounds,
    grid.minSeconds,
    SECONDS_PER_DAY - 1,
    false,
    includeDisabled,
    maxCount,
    entries,
  )
  collectSegmentEntries(
    grid,
    bounds,
    0,
    grid.maxSeconds,
    true,
    includeDisabled,
    maxCount,
    entries,
  )
  return entries
}

export interface ResolveTypedTimeOptions {
  readonly grid: TimeGrid
  readonly hourCycle?: TimeHourCycle | undefined
  readonly locale?: TimeLocale | undefined
  readonly referenceTime?: TimeValue | TimeParts | undefined
  readonly snapToGrid?: boolean | undefined
}

export interface DisambiguateBare12HourOptions {
  readonly grid: TimeGrid
  readonly referenceTime?: TimeValue | TimeParts | undefined
}

/**
 * Disambiguates a bare `1..12` hour input in a 12-hour display cycle against
 * the active `TimeGrid`, checking enabled status first (`amEnabled !== pmEnabled`),
 * then window membership (`amInWindow !== pmInWindow`), and finally falling
 * back to `referenceTime`'s period (defaulting `12` to PM and `1..11` to AM).
 * Returns `null` when neither AM nor PM falls inside the grid window.
 */
export function disambiguateBare12HourParts(
  truncated: TimeParts,
  options: DisambiguateBare12HourOptions,
): TimeParts | null {
  if (truncated.hour < 1 || truncated.hour > 12) {
    return truncated
  }
  const { grid } = options
  const amCandidate: TimeParts = {
    hour: truncated.hour === 12 ? 0 : truncated.hour,
    minute: truncated.minute,
    second: truncated.second,
  }
  const pmCandidate: TimeParts = {
    hour: truncated.hour === 12 ? 12 : truncated.hour + 12,
    minute: truncated.minute,
    second: truncated.second,
  }

  const amEnabled = isTimeEnabled(grid, amCandidate)
  const pmEnabled = isTimeEnabled(grid, pmCandidate)
  const amInWindow = isTimeInWindow(grid, amCandidate)
  const pmInWindow = isTimeInWindow(grid, pmCandidate)

  if (amEnabled !== pmEnabled) {
    return amEnabled ? amCandidate : pmCandidate
  }
  if (amInWindow !== pmInWindow) {
    return amInWindow ? amCandidate : pmCandidate
  }
  if (amInWindow && pmInWindow) {
    const refParts = resolveTimeParts(options.referenceTime)
    if (refParts !== null) {
      return refParts.hour >= 12 ? pmCandidate : amCandidate
    }
    return truncated.hour === 12 ? pmCandidate : amCandidate
  }
  return null
}

export function resolveTypedTime(
  raw: string,
  options: ResolveTypedTimeOptions,
): TimeParts | null {
  const { grid } = options
  const localeFormat = resolveLocaleTimeFormat(
    options.locale,
    options.hourCycle,
  )
  const parsed = parseTimeInput(raw, {
    locale: options.locale,
    hourCycle: localeFormat.hourCycle,
  })
  if (parsed === null) {
    return null
  }

  const truncated = truncateTimeParts(parsed.parts, grid.granularity)
  let candidate: TimeParts = truncated

  // Disambiguate bare 1..12 hour inputs in 12-hour display cycles.
  if (
    parsed.explicitPeriod === null &&
    localeFormat.hourCycle === 12 &&
    truncated.hour >= 1 &&
    truncated.hour <= 12
  ) {
    const disambiguated = disambiguateBare12HourParts(truncated, {
      grid,
      referenceTime: options.referenceTime,
    })
    if (disambiguated === null) {
      return null
    }
    candidate = disambiguated
  }

  if (!isTimeInWindow(grid, candidate)) {
    return null
  }

  if (isTimeEnabled(grid, candidate)) {
    return candidate
  }

  if (options.snapToGrid === false) {
    return null
  }

  return nearestEnabledTime(grid, candidate)
}

// ---------------------------------------------------------------------------
// Range, Overnight, Sticky Duration & Equality Helpers
// ---------------------------------------------------------------------------

export function isOvernightWindow(
  min?: TimeValue | TimeParts,
  max?: TimeValue | TimeParts,
): boolean {
  const minParts = resolveTimeParts(min)
  const maxParts = resolveTimeParts(max)
  if (minParts === null || maxParts === null) {
    return false
  }
  return timePartsToSeconds(minParts) > timePartsToSeconds(maxParts)
}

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

export interface ComputeTimeRangeDurationOptions {
  readonly allowOvernight?: boolean | undefined
}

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

export interface ShiftedTime {
  readonly time: TimeParts
  readonly dayOffset: number
}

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

export function getWindowLengthSeconds(grid: TimeGrid): number {
  return grid.windowLengthSeconds
}

export function offsetInWindow(
  grid: TimeGrid,
  time: TimeValue | TimeParts | undefined,
): number | null {
  const parts = resolveTimeParts(time)
  if (parts === null || !isTimeInWindow(grid, parts)) {
    return null
  }
  return offsetSecondsInWindow(grid, timePartsToSeconds(parts))
}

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
