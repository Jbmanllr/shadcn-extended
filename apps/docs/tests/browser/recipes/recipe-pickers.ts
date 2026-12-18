import type { Browser } from "playwright"
import { describe, it, expect } from "vitest"
import { createMonitoredPage, getE2eBaseUrl } from "../e2e-helpers"

export function schedulingRecipes(getBrowser: () => Browser) {
  describe("Scheduling recipes", () => {
    it("edits opening-time directly in the Drawer by keyboard segment", async () => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 375, height: 640 },
        hasTouch: true,
      })
      try {
        const { page } = session
        page.setDefaultTimeout(4500)
        await page.goto(getE2eBaseUrl() + "/preview/opening-time", {
          waitUntil: "networkidle",
        })
        const trigger = page.getByRole("button", { name: "Set opening time" })
        const drawer = page.getByRole("dialog", { name: "Set opening time" })
        const hour = drawer.getByRole("spinbutton", { name: /hour/i })
        const minute = drawer.getByRole("spinbutton", { name: /minute/i })
        const submitted = () =>
          page
            .locator("form")
            .evaluate((form) =>
              new FormData(form as HTMLFormElement).get("opens"),
            )

        await trigger.tap()
        await hour.press("ArrowUp")
        await minute.press("ArrowUp")
        expect(await page.getByRole("dialog").count()).toBe(1)
        expect(await hour.getAttribute("aria-valuenow")).toBe("10")
        expect(await minute.getAttribute("aria-valuenow")).toBe("1")
        expect(await submitted()).toBe("09:00:00")
        await drawer.getByRole("button", { name: "Cancel" }).tap()
        await drawer.waitFor({ state: "hidden" })
        await trigger.tap()
        expect(await hour.getAttribute("aria-valuenow")).toBe("9")
        expect(await minute.getAttribute("aria-valuenow")).toBe("0")
        await minute.press("ArrowUp")
        await drawer.getByRole("button", { name: "Apply" }).tap()
        await drawer.waitFor({ state: "hidden" })
        expect(await submitted()).toBe("09:01:00")
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })

    it.each([390, 980])(
      "explains rejected meeting times at %i px",
      async (width) => {
        const session = await createMonitoredPage(getBrowser(), {
          viewport: { width, height: 760 },
          hasTouch: width === 390,
        })
        try {
          const { page } = session
          page.setDefaultTimeout(5000)
          await page.goto(getE2eBaseUrl() + "/preview/choose-time", {
            waitUntil: "networkidle",
          })
          await page.getByRole("button", { name: "Choose time" }).press("Enter")
          const minute = page.getByRole("spinbutton", { name: /minute/i })
          const error = page.getByRole("alert")
          const value = () =>
            page
              .locator("form")
              .first()
              .evaluate((el) => new FormData(el as HTMLFormElement).get("time"))
          await minute.press("ArrowUp")
          await error.waitFor()
          expect(await value()).toBe("09:00:00")
          if (width === 390)
            expect(
              await page.getByRole("button", { name: "Apply" }).isDisabled(),
            ).toBe(true)
          await page.setViewportSize({
            width: width === 390 ? 980 : 390,
            height: 760,
          })
          await page
            .locator(
              width === 390
                ? "[data-slot=popover-content]"
                : "[data-slot=drawer-popup]",
            )
            .waitFor()
          await error.waitFor()
          await page.getByRole("option", { name: "10:30" }).click()
          await error.waitFor({ state: "hidden" })
          if (width === 390)
            await page.getByRole("button", { name: "Apply" }).click()
          await expect.poll(value).toBe("10:30:00")
          session.assertZeroErrors()
        } finally {
          await session.close()
        }
      },
    )

    it("keeps check-in and check-out together through a resize before Apply", async () => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 390, height: 760 },
      })
      try {
        const { page } = session
        page.setDefaultTimeout(5000)
        await page.goto(getE2eBaseUrl() + "/preview/plan-stay", {
          waitUntil: "networkidle",
        })
        const submitted = () =>
          page
            .locator("form")
            .first()
            .evaluate((node) =>
              Object.fromEntries(new FormData(node as HTMLFormElement)),
            )
        await page.getByRole("button", { name: "Choose a stay" }).press("Enter")
        const initial = await submitted()
        for (const day of [14, 19]) {
          await page
            .locator(`[data-adaptive-focus="calendar-2027-06-${day}"]`)
            .press("Enter")
        }
        await page.setViewportSize({ width: 980, height: 760 })
        await page.locator("[data-slot=popover-content]").waitFor()
        expect(await submitted()).toEqual(initial)
        await page.getByRole("button", { name: "Apply" }).click()
        await expect
          .poll(submitted)
          .toEqual({ checkIn: "2027-06-14", checkOut: "2027-06-19" })
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })

    for (const { slug, button, complete } of [
      {
        slug: "choose-time",
        button: "Choose time",
        complete: { time: "10:00:00" },
      },
      {
        slug: "schedule-window",
        button: "Set availability",
        complete: { start: "09:00:00", end: "10:00:00" },
      },
      {
        slug: "schedule-meeting",
        button: "Schedule meeting",
        complete: { at: "2027-06-15T10:00:00.000Z" },
      },
    ]) {
      it(
        slug + " keeps keyboard navigation on the focused time slot",
        async () => {
          const session = await createMonitoredPage(getBrowser(), {
            viewport: { width: 390, height: 760 },
          })
          try {
            const { page } = session
            page.setDefaultTimeout(5000)
            await page.goto(getE2eBaseUrl() + "/preview/" + slug, {
              waitUntil: "networkidle",
            })
            await page
              .getByRole("button", { name: button, exact: true })
              .press("Enter")
            const meeting = slug === "schedule-meeting"
            if (meeting)
              await page
                .locator('[data-adaptive-focus="calendar-2027-06-15"]')
                .press("Enter")
            const selected = meeting ? "10:00" : "09:30"
            const next = meeting ? "10:30" : "10:00"
            const focusedSlot = () =>
              page.evaluate(() => {
                const active = document.activeElement
                return active?.getAttribute("role") === "option"
                  ? active.textContent
                  : (active?.getAttribute("data-adaptive-focus") ??
                      active?.getAttribute("role"))
              })
            const list =
              slug === "schedule-window"
                ? page.getByRole("listbox", { name: "Start time" })
                : page.getByRole("listbox")
            await list
              .getByRole("option", { name: selected, exact: true })
              .press("Enter")
            await expect.poll(focusedSlot).toBe(selected)
            await page.setViewportSize({ width: 980, height: 760 })
            await page.locator("[data-slot=popover-content]").waitFor()
            await expect.poll(focusedSlot).toBe(selected)
            await page.keyboard.press("ArrowRight")
            await expect.poll(focusedSlot).toBe(next)
            await page.setViewportSize({ width: 390, height: 760 })
            await page.locator("[data-slot=drawer-popup]").waitFor()
            await expect.poll(focusedSlot).toBe(next)
            await page.keyboard.press("ArrowLeft")
            await expect.poll(focusedSlot).toBe(selected)
            session.assertZeroErrors()
          } finally {
            await session.close()
          }
        },
      )

      it.each(["staged", "immediate"] as const)(
        slug + " keeps %s edits through a resize",
        async (policy) => {
          const staged = policy === "staged"
          const session = await createMonitoredPage(getBrowser(), {
            viewport: { width: staged ? 390 : 980, height: 740 },
          })
          try {
            const { page } = session
            page.setDefaultTimeout(5000)
            await page.goto(getE2eBaseUrl() + "/preview/" + slug, {
              waitUntil: "networkidle",
            })
            const form = page.locator("form").first()
            const read = () =>
              form.evaluate((el) =>
                Object.fromEntries(new FormData(el as HTMLFormElement)),
              )
            const trigger = page.getByRole("button", {
              name: button,
              exact: true,
            })
            await trigger.press("Enter")
            const initial = await read()
            if (slug === "schedule-window")
              await page
                .getByRole("listbox", { name: "Start time" })
                .getByRole("option", { name: /^0?9:00$/ })
                .click()
            if (slug === "schedule-meeting")
              await page
                .locator('[data-adaptive-focus="calendar-2027-06-15"]')
                .click()
            expect(await read()).toEqual(initial)
            await page.setViewportSize({
              width: staged ? 980 : 390,
              height: staged ? 740 : 390,
            })
            await page
              .locator(
                staged
                  ? "[data-slot=popover-content]"
                  : "[data-slot=drawer-popup]",
              )
              .waitFor()
            expect(await page.getByRole("dialog").count()).toBe(1)
            const times =
              slug === "schedule-window"
                ? page.getByRole("listbox", { name: "End time" })
                : page.getByRole("listbox")
            await times
              .getByRole("option", { name: "10:00", exact: true })
              .click()
            const apply = page.getByRole("button", {
              name: "Apply",
              exact: true,
            })
            if (staged) {
              expect(await read()).toEqual(initial)
              await expect.poll(() => apply.isEnabled()).toBe(true)
              await apply.click()
              await page.getByRole("dialog").waitFor({ state: "hidden" })
            } else {
              expect(await apply.count()).toBe(0)
              await page.keyboard.press("Escape")
            }
            await expect.poll(read).toEqual(complete)
            await expect
              .poll(() => trigger.evaluate((el) => el.matches(":focus")))
              .toBe(true)
            await page.setViewportSize({ width: 390, height: 390 })
            await page.locator("[data-surface=drawer]").first().waitFor()
            await trigger.press("Enter")
            const cancel = page.getByRole("button", {
              name: "Cancel",
              exact: true,
            })
            await cancel.waitFor()
            expect(await read()).toEqual(complete)
            await expect
              .poll(() =>
                cancel.evaluate((el) => {
                  const rect = el.getBoundingClientRect()
                  return rect.bottom <= window.innerHeight && rect.top >= 0
                }),
              )
              .toBe(true)
            await times
              .getByRole("option", { name: "10:30", exact: true })
              .click()
            expect(await read()).toEqual(complete)
            await cancel.click()
            await page.getByRole("dialog").waitFor({ state: "hidden" })
            expect(await read()).toEqual(complete)
            session.assertZeroErrors()
          } finally {
            await session.close()
          }
        },
      )
    }
  })
}
