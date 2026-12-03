"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
} from "react"

export interface BarFocusGuardElementRef {
  readonly current: HTMLElement | null
}

export interface UseBarFocusGuardReturn {
  readonly hasFocusWithin: boolean
  readonly onPointerDownCapture: () => void
  readonly onKeyDownCapture: () => void
  readonly onFocus: (event: FocusEvent<HTMLElement>) => void
  readonly onBlur: (event: FocusEvent<HTMLElement>) => void
  readonly clearFocusWithin: () => void
}

function isEditableFocusTarget(element: HTMLElement): boolean {
  const tagName = element.tagName
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true
  }
  return element.isContentEditable
}

function shouldLockFocusTarget(
  target: EventTarget | null,
  pointerOrigin: boolean,
): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) {
    return !pointerOrigin
  }
  if (isEditableFocusTarget(target)) {
    return true
  }
  if (pointerOrigin) {
    return false
  }
  try {
    return target.matches(":focus-visible")
  } catch {
    return true
  }
}

/**
 * Keyboard-aware `hasFocusWithin` Retraction Lock guard for navigation bars.
 *
 * - Engages strictly for keyboard (`:focus-visible`) or editable focus so
 *   pointer clicks/taps on links do not leave a stale lock that blocks
 *   subsequent scroll retraction or minimization.
 * - Lazily attaches `document` capture `focusin`, `queueMicrotask`, and
 *   `MutationObserver` (`childList`, `subtree`, `disabled`, `inert`) strictly
 *   while `hasFocusWithin === true`.
 */
export function useBarFocusGuard(
  containerRef: BarFocusGuardElementRef,
): UseBarFocusGuardReturn {
  const [hasFocusWithin, setHasFocusWithinState] = useState(false)
  const pointerOriginRef = useRef(false)
  const disarmKeydownResetRef = useRef<(() => void) | null>(null)

  const disarmPointerOrigin = useCallback(() => {
    pointerOriginRef.current = false
    if (disarmKeydownResetRef.current !== null) {
      disarmKeydownResetRef.current()
      disarmKeydownResetRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      disarmPointerOrigin()
    }
  }, [disarmPointerOrigin])

  const setHasFocusWithin = useCallback((active: boolean) => {
    setHasFocusWithinState((prev) => (prev === active ? prev : active))
  }, [])

  const clearFocusWithin = useCallback(() => {
    disarmPointerOrigin()
    setHasFocusWithin(false)
  }, [disarmPointerOrigin, setHasFocusWithin])

  const onPointerDownCapture = useCallback(() => {
    pointerOriginRef.current = true
    if (
      typeof window !== "undefined" &&
      disarmKeydownResetRef.current === null
    ) {
      const handleWindowKeyDown = () => {
        pointerOriginRef.current = false
        disarmKeydownResetRef.current = null
      }
      window.addEventListener("keydown", handleWindowKeyDown, {
        capture: true,
        once: true,
      })
      disarmKeydownResetRef.current = () => {
        window.removeEventListener("keydown", handleWindowKeyDown, true)
      }
    }
  }, [])

  const onKeyDownCapture = useCallback(() => {
    disarmPointerOrigin()
  }, [disarmPointerOrigin])

  const onFocus = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const wasPointer = pointerOriginRef.current
      disarmPointerOrigin()
      const shouldLock = shouldLockFocusTarget(event.target, wasPointer)
      setHasFocusWithin(shouldLock)
    },
    [disarmPointerOrigin, setHasFocusWithin],
  )

  const onBlur = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const nextTarget = event.relatedTarget
      if (
        typeof Node === "undefined" ||
        !(nextTarget instanceof Node) ||
        !event.currentTarget.contains(nextTarget)
      ) {
        disarmPointerOrigin()
        setHasFocusWithin(false)
      }
    },
    [disarmPointerOrigin, setHasFocusWithin],
  )

  useEffect(() => {
    if (!hasFocusWithin || typeof document === "undefined") {
      return
    }
    const containerEl = containerRef.current
    if (containerEl === null) {
      return
    }
    let cancelled = false
    const syncFocusWithin = () => {
      if (cancelled) {
        return
      }
      const active = document.activeElement
      if (active === null || !containerEl.contains(active)) {
        setHasFocusWithin(false)
      }
    }
    queueMicrotask(syncFocusWithin)
    document.addEventListener("focusin", syncFocusWithin, true)
    const observer =
      typeof MutationObserver === "function"
        ? new MutationObserver(syncFocusWithin)
        : null
    observer?.observe(containerEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "inert"],
    })
    return () => {
      cancelled = true
      document.removeEventListener("focusin", syncFocusWithin, true)
      observer?.disconnect()
    }
  }, [containerRef, hasFocusWithin, setHasFocusWithin])

  return {
    hasFocusWithin,
    onPointerDownCapture,
    onKeyDownCapture,
    onFocus,
    onBlur,
    clearFocusWithin,
  }
}
