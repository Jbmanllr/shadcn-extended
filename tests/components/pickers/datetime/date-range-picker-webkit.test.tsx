import { parseDate } from "@internationalized/date"
import { describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  DateRangePicker,
  DateRangePickerCalendar,
  DateRangePickerField,
  DateRangePickerPanel,
  DateRangePickerApply,
  DateRangePickerCancel,
} from "@/components/ui/shadcn-extended/date-range-picker"

describe("DateRangePicker", () => {
  const start = parseDate("2026-07-14")
  const end = parseDate("2026-07-16")
  it("submits two civil dates only after both endpoints and Apply", async () => {
    const change = vi.fn()
    await render(
      <form aria-label="Reservation">
        <DateRangePicker
          locale="en-US"
          commitMode="staged"
          startName="arrival"
          endName="departure"
          onValueChange={change}
        >
          <DateRangePickerPanel>
            <DateRangePickerCalendar defaultFocusedValue={start} />
            <DateRangePickerApply>Confirm</DateRangePickerApply>
          </DateRangePickerPanel>
        </DateRangePicker>
      </form>,
    )
    await page.getByRole("button", { name: /July 14/ }).click()
    expect(change).not.toHaveBeenCalled()
    await page.getByRole("button", { name: /July 16/ }).click()
    expect(change).not.toHaveBeenCalled()
    await page.getByRole("button", { name: "Confirm" }).click()
    expect(change).toHaveBeenCalledExactlyOnceWith({ start, end })
    const form = page.getByRole("form").element() as HTMLFormElement
    expect(Object.fromEntries(new FormData(form))).toEqual({
      arrival: "2026-07-14",
      departure: "2026-07-16",
    })
  })

  it("rejects unavailable dates inside a range entered with the keyboard", async () => {
    const change = vi.fn()
    await render(
      <DateRangePicker
        locale="en-US"
        commitMode="staged"
        defaultValue={{ start, end: start }}
        isDateUnavailable={(date) => date.day === 15}
        onValueChange={change}
      >
        <DateRangePickerPanel>
          <DateRangePickerField bound="end" />
          <DateRangePickerApply>Confirm</DateRangePickerApply>
          <DateRangePickerCancel>Discard</DateRangePickerCancel>
        </DateRangePickerPanel>
      </DateRangePicker>,
    )
    const day = page.getByRole("spinbutton", { name: /day/i })
    await day.click()
    await userEvent.keyboard("{ArrowUp}{ArrowUp}")
    await expect.element(day).toHaveAttribute("aria-valuenow", "16")
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent("The range contains unavailable dates.")
    await expect
      .element(page.getByRole("button", { name: "Confirm" }))
      .toBeDisabled()
    await page.getByRole("button", { name: "Discard" }).click()
    await expect.element(day).toHaveAttribute("aria-valuenow", "14")
    expect(change).not.toHaveBeenCalled()
  })
})
