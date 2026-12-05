"use client"

import { useEffect, useEffectEvent } from "react"

export type IgnoreEditablePolicy = "contenteditable" | "all" | "none"

export interface ShortcutSubscriptionOptions {
  /** Prevents browser default behavior before invoking the handler. Defaults to `true`. */
  readonly preventDefault?: boolean | undefined
  /**
   * Controls which editable elements suppress shortcut dispatch.
   * Defaults to `"contenteditable"` for modified shortcuts (`ctrl`/`meta`/`alt`)
   * and `"all"` for non-modifier shortcuts (e.g. `"/"`, `"shift+/"`, `"?"`).
   */
  readonly ignoreEditable?: IgnoreEditablePolicy | undefined
  /** Whether repeated `keydown` events while holding the key trigger the handler. Defaults to `false`. */
  readonly allowRepeat?: boolean | undefined
}

export interface CommandShortcutOptions extends ShortcutSubscriptionOptions {
  /** Key combination such as `"mod+k"`, `"meta+shift+p"`, or `"ctrl+/"`. */
  readonly key: string
  /** Enables or disables the shortcut subscription. Defaults to `true`. */
  readonly enabled?: boolean | undefined
}

interface HandlerEntry {
  readonly handler: (event: KeyboardEvent) => void
  readonly preventDefault: boolean
  readonly ignoreEditable: IgnoreEditablePolicy
  readonly allowRepeat: boolean
}

interface ClientShortcutStore {
  readonly registry: Map<string, HandlerEntry[]>
  totalSubscribers: number
  handleKeyDown: ((event: KeyboardEvent) => void) | null
}

let clientStore: ClientShortcutStore | null = null

const APPLE_PLATFORM_RE = /mac|iphone|ipad|ipod/i

const KEY_ALIASES: Readonly<Record<string, string>> = {
  esc: "escape",
  space: " ",
  spacebar: " ",
  plus: "+",
}

const CODE_TO_PUNCTUATION_KEY: Readonly<Record<string, string>> = {
  Slash: "/",
  Backslash: "\\",
  BracketLeft: "[",
  BracketRight: "]",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
  Space: " ",
}

const PRINTABLE_ASCII_RE = /^[\x20-\x7E]$/

function codeToBaseKey(code: string | undefined): string | null {
  if (typeof code !== "string" || code.length === 0) {
    return null
  }
  if (code.startsWith("Key") && code.length === 4) {
    return code.slice(3).toLowerCase()
  }
  if (code.startsWith("Digit") && code.length === 6) {
    return code.slice(5)
  }
  return CODE_TO_PUNCTUATION_KEY[code] ?? null
}

function hasCommandModifier(normalizedShortcut: string): boolean {
  return (
    normalizedShortcut.startsWith("ctrl+") ||
    normalizedShortcut.startsWith("meta+") ||
    normalizedShortcut.startsWith("alt+") ||
    normalizedShortcut.includes("+meta+") ||
    normalizedShortcut.includes("+alt+")
  )
}

function formatNormalizedShortcut(
  ctrl: boolean,
  meta: boolean,
  alt: boolean,
  shift: boolean,
  key: string,
): string {
  const parts: string[] = []
  if (ctrl) parts.push("ctrl")
  if (meta) parts.push("meta")
  if (alt) parts.push("alt")
  if (shift) parts.push("shift")
  parts.push(key)
  return parts.join("+")
}

function noop(): void {}

function canUseWindowKeyDown(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.addEventListener === "function" &&
    typeof window.removeEventListener === "function"
  )
}

function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") {
    return false
  }
  if (
    "userAgentData" in navigator &&
    typeof navigator.userAgentData === "object" &&
    navigator.userAgentData !== null &&
    "platform" in navigator.userAgentData &&
    typeof navigator.userAgentData.platform === "string" &&
    navigator.userAgentData.platform.length > 0
  ) {
    return APPLE_PLATFORM_RE.test(navigator.userAgentData.platform)
  }
  if (typeof navigator.platform === "string" && navigator.platform.length > 0) {
    return APPLE_PLATFORM_RE.test(navigator.platform)
  }
  if (typeof navigator.userAgent === "string") {
    return APPLE_PLATFORM_RE.test(navigator.userAgent)
  }
  return false
}

/**
 * Normalizes a human-authored shortcut string (e.g. `"mod+k"`, `"Shift+Mod+K"`)
 * into canonical modifier order (`ctrl+meta+alt+shift+<key>`).
 */
export function normalizeShortcutKey(
  shortcut: string,
  applePlatform: boolean = isApplePlatform(),
): string {
  const trimmed = shortcut.trim()
  if (trimmed.length === 0) {
    return ""
  }

  let ctrl = false
  let meta = false
  let alt = false
  let shift = false
  let key = ""

  for (const rawPart of trimmed.split("+")) {
    const token = rawPart.trim().toLowerCase()
    if (token.length === 0) {
      continue
    }
    if (token === "mod") {
      if (applePlatform) {
        meta = true
      } else {
        ctrl = true
      }
    } else if (token === "ctrl" || token === "control") {
      ctrl = true
    } else if (token === "meta" || token === "cmd" || token === "command") {
      meta = true
    } else if (token === "alt" || token === "opt" || token === "option") {
      alt = true
    } else if (token === "shift") {
      shift = true
    } else {
      key = KEY_ALIASES[token] ?? token
    }
  }

  if (key.length === 0) {
    return ""
  }

  return formatNormalizedShortcut(ctrl, meta, alt, shift, key)
}

/**
 * Normalizes a DOM `KeyboardEvent` into the same canonical key format as
 * `normalizeShortcutKey`, resolving modified non-ASCII / `"Dead"` keys (e.g.
 * macOS Option/Alt accents and Russian/Greek/Arabic keyboard layouts under
 * `altKey || metaKey || ctrlKey`) and shifted punctuation keys via `event.code`
 * when available.
 */
export function normalizeKeyboardEvent(event: KeyboardEvent): string {
  if (typeof event.key !== "string" || event.key.length === 0) {
    return ""
  }
  const lowerKey = event.key.toLowerCase()
  const baseKey = codeToBaseKey(event.code)

  let resolvedKey = lowerKey
  if (
    (event.altKey || event.metaKey || event.ctrlKey) &&
    baseKey !== null &&
    (lowerKey === "dead" ||
      (event.key.length === 1 && !PRINTABLE_ASCII_RE.test(event.key)))
  ) {
    // Modified non-ASCII / Dead keys (e.g. macOS Option+P -> "π", Option+E -> "Dead",
    // or Cmd/Ctrl+K on Russian/Greek/Arabic layouts) recover the physical key from `event.code`
    // while keeping Latin layout keys (ASCII) resolved by `event.key`.
    resolvedKey = baseKey
  } else if (
    event.shiftKey &&
    baseKey !== null &&
    lowerKey !== baseKey &&
    !/^[a-z]$/.test(baseKey)
  ) {
    // Shifted punctuation (e.g. Shift+/ -> key "?", code "Slash") normalizes to
    // the base key ("shift+/") so `"shift+/"` and `"mod+shift+/"` match cleanly.
    resolvedKey = baseKey
  }

  return formatNormalizedShortcut(
    event.ctrlKey,
    event.metaKey,
    event.altKey,
    event.shiftKey,
    resolvedKey,
  )
}

function getKeyboardEventCandidates(event: KeyboardEvent): readonly string[] {
  const primary = normalizeKeyboardEvent(event)
  if (primary.length === 0) {
    return []
  }

  const candidates = [primary]
  const lowerKey = event.key.toLowerCase()
  const rawNormalized = formatNormalizedShortcut(
    event.ctrlKey,
    event.metaKey,
    event.altKey,
    event.shiftKey,
    lowerKey,
  )
  if (rawNormalized !== primary) {
    candidates.push(rawNormalized)
  }

  // Allow shortcuts registered by their shifted character directly (e.g. `"?"` or
  // `"mod+?"`) when Shift produced a non-alphanumeric symbol character.
  if (
    event.shiftKey &&
    event.key.length === 1 &&
    !/^[a-z0-9]$/.test(lowerKey)
  ) {
    const unshiftedSymbol = formatNormalizedShortcut(
      event.ctrlKey,
      event.metaKey,
      event.altKey,
      false,
      lowerKey,
    )
    if (!candidates.includes(unshiftedSymbol)) {
      candidates.push(unshiftedSymbol)
    }
  }

  return candidates
}

interface ElementLike {
  readonly tagName?: unknown
  readonly isContentEditable?: unknown
  readonly parentElement?: unknown
  readonly getAttribute?: unknown
}

function isElementLike(value: unknown): value is ElementLike {
  return typeof value === "object" && value !== null
}

function getContentEditableAttribute(el: ElementLike): string | null {
  if (typeof el.getAttribute === "function") {
    const attr: unknown = el.getAttribute("contenteditable")
    return typeof attr === "string" ? attr.toLowerCase() : null
  }
  return null
}

function isContentEditableTarget(target: EventTarget | null): boolean {
  let current: unknown = target
  while (isElementLike(current)) {
    if (current.isContentEditable === true) {
      return true
    }
    const attr = getContentEditableAttribute(current)
    if (attr === "false") {
      return false
    }
    if (attr === "" || attr === "true" || attr === "plaintext-only") {
      return true
    }
    if (current.isContentEditable === false) {
      return false
    }
    current = current.parentElement
  }
  return false
}

const EDITABLE_ARIA_ROLES = new Set(["textbox", "combobox", "searchbox"])

function isNativeOrAriaEditableElement(el: ElementLike): boolean {
  const tag = typeof el.tagName === "string" ? el.tagName.toUpperCase() : ""
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true
  }
  if (typeof el.getAttribute === "function") {
    const role: unknown = el.getAttribute("role")
    if (
      typeof role === "string" &&
      EDITABLE_ARIA_ROLES.has(role.toLowerCase())
    ) {
      return true
    }
  }
  return false
}

/**
 * Returns whether `target` (or an ancestor) is an editable element under
 * `policy`:
 * - `"none"`: always `false`.
 * - `"contenteditable"`: `true` inside an active `contenteditable` host.
 * - `"all"` (default): `true` for `contenteditable`, native `<input>` /
 *   `<textarea>` / `<select>`, and ARIA `textbox` / `combobox` / `searchbox`
 *   widgets (or descendants inside them).
 */
export function isEditableEventTarget(
  target: EventTarget | null,
  policy: IgnoreEditablePolicy = "all",
): boolean {
  if (policy === "none" || target === null) {
    return false
  }
  if (isContentEditableTarget(target)) {
    return true
  }
  if (policy === "all") {
    let current: unknown = target
    while (isElementLike(current)) {
      if (isNativeOrAriaEditableElement(current)) {
        return true
      }
      current = current.parentElement
    }
  }
  return false
}

function isEditableKeyboardEvent(
  event: Pick<KeyboardEvent, "target"> & {
    readonly composedPath?: (() => EventTarget[]) | undefined
  },
  policy: IgnoreEditablePolicy = "all",
): boolean {
  if (policy === "none") {
    return false
  }
  const path =
    typeof event.composedPath === "function" ? event.composedPath() : undefined
  if (Array.isArray(path) && path.length > 0) {
    let contentEditableBlocked = false
    for (const node of path) {
      if (!isElementLike(node) || typeof node.tagName !== "string") {
        continue
      }
      if (!contentEditableBlocked) {
        if (node.isContentEditable === true) {
          return true
        }
        const attr = getContentEditableAttribute(node)
        if (attr === "false") {
          contentEditableBlocked = true
        } else if (
          attr === "" ||
          attr === "true" ||
          attr === "plaintext-only"
        ) {
          return true
        } else if (node.isContentEditable === false) {
          contentEditableBlocked = true
        }
      }
      if (policy === "all" && isNativeOrAriaEditableElement(node)) {
        return true
      }
    }
    return false
  }
  return isEditableEventTarget(event.target, policy)
}

function dispatchKeyDown(store: ClientShortcutStore, event: KeyboardEvent) {
  // WebKit/Safari reports IME composition via keyCode 229 even when isComposing is false.
  if (event.isComposing || event.keyCode === 229 || event.defaultPrevented) {
    return
  }

  const candidates = getKeyboardEventCandidates(event)
  if (candidates.length === 0) {
    return
  }

  for (const normalized of candidates) {
    const entries = store.registry.get(normalized)
    if (entries === undefined || entries.length === 0) {
      continue
    }

    const snapshot = [...entries]
    for (let i = snapshot.length - 1; i >= 0; i -= 1) {
      const entry = snapshot[i]
      if (entry === undefined || !entries.includes(entry)) {
        continue
      }
      if (event.repeat && !entry.allowRepeat) {
        continue
      }
      if (isEditableKeyboardEvent(event, entry.ignoreEditable)) {
        continue
      }
      if (entry.preventDefault) {
        event.preventDefault()
        entry.handler(event)
        return
      }
      entry.handler(event)
      if (normalized !== "escape" || event.defaultPrevented) {
        return
      }
    }
  }
}

/**
 * Subscribes a handler to a global keyboard shortcut via a client-only
 * deduplicated `window` `keydown` listener (at most 1 listener across N
 * subscribers, torn down cleanly at 0, LIFO dispatch, zero server-side state).
 */
export function subscribeCommandShortcut(
  shortcut: string,
  handler: (event: KeyboardEvent) => void,
  options?: ShortcutSubscriptionOptions,
): () => void {
  if (!canUseWindowKeyDown()) {
    return noop
  }

  const normalizedKey = normalizeShortcutKey(shortcut, isApplePlatform())
  if (normalizedKey.length === 0) {
    return noop
  }

  if (clientStore === null) {
    clientStore = {
      registry: new Map(),
      totalSubscribers: 0,
      handleKeyDown: null,
    }
  }

  const activeStore = clientStore
  const defaultIgnoreEditable: IgnoreEditablePolicy = hasCommandModifier(
    normalizedKey,
  )
    ? "contenteditable"
    : "all"
  const entry: HandlerEntry = {
    handler,
    preventDefault: options?.preventDefault ?? true,
    ignoreEditable: options?.ignoreEditable ?? defaultIgnoreEditable,
    allowRepeat: options?.allowRepeat ?? false,
  }

  let list = activeStore.registry.get(normalizedKey)
  if (list === undefined) {
    list = []
    activeStore.registry.set(normalizedKey, list)
  }
  list.push(entry)
  activeStore.totalSubscribers += 1

  if (activeStore.handleKeyDown === null) {
    const handleKeyDown = (event: KeyboardEvent) => {
      dispatchKeyDown(activeStore, event)
    }
    activeStore.handleKeyDown = handleKeyDown
    window.addEventListener("keydown", handleKeyDown)
  }

  let unsubscribed = false
  return () => {
    if (unsubscribed) {
      return
    }
    unsubscribed = true

    const currentList = activeStore.registry.get(normalizedKey)
    if (currentList !== undefined) {
      const idx = currentList.indexOf(entry)
      if (idx !== -1) {
        currentList.splice(idx, 1)
      }
      if (currentList.length === 0) {
        activeStore.registry.delete(normalizedKey)
      }
    }

    activeStore.totalSubscribers -= 1
    if (
      activeStore.totalSubscribers <= 0 &&
      activeStore.handleKeyDown !== null
    ) {
      window.removeEventListener("keydown", activeStore.handleKeyDown)
      activeStore.handleKeyDown = null
      if (clientStore === activeStore) {
        clientStore = null
      }
    }
  }
}

/**
 * React hook subscribing to a global command shortcut (`"mod+k"`, options
 * object, or `false`/`undefined` to disable) via the deduplicated LIFO store.
 */
export function useCommandShortcut(
  shortcut: string | CommandShortcutOptions | false | undefined,
  onTrigger: (event: KeyboardEvent) => void,
  options?: Omit<CommandShortcutOptions, "key">,
): void {
  const handleTrigger = useEffectEvent(onTrigger)

  const shortcutObj = typeof shortcut === "object" ? shortcut : undefined
  const key = typeof shortcut === "string" ? shortcut : (shortcutObj?.key ?? "")
  const enabled =
    shortcut !== false &&
    shortcut !== undefined &&
    (shortcutObj?.enabled ?? true) &&
    (options?.enabled ?? true)
  const preventDefault =
    shortcutObj?.preventDefault ?? options?.preventDefault ?? true
  const ignoreEditable = shortcutObj?.ignoreEditable ?? options?.ignoreEditable
  const allowRepeat = shortcutObj?.allowRepeat ?? options?.allowRepeat ?? false

  useEffect(() => {
    if (!enabled || key.trim().length === 0) {
      return undefined
    }
    return subscribeCommandShortcut(
      key,
      (event) => {
        handleTrigger(event)
      },
      { preventDefault, ignoreEditable, allowRepeat },
    )
  }, [allowRepeat, enabled, ignoreEditable, key, preventDefault])
}
