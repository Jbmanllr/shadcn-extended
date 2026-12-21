// #fold
"use client"

import { useState, type ComponentProps } from "react"
import { Root } from "react-day-picker"
import { Button } from "@/components/ui/button"
import { Calendar, CalendarDayButton } from "@/components/ui/calendar"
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
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  PopoverTitle,
} from "@/components/ui/popover"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"
// #endfold

// #fold Show calendar helpers
export function calendarProps(inPanel: boolean) {
  return {
    "data-slot": "calendar",
    components: { Root, DayButton: FocusableDay },
    className: inPanel
      ? [
          "mx-auto w-full max-w-md min-w-0 bg-transparent px-0 [--cell-size:2.75rem]",
          "[&_[data-day]]:aspect-auto [&_[data-day]]:h-(--cell-size) [&_[data-day]]:min-w-0",
          "[&_.rdp-week]:mt-1 [@media(max-height:38rem)]:py-1",
          "[@media(max-height:38rem)]:[&_.rdp-month]:gap-1 [@media(max-height:38rem)]:[&_.rdp-week]:mt-0.5",
        ].join(" ")
      : "mx-auto w-fit bg-transparent",
  }
}

function focusDay(button: HTMLButtonElement | null) {
  button?.focus()
}

// The stock day button forwards props but leaves its own focus ref unattached.
function FocusableDay(props: ComponentProps<typeof CalendarDayButton>) {
  const dayProps = {
    ...props,
    ref: props.modifiers.focused ? focusDay : undefined,
  }
  return (
    <CalendarDayButton
      {...dayProps}
      data-adaptive-focus={`day-${props.day.isoDate}`}
    />
  )
}
// #endfold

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
  const calendar = (
    <Calendar
      {...calendarProps(overlay.surface === "drawer")}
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
  )
  const actions = (
    <>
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
    </>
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
          <DrawerKeyboardShell
            {...overlay.content}
            edge="bottom"
            className="max-h-[calc(100dvh-1rem)]"
          >
            <DrawerHeader>
              <DrawerTitle>Choose date</DrawerTitle>
            </DrawerHeader>
            <DrawerKeyboardShellBody
              data-adaptive-scroll="calendar"
              className="p-2"
            >
              {calendar}
            </DrawerKeyboardShellBody>
            {staged && (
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
            className="max-h-[var(--available-height)] w-fit p-0"
          >
            <PopoverHeader className="px-4 pt-4">
              <PopoverTitle>Choose date</PopoverTitle>
            </PopoverHeader>
            <div className="overflow-auto px-2" data-adaptive-scroll="calendar">
              {calendar}
            </div>
            {staged && (
              <div className="flex shrink-0 flex-wrap justify-end gap-2 px-4 pb-4">
                {actions}
              </div>
            )}
          </PopoverContent>
        </Popover>
      )}
    </form>
  )
}
