import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerCalendar,
  DateTimePickerCancel,
  DateTimePickerClear,
  DateTimePickerContent,
  DateTimePickerFooter,
  DateTimePickerHeader,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerPreset,
  DateTimePickerPresets,
  DateTimePickerReset,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  DateTimePickerTimeSlot,
  DateTimePickerTimeSlots,
  DateTimePickerTitle,
  DateTimePickerTrigger,
  DateTimePickerValue,
  useDateTimePicker,
  type UseDateTimePickerResult,
} from "@/components/ui/date-time-picker"
import { resolveWallDateTime } from "@systheme/time/dst"
import {
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
} from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await emulateFineDesktop(1280, 900)
})

function getCalendarDayButton(dayNumber: number): HTMLButtonElement {
  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      '[data-slot="calendar"] td:not([data-outside="true"]) button[data-day]',
    ),
  )
  const found = buttons.find(
    (btn) => btn.textContent?.trim() === String(dayNumber),
  )
  if (found === undefined) {
    throw new Error(`Calendar day button "${dayNumber}" not found`)
  }
  return found
}

describe("DateTimePicker day clicks, Partial Selection & DST Disambiguation", () => {
  it("preserves out-of-grid Wall Time seconds on day click, treats same-day re-click as no-op, and distinguishes defaultTime vs Partial Selection", async () => {
    const onValueChange = vi.fn()
    // Out-of-grid controlled seconds: 2026-06-15 14:23:47 UTC
    const initialWithSeconds = new Date("2026-06-15T14:23:47.000Z")

    const view1 = await render(
      <DateTimePicker
        defaultValue={initialWithSeconds}
        onValueChange={onValueChange}
        timeZone="UTC"
        locale="en-US"
        hourCycle={24}
        granularity="minute"
        minuteStep={15}
      >
        <DateTimePickerPanel aria-label="Seconds preservation panel">
          <DateTimePickerCalendar />
          <DateTimePickerTimeColumns />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    // Clicking a different day preserves full Wall Time including out-of-grid seconds (:47)
    await userEvent.click(getCalendarDayButton(16))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(
      Date.prototype.toISOString.call(onValueChange.mock.calls[0]?.[0] as Date),
    ).toBe("2026-06-16T14:23:47.000Z")

    // Re-clicking same day (16) is a strict no-op
    await userEvent.click(getCalendarDayButton(16))
    expect(onValueChange).toHaveBeenCalledTimes(1)

    // Editing time truncates to minute granularity (seconds -> 00)
    await userEvent.click(
      document.querySelector<HTMLElement>(
        '[data-column="minute"] [data-option-key="30"]',
      )!,
    )
    expect(
      Date.prototype.toISOString.call(
        onValueChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-06-16T14:30:00.000Z")

    await view1.unmount()

    // Partial Selection (defaultTime omitted) vs single-click defaultTime
    const onPartialChange = vi.fn()
    const probeRef: { current: UseDateTimePickerResult | null } = {
      current: null,
    }
    function PartialProbe() {
      probeRef.current = useDateTimePicker()
      return null
    }

    const view2 = await render(
      <DateTimePicker
        onValueChange={onPartialChange}
        defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
        timeZone="UTC"
        locale="en-US"
        hourCycle={24}
        minuteStep={30}
      >
        <PartialProbe />
        <DateTimePickerTrigger aria-label="Partial trigger">
          <DateTimePickerValue placeholder="Empty" />
        </DateTimePickerTrigger>
        <DateTimePickerContent>
          <DateTimePickerCalendar />
          <DateTimePickerTimeSlots>
            <DateTimePickerTimeSlot value="09:30" />
          </DateTimePickerTimeSlots>
        </DateTimePickerContent>
      </DateTimePicker>,
    )

    await page.getByRole("button", { name: "Partial trigger" }).click()
    await userEvent.click(getCalendarDayButton(10))
    expect(probeRef.current?.state.isPartial).toBe(true)
    expect(onPartialChange).not.toHaveBeenCalled()
    expect(
      document
        .querySelector('[data-date-time-picker-part="content"]')
        ?.hasAttribute("data-incomplete"),
    ).toBe(true)

    // Picking time completes Partial Selection, commits, and closes Popover
    await userEvent.click(
      document.querySelector<HTMLElement>('[data-slot-value="09:30"]')!,
    )
    expect(probeRef.current?.state.isPartial).toBe(false)
    expect(onPartialChange).toHaveBeenCalledTimes(1)
    expect(
      Date.prototype.toISOString.call(
        onPartialChange.mock.calls[0]?.[0] as Date,
      ),
    ).toBe("2026-06-10T09:30:00.000Z")
    await expect
      .poll(() =>
        document.querySelector('[data-date-time-picker-part="content"]'),
      )
      .toBeNull()

    await view2.unmount()

    // With defaultTime set: day click immediately resolves date + defaultTime
    const onDefaultTimeChange = vi.fn()
    const view3 = await render(
      <DateTimePicker
        onValueChange={onDefaultTimeChange}
        defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
        defaultTime="08:45"
        timeZone="UTC"
        locale="en-US"
      >
        <DateTimePickerPanel aria-label="Default time panel">
          <DateTimePickerCalendar />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    await userEvent.click(getCalendarDayButton(12))
    expect(onDefaultTimeChange).toHaveBeenCalledTimes(1)
    expect(
      Date.prototype.toISOString.call(
        onDefaultTimeChange.mock.calls[0]?.[0] as Date,
      ),
    ).toBe("2026-06-12T08:45:00.000Z")

    await view3.unmount()
  })

  it("prevents wall-intent drift across DST, snaps Australia/Lord_Howe partial hours, supports reject, ambiguous occurrence, and setValue bypass", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const probeRef: { current: UseDateTimePickerResult | null } = {
      current: null,
    }
    function DstProbe() {
      probeRef.current = useDateTimePicker()
      return null
    }

    // 1. Wall-intent anti-drift across America/New_York spring-forward (2026-03-08)
    const onDriftChange = vi.fn()
    // 2026-03-07 02:30 EST = 2026-03-07T07:30:00.000Z
    const mar7 = new Date("2026-03-07T07:30:00.000Z")
    const view1 = await render(
      <DateTimePicker
        defaultValue={mar7}
        onValueChange={onDriftChange}
        timeZone="America/New_York"
        locale="en-US"
        hourCycle={24}
      >
        <DstProbe />
        <DateTimePickerPanel aria-label="DST drift panel">
          <DateTimePickerCalendar />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    // Move to March 8 -> shifts 02:30 to 03:30 EDT (07:30Z)
    await userEvent.click(getCalendarDayButton(8))
    expect(probeRef.current?.state.dst.status).toBe("shifted")
    expect(
      Date.prototype.toISOString.call(
        onDriftChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-03-08T07:30:00.000Z")

    // Move to March 9 -> restores wall intent 02:30 EDT (06:30Z), zero drift!
    await userEvent.click(getCalendarDayButton(9))
    expect(probeRef.current?.state.dst.status).toBe("unique")
    expect(
      Date.prototype.toISOString.call(
        onDriftChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-03-09T06:30:00.000Z")

    await view1.unmount()

    // 2. Australia/Lord_Howe (+30m spring-forward on 2026-10-04, gap [02:00, 02:30))
    const onLordHoweChange = vi.fn()
    // 2026-10-04 01:15 +10:30 = 2026-10-03T14:45:00.000Z
    const lordHowe0115 = new Date("2026-10-03T14:45:00.000Z")
    const view2 = await render(
      <DateTimePicker
        defaultValue={lordHowe0115}
        onValueChange={onLordHoweChange}
        timeZone="Australia/Lord_Howe"
        locale="en-US"
        hourCycle={24}
        minuteStep={15}
      >
        <DateTimePickerPanel aria-label="Lord Howe panel">
          <DateTimePickerTimeColumns />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    const hour2Opt = document.querySelector<HTMLElement>(
      '[data-column="hour"] [data-option-key="2"]',
    )!
    expect(hour2Opt.getAttribute("aria-disabled")).not.toBe("true")
    await userEvent.click(hour2Opt)
    // Snaps 02:15 -> 02:30 (+11:00 = 2026-10-03T15:30:00.000Z)
    expect(
      Date.prototype.toISOString.call(
        onLordHoweChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-10-03T15:30:00.000Z")
    const min15Opt = document.querySelector<HTMLElement>(
      '[data-column="minute"] [data-option-key="15"]',
    )!
    expect(min15Opt.getAttribute("aria-disabled")).toBe("true")
    expect(min15Opt.hasAttribute("data-dst-nonexistent")).toBe(true)

    await view2.unmount()

    // 3. dstDisambiguation="reject" -> date-only Partial Selection + rejected-nonexistent (zero console warnings)
    const view3 = await render(
      <DateTimePicker
        defaultValue={mar7}
        timeZone="America/New_York"
        dstDisambiguation="reject"
        locale="en-US"
      >
        <DstProbe />
        <DateTimePickerPanel aria-label="DST reject panel">
          <DateTimePickerCalendar />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    await userEvent.click(getCalendarDayButton(8))
    expect(probeRef.current?.state.isPartial).toBe(true)
    expect(probeRef.current?.state.dst.status).toBe("rejected-nonexistent")
    expect(warnSpy).not.toHaveBeenCalled()

    await view3.unmount()

    // 4. Fall-back ambiguousCandidates + setAmbiguousOccurrence + same-day no-op + setValue bypass
    // 2026-11-01 01:30 EDT = 05:30Z, EST = 06:30Z
    const fallBackEarlier = new Date("2026-11-01T05:30:00.000Z")
    const fallBackLater = new Date("2026-11-01T06:30:00.000Z")
    const onFallBackChange = vi.fn()

    const view4 = await render(
      <DateTimePicker
        defaultValue={fallBackEarlier}
        onValueChange={onFallBackChange}
        timeZone="America/New_York"
        dstDisambiguation="earlier"
        locale="en-US"
      >
        <DstProbe />
        <DateTimePickerPanel aria-label="DST fallback panel">
          <DateTimePickerCalendar />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    expect(probeRef.current?.state.dst.status).toBe("ambiguous")
    expect(probeRef.current?.state.dst.ambiguousCandidates).toHaveLength(2)
    expect(
      Date.prototype.toISOString.call(
        probeRef.current!.state.dst.ambiguousCandidates![0],
      ),
    ).toBe("2026-11-01T05:30:00.000Z")
    expect(
      Date.prototype.toISOString.call(
        probeRef.current!.state.dst.ambiguousCandidates![1],
      ),
    ).toBe("2026-11-01T06:30:00.000Z")

    probeRef.current?.actions.setAmbiguousOccurrence("later")
    await nextFrames(2)
    expect(
      Date.prototype.toISOString.call(
        onFallBackChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-11-01T06:30:00.000Z")

    // Re-clicking same day (Nov 1) preserves the chosen 2nd occurrence without calling onValueChange
    const countAfterLater = onFallBackChange.mock.calls.length
    await userEvent.click(getCalendarDayButton(1))
    expect(onFallBackChange).toHaveBeenCalledTimes(countAfterLater)
    expect(
      Date.prototype.toISOString.call(probeRef.current!.state.value!),
    ).toBe("2026-11-01T06:30:00.000Z")

    // Switch back to earlier, then prove setValue bypasses dstDisambiguation="earlier"
    probeRef.current?.actions.setAmbiguousOccurrence("earlier")
    await nextFrames(2)
    expect(
      Date.prototype.toISOString.call(probeRef.current!.state.value!),
    ).toBe("2026-11-01T05:30:00.000Z")

    probeRef.current?.actions.setValue(fallBackLater)
    await nextFrames(2)
    expect(
      Date.prototype.toISOString.call(probeRef.current!.state.value!),
    ).toBe("2026-11-01T06:30:00.000Z")

    await view4.unmount()
  })

  it("honors dstDisambiguation reject, earlier, compatible/later, and bounds when typing nonexistent spring-forward wall time in TimeInput (QA-D2)", async () => {
    const mar8At0100 = new Date("2026-03-08T06:00:00.000Z") // 01:00 EST
    const probeRef: { current: UseDateTimePickerResult | null } = {
      current: null,
    }
    const iso = (d: unknown) => Date.prototype.toISOString.call(d as Date)
    function DstInputProbe() {
      probeRef.current = useDateTimePicker()
      return null
    }
    const runDstInput = async (opts: {
      readonly disambiguation: "reject" | "earlier" | "compatible" | "later"
      readonly onValueChange: (value: Date | undefined) => void
      readonly onInvalidInput?: ((rawText: string) => void) | undefined
      readonly minDateTime?: Date | undefined
    }) => {
      const view = await render(
        <DateTimePicker
          defaultValue={mar8At0100}
          onValueChange={opts.onValueChange}
          onInvalidInput={opts.onInvalidInput}
          minDateTime={opts.minDateTime}
          timeZone="America/New_York"
          dstDisambiguation={opts.disambiguation}
          locale="en-US"
          hourCycle={12}
          minuteStep={30}
        >
          <DstInputProbe />
          <DateTimePickerTrigger aria-label="DST input trigger">
            <DateTimePickerValue />
          </DateTimePickerTrigger>
          <DateTimePickerContent>
            <DateTimePickerTimeInput aria-label="DST wall time input" />
          </DateTimePickerContent>
        </DateTimePicker>,
      )
      await page.getByRole("button", { name: "DST input trigger" }).click()
      const input = page.getByRole("textbox", { name: "DST wall time input" })
      await userEvent.click(input)
      await userEvent.clear(input)
      await userEvent.type(input, "2:30 AM{Enter}")
      await nextFrames(2)
      return { view, input }
    }

    // 1. "reject": marks aria-invalid="true", sets rejected-nonexistent partial state, stays open, no pre-snap
    const onRejectChange = vi.fn()
    const onRejectInvalid = vi.fn()
    const r1 = await runDstInput({
      disambiguation: "reject",
      onValueChange: onRejectChange,
      onInvalidInput: onRejectInvalid,
    })
    expect(onRejectChange).not.toHaveBeenCalled()
    expect(onRejectInvalid).toHaveBeenCalledWith("2:30 AM")
    await expect.element(r1.input).toHaveAttribute("aria-invalid", "true")
    expect(probeRef.current?.state.dst.status).toBe("rejected-nonexistent")
    expect(probeRef.current?.state.isPartial).toBe(true)
    expect(
      document.querySelector('[data-date-time-picker-part="content"]'),
    ).not.toBeNull()
    await userEvent.clear(r1.input)
    await userEvent.type(r1.input, "3:30 AM{Enter}")
    await expect
      .poll(() =>
        document.querySelector('[data-date-time-picker-part="content"]'),
      )
      .toBeNull()
    expect(iso(onRejectChange.mock.calls.at(-1)?.[0])).toBe(
      "2026-03-08T07:30:00.000Z",
    )
    expect(probeRef.current?.state.dst.status).toBe("unique")
    await r1.view.unmount()

    // 2. "earlier" -> 01:30 EST (06:30Z); "compatible" / "later" -> 03:30 EDT (07:30Z)
    for (const [disambiguation, expectedIso] of [
      ["earlier", "2026-03-08T06:30:00.000Z"],
      ["compatible", "2026-03-08T07:30:00.000Z"],
      ["later", "2026-03-08T07:30:00.000Z"],
    ] as const) {
      const onShiftChange = vi.fn()
      const r = await runDstInput({
        disambiguation,
        onValueChange: onShiftChange,
      })
      expect(onShiftChange).toHaveBeenCalledTimes(1)
      expect(iso(onShiftChange.mock.calls[0]?.[0])).toBe(expectedIso)
      expect(probeRef.current?.state.dst.status).toBe("shifted")
      await r.view.unmount()
    }

    // 3. Bounds enforcement: "earlier" shifts to 01:30 EST < minDateTime (01:45 EST) -> rejected & stays open
    const onBoundedChange = vi.fn()
    const r4 = await runDstInput({
      disambiguation: "earlier",
      onValueChange: onBoundedChange,
      minDateTime: new Date("2026-03-08T06:45:00.000Z"),
    })
    expect(onBoundedChange).not.toHaveBeenCalled()
    await expect.element(r4.input).toHaveAttribute("aria-invalid", "true")
    expect(
      document.querySelector('[data-date-time-picker-part="content"]'),
    ).not.toBeNull()
    await r4.view.unmount()
  })
})

describe("DateTimePicker Presets, Now, bounds & atomic Clear/Reset", () => {
  it("supports static & Dec-31 resolveOnSelect Presets, Now snapping, and minDateTime/maxDateTime/disabled enforcement", async () => {
    const onValueChange = vi.fn()
    const dec31Now = new Date("2026-12-31T20:07:32.000Z")
    const staticValid = new Date("2026-12-31T15:00:00.000Z")
    const staticOutOfBounds = new Date("2026-12-20T10:00:00.000Z")

    const view = await render(
      <DateTimePicker
        defaultValue={staticValid}
        onValueChange={onValueChange}
        timeZone="UTC"
        locale="en-US"
        hourCycle={24}
        minuteStep={15}
        minDateTime={new Date("2026-12-30T10:00:00.000Z")}
        maxDateTime={new Date("2027-01-02T17:00:00.000Z")}
        disabledDates={new Date("2027-01-02T12:00:00.000Z")}
        getNow={() => dec31Now}
      >
        <DateTimePickerTrigger aria-label="Bounds trigger">
          <DateTimePickerValue />
        </DateTimePickerTrigger>
        <DateTimePickerContent>
          <DateTimePickerPresets aria-label="Year-end presets">
            <DateTimePickerPreset value={staticValid}>
              Dec 31 15:00
            </DateTimePickerPreset>
            <DateTimePickerPreset value={staticOutOfBounds}>
              Expired Dec 20
            </DateTimePickerPreset>
            <DateTimePickerPreset
              resolveOnSelect={({ todayParts, timeZone }) => {
                const next = new Date(
                  Date.UTC(
                    todayParts.year,
                    todayParts.month - 1,
                    todayParts.day + 1,
                  ),
                )
                const resolved = resolveWallDateTime(
                  {
                    year: next.getUTCFullYear(),
                    month: next.getUTCMonth() + 1,
                    day: next.getUTCDate(),
                    hour: 9,
                    minute: 0,
                    second: 0,
                  },
                  { timeZone },
                )
                return resolved.epochMs !== undefined
                  ? new Date(resolved.epochMs)
                  : undefined
              }}
            >
              New Year 09:00
            </DateTimePickerPreset>
          </DateTimePickerPresets>
          <DateTimePickerCalendar />
          <DateTimePickerTimeSlots>
            <DateTimePickerTimeSlot value="09:45" />
            <DateTimePickerTimeSlot value="10:00" />
          </DateTimePickerTimeSlots>
          <DateTimePickerFooter visibility="always">
            <DateTimePickerNow />
          </DateTimePickerFooter>
        </DateTimePickerContent>
      </DateTimePicker>,
    )

    await page.getByRole("button", { name: "Bounds trigger" }).click()

    // Static matching preset has aria-current="true"; out-of-bounds static preset is disabled
    await expect
      .element(page.getByRole("button", { name: "Dec 31 15:00" }))
      .toHaveAttribute("aria-current", "true")
    await expect
      .element(page.getByRole("button", { name: "Expired Dec 20" }))
      .toBeDisabled()

    // Limit-day TimeGrid enforcement: click min day (Dec 30) -> 09:45 disabled, 10:00 enabled
    await userEvent.click(getCalendarDayButton(30))
    expect(
      document
        .querySelector('[data-slot-value="09:45"]')
        ?.hasAttribute("disabled"),
    ).toBe(true)
    expect(
      document
        .querySelector('[data-slot-value="10:00"]')
        ?.hasAttribute("disabled"),
    ).toBe(false)

    // Clicking Now reads getNow (20:07 -> snaps to 20:00), keeps Popover open
    await page.getByRole("button", { name: "Now" }).click()
    expect(
      document.querySelector('[data-date-time-picker-part="content"]'),
    ).not.toBeNull()
    expect(
      Date.prototype.toISOString.call(
        onValueChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-12-31T20:00:00.000Z")

    // resolveOnSelect across Dec 31 -> 2027-01-01T09:00:00.000Z & closes Popover
    await page.getByRole("button", { name: "New Year 09:00" }).click()
    expect(
      Date.prototype.toISOString.call(
        onValueChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2027-01-01T09:00:00.000Z")
    await expect
      .poll(() =>
        document.querySelector('[data-date-time-picker-part="content"]'),
      )
      .toBeNull()

    // Reopen Popover -> calendar month aligned to January 2027 & disabled day (Jan 2) is disabled
    await page.getByRole("button", { name: "Bounds trigger" }).click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]')?.textContent)
      .toContain("January 2027")
    expect(getCalendarDayButton(2).disabled).toBe(true)

    await view.unmount()
  })

  it("clears and resets atomically in immediate mode (outside footer & visibility='always') and buffers Staged Draft in staged mode", async () => {
    const onValueChange = vi.fn()
    const defaultInstant = new Date("2026-06-15T14:00:00.000Z")
    const resetInstant = new Date("2026-07-04T10:30:00.000Z")

    const view1 = await render(
      <DateTimePicker
        defaultValue={defaultInstant}
        resetValue={resetInstant}
        onValueChange={onValueChange}
        timeZone="UTC"
        locale="en-US"
        hourCycle={24}
        minuteStep={30}
      >
        <DateTimePickerTrigger aria-label="Immediate clear trigger">
          <DateTimePickerValue placeholder="Cleared" />
        </DateTimePickerTrigger>
        <DateTimePickerContent>
          <DateTimePickerHeader>
            <DateTimePickerTitle>Immediate actions</DateTimePickerTitle>
            {/* Explicit Clear outside hidden default Footer */}
            <DateTimePickerClear>Header Clear</DateTimePickerClear>
          </DateTimePickerHeader>
          <DateTimePickerCalendar />
          <DateTimePickerTimeInput aria-label="Immediate time input" />
          {/* Default Footer returns null in immediate mode */}
          <DateTimePickerFooter />
          {/* Opt-in visibility="always" Footer */}
          <DateTimePickerFooter visibility="always">
            <DateTimePickerReset />
          </DateTimePickerFooter>
        </DateTimePickerContent>
      </DateTimePicker>,
    )

    await page.getByRole("button", { name: "Immediate clear trigger" }).click()
    // Default Footer hidden (Apply not rendered), while Header Clear and visibility="always" Reset are visible
    expect(
      document.querySelector('[data-slot="selection-commit-apply"]'),
    ).toBeNull()

    // Type invalid pending text in TimeInput, then click Header Clear -> clears value + pending text atomically without closing
    const timeInput = page.getByRole("textbox", {
      name: "Immediate time input",
    })
    await userEvent.clear(timeInput)
    await userEvent.type(timeInput, "invalid-text")
    await page.getByRole("button", { name: "Header Clear" }).click()

    expect(
      document.querySelector('[data-date-time-picker-part="content"]'),
    ).not.toBeNull()
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBeUndefined()
    await expect.element(timeInput).toHaveValue("")

    // Reset restores resetValue (July 4 10:30 UTC), realigns month to July 2026, and stays open
    await page.getByRole("button", { name: "Reset" }).click()
    expect(
      document.querySelector('[data-date-time-picker-part="content"]'),
    ).not.toBeNull()
    expect(
      Date.prototype.toISOString.call(
        onValueChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-07-04T10:30:00.000Z")
    expect(
      document.querySelector('[data-slot="calendar"]')?.textContent,
    ).toContain("July 2026")

    await view1.unmount()

    // Staged mode (`dismissPolicy="discard"`): Escape discards draft; Apply commits & closes
    const onStagedChange = vi.fn()
    const view2 = await render(
      <DateTimePicker
        defaultValue={defaultInstant}
        onValueChange={onStagedChange}
        commitMode="staged"
        timeZone="UTC"
        locale="en-US"
        hourCycle={24}
        minuteStep={30}
      >
        <DateTimePickerTrigger aria-label="Staged trigger">
          <DateTimePickerValue />
        </DateTimePickerTrigger>
        <DateTimePickerContent>
          <DateTimePickerCalendar />
          <DateTimePickerTimeSlots>
            <DateTimePickerTimeSlot value="16:00" />
          </DateTimePickerTimeSlots>
          <DateTimePickerFooter>
            <DateTimePickerCancel />
            <DateTimePickerApply />
          </DateTimePickerFooter>
        </DateTimePickerContent>
      </DateTimePicker>,
    )

    await page.getByRole("button", { name: "Staged trigger" }).click()
    await userEvent.click(
      document.querySelector<HTMLElement>('[data-slot-value="16:00"]')!,
    )
    expect(onStagedChange).not.toHaveBeenCalled()
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() =>
        document.querySelector('[data-date-time-picker-part="content"]'),
      )
      .toBeNull()
    expect(onStagedChange).not.toHaveBeenCalled()

    await page.getByRole("button", { name: "Staged trigger" }).click()
    await userEvent.click(
      document.querySelector<HTMLElement>('[data-slot-value="16:00"]')!,
    )
    await page.getByRole("button", { name: "Apply" }).click()
    await expect
      .poll(() =>
        document.querySelector('[data-date-time-picker-part="content"]'),
      )
      .toBeNull()
    expect(onStagedChange).toHaveBeenCalledTimes(1)
    expect(
      Date.prototype.toISOString.call(
        onStagedChange.mock.calls[0]?.[0] as Date,
      ),
    ).toBe("2026-06-15T16:00:00.000Z")

    await view2.unmount()
  })
})
