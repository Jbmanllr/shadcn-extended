"use client"

import { useMemo, useState, type ReactNode } from "react"
import { Field as BaseField } from "@base-ui/react/field"
import { cn } from "cn"
import { CalendarClockIcon } from "lucide-react"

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
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerCalendar,
  DateTimePickerCancel,
  DateTimePickerClear,
  DateTimePickerContent,
  DateTimePickerDescription,
  DateTimePickerFooter,
  DateTimePickerHeader,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerPreset,
  DateTimePickerPresets,
  DateTimePickerReset,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  DateTimePickerTimeList,
  DateTimePickerTimeSlots,
  DateTimePickerTitle,
  DateTimePickerTrigger,
  DateTimePickerValue,
  type DateTimeFormValueFormat,
} from "@/components/ui/date-time-picker"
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
  ResponsiveDateTimePickerReset,
  ResponsiveDateTimePickerTab,
  ResponsiveDateTimePickerTabPanel,
  ResponsiveDateTimePickerTabs,
  ResponsiveDateTimePickerTabsList,
  ResponsiveDateTimePickerTimeColumns,
  ResponsiveDateTimePickerTimeInput,
  ResponsiveDateTimePickerTimeList,
  ResponsiveDateTimePickerTimeSlots,
  ResponsiveDateTimePickerTitle,
  ResponsiveDateTimePickerTrigger,
  ResponsiveDateTimePickerValue,
  useDateTimePicker,
  type ResponsiveDateTimePickerProps,
  type ResponsiveDateTimePickerTabsLayout,
} from "@/components/ui/responsive-date-time-picker"
import {
  getDstGapsForDay,
  getWallDateTimeParts,
  resolveWallDateTime,
  type DstDisambiguation,
  type WallDateParts,
} from "@shadcn-extended/time/dst"
import { formatDisplayTime, type TimeValue } from "@shadcn-extended/time/format"

import { OptionGroup, type OptionGroupItem } from "./option-group"

type DateTimeFamily = "responsive-datetime" | "datetime"
type StagedDismissPolicy = NonNullable<
  ResponsiveDateTimePickerProps["dismissPolicy"]
>
type DateTimeViewChoice = "columns" | "slots" | "list" | "input"
type ToggleChoice = "off" | "on"
type FormValueFormatChoice = Extract<
  DateTimeFormValueFormat,
  "iso-utc" | "iso-offset"
>
type DefaultTimeChoice = "none" | "09:00" | "14:30"
type DateTimeFieldModeChoice = "off" | "valid" | "invalid"

type RepresentativeZone =
  | "America/New_York"
  | "Europe/Paris"
  | "Australia/Lord_Howe"
  | "America/Havana"
  | "Pacific/Apia"

interface ZoneDstPreset {
  readonly zone: RepresentativeZone
  readonly shortLabel: string
  readonly notes: string
  readonly springForwardDay: WallDateParts
  readonly fallBackDay: WallDateParts
  readonly fallBackHour: number
  readonly fallBackMinute: number
  readonly standardDay: WallDateParts
}

const ZONE_PRESETS: readonly ZoneDstPreset[] = [
  {
    zone: "America/New_York",
    shortLabel: "America/New_York",
    notes:
      "Spring-forward 02:00→03:00 (Mar 8 2026); fall-back 01:00–02:00 (Nov 1 2026).",
    springForwardDay: { year: 2026, month: 3, day: 8 },
    fallBackDay: { year: 2026, month: 11, day: 1 },
    fallBackHour: 1,
    fallBackMinute: 30,
    standardDay: { year: 2026, month: 6, day: 15 },
  },
  {
    zone: "Europe/Paris",
    shortLabel: "Europe/Paris",
    notes:
      "Spring-forward 02:00→03:00 (Mar 29 2026); fall-back 02:00–03:00 (Oct 25 2026).",
    springForwardDay: { year: 2026, month: 3, day: 29 },
    fallBackDay: { year: 2026, month: 10, day: 25 },
    fallBackHour: 2,
    fallBackMinute: 30,
    standardDay: { year: 2026, month: 6, day: 15 },
  },
  {
    zone: "Australia/Lord_Howe",
    shortLabel: "Australia/Lord_Howe",
    notes:
      "Partial-hour +30 min jump 02:00→02:30 (Oct 4 2026); fall-back 01:30–02:00 (Apr 5 2026).",
    springForwardDay: { year: 2026, month: 10, day: 4 },
    fallBackDay: { year: 2026, month: 4, day: 5 },
    fallBackHour: 1,
    fallBackMinute: 45,
    standardDay: { year: 2026, month: 6, day: 15 },
  },
  {
    zone: "America/Havana",
    shortLabel: "America/Havana",
    notes:
      "Midnight spring-forward 00:00→01:00 (Mar 8 2026); fall-back 00:00–01:00 (Nov 2 2025).",
    springForwardDay: { year: 2026, month: 3, day: 8 },
    fallBackDay: { year: 2025, month: 11, day: 2 },
    fallBackHour: 0,
    fallBackMinute: 30,
    standardDay: { year: 2026, month: 6, day: 15 },
  },
  {
    zone: "Pacific/Apia",
    shortLabel: "Pacific/Apia",
    notes:
      "Skipped dateline day 2011-12-30 (full 00:00–24:00 gap); fall-back 03:00–04:00 (Apr 4 2021).",
    springForwardDay: { year: 2011, month: 12, day: 30 },
    fallBackDay: { year: 2021, month: 4, day: 4 },
    fallBackHour: 3,
    fallBackMinute: 30,
    standardDay: { year: 2026, month: 6, day: 15 },
  },
]

const ZONE_PRESET_BY_ID: ReadonlyMap<RepresentativeZone, ZoneDstPreset> =
  new Map(ZONE_PRESETS.map((preset) => [preset.zone, preset]))

const FAMILY_OPTIONS: readonly OptionGroupItem<DateTimeFamily>[] = [
  { value: "responsive-datetime", label: "ResponsiveDateTimePicker" },
  { value: "datetime", label: "DateTimePicker" },
]

const LAYOUT_OPTIONS: readonly OptionGroupItem<ResponsiveDateTimePickerTabsLayout>[] =
  [
    { value: "auto", label: "auto" },
    { value: "tabs", label: "tabs" },
    { value: "side-by-side", label: "side-by-side" },
  ]

const VIEW_OPTIONS: readonly OptionGroupItem<DateTimeViewChoice>[] = [
  { value: "columns", label: "TimeColumns" },
  { value: "slots", label: "TimeSlots" },
  { value: "list", label: "TimeList" },
  { value: "input", label: "TimeInput" },
]

const DISAMBIGUATION_OPTIONS: readonly OptionGroupItem<DstDisambiguation>[] = [
  { value: "compatible", label: "compatible" },
  { value: "earlier", label: "earlier" },
  { value: "later", label: "later" },
  { value: "reject", label: "reject" },
]

const ZONE_OPTIONS: readonly OptionGroupItem<RepresentativeZone>[] =
  ZONE_PRESETS.map((preset) => ({
    value: preset.zone,
    label: preset.shortLabel,
  }))

const BOUNDS_OPTIONS: readonly OptionGroupItem<ToggleChoice>[] = [
  { value: "off", label: "Unbounded" },
  { value: "on", label: "minDateTime / maxDateTime" },
]

const WEEK_NUMBER_OPTIONS: readonly OptionGroupItem<ToggleChoice>[] = [
  { value: "off", label: "Hide weeks" },
  { value: "on", label: "showWeekNumber" },
]

const FORM_VALUE_FORMAT_OPTIONS: readonly OptionGroupItem<FormValueFormatChoice>[] =
  [
    { value: "iso-utc", label: "iso-utc" },
    { value: "iso-offset", label: "iso-offset" },
  ]

const DEFAULT_TIME_OPTIONS: readonly OptionGroupItem<DefaultTimeChoice>[] = [
  { value: "none", label: "None" },
  {
    value: "09:00",
    label: formatDisplayTime("09:00", { hourCycle: 12, locale: "en-US" }),
  },
  {
    value: "14:30",
    label: formatDisplayTime("14:30", { hourCycle: 12, locale: "en-US" }),
  },
]

const DISMISS_POLICY_OPTIONS: readonly OptionGroupItem<StagedDismissPolicy>[] =
  [
    { value: "discard", label: "discard" },
    { value: "commit", label: "commit" },
    { value: "prevent", label: "prevent" },
  ]

const FIELD_MODE_OPTIONS: readonly OptionGroupItem<DateTimeFieldModeChoice>[] =
  [
    { value: "off", label: "Standalone" },
    { value: "valid", label: "Field.Root" },
    { value: "invalid", label: "Field.Root (invalid)" },
  ]

const RESPONSIVE_MAP = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

const DRAWER_PROPS = { showSwipeHandle: true } as const

const MORNING_PRESET_LABEL = `Today ${formatDisplayTime("09:00", { hourCycle: 12, locale: "en-US" })}`
const EVENING_PRESET_LABEL = `Today ${formatDisplayTime("17:00", { hourCycle: 12, locale: "en-US" })}`

function buildInstant(
  ymd: WallDateParts,
  hour: number,
  minute: number,
  timeZone: string,
  disambiguation: DstDisambiguation = "compatible",
): Date {
  const resolved = resolveWallDateTime(
    {
      year: ymd.year,
      month: ymd.month,
      day: ymd.day,
      hour,
      minute,
      second: 0,
    },
    { timeZone, disambiguation },
  )
  if (resolved.epochMs !== undefined) {
    return new Date(resolved.epochMs)
  }
  return new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day, 12, 0, 0))
}

function formatGapWindow(startSecond: number, endSecond: number): string {
  const fmt = (total: number) => {
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
  }
  return `${fmt(startSecond)}–${fmt(endSecond)}`
}

function DateTimeDstInspector() {
  const { state, actions } = useDateTimePicker()
  const candidates = state.dst.ambiguousCandidates
  const currentMs = state.value?.getTime()
  const isAdapted = state.surface === "drawer" || state.surface === "sheet"
  const isEarlier =
    candidates !== undefined && currentMs === candidates[0].getTime()
  const isLater =
    candidates !== undefined && currentMs === candidates[1].getTime()
  const occurrenceButtonClassName = cn(
    "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11",
    isAdapted && "min-h-11 min-w-11",
  )

  return (
    <div
      data-testid="datetime-playground-dst-inspector"
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">Surface: {state.surface}</Badge>
        <Badge variant="outline">DST: {state.dst.status}</Badge>
        {state.isPartial ? <Badge variant="secondary">Partial</Badge> : null}
      </div>
      {state.dst.status === "ambiguous" && candidates !== undefined ? (
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={isEarlier ? "default" : "outline"}
            aria-pressed={isEarlier}
            className={occurrenceButtonClassName}
            onClick={() => actions.setAmbiguousOccurrence("earlier")}
          >
            Earlier
          </Button>
          <Button
            type="button"
            size="sm"
            variant={isLater ? "default" : "outline"}
            aria-pressed={isLater}
            className={occurrenceButtonClassName}
            onClick={() => actions.setAmbiguousOccurrence("later")}
          >
            Later
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export interface DateTimeWorkbenchSectionProps {
  readonly oskInsetPx: number
}

export function DateTimeWorkbenchSection({
  oskInsetPx,
}: DateTimeWorkbenchSectionProps) {
  const [family, setFamily] = useState<DateTimeFamily>("responsive-datetime")
  const [layout, setLayout] =
    useState<ResponsiveDateTimePickerTabsLayout>("auto")
  const [timeView, setTimeView] = useState<DateTimeViewChoice>("columns")
  const [dstDisambiguation, setDstDisambiguation] =
    useState<DstDisambiguation>("compatible")
  const [timeZone, setTimeZone] =
    useState<RepresentativeZone>("America/New_York")
  const [boundsChoice, setBoundsChoice] = useState<ToggleChoice>("off")
  const [weekNumberChoice, setWeekNumberChoice] = useState<ToggleChoice>("off")
  const [formValueFormat, setFormValueFormat] =
    useState<FormValueFormatChoice>("iso-utc")
  const [defaultTimeChoice, setDefaultTimeChoice] =
    useState<DefaultTimeChoice>("none")
  const [dismissPolicy, setDismissPolicy] =
    useState<StagedDismissPolicy>("discard")
  const [fieldMode, setFieldMode] = useState<DateTimeFieldModeChoice>("off")
  const [submittedFormOutput, setSubmittedFormOutput] =
    useState<string>("Not submitted")

  const zonePreset = ZONE_PRESET_BY_ID.get(timeZone) ?? ZONE_PRESETS[0]

  const [value, setValue] = useState<Date | undefined>(() =>
    buildInstant(
      ZONE_PRESETS[0].fallBackDay,
      ZONE_PRESETS[0].fallBackHour,
      ZONE_PRESETS[0].fallBackMinute,
      ZONE_PRESETS[0].zone,
      "earlier",
    ),
  )

  const showWeekNumber = weekNumberChoice === "on"
  const boundsEnabled = boundsChoice === "on"
  const defaultTime: TimeValue | undefined =
    defaultTimeChoice === "none" ? undefined : defaultTimeChoice
  const isFieldModeActive = fieldMode !== "off"

  const { minDateTime, maxDateTime } = useMemo(() => {
    if (!boundsEnabled) {
      return { minDateTime: undefined, maxDateTime: undefined }
    }
    const anchor =
      value ?? buildInstant(zonePreset.standardDay, 10, 0, timeZone)
    const anchorParts = getWallDateTimeParts(anchor, timeZone)
    if (anchorParts === undefined) {
      return { minDateTime: undefined, maxDateTime: undefined }
    }
    const minDay = new Date(
      Date.UTC(anchorParts.year, anchorParts.month - 1, anchorParts.day - 2),
    )
    const maxDay = new Date(
      Date.UTC(anchorParts.year, anchorParts.month - 1, anchorParts.day + 2),
    )
    return {
      minDateTime: buildInstant(
        {
          year: minDay.getUTCFullYear(),
          month: minDay.getUTCMonth() + 1,
          day: minDay.getUTCDate(),
        },
        8,
        30,
        timeZone,
      ),
      maxDateTime: buildInstant(
        {
          year: maxDay.getUTCFullYear(),
          month: maxDay.getUTCMonth() + 1,
          day: maxDay.getUTCDate(),
        },
        17,
        30,
        timeZone,
      ),
    }
  }, [boundsEnabled, timeZone, value, zonePreset.standardDay])

  const activeWallParts = useMemo(
    () =>
      value !== undefined ? getWallDateTimeParts(value, timeZone) : undefined,
    [timeZone, value],
  )

  const springGaps = useMemo(
    () => getDstGapsForDay(zonePreset.springForwardDay, timeZone),
    [timeZone, zonePreset.springForwardDay],
  )

  const handleZoneChange = (nextZone: RepresentativeZone) => {
    const nextPreset = ZONE_PRESET_BY_ID.get(nextZone) ?? ZONE_PRESETS[0]
    setTimeZone(nextZone)
    setValue(
      buildInstant(
        nextPreset.fallBackDay,
        nextPreset.fallBackHour,
        nextPreset.fallBackMinute,
        nextZone,
        dstDisambiguation === "later" ? "later" : "earlier",
      ),
    )
  }

  const jumpToSpringForward = () => {
    const probeHour = timeZone === "America/Havana" ? 0 : 2
    const probeMinute = timeZone === "Australia/Lord_Howe" ? 15 : 30
    const next = buildInstant(
      zonePreset.springForwardDay,
      probeHour,
      probeMinute,
      timeZone,
      dstDisambiguation === "reject" ? "compatible" : dstDisambiguation,
    )
    setValue(next)
  }

  const jumpToFallBack = () => {
    setValue(
      buildInstant(
        zonePreset.fallBackDay,
        zonePreset.fallBackHour,
        zonePreset.fallBackMinute,
        timeZone,
        dstDisambiguation === "later" ? "later" : "earlier",
      ),
    )
  }

  const jumpToStandardDay = () => {
    setValue(buildInstant(zonePreset.standardDay, 10, 30, timeZone))
  }

  const renderResponsiveTimeView = () => {
    if (timeView === "columns") {
      return <ResponsiveDateTimePickerTimeColumns />
    }
    if (timeView === "slots") {
      return (
        <ResponsiveDateTimePickerTimeSlots className="grid-cols-3 sm:grid-cols-4" />
      )
    }
    if (timeView === "list") {
      return (
        <ResponsiveDateTimePickerTimeList aria-label="Time Pickers Playground ResponsiveDateTimePicker time list" />
      )
    }
    return (
      <div className="flex flex-col gap-3 px-3 py-2">
        <ResponsiveDateTimePickerTimeInput aria-label="Time Pickers Playground ResponsiveDateTimePicker time input" />
        <ResponsiveDateTimePickerTimeColumns />
      </div>
    )
  }

  const renderNonResponsiveTimeView = () => {
    if (timeView === "columns") {
      return <DateTimePickerTimeColumns />
    }
    if (timeView === "slots") {
      return <DateTimePickerTimeSlots className="grid-cols-3 sm:grid-cols-4" />
    }
    if (timeView === "list") {
      return (
        <DateTimePickerTimeList aria-label="Time Pickers Playground DateTimePicker time list" />
      )
    }
    return (
      <div className="flex flex-col gap-3 px-3 py-2">
        <DateTimePickerTimeInput aria-label="Time Pickers Playground DateTimePicker time input" />
        <DateTimePickerTimeColumns />
      </div>
    )
  }

  return (
    <section
      aria-label="Time Pickers Playground — DateTime and DST workbench"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          DateTime &amp; DST Workbench
        </h2>
        <p className="text-xs text-muted-foreground">
          Exercise DateTimePicker and ResponsiveDateTimePicker across
          challenging IANA time zones, DST Disambiguation policies, pure-CSS 0
          px ResponsiveDateTimePickerTabs layouts, minDateTime/maxDateTime
          bounds, showWeekNumber, and simulated virtual keyboard clearance.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h3>DateTime &amp; DST Controls</h3>
          </CardTitle>
          <CardDescription>
            {zonePreset.notes} Simulated OSK inset: {oskInsetPx}px.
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
                  ariaLabel="Time Pickers Playground datetime family"
                  value={family}
                  options={FAMILY_OPTIONS}
                  onValueChange={setFamily}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Tabs layout
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground datetime layout"
                  value={layout}
                  options={LAYOUT_OPTIONS}
                  disabled={family !== "responsive-datetime"}
                  onValueChange={setLayout}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Time View
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground datetime time view"
                  value={timeView}
                  options={VIEW_OPTIONS}
                  wrap
                  onValueChange={setTimeView}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  dstDisambiguation
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground DST disambiguation"
                  value={dstDisambiguation}
                  options={DISAMBIGUATION_OPTIONS}
                  onValueChange={setDstDisambiguation}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Representative zone
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground time zone"
                  value={timeZone}
                  options={ZONE_OPTIONS}
                  wrap
                  onValueChange={handleZoneChange}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Bounds
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground datetime bounds"
                  value={boundsChoice}
                  options={BOUNDS_OPTIONS}
                  onValueChange={setBoundsChoice}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Calendar weeks
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground showWeekNumber"
                  value={weekNumberChoice}
                  options={WEEK_NUMBER_OPTIONS}
                  onValueChange={setWeekNumberChoice}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  formValueFormat
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground formValueFormat"
                  value={formValueFormat}
                  options={FORM_VALUE_FORMAT_OPTIONS}
                  onValueChange={setFormValueFormat}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  defaultTime
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground defaultTime"
                  value={defaultTimeChoice}
                  options={DEFAULT_TIME_OPTIONS}
                  onValueChange={setDefaultTimeChoice}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  dismissPolicy
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground datetime dismissPolicy"
                  value={dismissPolicy}
                  options={DISMISS_POLICY_OPTIONS}
                  onValueChange={setDismissPolicy}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Base UI Field.Root
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground datetime Field.Root mode"
                  value={fieldMode}
                  options={FIELD_MODE_OPTIONS}
                  wrap
                  onValueChange={setFieldMode}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Jump to zone scenario:
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={jumpToSpringForward}
              >
                Spring-forward gap ({zonePreset.springForwardDay.year}-
                {String(zonePreset.springForwardDay.month).padStart(2, "0")}-
                {String(zonePreset.springForwardDay.day).padStart(2, "0")})
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={jumpToFallBack}
              >
                Fall-back ambiguous ({zonePreset.fallBackDay.year}-
                {String(zonePreset.fallBackDay.month).padStart(2, "0")}-
                {String(zonePreset.fallBackDay.day).padStart(2, "0")})
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={jumpToStandardDay}
              >
                Standard day (2026-06-15)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setValue(undefined)}
              >
                Clear value
              </Button>
            </div>

            <div
              data-testid="datetime-playground-stage"
              className="flex flex-col gap-4 rounded-lg border border-border bg-muted/20 p-4"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline">Zone: {timeZone}</Badge>
                <Badge variant="outline">
                  Spring gap(s):{" "}
                  {springGaps.length > 0
                    ? springGaps
                        .map((gap) =>
                          formatGapWindow(gap.startSecond, gap.endSecond),
                        )
                        .join(", ")
                    : "none"}
                </Badge>
                <Badge variant="secondary">
                  <span className="tabular-nums">
                    UTC ISO:{" "}
                    {value !== undefined
                      ? Date.prototype.toISOString.call(value)
                      : "empty"}
                  </span>
                </Badge>
                {activeWallParts !== undefined ? (
                  <Badge variant="secondary">
                    <span className="tabular-nums">
                      Wall: {activeWallParts.year}-
                      {String(activeWallParts.month).padStart(2, "0")}-
                      {String(activeWallParts.day).padStart(2, "0")}{" "}
                      {String(activeWallParts.hour).padStart(2, "0")}:
                      {String(activeWallParts.minute).padStart(2, "0")}
                    </span>
                  </Badge>
                ) : null}
              </div>

              <form
                className="relative flex flex-col gap-4"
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
                {(() => {
                  const wrapPrimaryPicker = (pickerNode: ReactNode) => {
                    if (!isFieldModeActive) {
                      return pickerNode
                    }
                    return (
                      <BaseField.Root
                        name="scheduledAt"
                        invalid={fieldMode === "invalid"}
                        className="relative flex flex-col gap-2"
                      >
                        <BaseField.Label className="text-xs font-medium text-foreground">
                          Scheduled appointment (Base UI Field.Root)
                        </BaseField.Label>
                        {pickerNode}
                        <BaseField.Description className="text-xs text-muted-foreground">
                          Serializes using formValueFormat=&quot;
                          {formValueFormat}&quot; via Base UI Field.Root.
                        </BaseField.Description>
                      </BaseField.Root>
                    )
                  }

                  return family === "responsive-datetime" ? (
                    wrapPrimaryPicker(
                      <ResponsiveDateTimePicker
                        key={`${timeZone}-${layout}`}
                        responsive={RESPONSIVE_MAP}
                        value={value}
                        onValueChange={setValue}
                        name={isFieldModeActive ? undefined : "scheduledAt"}
                        formValueFormat={formValueFormat}
                        defaultTime={defaultTime}
                        dismissPolicy={dismissPolicy}
                        timeZone={timeZone}
                        dstDisambiguation={dstDisambiguation}
                        minDateTime={minDateTime}
                        maxDateTime={maxDateTime}
                        locale="en-US"
                        hourCycle={12}
                        minuteStep={15}
                        drawerProps={DRAWER_PROPS}
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <ResponsiveDateTimePickerTrigger className="w-72 max-w-full">
                            <CalendarClockIcon
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                            <ResponsiveDateTimePickerValue placeholder="Pick date & time" />
                          </ResponsiveDateTimePickerTrigger>
                          <DateTimeDstInspector />
                        </div>
                        <ResponsiveDateTimePickerContent align="start">
                          <ResponsiveDateTimePickerHeader>
                            <ResponsiveDateTimePickerTitle>
                              ResponsiveDateTimePicker DST Bench
                            </ResponsiveDateTimePickerTitle>
                            <ResponsiveDateTimePickerDescription className="max-w-72">
                              {timeZone} · layout=&quot;{layout}&quot; ·
                              dstDisambiguation=&quot;{dstDisambiguation}&quot;
                            </ResponsiveDateTimePickerDescription>
                          </ResponsiveDateTimePickerHeader>
                          <div className="col-span-full px-3">
                            <DateTimeDstInspector />
                          </div>
                          <ResponsiveDateTimePickerPresets aria-label="Time Pickers Playground ResponsiveDateTimePicker presets">
                            <ResponsiveDateTimePickerPreset
                              resolveOnSelect={({ todayParts, timeZone: tz }) =>
                                buildInstant(todayParts, 9, 0, tz ?? timeZone)
                              }
                            >
                              {MORNING_PRESET_LABEL}
                            </ResponsiveDateTimePickerPreset>
                            <ResponsiveDateTimePickerPreset
                              resolveOnSelect={({ todayParts, timeZone: tz }) =>
                                buildInstant(todayParts, 17, 0, tz ?? timeZone)
                              }
                            >
                              {EVENING_PRESET_LABEL}
                            </ResponsiveDateTimePickerPreset>
                          </ResponsiveDateTimePickerPresets>
                          <ResponsiveDateTimePickerTabs layout={layout}>
                            <ResponsiveDateTimePickerTabsList>
                              <ResponsiveDateTimePickerTab value="date">
                                Date
                              </ResponsiveDateTimePickerTab>
                              <ResponsiveDateTimePickerTab value="time">
                                Time
                              </ResponsiveDateTimePickerTab>
                            </ResponsiveDateTimePickerTabsList>
                            <ResponsiveDateTimePickerTabPanel value="date">
                              <ResponsiveDateTimePickerCalendar
                                showWeekNumber={showWeekNumber}
                              />
                            </ResponsiveDateTimePickerTabPanel>
                            <ResponsiveDateTimePickerTabPanel value="time">
                              {renderResponsiveTimeView()}
                            </ResponsiveDateTimePickerTabPanel>
                          </ResponsiveDateTimePickerTabs>
                          <ResponsiveDateTimePickerFooter visibility="always">
                            <ResponsiveDateTimePickerNow className="me-auto" />
                            <ResponsiveDateTimePickerClear />
                            <ResponsiveDateTimePickerReset />
                            <ResponsiveDateTimePickerCancel />
                            <ResponsiveDateTimePickerApply />
                          </ResponsiveDateTimePickerFooter>
                        </ResponsiveDateTimePickerContent>
                      </ResponsiveDateTimePicker>,
                    )
                  ) : (
                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                      {wrapPrimaryPicker(
                        <DateTimePicker
                          key={`dtp-${timeZone}`}
                          value={value}
                          onValueChange={setValue}
                          name={isFieldModeActive ? undefined : "scheduledAt"}
                          formValueFormat={formValueFormat}
                          defaultTime={defaultTime}
                          dismissPolicy={dismissPolicy}
                          timeZone={timeZone}
                          dstDisambiguation={dstDisambiguation}
                          minDateTime={minDateTime}
                          maxDateTime={maxDateTime}
                          locale="en-US"
                          hourCycle={12}
                          minuteStep={15}
                        >
                          <div className="flex flex-col gap-3">
                            <div className="flex flex-wrap items-center gap-3">
                              <DateTimePickerTrigger className="w-72 max-w-full">
                                <CalendarClockIcon
                                  data-icon="inline-start"
                                  aria-hidden="true"
                                />
                                <DateTimePickerValue placeholder="Pick date & time" />
                              </DateTimePickerTrigger>
                            </div>
                            <DateTimeDstInspector />
                          </div>
                          <DateTimePickerContent align="start">
                            <DateTimePickerHeader>
                              <DateTimePickerTitle>
                                DateTimePicker DST Popover
                              </DateTimePickerTitle>
                              <DateTimePickerDescription className="max-w-72">
                                {timeZone} · dstDisambiguation=&quot;
                                {dstDisambiguation}
                                &quot;
                              </DateTimePickerDescription>
                            </DateTimePickerHeader>
                            <div className="col-span-full px-3">
                              <DateTimeDstInspector />
                            </div>
                            <DateTimePickerPresets aria-label="Time Pickers Playground DateTimePicker presets">
                              <DateTimePickerPreset
                                resolveOnSelect={({
                                  todayParts,
                                  timeZone: tz,
                                }) =>
                                  buildInstant(todayParts, 9, 0, tz ?? timeZone)
                                }
                              >
                                {MORNING_PRESET_LABEL}
                              </DateTimePickerPreset>
                              <DateTimePickerPreset
                                resolveOnSelect={({
                                  todayParts,
                                  timeZone: tz,
                                }) =>
                                  buildInstant(
                                    todayParts,
                                    17,
                                    0,
                                    tz ?? timeZone,
                                  )
                                }
                              >
                                {EVENING_PRESET_LABEL}
                              </DateTimePickerPreset>
                            </DateTimePickerPresets>
                            <div className="flex flex-col gap-2 md:flex-row">
                              <DateTimePickerCalendar
                                showWeekNumber={showWeekNumber}
                              />
                              {renderNonResponsiveTimeView()}
                            </div>
                            <DateTimePickerFooter visibility="always">
                              <DateTimePickerNow className="me-auto" />
                              <DateTimePickerClear />
                              <DateTimePickerReset />
                              <DateTimePickerCancel />
                              <DateTimePickerApply />
                            </DateTimePickerFooter>
                          </DateTimePickerContent>
                        </DateTimePicker>,
                      )}

                      <DateTimePicker
                        key={`dtp-inline-${timeZone}`}
                        value={value}
                        onValueChange={setValue}
                        defaultTime={defaultTime}
                        timeZone={timeZone}
                        dstDisambiguation={dstDisambiguation}
                        minDateTime={minDateTime}
                        maxDateTime={maxDateTime}
                        locale="en-US"
                        hourCycle={12}
                        minuteStep={15}
                      >
                        <DateTimePickerPanel className="min-w-0 max-w-full overflow-x-auto">
                          <DateTimePickerHeader>
                            <DateTimePickerTitle render={<h4 />}>
                              Inline DateTimePickerPanel
                            </DateTimePickerTitle>
                            <DateTimePickerDescription>
                              Embedded panel sharing the active zone and DST
                              policy.
                            </DateTimePickerDescription>
                          </DateTimePickerHeader>
                          <div className="flex min-w-0 flex-col gap-2 overflow-x-auto sm:flex-row">
                            <DateTimePickerCalendar
                              showWeekNumber={showWeekNumber}
                            />
                            {renderNonResponsiveTimeView()}
                          </div>
                        </DateTimePickerPanel>
                      </DateTimePicker>
                    </div>
                  )
                })()}
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" size="sm" variant="outline">
                    Submit DateTime Form
                  </Button>
                  <Badge
                    variant="secondary"
                    data-testid="datetime-playground-form-output"
                  >
                    <span className="tabular-nums">{submittedFormOutput}</span>
                  </Badge>
                </div>
              </form>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
