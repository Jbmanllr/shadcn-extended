import type { Browser } from "playwright"
import { describe, it, expect } from "vitest"
import { createMonitoredPage, getE2eBaseUrl } from "./e2e-helpers"

export function schedulingRecipes(getBrowser: () => Browser) {
  describe("Scheduling recipes", () => {
    it("edits opening-time directly in the Drawer with hour and minute columns", async () => {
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
        const input = drawer.getByRole("textbox", { name: "Opening time" })
        const hour = drawer.getByRole("listbox", { name: "Hour" })
        const minute = drawer.getByRole("listbox", { name: "Minute" })
        const submitted = () =>
          page
            .locator("form")
            .evaluate((form) =>
              new FormData(form as HTMLFormElement).get("opens"),
            )

        await trigger.tap()
        await hour.getByRole("option", { name: "10", exact: true }).tap()
        await minute.getByRole("option", { name: "03", exact: true }).tap()
        expect(await page.getByRole("dialog").count()).toBe(1)
        expect(await input.inputValue()).toBe("10:03")
        expect(await submitted()).toBe("09:00")
        await drawer.getByRole("button", { name: "Cancel" }).tap()
        await drawer.waitFor({ state: "hidden" })
        await trigger.tap()
        expect(await input.inputValue()).toBe("09:00")
        await minute.getByRole("option", { name: "07", exact: true }).tap()
        await drawer.getByRole("button", { name: "Apply" }).tap()
        await drawer.waitFor({ state: "hidden" })
        expect(await submitted()).toBe("09:07")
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
          const input = page.getByRole("textbox", { name: "Meeting time" })
          const error = page.getByRole("alert")
          const submit = () =>
            width === 390
              ? page.getByRole("button", { name: "Apply" }).tap()
              : input.press("Enter")
          const value = () =>
            page
              .locator("form")
              .first()
              .evaluate((el) => new FormData(el as HTMLFormElement).get("time"))
          for (const invalid of ["", "12:00", "xx:yy"]) {
            await input.fill(invalid)
            await error.waitFor({ state: "hidden" })
            await submit()
            await expect
              .poll(() => input.getAttribute("aria-invalid"))
              .toBe("true")
            expect(await value()).toBe("09:00")
            await error.waitFor()
            const message = await input.evaluate(
              (el: HTMLInputElement) => el.validationMessage,
            )
            expect(message).not.toBe("")
            expect(await error.innerText()).toContain(message)
            expect(await error.getAttribute("data-slot")).toBe("field-error")
            const id = await error.getAttribute("id")
            expect(id).toBeTruthy()
            expect(await input.getAttribute("aria-errormessage")).toBe(id)
          }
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
          await input.fill("10:30")
          await error.waitFor({ state: "hidden" })
          await submit()
          await expect.poll(value).toBe("10:30")
          session.assertZeroErrors()
        } finally {
          await session.close()
        }
      },
    )

    for (const { slug, button, complete } of [
      {
        slug: "choose-time",
        button: "Choose time",
        complete: { time: "10:00" },
      },
      {
        slug: "schedule-window",
        button: "Set availability",
        complete: { start: "09:00", end: "10:00" },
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
                .getByRole("button")
                .filter({ hasText: /^15$/ })
                .press("Enter")
            const selected = meeting ? "10:00" : "09:30"
            const next = meeting ? "10:30" : "10:00"
            const focusedSlot = () =>
              page.evaluate(() =>
                document.activeElement?.getAttribute("data-slot-value"),
              )
            await page
              .locator(`button[data-slot-value="${selected}"]`)
              .press("Enter")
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
                .getByRole("button", { name: "09:00", exact: true })
                .click()
            if (slug === "schedule-meeting")
              await page.getByRole("button").filter({ hasText: /^15$/ }).click()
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
            await page
              .getByRole("button", { name: "10:00", exact: true })
              .click()
            const apply = page.getByRole("button", {
              name: "Apply",
              exact: true,
            })
            if (staged) {
              expect(await read()).toEqual(initial)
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
            await expect
              .poll(() =>
                cancel.evaluate((el) => {
                  const rect = el.getBoundingClientRect()
                  return rect.bottom <= window.innerHeight && rect.top >= 0
                }),
              )
              .toBe(true)
            await page
              .getByRole("button", { name: "10:30", exact: true })
              .click()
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
