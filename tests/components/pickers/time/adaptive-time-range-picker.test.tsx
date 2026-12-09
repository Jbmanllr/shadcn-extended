import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import { findPickerTabsInitialFocusTarget } from "@/components/ui/picker-tabs"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveTimeRangePicker,
  AdaptiveTimeRangePickerApply,
  AdaptiveTimeRangePickerCancel,
  AdaptiveTimeRangePickerClear,
  AdaptiveTimeRangePickerClose,
  AdaptiveTimeRangePickerColumns,
  AdaptiveTimeRangePickerContent,
  AdaptiveTimeRangePickerDescription,
  AdaptiveTimeRangePickerDuration,
  AdaptiveTimeRangePickerFooter,
  AdaptiveTimeRangePickerHeader,
  AdaptiveTimeRangePickerInput,
  AdaptiveTimeRangePickerList,
  AdaptiveTimeRangePickerNow,
  AdaptiveTimeRangePickerPreset,
  AdaptiveTimeRangePickerPresets,
  AdaptiveTimeRangePickerReset,
  AdaptiveTimeRangePickerSlot,
  AdaptiveTimeRangePickerSlots,
  AdaptiveTimeRangePickerTabPanel,
  AdaptiveTimeRangePickerTabs,
  AdaptiveTimeRangePickerTabsList,
  AdaptiveTimeRangePickerTitle,
  AdaptiveTimeRangePickerTrigger,
  AdaptiveTimeRangePickerValue,
} from "@/components/ui/adaptive-time-range-picker"
import { Separator } from "@/components/ui/separator"
import type { CompleteTimeRange } from "@systheme/time/range"
import { AdaptiveTimeRangePickerDemo } from "../../../../registry/shadcn/examples/pickers/time/adaptive-time-range-picker-demo"
import { runAxe } from "../../../setup/axe"
import {
  dispatchTouchDrag,
  dispatchTouchTap,
  emulateCoarseTouch,
  emulateFineDesktop,
  expectCenteredVerticalSeparator,
  expectFocusRingUnclipped,
  expectVisuallyChecked,
  nextFrames,
  resetEmulation,
  waitForNoEndingOverlays,
} from "../../../setup/browser-helpers"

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
        if (
          Math.abs(m.a - 1) > 0.005 ||
          Math.abs(m.d - 1) > 0.005 ||
          Math.abs(m.e) > 0.5 ||
          Math.abs(m.f) > 0.5
        )
          return false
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

describe("AdaptiveTimeRangePicker surfaces & staged defaults", () => {
  it("adapts across Popover, Sheet, and Drawer preserving host data-slot and axe", async () => {
    await emulateFineDesktop(1280, 800)

    const view = await render(
      <main>
        <AdaptiveTimeRangePicker
          responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
          sheetSurface={sheetSurface}
          defaultValue={{ from: "09:00", to: "10:30" }}
          min="08:00"
          max="18:00"
          minuteStep={30}
          drawerProps={{ showSwipeHandle: true }}
          sheetProps={{ disablePointerDismissal: false }}
          modal={{ popover: false, drawer: true, sheet: true }}
        >
          <AdaptiveTimeRangePickerTrigger>
            <AdaptiveTimeRangePickerValue placeholder="Pick range" />
          </AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerContent>
            <AdaptiveTimeRangePickerHeader>
              <AdaptiveTimeRangePickerTitle>
                Shift range
              </AdaptiveTimeRangePickerTitle>
              <AdaptiveTimeRangePickerDescription>
                Choose start and end times.
              </AdaptiveTimeRangePickerDescription>
            </AdaptiveTimeRangePickerHeader>
            <AdaptiveTimeRangePickerTabs>
              <AdaptiveTimeRangePickerTabsList />
              <AdaptiveTimeRangePickerTabPanel bound="from">
                <AdaptiveTimeRangePickerList aria-label="Surface from list" />
              </AdaptiveTimeRangePickerTabPanel>
              <AdaptiveTimeRangePickerTabPanel bound="to">
                <AdaptiveTimeRangePickerList aria-label="Surface to list" />
              </AdaptiveTimeRangePickerTabPanel>
            </AdaptiveTimeRangePickerTabs>
            <AdaptiveTimeRangePickerFooter>
              <AdaptiveTimeRangePickerClear className="mr-auto" />
              <AdaptiveTimeRangePickerCancel />
              <AdaptiveTimeRangePickerApply />
            </AdaptiveTimeRangePickerFooter>
          </AdaptiveTimeRangePickerContent>
        </AdaptiveTimeRangePicker>
      </main>,
    )

    // Desktop (lg): Popover Native Surface
    await page.getByRole("button", { name: /09:00/i }).click()
    const popoverPopup = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    expect(popoverPopup.getAttribute("data-surface")).toBe("popover")
    expect(popoverPopup.getAttribute("data-time-range-picker-part")).toBe(
      "content",
    )
    expect(popoverPopup.getAttribute("data-slot")).toBe("popover-content")
    expect((await runAxe(document.body)).violations).toEqual([])

    // Tablet (sm): right Sheet
    await page.viewport(700, 800)
    const sheetPopup = await waitForPopupSettled('[data-slot="sheet-content"]')
    expect(sheetPopup.getAttribute("data-surface")).toBe("sheet")
    expect(sheetPopup.getAttribute("data-edge")).toBe("right")
    expect(sheetPopup.getAttribute("data-time-range-picker-part")).toBe(
      "content",
    )
    expect(sheetPopup.getAttribute("data-slot")).toBe("sheet-content")
    expect((await runAxe(document.body)).violations).toEqual([])

    // Phone (base): bottom Drawer preserving host data-slot="drawer-popup"
    await page.viewport(390, 844)
    const drawerPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    expect(drawerPopup.getAttribute("data-surface")).toBe("drawer")
    expect(drawerPopup.getAttribute("data-edge")).toBe("bottom")
    expect(drawerPopup.getAttribute("data-time-range-picker-part")).toBe(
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

  it("uses STAGED_ADAPTED_COMMIT_DEFAULTS and warns once when staged lacks Apply", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const onPopoverChange = vi.fn()
    const onDrawerChange = vi.fn()

    // 1. Desktop Popover commits immediately on completing the range
    await emulateFineDesktop(1280, 800)
    const popoverView = await render(
      <AdaptiveTimeRangePicker
        responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
        sheetSurface={sheetSurface}
        defaultValue={null}
        min="09:00"
        max="12:00"
        minuteStep={30}
        onValueChange={onPopoverChange}
      >
        <AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerValue placeholder="Pick window" />
        </AdaptiveTimeRangePickerTrigger>
        <AdaptiveTimeRangePickerContent>
          <AdaptiveTimeRangePickerHeader>
            <AdaptiveTimeRangePickerTitle>Meeting</AdaptiveTimeRangePickerTitle>
          </AdaptiveTimeRangePickerHeader>
          <AdaptiveTimeRangePickerTabs>
            <AdaptiveTimeRangePickerTabsList />
            <AdaptiveTimeRangePickerTabPanel bound="from">
              <AdaptiveTimeRangePickerList aria-label="Popover immediate from" />
            </AdaptiveTimeRangePickerTabPanel>
            <AdaptiveTimeRangePickerTabPanel bound="to">
              <AdaptiveTimeRangePickerList aria-label="Popover immediate to" />
            </AdaptiveTimeRangePickerTabPanel>
          </AdaptiveTimeRangePickerTabs>
        </AdaptiveTimeRangePickerContent>
      </AdaptiveTimeRangePicker>,
    )

    await page.getByRole("button", { name: "Pick window" }).click()
    await waitForPopupSettled('[data-slot="popover-content"]')

    await page
      .getByRole("listbox", { name: "Popover immediate from" })
      .getByRole("option", { name: "09:00" })
      .click()
    await nextFrames(2)
    expect(onPopoverChange).not.toHaveBeenCalled()

    await page
      .getByRole("listbox", { name: "Popover immediate to" })
      .getByRole("option", { name: /10:00.*1 h/i })
      .click()
    await waitForPopupClosed()
    expect(onPopoverChange).toHaveBeenCalledWith({
      from: "09:00",
      to: "10:00",
    })
    await popoverView.unmount()

    // 2. Drawer defaults to staged (buffers until Apply; Escape discards under default dismissPolicy="discard")
    await emulateCoarseTouch(390, 844)
    const drawerView = await render(
      <AdaptiveTimeRangePicker
        responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
        sheetSurface={sheetSurface}
        defaultValue={{ from: "09:00", to: "10:00" }}
        resetValue={{ from: "09:00", to: "10:00" }}
        min="09:00"
        max="13:00"
        minuteStep={30}
        onValueChange={onDrawerChange}
      >
        <AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerValue />
        </AdaptiveTimeRangePickerTrigger>
        <AdaptiveTimeRangePickerContent>
          <AdaptiveTimeRangePickerHeader>
            <AdaptiveTimeRangePickerTitle>
              Staged Drawer
            </AdaptiveTimeRangePickerTitle>
          </AdaptiveTimeRangePickerHeader>
          <AdaptiveTimeRangePickerTabs>
            <AdaptiveTimeRangePickerTabsList />
            <AdaptiveTimeRangePickerTabPanel bound="from">
              <AdaptiveTimeRangePickerList aria-label="Drawer staged from" />
            </AdaptiveTimeRangePickerTabPanel>
            <AdaptiveTimeRangePickerTabPanel bound="to">
              <AdaptiveTimeRangePickerList aria-label="Drawer staged to" />
            </AdaptiveTimeRangePickerTabPanel>
          </AdaptiveTimeRangePickerTabs>
          <AdaptiveTimeRangePickerFooter>
            <AdaptiveTimeRangePickerClear />
            <AdaptiveTimeRangePickerReset />
            <AdaptiveTimeRangePickerCancel />
            <AdaptiveTimeRangePickerApply />
          </AdaptiveTimeRangePickerFooter>
        </AdaptiveTimeRangePickerContent>
      </AdaptiveTimeRangePicker>,
    )

    await page.getByRole("button", { name: /09:00/i }).click()
    await waitForPopupSettled('[data-slot="drawer-popup"]')

    await page
      .getByRole("listbox", { name: "Drawer staged from" })
      .getByRole("option", { name: "10:30" })
      .click()
    await nextFrames(2)
    await page
      .getByRole("listbox", { name: "Drawer staged to" })
      .getByRole("option", { name: /11:30.*1 h/i })
      .click()
    await nextFrames(2)
    expect(onDrawerChange).not.toHaveBeenCalled()

    // Cancel discards draft
    await page.getByRole("button", { name: "Cancel" }).click()
    await waitForPopupClosed()
    expect(onDrawerChange).not.toHaveBeenCalled()

    // Reopen, edit, and Apply commits atomically
    await page.getByRole("button", { name: /09:00/i }).click()
    await waitForPopupSettled('[data-slot="drawer-popup"]')
    await page
      .getByRole("listbox", { name: "Drawer staged from" })
      .getByRole("option", { name: "10:00" })
      .click()
    await nextFrames(2)
    await page
      .getByRole("listbox", { name: "Drawer staged to" })
      .getByRole("option", { name: /11:30.*1 h 30 min/i })
      .click()
    await nextFrames(2)
    await page.getByRole("button", { name: "Apply" }).click()
    await waitForPopupClosed()
    expect(onDrawerChange).toHaveBeenCalledWith({
      from: "10:00",
      to: "11:30",
    })
    await drawerView.unmount()

    // 3. Staged without *Apply triggers warnDevOnce
    warnSpy.mockClear()
    const missingApplyView = await render(
      <AdaptiveTimeRangePicker
        responsive={{ base: "drawer" }}
        defaultValue={{ from: "09:00", to: "10:00" }}
        min="09:00"
        max="12:00"
        minuteStep={30}
      >
        <AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerValue />
        </AdaptiveTimeRangePickerTrigger>
        <AdaptiveTimeRangePickerContent>
          <AdaptiveTimeRangePickerHeader>
            <AdaptiveTimeRangePickerTitle>
              Missing Apply
            </AdaptiveTimeRangePickerTitle>
          </AdaptiveTimeRangePickerHeader>
          <AdaptiveTimeRangePickerList aria-label="Missing apply list" />
        </AdaptiveTimeRangePickerContent>
      </AdaptiveTimeRangePicker>,
    )

    await page.getByRole("button", { name: /09:00/i }).click()
    await waitForPopupSettled('[data-slot="drawer-popup"]')
    expect(
      warnSpy.mock.calls.some(([msg]) =>
        String(msg).includes(
          'AdaptiveTimeRangePicker is running in commitMode="staged" without a mounted Apply',
        ),
      ),
    ).toBe(true)

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await missingApplyView.unmount()
  })
})

describe("AdaptiveTimeRangePicker multi-trigger, tabs, list & overnight", () => {
  it("coordinates multi-trigger triggerId, Popover re-anchoring, cross-surface swap, and finalFocus", async () => {
    await emulateFineDesktop(1280, 800)

    const view = await render(
      <main className="p-8">
        <div className="flex flex-wrap items-center gap-4 lg:gap-48">
          <AdaptiveTimeRangePicker
            responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
            sheetSurface={sheetSurface}
            defaultValue={{ from: "09:00", to: "11:00" }}
            min="08:00"
            max="18:00"
            minuteStep={30}
          >
            <AdaptiveTimeRangePickerTrigger id="mt-from" bound="from">
              Start:{" "}
              <AdaptiveTimeRangePickerValue bound="from" placeholder="Start" />
            </AdaptiveTimeRangePickerTrigger>
            <AdaptiveTimeRangePickerTrigger id="mt-to" bound="to">
              End: <AdaptiveTimeRangePickerValue bound="to" placeholder="End" />
            </AdaptiveTimeRangePickerTrigger>
            <AdaptiveTimeRangePickerContent align="start">
              <AdaptiveTimeRangePickerHeader>
                <AdaptiveTimeRangePickerTitle>
                  Multi-trigger range
                </AdaptiveTimeRangePickerTitle>
              </AdaptiveTimeRangePickerHeader>
              <AdaptiveTimeRangePickerTabs>
                <AdaptiveTimeRangePickerTabsList />
                <AdaptiveTimeRangePickerTabPanel bound="from">
                  <AdaptiveTimeRangePickerList aria-label="MT from list" />
                </AdaptiveTimeRangePickerTabPanel>
                <AdaptiveTimeRangePickerTabPanel bound="to">
                  <AdaptiveTimeRangePickerList aria-label="MT to list" />
                </AdaptiveTimeRangePickerTabPanel>
              </AdaptiveTimeRangePickerTabs>
              <AdaptiveTimeRangePickerFooter>
                <AdaptiveTimeRangePickerCancel />
                <AdaptiveTimeRangePickerApply />
              </AdaptiveTimeRangePickerFooter>
            </AdaptiveTimeRangePickerContent>
          </AdaptiveTimeRangePicker>
        </div>
      </main>,
    )

    const fromBtn = document.getElementById("mt-from")!
    const toBtn = document.getElementById("mt-to")!

    // 1. Open from "mt-to" on Popover -> active tab is "to", popup anchors near "mt-to"
    await userEvent.click(toBtn)
    const popupTo = await waitForPopupSettled('[data-slot="popover-content"]')
    expect(
      popupTo
        .querySelector('[data-slot="time-range-picker-tab"][data-bound="to"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true")
    const toLeft = toBtn.getBoundingClientRect().left
    const popupToLeft = popupTo.getBoundingClientRect().left
    expect(Math.abs(popupToLeft - toLeft)).toBeLessThan(80)

    // 2. Escape restores finalFocus strictly to "mt-to"
    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await expect.poll(() => document.activeElement).toBe(toBtn)

    // 3. Open from "mt-from" on Popover -> anchors near "mt-from", then click "mt-to" while open -> re-anchors to "mt-to"
    await userEvent.click(fromBtn)
    const popupFrom = await waitForPopupSettled('[data-slot="popover-content"]')
    expect(
      popupFrom
        .querySelector('[data-slot="time-range-picker-tab"][data-bound="from"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true")
    const fromLeft = fromBtn.getBoundingClientRect().left
    const popupFromLeft = popupFrom.getBoundingClientRect().left
    expect(Math.abs(popupFromLeft - fromLeft)).toBeLessThan(80)

    await userEvent.click(toBtn)
    await nextFrames(3)
    const reanchoredPopover = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    expect(
      reanchoredPopover
        .querySelector('[data-slot="time-range-picker-tab"][data-bound="to"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true")
    expect(
      Math.abs(
        reanchoredPopover.getBoundingClientRect().left -
          toBtn.getBoundingClientRect().left,
      ),
    ).toBeLessThan(80)

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await expect.poll(() => document.activeElement).toBe(toBtn)

    // 4. Open from "mt-to" on Drawer, resize to Popover while open -> anchored to "mt-to", Escape focuses "mt-to"
    await page.viewport(390, 844)
    await nextFrames(2)
    await page.getByRole("button", { name: /End:/i }).click()
    await waitForPopupSettled('[data-slot="drawer-popup"]')

    await page.viewport(1280, 800)
    const swappedPopover = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    const liveToBtn = document.getElementById("mt-to")!
    expect(
      Math.abs(
        swappedPopover.getBoundingClientRect().left -
          liveToBtn.getBoundingClientRect().left,
      ),
    ).toBeLessThan(80)

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await expect.poll(() => document.activeElement).toBe(liveToBtn)

    await view.unmount()
  })

  it("honors controlled triggerId and explicit finalFocus on adapted Sheet", async () => {
    await emulateFineDesktop(700, 800)

    function ControlledTriggerHarness() {
      const [open, setOpen] = useState(false)
      const [triggerId, setTriggerId] = useState<string | null>(null)

      return (
        <main className="p-4">
          <Button
            type="button"
            onClick={() => {
              setTriggerId("ctrl-to")
              setOpen(true)
            }}
          >
            Open End Programmatically
          </Button>
          <AdaptiveTimeRangePicker
            responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
            sheetSurface={sheetSurface}
            open={open}
            triggerId={triggerId}
            onOpenChange={(nextOpen, details) => {
              setOpen(nextOpen)
              const id = (
                details as unknown as {
                  readonly trigger?: { readonly id?: string }
                }
              ).trigger?.id
              if (nextOpen && id) {
                setTriggerId(id)
              }
            }}
            defaultValue={{ from: "09:00", to: "11:00" }}
            min="08:00"
            max="18:00"
            minuteStep={30}
          >
            <AdaptiveTimeRangePickerTrigger id="ctrl-from" bound="from">
              Start: <AdaptiveTimeRangePickerValue bound="from" />
            </AdaptiveTimeRangePickerTrigger>
            <AdaptiveTimeRangePickerTrigger id="ctrl-to" bound="to">
              End: <AdaptiveTimeRangePickerValue bound="to" />
            </AdaptiveTimeRangePickerTrigger>
            <AdaptiveTimeRangePickerContent>
              <AdaptiveTimeRangePickerHeader>
                <AdaptiveTimeRangePickerTitle>
                  Controlled triggerId
                </AdaptiveTimeRangePickerTitle>
              </AdaptiveTimeRangePickerHeader>
              <AdaptiveTimeRangePickerList aria-label="Controlled list" />
              <AdaptiveTimeRangePickerFooter>
                <AdaptiveTimeRangePickerCancel />
                <AdaptiveTimeRangePickerApply />
              </AdaptiveTimeRangePickerFooter>
            </AdaptiveTimeRangePickerContent>
          </AdaptiveTimeRangePicker>
        </main>
      )
    }

    const view = await render(<ControlledTriggerHarness />)
    const ctrlTo = document.getElementById("ctrl-to")!

    await page
      .getByRole("button", { name: "Open End Programmatically" })
      .click()
    await waitForPopupSettled('[data-slot="sheet-content"]')

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await expect.poll(() => document.activeElement).toBe(ctrlTo)

    await view.unmount()
  })

  it("renders adapted List duration hints with visual check and unclipped focus ring in Drawer", async () => {
    await emulateCoarseTouch(390, 844)

    const view = await render(
      <AdaptiveTimeRangePicker
        responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
        sheetSurface={sheetSurface}
        defaultValue={null}
        min="09:00"
        max="12:00"
        minuteStep={30}
      >
        <AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerValue placeholder="Select window" />
        </AdaptiveTimeRangePickerTrigger>
        <AdaptiveTimeRangePickerContent>
          <AdaptiveTimeRangePickerHeader>
            <AdaptiveTimeRangePickerTitle>
              Adapted list hints
            </AdaptiveTimeRangePickerTitle>
          </AdaptiveTimeRangePickerHeader>
          <AdaptiveTimeRangePickerTabs>
            <AdaptiveTimeRangePickerTabsList />
            <AdaptiveTimeRangePickerTabPanel bound="from">
              <AdaptiveTimeRangePickerList aria-label="Adapted from list" />
            </AdaptiveTimeRangePickerTabPanel>
            <AdaptiveTimeRangePickerTabPanel bound="to">
              <AdaptiveTimeRangePickerList aria-label="Adapted to list" />
            </AdaptiveTimeRangePickerTabPanel>
          </AdaptiveTimeRangePickerTabs>
          <AdaptiveTimeRangePickerFooter>
            <AdaptiveTimeRangePickerClear className="mr-auto" />
            <AdaptiveTimeRangePickerApply />
          </AdaptiveTimeRangePickerFooter>
        </AdaptiveTimeRangePickerContent>
      </AdaptiveTimeRangePicker>,
    )

    await page.getByRole("button", { name: "Select window" }).click()
    const drawer = await waitForPopupSettled('[data-slot="drawer-popup"]')

    const fromOption = drawer.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"][data-bound="from"] [data-slot="time-range-picker-list-item"][data-list-value="09:00"]',
    )!
    await userEvent.click(fromOption)
    await nextFrames(3)

    // "to" List options show duration hints (e.g., 09:30 (30 min)), checked paint, and unclipped focus ring
    const toOption930 = page
      .getByRole("listbox", { name: "Adapted to list" })
      .getByRole("option", { name: /09:30.*30 min/i })
    await expect.element(toOption930).toBeVisible()
    const toOptionEl = toOption930.element() as HTMLElement

    await userEvent.click(toOptionEl)
    await nextFrames(2)
    expectVisuallyChecked(toOptionEl, true)
    toOptionEl.focus()
    expectFocusRingUnclipped(toOptionEl)

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await view.unmount()
  })

  it("protects Presets rail with swipe-ignore=x and commits +1d overnight ranges in Drawer and Sheet", async () => {
    const onValueChange = vi.fn()

    function OvernightHarness() {
      const [range, setRange] = useState<CompleteTimeRange | null>({
        from: "22:00",
        to: "02:00",
      })
      return (
        <AdaptiveTimeRangePicker
          responsive={{
            base: "drawer-right",
            sm: "sheet",
            lg: "popover",
          }}
          sheetSurface={sheetSurface}
          value={range}
          onValueChange={(next) => {
            setRange(next)
            onValueChange(next)
          }}
          minuteStep={60}
          allowOvernight
          maxDurationSeconds={43200}
        >
          <AdaptiveTimeRangePickerTrigger>
            <AdaptiveTimeRangePickerValue />
            <AdaptiveTimeRangePickerDuration />
          </AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerContent>
            <AdaptiveTimeRangePickerHeader>
              <AdaptiveTimeRangePickerTitle>
                Overnight shift
              </AdaptiveTimeRangePickerTitle>
            </AdaptiveTimeRangePickerHeader>
            <AdaptiveTimeRangePickerPresets
              layout="rail"
              aria-label="Overnight rail presets"
            >
              <AdaptiveTimeRangePickerPreset
                value={{ from: "22:00", to: "02:00" }}
              >
                22:00 – 02:00 +1d
              </AdaptiveTimeRangePickerPreset>
              <AdaptiveTimeRangePickerPreset
                value={{ from: "23:00", to: "03:00" }}
              >
                23:00 – 03:00 +1d
              </AdaptiveTimeRangePickerPreset>
              <AdaptiveTimeRangePickerPreset
                value={{ from: "23:00", to: "06:00" }}
              >
                23:00 – 06:00 +1d
              </AdaptiveTimeRangePickerPreset>
            </AdaptiveTimeRangePickerPresets>
            <AdaptiveTimeRangePickerTabs>
              <AdaptiveTimeRangePickerTabsList />
              <AdaptiveTimeRangePickerTabPanel bound="from">
                <AdaptiveTimeRangePickerList aria-label="Night from list" />
              </AdaptiveTimeRangePickerTabPanel>
              <AdaptiveTimeRangePickerTabPanel bound="to">
                <AdaptiveTimeRangePickerList aria-label="Night to list" />
              </AdaptiveTimeRangePickerTabPanel>
            </AdaptiveTimeRangePickerTabs>
            <AdaptiveTimeRangePickerFooter>
              <AdaptiveTimeRangePickerClear className="mr-auto" />
              <AdaptiveTimeRangePickerCancel />
              <AdaptiveTimeRangePickerApply />
            </AdaptiveTimeRangePickerFooter>
          </AdaptiveTimeRangePickerContent>
        </AdaptiveTimeRangePicker>
      )
    }

    // 1. Right Drawer: Presets rail has data-base-ui-swipe-ignore="x" and survives horizontal drag
    await emulateCoarseTouch(390, 844)
    const view = await render(<OvernightHarness />)

    const trigger = page.getByRole("button", { name: /22:00/i })
    expect(trigger.element().textContent).toContain("+1d")
    await trigger.click()
    const drawer = await waitForPopupSettled('[data-slot="drawer-popup"]')

    const rail = drawer.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-presets"][data-presets-layout="rail"]',
    )!
    expect(rail.getAttribute("data-base-ui-swipe-ignore")).toBe("x")

    await dispatchTouchDrag(rail, 200, 0)
    await nextFrames(4)
    expect(document.querySelector('[data-slot="drawer-popup"]')).not.toBeNull()

    // Select +1d overnight preset and commit via Apply on Drawer
    await page.getByRole("button", { name: "23:00 – 03:00 +1d" }).click()
    await nextFrames(2)
    expect(
      drawer.querySelector(
        '[data-slot="time-range-picker-tab"][data-bound="to"][data-next-day]',
      ),
    ).not.toBeNull()
    await page.getByRole("button", { name: "Apply" }).click()
    await waitForPopupClosed()
    expect(onValueChange).toHaveBeenCalledWith({ from: "23:00", to: "03:00" })

    // 2. Sheet: verify +1d badge and overnight commit
    onValueChange.mockClear()
    await emulateFineDesktop(700, 800)
    await page.getByRole("button", { name: /23:00/i }).click()
    const sheet = await waitForPopupSettled('[data-slot="sheet-content"]')

    const toTab = sheet.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab"][data-bound="to"]',
    )!
    expect(toTab.textContent).toContain("+1d")
    await userEvent.click(toTab)
    await nextFrames(2)

    const nextDayOpt = page
      .getByRole("listbox", { name: "Night to list" })
      .getByRole("option", { name: /05:00.*6 h.*next day/i })
    await expect.element(nextDayOpt).toBeVisible()
    expect(nextDayOpt.element().textContent).toContain("+1d")
    await nextDayOpt.click()
    await nextFrames(2)
    await page.getByRole("button", { name: "Apply" }).click()
    await waitForPopupClosed()
    expect(onValueChange).toHaveBeenCalledWith({ from: "23:00", to: "05:00" })

    await view.unmount()
  })
})

describe("AdaptiveTimeRangePicker touch focus, CSS helpers & demo", () => {
  it("applies useTouchSafeInitialFocus on touch vs fine desktop and passes CSS helpers", async () => {
    // 1. Coarse touch tap focuses popup, never auto-focusing internal Input
    await emulateCoarseTouch(390, 844)
    const touchView = await render(
      <AdaptiveTimeRangePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={{ from: "09:00", to: "10:00" }}
        min="09:00"
        max="12:00"
        minuteStep={30}
      >
        <AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerValue />
        </AdaptiveTimeRangePickerTrigger>
        <AdaptiveTimeRangePickerContent>
          <AdaptiveTimeRangePickerHeader>
            <AdaptiveTimeRangePickerTitle>
              Touch safe
            </AdaptiveTimeRangePickerTitle>
          </AdaptiveTimeRangePickerHeader>
          <AdaptiveTimeRangePickerInput
            bound="from"
            aria-label="Touch start input"
          />
          <AdaptiveTimeRangePickerColumns bound="from" />
          <AdaptiveTimeRangePickerFooter>
            <AdaptiveTimeRangePickerApply />
          </AdaptiveTimeRangePickerFooter>
        </AdaptiveTimeRangePickerContent>
      </AdaptiveTimeRangePicker>,
    )

    const triggerEl = page
      .getByRole("button", { name: /09:00/i })
      .element() as HTMLElement
    await dispatchTouchTap(triggerEl)
    const drawer = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const internalInput = drawer.querySelector<HTMLInputElement>(
      '[data-slot="time-range-picker-input"] input',
    )!
    expect(document.activeElement).not.toBe(internalInput)
    expect(drawer.contains(document.activeElement)).toBe(true)

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await touchView.unmount()

    // 2. Fine desktop: render/nativeButton parity, vertical Separator, Slots & Columns CSS checks
    await emulateFineDesktop(1280, 800)
    const desktopView = await render(
      <main>
        <AdaptiveTimeRangePicker
          responsive={{ base: "drawer", lg: "popover" }}
          defaultValue={{ from: "10:00", to: "11:00" }}
          min="09:00"
          max="12:00"
          minuteStep={30}
        >
          <AdaptiveTimeRangePickerTrigger
            render={(props) => <span {...props} />}
            nativeButton={false}
          >
            <AdaptiveTimeRangePickerValue />
          </AdaptiveTimeRangePickerTrigger>
          <AdaptiveTimeRangePickerContent>
            <AdaptiveTimeRangePickerHeader>
              <AdaptiveTimeRangePickerTitle
                render={(props) => <h4 {...props} id="custom-rtrp-title" />}
              >
                Custom range title
              </AdaptiveTimeRangePickerTitle>
              <AdaptiveTimeRangePickerClose
                render={<Button variant="ghost" size="sm" />}
              >
                Dismiss
              </AdaptiveTimeRangePickerClose>
            </AdaptiveTimeRangePickerHeader>
            <AdaptiveTimeRangePickerSlots className="grid-cols-3">
              <AdaptiveTimeRangePickerSlot value="09:30" />
              <AdaptiveTimeRangePickerSlot
                value="10:00"
                render={(props) => <span {...props} />}
                nativeButton={false}
              />
              <AdaptiveTimeRangePickerSlot value="11:00" />
            </AdaptiveTimeRangePickerSlots>
            <AdaptiveTimeRangePickerFooter visibility="always">
              <AdaptiveTimeRangePickerNow className="mr-auto" />
              <Separator
                orientation="vertical"
                data-testid="rtrp-footer-sep"
                className="h-4 data-vertical:self-center"
              />
              <AdaptiveTimeRangePickerApply />
            </AdaptiveTimeRangePickerFooter>
          </AdaptiveTimeRangePickerContent>
        </AdaptiveTimeRangePicker>
      </main>,
    )

    const customTrigger = document.querySelector<HTMLElement>(
      '[data-time-range-picker-part="trigger"]',
    )!
    expect(customTrigger.tagName).toBe("SPAN")
    expect(customTrigger.getAttribute("role")).toBe("button")
    expect(customTrigger.getAttribute("type")).toBeNull()

    await userEvent.click(customTrigger)
    const popover = await waitForPopupSettled('[data-slot="popover-content"]')
    expect(popover.querySelector("#custom-rtrp-title")).not.toBeNull()

    const customSlot = popover.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-slot"][data-slot-value="10:00"]',
    )!
    expect(customSlot.tagName).toBe("SPAN")
    expect(customSlot.getAttribute("role")).toBe("button")
    expect(customSlot.getAttribute("type")).toBeNull()
    expectVisuallyChecked(customSlot, true)

    const sep = popover.querySelector<HTMLElement>(
      '[data-testid="rtrp-footer-sep"]',
    )!
    expectCenteredVerticalSeparator(sep)

    await page.getByRole("button", { name: "Dismiss" }).click()
    await waitForPopupClosed()
    await desktopView.unmount()
  })

  it("renders AdaptiveTimeRangePickerDemo on desktop and 390x844 phone with zero overflow and zero axe violations", async () => {
    await emulateFineDesktop(1280, 800)
    const view = await render(
      <main className="p-4">
        <AdaptiveTimeRangePickerDemo />
      </main>,
    )

    await expect
      .element(
        page.getByRole("heading", {
          name: "3-Surface Tabbed List with Duration Hints",
          level: 4,
        }),
      )
      .toBeVisible()
    await expect
      .element(
        page.getByRole("heading", {
          name: "Overnight Shift (+1d) & Multi-Trigger",
          level: 4,
        }),
      )
      .toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])

    await emulateCoarseTouch(390, 844)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
    expect((await runAxe(document.body)).violations).toEqual([])

    await view.unmount()
  })

  it("bounds Sheet/Drawer List, switches tabs with 0px jump, and re-centers End tab", async () => {
    // 1. Tablet Sheet (768x900)
    await emulateFineDesktop(768, 900)
    const sheetView = await render(
      <main className="p-4">
        <AdaptiveTimeRangePickerDemo />
      </main>,
    )

    await page.getByRole("button", { name: /22:00/i }).click()
    await waitForPopupSettled('[data-slot="sheet-content"]')

    const sheetHeader = document.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-header"]',
    )!
    const sheetTabs = document.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tabs-list"]',
    )!
    const sheetFooter = document.querySelector<HTMLElement>(
      '[data-slot="selection-commit-footer"]',
    )!
    expect(sheetHeader.getBoundingClientRect().top).toBeGreaterThanOrEqual(0)
    expect(sheetTabs.getBoundingClientRect().top).toBeGreaterThanOrEqual(0)
    expect(sheetFooter.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      900 + 1,
    )

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await sheetView.unmount()

    // 2. Mobile 375x548 Drawer: Footer visible, 0px height jump on Start <-> End switch, End list centered on reveal
    await emulateCoarseTouch(375, 548)
    const drawerView = await render(
      <main className="p-2">
        <AdaptiveTimeRangePickerDemo />
      </main>,
    )

    await page.getByRole("button", { name: /09:00.*10:30/i }).click()
    const drawerPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')

    const drawerFooter = drawerPopup.querySelector<HTMLElement>(
      '[data-slot="selection-commit-footer"]',
    )!
    expect(drawerFooter.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      548 + 1,
    )

    const beforeHeight = Math.round(drawerPopup.getBoundingClientRect().height)
    const endTab = drawerPopup.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab"][data-bound="to"]',
    )!
    await userEvent.click(endTab)
    await nextFrames(3)

    const afterHeight = Math.round(drawerPopup.getBoundingClientRect().height)
    expect(Math.abs(afterHeight - beforeHeight)).toBeLessThanOrEqual(1)

    const toList = drawerPopup.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"][data-bound="to"] [data-slot="time-range-picker-list"]',
    )!
    const selectedEnd = toList.querySelector<HTMLElement>(
      '[data-list-value="10:30"]',
    )!
    const listRect = toList.getBoundingClientRect()
    const itemRect = selectedEnd.getBoundingClientRect()
    expect(itemRect.top).toBeGreaterThanOrEqual(listRect.top - 2)
    expect(itemRect.bottom).toBeLessThanOrEqual(listRect.bottom + 2)

    await drawerView.unmount()
  })

  it("frames PickerTabsTrigger cleanly inside PickerTabsList across Drawer, Sheet, coarse Popover, and fine Popover", async () => {
    function assertTabsFramed(
      container: ParentNode,
      expectation: {
        readonly minTabHeight: number
        readonly maxListHeight?: number
      },
    ) {
      const list = container.querySelector<HTMLElement>(
        '[data-slot="time-range-picker-tabs-list"]',
      )!
      const tabs = Array.from(
        container.querySelectorAll<HTMLElement>(
          '[data-slot="time-range-picker-tab"]',
        ),
      )
      expect(tabs.length).toBe(2)

      const listRect = list.getBoundingClientRect()
      if (expectation.maxListHeight !== undefined) {
        expect(listRect.height).toBeLessThanOrEqual(expectation.maxListHeight)
      }

      for (const tab of tabs) {
        const tabRect = tab.getBoundingClientRect()
        expect(tabRect.height).toBeGreaterThanOrEqual(expectation.minTabHeight)
        const topInset = tabRect.top - listRect.top
        const bottomInset = listRect.bottom - tabRect.bottom
        expect(topInset).toBeGreaterThanOrEqual(2)
        expect(bottomInset).toBeGreaterThanOrEqual(2)
        expect(Math.abs(topInset - bottomInset)).toBeLessThanOrEqual(1)
      }
    }

    // 1. Mobile Drawer (coarse touch)
    await emulateCoarseTouch(390, 844)
    const drawerView = await render(
      <main className="p-2">
        <AdaptiveTimeRangePickerDemo />
      </main>,
    )
    await page.getByRole("button", { name: /09:00.*10:30/i }).click()
    const drawerPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    assertTabsFramed(drawerPopup, { minTabHeight: 44 })
    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await drawerView.unmount()

    // 2. Tablet Sheet (fine pointer)
    await emulateFineDesktop(768, 900)
    const sheetView = await render(
      <main className="p-4">
        <AdaptiveTimeRangePickerDemo />
      </main>,
    )
    await page.getByRole("button", { name: /22:00/i }).click()
    const sheetPopup = await waitForPopupSettled('[data-slot="sheet-content"]')
    assertTabsFramed(sheetPopup, { minTabHeight: 44 })
    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await sheetView.unmount()

    // 3. Desktop Popover on coarse touch (e.g. tablet / touchscreen laptop)
    await emulateCoarseTouch(1280, 900)
    const coarsePopoverView = await render(
      <main className="p-4">
        <AdaptiveTimeRangePickerDemo />
      </main>,
    )
    await page.getByRole("button", { name: /09:00.*10:30/i }).click()
    const coarsePopover = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    assertTabsFramed(coarsePopover, { minTabHeight: 44 })
    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await coarsePopoverView.unmount()

    // 4. Desktop Popover on fine pointer stays compact (stock 32px h-8 track)
    await emulateFineDesktop(1280, 900)
    const finePopoverView = await render(
      <main className="p-4">
        <AdaptiveTimeRangePickerDemo />
      </main>,
    )
    await page.getByRole("button", { name: /09:00.*10:30/i }).click()
    const finePopover = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    assertTabsFramed(finePopover, { minTabHeight: 24, maxListHeight: 34 })
    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await finePopoverView.unmount()
  })

  it("skips tabindex=-1, hidden inputs, hidden, inert, disabled, and aria-disabled controls in findPickerTabsInitialFocusTarget", async () => {
    const view = await render(
      <div data-testid="tabs-focus-fixture">
        <div role="tabpanel">
          <input type="hidden" name="secret" value="1" />
          <input type="text" tabIndex={-1} aria-hidden="true" />
          <button type="button" tabIndex={-1}>
            Roving inactive slot
          </button>
          <button type="button" hidden>
            Hidden button
          </button>
          <button type="button" inert>
            Inert button
          </button>
          <button type="button" disabled>
            Disabled button
          </button>
          <button type="button" aria-disabled="true">
            Aria disabled button
          </button>
          <button type="button" tabIndex={0} data-testid="active-roving-slot">
            Active roving slot
          </button>
        </div>
      </div>,
    )
    try {
      const fixture = page
        .getByTestId("tabs-focus-fixture")
        .element() as HTMLElement
      const expectedTarget = page
        .getByTestId("active-roving-slot")
        .element() as HTMLElement
      expect(findPickerTabsInitialFocusTarget(fixture)).toBe(expectedTarget)
    } finally {
      await view.unmount()
    }
  })
})
