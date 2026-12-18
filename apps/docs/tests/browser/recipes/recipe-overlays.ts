import type { Browser } from "playwright"
import { describe, it, expect } from "vitest"
import {
  createMonitoredPage,
  getE2eBaseUrl,
  waitForPreviewReady,
} from "../e2e-helpers"

export function overlayRecipes(getBrowser: () => Browser) {
  describe("Overlay recipes", () => {
    it("keeps the note selection and reading position on a short screen", async () => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 390, height: 300 },
      })
      try {
        const { page } = session
        await page.goto(getE2eBaseUrl() + "/preview/edit-note", {
          waitUntil: "networkidle",
        })
        await page.getByRole("button", { name: "Edit note" }).press("Enter")
        const note = page.getByLabel("Note", { exact: true })
        const text = "long note text ".repeat(60)
        await note.fill(text)
        await note.evaluate((el: HTMLTextAreaElement) => {
          el.setSelectionRange(300, 305, "backward")
          el.closest<HTMLElement>('[data-adaptive-scroll="note"]')!.scrollTop =
            150
        })
        for (const width of [390, 1150, 390]) {
          await page.setViewportSize({ width, height: 300 })
          const slot = width === 390 ? "drawer-popup" : "popover-content"
          await page.locator("[data-slot=" + slot + "]").waitFor()
          await expect
            .poll(() =>
              note.evaluate((el: HTMLTextAreaElement) => [
                el.matches(":focus"),
                el.value,
                el.selectionStart,
                el.selectionEnd,
                el.selectionDirection,
                el.closest<HTMLElement>('[data-adaptive-scroll="note"]')!
                  .scrollTop,
              ]),
            )
            .toEqual([true, text, 300, 305, "backward", 150])
        }
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it.each([
      [
        "edit-profile",
        "Edit profile",
        "Display name",
        "Save changes",
        "dialog",
      ],
      ["edit-note", "Edit note", "Note", "Apply", "popover"],
      ["archive-project", "Archive project", null, "Archive", "alert-dialog"],
    ] as const)(
      "keeps Enter on the intended %s action through Surface Swaps",
      async (slug, opener, field, confirm, surface) => {
        const session = await createMonitoredPage(getBrowser(), {
          viewport: { width: 390, height: 760 },
        })
        try {
          const { page } = session
          await page.goto(getE2eBaseUrl() + "/preview/" + slug, {
            waitUntil: "networkidle",
          })
          const trigger = page.getByRole("button", { name: opener })
          page.setDefaultTimeout(5000)
          const output = page.locator("output")
          const initial = await output.textContent()
          for (const action of ["Cancel", confirm]) {
            await trigger.press("Enter")
            if (field)
              await page.getByLabel(field, { exact: true }).fill("Changed")
            const button = page.getByRole("button", {
              name: action,
              exact: true,
            })
            await button.focus()
            for (const width of [1150, 390, 1150]) {
              await page.setViewportSize({ width, height: 760 })
              const slot = width === 390 ? "drawer-popup" : surface + "-content"
              await page.locator("[data-slot=" + slot + "]").waitFor()
              await expect
                .poll(() => button.evaluate((el) => el.matches(":focus")))
                .toBe(true)
              expect(await output.textContent()).toBe(initial)
            }
            await page.keyboard.press("Enter")
            await button.waitFor({ state: "hidden" })
            if (action === "Cancel") {
              expect(await output.textContent()).toBe(initial)
              await page.setViewportSize({ width: 390, height: 760 })
              await page.locator('[data-surface="drawer"]').waitFor()
            } else {
              expect(await output.textContent()).toContain(
                field ? "Changed" : "Atlas is archived",
              )
            }
          }
          session.assertZeroErrors()
        } finally {
          await session.close()
        }
      },
    )
    it.each([
      ["choose-date", "Choose date"],
      ["schedule-meeting", "Schedule meeting"],
      ["pick-date", "Pick a date"],
    ])("%s keeps keyboard focus on the active day", async (slug, label) => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 390, height: 390 },
      })
      try {
        const { page } = session
        page.setDefaultTimeout(5000)
        await page.goto(getE2eBaseUrl() + "/preview/" + slug, {
          waitUntil: "networkidle",
        })
        await page.getByRole("button", { name: label }).press("Enter")
        const day = (n: number) =>
          slug === "choose-date"
            ? page.locator(`td[data-day="2027-06-${n}"] button`)
            : page.locator(`[data-adaptive-focus="calendar-2027-06-${n}"]`)
        await day(14).focus()
        const focused = () =>
          page.evaluate(() => document.activeElement?.textContent)
        await page.keyboard.press("ArrowRight")
        await expect.poll(focused).toBe("15")
        const button = await day(15).elementHandle()
        await page.keyboard.press("Enter")
        await page
          .locator(
            slug === "choose-date"
              ? 'td[data-day="2027-06-15"][data-selected]'
              : '[data-adaptive-focus="calendar-2027-06-15"][data-selected]',
          )
          .waitFor()
        expect(
          await button.evaluate((el) => el === document.activeElement),
        ).toBe(true)
        for (const [width, surface, next] of [
          [1120, "popover-content", 16],
          [390, "drawer-popup", 17],
        ] as const) {
          await page.setViewportSize({ width, height: 600 })
          await page.locator(`[data-slot="${surface}"]`).waitFor()
          await expect.poll(focused).toBe(String(next - 1))
          await page.keyboard.press("ArrowRight")
          await expect.poll(focused).toBe(String(next))
        }
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it("finds the mobile date picker under Popover and stages the selected day", async () => {
      const session = await createMonitoredPage(getBrowser(), {
        viewport: { width: 390, height: 700 },
      })
      try {
        const { page } = session
        page.setDefaultTimeout(5400)
        await page.goto(getE2eBaseUrl() + "/recipes", {
          waitUntil: "networkidle",
        })
        await page.locator("[data-slot=site-search-trigger]").first().click()
        await page.getByRole("combobox").fill("mobile date picker")
        await page
          .getByRole("option", { name: /Choose a date.*Recipe.*Popover/ })
          .click()
        await page.waitForURL("**/recipes/choose-date")
        await waitForPreviewReady(page.locator('[data-demo="choose-date"]'))
        const frame = page.frameLocator("iframe")
        await frame.getByRole("button", { name: "Choose date" }).click()
        await frame
          .getByRole("button")
          .filter({ hasText: /^18$/ })
          .press("Enter")
        await page.locator("iframe").scrollIntoViewIfNeeded()
        await frame.getByRole("button", { name: "Cancel" }).click()
        await frame.getByText("2027-06-14", { exact: true }).waitFor()
        await page.goto(getE2eBaseUrl() + "/preview/choose-date", {
          waitUntil: "networkidle",
        })
        const trigger = page.getByRole("button", { name: "Choose date" })
        await page.setViewportSize({ width: 390, height: 340 })
        await trigger.press("Enter")
        const apply = page.getByRole("button", { name: "Apply" })
        await apply.waitFor()
        await expect
          .poll(() =>
            apply.evaluate(
              (el) => el.getBoundingClientRect().bottom <= innerHeight,
            ),
          )
          .toBe(true)
        await page.getByRole("button").filter({ hasText: /^18$/ }).click()
        await page.setViewportSize({ width: 980, height: 740 })
        await page.locator("[data-slot=popover-content]").waitFor()
        const submitted = () =>
          page
            .locator("form")
            .first()
            .evaluate((f) => new FormData(f as HTMLFormElement).get("date"))
        expect(await submitted()).toBe("2027-06-14")
        await page.getByRole("button", { name: "Apply" }).press("Enter")
        await expect.poll(submitted).toBe("2027-06-18")
        await expect
          .poll(() => trigger.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await trigger.press("Enter")
        expect(await page.getByRole("button", { name: "Apply" }).count()).toBe(
          0,
        )
        await page.getByRole("button").filter({ hasText: /^20$/ }).click()
        await expect.poll(submitted).toBe("2027-06-20")
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
    it.each([
      [
        "edit-note",
        "Edit note",
        "Note",
        "note",
        "Meet at noon",
        "Bring coffee",
      ],
      [
        "opening-time",
        "Set opening time",
        "Opening time",
        "opens",
        "09:00:00",
        "10:00:00",
      ],
    ])(
      "stages the %s field through a keyboard resize",
      async (slug, action, label, name, initial, next) => {
        const session = await createMonitoredPage(getBrowser())
        try {
          const { page } = session
          page.setDefaultTimeout(4500)
          await page.goto(getE2eBaseUrl() + "/preview/" + slug, {
            waitUntil: "networkidle",
          })
          const trigger = page.getByRole("button", { name: action })
          await trigger.press("Enter")
          await page.locator("[data-slot=popover-content]").waitFor()
          const segmented = slug === "opening-time"
          const field = segmented
            ? page.getByRole("spinbutton", { name: /hour/i })
            : page.getByLabel(label, { exact: true })
          const edit = () =>
            segmented ? field.press("ArrowUp") : field.fill(next)
          const read = async () =>
            segmented
              ? (await field.getAttribute("aria-valuenow"))?.padStart(2, "0") +
                ":00:00"
              : field.inputValue()
          await edit()
          await page.setViewportSize({ width: 390, height: 340 })
          await page.locator("[data-slot=drawer-popup]").waitFor()
          await expect.poll(read).toBe(next)
          const submitted = () =>
            page
              .locator("form")
              .first()
              .evaluate(
                (f, n) => new FormData(f as HTMLFormElement).get(n),
                name,
              )
          expect(await submitted()).toBe(initial)
          await expect
            .poll(() => field.evaluate((el) => el.matches(":focus")))
            .toBe(true)
          await page.keyboard.press("Escape")
          await expect
            .poll(() => trigger.evaluate((el) => el.matches(":focus")))
            .toBe(true)
          await trigger.press("Enter")
          await expect.poll(read).toBe(initial)
          await edit()
          await page.getByRole("button", { name: "Apply" }).press("Enter")
          await expect.poll(submitted).toBe(next)
          session.assertZeroErrors()
        } finally {
          await session.close()
        }
      },
    )
    it("keeps the safe action focused when an Alert Dialog becomes an Alert Drawer", async () => {
      const session = await createMonitoredPage(getBrowser())
      try {
        const { page } = session
        const url = getE2eBaseUrl() + "/preview/archive-project"
        expect(
          (await page.goto(url, { waitUntil: "networkidle" }))?.status(),
        ).toBe(200)
        const trigger = page.getByRole("button", { name: "Archive project" })
        await trigger.press("Enter")
        const alert = page.getByRole("alertdialog", { name: "Archive Atlas?" })
        const cancel = alert.getByRole("button", { name: "Cancel" })
        await expect
          .poll(() => cancel.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await page.setViewportSize({ width: 390, height: 540 })
        await page.locator("[data-slot=drawer-popup]").waitFor()
        await expect
          .poll(() => cancel.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await page.mouse.click(10, 10)
        await expect.poll(() => alert.isVisible()).toBe(true)
        await page.keyboard.press("Escape")
        await alert.waitFor({ state: "hidden" })
        await expect
          .poll(() => trigger.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await page.getByText("Atlas is active", { exact: true }).waitFor()
        await trigger.press("Enter")
        await expect
          .poll(() => cancel.evaluate((el) => el.matches(":focus")))
          .toBe(true)
        await alert
          .getByRole("button", { name: "Archive", exact: true })
          .click()
        await alert.waitFor({ state: "hidden" })
        await page.getByText("Atlas is archived", { exact: true }).waitFor()
        session.assertZeroErrors()
      } finally {
        await session.close()
      }
    })
  })
}
