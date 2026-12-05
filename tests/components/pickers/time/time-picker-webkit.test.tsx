import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  ResponsiveTimePicker,
  ResponsiveTimePickerContent,
  ResponsiveTimePickerHeader,
  ResponsiveTimePickerList,
  ResponsiveTimePickerTitle,
  ResponsiveTimePickerTrigger,
  ResponsiveTimePickerValue,
} from "@/components/ui/responsive-time-picker"
import {
  ResponsiveTimeRangePicker,
  ResponsiveTimeRangePickerApply,
  ResponsiveTimeRangePickerClear,
  ResponsiveTimeRangePickerContent,
  ResponsiveTimeRangePickerFooter,
  ResponsiveTimeRangePickerHeader,
  ResponsiveTimeRangePickerList,
  ResponsiveTimeRangePickerTabPanel,
  ResponsiveTimeRangePickerTabs,
  ResponsiveTimeRangePickerTabsList,
  ResponsiveTimeRangePickerTitle,
  ResponsiveTimeRangePickerTrigger,
  ResponsiveTimeRangePickerValue,
} from "@/components/ui/responsive-time-range-picker"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerClear,
  TimePickerColumns,
  TimePickerFooter,
  TimePickerInput,
  TimePickerList,
  TimePickerNow,
  TimePickerPanel,
  TimePickerPreset,
  TimePickerPresets,
  TimePickerReset,
} from "@/components/ui/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerDurationPreset,
  TimeRangePickerInput,
  TimeRangePickerNow,
  TimeRangePickerPanel,
  TimeRangePickerPreset,
  TimeRangePickerPresets,
} from "@/components/ui/time-range-picker"
import {
  emulateFineDesktop,
  nextFrames,
  parsePx,
  resetEmulation,
  scrollElementTo,
  waitForNoEndingOverlays,
} from "../../../setup/browser-helpers"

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

async function waitForPopupClosed(): Promise<void> {
  await expect
    .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
    .toBeNull()
  await waitForNoEndingOverlays()
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await emulateFineDesktop(1280, 800)
  await waitForNoEndingOverlays()
})

describe("TimePicker WebKit parity", () => {
  it("flushes on Apply without prior blur while Clear, Cancel, and Reset discard with zero onInvalidInput", async () => {
    const onValueChange = vi.fn()
    const onInvalidInput = vi.fn()

    const view = await render(
      <TimePicker
        defaultValue="09:00"
        resetValue="10:30"
        commitMode="staged"
        onValueChange={onValueChange}
        onInvalidInput={onInvalidInput}
      >
        <TimePickerPanel>
          <TimePickerInput aria-label="Staged time" />
          <TimePickerFooter>
            <TimePickerClear />
            <TimePickerReset />
            <TimePickerCancel />
            <TimePickerApply />
          </TimePickerFooter>
        </TimePickerPanel>
      </TimePicker>,
    )

    const input = document.querySelector<HTMLInputElement>(
      '[aria-label="Staged time"]',
    )!
    const applyBtn = page.getByRole("button", { name: "Apply" }).element()
    const cancelBtn = page.getByRole("button", { name: "Cancel" })
    const clearBtn = page.getByRole("button", { name: "Clear" })
    const resetBtn = page.getByRole("button", { name: "Reset" })

    // 1. Safari Apply without prior blur: clicking Apply while input stays focused flushes pending text and commits
    input.focus()
    await userEvent.clear(input)
    await userEvent.type(input, "14:15")
    expect(document.activeElement).toBe(input)
    ;(applyBtn as HTMLButtonElement).click()
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith("14:15")
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(input.value).toBe("14:15")

    // 2. Apply with invalid unblurred text aborts commit and reports onInvalidInput once
    input.focus()
    await userEvent.clear(input)
    await userEvent.type(input, "99:99")
    ;(applyBtn as HTMLButtonElement).click()
    await nextFrames(2)
    expect(onInvalidInput).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(input.getAttribute("aria-invalid")).toBe("true")

    // 3. Cancel discards invalid pending text with zero additional onInvalidInput
    onInvalidInput.mockClear()
    input.focus()
    await userEvent.clear(input)
    await userEvent.type(input, "bad-cancel")
    await cancelBtn.click()
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(input.value).toBe("14:15")
    expect(input.getAttribute("aria-invalid")).toBeNull()

    // 4. Clear discards invalid pending text with zero onInvalidInput and clears draft
    input.focus()
    await userEvent.clear(input)
    await userEvent.type(input, "bad-clear")
    await clearBtn.click()
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(input.value).toBe("")
    expect(input.getAttribute("aria-invalid")).toBeNull()
    await page.getByRole("button", { name: "Apply" }).click()
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith(null)

    // 5. Reset discards invalid pending text with zero onInvalidInput and restores resetValue
    input.focus()
    await userEvent.clear(input)
    await userEvent.type(input, "bad-reset")
    await resetBtn.click()
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(input.value).toBe("10:30")
    expect(input.getAttribute("aria-invalid")).toBeNull()
    await page.getByRole("button", { name: "Apply" }).click()
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith("10:30")

    await view.unmount()
  })

  it("scrolls 288-item List via offsetTop with zero drift", async () => {
    const view = await render(
      <TimePicker defaultValue="00:00" minuteStep={5}>
        <TimePickerPanel className="w-64">
          <TimePickerList aria-label="Full day 5-min list" />
        </TimePickerPanel>
      </TimePicker>,
    )

    await nextFrames(3)
    const list = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-list"]',
    )!
    const options = list.querySelectorAll<HTMLElement>('[role="option"]')
    expect(options.length).toBe(288)

    const first = options[0]!
    const second = options[1]!
    const mid = options[144]!
    const last = options[287]!

    const baseOffset = first.offsetTop
    const stride = second.offsetTop - first.offsetTop
    expect(stride).toBeGreaterThanOrEqual(36)

    // Zero cumulative offsetTop drift across top, middle (12:00), and bottom (23:55)
    expect(
      Math.abs(mid.offsetTop - (baseOffset + 144 * stride)),
    ).toBeLessThanOrEqual(2)
    expect(
      Math.abs(last.offsetTop - (baseOffset + 287 * stride)),
    ).toBeLessThanOrEqual(2)

    // End jumps to 23:55 and aligns viewport via offsetTop with zero drift
    first.focus()
    await userEvent.keyboard("{End}")
    await nextFrames(3)
    expect(document.activeElement).toBe(last)
    expect(list.scrollTop).toBeGreaterThan(0)
    const listRectEnd = list.getBoundingClientRect()
    const lastRect = last.getBoundingClientRect()
    expect(lastRect.top).toBeGreaterThanOrEqual(listRectEnd.top - 2)
    expect(lastRect.bottom).toBeLessThanOrEqual(listRectEnd.bottom + 2)

    // Home returns cleanly to 00:00 at top
    await userEvent.keyboard("{Home}")
    await nextFrames(3)
    expect(document.activeElement).toBe(first)
    const listRectHome = list.getBoundingClientRect()
    const firstRect = first.getBoundingClientRect()
    expect(firstRect.top).toBeGreaterThanOrEqual(listRectHome.top - 2)
    expect(firstRect.bottom).toBeLessThanOrEqual(listRectHome.bottom + 2)

    await view.unmount()
  })

  it("updates Columns and List CSS scroll fades with zero React re-renders", async () => {
    let renderCount = 0
    function RenderCounter() {
      renderCount += 1
      return null
    }

    const view = await render(
      <TimePicker
        defaultValue="09:00"
        locale="en-US"
        hourCycle={12}
        minuteStep={5}
      >
        <TimePickerPanel className="w-64">
          <RenderCounter />
          <TimePickerColumns />
          <TimePickerList aria-label="Fade parity list" />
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
    const timeList = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-list"]',
    )!

    // Short AM/PM column has no overflow fade or degenerate mask-image
    expect(periodList.hasAttribute("data-overflow-start")).toBe(false)
    expect(periodList.hasAttribute("data-overflow-end")).toBe(false)
    const periodStyle = getComputedStyle(periodList)
    const periodMask = periodStyle.maskImage || periodStyle.webkitMaskImage
    expect(periodMask === "none" || periodMask === "").toBe(true)

    // Scrolling Columns and List toggles overflow attributes with strictly 0 re-renders
    const rendersBeforeScroll = renderCount

    await scrollElementTo(hourList, 0)
    expect(hourList.hasAttribute("data-overflow-start")).toBe(false)
    expect(hourList.hasAttribute("data-overflow-end")).toBe(true)
    await scrollElementTo(hourList, 60)
    expect(hourList.hasAttribute("data-overflow-start")).toBe(true)

    await scrollElementTo(timeList, 0)
    expect(timeList.hasAttribute("data-overflow-start")).toBe(false)
    expect(timeList.hasAttribute("data-overflow-end")).toBe(true)
    await scrollElementTo(timeList, 180)
    expect(timeList.hasAttribute("data-overflow-start")).toBe(true)

    expect(renderCount).toBe(rendersBeforeScroll)

    await view.unmount()
  })

  it("enforces 48px adapted List rows and --time-picker-list-row-height override in Drawer", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    const view = await render(
      <ResponsiveTimePicker
        responsive={{ base: "drawer" }}
        defaultOpen
        defaultValue="09:00"
        min="09:00"
        max="11:00"
        minuteStep={30}
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>Adapted list</ResponsiveTimePickerTitle>
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerList aria-label="Drawer list" />
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )

    const popup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    expect(
      popup.querySelector('[data-slot="responsive-picker-scroll-body"]'),
    ).not.toBeNull()

    const listEl = popup.querySelector<HTMLElement>(
      '[data-slot="time-picker-list"]',
    )!
    const listItem = popup.querySelector<HTMLElement>(
      '[data-slot="time-picker-list-item"]',
    )!
    expect(listEl.hasAttribute("data-base-ui-swipe-ignore")).toBe(false)
    expect(parsePx(getComputedStyle(listItem).minHeight)).toBeCloseTo(48, 0)
    expect(listItem.getBoundingClientRect().height).toBeGreaterThanOrEqual(48)

    listEl.style.setProperty("--time-picker-list-row-height", "56px")
    await nextFrames(2)
    expect(parsePx(getComputedStyle(listItem).minHeight)).toBeCloseTo(56, 0)
    expect(listItem.getBoundingClientRect().height).toBeGreaterThanOrEqual(56)

    await view.unmount()
  })

  it("keeps 44px adapted TimeRange PickerTabs and focus-before-hidden auto-advance", async () => {
    const onValueChange = vi.fn()
    await page.viewport(390, 844)
    await nextFrames(2)

    const view = await render(
      <ResponsiveTimeRangePicker
        responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
        defaultValue={null}
        min="09:00"
        max="12:00"
        minuteStep={30}
        onValueChange={onValueChange}
      >
        <ResponsiveTimeRangePickerTrigger>
          <ResponsiveTimeRangePickerValue placeholder="Select window" />
        </ResponsiveTimeRangePickerTrigger>
        <ResponsiveTimeRangePickerContent>
          <ResponsiveTimeRangePickerHeader>
            <ResponsiveTimeRangePickerTitle>
              Shift range
            </ResponsiveTimeRangePickerTitle>
          </ResponsiveTimeRangePickerHeader>
          <ResponsiveTimeRangePickerTabs>
            <ResponsiveTimeRangePickerTabsList />
            <ResponsiveTimeRangePickerTabPanel bound="from">
              <ResponsiveTimeRangePickerList aria-label="Start list" />
            </ResponsiveTimeRangePickerTabPanel>
            <ResponsiveTimeRangePickerTabPanel bound="to">
              <ResponsiveTimeRangePickerList aria-label="End list" />
            </ResponsiveTimeRangePickerTabPanel>
          </ResponsiveTimeRangePickerTabs>
          <ResponsiveTimeRangePickerFooter>
            <ResponsiveTimeRangePickerClear className="mr-auto" />
            <ResponsiveTimeRangePickerApply />
          </ResponsiveTimeRangePickerFooter>
        </ResponsiveTimeRangePickerContent>
      </ResponsiveTimeRangePicker>,
    )

    await page.getByRole("button", { name: "Select window" }).click()
    const drawer = await waitForPopupSettled('[data-slot="drawer-popup"]')

    const tabsList = drawer.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tabs-list"]',
    )!
    const fromTab = drawer.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab"][data-bound="from"]',
    )!
    const toTab = drawer.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab"][data-bound="to"]',
    )!
    expect(tabsList.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(fromTab.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(toTab.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    const fromPanel = drawer.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"][data-bound="from"]',
    )!
    const toPanel = drawer.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"][data-bound="to"]',
    )!
    expect(fromPanel.hidden).toBe(false)
    expect(fromPanel.hasAttribute("data-hidden")).toBe(false)
    expect(toPanel.hidden).toBe(false)
    expect(toPanel.hasAttribute("data-hidden")).toBe(true)
    expect(getComputedStyle(toPanel).visibility).toBe("hidden")
    expect(toPanel.inert).toBe(true)

    const fromOption = drawer.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"][data-bound="from"] [data-slot="time-range-picker-list-item"][data-list-value="09:00"]',
    )!
    await userEvent.click(fromOption)
    await nextFrames(3)

    // Focus-before-hidden auto-advance hands focus into "to" panel before "from" turns inert
    expect(fromPanel.hidden).toBe(false)
    expect(fromPanel.hasAttribute("data-hidden")).toBe(true)
    expect(getComputedStyle(fromPanel).visibility).toBe("hidden")
    expect(fromPanel.inert).toBe(true)
    expect(toPanel.hidden).toBe(false)
    expect(toPanel.hasAttribute("data-hidden")).toBe(false)
    expect(toPanel.inert).toBe(false)
    expect(toPanel.contains(document.activeElement)).toBe(true)

    const toOption = drawer.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"][data-bound="to"] [data-slot="time-range-picker-list-item"][data-list-value="09:30"]',
    )!
    await userEvent.click(toOption)
    await nextFrames(2)
    expect(toOption.getAttribute("aria-selected")).toBe("true")

    await page.getByRole("button", { name: "Apply" }).click()
    await waitForPopupClosed()
    expect(onValueChange).toHaveBeenLastCalledWith({
      from: "09:00",
      to: "09:30",
    })

    await view.unmount()
  })

  it("enforces ADR-0014 blur-discard on Now and Preset in WebKit without spurious onInvalidInput", async () => {
    const onInvalidInput = vi.fn()
    const onValueChange = vi.fn()

    const view = await render(
      <main>
        <TimePicker
          defaultValue="09:00"
          onValueChange={onValueChange}
          onInvalidInput={onInvalidInput}
          getNow={() => "11:30"}
          minuteStep={15}
        >
          <TimePickerInput data-testid="wk-input" />
          <TimePickerPanel>
            <TimePickerNow />
            <TimePickerPresets>
              <TimePickerPreset value="14:00">2:00 PM</TimePickerPreset>
            </TimePickerPresets>
          </TimePickerPanel>
        </TimePicker>
      </main>,
    )

    const input = document.querySelector<HTMLInputElement>(
      '[data-testid="wk-input"]',
    )!
    await userEvent.click(input)
    await userEvent.clear(input)
    await userEvent.type(input, "not-a-time")
    await userEvent.click(page.getByRole("button", { name: "Now" }))
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(onValueChange).toHaveBeenLastCalledWith("11:30")

    await userEvent.click(input)
    await userEvent.clear(input)
    await userEvent.type(input, "still-bad")
    await userEvent.click(page.getByRole("button", { name: "2:00 PM" }))
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(onValueChange).toHaveBeenLastCalledWith("14:00")

    await view.unmount()
  })

  it("enforces ADR-0014 blur-discard on TimeRangePicker Now, Preset, and DurationPreset in WebKit", async () => {
    const onInvalidInput = vi.fn()
    const view = await render(
      <main>
        <TimeRangePicker
          defaultValue={{ from: "09:00", to: "10:00" }}
          onInvalidInput={onInvalidInput}
          getNow={() => "11:00"}
          minuteStep={30}
        >
          <TimeRangePickerInput bound="from" data-testid="wk-range-from" />
          <TimeRangePickerPanel>
            <TimeRangePickerNow bound="from" />
            <TimeRangePickerPresets>
              <TimeRangePickerPreset value={{ from: "13:00", to: "14:00" }}>
                13:00-14:00
              </TimeRangePickerPreset>
              <TimeRangePickerDurationPreset durationSeconds={7200}>
                2h
              </TimeRangePickerDurationPreset>
            </TimeRangePickerPresets>
          </TimeRangePickerPanel>
        </TimeRangePicker>
      </main>,
    )

    const input = document.querySelector<HTMLInputElement>(
      '[data-testid="wk-range-from"]',
    )!
    for (const label of ["Now", "13:00-14:00", "2h"]) {
      onInvalidInput.mockClear()
      await userEvent.click(input)
      await userEvent.clear(input)
      await userEvent.type(input, "bad-webkit-range")
      await userEvent.click(page.getByRole("button", { name: label }))
      await nextFrames(2)
      expect(onInvalidInput).not.toHaveBeenCalled()
    }

    await view.unmount()
  })
})
