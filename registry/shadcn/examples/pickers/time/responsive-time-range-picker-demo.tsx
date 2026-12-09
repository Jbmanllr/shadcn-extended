"use client"

import { useState } from "react"
import { ClockIcon } from "lucide-react"

import {
  ResponsiveTimeRangePicker,
  ResponsiveTimeRangePickerApply,
  ResponsiveTimeRangePickerCancel,
  ResponsiveTimeRangePickerClear,
  ResponsiveTimeRangePickerContent,
  ResponsiveTimeRangePickerDescription,
  ResponsiveTimeRangePickerDuration,
  ResponsiveTimeRangePickerDurationPreset,
  ResponsiveTimeRangePickerFooter,
  ResponsiveTimeRangePickerHeader,
  ResponsiveTimeRangePickerList,
  ResponsiveTimeRangePickerNow,
  ResponsiveTimeRangePickerPreset,
  ResponsiveTimeRangePickerPresets,
  ResponsiveTimeRangePickerTab,
  ResponsiveTimeRangePickerTabPanel,
  ResponsiveTimeRangePickerTabs,
  ResponsiveTimeRangePickerTabsList,
  ResponsiveTimeRangePickerTitle,
  ResponsiveTimeRangePickerTrigger,
  ResponsiveTimeRangePickerValue,
} from "@/components/ui/responsive-time-range-picker"
import type { CompleteTimeRange } from "@shadcn-extended/time/range"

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
        <ResponsiveTimeRangePicker
          responsive={THREE_WAY_RESPONSIVE}
          value={meetingRange}
          onValueChange={setMeetingRange}
          min="08:00"
          max="18:00"
          minuteStep={30}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <ResponsiveTimeRangePickerTrigger className="w-56 max-w-full">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <ResponsiveTimeRangePickerValue placeholder="Pick meeting window" />
          </ResponsiveTimeRangePickerTrigger>
          <ResponsiveTimeRangePickerContent align="start" className="lg:w-72">
            <ResponsiveTimeRangePickerHeader>
              <ResponsiveTimeRangePickerTitle>
                Meeting window
              </ResponsiveTimeRangePickerTitle>
              <ResponsiveTimeRangePickerDescription>
                Immediate commit in Popover; confirm staged edits on Drawer and
                Sheet.
              </ResponsiveTimeRangePickerDescription>
            </ResponsiveTimeRangePickerHeader>
            <ResponsiveTimeRangePickerPresets
              layout="rail"
              aria-label="ResponsiveTimeRangePicker meeting durations"
            >
              <ResponsiveTimeRangePickerDurationPreset durationSeconds={1800}>
                30 min
              </ResponsiveTimeRangePickerDurationPreset>
              <ResponsiveTimeRangePickerDurationPreset durationSeconds={3600}>
                1 h
              </ResponsiveTimeRangePickerDurationPreset>
              <ResponsiveTimeRangePickerDurationPreset durationSeconds={5400}>
                1 h 30 min
              </ResponsiveTimeRangePickerDurationPreset>
            </ResponsiveTimeRangePickerPresets>
            <ResponsiveTimeRangePickerTabs>
              <ResponsiveTimeRangePickerTabsList>
                <ResponsiveTimeRangePickerTab bound="from" />
                <ResponsiveTimeRangePickerTab bound="to" />
              </ResponsiveTimeRangePickerTabsList>
              <ResponsiveTimeRangePickerTabPanel bound="from">
                <ResponsiveTimeRangePickerList aria-label="ResponsiveTimeRangePicker meeting start times" />
              </ResponsiveTimeRangePickerTabPanel>
              <ResponsiveTimeRangePickerTabPanel bound="to">
                <ResponsiveTimeRangePickerList aria-label="ResponsiveTimeRangePicker meeting end times" />
              </ResponsiveTimeRangePickerTabPanel>
            </ResponsiveTimeRangePickerTabs>
            <ResponsiveTimeRangePickerFooter>
              <ResponsiveTimeRangePickerNow className="me-auto" />
              <ResponsiveTimeRangePickerClear />
              <ResponsiveTimeRangePickerCancel />
              <ResponsiveTimeRangePickerApply />
            </ResponsiveTimeRangePickerFooter>
          </ResponsiveTimeRangePickerContent>
        </ResponsiveTimeRangePicker>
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
        <ResponsiveTimeRangePicker
          responsive={THREE_WAY_RESPONSIVE}
          value={overnightRange}
          onValueChange={setOvernightRange}
          minuteStep={30}
          allowOvernight
          maxDurationSeconds={43200}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <ResponsiveTimeRangePickerTrigger bound="from" className="w-36">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <ResponsiveTimeRangePickerValue bound="from" placeholder="Start" />
          </ResponsiveTimeRangePickerTrigger>
          <ResponsiveTimeRangePickerTrigger bound="to" className="w-40">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <ResponsiveTimeRangePickerValue bound="to" placeholder="End" />
          </ResponsiveTimeRangePickerTrigger>
          <ResponsiveTimeRangePickerDuration />
          <ResponsiveTimeRangePickerContent align="start" className="lg:w-72">
            <ResponsiveTimeRangePickerHeader>
              <ResponsiveTimeRangePickerTitle>
                Overnight shift
              </ResponsiveTimeRangePickerTitle>
              <ResponsiveTimeRangePickerDescription>
                End times before Start automatically roll into the next day
                (+1d).
              </ResponsiveTimeRangePickerDescription>
            </ResponsiveTimeRangePickerHeader>
            <ResponsiveTimeRangePickerPresets
              layout="rail"
              aria-label="ResponsiveTimeRangePicker overnight presets"
            >
              <ResponsiveTimeRangePickerPreset value={OVERNIGHT_PRESET_22_02}>
                22:00 – 02:00 +1d
              </ResponsiveTimeRangePickerPreset>
              <ResponsiveTimeRangePickerPreset value={OVERNIGHT_PRESET_23_06}>
                23:00 – 06:00 +1d
              </ResponsiveTimeRangePickerPreset>
            </ResponsiveTimeRangePickerPresets>
            <ResponsiveTimeRangePickerTabs>
              <ResponsiveTimeRangePickerTabsList>
                <ResponsiveTimeRangePickerTab bound="from" />
                <ResponsiveTimeRangePickerTab bound="to" />
              </ResponsiveTimeRangePickerTabsList>
              <ResponsiveTimeRangePickerTabPanel bound="from">
                <ResponsiveTimeRangePickerList aria-label="ResponsiveTimeRangePicker overnight start times" />
              </ResponsiveTimeRangePickerTabPanel>
              <ResponsiveTimeRangePickerTabPanel bound="to">
                <ResponsiveTimeRangePickerList aria-label="ResponsiveTimeRangePicker overnight end times" />
              </ResponsiveTimeRangePickerTabPanel>
            </ResponsiveTimeRangePickerTabs>
            <ResponsiveTimeRangePickerFooter>
              <ResponsiveTimeRangePickerClear className="me-auto" />
              <ResponsiveTimeRangePickerCancel />
              <ResponsiveTimeRangePickerApply />
            </ResponsiveTimeRangePickerFooter>
          </ResponsiveTimeRangePickerContent>
        </ResponsiveTimeRangePicker>
      </div>
    </div>
  )
}

export function ResponsiveTimeRangePickerDemo() {
  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <MeetingWindowSection />
      <OvernightShiftSection />
    </div>
  )
}
