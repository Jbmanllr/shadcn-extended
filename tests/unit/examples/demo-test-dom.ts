import { vi } from "vitest"

export class FakeNode {
  readonly nodeType: number
  readonly ownerDocument: FakeDocument | null
  parentNode: FakeNode | null = null
  readonly childNodes: FakeNode[] = []

  constructor(nodeType: number, ownerDocument: FakeDocument | null) {
    this.nodeType = nodeType
    this.ownerDocument = ownerDocument
  }

  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null
  }

  get lastChild(): FakeNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null
  }

  get nextSibling(): FakeNode | null {
    if (this.parentNode === null) {
      return null
    }
    const idx = this.parentNode.childNodes.indexOf(this)
    return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null
  }

  get previousSibling(): FakeNode | null {
    if (this.parentNode === null) {
      return null
    }
    const idx = this.parentNode.childNodes.indexOf(this)
    return idx > 0 ? (this.parentNode.childNodes[idx - 1] ?? null) : null
  }

  get textContent(): string {
    return this.childNodes.map((child) => child.textContent).join("")
  }

  set textContent(next: string) {
    for (const child of this.childNodes) {
      child.parentNode = null
    }
    this.childNodes.length = 0
    if (next.length > 0 && this.ownerDocument !== null) {
      this.appendChild(this.ownerDocument.createTextNode(next))
    }
  }

  appendChild<T extends FakeNode>(child: T): T {
    if (child.parentNode !== null) {
      child.parentNode.removeChild(child)
    }
    child.parentNode = this
    this.childNodes.push(child)
    return child
  }

  insertBefore<T extends FakeNode>(
    child: T,
    referenceNode: FakeNode | null,
  ): T {
    if (referenceNode === null) {
      return this.appendChild(child)
    }
    if (child.parentNode !== null) {
      child.parentNode.removeChild(child)
    }
    const idx = this.childNodes.indexOf(referenceNode)
    child.parentNode = this
    if (idx === -1) {
      this.childNodes.push(child)
    } else {
      this.childNodes.splice(idx, 0, child)
    }
    return child
  }

  removeChild<T extends FakeNode>(child: T): T {
    const idx = this.childNodes.indexOf(child)
    if (idx !== -1) {
      this.childNodes.splice(idx, 1)
    }
    child.parentNode = null
    return child
  }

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

export class FakeTextNode extends FakeNode {
  nodeValue: string

  constructor(data: string, ownerDocument: FakeDocument) {
    super(3, ownerDocument)
    this.nodeValue = data
  }

  get data(): string {
    return this.nodeValue
  }

  set data(next: string) {
    this.nodeValue = next
  }

  override get textContent(): string {
    return this.nodeValue
  }

  override set textContent(next: string) {
    this.nodeValue = next
  }
}

export class FakeCommentNode extends FakeNode {
  data: string

  constructor(data: string, ownerDocument: FakeDocument) {
    super(8, ownerDocument)
    this.data = data
  }

  override get textContent(): string {
    return ""
  }
}

export class FakeElement extends FakeNode {
  readonly tagName: string
  readonly nodeName: string
  readonly namespaceURI: string
  readonly attributes = new Map<string, string>()
  readonly style: Record<string, string> = {}
  value = ""
  defaultValue = ""
  checked = false
  defaultChecked = false
  disabled = false
  tabIndex = -1

  constructor(
    tagName: string,
    ownerDocument: FakeDocument,
    namespaceURI = "http://www.w3.org/1999/xhtml",
  ) {
    super(1, ownerDocument)
    this.tagName = tagName.toUpperCase()
    this.nodeName = this.tagName
    this.namespaceURI = namespaceURI
  }

  get className(): string {
    return this.attributes.get("class") ?? ""
  }

  set className(next: string) {
    this.attributes.set("class", next)
  }

  get id(): string {
    return this.attributes.get("id") ?? ""
  }

  set id(next: string) {
    this.attributes.set("id", next)
  }

  get dir(): string {
    return this.attributes.get("dir") ?? ""
  }

  set dir(next: string) {
    this.attributes.set("dir", next)
  }

  get name(): string {
    return this.attributes.get("name") ?? ""
  }

  set name(next: string) {
    this.attributes.set("name", next)
  }

  get type(): string {
    return this.attributes.get("type") ?? ""
  }

  set type(next: string) {
    this.attributes.set("type", next)
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name.toLowerCase(), String(value))
  }

  setAttributeNS(_ns: string | null, name: string, value: string): void {
    this.setAttribute(name, value)
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name.toLowerCase()) ?? null
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name.toLowerCase())
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name.toLowerCase())
  }

  getAttributeNames(): string[] {
    return [...this.attributes.keys()]
  }

  addEventListener(): void {}
  removeEventListener(): void {}
  focus(): void {}

  findAll(predicate: (element: FakeElement) => boolean): FakeElement[] {
    const matches: FakeElement[] = []
    const visit = (node: FakeNode) => {
      if (node instanceof FakeElement) {
        if (predicate(node)) {
          matches.push(node)
        }
      }
      for (const child of node.childNodes) {
        visit(child)
      }
    }
    visit(this)
    return matches
  }
}

export class FakeDocument extends FakeNode {
  defaultView: FakeWindow | null = null
  readonly documentElement: FakeElement
  readonly head: FakeElement
  readonly body: FakeElement
  activeElement: FakeElement | null = null

  constructor() {
    super(9, null)
    this.documentElement = new FakeElement("html", this)
    this.head = new FakeElement("head", this)
    this.body = new FakeElement("body", this)
    this.documentElement.appendChild(this.head)
    this.documentElement.appendChild(this.body)
    this.appendChild(this.documentElement)
  }

  createElement(tagName: string): FakeElement {
    return new FakeElement(tagName, this)
  }

  createElementNS(namespaceURI: string, tagName: string): FakeElement {
    return new FakeElement(tagName, this, namespaceURI)
  }

  createTextNode(data: string): FakeTextNode {
    return new FakeTextNode(data, this)
  }

  createComment(data: string): FakeCommentNode {
    return new FakeCommentNode(data, this)
  }

  addEventListener(): void {}
  removeEventListener(): void {}
}

export interface KeyDownDispatchInit {
  readonly key: string
  readonly code?: string | undefined
  readonly metaKey?: boolean | undefined
  readonly ctrlKey?: boolean | undefined
  readonly altKey?: boolean | undefined
  readonly shiftKey?: boolean | undefined
}

export class FakeHTMLIFrameElement extends FakeElement {}

export class FakeShadowRoot extends FakeNode {}

export class FakeWindow {
  readonly document: FakeDocument
  readonly navigator: FakeNavigator
  readonly HTMLIFrameElement = FakeHTMLIFrameElement
  readonly HTMLElement = FakeElement
  readonly Element = FakeElement
  readonly Node = FakeNode
  private readonly keydownListeners = new Set<EventListener>()

  constructor(document: FakeDocument, navigator: FakeNavigator) {
    this.document = document
    this.navigator = navigator
  }

  addEventListener(type: string, listener: EventListener): void {
    if (type === "keydown") {
      this.keydownListeners.add(listener)
    }
  }

  removeEventListener(type: string, listener: EventListener): void {
    if (type === "keydown") {
      this.keydownListeners.delete(listener)
    }
  }

  get keydownListenerCount(): number {
    return this.keydownListeners.size
  }

  dispatchKeyDown(init: KeyDownDispatchInit): {
    readonly defaultPrevented: boolean
  } {
    let defaultPrevented = false
    const event = {
      type: "keydown",
      key: init.key,
      code: init.code ?? "",
      metaKey: init.metaKey ?? false,
      ctrlKey: init.ctrlKey ?? false,
      altKey: init.altKey ?? false,
      shiftKey: init.shiftKey ?? false,
      repeat: false,
      isComposing: false,
      keyCode: 0,
      target: this.document.body,
      get defaultPrevented() {
        return defaultPrevented
      },
      preventDefault() {
        defaultPrevented = true
      },
    } as unknown as KeyboardEvent

    for (const listener of [...this.keydownListeners]) {
      listener(event)
    }
    return { defaultPrevented }
  }
}

export interface FakeNavigator {
  readonly platform: string
  readonly userAgent: string
  readonly userAgentData?: { readonly platform?: string } | undefined
}

export interface FakeClientEnvOptions {
  readonly platform?: string | undefined
  readonly userAgent?: string | undefined
  readonly userAgentData?: { readonly platform?: string } | undefined
}

export function installFakeClientEnv(options: FakeClientEnvOptions = {}) {
  const doc = new FakeDocument()
  const nav: FakeNavigator = {
    platform: options.platform ?? "Linux x86_64",
    userAgent:
      options.userAgent ??
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/134.0.0.0",
    ...(options.userAgentData !== undefined
      ? { userAgentData: options.userAgentData }
      : {}),
  }
  const win = new FakeWindow(doc, nav)
  doc.defaultView = win
  const container = doc.createElement("div")
  doc.body.appendChild(container)

  const prevActEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown })
    .IS_REACT_ACT_ENVIRONMENT
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true

  vi.stubGlobal("window", win)
  vi.stubGlobal("document", doc)
  vi.stubGlobal("navigator", nav)
  vi.stubGlobal("Node", FakeNode)
  vi.stubGlobal("Element", FakeElement)
  vi.stubGlobal("HTMLElement", FakeElement)
  vi.stubGlobal("HTMLIFrameElement", FakeHTMLIFrameElement)
  vi.stubGlobal("ShadowRoot", FakeShadowRoot)

  return {
    doc,
    win,
    container,
    cleanup() {
      vi.unstubAllGlobals()
      if (prevActEnv === undefined) {
        delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown })
          .IS_REACT_ACT_ENVIRONMENT
      } else {
        ;(
          globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown }
        ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
      }
    },
  }
}
