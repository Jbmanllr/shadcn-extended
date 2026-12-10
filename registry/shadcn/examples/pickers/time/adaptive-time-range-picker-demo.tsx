"use client"

import { useState } from "react"
import { ClockIcon } from "lucide-react"

import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveTimeRangePicker,
  AdaptiveTimeRangePickerApply,
  AdaptiveTimeRangePickerCancel,
  AdaptiveTimeRangePickerClear,
  AdaptiveTimeRangePickerContent,
  AdaptiveTimeRangePickerDescription,
  AdaptiveTimeRangePickerDuration,
  AdaptiveTimeRangePickerDurationPreset,
  AdaptiveTimeRangePickerFooter,
  AdaptiveTimeRangePickerHeader,
  AdaptiveTimeRangePickerList,
  AdaptiveTimeRangePickerNow,
  AdaptiveTimeRangePickerPreset,
  AdaptiveTimeRangePickerPresets,
  AdaptiveTimeRangePickerTab,
  AdaptiveTimeRangePickerTabPanel,
  AdaptiveTimeRangePickerTabs,
  AdaptiveTimeRangePickerTabsList,
  AdaptiveTimeRangePickerTitle,
  AdaptiveTimeRangePickerTrigger,
  AdaptiveTimeRangePickerValue,
} from "@/components/ui/adaptive-time-range-picker"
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
        <AdaptiveTimeRangePicker
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={sheetSurface}
          value={meetingRange}
          onValueChange={setMeetingRange}
          min="08:00"
          max="18:00"
          minuteStep={30}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <AdaptiveTimeRangePickerTrigger className="w-56 max-w-full">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <AdaptiveTimeRangePickerValue placeholder="Pick meeting window" />
          </AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerContent align="start" className="lg:w-72">
            <AdaptiveTimeRangePickerHeader>
              <AdaptiveTimeRangePickerTitle>
                Meeting window
              </AdaptiveTimeRangePickerTitle>
              <AdaptiveTimeRangePickerDescription>
                Immediate commit in Popover; confirm staged edits on Drawer and
                Sheet.
              </AdaptiveTimeRangePickerDescription>
            </AdaptiveTimeRangePickerHeader>
            <AdaptiveTimeRangePickerPresets
              layout="rail"
              aria-label="AdaptiveTimeRangePicker meeting durations"
            >
              <AdaptiveTimeRangePickerDurationPreset durationSeconds={1800}>
                30 min
              </AdaptiveTimeRangePickerDurationPreset>
              <AdaptiveTimeRangePickerDurationPreset durationSeconds={3600}>
                1 h
              </AdaptiveTimeRangePickerDurationPreset>
              <AdaptiveTimeRangePickerDurationPreset durationSeconds={5400}>
                1 h 30 min
              </AdaptiveTimeRangePickerDurationPreset>
            </AdaptiveTimeRangePickerPresets>
            <AdaptiveTimeRangePickerTabs>
              <AdaptiveTimeRangePickerTabsList>
                <AdaptiveTimeRangePickerTab bound="from" />
                <AdaptiveTimeRangePickerTab bound="to" />
              </AdaptiveTimeRangePickerTabsList>
              <AdaptiveTimeRangePickerTabPanel bound="from">
                <AdaptiveTimeRangePickerList aria-label="AdaptiveTimeRangePicker meeting start times" />
              </AdaptiveTimeRangePickerTabPanel>
              <AdaptiveTimeRangePickerTabPanel bound="to">
                <AdaptiveTimeRangePickerList aria-label="AdaptiveTimeRangePicker meeting end times" />
              </AdaptiveTimeRangePickerTabPanel>
            </AdaptiveTimeRangePickerTabs>
            <AdaptiveTimeRangePickerFooter>
              <AdaptiveTimeRangePickerNow className="me-auto" />
              <AdaptiveTimeRangePickerClear />
              <AdaptiveTimeRangePickerCancel />
              <AdaptiveTimeRangePickerApply />
            </AdaptiveTimeRangePickerFooter>
          </AdaptiveTimeRangePickerContent>
        </AdaptiveTimeRangePicker>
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
        <AdaptiveTimeRangePicker
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={sheetSurface}
          value={overnightRange}
          onValueChange={setOvernightRange}
          minuteStep={30}
          allowOvernight
          maxDurationSeconds={43200}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <AdaptiveTimeRangePickerTrigger bound="from" className="w-36">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <AdaptiveTimeRangePickerValue bound="from" placeholder="Start" />
          </AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerTrigger bound="to" className="w-40">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <AdaptiveTimeRangePickerValue bound="to" placeholder="End" />
          </AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerDuration />
          <AdaptiveTimeRangePickerContent align="start" className="lg:w-72">
            <AdaptiveTimeRangePickerHeader>
              <AdaptiveTimeRangePickerTitle>
                Overnight shift
              </AdaptiveTimeRangePickerTitle>
              <AdaptiveTimeRangePickerDescription>
                End times before Start automatically roll into the next day
                (+1d).
              </AdaptiveTimeRangePickerDescription>
            </AdaptiveTimeRangePickerHeader>
            <AdaptiveTimeRangePickerPresets
              layout="rail"
              aria-label="AdaptiveTimeRangePicker overnight presets"
            >
              <AdaptiveTimeRangePickerPreset value={OVERNIGHT_PRESET_22_02}>
                22:00 – 02:00 +1d
              </AdaptiveTimeRangePickerPreset>
              <AdaptiveTimeRangePickerPreset value={OVERNIGHT_PRESET_23_06}>
                23:00 – 06:00 +1d
              </AdaptiveTimeRangePickerPreset>
            </AdaptiveTimeRangePickerPresets>
            <AdaptiveTimeRangePickerTabs>
              <AdaptiveTimeRangePickerTabsList>
                <AdaptiveTimeRangePickerTab bound="from" />
                <AdaptiveTimeRangePickerTab bound="to" />
              </AdaptiveTimeRangePickerTabsList>
              <AdaptiveTimeRangePickerTabPanel bound="from">
                <AdaptiveTimeRangePickerList aria-label="AdaptiveTimeRangePicker overnight start times" />
              </AdaptiveTimeRangePickerTabPanel>
              <AdaptiveTimeRangePickerTabPanel bound="to">
                <AdaptiveTimeRangePickerList aria-label="AdaptiveTimeRangePicker overnight end times" />
              </AdaptiveTimeRangePickerTabPanel>
            </AdaptiveTimeRangePickerTabs>
            <AdaptiveTimeRangePickerFooter>
              <AdaptiveTimeRangePickerClear className="me-auto" />
              <AdaptiveTimeRangePickerCancel />
              <AdaptiveTimeRangePickerApply />
            </AdaptiveTimeRangePickerFooter>
          </AdaptiveTimeRangePickerContent>
        </AdaptiveTimeRangePicker>
      </div>
    </div>
  )
}

export function AdaptiveTimeRangePickerDemo() {
  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <MeetingWindowSection />
      <OvernightShiftSection />
    </div>
  )
}
