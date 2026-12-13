import { Time } from "@internationalized/date"
import { expect, it, vi } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-react"

import {
  TemporalPicker,
  TemporalPickerApply,
  TemporalPickerCancel,
  TemporalPickerPanel,
  TemporalPickerValue,
  useTemporalPicker,
} from "@/components/ui/shadcn-extended/temporal-picker"

function ChooseTime() {
  const { setDraft } = useTemporalPicker<Time, Time | null>()
  return (
    <>
      <button type="button" onClick={() => setDraft(new Time(1))}>
        Outside hours
      </button>
      <button type="button" onClick={() => setDraft(new Time(11))}>
        Later
      </button>
    </>
  )
}

it("keeps an invalid or staged time out of FormData, then restores the original value on reset", async () => {
  const change = vi.fn()
  await render(
    <form aria-label="Schedule">
      <TemporalPicker<Time, Time | null>
        slot="time-picker"
        name="time"
        defaultValue={new Time(9)}
        commitMode="staged"
        onValueChange={change}
        toDraft={(value) => value}
        serialize={(value) => value?.toString() ?? ""}
        format={(value) => value.toString()}
        resolve={(value) =>
          value && value.hour < 9
            ? { value: null, error: "Too early" }
            : { value }
        }
      >
        <TemporalPickerValue />
        <TemporalPickerPanel aria-label="Time">
          <ChooseTime />
          <TemporalPickerApply>Save</TemporalPickerApply>
          <TemporalPickerCancel>Discard</TemporalPickerCancel>
        </TemporalPickerPanel>
      </TemporalPicker>
      <button type="reset">Reset form</button>
    </form>,
  )
  const panel = page.getByRole("group", { name: "Time" }).element()
  expect(
    parseFloat(getComputedStyle(panel).paddingInlineStart),
  ).toBeGreaterThan(0)
  expect(parseFloat(getComputedStyle(panel).gap)).toBeGreaterThan(0)
  const time = () =>
    new FormData(page.getByRole("form").element() as HTMLFormElement).getAll(
      "time",
    )
  const button = (name: string) => page.getByRole("button", { name })
  await button("Outside hours").click()
  await expect.element(page.getByText("Too early")).toBeVisible()
  await expect.element(button("Save")).toBeDisabled()
  await button("Discard").click()
  await expect.element(page.getByText("Too early")).not.toBeInTheDocument()
  await button("Later").click()
  expect(time()).toEqual(["09:00:00"])
  expect(change).not.toHaveBeenCalled()
  await button("Save").click()
  expect(change).toHaveBeenCalledExactlyOnceWith(new Time(11))
  expect(time()).toEqual(["11:00:00"])
  await button("Reset form").click()
  await expect.poll(time).toEqual(["09:00:00"])
  expect(change).toHaveBeenCalledTimes(1)
})
