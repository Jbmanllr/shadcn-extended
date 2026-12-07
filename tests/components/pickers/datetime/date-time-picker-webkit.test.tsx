import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerPreset,
  DateTimePickerPresets,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  useDateTimePicker,
} from "@/components/ui/date-time-picker"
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
  ResponsiveDateTimePickerTitle,
  ResponsiveDateTimePickerTrigger,
  ResponsiveDateTimePickerValue,
} from "@/components/ui/responsive-date-time-picker"
import {
  getDstGapsForDay,
  getWallDateTimeParts,
  resolveWallDateTime,
} from "@shadcn-extended/time/dst"
import {
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  waitForNoEndingOverlays,
} from "../../../setup/browser-helpers"

const JULY_15_0930_NY = new Date(
  resolveWallDateTime(
    { year: 2026, month: 7, day: 15, hour: 9, minute: 30, second: 0 },
    { timeZone: "America/New_York" },
  ).epochMs!,
)

const SPRING_2026_NY_0100 = new Date(Date.UTC(2026, 2, 8, 6, 0, 0))
const FALLBACK_2026_NY_EARLIER = new Date(Date.UTC(2026, 10, 1, 5, 30, 0))
const FALLBACK_2026_NY_LATER_MS = Date.UTC(2026, 10, 1, 6, 30, 0)

async function waitForPopupSettled(
  selector = '[data-slot="drawer-popup"]',
): Promise<HTMLElement> {
  await expect
    .poll(() => document.querySelector<HTMLElement>(selector))
    .not.toBeNull()
  const popup = document.querySelector<HTMLElement>(selector)!
  await expect
    .poll(() => {
      if (
        !popup.isConnected ||
        popup.hasAttribute("data-starting-style") ||
        popup.hasAttribute("data-ending-style")
      ) {
        return false
      }
      const style = getComputedStyle(popup)
      if (style.opacity !== "1") return false
      if (style.transform !== "none") {
        const m = new DOMMatrixReadOnly(style.transform)
        if (Math.abs(m.a - 1) > 0.005 || Math.abs(m.d - 1) > 0.005) return false
      }
      return popup.getBoundingClientRect().height > 0
    })
    .toBe(true)
  await nextFrames(3)
  return popup
}

function getActiveVerticalScrollers(root: HTMLElement): HTMLElement[] {
  const candidates = [
    root,
    ...Array.from(root.querySelectorAll<HTMLElement>("*")),
  ]
  return candidates.filter((el) => {
    const style = getComputedStyle(el)
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      el.hasAttribute("hidden")
    ) {
      return false
    }
    const isScrollableY =
      style.overflowY === "auto" || style.overflowY === "scroll"
    if (!isScrollableY) {
      return false
    }
    return el.scrollHeight > el.clientHeight + 2
  })
}

function hasNestedVerticalScrollers(root: HTMLElement): boolean {
  const scrollers = getActiveVerticalScrollers(root)
  for (const outer of scrollers) {
    for (const inner of scrollers) {
      if (outer !== inner && outer.contains(inner)) {
        return true
      }
    }
  }
  return false
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await emulateFineDesktop(1280, 800)
  await waitForNoEndingOverlays()
})

describe("DateTimePicker WebKit parity", () => {
  it("keeps 0px tab-bar shift with hidden=false, invisible, and inert across defaultActiveTab=time, showWeekNumber, and custom classNames", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    const view = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer" }}
        defaultOpen
        defaultActiveTab="time"
        defaultValue={JULY_15_0930_NY}
        timeZone="America/New_York"
        locale="en-US"
        drawerProps={{ showSwipeHandle: true }}
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue placeholder="Pick" />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Zero-shift tabs
            </ResponsiveDateTimePickerTitle>
          </ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerTabs layout="tabs">
            <ResponsiveDateTimePickerTabsList>
              <ResponsiveDateTimePickerTab value="date" />
              <ResponsiveDateTimePickerTab value="time" />
            </ResponsiveDateTimePickerTabsList>
            <ResponsiveDateTimePickerTabPanel value="date">
              <ResponsiveDateTimePickerCalendar
                showWeekNumber
                classNames={{ month: "pb-2" }}
              />
            </ResponsiveDateTimePickerTabPanel>
            <ResponsiveDateTimePickerTabPanel value="time">
              <ResponsiveDateTimePickerTimeColumns />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerFooter />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    const popup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const tabsList = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tabs-list"]',
    )!
    const dateTab = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab"][data-tab-value="date"]',
    )!
    const timeTab = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab"][data-tab-value="time"]',
    )!
    const datePanel = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab-panel"][data-tab-value="date"]',
    )!
    const timePanel = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab-panel"][data-tab-value="time"]',
    )!

    // Starts on Time tab: Date panel stays in-flow (no HTML hidden) with data-hidden + inert + invisible
    expect(datePanel.hasAttribute("hidden")).toBe(false)
    expect(datePanel.hasAttribute("data-hidden")).toBe(true)
    expect(datePanel.hasAttribute("inert")).toBe(true)
    expect(datePanel.tabIndex).toBe(-1)
    expect(getComputedStyle(datePanel).visibility).toBe("hidden")
    expect(getComputedStyle(datePanel).pointerEvents).toBe("none")
    expect(getComputedStyle(timePanel).position).toBe("absolute")

    const initialRect = tabsList.getBoundingClientRect()
    const initialPopupHeight = popup.getBoundingClientRect().height

    // Switch to Date tab -> exact 0 px tab-bar shift
    await userEvent.click(dateTab)
    await nextFrames(3)
    expect(datePanel.hasAttribute("data-hidden")).toBe(false)
    expect(datePanel.hasAttribute("inert")).toBe(false)
    expect(getComputedStyle(datePanel).visibility).toBe("visible")

    const afterDateRect = tabsList.getBoundingClientRect()
    expect(Math.abs(afterDateRect.top - initialRect.top)).toBeLessThanOrEqual(
      0.5,
    )
    expect(
      Math.abs(afterDateRect.bottom - initialRect.bottom),
    ).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(popup.getBoundingClientRect().height - initialPopupHeight),
    ).toBeLessThanOrEqual(0.5)

    // Switch back to Time tab -> exact 0 px tab-bar shift
    await userEvent.click(timeTab)
    await nextFrames(3)
    const afterTimeRect = tabsList.getBoundingClientRect()
    expect(Math.abs(afterTimeRect.top - initialRect.top)).toBeLessThanOrEqual(
      0.5,
    )
    expect(
      Math.abs(afterTimeRect.bottom - initialRect.bottom),
    ).toBeLessThanOrEqual(0.5)

    await view.unmount()
  })

  it("keeps zero double scroll at 375x548 and landscape (--time-picker-rows: 3) plus 44px Calendar cells at 390x664", async () => {
    await page.viewport(375, 548)
    await nextFrames(2)

    const view = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer" }}
        defaultOpen
        defaultValue={JULY_15_0930_NY}
        timeZone="America/New_York"
        locale="en-US"
        drawerProps={{ showSwipeHandle: true }}
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue placeholder="Pick" />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Compact viewport
            </ResponsiveDateTimePickerTitle>
          </ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerTabs layout="auto">
            <ResponsiveDateTimePickerTabsList>
              <ResponsiveDateTimePickerTab value="date" />
              <ResponsiveDateTimePickerTab value="time" />
            </ResponsiveDateTimePickerTabsList>
            <ResponsiveDateTimePickerTabPanel value="date">
              <ResponsiveDateTimePickerCalendar showWeekNumber />
            </ResponsiveDateTimePickerTabPanel>
            <ResponsiveDateTimePickerTabPanel value="time">
              <ResponsiveDateTimePickerTimeColumns />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerFooter />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    const popup = await waitForPopupSettled('[data-slot="drawer-popup"]')

    // Date tab at 375x548: zero nested vertical scroll
    expect(hasNestedVerticalScrollers(popup)).toBe(false)

    // Switch to Time tab at 375x548: --time-picker-rows resolves to 3 & zero double vertical scroll
    const timeTab = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab"][data-tab-value="time"]',
    )!
    const dateTab = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab"][data-tab-value="date"]',
    )!
    await userEvent.click(timeTab)
    await nextFrames(3)

    const columnsEl = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-time-columns"]',
    )!
    const columnListEl = columnsEl.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-time-column-list"]',
    )!
    expect(
      getComputedStyle(columnsEl).getPropertyValue("--time-picker-rows").trim(),
    ).toBe("3")
    const compactHeight = columnListEl.getBoundingClientRect().height
    expect(compactHeight).toBeGreaterThan(0)
    expect(hasNestedVerticalScrollers(popup)).toBe(false)

    // Landscape 667x375: still --time-picker-rows: 3 & zero double vertical scroll
    await page.viewport(667, 375)
    await nextFrames(4)
    expect(
      getComputedStyle(columnsEl).getPropertyValue("--time-picker-rows").trim(),
    ).toBe("3")
    expect(hasNestedVerticalScrollers(popup)).toBe(false)

    // Safari iOS visible-toolbar viewport 390x664: 44 px adapted Calendar cells + --time-picker-rows unshadowed (defaults to 5 rows via var(--time-picker-rows,5))
    await page.viewport(390, 664)
    await nextFrames(4)
    expect(
      getComputedStyle(columnsEl).getPropertyValue("--time-picker-rows").trim(),
    ).toBe("")
    expect(columnListEl.getBoundingClientRect().height).toBeGreaterThan(
      compactHeight,
    )

    await userEvent.click(dateTab)
    await nextFrames(3)
    const dayButtons = Array.from(
      popup.querySelectorAll<HTMLElement>(
        '[data-slot="calendar"] button[data-day]',
      ),
    )
    expect(dayButtons.length).toBeGreaterThanOrEqual(28)
    for (const btn of dayButtons) {
      expect(btn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    }

    await view.unmount()
  })

  it("matches WebKit Intl and TZDate DST parity across spring-forward, fall-back, and partial-hour gaps", async () => {
    // 1. Pure WebKit Intl.DateTimeFormat DST resolution parity across tricky IANA zones
    const nySpringCompatible = resolveWallDateTime(
      { year: 2026, month: 3, day: 8, hour: 2, minute: 30, second: 0 },
      { timeZone: "America/New_York", disambiguation: "compatible" },
    )
    expect(nySpringCompatible.status).toBe("nonexistent")
    expect(nySpringCompatible.epochMs).toBe(Date.UTC(2026, 2, 8, 7, 30, 0))

    const nySpringEarlier = resolveWallDateTime(
      { year: 2026, month: 3, day: 8, hour: 2, minute: 30, second: 0 },
      { timeZone: "America/New_York", disambiguation: "earlier" },
    )
    expect(nySpringEarlier.epochMs).toBe(Date.UTC(2026, 2, 8, 6, 30, 0))

    const nySpringReject = resolveWallDateTime(
      { year: 2026, month: 3, day: 8, hour: 2, minute: 30, second: 0 },
      { timeZone: "America/New_York", disambiguation: "reject" },
    )
    expect(nySpringReject.status).toBe("nonexistent")
    expect(nySpringReject.epochMs).toBeUndefined()

    const nyFallLater = resolveWallDateTime(
      { year: 2026, month: 11, day: 1, hour: 1, minute: 30, second: 0 },
      { timeZone: "America/New_York", disambiguation: "later" },
    )
    expect(nyFallLater.status).toBe("ambiguous")
    expect(nyFallLater.epochMs).toBe(FALLBACK_2026_NY_LATER_MS)
    expect(
      getWallDateTimeParts(new Date(nyFallLater.epochMs!), "America/New_York"),
    ).toMatchObject({
      year: 2026,
      month: 11,
      day: 1,
      hour: 1,
      minute: 30,
      second: 0,
    })

    expect(
      getDstGapsForDay(
        { year: 2026, month: 10, day: 4 },
        "Australia/Lord_Howe",
      ),
    ).toEqual([{ startSecond: 7200, endSecond: 9000 }])
    expect(
      getDstGapsForDay({ year: 2026, month: 3, day: 8 }, "America/Havana"),
    ).toEqual([{ startSecond: 0, endSecond: 3600 }])
    expect(
      getDstGapsForDay({ year: 2011, month: 12, day: 30 }, "Pacific/Apia"),
    ).toEqual([{ startSecond: 0, endSecond: 86400 }])

    // 2. Live DateTimePicker TZDate emission on fall-back occurrence toggle + spring-forward disabled hour
    const onValueChange = vi.fn()

    function OccurrenceToggleButton() {
      const { state, actions } = useDateTimePicker()
      return (
        <button
          type="button"
          data-dst-status={state.dst.status}
          onClick={() => actions.setAmbiguousOccurrence("later")}
        >
          Use later occurrence
        </button>
      )
    }

    const view = await render(
      <>
        <DateTimePicker
          defaultValue={FALLBACK_2026_NY_EARLIER}
          timeZone="America/New_York"
          locale="en-US"
          onValueChange={onValueChange}
        >
          <DateTimePickerPanel>
            <OccurrenceToggleButton />
            <DateTimePickerCalendar />
            <DateTimePickerTimeColumns />
          </DateTimePickerPanel>
        </DateTimePicker>
        <DateTimePicker
          defaultValue={SPRING_2026_NY_0100}
          timeZone="America/New_York"
          locale="en-US"
          hourCycle={24}
        >
          <DateTimePickerPanel data-spring-panel="">
            <DateTimePickerTimeColumns />
          </DateTimePickerPanel>
        </DateTimePicker>
      </>,
    )

    await nextFrames(3)

    const toggleBtn = page.getByRole("button", { name: "Use later occurrence" })
    expect(toggleBtn.element().getAttribute("data-dst-status")).toBe(
      "ambiguous",
    )
    await toggleBtn.click()
    await nextFrames(2)

    expect(onValueChange).toHaveBeenCalledTimes(1)
    const emitted = onValueChange.mock.calls[0]?.[0] as Date & {
      readonly timeZone?: string
    }
    expect(emitted).toBeInstanceOf(Date)
    expect(emitted.timeZone).toBe("America/New_York")
    expect(emitted.getTime()).toBe(FALLBACK_2026_NY_LATER_MS)

    const springHour2 = document.querySelector<HTMLElement>(
      '[data-spring-panel] [data-column="hour"] [data-option-key="2"]',
    )!
    expect(springHour2.getAttribute("aria-disabled")).toBe("true")
    expect(springHour2.hasAttribute("data-dst-nonexistent")).toBe(true)

    await view.unmount()
  })

  it("enforces ADR-0014 §2 blur-discard safety on DateTimePickerNow and DateTimePickerPreset in WebKit", async () => {
    const onInvalidInput = vi.fn()
    const onValueChange = vi.fn()
    const nowInstant = new Date("2026-06-18T09:30:00.000Z")
    const presetInstant = new Date("2026-06-20T14:00:00.000Z")

    const view = await render(
      <DateTimePicker
        timeZone="UTC"
        locale="en-US"
        hourCycle={24}
        getNow={() => nowInstant}
        onInvalidInput={onInvalidInput}
        onValueChange={onValueChange}
      >
        <DateTimePickerPanel>
          <DateTimePickerPresets aria-label="WebKit blur discard presets">
            <DateTimePickerPreset
              value={presetInstant}
              data-testid="webkit-preset"
            >
              June 20
            </DateTimePickerPreset>
          </DateTimePickerPresets>
          <DateTimePickerTimeInput aria-label="WebKit time input" />
          <DateTimePickerNow data-testid="webkit-now" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )
    await nextFrames(2)

    const input = page
      .getByLabelText("WebKit time input")
      .element() as HTMLInputElement

    await userEvent.click(input)
    await userEvent.type(input, "invalid-text")
    await page.getByTestId("webkit-now").click()
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect((onValueChange.mock.calls[0]?.[0] as Date).getTime()).toBe(
      nowInstant.getTime(),
    )

    await userEvent.click(input)
    await userEvent.clear(input)
    await userEvent.type(input, "still-invalid")
    await page.getByTestId("webkit-preset").click()
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect((onValueChange.mock.calls[1]?.[0] as Date).getTime()).toBe(
      presetInstant.getTime(),
    )

    await view.unmount()
  })
})
