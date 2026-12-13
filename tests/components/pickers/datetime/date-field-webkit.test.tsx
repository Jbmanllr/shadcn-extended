import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { DateField } from "@/components/ui/shadcn-extended/date-field"

describe("DateField", () => {
  it("allows an empty optional field but rejects an incomplete date", async () => {
    await render(
      <form aria-label="Deadline">
        <DateField locale="en-GB" aria-label="Due" name="due" />
      </form>,
    )
    const form = page.getByRole("form").element() as HTMLFormElement
    expect(form.checkValidity()).toBe(true)
    await page.getByRole("spinbutton", { name: /day/i }).click()
    await userEvent.keyboard("14")
    expect(form.checkValidity()).toBe(false)
    await page.getByRole("spinbutton", { name: /month/i }).click()
    await userEvent.keyboard("062027")
    expect(form.checkValidity()).toBe(true)
    expect(new FormData(form).get("due")).toBe("2027-06-14")
  })

  it("edits a day independently, respects leap years, and submits a date without a time zone", async () => {
    await render(
      <form aria-label="Deadline">
        <DateField
          locale="en-GB"
          aria-label="Due"
          name="due"
          defaultValue={parseDate("2028-02-28")}
        />
      </form>,
    )
    const day = page.getByRole("spinbutton", { name: /day/i })
    await day.click()
    await userEvent.keyboard("{ArrowUp}")
    const form = page.getByRole("form").element() as HTMLFormElement
    expect(new FormData(form).getAll("due")).toEqual(["2028-02-29"])
    await userEvent.keyboard("{ArrowUp}")
    expect(new FormData(form).get("due")).toBe("2028-02-29")
    form.reset()
    await expect.poll(() => new FormData(form).get("due")).toBe("2028-02-28")
  })
})
