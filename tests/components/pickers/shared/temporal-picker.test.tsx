import { Time } from "@internationalized/date"
import { expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import {
  TemporalPicker,
  TemporalPickerApply,
  TemporalPickerCancel,
  TemporalPickerClear,
  TemporalPickerContent,
  TemporalPickerFooter,
  TemporalPickerPanel,
  TemporalPickerReset,
  TemporalPickerTrigger,
  TemporalPickerValue,
  useTemporalPicker,
} from "@/components/ui/shadcn-extended/temporal-picker"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerClear,
  TimePickerContent,
  TimePickerField,
  TimePickerFooter,
  TimePickerPanel,
  TimePickerReset,
  TimePickerSlots,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"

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

it("enforces dismissPolicy discard, commit, and prevent on Popover dismissals", async () => {
  const times = [new Time(9), new Time(11), new Time(13)]
  const onValueChange = vi.fn()
  const onCancel = vi.fn()
  const onDirtyDismissAttempt = vi.fn()

  // 1. dismissPolicy="commit" commits a valid dirty draft on Escape
  const commitView = await render(
    <TimePicker
      locale="en-GB"
      hourCycle={24}
      defaultValue={times[0]}
      commitMode="staged"
      dismissPolicy="commit"
      onValueChange={onValueChange}
      onCancel={onCancel}
    >
      <TimePickerTrigger>
        <TimePickerValue />
      </TimePickerTrigger>
      <TimePickerContent aria-label="Schedule">
        <TimePickerSlots items={times} />
        <TimePickerFooter>
          <TimePickerClear />
          <TimePickerReset />
          <TimePickerCancel />
          <TimePickerApply />
        </TimePickerFooter>
      </TimePickerContent>
    </TimePicker>,
  )

  await page.getByRole("button", { name: "09:00" }).click()
  await page.getByRole("option", { name: "11:00" }).click()
  expect(onValueChange).not.toHaveBeenCalled()
  await userEvent.keyboard("{Escape}")
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
  expect(onValueChange).toHaveBeenCalledExactlyOnceWith(times[1])
  expect(onCancel).not.toHaveBeenCalled()
  await expect
    .element(page.getByRole("button", { name: "11:00" }))
    .toBeVisible()
  await commitView.unmount()

  // 2. dismissPolicy="prevent" blocks Escape when dirty, fires onDirtyDismissAttempt, allows explicit Cancel
  onValueChange.mockClear()
  onCancel.mockClear()
  const preventView = await render(
    <TimePicker
      locale="en-GB"
      hourCycle={24}
      defaultValue={times[0]}
      commitMode="staged"
      dismissPolicy="prevent"
      onValueChange={onValueChange}
      onCancel={onCancel}
      onDirtyDismissAttempt={onDirtyDismissAttempt}
    >
      <TimePickerTrigger>
        <TimePickerValue />
      </TimePickerTrigger>
      <TimePickerContent aria-label="Prevent schedule">
        <TimePickerSlots items={times} />
        <TimePickerFooter>
          <TimePickerCancel />
          <TimePickerApply />
        </TimePickerFooter>
      </TimePickerContent>
    </TimePicker>,
  )

  await page.getByRole("button", { name: "09:00" }).click()
  await page.getByRole("option", { name: "13:00" }).click()
  await userEvent.keyboard("{Escape}")
  await expect.element(page.getByRole("dialog")).toBeVisible()
  expect(onDirtyDismissAttempt).toHaveBeenCalledTimes(1)
  expect(onCancel).not.toHaveBeenCalled()
  expect(onValueChange).not.toHaveBeenCalled()

  await page.getByRole("button", { name: "Cancel" }).click()
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(onValueChange).not.toHaveBeenCalled()
  await preventView.unmount()
})

it("applies Reset in immediate mode without closing, disables Clear when required, and never flashes staged footer for invalid drafts", async () => {
  const onValueChange = vi.fn()
  await render(
    <TemporalPicker<Time, Time | null>
      slot="time-picker"
      defaultValue={new Time(9)}
      required
      commitMode="immediate"
      onValueChange={onValueChange}
      toDraft={(v) => v}
      resolve={(v) =>
        v && v.hour < 9 ? { value: null, error: "Too early" } : { value: v }
      }
      format={(v) => v.toString()}
      serialize={(v) => v?.toString() ?? ""}
    >
      <TemporalPickerTrigger>
        <TemporalPickerValue />
      </TemporalPickerTrigger>
      <TemporalPickerContent aria-label="Immediate actions">
        <ChooseTime />
        <TemporalPickerFooter visibility="always">
          <TemporalPickerClear />
          <TemporalPickerReset />
          <TemporalPickerApply />
        </TemporalPickerFooter>
      </TemporalPickerContent>
    </TemporalPicker>,
  )

  await page.getByRole("button", { name: "09:00:00" }).click()
  const clearBtn = page.getByRole("button", { name: "Clear" })
  const resetBtn = page.getByRole("button", { name: "Reset" })
  await expect.element(clearBtn).toBeDisabled()
  await expect.element(resetBtn).toBeDisabled()
  expect(page.getByRole("button", { name: "Apply" }).query()).toBeNull()

  // Transient invalid immediate edit stays immediate (Apply never appears)
  await page.getByRole("button", { name: "Outside hours" }).click()
  await expect.element(page.getByText("Too early")).toBeVisible()
  expect(page.getByRole("button", { name: "Apply" }).query()).toBeNull()
  expect(onValueChange).not.toHaveBeenCalled()

  // Valid immediate edit commits, then Reset restores defaultValue without closing
  await page.getByRole("button", { name: "Later" }).click()
  expect(onValueChange).toHaveBeenCalledExactlyOnceWith(new Time(11))
  await expect.element(page.getByRole("dialog")).toBeVisible()
  await expect.element(resetBtn).toBeEnabled()
  await resetBtn.click()
  expect(onValueChange).toHaveBeenCalledTimes(2)
  expect(onValueChange).toHaveBeenLastCalledWith(new Time(9))
  await expect.element(page.getByRole("dialog")).toBeVisible()
  await expect.element(resetBtn).toBeDisabled()
})

it("preserves opening staged policy across mid-session commitMode changes even after reverting to the initial value", async () => {
  function PolicySwitchHarness({
    mode,
  }: {
    readonly mode: "staged" | "immediate"
  }) {
    return (
      <TimePicker
        locale="en-GB"
        hourCycle={24}
        defaultValue={new Time(9)}
        commitMode={mode}
      >
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerContent aria-label="Session policy">
          <TimePickerSlots items={[new Time(9), new Time(11)]} />
          <TimePickerFooter>
            <TimePickerCancel />
            <TimePickerApply />
          </TimePickerFooter>
        </TimePickerContent>
      </TimePicker>
    )
  }

  const view = await render(<PolicySwitchHarness mode="staged" />)
  await page.getByRole("button", { name: "09:00" }).click()
  await page.getByRole("option", { name: "11:00" }).click()
  await view.rerender(<PolicySwitchHarness mode="immediate" />)
  // Even after returning draft to initial value, staged footer stays until closure.
  await page.getByRole("option", { name: "09:00" }).click()
  await expect
    .element(page.getByRole("button", { name: "Apply" }))
    .toBeVisible()
  await page.getByRole("button", { name: "Cancel" }).click()
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()

  // Next opening uses immediate mode.
  await page.getByRole("button", { name: "09:00" }).click()
  expect(page.getByRole("button", { name: "Apply" }).query()).toBeNull()
})

it("enables Clear on empty fields and Reset on at-default fields to discard incomplete typed segments", async () => {
  const onEmptyChange = vi.fn()
  const emptyView = await render(
    <TimePicker
      locale="en-GB"
      hourCycle={24}
      commitMode="staged"
      onValueChange={onEmptyChange}
    >
      <TimePickerPanel>
        <TimePickerField aria-label="Empty time" />
        <TimePickerFooter visibility="always">
          <TimePickerClear />
          <TimePickerApply />
        </TimePickerFooter>
      </TimePickerPanel>
    </TimePicker>,
  )

  const clearBtn = page.getByRole("button", { name: "Clear" })
  const applyBtn = page.getByRole("button", { name: "Apply" })
  await expect.element(clearBtn).toBeDisabled()

  const emptyHour = page.getByRole("spinbutton", { name: /hour/i })
  await emptyHour.click()
  await userEvent.keyboard("09")

  await expect.element(page.getByText("Complete all segments.")).toBeVisible()
  await expect.element(applyBtn).toBeDisabled()
  await expect.element(clearBtn).toBeEnabled()

  await clearBtn.click()
  await expect.element(clearBtn).toBeDisabled()
  expect(page.getByText("Complete all segments.").query()).toBeNull()
  expect(onEmptyChange).not.toHaveBeenCalled()
  await emptyView.unmount()

  const onDefaultChange = vi.fn()
  await render(
    <TimePicker
      locale="en-GB"
      hourCycle={24}
      required
      defaultValue={new Time(9, 30)}
      commitMode="immediate"
      onValueChange={onDefaultChange}
    >
      <TimePickerPanel>
        <TimePickerField aria-label="Default time" />
        <TimePickerFooter visibility="always">
          <TimePickerClear />
          <TimePickerReset />
        </TimePickerFooter>
      </TimePickerPanel>
    </TimePicker>,
  )

  const reqClearBtn = page.getByRole("button", { name: "Clear" })
  const reqResetBtn = page.getByRole("button", { name: "Reset" })
  await expect.element(reqClearBtn).toBeDisabled()
  await expect.element(reqResetBtn).toBeDisabled()

  const defaultHour = page.getByRole("spinbutton", { name: /hour/i })
  await defaultHour.click()
  await userEvent.keyboard("{Backspace}")

  await expect.element(page.getByText("Complete all segments.")).toBeVisible()
  await expect.element(reqClearBtn).toBeDisabled()
  await expect.element(reqResetBtn).toBeEnabled()

  await reqResetBtn.click()
  await expect.element(reqResetBtn).toBeDisabled()
  expect(page.getByText("Complete all segments.").query()).toBeNull()
  await expect.element(defaultHour).toHaveTextContent("09")
  expect(onDefaultChange).not.toHaveBeenCalled()
})
