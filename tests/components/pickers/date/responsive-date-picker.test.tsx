import { useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { addDays } from "date-fns/addDays"
import { addMonths } from "date-fns/addMonths"
import { getDefaultClassNames, type CustomComponents } from "react-day-picker"
import { fr } from "react-day-picker/locale"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDatePicker,
  ResponsiveDatePickerApply,
  ResponsiveDatePickerCalendar,
  ResponsiveDatePickerCancel,
  ResponsiveDatePickerClear,
  ResponsiveDatePickerContent,
  ResponsiveDatePickerFooter,
  ResponsiveDatePickerHeader,
  ResponsiveDatePickerPreset,
  ResponsiveDatePickerPresets,
  ResponsiveDatePickerReset,
  ResponsiveDatePickerTitle,
  ResponsiveDatePickerTrigger,
  ResponsiveDatePickerValue,
} from "@/components/ui/responsive-date-picker"
import { ResponsiveDatePickerDemo } from "../../../../registry/base/examples/pickers/responsive-date-picker-demo"
import { runAxe } from "../../../setup/axe"
import {
  dispatchTouchTap,
  nextFrames,
  resetEmulation,
} from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
})

describe("ResponsiveDatePicker", () => {
  it("neutralizes all 3 host Calendar defects with merged classNames", async () => {
    await page.viewport(1280, 800)
    const defaultClasses = getDefaultClassNames()

    function WorkaroundHarness() {
      const [rerenderTick, setRerenderTick] = useState(0)
      const [value, setValue] = useState<Date | undefined>(
        new Date(2026, 6, 15),
      )

      return (
        <div className="flex flex-col gap-3 p-4">
          <ResponsiveDatePicker
            responsive={{ base: "drawer", lg: "popover" }}
            value={value}
            onValueChange={setValue}
            defaultOpen
            defaultMonth={new Date(2026, 6, 1)}
            today={new Date(2026, 6, 15)}
          >
            <ResponsiveDatePickerTrigger
              render={<Button variant="outline" />}
              data-testid="date-trigger"
            >
              <ResponsiveDatePickerValue placeholder="Pick date" />
            </ResponsiveDatePickerTrigger>
            <ResponsiveDatePickerContent>
              <ResponsiveDatePickerHeader>
                <ResponsiveDatePickerTitle>
                  Choose date
                </ResponsiveDatePickerTitle>
                <button
                  type="button"
                  data-testid="force-rerender"
                  onClick={() => setRerenderTick((n) => n + 1)}
                >
                  Tick {rerenderTick}
                </button>
              </ResponsiveDatePickerHeader>
              <ResponsiveDatePickerCalendar
                captionLayout="dropdown"
                navLayout="after"
                startMonth={new Date(2024, 0, 1)}
                endMonth={new Date(2028, 11, 1)}
                classNames={{
                  root: "tracking-normal",
                  nav: "opacity-100",
                  button_previous: "shadow-none",
                  button_next: "ring-0",
                  caption_label: "font-semibold",
                  dropdown: "cursor-pointer",
                  dropdown_root: "overflow-visible",
                }}
              />
            </ResponsiveDatePickerContent>
          </ResponsiveDatePicker>
        </div>
      )
    }

    const view = await render(<WorkaroundHarness />)
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()

    // 1. Zero DOM remounting across parent re-renders
    const calendarRootBefore = document.querySelector('[data-slot="calendar"]')
    const activeDayBefore = document.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] button[tabindex="0"]',
    )
    expect(calendarRootBefore).not.toBeNull()
    expect(activeDayBefore).not.toBeNull()

    await page.getByTestId("force-rerender").click()
    await expect
      .element(page.getByTestId("force-rerender"))
      .toHaveTextContent("Tick 1")

    const calendarRootAfter = document.querySelector('[data-slot="calendar"]')
    const activeDayAfter = document.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] button[tabindex="0"]',
    )
    expect(calendarRootAfter).toBe(calendarRootBefore)
    expect(activeDayAfter).toBe(activeDayBefore)

    // 2. Every overridden classNames key composes stock classes + getDefaultClassNames()[key] + consumer override
    const navEl = document.querySelector(
      `.${defaultClasses.nav}`,
    ) as HTMLElement
    const prevBtn = document.querySelector(
      `.${defaultClasses.button_previous}`,
    ) as HTMLButtonElement
    const nextBtn = document.querySelector(
      `.${defaultClasses.button_next}`,
    ) as HTMLButtonElement
    const captionLabel = document.querySelector(
      `.${defaultClasses.caption_label}`,
    ) as HTMLElement
    const dropdownRoot = document.querySelector(
      `.${defaultClasses.dropdown_root}`,
    ) as HTMLElement
    const dropdownSelect = document.querySelector(
      `select.${defaultClasses.dropdown}`,
    ) as HTMLSelectElement

    expect(calendarRootAfter?.className).toContain(defaultClasses.root)
    expect(calendarRootAfter?.className).toContain("tracking-normal")

    expect(navEl).not.toBeNull()
    expect(navEl.className).toContain("opacity-100")
    expect(getComputedStyle(navEl).pointerEvents).toBe("none")
    expect(getComputedStyle(navEl).position).toBe("absolute")

    expect(prevBtn).not.toBeNull()
    expect(prevBtn.className).toContain("shadow-none")
    expect(prevBtn.className).toContain("inline-flex")
    expect(getComputedStyle(prevBtn).pointerEvents).toBe("auto")

    expect(nextBtn).not.toBeNull()
    expect(nextBtn.className).toContain("ring-0")
    expect(nextBtn.className).toContain("inline-flex")
    expect(getComputedStyle(nextBtn).pointerEvents).toBe("auto")

    expect(captionLabel).not.toBeNull()
    expect(captionLabel.className).toContain("font-semibold")

    expect(dropdownRoot).not.toBeNull()
    expect(dropdownRoot.className).toContain("overflow-visible")
    expect(dropdownRoot.hasAttribute("data-base-ui-swipe-ignore")).toBe(true)
    expect(getComputedStyle(dropdownRoot).position).toBe("relative")

    expect(dropdownSelect).not.toBeNull()
    expect(dropdownSelect.className).toContain("cursor-pointer")
    expect(getComputedStyle(dropdownSelect).position).toBe("absolute")

    // 3. Clickable captionLayout="dropdown" <select> under navLayout="after" + 16px touch font sizing
    const selectRect = dropdownSelect.getBoundingClientRect()
    const hitElement = document.elementFromPoint(
      selectRect.left + selectRect.width / 2,
      selectRect.top + selectRect.height / 2,
    )
    expect(hitElement).toBe(dropdownSelect)

    // Verify changing the month dropdown navigates the displayed month (July -> August)
    await userEvent.selectOptions(dropdownSelect, "7")
    await expect.poll(() => dropdownSelect.value).toBe("7")

    // Verify 16px touch font sizing & >= 44px Popover cells under coarse pointer (hybrid touch device)
    const session = cdp()
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })
    await nextFrames(3)
    expect(Number.parseFloat(getComputedStyle(dropdownSelect).fontSize)).toBe(
      16,
    )

    // Also verify coarse pointer enlarges Popover cells to >= 44px
    const coarseDayBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] button[data-day]',
    )
    expect(coarseDayBtn).not.toBeNull()
    await expect
      .poll(() => coarseDayBtn!.getBoundingClientRect().height)
      .toBeGreaterThanOrEqual(44)
    expect(
      Number.parseFloat(getComputedStyle(coarseDayBtn!).minWidth),
    ).toBeGreaterThanOrEqual(44)

    await resetEmulation()
    await nextFrames(2)

    // 4. Working ref-backed keyboard arrow navigation on day buttons
    const focusTarget = document.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] button[tabindex="0"]',
    )
    expect(focusTarget).not.toBeNull()
    focusTarget?.focus()
    expect(document.activeElement).toBe(focusTarget)
    const startDay = focusTarget?.getAttribute("data-day")

    await userEvent.keyboard("{ArrowRight}")
    await expect
      .poll(() =>
        (document.activeElement as HTMLElement | null)?.getAttribute(
          "data-day",
        ),
      )
      .not.toBe(startDay)
    const afterRightDay = (
      document.activeElement as HTMLElement | null
    )?.getAttribute("data-day")

    await userEvent.keyboard("{ArrowDown}")
    await expect
      .poll(() =>
        (document.activeElement as HTMLElement | null)?.getAttribute(
          "data-day",
        ),
      )
      .not.toBe(afterRightDay)

    const axeResults = await runAxe()
    expect(axeResults.violations).toEqual([])

    await view.unmount()
  })

  it("enforces >= 44px cells, fixedWeeks, bg-transparent, and zero horizontal overflow with showWeekNumber at 360px on Drawer and Sheet", async () => {
    // 1. Mobile Drawer at 360px width with showWeekNumber (8 columns) and February 2026 (4 weeks -> fixedWeeks=6)
    await page.viewport(360, 740)

    const weekNumView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
        defaultValue={new Date(2026, 1, 8)}
        defaultMonth={new Date(2026, 1, 1)}
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue placeholder="Date" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>Pick date</ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerCalendar showWeekNumber />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()
    await nextFrames(4)

    const calendarEl = document.querySelector(
      '[data-slot="calendar"]',
    ) as HTMLElement
    const drawerPopup = document.querySelector(
      '[data-slot="drawer-popup"]',
    ) as HTMLElement

    // fixedWeeks={true} forces 6 week rows even for February 2026
    const weekRows = calendarEl.querySelectorAll("tbody tr")
    expect(weekRows.length).toBe(6)

    // bg-transparent on Drawer
    expect(getComputedStyle(calendarEl).backgroundColor).toBe(
      "rgba(0, 0, 0, 0)",
    )

    // Zero horizontal overflow at 360px viewport width with 8 columns
    expect(calendarEl.scrollWidth).toBeLessThanOrEqual(
      calendarEl.clientWidth + 1,
    )
    expect(drawerPopup.scrollWidth).toBeLessThanOrEqual(
      drawerPopup.clientWidth + 1,
    )
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)

    // Day buttons keep >= 44px touch height (min-h-11)
    const weekNumDayBtn =
      calendarEl.querySelector<HTMLButtonElement>("button[data-day]")
    const weekNumBtnRect = weekNumDayBtn!.getBoundingClientRect()
    expect(weekNumBtnRect.height).toBeGreaterThanOrEqual(44)
    expect(weekNumBtnRect.height).toBeLessThanOrEqual(45)

    // Left-edge selected day under showWeekNumber uses :nth-child(2) for rounded-l
    const firstRowFirstDayBtn = calendarEl.querySelector<HTMLButtonElement>(
      "tbody tr:nth-child(2) td:nth-child(2) button[data-day]",
    )!
    expect(
      firstRowFirstDayBtn.closest("td")?.getAttribute("data-selected"),
    ).toBe("true")
    expect(
      Number.parseFloat(
        getComputedStyle(firstRowFirstDayBtn).borderTopLeftRadius,
      ),
    ).toBeGreaterThan(0)

    const drawerAxe = await runAxe()
    expect(drawerAxe.violations).toEqual([])
    await weekNumView.unmount()

    // 2. Standard 7-column Drawer (390x664) & Sheet (800x800): uniform 44px compact cells & :first-child left radius
    await page.viewport(390, 664)
    const adaptedView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
        defaultValue={new Date(2026, 1, 8)}
        defaultMonth={new Date(2026, 1, 1)}
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue placeholder="Date" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>Select date</ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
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
    )
    expect(drawerDayBtn).not.toBeNull()
    const drawerBtnRect = drawerDayBtn!.getBoundingClientRect()
    expect(drawerBtnRect.width).toBeGreaterThanOrEqual(44)
    expect(drawerBtnRect.height).toBeGreaterThanOrEqual(44)
    expect(drawerBtnRect.height).toBeLessThanOrEqual(45)

    // 7-column adapted day branches left radius on :first-child (not :nth-child(2))
    const sevenColFirstDay = document.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] tbody tr:nth-child(2) td:first-child button[data-day]',
    )!
    expect(sevenColFirstDay.closest("td")?.getAttribute("data-selected")).toBe(
      "true",
    )
    expect(
      Number.parseFloat(getComputedStyle(sevenColFirstDay).borderTopLeftRadius),
    ).toBeGreaterThan(0)

    // Resize to Sheet (800x800)
    await page.viewport(800, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-calendar"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")
    await nextFrames(4)

    const sheetCalendar = document.querySelector(
      '[data-slot="calendar"]',
    ) as HTMLElement
    expect(sheetCalendar.querySelectorAll("tbody tr").length).toBe(6)
    expect(getComputedStyle(sheetCalendar).backgroundColor).toBe(
      "rgba(0, 0, 0, 0)",
    )
    const sheetDayBtn =
      sheetCalendar.querySelector<HTMLButtonElement>("button[data-day]")
    const sheetBtnRect = sheetDayBtn!.getBoundingClientRect()
    expect(sheetBtnRect.width).toBeGreaterThanOrEqual(44)
    expect(sheetBtnRect.height).toBeGreaterThanOrEqual(44)
    expect(sheetBtnRect.height).toBeLessThanOrEqual(45)

    // Resize to Native Surface Popover (1280x800): preserves aspect-square cells
    await page.viewport(1280, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-calendar"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("popover")
    await nextFrames(4)

    const popoverDayBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] button[data-day]',
    )!
    const popoverRect = popoverDayBtn.getBoundingClientRect()
    expect(
      Math.abs(popoverRect.width - popoverRect.height),
    ).toBeLessThanOrEqual(1)

    const popoverAxe = await runAxe()
    expect(popoverAxe.violations).toEqual([])
    await adaptedView.unmount()
  })

  it("adapts Presets across Popover, vertical/lateral Drawer & Sheet, evaluates lazy timeZone presets, and preserves lifted month", async () => {
    // 1. Popover sidebar -> vertical Drawer rail -> Sheet wrap, plus lifted month survival
    await page.viewport(1280, 800)
    const fixedInstant = new Date("2026-07-15T23:30:00.000Z") // July 16 in Asia/Tokyo
    const onValueChange = vi.fn()

    const view = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
        defaultMonth={new Date("2026-07-01T00:00:00.000+09:00")}
        timeZone="Asia/Tokyo"
        today={fixedInstant}
        commitMode="staged"
        onValueChange={onValueChange}
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue placeholder="Date" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>Pick date</ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerPresets aria-label="Quick presets">
            <ResponsiveDatePickerPreset
              data-testid="preset-today"
              value={(today) => today}
            >
              Today
            </ResponsiveDatePickerPreset>
            <ResponsiveDatePickerPreset
              data-testid="preset-next-month"
              value={(today) => addMonths(today, 2)}
            >
              In 2 months
            </ResponsiveDatePickerPreset>
          </ResponsiveDatePickerPresets>
          <ResponsiveDatePickerCalendar />
          <ResponsiveDatePickerFooter />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    await expect
      .poll(() => document.querySelector('[data-slot="date-picker-presets"]'))
      .not.toBeNull()

    // Popover default sidebar layout
    const popoverPresets = document.querySelector(
      '[data-slot="date-picker-presets"]',
    ) as HTMLElement
    const popoverCalendar = document.querySelector(
      '[data-slot="date-picker-calendar"]',
    ) as HTMLElement
    expect(popoverPresets.getAttribute("data-presets-layout")).toBe("side")
    expect(popoverPresets.getBoundingClientRect().right).toBeLessThanOrEqual(
      popoverCalendar.getBoundingClientRect().left + 2,
    )

    // Click lazy timeZone preset: in Asia/Tokyo at 2026-07-15T23:30Z, today is July 16!
    await page.getByTestId("preset-today").click()
    await expect
      .element(page.getByTestId("preset-today"))
      .toHaveAttribute("aria-current", "true")
    await expect
      .element(page.getByTestId("preset-today"))
      .toHaveAttribute("data-active", "true")
    const selectedDayCell = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button[data-selected-single="true"]',
      ),
    )
    expect(selectedDayCell.map((btn) => btn.textContent?.trim())).toEqual([
      "16",
    ])

    // Click "In 2 months" preset -> aligns lifted month to September 2026
    await page.getByTestId("preset-next-month").click()
    await expect
      .element(page.getByTestId("preset-next-month"))
      .toHaveAttribute("aria-current", "true")
    await expect
      .poll(() =>
        document.querySelector(".rdp-caption_label")?.textContent?.trim(),
      )
      .toContain("September 2026")

    // Live resize to vertical Drawer (390x844):
    // - Lifted month survives (still September 2026!)
    // - Presets switch to horizontal rail with data-base-ui-swipe-ignore="x" and >= 44px chips
    await page.viewport(390, 844)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-presets"]')
          ?.getAttribute("data-presets-layout"),
      )
      .toBe("rail")
    await nextFrames(4)

    const drawerPresets = document.querySelector(
      '[data-slot="date-picker-presets"]',
    ) as HTMLElement
    expect(drawerPresets.getAttribute("data-base-ui-swipe-ignore")).toBe("x")
    expect(
      document.querySelector(".rdp-caption_label")?.textContent?.trim(),
    ).toContain("September 2026")
    const drawerPresetBtn = document.querySelector(
      '[data-testid="preset-today"]',
    ) as HTMLButtonElement
    expect(
      drawerPresetBtn.getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)

    // Live resize to Sheet (800x800):
    // - Lifted month STILL September 2026
    // - Presets switch to flex-wrap chips without swipe-ignore="x"
    await page.viewport(800, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-presets"]')
          ?.getAttribute("data-presets-layout"),
      )
      .toBe("wrap")
    await nextFrames(4)

    const sheetPresets = document.querySelector(
      '[data-slot="date-picker-presets"]',
    ) as HTMLElement
    expect(sheetPresets.hasAttribute("data-base-ui-swipe-ignore")).toBe(false)
    expect(
      document.querySelector(".rdp-caption_label")?.textContent?.trim(),
    ).toContain("September 2026")

    await view.unmount()

    // 2. Verify popoverPlacement="bottom" and lateral Drawer ("right") flex-wrap
    await page.viewport(1280, 800)
    const placementView = await render(
      <ResponsiveDatePicker
        responsive={{
          base: { surface: "drawer", edge: "right" },
          lg: "popover",
        }}
        defaultOpen
        defaultMonth={new Date(2026, 6, 1)}
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue placeholder="Date" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>Pick date</ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerPresets popoverPlacement="bottom">
            <ResponsiveDatePickerPreset value={(t) => t}>
              Today
            </ResponsiveDatePickerPreset>
            <ResponsiveDatePickerPreset value={(t) => addDays(t, 7)}>
              +7d
            </ResponsiveDatePickerPreset>
          </ResponsiveDatePickerPresets>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-presets"]')
          ?.getAttribute("data-presets-layout"),
      )
      .toBe("bottom")
    const bottomPresets = document.querySelector(
      '[data-slot="date-picker-presets"]',
    ) as HTMLElement
    const calBox = document.querySelector(
      '[data-slot="date-picker-calendar"]',
    ) as HTMLElement
    expect(bottomPresets.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      calBox.getBoundingClientRect().bottom - 2,
    )

    // Resize to lateral Drawer (edge="right") -> resolves to "wrap"
    await page.viewport(390, 844)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-presets"]')
          ?.getAttribute("data-presets-layout"),
      )
      .toBe("wrap")

    await placementView.unmount()
  })

  it("applies createTouchSafeInitialFocus: keyboard open focuses active calendar day button while touch open focuses popupRef", async () => {
    // 1. Keyboard open on Popover -> focuses [data-slot="calendar"] button[tabindex="0"]
    await page.viewport(1280, 800)
    const kbView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultMonth={new Date(2026, 6, 1)}
        defaultValue={new Date(2026, 6, 15)}
      >
        <ResponsiveDatePickerTrigger
          render={<Button variant="outline" />}
          data-testid="kb-trigger"
        >
          <ResponsiveDatePickerValue placeholder="Date" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    const kbTrigger = document.querySelector(
      '[data-testid="kb-trigger"]',
    ) as HTMLButtonElement
    kbTrigger.focus()
    await userEvent.keyboard("{Enter}")

    await expect
      .poll(() => {
        const active = document.activeElement
        return active?.matches('[data-slot="calendar"] button[tabindex="0"]')
      })
      .toBe(true)

    await kbView.unmount()

    // 2. Touch open on Drawer -> focuses popupRef (NOT an inner day button)
    await page.viewport(390, 844)
    const touchView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultMonth={new Date(2026, 6, 1)}
        defaultValue={new Date(2026, 6, 15)}
      >
        <ResponsiveDatePickerTrigger
          render={<Button variant="outline" />}
          data-testid="touch-trigger"
        >
          <ResponsiveDatePickerValue placeholder="Date" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>Pick date</ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    const touchTrigger = document.querySelector(
      '[data-testid="touch-trigger"]',
    ) as HTMLButtonElement
    await dispatchTouchTap(touchTrigger, { mobileMetrics: true })

    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .not.toBeNull()
    await nextFrames(4)

    const drawerPopup = document.querySelector('[data-slot="drawer-popup"]')
    expect(document.activeElement).toBe(drawerPopup)
    expect(
      document.activeElement?.matches('[data-slot="calendar"] button'),
    ).toBe(false)

    await touchView.unmount()
  })

  it("supports immediate default commit, opt-in staged Apply/Clear/Reset/Cancel & dismissPolicy, aria-live announcements, zero-warning SSR hydration, and ResponsiveDatePickerDemo", async () => {
    // 1. Default immediate commit on Popover + aria-live announcement surviving close
    await page.viewport(1280, 800)
    const onImmediateChange = vi.fn()
    const immView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultMonth={new Date(2026, 6, 1)}
        onValueChange={onImmediateChange}
        getSelectionAnnouncement={(d) =>
          d
            ? `Selected ${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
            : "Cleared"
        }
      >
        <ResponsiveDatePickerTrigger
          render={<Button variant="outline" />}
          data-testid="imm-trigger"
        >
          <ResponsiveDatePickerValue placeholder="Choisir" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerCalendar />
          <ResponsiveDatePickerFooter />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    await page.getByTestId("imm-trigger").click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()

    // Footer auto-hides in immediate mode
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).toBeNull()

    // Pick day 18
    const day18 = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button[data-day]',
      ),
    ).find((btn) => btn.textContent?.trim() === "18")
    expect(day18).toBeDefined()
    await userEvent.click(day18!)

    expect(onImmediateChange).toHaveBeenCalledTimes(1)
    expect(onImmediateChange.mock.calls[0]?.[0]?.getDate()).toBe(18)

    // Popover closes automatically and live region persists announcement
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .toBeNull()
    const liveRegion = document.querySelector(
      '[data-slot="date-picker-live-region"]',
    )
    expect(liveRegion?.getAttribute("aria-live")).toBe("polite")
    expect(liveRegion?.textContent).toBe("Selected 2026-7-18")

    await immView.unmount()

    // 2. Opt-in staged Selection Commit on Drawer: Apply/Clear/Reset/Cancel + dismissPolicy="prevent"
    await page.viewport(390, 844)
    const onStagedChange = vi.fn()
    const onDirtyDismiss = vi.fn()
    const onCancel = vi.fn()

    const stagedView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={new Date("2026-07-10T00:00:00.000Z")}
        defaultMonth={new Date("2026-07-01T00:00:00.000Z")}
        locale={{ code: "en-US" }}
        timeZone="UTC"
        commitMode="staged"
        dismissPolicy="prevent"
        onValueChange={onStagedChange}
        onCancel={onCancel}
        onDirtyDismissAttempt={onDirtyDismiss}
      >
        <ResponsiveDatePickerTrigger
          render={<Button variant="outline" />}
          data-testid="staged-trigger"
        >
          <ResponsiveDatePickerValue placeholder="Empty" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>Staged date</ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerCalendar />
          <ResponsiveDatePickerFooter>
            <ResponsiveDatePickerClear>Clear</ResponsiveDatePickerClear>
            <ResponsiveDatePickerReset>Reset</ResponsiveDatePickerReset>
            <ResponsiveDatePickerCancel>Cancel</ResponsiveDatePickerCancel>
            <ResponsiveDatePickerApply>Apply</ResponsiveDatePickerApply>
          </ResponsiveDatePickerFooter>
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    const initialTriggerText = page
      .getByTestId("staged-trigger")
      .element().textContent
    await page.getByTestId("staged-trigger").click()
    await expect
      .poll(() =>
        document.querySelector('[data-slot="selection-commit-footer"]'),
      )
      .not.toBeNull()

    // Click day 22: staged draft only (no onValueChange, no close, no trigger text flicker)
    const day22 = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button[data-day]',
      ),
    ).find((btn) => btn.textContent?.trim() === "22")
    await userEvent.click(day22!)
    expect(onStagedChange).not.toHaveBeenCalled()
    expect(page.getByTestId("staged-trigger").element().textContent).toBe(
      initialTriggerText,
    )

    // dismissPolicy="prevent" blocks Escape when dirty
    await userEvent.keyboard("{Escape}")
    await nextFrames(4)
    expect(onDirtyDismiss).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-slot="calendar"]')).not.toBeNull()

    // Clear empties draft without closing
    const clearBtn = document.querySelector(
      '[data-slot="selection-commit-clear"]',
    ) as HTMLButtonElement
    await userEvent.click(clearBtn)
    expect(document.querySelector('[data-slot="calendar"]')).not.toBeNull()
    expect(onStagedChange).not.toHaveBeenCalled()

    // Reset restores defaultValue baseline (10) without closing
    const resetBtn = document.querySelector(
      '[data-slot="selection-commit-reset"]',
    ) as HTMLButtonElement
    await userEvent.click(resetBtn)
    expect(resetBtn.disabled).toBe(true)

    // Edit again and click Apply -> commits once and closes
    await userEvent.click(day22!)
    const applyBtn = document.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement
    await userEvent.click(applyBtn)
    expect(onStagedChange).toHaveBeenCalledTimes(1)
    expect(onStagedChange.mock.calls[0]?.[0]?.getUTCDate()).toBe(22)
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'), {
        timeout: 2000,
      })
      .toBeNull()

    // Reopen, edit, and Cancel -> discards, fires onCancel, closes
    await page.getByTestId("staged-trigger").click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()
    const day24 = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button[data-day]',
      ),
    ).find((btn) => btn.textContent?.trim() === "24")
    await userEvent.click(day24!)
    const cancelBtn = document.querySelector(
      '[data-slot="selection-commit-cancel"]',
    ) as HTMLButtonElement
    await userEvent.click(cancelBtn)
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onStagedChange).toHaveBeenCalledTimes(1)

    await stagedView.unmount()

    // 3. Zero-warning client hydration matching renderToString SSR HTML
    await page.viewport(1280, 800)
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const ssrElement = (
      <ResponsiveDatePicker
        defaultValue={new Date("2026-07-15T12:00:00.000Z")}
        locale={{ code: "en-US" }}
        timeZone="UTC"
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue placeholder="Pick a date" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>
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

    // 4. Runnable ResponsiveDatePickerDemo renders cleanly and passes axe-core
    const demoView = await render(<ResponsiveDatePickerDemo />)
    const demoTrigger = document.querySelector(
      "[data-date-picker-trigger]",
    ) as HTMLButtonElement
    expect(demoTrigger).not.toBeNull()
    await userEvent.click(demoTrigger)
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()
    await expect
      .poll(() => {
        const popup = document.querySelector<HTMLElement>(
          '[data-slot="popover-content"]',
        )
        return popup ? getComputedStyle(popup).opacity : "0"
      })
      .toBe("1")

    const demoAxe = await runAxe()
    expect(demoAxe.violations).toEqual([])
    await demoView.unmount()
  })

  it("honors consumer onOpenChange details.cancel() before uncontrolled open mutation and Selection Commit while preserving dismissPolicy='prevent'", async () => {
    await page.viewport(390, 844)

    // 1. Vetoing uncontrolled open prevents opening
    const vetoOpenSpy = vi.fn()
    const openVetoView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultMonth={new Date(2026, 6, 1)}
        onOpenChange={(nextOpen, details) => {
          vetoOpenSpy(nextOpen)
          if (nextOpen) {
            details.cancel()
          }
        }}
      >
        <ResponsiveDatePickerTrigger
          render={<Button variant="outline" />}
          data-testid="veto-open-trigger"
        >
          <ResponsiveDatePickerValue placeholder="Blocked open" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>Blocked</ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    await page.getByTestId("veto-open-trigger").click()
    await nextFrames(4)
    expect(vetoOpenSpy).toHaveBeenCalledWith(true)
    expect(document.querySelector('[data-slot="calendar"]')).toBeNull()
    await openVetoView.unmount()

    // 2. Vetoing close under dismissPolicy="discard" preserves uncontrolled open AND dirty Staged Draft
    let shouldVetoClose = true
    const onDiscardValueChange = vi.fn()
    const onDiscardCancel = vi.fn()
    const discardView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={new Date(2026, 6, 10)}
        defaultMonth={new Date(2026, 6, 1)}
        commitMode="staged"
        dismissPolicy="discard"
        onValueChange={onDiscardValueChange}
        onCancel={onDiscardCancel}
        onOpenChange={(nextOpen, details) => {
          if (!nextOpen && shouldVetoClose) {
            details.cancel()
          }
        }}
      >
        <ResponsiveDatePickerTrigger
          render={<Button variant="outline" />}
          data-testid="veto-discard-trigger"
        >
          <ResponsiveDatePickerValue placeholder="Pick" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>Veto discard</ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerCalendar />
          <ResponsiveDatePickerFooter>
            <ResponsiveDatePickerReset>Reset</ResponsiveDatePickerReset>
            <ResponsiveDatePickerApply>Apply</ResponsiveDatePickerApply>
          </ResponsiveDatePickerFooter>
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    await page.getByTestId("veto-discard-trigger").click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()

    const day20 = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button[data-day]',
      ),
    ).find((btn) => btn.textContent?.trim() === "20")
    expect(day20).toBeDefined()
    await userEvent.click(day20!)
    await expect
      .poll(() => day20!.getAttribute("data-selected-single"))
      .toBe("true")

    // Press Escape while consumer vetoes close: drawer stays open and dirty draft is NOT discarded
    await userEvent.keyboard("{Escape}")
    await nextFrames(4)
    expect(document.querySelector('[data-slot="calendar"]')).not.toBeNull()
    expect(onDiscardCancel).not.toHaveBeenCalled()
    expect(onDiscardValueChange).not.toHaveBeenCalled()
    expect(day20!.getAttribute("data-selected-single")).toBe("true")
    const resetBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-reset"]',
    )!
    expect(resetBtn.disabled).toBe(false)

    // Allow close -> Apply commits the intact draft (day 20)
    shouldVetoClose = false
    await userEvent.click(
      document.querySelector<HTMLButtonElement>(
        '[data-slot="selection-commit-apply"]',
      )!,
    )
    expect(onDiscardValueChange).toHaveBeenCalledTimes(1)
    expect(onDiscardValueChange.mock.calls[0]?.[0]?.getDate()).toBe(20)
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'), {
        timeout: 2000,
      })
      .toBeNull()
    await discardView.unmount()

    // 3. Vetoing close under dismissPolicy="commit" prevents auto-commit and keeps drawer open
    const onCommitValueChange = vi.fn()
    const commitVetoView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={new Date(2026, 6, 10)}
        defaultMonth={new Date(2026, 6, 1)}
        commitMode="staged"
        dismissPolicy="commit"
        onValueChange={onCommitValueChange}
        onOpenChange={(nextOpen, details) => {
          if (!nextOpen) {
            details.cancel()
          }
        }}
      >
        <ResponsiveDatePickerTrigger
          render={<Button variant="outline" />}
          data-testid="veto-commit-trigger"
        >
          <ResponsiveDatePickerValue placeholder="Pick" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>Veto commit</ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerCalendar />
          <ResponsiveDatePickerFooter />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    await page.getByTestId("veto-commit-trigger").click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()

    const day25 = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button[data-day]',
      ),
    ).find((btn) => btn.textContent?.trim() === "25")
    await userEvent.click(day25!)
    await expect
      .poll(() => day25!.getAttribute("data-selected-single"))
      .toBe("true")

    await userEvent.keyboard("{Escape}")
    await nextFrames(4)
    expect(document.querySelector('[data-slot="calendar"]')).not.toBeNull()
    expect(onCommitValueChange).not.toHaveBeenCalled()
    expect(day25!.getAttribute("data-selected-single")).toBe("true")
    await commitVetoView.unmount()
  })

  it("applies bottom safe-area and --drawer-keyboard-inset clearance once via ResponsivePickerFrame on bottom Drawer and bottom Sheet, and preserves v10 day-button labels", async () => {
    // 1. Bottom Drawer with staged footer + --drawer-keyboard-inset: 160px
    await page.viewport(390, 844)
    const stagedView = await render(
      <ResponsiveDatePicker
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: { surface: "sheet", edge: "bottom" },
          lg: "popover",
        }}
        defaultOpen
        commitMode="staged"
        defaultValue={new Date(2026, 6, 20)}
        defaultMonth={new Date(2026, 6, 1)}
        today={new Date(2026, 6, 15)}
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue placeholder="Pick" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>
              Bottom clearance
            </ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerCalendar />
          <ResponsiveDatePickerFooter />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .not.toBeNull()
    await nextFrames(4)

    const drawerPopup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )!
    const drawerInner = document.querySelector<HTMLElement>(
      '[data-slot="responsive-popover-inner"]',
    )!
    const drawerFrame = document.querySelector<HTMLElement>(
      "[data-responsive-picker-frame]",
    )!
    const drawerCalendarBody = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-calendar"]',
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
    expect(
      Number.parseFloat(getComputedStyle(drawerCalendarBody).paddingBottom),
    ).toBeCloseTo(8, 1)

    // Verify react-day-picker v10 default Today/selected day labels in Chromium
    const dayButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button[data-day]',
      ),
    )
    const todayBtn = dayButtons.find(
      (btn) =>
        !btn.closest("td")?.classList.contains("rdp-outside") &&
        btn.textContent?.trim() === "15",
    )
    const selectedBtn = dayButtons.find(
      (btn) =>
        !btn.closest("td")?.classList.contains("rdp-outside") &&
        btn.textContent?.trim() === "20",
    )
    expect(todayBtn?.getAttribute("aria-label")).toMatch(/^Today, .*July 15.*$/)
    expect(selectedBtn?.getAttribute("aria-label")).toMatch(
      /July 20.*, selected$/,
    )

    const drawerAxe = await runAxe()
    expect(drawerAxe.violations).toEqual([])

    // 2. Live resize to bottom Sheet (800x800): outer popover-inner neutralizes bottom padding via data-[edge=bottom]:pb-0
    await page.viewport(800, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="date-picker-calendar"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")
    await nextFrames(4)

    const sheetInner = document.querySelector<HTMLElement>(
      '[data-slot="responsive-popover-inner"]',
    )!
    expect(sheetInner.getAttribute("data-edge")).toBe("bottom")
    expect(getComputedStyle(sheetInner).paddingBottom).toBe("0px")

    const sheetAxe = await runAxe()
    expect(sheetAxe.violations).toEqual([])
    await stagedView.unmount()

    // 3. Bottom Drawer without footer (immediate mode): frame owns --drawer-keyboard-inset while calendar body retains its px-2 py-2 (8px) design padding
    await page.viewport(390, 844)
    const immediateView = await render(
      <ResponsiveDatePicker
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
        defaultOpen
        defaultValue={new Date(2026, 6, 20)}
        defaultMonth={new Date(2026, 6, 1)}
        today={new Date(2026, 6, 15)}
        locale={fr}
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue placeholder="Choisir" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>
              Sans pied de page
            </ResponsiveDatePickerTitle>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .not.toBeNull()
    await nextFrames(4)

    const immDrawerPopup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )!
    const immDrawerInner = document.querySelector<HTMLElement>(
      '[data-slot="responsive-popover-inner"]',
    )!
    const immDrawerFrame = document.querySelector<HTMLElement>(
      "[data-responsive-picker-frame]",
    )!
    const immCalendarBody = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-calendar"]',
    )!

    immDrawerPopup.style.setProperty("--drawer-keyboard-inset", "160px")
    await nextFrames(2)

    expect(getComputedStyle(immDrawerInner).paddingBottom).toBe("0px")
    expect(getComputedStyle(immDrawerFrame).paddingBottom).toBe("160px")
    expect(getComputedStyle(immCalendarBody).paddingBottom).toBe("8px")

    // Verify react-day-picker French locale day labels work unmodified
    const frButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="calendar"] button[data-day]',
      ),
    )
    const frTodayBtn = frButtons.find(
      (btn) =>
        !btn.closest("td")?.classList.contains("rdp-outside") &&
        btn.textContent?.trim() === "15",
    )
    const frSelectedBtn = frButtons.find(
      (btn) =>
        !btn.closest("td")?.classList.contains("rdp-outside") &&
        btn.textContent?.trim() === "20",
    )
    expect(frTodayBtn?.getAttribute("aria-label")).toMatch(
      /^Aujourd'hui, .*15 juillet/,
    )
    expect(frSelectedBtn?.getAttribute("aria-label")).toMatch(
      /20 juillet.*, sélectionné$/,
    )

    await immediateView.unmount()
  })

  it("restores resetValue in both staged and immediate modes, announces resetValue once without double announcements, and aligns Clear with required", async () => {
    // 1. Staged mode: Reset restores configured resetValue (day 10) rather than committedValue (day 20) and announces resetValue once.
    await page.viewport(390, 844)
    const stagedChange = vi.fn()
    function StagedResetHarness() {
      const [val, setVal] = useState<Date | undefined>(new Date(2026, 6, 20))
      return (
        <ResponsiveDatePicker
          responsive={{ base: "drawer", lg: "popover" }}
          commitMode="staged"
          required
          value={val}
          resetValue={new Date(2026, 6, 10)}
          defaultMonth={new Date(2026, 6, 1)}
          onValueChange={(next) => {
            setVal(next)
            stagedChange(next)
          }}
          getSelectionAnnouncement={(d) => (d ? `Day:${d.getDate()}` : "Empty")}
        >
          <ResponsiveDatePickerTrigger
            render={<Button variant="outline" />}
            data-testid="staged-reset-trigger"
          >
            <ResponsiveDatePickerValue />
          </ResponsiveDatePickerTrigger>
          <ResponsiveDatePickerContent>
            <ResponsiveDatePickerHeader>
              <ResponsiveDatePickerTitle>Reset date</ResponsiveDatePickerTitle>
            </ResponsiveDatePickerHeader>
            <ResponsiveDatePickerCalendar />
            <ResponsiveDatePickerFooter>
              <ResponsiveDatePickerClear />
              <ResponsiveDatePickerReset />
              <ResponsiveDatePickerApply />
            </ResponsiveDatePickerFooter>
          </ResponsiveDatePickerContent>
        </ResponsiveDatePicker>
      )
    }

    const stagedView = await render(<StagedResetHarness />)
    await page.getByTestId("staged-reset-trigger").click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()

    const stagedClear = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-clear"]',
    )!
    const stagedReset = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-reset"]',
    )!
    const stagedLiveRegion = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-live-region"]',
    )!

    // Required disables Clear while Reset stays enabled because committed (20) !== resetValue (10).
    expect(stagedClear.disabled).toBe(true)
    expect(stagedReset.disabled).toBe(false)
    expect(stagedLiveRegion.getAttribute("data-announcement-seq")).toBe("0")

    await userEvent.click(stagedReset)
    expect(stagedChange).not.toHaveBeenCalled()
    expect(stagedReset.disabled).toBe(true)
    expect(stagedLiveRegion.getAttribute("data-announcement-seq")).toBe("1")
    expect(stagedLiveRegion.textContent).toBe("Day:10")

    await stagedView.unmount()

    // 2. Immediate mode: Reset commits resetValue immediately without closing and announces ONCE (no double announcement).
    await page.viewport(1280, 800)
    const immediateChange = vi.fn()
    function ImmediateResetHarness() {
      const [val, setVal] = useState<Date | undefined>(new Date(2026, 6, 20))
      return (
        <ResponsiveDatePicker
          responsive={{ base: "drawer", lg: "popover" }}
          commitMode="immediate"
          required
          value={val}
          resetValue={new Date(2026, 6, 10)}
          defaultMonth={new Date(2026, 6, 1)}
          onValueChange={(next) => {
            setVal(next)
            immediateChange(next)
          }}
          getSelectionAnnouncement={(d) => (d ? `Day:${d.getDate()}` : "Empty")}
        >
          <ResponsiveDatePickerTrigger
            render={<Button variant="outline" />}
            data-testid="immediate-reset-trigger"
          >
            <ResponsiveDatePickerValue />
          </ResponsiveDatePickerTrigger>
          <ResponsiveDatePickerContent>
            <ResponsiveDatePickerCalendar />
            <ResponsiveDatePickerFooter visibility="always">
              <ResponsiveDatePickerClear />
              <ResponsiveDatePickerReset />
            </ResponsiveDatePickerFooter>
          </ResponsiveDatePickerContent>
        </ResponsiveDatePicker>
      )
    }

    const immediateView2 = await render(<ImmediateResetHarness />)
    await page.getByTestId("immediate-reset-trigger").click()
    await expect
      .poll(() => document.querySelector('[data-slot="calendar"]'))
      .not.toBeNull()

    const immClear = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-clear"]',
    )!
    const immReset = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-reset"]',
    )!
    const immLiveRegion = document.querySelector<HTMLElement>(
      '[data-slot="date-picker-live-region"]',
    )!

    expect(immClear.disabled).toBe(true)
    expect(immReset.disabled).toBe(false)
    expect(immLiveRegion.getAttribute("data-announcement-seq")).toBe("0")

    await userEvent.click(immReset)
    expect(immediateChange).toHaveBeenCalledTimes(1)
    expect(immediateChange.mock.calls[0]?.[0]?.getDate()).toBe(10)
    // Popover stays open and live region increments strictly once (not twice!).
    expect(document.querySelector('[data-slot="calendar"]')).not.toBeNull()
    expect(immReset.disabled).toBe(true)
    expect(immLiveRegion.getAttribute("data-announcement-seq")).toBe("1")
    expect(immLiveRegion.textContent).toBe("Day:10")

    await immediateView2.unmount()
  })

  it("keeps future dropdown years reachable in December for captionLayout='dropdown', 'dropdown-years', and ResponsiveDatePickerDemo while respecting explicit endMonth", async () => {
    await page.viewport(1280, 800)
    const defaultClasses = getDefaultClassNames()
    const decToday = new Date(2026, 11, 4, 12, 0, 0)
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(decToday)

    try {
      const getYearSelect = (): HTMLSelectElement => {
        const selects = Array.from(
          document.querySelectorAll<HTMLSelectElement>(
            `select.${defaultClasses.dropdown}`,
          ),
        )
        const yearSelect = selects.find((el) =>
          Array.from(el.options).some((opt) => opt.value === "2026"),
        )
        expect(yearSelect).toBeDefined()
        return yearSelect!
      }

      const assertNextMonthEnabled = () => {
        const nextBtn = document.querySelector<HTMLButtonElement>(
          `.${defaultClasses.button_next}`,
        )!
        expect(nextBtn).not.toBeNull()
        expect(nextBtn.disabled).toBe(false)
        expect(nextBtn.getAttribute("aria-disabled")).not.toBe("true")
      }

      // 1. Both captionLayout="dropdown" and "dropdown-years" allow navigating into 2027 without explicit endMonth
      for (const layout of ["dropdown", "dropdown-years"] as const) {
        function DecemberDropdownHarness() {
          const [date, setDate] = useState<Date | undefined>(undefined)
          return (
            <div className="p-4">
              <ResponsiveDatePicker
                responsive={{ base: "drawer", lg: "popover" }}
                value={date}
                onValueChange={setDate}
                today={decToday}
              >
                <ResponsiveDatePickerTrigger
                  render={<Button variant="outline" />}
                  data-testid={`dec-trigger-${layout}`}
                >
                  <ResponsiveDatePickerValue placeholder="Pick date" />
                </ResponsiveDatePickerTrigger>
                <ResponsiveDatePickerContent>
                  <ResponsiveDatePickerPresets aria-label="Quick presets">
                    <ResponsiveDatePickerPreset
                      value={(today) => addDays(today, 30)}
                    >
                      In 30 days
                    </ResponsiveDatePickerPreset>
                  </ResponsiveDatePickerPresets>
                  <ResponsiveDatePickerCalendar
                    captionLayout={layout}
                    navLayout="after"
                  />
                </ResponsiveDatePickerContent>
              </ResponsiveDatePicker>
            </div>
          )
        }

        const view = await render(<DecemberDropdownHarness />)
        await page.getByTestId(`dec-trigger-${layout}`).click()
        await expect
          .poll(() => document.querySelector('[data-slot="calendar"]'))
          .not.toBeNull()

        assertNextMonthEnabled()
        const yearOptionsBefore = Array.from(getYearSelect().options).map(
          (opt) => opt.value,
        )
        expect(yearOptionsBefore).toContain("2027")

        await page.getByRole("button", { name: "In 30 days" }).click()
        await expect
          .poll(() => document.querySelector('[data-slot="calendar"]'))
          .toBeNull()

        // Re-open and confirm Jan 3, 2027 is displayed, highlighted, and next-month arrow stays enabled
        await page.getByTestId(`dec-trigger-${layout}`).click()
        await expect
          .poll(() => document.querySelector('[data-slot="calendar"]'))
          .not.toBeNull()

        expect(getYearSelect().value).toBe("2027")
        assertNextMonthEnabled()
        const selectedDay = document.querySelector<HTMLButtonElement>(
          '[data-slot="calendar"] button[data-selected-single="true"]',
        )
        expect(selectedDay).not.toBeNull()
        expect(selectedDay?.textContent?.trim()).toBe("3")

        await view.unmount()
      }

      // 2. ResponsiveDatePickerDemo passes explicit startMonth/endMonth (year - 5 .. year + 5) and lands on Jan 3, 2027
      const demoView = await render(
        <div className="p-4">
          <ResponsiveDatePickerDemo />
        </div>,
      )
      await page.getByRole("button", { name: "Pick a date" }).click()
      await expect
        .poll(() => document.querySelector('[data-slot="calendar"]'))
        .not.toBeNull()

      assertNextMonthEnabled()
      const demoYears = Array.from(getYearSelect().options).map(
        (opt) => opt.value,
      )
      expect(demoYears[0]).toBe("2021")
      expect(demoYears.at(-1)).toBe("2031")

      await page.getByRole("button", { name: "In 30 days" }).click()
      await expect
        .poll(() => document.querySelector('[data-slot="calendar"]'))
        .toBeNull()

      const triggerAfterDemo = document.querySelector<HTMLButtonElement>(
        "[data-date-picker-trigger]",
      )!
      await userEvent.click(triggerAfterDemo)
      await expect
        .poll(() => document.querySelector('[data-slot="calendar"]'))
        .not.toBeNull()

      expect(getYearSelect().value).toBe("2027")
      const demoSelectedDay = document.querySelector<HTMLButtonElement>(
        '[data-slot="calendar"] button[data-selected-single="true"]',
      )
      expect(demoSelectedDay?.textContent?.trim()).toBe("3")
      await demoView.unmount()

      // 3. Explicit consumer endMonth is preserved verbatim (never overridden by default future bound)
      const cappedView = await render(
        <div className="p-4">
          <ResponsiveDatePicker
            responsive={{ base: "drawer", lg: "popover" }}
            defaultOpen
            today={decToday}
          >
            <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
              <ResponsiveDatePickerValue placeholder="Pick date" />
            </ResponsiveDatePickerTrigger>
            <ResponsiveDatePickerContent>
              <ResponsiveDatePickerCalendar
                captionLayout="dropdown"
                endMonth={new Date(2026, 11, 1)}
              />
            </ResponsiveDatePickerContent>
          </ResponsiveDatePicker>
        </div>,
      )
      await expect
        .poll(() => document.querySelector('[data-slot="calendar"]'))
        .not.toBeNull()

      const cappedYears = Array.from(getYearSelect().options).map(
        (opt) => opt.value,
      )
      expect(cappedYears).not.toContain("2027")
      const cappedNextBtn = document.querySelector<HTMLButtonElement>(
        `.${defaultClasses.button_next}`,
      )!
      expect(
        cappedNextBtn.disabled ||
          cappedNextBtn.getAttribute("aria-disabled") === "true",
      ).toBe(true)
      await cappedView.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it("re-zones uncontrolledMonth and static UTC presets in resolvedTimeZone regardless of host timezone", async () => {
    await page.viewport(1280, 800)
    // 2026-12-01T00:00:00.000Z is Dec 1 in Asia/Tokyo (+09:00) and Nov 30 in America/New_York (-05:00)
    const boundaryInstant = new Date("2026-12-01T00:00:00.000Z")

    const tokyoView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultOpen
        defaultValue={boundaryInstant}
        timeZone="Asia/Tokyo"
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue placeholder="Tokyo" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )
    await expect
      .poll(() =>
        document.querySelector(".rdp-caption_label")?.textContent?.trim(),
      )
      .toContain("December 2026")
    await tokyoView.unmount()

    const nyView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultOpen
        defaultMonth={new Date("2026-07-01T12:00:00.000Z")}
        timeZone="America/New_York"
        commitMode="staged"
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue placeholder="NY" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerPresets aria-label="TZ presets">
            <ResponsiveDatePickerPreset
              data-testid="static-boundary"
              value={boundaryInstant}
            >
              Boundary
            </ResponsiveDatePickerPreset>
          </ResponsiveDatePickerPresets>
          <ResponsiveDatePickerCalendar />
          <ResponsiveDatePickerFooter />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    await expect
      .poll(() =>
        document.querySelector(".rdp-caption_label")?.textContent?.trim(),
      )
      .toContain("July 2026")
    await page.getByTestId("static-boundary").click()
    await expect
      .poll(() =>
        document.querySelector(".rdp-caption_label")?.textContent?.trim(),
      )
      .toContain("November 2026")
    await nyView.unmount()
  })

  it("anchors westward timeZone months, aligns RTL me-auto footer, supports layout='bottom' & polymorphic presets, and memoizes CalendarAdapter", async () => {
    await page.viewport(1280, 800)

    // 1. Westward timeZone switches keep uncontrolled wall month anchored
    function TimeZoneSwitchHarness() {
      const [tz, setTz] = useState("Asia/Tokyo")
      return (
        <div className="p-4">
          <ResponsiveDatePicker
            responsive={{ base: "drawer", lg: "popover" }}
            defaultOpen
            defaultMonth={new Date("2026-07-01T00:00:00.000+09:00")}
            timeZone={tz}
          >
            <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
              <ResponsiveDatePickerValue placeholder="TZ date" />
            </ResponsiveDatePickerTrigger>
            <ResponsiveDatePickerContent>
              <ResponsiveDatePickerHeader>
                <ResponsiveDatePickerTitle>TZ month</ResponsiveDatePickerTitle>
                <button
                  type="button"
                  data-testid="switch-ny"
                  onClick={() => setTz("America/New_York")}
                >
                  NY
                </button>
                <button
                  type="button"
                  data-testid="switch-honolulu"
                  onClick={() => setTz("Pacific/Honolulu")}
                >
                  Honolulu
                </button>
              </ResponsiveDatePickerHeader>
              <ResponsiveDatePickerCalendar />
            </ResponsiveDatePickerContent>
          </ResponsiveDatePicker>
        </div>
      )
    }

    const tzView = await render(<TimeZoneSwitchHarness />)
    await expect
      .poll(() =>
        document.querySelector(".rdp-caption_label")?.textContent?.trim(),
      )
      .toContain("July 2026")

    await page.getByTestId("switch-ny").click()
    await nextFrames(2)
    expect(
      document.querySelector(".rdp-caption_label")?.textContent?.trim(),
    ).toContain("July 2026")

    const nextBtn =
      document.querySelector<HTMLButtonElement>(".rdp-button_next")!
    await userEvent.click(nextBtn)
    await expect
      .poll(() =>
        document.querySelector(".rdp-caption_label")?.textContent?.trim(),
      )
      .toContain("August 2026")

    await page.getByTestId("switch-honolulu").click()
    await nextFrames(2)
    expect(
      document.querySelector(".rdp-caption_label")?.textContent?.trim(),
    ).toContain("August 2026")
    await tzView.unmount()

    // 2. RTL me-auto footer alignment + layout="bottom" + polymorphic non-button preset omitting type="button" + CalendarAdapter memoization
    const dayRenders = vi.fn()
    const stableComponents: Partial<CustomComponents> = {
      Day: (dayProps) => {
        dayRenders()
        const { day: _day, modifiers: _modifiers, ...tdProps } = dayProps
        return <td {...tdProps} />
      },
    }
    const onValueChange = vi.fn()

    function RtlAndMemoHarness() {
      const [tick, setTick] = useState(0)
      const selected = new Date("2026-07-15T12:00:00.000Z")
      const today = new Date("2026-07-15T12:00:00.000Z")
      const month = new Date("2026-07-01T12:00:00.000Z")

      return (
        <div dir="rtl" className="p-4">
          <ResponsiveDatePicker
            responsive={{ base: "drawer", lg: "popover" }}
            defaultOpen
            value={selected}
            onValueChange={onValueChange}
            month={month}
            today={today}
            timeZone="UTC"
            commitMode="staged"
          >
            <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
              <ResponsiveDatePickerValue placeholder="Date" />
            </ResponsiveDatePickerTrigger>
            <ResponsiveDatePickerContent>
              <ResponsiveDatePickerHeader>
                <ResponsiveDatePickerTitle>RTL date</ResponsiveDatePickerTitle>
                <button
                  type="button"
                  data-testid="memo-tick"
                  onClick={() => setTick((n) => n + 1)}
                >
                  Tick {tick}
                </button>
              </ResponsiveDatePickerHeader>
              <ResponsiveDatePickerPresets layout="bottom">
                <ResponsiveDatePickerPreset
                  data-testid="poly-preset"
                  value={new Date("2026-07-20T12:00:00.000Z")}
                  render={<div />}
                  nativeButton={false}
                >
                  July 20
                </ResponsiveDatePickerPreset>
              </ResponsiveDatePickerPresets>
              <ResponsiveDatePickerCalendar
                month={month}
                today={today}
                timeZone="UTC"
                components={stableComponents}
              />
              <ResponsiveDatePickerFooter />
            </ResponsiveDatePickerContent>
          </ResponsiveDatePicker>
        </div>
      )
    }

    document.documentElement.dir = "rtl"
    const rtlView = await render(<RtlAndMemoHarness />)
    try {
      await expect
        .poll(() => document.querySelector('[data-slot="calendar"]'))
        .not.toBeNull()
      await nextFrames(3)

      // RTL footer: Clear (me-auto) sits on the inline-start (right) edge, Apply on inline-end (left) edge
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

      // layout="bottom" places presets below calendar
      const presetsEl = document.querySelector<HTMLElement>(
        '[data-slot="date-picker-presets"]',
      )!
      const calEl = document.querySelector<HTMLElement>(
        '[data-slot="date-picker-calendar"]',
      )!
      expect(presetsEl.getAttribute("data-presets-layout")).toBe("bottom")
      expect(presetsEl.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        calEl.getBoundingClientRect().bottom - 2,
      )

      // Polymorphic non-button preset omits invalid type="button" and activates on click
      const polyPreset = document.querySelector<HTMLElement>(
        '[data-testid="poly-preset"]',
      )!
      expect(polyPreset.tagName).toBe("DIV")
      expect(polyPreset.hasAttribute("type")).toBe(false)

      // Focus the unrelated button first so DayPicker's initial-focus onBlur settles,
      // then verify unrelated parent re-renders with fresh Date instances of identical
      // timestamps trigger 0 CalendarAdapter re-renders.
      await page.getByTestId("memo-tick").click()
      await expect
        .element(page.getByTestId("memo-tick"))
        .toHaveTextContent("Tick 1")
      const rendersBeforeTick = dayRenders.mock.calls.length
      expect(rendersBeforeTick).toBeGreaterThan(0)
      await page.getByTestId("memo-tick").click()
      await expect
        .element(page.getByTestId("memo-tick"))
        .toHaveTextContent("Tick 2")
      expect(dayRenders.mock.calls.length).toBe(rendersBeforeTick)

      const axeResults = await runAxe()
      expect(axeResults.violations).toEqual([])
    } finally {
      document.documentElement.dir = ""
      await rtlView.unmount()
    }
  })

  it("advances Next Month cleanly when Calendar overrides timeZone east of root timeZone", async () => {
    const view = await render(
      <main>
        <ResponsiveDatePicker
          timeZone="America/Los_Angeles"
          defaultMonth={new Date("2026-06-15T12:00:00.000Z")}
          defaultOpen
        >
          <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
            <ResponsiveDatePickerValue placeholder="Pick date" />
          </ResponsiveDatePickerTrigger>
          <ResponsiveDatePickerContent>
            <ResponsiveDatePickerHeader>
              <ResponsiveDatePickerTitle>
                Tokyo calendar
              </ResponsiveDatePickerTitle>
            </ResponsiveDatePickerHeader>
            <ResponsiveDatePickerCalendar timeZone="Asia/Tokyo" />
          </ResponsiveDatePickerContent>
        </ResponsiveDatePicker>
      </main>,
    )

    try {
      await expect.element(page.getByText("June 2026")).toBeVisible()
      await page.getByRole("button", { name: /next month/i }).click()
      await expect.element(page.getByText("July 2026")).toBeVisible()
      await page.getByRole("button", { name: /next month/i }).click()
      await expect.element(page.getByText("August 2026")).toBeVisible()
    } finally {
      await view.unmount()
    }
  })
})
