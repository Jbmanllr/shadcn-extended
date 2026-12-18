import type { Browser } from "playwright"
import { describe, expect, it } from "vitest"
import {
  createMonitoredPage,
  getE2eBaseUrl,
  waitForPreviewReady,
} from "../e2e-helpers"

export function actionRecipes(getBrowser: () => Browser) {
  describe("Action menu recipes", () => {
    it.each([
      ["label-card", "Label", "Research", "Design"],
      ["organize-table", "Density", "Compact", "Spacious"],
    ])(
      "%s restores the selected command after resizing the recipe frame",
      async (slug, submenu, first, second) => {
        const session = await createMonitoredPage(getBrowser(), {
          hasTouch: true,
        })
        const { page } = session
        try {
          page.setDefaultTimeout(6500)
          await page.goto(getE2eBaseUrl() + "/recipes/" + slug, {
            waitUntil: "networkidle",
          })
          const preview = page.locator('[data-slot="component-preview"]')
          await waitForPreviewReady(preview)
          const frame = preview.frameLocator("iframe")
          const resize = (size: string) =>
            preview.locator('[data-breakpoint-preset="' + size + '"]').click()
          const item = (name: string) =>
            frame.getByRole("menuitem", { name, exact: true })
          const focused = () =>
            item(second).evaluate((el) => el.ownerDocument.activeElement === el)
          await resize("lg")
          await frame
            .locator("section[data-surface]:not([data-surface=drawer])")
            .waitFor()
          if (slug === "label-card") {
            await frame
              .getByRole("group", { name: "Project card" })
              .click({ button: "right" })
          } else await item("Table").press("ArrowDown")
          await item(submenu).press("ArrowRight")
          await item(first).press("ArrowDown")
          await expect.poll(focused).toBe(true)
          await resize("base")
          const drawer = frame.getByRole("dialog")
          await drawer.waitFor()
          await expect.poll(focused).toBe(true)
          await resize("lg")
          await drawer.waitFor({ state: "hidden" })
          await expect.poll(focused).toBe(true)
          await item(second).press("Enter")
          await frame.getByRole("status").filter({ hasText: second }).waitFor()
          session.assertZeroErrors(slug)
        } finally {
          await session.close()
        }
      },
    )

    for (const [slug, triggerName, guard, command, submenu, action] of [
      [
        "move-document",
        "Document actions",
        "Pin document",
        "Remove",
        "Move to",
        "Projects",
      ],
      [
        "label-card",
        "Project card",
        "Lock label",
        "Clear label",
        "Label",
        "Research",
      ],
      ["organize-table", "Table", "Lock layout", "Reset", "Density", "Compact"],
    ] as const) {
      it(
        slug + " keeps the command tree, accepts Back and respects refusal",
        async () => {
          const session = await createMonitoredPage(getBrowser(), {
            viewport: { width: 980, height: 760 },
            hasTouch: true,
          })
          const { page } = session
          try {
            page.setDefaultTimeout(4500)
            await page.goto(getE2eBaseUrl() + "/preview/" + slug, {
              waitUntil: "networkidle",
            })
            const trigger = page.getByRole(
              slug === "label-card"
                ? "group"
                : slug === "organize-table"
                  ? "menuitem"
                  : "button",
              { name: triggerName, exact: true },
            )
            await trigger.focus()
            if (slug === "label-card") await trigger.click({ button: "right" })
            else await trigger.press("ArrowDown")
            const item = (name: string) =>
              page.getByRole("menuitem", { name, exact: true })
            const lock = page.getByRole("menuitemcheckbox", {
              name: new RegExp(guard),
            })
            const shortcut = slug === "move-document" ? "Alt+p" : "Alt+l"
            async function toggleTwice(initial: boolean) {
              for (const checked of [String(!initial), String(initial)]) {
                await lock.press(shortcut)
                await expect
                  .poll(() => lock.getAttribute("aria-checked"))
                  .toBe(checked)
              }
            }
            await toggleTwice(true)
            await item(command).click()
            expect(await lock.getAttribute("aria-checked")).toBe("true")
            await lock.press("Space")
            await expect
              .poll(() => lock.getAttribute("aria-checked"))
              .toBe("false")
            await page.setViewportSize({ width: 390, height: 420 })
            const drawer = page.getByRole("dialog")
            await drawer.waitFor()
            await expect
              .poll(() => lock.getAttribute("aria-checked"))
              .toBe("false")
            await expect
              .poll(() =>
                drawer.locator("[aria-disabled=true],[disabled]").count(),
              )
              .toBeGreaterThan(0)
            await toggleTwice(false)
            await item(submenu).tap()
            await item(action).waitFor()
            await page.keyboard.press("Escape")
            await item(submenu).waitFor()
            await item(submenu).press("Enter")
            await item(action).tap()
            await drawer.waitFor({ state: "hidden" })
            await expect
              .poll(() => trigger.evaluate((el) => el.matches(":focus")))
              .toBe(true)
            await page.getByRole("status").filter({ hasText: action }).waitFor()
            await trigger.press(shortcut)
            await page
              .getByRole("status")
              .filter({ hasText: /Pinned|Locked/ })
              .waitFor()
            if (slug === "label-card") {
              const touch = page.getByRole("button", { name: "Card actions" })
              await touch.tap()
              await item(submenu).tap()
              await item(action).tap()
              await expect
                .poll(() => touch.evaluate((el) => el.matches(":focus")))
                .toBe(true)
            }
            if (slug === "organize-table") {
              await page.getByRole("menuitem", { name: "View" }).tap()
              await page
                .getByRole("menuitemcheckbox", { name: /Show grid/ })
                .tap()
              await page.keyboard.press("Escape")
              await page
                .getByRole("status")
                .filter({ hasText: "Grid" })
                .waitFor()
            }
            session.assertZeroErrors()
          } finally {
            await session.close()
          }
        },
      )
    }
  })
}
