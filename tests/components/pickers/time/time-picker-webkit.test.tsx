import { expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { TimeFieldDemo } from "../../../../registry/shadcn/examples/pickers/time/time-field-demo"
import { TimePickerDemo } from "../../../../registry/shadcn/examples/pickers/time/time-picker-demo"
import { TimeRangePickerDemo } from "../../../../registry/shadcn/examples/pickers/time/time-range-picker-demo"

it("submits and resets seconds in the standalone field example", async () => {
  await render(<TimeFieldDemo />)
  await page.getByRole("spinbutton", { name: /second.*dispatch/i }).click()
  await userEvent.keyboard("{ArrowUp}")
  await page.getByRole("button", { name: "Save times" }).click()
  await expect
    .element(page.getByRole("status"))
    .toHaveTextContent("Delivery 15:30:00 · Dispatch 14:15:31")
  await page.getByRole("button", { name: "Reset" }).click()
  await expect
    .element(page.getByRole("spinbutton", { name: /second.*dispatch/i }))
    .toHaveAttribute("aria-valuenow", "30")
})

it("applies a slot in the appointment popover and restores focus", async () => {
  await render(<TimePickerDemo />)
  await page.getByRole("button", { name: /09:30/ }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("option", { name: "10:30" }).click()
  await dialog.getByRole("button", { name: "Apply" }).click()
  await expect
    .element(page.getByRole("button", { name: /10:30/ }))
    .toHaveFocus()
})

it("submits both endpoints in the night shift example", async () => {
  await render(<TimeRangePickerDemo />)
  await page.getByRole("spinbutton", { name: /hour.*night shift end/i }).click()
  await userEvent.keyboard("{ArrowUp}")
  await page.getByRole("button", { name: "Save shift" }).click()
  await expect
    .element(page.getByRole("status"))
    .toHaveTextContent("Saved 23:00:00 – 02:00:00")
})
