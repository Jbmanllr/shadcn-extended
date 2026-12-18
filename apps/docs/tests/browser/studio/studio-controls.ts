import type { Browser, Locator } from "playwright"
import { expect, it } from "vitest"

import { createMonitoredPage, getE2eBaseUrl } from "../e2e-helpers"
import { checkPair } from "./harness"
import { expectReachable, studioPreview } from "./studio-surfaces"

async function checkTargets(targets: Locator) {
  await expect
    .poll(() =>
      targets.evaluateAll(
        (elements) =>
          elements.length > 0 &&
          elements.every(
            (el) => Math.round(el.getBoundingClientRect().height) >= 44,
          ),
      ),
    )
    .toBe(true)
}

async function checkCalendar(panel: Locator) {
  const calendar = panel.locator('[data-slot="calendar"]')
  const days = calendar.locator("button[data-day]")
  await days.filter({ hasText: /^12$/ }).press("ArrowRight")
  await expect.poll(() => calendar.locator(":focus").textContent()).toBe("13")
  await calendar.locator(":focus").press("ArrowDown")
  await expect.poll(() => calendar.locator(":focus").textContent()).toBe("20")
  await checkTargets(days)
  const grid = await calendar.evaluate((el) => ({
    width: el.clientWidth,
    overflow: el.scrollWidth - el.clientWidth,
  }))
  expect(grid.width).toBeGreaterThanOrEqual(288)
  expect(grid.overflow).toBeLessThanOrEqual(1)
}

export async function checkStudioControls(browser: Browser, baseUrl: string) {
  const session = await createMonitoredPage(browser)
  const { page } = session
  const open = studioPreview(page)
  page.setDefaultTimeout(5000)
  try {
    await page.goto(baseUrl + "/preview/adaptive-builder", {
      waitUntil: "networkidle",
    })
    await page.getByTestId("adaptive-builder-live-output").waitFor()
    await checkCalendar((await open("sheet", "calendar", 900, 840)).panel)
    await checkCalendar(
      (await open("drawer", "calendar-range", 320, 568)).panel,
    )
    for (const orientation of ["vertical", "horizontal"] as const) {
      const { panel } = await open("drawer", "tabs", 320, 568, true, {
        orientation,
      })
      const tabs = panel.getByRole("tab")
      await tabs
        .first()
        .press(orientation === "vertical" ? "ArrowDown" : "ArrowRight")
      await expect
        .poll(() => tabs.nth(1).evaluate((el) => el.matches(":focus")))
        .toBe(true)
      await checkTargets(tabs)
      await checkTargets(panel.getByRole("button", { name: "Next tab" }))
      if (orientation === "horizontal") {
        expect(
          await panel.getByRole("tablist").evaluate((el) => el.clientWidth),
        ).toBeGreaterThanOrEqual(288)
      }
    }
    const accordion = await open("sheet", "accordion", 900, 840)
    await checkTargets(
      accordion.panel.locator('[data-slot="accordion-trigger"]'),
    )
    const select = await open("drawer", "select", 375, 700)
    const choice = select.panel.getByRole("radio", { name: "Astro" })
    const group = select.panel.getByRole("radiogroup")
    const position = await choice.evaluate((el) => {
      const bounds = el.getBoundingClientRect()
      const group = el.closest('[role="radiogroup"]')!.getBoundingClientRect()
      return {
        x: group.width - 6,
        y: bounds.top - group.top + bounds.height / 2,
      }
    })
    await group.click({ position })
    await select.panel.waitFor({ state: "hidden" })
    await select.trigger.press("Enter")
    await select.panel
      .getByRole("radio", { name: "Astro", checked: true })
      .waitFor()
    for (const content of ["combobox", "command-panel"] as const) {
      const { panel } = await open("drawer", content, 320, 568)
      await checkTargets(panel.getByRole("combobox"))
      await checkTargets(panel.getByRole("option"))
    }
    const facets = await open("drawer", "faceted-filter", 320, 568)
    await expectReachable(facets.panel.getByRole("button", { name: "Clear" }))
    session.assertZeroErrors("Studio controls")
  } finally {
    await session.close()
  }
}

export function checkStudioSegments(
  browser: Browser,
  baseUrl: string,
  preset: string,
) {
  return checkPair(browser, baseUrl, preset, async (scope, resize) => {
    const time = preset === "time-field"
    await resize(390)
    const trigger = scope.getByRole("button").first()
    await trigger.press("Enter")
    const dialog = scope.getByRole("dialog")
    const part = dialog
      .getByRole("spinbutton", { name: time ? /minute/i : /day/i })
      .first()
    await part.press("ArrowUp")
    const next = time ? "31" : "16"
    await expect.poll(() => part.getAttribute("aria-valuenow")).toBe(next)
    await resize(1120)
    await scope.locator('[data-slot="popover-content"]').waitFor()
    await expect.poll(() => part.getAttribute("aria-valuenow")).toBe(next)
    await dialog.getByRole("button", { name: "Apply" }).click()
    await dialog.waitFor({ state: "hidden" })
    await trigger.press("Enter")
    await expect.poll(() => part.getAttribute("aria-valuenow")).toBe(next)
  })
}

export function checkStudioCalendar(
  browser: Browser,
  baseUrl: string,
  preset: string,
) {
  return checkPair(browser, baseUrl, preset, async (scope, resize) => {
    const meeting = preset === "date-time-picker"
    const name = meeting ? "Schedule event" : "Pick a date"
    await resize(390)
    const trigger = scope.getByRole("button").first()
    // The copied example may still have the desktop Popover trigger immediately after resize.
    await scope.locator("[data-slot=drawer-trigger]").waitFor()
    if (meeting) await scope.getByText(/10:30/).first().waitFor()
    await trigger.press("Enter")
    const dialog = scope.getByRole("dialog")
    await dialog.waitFor()
    if (meeting) {
      await dialog.getByRole("option", { name: "11:00" }).click()
    } else {
      await dialog.getByRole("button", { name: "Go to the Next Month" }).click()
      const current = dialog.locator('td[data-day="2026-07-14"] button')
      await current.press("ArrowRight")
      await expect
        .poll(() =>
          dialog.locator('td[data-day="2026-07-15"] button:focus').count(),
        )
        .toBe(1)
      await dialog.locator("button:focus").press("Enter")
    }
    await resize(1120)
    await scope.locator('[data-slot="popover-content"]').waitFor()
    expect(await scope.getByRole("dialog", { name }).count()).toBe(1)
    if (meeting) {
      await dialog
        .getByRole("option", { name: "11:00", selected: true })
        .waitFor()
      if (!("setViewportSize" in scope)) {
        const summary = dialog.getByTestId("adaptive-builder-staged-banner")
        expect(await summary.innerText()).toContain("11:00")
        expect(await summary.innerText()).toContain("10:30")
      }
    } else {
      await expect
        .poll(() =>
          dialog
            .locator('td[data-day="2026-07-15"][data-selected] button:focus')
            .count(),
        )
        .toBe(1)
    }
    await resize(390)
    await scope.locator('[data-slot="drawer-popup"]').waitFor()
    await dialog.getByRole("button", { name: "Apply" }).click()
    await dialog.waitFor({ state: "hidden" })
    if (meeting) {
      await expect
        .poll(() => scope.locator("body").innerText())
        .toContain("11:00")
      await resize(1120)
      await expect.poll(() => trigger.innerText()).toContain("11:00")
    }
  })
}

export function checkStudioStagedPopover(browser: Browser, baseUrl: string) {
  return checkPair(
    browser,
    baseUrl,
    "time-picker",
    async (scope, resize) => {
      const trigger = scope.getByRole("button").first()
      const apply = scope.getByRole("button", { name: "Apply" })
      const slot = (name: string, selected?: boolean) =>
        scope.getByRole("option", { name, selected, exact: true })
      const popup = scope.locator('[data-slot="popover-content"]')
      const drawer = scope.locator('[data-slot="drawer-popup"]')

      await resize(1100)
      await trigger.click()
      await slot("11:00").click()
      await resize(390)
      await drawer.waitFor()
      await slot("11:00", true).waitFor()
      await apply.click()
      await drawer.waitFor({ state: "hidden" })

      await trigger.click()
      await drawer.waitFor()
      await resize(1100)
      await popup.waitFor()
      await slot("11:00", true).waitFor()
      expect(await apply.count()).toBe(0)
      await slot("12:00").click()
      await popup.waitFor({ state: "hidden" })

      await trigger.click()
      await slot("12:00", true).waitFor()
      await slot("13:00").click()
      await resize(390)
      await drawer.waitFor()
      await slot("13:00", true).press("Escape")
      await drawer.waitFor({ state: "hidden" })
      await trigger.click()
      await slot("12:00", true).waitFor()
      expect(await apply.count()).toBe(0)
    },
    async (page) => {
      for (const name of [
        /Drawer settings at base/,
        /Popover settings at md/,
      ]) {
        await page.getByRole("button", { name }).click()
        await page
          .locator('[data-slot="popover-content"][data-open]')
          .getByRole("switch", { name: /Staged draft/ })
          .click()
        await page.keyboard.press("Escape")
      }
    },
  )
}

export function checkStudioSlots(
  browser: Browser,
  baseUrl: string,
  preset: string,
) {
  return checkPair(browser, baseUrl, preset, async (scope, resize) => {
    await resize(390)
    await scope.getByRole("button").first().click()
    const dialog = scope.getByRole("dialog")
    await dialog.waitFor()
    const slots = dialog.getByRole("option")
    await expect
      .poll(() =>
        slots.first().evaluate((el) => el.getBoundingClientRect().height),
      )
      .toBeGreaterThanOrEqual(44)
    if (preset === "date-time-picker") {
      const month = dialog.locator('[data-slot="calendar"]')
      expect(
        await slots.first().evaluate((el) => el.getBoundingClientRect().top),
      ).toBeGreaterThanOrEqual(
        await month.evaluate((el) => el.getBoundingClientRect().bottom - 1),
      )
    }
    const times = await slots.evaluateAll((nodes) =>
      nodes.map((node) => node.textContent?.padStart(5, "0")),
    )
    expect([times.length, times[0], times[1], times.at(-1)]).toEqual(
      preset === "time-picker"
        ? [12, "09:00", "09:30", "14:30"]
        : [8, "09:00", "09:30", "12:30"],
    )
    await dialog.getByRole("option", { name: "11:00" }).click()
    await dialog.getByRole("button", { name: "Apply" }).click()
    await dialog.waitFor({ state: "hidden" })
    if (preset === "date-time-picker") {
      await scope.getByText(/11:00/).first().waitFor()
    } else {
      const trigger = scope.getByRole("button").first()
      await trigger.click()
      await dialog
        .getByRole("option", { name: "11:00", selected: true })
        .waitFor()
      await dialog.getByRole("option", { name: "12:00" }).click()
      const saved =
        "setViewportSize" in scope
          ? scope.locator('[data-slot="drawer-trigger"]')
          : scope.getByText(/Saved value/)
      await expect.poll(() => saved.innerText()).toContain("11:00")
      await resize(1100)
      const popup = scope.locator('[data-slot="popover-content"]')
      const pending = popup.getByRole("option", {
        name: "12:00",
        selected: true,
      })
      await pending.waitFor()
      await popup.getByRole("button", { name: "Apply" }).waitFor()
      await popup.getByRole("button", { name: "Cancel" }).waitFor()
      if (!("setViewportSize" in scope)) {
        await expect.poll(() => saved.innerText()).toContain("11:00")
      }
      await pending.press("Escape")
      await popup.waitFor({ state: "hidden" })
      // Reopening reveals the committed value even when the native trigger
      // temporarily renders the Staged Draft during dismissal.
      await trigger.click()
      await popup
        .getByRole("option", { name: "11:00", selected: true })
        .waitFor()
      expect(await popup.getByRole("button", { name: "Apply" }).count()).toBe(0)
      await popup.getByRole("option", { name: "12:00" }).click()
      await popup.waitFor({ state: "hidden" })
      await expect.poll(() => trigger.innerText()).toContain("12:00")
    }
  })
}

export function studioControlJourneys(getBrowser: () => Browser) {
  it("Adaptive Studio keeps a staged Popover edit across an immediate Drawer", async () => {
    await checkStudioStagedPopover(getBrowser(), getE2eBaseUrl())
  })

  it.each(["date-field", "time-field", "date-picker", "date-range-picker"])(
    "Adaptive Studio preserves segmented edits for %s",
    async (preset) => {
      await checkStudioSegments(getBrowser(), getE2eBaseUrl(), preset)
    },
  )

  it.each(["date-picker-staged", "date-time-picker"])(
    "Adaptive Studio names the calendar and keeps the selected value for %s",
    async (preset) => {
      await checkStudioCalendar(getBrowser(), getE2eBaseUrl(), preset)
    },
  )

  it.each(["time-picker", "date-time-picker"])(
    "Adaptive Studio offers matching half-hour slots for %s",
    async (preset) => {
      await checkStudioSlots(getBrowser(), getE2eBaseUrl(), preset)
    },
  )

  it("Adaptive Studio sizes choices and keeps keyboard navigation in narrow panels", async () => {
    await checkStudioControls(getBrowser(), getE2eBaseUrl())
  })
}
