import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { TimePickersPlayground } from "../../../../apps/docs/src/playgrounds/time-pickers/time-pickers-playground"
import { runAxe } from "../../../setup/axe"
import {
  emulateCoarseTouch,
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

describe("TimePickersPlayground workbench (#246)", () => {
  it("keeps CLS <= 0.001 and zero section shift when canceling a staged TimeRangePicker edit", async () => {
    await emulateFineDesktop(1280, 900)

    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)

    // Switch to TimeRangePicker + Staged + Allow overnight (+1d)
    const familyGroup = page.getByRole("group", {
      name: "Time Pickers Playground picker family",
    })
    await userEvent.click(
      familyGroup.getByRole("button", { name: "TimeRangePicker" }),
    )

    const commitGroup = page.getByRole("group", {
      name: "Time Pickers Playground commit mode",
    })
    await userEvent.click(commitGroup.getByRole("button", { name: "Staged" }))

    const overnightGroup = page.getByRole("group", {
      name: "Time Pickers Playground allow overnight",
    })
    await userEvent.click(
      overnightGroup.getByRole("button", { name: "Allow overnight (+1d)" }),
    )

    await nextFrames(3)

    const datetimeStage = document.querySelector<HTMLElement>(
      '[data-testid="datetime-playground-stage"]',
    )!
    const liveReadout = document.querySelector<HTMLElement>(
      '[data-testid="time-range-playground-live-state"]',
    )!
    expect(datetimeStage).not.toBeNull()
    expect(liveReadout).not.toBeNull()

    const baselineTop = getDocumentTop(datetimeStage)
    const baselineReadoutLeft = getDocumentLeft(liveReadout)
    const baselineReadoutTop = getDocumentTop(liveReadout)

    // Open TimeRangePicker popover
    const stage = page.getByTestId("time-playground-stage")
    const trigger = stage.getByRole("button").first()
    await userEvent.click(trigger)
    const popupEl = await waitForPopupSettled('[data-slot="popover-content"]')

    // Stage Clear (empties duration readout) and then overnight preset (lengthens status badge)
    const clearBtn = Array.from(
      popupEl.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => btn.textContent?.trim() === "Clear")
    expect(clearBtn).toBeDefined()
    await userEvent.click(clearBtn!)
    await nextFrames(2)
    const afterClearTop = getDocumentTop(datetimeStage)
    const afterClearReadoutLeft = getDocumentLeft(liveReadout)
    const afterClearReadoutTop = getDocumentTop(liveReadout)

    const overnightBtn = Array.from(
      popupEl.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => /\+1d/i.test(btn.textContent ?? ""))
    expect(overnightBtn).toBeDefined()
    await userEvent.click(overnightBtn!)
    await nextFrames(2)
    const afterStageTop = getDocumentTop(datetimeStage)
    const afterStageReadoutTop = getDocumentTop(liveReadout)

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

    const cancelBtn = Array.from(
      popupEl.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => btn.textContent?.trim() === "Cancel")
    expect(cancelBtn).toBeDefined()
    await userEvent.click(cancelBtn!)
    await waitForNoEndingOverlays()
    await nextFrames(4)
    observer?.disconnect()

    const afterCancelTop = getDocumentTop(datetimeStage)
    const afterCancelReadoutLeft = getDocumentLeft(liveReadout)

    expect(Math.abs(afterClearTop - baselineTop)).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(afterClearReadoutLeft - baselineReadoutLeft),
    ).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(afterClearReadoutTop - baselineReadoutTop),
    ).toBeLessThanOrEqual(0.5)
    expect(Math.abs(afterStageTop - baselineTop)).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(afterStageReadoutTop - baselineReadoutTop),
    ).toBeLessThanOrEqual(0.5)
    expect(Math.abs(afterCancelTop - baselineTop)).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(afterCancelReadoutLeft - baselineReadoutLeft),
    ).toBeLessThanOrEqual(0.5)
    expect(clsScore).toBeLessThanOrEqual(0.001)
  })

  it("wraps 4-column second + 12h Popover header cleanly without excess right whitespace and formats presets by Hour Cycle", async () => {
    await emulateFineDesktop(1280, 900)

    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)

    // Switch granularity to "second" (Hour Cycle defaults to 12h)
    const granularityGroup = page.getByRole("group", {
      name: "Time Pickers Playground time granularity",
    })
    await userEvent.click(
      granularityGroup.getByRole("button", { name: "second" }),
    )
    await nextFrames(2)

    const stage = page.getByTestId("time-playground-stage")
    await userEvent.click(stage.getByRole("button").first())
    const popupEl = await waitForPopupSettled('[data-slot="popover-content"]')

    // Measure empty whitespace to the right of the Period column inside the 4-column Popover
    const columnListboxes = Array.from(
      popupEl.querySelectorAll<HTMLElement>('[role="listbox"]'),
    )
    expect(columnListboxes).toHaveLength(4)
    const periodRect = columnListboxes[3]!.getBoundingClientRect()
    const popupRect = popupEl.getBoundingClientRect()
    const rightGapPx = popupRect.right - periodRect.right
    // Header description must not stretch empty whitespace beside Period
    expect(rightGapPx).toBeLessThanOrEqual(36)

    // Presets must display 12-hour labels while Hour Cycle is 12h
    const presetsGroup12 = popupEl.querySelector<HTMLElement>(
      '[aria-label="Time Pickers Playground TimePicker presets"]',
    )!
    expect(presetsGroup12).not.toBeNull()
    const presetButtons12 = Array.from(
      presetsGroup12.querySelectorAll<HTMLButtonElement>("button"),
    ).map((btn) => btn.textContent?.trim())
    expect(presetButtons12).toEqual(["08:00 AM", "12:30 PM", "05:45 PM"])

    // Close popover, switch Hour Cycle to 24h, reopen, and verify 24h preset labels
    await userEvent.keyboard("{Escape}")
    await waitForNoEndingOverlays()

    const hourCycleGroup = page.getByRole("group", {
      name: "Time Pickers Playground hour cycle",
    })
    await userEvent.click(hourCycleGroup.getByRole("button", { name: "24h" }))
    await nextFrames(2)

    await userEvent.click(stage.getByRole("button").first())
    const popupEl24 = await waitForPopupSettled('[data-slot="popover-content"]')
    const presetsGroup24 = popupEl24.querySelector<HTMLElement>(
      '[aria-label="Time Pickers Playground TimePicker presets"]',
    )!
    const presetButtons24 = Array.from(
      presetsGroup24.querySelectorAll<HTMLButtonElement>("button"),
    ).map((btn) => btn.textContent?.trim())
    expect(presetButtons24).toEqual(["08:00", "12:30", "17:45"])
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
          name: /Time Pickers/i,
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

  it("sizes DateTimeDstInspector Earlier/Later buttons >= 44 px on coarse pointers and adapted Surfaces with semantic active contrast in Light and Dark themes", async () => {
    await emulateCoarseTouch(375, 812)

    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    await nextFrames(3)

    const inspector = document.querySelector<HTMLElement>(
      '[data-testid="datetime-playground-dst-inspector"]',
    )!
    expect(inspector).not.toBeNull()

    const earlierBtn = Array.from(
      inspector.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => btn.textContent?.trim() === "Earlier")!
    const laterBtn = Array.from(
      inspector.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => btn.textContent?.trim() === "Later")!
    expect(earlierBtn).toBeDefined()
    expect(laterBtn).toBeDefined()

    // Coarse / adapted Drawer surface touch target >= 44x44 px
    const earlierRect = earlierBtn.getBoundingClientRect()
    const laterRect = laterBtn.getBoundingClientRect()
    expect(earlierRect.height).toBeGreaterThanOrEqual(44)
    expect(earlierRect.width).toBeGreaterThanOrEqual(44)
    expect(laterRect.height).toBeGreaterThanOrEqual(44)
    expect(laterRect.width).toBeGreaterThanOrEqual(44)

    // Semantic aria-pressed state + WCAG AA Light-mode contrast check
    expect(earlierBtn.getAttribute("aria-pressed")).toBe("true")
    expect(laterBtn.getAttribute("aria-pressed")).toBe("false")
    const lightActiveBg = getComputedStyle(earlierBtn).backgroundColor
    const lightInactiveBg = getComputedStyle(laterBtn).backgroundColor
    expect(lightActiveBg).not.toBe(lightInactiveBg)
    const lightContrast = await runAxe(inspector, {
      runOnly: { type: "rule", values: ["color-contrast"] },
    })
    expect(lightContrast.violations).toEqual([])
    expect(lightContrast.passes.some((p) => p.id === "color-contrast")).toBe(
      true,
    )

    // Toggle to Later in Dark mode and verify WCAG AA active/inactive contrast
    document.documentElement.classList.add("dark")
    await userEvent.click(laterBtn)
    await nextFrames(2)

    expect(earlierBtn.getAttribute("aria-pressed")).toBe("false")
    expect(laterBtn.getAttribute("aria-pressed")).toBe("true")
    const darkActiveBg = getComputedStyle(laterBtn).backgroundColor
    const darkInactiveBg = getComputedStyle(earlierBtn).backgroundColor
    expect(darkActiveBg).not.toBe(darkInactiveBg)
    const darkContrast = await runAxe(inspector, {
      runOnly: { type: "rule", values: ["color-contrast"] },
    })
    expect(darkContrast.violations).toEqual([])
    expect(darkContrast.passes.some((p) => p.id === "color-contrast")).toBe(
      true,
    )
  })

  it("uses typographic → arrows instead of ASCII -> across workbench descriptions", async () => {
    await emulateFineDesktop(1280, 900)

    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    await nextFrames(2)

    const root = document.querySelector<HTMLElement>(
      '[data-testid="time-pickers-playground-root"]',
    )!
    expect(root.textContent).not.toContain("->")
    expect(root.textContent).toContain("→")

    // Cycle through representative zones to confirm every zone note uses →
    const zoneGroup = page.getByRole("group", {
      name: "Time Pickers Playground time zone",
    })
    for (const zone of [
      "Europe/Paris",
      "Australia/Lord_Howe",
      "America/Havana",
      "Pacific/Apia",
    ]) {
      await userEvent.click(zoneGroup.getByRole("button", { name: zone }))
      await nextFrames(1)
      expect(root.textContent).not.toContain("->")
    }
  })

  it("exposes hourStep, isTimeDisabled, and disabledBehavior='focusable' controls in the Time workbench", async () => {
    await emulateFineDesktop(1280, 900)

    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)

    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground time view" })
        .getByRole("button", { name: "Slots" }),
    )
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground hour cycle" })
        .getByRole("button", { name: "24h" }),
    )
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground minute step" })
        .getByRole("button", { name: "30 min" }),
    )
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground hour step" })
        .getByRole("button", { name: "2h" }),
    )
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground isTimeDisabled" })
        .getByRole("button", { name: "Block 12:00–13:00" }),
    )
    await userEvent.click(
      page
        .getByRole("group", {
          name: "Time Pickers Playground disabledBehavior",
        })
        .getByRole("button", { name: "focusable" }),
    )

    const stage = page.getByTestId("time-playground-stage")
    await userEvent.click(stage.getByRole("button").first())
    const popupEl = await waitForPopupSettled('[data-slot="popover-content"]')

    const slots = Array.from(
      popupEl.querySelectorAll<HTMLButtonElement>('[data-slot*="slot"]'),
    )
    const labels = slots.map((s) => s.textContent?.trim())

    // hourStep=2 omits odd hours (e.g. 01:00, 11:00) and includes even hours (10:00, 12:00)
    expect(labels).toContain("10:00")
    expect(labels).toContain("12:00")
    expect(labels).not.toContain("11:00")

    // isTimeDisabled blocks 12:00 and disabledBehavior="focusable" keeps it focusable (aria-disabled, not native disabled)
    const noonSlot = slots.find((s) => s.textContent?.trim() === "12:00")!
    expect(noonSlot).toBeDefined()
    expect(noonSlot.getAttribute("aria-disabled")).toBe("true")
    expect(noonSlot.disabled).toBe(false)
  })

  it("verifies minDurationSeconds/maxDurationSeconds 2-click restart and Sticky Duration overnight +1d rollover", async () => {
    await emulateFineDesktop(1280, 900)

    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)

    // Switch to TimeRangePicker (mounts inline 2-click TimeRangePickerSlots panel)
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground picker family" })
        .getByRole("button", { name: "TimeRangePicker" }),
    )
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground hour cycle" })
        .getByRole("button", { name: "24h" }),
    )
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground minute step" })
        .getByRole("button", { name: "30 min" }),
    )
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground duration bounds" })
        .getByRole("button", { name: "30m – 2h" }),
    )
    await nextFrames(2)

    // In inline 2-click panel, click 09:00 then 13:00 (4h > maxDurationSeconds 2h) -> Spec 1 restarts partial range from 13:00
    const inlinePanel = document.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-panel"]',
    )!
    expect(inlinePanel).not.toBeNull()
    const findInlineSlot = (value: string) =>
      inlinePanel.querySelector<HTMLButtonElement>(
        `button[data-slot-value="${value}"]`,
      )!

    await userEvent.click(findInlineSlot("09:00"))
    await nextFrames(1)
    await userEvent.click(findInlineSlot("13:00"))
    await nextFrames(1)
    // Now click 14:30 (1h 30m within 30m – 2h) -> commits 13:00 – 14:30
    await userEvent.click(findInlineSlot("14:30"))
    await nextFrames(2)

    const readout = document.querySelector<HTMLElement>(
      '[data-testid="time-range-playground-live-state"]',
    )!
    expect(readout.textContent).toContain("Committed: 13:00 – 14:30")

    // Verify Sticky Duration (preserve) + allowOvernight (+1d) rollover:
    // Switch Duration bounds back to Unbounded, enable Allow overnight (+1d), open popover, select Start = 23:00 -> End rolls over to 00:30 (+1d)
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground duration bounds" })
        .getByRole("button", { name: "Unbounded" }),
    )
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground allow overnight" })
        .getByRole("button", { name: "Allow overnight (+1d)" }),
    )
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground time view" })
        .getByRole("button", { name: "Slots" }),
    )
    await nextFrames(2)

    const stage = page.getByTestId("time-playground-stage")
    await userEvent.click(stage.getByRole("button").first())
    const popupEl = await waitForPopupSettled('[data-slot="popover-content"]')

    const slot2300 = popupEl.querySelector<HTMLButtonElement>(
      'button[data-slot-value="23:00"]',
    )!
    expect(slot2300).toBeDefined()
    await userEvent.click(slot2300)
    await nextFrames(2)

    expect(readout.textContent).toContain("Committed: 23:00 – 00:30")
    expect(readout.textContent).toContain("Overnight (+1d)")
  })

  it("exposes dismissPolicy='prevent' and dismissPolicy='commit' for staged edits", async () => {
    await emulateFineDesktop(1280, 900)

    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)

    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground commit mode" })
        .getByRole("button", { name: "Staged" }),
    )
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground dismissPolicy" })
        .getByRole("button", { name: "prevent" }),
    )

    const stage = page.getByTestId("time-playground-stage")
    await userEvent.click(stage.getByRole("button").first())
    const popupEl = await waitForPopupSettled('[data-slot="popover-content"]')

    // Make draft dirty via preset 08:00 AM
    const presetBtn = Array.from(
      popupEl.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => btn.textContent?.trim() === "08:00 AM")!
    await userEvent.click(presetBtn)
    await nextFrames(1)

    // Escape should be prevented when draft is dirty
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(
      document.querySelector('[data-slot="popover-content"]'),
    ).not.toBeNull()

    // Cancel explicitly closes
    const cancelBtn = Array.from(
      popupEl.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => btn.textContent?.trim() === "Cancel")!
    await userEvent.click(cancelBtn)
    await waitForNoEndingOverlays()

    // Switch dismissPolicy to "commit"
    await userEvent.click(
      page
        .getByRole("group", { name: "Time Pickers Playground dismissPolicy" })
        .getByRole("button", { name: "commit" }),
    )
    await userEvent.click(stage.getByRole("button").first())
    const popupCommitEl = await waitForPopupSettled(
      '[data-slot="popover-content"]',
    )
    const presetCommitBtn = Array.from(
      popupCommitEl.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => btn.textContent?.trim() === "05:45 PM")!
    await userEvent.click(presetCommitBtn)
    await nextFrames(1)

    // Escape commits dirty draft under dismissPolicy="commit"
    await userEvent.keyboard("{Escape}")
    await waitForNoEndingOverlays()

    const liveState = document.querySelector<HTMLElement>(
      '[data-testid="time-playground-live-state"]',
    )!
    expect(liveState.textContent).toContain("Committed: 17:45")
  })

  it("exposes formValueFormat='iso-offset', defaultTime, and Base UI Field.Root form integration with zero axe violations and zero console warnings", async () => {
    await emulateFineDesktop(1280, 900)

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    try {
      await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
      await nextFrames(2)

      // 1. Time workbench Base UI Field.Root mode submits committed value
      await userEvent.click(
        page
          .getByRole("group", {
            name: "Time Pickers Playground Field.Root mode",
          })
          .getByRole("button", { name: "Field.Root" }),
      )
      await nextFrames(2)

      await userEvent.click(
        page.getByRole("button", { name: "Submit Time Form" }),
      )
      await nextFrames(1)
      const timeFormOutput = document.querySelector<HTMLElement>(
        '[data-testid="time-playground-form-output"]',
      )!
      expect(timeFormOutput.textContent).toContain("playgroundTime=09:30")

      // Confirm Field.Root mode has 0 px RTL horizontal overflow too
      document.documentElement.dir = "rtl"
      await nextFrames(2)
      expect(
        document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ).toBe(0)
      document.documentElement.removeAttribute("dir")

      // 2. DateTime workbench formValueFormat="iso-offset" + Field.Root
      await userEvent.click(
        page
          .getByRole("group", {
            name: "Time Pickers Playground formValueFormat",
          })
          .getByRole("button", { name: "iso-offset" }),
      )
      await userEvent.click(
        page
          .getByRole("group", {
            name: "Time Pickers Playground datetime Field.Root mode",
          })
          .getByRole("button", { name: "Field.Root" }),
      )
      await nextFrames(2)

      await userEvent.click(
        page.getByRole("button", { name: "Submit DateTime Form" }),
      )
      await nextFrames(1)
      const dtFormOutput = document.querySelector<HTMLElement>(
        '[data-testid="datetime-playground-form-output"]',
      )!
      // Fall-back earlier occurrence in America/New_York (Nov 1 2026 01:30 EDT = -04:00)
      expect(dtFormOutput.textContent).toContain(
        "scheduledAt=2026-11-01T01:30:00-04:00",
      )

      // 3. defaultTime seeds time when selecting a day from an empty value
      await userEvent.click(
        page
          .getByRole("group", {
            name: "Time Pickers Playground defaultTime",
          })
          .getByRole("button", { name: "02:30 PM" }),
      )
      await userEvent.click(page.getByRole("button", { name: "Clear value" }))
      await nextFrames(2)

      const dtStage = page.getByTestId("datetime-playground-stage")
      await userEvent.click(
        dtStage.getByRole("button", { name: /Pick date & time/i }),
      )
      const dtPopup = await waitForPopupSettled('[data-slot="popover-content"]')
      const day15Btn = Array.from(
        dtPopup.querySelectorAll<HTMLButtonElement>("button"),
      ).find((btn) => btn.textContent?.trim() === "15" && !btn.disabled)!
      expect(day15Btn).toBeDefined()
      await userEvent.click(day15Btn)
      await nextFrames(2)

      expect(
        document.querySelector('[data-testid="datetime-playground-stage"]')
          ?.textContent,
      ).toContain("14:30")

      await userEvent.keyboard("{Escape}")
      await waitForNoEndingOverlays()

      // 4. Zero axe violations & zero console errors/warnings
      const results = await runAxe(document.body)
      expect(results.violations).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      errorSpy.mockRestore()
      warnSpy.mockRestore()
    }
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

    // Pick 05:45 PM preset -> stages draft without committing
    const preset1745 = Array.from(
      drawerPopup.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => btn.textContent?.trim() === "05:45 PM")!
    expect(preset1745).toBeDefined()
    await userEvent.click(preset1745)
    await nextFrames(1)
    expect(
      document.querySelector('[data-testid="adaptive-time-picker-draft"]')
        ?.textContent,
    ).toContain("17:45")
    expect(
      document.querySelector('[data-testid="adaptive-time-picker-committed"]')
        ?.textContent,
    ).toContain("09:30")

    // Live Surface Swap DrawerKeyboardShell -> Popover preserves open session & Staged Draft
    await userEvent.click(page.getByTestId("adaptive-time-picker-swap-surface"))
    const popoverEl = await waitForPopupSettled('[data-slot="popover-content"]')
    expect(popoverEl.getAttribute("data-testid")).toBe(
      "adaptive-time-picker-popover",
    )
    expect(
      document.querySelector('[data-testid="adaptive-time-picker-draft"]')
        ?.textContent,
    ).toContain("17:45")

    // Cancel discards Staged Draft and closes overlay
    await userEvent.click(page.getByTestId("adaptive-time-picker-cancel"))
    await waitForNoEndingOverlays()
    expect(
      document.querySelector('[data-testid="adaptive-time-picker-committed"]')
        ?.textContent,
    ).toContain("09:30")

    // Switch back to DrawerKeyboardShell, reopen, exercise Clear -> Reset -> preset -> Apply
    await userEvent.click(
      page
        .getByRole("group", {
          name: "Time Pickers Playground adaptive surface mode",
        })
        .getByRole("button", { name: "DrawerKeyboardShell" }),
    )
    await userEvent.click(page.getByTestId("adaptive-time-picker-trigger"))
    const reopenedDrawer = await waitForPopupSettled(
      '[data-slot="drawer-popup"]',
    )

    await userEvent.click(page.getByTestId("adaptive-time-picker-clear"))
    await nextFrames(1)
    expect(
      document.querySelector('[data-testid="adaptive-time-picker-draft"]')
        ?.textContent,
    ).toContain("null")
    expect(reopenedDrawer.isConnected).toBe(true)

    await userEvent.click(page.getByTestId("adaptive-time-picker-reset"))
    await nextFrames(1)
    expect(
      document.querySelector('[data-testid="adaptive-time-picker-draft"]')
        ?.textContent,
    ).toContain("09:30")
    expect(reopenedDrawer.isConnected).toBe(true)

    const preset1230 = Array.from(
      reopenedDrawer.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => btn.textContent?.trim() === "12:30 PM")!
    expect(preset1230).toBeDefined()
    await userEvent.click(preset1230)
    await nextFrames(1)

    await userEvent.click(page.getByTestId("adaptive-time-picker-apply"))
    await waitForNoEndingOverlays()
    expect(
      document.querySelector('[data-testid="adaptive-time-picker-committed"]')
        ?.textContent,
    ).toContain("12:30")
  })

  it("finishes a staged range and keeps invalid time edits actionable after a resize", async () => {
    const warn = vi.spyOn(console, "warn")
    await emulateFineDesktop(390, 900)
    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    const option = (group: string, name: string) =>
      page
        .getByRole("group", {
          name: "Time Pickers Playground adaptive " + group,
        })
        .getByRole("button", { name })
    await option("surface mode", "Auto (< md Drawer)").click()
    await option("hour cycle", "24h").click()
    await option("time view", "Slots").click()
    await page.getByTestId("adaptive-time-range-picker-trigger").click()
    await waitForPopupSettled('[data-slot="drawer-popup"]')
    await page.getByTestId("adaptive-time-range-picker-clear").click()
    await page.getByRole("button", { name: "09:00", exact: true }).click()
    await page.viewport(1100, 900)
    await expect
      .element(page.getByTestId("adaptive-time-range-picker-popover"))
      .toBeVisible()
    await page.getByRole("button", { name: "10:00", exact: true }).click()
    await page.getByTestId("adaptive-time-range-picker-apply").click()
    await expect
      .element(page.getByTestId("adaptive-time-range-picker-committed"), {
        timeout: 1200,
      })
      .toHaveTextContent("Committed: 09:00 – 10:00")
    await waitForNoEndingOverlays()
    await page.getByTestId("adaptive-time-picker-trigger").click()
    const time = page.getByRole("textbox", {
      name: /Adaptive Time Picker .* input/,
    })
    await time.fill("25:61")
    await page.viewport(390, 900)
    await expect
      .element(page.getByTestId("adaptive-time-picker-drawer"))
      .toBeVisible()
    await expect.element(time).toHaveValue("25:61")
    await expect.element(time).toHaveFocus()
    await page.getByTestId("adaptive-time-picker-apply").click()
    await expect.element(time).toHaveAttribute("aria-invalid", "true")
    await time.fill("10:00")
    await page.getByTestId("adaptive-time-picker-apply").click()
    await expect
      .element(page.getByTestId("adaptive-time-picker-committed"))
      .toHaveTextContent("Committed: 10:00")
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it("renders composed TimeRange and DateTime DST DrawerKeyboardShell pickers with swipe isolation and zero axe violations", async () => {
    await emulateFineDesktop(1280, 900)

    await render(<TimePickersPlayground onBackToShowcase={vi.fn()} />)
    await nextFrames(2)

    // 1. Composed Time Range Picker in DrawerKeyboardShell
    await userEvent.click(
      page.getByTestId("adaptive-time-range-picker-trigger"),
    )
    const rangeDrawer = await waitForPopupSettled('[data-slot="drawer-popup"]')

    // Presets horizontal rail carries data-base-ui-swipe-ignore="x" and Columns carry "y"
    expect(
      rangeDrawer.querySelector('[data-base-ui-swipe-ignore="x"]'),
    ).not.toBeNull()
    expect(
      rangeDrawer.querySelector('[data-base-ui-swipe-ignore="y"]'),
    ).not.toBeNull()

    const overnightPreset = Array.from(
      rangeDrawer.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => /\+1d/.test(btn.textContent ?? ""))!
    expect(overnightPreset).toBeDefined()
    await userEvent.click(overnightPreset)
    await nextFrames(1)

    const rangeAxe = await runAxe(document.body)
    expect(rangeAxe.violations).toEqual([])

    await userEvent.click(page.getByTestId("adaptive-time-range-picker-apply"))
    await waitForNoEndingOverlays()
    expect(
      document.querySelector(
        '[data-testid="adaptive-time-range-picker-committed"]',
      )?.textContent,
    ).toContain("22:00 – 02:00")

    // 2. Composed DateTime Picker (DST) in DrawerKeyboardShell
    await userEvent.click(page.getByTestId("adaptive-datetime-picker-trigger"))
    const dtDrawer = await waitForPopupSettled('[data-slot="drawer-popup"]')

    const dstInspector = dtDrawer.querySelector<HTMLElement>(
      '[data-testid="adaptive-datetime-dst-inspector"]',
    )!
    expect(dstInspector).not.toBeNull()
    expect(dstInspector.textContent).toContain("DST: ambiguous")

    const laterBtn = Array.from(
      dstInspector.querySelectorAll<HTMLButtonElement>("button"),
    ).find((btn) => btn.textContent?.trim() === "Later")!
    expect(laterBtn).toBeDefined()
    await userEvent.click(laterBtn)
    await nextFrames(2)
    expect(laterBtn.getAttribute("aria-pressed")).toBe("true")

    const dtAxe = await runAxe(document.body)
    expect(dtAxe.violations).toEqual([])

    await userEvent.click(page.getByTestId("adaptive-datetime-picker-apply"))
    await waitForNoEndingOverlays()
  })
})
