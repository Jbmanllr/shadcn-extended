import { Field } from "@base-ui/react/field"
import { CalendarDate, Time } from "@internationalized/date"
import { expect, it } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { DateRangePicker } from "@/components/ui/shadcn-extended/date-range-picker"
import {
  TimePicker,
  TimePickerField,
  TimePickerPanel,
  TimePickerSlots,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"
import { TimeRangePicker } from "@/components/ui/shadcn-extended/time-range-picker"

function form() {
  return page.getByRole("form").element() as HTMLFormElement
}

it.each([
  [undefined, undefined],
  ["start", undefined],
  [undefined, "end"],
  ["start", "end"],
])(
  "submits only the named bounds of a range inside Field.Root (%s, %s)",
  async (startName, endName) => {
    const names = { startName, endName }
    await render(
      <form aria-label="Schedule">
        <Field.Root name="shift">
          <TimeRangePicker
            {...names}
            defaultValue={{ start: new Time(9), end: new Time(18) }}
          />
        </Field.Root>
        <Field.Root name="stay">
          <DateRangePicker
            {...names}
            defaultValue={{
              start: new CalendarDate(2026, 3, 26),
              end: new CalendarDate(2026, 3, 28),
            }}
          />
        </Field.Root>
        <Field.Root name="empty">
          <TimeRangePicker required />
        </Field.Root>
      </form>,
    )
    const entries = () => [...new FormData(form())]
    const expected = [
      [startName, "09:00:00"],
      [endName, "18:00:00"],
      [startName, "2026-03-26"],
      [endName, "2026-03-28"],
    ].filter(([name]) => name !== undefined)
    expect(entries()).toEqual(expected)
    expect(form().checkValidity()).toBe(false)
    form().reset()
    await expect.poll(entries).toEqual(expected)
  },
)

it("leaves focus alone on validity checks and reports the first invalid picker on submit", async () => {
  await render(
    <form aria-label="Schedule">
      <TimePicker name="first" required>
        <TimePickerTrigger>First</TimePickerTrigger>
      </TimePicker>
      <TimePicker name="second" required>
        <TimePickerTrigger>Second</TimePickerTrigger>
      </TimePicker>
      <button>Save</button>
    </form>,
  )
  const save = page.getByRole("button", { name: "Save" })
  save.element().focus()
  expect(form().checkValidity()).toBe(false)
  expect(document.activeElement).toBe(save.element())
  form().requestSubmit()
  const first = page.getByRole("button", { name: "First" })
  await expect.element(first).toHaveFocus()
  await expect.element(first).toHaveAttribute("aria-invalid", "true")
  const message = page.getByRole("alert")
  await expect.element(message).toBeVisible()
  expect(first.element().getAttribute("aria-describedby")).toContain(
    message.element().id,
  )
})

it("moves focus to the first editable segment of an invalid inline picker", async () => {
  await render(
    <form aria-label="Schedule">
      <TimePicker name="time" required>
        <TimePickerPanel>
          <TimePickerField aria-label="Meeting" />
        </TimePickerPanel>
      </TimePicker>
    </form>,
  )
  form().requestSubmit()
  await expect.element(page.getByRole("spinbutton").first()).toHaveFocus()
  await expect.element(page.getByRole("alert")).toBeVisible()
})

it("resets unnamed controls via the trigger and respects explicit form dissociation", async () => {
  await render(
    <form aria-label="Schedule">
      <TimePicker locale="fr-FR" hourCycle={24} defaultValue={new Time(14, 30)}>
        <TimePickerTrigger data-testid="unnamed">
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerSlots items={[new Time(9)]} />
      </TimePicker>
      <TimePicker
        form=""
        name="unbound"
        locale="fr-FR"
        hourCycle={24}
        defaultValue={new Time(12)}
      >
        <TimePickerTrigger data-testid="unbound">
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerSlots items={[new Time(10)]} />
      </TimePicker>
      <Field.Root name="meetingTime" invalid>
        <TimePicker defaultValue={new Time(10, 15)}>
          <TimePickerTrigger>
            <TimePickerValue />
          </TimePickerTrigger>
        </TimePicker>
      </Field.Root>
      <button type="reset">Reset</button>
    </form>,
  )
  expect(
    form().querySelectorAll('input[data-slot="picker-form-field"]'),
  ).toHaveLength(2)
  expect(
    form().querySelector<HTMLInputElement>('input[name="unbound"]')?.form,
  ).toBeNull()
  expect([...new FormData(form())]).toEqual([["meetingTime", "10:15:00"]])
  const field = form().querySelector('input[name="meetingTime"]')
  expect(field?.getAttribute("aria-invalid")).toBe("true")
  expect(field?.hasAttribute("data-invalid")).toBe(true)
  await userEvent.click(page.getByRole("option", { name: /^0?9:00$/ }))
  await userEvent.click(page.getByRole("option", { name: "10:00" }))
  await expect.element(page.getByTestId("unnamed")).toHaveTextContent("09:00")
  await page.getByRole("button", { name: "Reset" }).click()
  await expect.element(page.getByTestId("unnamed")).toHaveTextContent("14:30")
  await expect.element(page.getByTestId("unbound")).toHaveTextContent("10:00")
})

it("focuses the validation message if an external host has unmounted", async () => {
  await render(
    <form aria-label="Schedule">
      <TimePicker name="time" required />
      <button>Save</button>
    </form>,
  )
  const save = page.getByRole("button", { name: "Save" }).element()
  for (let attempt = 0; attempt < 2; attempt++) {
    save.focus()
    form().requestSubmit()
    await expect
      .element(page.getByRole("alert"), { timeout: 1000 })
      .toHaveFocus()
  }
})
