"use client"

import { useCallback, useLayoutEffect, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"

type Parent = HTMLElement & {
  moveBefore?: (node: Node, before: Node | null) => void
}

function createContainer(doc: Document) {
  const target = doc.createElement("div")
  target.dataset.sessionPortal = ""
  return target
}

function move(parent: Parent, container: HTMLDivElement) {
  if (parent.ownerDocument !== container.ownerDocument)
    throw new Error("The overlay and its form must share a document.")
  if (
    parent.isConnected &&
    container.isConnected &&
    typeof parent.moveBefore === "function"
  ) {
    parent.moveBefore(container, null)
    return
  }
  parent.appendChild(container)
}

/**
 * Experimental client recipe for a single self-contained form. Invoke beside
 * useAdaptiveOverlay. Only the empty slot travels with the active Surface.
 * Titles, descriptions and close controls need the primitive's own context.
 */
export function useSessionPortal(
  { open, swapPhase }: { open: boolean; swapPhase: "idle" | "withdrawing" },
  children: ReactNode,
) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  if (!open && container) setContainer(null)

  // The old stock portal may disappear before its slot ref is released.
  // Park only after the controller has accepted and captured a safe transfer.
  useLayoutEffect(() => {
    if (!open || swapPhase !== "withdrawing" || !container?.isConnected) return
    const parent: Parent = container.ownerDocument.body
    if (typeof parent.moveBefore !== "function") return
    move(parent, container)
    queueMicrotask(() => {
      if (container.parentElement === parent) container.remove()
    })
  }, [container, open, swapPhase])

  const ref = useCallback(
    (slot: HTMLDivElement | null) => {
      if (!slot || !open) return
      const doc = slot.ownerDocument
      const target = container ?? createContainer(doc)
      if (!container) setContainer(target)
      if (target.parentElement !== slot) move(slot, target)
      return () => {
        if (!target.hasChildNodes() && target.parentElement === slot)
          target.remove()
      }
    },
    [container, open],
  )

  return {
    ref,
    portal: container && open ? createPortal(children, container) : null,
  }
}
