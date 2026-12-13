"use client"

import { useId, useRef, useState } from "react"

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
  TimePicker,
  TimePickerPanel,
  TimePickerValue,
  TimePickerFooter,
  TimePickerApply,
  TimePickerCancel,
  TimePickerInput,
  TimePickerSlots,
} from "@/components/ui/shadcn-extended/time-picker"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

const min = "09:00"
const max = "11:00"

export function ChooseTime({ label = "Choose time" }: { label?: string }) {
  const id = useId()
  const errorId = id + "-error"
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
    <TimePickerPanel>
      <Field>
        <FieldLabel className="sr-only" id={id + "-label"} htmlFor={id}>
          Meeting time
        </FieldLabel>
        <TimePickerInput
          id={id}
          ref={input}
          data-adaptive-focus="time"
          aria-labelledby={id + "-label"}
          aria-errormessage={errorId}
          containerClassName="peer"
        />
        <FieldError id={errorId} className="hidden peer-data-invalid:block">
          {message}. Choose a time from {min} to {max}.
        </FieldError>
      </Field>
      <TimePickerSlots />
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
              <TimePickerFooter>{actions}</TimePickerFooter>
            </PopoverContent>
          </Popover>
        )}
      </TimePicker>
    </form>
  )
}
