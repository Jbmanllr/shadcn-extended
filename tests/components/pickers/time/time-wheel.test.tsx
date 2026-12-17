import {
  parseZonedDateTime,
  Time,
  type ZonedDateTime,
} from "@internationalized/date"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerOccurrence,
  DateTimePickerPanel,
  DateTimePickerTimeWheel,
} from "@/components/ui/shadcn-extended/date-time-picker"
import {
  TimePicker,
  TimePickerContent,
  TimePickerHeader,
  TimePickerPanel,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
  TimePickerWheel,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerPanel,
  TimeRangePickerWheel,
} from "@/components/ui/shadcn-extended/time-range-picker"
import { runAxe } from "../../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  emulateReducedMotion,
  nextFrames,
  resetEmulation,
  waitForNoEndingOverlays,
  waitMs,
} from "../../../setup/browser-helpers"

function getCenterY(element: Element): number {
  const rect = element.getBoundingClientRect()
  return rect.top + rect.height / 2
}

async function waitForPopupSettled(): Promise<HTMLElement> {
  const selector =
    '[data-slot="drawer-popup"], [data-slot="sheet-content"], [data-slot="popover-content"]'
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
      return (
        getComputedStyle(popup).opacity === "1" &&
        popup.getBoundingClientRect().height > 0
      )
    })
    .toBe(true)
  return popup
}

afterEach(async () => {
  await resetEmulation()
  await waitForNoEndingOverlays()
})

describe("TimeWheel browser behavior", () => {
  it("centers initial selection, scrolls to pick, snaps past disabled hours, and supports direct click", async () => {
    await emulateFineDesktop(1280, 800)
    await emulateReducedMotion("reduce")
    const onValueChange = vi.fn()

    const view = await render(
      <main>
        <TimePicker
          defaultValue={new Time(14, 30)}
          hourCycle={24}
          minuteStep={15}
          minValue={new Time(9, 0)}
          maxValue={new Time(17, 0)}
          isTimeUnavailable={(time) => time.hour === 12}
          onValueChange={onValueChange}
        >
          <TimePickerPanel>
            <TimePickerWheel aria-label="Meeting wheel" />
          </TimePickerPanel>
        </TimePicker>
      </main>,
    )
    await nextFrames(3)

    const wheel = view.container.querySelector<HTMLElement>(
      '[data-slot="time-wheel"]',
    )!
    const highlight = view.container.querySelector<HTMLElement>(
      '[data-slot="time-wheel-highlight"]',
    )!
    const hourColumn = view.container.querySelector<HTMLElement>(
      '[data-slot="time-wheel-column"][data-column="hour"]',
    )!
    const minuteColumn = view.container.querySelector<HTMLElement>(
      '[data-slot="time-wheel-column"][data-column="minute"]',
    )!

    expect(wheel.getAttribute("data-base-ui-swipe-ignore")).toBe("y")
    expect(hourColumn.getAttribute("data-base-ui-swipe-ignore")).toBe("y")
    expect(minuteColumn.getAttribute("data-base-ui-swipe-ignore")).toBe("y")

    const selectedHour = hourColumn.querySelector<HTMLElement>(
      '[data-wheel-key="14"]',
    )!
    const selectedMinute = minuteColumn.querySelector<HTMLElement>(
      '[data-wheel-key="30"]',
    )!
    expect(
      Math.abs(getCenterY(selectedHour) - getCenterY(highlight)),
    ).toBeLessThanOrEqual(2)
    expect(
      Math.abs(getCenterY(selectedMinute) - getCenterY(highlight)),
    ).toBeLessThanOrEqual(2)

    // Verify trailing bottom padding lets the final option ("23") align dead-center.
    const lastHour = hourColumn.querySelector<HTMLElement>(
      '[data-wheel-key="23"]',
    )!
    const maxScrollTop = hourColumn.scrollHeight - hourColumn.clientHeight
    const centeredLastTop =
      lastHour.offsetTop - (hourColumn.clientHeight - lastHour.offsetHeight) / 2
    expect(maxScrollTop).toBeGreaterThanOrEqual(centeredLastTop - 1)

    // Scroll Hour column to 16 and let settle fire.
    const hour16 = hourColumn.querySelector<HTMLElement>(
      '[data-wheel-key="16"]',
    )!
    const hour16Top =
      hour16.offsetTop - (hourColumn.clientHeight - hour16.offsetHeight) / 2
    hourColumn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
    hourColumn.scrollTop = hour16Top
    hourColumn.dispatchEvent(new Event("scroll"))
    hourColumn.dispatchEvent(new Event("scrollend"))

    await expect
      .poll(() => onValueChange.mock.calls.at(-1)?.[0]?.toString())
      .toBe("16:30:00")
    await nextFrames(2)
    expect(
      Math.abs(getCenterY(hour16) - getCenterY(highlight)),
    ).toBeLessThanOrEqual(2)

    // Scroll onto disabled hour 12: must settle onto an enabled neighbor, never 12.
    const hour12 = hourColumn.querySelector<HTMLElement>(
      '[data-wheel-key="12"]',
    )!
    const hour12Top =
      hour12.offsetTop - (hourColumn.clientHeight - hour12.offsetHeight) / 2
    hourColumn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
    hourColumn.scrollTop = hour12Top
    hourColumn.dispatchEvent(new Event("scroll"))
    hourColumn.dispatchEvent(new Event("scrollend"))

    await expect
      .poll(() => onValueChange.mock.calls.at(-1)?.[0]?.hour)
      .not.toBe(16)
    const snapped = onValueChange.mock.calls.at(-1)?.[0] as Time
    expect([11, 13]).toContain(snapped.hour)

    // Direct click (WCAG 2.2 SC 2.5.7 non-dragging alternative) picks minute 45.
    const minute45 = minuteColumn.querySelector<HTMLElement>(
      '[data-wheel-key="45"]',
    )!
    await userEvent.click(minute45)
    await expect
      .poll(() => onValueChange.mock.calls.at(-1)?.[0]?.minute)
      .toBe(45)
    await expect
      .poll(() => Math.abs(getCenterY(minute45) - getCenterY(highlight)))
      .toBeLessThanOrEqual(2)

    expect((await runAxe(document.body)).violations).toEqual([])
    await view.unmount()
  })

  it("navigates columns by keyboard without prematurely committing on arrow scroll", async () => {
    await emulateFineDesktop(1280, 800)
    const onValueChange = vi.fn()

    const view = await render(
      <TimePicker
        defaultValue={new Time(9, 0)}
        hourCycle={24}
        minuteStep={15}
        onValueChange={onValueChange}
      >
        <TimePickerPanel>
          <TimePickerWheel aria-label="Keyboard wheel" />
        </TimePickerPanel>
      </TimePicker>,
    )
    await nextFrames(2)

    await userEvent.tab()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}")
    await waitMs(180)
    expect(onValueChange).not.toHaveBeenCalled()

    await userEvent.keyboard("{Enter}")
    await expect
      .poll(() => onValueChange.mock.calls.at(-1)?.[0]?.toString())
      .toBe("11:00:00")

    // Tab to Minute column, arrow down once to 15, commit with Space.
    await userEvent.tab()
    await userEvent.keyboard("{ArrowDown}")
    await waitMs(180)
    expect(onValueChange).toHaveBeenCalledTimes(1)

    await userEvent.keyboard(" ")
    await expect
      .poll(() => onValueChange.mock.calls.at(-1)?.[0]?.toString())
      .toBe("11:15:00")

    await view.unmount()
  })

  it("stays open in a desktop popover across multi-column picks and centers on open", async () => {
    await emulateFineDesktop(1280, 800)
    await emulateReducedMotion("reduce")

    const view = await render(
      <main>
        <TimePicker
          defaultValue={new Time(14, 30)}
          locale="en-US"
          hourCycle={12}
          minuteStep={15}
        >
          <TimePickerTrigger data-testid="popover-wheel-trigger">
            <TimePickerValue placeholder="Choose time" />
          </TimePickerTrigger>
          <TimePickerContent>
            <TimePickerHeader>
              <TimePickerTitle>Meeting time</TimePickerTitle>
            </TimePickerHeader>
            <TimePickerWheel aria-label="Popover wheel" />
          </TimePickerContent>
        </TimePicker>
      </main>,
    )

    const trigger = page.getByTestId("popover-wheel-trigger")
    await trigger.click()
    const popup = await waitForPopupSettled()
    await nextFrames(3)

    const highlight = popup.querySelector<HTMLElement>(
      '[data-slot="time-wheel-highlight"]',
    )!
    const selectedHour = popup.querySelector<HTMLElement>(
      '[data-column="hour"] [data-wheel-key="14"]',
    )!
    expect(
      Math.abs(getCenterY(selectedHour) - getCenterY(highlight)),
    ).toBeLessThanOrEqual(2)

    // Pick Hour 4 PM (key 16), then Minute 45, then AM: popover stays open throughout.
    await userEvent.click(
      popup.querySelector<HTMLElement>(
        '[data-column="hour"] [data-wheel-key="16"]',
      )!,
    )
    expect(popup.isConnected).toBe(true)

    await userEvent.click(
      popup.querySelector<HTMLElement>(
        '[data-column="minute"] [data-wheel-key="45"]',
      )!,
    )
    expect(popup.isConnected).toBe(true)

    await userEvent.click(
      popup.querySelector<HTMLElement>(
        '[data-column="period"] [data-wheel-key="am"]',
      )!,
    )
    expect(popup.isConnected).toBe(true)
    await expect.element(trigger).toHaveTextContent("4:45 AM")
    await expect
      .poll(() =>
        Math.abs(
          getCenterY(
            popup.querySelector<HTMLElement>(
              '[data-column="minute"] [data-wheel-key="45"]',
            )!,
          ) - getCenterY(highlight),
        ),
      )
      .toBeLessThanOrEqual(2)
    await expect
      .poll(() =>
        Math.abs(
          getCenterY(
            popup.querySelector<HTMLElement>(
              '[data-column="period"] [data-wheel-key="am"]',
            )!,
          ) - getCenterY(highlight),
        ),
      )
      .toBeLessThanOrEqual(2)

    expect((await runAxe(document.body)).violations).toEqual([])
    await view.unmount()
  })

  it("renders inside a mobile drawer with swipe isolation, centers on open, and passes axe", async () => {
    await emulateCoarseTouch(390, 844)
    await emulateReducedMotion("reduce")
    const onValueChange = vi.fn()

    const view = await render(
      <TimePicker
        defaultValue={new Time(14, 30)}
        hourCycle={24}
        minuteStep={15}
        onValueChange={onValueChange}
      >
        <Drawer>
          <DrawerTrigger
            render={
              <Button variant="outline" aria-label="Mobile meeting time">
                <TimePickerValue placeholder="Choose time" />
              </Button>
            }
          />
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Meeting time</DrawerTitle>
              <DrawerDescription>Scroll or tap a time.</DrawerDescription>
            </DrawerHeader>
            <TimePickerPanel className="px-4 pb-6">
              <TimePickerWheel aria-label="Drawer wheel" />
            </TimePickerPanel>
          </DrawerContent>
        </Drawer>
      </TimePicker>,
    )

    const trigger = page.getByRole("button", { name: "Mobile meeting time" })
    await trigger.click()
    const popup = await waitForPopupSettled()
    expect(popup.getAttribute("data-slot")).toBe("drawer-popup")
    await nextFrames(3)

    const highlight = popup.querySelector<HTMLElement>(
      '[data-slot="time-wheel-highlight"]',
    )!
    const hourColumn = popup.querySelector<HTMLElement>(
      '[data-slot="time-wheel-column"][data-column="hour"]',
    )!
    expect(hourColumn.getAttribute("data-base-ui-swipe-ignore")).toBe("y")
    const selectedHour = hourColumn.querySelector<HTMLElement>(
      '[data-wheel-key="14"]',
    )!
    expect(
      Math.abs(getCenterY(selectedHour) - getCenterY(highlight)),
    ).toBeLessThanOrEqual(2)

    const hour15 = hourColumn.querySelector<HTMLElement>(
      '[data-wheel-key="15"]',
    )!
    await userEvent.click(hour15)
    await expect
      .poll(() => onValueChange.mock.calls.at(-1)?.[0]?.toString())
      .toBe("15:30:00")
    expect(popup.isConnected).toBe(true)
    await expect
      .poll(() => Math.abs(getCenterY(hour15) - getCenterY(highlight)))
      .toBeLessThanOrEqual(2)

    expect((await runAxe(document.body)).violations).toEqual([])
    await view.unmount()
  })

  it("coordinates TimeRangePickerWheel bounds and DateTimePickerTimeWheel fall-back DST", async () => {
    await emulateFineDesktop(1280, 800)
    await emulateReducedMotion("reduce")
    const onRangeChange = vi.fn()
    const onDateTimeChange = vi.fn<(value: ZonedDateTime | null) => void>()

    const view = await render(
      <main className="flex flex-col gap-6">
        <TimeRangePicker
          defaultValue={{ start: new Time(9, 0), end: new Time(10, 30) }}
          hourCycle={24}
          minuteStep={30}
          onValueChange={onRangeChange}
        >
          <TimeRangePickerPanel>
            <div className="flex gap-3">
              <TimeRangePickerWheel bound="start" aria-label="Start wheel" />
              <TimeRangePickerWheel bound="end" aria-label="End wheel" />
            </div>
          </TimeRangePickerPanel>
        </TimeRangePicker>

        <DateTimePicker
          defaultValue={parseZonedDateTime(
            "2026-10-25T01:30:00+02:00[Europe/Paris]",
          )}
          timeZone="Europe/Paris"
          hourCycle={24}
          minuteStep={30}
          commitMode="staged"
          onValueChange={onDateTimeChange}
        >
          <DateTimePickerPanel>
            <DateTimePickerTimeWheel aria-label="Paris wheel" />
            <DateTimePickerOccurrence />
            <DateTimePickerApply>Apply</DateTimePickerApply>
          </DateTimePickerPanel>
        </DateTimePicker>
      </main>,
    )
    await nextFrames(2)

    const startWheel = page.getByRole("group", { name: "Start wheel" })
    const endWheel = page.getByRole("group", { name: "End wheel" })
    // Moving Start past End disables earlier End hours without silently mutating End.
    await userEvent.click(
      startWheel
        .element()
        .querySelector<HTMLElement>(
          '[data-column="hour"] [data-wheel-key="11"]',
        )!,
    )
    await expect
      .element(
        endWheel
          .element()
          .querySelector<HTMLElement>(
            '[data-column="hour"] [data-wheel-key="10"]',
          )!,
      )
      .toHaveAttribute("aria-disabled", "true")
    expect(onRangeChange).not.toHaveBeenCalled()

    await userEvent.click(
      endWheel
        .element()
        .querySelector<HTMLElement>(
          '[data-column="hour"] [data-wheel-key="12"]',
        )!,
    )
    await expect
      .poll(() => {
        const last = onRangeChange.mock.calls.at(-1)?.[0]
        return last ? `${last.start.toString()}-${last.end.toString()}` : null
      })
      .toBe("11:00:00-12:30:00")

    const parisWheel = page.getByRole("group", { name: "Paris wheel" })
    await userEvent.click(
      parisWheel
        .element()
        .querySelector<HTMLElement>(
          '[data-column="hour"] [data-wheel-key="2"]',
        )!,
    )
    const apply = page.getByRole("button", { name: "Apply", exact: true })
    await expect.element(apply).toBeDisabled()
    await page.getByRole("button", { name: /Second/ }).click()
    await apply.click()
    expect(onDateTimeChange).toHaveBeenCalledTimes(1)
    expect(onDateTimeChange.mock.calls[0]?.[0]?.toAbsoluteString()).toContain(
      "2026-10-25T01:30:00",
    )

    expect((await runAxe(document.body)).violations).toEqual([])
    await view.unmount()
  })
})
