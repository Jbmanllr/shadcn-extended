import { Profiler, useState } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  DateTimePicker,
  DateTimePickerPanel,
  DateTimePickerTimeSlots,
  DateTimePickerTrigger,
  DateTimePickerValue,
} from "@/components/ui/date-time-picker"
import {
  TimePicker,
  TimePickerPanel,
  TimePickerSlots,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/time-picker"
import type { TimeValue } from "@systheme/time/format"

import { SysthemeDatePickerDemo } from "../../../registry/shadcn/examples/pickers/systheme-date-picker-demo"
import { SysthemeDateRangePickerDemo } from "../../../registry/shadcn/examples/pickers/systheme-date-range-picker-demo"
import { DateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-time-picker-demo"
import { SysthemeDateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/systheme-date-time-picker-demo"
import { SysthemeTimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/systheme-time-picker-demo"
import { SysthemeTimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/systheme-time-range-picker-demo"
import { TimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-picker-demo"
import { TimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-range-picker-demo"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  waitForNoEndingOverlays,
} from "../../setup/browser-helpers"

async function waitForPopup(selector: string): Promise<HTMLElement> {
  let found: HTMLElement | null = null
  await expect
    .poll(() => {
      found = document.querySelector<HTMLElement>(selector)
      return found !== null && found.getBoundingClientRect().height > 0
    })
    .toBe(true)
  await nextFrames(2)
  return found!
}

afterEach(async () => {
  document.documentElement.classList.remove("dark")
  document.documentElement.dir = ""
  await resetEmulation()
  await waitForNoEndingOverlays()
})

describe("Temporal showcase demos", () => {
  it("sizes DstAmbiguityControls >= 44px on Drawer and Sheet with high-contrast active state in Light and Dark", async () => {
    // 1. Mobile coarse Drawer (390x844)
    await emulateCoarseTouch(390, 844)
    const drawerView = await render(
      <main className="p-4">
        <SysthemeDateTimePickerDemo />
      </main>,
    )

    const mobileDstTrigger = document.querySelectorAll<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )[0]!
    await userEvent.click(mobileDstTrigger)
    const drawerPopup = await waitForPopup('[data-slot="drawer-popup"]')

    const mobileTimeTab = Array.from(
      drawerPopup.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.trim() === "Time")!
    await userEvent.click(mobileTimeTab)
    await nextFrames(2)

    const drawerEarlier = Array.from(
      drawerPopup.querySelectorAll<HTMLButtonElement>("button"),
    ).find((b) => b.textContent?.includes("Earlier (EDT)"))!
    const drawerLater = Array.from(
      drawerPopup.querySelectorAll<HTMLButtonElement>("button"),
    ).find((b) => b.textContent?.includes("Later (EST)"))!

    expect(drawerEarlier.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44,
    )
    expect(drawerEarlier.getBoundingClientRect().width).toBeGreaterThanOrEqual(
      44,
    )
    expect(drawerLater.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44,
    )
    expect(drawerLater.getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)

    await userEvent.keyboard("{Escape}")
    await drawerView.unmount()
    await waitForNoEndingOverlays()

    // 2. Tablet Sheet (768x1024)
    await emulateFineDesktop(768, 1024)
    const sheetView = await render(
      <main className="p-4">
        <SysthemeDateTimePickerDemo />
      </main>,
    )

    const tabletDstTrigger = document.querySelectorAll<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )[0]!
    await userEvent.click(tabletDstTrigger)
    const sheetPopup = await waitForPopup('[data-slot="sheet-content"]')

    const tabletTimeTab = Array.from(
      sheetPopup.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.trim() === "Time")!
    await userEvent.click(tabletTimeTab)
    await nextFrames(2)

    const sheetEarlier = Array.from(
      sheetPopup.querySelectorAll<HTMLButtonElement>("button"),
    ).find((b) => b.textContent?.includes("Earlier (EDT)"))!
    const sheetLater = Array.from(
      sheetPopup.querySelectorAll<HTMLButtonElement>("button"),
    ).find((b) => b.textContent?.includes("Later (EST)"))!

    expect(sheetEarlier.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44,
    )
    expect(sheetLater.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    await userEvent.keyboard("{Escape}")
    await sheetView.unmount()
    await waitForNoEndingOverlays()

    // 3. Semantic active-state contrast in Light and Dark themes
    await emulateFineDesktop(1280, 800)
    const contrastView = await render(
      <main className="p-6">
        <SysthemeDateTimePickerDemo />
      </main>,
    )

    const desktopDstTrigger = document.querySelectorAll<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )[0]!
    await userEvent.click(desktopDstTrigger)
    const popover = await waitForPopup('[data-slot="popover-content"]')

    for (const theme of ["light", "dark"] as const) {
      document.documentElement.classList.toggle("dark", theme === "dark")
      await nextFrames(2)

      const earlierBtn = Array.from(
        popover.querySelectorAll<HTMLButtonElement>("button"),
      ).find((b) => b.textContent?.includes("Earlier (EDT)"))!
      const laterBtn = Array.from(
        popover.querySelectorAll<HTMLButtonElement>("button"),
      ).find((b) => b.textContent?.includes("Later (EST)"))!

      expect(earlierBtn.getAttribute("aria-pressed")).toBe("true")
      expect(laterBtn.getAttribute("aria-pressed")).toBe("false")

      const activeStyle = getComputedStyle(earlierBtn)
      const inactiveStyle = getComputedStyle(laterBtn)

      // Active pill must paint distinct high-contrast fill AND foreground text color
      expect(activeStyle.backgroundColor).not.toBe(
        inactiveStyle.backgroundColor,
      )
      expect(activeStyle.color).not.toBe(inactiveStyle.color)
      expect((await runAxe(document.body)).violations).toEqual([])
    }

    document.documentElement.classList.remove("dark")
    await userEvent.keyboard("{Escape}")
    await contrastView.unmount()
  })

  it("isolates sibling pickers inside TimePickerDemo and DateTimePickerDemo from re-renders", async () => {
    await emulateFineDesktop(1280, 800)

    // 1. Dedicated React <Profiler> sibling-isolation harness for TimePicker
    let siblingTimeCommits = 0
    let activeTimeCommits = 0

    function SiblingTimeSection() {
      const [popoverTime, setPopoverTime] = useState<TimeValue>("09:30")
      return (
        <TimePicker
          value={popoverTime}
          onValueChange={setPopoverTime}
          locale="en-US"
          hourCycle={12}
          minuteStep={5}
        >
          <TimePickerTrigger>
            <TimePickerValue placeholder="Pick a time" />
          </TimePickerTrigger>
        </TimePicker>
      )
    }

    function ActiveTimeSlotsSection() {
      const [slotTime, setSlotTime] = useState<TimeValue>("09:00")
      return (
        <TimePicker
          value={slotTime}
          onValueChange={setSlotTime}
          min="09:00"
          max="14:30"
          minuteStep={30}
        >
          <TimePickerPanel>
            <TimePickerSlots aria-label="Isolated time slots" />
          </TimePickerPanel>
          <span data-testid="isolated-time-selected">
            Selected: {slotTime ?? "empty"}
          </span>
        </TimePicker>
      )
    }

    const timeHarness = await render(
      <main className="p-6">
        <Profiler
          id="sibling-time-picker"
          onRender={() => {
            siblingTimeCommits += 1
          }}
        >
          <SiblingTimeSection />
        </Profiler>
        <Profiler
          id="active-time-picker"
          onRender={() => {
            activeTimeCommits += 1
          }}
        >
          <ActiveTimeSlotsSection />
        </Profiler>
      </main>,
    )

    const timeSiblingBefore = siblingTimeCommits
    const timeActiveBefore = activeTimeCommits
    expect(timeSiblingBefore).toBe(1)

    await userEvent.click(page.getByRole("button", { name: "10:30" }).first())
    await nextFrames(2)

    expect(
      document.querySelector('[data-testid="isolated-time-selected"]')
        ?.textContent,
    ).toBe("Selected: 10:30")
    expect(activeTimeCommits).toBeGreaterThan(timeActiveBefore)
    expect(siblingTimeCommits).toBe(timeSiblingBefore)
    await timeHarness.unmount()

    // Verify TimePickerDemo updates inline slot selection without disturbing sibling popover trigger
    const timeView = await render(
      <main className="p-6">
        <TimePickerDemo />
      </main>,
    )
    const siblingTimeTrigger = document.querySelector<HTMLElement>(
      '[data-time-picker-part="trigger"]',
    )!
    const siblingTimeLabelBefore = siblingTimeTrigger.textContent
    await userEvent.click(page.getByRole("button", { name: "10:30" }).first())
    await nextFrames(2)
    expect(document.body.textContent).toContain("Selected: 10:30")
    expect(
      document.querySelector<HTMLElement>('[data-time-picker-part="trigger"]'),
    ).toBe(siblingTimeTrigger)
    expect(siblingTimeTrigger.textContent).toBe(siblingTimeLabelBefore)
    await timeView.unmount()

    // 2. Dedicated React <Profiler> sibling-isolation harness for DateTimePicker
    let siblingDtCommits = 0
    let activeDtCommits = 0
    const initialSiblingInstant = new Date("2026-06-15T14:30:00.000Z")
    const initialActiveInstant = new Date("2026-06-16T13:00:00.000Z")

    function SiblingDateTimeSection() {
      const [value, setValue] = useState<Date | undefined>(
        initialSiblingInstant,
      )
      return (
        <DateTimePicker
          value={value}
          onValueChange={setValue}
          timeZone="America/New_York"
          locale="en-US"
          hourCycle={12}
        >
          <DateTimePickerTrigger>
            <DateTimePickerValue placeholder="Pick date & time" />
          </DateTimePickerTrigger>
        </DateTimePicker>
      )
    }

    function ActiveDateTimeSection() {
      const [value, setValue] = useState<Date | undefined>(initialActiveInstant)
      return (
        <DateTimePicker
          value={value}
          onValueChange={setValue}
          timeZone="America/New_York"
          locale="en-US"
          hourCycle={24}
          minTime="09:00"
          maxTime="12:30"
          minuteStep={30}
        >
          <DateTimePickerPanel>
            <DateTimePickerTimeSlots aria-label="Isolated date-time slots" />
          </DateTimePickerPanel>
          <span data-testid="isolated-dt-selected">
            {value ? value.toISOString() : "empty"}
          </span>
        </DateTimePicker>
      )
    }

    const dtHarness = await render(
      <main className="p-6">
        <Profiler
          id="sibling-datetime-picker"
          onRender={() => {
            siblingDtCommits += 1
          }}
        >
          <SiblingDateTimeSection />
        </Profiler>
        <Profiler
          id="active-datetime-picker"
          onRender={() => {
            activeDtCommits += 1
          }}
        >
          <ActiveDateTimeSection />
        </Profiler>
      </main>,
    )

    const dtSiblingBefore = siblingDtCommits
    const dtActiveBefore = activeDtCommits
    expect(dtSiblingBefore).toBe(1)

    await userEvent.click(page.getByRole("button", { name: "10:00" }).first())
    await nextFrames(2)

    expect(
      document.querySelector('[data-testid="isolated-dt-selected"]')
        ?.textContent,
    ).toBe("2026-06-16T14:00:00.000Z")
    expect(activeDtCommits).toBeGreaterThan(dtActiveBefore)
    expect(siblingDtCommits).toBe(dtSiblingBefore)
    await dtHarness.unmount()

    // Verify DateTimePickerDemo updates inline slot selection without disturbing sibling popover trigger
    const dtView = await render(
      <main className="p-6">
        <DateTimePickerDemo />
      </main>,
    )
    const siblingDtTrigger = document.querySelector<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )!
    const siblingDtLabelBefore = siblingDtTrigger.textContent
    await userEvent.click(page.getByRole("button", { name: "10:00" }).first())
    await nextFrames(2)
    expect(document.body.textContent).toContain(
      "Inline UTC: 2026-06-16T14:00:00.000Z",
    )
    expect(
      document.querySelector<HTMLElement>(
        '[data-date-time-picker-part="trigger"]',
      ),
    ).toBe(siblingDtTrigger)
    expect(siblingDtTrigger.textContent).toBe(siblingDtLabelBefore)
    await dtView.unmount()
  })

  it("exercises expanded demo features (iso-offset Field.Root submit, dismissPolicy commit/prevent, focusable slots) with zero axe violations", async () => {
    await emulateFineDesktop(1280, 800)

    // 1. DateTimePickerDemo iso-offset form submission via Base UI Field.Root
    const dtView = await render(
      <main className="p-6">
        <DateTimePickerDemo />
      </main>,
    )
    await userEvent.click(page.getByRole("button", { name: "Submit Offset" }))
    await expect
      .poll(() =>
        document.body.textContent?.includes(
          "Submitted: 2026-06-18T14:00:00-04:00",
        ),
      )
      .toBe(true)
    expect((await runAxe(document.body)).violations).toEqual([])
    await dtView.unmount()

    // 2. SysthemeTimePickerDemo dismissPolicy="commit" & dismissPolicy="prevent"
    const rtpView = await render(
      <main className="p-6">
        <SysthemeTimePickerDemo />
      </main>,
    )
    const commitTrigger = page.getByRole("button", { name: "11:00" })
    await userEvent.click(commitTrigger)
    const commitPopover = await waitForPopup('[data-slot="popover-content"]')
    const option1130 = Array.from(
      commitPopover.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((opt) => opt.textContent?.includes("11:30"))!
    await userEvent.click(option1130)
    await userEvent.keyboard("{Escape}")
    await waitForNoEndingOverlays()
    await expect
      .poll(() => document.body.textContent?.includes("commit: 11:30"))
      .toBe(true)

    const preventTrigger = page.getByRole("button", { name: "15:30" })
    await userEvent.click(preventTrigger)
    const preventPopover = await waitForPopup('[data-slot="popover-content"]')
    const hour16 = Array.from(
      preventPopover.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((opt) => opt.textContent?.trim() === "16")!
    await userEvent.click(hour16)
    // Escape must NOT dismiss dirty draft under dismissPolicy="prevent"
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(
      document.querySelector('[data-slot="popover-content"]'),
    ).not.toBeNull()
    await userEvent.click(page.getByRole("button", { name: "Cancel" }))
    await waitForNoEndingOverlays()
    expect(document.body.textContent).toContain("prevent: 15:30")
    expect((await runAxe(document.body)).violations).toEqual([])
    await rtpView.unmount()

    // 3. TimePickerDemo focusable disabled slot + custom TimePickerSlot render prop + axe
    const tpView = await render(
      <main className="p-6">
        <TimePickerDemo />
      </main>,
    )
    const noonSlot = document.querySelector<HTMLButtonElement>(
      '[data-slot="time-picker-slot"][data-slot-value="12:00"]',
    )!
    expect(noonSlot.getAttribute("aria-disabled")).toBe("true")
    expect(noonSlot.disabled).toBe(false)
    noonSlot.focus()
    expect(document.activeElement).toBe(noonSlot)
    expect((await runAxe(document.body)).violations).toEqual([])
    await tpView.unmount()
  })

  it("renders all 8 temporal demos in RTL with 0 px horizontal overflow", async () => {
    await emulateFineDesktop(1280, 800)
    document.documentElement.dir = "rtl"
    document.documentElement.classList.add("dark")

    const view = await render(
      <main className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
        <SysthemeDatePickerDemo />
        <SysthemeDateRangePickerDemo />
        <TimePickerDemo />
        <SysthemeTimePickerDemo />
        <TimeRangePickerDemo />
        <SysthemeTimeRangePickerDemo />
        <DateTimePickerDemo />
        <SysthemeDateTimePickerDemo />
      </main>,
    )
    await nextFrames(2)

    const findOffenders = () =>
      Array.from(document.querySelectorAll<HTMLElement>("*"))
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.left < -0.1 ||
            r.right > document.documentElement.clientWidth + 0.1
          )
        })
        .map((el) => {
          const r = el.getBoundingClientRect()
          return `${el.tagName}[data-slot=${el.getAttribute("data-slot")}][class=${el.className}] left=${r.left} right=${r.right}`
        })

    expect(findOffenders()).toEqual([])
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )

    // Open SysthemeDateTimePicker DST popover in Dark + RTL (repro of 35-dark-rtl-temporal-pickers.png)
    const dstTriggers = document.querySelectorAll<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )
    const dstTrigger = Array.from(dstTriggers).find((el) =>
      el.textContent?.includes("Nov 1, 2026"),
    )!
    await userEvent.click(dstTrigger)
    await waitForPopup('[data-slot="popover-content"]')

    expect(findOffenders()).toEqual([])
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )

    await userEvent.keyboard("{Escape}")
    await view.unmount()
  })
})
