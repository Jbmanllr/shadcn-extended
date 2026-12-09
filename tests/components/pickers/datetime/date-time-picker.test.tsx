import { memo, useState, type FormEvent } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { TZDate } from "react-day-picker"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerCalendar,
  DateTimePickerCancel,
  DateTimePickerClear,
  DateTimePickerClose,
  DateTimePickerContent,
  DateTimePickerDescription,
  DateTimePickerFooter,
  DateTimePickerHeader,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerPreset,
  DateTimePickerPresets,
  DateTimePickerReset,
  DateTimePickerTimeColumn,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  DateTimePickerTimeList,
  DateTimePickerTimeSlot,
  DateTimePickerTimeSlots,
  DateTimePickerTitle,
  DateTimePickerTrigger,
  DateTimePickerValue,
  useDateTimePicker,
  type UseDateTimePickerResult,
} from "@/components/ui/date-time-picker"
import {
  useDateTimePickerConfig,
  type DateTimePickerConfigContextValue,
} from "@/components/ui/date-time-picker-base"
import { Separator } from "@/components/ui/separator"
import { resolveWallDateTime } from "@shadcn-extended/time/dst"
import { DateTimePickerDemo } from "../../../../registry/shadcn/examples/pickers/datetime/date-time-picker-demo"
import { runAxe } from "../../../setup/axe"
import {
  emulateFineDesktop,
  expectCenteredVerticalSeparator,
  expectFocusRingUnclipped,
  expectVisuallyChecked,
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

describe("DateTimePicker Popover & all 4 Time* views", () => {
  it("opens Popover without clobbering data-slot, enforces render parity, and exercises all 4 Time* views", async () => {
    const onValueChange = vi.fn()
    const initial = new Date("2026-06-15T14:00:00.000Z") // 10:00 EDT

    const view = await render(
      <DateTimePicker
        defaultValue={initial}
        onValueChange={onValueChange}
        timeZone="America/New_York"
        locale="en-US"
        hourCycle={24}
        minTime="09:00"
        maxTime="14:00"
        minuteStep={30}
      >
        <DateTimePickerTrigger aria-label="Schedule trigger">
          <DateTimePickerValue placeholder="Pick schedule" />
        </DateTimePickerTrigger>
        <DateTimePickerContent>
          <DateTimePickerHeader>
            <DateTimePickerTitle>Schedule meeting</DateTimePickerTitle>
            <DateTimePickerDescription>
              Pick date and time
            </DateTimePickerDescription>
            <DateTimePickerClose aria-label="Close schedule" />
          </DateTimePickerHeader>
          <div className="flex items-start gap-2">
            <DateTimePickerCalendar />
            <div className="flex flex-col gap-2 p-2">
              <DateTimePickerTimeInput aria-label="Popover time input" />
              <DateTimePickerTimeColumns>
                <DateTimePickerTimeColumn type="hour" />
                <DateTimePickerTimeColumn type="minute" />
              </DateTimePickerTimeColumns>
            </div>
            <div className="flex flex-col gap-2 p-2">
              <DateTimePickerTimeSlots aria-label="Popover slots">
                <DateTimePickerTimeSlot value="11:30" />
                <DateTimePickerTimeSlot value="12:00" />
              </DateTimePickerTimeSlots>
              <DateTimePickerTimeList
                aria-label="Popover list"
                className="max-h-40"
              />
            </div>
          </div>
          <DateTimePickerFooter visibility="always">
            <DateTimePickerNow
              render={(props) => <span {...props} />}
              nativeButton={false}
            />
          </DateTimePickerFooter>
        </DateTimePickerContent>
      </DateTimePicker>,
    )

    const trigger = page.getByRole("button", { name: "Schedule trigger" })
    await expect
      .element(trigger)
      .toHaveAttribute("data-date-time-picker-part", "trigger")
    await expect
      .element(trigger)
      .not.toHaveAttribute("data-slot", "date-time-picker-trigger")
    await trigger.click()

    const content = document.querySelector<HTMLElement>(
      '[data-date-time-picker-part="content"]',
    )
    expect(content).not.toBeNull()
    expect(content?.getAttribute("data-slot")).toBe("popover-content")
    expect(
      document.querySelector('[data-date-time-picker-part="header"]'),
    ).not.toBeNull()
    expect(
      document.querySelector('[data-date-time-picker-part="title"]'),
    ).not.toBeNull()
    expect(
      document.querySelector('[data-date-time-picker-part="description"]'),
    ).not.toBeNull()
    expect(
      document.querySelector('[data-date-time-picker-part="close"]'),
    ).not.toBeNull()

    // Function-form render on Now does not leak type="button" onto <span>
    const nowEl = document.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-now"]',
    )
    expect(nowEl?.tagName).toBe("SPAN")
    expect(nowEl?.hasAttribute("type")).toBe(false)

    // 1. TimeColumns keeps Popover open (`{ close: false }`)
    const hour11 = document.querySelector<HTMLElement>(
      '[data-column="hour"] [data-option-key="11"]',
    )!
    await userEvent.click(hour11)
    expect(
      document.querySelector('[data-date-time-picker-part="content"]'),
    ).not.toBeNull()
    const afterCol = onValueChange.mock.calls.at(-1)?.[0] as Date
    expect(afterCol).toBeInstanceOf(TZDate)
    expect(Date.prototype.toISOString.call(afterCol)).toBe(
      "2026-06-15T15:00:00.000Z",
    )

    // 2. TimeInput tolerant edit on blur keeps Popover open (`{ close: false }`)
    const input = page.getByRole("textbox", { name: "Popover time input" })
    await userEvent.clear(input)
    await userEvent.type(input, "13:30{Tab}")
    await nextFrames(2)
    expect(
      document.querySelector('[data-date-time-picker-part="content"]'),
    ).not.toBeNull()
    expect(
      Date.prototype.toISOString.call(
        onValueChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-06-15T17:30:00.000Z")

    // 3. TimeSlots completes and honors closeOnSelect (true by default)
    const slot1130 = document.querySelector<HTMLElement>(
      '[data-slot-value="11:30"]',
    )!
    await userEvent.click(slot1130)
    await expect
      .poll(() =>
        document.querySelector('[data-date-time-picker-part="content"]'),
      )
      .toBeNull()
    expect(
      Date.prototype.toISOString.call(
        onValueChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-06-15T15:30:00.000Z")

    // 4. TimeList completes and honors closeOnSelect (true by default)
    await trigger.click()
    await expect
      .poll(() =>
        document.querySelector('[data-date-time-picker-part="content"]'),
      )
      .not.toBeNull()
    const list1200 = document.querySelector<HTMLElement>(
      '[data-list-value="12:00"]',
    )!
    await userEvent.click(list1200)
    await expect
      .poll(() =>
        document.querySelector('[data-date-time-picker-part="content"]'),
      )
      .toBeNull()
    expect(
      Date.prototype.toISOString.call(
        onValueChange.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-06-15T16:00:00.000Z")

    await view.unmount()
  })
})

describe("DateTimePicker inline Panel guards & readOnly", () => {
  it("enforces all 4 inline guards: requestClose no-op, hidden clock trigger + external warnDevOnce, root id + scoped Title sync, and mount centering", async () => {
    const onOpenChange = vi.fn()
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const hookRef: { current: UseDateTimePickerResult | null } = {
      current: null,
    }

    function HookProbe() {
      hookRef.current = useDateTimePicker()
      return null
    }

    function Harness() {
      const [useCustomTitle, setUseCustomTitle] = useState(true)
      const [showTrigger, setShowTrigger] = useState(true)

      return (
        <div>
          <button
            type="button"
            onClick={() => {
              setUseCustomTitle((prev) => !prev)
            }}
          >
            Toggle title render
          </button>
          <button
            type="button"
            onClick={() => {
              setShowTrigger((prev) => !prev)
            }}
          >
            Toggle trigger
          </button>
          <DateTimePicker
            id="shared-dt-root"
            defaultValue={new Date("2026-06-15T18:00:00.000Z")}
            timeZone="UTC"
            locale="en-US"
            hourCycle={24}
            minuteStep={30}
            onOpenChange={onOpenChange}
          >
            <HookProbe />
            {/* External TimeInput without Content emits warnDevOnce & renders null */}
            <DateTimePickerTimeInput aria-label="Forbidden external input" />
            {showTrigger ? (
              <DateTimePickerTrigger aria-label="Companion trigger">
                <DateTimePickerValue />
              </DateTimePickerTrigger>
            ) : null}
            <DateTimePickerPanel>
              <DateTimePickerHeader>
                {useCustomTitle ? (
                  <DateTimePickerTitle
                    render={(props) => (
                      <h4 {...props} id="custom-inline-title" />
                    )}
                  >
                    Inline heading
                  </DateTimePickerTitle>
                ) : (
                  <DateTimePickerTitle>Inline heading</DateTimePickerTitle>
                )}
                <DateTimePickerDescription>
                  Inline description
                </DateTimePickerDescription>
                <DateTimePickerClose />
              </DateTimePickerHeader>
              <DateTimePickerTimeInput aria-label="Inline panel input" />
              <DateTimePickerTimeColumns />
              <DateTimePickerTimeSlots>
                <DateTimePickerTimeSlot value="19:00" />
              </DateTimePickerTimeSlots>
            </DateTimePickerPanel>
          </DateTimePicker>
        </div>
      )
    }

    const view = await render(<Harness />)
    await nextFrames(3)

    const panel = document.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-panel"]',
    )!
    expect(panel.getAttribute("role")).toBe("group")
    expect(
      document.querySelector('[data-date-time-picker-part="close"]'),
    ).toBeNull()

    // Guard 2: external TimeInput returned null with warnDevOnce; inline TimeInput hides clock trigger
    expect(
      document.querySelector('[aria-label="Forbidden external input"]'),
    ).toBeNull()
    expect(
      document.querySelector('[aria-label="Inline panel input"]'),
    ).not.toBeNull()
    expect(
      document.querySelector('[data-slot="time-picker-input-trigger"]'),
    ).toBeNull()
    expect(warnSpy).toHaveBeenCalled()

    // Guard 3a: scoped Title DOM-id sync via function render, then reverts cleanly without sticky loop
    expect(panel.getAttribute("aria-labelledby")).toBe("custom-inline-title")
    await page.getByRole("button", { name: "Toggle title render" }).click()
    await nextFrames(2)
    const fallbackTitleId = panel.getAttribute("aria-labelledby")
    expect(fallbackTitleId).toBeTruthy()
    expect(fallbackTitleId).not.toBe("custom-inline-title")
    expect(document.getElementById(fallbackTitleId!)).not.toBeNull()

    // Guard 3b: root id precedence (Trigger claims id when present; no duplicate IDs)
    expect(document.querySelectorAll("#shared-dt-root")).toHaveLength(1)
    expect(
      document
        .querySelector("#shared-dt-root")
        ?.getAttribute("data-date-time-picker-part"),
    ).toBe("trigger")

    await page.getByRole("button", { name: "Toggle trigger" }).click()
    await nextFrames(2)
    expect(document.querySelectorAll("#shared-dt-root")).toHaveLength(1)
    expect(
      document.querySelector("#shared-dt-root")?.getAttribute("role"),
    ).toBe("option")

    // Guard 4: mount-time centering of hour 18 while open === false
    const hourList = document.querySelector<HTMLElement>(
      '[data-column="hour"][data-slot="date-time-picker-time-column-list"]',
    )!
    expect(hourList.scrollTop).toBeGreaterThan(0)

    // Guard 1: selecting slot or calling cancel in inline Panel never triggers onOpenChange
    await userEvent.click(
      document.querySelector<HTMLElement>('[data-slot-value="19:00"]')!,
    )
    hookRef.current?.actions.cancel()
    expect(onOpenChange).not.toHaveBeenCalled()

    await view.unmount()
  })

  it("blocks all edits on inline DateTimePickerPanel when readOnly is true", async () => {
    const onValueChange = vi.fn()
    const initial = new Date("2026-06-15T14:00:00.000Z")

    const view = await render(
      <DateTimePicker
        defaultValue={initial}
        onValueChange={onValueChange}
        timeZone="UTC"
        locale="en-US"
        hourCycle={24}
        minuteStep={30}
        readOnly
        getNow={() => new Date("2026-06-20T09:00:00.000Z")}
      >
        <DateTimePickerPanel aria-label="Read-only panel">
          <DateTimePickerPresets aria-label="Read-only presets">
            <DateTimePickerPreset value={new Date("2026-06-16T10:00:00.000Z")}>
              Next day
            </DateTimePickerPreset>
          </DateTimePickerPresets>
          <DateTimePickerCalendar />
          <DateTimePickerTimeColumns />
          <DateTimePickerTimeInput aria-label="Read-only time input" />
          <DateTimePickerFooter visibility="always">
            <DateTimePickerNow />
            <DateTimePickerClear />
            <DateTimePickerReset />
          </DateTimePickerFooter>
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    const panel = document.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-panel"]',
    )!
    expect(panel.hasAttribute("data-readonly")).toBe(true)
    expect(
      document
        .querySelector('[role="listbox"][data-column="hour"]')
        ?.getAttribute("aria-readonly"),
    ).toBe("true")
    expect(
      document
        .querySelector<HTMLInputElement>('[aria-label="Read-only time input"]')
        ?.hasAttribute("readonly"),
    ).toBe(true)

    await userEvent.click(getCalendarDayButton(16))
    await userEvent.click(
      document.querySelector<HTMLElement>(
        '[data-column="hour"] [data-option-key="15"]',
      )!,
    )
    expect(onValueChange).not.toHaveBeenCalled()

    await view.unmount()
  })
})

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

describe("DateTimePicker native <form>, setCustomValidity & symmetric reset", () => {
  it("submits iso-utc/iso-offset/custom formats, routes setCustomValidity to visible TimeInput then proxy, and resets symmetrically", async () => {
    const submitted: Record<string, string>[] = []
    const defaultUtc = new Date("2026-06-15T18:30:00.000Z") // 14:30 EDT

    function FormHarness() {
      const [controlled, setControlled] = useState<Date | undefined>(defaultUtc)

      const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        submitted.push({
          utc: String(data.get("utcField") ?? ""),
          offset: String(data.get("offsetField") ?? ""),
          custom: String(data.get("customField") ?? ""),
          controlled: String(data.get("controlledField") ?? ""),
        })
      }

      return (
        <form id="dt-test-form" onSubmit={handleSubmit}>
          <DateTimePicker
            name="utcField"
            defaultValue={defaultUtc}
            timeZone="America/New_York"
            locale="en-US"
          >
            <DateTimePickerPanel aria-label="UTC form panel">
              <DateTimePickerCalendar />
            </DateTimePickerPanel>
          </DateTimePicker>

          <DateTimePicker
            name="offsetField"
            defaultValue={defaultUtc}
            timeZone="America/New_York"
            formValueFormat="iso-offset"
          >
            <DateTimePickerTrigger aria-label="Offset trigger">
              <DateTimePickerValue />
            </DateTimePickerTrigger>
          </DateTimePicker>

          <DateTimePicker
            name="customField"
            defaultValue={defaultUtc}
            timeZone="America/New_York"
            formValueFormat={(d, ctx) => `${ctx.timeZone}:${d.getTime()}`}
          >
            <DateTimePickerTrigger aria-label="Custom trigger">
              <DateTimePickerValue />
            </DateTimePickerTrigger>
          </DateTimePicker>

          <DateTimePicker
            name="controlledField"
            value={controlled}
            onValueChange={setControlled}
            timeZone="America/New_York"
          >
            <DateTimePickerTrigger aria-label="Controlled trigger">
              <DateTimePickerValue />
            </DateTimePickerTrigger>
          </DateTimePicker>

          <Button type="submit">Submit all</Button>
          <Button type="reset" variant="outline">
            Reset all
          </Button>
        </form>
      )
    }

    const view1 = await render(<FormHarness />)
    // Edit uncontrolled utcField day to June 16, submit, then reset
    const utcPanel = document.querySelector<HTMLElement>(
      '[aria-label="UTC form panel"]',
    )!
    const day16 = Array.from(
      utcPanel.querySelectorAll<HTMLButtonElement>(
        'td:not([data-outside="true"]) button[data-day]',
      ),
    ).find((b) => b.textContent?.trim() === "16")!
    await userEvent.click(day16)

    await page.getByRole("button", { name: "Submit all" }).click()
    expect(submitted[0]).toEqual({
      utc: "2026-06-16T18:30:00.000Z",
      offset: "2026-06-15T14:30:00-04:00",
      custom: `America/New_York:${defaultUtc.getTime()}`,
      controlled: "2026-06-15T18:30:00.000Z",
    })

    // Native form reset restores uncontrolled utcField to June 15 and keeps controlled value intact
    await page.getByRole("button", { name: "Reset all" }).click()
    await nextFrames(3)
    await page.getByRole("button", { name: "Submit all" }).click()
    expect(submitted[1]?.utc).toBe("2026-06-15T18:30:00.000Z")
    expect(submitted[1]?.controlled).toBe("2026-06-15T18:30:00.000Z")

    await view1.unmount()

    // Partial Selection setCustomValidity: visible TimeInput prioritized, then sr-only proxy fallback, then cleared
    function ValidityHarness() {
      const [showVisibleInput, setShowVisibleInput] = useState(true)
      return (
        <div>
          <button
            type="button"
            onClick={() => {
              setShowVisibleInput((prev) => !prev)
            }}
          >
            Toggle visible TimeInput
          </button>
          <form id="validity-form">
            <DateTimePicker
              name="partialField"
              defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
              timeZone="UTC"
              locale="en-US"
              hourCycle={24}
              minuteStep={30}
            >
              <DateTimePickerPanel aria-label="Validity panel">
                <DateTimePickerCalendar />
                {showVisibleInput ? (
                  <DateTimePickerTimeInput aria-label="Visible validity input" />
                ) : null}
                <DateTimePickerTimeSlots>
                  <DateTimePickerTimeSlot value="10:00" />
                </DateTimePickerTimeSlots>
                <DateTimePickerFooter visibility="always">
                  <DateTimePickerClear />
                </DateTimePickerFooter>
              </DateTimePickerPanel>
            </DateTimePicker>
          </form>
        </div>
      )
    }

    const view2 = await render(<ValidityHarness />)
    const formEl = document.getElementById("validity-form") as HTMLFormElement
    const proxy = formEl.querySelector<HTMLInputElement>(
      '[data-slot="date-time-picker-field"]',
    )!

    // Click day 14 without time -> Partial Selection
    await userEvent.click(getCalendarDayButton(14))
    await nextFrames(2)

    const visibleInput = formEl.querySelector<HTMLInputElement>(
      '[aria-label="Visible validity input"]',
    )!
    expect(formEl.checkValidity()).toBe(false)
    expect(visibleInput.validationMessage).not.toBe("")
    expect(proxy.validationMessage).toBe("")

    // Unmount visible TimeInput -> falls back to sr-only proxy
    await page.getByRole("button", { name: "Toggle visible TimeInput" }).click()
    await nextFrames(2)
    expect(formEl.checkValidity()).toBe(false)
    expect(proxy.validationMessage).not.toBe("")

    // Complete selection -> clears setCustomValidity("") on proxy
    await userEvent.click(
      document.querySelector<HTMLElement>('[data-slot-value="10:00"]')!,
    )
    await nextFrames(2)
    expect(proxy.validationMessage).toBe("")
    expect(formEl.checkValidity()).toBe(true)

    await view2.unmount()
  })
})

describe("DateTimePicker computed CSS invariants, Demo & axe", () => {
  it("satisfies expectFocusRingUnclipped, expectVisuallyChecked, expectCenteredVerticalSeparator, and zero axe violations across Popover, Panel & Demo", async () => {
    const view1 = await render(
      <main>
        <DateTimePicker
          defaultValue={new Date("2026-06-15T14:00:00.000Z")}
          timeZone="UTC"
          locale="en-US"
          hourCycle={24}
          minuteStep={30}
        >
          <DateTimePickerPanel aria-label="CSS invariants panel">
            <DateTimePickerHeader>
              <div className="flex items-center gap-2">
                <DateTimePickerTitle render={<h4 />}>
                  Computed CSS check
                </DateTimePickerTitle>
                <Separator
                  orientation="vertical"
                  className="h-4 data-vertical:self-center"
                  data-test-sep=""
                />
                <DateTimePickerClear size="sm" variant="ghost" />
              </div>
            </DateTimePickerHeader>
            <div className="flex">
              <DateTimePickerCalendar />
              <DateTimePickerTimeColumns />
            </div>
          </DateTimePickerPanel>
        </DateTimePicker>
      </main>,
    )

    await nextFrames(3)

    // expectVisuallyChecked on selected single calendar day
    const selectedDay = document.querySelector<HTMLElement>(
      '[data-slot="calendar"] button[data-selected-single="true"]',
    )!
    expect(selectedDay).not.toBeNull()
    expectVisuallyChecked(selectedDay, true)

    // expectFocusRingUnclipped on active TimeColumn option inside overflow-y-auto listbox
    const activeHour = document.querySelector<HTMLElement>(
      '[data-column="hour"] [data-option-key="14"]',
    )!
    activeHour.focus()
    await nextFrames(2)
    expectFocusRingUnclipped(activeHour, 2)

    // expectCenteredVerticalSeparator on vertical Separator in header flex container
    const sep = document.querySelector<HTMLElement>("[data-test-sep]")!
    expectCenteredVerticalSeparator(sep)

    expect((await runAxe(document.body)).violations).toEqual([])
    await view1.unmount()

    // Demo smoke at desktop (1280x900) and phone (390x844) with zero overflow & zero axe violations
    const view2 = await render(
      <main className="p-4">
        <DateTimePickerDemo />
      </main>,
    )
    await nextFrames(2)
    expect((await runAxe(document.body)).violations).toEqual([])

    // Submit form in demo -> renders submitted ISO UTC value
    await page.getByRole("button", { name: "Submit" }).click()
    await expect
      .element(page.getByText("Submitted: 2026-06-18T18:00:00.000Z"))
      .toBeVisible()
    await page.getByRole("button", { name: "Reset Form" }).click()

    // Check 390x844 mobile width has zero horizontal overflow and zero axe violations
    await page.viewport(390, 844)
    await nextFrames(2)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391)
    expect((await runAxe(document.body)).violations).toEqual([])

    await view2.unmount()
  })

  it("respects vetoed onOpenChange without flushing dirty input (S1) and announces post-flush committed value on direct Apply (S4)", async () => {
    const initial = new Date("2026-06-15T14:00:00.000Z")
    const vetoedOnChange = vi.fn()
    const openImperativelyBox: { current: ((next: boolean) => void) | null } = {
      current: null,
    }
    function VetoProbe() {
      const { actions } = useDateTimePicker()
      openImperativelyBox.current = actions.setOpen
      return null
    }
    const view1 = await render(
      <main>
        <DateTimePicker
          defaultValue={initial}
          timeZone="UTC"
          locale="en-US"
          hourCycle={24}
          onValueChange={vetoedOnChange}
          onOpenChange={(nextOpen, details) => {
            if (nextOpen) {
              details.cancel()
            }
          }}
        >
          <VetoProbe />
          <DateTimePickerPanel aria-label="Veto datetime panel">
            <DateTimePickerTimeInput aria-label="Veto datetime input" />
          </DateTimePickerPanel>
          <DateTimePickerTrigger aria-label="Veto datetime trigger">
            <DateTimePickerValue />
          </DateTimePickerTrigger>
          <DateTimePickerContent>
            <DateTimePickerCalendar />
          </DateTimePickerContent>
        </DateTimePicker>
      </main>,
    )

    const dtInput = document.querySelector<HTMLInputElement>(
      '[aria-label="Veto datetime input"]',
    )!
    await userEvent.click(dtInput)
    await userEvent.clear(dtInput)
    await userEvent.type(dtInput, "18:15")
    document
      .querySelector<HTMLButtonElement>('[aria-label="Veto datetime trigger"]')!
      .click()
    openImperativelyBox.current?.(true)
    await nextFrames(2)

    expect(vetoedOnChange).not.toHaveBeenCalled()
    expect(
      document.querySelector('[data-date-time-picker-part="content"]'),
    ).toBeNull()
    expect(dtInput.value).toBe("18:15")
    await view1.unmount()

    // S4: direct input typing without prior blur then clicking Apply announces post-flush committed value
    const announceSpy = vi.fn((d: Date | undefined) =>
      d ? `Committed ${Date.prototype.toISOString.call(d)}` : "Cleared",
    )
    const onStagedCommit = vi.fn()
    const view2 = await render(
      <main>
        <DateTimePicker
          defaultValue={initial}
          commitMode="staged"
          timeZone="UTC"
          locale="en-US"
          hourCycle={24}
          onValueChange={onStagedCommit}
          getSelectionAnnouncement={announceSpy}
        >
          <DateTimePickerPanel aria-label="Staged datetime announce panel">
            <DateTimePickerTimeInput aria-label="Direct datetime time input" />
            <DateTimePickerFooter>
              <DateTimePickerApply />
            </DateTimePickerFooter>
          </DateTimePickerPanel>
        </DateTimePicker>
      </main>,
    )

    const directDtInput = document.querySelector<HTMLInputElement>(
      '[aria-label="Direct datetime time input"]',
    )!
    await userEvent.click(directDtInput)
    await userEvent.clear(directDtInput)
    await userEvent.type(directDtInput, "16:30")
    announceSpy.mockClear()

    document
      .querySelector<HTMLButtonElement>('[data-slot="selection-commit-apply"]')!
      .click()
    await nextFrames(2)

    expect(onStagedCommit).toHaveBeenCalledTimes(1)
    expect(
      Date.prototype.toISOString.call(
        onStagedCommit.mock.calls[0]?.[0] as Date,
      ),
    ).toBe("2026-06-15T16:30:00.000Z")
    expect(
      Date.prototype.toISOString.call(
        announceSpy.mock.calls.at(-1)?.[0] as Date,
      ),
    ).toBe("2026-06-15T16:30:00.000Z")
    expect(
      document.querySelector('[data-slot="date-time-picker-live-region"]')
        ?.textContent,
    ).toBe("Committed 2026-06-15T16:30:00.000Z")
    await view2.unmount()
  })

  it("avoids mount validity/calendar cascades, keeps config stable across inline callbacks, and preserves partial validity", async () => {
    const configSnapshots: DateTimePickerConfigContextValue[] = []
    let configRenderCount = 0

    const ConfigObserver = memo(function ConfigObserver() {
      const cfg = useDateTimePickerConfig()
      configRenderCount += 1
      configSnapshots.push(cfg)
      return null
    })

    function Harness() {
      const [tick, setTick] = useState(0)
      const [showTimeInput, setShowTimeInput] = useState(true)
      return (
        <main>
          <button
            type="button"
            data-testid="rerender-inline-cbs"
            onClick={() => setTick((t) => t + 1)}
          >
            Re-render {tick}
          </button>
          <button
            type="button"
            data-testid="toggle-validity-input"
            onClick={() => setShowTimeInput((s) => !s)}
          >
            Toggle input
          </button>
          <form data-testid="cascade-form">
            <DateTimePicker
              name="cascadeSlot"
              timeZone="UTC"
              locale="en-US"
              hourCycle={24}
              defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
              getNow={() => new Date("2026-06-15T12:00:00.000Z")}
              onInvalidInput={() => {
                // inline callback identity intentionally recreated per render
              }}
            >
              <ConfigObserver />
              <DateTimePickerPanel aria-label="Cascade panel">
                <DateTimePickerCalendar />
                {showTimeInput ? (
                  <DateTimePickerTimeInput aria-label="Cascade time input" />
                ) : null}
              </DateTimePickerPanel>
            </DateTimePicker>
          </form>
        </main>
      )
    }

    const view = await render(<Harness />)
    await nextFrames(2)

    // Mounting inline Panel with 42-day Calendar + TimeInput + form proxy must not cascade root config re-renders
    expect(configRenderCount).toBe(1)
    const initialConfig = configSnapshots[0]!

    // Re-rendering with fresh inline getNow and onInvalidInput must not invalidate DateTimePickerConfigContext
    await page.getByTestId("rerender-inline-cbs").click()
    await nextFrames(1)
    expect(configRenderCount).toBe(1)
    expect(configSnapshots.at(-1)).toBe(initialConfig)

    // Trigger Partial Selection (date-only) -> visible TimeInput owns setCustomValidity, proxy stays empty
    await userEvent.click(getCalendarDayButton(15))
    await nextFrames(1)
    const visibleInput = document.querySelector<HTMLInputElement>(
      '[aria-label="Cascade time input"]',
    )!
    const proxyInput = document.querySelector<HTMLInputElement>(
      '[data-slot="date-time-picker-field"]',
    )!
    expect(visibleInput.validationMessage).toBe("Select both date and time")
    expect(proxyInput.validationMessage).toBe("")

    // Unmount visible TimeInput -> falls back to proxy without re-rendering DateTimePickerConfigContext
    const rendersBeforeToggle = configRenderCount
    await page.getByTestId("toggle-validity-input").click()
    await nextFrames(1)
    expect(configRenderCount).toBe(rendersBeforeToggle)
    expect(proxyInput.validationMessage).toBe("Select both date and time")

    await view.unmount()
  })

  it("steps DateTimePickerTimeInput across spring-forward DST gaps under dstDisambiguation=reject with ArrowUp and ArrowDown", async () => {
    const preGap = new Date(
      resolveWallDateTime(
        { year: 2026, month: 3, day: 8, hour: 1, minute: 45, second: 0 },
        { timeZone: "America/New_York" },
      ).epochMs!,
    )
    const probeRef: { current: UseDateTimePickerResult | null } = {
      current: null,
    }
    function Probe() {
      probeRef.current = useDateTimePicker()
      return null
    }

    const view = await render(
      <main>
        <DateTimePicker
          defaultValue={preGap}
          timeZone="America/New_York"
          dstDisambiguation="reject"
          locale="en-US"
          hourCycle={12}
          minuteStep={15}
        >
          <Probe />
          <DateTimePickerPanel aria-label="DST stepping panel">
            <DateTimePickerTimeInput aria-label="DST gap time input" />
          </DateTimePickerPanel>
        </DateTimePicker>
      </main>,
    )
    await nextFrames(1)

    const input = document.querySelector<HTMLInputElement>(
      '[aria-label="DST gap time input"]',
    )!
    expect(input.value).toBe("01:45 AM")

    input.focus()
    await userEvent.keyboard("{ArrowUp}")
    await nextFrames(1)
    expect(input.value).toBe("03:00 AM")
    expect(probeRef.current?.state.dst.status).toBe("unique")
    expect(
      Date.prototype.toISOString.call(probeRef.current?.state.value as Date),
    ).toBe("2026-03-08T07:00:00.000Z")

    await userEvent.keyboard("{ArrowDown}")
    await nextFrames(1)
    expect(input.value).toBe("01:45 AM")
    expect(
      Date.prototype.toISOString.call(probeRef.current?.state.value as Date),
    ).toBe("2026-03-08T06:45:00.000Z")

    await view.unmount()
  })

  it("disables DateTimePickerNow whenever current instant is outside [minDateTime, maxDateTime] or disabled by disabledDates/isTimeDisabled", async () => {
    const fixedNow = new Date("2026-07-15T14:00:00.000Z")
    const view = await render(
      <main>
        <DateTimePicker
          timeZone="UTC"
          minDateTime={new Date("2026-07-15T16:00:00.000Z")}
          getNow={() => fixedNow}
        >
          <DateTimePickerPanel aria-label="Before min now panel">
            <DateTimePickerNow data-testid="now-before-min" />
          </DateTimePickerPanel>
        </DateTimePicker>

        <DateTimePicker
          timeZone="UTC"
          maxDateTime={new Date("2026-07-15T13:00:00.000Z")}
          getNow={() => fixedNow}
        >
          <DateTimePickerPanel aria-label="After max now panel">
            <DateTimePickerNow data-testid="now-after-max" />
          </DateTimePickerPanel>
        </DateTimePicker>

        <DateTimePicker
          timeZone="UTC"
          disabledDates={new Date("2026-07-15T00:00:00.000Z")}
          getNow={() => fixedNow}
        >
          <DateTimePickerPanel aria-label="Disabled date now panel">
            <DateTimePickerNow data-testid="now-disabled-date" />
          </DateTimePickerPanel>
        </DateTimePicker>

        <DateTimePicker
          timeZone="UTC"
          isTimeDisabled={(parts) => parts.hour === 14}
          getNow={() => fixedNow}
        >
          <DateTimePickerPanel aria-label="Disabled time now panel">
            <DateTimePickerNow data-testid="now-disabled-time" />
          </DateTimePickerPanel>
        </DateTimePicker>

        <DateTimePicker
          timeZone="UTC"
          minDateTime={new Date("2026-07-15T10:00:00.000Z")}
          maxDateTime={new Date("2026-07-15T18:00:00.000Z")}
          getNow={() => fixedNow}
        >
          <DateTimePickerPanel aria-label="Allowed now panel">
            <DateTimePickerNow data-testid="now-allowed" />
          </DateTimePickerPanel>
        </DateTimePicker>
      </main>,
    )
    await nextFrames(1)

    await expect.element(page.getByTestId("now-before-min")).toBeDisabled()
    await expect.element(page.getByTestId("now-after-max")).toBeDisabled()
    await expect.element(page.getByTestId("now-disabled-date")).toBeDisabled()
    await expect.element(page.getByTestId("now-disabled-time")).toBeDisabled()
    await expect.element(page.getByTestId("now-allowed")).toBeEnabled()

    await view.unmount()
  })

  it("honors cancelable onValueChange veto (return false) and suppresses duplicated root aria-label across co-mounted Trigger and Panel", async () => {
    const initial = new Date("2026-06-15T10:00:00.000Z")
    const presetTarget = new Date("2026-06-16T12:00:00.000Z")
    const vetoSpy = vi.fn(() => false as const)
    const probeRef: { current: UseDateTimePickerResult | null } = {
      current: null,
    }
    function Probe() {
      probeRef.current = useDateTimePicker()
      return null
    }

    const view = await render(
      <main>
        <DateTimePicker
          defaultValue={initial}
          onValueChange={vetoSpy}
          timeZone="UTC"
          locale="en-US"
          hourCycle={24}
          required
          aria-label="Appointment schedule"
          getNow={() => new Date("2026-06-18T14:00:00.000Z")}
        >
          <Probe />
          <DateTimePickerTrigger data-testid="co-trigger">
            Appointment
          </DateTimePickerTrigger>
          <DateTimePickerPanel data-testid="co-panel">
            <DateTimePickerPresets aria-label="Veto presets">
              <DateTimePickerPreset value={presetTarget}>
                Jun 16 noon
              </DateTimePickerPreset>
            </DateTimePickerPresets>
            <DateTimePickerCalendar />
            <DateTimePickerTimeSlots>
              <DateTimePickerTimeSlot value="11:00" />
            </DateTimePickerTimeSlots>
            <DateTimePickerFooter visibility="always">
              <DateTimePickerNow data-testid="veto-now" />
            </DateTimePickerFooter>
          </DateTimePickerPanel>
        </DateTimePicker>

        <DateTimePicker timeZone="UTC" aria-label="Solo inline panel">
          <DateTimePickerPanel data-testid="solo-panel">
            <DateTimePickerTimeSlots>
              <DateTimePickerTimeSlot value="09:00" />
            </DateTimePickerTimeSlots>
          </DateTimePickerPanel>
        </DateTimePicker>
      </main>,
    )
    await nextFrames(2)

    const coTrigger = document.querySelector<HTMLButtonElement>(
      '[data-testid="co-trigger"]',
    )!
    const coPanel = document.querySelector<HTMLElement>(
      '[data-testid="co-panel"]',
    )!
    const soloPanel = document.querySelector<HTMLElement>(
      '[data-testid="solo-panel"]',
    )!

    // Co-mounted Trigger keeps root aria-label; Panel must not duplicate it
    expect(coTrigger.getAttribute("aria-label")).toBe("Appointment schedule")
    expect(coTrigger.hasAttribute("data-required")).toBe(true)
    expect(coTrigger.hasAttribute("aria-required")).toBe(false)
    expect(coPanel.getAttribute("aria-label")).toBeNull()
    expect(soloPanel.getAttribute("aria-label")).toBe("Solo inline panel")

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    // Cancelable onValueChange veto prevents uncontrolled mutation across slot, preset, now, and setValue
    await userEvent.click(
      coPanel.querySelector<HTMLButtonElement>('[data-slot-value="11:00"]')!,
    )
    await nextFrames(1)
    expect(vetoSpy).toHaveBeenCalledTimes(1)
    expect(
      Date.prototype.toISOString.call(probeRef.current?.state.value as Date),
    ).toBe("2026-06-15T10:00:00.000Z")

    await page.getByRole("button", { name: "Jun 16 noon" }).click()
    await nextFrames(1)
    expect(vetoSpy).toHaveBeenCalledTimes(2)
    expect(
      Date.prototype.toISOString.call(probeRef.current?.state.value as Date),
    ).toBe("2026-06-15T10:00:00.000Z")

    await page.getByTestId("veto-now").click()
    await nextFrames(1)
    expect(vetoSpy).toHaveBeenCalledTimes(3)
    expect(
      Date.prototype.toISOString.call(probeRef.current?.state.value as Date),
    ).toBe("2026-06-15T10:00:00.000Z")

    probeRef.current?.actions.setValue(presetTarget)
    await nextFrames(1)
    expect(vetoSpy).toHaveBeenCalledTimes(4)
    expect(
      Date.prototype.toISOString.call(probeRef.current?.state.value as Date),
    ).toBe("2026-06-15T10:00:00.000Z")

    await view.unmount()
  })

  it("hydrates inline DateTimePickerNow without SSR disabled mismatch and keeps inline getNow stable across unrelated rerenders", async () => {
    const minBound = new Date("2026-06-20T00:00:00.000Z")
    const outOfBoundsNow = new Date("2026-06-15T10:00:00.000Z")
    let ssrGetNowCalls = 0

    const buildInlineTree = (onGetNow: () => Date) => (
      <DateTimePicker timeZone="UTC" minDateTime={minBound} getNow={onGetNow}>
        <DateTimePickerPanel>
          <DateTimePickerFooter visibility="always">
            <DateTimePickerNow data-testid="hydrated-now" />
          </DateTimePickerFooter>
        </DateTimePickerPanel>
      </DateTimePicker>
    )

    const ssrHtml = renderToString(
      buildInlineTree(() => {
        ssrGetNowCalls += 1
        return outOfBoundsNow
      }),
    )
    // SSR must stay pure (no getNow call) and render enabled Now button so client hydration matches
    expect(ssrGetNowCalls).toBe(0)
    const ssrNowTag =
      ssrHtml.match(/<button[^>]*data-testid="hydrated-now"[^>]*>/)?.[0] ?? ""
    expect(ssrNowTag).not.toMatch(/\sdisabled(?:=|[\s/>])/)

    const container = document.createElement("div")
    container.innerHTML = ssrHtml
    document.body.appendChild(container)
    const consoleErrorSpy = vi.spyOn(console, "error")
    const recoverableErrors: unknown[] = []
    let clientGetNowCalls = 0
    const root = hydrateRoot(
      container,
      buildInlineTree(() => {
        clientGetNowCalls += 1
        return outOfBoundsNow
      }),
      {
        onRecoverableError: (err) => {
          recoverableErrors.push(err)
        },
      },
    )

    try {
      await nextFrames(3)
      expect(recoverableErrors).toEqual([])
      expect(consoleErrorSpy).not.toHaveBeenCalled()
      expect(clientGetNowCalls).toBeGreaterThan(0)
      const nowBtn = container.querySelector<HTMLButtonElement>(
        '[data-testid="hydrated-now"]',
      )!
      expect(nowBtn.disabled).toBe(true)
    } finally {
      root.unmount()
      container.remove()
    }

    // Inline getNow identity changes must not bust nowDisabled / buildDateTimeDayGrid memo on unrelated rerenders
    let memoGetNowCalls = 0
    function StableGetNowHarness() {
      const [tick, setTick] = useState(0)
      return (
        <main>
          <DateTimePicker
            timeZone="UTC"
            minDateTime={minBound}
            getNow={() => {
              memoGetNowCalls += 1
              return outOfBoundsNow
            }}
          >
            <DateTimePickerPanel>
              <DateTimePickerFooter visibility="always">
                <DateTimePickerNow data-testid="stable-now" />
              </DateTimePickerFooter>
            </DateTimePickerPanel>
          </DateTimePicker>
          <button
            type="button"
            data-testid="bump-tick"
            onClick={() => {
              setTick((prev) => prev + 1)
            }}
          >
            Tick {tick}
          </button>
        </main>
      )
    }

    const memoView = await render(<StableGetNowHarness />)
    try {
      await nextFrames(2)
      const callsAfterMount = memoGetNowCalls
      expect(callsAfterMount).toBeGreaterThan(0)
      const nowBtn = document.querySelector<HTMLButtonElement>(
        '[data-testid="stable-now"]',
      )!
      expect(nowBtn.disabled).toBe(true)

      const bumpBtn = page.getByTestId("bump-tick")
      await bumpBtn.click()
      await bumpBtn.click()
      await bumpBtn.click()
      await nextFrames(2)
      expect(memoGetNowCalls).toBe(callsAfterMount)
    } finally {
      await memoView.unmount()
    }
  })
})
