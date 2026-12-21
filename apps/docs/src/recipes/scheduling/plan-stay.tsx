// #fold
"use client"
import { parseDate } from "@internationalized/date"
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
  DateRangePicker,
  DateRangePickerPanel,
  DateRangePickerValue,
  DateRangePickerFooter,
  DateRangePickerApply,
  DateRangePickerCancel,
  DateRangePickerCalendar,
  DateRangePickerField,
} from "@/components/ui/shadcn-extended/date-range-picker"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
// #endfold

export function PlanStay({ label = "Choose a stay" }: { label?: string }) {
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
    <DateRangePickerPanel>
      <span className="text-sm font-medium">Check-in</span>
      <DateRangePickerField bound="start" aria-label="Check-in" />
      <span className="text-sm font-medium">Check-out</span>
      <DateRangePickerField bound="end" aria-label="Check-out" />
      <DateRangePickerCalendar defaultFocusedValue={parseDate("2027-06-01")} />
    </DateRangePickerPanel>
  )
  const actions = (
    <>
      <DateRangePickerCancel className="min-h-11">Cancel</DateRangePickerCancel>
      <DateRangePickerApply className="min-h-11">Apply</DateRangePickerApply>
    </>
  )

  return (
    <form className="flex flex-wrap items-center justify-between gap-4">
      <DateRangePicker
        startName="checkIn"
        endName="checkOut"
        required
        validationFocusRef={overlay.triggerRef}
        open={overlay.open}
        commitMode={overlay.commitMode}
        onOpenChange={overlay.setOpen}
        closeOnSelect={false}
      >
        <DateRangePickerValue placeholder="Choose a stay" />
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
              <DrawerKeyboardShellBody data-adaptive-scroll="calendar">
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
                data-adaptive-scroll="calendar"
                className="min-h-0 overflow-auto p-3"
              >
                {panel}
              </div>
              <DateRangePickerFooter>{actions}</DateRangePickerFooter>
            </PopoverContent>
          </Popover>
        )}
      </DateRangePicker>
    </form>
  )
}
