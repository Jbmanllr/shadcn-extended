"use client"

import { useState } from "react"
import { addDays } from "date-fns/addDays"
import { CalendarIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveDatePicker,
  AdaptiveDatePickerCalendar,
  AdaptiveDatePickerContent,
  AdaptiveDatePickerDescription,
  AdaptiveDatePickerFooter,
  AdaptiveDatePickerHeader,
  AdaptiveDatePickerPreset,
  AdaptiveDatePickerPresets,
  AdaptiveDatePickerTitle,
  AdaptiveDatePickerTrigger,
  AdaptiveDatePickerValue,
} from "@/components/ui/adaptive-date-picker"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

function resolveToday(today: Date): Date {
  return today
}

function resolveTomorrow(today: Date): Date {
  return addDays(today, 1)
}

function resolveIn7Days(today: Date): Date {
  return addDays(today, 7)
}

function resolveIn30Days(today: Date): Date {
  return addDays(today, 30)
}

export function AdaptiveDatePickerDemo() {
  const [date, setDate] = useState<Date | undefined>(undefined)
  const [{ startMonth, endMonth }] = useState(() => {
    const currentYear = new Date().getFullYear()
    return {
      startMonth: new Date(currentYear - 5, 0),
      endMonth: new Date(currentYear + 5, 11),
    }
  })

  return (
    <AdaptiveDatePicker
      responsive={THREE_WAY_RESPONSIVE}
      sheetSurface={sheetSurface}
      name="scheduledDate"
      value={date}
      onValueChange={setDate}
    >
      <AdaptiveDatePickerTrigger render={<Button variant="outline" />}>
        <CalendarIcon data-icon="inline-start" aria-hidden="true" />
        <AdaptiveDatePickerValue placeholder="Pick a date" />
      </AdaptiveDatePickerTrigger>
      <AdaptiveDatePickerContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="lg:w-auto"
      >
        <AdaptiveDatePickerHeader>
          <AdaptiveDatePickerTitle>Schedule date</AdaptiveDatePickerTitle>
          <AdaptiveDatePickerDescription>
            Choose a target date or pick a quick preset.
          </AdaptiveDatePickerDescription>
        </AdaptiveDatePickerHeader>
        <AdaptiveDatePickerPresets aria-label="Quick presets">
          <AdaptiveDatePickerPreset value={resolveToday}>
            Today
          </AdaptiveDatePickerPreset>
          <AdaptiveDatePickerPreset value={resolveTomorrow}>
            Tomorrow
          </AdaptiveDatePickerPreset>
          <AdaptiveDatePickerPreset value={resolveIn7Days}>
            In 7 days
          </AdaptiveDatePickerPreset>
          <AdaptiveDatePickerPreset value={resolveIn30Days}>
            In 30 days
          </AdaptiveDatePickerPreset>
        </AdaptiveDatePickerPresets>
        <AdaptiveDatePickerCalendar
          captionLayout="dropdown"
          navLayout="after"
          startMonth={startMonth}
          endMonth={endMonth}
        />
        <AdaptiveDatePickerFooter />
      </AdaptiveDatePickerContent>
    </AdaptiveDatePicker>
  )
}
