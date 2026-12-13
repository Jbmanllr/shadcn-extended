"use client"

import { useCallback, useState } from "react"
import { Root, type DayButtonProps } from "react-day-picker"
import { Button } from "@/components/ui/button"
import { Calendar, CalendarDayButton } from "@/components/ui/calendar"
import { Drawer, DrawerTrigger, DrawerTitle } from "@/components/ui/drawer"
import { DrawerKeyboardShell } from "@/components/ui/drawer-keyboard-shell"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  PopoverTitle,
} from "@/components/ui/popover"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"

export function FocusableDay(props: DayButtonProps) {
  const ref = useCallback(
    (button: HTMLButtonElement | null) => {
      if (props.modifiers.focused) button?.focus()
    },
    [props.modifiers.focused],
  )
  const buttonProps = { ...props, ref }
  return (
    <CalendarDayButton
      {...buttonProps}
      data-adaptive-focus={`day-${props.day.isoDate}`}
    />
  )
}

export function ChooseDate({
  initialDate = new Date(2027, 5, 14),
}: {
  initialDate?: Date
}) {
  const day = useStagedValue({ defaultValue: initialDate })
  const [month, setMonth] = useState(initialDate)
  const overlay = day.bindOverlay(
    useAdaptiveOverlay({
      nativeSurface: "popover",
      responsive: { base: "drawer", md: "popover" },
      commitMode: { drawer: "staged", popover: "immediate" },
    }),
  )
  const staged = overlay.commitMode === "staged"
  const date = day.committed
  const value = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-")
  const trigger = (
    <Button className="min-h-11" type="button">
      Choose date
    </Button>
  )
  const panel = (
    <div className="flex min-h-0 flex-col items-center gap-2 overflow-hidden px-2 pb-3">
      <div className="min-h-0 overflow-auto" data-adaptive-scroll="calendar">
        <Calendar
          data-slot="calendar"
          components={{ Root, DayButton: FocusableDay }}
          mode="single"
          required
          month={month}
          onMonthChange={setMonth}
          selected={day.draft}
          onSelect={(next) => {
            if (staged) day.setDraft(next)
            else {
              day.commit(next)
              overlay.close()
            }
          }}
        />
      </div>
      {staged && (
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <Button
            className="min-h-11"
            type="button"
            variant="outline"
            onClick={() => overlay.close()}
          >
            Cancel
          </Button>
          <Button
            className="min-h-11"
            type="button"
            onClick={() => {
              day.commit()
              overlay.close()
            }}
          >
            Apply
          </Button>
        </div>
      )}
    </div>
  )
  return (
    <form className="flex flex-wrap items-center justify-between gap-4">
      <input type="hidden" name="date" value={value} />
      <output className="text-sm">{value}</output>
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
            <DrawerTitle className="px-4 pt-4">Choose date</DrawerTitle>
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
            className="max-h-[var(--available-height)] w-fit p-0"
          >
            <PopoverTitle className="px-4 pt-4">Choose date</PopoverTitle>
            {panel}
          </PopoverContent>
        </Popover>
      )}
    </form>
  )
}
