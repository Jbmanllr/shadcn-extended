import type { Browser } from "playwright"
import { describe, expect, it } from "vitest"

import {
  createMonitoredPage,
  getE2eBaseUrl,
  getModShortcutKey,
  waitForPreviewReady,
} from "../e2e-helpers"

export function recipeJourneys(getBrowser: () => Browser) {
  describe("Recipes", () => {
    it.each([
      "/recipes/set-priority",
      "/docs/components/drawer-keyboard-shell",
    ])(
      "shows highlighted code without inline backgrounds on %s",
      async (path) => {
        const session = await createMonitoredPage(getBrowser())
        try {
          const { page } = session
          page.setDefaultTimeout(6000)
          await page.goto(getE2eBaseUrl() + path, { waitUntil: "networkidle" })
          const preview = page
            .locator('[data-slot="component-preview"]')
            .first()
          await waitForPreviewReady(preview)
          await preview
            .getByRole("button", { name: "Code", exact: true })
            .click()
          const code = preview.locator(
            '[data-slot="component-preview-code"] pre code',
          )
          await code.locator("span[style]").first().waitFor()
          expect(
            await code.evaluate((element) => {
              const style = getComputedStyle(element)
              return [
                style.backgroundColor,
                style.borderTopWidth,
                style.paddingLeft,
              ]
            }),
          ).toEqual(["rgba(0, 0, 0, 0)", "0px", "0px"])
          await preview.getByRole("button", { name: "Expand" }).click()
          await preview.getByRole("button", { name: "Collapse" }).click()
          session.assertZeroErrors()
        } finally {
          await session.close()
        }
      },
    )

    it.each([1440, 390])(
      "opens the matching profile in Studio, resets and returns at %ipx",
      async (width) => {
        const session = await createMonitoredPage(getBrowser(), {
          viewport: { width, height: 844 },
          hasTouch: width === 390,
        })
        const { page } = session
        try {
          page.setDefaultTimeout(7500)
          const base = getE2eBaseUrl()
          await page.goto(base + "/recipes/edit-profile", {
            waitUntil: "networkidle",
          })
          await page
            .getByRole("link", { name: /Studio.*Edit a project/ })
            .click()
          await page.waitForURL(
            "**/playgrounds/adaptive?preset=drawer-sheet-dialog",
          )
          const recipe = page.getByRole("combobox", { name: /Starting recipe/ })
          expect(await recipe.innerText()).toContain("Edit a project")
          const frame = page.frameLocator(
            'iframe[data-slot="component-preview-iframe"]',
          )
          const edit = frame.getByRole("button", {
            name: /Edit (profile|project)/,
          })
          await edit.waitFor()
          await page.reload({ waitUntil: "networkidle" })
          expect(await recipe.innerText()).toContain("Edit a project")
          await edit.click()
          await frame
            .locator(
              width === 390
                ? "[data-slot=drawer-popup]"
                : "[data-slot=dialog-content]",
            )
            .waitFor()
          const field = frame.getByLabel("Project name")
          const initial = await field.inputValue()
          await field.fill("A new project")
          await page.getByRole("button", { name: "Reset", exact: true }).click()
          await field.waitFor({ state: "hidden" })
          await edit.click()
          expect(await field.inputValue()).toBe(initial)
          await page.goBack()
          await page.waitForURL("**/recipes/edit-profile")
          await frame.getByRole("button", { name: "Edit profile" }).waitFor()
          await page.getByRole("button", { name: "Copy recipe" }).waitFor()
          await page.goto(base + "/recipes/opening-time", {
            waitUntil: "networkidle",
          })
          expect(
            await page.locator('a[href*="adaptive?preset="]').count(),
          ).toBe(0)
          await page.getByRole("button", { name: "Copy recipe" }).waitFor()
          session.assertZeroErrors()
        } finally {
          await session.close()
        }
      },
    )

    it("retains a keyboard-selected search result through Sheet and Drawer", async () => {
      const session = await createMonitoredPage(getBrowser())
      try {
        const { page } = session
        await page.goto(getE2eBaseUrl() + "/components", {
          waitUntil: "networkidle",
        })
        const trigger = page
          .locator("[data-slot=site-search-trigger]")
          .filter({ visible: true })
          .first()
        await trigger.focus()
        const shortcut = await getModShortcutKey(page)
        await page.keyboard.press(shortcut)
        const panel = page.locator("[data-site-search-dialog]")
        const input = panel.getByRole("combobox")
        await input.fill("menu")
        const menuList = panel.getByRole("option", {
          name: /Menu List.*shadcn-extended component/i,
        })
        await menuList.waitFor({ timeout: 3000 })
        const selected = () =>
          menuList.evaluate(
            (el) =>
              el.matches("[data-highlighted]") &&
              document.activeElement?.getAttribute("aria-activedescendant") ===
                el.id,
          )
        for (
          let i = 0;
          i <= (await panel.getByRole("option").count()) && !(await selected());
          i++
        ) {
          await page.keyboard.press("ArrowDown")
        }
        expect(await selected()).toBe(true)
        for (const [width, slot] of [
          [690, "sheet-content"],
          [390, "drawer-popup"],
        ] as const) {
          await page.setViewportSize({ width, height: 620 })
          await page
            .locator('[data-slot="' + slot + '"]')
            .waitFor({ timeout: 3000 })
          expect(await input.inputValue()).toBe("menu")
          await expect.poll(selected).toBe(true)
          await expect
            .poll(() =>
              menuList.evaluate((el) => {
                const rect = el.getBoundingClientRect()
                const list = el
                  .closest('[role="listbox"]')
                  ?.getBoundingClientRect()
                return Boolean(
                  list &&
                  rect.top < list.bottom &&
                  rect.bottom > list.top &&
                  rect.top < innerHeight,
                )
              }),
            )
            .toBe(true)
        }
        await panel
          .getByRole("option", { name: /Heading|Prose/ })
          .first()
          .waitFor({ timeout: 5000 })
        expect(await selected()).toBe(true)
        await page.keyboard.press("Enter")
        await page.waitForURL("**/docs/components/menu-list", {
          timeout: 4000,
        })
        await panel.waitFor({ state: "hidden" })
        await page.locator("#nd-page h1").waitFor()
        await trigger.focus()
        expect(await trigger.evaluate((el) => el.matches(":focus"))).toBe(true)
        await page.keyboard.press(shortcut)
        await expect
          .poll(() => input.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await page.keyboard.press(shortcut)
        await panel.waitFor({ state: "hidden" })
        await expect
          .poll(() => trigger.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it("keeps the catalog category and last filter reachable on a short screen", async () => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 390, height: 320 },
      })
      try {
        const { page } = session
        await page.goto(getE2eBaseUrl() + "/components", {
          waitUntil: "networkidle",
        })
        const search = page.getByRole("searchbox", {
          name: "Search components",
        })
        await search.fill("time")
        await search.evaluate((el) => el.scrollIntoView({ block: "start" }))
        const category = page.getByRole("combobox", {
          name: "Filter by category",
        })
        await category.selectOption("pickers", { timeout: 3000 })
        const last = page.getByRole("combobox", {
          name: "Filter by adaptation",
        })
        const box = await last.boundingBox()
        expect(box && box.y + box.height).toBeLessThanOrEqual(320)
        await last.selectOption("standalone")
        await page
          .locator('[data-component-card="time-picker"]')
          .first()
          .waitFor({ timeout: 3000 })
        await page.setViewportSize({ width: 1280, height: 800 })
        await page
          .getByRole("button", { name: /^Pickers/, pressed: true })
          .waitFor({ timeout: 3000 })
        expect(await search.inputValue()).toBe("time")
        expect(await last.inputValue()).toBe("standalone")
        await page
          .getByRole("button", { name: "Reset filters", exact: true })
          .first()
          .click()
        expect(await search.inputValue()).toBe("")
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it("discovers the responsive Dialog by kind, follows the component and returns", async () => {
      const session = await createMonitoredPage(getBrowser())
      try {
        const { page } = session
        const baseUrl = getE2eBaseUrl()
        await page.goto(baseUrl + "/components", { waitUntil: "networkidle" })
        page.setDefaultTimeout(5800)
        await page.locator("[data-slot=site-search-trigger]").first().click()
        const search = page.locator("[data-site-search-dialog]")
        const input = search.getByRole("combobox")
        await input.fill("adaptive demo")
        await search
          .getByRole("option", { name: /Adaptive.*Installable demo/ })
          .waitFor()
        await input.fill("dialog")
        expect(
          await search.getByRole("option", { name: /Stock component/ }).count(),
        ).toBe(0)
        await input.fill("responsive dialog")
        const recipe = search.getByRole("option", {
          name: /Edit a profile.*Recipe.*Dialog/i,
        })
        await recipe.waitFor({ timeout: 3000 })
        expect(await recipe.count()).toBe(1)
        await input.press("Enter")
        await page.waitForURL("**/recipes/edit-profile", { timeout: 3000 })
        await page.reload({ waitUntil: "networkidle" })
        await page
          .getByRole("heading", { level: 1, name: "Edit a profile" })
          .waitFor()
        expect(
          await page
            .getByRole("link", { name: /^Dialog shadcn/ })
            .getAttribute("href"),
        ).toBe("https://ui.shadcn.com/docs/components/base/dialog")
        await page
          .getByRole("main")
          .locator('a[href="/docs/components/adaptive"]')
          .first()
          .click()
        await page.waitForURL("**/docs/components/adaptive")
        await page.goBack()
        await page.waitForURL("**/recipes/edit-profile")
        await page.goto(baseUrl + "/docs/components/adaptive", {
          waitUntil: "networkidle",
        })
        await page
          .getByRole("main")
          .getByRole("link", { name: /Edit a profile/ })
          .first()
          .click({ timeout: 3500 })
        await page.waitForURL("**/recipes/edit-profile")
        await page.setViewportSize({ width: 390, height: 844 })
        await page.locator("[data-slot=mobile-nav-trigger]").click()
        await page
          .getByRole("link", { name: /^Recipes/ })
          .filter({ visible: true })
          .last()
          .click()
        await page.waitForURL("**/recipes")
        await page
          .getByRole("heading", { name: "Dialog", exact: true })
          .waitFor()
        const index = await page.request.get(baseUrl + "/api/search.json")
        expect(await index.text()).toContain("/recipes/edit-profile")
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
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
        await page.goto(getE2eBaseUrl() + "/recipes/edit-profile", {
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
    it("keeps the profile title and actions in view while the fields scroll", async () => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 375, height: 320 },
      })
      try {
        const { page } = session
        page.setDefaultTimeout(4500)
        await page.goto(getE2eBaseUrl() + "/preview/edit-profile?style=vega", {
          waitUntil: "networkidle",
        })
        const trigger = page.getByRole("button", { name: "Edit profile" })
        const dialog = page.getByRole("dialog", { name: "Edit profile" })
        await trigger.press("Enter")
        for (const [width, surface] of [
          [375, "drawer"],
          [720, "sheet"],
          [1120, "dialog"],
        ] as const) {
          await page.setViewportSize({ width, height: 320 })
          const header = dialog.locator(`[data-slot=${surface}-header]`)
          const body = dialog.locator("[data-adaptive-scroll=profile]")
          const footer = dialog.locator(`[data-slot=${surface}-footer]`)
          await header.getByRole("heading", { name: "Edit profile" }).waitFor()
          await footer.getByRole("button", { name: "Save changes" }).waitFor()
          await dialog.getByLabel("Email").focus()
          for (const label of ["Email", "Display name"]) {
            if (label === "Display name") await page.keyboard.press("Tab")
            const field = dialog.getByLabel(label)
            await expect
              .poll(async () => {
                const top = await header.boundingBox()
                const viewport = await body.boundingBox()
                const input = await field.boundingBox()
                const bottom = await footer.boundingBox()
                return (
                  top &&
                  viewport &&
                  input &&
                  bottom &&
                  top.y >= 0 &&
                  viewport.y <= input.y &&
                  input.y + input.height <= viewport.y + viewport.height &&
                  bottom.y + bottom.height <= 320 &&
                  (await field.evaluate((el) => el.matches(":focus")))
                )
              })
              .toBe(true)
          }
        }
        await dialog.getByRole("button", { name: "Cancel" }).click()
        await dialog.waitFor({ state: "hidden" })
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
