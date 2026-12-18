"use client"

import {
  useCallback,
  useEffect,
  useRef,
  type RefCallback,
  type RefObject,
} from "react"

import {
  createCancelableChangeDetails,
  type ChangeEventControls,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"

const DOCUMENT_POSITION_FOLLOWING = 4
const TOUCH_DISMISS_SLOP_PX = 10
const TOUCH_DISMISS_SLOP_SQ = TOUCH_DISMISS_SLOP_PX * TOUCH_DISMISS_SLOP_PX
const BASE_UI_PORTAL_ATTR = "data-base-ui-portal"
const BASE_UI_PORTAL_SELECTOR = `[${BASE_UI_PORTAL_ATTR}]`
const OPEN_OVERLAY_SELECTOR = "[data-open]:not([hidden])"

function isNodeInDocumentRealm(
  target: unknown,
  doc: Document | null,
): target is Node {
  if (target === null || target === undefined || typeof target !== "object") {
    return false
  }
  const realmNode = doc?.defaultView?.Node
  if (realmNode !== undefined && target instanceof realmNode) {
    return true
  }
  if (
    "ownerDocument" in target &&
    target.ownerDocument !== null &&
    typeof target.ownerDocument === "object"
  ) {
    const targetRealmNode = (target.ownerDocument as Document).defaultView?.Node
    if (targetRealmNode !== undefined && target instanceof targetRealmNode) {
      return true
    }
  }
  return typeof Node !== "undefined" && target instanceof Node
}

function isElementInDocumentRealm(
  target: Node,
  doc: Document | null,
): target is Element {
  const realmElement = doc?.defaultView?.Element
  if (realmElement !== undefined && target instanceof realmElement) {
    return true
  }
  const targetRealmElement = target.ownerDocument?.defaultView?.Element
  if (
    targetRealmElement !== undefined &&
    target instanceof targetRealmElement
  ) {
    return true
  }
  return typeof Element !== "undefined" && target instanceof Element
}

export interface OverlayOutsideDismissChangeDetails extends ChangeEventControls {
  readonly reason: "outside-press"
  readonly event: PointerEvent
  readonly preventUnmountOnClose: () => void
  readonly trigger: Element | undefined
}

export interface OverlayOutsideDismissTriggerHandle {
  readonly getTriggerIds: () => readonly string[]
  readonly getTrigger: (
    triggerId: string,
  ) => { readonly element: HTMLElement | null } | undefined
}

export interface UseOverlayOutsideDismissOptions {
  readonly open: boolean
  /**
   * Optional modal mode pass-through. When provided, outside-press guarding
   * attaches only while `modal === "trap-focus"`. When omitted, defaults to
   * active whenever `open` and `enabled` are true.
   */
  readonly modal?: boolean | "trap-focus" | undefined
  /** Explicitly toggle registration (defaults to `true`). */
  readonly enabled?: boolean | undefined
  /**
   * Optional ref to the popup element. Prefer attaching the returned callback
   * ref for portaled or iframe-mounted popups so late mount and cross-document
   * migration happen without an extra parent render.
   */
  readonly popupRef?: RefObject<HTMLElement | null> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onDismiss?:
    ((details: OverlayOutsideDismissChangeDetails) => void) | undefined
  readonly onOpenChange?:
    | ((open: boolean, details: OverlayOutsideDismissChangeDetails) => void)
    | undefined
  readonly getTriggerElement?: (() => HTMLElement | null) | undefined
  readonly handle?: OverlayOutsideDismissTriggerHandle | undefined
}

type OverlayOutsideDismissRegistration = Pick<
  UseOverlayOutsideDismissOptions,
  | "disablePointerDismissal"
  | "onDismiss"
  | "onOpenChange"
  | "getTriggerElement"
  | "handle"
> & {
  readonly popupRef: RefObject<HTMLElement | null>
}

interface OverlayOutsideDismissSubscription {
  readonly update: (next: OverlayOutsideDismissRegistration) => void
  readonly unregister: () => void
}

interface OutsideDismissStackEntry {
  readonly order: number
  popupRef: RefObject<HTMLElement | null>
  disablePointerDismissal: boolean
  onDismiss: ((details: OverlayOutsideDismissChangeDetails) => void) | undefined
  onOpenChange:
    | ((open: boolean, details: OverlayOutsideDismissChangeDetails) => void)
    | undefined
  getTriggerElement: (() => HTMLElement | null) | undefined
  handle: OverlayOutsideDismissTriggerHandle | undefined
}

interface PendingOutsidePointer {
  readonly pointerId: number
  readonly startX: number
  readonly startY: number
  readonly entry: OutsideDismissStackEntry
}

interface DocumentOutsideDismissStack {
  readonly doc: Document
  readonly entries: OutsideDismissStackEntry[]
  nextOrder: number
  pendingPointer: PendingOutsidePointer | null
  listenersAttached: boolean
  readonly onPointerDown: (event: PointerEvent) => void
  readonly onPointerMove: (event: PointerEvent) => void
  readonly onPointerUp: (event: PointerEvent) => void
  readonly onPointerCancel: (event: PointerEvent) => void
}

const outsideDismissStacksByDocument = /* @__PURE__ */ new WeakMap<
  Document,
  DocumentOutsideDismissStack
>()

function someConnectedTrigger(
  entry: OutsideDismissStackEntry,
  doc: Document,
  matches: (trigger: HTMLElement) => boolean,
): boolean {
  const inlineTrigger = entry.getTriggerElement?.()
  if (inlineTrigger?.isConnected && matches(inlineTrigger)) {
    return true
  }
  if (entry.handle !== undefined) {
    for (const triggerId of entry.handle.getTriggerIds()) {
      const candidate =
        entry.handle.getTrigger(triggerId)?.element ??
        doc.getElementById(triggerId)
      if (candidate?.isConnected && matches(candidate)) {
        return true
      }
    }
  }
  return false
}

function isAncestorOverlayEntry(
  candidateAncestor: OutsideDismissStackEntry,
  candidateDescendant: OutsideDismissStackEntry,
  doc: Document,
): boolean {
  const ancestorPopup = candidateAncestor.popupRef.current
  const descendantPopup = candidateDescendant.popupRef.current
  if (ancestorPopup === null || descendantPopup === null) {
    return false
  }
  if (
    ancestorPopup !== descendantPopup &&
    ancestorPopup.contains(descendantPopup)
  ) {
    return true
  }
  return someConnectedTrigger(candidateDescendant, doc, (trigger) =>
    ancestorPopup.contains(trigger),
  )
}

function getTopmostEntry(
  stack: DocumentOutsideDismissStack,
): OutsideDismissStackEntry | null {
  const activeEntries = stack.entries.filter((entry) => {
    const popup = entry.popupRef.current
    return popup !== null && popup.isConnected !== false
  })
  if (activeEntries.length === 0) {
    return null
  }
  if (activeEntries.length === 1) {
    return activeEntries[0] ?? null
  }

  let topmost: OutsideDismissStackEntry | null = null
  for (const candidate of activeEntries) {
    const hasDescendant = activeEntries.some(
      (other) =>
        other !== candidate &&
        isAncestorOverlayEntry(candidate, other, stack.doc),
    )
    if (
      !hasDescendant &&
      (topmost === null || candidate.order > topmost.order)
    ) {
      topmost = candidate
    }
  }
  if (topmost !== null) {
    return topmost
  }
  return activeEntries.reduce((best, item) =>
    item.order > best.order ? item : best,
  )
}

function isPortalOwnedByLowerStackEntry(
  stack: DocumentOutsideDismissStack,
  topmost: OutsideDismissStackEntry,
  targetPortal: Element,
): boolean {
  for (const entry of stack.entries) {
    if (entry === topmost) {
      continue
    }
    const entryPopup = entry.popupRef.current
    if (entryPopup === null) {
      continue
    }
    const entryPortal = entryPopup.closest(BASE_UI_PORTAL_SELECTOR)
    if (entryPortal === targetPortal) {
      return true
    }
  }
  return false
}

/**
 * Walks only trailing sibling `[data-base-ui-portal]` nodes after `ownPortal`
 * (0 iterations when topmost, 0 full-document `querySelectorAll` calls) to
 * detect unmanaged sibling overlays (e.g. a sibling `<Drawer modal="trap-focus">`)
 * stacked above this overlay.
 */
function hasOpenTrailingSiblingPortal(ownPortal: Element | null): boolean {
  if (ownPortal === null) {
    return false
  }
  let sibling = ownPortal.nextElementSibling
  while (sibling !== null) {
    if (
      sibling.hasAttribute(BASE_UI_PORTAL_ATTR) &&
      sibling.querySelector(OPEN_OVERLAY_SELECTOR) !== null
    ) {
      return true
    }
    sibling = sibling.nextElementSibling
  }
  return false
}

function isOutsideDismissiblePress(
  stack: DocumentOutsideDismissStack,
  topmost: OutsideDismissStackEntry,
  target: EventTarget | null,
): boolean {
  const popup = topmost.popupRef.current
  if (popup === null) {
    return false
  }

  // O(1) fast-path: Base UI stamps `data-nested-dialog-open` / `data-nested-drawer-open`
  // on an outer popup whenever a nested Dialog or Drawer is open inside it.
  if (
    popup.hasAttribute("data-nested-dialog-open") ||
    popup.hasAttribute("data-nested-drawer-open")
  ) {
    return false
  }

  const targetDoc = popup.ownerDocument ?? stack.doc
  if (!isNodeInDocumentRealm(target, targetDoc) || popup.contains(target)) {
    return false
  }

  const targetElement = isElementInDocumentRealm(target, targetDoc)
    ? target
    : target.parentElement
  const targetPortal = targetElement?.closest(BASE_UI_PORTAL_SELECTOR) ?? null
  const ownPortal = popup.closest(BASE_UI_PORTAL_SELECTOR)

  if (targetPortal !== null && targetPortal !== ownPortal) {
    if (!isPortalOwnedByLowerStackEntry(stack, topmost, targetPortal)) {
      if (ownPortal === null) {
        return false
      }
      const isDescendantOrLaterPortal =
        !targetPortal.contains(ownPortal) &&
        typeof ownPortal.compareDocumentPosition === "function" &&
        (ownPortal.compareDocumentPosition(targetPortal) &
          DOCUMENT_POSITION_FOLLOWING) !==
          0
      if (isDescendantOrLaterPortal) {
        return false
      }
    }
  } else if (hasOpenTrailingSiblingPortal(ownPortal)) {
    return false
  }

  return !someConnectedTrigger(topmost, targetDoc, (trigger) =>
    trigger.contains(target),
  )
}

function dispatchOutsideDismiss(
  entry: OutsideDismissStackEntry,
  event: PointerEvent,
): void {
  const details = createCancelableChangeDetails({
    reason: "outside-press",
    event,
    trigger: undefined,
    preventUnmountOnClose() {},
  })
  entry.onOpenChange?.(false, details)
  if (!details.isCanceled) {
    entry.onDismiss?.(details)
  }
}

function syncDocumentStackListeners(stack: DocumentOutsideDismissStack): void {
  const needsListeners = stack.entries.some(
    (entry) => !entry.disablePointerDismissal,
  )
  if (needsListeners && !stack.listenersAttached) {
    stack.doc.addEventListener("pointerdown", stack.onPointerDown, true)
    stack.doc.addEventListener("pointermove", stack.onPointerMove, true)
    stack.doc.addEventListener("pointerup", stack.onPointerUp, true)
    stack.doc.addEventListener("pointercancel", stack.onPointerCancel, true)
    stack.listenersAttached = true
  } else if (!needsListeners && stack.listenersAttached) {
    stack.doc.removeEventListener("pointerdown", stack.onPointerDown, true)
    stack.doc.removeEventListener("pointermove", stack.onPointerMove, true)
    stack.doc.removeEventListener("pointerup", stack.onPointerUp, true)
    stack.doc.removeEventListener("pointercancel", stack.onPointerCancel, true)
    stack.pendingPointer = null
    stack.listenersAttached = false
  }
}

function movedBeyondSlop(event: PointerEvent, pending: PendingOutsidePointer) {
  const dx = event.clientX - pending.startX
  const dy = event.clientY - pending.startY
  return dx * dx + dy * dy > TOUCH_DISMISS_SLOP_SQ
}
function getOrCreateDocumentOutsideDismissStack(
  doc: Document,
): DocumentOutsideDismissStack {
  const existing = outsideDismissStacksByDocument.get(doc)
  if (existing !== undefined) {
    return existing
  }

  const stack: DocumentOutsideDismissStack = {
    doc,
    entries: [],
    nextOrder: 0,
    pendingPointer: null,
    listenersAttached: false,
    onPointerDown(event: PointerEvent) {
      const isDeferredPointer =
        event.pointerType === "touch" || event.pointerType === "pen"

      if (stack.pendingPointer !== null) {
        stack.pendingPointer = null
        if (isDeferredPointer) {
          return
        }
      }

      const topmost = getTopmostEntry(stack)
      if (
        topmost === null ||
        topmost.disablePointerDismissal ||
        event.button !== 0 ||
        (isDeferredPointer && event.isPrimary === false) ||
        !isOutsideDismissiblePress(stack, topmost, event.target)
      )
        return
      if (isDeferredPointer) {
        stack.pendingPointer = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          entry: topmost,
        }
      } else {
        dispatchOutsideDismiss(topmost, event)
      }
    },
    onPointerMove(event: PointerEvent) {
      const pending = stack.pendingPointer
      if (pending === null || event.pointerId !== pending.pointerId) {
        return
      }
      if (movedBeyondSlop(event, pending)) {
        stack.pendingPointer = null
      }
    },
    onPointerUp(event: PointerEvent) {
      const pending = stack.pendingPointer
      if (pending === null || event.pointerId !== pending.pointerId) {
        return
      }
      stack.pendingPointer = null
      if (movedBeyondSlop(event, pending)) {
        return
      }
      const topmost = getTopmostEntry(stack)
      if (topmost !== pending.entry || topmost.disablePointerDismissal) {
        return
      }
      if (isOutsideDismissiblePress(stack, topmost, event.target)) {
        dispatchOutsideDismiss(topmost, event)
      }
    },
    onPointerCancel(event: PointerEvent) {
      if (
        stack.pendingPointer !== null &&
        event.pointerId === stack.pendingPointer.pointerId
      ) {
        stack.pendingPointer = null
      }
    },
  }

  outsideDismissStacksByDocument.set(doc, stack)
  return stack
}

/**
 * Registers an overlay on a per-Document capture-phase LIFO outside-dismiss
 * stack with mixed `Dialog(trap-focus) → Drawer(trap-focus)` guarding via
 * `O(1)` nested-dialog attributes, `O(depth)` `target.closest('[data-base-ui-portal]')`,
 * and trailing sibling portal checks (zero `document.querySelectorAll` calls).
 */
function registerOverlayOutsideDismiss(
  doc: Document,
  initial: OverlayOutsideDismissRegistration,
): OverlayOutsideDismissSubscription {
  const stack = getOrCreateDocumentOutsideDismissStack(doc)
  stack.nextOrder += 1
  const entry: OutsideDismissStackEntry = {
    order: stack.nextOrder,
    popupRef: initial.popupRef,
    disablePointerDismissal: initial.disablePointerDismissal ?? false,
    onDismiss: initial.onDismiss,
    onOpenChange: initial.onOpenChange,
    getTriggerElement: initial.getTriggerElement,
    handle: initial.handle,
  }
  stack.entries.push(entry)
  syncDocumentStackListeners(stack)

  let unregistered = false
  return {
    update(next) {
      if (unregistered) {
        return
      }
      entry.popupRef = next.popupRef
      entry.disablePointerDismissal = next.disablePointerDismissal ?? false
      entry.onDismiss = next.onDismiss
      entry.onOpenChange = next.onOpenChange
      entry.getTriggerElement = next.getTriggerElement
      entry.handle = next.handle
      if (
        entry.disablePointerDismissal &&
        stack.pendingPointer?.entry === entry
      ) {
        stack.pendingPointer = null
      }
      syncDocumentStackListeners(stack)
    },
    unregister() {
      if (unregistered) {
        return
      }
      unregistered = true
      const idx = stack.entries.indexOf(entry)
      if (idx !== -1) {
        stack.entries.splice(idx, 1)
      }
      if (stack.pendingPointer?.entry === entry) {
        stack.pendingPointer = null
      }
      syncDocumentStackListeners(stack)
      if (stack.entries.length === 0) {
        outsideDismissStacksByDocument.delete(doc)
      }
    },
  }
}

/**
 * Opt-in outside-press dismissal hook for `modal="trap-focus"` overlays (such
 * as stock `DialogContent` / `SheetContent` whose backdrop is hidden by CSS
 * `:has(~ [data-non-modal])`), guarding mixed `Dialog(trap-focus) →
 * Drawer(trap-focus)` stacks with `O(1)` nested-dialog checks, `O(depth)`
 * `target.closest('[data-base-ui-portal]')`, and zero full-document portal scans.
 *
 * Returns a stable callback ref to attach to the popup element so portaled or
 * iframe-mounted popups migrate listeners to their `ownerDocument` without an
 * extra parent render. Passing `popupRef` remains supported for callers that
 * already own a popup ref.
 */
export function useOverlayOutsideDismiss({
  open,
  modal,
  enabled = true,
  popupRef,
  disablePointerDismissal = false,
  onDismiss,
  onOpenChange,
  getTriggerElement,
  handle,
}: UseOverlayOutsideDismissOptions): RefCallback<HTMLElement> {
  const isActive =
    open && enabled && (modal === undefined || modal === "trap-focus")

  const attachedNodeRef = useRef<HTMLElement | null>(null)
  const subscribedDocRef = useRef<Document | null>(null)
  const subscriptionRef = useRef<OverlayOutsideDismissSubscription | null>(null)
  const isActiveRef = useRef(false)
  const latestPopupRef = useRef<RefObject<HTMLElement | null> | undefined>(
    undefined,
  )
  const resolvedPopupRef = useRef<RefObject<HTMLElement | null> | null>(null)
  const latestConfigRef = useRef<OverlayOutsideDismissRegistration | null>(null)

  const getResolvedPopupRef = useCallback((): RefObject<HTMLElement | null> => {
    if (resolvedPopupRef.current === null) {
      resolvedPopupRef.current = {
        get current() {
          return (
            attachedNodeRef.current ?? latestPopupRef.current?.current ?? null
          )
        },
      }
    }
    return resolvedPopupRef.current
  }, [])

  const resolveTargetDocument = useCallback((): Document | null => {
    const popup = attachedNodeRef.current ?? latestPopupRef.current?.current
    if (popup != null) {
      return popup.ownerDocument
    }
    return typeof document !== "undefined" ? document : null
  }, [])

  const syncSubscriptionDocument = useCallback((targetDoc: Document): void => {
    if (
      targetDoc === subscribedDocRef.current &&
      subscriptionRef.current !== null
    ) {
      return
    }
    subscriptionRef.current?.unregister()
    subscriptionRef.current = null
    subscribedDocRef.current = null

    const config = latestConfigRef.current
    if (config === null) {
      return
    }
    subscriptionRef.current = registerOverlayOutsideDismiss(targetDoc, config)
    subscribedDocRef.current = targetDoc
  }, [])

  useIsomorphicLayoutEffect(() => {
    latestPopupRef.current = popupRef
    const nextConfig: OverlayOutsideDismissRegistration = {
      popupRef: getResolvedPopupRef(),
      disablePointerDismissal,
      onDismiss,
      onOpenChange,
      getTriggerElement,
      handle,
    }
    latestConfigRef.current = nextConfig
    subscriptionRef.current?.update(nextConfig)
  }, [
    popupRef,
    disablePointerDismissal,
    onDismiss,
    onOpenChange,
    getTriggerElement,
    handle,
    getResolvedPopupRef,
  ])

  useEffect(() => {
    if (!isActive) {
      return
    }
    isActiveRef.current = true
    const targetDoc = resolveTargetDocument()
    if (targetDoc !== null) {
      syncSubscriptionDocument(targetDoc)
    }

    return () => {
      isActiveRef.current = false
      subscriptionRef.current?.unregister()
      subscriptionRef.current = null
      subscribedDocRef.current = null
    }
  }, [isActive, resolveTargetDocument, syncSubscriptionDocument])

  useEffect(() => {
    if (!isActive || !isActiveRef.current) {
      return
    }
    const targetDoc = resolveTargetDocument()
    if (targetDoc !== null && targetDoc !== subscribedDocRef.current) {
      syncSubscriptionDocument(targetDoc)
    }
  })

  return useCallback(
    (node: HTMLElement | null) => {
      attachedNodeRef.current = node
      if (
        isActiveRef.current &&
        node !== null &&
        node.ownerDocument !== subscribedDocRef.current
      ) {
        syncSubscriptionDocument(node.ownerDocument)
      }
    },
    [syncSubscriptionDocument],
  )
}
