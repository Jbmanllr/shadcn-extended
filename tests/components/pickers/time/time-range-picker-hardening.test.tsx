import { Time } from "@internationalized/date"
import { expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerField,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
  TimeRangePickerValue,
} from "@/components/ui/shadcn-extended/time-range-picker"
import { runAxe } from "../../../setup/axe"

it("collects the end first and only commits after Apply, including the overnight indicator", async () => {
  const change = vi.fn()
  const view = await render(
    <main>
      <form>
        <TimeRangePicker
          startName="start"
          endName="end"
          hourCycle={24}
          allowOvernight
          required
          commitMode="staged"
          onValueChange={change}
        >
          <TimeRangePickerPanel aria-label="Shift">
            <TimeRangePickerField bound="start" />
            <TimeRangePickerSlots bound="start" items={[new Time(23)]} />
            <TimeRangePickerField bound="end" />
            <TimeRangePickerSlots bound="end" items={[new Time(2)]} />
            <TimeRangePickerValue placeholder="Choose a shift" />
            <TimeRangePickerApply>Apply</TimeRangePickerApply>
          </TimeRangePickerPanel>
        </TimeRangePicker>
      </form>
    </main>,
  )
  const form = view.container.querySelector("form")!
  const apply = page.getByRole("button", { name: "Apply" })
  await page.getByRole("option", { name: "02:00" }).click()
  await expect.element(apply).toBeDisabled()
  await page.getByRole("option", { name: "23:00" }).click()
  expect(change).not.toHaveBeenCalled()
  expect(form.checkValidity()).toBe(false)
  await apply.click()
  expect(change).toHaveBeenCalledExactlyOnceWith({
    start: new Time(23),
    end: new Time(2),
  })
  expect(form.checkValidity()).toBe(true)
  expect(Object.fromEntries(new FormData(form))).toEqual({
    start: "23:00:00",
    end: "02:00:00",
  })
  await expect.element(page.getByText("23:00 – 02:00 (+1d)")).toBeVisible()
  expect((await runAxe()).violations).toEqual([])
})
