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
import { resolveWallDateTime } from "@systheme/time/dst"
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
