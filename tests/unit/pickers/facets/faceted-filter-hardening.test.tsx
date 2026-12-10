import { act, useState, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  FacetedFilter,
  FacetedFilterDescription,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterTrigger,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  FacetedFilterViewport,
  createFacetItems,
  useFacetedFilter,
  useFacetedFilterVirtualSync,
  type FacetItemCollection,
  type FacetOption,
  type FacetedFilterContextValue,
} from "@/components/ui/faceted-filter"
import {
  FacetedFilterCore,
  useFacetedFilterBridge,
  type FacetedFilterCoreProps,
} from "@/components/ui/faceted-filter-core"
import type { FacetedFilterInternalBridge } from "@/lib/faceted-filter-helpers"

const ITEMS = createFacetItems([
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
  { value: "c", label: "Gamma" },
  { value: "d", label: "Delta" },
])

interface FakeNode {
  nodeType: number
  tagName?: string
  nodeName: string
  namespaceURI?: string
  ownerDocument: FakeDocument
  parentNode: FakeNode | null
  parentElement: FakeNode | null
  childNodes: FakeNode[]
  firstChild: FakeNode | null
  lastChild: FakeNode | null
  nextSibling: FakeNode | null
  previousSibling: FakeNode | null
  isConnected: boolean
  textContent: string | null
  style: Record<string, string>
  dataset: Record<string, string>
  id: string
  tabIndex: number
  disabled: boolean
  attributesMap: Map<string, string>
  listeners: Map<string, Set<(event: unknown) => void>>
  appendChild: (child: FakeNode) => FakeNode
  insertBefore: (child: FakeNode, ref: FakeNode | null) => FakeNode
  removeChild: (child: FakeNode) => FakeNode
  setAttribute: (name: string, value: string) => void
  getAttribute: (name: string) => string | null
  removeAttribute: (name: string) => void
  hasAttribute: (name: string) => boolean
  getAttributeNames: () => string[]
  addEventListener: (type: string, fn: (event: unknown) => void) => void
  removeEventListener: (type: string, fn: (event: unknown) => void) => void
  contains: (other: unknown) => boolean
  getRootNode: () => FakeDocument
  focus: () => void
  querySelector: (selector: string) => FakeNode | null
  querySelectorAll: (selector: string) => FakeNode[]
  closest: (selector: string) => FakeNode | null
  matches: (selector: string) => boolean
  dispatchEvent: (event: unknown) => boolean
  getBoundingClientRect: () => DOMRect
}

interface FakeDocument {
  nodeType: number
  nodeName: string
  defaultView: unknown
  activeElement: FakeNode | null
  body: FakeNode
  documentElement: FakeNode
  createElement: (tag: string) => FakeNode
  createElementNS: (ns: string, tag: string) => FakeNode
  createTextNode: (text: string) => FakeNode
  createComment: (text: string) => FakeNode
  addEventListener: (type: string, fn: (event: unknown) => void) => void
  removeEventListener: (type: string, fn: (event: unknown) => void) => void
  contains: (other: unknown) => boolean
  getElementById: (id: string) => FakeNode | null
}

function createFakeDomEnv() {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true

  const docListeners = new Map<string, Set<(event: unknown) => void>>()

  const updateSiblings = (parent: FakeNode) => {
    const kids = parent.childNodes
    parent.firstChild = kids[0] ?? null
    parent.lastChild = kids[kids.length - 1] ?? null
    for (let i = 0; i < kids.length; i += 1) {
      const k = kids[i]!
      k.previousSibling = i > 0 ? kids[i - 1]! : null
      k.nextSibling = i < kids.length - 1 ? kids[i + 1]! : null
    }
  }

  const markConnected = (node: FakeNode, connected: boolean) => {
    node.isConnected = connected
    for (const child of node.childNodes) {
      markConnected(child, connected)
    }
  }

  const matchesSimpleSelector = (node: FakeNode, selector: string): boolean => {
    if (node.nodeType !== 1) return false
    const attrMatches = [...selector.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)]
    if (attrMatches.length === 0) {
      return node.tagName?.toLowerCase() === selector.toLowerCase()
    }
    return attrMatches.every(([, attr, expected]) => {
      if (attr === undefined) return false
      const actual = node.getAttribute(attr)
      return expected === undefined ? actual !== null : actual === expected
    })
  }

  const walkElements = (root: FakeNode, out: FakeNode[]) => {
    for (const child of root.childNodes) {
      if (child.nodeType === 1) {
        out.push(child)
        walkElements(child, out)
      }
    }
  }

  class FakeNodeClass {}
  class FakeElementClass extends FakeNodeClass {}
  class FakeHTMLElement extends FakeElementClass {}
  class FakeHTMLButtonElement extends FakeHTMLElement {}
  class FakeHTMLInputElement extends FakeHTMLElement {}

  const createNode = (
    nodeType: number,
    tagOrName: string,
    text = "",
  ): FakeNode => {
    const attrs = new Map<string, string>()
    const listeners = new Map<string, Set<(event: unknown) => void>>()
    let _text = text
    const proto =
      nodeType !== 1
        ? FakeNodeClass.prototype
        : tagOrName.toLowerCase() === "button"
          ? FakeHTMLButtonElement.prototype
          : tagOrName.toLowerCase() === "input"
            ? FakeHTMLInputElement.prototype
            : FakeHTMLElement.prototype
    const node: FakeNode = {
      nodeType,
      tagName: nodeType === 1 ? tagOrName.toUpperCase() : undefined,
      nodeName: nodeType === 1 ? tagOrName.toUpperCase() : tagOrName,
      namespaceURI: nodeType === 1 ? "http://www.w3.org/1999/xhtml" : undefined,
      ownerDocument: null as unknown as FakeDocument,
      parentNode: null,
      parentElement: null,
      childNodes: [],
      firstChild: null,
      lastChild: null,
      nextSibling: null,
      previousSibling: null,
      isConnected: false,
      get textContent() {
        if (nodeType === 3) return _text
        return node.childNodes.map((c) => c.textContent ?? "").join("")
      },
      set textContent(val: string | null) {
        _text = val ?? ""
        if (nodeType === 1) {
          node.childNodes = []
          updateSiblings(node)
        }
      },
      style: {},
      dataset: {},
      get id() {
        return attrs.get("id") ?? ""
      },
      set id(val: string) {
        if (val === "") attrs.delete("id")
        else attrs.set("id", String(val))
      },
      tabIndex: -1,
      get disabled() {
        return attrs.has("disabled")
      },
      set disabled(val: boolean) {
        if (val) attrs.set("disabled", "")
        else attrs.delete("disabled")
      },
      attributesMap: attrs,
      listeners,
      appendChild(child) {
        if (child.parentNode !== null) {
          child.parentNode.removeChild(child)
        }
        child.parentNode = node
        child.parentElement = nodeType === 1 ? node : null
        node.childNodes.push(child)
        updateSiblings(node)
        markConnected(child, node.isConnected)
        return child
      },
      insertBefore(child, ref) {
        if (ref === null) return node.appendChild(child)
        if (child.parentNode !== null) {
          child.parentNode.removeChild(child)
        }
        const idx = node.childNodes.indexOf(ref)
        child.parentNode = node
        child.parentElement = nodeType === 1 ? node : null
        if (idx === -1) node.childNodes.push(child)
        else node.childNodes.splice(idx, 0, child)
        updateSiblings(node)
        markConnected(child, node.isConnected)
        return child
      },
      removeChild(child) {
        const idx = node.childNodes.indexOf(child)
        if (idx !== -1) {
          node.childNodes.splice(idx, 1)
          child.parentNode = null
          child.parentElement = null
          child.nextSibling = null
          child.previousSibling = null
          updateSiblings(node)
          markConnected(child, false)
        }
        return child
      },
      setAttribute(name, value) {
        attrs.set(name, String(value))
      },
      getAttribute(name) {
        return attrs.get(name) ?? null
      },
      removeAttribute(name) {
        attrs.delete(name)
      },
      hasAttribute(name) {
        return attrs.has(name)
      },
      getAttributeNames() {
        return Array.from(attrs.keys())
      },
      addEventListener(type, fn) {
        let set = listeners.get(type)
        if (!set) {
          set = new Set()
          listeners.set(type, set)
        }
        set.add(fn)
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn)
      },
      contains(other) {
        let cur = other as FakeNode | null
        while (cur) {
          if (cur === node) return true
          cur = cur.parentNode
        }
        return false
      },
      getRootNode() {
        return fakeDoc
      },
      focus() {
        fakeDoc.activeElement = node
      },
      querySelector(selector) {
        const all: FakeNode[] = []
        walkElements(node, all)
        return all.find((el) => matchesSimpleSelector(el, selector)) ?? null
      },
      querySelectorAll(selector) {
        const all: FakeNode[] = []
        walkElements(node, all)
        return all.filter((el) => matchesSimpleSelector(el, selector))
      },
      closest(selector) {
        let cur: FakeNode | null = node
        while (cur) {
          if (matchesSimpleSelector(cur, selector)) return cur
          cur = cur.parentElement
        }
        return null
      },
      matches(selector) {
        return matchesSimpleSelector(node, selector)
      },
      dispatchEvent() {
        return true
      },
      getBoundingClientRect: () => ({
        x: 0,
        y: 0,
        width: 100,
        height: 40,
        top: 0,
        left: 0,
        right: 100,
        bottom: 40,
        toJSON: () => ({}),
      }),
    }
    Object.setPrototypeOf(node, proto)
    return node
  }

  const fakeDoc: FakeDocument = {
    nodeType: 9,
    nodeName: "#document",
    defaultView: null,
    activeElement: null,
    body: null as unknown as FakeNode,
    documentElement: null as unknown as FakeNode,
    createElement(tag) {
      const n = createNode(1, tag)
      n.ownerDocument = fakeDoc
      return n
    },
    createElementNS(_ns, tag) {
      const n = createNode(1, tag)
      n.ownerDocument = fakeDoc
      return n
    },
    createTextNode(text) {
      const n = createNode(3, "#text", text)
      n.ownerDocument = fakeDoc
      return n
    },
    createComment(text) {
      const n = createNode(8, "#comment", text)
      n.ownerDocument = fakeDoc
      return n
    },
    addEventListener(type, fn) {
      let set = docListeners.get(type)
      if (!set) {
        set = new Set()
        docListeners.set(type, set)
      }
      set.add(fn)
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn)
    },
    contains(other) {
      return fakeDoc.documentElement.contains(other)
    },
    getElementById(id) {
      const all: FakeNode[] = []
      walkElements(fakeDoc.documentElement, all)
      return all.find((el) => el.id === id) ?? null
    },
  }

  fakeDoc.documentElement = fakeDoc.createElement("html")
  fakeDoc.documentElement.isConnected = true
  fakeDoc.body = fakeDoc.createElement("body")
  fakeDoc.documentElement.appendChild(fakeDoc.body)

  const container = fakeDoc.createElement("div")
  fakeDoc.body.appendChild(container)

  const fakeWin = {
    document: fakeDoc,
    Node: FakeNodeClass,
    Element: FakeElementClass,
    HTMLElement: FakeHTMLElement,
    HTMLButtonElement: FakeHTMLButtonElement,
    HTMLInputElement: FakeHTMLInputElement,
    HTMLIFrameElement: class {},
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({
      matches: false,
      media: "",
      addEventListener() {},
      removeEventListener() {},
      removeListener() {},
    }),
    getComputedStyle: () => ({
      getPropertyValue: () => "",
    }),
    requestAnimationFrame: (cb: FrameRequestCallback) =>
      setTimeout(() => cb(0), 0) as unknown as number,
    cancelAnimationFrame: (id: number) => clearTimeout(id),
  }
  fakeDoc.defaultView = fakeWin

  vi.stubGlobal("window", fakeWin)
  vi.stubGlobal("document", fakeDoc)
  vi.stubGlobal("Node", FakeNodeClass)
  vi.stubGlobal("Element", FakeElementClass)
  vi.stubGlobal("HTMLElement", FakeHTMLElement)
  vi.stubGlobal("HTMLButtonElement", FakeHTMLButtonElement)
  vi.stubGlobal("HTMLInputElement", FakeHTMLInputElement)

  return {
    container: container as unknown as HTMLElement,
    fakeDoc,
    fakeWin,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("FacetedFilter core & trigger hardening (Slice 4A)", () => {
  it("invalidates transient exact-count selection when controlled value or bounds change while open (astra:F13)", async () => {
    const { container } = createFakeDomEnv()
    let latestCtx: FacetedFilterContextValue | null = null
    const onValueChange = vi.fn()

    function Probe() {
      latestCtx = useFacetedFilter()
      return null
    }

    function Harness({
      value,
      minSelection,
      maxSelection,
    }: {
      readonly value: readonly string[]
      readonly minSelection: number
      readonly maxSelection: number
    }) {
      return (
        <FacetedFilterCore
          selectionMode="multiple"
          items={ITEMS}
          value={value}
          onValueChange={onValueChange}
          minSelection={minSelection}
          maxSelection={maxSelection}
          open
          commitMode="immediate"
        >
          <Probe />
        </FacetedFilterCore>
      )
    }

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(
          <Harness value={["a", "b"]} minSelection={2} maxSelection={2} />,
        )
      })
      expect(latestCtx!.state.values).toEqual(["a", "b"])

      // Deselect "b" in exact-count (2/2) immediate mode -> transient ["a"], no commit yet
      await act(async () => {
        latestCtx!.actions.toggle("b")
      })
      expect(latestCtx!.state.values).toEqual(["a"])
      expect(onValueChange).not.toHaveBeenCalled()

      // Parent externally replaces controlled value with ["c", "d"] while inline stays open
      await act(async () => {
        root.render(
          <Harness value={["c", "d"]} minSelection={2} maxSelection={2} />,
        )
      })
      expect(latestCtx!.state.values).toEqual(["c", "d"])

      // Next pick replaces against ["c", "d"], not stale transient ["a"]
      await act(async () => {
        latestCtx!.actions.toggle("d")
      })
      expect(latestCtx!.state.values).toEqual(["c"])

      // Changing bounds while transient is active must also drop stale transient selection
      await act(async () => {
        root.render(
          <Harness value={["c", "d"]} minSelection={3} maxSelection={3} />,
        )
      })
      expect(latestCtx!.state.values).toEqual(["c", "d"])
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("composes consecutive synchronous actions.toggle calls without losing the first update (astra:F14)", async () => {
    const { container } = createFakeDomEnv()
    let latestCtx: FacetedFilterContextValue | null = null
    const onValueChange = vi.fn()

    function Probe() {
      latestCtx = useFacetedFilter()
      return null
    }

    function UncontrolledHarness(
      props: Partial<FacetedFilterCoreProps> & {
        readonly children?: ReactNode
      },
    ) {
      return (
        <FacetedFilterCore
          selectionMode="multiple"
          items={ITEMS}
          defaultValue={[]}
          onValueChange={onValueChange}
          open
          commitMode="immediate"
          {...props}
        >
          <Probe />
        </FacetedFilterCore>
      )
    }

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(<UncontrolledHarness />)
      })

      // Two synchronous toggles in the same event tick must compose to ["a", "b"]
      await act(async () => {
        latestCtx!.actions.toggle("a")
        latestCtx!.actions.toggle("b")
      })
      expect(latestCtx!.state.values).toEqual(["a", "b"])
      expect(onValueChange).toHaveBeenLastCalledWith(["a", "b"])

      // Exact-count (2/2) synchronous transient replace in one tick: toggle("b") -> ["a"], toggle("c") -> commits ["a", "c"]
      onValueChange.mockClear()
      await act(async () => {
        root.render(
          <UncontrolledHarness
            key="exact"
            defaultValue={["a", "b"]}
            minSelection={2}
            maxSelection={2}
          />,
        )
      })
      await act(async () => {
        latestCtx!.actions.toggle("b")
        latestCtx!.actions.toggle("c")
      })
      expect(latestCtx!.state.values).toEqual(["a", "c"])
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenCalledWith(["a", "c"])
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("omits generated aria-label on FacetedFilterTriggerClear when custom visible text children are provided (astra:F28)", () => {
    const defaultIconHtml = renderToString(
      <FacetedFilter title="Status" items={ITEMS} defaultValue={["a"]}>
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear />
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(defaultIconHtml).toContain('aria-label="Clear Status"')

    const customTextHtml = renderToString(
      <FacetedFilter title="Status" items={ITEMS} defaultValue={["a"]}>
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear>Remove filters</FacetedFilterTriggerClear>
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(customTextHtml).toContain(">Remove filters<")
    expect(customTextHtml).not.toContain('aria-label="Clear Status"')

    const explicitAriaHtml = renderToString(
      <FacetedFilter title="Status" items={ITEMS} defaultValue={["a"]}>
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear aria-label="Remove status filters">
            Remove
          </FacetedFilterTriggerClear>
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(explicitAriaHtml).toContain('aria-label="Remove status filters"')
  })

  it("forwards function-form style on FacetedFilterTrigger when custom render is provided (astra:F26)", () => {
    const html = renderToString(
      <FacetedFilter title="Status" items={ITEMS} disabled>
        <FacetedFilterTrigger
          render={<button type="button" data-custom-trigger="" />}
          style={(triggerState) => ({
            opacity: triggerState.disabled ? 0.42 : 1,
          })}
        >
          Status
        </FacetedFilterTrigger>
      </FacetedFilter>,
    )

    expect(html).toContain('data-custom-trigger=""')
    expect(html).toContain("opacity:0.42")
  })

  it("syncs custom function-form render id on FacetedFilterDescription without sticky feedback loops (astra:F27)", async () => {
    const { container, fakeDoc } = createFakeDomEnv()
    const observedPropsIds: Array<string | undefined> = []
    let setCustomIdMode: ((next: boolean) => void) | null = null

    function DescriptionHarness() {
      const [useCustomId, setUseCustomId] = useState(true)
      setCustomIdMode = setUseCustomId
      return (
        <FacetedFilter title="Status" items={ITEMS} open>
          <FacetedFilterTrigger />
          <FacetedFilterDescription
            render={(props) => {
              observedPropsIds.push(props.id)
              return (
                <p {...props} id={useCustomId ? "custom-facet-desc" : props.id}>
                  Filter description
                </p>
              )
            }}
          />
        </FacetedFilter>
      )
    }

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(<DescriptionHarness />)
      })

      const desc = fakeDoc.documentElement.querySelector(
        '[data-faceted-filter-part="description"]',
      )
      expect(desc?.id).toBe("custom-facet-desc")
      // useSyncedRenderElementId detects the custom DOM id and triggers a sync render
      // while useSyncedFallbackRender keeps feeding fallbackId (not "custom-facet-desc")
      // back into the render function to prevent sticky feedback loops.
      expect(observedPropsIds.length).toBeGreaterThanOrEqual(2)
      const fallbackId = observedPropsIds[0]
      expect(fallbackId).toBeTruthy()
      expect(observedPropsIds.every((id) => id === fallbackId)).toBe(true)

      await act(async () => {
        setCustomIdMode?.(false)
      })
      expect(desc?.id).toBe(fallbackId)
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })
})

describe("FacetedFilter keyboard isolation, virtual sync & pagination hardening (Slice 4B)", () => {
  it("isolates portaled and editable descendant Enter events on FacetedFilterList via preventBaseUIHandler without preventDefault (astra:F8)", async () => {
    const { container, fakeDoc } = createFakeDomEnv()
    let capturedListOnKeyDown:
      ((event: Record<string, unknown>) => void) | null = null

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(
          <FacetedFilterInline title="Status" items={ITEMS}>
            <FacetedFilterList
              render={(props) => {
                capturedListOnKeyDown = props.onKeyDown as unknown as (
                  event: Record<string, unknown>,
                ) => void
                return <div {...props} />
              }}
            >
              {(item) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterInline>,
        )
      })

      const listEl = fakeDoc.documentElement.querySelector(
        '[data-slot="faceted-filter-list"]',
      )
      expect(listEl).not.toBeNull()
      expect(capturedListOnKeyDown).toBeTypeOf("function")

      // 1. Portaled target outside listEl DOM containment
      const portaledBtn = fakeDoc.createElement("button")
      fakeDoc.body.appendChild(portaledBtn)
      const portalEvent: Record<string, unknown> = {
        key: "Enter",
        keyCode: 13,
        target: portaledBtn,
        currentTarget: listEl,
        defaultPrevented: false,
        nativeEvent: { isComposing: false, keyCode: 13 },
        preventDefault() {
          portalEvent.defaultPrevented = true
        },
        stopPropagation() {},
      }
      capturedListOnKeyDown!(portalEvent)
      expect(portalEvent.baseUIHandlerPrevented).toBe(true)
      expect(portalEvent.defaultPrevented).toBe(false)

      // 2. Editable descendant inside listEl DOM containment
      const nestedInput = fakeDoc.createElement("input")
      listEl!.appendChild(nestedInput)
      const editableEvent: Record<string, unknown> = {
        key: "Enter",
        keyCode: 13,
        target: nestedInput,
        currentTarget: listEl,
        defaultPrevented: false,
        nativeEvent: { isComposing: false, keyCode: 13 },
        preventDefault() {
          editableEvent.defaultPrevented = true
        },
        stopPropagation() {},
      }
      capturedListOnKeyDown!(editableEvent)
      expect(editableEvent.baseUIHandlerPrevented).toBe(true)
      expect(editableEvent.defaultPrevented).toBe(false)
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("handles Home/End on searchless virtualized list and calls preventBaseUIHandler on virtual keydown for list and input (neon:F5, astra:F7)", async () => {
    const { container, fakeDoc } = createFakeDomEnv()
    const scrollToIndex = vi.fn()
    let capturedListOnKeyDown:
      ((event: Record<string, unknown>) => void) | null = null
    let capturedInputOnKeyDown:
      ((event: Record<string, unknown>) => void) | null = null
    let capturedBridge: FacetedFilterInternalBridge | null = null

    function VirtualHarness({ withInput }: { readonly withInput: boolean }) {
      return (
        <FacetedFilterInline title="Status" items={ITEMS} virtualized>
          <VirtualBody withInput={withInput} />
        </FacetedFilterInline>
      )
    }

    function VirtualBody({ withInput }: { readonly withInput: boolean }) {
      capturedBridge = useFacetedFilterBridge()
      useFacetedFilterVirtualSync({
        leafCount: 100,
        scrollToIndex,
      })
      return (
        <>
          {withInput ? (
            <FacetedFilterInput
              render={(props) => {
                capturedInputOnKeyDown = props.onKeyDown as unknown as (
                  event: Record<string, unknown>,
                ) => void
                return <input {...props} />
              }}
            />
          ) : null}
          <FacetedFilterList
            render={(props) => {
              capturedListOnKeyDown = props.onKeyDown as unknown as (
                event: Record<string, unknown>,
              ) => void
              return <div {...props} />
            }}
          >
            <FacetedFilterItem value="a" index={50}>
              Alpha
            </FacetedFilterItem>
          </FacetedFilterList>
        </>
      )
    }

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(<VirtualHarness withInput={false} />)
      })
      const listEl = fakeDoc.documentElement.querySelector(
        '[data-slot="faceted-filter-list"]',
      )
      expect(listEl).not.toBeNull()
      const syncSpy = vi.spyOn(capturedBridge!, "syncActiveIndex")

      // Searchless Home on listbox must jump to leaf index 0 and call preventBaseUIHandler()
      const homeNative = {
        type: "keydown",
        key: "Home",
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        isComposing: false,
        keyCode: 36,
      }
      const homeEvent: Record<string, unknown> = {
        key: "Home",
        keyCode: 36,
        target: listEl,
        currentTarget: listEl,
        defaultPrevented: false,
        nativeEvent: homeNative,
        preventDefault() {
          homeEvent.defaultPrevented = true
        },
        stopPropagation() {},
      }
      capturedListOnKeyDown!(homeEvent)
      expect(scrollToIndex).toHaveBeenCalledWith(0, "start")
      expect(homeEvent.defaultPrevented).toBe(true)
      expect(homeEvent.baseUIHandlerPrevented).toBe(true)
      // Also verifies astra:F7: jumpToLeafIndex passes exactIndex: true to syncActiveIndex
      expect(syncSpy).toHaveBeenCalledWith(
        0,
        expect.objectContaining({ exactIndex: true }),
      )

      // Searchless End on listbox must jump to leaf index 99
      const endNative = {
        type: "keydown",
        key: "End",
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        isComposing: false,
        keyCode: 35,
      }
      const endEvent: Record<string, unknown> = {
        key: "End",
        keyCode: 35,
        target: listEl,
        currentTarget: listEl,
        defaultPrevented: false,
        nativeEvent: endNative,
        preventDefault() {
          endEvent.defaultPrevented = true
        },
        stopPropagation() {},
      }
      capturedListOnKeyDown!(endEvent)
      expect(scrollToIndex).toHaveBeenCalledWith(99, "end")
      expect(endEvent.baseUIHandlerPrevented).toBe(true)

      // Input virtual keydown (PageDown) must also call preventBaseUIHandler()
      await act(async () => {
        root.render(<VirtualHarness withInput />)
      })
      const inputEl = fakeDoc.documentElement.querySelector("input")
      const pageDownNative = {
        type: "keydown",
        key: "PageDown",
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        isComposing: false,
        keyCode: 34,
      }
      const pageDownEvent: Record<string, unknown> = {
        key: "PageDown",
        keyCode: 34,
        target: inputEl,
        currentTarget: inputEl,
        defaultPrevented: false,
        nativeEvent: pageDownNative,
        preventDefault() {
          pageDownEvent.defaultPrevented = true
        },
        stopPropagation() {},
      }
      capturedInputOnKeyDown!(pageDownEvent)
      expect(pageDownEvent.defaultPrevented).toBe(true)
      expect(pageDownEvent.baseUIHandlerPrevented).toBe(true)
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("re-evaluates non-virtual infinite pagination when sentinel stays continuously visible across short pages (astra:F21)", async () => {
    const { container } = createFakeDomEnv()
    let observerCallback:
      | ((entries: ReadonlyArray<{ readonly isIntersecting: boolean }>) => void)
      | null = null
    class FakeIntersectionObserver {
      constructor(
        cb: (
          entries: ReadonlyArray<{ readonly isIntersecting: boolean }>,
        ) => void,
      ) {
        observerCallback = cb
      }
      observe() {}
      disconnect() {
        observerCallback = null
      }
    }
    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver)

    const onLoadMore = vi.fn()
    const page1 = createFacetItems([
      { value: "a", label: "Alpha" },
      { value: "b", label: "Beta" },
    ])
    const page2 = createFacetItems([
      { value: "a", label: "Alpha" },
      { value: "b", label: "Beta" },
      { value: "c", label: "Gamma" },
    ])

    function InfiniteHarness({
      items,
      isLoadingMore,
      hasMore,
    }: {
      readonly items: FacetItemCollection<FacetOption<string>, string>
      readonly isLoadingMore: boolean
      readonly hasMore: boolean
    }) {
      return (
        <FacetedFilterInline
          title="Status"
          items={items}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          onLoadMore={onLoadMore}
        >
          <FacetedFilterViewport>
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterLoadMore mode="infinite" />
          </FacetedFilterViewport>
        </FacetedFilterInline>
      )
    }

    const root = createRoot(container)
    try {
      // Mount while already loading page 1; sentinel enters view during load
      await act(async () => {
        root.render(<InfiniteHarness items={page1} isLoadingMore hasMore />)
      })
      expect(observerCallback).not.toBeNull()
      await act(async () => {
        observerCallback!([{ isIntersecting: true }])
      })
      expect(onLoadMore).not.toHaveBeenCalled()

      // Page 1 finishes with short list (sentinel never leaves viewport, so no new IO event)
      await act(async () => {
        root.render(
          <InfiniteHarness items={page1} isLoadingMore={false} hasMore />,
        )
      })
      expect(onLoadMore).toHaveBeenCalledTimes(1)

      // Page 2 arrives (count grows 2 -> 3) while sentinel stays continuously visible
      await act(async () => {
        root.render(
          <InfiniteHarness items={page2} isLoadingMore={false} hasMore />,
        )
      })
      expect(onLoadMore).toHaveBeenCalledTimes(2)

      // Zero-growth re-render at count 3 must still be deduplicated (no infinite loop)
      await act(async () => {
        root.render(
          <InfiniteHarness items={page2} isLoadingMore={false} hasMore />,
        )
      })
      expect(onLoadMore).toHaveBeenCalledTimes(2)
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("focuses FacetedFilterInput instead of tabIndex=-1 listbox when keyboard Load More finishes with no new items or !hasMore (neon:F8)", async () => {
    const { container, fakeDoc } = createFakeDomEnv()
    const onLoadMore = vi.fn()

    function LoadMoreHarness({
      hasMore,
      isLoadingMore,
    }: {
      readonly hasMore: boolean
      readonly isLoadingMore: boolean
    }) {
      return (
        <FacetedFilterInline
          title="Status"
          items={ITEMS}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          onLoadMore={onLoadMore}
        >
          <FacetedFilterInput />
          <FacetedFilterViewport>
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterLoadMore />
          </FacetedFilterViewport>
        </FacetedFilterInline>
      )
    }

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(<LoadMoreHarness hasMore isLoadingMore={false} />)
      })

      const inputEl = fakeDoc.documentElement.querySelector(
        '[data-faceted-filter-part="input"]',
      )
      const listEl = fakeDoc.documentElement.querySelector(
        '[data-slot="faceted-filter-list"]',
      )
      const loadMoreBtn = fakeDoc.documentElement.querySelector(
        '[data-slot="faceted-filter-load-more-button"]',
      )
      expect(inputEl).not.toBeNull()
      expect(listEl).not.toBeNull()
      expect(loadMoreBtn).not.toBeNull()

      // Activate Load More via keyboard (React synthetic click on button with detail === 0)
      const reactPropsKey = Object.keys(loadMoreBtn!).find((k) =>
        k.startsWith("__reactProps$"),
      )
      expect(reactPropsKey).toBeTruthy()
      const btnProps = (
        loadMoreBtn as unknown as Record<
          string,
          {
            readonly onKeyDown?: (e: Record<string, unknown>) => void
            readonly onClick?: (e: Record<string, unknown>) => void
          }
        >
      )[reactPropsKey!]!

      await act(async () => {
        btnProps.onKeyDown?.({
          key: "Enter",
          target: loadMoreBtn,
          currentTarget: loadMoreBtn,
          preventDefault() {},
        })
        btnProps.onClick?.({
          detail: 0,
          target: loadMoreBtn,
          currentTarget: loadMoreBtn,
          preventDefault() {},
        })
      })
      expect(onLoadMore).toHaveBeenCalledTimes(1)

      // Pagination starts loading, then completes with 0 new items and hasMore=false
      await act(async () => {
        root.render(<LoadMoreHarness hasMore isLoadingMore />)
      })
      await act(async () => {
        root.render(<LoadMoreHarness hasMore={false} isLoadingMore={false} />)
      })

      expect(fakeDoc.activeElement).toBe(inputEl)
      expect(fakeDoc.activeElement).not.toBe(listEl)
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })
})
