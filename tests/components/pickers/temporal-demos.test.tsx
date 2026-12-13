import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { DateFieldDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-field-demo"
import { TimeFieldDemo } from "../../../registry/shadcn/examples/pickers/time/time-field-demo"
import { DatePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-picker-demo"
import { DateRangePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-range-picker-demo"
import { DateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-time-picker-demo"
import { TimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-picker-demo"
import { TimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-range-picker-demo"
import { runAxe } from "../../setup/axe"
import {
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  waitForNoEndingOverlays,
} from "../../setup/browser-helpers"

afterEach(async () => {
  document.documentElement.classList.remove("dark")
  document.documentElement.dir = ""
  await resetEmulation()
  await waitForNoEndingOverlays()
})

describe("Temporal showcase demos", () => {
  it("supports keyboard editing without changing a sibling field", async () => {
    await emulateFineDesktop(1280, 800)
    const view = await render(
      <main>
        <TimeFieldDemo />
        <TimePickerDemo />
      </main>,
    )
    const segments = page.getByRole("spinbutton")
    const first = segments.nth(0)
    const other = segments.nth(3)
    const before = first.element().textContent
    const untouched = other.element().textContent
    await first.click()
    await userEvent.keyboard("{ArrowUp}")
    expect(first.element().textContent).not.toBe(before)
    expect(other.element().textContent).toBe(untouched)
    expect((await runAxe(document.body)).violations).toEqual([])
    await view.unmount()
  })
  it("submits the chosen Paris occurrence as a UTC instant", async () => {
    await emulateFineDesktop(1280, 800)
    const view = await render(
      <main>
        <DateTimePickerDemo />
      </main>,
    )
    const apply = page.getByRole("button", { name: "Apply" })
    await page.getByRole("option", { name: /^0?2:30$/ }).click()
    await expect.element(apply).toBeDisabled()
    await page.getByRole("button", { name: /Second/ }).click()
    await apply.click()
    await expect.element(page.getByText(/2026-10-25T01:30:00/)).toBeVisible()
    await view.unmount()
  })

  it("renders all seven temporal demos in RTL with 0 px horizontal overflow", async () => {
    await emulateFineDesktop(1280, 800)
    document.documentElement.dir = "rtl"
    document.documentElement.classList.add("dark")

    const view = await render(
      <main className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
        <DateFieldDemo />
        <TimeFieldDemo />
        <DatePickerDemo />
        <DateRangePickerDemo />
        <TimePickerDemo />
        <TimeRangePickerDemo />
        <DateTimePickerDemo />
      </main>,
    )
    await nextFrames(2)

    const findOffenders = () =>
      Array.from(document.querySelectorAll<HTMLElement>("*"))
        .filter((el) => {
          const r = el.getBoundingClientRect()
          if (
            r.left >= -0.1 &&
            r.right <= document.documentElement.clientWidth + 0.1
          )
            return false
          // Visually hidden native inputs are clipped for assistive technology.
          for (
            let parent: HTMLElement | null = el;
            parent;
            parent = parent.parentElement
          ) {
            if (getComputedStyle(parent).clipPath === "inset(50%)") return false
          }
          return true
        })
        .map((el) => {
          const r = el.getBoundingClientRect()
          return `${el.tagName}[data-slot=${el.getAttribute("data-slot")}][class=${el.className}] left=${r.left} right=${r.right}`
        })

    expect((await runAxe(document.body)).violations).toEqual([])
    expect(findOffenders()).toEqual([])
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )

    await view.unmount()
  })
})
