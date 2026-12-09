"use client"

import { useState } from "react"
import { ClockIcon } from "lucide-react"

import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeTimePicker,
  SysthemeTimePickerApply,
  SysthemeTimePickerCancel,
  SysthemeTimePickerClear,
  SysthemeTimePickerColumns,
  SysthemeTimePickerContent,
  SysthemeTimePickerDescription,
  SysthemeTimePickerFooter,
  SysthemeTimePickerHeader,
  SysthemeTimePickerList,
  SysthemeTimePickerNow,
  SysthemeTimePickerPreset,
  SysthemeTimePickerPresets,
  SysthemeTimePickerTitle,
  SysthemeTimePickerTrigger,
  SysthemeTimePickerValue,
} from "@/components/ui/systheme-time-picker"
import type { TimeValue } from "@systheme/time/format"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

const STAGED_ADAPTED_COMMIT_MODE = {
  drawer: "staged",
  sheet: "staged",
} as const

const DRAWER_WITH_SWIPE_HANDLE = {
  showSwipeHandle: true,
} as const

function StagedColumnsSection() {
  const [columnTime, setColumnTime] = useState<TimeValue>("09:30")

  return (
    <div className="flex min-w-0 flex-col gap-3">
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
        <SysthemeTimePicker
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={sheetSurface}
          commitMode={STAGED_ADAPTED_COMMIT_MODE}
          value={columnTime}
          onValueChange={setColumnTime}
          locale="en-US"
          hourCycle={12}
          minuteStep={5}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <SysthemeTimePickerTrigger className="w-48 max-w-full">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <SysthemeTimePickerValue placeholder="Pick a time" />
          </SysthemeTimePickerTrigger>
          <SysthemeTimePickerContent align="start">
            <SysthemeTimePickerHeader>
              <SysthemeTimePickerTitle>Check-in time</SysthemeTimePickerTitle>
              <SysthemeTimePickerDescription>
                Swipe columns freely; confirm staged edits on Drawer and Sheet.
              </SysthemeTimePickerDescription>
            </SysthemeTimePickerHeader>
            <SysthemeTimePickerPresets aria-label="SysthemeTimePicker quick times">
              <SysthemeTimePickerPreset value="09:00">
                9:00 AM
              </SysthemeTimePickerPreset>
              <SysthemeTimePickerPreset value="12:30">
                12:30 PM
              </SysthemeTimePickerPreset>
              <SysthemeTimePickerPreset value="16:00">
                4:00 PM
              </SysthemeTimePickerPreset>
            </SysthemeTimePickerPresets>
            <SysthemeTimePickerColumns />
            <SysthemeTimePickerFooter visibility="always">
              <SysthemeTimePickerNow className="me-auto" />
              <SysthemeTimePickerClear />
              <SysthemeTimePickerCancel />
              <SysthemeTimePickerApply />
            </SysthemeTimePickerFooter>
          </SysthemeTimePickerContent>
        </SysthemeTimePicker>
        <span className="text-xs text-muted-foreground tabular-nums">
          Canonical: {columnTime ?? "empty"}
        </span>
      </div>
    </div>
  )
}

function ImmediateListSection() {
  const [listTime, setListTime] = useState<TimeValue>("14:00")

  return (
    <div className="flex min-w-0 flex-col gap-3">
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
        <SysthemeTimePicker
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={sheetSurface}
          value={listTime}
          onValueChange={setListTime}
          locale="en-US"
          hourCycle={12}
          minuteStep={15}
          drawerProps={DRAWER_WITH_SWIPE_HANDLE}
        >
          <SysthemeTimePickerTrigger className="w-48 max-w-full">
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
            <SysthemeTimePickerValue placeholder="Select slot" />
          </SysthemeTimePickerTrigger>
          <SysthemeTimePickerContent align="start" className="lg:w-56">
            <SysthemeTimePickerHeader>
              <SysthemeTimePickerTitle>
                Appointment slot
              </SysthemeTimePickerTitle>
              <SysthemeTimePickerDescription>
                Tap any 15-minute slot to commit immediately.
              </SysthemeTimePickerDescription>
            </SysthemeTimePickerHeader>
            <SysthemeTimePickerList aria-label="SysthemeTimePicker 15-minute slots" />
          </SysthemeTimePickerContent>
        </SysthemeTimePicker>
        <span className="text-xs text-muted-foreground tabular-nums">
          Canonical: {listTime ?? "empty"}
        </span>
      </div>
    </div>
  )
}

function CommitOnDismissPicker() {
  const [time, setTime] = useState<TimeValue>("11:00")

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SysthemeTimePicker
        responsive={THREE_WAY_RESPONSIVE}
        sheetSurface={sheetSurface}
        commitMode="staged"
        dismissPolicy="commit"
        value={time}
        onValueChange={setTime}
        locale="en-US"
        hourCycle={24}
        minuteStep={15}
        drawerProps={DRAWER_WITH_SWIPE_HANDLE}
      >
        <SysthemeTimePickerTrigger className="w-44 max-w-full">
          <ClockIcon data-icon="inline-start" aria-hidden="true" />
          <SysthemeTimePickerValue placeholder="Commit on close" />
        </SysthemeTimePickerTrigger>
        <SysthemeTimePickerContent align="start" className="lg:w-56">
          <SysthemeTimePickerHeader>
            <SysthemeTimePickerTitle>Commit on dismiss</SysthemeTimePickerTitle>
            <SysthemeTimePickerDescription>
              Staged edits auto-commit when closing via Escape or outside click.
            </SysthemeTimePickerDescription>
          </SysthemeTimePickerHeader>
          <SysthemeTimePickerList aria-label="SysthemeTimePicker commit-on-dismiss slots" />
        </SysthemeTimePickerContent>
      </SysthemeTimePicker>
      <span className="text-xs text-muted-foreground tabular-nums">
        commit: {time ?? "empty"}
      </span>
    </div>
  )
}

function PreventDismissPicker() {
  const [time, setTime] = useState<TimeValue>("15:30")

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SysthemeTimePicker
        responsive={THREE_WAY_RESPONSIVE}
        sheetSurface={sheetSurface}
        commitMode="staged"
        dismissPolicy="prevent"
        value={time}
        onValueChange={setTime}
        locale="en-US"
        hourCycle={24}
        minuteStep={15}
        drawerProps={DRAWER_WITH_SWIPE_HANDLE}
      >
        <SysthemeTimePickerTrigger className="w-44 max-w-full">
          <ClockIcon data-icon="inline-start" aria-hidden="true" />
          <SysthemeTimePickerValue placeholder="Prevent dismiss" />
        </SysthemeTimePickerTrigger>
        <SysthemeTimePickerContent align="start">
          <SysthemeTimePickerHeader>
            <SysthemeTimePickerTitle>
              Prevent dirty dismiss
            </SysthemeTimePickerTitle>
            <SysthemeTimePickerDescription>
              Blocks Escape and backdrop close when dirty until Apply or Cancel.
            </SysthemeTimePickerDescription>
          </SysthemeTimePickerHeader>
          <SysthemeTimePickerColumns />
          <SysthemeTimePickerFooter visibility="always">
            <SysthemeTimePickerCancel className="ms-auto" />
            <SysthemeTimePickerApply />
          </SysthemeTimePickerFooter>
        </SysthemeTimePickerContent>
      </SysthemeTimePicker>
      <span className="text-xs text-muted-foreground tabular-nums">
        prevent: {time ?? "empty"}
      </span>
    </div>
  )
}

function DismissPoliciesSection() {
  return (
    <div className="flex min-w-0 flex-col gap-3 lg:col-span-2">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-medium text-foreground">
          Staged Dismiss Policies (commit / prevent)
        </h4>
        <p className="text-xs text-muted-foreground">
          Compare dismissPolicy=&quot;commit&quot; (auto-commits dirty drafts on
          outside click or Escape) against dismissPolicy=&quot;prevent&quot;
          (requires explicit Apply or Cancel).
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <CommitOnDismissPicker />
        <PreventDismissPicker />
      </div>
    </div>
  )
}

export function SysthemeTimePickerDemo() {
  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <StagedColumnsSection />
      <ImmediateListSection />
      <DismissPoliciesSection />
    </div>
  )
}
