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

/**
 * Runnable demo showcasing `ResponsiveDateRangePicker` with SaaS range presets
 * (Last 7 days, Last 30 days, This month), 2-to-1 month adaptation across
 * Popover (`>= lg`), Sheet (`sm` to `< lg`), and Drawer (`< sm`), and staged
 * Selection Commit on Drawer/Sheet.
 */
export function ResponsiveDateRangePickerDemo() {
  const [range, setRange] = useState<DateRange | undefined>(undefined)

  return (
    <ResponsiveDateRangePicker
      responsive={THREE_WAY_RESPONSIVE}
      value={range}
      onValueChange={setRange}
    >
      <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
        <CalendarIcon data-icon="inline-start" />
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
          <ResponsiveDateRangePickerPreset
            value={(today) => ({ from: subDays(today, 6), to: today })}
          >
            Last 7 days
          </ResponsiveDateRangePickerPreset>
          <ResponsiveDateRangePickerPreset
            value={(today) => ({ from: subDays(today, 29), to: today })}
          >
            Last 30 days
          </ResponsiveDateRangePickerPreset>
          <ResponsiveDateRangePickerPreset
            value={(today) => ({ from: startOfMonth(today), to: today })}
          >
            This month
          </ResponsiveDateRangePickerPreset>
        </ResponsiveDateRangePickerPresets>
        <ResponsiveDateRangePickerCalendar />
        <ResponsiveDateRangePickerFooter />
      </ResponsiveDateRangePickerContent>
    </ResponsiveDateRangePicker>
  )
}
