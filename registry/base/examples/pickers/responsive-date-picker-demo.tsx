"use client"

import { useState } from "react"
import { addDays } from "date-fns/addDays"
import { CalendarIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDatePicker,
  ResponsiveDatePickerCalendar,
  ResponsiveDatePickerContent,
  ResponsiveDatePickerDescription,
  ResponsiveDatePickerFooter,
  ResponsiveDatePickerHeader,
  ResponsiveDatePickerPreset,
  ResponsiveDatePickerPresets,
  ResponsiveDatePickerTitle,
  ResponsiveDatePickerTrigger,
  ResponsiveDatePickerValue,
} from "@/components/ui/responsive-date-picker"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

/**
 * Runnable demo showcasing `ResponsiveDatePicker` with composable presets,
 * `captionLayout="dropdown"`, and live Breakpoint adaptation across Drawer
 * (`< sm`), Sheet (`sm` to `< lg`), and Popover Native Surface (`>= lg`).
 */
export function ResponsiveDatePickerDemo() {
  const [date, setDate] = useState<Date | undefined>(undefined)

  return (
    <ResponsiveDatePicker
      responsive={THREE_WAY_RESPONSIVE}
      value={date}
      onValueChange={setDate}
    >
      <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
        <CalendarIcon data-icon="inline-start" />
        <ResponsiveDatePickerValue placeholder="Pick a date" />
      </ResponsiveDatePickerTrigger>
      <ResponsiveDatePickerContent align="start">
        <ResponsiveDatePickerHeader>
          <ResponsiveDatePickerTitle>Schedule date</ResponsiveDatePickerTitle>
          <ResponsiveDatePickerDescription>
            Choose a target date or pick a quick preset.
          </ResponsiveDatePickerDescription>
        </ResponsiveDatePickerHeader>
        <ResponsiveDatePickerPresets aria-label="Quick presets">
          <ResponsiveDatePickerPreset value={(today) => today}>
            Today
          </ResponsiveDatePickerPreset>
          <ResponsiveDatePickerPreset value={(today) => addDays(today, 1)}>
            Tomorrow
          </ResponsiveDatePickerPreset>
          <ResponsiveDatePickerPreset value={(today) => addDays(today, 7)}>
            In 7 days
          </ResponsiveDatePickerPreset>
          <ResponsiveDatePickerPreset value={(today) => addDays(today, 30)}>
            In 30 days
          </ResponsiveDatePickerPreset>
        </ResponsiveDatePickerPresets>
        <ResponsiveDatePickerCalendar
          captionLayout="dropdown"
          navLayout="after"
        />
        <ResponsiveDatePickerFooter />
      </ResponsiveDatePickerContent>
    </ResponsiveDatePicker>
  )
}
