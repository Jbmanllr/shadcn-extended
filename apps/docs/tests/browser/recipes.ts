import type { Browser } from "playwright"
import { describe, expect, it } from "vitest"

import {
  createMonitoredPage,
  getE2eBaseUrl,
  waitForPreviewReady,
} from "./e2e-helpers"

export function recipeJourneys(getBrowser: () => Browser) {
  describe("Recipes", () => {
    it("copies editable source and dependencies separately and serves equivalent Markdown", async () => {
      const session = await createMonitoredPage(getBrowser(), {
        grantClipboard: getBrowser().browserType().name() === "chromium",
      })
      try {
        const { page } = session
        const baseUrl = getE2eBaseUrl()
        await page.goto(baseUrl, { waitUntil: "networkidle" })
        await page
          .getByRole("link", { name: "Edit a profile" })
          .click({ timeout: 4000 })
        await page.waitForURL("**/recipes/edit-profile")
        await waitForPreviewReady(page.locator('[data-demo="edit-profile"]'))
        await page
          .frameLocator("iframe")
          .getByRole("button", { name: "Edit profile" })
          .click()
        await page
          .frameLocator("iframe")
          .getByRole("button", { name: "Cancel" })
          .click()
        const md = await page.request.get(baseUrl + "/recipes/edit-profile.md")
        expect(md.status()).toBe(200)
        const markdown = await md.text()
        for (const [name, value] of [
          ["Copy recipe", "tsx"],
          ["Install dependencies", "bash"],
        ]) {
          const expected = markdown
            .split("```" + value + "\n")[1]
            ?.split("```")[0]
            ?.trim()
          expect(expected).toBeTruthy()
          await page.getByRole("button", { name, exact: true }).click()
          await page
            .getByRole("button", { name, exact: true })
            .locator("..")
            .getByRole("status")
            .filter({ hasText: "Copied" })
            .waitFor()
          if (getBrowser().browserType().name() === "chromium")
            expect(
              await page.evaluate(async () =>
                (await navigator.clipboard.readText()).trim(),
              ),
            ).toBe(expected)
        }
        for (const suffix of ["/recipes/missing", "/recipes/missing.md"]) {
          expect((await page.request.get(baseUrl + suffix)).status()).toBe(404)
        }
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it("keeps the profile action in the initial phone viewport", async () => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 390, height: 844 },
      })
      try {
        const { page } = session
        await page.goto(getE2eBaseUrl() + "/recipes/edit-profile?style=vega", {
          waitUntil: "networkidle",
        })
        const frame = page.frameLocator("iframe")
        await frame.getByRole("button", { name: "Edit profile" }).click()
        const action = frame.getByRole("button", { name: "Save changes" })
        await expect
          .poll(async () => {
            const box = await action.boundingBox()
            return box ? box.y + box.height : Infinity
          })
          .toBeLessThanOrEqual(844)
        await action.click()
        await frame.getByRole("dialog").waitFor({ state: "hidden" })
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it("astra:F20 validates and saves a single profile across all three surfaces from home", async () => {
      const session = await createMonitoredPage(getBrowser())
      try {
        const { page } = session
        await page.goto(getE2eBaseUrl(), { waitUntil: "networkidle" })
        const preview = page.locator('[data-demo="landing-hero"]')
        await waitForPreviewReady(preview)
        const frame = preview.frameLocator("iframe")
        const trigger = frame.getByRole("button", { name: "Edit profile" })
        await trigger.click({ timeout: 4000 })
        const form = frame.getByRole("dialog", { name: "Edit profile" })
        const email = form.getByLabel("Email")
        await email.fill("not-an-email")
        await form.getByRole("button", { name: "Save changes" }).click()
        expect(await email.evaluate((el) => el.matches(":invalid"))).toBe(true)
        await email.fill("lia@example.org")
        for (const [tier, slot] of [
          ["base", "drawer-popup"],
          ["sm", "sheet-content"],
          ["lg", "dialog-content"],
        ]) {
          await preview.locator(`[data-breakpoint-preset="${tier}"]`).click()
          await frame.locator(`[data-slot="${slot}"]`).waitFor()
          expect(await email.inputValue()).toBe("lia@example.org")
        }
        await email.press("Enter")
        await form.waitFor({ state: "hidden" })
        await expect
          .poll(() => trigger.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        expect(
          await frame
            .getByRole("status")
            .filter({ hasText: "lia@example.org" })
            .count(),
        ).toBe(1)
        await trigger.click()
        await email.fill("discard@example.org")
        await email.press("Escape")
        await form.waitFor({ state: "hidden" })
        await trigger.click()
        expect(await email.inputValue()).toBe("lia@example.org")
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
  })
}
