"use client"

import { useId, useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  AdaptiveSheet,
  AdaptiveSheetBody,
  AdaptiveSheetClose,
  AdaptiveSheetContent,
  AdaptiveSheetDescription,
  AdaptiveSheetFooter,
  AdaptiveSheetHeader,
  AdaptiveSheetTitle,
  AdaptiveSheetTrigger,
} from "@/components/ui/adaptive-sheet"

interface SheetProfileValues {
  readonly name: string
  readonly username: string
}

const INITIAL_PROFILE: SheetProfileValues = {
  name: "Alex Morgan",
  username: "@alexm",
}

export function AdaptiveSheetDemo() {
  const [open, setOpen] = useState(false)
  const [committedProfile, setCommittedProfile] =
    useState<SheetProfileValues>(INITIAL_PROFILE)
  const [draftProfile, setDraftProfile] =
    useState<SheetProfileValues>(INITIAL_PROFILE)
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
    <AdaptiveSheet open={open} onOpenChange={handleOpenChange}>
      <AdaptiveSheetTrigger render={<Button variant="outline" />}>
        Edit Profile
      </AdaptiveSheetTrigger>
      <AdaptiveSheetContent>
        <AdaptiveSheetHeader>
          <AdaptiveSheetTitle>Edit Profile</AdaptiveSheetTitle>
          <AdaptiveSheetDescription>
            Renders as a bottom Drawer below md and a right Sheet at md and
            above.
          </AdaptiveSheetDescription>
        </AdaptiveSheetHeader>
        <AdaptiveSheetBody>
          <form id={`${id}-form`} onSubmit={handleSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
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
                <FieldLabel htmlFor={`${id}-username`}>Username</FieldLabel>
                <Input
                  id={`${id}-username`}
                  name="username"
                  autoComplete="username"
                  spellCheck={false}
                  value={draftProfile.username}
                  onChange={(event) => {
                    const nextUsername = event.target.value
                    setDraftProfile((prev) => ({
                      ...prev,
                      username: nextUsername,
                    }))
                  }}
                />
              </Field>
            </FieldGroup>
          </form>
        </AdaptiveSheetBody>
        <AdaptiveSheetFooter>
          <Button type="submit" form={`${id}-form`}>
            Save Changes
          </Button>
          <AdaptiveSheetClose render={<Button variant="outline" />}>
            Cancel
          </AdaptiveSheetClose>
        </AdaptiveSheetFooter>
      </AdaptiveSheetContent>
    </AdaptiveSheet>
  )
}
