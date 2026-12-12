import type { Browser } from "playwright"
import { describe, it, expect } from "vitest"
import { createMonitoredPage, getE2eBaseUrl } from "./e2e-helpers"

export function overlayRecipes(getBrowser: () => Browser) {
  describe("Overlay recipes", () => {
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
