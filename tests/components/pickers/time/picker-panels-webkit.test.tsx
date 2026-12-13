import { expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerFooter,
  DateTimePickerNow,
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
  TimePickerColumns,
  TimePickerInput,
  TimePickerList,
  TimePickerPanel,
  TimePickerSlots,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerFooter,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
} from "@/components/ui/shadcn-extended/time-range-picker"

it("keeps the standalone frame and the intrinsic Popover's compact density", async () => {
  const picker = (
    <TimePicker min="09:00" max="11:00" hourCycle={24} minuteStep={30}>
      <TimePickerPanel aria-label="Panel">
        <TimePickerSlots aria-label="Times" />
      </TimePickerPanel>
    </TimePicker>
  )
  const view = await render(picker)
  const panel = page.getByRole("group", { name: "Panel" })
  expect(getComputedStyle(panel.element()).borderWidth).toBe("1px")
  expect(getComputedStyle(panel.element()).borderRadius).not.toBe("0px")
  const compactHeight = page
    .getByRole("button")
    .elements()[0]
    .getBoundingClientRect().height

  await view.rerender(
    <Popover defaultOpen>
      <PopoverTrigger>Set time</PopoverTrigger>
      <PopoverContent className="w-fit">{picker}</PopoverContent>
    </Popover>,
  )
  await expect.element(panel).toBeVisible()
  expect(getComputedStyle(panel.element()).borderWidth).toBe("0px")
  const grid = page.getByRole("group", { name: "Times" }).element()
  const slots = grid.querySelectorAll("button")
  expect(grid.clientWidth).toBeGreaterThan(0)
  expect(grid.scrollWidth).toBeLessThanOrEqual(grid.clientWidth)
  expect(slots[0].offsetHeight).toBe(compactHeight)
  expect(slots[2].offsetTop).toBe(slots[0].offsetTop)
})

it("keeps list options tall enough for touch in a Sheet", async () => {
  await render(
    <Sheet defaultOpen>
      <SheetContent>
        <SheetTitle>Time</SheetTitle>
        <TimePicker min="09:00" max="11:00" hourCycle={24} minuteStep={30}>
          <TimePickerPanel>
            <TimePickerList aria-label="Times" />
          </TimePickerPanel>
        </TimePicker>
      </SheetContent>
    </Sheet>,
  )
  const [option] = page.getByRole("option").elements()
  expect(option.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
})

it("lets consumers override the Sheet frame and slot layout", async () => {
  await render(
    <Sheet defaultOpen>
      <SheetContent>
        <SheetTitle>Time</SheetTitle>
        <TimePicker min="09:00" max="11:00" hourCycle={24} minuteStep={30}>
          <TimePickerPanel
            aria-label="Custom panel"
            className="rounded-md border-2"
          >
            <TimePickerSlots aria-label="Times" className="grid-cols-2 px-4" />
          </TimePickerPanel>
        </TimePicker>
      </SheetContent>
    </Sheet>,
  )
  const panel = page.getByRole("group", { name: "Custom panel" }).element()
  const grid = page.getByRole("group", { name: "Times" }).element()
  const slots = grid.querySelectorAll("button")
  expect(getComputedStyle(panel).borderWidth).toBe("2px")
  expect(getComputedStyle(panel).borderRadius).not.toBe("0px")
  expect(getComputedStyle(grid).paddingInlineStart).toBe("16px")
  expect(slots[1].offsetTop).toBe(slots[0].offsetTop)
  expect(slots[2].offsetTop).toBeGreaterThan(slots[0].offsetTop)
})

it("fills the Drawer with independently scrollable opening-time columns", async () => {
  await render(
    <Drawer defaultOpen>
      <DrawerContent>
        <DrawerTitle>Opening time</DrawerTitle>
        <div style={{ width: 375 }}>
          <TimePicker defaultValue="09:00" hourCycle={24}>
            <TimePickerPanel className="min-h-0 overflow-hidden px-4 pt-3">
              <TimePickerInput aria-label="Opening time" />
              <TimePickerColumns />
            </TimePickerPanel>
          </TimePicker>
        </div>
      </DrawerContent>
    </Drawer>,
  )

  const input = page.getByRole("textbox").element()
  expect(input.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
  const columns = page.getByRole("listbox").elements()
  expect(columns).toHaveLength(2)
  for (const column of columns) {
    const option = column.querySelector('[aria-selected="true"]')
    expect(option?.getBoundingClientRect().height).toBe(44)
    expect(option?.getBoundingClientRect().width).toBeGreaterThanOrEqual(155)
    expect(column.scrollHeight).toBeGreaterThan(column.clientHeight)
    expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth)
  }
})

function SchedulePicker() {
  return (
    <DateTimePicker
      defaultValue={new Date("2026-06-15T10:00:00Z")}
      timeZone="UTC"
      minTime="09:00"
      maxTime="12:30"
      hourCycle={24}
      minuteStep={30}
    >
      <DateTimePickerPanel aria-label="Schedule">
        <DateTimePickerCalendar />
        <DateTimePickerTimeSlots aria-label="Available times" />
        <DateTimePickerFooter visibility="always">
          <DateTimePickerNow />
        </DateTimePickerFooter>
      </DateTimePickerPanel>
    </DateTimePicker>
  )
}

it("wraps a compact standalone schedule when the calendar and slots no longer fit side by side", async () => {
  const view = await render(
    <div style={{ width: 510 }}>
      <SchedulePicker />
    </div>,
  )
  const panel = page.getByRole("group", { name: "Schedule" }).element()
  const calendar = page.getByRole("grid").element()
  const times = page.getByRole("group", { name: "Available times" }).element()
  const slots = times.querySelectorAll("button")
  expect(getComputedStyle(panel).borderWidth).toBe("1px")
  expect(times.getBoundingClientRect().left).toBeGreaterThan(
    calendar.getBoundingClientRect().right,
  )
  expect(slots[1].offsetTop).toBe(slots[0].offsetTop)
  expect(slots[2].offsetTop).toBeGreaterThan(slots[0].offsetTop)
  await view.rerender(
    <div style={{ width: 286 }}>
      <SchedulePicker />
    </div>,
  )
  expect(times.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    calendar.getBoundingClientRect().bottom,
  )
  expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
})

it("reflows the calendar and times inside one Drawer without losing the focused slot", async () => {
  function schedule(width: number) {
    return (
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>Schedule</DrawerTitle>
          <div style={{ width }} className="min-h-0 overflow-auto">
            <SchedulePicker />
          </div>
        </DrawerContent>
      </Drawer>
    )
  }

  const view = await render(schedule(343))
  const calendar = page.getByRole("grid").element()
  const times = page.getByRole("group", { name: "Available times" }).element()
  const slots = times.querySelectorAll("button")
  const now = page.getByRole("button", { name: "Now" }).element()
  const day = calendar.querySelector("button")
  expect(calendar.clientWidth).toBe(343)
  expect(day?.offsetHeight).toBe(44)
  expect(slots[3].offsetTop).toBe(slots[0].offsetTop)
  expect(slots[4].offsetTop).toBeGreaterThan(slots[0].offsetTop)
  expect(now.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

  slots[7].focus()
  await view.rerender(schedule(288))
  expect(slots[3].offsetTop).toBeGreaterThan(slots[0].offsetTop)
  expect(calendar.clientWidth).toBe(288)
  await view.rerender(schedule(798))
  expect(slots[7]).toHaveFocus()
  expect(times.getBoundingClientRect().left).toBeGreaterThan(
    calendar.getBoundingClientRect().right,
  )
  expect(slots[2].offsetTop - slots[0].offsetTop).toBeLessThanOrEqual(
    slots[0].offsetHeight + 8,
  )
  expect(now.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    calendar.getBoundingClientRect().bottom,
  )
  await userEvent.keyboard("{ArrowUp}")
  expect(slots[5]).toHaveFocus()
})

it("fits range slots to the available Sheet width and keeps keyboard navigation aligned", async () => {
  function schedule(width: number) {
    return (
      <Sheet defaultOpen>
        <SheetContent>
          <SheetTitle>Schedule</SheetTitle>
          <div style={{ width }}>
            <TimeRangePicker
              defaultValue={{ from: "09:00", to: "10:30" }}
              commitMode="staged"
              min="09:00"
              max="14:30"
              hourCycle={24}
              minuteStep={30}
            >
              <TimeRangePickerPanel aria-label="Schedule panel">
                <TimeRangePickerSlots aria-label="Time range" />
                <TimeRangePickerFooter visibility="always" />
              </TimeRangePickerPanel>
            </TimeRangePicker>
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  const view = await render(schedule(351))
  const panel = page.getByRole("group", { name: "Schedule panel" }).element()
  const grid = page.getByRole("group", { name: "Time range" }).element()
  const slots = grid.querySelectorAll("button")
  expect(getComputedStyle(panel).borderWidth).toBe("0px")
  expect(getComputedStyle(panel).borderRadius).toBe("0px")
  expect(slots[0].offsetHeight).toBeGreaterThanOrEqual(44)
  expect(slots[0].getBoundingClientRect().left).toBeCloseTo(
    panel.getBoundingClientRect().left,
  )
  expect(slots[3].getBoundingClientRect().right).toBeCloseTo(
    panel.getBoundingClientRect().right,
  )
  expect(slots[4].offsetTop).toBeGreaterThan(slots[0].offsetTop)
  expect(
    page
      .getByRole("button", { name: "Apply" })
      .element()
      .getBoundingClientRect().height,
  ).toBeGreaterThanOrEqual(44)

  slots[0].focus()
  await view.rerender(schedule(343))
  await userEvent.keyboard("{ArrowDown}")
  expect(slots[3]).toHaveFocus()
  await view.rerender(schedule(207))
  await userEvent.keyboard("{ArrowDown}")
  expect(slots[5]).toHaveFocus()
  expect(grid.scrollWidth).toBeLessThanOrEqual(grid.clientWidth)
})
