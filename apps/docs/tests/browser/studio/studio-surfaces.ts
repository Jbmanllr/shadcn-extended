import type { Browser, Locator, Page } from "playwright"
import { expect, it } from "vitest"

import {
  type AdaptiveBuilderConfig,
  type BuilderContainerId,
  type BuilderContentAssignment,
  type BuilderContentId,
} from "../../../src/playgrounds/adaptive-builder/adaptive-builder-catalog"
import { createMonitoredPage, getE2eBaseUrl } from "../e2e-helpers"

async function expectFocus(target: Locator) {
  await expect
    .poll(() => target.evaluate((el) => el === document.activeElement))
    .toBe(true)
}

export async function expectReachable(target: Locator, minimum = 44) {
  await expect
    .poll(() =>
      target.evaluate((el, min) => {
        const r = el.getBoundingClientRect()
        return (
          Math.round(r.height) >= min &&
          r.top >= 0 &&
          r.bottom <= innerHeight &&
          el.contains(
            document.elementFromPoint(
              r.left + r.width / 2,
              r.top + r.height / 2,
            ),
          )
        )
      }, minimum),
    )
    .toBe(true)
}

async function expectFocusClearance(target: Locator) {
  await expectFocus(target)
  await expect
    .poll(() =>
      target.evaluate((el) => {
        const r = el.getBoundingClientRect()
        for (let p = el.parentElement; p; p = p.parentElement) {
          if (getComputedStyle(p).overflowY === "visible") continue
          const box = p.getBoundingClientRect()
          if (r.top - box.top < 3 || box.bottom - r.bottom < 3) return false
        }
        return true
      }),
    )
    .toBe(true)
}

export function studioPreview(page: Page) {
  let nonce = 0

  return async function open(
    surface: BuilderContainerId,
    content: BuilderContentId,
    width: number,
    height: number,
    includeOverlaySync = true,
    options?: Partial<BuilderContentAssignment>,
  ) {
    await page.setViewportSize({ width, height })
    const config: AdaptiveBuilderConfig = {
      content: { id: content, ...options },
      surfaces: { base: { id: surface } },
      includeOverlaySync,
      sessionNonce: ++nonce,
    }
    await page.evaluate((payload) => {
      window.postMessage(
        { type: "shadcn-extended:preview-custom-payload", payload },
        location.origin,
      )
    }, config)
    const live = page.locator(`[data-preview-session="${nonce}"]`)
    const trigger =
      content === "bulk-actions"
        ? live.getByRole("button", { name: /^Bulk actions/ })
        : live.getByRole("button").first()
    await trigger.press("Enter")
    const panel = page.getByRole(
      surface === "alert-drawer" ? "alertdialog" : "dialog",
    )
    await panel.waitFor()
    return { trigger, panel, live }
  }
}

export async function checkStudioSurfaces(browser: Browser, baseUrl: string) {
  const session = await createMonitoredPage(browser)
  const { page } = session
  page.setDefaultTimeout(5000)
  const open = studioPreview(page)

  try {
    await page.goto(baseUrl + "/preview/adaptive-builder", {
      waitUntil: "networkidle",
    })
    await page.getByTestId("adaptive-builder-live-output").waitFor()
    for (const [surface, width, action, sync] of [
      ["drawer", 320, "Archive", true],
      ["drawer", 414, "Clear", true],
      ["sheet", 900, "Clear", false],
    ] as const) {
      const { trigger, panel, live } = await open(
        surface,
        "bulk-actions",
        width,
        568,
        sync,
      )
      const actions = panel.getByRole("button", {
        name: /^(Archive|Export|Delete|Clear)$/,
      })
      await expect
        .poll(() =>
          actions.evaluateAll((buttons) => {
            const rects = buttons.map((el) => el.getBoundingClientRect())
            return (
              rects.length === 4 &&
              rects.every((r) => Math.round(r.height) >= 44) &&
              new Set(rects.map((r) => r.top)).size === 2 &&
              new Set(rects.map((r) => r.left)).size === 2
            )
          }),
        )
        .toBe(true)
      await page.keyboard.press("Escape")
      await panel.waitFor({ state: "hidden" })
      await expectFocus(trigger)
      await trigger.press("Enter")
      await panel
        .getByRole("button", { name: action, exact: true })
        .press("Enter")
      await panel.waitFor({ state: "hidden" })
      expect(await trigger.isDisabled()).toBe(true)
      await expectFocus(
        live.getByRole("button", { name: "Select all", exact: true }),
      )
    }
    for (const surface of [
      "drawer-keyboard-shell",
      "drawer",
      "sheet",
      "dialog",
    ] as const) {
      const { panel } = await open(surface, "form", 375, 720)
      const name = panel.getByLabel("Project name")
      const role = panel.getByLabel("Owner role")
      const save = panel.getByRole("button", { name: "Save changes" })
      await name.fill("Private workspace")
      await page.setViewportSize({ width: 375, height: 320 })
      await page.keyboard.press("Tab")
      await expectFocusClearance(role)
      await expectReachable(save, surface === "dialog" ? 32 : 44)
      await save.click()
      await panel.getByText("Saved (1)", { exact: true }).waitFor()
      await page.keyboard.press("Escape")
      await panel.waitFor({ state: "hidden" })
    }
    const alert = await open("alert-drawer", "alert-confirm", 320, 568)
    const cancel = alert.panel.getByRole("button", { name: "Cancel" })
    await expectReachable(cancel)
    await expectReachable(
      alert.panel.getByRole("button", { name: "Delete", exact: true }),
    )
    const gap = await alert.panel.evaluate((panel) => {
      const description = panel.querySelector(
        '[data-slot="drawer-description"]',
      )!
      const actions = Array.from(panel.querySelectorAll("button"))
      const firstAction = Math.min(
        ...actions.map((el) => el.getBoundingClientRect().top),
      )
      return firstAction - description.getBoundingClientRect().bottom
    })
    expect(Math.round(gap)).toBeGreaterThanOrEqual(16)
    await cancel.press("Enter")
    await expectFocus(alert.trigger)

    const navigation = await open("sheet", "nav-list", 900, 840)
    const products = navigation.panel.getByRole("button", { name: /Products/ })
    await products.focus()
    await expectFocusClearance(products)
    await page.keyboard.press("Escape")
    await navigation.panel.waitFor({ state: "hidden" })

    const table = await open("sheet", "data-table", 900, 840)
    const select = table.panel.getByRole("button", { name: /Temporal Pickers/ })
    await select.press("Enter")
    await expect.poll(() => select.getAttribute("aria-pressed")).toBe("true")
    const scroller = table.panel.locator('[data-slot="table-container"]')
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBe(0)
    await page.setViewportSize({ width: 375, height: 670 })
    const updated = table.panel.getByRole("columnheader", { name: "Updated" })
    await updated.scrollIntoViewIfNeeded()
    await expectReachable(updated, 0)
    expect(
      await table.panel.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBe(0)
    await page.keyboard.press("Escape")
    await table.panel.waitFor({ state: "hidden" })

    const cards = await open("drawer", "card-list", 375, 740)
    const card = cards.panel.getByRole("button", {
      name: "Select Temporal Pickers",
    })
    await expectReachable(card)
    await card.click()
    await cards.panel
      .getByRole("button", { name: "Selected Temporal Pickers" })
      .waitFor()
    await page.keyboard.press("Escape")
    await cards.panel.waitFor({ state: "hidden" })

    const detail = await open("dialog", "split-workbench", 900, 840)
    const project = detail.panel.getByRole("button", {
      name: /Temporal Pickers/,
    })
    await project.press("Enter")
    await expect
      .poll(() =>
        project
          .getByText("Temporal Pickers")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      )
      .toBe(true)
    await detail.panel.getByRole("button", { name: "Save changes" }).click()
    await detail.panel.getByRole("button", { name: "Saved (1)" }).waitFor()
    session.assertZeroErrors("Studio surfaces")
  } finally {
    await session.close()
  }
}

export function studioSurfaceJourneys(getBrowser: () => Browser) {
  it("Adaptive Studio keeps actions reachable across surfaces", async () => {
    await checkStudioSurfaces(getBrowser(), getE2eBaseUrl())
  })
}
