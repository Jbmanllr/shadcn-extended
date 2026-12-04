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
  TimePickerNow,
  TimePickerPanel,
  TimePickerPreset,
  TimePickerPresets,
  TimePickerReset,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
  useTimePicker,
} from "@/components/ui/time-picker"
import type { TimeValue } from "@/lib/time-grid"
import { runAxe } from "../../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  emulateReducedMotion,
  expectFocusRingUnclipped,
  nextFrames,
  parsePx,
  resetEmulation,
  scrollElementTo,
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

  it("handles 12h period typeahead, zero-enabled listbox tabstop, scroll fades with 0 re-renders, and opt-in snap under reduced motion", async () => {
    let renderCount = 0
    function RenderCounter() {
      renderCount += 1
      return null
    }

    await render(
      <TimePicker defaultValue="09:00" locale="en-US" hourCycle={12}>
        <TimePickerPanel>
          <RenderCounter />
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

    // Short AM/PM column has no overflow fade or degenerate mask-image
    expect(periodList.hasAttribute("data-overflow-start")).toBe(false)
    expect(periodList.hasAttribute("data-overflow-end")).toBe(false)
    expect(getComputedStyle(periodList).maskImage).toBe("none")

    // Scrolling hour column toggles overflow attributes with 0 React re-renders
    const rendersBeforeScroll = renderCount
    await scrollElementTo(hourList, 0)
    expect(hourList.hasAttribute("data-overflow-start")).toBe(false)
    expect(hourList.hasAttribute("data-overflow-end")).toBe(true)
    await scrollElementTo(hourList, 60)
    expect(hourList.hasAttribute("data-overflow-start")).toBe(true)
    expect(renderCount).toBe(rendersBeforeScroll)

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

  it("handles controlled form reset, internal Input Enter guard, Safari discard buttons, and missing-Content warning", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const onInvalidInput = vi.fn()
    const onSubmit = vi.fn((e: FormEvent) => e.preventDefault())

    function ControlledHarness() {
      const [val, setVal] = useState<TimeValue>("11:00")
      return (
        <form onSubmit={onSubmit}>
          <TimePicker
            value={val}
            onValueChange={setVal}
            commitMode="staged"
            onInvalidInput={onInvalidInput}
          >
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

    // Clicking Cancel while invalid text is typed discards without emitting onInvalidInput
    await userEvent.clear(inlineInput)
    await userEvent.type(inlineInput, "bad-text")
    await page.getByRole("button", { name: "Cancel" }).click()
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(inlineInput.value).toBe("11:00")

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
