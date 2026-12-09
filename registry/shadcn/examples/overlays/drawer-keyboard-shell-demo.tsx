"use client"

import { useId, useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DrawerKeyboardShell,
  DrawerKeyboardShellBody,
} from "@/components/ui/drawer-keyboard-shell"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { EdgeDirection } from "@/lib/runtime-primitives"

function isEdgeOption(value: string | undefined): value is EdgeDirection {
  return (
    value === "bottom" ||
    value === "right" ||
    value === "left" ||
    value === "top"
  )
}

function edgeToSwipeDirection(
  edge: EdgeDirection,
): "down" | "up" | "left" | "right" {
  switch (edge) {
    case "top":
      return "up"
    case "left":
      return "left"
    case "right":
      return "right"
    default:
      return "down"
  }
}

export function DrawerKeyboardShellDemo() {
  const [edge, setEdge] = useState<EdgeDirection>("bottom")
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("Ada Lovelace")
  const [note, setNote] = useState("On-call release notes")
  const [savedSummary, setSavedSummary] = useState<string | null>(null)
  const nameId = useId()
  const noteId = useId()

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSavedSummary(`Saved "${name.trim() || "Untitled"}" (${edge} edge).`)
    setOpen(false)
  }

  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          aria-label="Drawer keyboard shell edge"
          variant="outline"
          size="sm"
          value={[edge]}
          onValueChange={(values) => {
            const next = values[0]
            if (isEdgeOption(next)) {
              setEdge(next)
            }
          }}
        >
          <ToggleGroupItem value="bottom">Bottom</ToggleGroupItem>
          <ToggleGroupItem value="right">Right</ToggleGroupItem>
          <ToggleGroupItem value="left">Left</ToggleGroupItem>
          <ToggleGroupItem value="top">Top</ToggleGroupItem>
        </ToggleGroup>

        <Drawer
          open={open}
          onOpenChange={setOpen}
          swipeDirection={edgeToSwipeDirection(edge)}
          showSwipeHandle
        >
          <DrawerTrigger render={<Button variant="outline" />}>
            Open keyboard drawer
          </DrawerTrigger>
          <DrawerKeyboardShell edge={edge}>
            {({ edge: activeEdge }) => (
              <form
                onSubmit={handleSubmit}
                className="flex min-h-0 flex-1 flex-col"
              >
                <DrawerHeader>
                  <DrawerTitle>Quick note ({activeEdge})</DrawerTitle>
                  <DrawerDescription>
                    Wraps stock DrawerContent in VirtualKeyboardProvider with
                    CSS-gated keyboard and safe-area clearance.
                  </DrawerDescription>
                </DrawerHeader>
                <DrawerKeyboardShellBody>
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor={nameId}>Author</FieldLabel>
                      <Input
                        id={nameId}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor={noteId}>Note</FieldLabel>
                      <Input
                        id={noteId}
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                      />
                    </Field>
                  </FieldGroup>
                </DrawerKeyboardShellBody>
                <DrawerFooter>
                  <Button type="submit">Save note</Button>
                  <DrawerClose
                    render={<Button type="button" variant="outline" />}
                  >
                    Cancel
                  </DrawerClose>
                </DrawerFooter>
              </form>
            )}
          </DrawerKeyboardShell>
        </Drawer>
      </div>

      <output
        aria-live="polite"
        className={
          savedSummary !== null ? "text-xs text-muted-foreground" : "sr-only"
        }
      >
        {savedSummary}
      </output>
    </div>
  )
}
