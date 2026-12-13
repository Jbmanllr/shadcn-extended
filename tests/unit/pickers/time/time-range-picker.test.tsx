import type { ReactNode } from "react"
import { Field } from "@base-ui/react/field"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { withMockedPopoverContent } from "../../../setup/popover-content-mock"

import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerClear,
  TimeRangePickerColumn,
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
  TimeRangePickerSlot,
  TimeRangePickerSlots,
  TimeRangePickerTab,
  TimeRangePickerTabPanel,
  TimeRangePickerTabs,
  TimeRangePickerTabsList,
  TimeRangePickerTitle,
  TimeRangePickerTrigger,
  TimeRangePickerValue,
  useTimeRangePicker,
  type TimeRangeSlotDescriptor,
} from "@/components/ui/shadcn-extended/time-range-picker"
import {
  TimeRangePickerRootBase,
  type UseTimeRangePickerResult,
} from "@/components/ui/shadcn-extended/time-range-picker-base"
import { enumerateGridTimes } from "@shadcn-extended/time/grid"
import {
  DEFAULT_TIME_RANGE_PICKER_LABELS,
  computeAppliedDurationRange,
  computeStickyDurationTarget,
  computeValidatedTimeRangeDuration,
  createTimeRangeGridSet,
  deriveTimeRangeToGrid,
  evaluateTimeRangeSlotState,
  formatDuration,
  isCompleteTimeRangeValid,
  parseTimeRangeParts,
  resolveBoundRangeTransition,
  resolveExternalRangeEnterAction,
  resolveTimeRangeSlotDisplayMeta,
  resolveTwoClickSlotTransition,
} from "@shadcn-extended/time/range"

describe("TimeRangePicker Node SSR & contract", () => {
  it("renders Trigger, Value, Duration, dual 24h hidden proxies, and locale formatting in SSR", () => {
    const html24 = renderToString(
      <TimeRangePicker
        defaultValue={{ from: "09:00", to: "10:30" }}
        startName="shiftStart"
        endName="shiftEnd"
      >
        <TimeRangePickerTrigger>
          <TimeRangePickerValue placeholder="Pick range" />
          <TimeRangePickerDuration />
        </TimeRangePickerTrigger>
        <TimeRangePickerContent>
          <TimeRangePickerTabs>
            <TimeRangePickerTabsList />
            <TimeRangePickerTabPanel bound="from">
              <TimeRangePickerColumns />
            </TimeRangePickerTabPanel>
            <TimeRangePickerTabPanel bound="to">
              <TimeRangePickerColumns />
            </TimeRangePickerTabPanel>
          </TimeRangePickerTabs>
        </TimeRangePickerContent>
      </TimeRangePicker>,
    )

    expect(html24).toContain("09:00")
    expect(html24).toContain("10:30")
    expect(html24).toContain("1 h 30 min")
    expect(html24).toContain('data-time-range-picker-part="trigger"')
    expect(html24).not.toContain('data-slot="time-range-picker-trigger"')
    expect(html24).toContain('data-slot="time-range-picker-value"')
    expect(html24).toContain('data-slot="time-range-picker-duration"')
    expect(html24).toContain('data-slot="time-range-picker-field-from"')
    expect(html24).toContain('data-slot="time-range-picker-field-to"')
    expect(html24).toContain('name="shiftStart"')
    expect(html24).toContain('name="shiftEnd"')
    expect(html24).toContain('value="09:00"')
    expect(html24).toContain('value="10:30"')
    expect(html24).not.toContain('aria-live="polite"')

    const html12 = renderToString(
      <TimeRangePicker
        defaultValue={{ from: "09:00", to: "14:30" }}
        locale="en-US"
        hourCycle={12}
        startName="s"
        endName="e"
      >
        <TimeRangePickerTrigger>
          <TimeRangePickerValue />
        </TimeRangePickerTrigger>
      </TimeRangePicker>,
    )

    expect(html12).toContain("09:00 AM")
    expect(html12).toContain("02:30 PM")
    expect(html12).toContain('value="09:00"')
    expect(html12).toContain('value="14:30"')
  })

  it("renders controlled partial input with bound + separator + placeholder, data-incomplete, and empty hidden proxies", () => {
    const partialFromHtml = renderToString(
      <TimeRangePicker
        value={{ from: "09:00", to: null }}
        startName="start"
        endName="end"
      >
        <TimeRangePickerTrigger>
          <TimeRangePickerValue placeholder="End time" />
        </TimeRangePickerTrigger>
      </TimeRangePicker>,
    )

    expect(partialFromHtml).toContain("09:00")
    expect(partialFromHtml).toContain("–")
    expect(partialFromHtml).toContain("End time")
    expect(partialFromHtml).toContain('data-incomplete=""')
    expect(partialFromHtml).not.toContain('value="09:00"')

    const emptyNormalizedHtml = renderToString(
      <TimeRangePicker value={{ from: null, to: null }}>
        <TimeRangePickerTrigger>
          <TimeRangePickerValue placeholder="Select shift" />
        </TimeRangePickerTrigger>
      </TimeRangePicker>,
    )

    expect(emptyNormalizedHtml).toContain("Select shift")
    expect(emptyNormalizedHtml).toContain('data-placeholder=""')
    expect(emptyNormalizedHtml).not.toContain('data-incomplete=""')
  })

  it("never invokes Preset resolveOnSelect during SSR and marks only matching pure Preset and DurationPreset as aria-current", () => {
    const resolveOnSelect = vi.fn(() => ({ from: "11:00", to: "12:00" }))

    const html = renderToString(
      <TimeRangePicker
        defaultValue={{ from: "09:00", to: "10:00" }}
        durationPolicy="preserve"
      >
        <TimeRangePickerPanel>
          <TimeRangePickerHeader>
            <TimeRangePickerTitle>Shift hours</TimeRangePickerTitle>
            <TimeRangePickerDescription>
              Pick start and end times.
            </TimeRangePickerDescription>
          </TimeRangePickerHeader>
          <TimeRangePickerPresets aria-label="Unit range presets">
            <TimeRangePickerPreset value={{ from: "09:00", to: "10:00" }}>
              Morning 1h
            </TimeRangePickerPreset>
            <TimeRangePickerPreset resolveOnSelect={resolveOnSelect}>
              Next hour
            </TimeRangePickerPreset>
            <TimeRangePickerDurationPreset durationSeconds={3600}>
              1 hour
            </TimeRangePickerDurationPreset>
            <TimeRangePickerDurationPreset durationSeconds={7200}>
              2 hours
            </TimeRangePickerDurationPreset>
          </TimeRangePickerPresets>
          <TimeRangePickerFooter visibility="always">
            <TimeRangePickerNow />
            <TimeRangePickerClear />
            <TimeRangePickerReset />
            <TimeRangePickerCancel />
            <TimeRangePickerApply />
          </TimeRangePickerFooter>
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )

    expect(resolveOnSelect).not.toHaveBeenCalled()
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain('data-slot="time-range-picker-live-region"')
    expect(html).toContain('data-slot="time-range-picker-preset"')
    expect(html).toContain('data-slot="time-range-picker-duration-preset"')
    expect(html).toContain('aria-current="true"')
  })

  it.each([
    [3600, undefined, true],
    [1800, undefined, false],
    [84600, undefined, false],
    [84600, "09:00:00", true],
  ] as const)(
    "checks reachable starts at duration %d with endpoint %s blocked",
    (duration, blocked, disabled) => {
      const html = renderToString(
        <TimeRangePicker
          granularity="second"
          min="09:00:00"
          max="09:30:00"
          allowOvernight
          minDurationSeconds={duration}
          maxDurationSeconds={duration}
          isTimeDisabled={(_, key) => key === blocked}
        >
          <TimeRangePickerPanel>
            <TimeRangePickerNow bound="from" />
          </TimeRangePickerPanel>
        </TimeRangePicker>,
      )
      const button = html.match(
        /<button[^>]*data-slot="time-range-picker-now"[^>]*>/,
      )?.[0]
      expect(button).toBeDefined()
      expect(button?.includes(' disabled=""')).toBe(disabled)
    },
  )

  it("retains the single overnight boundary in a half-hour window with one-second steps", () => {
    const html = renderToString(
      <TimeRangePicker
        granularity="second"
        min="09:00:00"
        max="09:30:00"
        allowOvernight
        minDurationSeconds={84600}
        maxDurationSeconds={84600}
        defaultValue={{ from: "09:30:00", to: "09:00:00" }}
      >
        <TimeRangePickerTrigger>
          <TimeRangePickerValue />
          <TimeRangePickerDuration />
        </TimeRangePickerTrigger>
      </TimeRangePicker>,
    )
    expect(html).toContain("+1d")
    expect(html).toContain("23 h 30 min")
  })

  it("renders overnight ranges with +1d badge, standalone 2-click Slots descriptors, and List duration hints in SSR", () => {
    const capturedDescriptors: TimeRangeSlotDescriptor[] = []

    const overnightHtml = renderToString(
      <TimeRangePicker
        defaultValue={{ from: "22:00", to: "02:00" }}
        min="22:00"
        max="02:00"
        minuteStep={60}
        defaultActiveBound="to"
      >
        <TimeRangePickerTrigger>
          <TimeRangePickerValue />
          <TimeRangePickerDuration />
        </TimeRangePickerTrigger>
        <TimeRangePickerPanel>
          <TimeRangePickerList />
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )

    expect(overnightHtml).toContain("+1d")
    expect(overnightHtml).toContain("next day")
    expect(overnightHtml).toContain('data-next-day=""')
    expect(overnightHtml).toContain("4 h")
    expect(overnightHtml).toContain("(4 h)")

    const slotsHtml = renderToString(
      <TimeRangePicker
        defaultValue={{ from: "09:00", to: "10:00" }}
        min="09:00"
        max="11:00"
        minuteStep={30}
      >
        <TimeRangePickerPanel>
          <TimeRangePickerSlots>
            {(slot) => {
              capturedDescriptors.push(slot)
              return (
                <TimeRangePickerSlot value={slot.value}>
                  {slot.label}
                  {slot.durationLabel ? ` (${slot.durationLabel})` : ""}
                </TimeRangePickerSlot>
              )
            }}
          </TimeRangePickerSlots>
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )

    expect(slotsHtml).toContain('data-slot="time-range-picker-slots"')
    expect(slotsHtml).toContain('data-range-start=""')
    expect(slotsHtml).toContain('data-range-middle=""')
    expect(slotsHtml).toContain('data-range-end=""')
    expect(
      capturedDescriptors.find((s) => s.value === "09:00")?.isRangeStart,
    ).toBe(true)
    expect(
      capturedDescriptors.find((s) => s.value === "09:30")?.isRangeMiddle,
    ).toBe(true)
    expect(
      capturedDescriptors.find((s) => s.value === "10:00")?.isRangeEnd,
    ).toBe(true)
    expect(
      capturedDescriptors.find((s) => s.value === "10:00")?.durationSeconds,
    ).toBe(3600)
    expect(
      capturedDescriptors.find((s) => s.value === "10:00")?.durationLabel,
    ).toBe("1 h")
  })

  it("exposes useTimeRangePicker() state, actions, and meta extending useTimePicker()", () => {
    let snapshot: UseTimeRangePickerResult | null = null

    function Inspector() {
      snapshot = useTimeRangePicker()
      return (
        <div>
          <TimeRangePickerInput bound="from" />
          <TimeRangePickerInput bound="to" />
          <TimeRangePickerPanel>
            <TimeRangePickerTabs>
              <TimeRangePickerTabsList>
                <TimeRangePickerTab bound="from" />
                <TimeRangePickerTab bound="to" />
              </TimeRangePickerTabsList>
              <TimeRangePickerTabPanel>
                <TimeRangePickerColumns>
                  <TimeRangePickerColumn type="hour" />
                  <TimeRangePickerColumn type="minute" />
                </TimeRangePickerColumns>
              </TimeRangePickerTabPanel>
            </TimeRangePickerTabs>
          </TimeRangePickerPanel>
        </div>
      )
    }

    renderToString(
      <TimeRangePickerRootBase
        id="range-hook-check"
        defaultValue={{ from: "22:00", to: "01:30" }}
        allowOvernight
        durationPolicy="preserve"
      >
        <Inspector />
      </TimeRangePickerRootBase>,
    )

    expect(snapshot).not.toBeNull()
    const result = snapshot as unknown as UseTimeRangePickerResult
    expect(result.state.value).toEqual({ from: "22:00", to: "01:30" })
    expect(result.state.committedValue).toEqual({ from: "22:00", to: "01:30" })
    expect(result.state.activeBound).toBe("from")
    expect(result.state.durationSeconds).toBe(12_600)
    expect(result.state.isOvernight).toBe(true)
    expect(result.state.isComplete).toBe(true)
    expect(result.state.isPartial).toBe(false)
    expect(typeof result.actions.select).toBe("function")
    expect(typeof result.actions.selectBound).toBe("function")
    expect(typeof result.actions.setActiveBound).toBe("function")
    expect(typeof result.actions.applyDuration).toBe("function")
    expect(typeof result.actions.now).toBe("function")
    // P5: useTimeRangePicker().actions must expose ONLY public TimeRangePickerHookActions keys
    expect(Object.keys(result.actions).sort()).toEqual([
      "applyDuration",
      "cancel",
      "clear",
      "commit",
      "discard",
      "now",
      "reset",
      "select",
      "selectBound",
      "setActiveBound",
      "setOpen",
      "setValue",
    ])
    expect(result.meta.id).toBe("range-hook-check")
    expect(result.meta.allowOvernight).toBe(true)
    expect(result.meta.durationPolicy).toBe("preserve")

    // P4: TimeRangePickerNow with render + nativeButton={false} must not leak type="button"
    const nowHtml = renderToString(
      <TimeRangePicker defaultValue={{ from: "09:00", to: "10:00" }}>
        <TimeRangePickerPanel>
          <TimeRangePickerNow
            render={<a href="#range-now" />}
            nativeButton={false}
          >
            Now link
          </TimeRangePickerNow>
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )
    const nowAnchor = nowHtml.match(/<a[^>]*href="#range-now"[^>]*>/)?.[0]
    expect(nowAnchor).toBeDefined()
    expect(nowAnchor).not.toContain('type="button"')

    // Adapted TimeRangePickerNow keeps WCAG min-h-11 without overriding stock Button px-*
    const adaptedNowHtml = renderToString(
      <TimeRangePickerRootBase
        defaultValue={{ from: "09:00", to: "10:00" }}
        surface="drawer"
        edge="bottom"
      >
        <TimeRangePickerPanel>
          <TimeRangePickerNow />
        </TimeRangePickerPanel>
      </TimeRangePickerRootBase>,
    )
    const adaptedNowBtn = adaptedNowHtml.match(
      /<button[^>]*data-slot="time-range-picker-now"[^>]*>/,
    )?.[0]
    expect(adaptedNowBtn).toBeDefined()
    expect(adaptedNowBtn).toContain("min-h-11")
    expect(adaptedNowBtn).not.toMatch(/(?<![:\w-])px-3(?![:\w-])/)
  })
})

describe("TimeGrid pure range engine", () => {
  it("enforces minDurationSeconds, maxDurationSeconds, Overnight Window chronology, and O(1) reachability", () => {
    const daySet = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 30,
      minKey: "09:00:00",
      maxKey: "11:00:00",
      minDurationSeconds: 1800,
      maxDurationSeconds: 5400,
    })

    expect(
      isCompleteTimeRangeValid(daySet.rules, { from: "09:00", to: "09:00" }),
    ).toBe(false)
    expect(
      isCompleteTimeRangeValid(daySet.rules, { from: "09:00", to: "09:30" }),
    ).toBe(true)
    expect(
      isCompleteTimeRangeValid(daySet.rules, { from: "09:00", to: "10:30" }),
    ).toBe(true)
    expect(
      isCompleteTimeRangeValid(daySet.rules, { from: "09:00", to: "11:00" }),
    ).toBe(false)
    // 11:00 has no reachable end >= 11:30
    expect(
      daySet.isRangeDisabled({ hour: 11, minute: 0, second: 0 }, "11:00"),
    ).toBe(true)
    expect(
      daySet.isRangeDisabled({ hour: 10, minute: 30, second: 0 }, "10:30"),
    ).toBe(false)

    // minDurationSeconds = 0 permits from === to
    const zeroMinSet = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 30,
      minKey: "09:00:00",
      maxKey: "10:00:00",
      minDurationSeconds: 0,
    })
    expect(
      computeValidatedTimeRangeDuration(zeroMinSet.rules, "09:00", "09:00"),
    ).toBe(0)

    // Overnight Window: min="22:00", max="02:00" enforces chronological order
    const nightSet = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 60,
      minKey: "22:00:00",
      maxKey: "02:00:00",
    })
    expect(nightSet.allowOvernight).toBe(true)
    expect(
      isCompleteTimeRangeValid(nightSet.rules, { from: "22:00", to: "02:00" }),
    ).toBe(true)
    expect(
      isCompleteTimeRangeValid(nightSet.rules, { from: "02:00", to: "22:00" }),
    ).toBe(false)
    expect(
      nightSet.isRangeDisabled({ hour: 2, minute: 0, second: 0 }, "02:00"),
    ).toBe(true)
    expect(
      nightSet.isRangeDisabled({ hour: 1, minute: 0, second: 0 }, "01:00"),
    ).toBe(false)
  })

  it("handles Sticky Duration shift, clamping without silent midnight crossing, target preservation, and free-mode external preservation", () => {
    const daySet = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 30,
      minKey: "09:00:00",
      maxKey: "17:00:00",
      minDurationSeconds: 1800,
    })

    // Shift normally: 09:00-11:00 (2h) -> move from to 10:00 -> 10:00-12:00
    const shifted = computeStickyDurationTarget(
      daySet.rules,
      { hour: 10, minute: 0, second: 0 },
      7200,
    )
    expect(shifted).toEqual({ hour: 12, minute: 0, second: 0 })

    // Clamp near end of window: 16:00 + 2h -> clamps to 17:00 (>= 30m) without crossing midnight
    const clamped = computeStickyDurationTarget(
      daySet.rules,
      { hour: 16, minute: 0, second: 0 },
      7200,
    )
    expect(clamped).toEqual({ hour: 17, minute: 0, second: 0 })

    // Target duration preserved through clamp: moving back to 11:00 restores 2h -> 13:00
    const preserved = resolveBoundRangeTransition({
      currentRange: { from: "16:00", to: "17:00" },
      bound: "from",
      next: "11:00",
      rules: daySet.rules,
      durationPolicy: "preserve",
      stickyDurationSeconds: 7200,
      granularity: "minute",
      source: "overlay",
    })
    expect(preserved.nextRange).toEqual({ from: "11:00", to: "13:00" })
    expect(preserved.nextStickyDurationSeconds).toBe(7200)
    expect(preserved.wasStickyShift).toBe(true)

    // Free mode external preserves to even when from > to, while overlay clears to
    const extFree = resolveBoundRangeTransition({
      currentRange: { from: "09:00", to: "10:00" },
      bound: "from",
      next: "12:00",
      rules: daySet.rules,
      durationPolicy: "free",
      stickyDurationSeconds: null,
      granularity: "minute",
      source: "external",
    })
    expect(extFree.nextRange).toEqual({ from: "12:00", to: "10:00" })

    const ovFree = resolveBoundRangeTransition({
      currentRange: { from: "09:00", to: "10:00" },
      bound: "from",
      next: "12:00",
      rules: daySet.rules,
      durationPolicy: "free",
      stickyDurationSeconds: null,
      granularity: "minute",
      source: "overlay",
    })
    expect(ovFree.nextRange).toEqual({ from: "12:00", to: null })
    expect(ovFree.clearedToByInvalidation).toBe(true)
  })

  it("rolls Sticky Duration across midnight (+1d) when allowOvernight is enabled, preserves same-day clamping when disabled, honors Overnight Window ceilings, and clamps maxDurationSeconds without wrap-back", () => {
    // 1. Full-day 15m grid with allowOvernight: true -> 22:00-23:30 (5400s) -> from=23:00 rolls to 00:30 (+1d), then from=21:00 returns 22:30
    const fullDayOvernight = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 15,
      allowOvernight: true,
    })
    const rolledOver = resolveBoundRangeTransition({
      currentRange: { from: "22:00", to: "23:30" },
      bound: "from",
      next: "23:00",
      rules: fullDayOvernight.rules,
      durationPolicy: "preserve",
      stickyDurationSeconds: null,
      granularity: "minute",
      source: "overlay",
    })
    expect(rolledOver.nextRange).toEqual({ from: "23:00", to: "00:30" })
    expect(rolledOver.nextStickyDurationSeconds).toBe(5400)
    expect(rolledOver.wasStickyShift).toBe(true)
    expect(rolledOver.clearedToByInvalidation).toBe(false)

    const backSameDay = resolveBoundRangeTransition({
      currentRange: rolledOver.nextRange,
      bound: "from",
      next: "21:00",
      rules: fullDayOvernight.rules,
      durationPolicy: "preserve",
      stickyDurationSeconds: rolledOver.nextStickyDurationSeconds,
      granularity: "minute",
      source: "overlay",
    })
    expect(backSameDay.nextRange).toEqual({ from: "21:00", to: "22:30" })
    expect(backSameDay.nextStickyDurationSeconds).toBe(5400)
    expect(backSameDay.wasStickyShift).toBe(true)

    // 2. Restoring retained stickyDurationSeconds when currentTo === null rolls across midnight
    const restoredOvernight = resolveBoundRangeTransition({
      currentRange: { from: "22:00", to: null },
      bound: "from",
      next: "23:00",
      rules: fullDayOvernight.rules,
      durationPolicy: "preserve",
      stickyDurationSeconds: 5400,
      granularity: "minute",
      source: "overlay",
    })
    expect(restoredOvernight.nextRange).toEqual({ from: "23:00", to: "00:30" })
    expect(restoredOvernight.nextStickyDurationSeconds).toBe(5400)
    expect(restoredOvernight.wasStickyShift).toBe(true)

    // 3. Full-day 00:00..23:45 with allowOvernight: false -> clamps at 23:45 without crossing midnight and preserves target duration
    const fullDaySameDay = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 15,
      allowOvernight: false,
    })
    const clampedSameDay = resolveBoundRangeTransition({
      currentRange: { from: "22:00", to: "23:30" },
      bound: "from",
      next: "23:00",
      rules: fullDaySameDay.rules,
      durationPolicy: "preserve",
      stickyDurationSeconds: null,
      granularity: "minute",
      source: "overlay",
    })
    expect(clampedSameDay.nextRange).toEqual({ from: "23:00", to: "23:45" })
    expect(clampedSameDay.nextStickyDurationSeconds).toBe(5400)

    const restoredSameDay = resolveBoundRangeTransition({
      currentRange: clampedSameDay.nextRange,
      bound: "from",
      next: "21:00",
      rules: fullDaySameDay.rules,
      durationPolicy: "preserve",
      stickyDurationSeconds: clampedSameDay.nextStickyDurationSeconds,
      granularity: "minute",
      source: "overlay",
    })
    expect(restoredSameDay.nextRange).toEqual({ from: "21:00", to: "22:30" })
    expect(restoredSameDay.nextStickyDurationSeconds).toBe(5400)

    // 4. Explicit Overnight Window (22:00..02:00) crosses midnight inside window and clamps at 02:00 ceiling
    const overnightWindow = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 30,
      minKey: "22:00:00",
      maxKey: "02:00:00",
    })
    expect(
      computeStickyDurationTarget(
        overnightWindow.rules,
        { hour: 23, minute: 30, second: 0 },
        3600,
      ),
    ).toEqual({ hour: 0, minute: 30, second: 0 })
    expect(
      computeStickyDurationTarget(
        overnightWindow.rules,
        { hour: 1, minute: 30, second: 0 },
        3600,
      ),
    ).toEqual({ hour: 2, minute: 0, second: 0 })

    // 5. allowOvernight: true + maxDurationSeconds clamps to lastEnabledTime (00:00), never wraps backward near from (23:15)
    const overnightCapped = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 15,
      allowOvernight: true,
      maxDurationSeconds: 3600,
    })
    expect(
      computeStickyDurationTarget(
        overnightCapped.rules,
        { hour: 23, minute: 0, second: 0 },
        54_000,
      ),
    ).toEqual({ hour: 0, minute: 0, second: 0 })

    // 6. Duration exceeding 24h ceiling clamps to lastEnabledTime instead of wrapping modulo 24h; negative/non-finite returns null
    expect(
      computeStickyDurationTarget(
        fullDayOvernight.rules,
        { hour: 23, minute: 0, second: 0 },
        90_000,
      ),
    ).toEqual({ hour: 22, minute: 45, second: 0 })

    for (const invalidTarget of [-1, -3600, Number.NaN, Infinity, -Infinity]) {
      expect(
        computeStickyDurationTarget(
          fullDayOvernight.rules,
          { hour: 23, minute: 0, second: 0 },
          invalidTarget,
        ),
      ).toBeNull()
    }
  })

  it("handles standalone 2-click Slots state machine, applyDuration, and external Enter actions", () => {
    const daySet = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 30,
      minKey: "09:00:00",
      maxKey: "17:00:00",
      minDurationSeconds: 1800,
    })

    // Click 1 sets from; click 2 < from repositions from; click === from clears
    const c1 = resolveTwoClickSlotTransition({
      currentRange: null,
      clickedValue: "10:00",
      rules: daySet.rules,
      isRangeDisabled: daySet.isRangeDisabled,
    })
    expect(c1.nextRange).toEqual({ from: "10:00", to: null })

    const c2 = resolveTwoClickSlotTransition({
      currentRange: c1.nextRange,
      clickedValue: "09:00",
      rules: daySet.rules,
      isRangeDisabled: daySet.isRangeDisabled,
    })
    expect(c2.nextRange).toEqual({ from: "09:00", to: null })
    expect(c2.completed).toBe(false)

    const c3 = resolveTwoClickSlotTransition({
      currentRange: c2.nextRange,
      clickedValue: "09:00",
      rules: daySet.rules,
      isRangeDisabled: daySet.isRangeDisabled,
    })
    expect(c3.nextRange).toBeNull()

    // Overnight 2-click with maxDurationSeconds=4h: 22:00 -> 01:00 valid, 22:00 -> 10:00 repositions
    const nightAllowed = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 60,
      allowOvernight: true,
      maxDurationSeconds: 14_400,
    })
    const nOk = resolveTwoClickSlotTransition({
      currentRange: { from: "22:00", to: null },
      clickedValue: "01:00",
      rules: nightAllowed.rules,
      isRangeDisabled: nightAllowed.isRangeDisabled,
    })
    expect(nOk.nextRange).toEqual({ from: "22:00", to: "01:00" })
    expect(nOk.completed).toBe(true)

    const nRepos = resolveTwoClickSlotTransition({
      currentRange: { from: "22:00", to: null },
      clickedValue: "10:00",
      rules: nightAllowed.rules,
      isRangeDisabled: nightAllowed.isRangeDisabled,
    })
    expect(nRepos.nextRange).toEqual({ from: "10:00", to: null })
    expect(nRepos.completed).toBe(false)

    expect(
      computeAppliedDurationRange({
        currentRange: { from: "09:00", to: null },
        durationSeconds: 3600,
        rules: daySet.rules,
        granularity: "minute",
      }),
    ).toEqual({ from: "09:00", to: "10:00" })

    expect(
      resolveExternalRangeEnterAction({
        bound: "from",
        nextCanonical: "09:00",
        currentRange: null,
        rules: daySet.rules,
      }),
    ).toEqual({ kind: "focus-other", otherBound: "to" })

    expect(
      resolveExternalRangeEnterAction({
        bound: "to",
        nextCanonical: "10:30",
        currentRange: { from: "09:00", to: null },
        rules: daySet.rules,
      }),
    ).toEqual({ kind: "sync", from: "09:00", to: "10:30" })
  })

  it("aligns standalone 2-click evaluateTimeRangeSlotState derivedDisabled with resolveTwoClickSlotTransition across all 5 grid configurations", () => {
    const configs = [
      {
        name: "daytime maxDuration=2h",
        opts: {
          granularity: "minute" as const,
          minuteStep: 60,
          minKey: "09:00:00",
          maxKey: "17:00:00",
          minDurationSeconds: 3600,
          maxDurationSeconds: 7200,
        },
        openFroms: ["09:00", "13:00", "16:00"],
      },
      {
        name: "daytime minDuration=2h > step=30m",
        opts: {
          granularity: "minute" as const,
          minuteStep: 30,
          minKey: "09:00:00",
          maxKey: "13:00:00",
          minDurationSeconds: 7200,
        },
        openFroms: ["09:00", "10:00", "11:00"],
      },
      {
        name: "full-day allowOvernight + maxDuration=4h",
        opts: {
          granularity: "minute" as const,
          minuteStep: 60,
          allowOvernight: true,
          maxDurationSeconds: 14_400,
        },
        openFroms: ["09:00", "22:00", "00:00"],
      },
      {
        name: "overnight window 22:00..02:00 + maxDuration=2h",
        opts: {
          granularity: "minute" as const,
          minuteStep: 60,
          minKey: "22:00:00",
          maxKey: "02:00:00",
          maxDurationSeconds: 7200,
        },
        openFroms: ["22:00", "23:00", "01:00"],
      },
      {
        name: "daytime with base-disabled slot 11:00 + maxDuration=2h",
        opts: {
          granularity: "minute" as const,
          minuteStep: 60,
          minKey: "09:00:00",
          maxKey: "15:00:00",
          maxDurationSeconds: 7200,
          isTimeDisabled: (parts: { readonly hour: number }) =>
            parts.hour === 11,
        },
        openFroms: ["09:00", "10:00"],
      },
    ]

    let checked = 0
    const mismatches: string[] = []

    for (const cfg of configs) {
      const set = createTimeRangeGridSet(cfg.opts)
      const entries = enumerateGridTimes(set.baseGrid, {
        includeDisabled: false,
      })
      for (const from of cfg.openFroms) {
        const range = { from, to: null }
        const rangeParts = parseTimeRangeParts(range)
        const derivedToGrid = deriveTimeRangeToGrid(
          set.rules,
          rangeParts?.from ?? null,
        )
        for (const entry of entries) {
          checked += 1
          const slotState = evaluateTimeRangeSlotState({
            value: entry.value,
            parts: entry.parts,
            entryIsNextDay: entry.isNextDay,
            range,
            rangeParts,
            isOvernight: false,
            derivedToGrid,
            rules: set.rules,
            isRangeDisabled: set.isRangeDisabled,
            mode: "standalone",
          })
          const transition = resolveTwoClickSlotTransition({
            currentRange: range,
            clickedValue: entry.value,
            rules: set.rules,
            isRangeDisabled: set.isRangeDisabled,
          })
          if (slotState.derivedDisabled !== !transition.handled) {
            mismatches.push(
              `${cfg.name} from=${from} slot=${entry.value} (derivedDisabled=${String(slotState.derivedDisabled)}, handled=${String(transition.handled)})`,
            )
          }
        }
      }
    }

    expect(checked).toBe(153)
    expect(mismatches).toEqual([])

    // Explicit check on restart-only later slot (> maxDurationSeconds) vs unreachable tail slot
    const maxSet = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 60,
      minKey: "09:00:00",
      maxKey: "17:00:00",
      minDurationSeconds: 3600,
      maxDurationSeconds: 7200,
    })
    const openRange = { from: "09:00", to: null }
    const openRangeParts = parseTimeRangeParts(openRange)
    const derivedTo = deriveTimeRangeToGrid(
      maxSet.rules,
      openRangeParts?.from ?? null,
    )

    const restartSlot = evaluateTimeRangeSlotState({
      value: "12:00",
      parts: { hour: 12, minute: 0, second: 0 },
      entryIsNextDay: false,
      range: openRange,
      rangeParts: openRangeParts,
      isOvernight: false,
      derivedToGrid: derivedTo,
      rules: maxSet.rules,
      isRangeDisabled: maxSet.isRangeDisabled,
      mode: "standalone",
    })
    expect(restartSlot.derivedDisabled).toBe(false)
    expect(restartSlot.durationSeconds).toBeNull()
    expect(
      resolveTimeRangeSlotDisplayMeta({
        state: restartSlot,
        mode: "standalone",
        granularity: "minute",
        formatDuration,
        labels: DEFAULT_TIME_RANGE_PICKER_LABELS,
      }).durationLabel,
    ).toBeNull()

    const unreachableTail = evaluateTimeRangeSlotState({
      value: "17:00",
      parts: { hour: 17, minute: 0, second: 0 },
      entryIsNextDay: false,
      range: openRange,
      rangeParts: openRangeParts,
      isOvernight: false,
      derivedToGrid: derivedTo,
      rules: maxSet.rules,
      isRangeDisabled: maxSet.isRangeDisabled,
      mode: "standalone",
    })
    expect(unreachableTail.derivedDisabled).toBe(true)
    expect(unreachableTail.durationSeconds).toBeNull()
  })

  it("applies 2-row CSS grid stacking, adapted flex containment, TabsList margins, and justify-start on TimeRangePicker (QA-T1, QA-J1, QA-J2, QA-T8, QA-J11)", () => {
    const html = renderToString(
      <TimeRangePickerRootBase
        defaultValue={{ from: "09:00", to: "10:00" }}
        minuteStep={30}
        surface="sheet"
        edge="right"
      >
        <TimeRangePickerTrigger>
          <TimeRangePickerValue />
        </TimeRangePickerTrigger>
        <TimeRangePickerPanel>
          <TimeRangePickerTabs>
            <TimeRangePickerTabsList>
              <TimeRangePickerTab bound="from" />
              <TimeRangePickerTab bound="to" />
            </TimeRangePickerTabsList>
            <TimeRangePickerTabPanel bound="from">
              <TimeRangePickerList />
            </TimeRangePickerTabPanel>
            <TimeRangePickerTabPanel bound="to">
              <TimeRangePickerList />
            </TimeRangePickerTabPanel>
          </TimeRangePickerTabs>
        </TimeRangePickerPanel>
      </TimeRangePickerRootBase>,
    )
    expect(html).toContain("justify-start")
    expect(html).not.toContain("justify-between")
    expect(html).toContain('data-responsive-overlay-body=""')
    expect(html).toContain("grid-rows-[auto_minmax(0,1fr)]")
    expect(html).toContain("col-start-1 col-end-2 row-start-2 row-end-3")
    expect(html).toContain("mx-3 my-1.5")
  })

  it("rejects non-representable/modulo-24h durationSeconds, avoids duplicate trigger/input IDs, emits blur-discard on Now, and keeps mounted TabPanel hidden=false", () => {
    const daySet = createTimeRangeGridSet({
      granularity: "minute",
      minKey: "00:00",
      maxKey: "23:45",
      minuteStep: 15,
      allowOvernight: false,
    })
    for (const invalidDuration of [90_000, -82_800, 86_400, 0, -3600]) {
      expect(
        computeAppliedDurationRange({
          currentRange: { from: "09:00", to: null },
          durationSeconds: invalidDuration,
          rules: daySet.rules,
          granularity: "minute",
        }),
      ).toBeNull()
    }

    const html = renderToString(
      <TimeRangePicker defaultValue={{ from: "09:00", to: "10:00" }}>
        <TimeRangePickerTrigger bound="from">Start</TimeRangePickerTrigger>
        <TimeRangePickerInput bound="from" />
        <TimeRangePickerPanel>
          <TimeRangePickerTabs>
            <TimeRangePickerTabsList />
            <TimeRangePickerTabPanel bound="from">
              <TimeRangePickerList />
            </TimeRangePickerTabPanel>
            <TimeRangePickerTabPanel bound="to">
              <TimeRangePickerList />
            </TimeRangePickerTabPanel>
          </TimeRangePickerTabs>
          <TimeRangePickerNow />
          <TimeRangePickerDurationPreset durationSeconds={90_000}>
            25h
          </TimeRangePickerDurationPreset>
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )

    // No duplicate DOM ids between Trigger and Input's embedded clock trigger
    const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g), (m) => m[1]!)
    expect(new Set(ids).size).toBe(ids.length)

    // Now button carries ADR-0014 §2 blur-discard attribute
    const nowTag = html.match(
      /<button[^>]*data-slot="time-range-picker-now"[^>]*>/,
    )?.[0]
    expect(nowTag).toContain('data-selection-commit-discard-input=""')

    // Non-representable 90,000 s duration preset is disabled
    const preset25h = html.match(
      /<button[^>]*data-slot="time-range-picker-duration-preset"[^>]*>/,
    )?.[0]
    expect(preset25h).toContain("disabled")

    // Mounted bound TabPanel keeps hidden={false} (never sets HTML hidden="")
    const toPanelTag = html.match(
      /<div[^>]*data-slot="time-range-picker-tab-panel"[^>]*data-bound="to"[^>]*>/,
    )?.[0]
    expect(toPanelTag).toBeDefined()
    expect(toPanelTag).not.toMatch(/\shidden(?:=""|\s|>)/)
    expect(toPanelTag).toContain('data-hidden=""')
    expect(toPanelTag).toContain("inert")
  })

  it("prevents dual-proxy TimeRangePicker from colliding on outer Field.Root name while applying overflow-safe sr-only sizing", () => {
    const unownedHtml = renderToString(
      <Field.Root name="meetingRange">
        <TimeRangePicker defaultValue={{ from: "09:00", to: "10:00" }} />
      </Field.Root>,
    )
    expect(unownedHtml).not.toContain('name="meetingRange"')
    expect(unownedHtml).not.toContain("<input")

    const html = renderToString(
      <Field.Root name="meetingRange">
        <TimeRangePicker
          startName="startTime"
          endName="endTime"
          defaultValue={{ from: "09:00", to: "10:00" }}
        />
      </Field.Root>,
    )

    expect(html).not.toContain('name="meetingRange"')
    for (const slot of [
      "time-range-picker-field-from",
      "time-range-picker-field-to",
    ]) {
      const tag =
        html.match(new RegExp(`<input[^>]*data-slot="${slot}"[^>]*>`))?.[0] ??
        ""
      expect(tag).toBeTruthy()
      expect(tag).toContain("top-0 left-0 size-px border-0 p-0")
      expect(tag).not.toMatch(/\bw-full\b/)
    }
  })

  it("defaults type=button on native TimeRangePickerNow, omits type on custom non-button render, and recognizes aria-invalid spelling", () => {
    const html = renderToString(
      <TimeRangePicker
        defaultValue={{ from: "09:00", to: "10:00" }}
        aria-invalid="spelling"
      >
        <TimeRangePickerTrigger>Pick range</TimeRangePickerTrigger>
        <TimeRangePickerPanel>
          <TimeRangePickerNow />
          <TimeRangePickerNow
            render={<span data-kind="range-span" />}
            nativeButton={false}
          />
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )

    const defaultNowTag = html.match(
      /<button[^>]*data-slot="time-range-picker-now"[^>]*>/,
    )?.[0]
    expect(defaultNowTag).toContain('type="button"')

    const customSpanTag = html.match(
      /<span[^>]*data-kind="range-span"[^>]*>/,
    )?.[0]
    expect(customSpanTag).toBeDefined()
    expect(customSpanTag).not.toContain("type=")

    const triggerTag = html.match(
      /<button[^>]*data-time-range-picker-part="trigger"[^>]*>/,
    )?.[0]
    expect(triggerTag).toContain('data-invalid=""')
    expect(triggerTag).toContain('aria-invalid="true"')
  })

  it("preserves Base UI function-form className on TimeRangePickerContent without cn() silent drop", async () => {
    await withMockedPopoverContent(async ({ renderedPopups }) => {
      const {
        TimeRangePicker: IsolatedRangePicker,
        TimeRangePickerContent: IsolatedRangeContent,
      } = await import("@/components/ui/shadcn-extended/time-range-picker")
      renderToString(
        <IsolatedRangePicker defaultOpen>
          <IsolatedRangeContent
            className={(state) => (state.open ? "trp-fn-open" : "")}
          >
            Body
          </IsolatedRangeContent>
        </IsolatedRangePicker>,
      )
      expect(renderedPopups).toHaveLength(1)
      expect(renderedPopups[0]).toContain("overflow-x-auto")
      expect(renderedPopups[0]).toContain("trp-fn-open")
    })
  })

  it("exposes data-required and role-gated aria-required on TimeRangePickerTrigger, forwards root ARIA props, and gives paired inline clock triggers distinct accessible names", () => {
    const html = renderToString(
      <TimeRangePicker
        defaultValue={{ from: "09:00", to: "10:30" }}
        required
        aria-label="Working hours"
        aria-describedby="working-hours-hint"
      >
        <TimeRangePickerTrigger>
          <TimeRangePickerValue />
        </TimeRangePickerTrigger>
        <TimeRangePickerTrigger bound="to" role="combobox">
          <TimeRangePickerValue bound="to" />
        </TimeRangePickerTrigger>
        <TimeRangePickerInput bound="from" />
        <TimeRangePickerInput bound="to" />
        <TimeRangePickerContent>
          <TimeRangePickerSlots />
        </TimeRangePickerContent>
      </TimeRangePicker>,
    )

    // Default button trigger: data-required="", no aria-required (WAI-ARIA 1.2 / axe aria-allowed-attr)
    const buttonTrigger = html.match(
      /<button[^>]*data-time-range-picker-part="trigger"(?![^>]*role="combobox")[^>]*>/,
    )?.[0]
    expect(buttonTrigger).toBeDefined()
    expect(buttonTrigger).toContain('data-required=""')
    expect(buttonTrigger).not.toContain("aria-required=")
    expect(buttonTrigger).toContain('aria-label="Working hours"')
    expect(buttonTrigger).toContain('aria-describedby="working-hours-hint"')

    // Role allowing aria-required (combobox): emits both data-required="" and aria-required="true"
    const comboboxTrigger = html.match(/<button[^>]*role="combobox"[^>]*>/)?.[0]
    expect(comboboxTrigger).toBeDefined()
    expect(comboboxTrigger).toContain('data-required=""')
    expect(comboboxTrigger).toContain('aria-required="true"')

    // Paired Start and End inline clock triggers have distinct accessible names
    const fromClockTrigger = html.match(
      /<button[^>]*data-slot="time-range-picker-input-trigger"[^>]*data-bound="from"[^>]*>/,
    )?.[0]
    const toClockTrigger = html.match(
      /<button[^>]*data-slot="time-range-picker-input-trigger"[^>]*data-bound="to"[^>]*>/,
    )?.[0]
    expect(fromClockTrigger).toBeDefined()
    expect(toClockTrigger).toBeDefined()
    expect(fromClockTrigger).toContain('aria-label="Open time picker (Start)"')
    expect(toClockTrigger).toContain('aria-label="Open time picker (End)"')
  })

  it("renders intermediate in-range TimeRangePickerSlots with semantic primary-tinted contrast tokens and zero manual dark: overrides", () => {
    const html = renderToString(
      <TimeRangePicker
        defaultValue={{ from: "09:00", to: "11:00" }}
        min="09:00"
        max="12:00"
        minuteStep={60}
      >
        <TimeRangePickerPanel aria-label="Range slots contrast">
          <TimeRangePickerSlots />
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )

    const middleSlot = html.match(
      /<button[^>]*data-slot="time-range-picker-slot"[^>]*data-range-middle=""[^>]*>/,
    )?.[0]
    expect(middleSlot).toBeDefined()
    expect(middleSlot).toContain("bg-primary/15")
    expect(middleSlot).toContain("border-primary/25")
    expect(middleSlot).toContain("text-foreground")
    expect(middleSlot).toContain("hover:bg-primary/20")
    expect(middleSlot).not.toContain("bg-muted")
    expect(middleSlot).not.toMatch(/\bdark:(?:bg|border|text)-/)
  })
})

describe("TimeRangePicker hardening regressions", () => {
  it("astra:F28 — formats range slot durations at most once per option in custom List and custom Slots renderers", () => {
    const formattedDurations = (renderView: () => ReactNode) => {
      const spy = vi.fn(
        (seconds: number, granularity: "hour" | "minute" | "second") =>
          formatDuration(seconds, granularity),
      )
      renderToString(
        <TimeRangePicker
          defaultValue={{ from: "09:00", to: "10:00" }}
          min="00:00"
          max="23:45"
          minuteStep={15}
          formatDuration={spy}
        >
          <TimeRangePickerPanel>{renderView()}</TimeRangePickerPanel>
        </TimeRangePicker>,
      )
      return spy.mock.calls.map(([seconds]) => seconds).sort((a, b) => a - b)
    }

    const defaultListCalls = formattedDurations(() => (
      <TimeRangePickerList bound="to" />
    ))
    const customListCalls = formattedDurations(() => (
      <TimeRangePickerList bound="to">
        {(slot: TimeRangeSlotDescriptor) => (
          <span>
            {slot.label} {slot.durationLabel}
          </span>
        )}
      </TimeRangePickerList>
    ))
    const customSlotsCalls = formattedDurations(() => (
      <TimeRangePickerSlots bound="to">
        {(slot: TimeRangeSlotDescriptor) => (
          <TimeRangePickerSlot value={slot.value} />
        )}
      </TimeRangePickerSlots>
    ))

    // Every quarter hour from 09:15 through 23:45 is a valid same-day end.
    const expected = Array.from(
      { length: 15 * 4 - 1 },
      (_, index) => (index + 1) * 15 * 60,
    )
    expect(defaultListCalls).toEqual(expected)
    expect(customListCalls).toEqual(expected)
    expect(customSlotsCalls).toEqual(expected)
  })
})
