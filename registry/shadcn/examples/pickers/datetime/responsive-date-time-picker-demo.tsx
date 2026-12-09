"use client"

import { useId, useState } from "react"
import { CalendarClockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDateTimePicker,
  ResponsiveDateTimePickerApply,
  ResponsiveDateTimePickerCalendar,
  ResponsiveDateTimePickerCancel,
  ResponsiveDateTimePickerClear,
  ResponsiveDateTimePickerContent,
  ResponsiveDateTimePickerDescription,
  ResponsiveDateTimePickerFooter,
  ResponsiveDateTimePickerHeader,
  ResponsiveDateTimePickerNow,
  ResponsiveDateTimePickerPreset,
  ResponsiveDateTimePickerPresets,
  ResponsiveDateTimePickerTab,
  ResponsiveDateTimePickerTabPanel,
  ResponsiveDateTimePickerTabs,
  ResponsiveDateTimePickerTabsList,
  ResponsiveDateTimePickerTimeColumns,
  ResponsiveDateTimePickerTimeInput,
  ResponsiveDateTimePickerTimeSlots,
  ResponsiveDateTimePickerTitle,
  ResponsiveDateTimePickerTrigger,
  ResponsiveDateTimePickerValue,
  useDateTimePicker,
  type DateTimePickerPresetResolveContext,
} from "@/components/ui/responsive-date-time-picker"
import { resolveWallDateTime } from "@shadcn-extended/time/dst"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

const DRAWER_WITH_SWIPE_HANDLE = {
  showSwipeHandle: true,
} as const

const DST_TOGGLE_SIZE_CLASS =
  "any-pointer-coarse:h-auto any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 data-[surface=drawer]:h-auto data-[surface=drawer]:min-h-11 data-[surface=drawer]:min-w-11 data-[surface=sheet]:h-auto data-[surface=sheet]:min-h-11 data-[surface=sheet]:min-w-11"

const DST_FALLBACK_INITIAL = new Date(
  resolveWallDateTime(
    { year: 2026, month: 11, day: 1, hour: 1, minute: 30, second: 0 },
    { timeZone: "America/New_York", disambiguation: "earlier" },
  ).epochMs ?? Date.UTC(2026, 10, 1, 5, 30, 0),
)

const WINDOW_MIN_UTC = new Date(Date.UTC(2026, 6, 14, 13, 0, 0)) // 2026-07-14 09:00 EDT
const WINDOW_INITIAL_UTC = new Date(Date.UTC(2026, 6, 15, 14, 0, 0)) // 2026-07-15 10:00 EDT
const WINDOW_MAX_UTC = new Date(Date.UTC(2026, 6, 18, 21, 0, 0)) // 2026-07-18 17:00 EDT
const WINDOW_MORNING_PRESET = new Date(Date.UTC(2026, 6, 15, 13, 30, 0)) // 2026-07-15 09:30 EDT

function resolveJul17Afternoon({
  timeZone,
}: DateTimePickerPresetResolveContext): Date | undefined {
  const resolved = resolveWallDateTime(
    {
      year: 2026,
      month: 7,
      day: 17,
      hour: 14,
      minute: 0,
      second: 0,
    },
    { timeZone },
  )
  return resolved.epochMs !== undefined ? new Date(resolved.epochMs) : undefined
}

function DstAmbiguityControls() {
  const { state, actions } = useDateTimePicker()
  const labelId = useId()

  if (
    state.dst.status !== "ambiguous" ||
    state.dst.ambiguousCandidates === undefined
  ) {
    return null
  }

  const [earlierDate, laterDate] = state.dst.ambiguousCandidates
  const currentMs = state.value?.getTime()
  const activeOccurrence =
    currentMs === earlierDate.getTime()
      ? "earlier"
      : currentMs === laterDate.getTime()
        ? "later"
        : undefined

  return (
    <div className="mx-3 mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/50 px-2.5 py-2 text-xs">
      <span id={labelId} className="font-medium text-foreground">
        DST fall-back occurrence
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        className="flex flex-wrap items-center gap-1.5"
      >
        <Button
          type="button"
          size="sm"
          variant={activeOccurrence === "earlier" ? "default" : "outline"}
          aria-pressed={activeOccurrence === "earlier"}
          data-surface={state.surface}
          className={DST_TOGGLE_SIZE_CLASS}
          onClick={() => {
            actions.setAmbiguousOccurrence("earlier")
          }}
        >
          Earlier (EDT)
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeOccurrence === "later" ? "default" : "outline"}
          aria-pressed={activeOccurrence === "later"}
          data-surface={state.surface}
          className={DST_TOGGLE_SIZE_CLASS}
          onClick={() => {
            actions.setAmbiguousOccurrence("later")
          }}
        >
          Later (EST)
        </Button>
      </div>
    </div>
  )
}

function DstTabsSection() {
  const [dstDateTime, setDstDateTime] = useState<Date | undefined>(
    DST_FALLBACK_INITIAL,
  )

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          3-Surface Tabs &amp; America/New_York DST
        </h4>
        <p className="text-xs text-muted-foreground">
          Adapts across Drawer, Sheet, and side-by-side Popover with
          STAGED_ADAPTED_COMMIT_DEFAULTS and fall-back DST disambiguation.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ResponsiveDateTimePicker
          responsive={THREE_WAY_RESPONSIVE}
          value={dstDateTime}
          onValueChange={setDstDateTime}
          timeZone="America/New_York"
          locale="en-US"
          hourCycle={12}
          minuteStep={15}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <ResponsiveDateTimePickerTrigger className="w-60 max-w-full">
            <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
            <ResponsiveDateTimePickerValue placeholder="Pick date & time" />
          </ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerContent align="start">
            <ResponsiveDateTimePickerHeader>
              <ResponsiveDateTimePickerTitle>
                Schedule deployment
              </ResponsiveDateTimePickerTitle>
              <ResponsiveDateTimePickerDescription>
                America/New_York with staged Drawer/Sheet commits and DST offset
                controls.
              </ResponsiveDateTimePickerDescription>
            </ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTabs layout="auto">
              <ResponsiveDateTimePickerTabsList>
                <ResponsiveDateTimePickerTab value="date">
                  Date
                </ResponsiveDateTimePickerTab>
                <ResponsiveDateTimePickerTab value="time">
                  Time
                </ResponsiveDateTimePickerTab>
              </ResponsiveDateTimePickerTabsList>
              <ResponsiveDateTimePickerTabPanel value="date">
                <ResponsiveDateTimePickerCalendar />
              </ResponsiveDateTimePickerTabPanel>
              <ResponsiveDateTimePickerTabPanel value="time">
                <ResponsiveDateTimePickerTimeColumns />
                <DstAmbiguityControls />
              </ResponsiveDateTimePickerTabPanel>
            </ResponsiveDateTimePickerTabs>
            <ResponsiveDateTimePickerFooter visibility="always">
              <ResponsiveDateTimePickerNow className="me-auto" />
              <ResponsiveDateTimePickerClear />
              <ResponsiveDateTimePickerCancel />
              <ResponsiveDateTimePickerApply />
            </ResponsiveDateTimePickerFooter>
          </ResponsiveDateTimePickerContent>
        </ResponsiveDateTimePicker>
        <span className="text-xs text-muted-foreground tabular-nums">
          UTC:{" "}
          {dstDateTime ? Date.prototype.toISOString.call(dstDateTime) : "empty"}
        </span>
      </div>
    </div>
  )
}

function BoundedWindowSection() {
  const [boundedDateTime, setBoundedDateTime] = useState<Date | undefined>(
    WINDOW_INITIAL_UTC,
  )

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          Bounded Scheduling Window (min/max)
        </h4>
        <p className="text-xs text-muted-foreground">
          Enforces minDateTime and maxDateTime across Calendar, TimeInput,
          TimeSlots, and quick presets with defaultTime and touch-safe
          auto-advance.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ResponsiveDateTimePicker
          responsive={THREE_WAY_RESPONSIVE}
          value={boundedDateTime}
          onValueChange={setBoundedDateTime}
          timeZone="America/New_York"
          minDateTime={WINDOW_MIN_UTC}
          maxDateTime={WINDOW_MAX_UTC}
          defaultTime="09:00"
          locale="en-US"
          hourCycle={12}
          minuteStep={30}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <ResponsiveDateTimePickerTrigger className="w-60 max-w-full">
            <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
            <ResponsiveDateTimePickerValue placeholder="Select window" />
          </ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerContent align="start">
            <ResponsiveDateTimePickerHeader>
              <ResponsiveDateTimePickerTitle>
                Maintenance window
              </ResponsiveDateTimePickerTitle>
              <ResponsiveDateTimePickerDescription>
                Restricted to Jul 14 9:00 AM – Jul 18 5:00 PM EDT.
              </ResponsiveDateTimePickerDescription>
            </ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerPresets aria-label="ResponsiveDateTimePicker quick windows">
              <ResponsiveDateTimePickerPreset value={WINDOW_MORNING_PRESET}>
                Jul 15 · 9:30 AM
              </ResponsiveDateTimePickerPreset>
              <ResponsiveDateTimePickerPreset
                resolveOnSelect={resolveJul17Afternoon}
              >
                Jul 17 · 2:00 PM
              </ResponsiveDateTimePickerPreset>
            </ResponsiveDateTimePickerPresets>
            <ResponsiveDateTimePickerTabs layout="auto">
              <ResponsiveDateTimePickerTabsList>
                <ResponsiveDateTimePickerTab value="date">
                  Date
                </ResponsiveDateTimePickerTab>
                <ResponsiveDateTimePickerTab value="time">
                  Time
                </ResponsiveDateTimePickerTab>
              </ResponsiveDateTimePickerTabsList>
              <ResponsiveDateTimePickerTabPanel value="date">
                <ResponsiveDateTimePickerCalendar />
              </ResponsiveDateTimePickerTabPanel>
              <ResponsiveDateTimePickerTabPanel value="time">
                <div className="px-3 pt-2">
                  <ResponsiveDateTimePickerTimeInput />
                </div>
                <ResponsiveDateTimePickerTimeSlots className="grid-cols-3" />
              </ResponsiveDateTimePickerTabPanel>
            </ResponsiveDateTimePickerTabs>
            <ResponsiveDateTimePickerFooter visibility="always">
              <ResponsiveDateTimePickerClear className="me-auto" />
              <ResponsiveDateTimePickerCancel />
              <ResponsiveDateTimePickerApply />
            </ResponsiveDateTimePickerFooter>
          </ResponsiveDateTimePickerContent>
        </ResponsiveDateTimePicker>
        <span className="text-xs text-muted-foreground tabular-nums">
          UTC:{" "}
          {boundedDateTime
            ? Date.prototype.toISOString.call(boundedDateTime)
            : "empty"}
        </span>
      </div>
    </div>
  )
}

export function ResponsiveDateTimePickerDemo() {
  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <DstTabsSection />
      <BoundedWindowSection />
    </div>
  )
}
