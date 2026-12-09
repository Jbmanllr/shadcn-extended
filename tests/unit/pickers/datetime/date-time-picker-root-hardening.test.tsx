import fs from "node:fs"
import path from "node:path"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  DateTimePickerCalendarBase,
  DateTimePickerContainerContext,
  DateTimePickerNowBase,
  DateTimePickerPanelBase,
  DateTimePickerRootBase,
  DateTimePickerTimeInputBase,
  DateTimePickerTriggerBase,
  buildDateTimeDayGrid,
  useDateTimePicker,
  useDateTimePickerActions,
  useDateTimePickerConfig,
  type DateTimePickerActionsContextValue,
  type DateTimePickerConfigContextValue,
  type UseDateTimePickerResult,
} from "@/components/ui/date-time-picker-base"
import {
  SysthemeDateTimePicker,
  SysthemeDateTimePickerTab,
  SysthemeDateTimePickerTabPanel,
  SysthemeDateTimePickerTabs,
  SysthemeDateTimePickerTabsList,
  SysthemeDateTimePickerTimeInput,
} from "@/components/ui/systheme-date-time-picker"
import {
  TimePickerContainerContext,
  useTimePickerActions,
  type TimePickerActionsContextValue,
} from "@/components/ui/time-picker-base"
import { getWallDateTimeParts } from "@systheme/time/dst"

function toUtcIso(date: Date | undefined): string | undefined {
  return date !== undefined ? Date.prototype.toISOString.call(date) : undefined
}

interface FakeElement {
  nodeType: number
  tagName: string
  nodeName: string
  namespaceURI: string
  ownerDocument: FakeDocument
  parentNode: FakeElement | null
  childNodes: FakeElement[]
  firstChild: FakeElement | null
  lastChild: FakeElement | null
  nextSibling: FakeElement | null
  previousSibling: FakeElement | null
  style: Record<string, string>
  attributes: Map<string, string>
  value: string
  defaultValue: string
  type: string
  name: string
  disabled: boolean
  readOnly: boolean
  required: boolean
  tabIndex: number
  isConnected: boolean
  willValidate: boolean
  validationMessage: string
  form: FakeElement | null
  listeners: Map<string, Set<(event: unknown) => void>>
  setAttribute(name: string, value: string): void
  getAttribute(name: string): string | null
  hasAttribute(name: string): boolean
  removeAttribute(name: string): void
  appendChild(child: FakeElement): FakeElement
  removeChild(child: FakeElement): FakeElement
  insertBefore(child: FakeElement, ref: FakeElement | null): FakeElement
  addEventListener(
    type: string,
    cb: (event: unknown) => void,
    options?: boolean | AddEventListenerOptions,
  ): void
  removeEventListener(
    type: string,
    cb: (event: unknown) => void,
    options?: boolean | EventListenerOptions,
  ): void
  dispatchEvent(event: {
    type: string
    target?: unknown
    defaultPrevented?: boolean
  }): boolean
  setCustomValidity(msg: string): void
  closest(selector: string): FakeElement | null
  contains(node: unknown): boolean
  focus(): void
}

interface FakeDocument {
  nodeType: number
  visibilityState: string
  activeElement: FakeElement | null
  defaultView: unknown
  body: FakeElement
  documentElement: FakeElement
  listeners: Map<string, Set<(event: unknown) => void>>
  createElement(tag: string): FakeElement
  createElementNS(ns: string, tag: string): FakeElement
  createTextNode(text: string): FakeElement
  createComment(text: string): FakeElement
  getElementById(id: string): FakeElement | null
  addEventListener(
    type: string,
    cb: (event: unknown) => void,
    options?: boolean | AddEventListenerOptions,
  ): void
  removeEventListener(
    type: string,
    cb: (event: unknown) => void,
    options?: boolean | EventListenerOptions,
  ): void
  dispatchEvent(event: { type: string; target?: unknown }): boolean
}

function createFakeDomEnv() {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true

  const allElements = new Set<FakeElement>()

  function linkSiblings(parent: FakeElement) {
    parent.firstChild = parent.childNodes[0] ?? null
    parent.lastChild = parent.childNodes[parent.childNodes.length - 1] ?? null
    for (let i = 0; i < parent.childNodes.length; i += 1) {
      const node = parent.childNodes[i]!
      node.previousSibling = parent.childNodes[i - 1] ?? null
      node.nextSibling = parent.childNodes[i + 1] ?? null
    }
  }

  const HTMLButtonElementClass = class {}
  const HTMLInputElementClass = class {}
  const HTMLFormElementClass = class {}
  const HTMLElementClass = class {}
  const HTMLIFrameElementClass = class {}
  const NodeClass = class {}

  function setSubtreeConnected(node: FakeElement, connected: boolean) {
    node.isConnected = connected
    for (const child of node.childNodes) {
      setSubtreeConnected(child, connected)
    }
  }

  function makeElement(
    doc: FakeDocument,
    tag: string,
    nodeType = 1,
  ): FakeElement {
    const upperTag = tag.toUpperCase()
    const el: FakeElement = {
      nodeType,
      tagName: upperTag,
      nodeName: upperTag,
      namespaceURI: "http://www.w3.org/1999/xhtml",
      ownerDocument: doc,
      parentNode: null,
      childNodes: [],
      firstChild: null,
      lastChild: null,
      nextSibling: null,
      previousSibling: null,
      style: {},
      attributes: new Map(),
      value: "",
      defaultValue: "",
      type: upperTag === "INPUT" ? "text" : "",
      name: "",
      disabled: false,
      readOnly: false,
      required: false,
      tabIndex: 0,
      isConnected: false,
      get willValidate() {
        return !this.disabled && !this.readOnly && this.type !== "hidden"
      },
      validationMessage: "",
      get form() {
        const formAttr = this.attributes.get("form")
        if (formAttr !== undefined) {
          return formAttr.length > 0 ? doc.getElementById(formAttr) : null
        }
        return this.closest("form")
      },
      listeners: new Map(),
      setAttribute(name: string, value: string) {
        this.attributes.set(name, String(value))
        if (name === "disabled") this.disabled = true
        if (name === "readonly") this.readOnly = true
        if (name === "required") this.required = true
        if (name === "name") this.name = String(value)
        if (name === "type") this.type = String(value)
        if (name === "value") this.value = String(value)
      },
      getAttribute(name: string) {
        return this.attributes.get(name) ?? null
      },
      hasAttribute(name: string) {
        return this.attributes.has(name)
      },
      removeAttribute(name: string) {
        this.attributes.delete(name)
        if (name === "disabled") this.disabled = false
        if (name === "readonly") this.readOnly = false
        if (name === "required") this.required = false
      },
      appendChild(child: FakeElement) {
        if (child.parentNode !== null) {
          child.parentNode.removeChild(child)
        }
        child.parentNode = this
        this.childNodes.push(child)
        linkSiblings(this)
        setSubtreeConnected(child, this.isConnected)
        return child
      },
      removeChild(child: FakeElement) {
        const idx = this.childNodes.indexOf(child)
        if (idx >= 0) {
          this.childNodes.splice(idx, 1)
          child.parentNode = null
          child.previousSibling = null
          child.nextSibling = null
          linkSiblings(this)
          setSubtreeConnected(child, false)
        }
        return child
      },
      insertBefore(child: FakeElement, ref: FakeElement | null) {
        if (ref === null) {
          return this.appendChild(child)
        }
        if (child.parentNode !== null) {
          child.parentNode.removeChild(child)
        }
        const idx = this.childNodes.indexOf(ref)
        child.parentNode = this
        if (idx >= 0) {
          this.childNodes.splice(idx, 0, child)
        } else {
          this.childNodes.push(child)
        }
        linkSiblings(this)
        setSubtreeConnected(child, this.isConnected)
        return child
      },
      addEventListener(
        type: string,
        cb: (event: unknown) => void,
        _options?: boolean | AddEventListenerOptions,
      ) {
        let set = this.listeners.get(type)
        if (!set) {
          set = new Set()
          this.listeners.set(type, set)
        }
        set.add(cb)
      },
      removeEventListener(
        type: string,
        cb: (event: unknown) => void,
        _options?: boolean | EventListenerOptions,
      ) {
        this.listeners.get(type)?.delete(cb)
      },
      dispatchEvent(event: {
        type: string
        target?: unknown
        defaultPrevented?: boolean
      }) {
        event.target ??= el
        const captureSet = docCaptureListeners.get(event.type)
        if (captureSet) {
          for (const cb of [...captureSet]) {
            cb(event)
          }
        }
        const set = this.listeners.get(event.type)
        if (set) {
          for (const cb of [...set]) {
            cb(event)
          }
        }
        return !event.defaultPrevented
      },
      setCustomValidity(msg: string) {
        this.validationMessage = msg
      },
      closest(selector: string) {
        let cur: FakeElement | null = el
        while (cur !== null) {
          if (selector === "form" && cur.tagName === "FORM") {
            return cur
          }
          if (
            selector.includes("[hidden]") &&
            (cur.hasAttribute("hidden") ||
              cur.hasAttribute("inert") ||
              (cur as unknown as { inert?: boolean }).inert === true ||
              (cur as unknown as { hidden?: boolean }).hidden === true)
          ) {
            return cur
          }
          cur = cur.parentNode
        }
        return null
      },
      contains(node: unknown) {
        let cur = node as FakeElement | null
        while (cur !== null && typeof cur === "object") {
          if (cur === el) return true
          cur = cur.parentNode ?? null
        }
        return false
      },
      focus() {
        doc.activeElement = this
      },
    }
    if (nodeType === 1) {
      allElements.add(el)
      if (upperTag === "BUTTON") {
        Object.setPrototypeOf(el, HTMLButtonElementClass.prototype)
      } else if (upperTag === "INPUT") {
        Object.setPrototypeOf(el, HTMLInputElementClass.prototype)
      } else if (upperTag === "FORM") {
        Object.setPrototypeOf(el, HTMLFormElementClass.prototype)
      }
    }
    return el
  }

  const docListeners = new Map<string, Set<(event: unknown) => void>>()
  const docCaptureListeners = new Map<string, Set<(event: unknown) => void>>()
  const winListeners = new Map<string, Set<(event: unknown) => void>>()

  function isCaptureOption(
    options?: boolean | AddEventListenerOptions | EventListenerOptions,
  ): boolean {
    return typeof options === "boolean" ? options : Boolean(options?.capture)
  }

  const fakeDoc: FakeDocument = {
    nodeType: 9,
    visibilityState: "visible",
    activeElement: null,
    defaultView: null,
    body: null as unknown as FakeElement,
    documentElement: null as unknown as FakeElement,
    listeners: docListeners,
    createElement(tag: string) {
      return makeElement(fakeDoc, tag, 1)
    },
    createElementNS(_ns: string, tag: string) {
      return makeElement(fakeDoc, tag, 1)
    },
    createTextNode(_text: string) {
      return makeElement(fakeDoc, "#text", 3)
    },
    createComment(_text: string) {
      return makeElement(fakeDoc, "#comment", 8)
    },
    getElementById(id: string) {
      for (const el of allElements) {
        if (el.isConnected && el.getAttribute("id") === id) {
          return el
        }
      }
      return null
    },
    addEventListener(
      type: string,
      cb: (event: unknown) => void,
      options?: boolean | AddEventListenerOptions,
    ) {
      const targetMap = isCaptureOption(options)
        ? docCaptureListeners
        : docListeners
      let set = targetMap.get(type)
      if (!set) {
        set = new Set()
        targetMap.set(type, set)
      }
      set.add(cb)
    },
    removeEventListener(
      type: string,
      cb: (event: unknown) => void,
      options?: boolean | EventListenerOptions,
    ) {
      const targetMap = isCaptureOption(options)
        ? docCaptureListeners
        : docListeners
      targetMap.get(type)?.delete(cb)
    },
    dispatchEvent(event: { type: string; target?: unknown }) {
      const captureSet = docCaptureListeners.get(event.type)
      if (captureSet) {
        for (const cb of [...captureSet]) {
          cb(event)
        }
      }
      const set = docListeners.get(event.type)
      if (set) {
        for (const cb of [...set]) {
          cb(event)
        }
      }
      return true
    },
  }

  fakeDoc.documentElement = makeElement(fakeDoc, "html", 1)
  fakeDoc.documentElement.isConnected = true
  fakeDoc.body = makeElement(fakeDoc, "body", 1)
  fakeDoc.documentElement.appendChild(fakeDoc.body)

  const fakeWin = {
    document: fakeDoc,
    HTMLElement: HTMLElementClass,
    HTMLButtonElement: HTMLButtonElementClass,
    HTMLInputElement: HTMLInputElementClass,
    HTMLFormElement: HTMLFormElementClass,
    HTMLIFrameElement: HTMLIFrameElementClass,
    Node: NodeClass,
    addEventListener(type: string, cb: (event: unknown) => void) {
      let set = winListeners.get(type)
      if (!set) {
        set = new Set()
        winListeners.set(type, set)
      }
      set.add(cb)
    },
    removeEventListener(type: string, cb: (event: unknown) => void) {
      winListeners.get(type)?.delete(cb)
    },
    dispatchEvent(event: { type: string }) {
      const set = winListeners.get(event.type)
      if (set) {
        for (const cb of [...set]) {
          cb(event)
        }
      }
      return true
    },
    matchMedia: () => ({
      matches: false,
      media: "",
      addEventListener() {},
      removeEventListener() {},
      removeListener() {},
    }),
    requestAnimationFrame: (cb: FrameRequestCallback) =>
      setTimeout(() => cb(Date.now()), 0) as unknown as number,
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
  }

  fakeDoc.defaultView = fakeWin
  vi.stubGlobal("window", fakeWin)
  vi.stubGlobal("document", fakeDoc)
  vi.stubGlobal("HTMLElement", fakeWin.HTMLElement)
  vi.stubGlobal("HTMLButtonElement", fakeWin.HTMLButtonElement)
  vi.stubGlobal("HTMLInputElement", fakeWin.HTMLInputElement)
  vi.stubGlobal("HTMLFormElement", fakeWin.HTMLFormElement)
  vi.stubGlobal("HTMLIFrameElement", fakeWin.HTMLIFrameElement)
  vi.stubGlobal("Node", fakeWin.Node)
  vi.stubGlobal("requestAnimationFrame", fakeWin.requestAnimationFrame)
  vi.stubGlobal("cancelAnimationFrame", fakeWin.cancelAnimationFrame)

  const container = fakeDoc.createElement("div")
  fakeDoc.body.appendChild(container)
  const root: Root = createRoot(container as unknown as HTMLElement)

  return {
    fakeDoc,
    fakeWin,
    container,
    root,
    async render(node: ReactNode) {
      await act(async () => {
        root.render(node)
      })
    },
    async unmount() {
      await act(async () => {
        root.unmount()
      })
    },
  }
}

function findByDataSlot(
  node: FakeElement,
  slot: string,
): FakeElement | undefined {
  if (node.getAttribute("data-slot") === slot) {
    return node
  }
  for (const child of node.childNodes) {
    const found = findByDataSlot(child, slot)
    if (found !== undefined) {
      return found
    }
  }
  return undefined
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = undefined
})

describe("DateTimePickerRootBase hardening — docs, month, bounds, zone, intent, clock", () => {
  it("neon:F9 — documents minTime > maxTime as an empty daily window (not an Overnight Window) while preserving intentional dayFullyDisabled semantics", () => {
    const rootSource = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "registry/shadcn/ui/pickers/datetime/date-time-picker-base-root.tsx",
      ),
      "utf8",
    )
    expect(rootSource).not.toContain(
      "minTime > maxTime` defines an **Overnight Window**",
    )
    expect(rootSource).toContain("empty daily window")

    // Intentional astra:F4 runtime semantics remain preserved
    const inverted = buildDateTimeDayGrid({
      ymd: { year: 2026, month: 6, day: 15 },
      timeZone: "UTC",
      minTime: "22:00",
      maxTime: "06:00",
    })
    expect(inverted.dayFullyDisabled).toBe(true)
    expect(inverted.grid.isOvernight).toBe(false)
  })

  it("neon:F5 — preserves uncontrolled WallYearMonth across westward timeZone switches and preserves manual navigation on timezone-only controlled updates", async () => {
    const env = createFakeDomEnv()
    let latest: UseDateTimePickerResult | null = null

    function Probe() {
      latest = useDateTimePicker()
      return null
    }

    // 1. Uncontrolled defaultMonth June 2026 in UTC -> switch westward to America/New_York => stays June 2026
    await env.render(
      <DateTimePickerRootBase
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        timeZone="UTC"
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(getWallDateTimeParts(latest!.state.month, "UTC")).toMatchObject({
      year: 2026,
      month: 6,
    })

    await env.render(
      <DateTimePickerRootBase
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        timeZone="America/New_York"
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(
      getWallDateTimeParts(latest!.state.month, "America/New_York"),
    ).toMatchObject({
      year: 2026,
      month: 6,
    })

    await env.unmount()

    // 2. Controlled value June 15 in UTC -> navigate to August -> switch timeZone to Europe/Paris => stays August 2026
    const env2 = createFakeDomEnv()
    const controlledDate = new Date("2026-06-15T12:00:00.000Z")
    await env2.render(
      <DateTimePickerRootBase value={controlledDate} timeZone="UTC">
        <Probe />
      </DateTimePickerRootBase>,
    )
    await act(async () => {
      latest!.actions.setMonth(new Date("2026-08-01T00:00:00.000Z"))
    })
    expect(getWallDateTimeParts(latest!.state.month, "UTC")).toMatchObject({
      year: 2026,
      month: 8,
    })

    await env2.render(
      <DateTimePickerRootBase value={controlledDate} timeZone="Europe/Paris">
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(
      getWallDateTimeParts(latest!.state.month, "Europe/Paris"),
    ).toMatchObject({
      year: 2026,
      month: 8,
    })

    await env2.unmount()
  })

  it("astra:F5 — enforces active bounds on canReset/reset, staged Apply when constraints tighten, and actions.setValue (keeping DST Disambiguation bypassed)", async () => {
    const env = createFakeDomEnv()
    let latest: UseDateTimePickerResult | null = null
    let internalActions: DateTimePickerActionsContextValue | null = null
    const onValueChange = vi.fn()

    function Probe() {
      latest = useDateTimePicker()
      internalActions = useDateTimePickerActions()
      return null
    }

    // 1. Out-of-bounds resetValue disables canReset and blocks reset()
    await env.render(
      <DateTimePickerRootBase
        timeZone="UTC"
        defaultValue={new Date("2026-06-05T12:00:00.000Z")}
        resetValue={new Date("2026-06-01T12:00:00.000Z")}
        minDateTime={new Date("2026-06-02T00:00:00.000Z")}
        onValueChange={onValueChange}
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(latest!.state.canReset).toBe(false)
    await act(async () => {
      latest!.actions.reset()
    })
    expect(onValueChange).not.toHaveBeenCalled()

    // 2. actions.setValue rejects out-of-bounds instants
    await act(async () => {
      latest!.actions.setValue(new Date("2026-06-01T12:00:00.000Z"))
    })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(toUtcIso(latest!.state.committedValue)).toBe(
      "2026-06-05T12:00:00.000Z",
    )

    // 3. Staged Apply rejects a draft whose minDateTime tightened while open
    await env.render(
      <DateTimePickerRootBase
        timeZone="UTC"
        commitMode="staged"
        defaultOpen
        defaultValue={new Date("2026-06-05T12:00:00.000Z")}
        minDateTime={new Date("2026-06-02T00:00:00.000Z")}
        onValueChange={onValueChange}
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    await act(async () => {
      internalActions!.selectDate(new Date("2026-06-06T12:00:00.000Z"))
    })
    expect(latest!.state.canCommit).toBe(true)

    // Tighten minDateTime past the staged June 6 draft
    await env.render(
      <DateTimePickerRootBase
        timeZone="UTC"
        commitMode="staged"
        defaultOpen
        defaultValue={new Date("2026-06-05T12:00:00.000Z")}
        minDateTime={new Date("2026-06-10T00:00:00.000Z")}
        onValueChange={onValueChange}
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(latest!.state.canCommit).toBe(false)
    let committed = true
    await act(async () => {
      committed = latest!.actions.commit()
    })
    expect(committed).toBe(false)
    expect(onValueChange).not.toHaveBeenCalled()

    await env.unmount()

    // 4. actions.setValue still bypasses DST Disambiguation ("reject") for in-bounds concrete fold instants
    const env2 = createFakeDomEnv()
    const onFoldChange = vi.fn()
    await env2.render(
      <DateTimePickerRootBase
        timeZone="America/New_York"
        dstDisambiguation="reject"
        onValueChange={onFoldChange}
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    const foldInstant = new Date("2026-11-01T06:30:00.000Z")
    await act(async () => {
      latest!.actions.setValue(foldInstant)
    })
    expect(onFoldChange).toHaveBeenCalledTimes(1)
    expect(toUtcIso(latest!.state.committedValue)).toBe(
      "2026-11-01T06:30:00.000Z",
    )
    await env2.unmount()
  })

  it("astra:F7 — reprojects uncontrolled and staged resolved drafts on timeZone change so the next time edit stays on the right civil day", async () => {
    const env = createFakeDomEnv()
    let latest: UseDateTimePickerResult | null = null
    let internalActions: DateTimePickerActionsContextValue | null = null

    function Probe() {
      latest = useDateTimePicker()
      internalActions = useDateTimePickerActions()
      return null
    }

    // 2026-07-01T01:00:00Z = July 1 01:00 UTC = June 30 18:00 PDT in America/Los_Angeles
    await env.render(
      <DateTimePickerRootBase
        defaultValue={new Date("2026-07-01T01:00:00.000Z")}
        timeZone="UTC"
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(latest!.state.ymd).toEqual({ year: 2026, month: 7, day: 1 })

    // Switch zone to America/Los_Angeles
    await env.render(
      <DateTimePickerRootBase
        defaultValue={new Date("2026-07-01T01:00:00.000Z")}
        timeZone="America/Los_Angeles"
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(latest!.state.ymd).toEqual({ year: 2026, month: 6, day: 30 })
    expect(latest!.state.wallTime).toEqual({ hour: 18, minute: 0, second: 0 })

    // Editing displayed 18:00 -> 19:00 must land on June 30 19:00 PDT (2026-07-01T02:00:00Z), NOT July 1 19:00 PDT!
    await act(async () => {
      internalActions!.selectTime("19:00", { close: false })
    })
    expect(toUtcIso(latest!.state.committedValue)).toBe(
      "2026-07-01T02:00:00.000Z",
    )

    await env.unmount()
  })

  it("astra:F17 — preserves committed spring-forward wall-clock intent across clean cancel/discard and abandoned staged edits", async () => {
    const env = createFakeDomEnv()
    let latest: UseDateTimePickerResult | null = null
    let internalActions: DateTimePickerActionsContextValue | null = null
    let currentValue: Date | undefined = new Date("2026-03-07T07:30:00.000Z") // Mar 7 02:30 EST

    function Probe() {
      latest = useDateTimePicker()
      internalActions = useDateTimePickerActions()
      return null
    }

    const renderControlled = async (commitMode: "immediate" | "staged") => {
      await env.render(
        <DateTimePickerRootBase
          value={currentValue}
          onValueChange={(next) => {
            currentValue = next
          }}
          timeZone="America/New_York"
          commitMode={commitMode}
          defaultOpen
        >
          <Probe />
        </DateTimePickerRootBase>,
      )
    }

    await renderControlled("immediate")

    // Move Mar 7 02:30 -> Mar 8 spring-forward (commits 03:30 EDT = 07:30Z, wall intent 02:30)
    await act(async () => {
      internalActions!.selectDate(new Date("2026-03-08T12:00:00.000Z"))
    })
    expect(toUtcIso(currentValue)).toBe("2026-03-08T07:30:00.000Z")
    await renderControlled("immediate")
    expect(latest!.state.wallTime).toEqual({ hour: 2, minute: 30, second: 0 })

    // Cancel and discard on clean state must NOT erase committed 02:30 intent
    await act(async () => {
      latest!.actions.cancel()
      latest!.actions.discard()
    })
    await renderControlled("staged")
    expect(latest!.state.wallTime).toEqual({ hour: 2, minute: 30, second: 0 })

    // Staging an edit and canceling must ALSO preserve committed 02:30 intent
    await act(async () => {
      internalActions!.selectTime("10:00", { close: false })
    })
    await act(async () => {
      latest!.actions.cancel()
    })
    await renderControlled("immediate")
    expect(latest!.state.wallTime).toEqual({ hour: 2, minute: 30, second: 0 })

    // Selecting Mar 9 must restore 02:30 EDT (06:30Z), NOT 03:30 EDT (07:30Z)!
    await act(async () => {
      internalActions!.selectDate(new Date("2026-03-09T12:00:00.000Z"))
    })
    expect(toUtcIso(currentValue)).toBe("2026-03-09T06:30:00.000Z")

    await env.unmount()
  })

  it("astra:F26 — refreshes inline Now availability across minDateTime and refreshes unpinned resolvedToday across civil midnight", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-06-15T23:59:00.000Z"))

    const env = createFakeDomEnv()
    let latestConfig: DateTimePickerConfigContextValue | null = null

    function Probe() {
      latestConfig = useDateTimePickerConfig()
      return null
    }

    await env.render(
      <DateTimePickerRootBase
        timeZone="UTC"
        minDateTime={new Date("2026-06-16T00:00:00.000Z")}
      >
        <Probe />
        <DateTimePickerPanelBase>
          <DateTimePickerNowBase />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )

    const nowButton = findByDataSlot(env.container, "date-time-picker-now")
    expect(nowButton).toBeDefined()
    expect(nowButton!.disabled).toBe(true)
    expect(
      getWallDateTimeParts(latestConfig!.resolvedToday, "UTC"),
    ).toMatchObject({ year: 2026, month: 6, day: 15 })

    // Advance clock 65 seconds across both minDateTime and civil midnight
    await act(async () => {
      vi.advanceTimersByTime(65_000)
    })

    expect(nowButton!.disabled).toBe(false)
    expect(
      getWallDateTimeParts(latestConfig!.resolvedToday, "UTC"),
    ).toMatchObject({ year: 2026, month: 6, day: 16 })

    await env.unmount()
  })

  it("astra:F6 — translates Calendar timeZone overrides for day selection, month navigation, and effectiveMonth projection", async () => {
    // 1. Westward Calendar timeZone override projects root June 2026 (UTC) into America/New_York without slipping back to May 2026
    const westwardHtml = renderToString(
      <DateTimePickerRootBase
        timeZone="UTC"
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
      >
        <DateTimePickerPanelBase>
          <DateTimePickerCalendarBase timeZone="America/New_York" />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )
    expect(westwardHtml).toContain("June 2026")
    expect(westwardHtml).not.toContain("May 2026")

    // 2. Eastward Calendar timeZone="Asia/Tokyo" under root timeZone="UTC":
    //    clicking Tokyo June 12 (2026-06-11T15:00Z) must select June 12 in root UTC,
    //    and advancing to Tokyo July 1 (2026-06-30T15:00Z) must move root month to July 2026.
    const env = createFakeDomEnv()
    let latest: UseDateTimePickerResult | null = null
    const onMonthChange = vi.fn()

    function Probe() {
      latest = useDateTimePicker()
      return null
    }

    await env.render(
      <DateTimePickerRootBase
        timeZone="UTC"
        defaultTime="10:00"
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        onMonthChange={onMonthChange}
      >
        <Probe />
        <DateTimePickerPanelBase>
          <DateTimePickerCalendarBase timeZone="Asia/Tokyo" />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )

    // Find the button for June 12 (data-day="2026-06-12") and click it via React's onClick prop
    function findElement(
      node: FakeElement,
      pred: (el: FakeElement) => boolean,
    ): FakeElement | undefined {
      if (pred(node)) return node
      for (const child of node.childNodes) {
        const found = findElement(child, pred)
        if (found !== undefined) return found
      }
      return undefined
    }

    function invokeReactClick(el: FakeElement) {
      const propsKey = Object.keys(el).find((k) =>
        k.startsWith("__reactProps$"),
      )
      expect(propsKey).toBeDefined()
      const reactProps = (
        el as unknown as Record<string, { onClick?: (e: unknown) => void }>
      )[propsKey!]
      reactProps?.onClick?.({
        preventDefault() {},
        stopPropagation() {},
        currentTarget: el,
        target: el,
      })
    }

    const june12Cell = findElement(
      env.container,
      (el) =>
        el.tagName === "TD" && el.getAttribute("data-day") === "2026-06-12",
    )
    const june12Btn =
      june12Cell !== undefined
        ? findElement(june12Cell, (el) => el.tagName === "BUTTON")
        : undefined
    expect(june12Btn).toBeDefined()
    await act(async () => {
      invokeReactClick(june12Btn!)
    })
    expect(latest!.state.ymd).toEqual({ year: 2026, month: 6, day: 12 })
    expect(toUtcIso(latest!.state.committedValue)).toBe(
      "2026-06-12T10:00:00.000Z",
    )

    const nextMonthBtn = findElement(
      env.container,
      (el) =>
        el.tagName === "BUTTON" &&
        (el.getAttribute("aria-label")?.toLowerCase().includes("next") ??
          false),
    )
    expect(nextMonthBtn).toBeDefined()
    await act(async () => {
      invokeReactClick(nextMonthBtn!)
    })
    expect(getWallDateTimeParts(latest!.state.month, "UTC")).toMatchObject({
      year: 2026,
      month: 7,
    })

    await env.unmount()
  })

  it("astra:F30 — Calendar-level today override controls the default year-dropdown horizon", () => {
    const html = renderToString(
      <DateTimePickerRootBase
        timeZone="UTC"
        today={new Date("2026-06-15T12:00:00.000Z")}
        defaultMonth={new Date("2040-06-01T00:00:00.000Z")}
      >
        <DateTimePickerPanelBase>
          <DateTimePickerCalendarBase
            today={new Date("2040-06-15T12:00:00.000Z")}
            captionLayout="dropdown-years"
          />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )
    // With Calendar today=2040, default endMonth horizon is 2040 + 10 = 2050 (not 2026 + 10 = 2036).
    expect(html).toContain(">2050</option>")
  })

  it("astra:F8 — assigns Partial Selection custom validity only to the single winning input matching the proxy form and resyncs when input form/disabled changes", async () => {
    const env = createFakeDomEnv()
    let internalActions: DateTimePickerActionsContextValue | null = null

    function Probe() {
      internalActions = useDateTimePickerActions()
      return null
    }

    function findAllByTag(node: FakeElement, tag: string): FakeElement[] {
      const results: FakeElement[] = []
      if (node.tagName === tag) results.push(node)
      for (const child of node.childNodes) {
        results.push(...findAllByTag(child, tag))
      }
      return results
    }

    const renderForm = async (firstInputForm?: string) => {
      await env.render(
        <div>
          <form id="form-a">
            <DateTimePickerRootBase
              timeZone="UTC"
              commitMode="immediate"
              name="scheduledAt"
            >
              <Probe />
              <DateTimePickerPanelBase>
                <DateTimePickerTimeInputBase
                  data-testid="input-1"
                  form={firstInputForm}
                />
                <DateTimePickerTimeInputBase
                  data-testid="input-2"
                  form="form-b"
                />
              </DateTimePickerPanelBase>
            </DateTimePickerRootBase>
          </form>
          <form id="form-b" />
        </div>,
      )
    }

    await renderForm(undefined)

    // Select a date only -> Partial Selection in immediate mode
    await act(async () => {
      internalActions!.selectDate(new Date("2026-06-15T12:00:00.000Z"))
    })

    const inputs = findAllByTag(env.container, "INPUT")
    const input1 = inputs.find(
      (i) => i.getAttribute("data-testid") === "input-1",
    )!
    const input2 = inputs.find(
      (i) => i.getAttribute("data-testid") === "input-2",
    )!
    const proxy = inputs.find(
      (i) => i.getAttribute("data-slot") === "date-time-picker-field",
    )!

    expect(input1.validationMessage).toBe("Select both date and time")
    // Unrelated form-b input MUST NOT receive custom validity!
    expect(input2.validationMessage).toBe("")
    expect(proxy.validationMessage).toBe("")

    // Reassign input-1 to form="form-b" -> neither input matches form-a proxy; validity falls back to proxy and input-1 clears
    await renderForm("form-b")
    expect(input1.validationMessage).toBe("")
    expect(input2.validationMessage).toBe("")
    expect(proxy.validationMessage).toBe("Select both date and time")

    await env.unmount()
  })

  it("neon:F4 — resyncs Partial Selection validity off an inert keepMounted tab-panel TimeInput onto the form proxy when switching tabs", async () => {
    const env = createFakeDomEnv()
    let internalActions: DateTimePickerActionsContextValue | null = null

    function Probe() {
      internalActions = useDateTimePickerActions()
      return null
    }

    function findAllByTag(node: FakeElement, tag: string): FakeElement[] {
      const results: FakeElement[] = []
      if (node.tagName === tag) results.push(node)
      for (const child of node.childNodes) {
        results.push(...findAllByTag(child, tag))
      }
      return results
    }

    const renderTabs = async (activeTab: "date" | "time") => {
      await env.render(
        <form id="tabs-form">
          <SysthemeDateTimePicker
            timeZone="UTC"
            commitMode="immediate"
            name="scheduledAt"
            activeTab={activeTab}
          >
            <Probe />
            <DateTimePickerPanelBase>
              <SysthemeDateTimePickerTabs layout="tabs" value={activeTab}>
                <SysthemeDateTimePickerTabsList>
                  <SysthemeDateTimePickerTab value="date" />
                  <SysthemeDateTimePickerTab value="time" />
                </SysthemeDateTimePickerTabsList>
                <SysthemeDateTimePickerTabPanel value="date">
                  <span>Date Panel</span>
                </SysthemeDateTimePickerTabPanel>
                <SysthemeDateTimePickerTabPanel value="time">
                  <SysthemeDateTimePickerTimeInput data-testid="tab-time-input" />
                </SysthemeDateTimePickerTabPanel>
              </SysthemeDateTimePickerTabs>
            </DateTimePickerPanelBase>
          </SysthemeDateTimePicker>
        </form>,
      )
    }

    await renderTabs("time")

    // Enter date-only Partial Selection while on the active "time" tab
    await act(async () => {
      internalActions!.selectDate(new Date("2026-06-15T12:00:00.000Z"))
    })

    const inputs = findAllByTag(env.container, "INPUT")
    const timeInput = inputs.find(
      (i) => i.getAttribute("data-testid") === "tab-time-input",
    )!
    const proxy = inputs.find(
      (i) => i.getAttribute("data-slot") === "date-time-picker-field",
    )!
    expect(timeInput.validationMessage).toBe("Select both date and time")
    expect(proxy.validationMessage).toBe("")

    // Switch back to "date" tab -> "time" tab panel is now inert; validity MUST move to proxy and clear on inert TimeInput
    await renderTabs("date")
    expect(timeInput.validationMessage).toBe("")
    expect(proxy.validationMessage).toBe("Select both date and time")

    await env.unmount()
  })

  it("astra:F9 — preserves typed overlay TimeInput text across live Surface/Tabs remounts and clears it on discard/cancel", async () => {
    const env = createFakeDomEnv()
    let timeActions: TimePickerActionsContextValue | null = null
    let dtActions: DateTimePickerActionsContextValue | null = null

    function Probe() {
      timeActions = useTimePickerActions()
      dtActions = useDateTimePickerActions()
      return null
    }

    // Use a custom ShellComponent prop? Even simpler: toggle `key` on children inside DateTimePickerRootBase
    // OR toggle surface/layout to remount DateTimePickerTimeInputBase inside overlay container!
    const renderWithSwap = async (swapKey: string) => {
      await env.render(
        <DateTimePickerRootBase timeZone="UTC" commitMode="staged" defaultOpen>
          <Probe />
          <DateTimePickerContainerContext value="overlay">
            <TimePickerContainerContext value="overlay">
              <DateTimePickerTimeInputBase
                key={swapKey}
                data-testid="overlay-time-input"
              />
            </TimePickerContainerContext>
          </DateTimePickerContainerContext>
        </DateTimePickerRootBase>,
      )
    }

    await renderWithSwap("popover")
    expect(typeof timeActions!.getOverlayDraftText).toBe("function")
    expect(typeof timeActions!.setOverlayDraftText).toBe("function")

    // Simulate typing "14:4" into overlay TimeInput without blurring
    await act(async () => {
      timeActions!.setOverlayDraftText!("default", "14:4")
    })

    // Simulate a live Surface / Tabs swap remounting DateTimePickerTimeInputBase
    await renderWithSwap("drawer")
    const inputAfterSwap = findByDataSlot(
      env.container,
      "date-time-picker-time-input",
    )
    expect(inputAfterSwap).toBeDefined()
    const innerInput = inputAfterSwap!.childNodes.find(
      (c) => c.tagName === "INPUT",
    )
    expect(innerInput?.value).toBe("14:4")

    // Discard clears the lifted overlay draft buffer
    await act(async () => {
      dtActions!.discard()
    })
    expect(timeActions!.getOverlayDraftText!("default")).toBeNull()

    await env.unmount()
  })

  it("astra:F24 — native form reset realigns uncontrolled month back to controlled value month", async () => {
    vi.useFakeTimers()
    const env = createFakeDomEnv()
    let latest: UseDateTimePickerResult | null = null

    function Probe() {
      latest = useDateTimePicker()
      return null
    }

    const controlledJune = new Date("2026-06-15T12:00:00.000Z")
    await env.render(
      <form id="reset-form">
        <DateTimePickerRootBase
          value={controlledJune}
          timeZone="UTC"
          name="scheduledAt"
        >
          <Probe />
          <DateTimePickerPanelBase />
        </DateTimePickerRootBase>
      </form>,
    )

    // User browses to August 2026
    await act(async () => {
      latest!.actions.setMonth(new Date("2026-08-01T00:00:00.000Z"))
    })
    expect(getWallDateTimeParts(latest!.state.month, "UTC")).toMatchObject({
      year: 2026,
      month: 8,
    })

    // Dispatch native <form> reset event
    const formEl = env.container.childNodes.find((c) => c.tagName === "FORM")!
    await act(async () => {
      formEl.dispatchEvent({ type: "reset" })
      vi.advanceTimersByTime(10)
    })

    expect(getWallDateTimeParts(latest!.state.month, "UTC")).toMatchObject({
      year: 2026,
      month: 6,
    })

    await env.unmount()
  })

  it("astra:F25 — unmounting the latest trigger preserves hasTriggerStore and validation focus redirection to a surviving trigger", async () => {
    const env = createFakeDomEnv()
    let latestConfig: DateTimePickerConfigContextValue | null = null

    function Probe() {
      latestConfig = useDateTimePickerConfig()
      return null
    }

    const renderTriggers = async (showSecond: boolean) => {
      await env.render(
        <form id="multi-trigger-form">
          <DateTimePickerRootBase timeZone="UTC" name="scheduledAt" required>
            <Probe />
            <DateTimePickerTriggerBase data-testid="trigger-1">
              Trigger 1
            </DateTimePickerTriggerBase>
            {showSecond ? (
              <DateTimePickerTriggerBase data-testid="trigger-2">
                Trigger 2
              </DateTimePickerTriggerBase>
            ) : null}
          </DateTimePickerRootBase>
        </form>,
      )
    }

    await renderTriggers(true)
    expect(latestConfig!.hasTriggerStore.getSnapshot()).toBe(true)

    // Unmount trigger-2 while trigger-1 stays mounted
    await renderTriggers(false)
    expect(latestConfig!.hasTriggerStore.getSnapshot()).toBe(true)

    function findByTestId(
      node: FakeElement,
      testId: string,
    ): FakeElement | undefined {
      if (node.getAttribute("data-testid") === testId) return node
      for (const child of node.childNodes) {
        const found = findByTestId(child, testId)
        if (found !== undefined) return found
      }
      return undefined
    }

    const trigger1 = findByTestId(env.container, "trigger-1")!
    const proxy = findByDataSlot(env.container, "date-time-picker-field")!
    expect(trigger1).toBeDefined()
    expect(proxy).toBeDefined()

    // Triggering React onFocus on the sr-only proxy must redirect focus to surviving trigger-1
    const propsKey = Object.keys(proxy).find((k) =>
      k.startsWith("__reactProps$"),
    )
    const proxyReactProps = (
      proxy as unknown as Record<
        string,
        { onFocus?: (event: { defaultPrevented: boolean }) => void }
      >
    )[propsKey!]
    await act(async () => {
      proxyReactProps?.onFocus?.({ defaultPrevented: false })
    })
    expect(env.fakeDoc.activeElement).toBe(trigger1)

    await env.unmount()
  })
})
