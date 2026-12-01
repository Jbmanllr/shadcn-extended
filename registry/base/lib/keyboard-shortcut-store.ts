"use client"

import { useEffect, useRef } from "react"

export type IgnoreEditablePolicy = "contenteditable" | "all" | "none"

export interface ShortcutSubscriptionOptions {
  /** Prevents browser default behavior before invoking the handler. Defaults to `true`. */
  readonly preventDefault?: boolean | undefined
  /** Controls which editable elements suppress shortcut dispatch. Defaults to `"contenteditable"`. */
  readonly ignoreEditable?: IgnoreEditablePolicy | undefined
}

export interface CommandShortcutOptions extends ShortcutSubscriptionOptions {
  /** Key combination such as `"mod+k"`, `"meta+shift+p"`, or `"ctrl+/"`. */
  readonly key: string
  /** Enables or disables the shortcut subscription. Defaults to `true`. */
  readonly enabled?: boolean | undefined
}

interface HandlerEntry {
  readonly id: symbol
  readonly handler: (event: KeyboardEvent) => void
  readonly preventDefault: boolean
  readonly ignoreEditable: IgnoreEditablePolicy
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

function noop(): void {}

function canUseWindowKeyDown(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.addEventListener === "function" &&
    typeof window.removeEventListener === "function"
  )
}

/**
 * Detects Apple platforms (`macOS`, `iOS`, `iPadOS`) for `"mod"` modifier
 * resolution (`Meta` on Apple platforms, `Ctrl` elsewhere).
 */
export function isApplePlatform(): boolean {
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

  const parts: string[] = []
  if (ctrl) parts.push("ctrl")
  if (meta) parts.push("meta")
  if (alt) parts.push("alt")
  if (shift) parts.push("shift")
  parts.push(key)
  return parts.join("+")
}

/**
 * Normalizes a DOM `KeyboardEvent` into the same canonical key format as
 * `normalizeShortcutKey`.
 */
export function normalizeKeyboardEvent(event: KeyboardEvent): string {
  if (typeof event.key !== "string" || event.key.length === 0) {
    return ""
  }
  const key = event.key.toLowerCase()
  const parts: string[] = []
  if (event.ctrlKey) parts.push("ctrl")
  if (event.metaKey) parts.push("meta")
  if (event.altKey) parts.push("alt")
  if (event.shiftKey) parts.push("shift")
  parts.push(key)
  return parts.join("+")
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

function shouldIgnoreEditableTarget(
  target: EventTarget | null,
  policy: IgnoreEditablePolicy,
): boolean {
  if (policy === "none" || target === null) {
    return false
  }
  if (isContentEditableTarget(target)) {
    return true
  }
  if (policy === "all" && isElementLike(target)) {
    const tag =
      typeof target.tagName === "string" ? target.tagName.toUpperCase() : ""
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
  }
  return false
}

function dispatchKeyDown(store: ClientShortcutStore, event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229 || event.defaultPrevented) {
    return
  }

  const normalized = normalizeKeyboardEvent(event)
  if (normalized.length === 0) {
    return
  }

  const entries = store.registry.get(normalized)
  if (entries === undefined || entries.length === 0) {
    return
  }

  // LIFO dispatch: the most recently subscribed eligible handler wins.
  const snapshot = [...entries]
  for (let i = snapshot.length - 1; i >= 0; i -= 1) {
    const entry = snapshot[i]
    if (entry === undefined || !entries.includes(entry)) {
      continue
    }
    if (shouldIgnoreEditableTarget(event.target, entry.ignoreEditable)) {
      continue
    }
    if (entry.preventDefault) {
      event.preventDefault()
    }
    entry.handler(event)
    break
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
  const entry: HandlerEntry = {
    id: Symbol("command-shortcut"),
    handler,
    preventDefault: options?.preventDefault ?? true,
    ignoreEditable: options?.ignoreEditable ?? "contenteditable",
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
  const handlerRef = useRef(onTrigger)

  useEffect(() => {
    handlerRef.current = onTrigger
  })

  const key =
    typeof shortcut === "string"
      ? shortcut
      : typeof shortcut === "object" && shortcut !== null
        ? shortcut.key
        : ""
  const enabled =
    shortcut !== false &&
    shortcut !== undefined &&
    (typeof shortcut === "object" ? (shortcut.enabled ?? true) : true) &&
    (options?.enabled ?? true)
  const preventDefault =
    (typeof shortcut === "object" ? shortcut.preventDefault : undefined) ??
    options?.preventDefault ??
    true
  const ignoreEditable =
    (typeof shortcut === "object" ? shortcut.ignoreEditable : undefined) ??
    options?.ignoreEditable ??
    "contenteditable"

  useEffect(() => {
    if (!enabled || key.trim().length === 0) {
      return undefined
    }
    return subscribeCommandShortcut(
      key,
      (event) => {
        handlerRef.current(event)
      },
      { preventDefault, ignoreEditable },
    )
  }, [enabled, key, preventDefault, ignoreEditable])
}
