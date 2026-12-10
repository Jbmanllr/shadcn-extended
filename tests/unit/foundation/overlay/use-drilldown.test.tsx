import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Dialog } from "@/components/ui/dialog"
import { Drawer } from "@/components/ui/drawer"
import { Sheet } from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  useDrilldown,
  type UseDrilldownOptions,
  type UseDrilldownResult,
} from "@/hooks/use-drilldown"

interface FakeDomElement {
  readonly nodeType: 1
  readonly nodeName: string
  readonly tagName: string
  readonly attributes: Map<string, string>
  readonly children: FakeDomNode[]
  parentNode: FakeDomElement | null
  namespaceURI: string
  ownerDocument: FakeDocument
  get firstChild(): FakeDomNode | null
  get lastChild(): FakeDomNode | null
  get nextSibling(): FakeDomNode | null
  get previousSibling(): FakeDomNode | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
  getAttribute(name: string): string | null
  appendChild(child: FakeDomNode): FakeDomNode
  insertBefore(child: FakeDomNode, before: FakeDomNode | null): FakeDomNode
  removeChild(child: FakeDomNode): FakeDomNode
  addEventListener(): void
  removeEventListener(): void
}

interface FakeTextNode {
  readonly nodeType: 3
  nodeValue: string
  parentNode: FakeDomElement | null
  ownerDocument: FakeDocument
  get nextSibling(): FakeDomNode | null
  get previousSibling(): FakeDomNode | null
}

type FakeDomNode = FakeDomElement | FakeTextNode

interface FakeDocument {
  readonly nodeType: number
  readonly documentElement: {
    readonly className: string
    readonly style: { readonly length: number }
  }
  readonly defaultView: typeof window
  createElement(tag: string): FakeDomElement
  createTextNode(text: string): FakeTextNode
  addEventListener(): void
  removeEventListener(): void
}

function createFakeElement(
  tag: string,
  ownerDocument: FakeDocument,
): FakeDomElement {
  const children: FakeDomNode[] = []
  const attributes = new Map<string, string>()
  const el: FakeDomElement = {
    nodeType: 1,
    nodeName: tag.toUpperCase(),
    tagName: tag.toUpperCase(),
    attributes,
    children,
    parentNode: null,
    namespaceURI: "http://www.w3.org/1999/xhtml",
    ownerDocument,
    get firstChild() {
      return children[0] ?? null
    },
    get lastChild() {
      return children[children.length - 1] ?? null
    },
    get nextSibling() {
      const p = el.parentNode
      if (p === null) return null
      const idx = p.children.indexOf(el)
      return idx >= 0 && idx + 1 < p.children.length
        ? (p.children[idx + 1] ?? null)
        : null
    },
    get previousSibling() {
      const p = el.parentNode
      if (p === null) return null
      const idx = p.children.indexOf(el)
      return idx > 0 ? (p.children[idx - 1] ?? null) : null
    },
    setAttribute(name, value) {
      attributes.set(name, String(value))
    },
    removeAttribute(name) {
      attributes.delete(name)
    },
    getAttribute(name) {
      return attributes.get(name) ?? null
    },
    appendChild(child) {
      if (child.parentNode !== null) child.parentNode.removeChild(child)
      child.parentNode = el
      children.push(child)
      return child
    },
    insertBefore(child, before) {
      if (child.parentNode !== null) child.parentNode.removeChild(child)
      child.parentNode = el
      if (before === null) {
        children.push(child)
      } else {
        const idx = children.indexOf(before)
        if (idx === -1) children.push(child)
        else children.splice(idx, 0, child)
      }
      return child
    },
    removeChild(child) {
      const idx = children.indexOf(child)
      if (idx !== -1) {
        children.splice(idx, 1)
        child.parentNode = null
      }
      return child
    },
    addEventListener() {},
    removeEventListener() {},
  }
  return el
}

function createFakeDom(): {
  readonly container: FakeDomElement
  readonly restore: () => void
} {
  const prevWindow = globalThis.window
  const prevDocument = globalThis.document
  const prevActEnv = (
    globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT

  class FakeHTMLElement {}
  class FakeHTMLIFrameElement {}

  const fakeWin = {
    HTMLElement: FakeHTMLElement,
    HTMLIFrameElement: FakeHTMLIFrameElement,
  } as unknown as typeof window

  const fakeDoc: FakeDocument = {
    nodeType: 9,
    documentElement: { className: "", style: { length: 0 } },
    defaultView: fakeWin,
    addEventListener() {},
    removeEventListener() {},
    createElement(tag) {
      return createFakeElement(tag, fakeDoc)
    },
    createTextNode(text) {
      const node: FakeTextNode = {
        nodeType: 3,
        nodeValue: text,
        parentNode: null,
        ownerDocument: fakeDoc,
        get nextSibling() {
          const p = node.parentNode
          if (p === null) return null
          const idx = p.children.indexOf(node)
          return idx >= 0 && idx + 1 < p.children.length
            ? (p.children[idx + 1] ?? null)
            : null
        },
        get previousSibling() {
          const p = node.parentNode
          if (p === null) return null
          const idx = p.children.indexOf(node)
          return idx > 0 ? (p.children[idx - 1] ?? null) : null
        },
      }
      return node
    },
  }

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: fakeWin,
  })
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: fakeDoc,
  })
  ;(
    globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true

  return {
    container: fakeDoc.createElement("div"),
    restore() {
      if (prevWindow === undefined) {
        delete (globalThis as unknown as { window?: typeof window }).window
      } else {
        Object.defineProperty(globalThis, "window", {
          configurable: true,
          value: prevWindow,
        })
      }
      if (prevDocument === undefined) {
        delete (globalThis as unknown as { document?: typeof document })
          .document
      } else {
        Object.defineProperty(globalThis, "document", {
          configurable: true,
          value: prevDocument,
        })
      }
      ;(
        globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
    },
  }
}

const cleanups: Array<() => void> = []

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.()
  }
})

function mountHook<TView extends string = string>(
  initialOptions?: UseDrilldownOptions<TView>,
) {
  const dom = createFakeDom()
  const root = createRoot(dom.container as unknown as Element)
  let latest!: UseDrilldownResult<TView>
  let currentOptions = initialOptions

  function Harness({ opts }: { readonly opts?: UseDrilldownOptions<TView> }) {
    latest = useDrilldown<TView>(opts)
    return null
  }

  act(() => {
    root.render(createElement(Harness, { opts: currentOptions }))
  })

  const unmount = () => {
    act(() => {
      root.unmount()
    })
    dom.restore()
  }
  cleanups.push(unmount)

  return {
    get current() {
      return latest
    },
    rerender(nextOptions?: UseDrilldownOptions<TView>) {
      currentOptions = nextOptions
      act(() => {
        root.render(createElement(Harness, { opts: currentOptions }))
      })
    },
  }
}

describe("useDrilldown core hook", () => {
  it("initializes with default root view and supports push, no-op duplicate push, pop, popTo, and reset", () => {
    type View = "root" | "notifications" | "quiet-hours" | "security"
    const onStackChange = vi.fn<(next: readonly View[]) => void>()
    const hook = mountHook<View>({ onStackChange })

    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.currentView).toBe("root")
    expect(hook.current.depth).toBe(0)
    expect(hook.current.canGoBack).toBe(false)
    expect(hook.current.direction).toBe("idle")

    // Popping at root is a no-op returning false
    let popped = true
    act(() => {
      popped = hook.current.pop()
    })
    expect(popped).toBe(false)
    expect(hook.current.stack).toEqual(["root"])
    expect(onStackChange).not.toHaveBeenCalled()

    // Pushing the current view is a no-op
    act(() => {
      hook.current.push("root")
    })
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.direction).toBe("idle")
    expect(onStackChange).not.toHaveBeenCalled()

    // Push two levels deep
    act(() => {
      hook.current.push("notifications")
    })
    expect(hook.current.stack).toEqual(["root", "notifications"])
    expect(hook.current.currentView).toBe("notifications")
    expect(hook.current.depth).toBe(1)
    expect(hook.current.canGoBack).toBe(true)
    expect(hook.current.direction).toBe("forward")
    expect(onStackChange).toHaveBeenLastCalledWith(["root", "notifications"])

    act(() => {
      hook.current.push("quiet-hours")
    })
    expect(hook.current.stack).toEqual(["root", "notifications", "quiet-hours"])
    expect(hook.current.currentView).toBe("quiet-hours")
    expect(hook.current.depth).toBe(2)
    expect(hook.current.direction).toBe("forward")

    // Pop one level
    act(() => {
      popped = hook.current.pop()
    })
    expect(popped).toBe(true)
    expect(hook.current.stack).toEqual(["root", "notifications"])
    expect(hook.current.currentView).toBe("notifications")
    expect(hook.current.depth).toBe(1)
    expect(hook.current.direction).toBe("back")

    // Push again and popTo(0)
    act(() => {
      hook.current.push("security")
    })
    expect(hook.current.depth).toBe(2)

    act(() => {
      hook.current.popTo(0)
    })
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.currentView).toBe("root")
    expect(hook.current.depth).toBe(0)
    expect(hook.current.canGoBack).toBe(false)
    expect(hook.current.direction).toBe("back")

    // Push and reset -> resets to root with idle direction
    act(() => {
      hook.current.push("notifications")
    })
    act(() => {
      hook.current.reset()
    })
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.depth).toBe(0)
    expect(hook.current.direction).toBe("idle")
  })

  it("supports custom defaultView and tracks/consumes trigger elements per pushed level", () => {
    const hook = mountHook<"home" | "level-1" | "level-2">({
      defaultView: "home",
    })
    expect(hook.current.stack).toEqual(["home"])
    expect(hook.current.currentView).toBe("home")

    const triggerA = { id: "trigger-a" } as unknown as HTMLElement
    const triggerB = { id: "trigger-b" } as unknown as HTMLElement

    act(() => {
      hook.current.push("level-1", triggerA)
    })
    act(() => {
      hook.current.push("level-2", triggerB)
    })

    // Pop level-2 -> returns triggerB once then clears
    act(() => {
      hook.current.pop()
    })
    expect(hook.current.consumeReturnFocusElement()).toBe(triggerB)
    expect(hook.current.consumeReturnFocusElement()).toBeNull()

    // Pop level-1 -> returns triggerA once then clears
    act(() => {
      hook.current.pop()
    })
    expect(hook.current.consumeReturnFocusElement()).toBe(triggerA)
    expect(hook.current.consumeReturnFocusElement()).toBeNull()

    // popTo(0) from depth 2 restores level-1's trigger (triggerA)
    act(() => {
      hook.current.push("level-1", triggerA)
      hook.current.push("level-2", triggerB)
    })
    act(() => {
      hook.current.popTo(0)
    })
    expect(hook.current.consumeReturnFocusElement()).toBe(triggerA)
    expect(hook.current.consumeReturnFocusElement()).toBeNull()

    // reset clears saved trigger focus targets
    act(() => {
      hook.current.push("level-1", triggerA)
      hook.current.reset()
    })
    expect(hook.current.consumeReturnFocusElement()).toBeNull()
    expect(hook.current.stack).toEqual(["home"])
  })

  it("supports controlled stack mode without mutating internal stack when parent rejects or owns transitions", () => {
    type View = "root" | "a" | "b"
    let controlledStack: readonly View[] = ["root"]
    const onStackChange = vi.fn((next: readonly View[]) => {
      controlledStack = next
    })

    const hook = mountHook<View>({
      stack: controlledStack,
      onStackChange,
    })

    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.direction).toBe("idle")

    act(() => {
      hook.current.push("a")
    })
    expect(onStackChange).toHaveBeenLastCalledWith(["root", "a"])
    // Controlled prop has not yet been re-rendered with new stack
    expect(hook.current.stack).toEqual(["root"])

    hook.rerender({ stack: controlledStack, onStackChange })
    expect(hook.current.stack).toEqual(["root", "a"])
    expect(hook.current.depth).toBe(1)
    expect(hook.current.direction).toBe("forward")

    act(() => {
      hook.current.pop()
    })
    expect(onStackChange).toHaveBeenLastCalledWith(["root"])
    hook.rerender({ stack: controlledStack, onStackChange })
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.depth).toBe(0)
    expect(hook.current.direction).toBe("back")

    // Empty controlled stack normalizes safely to [defaultView]
    hook.rerender({ defaultView: "root", stack: [], onStackChange })
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.currentView).toBe("root")
  })

  it("bindOverlay intercepts escape-key and close-watcher at depth > 0 via details.cancel(), allows close at depth === 0, forwards outside-press/close-press, and resets on onOpenChangeComplete(false)", () => {
    const hook = mountHook()
    const rawOnOpenChange = vi.fn()
    const rawOnOpenChangeComplete = vi.fn()

    const rawProps = {
      open: true,
      modal: true as const,
      "data-extra": "preserved",
      onOpenChange: rawOnOpenChange,
      onOpenChangeComplete: rawOnOpenChangeComplete,
    }

    // Push 2 levels deep
    act(() => {
      hook.current.push("notifications")
      hook.current.push("quiet-hours")
    })
    expect(hook.current.depth).toBe(2)

    const bound = hook.current.bindOverlay(rawProps)
    expect(bound.open).toBe(true)
    expect(bound.modal).toBe(true)
    expect(bound["data-extra"]).toBe("preserved")

    // Escape at depth 2 cancels overlay close and pops to depth 1
    const cancelEsc = vi.fn()
    act(() => {
      bound.onOpenChange?.(false, { reason: "escape-key", cancel: cancelEsc })
    })
    expect(cancelEsc).toHaveBeenCalledTimes(1)
    expect(rawOnOpenChange).not.toHaveBeenCalled()
    expect(hook.current.stack).toEqual(["root", "notifications"])
    expect(hook.current.depth).toBe(1)

    // CloseWatcher at depth 1 cancels overlay close and pops to depth 0
    const cancelWatcher = vi.fn()
    act(() => {
      bound.onOpenChange?.(false, {
        reason: "close-watcher",
        cancel: cancelWatcher,
      })
    })
    expect(cancelWatcher).toHaveBeenCalledTimes(1)
    expect(rawOnOpenChange).not.toHaveBeenCalled()
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.depth).toBe(0)

    // Escape at depth 0 is NOT intercepted — forwards to overlay root
    const cancelRootEsc = vi.fn()
    act(() => {
      bound.onOpenChange?.(false, {
        reason: "escape-key",
        cancel: cancelRootEsc,
      })
    })
    expect(cancelRootEsc).not.toHaveBeenCalled()
    expect(rawOnOpenChange).toHaveBeenCalledTimes(1)
    expect(rawOnOpenChange).toHaveBeenLastCalledWith(false, {
      reason: "escape-key",
      cancel: cancelRootEsc,
    })

    // Push again and verify outside-press / close-press at depth > 0 are forwarded WITHOUT resetting yet
    act(() => {
      hook.current.push("notifications")
    })
    expect(hook.current.depth).toBe(1)

    const cancelOutside = vi.fn()
    act(() => {
      bound.onOpenChange?.(false, {
        reason: "outside-press",
        cancel: cancelOutside,
      })
    })
    expect(cancelOutside).not.toHaveBeenCalled()
    expect(rawOnOpenChange).toHaveBeenCalledTimes(2)
    // Stack MUST NOT reset before exit animation completes
    expect(hook.current.depth).toBe(1)

    const cancelClosePress = vi.fn()
    act(() => {
      bound.onOpenChange?.(false, {
        reason: "close-press",
        cancel: cancelClosePress,
      })
    })
    expect(cancelClosePress).not.toHaveBeenCalled()
    expect(rawOnOpenChange).toHaveBeenCalledTimes(3)
    expect(hook.current.depth).toBe(1)

    // onOpenChangeComplete(true) must NOT reset
    act(() => {
      bound.onOpenChangeComplete?.(true)
    })
    expect(rawOnOpenChangeComplete).toHaveBeenCalledWith(true)
    expect(hook.current.depth).toBe(1)

    // onOpenChangeComplete(false) forwards and resets to root
    act(() => {
      bound.onOpenChangeComplete?.(false)
    })
    expect(rawOnOpenChangeComplete).toHaveBeenCalledWith(false)
    expect(hook.current.stack).toEqual(["root"])
    expect(hook.current.depth).toBe(0)
    expect(hook.current.direction).toBe("idle")
  })

  it("respects resetOnClose: false when onOpenChangeComplete(false) fires", () => {
    const hook = mountHook({ resetOnClose: false })
    const rawOnOpenChangeComplete = vi.fn()
    const bound = hook.current.bindOverlay({
      onOpenChangeComplete: rawOnOpenChangeComplete,
    })

    act(() => {
      hook.current.push("notifications")
    })
    expect(hook.current.depth).toBe(1)

    act(() => {
      bound.onOpenChangeComplete?.(false)
    })
    expect(rawOnOpenChangeComplete).toHaveBeenCalledWith(false)
    expect(hook.current.stack).toEqual(["root", "notifications"])
    expect(hook.current.depth).toBe(1)
  })

  it("type-checks structurally with useAdaptiveOverlay().root and stock Dialog, Sheet, and Drawer props", () => {
    // Compile-time structural compatibility verification (no runtime mount required)
    const VerifyTypes = () => {
      const overlay = useAdaptiveOverlay({ nativeSurface: "dialog" })
      const drilldown = useDrilldown()
      const boundOverlayRoot = drilldown.bindOverlay(overlay.root)
      const boundRawDialog = drilldown.bindOverlay({
        open: true,
        onOpenChange: (_open: boolean) => {},
      })
      return [
        createElement(Dialog, boundOverlayRoot),
        createElement(Sheet, boundOverlayRoot),
        createElement(Drawer, {
          ...boundOverlayRoot,
          swipeDirection: overlay.drawerSwipeDirection,
        }),
        createElement(Dialog, boundRawDialog),
      ]
    }
    expect(typeof VerifyTypes).toBe("function")
  })
})
