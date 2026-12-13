import {
  parseDate,
  parseTime,
  parseZonedDateTime,
} from "@internationalized/date"
import { describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerDateField,
  DateTimePickerTimeField,
  DateTimePickerTimeSlots,
  DateTimePickerOccurrence,
  DateTimePickerPanel,
  DateTimePickerApply,
} from "@/components/ui/shadcn-extended/date-time-picker"

describe("DateTimePicker", () => {
  const timeZone = "Europe/Paris"
  const slots = [parseTime("02:30"), parseTime("03:30")]

  it("keeps the selected instant when changing the display zone", async () => {
    const appointment = parseZonedDateTime(
      "2026-10-25T02:30+01:00[Europe/Paris]",
    )
    const change = vi.fn()
    const editor = (zone: string) => (
      <form aria-label="Appointment">
        <DateTimePicker
          locale="en-GB"
          name="at"
          timeZone={zone}
          hourCycle={24}
          value={appointment}
          onValueChange={change}
        >
          <DateTimePickerPanel>
            <DateTimePickerTimeField />
            <DateTimePickerOccurrence />
          </DateTimePickerPanel>
        </DateTimePicker>
      </form>
    )
    const view = await render(editor(timeZone))
    await expect
      .element(page.getByRole("button", { name: /Second/ }))
      .toHaveAttribute("aria-pressed", "true")
    await view.rerender(editor("UTC"))
    await expect
      .element(page.getByRole("spinbutton", { name: /hour/i }))
      .toHaveAttribute("aria-valuenow", "1")
    await expect
      .element(page.getByRole("button", { name: /Second/ }))
      .not.toBeInTheDocument()
    const form = page.getByRole("form").element() as HTMLFormElement
    expect(new FormData(form).get("at")).toBe("2026-10-25T01:30:00.000Z")
    expect(change).not.toHaveBeenCalled()
  })

  it("waits for the minutes to be re-entered before publishing the new day", async () => {
    const change = vi.fn()
    const view = await render(
      <form>
        <DateTimePicker
          name="at"
          locale="en-GB"
          timeZone={timeZone}
          hourCycle={24}
          defaultValue={parseZonedDateTime(
            "2026-03-26T09:00+01:00[Europe/Paris]",
          )}
          onValueChange={change}
        >
          <DateTimePickerPanel>
            <DateTimePickerDateField />
            <DateTimePickerTimeField />
          </DateTimePickerPanel>
        </DateTimePicker>
      </form>,
    )
    const form = view.container.querySelector("form")!
    const minute = page.getByRole("spinbutton", { name: /minute/i })
    await minute.click()
    await userEvent.keyboard("{Backspace}{Backspace}")
    expect(form.checkValidity()).toBe(false)
    await page.getByRole("spinbutton", { name: /day/i }).click()
    await userEvent.keyboard("{ArrowUp}")
    expect(change).not.toHaveBeenCalled()
    await minute.click()
    await userEvent.keyboard("00")
    expect(form.checkValidity()).toBe(true)
    expect(new FormData(form).get("at")).toBe("2026-03-27T08:00:00.000Z")
  })

  it("disables skipped slots and leaves a typed gap visible until corrected", async () => {
    const change = vi.fn()
    await render(
      <DateTimePicker
        locale="en-GB"
        timeZone={timeZone}
        hourCycle={24}
        commitMode="staged"
        defaultValue={parseZonedDateTime(
          "2026-03-29T01:30+01:00[Europe/Paris]",
        )}
        onValueChange={change}
      >
        <DateTimePickerPanel>
          <DateTimePickerTimeField />
          <DateTimePickerTimeSlots items={slots} />
          <DateTimePickerOccurrence />
          <DateTimePickerApply>Confirm</DateTimePickerApply>
        </DateTimePickerPanel>
      </DateTimePicker>,
    )
    await expect
      .element(page.getByRole("option", { name: /^0?2:30$/ }))
      .toHaveAttribute("aria-disabled", "true")
    const hour = page.getByRole("spinbutton", { name: /hour/i })
    await hour.click()
    await userEvent.keyboard("{ArrowUp}")
    await expect.element(hour).toHaveAttribute("aria-valuenow", "2")
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(
        "This time does not exist in Europe/Paris. Choose another time.",
      )
    const apply = page.getByRole("button", { name: "Confirm" })
    await expect.element(apply).toBeDisabled()
    expect(change).not.toHaveBeenCalled()
    await page.getByRole("option", { name: /^0?3:30$/ }).click()
    await apply.click()
    expect(change).toHaveBeenCalledExactlyOnceWith(
      parseZonedDateTime("2026-03-29T03:30+02:00[Europe/Paris]"),
    )
  })

  it("requires an explicit offset for a repeated hour and submits the corresponding UTC instant", async () => {
    const change = vi.fn()
    await render(
      <form aria-label="Meeting">
        <DateTimePicker
          locale="en-GB"
          name="at"
          timeZone={timeZone}
          hourCycle={24}
          onValueChange={change}
        >
          <DateTimePickerPanel>
            <DateTimePickerCalendar
              defaultFocusedValue={parseDate("2026-10-25")}
            />
            <DateTimePickerTimeSlots items={slots} />
            <DateTimePickerOccurrence />
          </DateTimePickerPanel>
        </DateTimePicker>
      </form>,
    )
    await page.getByRole("button", { name: /25 October/ }).click()
    await page.getByRole("option", { name: /^0?2:30$/ }).click()
    expect(change).not.toHaveBeenCalled()
    const form = page.getByRole("form").element() as HTMLFormElement
    expect(form.checkValidity()).toBe(false)
    await page.getByRole("button", { name: /Second/ }).click()
    expect(change).toHaveBeenCalledExactlyOnceWith(
      parseZonedDateTime("2026-10-25T02:30+01:00[Europe/Paris]"),
    )
    expect(form.checkValidity()).toBe(true)
    expect(new FormData(form).getAll("at")).toEqual([
      "2026-10-25T01:30:00.000Z",
    ])
    await page.getByRole("button", { name: /First/ }).click()
    expect(new FormData(form).get("at")).toBe("2026-10-25T00:30:00.000Z")
  })
})
