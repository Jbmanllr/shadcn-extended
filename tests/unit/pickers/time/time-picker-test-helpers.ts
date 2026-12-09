import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { vi } from "vitest"

const HTML_NS = "http://www.w3.org/1999/xhtml"

function matchesSimpleSelector(el: FakeElement, selector: string): boolean {
  for (const part of selector.split(",").map((s) => s.trim())) {
    if (part.length > 0 && matchesCompoundSelector(el, part)) {
      return true
    }
  }
  return false
}

function matchesCompoundSelector(el: FakeElement, compound: string): boolean {
  let rest = compound.trim()
  const tagMatch = rest.match(/^[a-zA-Z][a-zA-Z0-9-]*/)
  if (tagMatch) {
    if (el.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) {
      return false
    }
    rest = rest.slice(tagMatch[0].length)
  }

  while (rest.length > 0) {
    if (rest.startsWith(":not(")) {
      let depth = 0
      let end = -1
      for (let i = 4; i < rest.length; i += 1) {
        if (rest[i] === "(") depth += 1
        else if (rest[i] === ")") {
          depth -= 1
          if (depth === 0) {
            end = i
            break
          }
        }
      }
      if (end === -1) return false
      const inner = rest.slice(5, end).trim()
      if (matchesSimpleSelector(el, inner)) {
        return false
      }
      rest = rest.slice(end + 1)
      continue
    }

    if (rest.startsWith(":disabled")) {
      if (!el.disabled) return false
      rest = rest.slice(":disabled".length)
      continue
    }

    if (rest.startsWith("[")) {
      const end = rest.indexOf("]")
      if (end === -1) return false
      const attrExpr = rest.slice(1, end).trim()
      const eqIdx = attrExpr.indexOf("=")
      if (eqIdx === -1) {
        if (!el.hasAttribute(attrExpr)) return false
      } else {
        const attrName = attrExpr.slice(0, eqIdx).trim()
        const rawVal = attrExpr.slice(eqIdx + 1).trim()
        const expected =
          (rawVal.startsWith('"') && rawVal.endsWith('"')) ||
          (rawVal.startsWith("'") && rawVal.endsWith("'"))
            ? rawVal.slice(1, -1)
            : rawVal
        if (el.getAttribute(attrName) !== expected) return false
      }
      rest = rest.slice(end + 1)
      continue
    }

    if (rest.startsWith("#")) {
      const m = rest.match(/^#([a-zA-Z0-9_-]+)/)
      if (!m || el.id !== m[1]) return false
      rest = rest.slice(m[0].length)
      continue
    }

    if (rest.startsWith(".")) {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/)
      if (!m) return false
      const classes = (el.getAttribute("class") ?? "").split(/\s+/)
      if (!classes.includes(m[1]!)) return false
      rest = rest.slice(m[0].length)
      continue
    }

    return false
  }
  return true
}

export function isNodeConnected(
  node: FakeNode,
  docElement: FakeElement,
): boolean {
  let cur: FakeNode | null = node
  while (cur !== null) {
    if (cur === docElement) return true
    cur = cur.parentNode
  }
  return false
}

function findClosestElement(
  start: FakeElement,
  selector: string,
): FakeElement | null {
  let cur: FakeElement | null = start
  while (cur !== null) {
    if (matchesSimpleSelector(cur, selector)) return cur
    cur = cur.parentNode
  }
  return null
}

function collectAncestorPath(start: FakeElement): FakeElement[] {
  const path: FakeElement[] = []
  let cur: FakeElement | null = start
  while (cur !== null) {
    path.push(cur)
    cur = cur.parentNode
  }
  return path
}

class FakeNode {
  readonly nodeType: number
  ownerDocument: FakeDocument
  parentNode: FakeElement | null = null
  childNodes: FakeNode[] = []

  constructor(nodeType: number, ownerDocument: FakeDocument) {
    this.nodeType = nodeType
    this.ownerDocument = ownerDocument
  }

  get parentElement(): FakeElement | null {
    return this.parentNode
  }

  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null
  }

  get lastChild(): FakeNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null
  }

  get nextSibling(): FakeNode | null {
    if (this.parentNode === null) return null
    const idx = this.parentNode.childNodes.indexOf(this)
    return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null
  }

  get previousSibling(): FakeNode | null {
    if (this.parentNode === null) return null
    const idx = this.parentNode.childNodes.indexOf(this)
    return idx > 0 ? (this.parentNode.childNodes[idx - 1] ?? null) : null
  }

  get isConnected(): boolean {
    return isNodeConnected(this, this.ownerDocument.documentElement)
  }

  get textContent(): string {
    return this.childNodes.map((child) => child.textContent).join("")
  }

  set textContent(next: string) {
    for (const child of [...this.childNodes]) {
      child.parentNode = null
    }
    this.childNodes = []
    if (next.length > 0) {
      this.appendChild(new FakeText(next, this.ownerDocument))
    }
  }

  contains(other: unknown): boolean {
    let cur = other as FakeNode | null
    while (cur != null) {
      if (cur === this) return true
      cur = cur.parentNode ?? null
    }
    return false
  }

  appendChild<T extends FakeNode>(child: T): T {
    if (child.parentNode !== null) {
      child.parentNode.removeChild(child)
    }
    child.parentNode = this as unknown as FakeElement
    this.childNodes.push(child)
    return child
  }

  insertBefore<T extends FakeNode>(child: T, refNode: FakeNode | null): T {
    if (refNode === null) {
      return this.appendChild(child)
    }
    if (child.parentNode !== null) {
      child.parentNode.removeChild(child)
    }
    const idx = this.childNodes.indexOf(refNode)
    child.parentNode = this as unknown as FakeElement
    if (idx === -1) {
      this.childNodes.push(child)
    } else {
      this.childNodes.splice(idx, 0, child)
    }
    return child
  }

  removeChild<T extends FakeNode>(child: T): T {
    const idx = this.childNodes.indexOf(child)
    if (idx >= 0) {
      this.childNodes.splice(idx, 1)
      child.parentNode = null
    }
    return child
  }
}

class FakeText extends FakeNode {
  data: string

  constructor(data: string, ownerDocument: FakeDocument) {
    super(3, ownerDocument)
    this.data = data
  }

  get nodeValue(): string {
    return this.data
  }

  set nodeValue(next: string) {
    this.data = next
  }

  override get textContent(): string {
    return this.data
  }

  override set textContent(next: string) {
    this.data = next
  }
}

class FakeComment extends FakeNode {
  data: string

  constructor(data: string, ownerDocument: FakeDocument) {
    super(8, ownerDocument)
    this.data = data
  }

  get nodeValue(): string {
    return this.data
  }

  set nodeValue(next: string) {
    this.data = next
  }
}

type EventHandler = (event: FakeEvent) => void

export class FakeEvent {
  readonly type: string
  readonly bubbles: boolean
  readonly cancelable: boolean
  defaultPrevented = false
  propagationStopped = false
  target: FakeElement | null = null
  currentTarget: FakeElement | null = null
  relatedTarget: FakeElement | null = null
  key = ""
  code = ""
  keyCode = 0
  altKey = false
  ctrlKey = false
  metaKey = false
  shiftKey = false
  button = 0
  isComposing = false

  constructor(
    type: string,
    init?: {
      readonly bubbles?: boolean | undefined
      readonly cancelable?: boolean | undefined
      readonly relatedTarget?: FakeElement | null | undefined
      readonly key?: string | undefined
      readonly keyCode?: number | undefined
      readonly altKey?: boolean | undefined
      readonly ctrlKey?: boolean | undefined
      readonly metaKey?: boolean | undefined
      readonly shiftKey?: boolean | undefined
      readonly button?: number | undefined
      readonly isComposing?: boolean | undefined
    },
  ) {
    this.type = type
    this.bubbles = init?.bubbles ?? true
    this.cancelable = init?.cancelable ?? true
    this.relatedTarget = init?.relatedTarget ?? null
    this.key = init?.key ?? ""
    this.keyCode = init?.keyCode ?? 0
    this.altKey = init?.altKey ?? false
    this.ctrlKey = init?.ctrlKey ?? false
    this.metaKey = init?.metaKey ?? false
    this.shiftKey = init?.shiftKey ?? false
    this.button = init?.button ?? 0
    this.isComposing = init?.isComposing ?? false
  }

  preventDefault() {
    if (this.cancelable) {
      this.defaultPrevented = true
    }
  }

  stopPropagation() {
    this.propagationStopped = true
  }

  stopImmediatePropagation() {
    this.propagationStopped = true
  }
}

export class FakeElement extends FakeNode {
  readonly tagName: string
  readonly localName: string
  readonly nodeName: string
  readonly namespaceURI = HTML_NS
  readonly style: Record<string, string> = {}
  readonly dataset: Record<string, string> = {}
  oninput: unknown = null
  private readonly attrs = new Map<string, string>()
  private readonly listeners = new Map<
    string,
    Set<{ readonly fn: EventHandler; readonly capture: boolean }>
  >()
  private _value = ""
  private _defaultValue = ""
  private _checked = false
  private _validationMessage = ""

  constructor(tagName: string, ownerDocument: FakeDocument) {
    super(1, ownerDocument)
    this.localName = tagName.toLowerCase()
    this.tagName = tagName.toUpperCase()
    this.nodeName = this.tagName
  }

  get id(): string {
    return this.attrs.get("id") ?? ""
  }

  set id(val: string) {
    if (val === "") this.attrs.delete("id")
    else this.attrs.set("id", val)
  }

  get className(): string {
    return this.attrs.get("class") ?? ""
  }

  set className(val: string) {
    this.attrs.set("class", val)
  }

  get tabIndex(): number {
    const raw = this.attrs.get("tabindex")
    if (raw !== undefined) return Number(raw)
    if (
      this.localName === "button" ||
      this.localName === "input" ||
      this.localName === "select" ||
      this.localName === "textarea"
    ) {
      return 0
    }
    return -1
  }

  set tabIndex(val: number) {
    this.attrs.set("tabindex", String(val))
  }

  get type(): string {
    return (
      this.attrs.get("type") ??
      (this.localName === "button" ? "submit" : "text")
    )
  }

  set type(val: string) {
    this.attrs.set("type", val)
  }

  get name(): string {
    return this.attrs.get("name") ?? ""
  }

  set name(val: string) {
    if (val === "") this.attrs.delete("name")
    else this.attrs.set("name", val)
  }

  get disabled(): boolean {
    return this.attrs.has("disabled")
  }

  set disabled(val: boolean) {
    if (val) this.attrs.set("disabled", "")
    else this.attrs.delete("disabled")
  }

  get readOnly(): boolean {
    return this.attrs.has("readonly")
  }

  set readOnly(val: boolean) {
    if (val) this.attrs.set("readonly", "")
    else this.attrs.delete("readonly")
  }

  get required(): boolean {
    return this.attrs.has("required")
  }

  set required(val: boolean) {
    if (val) this.attrs.set("required", "")
    else this.attrs.delete("required")
  }

  get hidden(): boolean {
    return this.attrs.has("hidden")
  }

  set hidden(val: boolean) {
    if (val) this.attrs.set("hidden", "")
    else this.attrs.delete("hidden")
  }

  get inert(): boolean {
    return this.attrs.has("inert")
  }

  set inert(val: boolean) {
    if (val) this.attrs.set("inert", "")
    else this.attrs.delete("inert")
  }

  get value(): string {
    return this._value
  }

  set value(val: string) {
    this._value = String(val)
  }

  get defaultValue(): string {
    return this._defaultValue
  }

  set defaultValue(val: string) {
    this._defaultValue = String(val)
    if (this._value === "") this._value = this._defaultValue
  }

  get checked(): boolean {
    return this._checked
  }

  set checked(val: boolean) {
    this._checked = Boolean(val)
  }

  get form(): FakeElement | null {
    if (this.localName !== "input" && this.localName !== "button") {
      return null
    }
    if (this.attrs.has("form")) {
      const formId = this.attrs.get("form") ?? ""
      if (formId.length === 0) return null
      const found = this.ownerDocument.getElementById(formId)
      return found !== null && found.localName === "form" ? found : null
    }
    return this.closest("form")
  }

  get willValidate(): boolean {
    if (this.localName !== "input") return false
    if (this.disabled || this.readOnly || this.type === "hidden") return false
    return true
  }

  get validationMessage(): string {
    return this._validationMessage
  }

  get validity(): { readonly valid: boolean; readonly customError: boolean } {
    const customError = this._validationMessage.length > 0
    const valueMissing =
      this.required && this.willValidate && this._value.length === 0
    return { valid: !customError && !valueMissing, customError }
  }

  setCustomValidity(message: string): void {
    this._validationMessage = String(message)
  }

  checkValidity(): boolean {
    if (this.localName === "form") {
      const inputs = this.ownerDocument.querySelectorAll("input")
      let allValid = true
      for (const input of inputs) {
        if (
          input.form === this &&
          input.willValidate &&
          !input.validity.valid
        ) {
          allValid = false
          input.dispatchEvent(new FakeEvent("invalid", { bubbles: false }))
        }
      }
      return allValid
    }
    if (!this.willValidate) return true
    const ok = this.validity.valid
    if (!ok) {
      this.dispatchEvent(new FakeEvent("invalid", { bubbles: false }))
    }
    return ok
  }

  get labels(): FakeElement[] {
    if (this.id.length === 0) return []
    return this.ownerDocument.querySelectorAll(`label[for="${this.id}"]`)
  }

  setAttribute(name: string, value: string): void {
    const key = name.toLowerCase()
    this.attrs.set(key, String(value))
    if (key === "value") this._value = String(value)
    if (key.startsWith("data-")) {
      const camel = key
        .slice(5)
        .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
      this.dataset[camel] = String(value)
    }
  }

  getAttribute(name: string): string | null {
    const key = name.toLowerCase()
    return this.attrs.has(key) ? (this.attrs.get(key) ?? "") : null
  }

  hasAttribute(name: string): boolean {
    return this.attrs.has(name.toLowerCase())
  }

  getAttributeNames(): string[] {
    return [...this.attrs.keys()]
  }

  get attributes(): readonly {
    readonly name: string
    readonly value: string
  }[] {
    return [...this.attrs.entries()].map(([name, value]) => ({ name, value }))
  }

  get children(): FakeElement[] {
    return this.childNodes.filter(
      (node): node is FakeElement => node instanceof FakeElement,
    )
  }

  removeAttribute(name: string): void {
    const key = name.toLowerCase()
    this.attrs.delete(key)
    if (key.startsWith("data-")) {
      const camel = key
        .slice(5)
        .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
      delete this.dataset[camel]
    }
  }

  closest(selector: string): FakeElement | null {
    return findClosestElement(this, selector)
  }

  matches(selector: string): boolean {
    return matchesSimpleSelector(this, selector)
  }

  querySelectorAll(selector: string): FakeElement[] {
    const results: FakeElement[] = []
    const walk = (node: FakeNode) => {
      for (const child of node.childNodes) {
        if (child instanceof FakeElement) {
          if (matchesSimpleSelector(child, selector)) {
            results.push(child)
          }
          walk(child)
        }
      }
    }
    walk(this)
    return results
  }

  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null
  }

  addEventListener(
    type: string,
    fn: EventHandler | { handleEvent: EventHandler } | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (fn === null) return
    const handler: EventHandler =
      typeof fn === "function" ? fn : (ev) => fn.handleEvent(ev)
    const capture =
      typeof options === "boolean" ? options : Boolean(options?.capture)
    let set = this.listeners.get(type)
    if (set === undefined) {
      set = new Set()
      this.listeners.set(type, set)
    }
    set.add({ fn: handler, capture })
  }

  removeEventListener(
    type: string,
    fn: EventHandler | { handleEvent: EventHandler } | null,
    options?: boolean | EventListenerOptions,
  ): void {
    if (fn === null) return
    const set = this.listeners.get(type)
    if (set === undefined) return
    const capture =
      typeof options === "boolean" ? options : Boolean(options?.capture)
    for (const entry of set) {
      if (entry.fn === fn && entry.capture === capture) {
        set.delete(entry)
      }
    }
  }

  dispatchEvent(event: FakeEvent): boolean {
    event.target = this
    const path = collectAncestorPath(this)
    // Capture phase
    for (let i = path.length - 1; i >= 0; i -= 1) {
      if (event.propagationStopped) break
      const node = path[i]!
      event.currentTarget = node
      const set = node.listeners.get(event.type)
      if (set !== undefined) {
        for (const entry of [...set]) {
          if (entry.capture) entry.fn(event)
        }
      }
    }
    // Bubble phase
    const bubbleLimit = event.bubbles ? path.length : 1
    for (let i = 0; i < bubbleLimit; i += 1) {
      if (event.propagationStopped) break
      const node = path[i]!
      event.currentTarget = node
      const set = node.listeners.get(event.type)
      if (set !== undefined) {
        for (const entry of [...set]) {
          if (!entry.capture) entry.fn(event)
        }
      }
    }
    // Document listeners for React root delegation
    if (event.bubbles && !event.propagationStopped) {
      const docSet = this.ownerDocument.listeners.get(event.type)
      if (docSet !== undefined) {
        for (const entry of [...docSet]) {
          entry.fn(event)
        }
      }
    }
    return !event.defaultPrevented
  }

  focus(): void {
    const prev = this.ownerDocument.activeElement
    if (prev === this) return
    this.ownerDocument.activeElement = this
    if (prev !== null && prev !== this.ownerDocument.body) {
      prev.dispatchEvent(
        new FakeEvent("focusout", { bubbles: true, relatedTarget: this }),
      )
      prev.dispatchEvent(
        new FakeEvent("blur", { bubbles: false, relatedTarget: this }),
      )
    }
    this.dispatchEvent(
      new FakeEvent("focusin", { bubbles: true, relatedTarget: prev }),
    )
    this.dispatchEvent(
      new FakeEvent("focus", { bubbles: false, relatedTarget: prev }),
    )
  }

  blur(relatedTarget: FakeElement | null = null): void {
    const prev = this.ownerDocument.activeElement
    if (prev === this) {
      this.ownerDocument.activeElement =
        relatedTarget ?? this.ownerDocument.body
    }
    this.dispatchEvent(
      new FakeEvent("focusout", { bubbles: true, relatedTarget }),
    )
    this.dispatchEvent(new FakeEvent("blur", { bubbles: false, relatedTarget }))
  }

  click(): void {
    if (this.disabled) return
    this.dispatchEvent(new FakeEvent("click", { bubbles: true }))
  }

  scrollTo(): void {}

  attachEvent(): void {}

  detachEvent(): void {}

  getBoundingClientRect() {
    return {
      top: 0,
      left: 0,
      right: 100,
      bottom: 32,
      width: 100,
      height: 32,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }
  }
}

export class FakeDocument {
  readonly nodeType = 9
  readonly documentElement: FakeElement
  readonly head: FakeElement
  readonly body: FakeElement
  oninput: unknown = null
  activeElement: FakeElement | null = null
  defaultView: unknown = null
  readonly listeners = new Map<
    string,
    Set<{ readonly fn: EventHandler; readonly capture: boolean }>
  >()

  constructor() {
    this.documentElement = new FakeElement("html", this)
    this.head = new FakeElement("head", this)
    this.body = new FakeElement("body", this)
    this.documentElement.appendChild(this.head)
    this.documentElement.appendChild(this.body)
    this.activeElement = this.body
  }

  createElement(tag: string): FakeElement {
    return new FakeElement(tag, this)
  }

  createElementNS(_ns: string, tag: string): FakeElement {
    return new FakeElement(tag, this)
  }

  createTextNode(text: string): FakeText {
    return new FakeText(text, this)
  }

  createComment(text: string): FakeComment {
    return new FakeComment(text, this)
  }

  getElementById(id: string): FakeElement | null {
    return this.documentElement.querySelector(`[id="${id}"]`)
  }

  querySelector(selector: string): FakeElement | null {
    return this.documentElement.querySelector(selector)
  }

  querySelectorAll(selector: string): FakeElement[] {
    return this.documentElement.querySelectorAll(selector)
  }

  addEventListener(
    type: string,
    fn: EventHandler | { handleEvent: EventHandler } | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (fn === null) return
    const handler: EventHandler =
      typeof fn === "function" ? fn : (ev) => fn.handleEvent(ev)
    const capture =
      typeof options === "boolean" ? options : Boolean(options?.capture)
    let set = this.listeners.get(type)
    if (set === undefined) {
      set = new Set()
      this.listeners.set(type, set)
    }
    set.add({ fn: handler, capture })
  }

  removeEventListener(
    type: string,
    fn: EventHandler | { handleEvent: EventHandler } | null,
    options?: boolean | EventListenerOptions,
  ): void {
    if (fn === null) return
    const set = this.listeners.get(type)
    if (set === undefined) return
    const capture =
      typeof options === "boolean" ? options : Boolean(options?.capture)
    for (const entry of set) {
      if (entry.fn === fn && entry.capture === capture) {
        set.delete(entry)
      }
    }
  }
}

export interface MountedTestEnv {
  readonly document: FakeDocument
  readonly container: FakeElement
  readonly render: (element: ReactElement) => Promise<void>
  readonly unmount: () => Promise<void>
  readonly typeInput: (input: FakeElement, nextValue: string) => Promise<void>
  readonly blurInput: (
    input: FakeElement,
    relatedTarget?: FakeElement | null,
  ) => Promise<void>
  readonly pressKey: (
    target: FakeElement,
    key: string,
    mods?: {
      readonly altKey?: boolean | undefined
      readonly ctrlKey?: boolean | undefined
      readonly metaKey?: boolean | undefined
      readonly shiftKey?: boolean | undefined
    },
  ) => Promise<FakeEvent>
  readonly mouseDown: (
    target: FakeElement,
    button?: number,
  ) => Promise<FakeEvent>
  readonly click: (target: FakeElement) => Promise<void>
}

export async function mountInFakeDom(
  initialElement: ReactElement,
): Promise<MountedTestEnv> {
  const prevAct = (globalThis as Record<string, unknown>)
    .IS_REACT_ACT_ENVIRONMENT
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

  const doc = new FakeDocument()
  const container = doc.createElement("div")
  doc.body.appendChild(container)

  const fakeWin = {
    document: doc,
    Node: FakeNode,
    Element: FakeElement,
    HTMLElement: FakeElement,
    HTMLInputElement: FakeElement,
    HTMLFormElement: FakeElement,
    HTMLButtonElement: FakeElement,
    HTMLSelectElement: FakeElement,
    HTMLTextAreaElement: FakeElement,
    HTMLIFrameElement: class FakeIFrameElement {},
    SVGElement: class FakeSVGElement {},
    ShadowRoot: class FakeShadowRoot {},
    Document: FakeDocument,
    Event: FakeEvent,
    KeyboardEvent: FakeEvent,
    MouseEvent: FakeEvent,
    FocusEvent: FakeEvent,
    addEventListener() {},
    removeEventListener() {},
    getSelection: () => ({
      anchorNode: null,
      focusNode: null,
      anchorOffset: 0,
      focusOffset: 0,
    }),
    getComputedStyle: () => ({ direction: "ltr" }),
    matchMedia: () => ({
      matches: false,
      media: "",
      addEventListener() {},
      removeEventListener() {},
      removeListener() {},
    }),
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      const id = setTimeout(() => cb(0), 0)
      return id as unknown as number
    },
    cancelAnimationFrame: (id: number) => {
      clearTimeout(id as unknown as ReturnType<typeof setTimeout>)
    },
  }
  doc.defaultView = fakeWin

  vi.stubGlobal("window", fakeWin)
  vi.stubGlobal("document", doc)
  vi.stubGlobal("Node", FakeNode)
  vi.stubGlobal("Element", FakeElement)
  vi.stubGlobal("HTMLElement", FakeElement)
  vi.stubGlobal("HTMLInputElement", FakeElement)
  vi.stubGlobal("HTMLFormElement", FakeElement)
  vi.stubGlobal("HTMLIFrameElement", fakeWin.HTMLIFrameElement)
  vi.stubGlobal("SVGElement", fakeWin.SVGElement)
  vi.stubGlobal("ShadowRoot", fakeWin.ShadowRoot)
  vi.stubGlobal("getComputedStyle", fakeWin.getComputedStyle)
  vi.stubGlobal("requestAnimationFrame", fakeWin.requestAnimationFrame)
  vi.stubGlobal("cancelAnimationFrame", fakeWin.cancelAnimationFrame)

  const root = createRoot(container as unknown as HTMLElement)
  const render = async (element: ReactElement) => {
    await act(async () => {
      root.render(element)
    })
  }
  await render(initialElement)

  return {
    document: doc,
    container,
    render,
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
      vi.unstubAllGlobals()
      ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT =
        prevAct
    },
    typeInput: async (input, nextValue) => {
      await act(async () => {
        input.focus()
        const reactPropsKey = Object.keys(input).find((k) =>
          k.startsWith("__reactProps$"),
        )
        const reactProps = reactPropsKey
          ? ((input as unknown as Record<string, unknown>)[reactPropsKey] as {
              readonly onChange?: ((ev: unknown) => void) | undefined
            })
          : undefined
        input.value = nextValue
        if (reactProps?.onChange !== undefined) {
          reactProps.onChange({
            target: input,
            currentTarget: input,
            defaultPrevented: false,
            preventDefault() {},
          })
        } else {
          input.dispatchEvent(new FakeEvent("input", { bubbles: true }))
        }
      })
    },
    blurInput: async (input, relatedTarget = null) => {
      await act(async () => {
        input.blur(relatedTarget)
      })
    },
    pressKey: async (target, key, mods) => {
      const event = new FakeEvent("keydown", {
        bubbles: true,
        cancelable: true,
        key,
        ...mods,
      })
      await act(async () => {
        target.dispatchEvent(event)
      })
      return event
    },
    mouseDown: async (target, button = 0) => {
      const event = new FakeEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        button,
      })
      await act(async () => {
        target.dispatchEvent(event)
      })
      return event
    },
    click: async (target) => {
      await act(async () => {
        target.click()
      })
    },
  }
}
