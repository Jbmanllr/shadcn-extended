export type EditableCheckPolicy = "all" | "contenteditable" | "none"

const DEFAULT_NON_TEXT_INPUT_TYPES: ReadonlySet<string> = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
])

const DEFAULT_EDITABLE_ARIA_ROLES: ReadonlySet<string> = new Set([
  "textbox",
  "combobox",
  "searchbox",
  "spinbutton",
])

export interface EditableTargetOptions {
  /**
   * Controls which editable elements match:
   * - `"none"`: always `false`.
   * - `"contenteditable"`: only active `contenteditable` hosts and descendants.
   * - `"all"` (default): `contenteditable`, native form controls, and ARIA roles.
   */
  readonly policy?: EditableCheckPolicy | undefined
  /**
   * Treats all `<input>` types as editable when `true` (default).
   * Set `false` to exclude `nonTextInputTypes`.
   */
  readonly includeAllInputs?: boolean | undefined
  /** Input types excluded when `includeAllInputs` is `false`. */
  readonly nonTextInputTypes?: ReadonlySet<string> | undefined
  /** Treats `<select>` as editable. Defaults to `true`. */
  readonly includeSelect?: boolean | undefined
  /** Excludes `disabled` and `readOnly` native controls. Defaults to `false`. */
  readonly ignoreDisabledOrReadOnly?: boolean | undefined
  /**
   * ARIA roles treated as editable, or `false` to skip ARIA role checks.
   * Defaults to `textbox`, `combobox`, `searchbox`, and `spinbutton`.
   */
  readonly ariaRoles?: ReadonlySet<string> | false | undefined
  /**
   * Walks ancestor elements for native/ARIA matches. Defaults to `true`.
   * `contenteditable` inheritance always walks ancestors unless blocked by `contenteditable="false"`.
   */
  readonly walkAncestors?: boolean | undefined
}

interface ResolvedEditableOptions {
  readonly policy: EditableCheckPolicy
  readonly includeAllInputs: boolean
  readonly nonTextInputTypes: ReadonlySet<string>
  readonly includeSelect: boolean
  readonly ignoreDisabledOrReadOnly: boolean
  readonly ariaRoles: ReadonlySet<string> | false
  readonly walkAncestors: boolean
}

interface ElementLike {
  readonly tagName?: unknown
  readonly type?: unknown
  readonly disabled?: unknown
  readonly readOnly?: unknown
  readonly isContentEditable?: unknown
  readonly parentElement?: unknown
  readonly getAttribute?: unknown
  readonly closest?: unknown
}

function isElementLike(value: unknown): value is ElementLike {
  return typeof value === "object" && value !== null
}

function resolveEditableOptions(
  options?: EditableTargetOptions,
): ResolvedEditableOptions {
  return {
    policy: options?.policy ?? "all",
    includeAllInputs: options?.includeAllInputs ?? true,
    nonTextInputTypes:
      options?.nonTextInputTypes ?? DEFAULT_NON_TEXT_INPUT_TYPES,
    includeSelect: options?.includeSelect ?? true,
    ignoreDisabledOrReadOnly: options?.ignoreDisabledOrReadOnly ?? false,
    ariaRoles:
      options?.ariaRoles === undefined
        ? DEFAULT_EDITABLE_ARIA_ROLES
        : options.ariaRoles,
    walkAncestors: options?.walkAncestors ?? true,
  }
}

function readAttributeLower(element: ElementLike, name: string): string | null {
  if (typeof element.getAttribute !== "function") {
    return null
  }
  const value: unknown = element.getAttribute(name)
  return typeof value === "string" ? value.toLowerCase() : null
}

function hasBooleanPropOrAttr(
  element: ElementLike,
  prop: "disabled" | "readOnly",
  attrName: string,
): boolean {
  if (element[prop] === true) {
    return true
  }
  if (typeof element.getAttribute === "function") {
    return element.getAttribute(attrName) !== null
  }
  return false
}

function isDisabledOrReadOnly(element: ElementLike): boolean {
  return (
    hasBooleanPropOrAttr(element, "disabled", "disabled") ||
    hasBooleanPropOrAttr(element, "readOnly", "readonly")
  )
}

function checkContentEditableNode(
  node: ElementLike,
): "editable" | "blocked" | "inherit" {
  if (node.isContentEditable === true) {
    return "editable"
  }
  const attr = readAttributeLower(node, "contenteditable")
  if (attr === "false") {
    return "blocked"
  }
  if (attr === "" || attr === "true" || attr === "plaintext-only") {
    return "editable"
  }
  if (node.isContentEditable === false) {
    return "blocked"
  }
  return "inherit"
}

function matchesNativeOrAriaEditable(
  node: ElementLike,
  options: ResolvedEditableOptions,
): boolean {
  const tag = typeof node.tagName === "string" ? node.tagName.toUpperCase() : ""

  if (tag === "TEXTAREA") {
    return !options.ignoreDisabledOrReadOnly || !isDisabledOrReadOnly(node)
  }

  if (tag === "INPUT") {
    if (options.ignoreDisabledOrReadOnly && isDisabledOrReadOnly(node)) {
      return false
    }
    if (options.includeAllInputs) {
      return true
    }
    const rawType =
      typeof node.type === "string" && node.type.length > 0
        ? node.type.toLowerCase()
        : (readAttributeLower(node, "type") ?? "text")
    return !options.nonTextInputTypes.has(rawType)
  }

  if (tag === "SELECT") {
    if (!options.includeSelect) {
      return false
    }
    return !options.ignoreDisabledOrReadOnly || !isDisabledOrReadOnly(node)
  }

  if (options.ariaRoles !== false) {
    const role = readAttributeLower(node, "role")?.trim()
    if (role !== undefined && options.ariaRoles.has(role)) {
      return true
    }
  }

  return false
}

/**
 * Returns whether `target` (or an ancestor) is an editable element under
 * `options`. Works identically in browser DOM and pure Node tests without
 * `instanceof` DOM globals.
 */
export function isEditableEventTarget(
  target: EventTarget | null | undefined,
  options?: EditableTargetOptions,
): boolean {
  return matchesEditableTarget(target, resolveEditableOptions(options))
}

function matchesEditableTarget(
  target: EventTarget | null | undefined,
  resolved: ResolvedEditableOptions,
  path?: readonly EventTarget[],
): boolean {
  if (resolved.policy === "none") return false
  let contentEditableBlocked = false
  let checkedNativeElement = false
  function visit(node: ElementLike) {
    if (!contentEditableBlocked) {
      const state = checkContentEditableNode(node)
      if (state === "editable") return true
      contentEditableBlocked = state === "blocked"
    }
    if (
      resolved.policy !== "all" ||
      (checkedNativeElement && !resolved.walkAncestors)
    )
      return false
    if (typeof node.tagName === "string") checkedNativeElement = true
    return matchesNativeOrAriaEditable(node, resolved)
  }
  if (Array.isArray(path) && path.length > 0) {
    return path.some(
      (node) =>
        isElementLike(node) && typeof node.tagName === "string" && visit(node),
    )
  }
  if (!isElementLike(target)) return false
  let current: unknown = target
  let walkedParent = false
  while (isElementLike(current)) {
    if (visit(current)) return true
    current = current.parentElement
    if (current !== undefined) walkedParent = true
  }
  return (
    !walkedParent &&
    !contentEditableBlocked &&
    typeof target.closest === "function" &&
    target.closest('[contenteditable]:not([contenteditable="false"])') !== null
  )
}

export interface KeyboardEventTargetLike {
  readonly target: EventTarget | null
  readonly composedPath?: (() => EventTarget[]) | undefined
}

/**
 * Inspects a `KeyboardEvent` (walking `event.composedPath()` first to pierce
 * open `ShadowRoot` boundaries, then falling back to `event.target`) to
 * determine whether the event originated in an editable element under `options`.
 */
export function isEditableKeyboardEvent(
  event: KeyboardEventTargetLike,
  options?: EditableTargetOptions,
): boolean {
  const resolved = resolveEditableOptions(options)
  if (resolved.policy === "none") {
    return false
  }

  const path =
    typeof event.composedPath === "function" ? event.composedPath() : undefined
  return matchesEditableTarget(event.target, resolved, path)
}

/**
 * Returns whether `element` has computed `direction: rtl`. Safe in SSR and for
 * nullish elements.
 */
export function isRtlElement(element: Element | null | undefined): boolean {
  if (element == null) {
    return false
  }
  const view =
    element.ownerDocument?.defaultView ??
    (typeof window !== "undefined" ? window : null)
  if (typeof view?.getComputedStyle !== "function") {
    return false
  }
  return view.getComputedStyle(element).direction === "rtl"
}

/** Whether this activation navigates the current browsing context. */
export function isNavLinkActivation(
  event: Pick<
    MouseEvent,
    | "defaultPrevented"
    | "button"
    | "altKey"
    | "ctrlKey"
    | "metaKey"
    | "shiftKey"
  > & { readonly currentTarget: Element },
) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    event.currentTarget.getAttribute("target") !== "_blank"
  )
}

function hasImeCompositionSignal(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false
  }
  return (
    ("isComposing" in value && value.isComposing === true) ||
    ("keyCode" in value && value.keyCode === 229)
  )
}

/**
 * Returns whether a native DOM event or React synthetic event occurred during
 * active IME composition, including Safari/WebKit's `keyCode === 229` signal.
 * Safe in pure Node tests without DOM globals.
 */
export function isImeComposingEvent(event: unknown): boolean {
  if (hasImeCompositionSignal(event)) {
    return true
  }
  return (
    typeof event === "object" &&
    event !== null &&
    "nativeEvent" in event &&
    hasImeCompositionSignal(event.nativeEvent)
  )
}

function isDomNode(value: unknown): value is Node {
  return (
    typeof value === "object" &&
    value !== null &&
    "nodeType" in value &&
    typeof value.nodeType === "number"
  )
}

/**
 * Returns whether `target` is a DOM `Node` contained within `container`.
 * Uses duck-typed `nodeType` inspection instead of `instanceof Node` so checks
 * stay safe across same-origin iframes and pure Node environments.
 */
export function isNodeInside(
  container: Node | null | undefined,
  target: EventTarget | null | undefined,
): boolean {
  if (container == null || !isDomNode(target)) {
    return false
  }
  return typeof container.contains === "function" && container.contains(target)
}

export function escapeAttributeValue(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value)
  }
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')
}

export function getActiveElement(
  node: Node | null | undefined,
): Element | null {
  if (node == null) {
    return typeof document !== "undefined" ? document.activeElement : null
  }
  const root =
    typeof node.getRootNode === "function" ? node.getRootNode() : null
  if (typeof ShadowRoot !== "undefined" && root instanceof ShadowRoot) {
    return root.activeElement
  }
  return (
    node.ownerDocument?.activeElement ??
    (typeof document !== "undefined" ? document.activeElement : null)
  )
}
