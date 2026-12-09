import { describe, expect, it, vi } from "vitest"

import {
  createNonModalFocusController,
  registerTrapFocusOutsideDismiss,
} from "@/lib/responsive-overlay-focus"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

const DOCUMENT_POSITION_PRECEDING = 2
const DOCUMENT_POSITION_FOLLOWING = 4

interface FakeElementLike extends RealmNode {
  readonly id: string
  readonly attrs: Map<string, string>
  readonly children: FakeElementLike[]
  appendChild<T extends FakeElementLike>(child: T): T
  closest(selector: string): FakeElementLike | null
  compareDocumentPosition(other: FakeElementLike): number
}

interface FakeHTMLElementLike extends FakeElementLike {
  readonly focusCalls: Array<FocusOptions | undefined>
  focus(options?: FocusOptions): void
}

function findClosestAttr(
  start: FakeElementLike,
  selector: string,
): FakeElementLike | null {
  const attrMatch = /^\[([^\]]+)\]$/.exec(selector)
  const attrName = attrMatch?.[1] ?? selector
  let cur: FakeElementLike | null = start
  while (cur !== null) {
    if (cur.attrs.has(attrName)) {
      return cur
    }
    cur = cur.parentElement
  }
  return null
}

class RealmNode {
  parentElement: FakeElementLike | null = null
  ownerDocument: FakeDocument
  isConnected = true

  constructor(ownerDocument: FakeDocument) {
    this.ownerDocument = ownerDocument
  }

  contains(other: unknown): boolean {
    let current = other as RealmNode | null
    while (current !== null && current !== undefined) {
      if (current === this) {
        return true
      }
      current = current.parentElement ?? null
    }
    return false
  }
}

class FakeDocument {
  readonly NodeCtor: new (doc: FakeDocument) => RealmNode
  readonly ElementCtor: new (
    doc: FakeDocument,
    options?: {
      readonly id?: string
      readonly attrs?: Record<string, string>
    },
  ) => FakeElementLike
  readonly HTMLElementCtor: new (
    doc: FakeDocument,
    options?: {
      readonly id?: string
      readonly attrs?: Record<string, string>
    },
  ) => FakeHTMLElementLike
  readonly defaultView: {
    readonly Node: new (doc: FakeDocument) => RealmNode
    readonly Element: new (
      doc: FakeDocument,
      options?: {
        readonly id?: string
        readonly attrs?: Record<string, string>
      },
    ) => FakeElementLike
    readonly HTMLElement: new (
      doc: FakeDocument,
      options?: {
        readonly id?: string
        readonly attrs?: Record<string, string>
      },
    ) => FakeHTMLElementLike
  }
  readonly documentElement: FakeHTMLElementLike
  readonly body: FakeHTMLElementLike
  activeElement: FakeHTMLElementLike | null = null
  private readonly byId = new Map<string, FakeElementLike>()
  private readonly listeners = new Map<string, Set<EventListener>>()

  constructor() {
    class LocalNode extends RealmNode {}
    class LocalElement extends LocalNode implements FakeElementLike {
      readonly id: string
      readonly attrs: Map<string, string>
      readonly children: FakeElementLike[] = []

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
        if (this.id.length > 0) {
          ownerDocument.registerById(this.id, this)
        }
      }

      appendChild<T extends FakeElementLike>(child: T): T {
        child.parentElement = this
        child.ownerDocument = this.ownerDocument
        this.children.push(child)
        return child
      }

      closest(selector: string): FakeElementLike | null {
        return findClosestAttr(this, selector)
      }

      compareDocumentPosition(other: FakeElementLike): number {
        const order = this.ownerDocument.getPreOrder()
        const idxSelf = order.indexOf(this)
        const idxOther = order.indexOf(other)
        if (idxSelf === -1 || idxOther === -1 || idxSelf === idxOther) {
          return 0
        }
        return idxOther > idxSelf
          ? DOCUMENT_POSITION_FOLLOWING
          : DOCUMENT_POSITION_PRECEDING
      }
    }
    class LocalHTMLElement extends LocalElement implements FakeHTMLElementLike {
      readonly focusCalls: Array<FocusOptions | undefined> = []

      focus(options?: FocusOptions): void {
        this.focusCalls.push(options)
        if (this.isConnected) {
          this.ownerDocument.activeElement = this
        }
      }
    }
    this.NodeCtor = LocalNode
    this.ElementCtor = LocalElement
    this.HTMLElementCtor = LocalHTMLElement
    this.defaultView = {
      Node: this.NodeCtor,
      Element: this.ElementCtor,
      HTMLElement: this.HTMLElementCtor,
    }
    this.documentElement = new this.HTMLElementCtor(this)
    this.body = new this.HTMLElementCtor(this)
    this.documentElement.appendChild(this.body)
    this.activeElement = this.body
  }

  createHTMLElement(options?: {
    readonly id?: string
    readonly attrs?: Record<string, string>
  }): FakeHTMLElementLike {
    return new this.HTMLElementCtor(this, options)
  }

  registerById(id: string, element: FakeElementLike): void {
    this.byId.set(id, element)
  }

  getElementById(id: string): FakeElementLike | null {
    return this.byId.get(id) ?? null
  }

  getPreOrder(): FakeElementLike[] {
    const out: FakeElementLike[] = []
    const visit = (node: FakeElementLike) => {
      out.push(node)
      for (const child of node.children) {
        visit(child)
      }
    }
    visit(this.documentElement)
    return out
  }

  addEventListener(type: string, listener: EventListener): void {
    let set = this.listeners.get(type)
    if (set === undefined) {
      set = new Set()
      this.listeners.set(type, set)
    }
    set.add(listener)
  }

  removeEventListener(type: string, listener: EventListener): void {
    const set = this.listeners.get(type)
    if (set !== undefined) {
      set.delete(listener)
      if (set.size === 0) {
        this.listeners.delete(type)
      }
    }
  }

  getListenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0
  }

  dispatch(type: string, event: Record<string, unknown>): void {
    const set = this.listeners.get(type)
    if (set === undefined) {
      return
    }
    for (const listener of [...set]) {
      listener(event as unknown as Event)
    }
  }
}

function createPointerEvent(init: {
  readonly type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel"
  readonly target: RealmNode
  readonly pointerType: "mouse" | "touch" | "pen"
  readonly button?: number
  readonly pointerId?: number
  readonly isPrimary?: boolean
  readonly clientX?: number
  readonly clientY?: number
}) {
  return {
    type: init.type,
    target: init.target,
    pointerType: init.pointerType,
    button: init.button ?? 0,
    pointerId: init.pointerId ?? 1,
    isPrimary: init.isPrimary ?? false,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  }
}

describe("registerTrapFocusOutsideDismiss (F4 nested LIFO ownership & F20 touch/pen gesture gating)", () => {
  it("routes outside presses exclusively to the topmost nested modal='trap-focus' dialog, closes child on parent-portal press, and exempts descendant portals & own triggers", () => {
    const doc = new FakeDocument()
    const pageOutside = doc.body.appendChild(doc.createHTMLElement())

    // Parent trap-focus dialog P
    const parentPortal = doc.body.appendChild(
      doc.createHTMLElement({ attrs: { "data-base-ui-portal": "" } }),
    )
    const parentPopup = parentPortal.appendChild(doc.createHTMLElement())
    const parentInside = parentPopup.appendChild(doc.createHTMLElement())
    const childTrigger = parentPopup.appendChild(doc.createHTMLElement())

    // Child trap-focus dialog C (opened after P)
    const childPortal = doc.body.appendChild(
      doc.createHTMLElement({ attrs: { "data-base-ui-portal": "" } }),
    )
    const childPopup = childPortal.appendChild(doc.createHTMLElement())
    const childInside = childPopup.appendChild(doc.createHTMLElement())

    // Descendant Select/Popover portal opened above C
    const descendantPortal = doc.body.appendChild(
      doc.createHTMLElement({ attrs: { "data-base-ui-portal": "" } }),
    )
    const descendantOption = descendantPortal.appendChild(
      doc.createHTMLElement(),
    )

    const onParentOpenChange = vi.fn()
    const onChildOpenChange = vi.fn()

    const parentSub = registerTrapFocusOutsideDismiss(
      doc as unknown as Document,
      {
        popupRef: { current: parentPopup as unknown as HTMLElement },
        onOpenChange: onParentOpenChange,
      },
    )
    const childSub = registerTrapFocusOutsideDismiss(
      doc as unknown as Document,
      {
        popupRef: { current: childPopup as unknown as HTMLElement },
        getTriggerElement: () => childTrigger as unknown as HTMLElement,
        onOpenChange: onChildOpenChange,
      },
    )

    // Single shared capture listener per document regardless of stack depth
    expect(doc.getListenerCount("pointerdown")).toBe(1)

    // 1. Press inside child popup -> neither dismisses
    doc.dispatch(
      "pointerdown",
      createPointerEvent({
        type: "pointerdown",
        target: childInside,
        pointerType: "mouse",
      }),
    )
    expect(onChildOpenChange).not.toHaveBeenCalled()
    expect(onParentOpenChange).not.toHaveBeenCalled()

    // 2. Press inside descendant Select/Popover portal above child -> neither dismisses
    doc.dispatch(
      "pointerdown",
      createPointerEvent({
        type: "pointerdown",
        target: descendantOption,
        pointerType: "mouse",
      }),
    )
    expect(onChildOpenChange).not.toHaveBeenCalled()
    expect(onParentOpenChange).not.toHaveBeenCalled()

    // 3. Press on child's own trigger (inside parent popup) -> exempts child trigger, neither dismisses
    doc.dispatch(
      "pointerdown",
      createPointerEvent({
        type: "pointerdown",
        target: childTrigger,
        pointerType: "mouse",
      }),
    )
    expect(onChildOpenChange).not.toHaveBeenCalled()
    expect(onParentOpenChange).not.toHaveBeenCalled()

    // 4. Press inside parent P's popup (ancestor portal) -> dismisses child C ONLY, parent P stays open
    doc.dispatch(
      "pointerdown",
      createPointerEvent({
        type: "pointerdown",
        target: parentInside,
        pointerType: "mouse",
      }),
    )
    expect(onChildOpenChange).toHaveBeenCalledTimes(1)
    expect(onChildOpenChange.mock.calls[0]?.[0]).toBe(false)
    expect(onChildOpenChange.mock.calls[0]?.[1]?.reason).toBe("outside-press")
    expect(onParentOpenChange).not.toHaveBeenCalled()

    // 5. Press on page outside both while both are mounted -> dismisses child C ONLY, parent P stays open
    onChildOpenChange.mockClear()
    doc.dispatch(
      "pointerdown",
      createPointerEvent({
        type: "pointerdown",
        target: pageOutside,
        pointerType: "mouse",
      }),
    )
    expect(onChildOpenChange).toHaveBeenCalledTimes(1)
    expect(onParentOpenChange).not.toHaveBeenCalled()

    // 6. After child unregisters, next page press dismisses parent P
    childSub.unregister()
    doc.dispatch(
      "pointerdown",
      createPointerEvent({
        type: "pointerdown",
        target: pageOutside,
        pointerType: "mouse",
      }),
    )
    expect(onParentOpenChange).toHaveBeenCalledTimes(1)

    parentSub.unregister()
    expect(doc.getListenerCount("pointerdown")).toBe(0)
  })

  it("orders simultaneous nested mounts by containment/trigger ancestry and blocks click-through when topmost child disables pointer dismissal", () => {
    const doc = new FakeDocument()
    const pageOutside = doc.body.appendChild(doc.createHTMLElement())

    const parentPortal = doc.body.appendChild(
      doc.createHTMLElement({ attrs: { "data-base-ui-portal": "" } }),
    )
    const parentPopup = parentPortal.appendChild(doc.createHTMLElement())
    const childTrigger = parentPopup.appendChild(doc.createHTMLElement())

    const childPortal = doc.body.appendChild(
      doc.createHTMLElement({ attrs: { "data-base-ui-portal": "" } }),
    )
    const childPopup = childPortal.appendChild(doc.createHTMLElement())

    const onParentOpenChange = vi.fn()
    const onChildOpenChange = vi.fn()

    // Child registers BEFORE parent (mirrors React simultaneous mount effect order!)
    const childSub = registerTrapFocusOutsideDismiss(
      doc as unknown as Document,
      {
        popupRef: { current: childPopup as unknown as HTMLElement },
        getTriggerElement: () => childTrigger as unknown as HTMLElement,
        disablePointerDismissal: true,
        onOpenChange: onChildOpenChange,
      },
    )
    const parentSub = registerTrapFocusOutsideDismiss(
      doc as unknown as Document,
      {
        popupRef: { current: parentPopup as unknown as HTMLElement },
        onOpenChange: onParentOpenChange,
      },
    )

    // Topmost child has disablePointerDismissal=true -> page press must NOT dismiss child OR parent
    doc.dispatch(
      "pointerdown",
      createPointerEvent({
        type: "pointerdown",
        target: pageOutside,
        pointerType: "mouse",
      }),
    )
    expect(onChildOpenChange).not.toHaveBeenCalled()
    expect(onParentOpenChange).not.toHaveBeenCalled()

    // Re-enabling child pointer dismissal routes outside press to child (not parent)
    childSub.update({
      popupRef: { current: childPopup as unknown as HTMLElement },
      getTriggerElement: () => childTrigger as unknown as HTMLElement,
      disablePointerDismissal: false,
      onOpenChange: onChildOpenChange,
    })
    doc.dispatch(
      "pointerdown",
      createPointerEvent({
        type: "pointerdown",
        target: pageOutside,
        pointerType: "mouse",
      }),
    )
    expect(onChildOpenChange).toHaveBeenCalledTimes(1)
    expect(onParentOpenChange).not.toHaveBeenCalled()

    childSub.unregister()
    parentSub.unregister()
  })

  it("defers touch/pen dismissal until pointerup tap without scroll slop, cancels on pointercancel/multi-touch/drag-in, rejects secondary pen buttons, and preserves immediate primary mouse dismissal", () => {
    const doc = new FakeDocument()
    const pageOutside = doc.body.appendChild(doc.createHTMLElement())
    const popup = doc.body.appendChild(doc.createHTMLElement())
    const detachedTrigger = doc.body.appendChild(
      doc.createHTMLElement({ id: "detached-trig" }),
    )
    const handle = createResponsiveOverlayHandle()
    const unregisterTrigger = handle.registerTrigger("detached-trig", {
      element: detachedTrigger as unknown as HTMLElement,
    })

    const onOpenChange = vi.fn()
    const sub = registerTrapFocusOutsideDismiss(doc as unknown as Document, {
      popupRef: { current: popup as unknown as HTMLElement },
      handle,
      onOpenChange,
    })

    try {
      // 1. Touch pointerdown alone does NOT dismiss; dragging > 10px slop (scroll) stays open on pointerup
      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 10,
          isPrimary: true,
          clientX: 100,
          clientY: 100,
        }),
      )
      expect(onOpenChange).not.toHaveBeenCalled()

      doc.dispatch(
        "pointermove",
        createPointerEvent({
          type: "pointermove",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 10,
          isPrimary: true,
          clientX: 100,
          clientY: 120,
        }),
      )
      doc.dispatch(
        "pointerup",
        createPointerEvent({
          type: "pointerup",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 10,
          isPrimary: true,
          clientX: 100,
          clientY: 120,
        }),
      )
      expect(onOpenChange).not.toHaveBeenCalled()

      // 2. Touch pointercancel cancels dismissal
      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 11,
          isPrimary: true,
          clientX: 50,
          clientY: 50,
        }),
      )
      doc.dispatch(
        "pointercancel",
        createPointerEvent({
          type: "pointercancel",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 11,
          isPrimary: true,
        }),
      )
      doc.dispatch(
        "pointerup",
        createPointerEvent({
          type: "pointerup",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 11,
          isPrimary: true,
          clientX: 50,
          clientY: 50,
        }),
      )
      expect(onOpenChange).not.toHaveBeenCalled()

      // 3. Multi-touch (second pointerdown with isPrimary: false) cancels pending tap
      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 12,
          isPrimary: true,
          clientX: 50,
          clientY: 50,
        }),
      )
      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 13,
          isPrimary: false,
          clientX: 80,
          clientY: 80,
        }),
      )
      doc.dispatch(
        "pointerup",
        createPointerEvent({
          type: "pointerup",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 12,
          isPrimary: true,
          clientX: 50,
          clientY: 50,
        }),
      )
      expect(onOpenChange).not.toHaveBeenCalled()

      // 4. Touch tap that lifts inside popup does NOT dismiss
      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 14,
          isPrimary: true,
          clientX: 50,
          clientY: 50,
        }),
      )
      doc.dispatch(
        "pointerup",
        createPointerEvent({
          type: "pointerup",
          target: popup,
          pointerType: "touch",
          pointerId: 14,
          isPrimary: true,
          clientX: 52,
          clientY: 52,
        }),
      )
      expect(onOpenChange).not.toHaveBeenCalled()

      // 5. Secondary pen barrel button (button: 2 or 5) stays open even on full down+up
      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: pageOutside,
          pointerType: "pen",
          button: 2,
          pointerId: 15,
          isPrimary: true,
          clientX: 20,
          clientY: 20,
        }),
      )
      doc.dispatch(
        "pointerup",
        createPointerEvent({
          type: "pointerup",
          target: pageOutside,
          pointerType: "pen",
          button: 2,
          pointerId: 15,
          isPrimary: true,
          clientX: 20,
          clientY: 20,
        }),
      )
      expect(onOpenChange).not.toHaveBeenCalled()

      // 6. Clean outside touch tap (within 10px slop) dismisses on pointerup
      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 16,
          isPrimary: true,
          clientX: 200,
          clientY: 200,
        }),
      )
      doc.dispatch(
        "pointermove",
        createPointerEvent({
          type: "pointermove",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 16,
          isPrimary: true,
          clientX: 204,
          clientY: 203,
        }),
      )
      expect(onOpenChange).not.toHaveBeenCalled()
      doc.dispatch(
        "pointerup",
        createPointerEvent({
          type: "pointerup",
          target: pageOutside,
          pointerType: "touch",
          pointerId: 16,
          isPrimary: true,
          clientX: 204,
          clientY: 203,
        }),
      )
      expect(onOpenChange).toHaveBeenCalledTimes(1)
      expect(onOpenChange.mock.calls[0]?.[1]?.reason).toBe("outside-press")

      // 7. Primary pen tap dismisses on pointerup; detached handle trigger tap stays exempt
      onOpenChange.mockClear()
      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: detachedTrigger,
          pointerType: "pen",
          button: 0,
          pointerId: 17,
          isPrimary: true,
        }),
      )
      doc.dispatch(
        "pointerup",
        createPointerEvent({
          type: "pointerup",
          target: detachedTrigger,
          pointerType: "pen",
          button: 0,
          pointerId: 17,
          isPrimary: true,
        }),
      )
      expect(onOpenChange).not.toHaveBeenCalled()

      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: pageOutside,
          pointerType: "pen",
          button: 0,
          pointerId: 18,
          isPrimary: true,
        }),
      )
      doc.dispatch(
        "pointerup",
        createPointerEvent({
          type: "pointerup",
          target: pageOutside,
          pointerType: "pen",
          button: 0,
          pointerId: 18,
          isPrimary: true,
        }),
      )
      expect(onOpenChange).toHaveBeenCalledTimes(1)

      // 8. Primary mouse button (even synthetic isPrimary: false) dismisses immediately on pointerdown; secondary mouse button ignored
      onOpenChange.mockClear()
      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: pageOutside,
          pointerType: "mouse",
          button: 2,
          isPrimary: false,
        }),
      )
      expect(onOpenChange).not.toHaveBeenCalled()

      doc.dispatch(
        "pointerdown",
        createPointerEvent({
          type: "pointerdown",
          target: pageOutside,
          pointerType: "mouse",
          button: 0,
          isPrimary: false,
        }),
      )
      expect(onOpenChange).toHaveBeenCalledTimes(1)
    } finally {
      sub.unregister()
      unregisterTrigger()
    }
  })
})

describe("createNonModalFocusController (F21 iframe realm & ownerDocument retention, F22 deferred microtask guards)", () => {
  it("recognizes same-origin iframe realm nodes and retains ownerDocument when contentRef unmounts on close commit (F21)", () => {
    const iframeDoc = new FakeDocument()
    const iframeTrigger = iframeDoc.body.appendChild(
      iframeDoc.createHTMLElement(),
    )
    const iframeContent = iframeDoc.body.appendChild(
      iframeDoc.createHTMLElement(),
    )
    const iframeInnerInput = iframeContent.appendChild(
      iframeDoc.createHTMLElement(),
    )
    const iframeOtherControl = iframeDoc.body.appendChild(
      iframeDoc.createHTMLElement(),
    )

    // Focus starts on iframeTrigger before overlay opens
    iframeDoc.activeElement = iframeTrigger
    const contentRef: { current: HTMLElement | null } = {
      current: iframeContent as unknown as HTMLElement,
    }

    const controller = createNonModalFocusController(true, {
      contentRef,
      deferNativeFocus: false,
      preventScroll: true,
    })

    const detach = controller.attachOpenListener()
    // Move focus into iframe content via iframe-realm focusin event
    iframeDoc.activeElement = iframeInnerInput
    iframeDoc.dispatch("focusin", {
      target: iframeInnerInput,
      relatedTarget: iframeTrigger,
    })

    // Simulate same-commit unmount of native content on open: true -> false
    // (contentRef.current becomes null and iframeDoc.activeElement drops to iframeDoc.body)
    detach()
    contentRef.current = null
    iframeDoc.activeElement = iframeDoc.body

    controller.syncOpenTransition(false, true)
    expect(iframeDoc.activeElement).toBe(iframeTrigger)
    expect(iframeTrigger.focusCalls).toEqual([{ preventScroll: true }])

    // Now reopen, move focus inside, then move focus to another iframe control before closing -> must NOT steal focus
    contentRef.current = iframeContent as unknown as HTMLElement
    controller.syncOpenTransition(true, true)
    const detach2 = controller.attachOpenListener()
    iframeDoc.activeElement = iframeInnerInput
    iframeDoc.dispatch("focusin", {
      target: iframeInnerInput,
      relatedTarget: iframeTrigger,
    })
    iframeDoc.activeElement = iframeOtherControl
    detach2()
    contentRef.current = null

    iframeTrigger.focusCalls.length = 0
    controller.syncOpenTransition(false, true)
    expect(iframeDoc.activeElement).toBe(iframeOtherControl)
    expect(iframeTrigger.focusCalls).toHaveLength(0)

    controller.dispose()
  })

  it("cancels deferred native focus restoration when another control receives focus, the overlay reopens, or the hook unmounts before the microtask runs (F22)", async () => {
    const doc = new FakeDocument()
    const trigger = doc.body.appendChild(doc.createHTMLElement())
    const otherControl = doc.body.appendChild(doc.createHTMLElement())
    const content = doc.body.appendChild(doc.createHTMLElement())
    const innerBtn = content.appendChild(doc.createHTMLElement())

    const contentRef: { current: HTMLElement | null } = {
      current: content as unknown as HTMLElement,
    }

    const controller = createNonModalFocusController(true, {
      contentRef,
      deferNativeFocus: true,
      preventScroll: true,
      getFallbackElement: () => trigger as unknown as HTMLElement,
    })

    // 1. Normal deferred close: focus dropped to body -> restores in microtask
    const detach1 = controller.attachOpenListener()
    doc.activeElement = innerBtn
    doc.dispatch("focusin", { target: innerBtn, relatedTarget: trigger })
    detach1()
    contentRef.current = null
    doc.activeElement = doc.body

    controller.syncOpenTransition(false, true)
    expect(doc.activeElement).toBe(doc.body) // deferred, not synchronous
    await Promise.resolve()
    expect(doc.activeElement).toBe(trigger)
    expect(trigger.focusCalls).toEqual([{ preventScroll: true }])

    // 2. Sibling layout effect focuses otherControl after close queues microtask -> microtask MUST NOT steal focus
    trigger.focusCalls.length = 0
    contentRef.current = content as unknown as HTMLElement
    controller.syncOpenTransition(true, true)
    const detach2 = controller.attachOpenListener()
    doc.activeElement = innerBtn
    doc.dispatch("focusin", { target: innerBtn, relatedTarget: trigger })
    detach2()
    contentRef.current = null
    doc.activeElement = doc.body

    controller.syncOpenTransition(false, true)
    // Sibling effect focuses external control before microtask flushes
    otherControl.focus()
    await Promise.resolve()
    expect(doc.activeElement).toBe(otherControl)
    expect(trigger.focusCalls).toHaveLength(0)

    // 3. Overlay reopens before microtask flushes -> stale close microtask MUST bail out
    contentRef.current = content as unknown as HTMLElement
    controller.syncOpenTransition(true, true)
    const detach3 = controller.attachOpenListener()
    doc.activeElement = innerBtn
    doc.dispatch("focusin", { target: innerBtn, relatedTarget: trigger })
    detach3()
    doc.activeElement = doc.body

    controller.syncOpenTransition(false, true)
    controller.syncOpenTransition(true, true)
    await Promise.resolve()
    expect(doc.activeElement).toBe(doc.body)
    expect(trigger.focusCalls).toHaveLength(0)

    // 4. Component unmounts (dispose) before microtask flushes -> stale close microtask MUST bail out
    const detach4 = controller.attachOpenListener()
    doc.activeElement = innerBtn
    doc.dispatch("focusin", { target: innerBtn, relatedTarget: trigger })
    detach4()
    doc.activeElement = doc.body

    controller.syncOpenTransition(false, true)
    controller.dispose()
    await Promise.resolve()
    expect(doc.activeElement).toBe(doc.body)
    expect(trigger.focusCalls).toHaveLength(0)
  })
})
