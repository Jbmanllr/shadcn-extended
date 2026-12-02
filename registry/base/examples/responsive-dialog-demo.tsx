"use client"

import { useId, useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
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

const THREE_WAY_RESPONSIVE = {
  base: { surface: "drawer", edge: "bottom" },
  sm: { surface: "sheet", edge: "right" },
  lg: "dialog",
} as const

const DIALOG_DRAWER_PROPS = {
  showSwipeHandle: true,
} as const

export function ResponsiveDialogDemo() {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("Jean-Baptiste")
  const [email, setEmail] = useState("jb@example.com")
  const id = useId()

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setOpen(false)
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={setOpen}
      responsive={THREE_WAY_RESPONSIVE}
      drawerProps={DIALOG_DRAWER_PROPS}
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
          <form id="responsive-dialog-demo-form" onSubmit={handleSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={`${id}-name`}>Display name</FieldLabel>
                <Input
                  id={`${id}-name`}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${id}-email`}>Email address</FieldLabel>
                <Input
                  id={`${id}-email`}
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </Field>
            </FieldGroup>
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
