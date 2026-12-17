"use client"

import {
  Fragment,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  type AriaAttributes,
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
  elapsedTime,
  isTimeAllowed,
  TimeField,
  type TimeRules,
} from "@/components/ui/shadcn-extended/time-field"

export { elapsedTime, isTimeAllowed, type TimeRules }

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

interface TimeControlProps extends AriaAttributes, TimeRules {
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
  isInvalid,
  ...props
}: TimeControlProps) {
  const rules = { minValue, maxValue, isTimeUnavailable, minuteStep }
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
  const rules = {
    minValue,
    maxValue,
    minuteStep,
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

type WheelColumnKind = "hour" | "minute" | "second" | "period"
type WheelPeriod = "am" | "pm"

interface WheelOption {
  readonly key: string
  readonly label: string
  readonly disabled: boolean
}

type WheelPick =
  | { readonly column: "hour"; readonly value: number }
  | { readonly column: "minute"; readonly value: number }
  | { readonly column: "second"; readonly value: number }
  | { readonly column: "period"; readonly value: WheelPeriod }

const WHEEL_SCROLL_SETTLE_MS = 120
const WHEEL_NAV_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
])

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

function hasAllowedTimeInHourMinute(
  hour: number,
  minute: number,
  seconds: readonly number[],
  rules: TimeRules,
): boolean {
  if (seconds.length > 1 && !rules.isTimeUnavailable) {
    // Without per-time unavailability, bounds are monotonic over [0..59] seconds,
    // so checking the interval endpoints and any matching bound second is exact.
    const candidates = [seconds[0]!, seconds[seconds.length - 1]!]
    if (rules.minValue?.hour === hour && rules.minValue.minute === minute) {
      candidates.push(rules.minValue.second)
    }
    if (rules.maxValue?.hour === hour && rules.maxValue.minute === minute) {
      candidates.push(rules.maxValue.second)
    }
    return candidates.some((second) =>
      isTimeAllowed(new Time(hour, minute, second), rules),
    )
  }
  for (const second of seconds) {
    if (isTimeAllowed(new Time(hour, minute, second), rules)) {
      return true
    }
  }
  return false
}

function hasAllowedTimeInHour(
  hour: number,
  minutes: readonly number[],
  seconds: readonly number[],
  rules: TimeRules,
): boolean {
  for (const minute of minutes) {
    if (hasAllowedTimeInHourMinute(hour, minute, seconds, rules)) {
      return true
    }
  }
  return false
}

function findNearestAllowedInHour(
  hour: number,
  targetMinute: number,
  targetSecond: number,
  minutes: readonly number[],
  seconds: readonly number[],
  rules: TimeRules,
): Time | null {
  const exact = new Time(hour, targetMinute, targetSecond)
  if (isTimeAllowed(exact, rules)) return exact

  const targetTotal = targetMinute * 60 + targetSecond
  let best: Time | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const minute of minutes) {
    for (const second of seconds) {
      const candidate = new Time(hour, minute, second)
      if (!isTimeAllowed(candidate, rules)) continue
      const distance = Math.abs(minute * 60 + second - targetTotal)
      if (distance < bestDistance) {
        bestDistance = distance
        best = candidate
      }
    }
  }
  return best
}

function findNearestAllowedInPeriod(
  period: WheelPeriod,
  targetHour: number,
  targetMinute: number,
  targetSecond: number,
  minutes: readonly number[],
  seconds: readonly number[],
  rules: TimeRules,
): Time | null {
  const direct = findNearestAllowedInHour(
    targetHour,
    targetMinute,
    targetSecond,
    minutes,
    seconds,
    rules,
  )
  if (direct) return direct

  const startHour = period === "pm" ? 12 : 0
  const targetTotal = targetHour * 3600 + targetMinute * 60 + targetSecond
  let best: Time | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (let offset = 0; offset < 12; offset += 1) {
    const hour = startHour + offset
    if (hour === targetHour) continue
    for (const minute of minutes) {
      for (const second of seconds) {
        const candidate = new Time(hour, minute, second)
        if (!isTimeAllowed(candidate, rules)) continue
        const distance = Math.abs(
          hour * 3600 + minute * 60 + second - targetTotal,
        )
        if (distance < bestDistance) {
          bestDistance = distance
          best = candidate
        }
      }
    }
  }
  return best
}

function findFirstAllowedTime(
  minutes: readonly number[],
  seconds: readonly number[],
  rules: TimeRules,
): Time | null {
  const anchorHour = rules.minValue?.hour ?? 0
  for (let offset = 0; offset < 24; offset += 1) {
    const hour = (anchorHour + offset) % 24
    for (const minute of minutes) {
      for (const second of seconds) {
        const candidate = new Time(hour, minute, second)
        if (isTimeAllowed(candidate, rules)) return candidate
      }
    }
  }
  return null
}

function resolveWheelPick(
  pick: WheelPick,
  current: Time | null,
  rules: TimeRules,
  minutes: readonly number[],
  seconds: readonly number[],
): Time | null {
  const base =
    current ??
    findFirstAllowedTime(minutes, seconds, rules) ??
    new Time(0, minutes[0] ?? 0, seconds[0] ?? 0)
  const baseSecond = rules.granularity === "second" ? base.second : 0

  switch (pick.column) {
    case "hour":
      return findNearestAllowedInHour(
        pick.value,
        base.minute,
        baseSecond,
        minutes,
        seconds,
        rules,
      )
    case "minute": {
      const exact = new Time(base.hour, pick.value, baseSecond)
      if (isTimeAllowed(exact, rules)) return exact
      let best: Time | null = null
      let bestDistance = Number.POSITIVE_INFINITY
      for (const second of seconds) {
        const candidate = new Time(base.hour, pick.value, second)
        if (!isTimeAllowed(candidate, rules)) continue
        const distance = Math.abs(second - baseSecond)
        if (distance < bestDistance) {
          bestDistance = distance
          best = candidate
        }
      }
      return best
    }
    case "second": {
      const candidate = new Time(base.hour, base.minute, pick.value)
      return isTimeAllowed(candidate, rules) ? candidate : null
    }
    case "period": {
      const mirroredHour =
        pick.value === "pm" ? (base.hour % 12) + 12 : base.hour % 12
      return findNearestAllowedInPeriod(
        pick.value,
        mirroredHour,
        base.minute,
        baseSecond,
        minutes,
        seconds,
        rules,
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

function buildWheelColumnOptions({
  value,
  rules,
  minutes,
  seconds,
  formatters,
  locked,
  showMinutes,
  showSeconds,
  showPeriod,
}: {
  readonly value: Time | null
  readonly rules: TimeRules
  readonly minutes: readonly number[]
  readonly seconds: readonly number[]
  readonly formatters: ReturnType<typeof createWheelFormatters>
  readonly locked: boolean
  readonly showMinutes: boolean
  readonly showSeconds: boolean
  readonly showPeriod: boolean
}) {
  const fallbackTime = value ?? findFirstAllowedTime(minutes, seconds, rules)
  const activeHour = fallbackTime?.hour ?? 0
  const activePeriod: WheelPeriod = activeHour >= 12 ? "pm" : "am"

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
    disabled: locked || !hasAllowedTimeInHour(hour, minutes, seconds, rules),
  }))

  const minuteOptions: WheelOption[] = showMinutes
    ? minutes.map((minute) => ({
        key: String(minute),
        label: formatters.formatTwoDigit(minute),
        disabled:
          locked ||
          !hasAllowedTimeInHourMinute(activeHour, minute, seconds, rules),
      }))
    : []

  const activeMinute = fallbackTime?.minute ?? minutes[0] ?? 0
  const secondOptions: WheelOption[] = showSeconds
    ? seconds.map((second) => ({
        key: String(second),
        label: formatters.formatTwoDigit(second),
        disabled:
          locked ||
          !isTimeAllowed(new Time(activeHour, activeMinute, second), rules),
      }))
    : []

  let periodOptions: WheelOption[] = []
  if (showPeriod) {
    const activePeriodEnabled = hourOptions.some((option) => !option.disabled)
    const otherStart = activePeriod === "am" ? 12 : 0
    let otherPeriodEnabled = false
    for (let offset = 0; offset < 12; offset += 1) {
      if (hasAllowedTimeInHour(otherStart + offset, minutes, seconds, rules)) {
        otherPeriodEnabled = true
        break
      }
    }
    const amEnabled =
      activePeriod === "am" ? activePeriodEnabled : otherPeriodEnabled
    const pmEnabled =
      activePeriod === "pm" ? activePeriodEnabled : otherPeriodEnabled
    periodOptions = [
      { key: "am", label: formatters.amLabel, disabled: locked || !amEnabled },
      { key: "pm", label: formatters.pmLabel, disabled: locked || !pmEnabled },
    ]
  }

  return {
    hourOptions,
    minuteOptions,
    secondOptions,
    periodOptions,
  }
}

interface WheelColumnSpec {
  readonly column: WheelColumnKind
  readonly label: string
  readonly options: readonly WheelOption[]
  readonly selectedKey: string | undefined
  readonly separatorBefore: boolean
}

function buildWheelColumnSpecs({
  value,
  rules,
  minutes,
  seconds,
  formatters,
  locked,
  granularity,
}: {
  readonly value: Time | null
  readonly rules: TimeRules
  readonly minutes: readonly number[]
  readonly seconds: readonly number[]
  readonly formatters: ReturnType<typeof createWheelFormatters>
  readonly locked: boolean
  readonly granularity: TimeRules["granularity"]
}): readonly WheelColumnSpec[] {
  const showMinutes = granularity !== "hour"
  const showSeconds = granularity === "second"
  const showPeriod = formatters.resolvedHourCycle === 12
  const { hourOptions, minuteOptions, secondOptions, periodOptions } =
    buildWheelColumnOptions({
      value,
      rules,
      minutes,
      seconds,
      formatters,
      locked,
      showMinutes,
      showSeconds,
      showPeriod,
    })

  const periodSpec: WheelColumnSpec = {
    column: "period",
    label: "AM/PM",
    options: periodOptions,
    selectedKey: value ? (value.hour >= 12 ? "pm" : "am") : undefined,
    separatorBefore: false,
  }
  const specs: WheelColumnSpec[] = []
  if (showPeriod && formatters.periodBeforeHour) specs.push(periodSpec)
  specs.push({
    column: "hour",
    label: "Hour",
    options: hourOptions,
    selectedKey: value ? String(value.hour) : undefined,
    separatorBefore: false,
  })
  if (showMinutes) {
    specs.push({
      column: "minute",
      label: "Minute",
      options: minuteOptions,
      selectedKey: value ? String(value.minute) : undefined,
      separatorBefore: true,
    })
  }
  if (showSeconds) {
    specs.push({
      column: "second",
      label: "Second",
      options: secondOptions,
      selectedKey: value ? String(value.second) : undefined,
      separatorBefore: true,
    })
  }
  if (showPeriod && !formatters.periodBeforeHour) specs.push(periodSpec)
  return specs
}

function parseWheelPick(
  column: WheelColumnKind,
  key: string,
): WheelPick | null {
  if (column === "period") {
    return key === "am" || key === "pm" ? { column, value: key } : null
  }
  return { column, value: Number(key) }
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
  const rules = useMemo<TimeRules>(
    () => ({
      minValue,
      maxValue,
      minuteStep,
      isTimeUnavailable,
      granularity,
      hourCycle: formatters.resolvedHourCycle,
    }),
    [
      formatters.resolvedHourCycle,
      granularity,
      isTimeUnavailable,
      maxValue,
      minValue,
      minuteStep,
    ],
  )
  const minutes = useMemo(
    () => getWheelMinutes({ granularity, minValue, minuteStep }),
    [granularity, minValue, minuteStep],
  )
  const seconds = useMemo(() => getWheelSeconds({ granularity }), [granularity])
  const locked = Boolean(isDisabled || isReadOnly)

  const columnSpecs = useMemo(
    () =>
      buildWheelColumnSpecs({
        value,
        rules,
        minutes,
        seconds,
        formatters,
        locked,
        granularity,
      }),
    [formatters, granularity, locked, minutes, rules, seconds, value],
  )

  const handlePick = useCallback(
    (column: WheelColumnKind, key: string) => {
      if (locked) return
      const pick = parseWheelPick(column, key)
      if (!pick) return
      const next = resolveWheelPick(pick, value, rules, minutes, seconds)
      if (next && (!value || next.compare(value) !== 0)) {
        onChange(next)
      }
    },
    [locked, minutes, onChange, rules, seconds, value],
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
        {columnSpecs.map((spec) => (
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
