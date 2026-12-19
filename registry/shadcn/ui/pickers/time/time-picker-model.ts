import {
  CalendarDate,
  DateFormatter,
  Time,
  toCalendarDateTime,
} from "@internationalized/date"

import type { TimeRules } from "@/components/ui/shadcn-extended/time-field"

export type { TimeRules }

export interface TimeInterval {
  readonly startMs: number
  readonly endMs: number
}

export interface TimeConstraint extends TimeRules {
  readonly allowedIntervals?: readonly TimeInterval[]
}

export const DAY_MS = 86_400_000
export const MAX_TIME_MS = DAY_MS - 1

const HOUR_MS = 3_600_000
const MINUTE_MS = 60_000
const SECOND_MS = 1_000

const FULL_DAY_INTERVALS: readonly TimeInterval[] = [
  { startMs: 0, endMs: MAX_TIME_MS },
]

// Anchor the display to UTC so a wall time never picks up the browser's DST rules.
const referenceDate = new CalendarDate(2000, 1, 1)

export function timeToMs(time: Time): number {
  return (
    ((time.hour * 60 + time.minute) * 60 + time.second) * 1000 +
    time.millisecond
  )
}

function msToTime(ms: number): Time {
  const clamped = Math.max(0, Math.min(MAX_TIME_MS, Math.trunc(ms)))
  const millisecond = clamped % 1000
  const totalSeconds = Math.floor(clamped / 1000)
  const second = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minute = totalMinutes % 60
  const hour = Math.floor(totalMinutes / 60)
  return new Time(hour, minute, second, millisecond)
}

/** Milliseconds forward on a 24-hour clock, including across midnight. */
export function elapsedTime(start: Time, end: Time): number {
  const difference = end.compare(start)
  return difference < 0 ? difference + DAY_MS : difference
}

export function normalizeTimeIntervals(
  intervals: readonly TimeInterval[],
): readonly TimeInterval[] {
  const clamped: TimeInterval[] = []
  for (const interval of intervals) {
    const startMs = Math.max(0, Math.ceil(interval.startMs))
    const endMs = Math.min(MAX_TIME_MS, Math.floor(interval.endMs))
    if (startMs <= endMs) {
      clamped.push({ startMs, endMs })
    }
  }
  if (clamped.length <= 1) return clamped
  clamped.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
  const merged: TimeInterval[] = []
  for (const next of clamped) {
    const prev = merged[merged.length - 1]
    if (prev && next.startMs <= prev.endMs + 1) {
      merged[merged.length - 1] = {
        startMs: prev.startMs,
        endMs: Math.max(prev.endMs, next.endMs),
      }
    } else {
      merged.push(next)
    }
  }
  return merged
}

function intersectTimeIntervals(
  a: readonly TimeInterval[],
  b: readonly TimeInterval[],
): readonly TimeInterval[] {
  const left = normalizeTimeIntervals(a)
  const right = normalizeTimeIntervals(b)
  if (left.length === 0 || right.length === 0) return []
  const result: TimeInterval[] = []
  let i = 0
  let j = 0
  while (i < left.length && j < right.length) {
    const curL = left[i]
    const curR = right[j]
    if (!curL || !curR) break
    const startMs = Math.max(curL.startMs, curR.startMs)
    const endMs = Math.min(curL.endMs, curR.endMs)
    if (startMs <= endMs) {
      result.push({ startMs, endMs })
    }
    if (curL.endMs < curR.endMs) {
      i += 1
    } else {
      j += 1
    }
  }
  return result
}

function getWindowIntervals(
  minValue?: Time,
  maxValue?: Time,
): readonly TimeInterval[] {
  if (!minValue && !maxValue) return FULL_DAY_INTERVALS
  const minMs = minValue ? timeToMs(minValue) : 0
  const maxMs = maxValue ? timeToMs(maxValue) : MAX_TIME_MS
  if (minMs <= maxMs) {
    return [{ startMs: minMs, endMs: maxMs }]
  }
  return [
    { startMs: 0, endMs: maxMs },
    { startMs: minMs, endMs: MAX_TIME_MS },
  ]
}

function isTimeInIntervals(
  time: Time,
  intervals: readonly TimeInterval[],
): boolean {
  const ms = timeToMs(time)
  for (const interval of intervals) {
    if (ms >= interval.startMs && ms <= interval.endMs) return true
  }
  return false
}

/** The lower bound anchors a step and can start an overnight window. */
export function isTimeAllowed(time: Time, rules: TimeConstraint): boolean {
  const {
    minValue,
    maxValue,
    minuteStep,
    allowedIntervals,
    isTimeUnavailable,
  } = rules
  const start = minValue ?? new Time()
  const elapsed = elapsedTime(start, time)
  if (
    maxValue ? elapsed > elapsedTime(start, maxValue) : time.compare(start) < 0
  ) {
    return false
  }
  if (allowedIntervals && !isTimeInIntervals(time, allowedIntervals)) {
    return false
  }
  if (
    minuteStep != null &&
    (!Number.isInteger(minuteStep) ||
      minuteStep < 1 ||
      elapsed % (minuteStep * MINUTE_MS) !== 0)
  ) {
    return false
  }
  return !isTimeUnavailable?.(time)
}

export function timeOptions({
  minValue = new Time(),
  maxValue = new Time(23, 59, 59, 999),
  granularity,
  minuteStep,
}: TimeRules): Time[] {
  if (granularity === "hour") {
    const hour = new Time(minValue.hour)
    const offset = minValue.compare(hour) === 0 ? 0 : 1
    return Array.from({ length: 24 }, (_, i) =>
      hour.add({ hours: i + offset }),
    ).filter((time) => isTimeAllowed(time, { minValue, maxValue, minuteStep }))
  }
  const interval = minuteStep ?? 15
  if (!Number.isInteger(interval) || interval < 1) return []
  const count =
    Math.floor(elapsedTime(minValue, maxValue) / (interval * MINUTE_MS)) + 1
  return Array.from({ length: count }, (_, index) =>
    minValue.add({ minutes: index * interval }),
  )
}

export function resolveTimeFormatOptions({
  granularity,
  hourCycle,
}: Pick<TimeRules, "granularity" | "hourCycle">): Pick<
  Intl.DateTimeFormatOptions,
  "minute" | "second" | "hourCycle"
> {
  return {
    minute: granularity === "hour" ? undefined : "2-digit",
    second: granularity === "second" ? "2-digit" : undefined,
    hourCycle: hourCycle === 24 ? "h23" : hourCycle === 12 ? "h12" : undefined,
  }
}

export function timeFormatter(
  { granularity, hourCycle }: TimeRules,
  locale: string,
): (time: Time) => string {
  const formatter = new DateFormatter(locale, {
    timeZone: "UTC",
    hour: hourCycle === 24 ? "2-digit" : "numeric",
    ...resolveTimeFormatOptions({ granularity, hourCycle }),
  })
  return (time: Time) =>
    formatter.format(toCalendarDateTime(referenceDate, time).toDate("UTC"))
}

export type WheelColumnKind = "hour" | "minute" | "second" | "period"
type WheelPeriod = "am" | "pm"

export interface WheelOption {
  readonly key: string
  readonly label: string
  readonly disabled: boolean
}

interface WheelColumnSpec {
  readonly column: WheelColumnKind
  readonly label: string
  readonly options: readonly WheelOption[]
  readonly selectedKey: string | undefined
  readonly separatorBefore: boolean
}

type WheelPick =
  | { readonly column: "hour"; readonly value: number }
  | { readonly column: "minute"; readonly value: number }
  | { readonly column: "second"; readonly value: number }
  | { readonly column: "period"; readonly value: WheelPeriod }

interface CompiledTimeConstraint {
  readonly rules: TimeConstraint
  readonly effectiveIntervals: readonly TimeInterval[]
  readonly stepAnchor: Time
  readonly stepAnchorMs: number
  readonly stepMs: number | null
  readonly granularity: "hour" | "minute" | "second"
  readonly minutes: readonly number[]
  readonly seconds: readonly number[]
  readonly isTimeUnavailable: ((time: Time) => boolean) | undefined
  readonly empty: boolean
}

interface WheelFormatters {
  readonly resolvedHourCycle: 12 | 24
  readonly periodBeforeHour: boolean
  readonly formatHour: (hour: number) => string
  readonly formatTwoDigit: (n: number) => string
  readonly amLabel: string
  readonly pmLabel: string
}

export interface TimeWheelModel {
  readonly columns: readonly WheelColumnSpec[]
  readonly fallbackTime: Time | null
  readonly resolvePick: (column: WheelColumnKind, key: string) => Time | null
}

interface ProgressionSlice {
  readonly startMs: number
  readonly endMs: number
  readonly origin: number
  readonly stride: number
}

interface NearestMatch {
  readonly time: Time | null
  readonly distance: number
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a)
  let y = Math.abs(b)
  while (y !== 0) {
    const next = x % y
    x = y
    y = next
  }
  return x
}

function getWheelMinutes(rules: TimeRules): readonly number[] {
  if (rules.granularity === "hour") {
    return [0]
  }
  const { minuteStep } = rules
  if (minuteStep == null || !Number.isInteger(minuteStep) || minuteStep < 1) {
    return Array.from({ length: 60 }, (_, index) => index)
  }
  const step = gcd(minuteStep, 60)
  const anchor = (rules.minValue?.minute ?? 0) % step
  const minutes: number[] = []
  for (let m = anchor; m < 60; m += step) {
    minutes.push(m)
  }
  return minutes
}

function getWheelSeconds(rules: TimeRules): readonly number[] {
  if (rules.granularity === "second") {
    return Array.from({ length: 60 }, (_, index) => index)
  }
  return [0]
}

export function compileTimeConstraint(
  rules: TimeConstraint,
): CompiledTimeConstraint {
  const granularity = rules.granularity ?? "minute"
  const stepAnchor = rules.minValue ?? new Time()
  const stepAnchorMs = timeToMs(stepAnchor)
  const baseIntervals = getWindowIntervals(rules.minValue, rules.maxValue)
  const effectiveIntervals = rules.allowedIntervals
    ? intersectTimeIntervals(baseIntervals, rules.allowedIntervals)
    : baseIntervals

  const { minuteStep } = rules
  const invalidStep =
    minuteStep != null && (!Number.isInteger(minuteStep) || minuteStep < 1)
  const stepMs =
    minuteStep != null && !invalidStep ? minuteStep * MINUTE_MS : null

  const impossibleStepAlignment =
    stepMs !== null &&
    (stepAnchor.millisecond !== 0 ||
      (granularity === "minute" && stepAnchor.second !== 0))

  return {
    rules,
    effectiveIntervals,
    stepAnchor,
    stepAnchorMs,
    stepMs,
    granularity,
    minutes: getWheelMinutes(rules),
    seconds: getWheelSeconds(rules),
    isTimeUnavailable: rules.isTimeUnavailable,
    empty:
      effectiveIntervals.length === 0 || invalidStep || impossibleStepAlignment,
  }
}

function getProgressionSlices(
  interval: TimeInterval,
  compiled: CompiledTimeConstraint,
): readonly ProgressionSlice[] {
  if (compiled.stepMs === null) {
    const stride =
      compiled.granularity === "hour"
        ? HOUR_MS
        : compiled.granularity === "second"
          ? SECOND_MS
          : MINUTE_MS
    return [
      {
        startMs: interval.startMs,
        endMs: interval.endMs,
        origin: 0,
        stride,
      },
    ]
  }
  const slices: ProgressionSlice[] = []
  if (interval.startMs < compiled.stepAnchorMs) {
    slices.push({
      startMs: interval.startMs,
      endMs: Math.min(interval.endMs, compiled.stepAnchorMs - 1),
      origin: compiled.stepAnchorMs - DAY_MS,
      stride: compiled.stepMs,
    })
  }
  if (interval.endMs >= compiled.stepAnchorMs) {
    slices.push({
      startMs: Math.max(interval.startMs, compiled.stepAnchorMs),
      endMs: interval.endMs,
      origin: compiled.stepAnchorMs,
      stride: compiled.stepMs,
    })
  }
  return slices
}

function forEachAllowedHourInInterval(
  interval: TimeInterval,
  compiled: CompiledTimeConstraint,
  visit: (candidate: Time, ms: number) => boolean | void,
): void {
  const firstHour = Math.ceil(interval.startMs / HOUR_MS)
  const lastHour = Math.floor(interval.endMs / HOUR_MS)
  for (let hour = firstHour; hour <= lastHour; hour += 1) {
    const candidate = new Time(hour, 0, 0)
    if (
      isTimeAllowed(candidate, compiled.rules) &&
      visit(candidate, hour * HOUR_MS) === false
    ) {
      return
    }
  }
}

function findFirstAllowedInRange(
  loMs: number,
  hiMs: number,
  compiled: CompiledTimeConstraint,
): Time | null {
  if (compiled.empty || loMs > hiMs) return null
  const intervals = intersectTimeIntervals(
    [{ startMs: loMs, endMs: hiMs }],
    compiled.effectiveIntervals,
  )
  for (const interval of intervals) {
    if (compiled.granularity === "hour" && compiled.stepMs !== null) {
      let hit: Time | null = null
      forEachAllowedHourInInterval(interval, compiled, (candidate) => {
        hit = candidate
        return false
      })
      if (hit) return hit
      continue
    }
    for (const slice of getProgressionSlices(interval, compiled)) {
      const kStart = Math.ceil((slice.startMs - slice.origin) / slice.stride)
      const kEnd = Math.floor((slice.endMs - slice.origin) / slice.stride)
      if (kStart > kEnd) continue
      if (!compiled.isTimeUnavailable) {
        return msToTime(slice.origin + kStart * slice.stride)
      }
      for (let k = kStart; k <= kEnd; k += 1) {
        const candidate = msToTime(slice.origin + k * slice.stride)
        if (!compiled.isTimeUnavailable(candidate)) return candidate
      }
    }
  }
  return null
}

function hasAllowedTimeInRange(
  loMs: number,
  hiMs: number,
  compiled: CompiledTimeConstraint,
): boolean {
  return findFirstAllowedInRange(loMs, hiMs, compiled) !== null
}

function findNearestInSlice(
  slice: ProgressionSlice,
  targetMs: number,
  isTimeUnavailable: ((time: Time) => boolean) | undefined,
  initialBest: NearestMatch,
): NearestMatch {
  const kMin = Math.ceil((slice.startMs - slice.origin) / slice.stride)
  const kMax = Math.floor((slice.endMs - slice.origin) / slice.stride)
  if (kMin > kMax) return initialBest

  const clamped = Math.min(Math.max(targetMs, slice.startMs), slice.endMs)
  const kFloor = Math.max(
    kMin,
    Math.min(kMax, Math.floor((clamped - slice.origin) / slice.stride)),
  )
  const kCeil = Math.max(
    kMin,
    Math.min(kMax, Math.ceil((clamped - slice.origin) / slice.stride)),
  )

  let best = initialBest
  if (!isTimeUnavailable) {
    const candidates = kFloor === kCeil ? [kFloor] : [kFloor, kCeil]
    for (const k of candidates) {
      const ms = slice.origin + k * slice.stride
      const distance = Math.abs(ms - targetMs)
      if (distance < best.distance) {
        best = { time: msToTime(ms), distance }
      }
    }
    return best
  }

  // Expand outward from the clamped target; earlier (left) wins exact ties.
  let left = kFloor
  let right = kFloor === kCeil ? kCeil + 1 : kCeil
  while (left >= kMin || right <= kMax) {
    const leftDist =
      left >= kMin
        ? Math.abs(slice.origin + left * slice.stride - targetMs)
        : Number.POSITIVE_INFINITY
    const rightDist =
      right <= kMax
        ? Math.abs(slice.origin + right * slice.stride - targetMs)
        : Number.POSITIVE_INFINITY
    if (Math.min(leftDist, rightDist) >= best.distance) break
    if (leftDist <= rightDist) {
      const candidate = msToTime(slice.origin + left * slice.stride)
      if (!isTimeUnavailable(candidate)) {
        best = { time: candidate, distance: leftDist }
      }
      left -= 1
    } else {
      const candidate = msToTime(slice.origin + right * slice.stride)
      if (!isTimeUnavailable(candidate)) {
        best = { time: candidate, distance: rightDist }
      }
      right += 1
    }
  }
  return best
}

function findNearestAllowedInRange(
  loMs: number,
  hiMs: number,
  targetMs: number,
  compiled: CompiledTimeConstraint,
): Time | null {
  if (compiled.empty || loMs > hiMs) return null
  const intervals = intersectTimeIntervals(
    [{ startMs: loMs, endMs: hiMs }],
    compiled.effectiveIntervals,
  )
  let best: NearestMatch = { time: null, distance: Number.POSITIVE_INFINITY }
  for (const interval of intervals) {
    if (compiled.granularity === "hour" && compiled.stepMs !== null) {
      forEachAllowedHourInInterval(interval, compiled, (candidate, ms) => {
        const distance = Math.abs(ms - targetMs)
        if (distance < best.distance) {
          best = { time: candidate, distance }
        }
      })
      continue
    }
    for (const slice of getProgressionSlices(interval, compiled)) {
      best = findNearestInSlice(
        slice,
        targetMs,
        compiled.isTimeUnavailable,
        best,
      )
    }
  }
  return best.time
}

function findFirstAllowedTime(compiled: CompiledTimeConstraint): Time | null {
  const anchorStartMs = compiled.stepAnchor.hour * HOUR_MS
  const afterAnchor = findFirstAllowedInRange(
    anchorStartMs,
    MAX_TIME_MS,
    compiled,
  )
  if (afterAnchor) return afterAnchor
  if (anchorStartMs === 0) return null
  return findFirstAllowedInRange(0, anchorStartMs - 1, compiled)
}

function resolveWheelPick(
  pick: WheelPick,
  fallbackTime: Time | null,
  compiled: CompiledTimeConstraint,
): Time | null {
  const base =
    fallbackTime ??
    new Time(0, compiled.minutes[0] ?? 0, compiled.seconds[0] ?? 0)
  const baseSecond = compiled.granularity === "second" ? base.second : 0

  switch (pick.column) {
    case "hour": {
      const hourStart = pick.value * HOUR_MS
      const targetMs =
        hourStart + base.minute * MINUTE_MS + baseSecond * SECOND_MS
      return findNearestAllowedInRange(
        hourStart,
        hourStart + HOUR_MS - SECOND_MS,
        targetMs,
        compiled,
      )
    }
    case "minute": {
      const minuteStart = base.hour * HOUR_MS + pick.value * MINUTE_MS
      const targetMs = minuteStart + baseSecond * SECOND_MS
      return findNearestAllowedInRange(
        minuteStart,
        minuteStart + MINUTE_MS - SECOND_MS,
        targetMs,
        compiled,
      )
    }
    case "second": {
      const candidate = new Time(base.hour, base.minute, pick.value)
      return isTimeAllowed(candidate, compiled.rules) ? candidate : null
    }
    case "period": {
      const mirroredHour =
        pick.value === "pm" ? (base.hour % 12) + 12 : base.hour % 12
      const mirroredStart = mirroredHour * HOUR_MS
      const targetMs =
        mirroredStart + base.minute * MINUTE_MS + baseSecond * SECOND_MS
      const direct = findNearestAllowedInRange(
        mirroredStart,
        mirroredStart + HOUR_MS - SECOND_MS,
        targetMs,
        compiled,
      )
      if (direct) return direct
      const periodStart = pick.value === "pm" ? 12 * HOUR_MS : 0
      return findNearestAllowedInRange(
        periodStart,
        periodStart + 12 * HOUR_MS - SECOND_MS,
        targetMs,
        compiled,
      )
    }
  }
}

export function createWheelFormatters(
  hourCycle: 12 | 24 | undefined,
  locale: string,
): WheelFormatters {
  const detected = new DateFormatter(locale, {
    hour: "numeric",
    timeZone: "UTC",
  }).resolvedOptions().hourCycle
  const resolvedHourCycle: 12 | 24 =
    hourCycle ?? (detected === "h11" || detected === "h12" ? 12 : 24)
  const hourFormatter = new DateFormatter(locale, {
    timeZone: "UTC",
    hour: resolvedHourCycle === 24 ? "2-digit" : "numeric",
    hourCycle: resolvedHourCycle === 24 ? "h23" : "h12",
  })
  const twoDigitFormatter = new Intl.NumberFormat(locale, {
    minimumIntegerDigits: 2,
    useGrouping: false,
  })
  const periodFormatter = new DateFormatter(locale, {
    timeZone: "UTC",
    hour: "numeric",
    hourCycle: "h12",
  })

  const formatHour = (hour: number) => {
    const parts = hourFormatter.formatToParts(
      toCalendarDateTime(referenceDate, new Time(hour)).toDate("UTC"),
    )
    return (
      parts.find((part) => part.type === "hour")?.value ??
      twoDigitFormatter.format(hour)
    )
  }
  const formatPeriod = (period: WheelPeriod) => {
    const hour = period === "am" ? 6 : 18
    const parts = periodFormatter.formatToParts(
      toCalendarDateTime(referenceDate, new Time(hour)).toDate("UTC"),
    )
    return (
      parts.find((part) => part.type === "dayPeriod")?.value ??
      period.toUpperCase()
    )
  }
  const samplePeriodParts = periodFormatter.formatToParts(
    toCalendarDateTime(referenceDate, new Time(6)).toDate("UTC"),
  )
  const dayPeriodIndex = samplePeriodParts.findIndex(
    (part) => part.type === "dayPeriod",
  )
  const hourIndex = samplePeriodParts.findIndex((part) => part.type === "hour")
  const periodBeforeHour =
    dayPeriodIndex >= 0 && hourIndex >= 0 && dayPeriodIndex < hourIndex

  return {
    resolvedHourCycle,
    periodBeforeHour,
    formatHour,
    formatTwoDigit: (n: number) => twoDigitFormatter.format(n),
    amLabel: formatPeriod("am"),
    pmLabel: formatPeriod("pm"),
  }
}

function parseWheelPick(
  column: WheelColumnKind,
  key: string,
): WheelPick | null {
  if (column === "period") {
    return key === "am" || key === "pm" ? { column, value: key } : null
  }
  const parsed = Number(key)
  return Number.isInteger(parsed) ? { column, value: parsed } : null
}

/** Build TimeWheel columns and pick resolution from prepared formatters and compiled constraints. */
export function buildTimeWheelModel({
  value,
  compiled,
  formatters,
  locked = false,
}: {
  readonly value: Time | null
  readonly compiled: CompiledTimeConstraint
  readonly formatters: WheelFormatters
  readonly locked?: boolean
}): TimeWheelModel {
  const fallbackTime = value ?? findFirstAllowedTime(compiled)
  const activeHour = fallbackTime?.hour ?? 0
  const activeMinute = fallbackTime?.minute ?? compiled.minutes[0] ?? 0
  const activePeriod: WheelPeriod = activeHour >= 12 ? "pm" : "am"

  const showMinutes = compiled.granularity !== "hour"
  const showSeconds = compiled.granularity === "second"
  const showPeriod = formatters.resolvedHourCycle === 12

  const hourValues =
    formatters.resolvedHourCycle === 24
      ? Array.from({ length: 24 }, (_, hour) => hour)
      : Array.from(
          { length: 12 },
          (_, offset) => (activePeriod === "pm" ? 12 : 0) + offset,
        )

  const hourOptions: WheelOption[] = hourValues.map((hour) => ({
    key: String(hour),
    label: formatters.formatHour(hour),
    disabled:
      locked ||
      !hasAllowedTimeInRange(
        hour * HOUR_MS,
        hour * HOUR_MS + HOUR_MS - SECOND_MS,
        compiled,
      ),
  }))

  const minuteOptions: WheelOption[] = showMinutes
    ? compiled.minutes.map((minute) => ({
        key: String(minute),
        label: formatters.formatTwoDigit(minute),
        disabled:
          locked ||
          !hasAllowedTimeInRange(
            activeHour * HOUR_MS + minute * MINUTE_MS,
            activeHour * HOUR_MS + minute * MINUTE_MS + MINUTE_MS - SECOND_MS,
            compiled,
          ),
      }))
    : []

  const secondOptions: WheelOption[] = showSeconds
    ? compiled.seconds.map((second) => ({
        key: String(second),
        label: formatters.formatTwoDigit(second),
        disabled:
          locked ||
          compiled.empty ||
          !isTimeAllowed(
            new Time(activeHour, activeMinute, second),
            compiled.rules,
          ),
      }))
    : []

  let periodOptions: WheelOption[] = []
  if (showPeriod) {
    const activePeriodEnabled = hourOptions.some((option) => !option.disabled)
    const otherPeriodStart = activePeriod === "am" ? 12 * HOUR_MS : 0
    const otherPeriodEnabled =
      !locked &&
      hasAllowedTimeInRange(
        otherPeriodStart,
        otherPeriodStart + 12 * HOUR_MS - SECOND_MS,
        compiled,
      )
    const amEnabled =
      activePeriod === "am" ? activePeriodEnabled : otherPeriodEnabled
    const pmEnabled =
      activePeriod === "pm" ? activePeriodEnabled : otherPeriodEnabled
    periodOptions = [
      { key: "am", label: formatters.amLabel, disabled: locked || !amEnabled },
      { key: "pm", label: formatters.pmLabel, disabled: locked || !pmEnabled },
    ]
  }

  const periodSpec: WheelColumnSpec = {
    column: "period",
    label: "AM/PM",
    options: periodOptions,
    selectedKey: value ? (value.hour >= 12 ? "pm" : "am") : undefined,
    separatorBefore: false,
  }
  const columns: WheelColumnSpec[] = []
  if (showPeriod && formatters.periodBeforeHour) columns.push(periodSpec)
  columns.push({
    column: "hour",
    label: "Hour",
    options: hourOptions,
    selectedKey: value ? String(value.hour) : undefined,
    separatorBefore: false,
  })
  if (showMinutes) {
    columns.push({
      column: "minute",
      label: "Minute",
      options: minuteOptions,
      selectedKey: value ? String(value.minute) : undefined,
      separatorBefore: true,
    })
  }
  if (showSeconds) {
    columns.push({
      column: "second",
      label: "Second",
      options: secondOptions,
      selectedKey: value ? String(value.second) : undefined,
      separatorBefore: true,
    })
  }
  if (showPeriod && !formatters.periodBeforeHour) columns.push(periodSpec)

  const resolvePick = (column: WheelColumnKind, key: string): Time | null => {
    if (locked) return null
    const pick = parseWheelPick(column, key)
    if (!pick) return null
    return resolveWheelPick(pick, fallbackTime, compiled)
  }

  return { columns, fallbackTime, resolvePick }
}

export interface TimeRange {
  start: Time
  end: Time
}

export interface TimeRangeDraft {
  start: Time | null
  end: Time | null
}

export interface TimeRangeRules extends TimeRules {
  minDurationSeconds?: number
  maxDurationSeconds?: number
  allowOvernight?: boolean
}

export interface TimeRangePolicy {
  readonly getEndAllowedIntervals: (start: Time) => readonly TimeInterval[]
  readonly resolve: (draft: TimeRangeDraft) => {
    readonly value: TimeRange | null
    readonly error?: string
  }
}

const MAX_DURATION_SECONDS = MAX_TIME_MS / 1000

function resolveMinDurationMs(minDurationSeconds: number): number {
  if (Number.isNaN(minDurationSeconds) || minDurationSeconds <= 0) return 0
  if (minDurationSeconds > MAX_DURATION_SECONDS) return DAY_MS
  let ms = Math.min(DAY_MS, Math.max(0, Math.ceil(minDurationSeconds * 1000)))
  while (ms > 0 && (ms - 1) / 1000 >= minDurationSeconds) ms -= 1
  while (ms < DAY_MS && ms / 1000 < minDurationSeconds) ms += 1
  return ms
}

function resolveMaxDurationMs(maxDurationSeconds: number | undefined): number {
  if (maxDurationSeconds == null || Number.isNaN(maxDurationSeconds)) {
    return MAX_TIME_MS
  }
  if (maxDurationSeconds < 0) return -1
  if (maxDurationSeconds >= MAX_DURATION_SECONDS) return MAX_TIME_MS
  let ms = Math.min(
    MAX_TIME_MS,
    Math.max(-1, Math.floor(maxDurationSeconds * 1000)),
  )
  while (ms < MAX_TIME_MS && (ms + 1) / 1000 <= maxDurationSeconds) ms += 1
  while (ms >= 0 && ms / 1000 > maxDurationSeconds) ms -= 1
  return ms
}

function normalizeWrappedSpan(
  rawStart: number,
  rawEnd: number,
): readonly TimeInterval[] {
  if (rawEnd < DAY_MS) {
    return [{ startMs: rawStart, endMs: rawEnd }]
  }
  if (rawStart >= DAY_MS) {
    return [{ startMs: rawStart - DAY_MS, endMs: rawEnd - DAY_MS }]
  }
  return normalizeTimeIntervals([
    { startMs: 0, endMs: rawEnd - DAY_MS },
    { startMs: rawStart, endMs: MAX_TIME_MS },
  ])
}

/**
 * Single owner for Time Range ordering, Overnight Window semantics, exact
 * millisecond duration bounds, eligible end intervals, and commit validation.
 */
export function createTimeRangePolicy(rules: TimeRangeRules): TimeRangePolicy {
  const {
    minValue,
    maxValue,
    allowOvernight = false,
    minDurationSeconds = 1,
    maxDurationSeconds,
  } = rules
  const minDurMs = resolveMinDurationMs(minDurationSeconds)
  const maxDurMs = resolveMaxDurationMs(maxDurationSeconds)
  const overnightWindow =
    minValue != null && maxValue != null && maxValue.compare(minValue) < 0
      ? {
          minValue,
          minMs: timeToMs(minValue),
          spanMs: elapsedTime(minValue, maxValue),
        }
      : null

  const isReversed = (start: Time, end: Time): boolean => {
    if (overnightWindow) {
      return (
        elapsedTime(overnightWindow.minValue, end) <
        elapsedTime(overnightWindow.minValue, start)
      )
    }
    return !allowOvernight && end.compare(start) < 0
  }

  const getEndAllowedIntervals = (start: Time): readonly TimeInterval[] => {
    if (minDurMs > maxDurMs) return []
    if (overnightWindow) {
      const startOffset = elapsedTime(overnightWindow.minValue, start)
      const lo = startOffset + minDurMs
      const hi = Math.min(overnightWindow.spanMs, startOffset + maxDurMs)
      if (lo > hi) return []
      return normalizeWrappedSpan(
        overnightWindow.minMs + lo,
        overnightWindow.minMs + hi,
      )
    }
    const startMs = timeToMs(start)
    if (!allowOvernight) {
      const lo = startMs + minDurMs
      const hi = Math.min(MAX_TIME_MS, startMs + maxDurMs)
      return lo <= hi ? [{ startMs: lo, endMs: hi }] : []
    }
    return normalizeWrappedSpan(startMs + minDurMs, startMs + maxDurMs)
  }

  const resolve = ({ start, end }: TimeRangeDraft) => {
    if (!start && !end) return { value: null }
    if (!start || !end) {
      return {
        value: null,
        error: start ? "Choose an end time." : "Choose a start time.",
      }
    }
    if (!isTimeAllowed(start, rules) || !isTimeAllowed(end, rules)) {
      return { value: null, error: "Choose available start and end times." }
    }
    if (isReversed(start, end)) {
      return { value: null, error: "Choose an end time after the start." }
    }
    const durationMs = elapsedTime(start, end)
    if (durationMs < minDurMs) {
      return { value: null, error: "Choose a longer time range." }
    }
    if (durationMs > maxDurMs) {
      return { value: null, error: "Choose a shorter time range." }
    }
    return { value: { start, end } }
  }

  return { getEndAllowedIntervals, resolve }
}
