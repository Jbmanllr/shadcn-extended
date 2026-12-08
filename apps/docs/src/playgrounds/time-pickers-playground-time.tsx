"use client"

import { useState, type ReactNode } from "react"
import { Field as BaseField } from "@base-ui/react/field"
import { ClockIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
  ResponsiveTimePickerInput,
  ResponsiveTimePickerList,
  ResponsiveTimePickerNow,
  ResponsiveTimePickerPreset,
  ResponsiveTimePickerPresets,
  ResponsiveTimePickerReset,
  ResponsiveTimePickerSlots,
  ResponsiveTimePickerTitle,
  ResponsiveTimePickerTrigger,
  ResponsiveTimePickerValue,
  type ResponsiveTimePickerProps,
} from "@/components/ui/responsive-time-picker"
import {
  ResponsiveTimeRangePicker,
  ResponsiveTimeRangePickerApply,
  ResponsiveTimeRangePickerCancel,
  ResponsiveTimeRangePickerClear,
  ResponsiveTimeRangePickerColumns,
  ResponsiveTimeRangePickerContent,
  ResponsiveTimeRangePickerDescription,
  ResponsiveTimeRangePickerDuration,
  ResponsiveTimeRangePickerDurationPreset,
  ResponsiveTimeRangePickerFooter,
  ResponsiveTimeRangePickerHeader,
  ResponsiveTimeRangePickerInput,
  ResponsiveTimeRangePickerList,
  ResponsiveTimeRangePickerNow,
  ResponsiveTimeRangePickerPreset,
  ResponsiveTimeRangePickerPresets,
  ResponsiveTimeRangePickerReset,
  ResponsiveTimeRangePickerSlots,
  ResponsiveTimeRangePickerTab,
  ResponsiveTimeRangePickerTabPanel,
  ResponsiveTimeRangePickerTabs,
  ResponsiveTimeRangePickerTabsList,
  ResponsiveTimeRangePickerTitle,
  ResponsiveTimeRangePickerTrigger,
  ResponsiveTimeRangePickerValue,
  type TimeRangeDurationPolicy,
} from "@/components/ui/responsive-time-range-picker"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerClear,
  TimePickerColumns,
  TimePickerContent,
  TimePickerDescription,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerInput,
  TimePickerList,
  TimePickerNow,
  TimePickerPanel,
  TimePickerPreset,
  TimePickerPresets,
  TimePickerReset,
  TimePickerSlots,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
  useTimePicker,
  type TimeSlotDisabledBehavior,
} from "@/components/ui/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerClear,
  TimeRangePickerColumns,
  TimeRangePickerContent,
  TimeRangePickerDescription,
  TimeRangePickerDuration,
  TimeRangePickerDurationPreset,
  TimeRangePickerFooter,
  TimeRangePickerHeader,
  TimeRangePickerInput,
  TimeRangePickerList,
  TimeRangePickerNow,
  TimeRangePickerPanel,
  TimeRangePickerPreset,
  TimeRangePickerPresets,
  TimeRangePickerReset,
  TimeRangePickerSlots,
  TimeRangePickerTab,
  TimeRangePickerTabPanel,
  TimeRangePickerTabs,
  TimeRangePickerTabsList,
  TimeRangePickerTitle,
  TimeRangePickerTrigger,
  TimeRangePickerValue,
  useTimeRangePicker,
} from "@/components/ui/time-range-picker"
import {
  formatDisplayTime,
  type TimeGranularity,
  type TimeHourCycle,
  type TimeValue,
} from "@shadcn-extended/time/format"
import type { TimeDisabledPredicate } from "@shadcn-extended/time/grid"
import type { CompleteTimeRange } from "@shadcn-extended/time/range"

import { OptionGroup, type OptionGroupItem } from "./option-group"

type TimeFamily =
  "time" | "responsive-time" | "time-range" | "responsive-time-range"
type SelectionCommitInput = NonNullable<ResponsiveTimePickerProps["commitMode"]>
type StagedDismissPolicy = NonNullable<
  ResponsiveTimePickerProps["dismissPolicy"]
>

type TimeViewChoice = "columns" | "slots" | "list" | "input"
type StepChoice = "1" | "5" | "15" | "30"
type HourStepChoice = "1" | "2" | "3"
type HourCycleChoice = "12" | "24"
type CommitModeChoice = "default" | "immediate" | "staged" | "staged-adapted"
type OvernightChoice = "off" | "on"
type DisabledPresetChoice = "off" | "lunch"
type DurationBoundsChoice = "none" | "30m-2h" | "1h-3h"
type FieldModeChoice = "off" | "valid" | "invalid" | "disabled"

const FAMILY_OPTIONS: readonly OptionGroupItem<TimeFamily>[] = [
  { value: "responsive-time", label: "ResponsiveTimePicker" },
  { value: "time", label: "TimePicker" },
  { value: "responsive-time-range", label: "ResponsiveTimeRangePicker" },
  { value: "time-range", label: "TimeRangePicker" },
]

const VIEW_OPTIONS: readonly OptionGroupItem<TimeViewChoice>[] = [
  { value: "columns", label: "Columns" },
  { value: "slots", label: "Slots" },
  { value: "list", label: "List" },
  { value: "input", label: "Input" },
]

const GRANULARITY_OPTIONS: readonly OptionGroupItem<TimeGranularity>[] = [
  { value: "hour", label: "hour" },
  { value: "minute", label: "minute" },
  { value: "second", label: "second" },
]

const HOUR_CYCLE_OPTIONS: readonly OptionGroupItem<HourCycleChoice>[] = [
  { value: "12", label: "12h" },
  { value: "24", label: "24h" },
]

const STEP_OPTIONS: readonly OptionGroupItem<StepChoice>[] = [
  { value: "1", label: "1 min" },
  { value: "5", label: "5 min" },
  { value: "15", label: "15 min" },
  { value: "30", label: "30 min" },
]

const HOUR_STEP_OPTIONS: readonly OptionGroupItem<HourStepChoice>[] = [
  { value: "1", label: "1h" },
  { value: "2", label: "2h" },
  { value: "3", label: "3h" },
]

const DISABLED_PRESET_OPTIONS: readonly OptionGroupItem<DisabledPresetChoice>[] =
  [
    { value: "off", label: "None" },
    { value: "lunch", label: "Block 12:00–13:00" },
  ]

const DISABLED_BEHAVIOR_OPTIONS: readonly OptionGroupItem<TimeSlotDisabledBehavior>[] =
  [
    { value: "disable", label: "disable" },
    { value: "focusable", label: "focusable" },
    { value: "hide", label: "hide" },
  ]

const DURATION_BOUNDS_OPTIONS: readonly OptionGroupItem<DurationBoundsChoice>[] =
  [
    { value: "none", label: "Unbounded" },
    { value: "30m-2h", label: "30m – 2h" },
    { value: "1h-3h", label: "1h – 3h" },
  ]

const DISMISS_POLICY_OPTIONS: readonly OptionGroupItem<StagedDismissPolicy>[] =
  [
    { value: "discard", label: "discard" },
    { value: "commit", label: "commit" },
    { value: "prevent", label: "prevent" },
  ]

const FIELD_MODE_OPTIONS: readonly OptionGroupItem<FieldModeChoice>[] = [
  { value: "off", label: "Standalone" },
  { value: "valid", label: "Field.Root" },
  { value: "invalid", label: "Field.Root (invalid)" },
  { value: "disabled", label: "Field.Root (disabled)" },
]

const COMMIT_MODE_OPTIONS: readonly OptionGroupItem<CommitModeChoice>[] = [
  { value: "default", label: "Default" },
  { value: "immediate", label: "Immediate" },
  { value: "staged", label: "Staged" },
  { value: "staged-adapted", label: "Staged mobile" },
]

const STICKY_DURATION_OPTIONS: readonly OptionGroupItem<TimeRangeDurationPolicy>[] =
  [
    { value: "free", label: "Free" },
    { value: "preserve", label: "Preserve (Sticky)" },
  ]

const OVERNIGHT_OPTIONS: readonly OptionGroupItem<OvernightChoice>[] = [
  { value: "off", label: "Daytime" },
  { value: "on", label: "Allow overnight (+1d)" },
]

const RESPONSIVE_MAP = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

const DRAWER_PROPS = { showSwipeHandle: true } as const

const DEFAULT_RANGE_RESET: CompleteTimeRange = { from: "09:00", to: "10:30" }

const OVERNIGHT_PRESET_VALUE: CompleteTimeRange = { from: "22:00", to: "02:00" }

const STAGED_ADAPTED_COMMIT_MODE: SelectionCommitInput = {
  drawer: "staged",
  sheet: "staged",
}

const SINGLE_TIME_PRESETS = ["08:00", "12:30", "17:45"] as const

const disableLunchHour: TimeDisabledPredicate = (parts) => parts.hour === 12

function resolveHourStepNumber(step: HourStepChoice): number {
  switch (step) {
    case "1":
      return 1
    case "2":
      return 2
    case "3":
      return 3
  }
}

function resolveDurationBounds(choice: DurationBoundsChoice): {
  readonly minDurationSeconds: number | undefined
  readonly maxDurationSeconds: number | undefined
} {
  switch (choice) {
    case "none":
      return {
        minDurationSeconds: undefined,
        maxDurationSeconds: undefined,
      }
    case "30m-2h":
      return {
        minDurationSeconds: 1800,
        maxDurationSeconds: 7200,
      }
    case "1h-3h":
      return {
        minDurationSeconds: 3600,
        maxDurationSeconds: 10800,
      }
  }
}

function resolveStepNumber(step: StepChoice): number {
  switch (step) {
    case "1":
      return 1
    case "5":
      return 5
    case "15":
      return 15
    case "30":
      return 30
  }
}

function resolveHourCycle(choice: HourCycleChoice): TimeHourCycle {
  return choice === "12" ? 12 : 24
}

function resolveCommitMode(
  choice: CommitModeChoice,
): SelectionCommitInput | undefined {
  switch (choice) {
    case "default":
      return undefined
    case "immediate":
      return "immediate"
    case "staged":
      return "staged"
    case "staged-adapted":
      return STAGED_ADAPTED_COMMIT_MODE
  }
}

function TimeStateReadout() {
  const { state, meta } = useTimePicker()
  return (
    <div
      data-testid="time-playground-live-state"
      className="flex min-h-6 flex-wrap items-center gap-2 text-xs text-muted-foreground"
    >
      <Badge variant="outline">Surface: {state.surface}</Badge>
      <Badge variant="outline">Mode: {state.mode}</Badge>
      <Badge variant="outline">Granularity: {meta.granularity}</Badge>
      <Badge variant="secondary" className="min-w-36 justify-center">
        <span className="tabular-nums">
          Committed: {state.committedValue ?? "null"}
        </span>
      </Badge>
      <Badge variant="secondary" className="min-w-28 justify-center">
        <span className="tabular-nums">Draft: {state.value ?? "null"}</span>
      </Badge>
    </div>
  )
}

function TimeRangeStateReadout() {
  const { state } = useTimeRangePicker()
  return (
    <div
      data-testid="time-range-playground-live-state"
      className="flex min-h-6 flex-wrap items-center gap-2 text-xs text-muted-foreground"
    >
      <Badge variant="outline">Surface: {state.surface}</Badge>
      <Badge variant="outline">Mode: {state.mode}</Badge>
      <Badge variant="outline" className="min-w-20 justify-center">
        Bound: {state.activeBound}
      </Badge>
      <Badge variant="secondary" className="min-w-48 justify-center">
        <span className="tabular-nums">
          Committed:{" "}
          {state.committedValue !== null
            ? `${state.committedValue.from} – ${state.committedValue.to}`
            : "null"}
        </span>
      </Badge>
      <Badge variant="secondary" className="min-w-28 justify-center">
        {state.isPartial
          ? "Partial"
          : state.isOvernight
            ? "Overnight (+1d)"
            : "Complete"}
      </Badge>
    </div>
  )
}

export interface TimeWorkbenchSectionProps {
  readonly oskInsetPx: number
}

export function TimeWorkbenchSection({
  oskInsetPx,
}: TimeWorkbenchSectionProps) {
  const [family, setFamily] = useState<TimeFamily>("responsive-time")
  const [view, setView] = useState<TimeViewChoice>("columns")
  const [granularity, setGranularity] = useState<TimeGranularity>("minute")
  const [hourCycleChoice, setHourCycleChoice] = useState<HourCycleChoice>("12")
  const [stepChoice, setStepChoice] = useState<StepChoice>("15")
  const [hourStepChoice, setHourStepChoice] = useState<HourStepChoice>("1")
  const [disabledPreset, setDisabledPreset] =
    useState<DisabledPresetChoice>("off")
  const [disabledBehavior, setDisabledBehavior] =
    useState<TimeSlotDisabledBehavior>("disable")
  const [durationBoundsChoice, setDurationBoundsChoice] =
    useState<DurationBoundsChoice>("none")
  const [commitChoice, setCommitChoice] =
    useState<CommitModeChoice>("staged-adapted")
  const [dismissPolicy, setDismissPolicy] =
    useState<StagedDismissPolicy>("discard")
  const [durationPolicy, setDurationPolicy] =
    useState<TimeRangeDurationPolicy>("preserve")
  const [overnightChoice, setOvernightChoice] = useState<OvernightChoice>("off")
  const [fieldMode, setFieldMode] = useState<FieldModeChoice>("off")
  const [submittedFormOutput, setSubmittedFormOutput] =
    useState<string>("Not submitted")

  const [singleTime, setSingleTime] = useState<TimeValue>("09:30")
  const [rangeTime, setRangeTime] = useState<CompleteTimeRange | null>({
    from: "09:00",
    to: "10:30",
  })

  const minuteStep = resolveStepNumber(stepChoice)
  const hourStep = resolveHourStepNumber(hourStepChoice)
  const secondStep = granularity === "second" ? 15 : 1
  const hourCycle = resolveHourCycle(hourCycleChoice)
  const commitMode = resolveCommitMode(commitChoice)
  const allowOvernight = overnightChoice === "on"
  const isTimeDisabled =
    disabledPreset === "lunch" ? disableLunchHour : undefined
  const listDisabledBehavior = disabledBehavior === "hide" ? "hide" : "disable"
  const { minDurationSeconds, maxDurationSeconds } =
    resolveDurationBounds(durationBoundsChoice)
  const isRangeFamily =
    family === "time-range" || family === "responsive-time-range"
  const supportsDisabledBehavior =
    view === "slots" || view === "list" || family === "time-range"
  const isFieldModeActive = fieldMode !== "off"
  const locale = hourCycle === 12 ? "en-US" : undefined
  const formatPresetTime = (timeValue: string) =>
    formatDisplayTime(timeValue, {
      granularity: "minute",
      hourCycle,
      locale,
    })
  const overnightPresetLabel = `${formatPresetTime(OVERNIGHT_PRESET_VALUE.from)}–${formatPresetTime(OVERNIGHT_PRESET_VALUE.to)} (+1d)`

  const renderSingleView = (responsive: boolean) => {
    if (responsive) {
      if (view === "columns") {
        return <ResponsiveTimePickerColumns />
      }
      if (view === "slots") {
        return (
          <ResponsiveTimePickerSlots
            disabledBehavior={disabledBehavior}
            className="grid-cols-3 sm:grid-cols-4"
          />
        )
      }
      if (view === "list") {
        return (
          <ResponsiveTimePickerList
            disabledBehavior={listDisabledBehavior}
            aria-label="Time Pickers Playground ResponsiveTimePicker list"
          />
        )
      }
      return (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-2">
          <ResponsiveTimePickerInput aria-label="Time Pickers Playground overlay time input" />
          <ResponsiveTimePickerColumns className="flex-none" />
        </div>
      )
    }

    if (view === "columns") {
      return <TimePickerColumns />
    }
    if (view === "slots") {
      return (
        <TimePickerSlots
          disabledBehavior={disabledBehavior}
          className="grid-cols-3 sm:grid-cols-4"
        />
      )
    }
    if (view === "list") {
      return (
        <TimePickerList
          disabledBehavior={listDisabledBehavior}
          aria-label="Time Pickers Playground TimePicker list"
        />
      )
    }
    return (
      <div className="flex flex-col gap-3 px-3 py-2">
        <TimePickerInput aria-label="Time Pickers Playground popover time input" />
        <TimePickerColumns />
      </div>
    )
  }

  const renderRangeView = (responsive: boolean, bound: "from" | "to") => {
    if (responsive) {
      if (view === "columns") {
        return <ResponsiveTimeRangePickerColumns bound={bound} />
      }
      if (view === "slots") {
        return (
          <ResponsiveTimeRangePickerSlots
            bound={bound}
            disabledBehavior={disabledBehavior}
            className="grid-cols-3 sm:grid-cols-4"
          />
        )
      }
      if (view === "list") {
        return (
          <ResponsiveTimeRangePickerList
            bound={bound}
            disabledBehavior={listDisabledBehavior}
            aria-label={
              bound === "from"
                ? "Time Pickers Playground responsive range start list"
                : "Time Pickers Playground responsive range end list"
            }
          />
        )
      }
      return (
        <div className="flex flex-col gap-3 px-3 py-2">
          <ResponsiveTimeRangePickerInput
            bound={bound}
            aria-label={
              bound === "from"
                ? "Time Pickers Playground responsive range start input"
                : "Time Pickers Playground responsive range end input"
            }
          />
          <ResponsiveTimeRangePickerColumns bound={bound} />
        </div>
      )
    }

    if (view === "columns") {
      return <TimeRangePickerColumns bound={bound} />
    }
    if (view === "slots") {
      return (
        <TimeRangePickerSlots
          bound={bound}
          disabledBehavior={disabledBehavior}
          className="grid-cols-3 sm:grid-cols-4"
        />
      )
    }
    if (view === "list") {
      return (
        <TimeRangePickerList
          bound={bound}
          disabledBehavior={listDisabledBehavior}
          aria-label={
            bound === "from"
              ? "Time Pickers Playground range start list"
              : "Time Pickers Playground range end list"
          }
        />
      )
    }
    return (
      <div className="flex flex-col gap-3 px-3 py-2">
        <TimeRangePickerInput
          bound={bound}
          aria-label={
            bound === "from"
              ? "Time Pickers Playground range start input"
              : "Time Pickers Playground range end input"
          }
        />
        <TimeRangePickerColumns bound={bound} />
      </div>
    )
  }

  return (
    <section
      aria-label="Time Pickers Playground — Time and TimeRange workbench"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          Time &amp; TimeRange Workbench
        </h2>
        <p className="text-xs text-muted-foreground">
          Exercise all four Wall Time picker families, Time Views, Time
          Granularity, Hour Cycle, 1-minute step density (288/1440), Selection
          Commit policies, Sticky Duration, Overnight Window (+1d), and
          VirtualKeyboardProvider Drawer clearance.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h3>Time Picker Controls</h3>
          </CardTitle>
          <CardDescription>
            Adjust live parameters and open the overlay or test the inline Panel
            below. Simulated OSK inset: {oskInsetPx}px.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Picker family
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground picker family"
                  value={family}
                  options={FAMILY_OPTIONS}
                  wrap
                  onValueChange={setFamily}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Time View
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground time view"
                  value={view}
                  options={VIEW_OPTIONS}
                  onValueChange={setView}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Time Granularity
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground time granularity"
                  value={granularity}
                  options={GRANULARITY_OPTIONS}
                  onValueChange={setGranularity}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Hour Cycle
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground hour cycle"
                  value={hourCycleChoice}
                  options={HOUR_CYCLE_OPTIONS}
                  onValueChange={setHourCycleChoice}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Step
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground minute step"
                  value={stepChoice}
                  options={STEP_OPTIONS}
                  onValueChange={setStepChoice}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  hourStep
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground hour step"
                  value={hourStepChoice}
                  options={HOUR_STEP_OPTIONS}
                  onValueChange={setHourStepChoice}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  isTimeDisabled
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground isTimeDisabled"
                  value={disabledPreset}
                  options={DISABLED_PRESET_OPTIONS}
                  onValueChange={setDisabledPreset}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  disabledBehavior
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground disabledBehavior"
                  value={disabledBehavior}
                  options={DISABLED_BEHAVIOR_OPTIONS}
                  disabled={!supportsDisabledBehavior}
                  onValueChange={setDisabledBehavior}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Selection Commit
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground commit mode"
                  value={commitChoice}
                  options={COMMIT_MODE_OPTIONS}
                  wrap
                  onValueChange={setCommitChoice}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  dismissPolicy
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground dismissPolicy"
                  value={dismissPolicy}
                  options={DISMISS_POLICY_OPTIONS}
                  onValueChange={setDismissPolicy}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Sticky Duration
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground sticky duration"
                  value={durationPolicy}
                  options={STICKY_DURATION_OPTIONS}
                  disabled={!isRangeFamily}
                  onValueChange={setDurationPolicy}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  allowOvernight
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground allow overnight"
                  value={overnightChoice}
                  options={OVERNIGHT_OPTIONS}
                  disabled={!isRangeFamily}
                  onValueChange={setOvernightChoice}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Duration bounds
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground duration bounds"
                  value={durationBoundsChoice}
                  options={DURATION_BOUNDS_OPTIONS}
                  disabled={!isRangeFamily}
                  onValueChange={setDurationBoundsChoice}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Base UI Field.Root
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground Field.Root mode"
                  value={fieldMode}
                  options={FIELD_MODE_OPTIONS}
                  wrap
                  onValueChange={setFieldMode}
                />
              </div>
            </div>

            <div
              data-testid="time-playground-stage"
              className="flex flex-col gap-4 rounded-lg border border-border bg-muted/20 p-4"
            >
              {(() => {
                const wrapFieldRoot = (pickerNode: ReactNode) => {
                  if (!isFieldModeActive) {
                    return pickerNode
                  }
                  return (
                    <BaseField.Root
                      name="playgroundTime"
                      invalid={fieldMode === "invalid"}
                      disabled={fieldMode === "disabled"}
                      className="relative flex flex-col gap-2"
                    >
                      <BaseField.Label className="text-xs font-medium text-foreground">
                        Scheduled time (Base UI Field.Root)
                      </BaseField.Label>
                      {pickerNode}
                      <BaseField.Description className="text-xs text-muted-foreground">
                        Committed values serialize via Base UI Field.Root
                        propagation.
                      </BaseField.Description>
                    </BaseField.Root>
                  )
                }

                const stageContent = (
                  <>
                    {family === "responsive-time"
                      ? wrapFieldRoot(
                          <ResponsiveTimePicker
                            responsive={RESPONSIVE_MAP}
                            value={singleTime}
                            onValueChange={setSingleTime}
                            resetValue="09:30"
                            granularity={granularity}
                            hourCycle={hourCycle}
                            locale={locale}
                            hourStep={hourStep}
                            minuteStep={minuteStep}
                            secondStep={secondStep}
                            isTimeDisabled={isTimeDisabled}
                            commitMode={commitMode}
                            dismissPolicy={dismissPolicy}
                            drawerProps={DRAWER_PROPS}
                          >
                            <div className="flex flex-col gap-3">
                              <div className="flex flex-wrap items-center gap-3">
                                {view === "input" ? (
                                  <ResponsiveTimePickerInput
                                    containerClassName="w-56"
                                    aria-label="Time Pickers Playground external ResponsiveTimePicker input"
                                  />
                                ) : (
                                  <ResponsiveTimePickerTrigger className="w-56">
                                    <ClockIcon
                                      data-icon="inline-start"
                                      aria-hidden="true"
                                    />
                                    <ResponsiveTimePickerValue placeholder="Pick a time" />
                                  </ResponsiveTimePickerTrigger>
                                )}
                              </div>
                              <TimeStateReadout />
                            </div>
                            <ResponsiveTimePickerContent align="start">
                              <ResponsiveTimePickerHeader>
                                <ResponsiveTimePickerTitle>
                                  ResponsiveTimePicker Playground
                                </ResponsiveTimePickerTitle>
                                <ResponsiveTimePickerDescription className="max-w-72">
                                  3-Surface Drawer / Sheet / Popover with swipe
                                  protection and VirtualKeyboardProvider
                                  clearance.
                                </ResponsiveTimePickerDescription>
                              </ResponsiveTimePickerHeader>
                              <ResponsiveTimePickerPresets aria-label="Time Pickers Playground ResponsiveTimePicker presets">
                                {SINGLE_TIME_PRESETS.map((preset) => (
                                  <ResponsiveTimePickerPreset
                                    key={preset}
                                    value={preset}
                                  >
                                    {formatPresetTime(preset)}
                                  </ResponsiveTimePickerPreset>
                                ))}
                              </ResponsiveTimePickerPresets>
                              {renderSingleView(true)}
                              <ResponsiveTimePickerFooter visibility="always">
                                <ResponsiveTimePickerNow className="me-auto" />
                                <ResponsiveTimePickerClear />
                                <ResponsiveTimePickerReset />
                                <ResponsiveTimePickerCancel />
                                <ResponsiveTimePickerApply />
                              </ResponsiveTimePickerFooter>
                            </ResponsiveTimePickerContent>
                          </ResponsiveTimePicker>,
                        )
                      : null}

                    {family === "time" ? (
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {wrapFieldRoot(
                          <TimePicker
                            value={singleTime}
                            onValueChange={setSingleTime}
                            resetValue="09:30"
                            granularity={granularity}
                            hourCycle={hourCycle}
                            locale={locale}
                            hourStep={hourStep}
                            minuteStep={minuteStep}
                            secondStep={secondStep}
                            isTimeDisabled={isTimeDisabled}
                            commitMode={
                              typeof commitMode === "string"
                                ? commitMode
                                : commitMode?.native
                            }
                            dismissPolicy={dismissPolicy}
                          >
                            <div className="flex flex-col gap-3">
                              <div className="flex flex-wrap items-center gap-3">
                                {view === "input" ? (
                                  <TimePickerInput
                                    containerClassName="w-56"
                                    aria-label="Time Pickers Playground external TimePicker input"
                                  />
                                ) : (
                                  <TimePickerTrigger className="w-56">
                                    <ClockIcon
                                      data-icon="inline-start"
                                      aria-hidden="true"
                                    />
                                    <TimePickerValue placeholder="Pick a time" />
                                  </TimePickerTrigger>
                                )}
                                <TimeStateReadout />
                              </div>
                            </div>
                            <TimePickerContent align="start">
                              <TimePickerHeader>
                                <TimePickerTitle>
                                  TimePicker Popover
                                </TimePickerTitle>
                                <TimePickerDescription className="max-w-72">
                                  Constant-Surface Popover with Selection Commit
                                  and four Time Views.
                                </TimePickerDescription>
                              </TimePickerHeader>
                              <TimePickerPresets aria-label="Time Pickers Playground TimePicker presets">
                                {SINGLE_TIME_PRESETS.map((preset) => (
                                  <TimePickerPreset key={preset} value={preset}>
                                    {formatPresetTime(preset)}
                                  </TimePickerPreset>
                                ))}
                              </TimePickerPresets>
                              {renderSingleView(false)}
                              <TimePickerFooter visibility="always">
                                <TimePickerNow className="me-auto" />
                                <TimePickerClear />
                                <TimePickerReset />
                                <TimePickerCancel />
                                <TimePickerApply />
                              </TimePickerFooter>
                            </TimePickerContent>
                          </TimePicker>,
                        )}

                        <TimePicker
                          value={singleTime}
                          onValueChange={setSingleTime}
                          granularity={granularity}
                          hourCycle={hourCycle}
                          locale={locale}
                          hourStep={hourStep}
                          minuteStep={minuteStep}
                          secondStep={secondStep}
                          isTimeDisabled={isTimeDisabled}
                        >
                          <TimePickerPanel className="max-w-sm">
                            <TimePickerHeader>
                              <TimePickerTitle render={<h4 />}>
                                Inline TimePickerPanel
                              </TimePickerTitle>
                              <TimePickerDescription>
                                Embedded role=&quot;group&quot; panel synced
                                with the selected value.
                              </TimePickerDescription>
                            </TimePickerHeader>
                            {renderSingleView(false)}
                          </TimePickerPanel>
                        </TimePicker>
                      </div>
                    ) : null}

                    {family === "responsive-time-range"
                      ? wrapFieldRoot(
                          <ResponsiveTimeRangePicker
                            responsive={RESPONSIVE_MAP}
                            value={rangeTime}
                            onValueChange={setRangeTime}
                            resetValue={DEFAULT_RANGE_RESET}
                            granularity={granularity}
                            hourCycle={hourCycle}
                            locale={locale}
                            hourStep={hourStep}
                            minuteStep={minuteStep}
                            secondStep={secondStep}
                            isTimeDisabled={isTimeDisabled}
                            commitMode={commitMode}
                            dismissPolicy={dismissPolicy}
                            durationPolicy={durationPolicy}
                            allowOvernight={allowOvernight}
                            minDurationSeconds={minDurationSeconds}
                            maxDurationSeconds={maxDurationSeconds}
                            startName={
                              isFieldModeActive
                                ? "playgroundTimeStart"
                                : undefined
                            }
                            endName={
                              isFieldModeActive
                                ? "playgroundTimeEnd"
                                : undefined
                            }
                            drawerProps={DRAWER_PROPS}
                          >
                            <div className="flex flex-col gap-3">
                              <div className="flex flex-wrap items-center gap-3">
                                <ResponsiveTimeRangePickerTrigger className="w-64">
                                  <ClockIcon
                                    data-icon="inline-start"
                                    aria-hidden="true"
                                  />
                                  <ResponsiveTimeRangePickerValue placeholder="Pick time range" />
                                </ResponsiveTimeRangePickerTrigger>
                                <ResponsiveTimeRangePickerDuration
                                  placeholder="—"
                                  className="inline-flex min-w-16 items-center"
                                />
                              </div>
                              <TimeRangeStateReadout />
                            </div>
                            <ResponsiveTimeRangePickerContent align="start">
                              <ResponsiveTimeRangePickerHeader>
                                <ResponsiveTimeRangePickerTitle>
                                  ResponsiveTimeRangePicker Playground
                                </ResponsiveTimeRangePickerTitle>
                                <ResponsiveTimeRangePickerDescription className="max-w-72">
                                  3-Surface range picker with PickerTabs, Sticky
                                  Duration, and optional overnight (+1d) spans.
                                </ResponsiveTimeRangePickerDescription>
                              </ResponsiveTimeRangePickerHeader>
                              <ResponsiveTimeRangePickerPresets
                                layout="rail"
                                aria-label="Time Pickers Playground responsive range presets"
                              >
                                <ResponsiveTimeRangePickerDurationPreset
                                  durationSeconds={1800}
                                >
                                  30 min
                                </ResponsiveTimeRangePickerDurationPreset>
                                <ResponsiveTimeRangePickerDurationPreset
                                  durationSeconds={3600}
                                >
                                  1 h
                                </ResponsiveTimeRangePickerDurationPreset>
                                <ResponsiveTimeRangePickerPreset
                                  value={OVERNIGHT_PRESET_VALUE}
                                >
                                  {overnightPresetLabel}
                                </ResponsiveTimeRangePickerPreset>
                              </ResponsiveTimeRangePickerPresets>
                              <ResponsiveTimeRangePickerTabs>
                                <ResponsiveTimeRangePickerTabsList>
                                  <ResponsiveTimeRangePickerTab bound="from" />
                                  <ResponsiveTimeRangePickerTab bound="to" />
                                </ResponsiveTimeRangePickerTabsList>
                                <ResponsiveTimeRangePickerTabPanel bound="from">
                                  {renderRangeView(true, "from")}
                                </ResponsiveTimeRangePickerTabPanel>
                                <ResponsiveTimeRangePickerTabPanel bound="to">
                                  {renderRangeView(true, "to")}
                                </ResponsiveTimeRangePickerTabPanel>
                              </ResponsiveTimeRangePickerTabs>
                              <ResponsiveTimeRangePickerFooter visibility="always">
                                <ResponsiveTimeRangePickerNow className="me-auto" />
                                <ResponsiveTimeRangePickerClear />
                                <ResponsiveTimeRangePickerReset />
                                <ResponsiveTimeRangePickerCancel />
                                <ResponsiveTimeRangePickerApply />
                              </ResponsiveTimeRangePickerFooter>
                            </ResponsiveTimeRangePickerContent>
                          </ResponsiveTimeRangePicker>,
                        )
                      : null}

                    {family === "time-range" ? (
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {wrapFieldRoot(
                          <TimeRangePicker
                            value={rangeTime}
                            onValueChange={setRangeTime}
                            resetValue={DEFAULT_RANGE_RESET}
                            granularity={granularity}
                            hourCycle={hourCycle}
                            locale={locale}
                            hourStep={hourStep}
                            minuteStep={minuteStep}
                            secondStep={secondStep}
                            isTimeDisabled={isTimeDisabled}
                            commitMode={
                              typeof commitMode === "string"
                                ? commitMode
                                : commitMode?.native
                            }
                            dismissPolicy={dismissPolicy}
                            durationPolicy={durationPolicy}
                            allowOvernight={allowOvernight}
                            minDurationSeconds={minDurationSeconds}
                            maxDurationSeconds={maxDurationSeconds}
                            startName={
                              isFieldModeActive
                                ? "playgroundTimeStart"
                                : undefined
                            }
                            endName={
                              isFieldModeActive
                                ? "playgroundTimeEnd"
                                : undefined
                            }
                          >
                            <div className="flex flex-col gap-3">
                              <div className="flex flex-wrap items-center gap-2">
                                {view === "input" ? (
                                  <>
                                    <TimeRangePickerInput
                                      bound="from"
                                      className="w-36"
                                      aria-label="Time Pickers Playground external start time"
                                    />
                                    <TimeRangePickerInput
                                      bound="to"
                                      className="w-36"
                                      aria-label="Time Pickers Playground external end time"
                                    />
                                  </>
                                ) : (
                                  <TimeRangePickerTrigger className="w-64">
                                    <ClockIcon
                                      data-icon="inline-start"
                                      aria-hidden="true"
                                    />
                                    <TimeRangePickerValue placeholder="Pick time range" />
                                  </TimeRangePickerTrigger>
                                )}
                                <TimeRangePickerDuration
                                  placeholder="—"
                                  className="inline-flex min-w-16 items-center"
                                />
                              </div>
                              <TimeRangeStateReadout />
                            </div>
                            <TimeRangePickerContent align="start">
                              <TimeRangePickerHeader>
                                <TimeRangePickerTitle>
                                  TimeRangePicker Popover
                                </TimeRangePickerTitle>
                                <TimeRangePickerDescription className="max-w-72">
                                  Standalone range picker with PickerTabs,
                                  Sticky Duration, and overnight support.
                                </TimeRangePickerDescription>
                              </TimeRangePickerHeader>
                              <TimeRangePickerPresets
                                layout="rail"
                                aria-label="Time Pickers Playground range presets"
                              >
                                <TimeRangePickerDurationPreset
                                  durationSeconds={1800}
                                >
                                  30 min
                                </TimeRangePickerDurationPreset>
                                <TimeRangePickerDurationPreset
                                  durationSeconds={3600}
                                >
                                  1 h
                                </TimeRangePickerDurationPreset>
                                <TimeRangePickerPreset
                                  value={OVERNIGHT_PRESET_VALUE}
                                >
                                  {overnightPresetLabel}
                                </TimeRangePickerPreset>
                              </TimeRangePickerPresets>
                              <TimeRangePickerTabs>
                                <TimeRangePickerTabsList>
                                  <TimeRangePickerTab bound="from" />
                                  <TimeRangePickerTab bound="to" />
                                </TimeRangePickerTabsList>
                                <TimeRangePickerTabPanel bound="from">
                                  {renderRangeView(false, "from")}
                                </TimeRangePickerTabPanel>
                                <TimeRangePickerTabPanel bound="to">
                                  {renderRangeView(false, "to")}
                                </TimeRangePickerTabPanel>
                              </TimeRangePickerTabs>
                              <TimeRangePickerFooter visibility="always">
                                <TimeRangePickerNow className="me-auto" />
                                <TimeRangePickerClear />
                                <TimeRangePickerReset />
                                <TimeRangePickerCancel />
                                <TimeRangePickerApply />
                              </TimeRangePickerFooter>
                            </TimeRangePickerContent>
                          </TimeRangePicker>,
                        )}

                        <TimeRangePicker
                          value={rangeTime}
                          onValueChange={setRangeTime}
                          granularity={granularity}
                          hourCycle={hourCycle}
                          locale={locale}
                          hourStep={hourStep}
                          minuteStep={minuteStep}
                          secondStep={secondStep}
                          isTimeDisabled={isTimeDisabled}
                          durationPolicy={durationPolicy}
                          allowOvernight={allowOvernight}
                          minDurationSeconds={minDurationSeconds}
                          maxDurationSeconds={maxDurationSeconds}
                        >
                          <TimeRangePickerPanel className="max-w-md">
                            <TimeRangePickerHeader>
                              <TimeRangePickerTitle render={<h4 />}>
                                Inline 2-Click TimeRangePickerPanel
                              </TimeRangePickerTitle>
                              <TimeRangePickerDescription>
                                Standalone 2-click Slots grid outside Tabs.
                              </TimeRangePickerDescription>
                            </TimeRangePickerHeader>
                            <TimeRangePickerSlots
                              disabledBehavior={disabledBehavior}
                              className="grid-cols-3 sm:grid-cols-4"
                            />
                          </TimeRangePickerPanel>
                        </TimeRangePicker>
                      </div>
                    ) : null}
                  </>
                )

                if (!isFieldModeActive) {
                  return stageContent
                }

                return (
                  <form
                    className="relative flex flex-col gap-3"
                    onSubmit={(event) => {
                      event.preventDefault()
                      const entries = Array.from(
                        new FormData(event.currentTarget).entries(),
                      ).map(([k, v]) => `${k}=${String(v)}`)
                      setSubmittedFormOutput(
                        entries.length > 0 ? entries.join(" & ") : "(empty)",
                      )
                    }}
                  >
                    {stageContent}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="submit" size="sm" variant="outline">
                        Submit Time Form
                      </Button>
                      <Badge
                        variant="secondary"
                        data-testid="time-playground-form-output"
                      >
                        <span className="tabular-nums">
                          {submittedFormOutput}
                        </span>
                      </Badge>
                    </div>
                  </form>
                )
              })()}
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
