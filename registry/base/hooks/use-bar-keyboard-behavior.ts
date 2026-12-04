"use client"

import { useEffect, useState } from "react"

import type { BarFocusGuardElementRef } from "@/hooks/use-bar-focus-guard"
import {
  isVirtualKeyboardEditableTarget,
  useVirtualKeyboard,
} from "@/hooks/use-virtual-keyboard"
import type { BarKeyboardBehavior } from "@/lib/bar-axis-engine"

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
