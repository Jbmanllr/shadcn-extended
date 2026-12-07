"use client"

import { useEffect, useId, useRef, useState } from "react"
import { TriangleAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  ResponsiveAlertDialog,
  ResponsiveAlertDialogAction,
  ResponsiveAlertDialogCancel,
  ResponsiveAlertDialogContent,
  ResponsiveAlertDialogDescription,
  ResponsiveAlertDialogFooter,
  ResponsiveAlertDialogHeader,
  ResponsiveAlertDialogMedia,
  ResponsiveAlertDialogTitle,
  ResponsiveAlertDialogTrigger,
} from "@/components/ui/responsive-alert-dialog"
import { Spinner } from "@/components/ui/spinner"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

interface ApiKeyRow {
  readonly id: string
  readonly name: string
  readonly prefix: string
}

const INITIAL_API_KEYS: readonly ApiKeyRow[] = [
  { id: "key-prod", name: "Production API key", prefix: "sk_live_9f2a" },
  { id: "key-staging", name: "Staging API key", prefix: "sk_test_4c81" },
  { id: "key-ci", name: "CI deploy token", prefix: "sk_ci_7d04" },
]

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "alert-dialog",
} as const

const TWO_WAY_RESPONSIVE = {
  base: "drawer",
  md: "alert-dialog",
} as const

export function ResponsiveAlertDialogDemo() {
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const [purgeOpen, setPurgeOpen] = useState(false)
  const [confirmPhrase, setConfirmPhrase] = useState("")
  const confirmPhraseId = useId()

  const [apiKeys, setApiKeys] = useState<readonly ApiKeyRow[]>(INITIAL_API_KEYS)
  const [revokeHandle] = useState(() =>
    createResponsiveOverlayHandle<ApiKeyRow>(),
  )
  const deleteTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current !== null) {
        window.clearTimeout(deleteTimerRef.current)
      }
    }
  }, [])

  const handleAsyncDelete = () => {
    if (isDeleting) {
      return
    }
    setIsDeleting(true)
    deleteTimerRef.current = window.setTimeout(() => {
      deleteTimerRef.current = null
      setIsDeleting(false)
      setDeleteOpen(false)
      setStatusMessage("Project deleted.")
    }, 150)
  }

  const handlePurgeConfirm = () => {
    if (confirmPhrase !== "DELETE") {
      return
    }
    setConfirmPhrase("")
    setPurgeOpen(false)
    setStatusMessage("Production environment purged.")
  }

  const handleRevokeKey = (row: ApiKeyRow | undefined) => {
    if (row === undefined) {
      return
    }
    setApiKeys((previous) => previous.filter((item) => item.id !== row.id))
    setStatusMessage(`Revoked ${row.name}.`)
    revokeHandle.close()
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <ResponsiveAlertDialog
          open={deleteOpen}
          onOpenChange={(nextOpen, details) => {
            if (!nextOpen && isDeleting) {
              details.cancel()
              return
            }
            setDeleteOpen(nextOpen)
          }}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
            Delete project
          </ResponsiveAlertDialogTrigger>
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogMedia>
                <TriangleAlertIcon aria-hidden="true" />
              </ResponsiveAlertDialogMedia>
              <ResponsiveAlertDialogTitle>
                Delete project?
              </ResponsiveAlertDialogTitle>
              <ResponsiveAlertDialogDescription>
                This permanently removes the project and all deployments. Swipe
                and backdrop dismissal are locked across every Surface.
              </ResponsiveAlertDialogDescription>
            </ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel disabled={isDeleting}>
                Cancel
              </ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction
                disabled={isDeleting}
                onClick={handleAsyncDelete}
              >
                {isDeleting ? (
                  <>
                    <Spinner data-icon="inline-start" aria-hidden="true" />
                    Deleting…
                  </>
                ) : (
                  "Confirm delete"
                )}
              </ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>

        <ResponsiveAlertDialog
          open={purgeOpen}
          onOpenChange={(nextOpen) => {
            setPurgeOpen(nextOpen)
            if (!nextOpen) {
              setConfirmPhrase("")
            }
          }}
          responsive={TWO_WAY_RESPONSIVE}
        >
          <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
            Purge environment
          </ResponsiveAlertDialogTrigger>
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogTitle>
                Purge production environment?
              </ResponsiveAlertDialogTitle>
              <ResponsiveAlertDialogDescription>
                Type DELETE to confirm. On mobile, the confirmation field stays
                visible above the on-screen keyboard.
              </ResponsiveAlertDialogDescription>
            </ResponsiveAlertDialogHeader>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={confirmPhraseId}>
                  Confirmation phrase
                </FieldLabel>
                <Input
                  id={confirmPhraseId}
                  value={confirmPhrase}
                  onChange={(event) => setConfirmPhrase(event.target.value)}
                  placeholder="DELETE"
                />
              </Field>
            </FieldGroup>
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction
                disabled={confirmPhrase !== "DELETE"}
                onClick={handlePurgeConfirm}
              >
                Purge now
              </ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>

        <ResponsiveAlertDialog responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
            Compact confirm
          </ResponsiveAlertDialogTrigger>
          <ResponsiveAlertDialogContent size="sm">
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogMedia>
                <TriangleAlertIcon aria-hidden="true" />
              </ResponsiveAlertDialogMedia>
              <ResponsiveAlertDialogTitle>
                Discard unsaved draft?
              </ResponsiveAlertDialogTitle>
              <ResponsiveAlertDialogDescription>
                Compact <code>size=&quot;sm&quot;</code> layout with media icon
                and side-by-side footer actions.
              </ResponsiveAlertDialogDescription>
            </ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel>
                Keep editing
              </ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction
                onClick={() => setStatusMessage("Draft discarded.")}
              >
                Discard
              </ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>
      </div>

      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {apiKeys.map((row) => (
          <li
            key={row.id}
            className="flex items-center justify-between gap-4 px-3 py-2 text-sm"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-medium text-foreground">{row.name}</span>
              <span className="font-mono text-xs text-muted-foreground">
                {row.prefix}
              </span>
            </div>
            <ResponsiveAlertDialogTrigger
              handle={revokeHandle}
              id={row.id}
              payload={row}
              render={<Button variant="outline" size="sm" />}
            >
              Revoke<span className="sr-only"> {row.name}</span>
            </ResponsiveAlertDialogTrigger>
          </li>
        ))}
      </ul>

      <ResponsiveAlertDialog
        handle={revokeHandle}
        responsive={THREE_WAY_RESPONSIVE}
      >
        {({ payload }) => (
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogTitle>
                Revoke {payload?.name ?? "API key"}?
              </ResponsiveAlertDialogTitle>
              <ResponsiveAlertDialogDescription>
                Requests using prefix {payload?.prefix ?? "unknown"} will be
                rejected immediately.
              </ResponsiveAlertDialogDescription>
            </ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction
                onClick={() => handleRevokeKey(payload)}
              >
                Revoke key
              </ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        )}
      </ResponsiveAlertDialog>

      <output
        aria-live="polite"
        className={
          statusMessage !== null ? "text-sm text-muted-foreground" : "sr-only"
        }
      >
        {statusMessage !== null ? statusMessage : null}
      </output>
    </div>
  )
}
