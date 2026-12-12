import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  useStagedValue,
  type StagedValueOverlayLike,
  type UseStagedValueOptions,
  type UseStagedValueResult,
} from "@/hooks/use-staged-value"

interface FakeDomElement {
  readonly nodeType: 1
  readonly nodeName: string
  readonly tagName: string
  readonly children: FakeDomNode[]
  parentNode: FakeDomElement | null
  namespaceURI: string
  ownerDocument: FakeDocument
  get firstChild(): FakeDomNode | null
  get lastChild(): FakeDomNode | null
  get nextSibling(): FakeDomNode | null
  get previousSibling(): FakeDomNode | null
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
  const el: FakeDomElement = {
    nodeType: 1,
    nodeName: tag.toUpperCase(),
    tagName: tag.toUpperCase(),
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
  const prevWindowDesc = Object.getOwnPropertyDescriptor(globalThis, "window")
  const prevDocumentDesc = Object.getOwnPropertyDescriptor(
    globalThis,
    "document",
  )
  const prevActEnvDesc = Object.getOwnPropertyDescriptor(
    globalThis,
    "IS_REACT_ACT_ENVIRONMENT",
  )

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
    createElement(tag: string) {
      return createFakeElement(tag, fakeDoc)
    },
    createTextNode(text: string): FakeTextNode {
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
    value: fakeWin,
    configurable: true,
    writable: true,
  })
  Object.defineProperty(globalThis, "document", {
    value: fakeDoc,
    configurable: true,
    writable: true,
  })
  Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
    value: true,
    configurable: true,
    writable: true,
  })

  const container = createFakeElement("div", fakeDoc)

  return {
    container,
    restore() {
      if (prevWindowDesc === undefined) {
        Reflect.deleteProperty(globalThis, "window")
      } else {
        Object.defineProperty(globalThis, "window", prevWindowDesc)
      }
      if (prevDocumentDesc === undefined) {
        Reflect.deleteProperty(globalThis, "document")
      } else {
        Object.defineProperty(globalThis, "document", prevDocumentDesc)
      }
      if (prevActEnvDesc === undefined) {
        Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT")
      } else {
        Object.defineProperty(
          globalThis,
          "IS_REACT_ACT_ENVIRONMENT",
          prevActEnvDesc,
        )
      }
    },
  }
}

interface MountedHook<T> {
  readonly current: UseStagedValueResult<T>
  readonly rerender: (nextOptions: UseStagedValueOptions<T>) => void
  readonly unmount: () => void
}

const activeCleanups: Array<() => void> = []

afterEach(() => {
  while (activeCleanups.length > 0) {
    activeCleanups.pop()?.()
  }
})

function mountStagedValue<T>(
  initialOptions: UseStagedValueOptions<T>,
  renderOptions = (options: UseStagedValueOptions<T>) => options,
): MountedHook<T> {
  const dom = createFakeDom()
  let latest!: UseStagedValueResult<T>
  let currentOptions = initialOptions

  function Host({ options }: { readonly options: UseStagedValueOptions<T> }) {
    latest = useStagedValue<T>(renderOptions(options))
    return null
  }

  const root = createRoot(dom.container as unknown as Element)
  act(() => {
    root.render(createElement(Host, { options: currentOptions }))
  })

  let unmounted = false
  const cleanup = () => {
    if (unmounted) return
    unmounted = true
    act(() => {
      root.unmount()
    })
    dom.restore()
  }
  activeCleanups.push(cleanup)

  return {
    get current() {
      return latest
    },
    rerender(nextOptions) {
      currentOptions = nextOptions
      act(() => {
        root.render(createElement(Host, { options: currentOptions }))
      })
    },
    unmount: cleanup,
  }
}

describe("useStagedValue — uncontrolled lifecycle", () => {
  it("stages draft edits, tracks isDirty, discards without notifying, commits, and resets", () => {
    const onValueChange = vi.fn()
    const hook = mountStagedValue<string>({
      defaultValue: "all",
      onValueChange,
    })

    expect(hook.current.committed).toBe("all")
    expect(hook.current.draft).toBe("all")
    expect(hook.current.isDirty).toBe(false)

    // Staging draft edits never fires onValueChange
    act(() => {
      hook.current.setDraft("open")
    })
    expect(hook.current.committed).toBe("all")
    expect(hook.current.draft).toBe("open")
    expect(hook.current.isDirty).toBe(true)
    expect(onValueChange).not.toHaveBeenCalled()

    // Functional updater chains cleanly in the same batch
    act(() => {
      hook.current.setDraft((prev) => `${prev}:urgent`)
      hook.current.setDraft((prev) => `${prev}:mine`)
    })
    expect(hook.current.draft).toBe("open:urgent:mine")
    expect(hook.current.isDirty).toBe(true)

    // discard() restores committed without calling onValueChange
    act(() => {
      hook.current.discard()
    })
    expect(hook.current.committed).toBe("all")
    expect(hook.current.draft).toBe("all")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).not.toHaveBeenCalled()

    // commit() when clean is a no-op
    act(() => {
      hook.current.commit()
    })
    expect(onValueChange).not.toHaveBeenCalled()

    // commit() applies current draft and notifies onValueChange
    act(() => {
      hook.current.setDraft("closed")
    })
    act(() => {
      hook.current.commit()
    })
    expect(hook.current.committed).toBe("closed")
    expect(hook.current.draft).toBe("closed")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("closed")

    // commit(overrideValue) commits override directly and syncs draft
    act(() => {
      hook.current.setDraft("ignored-draft")
    })
    act(() => {
      hook.current.commit("archived")
    })
    expect(hook.current.committed).toBe("archived")
    expect(hook.current.draft).toBe("archived")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith("archived")

    // reset(nextValue) updates both committed and draft and notifies when changed
    act(() => {
      hook.current.setDraft("pending")
    })
    act(() => {
      hook.current.reset("all")
    })
    expect(hook.current.committed).toBe("all")
    expect(hook.current.draft).toBe("all")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(3)
    expect(onValueChange).toHaveBeenLastCalledWith("all")

    // reset() to the already-committed value cleans draft without duplicate notification
    act(() => {
      hook.current.setDraft("temp")
    })
    act(() => {
      hook.current.reset("all")
    })
    expect(hook.current.committed).toBe("all")
    expect(hook.current.draft).toBe("all")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(3)
  })

  it("supports same-tick setDraft followed immediately by commit()", () => {
    const onValueChange = vi.fn()
    const hook = mountStagedValue<number>({
      defaultValue: 1,
      onValueChange,
    })

    act(() => {
      hook.current.setDraft((n) => n + 4)
      hook.current.commit()
    })

    expect(hook.current.committed).toBe(5)
    expect(hook.current.draft).toBe(5)
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(5)
  })
})

describe("useStagedValue — controlled lifecycle & custom isEqual", () => {
  it("syncs external value updates, isolates setDraft, commits draft or override, and discards to controlled value", () => {
    const onValueChange = vi.fn()
    const hook = mountStagedValue<string>({
      value: "alpha",
      onValueChange,
    })

    expect(hook.current.committed).toBe("alpha")
    expect(hook.current.draft).toBe("alpha")
    expect(hook.current.isDirty).toBe(false)

    // setDraft mutates only draft; committed remains controlled value
    act(() => {
      hook.current.setDraft("beta")
    })
    expect(hook.current.committed).toBe("alpha")
    expect(hook.current.draft).toBe("beta")
    expect(hook.current.isDirty).toBe(true)
    expect(onValueChange).not.toHaveBeenCalled()

    // commit() notifies parent; committed stays parent-owned until rerender
    act(() => {
      hook.current.commit()
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("beta")
    expect(hook.current.committed).toBe("alpha")

    // Parent applies the update
    hook.rerender({ value: "beta", onValueChange })
    expect(hook.current.committed).toBe("beta")
    expect(hook.current.draft).toBe("beta")
    expect(hook.current.isDirty).toBe(false)

    // Dirty draft discarded back to controlled value
    act(() => {
      hook.current.setDraft("gamma")
    })
    expect(hook.current.isDirty).toBe(true)
    act(() => {
      hook.current.discard()
    })
    expect(hook.current.draft).toBe("beta")
    expect(hook.current.committed).toBe("beta")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(1)

    // External value change syncs committed AND draft immediately (even when dirty)
    act(() => {
      hook.current.setDraft("stale-draft")
    })
    expect(hook.current.isDirty).toBe(true)
    hook.rerender({ value: "external-reset", onValueChange })
    expect(hook.current.committed).toBe("external-reset")
    expect(hook.current.draft).toBe("external-reset")
    expect(hook.current.isDirty).toBe(false)

    // commit(override) notifies immediately with override
    act(() => {
      hook.current.commit("omega")
    })
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith("omega")
    expect(hook.current.draft).toBe("omega")
    hook.rerender({ value: "omega", onValueChange })
    expect(hook.current.committed).toBe("omega")
    expect(hook.current.isDirty).toBe(false)

    // reset(nextValue) notifies parent when changed
    act(() => {
      hook.current.reset("alpha")
    })
    expect(onValueChange).toHaveBeenCalledTimes(3)
    expect(onValueChange).toHaveBeenLastCalledWith("alpha")
    hook.rerender({ value: "alpha", onValueChange })
    expect(hook.current.committed).toBe("alpha")
    expect(hook.current.draft).toBe("alpha")
    expect(hook.current.isDirty).toBe(false)
  })

  it("handles controlled undefined values and explicit commit(undefined) cleanly", () => {
    const onValueChange = vi.fn()
    const hook = mountStagedValue<string | undefined>({
      value: undefined,
      onValueChange,
    })

    expect(hook.current.committed).toBeUndefined()
    expect(hook.current.draft).toBeUndefined()
    expect(hook.current.isDirty).toBe(false)

    hook.rerender({ value: "selected", onValueChange })
    expect(hook.current.committed).toBe("selected")
    expect(hook.current.draft).toBe("selected")

    // commit(undefined) explicitly overrides draft with undefined
    act(() => {
      hook.current.setDraft("drafted")
    })
    act(() => {
      hook.current.commit(undefined)
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(undefined)

    // Controlled transition back to undefined stays synced
    hook.rerender({ value: undefined, onValueChange })
    expect(hook.current.committed).toBeUndefined()
    expect(hook.current.draft).toBeUndefined()
    expect(hook.current.isDirty).toBe(false)
  })

  it("treats a new reference as a controlled change without looping on a fresh array", () => {
    const hook = mountStagedValue<string[]>({ value: [] }, () => ({
      value: [],
    }))
    act(() => hook.current.setDraft(["trial"]))
    expect(hook.current.draft).toEqual([])
    expect(hook.current.isDirty).toBe(false)
  })

  it("keeps a structural draft through equivalent caller and parent updates", () => {
    const isEqual = (a: string[], b: string[]) =>
      a.length === b.length && a.every((value, i) => value === b[i])
    const hook = mountStagedValue<string[]>({ value: [] }, (options) => ({
      value: [...(options.value ?? [])],
      isEqual,
    }))
    act(() => hook.current.setDraft(["todo"]))
    hook.rerender({ value: [] })
    expect(hook.current.draft).toEqual(["todo"])
    expect(hook.current.isDirty).toBe(true)
    hook.rerender({ value: ["done"] })
    expect(hook.current.draft).toEqual(["done"])
    expect(hook.current.isDirty).toBe(false)
    hook.rerender({ value: [] })
    expect(hook.current.draft).toEqual([])
    const stable = mountStagedValue<string[]>({ defaultValue: [] })
    act(() => stable.current.setDraft(["todo"]))
    stable.rerender({ defaultValue: [] })
    expect(stable.current.draft).toEqual(["todo"])
  })

  it("uses custom isEqual for Date timestamps and shallow arrays without redundant notifications", () => {
    const isSameDate = (a: Date | null, b: Date | null): boolean =>
      a === null || b === null ? a === b : a.getTime() === b.getTime()

    const onDateChange = vi.fn()
    const baseMs = Date.UTC(2026, 4, 15)
    const dateHook = mountStagedValue<Date | null>({
      value: new Date(baseMs),
      onValueChange: onDateChange,
      isEqual: isSameDate,
    })

    // Fresh Date with same timestamp keeps isDirty false and skips onValueChange
    act(() => {
      dateHook.current.setDraft(new Date(baseMs))
    })
    expect(dateHook.current.isDirty).toBe(false)
    act(() => {
      dateHook.current.commit()
    })
    expect(onDateChange).not.toHaveBeenCalled()

    // In-progress draft survives a parent rerender passing a semantically equal Date
    const editedMs = Date.UTC(2026, 4, 20)
    act(() => {
      dateHook.current.setDraft(new Date(editedMs))
    })
    expect(dateHook.current.isDirty).toBe(true)
    dateHook.rerender({
      value: new Date(baseMs),
      onValueChange: onDateChange,
      isEqual: isSameDate,
    })
    expect(dateHook.current.draft?.getTime()).toBe(editedMs)
    expect(dateHook.current.isDirty).toBe(true)

    // Shallow array equality drives isDirty and prevents redundant commit calls
    const areStringArraysEqual = (
      a: readonly string[],
      b: readonly string[],
    ): boolean => a.length === b.length && a.every((item, i) => item === b[i])

    const onTagsChange = vi.fn()
    const arrayHook = mountStagedValue<readonly string[]>({
      defaultValue: ["a", "b"],
      onValueChange: onTagsChange,
      isEqual: areStringArraysEqual,
    })

    act(() => {
      arrayHook.current.setDraft(["a", "b"])
    })
    expect(arrayHook.current.isDirty).toBe(false)
    act(() => {
      arrayHook.current.commit()
    })
    expect(onTagsChange).not.toHaveBeenCalled()

    act(() => {
      arrayHook.current.setDraft(["a", "b", "c"])
    })
    expect(arrayHook.current.isDirty).toBe(true)
    act(() => {
      arrayHook.current.commit()
    })
    expect(onTagsChange).toHaveBeenCalledTimes(1)
    expect(onTagsChange).toHaveBeenLastCalledWith(["a", "b", "c"])
  })
})

describe("useStagedValue — bindOverlay() & SSR", () => {
  it("discards uncommitted draft on onOpenChangeComplete(false), preserves original callback, and keeps committed values intact", () => {
    const onValueChange = vi.fn()
    const rawOnOpenChangeComplete = vi.fn()
    const hook = mountStagedValue<string>({
      defaultValue: "initial",
      onValueChange,
    })

    const sentinel = { tag: "preserved" }
    const bound = hook.current.bindOverlay({
      meta: sentinel,
      root: {
        onOpenChangeComplete: rawOnOpenChangeComplete,
      },
    })

    // Non-destructive wrapper preserves sibling properties
    expect(bound.meta).toBe(sentinel)

    act(() => {
      hook.current.setDraft("unsaved")
    })
    expect(hook.current.draft).toBe("unsaved")
    expect(hook.current.isDirty).toBe(true)

    // Opening completion does NOT discard
    act(() => {
      bound.root.onOpenChangeComplete?.(true)
    })
    expect(rawOnOpenChangeComplete).toHaveBeenCalledWith(true)
    expect(hook.current.draft).toBe("unsaved")
    expect(hook.current.isDirty).toBe(true)

    // Close completion discards uncommitted draft after exit finishes
    act(() => {
      bound.root.onOpenChangeComplete?.(false)
    })
    expect(rawOnOpenChangeComplete).toHaveBeenCalledWith(false)
    expect(hook.current.committed).toBe("initial")
    expect(hook.current.draft).toBe("initial")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).not.toHaveBeenCalled()

    // Committed values remain intact when close completes after Apply
    act(() => {
      hook.current.setDraft("saved")
      hook.current.commit()
    })
    act(() => {
      bound.root.onOpenChangeComplete?.(false)
    })
    expect(hook.current.committed).toBe("saved")
    expect(hook.current.draft).toBe("saved")
    expect(hook.current.isDirty).toBe(false)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("saved")
  })

  it("syncs draft on false -> true open transitions, respects onOpenChange cancellation, and avoids premature exit flash", () => {
    const dom = createFakeDom()
    const rawOnOpenChange = vi.fn()
    const rawOnOpenChangeComplete = vi.fn()
    const onValueChange = vi.fn()

    let staged!: UseStagedValueResult<string>
    let bound!: StagedValueOverlayLike

    function BoundHost({ open }: { readonly open: boolean }) {
      staged = useStagedValue<string>({
        defaultValue: "v1",
        onValueChange,
      })
      bound = staged.bindOverlay({
        root: {
          open,
          onOpenChange: rawOnOpenChange,
          onOpenChangeComplete: rawOnOpenChangeComplete,
        },
      })
      return null
    }

    const root = createRoot(dom.container as unknown as Element)
    activeCleanups.push(() => {
      act(() => {
        root.unmount()
      })
      dom.restore()
    })

    // Start closed, mutate draft while closed, then transition open false -> true
    act(() => {
      root.render(createElement(BoundHost, { open: false }))
    })
    act(() => {
      staged.setDraft("stale-while-closed")
    })
    expect(staged.draft).toBe("stale-while-closed")

    act(() => {
      root.render(createElement(BoundHost, { open: true }))
    })
    expect(staged.draft).toBe("v1")
    expect(staged.isDirty).toBe(false)

    // While open, edits are preserved across rerenders
    act(() => {
      staged.setDraft("editing")
    })
    act(() => {
      root.render(createElement(BoundHost, { open: true }))
    })
    expect(staged.draft).toBe("editing")
    expect(staged.isDirty).toBe(true)

    // Dismissal request via onOpenChange(false) does NOT discard before exit completes
    act(() => {
      bound.root.onOpenChange?.(false, { reason: "outside-press" })
    })
    expect(rawOnOpenChange).toHaveBeenCalledWith(false, {
      reason: "outside-press",
    })
    expect(staged.draft).toBe("editing")

    // Transition open true -> false (exit animation running) still preserves draft
    act(() => {
      root.render(createElement(BoundHost, { open: false }))
    })
    expect(staged.draft).toBe("editing")

    // Canceled open request does NOT discard draft
    rawOnOpenChange.mockImplementationOnce(
      (_nextOpen: boolean, details?: { isCanceled?: boolean }) => {
        if (details) {
          details.isCanceled = true
        }
      },
    )
    act(() => {
      bound.root.onOpenChange?.(true, { isCanceled: false })
    })
    expect(staged.draft).toBe("editing")

    // Uncanceled open request syncs draft back to committed
    act(() => {
      bound.root.onOpenChange?.(true, { isCanceled: false })
    })
    expect(staged.draft).toBe("v1")
    expect(staged.isDirty).toBe(false)
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("type-checks structurally with useAdaptiveOverlay() without importing overlay modules in core hook", () => {
    const VerifyTypes = () => {
      const overlay = useAdaptiveOverlay({ nativeSurface: "dialog" })
      const staged = useStagedValue({ defaultValue: "all" })
      const boundOverlay = staged.bindOverlay(overlay)
      return {
        open: boundOverlay.open,
        surface: boundOverlay.surface,
        root: boundOverlay.root,
        trigger: boundOverlay.trigger,
      }
    }
    expect(typeof VerifyTypes).toBe("function")
  })

  it("renders deterministically under SSR renderToString with zero console warnings", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    function SsrFixture({ value }: { readonly value: string }) {
      const controlled = useStagedValue({ value })
      const uncontrolled = useStagedValue({ defaultValue: "draft-default" })
      const bound = uncontrolled.bindOverlay({
        root: {
          open: false,
          onOpenChangeComplete() {},
        },
      })
      return createElement(
        "div",
        null,
        `${controlled.committed}:${controlled.draft}:${String(controlled.isDirty)}|${uncontrolled.committed}:${uncontrolled.draft}:${String(bound.root.open)}`,
      )
    }

    const first = renderToString(createElement(SsrFixture, { value: "ssr" }))
    const second = renderToString(createElement(SsrFixture, { value: "ssr" }))

    expect(first).toBe(
      "<div>ssr:ssr:false|draft-default:draft-default:false</div>",
    )
    expect(second).toBe(first)
    expect(warnSpy).not.toHaveBeenCalled()
    expect(errorSpy).not.toHaveBeenCalled()
  })
})
