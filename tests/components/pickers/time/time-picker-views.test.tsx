import { useState, type FormEvent } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerClear,
  TimePickerClose,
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
  TimePickerSlot,
  TimePickerSlots,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
  useTimePicker,
} from "@/components/ui/shadcn-extended/time-picker"
import { TimePickerRootBase } from "@/components/ui/shadcn-extended/time-picker-base"
import type { TimeValue } from "@shadcn-extended/time/format"
import { runAxe } from "../../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  emulateReducedMotion,
  expectFocusRingUnclipped,
  expectVisuallyChecked,
  nextFrames,
  parsePx,
  resetEmulation,
  waitMs,
} from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await emulateFineDesktop(1280, 800)
})

describe("TimePicker Columns & Popover/Panel", () => {
  it("supports Columns keyboard nav, clamping, ColumnGoal, null seed, typeahead, and anti-double live updates", async () => {
    const onValueChange = vi.fn()
    const isTimeDisabled = (parts: {
      readonly hour: number
      readonly minute: number
    }) => parts.hour === 10 && parts.minute === 30

    await render(
      <TimePicker
        defaultValue={null}
        minuteStep={15}
        isTimeDisabled={isTimeDisabled}
        onValueChange={onValueChange}
        getSelectionAnnouncement={(v) => (v ? `Time ${v}` : "Cleared")}
      >
        <TimePickerPanel>
          <TimePickerHeader>
            <TimePickerTitle>Schedule</TimePickerTitle>
            <TimePickerDescription>Pick a wall time.</TimePickerDescription>
          </TimePickerHeader>
          <TimePickerColumns />
        </TimePickerPanel>
      </TimePicker>,
    )

    const liveRegion = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-live-region"]',
    )
    expect(liveRegion).not.toBeNull()
    expect(liveRegion?.getAttribute("data-announcement-seq")).toBe("0")

    const hourList = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-column-list"][data-column="hour"]',
    )!
    const firstHour = hourList.querySelector<HTMLElement>(
      '[data-option-key="0"]',
    )!
    firstHour.focus()

    // Clamps at 00 with loop: false
    await userEvent.keyboard("{ArrowUp}")
    expect(document.activeElement?.getAttribute("data-option-key")).toBe("0")
    expect(onValueChange).toHaveBeenLastCalledWith("00:00")

    // Arrow moves suppress duplicate live-region announcements
    expect(liveRegion?.getAttribute("data-announcement-seq")).toBe("0")

    // PageDown (+5), End (23), ArrowDown clamps at 23, Home (00)
    await userEvent.keyboard("{PageDown}")
    expect(document.activeElement?.getAttribute("data-option-key")).toBe("5")
    await userEvent.keyboard("{End}")
    expect(document.activeElement?.getAttribute("data-option-key")).toBe("23")
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement?.getAttribute("data-option-key")).toBe("23")
    await userEvent.keyboard("{Home}")
    expect(document.activeElement?.getAttribute("data-option-key")).toBe("0")

    // 2-digit numeric typeahead: 09 -> 09:00
    await userEvent.keyboard("09")
    expect(document.activeElement?.getAttribute("data-option-key")).toBe("9")
    expect(onValueChange).toHaveBeenLastCalledWith("09:00")

    // Move right to minute column and pick :30 via click (announces once)
    await userEvent.keyboard("{ArrowRight}")
    expect(
      document.activeElement
        ?.closest('[data-slot="time-picker-column-list"]')
        ?.getAttribute("data-column"),
    ).toBe("minute")
    const min30 = document.querySelector<HTMLElement>(
      '[data-column="minute"] [data-option-key="30"]',
    )!
    await userEvent.click(min30)
    expect(onValueChange).toHaveBeenLastCalledWith("09:30")
    expect(liveRegion?.getAttribute("data-announcement-seq")).toBe("1")

    // ArrowLeft back to hour column, ArrowDown to 10 (10:30 disabled -> snaps), then ArrowDown to 11 (ColumnGoal restores 11:30)
    await userEvent.keyboard("{ArrowLeft}")
    await userEvent.keyboard("{ArrowDown}")
    const atTen = onValueChange.mock.calls.at(-1)?.[0] as string
    expect(atTen.startsWith("10:")).toBe(true)
    expect(atTen).not.toBe("10:30")

    await userEvent.keyboard("{ArrowDown}")
    expect(onValueChange).toHaveBeenLastCalledWith("11:30")
    // Arrow navigation kept announcement seq unchanged
    expect(liveRegion?.getAttribute("data-announcement-seq")).toBe("1")

    // Unclipped focus ring on active column option
    expectFocusRingUnclipped(document.activeElement as HTMLElement, 2)
  })

  it("handles 12h period typeahead and opt-in scroll-snap under reduced motion", async () => {
    await render(
      <TimePicker defaultValue="09:00" locale="en-US" hourCycle={12}>
        <TimePickerPanel>
          <TimePickerColumns className="[--time-picker-scroll-snap:y_proximity]" />
        </TimePickerPanel>
      </TimePicker>,
    )

    await nextFrames(3)
    const hourList = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-column-list"][data-column="hour"]',
    )!
    const periodList = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-column-list"][data-column="period"]',
    )!

    // Opt-in scroll-snap applies ("y" is canonical CSS serialization for "y proximity"), then disables under prefers-reduced-motion: reduce
    expect(getComputedStyle(hourList).scrollSnapType).toBe("y")
    await emulateReducedMotion("reduce")
    expect(getComputedStyle(hourList).scrollSnapType).toBe("none")
    await emulateReducedMotion("no-preference")

    // Period typeahead: "p" switches to PM
    const amOption = periodList.querySelector<HTMLElement>(
      '[data-option-key="am"]',
    )!
    amOption.focus()
    await userEvent.keyboard("p")
    const pmOption = periodList.querySelector<HTMLElement>(
      '[data-option-key="pm"]',
    )!
    expect(pmOption.getAttribute("aria-selected")).toBe("true")
  })

  it("sets tabIndex=0 on listbox only when 0 options are enabled and ignores keys from editable descendants", async () => {
    const onValueChange = vi.fn()
    await render(
      <>
        <TimePicker
          defaultValue={null}
          isTimeDisabled={() => true}
          onValueChange={onValueChange}
        >
          <TimePickerPanel>
            <TimePickerColumns />
          </TimePickerPanel>
        </TimePicker>
        <TimePicker defaultValue="09:00" onValueChange={onValueChange}>
          <TimePickerPanel>
            <TimePickerColumns>
              <input aria-label="Nested editable" defaultValue="" />
            </TimePickerColumns>
          </TimePickerPanel>
        </TimePicker>
      </>,
    )

    const disabledHourList = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-column-list"][data-column="hour"]',
    )!
    expect(disabledHourList.tabIndex).toBe(0)

    const nestedInput = page.getByLabelText("Nested editable")
    await nestedInput.click()
    await userEvent.keyboard("12{ArrowDown}")
    await expect.element(nestedInput).toHaveValue("12")
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("opens Popover via Trigger, supports Alt+ArrowUp, Enter, Escape, Presets, Now, and custom render parity", async () => {
    const resolveOnSelect = vi.fn(() => "16:30")
    const onValueChange = vi.fn()

    await render(
      <main>
        <TimePicker
          defaultValue="09:00"
          min="08:00"
          max="18:00"
          minuteStep={15}
          getNow={() => ({ hour: 13, minute: 22, second: 45 })}
          onValueChange={onValueChange}
        >
          <TimePickerTrigger
            render={(props) => <span role="button" tabIndex={0} {...props} />}
            nativeButton={false}
          >
            <TimePickerValue placeholder="Pick" />
          </TimePickerTrigger>
          <TimePickerContent>
            <TimePickerHeader>
              <TimePickerTitle>Meeting</TimePickerTitle>
              <TimePickerClose aria-label="Close picker">Close</TimePickerClose>
            </TimePickerHeader>
            <TimePickerPresets aria-label="Quick times">
              <TimePickerPreset value="09:00">09:00</TimePickerPreset>
              <TimePickerPreset value="22:00">Out of range</TimePickerPreset>
              <TimePickerPreset resolveOnSelect={resolveOnSelect}>
                Dynamic 16:30
              </TimePickerPreset>
            </TimePickerPresets>
            <TimePickerColumns />
            <TimePickerFooter visibility="always">
              <TimePickerNow />
            </TimePickerFooter>
          </TimePickerContent>
        </TimePicker>
      </main>,
    )

    expect(resolveOnSelect).not.toHaveBeenCalled()

    const trigger = document.querySelector<HTMLElement>(
      '[data-time-picker-part="trigger"]',
    )!
    expect(trigger.tagName).toBe("SPAN")
    expect(trigger.getAttribute("data-slot")).not.toBe("time-picker-trigger")
    await userEvent.click(trigger)

    const content = document.querySelector<HTMLElement>(
      '[data-time-picker-part="content"]',
    )
    expect(content).not.toBeNull()
    expect(content?.getAttribute("data-slot")).toBe("popover-content")

    // Out-of-window preset is auto-disabled; current preset has aria-current="true"
    const presetsGroup = page.getByRole("group", { name: "Quick times" })
    await expect
      .element(presetsGroup.getByRole("button", { name: "Out of range" }))
      .toBeDisabled()
    await expect
      .element(presetsGroup.getByRole("button", { name: "09:00" }))
      .toHaveAttribute("aria-current", "true")

    // Now truncates & snaps 13:22:45 -> 13:15 and keeps Popover open
    await page.getByRole("button", { name: "Now" }).click()
    expect(onValueChange).toHaveBeenLastCalledWith("13:15")
    expect(
      document.querySelector('[data-time-picker-part="content"]'),
    ).not.toBeNull()

    // Axe check while Popover is open
    const axeResult = await runAxe()
    expect(axeResult.violations).toEqual([])

    // Dynamic preset resolves on click and closes Popover (closeOnSelect=true)
    await page.getByRole("button", { name: "Dynamic 16:30" }).click()
    expect(resolveOnSelect).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("16:30")
    await expect
      .element(page.getByRole("heading", { name: "Meeting" }))
      .not.toBeInTheDocument()

    // Reopen and close via Alt+ArrowUp inside Columns
    await userEvent.click(trigger)
    const activeHour = document.querySelector<HTMLElement>(
      '[data-column="hour"] [role="option"][tabindex="0"]',
    )!
    activeHour.focus()
    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}")
    await expect
      .element(page.getByRole("heading", { name: "Meeting" }))
      .not.toBeInTheDocument()
  })
})

describe("TimePicker Input, Form, readOnly, and Coarse Cascade", () => {
  it("parses tolerant input, steps closed arrows, opens on Alt+ArrowDown, and syncs proxy on Enter before form submit", async () => {
    const submitted: string[] = []
    const onInvalidInput = vi.fn()

    function FormHarness() {
      const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        const fd = new FormData(event.currentTarget)
        submitted.push(String(fd.get("meeting") ?? ""))
      }
      return (
        <form onSubmit={handleSubmit}>
          <TimePicker
            id="meeting-input"
            name="meeting"
            defaultValue="09:00"
            locale="en-US"
            hourCycle={12}
            minuteStep={15}
            required
            onInvalidInput={onInvalidInput}
          >
            <label htmlFor="meeting-input">Meeting</label>
            <TimePickerInput />
            <TimePickerContent>
              <TimePickerColumns />
            </TimePickerContent>
          </TimePicker>
          <button type="submit">Send</button>
          <button type="reset">Reset</button>
        </form>
      )
    }

    await render(<FormHarness />)

    const input = document.getElementById("meeting-input") as HTMLInputElement
    expect(input.value).toBe("09:00 AM")
    expect(input.getAttribute("inputmode")).toBe("text")
    expect(
      document.querySelector('[data-slot="time-picker-input-trigger"]'),
    ).not.toBeNull()

    // Closed ArrowUp steps enabled time (09:00 -> 09:15)
    input.focus()
    await userEvent.keyboard("{ArrowUp}")
    expect(input.value).toBe("09:15 AM")

    // Tolerant 12h + Enter runs flushSync + synchronous DOM proxy sync before submit
    await userEvent.clear(input)
    await userEvent.type(input, "2:30 p{Enter}")
    expect(submitted).toEqual(["14:30"])
    expect(input.value).toBe("02:30 PM")

    // Invalid input stays visible with aria-invalid, data-invalid, setCustomValidity, blocks submit
    await userEvent.clear(input)
    await userEvent.type(input, "99:99")
    input.blur()
    await nextFrames(2)
    expect(input.value).toBe("99:99")
    expect(input.getAttribute("aria-invalid")).toBe("true")
    expect(
      input
        .closest('[data-slot="time-picker-input"]')
        ?.hasAttribute("data-invalid"),
    ).toBe(true)
    expect(input.validity.valid).toBe(false)
    expect(onInvalidInput).toHaveBeenCalledTimes(1)
    expect(onInvalidInput).toHaveBeenCalledWith("99:99")

    // Native form reset clears invalid text and restores initial defaultValue ("09:00")
    await page.getByRole("button", { name: "Reset" }).click()
    await nextFrames(3)
    expect(input.value).toBe("09:00 AM")
    expect(input.getAttribute("aria-invalid")).toBeNull()
    expect(input.validity.valid).toBe(true)

    // Required-empty stays visible and invalid on blur
    input.focus()
    await userEvent.clear(input)
    input.blur()
    await nextFrames(2)
    expect(input.value).toBe("")
    expect(input.getAttribute("aria-invalid")).toBe("true")
    expect(input.validity.valid).toBe(false)

    // Alt+ArrowDown flushes valid typed text before opening Popover
    input.focus()
    await userEvent.type(input, "14.45")
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}")
    expect(
      document.querySelector('[data-time-picker-part="content"]'),
    ).not.toBeNull()
    expect(input.value).toBe("02:45 PM")
  })

  it("handles controlled form reset, internal Input Enter guard, and missing-Content warning", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const onSubmit = vi.fn((e: FormEvent) => e.preventDefault())

    function ControlledHarness() {
      const [val, setVal] = useState<TimeValue>("11:00")
      return (
        <form onSubmit={onSubmit}>
          <TimePicker value={val} onValueChange={setVal} commitMode="staged">
            <TimePickerInput aria-label="External controlled" />
            <TimePickerPanel>
              <TimePickerInput aria-label="Inline input" />
              <TimePickerFooter>
                <TimePickerClear />
                <TimePickerReset />
                <TimePickerCancel />
                <TimePickerApply />
              </TimePickerFooter>
            </TimePickerPanel>
          </TimePicker>
          <button type="button" onClick={() => setVal("15:00")}>
            Set 15:00
          </button>
          <button type="reset">Reset controlled</button>
        </form>
      )
    }

    await render(<ControlledHarness />)
    await nextFrames(2)

    // Auto-hides external clock trigger with warnDevOnce when no Content is mounted
    expect(
      document.querySelector('[data-slot="time-picker-input-trigger"]'),
    ).toBeNull()
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Internal inline Input prevents form submission on Enter
    const inlineInput = document.querySelector<HTMLInputElement>(
      '[aria-label="Inline input"]',
    )!
    inlineInput.focus()
    await userEvent.clear(inlineInput)
    await userEvent.type(inlineInput, "13:45{Enter}")
    expect(onSubmit).not.toHaveBeenCalled()

    // Controlled form reset re-derives controlled value ("15:00"), never initialDefaultValueRef
    await page.getByRole("button", { name: "Set 15:00" }).click()
    const extInput = document.querySelector<HTMLInputElement>(
      '[aria-label="External controlled"]',
    )!
    expect(extInput.value).toBe("15:00")
    await userEvent.clear(extInput)
    await userEvent.type(extInput, "nope")
    await page.getByRole("button", { name: "Reset controlled" }).click()
    await nextFrames(3)
    expect(extInput.value).toBe("15:00")
  })

  it("enforces readOnly on Popover and inline Panel, exposes useTimePicker actions, and wins coarse 16px cascade over md:text-sm", async () => {
    const onValueChange = vi.fn()

    function ReadOnlyAndHookHarness() {
      return (
        <main>
          <TimePicker
            defaultValue="09:00"
            readOnly
            onValueChange={onValueChange}
          >
            <TimePickerTrigger>
              <TimePickerValue />
            </TimePickerTrigger>
            <TimePickerContent>
              <TimePickerColumns />
            </TimePickerContent>
            <TimePickerPanel>
              <TimePickerColumns />
              <TimePickerFooter visibility="always">
                <TimePickerNow />
              </TimePickerFooter>
            </TimePickerPanel>
          </TimePicker>

          <TimePicker defaultValue="08:00">
            <TimePickerInput aria-label="Coarse font input" />
            <TimePickerContent>
              <TimePickerColumns />
            </TimePickerContent>
            <HookActionProbe />
          </TimePicker>
        </main>
      )
    }

    function HookActionProbe() {
      const { state, actions } = useTimePicker()
      return (
        <div>
          <span data-testid="probe-val">{state.value ?? "empty"}</span>
          <button type="button" onClick={() => actions.select("10:15")}>
            Select 10:15
          </button>
        </div>
      )
    }

    // Coarse pointer at >= md width (800px) tests that any-pointer-coarse:text-base beats md:text-sm
    await emulateCoarseTouch(800, 900)
    await render(<ReadOnlyAndHookHarness />)
    await nextFrames(2)

    const coarseInput = document.querySelector<HTMLInputElement>(
      '[aria-label="Coarse font input"]',
    )!
    expect(
      parsePx(getComputedStyle(coarseInput).fontSize),
    ).toBeGreaterThanOrEqual(16)

    // readOnly prevents opening Popover and guards inline Panel clicks
    const trigger = document.querySelector<HTMLElement>(
      '[data-time-picker-part="trigger"]',
    )!
    await userEvent.click(trigger)
    expect(
      document.querySelector('[data-time-picker-part="content"]'),
    ).toBeNull()

    const panel = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-panel"]',
    )!
    expect(panel.hasAttribute("data-readonly")).toBe(true)
    const readOnlyList = panel.querySelector<HTMLElement>(
      '[data-slot="time-picker-column-list"][data-column="hour"]',
    )!
    expect(readOnlyList.getAttribute("aria-readonly")).toBe("true")
    await expect
      .element(page.getByRole("button", { name: "Now" }))
      .toBeDisabled()
    const hour12 = panel.querySelector<HTMLElement>(
      '[data-column="hour"] [data-option-key="12"]',
    )!
    await userEvent.click(hour12)
    expect(onValueChange).not.toHaveBeenCalled()

    // Hook select action works
    await page.getByRole("button", { name: "Select 10:15" }).click()
    await expect
      .element(page.getByTestId("probe-val"))
      .toHaveTextContent("10:15")

    const axeResult = await runAxe()
    expect(axeResult.violations).toEqual([])
  })
})

describe("TimePicker Slots View", () => {
  it("supports 2D CSS grid roving, manual Enter/Space, 1D default grid, closeOnSelect, and focus ring clearance", async () => {
    const onValueChange = vi.fn()

    await render(
      <main>
        <TimePicker
          defaultValue="09:00"
          min="09:00"
          max="11:30"
          minuteStep={30}
          onValueChange={onValueChange}
        >
          <TimePickerPanel className="w-72">
            <TimePickerHeader>
              <TimePickerTitle>2D Slots</TimePickerTitle>
            </TimePickerHeader>
            <TimePickerSlots className="grid-cols-3" />
          </TimePickerPanel>
        </TimePicker>

        <TimePicker
          defaultValue="10:00"
          min="10:00"
          max="11:00"
          minuteStep={30}
          closeOnSelect
        >
          <TimePickerTrigger>
            <TimePickerValue placeholder="Pick slot" />
          </TimePickerTrigger>
          <TimePickerContent>
            <TimePickerSlots />
          </TimePickerContent>
        </TimePicker>
      </main>,
    )

    const grid = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-slots"]',
    )!
    expect(grid.getAttribute("role")).toBe("group")
    expect(grid.hasAttribute("data-base-ui-swipe-ignore")).toBe(false)

    const slot0900 = grid.querySelector<HTMLButtonElement>(
      '[data-slot-value="09:00"]',
    )!
    expect(slot0900.type).toBe("button")
    expect(slot0900.getAttribute("aria-pressed")).toBe("true")
    expect(slot0900.tabIndex).toBe(0)
    expect(slot0900.getBoundingClientRect().height).toBeGreaterThanOrEqual(36)
    expectVisuallyChecked(slot0900, true)

    // 2D roving: ArrowRight moves to 09:30 without selecting; ArrowDown moves to row 2 col 2 (11:00)
    slot0900.focus()
    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement?.getAttribute("data-slot-value")).toBe(
      "09:30",
    )
    expect(onValueChange).not.toHaveBeenCalled()

    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement?.getAttribute("data-slot-value")).toBe(
      "11:00",
    )
    expect(onValueChange).not.toHaveBeenCalled()

    // Manual Space selects 11:00
    await userEvent.keyboard(" ")
    expect(onValueChange).toHaveBeenLastCalledWith("11:00")
    expect(document.activeElement?.getAttribute("aria-pressed")).toBe("true")

    // Home -> 09:00, End -> 11:30, Enter selects 11:30
    await userEvent.keyboard("{Home}")
    expect(document.activeElement?.getAttribute("data-slot-value")).toBe(
      "09:00",
    )
    await userEvent.keyboard("{End}")
    expect(document.activeElement?.getAttribute("data-slot-value")).toBe(
      "11:30",
    )
    await userEvent.keyboard("{Enter}")
    expect(onValueChange).toHaveBeenLastCalledWith("11:30")

    // Popover 1D default grid + focus ring unclipped + closeOnSelect closes popover
    const trigger = document.querySelector<HTMLElement>(
      '[data-time-picker-part="trigger"]',
    )!
    await userEvent.click(trigger)
    const popoverSlots = document.querySelector<HTMLElement>(
      '[data-time-picker-part="content"] [data-slot="time-picker-slots"]',
    )!
    const firstPopoverSlot = popoverSlots.querySelector<HTMLElement>(
      '[data-slot-value="10:00"]',
    )!
    firstPopoverSlot.focus()
    expectFocusRingUnclipped(firstPopoverSlot, 3)

    // 1D ArrowDown moves to 10:30, Enter selects and closes Popover
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement?.getAttribute("data-slot-value")).toBe(
      "10:30",
    )
    await userEvent.keyboard("{Enter}")
    await expect.poll(() => trigger.textContent).toBe("10:30")
    await expect
      .poll(() => document.querySelector('[data-time-picker-part="content"]'))
      .toBeNull()

    const axeResult = await runAxe()
    expect(axeResult.violations).toEqual([])
  })

  it("supports explicit Slot, disabledBehavior modes, render/nativeButton parity, out-of-grid values, and adapted scroll-body", async () => {
    const onValueChange = vi.fn()
    const isTimeDisabled = (parts: {
      readonly hour: number
      readonly minute: number
    }) => parts.hour === 9 && parts.minute === 30

    await render(
      <main>
        {/* Out-of-grid committed value 09:15 on minuteStep=30 in staged mode */}
        <TimePicker
          defaultValue="09:15"
          min="09:00"
          max="10:30"
          minuteStep={30}
          commitMode="staged"
          onValueChange={onValueChange}
        >
          <TimePickerPanel>
            <TimePickerSlots aria-label="Out-of-grid slots" />
            <TimePickerFooter>
              <TimePickerApply />
            </TimePickerFooter>
          </TimePickerPanel>
        </TimePicker>

        {/* disabledBehavior="focusable" + explicit Slot (auto-disabled if invalid) + render/nativeButton */}
        <TimePicker
          defaultValue="09:00"
          min="09:00"
          max="10:30"
          minuteStep={30}
          isTimeDisabled={isTimeDisabled}
          onValueChange={onValueChange}
        >
          <TimePickerPanel>
            <TimePickerSlots
              aria-label="Focusable disabled slots"
              disabledBehavior="focusable"
            >
              <TimePickerSlot value="09:00" />
              <TimePickerSlot value="09:30" />
              <TimePickerSlot value="99:99" />
              <TimePickerSlot
                value="10:00"
                render={(props) => <span {...props} />}
                nativeButton={false}
              >
                Custom 10:00
              </TimePickerSlot>
            </TimePickerSlots>
          </TimePickerPanel>
        </TimePicker>

        {/* default disabledBehavior="disable" skips disabled slot in roving */}
        <TimePicker
          defaultValue="09:00"
          min="09:00"
          max="10:00"
          minuteStep={30}
          isTimeDisabled={isTimeDisabled}
        >
          <TimePickerPanel>
            <TimePickerSlots aria-label="Default disabled slots" />
          </TimePickerPanel>
        </TimePicker>

        {/* disabledBehavior="hide" */}
        <TimePicker
          defaultValue="09:00"
          min="09:00"
          max="10:00"
          minuteStep={30}
          isTimeDisabled={isTimeDisabled}
        >
          <TimePickerPanel>
            <TimePickerSlots
              aria-label="Hidden disabled slots"
              disabledBehavior="hide"
            />
          </TimePickerPanel>
        </TimePicker>

        {/* Adapted surface wraps in scrollBodyAdapter with min-h-11 and zero swipe-ignore */}
        <TimePickerRootBase
          defaultValue="09:00"
          min="09:00"
          max="09:30"
          minuteStep={30}
          surface="drawer"
          edge="bottom"
          scrollBodyAdapter={({ children }) => (
            <div data-slot="test-adapted-scroll-body">{children}</div>
          )}
        >
          <TimePickerPanel>
            <TimePickerSlots aria-label="Adapted drawer slots" />
          </TimePickerPanel>
        </TimePickerRootBase>
      </main>,
    )

    // Out-of-grid committed value: zero active highlight, enters roving at nearestEnabledTime (09:00), Apply not blocked
    const outOfGrid = document.querySelector<HTMLElement>(
      '[aria-label="Out-of-grid slots"]',
    )!
    expect(outOfGrid.querySelector('[aria-pressed="true"]')).toBeNull()
    const nearestSlot = outOfGrid.querySelector<HTMLElement>(
      '[data-slot-value="09:00"]',
    )!
    expect(nearestSlot.tabIndex).toBe(0)
    await expect
      .element(page.getByRole("button", { name: "Apply" }))
      .toBeEnabled()

    // Focusable disabled slots: aria-disabled="true" (no HTML disabled), focusable by arrow, Enter/Space do not select
    const focusableGroup = document.querySelector<HTMLElement>(
      '[aria-label="Focusable disabled slots"]',
    )!
    const slot0900 = focusableGroup.querySelector<HTMLElement>(
      '[data-slot-value="09:00"]',
    )!
    const slot0930 = focusableGroup.querySelector<HTMLElement>(
      '[data-slot-value="09:30"]',
    )!
    const invalidSlot = focusableGroup.querySelector<HTMLElement>(
      '[data-slot-value="99:99"]',
    )!
    const customSlot = focusableGroup.querySelector<HTMLElement>(
      '[data-slot-value="10:00"]',
    )!

    expect(slot0930.getAttribute("aria-disabled")).toBe("true")
    expect(slot0930.hasAttribute("disabled")).toBe(false)
    expect(invalidSlot.getAttribute("aria-disabled")).toBe("true")
    expect(customSlot.tagName).toBe("SPAN")
    expect(customSlot.getAttribute("role")).toBe("button")
    expect(customSlot.getAttribute("type")).toBeNull()

    slot0900.focus()
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(slot0930)
    await userEvent.keyboard("{Enter}")
    await userEvent.keyboard(" ")
    expect(onValueChange).not.toHaveBeenCalled()

    // Move past invalidSlot to customSpan 10:00 and activate via Enter
    await userEvent.keyboard("{ArrowDown}{ArrowDown}")
    expect(document.activeElement).toBe(customSlot)
    await userEvent.keyboard("{Enter}")
    expect(onValueChange).toHaveBeenLastCalledWith("10:00")

    // Default disabledBehavior="disable": HTML disabled attribute set and roving skips 09:30 -> 10:00
    const defaultDisabledGroup = document.querySelector<HTMLElement>(
      '[aria-label="Default disabled slots"]',
    )!
    const defSlot0900 = defaultDisabledGroup.querySelector<HTMLButtonElement>(
      '[data-slot-value="09:00"]',
    )!
    const defSlot0930 = defaultDisabledGroup.querySelector<HTMLButtonElement>(
      '[data-slot-value="09:30"]',
    )!
    const defSlot1000 = defaultDisabledGroup.querySelector<HTMLButtonElement>(
      '[data-slot-value="10:00"]',
    )!
    expect(defSlot0930.disabled).toBe(true)
    defSlot0900.focus()
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(defSlot1000)

    // Hidden disabled slots exclude 09:30
    const hiddenGroup = document.querySelector<HTMLElement>(
      '[aria-label="Hidden disabled slots"]',
    )!
    expect(hiddenGroup.querySelector('[data-slot-value="09:30"]')).toBeNull()
    expect(
      hiddenGroup.querySelector('[data-slot-value="09:00"]'),
    ).not.toBeNull()

    // Adapted surface wraps in scrollBodyAdapter, has >= 44px target height, zero swipe-ignore
    const adaptedWrapper = document.querySelector<HTMLElement>(
      '[data-slot="test-adapted-scroll-body"]',
    )!
    expect(adaptedWrapper).not.toBeNull()
    const adaptedSlot = adaptedWrapper.querySelector<HTMLElement>(
      '[data-slot-value="09:00"]',
    )!
    expect(adaptedSlot.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44,
    )
    expect(
      adaptedWrapper
        .querySelector('[data-slot="time-picker-slots"]')
        ?.hasAttribute("data-base-ui-swipe-ignore"),
    ).toBe(false)

    const axeResult = await runAxe()
    expect(axeResult.violations).toEqual([])
  })
})

describe("TimePicker List View", () => {
  it("supports 288-item '02:30 p' mid-Space typeahead, PageUp/PageDown, and CheckIcon", async () => {
    const onValueChange = vi.fn()

    await render(
      <main>
        <TimePicker
          defaultValue="00:00"
          locale="en-US"
          hourCycle={12}
          minuteStep={5}
          onValueChange={onValueChange}
        >
          <TimePickerPanel className="w-64">
            <TimePickerHeader>
              <TimePickerTitle>Appointment time</TimePickerTitle>
            </TimePickerHeader>
            <TimePickerList>
              {(slot) => (
                <>
                  <span>{slot.label}</span>
                  <span className="text-xs text-muted-foreground in-aria-selected:text-accent-foreground">
                    Standard consultation slot description
                  </span>
                </>
              )}
            </TimePickerList>
          </TimePickerPanel>
        </TimePicker>
      </main>,
    )

    await nextFrames(3)
    const list = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-list"]',
    )!
    expect(list.getAttribute("role")).toBe("listbox")
    expect(list.hasAttribute("data-base-ui-swipe-ignore")).toBe(false)

    const options = list.querySelectorAll<HTMLElement>('[role="option"]')
    expect(options.length).toBe(288)

    // Zero content-visibility: auto or contain-intrinsic-size
    const firstOpt = options[0]!
    expect(getComputedStyle(firstOpt).contentVisibility).not.toBe("auto")
    expect(getComputedStyle(firstOpt).containIntrinsicHeight).toBe("none")
    expect(getComputedStyle(firstOpt).whiteSpace).toBe("nowrap")
    expect(firstOpt.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expectVisuallyChecked(firstOpt, true)
    expectVisuallyChecked(options[1]!, false)

    // Focus ring unclipped on focused option
    firstOpt.focus()
    expectFocusRingUnclipped(firstOpt, 2)

    // PageDown (+10) -> index 10 ("00:50"), PageUp (-10) -> index 0 ("00:00")
    await userEvent.keyboard("{PageDown}")
    expect(document.activeElement?.getAttribute("data-list-value")).toBe(
      "00:50",
    )
    await userEvent.keyboard("{PageUp}")
    expect(document.activeElement?.getAttribute("data-list-value")).toBe(
      "00:00",
    )

    // 500 ms Intl.Collator typeahead preserving mid-Space: "02:30 p" -> "14:30" (02:30 PM)
    await userEvent.keyboard("02:30 p")
    const matched = document.activeElement as HTMLElement
    expect(matched.getAttribute("data-list-value")).toBe("14:30")
    // Typing mid-Space did not prematurely select 02:30 AM
    expect(onValueChange).not.toHaveBeenCalled()

    // Wait > 500 ms for typeahead buffer to expire, then Space selects "14:30"
    await waitMs(560)
    await userEvent.keyboard(" ")
    expect(onValueChange).toHaveBeenLastCalledWith("14:30")
    expect(matched.getAttribute("aria-selected")).toBe("true")
    expectVisuallyChecked(matched, true)

    const axeResult = await runAxe()
    expect(axeResult.violations).toEqual([])
  })

  it("supports List closeOnSelect in Popover, disabledBehavior disable/hide, and editable target isolation", async () => {
    const onValueChange = vi.fn()
    const isTimeDisabled = (parts: {
      readonly hour: number
      readonly minute: number
    }) => parts.hour === 9 && parts.minute === 30

    await render(
      <main>
        <TimePicker
          defaultValue="09:00"
          min="09:00"
          max="10:00"
          minuteStep={30}
          isTimeDisabled={isTimeDisabled}
          closeOnSelect
          onValueChange={onValueChange}
        >
          <TimePickerTrigger>
            <TimePickerValue placeholder="Pick list time" />
          </TimePickerTrigger>
          <TimePickerContent>
            <TimePickerList aria-label="Popover disabled list" />
          </TimePickerContent>
        </TimePicker>

        <TimePicker
          defaultValue="09:00"
          min="09:00"
          max="10:00"
          minuteStep={30}
          isTimeDisabled={isTimeDisabled}
          onValueChange={onValueChange}
        >
          <TimePickerPanel>
            <TimePickerList
              aria-label="Hidden disabled list"
              disabledBehavior="hide"
            >
              {(slot) => (
                <>
                  <span>{slot.label}</span>
                  {slot.value === "09:00" ? (
                    <input
                      aria-label="Nested list editable"
                      defaultValue=""
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : null}
                </>
              )}
            </TimePickerList>
          </TimePickerPanel>
        </TimePicker>
      </main>,
    )

    // disabledBehavior="hide" omits 09:30 and editable descendants keep their keystrokes
    const hiddenList = document.querySelector<HTMLElement>(
      '[aria-label="Hidden disabled list"]',
    )!
    expect(hiddenList.querySelector('[data-list-value="09:30"]')).toBeNull()
    expect(hiddenList.querySelector('[data-list-value="10:00"]')).not.toBeNull()

    const nestedInput = page.getByLabelText("Nested list editable")
    await nestedInput.click()
    await userEvent.keyboard("10{ArrowDown}")
    await expect.element(nestedInput).toHaveValue("10")
    expect(onValueChange).not.toHaveBeenCalled()

    // Popover List skips disabled 09:30 on ArrowDown -> 10:00, Enter selects and closes
    const trigger = document.querySelector<HTMLElement>(
      '[data-time-picker-part="trigger"]',
    )!
    await userEvent.click(trigger)
    const popOpt0900 = document.querySelector<HTMLElement>(
      '[aria-label="Popover disabled list"] [data-list-value="09:00"]',
    )!
    const popOpt0930 = document.querySelector<HTMLElement>(
      '[aria-label="Popover disabled list"] [data-list-value="09:30"]',
    )!
    expect(popOpt0930.getAttribute("aria-disabled")).toBe("true")
    popOpt0900.focus()
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement?.getAttribute("data-list-value")).toBe(
      "10:00",
    )
    await userEvent.keyboard("{Enter}")
    expect(onValueChange).toHaveBeenLastCalledWith("10:00")
    await expect
      .poll(() => document.querySelector('[data-time-picker-part="content"]'))
      .toBeNull()
  })

  it("enforces --_tp-row-h cascade across fine/coarse/adapted surfaces, --time-picker-list-row-height override, warnDevOnce > 288, and maxItems 1440 cap/opt-out", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Native fine (36px), consumer override (56px), adapted drawer (48px), adapted + override (56px)
    const { unmount } = await render(
      <main>
        <TimePicker
          defaultValue="09:00"
          min="09:00"
          max="10:00"
          minuteStep={30}
        >
          <TimePickerPanel>
            <TimePickerList aria-label="Native default list" />
          </TimePickerPanel>
        </TimePicker>

        <TimePicker
          defaultValue="09:00"
          min="09:00"
          max="10:00"
          minuteStep={30}
        >
          <TimePickerPanel>
            <TimePickerList
              aria-label="Native override list"
              className="[--time-picker-list-row-height:3.5rem]"
            />
          </TimePickerPanel>
        </TimePicker>

        <TimePickerRootBase
          defaultValue="09:00"
          min="09:00"
          max="10:00"
          minuteStep={30}
          surface="drawer"
          edge="bottom"
          scrollBodyAdapter={({ children }) => (
            <div data-slot="test-list-scroll-body">{children}</div>
          )}
        >
          <TimePickerPanel>
            <TimePickerList aria-label="Adapted default list" />
            <TimePickerList
              aria-label="Adapted override list"
              className="[--time-picker-list-row-height:3.5rem]"
            />
          </TimePickerPanel>
        </TimePickerRootBase>
      </main>,
    )

    const nativeOpt = document.querySelector<HTMLElement>(
      '[aria-label="Native default list"] [role="option"]',
    )!
    const nativeOverrideOpt = document.querySelector<HTMLElement>(
      '[aria-label="Native override list"] [role="option"]',
    )!
    const adaptedOpt = document.querySelector<HTMLElement>(
      '[aria-label="Adapted default list"] [role="option"]',
    )!
    const adaptedOverrideOpt = document.querySelector<HTMLElement>(
      '[aria-label="Adapted override list"] [role="option"]',
    )!

    expect(parsePx(getComputedStyle(nativeOpt).minHeight)).toBeCloseTo(36, 0)
    expect(parsePx(getComputedStyle(nativeOverrideOpt).minHeight)).toBeCloseTo(
      56,
      0,
    )
    expect(parsePx(getComputedStyle(adaptedOpt).minHeight)).toBeCloseTo(48, 0)
    expect(parsePx(getComputedStyle(adaptedOverrideOpt).minHeight)).toBeCloseTo(
      56,
      0,
    )
    expect(
      document.querySelector('[data-slot="test-list-scroll-body"]'),
    ).not.toBeNull()

    // Coarse pointer switches native --_tp-row-h to 2.75rem (44px) while consumer override still wins (56px)
    await emulateCoarseTouch(800, 900)
    expect(parsePx(getComputedStyle(nativeOpt).minHeight)).toBeCloseTo(44, 0)
    expect(parsePx(getComputedStyle(nativeOverrideOpt).minHeight)).toBeCloseTo(
      56,
      0,
    )
    expect(parsePx(getComputedStyle(adaptedOpt).minHeight)).toBeCloseTo(48, 0)
    await unmount()
    await emulateFineDesktop(1280, 800)

    // 2. warnDevOnce > 288, default maxItems=1440 cap (+ warnDevOnce), and explicit maxItems opt-out
    await render(
      <main>
        <TimePicker
          defaultValue="00:00:00"
          granularity="second"
          min="00:00:00"
          max="00:30:00"
          secondStep={1}
        >
          <TimePickerPanel>
            <TimePickerList aria-label="Capped list" />
            <TimePickerList aria-label="Opt-out list" maxItems={1600} />
          </TimePickerPanel>
        </TimePicker>
      </main>,
    )
    await nextFrames(2)

    const cappedItems = document.querySelectorAll(
      '[aria-label="Capped list"] [role="option"]',
    )
    const optOutItems = document.querySelectorAll(
      '[aria-label="Opt-out list"] [role="option"]',
    )
    expect(cappedItems.length).toBe(1440)
    expect(optOutItems.length).toBe(1600)

    const warnings = warnSpy.mock.calls.map((args) => String(args[0]))
    expect(warnings.some((msg) => msg.includes("288"))).toBe(true)
    expect(warnings.some((msg) => msg.includes("1440"))).toBe(true)
  })

  it("enforces vetoed onOpenChange ordering (S1), controlled form reset symmetry (S2), post-flush commit announcement (S4), and --time-picker-rows cascade (P7)", async () => {
    // S1: vetoed onOpenChange (`details.cancel()`) must NOT flush dirty external input or fire onValueChange
    const vetoedOnValueChange = vi.fn()
    const openImperativelyBox: { current: ((next: boolean) => void) | null } = {
      current: null,
    }
    function VetoProbe() {
      const { actions } = useTimePicker()
      openImperativelyBox.current = actions.setOpen
      return null
    }
    const view1 = await render(
      <main>
        <TimePicker
          defaultValue="09:00"
          onValueChange={vetoedOnValueChange}
          onOpenChange={(nextOpen, details) => {
            if (nextOpen) {
              details.cancel()
            }
          }}
        >
          <VetoProbe />
          <TimePickerInput aria-label="Veto external time" />
          <TimePickerTrigger aria-label="Veto open trigger">
            <TimePickerValue />
          </TimePickerTrigger>
          <TimePickerContent>
            <TimePickerColumns />
          </TimePickerContent>
        </TimePicker>
      </main>,
    )

    const extInput = document.querySelector<HTMLInputElement>(
      '[aria-label="Veto external time"]',
    )!
    await userEvent.click(extInput)
    await userEvent.clear(extInput)
    await userEvent.type(extInput, "15:45")
    // Click trigger programmatically without blurring external input first, and also test imperative setOpen(true)
    const vetoTrigger = document.querySelector<HTMLButtonElement>(
      '[aria-label="Veto open trigger"]',
    )!
    vetoTrigger.click()
    openImperativelyBox.current?.(true)
    await nextFrames(2)
    expect(vetoedOnValueChange).not.toHaveBeenCalled()
    expect(
      document.querySelector('[data-time-picker-part="content"]'),
    ).toBeNull()
    expect(extInput.value).toBe("15:45")
    await view1.unmount()

    // S2: controlled <form> reset restores proxy DOM .value to current controlled value and discards staged draft
    let latestIsDirty = false
    const stageDraftBox: { current: ((next: TimeValue) => void) | null } = {
      current: null,
    }
    function ControlledResetHarness() {
      const [val, setVal] = useState<TimeValue>("09:00")
      function Probe() {
        const { state, actions } = useTimePicker()
        latestIsDirty = state.isDirty
        stageDraftBox.current = actions.select
        return null
      }
      return (
        <main>
          <button
            type="button"
            onClick={() => {
              setVal("14:30")
            }}
          >
            Set controlled 14:30
          </button>
          <form id="tp-controlled-reset-form">
            <TimePicker
              name="controlledTime"
              value={val}
              onValueChange={setVal}
              commitMode="staged"
            >
              <Probe />
              <TimePickerPanel aria-label="Controlled staged panel">
                <TimePickerColumns />
                <TimePickerFooter>
                  <TimePickerApply />
                </TimePickerFooter>
              </TimePickerPanel>
            </TimePicker>
          </form>
        </main>
      )
    }

    const view2 = await render(<ControlledResetHarness />)
    await page.getByRole("button", { name: "Set controlled 14:30" }).click()
    await nextFrames(2)
    stageDraftBox.current?.("16:00")
    await nextFrames(2)
    expect(latestIsDirty).toBe(true)

    const resetForm = document.getElementById(
      "tp-controlled-reset-form",
    ) as HTMLFormElement
    resetForm.reset()
    await waitMs(30)
    await nextFrames(2)

    const controlledProxy = resetForm.querySelector<HTMLInputElement>(
      'input[name="controlledTime"]',
    )!
    expect(controlledProxy.value).toBe("14:30")
    expect(latestIsDirty).toBe(false)
    await view2.unmount()

    // S4: typing into TimeInput without prior blur then clicking Apply announces post-flush committed value
    const announceSpy = vi.fn((v: TimeValue) => `Selected ${v ?? "none"}`)
    const onApplyCommit = vi.fn()
    const view3 = await render(
      <main>
        <TimePicker
          defaultValue="09:00"
          commitMode="staged"
          onValueChange={onApplyCommit}
          getSelectionAnnouncement={announceSpy}
        >
          <TimePickerPanel aria-label="Staged announcement panel">
            <TimePickerInput aria-label="Direct commit time input" />
            <TimePickerFooter>
              <TimePickerApply />
            </TimePickerFooter>
          </TimePickerPanel>
        </TimePicker>
      </main>,
    )

    const directInput = document.querySelector<HTMLInputElement>(
      '[aria-label="Direct commit time input"]',
    )!
    await userEvent.click(directInput)
    await userEvent.clear(directInput)
    await userEvent.type(directInput, "14:30")
    announceSpy.mockClear()

    // Trigger Apply directly while input is still focused (no prior blur)
    const applyBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-apply"]',
    )!
    applyBtn.click()
    await nextFrames(2)

    expect(onApplyCommit).toHaveBeenLastCalledWith("14:30")
    expect(announceSpy).toHaveBeenLastCalledWith("14:30")
    expect(
      document.querySelector('[data-slot="time-picker-live-region"]')
        ?.textContent,
    ).toBe("Selected 14:30")
    await view3.unmount()

    // P7: ancestor --time-picker-rows cascades into TimePickerColumns without shadowing
    const view4 = await render(
      <main>
        <div className="[--time-picker-rows:3]">
          <TimePicker defaultValue="09:00">
            <TimePickerPanel aria-label="Compact rows panel">
              <TimePickerColumns />
            </TimePickerPanel>
          </TimePicker>
        </div>
        <div>
          <TimePicker defaultValue="09:00">
            <TimePickerPanel aria-label="Default rows panel">
              <TimePickerColumns />
            </TimePickerPanel>
          </TimePicker>
        </div>
      </main>,
    )
    await nextFrames(2)

    const compactList = document.querySelector<HTMLElement>(
      '[aria-label="Compact rows panel"] [data-slot="time-picker-column-list"]',
    )!
    const defaultList = document.querySelector<HTMLElement>(
      '[aria-label="Default rows panel"] [data-slot="time-picker-column-list"]',
    )!
    expect(compactList.getBoundingClientRect().height).toBeCloseTo(96, 0)
    expect(defaultList.getBoundingClientRect().height).toBeCloseTo(160, 0)
    await view4.unmount()
  })

  it("supports onResolveTypedWallTime seam and scrolls Slots to selected slot", async () => {
    const onValueChange = vi.fn()
    const onInvalidInput = vi.fn()
    const view = await render(
      <main>
        <TimePickerRootBase
          defaultValue="09:00"
          minuteStep={15}
          onValueChange={onValueChange}
          onInvalidInput={onInvalidInput}
          onResolveTypedWallTime={(parts) => {
            if (parts.hour === 2 && parts.minute === 30) return "reject"
            if (parts.hour === 2 && parts.minute === 15) {
              return { hour: 1, minute: 15, second: 0 }
            }
            return null
          }}
        >
          <TimePickerTrigger>Open seam</TimePickerTrigger>
          <TimePickerContent>
            <TimePickerInput aria-label="DST seam time input" />
          </TimePickerContent>
        </TimePickerRootBase>
      </main>,
    )

    await page.getByRole("button", { name: "Open seam" }).click()
    await nextFrames(2)
    const input = document.querySelector<HTMLInputElement>(
      '[aria-label="DST seam time input"]',
    )!
    await userEvent.click(input)
    await userEvent.clear(input)
    await userEvent.type(input, "02:30{Enter}")
    await nextFrames(2)
    expect(input.getAttribute("aria-invalid")).toBe("true")
    expect(onInvalidInput).toHaveBeenCalledWith("02:30")
    expect(onValueChange).not.toHaveBeenCalled()
    expect(
      document.querySelector('[data-time-picker-part="content"]'),
    ).not.toBeNull()

    await userEvent.clear(input)
    await userEvent.type(input, "02:15{Enter}")
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith("01:15")
    await view.unmount()

    // Slots Popover auto-scrolls selected 16:00 into view and stamps overflow attributes
    const slotsView = await render(
      <main>
        <TimePicker defaultValue="16:00" minuteStep={30}>
          <TimePickerTrigger>Open slots</TimePickerTrigger>
          <TimePickerContent>
            <TimePickerSlots className="grid-cols-3" />
          </TimePickerContent>
        </TimePicker>
      </main>,
    )
    await page.getByRole("button", { name: "Open slots" }).click()
    await nextFrames(3)
    const slotsEl = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-slots"]',
    )!
    expect(slotsEl.scrollTop).toBeGreaterThan(0)
    expect(slotsEl.hasAttribute("data-overflow-start")).toBe(true)
    const selectedSlot = slotsEl.querySelector<HTMLElement>(
      '[data-slot-value="16:00"]',
    )!
    const scrollerRect = slotsEl.getBoundingClientRect()
    const slotRect = selectedSlot.getBoundingClientRect()
    expect(slotRect.top).toBeGreaterThanOrEqual(scrollerRect.top - 2)
    expect(slotRect.bottom).toBeLessThanOrEqual(scrollerRect.bottom + 2)
    await slotsView.unmount()
  })

  it("guards IME composition, preserves label htmlFor vs bare id naming, protects controlled proxy, and enforces Now/Preset blur-discard", async () => {
    const onInvalidInput = vi.fn()
    const onValueChange = vi.fn()

    const view = await render(
      <main>
        <form data-testid="tp-hardening-form">
          <label htmlFor="labeled-time">Start time</label>
          <TimePicker
            id="labeled-time"
            name="controlledTime"
            value="09:00"
            onValueChange={onValueChange}
            onInvalidInput={onInvalidInput}
            getNow={() => "11:30"}
            minuteStep={15}
          >
            <TimePickerInput data-testid="labeled-input" />
            <TimePickerPanel>
              <TimePickerNow />
              <TimePickerPresets>
                <TimePickerPreset value="14:00">2:00 PM</TimePickerPreset>
              </TimePickerPresets>
              <TimePickerSlots className="grid-cols-4" />
            </TimePickerPanel>
          </TimePicker>

          <TimePicker id="bare-id-time" defaultValue="10:00">
            <TimePickerInput data-testid="bare-id-input" />
          </TimePicker>
        </form>
      </main>,
    )

    await nextFrames(2)
    const labeledInput = document.querySelector<HTMLInputElement>(
      '[data-testid="labeled-input"]',
    )!
    const bareIdInput = document.querySelector<HTMLInputElement>(
      '[data-testid="bare-id-input"]',
    )!
    const formEl = document.querySelector<HTMLFormElement>(
      '[data-testid="tp-hardening-form"]',
    )!

    // 1. WCAG 2.5.3: external <label htmlFor> is NOT shadowed by aria-label="Time input",
    //    while bare id WITHOUT <label> retains aria-label="Time input".
    expect(labeledInput.getAttribute("aria-label")).toBeNull()
    expect(bareIdInput.getAttribute("aria-label")).toBe("Time input")
    const axeResults = await runAxe(view.container)
    expect(axeResults.violations).toHaveLength(0)

    // 2. IME composition guard: ArrowUp / Enter / Escape during composition never mutate or flush
    await userEvent.click(labeledInput)
    await userEvent.clear(labeledInput)
    await userEvent.type(labeledInput, "10:30")
    const imeArrow = new KeyboardEvent("keydown", {
      key: "ArrowUp",
      bubbles: true,
      cancelable: true,
      isComposing: true,
    })
    labeledInput.dispatchEvent(imeArrow)
    const imeEnter = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(imeEnter, "keyCode", { value: 229 })
    labeledInput.dispatchEvent(imeEnter)
    const imeEscape = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
      isComposing: true,
    })
    labeledInput.dispatchEvent(imeEscape)
    await nextFrames(1)
    expect(onValueChange).not.toHaveBeenCalled()
    expect(labeledInput.value).toBe("10:30")

    // 3. Controlled form proxy integrity: rejected ArrowUp / Enter must NOT clobber proxy .value
    await userEvent.keyboard("{Enter}")
    await nextFrames(1)
    expect(onValueChange).toHaveBeenCalledWith("10:30")
    expect(new FormData(formEl).get("controlledTime")).toBe("09:00")
    await userEvent.keyboard("{ArrowUp}")
    await nextFrames(1)
    expect(new FormData(formEl).get("controlledTime")).toBe("09:00")

    // 4. ADR-0014 §2 blur-discard on Now & Preset: typing invalid text then clicking Now/Preset
    //    discards cleanly with zero spurious onInvalidInput errors
    onInvalidInput.mockClear()
    await userEvent.clear(labeledInput)
    await userEvent.type(labeledInput, "invalid-xyz")
    await userEvent.click(page.getByRole("button", { name: "Now" }))
    await nextFrames(1)
    expect(onInvalidInput).not.toHaveBeenCalled()

    await userEvent.click(labeledInput)
    await userEvent.clear(labeledInput)
    await userEvent.type(labeledInput, "bad-preset-input")
    await userEvent.click(page.getByRole("button", { name: "2:00 PM" }))
    await nextFrames(1)
    expect(onInvalidInput).not.toHaveBeenCalled()

    // 5. Dense TimeSlots grid keyboard navigation (ArrowRight, ArrowLeft, End, Home, ArrowDown)
    const firstSlot = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-slots"] [data-slot="time-picker-slot"]',
    )!
    firstSlot.focus()
    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).not.toBe(firstSlot)
    await userEvent.keyboard("{Home}")
    expect(document.activeElement).toBe(firstSlot)
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement).not.toBe(firstSlot)

    await view.unmount()
  })

  it("enforces disabled Columns, focusableWhenDisabled on enabled slots, external commit veto & staged Enter isolation, and coarse InputGroup framing", async () => {
    const onDisabledChange = vi.fn()
    const onSlotChange = vi.fn()
    const onVetoedChange = vi.fn<(next: TimeValue) => boolean>(() => false)
    const onStagedChange = vi.fn()

    function AuditHardeningHarness() {
      const [stagedOpen, setStagedOpen] = useState(false)
      return (
        <main className="flex flex-col gap-6 p-4">
          {/* 1. Root disabled Columns */}
          <TimePicker
            disabled
            defaultValue="09:00"
            onValueChange={onDisabledChange}
          >
            <TimePickerPanel data-testid="disabled-cols-panel">
              <TimePickerColumns />
            </TimePickerPanel>
          </TimePicker>

          {/* 2. Enabled + disabled Slots with focusableWhenDisabled */}
          <TimePicker
            defaultValue="09:30"
            min="09:00"
            max="10:00"
            minuteStep={30}
            onValueChange={onSlotChange}
          >
            <TimePickerPanel>
              <TimePickerSlots>
                <TimePickerSlot
                  data-testid="enabled-fwd-slot"
                  value="09:00"
                  focusableWhenDisabled
                />
                <TimePickerSlot
                  data-testid="disabled-fwd-slot"
                  value="11:00"
                  focusableWhenDisabled
                />
              </TimePickerSlots>
            </TimePickerPanel>
          </TimePicker>

          {/* 3. Uncontrolled external commit veto */}
          <form data-testid="veto-form" onSubmit={(e) => e.preventDefault()}>
            <TimePickerRootBase
              name="vetoedTime"
              defaultValue="09:00"
              onValueChange={onVetoedChange}
            >
              <TimePickerInput aria-label="Vetoed time input" />
            </TimePickerRootBase>
          </form>

          {/* 4. Staged overlay open + external input Enter must not leak draft to proxy */}
          <form data-testid="staged-form" onSubmit={(e) => e.preventDefault()}>
            <TimePicker
              name="stagedTime"
              defaultValue="09:00"
              commitMode="staged"
              open={stagedOpen}
              onValueChange={onStagedChange}
            >
              <TimePickerInput aria-label="Staged external time input" />
              <TimePickerContent data-testid="staged-time-content">
                <TimePickerHeader>
                  <TimePickerTitle>Staged time</TimePickerTitle>
                </TimePickerHeader>
                <TimePickerColumns />
                <TimePickerFooter>
                  <TimePickerApply />
                </TimePickerFooter>
              </TimePickerContent>
            </TimePicker>
            <button
              type="button"
              data-testid="open-staged-time"
              onClick={() => setStagedOpen(true)}
            >
              Open staged
            </button>
          </form>
        </main>
      )
    }

    await emulateCoarseTouch(800, 900)
    const view = await render(<AuditHardeningHarness />)

    try {
      await nextFrames(2)

      // 1. Disabled Columns: group, listboxes, and all options carry aria-disabled + data-disabled + tabindex=-1
      const disabledCols = document.querySelector<HTMLElement>(
        '[data-testid="disabled-cols-panel"] [data-slot="time-picker-columns"]',
      )!
      expect(disabledCols.getAttribute("aria-disabled")).toBe("true")
      expect(disabledCols.hasAttribute("data-disabled")).toBe(true)
      const disabledListboxes = Array.from(
        disabledCols.querySelectorAll<HTMLElement>('[role="listbox"]'),
      )
      expect(disabledListboxes.length).toBeGreaterThanOrEqual(2)
      for (const lb of disabledListboxes) {
        expect(lb.getAttribute("aria-disabled")).toBe("true")
        expect(lb.getAttribute("tabindex")).toBe("-1")
      }
      const disabledHour10 = disabledCols.querySelector<HTMLElement>(
        '[data-column="hour"] [data-option-key="10"]',
      )!
      expect(disabledHour10.getAttribute("aria-disabled")).toBe("true")
      expect(disabledHour10.getAttribute("tabindex")).toBe("-1")
      disabledHour10.click()
      expect(onDisabledChange).not.toHaveBeenCalled()

      // 2. Enabled slot with focusableWhenDisabled stays enabled and keyboard-activatable
      const enabledFwdSlot = document.querySelector<HTMLButtonElement>(
        '[data-testid="enabled-fwd-slot"]',
      )!
      const disabledFwdSlot = document.querySelector<HTMLButtonElement>(
        '[data-testid="disabled-fwd-slot"]',
      )!
      expect(enabledFwdSlot.getAttribute("aria-disabled")).toBeNull()
      expect(enabledFwdSlot.disabled).toBe(false)
      expect(disabledFwdSlot.getAttribute("aria-disabled")).toBe("true")
      expect(disabledFwdSlot.disabled).toBe(false)
      enabledFwdSlot.focus()
      await userEvent.keyboard("{Enter}")
      expect(onSlotChange).toHaveBeenCalledWith("09:00")

      // 3. Coarse-pointer InputGroup wraps >= 44px clock button with zero vertical overflow
      const stagedForm = document.querySelector<HTMLFormElement>(
        '[data-testid="staged-form"]',
      )!
      const stagedGroup = stagedForm.querySelector<HTMLElement>(
        '[data-slot="time-picker-input"]',
      )!
      const stagedBtn = stagedForm.querySelector<HTMLElement>(
        '[data-slot="time-picker-input-trigger"]',
      )!
      const groupRect = stagedGroup.getBoundingClientRect()
      const btnRect = stagedBtn.getBoundingClientRect()
      expect(btnRect.height).toBeGreaterThanOrEqual(44)
      expect(btnRect.top).toBeGreaterThanOrEqual(groupRect.top)
      expect(btnRect.bottom).toBeLessThanOrEqual(groupRect.bottom)

      // 4. Vetoed external commit keeps uncontrolled state & hidden proxy intact
      const vetoForm = document.querySelector<HTMLFormElement>(
        '[data-testid="veto-form"]',
      )!
      const vetoInput = vetoForm.querySelector<HTMLInputElement>(
        '[aria-label="Vetoed time input"]',
      )!
      await userEvent.click(vetoInput)
      await userEvent.clear(vetoInput)
      await userEvent.type(vetoInput, "11:30{Enter}")
      await nextFrames(1)
      expect(onVetoedChange).toHaveBeenCalledWith("11:30")
      expect(new FormData(vetoForm).get("vetoedTime")).toBe("09:00")
      expect(vetoInput.value).toBe("09:00")

      // 5. Pressing Enter on external input while staged overlay is open keeps proxy at committedValue
      await userEvent.click(page.getByTestId("open-staged-time"))
      await expect
        .poll(() =>
          document.querySelector('[data-testid="staged-time-content"]'),
        )
        .not.toBeNull()
      await nextFrames(2)
      const stagedInput = stagedForm.querySelector<HTMLInputElement>(
        '[aria-label="Staged external time input"]',
      )!
      stagedInput.focus()
      stagedInput.select()
      await nextFrames(1)
      expect(document.activeElement).toBe(stagedInput)
      expect(
        document.querySelector('[data-testid="staged-time-content"]'),
      ).not.toBeNull()
      await userEvent.keyboard("14:45{Enter}")
      await nextFrames(1)
      expect(
        document.querySelector('[data-testid="staged-time-content"]'),
      ).not.toBeNull()
      expect(onStagedChange).not.toHaveBeenCalled()
      expect(new FormData(stagedForm).get("stagedTime")).toBe("09:00")
    } finally {
      await view.unmount()
    }
  })
})
