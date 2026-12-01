"use client"

import { useState, type FormEvent } from "react"
import { Field } from "@base-ui/react/field"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@/components/ui/responsive-dialog"

export function ResponsiveDialogDemo() {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("Jean-Baptiste")
  const [email, setEmail] = useState("jb@example.com")

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setOpen(false)
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={setOpen}
      responsive={{
        base: { surface: "drawer", edge: "bottom" },
        sm: { surface: "sheet", edge: "right" },
        lg: "dialog",
      }}
      drawerProps={{ showSwipeHandle: true }}
    >
      <ResponsiveDialogTrigger render={<Button variant="outline" />}>
        Edit Profile
      </ResponsiveDialogTrigger>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Edit profile</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            Changes adapt from a bottom Drawer on phones to a side Sheet on
            tablets and a centered Dialog on desktop.
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          <form
            id="responsive-dialog-demo-form"
            onSubmit={handleSubmit}
            className="flex flex-col gap-4"
          >
            <Field.Root className="flex flex-col gap-1.5">
              <Field.Label className="text-sm font-medium text-foreground">
                Display name
              </Field.Label>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field.Root>
            <Field.Root className="flex flex-col gap-1.5">
              <Field.Label className="text-sm font-medium text-foreground">
                Email address
              </Field.Label>
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field.Root>
          </form>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <ResponsiveDialogClose render={<Button variant="outline" />}>
            Cancel
          </ResponsiveDialogClose>
          <Button type="submit" form="responsive-dialog-demo-form">
            Save changes
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
