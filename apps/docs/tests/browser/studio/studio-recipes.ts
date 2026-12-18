import type { Browser, Locator, Page } from "playwright"
import { expect, it } from "vitest"

import { studioPresetNames } from "../../../src/lib/studio-presets"
import { getE2eBaseUrl } from "../e2e-helpers"
import { checkPair, openStudio, pick } from "./harness"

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

async function settings(page: Page, name: RegExp, ...choices: string[]) {
  await page.getByRole("button", { name }).click()
  for (const choice of choices) {
    await page
      .locator('[data-slot="popover-content"][data-open]')
      .getByText(choice, { exact: true })
      .click()
  }
  await page.keyboard.press("Escape")
}

async function expectCloseControls(
  panel: Locator,
  corner: number,
  footer: number,
) {
  const close = panel.getByRole("button", { name: "Close", exact: true })
  await expect.poll(() => close.count()).toBe(corner + footer)
  expect(await panel.locator('[data-adaptive-focus="close"]').count()).toBe(
    footer,
  )
}

export function studioDrawerJourney(getBrowser: () => Browser) {
  it("Adaptive Studio opens a linked recipe, resets edits and explains stale links", async () => {
    await checkStudioEntry(getBrowser(), getE2eBaseUrl())
  })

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
        await name.evaluate((el: HTMLInputElement) =>
          el.setSelectionRange(2, 7),
        )
        await expectCloseControls(drawer, 0, 1)
        await expect
          .poll(() => drawer.getAttribute("data-swipe-direction"))
          .toBe("down")
        expect(await handle.count()).toBe(1)
        expect(await footerClose.count()).toBe(1)
        await name.dispatchEvent("compositionstart")
        await resize(660, true)
        await expect
          .poll(() => drawer.getAttribute("data-swipe-direction"))
          .toBe("right")
        expect(await original.evaluate((el) => el.isConnected)).toBe(true)
        expect(await original.evaluate((el) => el.matches(":focus"))).toBe(true)
        expect(await name.inputValue()).toBe("New workspace")
        expect(
          await name.evaluate((el: HTMLInputElement) => [
            el.selectionStart,
            el.selectionEnd,
          ]),
        ).toEqual([2, 7])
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
        await expectCloseControls(dialog, 1, 1)
        await resize(1100)
        await expectCloseControls(dialog, 0, 0)
        await resize(1300)
        await expectCloseControls(dialog, 1, 1)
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
        await page
          .getByRole("button", { name: /^Dialog settings at lg/ })
          .click()
        // Exercise both edits in one turn before the next browser event.
        const switches = page
          .locator('[data-slot="popover-content"][data-open]')
          .getByRole("switch")
        await switches.first().waitFor()
        await switches.evaluateAll((elements) => {
          for (const element of elements) {
            if (element instanceof HTMLElement) element.click()
          }
        })
        await page.keyboard.press("Escape")
        await settings(
          page,
          /^Dialog settings at xl/,
          "Footer Close",
          "Reset defaults",
        )
      },
    )
  })

  it("Adaptive Studio updates adjacent keyboard Drawer, Sheet and Popover settings in place", async () => {
    await checkPair(
      getBrowser(),
      getE2eBaseUrl(),
      "drawer-dialog",
      async (scope, resize) => {
        await resize(390)
        await scope.getByRole("button", { name: /Edit project/ }).click()
        const drawer = scope.locator('[data-slot="drawer-popup"]')
        const handle = drawer.locator('[data-slot="drawer-swipe-handle"]')
        await expect
          .poll(() => drawer.getAttribute("data-swipe-direction"))
          .toBe("down")
        expect(await handle.isVisible()).toBe(true)
        await expectCloseControls(drawer, 0, 1)
        await resize(660)
        await expect
          .poll(() => drawer.getAttribute("data-swipe-direction"))
          .toBe("up")
        expect(await handle.count()).toBe(0)
        await expectCloseControls(drawer, 1, 0)
        const sheet = scope.locator('[data-slot="sheet-content"]')
        for (const [width, side, corner] of [
          [800, "right", 1],
          [1100, "left", 0],
          [800, "right", 1],
        ] as const) {
          await resize(width)
          await expect.poll(() => sheet.getAttribute("data-side")).toBe(side)
          await expectCloseControls(sheet, corner, 1)
        }
        const popup = scope.locator('[data-slot="popover-content"]')
        for (const [width, side, align, footer] of [
          [1300, "bottom", "start", 1],
          [1550, "right", "end", 0],
          [1300, "bottom", "start", 1],
        ] as const) {
          await resize(width)
          await popup.waitFor()
          await expect.poll(() => popup.getAttribute("data-side")).toBe(side)
          await expect.poll(() => popup.getAttribute("data-align")).toBe(align)
          await expectCloseControls(popup, 0, footer)
          expect(await scope.getByLabel("Project name").count()).toBe(1)
        }
      },
      async (page) => {
        await pick(page, /^Surface at base/, "Drawer + KeyboardShell")
        await settings(
          page,
          /^Drawer .* settings at sm/,
          "Top",
          "Swipe handle",
          "Corner close (×)",
          "Footer Close",
        )
        await pick(page, /^Surface at md/, "Sheet")
        await settings(
          page,
          /^Sheet settings at lg/,
          "Left",
          "Corner close (×)",
        )
        await pick(page, /^Surface at xl/, "Popover")
        await settings(
          page,
          /^Popover settings at 2xl/,
          "Right",
          "End",
          "Footer Close",
        )
      },
      960,
    )
  })

  it("Adaptive Studio retains a dormant Popover footer until the assignment resets", async () => {
    await checkPair(
      getBrowser(),
      getE2eBaseUrl(),
      "drawer-popover",
      async (scope, resize) => {
        await resize(800)
        await scope.getByRole("button", { name: /Edit project/ }).click()
        const popup = scope.locator('[data-slot="popover-content"]')
        for (const [width, align, footer] of [
          [800, "start", 0],
          [1100, "end", 0],
          [1300, "start", 1],
        ] as const) {
          await resize(width)
          await expect.poll(() => popup.getAttribute("data-align")).toBe(align)
          await expectCloseControls(popup, 0, footer)
        }
      },
      async (page) => {
        await settings(page, /^Popover settings at md/, "Footer Close")
        await pick(page, /^Content,/, "TimePicker")
        await page
          .getByRole("button", {
            name: /^Popover settings at md: Bottom · Start/,
          })
          .waitFor()
        await settings(
          page,
          /^Popover settings at lg, inherited from md/,
          "End",
        )
        await settings(
          page,
          /^Popover settings at xl, inherited from lg/,
          "Center",
          "Reset defaults",
        )
        await pick(page, /^Content,/, "Project Form")
        await page
          .getByRole("button", {
            name: /^Popover settings at lg \(customized\): Bottom · End$/,
          })
          .waitFor()
        await page
          .getByRole("button", {
            name: /^Popover settings at xl: Bottom · Start · Footer close/,
          })
          .waitFor()
      },
      960,
    )
  })
}
