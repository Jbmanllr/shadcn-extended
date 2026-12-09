"use client"

import { useState } from "react"
import { startOfMonth } from "date-fns/startOfMonth"
import { subDays } from "date-fns/subDays"
import { CalendarIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDateRangePicker,
  ResponsiveDateRangePickerCalendar,
  ResponsiveDateRangePickerContent,
  ResponsiveDateRangePickerDescription,
  ResponsiveDateRangePickerFooter,
  ResponsiveDateRangePickerHeader,
  ResponsiveDateRangePickerPreset,
  ResponsiveDateRangePickerPresets,
  ResponsiveDateRangePickerTitle,
  ResponsiveDateRangePickerTrigger,
  ResponsiveDateRangePickerValue,
} from "@/components/ui/responsive-date-range-picker"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

function resolveLast7Days(today: Date): DateRange {
  return { from: subDays(today, 6), to: today }
}

function resolveLast30Days(today: Date): DateRange {
  return { from: subDays(today, 29), to: today }
}

function resolveThisMonth(today: Date): DateRange {
  return { from: startOfMonth(today), to: today }
}

export function ResponsiveDateRangePickerDemo() {
  const [range, setRange] = useState<DateRange | undefined>(undefined)

  return (
    <ResponsiveDateRangePicker
      responsive={THREE_WAY_RESPONSIVE}
      startName="periodStart"
      endName="periodEnd"
      value={range}
      onValueChange={setRange}
    >
      <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
        <CalendarIcon data-icon="inline-start" aria-hidden="true" />
        <ResponsiveDateRangePickerValue placeholder="Select date range" />
      </ResponsiveDateRangePickerTrigger>
      <ResponsiveDateRangePickerContent align="start">
        <ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerTitle>
            Reporting period
          </ResponsiveDateRangePickerTitle>
          <ResponsiveDateRangePickerDescription>
            Choose a start and end date or apply a quick range preset.
          </ResponsiveDateRangePickerDescription>
        </ResponsiveDateRangePickerHeader>
        <ResponsiveDateRangePickerPresets aria-label="Date range presets">
          <ResponsiveDateRangePickerPreset value={resolveLast7Days}>
            Last 7 days
          </ResponsiveDateRangePickerPreset>
          <ResponsiveDateRangePickerPreset value={resolveLast30Days}>
            Last 30 days
          </ResponsiveDateRangePickerPreset>
          <ResponsiveDateRangePickerPreset value={resolveThisMonth}>
            This month
          </ResponsiveDateRangePickerPreset>
        </ResponsiveDateRangePickerPresets>
        <ResponsiveDateRangePickerCalendar />
        <ResponsiveDateRangePickerFooter />
      </ResponsiveDateRangePickerContent>
    </ResponsiveDateRangePicker>
  )
}
