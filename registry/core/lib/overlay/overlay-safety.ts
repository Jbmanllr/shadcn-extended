"use client"

import { useState } from "react"
import { canReceiveFocus } from "@/lib/overlay-focus"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"

type DeferredReason = "composition" | "gesture" | "popup" | "embed"

function createGuard(setDeferred: (reason: DeferredReason | "ready") => void) {
  let current: HTMLElement | null = null
  let popup: Element | null = null
  let popupTrigger: Element | null = null
  let composing = false
  let retry: (() => void) | null = null
  const pointers = new Set<number>()

  function check(): DeferredReason | null {
    if (composing) return "composition"
    if (pointers.size > 0) return "gesture"
    if (current?.querySelector("iframe, object, embed, [data-adaptive-defer]"))
      return "embed"
    // Inline autocomplete controls expose aria-expanded for their permanent
    // listbox. A separate popup still needs to finish before the host moves.
    const trigger = current?.querySelector(
      ':is([aria-haspopup], [role="combobox"])[aria-expanded="true"]:not([data-adaptive-inline])',
    )
    if (trigger) {
      popupTrigger = trigger
      const id = trigger.getAttribute("aria-controls")
      popup = id ? trigger.ownerDocument.getElementById(id) : null
      return "popup"
    }
    // aria-expanded changes at the start of exit. Let the child return
    // focus to its trigger before the parent's focus snapshot is taken.
    if (popup?.contains(popup.ownerDocument.activeElement)) return "popup"
    if (
      popupTrigger &&
      popupTrigger.ownerDocument.activeElement ===
        popupTrigger.ownerDocument.body &&
      canReceiveFocus(popupTrigger)
    ) {
      // WebKit can leave focus on body after the child has been removed.
      popupTrigger.focus({ preventScroll: true })
    }
    popupTrigger = null
    popup = null
    if (current?.querySelector("dialog[open], [popover]:is(:popover-open)"))
      return "popup"
    return null
  }

  function reset() {
    composing = false
    popup = null
    popupTrigger = null
    pointers.clear()
  }

  // The merged ref returned by getContentProps can reattach to the same
  // element during editing. Only a new host or a real close ends the gesture.
  function attach(node: HTMLElement, trigger = false) {
    if (!trigger) current = node
    const doc = node.ownerDocument
    const start = () => {
      composing = true
    }
    const finish = () => {
      composing = false
      retry?.()
    }
    function listenForRelease() {
      doc.addEventListener("pointerup", release, true)
      doc.addEventListener("pointercancel", release, true)
    }
    function stopListening() {
      doc.removeEventListener("pointerup", release, true)
      doc.removeEventListener("pointercancel", release, true)
    }
    function press(event: PointerEvent) {
      pointers.add(event.pointerId)
      listenForRelease()
    }
    function release(event: PointerEvent) {
      if (pointers.delete(event.pointerId)) retry?.()
      if (pointers.size === 0) stopListening()
    }
    if (pointers.size) listenForRelease()
    node.addEventListener("compositionstart", start, true)
    node.addEventListener("compositionend", finish, true)
    node.addEventListener("pointerdown", press, true)
    return () => {
      node.removeEventListener("compositionstart", start, true)
      node.removeEventListener("compositionend", finish, true)
      node.removeEventListener("pointerdown", press, true)
      stopListening()
      if (current === node) current = null
    }
  }

  function evaluate() {
    setDeferred(check() ?? "ready")
  }

  function observe() {
    if (!current) return
    const view = current.ownerDocument.defaultView
    if (!view) return
    // Allow the last input, click or child return-focus to settle before
    // sampling the current request. Never retain a particular destination.
    let frame = 0
    retry = () => {
      if (frame) return
      frame = view.requestAnimationFrame(() => {
        frame = 0
        evaluate()
      })
    }
    const doc = current.ownerDocument
    const handleChange = retry
    doc.addEventListener("focusin", handleChange, true)
    doc.addEventListener("focusout", handleChange, true)
    doc.addEventListener("toggle", handleChange, true)
    const observer = new MutationObserver(handleChange)
    observer.observe(current, {
      subtree: true,
      childList: true,
      attributeFilter: ["aria-expanded", "data-adaptive-defer", "open"],
    })
    return () => {
      observer.disconnect()
      doc.removeEventListener("focusin", handleChange, true)
      doc.removeEventListener("focusout", handleChange, true)
      doc.removeEventListener("toggle", handleChange, true)
      view.cancelAnimationFrame(frame)
      retry = null
    }
  }
  return { attach, evaluate, reset, observe }
}

export function useOverlaySafety(open: boolean, pending: boolean) {
  const [status, setStatus] = useState<DeferredReason | "ready" | null>(null)
  const [guard] = useState(() => createGuard(setStatus))
  const checking = open && pending
  if (status && !checking) setStatus(null)
  // Expose withdrawal to client compositions only after safety checks.
  // A deferred session must never temporarily move a live form.
  useIsomorphicLayoutEffect(() => {
    if (!open) guard.reset()
    if (!checking || status === "ready") return
    if (!status) guard.evaluate()
    else return guard.observe()
  }, [checking, status, guard, open])
  return {
    attach: guard.attach,
    ready: !checking || status === "ready",
    deferred: status === "ready" ? null : status,
  }
}
