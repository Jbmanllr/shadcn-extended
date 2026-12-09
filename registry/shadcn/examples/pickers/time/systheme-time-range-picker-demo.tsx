"use client"

import { useState } from "react"
import { ClockIcon } from "lucide-react"

import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeTimeRangePicker,
  SysthemeTimeRangePickerApply,
  SysthemeTimeRangePickerCancel,
  SysthemeTimeRangePickerClear,
  SysthemeTimeRangePickerContent,
  SysthemeTimeRangePickerDescription,
  SysthemeTimeRangePickerDuration,
  SysthemeTimeRangePickerDurationPreset,
  SysthemeTimeRangePickerFooter,
  SysthemeTimeRangePickerHeader,
  SysthemeTimeRangePickerList,
  SysthemeTimeRangePickerNow,
  SysthemeTimeRangePickerPreset,
  SysthemeTimeRangePickerPresets,
  SysthemeTimeRangePickerTab,
  SysthemeTimeRangePickerTabPanel,
  SysthemeTimeRangePickerTabs,
  SysthemeTimeRangePickerTabsList,
  SysthemeTimeRangePickerTitle,
  SysthemeTimeRangePickerTrigger,
  SysthemeTimeRangePickerValue,
} from "@/components/ui/systheme-time-range-picker"
import type { CompleteTimeRange } from "@systheme/time/range"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

const DRAWER_WITH_SWIPE_HANDLE = {
  showSwipeHandle: true,
} as const

const INITIAL_MEETING_RANGE: CompleteTimeRange = { from: "09:00", to: "10:30" }
const INITIAL_OVERNIGHT_RANGE: CompleteTimeRange = {
  from: "22:00",
  to: "02:00",
}
const OVERNIGHT_PRESET_22_02: CompleteTimeRange = { from: "22:00", to: "02:00" }
const OVERNIGHT_PRESET_23_06: CompleteTimeRange = { from: "23:00", to: "06:00" }

function MeetingWindowSection() {
  const [meetingRange, setMeetingRange] = useState<CompleteTimeRange | null>(
    INITIAL_MEETING_RANGE,
  )

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          3-Surface Tabbed List with Duration Hints
        </h4>
        <p className="text-xs text-muted-foreground">
          Adapts across bottom Drawer, right Sheet, and desktop Popover with
          STAGED_ADAPTED_COMMIT_DEFAULTS, 44 px PickerTabs, and 48 px adapted
          List duration hints.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SysthemeTimeRangePicker
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={sheetSurface}
          value={meetingRange}
          onValueChange={setMeetingRange}
          min="08:00"
          max="18:00"
          minuteStep={30}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <SysthemeTimeRangePickerTrigger className="w-56 max-w-full">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <SysthemeTimeRangePickerValue placeholder="Pick meeting window" />
          </SysthemeTimeRangePickerTrigger>
          <SysthemeTimeRangePickerContent align="start" className="lg:w-72">
            <SysthemeTimeRangePickerHeader>
              <SysthemeTimeRangePickerTitle>
                Meeting window
              </SysthemeTimeRangePickerTitle>
              <SysthemeTimeRangePickerDescription>
                Immediate commit in Popover; confirm staged edits on Drawer and
                Sheet.
              </SysthemeTimeRangePickerDescription>
            </SysthemeTimeRangePickerHeader>
            <SysthemeTimeRangePickerPresets
              layout="rail"
              aria-label="SysthemeTimeRangePicker meeting durations"
            >
              <SysthemeTimeRangePickerDurationPreset durationSeconds={1800}>
                30 min
              </SysthemeTimeRangePickerDurationPreset>
              <SysthemeTimeRangePickerDurationPreset durationSeconds={3600}>
                1 h
              </SysthemeTimeRangePickerDurationPreset>
              <SysthemeTimeRangePickerDurationPreset durationSeconds={5400}>
                1 h 30 min
              </SysthemeTimeRangePickerDurationPreset>
            </SysthemeTimeRangePickerPresets>
            <SysthemeTimeRangePickerTabs>
              <SysthemeTimeRangePickerTabsList>
                <SysthemeTimeRangePickerTab bound="from" />
                <SysthemeTimeRangePickerTab bound="to" />
              </SysthemeTimeRangePickerTabsList>
              <SysthemeTimeRangePickerTabPanel bound="from">
                <SysthemeTimeRangePickerList aria-label="SysthemeTimeRangePicker meeting start times" />
              </SysthemeTimeRangePickerTabPanel>
              <SysthemeTimeRangePickerTabPanel bound="to">
                <SysthemeTimeRangePickerList aria-label="SysthemeTimeRangePicker meeting end times" />
              </SysthemeTimeRangePickerTabPanel>
            </SysthemeTimeRangePickerTabs>
            <SysthemeTimeRangePickerFooter>
              <SysthemeTimeRangePickerNow className="me-auto" />
              <SysthemeTimeRangePickerClear />
              <SysthemeTimeRangePickerCancel />
              <SysthemeTimeRangePickerApply />
            </SysthemeTimeRangePickerFooter>
          </SysthemeTimeRangePickerContent>
        </SysthemeTimeRangePicker>
        <span className="text-xs text-muted-foreground tabular-nums">
          {meetingRange !== null
            ? `${meetingRange.from} – ${meetingRange.to}`
            : "empty"}
        </span>
      </div>
    </div>
  )
}

function OvernightShiftSection() {
  const [overnightRange, setOvernightRange] =
    useState<CompleteTimeRange | null>(INITIAL_OVERNIGHT_RANGE)

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          Overnight Shift (+1d) &amp; Multi-Trigger
        </h4>
        <p className="text-xs text-muted-foreground">
          Separate Start and End triggers coordinate active bound, Popover
          re-anchoring, and finalFocus across allowOvernight ranges.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SysthemeTimeRangePicker
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={sheetSurface}
          value={overnightRange}
          onValueChange={setOvernightRange}
          minuteStep={30}
          allowOvernight
          maxDurationSeconds={43200}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <SysthemeTimeRangePickerTrigger bound="from" className="w-36">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <SysthemeTimeRangePickerValue bound="from" placeholder="Start" />
          </SysthemeTimeRangePickerTrigger>
          <SysthemeTimeRangePickerTrigger bound="to" className="w-40">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <SysthemeTimeRangePickerValue bound="to" placeholder="End" />
          </SysthemeTimeRangePickerTrigger>
          <SysthemeTimeRangePickerDuration />
          <SysthemeTimeRangePickerContent align="start" className="lg:w-72">
            <SysthemeTimeRangePickerHeader>
              <SysthemeTimeRangePickerTitle>
                Overnight shift
              </SysthemeTimeRangePickerTitle>
              <SysthemeTimeRangePickerDescription>
                End times before Start automatically roll into the next day
                (+1d).
              </SysthemeTimeRangePickerDescription>
            </SysthemeTimeRangePickerHeader>
            <SysthemeTimeRangePickerPresets
              layout="rail"
              aria-label="SysthemeTimeRangePicker overnight presets"
            >
              <SysthemeTimeRangePickerPreset value={OVERNIGHT_PRESET_22_02}>
                22:00 – 02:00 +1d
              </SysthemeTimeRangePickerPreset>
              <SysthemeTimeRangePickerPreset value={OVERNIGHT_PRESET_23_06}>
                23:00 – 06:00 +1d
              </SysthemeTimeRangePickerPreset>
            </SysthemeTimeRangePickerPresets>
            <SysthemeTimeRangePickerTabs>
              <SysthemeTimeRangePickerTabsList>
                <SysthemeTimeRangePickerTab bound="from" />
                <SysthemeTimeRangePickerTab bound="to" />
              </SysthemeTimeRangePickerTabsList>
              <SysthemeTimeRangePickerTabPanel bound="from">
                <SysthemeTimeRangePickerList aria-label="SysthemeTimeRangePicker overnight start times" />
              </SysthemeTimeRangePickerTabPanel>
              <SysthemeTimeRangePickerTabPanel bound="to">
                <SysthemeTimeRangePickerList aria-label="SysthemeTimeRangePicker overnight end times" />
              </SysthemeTimeRangePickerTabPanel>
            </SysthemeTimeRangePickerTabs>
            <SysthemeTimeRangePickerFooter>
              <SysthemeTimeRangePickerClear className="me-auto" />
              <SysthemeTimeRangePickerCancel />
              <SysthemeTimeRangePickerApply />
            </SysthemeTimeRangePickerFooter>
          </SysthemeTimeRangePickerContent>
        </SysthemeTimeRangePicker>
      </div>
    </div>
  )
}

export function SysthemeTimeRangePickerDemo() {
  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <MeetingWindowSection />
      <OvernightShiftSection />
    </div>
  )
}
