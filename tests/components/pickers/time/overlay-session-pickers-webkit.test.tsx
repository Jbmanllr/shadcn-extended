import { StrictMode, type ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/adaptive"
import {
  DateTimePicker,
  DateTimePickerPanel,
  DateTimePickerCalendar,
  DateTimePickerTimeSlots,
} from "@/components/ui/date-time-picker"
import {
  TimeRangePicker,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
} from "@/components/ui/time-range-picker"
import {
  Drawer,
  DrawerTrigger,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer"
import { DrawerKeyboardShell } from "@/components/ui/drawer-keyboard-shell"
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
  PopoverDescription,
} from "@/components/ui/popover"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerFooter,
  TimePickerInput,
  TimePickerPanel,
  TimePickerSlots,
} from "@/components/ui/time-picker"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"

afterEach(async () => {
  await page.viewport(1280, 800)
})

type Overlay = ReturnType<typeof useAdaptiveOverlay<"popover">>
function Hosts({
  overlay,
  children,
}: {
  overlay: Overlay
  children: ReactNode
}) {
  return (
    <Adaptive
      overlay={overlay}
      base={
        <Drawer {...overlay.root}>
          <DrawerTrigger {...overlay.trigger}>Edit</DrawerTrigger>
          <DrawerKeyboardShell {...overlay.content} edge="bottom">
            <DrawerTitle>Small schedule</DrawerTitle>
            <DrawerDescription>Choose an appointment</DrawerDescription>
            {children}
          </DrawerKeyboardShell>
        </Drawer>
      }
      md={
        <Popover {...overlay.root}>
          <PopoverTrigger {...overlay.trigger}>Edit</PopoverTrigger>
          <PopoverContent {...overlay.content}>
            <PopoverTitle>Wide schedule</PopoverTitle>
            <PopoverDescription>Choose an appointment</PopoverDescription>
            {children}
          </PopoverContent>
        </Popover>
      }
    />
  )
}
const edit = () => page.getByRole("button", { name: "Edit" })
const apply = () => page.getByRole("button", { name: "Apply" })
const cancel = () => page.getByRole("button", { name: "Cancel" })
const time = () => page.getByRole("textbox", { name: "Meeting" })
const slot = (name: string) => page.getByRole("button", { name, exact: true })

async function dismissImmediateSession() {
  const panel = page.getByRole("dialog").element()
  const exposed: string[] = []
  const observer = new MutationObserver(() => {
    if (panel.textContent.includes("Apply")) exposed.push(panel.textContent)
  })
  observer.observe(panel, { childList: true, subtree: true })
  try {
    await userEvent.keyboard("{Escape}")
    await expect.element(time()).not.toBeInTheDocument()
    expect(exposed).toEqual([])
  } finally {
    observer.disconnect()
  }
}

async function resize(width: number) {
  await page.viewport(width, 800)
  await expect
    .element(page.getByText(width < 768 ? "Small schedule" : "Wide schedule"))
    .toBeVisible()
}

it.each(["before editing", "after editing"] as const)(
  "keeps Selection Commit until closure across swaps %s",
  async (when) => {
    await page.viewport(390, 800)
    const changed = vi.fn()
    const canceled = vi.fn()
    const closeRequest = vi.fn()
    let refuse = false
    function Schedule() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "popover",
        onOpenChange(next, details) {
          if (!next && refuse) details.cancel()
        },
      })
      const policy = useBreakpointValue<"staged" | "immediate">({
        base: "staged",
        md: "immediate",
      })
      return (
        <form>
          <TimePicker
            defaultValue="09:00"
            name="time"
            min="09:00"
            max="11:00"
            minuteStep={30}
            hourCycle={24}
            open={overlay.open}
            closeOnSelect={false}
            onValueChange={changed}
            onCancel={canceled}
            commitMode={policy}
            onOpenChange={(next, details) => {
              closeRequest(details.reason)
              if (!next) overlay.close()
            }}
          >
            <Hosts overlay={overlay}>
              <TimePickerPanel>
                <TimePickerInput aria-label="Meeting" />
                <TimePickerSlots />
                <TimePickerFooter>
                  <TimePickerCancel>Cancel</TimePickerCancel>
                  <TimePickerApply>Apply</TimePickerApply>
                </TimePickerFooter>
              </TimePickerPanel>
            </Hosts>
          </TimePicker>
        </form>
      )
    }
    const screen = await render(
      <StrictMode>
        <Schedule />
      </StrictMode>,
    )
    const submitted = () =>
      new FormData(screen.container.querySelector("form")!).get("time")
    await edit().click()
    if (when === "before editing") await resize(1100)
    await slot("10:00").click()
    expect(changed).not.toHaveBeenCalled()
    expect(closeRequest).not.toHaveBeenCalled()
    if (when === "after editing") await resize(1100)
    await expect.element(time()).toHaveValue("10:00")
    await expect.element(apply()).toBeVisible()
    expect(submitted()).toBe("09:00")
    expect(canceled).not.toHaveBeenCalled()
    refuse = true
    await userEvent.keyboard("{Escape}")
    await expect.element(time()).toHaveValue("10:00")
    refuse = false
    await cancel().click()
    await expect.element(time()).not.toBeInTheDocument()
    expect(canceled).toHaveBeenCalledTimes(1)
    await edit().click()
    await expect.element(time()).toHaveValue("09:00")
    if (when === "before editing") await resize(390)
    await slot("10:00").click()
    if (when === "after editing") await resize(390)
    expect(submitted()).toBe("10:00")
    expect(changed).toHaveBeenCalledTimes(1)
    expect(apply().query()).toBeNull()
    await dismissImmediateSession()
    await edit().click()
    await slot("11:00").click()
    await resize(1100)
    expect(submitted()).toBe("10:00")
    await apply().click()
    await expect.element(time()).not.toBeInTheDocument()
    expect(changed).toHaveBeenCalledTimes(2)
    expect(submitted()).toBe("11:00")
  },
)

it("retains the opening policy for a bound staged value through refusal and reopen", async () => {
  await page.viewport(390, 800)
  const changes = vi.fn()
  let refuse = false
  function Schedule() {
    const staged = useStagedValue({
      defaultValue: "09:00",
      onValueChange: changes,
    })
    const overlay = staged.bindOverlay(
      useAdaptiveOverlay<"popover">({
        nativeSurface: "popover",
        responsive: "md",
        commitMode: { drawer: "staged" },
        onOpenChange(next, details) {
          if (!next && refuse) details.cancel()
        },
      }),
    )
    const deferred = overlay.commitMode === "staged"
    return (
      <form>
        <input type="hidden" name="time" value={staged.committed} />
        <Hosts overlay={overlay}>
          <input
            aria-label="Meeting"
            value={staged.draft}
            onChange={(event) => {
              if (deferred) staged.setDraft(event.target.value)
              else staged.commit(event.target.value)
            }}
          />
          {deferred && (
            <>
              <button type="button" onClick={overlay.close}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  staged.commit()
                  overlay.close()
                }}
              >
                Apply
              </button>
            </>
          )}
        </Hosts>
      </form>
    )
  }
  const screen = await render(
    <StrictMode>
      <Schedule />
    </StrictMode>,
  )
  const submitted = () =>
    new FormData(screen.container.querySelector("form")!).get("time")
  await edit().click()
  await resize(1100)
  await time().fill("10:00")
  expect(submitted()).toBe("09:00")
  refuse = true
  await cancel().click()
  await expect.element(time()).toHaveValue("10:00")
  refuse = false
  await cancel().click()
  await expect.element(time()).not.toBeInTheDocument()
  expect(changes).not.toHaveBeenCalled()
  await edit().click()
  await expect.element(time()).toHaveValue("09:00")
  await resize(390)
  await time().fill("10:00")
  expect(submitted()).toBe("10:00")
  expect(apply().query()).toBeNull()
  await dismissImmediateSession()
  await edit().click()
  await time().fill("11:00")
  await resize(1100)
  await expect.element(time()).toHaveValue("11:00")
  expect(submitted()).toBe("10:00")
  await apply().click()
  await expect.element(time()).not.toBeInTheDocument()
  expect(changes).toHaveBeenCalledTimes(2)
  expect(submitted()).toBe("11:00")
})

it("flushes raw text on Apply, leaves invalid edits actionable and resets only the owning form", async () => {
  await page.viewport(390, 800)
  const changed = vi.fn()
  function Schedule() {
    const overlay = useAdaptiveOverlay({ nativeSurface: "popover" })
    return (
      <>
        <form id="schedule" />
        <form id="other">
          <TimePicker
            form="schedule"
            name="time"
            required
            defaultValue="09:00"
            hourCycle={24}
            minuteStep={15}
            commitMode="staged"
            open={overlay.open}
            onOpenChange={(next) => {
              if (!next) overlay.close()
            }}
            onValueChange={changed}
          >
            <Hosts overlay={overlay}>
              <TimePickerPanel>
                <TimePickerInput
                  aria-label="Meeting"
                  data-adaptive-focus="meeting"
                />
                <TimePickerFooter>
                  <TimePickerApply>Apply</TimePickerApply>
                </TimePickerFooter>
              </TimePickerPanel>
            </Hosts>
          </TimePicker>
        </form>
      </>
    )
  }
  await render(
    <StrictMode>
      <Schedule />
    </StrictMode>,
  )
  const form = document.querySelector<HTMLFormElement>("#schedule")!
  const other = document.querySelector<HTMLFormElement>("#other")!
  const submitted = () => new FormData(form).get("time")
  await edit().click()
  await time().fill("25:61")
  await resize(1100)
  await expect.element(time(), { timeout: 1000 }).toHaveValue("25:61")
  await expect.element(time()).toHaveFocus()
  await apply().click()
  await expect.element(time()).toHaveAttribute("aria-invalid", "true")
  await resize(390)
  await expect
    .element(time(), { timeout: 1000 })
    .toHaveAttribute("aria-invalid", "true")
  expect((time().element() as HTMLInputElement).validity.customError).toBe(true)
  expect(changed).not.toHaveBeenCalled()
  expect(submitted()).toBe("09:00")
  await time().fill("10:00")
  await resize(1100)
  await expect.element(time()).toHaveValue("10:00")
  await expect.element(time()).not.toHaveAttribute("aria-invalid")
  expect(submitted()).toBe("09:00")
  await apply().click()
  await expect.element(time()).not.toBeInTheDocument()
  expect(changed).toHaveBeenCalledTimes(1)
  expect(submitted()).toBe("10:00")
  expect(new FormData(other).has("time")).toBe(false)
  other.reset()
  expect(submitted()).toBe("10:00")
  form.reset()
  await expect.poll(submitted).toBe("09:00")
  await edit().click()
  await expect.element(time()).toHaveValue("09:00")
})

it.each(["range", "date"] as const)(
  "keeps a partial %s outside native form submission until completed",
  async (kind) => {
    await page.viewport(390, 800)
    const changed = vi.fn()
    const sent = vi.fn()
    function Schedule() {
      const overlay = useAdaptiveOverlay({ nativeSurface: "popover" })
      const common = {
        open: overlay.open,
        required: true,
        hourCycle: 24 as const,
        minuteStep: 30,
        closeOnSelect: false,
        onValueChange: changed,
      }
      const hosts = (
        <Hosts overlay={overlay}>
          {kind === "range" ? (
            <TimeRangePickerPanel>
              <TimeRangePickerSlots />
            </TimeRangePickerPanel>
          ) : (
            <DateTimePickerPanel>
              <DateTimePickerCalendar />
              <DateTimePickerTimeSlots />
            </DateTimePickerPanel>
          )}
          <button form="schedule" type="submit">
            Submit
          </button>
        </Hosts>
      )
      return (
        <form
          id="schedule"
          onSubmit={(event) => {
            event.preventDefault()
            sent(Object.fromEntries(new FormData(event.currentTarget)))
          }}
        >
          {kind === "range" ? (
            <TimeRangePicker
              {...common}
              startName="start"
              endName="end"
              min="09:00"
              max="11:00"
            >
              {hosts}
            </TimeRangePicker>
          ) : (
            <DateTimePicker
              {...common}
              name="at"
              defaultMonth={new Date("2026-06-01T12:00:00Z")}
              timeZone="UTC"
              minTime="09:00"
              maxTime="11:00"
            >
              {hosts}
            </DateTimePicker>
          )}
        </form>
      )
    }
    await render(
      <StrictMode>
        <Schedule />
      </StrictMode>,
    )
    const form = document.querySelector<HTMLFormElement>("#schedule")!
    const initial = Object.fromEntries(new FormData(form))
    await edit().click()
    if (kind === "range") await slot("09:00").click()
    else {
      const day = Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          '[data-slot="calendar"] td:not([data-outside="true"]) button[data-day]',
        ),
      ).find((el) => el.textContent?.trim() === "15")!
      await userEvent.click(day)
    }
    await resize(1100)
    expect(form.checkValidity()).toBe(false)
    expect(Object.fromEntries(new FormData(form))).toEqual(initial)
    expect(changed).not.toHaveBeenCalled()
    form.requestSubmit()
    expect(sent).not.toHaveBeenCalled()
    await slot("10:00").click()
    expect(changed).toHaveBeenCalledTimes(1)
    expect(form.checkValidity()).toBe(true)
    await page.getByRole("button", { name: "Submit" }).click()
    expect(sent.mock.calls).toEqual([
      [
        kind === "range"
          ? { start: "09:00", end: "10:00" }
          : { at: "2026-06-15T10:00:00.000Z" },
      ],
    ])
    form.reset()
    await expect
      .poll(() => Object.fromEntries(new FormData(form)))
      .toEqual(initial)
    expect(form.checkValidity()).toBe(false)
  },
)

it.each(["July", "June"])(
  "restores July 1 in the %s grid through both Surface Swaps",
  async (grid) => {
    await page.viewport(1140, 800)
    const month = new Date("2026-06-01T12:00:00Z")
    function Schedule() {
      const overlay = useAdaptiveOverlay({ nativeSurface: "popover" })
      return (
        <DateTimePicker
          open={overlay.open}
          closeOnSelect={false}
          defaultMonth={month}
          timeZone="UTC"
        >
          <Hosts overlay={overlay}>
            <DateTimePickerPanel>
              <DateTimePickerCalendar numberOfMonths={2} month={month} />
            </DateTimePickerPanel>
          </Hosts>
        </DateTimePicker>
      )
    }
    await render(<Schedule />)
    await edit().click()
    const first = (name: string) =>
      page
        .getByRole("grid", { name: `${name} 2026` })
        .getByRole("button", { name: /July 1, 2026/ })
    await expect.element(first("June")).toBeInTheDocument()
    await expect.element(first("July")).toBeInTheDocument()
    const day = first(grid)
    day.element().focus()
    await expect.element(day).toHaveFocus()
    await resize(710)
    await expect.element(day).toHaveFocus()
    await resize(1140)
    await expect.element(day).toHaveFocus()
  },
)
