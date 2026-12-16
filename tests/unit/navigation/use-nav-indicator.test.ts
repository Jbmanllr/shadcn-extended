import { createElement, useRef, useSyncExternalStore } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  NAV_INDICATOR_ELEMENT_CLASS,
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_REST_ACTIVE_RESET_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
} from "@/components/ui/shadcn-extended/nav-indicator-classes"
import * as useNavIndicatorModule from "@/hooks/use-nav-indicator"
import { useNavIndicator } from "@/hooks/use-nav-indicator"
import * as navIndicatorEngineModule from "@/lib/nav-indicator-engine"
import {
  createNavIndicatorController,
  DEFAULT_NAV_INDICATOR_ITEM_SELECTOR,
  IDLE_NAV_INDICATOR_STATE,
  measureNavIndicatorRect,
  resolveNavIndicatorTarget,
  type MeasurableRect,
  type NavIndicatorState,
} from "@/lib/nav-indicator-engine"

class FakeNode {
  parentNode: FakeNode | null = null
  readonly children: FakeElement[] = []

  contains(other: unknown): boolean {
    let current = other as FakeNode | null
    while (current !== null) {
      if (current === this) {
        return true
      }
      current = current.parentNode
    }
    return false
  }
}

class FakeElement extends FakeNode {
  readonly tagName: string
  readonly attributes = new Map<string, string>()
  readonly styleMap = new Map<string, string>()
  readonly listeners = new Map<string, Set<(event: unknown) => void>>()
  readonly listenerOptions = new Map<
    string,
    AddEventListenerOptions | boolean | undefined
  >()
  rect: MeasurableRect
  clientLeft = 0
  clientTop = 0
  scrollLeft = 0
  scrollTop = 0
  focusVisible = false

  readonly style = {
    setProperty: (name: string, value: string) => {
      this.styleMap.set(name, value)
    },
    getPropertyValue: (name: string) => this.styleMap.get(name) ?? "",
    removeProperty: (name: string) => {
      const prev = this.styleMap.get(name) ?? ""
      this.styleMap.delete(name)
      return prev
    },
  }

  constructor(
    tagName: string,
    rect: MeasurableRect,
    attrs: Record<string, string> = {},
  ) {
    super()
    this.tagName = tagName.toUpperCase()
    this.rect = rect
    for (const [key, value] of Object.entries(attrs)) {
      this.attributes.set(key, value)
    }
  }

  appendChild(child: FakeElement): FakeElement {
    child.parentNode = this
    this.children.push(child)
    return child
  }

  getBoundingClientRect(): MeasurableRect {
    return this.rect
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name)
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value)
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name)
  }

  addEventListener(
    type: string,
    listener: (event: unknown) => void,
    options?: AddEventListenerOptions | boolean,
  ): void {
    let set = this.listeners.get(type)
    if (set === undefined) {
      set = new Set()
      this.listeners.set(type, set)
    }
    set.add(listener)
    this.listenerOptions.set(type, options)
  }

  removeEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners.get(type)?.delete(listener)
  }

  dispatch(type: string, event: Record<string, unknown>): void {
    const set = this.listeners.get(type)
    if (set === undefined) {
      return
    }
    for (const listener of [...set]) {
      listener(event)
    }
  }

  matches(selector: string): boolean {
    if (selector === ":focus-visible") {
      return this.focusVisible
    }
    const parts = selector.split(",").map((part) => part.trim())
    return parts.some((part) => this.matchesSingle(part))
  }

  private matchesSingle(part: string): boolean {
    if (part.includes(":not([disabled])") && this.hasAttribute("disabled")) {
      return false
    }
    if (
      part.includes(":not([data-disabled])") &&
      this.hasAttribute("data-disabled")
    ) {
      return false
    }
    if (
      part.includes(':not([aria-disabled="true"])') &&
      this.getAttribute("aria-disabled") === "true"
    ) {
      return false
    }
    if (part.startsWith("[data-popup-open]")) {
      return (
        this.hasAttribute("data-popup-open") &&
        this.getAttribute("data-popup-open") !== "false"
      )
    }
    if (part.startsWith("[data-active]")) {
      return (
        this.hasAttribute("data-active") &&
        this.getAttribute("data-active") !== "false"
      )
    }
    if (part.startsWith("[aria-current]")) {
      return (
        this.hasAttribute("aria-current") &&
        this.getAttribute("aria-current") !== "false"
      )
    }
    if (part.startsWith('[data-slot="navigation-menu-trigger"]')) {
      return this.getAttribute("data-slot") === "navigation-menu-trigger"
    }
    if (part.startsWith('[data-slot="navigation-menu-link"]')) {
      return this.getAttribute("data-slot") === "navigation-menu-link"
    }
    if (part.startsWith('[data-slot="navbar-link"]')) {
      return this.getAttribute("data-slot") === "navbar-link"
    }
    if (part.startsWith("a[href]")) {
      return this.tagName === "A" && this.hasAttribute("href")
    }
    if (part.startsWith("button")) {
      return this.tagName === "BUTTON"
    }
    if (part.startsWith(".")) {
      const className = part.slice(1).split(/[[:\s]/)[0] ?? ""
      const tokens = (this.getAttribute("class") ?? "").split(/\s+/)
      return className.length > 0 && tokens.includes(className)
    }
    if (part.startsWith("#")) {
      const id = part.slice(1).split(/[[:\s]/)[0] ?? ""
      return id.length > 0 && this.getAttribute("id") === id
    }
    const attrMatch = /^\[([a-z0-9-]+)(?:="([^"]*)")?\]/i.exec(part)
    if (attrMatch !== null) {
      const [, attrName, expectedValue] = attrMatch
      if (attrName === undefined) {
        return false
      }
      if (expectedValue === undefined) {
        return this.hasAttribute(attrName)
      }
      return this.getAttribute(attrName) === expectedValue
    }
    return false
  }

  closest(selector: string): FakeElement | null {
    if (this.matches(selector)) {
      return this
    }
    let current: FakeNode | null = this.parentNode
    while (current instanceof FakeElement) {
      if (current.matches(selector)) {
        return current
      }
      current = current.parentNode
    }
    return null
  }

  querySelectorAll(selector: string): FakeElement[] {
    const result: FakeElement[] = []
    const visit = (node: FakeElement): void => {
      for (const child of node.children) {
        if (child.matches(selector)) {
          result.push(child)
        }
        visit(child)
      }
    }
    visit(this)
    return result
  }

  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null
  }
}

interface FakeEnvironment {
  readonly flushRaf: () => void
  readonly triggerResize: () => void
  readonly triggerMutation: (
    records?: readonly Partial<MutationRecord>[],
  ) => void
  readonly resolveFonts: () => Promise<void>
  readonly getObservedResizeTargets: () => readonly unknown[]
  readonly getLastMutationOptions: () => MutationObserverInit | null
  readonly getPendingRafCount: () => number
  readonly getObserverCounts: () => {
    readonly resizeConstructed: number
    readonly resizeDisconnected: number
    readonly mutationConstructed: number
    readonly mutationDisconnected: number
  }
}

function installFakeDomEnvironment(): FakeEnvironment {
  let nextRafId = 1
  const rafQueue = new Map<number, () => void>()
  const resizeCallbacks: Array<() => void> = []
  const mutationCallbacks: Array<
    (records?: readonly Partial<MutationRecord>[]) => void
  > = []
  const observedResizeTargets = new Set<unknown>()
  let lastMutationOptions: MutationObserverInit | null = null
  let resizeConstructed = 0
  let resizeDisconnected = 0
  let mutationConstructed = 0
  let mutationDisconnected = 0

  let resolveFontsPromise: (() => void) | null = null
  const fontsReady = new Promise<void>((resolve) => {
    resolveFontsPromise = resolve
  })

  vi.stubGlobal("Node", FakeNode)
  vi.stubGlobal("Element", FakeElement)
  vi.stubGlobal("HTMLElement", FakeElement)
  vi.stubGlobal("document", {
    activeElement: null,
    fonts: { ready: fontsReady },
  })
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
    const id = nextRafId++
    rafQueue.set(id, cb)
    return id
  })
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    rafQueue.delete(id)
  })

  class FakeResizeObserver {
    private readonly callback: () => void
    constructor(callback: () => void) {
      resizeConstructed += 1
      this.callback = callback
      resizeCallbacks.push(callback)
    }
    observe(target: unknown): void {
      observedResizeTargets.add(target)
    }
    unobserve(target: unknown): void {
      observedResizeTargets.delete(target)
    }
    disconnect(): void {
      resizeDisconnected += 1
      observedResizeTargets.clear()
      const idx = resizeCallbacks.indexOf(this.callback)
      if (idx !== -1) {
        resizeCallbacks.splice(idx, 1)
      }
    }
  }

  class FakeMutationObserver {
    private readonly callback: (
      records?: readonly Partial<MutationRecord>[],
    ) => void
    constructor(
      callback: (records?: readonly Partial<MutationRecord>[]) => void,
    ) {
      mutationConstructed += 1
      this.callback = callback
      mutationCallbacks.push(callback)
    }
    observe(_target: unknown, options?: MutationObserverInit): void {
      lastMutationOptions = options ?? null
    }
    disconnect(): void {
      mutationDisconnected += 1
      const idx = mutationCallbacks.indexOf(this.callback)
      if (idx !== -1) {
        mutationCallbacks.splice(idx, 1)
      }
    }
  }

  vi.stubGlobal("ResizeObserver", FakeResizeObserver)
  vi.stubGlobal("MutationObserver", FakeMutationObserver)

  return {
    flushRaf() {
      const batch = [...rafQueue.entries()]
      rafQueue.clear()
      for (const [, cb] of batch) {
        cb()
      }
    },
    triggerResize() {
      for (const cb of [...resizeCallbacks]) {
        cb()
      }
    },
    triggerMutation(records?: readonly Partial<MutationRecord>[]) {
      for (const cb of [...mutationCallbacks]) {
        cb(records)
      }
    },
    async resolveFonts() {
      resolveFontsPromise?.()
      await Promise.resolve()
      await Promise.resolve()
    },
    getObservedResizeTargets() {
      return [...observedResizeTargets]
    },
    getLastMutationOptions() {
      return lastMutationOptions
    },
    getPendingRafCount() {
      return rafQueue.size
    },
    getObserverCounts() {
      return {
        resizeConstructed,
        resizeDisconnected,
        mutationConstructed,
        mutationDisconnected,
      }
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("nav-indicator-engine geometry", () => {
  it("measures subpixel coordinates relative to the container padding-box accounting for clientLeft/clientTop and scrollLeft/scrollTop", () => {
    const container = {
      getBoundingClientRect: () => ({
        left: 100.25,
        top: 40.5,
        width: 400,
        height: 48,
      }),
      clientLeft: 2,
      clientTop: 1,
      scrollLeft: 18.5,
      scrollTop: 4.25,
    }
    const item = {
      getBoundingClientRect: () => ({
        left: 152.75,
        top: 47.25,
        width: 84.5,
        height: 36.25,
      }),
    }

    const rect = measureNavIndicatorRect(item, container)

    expect(rect).toEqual({
      x: 69,
      y: 10,
      width: 84.5,
      height: 36.25,
    })
    expect(Object.isFrozen(rect)).toBe(true)
  })

  it("returns null when item width or height is zero", () => {
    const container = {
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 300,
        height: 40,
      }),
      clientLeft: 0,
      clientTop: 0,
      scrollLeft: 0,
      scrollTop: 0,
    }

    expect(
      measureNavIndicatorRect(
        {
          getBoundingClientRect: () => ({
            left: 10,
            top: 4,
            width: 0,
            height: 32,
          }),
        },
        container,
      ),
    ).toBeNull()

    expect(
      measureNavIndicatorRect(
        {
          getBoundingClientRect: () => ({
            left: 10,
            top: 4,
            width: 80,
            height: 0,
          }),
        },
        container,
      ),
    ).toBeNull()
  })

  it("normalizes viewport rects into local container CSS pixels when the container is scaled by CSS transforms (F29)", () => {
    // Uniform scale(0.5) with border (clientLeft/clientTop = 2) and scroll offsets (20, 10).
    const scaledHalf = {
      getBoundingClientRect: () => ({
        left: 50,
        top: 20,
        width: 200,
        height: 24,
      }),
      offsetWidth: 400,
      offsetHeight: 48,
      clientLeft: 2,
      clientTop: 2,
      scrollLeft: 20,
      scrollTop: 10,
    }
    const scaledItem = {
      getBoundingClientRect: () => ({
        left: 91,
        top: 19,
        width: 40,
        height: 18,
      }),
    }
    expect(measureNavIndicatorRect(scaledItem, scaledHalf)).toEqual({
      x: 100,
      y: 6,
      width: 80,
      height: 36,
    })

    // Non-uniform scale(2, 0.5).
    const nonUniform = {
      getBoundingClientRect: () => ({
        left: 10,
        top: 10,
        width: 400,
        height: 20,
      }),
      offsetWidth: 200,
      offsetHeight: 40,
      clientLeft: 0,
      clientTop: 0,
      scrollLeft: 0,
      scrollTop: 0,
    }
    const nonUniformItem = {
      getBoundingClientRect: () => ({
        left: 90,
        top: 14,
        width: 160,
        height: 16,
      }),
    }
    expect(measureNavIndicatorRect(nonUniformItem, nonUniform)).toEqual({
      x: 40,
      y: 8,
      width: 80,
      height: 32,
    })

    // Zero offsetWidth/offsetHeight falls back safely to 1 without NaN/Infinity.
    const zeroOffset = {
      getBoundingClientRect: () => ({
        left: 10,
        top: 20,
        width: 300,
        height: 40,
      }),
      offsetWidth: 0,
      offsetHeight: 0,
      clientLeft: 0,
      clientTop: 0,
      scrollLeft: 0,
      scrollTop: 0,
    }
    expect(
      measureNavIndicatorRect(
        {
          getBoundingClientRect: () => ({
            left: 30,
            top: 24,
            width: 80,
            height: 32,
          }),
        },
        zeroOffset,
      ),
    ).toEqual({
      x: 20,
      y: 4,
      width: 80,
      height: 32,
    })
  })
})

describe("nav-indicator-engine priority state machine", () => {
  const pointerEl = { id: "pointer" }
  const focusEl = { id: "focus" }
  const popupEl = { id: "popup" }
  const activeEl = { id: "active" }

  it("exposes a frozen deterministic idle state", () => {
    expect(IDLE_NAV_INDICATOR_STATE).toEqual({
      visible: false,
      instant: false,
      rect: null,
      reason: "idle",
    })
    expect(Object.isFrozen(IDLE_NAV_INDICATOR_STATE)).toBe(true)
  })

  it("resolves strict priority: pointer > focus > popup > active (rest) > idle", () => {
    expect(
      resolveNavIndicatorTarget({
        pointerItem: pointerEl,
        focusItem: focusEl,
        popupItem: popupEl,
        activeItem: activeEl,
        activePolicy: "rest",
      }),
    ).toEqual({ item: pointerEl, reason: "pointer" })

    expect(
      resolveNavIndicatorTarget({
        pointerItem: null,
        focusItem: focusEl,
        popupItem: popupEl,
        activeItem: activeEl,
        activePolicy: "rest",
      }),
    ).toEqual({ item: focusEl, reason: "focus" })

    expect(
      resolveNavIndicatorTarget({
        pointerItem: null,
        focusItem: null,
        popupItem: popupEl,
        activeItem: activeEl,
        activePolicy: "rest",
      }),
    ).toEqual({ item: popupEl, reason: "popup" })

    expect(
      resolveNavIndicatorTarget({
        pointerItem: null,
        focusItem: null,
        popupItem: null,
        activeItem: activeEl,
        activePolicy: "rest",
      }),
    ).toEqual({ item: activeEl, reason: "active" })

    expect(
      resolveNavIndicatorTarget({
        pointerItem: null,
        focusItem: null,
        popupItem: null,
        activeItem: null,
        activePolicy: "rest",
      }),
    ).toEqual({ item: null, reason: "idle" })
  })

  it("treats active item as idle under 'separate' and 'none' active policies", () => {
    expect(
      resolveNavIndicatorTarget({
        pointerItem: null,
        focusItem: null,
        popupItem: null,
        activeItem: activeEl,
        activePolicy: "separate",
      }),
    ).toEqual({ item: null, reason: "idle" })

    expect(
      resolveNavIndicatorTarget({
        pointerItem: null,
        focusItem: null,
        popupItem: null,
        activeItem: activeEl,
        activePolicy: "none",
      }),
    ).toEqual({ item: null, reason: "idle" })
  })
})

describe("createNavIndicatorController", () => {
  it("applies data-indicator-instant on first appearance, clears after double rAF, transitions smoothly on retarget, and holds CSS vars on fade-out", () => {
    const env = installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 100,
      top: 20,
      width: 400,
      height: 40,
    })
    list.clientLeft = 2
    list.clientTop = 1

    const itemA = list.appendChild(
      new FakeElement(
        "a",
        { left: 112.5, top: 23, width: 80.5, height: 34 },
        { href: "#a" },
      ),
    )
    const itemB = list.appendChild(
      new FakeElement(
        "a",
        { left: 210, top: 23, width: 96, height: 34 },
        { href: "#b" },
      ),
    )

    const states: NavIndicatorState[] = []
    const storeListener = vi.fn()
    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      onIndicatorChange: (s) => states.push(s),
    })
    const unsubscribe = controller.subscribe(storeListener)

    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(controller.getServerSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)

    list.dispatch("pointerover", { pointerType: "touch", target: itemA })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)

    // First mouse pointer appearance -> instant = true
    list.dispatch("pointerover", { pointerType: "mouse", target: itemA })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 10.5, y: 2, width: 80.5, height: 34 },
      reason: "pointer",
    })
    expect(list.hasAttribute("data-indicator-visible")).toBe(true)
    expect(list.hasAttribute("data-indicator-instant")).toBe(true)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("10.5px")
    expect(list.style.getPropertyValue("--nav-indicator-y")).toBe("2px")
    expect(list.style.getPropertyValue("--nav-indicator-w")).toBe("80.5px")
    expect(list.style.getPropertyValue("--nav-indicator-h")).toBe("34px")

    // First rAF does NOT clear instant yet (requires double rAF)
    env.flushRaf()
    expect(list.hasAttribute("data-indicator-instant")).toBe(true)
    expect(controller.getSnapshot().instant).toBe(true)

    // Second rAF clears instant
    env.flushRaf()
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)
    expect(controller.getSnapshot().instant).toBe(false)

    // Retargeting while visible does NOT re-apply instant
    list.dispatch("pointerover", { pointerType: "mouse", target: itemB })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 108, y: 2, width: 96, height: 34 },
      reason: "pointer",
    })
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("108px")
    expect(list.style.getPropertyValue("--nav-indicator-w")).toBe("96px")

    // Pointer leave hides indicator while holding last CSS vars & rect during fade-out
    list.dispatch("pointerleave", { pointerType: "mouse" })
    expect(controller.getSnapshot()).toEqual({
      visible: false,
      instant: false,
      rect: { x: 108, y: 2, width: 96, height: 34 },
      reason: "idle",
    })
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("108px")
    expect(list.style.getPropertyValue("--nav-indicator-w")).toBe("96px")

    expect(storeListener).toHaveBeenCalledTimes(states.length)
    unsubscribe()

    controller.dispose()
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)
  })

  it("supports custom measureContainer, activePolicy 'rest', MutationObserver, ResizeObserver, and cancelable document.fonts.ready", async () => {
    const env = installFakeDomEnvironment()
    const nav = new FakeElement("nav", {
      left: 40,
      top: 10,
      width: 600,
      height: 56,
    })
    const list = nav.appendChild(
      new FakeElement("ul", { left: 100, top: 18, width: 400, height: 40 }),
    )
    const itemA = list.appendChild(
      new FakeElement(
        "a",
        { left: 120, top: 20, width: 70, height: 36 },
        { href: "#a", "aria-current": "page" },
      ),
    )
    const itemB = list.appendChild(
      new FakeElement(
        "button",
        { left: 200, top: 20, width: 90, height: 36 },
        { "data-slot": "navigation-menu-trigger" },
      ),
    )

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      measureContainer: nav as unknown as HTMLElement,
      activePolicy: "rest",
    })

    // Immediately snaps to active item measured relative to `nav` (120 - 40 = 80, 20 - 10 = 10)
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 80, y: 10, width: 70, height: 36 },
      reason: "active",
    })
    expect(nav.hasAttribute("data-indicator-visible")).toBe(true)
    expect(nav.style.getPropertyValue("--nav-indicator-x")).toBe("80px")
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)

    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().instant).toBe(false)

    // Popup opens on itemB -> MutationObserver switches target to popup
    itemB.setAttribute("data-popup-open", "")
    env.triggerMutation()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 160, y: 10, width: 90, height: 36 },
      reason: "popup",
    })

    // ResizeObserver with unchanged rect does NOT toggle instant
    env.triggerResize()
    expect(controller.getSnapshot().instant).toBe(false)

    // ResizeObserver with changed rect re-measures with instant = true
    itemB.rect = { left: 215, top: 20, width: 95, height: 36 }
    env.triggerResize()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 175, y: 10, width: 95, height: 36 },
      reason: "popup",
    })
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().instant).toBe(false)

    // Popup closes -> falls back to active itemA
    itemB.removeAttribute("data-popup-open")
    env.triggerMutation()
    expect(controller.getSnapshot().reason).toBe("active")
    expect(controller.getSnapshot().rect?.x).toBe(80)

    controller.hide()
    expect(controller.getSnapshot().visible).toBe(false)
    expect(controller.getSnapshot().reason).toBe("idle")

    controller.remeasure()
    expect(controller.getSnapshot().visible).toBe(true)
    expect(controller.getSnapshot().reason).toBe("active")

    // Dispose cancels pending fonts.ready re-measurement and pending rAFs
    controller.dispose()
    expect(env.getPendingRafCount()).toBe(0)
    itemA.rect = { left: 300, top: 20, width: 70, height: 36 }
    await env.resolveFonts()
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
  })

  it("re-measures with instant=true when document.fonts.ready resolves while visible and handles focus-visible priority", async () => {
    const env = installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    const itemA = list.appendChild(
      new FakeElement(
        "button",
        { left: 10, top: 2, width: 80, height: 36 },
        { "data-slot": "navigation-menu-trigger", "data-popup-open": "" },
      ),
    )
    const itemB = list.appendChild(
      new FakeElement(
        "a",
        { left: 100, top: 2, width: 90, height: 36 },
        { href: "#b" },
      ),
    )

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
    })
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().reason).toBe("popup")
    expect(controller.getSnapshot().instant).toBe(false)

    // Keyboard focus-visible overrides popup
    itemB.focusVisible = true
    list.dispatch("focusin", { target: itemB })
    expect(controller.getSnapshot().reason).toBe("focus")
    expect(controller.getSnapshot().rect?.x).toBe(100)

    // document.fonts.ready re-measures with instant = true when geometry shifts
    itemB.rect = { left: 104, top: 2, width: 96, height: 36 }
    await env.resolveFonts()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 104, y: 2, width: 96, height: 36 },
      reason: "focus",
    })
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().instant).toBe(false)

    // Non-focus-visible focus (e.g. click) clears focus target and falls back to popup
    itemB.focusVisible = false
    list.dispatch("focusin", { target: itemB })
    expect(controller.getSnapshot().reason).toBe("popup")
    expect(controller.getSnapshot().rect?.x).toBe(10)

    // Leaving focus on itemA also keeps popup while data-popup-open stays present
    list.dispatch("focusout", { relatedTarget: null })
    expect(controller.getSnapshot().reason).toBe("popup")
    expect(itemA.hasAttribute("data-popup-open")).toBe(true)

    controller.dispose()
  })
  it("observes childList mutations so dynamically added active links trigger re-measurement", () => {
    const env = installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 300,
      height: 40,
    })
    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
    })

    expect(env.getLastMutationOptions()).toMatchObject({
      attributes: true,
      childList: true,
      subtree: true,
    })
    expect(controller.getSnapshot().visible).toBe(false)

    const lateActive = new FakeElement(
      "a",
      { left: 16, top: 4, width: 88, height: 32 },
      { href: "#late", "aria-current": "page" },
    )
    list.appendChild(lateActive)
    env.triggerMutation()

    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 16, y: 4, width: 88, height: 32 },
      reason: "active",
    })
    controller.dispose()
  })

  it("matches navbar-link items cleanly and exposes forced-colors highlight borders", () => {
    installFakeDomEnvironment()

    expect(DEFAULT_NAV_INDICATOR_ITEM_SELECTOR).toBe(
      '[data-slot="navigation-menu-trigger"]:not([disabled]):not([data-disabled]):not([aria-disabled="true"]), [data-slot="navigation-menu-link"]:not([disabled]):not([data-disabled]):not([aria-disabled="true"]), [data-slot="navbar-link"]:not([disabled]):not([data-disabled]):not([aria-disabled="true"]), a[href]:not([data-disabled]):not([aria-disabled="true"]), button:not([disabled]):not([data-disabled]):not([aria-disabled="true"])',
    )
    expect(NAV_INDICATOR_TRIGGER_RESET_CLASS).toContain(
      "**:data-[slot=navbar-link]:hover:bg-transparent",
    )
    expect(NAV_INDICATOR_TRIGGER_RESET_CLASS).toContain(
      "**:data-[slot=navbar-link]:data-active:focus:bg-transparent",
    )
    expect(NAV_INDICATOR_PSEUDO_CLASS).toContain("forced-colors:before:border")
    expect(NAV_INDICATOR_PSEUDO_CLASS).toContain(
      "forced-colors:before:border-[Highlight]",
    )
    expect(NAV_INDICATOR_ELEMENT_CLASS).toContain("forced-colors:border")
    expect(NAV_INDICATOR_ELEMENT_CLASS).toContain(
      "forced-colors:border-[Highlight]",
    )
    expect(NAV_INDICATOR_REST_ACTIVE_RESET_CLASS).toContain(
      "**:data-[slot=navbar-link]:data-active:bg-transparent",
    )
    expect(NAV_INDICATOR_REST_ACTIVE_RESET_CLASS).toContain(
      "**:data-[slot=navigation-menu-link]:data-active:bg-transparent",
    )
    for (const classExport of [
      "NAV_INDICATOR_PSEUDO_CLASS",
      "NAV_INDICATOR_ELEMENT_CLASS",
      "NAV_INDICATOR_TRIGGER_RESET_CLASS",
      "NAV_INDICATOR_REST_ACTIVE_RESET_CLASS",
    ]) {
      expect(classExport in navIndicatorEngineModule).toBe(false)
      expect(classExport in useNavIndicatorModule).toBe(false)
    }

    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 300,
      height: 48,
    })
    const navbarLink = list.appendChild(
      new FakeElement(
        "span",
        { left: 12, top: 6, width: 72, height: 36 },
        { "data-slot": "navbar-link", "data-active": "" },
      ),
    )
    const disabledNavbarLink = list.appendChild(
      new FakeElement(
        "span",
        { left: 96, top: 6, width: 72, height: 36 },
        { "data-slot": "navbar-link", "aria-disabled": "true" },
      ),
    )
    const secondNavbarLink = list.appendChild(
      new FakeElement(
        "span",
        { left: 180, top: 6, width: 72, height: 36 },
        { "data-slot": "navbar-link" },
      ),
    )

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
    })

    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 12, y: 6, width: 72, height: 36 },
      reason: "active",
    })

    list.dispatch("pointerover", {
      pointerType: "mouse",
      target: disabledNavbarLink,
    })
    expect(controller.getSnapshot().rect).toEqual({
      x: 12,
      y: 6,
      width: 72,
      height: 36,
    })

    list.dispatch("pointerover", {
      pointerType: "mouse",
      target: secondNavbarLink,
    })
    expect(controller.getSnapshot()).toMatchObject({
      visible: true,
      reason: "pointer",
      rect: { x: 180, y: 6, width: 72, height: 36 },
    })

    list.dispatch("pointerleave", { pointerType: "mouse" })
    expect(controller.getSnapshot().rect?.x).toBe(12)
    expect(navbarLink.getAttribute("data-slot")).toBe("navbar-link")

    controller.dispose()
  })

  it("attaches a passive scroll listener on listElement strictly when measureElement !== listElement to track scrollable vertical rails synchronously", () => {
    const env = installFakeDomEnvironment()

    // 1. Default pseudo-element mode (measureElement === listElement): zero scroll listener overhead.
    const defaultList = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 80,
      height: 320,
    })
    defaultList.appendChild(
      new FakeElement(
        "span",
        { left: 8, top: 16, width: 64, height: 48 },
        { "data-slot": "navbar-link", "aria-current": "page" },
      ),
    )
    const defaultController = createNavIndicatorController({
      listElement: defaultList as unknown as HTMLElement,
      activePolicy: "rest",
    })
    expect(defaultList.listeners.get("scroll")?.size ?? 0).toBe(0)
    defaultController.dispose()

    // 2. Scrollable vertical rail with separate measureContainer (measureElement !== listElement):
    // passive scroll listener on listElement recalculates synchronously with instant = true.
    const nav = new FakeElement("nav", {
      left: 0,
      top: 0,
      width: 80,
      height: 320,
    })
    const railList = nav.appendChild(
      new FakeElement("ul", { left: 0, top: 0, width: 80, height: 320 }),
    )
    const railItem = railList.appendChild(
      new FakeElement(
        "span",
        { left: 8, top: 120, width: 64, height: 48 },
        { "data-slot": "navbar-link", "aria-current": "page" },
      ),
    )

    const notifications = vi.fn()
    const railController = createNavIndicatorController({
      listElement: railList as unknown as HTMLElement,
      measureContainer: nav as unknown as HTMLElement,
      activePolicy: "rest",
    })
    railController.subscribe(notifications)

    expect(railList.listeners.get("scroll")?.size).toBe(1)
    expect(railList.listenerOptions.get("scroll")).toEqual({ passive: true })

    env.flushRaf()
    env.flushRaf()
    expect(railController.getSnapshot().instant).toBe(false)
    notifications.mockClear()

    // Scroll listElement vertically by 48px -> coalesced into a single rAF frame, item viewport rect shifts up by 48px.
    railList.scrollTop = 48
    railItem.rect = { left: 8, top: 72, width: 64, height: 48 }
    railList.dispatch("scroll", { type: "scroll" })
    railList.dispatch("scroll", { type: "scroll" })
    env.flushRaf()

    expect(railController.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 8, y: 72, width: 64, height: 48 },
      reason: "active",
    })
    expect(nav.style.getPropertyValue("--nav-indicator-y")).toBe("72px")
    expect(nav.hasAttribute("data-indicator-instant")).toBe(true)
    expect(notifications).toHaveBeenCalledTimes(1)

    // Clear instant after paint, then a no-op scroll (unchanged rect) does not notify or re-enable instant.
    env.flushRaf()
    env.flushRaf()
    expect(railController.getSnapshot().instant).toBe(false)
    notifications.mockClear()

    railList.dispatch("scroll", { type: "scroll" })
    env.flushRaf()
    expect(railController.getSnapshot().instant).toBe(false)
    expect(notifications).toHaveBeenCalledTimes(0)

    // Structural orientation transition via remeasure({ instant: true }) snaps synchronously without diagonal slide.
    railItem.rect = { left: 160, top: 8, width: 96, height: 36 }
    railController.remeasure({ instant: true })
    expect(railController.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 160, y: 8, width: 96, height: 36 },
      reason: "active",
    })

    railController.dispose()
    expect(railList.listeners.get("scroll")?.size ?? 0).toBe(0)
  })

  it("updates measureContainer and writeCssVars dynamically in place without tearing down observers or pointer/focus listeners and with at most one re-measurement", () => {
    const env = installFakeDomEnvironment()
    const nav = new FakeElement("nav", {
      left: 40,
      top: 10,
      width: 600,
      height: 56,
    })
    const list = nav.appendChild(
      new FakeElement("ul", { left: 100, top: 18, width: 400, height: 40 }),
    )
    const itemA = list.appendChild(
      new FakeElement(
        "a",
        { left: 120, top: 20, width: 70, height: 36 },
        { href: "#a", "aria-current": "page" },
      ),
    )
    const itemB = list.appendChild(
      new FakeElement(
        "a",
        { left: 210, top: 20, width: 90, height: 36 },
        { href: "#b" },
      ),
    )

    const addSpy = vi.spyOn(list, "addEventListener")
    const removeSpy = vi.spyOn(list, "removeEventListener")
    const itemARectSpy = vi.spyOn(itemA, "getBoundingClientRect")

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
      writeCssVars: true,
    })

    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("20px")
    expect(list.hasAttribute("data-indicator-visible")).toBe(true)
    expect(list.listeners.get("scroll")?.size ?? 0).toBe(0)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 0,
      mutationConstructed: 1,
      mutationDisconnected: 0,
    })

    const initialPointerAdds = addSpy.mock.calls.filter(
      ([type]) => type !== "scroll",
    ).length
    env.flushRaf()
    env.flushRaf()
    itemARectSpy.mockClear()

    // 1. Retarget measureContainer in place from list -> nav (simulating custom NavbarIndicator mount)
    controller.sync({
      listElement: list as unknown as HTMLElement,
      measureContainer: nav as unknown as HTMLElement,
      activePolicy: "rest",
      writeCssVars: true,
    })

    expect(itemARectSpy).toHaveBeenCalledTimes(1)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)
    expect(nav.style.getPropertyValue("--nav-indicator-x")).toBe("80px")
    expect(nav.hasAttribute("data-indicator-visible")).toBe(true)
    expect(nav.hasAttribute("data-indicator-instant")).toBe(true)
    expect(controller.getSnapshot().rect).toEqual({
      x: 80,
      y: 10,
      width: 70,
      height: 36,
    })
    expect(env.getObservedResizeTargets().includes(nav)).toBe(true)
    expect(list.listeners.get("scroll")?.size).toBe(1)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 0,
      mutationConstructed: 1,
      mutationDisconnected: 0,
    })
    expect(addSpy.mock.calls.filter(([type]) => type !== "scroll").length).toBe(
      initialPointerAdds,
    )
    expect(
      removeSpy.mock.calls.filter(([type]) => type !== "scroll").length,
    ).toBe(0)

    // 2. Toggle writeCssVars -> false without changing measureContainer: cleans nav DOM with 0 layout reads
    itemARectSpy.mockClear()
    controller.sync({
      listElement: list as unknown as HTMLElement,
      measureContainer: nav as unknown as HTMLElement,
      activePolicy: "rest",
      writeCssVars: false,
    })

    expect(itemARectSpy).toHaveBeenCalledTimes(0)
    expect(nav.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(nav.hasAttribute("data-indicator-visible")).toBe(false)
    expect(nav.hasAttribute("data-indicator-instant")).toBe(false)
    expect(controller.getSnapshot().visible).toBe(true)

    // Store still tracks hover while writeCssVars is false (zero DOM writes)
    list.dispatch("pointerover", { pointerType: "mouse", target: itemB })
    expect(controller.getSnapshot().rect).toEqual({
      x: 170,
      y: 10,
      width: 90,
      height: 36,
    })
    expect(nav.style.getPropertyValue("--nav-indicator-x")).toBe("")
    list.dispatch("pointerleave", { pointerType: "mouse" })

    // 3. Batch-update BOTH measureContainer (back to null -> list) and writeCssVars -> true in one call:
    // at most 1 re-measurement, unobserves nav, removes scroll listener, writes list-relative CSS vars.
    itemARectSpy.mockClear()
    controller.sync({
      listElement: list as unknown as HTMLElement,
      measureContainer: null,
      activePolicy: "rest",
      writeCssVars: true,
    })

    expect(itemARectSpy).toHaveBeenCalledTimes(1)
    expect(env.getObservedResizeTargets().includes(nav)).toBe(false)
    expect(list.listeners.get("scroll")?.size ?? 0).toBe(0)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("20px")
    expect(list.hasAttribute("data-indicator-visible")).toBe(true)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 0,
      mutationConstructed: 1,
      mutationDisconnected: 0,
    })

    // 4. Updating measureContainer while hidden keeps indicator hidden with 0 re-measurements
    controller.hide()
    itemARectSpy.mockClear()
    controller.sync({
      listElement: list as unknown as HTMLElement,
      measureContainer: nav as unknown as HTMLElement,
      activePolicy: "rest",
      writeCssVars: true,
    })
    expect(itemARectSpy).toHaveBeenCalledTimes(0)
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")

    controller.dispose()
  })

  it("derives MutationObserver attributeFilter from baseline eligibility and custom selectors, ignores self-mutations, and drops disabled pointer/focus targets (F28)", () => {
    const env = installFakeDomEnvironment()

    // 1. Default selectors observe baseline eligibility attributes (and do NOT add class/id or self indicator attrs).
    const defaultList = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    const btnA = defaultList.appendChild(
      new FakeElement("button", { left: 10, top: 4, width: 80, height: 32 }),
    )
    const btnB = defaultList.appendChild(
      new FakeElement("button", { left: 100, top: 4, width: 80, height: 32 }),
    )

    const defaultController = createNavIndicatorController({
      listElement: defaultList as unknown as HTMLElement,
    })
    const defaultFilter = env.getLastMutationOptions()?.attributeFilter ?? []
    expect(defaultFilter).toEqual(
      expect.arrayContaining([
        "data-popup-open",
        "data-active",
        "aria-current",
        "disabled",
        "data-disabled",
        "aria-disabled",
        "href",
        "data-slot",
      ]),
    )
    expect(defaultFilter).not.toContain("class")
    expect(defaultFilter).not.toContain("data-indicator-visible")
    expect(defaultFilter).not.toContain("data-indicator-instant")
    expect(defaultFilter).not.toContain("style")

    // Hover btnA, then disable it -> MutationObserver re-evaluates and drops ineligible pointerItem.
    defaultList.dispatch("pointerover", { pointerType: "mouse", target: btnA })
    expect(defaultController.getSnapshot().visible).toBe(true)
    expect(defaultController.getSnapshot().reason).toBe("pointer")

    btnA.setAttribute("disabled", "")
    env.triggerMutation([
      {
        type: "attributes",
        target: btnA as unknown as Node,
        attributeName: "disabled",
      },
    ])
    expect(defaultController.getSnapshot().visible).toBe(false)
    expect(defaultController.getSnapshot().reason).toBe("idle")

    // Focus-visible btnB, then mark aria-disabled="true" -> evaluate() drops ineligible focusItem.
    btnB.focusVisible = true
    defaultList.dispatch("focusin", { target: btnB })
    expect(defaultController.getSnapshot().visible).toBe(true)
    expect(defaultController.getSnapshot().reason).toBe("focus")

    // Self-mutations on measureElement (style / data-indicator-*) are ignored with zero re-measurement.
    const btnBRectSpy = vi.spyOn(btnB, "getBoundingClientRect")
    env.triggerMutation([
      {
        type: "attributes",
        target: defaultList as unknown as Node,
        attributeName: "data-indicator-visible",
      },
      {
        type: "attributes",
        target: defaultList as unknown as Node,
        attributeName: "style",
      },
    ])
    expect(btnBRectSpy).not.toHaveBeenCalled()

    btnB.setAttribute("aria-disabled", "true")
    env.triggerMutation([
      {
        type: "attributes",
        target: btnB as unknown as Node,
        attributeName: "aria-disabled",
      },
    ])
    expect(defaultController.getSnapshot().visible).toBe(false)
    expect(defaultController.getSnapshot().reason).toBe("idle")
    defaultController.dispose()

    // 2. Custom activeSelector=".selected" observes "class" and tracks class swaps between items.
    const customList = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    const linkA = customList.appendChild(
      new FakeElement(
        "a",
        { left: 10, top: 4, width: 80, height: 32 },
        { href: "#a", class: "selected" },
      ),
    )
    const linkB = customList.appendChild(
      new FakeElement(
        "a",
        { left: 110, top: 4, width: 90, height: 32 },
        { href: "#b" },
      ),
    )

    const classController = createNavIndicatorController({
      listElement: customList as unknown as HTMLElement,
      activePolicy: "rest",
      activeSelector: ".selected",
    })
    const classFilter = env.getLastMutationOptions()?.attributeFilter ?? []
    expect(classFilter).toContain("class")
    expect(classController.getSnapshot().rect).toEqual({
      x: 10,
      y: 4,
      width: 80,
      height: 32,
    })

    linkA.removeAttribute("class")
    linkB.setAttribute("class", "selected")
    env.triggerMutation([
      {
        type: "attributes",
        target: linkB as unknown as Node,
        attributeName: "class",
      },
    ])
    expect(classController.getSnapshot().rect).toEqual({
      x: 110,
      y: 4,
      width: 90,
      height: 32,
    })
    classController.dispose()

    // 3. Custom attribute and id selectors extract attribute names without being fooled by quoted strings.
    const attrController = createNavIndicatorController({
      listElement: customList as unknown as HTMLElement,
      itemSelector: 'a[href="foo.bar#baz"][data-nav-item]:not([data-locked])',
      activeSelector: '[data-state="active"], #pinned-link',
    })
    const attrFilter = env.getLastMutationOptions()?.attributeFilter ?? []
    expect(attrFilter).toContain("data-nav-item")
    expect(attrFilter).toContain("data-locked")
    expect(attrFilter).toContain("data-state")
    expect(attrFilter).toContain("id")
    expect(attrFilter).not.toContain("class")
    attrController.dispose()
  })

  it("supports zero-arg construction, late attachment, enabled toggling, and reversible dispose() without dropping subscribers or letting stale fonts.ready interfere", async () => {
    const env = installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    const itemA = list.appendChild(
      new FakeElement(
        "a",
        { left: 10, top: 4, width: 80, height: 32 },
        { href: "#a", "aria-current": "page" },
      ),
    )

    const changes: NavIndicatorState[] = []
    const storeListener = vi.fn()
    const controller = createNavIndicatorController()
    const unsubscribe = controller.subscribe(storeListener)

    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(controller.getServerSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)

    // Detached remeasure/hide and null listElement sync are safe idle no-ops.
    controller.remeasure()
    controller.hide()
    controller.sync({
      enabled: true,
      listElement: null,
      activePolicy: "rest",
      onIndicatorChange: (s) => changes.push(s),
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(changes).toEqual([])
    expect(storeListener).toHaveBeenCalledTimes(0)

    // Late attachment attaches once and notifies existing subscribers.
    controller.sync({
      enabled: true,
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
      onIndicatorChange: (s) => changes.push(s),
    })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 10, y: 4, width: 80, height: 32 },
      reason: "active",
    })
    expect(changes).toHaveLength(1)
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Disabling detaches observers/DOM vars and emits IDLE_NAV_INDICATOR_STATE once while keeping subscriber wired.
    changes.length = 0
    storeListener.mockClear()
    controller.sync({
      enabled: false,
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
      onIndicatorChange: (s) => changes.push(s),
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(changes).toEqual([IDLE_NAV_INDICATOR_STATE])
    expect(storeListener).toHaveBeenCalledTimes(1)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 1,
      mutationConstructed: 1,
      mutationDisconnected: 1,
    })

    // Re-enabling re-attaches cleanly and notifies the preserved subscriber.
    changes.length = 0
    storeListener.mockClear()
    controller.sync({
      enabled: true,
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
      onIndicatorChange: (s) => changes.push(s),
    })
    expect(controller.getSnapshot().visible).toBe(true)
    expect(changes).toHaveLength(1)
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Reversible dispose() (StrictMode cleanup) cleans DOM/observers/rAFs without dropping subscribers,
    // and invalidates stale fonts.ready promises from the disposed session.
    changes.length = 0
    storeListener.mockClear()
    controller.dispose()
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(env.getPendingRafCount()).toBe(0)
    expect(changes).toEqual([])
    expect(storeListener).toHaveBeenCalledTimes(0)

    // Remount with a fresh fonts.ready promise; resolving the OLD session's fonts.ready is ignored.
    let resolveRemountFonts: () => void = () => {}
    const remountFontsReady = new Promise<void>((resolve) => {
      resolveRemountFonts = resolve
    })
    vi.stubGlobal("document", {
      activeElement: null,
      fonts: { ready: remountFontsReady },
    })

    controller.sync({
      enabled: true,
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
      onIndicatorChange: (s) => changes.push(s),
    })
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().instant).toBe(false)
    expect(storeListener).toHaveBeenCalledTimes(2)

    // Shift item rect and resolve the pre-dispose fonts.ready promise -> MUST be ignored by generation guard.
    changes.length = 0
    storeListener.mockClear()
    itemA.rect = { left: 24, top: 4, width: 88, height: 32 }
    await env.resolveFonts()
    expect(controller.getSnapshot().rect?.x).toBe(10)
    expect(changes).toEqual([])
    expect(storeListener).toHaveBeenCalledTimes(0)

    // Resolving the CURRENT session's fonts.ready re-measures with instant=true.
    resolveRemountFonts()
    await Promise.resolve()
    await Promise.resolve()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 24, y: 4, width: 88, height: 32 },
      reason: "active",
    })
    expect(storeListener).toHaveBeenCalledTimes(1)

    unsubscribe()
    controller.dispose()
  })

  it("reconciles activePolicy, activeSelector, itemSelector, syncKey, listElement swaps, and onIndicatorChange in place with F30 single-emission guarantees", () => {
    const env = installFakeDomEnvironment()
    const listA = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    const itemA1 = listA.appendChild(
      new FakeElement(
        "a",
        { left: 10, top: 4, width: 80, height: 32 },
        { href: "#a1", "aria-current": "page" },
      ),
    )
    const itemA2 = listA.appendChild(
      new FakeElement(
        "a",
        { left: 120, top: 4, width: 90, height: 32 },
        { href: "#a2", class: "alt-active", "data-nav-custom": "" },
      ),
    )

    const listB = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    listB.appendChild(
      new FakeElement(
        "a",
        { left: 40, top: 4, width: 70, height: 32 },
        { href: "#b1", "aria-current": "page" },
      ),
    )
    const emptyListC = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })

    const changes: NavIndicatorState[] = []
    const storeListener = vi.fn()
    const controller = createNavIndicatorController()
    const unsubscribe = controller.subscribe(storeListener)

    const baseConfig = {
      listElement: listA as unknown as HTMLElement,
      activePolicy: "rest" as const,
      syncKey: "route-1",
      onIndicatorChange: (s: NavIndicatorState) => changes.push(s),
    }

    controller.sync(baseConfig)
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 10, y: 4, width: 80, height: 32 },
      reason: "active",
    })

    // Fresh inline onIndicatorChange identity alone causes zero observer churn and zero emissions.
    const itemA1RectSpy = vi.spyOn(itemA1, "getBoundingClientRect")
    const v2Changes: NavIndicatorState[] = []
    storeListener.mockClear()
    controller.sync({
      ...baseConfig,
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(itemA1RectSpy).toHaveBeenCalledTimes(0)
    expect(storeListener).toHaveBeenCalledTimes(0)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 0,
      mutationConstructed: 1,
      mutationDisconnected: 0,
    })

    // F30: visible -> activePolicy "none" emits IDLE_NAV_INDICATOR_STATE once to the latest callback without tearing down observers.
    controller.sync({
      ...baseConfig,
      activePolicy: "none",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(v2Changes).toEqual([IDLE_NAV_INDICATOR_STATE])
    expect(storeListener).toHaveBeenCalledTimes(1)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 0,
      mutationConstructed: 1,
      mutationDisconnected: 0,
    })

    // F30: idle -> idle ("none" -> "separate") emits 0 times.
    v2Changes.length = 0
    storeListener.mockClear()
    controller.sync({
      ...baseConfig,
      activePolicy: "separate",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(v2Changes).toEqual([])
    expect(storeListener).toHaveBeenCalledTimes(0)

    // Hover -> leave leaves held-rect idle; disabling from held-rect idle clears store snapshot without double-emitting onIndicatorChange.
    listA.dispatch("pointerover", { pointerType: "mouse", target: itemA1 })
    listA.dispatch("pointerleave", { pointerType: "mouse" })
    expect(controller.getSnapshot().visible).toBe(false)
    expect(controller.getSnapshot().rect).not.toBeNull()
    v2Changes.length = 0
    storeListener.mockClear()
    controller.sync({
      ...baseConfig,
      enabled: false,
      activePolicy: "separate",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(v2Changes).toEqual([])
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Re-enable with activePolicy "rest", then swap activeSelector -> visible-to-visible emits once and updates MutationObserver filter.
    controller.sync({
      ...baseConfig,
      activePolicy: "rest",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    v2Changes.length = 0
    storeListener.mockClear()
    controller.sync({
      ...baseConfig,
      activePolicy: "rest",
      activeSelector: ".alt-active",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(v2Changes).toHaveLength(1)
    expect(v2Changes[0]).toMatchObject({
      visible: true,
      reason: "active",
      rect: { x: 120, y: 4, width: 90, height: 32 },
    })
    expect(env.getLastMutationOptions()?.attributeFilter).toContain("class")
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Changing itemSelector updates attributeFilter and re-evaluates cleanly in place.
    v2Changes.length = 0
    controller.sync({
      ...baseConfig,
      activePolicy: "rest",
      itemSelector: "[data-nav-custom]",
      activeSelector: ".alt-active",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(env.getLastMutationOptions()?.attributeFilter).toContain(
      "data-nav-custom",
    )
    expect(controller.getSnapshot().rect?.x).toBe(120)

    // syncKey change triggers smooth re-evaluation (instant remains false when already visible).
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().instant).toBe(false)
    itemA2.rect = { left: 150, top: 4, width: 90, height: 32 }
    v2Changes.length = 0
    controller.sync({
      ...baseConfig,
      activePolicy: "rest",
      itemSelector: "[data-nav-custom]",
      activeSelector: ".alt-active",
      syncKey: "route-2",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 150, y: 4, width: 90, height: 32 },
      reason: "active",
    })
    expect(v2Changes).toHaveLength(1)

    // Swapping listElement A -> B (both have active items) emits B's visible state directly (1 emission, no intermediate idle).
    v2Changes.length = 0
    storeListener.mockClear()
    controller.sync({
      listElement: listB as unknown as HTMLElement,
      activePolicy: "rest",
      syncKey: "route-2",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(v2Changes).toHaveLength(1)
    expect(v2Changes[0]).toMatchObject({
      visible: true,
      instant: true,
      reason: "active",
      rect: { x: 40, y: 4, width: 70, height: 32 },
    })
    expect(listA.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(listB.style.getPropertyValue("--nav-indicator-x")).toBe("40px")
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Swapping listElement B (visible) -> emptyListC (no active item) emits IDLE_NAV_INDICATOR_STATE once.
    v2Changes.length = 0
    storeListener.mockClear()
    controller.sync({
      listElement: emptyListC as unknown as HTMLElement,
      activePolicy: "rest",
      syncKey: "route-2",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(v2Changes).toEqual([IDLE_NAV_INDICATOR_STATE])
    expect(listB.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(storeListener).toHaveBeenCalledTimes(1)

    unsubscribe()
    controller.dispose()
  })

  it("resets stale container-relative held rect to IDLE_NAV_INDICATOR_STATE when measureContainer and syncKey change together while idle", () => {
    installFakeDomEnvironment()
    const containerA = new FakeElement("div", {
      left: 20,
      top: 10,
      width: 400,
      height: 48,
    })
    const containerB = new FakeElement("div", {
      left: 100,
      top: 20,
      width: 400,
      height: 48,
    })
    const list = new FakeElement("ul", {
      left: 100,
      top: 20,
      width: 300,
      height: 40,
    })
    const itemA = list.appendChild(
      new FakeElement(
        "a",
        { left: 120, top: 24, width: 80, height: 32 },
        { href: "#a" },
      ),
    )

    const changes: NavIndicatorState[] = []
    const storeListener = vi.fn()
    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      measureContainer: containerA as unknown as HTMLElement,
      syncKey: "route-1",
      onIndicatorChange: (s) => changes.push(s),
    })
    const unsubscribe = controller.subscribe(storeListener)

    list.dispatch("pointerover", { pointerType: "mouse", target: itemA })
    list.dispatch("pointerleave", { pointerType: "mouse" })
    expect(controller.getSnapshot()).toEqual({
      visible: false,
      instant: false,
      rect: { x: 100, y: 14, width: 80, height: 32 },
      reason: "idle",
    })

    changes.length = 0
    storeListener.mockClear()

    controller.sync({
      listElement: list as unknown as HTMLElement,
      measureContainer: containerB as unknown as HTMLElement,
      syncKey: "route-2",
      onIndicatorChange: (s) => changes.push(s),
    })

    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(containerA.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(containerB.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(storeListener).toHaveBeenCalledTimes(1)
    expect(changes).toEqual([])

    unsubscribe()
    controller.dispose()
  })

  it("re-seeds active :focus-visible target when itemSelector updates in place from [data-nav-row] to button", () => {
    installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 48,
    })
    const row = list.appendChild(
      new FakeElement(
        "div",
        { left: 10, top: 4, width: 120, height: 40 },
        { "data-nav-row": "" },
      ),
    )
    const btn = row.appendChild(
      new FakeElement("button", { left: 20, top: 8, width: 90, height: 32 }),
    )
    row.focusVisible = true
    btn.focusVisible = true
    ;(document as unknown as { activeElement: unknown }).activeElement = btn

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      itemSelector: "[data-nav-row]",
    })
    expect(controller.getSnapshot()).toMatchObject({
      visible: true,
      reason: "focus",
      rect: { x: 10, y: 4, width: 120, height: 40 },
    })

    controller.sync({
      listElement: list as unknown as HTMLElement,
      itemSelector: "button",
    })
    expect(controller.getSnapshot()).toMatchObject({
      visible: true,
      reason: "focus",
      rect: { x: 20, y: 8, width: 90, height: 32 },
    })

    controller.dispose()
  })
})

describe("useNavIndicator SSR", () => {
  function SsrProbe() {
    const listRef = useRef<HTMLUListElement | null>(null)
    const indicator = useNavIndicator({ listRef, activePolicy: "rest" })
    const snapshot = useSyncExternalStore(
      indicator.subscribe,
      indicator.getSnapshot,
      indicator.getServerSnapshot,
    )

    return createElement(
      "output",
      {
        "data-visible": String(snapshot.visible),
        "data-instant": String(snapshot.instant),
        "data-reason": snapshot.reason,
        "data-rect": snapshot.rect === null ? "null" : "present",
        "data-store-match": String(
          indicator.store.getServerSnapshot() === IDLE_NAV_INDICATOR_STATE,
        ),
      },
      snapshot.reason,
    )
  }

  it("produces deterministic idle SSR output", () => {
    expect(typeof window).toBe("undefined")

    const htmlA = renderToString(createElement(SsrProbe))
    const htmlB = renderToString(createElement(SsrProbe))

    expect(htmlA).toBe(htmlB)
    expect(htmlA).toContain('data-visible="false"')
    expect(htmlA).toContain('data-instant="false"')
    expect(htmlA).toContain('data-reason="idle"')
    expect(htmlA).toContain('data-rect="null"')
    expect(htmlA).toContain('data-store-match="true"')
  })
})
