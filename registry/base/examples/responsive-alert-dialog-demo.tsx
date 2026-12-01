"use client"

import { useEffect, useRef, useState } from "react"
import { Field } from "@base-ui/react/field"

import { Button } from "@/components/ui/button"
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

export function ResponsiveAlertDialogDemo() {
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const [purgeOpen, setPurgeOpen] = useState(false)
  const [confirmPhrase, setConfirmPhrase] = useState("")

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
          responsive={{
            base: { surface: "drawer", edge: "bottom" },
            sm: { surface: "sheet", edge: "right" },
            lg: "alert-dialog",
          }}
        >
          <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
            Delete project
          </ResponsiveAlertDialogTrigger>
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogMedia>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
                  <path d="M12 9v4" />
                  <path d="M12 17h.01" />
                </svg>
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
                {isDeleting ? "Deleting..." : "Confirm delete"}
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
          responsive={{
            base: { surface: "drawer", edge: "bottom" },
            md: "alert-dialog",
          }}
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
                Type DELETE to confirm. On mobile, VirtualKeyboardProvider keeps
                the confirmation field above the software keyboard.
              </ResponsiveAlertDialogDescription>
            </ResponsiveAlertDialogHeader>
            <Field.Root className="flex flex-col gap-1.5">
              <Field.Label className="text-sm font-medium text-foreground">
                Confirmation phrase
              </Field.Label>
              <Input
                value={confirmPhrase}
                onChange={(event) => setConfirmPhrase(event.target.value)}
                placeholder="DELETE"
              />
            </Field.Root>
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
              Revoke {row.name}
            </ResponsiveAlertDialogTrigger>
          </li>
        ))}
      </ul>

      <ResponsiveAlertDialog
        handle={revokeHandle}
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          sm: { surface: "sheet", edge: "right" },
          lg: "alert-dialog",
        }}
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

      {statusMessage !== null ? (
        <p data-testid="demo-status" className="text-sm text-muted-foreground">
          {statusMessage}
        </p>
      ) : null}
    </div>
  )
}
