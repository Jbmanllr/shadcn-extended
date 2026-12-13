import type { Browser } from "playwright"
import { expect, it } from "vitest"

import { studioPresetNames } from "../../src/lib/studio-presets"
import { getE2eBaseUrl } from "./e2e-helpers"
import { checkPair, openStudio } from "./adaptive-studio"

export async function checkStudioEntry(browser: Browser, baseUrl: string) {
  for (const width of [1440, 390]) {
    const { session, page, frame, previewRequests } = await openStudio(
      browser,
      baseUrl,
      "?preset=accordion-tabs",
      width,
    )
    try {
      const recipes = page.getByRole("combobox", { name: /Starting recipe/ })
      await recipes.waitFor()
      expect(await recipes.innerText()).toContain("Browse workspace sections")
      const section = frame.getByRole(width === 390 ? "button" : "tab", {
        name: "Overview",
      })
      await section.waitFor()
      await recipes.click()
      const list = page.getByRole("listbox")
      await expect
        .poll(() => list.getByRole("option").count())
        .toBe(Object.keys(studioPresetNames).length)
      await list
        .getByRole("group", { name: "Popover", exact: true })
        .getByRole("option", { name: "Choose a date", exact: true })
        .waitFor({ state: "attached" })
      await list
        .getByRole("group", { name: "Navigation Menu", exact: true })
        .getByRole("option", { name: "Browse overflow links", exact: true })
        .waitFor({ state: "attached" })
      await list
        .getByRole("group", { name: "Dialog", exact: true })
        .getByRole("option", { name: "Edit a project", exact: true })
        .click()
      const edit = frame.getByRole("button", { name: /Edit (project|profile)/ })
      await edit.waitFor()
      const bounds = await edit.boundingBox()
      expect(bounds!.y + bounds!.height).toBeLessThan(844)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width)
      await edit.click()
      const field = frame.getByLabel("Project name")
      await field.fill("Discard this")
      await page.getByRole("button", { name: "Reset", exact: true }).click()
      await field.waitFor({ state: "hidden" })
      await edit.click()
      expect(await field.inputValue()).toBe("shadcn-extended Studio")
      expect(previewRequests).toHaveLength(1)
      await page.goto(baseUrl + "/playgrounds/adaptive?preset=constructor")
      await page
        .getByRole("alert")
        .filter({ hasText: /unavailable/ })
        .waitFor()
      await edit.waitFor()
      session.assertZeroErrors("Studio entry")
    } finally {
      await session.close()
    }
  }
}

export function studioDrawerJourney(getBrowser: () => Browser) {
  it("Adaptive Studio changes Drawer direction in place before switching to Dialog", async () => {
    await checkPair(
      getBrowser(),
      getE2eBaseUrl(),
      "drawer-dialog",
      async (scope, resize) => {
        await resize(390)
        await scope.getByRole("button", { name: /Edit project/ }).click()
        const drawer = scope.locator('[data-slot="drawer-popup"]')
        const name = drawer.getByLabel("Project name")
        const handle = drawer.locator('[data-slot="drawer-swipe-handle"]')
        const footerClose = drawer
          .locator('[data-slot="drawer-footer"]')
          .getByRole("button", { name: "Close" })
        await name.fill("New workspace")
        const original = await name.elementHandle()
        await expect
          .poll(() => drawer.getAttribute("data-swipe-direction"))
          .toBe("down")
        expect(await handle.count()).toBe(1)
        expect(await footerClose.count()).toBe(1)
        await name.dispatchEvent("compositionstart")
        await resize(660)
        await expect
          .poll(() => drawer.getAttribute("data-swipe-direction"))
          .toBe("right")
        expect(await original.evaluate((el) => el.isConnected)).toBe(true)
        expect(await handle.count()).toBe(0)
        expect(await footerClose.count()).toBe(0)
        expect(
          await drawer.getByRole("button", { name: "Close" }).count(),
        ).toBe(1)
        await name.dispatchEvent("compositionend")
        await resize(800)
        const dialog = scope.locator('[data-slot="dialog-content"]')
        expect(await dialog.getByLabel("Project name").inputValue()).toBe(
          "New workspace",
        )
      },
      async (page) => {
        await page
          .getByRole("button", { name: /^Drawer settings at sm/ })
          .click()
        await page.getByText("Right", { exact: true }).click()
        for (const name of ["Swipe handle", "Corner close", "Footer Close"]) {
          await page.getByRole("switch", { name }).click()
        }
        await page.keyboard.press("Escape")
      },
    )
  })
}
