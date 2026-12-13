import type { Browser } from "playwright"
import { describe, it, expect } from "vitest"
import {
  createMonitoredPage,
  getE2eBaseUrl,
  waitForPreviewReady,
} from "./e2e-helpers"

export function overlayRecipes(getBrowser: () => Browser) {
  describe("Overlay recipes", () => {
    it.each([
      ["choose-date", "Choose date"],
      ["schedule-meeting", "Schedule meeting"],
    ])("%s keeps keyboard focus on the active day", async (slug, label) => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 390, height: 390 },
      })
      try {
        const { page } = session
        page.setDefaultTimeout(5000)
        await page.goto(getE2eBaseUrl() + "/preview/" + slug, {
          waitUntil: "networkidle",
        })
        await page.getByRole("button", { name: label }).press("Enter")
        const day = (n: number) =>
          page.locator(`td[data-day="2027-06-${n}"] button`)
        await day(14).focus()
        const focused = () =>
          page.evaluate(() => document.activeElement?.textContent)
        await page.keyboard.press("ArrowRight")
        await expect.poll(focused).toBe("15")
        const button = await day(15).elementHandle()
        await page.keyboard.press("Enter")
        await page.locator('td[data-day="2027-06-15"][data-selected]').waitFor()
        expect(
          await button.evaluate((el) => el === document.activeElement),
        ).toBe(true)
        for (const [width, surface, next] of [
          [1120, "popover-content", 16],
          [390, "drawer-popup", 17],
        ] as const) {
          await page.setViewportSize({ width, height: 600 })
          await page.locator(`[data-slot="${surface}"]`).waitFor()
          await expect.poll(focused).toBe(String(next - 1))
          await page.keyboard.press("ArrowRight")
          await expect.poll(focused).toBe(String(next))
        }
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it("finds the mobile date picker under Popover and stages the selected day", async () => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 390, height: 700 },
      })
      try {
        const { page } = session
        page.setDefaultTimeout(5400)
        await page.goto(getE2eBaseUrl() + "/recipes", {
          waitUntil: "networkidle",
        })
        await page.locator("[data-slot=site-search-trigger]").first().click()
        await page.getByRole("combobox").fill("mobile date picker")
        await page
          .getByRole("option", { name: /Choose a date.*Recipe.*Popover/ })
          .click()
        await page.waitForURL("**/recipes/choose-date")
        await waitForPreviewReady(page.locator('[data-demo="choose-date"]'))
        const frame = page.frameLocator("iframe")
        await frame.getByRole("button", { name: "Choose date" }).click()
        await frame
          .getByRole("button")
          .filter({ hasText: /^18$/ })
          .press("Enter")
        await page.locator("iframe").scrollIntoViewIfNeeded()
        await frame.getByRole("button", { name: "Cancel" }).click()
        await frame.getByText("2027-06-14", { exact: true }).waitFor()
        await page.goto(getE2eBaseUrl() + "/preview/choose-date", {
          waitUntil: "networkidle",
        })
        const trigger = page.getByRole("button", { name: "Choose date" })
        await page.setViewportSize({ width: 390, height: 340 })
        await trigger.press("Enter")
        const apply = page.getByRole("button", { name: "Apply" })
        await apply.waitFor()
        await expect
          .poll(() =>
            apply.evaluate(
              (el) => el.getBoundingClientRect().bottom <= innerHeight,
            ),
          )
          .toBe(true)
        await page.getByRole("button").filter({ hasText: /^18$/ }).click()
        await page.setViewportSize({ width: 980, height: 740 })
        await page.locator("[data-slot=popover-content]").waitFor()
        const submitted = () =>
          page
            .locator("form")
            .first()
            .evaluate((f) => new FormData(f as HTMLFormElement).get("date"))
        expect(await submitted()).toBe("2027-06-14")
        await page.getByRole("button", { name: "Apply" }).press("Enter")
        await expect.poll(submitted).toBe("2027-06-18")
        await expect
          .poll(() => trigger.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await trigger.press("Enter")
        expect(await page.getByRole("button", { name: "Apply" }).count()).toBe(
          0,
        )
        await page.getByRole("button").filter({ hasText: /^20$/ }).click()
        await expect.poll(submitted).toBe("2027-06-20")
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it.each([
      [
        "edit-note",
        "Edit note",
        "Note",
        "note",
        "Meet at noon",
        "Bring coffee",
      ],
      [
        "opening-time",
        "Set opening time",
        "Opening time",
        "opens",
        "09:00",
        "10:45",
      ],
    ])(
      "stages the %s field through a keyboard resize",
      async (slug, action, label, name, initial, next) => {
        const session = await createMonitoredPage(getBrowser())
        try {
          const { page } = session
          page.setDefaultTimeout(4500)
          await page.goto(getE2eBaseUrl() + "/preview/" + slug, {
            waitUntil: "networkidle",
          })
          const trigger = page.getByRole("button", { name: action })
          await trigger.press("Enter")
          await page.locator("[data-slot=popover-content]").waitFor()
          const field = page.getByLabel(label, { exact: true })
          await field.fill(next)
          await page.setViewportSize({ width: 390, height: 340 })
          await page.locator("[data-slot=drawer-popup]").waitFor()
          expect(await field.inputValue()).toBe(next)
          const submitted = () =>
            page
              .locator("form")
              .first()
              .evaluate(
                (f, n) => new FormData(f as HTMLFormElement).get(n),
                name,
              )
          expect(await submitted()).toBe(initial)
          await page.keyboard.press("Escape")
          await expect
            .poll(() => trigger.evaluate((el) => el.matches(":focus")))
            .toBe(true)
          await trigger.press("Enter")
          expect(await field.inputValue()).toBe(initial)
          await field.fill(next)
          await page.getByRole("button", { name: "Apply" }).press("Enter")
          await expect.poll(submitted).toBe(next)
          session.assertZeroErrors()
        } finally {
          await session.close()
        }
      },
    )
    it("keeps the safe action focused when an Alert Dialog becomes an Alert Drawer", async () => {
      const session = await createMonitoredPage(getBrowser())
      try {
        const { page } = session
        const url = getE2eBaseUrl() + "/preview/archive-project"
        expect(
          (await page.goto(url, { waitUntil: "networkidle" }))?.status(),
        ).toBe(200)
        const trigger = page.getByRole("button", { name: "Archive project" })
        await trigger.press("Enter")
        const alert = page.getByRole("alertdialog", { name: "Archive Atlas?" })
        const cancel = alert.getByRole("button", { name: "Cancel" })
        await expect
          .poll(() => cancel.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await page.setViewportSize({ width: 390, height: 540 })
        await page.locator("[data-slot=drawer-popup]").waitFor()
        await expect
          .poll(() => cancel.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await page.mouse.click(10, 10)
        await expect.poll(() => alert.isVisible()).toBe(true)
        await page.keyboard.press("Escape")
        await alert.waitFor({ state: "hidden" })
        await expect
          .poll(() => trigger.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await page.getByText("Atlas is active", { exact: true }).waitFor()
        await trigger.press("Enter")
        await expect
          .poll(() => cancel.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await alert
          .getByRole("button", { name: "Archive", exact: true })
          .click()
        await alert.waitFor({ state: "hidden" })
        await page.getByText("Atlas is archived", { exact: true }).waitFor()
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
  })
}
