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
  DatePicker,
  DatePickerPanel,
  DatePickerValue,
  DatePickerFooter,
  DatePickerApply,
  DatePickerCancel,
  DatePickerCalendar,
  DatePickerField,
} from "@/components/ui/shadcn-extended/date-picker"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
// #endfold

export function PickDate({ label = "Pick a date" }: { label?: string }) {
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
    <DatePickerPanel>
      <DatePickerField aria-label="Date" />
      <DatePickerCalendar defaultFocusedValue={parseDate("2027-06-01")} />
    </DatePickerPanel>
  )
  const actions = (
    <>
      <DatePickerCancel className="min-h-11">Cancel</DatePickerCancel>
      <DatePickerApply className="min-h-11">Apply</DatePickerApply>
    </>
  )

  return (
    <form className="flex flex-wrap items-center justify-between gap-4">
      <DatePicker
        name="date"
        required
        validationFocusRef={overlay.triggerRef}
        open={overlay.open}
        commitMode={overlay.commitMode}
        onOpenChange={overlay.setOpen}
        closeOnSelect={false}
      >
        <DatePickerValue placeholder="Pick a date" />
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
              <DatePickerFooter>{actions}</DatePickerFooter>
            </PopoverContent>
          </Popover>
        )}
      </DatePicker>
    </form>
  )
}
