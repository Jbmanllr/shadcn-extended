// #fold
"use client"
import { Time } from "@internationalized/date"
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
  TimeRangePicker,
  TimeRangePickerPanel,
  TimeRangePickerValue,
  TimeRangePickerFooter,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerSlots,
} from "@/components/ui/shadcn-extended/time-range-picker"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
// #endfold

export function ScheduleWindow({
  label = "Set availability",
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
    <TimeRangePickerPanel>
      <span className="text-sm font-medium">Start time</span>
      <TimeRangePickerSlots bound="start" aria-label="Start time" />
      <span className="text-sm font-medium">End time</span>
      <TimeRangePickerSlots bound="end" aria-label="End time" />
    </TimeRangePickerPanel>
  )
  const actions = (
    <>
      <TimeRangePickerCancel className="min-h-11">Cancel</TimeRangePickerCancel>
      <TimeRangePickerApply className="min-h-11">Apply</TimeRangePickerApply>
    </>
  )

  return (
    <form className="flex flex-wrap items-center justify-between gap-4">
      <TimeRangePicker
        startName="start"
        endName="end"
        minValue={new Time(9)}
        maxValue={new Time(11)}
        required
        hourCycle={24}
        minuteStep={30}
        validationFocusRef={overlay.triggerRef}
        open={overlay.open}
        commitMode={overlay.commitMode}
        onOpenChange={overlay.setOpen}
        closeOnSelect={false}
      >
        <TimeRangePickerValue placeholder="Choose a slot" />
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
              <TimeRangePickerFooter>{actions}</TimeRangePickerFooter>
            </PopoverContent>
          </Popover>
        )}
      </TimeRangePicker>
    </form>
  )
}
