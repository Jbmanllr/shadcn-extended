"use client"

import { useEffect, useId, useRef, useState } from "react"
import { TriangleAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveAlertDialog,
  AdaptiveAlertDialogAction,
  AdaptiveAlertDialogCancel,
  AdaptiveAlertDialogContent,
  AdaptiveAlertDialogDescription,
  AdaptiveAlertDialogFooter,
  AdaptiveAlertDialogHeader,
  AdaptiveAlertDialogMedia,
  AdaptiveAlertDialogTitle,
  AdaptiveAlertDialogTrigger,
} from "@/components/ui/adaptive-alert-dialog"
import { Spinner } from "@/components/ui/spinner"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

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

export function AdaptiveAlertDialogDemo() {
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const [purgeOpen, setPurgeOpen] = useState(false)
  const [confirmPhrase, setConfirmPhrase] = useState("")
  const confirmPhraseId = useId()

  const [apiKeys, setApiKeys] = useState<readonly ApiKeyRow[]>(INITIAL_API_KEYS)
  const [revokeHandle] = useState(() =>
    createAdaptiveOverlayHandle<ApiKeyRow>(),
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
        <AdaptiveAlertDialog
          open={deleteOpen}
          onOpenChange={(nextOpen, details) => {
            if (!nextOpen && isDeleting) {
              details.cancel()
              return
            }
            setDeleteOpen(nextOpen)
          }}
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={sheetSurface}
        >
          <AdaptiveAlertDialogTrigger render={<Button variant="outline" />}>
            Delete project
          </AdaptiveAlertDialogTrigger>
          <AdaptiveAlertDialogContent>
            <AdaptiveAlertDialogHeader>
              <AdaptiveAlertDialogMedia>
                <TriangleAlertIcon aria-hidden="true" />
              </AdaptiveAlertDialogMedia>
              <AdaptiveAlertDialogTitle>
                Delete project?
              </AdaptiveAlertDialogTitle>
              <AdaptiveAlertDialogDescription>
                This permanently removes the project and all deployments. Swipe
                and backdrop dismissal are locked across every Surface.
              </AdaptiveAlertDialogDescription>
            </AdaptiveAlertDialogHeader>
            <AdaptiveAlertDialogFooter>
              <AdaptiveAlertDialogCancel disabled={isDeleting}>
                Cancel
              </AdaptiveAlertDialogCancel>
              <AdaptiveAlertDialogAction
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
              </AdaptiveAlertDialogAction>
            </AdaptiveAlertDialogFooter>
          </AdaptiveAlertDialogContent>
        </AdaptiveAlertDialog>

        <AdaptiveAlertDialog
          open={purgeOpen}
          onOpenChange={(nextOpen) => {
            setPurgeOpen(nextOpen)
            if (!nextOpen) {
              setConfirmPhrase("")
            }
          }}
          responsive={TWO_WAY_RESPONSIVE}
        >
          <AdaptiveAlertDialogTrigger render={<Button variant="outline" />}>
            Purge environment
          </AdaptiveAlertDialogTrigger>
          <AdaptiveAlertDialogContent>
            <AdaptiveAlertDialogHeader>
              <AdaptiveAlertDialogTitle>
                Purge production environment?
              </AdaptiveAlertDialogTitle>
              <AdaptiveAlertDialogDescription>
                Type DELETE to confirm. On mobile, the confirmation field stays
                visible above the on-screen keyboard.
              </AdaptiveAlertDialogDescription>
            </AdaptiveAlertDialogHeader>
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
            <AdaptiveAlertDialogFooter>
              <AdaptiveAlertDialogCancel>Cancel</AdaptiveAlertDialogCancel>
              <AdaptiveAlertDialogAction
                disabled={confirmPhrase !== "DELETE"}
                onClick={handlePurgeConfirm}
              >
                Purge now
              </AdaptiveAlertDialogAction>
            </AdaptiveAlertDialogFooter>
          </AdaptiveAlertDialogContent>
        </AdaptiveAlertDialog>

        <AdaptiveAlertDialog
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={sheetSurface}
        >
          <AdaptiveAlertDialogTrigger render={<Button variant="outline" />}>
            Compact confirm
          </AdaptiveAlertDialogTrigger>
          <AdaptiveAlertDialogContent size="sm">
            <AdaptiveAlertDialogHeader>
              <AdaptiveAlertDialogMedia>
                <TriangleAlertIcon aria-hidden="true" />
              </AdaptiveAlertDialogMedia>
              <AdaptiveAlertDialogTitle>
                Discard unsaved draft?
              </AdaptiveAlertDialogTitle>
              <AdaptiveAlertDialogDescription>
                Compact <code>size=&quot;sm&quot;</code> layout with media icon
                and side-by-side footer actions.
              </AdaptiveAlertDialogDescription>
            </AdaptiveAlertDialogHeader>
            <AdaptiveAlertDialogFooter>
              <AdaptiveAlertDialogCancel>
                Keep editing
              </AdaptiveAlertDialogCancel>
              <AdaptiveAlertDialogAction
                onClick={() => setStatusMessage("Draft discarded.")}
              >
                Discard
              </AdaptiveAlertDialogAction>
            </AdaptiveAlertDialogFooter>
          </AdaptiveAlertDialogContent>
        </AdaptiveAlertDialog>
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
            <AdaptiveAlertDialogTrigger
              handle={revokeHandle}
              id={row.id}
              payload={row}
              render={<Button variant="outline" size="sm" />}
            >
              Revoke<span className="sr-only"> {row.name}</span>
            </AdaptiveAlertDialogTrigger>
          </li>
        ))}
      </ul>

      <AdaptiveAlertDialog
        handle={revokeHandle}
        responsive={THREE_WAY_RESPONSIVE}
        sheetSurface={sheetSurface}
      >
        {({ payload }) => (
          <AdaptiveAlertDialogContent>
            <AdaptiveAlertDialogHeader>
              <AdaptiveAlertDialogTitle>
                Revoke {payload?.name ?? "API key"}?
              </AdaptiveAlertDialogTitle>
              <AdaptiveAlertDialogDescription>
                Requests using prefix {payload?.prefix ?? "unknown"} will be
                rejected immediately.
              </AdaptiveAlertDialogDescription>
            </AdaptiveAlertDialogHeader>
            <AdaptiveAlertDialogFooter>
              <AdaptiveAlertDialogCancel>Cancel</AdaptiveAlertDialogCancel>
              <AdaptiveAlertDialogAction
                onClick={() => handleRevokeKey(payload)}
              >
                Revoke key
              </AdaptiveAlertDialogAction>
            </AdaptiveAlertDialogFooter>
          </AdaptiveAlertDialogContent>
        )}
      </AdaptiveAlertDialog>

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
