// #fold
"use client"

import { Time } from "@internationalized/date"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { DrawerKeyboardShell } from "@/components/ui/shadcn-extended/drawer-keyboard-shell"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerFooter,
  TimePickerField,
  TimePickerPanel,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
// #endfold

export function OpeningTime({
  defaultValue = new Time(9),
}: {
  defaultValue?: Time
}) {
  const overlay = useAdaptiveOverlay({ nativeSurface: "popover" })
  const trigger = (
    <Button type="button" className="min-h-11">
      Set opening time
    </Button>
  )
  const panel = (
    <TimePickerPanel className="min-h-0 overflow-hidden px-4 pt-3">
      <TimePickerField aria-label="Opening time" />
    </TimePickerPanel>
  )
  const actions = (
    <>
      <TimePickerCancel className="min-h-11">Cancel</TimePickerCancel>
      <TimePickerApply className="min-h-11">Apply</TimePickerApply>
    </>
  )
  return (
    <form className="flex flex-wrap items-center justify-between gap-4">
      <TimePicker
        name="opens"
        defaultValue={defaultValue}
        required
        hourCycle={24}
        validationFocusRef={overlay.triggerRef}
        open={overlay.open}
        onOpenChange={overlay.setOpen}
        commitMode="staged"
      >
        <output className="text-sm">
          <TimePickerValue />
        </output>
        <Adaptive
          overlay={overlay}
          base={
            <Drawer {...overlay.root} swipeDirection="down" showSwipeHandle>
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
                  <DrawerTitle>Set opening time</DrawerTitle>
                </DrawerHeader>
                {panel}
                <DrawerFooter className="flex-col-reverse">
                  {actions}
                </DrawerFooter>
              </DrawerKeyboardShell>
            </Drawer>
          }
          md={
            <Popover {...overlay.root}>
              <PopoverTrigger
                {...overlay.trigger}
                data-surface="popover"
                render={trigger}
              />
              <PopoverContent
                {...overlay.content}
                className="max-h-[var(--available-height)] w-80 gap-0 p-0"
              >
                <PopoverHeader className="px-4 pt-4">
                  <PopoverTitle>Set opening time</PopoverTitle>
                </PopoverHeader>
                {panel}
                <TimePickerFooter>{actions}</TimePickerFooter>
              </PopoverContent>
            </Popover>
          }
        />
      </TimePicker>
    </form>
  )
}
