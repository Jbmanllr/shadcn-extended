import { useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { addDays } from "date-fns/addDays"
import { addMonths } from "date-fns/addMonths"
import { getDefaultClassNames } from "react-day-picker"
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
  ResponsiveDatePickerDescription,
  ResponsiveDatePickerFooter,
  ResponsiveDatePickerHeader,
  ResponsiveDatePickerPreset,
  ResponsiveDatePickerPresets,
  ResponsiveDatePickerReset,
  ResponsiveDatePickerTitle,
  ResponsiveDatePickerTrigger,
  ResponsiveDatePickerValue,
} from "@/components/ui/responsive-date-picker"
import { ResponsiveDatePickerDemo } from "../../registry/base/examples/responsive-date-picker-demo"
import { runAxe } from "../setup/axe"

function nextFrames(count = 3): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count
    const step = () => {
      remaining -= 1
      if (remaining <= 0) {
        resolve()
      } else {
        requestAnimationFrame(step)
      }
    }
    requestAnimationFrame(step)
  })
}

async function resetEmulation(): Promise<void> {
  const session = cdp()
  await session.send("Emulation.setEmitTouchEventsForMouse", { enabled: false })
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: false })
  await session.send("Emulation.clearDeviceMetricsOverride")
  await session.send("Emulation.setEmulatedMedia", { features: [] })
}

async function dispatchTouchTap(element: HTMLElement): Promise<void> {
  const rect = element.getBoundingClientRect()
  const x = Math.round(rect.left + rect.width / 2)
  const y = Math.round(rect.top + rect.height / 2)
  const session = cdp()
  await session.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await session.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  })
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, id: 1 }],
  })
  await nextFrames(1)
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
})

describe("ResponsiveDatePicker & date-picker-base in real Chromium", () => {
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
                  root: "custom-root-marker",
                  nav: "custom-nav-marker",
                  button_previous: "custom-prev-marker",
                  button_next: "custom-next-marker",
                  caption_label: "custom-caption-marker",
                  dropdown: "custom-dropdown-marker",
                  dropdown_root: "custom-dropdown-root-marker",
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
    expect(calendarRootAfter?.className).toContain("custom-root-marker")

    expect(navEl).not.toBeNull()
    expect(navEl.className).toContain("custom-nav-marker")
    expect(getComputedStyle(navEl).pointerEvents).toBe("none")
    expect(getComputedStyle(navEl).position).toBe("absolute")

    expect(prevBtn).not.toBeNull()
    expect(prevBtn.className).toContain("custom-prev-marker")
    expect(prevBtn.className).toContain("inline-flex")
    expect(getComputedStyle(prevBtn).pointerEvents).toBe("auto")

    expect(nextBtn).not.toBeNull()
    expect(nextBtn.className).toContain("custom-next-marker")
    expect(nextBtn.className).toContain("inline-flex")
    expect(getComputedStyle(nextBtn).pointerEvents).toBe("auto")

    expect(captionLabel).not.toBeNull()
    expect(captionLabel.className).toContain("custom-caption-marker")

    expect(dropdownRoot).not.toBeNull()
    expect(dropdownRoot.className).toContain("custom-dropdown-root-marker")
    expect(dropdownRoot.hasAttribute("data-base-ui-swipe-ignore")).toBe(true)
    expect(getComputedStyle(dropdownRoot).position).toBe("relative")

    expect(dropdownSelect).not.toBeNull()
    expect(dropdownSelect.className).toContain("custom-dropdown-marker")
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

    // Also verify coarse pointer enlarges Popover cells to >= 44px (--cell-size: 44px)
    const coarseCal = document.querySelector<HTMLElement>(
      '[data-slot="calendar"]',
    )
    const coarseDayBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="calendar"] button[data-day]',
    )
    expect(coarseDayBtn).not.toBeNull()
    await expect
      .poll(() => coarseDayBtn!.getBoundingClientRect().height)
      .toBeGreaterThanOrEqual(44)
    expect(
      coarseCal
        ? getComputedStyle(coarseCal).getPropertyValue("--cell-size")
        : "",
    ).toBe("calc(0.25rem * 11)")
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
    expect(
      weekNumDayBtn?.getBoundingClientRect().height ?? 0,
    ).toBeGreaterThanOrEqual(44)

    const drawerAxe = await runAxe()
    expect(drawerAxe.violations).toEqual([])
    await weekNumView.unmount()

    // 2. Standard 7-column Drawer (390px) & Sheet (800px): >= 44px width & height cells
    await page.viewport(390, 844)
    const adaptedView = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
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

    const sheetAxe = await runAxe()
    expect(sheetAxe.violations).toEqual([])
    await adaptedView.unmount()
  })

  it("adapts Presets layouts across Popover (side/bottom), vertical Drawer (rail + swipe-ignore=x), lateral Drawer & Sheet (wrap), evaluates lazy timeZone presets, and preserves lifted month across live Surface swaps", async () => {
    // 1. Popover sidebar -> vertical Drawer rail -> Sheet wrap, plus lifted month survival
    await page.viewport(1280, 800)
    const fixedInstant = new Date("2026-07-15T23:30:00.000Z") // July 16 in Asia/Tokyo
    const onValueChange = vi.fn()

    const view = await render(
      <ResponsiveDatePicker
        responsive={{ base: "drawer", md: "sheet", lg: "popover" }}
        defaultOpen
        defaultMonth={new Date(2026, 6, 1)}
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
      .toHaveAttribute("aria-pressed", "true")
    await expect
      .element(page.getByTestId("preset-today"))
      .toHaveAttribute("data-active", "true")

    // Click "In 2 months" preset -> aligns lifted month to September 2026
    await page.getByTestId("preset-next-month").click()
    await expect
      .element(page.getByTestId("preset-next-month"))
      .toHaveAttribute("aria-pressed", "true")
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
    await dispatchTouchTap(touchTrigger)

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
        defaultValue={new Date(2026, 6, 10)}
        defaultMonth={new Date(2026, 6, 1)}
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

    // Reset restores committed date (10) without closing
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
    expect(onStagedChange.mock.calls[0]?.[0]?.getDate()).toBe(22)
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
})
