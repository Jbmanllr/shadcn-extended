import { createRef, useState } from "react"
import { Time } from "@internationalized/date"
import { expect, it, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerClose,
  TimePickerContent,
  TimePickerDescription,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerPanel,
  TimePickerSlots,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"
import { runAxe } from "../../../setup/axe"
import { nextFrames } from "../../../setup/browser-helpers"

const times = [new Time(9), new Time(11), new Time(13)]
const slot = (name: string) => page.getByRole("option", { name })
const button = (name: string) => page.getByRole("button", { name })

it("defers controlled dismissal until the owner closes and settles only once", async () => {
  const change = vi.fn()
  const cancel = vi.fn()
  const dirty = vi.fn()
  const requested = vi.fn()
  let decision: "ignore" | "cancel" | "accept" = "ignore"

  function Appointment() {
    const [open, setOpen] = useState(true)
    return (
      <main>
        <button type="button" onClick={() => setOpen(!open)}>
          Toggle externally
        </button>
        <TimePicker
          locale="en-GB"
          hourCycle={24}
          defaultValue={times[0]}
          open={open}
          commitMode="staged"
          onOpenChange={(next, details) => {
            requested(next)
            if (decision === "cancel") details.cancel()
            if (decision === "accept") setOpen(next)
          }}
          onValueChange={change}
          onCancel={cancel}
          onDirtyDismissAttempt={dirty}
        >
          <TimePickerTrigger>
            <TimePickerValue />
          </TimePickerTrigger>
          <TimePickerContent aria-label="Appointment">
            <TimePickerSlots items={times} />
            <TimePickerFooter>
              <TimePickerCancel>Discard</TimePickerCancel>
              <TimePickerApply>Save</TimePickerApply>
            </TimePickerFooter>
          </TimePickerContent>
        </TimePicker>
      </main>
    )
  }
  await render(<Appointment />)
  const dialog = page.getByRole("dialog")
  await slot("11:00").click()
  for (const response of ["ignore", "cancel"] as const) {
    decision = response
    requested.mockClear()
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(requested).toHaveBeenCalledExactlyOnceWith(false)
    await expect.element(slot("11:00")).toHaveAttribute("aria-selected", "true")
    await expect.element(button("09:00")).toBeVisible()
    expect(change).not.toHaveBeenCalled()
    expect(cancel).not.toHaveBeenCalled()
    expect(dirty).not.toHaveBeenCalled()
  }

  await button("Toggle externally").click()
  await expect.element(dialog).not.toBeInTheDocument()
  await button("Toggle externally").click()
  await expect.element(slot("09:00")).toHaveAttribute("aria-selected", "true")
  expect(cancel).not.toHaveBeenCalled()
  expect(change).not.toHaveBeenCalled()
  decision = "accept"
  await slot("11:00").click()
  await userEvent.keyboard("{Escape}")
  await expect.element(dialog).not.toBeInTheDocument()
  expect(cancel).toHaveBeenCalledTimes(1)
  expect(change).not.toHaveBeenCalled()

  await button("09:00").click()
  await slot("11:00").click()
  await button("Save").click()
  await expect.element(dialog).not.toBeInTheDocument()
  expect(change).toHaveBeenCalledExactlyOnceWith(times[1])
  expect(cancel).toHaveBeenCalledTimes(1)
  await button("11:00").click()
  await slot("13:00").click()
  await button("Discard").click()
  await expect.element(dialog).not.toBeInTheDocument()
  await expect.element(button("11:00")).toHaveFocus()
  expect(cancel).toHaveBeenCalledTimes(2)
  expect(change).toHaveBeenCalledTimes(1)
})

it("wires title and description IDs to their own panel and restores the title after a label override", async () => {
  const editor = (id?: string, override?: string) => (
    <main>
      <span id="manual">Custom name</span>
      <TimePicker>
        <TimePickerPanel aria-labelledby={override}>
          <TimePickerHeader>
            <TimePickerTitle render={<h3 id="departure" />}>
              Departure
            </TimePickerTitle>
            {id && (
              <TimePickerDescription
                render={(props) => <p {...props} id={id} />}
              >
                Local time
              </TimePickerDescription>
            )}
          </TimePickerHeader>
          <TimePickerClose>Close</TimePickerClose>
        </TimePickerPanel>
        <TimePickerPanel>
          <TimePickerTitle id="arrival">Arrival</TimePickerTitle>
        </TimePickerPanel>
      </TimePicker>
    </main>
  )
  const view = await render(editor("first"))
  const departure = page.getByRole("group", { name: "Departure" })
  await expect
    .element(departure)
    .toHaveAttribute("aria-labelledby", "departure")
  await expect.element(departure).toHaveAttribute("aria-describedby", "first")
  await expect.element(button("Close")).not.toBeInTheDocument()
  await view.rerender(editor("second", "manual"))
  await expect
    .element(page.getByRole("group", { name: "Custom name" }))
    .toHaveAttribute("aria-describedby", "second")
  await view.rerender(editor())
  await expect.element(departure).not.toHaveAttribute("aria-describedby")
  await expect
    .element(page.getByRole("group", { name: "Arrival" }))
    .toHaveAttribute("aria-labelledby", "arrival")
  expect((await runAxe(view.container)).violations).toEqual([])
})

it("assigns the root label to one trigger, respecting explicit IDs and handing off on unmount", async () => {
  const labelTargets: number[] = []
  const editor = (first: boolean) => (
    <TimePicker id="departure">
      <TimePickerTrigger id="custom">Other</TimePickerTrigger>
      {first && <TimePickerTrigger>First</TimePickerTrigger>}
      <TimePickerTrigger
        ref={(node) => {
          if (node)
            labelTargets.push(document.querySelectorAll("#departure").length)
        }}
      >
        Second
      </TimePickerTrigger>
      <TimePickerContent>Schedule</TimePickerContent>
    </TimePicker>
  )
  const view = await render(editor(true))
  await expect.element(button("Other")).toHaveAttribute("id", "custom")
  await expect.element(button("First")).toHaveAttribute("id", "departure")
  expect(view.container.querySelectorAll("#departure")).toHaveLength(1)
  await view.rerender(editor(false))
  await expect.element(button("Second")).toHaveAttribute("id", "departure")
  expect(labelTargets.length).toBeGreaterThan(0)
  expect(Math.max(...labelTargets)).toBeLessThanOrEqual(1)
})

it("keeps stateful class names, explicit render IDs and refs on the native popover", async () => {
  const popup = createRef<HTMLDivElement>()
  const rendered = createRef<HTMLDivElement>()
  // eslint-disable-next-line shadcn/require-static-classes -- test the Base UI className function against stock Popover classes
  const stateClassName = ({ open }: { open: boolean }) =>
    open ? "tracking-wide" : "tracking-tight"
  await render(
    <TimePicker>
      <TimePickerTrigger className={stateClassName}>Edit</TimePickerTrigger>
      <TimePickerContent
        ref={popup}
        render={<div ref={rendered} />}
        className={stateClassName}
      >
        <TimePickerTitle render={<h3 id="title" />}>Departure</TimePickerTitle>
        <TimePickerDescription
          render={(props) => <p {...props} id="description" />}
        >
          Local time
        </TimePickerDescription>
        <TimePickerClose>Close</TimePickerClose>
      </TimePickerContent>
    </TimePicker>,
  )
  const trigger = button("Edit")
  await expect.element(trigger).toHaveClass("tracking-tight")
  await expect.element(trigger).toHaveClass("tabular-nums")
  await trigger.click()
  const popupDialog = page.getByRole("dialog", { name: "Departure" })
  await expect
    .element(popupDialog)
    .toHaveAttribute("aria-describedby", "description")
  await expect.element(popupDialog).toHaveClass("tracking-wide")
  await expect.element(popupDialog).toHaveClass("gap-3")
  await expect.element(trigger).toHaveClass("tracking-wide")
  expect(popup.current).toBe(popupDialog.element())
  expect(rendered.current).toBe(popup.current)
  await button("Close").click()
  await expect.element(trigger).toHaveFocus()
})

it("routes a cancelable close request to an external panel owner", async () => {
  const change = vi.fn()
  const requested = vi.fn()
  await render(
    <TimePicker
      open
      locale="en-GB"
      hourCycle={24}
      defaultValue={times[0]}
      onValueChange={change}
      onOpenChange={(open, details) => {
        expect(details.isCanceled).toBe(false)
        details.cancel()
        requested(open, details.reason, details.isCanceled)
      }}
    >
      <TimePickerPanel aria-label="Schedule">
        <TimePickerSlots items={times} />
      </TimePickerPanel>
    </TimePicker>,
  )
  await slot("11:00").click()
  expect(change).toHaveBeenCalledExactlyOnceWith(times[1])
  expect(requested).toHaveBeenCalledExactlyOnceWith(false, "none", true)
  await expect.element(slot("11:00")).toHaveAttribute("aria-selected", "true")
})

it("keeps inline selection independent from the surrounding overlay", async () => {
  const request = vi.fn()
  const change = vi.fn()
  await render(
    <TimePicker
      locale="en-GB"
      hourCycle={24}
      defaultValue={times[0]}
      onValueChange={change}
      onOpenChange={request}
    >
      <TimePickerPanel aria-label="Schedule">
        <TimePickerSlots items={times} />
        <TimePickerValue />
      </TimePickerPanel>
    </TimePicker>,
  )
  await slot("11:00").click()
  expect(change).toHaveBeenCalledExactlyOnceWith(times[1])
  expect(request).not.toHaveBeenCalled()
  await expect
    .element(page.getByRole("group", { name: "Schedule" }))
    .toBeVisible()
})

it("keeps the inline title stable while a staged time changes", async () => {
  const titleRender = vi.fn()
  await render(
    <TimePicker
      locale="en-GB"
      hourCycle={24}
      defaultValue={new Time(9)}
      commitMode="staged"
    >
      <TimePickerPanel>
        <TimePickerTitle
          render={(props) => {
            titleRender()
            return <h3 {...props} />
          }}
        >
          Appointment
        </TimePickerTitle>
        <TimePickerSlots items={[new Time(9), new Time(11)]} />
        <TimePickerValue />
      </TimePickerPanel>
    </TimePicker>,
  )
  const before = titleRender.mock.calls.length
  await page.getByRole("option", { name: "11:00" }).click()
  await expect
    .element(page.getByRole("group", { name: "Appointment" }))
    .toBeVisible()
  await expect
    .element(page.getByRole("option", { name: "11:00" }))
    .toHaveAttribute("aria-selected", "true")
  expect(titleRender).toHaveBeenCalledTimes(before)
})
