"use client"

import { useCallback, useRef, useState, type RefObject } from "react"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"

export type OverlaySurfaceFinalFocusInteractionType =
  "mouse" | "touch" | "pen" | "keyboard" | ""

export type OverlaySurfaceFinalFocus =
  | boolean
  | RefObject<HTMLElement | null>
  | ((
      closeType: OverlaySurfaceFinalFocusInteractionType,
    ) => boolean | HTMLElement | null | void)
  | undefined

type DeferredReason = "composition" | "gesture" | "popup" | "embed"

export type OverlayTransferPendingKind =
  "close-missing" | "close-preview" | "swap"

interface UseOverlayTransferOptions {
  readonly open: boolean
  readonly pending: OverlayTransferPendingKind | null
  readonly getActiveTrigger: () => HTMLElement | null
  readonly getFinalFocusCandidates: () => readonly (
    HTMLElement | null | undefined
  )[]
  readonly onContentInteraction: () => void
}

const focusAttributes = ["data-adaptive-focus", "name", "id"]
const scrollAttribute = "data-adaptive-scroll"
const contentInteractionEvents = [
  "pointerdown",
  "keydown",
  "input",
  "click",
] as const

export function isConnectedOverlayHTMLElement(
  target: unknown,
): target is HTMLElement {
  if (target === null || target === undefined || typeof target !== "object") {
    return false
  }
  if (!("isConnected" in target) || target.isConnected !== true) {
    return false
  }
  const ownerView =
    "ownerDocument" in target &&
    target.ownerDocument !== null &&
    typeof target.ownerDocument === "object"
      ? (target.ownerDocument as Document).defaultView
      : null
  if (
    ownerView?.HTMLElement !== undefined &&
    target instanceof ownerView.HTMLElement
  ) {
    return true
  }
  if (typeof HTMLElement !== "undefined") {
    return target instanceof HTMLElement
  }
  return "focus" in target && typeof target.focus === "function"
}

function resolveOverlayFinalFocusTarget(
  userFinalFocus: OverlaySurfaceFinalFocus,
  fallbackElement: HTMLElement | null,
  interactionType: OverlaySurfaceFinalFocusInteractionType,
): HTMLElement | boolean {
  const connectedFallback = isConnectedOverlayHTMLElement(fallbackElement)
    ? fallbackElement
    : null
  if (userFinalFocus === false) {
    return false
  }
  if (userFinalFocus === true || userFinalFocus === undefined) {
    return connectedFallback ?? true
  }
  if (typeof userFinalFocus === "function") {
    const result = userFinalFocus(interactionType)
    if (result === false || result === undefined) {
      return false
    }
    if (result === true || result === null) {
      return connectedFallback ?? true
    }
    return isConnectedOverlayHTMLElement(result) ? result : false
  }
  return isConnectedOverlayHTMLElement(userFinalFocus.current)
    ? userFinalFocus.current
    : false
}

function textControl(
  node: HTMLElement,
): node is HTMLInputElement | HTMLTextAreaElement {
  return node.localName === "input" || node.localName === "textarea"
}

function isEditableTrigger(node: HTMLElement): boolean {
  return textControl(node) || node.isContentEditable
}

function captureSelection(node: HTMLElement) {
  if (
    !textControl(node) ||
    node.selectionStart === null ||
    node.selectionEnd === null
  )
    return null
  return [
    node.selectionStart,
    node.selectionEnd,
    node.selectionDirection ?? undefined,
  ] as const
}

function captureControl(node: HTMLElement) {
  for (const attribute of focusAttributes) {
    const key = node.getAttribute(attribute)
    if (key) {
      return {
        attribute,
        key,
        selection: captureSelection(node),
      }
    }
  }
  return null
}

function regions(content: HTMLElement) {
  return content.querySelectorAll<HTMLElement>(`[${scrollAttribute}]`)
}

function captureOverlayFocus(
  content: HTMLElement | null,
  previous: Element | null,
  trigger: HTMLElement | null,
) {
  if (!content) return null
  // A resize control outside a preview frame can take document focus
  // immediately before the media query changes.
  const doc = content.ownerDocument
  const active =
    !doc.hasFocus() && doc.activeElement === doc.body
      ? previous
      : doc.activeElement
  const control =
    isConnectedOverlayHTMLElement(active) &&
    (content.contains(active) ||
      (active === trigger && isEditableTrigger(active)))
      ? captureControl(active)
      : null
  const scroll = new Map<string, { top: number; left: number }>()
  for (const region of regions(content)) {
    const key = region.getAttribute(scrollAttribute)
    if (key === null) continue
    scroll.set(key, {
      top: region.scrollTop,
      left: region.scrollLeft,
    })
  }
  return { control, scroll }
}

function canReceiveFocus(node: unknown): node is HTMLElement {
  return (
    isConnectedOverlayHTMLElement(node) &&
    !node.matches?.(':disabled, [aria-disabled="true"]') &&
    !node.closest?.('[hidden], [inert], [aria-hidden="true"]') &&
    node.checkVisibility?.({ visibilityProperty: true }) !== false
  )
}

function focusControl(
  target: HTMLElement | null,
  selection: ReturnType<typeof captureSelection>,
) {
  if (!target || !canReceiveFocus(target)) return
  target.focus({ preventScroll: true })
  target.scrollIntoView({
    block: "nearest",
    inline: "nearest",
    behavior: "instant",
  })
  if (selection && textControl(target) && target.selectionStart !== null) {
    target.setSelectionRange(...selection)
  }
}

function escapeAttributeValue(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value)
  }
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')
}

function restoreOverlayFocus(
  content: HTMLElement,
  snapshot: NonNullable<ReturnType<typeof captureOverlayFocus>>,
  trigger: HTMLElement | null,
) {
  const { control, scroll } = snapshot
  for (const region of regions(content)) {
    const key = region.getAttribute(scrollAttribute)
    if (key === null) continue
    const offset = scroll.get(key)
    if (!offset) continue
    // Native scroll bounds clamp the saved offsets to the new region.
    region.scrollTop = offset.top
    region.scrollLeft = offset.left
  }
  if (!control) return undefined
  const { attribute, key, selection } = control
  const selector = `[${attribute}="${escapeAttributeValue(key)}"]`
  const findTarget = () =>
    content.querySelector<HTMLElement>(selector) ??
    (trigger?.matches(selector) && isEditableTrigger(trigger) ? trigger : null)
  const target = findTarget()
  if (target) {
    focusControl(target, selection)
    return undefined
  }
  // Collection items can mount in a layout update after the host ref attaches.
  // Let the host schedule its initial focus, then restore before paint unless
  // the user has already moved focus or closed the surface.
  const doc = content.ownerDocument
  const view = doc.defaultView
  const active = doc.activeElement
  if (typeof view?.requestAnimationFrame !== "function") return undefined
  const frameId = view.requestAnimationFrame(() => {
    if (content.isConnected && doc.activeElement === active)
      focusControl(findTarget(), selection)
  })
  return () => {
    view.cancelAnimationFrame(frameId)
  }
}

interface GuardDocumentPointerState {
  readonly pointers: Map<number, boolean>
  listening: boolean
  readonly release: (event: PointerEvent) => void
}

function createGuard(setDeferred: (reason: DeferredReason | "ready") => void) {
  let current: HTMLElement | null = null
  let popup: Element | null = null
  let popupTrigger: Element | null = null
  let retry: (() => void) | null = null
  let attachmentCount = 0
  let detachCleanupScheduled = false
  const composingNodes = new Set<HTMLElement>()
  const pointersByDoc = new Map<Document, GuardDocumentPointerState>()

  function startDocListening(
    doc: Document,
    state: GuardDocumentPointerState,
  ): void {
    if (state.listening) return
    state.listening = true
    doc.addEventListener("pointerup", state.release, true)
    doc.addEventListener("pointercancel", state.release, true)
  }

  function stopDocListening(
    doc: Document,
    state: GuardDocumentPointerState,
  ): void {
    if (!state.listening) return
    state.listening = false
    doc.removeEventListener("pointerup", state.release, true)
    doc.removeEventListener("pointercancel", state.release, true)
  }

  function getDocPointerState(doc: Document): GuardDocumentPointerState {
    const existing = pointersByDoc.get(doc)
    if (existing) return existing
    const pointers = new Map<number, boolean>()
    const state: GuardDocumentPointerState = {
      pointers,
      listening: false,
      release(event: PointerEvent) {
        if (pointers.delete(event.pointerId)) retry?.()
        if (pointers.size === 0) {
          stopDocListening(doc, state)
          pointersByDoc.delete(doc)
        }
      },
    }
    pointersByDoc.set(doc, state)
    return state
  }

  function hasActivePointers(): boolean {
    for (const state of pointersByDoc.values()) {
      if (state.pointers.size > 0) return true
    }
    return false
  }

  function check(): DeferredReason | null {
    if (composingNodes.size > 0) return "composition"
    if (hasActivePointers()) return "gesture"
    if (current?.querySelector("iframe, object, embed, [data-adaptive-defer]"))
      return "embed"
    // Inline autocomplete controls expose aria-expanded for their permanent
    // listbox. A separate popup still needs to finish before the host moves.
    const trigger = current?.querySelector(
      ':is([aria-haspopup], [role="combobox"])[aria-expanded="true"]:not([data-adaptive-inline])',
    )
    if (trigger) {
      popupTrigger = trigger
      const id = trigger.getAttribute("aria-controls")
      popup = id ? trigger.ownerDocument.getElementById(id) : null
      return "popup"
    }
    // aria-expanded changes at the start of exit. Let the child return
    // focus to its trigger before the parent's focus snapshot is taken.
    if (popup?.contains(popup.ownerDocument.activeElement)) return "popup"
    if (
      popupTrigger &&
      popupTrigger.ownerDocument.activeElement ===
        popupTrigger.ownerDocument.body &&
      canReceiveFocus(popupTrigger)
    ) {
      // WebKit can leave focus on body after the child has been removed.
      popupTrigger.focus({ preventScroll: true })
    }
    popupTrigger = null
    popup = null
    if (current?.querySelector("dialog[open], [popover]:is(:popover-open)"))
      return "popup"
    return null
  }

  function clearPointers(): boolean {
    const hadPointers = hasActivePointers()
    for (const [doc, state] of pointersByDoc) {
      stopDocListening(doc, state)
      state.pointers.clear()
    }
    pointersByDoc.clear()
    return hadPointers
  }

  function clearContentPointers(): void {
    for (const [doc, state] of pointersByDoc) {
      for (const [pointerId, fromTrigger] of state.pointers) {
        if (!fromTrigger) {
          state.pointers.delete(pointerId)
        }
      }
      if (state.pointers.size === 0) {
        stopDocListening(doc, state)
        pointersByDoc.delete(doc)
      }
    }
  }

  function resetSession() {
    if (current) composingNodes.delete(current)
    popup = null
    popupTrigger = null
    clearContentPointers()
  }

  function reset() {
    composingNodes.clear()
    popup = null
    popupTrigger = null
    clearPointers()
  }

  // The merged ref returned by getContentProps can reattach to the same
  // element during editing. Only a new host or a real close ends the gesture.
  function attach(node: HTMLElement, trigger = false) {
    if (!trigger) current = node
    attachmentCount += 1
    let detached = false
    const doc = node.ownerDocument
    const start = () => {
      composingNodes.add(node)
    }
    const finish = () => {
      if (composingNodes.delete(node)) retry?.()
    }
    function press(event: PointerEvent) {
      const state = getDocPointerState(doc)
      state.pointers.set(
        event.pointerId,
        trigger || state.pointers.get(event.pointerId) === true,
      )
      startDocListening(doc, state)
    }
    node.addEventListener("compositionstart", start, true)
    node.addEventListener("compositionend", finish, true)
    node.addEventListener("pointerdown", press, true)
    return () => {
      if (detached) return
      detached = true
      node.removeEventListener("compositionstart", start, true)
      node.removeEventListener("compositionend", finish, true)
      node.removeEventListener("pointerdown", press, true)
      if (composingNodes.delete(node)) retry?.()
      attachmentCount = Math.max(0, attachmentCount - 1)
      if (attachmentCount === 0 && !detachCleanupScheduled) {
        detachCleanupScheduled = true
        queueMicrotask(() => {
          detachCleanupScheduled = false
          if (attachmentCount === 0 && clearPointers()) {
            retry?.()
          }
        })
      }
      if (current === node) current = null
    }
  }

  function evaluate() {
    setDeferred(check() ?? "ready")
  }

  function observe() {
    if (!current) return
    const view = current.ownerDocument.defaultView
    if (!view) return
    // Allow the last input, click or child return-focus to settle before
    // sampling the current request. Never retain a particular destination.
    let frame = 0
    retry = () => {
      if (frame) return
      frame = view.requestAnimationFrame(() => {
        frame = 0
        evaluate()
      })
    }
    const doc = current.ownerDocument
    const handleChange = retry
    doc.addEventListener("focusin", handleChange, true)
    doc.addEventListener("focusout", handleChange, true)
    doc.addEventListener("toggle", handleChange, true)
    const observer = new MutationObserver(handleChange)
    observer.observe(current, {
      subtree: true,
      childList: true,
      attributeFilter: ["aria-expanded", "data-adaptive-defer", "open"],
    })
    return () => {
      observer.disconnect()
      doc.removeEventListener("focusin", handleChange, true)
      doc.removeEventListener("focusout", handleChange, true)
      doc.removeEventListener("toggle", handleChange, true)
      view.cancelAnimationFrame(frame)
      retry = null
    }
  }
  return { attach, evaluate, resetSession, reset, observe }
}

/**
 * Coordinates Surface Swap deferral safety (`composition`, `gesture`, `embed`,
 * `popup`), active-control/scroll focus transfer across hosts, editable trigger
 * tracking, and `finalFocus` fallback resolution.
 */
export function useOverlayTransfer({
  open,
  pending,
  getActiveTrigger,
  getFinalFocusCandidates,
  onContentInteraction,
}: UseOverlayTransferOptions) {
  const [transferState, setTransferState] = useState<{
    readonly kind: OverlayTransferPendingKind | null
    readonly status: DeferredReason | "ready" | null
  }>({ kind: null, status: null })
  const [guard] = useState(() =>
    createGuard((nextStatus) => {
      setTransferState((prev) =>
        prev.kind === null || prev.status === nextStatus
          ? prev
          : { kind: prev.kind, status: nextStatus },
      )
    }),
  )
  const contentRef = useRef<HTMLElement | null>(null)
  const lastFocused = useRef<Element | null>(null)
  const focusSnapshot = useRef<ReturnType<typeof captureOverlayFocus>>(null)

  const activeKind = open ? pending : null
  const status =
    activeKind !== null && transferState.kind === activeKind
      ? transferState.status
      : null
  if (transferState.kind !== activeKind || transferState.status !== status) {
    setTransferState({ kind: activeKind, status })
  }

  useIsomorphicLayoutEffect(() => () => guard.reset(), [guard])

  // Expose withdrawal to client compositions only after safety checks.
  // A deferred session must never temporarily move a live form.
  useIsomorphicLayoutEffect(() => {
    if (!open) {
      guard.resetSession()
      focusSnapshot.current = null
      lastFocused.current = null
    }
    if (activeKind === null || status === "ready") return
    if (!status) guard.evaluate()
    else return guard.observe()
  }, [activeKind, status, guard, open])

  const captureFocus = useCallback(() => {
    focusSnapshot.current = captureOverlayFocus(
      contentRef.current,
      lastFocused.current,
      getActiveTrigger(),
    )
  }, [getActiveTrigger])

  const watchEditableTrigger = useCallback(
    (node: HTMLElement | null) => {
      if (!node || !isEditableTrigger(node)) return
      const stop = guard.attach(node, true)
      const rememberFocus = () => {
        lastFocused.current = node
      }
      node.addEventListener("focus", rememberFocus)
      return () => {
        stop()
        node.removeEventListener("focus", rememberFocus)
      }
    },
    [guard],
  )

  const attachContentRef = useCallback(
    (node: HTMLElement | null) => {
      contentRef.current = node
      const stop = node && guard.attach(node)
      const rememberFocus = () => {
        lastFocused.current = node?.ownerDocument.activeElement ?? null
      }
      node?.addEventListener("focusin", rememberFocus)
      let cancelRestore: (() => void) | undefined
      if (node && focusSnapshot.current) {
        cancelRestore = restoreOverlayFocus(
          node,
          focusSnapshot.current,
          getActiveTrigger(),
        )
        focusSnapshot.current = null
      }
      for (const event of contentInteractionEvents) {
        node?.addEventListener(event, onContentInteraction, true)
      }
      return () => {
        cancelRestore?.()
        stop?.()
        node?.removeEventListener("focusin", rememberFocus)
        for (const event of contentInteractionEvents) {
          node?.removeEventListener(event, onContentInteraction, true)
        }
        if (contentRef.current === node) {
          contentRef.current = null
        }
      }
    },
    [getActiveTrigger, guard, onContentInteraction],
  )

  const resolveFinalFocus = useCallback(
    (
      userFinalFocus: OverlaySurfaceFinalFocus,
      interactionType: OverlaySurfaceFinalFocusInteractionType,
    ) => {
      const fallback = getFinalFocusCandidates().find(canReceiveFocus) ?? null
      return resolveOverlayFinalFocusTarget(
        userFinalFocus,
        fallback,
        interactionType,
      )
    },
    [getFinalFocusCandidates],
  )

  const resolveDefaultFinalFocus = useCallback(
    (interactionType: OverlaySurfaceFinalFocusInteractionType) =>
      resolveFinalFocus(undefined, interactionType),
    [resolveFinalFocus],
  )

  return {
    contentRef,
    ready: activeKind === null || status === "ready",
    deferred: status === "ready" ? null : status,
    captureFocus,
    watchEditableTrigger,
    attachContentRef,
    resolveFinalFocus,
    resolveDefaultFinalFocus,
  }
}
