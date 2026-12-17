"use client"

import {
  createContext,
  Fragment,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  type AriaAttributes,
  type ReactNode,
} from "react"
import {
  CalendarDate,
  DateFormatter,
  Time,
  toCalendarDateTime,
} from "@internationalized/date"
import { cn } from "cn"
import { useLocale } from "react-aria-components/I18nProvider"
import { ListBox, ListBoxItem } from "react-aria-components/ListBox"

import {
  DAY_MS,
  elapsedTime,
  getWindowIntervals,
  intersectTimeIntervals,
  isTimeAllowed,
  isTimeInIntervals,
  MAX_TIME_MS,
  msToTime,
  normalizeTimeIntervals,
  TimeField,
  timeToMs,
  type TimeConstraint,
  type TimeInterval,
  type TimeRules,
} from "@/components/ui/shadcn-extended/time-field"

export {
  DAY_MS,
  elapsedTime,
  getWindowIntervals,
  intersectTimeIntervals,
  isTimeAllowed,
  isTimeInIntervals,
  MAX_TIME_MS,
  msToTime,
  normalizeTimeIntervals,
  timeToMs,
  type TimeConstraint,
  type TimeInterval,
  type TimeRules,
}

export interface TimeViewProps extends Pick<
  AriaAttributes,
  "aria-label" | "aria-labelledby" | "aria-describedby"
> {
  className?: string
  focusKey?: string
}

export interface TimeOptionsViewProps extends TimeViewProps {
  items?: readonly Time[]
}

export type TimeWheelViewProps = TimeViewProps

interface TimeControlProps extends AriaAttributes, TimeConstraint {
  value: Time | null
  onChange: (time: Time | null) => void
  focusKey?: string
  className?: string
  isDisabled?: boolean
  isReadOnly?: boolean
  isRequired?: boolean
  isInvalid?: boolean
}

interface TimeOptionsProps extends TimeControlProps {
  layout?: "grid" | "stack"
  items?: readonly Time[]
}

/** Let the owning picker resolve every edit, including incomplete or invalid drafts. */
export function TimeFieldControl({
  minValue,
  maxValue,
  isTimeUnavailable,
  minuteStep,
  allowedIntervals,
  isInvalid,
  ...props
}: TimeControlProps) {
  const rules: TimeConstraint = {
    minValue,
    maxValue,
    isTimeUnavailable,
    minuteStep,
    allowedIntervals,
  }
  return (
    <TimeField
      {...props}
      validationBehavior="aria"
      isInvalid={
        isInvalid || (props.value != null && !isTimeAllowed(props.value, rules))
      }
    />
  )
}

export function timeOptions({
  minValue = new Time(),
  maxValue = new Time(23, 59, 59, 999),
  granularity,
  minuteStep,
}: TimeRules) {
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
    Math.floor(elapsedTime(minValue, maxValue) / (interval * 60_000)) + 1
  return Array.from({ length: count }, (_, index) =>
    minValue.add({ minutes: index * interval }),
  )
}

// Anchor the display to UTC so a wall time never picks up the browser's DST rules.
const referenceDate = new CalendarDate(2000, 1, 1)

export function timeFormatter(
  { granularity, hourCycle }: TimeRules,
  locale: string,
) {
  const formatter = new DateFormatter(locale, {
    timeZone: "UTC",
    hour: hourCycle === 24 ? "2-digit" : "numeric",
    minute: granularity === "hour" ? undefined : "2-digit",
    second: granularity === "second" ? "2-digit" : undefined,
    hourCycle: hourCycle === 24 ? "h23" : hourCycle === 12 ? "h12" : undefined,
  })
  return (time: Time) =>
    formatter.format(toCalendarDateTime(referenceDate, time).toDate("UTC"))
}

export function TimeOptions({
  value,
  onChange,
  layout = "grid",
  items,
  className,
  focusKey = "time",
  isDisabled,
  isReadOnly,
  isRequired,
  isInvalid,
  "aria-label": label = "Available times",
  minValue,
  maxValue,
  minuteStep,
  allowedIntervals,
  isTimeUnavailable,
  hourCycle,
  granularity,
  ...aria
}: TimeOptionsProps) {
  const { locale } = useLocale()
  const format = useMemo(
    () => timeFormatter({ hourCycle, granularity }, locale),
    [granularity, hourCycle, locale],
  )
  const rules: TimeConstraint = {
    minValue,
    maxValue,
    minuteStep,
    allowedIntervals,
    isTimeUnavailable,
    granularity,
  }
  const times = useMemo(
    () => items ?? timeOptions({ minValue, maxValue, granularity, minuteStep }),
    [granularity, items, maxValue, minValue, minuteStep],
  )
  return (
    <ListBox
      {...aria}
      aria-label={aria["aria-labelledby"] ? undefined : label}
      aria-invalid={isInvalid}
      aria-required={isRequired}
      aria-readonly={isReadOnly}
      layout={layout}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={value ? [value.toString()] : []}
      onSelectionChange={(keys) => {
        if (isDisabled || isReadOnly || keys === "all") return
        const next = times.find((time) => keys.has(time.toString()))
        if (next) onChange(next)
      }}
      renderEmptyState={() => "No times available"}
      className={cn(
        "grid min-h-0 max-h-64 min-w-0 gap-1 overflow-y-auto overscroll-contain p-1 text-sm tabular-nums outline-none",
        layout === "grid"
          ? "grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))]"
          : "grid-cols-1",
        className,
      )}
    >
      {times.map((time) => {
        const key = time.toString()
        const text = format(time)
        return (
          <ListBoxItem
            key={key}
            id={key}
            data-adaptive-focus={`${focusKey}-slot-${key}`}
            isDisabled={isDisabled || isReadOnly || !isTimeAllowed(time, rules)}
            textValue={text}
            className="flex min-h-11 cursor-default items-center justify-center rounded-md border border-input px-1 text-foreground outline-none select-none data-hovered:bg-accent data-hovered:text-accent-foreground data-focus-visible:ring-2 data-focus-visible:ring-ring data-disabled:opacity-50 aria-selected:border-primary aria-selected:bg-primary aria-selected:text-primary-foreground"
          >
            {text}
          </ListBoxItem>
        )
      })}
    </ListBox>
  )
}

export type WheelColumnKind = "hour" | "minute" | "second" | "period"
type WheelPeriod = "am" | "pm"

export interface WheelOption {
  readonly key: string
  readonly label: string
  readonly disabled: boolean
}

export interface WheelColumnSpec {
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

const WHEEL_SCROLL_SETTLE_MS = 120
const HOUR_MS = 3_600_000
const MINUTE_MS = 60_000
const SECOND_MS = 1_000
const WHEEL_NAV_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
])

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

function compileTimeConstraint(rules: TimeConstraint): CompiledTimeConstraint {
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

function findFirstInHourStepInterval(
  interval: TimeInterval,
  compiled: CompiledTimeConstraint,
): Time | null {
  const firstHour = Math.ceil(interval.startMs / HOUR_MS)
  const lastHour = Math.floor(interval.endMs / HOUR_MS)
  for (let hour = firstHour; hour <= lastHour; hour += 1) {
    const candidate = new Time(hour, 0, 0)
    if (isTimeAllowed(candidate, compiled.rules)) return candidate
  }
  return null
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
      const hit = findFirstInHourStepInterval(interval, compiled)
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
      const firstHour = Math.ceil(interval.startMs / HOUR_MS)
      const lastHour = Math.floor(interval.endMs / HOUR_MS)
      for (let hour = firstHour; hour <= lastHour; hour += 1) {
        const candidate = new Time(hour, 0, 0)
        if (!isTimeAllowed(candidate, compiled.rules)) continue
        const distance = Math.abs(hour * HOUR_MS - targetMs)
        if (distance < best.distance) {
          best = { time: candidate, distance }
        }
      }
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

function createWheelFormatters(hourCycle: 12 | 24 | undefined, locale: string) {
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

function getWheelCenteredTop(list: HTMLElement, option: HTMLElement): number {
  return Math.max(
    0,
    option.offsetTop - (list.clientHeight - option.offsetHeight) / 2,
  )
}

function findNearestEnabledWheelOption(
  list: HTMLElement,
): { readonly key: string; readonly element: HTMLElement } | null {
  const centerY = list.scrollTop + list.clientHeight / 2
  const nodes = list.querySelectorAll<HTMLElement>('[role="option"]')
  let best: { readonly key: string; readonly element: HTMLElement } | null =
    null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const node of nodes) {
    if (node.getAttribute("aria-disabled") === "true") continue
    const key = node.dataset.wheelKey
    if (!key) continue
    const itemCenter = node.offsetTop + node.offsetHeight / 2
    const distance = Math.abs(itemCenter - centerY)
    if (distance < bestDistance) {
      bestDistance = distance
      best = { key, element: node }
    }
  }
  return best
}

function subscribeWheelScrollSettle(
  list: HTMLElement,
  onSettle: () => void,
): {
  readonly clearUserScroll: () => void
  readonly unsubscribe: () => void
} {
  let timer: ReturnType<typeof setTimeout> | undefined
  let userScrolling = false
  let scrolledSinceInteract = false

  const clearPending = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }
  const clearUserScroll = () => {
    clearPending()
    userScrolling = false
    scrolledSinceInteract = false
  }
  const handleUserInteract = () => {
    userScrolling = true
    scrolledSinceInteract = false
  }
  const handlePointerRelease = () => {
    if (!scrolledSinceInteract) {
      clearUserScroll()
    }
  }
  const handleKeyDown = (event: KeyboardEvent) => {
    if (WHEEL_NAV_KEYS.has(event.key)) {
      clearUserScroll()
    }
  }
  const flushSettle = () => {
    clearPending()
    if (!userScrolling) return
    userScrolling = false
    scrolledSinceInteract = false
    onSettle()
  }
  const handleScroll = () => {
    if (!userScrolling) return
    scrolledSinceInteract = true
    clearPending()
    timer = setTimeout(flushSettle, WHEEL_SCROLL_SETTLE_MS)
  }

  list.addEventListener("pointerdown", handleUserInteract, { passive: true })
  list.addEventListener("pointerup", handlePointerRelease, { passive: true })
  list.addEventListener("pointercancel", handlePointerRelease, {
    passive: true,
  })
  list.addEventListener("touchstart", handleUserInteract, { passive: true })
  list.addEventListener("wheel", handleUserInteract, { passive: true })
  list.addEventListener("keydown", handleKeyDown)
  list.addEventListener("scroll", handleScroll, { passive: true })
  list.addEventListener("scrollend", flushSettle, { passive: true })

  return {
    clearUserScroll,
    unsubscribe: () => {
      clearUserScroll()
      list.removeEventListener("pointerdown", handleUserInteract)
      list.removeEventListener("pointerup", handlePointerRelease)
      list.removeEventListener("pointercancel", handlePointerRelease)
      list.removeEventListener("touchstart", handleUserInteract)
      list.removeEventListener("wheel", handleUserInteract)
      list.removeEventListener("keydown", handleKeyDown)
      list.removeEventListener("scroll", handleScroll)
      list.removeEventListener("scrollend", flushSettle)
    },
  }
}

function TimeWheelColumn({
  column,
  label,
  focusKey,
  options,
  selectedKey,
  isDisabled,
  isReadOnly,
  isInvalid,
  onPick,
}: {
  readonly column: WheelColumnKind
  readonly label: string
  readonly focusKey: string
  readonly options: readonly WheelOption[]
  readonly selectedKey: string | undefined
  readonly isDisabled?: boolean
  readonly isReadOnly?: boolean
  readonly isInvalid?: boolean
  readonly onPick: (key: string) => void
}) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const clearUserScrollRef = useRef<() => void>(() => {})
  const hasPositionedRef = useRef(false)
  const prevOptionsLengthRef = useRef(options.length)

  const scrollToOption = useCallback(
    (option: HTMLElement, behavior: ScrollBehavior) => {
      const list = listRef.current
      if (!list || list.clientHeight <= 0) return false
      clearUserScrollRef.current()
      const targetTop = getWheelCenteredTop(list, option)
      if (Math.abs(list.scrollTop - targetTop) <= 1) return true
      if (typeof list.scrollTo === "function") {
        list.scrollTo({ top: targetTop, behavior })
      } else {
        list.scrollTop = targetTop
      }
      return true
    },
    [],
  )

  const syncSelected = useEffectEvent((behavior: ScrollBehavior) => {
    const list = listRef.current
    if (!list || !selectedKey) return false
    const option = list.querySelector<HTMLElement>(
      `[data-wheel-key="${selectedKey}"]`,
    )
    if (!option) return false
    return scrollToOption(option, behavior)
  })

  useEffect(() => {
    const cardinalityChanged = prevOptionsLengthRef.current !== options.length
    prevOptionsLengthRef.current = options.length
    if (!selectedKey) {
      hasPositionedRef.current = true
      return
    }
    const isInitial = !hasPositionedRef.current
    if (isInitial || cardinalityChanged) {
      if (syncSelected("instant")) {
        hasPositionedRef.current = true
      }
      return
    }
    // Defer post-mount selection centering by two frames so it runs after
    // React Aria's synchronous onFocus scrollTop restore and scrollIntoView rAF.
    // "auto" delegates smoothness to CSS scroll-smooth motion-reduce:scroll-auto.
    let innerFrameId: number | undefined
    const frameId = requestAnimationFrame(() => {
      innerFrameId = requestAnimationFrame(() => {
        syncSelected("auto")
      })
    })
    return () => {
      cancelAnimationFrame(frameId)
      if (innerFrameId !== undefined) cancelAnimationFrame(innerFrameId)
    }
  }, [selectedKey, options.length])

  const handleSettle = useEffectEvent(() => {
    const list = listRef.current
    if (!list || isDisabled || isReadOnly) return
    if (selectedKey && !hasPositionedRef.current) return
    const nearest = findNearestEnabledWheelOption(list)
    if (!nearest) return
    if (nearest.key !== selectedKey) {
      onPick(nearest.key)
      return
    }
    scrollToOption(nearest.element, "auto")
  })

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const { clearUserScroll, unsubscribe } = subscribeWheelScrollSettle(
      list,
      handleSettle,
    )
    clearUserScrollRef.current = clearUserScroll

    // React Aria ListBox populates option DOM nodes asynchronously via
    // CollectionBuilder; observe DOM insertion and first non-zero layout so
    // the initial selected row centers before paint without a scroll jump.
    let mutationObserver: MutationObserver | undefined
    let resizeObserver: ResizeObserver | undefined
    const disconnectObservers = () => {
      mutationObserver?.disconnect()
      resizeObserver?.disconnect()
    }
    const tryInitialPosition = () => {
      if (hasPositionedRef.current) {
        disconnectObservers()
        return
      }
      if (syncSelected("instant")) {
        hasPositionedRef.current = true
        disconnectObservers()
      }
    }

    tryInitialPosition()
    if (!hasPositionedRef.current) {
      if (typeof MutationObserver !== "undefined") {
        mutationObserver = new MutationObserver(tryInitialPosition)
        mutationObserver.observe(list, { childList: true })
      }
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(tryInitialPosition)
        resizeObserver.observe(list)
      }
    }

    return () => {
      clearUserScrollRef.current = () => {}
      unsubscribe()
      disconnectObservers()
    }
  }, [])

  return (
    <ListBox
      ref={listRef}
      aria-label={label}
      data-slot="time-wheel-column"
      data-column={column}
      data-focus-key={focusKey}
      data-readonly={isReadOnly ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      data-base-ui-swipe-ignore="y"
      selectionMode="single"
      disallowEmptySelection
      orientation="vertical"
      selectedKeys={selectedKey ? [selectedKey] : []}
      onSelectionChange={(keys) => {
        if (isDisabled || isReadOnly || keys === "all") return
        const [first] = keys
        if (typeof first === "string") onPick(first)
      }}
      className={cn(
        "relative z-10 flex h-55 min-w-14 flex-col overflow-y-auto overscroll-contain scroll-smooth px-0.5 py-22 outline-none snap-y snap-mandatory motion-reduce:scroll-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        column === "period" && "min-w-16",
      )}
    >
      {options.map((option) => (
        <ListBoxItem
          key={option.key}
          id={option.key}
          data-wheel-key={option.key}
          data-adaptive-focus={`${focusKey}-wheel-${column}-${option.key}`}
          isDisabled={option.disabled}
          textValue={option.label}
          className={cn(
            "flex h-11 shrink-0 cursor-default items-center justify-center rounded-md px-2 text-base font-normal text-foreground/70 tabular-nums outline-none select-none transition-colors duration-150 motion-reduce:transition-none data-hovered:text-foreground data-focus-visible:ring-2 data-focus-visible:ring-ring data-focus-visible:ring-inset data-disabled:cursor-not-allowed data-disabled:opacity-25 aria-selected:font-semibold aria-selected:text-foreground",
            !option.disabled && "snap-center",
          )}
        >
          {option.label}
        </ListBoxItem>
      ))}
    </ListBox>
  )
}

function WheelSeparator() {
  return (
    <span
      aria-hidden="true"
      className="relative z-10 text-base font-medium text-muted-foreground select-none"
    >
      :
    </span>
  )
}

export interface TimeWheelModel {
  readonly columns: readonly WheelColumnSpec[]
  readonly fallbackTime: Time | null
  readonly resolvePick: (column: WheelColumnKind, key: string) => Time | null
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

function buildTimeWheelModelFromCompiled({
  value,
  compiled,
  formatters,
  locked,
}: {
  readonly value: Time | null
  readonly compiled: CompiledTimeConstraint
  readonly formatters: ReturnType<typeof createWheelFormatters>
  readonly locked: boolean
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

/** Pure in-process model for TimeWheel columns and pick resolution (no DOM required). */
export function createTimeWheelModel({
  value,
  rules,
  locale,
  locked = false,
}: {
  readonly value: Time | null
  readonly rules: TimeConstraint
  readonly locale: string
  readonly locked?: boolean
}): TimeWheelModel {
  const formatters = createWheelFormatters(rules.hourCycle, locale)
  const compiled = compileTimeConstraint({
    ...rules,
    hourCycle: formatters.resolvedHourCycle,
  })
  return buildTimeWheelModelFromCompiled({
    value,
    compiled,
    formatters,
    locked,
  })
}

export function TimeWheel({
  value,
  onChange,
  className,
  focusKey = "time",
  isDisabled,
  isReadOnly,
  isRequired,
  isInvalid,
  "aria-label": label = "Time wheel",
  minValue,
  maxValue,
  minuteStep,
  allowedIntervals,
  isTimeUnavailable,
  hourCycle,
  granularity,
  ...aria
}: TimeControlProps) {
  const { locale } = useLocale()
  const formatters = useMemo(
    () => createWheelFormatters(hourCycle, locale),
    [hourCycle, locale],
  )
  const compiled = useMemo(
    () =>
      compileTimeConstraint({
        minValue,
        maxValue,
        minuteStep,
        allowedIntervals,
        isTimeUnavailable,
        granularity,
        hourCycle: formatters.resolvedHourCycle,
      }),
    [
      allowedIntervals,
      formatters.resolvedHourCycle,
      granularity,
      isTimeUnavailable,
      maxValue,
      minValue,
      minuteStep,
    ],
  )
  const locked = Boolean(isDisabled || isReadOnly)
  const model = useMemo(
    () =>
      buildTimeWheelModelFromCompiled({
        value,
        compiled,
        formatters,
        locked,
      }),
    [compiled, formatters, locked, value],
  )

  const handlePick = useCallback(
    (column: WheelColumnKind, key: string) => {
      const next = model.resolvePick(column, key)
      if (next && (!value || next.compare(value) !== 0)) {
        onChange(next)
      }
    },
    [model, onChange, value],
  )

  return (
    <div
      {...aria}
      role="group"
      aria-label={aria["aria-labelledby"] ? undefined : label}
      data-slot="time-wheel"
      data-disabled={isDisabled ? "" : undefined}
      data-readonly={isReadOnly ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      data-required={isRequired ? "" : undefined}
      data-base-ui-swipe-ignore="y"
      className={cn(
        "relative inline-flex w-full items-center justify-center rounded-lg border border-input bg-background px-2 select-none data-invalid:border-destructive",
        className,
      )}
    >
      <div
        aria-hidden="true"
        data-slot="time-wheel-highlight"
        className="pointer-events-none absolute inset-x-1.5 top-1/2 h-11 -translate-y-1/2 rounded-md bg-accent/70 ring-1 ring-border/60"
      />
      <div className="flex w-full items-center justify-center gap-0.5 [mask-image:linear-gradient(to_bottom,transparent_0%,black_28%,black_72%,transparent_100%)]">
        {model.columns.map((spec) => (
          <Fragment key={spec.column}>
            {spec.separatorBefore && <WheelSeparator />}
            <TimeWheelColumn
              column={spec.column}
              label={spec.label}
              focusKey={focusKey}
              options={spec.options}
              selectedKey={spec.selectedKey}
              isDisabled={isDisabled}
              isReadOnly={isReadOnly}
              isInvalid={isInvalid}
              onPick={(key) => handlePick(spec.column, key)}
            />
          </Fragment>
        ))}
      </div>
    </div>
  )
}

export type TimeViewBound = "start" | "end"

export interface TimeViewBinding extends TimeConstraint {
  readonly value: Time | null
  readonly onChange: (time: Time | null, finish?: boolean) => void
  readonly resetKey: number
  readonly isDisabled?: boolean
  readonly isReadOnly?: boolean
  readonly isRequired?: boolean
  readonly isInvalid?: boolean
  readonly focusKey?: string
  readonly "aria-label"?: string
  readonly finishOnOptionSelect?: boolean
}

export type TimeViewBindings =
  | { readonly kind: "single"; readonly binding: TimeViewBinding }
  | {
      readonly kind: "range"
      readonly start: TimeViewBinding
      readonly end: TimeViewBinding
    }

const TimeViewContext = createContext<TimeViewBindings | null>(null)

export function TimeViewProvider({
  bindings,
  children,
}: {
  readonly bindings: TimeViewBindings
  readonly children: ReactNode
}) {
  return <TimeViewContext value={bindings}>{children}</TimeViewContext>
}

export function useTimeViewBinding({
  rules,
  allowedIntervals,
  isTimeUnavailable,
  value,
  onChange,
  resetKey,
  isDisabled,
  isReadOnly,
  isRequired,
  isInvalid,
  focusKey,
  "aria-label": ariaLabel,
  finishOnOptionSelect = true,
}: {
  readonly rules: TimeRules
  readonly allowedIntervals?: readonly TimeInterval[]
  readonly isTimeUnavailable?: (time: Time) => boolean
  readonly value: Time | null
  readonly onChange: (time: Time | null, finish: boolean) => void
  readonly resetKey: number
  readonly isDisabled?: boolean
  readonly isReadOnly?: boolean
  readonly isRequired?: boolean
  readonly isInvalid?: boolean
  readonly focusKey?: string
  readonly "aria-label"?: string
  readonly finishOnOptionSelect?: boolean
}): TimeViewBinding {
  const { minValue, maxValue, minuteStep, granularity, hourCycle } = rules
  const effectiveUnavailable =
    isTimeUnavailable !== undefined
      ? isTimeUnavailable
      : rules.isTimeUnavailable
  const handleChange = useCallback(
    (time: Time | null, finish = false) => {
      if (time && value && time.compare(value) === 0) return
      onChange(time, finish)
    },
    [onChange, value],
  )
  return useMemo<TimeViewBinding>(
    () => ({
      minValue,
      maxValue,
      minuteStep,
      granularity,
      hourCycle,
      allowedIntervals,
      isTimeUnavailable: effectiveUnavailable,
      value,
      onChange: handleChange,
      resetKey,
      isDisabled,
      isReadOnly,
      isRequired,
      isInvalid,
      focusKey,
      "aria-label": ariaLabel,
      finishOnOptionSelect,
    }),
    [
      allowedIntervals,
      ariaLabel,
      effectiveUnavailable,
      finishOnOptionSelect,
      focusKey,
      granularity,
      handleChange,
      hourCycle,
      isDisabled,
      isInvalid,
      isReadOnly,
      isRequired,
      maxValue,
      minValue,
      minuteStep,
      resetKey,
      value,
    ],
  )
}

function useBoundTimeView(bound?: TimeViewBound): TimeViewBinding {
  const bindings = use(TimeViewContext)
  if (!bindings) {
    throw new Error("Time view parts require an owning time picker.")
  }
  if (bindings.kind === "single") {
    return bindings.binding
  }
  return bound === "end" ? bindings.end : bindings.start
}

export function TimeViewField({
  bound,
  ...props
}: TimeViewProps & { readonly bound?: TimeViewBound }) {
  const {
    resetKey,
    finishOnOptionSelect: _finish,
    onChange,
    ...control
  } = useBoundTimeView(bound)
  const handleChange = useCallback(
    (time: Time | null) => onChange(time, false),
    [onChange],
  )
  return (
    <TimeFieldControl
      key={resetKey}
      {...control}
      {...props}
      onChange={handleChange}
    />
  )
}

function TimeViewOptions({
  bound,
  layout,
  ...props
}: TimeOptionsViewProps & {
  readonly bound?: TimeViewBound
  readonly layout: "grid" | "stack"
}) {
  const { resetKey, finishOnOptionSelect, onChange, ...control } =
    useBoundTimeView(bound)
  const handleChange = useCallback(
    (time: Time | null) => onChange(time, Boolean(finishOnOptionSelect)),
    [finishOnOptionSelect, onChange],
  )
  return (
    <TimeOptions
      key={resetKey}
      {...control}
      {...props}
      layout={layout}
      onChange={handleChange}
    />
  )
}

export function TimeViewSlots(
  props: TimeOptionsViewProps & { readonly bound?: TimeViewBound },
) {
  return <TimeViewOptions {...props} layout="grid" />
}

export function TimeViewList(
  props: TimeOptionsViewProps & { readonly bound?: TimeViewBound },
) {
  return <TimeViewOptions {...props} layout="stack" />
}

export function TimeViewWheel({
  bound,
  ...props
}: TimeWheelViewProps & { readonly bound?: TimeViewBound }) {
  const {
    resetKey,
    finishOnOptionSelect: _finish,
    onChange,
    ...control
  } = useBoundTimeView(bound)
  const handleChange = useCallback(
    (time: Time | null) => onChange(time, false),
    [onChange],
  )
  return (
    <TimeWheel key={resetKey} {...control} {...props} onChange={handleChange} />
  )
}
