import { useCallback, useEffect, useRef, useState } from "react"

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      return copyViaSelection(text)
    }
  }

  return copyViaSelection(text)
}

function copyViaSelection(text: string): boolean {
  if (typeof document === "undefined") {
    return false
  }

  let textarea: HTMLTextAreaElement | null = null
  try {
    textarea = document.createElement("textarea")
    textarea.value = text
    textarea.setAttribute("readonly", "")
    textarea.style.position = "fixed"
    textarea.style.opacity = "0"
    document.body.appendChild(textarea)
    textarea.select()
    return document.execCommand("copy")
  } catch {
    return false
  } finally {
    textarea?.remove()
  }
}

type CopyOutcome =
  | { readonly status: "idle"; readonly attempt: number }
  | {
      readonly status: "copied"
      readonly value: string
      readonly attempt: number
    }
  | {
      readonly status: "failed"
      readonly value: string
      readonly attempt: number
    }

const INITIAL_COPY_OUTCOME: CopyOutcome = Object.freeze({
  status: "idle",
  attempt: 0,
})

export interface UseCopyFeedbackResult {
  readonly copied: boolean
  readonly copiedValue: string | null
  readonly failedValue: string | null
  readonly attempt: number
  readonly copy: (text: string, feedbackValue?: string) => Promise<boolean>
}

export function useCopyFeedback(timeoutMs = 1800): UseCopyFeedbackResult {
  const [outcome, setOutcome] = useState<CopyOutcome>(INITIAL_COPY_OUTCOME)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestRequestIdRef = useRef(0)
  const mountedRef = useRef(true)

  const clearExpiryTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearExpiryTimer()
    }
  }, [clearExpiryTimer])

  const copy = useCallback(
    async (text: string, feedbackValue: string = text): Promise<boolean> => {
      latestRequestIdRef.current += 1
      const requestId = latestRequestIdRef.current
      const didCopy = await copyTextToClipboard(text)
      if (!mountedRef.current || requestId !== latestRequestIdRef.current) {
        return didCopy
      }

      clearExpiryTimer()

      if (!didCopy) {
        setOutcome((prev) => ({
          status: "failed",
          value: feedbackValue,
          attempt: prev.attempt + 1,
        }))
        return false
      }

      setOutcome((prev) => ({
        status: "copied",
        value: feedbackValue,
        attempt: prev.attempt + 1,
      }))
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        if (mountedRef.current && latestRequestIdRef.current === requestId) {
          setOutcome((prev) =>
            prev.status === "copied"
              ? { status: "idle", attempt: prev.attempt }
              : prev,
          )
        }
      }, timeoutMs)
      return true
    },
    [clearExpiryTimer, timeoutMs],
  )

  return {
    copied: outcome.status === "copied",
    copiedValue: outcome.status === "copied" ? outcome.value : null,
    failedValue: outcome.status === "failed" ? outcome.value : null,
    attempt: outcome.attempt,
    copy,
  }
}
