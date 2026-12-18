// @vitest-environment jsdom
import { Dialog as BaseDialog } from "@base-ui/react/dialog"
import { StrictMode, useRef, type RefCallback } from "react"
import { createPortal } from "react-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  useOverlayOutsideDismiss,
  type OverlayOutsideDismissChangeDetails,
  type UseOverlayOutsideDismissOptions,
} from "@/hooks/use-overlay-outside-dismiss"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

import { createTestRoot, renderHook } from "../../../setup/react-client"

const POINTER_EVENTS = [
  "pointerdown",
  "pointermove",
  "pointerup",
  "pointercancel",
] as const

function dispatchPointer(
  target: Node,
  type: (typeof POINTER_EVENTS)[number],
  init: PointerEventInit = {},
): void {
  const view = target.ownerDocument?.defaultView ?? window
  const event = new view.PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerType: "mouse",
    pointerId: 1,
    button: 0,
    isPrimary: true,
    clientX: 0,
    clientY: 0,
    ...init,
  })
  target.dispatchEvent(event)
}

function isCaptureOption(
  options: boolean | AddEventListenerOptions | undefined,
): boolean {
  if (typeof options === "boolean") {
    return options
  }
  return options?.capture === true
}

function trackCapturePointerListeners(doc: Document) {
  const active = new Map<string, Set<EventListenerOrEventListenerObject>>()
  const origAdd = doc.addEventListener.bind(doc)
  const origRemove = doc.removeEventListener.bind(doc)

  const addSpy = vi
    .spyOn(doc, "addEventListener")
    .mockImplementation((type, listener, options) => {
      if (isCaptureOption(options) && listener !== null) {
        let set = active.get(type)
        if (set === undefined) {
          set = new Set()
          active.set(type, set)
        }
        set.add(listener)
      }
      origAdd(type, listener, options)
    })

  const removeSpy = vi
    .spyOn(doc, "removeEventListener")
    .mockImplementation((type, listener, options) => {
      if (isCaptureOption(options) && listener !== null) {
        active.get(type)?.delete(listener)
      }
      origRemove(type, listener, options)
    })

  return {
    count(type: (typeof POINTER_EVENTS)[number]) {
      return active.get(type)?.size ?? 0
    },
    total() {
      return POINTER_EVENTS.reduce((sum, type) => sum + this.count(type), 0)
    },
    restore() {
      addSpy.mockRestore()
      removeSpy.mockRestore()
    },
  }
}

function requireValue<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Expected ${label} to be present`)
  }
  return value
}

function createIframeDocument(): {
  readonly iframe: HTMLIFrameElement
  readonly doc: Document
} {
  const iframe = document.createElement("iframe")
  document.body.appendChild(iframe)
  const doc = iframe.contentDocument
  if (doc === null) {
    throw new Error("Expected iframe contentDocument in jsdom")
  }
  return { iframe, doc }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("useOverlayOutsideDismiss", () => {
  it("guards nested Dialog(trap-focus) -> Drawer(trap-focus) via O(1) data-nested-*-open with 0 document.querySelectorAll calls", () => {
    const root = createTestRoot()
    const listeners = trackCapturePointerListeners(document)
    const qsaSpy = vi.spyOn(document, "querySelectorAll")
    const onOpenChange =
      vi.fn<
        (open: boolean, details: OverlayOutsideDismissChangeDetails) => void
      >()

    function Harness({
      open,
      nestedAttr,
    }: {
      readonly open: boolean
      readonly nestedAttr:
        "data-nested-dialog-open" | "data-nested-drawer-open" | null
    }) {
      const attachPopup = useOverlayOutsideDismiss({
        open,
        modal: "trap-focus",
        onOpenChange,
      })

      return (
        <div>
          <button type="button" id="outside">
            Outside
          </button>
          <div data-base-ui-portal="">
            <div
              id="dialog-popup"
              ref={attachPopup}
              data-slot="dialog-content"
              data-open=""
              {...(nestedAttr === "data-nested-dialog-open"
                ? { "data-nested-dialog-open": "" }
                : {})}
              {...(nestedAttr === "data-nested-drawer-open"
                ? { "data-nested-drawer-open": "" }
                : {})}
            >
              Dialog body
            </div>
          </div>
        </div>
      )
    }

    root.render(<Harness open nestedAttr="data-nested-dialog-open" />)
    const outsideButton = requireValue(
      root.container.querySelector("#outside"),
      "#outside",
    )
    expect(listeners.count("pointerdown")).toBe(1)

    // While inner Drawer(trap-focus) is nested inside Dialog, Base UI marks data-nested-dialog-open.
    dispatchPointer(outsideButton, "pointerdown")
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(qsaSpy).not.toHaveBeenCalled()

    root.render(<Harness open nestedAttr="data-nested-drawer-open" />)
    dispatchPointer(outsideButton, "pointerdown")
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(qsaSpy).not.toHaveBeenCalled()

    root.render(<Harness open nestedAttr={null} />)
    dispatchPointer(outsideButton, "pointerdown")
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    const [nextOpen, details] = requireValue(
      onOpenChange.mock.calls[0],
      "first onOpenChange call",
    )
    expect(nextOpen).toBe(false)
    expect(details.reason).toBe("outside-press")
    expect(details.isCanceled).toBe(false)
    expect(qsaSpy).not.toHaveBeenCalled()

    root.render(<Harness open={false} nestedAttr={null} />)
    expect(listeners.total()).toBe(0)
  })

  it("guards sibling Dialog(trap-focus) -> Drawer(trap-focus) portals via trailing sibling walk + closest() with 0 document.querySelectorAll calls", () => {
    const root = createTestRoot()
    const listeners = trackCapturePointerListeners(document)
    const qsaSpy = vi.spyOn(document, "querySelectorAll")
    const onDismiss =
      vi.fn<(details: OverlayOutsideDismissChangeDetails) => void>()

    function Harness({ siblingOpen }: { readonly siblingOpen: boolean }) {
      const attachPopup = useOverlayOutsideDismiss({
        open: true,
        modal: "trap-focus",
        onDismiss,
      })

      return (
        <div>
          <button type="button" id="outside">
            Outside
          </button>
          <div data-base-ui-portal="">
            <div
              id="dialog-popup"
              ref={attachPopup}
              data-slot="dialog-content"
              data-open=""
            >
              Outer dialog
            </div>
          </div>
          <div data-base-ui-portal="">
            <div
              id="drawer-popup"
              data-slot="drawer-popup"
              {...(siblingOpen ? { "data-open": "" } : {})}
            >
              Sibling drawer
            </div>
          </div>
        </div>
      )
    }

    root.render(<Harness siblingOpen />)
    const outsideButton = requireValue(
      root.container.querySelector("#outside"),
      "#outside",
    )
    const siblingDrawerPopup = requireValue(
      root.container.querySelector("#drawer-popup"),
      "#drawer-popup",
    )

    dispatchPointer(siblingDrawerPopup, "pointerdown")
    expect(onDismiss).not.toHaveBeenCalled()

    // Click outside BOTH while sibling Drawer is open -> outer Dialog MUST stay open.
    dispatchPointer(outsideButton, "pointerdown")
    expect(onDismiss).not.toHaveBeenCalled()
    expect(qsaSpy).not.toHaveBeenCalled()

    // Sibling Drawer starts closing (loses data-open) -> next outside click dismisses outer Dialog.
    root.render(<Harness siblingOpen={false} />)
    dispatchPointer(outsideButton, "pointerdown")
    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(qsaSpy).not.toHaveBeenCalled()

    root.unmount()
    expect(listeners.total()).toBe(0)
  })

  it("dismisses stacked trap-focus overlays one layer at a time and exempts inline & handle triggers without unnecessary document lookups", () => {
    const root = createTestRoot()
    const listeners = trackCapturePointerListeners(document)
    const qsaSpy = vi.spyOn(document, "querySelectorAll")
    const getByIdSpy = vi.spyOn(document, "getElementById")

    const handle = createAdaptiveOverlayHandle()
    const onOuterDismiss = vi.fn()
    const onInnerDismiss = vi.fn()

    function Harness({ innerOpen }: { readonly innerOpen: boolean }) {
      const inlineTriggerRef = useRef<HTMLButtonElement | null>(null)
      const attachOuter = useOverlayOutsideDismiss({
        open: true,
        modal: "trap-focus",
        onDismiss: onOuterDismiss,
        getTriggerElement: () => inlineTriggerRef.current,
        handle,
      })
      const attachInner = useOverlayOutsideDismiss({
        open: innerOpen,
        modal: "trap-focus",
        onDismiss: onInnerDismiss,
      })

      return (
        <div>
          <button type="button" id="outside">
            Outside
          </button>
          <button type="button" id="inline-trigger" ref={inlineTriggerRef}>
            Inline trigger
          </button>
          <button type="button" id="detached-trigger">
            Detached trigger
          </button>
          <div data-base-ui-portal="">
            <div id="outer-popup" ref={attachOuter} data-open="">
              Outer
            </div>
          </div>
          {innerOpen ? (
            <div data-base-ui-portal="">
              <div id="inner-popup" ref={attachInner} data-open="">
                Inner
              </div>
            </div>
          ) : null}
        </div>
      )
    }

    root.render(<Harness innerOpen />)
    const outside = requireValue(
      root.container.querySelector("#outside"),
      "#outside",
    )
    const inlineTrigger = requireValue(
      root.container.querySelector("#inline-trigger"),
      "#inline-trigger",
    )
    const detachedTrigger = requireValue(
      root.container.querySelector<HTMLElement>("#detached-trigger"),
      "#detached-trigger",
    )
    const outerPopup = requireValue(
      root.container.querySelector("#outer-popup"),
      "#outer-popup",
    )

    const cleanupTrigger = handle.registerTrigger("detached-trigger", {
      element: detachedTrigger,
    })

    try {
      // Pressing outer popup while inner is open dismisses only inner.
      dispatchPointer(outerPopup, "pointerdown")
      expect(onInnerDismiss).toHaveBeenCalledTimes(1)
      expect(onOuterDismiss).not.toHaveBeenCalled()

      root.render(<Harness innerOpen={false} />)
      getByIdSpy.mockClear()

      // ADR-0037: inline trigger matches first with 0 document.getElementById lookups.
      dispatchPointer(inlineTrigger, "pointerdown")
      expect(onOuterDismiss).not.toHaveBeenCalled()
      expect(getByIdSpy).not.toHaveBeenCalled()

      // Handle-registered detached trigger also exempts dismissal.
      dispatchPointer(detachedTrigger, "pointerdown")
      expect(onOuterDismiss).not.toHaveBeenCalled()

      // Pressing outside now dismisses outer.
      dispatchPointer(outside, "pointerdown")
      expect(onOuterDismiss).toHaveBeenCalledTimes(1)
      expect(qsaSpy).not.toHaveBeenCalled()
    } finally {
      cleanupTrigger()
    }

    root.unmount()
    expect(listeners.total()).toBe(0)
  })

  it("defers touch/pen taps within 10px slop, cancels on drag or pointercancel, ignores non-primary/non-left presses, and handles Text-node targets", () => {
    const root = createTestRoot()
    const onDismiss = vi.fn()

    function Harness() {
      const attachPopup = useOverlayOutsideDismiss({
        open: true,
        modal: "trap-focus",
        onDismiss,
      })

      return (
        <div>
          <div id="outside">Outside label</div>
          <div data-base-ui-portal="">
            <div id="popup" ref={attachPopup} data-open="">
              Inside label
            </div>
          </div>
        </div>
      )
    }

    root.render(<Harness />)
    const outside = requireValue(
      root.container.querySelector("#outside"),
      "#outside",
    )
    const outsideText = requireValue(outside.firstChild, "outside text node")
    const popupEl = requireValue(
      root.container.querySelector("#popup"),
      "#popup",
    )
    const insideText = requireValue(popupEl.firstChild, "popup text node")

    // Text node inside popup must not dismiss.
    dispatchPointer(insideText, "pointerdown")
    expect(onDismiss).not.toHaveBeenCalled()

    // Non-left mouse button ignored.
    dispatchPointer(outside, "pointerdown", { button: 2 })
    expect(onDismiss).not.toHaveBeenCalled()

    // Non-primary touch pointer ignored.
    dispatchPointer(outside, "pointerdown", {
      pointerType: "touch",
      pointerId: 2,
      isPrimary: false,
      clientX: 50,
      clientY: 50,
    })
    dispatchPointer(outside, "pointerup", {
      pointerType: "touch",
      pointerId: 2,
      isPrimary: false,
      clientX: 50,
      clientY: 50,
    })
    expect(onDismiss).not.toHaveBeenCalled()

    // Touch drag past 10px slop cancels pending dismissal.
    dispatchPointer(outside, "pointerdown", {
      pointerType: "touch",
      pointerId: 5,
      clientX: 100,
      clientY: 100,
    })
    dispatchPointer(outside, "pointermove", {
      pointerType: "touch",
      pointerId: 5,
      clientX: 100,
      clientY: 120,
    })
    dispatchPointer(outside, "pointerup", {
      pointerType: "touch",
      pointerId: 5,
      clientX: 100,
      clientY: 120,
    })
    expect(onDismiss).not.toHaveBeenCalled()

    // pointercancel clears pending touch press.
    dispatchPointer(outside, "pointerdown", {
      pointerType: "touch",
      pointerId: 6,
      clientX: 100,
      clientY: 100,
    })
    dispatchPointer(outside, "pointercancel", {
      pointerType: "touch",
      pointerId: 6,
      clientX: 100,
      clientY: 100,
    })
    dispatchPointer(outside, "pointerup", {
      pointerType: "touch",
      pointerId: 6,
      clientX: 100,
      clientY: 100,
    })
    expect(onDismiss).not.toHaveBeenCalled()

    // Clean touch tap within 10px slop dismisses on pointerup (not pointerdown).
    dispatchPointer(outside, "pointerdown", {
      pointerType: "touch",
      pointerId: 7,
      clientX: 100,
      clientY: 100,
    })
    expect(onDismiss).not.toHaveBeenCalled()
    dispatchPointer(outside, "pointerup", {
      pointerType: "touch",
      pointerId: 7,
      clientX: 103,
      clientY: 104,
    })
    expect(onDismiss).toHaveBeenCalledTimes(1)

    // Pen tap within 10px slop also defers until pointerup.
    dispatchPointer(outside, "pointerdown", {
      pointerType: "pen",
      pointerId: 8,
      clientX: 20,
      clientY: 20,
    })
    expect(onDismiss).toHaveBeenCalledTimes(1)
    dispatchPointer(outside, "pointerup", {
      pointerType: "pen",
      pointerId: 8,
      clientX: 26,
      clientY: 28,
    })
    expect(onDismiss).toHaveBeenCalledTimes(2)

    // Outside Text node resolves via parentElement and dismisses.
    dispatchPointer(outsideText, "pointerdown")
    expect(onDismiss).toHaveBeenCalledTimes(3)
  })

  it("recognizes a child overlay by trigger ID fallback even when the parent registered last, and never transfers ownership from a disconnected explicit trigger", () => {
    const root = createTestRoot()
    const handle = createAdaptiveOverlayHandle()
    const dismissChild = vi.fn()
    const dismissParent = vi.fn()

    function Harness({ parentOpen }: { readonly parentOpen: boolean }) {
      // Child registers BEFORE parent so parent has a higher stack order.
      const attachChild = useOverlayOutsideDismiss({
        open: true,
        modal: "trap-focus",
        handle,
        onDismiss: dismissChild,
      })
      const attachParent = useOverlayOutsideDismiss({
        open: parentOpen,
        modal: "trap-focus",
        onDismiss: dismissParent,
      })

      return (
        <div>
          <div id="parent-popup" ref={attachParent}>
            <button type="button" id="open-child">
              <span id="open-child-icon">Icon</span>
            </button>
          </div>
          <div id="child-popup" ref={attachChild}>
            Child popup
          </div>
        </div>
      )
    }

    // Register child first (parentOpen=false), then open parent so parent has higher order.
    root.render(<Harness parentOpen={false} />)
    root.render(<Harness parentOpen />)

    const parentPopup = requireValue(
      root.container.querySelector<HTMLElement>("#parent-popup"),
      "#parent-popup",
    )
    const icon = requireValue(
      root.container.querySelector("#open-child-icon"),
      "#open-child-icon",
    )

    const stale = document.createElement("button")
    stale.id = "old-trigger"
    parentPopup.appendChild(stale)
    const releaseStale = handle.registerTrigger(stale.id, { element: stale })
    stale.remove()

    const replacement = document.createElement("button")
    replacement.id = stale.id
    parentPopup.appendChild(replacement)

    // element: null falls back to doc.getElementById("open-child").
    const releaseTrigger = handle.registerTrigger("open-child", {
      element: null,
    })

    try {
      // Clicking inside the child's trigger does not dismiss the child.
      dispatchPointer(icon, "pointerdown")
      expect(dismissChild).not.toHaveBeenCalled()
      expect(dismissParent).not.toHaveBeenCalled()

      // Disconnected explicit element must not transfer ownership to a reused ID.
      dispatchPointer(replacement, "pointerdown")
      expect(dismissChild).toHaveBeenCalledTimes(1)
      expect(dismissParent).not.toHaveBeenCalled()
    } finally {
      releaseTrigger()
      releaseStale()
    }
  })

  it("recognizes a nested descendant popup contained in an ancestor popup even when ancestor registered last", () => {
    const root = createTestRoot()
    const dismissOuter = vi.fn()
    const dismissNested = vi.fn()

    function Harness({ outerOpen }: { readonly outerOpen: boolean }) {
      const attachNested = useOverlayOutsideDismiss({
        open: true,
        onDismiss: dismissNested,
      })
      const attachOuter = useOverlayOutsideDismiss({
        open: outerOpen,
        onDismiss: dismissOuter,
      })

      return (
        <div>
          <button type="button" id="outside">
            Outside
          </button>
          <div id="outer-popup" ref={attachOuter}>
            <div id="nested-popup" ref={attachNested}>
              Nested
            </div>
          </div>
        </div>
      )
    }

    root.render(<Harness outerOpen={false} />)
    root.render(<Harness outerOpen />)

    const outside = requireValue(
      root.container.querySelector("#outside"),
      "#outside",
    )
    dispatchPointer(outside, "pointerdown")
    expect(dismissNested).toHaveBeenCalledTimes(1)
    expect(dismissOuter).not.toHaveBeenCalled()
  })

  it("attaches zero document listeners when disablePointerDismissal is true and clears pending touch presses when toggled on", () => {
    const root = createTestRoot()
    const listeners = trackCapturePointerListeners(document)
    const onDismiss = vi.fn()

    function Harness({
      disablePointerDismissal,
    }: {
      readonly disablePointerDismissal: boolean
    }) {
      const attachPopup = useOverlayOutsideDismiss({
        open: true,
        modal: "trap-focus",
        disablePointerDismissal,
        onDismiss,
      })

      return (
        <div>
          <button type="button" id="outside">
            Outside
          </button>
          <div id="popup" ref={attachPopup}>
            Popup
          </div>
        </div>
      )
    }

    root.render(<Harness disablePointerDismissal />)
    expect(listeners.total()).toBe(0)

    const outside = requireValue(
      root.container.querySelector("#outside"),
      "#outside",
    )
    dispatchPointer(outside, "pointerdown")
    expect(onDismiss).not.toHaveBeenCalled()

    // Enable pointer dismissal, start a touch press, then disable mid-gesture.
    root.render(<Harness disablePointerDismissal={false} />)
    expect(listeners.total()).toBe(4)

    dispatchPointer(outside, "pointerdown", {
      pointerType: "touch",
      pointerId: 11,
      clientX: 40,
      clientY: 40,
    })

    root.render(<Harness disablePointerDismissal />)
    expect(listeners.total()).toBe(0)

    // Re-enabling before pointerup must not dismiss the cleared touch gesture.
    root.render(<Harness disablePointerDismissal={false} />)
    dispatchPointer(outside, "pointerup", {
      pointerType: "touch",
      pointerId: 11,
      clientX: 40,
      clientY: 40,
    })
    expect(onDismiss).not.toHaveBeenCalled()

    root.unmount()
    expect(listeners.total()).toBe(0)
  })

  it("gates listener registration by modal (undefined or 'trap-focus') and enabled toggling", () => {
    const listeners = trackCapturePointerListeners(document)
    const popup = document.createElement("div")
    const outside = document.createElement("button")
    document.body.append(outside, popup)
    const onDismiss = vi.fn()

    try {
      const popupRef = { current: popup }
      const hook = renderHook(
        (options: UseOverlayOutsideDismissOptions) =>
          useOverlayOutsideDismiss(options),
        {
          open: true,
          modal: true,
          popupRef,
          onDismiss,
        },
      )

      // modal: true does NOT attach
      expect(listeners.total()).toBe(0)
      dispatchPointer(outside, "pointerdown")
      expect(onDismiss).not.toHaveBeenCalled()

      // modal: false does NOT attach
      hook.rerender({ open: true, modal: false, popupRef, onDismiss })
      expect(listeners.total()).toBe(0)
      dispatchPointer(outside, "pointerdown")
      expect(onDismiss).not.toHaveBeenCalled()

      // modal: undefined attaches
      hook.rerender({ open: true, modal: undefined, popupRef, onDismiss })
      expect(listeners.total()).toBe(4)
      dispatchPointer(outside, "pointerdown")
      expect(onDismiss).toHaveBeenCalledTimes(1)

      // modal: "trap-focus" attaches
      hook.rerender({ open: true, modal: "trap-focus", popupRef, onDismiss })
      expect(listeners.total()).toBe(4)
      dispatchPointer(outside, "pointerdown")
      expect(onDismiss).toHaveBeenCalledTimes(2)

      // enabled: false detaches cleanly
      hook.rerender({
        open: true,
        modal: "trap-focus",
        enabled: false,
        popupRef,
        onDismiss,
      })
      expect(listeners.total()).toBe(0)
      dispatchPointer(outside, "pointerdown")
      expect(onDismiss).toHaveBeenCalledTimes(2)

      // enabled: true re-attaches
      hook.rerender({
        open: true,
        modal: "trap-focus",
        enabled: true,
        popupRef,
        onDismiss,
      })
      expect(listeners.total()).toBe(4)
      dispatchPointer(outside, "pointerdown")
      expect(onDismiss).toHaveBeenCalledTimes(3)
    } finally {
      outside.remove()
      popup.remove()
    }
  })

  it("updates callbacks, handle, and disablePointerDismissal in place without disturbing LIFO stack order or callback ref identity", () => {
    const root = createTestRoot()
    const handleA = createAdaptiveOverlayHandle()
    const handleB = createAdaptiveOverlayHandle()

    const onOuterOpenChange1 = vi.fn()
    const onOuterOpenChange2 = vi.fn()
    const onOuterDismiss1 = vi.fn()
    const onOuterDismiss2 = vi.fn()
    const onInnerDismiss = vi.fn()
    const capturedOuterRefs: RefCallback<HTMLElement>[] = []

    function Harness({
      innerOpen,
      useUpdatedOuter,
      outerDisabled,
    }: {
      readonly innerOpen: boolean
      readonly useUpdatedOuter: boolean
      readonly outerDisabled: boolean
    }) {
      const attachOuter = useOverlayOutsideDismiss({
        open: true,
        modal: "trap-focus",
        disablePointerDismissal: outerDisabled,
        handle: useUpdatedOuter ? handleB : handleA,
        onOpenChange: useUpdatedOuter ? onOuterOpenChange2 : onOuterOpenChange1,
        onDismiss: useUpdatedOuter ? onOuterDismiss2 : onOuterDismiss1,
      })
      capturedOuterRefs.push(attachOuter)

      const attachInner = useOverlayOutsideDismiss({
        open: innerOpen,
        modal: "trap-focus",
        onDismiss: onInnerDismiss,
      })

      return (
        <div>
          <button type="button" id="outside">
            Outside
          </button>
          <button type="button" id="trigger-b">
            Trigger B
          </button>
          <div data-base-ui-portal="">
            <div id="outer-popup" ref={attachOuter} data-open="">
              Outer
            </div>
          </div>
          {innerOpen ? (
            <div data-base-ui-portal="">
              <div id="inner-popup" ref={attachInner} data-open="">
                Inner
              </div>
            </div>
          ) : null}
        </div>
      )
    }

    root.render(
      <Harness innerOpen useUpdatedOuter={false} outerDisabled={false} />,
    )
    const outside = requireValue(
      root.container.querySelector("#outside"),
      "#outside",
    )
    const triggerB = requireValue(
      root.container.querySelector<HTMLElement>("#trigger-b"),
      "#trigger-b",
    )
    const releaseB = handleB.registerTrigger("trigger-b", { element: triggerB })

    try {
      // Mutate outer config live (disable -> re-enable, new callbacks & handle) while inner is still open.
      root.render(<Harness innerOpen useUpdatedOuter outerDisabled />)
      root.render(<Harness innerOpen useUpdatedOuter outerDisabled={false} />)

      // Callback ref stays referentially stable across re-renders.
      expect(capturedOuterRefs.length).toBeGreaterThanOrEqual(3)
      expect(capturedOuterRefs[1]).toBe(capturedOuterRefs[0])
      expect(capturedOuterRefs[2]).toBe(capturedOuterRefs[0])

      // Inner MUST still be topmost in LIFO order.
      dispatchPointer(outside, "pointerdown")
      expect(onInnerDismiss).toHaveBeenCalledTimes(1)
      expect(onOuterDismiss1).not.toHaveBeenCalled()
      expect(onOuterDismiss2).not.toHaveBeenCalled()

      // Once inner closes, outer uses the updated handle and updated callbacks.
      root.render(
        <Harness innerOpen={false} useUpdatedOuter outerDisabled={false} />,
      )
      dispatchPointer(triggerB, "pointerdown")
      expect(onOuterDismiss2).not.toHaveBeenCalled()
      expect(onOuterOpenChange2).not.toHaveBeenCalled()

      dispatchPointer(outside, "pointerdown")
      expect(onOuterOpenChange1).not.toHaveBeenCalled()
      expect(onOuterDismiss1).not.toHaveBeenCalled()
      expect(onOuterOpenChange2).toHaveBeenCalledTimes(1)
      expect(onOuterDismiss2).toHaveBeenCalledTimes(1)
    } finally {
      releaseB()
    }
  })

  it("migrates listeners to an iframe ownerDocument via the returned callback ref with Base UI Dialog.Portal (0 extra parent renders) and cleans up cleanly", () => {
    const root = createTestRoot()
    const { iframe, doc: iframeDoc } = createIframeDocument()
    const hostListeners = trackCapturePointerListeners(document)
    const iframeListeners = trackCapturePointerListeners(iframeDoc)

    const iframeOutside = iframeDoc.createElement("button")
    iframeOutside.textContent = "Iframe outside"
    iframeDoc.body.appendChild(iframeOutside)

    const onOpenChange =
      vi.fn<
        (open: boolean, details: OverlayOutsideDismissChangeDetails) => void
      >()
    let parentRenderCount = 0

    function Harness({
      open,
      enabled = true,
    }: {
      readonly open: boolean
      readonly enabled?: boolean
    }) {
      parentRenderCount += 1
      const attachPopup = useOverlayOutsideDismiss({
        open,
        enabled,
        modal: "trap-focus",
        onOpenChange,
      })

      return (
        <BaseDialog.Root open={open} modal="trap-focus">
          <BaseDialog.Portal container={iframeDoc.body}>
            <BaseDialog.Popup ref={attachPopup} id="iframe-dialog-popup">
              <BaseDialog.Title>Iframe dialog</BaseDialog.Title>
              <span>Iframe dialog text</span>
            </BaseDialog.Popup>
          </BaseDialog.Portal>
        </BaseDialog.Root>
      )
    }

    try {
      root.render(<Harness open />)

      // 0 extra parent re-renders triggered by FloatingPortal mount + ref migration.
      expect(parentRenderCount).toBe(1)

      const popup = requireValue(
        iframeDoc.getElementById("iframe-dialog-popup"),
        "#iframe-dialog-popup",
      )
      expect(popup.ownerDocument).toBe(iframeDoc)

      // Listeners migrated cleanly from host document -> iframeDoc.
      expect(hostListeners.total()).toBe(0)
      const activeWithHook = iframeListeners.total()
      expect(activeWithHook).toBeGreaterThanOrEqual(4)

      // Cross-realm inside element and Text node do NOT dismiss.
      const insideSpan = requireValue(popup.querySelector("span"), "popup span")
      const insideSpanText = requireValue(
        insideSpan.firstChild,
        "popup span text",
      )
      dispatchPointer(insideSpan, "pointerdown")
      dispatchPointer(insideSpanText, "pointerdown")
      expect(onOpenChange).not.toHaveBeenCalled()

      // Cross-realm outside element and Text node dismiss.
      dispatchPointer(iframeOutside, "pointerdown")
      expect(onOpenChange).toHaveBeenCalledTimes(1)
      expect(onOpenChange.mock.calls[0]?.[0]).toBe(false)
      expect(onOpenChange.mock.calls[0]?.[1].reason).toBe("outside-press")

      const iframeOutsideText = requireValue(
        iframeOutside.firstChild,
        "iframe outside text",
      )
      dispatchPointer(iframeOutsideText, "pointerdown")
      expect(onOpenChange).toHaveBeenCalledTimes(2)

      // Disabling the hook while BaseDialog stays open removes exactly its 4 capture listeners.
      root.render(<Harness open enabled={false} />)
      expect(hostListeners.total()).toBe(0)
      expect(iframeListeners.total()).toBe(activeWithHook - 4)
      dispatchPointer(iframeOutside, "pointerdown")
      expect(onOpenChange).toHaveBeenCalledTimes(2)

      // Re-enabling restores exactly the 4 capture listeners on iframeDoc.
      root.render(<Harness open enabled />)
      expect(hostListeners.total()).toBe(0)
      expect(iframeListeners.total()).toBe(activeWithHook)

      // Closing must unregister the migrated iframe subscription (0 leaked listeners).
      root.render(<Harness open={false} />)
      expect(hostListeners.total()).toBe(0)
      expect(iframeListeners.total()).toBe(0)

      // Re-opening and unmounting while open must also leave 0 leaked listeners.
      root.render(<Harness open />)
      expect(hostListeners.total()).toBe(0)
      expect(iframeListeners.total()).toBe(activeWithHook)

      root.unmount()
      expect(hostListeners.total()).toBe(0)
      expect(iframeListeners.total()).toBe(0)
    } finally {
      root.unmount()
      iframe.remove()
    }
  })

  it("migrates popupRef-only callers across documents on parent re-render without leaking host or iframe listeners", () => {
    const root = createTestRoot()
    const { iframe, doc: iframeDoc } = createIframeDocument()
    const hostListeners = trackCapturePointerListeners(document)
    const iframeListeners = trackCapturePointerListeners(iframeDoc)

    const iframeOutside = iframeDoc.createElement("button")
    iframeOutside.textContent = "Iframe outside"
    iframeDoc.body.appendChild(iframeOutside)

    const onDismiss = vi.fn()

    function Harness({
      portalReady,
      tick,
    }: {
      readonly portalReady: boolean
      readonly tick: number
    }) {
      const popupRef = useRef<HTMLDivElement | null>(null)
      useOverlayOutsideDismiss({
        open: true,
        modal: "trap-focus",
        popupRef,
        onDismiss,
      })

      return (
        <div data-tick={tick}>
          {portalReady
            ? createPortal(
                <div ref={popupRef} id="late-iframe-popup">
                  Portaled popup
                </div>,
                iframeDoc.body,
              )
            : null}
        </div>
      )
    }

    try {
      // Commit 1: popupRef.current === null -> falls back to host document.
      root.render(<Harness portalReady={false} tick={0} />)
      expect(hostListeners.total()).toBe(4)
      expect(iframeListeners.total()).toBe(0)

      // Commit 2: portal mounts into iframeDoc -> migrates off host document onto iframeDoc.
      root.render(<Harness portalReady tick={1} />)
      expect(hostListeners.total()).toBe(0)
      expect(iframeListeners.total()).toBe(4)

      const popup = requireValue(
        iframeDoc.getElementById("late-iframe-popup"),
        "#late-iframe-popup",
      )
      dispatchPointer(popup, "pointerdown")
      expect(onDismiss).not.toHaveBeenCalled()

      dispatchPointer(iframeOutside, "pointerdown")
      expect(onDismiss).toHaveBeenCalledTimes(1)

      // Same-document re-render keeps subscription on iframeDoc cleanly.
      root.render(<Harness portalReady tick={2} />)
      expect(hostListeners.total()).toBe(0)
      expect(iframeListeners.total()).toBe(4)

      root.unmount()
      expect(hostListeners.total()).toBe(0)
      expect(iframeListeners.total()).toBe(0)
    } finally {
      root.unmount()
      iframe.remove()
    }
  })

  it("survives React StrictMode double-effect mounts without duplicating or leaking iframe listeners", () => {
    const root = createTestRoot()
    const { iframe, doc: iframeDoc } = createIframeDocument()
    const hostListeners = trackCapturePointerListeners(document)
    const iframeListeners = trackCapturePointerListeners(iframeDoc)

    const iframeOutside = iframeDoc.createElement("button")
    iframeDoc.body.appendChild(iframeOutside)
    const onDismiss = vi.fn()

    function Harness() {
      const attachPopup = useOverlayOutsideDismiss({
        open: true,
        modal: "trap-focus",
        onDismiss,
      })

      return createPortal(
        <div ref={attachPopup} id="strict-iframe-popup">
          Strict popup
        </div>,
        iframeDoc.body,
      )
    }

    try {
      root.render(
        <StrictMode>
          <Harness />
        </StrictMode>,
      )

      expect(hostListeners.total()).toBe(0)
      expect(iframeListeners.total()).toBe(4)

      dispatchPointer(iframeOutside, "pointerdown")
      expect(onDismiss).toHaveBeenCalledTimes(1)

      root.unmount()
      expect(hostListeners.total()).toBe(0)
      expect(iframeListeners.total()).toBe(0)
    } finally {
      root.unmount()
      iframe.remove()
    }
  })

  it("skips onDismiss when onOpenChange cancels details on outside press", () => {
    const popup = document.createElement("div")
    const outside = document.createElement("button")
    document.body.append(popup, outside)
    const onOpenChange = vi.fn(
      (_open: boolean, details: { cancel: () => void }) => {
        details.cancel()
      },
    )
    const onDismiss = vi.fn()

    const root = createTestRoot()
    try {
      function Harness() {
        useOverlayOutsideDismiss({
          open: true,
          modal: "trap-focus",
          popupRef: { current: popup },
          onOpenChange,
          onDismiss,
        })
        return null
      }

      root.render(<Harness />)
      dispatchPointer(outside, "pointerdown")
      expect(onOpenChange).toHaveBeenCalledTimes(1)
      expect(onDismiss).not.toHaveBeenCalled()
    } finally {
      root.unmount()
      popup.remove()
      outside.remove()
    }
  })
})
