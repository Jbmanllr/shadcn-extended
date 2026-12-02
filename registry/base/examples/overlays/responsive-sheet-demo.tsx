"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  ResponsiveSheet,
  ResponsiveSheetBody,
  ResponsiveSheetClose,
  ResponsiveSheetContent,
  ResponsiveSheetDescription,
  ResponsiveSheetFooter,
  ResponsiveSheetHeader,
  ResponsiveSheetTitle,
  ResponsiveSheetTrigger,
} from "@/components/ui/responsive-sheet"

export function ResponsiveSheetDemo() {
  const [name, setName] = useState("Alex Morgan")
  const [username, setUsername] = useState("@alexm")

  return (
    <ResponsiveSheet>
      <ResponsiveSheetTrigger render={<Button variant="outline" />}>
        Edit profile
      </ResponsiveSheetTrigger>
      <ResponsiveSheetContent>
        <ResponsiveSheetHeader>
          <ResponsiveSheetTitle>Edit profile</ResponsiveSheetTitle>
          <ResponsiveSheetDescription>
            Renders as a bottom Drawer below md and a right Sheet at md and
            above.
          </ResponsiveSheetDescription>
        </ResponsiveSheetHeader>
        <ResponsiveSheetBody>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="sheet-demo-name">Name</FieldLabel>
              <Input
                id="sheet-demo-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="sheet-demo-username">Username</FieldLabel>
              <Input
                id="sheet-demo-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </Field>
          </FieldGroup>
        </ResponsiveSheetBody>
        <ResponsiveSheetFooter>
          <ResponsiveSheetClose render={<Button />}>
            Save changes
          </ResponsiveSheetClose>
          <ResponsiveSheetClose render={<Button variant="outline" />}>
            Cancel
          </ResponsiveSheetClose>
        </ResponsiveSheetFooter>
      </ResponsiveSheetContent>
    </ResponsiveSheet>
  )
}
