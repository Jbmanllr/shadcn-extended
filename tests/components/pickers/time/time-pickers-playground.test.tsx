import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { TimePickersPlayground } from "../../../../apps/docs/src/playgrounds/time-pickers/time-pickers-playground"
import { runAxe } from "../../../setup/axe"
import {
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  supportsLayoutShiftObserver,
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
      return style.opacity === "1" && popup.getBoundingClientRect().height > 0
    })
    .toBe(true)
  return popup
}

function getDocumentTop(element: Element): number {
  return element.getBoundingClientRect().top + window.scrollY
}

function getDocumentLeft(element: Element): number {
  return element.getBoundingClientRect().left + window.scrollX
}

afterEach(async () => {
  document.documentElement.removeAttribute("dir")
  document.documentElement.classList.remove("dark")
  await resetEmulation()
})

describe("Date & Time Playground", () => {
  it("edits a standalone date and time by segment and updates the serialized values", async () => {
    await emulateFineDesktop(1280, 900)
    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    const form = page.getByRole("form", { name: "Date and time fields" })
    const submitted = () =>
      Object.fromEntries(new FormData(form.element() as HTMLFormElement))
    expect(submitted()).toEqual({ date: "2026-06-15", time: "09:30:00" })
    await form.getByRole("spinbutton", { name: /day/i }).click()
    await userEvent.keyboard("{ArrowUp}")
    await form.getByRole("spinbutton", { name: /minute/i }).click()
    await userEvent.keyboard("{ArrowUp}")
    await expect
      .poll(submitted)
      .toEqual({ date: "2026-06-16", time: "09:31:00" })
  })

  it("edits seconds in the picker and keeps the selected time in a list and a grid", async () => {
    await emulateFineDesktop(1280, 900)
    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    const stage = page.getByTestId("time-playground-stage")
    await stage.getByRole("button", { name: "Seconds" }).click()
    await stage.getByRole("button", { name: "List" }).click()
    await stage.getByTestId("time-picker-trigger").click()
    await waitForPopupSettled()
    await page
      .getByRole("dialog")
      .getByRole("spinbutton", { name: /second/i })
      .click()
    await userEvent.keyboard("{ArrowUp}")
    await page.getByRole("button", { name: "Apply", exact: true }).click()
    await waitForNoEndingOverlays()
    await stage.getByRole("button", { name: "Slots" }).click()
    await expect
      .element(stage.getByTestId("time-picker-trigger"))
      .toHaveTextContent("09:30:01")
  })

  it("keeps staged edits open or applies them on Escape according to the dismissal policy", async () => {
    await emulateFineDesktop(1280, 900)
    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    const stage = page.getByTestId("time-playground-stage")
    const trigger = stage.getByTestId("time-picker-trigger")
    const changeMeetingTime = async () => {
      await trigger.click()
      await waitForPopupSettled()
      await page.getByRole("option", { name: "11:00", exact: true }).click()
      await userEvent.keyboard("{Escape}")
    }
    await stage.getByRole("button", { name: "Prevent dismissal" }).click()
    await changeMeetingTime()
    await nextFrames(2)
    await page.getByRole("button", { name: "Cancel", exact: true }).click()
    await waitForNoEndingOverlays()
    await expect.element(trigger).toHaveTextContent("09:30")
    await stage.getByRole("button", { name: "Apply on dismiss" }).click()
    await changeMeetingTime()
    await waitForNoEndingOverlays()
    await expect.element(trigger).toHaveTextContent("11:00")
  })

  it("keeps the following section stable when a staged range is cleared and cancelled", async () => {
    await emulateFineDesktop(1280, 900)
    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    const stage = page.getByTestId("time-playground-stage")
    const trigger = stage.getByTestId("time-range-picker-trigger")
    const following = page.getByTestId("datetime-playground-stage").element()
    await nextFrames(3)
    const top = getDocumentTop(following)
    const left = getDocumentLeft(trigger.element())
    const original = trigger.element().textContent
    await trigger.click()
    await waitForPopupSettled()
    await page.getByRole("button", { name: "Clear", exact: true }).click()
    await nextFrames(2)
    expect(Math.abs(getDocumentTop(following) - top)).toBeLessThanOrEqual(0.5)
    // Observe CLS while closing via Cancel
    let clsScore = 0
    let observer: PerformanceObserver | undefined
    if (supportsLayoutShiftObserver()) {
      observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & {
            readonly value?: number
          }
          if (typeof shift.value === "number") {
            clsScore += shift.value
          }
        }
      })
      observer.observe({ type: "layout-shift", buffered: false })
    }

    await page.getByRole("button", { name: "Cancel", exact: true }).click()
    await waitForNoEndingOverlays()
    await nextFrames(4)
    observer?.disconnect()
    expect(Math.abs(getDocumentTop(following) - top)).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(getDocumentLeft(trigger.element()) - left),
    ).toBeLessThanOrEqual(0.5)
    expect(trigger.element().textContent).toBe(original)
    expect(clsScore).toBeLessThanOrEqual(0.001)
  })

  it("has 0 px horizontal overflow in RTL across desktop and compact mobile viewports", async () => {
    document.documentElement.dir = "rtl"
    await emulateFineDesktop(1024, 900)

    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    await expect
      .element(page.getByTestId("time-pickers-playground-root"))
      .toBeVisible()
    await expect
      .element(
        page.getByRole("heading", {
          level: 1,
          name: /Date & Time/i,
        }),
      )
      .toBeVisible()
    await nextFrames(3)

    expect(window.innerWidth).toBe(1024)
    const desktopOverflow =
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
    expect(desktopOverflow).toBe(0)

    await page.viewport(375, 812)
    await nextFrames(3)

    await expect
      .element(page.getByTestId("time-pickers-playground-root"))
      .toBeVisible()
    expect(window.innerWidth).toBe(375)
    const mobileOverflow =
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
    expect(mobileOverflow).toBe(0)
  })

  it("shifts DrawerKeyboardShell bottom clearance with OSK simulator, commits staged edits, and preserves draft on Surface Swap", async () => {
    await emulateFineDesktop(1280, 900)

    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    await nextFrames(2)

    // Open composed Time Picker directly in DrawerKeyboardShell on desktop
    await userEvent.click(page.getByTestId("adaptive-time-picker-trigger"))
    const drawerPopup = await waitForPopupSettled('[data-slot="drawer-popup"]')
    const shellInner = drawerPopup.querySelector<HTMLElement>(
      '[data-slot="drawer-keyboard-shell-inner"]',
    )!
    expect(shellInner).not.toBeNull()
    expect(
      drawerPopup.querySelector('[data-slot="drawer-keyboard-shell-body"]'),
    ).not.toBeNull()

    // Baseline 0px OSK inset
    expect(Number.parseFloat(getComputedStyle(shellInner).paddingBottom)).toBe(
      0,
    )

    // Toggle OSK simulator inside open Drawer: 0px -> 280px -> 320px
    const drawerOskGroup = page.getByRole("group", {
      name: "Adaptive Time Picker drawer OSK simulator",
    })
    await userEvent.click(drawerOskGroup.getByRole("button", { name: "280px" }))
    await nextFrames(2)
    expect(
      getComputedStyle(drawerPopup)
        .getPropertyValue("--drawer-keyboard-inset")
        .trim(),
    ).toBe("280px")
    expect(
      Number.parseFloat(getComputedStyle(shellInner).paddingBottom),
    ).toBeGreaterThanOrEqual(280)
    expect(
      document.querySelector('[data-testid="time-playground-osk-badge"]')
        ?.textContent,
    ).toContain("280px")

    await userEvent.click(drawerOskGroup.getByRole("button", { name: "320px" }))
    await nextFrames(2)
    expect(
      getComputedStyle(drawerPopup)
        .getPropertyValue("--drawer-keyboard-inset")
        .trim(),
    ).toBe("320px")
    expect(
      Number.parseFloat(getComputedStyle(shellInner).paddingBottom),
    ).toBeGreaterThanOrEqual(320)

    // Zero axe violations while DrawerKeyboardShell is open with OSK active
    const openAxe = await runAxe(document.body)
    expect(openAxe.violations).toEqual([])

    // Reset OSK to 0px and test Staged Draft + live Surface Swap to Popover
    await userEvent.click(drawerOskGroup.getByRole("button", { name: "0px" }))
    await nextFrames(2)
    expect(Number.parseFloat(getComputedStyle(shellInner).paddingBottom)).toBe(
      0,
    )

    await page.getByRole("option", { name: "17:45" }).click()
    const committed = page.getByTestId("adaptive-time-picker-committed")
    await expect.element(committed).toHaveTextContent("09:30:00")
    await page.getByTestId("adaptive-time-picker-swap-surface").click()
    await waitForPopupSettled('[data-slot="popover-content"]')
    await expect
      .element(page.getByRole("option", { name: "17:45" }))
      .toHaveAttribute("aria-selected", "true")
    await page.getByTestId("adaptive-time-picker-cancel").click()
    await waitForNoEndingOverlays()
    await expect.element(committed).toHaveTextContent("09:30:00")
    await page.getByTestId("adaptive-time-picker-trigger").click()
    await waitForPopupSettled()
    await page.getByRole("option", { name: "12:30" }).click()
    await page.getByTestId("adaptive-time-picker-apply").click()
    await waitForNoEndingOverlays()
    await expect.element(committed).toHaveTextContent("12:30:00")
  })

  it("keeps an incomplete range across drawer and popover and commits both bounds together", async () => {
    await emulateFineDesktop(390, 900)
    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    await page.getByRole("button", { name: "Automatic" }).click()
    await page.getByTestId("adaptive-time-range-picker-trigger").click()
    await waitForPopupSettled()
    await page.getByTestId("adaptive-time-range-picker-clear").click()
    await page
      .getByRole("listbox", { name: "Start time" })
      .getByRole("option", { name: /^0?9:00$/ })
      .click()
    const apply = page.getByTestId("adaptive-time-range-picker-apply")
    await expect.element(apply).toBeDisabled()
    await page.viewport(1100, 900)
    await expect
      .element(page.getByTestId("adaptive-time-range-picker-popover"))
      .toBeVisible()
    await page
      .getByRole("listbox", { name: "End time" })
      .getByRole("option", { name: "10:00" })
      .click()
    await apply.click()
    await waitForNoEndingOverlays()
    await expect
      .element(page.getByTestId("adaptive-time-range-picker-committed"))
      .toHaveTextContent("09:00 – 10:00")
  })

  it("rejects a nonexistent clock time and leaves the submitted instant unchanged", async () => {
    await emulateFineDesktop(1280, 900)
    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    await page.getByRole("button", { name: "Missing hour" }).click()
    await page.getByTestId("datetime-trigger").click()
    await waitForPopupSettled()
    const dialog = page.getByRole("dialog")
    const slot = dialog.getByRole("option", { name: /^0?2:30$/ })
    await expect.element(slot).toHaveAttribute("aria-disabled", "true")
    await dialog.getByRole("spinbutton", { name: /hour/i }).click()
    await userEvent.keyboard("{ArrowUp}")
    await expect
      .element(dialog.getByRole("button", { name: "Apply" }))
      .toBeDisabled()
    expect(dialog.element().textContent).toContain("does not exist")
    await dialog.getByRole("button", { name: "Cancel" }).click()
    await waitForNoEndingOverlays()
    await expect
      .element(page.getByTestId("datetime-instant"))
      .toHaveTextContent("2026-03-29T00:30:00.000Z")
  })

  it("can pick the second occurrence of a repeated hour without changing the displayed wall time", async () => {
    await emulateFineDesktop(1280, 900)
    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    const instant = page.getByTestId("adaptive-datetime-picker-committed")
    await expect.element(instant).toHaveTextContent("2026-10-25T00:30:00.000Z")
    await page.getByTestId("adaptive-datetime-picker-trigger").click()
    await waitForPopupSettled()
    await page.getByRole("button", { name: /Second \(/ }).click()
    expect((await runAxe(document.body)).violations).toEqual([])
    await page.getByTestId("adaptive-datetime-picker-apply").click()
    await waitForNoEndingOverlays()
    await expect.element(instant).toHaveTextContent("2026-10-25T01:30:00.000Z")
    expect(
      page.getByTestId("adaptive-datetime-picker-trigger").element()
        .textContent,
    ).toContain("02:30")
  })
})
