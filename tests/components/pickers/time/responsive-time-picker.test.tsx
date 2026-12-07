import { useState } from "react"
import { createPortal } from "react-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import { ResponsivePickerScrollBody } from "@/components/ui/responsive-picker-frame"
import {
  ResponsiveTimePicker,
  ResponsiveTimePickerApply,
  ResponsiveTimePickerCancel,
  ResponsiveTimePickerClear,
  ResponsiveTimePickerClose,
  ResponsiveTimePickerColumns,
  ResponsiveTimePickerContent,
  ResponsiveTimePickerDescription,
  ResponsiveTimePickerFooter,
  ResponsiveTimePickerHeader,
  ResponsiveTimePickerInput,
  ResponsiveTimePickerList,
  ResponsiveTimePickerNow,
  ResponsiveTimePickerPreset,
  ResponsiveTimePickerPresets,
  ResponsiveTimePickerReset,
  ResponsiveTimePickerSlot,
  ResponsiveTimePickerSlots,
  ResponsiveTimePickerTitle,
  ResponsiveTimePickerTrigger,
  ResponsiveTimePickerValue,
} from "@/components/ui/responsive-time-picker"
import { Separator } from "@/components/ui/separator"
import type { TimeValue } from "@shadcn-extended/time/format"
import { ResponsiveTimePickerDemo } from "../../../../registry/base/examples/pickers/time/responsive-time-picker-demo"
import { runAxe } from "../../../setup/axe"
import {
  dispatchTouchDrag,
  dispatchTouchTap,
  dispatchVerticalSwipeDismiss,
  emulateCoarseTouch,
  emulateFineDesktop,
  emulateSafeAreaInsets,
  expectCenteredVerticalSeparator,
  expectFocusRingUnclipped,
  expectVisuallyChecked,
  nextFrames,
  parsePx,
  resetEmulation,
  scrollElementTo,
  waitForNoEndingOverlays,
  waitMs,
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

describe("ResponsiveTimePicker 3-Surface adaptation & Selection Commit", () => {
  it("adapts across Popover, Sheet, and Drawer preserving host data-slot and value", async () => {
    const onValueChange = vi.fn()
    await emulateFineDesktop(1280, 800)

    const view = await render(
      <main>
        <ResponsiveTimePicker
          responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
          defaultValue="09:30"
          onValueChange={onValueChange}
          drawerProps={{ showSwipeHandle: true }}
          sheetProps={{ disablePointerDismissal: false }}
          modal={{ popover: false, drawer: true, sheet: true }}
        >
          <ResponsiveTimePickerTrigger>
            <ResponsiveTimePickerValue placeholder="Pick time" />
          </ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerContent>
            <ResponsiveTimePickerHeader>
              <ResponsiveTimePickerTitle>Meeting</ResponsiveTimePickerTitle>
              <ResponsiveTimePickerDescription>
                Choose a meeting time.
              </ResponsiveTimePickerDescription>
            </ResponsiveTimePickerHeader>
            <ResponsiveTimePickerColumns />
          </ResponsiveTimePickerContent>
        </ResponsiveTimePicker>
      </main>,
    )

    // Desktop (lg): Popover Native Surface
    const trigger = page.getByRole("button", { name: "09:30" })
    await trigger.click()
    const popoverPopup = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    expect(popoverPopup.getAttribute("data-surface")).toBe("popover")
    expect(popoverPopup.getAttribute("data-time-picker-part")).toBe("content")
    expect(popoverPopup.getAttribute("data-slot")).toBe("popover-content")
    expect((await runAxe(document.body)).violations).toEqual([])

    // Resize to tablet (sm): right Sheet
    await page.viewport(700, 800)
    const sheetPopup = await waitForPopupSettled('[data-slot="sheet-content"]')
    expect(sheetPopup.getAttribute("data-surface")).toBe("sheet")
    expect(sheetPopup.getAttribute("data-edge")).toBe("right")
    expect(sheetPopup.getAttribute("data-time-picker-part")).toBe("content")
    expect(sheetPopup.getAttribute("data-slot")).toBe("sheet-content")
    expect((await runAxe(document.body)).violations).toEqual([])

    // Resize to phone (base): bottom Drawer preserving host data-slot="drawer-popup"
    await page.viewport(390, 844)
    const drawerPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    expect(drawerPopup.getAttribute("data-surface")).toBe("drawer")
    expect(drawerPopup.getAttribute("data-edge")).toBe("bottom")
    expect(drawerPopup.getAttribute("data-time-picker-part")).toBe("content")
    expect(drawerPopup.getAttribute("data-slot")).toBe("drawer-popup")
    expect(
      drawerPopup.querySelector('[data-slot="drawer-swipe-handle"]'),
    ).not.toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    await view.unmount()
  })

  it("preserves IMMEDIATE_COMMIT_DEFAULTS on footerless List vs staged mobile Columns", async () => {
    await emulateCoarseTouch(390, 844)
    const onListChange = vi.fn()

    // 1. Footerless List on Drawer commits immediately & closes (never traps user)
    const listView = await render(
      <ResponsiveTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue="09:00"
        minuteStep={30}
        onValueChange={onListChange}
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue placeholder="Pick slot" />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>Slot</ResponsiveTimePickerTitle>
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerList />
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )

    await page.getByRole("button", { name: "09:00" }).click()
    await waitForPopupSettled('[data-slot="drawer-popup"]')

    const opt1030 = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-list-item"][data-list-value="10:30"]',
    )!
    await userEvent.click(opt1030)
    await waitForPopupClosed()
    expect(onListChange).toHaveBeenCalledWith("10:30")
    await listView.unmount()

    // 2. Staged mobile Columns with Footer, Presets, Now, Clear, Reset, Cancel, Apply
    const onColChange = vi.fn()
    const onDirtyDismiss = vi.fn()

    function StagedHarness() {
      const [val, setVal] = useState<TimeValue>("09:00")
      return (
        <ResponsiveTimePicker
          responsive={{ base: "drawer", lg: "popover" }}
          commitMode={{ drawer: "staged", sheet: "staged" }}
          dismissPolicy="prevent"
          value={val}
          defaultValue="09:00"
          resetValue="09:00"
          minuteStep={15}
          getNow={() => ({ hour: 13, minute: 45, second: 0 })}
          onDirtyDismissAttempt={onDirtyDismiss}
          onValueChange={(next) => {
            setVal(next)
            onColChange(next)
          }}
        >
          <ResponsiveTimePickerTrigger>
            <ResponsiveTimePickerValue placeholder="Empty" />
          </ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerContent>
            <ResponsiveTimePickerHeader>
              <ResponsiveTimePickerTitle>Check-in</ResponsiveTimePickerTitle>
            </ResponsiveTimePickerHeader>
            <ResponsiveTimePickerPresets aria-label="Staged quick times">
              <ResponsiveTimePickerPreset value="11:00">
                11:00
              </ResponsiveTimePickerPreset>
            </ResponsiveTimePickerPresets>
            <ResponsiveTimePickerColumns />
            <ResponsiveTimePickerFooter>
              <ResponsiveTimePickerNow className="mr-auto" />
              <ResponsiveTimePickerClear />
              <ResponsiveTimePickerReset />
              <ResponsiveTimePickerCancel />
              <ResponsiveTimePickerApply />
            </ResponsiveTimePickerFooter>
          </ResponsiveTimePickerContent>
        </ResponsiveTimePicker>
      )
    }

    const colView = await render(<StagedHarness />)
    await page.getByRole("button", { name: "09:00" }).click()
    await waitForPopupSettled('[data-slot="drawer-popup"]')

    // Clicking Now updates draft without committing or closing
    await page.getByRole("button", { name: "Now" }).click()
    expect(onColChange).not.toHaveBeenCalled()
    expect(document.querySelector('[data-slot="drawer-popup"]')).not.toBeNull()

    // dismissPolicy="prevent" blocks Escape on dirty draft
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(onDirtyDismiss).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-slot="drawer-popup"]')).not.toBeNull()

    // Cancel discards draft and closes
    await page.getByRole("button", { name: "Cancel" }).click()
    await waitForPopupClosed()
    expect(onColChange).not.toHaveBeenCalled()

    // Reopen, click Preset -> Clear -> Reset -> Now -> Apply commits "13:45"
    await page.getByRole("button", { name: "09:00" }).click()
    await waitForPopupSettled('[data-slot="drawer-popup"]')
    await page.getByRole("button", { name: "11:00" }).click()
    expect(onColChange).not.toHaveBeenCalled()
    await page.getByRole("button", { name: "Clear" }).click()
    expect(document.querySelector('[data-slot="drawer-popup"]')).not.toBeNull()
    await page.getByRole("button", { name: "Reset" }).click()
    await page.getByRole("button", { name: "Now" }).click()
    await page.getByRole("button", { name: "Apply" }).click()
    await waitForPopupClosed()
    expect(onColChange).toHaveBeenCalledWith("13:45")
    await expect
      .element(page.getByRole("button", { name: "13:45" }))
      .toBeVisible()
    await colView.unmount()
  })
})

describe("ResponsiveTimePicker touch gestures, focus & coarse ergonomics", () => {
  it("protects Hour=0 and AM/PM from bottom Drawer swipe while header, handle, and right Drawer still close", async () => {
    const hasCdp = await emulateCoarseTouch(390, 844)

    // 1. Bottom Drawer: Hour at scrollTop=0 & AM/PM stay open; header closes
    const bottomView = await render(
      <ResponsiveTimePicker
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
        defaultOpen
        defaultValue="00:00"
        locale="en-US"
        hourCycle={12}
        drawerProps={{ showSwipeHandle: true }}
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>Bottom Drawer</ResponsiveTimePickerTitle>
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerColumns />
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )

    await waitForPopupSettled('[data-slot="drawer-popup"]')
    const columnsEl = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-columns"]',
    )!
    expect(columnsEl.getAttribute("data-base-ui-swipe-ignore")).toBe("y")

    const hourList = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-column-list"][data-column="hour"]',
    )!
    const periodList = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-column-list"][data-column="period"]',
    )!
    expect(getComputedStyle(hourList).touchAction).toBe("pan-y")
    expect(getComputedStyle(hourList).overscrollBehaviorY).toBe("contain")

    if (hasCdp) {
      await scrollElementTo(hourList, 0, 2)
      expect(hourList.scrollTop).toBe(0)
      await dispatchVerticalSwipeDismiss(hourList)
      await waitMs(250)
      expect(
        document.querySelector('[data-slot="drawer-popup"]'),
      ).not.toBeNull()

      await dispatchVerticalSwipeDismiss(periodList)
      await waitMs(250)
      expect(
        document.querySelector('[data-slot="drawer-popup"]'),
      ).not.toBeNull()

      const header = document.querySelector<HTMLElement>(
        '[data-slot="drawer-header"]',
      )!
      await dispatchVerticalSwipeDismiss(header)
      await waitForPopupClosed()
    }
    await bottomView.unmount()

    // 2. Bottom Drawer swipe handle closes cleanly
    if (hasCdp) {
      const handleView = await render(
        <ResponsiveTimePicker
          responsive={{ base: { surface: "drawer", edge: "bottom" } }}
          defaultOpen
          defaultValue="09:00"
          drawerProps={{ showSwipeHandle: true }}
        >
          <ResponsiveTimePickerTrigger>
            <ResponsiveTimePickerValue />
          </ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerContent>
            <ResponsiveTimePickerHeader>
              <ResponsiveTimePickerTitle>Handle test</ResponsiveTimePickerTitle>
            </ResponsiveTimePickerHeader>
            <ResponsiveTimePickerColumns />
          </ResponsiveTimePickerContent>
        </ResponsiveTimePicker>,
      )
      await waitForPopupSettled('[data-slot="drawer-popup"]')
      const handle = document.querySelector<HTMLElement>(
        '[data-slot="drawer-swipe-handle"]',
      )!
      await dispatchVerticalSwipeDismiss(handle)
      await waitForPopupClosed()
      await handleView.unmount()
    }

    // 3. Right Drawer: vertical drag on Hour stays open; horizontal swipe closes
    const rightView = await render(
      <ResponsiveTimePicker
        responsive={{ base: { surface: "drawer", edge: "right" } }}
        defaultOpen
        defaultValue="09:00"
        hourCycle={24}
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>Right Drawer</ResponsiveTimePickerTitle>
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerColumns />
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )
    const rightPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    expect(rightPopup.getAttribute("data-edge")).toBe("right")

    if (hasCdp) {
      const rightHourList = document.querySelector<HTMLElement>(
        '[data-slot="time-picker-column-list"][data-column="hour"]',
      )!
      await dispatchTouchDrag(rightHourList, 0, -120, {
        steps: 6,
        settleFrames: 4,
      })
      await waitMs(200)
      expect(
        document.querySelector('[data-slot="drawer-popup"]'),
      ).not.toBeNull()

      await dispatchTouchDrag(rightHourList, 240, 0, {
        steps: 8,
        settleFrames: 4,
      })
      await waitForPopupClosed()
    }
    await rightView.unmount()
  })

  it("applies useTouchSafeInitialFocus on touch vs keyboard open for Input and Columns", async () => {
    const hasCdp = await emulateCoarseTouch(390, 844)

    // 1. Touch tap open on Input-in-header Drawer focuses popup, NOT <input>
    const touchView = await render(
      <ResponsiveTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue="09:00"
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>Touch focus</ResponsiveTimePickerTitle>
            <ResponsiveTimePickerInput />
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerColumns />
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )

    if (hasCdp) {
      const triggerEl = document.querySelector<HTMLElement>(
        '[data-time-picker-part="trigger"]',
      )!
      await dispatchTouchTap(triggerEl, { enableTouch: true, settleFrames: 4 })
      const popup = await waitForPopupSettled('[data-slot="drawer-popup"]')
      expect(document.activeElement?.tagName).not.toBe("INPUT")
      expect(
        document.activeElement === popup ||
          popup.contains(document.activeElement),
      ).toBe(true)
    }
    await touchView.unmount()
    await waitForNoEndingOverlays()

    // 2. Keyboard Enter open on Input-in-header Drawer focuses <input>
    await emulateFineDesktop(390, 844)
    const kbInputView = await render(
      <ResponsiveTimePicker
        responsive={{ base: "drawer" }}
        defaultValue="09:00"
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>KB input</ResponsiveTimePickerTitle>
            <ResponsiveTimePickerInput />
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerColumns />
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )
    const kbInputTrigger = document.querySelector<HTMLElement>(
      '[data-time-picker-part="trigger"]',
    )!
    kbInputTrigger.focus()
    await userEvent.keyboard("{Enter}")
    await waitForPopupSettled('[data-slot="drawer-popup"]')
    expect(document.activeElement?.tagName).toBe("INPUT")
    await kbInputView.unmount()
    await waitForNoEndingOverlays()

    // 3. Keyboard Enter open on Columns Drawer focuses first active option
    const kbColView = await render(
      <ResponsiveTimePicker
        responsive={{ base: "drawer" }}
        defaultValue="09:00"
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>KB columns</ResponsiveTimePickerTitle>
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerColumns />
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )
    const kbColTrigger = document.querySelector<HTMLElement>(
      '[data-time-picker-part="trigger"]',
    )!
    kbColTrigger.focus()
    await userEvent.keyboard("{Enter}")
    await waitForPopupSettled('[data-slot="drawer-popup"]')
    expect(document.activeElement?.getAttribute("role")).toBe("option")
    await kbColView.unmount()
  })

  it("enforces 44px coarse targets, adapted Slots scroll-body, and 16px Input externally, in header, and in scroll body", async () => {
    const hasCdp = await emulateCoarseTouch(390, 844)

    // 1. Columns, Presets, Now, Footer & Header Input in Drawer
    const colView = await render(
      <ResponsiveTimePicker
        responsive={{ base: "drawer" }}
        commitMode={{ drawer: "staged" }}
        defaultOpen
        defaultValue="09:00"
        minuteStep={15}
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>
              Coarse targets
            </ResponsiveTimePickerTitle>
            <ResponsiveTimePickerInput />
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerPresets aria-label="Coarse presets">
            <ResponsiveTimePickerPreset value="09:00">
              09:00
            </ResponsiveTimePickerPreset>
          </ResponsiveTimePickerPresets>
          <ResponsiveTimePickerColumns />
          <ResponsiveTimePickerFooter>
            <ResponsiveTimePickerNow className="mr-auto" />
            <ResponsiveTimePickerApply />
          </ResponsiveTimePickerFooter>
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )
    await waitForPopupSettled('[data-slot="drawer-popup"]')

    const colOpt = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-option"]',
    )!
    expect(colOpt.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(colOpt.getBoundingClientRect().width).toBeGreaterThanOrEqual(56)

    const presetBtn = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-preset"]',
    )!
    expect(presetBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    const nowBtn = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-now"]',
    )!
    expect(nowBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    const applyBtn = document.querySelector<HTMLElement>(
      '[data-slot="selection-commit-apply"]',
    )!
    expect(applyBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    const headerInput = document.querySelector<HTMLInputElement>(
      '[data-slot="time-picker-input"] input',
    )!
    if (hasCdp) {
      expect(
        parsePx(getComputedStyle(headerInput).fontSize),
      ).toBeGreaterThanOrEqual(16)
    }
    await colView.unmount()
    await waitForNoEndingOverlays()

    // 2. Adapted Slots (44px) inside ResponsivePickerScrollBody (adapted List 48px + override live in time-picker-webkit.test.tsx)
    const slotsView = await render(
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
            <ResponsiveTimePickerTitle>Adapted Slots</ResponsiveTimePickerTitle>
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerSlots className="grid-cols-2" />
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )
    await waitForPopupSettled('[data-slot="drawer-popup"]')

    expect(
      document.querySelectorAll('[data-slot="responsive-picker-scroll-body"]'),
    ).toHaveLength(1)

    const slotBtn = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-slot"]',
    )!
    expect(slotBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    await slotsView.unmount()
    await waitForNoEndingOverlays()

    // 3. External Input (16px + 44px clock trigger) & ScrollBody Input at tablet >= md (820x1180)
    await emulateCoarseTouch(820, 1180)
    const inputView = await render(
      <ResponsiveTimePicker
        responsive={{ base: "drawer" }}
        defaultOpen
        defaultValue="09:00"
      >
        <ResponsiveTimePickerInput containerClassName="max-w-56" />
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>
              ScrollBody Input
            </ResponsiveTimePickerTitle>
          </ResponsiveTimePickerHeader>
          <ResponsivePickerScrollBody className="p-4">
            <ResponsiveTimePickerInput aria-label="Body time input" />
          </ResponsivePickerScrollBody>
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )
    await waitForPopupSettled('[data-slot="drawer-popup"]')

    const extInput = document.querySelector<HTMLInputElement>(
      '[data-slot="time-picker-input"][data-container="external"] input',
    )!
    const clockTrigger = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-input-trigger"]',
    )!
    const bodyInput = document.querySelector<HTMLInputElement>(
      '[data-slot="responsive-picker-scroll-body"] [data-slot="time-picker-input"] input',
    )!

    if (hasCdp) {
      expect(
        parsePx(getComputedStyle(extInput).fontSize),
      ).toBeGreaterThanOrEqual(16)
      expect(clockTrigger.getBoundingClientRect().width).toBeGreaterThanOrEqual(
        44,
      )
      expect(
        clockTrigger.getBoundingClientRect().height,
      ).toBeGreaterThanOrEqual(44)
      // Tablet >= md coarse pointer keeps 16px inside ResponsivePickerScrollBody (never drops to md:text-sm 14px)
      expect(
        parsePx(getComputedStyle(bodyInput).fontSize),
      ).toBeGreaterThanOrEqual(16)
    }
    await inputView.unmount()
  })

  it("clears safe-area insets and 260px virtual keyboard while keeping Columns and Footer visible", async () => {
    const hasCdp = await emulateCoarseTouch(390, 844)
    if (hasCdp) {
      await emulateSafeAreaInsets({ bottom: 34 })
    }

    const view = await render(
      <ResponsiveTimePicker
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
        commitMode={{ drawer: "staged" }}
        defaultOpen
        defaultValue="09:30"
        minuteStep={15}
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>
              Keyboard clearance
            </ResponsiveTimePickerTitle>
            <ResponsiveTimePickerInput />
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerColumns />
          <ResponsiveTimePickerFooter>
            <ResponsiveTimePickerNow className="mr-auto" />
            <ResponsiveTimePickerApply />
          </ResponsiveTimePickerFooter>
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )

    const popup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const frame = document.querySelector<HTMLElement>(
      '[data-slot="responsive-picker-frame"]',
    )!
    const innerShell = document.querySelector<HTMLElement>(
      '[data-slot="responsive-popover-inner"]',
    )!
    const columns = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-columns"]',
    )!
    const footer = document.querySelector<HTMLElement>(
      '[data-slot="selection-commit-footer"]',
    )!

    // Outer overlay shell neutralizes bottom inset; ResponsivePickerFrame is the sole inset owner
    expect(parsePx(getComputedStyle(innerShell).paddingBottom)).toBe(0)
    if (hasCdp) {
      expect(parsePx(getComputedStyle(frame).paddingBottom)).toBe(34)
    }

    // Virtual keyboard opens at 260px
    popup.style.setProperty("--drawer-keyboard-inset", "260px")
    await nextFrames(3)

    expect(parsePx(getComputedStyle(frame).paddingBottom)).toBe(260)
    const columnsRect = columns.getBoundingClientRect()
    const footerRect = footer.getBoundingClientRect()
    expect(columnsRect.height).toBeGreaterThanOrEqual(120)
    expect(columnsRect.bottom).toBeLessThanOrEqual(844 - 260 + 1)
    expect(footerRect.bottom).toBeLessThanOrEqual(844 - 260 + 1)
    expect(footerRect.height).toBeGreaterThanOrEqual(44)

    await view.unmount()
  })
})

describe("ResponsiveTimePicker isolation, render parity, CSS helpers & demo", () => {
  it("isolates portal and editable keys inside adapted Drawer", async () => {
    await emulateFineDesktop(390, 844)
    const onValueChange = vi.fn()

    function PortalChild() {
      return createPortal(
        <div
          data-testid="rtp-nested-portal"
          className="fixed top-2 left-2 z-50"
        >
          <button type="button" data-testid="rtp-portal-btn">
            Portal action
          </button>
          <input aria-label="Portal text" defaultValue="" />
        </div>,
        document.body,
      )
    }

    const view = await render(
      <ResponsiveTimePicker
        responsive={{ base: "drawer" }}
        defaultOpen
        defaultValue="09:00"
        onValueChange={onValueChange}
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>
              Portal isolation
            </ResponsiveTimePickerTitle>
            <ResponsiveTimePickerInput />
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerColumns>
            <PortalChild />
          </ResponsiveTimePickerColumns>
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )
    await waitForPopupSettled('[data-slot="drawer-popup"]')

    // Editable header input keeps OS keys
    const headerInput = document.querySelector<HTMLInputElement>(
      '[data-slot="time-picker-input"] input',
    )!
    await userEvent.click(headerInput)
    await userEvent.clear(headerInput)
    await userEvent.type(headerInput, "15:45")
    await userEvent.keyboard("{ArrowLeft}{Backspace}3")
    expect(headerInput.value).toBe("15:35")
    expect(onValueChange).not.toHaveBeenCalled()

    // Non-editable button inside React portal does not trigger Columns keyboard roving
    const portalBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="rtp-portal-btn"]',
    )!
    portalBtn.focus()
    await nextFrames(2)
    onValueChange.mockClear()
    await userEvent.keyboard("{ArrowDown}{End}{Enter}")
    expect(onValueChange).not.toHaveBeenCalled()

    const portalInputEl = document.querySelector<HTMLInputElement>(
      '[data-testid="rtp-nested-portal"] input',
    )!
    portalInputEl.focus()
    await userEvent.keyboard("23")
    expect(portalInputEl.value).toBe("23")
    expect(onValueChange).not.toHaveBeenCalled()

    await view.unmount()
  })

  it("supports Base UI render/nativeButton parity and computed-CSS helpers", async () => {
    await emulateFineDesktop(1280, 800)

    const view = await render(
      <main>
        <ResponsiveTimePicker
          responsive={{ base: "drawer", lg: "popover" }}
          defaultValue="10:00"
          min="09:00"
          max="12:00"
          minuteStep={30}
        >
          <ResponsiveTimePickerTrigger
            render={(props) => <span {...props} />}
            nativeButton={false}
          >
            <ResponsiveTimePickerValue />
          </ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerContent>
            <ResponsiveTimePickerHeader>
              <ResponsiveTimePickerTitle
                render={(props) => <h4 {...props} id="custom-rtp-title" />}
              >
                Custom title
              </ResponsiveTimePickerTitle>
              <ResponsiveTimePickerClose
                render={<Button variant="ghost" size="sm" />}
              >
                Dismiss
              </ResponsiveTimePickerClose>
            </ResponsiveTimePickerHeader>
            <ResponsiveTimePickerColumns />
            <ResponsiveTimePickerSlots className="grid-cols-3">
              <ResponsiveTimePickerSlot value="09:00" />
              <ResponsiveTimePickerSlot
                value="10:00"
                render={(props) => <span {...props} />}
                nativeButton={false}
              />
            </ResponsiveTimePickerSlots>
            <ResponsiveTimePickerFooter visibility="always">
              <ResponsiveTimePickerNow className="mr-auto" />
              <Separator
                orientation="vertical"
                data-testid="footer-sep"
                className="h-4 data-vertical:self-center"
              />
              <ResponsiveTimePickerApply />
            </ResponsiveTimePickerFooter>
          </ResponsiveTimePickerContent>
        </ResponsiveTimePicker>
      </main>,
    )

    const customTrigger = document.querySelector<HTMLElement>(
      '[data-time-picker-part="trigger"]',
    )!
    expect(customTrigger.tagName).toBe("SPAN")
    expect(customTrigger.getAttribute("role")).toBe("button")
    expect(customTrigger.getAttribute("type")).toBeNull()

    await userEvent.click(customTrigger)
    const popup = await waitForPopupSettled('[data-slot="popover-content"]')

    // Function-form Title keeps aria-labelledby wired
    expect(popup.querySelector("#custom-rtp-title")).not.toBeNull()

    // Non-button Slot parity
    const customSlot = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-slot"][data-slot-value="10:00"]',
    )!
    expect(customSlot.tagName).toBe("SPAN")
    expect(customSlot.getAttribute("role")).toBe("button")
    expect(customSlot.getAttribute("type")).toBeNull()
    expect(customSlot.getAttribute("aria-pressed")).toBe("true")
    expectVisuallyChecked(customSlot, true)

    // Selected Column option has visible non-transparent fill & unclipped focus ring
    const selectedHour = document.querySelector<HTMLElement>(
      '[data-column="hour"] [data-option-key="10"]',
    )!
    expectVisuallyChecked(selectedHour, true)
    selectedHour.focus()
    expectFocusRingUnclipped(selectedHour, 2)

    // Centered vertical separator in Footer flex row
    const sep = document.querySelector<HTMLElement>(
      '[data-testid="footer-sep"]',
    )!
    expectCenteredVerticalSeparator(sep)

    // Close button dismisses overlay
    await page.getByRole("button", { name: "Dismiss" }).click()
    await waitForPopupClosed()
    await view.unmount()
  })

  it("renders ResponsiveTimePickerDemo cleanly on desktop and 390x844 phone with zero overflow and zero axe violations", async () => {
    await emulateFineDesktop(1280, 800)
    const view = await render(
      <main className="p-4">
        <ResponsiveTimePickerDemo />
      </main>,
    )

    await expect
      .element(
        page.getByRole("heading", {
          name: "3-Surface Staged Columns",
          level: 4,
        }),
      )
      .toBeVisible()
    await expect
      .element(
        page.getByRole("heading", {
          name: "Immediate List (15-min)",
          level: 4,
        }),
      )
      .toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])

    // Phone 390x844: zero horizontal overflow and zero axe violations
    await emulateCoarseTouch(390, 844)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
    expect((await runAxe(document.body)).violations).toEqual([])

    await view.unmount()
  })

  it("preserves overlay Input text on surface swap, bounds 375x548 Columns, and hides immediate Apply/Cancel", async () => {
    await emulateCoarseTouch(375, 548)
    const view = await render(
      <main className="p-2">
        <ResponsiveTimePicker
          responsive={{ base: "drawer", lg: "popover" }}
          commitMode={{ drawer: "staged", native: "immediate" }}
          defaultValue="09:30"
          minuteStep={5}
        >
          <ResponsiveTimePickerTrigger>
            Open responsive
          </ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerContent>
            <ResponsiveTimePickerHeader>
              <ResponsiveTimePickerTitle>Pick time</ResponsiveTimePickerTitle>
            </ResponsiveTimePickerHeader>
            <ResponsiveTimePickerInput aria-label="Surface swap overlay input" />
            <ResponsiveTimePickerColumns />
            <ResponsiveTimePickerFooter visibility="always">
              <ResponsiveTimePickerNow className="me-auto" />
              <ResponsiveTimePickerClear />
              <ResponsiveTimePickerCancel />
              <ResponsiveTimePickerApply />
            </ResponsiveTimePickerFooter>
          </ResponsiveTimePickerContent>
        </ResponsiveTimePicker>
      </main>,
    )

    await page.getByRole("button", { name: "Open responsive" }).click()
    await waitForPopupSettled('[data-slot="drawer-popup"]')

    // QA-T2: column-list never overlaps Footer on 375x548 Drawer
    const footer = document.querySelector<HTMLElement>(
      '[data-slot="selection-commit-footer"]',
    )!
    const colList = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-column-list"]',
    )!
    const footerRect = footer.getBoundingClientRect()
    const colRect = colList.getBoundingClientRect()
    expect(footerRect.bottom).toBeLessThanOrEqual(548 + 1)
    expect(colRect.bottom).toBeLessThanOrEqual(footerRect.top + 1)

    // QA-J4: type unsubmitted "13:45" in Drawer, then resize to Desktop Popover -> text survives
    const drawerInput = document.querySelector<HTMLInputElement>(
      '[aria-label="Surface swap overlay input"]',
    )!
    await userEvent.click(drawerInput)
    await userEvent.clear(drawerInput)
    await userEvent.type(drawerInput, "13:45")
    expect(drawerInput.value).toBe("13:45")

    await emulateFineDesktop(1280, 800)
    await waitForPopupSettled('[data-slot="popover-content"]')

    const popoverInput = document.querySelector<HTMLInputElement>(
      '[aria-label="Surface swap overlay input"]',
    )!
    expect(popoverInput.value).toBe("13:45")

    // QA-T3: immediate-mode Popover hides Apply & Cancel even with Footer visibility="always"
    expect(
      document.querySelector('[data-slot="selection-commit-apply"]'),
    ).toBeNull()
    expect(
      document.querySelector('[data-slot="selection-commit-cancel"]'),
    ).toBeNull()
    expect(
      document.querySelector('[data-slot="selection-commit-clear"]'),
    ).not.toBeNull()

    await view.unmount()
  })
})
