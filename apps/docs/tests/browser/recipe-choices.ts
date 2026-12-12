import type { Browser, Page } from "playwright"
import { describe, it, expect } from "vitest"
import { createMonitoredPage, getE2eBaseUrl } from "./e2e-helpers"

async function submitted(page: Page) {
  return page
    .locator("form")
    .first()
    .evaluate((form) =>
      Object.fromEntries(new FormData(form as HTMLFormElement)),
    )
}
export function choiceRecipes(getBrowser: () => Browser) {
  describe("Choice control recipes", () => {
    it("keeps the stock Select trigger through a swap and submits a single immediate choice", async () => {
      const session = await createMonitoredPage(getBrowser())
      const { page } = session
      try {
        page.setDefaultTimeout(5000)
        await page.goto(getE2eBaseUrl() + "/preview/set-priority", {
          waitUntil: "networkidle",
        })
        const trigger = page.getByRole("combobox", { name: "Priority" })
        await trigger.press("Enter")
        await page.getByRole("option", { name: "High" }).waitFor()
        await page.setViewportSize({ width: 390, height: 390 })
        const urgent = page.getByRole("radio", { name: "High" })
        await urgent.waitFor()
        expect(await submitted(page)).toEqual({ priority: "Normal" })
        await urgent.press("Space")
        await expect.poll(() => submitted(page)).toEqual({ priority: "High" })
        await expect
          .poll(() => trigger.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await trigger.press("Enter")
        await urgent.waitFor()
        await page.setViewportSize({ width: 970, height: 760 })
        await page
          .getByRole("option", { name: "High", selected: true })
          .waitFor()
        await page.keyboard.press("Escape")
        await expect
          .poll(() => trigger.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        expect(await submitted(page)).toEqual({ priority: "High" })
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it.each(["staged", "immediate"])(
      "keeps the Combobox query and %s selection policy",
      async (policy) => {
        const staged = policy === "staged"
        const session = await createMonitoredPage(getBrowser(), {
          viewport: { width: staged ? 390 : 980, height: 665 },
        })
        const { page } = session
        try {
          page.setDefaultTimeout(5000)
          await page.goto(getE2eBaseUrl() + "/preview/find-city", {
            waitUntil: "networkidle",
          })
          const trigger = page.getByRole("button", { name: "Choose city" })
          if (staged) await trigger.press("Enter")
          const input = page.getByRole("combobox", { name: "City" })
          await input.fill("Ber")
          await page.getByRole("option", { name: "Berlin" }).waitFor()
          await page.setViewportSize({
            width: staged ? 980 : 390,
            height: staged ? 730 : 390,
          })
          await page
            .locator(
              staged
                ? "[data-slot=combobox-content]"
                : "[data-slot=drawer-popup]",
            )
            .waitFor()
          expect(await input.inputValue()).toBe("Ber")
          expect(await submitted(page)).toEqual({ city: "Paris" })
          await input.press("ArrowDown")
          await input.press("Enter")
          if (staged) {
            expect(await submitted(page)).toEqual({ city: "Paris" })
            await page.getByRole("button", { name: "Apply" }).click()
          }
          await expect.poll(() => submitted(page)).toEqual({ city: "Berlin" })
          await expect
            .poll(() =>
              (staged ? input : trigger).evaluate((el) => el.matches(":focus")),
            )
            .toBe(true)
          await page.setViewportSize({ width: 390, height: 390 })
          await trigger.press("Enter")
          await input.fill("Lon")
          await page.getByRole("option", { name: "London" }).click()
          await page.getByRole("button", { name: "Cancel" }).click()
          await expect
            .poll(() => trigger.evaluate((el) => el.matches(":focus")))
            .toBe(true)
          expect(await submitted(page)).toEqual({ city: "Berlin" })
          session.assertZeroErrors()
        } finally {
          await session.close()
        }
      },
    )
  })
}
