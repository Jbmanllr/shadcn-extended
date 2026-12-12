"use client"

import { useId } from "react"
import { Adaptive } from "@/components/ui/adaptive"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { DrawerKeyboardShell } from "@/components/ui/drawer-keyboard-shell"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverTrigger,
  PopoverTitle,
  PopoverContent,
} from "@/components/ui/popover"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"

export function OpeningTime({
  defaultValue = "09:00",
}: {
  defaultValue?: string
}) {
  const id = useId()
  const value = useStagedValue({ defaultValue })
  const overlay = value.bindOverlay(
    useAdaptiveOverlay({ nativeSurface: "popover" }),
  )
  const trigger = (
    <Button type="button" className="min-h-11">
      Set opening time
    </Button>
  )
  const panel = (
    <form
      className="flex min-h-0 flex-col gap-4 overflow-auto p-4"
      onSubmit={(event) => {
        event.preventDefault()
        value.commit()
        overlay.close()
      }}
    >
      <Field>
        <FieldLabel htmlFor={id}>Opening time</FieldLabel>
        <Input
          type="time"
          id={id}
          required
          value={value.draft}
          onChange={(event) => value.setDraft(event.target.value)}
        />
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => overlay.close()}
        >
          Cancel
        </Button>
        <Button type="submit" className="min-h-11">
          Apply
        </Button>
      </div>
    </form>
  )
  return (
    <form className="flex flex-wrap items-center justify-between gap-4">
      <input type="hidden" name="opens" value={value.committed} />
      <output className="text-sm wrap-anywhere">{value.committed}</output>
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
            <DrawerKeyboardShell {...overlay.content} edge="bottom">
              <DrawerTitle className="px-4 pt-4">Set opening time</DrawerTitle>
              {panel}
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
              <PopoverTitle className="px-4 pt-4">
                Set opening time
              </PopoverTitle>
              {panel}
            </PopoverContent>
          </Popover>
        }
      />
    </form>
  )
}
