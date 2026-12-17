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

it("centers the scroll wheel, preserves drawer swipe isolation, and picks via click and keyboard", async () => {
  const view = await render(<TimePickerDemo />)
  const wheel = view.container.querySelector<HTMLElement>(
    '[data-slot="time-wheel"]',
  )!
  const highlight = wheel.querySelector<HTMLElement>(
    '[data-slot="time-wheel-highlight"]',
  )!
  const hourColumn = wheel.querySelector<HTMLElement>(
    '[data-slot="time-wheel-column"][data-column="hour"]',
  )!
  const minuteColumn = wheel.querySelector<HTMLElement>(
    '[data-slot="time-wheel-column"][data-column="minute"]',
  )!

  expect(wheel.getAttribute("data-base-ui-swipe-ignore")).toBe("y")
  expect(hourColumn.getAttribute("data-base-ui-swipe-ignore")).toBe("y")

  const centerY = (el: Element) => {
    const r = el.getBoundingClientRect()
    return r.top + r.height / 2
  }
  const initialHour = hourColumn.querySelector<HTMLElement>(
    '[data-wheel-key="8"]',
  )!
  await expect
    .poll(() => Math.abs(centerY(initialHour) - centerY(highlight)))
    .toBeLessThanOrEqual(2)

  const minute45 = minuteColumn.querySelector<HTMLElement>(
    '[data-wheel-key="45"]',
  )!
  await userEvent.click(minute45)
  await expect
    .poll(() => Math.abs(centerY(minute45) - centerY(highlight)))
    .toBeLessThanOrEqual(2)
  await expect.element(page.getByText("08:45")).toBeVisible()

  await userEvent.keyboard("{ArrowDown} ")
  await expect.element(page.getByText("08:50")).toBeVisible()
})
