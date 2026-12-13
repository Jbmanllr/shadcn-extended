"use client"

import { useId, useRef, useState } from "react"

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
  TimePicker,
  TimePickerPanel,
  TimePickerValue,
  TimePickerFooter,
  TimePickerApply,
  TimePickerCancel,
  TimePickerInput,
  TimePickerSlots,
} from "@/components/ui/time-picker"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

const min = "09:00"
const max = "11:00"

export function ChooseTime({ label = "Choose time" }: { label?: string }) {
  const errorId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState("")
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
    <TimePickerPanel className="flex min-h-0 flex-col overflow-hidden">
      <div data-adaptive-scroll="slots" className="min-h-0 overflow-auto p-3">
        <TimePickerInput
          ref={input}
          data-adaptive-focus="time"
          aria-label="Meeting time"
          aria-errormessage={errorId}
          containerClassName="peer"
        />
        <p
          id={errorId}
          role="alert"
          className="mt-2 hidden text-sm text-destructive peer-data-invalid:block"
        >
          {message}. Choose a time from {min} to {max}.
        </p>
        <TimePickerSlots />
      </div>
      <TimePickerFooter>
        <TimePickerCancel className="min-h-11">Cancel</TimePickerCancel>
        <TimePickerApply className="min-h-11">Apply</TimePickerApply>
      </TimePickerFooter>
    </TimePickerPanel>
  )

  return (
    <form className="flex flex-wrap items-center justify-between gap-4">
      <TimePicker
        name="time"
        defaultValue="09:00"
        min={min}
        max={max}
        required
        hourCycle={24}
        minuteStep={30}
        open={overlay.open}
        commitMode={overlay.commitMode}
        onOpenChange={overlay.setOpen}
        onInvalidInput={() => {
          if (input.current) setMessage(input.current.validationMessage)
        }}
        closeOnSelect={false}
      >
        <TimePickerValue placeholder="Choose a slot" />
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
      </TimePicker>
    </form>
  )
}
