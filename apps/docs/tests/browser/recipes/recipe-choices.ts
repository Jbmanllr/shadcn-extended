import type { Browser, Page } from "playwright"
import { describe, it, expect } from "vitest"
import { createMonitoredPage, getE2eBaseUrl } from "../e2e-helpers"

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
        const high = page.getByRole("option", { name: "High" })
        await high.waitFor()
        await expect
          .poll(() =>
            page
              .getByRole("option", { name: "Normal" })
              .evaluate((el) => el.matches(":focus")),
          )
          .toBe(true)
        await page.keyboard.press("ArrowDown")
        await expect
          .poll(() => high.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await page.setViewportSize({ width: 390, height: 390 })
        const urgent = page.getByRole("radio", { name: "High" })
        await urgent.waitFor()
        expect(await submitted(page)).toEqual({ priority: "Normal" })
        await expect
          .poll(() => urgent.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await page.keyboard.press("Space")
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
    async function citySession(
      width: number,
      exercise: (page: Page) => Promise<void>,
    ) {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width, height: 760 },
      })
      const { page } = session
      try {
        page.setDefaultTimeout(5000)
        await page.goto(getE2eBaseUrl() + "/preview/find-city", {
          waitUntil: "networkidle",
        })
        if (width === 390)
          await page.getByRole("button", { name: "Choose city" }).press("Enter")
        await exercise(page)
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    }

    it("shows a visible empty status in the city Drawer until a match returns", () =>
      citySession(390, async (page) => {
        const input = page.getByRole("combobox", { name: "City" })
        await input.fill("QQQQ")
        const status = page
          .getByRole("status")
          .filter({ hasText: "No matching cities" })
        await expect.poll(() => status.isVisible()).toBe(true)
        expect(await page.getByRole("option").count()).toBe(0)
        await input.fill("Ber")
        await page.getByRole("option", { name: "Berlin" }).waitFor()
        expect(await status.count()).toBe(0)
      }))
    it.each([390, 980])(
      "keeps the active city across a swap from %i px",
      (width) =>
        citySession(width, async (page) => {
          const input = page.getByRole("combobox", { name: "City" })
          await input.fill("P")
          const active = () =>
            input.evaluate(
              (el) =>
                el.ownerDocument.getElementById(
                  el.getAttribute("aria-activedescendant") ?? "",
                )?.textContent,
            )
          await page.keyboard.press("ArrowDown")
          await page.keyboard.press("ArrowDown")
          await expect.poll(active).toBe("Porto")
          await page.setViewportSize({
            width: width === 390 ? 980 : 390,
            height: 760,
          })
          await page
            .locator(
              width === 390
                ? "[data-slot=combobox-content]"
                : "[data-slot=drawer-popup]",
            )
            .waitFor()
          await expect
            .poll(() => input.evaluate((el) => el.matches(":focus")))
            .toBe(true)
          await expect.poll(active).toBe("Porto")
          expect(await submitted(page)).toEqual({ city: "Paris" })
          await page.keyboard.press("Enter")
          if (width === 390) {
            expect(await submitted(page)).toEqual({ city: "Paris" })
            await page.getByRole("button", { name: "Apply" }).click()
          }
          await expect.poll(() => submitted(page)).toEqual({ city: "Porto" })
        }),
    )
    it("reaches Cancel and Apply by keyboard after widening the city Drawer", () =>
      citySession(390, async (page) => {
        const input = page.getByRole("combobox", { name: "City" })
        await input.fill("Lon")
        await page.setViewportSize({ width: 980, height: 760 })
        await page.locator("[data-slot=combobox-content]").waitFor()
        await expect
          .poll(() => input.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await page.keyboard.press("ArrowDown")
        await page.keyboard.press("Enter")
        await page
          .getByRole("option", { name: "London", selected: true })
          .waitFor()
        for (const name of ["Cancel", "Apply"]) {
          await page.keyboard.press("Tab")
          await expect
            .poll(() =>
              page
                .getByRole("button", { name })
                .evaluate((el) => el.matches(":focus")),
            )
            .toBe(true)
          expect(await submitted(page)).toEqual({ city: "Paris" })
        }
        await page.keyboard.press("Enter")
        await expect.poll(() => submitted(page)).toEqual({ city: "London" })
      }))

    it.each(["Cancel", "Escape", "Tab"])(
      "drops the city draft and search on %s after widening",
      (action) =>
        citySession(390, async (page) => {
          const input = page.getByRole("combobox", { name: "City" })
          await input.fill("Lon")
          await page.getByRole("option", { name: "London" }).click()
          await page.setViewportSize({ width: 980, height: 760 })
          const popup = page.locator("[data-slot=combobox-content]")
          await popup.waitFor()
          await page
            .getByRole("option", { name: "London", selected: true })
            .waitFor()
          if (action === "Cancel")
            await page.getByRole("button", { name: action }).click()
          else if (action === "Tab") {
            await input.press("Tab")
            await page.keyboard.press("Tab")
            await page.keyboard.press("Tab")
          } else await input.press(action)
          await popup.waitFor({ state: "detached" })
          expect(await submitted(page)).toEqual({ city: "Paris" })
          await expect.poll(() => input.inputValue()).toBe("")
          await input.press("ArrowDown")
          await page
            .getByRole("option", { name: "Paris", selected: true })
            .waitFor()
          expect(await page.getByRole("option").count()).toBe(5)
        }),
    )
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
