import { readFile } from "node:fs/promises"
import type { Browser } from "playwright"
import { describe, it, expect } from "vitest"
import { parseCodeFolds } from "../../../src/shared/code-folds"
import { createMonitoredPage, getE2eBaseUrl } from "../e2e-helpers"

export function navigationRecipes(getBrowser: () => Browser) {
  describe("Navigation recipes", () => {
    it.each([
      ["browse-overflow", "navigation-menu-overflow", "More links"],
      ["browse-ancestors", "breadcrumb-overflow", "Show project ancestors"],
    ])(
      "opens the overflow recipe %s directly and continues in Studio",
      async (slug, preset, name) => {
        const browser = getBrowser()
        const grantClipboard = browser.browserType().name() === "chromium"
        const session = await createMonitoredPage(browser, { grantClipboard })
        const { page } = session
        try {
          page.setDefaultTimeout(6500)
          await page.goto(getE2eBaseUrl() + "/recipes/" + slug, {
            waitUntil: "networkidle",
          })
          const frame = page.frameLocator(
            'iframe[data-slot="component-preview-iframe"]',
          )
          const trigger = frame.getByRole("button", { name })
          await trigger.press("Enter")
          await frame.getByRole("menu", { name }).waitFor()
          await page.keyboard.press("Escape")
          const command = await page
            .locator('[data-slot="recipe-install-command"] code')
            .innerText()
          const source = parseCodeFolds(
            await readFile(
              new URL(
                `../../../src/recipes/navigation/${slug}.tsx`,
                import.meta.url,
              ),
              "utf8",
            ),
          ).cleanCode
          for (const [label, expected] of [
            ["Copy recipe", source],
            ["Install dependencies", command],
          ] as const) {
            const action = page.getByRole("button", {
              name: label,
              exact: true,
            })
            await action.click()
            await action
              .locator("..")
              .getByRole("status")
              .filter({ hasText: "Copied" })
              .waitFor()
            if (grantClipboard)
              expect(
                await page.evaluate(() => navigator.clipboard.readText()),
              ).toBe(expected)
          }
          const studio = page.getByRole("link", { name: /Open in Studio/ })
          expect(await studio.getAttribute("href")).toBe(
            "/playgrounds/adaptive?preset=" + preset,
          )
          await studio.click()
          await page.waitForURL("**/playgrounds/adaptive?preset=" + preset)
          await trigger.waitFor()
          await page.getByRole("slider", { name: "List width" }).waitFor()
          session.assertZeroErrors(slug)
        } finally {
          await session.close()
        }
      },
    )
    it("carries primary destinations and focus to the wide Navbar after resizing", async () => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 390, height: 360 },
      })
      const { page } = session
      try {
        page.setDefaultTimeout(4500)
        const response = await page.goto(
          getE2eBaseUrl() + "/recipes/edit-profile",
          { waitUntil: "networkidle" },
        )
        const html = await response!.text()
        const trigger = page.getByRole("button", {
          name: "Open navigation menu",
        })
        await trigger.press("Enter")
        const compact = page.getByRole("navigation", { name: "Mobile" })
        const destinations = await compact
          .getByRole("link")
          .evaluateAll((links) =>
            links
              .map((el) => el.getAttribute("href"))
              .filter((href) => href?.startsWith("/")),
          )
        expect(destinations.length).toBeGreaterThan(3)
        await compact.getByRole("link", { name: /^Playgrounds/ }).focus()
        await page.setViewportSize({ width: 1470, height: 760 })
        await compact.waitFor({ state: "hidden" })
        const desktop = page.getByRole("navigation", { name: "Primary" })
        expect(
          await desktop
            .getByRole("link")
            .evaluateAll((links) => links.map((el) => el.getAttribute("href"))),
        ).toEqual(destinations)
        for (const href of destinations)
          expect(html).toContain('href="' + href + '"')
        await expect
          .poll(() =>
            desktop
              .getByRole("link", { name: /^Recipes/ })
              .evaluate((el) => el.matches("[aria-current=page]:focus")),
          )
          .toBe(true)
        await page.setViewportSize({ width: 390, height: 360 })
        await trigger.press("Enter")
        await compact.getByRole("link", { name: /^Playgrounds/ }).click()
        await page.waitForURL("**/playgrounds")
        await page.goBack()
        await page.waitForURL("**/recipes/edit-profile")
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it.each(["accordion", "drilldown", "nested-drawer"])(
      "opens direct and nested destinations in %s",
      async (mode) => {
        const session = await createMonitoredPage(getBrowser(), {
          viewport: { width: 390, height: 710 },
          hasTouch: true,
        })
        const { page } = session
        try {
          page.setDefaultTimeout(4500)
          await page.goto(getE2eBaseUrl() + "/preview/browse-site#pricing", {
            waitUntil: "networkidle",
          })
          const menu = page.getByRole("button", { name: "Menu", exact: true })
          const products = page.getByRole("button", {
            name: "Products",
            exact: true,
          })
          const sdk = page.getByRole("link", { name: "SDK", exact: true })
          const pricing = page.getByRole("link", {
            name: "Pricing",
            exact: true,
          })
          await page.getByLabel("Layout").selectOption(mode)
          await menu.press("Enter")
          await pricing.waitFor()
          expect(await pricing.getAttribute("aria-current")).toBe("page")
          await products.tap()
          await page
            .getByRole("button", { name: "Developers", exact: true })
            .tap()
          await sdk.focus()
          await page.setViewportSize({ width: 990, height: 735 })
          await page.getByRole("navigation", { name: "Site" }).waitFor()
          await expect
            .poll(() => sdk.evaluate((el) => el.matches(":focus")))
            .toBe(true)
          await sdk.press("Enter")
          await page.waitForURL("**/browse-site#sdk")
          await page.reload({ waitUntil: "networkidle" })
          await page.setViewportSize({ width: 390, height: 550 })
          await page.getByLabel("Layout").selectOption(mode)
          await page.getByLabel("Entry").selectOption("sections")
          await products.press("Enter")
          await page
            .getByRole("button", { name: "Developers", exact: true })
            .press("Enter")
          await sdk.waitFor()
          expect(await sdk.getAttribute("aria-current")).toBe("page")
          await sdk.tap()
          await page.getByRole("dialog").first().waitFor({ state: "hidden" })
          await pricing.tap()
          await page.waitForURL("**/browse-site#pricing")
          await expect
            .poll(() => pricing.getAttribute("aria-current"))
            .toBe("page")
          session.assertZeroErrors()
        } finally {
          await session.close()
        }
      },
    )
  })
}
