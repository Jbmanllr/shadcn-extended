import { Time } from "@internationalized/date"
import { expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerField,
  TimePickerPanel,
  TimePickerSlots,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"
import { runAxe } from "../../../setup/axe"

it("uses the same 24-hour display in the trigger, field and slots across locales", async () => {
  await render(
    <main>
      <TimePicker
        locale="en-GB"
        hourCycle={24}
        defaultValue={new Time(9)}
        required
      >
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerPanel aria-label="Opening time">
          <TimePickerField aria-label="Opening time" />
          <TimePickerSlots items={[new Time(9), new Time(10)]} />
        </TimePickerPanel>
      </TimePicker>
    </main>,
  )
  expect(page.getByRole("button", { name: "09:00" }).query()).toBeVisible()
  expect(page.getByRole("option", { name: "09:00" }).query()).toHaveAttribute(
    "aria-selected",
    "true",
  )
  expect(
    page.getByRole("spinbutton", { name: /hour/i }).element(),
  ).toHaveTextContent("09")
  expect((await runAxe()).violations).toEqual([])
})

it("submits only the controlled value even when an edit or reset is refused", async () => {
  const change = vi.fn()
  const view = await render(
    <form>
      <TimePicker
        name="time"
        value={new Time(9)}
        hourCycle={24}
        onValueChange={change}
      >
        <TimePickerPanel>
          <TimePickerField />
          <TimePickerSlots items={[new Time(9), new Time(10)]} />
        </TimePickerPanel>
      </TimePicker>
      <button type="reset">Reset</button>
    </form>,
  )
  const form = view.container.querySelector("form")!
  await page.getByRole("option", { name: "10:00" }).click()
  expect(change).toHaveBeenCalledExactlyOnceWith(new Time(10))
  expect(new FormData(form).getAll("time")).toEqual(["09:00:00"])
  await page.getByRole("button", { name: "Reset" }).click()
  expect(new FormData(form).getAll("time")).toEqual(["09:00:00"])
  await expect
    .element(page.getByRole("spinbutton", { name: /hour/i }))
    .toHaveAttribute("aria-valuenow", "9")
})

it("blocks a required draft after clearing a segment, then restores it on Cancel", async () => {
  const change = vi.fn()
  const view = await render(
    <form>
      <TimePicker
        name="time"
        required
        commitMode="staged"
        defaultValue={new Time(9, 30)}
        hourCycle={24}
        onValueChange={change}
      >
        <TimePickerPanel>
          <TimePickerField />
          <TimePickerCancel>Cancel</TimePickerCancel>
          <TimePickerApply>Confirm</TimePickerApply>
        </TimePickerPanel>
      </TimePicker>
    </form>,
  )
  const form = view.container.querySelector("form")!
  const minute = page.getByRole("spinbutton", { name: /minute/i })
  await minute.click()
  await userEvent.keyboard("{Backspace}{Backspace}")
  await expect
    .element(page.getByRole("button", { name: "Confirm" }))
    .toBeDisabled()
  expect(new FormData(form).get("time")).toBe("09:30:00")
  expect(form.checkValidity()).toBe(true)
  await page.getByRole("button", { name: "Cancel" }).click()
  await expect.element(minute).toHaveAttribute("aria-valuenow", "30")
  expect(change).not.toHaveBeenCalled()
})

it.each(["disabled", "readOnly"] as const)(
  "keeps %s fields and slots inert",
  async (policy) => {
    const change = vi.fn()
    const view = await render(
      <form>
        <TimePicker
          {...{ [policy]: true }}
          name="time"
          defaultValue={new Time(9)}
          hourCycle={24}
          onValueChange={change}
        >
          <TimePickerPanel>
            <TimePickerField />
            <TimePickerSlots items={[new Time(9), new Time(10)]} />
          </TimePickerPanel>
        </TimePicker>
      </form>,
    )
    const form = view.container.querySelector("form")!
    await expect
      .element(page.getByRole("option", { name: "10:00" }))
      .toHaveAttribute("aria-disabled", "true")
    await userEvent.tab()
    await userEvent.keyboard("{ArrowUp}")
    expect(change).not.toHaveBeenCalled()
    expect(new FormData(form).get("time")).toEqual(
      policy === "disabled" ? null : "09:00:00",
    )
  },
)

it("keeps an incomplete edit out of immediate submission until a slot supplies a complete time", async () => {
  const view = await render(
    <form>
      <TimePicker name="time" defaultValue={new Time(9, 30)} hourCycle={24}>
        <TimePickerPanel>
          <TimePickerField />
          <TimePickerSlots items={[new Time(9, 30), new Time(10)]} />
        </TimePickerPanel>
      </TimePicker>
    </form>,
  )
  const form = view.container.querySelector("form")!
  const minute = page.getByRole("spinbutton", { name: /minute/i })
  await minute.click()
  await userEvent.keyboard("{Backspace}{Backspace}")
  expect(form.checkValidity()).toBe(false)
  expect(new FormData(form).get("time")).toBe("09:03:00")
  await page.getByRole("option", { name: "10:00" }).click()
  expect(form.checkValidity()).toBe(true)
  expect(new FormData(form).get("time")).toBe("10:00:00")
  expect(minute.element()).toHaveAttribute("aria-valuenow", "0")
})
