import { parseZonedDateTime, Time } from "@internationalized/date"
import { expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerPanel,
  DateTimePickerTimeSlots,
} from "@/components/ui/shadcn-extended/date-time-picker"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import {
  TimePicker,
  TimePickerList,
  TimePickerPanel,
  TimePickerSlots,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
} from "@/components/ui/shadcn-extended/time-range-picker"

const hours = {
  minValue: new Time(9),
  maxValue: new Time(11),
  hourCycle: 24 as const,
  minuteStep: 30,
}

it("keeps a standalone frame and removes the second border in a Popover", async () => {
  const picker = (
    <TimePicker {...hours}>
      <TimePickerPanel aria-label="Panel">
        <TimePickerSlots aria-label="Times" />
      </TimePickerPanel>
    </TimePicker>
  )
  const view = await render(picker)
  const panel = page.getByRole("group", { name: "Panel" })
  expect(getComputedStyle(panel.element()).borderWidth).toBe("1px")
  await view.rerender(
    <Popover defaultOpen>
      <PopoverTrigger>Set time</PopoverTrigger>
      <PopoverContent>{picker}</PopoverContent>
    </Popover>,
  )
  await expect.element(panel).toBeVisible()
  expect(getComputedStyle(panel.element()).borderWidth).toBe("0px")
  const grid = page.getByRole("listbox", { name: "Times" }).element()
  expect(grid.clientWidth).toBeGreaterThan(0)
  expect(grid.scrollWidth).toBeLessThanOrEqual(grid.clientWidth)
})

it("keeps list options tall enough for touch and lets consumers override the Sheet grid", async () => {
  await render(
    <Sheet defaultOpen>
      <SheetContent>
        <SheetTitle>Time</SheetTitle>
        <TimePicker {...hours}>
          <TimePickerPanel
            aria-label="Custom panel"
            className="rounded-md border-2"
          >
            <TimePickerSlots aria-label="Times" className="grid-cols-2 px-4" />
            <TimePickerList aria-label="Departures" />
          </TimePickerPanel>
        </TimePicker>
      </SheetContent>
    </Sheet>,
  )
  const panel = page.getByRole("group", { name: "Custom panel" }).element()
  const grid = page.getByRole("listbox", { name: "Times" }).element()
  const slots = grid.querySelectorAll<HTMLElement>('[role="option"]')
  const [departure] = page
    .getByRole("listbox", { name: "Departures" })
    .getByRole("option")
    .elements()
  expect(departure.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
  expect(getComputedStyle(panel).borderWidth).toBe("2px")
  expect(getComputedStyle(panel).borderRadius).not.toBe("0px")
  expect(getComputedStyle(grid).paddingInlineStart).toBe("16px")
  expect(slots[1].offsetTop).toBe(slots[0].offsetTop)
  expect(slots[2].offsetTop).toBeGreaterThan(slots[0].offsetTop)
})

it("reflows a calendar and slots inside a Drawer without losing the focused time", async () => {
  function schedule(width: number) {
    return (
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>Schedule</DrawerTitle>
          <div style={{ width }} className="min-h-0 overflow-auto">
            <DateTimePicker
              defaultValue={parseZonedDateTime("2026-06-15T10:00[UTC]")}
              timeZone="UTC"
              minTime={new Time(9)}
              maxTime={new Time(12, 30)}
              hourCycle={24}
              minuteStep={30}
            >
              <DateTimePickerPanel
                aria-label="Schedule"
                className="grid grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] gap-3"
              >
                <DateTimePickerCalendar />
                <DateTimePickerTimeSlots aria-label="Available times" />
              </DateTimePickerPanel>
            </DateTimePicker>
          </div>
        </DrawerContent>
      </Drawer>
    )
  }
  const view = await render(schedule(288))
  const calendar = page.getByRole("grid").element()
  const times = page.getByRole("listbox", { name: "Available times" }).element()
  const slots = times.querySelectorAll<HTMLElement>('[role="option"]')
  expect(times.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    calendar.getBoundingClientRect().bottom,
  )
  slots[7].focus()
  await view.rerender(schedule(650))
  expect(slots[7]).toHaveFocus()
  expect(times.getBoundingClientRect().left).toBeGreaterThan(
    calendar.getBoundingClientRect().right,
  )
  await userEvent.keyboard("{ArrowUp}")
  expect(slots[7]).not.toHaveFocus()
  expect(times.contains(document.activeElement)).toBe(true)
})

it("keeps range navigation aligned with the next row after a Sheet width change", async () => {
  function schedule(width: number) {
    return (
      <Sheet defaultOpen>
        <SheetContent>
          <SheetTitle>Schedule</SheetTitle>
          <div style={{ width }}>
            <TimeRangePicker {...hours} maxValue={new Time(14, 30)}>
              <TimeRangePickerPanel aria-label="Schedule panel">
                <TimeRangePickerSlots bound="start" />
              </TimeRangePickerPanel>
            </TimeRangePicker>
          </div>
        </SheetContent>
      </Sheet>
    )
  }
  const view = await render(schedule(365))
  const grid = page.getByRole("listbox").element()
  const slots = [...grid.querySelectorAll<HTMLElement>('[role="option"]')]
  expect(slots[0].offsetHeight).toBeGreaterThanOrEqual(44)
  const nextRow = () =>
    slots.findIndex((slot) => slot.offsetTop > slots[0].offsetTop)
  const wideCount = nextRow()
  slots[0].focus()
  await view.rerender(schedule(207))
  expect(nextRow()).toBeLessThan(wideCount)
  await userEvent.keyboard("{ArrowDown}")
  expect(slots[nextRow()]).toHaveFocus()
  expect(grid.scrollWidth).toBeLessThanOrEqual(grid.clientWidth)
})
