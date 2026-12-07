"use client"

import { useId, useState } from "react"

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
  const id = useId()

  return (
    <ResponsiveSheet>
      <ResponsiveSheetTrigger render={<Button variant="outline" />}>
        Edit Profile
      </ResponsiveSheetTrigger>
      <ResponsiveSheetContent>
        <ResponsiveSheetHeader>
          <ResponsiveSheetTitle>Edit Profile</ResponsiveSheetTitle>
          <ResponsiveSheetDescription>
            Renders as a bottom Drawer below md and a right Sheet at md and
            above.
          </ResponsiveSheetDescription>
        </ResponsiveSheetHeader>
        <ResponsiveSheetBody>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
              <Input
                id={`${id}-name`}
                name="name"
                autoComplete="name"
                spellCheck={false}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-username`}>Username</FieldLabel>
              <Input
                id={`${id}-username`}
                name="username"
                autoComplete="username"
                spellCheck={false}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </Field>
          </FieldGroup>
        </ResponsiveSheetBody>
        <ResponsiveSheetFooter>
          <ResponsiveSheetClose render={<Button />}>
            Save Changes
          </ResponsiveSheetClose>
          <ResponsiveSheetClose render={<Button variant="outline" />}>
            Cancel
          </ResponsiveSheetClose>
        </ResponsiveSheetFooter>
      </ResponsiveSheetContent>
    </ResponsiveSheet>
  )
}
