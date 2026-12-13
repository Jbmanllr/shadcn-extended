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

export interface UseCopyFeedbackResult {
  readonly copied: boolean
  readonly copiedValue: string | null
  readonly copy: (text: string, feedbackValue?: string) => Promise<boolean>
}

export function useCopyFeedback(timeoutMs = 1800): UseCopyFeedbackResult {
  const [copiedValue, setCopiedValue] = useState<string | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [])

  const copy = useCallback(
    async (text: string, feedbackValue: string = text): Promise<boolean> => {
      const didCopy = await copyTextToClipboard(text)
      if (!didCopy || !mountedRef.current) {
        return didCopy
      }
      setCopiedValue(feedbackValue)
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        if (mountedRef.current) {
          setCopiedValue(null)
        }
      }, timeoutMs)
      return true
    },
    [timeoutMs],
  )

  return {
    copied: copiedValue !== null,
    copiedValue,
    copy,
  }
}
