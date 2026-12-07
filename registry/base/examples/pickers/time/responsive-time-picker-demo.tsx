"use client"

import { useState } from "react"
import { ClockIcon } from "lucide-react"

import {
  ResponsiveTimePicker,
  ResponsiveTimePickerApply,
  ResponsiveTimePickerCancel,
  ResponsiveTimePickerClear,
  ResponsiveTimePickerColumns,
  ResponsiveTimePickerContent,
  ResponsiveTimePickerDescription,
  ResponsiveTimePickerFooter,
  ResponsiveTimePickerHeader,
  ResponsiveTimePickerList,
  ResponsiveTimePickerNow,
  ResponsiveTimePickerPreset,
  ResponsiveTimePickerPresets,
  ResponsiveTimePickerTitle,
  ResponsiveTimePickerTrigger,
  ResponsiveTimePickerValue,
} from "@/components/ui/responsive-time-picker"
import type { TimeValue } from "@shadcn-extended/time/format"

export function ResponsiveTimePickerDemo() {
  const [columnTime, setColumnTime] = useState<TimeValue>("09:30")
  const [listTime, setListTime] = useState<TimeValue>("14:00")

  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h4 className="text-sm font-medium text-foreground">
            3-Surface Staged Columns
          </h4>
          <p className="text-xs text-muted-foreground">
            Adapts from bottom Drawer to right Sheet and desktop Popover with
            staged mobile commits, Presets, and Now.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ResponsiveTimePicker
            responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
            commitMode={{ drawer: "staged", sheet: "staged" }}
            value={columnTime}
            onValueChange={setColumnTime}
            locale="en-US"
            hourCycle={12}
            minuteStep={5}
            drawerProps={{ showSwipeHandle: true }}
          >
            <ResponsiveTimePickerTrigger className="w-48">
              <ClockIcon data-icon="inline-start" aria-hidden="true" />
              <ResponsiveTimePickerValue placeholder="Pick a time" />
            </ResponsiveTimePickerTrigger>
            <ResponsiveTimePickerContent align="start">
              <ResponsiveTimePickerHeader>
                <ResponsiveTimePickerTitle>
                  Check-in time
                </ResponsiveTimePickerTitle>
                <ResponsiveTimePickerDescription>
                  Swipe columns freely; confirm staged edits on Drawer and
                  Sheet.
                </ResponsiveTimePickerDescription>
              </ResponsiveTimePickerHeader>
              <ResponsiveTimePickerPresets aria-label="ResponsiveTimePicker quick times">
                <ResponsiveTimePickerPreset value="09:00">
                  9:00 AM
                </ResponsiveTimePickerPreset>
                <ResponsiveTimePickerPreset value="12:30">
                  12:30 PM
                </ResponsiveTimePickerPreset>
                <ResponsiveTimePickerPreset value="16:00">
                  4:00 PM
                </ResponsiveTimePickerPreset>
              </ResponsiveTimePickerPresets>
              <ResponsiveTimePickerColumns />
              <ResponsiveTimePickerFooter visibility="always">
                <ResponsiveTimePickerNow className="me-auto" />
                <ResponsiveTimePickerClear />
                <ResponsiveTimePickerCancel />
                <ResponsiveTimePickerApply />
              </ResponsiveTimePickerFooter>
            </ResponsiveTimePickerContent>
          </ResponsiveTimePicker>
          <span className="text-xs text-muted-foreground tabular-nums">
            Canonical: {columnTime ?? "empty"}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h4 className="text-sm font-medium text-foreground">
            Immediate List (15-min)
          </h4>
          <p className="text-xs text-muted-foreground">
            Footerless 1-tap immediate commit across Drawer, Sheet, and Popover
            with 48 px adapted rows and typeahead.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ResponsiveTimePicker
            responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
            value={listTime}
            onValueChange={setListTime}
            locale="en-US"
            hourCycle={12}
            minuteStep={15}
            drawerProps={{ showSwipeHandle: true }}
          >
            <ResponsiveTimePickerTrigger className="w-48">
              <ClockIcon data-icon="inline-start" aria-hidden="true" />
              <ResponsiveTimePickerValue placeholder="Select slot" />
            </ResponsiveTimePickerTrigger>
            <ResponsiveTimePickerContent align="start" className="lg:w-56">
              <ResponsiveTimePickerHeader>
                <ResponsiveTimePickerTitle>
                  Appointment slot
                </ResponsiveTimePickerTitle>
                <ResponsiveTimePickerDescription>
                  Tap any 15-minute slot to commit immediately.
                </ResponsiveTimePickerDescription>
              </ResponsiveTimePickerHeader>
              <ResponsiveTimePickerList aria-label="ResponsiveTimePicker 15-minute slots" />
            </ResponsiveTimePickerContent>
          </ResponsiveTimePicker>
          <span className="text-xs text-muted-foreground tabular-nums">
            Canonical: {listTime ?? "empty"}
          </span>
        </div>
      </div>
    </div>
  )
}
