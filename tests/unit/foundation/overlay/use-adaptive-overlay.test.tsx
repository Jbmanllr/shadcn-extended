import path from "node:path"
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import react from "@vitejs/plugin-react"
import { build, type Plugin } from "vite"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  useAdaptiveOverlay,
  type AdaptiveOverlayChangeEventDetails,
  type UseAdaptiveOverlayOptions,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"
import {
  ROOT_DIR,
  toPosixPath,
} from "../../../../scripts/lib/registry-scan.mjs"
import { registryAliasPlugin } from "../../../../scripts/lib/vite-aliases.mjs"

const VIRTUAL_ENTRY_ID = "\0adaptive-overlay-handle-treeshake.tsx"
const EXTERNAL_PACKAGES = [
  "react",
  "react-dom",
  "react/jsx-runtime",
  "react-dom/client",
]

interface RollupLikeChunk {
  readonly type: "chunk"
  readonly fileName: string
  readonly isEntry: boolean
  readonly imports: readonly string[]
  readonly dynamicImports: readonly string[]
  readonly code: string
  readonly modules: Record<string, { readonly renderedLength: number }>
}

function normalizeModulePath(rawId: string): string {
  const cleanId = rawId.replace(/^\0/, "").split("?")[0] ?? rawId
  const rel = path.relative(ROOT_DIR, cleanId)
  if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
    return toPosixPath(rel)
  }
  return toPosixPath(cleanId)
}

function virtualEntryPlugin(entrySource: string): Plugin {
  return {
    name: "adaptive-overlay-virtual-entry",
    resolveId(id) {
      return id === VIRTUAL_ENTRY_ID ? id : null
    },
    load(id) {
      return id === VIRTUAL_ENTRY_ID ? entrySource : null
    },
  }
}

async function bundleRenderedModules(
  entrySource: string,
): Promise<ReadonlyMap<string, number>> {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    plugins: [registryAliasPlugin(), react(), virtualEntryPlugin(entrySource)],
    build: {
      write: false,
      minify: true,
      target: "es2022",
      rolldownOptions: {
        input: VIRTUAL_ENTRY_ID,
        preserveEntrySignatures: "strict",
        external: EXTERNAL_PACKAGES,
      },
    },
  })

  const outputs = Array.isArray(result) ? result : [result]
  const first = outputs[0]
  if (first === undefined || !("output" in first)) {
    throw new Error("Expected Vite/Rolldown build output")
  }
  const chunks = first.output.filter(
    (entry): entry is typeof entry & RollupLikeChunk => entry.type === "chunk",
  )
  const rendered = new Map<string, number>()
  for (const chunk of chunks) {
    for (const [id, info] of Object.entries(chunk.modules)) {
      const normalized = normalizeModulePath(id)
      rendered.set(
        normalized,
        (rendered.get(normalized) ?? 0) + info.renderedLength,
      )
    }
  }
  return rendered
}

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

function createFakeDom(initialWidthPx = 400): {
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

function createCancelableOverlayDetails(
  reason = "none",
): AdaptiveOverlayChangeEventDetails & {
  readonly preventUnmountSpy: ReturnType<typeof vi.fn>
} {
  let canceled = false
  let propagationAllowed = false
  const preventUnmountSpy = vi.fn()
  return {
    reason,
    event: new Event("change"),
    preventUnmountSpy,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {
      preventUnmountSpy()
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

function mountOverlayHook<TNative extends string = "dialog", Payload = unknown>(
  initialOptions: UseAdaptiveOverlayOptions<TNative, Payload>,
  initialWidthPx = 400,
) {
  const dom = createFakeDom(initialWidthPx)
  const root = createRoot(dom.container as unknown as Element)
  let latest!: UseAdaptiveOverlayResult<TNative, Payload>

  function Harness(props: {
    readonly options: UseAdaptiveOverlayOptions<TNative, Payload>
  }) {
    latest = useAdaptiveOverlay(props.options)
    return null
  }

  act(() => {
    root.render(createElement(Harness, { options: initialOptions }))
  })

  return {
    get current() {
      return latest
    },
    setWidth(widthPx: number) {
      act(() => {
        dom.setWidth(widthPx)
      })
    },
    rerender(nextOptions: UseAdaptiveOverlayOptions<TNative, Payload>) {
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

describe("useAdaptiveOverlay", () => {
  it(
    "bundles literal 0 B of adaptive-handle.ts in Rolldown when createAdaptiveOverlayHandle is not imported (with positive opt-in control)",
    { timeout: 15_000 },
    async () => {
      const withoutHandle = await bundleRenderedModules(`
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

export function App() {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dialog",
    responsive: { base: "drawer", md: "dialog" },
  })
  return overlay.surface
}
`)

      const withHandle = await bundleRenderedModules(`
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

const handle = createAdaptiveOverlayHandle<{ id: string }>()

export function App() {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dialog",
    responsive: { base: "drawer", md: "dialog" },
    handle,
  })
  return overlay.surface + String(overlay.payload?.id ?? "")
}
`)

      // Negative assertion: 0 B of adaptive-handle.ts when handle creator is not imported
      expect(
        withoutHandle.get("registry/core/lib/overlay/adaptive-handle.ts") ?? 0,
      ).toBe(0)
      // Anti-vacuous positive control: importing createAdaptiveOverlayHandle visibly retains > 0 B
      expect(
        withHandle.get("registry/core/lib/overlay/adaptive-handle.ts") ?? 0,
      ).toBeGreaterThan(0)
    },
  )

  it("enforces synchronous details.isCanceled vetoes before uncontrolled mutation and respects controlled open symmetry", () => {
    let blockOpen = true
    const blockClose = true
    const onOpenChange = vi.fn(
      (nextOpen: boolean, details: AdaptiveOverlayChangeEventDetails) => {
        if (nextOpen && blockOpen) {
          details.cancel()
        }
        if (!nextOpen && blockClose) {
          details.cancel()
        }
      },
    )

    const hook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
      onOpenChange,
    })
    activeMounts.push(hook)

    // Open vetoed synchronously -> stays closed, transitionGeneration unchanged
    const openDetails = createCancelableOverlayDetails("trigger-press")
    act(() => {
      hook.current.getRootProps().onOpenChange(true, openDetails)
    })
    expect(openDetails.isCanceled).toBe(true)
    expect(hook.current.open).toBe(false)
    expect(hook.current.transitionGeneration).toBe(0)

    // Allow open -> commits
    blockOpen = false
    act(() => {
      hook.current
        .getRootProps()
        .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
    })
    expect(hook.current.open).toBe(true)
    expect(hook.current.transitionGeneration).toBe(1)

    // Close vetoed synchronously -> stays open, transitionGeneration unchanged
    const closeDetails = createCancelableOverlayDetails("escape-key")
    act(() => {
      hook.current.getRootProps().onOpenChange(false, closeDetails)
    })
    expect(closeDetails.isCanceled).toBe(true)
    expect(hook.current.open).toBe(true)
    expect(hook.current.transitionGeneration).toBe(1)

    // Controlled open symmetry: parent refuses close -> transitionGeneration stays unchanged
    const controlledOnChange = vi.fn()
    const controlled = mountOverlayHook({
      nativeSurface: "dialog",
      open: true,
      onOpenChange: controlledOnChange,
    })
    activeMounts.push(controlled)
    const initialGen = controlled.current.transitionGeneration
    act(() => {
      controlled.current
        .getRootProps()
        .onOpenChange(false, createCancelableOverlayDetails("escape-key"))
    })
    expect(controlledOnChange).toHaveBeenCalledTimes(1)
    expect(controlled.current.open).toBe(true)
    expect(controlled.current.transitionGeneration).toBe(initialGen)

    // External controlled open: true -> false advances transitionGeneration once without calling onOpenChange
    controlled.rerender({
      nativeSurface: "dialog",
      open: false,
      onOpenChange: controlledOnChange,
    })
    expect(controlled.current.open).toBe(false)
    expect(controlled.current.transitionGeneration).toBe(initialGen + 1)
    expect(controlledOnChange).toHaveBeenCalledTimes(1)
  })

  it("deduplicates open-swap completions, synthesizes exact 1 close completion on mid-exit swap, and preserves hostGeneration on same-surface edge morphs", () => {
    const completions: boolean[] = []
    const hook = mountOverlayHook(
      {
        nativeSurface: "dialog",
        responsive: {
          base: "drawer-bottom",
          sm: "drawer-right",
          md: "dialog",
        },
        onOpenChangeComplete: (open) => {
          completions.push(open)
        },
      },
      400, // base -> drawer-bottom
    )
    activeMounts.push(hook)

    expect(hook.current.surface).toBe("drawer")
    expect(hook.current.edge).toBe("bottom")
    expect(hook.current.hostGeneration).toBe(0)

    // Open on drawer-bottom
    act(() => {
      hook.current.setOpen(true)
    })
    act(() => {
      hook.current.getRootProps().onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true])

    // Same-surface edge morph (drawer-bottom -> drawer-right): hostGeneration stays 0, no swappedEntry
    hook.setWidth(700) // sm (>= 40rem = 640px)
    expect(hook.current.surface).toBe("drawer")
    expect(hook.current.edge).toBe("right")
    expect(hook.current.hostGeneration).toBe(0)
    expect(hook.current.isSwappedEntry).toBe(false)

    // Live Surface Swap (drawer -> dialog): hostGeneration increments, swappedEntry stamped, duplicate complete(true) dropped
    hook.setWidth(900) // md (>= 48rem = 768px)
    expect(hook.current.surface).toBe("dialog")
    expect(hook.current.hostGeneration).toBe(1)
    expect(hook.current.isSwappedEntry).toBe(true)
    expect(hook.current.getContentProps()["data-adaptive-swapped"]).toBe("")

    act(() => {
      hook.current.getRootProps().onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true]) // deduplicated!

    // Start closing on dialog (mid-exit), then swap back to drawer BEFORE onOpenChangeComplete(false) fires
    act(() => {
      hook.current.setOpen(false)
    })
    expect(hook.current.open).toBe(false)
    expect(hook.current.isSwappedEntry).toBe(false)
    expect(completions).toEqual([true]) // exit still in flight

    hook.setWidth(400) // mid-exit swap dialog -> drawer
    expect(hook.current.surface).toBe("drawer")
    expect(hook.current.hostGeneration).toBe(2)
    // Synthesized exactly once!
    expect(completions).toEqual([true, false])
  })

  it("supports optional createAdaptiveOverlayHandle with O(1) payload propagation and allowSheet=false runtime fallback", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()
    const cleanupA = handle.registerTrigger("row-a", {
      payload: { label: "Row A" },
    })

    try {
      const hook = mountOverlayHook(
        {
          nativeSurface: "dialog",
          responsive: { base: "sheet", md: "dialog" },
          allowSheet: false,
          handle,
          componentName: "TestOverlay",
        },
        400,
      )
      activeMounts.push(hook)

      // Runtime fallback: "sheet" -> "drawer" with deduplicated dev warning
      expect(hook.current.surface).toBe("drawer")
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(warnSpy.mock.calls[0]?.[0]).toContain("[systheme]")

      // Opening via handle routes through hook lifecycle and surfaces payload
      act(() => {
        handle.open("row-a")
      })
      expect(hook.current.open).toBe(true)
      expect(hook.current.activeTriggerId).toBe("row-a")
      expect(hook.current.payload).toEqual({ label: "Row A" })

      act(() => {
        handle.close()
      })
      expect(hook.current.open).toBe(false)
    } finally {
      warnSpy.mockRestore()
      cleanupA()
    }
  })

  it("defers trigger metadata and lastOpenTriggerRef mutations until onOpenChange accepts and skips disabled triggers", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()
    let vetoOpen = true
    const onOpenChange = vi.fn(
      (nextOpen: boolean, details: AdaptiveOverlayChangeEventDetails) => {
        if (nextOpen && vetoOpen) {
          details.cancel()
        }
      },
    )

    // 1. With handle: vetoed trigger click & vetoed handle.open() must not mutate handle state or lastOpenTriggerRef
    const withHandle = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
      handle,
      onOpenChange,
    })
    activeMounts.push(withHandle)

    const makeConnectedEl = () => {
      const el = new window.HTMLElement() as HTMLElement & {
        isConnected: boolean
        ownerDocument: Document
        focus: () => void
      }
      Object.defineProperty(el, "isConnected", {
        configurable: true,
        value: true,
      })
      Object.defineProperty(el, "ownerDocument", {
        configurable: true,
        value: document,
      })
      el.focus = () => {}
      return el
    }

    const triggerElA = makeConnectedEl()
    const triggerElB = makeConnectedEl()
    const cleanupA = handle.registerTrigger("t-a", {
      element: triggerElA,
      payload: { label: "A" },
    })
    const cleanupB = handle.registerTrigger("t-b", {
      element: triggerElB,
      payload: { label: "B" },
    })

    try {
      // Vetoed click on t-a via getTriggerProps().onClick
      act(() => {
        const triggerProps = withHandle.current.getTriggerProps({
          id: "t-a",
          payload: { label: "A" },
        })
        triggerProps.onClick({
          defaultPrevented: false,
          currentTarget: triggerElA,
        } as unknown as React.MouseEvent<HTMLElement>)
        withHandle.current
          .getRootProps()
          .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
      })

      expect(withHandle.current.open).toBe(false)
      expect(withHandle.current.activeTriggerId).toBeNull()
      expect(withHandle.current.payload).toBeUndefined()
      expect(handle.getSnapshot().activeTriggerId).toBeNull()
      expect(handle.getSnapshot().payload).toBeUndefined()
      const finalFocusAfterVetoClick = withHandle.current.getContentProps()
        .finalFocus as (t: "keyboard") => unknown
      expect(finalFocusAfterVetoClick("keyboard")).toBe(true)

      // Vetoed handle.open("t-b") must also NOT overwrite lastOpenTriggerRef
      act(() => {
        handle.open("t-b")
      })
      expect(withHandle.current.open).toBe(false)
      expect(withHandle.current.activeTriggerId).toBeNull()
      const finalFocusAfterVetoHandleOpen = withHandle.current.getContentProps()
        .finalFocus as (t: "keyboard") => unknown
      expect(finalFocusAfterVetoHandleOpen("keyboard")).toBe(true)

      // Allow open on t-a -> commits activeTriggerId, payload, and lastOpenTriggerRef
      vetoOpen = false
      act(() => {
        const triggerProps = withHandle.current.getTriggerProps({
          id: "t-a",
          payload: { label: "A" },
        })
        triggerProps.onClick({
          defaultPrevented: false,
          currentTarget: triggerElA,
        } as unknown as React.MouseEvent<HTMLElement>)
        withHandle.current
          .getRootProps()
          .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
      })
      expect(withHandle.current.open).toBe(true)
      expect(withHandle.current.activeTriggerId).toBe("t-a")
      expect(withHandle.current.payload).toEqual({ label: "A" })

      // Close, then re-enable veto and call handle.open("t-b") -> lastOpenTriggerRef must still point to t-a (not t-b)
      act(() => {
        handle.close()
      })
      vetoOpen = true
      cleanupA()
      act(() => {
        handle.open("t-b")
      })
      const finalFocusAfterSecondVeto = withHandle.current.getContentProps()
        .finalFocus as (t: "keyboard") => unknown
      // activeTriggerId is still "t-a" (whose registration was cleaned up), so fallback uses lastOpenTriggerRef
      expect(finalFocusAfterSecondVeto("keyboard")).toBe(triggerElA)
    } finally {
      cleanupA()
      cleanupB()
    }

    // 2. Inline (no handle): vetoed click and disabled click must not mutate inlineTriggerState or lastOpenTriggerRef
    let inlineVeto = true
    const inlineHook = mountOverlayHook({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
      onOpenChange: (nextOpen, details) => {
        if (nextOpen && inlineVeto) {
          details.cancel()
        }
      },
    })
    activeMounts.push(inlineHook)

    const inlineEl = makeConnectedEl()

    act(() => {
      const triggerProps = inlineHook.current.getTriggerProps({
        id: "inline-1",
        payload: { label: "Inline 1" },
      })
      triggerProps.onClick({
        defaultPrevented: false,
        currentTarget: inlineEl,
      } as unknown as React.MouseEvent<HTMLElement>)
      inlineHook.current
        .getRootProps()
        .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
    })
    expect(inlineHook.current.open).toBe(false)
    expect(inlineHook.current.activeTriggerId).toBeNull()
    expect(inlineHook.current.payload).toBeUndefined()
    const inlineFinalFocusVeto = inlineHook.current.getContentProps()
      .finalFocus as (t: "keyboard") => unknown
    expect(inlineFinalFocusVeto("keyboard")).toBe(true)

    // Disabled overlay: clicking trigger must be ignored completely
    inlineVeto = false
    inlineHook.rerender({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
      disabled: true,
    })
    act(() => {
      const triggerProps = inlineHook.current.getTriggerProps({
        id: "inline-disabled",
        payload: { label: "Disabled" },
      })
      triggerProps.onClick({
        defaultPrevented: false,
        currentTarget: inlineEl,
      } as unknown as React.MouseEvent<HTMLElement>)
    })
    expect(inlineHook.current.activeTriggerId).toBeNull()
    expect(inlineHook.current.payload).toBeUndefined()
    const inlineFinalFocusDisabled = inlineHook.current.getContentProps()
      .finalFocus as (t: "keyboard") => unknown
    expect(inlineFinalFocusDisabled("keyboard")).toBe(true)

    // Enabled + accepted open -> commits inline trigger metadata and lastOpenTriggerRef
    inlineHook.rerender({
      nativeSurface: "dialog",
      responsive: { base: "drawer", md: "dialog" },
      disabled: false,
    })
    act(() => {
      const triggerProps = inlineHook.current.getTriggerProps({
        id: "inline-ok",
        payload: { label: "Accepted" },
      })
      triggerProps.onClick({
        defaultPrevented: false,
        currentTarget: inlineEl,
      } as unknown as React.MouseEvent<HTMLElement>)
      inlineHook.current
        .getRootProps()
        .onOpenChange(true, createCancelableOverlayDetails("trigger-press"))
    })
    expect(inlineHook.current.open).toBe(true)
    expect(inlineHook.current.activeTriggerId).toBe("inline-ok")
    expect(inlineHook.current.payload).toEqual({ label: "Accepted" })
    const inlineFinalFocusAccepted = inlineHook.current.getContentProps()
      .finalFocus as (t: "keyboard") => unknown
    expect(inlineFinalFocusAccepted("keyboard")).toBe(inlineEl)
  })
})
