"use client"

import { useState } from "react"
import { startOfMonth } from "date-fns/startOfMonth"
import { subDays } from "date-fns/subDays"
import { CalendarIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveDateRangePicker,
  AdaptiveDateRangePickerCalendar,
  AdaptiveDateRangePickerContent,
  AdaptiveDateRangePickerDescription,
  AdaptiveDateRangePickerFooter,
  AdaptiveDateRangePickerHeader,
  AdaptiveDateRangePickerPreset,
  AdaptiveDateRangePickerPresets,
  AdaptiveDateRangePickerTitle,
  AdaptiveDateRangePickerTrigger,
  AdaptiveDateRangePickerValue,
} from "@/components/ui/adaptive-date-range-picker"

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

export function AdaptiveDateRangePickerDemo() {
  const [range, setRange] = useState<DateRange | undefined>(undefined)

  return (
    <AdaptiveDateRangePicker
      responsive={THREE_WAY_RESPONSIVE}
      sheetSurface={sheetSurface}
      startName="periodStart"
      endName="periodEnd"
      value={range}
      onValueChange={setRange}
    >
      <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
        <CalendarIcon data-icon="inline-start" aria-hidden="true" />
        <AdaptiveDateRangePickerValue placeholder="Select date range" />
      </AdaptiveDateRangePickerTrigger>
      <AdaptiveDateRangePickerContent align="start">
        <AdaptiveDateRangePickerHeader>
          <AdaptiveDateRangePickerTitle>
            Reporting period
          </AdaptiveDateRangePickerTitle>
          <AdaptiveDateRangePickerDescription>
            Choose a start and end date or apply a quick range preset.
          </AdaptiveDateRangePickerDescription>
        </AdaptiveDateRangePickerHeader>
        <AdaptiveDateRangePickerPresets aria-label="Date range presets">
          <AdaptiveDateRangePickerPreset value={resolveLast7Days}>
            Last 7 days
          </AdaptiveDateRangePickerPreset>
          <AdaptiveDateRangePickerPreset value={resolveLast30Days}>
            Last 30 days
          </AdaptiveDateRangePickerPreset>
          <AdaptiveDateRangePickerPreset value={resolveThisMonth}>
            This month
          </AdaptiveDateRangePickerPreset>
        </AdaptiveDateRangePickerPresets>
        <AdaptiveDateRangePickerCalendar />
        <AdaptiveDateRangePickerFooter />
      </AdaptiveDateRangePickerContent>
    </AdaptiveDateRangePicker>
  )
}
