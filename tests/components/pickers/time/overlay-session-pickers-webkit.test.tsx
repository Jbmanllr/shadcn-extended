import { StrictMode, type ReactNode } from "react"
import { parseDate, Time } from "@internationalized/date"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  DateTimePicker,
  DateTimePickerPanel,
  DateTimePickerCalendar,
  DateTimePickerTimeSlots,
} from "@/components/ui/shadcn-extended/date-time-picker"
import {
  TimeRangePicker,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
} from "@/components/ui/shadcn-extended/time-range-picker"
import {
  Drawer,
  DrawerTrigger,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer"
import { DrawerKeyboardShell } from "@/components/ui/shadcn-extended/drawer-keyboard-shell"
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
  TimePickerField,
  TimePickerPanel,
  TimePickerSlots,
} from "@/components/ui/shadcn-extended/time-picker"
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
const slot = (name: string) => page.getByRole("option", { name, exact: true })
const hour = () => page.getByRole("spinbutton", { name: /hour.*Meeting/i })

async function dismissImmediateSession() {
  const panel = page.getByRole("dialog").element()
  const exposed: string[] = []
  const observer = new MutationObserver(() => {
    if (panel.textContent.includes("Apply")) exposed.push(panel.textContent)
  })
  observer.observe(panel, { childList: true, subtree: true })
  try {
    await userEvent.keyboard("{Escape}")
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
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
            defaultValue={new Time(9)}
            name="time"
            minValue={new Time(9)}
            maxValue={new Time(11)}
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
                <TimePickerField aria-label="Meeting" />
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
    await expect.element(hour()).toHaveAttribute("aria-valuenow", "10")
    await expect.element(apply()).toBeVisible()
    expect(submitted()).toBe("09:00:00")
    expect(canceled).not.toHaveBeenCalled()
    refuse = true
    await userEvent.keyboard("{Escape}")
    await expect.element(hour()).toHaveAttribute("aria-valuenow", "10")
    refuse = false
    await cancel().click()
    await expect.element(hour()).not.toBeInTheDocument()
    expect(canceled).toHaveBeenCalledTimes(1)
    await edit().click()
    await expect.element(hour()).toHaveAttribute("aria-valuenow", "9")
    if (when === "before editing") await resize(390)
    await slot("10:00").click()
    if (when === "after editing") await resize(390)
    expect(submitted()).toBe("10:00:00")
    expect(changed).toHaveBeenCalledTimes(1)
    expect(apply().query()).toBeNull()
    await dismissImmediateSession()
    await edit().click()
    await slot("11:00").click()
    await resize(1100)
    expect(submitted()).toBe("10:00:00")
    await apply().click()
    await expect.element(hour()).not.toBeInTheDocument()
    expect(changed).toHaveBeenCalledTimes(2)
    expect(submitted()).toBe("11:00:00")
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

it("reports an empty picker on its closed Drawer trigger and restores focus after dismissal", async () => {
  await page.viewport(390, 800)
  function Schedule() {
    const overlay = useAdaptiveOverlay({ nativeSurface: "popover" })
    return (
      <form aria-label="Schedule">
        <TimePicker
          name="time"
          required
          open={overlay.open}
          validationFocusRef={overlay.triggerRef}
        >
          <Hosts overlay={overlay}>
            <TimePickerPanel>
              <TimePickerField aria-label="Meeting" />
            </TimePickerPanel>
          </Hosts>
        </TimePicker>
      </form>
    )
  }
  await render(<Schedule />)
  const form = page.getByRole("form").element() as HTMLFormElement
  form.requestSubmit()
  await expect.element(edit()).toHaveFocus()
  await expect.element(page.getByRole("alert")).toBeVisible()
  await edit().click()
  await expect.element(hour()).toBeVisible()
  await userEvent.keyboard("{Escape}")
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
  await expect.element(edit()).toHaveFocus()
  form.reset()
  await expect.element(page.getByRole("alert")).not.toBeInTheDocument()
})

it("keeps unavailable segment edits actionable across swaps and resets only the owning form", async () => {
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
            defaultValue={new Time(9)}
            hourCycle={24}
            isTimeUnavailable={(time) => time.hour === 10}
            commitMode="staged"
            open={overlay.open}
            onOpenChange={(next) => {
              if (!next) overlay.close()
            }}
            onValueChange={changed}
          >
            <Hosts overlay={overlay}>
              <TimePickerPanel>
                <TimePickerField aria-label="Meeting" focusKey="meeting" />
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
  await hour().click()
  await userEvent.keyboard("{ArrowUp}")
  await resize(1100)
  await expect.element(hour()).toHaveAttribute("aria-valuenow", "10")
  await expect.element(hour()).toHaveFocus()
  await expect.element(apply()).toBeDisabled()
  await resize(390)
  await expect.element(page.getByRole("alert")).toBeVisible()
  expect(changed).not.toHaveBeenCalled()
  expect(submitted()).toBe("09:00:00")
  await hour().click()
  await userEvent.keyboard("{ArrowUp}")
  await resize(1100)
  await expect.element(hour()).toHaveAttribute("aria-valuenow", "11")
  expect(submitted()).toBe("09:00:00")
  await apply().click()
  await expect.element(hour()).not.toBeInTheDocument()
  expect(changed).toHaveBeenCalledExactlyOnceWith(new Time(11))
  expect(submitted()).toBe("11:00:00")
  expect(new FormData(other).has("time")).toBe(false)
  other.reset()
  expect(submitted()).toBe("11:00:00")
  form.reset()
  await expect.poll(submitted).toBe("09:00:00")
  await edit().click()
  await expect.element(hour()).toHaveAttribute("aria-valuenow", "9")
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
              <TimeRangePickerSlots bound="start" items={[new Time(9)]} />
              <TimeRangePickerSlots bound="end" items={[new Time(10)]} />
            </TimeRangePickerPanel>
          ) : (
            <DateTimePickerPanel>
              <DateTimePickerCalendar
                defaultFocusedValue={parseDate("2026-06-15")}
              />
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
              minValue={new Time(9)}
              maxValue={new Time(11)}
            >
              {hosts}
            </TimeRangePicker>
          ) : (
            <DateTimePicker
              {...common}
              name="at"
              locale="en-US"
              timeZone="UTC"
              minTime={new Time(9)}
              maxTime={new Time(11)}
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
      await page.getByRole("button", { name: /June 15/ }).click()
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
          ? { start: "09:00:00", end: "10:00:00" }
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

it("restores the focused calendar day across both surface swaps", async () => {
  await page.viewport(1140, 800)
  function Schedule() {
    const overlay = useAdaptiveOverlay({ nativeSurface: "popover" })
    return (
      <DateTimePicker
        open={overlay.open}
        closeOnSelect={false}
        locale="en-US"
        timeZone="UTC"
      >
        <Hosts overlay={overlay}>
          <DateTimePickerPanel>
            <DateTimePickerCalendar
              defaultFocusedValue={parseDate("2026-07-14")}
            />
          </DateTimePickerPanel>
        </Hosts>
      </DateTimePicker>
    )
  }
  await render(<Schedule />)
  await edit().click()
  const day = page.getByRole("button", { name: /July 14/ })
  day.element().focus()
  await expect.element(day).toHaveFocus()
  await resize(710)
  await expect.element(day).toHaveFocus()
  await resize(1140)
  await expect.element(day).toHaveFocus()
})

it("restores a selected slot and a subsequently focused slot across both swaps", async () => {
  await page.viewport(390, 800)
  function Schedule() {
    const overlay = useAdaptiveOverlay({ nativeSurface: "popover" })
    return (
      <TimePicker
        open={overlay.open}
        closeOnSelect={false}
        defaultValue={new Time(9)}
        minValue={new Time(9)}
        maxValue={new Time(11)}
        minuteStep={30}
        hourCycle={24}
        commitMode="staged"
      >
        <Hosts overlay={overlay}>
          <TimePickerPanel>
            <TimePickerField aria-label="Meeting" />
            <TimePickerSlots className="grid-cols-3" />
          </TimePickerPanel>
        </Hosts>
      </TimePicker>
    )
  }
  await render(<Schedule />)
  await edit().click()
  slot("09:30").element().focus()
  await userEvent.keyboard("{Enter}")
  await expect.element(slot("09:30")).toHaveFocus()
  await resize(1100)
  await expect.element(slot("09:30"), { timeout: 1000 }).toHaveFocus()
  await userEvent.keyboard("{ArrowRight}")
  await expect.element(slot("10:00"), { timeout: 1000 }).toHaveFocus()
  await resize(390)
  await expect.element(slot("10:00"), { timeout: 1000 }).toHaveFocus()
  await userEvent.keyboard("{ArrowLeft}")
  await expect.element(slot("09:30"), { timeout: 1000 }).toHaveFocus()
})
