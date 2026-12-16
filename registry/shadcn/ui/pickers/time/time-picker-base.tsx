"use client"

import { useMemo, type AriaAttributes } from "react"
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
