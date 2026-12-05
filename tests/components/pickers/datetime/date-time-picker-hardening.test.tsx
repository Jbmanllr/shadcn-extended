import { memo, useCallback, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerContent,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerPreset,
  DateTimePickerPresets,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  DateTimePickerTimeSlots,
  DateTimePickerTrigger,
  DateTimePickerValue,
  useDateTimePicker,
} from "@/components/ui/date-time-picker"
import { useDateTimePickerConfig } from "@/components/ui/date-time-picker-base"
import {
  ResponsiveDateTimePicker,
  ResponsiveDateTimePickerCalendar,
  ResponsiveDateTimePickerContent,
  ResponsiveDateTimePickerFooter,
  ResponsiveDateTimePickerHeader,
  ResponsiveDateTimePickerTab,
  ResponsiveDateTimePickerTabPanel,
  ResponsiveDateTimePickerTabs,
  ResponsiveDateTimePickerTabsList,
  ResponsiveDateTimePickerTimeColumns,
  ResponsiveDateTimePickerTimeInput,
  ResponsiveDateTimePickerTitle,
  ResponsiveDateTimePickerTrigger,
  ResponsiveDateTimePickerValue,
  type ResponsiveDateTimePickerTabValue,
} from "@/components/ui/responsive-date-time-picker"
import { runAxe } from "../../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  waitForNoEndingOverlays,
} from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await emulateFineDesktop(1280, 900)
})

function findCalendarDayButton(
  dayNumber: number,
  root: ParentNode = document,
): HTMLButtonElement {
  const buttons = Array.from(
    root.querySelectorAll<HTMLButtonElement>(
      '[data-slot="calendar"] td:not([data-outside="true"]) button[data-day]',
    ),
  )
  const match = buttons.find(
    (btn) => btn.textContent?.trim() === String(dayNumber),
  )
  if (match === undefined) {
    throw new Error(`Calendar day button ${dayNumber} not found`)
  }
  return match
}

describe("DateTimePicker hardening", () => {
  it("enforces W2 form validity across inline, portaled overlay, form attributes, readOnly, Escape, and lazy TimeInput", async () => {
    const submittedForms: string[] = []
    const onInvalidInput = vi.fn()

    function W2Harness() {
      const [readOnly, setReadOnly] = useState(false)
      const [showLazyInput, setShowLazyInput] = useState(false)

      return (
        <main>
          {/* 1. Inline inside <form> + lazy TimeInput + readOnly toggle */}
          <form
            id="inline-form"
            onSubmit={(e) => {
              e.preventDefault()
              submittedForms.push("inline-form")
            }}
          >
            <DateTimePicker
              name="inlineAt"
              timeZone="UTC"
              locale="en-US"
              hourCycle={24}
              defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
              readOnly={readOnly}
              onInvalidInput={onInvalidInput}
            >
              <DateTimePickerPanel data-testid="inline-panel" tabIndex={-1}>
                <DateTimePickerCalendar />
                {showLazyInput ? (
                  <DateTimePickerTimeInput aria-label="Inline time" />
                ) : null}
              </DateTimePickerPanel>
            </DateTimePicker>
          </form>

          {/* 2. Portaled overlay inside <form> (open partial + closed required) */}
          <form
            id="overlay-form"
            onSubmit={(e) => {
              e.preventDefault()
              submittedForms.push("overlay-form")
            }}
          >
            <DateTimePicker
              name="overlayAt"
              timeZone="UTC"
              locale="en-US"
              hourCycle={24}
              defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
            >
              <DateTimePickerTrigger data-testid="overlay-trigger">
                <DateTimePickerValue placeholder="Pick overlay" />
              </DateTimePickerTrigger>
              <DateTimePickerContent>
                <DateTimePickerCalendar />
                <DateTimePickerTimeInput aria-label="Overlay time" />
              </DateTimePickerContent>
            </DateTimePicker>
          </form>

          {/* 2b. Closed required portaled overlay inside <form> */}
          <form
            id="closed-overlay-form"
            onSubmit={(e) => {
              e.preventDefault()
              submittedForms.push("closed-overlay-form")
            }}
          >
            <DateTimePicker
              name="closedOverlayAt"
              required
              timeZone="UTC"
              locale="en-US"
              hourCycle={24}
              defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
            >
              <DateTimePickerTrigger data-testid="closed-overlay-trigger">
                <DateTimePickerValue placeholder="Pick required overlay" />
              </DateTimePickerTrigger>
              <DateTimePickerContent>
                <DateTimePickerCalendar />
                <DateTimePickerTimeInput aria-label="Closed overlay time" />
              </DateTimePickerContent>
            </DateTimePicker>
          </form>

          {/* 3. External target <form id="booking"> + nested inside unrelated <form id="other"> + dissociated form="" */}
          <form
            id="booking"
            onSubmit={(e) => {
              e.preventDefault()
              submittedForms.push("booking")
            }}
          />
          <form
            id="other"
            onSubmit={(e) => {
              e.preventDefault()
              submittedForms.push("other")
            }}
          >
            <DateTimePicker
              name="bookedAt"
              form="booking"
              timeZone="UTC"
              locale="en-US"
              hourCycle={24}
              defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
            >
              <DateTimePickerPanel data-testid="booking-panel">
                <DateTimePickerCalendar
                  labels={{ labelNav: () => "Booking calendar navigation" }}
                />
                <DateTimePickerTimeInput aria-label="Booking time" />
              </DateTimePickerPanel>
            </DateTimePicker>

            <DateTimePicker
              name="dissociatedAt"
              form=""
              timeZone="UTC"
              locale="en-US"
              hourCycle={24}
              defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
            >
              <DateTimePickerPanel data-testid="dissociated-panel">
                <DateTimePickerCalendar
                  labels={{ labelNav: () => "Dissociated calendar navigation" }}
                />
                <DateTimePickerTimeInput aria-label="Dissociated time" />
              </DateTimePickerPanel>
            </DateTimePicker>
          </form>

          <button
            type="button"
            data-testid="toggle-readonly"
            onClick={() => setReadOnly((r) => !r)}
          >
            Toggle readOnly
          </button>
          <button
            type="button"
            data-testid="mount-lazy"
            onClick={() => setShowLazyInput(true)}
          >
            Mount lazy input
          </button>
        </main>
      )
    }

    const screen = await render(<W2Harness />)
    await nextFrames(2)

    const inlineForm = document.getElementById("inline-form") as HTMLFormElement
    const overlayForm = document.getElementById(
      "overlay-form",
    ) as HTMLFormElement
    const closedOverlayForm = document.getElementById(
      "closed-overlay-form",
    ) as HTMLFormElement
    const bookingForm = document.getElementById("booking") as HTMLFormElement
    const otherForm = document.getElementById("other") as HTMLFormElement

    // 1. Inline partial selection before lazy TimeInput mounts -> proxy owns validity & redirects focus to panel
    const inlinePanel = document.querySelector<HTMLElement>(
      '[data-testid="inline-panel"]',
    )!
    await userEvent.click(findCalendarDayButton(15, inlinePanel))
    await nextFrames(2)

    const inlineProxy = inlineForm.querySelector<HTMLInputElement>(
      '[data-slot="date-time-picker-field"]',
    )!
    expect(inlineProxy.validationMessage).toBe("Select both date and time")
    expect(inlineForm.checkValidity()).toBe(false)
    inlineForm.requestSubmit()
    await nextFrames(1)
    expect(document.activeElement).toBe(inlinePanel)
    expect(submittedForms).toEqual([])

    // Mount lazy TimeInput -> delegates validity to visible input and clears proxy
    await page.getByTestId("mount-lazy").click()
    await nextFrames(2)
    const inlineInput = page
      .getByLabelText("Inline time")
      .element() as HTMLInputElement
    expect(inlineProxy.validationMessage).toBe("")
    expect(inlineInput.validationMessage).toBe("Select both date and time")
    expect(inlineForm.checkValidity()).toBe(false)

    // Unparseable text preserves invalidTimeError; typing + Escape restores incompleteDateTimeError
    await userEvent.click(inlineInput)
    await userEvent.type(inlineInput, "not-a-time")
    inlineInput.blur()
    await nextFrames(2)
    expect(onInvalidInput).toHaveBeenCalledWith("not-a-time")
    expect(inlineInput.validationMessage).toBe("Enter a valid time")

    await userEvent.click(inlineInput)
    await userEvent.type(inlineInput, "1")
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(inlineInput.validationMessage).toBe("Select both date and time")

    // readOnly disables constraint validation and re-syncs cleanly when toggled off
    await page.getByTestId("toggle-readonly").click()
    await nextFrames(2)
    expect(inlineInput.willValidate).toBe(false)
    expect(inlineForm.checkValidity()).toBe(true)
    await page.getByTestId("toggle-readonly").click()
    await nextFrames(2)
    expect(inlineInput.willValidate).toBe(true)
    expect(inlineInput.validationMessage).toBe("Select both date and time")
    expect(inlineForm.checkValidity()).toBe(false)

    // 2. Portaled overlay: both open and closed fail checkValidity(); focus redirects to visible input (open) or trigger (closed)
    const overlayTrigger = page
      .getByTestId("overlay-trigger")
      .element() as HTMLButtonElement
    await userEvent.click(overlayTrigger)
    await nextFrames(3)

    const overlayContent = document.querySelector<HTMLElement>(
      '[data-date-time-picker-part="content"]',
    )!
    await userEvent.click(findCalendarDayButton(16, overlayContent))
    await nextFrames(2)

    const overlayInput = page
      .getByLabelText("Overlay time")
      .element() as HTMLInputElement
    const overlayProxy = overlayForm.querySelector<HTMLInputElement>(
      '[data-slot="date-time-picker-field"]',
    )!
    // Portaled input has form === null, so proxy owns validity even while open
    expect(overlayInput.form).toBeNull()
    expect(overlayProxy.validationMessage).toBe("Select both date and time")
    expect(overlayForm.checkValidity()).toBe(false)

    overlayForm.requestSubmit()
    await nextFrames(2)
    expect(document.activeElement).toBe(overlayInput)

    // Close open overlay cleanly, then verify closed portaled overlay redirects focus to trigger
    await userEvent.keyboard("{Escape}")
    await waitForNoEndingOverlays()
    await nextFrames(2)

    const closedOverlayTrigger = page
      .getByTestId("closed-overlay-trigger")
      .element() as HTMLButtonElement
    expect(closedOverlayForm.checkValidity()).toBe(false)
    closedOverlayForm.requestSubmit()
    await nextFrames(2)
    expect(document.activeElement).toBe(closedOverlayTrigger)

    // 3. form="booking" nested inside <form id="other"> + form="" dissociated
    const bookingPanel = document.querySelector<HTMLElement>(
      '[data-testid="booking-panel"]',
    )!
    const dissociatedPanel = document.querySelector<HTMLElement>(
      '[data-testid="dissociated-panel"]',
    )!
    await userEvent.click(findCalendarDayButton(17, bookingPanel))
    await userEvent.click(findCalendarDayButton(18, dissociatedPanel))
    await nextFrames(2)

    const bookingInput = page
      .getByLabelText("Booking time")
      .element() as HTMLInputElement
    const dissociatedInput = page
      .getByLabelText("Dissociated time")
      .element() as HTMLInputElement

    expect(bookingInput.form).toBe(bookingForm)
    expect(dissociatedInput.form).toBeNull()
    expect(bookingForm.checkValidity()).toBe(false)
    // Unrelated enclosing <form id="other"> is NEVER invalidated!
    expect(otherForm.checkValidity()).toBe(true)
    otherForm.requestSubmit()
    await nextFrames(1)
    expect(submittedForms).toEqual(["other"])

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])
    await screen.unmount()
  })

  it("enforces W3 interactive fall-back bounds, earlier/later switching, and open-bound disabledDates calendar/preset parity", async () => {
    const emitted: Date[] = []

    function DstControls() {
      const { state, actions } = useDateTimePicker()
      return (
        <div>
          <span data-testid="dst-status">{state.dst.status}</span>
          <span data-testid="dst-iso">
            {state.value !== undefined
              ? Date.prototype.toISOString.call(state.value)
              : ""}
          </span>
          <button
            type="button"
            data-testid="pick-earlier"
            onClick={() => actions.setAmbiguousOccurrence("earlier")}
          >
            Earlier
          </button>
          <button
            type="button"
            data-testid="pick-later"
            onClick={() => actions.setAmbiguousOccurrence("later")}
          >
            Later
          </button>
        </div>
      )
    }

    const disabledDay = new Date("2026-11-05T12:00:00.000Z")
    const allowedDay = new Date("2026-11-06T12:00:00.000Z")

    const screen = await render(
      <main>
        {/* Tight fall-back window [05:45Z, 06:15Z] on 2026-11-01 America/New_York */}
        <DateTimePicker
          timeZone="America/New_York"
          locale="en-US"
          hourCycle={24}
          minuteStep={15}
          defaultValue={new Date("2026-11-01T05:45:00.000Z")}
          minDateTime={new Date("2026-11-01T05:45:00.000Z")}
          maxDateTime={new Date("2026-11-01T06:15:00.000Z")}
          onValueChange={(d) => {
            if (d !== undefined) emitted.push(d)
          }}
        >
          <DateTimePickerPanel data-testid="tight-panel">
            <DstControls />
            <DateTimePickerTimeSlots disabledBehavior="disable" />
          </DateTimePickerPanel>
        </DateTimePicker>

        {/* Open-bound disabledDates={{ from: undefined, to: Nov 5 }} across calendar & preset */}
        <DateTimePicker
          timeZone="UTC"
          locale="en-US"
          defaultMonth={new Date("2026-11-01T12:00:00.000Z")}
          disabledDates={{ from: undefined, to: disabledDay }}
        >
          <DateTimePickerPanel data-testid="disabled-panel">
            <DateTimePickerPresets aria-label="Disabled parity presets">
              <DateTimePickerPreset
                value={disabledDay}
                data-testid="preset-disabled"
              >
                Nov 5
              </DateTimePickerPreset>
              <DateTimePickerPreset
                value={allowedDay}
                data-testid="preset-allowed"
              >
                Nov 6
              </DateTimePickerPreset>
            </DateTimePickerPresets>
            <DateTimePickerCalendar />
          </DateTimePickerPanel>
        </DateTimePicker>
      </main>,
    )
    await nextFrames(2)

    const tightPanel = document.querySelector<HTMLElement>(
      '[data-testid="tight-panel"]',
    )!
    const slot0100 = tightPanel.querySelector<HTMLButtonElement>(
      '[data-slot-value="01:00"]',
    )!
    const slot0115 = tightPanel.querySelector<HTMLButtonElement>(
      '[data-slot-value="01:15"]',
    )!
    const slot0130 = tightPanel.querySelector<HTMLButtonElement>(
      '[data-slot-value="01:30"]',
    )!
    const slot0145 = tightPanel.querySelector<HTMLButtonElement>(
      '[data-slot-value="01:45"]',
    )!

    expect(slot0100.hasAttribute("data-disabled")).toBe(false)
    expect(slot0115.hasAttribute("data-disabled")).toBe(false)
    expect(slot0130.hasAttribute("data-disabled")).toBe(true)
    expect(slot0145.hasAttribute("data-disabled")).toBe(false)

    // Clicking 01:15 auto-selects sole in-bounds 2nd occurrence (06:15Z)
    await userEvent.click(slot0115)
    await nextFrames(2)
    expect(page.getByTestId("dst-iso").element().textContent).toBe(
      "2026-11-01T06:15:00.000Z",
    )

    // Switching to out-of-bounds "earlier" (05:15Z < 05:45Z) is cleanly rejected
    await page.getByTestId("pick-earlier").click()
    await nextFrames(2)
    expect(page.getByTestId("dst-iso").element().textContent).toBe(
      "2026-11-01T06:15:00.000Z",
    )

    // Clicking 01:45 auto-selects sole in-bounds 1st occurrence (05:45Z)
    await userEvent.click(slot0145)
    await nextFrames(2)
    expect(page.getByTestId("dst-iso").element().textContent).toBe(
      "2026-11-01T05:45:00.000Z",
    )
    expect(emitted.map((d) => Date.prototype.toISOString.call(d))).toEqual([
      "2026-11-01T06:15:00.000Z",
      "2026-11-01T05:45:00.000Z",
    ])

    // Open-bound disabledDates parity across Calendar cell and Preset button
    const disabledPanel = document.querySelector<HTMLElement>(
      '[data-testid="disabled-panel"]',
    )!
    expect(findCalendarDayButton(5, disabledPanel).disabled).toBe(true)
    expect(findCalendarDayButton(6, disabledPanel).disabled).toBe(false)
    expect(
      (page.getByTestId("preset-disabled").element() as HTMLButtonElement)
        .disabled,
    ).toBe(true)
    expect(
      (page.getByTestId("preset-allowed").element() as HTMLButtonElement)
        .disabled,
    ).toBe(false)

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])
    await screen.unmount()
  })

  it("updates dynamic format, guards Enter partial selection, syncs month, isolates ConfigContext, and enforces blur-discard", async () => {
    let configRenderCount = 0
    const ConfigOnlyProbe = memo(function ConfigOnlyProbe() {
      const cfg = useDateTimePickerConfig()
      configRenderCount += 1
      return <span data-testid="config-probe">{cfg.timeZone}</span>
    })

    const onInvalidInput = vi.fn()
    const presetDate = new Date("2026-06-20T14:00:00.000Z")
    const nowDate = new Date("2026-06-18T09:30:00.000Z")

    function ReactivityHarness() {
      const [prefix, setPrefix] = useState("V1")
      const [controlledVal, setControlledVal] = useState<Date | undefined>(
        new Date("2026-06-15T10:00:00.000Z"),
      )
      const dynamicFormat = useCallback(
        (d: Date) => `${prefix}:${d.toISOString().slice(0, 16)}`,
        [prefix],
      )

      return (
        <main>
          <button
            type="button"
            data-testid="bump-prefix"
            onClick={() => setPrefix("V2")}
          >
            Bump format
          </button>
          <button
            type="button"
            data-testid="jump-august"
            onClick={() =>
              setControlledVal(new Date("2026-08-10T10:00:00.000Z"))
            }
          >
            Jump August
          </button>

          {/* Dynamic format + render-time uncontrolledMonth sync + ConfigContext stability */}
          <DateTimePicker
            value={controlledVal}
            onValueChange={setControlledVal}
            timeZone="UTC"
            locale="en-US"
            hourCycle={24}
            format={dynamicFormat}
          >
            <ConfigOnlyProbe />
            <DateTimePickerTrigger data-testid="fmt-trigger">
              <DateTimePickerValue />
            </DateTimePickerTrigger>
            <DateTimePickerPanel data-testid="iso-panel">
              <DateTimePickerPresets aria-label="Dynamic format presets">
                <DateTimePickerPreset
                  value={presetDate}
                  data-testid="fmt-preset"
                />
              </DateTimePickerPresets>
              <DateTimePickerCalendar />
            </DateTimePickerPanel>
          </DateTimePicker>

          {/* Immediate overlay Enter partial-selection guard + ADR-0014 §2 blur-discard */}
          <DateTimePicker
            timeZone="UTC"
            locale="en-US"
            hourCycle={24}
            commitMode="immediate"
            defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
            getNow={() => nowDate}
            onInvalidInput={onInvalidInput}
          >
            <DateTimePickerTrigger data-testid="enter-trigger">
              <DateTimePickerValue placeholder="Pick immediate" />
            </DateTimePickerTrigger>
            <DateTimePickerContent>
              <DateTimePickerPresets aria-label="Blur discard presets">
                <DateTimePickerPreset
                  value={presetDate}
                  data-testid="discard-preset"
                >
                  June 20
                </DateTimePickerPreset>
              </DateTimePickerPresets>
              <DateTimePickerCalendar />
              <DateTimePickerTimeInput aria-label="Immediate time" />
              <DateTimePickerTimeColumns />
              <DateTimePickerNow data-testid="discard-now" />
            </DateTimePickerContent>
          </DateTimePicker>
        </main>
      )
    }

    const screen = await render(<ReactivityHarness />)
    await nextFrames(2)

    // 1. Dynamic format reactivity
    expect(page.getByTestId("fmt-trigger").element().textContent).toContain(
      "V1:2026-06-15T10:00",
    )
    expect(page.getByTestId("fmt-preset").element().textContent).toBe(
      "V1:2026-06-20T14:00",
    )
    await page.getByTestId("bump-prefix").click()
    await nextFrames(2)
    expect(page.getByTestId("fmt-trigger").element().textContent).toContain(
      "V2:2026-06-15T10:00",
    )
    expect(page.getByTestId("fmt-preset").element().textContent).toBe(
      "V2:2026-06-20T14:00",
    )

    // 2. ConfigContext stability across calendar day clicks
    const rendersBeforeDayClick = configRenderCount
    const isoPanel = document.querySelector<HTMLElement>(
      '[data-testid="iso-panel"]',
    )!
    await userEvent.click(findCalendarDayButton(16, isoPanel))
    await nextFrames(2)
    await userEvent.click(findCalendarDayButton(17, isoPanel))
    await nextFrames(2)
    expect(configRenderCount).toBe(rendersBeforeDayClick)

    // 3. Render-time uncontrolledMonth sync on external controlled value jump
    await page.getByTestId("jump-august").click()
    await nextFrames(2)
    expect(isoPanel.textContent).toContain("August 2026")

    // 4. Enter during Partial Selection keeps overlay open in immediate mode
    await page.getByTestId("enter-trigger").click()
    await nextFrames(3)

    const immInput = page
      .getByLabelText("Immediate time")
      .element() as HTMLInputElement
    await userEvent.click(immInput)
    await userEvent.type(immInput, "11:30{Enter}")
    await nextFrames(2)
    // Time-only partial selection -> overlay MUST remain open!
    expect(
      document.querySelector('[data-date-time-picker-part="content"]'),
    ).not.toBeNull()

    // Also pressing Enter inside TimeColumns while partial keeps overlay open
    const hourList = document.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-time-column-list"][data-column="hour"]',
    )!
    hourList.focus()
    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    expect(
      document.querySelector('[data-date-time-picker-part="content"]'),
    ).not.toBeNull()

    // 5. ADR-0014 §2 blur-discard on Now & Preset: typing garbage then clicking Now/Preset triggers 0 onInvalidInput
    await userEvent.click(immInput)
    await userEvent.clear(immInput)
    await userEvent.type(immInput, "garbage")
    await page.getByTestId("discard-now").click()
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(page.getByTestId("enter-trigger").element().textContent).toContain(
      "Jun 18, 2026",
    )

    await userEvent.click(immInput)
    await userEvent.clear(immInput)
    await userEvent.type(immInput, "bad-text")
    await page.getByTestId("discard-preset").click()
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(page.getByTestId("enter-trigger").element().textContent).toContain(
      "Jun 20, 2026",
    )

    await screen.unmount()
  })

  it("honors side-by-side TabPanel custom render with merged refs and clears pendingAutoAdvanceRef on declined controlled activeTab and manual tab switches", async () => {
    const capturedElRef = { current: null as HTMLElement | null }
    const capturedFnRef = { current: null as HTMLElement | null }

    // 1. Side-by-side element-form & function-form render parity with merged refs
    const desktopScreen = await render(
      <main>
        <ResponsiveDateTimePicker
          responsive={{ base: "popover" }}
          defaultValue={new Date("2026-06-15T10:00:00.000Z")}
          timeZone="UTC"
          open
        >
          <ResponsiveDateTimePickerTrigger>
            <ResponsiveDateTimePickerValue />
          </ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerContent>
            <ResponsiveDateTimePickerTabs layout="side-by-side">
              <ResponsiveDateTimePickerTabPanel
                value="date"
                className="p-2"
                ref={(node) => {
                  capturedElRef.current = node
                }}
                render={<section data-el-pane="yes" className="border-t" />}
              >
                <ResponsiveDateTimePickerCalendar />
              </ResponsiveDateTimePickerTabPanel>
              <ResponsiveDateTimePickerTabPanel
                value="time"
                className="p-3"
                ref={(node) => {
                  capturedFnRef.current = node
                }}
                render={(props) => <article data-fn-pane="yes" {...props} />}
              >
                <ResponsiveDateTimePickerTimeColumns />
              </ResponsiveDateTimePickerTabPanel>
            </ResponsiveDateTimePickerTabs>
          </ResponsiveDateTimePickerContent>
        </ResponsiveDateTimePicker>
      </main>,
    )
    await nextFrames(3)

    expect(capturedElRef.current?.tagName).toBe("SECTION")
    expect(capturedElRef.current?.getAttribute("data-el-pane")).toBe("yes")
    expect(capturedElRef.current?.getAttribute("data-tab-value")).toBe("date")
    expect(capturedElRef.current?.className).toContain("p-2")
    expect(capturedElRef.current?.className).toContain("border-t")

    expect(capturedFnRef.current?.tagName).toBe("ARTICLE")
    expect(capturedFnRef.current?.getAttribute("data-fn-pane")).toBe("yes")
    expect(capturedFnRef.current?.getAttribute("data-tab-value")).toBe("time")
    expect(capturedFnRef.current?.className).toContain("p-3")

    await desktopScreen.unmount()

    // 2. Controlled activeTab declining auto-advance clears pendingAutoAdvanceRef cleanly
    await emulateCoarseTouch(390, 844)
    const tabRequests: ResponsiveDateTimePickerTabValue[] = []

    function ControlledTabsHarness() {
      const [activeTab, setActiveTab] =
        useState<ResponsiveDateTimePickerTabValue>("date")
      const allowSwitchRef = useRef(false)

      return (
        <main>
          <button
            type="button"
            data-testid="force-time-tab"
            onClick={() => setActiveTab("time")}
          >
            Force Time Tab
          </button>
          <ResponsiveDateTimePicker
            responsive={{ base: { surface: "drawer", edge: "bottom" } }}
            defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
            timeZone="UTC"
            activeTab={activeTab}
            onActiveTabChange={(next) => {
              tabRequests.push(next)
              if (allowSwitchRef.current) {
                setActiveTab(next)
              }
            }}
            open
          >
            <ResponsiveDateTimePickerTrigger>
              <ResponsiveDateTimePickerValue placeholder="Pick" />
            </ResponsiveDateTimePickerTrigger>
            <ResponsiveDateTimePickerContent>
              <ResponsiveDateTimePickerHeader>
                <ResponsiveDateTimePickerTitle>
                  Select date &amp; time
                </ResponsiveDateTimePickerTitle>
              </ResponsiveDateTimePickerHeader>
              <ResponsiveDateTimePickerTabs layout="tabs">
                <ResponsiveDateTimePickerTabsList>
                  <ResponsiveDateTimePickerTab value="date" />
                  <ResponsiveDateTimePickerTab value="time" />
                </ResponsiveDateTimePickerTabsList>
                <ResponsiveDateTimePickerTabPanel value="date">
                  <ResponsiveDateTimePickerCalendar />
                </ResponsiveDateTimePickerTabPanel>
                <ResponsiveDateTimePickerTabPanel value="time">
                  <ResponsiveDateTimePickerTimeInput aria-label="Drawer time" />
                  <ResponsiveDateTimePickerTimeColumns />
                </ResponsiveDateTimePickerTabPanel>
              </ResponsiveDateTimePickerTabs>
              <ResponsiveDateTimePickerFooter />
            </ResponsiveDateTimePickerContent>
          </ResponsiveDateTimePicker>
        </main>
      )
    }

    const mobileScreen = await render(<ControlledTabsHarness />)
    await nextFrames(3)

    // Click a calendar day while controlled activeTab declines the switch
    await userEvent.click(findCalendarDayButton(15))
    await nextFrames(3)
    expect(tabRequests).toEqual(["time"])

    // Later switching activeTab="time" externally must NOT replay stale auto-advance focus into Time panel
    const forceBtn = page
      .getByTestId("force-time-tab")
      .element() as HTMLButtonElement
    forceBtn.focus()
    forceBtn.click()
    await nextFrames(3)

    const timePanel = document.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab-panel"][data-tab-value="time"]',
    )!
    expect(timePanel.contains(document.activeElement)).toBe(false)

    await mobileScreen.unmount()
  })

  it("keeps controlled openRef intact on ignored close and never leaks staged partial draft into form validity", async () => {
    const onOpenChange = vi.fn()

    function ControlledOpenAndStagedHarness() {
      return (
        <main>
          <form data-testid="staged-dt-form">
            <DateTimePicker
              name="stagedAt"
              commitMode="staged"
              timeZone="UTC"
              locale="en-US"
              hourCycle={24}
              defaultMonth={new Date("2026-06-01T12:00:00.000Z")}
              open
              onOpenChange={onOpenChange}
            >
              <CloseHookButton />
              <DateTimePickerTrigger data-testid="staged-dt-trigger">
                <DateTimePickerValue placeholder="Staged datetime" />
              </DateTimePickerTrigger>
              <DateTimePickerContent>
                <DateTimePickerCalendar />
                <DateTimePickerTimeInput aria-label="Staged time" />
              </DateTimePickerContent>
            </DateTimePicker>
          </form>
        </main>
      )
    }

    function CloseHookButton() {
      const { actions } = useDateTimePicker()
      return (
        <button
          type="button"
          data-testid="imperative-close-dt"
          onClick={() => actions.setOpen(false)}
        >
          Imperative close
        </button>
      )
    }

    const screen = await render(<ControlledOpenAndStagedHarness />)
    await nextFrames(3)

    // 1. Stage a day-only partial draft in staged mode -> <form> stays valid before Apply
    await userEvent.click(findCalendarDayButton(15))
    await nextFrames(2)
    const stagedForm = page
      .getByTestId("staged-dt-form")
      .element() as HTMLFormElement
    expect(stagedForm.checkValidity()).toBe(true)

    // 2. Ignored controlled close (Escape while parent keeps open={true}) must NOT corrupt openRef
    onOpenChange.mockClear()
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())

    onOpenChange.mockClear()
    ;(
      page.getByTestId("imperative-close-dt").element() as HTMLButtonElement
    ).click()
    await nextFrames(2)
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())

    await screen.unmount()
  })
})
