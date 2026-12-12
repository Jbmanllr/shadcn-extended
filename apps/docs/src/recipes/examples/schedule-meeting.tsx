"use client"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { DrawerKeyboardShell } from "@/components/ui/drawer-keyboard-shell"
import {
  Popover,
  PopoverTrigger,
  PopoverTitle,
  PopoverContent,
} from "@/components/ui/popover"
import {
  DateTimePicker,
  DateTimePickerPanel,
  DateTimePickerValue,
  DateTimePickerFooter,
  DateTimePickerApply,
  DateTimePickerCancel,
  DateTimePickerCalendar,
  DateTimePickerTimeSlots,
} from "@/components/ui/date-time-picker"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

export function ScheduleMeeting({
  label = "Schedule meeting",
}: {
  label?: string
}) {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "popover",
    responsive: { base: "drawer", md: "popover" },
    commitMode: { drawer: "staged", popover: "immediate" },
  })
  const trigger = (
    <Button className="min-h-11" type="button">
      {label}
    </Button>
  )
  const panel = (
    <DateTimePickerPanel className="flex min-h-0 flex-col overflow-hidden">
      <div data-adaptive-scroll="slots" className="min-h-0 overflow-auto p-3">
        <div className="flex flex-col items-center gap-3 md:flex-row">
          <DateTimePickerCalendar />
          <DateTimePickerTimeSlots />
        </div>
      </div>
      <DateTimePickerFooter>
        <DateTimePickerCancel className="min-h-11">Cancel</DateTimePickerCancel>
        <DateTimePickerApply className="min-h-11">Apply</DateTimePickerApply>
      </DateTimePickerFooter>
    </DateTimePickerPanel>
  )

  return (
    <form className="flex flex-wrap items-center justify-between gap-4">
      <DateTimePicker
        name="at"
        defaultMonth={new Date("2027-06-01T12:00:00Z")}
        timeZone="UTC"
        minTime="09:00"
        maxTime="11:00"
        required
        hourCycle={24}
        minuteStep={30}
        open={overlay.open}
        commitMode={overlay.commitMode}
        onOpenChange={overlay.setOpen}
        closeOnSelect={false}
      >
        <DateTimePickerValue placeholder="Choose a slot" />
        {overlay.surface === "drawer" ? (
          <Drawer
            {...overlay.root}
            swipeDirection={overlay.drawerSwipeDirection}
            showSwipeHandle
          >
            <DrawerTrigger
              {...overlay.trigger}
              data-surface="drawer"
              data-edge="bottom"
              render={trigger}
            />
            <DrawerKeyboardShell {...overlay.content} edge="bottom">
              <DrawerTitle className="px-4 pt-3">{label}</DrawerTitle>
              {panel}
            </DrawerKeyboardShell>
          </Drawer>
        ) : (
          <Popover {...overlay.root}>
            <PopoverTrigger
              {...overlay.trigger}
              data-surface="popover"
              render={trigger}
            />
            <PopoverContent
              {...overlay.content}
              className="max-h-[var(--available-height)] w-fit max-w-[90vw] gap-0 p-0"
            >
              <PopoverTitle className="px-4 pt-3">{label}</PopoverTitle>
              {panel}
            </PopoverContent>
          </Popover>
        )}
      </DateTimePicker>
    </form>
  )
}
