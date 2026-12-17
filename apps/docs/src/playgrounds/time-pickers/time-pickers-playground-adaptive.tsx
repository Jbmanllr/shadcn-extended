"use client"

import { useState, type ReactNode } from "react"
import { Time, type ZonedDateTime } from "@internationalized/date"
import { ArrowLeftRightIcon } from "lucide-react"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardDescription,
  CardTitle,
} from "@/components/ui/card"
import {
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerCalendar,
  DateTimePickerCancel,
  DateTimePickerClear,
  DateTimePickerOccurrence,
  DateTimePickerPanel,
  DateTimePickerReset,
  DateTimePickerTimeField,
  DateTimePickerTimeWheel,
  DateTimePickerValue,
} from "@/components/ui/shadcn-extended/date-time-picker"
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
} from "@/components/ui/shadcn-extended/drawer-keyboard-shell"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerClear,
  TimePickerField,
  TimePickerPanel,
  TimePickerReset,
  TimePickerSlots,
  TimePickerValue,
  TimePickerWheel,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerClear,
  TimeRangePickerField,
  TimeRangePickerPanel,
  TimeRangePickerReset,
  TimeRangePickerSlots,
  TimeRangePickerValue,
  TimeRangePickerWheel,
  type TimeRange,
} from "@/components/ui/shadcn-extended/time-range-picker"
import {
  useAdaptiveOverlay,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"
import {
  edgeToDrawerSwipeDirection,
  type EdgeDirection,
} from "@/lib/runtime-primitives"
import { responsiveBreakpoints } from "@/lib/responsive-config"
import { OptionGroup, type OptionGroupItem } from "../option-group"
import { repeatedTime } from "./time-pickers-playground-datetime"

export type VirtualKeyboardInsetChoice = "0" | "280" | "320"

type AdaptiveSurfaceMode = "drawer" | "auto" | "popover"
type AdaptiveDrawerEdgeChoice = Extract<EdgeDirection, "bottom" | "right">
type AdaptivePreviewTier = "base" | "desktop"
type AdaptiveTimeControl = "slots" | "wheel"

const FORCE_DRAWER_BREAKPOINTS = Object.freeze({
  desktop: "99999px",
})

const AUTO_MD_BREAKPOINTS = Object.freeze({
  desktop: responsiveBreakpoints.md,
})

const FORCE_POPOVER_BREAKPOINTS = Object.freeze({
  desktop: "1px",
})

const PREVIEW_DEFAULT_RESPONSIVE = Object.freeze({
  desktop: "native" as const,
})

const SURFACE_MODE_OPTIONS: readonly OptionGroupItem<AdaptiveSurfaceMode>[] = [
  { value: "drawer", label: "DrawerKeyboardShell" },
  { value: "auto", label: "Automatic" },
  { value: "popover", label: "Popover (Native)" },
]

const DRAWER_EDGE_OPTIONS: readonly OptionGroupItem<AdaptiveDrawerEdgeChoice>[] =
  [
    { value: "bottom", label: "Bottom" },
    { value: "right", label: "Right" },
  ]

const COMPACT_OSK_OPTIONS: readonly OptionGroupItem<VirtualKeyboardInsetChoice>[] =
  [
    { value: "0", label: "0px" },
    { value: "280", label: "280px" },
    { value: "320", label: "320px" },
  ]

const ADAPTIVE_TIME_CONTROL_OPTIONS: readonly OptionGroupItem<AdaptiveTimeControl>[] =
  [
    { value: "slots", label: "Slots" },
    { value: "wheel", label: "Wheel" },
  ]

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

export interface AdaptiveDrawerCompositionSectionProps {
  readonly oskChoice: VirtualKeyboardInsetChoice
  readonly oskInsetPx: number
  readonly onOskChoiceChange: (next: VirtualKeyboardInsetChoice) => void
}

interface SurfaceProps extends AdaptiveDrawerCompositionSectionProps {
  readonly drawerEdge: AdaptiveDrawerEdgeChoice
  readonly timeControl: AdaptiveTimeControl
  readonly onSurfaceModeChange: (mode: AdaptiveSurfaceMode) => void
}

interface EditorProps extends SurfaceProps {
  readonly overlay: UseAdaptiveOverlayResult<"popover">
  readonly testIdPrefix: string
  readonly title: string
  readonly triggerValue: ReactNode
  readonly committed: string
  readonly children: ReactNode
  readonly Clear: typeof TimePickerClear
  readonly Reset: typeof TimePickerReset
  readonly Cancel: typeof TimePickerCancel
  readonly Apply: typeof TimePickerApply
}

function AdaptiveEditor({
  overlay,
  testIdPrefix,
  title,
  triggerValue,
  committed,
  children,
  Clear,
  Reset,
  Cancel,
  Apply,
  onSurfaceModeChange,
  ...settings
}: EditorProps) {
  const trigger = (
    <Button
      type="button"
      className="min-h-11 max-w-full"
      variant="outline"
      data-testid={testIdPrefix + "-trigger"}
    >
      {triggerValue}
    </Button>
  )
  const toolbar = (surface: "drawer" | "popover") => (
    <AdaptiveOverlayToolbar
      {...settings}
      testIdPrefix={testIdPrefix}
      ariaPrefix={title}
      surface={surface}
      onSwapSurface={() =>
        onSurfaceModeChange(surface === "drawer" ? "popover" : "drawer")
      }
    />
  )
  const actions = (
    <div className="flex flex-wrap items-center gap-1">
      <Clear size="sm" data-testid={testIdPrefix + "-clear"} />
      <Reset size="sm" data-testid={testIdPrefix + "-reset"} />
      <Cancel
        size="sm"
        className="ms-auto"
        data-testid={testIdPrefix + "-cancel"}
      />
      <Apply size="sm" data-testid={testIdPrefix + "-apply"} />
    </div>
  )
  const description = "Switch surfaces while editing. Apply saves your choice."
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <Adaptive<AdaptivePreviewTier>
        overlay={overlay}
        base={
          <Drawer
            {...overlay.root}
            swipeDirection={edgeToDrawerSwipeDirection(settings.drawerEdge)}
            showSwipeHandle
          >
            <DrawerTrigger {...overlay.trigger} render={trigger} />
            <DrawerKeyboardShell
              {...overlay.content}
              edge={settings.drawerEdge}
              data-testid={testIdPrefix + "-drawer"}
            >
              <DrawerHeader>
                <DrawerTitle>{title}</DrawerTitle>
                <DrawerDescription>{description}</DrawerDescription>
                {toolbar("drawer")}
              </DrawerHeader>
              <DrawerKeyboardShellBody>{children}</DrawerKeyboardShellBody>
              <DrawerFooter>{actions}</DrawerFooter>
            </DrawerKeyboardShell>
          </Drawer>
        }
        desktop={
          <Popover {...overlay.root}>
            <PopoverTrigger {...overlay.trigger} render={trigger} />
            <PopoverContent
              {...overlay.content}
              align="start"
              data-testid={testIdPrefix + "-popover"}
              className="max-h-[var(--available-height)] w-96 max-w-[90vw] overflow-auto"
            >
              <PopoverHeader>
                <PopoverTitle>{title}</PopoverTitle>
                <PopoverDescription>{description}</PopoverDescription>
              </PopoverHeader>
              {toolbar("popover")}
              {children}
              {actions}
            </PopoverContent>
          </Popover>
        }
      />
      <output
        className="font-mono text-xs wrap-anywhere text-muted-foreground"
        data-testid={testIdPrefix + "-committed"}
      >
        {committed}
      </output>
    </div>
  )
}

const options = [
  new Time(9),
  new Time(9, 30),
  new Time(10),
  new Time(11),
  new Time(12, 30),
  new Time(17, 45),
]
const initialRange = { start: new Time(9, 30), end: new Time(11) }
const settings = {
  hourCycle: 24,
  locale: "en-GB",
  commitMode: "staged",
  closeOnSelect: false,
} as const

function AdaptiveTime(props: SurfaceProps) {
  const overlay = useAdaptiveOverlay({ nativeSurface: "popover" })
  const [time, setTime] = useState<Time | null>(options[1]!)
  return (
    <TimePicker
      {...settings}
      defaultValue={options[1]!}
      value={time}
      onValueChange={setTime}
      open={overlay.open}
      onOpenChange={overlay.setOpen}
    >
      <AdaptiveEditor
        {...props}
        overlay={overlay}
        title="Adaptive Time Picker"
        testIdPrefix="adaptive-time-picker"
        triggerValue={<TimePickerValue placeholder="Choose a time" />}
        committed={time?.toString() ?? "—"}
        Clear={TimePickerClear}
        Reset={TimePickerReset}
        Cancel={TimePickerCancel}
        Apply={TimePickerApply}
      >
        <TimePickerPanel>
          <TimePickerField aria-label="Appointment" />
          {props.timeControl === "wheel" ? (
            <TimePickerWheel aria-label="Appointment wheel" />
          ) : (
            <TimePickerSlots
              items={options}
              aria-label="Available appointments"
            />
          )}
        </TimePickerPanel>
      </AdaptiveEditor>
    </TimePicker>
  )
}

function AdaptiveRange(props: SurfaceProps) {
  const overlay = useAdaptiveOverlay({ nativeSurface: "popover" })
  const [range, setRange] = useState<TimeRange | null>(initialRange)
  return (
    <TimeRangePicker
      {...settings}
      defaultValue={initialRange}
      value={range}
      onValueChange={setRange}
      open={overlay.open}
      onOpenChange={overlay.setOpen}
    >
      <AdaptiveEditor
        {...props}
        overlay={overlay}
        title="Adaptive Time Range"
        testIdPrefix="adaptive-time-range-picker"
        triggerValue={<TimeRangePickerValue placeholder="Choose a shift" />}
        committed={
          range
            ? range.start.toString().slice(0, 5) +
              " – " +
              range.end.toString().slice(0, 5)
            : "—"
        }
        Clear={TimeRangePickerClear}
        Reset={TimeRangePickerReset}
        Cancel={TimeRangePickerCancel}
        Apply={TimeRangePickerApply}
      >
        <TimeRangePickerPanel>
          <TimeRangePickerField bound="start" aria-label="Start" />
          {props.timeControl === "wheel" ? (
            <TimeRangePickerWheel bound="start" aria-label="Start wheel" />
          ) : (
            <TimeRangePickerSlots
              bound="start"
              items={options}
              aria-label="Start time"
            />
          )}
          <TimeRangePickerField bound="end" aria-label="End" />
          {props.timeControl === "wheel" ? (
            <TimeRangePickerWheel bound="end" aria-label="End wheel" />
          ) : (
            <TimeRangePickerSlots
              bound="end"
              items={options}
              aria-label="End time"
            />
          )}
        </TimeRangePickerPanel>
      </AdaptiveEditor>
    </TimeRangePicker>
  )
}

function AdaptiveMeeting(props: SurfaceProps) {
  const overlay = useAdaptiveOverlay({ nativeSurface: "popover" })
  const [meeting, setMeeting] = useState<ZonedDateTime | null>(repeatedTime)
  return (
    <DateTimePicker
      {...settings}
      timeZone={repeatedTime.timeZone}
      defaultValue={repeatedTime}
      value={meeting}
      onValueChange={setMeeting}
      open={overlay.open}
      onOpenChange={overlay.setOpen}
    >
      <AdaptiveEditor
        {...props}
        overlay={overlay}
        title="Adaptive Date and Time"
        testIdPrefix="adaptive-datetime-picker"
        triggerValue={<DateTimePickerValue placeholder="Choose a meeting" />}
        committed={meeting?.toAbsoluteString() ?? "—"}
        Clear={DateTimePickerClear}
        Reset={DateTimePickerReset}
        Cancel={DateTimePickerCancel}
        Apply={DateTimePickerApply}
      >
        <DateTimePickerPanel>
          <DateTimePickerCalendar />
          <DateTimePickerTimeField aria-label="Paris time" />
          {props.timeControl === "wheel" && (
            <DateTimePickerTimeWheel aria-label="Paris time wheel" />
          )}
          <DateTimePickerOccurrence />
        </DateTimePickerPanel>
      </AdaptiveEditor>
    </DateTimePicker>
  )
}

export function AdaptiveDrawerCompositionSection(
  props: AdaptiveDrawerCompositionSectionProps,
) {
  const [surfaceMode, setSurfaceMode] = useState<AdaptiveSurfaceMode>("drawer")
  const [drawerEdge, setDrawerEdge] =
    useState<AdaptiveDrawerEdgeChoice>("bottom")
  const [timeControl, setTimeControl] = useState<AdaptiveTimeControl>("slots")
  const breakpoints =
    surfaceMode === "drawer"
      ? FORCE_DRAWER_BREAKPOINTS
      : surfaceMode === "popover"
        ? FORCE_POPOVER_BREAKPOINTS
        : AUTO_MD_BREAKPOINTS
  const sharedProps = {
    ...props,
    drawerEdge,
    timeControl,
    onSurfaceModeChange: setSurfaceMode,
  }
  return (
    <Card data-testid="adaptive-drawer-composition-section">
      <CardHeader>
        <CardTitle>
          <h2>Adaptive pickers</h2>
        </CardTitle>
        <CardDescription>
          Each picker owns one draft above Adaptive. Open a picker and switch
          surfaces before applying. Automatic mode uses a Drawer below 48rem.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap gap-3">
            <OptionGroup
              ariaLabel="Picker surface"
              value={surfaceMode}
              options={SURFACE_MODE_OPTIONS}
              wrap
              onValueChange={setSurfaceMode}
            />
            <OptionGroup
              ariaLabel="Drawer edge"
              value={drawerEdge}
              options={DRAWER_EDGE_OPTIONS}
              onValueChange={setDrawerEdge}
            />
            <OptionGroup
              ariaLabel="Adaptive time control"
              value={timeControl}
              options={ADAPTIVE_TIME_CONTROL_OPTIONS}
              onValueChange={setTimeControl}
            />
          </div>
          <ResponsiveProvider
            breakpoints={breakpoints}
            defaultResponsive={PREVIEW_DEFAULT_RESPONSIVE}
            ssrBreakpoint={surfaceMode === "popover" ? "desktop" : "base"}
          >
            <div className="grid gap-4 lg:grid-cols-3">
              <AdaptiveTime {...sharedProps} />
              <AdaptiveRange {...sharedProps} />
              <AdaptiveMeeting {...sharedProps} />
            </div>
          </ResponsiveProvider>
        </div>
      </CardContent>
    </Card>
  )
}
