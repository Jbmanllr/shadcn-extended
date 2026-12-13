"use client"

import { useId } from "react"

import { Adaptive } from "@/components/ui/adaptive"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Drawer, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { DrawerKeyboardShell } from "@/components/ui/drawer-keyboard-shell"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"

export function EditProfile({
  defaultName = "Ada Lovelace",
}: {
  defaultName?: string
}) {
  const id = useId()
  const profile = useStagedValue({
    defaultValue: { name: defaultName, email: "ada@example.org" },
  })
  const overlay = profile.bindOverlay(useAdaptiveOverlay())
  const trigger = <Button className="min-h-11">Edit profile</Button>
  const form = (
    <form
      data-adaptive-scroll="profile"
      className="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain p-4"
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
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          data-adaptive-focus="cancel"
          className="min-h-11"
          variant="outline"
          onClick={() => overlay.close()}
        >
          Cancel
        </Button>
        <Button type="submit" data-adaptive-focus="save" className="min-h-11">
          Save changes
        </Button>
      </div>
    </form>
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
            <DrawerKeyboardShell {...overlay.content} edge="bottom">
              <DrawerTitle className="px-4 pt-4">Edit profile</DrawerTitle>
              {form}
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
            <SheetContent {...overlay.content} side="right">
              <SheetTitle className="px-4 pt-4">Edit profile</SheetTitle>
              {form}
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
              className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)] gap-0 p-0"
            >
              <DialogTitle className="px-4 pt-4">Edit profile</DialogTitle>
              {form}
            </DialogContent>
          </Dialog>
        }
      />
    </div>
  )
}
