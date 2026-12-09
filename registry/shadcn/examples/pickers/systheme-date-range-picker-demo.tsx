"use client"

import { useState } from "react"
import { startOfMonth } from "date-fns/startOfMonth"
import { subDays } from "date-fns/subDays"
import { CalendarIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeDateRangePicker,
  SysthemeDateRangePickerCalendar,
  SysthemeDateRangePickerContent,
  SysthemeDateRangePickerDescription,
  SysthemeDateRangePickerFooter,
  SysthemeDateRangePickerHeader,
  SysthemeDateRangePickerPreset,
  SysthemeDateRangePickerPresets,
  SysthemeDateRangePickerTitle,
  SysthemeDateRangePickerTrigger,
  SysthemeDateRangePickerValue,
} from "@/components/ui/systheme-date-range-picker"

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

export function SysthemeDateRangePickerDemo() {
  const [range, setRange] = useState<DateRange | undefined>(undefined)

  return (
    <SysthemeDateRangePicker
      responsive={THREE_WAY_RESPONSIVE}
      sheetSurface={sheetSurface}
      startName="periodStart"
      endName="periodEnd"
      value={range}
      onValueChange={setRange}
    >
      <SysthemeDateRangePickerTrigger render={<Button variant="outline" />}>
        <CalendarIcon data-icon="inline-start" aria-hidden="true" />
        <SysthemeDateRangePickerValue placeholder="Select date range" />
      </SysthemeDateRangePickerTrigger>
      <SysthemeDateRangePickerContent align="start">
        <SysthemeDateRangePickerHeader>
          <SysthemeDateRangePickerTitle>
            Reporting period
          </SysthemeDateRangePickerTitle>
          <SysthemeDateRangePickerDescription>
            Choose a start and end date or apply a quick range preset.
          </SysthemeDateRangePickerDescription>
        </SysthemeDateRangePickerHeader>
        <SysthemeDateRangePickerPresets aria-label="Date range presets">
          <SysthemeDateRangePickerPreset value={resolveLast7Days}>
            Last 7 days
          </SysthemeDateRangePickerPreset>
          <SysthemeDateRangePickerPreset value={resolveLast30Days}>
            Last 30 days
          </SysthemeDateRangePickerPreset>
          <SysthemeDateRangePickerPreset value={resolveThisMonth}>
            This month
          </SysthemeDateRangePickerPreset>
        </SysthemeDateRangePickerPresets>
        <SysthemeDateRangePickerCalendar />
        <SysthemeDateRangePickerFooter />
      </SysthemeDateRangePickerContent>
    </SysthemeDateRangePicker>
  )
}
