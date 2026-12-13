import { Time } from "@internationalized/date"
import { expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  TimeRangePicker,
  TimeRangePickerField,
  TimeRangePickerList,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
} from "@/components/ui/shadcn-extended/time-range-picker"

it("keeps a partial night shift out of FormData and checks both duration limits", async () => {
  const change = vi.fn()
  const view = await render(
    <form>
      <TimeRangePicker
        startName="in"
        endName="out"
        hourCycle={24}
        minuteStep={30}
        minValue={new Time(22)}
        maxValue={new Time(2)}
        minDurationSeconds={3600}
        maxDurationSeconds={7200}
        onValueChange={change}
      >
        <TimeRangePickerPanel>
          <TimeRangePickerSlots bound="start" />
          <TimeRangePickerList bound="end" />
        </TimeRangePickerPanel>
      </TimeRangePicker>
    </form>,
  )
  const form = view.container.querySelector("form")!
  const submitted = () => Object.fromEntries(new FormData(form))
  const start = page.getByRole("listbox", { name: /start/i })
  const end = page.getByRole("listbox", { name: /end/i })
  await start.getByRole("option", { name: "23:00" }).click()
  expect(change).not.toHaveBeenCalled()
  expect(submitted()).toEqual({ in: "", out: "" })
  expect(form.checkValidity()).toBe(false)
  for (const name of ["22:00", "23:30", "01:30"]) {
    await expect
      .element(end.getByRole("option", { name }))
      .toHaveAttribute("aria-disabled", "true")
  }
  await end.getByRole("option", { name: "00:00" }).click()
  expect(change).toHaveBeenLastCalledWith({
    start: new Time(23),
    end: new Time(),
  })
  expect(submitted()).toEqual({ in: "23:00:00", out: "00:00:00" })
  expect(form.checkValidity()).toBe(true)
  form.reset()
  await expect.poll(submitted).toEqual({ in: "", out: "" })
  expect(form.checkValidity()).toBe(true)
})

it("preserves the other endpoint during invalid keyboard edits and commits once corrected", async () => {
  const change = vi.fn()
  const view = await render(
    <form>
      <TimeRangePicker
        defaultValue={{ start: new Time(12), end: new Time(13) }}
        startName="in"
        endName="out"
        hourCycle={24}
        onValueChange={change}
      >
        <TimeRangePickerPanel>
          <TimeRangePickerField bound="start" />
          <TimeRangePickerField bound="end" />
        </TimeRangePickerPanel>
      </TimeRangePicker>
    </form>,
  )
  const form = view.container.querySelector("form")!
  await page.getByRole("spinbutton", { name: /hour/i }).nth(0).click()
  await userEvent.keyboard("{ArrowUp}{ArrowUp}")
  expect(form.checkValidity()).toBe(false)
  expect(change).not.toHaveBeenCalled()
  expect(Object.fromEntries(new FormData(form))).toEqual({
    in: "12:00:00",
    out: "13:00:00",
  })
  await page.getByRole("spinbutton", { name: /hour/i }).nth(1).click()
  await userEvent.keyboard("{ArrowUp}{ArrowUp}")
  expect(form.checkValidity()).toBe(true)
  expect(change).toHaveBeenCalledExactlyOnceWith({
    start: new Time(14),
    end: new Time(15),
  })
})

it("waits for a cleared start segment before committing a change to the end", async () => {
  const change = vi.fn()
  const view = await render(
    <form>
      <TimeRangePicker
        defaultValue={{ start: new Time(9), end: new Time(11) }}
        startName="in"
        endName="out"
        hourCycle={24}
        onValueChange={change}
      >
        <TimeRangePickerPanel>
          <TimeRangePickerField bound="start" />
          <TimeRangePickerField bound="end" />
        </TimeRangePickerPanel>
      </TimeRangePicker>
    </form>,
  )
  const form = view.container.querySelector("form")!
  const start = page.getByRole("spinbutton", { name: /minute/i }).first()
  await start.click()
  await userEvent.keyboard("{Backspace}{Backspace}")
  expect(form.checkValidity()).toBe(false)
  change.mockClear()
  await page.getByRole("spinbutton", { name: /hour/i }).nth(1).click()
  await userEvent.keyboard("{ArrowUp}")
  expect(change).not.toHaveBeenCalled()
  expect(new FormData(form).get("out")).toBe("11:00:00")
  await start.click()
  await userEvent.keyboard("45")
  expect(form.checkValidity()).toBe(true)
  expect(change).toHaveBeenLastCalledWith({
    start: new Time(9, 45),
    end: new Time(12),
  })
})
