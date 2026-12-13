import type { Browser, Locator } from "playwright"
import { expect } from "vitest"

import { createMonitoredPage } from "./e2e-helpers"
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
