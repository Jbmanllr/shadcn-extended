"use client"

import { useId, useState } from "react"

import {
  AlertDrawer,
  AlertDrawerAction,
  AlertDrawerCancel,
  AlertDrawerContent,
  AlertDrawerDescription,
  AlertDrawerFooter,
  AlertDrawerHeader,
  AlertDrawerTitle,
  AlertDrawerTrigger,
} from "@/components/ui/alert-drawer"
import { Button } from "@/components/ui/button"
import { DrawerKeyboardShellBody } from "@/components/ui/drawer-keyboard-shell"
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

export function AlertDrawerDemo() {
  const [edge, setEdge] = useState<EdgeDirection>("bottom")
  const [open, setOpen] = useState(false)
  const [phrase, setPhrase] = useState("")
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const phraseId = useId()

  const handleConfirm = () => {
    if (phrase !== "REVOKE") {
      return
    }
    setPhrase("")
    setOpen(false)
    setStatusMessage(`Signing key revoked (${edge} alert drawer).`)
  }

  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          aria-label="Alert drawer edge"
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

        <AlertDrawer
          edge={edge}
          open={open}
          onOpenChange={(nextOpen) => {
            setOpen(nextOpen)
            if (!nextOpen) {
              setPhrase("")
            }
          }}
        >
          <AlertDrawerTrigger render={<Button variant="destructive" />}>
            Revoke signing key
          </AlertDrawerTrigger>
          <AlertDrawerContent>
            <AlertDrawerHeader>
              <AlertDrawerTitle>Revoke signing key?</AlertDrawerTitle>
              <AlertDrawerDescription>
                Swipe, backdrop click, and focus-out dismissal are locked across
                all four Edge Directions. Type REVOKE to confirm.
              </AlertDrawerDescription>
            </AlertDrawerHeader>
            <DrawerKeyboardShellBody>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor={phraseId}>
                    Confirmation phrase
                  </FieldLabel>
                  <Input
                    id={phraseId}
                    value={phrase}
                    onChange={(event) => setPhrase(event.target.value)}
                    placeholder="REVOKE"
                  />
                </Field>
              </FieldGroup>
            </DrawerKeyboardShellBody>
            <AlertDrawerFooter>
              <AlertDrawerCancel>Cancel</AlertDrawerCancel>
              <AlertDrawerAction
                variant="destructive"
                disabled={phrase !== "REVOKE"}
                onClick={handleConfirm}
              >
                Revoke key
              </AlertDrawerAction>
            </AlertDrawerFooter>
          </AlertDrawerContent>
        </AlertDrawer>
      </div>

      <output
        aria-live="polite"
        className={
          statusMessage !== null ? "text-xs text-muted-foreground" : "sr-only"
        }
      >
        {statusMessage}
      </output>
    </div>
  )
}
