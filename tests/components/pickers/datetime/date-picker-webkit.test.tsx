import { parseDate } from "@internationalized/date"
import { describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  DatePicker,
  DatePickerCalendar,
  DatePickerContent,
  DatePickerField,
  DatePickerPanel,
  DatePickerTrigger,
  DatePickerValue,
} from "@/components/ui/shadcn-extended/date-picker"

describe("DatePicker", () => {
  it("blocks an unavailable typed date without changing the saved date", async () => {
    const change = vi.fn()
    await render(
      <form aria-label="Delivery">
        <DatePicker
          locale="en-GB"
          name="delivery"
          defaultValue={parseDate("2026-07-14")}
          isDateUnavailable={(date) => date.day === 15}
          onValueChange={change}
        >
          <DatePickerPanel>
            <DatePickerField />
            <DatePickerCalendar />
          </DatePickerPanel>
        </DatePicker>
      </form>,
    )
    const form = page.getByRole("form").element() as HTMLFormElement
    await expect
      .element(page.getByRole("button", { name: /15 July/ }))
      .toHaveAttribute("aria-disabled", "true")
    await page.getByRole("spinbutton", { name: /day/i }).click()
    await userEvent.keyboard("{ArrowUp}")
    expect(form.checkValidity()).toBe(false)
    expect(change).not.toHaveBeenCalled()
    expect(new FormData(form).getAll("delivery")).toEqual(["2026-07-14"])
    await userEvent.keyboard("{ArrowUp}")
    expect(form.checkValidity()).toBe(true)
    expect(change).toHaveBeenCalledExactlyOnceWith(parseDate("2026-07-16"))
  })

  it("keeps the calendar, keyboard selection and native form in sync", async () => {
    const change = vi.fn()
    await render(
      <form aria-label="Reservation">
        <DatePicker
          locale="en-US"
          name="arrival"
          defaultValue={parseDate("2026-07-14")}
          onValueChange={change}
        >
          <DatePickerPanel>
            <DatePickerField />
            <DatePickerCalendar />
          </DatePickerPanel>
        </DatePicker>
      </form>,
    )
    const day = page.getByRole("spinbutton", { name: /day/i })
    await day.click()
    await userEvent.keyboard("{ArrowUp}")
    expect(change).toHaveBeenLastCalledWith(parseDate("2026-07-15"))
    const selected = page.getByRole("gridcell", { selected: true })
    await expect.element(selected).toHaveTextContent("15")
    await selected.getByRole("button").click()
    await userEvent.keyboard("{ArrowRight}{Enter}")
    const form = page.getByRole("form").element() as HTMLFormElement
    expect(new FormData(form).getAll("arrival")).toEqual(["2026-07-16"])
    await expect.element(day).toHaveAttribute("aria-valuenow", "16")
  })

  it("selects a date in a popover and returns focus to the trigger", async () => {
    await render(
      <DatePicker locale="en-US" defaultValue={parseDate("2026-07-14")}>
        <DatePickerTrigger>
          <DatePickerValue />
        </DatePickerTrigger>
        <DatePickerContent>
          <DatePickerCalendar />
        </DatePickerContent>
      </DatePicker>,
    )
    const trigger = page.getByRole("button", { name: /Jul 14/ })
    await trigger.click()
    await page.getByRole("button", { name: /July 15/ }).click()
    await expect
      .element(page.getByRole("button", { name: /Jul 15/ }))
      .toHaveFocus()
    await expect.element(page.getByRole("grid")).not.toBeInTheDocument()
  })
})
