"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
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
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span
                id="sheet-demo-name-label"
                className="text-sm font-medium text-foreground"
              >
                Name
              </span>
              <Input
                id="sheet-demo-name"
                aria-labelledby="sheet-demo-name-label"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span
                id="sheet-demo-username-label"
                className="text-sm font-medium text-foreground"
              >
                Username
              </span>
              <Input
                id="sheet-demo-username"
                aria-labelledby="sheet-demo-username-label"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
          </div>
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
