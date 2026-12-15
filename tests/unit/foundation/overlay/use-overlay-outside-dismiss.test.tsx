import { describe, expect, it, vi } from "vitest"

import {
  registerOverlayOutsideDismiss,
  type OverlayOutsideDismissChangeDetails,
} from "@/hooks/use-overlay-outside-dismiss"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

const DOCUMENT_POSITION_PRECEDING = 2
const DOCUMENT_POSITION_FOLLOWING = 4

class FakeNode {
  parentElement: FakeElement | null = null
  ownerDocument: FakeDocument
  isConnected = true

  constructor(ownerDocument: FakeDocument) {
    this.ownerDocument = ownerDocument
  }

  contains(other: unknown): boolean {
    let cur = other as FakeNode | null
    while (cur !== null && cur !== undefined) {
      if (cur === this) {
        return true
      }
      cur = cur.parentElement ?? null
    }
    return false
  }
}

class FakeElement extends FakeNode {
  readonly id: string
  readonly attrs: Map<string, string>
  readonly children: FakeElement[] = []

  constructor(
    ownerDocument: FakeDocument,
    options?: {
      readonly id?: string
      readonly attrs?: Record<string, string>
    },
  ) {
    super(ownerDocument)
    this.id = options?.id ?? ""
    this.attrs = new Map(Object.entries(options?.attrs ?? {}))
  }

  get nextElementSibling(): FakeElement | null {
    const parent = this.parentElement
    if (parent === null) {
      return null
    }
    const idx = parent.children.indexOf(this)
    return idx >= 0 && idx + 1 < parent.children.length
      ? (parent.children[idx + 1] ?? null)
      : null
  }

  hasAttribute(name: string): boolean {
    return this.attrs.has(name)
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value)
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name)
  }

  appendChild(child: FakeElement): FakeElement {
    if (child.parentElement !== null) {
      const prevIdx = child.parentElement.children.indexOf(child)
      if (prevIdx !== -1) {
        child.parentElement.children.splice(prevIdx, 1)
      }
    }
    child.parentElement = this
    this.children.push(child)
    return child
  }

  remove(): void {
    if (this.parentElement !== null) {
      const idx = this.parentElement.children.indexOf(this)
      if (idx !== -1) {
        this.parentElement.children.splice(idx, 1)
      }
      this.parentElement = null
    }
    this.isConnected = false
  }

  closest(selector: string): FakeElement | null {
    const attrMatch = /^\[([^\]]+)\]$/.exec(selector)
    const attrName = attrMatch?.[1] ?? selector
    if (this.attrs.has(attrName)) {
      return this
    }
    let cur: FakeElement | null = this.parentElement
    while (cur !== null) {
      if (cur.attrs.has(attrName)) {
        return cur
      }
      cur = cur.parentElement
    }
    return null
  }

  querySelector(selector: string): FakeElement | null {
    const checkOpen = selector === "[data-open]:not([hidden])"
    const stack: FakeElement[] = [...this.children]
    while (stack.length > 0) {
      const node = stack.shift()
      if (node === undefined) {
        continue
      }
      if (
        checkOpen &&
        node.attrs.has("data-open") &&
        !node.attrs.has("hidden")
      ) {
        return node
      }
      stack.push(...node.children)
    }
    return null
  }

  compareDocumentPosition(other: FakeElement): number {
    const order = this.ownerDocument.flattenElements()
    const a = order.indexOf(this)
    const b = order.indexOf(other)
    if (a === -1 || b === -1 || a === b) {
      return 0
    }
    return a < b ? DOCUMENT_POSITION_FOLLOWING : DOCUMENT_POSITION_PRECEDING
  }
}

class FakeDocument {
  readonly body: FakeElement
  readonly listeners = new Map<string, Set<(event: PointerEvent) => void>>()
  readonly querySelectorAll = vi.fn(() => {
    throw new Error(
      "document.querySelectorAll must never be called during outside-dismiss pointer handling",
    )
  })
  readonly defaultView = {
    Node: FakeNode,
    Element: FakeElement,
    HTMLElement: FakeElement,
  }

  constructor() {
    this.body = new FakeElement(this, { id: "body" })
  }

  createElement(options?: {
    readonly id?: string
    readonly attrs?: Record<string, string>
  }): FakeElement {
    return new FakeElement(this, options)
  }

  getElementById(id: string): FakeElement | null {
    for (const el of this.flattenElements()) {
      if (el.id === id) {
        return el
      }
    }
    return null
  }

  flattenElements(): FakeElement[] {
    const result: FakeElement[] = []
    const walk = (node: FakeElement): void => {
      result.push(node)
      for (const child of node.children) {
        walk(child)
      }
    }
    walk(this.body)
    return result
  }

  addEventListener(
    type: string,
    listener: (event: PointerEvent) => void,
    _capture?: boolean,
  ): void {
    let set = this.listeners.get(type)
    if (set === undefined) {
      set = new Set()
      this.listeners.set(type, set)
    }
    set.add(listener)
  }

  removeEventListener(
    type: string,
    listener: (event: PointerEvent) => void,
    _capture?: boolean,
  ): void {
    this.listeners.get(type)?.delete(listener)
  }

  dispatchPointer(
    type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
    init: {
      readonly target: FakeNode
      readonly pointerType?: string
      readonly pointerId?: number
      readonly button?: number
      readonly isPrimary?: boolean
      readonly clientX?: number
      readonly clientY?: number
    },
  ): void {
    const event = {
      type,
      target: init.target,
      pointerType: init.pointerType ?? "mouse",
      pointerId: init.pointerId ?? 1,
      button: init.button ?? 0,
      isPrimary: init.isPrimary ?? true,
      clientX: init.clientX ?? 0,
      clientY: init.clientY ?? 0,
    } as unknown as PointerEvent
    for (const listener of [...(this.listeners.get(type) ?? [])]) {
      listener(event)
    }
  }
}

describe("useOverlayOutsideDismiss (registerOverlayOutsideDismiss)", () => {
  it("guards nested Dialog(trap-focus) -> Drawer(trap-focus) via O(1) data-nested-dialog-open with 0 document.querySelectorAll calls", () => {
    const doc = new FakeDocument()
    const outsideButton = doc.body.appendChild(
      doc.createElement({ id: "outside" }),
    )
    const dialogPortal = doc.body.appendChild(
      doc.createElement({ attrs: { "data-base-ui-portal": "" } }),
    )
    const dialogPopup = dialogPortal.appendChild(
      doc.createElement({
        id: "dialog-popup",
        attrs: {
          "data-slot": "dialog-content",
          "data-open": "",
          "data-nested-dialog-open": "",
        },
      }),
    )

    const onOpenChange = vi.fn()
    const sub = registerOverlayOutsideDismiss(doc as unknown as Document, {
      popupRef: { current: dialogPopup as unknown as HTMLElement },
      onOpenChange,
    })

    // While inner Drawer(trap-focus) is nested inside Dialog, Base UI marks data-nested-dialog-open.
    doc.dispatchPointer("pointerdown", { target: outsideButton })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(doc.querySelectorAll).not.toHaveBeenCalled()

    // Also guard data-nested-drawer-open
    dialogPopup.removeAttribute("data-nested-dialog-open")
    dialogPopup.setAttribute("data-nested-drawer-open", "")
    doc.dispatchPointer("pointerdown", { target: outsideButton })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(doc.querySelectorAll).not.toHaveBeenCalled()

    // Once inner Drawer closes, outer Dialog dismisses on outside click
    dialogPopup.removeAttribute("data-nested-drawer-open")
    doc.dispatchPointer("pointerdown", { target: outsideButton })
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    const [nextOpen, details] = onOpenChange.mock.calls[0] as [
      boolean,
      OverlayOutsideDismissChangeDetails,
    ]
    expect(nextOpen).toBe(false)
    expect(details.reason).toBe("outside-press")
    expect(doc.querySelectorAll).not.toHaveBeenCalled()

    sub.unregister()
    expect(doc.listeners.get("pointerdown")?.size ?? 0).toBe(0)
  })

  it("guards sibling Dialog(trap-focus) -> Drawer(trap-focus) portals via trailing sibling walk + closest() with 0 document.querySelectorAll calls", () => {
    const doc = new FakeDocument()
    const outsideButton = doc.body.appendChild(
      doc.createElement({ id: "outside" }),
    )
    const dialogPortal = doc.body.appendChild(
      doc.createElement({ attrs: { "data-base-ui-portal": "" } }),
    )
    const dialogPopup = dialogPortal.appendChild(
      doc.createElement({
        id: "dialog-popup",
        attrs: { "data-slot": "dialog-content", "data-open": "" },
      }),
    )
    const siblingDrawerPortal = doc.body.appendChild(
      doc.createElement({ attrs: { "data-base-ui-portal": "" } }),
    )
    const siblingDrawerPopup = siblingDrawerPortal.appendChild(
      doc.createElement({
        id: "drawer-popup",
        attrs: { "data-slot": "drawer-popup", "data-open": "" },
      }),
    )

    const onDismiss = vi.fn()
    const sub = registerOverlayOutsideDismiss(doc as unknown as Document, {
      popupRef: { current: dialogPopup as unknown as HTMLElement },
      onDismiss,
    })

    // Click inside sibling Drawer portal -> exempt
    doc.dispatchPointer("pointerdown", { target: siblingDrawerPopup })
    expect(onDismiss).not.toHaveBeenCalled()

    // Click outside BOTH while sibling Drawer is open -> outer Dialog MUST stay open (Drawer handles first click)
    doc.dispatchPointer("pointerdown", { target: outsideButton })
    expect(onDismiss).not.toHaveBeenCalled()
    expect(doc.querySelectorAll).not.toHaveBeenCalled()

    // Sibling Drawer starts closing (loses data-open) -> next outside click dismisses outer Dialog
    siblingDrawerPopup.removeAttribute("data-open")
    doc.dispatchPointer("pointerdown", { target: outsideButton })
    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(doc.querySelectorAll).not.toHaveBeenCalled()

    sub.unregister()
  })

  it("dismisses stacked trap-focus overlays one layer at a time, defers touch taps within 10px slop, and exempts inline & handle triggers", () => {
    const doc = new FakeDocument()
    const outside = doc.body.appendChild(doc.createElement({ id: "outside" }))
    const inlineTrigger = doc.body.appendChild(
      doc.createElement({ id: "inline-trigger" }),
    )
    const detachedTrigger = doc.body.appendChild(
      doc.createElement({ id: "detached-trigger" }),
    )

    const outerPortal = doc.body.appendChild(
      doc.createElement({ attrs: { "data-base-ui-portal": "" } }),
    )
    const outerPopup = outerPortal.appendChild(
      doc.createElement({ id: "outer-popup", attrs: { "data-open": "" } }),
    )
    const innerPortal = doc.body.appendChild(
      doc.createElement({ attrs: { "data-base-ui-portal": "" } }),
    )
    const innerPopup = innerPortal.appendChild(
      doc.createElement({ id: "inner-popup", attrs: { "data-open": "" } }),
    )

    const handle = createAdaptiveOverlayHandle()
    const cleanupTrigger = handle.registerTrigger("detached-trigger", {
      element: detachedTrigger as unknown as HTMLElement,
    })

    const onOuterDismiss = vi.fn()
    const onInnerDismiss = vi.fn()

    const outerSub = registerOverlayOutsideDismiss(doc as unknown as Document, {
      popupRef: { current: outerPopup as unknown as HTMLElement },
      onDismiss: onOuterDismiss,
      getTriggerElement: () => inlineTrigger as unknown as HTMLElement,
      handle,
    })
    const innerSub = registerOverlayOutsideDismiss(doc as unknown as Document, {
      popupRef: { current: innerPopup as unknown as HTMLElement },
      onDismiss: onInnerDismiss,
    })

    // Clicking inside outer portal dismisses ONLY the inner layer
    doc.dispatchPointer("pointerdown", { target: outerPopup })
    expect(onInnerDismiss).toHaveBeenCalledTimes(1)
    expect(onOuterDismiss).not.toHaveBeenCalled()

    innerSub.unregister()
    innerPortal.remove()

    // Inline and detached triggers are exempt from outside dismissal
    doc.dispatchPointer("pointerdown", { target: inlineTrigger })
    doc.dispatchPointer("pointerdown", { target: detachedTrigger })
    expect(onOuterDismiss).not.toHaveBeenCalled()

    // Touch drag past 10px slop does NOT dismiss
    doc.dispatchPointer("pointerdown", {
      target: outside,
      pointerType: "touch",
      pointerId: 5,
      clientX: 100,
      clientY: 100,
    })
    doc.dispatchPointer("pointermove", {
      target: outside,
      pointerType: "touch",
      pointerId: 5,
      clientX: 100,
      clientY: 120,
    })
    doc.dispatchPointer("pointerup", {
      target: outside,
      pointerType: "touch",
      pointerId: 5,
      clientX: 100,
      clientY: 120,
    })
    expect(onOuterDismiss).not.toHaveBeenCalled()

    // Clean touch tap within 10px slop dismisses on pointerup
    doc.dispatchPointer("pointerdown", {
      target: outside,
      pointerType: "touch",
      pointerId: 6,
      clientX: 100,
      clientY: 100,
    })
    expect(onOuterDismiss).not.toHaveBeenCalled()
    doc.dispatchPointer("pointerup", {
      target: outside,
      pointerType: "touch",
      pointerId: 6,
      clientX: 103,
      clientY: 104,
    })
    expect(onOuterDismiss).toHaveBeenCalledTimes(1)
    expect(doc.querySelectorAll).not.toHaveBeenCalled()

    outerSub.unregister()
    cleanupTrigger()
  })

  it("recognizes a child overlay by its trigger ID even when the parent registered last", () => {
    const doc = new FakeDocument()
    const parent = doc.body.appendChild(doc.createElement())
    const child = doc.body.appendChild(doc.createElement())
    const trigger = parent.appendChild(doc.createElement({ id: "open-child" }))
    const icon = trigger.appendChild(doc.createElement())
    const stale = parent.appendChild(doc.createElement({ id: "old-trigger" }))
    const handle = createAdaptiveOverlayHandle()
    const releaseStale = handle.registerTrigger(stale.id, {
      element: stale as unknown as HTMLElement,
    })
    stale.remove()
    const replacement = parent.appendChild(doc.createElement({ id: stale.id }))
    const releaseTrigger = handle.registerTrigger(trigger.id, { element: null })

    const dismissChild = vi.fn()
    const dismissParent = vi.fn()
    const childSub = registerOverlayOutsideDismiss(doc as unknown as Document, {
      popupRef: { current: child as unknown as HTMLElement },
      handle,
      onDismiss: dismissChild,
    })
    const parentSub = registerOverlayOutsideDismiss(
      doc as unknown as Document,
      {
        popupRef: { current: parent as unknown as HTMLElement },
        onDismiss: dismissParent,
      },
    )

    doc.dispatchPointer("pointerdown", { target: icon })
    expect(dismissChild).not.toHaveBeenCalled()

    // A disconnected explicit element does not transfer ownership to a reused ID.
    doc.dispatchPointer("pointerdown", { target: replacement })
    expect(dismissChild).toHaveBeenCalledTimes(1)
    expect(dismissParent).not.toHaveBeenCalled()

    childSub.unregister()
    parentSub.unregister()
    releaseTrigger()
    releaseStale()
  })

  it("attaches zero document listeners when disablePointerDismissal is true", () => {
    const doc = new FakeDocument()
    const popup = doc.body.appendChild(doc.createElement({ id: "popup" }))

    const sub = registerOverlayOutsideDismiss(doc as unknown as Document, {
      popupRef: { current: popup as unknown as HTMLElement },
      disablePointerDismissal: true,
      onDismiss: vi.fn(),
    })

    expect(doc.listeners.get("pointerdown")?.size ?? 0).toBe(0)
    sub.unregister()
  })
})
