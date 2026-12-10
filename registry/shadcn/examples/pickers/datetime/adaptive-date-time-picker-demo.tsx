"use client"

import { useId, useState } from "react"
import { CalendarClockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveDateTimePicker,
  AdaptiveDateTimePickerApply,
  AdaptiveDateTimePickerCalendar,
  AdaptiveDateTimePickerCancel,
  AdaptiveDateTimePickerClear,
  AdaptiveDateTimePickerContent,
  AdaptiveDateTimePickerDescription,
  AdaptiveDateTimePickerFooter,
  AdaptiveDateTimePickerHeader,
  AdaptiveDateTimePickerNow,
  AdaptiveDateTimePickerPreset,
  AdaptiveDateTimePickerPresets,
  AdaptiveDateTimePickerTab,
  AdaptiveDateTimePickerTabPanel,
  AdaptiveDateTimePickerTabs,
  AdaptiveDateTimePickerTabsList,
  AdaptiveDateTimePickerTimeColumns,
  AdaptiveDateTimePickerTimeInput,
  AdaptiveDateTimePickerTimeSlots,
  AdaptiveDateTimePickerTitle,
  AdaptiveDateTimePickerTrigger,
  AdaptiveDateTimePickerValue,
  useDateTimePicker,
  type DateTimePickerPresetResolveContext,
} from "@/components/ui/adaptive-date-time-picker"
import { resolveWallDateTime } from "@systheme/time/dst"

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
        <AdaptiveDateTimePicker
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={sheetSurface}
          value={dstDateTime}
          onValueChange={setDstDateTime}
          timeZone="America/New_York"
          locale="en-US"
          hourCycle={12}
          minuteStep={15}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <AdaptiveDateTimePickerTrigger className="w-60 max-w-full">
            <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
            <AdaptiveDateTimePickerValue placeholder="Pick date & time" />
          </AdaptiveDateTimePickerTrigger>
          <AdaptiveDateTimePickerContent align="start">
            <AdaptiveDateTimePickerHeader>
              <AdaptiveDateTimePickerTitle>
                Schedule deployment
              </AdaptiveDateTimePickerTitle>
              <AdaptiveDateTimePickerDescription>
                America/New_York with staged Drawer/Sheet commits and DST offset
                controls.
              </AdaptiveDateTimePickerDescription>
            </AdaptiveDateTimePickerHeader>
            <AdaptiveDateTimePickerTabs layout="auto">
              <AdaptiveDateTimePickerTabsList>
                <AdaptiveDateTimePickerTab value="date">
                  Date
                </AdaptiveDateTimePickerTab>
                <AdaptiveDateTimePickerTab value="time">
                  Time
                </AdaptiveDateTimePickerTab>
              </AdaptiveDateTimePickerTabsList>
              <AdaptiveDateTimePickerTabPanel value="date">
                <AdaptiveDateTimePickerCalendar />
              </AdaptiveDateTimePickerTabPanel>
              <AdaptiveDateTimePickerTabPanel value="time">
                <AdaptiveDateTimePickerTimeColumns />
                <DstAmbiguityControls />
              </AdaptiveDateTimePickerTabPanel>
            </AdaptiveDateTimePickerTabs>
            <AdaptiveDateTimePickerFooter visibility="always">
              <AdaptiveDateTimePickerNow className="me-auto" />
              <AdaptiveDateTimePickerClear />
              <AdaptiveDateTimePickerCancel />
              <AdaptiveDateTimePickerApply />
            </AdaptiveDateTimePickerFooter>
          </AdaptiveDateTimePickerContent>
        </AdaptiveDateTimePicker>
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
        <AdaptiveDateTimePicker
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={sheetSurface}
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
          <AdaptiveDateTimePickerTrigger className="w-60 max-w-full">
            <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
            <AdaptiveDateTimePickerValue placeholder="Select window" />
          </AdaptiveDateTimePickerTrigger>
          <AdaptiveDateTimePickerContent align="start">
            <AdaptiveDateTimePickerHeader>
              <AdaptiveDateTimePickerTitle>
                Maintenance window
              </AdaptiveDateTimePickerTitle>
              <AdaptiveDateTimePickerDescription>
                Restricted to Jul 14 9:00 AM – Jul 18 5:00 PM EDT.
              </AdaptiveDateTimePickerDescription>
            </AdaptiveDateTimePickerHeader>
            <AdaptiveDateTimePickerPresets aria-label="AdaptiveDateTimePicker quick windows">
              <AdaptiveDateTimePickerPreset value={WINDOW_MORNING_PRESET}>
                Jul 15 · 9:30 AM
              </AdaptiveDateTimePickerPreset>
              <AdaptiveDateTimePickerPreset
                resolveOnSelect={resolveJul17Afternoon}
              >
                Jul 17 · 2:00 PM
              </AdaptiveDateTimePickerPreset>
            </AdaptiveDateTimePickerPresets>
            <AdaptiveDateTimePickerTabs layout="auto">
              <AdaptiveDateTimePickerTabsList>
                <AdaptiveDateTimePickerTab value="date">
                  Date
                </AdaptiveDateTimePickerTab>
                <AdaptiveDateTimePickerTab value="time">
                  Time
                </AdaptiveDateTimePickerTab>
              </AdaptiveDateTimePickerTabsList>
              <AdaptiveDateTimePickerTabPanel value="date">
                <AdaptiveDateTimePickerCalendar />
              </AdaptiveDateTimePickerTabPanel>
              <AdaptiveDateTimePickerTabPanel value="time">
                <div className="px-3 pt-2">
                  <AdaptiveDateTimePickerTimeInput />
                </div>
                <AdaptiveDateTimePickerTimeSlots className="grid-cols-3" />
              </AdaptiveDateTimePickerTabPanel>
            </AdaptiveDateTimePickerTabs>
            <AdaptiveDateTimePickerFooter visibility="always">
              <AdaptiveDateTimePickerClear className="me-auto" />
              <AdaptiveDateTimePickerCancel />
              <AdaptiveDateTimePickerApply />
            </AdaptiveDateTimePickerFooter>
          </AdaptiveDateTimePickerContent>
        </AdaptiveDateTimePicker>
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

export function AdaptiveDateTimePickerDemo() {
  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <DstTabsSection />
      <BoundedWindowSection />
    </div>
  )
}
