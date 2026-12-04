import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  ResponsiveDateTimePicker,
  ResponsiveDateTimePickerApply,
  ResponsiveDateTimePickerCalendar,
  ResponsiveDateTimePickerCancel,
  ResponsiveDateTimePickerClear,
  ResponsiveDateTimePickerContent,
  ResponsiveDateTimePickerDescription,
  ResponsiveDateTimePickerFooter,
  ResponsiveDateTimePickerHeader,
  ResponsiveDateTimePickerNow,
  ResponsiveDateTimePickerPreset,
  ResponsiveDateTimePickerPresets,
  ResponsiveDateTimePickerReset,
  ResponsiveDateTimePickerTab,
  ResponsiveDateTimePickerTabPanel,
  ResponsiveDateTimePickerTabs,
  ResponsiveDateTimePickerTabsList,
  ResponsiveDateTimePickerTimeColumns,
  ResponsiveDateTimePickerTimeInput,
  ResponsiveDateTimePickerTimeList,
  ResponsiveDateTimePickerTimeSlots,
  ResponsiveDateTimePickerTitle,
  ResponsiveDateTimePickerTrigger,
  ResponsiveDateTimePickerValue,
  resolveWallDateTime,
} from "@/components/ui/responsive-date-time-picker"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { Separator } from "@/components/ui/separator"
import { ResponsiveDateTimePickerDemo } from "../../../../registry/base/examples/pickers/datetime/responsive-date-time-picker-demo"
import { runAxe } from "../../../setup/axe"
import {
  dispatchTouchTap,
  emulateCoarseTouch,
  emulateFineDesktop,
  emulateSafeAreaInsets,
  expectCenteredVerticalSeparator,
  expectFocusRingUnclipped,
  expectVisuallyChecked,
  nextFrames,
  parsePx,
  resetEmulation,
  waitForNoEndingOverlays,
} from "../../../setup/browser-helpers"

const JULY_15_0930_NY = new Date(
  resolveWallDateTime(
    { year: 2026, month: 7, day: 15, hour: 9, minute: 30, second: 0 },
    { timeZone: "America/New_York" },
  ).epochMs!,
)

async function waitForPopupSettled(
  selector = '[data-slot="drawer-popup"], [data-slot="sheet-content"], [data-slot="popover-content"]',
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
    .poll(() =>
      document.querySelector(
        '[data-slot="drawer-popup"], [data-slot="sheet-content"], [data-slot="popover-content"]',
      ),
    )
    .toBeNull()
  await waitForNoEndingOverlays()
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

describe("ResponsiveDateTimePicker 3-Surface adaptation & Tabs", () => {
  it("adapts across Popover, Sheet, and Drawer preserving host data-slot and axe compliance", async () => {
    await emulateFineDesktop(1280, 800)

    const view = await render(
      <main>
        <ResponsiveDateTimePicker
          responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
          defaultValue={JULY_15_0930_NY}
          timeZone="America/New_York"
          locale="en-US"
          hourCycle={12}
          drawerProps={{ showSwipeHandle: true }}
        >
          <ResponsiveDateTimePickerTrigger>
            <ResponsiveDateTimePickerValue placeholder="Pick date & time" />
          </ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerContent>
            <ResponsiveDateTimePickerHeader>
              <ResponsiveDateTimePickerTitle>
                Schedule meeting
              </ResponsiveDateTimePickerTitle>
              <ResponsiveDateTimePickerDescription>
                Pick a date and time.
              </ResponsiveDateTimePickerDescription>
            </ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTabs layout="auto">
              <ResponsiveDateTimePickerTabsList>
                <ResponsiveDateTimePickerTab value="date" />
                <ResponsiveDateTimePickerTab value="time" />
              </ResponsiveDateTimePickerTabsList>
              <ResponsiveDateTimePickerTabPanel value="date">
                <ResponsiveDateTimePickerCalendar />
              </ResponsiveDateTimePickerTabPanel>
              <ResponsiveDateTimePickerTabPanel value="time">
                <ResponsiveDateTimePickerTimeColumns />
              </ResponsiveDateTimePickerTabPanel>
            </ResponsiveDateTimePickerTabs>
            <ResponsiveDateTimePickerFooter visibility="always">
              <ResponsiveDateTimePickerClear className="mr-auto" />
              <ResponsiveDateTimePickerCancel />
              <ResponsiveDateTimePickerApply />
            </ResponsiveDateTimePickerFooter>
          </ResponsiveDateTimePickerContent>
        </ResponsiveDateTimePicker>
      </main>,
    )

    // Desktop (lg): Popover Native Surface with side-by-side layout and null TabsList
    const trigger = document.querySelector<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )!
    await userEvent.click(trigger)
    const popoverPopup = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    expect(popoverPopup.getAttribute("data-surface")).toBe("popover")
    expect(popoverPopup.getAttribute("data-date-time-picker-part")).toBe(
      "content",
    )
    expect(popoverPopup.getAttribute("data-slot")).toBe("popover-content")
    expect(
      popoverPopup
        .querySelector('[data-slot="date-time-picker-tabs"]')
        ?.getAttribute("data-layout"),
    ).toBe("side-by-side")
    expect(popoverPopup.querySelector('[role="tablist"]')).toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    // Tablet (sm): right Sheet with tabs layout
    await page.viewport(700, 800)
    const sheetPopup = await waitForPopupSettled('[data-slot="sheet-content"]')
    expect(sheetPopup.getAttribute("data-surface")).toBe("sheet")
    expect(sheetPopup.getAttribute("data-edge")).toBe("right")
    expect(sheetPopup.getAttribute("data-date-time-picker-part")).toBe(
      "content",
    )
    expect(sheetPopup.getAttribute("data-slot")).toBe("sheet-content")
    expect(
      sheetPopup
        .querySelector('[data-slot="date-time-picker-tabs"]')
        ?.getAttribute("data-layout"),
    ).toBe("tabs")
    expect(sheetPopup.querySelector('[role="tablist"]')).not.toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    // Phone (base): bottom Drawer preserving host data-slot="drawer-popup"
    await page.viewport(390, 844)
    const drawerPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    expect(drawerPopup.getAttribute("data-surface")).toBe("drawer")
    expect(drawerPopup.getAttribute("data-edge")).toBe("bottom")
    expect(drawerPopup.getAttribute("data-date-time-picker-part")).toBe(
      "content",
    )
    expect(drawerPopup.getAttribute("data-slot")).toBe("drawer-popup")
    expect(
      drawerPopup.querySelector('[data-slot="drawer-swipe-handle"]'),
    ).not.toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await view.unmount()
  })

  it("maintains pure-CSS 0 px tab-bar stability across defaultActiveTab=time, showWeekNumber, and custom classNames", async () => {
    await emulateCoarseTouch(390, 844)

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

  it("achieves zero double vertical scroll at 375x548 and landscape with --time-picker-rows: 3 and 44px cells", async () => {
    await emulateCoarseTouch(375, 548)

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

    // Date tab at 375x548: zero nested vertical scroll & >= 44px adapted Calendar cells
    expect(hasNestedVerticalScrollers(popup)).toBe(false)
    const dayButton = popup.querySelector<HTMLElement>(
      '[data-slot="calendar"] button[data-selected-single="true"]',
    )!
    expect(dayButton.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    // Switch to Time tab at 375x548: --time-picker-rows resolves to 3 & zero double vertical scroll
    const timeTab = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab"][data-tab-value="time"]',
    )!
    await userEvent.click(timeTab)
    await nextFrames(3)

    const columnsEl = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-time-columns"]',
    )!
    expect(
      getComputedStyle(columnsEl).getPropertyValue("--time-picker-rows").trim(),
    ).toBe("3")
    expect(hasNestedVerticalScrollers(popup)).toBe(false)

    // Landscape 667x375: still --time-picker-rows: 3 & zero double vertical scroll
    await emulateCoarseTouch(667, 375)
    await nextFrames(4)
    expect(
      getComputedStyle(columnsEl).getPropertyValue("--time-picker-rows").trim(),
    ).toBe("3")
    expect(hasNestedVerticalScrollers(popup)).toBe(false)

    // Tall mobile 390x844: --time-picker-rows returns to 5
    await emulateCoarseTouch(390, 844)
    await nextFrames(4)
    expect(
      getComputedStyle(columnsEl).getPropertyValue("--time-picker-rows").trim(),
    ).toBe("5")

    await view.unmount()
  })

  it("preserves activeTab, visible month, and Staged Draft across live Drawer -> Sheet -> Popover -> Drawer swaps", async () => {
    const onValueChange = vi.fn()
    await emulateFineDesktop(390, 844)

    function LiveSwapHarness() {
      const [val, setVal] = useState<Date | undefined>(JULY_15_0930_NY)
      return (
        <ResponsiveDateTimePicker
          responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
          value={val}
          onValueChange={(next) => {
            setVal(next)
            onValueChange(next)
          }}
          timeZone="America/New_York"
          locale="en-US"
          hourCycle={24}
          minuteStep={15}
        >
          <ResponsiveDateTimePickerTrigger>
            <ResponsiveDateTimePickerValue placeholder="Pick" />
          </ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerContent>
            <ResponsiveDateTimePickerHeader>
              <ResponsiveDateTimePickerTitle>
                Live swap continuity
              </ResponsiveDateTimePickerTitle>
            </ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTabs layout="auto">
              <ResponsiveDateTimePickerTabsList>
                <ResponsiveDateTimePickerTab value="date" />
                <ResponsiveDateTimePickerTab value="time" />
              </ResponsiveDateTimePickerTabsList>
              <ResponsiveDateTimePickerTabPanel value="date">
                <ResponsiveDateTimePickerCalendar />
              </ResponsiveDateTimePickerTabPanel>
              <ResponsiveDateTimePickerTabPanel value="time">
                <ResponsiveDateTimePickerTimeColumns />
              </ResponsiveDateTimePickerTabPanel>
            </ResponsiveDateTimePickerTabs>
            <ResponsiveDateTimePickerFooter />
          </ResponsiveDateTimePickerContent>
        </ResponsiveDateTimePicker>
      )
    }

    const view = await render(<LiveSwapHarness />)

    // Open on Drawer (390x844)
    await userEvent.click(
      document.querySelector<HTMLElement>(
        '[data-date-time-picker-part="trigger"]',
      )!,
    )
    const drawerPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')

    // Navigate calendar to August 2026
    const nextMonthBtn = drawerPopup.querySelector<HTMLElement>(
      'button[aria-label*="Next Month" i]',
    )!
    await userEvent.click(nextMonthBtn)
    await expect
      .poll(() => drawerPopup.textContent?.includes("August 2026"))
      .toBe(true)

    // Pick August 20 -> auto-advances to Time tab and creates a Staged Draft
    const aug20Btn = Array.from(
      drawerPopup.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button',
      ),
    ).find((btn) => btn.textContent?.trim() === "20" && !btn.disabled)!
    await userEvent.click(aug20Btn)
    await nextFrames(3)

    // Pick hour 14 on Time tab (still staged, uncommitted!)
    const hour14 = drawerPopup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-time-column-list"][data-column="hour"] [data-option-key="14"]',
    )!
    await userEvent.click(hour14)
    expect(onValueChange).not.toHaveBeenCalled()

    // Live swap: Drawer -> Sheet (700x800)
    await page.viewport(700, 800)
    const sheetPopup = await waitForPopupSettled('[data-slot="sheet-content"]')
    const sheetTimeTab = sheetPopup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab"][data-tab-value="time"]',
    )!
    expect(sheetTimeTab.getAttribute("aria-selected")).toBe("true")
    expect(sheetPopup.textContent).toContain("August 2026")
    expect(
      sheetPopup
        .querySelector<HTMLElement>(
          '[data-slot="date-time-picker-time-column-list"][data-column="hour"] [data-option-key="14"]',
        )
        ?.getAttribute("aria-selected"),
    ).toBe("true")
    expect(onValueChange).not.toHaveBeenCalled()

    // Live swap: Sheet -> Popover (1280x800) — dirty Staged Draft stays latched!
    await page.viewport(1280, 800)
    const popoverPopup = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    expect(popoverPopup.textContent).toContain("August 2026")
    expect(
      popoverPopup.querySelector('[data-slot="selection-commit-apply"]'),
    ).not.toBeNull()
    expect(onValueChange).not.toHaveBeenCalled()

    // Live swap back: Popover -> Drawer (390x844) — activeTab is still "time"!
    await page.viewport(390, 844)
    const drawerAgain = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const drawerTimeTab = drawerAgain.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab"][data-tab-value="time"]',
    )!
    expect(drawerTimeTab.getAttribute("aria-selected")).toBe("true")

    // Commit staged draft via Apply
    const applyBtn = drawerAgain.querySelector<HTMLElement>(
      '[data-slot="selection-commit-apply"]',
    )!
    await userEvent.click(applyBtn)
    await waitForPopupClosed()

    expect(onValueChange).toHaveBeenCalledTimes(1)
    const committed = onValueChange.mock.calls[0]?.[0] as Date
    expect(committed.getTime()).toBe(
      resolveWallDateTime(
        { year: 2026, month: 8, day: 20, hour: 14, minute: 30, second: 0 },
        { timeZone: "America/New_York" },
      ).epochMs,
    )

    await view.unmount()
  })
})

describe("ResponsiveDateTimePicker Selection Commit, focus handoff & mobile ergonomics", () => {
  it("enforces STAGED_ADAPTED_COMMIT_DEFAULTS and emits warnDevOnce when staged without Apply outside dismissPolicy=commit", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await emulateFineDesktop(390, 844)

    // 1. Staged Drawer with dismissPolicy="commit" and no Apply -> zero warning
    const commitDismissView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer" }}
        dismissPolicy="commit"
        defaultOpen
        defaultValue={JULY_15_0930_NY}
        timeZone="America/New_York"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Commit on dismiss
            </ResponsiveDateTimePickerTitle>
          </ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerCalendar />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )
    await waitForPopupSettled('[data-slot="drawer-popup"]')
    expect(warnSpy).not.toHaveBeenCalled()
    await commitDismissView.unmount()
    await waitForNoEndingOverlays()

    // 2. Staged Drawer with default dismissPolicy="discard" and NO Apply -> emits warnDevOnce
    const missingApplyView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer" }}
        defaultOpen
        defaultValue={JULY_15_0930_NY}
        timeZone="America/New_York"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Missing apply
            </ResponsiveDateTimePickerTitle>
          </ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerCalendar />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )
    await waitForPopupSettled('[data-slot="drawer-popup"]')
    expect(
      warnSpy.mock.calls.some((args) =>
        String(args[0]).includes("ResponsiveDateTimePickerApply"),
      ),
    ).toBe(true)
    await missingApplyView.unmount()
    await waitForNoEndingOverlays()

    // 3. Staged Sheet with dismissPolicy="discard" discards dirty draft on Escape
    const onSheetChange = vi.fn()
    await emulateFineDesktop(700, 800)
    const sheetView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
        defaultValue={JULY_15_0930_NY}
        onValueChange={onSheetChange}
        timeZone="America/New_York"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Discard staged draft
            </ResponsiveDateTimePickerTitle>
          </ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerTabs layout="auto">
            <ResponsiveDateTimePickerTabsList>
              <ResponsiveDateTimePickerTab value="date" />
              <ResponsiveDateTimePickerTab value="time" />
            </ResponsiveDateTimePickerTabsList>
            <ResponsiveDateTimePickerTabPanel value="date">
              <ResponsiveDateTimePickerCalendar />
            </ResponsiveDateTimePickerTabPanel>
            <ResponsiveDateTimePickerTabPanel value="time">
              <ResponsiveDateTimePickerTimeColumns />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerFooter />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )
    await userEvent.click(
      document.querySelector<HTMLElement>(
        '[data-date-time-picker-part="trigger"]',
      )!,
    )
    const sheetPopup = await waitForPopupSettled('[data-slot="sheet-content"]')
    const day18 = Array.from(
      sheetPopup.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button',
      ),
    ).find((b) => b.textContent?.trim() === "18" && !b.disabled)!
    await userEvent.click(day18)
    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    expect(onSheetChange).not.toHaveBeenCalled()
    await sheetView.unmount()
  })

  it("performs focus-safe Date -> Time auto-advance: moves keyboard focus before inert and avoids TimeInput under coarse touch", async () => {
    // 1. Keyboard auto-advance: focus moves cleanly into TimeInput without ever dropping to document.body
    await emulateFineDesktop(390, 844)
    const kbView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer" }}
        defaultOpen
        defaultValue={JULY_15_0930_NY}
        timeZone="America/New_York"
        locale="en-US"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Keyboard auto-advance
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
              <div className="px-3 pt-2">
                <ResponsiveDateTimePickerTimeInput />
              </div>
              <ResponsiveDateTimePickerTimeColumns />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerFooter />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    const kbPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const datePanel = kbPopup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab-panel"][data-tab-value="date"]',
    )!

    // Observe inert engagement on Date panel: activeElement must already be outside datePanel
    let activeInsideDateWhenInert = false
    const observer = new MutationObserver(() => {
      if (
        datePanel.hasAttribute("inert") &&
        document.activeElement instanceof Node &&
        datePanel.contains(document.activeElement)
      ) {
        activeInsideDateWhenInert = true
      }
    })
    observer.observe(datePanel, {
      attributes: true,
      attributeFilter: ["inert"],
    })

    const day16 = Array.from(
      kbPopup.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button',
      ),
    ).find((b) => b.textContent?.trim() === "16" && !b.disabled)!
    day16.focus()
    await userEvent.keyboard("{Enter}")
    await nextFrames(3)
    observer.disconnect()

    expect(activeInsideDateWhenInert).toBe(false)
    expect(datePanel.hasAttribute("inert")).toBe(true)
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement?.tagName).toBe("INPUT")
    await kbView.unmount()
    await waitForNoEndingOverlays()

    // 2. Coarse / touch auto-advance: honors useTouchSafeInitialFocus (NEVER focuses <input>)
    const hasCdp = await emulateCoarseTouch(390, 844)
    const touchView = await render(
      <ResponsiveProvider inputCapability="coarse">
        <ResponsiveDateTimePicker
          responsive={{ base: "drawer" }}
          defaultOpen
          defaultValue={JULY_15_0930_NY}
          timeZone="America/New_York"
          locale="en-US"
        >
          <ResponsiveDateTimePickerTrigger>
            <ResponsiveDateTimePickerValue />
          </ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerContent>
            <ResponsiveDateTimePickerHeader>
              <ResponsiveDateTimePickerTitle>
                Touch auto-advance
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
                <div className="px-3 pt-2">
                  <ResponsiveDateTimePickerTimeInput />
                </div>
                <ResponsiveDateTimePickerTimeColumns />
              </ResponsiveDateTimePickerTabPanel>
            </ResponsiveDateTimePickerTabs>
            <ResponsiveDateTimePickerFooter />
          </ResponsiveDateTimePickerContent>
        </ResponsiveDateTimePicker>
      </ResponsiveProvider>,
    )

    const touchPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const touchDay17 = Array.from(
      touchPopup.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button',
      ),
    ).find((b) => b.textContent?.trim() === "17" && !b.disabled)!

    if (hasCdp) {
      await dispatchTouchTap(touchDay17, { enableTouch: true, settleFrames: 4 })
    } else {
      await userEvent.click(touchDay17)
      await nextFrames(3)
    }

    const touchTimeTab = touchPopup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab"][data-tab-value="time"]',
    )!
    expect(touchTimeTab.getAttribute("aria-selected")).toBe("true")
    expect(document.activeElement?.tagName).not.toBe("INPUT")
    expect(
      document.activeElement === touchPopup ||
        touchPopup.contains(document.activeElement),
    ).toBe(true)

    await touchView.unmount()
  })

  it("enforces coarse touch ergonomics (16px input, 44px/48px hit areas) and safe-area plus --drawer-keyboard-inset clearance", async () => {
    const hasCdp = await emulateCoarseTouch(390, 844)
    if (hasCdp) {
      await emulateSafeAreaInsets({ bottom: 34 })
    }

    const view = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer" }}
        defaultOpen
        defaultActiveTab="time"
        defaultValue={JULY_15_0930_NY}
        timeZone="America/New_York"
        locale="en-US"
        minuteStep={30}
        drawerProps={{ showSwipeHandle: true }}
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Touch targets &amp; insets
            </ResponsiveDateTimePickerTitle>
          </ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerPresets aria-label="Touch ergonomics presets">
            <ResponsiveDateTimePickerPreset value={JULY_15_0930_NY}>
              Jul 15 · 9:30 AM
            </ResponsiveDateTimePickerPreset>
          </ResponsiveDateTimePickerPresets>
          <ResponsiveDateTimePickerTabs layout="tabs">
            <ResponsiveDateTimePickerTabsList>
              <ResponsiveDateTimePickerTab value="date" />
              <ResponsiveDateTimePickerTab value="time" />
            </ResponsiveDateTimePickerTabsList>
            <ResponsiveDateTimePickerTabPanel value="date">
              <ResponsiveDateTimePickerCalendar />
            </ResponsiveDateTimePickerTabPanel>
            <ResponsiveDateTimePickerTabPanel value="time">
              <div className="px-3 pt-2">
                <ResponsiveDateTimePickerTimeInput />
              </div>
              <ResponsiveDateTimePickerTimeList />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerFooter>
            <ResponsiveDateTimePickerNow className="mr-auto" />
            <ResponsiveDateTimePickerReset />
            <ResponsiveDateTimePickerApply />
          </ResponsiveDateTimePickerFooter>
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    const popup = await waitForPopupSettled('[data-slot="drawer-popup"]')

    // 44px tabs, presets, now, apply; 48px TimeList rows; 16px TimeInput font-size
    const tabBtn = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab"]',
    )!
    expect(tabBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    const presetBtn = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-preset"]',
    )!
    expect(presetBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    const nowBtn = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-now"]',
    )!
    expect(nowBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    const applyBtn = popup.querySelector<HTMLElement>(
      '[data-slot="selection-commit-apply"]',
    )!
    expect(applyBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    const listRow = popup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-time-list-item"]',
    )!
    expect(listRow.getBoundingClientRect().height).toBeGreaterThanOrEqual(48)

    const timeInput = popup.querySelector<HTMLInputElement>(
      '[data-slot="date-time-picker-time-input"] input',
    )!
    if (hasCdp) {
      expect(
        parsePx(getComputedStyle(timeInput).fontSize),
      ).toBeGreaterThanOrEqual(16)
    }

    // Safe area & --drawer-keyboard-inset owned cleanly by ResponsivePickerFrame
    const frame = popup.querySelector<HTMLElement>(
      '[data-slot="responsive-picker-frame"]',
    )!
    if (hasCdp) {
      expect(
        parsePx(getComputedStyle(frame).paddingBottom),
      ).toBeGreaterThanOrEqual(34)
    }
    popup.style.setProperty("--drawer-keyboard-inset", "240px")
    await nextFrames(2)
    expect(
      parsePx(getComputedStyle(frame).paddingBottom),
    ).toBeGreaterThanOrEqual(240)
    popup.style.removeProperty("--drawer-keyboard-inset")

    // Adapted Slots also >= 44px
    await view.unmount()
    await waitForNoEndingOverlays()

    const slotsView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer" }}
        defaultOpen
        defaultActiveTab="time"
        defaultValue={JULY_15_0930_NY}
        timeZone="America/New_York"
        minTime="09:00"
        maxTime="11:00"
        minuteStep={30}
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Coarse slots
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
              <ResponsiveDateTimePickerTimeSlots className="grid-cols-2" />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerFooter />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )
    const slotsPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const slotBtn = slotsPopup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-time-slot"]',
    )!
    expect(slotBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    await slotsView.unmount()
  })

  it("verifies shared computed-CSS helpers and runs ResponsiveDateTimePickerDemo with DST toggle and zero axe violations", async () => {
    await emulateFineDesktop(1280, 900)

    // 1. Shared computed-CSS helpers on Popover side-by-side layout
    const cssView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "popover" }}
        defaultOpen
        defaultValue={JULY_15_0930_NY}
        timeZone="America/New_York"
        locale="en-US"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Computed CSS checks
            </ResponsiveDateTimePickerTitle>
          </ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerTabs layout="side-by-side">
            <ResponsiveDateTimePickerTabPanel value="date">
              <ResponsiveDateTimePickerCalendar />
            </ResponsiveDateTimePickerTabPanel>
            <ResponsiveDateTimePickerTabPanel value="time">
              <div className="flex items-stretch gap-2 p-2">
                <Separator
                  orientation="vertical"
                  className="h-6 data-vertical:self-center"
                />
                <ResponsiveDateTimePickerTimeColumns />
              </div>
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    const cssPopup = await waitForPopupSettled('[data-slot="popover-content"]')
    const selectedDay = cssPopup.querySelector<HTMLElement>(
      '[data-slot="calendar"] button[data-selected-single="true"]',
    )!
    expectVisuallyChecked(selectedDay, true)

    const selectedHour = cssPopup.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-time-column-list"][data-column="hour"] [role="option"][aria-selected="true"]',
    )!
    expectVisuallyChecked(selectedHour, true)
    selectedHour.focus()
    expectFocusRingUnclipped(selectedHour)

    const separator = cssPopup.querySelector<HTMLElement>(
      '[data-slot="separator"]',
    )!
    expectCenteredVerticalSeparator(separator)

    await cssView.unmount()
    await waitForNoEndingOverlays()

    // 2. Full ResponsiveDateTimePickerDemo interactive smoke + DST earlier/later toggle + axe
    const demoView = await render(
      <main className="p-6">
        <ResponsiveDateTimePickerDemo />
      </main>,
    )

    expect((await runAxe(document.body)).violations).toEqual([])
    expect(document.body.textContent).toContain("2026-11-01T05:30:00.000Z")

    const dstTrigger = document.querySelectorAll<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )[0]!
    await userEvent.click(dstTrigger)
    const dstPopover = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    expect((await runAxe(document.body)).violations).toEqual([])

    const laterBtn = Array.from(
      dstPopover.querySelectorAll<HTMLButtonElement>("button"),
    ).find((b) => b.textContent?.includes("Later (EST)"))!
    await userEvent.click(laterBtn)

    await expect
      .poll(() =>
        document.body.textContent?.includes("2026-11-01T06:30:00.000Z"),
      )
      .toBe(true)

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await demoView.unmount()
  })
})
