import { Profiler, useState } from "react"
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
} from "@/components/ui/responsive-date-time-picker"
import { resolveWallDateTime } from "@shadcn-extended/time/dst"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { Separator } from "@/components/ui/separator"
import { ResponsiveDateTimePickerDemo } from "../../../../registry/shadcn/examples/pickers/datetime/responsive-date-time-picker-demo"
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

  it("QA-D1: syncs displayed Calendar month when controlled value jumps externally without overriding manual month navigation", async () => {
    await emulateFineDesktop(1280, 900)

    const nov1 = new Date(
      resolveWallDateTime(
        { year: 2026, month: 11, day: 1, hour: 10, minute: 0, second: 0 },
        { timeZone: "America/New_York" },
      ).epochMs!,
    )
    const mar8 = new Date(
      resolveWallDateTime(
        { year: 2026, month: 3, day: 8, hour: 10, minute: 0, second: 0 },
        { timeZone: "America/New_York" },
      ).epochMs!,
    )

    function ControlledMonthHarness() {
      const [val, setVal] = useState<Date | undefined>(nov1)
      const [tick, setTick] = useState(0)
      return (
        <div>
          <button type="button" onClick={() => setVal(mar8)}>
            Jump to March
          </button>
          <button type="button" onClick={() => setTick((t) => t + 1)}>
            Rerender ({tick})
          </button>
          <ResponsiveDateTimePicker
            responsive={{ base: "popover" }}
            value={val}
            onValueChange={setVal}
            open
            timeZone="America/New_York"
            locale="en-US"
          >
            <ResponsiveDateTimePickerTrigger>
              <ResponsiveDateTimePickerValue />
            </ResponsiveDateTimePickerTrigger>
            <ResponsiveDateTimePickerContent>
              <ResponsiveDateTimePickerTabs layout="side-by-side">
                <ResponsiveDateTimePickerTabPanel value="date">
                  <ResponsiveDateTimePickerCalendar />
                </ResponsiveDateTimePickerTabPanel>
                <ResponsiveDateTimePickerTabPanel value="time">
                  <ResponsiveDateTimePickerTimeColumns />
                </ResponsiveDateTimePickerTabPanel>
              </ResponsiveDateTimePickerTabs>
            </ResponsiveDateTimePickerContent>
          </ResponsiveDateTimePicker>
        </div>
      )
    }

    const view = await render(<ControlledMonthHarness />)
    const popup = await waitForPopupSettled('[data-slot="popover-content"]')
    expect(popup.textContent).toContain("November 2026")

    // External controlled value jump updates displayed month to March 2026
    await userEvent.click(
      Array.from(document.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Jump to March"),
      )!,
    )
    await expect
      .poll(() => popup.textContent?.includes("March 2026"))
      .toBe(true)

    // Manual month navigation (Next Month -> April 2026) survives unrelated parent re-renders
    const nextMonthBtn = popup.querySelector<HTMLButtonElement>(
      'button[aria-label*="Next Month"]',
    )!
    await userEvent.click(nextMonthBtn)
    await expect
      .poll(() => popup.textContent?.includes("April 2026"))
      .toBe(true)

    await userEvent.click(
      Array.from(document.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Rerender"),
      )!,
    )
    await nextFrames(2)
    expect(popup.textContent).toContain("April 2026")

    await view.unmount()
  })

  it("QA-J6: places initial focus on the selected calendar day rather than the previous-month nav button", async () => {
    await emulateFineDesktop(1280, 900)

    const view = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "popover" }}
        defaultValue={JULY_15_0930_NY}
        timeZone="America/New_York"
        locale="en-US"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerTabs layout="side-by-side">
            <ResponsiveDateTimePickerTabPanel value="date">
              <ResponsiveDateTimePickerCalendar />
            </ResponsiveDateTimePickerTabPanel>
            <ResponsiveDateTimePickerTabPanel value="time">
              <ResponsiveDateTimePickerTimeColumns />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    const trigger = document.querySelector<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )!
    trigger.focus()
    await userEvent.keyboard("{Enter}")

    const popup = await waitForPopupSettled('[data-slot="popover-content"]')
    const selectedDay = popup.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] button[data-selected-single="true"]',
    )!
    await expect.poll(() => document.activeElement).toBe(selectedDay)

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await view.unmount()
  })

  it("QA-J10: keeps desktop Popover height steady across 5- vs 6-week months and zero horizontal overflow on 320px Drawer", async () => {
    // 1. Desktop Popover: June 2026 (5 weeks) -> August 2026 (6 weeks) must have 0px height jump
    await emulateFineDesktop(1280, 900)
    const june15 = new Date(
      resolveWallDateTime(
        { year: 2026, month: 6, day: 15, hour: 10, minute: 0, second: 0 },
        { timeZone: "America/New_York" },
      ).epochMs!,
    )

    const desktopView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "popover" }}
        defaultValue={june15}
        defaultOpen
        timeZone="America/New_York"
        locale="en-US"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerTabs layout="side-by-side">
            <ResponsiveDateTimePickerTabPanel value="date">
              <ResponsiveDateTimePickerCalendar />
            </ResponsiveDateTimePickerTabPanel>
            <ResponsiveDateTimePickerTabPanel value="time">
              <ResponsiveDateTimePickerTimeColumns />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    const popover = await waitForPopupSettled('[data-slot="popover-content"]')
    const calEl = popover.querySelector<HTMLElement>('[data-slot="calendar"]')!
    const juneHeight = Math.round(calEl.getBoundingClientRect().height)

    const nextBtn = popover.querySelector<HTMLButtonElement>(
      'button[aria-label*="Next Month"]',
    )!
    await userEvent.click(nextBtn) // July 2026
    await userEvent.click(nextBtn) // August 2026 (6 weeks)
    await expect
      .poll(() => popover.textContent?.includes("August 2026"))
      .toBe(true)

    const augHeight = Math.round(calEl.getBoundingClientRect().height)
    expect(augHeight).toBe(juneHeight)

    await desktopView.unmount()
    await waitForNoEndingOverlays()

    // 2. Narrow 320px Mobile Drawer: 0px horizontal overflow + >= 44px day button height
    await emulateCoarseTouch(320, 640)
    const mobileView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={june15}
        defaultOpen
        timeZone="America/New_York"
        locale="en-US"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Narrow drawer check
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

    const drawer = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const drawerCal = drawer.querySelector<HTMLElement>(
      '[data-slot="calendar"]',
    )!
    expect(drawerCal.scrollWidth).toBeLessThanOrEqual(drawerCal.clientWidth)
    const dayBtn = drawerCal.querySelector<HTMLElement>("button[data-day]")!
    expect(dayBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    await mobileView.unmount()
  })

  it("QA-R4: clicking a minute option on the same date causes 0 Calendar re-renders", async () => {
    await emulateFineDesktop(1280, 900)
    const onCalendarRender = vi.fn()

    const view = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "popover" }}
        commitMode="staged"
        defaultValue={JULY_15_0930_NY}
        defaultOpen
        timeZone="America/New_York"
        locale="en-US"
        minuteStep={15}
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerTabs layout="side-by-side">
            <ResponsiveDateTimePickerTabPanel value="date">
              <Profiler id="datetime-calendar" onRender={onCalendarRender}>
                <ResponsiveDateTimePickerCalendar />
              </Profiler>
            </ResponsiveDateTimePickerTabPanel>
            <ResponsiveDateTimePickerTabPanel value="time">
              <ResponsiveDateTimePickerTimeColumns />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerFooter />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    const popup = await waitForPopupSettled('[data-slot="popover-content"]')

    // Move focus out of Calendar first so DayPicker's own blur state transition
    // isn't conflated with time-selection re-renders.
    const minute45 = popup.querySelector<HTMLElement>(
      '[data-column="minute"] [data-option-key="45"]',
    )!
    await userEvent.click(minute45)
    await expect.poll(() => minute45.getAttribute("aria-selected")).toBe("true")

    onCalendarRender.mockClear()

    const minute15 = popup.querySelector<HTMLElement>(
      '[data-column="minute"] [data-option-key="15"]',
    )!
    await userEvent.click(minute15)
    await expect.poll(() => minute15.getAttribute("aria-selected")).toBe("true")

    expect(onCalendarRender).toHaveBeenCalledTimes(0)

    await view.unmount()
  })

  it("QA-D4 & QA-D5: preserves 44px TabsList on 568x320 Drawer and prevents side-by-side 375px overlap", async () => {
    // 1. Short landscape 568x320 Drawer: TabsList >= 44px & TimeColumns uncrushed (>= 100px)
    await emulateCoarseTouch(568, 320)
    const landscapeView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
        defaultValue={JULY_15_0930_NY}
        defaultOpen
        defaultActiveTab="time"
        timeZone="America/New_York"
        locale="en-US"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Landscape check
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

    const landscapeDrawer = await waitForPopupSettled(
      '[data-slot="drawer-popup"]',
    )
    const tabsList = landscapeDrawer.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tabs-list"]',
    )!
    const tabsListRect = tabsList.getBoundingClientRect()
    expect(tabsListRect.height).toBeGreaterThanOrEqual(44)
    for (const tab of landscapeDrawer.querySelectorAll<HTMLElement>(
      '[data-slot="date-time-picker-tab"]',
    )) {
      const tabRect = tab.getBoundingClientRect()
      expect(tabRect.height).toBeGreaterThanOrEqual(44)
      const topInset = tabRect.top - tabsListRect.top
      const bottomInset = tabsListRect.bottom - tabRect.bottom
      expect(topInset).toBeGreaterThanOrEqual(2)
      expect(bottomInset).toBeGreaterThanOrEqual(2)
      expect(Math.abs(topInset - bottomInset)).toBeLessThanOrEqual(1)
    }
    const timeCols = landscapeDrawer.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-time-columns"]',
    )!
    expect(timeCols.getBoundingClientRect().height).toBeGreaterThanOrEqual(100)

    await landscapeView.unmount()
    await waitForNoEndingOverlays()

    // 1b. Desktop fine-pointer Popover with explicit layout="tabs": compact stock h-8 track with symmetric framing
    await emulateFineDesktop(1280, 900)
    const popoverTabsView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={JULY_15_0930_NY}
        defaultOpen
        timeZone="America/New_York"
        locale="en-US"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerTabs layout="tabs">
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
    const popoverTabsPopup = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    const popListRect = popoverTabsPopup
      .querySelector<HTMLElement>('[data-slot="date-time-picker-tabs-list"]')!
      .getBoundingClientRect()
    expect(popListRect.height).toBeLessThanOrEqual(34)
    for (const tab of popoverTabsPopup.querySelectorAll<HTMLElement>(
      '[data-slot="date-time-picker-tab"]',
    )) {
      const tabRect = tab.getBoundingClientRect()
      const topInset = tabRect.top - popListRect.top
      const bottomInset = popListRect.bottom - tabRect.bottom
      expect(topInset).toBeGreaterThanOrEqual(2)
      expect(bottomInset).toBeGreaterThanOrEqual(2)
      expect(Math.abs(topInset - bottomInset)).toBeLessThanOrEqual(1)
    }
    await popoverTabsView.unmount()
    await waitForNoEndingOverlays()

    // 2. Narrow 375x548 Drawer with layout="side-by-side": zero Calendar/TimeColumns overlap & Footer on-screen
    await emulateCoarseTouch(375, 548)
    const sideBySideView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={JULY_15_0930_NY}
        defaultOpen
        timeZone="America/New_York"
        locale="en-US"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Side-by-side drawer
            </ResponsiveDateTimePickerTitle>
          </ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerTabs layout="side-by-side">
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

    const sideDrawer = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const calRect = sideDrawer
      .querySelector<HTMLElement>('[data-slot="calendar"]')!
      .getBoundingClientRect()
    const colsRect = sideDrawer
      .querySelector<HTMLElement>(
        '[data-slot="date-time-picker-time-columns"]',
      )!
      .getBoundingClientRect()
    expect(colsRect.left).toBeGreaterThanOrEqual(calRect.right - 1)

    const footerRect = sideDrawer
      .querySelector<HTMLElement>('[data-picker-zone="footer"]')!
      .getBoundingClientRect()
    expect(footerRect.bottom).toBeLessThanOrEqual(549)

    await sideBySideView.unmount()
  })

  it("keeps 0x0 px Popover layout=tabs stability and 375x548 Drawer height lock", async () => {
    // 1. Desktop Popover layout="tabs" without and with showWeekNumber -> <= 1 px shift
    await emulateFineDesktop(1280, 900)
    for (const showWeekNumber of [false, true]) {
      const popView = await render(
        <main className="p-16">
          <ResponsiveDateTimePicker
            responsive={{ base: "drawer", lg: "popover" }}
            defaultValue={JULY_15_0930_NY}
            defaultOpen
            timeZone="America/New_York"
            locale="en-US"
          >
            <ResponsiveDateTimePickerTrigger>
              <ResponsiveDateTimePickerValue />
            </ResponsiveDateTimePickerTrigger>
            <ResponsiveDateTimePickerContent>
              <ResponsiveDateTimePickerTabs layout="tabs">
                <ResponsiveDateTimePickerTabsList>
                  <ResponsiveDateTimePickerTab value="date" />
                  <ResponsiveDateTimePickerTab value="time" />
                </ResponsiveDateTimePickerTabsList>
                <ResponsiveDateTimePickerTabPanel value="date">
                  <ResponsiveDateTimePickerCalendar
                    showWeekNumber={showWeekNumber}
                  />
                </ResponsiveDateTimePickerTabPanel>
                <ResponsiveDateTimePickerTabPanel value="time">
                  <ResponsiveDateTimePickerTimeColumns />
                </ResponsiveDateTimePickerTabPanel>
              </ResponsiveDateTimePickerTabs>
              <ResponsiveDateTimePickerFooter />
            </ResponsiveDateTimePickerContent>
          </ResponsiveDateTimePicker>
        </main>,
      )

      const popup = await waitForPopupSettled('[data-slot="popover-content"]')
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

      // Both panels stay in-flow with hidden=false on desktop Popover
      expect(datePanel.hasAttribute("hidden")).toBe(false)
      expect(timePanel.hasAttribute("hidden")).toBe(false)
      expect(timePanel.hasAttribute("data-hidden")).toBe(true)
      expect(timePanel.hasAttribute("inert")).toBe(true)
      expect(timePanel.tabIndex).toBe(-1)
      expect(getComputedStyle(timePanel).visibility).toBe("hidden")
      expect(getComputedStyle(timePanel).pointerEvents).toBe("none")
      expect(getComputedStyle(timePanel).position).not.toBe("absolute")

      const beforePopup = popup.getBoundingClientRect()
      const beforeTabs = popup
        .querySelector<HTMLElement>('[data-slot="date-time-picker-tabs-list"]')!
        .getBoundingClientRect()

      await userEvent.click(timeTab)
      await nextFrames(3)

      expect(timePanel.hasAttribute("data-hidden")).toBe(false)
      expect(timePanel.hasAttribute("inert")).toBe(false)
      expect(datePanel.hasAttribute("data-hidden")).toBe(true)
      expect(datePanel.hasAttribute("inert")).toBe(true)

      const afterTimePopup = popup.getBoundingClientRect()
      const afterTimeTabs = popup
        .querySelector<HTMLElement>('[data-slot="date-time-picker-tabs-list"]')!
        .getBoundingClientRect()

      expect(
        Math.abs(afterTimePopup.width - beforePopup.width),
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs(afterTimePopup.height - beforePopup.height),
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs(afterTimePopup.top - beforePopup.top),
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs(afterTimePopup.left - beforePopup.left),
      ).toBeLessThanOrEqual(1)
      expect(Math.abs(afterTimeTabs.top - beforeTabs.top)).toBeLessThanOrEqual(
        1,
      )

      await userEvent.click(dateTab)
      await nextFrames(3)

      const afterDatePopup = popup.getBoundingClientRect()
      expect(
        Math.abs(afterDatePopup.width - beforePopup.width),
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs(afterDatePopup.height - beforePopup.height),
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs(afterDatePopup.top - beforePopup.top),
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs(afterDatePopup.left - beforePopup.left),
      ).toBeLessThanOrEqual(1)

      await popView.unmount()
      await waitForNoEndingOverlays()
    }

    // 2. 375x548 mobile Drawer with 96-row TimeList keeps absolute inset-0, hidden=false, 0 px shift, and zero double scroll
    await emulateCoarseTouch(375, 548)
    const drawerView = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={JULY_15_0930_NY}
        defaultOpen
        timeZone="America/New_York"
        locale="en-US"
        minuteStep={15}
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Mobile 96-row list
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
              <ResponsiveDateTimePickerTimeList />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerFooter />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    const drawer = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const drawerContent = drawer.querySelector<HTMLElement>(
      '[data-slot="drawer-content"]',
    )!
    const drawerTabs = drawer.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tabs"]',
    )!
    const drawerTimePanel = drawer.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab-panel"][data-tab-value="time"]',
    )!
    const drawerTabsList = drawer.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tabs-list"]',
    )!
    const drawerTimeTab = drawer.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab"][data-tab-value="time"]',
    )!

    expect(drawerTimePanel.hasAttribute("hidden")).toBe(false)
    expect(drawerTimePanel.hasAttribute("data-hidden")).toBe(true)
    expect(drawerTimePanel.hasAttribute("inert")).toBe(true)
    expect(getComputedStyle(drawerTimePanel).position).toBe("absolute")
    expect(getComputedStyle(drawerTimePanel).visibility).toBe("hidden")
    expect(getComputedStyle(drawerTimePanel).pointerEvents).toBe("none")

    const beforeDrawerTabs = drawerTabsList.getBoundingClientRect()
    const beforeDrawerHeight = drawer.getBoundingClientRect().height
    expect(drawerContent.scrollHeight).toBeLessThanOrEqual(
      drawerContent.clientHeight + 1,
    )
    expect(drawerTabs.scrollHeight).toBeLessThanOrEqual(
      drawerTabs.clientHeight + 1,
    )

    await userEvent.click(drawerTimeTab)
    await nextFrames(3)

    const afterDrawerTabs = drawerTabsList.getBoundingClientRect()
    expect(
      Math.abs(afterDrawerTabs.top - beforeDrawerTabs.top),
    ).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(drawer.getBoundingClientRect().height - beforeDrawerHeight),
    ).toBeLessThanOrEqual(0.5)
    expect(drawerContent.scrollHeight).toBeLessThanOrEqual(
      drawerContent.clientHeight + 1,
    )
    expect(drawerTabs.scrollHeight).toBeLessThanOrEqual(
      drawerTabs.clientHeight + 1,
    )
    expect(drawerTimePanel.scrollHeight).toBeLessThanOrEqual(
      drawerTimePanel.clientHeight + 1,
    )
    expect(
      drawer
        .querySelector<HTMLElement>('[data-picker-zone="footer"]')!
        .getBoundingClientRect().bottom,
    ).toBeLessThanOrEqual(549)

    await drawerView.unmount()
    await waitForNoEndingOverlays()
  })

  it("disables ResponsiveDateTimePickerNow when current instant is out of bounds or disabled", async () => {
    await emulateFineDesktop(1280, 900)
    const fixedNow = new Date("2026-07-15T14:00:00.000Z")
    const view = await render(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultOpen
        timeZone="UTC"
        minDateTime={new Date("2026-07-16T09:00:00.000Z")}
        getNow={() => fixedNow}
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue placeholder="Pick" />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerCalendar />
          <ResponsiveDateTimePickerFooter visibility="always">
            <ResponsiveDateTimePickerNow data-testid="responsive-now-oob" />
          </ResponsiveDateTimePickerFooter>
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    await waitForPopupSettled('[data-slot="popover-content"]')
    await expect.element(page.getByTestId("responsive-now-oob")).toBeDisabled()

    await view.unmount()
  })
})
