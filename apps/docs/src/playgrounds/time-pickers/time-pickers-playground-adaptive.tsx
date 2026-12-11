"use client"

import { useState, type ReactElement, type ReactNode } from "react"
import { cn } from "cn"
import {
  ArrowLeftRightIcon,
  CalendarClockIcon,
  ClockIcon,
  LayersIcon,
} from "lucide-react"

import { Adaptive } from "@/components/ui/adaptive"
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
  DateTimePickerCalendar,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerPreset,
  DateTimePickerPresets,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  DateTimePickerTimeList,
  DateTimePickerTimeSlots,
} from "@/components/ui/date-time-picker"
import {
  Drawer,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DrawerKeyboardShell,
  DrawerKeyboardShellBody,
} from "@/components/ui/drawer-keyboard-shell"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  TimePicker,
  TimePickerColumns,
  TimePickerInput,
  TimePickerList,
  TimePickerNow,
  TimePickerPanel,
  TimePickerPreset,
  TimePickerPresets,
  TimePickerSlots,
} from "@/components/ui/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerColumns,
  TimeRangePickerDuration,
  TimeRangePickerDurationPreset,
  TimeRangePickerInput,
  TimeRangePickerList,
  TimeRangePickerNow,
  TimeRangePickerPanel,
  TimeRangePickerPreset,
  TimeRangePickerPresets,
  TimeRangePickerSlots,
  TimeRangePickerTab,
  TimeRangePickerTabPanel,
  TimeRangePickerTabs,
  TimeRangePickerTabsList,
} from "@/components/ui/time-range-picker"
import {
  useAdaptiveOverlay,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"
import type { EdgeDirection } from "@/lib/responsive-engine"
import {
  getWallDateTimeParts,
  resolveWallDateTime,
  type DstDisambiguation,
  type WallDateParts,
} from "@systheme/time/dst"
import {
  formatDisplayTime,
  type TimeHourCycle,
  type TimeValue,
} from "@systheme/time/format"
import type { CompleteTimeRange } from "@systheme/time/range"

import { OptionGroup, type OptionGroupItem } from "../option-group"
import { DateTimeDstInspector } from "./time-pickers-playground-datetime"

export type VirtualKeyboardInsetChoice = "0" | "280" | "320"

type AdaptiveSurfaceMode = "drawer" | "auto" | "popover"
type AdaptiveDrawerEdgeChoice = Extract<EdgeDirection, "bottom" | "right">
type AdaptiveTimeViewChoice = "columns" | "list" | "slots"
type AdaptiveHourCycleChoice = "12" | "24"
type AdaptiveScrollSnapChoice = "off" | "proximity"
type AdaptiveDstScenarioId =
  "fall-back" | "spring-forward" | "lord-howe" | "standard"

interface AdaptiveDstScenario {
  readonly id: AdaptiveDstScenarioId
  readonly label: string
  readonly zone: string
  readonly notes: string
  readonly day: WallDateParts
  readonly hour: number
  readonly minute: number
  readonly disambiguation: DstDisambiguation
}

type AdaptivePreviewTier = "base" | "desktop"

const FORCE_DRAWER_BREAKPOINTS = Object.freeze({
  desktop: "99999px",
})

const AUTO_MD_BREAKPOINTS = Object.freeze({
  desktop: "48rem",
})

const FORCE_POPOVER_BREAKPOINTS = Object.freeze({
  desktop: "1px",
})

const PREVIEW_DEFAULT_RESPONSIVE = Object.freeze({
  desktop: "native" as const,
})

const SURFACE_MODE_OPTIONS: readonly OptionGroupItem<AdaptiveSurfaceMode>[] = [
  { value: "drawer", label: "DrawerKeyboardShell" },
  { value: "auto", label: "Auto (< md Drawer)" },
  { value: "popover", label: "Popover (Native)" },
]

const DRAWER_EDGE_OPTIONS: readonly OptionGroupItem<AdaptiveDrawerEdgeChoice>[] =
  [
    { value: "bottom", label: "Bottom" },
    { value: "right", label: "Right" },
  ]

const TIME_VIEW_OPTIONS: readonly OptionGroupItem<AdaptiveTimeViewChoice>[] = [
  { value: "columns", label: "Columns" },
  { value: "list", label: "List" },
  { value: "slots", label: "Slots" },
]

const HOUR_CYCLE_OPTIONS: readonly OptionGroupItem<AdaptiveHourCycleChoice>[] =
  [
    { value: "12", label: "12h" },
    { value: "24", label: "24h" },
  ]

const SCROLL_SNAP_OPTIONS: readonly OptionGroupItem<AdaptiveScrollSnapChoice>[] =
  [
    { value: "off", label: "Free scroll" },
    { value: "proximity", label: "y proximity" },
  ]

const COMPACT_OSK_OPTIONS: readonly OptionGroupItem<VirtualKeyboardInsetChoice>[] =
  [
    { value: "0", label: "0px" },
    { value: "280", label: "280px" },
    { value: "320", label: "320px" },
  ]

const DST_SCENARIOS: readonly AdaptiveDstScenario[] = [
  {
    id: "fall-back",
    label: "Fall-back (NY 01:30)",
    zone: "America/New_York",
    notes: "Ambiguous fall-back 01:30 EDT/EST on Nov 1 2026.",
    day: { year: 2026, month: 11, day: 1 },
    hour: 1,
    minute: 30,
    disambiguation: "earlier",
  },
  {
    id: "spring-forward",
    label: "Spring-forward (NY Mar 8)",
    zone: "America/New_York",
    notes: "Spring-forward gap 02:00→03:00 on Mar 8 2026.",
    day: { year: 2026, month: 3, day: 8 },
    hour: 2,
    minute: 30,
    disambiguation: "compatible",
  },
  {
    id: "lord-howe",
    label: "Lord Howe (+30m)",
    zone: "Australia/Lord_Howe",
    notes: "Partial-hour +30 min fall-back 01:45 on Apr 5 2026.",
    day: { year: 2026, month: 4, day: 5 },
    hour: 1,
    minute: 45,
    disambiguation: "earlier",
  },
  {
    id: "standard",
    label: "Standard (Jun 15)",
    zone: "America/New_York",
    notes: "Standard summer day 10:30 EDT on Jun 15 2026.",
    day: { year: 2026, month: 6, day: 15 },
    hour: 10,
    minute: 30,
    disambiguation: "compatible",
  },
]

const DST_SCENARIO_BY_ID: ReadonlyMap<
  AdaptiveDstScenarioId,
  AdaptiveDstScenario
> = new Map(DST_SCENARIOS.map((scenario) => [scenario.id, scenario]))

const DST_SCENARIO_OPTIONS: readonly OptionGroupItem<AdaptiveDstScenarioId>[] =
  DST_SCENARIOS.map((scenario) => ({
    value: scenario.id,
    label: scenario.label,
  }))

const DEFAULT_ADAPTIVE_TIME: TimeValue = "09:30"
const DEFAULT_ADAPTIVE_RANGE: CompleteTimeRange = {
  from: "09:00",
  to: "10:30",
}
const ADAPTIVE_TIME_PRESETS = ["08:00", "12:30", "17:45", "21:00"] as const
const ADAPTIVE_MORNING_RANGE: CompleteTimeRange = {
  from: "09:00",
  to: "12:00",
}
const ADAPTIVE_AFTERNOON_RANGE: CompleteTimeRange = {
  from: "13:00",
  to: "17:00",
}
const ADAPTIVE_OVERNIGHT_RANGE: CompleteTimeRange = {
  from: "22:00",
  to: "02:00",
}

function buildScenarioInstant(scenario: AdaptiveDstScenario): Date {
  const resolved = resolveWallDateTime(
    {
      year: scenario.day.year,
      month: scenario.day.month,
      day: scenario.day.day,
      hour: scenario.hour,
      minute: scenario.minute,
      second: 0,
    },
    { timeZone: scenario.zone, disambiguation: scenario.disambiguation },
  )
  if (resolved.epochMs !== undefined) {
    return new Date(resolved.epochMs)
  }
  return new Date(
    Date.UTC(scenario.day.year, scenario.day.month - 1, scenario.day.day, 12),
  )
}

function buildZoneDayInstant(
  day: WallDateParts,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const resolved = resolveWallDateTime(
    {
      year: day.year,
      month: day.month,
      day: day.day,
      hour,
      minute,
      second: 0,
    },
    { timeZone, disambiguation: "compatible" },
  )
  if (resolved.epochMs !== undefined) {
    return new Date(resolved.epochMs)
  }
  return new Date(Date.UTC(day.year, day.month - 1, day.day, hour, minute, 0))
}

function isRangeEqual(
  a: CompleteTimeRange | null,
  b: CompleteTimeRange | null,
): boolean {
  if (a === b) {
    return true
  }
  if (a === null || b === null) {
    return false
  }
  return a.from === b.from && a.to === b.to
}

function isDateEqual(a: Date | undefined, b: Date | undefined): boolean {
  if (a === b) {
    return true
  }
  if (a === undefined || b === undefined) {
    return false
  }
  return a.getTime() === b.getTime()
}

function formatRangeSummary(
  value: CompleteTimeRange | null,
  hourCycle: TimeHourCycle,
  locale: string | undefined,
): string {
  if (value === null) {
    return "null"
  }
  const fromText = formatDisplayTime(value.from, {
    granularity: "minute",
    hourCycle,
    locale,
  })
  const toText = formatDisplayTime(value.to, {
    granularity: "minute",
    hourCycle,
    locale,
  })
  const suffix = value.to < value.from ? " (+1d)" : ""
  return `${fromText} – ${toText}${suffix}`
}

function formatDateTimeSummary(
  value: Date | undefined,
  timeZone: string,
  hourCycle: TimeHourCycle,
  locale: string | undefined,
): string {
  if (value === undefined) {
    return "empty"
  }
  const parts = getWallDateTimeParts(value, timeZone)
  if (parts === undefined) {
    return Date.prototype.toISOString.call(value)
  }
  const timeText = formatDisplayTime(
    `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`,
    { granularity: "minute", hourCycle, locale },
  )
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")} ${timeText}`
}

interface OverlayToolbarProps {
  readonly testIdPrefix: string
  readonly ariaPrefix: string
  readonly surface: "drawer" | "popover"
  readonly oskChoice: VirtualKeyboardInsetChoice
  readonly oskInsetPx: number
  readonly drawerEdge: AdaptiveDrawerEdgeChoice
  readonly onOskChoiceChange: (next: VirtualKeyboardInsetChoice) => void
  readonly onSwapSurface: () => void
}

function AdaptiveOverlayToolbar({
  testIdPrefix,
  ariaPrefix,
  surface,
  oskChoice,
  oskInsetPx,
  drawerEdge,
  onOskChoiceChange,
  onSwapSurface,
}: OverlayToolbarProps) {
  return (
    <div
      data-testid={`${testIdPrefix}-toolbar`}
      className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-2 text-xs"
    >
      {surface === "drawer" ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-foreground">
            OSK ({oskInsetPx}px · {drawerEdge})
          </span>
          <OptionGroup
            ariaLabel={`${ariaPrefix} drawer OSK simulator`}
            value={oskChoice}
            options={COMPACT_OSK_OPTIONS}
            onValueChange={onOskChoiceChange}
          />
        </div>
      ) : (
        <Badge variant="outline">Native Surface: Popover</Badge>
      )}
      <Button
        type="button"
        size="xs"
        variant="outline"
        data-testid={`${testIdPrefix}-swap-surface`}
        onClick={onSwapSurface}
      >
        <ArrowLeftRightIcon data-icon="inline-start" aria-hidden="true" />
        {surface === "drawer" ? "Swap to Popover" : "Swap to Drawer"}
      </Button>
    </div>
  )
}

interface StagedFooterActionsProps {
  readonly testIdPrefix: string
  readonly onClear: () => void
  readonly onReset: () => void
  readonly onCancel: () => void
  readonly onApply: () => void
}

function StagedFooterActions({
  testIdPrefix,
  onClear,
  onReset,
  onCancel,
  onApply,
}: StagedFooterActionsProps) {
  return (
    <div className="flex w-full flex-wrap items-center justify-end gap-2">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        data-selection-commit-discard-input=""
        data-testid={`${testIdPrefix}-clear`}
        className="me-auto any-pointer-coarse:min-h-11"
        onClick={onClear}
      >
        Clear
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        data-selection-commit-discard-input=""
        data-testid={`${testIdPrefix}-reset`}
        className="any-pointer-coarse:min-h-11"
        onClick={onReset}
      >
        Reset
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        data-selection-commit-discard-input=""
        data-testid={`${testIdPrefix}-cancel`}
        className="any-pointer-coarse:min-h-11"
        onClick={onCancel}
      >
        Cancel
      </Button>
      <Button
        type="button"
        size="sm"
        data-testid={`${testIdPrefix}-apply`}
        className="any-pointer-coarse:min-h-11"
        onClick={onApply}
      >
        Apply
      </Button>
    </div>
  )
}

interface ComposedAdaptiveOverlayShellProps {
  readonly overlay: UseAdaptiveOverlayResult<"popover">
  readonly testIdPrefix: string
  readonly title: string
  readonly drawerDescription: ReactNode
  readonly popoverDescription: ReactNode
  readonly popoverContentClassName: string
  readonly drawerEdge: AdaptiveDrawerEdgeChoice
  readonly oskChoice: VirtualKeyboardInsetChoice
  readonly oskInsetPx: number
  readonly trigger: ReactElement
  readonly onOskChoiceChange: (next: VirtualKeyboardInsetChoice) => void
  readonly onSurfaceModeChange: (next: AdaptiveSurfaceMode) => void
  readonly onClear: () => void
  readonly onReset: () => void
  readonly onCancel: () => void
  readonly onApply: () => void
  readonly renderBody: (surface: "drawer" | "popover") => ReactNode
}

function ComposedAdaptiveOverlayShell({
  overlay,
  testIdPrefix,
  title,
  drawerDescription,
  popoverDescription,
  popoverContentClassName,
  drawerEdge,
  oskChoice,
  oskInsetPx,
  trigger,
  onOskChoiceChange,
  onSurfaceModeChange,
  onClear,
  onReset,
  onCancel,
  onApply,
  renderBody,
}: ComposedAdaptiveOverlayShellProps) {
  const swipeDirection = drawerEdge === "right" ? "right" : "down"

  return (
    <Adaptive<AdaptivePreviewTier>
      overlay={overlay}
      base={
        <Drawer
          {...overlay.root}
          swipeDirection={swipeDirection}
          showSwipeHandle
        >
          <DrawerTrigger {...overlay.trigger} render={trigger} />
          <DrawerKeyboardShell
            {...overlay.content}
            edge={drawerEdge}
            data-testid={`${testIdPrefix}-drawer`}
          >
            <DrawerHeader>
              <DrawerTitle>{title}</DrawerTitle>
              <DrawerDescription>{drawerDescription}</DrawerDescription>
              <AdaptiveOverlayToolbar
                testIdPrefix={testIdPrefix}
                ariaPrefix={title}
                surface="drawer"
                oskChoice={oskChoice}
                oskInsetPx={oskInsetPx}
                drawerEdge={drawerEdge}
                onOskChoiceChange={onOskChoiceChange}
                onSwapSurface={() => onSurfaceModeChange("popover")}
              />
            </DrawerHeader>
            <DrawerKeyboardShellBody>
              {renderBody("drawer")}
            </DrawerKeyboardShellBody>
            <DrawerFooter>
              <StagedFooterActions
                testIdPrefix={testIdPrefix}
                onClear={onClear}
                onReset={onReset}
                onCancel={onCancel}
                onApply={onApply}
              />
            </DrawerFooter>
          </DrawerKeyboardShell>
        </Drawer>
      }
      desktop={
        <Popover {...overlay.root}>
          <PopoverTrigger {...overlay.trigger} render={trigger} />
          <PopoverContent
            {...overlay.content}
            align="start"
            data-testid={`${testIdPrefix}-popover`}
            className={popoverContentClassName}
          >
            <PopoverHeader>
              <PopoverTitle>{title}</PopoverTitle>
              <PopoverDescription>{popoverDescription}</PopoverDescription>
            </PopoverHeader>
            <AdaptiveOverlayToolbar
              testIdPrefix={testIdPrefix}
              ariaPrefix={title}
              surface="popover"
              oskChoice={oskChoice}
              oskInsetPx={oskInsetPx}
              drawerEdge={drawerEdge}
              onOskChoiceChange={onOskChoiceChange}
              onSwapSurface={() => onSurfaceModeChange("drawer")}
            />
            {renderBody("popover")}
            <StagedFooterActions
              testIdPrefix={testIdPrefix}
              onClear={onClear}
              onReset={onReset}
              onCancel={onCancel}
              onApply={onApply}
            />
          </PopoverContent>
        </Popover>
      }
    />
  )
}

interface ComposedPickerSharedProps {
  readonly drawerEdge: AdaptiveDrawerEdgeChoice
  readonly timeView: AdaptiveTimeViewChoice
  readonly hourCycle: TimeHourCycle
  readonly locale: string | undefined
  readonly scrollSnap: AdaptiveScrollSnapChoice
  readonly oskChoice: VirtualKeyboardInsetChoice
  readonly oskInsetPx: number
  readonly onOskChoiceChange: (next: VirtualKeyboardInsetChoice) => void
  readonly onSurfaceModeChange: (next: AdaptiveSurfaceMode) => void
}

function ComposedAdaptiveTimePickerCard({
  drawerEdge,
  timeView,
  hourCycle,
  locale,
  scrollSnap,
  oskChoice,
  oskInsetPx,
  onOskChoiceChange,
  onSurfaceModeChange,
}: ComposedPickerSharedProps) {
  const staged = useStagedValue<TimeValue>({
    defaultValue: DEFAULT_ADAPTIVE_TIME,
  })
  const overlay = staged.bindOverlay(
    useAdaptiveOverlay({ nativeSurface: "popover" }),
  )
  const [panelNonce, setPanelNonce] = useState(0)

  const columnsClassName =
    scrollSnap === "proximity"
      ? "[--time-picker-scroll-snap:y_proximity]"
      : undefined
  const formatTimeLabel = (value: TimeValue) =>
    value === null
      ? "Pick a time"
      : formatDisplayTime(value, { granularity: "minute", hourCycle, locale })

  const handleClear = () => {
    staged.setDraft(null)
    setPanelNonce((n) => n + 1)
  }
  const handleReset = () => {
    staged.setDraft(DEFAULT_ADAPTIVE_TIME)
    setPanelNonce((n) => n + 1)
  }
  const handleCancel = () => {
    staged.discard()
    overlay.close()
  }
  const handleApply = () => {
    staged.commit()
    overlay.close()
  }

  const renderPickerBody = (surfaceLabel: string) => (
    <TimePicker
      key={panelNonce}
      value={staged.draft}
      onValueChange={staged.setDraft}
      resetValue={DEFAULT_ADAPTIVE_TIME}
      hourCycle={hourCycle}
      locale={locale}
      minuteStep={15}
    >
      <TimePickerPanel className="w-full">
        <div className="flex flex-col gap-3 p-3">
          <TimePickerPresets
            layout="rail"
            aria-label={`Adaptive Time Picker ${surfaceLabel} presets`}
          >
            {ADAPTIVE_TIME_PRESETS.map((preset) => (
              <TimePickerPreset key={preset} value={preset}>
                {formatDisplayTime(preset, {
                  granularity: "minute",
                  hourCycle,
                  locale,
                })}
              </TimePickerPreset>
            ))}
          </TimePickerPresets>
          <TimePickerInput
            aria-label={`Adaptive Time Picker ${surfaceLabel} input`}
          />
          {timeView === "columns" ? (
            <TimePickerColumns className={columnsClassName} />
          ) : timeView === "list" ? (
            <TimePickerList
              aria-label={`Adaptive Time Picker ${surfaceLabel} list`}
            />
          ) : (
            <TimePickerSlots className="grid-cols-3 sm:grid-cols-4" />
          )}
          <div className="flex items-center justify-between gap-2 pt-1">
            <TimePickerNow />
            <Badge variant="secondary">
              <span className="tabular-nums">
                Draft: {staged.draft ?? "null"}
              </span>
            </Badge>
          </div>
        </div>
      </TimePickerPanel>
    </TimePicker>
  )

  const trigger = (
    <Button
      type="button"
      variant="outline"
      data-testid="adaptive-time-picker-trigger"
      className="w-full justify-start"
    >
      <ClockIcon data-icon="inline-start" aria-hidden="true" />
      <span className="tabular-nums">{formatTimeLabel(staged.committed)}</span>
    </Button>
  )

  return (
    <div
      data-testid="adaptive-time-picker-card"
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4"
    >
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold text-foreground">
          Composed Time Picker
        </h4>
        <p className="text-xs text-muted-foreground">
          Pass 1: Columns swipe-ignore=&quot;y&quot;, coarse &gt;= 16 px input,
          numeric/text inputMode, and Selection Commit.
        </p>
      </div>

      <ComposedAdaptiveOverlayShell
        overlay={overlay}
        testIdPrefix="adaptive-time-picker"
        title="Adaptive Time Picker"
        drawerDescription={
          <>
            Staged Wall Time panel inside DrawerKeyboardShell (edge:{" "}
            {drawerEdge}).
          </>
        }
        popoverDescription="Native Surface Popover sharing the same Staged Draft."
        popoverContentClassName="w-80 max-w-full"
        drawerEdge={drawerEdge}
        oskChoice={oskChoice}
        oskInsetPx={oskInsetPx}
        trigger={trigger}
        onOskChoiceChange={onOskChoiceChange}
        onSurfaceModeChange={onSurfaceModeChange}
        onClear={handleClear}
        onReset={handleReset}
        onCancel={handleCancel}
        onApply={handleApply}
        renderBody={renderPickerBody}
      />

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="secondary" data-testid="adaptive-time-picker-committed">
          <span className="tabular-nums">
            Committed: {staged.committed ?? "null"}
          </span>
        </Badge>
        <Badge variant="outline" data-testid="adaptive-time-picker-draft">
          <span className="tabular-nums">Draft: {staged.draft ?? "null"}</span>
        </Badge>
      </div>
    </div>
  )
}

function ComposedAdaptiveTimeRangePickerCard({
  drawerEdge,
  timeView,
  hourCycle,
  locale,
  scrollSnap,
  oskChoice,
  oskInsetPx,
  onOskChoiceChange,
  onSurfaceModeChange,
}: ComposedPickerSharedProps) {
  const staged = useStagedValue<CompleteTimeRange | null>({
    defaultValue: DEFAULT_ADAPTIVE_RANGE,
    isEqual: isRangeEqual,
  })
  const overlay = staged.bindOverlay(
    useAdaptiveOverlay({ nativeSurface: "popover" }),
  )
  const [panelNonce, setPanelNonce] = useState(0)

  const columnsClassName =
    scrollSnap === "proximity"
      ? "[--time-picker-scroll-snap:y_proximity]"
      : undefined
  const formatBound = (t: string) =>
    formatDisplayTime(t, { granularity: "minute", hourCycle, locale })

  const handleClear = () => {
    staged.setDraft(null)
    setPanelNonce((n) => n + 1)
  }
  const handleReset = () => {
    staged.setDraft(DEFAULT_ADAPTIVE_RANGE)
    setPanelNonce((n) => n + 1)
  }
  const handleCancel = () => {
    staged.discard()
    overlay.close()
  }
  const handleApply = () => {
    staged.commit()
    overlay.close()
  }

  const renderBoundView = (bound: "from" | "to", surfaceLabel: string) => (
    <div className="flex flex-col gap-3 pt-2">
      <TimeRangePickerInput
        bound={bound}
        aria-label={`Adaptive Time Range Picker ${surfaceLabel} ${bound} input`}
      />
      {timeView === "columns" ? (
        <TimeRangePickerColumns bound={bound} className={columnsClassName} />
      ) : timeView === "list" ? (
        <TimeRangePickerList
          bound={bound}
          aria-label={`Adaptive Time Range Picker ${surfaceLabel} ${bound} list`}
        />
      ) : (
        <TimeRangePickerSlots
          bound={bound}
          className="grid-cols-3 sm:grid-cols-4"
        />
      )}
    </div>
  )

  const renderPickerBody = (surfaceLabel: string) => (
    <TimeRangePicker
      key={panelNonce}
      value={staged.draft}
      onValueChange={staged.setDraft}
      resetValue={DEFAULT_ADAPTIVE_RANGE}
      hourCycle={hourCycle}
      locale={locale}
      minuteStep={15}
      durationPolicy="preserve"
      allowOvernight
    >
      <TimeRangePickerPanel className="w-full">
        <div className="flex flex-col gap-3 p-3">
          <TimeRangePickerPresets
            layout="rail"
            aria-label={`Adaptive Time Range Picker ${surfaceLabel} presets`}
          >
            <TimeRangePickerDurationPreset durationSeconds={1800}>
              30 min
            </TimeRangePickerDurationPreset>
            <TimeRangePickerDurationPreset durationSeconds={3600}>
              1 h
            </TimeRangePickerDurationPreset>
            <TimeRangePickerDurationPreset durationSeconds={7200}>
              2 h
            </TimeRangePickerDurationPreset>
            <TimeRangePickerPreset value={ADAPTIVE_MORNING_RANGE}>
              {formatBound(ADAPTIVE_MORNING_RANGE.from)}–
              {formatBound(ADAPTIVE_MORNING_RANGE.to)}
            </TimeRangePickerPreset>
            <TimeRangePickerPreset value={ADAPTIVE_AFTERNOON_RANGE}>
              {formatBound(ADAPTIVE_AFTERNOON_RANGE.from)}–
              {formatBound(ADAPTIVE_AFTERNOON_RANGE.to)}
            </TimeRangePickerPreset>
            <TimeRangePickerPreset value={ADAPTIVE_OVERNIGHT_RANGE}>
              {formatBound(ADAPTIVE_OVERNIGHT_RANGE.from)}–
              {formatBound(ADAPTIVE_OVERNIGHT_RANGE.to)} (+1d)
            </TimeRangePickerPreset>
          </TimeRangePickerPresets>

          <TimeRangePickerTabs>
            <TimeRangePickerTabsList>
              <TimeRangePickerTab bound="from" />
              <TimeRangePickerTab bound="to" />
            </TimeRangePickerTabsList>
            <TimeRangePickerTabPanel bound="from">
              {renderBoundView("from", surfaceLabel)}
            </TimeRangePickerTabPanel>
            <TimeRangePickerTabPanel bound="to">
              {renderBoundView("to", surfaceLabel)}
            </TimeRangePickerTabPanel>
          </TimeRangePickerTabs>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <TimeRangePickerNow />
            <TimeRangePickerDuration placeholder="—" />
          </div>
        </div>
      </TimeRangePickerPanel>
    </TimeRangePicker>
  )

  const trigger = (
    <Button
      type="button"
      variant="outline"
      data-testid="adaptive-time-range-picker-trigger"
      className="w-full justify-start"
    >
      <ClockIcon data-icon="inline-start" aria-hidden="true" />
      <span className="truncate tabular-nums">
        {staged.committed !== null
          ? formatRangeSummary(staged.committed, hourCycle, locale)
          : "Pick time range"}
      </span>
    </Button>
  )

  return (
    <div
      data-testid="adaptive-time-range-picker-card"
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4"
    >
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold text-foreground">
          Composed Time Range Picker
        </h4>
        <p className="text-xs text-muted-foreground">
          Pass 1: Horizontal Presets rail
          (data-base-ui-swipe-ignore=&quot;x&quot;), 44 px Start/End tabs,
          Sticky Duration, and +1d overnight badges.
        </p>
      </div>

      <ComposedAdaptiveOverlayShell
        overlay={overlay}
        testIdPrefix="adaptive-time-range-picker"
        title="Adaptive Time Range Picker"
        drawerDescription="Horizontal Presets rail, Start/End tabs, and overnight (+1d) support inside DrawerKeyboardShell."
        popoverDescription="Native Surface Popover sharing the same Staged Draft."
        popoverContentClassName="w-96 max-w-full"
        drawerEdge={drawerEdge}
        oskChoice={oskChoice}
        oskInsetPx={oskInsetPx}
        trigger={trigger}
        onOskChoiceChange={onOskChoiceChange}
        onSurfaceModeChange={onSurfaceModeChange}
        onClear={handleClear}
        onReset={handleReset}
        onCancel={handleCancel}
        onApply={handleApply}
        renderBody={renderPickerBody}
      />

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge
          variant="secondary"
          data-testid="adaptive-time-range-picker-committed"
        >
          <span className="tabular-nums">
            Committed:{" "}
            {staged.committed !== null
              ? `${staged.committed.from} – ${staged.committed.to}`
              : "null"}
          </span>
        </Badge>
        <Badge variant="outline" data-testid="adaptive-time-range-picker-draft">
          <span className="tabular-nums">
            Draft:{" "}
            {staged.draft !== null
              ? `${staged.draft.from} – ${staged.draft.to}`
              : "null"}
          </span>
        </Badge>
      </div>
    </div>
  )
}

interface ComposedDateTimeCardProps extends ComposedPickerSharedProps {
  readonly scenario: AdaptiveDstScenario
}

function ComposedAdaptiveDateTimePickerCard({
  scenario,
  drawerEdge,
  timeView,
  hourCycle,
  locale,
  scrollSnap,
  oskChoice,
  oskInsetPx,
  onOskChoiceChange,
  onSurfaceModeChange,
}: ComposedDateTimeCardProps) {
  const [scenarioBaseline, setScenarioBaseline] = useState<{
    readonly scenarioId: AdaptiveDstScenarioId
    readonly value: Date | undefined
  }>(() => ({
    scenarioId: scenario.id,
    value: buildScenarioInstant(scenario),
  }))

  let committedValue = scenarioBaseline.value
  if (scenarioBaseline.scenarioId !== scenario.id) {
    const nextInstant = buildScenarioInstant(scenario)
    setScenarioBaseline({ scenarioId: scenario.id, value: nextInstant })
    committedValue = nextInstant
  }

  const staged = useStagedValue<Date | undefined>({
    value: committedValue,
    onValueChange: (next) =>
      setScenarioBaseline({ scenarioId: scenario.id, value: next }),
    isEqual: isDateEqual,
  })
  const overlay = staged.bindOverlay(
    useAdaptiveOverlay({ nativeSurface: "popover" }),
  )
  const [panelNonce, setPanelNonce] = useState(0)

  const columnsClassName =
    scrollSnap === "proximity"
      ? "[--time-picker-scroll-snap:y_proximity]"
      : undefined

  const handleClear = () => {
    staged.setDraft(undefined)
    setPanelNonce((n) => n + 1)
  }
  const handleReset = () => {
    staged.setDraft(buildScenarioInstant(scenario))
    setPanelNonce((n) => n + 1)
  }
  const handleCancel = () => {
    staged.discard()
    overlay.close()
  }
  const handleApply = () => {
    staged.commit()
    overlay.close()
  }

  const renderDateTimeBody = (
    surfaceLabel: string,
    horizontal: boolean,
  ): ReactNode => (
    <DateTimePicker
      key={`${scenario.id}-${panelNonce}`}
      value={staged.draft}
      onValueChange={staged.setDraft}
      timeZone={scenario.zone}
      dstDisambiguation="compatible"
      hourCycle={hourCycle}
      locale={locale ?? "en-US"}
      minuteStep={15}
    >
      <DateTimePickerPanel className="w-full">
        <div className="flex flex-col gap-3 p-3">
          <DateTimeDstInspector
            testId="adaptive-datetime-dst-inspector"
            showSurfaceBadge={false}
          />
          <DateTimePickerPresets
            layout="rail"
            aria-label={`Adaptive DateTime Picker ${surfaceLabel} presets`}
          >
            <DateTimePickerPreset
              resolveOnSelect={({ todayParts, timeZone: tz }) =>
                buildZoneDayInstant(todayParts, 9, 0, tz ?? scenario.zone)
              }
            >
              Today {formatDisplayTime("09:00", { hourCycle, locale })}
            </DateTimePickerPreset>
            <DateTimePickerPreset
              resolveOnSelect={({ todayParts, timeZone: tz }) =>
                buildZoneDayInstant(todayParts, 17, 0, tz ?? scenario.zone)
              }
            >
              Today {formatDisplayTime("17:00", { hourCycle, locale })}
            </DateTimePickerPreset>
          </DateTimePickerPresets>
          <div
            className={cn(
              "flex gap-3",
              horizontal ? "flex-col md:flex-row" : "flex-col",
            )}
          >
            <DateTimePickerCalendar />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <DateTimePickerTimeInput
                aria-label={`Adaptive DateTime Picker ${surfaceLabel} time input`}
              />
              {timeView === "columns" ? (
                <DateTimePickerTimeColumns className={columnsClassName} />
              ) : timeView === "list" ? (
                <DateTimePickerTimeList
                  aria-label={`Adaptive DateTime Picker ${surfaceLabel} time list`}
                />
              ) : (
                <DateTimePickerTimeSlots className="grid-cols-3 sm:grid-cols-4" />
              )}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <DateTimePickerNow />
            <Badge variant="outline">{scenario.zone}</Badge>
          </div>
        </div>
      </DateTimePickerPanel>
    </DateTimePicker>
  )

  const trigger = (
    <Button
      type="button"
      variant="outline"
      data-testid="adaptive-datetime-picker-trigger"
      className="w-full justify-start"
    >
      <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
      <span className="truncate tabular-nums">
        {staged.committed !== undefined
          ? formatDateTimeSummary(
              staged.committed,
              scenario.zone,
              hourCycle,
              locale,
            )
          : "Pick date & time"}
      </span>
    </Button>
  )

  return (
    <div
      data-testid="adaptive-datetime-picker-card"
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4"
    >
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold text-foreground">
          Composed DateTime Picker (DST)
        </h4>
        <p className="text-xs text-muted-foreground">
          Pass 2: Single-scroll DrawerKeyboardShellBody, 44×44 coarse Calendar
          cells, DST Disambiguation, and safe-area clearance.
        </p>
      </div>

      <ComposedAdaptiveOverlayShell
        overlay={overlay}
        testIdPrefix="adaptive-datetime-picker"
        title="Adaptive DateTime Picker"
        drawerDescription={scenario.notes}
        popoverDescription={scenario.notes}
        popoverContentClassName="w-auto max-w-full"
        drawerEdge={drawerEdge}
        oskChoice={oskChoice}
        oskInsetPx={oskInsetPx}
        trigger={trigger}
        onOskChoiceChange={onOskChoiceChange}
        onSurfaceModeChange={onSurfaceModeChange}
        onClear={handleClear}
        onReset={handleReset}
        onCancel={handleCancel}
        onApply={handleApply}
        renderBody={(surface) =>
          renderDateTimeBody(surface, surface === "popover")
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge
          variant="secondary"
          data-testid="adaptive-datetime-picker-committed"
        >
          <span className="tabular-nums">
            Committed:{" "}
            {formatDateTimeSummary(
              staged.committed,
              scenario.zone,
              hourCycle,
              locale,
            )}
          </span>
        </Badge>
        <Badge variant="outline">{scenario.zone}</Badge>
      </div>
    </div>
  )
}

export interface AdaptiveDrawerCompositionSectionProps {
  readonly oskChoice: VirtualKeyboardInsetChoice
  readonly oskInsetPx: number
  readonly onOskChoiceChange: (next: VirtualKeyboardInsetChoice) => void
}

export function AdaptiveDrawerCompositionSection({
  oskChoice,
  oskInsetPx,
  onOskChoiceChange,
}: AdaptiveDrawerCompositionSectionProps) {
  const [surfaceMode, setSurfaceMode] = useState<AdaptiveSurfaceMode>("drawer")
  const [drawerEdge, setDrawerEdge] =
    useState<AdaptiveDrawerEdgeChoice>("bottom")
  const [timeView, setTimeView] = useState<AdaptiveTimeViewChoice>("columns")
  const [hourCycleChoice, setHourCycleChoice] =
    useState<AdaptiveHourCycleChoice>("12")
  const [scrollSnap, setScrollSnap] = useState<AdaptiveScrollSnapChoice>("off")
  const [dstScenarioId, setDstScenarioId] =
    useState<AdaptiveDstScenarioId>("fall-back")

  const hourCycle: TimeHourCycle = hourCycleChoice === "12" ? 12 : 24
  const locale = hourCycle === 12 ? "en-US" : undefined
  const activeScenario =
    DST_SCENARIO_BY_ID.get(dstScenarioId) ?? DST_SCENARIOS[0]!

  const simulatedBreakpoints =
    surfaceMode === "drawer"
      ? FORCE_DRAWER_BREAKPOINTS
      : surfaceMode === "popover"
        ? FORCE_POPOVER_BREAKPOINTS
        : AUTO_MD_BREAKPOINTS
  const ssrBreakpoint: AdaptivePreviewTier =
    surfaceMode === "popover" ? "desktop" : "base"

  const sharedProps: ComposedPickerSharedProps = {
    drawerEdge,
    timeView,
    hourCycle,
    locale,
    scrollSnap,
    oskChoice,
    oskInsetPx,
    onOskChoiceChange,
    onSurfaceModeChange: setSurfaceMode,
  }

  return (
    <section
      aria-label="Time Pickers Playground — Adaptive DrawerKeyboardShell composition"
      data-testid="adaptive-drawer-composition-section"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
          <LayersIcon className="size-4" aria-hidden="true" />
          Adaptive Drawer Composition (DrawerKeyboardShell)
        </h2>
        <p className="text-xs text-muted-foreground">
          Canonical ADR-0019 composition pairing Adaptive, useAdaptiveOverlay,
          useStagedValue, unmodified stock Drawer, and DrawerKeyboardShell
          around standalone TimePicker, TimeRangePicker, and DateTimePicker
          panels. Connected live to the VirtualKeyboardProvider Simulator above.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h3>Composed Temporal Pickers</h3>
          </CardTitle>
          <CardDescription>
            Open any picker below in DrawerKeyboardShell to verify live
            --drawer-keyboard-inset ({oskInsetPx}px) bottom clearance, swipe
            isolation, Selection Commit, and live Surface Swap to Popover.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Surface preview
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground adaptive surface mode"
                  value={surfaceMode}
                  options={SURFACE_MODE_OPTIONS}
                  wrap
                  onValueChange={setSurfaceMode}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Drawer Edge Direction
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground adaptive drawer edge"
                  value={drawerEdge}
                  options={DRAWER_EDGE_OPTIONS}
                  onValueChange={setDrawerEdge}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Time View
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground adaptive time view"
                  value={timeView}
                  options={TIME_VIEW_OPTIONS}
                  onValueChange={setTimeView}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Hour Cycle
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground adaptive hour cycle"
                  value={hourCycleChoice}
                  options={HOUR_CYCLE_OPTIONS}
                  onValueChange={setHourCycleChoice}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Columns scroll snap
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground adaptive scroll snap"
                  value={scrollSnap}
                  options={SCROLL_SNAP_OPTIONS}
                  onValueChange={setScrollSnap}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  DateTime DST scenario
                </span>
                <OptionGroup
                  ariaLabel="Time Pickers Playground adaptive DST scenario"
                  value={dstScenarioId}
                  options={DST_SCENARIO_OPTIONS}
                  wrap
                  onValueChange={setDstScenarioId}
                />
              </div>
            </div>

            <ResponsiveProvider
              breakpoints={simulatedBreakpoints}
              defaultResponsive={PREVIEW_DEFAULT_RESPONSIVE}
              ssrBreakpoint={ssrBreakpoint}
            >
              <div
                data-testid="adaptive-drawer-composition-stage"
                className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-muted/20 p-4 lg:grid-cols-3"
              >
                <ComposedAdaptiveTimePickerCard {...sharedProps} />
                <ComposedAdaptiveTimeRangePickerCard {...sharedProps} />
                <ComposedAdaptiveDateTimePickerCard
                  {...sharedProps}
                  scenario={activeScenario}
                />
              </div>
            </ResponsiveProvider>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
