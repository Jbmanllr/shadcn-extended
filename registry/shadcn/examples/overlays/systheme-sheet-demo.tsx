"use client"

import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  SysthemeSheet,
  SysthemeSheetBody,
  SysthemeSheetClose,
  SysthemeSheetContent,
  SysthemeSheetDescription,
  SysthemeSheetFooter,
  SysthemeSheetHeader,
  SysthemeSheetTitle,
  SysthemeSheetTrigger,
} from "@/components/ui/systheme-sheet"

export function SysthemeSheetDemo() {
  const [name, setName] = useState("Alex Morgan")
  const [username, setUsername] = useState("@alexm")
  const id = useId()

  return (
    <SysthemeSheet>
      <SysthemeSheetTrigger render={<Button variant="outline" />}>
        Edit Profile
      </SysthemeSheetTrigger>
      <SysthemeSheetContent>
        <SysthemeSheetHeader>
          <SysthemeSheetTitle>Edit Profile</SysthemeSheetTitle>
          <SysthemeSheetDescription>
            Renders as a bottom Drawer below md and a right Sheet at md and
            above.
          </SysthemeSheetDescription>
        </SysthemeSheetHeader>
        <SysthemeSheetBody>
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
        </SysthemeSheetBody>
        <SysthemeSheetFooter>
          <SysthemeSheetClose render={<Button />}>
            Save Changes
          </SysthemeSheetClose>
          <SysthemeSheetClose render={<Button variant="outline" />}>
            Cancel
          </SysthemeSheetClose>
        </SysthemeSheetFooter>
      </SysthemeSheetContent>
    </SysthemeSheet>
  )
}
