import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Accordion } from "@/components/ui/accordion"
import { Tabs } from "@/components/ui/tabs"
import {
  useAdaptiveSelection,
  type AdaptiveSelectionChangeEventDetails,
  type UseAdaptiveSelectionOptions,
  type UseAdaptiveSelectionResult,
} from "@/hooks/use-adaptive-selection"

interface FakeDomElement {
  readonly nodeType: 1
  readonly nodeName: string
  readonly tagName?: string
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
    get textContent() {
      return children
        .map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent))
        .join("")
    },
    set textContent(next: string) {
      for (const child of children) {
        child.parentNode = null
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

  const container = fakeDoc.createElement("div")
  return {
    container,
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

function createCancelableDetails(
  reason = "none",
): AdaptiveSelectionChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: new Event("change"),
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

function mountHook<
  T extends string | number,
  TEmpty extends "keep-last" | "allow-null" = "keep-last",
>(initialOptions: UseAdaptiveSelectionOptions<T, TEmpty>) {
  const dom = createFakeDom()
  const root = createRoot(dom.container as unknown as Element)
  let latest!: UseAdaptiveSelectionResult<T, TEmpty>

  function Harness(props: {
    readonly options: UseAdaptiveSelectionOptions<T, TEmpty>
  }) {
    latest = useAdaptiveSelection(props.options)
    return null
  }

  act(() => {
    root.render(createElement(Harness, { options: initialOptions }))
  })

  return {
    get current() {
      return latest
    },
    rerender(nextOptions: UseAdaptiveSelectionOptions<T, TEmpty>) {
      act(() => {
        root.render(createElement(Harness, { options: nextOptions }))
      })
    },
    unmount() {
      act(() => {
        root.unmount()
      })
      dom.restore()
    },
  }
}

const activeMounts: Array<{ unmount: () => void }> = []

afterEach(() => {
  while (activeMounts.length > 0) {
    activeMounts.pop()?.unmount()
  }
})

describe("useAdaptiveSelection<T>", () => {
  it("enforces mandatory defaultValue or fallbackValue when uncontrolled (compile-time & runtime)", () => {
    // Compile-time check: omitting value, defaultValue, and fallbackValue is rejected by TypeScript
    function useTypeCheck() {
      // @ts-expect-error uncontrolled useAdaptiveSelection requires defaultValue or fallbackValue
      useAdaptiveSelection<string>({})
    }
    expect(typeof useTypeCheck).toBe("function")

    // Runtime check: untyped JS omitting all three throws rather than letting Base UI Tabs flip uncontrolled->controlled
    const dom = createFakeDom()
    const root = createRoot(dom.container as unknown as Element)
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    function BadHarness() {
      useAdaptiveSelection({} as unknown as UseAdaptiveSelectionOptions<string>)
      return null
    }
    try {
      expect(() => {
        act(() => {
          root.render(createElement(BadHarness))
        })
      }).toThrow(/defaultValue|fallbackValue/i)
    } finally {
      consoleErrorSpy.mockRestore()
      act(() => {
        root.unmount()
      })
      dom.restore()
    }
  })

  it("supports string and numeric values (including falsy 0) without ever producing undefined Tabs value", () => {
    const numHook = mountHook<0 | 1 | 2>({ defaultValue: 0 })
    activeMounts.push(numHook)

    expect(numHook.current.value).toBe(0)
    expect(numHook.current.getTabsProps().value).toBe(0)
    expect(numHook.current.getAccordionProps().value).toEqual([0])
    expect(numHook.current.getAccordionProps().multiple).toBe(false)

    // Switch via Tabs to 2
    act(() => {
      numHook.current
        .getTabsProps()
        .onValueChange?.(2, createCancelableDetails() as never)
    })
    expect(numHook.current.value).toBe(2)
    expect(numHook.current.getTabsProps().value).toBe(2)
    expect(numHook.current.getAccordionProps().value).toEqual([2])

    // Switch back to 0 via Accordion
    act(() => {
      numHook.current
        .getAccordionProps()
        .onValueChange?.([0], createCancelableDetails() as never)
    })
    expect(numHook.current.value).toBe(0)
    expect(numHook.current.getTabsProps().value).toBe(0)
    expect(numHook.current.getAccordionProps().value).toEqual([0])

    // fallbackValue alone seeds uncontrolled state cleanly
    const fallbackHook = mountHook<"a" | "b">({ fallbackValue: "b" })
    activeMounts.push(fallbackHook)
    expect(fallbackHook.current.value).toBe("b")
    expect(fallbackHook.current.getTabsProps().value).toBe("b")
    expect(fallbackHook.current.getAccordionProps().value).toEqual(["b"])
  })

  it("reconciles empty accordion collapse under emptyPolicy='keep-last' (default) vs emptyPolicy='allow-null'", () => {
    const keepLastOnChange = vi.fn()
    const keepLast = mountHook<"overview" | "billing" | "security">({
      defaultValue: "overview",
      onValueChange: keepLastOnChange,
    })
    activeMounts.push(keepLast)

    // Move to "billing"
    act(() => {
      keepLast.current
        .getTabsProps()
        .onValueChange?.("billing", createCancelableDetails() as never)
    })
    expect(keepLast.current.value).toBe("billing")
    expect(keepLastOnChange).toHaveBeenCalledTimes(1)

    // Collapse all accordion items -> Accordion collapses to [], Tabs keeps last active "billing" (never empty!)
    act(() => {
      keepLast.current
        .getAccordionProps()
        .onValueChange?.([], createCancelableDetails() as never)
    })
    expect(keepLast.current.accordionValue).toEqual([])
    expect(keepLast.current.getAccordionProps().value).toEqual([])
    expect(keepLast.current.value).toBe("billing")
    expect(keepLast.current.getTabsProps().value).toBe("billing")
    // Canonical single value did not change under keep-last, so onValueChange does not emit null
    expect(keepLastOnChange).toHaveBeenCalledTimes(1)

    // emptyPolicy="allow-null": collapsing all accordion items emits null and sets Tabs value to null (still controlled!)
    const allowNullOnChange = vi.fn()
    const allowNull = mountHook<"overview" | "billing", "allow-null">({
      defaultValue: "overview",
      emptyPolicy: "allow-null",
      onValueChange: allowNullOnChange,
    })
    activeMounts.push(allowNull)

    act(() => {
      allowNull.current
        .getAccordionProps()
        .onValueChange?.([], createCancelableDetails() as never)
    })
    expect(allowNull.current.value).toBeNull()
    expect(allowNull.current.getTabsProps().value).toBeNull()
    expect(allowNull.current.getAccordionProps().value).toEqual([])
    expect(allowNullOnChange).toHaveBeenCalledTimes(1)
    expect(allowNullOnChange.mock.calls[0]?.[0]).toBeNull()
  })

  it("supports multiPolicy='single' (default) vs multiPolicy='preserve-on-return'", () => {
    // Default single policy: keeps only the latest item
    const single = mountHook<"a" | "b" | "c">({ defaultValue: "a" })
    activeMounts.push(single)
    expect(single.current.getAccordionProps().multiple).toBe(false)

    act(() => {
      single.current
        .getAccordionProps()
        .onValueChange?.(["a", "b"], createCancelableDetails() as never)
    })
    expect(single.current.value).toBe("b")
    expect(single.current.getAccordionProps().value).toEqual(["b"])

    // preserve-on-return: allows multiple open accordion items and preserves them across Tabs visits
    const multi = mountHook<"a" | "b" | "c">({
      defaultValue: "a",
      multiPolicy: "preserve-on-return",
    })
    activeMounts.push(multi)
    expect(multi.current.getAccordionProps().multiple).toBe(true)

    // Expand "b" alongside "a" -> Tabs primary advances to newly added "b", Accordion holds ["a", "b"]
    act(() => {
      multi.current
        .getAccordionProps()
        .onValueChange?.(["a", "b"], createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("b")
    expect(multi.current.getTabsProps().value).toBe("b")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b"])

    // Switching Tabs to "a" (already in multi-set) preserves ["a", "b"]
    act(() => {
      multi.current
        .getTabsProps()
        .onValueChange?.("a", createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("a")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b"])

    // Switching Tabs to new tab "c" ensures "c" is expanded alongside preserved items on return
    act(() => {
      multi.current
        .getTabsProps()
        .onValueChange?.("c", createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("c")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b", "c"])

    // Collapsing "c" in Accordion updates primary Tabs value to remaining open item
    act(() => {
      multi.current
        .getAccordionProps()
        .onValueChange?.(["a", "b"], createCancelableDetails() as never)
    })
    expect(multi.current.value).toBe("b")
    expect(multi.current.getAccordionProps().value).toEqual(["a", "b"])
  })

  it("enforces synchronous details.isCanceled vetoes before uncontrolled state mutation and merges caller handlers", () => {
    const order: string[] = []
    let blockNext = true

    const hook = mountHook<"a" | "b">({
      defaultValue: "a",
      onValueChange: (next, details) => {
        order.push(`root:${String(next)}`)
        if (blockNext) {
          details.cancel()
        }
      },
    })
    activeMounts.push(hook)

    // 1. Vetoed Tabs change must NOT mutate uncontrolled state
    const tabsDetails = createCancelableDetails()
    const tabsProps = hook.current.getTabsProps({
      onValueChange: (next) => {
        order.push(`tabs:${String(next)}`)
      },
    })
    act(() => {
      tabsProps.onValueChange?.("b", tabsDetails as never)
    })
    expect(tabsDetails.isCanceled).toBe(true)
    expect(hook.current.value).toBe("a")
    expect(hook.current.getAccordionProps().value).toEqual(["a"])
    expect(order).toEqual(["tabs:b", "root:b"])

    // 2. Vetoed Accordion change must NOT mutate uncontrolled state
    order.length = 0
    const accDetails = createCancelableDetails()
    const accProps = hook.current.getAccordionProps({
      onValueChange: (next) => {
        order.push(`acc:${next.join(",")}`)
      },
    })
    act(() => {
      accProps.onValueChange?.(["b"], accDetails as never)
    })
    expect(accDetails.isCanceled).toBe(true)
    expect(hook.current.value).toBe("a")
    expect(hook.current.getAccordionProps().value).toEqual(["a"])
    expect(order).toEqual(["acc:b", "root:b"])

    // 3. Per-getter caller veto prevents root onValueChange from even running and blocks mutation
    order.length = 0
    blockNext = false
    const callerVetoDetails = createCancelableDetails()
    const vetoTabsProps = hook.current.getTabsProps({
      onValueChange: (_next, details) => {
        order.push("tabs-veto")
        details.cancel()
      },
    })
    act(() => {
      vetoTabsProps.onValueChange?.("b", callerVetoDetails as never)
    })
    expect(callerVetoDetails.isCanceled).toBe(true)
    expect(hook.current.value).toBe("a")
    expect(order).toEqual(["tabs-veto"])

    // 4. Unvetoed change commits cleanly
    order.length = 0
    act(() => {
      hook.current
        .getTabsProps()
        .onValueChange?.("b", createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("b")
    expect(hook.current.getAccordionProps().value).toEqual(["b"])
    expect(order).toEqual(["root:b"])
  })

  it("honors controlled value without mutating internal single value when parent refuses update", () => {
    const onValueChange = vi.fn()
    const hook = mountHook<"a" | "b">({
      value: "a",
      onValueChange,
    })
    activeMounts.push(hook)

    act(() => {
      hook.current
        .getTabsProps()
        .onValueChange?.("b", createCancelableDetails() as never)
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange.mock.calls[0]?.[0]).toBe("b")
    // Parent kept value="a", so value stays "a"
    expect(hook.current.value).toBe("a")
    expect(hook.current.getTabsProps().value).toBe("a")
    expect(hook.current.getAccordionProps().value).toEqual(["a"])

    act(() =>
      hook.current.accordion.onValueChange([], createCancelableDetails()),
    )
    expect(hook.current.accordion.value).toEqual([])
    expect(hook.current.tabs.value).toBe("a")
    act(() =>
      hook.current.accordion.onValueChange(["b"], createCancelableDetails()),
    )
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(hook.current.accordion.value).toEqual([])
    act(() =>
      hook.current.accordion.onValueChange(["a"], createCancelableDetails()),
    )
    expect(hook.current.accordion.value).toEqual(["a"])
    expect(hook.current.tabs.value).toBe("a")
    expect(onValueChange).toHaveBeenCalledTimes(2)

    // Parent updates value="b" -> both Tabs and Accordion reflect "b"
    hook.rerender({ value: "b", onValueChange })
    expect(hook.current.value).toBe("b")
    expect(hook.current.getTabsProps().value).toBe("b")
    expect(hook.current.getAccordionProps().value).toEqual(["b"])
  })

  it("allows controlled multiPolicy='preserve-on-return' to collapse both non-primary and primary items without wedging", () => {
    let controlledValue: "a" | "b" = "a"
    let vetoNext = false
    const onValueChange = vi.fn(
      (next: "a" | "b", details: AdaptiveSelectionChangeEventDetails) => {
        if (vetoNext) {
          details.cancel()
          return
        }
        controlledValue = next
      },
    )

    const hook = mountHook<"a" | "b">({
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })
    activeMounts.push(hook)

    // Expand "b" alongside "a" -> primary moves to "b", accordion holds ["a", "b"]
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["a", "b"], createCancelableDetails() as never)
    })
    hook.rerender({
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })
    expect(hook.current.value).toBe("b")
    expect(hook.current.accordionValue).toEqual(["a", "b"])

    // 1. Collapse non-primary "a" -> accordion drops "a" cleanly without wedging
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["b"], createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("b")
    expect(hook.current.accordionValue).toEqual(["b"])

    // Re-expand "a" alongside "b" -> primary moves to "a", accordion holds ["b", "a"]
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["b", "a"], createCancelableDetails() as never)
    })
    hook.rerender({
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual(["b", "a"])

    // 2. Veto collapsing primary "a" -> accordion preserves ["b", "a"]
    vetoNext = true
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["b"], createCancelableDetails() as never)
    })
    expect(hook.current.value).toBe("a")
    expect(hook.current.accordionValue).toEqual(["b", "a"])

    // 3. Allow collapsing primary "a" -> parent updates value to "b", accordion drops "a" cleanly
    vetoNext = false
    act(() => {
      hook.current
        .getAccordionProps()
        .onValueChange?.(["b"], createCancelableDetails() as never)
    })
    hook.rerender({
      value: controlledValue,
      multiPolicy: "preserve-on-return",
      onValueChange,
    })
    expect(hook.current.value).toBe("b")
    expect(hook.current.accordionValue).toEqual(["b"])
  })

  it("always forwards defined synthesized details to caller onValueChange overrides when eventDetails is omitted", () => {
    const rootOnValueChange = vi.fn()
    const hook = mountHook<"a" | "b">({
      defaultValue: "a",
      onValueChange: rootOnValueChange,
    })
    activeMounts.push(hook)

    const tabsCaller = vi.fn(
      (
        _next: "a" | "b" | null,
        details: AdaptiveSelectionChangeEventDetails,
      ) => {
        expect(details).toBeDefined()
        expect(details.reason).toBe("none")
        details.cancel()
      },
    )
    act(() => {
      hook.current
        .getTabsProps({ onValueChange: tabsCaller })
        .onValueChange?.("b", undefined as never)
    })
    expect(tabsCaller).toHaveBeenCalledTimes(1)
    expect(hook.current.value).toBe("a")
    expect(rootOnValueChange).not.toHaveBeenCalled()

    const accCaller = vi.fn(
      (_next: ("a" | "b")[], details: AdaptiveSelectionChangeEventDetails) => {
        expect(details).toBeDefined()
        expect(details.reason).toBe("none")
        details.cancel()
      },
    )
    act(() => {
      hook.current
        .getAccordionProps({ onValueChange: accCaller })
        .onValueChange?.(["b"], undefined as never)
    })
    expect(accCaller).toHaveBeenCalledTimes(1)
    expect(hook.current.value).toBe("a")
    expect(rootOnValueChange).not.toHaveBeenCalled()
  })

  it("supports positional shorthand defaultValue (string & falsy 0), exposes spread-ready tabs/accordion props, and compiles against unmodified stock Tabs and Accordion", () => {
    const dom = createFakeDom()
    const root = createRoot(dom.container as unknown as Element)
    let latestString!: UseAdaptiveSelectionResult<"infos" | "avis", "keep-last">
    let latestNum!: UseAdaptiveSelectionResult<number, "keep-last">

    function ShorthandHarness() {
      latestString = useAdaptiveSelection<"infos" | "avis">("infos")
      latestNum = useAdaptiveSelection<number>(0)
      return null
    }

    try {
      act(() => {
        root.render(createElement(ShorthandHarness))
      })

      expect(latestString.value).toBe("infos")
      expect(latestString.tabs.value).toBe("infos")
      expect(latestString.accordion.value).toEqual(["infos"])
      expect(latestString.accordion.multiple).toBe(false)

      expect(latestNum.value).toBe(0)
      expect(latestNum.tabs.value).toBe(0)
      expect(latestNum.accordion.value).toEqual([0])

      // Mutate via direct spread-ready `tabs.onValueChange`
      act(() => {
        latestString.tabs.onValueChange("avis", createCancelableDetails())
      })
      expect(latestString.value).toBe("avis")
      expect(latestString.tabs.value).toBe("avis")
      expect(latestString.accordion.value).toEqual(["avis"])

      // Collapse all via direct spread-ready `accordion.onValueChange` -> keep-last retains "avis"
      act(() => {
        latestString.accordion.onValueChange([], createCancelableDetails())
      })
      expect(latestString.accordion.value).toEqual([])
      expect(latestString.value).toBe("avis")
      expect(latestString.tabs.value).toBe("avis")

      // Mutate numeric shorthand via `accordion.onValueChange`
      act(() => {
        latestNum.accordion.onValueChange([2], createCancelableDetails())
      })
      expect(latestNum.value).toBe(2)
      expect(latestNum.tabs.value).toBe(2)
      expect(latestNum.accordion.value).toEqual([2])
    } finally {
      act(() => {
        root.unmount()
      })
      dom.restore()
    }

    // Compile-time check: direct spread onto unmodified stock Tabs & Accordion
    function CompileCheck() {
      const section = useAdaptiveSelection("infos")
      const numSection = useAdaptiveSelection(0)
      const nullableSection = useAdaptiveSelection<"a" | "b", "allow-null">({
        defaultValue: "a",
        emptyPolicy: "allow-null",
      })
      return (
        <>
          <Tabs {...section.tabs} />
          <Accordion {...section.accordion} />
          <Tabs {...numSection.tabs} />
          <Accordion {...numSection.accordion} />
          <Tabs {...nullableSection.tabs} />
          <Accordion {...nullableSection.accordion} />
        </>
      )
    }
    expect(typeof CompileCheck).toBe("function")
  })
})
