import { Time } from "@internationalized/date"
import { expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  TimePicker,
  TimePickerApply,
  TimePickerField,
  TimePickerList,
  TimePickerPanel,
  TimePickerSlots,
} from "@/components/ui/shadcn-extended/time-picker"

it("shares stepped availability between keyboard edits and grid options", async () => {
  const change = vi.fn()
  const view = await render(
    <form>
      <TimePicker
        defaultValue={new Time(9)}
        name="meeting"
        minValue={new Time(9)}
        maxValue={new Time(11)}
        minuteStep={30}
        hourCycle={24}
        isTimeUnavailable={(time) => time.hour === 10}
        onValueChange={change}
      >
        <TimePickerPanel>
          <TimePickerField aria-label="Meeting" />
          <TimePickerSlots aria-label="Appointments" />
        </TimePickerPanel>
      </TimePicker>
    </form>,
  )
  const form = view.container.querySelector("form")!
  const submitted = () => new FormData(form).getAll("meeting")
  await expect
    .element(page.getByRole("option", { name: "10:00" }))
    .toHaveAttribute("aria-disabled", "true")
  await page.getByRole("spinbutton", { name: /minute/i }).click()
  await userEvent.keyboard("{ArrowUp}")
  await expect.element(page.getByRole("alert")).toBeVisible()
  expect(change).not.toHaveBeenCalled()
  expect(form.checkValidity()).toBe(false)
  expect(submitted()).toEqual(["09:00:00"])
  await page.getByRole("option", { name: "09:30" }).click()
  expect(change).toHaveBeenLastCalledWith(new Time(9, 30))
  expect(submitted()).toEqual(["09:30:00"])
  expect(form.checkValidity()).toBe(true)
  await expect
    .element(page.getByRole("spinbutton", { name: /minute/i }))
    .toHaveAttribute("aria-valuenow", "30")
})

it("moves through explicit options with the keyboard and only submits after Apply", async () => {
  const view = await render(
    <form>
      <TimePicker
        name="meeting"
        defaultValue={new Time(9)}
        locale="en-US"
        hourCycle={12}
        commitMode="staged"
      >
        <TimePickerPanel>
          <TimePickerList
            items={[new Time(9), new Time(11, 45), new Time(17)]}
          />
          <TimePickerApply>Confirm</TimePickerApply>
        </TimePickerPanel>
      </TimePicker>
    </form>,
  )
  const submitted = () =>
    new FormData(view.container.querySelector("form")!).get("meeting")
  await userEvent.tab()
  await userEvent.keyboard("{End} ")
  await expect
    .element(page.getByRole("option", { name: /5:00 PM/i }))
    .toHaveAttribute("aria-selected", "true")
  expect(submitted()).toBe("09:00:00")
  await page.getByRole("button", { name: "Confirm" }).click()
  expect(submitted()).toBe("17:00:00")
})
