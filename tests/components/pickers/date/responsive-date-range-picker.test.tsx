import { useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { startOfMonth } from "date-fns/startOfMonth"
import { subDays } from "date-fns/subDays"
import type { DateRange } from "react-day-picker"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDatePicker,
  ResponsiveDatePickerCalendar,
  ResponsiveDatePickerContent,
  ResponsiveDatePickerTrigger,
  ResponsiveDatePickerValue,
} from "@/components/ui/responsive-date-picker"
import {
  ResponsiveDateRangePicker,
  ResponsiveDateRangePickerApply,
  ResponsiveDateRangePickerCalendar,
  ResponsiveDateRangePickerCancel,
  ResponsiveDateRangePickerClear,
  ResponsiveDateRangePickerContent,
  ResponsiveDateRangePickerFooter,
  ResponsiveDateRangePickerHeader,
  ResponsiveDateRangePickerPreset,
  ResponsiveDateRangePickerPresets,
  ResponsiveDateRangePickerReset,
  ResponsiveDateRangePickerTitle,
  ResponsiveDateRangePickerTrigger,
  ResponsiveDateRangePickerValue,
} from "@/components/ui/responsive-date-range-picker"
import { ResponsiveDateRangePickerDemo } from "../../../../registry/base/examples/pickers/responsive-date-range-picker-demo"
import { runAxe } from "../../../setup/axe"
import { nextFrames, resetEmulation } from "../../../setup/browser-helpers"

function getMonthCaptions(): string[] {
  return Array.from(document.querySelectorAll(".rdp-caption_label")).map(
    (el) => el.textContent?.trim() ?? "",
  )
}

function findDayButton(
  dayNumber: string,
  monthIndex = 0,
): HTMLButtonElement | undefined {
  const months = document.querySelectorAll('[data-slot="calendar"] .rdp-month')
  const scope = months[monthIndex] ?? document
  return Array.from(
    scope.querySelectorAll<HTMLButtonElement>("button[data-day]"),
  ).find((btn) => {
    const isOutside =
      btn.closest("td")?.classList.contains("rdp-outside") ?? false
    return !isOutside && btn.textContent?.trim() === dayNumber
  })
}

async function waitForPopupOpacity(selector: string): Promise<void> {
  await expect
    .poll(() => {
      const el = document.querySelector<HTMLElement>(selector)
      return el ? getComputedStyle(el).opacity : "0"
    })
    .toBe("1")
}

function spyOnDayDataFormatCalls() {
  const originalDescriptor = Object.getOwnPropertyDescriptor(
    Intl.DateTimeFormat.prototype,
    "format",
  )!
  const formatGetter = originalDescriptor.get!
  let count = 0
  Object.defineProperty(Intl.DateTimeFormat.prototype, "format", {
    configurable: true,
    enumerable: originalDescriptor.enumerable,
    get(this: Intl.DateTimeFormat) {
      const bound = formatGetter.call(this) as (date?: Date | number) => string
      if (this.resolvedOptions().dateStyle === undefined) {
        return (date?: Date | number) => {
          count += 1
          return bound(date)
        }
      }
      return bound
    },
  })
  return {
    get count() {
      return count
    },
    reset() {
      count = 0
    },
    restore() {
      Object.defineProperty(
        Intl.DateTimeFormat.prototype,
        "format",
        originalDescriptor,
      )
    },
  }
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
})

describe("ResponsiveDateRangePicker", () => {
  it("adapts numberOfMonths (2 on popover <-> 1 on drawer/sheet) across live Breakpoint resize while preserving lifted month, in-progress selection, and axe-core compliance", async () => {
    await page.viewport(1280, 800)

    const view = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
        defaultMonth={new Date(2026, 6, 1)}
        drawerProps={{ showSwipeHandle: false }}
        sheetProps={{ disablePointerDismissal: false }}
      >
        <ResponsiveDateRangePickerTrigger
          render={<Button variant="outline" />}
          data-testid="range-trigger"
        >
          <ResponsiveDateRangePickerValue placeholder="Select range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerTitle>
              Date range
            </ResponsiveDateRangePickerTitle>
          </ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerCalendar />
          <ResponsiveDateRangePickerFooter />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() => document.querySelectorAll(".rdp-month").length)
      .toBe(2)
    await waitForPopupOpacity('[data-slot="popover-content"]')

    // Confirm 2 months rendered side-by-side: July 2026 and August 2026
    expect(getMonthCaptions()).toEqual(["July 2026", "August 2026"])
    const popoverMonths = Array.from(
      document.querySelectorAll<HTMLElement>(".rdp-month"),
    )
    expect(popoverMonths[0]!.getBoundingClientRect().right).toBeLessThanOrEqual(
      popoverMonths[1]!.getBoundingClientRect().left + 2,
    )

    // Navigate forward 1 month -> August 2026 + September 2026
    const nextMonthBtn =
      document.querySelector<HTMLButtonElement>(".rdp-button_next")
    expect(nextMonthBtn).not.toBeNull()
    await userEvent.click(nextMonthBtn!)
    await expect
      .poll(() => getMonthCaptions())
      .toEqual(["August 2026", "September 2026"])

    // Start an in-progress half-range selection on August 10
    // (react-day-picker v10 marks a single-endpoint half-range with `selected` / `data-selected-single="true"`)
    const aug10 = findDayButton("10", 0)
    expect(aug10).toBeDefined()
    await userEvent.click(aug10!)
    await expect
      .poll(() => findDayButton("10", 0)?.getAttribute("data-selected-single"))
      .toBe("true")

    const popoverAxe = await runAxe()
    expect(popoverAxe.violations).toEqual([])

    // Live resize to Drawer (390x844): adapts to 1 month, preserves August 2026 + in-progress Aug 10, respects drawerProps.showSwipeHandle=false
    await page.viewport(390, 844)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-calendar"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")
    await expect
      .poll(() => document.querySelectorAll(".rdp-month").length)
      .toBe(1)
    await waitForPopupOpacity('[data-slot="drawer-popup"]')

    expect(getMonthCaptions()).toEqual(["August 2026"])
    expect(findDayButton("10", 0)?.getAttribute("data-selected-single")).toBe(
      "true",
    )
    expect(document.querySelector('[data-slot="drawer-popup"]')).not.toBeNull()
    expect(
      document.querySelector("[data-date-range-picker-content]"),
    ).not.toBeNull()

    const drawerAxe = await runAxe()
    expect(drawerAxe.violations).toEqual([])

    // Live resize to Sheet (800x800): stays 1 month, preserves August 2026 + in-progress Aug 10
    await page.viewport(800, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-calendar"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")
    await expect
      .poll(() => document.querySelectorAll(".rdp-month").length)
      .toBe(1)
    await waitForPopupOpacity('[data-slot="sheet-content"]')

    expect(getMonthCaptions()).toEqual(["August 2026"])
    expect(findDayButton("10", 0)?.getAttribute("data-selected-single")).toBe(
      "true",
    )

    const sheetAxe = await runAxe()
    expect(sheetAxe.violations).toEqual([])

    // Select an end date while on Sheet ("staged") -> creates staged draft, then resize back to Popover:
    // - Adapts back to 2 months ([August 2026, September 2026])
    // - Surface-swap latch keeps mode="staged" so footer stays visible and draft is preserved
    const aug15 = findDayButton("15", 0)
    expect(aug15).toBeDefined()
    await userEvent.click(aug15!)
    await expect
      .poll(() => findDayButton("15", 0)?.getAttribute("data-range-end"))
      .toBe("true")

    await page.viewport(1280, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-calendar"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("popover")
    await expect
      .poll(() => document.querySelectorAll(".rdp-month").length)
      .toBe(2)

    expect(getMonthCaptions()).toEqual(["August 2026", "September 2026"])
    expect(findDayButton("10", 0)?.getAttribute("data-range-start")).toBe(
      "true",
    )
    expect(findDayButton("15", 0)?.getAttribute("data-range-end")).toBe("true")
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).not.toBeNull()

    await view.unmount()
  })

  it("guards transient half-ranges on popover immediate mode without firing onValueChange, closing, or flashing Footer; Escape discards and second click commits once", async () => {
    await page.viewport(1280, 800)
    const committedInitial: DateRange = {
      from: new Date(2026, 6, 5),
      to: new Date(2026, 6, 8),
    }
    const onValueChange = vi.fn()

    const view = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={committedInitial}
        defaultMonth={new Date(2026, 6, 1)}
        locale={{ code: "en-US" }}
        onValueChange={onValueChange}
      >
        <ResponsiveDateRangePickerTrigger
          render={<Button variant="outline" />}
          data-testid="imm-range-trigger"
        >
          <ResponsiveDateRangePickerValue placeholder="Pick range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerCalendar />
          <ResponsiveDateRangePickerFooter />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    const initialTriggerText = page
      .getByTestId("imm-range-trigger")
      .element().textContent

    // Open popover
    await page.getByTestId("imm-range-trigger").click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).toBeNull()

    // Click first date (July 12): resetOnSelect=true starts transient half-range { from: July 12, to: undefined }
    const jul12 = findDayButton("12", 0)
    expect(jul12).toBeDefined()
    await userEvent.click(jul12!)

    // Preview updates in calendar, but NO onValueChange, NO close, NO footer flash, NO trigger text change
    await expect
      .poll(() => findDayButton("12", 0)?.getAttribute("data-selected-single"))
      .toBe("true")
    expect(onValueChange).not.toHaveBeenCalled()
    expect(document.querySelector('[data-slot="calendar"]')).not.toBeNull()
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).toBeNull()
    expect(page.getByTestId("imm-range-trigger").element().textContent).toBe(
      initialTriggerText,
    )

    // Escape discards transient half-range and restores committed range (July 5-8)
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .toBeNull()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(page.getByTestId("imm-range-trigger").element().textContent).toBe(
      initialTriggerText,
    )

    // Reopen -> committed July 5-8 is restored (July 12 discarded)
    await page.getByTestId("imm-range-trigger").click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()
    expect(findDayButton("5", 0)?.getAttribute("data-range-start")).toBe("true")
    expect(findDayButton("8", 0)?.getAttribute("data-range-end")).toBe("true")
    expect(
      findDayButton("12", 0)?.getAttribute("data-selected-single"),
    ).not.toBe("true")

    // Click July 12 (start), then July 19 (end) -> commits ONCE and closes cleanly
    await userEvent.click(findDayButton("12", 0)!)
    await expect
      .poll(() => findDayButton("12", 0)?.getAttribute("data-selected-single"))
      .toBe("true")
    expect(onValueChange).not.toHaveBeenCalled()
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).toBeNull()

    await userEvent.click(findDayButton("19", 0)!)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    const committedNext = onValueChange.mock.calls[0]?.[0] as DateRange
    expect(committedNext.from?.getDate()).toBe(12)
    expect(committedNext.to?.getDate()).toBe(19)

    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .toBeNull()
    const expectedFormatted = new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
    }).formatRange(committedNext.from!, committedNext.to!)
    expect(page.getByTestId("imm-range-trigger").element().textContent).toBe(
      expectedFormatted,
    )

    await view.unmount()
  })

  it("enforces staged commit integrity on Drawer and Sheet across half-ranges, Clear, Reset, dismissPolicy=commit, and Apply", async () => {
    // 1. Drawer (390x844) with dismissPolicy="commit"
    await page.viewport(390, 844)
    const initialRange: DateRange = {
      from: new Date(2026, 6, 5),
      to: new Date(2026, 6, 8),
    }
    const onValueChange = vi.fn()
    const onCancel = vi.fn()

    const drawerView = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultValue={initialRange}
        defaultMonth={new Date(2026, 6, 1)}
        dismissPolicy="commit"
        onValueChange={onValueChange}
        onCancel={onCancel}
      >
        <ResponsiveDateRangePickerTrigger
          render={<Button variant="outline" />}
          data-testid="staged-range-trigger"
        >
          <ResponsiveDateRangePickerValue placeholder="Empty range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerTitle>
              Select range
            </ResponsiveDateRangePickerTitle>
          </ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerCalendar />
          <ResponsiveDateRangePickerFooter>
            <ResponsiveDateRangePickerClear>
              Clear
            </ResponsiveDateRangePickerClear>
            <ResponsiveDateRangePickerReset>
              Reset
            </ResponsiveDateRangePickerReset>
            <ResponsiveDateRangePickerCancel>
              Cancel
            </ResponsiveDateRangePickerCancel>
            <ResponsiveDateRangePickerApply>
              Apply
            </ResponsiveDateRangePickerApply>
          </ResponsiveDateRangePickerFooter>
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await page.getByTestId("staged-range-trigger").click()
    await expect
      .poll(() =>
        document.querySelector('[data-slot="selection-commit-footer"]'),
      )
      .not.toBeNull()
    await waitForPopupOpacity('[data-slot="drawer-popup"]')

    // Click July 14 -> incomplete half-range: Apply disabled, Clear enabled
    await userEvent.click(findDayButton("14", 0)!)
    await expect
      .poll(
        () =>
          document.querySelector<HTMLButtonElement>(
            '[data-slot="selection-commit-apply"]',
          )?.disabled,
      )
      .toBe(true)
    const clearBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-clear"]',
    )!
    expect(clearBtn.disabled).toBe(false)
    expect(onValueChange).not.toHaveBeenCalled()

    // Dismiss via Escape under dismissPolicy="commit" -> falls back to "discard" (never commits incomplete half-range!)
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'), {
        timeout: 2000,
      })
      .toBeNull()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalledTimes(1)

    // Reopen -> pick half-range (July 14), click Clear (works when !required), then Reset
    await page.getByTestId("staged-range-trigger").click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()
    await waitForPopupOpacity('[data-slot="drawer-popup"]')

    await userEvent.click(findDayButton("14", 0)!)
    await expect
      .poll(
        () =>
          document.querySelector<HTMLButtonElement>(
            '[data-slot="selection-commit-apply"]',
          )?.disabled,
      )
      .toBe(true)

    const clearBtn2 = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-clear"]',
    )!
    expect(clearBtn2.disabled).toBe(false)
    await userEvent.click(clearBtn2)
    // Draft is now undefined (valid when !required): Drawer stays open, Clear disabled, Apply enabled
    expect(document.querySelector('[data-slot="calendar"]')).not.toBeNull()
    await expect.poll(() => clearBtn2.disabled).toBe(true)
    const applyBtn2 = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-apply"]',
    )!
    expect(applyBtn2.disabled).toBe(false)

    // Reset restores defaultValue baseline (July 5-8) without closing
    const resetBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-reset"]',
    )!
    await userEvent.click(resetBtn)
    await expect.poll(() => resetBtn.disabled).toBe(true)
    expect(findDayButton("5", 0)?.getAttribute("data-range-start")).toBe("true")
    expect(findDayButton("8", 0)?.getAttribute("data-range-end")).toBe("true")

    // Pick complete range July 14 -> July 21 -> enables Apply and commits atomically
    await userEvent.click(findDayButton("14", 0)!)
    await expect.poll(() => applyBtn2.disabled).toBe(true)
    await userEvent.click(findDayButton("21", 0)!)
    await expect.poll(() => applyBtn2.disabled).toBe(false)

    await userEvent.click(applyBtn2)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    const applied = onValueChange.mock.calls[0]?.[0] as DateRange
    expect(applied.from?.getDate()).toBe(14)
    expect(applied.to?.getDate()).toBe(21)

    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'), {
        timeout: 2000,
      })
      .toBeNull()

    await drawerView.unmount()

    // 2. Sheet (800x800) with required={true}: defaults to staged, Clear stays disabled when required, half-range disables Apply, complete range commits
    await page.viewport(800, 800)
    const onSheetChange = vi.fn()
    const sheetView = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
        required
        defaultMonth={new Date(2026, 6, 1)}
        onValueChange={onSheetChange}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Required range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerTitle>
              Required period
            </ResponsiveDateRangePickerTitle>
          </ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerCalendar />
          <ResponsiveDateRangePickerFooter />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() =>
        document.querySelector('[data-slot="selection-commit-footer"]'),
      )
      .not.toBeNull()
    await waitForPopupOpacity('[data-slot="sheet-content"]')

    const sheetApply = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-apply"]',
    )!
    const sheetClear = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-clear"]',
    )!

    // Empty when required -> Apply disabled, Clear disabled
    expect(sheetApply.disabled).toBe(true)
    expect(sheetClear.disabled).toBe(true)

    // Half-range -> Apply still disabled, Clear STILL disabled because required=true
    await userEvent.click(findDayButton("10", 0)!)
    await expect
      .poll(() => findDayButton("10", 0)?.getAttribute("data-selected-single"))
      .toBe("true")
    expect(sheetApply.disabled).toBe(true)
    expect(sheetClear.disabled).toBe(true)

    // Complete range -> Apply enabled, commits once
    await userEvent.click(findDayButton("16", 0)!)
    await expect.poll(() => sheetApply.disabled).toBe(false)
    expect(sheetClear.disabled).toBe(true)
    await userEvent.click(sheetApply)

    expect(onSheetChange).toHaveBeenCalledTimes(1)
    const sheetCommitted = onSheetChange.mock.calls[0]?.[0] as DateRange
    expect(sheetCommitted.from?.getDate()).toBe(10)
    expect(sheetCommitted.to?.getDate()).toBe(16)

    await sheetView.unmount()
  })

  it("evaluates lazy timeZone Presets, aligns retroactive presets on 2-month popover, and adapts layout across popover/Drawer/Sheet", async () => {
    await page.viewport(1280, 800)
    // 2026-07-15T23:30:00Z is July 16, 2026 in Asia/Tokyo (+09:00)
    const fixedInstant = new Date("2026-07-15T23:30:00.000Z")
    const onValueChange = vi.fn()

    const view = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
        defaultMonth={new Date("2026-07-01T00:00:00.000+09:00")}
        timeZone="Asia/Tokyo"
        today={fixedInstant}
        commitMode="staged"
        onValueChange={onValueChange}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerTitle>
              Presets
            </ResponsiveDateRangePickerTitle>
          </ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerPresets aria-label="Range presets">
            <ResponsiveDateRangePickerPreset
              data-testid="preset-last-7"
              value={(today) => ({ from: subDays(today, 6), to: today })}
            >
              Last 7 days
            </ResponsiveDateRangePickerPreset>
            <ResponsiveDateRangePickerPreset
              data-testid="preset-this-month"
              value={(today) => ({ from: startOfMonth(today), to: today })}
            >
              This month
            </ResponsiveDateRangePickerPreset>
          </ResponsiveDateRangePickerPresets>
          <ResponsiveDateRangePickerCalendar />
          <ResponsiveDateRangePickerFooter />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() => document.querySelector('[data-slot="date-picker-presets"]'))
      .not.toBeNull()
    expect(getMonthCaptions()).toEqual(["July 2026", "August 2026"])

    // Popover default sidebar layout
    const popoverPresets = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-presets"]',
    )!
    expect(popoverPresets.getAttribute("data-presets-layout")).toBe("side")

    // Click retroactive same-month preset "Last 7 days" (July 10-16 in Asia/Tokyo):
    // On 2-month popover, visible window aligns to [June 2026, July 2026] ([M-1, M])!
    await page.getByTestId("preset-last-7").click()
    await expect
      .element(page.getByTestId("preset-last-7"))
      .toHaveAttribute("aria-current", "true")
    await expect
      .element(page.getByTestId("preset-last-7"))
      .toHaveAttribute("data-active", "true")
    await expect
      .poll(() => getMonthCaptions())
      .toEqual(["June 2026", "July 2026"])

    // Commit to verify Asia/Tokyo resolved July 10 -> July 16 (not UTC July 9 -> July 15)
    await userEvent.click(
      document.querySelector<HTMLButtonElement>(
        '[data-slot="selection-commit-apply"]',
      )!,
    )
    expect(onValueChange).toHaveBeenCalledTimes(1)
    const tokyoRange = onValueChange.mock.calls[0]?.[0] as DateRange
    expect(tokyoRange.from?.getDate()).toBe(10)
    expect(tokyoRange.to?.getDate()).toBe(16)

    await view.unmount()

    // Verify Presets layout adaptation: vertical Drawer (rail + swipe-ignore="x") -> Sheet (wrap) -> lateral Drawer (wrap)
    await page.viewport(390, 844)
    const layoutView = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
        defaultMonth={new Date(2026, 6, 1)}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerTitle>
              Layout presets
            </ResponsiveDateRangePickerTitle>
          </ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerPresets aria-label="Range presets">
            <ResponsiveDateRangePickerPreset
              value={(today) => ({ from: subDays(today, 6), to: today })}
            >
              Last 7 days
            </ResponsiveDateRangePickerPreset>
            <ResponsiveDateRangePickerPreset
              value={(today) => ({ from: subDays(today, 29), to: today })}
            >
              Last 30 days
            </ResponsiveDateRangePickerPreset>
          </ResponsiveDateRangePickerPresets>
          <ResponsiveDateRangePickerCalendar />
          <ResponsiveDateRangePickerFooter />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-presets"]')
          ?.getAttribute("data-presets-layout"),
      )
      .toBe("rail")
    const drawerPresets = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-presets"]',
    )!
    expect(drawerPresets.getAttribute("data-base-ui-swipe-ignore")).toBe("x")

    await page.viewport(800, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-presets"]')
          ?.getAttribute("data-presets-layout"),
      )
      .toBe("wrap")
    const sheetPresets = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-presets"]',
    )!
    expect(sheetPresets.hasAttribute("data-base-ui-swipe-ignore")).toBe(false)

    await layoutView.unmount()

    // Lateral Drawer (edge="right") resolves to "wrap"
    await page.viewport(390, 844)
    const lateralView = await render(
      <ResponsiveDateRangePicker
        responsive={{
          base: { surface: "drawer", edge: "right" },
          lg: "popover",
        }}
        defaultOpen
        defaultMonth={new Date(2026, 6, 1)}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerTitle>
              Lateral
            </ResponsiveDateRangePickerTitle>
          </ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerPresets>
            <ResponsiveDateRangePickerPreset
              value={(today) => ({ from: subDays(today, 6), to: today })}
            >
              Last 7 days
            </ResponsiveDateRangePickerPreset>
          </ResponsiveDateRangePickerPresets>
          <ResponsiveDateRangePickerCalendar />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-presets"]')
          ?.getAttribute("data-presets-layout"),
      )
      .toBe("wrap")
    expect(
      document
        .querySelector('[data-slot="date-picker-presets"]')
        ?.hasAttribute("data-base-ui-swipe-ignore"),
    ).toBe(false)

    await lateralView.unmount()
  })

  it("hydrates SSR HTML with zero warnings and renders ResponsiveDateRangePickerDemo cleanly on desktop and mobile with zero axe-core violations", async () => {
    // 1. Zero-warning client hydration matching renderToString SSR HTML
    await page.viewport(1440, 900)
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const ssrElement = (
      <ResponsiveDateRangePicker
        defaultValue={{
          from: new Date("2026-07-10T12:00:00.000Z"),
          to: new Date("2026-07-18T12:00:00.000Z"),
        }}
        locale={{ code: "en-US" }}
        timeZone="UTC"
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Select date range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerCalendar />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>
    )

    const container = document.createElement("div")
    container.innerHTML = renderToString(ssrElement)
    document.body.appendChild(container)

    const root = hydrateRoot(container, ssrElement)
    await nextFrames(4)
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    root.unmount()
    container.remove()
    errorSpy.mockRestore()
    warnSpy.mockRestore()

    // 2. Runnable ResponsiveDateRangePickerDemo at desktop 1440x900
    await page.viewport(1440, 900)
    const desktopDemo = await render(<ResponsiveDateRangePickerDemo />)
    const desktopTrigger = document.querySelector<HTMLButtonElement>(
      "[data-date-range-picker-trigger]",
    )!
    expect(desktopTrigger).not.toBeNull()
    await userEvent.click(desktopTrigger)
    await expect
      .poll(() => document.querySelectorAll(".rdp-month").length)
      .toBe(2)
    await waitForPopupOpacity('[data-slot="popover-content"]')

    const desktopAxe = await runAxe()
    expect(desktopAxe.violations).toEqual([])

    // Select "Last 7 days" preset on desktop (immediate commit + close)
    const last7Btn = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="date-picker-preset"]',
      ),
    ).find((btn) => btn.textContent?.trim() === "Last 7 days")
    expect(last7Btn).toBeDefined()
    await userEvent.click(last7Btn!)
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .toBeNull()
    expect(desktopTrigger.textContent).not.toContain("Select date range")

    await desktopDemo.unmount()

    // 3. Runnable ResponsiveDateRangePickerDemo at phone 390x844 (Drawer, 1 month, staged commit)
    await page.viewport(390, 844)
    const mobileDemo = await render(<ResponsiveDateRangePickerDemo />)
    const mobileTrigger = document.querySelector<HTMLButtonElement>(
      "[data-date-range-picker-trigger]",
    )!
    await userEvent.click(mobileTrigger)
    await expect
      .poll(() => document.querySelectorAll(".rdp-month").length)
      .toBe(1)
    await waitForPopupOpacity('[data-slot="drawer-popup"]')
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).not.toBeNull()

    const mobileAxe = await runAxe()
    expect(mobileAxe.violations).toEqual([])

    // Click "This month" preset -> stays open in staged mode until Apply
    const thisMonthBtn = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="date-picker-preset"]',
      ),
    ).find((btn) => btn.textContent?.trim() === "This month")
    expect(thisMonthBtn).toBeDefined()
    await userEvent.click(thisMonthBtn!)
    expect(document.querySelector('[data-slot="calendar"]')).not.toBeNull()

    const mobileApply = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-apply"]',
    )!
    expect(mobileApply.disabled).toBe(false)
    await userEvent.click(mobileApply)
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'), {
        timeout: 2000,
      })
      .toBeNull()
    expect(mobileTrigger.textContent).not.toContain("Select date range")

    await mobileDemo.unmount()
  })

  it("honors consumer onOpenChange veto, preserves explicit labels, and applies bottom clearance once via ResponsivePickerFrame on Drawer and Sheet", async () => {
    await page.viewport(390, 844)
    const onValueChange = vi.fn()
    const onCancel = vi.fn()

    const view = await render(
      <ResponsiveDateRangePicker
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: { surface: "sheet", edge: "bottom" },
          lg: "popover",
        }}
        defaultOpen
        defaultValue={{
          from: new Date(2026, 6, 5),
          to: new Date(2026, 6, 8),
        }}
        defaultMonth={new Date(2026, 6, 1)}
        today={new Date(2026, 6, 15)}
        onValueChange={onValueChange}
        onCancel={onCancel}
        onOpenChange={(nextOpen, details) => {
          if (!nextOpen) {
            details.cancel()
          }
        }}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerTitle>
              Range clearance
            </ResponsiveDateRangePickerTitle>
          </ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerCalendar
            labels={{
              labelDayButton: (date, modifiers) =>
                `Day ${date.getDate()}${modifiers.selected ? " chosen" : ""}`,
            }}
          />
          <ResponsiveDateRangePickerFooter />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .not.toBeNull()
    await waitForPopupOpacity('[data-slot="drawer-popup"]')

    // Explicit consumer labels.labelDayButton is honored and passes axe-core
    expect(findDayButton("5", 0)?.getAttribute("aria-label")).toBe(
      "Day 5 chosen",
    )
    expect(findDayButton("15", 0)?.getAttribute("aria-label")).toBe("Day 15")

    // Single bottom clearance under --drawer-keyboard-inset: 160px owned by ResponsivePickerFrame
    const drawerPopup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )!
    const drawerInner = document.querySelector<HTMLElement>(
      '[data-slot="responsive-popover-inner"]',
    )!
    const drawerFrame = document.querySelector<HTMLElement>(
      "[data-responsive-picker-frame]",
    )!
    const drawerFooter = document.querySelector<HTMLElement>(
      '[data-slot="selection-commit-footer"]',
    )!
    const baseFooterPadding = Number.parseFloat(
      getComputedStyle(drawerFooter).paddingBottom,
    )
    drawerPopup.style.setProperty("--drawer-keyboard-inset", "160px")
    await nextFrames(2)
    expect(getComputedStyle(drawerInner).paddingBottom).toBe("0px")
    expect(
      Number.parseFloat(getComputedStyle(drawerFrame).paddingBottom),
    ).toBeCloseTo(160, 1)
    expect(
      Number.parseFloat(getComputedStyle(drawerFooter).paddingBottom),
    ).toBeCloseTo(baseFooterPadding, 1)

    // Modify staged draft and press Escape while consumer vetoes close:
    // Drawer stays open and dirty draft is neither discarded nor committed
    await userEvent.click(findDayButton("12", 0)!)
    await userEvent.click(findDayButton("19", 0)!)
    await expect
      .poll(() => findDayButton("19", 0)?.getAttribute("data-range-end"))
      .toBe("true")
    await userEvent.keyboard("{Escape}")
    await nextFrames(4)
    expect(document.querySelector('[data-slot="calendar"]')).not.toBeNull()
    expect(onCancel).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(findDayButton("12", 0)?.getAttribute("data-range-start")).toBe(
      "true",
    )
    expect(findDayButton("19", 0)?.getAttribute("data-range-end")).toBe("true")

    const drawerAxe = await runAxe()
    expect(drawerAxe.violations).toEqual([])

    // Resize to bottom Sheet: outer popover-inner neutralizes bottom padding
    await page.viewport(800, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-calendar"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")
    await waitForPopupOpacity('[data-slot="sheet-content"]')
    const sheetInner = document.querySelector<HTMLElement>(
      '[data-slot="responsive-popover-inner"]',
    )!
    expect(sheetInner.getAttribute("data-edge")).toBe("bottom")
    expect(getComputedStyle(sheetInner).paddingBottom).toBe("0px")

    const sheetAxe = await runAxe()
    expect(sheetAxe.violations).toEqual([])

    await view.unmount()
  })

  it("restores controlled resetValue in immediate mode without double announcement while required disables Clear", async () => {
    await page.viewport(1280, 800)
    const onValueChange = vi.fn()
    const baseline: DateRange = {
      from: new Date(2026, 6, 5),
      to: new Date(2026, 6, 8),
    }

    function ControlledRangeResetHarness() {
      const [range, setRange] = useState<DateRange | undefined>({
        from: new Date(2026, 6, 14),
        to: new Date(2026, 6, 19),
      })
      return (
        <ResponsiveDateRangePicker
          responsive={{ base: "drawer", lg: "popover" }}
          required
          value={range}
          resetValue={baseline}
          defaultMonth={new Date(2026, 6, 1)}
          onValueChange={(next) => {
            setRange(next)
            onValueChange(next)
          }}
          getSelectionAnnouncement={(r) =>
            r?.from && r.to
              ? `Range:${r.from.getDate()}-${r.to.getDate()}`
              : "Empty"
          }
        >
          <ResponsiveDateRangePickerTrigger
            render={<Button variant="outline" />}
            data-testid="range-reset-trigger"
          >
            <ResponsiveDateRangePickerValue />
          </ResponsiveDateRangePickerTrigger>
          <ResponsiveDateRangePickerContent>
            <ResponsiveDateRangePickerCalendar />
            <ResponsiveDateRangePickerFooter visibility="always">
              <ResponsiveDateRangePickerClear />
              <ResponsiveDateRangePickerReset />
            </ResponsiveDateRangePickerFooter>
          </ResponsiveDateRangePickerContent>
        </ResponsiveDateRangePicker>
      )
    }

    const view = await render(<ControlledRangeResetHarness />)
    await page.getByTestId("range-reset-trigger").click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()

    const clearBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-clear"]',
    )!
    const resetBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-reset"]',
    )!
    const liveRegion = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-live-region"]',
    )!

    expect(clearBtn.disabled).toBe(true)
    expect(resetBtn.disabled).toBe(false)

    await userEvent.click(resetBtn)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange.mock.calls[0]?.[0]?.from?.getDate()).toBe(5)
    expect(onValueChange.mock.calls[0]?.[0]?.to?.getDate()).toBe(8)
    expect(resetBtn.disabled).toBe(true)
    expect(document.querySelector('[data-slot="calendar"]')).not.toBeNull()
    expect(liveRegion.getAttribute("data-announcement-seq")).toBe("1")
    expect(liveRegion.textContent).toBe("Range:5-8")

    await view.unmount()
  })

  it("announces immediate-mode half-range Clear and half-range Preset once without double-announcing complete presets (F-16)", async () => {
    await page.viewport(1280, 800)
    const onValueChange = vi.fn()

    const view = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultOpen
        defaultMonth={new Date(2026, 6, 1)}
        today={new Date(2026, 6, 15)}
        closeOnSelect={false}
        onValueChange={onValueChange}
        getSelectionAnnouncement={(r) => {
          if (r?.from && r.to) {
            return `Range:${r.from.getDate()}-${r.to.getDate()}`
          }
          if (r?.from) {
            return `Half:${r.from.getDate()}`
          }
          return "Empty"
        }}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Pick range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerPresets>
            <ResponsiveDateRangePickerPreset
              value={{ from: new Date(2026, 6, 10), to: undefined }}
            >
              Start July 10
            </ResponsiveDateRangePickerPreset>
            <ResponsiveDateRangePickerPreset
              value={{
                from: new Date(2026, 6, 5),
                to: new Date(2026, 6, 8),
              }}
            >
              July 5 to 8
            </ResponsiveDateRangePickerPreset>
          </ResponsiveDateRangePickerPresets>
          <ResponsiveDateRangePickerCalendar />
          <ResponsiveDateRangePickerFooter visibility="always">
            <ResponsiveDateRangePickerClear />
          </ResponsiveDateRangePickerFooter>
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()

    const liveRegion = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-live-region"]',
    )!
    const clearBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-clear"]',
    )!

    // 1. Pick start day July 12 (transient half-range in immediate mode, committed stays undefined)
    await userEvent.click(findDayButton("12", 0)!)
    expect(onValueChange).not.toHaveBeenCalled()
    expect(liveRegion.getAttribute("data-announcement-seq")).toBe("1")
    expect(liveRegion.textContent).toBe("Half:12")
    expect(clearBtn.disabled).toBe(false)

    // 2. Clear immediate-mode half-range when committedValue is already undefined -> announces Empty once!
    await userEvent.click(clearBtn)
    expect(onValueChange).not.toHaveBeenCalled()
    expect(liveRegion.getAttribute("data-announcement-seq")).toBe("2")
    expect(liveRegion.textContent).toBe("Empty")
    expect(clearBtn.disabled).toBe(true)

    // 3. Apply half-range preset in immediate mode -> announces Half:10 once!
    await userEvent.click(view.getByRole("button", { name: "Start July 10" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(liveRegion.getAttribute("data-announcement-seq")).toBe("3")
    expect(liveRegion.textContent).toBe("Half:10")

    // 4. Apply complete preset in immediate mode -> announces Range:5-8 once (zero double announcement)!
    await userEvent.click(view.getByRole("button", { name: "July 5 to 8" }))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(liveRegion.getAttribute("data-announcement-seq")).toBe("4")
    expect(liveRegion.textContent).toBe("Range:5-8")

    await view.unmount()
  })

  it("enforces uniform 44px adapted cells across 7-col and 8-col showWeekNumber with left-radius branching and timezone month alignment", async () => {
    // 1. 8-column showWeekNumber Drawer at 360px: >= 44px height (min-h-11), zero overflow, :nth-child(2) left radius
    await page.viewport(360, 740)
    const weekNumView = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
        defaultValue={{
          from: new Date("2026-02-08T12:00:00.000Z"),
          to: new Date("2026-02-14T12:00:00.000Z"),
        }}
        defaultMonth={new Date("2026-02-01T12:00:00.000Z")}
        timeZone="UTC"
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerTitle>
              Week range
            </ResponsiveDateRangePickerTitle>
          </ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerCalendar showWeekNumber />
          <ResponsiveDateRangePickerFooter />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()
    await nextFrames(4)

    const weekCal = document.querySelector<HTMLElement>(
      '[data-slot="calendar"]',
    )!
    expect(weekCal.scrollWidth).toBeLessThanOrEqual(weekCal.clientWidth + 1)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)

    const weekDayBtn =
      weekCal.querySelector<HTMLButtonElement>("button[data-day]")!
    const weekBtnRect = weekDayBtn.getBoundingClientRect()
    expect(weekBtnRect.height).toBeGreaterThanOrEqual(44)
    expect(weekBtnRect.height).toBeLessThanOrEqual(45)

    // Selected Sunday Feb 8 is td:nth-child(2) under showWeekNumber -> rounded-l applied
    const selectedLeftBtn8 = weekCal.querySelector<HTMLButtonElement>(
      "tbody tr:nth-child(2) td:nth-child(2) button[data-day]",
    )!
    expect(selectedLeftBtn8.closest("td")?.getAttribute("data-selected")).toBe(
      "true",
    )
    expect(
      Number.parseFloat(getComputedStyle(selectedLeftBtn8).borderTopLeftRadius),
    ).toBeGreaterThan(0)
    await weekNumView.unmount()

    // 2. 7-column Drawer at 390x664 -> Sheet -> Native Popover (aspect-square) + :first-child left radius
    await page.viewport(390, 664)
    const sevenColView = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
        defaultValue={{
          from: new Date("2026-02-08T12:00:00.000Z"),
          to: new Date("2026-02-14T12:00:00.000Z"),
        }}
        defaultMonth={new Date("2026-02-01T12:00:00.000Z")}
        timeZone="UTC"
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerTitle>
              Compact range
            </ResponsiveDateRangePickerTitle>
          </ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerCalendar />
          <ResponsiveDateRangePickerFooter />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() =>
        document.querySelector<HTMLButtonElement>(
          '[data-slot="calendar"] button[data-day]',
        ),
      )
      .not.toBeNull()
    await nextFrames(4)

    const drawerDayBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] button[data-day]',
    )!
    const drawerRect = drawerDayBtn.getBoundingClientRect()
    expect(drawerRect.width).toBeGreaterThanOrEqual(44)
    expect(drawerRect.height).toBeGreaterThanOrEqual(44)
    expect(drawerRect.height).toBeLessThanOrEqual(45)

    const selectedLeftBtn7 = document.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] tbody tr:nth-child(2) td:first-child button[data-day]',
    )!
    expect(selectedLeftBtn7.closest("td")?.getAttribute("data-selected")).toBe(
      "true",
    )
    expect(
      Number.parseFloat(getComputedStyle(selectedLeftBtn7).borderTopLeftRadius),
    ).toBeGreaterThan(0)

    await page.viewport(1280, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-calendar"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("popover")
    await nextFrames(4)

    const popDayBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] button[data-day]',
    )!
    const popRect = popDayBtn.getBoundingClientRect()
    expect(Math.abs(popRect.width - popRect.height)).toBeLessThanOrEqual(1)
    await sevenColView.unmount()

    // 3. Retroactive uncontrolledMonth re-zoning for UTC boundary instant in Asia/Tokyo
    const tzRangeView = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultOpen
        defaultValue={{
          from: new Date("2026-12-01T00:00:00.000Z"),
          to: new Date("2026-12-05T00:00:00.000Z"),
        }}
        timeZone="Asia/Tokyo"
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="TZ range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerCalendar />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() => getMonthCaptions())
      .toEqual(["December 2026", "January 2027"])
    await tzRangeView.unmount()
  })

  it("announces immediate half-range completion/deselection once, anchors westward timeZone months, aligns RTL footer, and memoizes CalendarAdapter", async () => {
    await page.viewport(1280, 800)

    // 1. Immediate-mode half-range completion back to committed range emits exactly 1 announcement
    const onCommittedChange = vi.fn()
    const committedRangeView = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultOpen
        defaultValue={{
          from: new Date(2026, 6, 5),
          to: new Date(2026, 6, 8),
        }}
        defaultMonth={new Date(2026, 6, 1)}
        closeOnSelect={false}
        onValueChange={onCommittedChange}
        getSelectionAnnouncement={(r) => {
          if (r?.from && r.to) {
            return `Range:${r.from.getDate()}-${r.to.getDate()}`
          }
          if (r?.from) {
            return `Half:${r.from.getDate()}`
          }
          return "Empty"
        }}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Pick range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerCalendar />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()

    const live1 = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-live-region"]',
    )!
    expect(live1.getAttribute("data-announcement-seq")).toBe("0")

    // Start half-range on July 5 -> Half:5 (seq 1)
    await userEvent.click(findDayButton("5", 0)!)
    expect(onCommittedChange).not.toHaveBeenCalled()
    expect(live1.getAttribute("data-announcement-seq")).toBe("1")
    expect(live1.textContent).toBe("Half:5")

    // Complete range back to already-committed July 5-8 -> Range:5-8 (seq 2, single announcement)
    await userEvent.click(findDayButton("8", 0)!)
    expect(onCommittedChange).not.toHaveBeenCalled()
    expect(live1.getAttribute("data-announcement-seq")).toBe("2")
    expect(live1.textContent).toBe("Range:5-8")

    // Now start half-range on July 10 and complete to NEW range July 10-14 -> single announcement (seq 4)
    await userEvent.click(findDayButton("10", 0)!)
    expect(live1.getAttribute("data-announcement-seq")).toBe("3")
    expect(live1.textContent).toBe("Half:10")

    await userEvent.click(findDayButton("14", 0)!)
    expect(onCommittedChange).toHaveBeenCalledTimes(1)
    expect(live1.getAttribute("data-announcement-seq")).toBe("4")
    expect(live1.textContent).toBe("Range:10-14")

    await committedRangeView.unmount()

    // 2. Immediate-mode half-range deselection back to empty when committed is already undefined emits 1 announcement
    const onEmptyChange = vi.fn()
    const emptyDeselectView = await render(
      <ResponsiveDateRangePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultOpen
        defaultMonth={new Date(2026, 6, 1)}
        closeOnSelect={false}
        onValueChange={onEmptyChange}
        getSelectionAnnouncement={(r) => {
          if (r?.from && r.to) {
            return `Range:${r.from.getDate()}-${r.to.getDate()}`
          }
          if (r?.from) {
            return `Half:${r.from.getDate()}`
          }
          return "Empty"
        }}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Pick range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerCalendar min={1} />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()

    const live2 = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-live-region"]',
    )!

    // Click July 12 -> Half:12 (seq 1)
    await userEvent.click(findDayButton("12", 0)!)
    expect(onEmptyChange).not.toHaveBeenCalled()
    expect(live2.getAttribute("data-announcement-seq")).toBe("1")
    expect(live2.textContent).toBe("Half:12")

    // Click July 12 again to deselect back to undefined -> Empty (seq 2, single announcement)
    await userEvent.click(findDayButton("12", 0)!)
    expect(onEmptyChange).not.toHaveBeenCalled()
    expect(live2.getAttribute("data-announcement-seq")).toBe("2")
    expect(live2.textContent).toBe("Empty")

    await emptyDeselectView.unmount()

    // 3. Westward timeZone month stability + RTL me-auto footer + layout="bottom" + polymorphic preset + memoized CalendarAdapter + axe
    const dayRenders = vi.fn()
    const stableComponents = {
      Day: (
        dayProps: Parameters<
          NonNullable<import("react-day-picker").CustomComponents["Day"]>
        >[0],
      ) => {
        dayRenders()
        const { day: _day, modifiers: _modifiers, ...tdProps } = dayProps
        return <td {...tdProps} />
      },
    }

    function RangeHardeningHarness() {
      const [tz, setTz] = useState("Asia/Tokyo")
      const [tick, setTick] = useState(0)
      const range: DateRange = {
        from: new Date("2026-07-05T12:00:00.000Z"),
        to: new Date("2026-07-08T12:00:00.000Z"),
      }

      return (
        <div dir="rtl" className="p-4">
          <ResponsiveDateRangePicker
            responsive={{ base: "drawer", lg: "popover" }}
            defaultOpen
            value={range}
            onValueChange={() => {}}
            defaultMonth={new Date("2026-07-01T00:00:00.000+09:00")}
            today={new Date("2026-07-15T12:00:00.000Z")}
            timeZone={tz}
            commitMode="staged"
          >
            <ResponsiveDateRangePickerTrigger
              render={<Button variant="outline" />}
            >
              <ResponsiveDateRangePickerValue placeholder="Range" />
            </ResponsiveDateRangePickerTrigger>
            <ResponsiveDateRangePickerContent>
              <ResponsiveDateRangePickerHeader>
                <ResponsiveDateRangePickerTitle>
                  RTL range
                </ResponsiveDateRangePickerTitle>
                <button
                  type="button"
                  data-testid="range-switch-ny"
                  onClick={() => setTz("America/New_York")}
                >
                  Switch NY
                </button>
                <button
                  type="button"
                  data-testid="range-memo-tick"
                  onClick={() => setTick((n) => n + 1)}
                >
                  Tick {tick}
                </button>
              </ResponsiveDateRangePickerHeader>
              <ResponsiveDateRangePickerPresets layout="bottom">
                <ResponsiveDateRangePickerPreset
                  data-testid="range-poly-preset"
                  value={{
                    from: new Date("2026-07-10T12:00:00.000Z"),
                    to: new Date("2026-07-14T12:00:00.000Z"),
                  }}
                  render={<div />}
                  nativeButton={false}
                >
                  July 10–14
                </ResponsiveDateRangePickerPreset>
              </ResponsiveDateRangePickerPresets>
              <ResponsiveDateRangePickerCalendar
                components={stableComponents}
              />
              <ResponsiveDateRangePickerFooter />
            </ResponsiveDateRangePickerContent>
          </ResponsiveDateRangePicker>
        </div>
      )
    }

    document.documentElement.dir = "rtl"
    const rangeHardeningView = await render(<RangeHardeningHarness />)
    try {
      await expect
        .poll(() => getMonthCaptions())
        .toEqual(["July 2026", "August 2026"])
      await nextFrames(3)

      // Focus the unrelated button first so DayPicker's initial-focus onBlur settles,
      // then verify unrelated parent re-renders with fresh DateRange objects of identical
      // timestamps trigger 0 CalendarAdapter re-renders!
      await page.getByTestId("range-memo-tick").click()
      await expect
        .element(page.getByTestId("range-memo-tick"))
        .toHaveTextContent("Tick 1")
      const rendersBeforeTick = dayRenders.mock.calls.length
      expect(rendersBeforeTick).toBeGreaterThan(0)
      await page.getByTestId("range-memo-tick").click()
      await expect
        .element(page.getByTestId("range-memo-tick"))
        .toHaveTextContent("Tick 2")
      expect(dayRenders.mock.calls.length).toBe(rendersBeforeTick)

      // Westward timeZone switch preserves July 2026 + August 2026
      await page.getByTestId("range-switch-ny").click()
      await nextFrames(2)
      expect(getMonthCaptions()).toEqual(["July 2026", "August 2026"])

      // RTL me-auto footer alignment
      const clearBtn = document.querySelector<HTMLButtonElement>(
        '[data-slot="selection-commit-clear"]',
      )!
      const applyBtn = document.querySelector<HTMLButtonElement>(
        '[data-slot="selection-commit-apply"]',
      )!
      expect(clearBtn.className).toContain("me-auto")
      expect(clearBtn.className).not.toContain("mr-auto")
      expect(clearBtn.getBoundingClientRect().left).toBeGreaterThanOrEqual(
        applyBtn.getBoundingClientRect().right - 1,
      )

      // layout="bottom" and polymorphic non-button preset
      expect(
        document
          .querySelector('[data-slot="date-picker-presets"]')
          ?.getAttribute("data-presets-layout"),
      ).toBe("bottom")
      const polyPreset = document.querySelector<HTMLElement>(
        '[data-testid="range-poly-preset"]',
      )!
      expect(polyPreset.tagName).toBe("DIV")
      expect(polyPreset.hasAttribute("type")).toBe(false)

      const axeResults = await runAxe()
      expect(axeResults.violations).toEqual([])
    } finally {
      document.documentElement.dir = ""
      await rangeHardeningView.unmount()
    }
  })

  it("skips unchanged StableCalendarDayButton re-renders on ArrowRight/ArrowLeft in 1-month and 2-month calendars while keeping multi-click range and single-date toggle closures fresh", async () => {
    await page.viewport(1280, 800)

    const toLocaleSpy = vi.spyOn(Date.prototype, "toLocaleDateString")
    const dayDataFormats = spyOnDayDataFormatCalls()

    try {
      // 1. 2-month ResponsiveDateRangePicker: arrow nav skips unchanged cells & multi-click range stays fresh
      const onRangeChange = vi.fn<(next: DateRange | undefined) => void>()
      const rangeView = await render(
        <ResponsiveDateRangePicker
          responsive={{ base: "drawer", lg: "popover" }}
          defaultOpen
          defaultMonth={new Date(2026, 6, 1)}
          commitMode="immediate"
          closeOnSelect={false}
          onValueChange={onRangeChange}
        >
          <ResponsiveDateRangePickerTrigger
            render={<Button variant="outline" />}
          >
            <ResponsiveDateRangePickerValue placeholder="Pick range" />
          </ResponsiveDateRangePickerTrigger>
          <ResponsiveDateRangePickerContent>
            <ResponsiveDateRangePickerCalendar />
          </ResponsiveDateRangePickerContent>
        </ResponsiveDateRangePicker>,
      )

      try {
        await expect
          .poll(() => document.querySelectorAll(".rdp-month").length)
          .toBe(2)
        await waitForPopupOpacity('[data-slot="popover-content"]')

        const jul10 = findDayButton("10", 0)!
        jul10.focus()
        await expect
          .poll(() => document.activeElement === findDayButton("10", 0))
          .toBe(true)
        await nextFrames(2)

        dayDataFormats.reset()
        await userEvent.keyboard("{ArrowRight}")
        await expect
          .poll(() => document.activeElement === findDayButton("11", 0))
          .toBe(true)
        expect(dayDataFormats.count).toBeGreaterThan(0)
        expect(dayDataFormats.count).toBeLessThanOrEqual(4)

        dayDataFormats.reset()
        await userEvent.keyboard("{ArrowLeft}")
        await expect
          .poll(() => document.activeElement === findDayButton("10", 0))
          .toBe(true)
        expect(dayDataFormats.count).toBeGreaterThan(0)
        expect(dayDataFormats.count).toBeLessThanOrEqual(4)

        // First click starts half-range on Jul 10
        await userEvent.click(findDayButton("10", 0)!)
        await expect
          .poll(() =>
            findDayButton("10", 0)?.getAttribute("data-selected-single"),
          )
          .toBe("true")

        // ArrowRight across 2 cells still skips unchanged cells
        dayDataFormats.reset()
        await userEvent.keyboard("{ArrowRight}{ArrowRight}")
        await expect
          .poll(() => document.activeElement === findDayButton("12", 0))
          .toBe(true)
        expect(dayDataFormats.count).toBeLessThanOrEqual(8)

        // Second click on Jul 15 must execute a fresh useRange closure and complete [Jul 10, Jul 15]
        await userEvent.click(findDayButton("15", 0)!)
        await expect
          .poll(() => findDayButton("15", 0)?.getAttribute("data-range-end"))
          .toBe("true")
        expect(findDayButton("10", 0)?.getAttribute("data-range-start")).toBe(
          "true",
        )
        expect(onRangeChange).toHaveBeenCalledTimes(1)
        expect(onRangeChange.mock.calls[0]?.[0]?.from?.getDate()).toBe(10)
        expect(onRangeChange.mock.calls[0]?.[0]?.to?.getDate()).toBe(15)

        // Third & fourth click reset and complete a brand-new range [Jul 20, Jul 25]
        await userEvent.click(findDayButton("20", 0)!)
        await expect
          .poll(() =>
            findDayButton("20", 0)?.getAttribute("data-selected-single"),
          )
          .toBe("true")
        await userEvent.click(findDayButton("25", 0)!)
        await expect
          .poll(() => findDayButton("25", 0)?.getAttribute("data-range-end"))
          .toBe("true")
        expect(onRangeChange).toHaveBeenCalledTimes(2)
        expect(onRangeChange.mock.calls[1]?.[0]?.from?.getDate()).toBe(20)
        expect(onRangeChange.mock.calls[1]?.[0]?.to?.getDate()).toBe(25)
      } finally {
        await rangeView.unmount()
      }

      // 2. 1-month ResponsiveDatePicker: arrow nav skips unchanged cells & single-date toggle stays fresh
      const onSingleChange = vi.fn<(next: Date | undefined) => void>()
      const singleView = await render(
        <ResponsiveDatePicker
          responsive={{ base: "drawer", lg: "popover" }}
          defaultOpen
          defaultMonth={new Date(2026, 6, 1)}
          closeOnSelect={false}
          onValueChange={onSingleChange}
        >
          <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
            <ResponsiveDatePickerValue placeholder="Pick date" />
          </ResponsiveDatePickerTrigger>
          <ResponsiveDatePickerContent>
            <ResponsiveDatePickerCalendar />
          </ResponsiveDatePickerContent>
        </ResponsiveDatePicker>,
      )

      try {
        await expect
          .poll(() => document.querySelectorAll(".rdp-month").length)
          .toBe(1)
        await waitForPopupOpacity('[data-slot="popover-content"]')

        const jul10 = findDayButton("10", 0)!
        jul10.focus()
        await expect
          .poll(() => document.activeElement === findDayButton("10", 0))
          .toBe(true)
        await nextFrames(2)

        dayDataFormats.reset()
        await userEvent.keyboard("{ArrowRight}")
        await expect
          .poll(() => document.activeElement === findDayButton("11", 0))
          .toBe(true)
        expect(dayDataFormats.count).toBeGreaterThan(0)
        expect(dayDataFormats.count).toBeLessThanOrEqual(4)

        dayDataFormats.reset()
        await userEvent.keyboard("{ArrowLeft}")
        await expect
          .poll(() => document.activeElement === findDayButton("10", 0))
          .toBe(true)
        expect(dayDataFormats.count).toBeGreaterThan(0)
        expect(dayDataFormats.count).toBeLessThanOrEqual(4)

        // Select -> deselect -> re-select Jul 15 proves zero stale useSingle closures
        await userEvent.click(findDayButton("15", 0)!)
        await expect
          .poll(() =>
            findDayButton("15", 0)?.getAttribute("data-selected-single"),
          )
          .toBe("true")
        expect(onSingleChange).toHaveBeenCalledTimes(1)
        expect(onSingleChange.mock.calls[0]?.[0]?.getDate()).toBe(15)

        await userEvent.click(findDayButton("15", 0)!)
        await expect
          .poll(() =>
            findDayButton("15", 0)?.getAttribute("data-selected-single"),
          )
          .not.toBe("true")
        expect(onSingleChange).toHaveBeenCalledTimes(2)
        expect(onSingleChange.mock.calls[1]?.[0]).toBeUndefined()

        await userEvent.click(findDayButton("15", 0)!)
        await expect
          .poll(() =>
            findDayButton("15", 0)?.getAttribute("data-selected-single"),
          )
          .toBe("true")
        expect(onSingleChange).toHaveBeenCalledTimes(3)
        expect(onSingleChange.mock.calls[2]?.[0]?.getDate()).toBe(15)

        expect(toLocaleSpy).not.toHaveBeenCalled()
      } finally {
        await singleView.unmount()
      }
    } finally {
      dayDataFormats.restore()
    }
  })
})
