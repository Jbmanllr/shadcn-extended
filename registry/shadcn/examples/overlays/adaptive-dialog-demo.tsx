"use client"

import { useId, useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveDialog,
  AdaptiveDialogBody,
  AdaptiveDialogClose,
  AdaptiveDialogContent,
  AdaptiveDialogDescription,
  AdaptiveDialogFooter,
  AdaptiveDialogHeader,
  AdaptiveDialogTitle,
  AdaptiveDialogTrigger,
} from "@/components/ui/adaptive-dialog"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "dialog",
} as const

const DIALOG_DRAWER_PROPS = {
  showSwipeHandle: true,
} as const

interface DialogProfileValues {
  readonly name: string
  readonly email: string
}

const INITIAL_PROFILE: DialogProfileValues = {
  name: "Jean-Baptiste",
  email: "jb@example.com",
}

export function AdaptiveDialogDemo() {
  const [open, setOpen] = useState(false)
  const [committedProfile, setCommittedProfile] =
    useState<DialogProfileValues>(INITIAL_PROFILE)
  const [draftProfile, setDraftProfile] =
    useState<DialogProfileValues>(INITIAL_PROFILE)
  const id = useId()

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen || !open) {
      setDraftProfile(committedProfile)
    }
    setOpen(nextOpen)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setCommittedProfile(draftProfile)
    setOpen(false)
  }

  return (
    <AdaptiveDialog
      open={open}
      onOpenChange={handleOpenChange}
      responsive={THREE_WAY_RESPONSIVE}
      sheetSurface={sheetSurface}
      drawerProps={DIALOG_DRAWER_PROPS}
    >
      <AdaptiveDialogTrigger render={<Button variant="outline" />}>
        Edit Profile
      </AdaptiveDialogTrigger>
      <AdaptiveDialogContent>
        <AdaptiveDialogHeader>
          <AdaptiveDialogTitle>Edit Profile</AdaptiveDialogTitle>
          <AdaptiveDialogDescription>
            Changes adapt from a Drawer on phones to a Sheet on tablets and a
            centered Dialog on desktop.
          </AdaptiveDialogDescription>
        </AdaptiveDialogHeader>
        <AdaptiveDialogBody>
          <form id={`${id}-form`} onSubmit={handleSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={`${id}-name`}>Display name</FieldLabel>
                <Input
                  id={`${id}-name`}
                  name="name"
                  autoComplete="name"
                  spellCheck={false}
                  value={draftProfile.name}
                  onChange={(event) => {
                    const nextName = event.target.value
                    setDraftProfile((prev) => ({ ...prev, name: nextName }))
                  }}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${id}-email`}>Email address</FieldLabel>
                <Input
                  id={`${id}-email`}
                  name="email"
                  type="email"
                  autoComplete="email"
                  spellCheck={false}
                  value={draftProfile.email}
                  onChange={(event) => {
                    const nextEmail = event.target.value
                    setDraftProfile((prev) => ({ ...prev, email: nextEmail }))
                  }}
                />
              </Field>
            </FieldGroup>
          </form>
        </AdaptiveDialogBody>
        <AdaptiveDialogFooter>
          <AdaptiveDialogClose render={<Button variant="outline" />}>
            Cancel
          </AdaptiveDialogClose>
          <Button type="submit" form={`${id}-form`}>
            Save Changes
          </Button>
        </AdaptiveDialogFooter>
      </AdaptiveDialogContent>
    </AdaptiveDialog>
  )
}
