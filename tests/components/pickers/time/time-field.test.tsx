import { Time } from "@internationalized/date"
import { expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { TimeField } from "@/components/ui/shadcn-extended/time-field"

it("edits one segment at a time and submits the value through the form", async () => {
  const change = vi.fn()
  const view = await render(
    <form>
      <TimeField
        aria-label="Departure"
        defaultValue={new Time(9, 15)}
        hourCycle={24}
        name="departure"
        onChange={change}
      />
      <button type="reset">Reset</button>
    </form>,
  )
  const form = view.container.querySelector("form")!
  await page.getByRole("spinbutton", { name: /hour/i }).click()
  await userEvent.keyboard("{ArrowUp}{ArrowRight}{ArrowDown}")
  expect(change).toHaveBeenLastCalledWith(new Time(10, 14))
  expect(new FormData(form).get("departure")).toBe("10:14:00")
  await page.getByRole("button", { name: "Reset" }).click()
  await expect.poll(() => new FormData(form).get("departure")).toBe("09:15:00")
})

it("uses the supplied locale and validates an overnight window before submission", async () => {
  const view = await render(
    <form>
      <TimeField
        aria-label="Shift"
        defaultValue={new Time(21)}
        locale="fr-FR"
        name="shift"
        minValue={new Time(22)}
        maxValue={new Time(2)}
      />
    </form>,
  )
  const form = view.container.querySelector("form")!
  expect(form.checkValidity()).toBe(false)
  const hour = page.getByRole("spinbutton", { name: /heure/i })
  await expect.element(hour).toHaveAttribute("aria-valuenow", "21")
  await hour.click()
  await userEvent.keyboard("{ArrowUp}")
  await expect.poll(() => form.checkValidity()).toBe(true)
  expect(new FormData(form).get("shift")).toBe("22:00:00")
})

it("prevents submitting the previous value while an optional standalone field is only partly filled", async () => {
  const view = await render(
    <form>
      <TimeField
        name="time"
        aria-label="Arrival"
        hourCycle={24}
        defaultValue={new Time(9, 30)}
      />
    </form>,
  )
  const form = view.container.querySelector("form")!
  await page.getByRole("spinbutton", { name: /minute/i }).click()
  await userEvent.keyboard("{Backspace}{Backspace}")
  expect(form.checkValidity()).toBe(false)
  await page.getByRole("spinbutton", { name: /minute/i }).click()
  await userEvent.keyboard("45")
  expect(form.checkValidity()).toBe(true)
  expect(new FormData(form).get("time")).toBe("09:45:00")
})

it("validates an unfinished entry that started with an empty optional field", async () => {
  const view = await render(
    <form>
      <TimeField name="start" hourCycle={24} />
    </form>,
  )
  const form = view.container.querySelector("form")!
  expect(form.checkValidity()).toBe(true)
  await page.getByRole("spinbutton", { name: /hour/i }).click()
  await userEvent.keyboard("12")
  expect(form.checkValidity()).toBe(false)
  await page.getByRole("spinbutton", { name: /minute/i }).click()
  await userEvent.keyboard("30")
  expect(form.checkValidity()).toBe(true)
  expect(new FormData(form).get("start")).toBe("12:30:00")
})
