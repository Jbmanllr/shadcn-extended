// #fold
"use client"
import { parseDate, Time } from "@internationalized/date"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DrawerKeyboardShell,
  DrawerKeyboardShellBody,
} from "@/components/ui/shadcn-extended/drawer-keyboard-shell"
import {
  Popover,
  PopoverHeader,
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
  DateTimePickerTimeField,
  DateTimePickerTimeSlots,
} from "@/components/ui/shadcn-extended/date-time-picker"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
// #endfold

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
    <DateTimePickerPanel>
      <DateTimePickerCalendar defaultFocusedValue={parseDate("2027-06-01")} />
      <DateTimePickerTimeField aria-label="Meeting time" />
      <DateTimePickerTimeSlots aria-label="Available times" />
    </DateTimePickerPanel>
  )
  const actions = (
    <>
      <DateTimePickerCancel className="min-h-11">Cancel</DateTimePickerCancel>
      <DateTimePickerApply className="min-h-11">Apply</DateTimePickerApply>
    </>
  )

  return (
    <form className="flex flex-wrap items-center justify-between gap-4">
      <DateTimePicker
        name="at"
        timeZone="UTC"
        minTime={new Time(9)}
        maxTime={new Time(11)}
        required
        hourCycle={24}
        minuteStep={30}
        validationFocusRef={overlay.triggerRef}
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
            <DrawerKeyboardShell
              {...overlay.content}
              edge="bottom"
              className="max-h-[calc(100dvh-1rem)]"
            >
              <DrawerHeader>
                <DrawerTitle>{label}</DrawerTitle>
              </DrawerHeader>
              <DrawerKeyboardShellBody data-adaptive-scroll="slots">
                {panel}
              </DrawerKeyboardShellBody>
              {overlay.commitMode === "staged" && (
                <DrawerFooter className="flex-col-reverse">
                  {actions}
                </DrawerFooter>
              )}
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
              <PopoverHeader className="px-4 pt-3">
                <PopoverTitle>{label}</PopoverTitle>
              </PopoverHeader>
              <div
                data-adaptive-scroll="slots"
                className="min-h-0 overflow-auto p-3"
              >
                {panel}
              </div>
              <DateTimePickerFooter>{actions}</DateTimePickerFooter>
            </PopoverContent>
          </Popover>
        )}
      </DateTimePicker>
    </form>
  )
}
