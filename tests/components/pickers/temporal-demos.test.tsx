import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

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
  it("keeps sibling pickers independent inside TimePickerDemo and DateTimePickerDemo with zero axe violations", async () => {
    await emulateFineDesktop(1280, 800)

    // 1. TimePickerDemo: updating inline appointment slots leaves sibling popover trigger and form input untouched
    const timeView = await render(
      <main className="p-6">
        <TimePickerDemo />
      </main>,
    )
    const siblingTimeTrigger = document.querySelector<HTMLElement>(
      '[data-time-picker-part="trigger"]',
    )!
    const standupInput = document.querySelector<HTMLInputElement>(
      "#time-picker-demo-standup",
    )!
    const siblingTimeLabelBefore = siblingTimeTrigger.textContent
    const standupValueBefore = standupInput.value

    expect(document.body.textContent).toContain("Canonical: 09:30")
    expect(document.body.textContent).toContain("Selected: 10:00")

    const slot1030 = page.getByRole("button", { name: "10:30" }).first()
    await userEvent.click(slot1030)
    await nextFrames(2)

    expect(document.body.textContent).toContain("Selected: 10:30")
    await expect.element(slot1030).toHaveAttribute("aria-pressed", "true")
    expect(document.body.textContent).toContain("Canonical: 09:30")
    expect(
      document.querySelector<HTMLElement>('[data-time-picker-part="trigger"]'),
    ).toBe(siblingTimeTrigger)
    expect(siblingTimeTrigger.textContent).toBe(siblingTimeLabelBefore)
    expect(standupInput.value).toBe(standupValueBefore)
    expect((await runAxe(document.body)).violations).toEqual([])
    await timeView.unmount()

    // 2. DateTimePickerDemo: updating inline time slots leaves sibling popover trigger and UTC readout untouched
    const dtView = await render(
      <main className="p-6">
        <DateTimePickerDemo />
      </main>,
    )
    const siblingDtTrigger = document.querySelector<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )!
    const siblingDtLabelBefore = siblingDtTrigger.textContent

    expect(document.body.textContent).toContain("UTC: 2026-06-15T14:30:00.000Z")
    expect(document.body.textContent).toContain(
      "Inline UTC: 2026-06-16T13:00:00.000Z",
    )

    const slot1000 = page.getByRole("button", { name: "10:00" }).first()
    await userEvent.click(slot1000)
    await nextFrames(2)

    expect(document.body.textContent).toContain(
      "Inline UTC: 2026-06-16T14:00:00.000Z",
    )
    await expect.element(slot1000).toHaveAttribute("aria-pressed", "true")
    expect(document.body.textContent).toContain("UTC: 2026-06-15T14:30:00.000Z")
    expect(
      document.querySelector<HTMLElement>(
        '[data-date-time-picker-part="trigger"]',
      ),
    ).toBe(siblingDtTrigger)
    expect(siblingDtTrigger.textContent).toBe(siblingDtLabelBefore)
    expect((await runAxe(document.body)).violations).toEqual([])
    await dtView.unmount()
  })

  it("exercises expanded demo features (iso-offset Field.Root submit, focusable slots) with zero axe violations", async () => {
    await emulateFineDesktop(1280, 800)

    // 1. DateTimePickerDemo iso-offset form submission via Base UI Field.Root
    const dtView = await render(
      <main className="p-6">
        <DateTimePickerDemo />
      </main>,
    )
    await userEvent.click(page.getByRole("button", { name: "Submit Offset" }))
    await expect
      .poll(() =>
        document.body.textContent?.includes(
          "Submitted: 2026-06-18T14:00:00-04:00",
        ),
      )
      .toBe(true)
    expect((await runAxe(document.body)).violations).toEqual([])
    await dtView.unmount()

    // 2. TimePickerDemo focusable disabled slot + custom TimePickerSlot render prop + axe
    const tpView = await render(
      <main className="p-6">
        <TimePickerDemo />
      </main>,
    )
    const noonSlot = document.querySelector<HTMLButtonElement>(
      '[data-slot="time-picker-slot"][data-slot-value="12:00"]',
    )!
    expect(noonSlot.getAttribute("aria-disabled")).toBe("true")
    expect(noonSlot.disabled).toBe(false)
    noonSlot.focus()
    expect(document.activeElement).toBe(noonSlot)
    expect((await runAxe(document.body)).violations).toEqual([])
    await tpView.unmount()
  })

  it("renders all 3 temporal demos in RTL with 0 px horizontal overflow", async () => {
    await emulateFineDesktop(1280, 800)
    document.documentElement.dir = "rtl"
    document.documentElement.classList.add("dark")

    const view = await render(
      <main className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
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
          return (
            r.left < -0.1 ||
            r.right > document.documentElement.clientWidth + 0.1
          )
        })
        .map((el) => {
          const r = el.getBoundingClientRect()
          return `${el.tagName}[data-slot=${el.getAttribute("data-slot")}][class=${el.className}] left=${r.left} right=${r.right}`
        })

    expect(findOffenders()).toEqual([])
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )

    await view.unmount()
  })
})
