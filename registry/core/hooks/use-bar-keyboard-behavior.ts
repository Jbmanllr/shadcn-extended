"use client"

import { useEffect, useRef, useState } from "react"

import {
  isElementInsideBar,
  type BarFocusGuardElementRef,
} from "@/hooks/use-bar-focus-guard"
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
  return isElementInsideBar(candidate, navbarEl, accessoryEls)
    ? "internal"
    : "external"
}

interface UseBarKeyboardBehaviorOptions {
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
  const editableFocusScopeRef = useRef<EditableFocusScope>("none")

  const virtualKeyboard = useVirtualKeyboard({
    enabled: keyboardBehavior !== "none",
    targetRef: navbarElementRef,
    cssVarName: "--navbar-keyboard-inset",
    writeCssVar:
      keyboardBehavior === "lift" ||
      (keyboardBehavior === "hide" && editableFocusScope === "internal"),
    subscribeKeyboardOpen: keyboardBehavior === "hide",
  })

  const trackEditableFocus =
    keyboardBehavior === "hide" && virtualKeyboard.keyboardOpen

  useEffect(() => {
    if (!trackEditableFocus || typeof document === "undefined") {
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
      if (editableFocusScopeRef.current === next) {
        return
      }
      editableFocusScopeRef.current = next
      setEditableFocusScope(next)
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
      if (editableFocusScopeRef.current !== "none") {
        editableFocusScopeRef.current = "none"
        setEditableFocusScope("none")
      }
    }
  }, [accessoryElementsRef, navbarElementRef, trackEditableFocus])

  return trackEditableFocus && editableFocusScope === "external"
}
