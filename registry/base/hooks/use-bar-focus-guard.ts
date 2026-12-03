"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
} from "react"

import type { BarKeyboardBehavior } from "@/lib/bar-axis-engine"
import {
  isVirtualKeyboardEditableTarget,
  useVirtualKeyboard,
} from "@/hooks/use-virtual-keyboard"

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

type EditableFocusScope = "none" | "internal" | "external"

function resolveEditableFocusScope(
  candidate: Element | null,
  navbarEl: HTMLElement | null,
  accessoryEls: ReadonlySet<HTMLElement>,
): EditableFocusScope {
  if (!isVirtualKeyboardEditableTarget(candidate) || candidate === null) {
    return "none"
  }
  if (navbarEl !== null && navbarEl.contains(candidate)) {
    return "internal"
  }
  for (const accEl of accessoryEls) {
    if (accEl.contains(candidate)) {
      return "internal"
    }
  }
  return "external"
}

export interface UseBarKeyboardBehaviorOptions {
  readonly keyboardBehavior: BarKeyboardBehavior
  readonly navbarElementRef: BarFocusGuardElementRef
  readonly accessoryElementsRef: { readonly current: ReadonlySet<HTMLElement> }
}

/**
 * Coordinates `useVirtualKeyboard` with editable-focus scope on bottom bars:
 * - `"none"`: zero `visualViewport` listeners.
 * - `"lift"`: passive zero-re-render `--navbar-keyboard-inset` + `data-keyboard-open`.
 * - `"hide"`: hides only when an external editable control is focused while the
 *   OSK is open; focusing an internal input inside `Navbar` or `NavbarAccessory`
 *   keeps the bar visible and temporarily tracks passively in `"lift"` mode.
 */
export function useBarKeyboardBehavior({
  keyboardBehavior,
  navbarElementRef,
  accessoryElementsRef,
}: UseBarKeyboardBehaviorOptions): boolean {
  const [editableFocusScope, setEditableFocusScope] =
    useState<EditableFocusScope>("none")

  useEffect(() => {
    if (keyboardBehavior !== "hide" || typeof document === "undefined") {
      return
    }
    let cancelled = false
    const syncScope = (candidate: Element | null) => {
      if (cancelled) {
        return
      }
      const next = resolveEditableFocusScope(
        candidate,
        navbarElementRef.current,
        accessoryElementsRef.current,
      )
      setEditableFocusScope((prev) => (prev === next ? prev : next))
    }
    queueMicrotask(() => syncScope(document.activeElement))
    const handleFocusIn = (event: globalThis.FocusEvent) => {
      syncScope(
        event.target instanceof Element ? event.target : document.activeElement,
      )
    }
    const handleFocusOut = (event: globalThis.FocusEvent) => {
      if (event.relatedTarget instanceof Element) {
        syncScope(event.relatedTarget)
        return
      }
      queueMicrotask(() => syncScope(document.activeElement))
    }
    document.addEventListener("focusin", handleFocusIn, true)
    document.addEventListener("focusout", handleFocusOut, true)
    return () => {
      cancelled = true
      document.removeEventListener("focusin", handleFocusIn, true)
      document.removeEventListener("focusout", handleFocusOut, true)
    }
  }, [accessoryElementsRef, keyboardBehavior, navbarElementRef])

  const activeFocusScope: EditableFocusScope =
    keyboardBehavior === "hide" ? editableFocusScope : "none"
  const virtualKeyboard = useVirtualKeyboard({
    enabled: keyboardBehavior !== "none",
    targetRef: navbarElementRef,
    cssVarName: "--navbar-keyboard-inset",
    writeCssVar:
      keyboardBehavior === "lift" ||
      (keyboardBehavior === "hide" && activeFocusScope === "internal"),
    subscribeKeyboardOpen: keyboardBehavior === "hide",
  })

  return (
    keyboardBehavior === "hide" &&
    virtualKeyboard.keyboardOpen &&
    activeFocusScope === "external"
  )
}
