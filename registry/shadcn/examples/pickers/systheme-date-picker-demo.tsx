"use client"

import { useState } from "react"
import { addDays } from "date-fns/addDays"
import { CalendarIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeDatePicker,
  SysthemeDatePickerCalendar,
  SysthemeDatePickerContent,
  SysthemeDatePickerDescription,
  SysthemeDatePickerFooter,
  SysthemeDatePickerHeader,
  SysthemeDatePickerPreset,
  SysthemeDatePickerPresets,
  SysthemeDatePickerTitle,
  SysthemeDatePickerTrigger,
  SysthemeDatePickerValue,
} from "@/components/ui/systheme-date-picker"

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

export function SysthemeDatePickerDemo() {
  const [date, setDate] = useState<Date | undefined>(undefined)
  const [{ startMonth, endMonth }] = useState(() => {
    const currentYear = new Date().getFullYear()
    return {
      startMonth: new Date(currentYear - 5, 0),
      endMonth: new Date(currentYear + 5, 11),
    }
  })

  return (
    <SysthemeDatePicker
      responsive={THREE_WAY_RESPONSIVE}
      sheetSurface={sheetSurface}
      name="scheduledDate"
      value={date}
      onValueChange={setDate}
    >
      <SysthemeDatePickerTrigger render={<Button variant="outline" />}>
        <CalendarIcon data-icon="inline-start" aria-hidden="true" />
        <SysthemeDatePickerValue placeholder="Pick a date" />
      </SysthemeDatePickerTrigger>
      <SysthemeDatePickerContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="lg:w-auto"
      >
        <SysthemeDatePickerHeader>
          <SysthemeDatePickerTitle>Schedule date</SysthemeDatePickerTitle>
          <SysthemeDatePickerDescription>
            Choose a target date or pick a quick preset.
          </SysthemeDatePickerDescription>
        </SysthemeDatePickerHeader>
        <SysthemeDatePickerPresets aria-label="Quick presets">
          <SysthemeDatePickerPreset value={resolveToday}>
            Today
          </SysthemeDatePickerPreset>
          <SysthemeDatePickerPreset value={resolveTomorrow}>
            Tomorrow
          </SysthemeDatePickerPreset>
          <SysthemeDatePickerPreset value={resolveIn7Days}>
            In 7 days
          </SysthemeDatePickerPreset>
          <SysthemeDatePickerPreset value={resolveIn30Days}>
            In 30 days
          </SysthemeDatePickerPreset>
        </SysthemeDatePickerPresets>
        <SysthemeDatePickerCalendar
          captionLayout="dropdown"
          navLayout="after"
          startMonth={startMonth}
          endMonth={endMonth}
        />
        <SysthemeDatePickerFooter />
      </SysthemeDatePickerContent>
    </SysthemeDatePicker>
  )
}
