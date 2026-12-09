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
import { sheetFiltersSurface } from "@/components/ui/sheet-filters-surface"
import {
  SysthemeFacetedFilter,
  SysthemeFacetedFilterContent,
  SysthemeFacetedFilterInput,
  SysthemeFacetedFilterItem,
  SysthemeFacetedFilterList,
  SysthemeFacetedFilterTrigger,
  SysthemeFacetedFilterTriggerClear,
  SysthemeFacetedFilterTriggerGroup,
  type SysthemeFacetedFilterContentProps,
} from "@/components/ui/systheme-faceted-filter"
import {
  SysthemeFilters,
  SysthemeFiltersClear,
  SysthemeFiltersContent,
  SysthemeFiltersCount,
  SysthemeFiltersFooter,
  SysthemeFiltersItem,
  SysthemeFiltersList,
  SysthemeFiltersReset,
  useResponsiveFilters,
  type ResponsiveFiltersContextValue,
} from "@/components/ui/systheme-filters"
import {
  DrilldownProvider,
  useOptionalDrilldownStore,
  type DrilldownStore,
} from "@/components/ui/responsive-drilldown"
import type { FacetedFilterInternalBridge } from "@/lib/faceted-filter-helpers"
import {
  ResponsiveFiltersProvider,
  extractDeclarativeSliceConstraints,
  type HubFacetShellProps,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"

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

describe("SysthemeFacetedFilter & SysthemeFilters hardening (Step 5)", () => {
  it("clears committed values directly from closed TriggerClear on staged surfaces and locks TriggerClear while staged overlay is open (neon:F1)", async () => {
    const { container, fakeDoc } = createFakeDomEnv()
    const onValueChange = vi.fn()
    let latestCtx: FacetedFilterContextValue | null = null

    function StateProbe() {
      latestCtx = useFacetedFilter()
      return null
    }

    function StagedHarness({ open }: { readonly open: boolean }) {
      return (
        <SysthemeFacetedFilter
          title="Status"
          items={ITEMS}
          defaultValue={["a", "b"]}
          onValueChange={onValueChange}
          responsive={{ base: "popover" }}
          commitMode="staged"
          open={open}
        >
          <StateProbe />
          <SysthemeFacetedFilterTriggerGroup>
            <SysthemeFacetedFilterTrigger />
            <SysthemeFacetedFilterTriggerClear />
          </SysthemeFacetedFilterTriggerGroup>
        </SysthemeFacetedFilter>
      )
    }

    const root = createRoot(container)
    try {
      // 1. Open non-modal staged overlay: TriggerClear must be rendered (committed is non-empty)
      //    AND disabled/locked even if Staged Draft is cleared to [].
      await act(async () => {
        root.render(<StagedHarness open />)
      })
      const openClearBtn = fakeDoc.documentElement.querySelector(
        '[data-slot="faceted-filter-trigger-clear"]',
      )
      expect(openClearBtn).not.toBeNull()
      expect(openClearBtn?.disabled).toBe(true)

      // Clear draft while open: committedValues stays ["a", "b"], TriggerClear must STAY visible & locked
      await act(async () => {
        latestCtx!.actions.clear()
      })
      expect(latestCtx!.state.values).toEqual([])
      expect(latestCtx!.state.committedValues).toEqual(["a", "b"])
      const stillVisibleOpenClearBtn = fakeDoc.documentElement.querySelector(
        '[data-slot="faceted-filter-trigger-clear"]',
      )
      expect(stillVisibleOpenClearBtn).not.toBeNull()
      expect(stillVisibleOpenClearBtn?.disabled).toBe(true)

      // 2. Closed staged overlay: TriggerClear is enabled and clicking it commits [] immediately
      //    with onValueChange([]), updates committedValues to [], and leaves zero dirty draft.
      await act(async () => {
        root.render(<StagedHarness open={false} />)
      })
      const closedClearBtn = fakeDoc.documentElement.querySelector(
        '[data-slot="faceted-filter-trigger-clear"]',
      )
      expect(closedClearBtn).not.toBeNull()
      expect(closedClearBtn?.disabled).toBe(false)

      const reactPropsKey = Object.keys(closedClearBtn!).find((k) =>
        k.startsWith("__reactProps$"),
      )
      const btnProps = (
        closedClearBtn as unknown as Record<
          string,
          { readonly onClick?: (e: Record<string, unknown>) => void }
        >
      )[reactPropsKey!]!

      await act(async () => {
        btnProps.onClick?.({
          defaultPrevented: false,
          currentTarget: closedClearBtn,
          target: closedClearBtn,
          preventDefault() {},
        })
      })

      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenCalledWith([])
      expect(latestCtx!.state.committedValues).toEqual([])
      expect(latestCtx!.state.values).toEqual([])
      expect(
        fakeDoc.documentElement.querySelector(
          '[data-slot="faceted-filter-trigger-clear"]',
        ),
      ).toBeNull()
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("runs resetInputOnClose in hub-adapted Drawer/Sheet mode when active facet closes (astra:F20)", async () => {
    const { container } = createFakeDomEnv()
    const onInputValueChange = vi.fn()
    let latestCtx: FacetedFilterContextValue | null = null

    function StateProbe() {
      latestCtx = useFacetedFilter()
      return null
    }

    function createHub(activeFacet: string | null) {
      const value = { status: ["a"] }
      const PassthroughShell = (shellProps: HubFacetShellProps) => (
        <section data-mock-shell="">{shellProps.children}</section>
      )
      return {
        state: {
          value,
          committedValue: value,
          resetValue: { status: [] },
          mode: "staged" as const,
          isDirty: false,
          isEmpty: false,
          canCommit: true,
          canClear: true,
          canReset: true,
          activeCount: 1,
          committedActiveCount: 1,
          surface: "sheet" as ResponsiveFiltersSurface,
          edge: "right" as const,
          open: true,
          activeFacet,
        },
        actions: {
          setFilter: vi.fn(),
          clearFilter: vi.fn(),
          resetFilter: vi.fn(),
          discardFilter: vi.fn(),
          commit: vi.fn(() => true),
          clearAll: vi.fn(),
          resetAll: vi.fn(),
          discardAll: vi.fn(),
          cancel: vi.fn(),
          openFacet: vi.fn(),
          closeFacet: vi.fn(),
          registerSliceConstraint: vi.fn(() => () => {}),
        },
        meta: {
          HubFacetShell: PassthroughShell,
          hasHubState: true,
          emptyFilters: { status: [] },
          resetFilters: { status: [] },
          dismissPolicy: "discard" as const,
        },
      }
    }

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(
          <ResponsiveFiltersProvider value={createHub("status")}>
            <SysthemeFacetedFilter
              name="status"
              title="Status"
              items={ITEMS}
              onInputValueChange={onInputValueChange}
            >
              <StateProbe />
              <SysthemeFacetedFilterContent>
                <SysthemeFacetedFilterInput />
                <SysthemeFacetedFilterList>
                  {(item) => (
                    <SysthemeFacetedFilterItem
                      key={item.value}
                      value={item.value}
                    >
                      {item.label}
                    </SysthemeFacetedFilterItem>
                  )}
                </SysthemeFacetedFilterList>
              </SysthemeFacetedFilterContent>
            </SysthemeFacetedFilter>
          </ResponsiveFiltersProvider>,
        )
      })

      await act(async () => {
        latestCtx!.actions.setInputValue("alp", "input-change")
      })
      expect(latestCtx!.state.inputValue).toBe("alp")
      onInputValueChange.mockClear()

      // Closing the active hub facet must reset the search query with reason "close-reset"
      await act(async () => {
        root.render(
          <ResponsiveFiltersProvider value={createHub(null)}>
            <SysthemeFacetedFilter
              name="status"
              title="Status"
              items={ITEMS}
              onInputValueChange={onInputValueChange}
            >
              <StateProbe />
              <SysthemeFacetedFilterContent>
                <SysthemeFacetedFilterInput />
                <SysthemeFacetedFilterList>
                  {(item) => (
                    <SysthemeFacetedFilterItem
                      key={item.value}
                      value={item.value}
                    >
                      {item.label}
                    </SysthemeFacetedFilterItem>
                  )}
                </SysthemeFacetedFilterList>
              </SysthemeFacetedFilterContent>
            </SysthemeFacetedFilter>
          </ResponsiveFiltersProvider>,
        )
      })

      expect(latestCtx!.state.inputValue).toBe("")
      expect(onInputValueChange).toHaveBeenCalledWith(
        "",
        expect.objectContaining({ reason: "close-reset" }),
      )
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("forwards custom content render in hub-adapted mode and serializes constraint signatures without delimiter collisions (astra:F26, s1 astra:F10)", async () => {
    const { container, fakeDoc } = createFakeDomEnv()
    const capturedShellProps: HubFacetShellProps[] = []
    const customRender: NonNullable<
      SysthemeFacetedFilterContentProps["render"]
    > = (props) => <section {...props} data-custom-hub-render="yes" />

    const PassthroughShell = (shellProps: HubFacetShellProps) => {
      capturedShellProps.push(shellProps)
      return <div data-mock-shell="">{shellProps.children}</div>
    }

    const hub = {
      state: {
        value: { status: ["a"] },
        committedValue: { status: ["a"] },
        resetValue: { status: [] },
        mode: "staged" as const,
        isDirty: false,
        isEmpty: false,
        canCommit: true,
        canClear: true,
        canReset: true,
        activeCount: 1,
        committedActiveCount: 1,
        surface: "sheet" as ResponsiveFiltersSurface,
        edge: "right" as const,
        open: true,
        activeFacet: "status",
      },
      actions: {
        setFilter: vi.fn(),
        clearFilter: vi.fn(),
        resetFilter: vi.fn(),
        discardFilter: vi.fn(),
        commit: vi.fn(() => true),
        clearAll: vi.fn(),
        resetAll: vi.fn(),
        discardAll: vi.fn(),
        cancel: vi.fn(),
        openFacet: vi.fn(),
        closeFacet: vi.fn(),
        registerSliceConstraint: vi.fn(() => () => {}),
      },
      meta: {
        HubFacetShell: PassthroughShell,
        hasHubState: true,
        emptyFilters: { status: [] },
        resetFilters: { status: [] },
        dismissPolicy: "discard" as const,
      },
    }

    renderToString(
      <ResponsiveFiltersProvider value={hub}>
        <SysthemeFacetedFilter name="status" title="Status" items={ITEMS}>
          <SysthemeFacetedFilterContent render={customRender}>
            <SysthemeFacetedFilterList>
              {(item) => (
                <SysthemeFacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </SysthemeFacetedFilterItem>
              )}
            </SysthemeFacetedFilterList>
          </SysthemeFacetedFilterContent>
        </SysthemeFacetedFilter>
      </ResponsiveFiltersProvider>,
    )
    expect(capturedShellProps[0]?.contentRender).toBe(customRender)

    // Verify SheetHubFacetShell actually renders custom contentRender inside the Sheet drilldown slot
    const root = createRoot(container)
    try {
      let hubCtx: ResponsiveFiltersContextValue<{ status: string[] }> | null =
        null
      function HubProbe() {
        hubCtx = useResponsiveFilters<{ status: string[] }>()
        return null
      }
      await act(async () => {
        root.render(
          <SysthemeFilters
            defaultValue={{ status: ["a"] }}
            responsive={{ base: "sheet" }}
            sheetSurface={sheetFiltersSurface}
            open
          >
            <HubProbe />
            <DrilldownProvider controlledSectionId="status">
              <SysthemeFacetedFilter name="status" title="Status" items={ITEMS}>
                <SysthemeFacetedFilterContent render={customRender}>
                  <SysthemeFacetedFilterList>
                    {(item) => (
                      <SysthemeFacetedFilterItem
                        key={item.value}
                        value={item.value}
                      >
                        {item.label}
                      </SysthemeFacetedFilterItem>
                    )}
                  </SysthemeFacetedFilterList>
                </SysthemeFacetedFilterContent>
              </SysthemeFacetedFilter>
            </DrilldownProvider>
          </SysthemeFilters>,
        )
      })
      expect(hubCtx).not.toBeNull()
      const renderedCustom = fakeDoc.documentElement.querySelector(
        '[data-custom-hub-render="yes"]',
      )
      expect(renderedCustom).not.toBeNull()
      expect(renderedCustom?.tagName).toBe("SECTION")
      expect(renderedCustom?.getAttribute("data-filters-part")).toBe(
        "facet-content",
      )
      expect(renderedCustom?.getAttribute("role")).toBe("region")
    } finally {
      await act(async () => {
        root.unmount()
      })
    }

    // s1 astra:F10: per-facet constraint signature uses JSON.stringify tuple
    const extracted = extractDeclarativeSliceConstraints(
      <SysthemeFacetedFilter
        name="a:single:1"
        title="Colons"
        items={ITEMS}
        minSelection={1}
        maxSelection={3}
      />,
    )
    expect(extracted.signature).toBe(
      JSON.stringify([
        ["a:single:1", JSON.stringify(["a:single:1", "multiple", 1, 3])],
      ]),
    )
  })

  it("reports 0 active filters and isEmpty=true after Clear when SysthemeFilters has explicit numeric emptyValue={ minScore: 0 } (astra:F22)", async () => {
    const { container } = createFakeDomEnv()
    interface ScoreFilters {
      readonly minScore: number
      readonly status: string[]
    }
    let hubCtx: ResponsiveFiltersContextValue<ScoreFilters> | null = null

    function HubProbe() {
      hubCtx = useResponsiveFilters<ScoreFilters>()
      return null
    }

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(
          <SysthemeFilters<ScoreFilters>
            defaultValue={{ minScore: 50, status: ["a"] }}
            emptyValue={{ minScore: 0, status: [] }}
            responsive={{ base: "bar" }}
          >
            <HubProbe />
            <SysthemeFiltersContent>
              <SysthemeFiltersCount mode="facets" />
              <SysthemeFiltersList>
                <SysthemeFiltersItem<ScoreFilters, "minScore">
                  name="minScore"
                  title="Min Score"
                >
                  <span>Body</span>
                </SysthemeFiltersItem>
              </SysthemeFiltersList>
              <SysthemeFiltersFooter visibility="always">
                <SysthemeFiltersClear />
                <SysthemeFiltersReset />
              </SysthemeFiltersFooter>
            </SysthemeFiltersContent>
          </SysthemeFilters>,
        )
      })

      expect(hubCtx!.state.activeCount).toBe(2)
      expect(hubCtx!.state.isEmpty).toBe(false)
      expect(hubCtx!.state.canClear).toBe(true)

      await act(async () => {
        hubCtx!.actions.clearAll()
      })

      expect(hubCtx!.state.value).toEqual({ minScore: 0, status: [] })
      expect(hubCtx!.state.activeCount).toBe(0)
      expect(hubCtx!.state.committedActiveCount).toBe(0)
      expect(hubCtx!.state.isEmpty).toBe(true)
      expect(hubCtx!.state.canClear).toBe(false)

      // Also verify SysthemeFiltersCount mode="facets" renders null when cleared to { minScore: 0 }
      const clearedCountHtml = renderToString(
        <SysthemeFilters<ScoreFilters>
          value={{ minScore: 0, status: [] }}
          emptyValue={{ minScore: 0, status: [] }}
          responsive={{ base: "bar" }}
        >
          <SysthemeFiltersCount mode="facets" />
        </SysthemeFilters>,
      )
      expect(clearedCountHtml).toBe("")
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("preserves null auto-derived emptyValue for nullable controlled slices across non-null updates and handles delimiter keys (neon:F4, astra:F23)", async () => {
    const { container } = createFakeDomEnv()
    interface NullableFilters {
      readonly priority: string | null
      readonly minScore: number | null
    }
    const onValueChange = vi.fn()
    let hubCtx: ResponsiveFiltersContextValue<NullableFilters> | null = null

    function HubProbe() {
      hubCtx = useResponsiveFilters<NullableFilters>()
      return null
    }

    const root = createRoot(container)
    try {
      // Initial render: nullable slices are null
      await act(async () => {
        root.render(
          <SysthemeFilters<NullableFilters>
            value={{ priority: null, minScore: null }}
            resetValue={{ priority: null, minScore: null }}
            onValueChange={onValueChange}
            responsive={{ base: "bar" }}
          >
            <HubProbe />
          </SysthemeFilters>,
        )
      })
      expect(hubCtx!.meta.emptyFilters).toEqual({
        priority: null,
        minScore: null,
      })

      // Parent selects non-null values -> auto-derived emptyFilters must STAY { priority: null, minScore: null }
      await act(async () => {
        root.render(
          <SysthemeFilters<NullableFilters>
            value={{ priority: "high", minScore: 80 }}
            resetValue={{ priority: null, minScore: null }}
            onValueChange={onValueChange}
            responsive={{ base: "bar" }}
          >
            <HubProbe />
          </SysthemeFilters>,
        )
      })
      expect(hubCtx!.meta.emptyFilters).toEqual({
        priority: null,
        minScore: null,
      })

      // Clear All must emit { priority: null, minScore: null }, NOT { priority: "", minScore: undefined }
      await act(async () => {
        hubCtx!.actions.clearAll()
      })
      expect(onValueChange).toHaveBeenCalledWith({
        priority: null,
        minScore: null,
      })
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("pops DrilldownProvider and clears activeFacet when the active Sheet or Drawer facet dynamically becomes disabled (neon:F3)", async () => {
    const { container } = createFakeDomEnv()
    const onActiveFacetChange = vi.fn()
    let hubCtx: ResponsiveFiltersContextValue<{ status: string[] }> | null =
      null
    let drilldownStore: DrilldownStore | null = null

    function SheetProbes() {
      hubCtx = useResponsiveFilters<{ status: string[] }>()
      drilldownStore = useOptionalDrilldownStore()
      return null
    }

    // Use real Sheet Drilldown wiring via a wrapper that binds activeFacet + onRootSectionChange
    function RealSheetHub({ disabled }: { readonly disabled: boolean }) {
      return (
        <SysthemeFilters
          defaultValue={{ status: ["a"] }}
          responsive={{ base: "sheet" }}
          sheetSurface={sheetFiltersSurface}
          open
          onActiveFacetChange={onActiveFacetChange}
        >
          <SheetInner disabled={disabled} />
        </SysthemeFilters>
      )
    }

    function SheetInner({ disabled }: { readonly disabled: boolean }) {
      const hub = useResponsiveFilters<{ status: string[] }>()
      hubCtx = hub
      return (
        <DrilldownProvider
          controlledSectionId={hub.state.activeFacet}
          onRootSectionChange={(id) => {
            if (id === null) {
              hub.actions.closeFacet()
            } else {
              hub.actions.openFacet(id)
            }
          }}
        >
          <SheetProbes />
          <SysthemeFacetedFilter
            name="status"
            title="Status"
            items={ITEMS}
            disabled={disabled}
          >
            <SysthemeFacetedFilterContent>
              <SysthemeFacetedFilterList>
                {(item) => (
                  <SysthemeFacetedFilterItem
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </SysthemeFacetedFilterItem>
                )}
              </SysthemeFacetedFilterList>
            </SysthemeFacetedFilterContent>
          </SysthemeFacetedFilter>
        </DrilldownProvider>
      )
    }

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(<RealSheetHub disabled={false} />)
      })

      // Open facet "status" on Sheet -> depth === 1, activeFacet === "status"
      await act(async () => {
        hubCtx!.actions.openFacet("status")
      })
      expect(hubCtx!.state.activeFacet).toBe("status")
      expect(drilldownStore!.getSnapshot().depth).toBe(1)

      // Dynamically disable active facet -> must pop DrilldownProvider (depth === 0) and clear activeFacet!
      await act(async () => {
        root.render(<RealSheetHub disabled />)
      })
      expect(hubCtx!.state.activeFacet).toBeNull()
      expect(drilldownStore!.getSnapshot().depth).toBe(0)
      expect(onActiveFacetChange).toHaveBeenLastCalledWith(null)
    } finally {
      await act(async () => {
        root.unmount()
      })
    }

    // Also verify DrawerHubFacetShell clears stale activeFacet when disabled flips true
    const onDrawerFacetChange = vi.fn()
    let drawerHubCtx: ResponsiveFiltersContextValue<{
      status: string[]
    }> | null = null

    function DrawerHub({ disabled }: { readonly disabled: boolean }) {
      return (
        <SysthemeFilters
          defaultValue={{ status: ["a"] }}
          responsive={{ base: "drawer" }}
          open
          onActiveFacetChange={onDrawerFacetChange}
        >
          <DrawerHubInner disabled={disabled} />
        </SysthemeFilters>
      )
    }

    function DrawerHubInner({ disabled }: { readonly disabled: boolean }) {
      drawerHubCtx = useResponsiveFilters<{ status: string[] }>()
      return (
        <SysthemeFacetedFilter
          name="status"
          title="Status"
          items={ITEMS}
          disabled={disabled}
        >
          <SysthemeFacetedFilterContent>
            <SysthemeFacetedFilterList>
              {(item) => (
                <SysthemeFacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </SysthemeFacetedFilterItem>
              )}
            </SysthemeFacetedFilterList>
          </SysthemeFacetedFilterContent>
        </SysthemeFacetedFilter>
      )
    }

    const drawerRoot = createRoot(container)
    try {
      await act(async () => {
        drawerRoot.render(<DrawerHub disabled={false} />)
      })
      await act(async () => {
        drawerHubCtx!.actions.openFacet("status")
      })
      expect(drawerHubCtx!.state.activeFacet).toBe("status")

      await act(async () => {
        drawerRoot.render(<DrawerHub disabled />)
      })
      expect(drawerHubCtx!.state.activeFacet).toBeNull()
      expect(onDrawerFacetChange).toHaveBeenLastCalledWith(null)
    } finally {
      await act(async () => {
        drawerRoot.unmount()
      })
    }
  })

  it("clears committed slice and hides closed FacetedFilterTriggerClear in staged hub desktop bar (#6)", async () => {
    interface HubBarFilters {
      readonly status: string[]
      readonly priority: string | null
    }
    const { container } = createFakeDomEnv()
    const onValueChange = vi.fn()
    let hubCtx: ResponsiveFiltersContextValue<HubBarFilters> | null = null
    let facetCtx: FacetedFilterContextValue | null = null

    function Probes() {
      hubCtx = useResponsiveFilters<HubBarFilters>()
      facetCtx = useFacetedFilter()
      return null
    }

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(
          <SysthemeFilters<HubBarFilters>
            commitMode="staged"
            responsive={{ base: "bar" }}
            defaultValue={{ status: ["a", "b"], priority: "high" }}
            onValueChange={onValueChange}
          >
            <SysthemeFacetedFilter name="status" title="Status" items={ITEMS}>
              <Probes />
              <SysthemeFacetedFilterTriggerGroup>
                <SysthemeFacetedFilterTrigger />
                <SysthemeFacetedFilterTriggerClear />
              </SysthemeFacetedFilterTriggerGroup>
            </SysthemeFacetedFilter>
          </SysthemeFilters>,
        )
      })

      expect(hubCtx!.state.committedValue).toEqual({
        status: ["a", "b"],
        priority: "high",
      })
      expect(facetCtx!.state.committedValues).toEqual(["a", "b"])
      const clearBtn = container.querySelector(
        '[data-slot="faceted-filter-trigger-clear"]',
      )
      expect(clearBtn).not.toBeNull()
      const propsKey = Object.keys(clearBtn!).find((k) =>
        k.startsWith("__reactProps$"),
      )
      const btnProps = (
        clearBtn as unknown as Record<
          string,
          { readonly onClick?: (e: Record<string, unknown>) => void }
        >
      )[propsKey!]!

      await act(async () => {
        btnProps.onClick?.({
          defaultPrevented: false,
          currentTarget: clearBtn,
          stopPropagation() {},
          preventDefault() {},
        })
      })

      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenLastCalledWith({
        status: [],
        priority: "high",
      })
      expect(hubCtx!.state.committedValue).toEqual({
        status: [],
        priority: "high",
      })
      expect(facetCtx!.state.committedValues).toEqual([])
      expect(
        container.querySelector('[data-slot="faceted-filter-trigger-clear"]'),
      ).toBeNull()
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })

  it("composes same-tick toggle/clear/reset on uncontrolled immediate-mode SysthemeFacetedFilter while preserving controlled-ignore guard (#12)", async () => {
    const { container } = createFakeDomEnv()
    const onValueChange = vi.fn()
    let facetCtx: FacetedFilterContextValue | null = null

    function Probe() {
      facetCtx = useFacetedFilter()
      return null
    }

    const root = createRoot(container)
    try {
      await act(async () => {
        root.render(
          <SysthemeFacetedFilter
            commitMode="immediate"
            responsive={{ base: "popover" }}
            open
            defaultValue={[]}
            items={ITEMS}
            onValueChange={onValueChange}
          >
            <Probe />
          </SysthemeFacetedFilter>,
        )
      })

      // Same-tick toggle("a"); toggle("b") must compose to ["a", "b"]
      await act(async () => {
        facetCtx!.actions.toggle("a")
        facetCtx!.actions.toggle("b")
      })
      expect(facetCtx!.state.values).toEqual(["a", "b"])
      expect(onValueChange).toHaveBeenLastCalledWith(["a", "b"])

      // Same-tick clear(); toggle("a") must compose to ["a"]
      onValueChange.mockClear()
      await act(async () => {
        facetCtx!.actions.clear()
        facetCtx!.actions.toggle("a")
      })
      expect(facetCtx!.state.values).toEqual(["a"])
      expect(onValueChange).toHaveBeenLastCalledWith(["a"])

      // Controlled immediate-mode where parent ignores onValueChange must NOT drift local draft snapshot
      const controlledOnChange = vi.fn()
      await act(async () => {
        root.render(
          <SysthemeFacetedFilter
            key="controlled"
            commitMode="immediate"
            responsive={{ base: "popover" }}
            open
            value={["a"]}
            items={ITEMS}
            onValueChange={controlledOnChange}
          >
            <Probe />
          </SysthemeFacetedFilter>,
        )
      })

      await act(async () => {
        facetCtx!.actions.toggle("b")
        facetCtx!.actions.toggle("c")
      })
      expect(controlledOnChange).toHaveBeenNthCalledWith(1, ["a", "b"])
      expect(controlledOnChange).toHaveBeenNthCalledWith(2, ["a", "c"])
      expect(facetCtx!.state.values).toEqual(["a"])
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })
})
