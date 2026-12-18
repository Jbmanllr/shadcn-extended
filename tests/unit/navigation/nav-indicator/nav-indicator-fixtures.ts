import { vi } from "vitest"

export interface FakeRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export class FakeNode {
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

export class FakeElement extends FakeNode {
  readonly tagName: string
  readonly attributes = new Map<string, string>()
  readonly styleMap = new Map<string, string>()
  readonly listeners = new Map<string, Set<(event: unknown) => void>>()
  readonly listenerOptions = new Map<
    string,
    AddEventListenerOptions | boolean | undefined
  >()
  rect: FakeRect
  clientLeft = 0
  clientTop = 0
  scrollLeft = 0
  scrollTop = 0
  offsetWidth?: number
  offsetHeight?: number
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
    rect: FakeRect,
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

  getBoundingClientRect(): FakeRect {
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

export interface FakeEnvironment {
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

export function installFakeDomEnvironment(): FakeEnvironment {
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
