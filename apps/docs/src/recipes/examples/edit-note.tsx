// #fold
"use client"

import { useId } from "react"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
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
import { Field, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import {
  Popover,
  PopoverHeader,
  PopoverTrigger,
  PopoverTitle,
  PopoverContent,
} from "@/components/ui/popover"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"
// #endfold

export function EditNote({
  defaultValue = "Meet at noon",
}: {
  defaultValue?: string
}) {
  const id = useId()
  const formId = useId()
  const value = useStagedValue({ defaultValue })
  const overlay = value.bindOverlay(
    useAdaptiveOverlay({ nativeSurface: "popover" }),
  )
  const trigger = (
    <Button type="button" className="min-h-11">
      Edit note
    </Button>
  )
  const form = (
    <form
      id={formId}
      className="mx-auto w-full max-w-sm"
      onSubmit={(event) => {
        event.preventDefault()
        value.commit()
        overlay.close()
      }}
    >
      <Field>
        <FieldLabel htmlFor={id}>Note</FieldLabel>
        <Textarea
          rows={3}
          className="md:text-base"
          id={id}
          required
          value={value.draft}
          onChange={(event) => value.setDraft(event.target.value)}
        />
      </Field>
    </form>
  )
  const actions = (
    <>
      <Button
        data-adaptive-focus="cancel"
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={() => overlay.close()}
      >
        Cancel
      </Button>
      <Button
        form={formId}
        data-adaptive-focus="apply"
        type="submit"
        className="min-h-11"
      >
        Apply
      </Button>
    </>
  )
  return (
    <form className="flex flex-wrap items-center justify-between gap-4">
      <input type="hidden" name="note" value={value.committed} />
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
            <DrawerKeyboardShell
              {...overlay.content}
              edge="bottom"
              className="max-h-[calc(100dvh-1rem)]"
            >
              <DrawerHeader>
                <DrawerTitle>Edit note</DrawerTitle>
              </DrawerHeader>
              <DrawerKeyboardShellBody data-adaptive-scroll="note">
                {form}
              </DrawerKeyboardShellBody>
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
                <PopoverTitle>Edit note</PopoverTitle>
              </PopoverHeader>
              <div data-adaptive-scroll="note" className="overflow-y-auto p-4">
                {form}
              </div>
              <div className="flex shrink-0 flex-wrap justify-end gap-2 px-4 pb-4">
                {actions}
              </div>
            </PopoverContent>
          </Popover>
        }
      />
    </form>
  )
}
