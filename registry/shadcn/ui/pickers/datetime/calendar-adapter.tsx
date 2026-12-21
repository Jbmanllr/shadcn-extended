"use client"

import type { CalendarDate } from "@internationalized/date"
import { cn } from "cn"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import {
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  Heading,
} from "react-aria-components/Calendar"
import {
  RangeCalendar,
  type RangeValue,
} from "react-aria-components/RangeCalendar"

import { buttonVariants } from "@/components/ui/button"
import {
  adaptCalendarDateUnavailable,
  DateField,
  isDateAllowed,
  type DateFieldProps,
  type DateRules,
} from "@/components/ui/shadcn-extended/date-field"

export interface DateViewProps {
  "aria-label"?: string
  className?: string
  autoFocus?: boolean
}
export interface CalendarViewProps extends DateViewProps {
  defaultFocusedValue?: CalendarDate
}

interface GridProps<T> extends CalendarViewProps, DateRules {
  value: T | null
  onChange: (value: T) => void
  isDisabled?: boolean
  isReadOnly?: boolean
}

function MonthGrid({ range = false }: { range?: boolean }) {
  const arrowClass = cn(
    buttonVariants({ variant: "ghost", size: "icon" }),
    "[--calendar-nav-target:auto] any-pointer-coarse:[--calendar-nav-target:2.75rem] min-h-(--picker-target,var(--calendar-nav-target)) min-w-(--picker-target,var(--calendar-nav-target))",
  )
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Button
          slot="previous"
          className={arrowClass}
          data-adaptive-focus="calendar-previous"
        >
          <ChevronLeftIcon className="rtl:rotate-180" />
        </Button>
        <Heading level={4} className="text-sm font-medium" />
        <Button
          slot="next"
          className={arrowClass}
          data-adaptive-focus="calendar-next"
        >
          <ChevronRightIcon className="rtl:rotate-180" />
        </Button>
      </div>
      <CalendarGrid className="w-full border-separate border-spacing-x-0 border-spacing-y-1">
        <CalendarGridHeader>
          {(day) => (
            <CalendarHeaderCell className="text-xs font-normal text-muted-foreground">
              {day}
            </CalendarHeaderCell>
          )}
        </CalendarGridHeader>
        <CalendarGridBody>
          {(date) => (
            <CalendarCell
              date={date}
              data-adaptive-focus={`calendar-${date}`}
              className={cn(
                "flex h-8 min-w-8 cursor-default items-center justify-center rounded-md text-sm tabular-nums outline-none select-none pointer-coarse:h-11",
                "data-outside-month:invisible data-hovered:bg-accent data-hovered:text-accent-foreground data-disabled:opacity-40 data-unavailable:text-muted-foreground data-unavailable:line-through",
                "data-today:font-semibold data-today:underline data-today:underline-offset-4 data-focus-visible:relative data-focus-visible:ring-2 data-focus-visible:ring-ring",
                range
                  ? "data-[selected]:rounded-none data-[selected]:bg-accent data-[selected]:text-accent-foreground data-selection-start:rounded-s-md data-selection-start:bg-primary data-selection-start:text-primary-foreground data-selection-end:rounded-e-md data-selection-end:bg-primary data-selection-end:text-primary-foreground"
                  : "data-[selected]:bg-primary data-[selected]:text-primary-foreground",
              )}
            />
          )}
        </CalendarGridBody>
      </CalendarGrid>
    </>
  )
}

export function CalendarAdapter({
  className,
  isDateUnavailable,
  "aria-label": label = "Date",
  ...props
}: GridProps<CalendarDate>) {
  return (
    <Calendar<CalendarDate>
      {...props}
      aria-label={label}
      data-slot="calendar"
      className={cn("w-full min-w-56", className)}
      isDateUnavailable={adaptCalendarDateUnavailable(isDateUnavailable)}
    >
      <MonthGrid />
    </Calendar>
  )
}

export function RangeCalendarAdapter({
  className,
  isDateUnavailable,
  "aria-label": label = "Date range",
  ...props
}: GridProps<RangeValue<CalendarDate>>) {
  return (
    <RangeCalendar<CalendarDate>
      {...props}
      aria-label={label}
      data-slot="range-calendar"
      className={cn("w-full min-w-56", className)}
      isDateUnavailable={adaptCalendarDateUnavailable(isDateUnavailable)}
    >
      <MonthGrid range />
    </RangeCalendar>
  )
}

/** Let the owning picker resolve every edit, including incomplete or invalid drafts. */
export function DateFieldControl({
  minValue,
  maxValue,
  isDateUnavailable,
  isInvalid,
  ...props
}: Omit<DateFieldProps, "validationBehavior">) {
  const rules: DateRules = { minValue, maxValue, isDateUnavailable }
  return (
    <DateField
      {...props}
      validationBehavior="aria"
      isInvalid={
        Boolean(isInvalid) ||
        (props.value != null && !isDateAllowed(props.value, rules))
      }
    />
  )
}
