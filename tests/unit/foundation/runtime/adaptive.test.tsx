import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it } from "vitest"

import { Adaptive } from "@/components/ui/adaptive"
import {
  useAdaptiveOverlay,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"

interface FakeDomElement {
  readonly nodeType: 1
  readonly nodeName: string
  readonly tagName: string
  readonly attributes: Map<string, string>
  readonly children: FakeDomNode[]
  parentNode: FakeDomElement | null
  namespaceURI: string
  ownerDocument: FakeDocument
  textContent: string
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
    readonly style: {
      readonly length: number
      readonly cssText: string
      getPropertyValue(prop: string): string
    }
  }
  readonly styleSheets: { readonly length: number }
  readonly defaultView: typeof window
  getElementById(id: string): FakeDomElement | null
  createElement(tag: string): FakeDomElement
  createTextNode(text: string): FakeTextNode
  addEventListener(): void
  removeEventListener(): void
}

function createViewportDom(initialWidthPx = 400): {
  readonly container: FakeDomElement
  readonly setWidth: (widthPx: number) => void
  readonly restore: () => void
} {
  const prevWindow = globalThis.window
  const prevDocument = globalThis.document
  const prevActEnv = (
    globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT

  let widthPx = initialWidthPx
  const queryListeners = new Map<string, Set<() => void>>()

  function evaluateQuery(query: string): boolean {
    const remMatch = /\(min-width:\s*([\d.]+)rem\)/.exec(query)
    if (remMatch !== null) {
      return widthPx >= Number(remMatch[1]) * 16
    }
    const pxMatch = /\(min-width:\s*([\d.]+)px\)/.exec(query)
    if (pxMatch !== null) {
      return widthPx >= Number(pxMatch[1])
    }
    return false
  }

  const matchMedia = (query: string): MediaQueryList => {
    let set = queryListeners.get(query)
    if (set === undefined) {
      set = new Set()
      queryListeners.set(query, set)
    }
    return {
      media: query,
      get matches() {
        return evaluateQuery(query)
      },
      onchange: null,
      addEventListener(_type: string, cb: EventListenerOrEventListenerObject) {
        if (typeof cb === "function") {
          set?.add(cb as () => void)
        }
      },
      removeEventListener(
        _type: string,
        cb: EventListenerOrEventListenerObject,
      ) {
        if (typeof cb === "function") {
          set?.delete(cb as () => void)
        }
      },
      addListener() {},
      removeListener() {},
      dispatchEvent: () => true,
    } as unknown as MediaQueryList
  }

  class FakeHTMLElement {}
  class FakeHTMLIFrameElement {}

  const fakeWin = {
    matchMedia,
    HTMLElement: FakeHTMLElement,
    HTMLIFrameElement: FakeHTMLIFrameElement,
    getComputedStyle: () =>
      ({
        getPropertyValue: () => "",
      }) as unknown as CSSStyleDeclaration,
  } as unknown as typeof window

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
      get textContent() {
        return children
          .map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent))
          .join("")
      },
      set textContent(next: string) {
        for (const c of children) {
          c.parentNode = null
        }
        children.length = 0
        if (next.length > 0) {
          el.appendChild(ownerDocument.createTextNode(next))
        }
      },
      get firstChild() {
        return children[0] ?? null
      },
      get lastChild() {
        return children[children.length - 1] ?? null
      },
      get nextSibling() {
        const p = el.parentNode
        if (p === null) {
          return null
        }
        const idx = p.children.indexOf(el)
        return idx >= 0 && idx + 1 < p.children.length
          ? (p.children[idx + 1] ?? null)
          : null
      },
      get previousSibling() {
        const p = el.parentNode
        if (p === null) {
          return null
        }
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
        if (child.parentNode !== null) {
          child.parentNode.removeChild(child)
        }
        child.parentNode = el
        children.push(child)
        return child
      },
      insertBefore(child, before) {
        if (child.parentNode !== null) {
          child.parentNode.removeChild(child)
        }
        child.parentNode = el
        if (before === null) {
          children.push(child)
        } else {
          const idx = children.indexOf(before)
          if (idx === -1) {
            children.push(child)
          } else {
            children.splice(idx, 0, child)
          }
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

  const fakeDoc: FakeDocument = {
    nodeType: 9,
    documentElement: {
      className: "",
      style: {
        length: 0,
        cssText: "",
        getPropertyValue: () => "",
      },
    },
    styleSheets: { length: 0 },
    defaultView: fakeWin,
    getElementById: () => null,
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
          if (p === null) {
            return null
          }
          const idx = p.children.indexOf(node)
          return idx >= 0 && idx + 1 < p.children.length
            ? (p.children[idx + 1] ?? null)
            : null
        },
        get previousSibling() {
          const p = node.parentNode
          if (p === null) {
            return null
          }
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
    setWidth(nextWidth: number) {
      widthPx = nextWidth
      for (const listeners of queryListeners.values()) {
        for (const listener of [...listeners]) {
          listener()
        }
      }
    },
    restore() {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: prevWindow,
      })
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: prevDocument,
      })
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

describe("<Adaptive overlay={overlay} /> auto-triggered 2-phase S1 withdrawal", () => {
  it("triggers full 2-phase S1 withdrawal at sm and lg with NO responsive option, avoids spurious md swaps, and synthesizes mid-exit close completion", () => {
    const dom = createViewportDom(400)
    const root = createRoot(dom.container as unknown as Element)
    cleanups.push(() => {
      act(() => {
        root.unmount()
      })
      dom.restore()
    })

    const completions: boolean[] = []
    interface BranchSnapshot {
      readonly branch: "base" | "sm" | "lg"
      readonly swapPhase: "idle" | "withdrawing"
      readonly hostGeneration: number
      readonly finalFocusIsFalse: boolean
      readonly swappedAttr: "" | undefined
    }
    const snapshots: BranchSnapshot[] = []
    let latestOverlay!: UseAdaptiveOverlayResult

    function BranchProbe({
      branch,
      overlay,
    }: {
      readonly branch: "base" | "sm" | "lg"
      readonly overlay: UseAdaptiveOverlayResult
    }) {
      snapshots.push({
        branch,
        swapPhase: overlay.swapPhase,
        hostGeneration: overlay.hostGeneration,
        finalFocusIsFalse: overlay.content.finalFocus === false,
        swappedAttr: overlay.content["data-adaptive-swapped"],
      })
      return <span data-branch={branch}>{branch}</span>
    }

    function Harness() {
      const overlay = useAdaptiveOverlay({
        onOpenChangeComplete: (open) => {
          completions.push(open)
        },
      })
      latestOverlay = overlay
      return (
        <Adaptive
          overlay={overlay}
          base={<BranchProbe branch="base" overlay={overlay} />}
          sm={<BranchProbe branch="sm" overlay={overlay} />}
          lg={<BranchProbe branch="lg" overlay={overlay} />}
        />
      )
    }

    act(() => {
      root.render(createElement(Harness))
    })

    expect(dom.container.textContent).toBe("base")
    expect(latestOverlay.hostGeneration).toBe(0)
    expect(latestOverlay.swapPhase).toBe("idle")

    // Idle-closed resize (base -> sm -> base): swaps immediately without withdrawal or hostGeneration bump
    act(() => {
      dom.setWidth(700)
    })
    expect(dom.container.textContent).toBe("sm")
    expect(latestOverlay.hostGeneration).toBe(0)
    expect(snapshots.every((s) => !s.finalFocusIsFalse)).toBe(true)

    act(() => {
      dom.setWidth(400)
    })
    expect(dom.container.textContent).toBe("base")
    expect(latestOverlay.hostGeneration).toBe(0)

    // Open at base and complete open transition
    act(() => {
      latestOverlay.setOpen(true)
    })
    act(() => {
      latestOverlay.root.onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true])

    // 1. Live open swap base (400px) -> sm (700px):
    // must withdraw departing `base` with finalFocus=false BEFORE mounting `sm` with hostGeneration=1 & data-adaptive-swapped
    snapshots.length = 0
    act(() => {
      dom.setWidth(700)
    })
    expect(dom.container.textContent).toBe("sm")
    expect(latestOverlay.hostGeneration).toBe(1)
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBe("")
    expect(latestOverlay.content.finalFocus).not.toBe(false)

    const baseWithdrawalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "base" &&
        s.swapPhase === "withdrawing" &&
        s.finalFocusIsFalse &&
        s.hostGeneration === 0,
    )
    const smArrivalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "sm" &&
        s.swapPhase === "idle" &&
        !s.finalFocusIsFalse &&
        s.hostGeneration === 1 &&
        s.swappedAttr === "",
    )
    expect(baseWithdrawalIdx).toBeGreaterThanOrEqual(0)
    expect(smArrivalIdx).toBeGreaterThan(baseWithdrawalIdx)

    // Incoming host's duplicate open completion is deduplicated
    act(() => {
      latestOverlay.root.onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true])

    // 2. Crossing unconfigured `md` (800px) must NOT fire a spurious swap
    snapshots.length = 0
    act(() => {
      dom.setWidth(800)
    })
    expect(dom.container.textContent).toBe("sm")
    expect(latestOverlay.hostGeneration).toBe(1)
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(snapshots).toEqual([])

    // 3. Live open swap sm (800px) -> lg (1100px): full 2-phase S1 withdrawal -> hostGeneration=2
    snapshots.length = 0
    act(() => {
      dom.setWidth(1100)
    })
    expect(dom.container.textContent).toBe("lg")
    expect(latestOverlay.hostGeneration).toBe(2)
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBe("")

    const smWithdrawalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "sm" &&
        s.swapPhase === "withdrawing" &&
        s.finalFocusIsFalse &&
        s.hostGeneration === 1,
    )
    const lgArrivalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "lg" &&
        s.swapPhase === "idle" &&
        !s.finalFocusIsFalse &&
        s.hostGeneration === 2 &&
        s.swappedAttr === "",
    )
    expect(smWithdrawalIdx).toBeGreaterThanOrEqual(0)
    expect(lgArrivalIdx).toBeGreaterThan(smWithdrawalIdx)

    // 4. Mid-exit swap: start closing on lg (no onOpenChangeComplete(false) yet), then resize to base
    act(() => {
      latestOverlay.setOpen(false)
    })
    expect(latestOverlay.open).toBe(false)
    expect(completions).toEqual([true])

    snapshots.length = 0
    act(() => {
      dom.setWidth(400)
    })
    expect(dom.container.textContent).toBe("base")
    expect(latestOverlay.hostGeneration).toBe(3)
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBeUndefined()
    expect(
      snapshots.some(
        (s) =>
          s.branch === "lg" &&
          s.swapPhase === "withdrawing" &&
          s.finalFocusIsFalse &&
          s.hostGeneration === 2,
      ),
    ).toBe(true)
    // Synthesized exact-once close completion!
    expect(completions).toEqual([true, false])
  })
})
