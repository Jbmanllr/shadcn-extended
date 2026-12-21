// #fold
"use client"

import { useId } from "react"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerClose,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DrawerKeyboardShell,
  DrawerKeyboardShellBody,
} from "@/components/ui/shadcn-extended/drawer-keyboard-shell"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"
// #endfold

export function EditProfile({
  defaultName = "Ada Lovelace",
}: {
  defaultName?: string
}) {
  const id = useId()
  const formId = useId()
  const profile = useStagedValue({
    defaultValue: { name: defaultName, email: "ada@example.org" },
  })
  const overlay = profile.bindOverlay(useAdaptiveOverlay())
  const trigger = <Button className="min-h-11">Edit profile</Button>
  const form = (
    <form
      id={formId}
      onSubmit={(event) => {
        event.preventDefault()
        profile.commit()
        overlay.close()
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={id + "-email"}>Email</FieldLabel>
          <Input
            id={id + "-email"}
            type="email"
            name="email"
            autoComplete="email"
            required
            value={profile.draft.email}
            onChange={(event) =>
              profile.setDraft({ ...profile.draft, email: event.target.value })
            }
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={id}>Display name</FieldLabel>
          <Input
            id={id}
            name="name"
            autoComplete="name"
            required
            pattern=".*\S.*"
            value={profile.draft.name}
            onChange={(event) =>
              profile.setDraft({ ...profile.draft, name: event.target.value })
            }
          />
        </Field>
      </FieldGroup>
    </form>
  )
  const save = (
    <Button
      form={formId}
      data-adaptive-focus="save"
      type="submit"
      className="min-h-11"
    >
      Save changes
    </Button>
  )
  const cancel = (
    <Button
      data-adaptive-focus="cancel"
      type="button"
      className="min-h-11"
      variant="outline"
    >
      Cancel
    </Button>
  )

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-4">
      <output className="grid gap-1 text-sm wrap-anywhere">
        <strong>{profile.committed.name}</strong>
        <span>{profile.committed.email}</span>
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
                <DrawerTitle>Edit profile</DrawerTitle>
              </DrawerHeader>
              <DrawerKeyboardShellBody
                data-adaptive-scroll="profile"
                className="scroll-py-4"
              >
                {form}
              </DrawerKeyboardShellBody>
              <DrawerFooter>
                {save}
                <DrawerClose render={cancel} />
              </DrawerFooter>
            </DrawerKeyboardShell>
          </Drawer>
        }
        sm={
          <Sheet {...overlay.root}>
            <SheetTrigger
              {...overlay.trigger}
              data-surface="sheet"
              data-edge="right"
              render={trigger}
            />
            <SheetContent {...overlay.content} side="right" className="gap-0">
              <SheetHeader>
                <SheetTitle>Edit profile</SheetTitle>
              </SheetHeader>
              <div
                data-adaptive-scroll="profile"
                className="scroll-py-4 overflow-y-auto overscroll-contain px-4 py-1"
              >
                {form}
              </div>
              <SheetFooter>
                {save}
                <SheetClose render={cancel} />
              </SheetFooter>
            </SheetContent>
          </Sheet>
        }
        lg={
          <Dialog {...overlay.root}>
            <DialogTrigger
              {...overlay.trigger}
              data-surface="dialog"
              render={trigger}
            />
            <DialogContent
              {...overlay.content}
              className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] [@media(max-height:24rem)]:gap-3"
            >
              <DialogHeader>
                <DialogTitle>Edit profile</DialogTitle>
              </DialogHeader>
              <div
                data-adaptive-scroll="profile"
                className="-m-1 scroll-py-4 overflow-y-auto overscroll-contain p-1"
              >
                {form}
              </div>
              <DialogFooter>
                <DialogClose render={cancel} />
                {save}
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />
    </div>
  )
}
