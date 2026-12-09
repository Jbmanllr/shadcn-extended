"use client"

import { useEffect, useRef, useState, type RefObject } from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import type { OverlayModalMode } from "@/lib/responsive-engine"
import type { ResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

const DOCUMENT_POSITION_FOLLOWING = 4
const TOUCH_DISMISS_SLOP_PX = 10
const TOUCH_DISMISS_SLOP_SQ = TOUCH_DISMISS_SLOP_PX * TOUCH_DISMISS_SLOP_PX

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

function isHTMLElementInDocumentRealm(
  target: unknown,
  doc: Document | null,
): target is HTMLElement {
  if (target === null || target === undefined || typeof target !== "object") {
    return false
  }
  const targetDoc =
    "ownerDocument" in target &&
    target.ownerDocument !== null &&
    typeof target.ownerDocument === "object"
      ? (target.ownerDocument as Document)
      : doc
  const realmHTMLElement = targetDoc?.defaultView?.HTMLElement
  if (realmHTMLElement !== undefined && target instanceof realmHTMLElement) {
    return true
  }
  const fallbackRealmHTMLElement = doc?.defaultView?.HTMLElement
  if (
    fallbackRealmHTMLElement !== undefined &&
    target instanceof fallbackRealmHTMLElement
  ) {
    return true
  }
  return typeof HTMLElement !== "undefined" && target instanceof HTMLElement
}

/**
 * Structural subset shared by every Base UI `Root.ChangeEventDetails` union
 * (`Dialog`, `Drawer`, `Popover`, `Menu`, `AlertDialog`).
 */
export interface ResponsiveOverlayChangeEventDetails {
  readonly reason: string
  readonly event: Event
  cancel(): void
  allowPropagation(): void
  readonly isCanceled: boolean
  readonly isPropagationAllowed: boolean
  readonly trigger?: Element | undefined
}

export interface SyntheticOverlayChangeEventDetails<
  TReason extends string = string,
  TEvent extends Event = Event,
> extends ResponsiveOverlayChangeEventDetails {
  readonly reason: TReason
  readonly event: TEvent
  readonly preventUnmountOnClose: () => void
  readonly trigger: Element | undefined
}

export interface CreateOverlayChangeEventDetailsOptions<
  TReason extends string = "none",
  TEvent extends Event = Event,
> {
  readonly reason?: TReason | undefined
  readonly event?: TEvent | undefined
  readonly trigger?: Element | undefined
}

/**
 * Canonical synthetic Base UI `ChangeEventDetails` factory shared across
 * imperative close, keyboard shortcuts, and custom-surface dismiss paths.
 */
export function createOverlayChangeEventDetails<
  TReason extends string = "none",
  TEvent extends Event = Event,
>(
  options?: CreateOverlayChangeEventDetailsOptions<TReason, TEvent>,
): SyntheticOverlayChangeEventDetails<TReason, TEvent>
export function createOverlayChangeEventDetails(
  options?: CreateOverlayChangeEventDetailsOptions<string, Event>,
): SyntheticOverlayChangeEventDetails<string, Event> {
  let canceled = false
  let propagationAllowed = false
  const reason = options?.reason ?? "none"
  const event = options?.event ?? new Event("close")
  const trigger = options?.trigger

  return {
    reason,
    event,
    trigger,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {},
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

export type ResponsiveOverlayFinalFocus =
  DialogPrimitive.Popup.Props["finalFocus"]

export type ResponsiveOverlayFinalFocusInteractionType = Parameters<
  Extract<ResponsiveOverlayFinalFocus, (...args: never[]) => unknown>
>[0]

export type ResolvedFinalFocusTarget = HTMLElement | boolean

export interface ResolveAndFocusTargetOptions {
  readonly interactionType?:
    ResponsiveOverlayFinalFocusInteractionType | undefined
  readonly preventScroll?: boolean | undefined
}

function resolveConnectedElement(
  element: HTMLElement | null | undefined,
): HTMLElement | null {
  if (element !== null && element !== undefined && element.isConnected) {
    return element
  }
  return null
}

/**
 * Pure resolver for Base UI `finalFocus` values (`boolean`, `RefObject`, or
 * callback). Preserves explicit `false` (suppress focus) vs `true` (default
 * Base UI focus restoration) semantics while filtering disconnected elements.
 */
export function resolveFinalFocusTarget(
  finalFocus: ResponsiveOverlayFinalFocus,
  fallbackElement: HTMLElement | null = null,
  interactionType: ResponsiveOverlayFinalFocusInteractionType = "",
): ResolvedFinalFocusTarget {
  const connectedFallback = resolveConnectedElement(fallbackElement)

  if (finalFocus === false) {
    return false
  }
  if (finalFocus === true || finalFocus === undefined) {
    return connectedFallback ?? true
  }
  if (typeof finalFocus === "function") {
    const result = finalFocus(interactionType)
    if (result === false || result === undefined) {
      return false
    }
    if (result === true || result === null) {
      return connectedFallback ?? true
    }
    return resolveConnectedElement(result) ?? false
  }
  return resolveConnectedElement(finalFocus.current) ?? false
}

/**
 * Resolves a Base UI `finalFocus` target and calls `.focus(...)` when it
 * resolves to a connected `HTMLElement`. Returns the focused element, or
 * `null` when focus was suppressed, disconnected, or deferred to Base UI.
 */
export function resolveAndFocusTarget(
  finalFocus: ResponsiveOverlayFinalFocus,
  fallbackElement: HTMLElement | null = null,
  options?: ResolveAndFocusTargetOptions,
): HTMLElement | null {
  const target = resolveFinalFocusTarget(
    finalFocus,
    fallbackElement,
    options?.interactionType ?? "",
  )
  if (typeof target === "boolean" || !target.isConnected) {
    return null
  }
  if (options?.preventScroll !== undefined) {
    target.focus({ preventScroll: options.preventScroll })
  } else {
    target.focus()
  }
  return target
}

export interface NonModalFocusControllerConfig {
  readonly contentRef: RefObject<HTMLElement | null>
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
  readonly getFallbackElement?: (() => HTMLElement | null) | undefined
  readonly resolveAdaptedFallback?:
    (() => ResponsiveOverlayFinalFocus) | undefined
  readonly shouldIgnoreExternalFocus?: (() => boolean) | undefined
  readonly deferNativeFocus?: boolean | undefined
  readonly preventScroll?: boolean | undefined
}

export interface NonModalFocusController {
  readonly updateConfig: (config: NonModalFocusControllerConfig) => void
  readonly markMounted: () => void
  readonly attachOpenListener: () => () => void
  readonly syncOpenTransition: (open: boolean, isNativeSurface: boolean) => void
  readonly resolveNonModalFinalFocus: (
    interactionType: ResponsiveOverlayFinalFocusInteractionType,
  ) => ResolvedFinalFocusTarget
  readonly dispose: () => void
}

export interface UseNonModalFocusRestorationOptions extends NonModalFocusControllerConfig {
  readonly open: boolean
  readonly isNativeSurface: boolean
}

export interface UseNonModalFocusRestorationResult {
  readonly nonModalFinalFocus: Exclude<
    ResponsiveOverlayFinalFocus,
    boolean | RefObject<HTMLElement | null> | undefined
  >
}

function isFocusableExternalElement(
  target: EventTarget | null,
  contentElement: HTMLElement | null,
  doc: Document | null,
): target is HTMLElement {
  if (!isHTMLElementInDocumentRealm(target, doc)) {
    return false
  }
  const targetDoc = target.ownerDocument ?? doc
  return (
    target !== targetDoc?.body &&
    target !== targetDoc?.documentElement &&
    (contentElement === null || !contentElement.contains(target))
  )
}

function isFocusDroppedToDocument(
  activeElement: Element | null,
  doc: Document | null,
): boolean {
  return (
    activeElement === null ||
    activeElement === doc?.body ||
    activeElement === doc?.documentElement
  )
}

function noop(): void {}

/**
 * Headless state machine backing `useNonModalFocusRestoration`:
 * - Tracks focus inside `contentRef` across same-origin iframe realms via
 *   realm-aware `Node`/`HTMLElement` guards and retains the active
 *   `ownerDocument` across same-commit content unmounts.
 * - Guards deferred native microtask focus restoration with a monotonic close
 *   sequence, open/mount state, and live `activeElement` verification so focus
 *   assigned after close or across reopen is never stolen.
 */
export function createNonModalFocusController(
  initialOpen: boolean,
  initialConfig: NonModalFocusControllerConfig,
): NonModalFocusController {
  let config: NonModalFocusControllerConfig = initialConfig
  let lastExternalFocus: HTMLElement | null = null
  let ownerDoc: Document | null = null
  let focusInside = false
  let focusWasInsideOnClose = false
  let prevOpen = initialOpen
  let isOpen = initialOpen
  let isDisposed = false
  let closeTransitionSeq = 0
  let clearExternalFocusTimer: ReturnType<typeof setTimeout> | null = null

  function clearScheduledExternalFocusCleanup(): void {
    if (clearExternalFocusTimer !== null) {
      clearTimeout(clearExternalFocusTimer)
      clearExternalFocusTimer = null
    }
  }

  function resolveOwnerDocument(
    contentEl: HTMLElement | null,
  ): Document | null {
    return (
      contentEl?.ownerDocument ??
      ownerDoc ??
      lastExternalFocus?.ownerDocument ??
      (typeof document !== "undefined" ? document : null)
    )
  }

  function updateConfig(nextConfig: NonModalFocusControllerConfig): void {
    config = nextConfig
  }

  function markMounted(): void {
    isDisposed = false
  }

  function attachOpenListener(): () => void {
    clearScheduledExternalFocusCleanup()
    const contentEl = config.contentRef.current
    const doc = resolveOwnerDocument(contentEl)
    if (doc === null) {
      return noop
    }
    ownerDoc = doc
    const active = doc.activeElement
    if (contentEl !== null && active !== null && contentEl.contains(active)) {
      focusInside = true
    } else if (isFocusableExternalElement(active, contentEl, doc)) {
      lastExternalFocus = active
      focusInside = false
    }

    const handleDocumentFocusIn = (event: FocusEvent) => {
      const currentEl = config.contentRef.current
      if (currentEl !== null && currentEl.ownerDocument !== null) {
        ownerDoc = currentEl.ownerDocument
      }
      const eventDoc = ownerDoc ?? doc
      const target = event.target
      if (
        currentEl !== null &&
        isNodeInDocumentRealm(target, eventDoc) &&
        currentEl.contains(target)
      ) {
        if (
          !focusInside &&
          isFocusableExternalElement(event.relatedTarget, currentEl, eventDoc)
        ) {
          lastExternalFocus = event.relatedTarget
        }
        focusInside = true
        return
      }
      if (config.shouldIgnoreExternalFocus?.()) {
        return
      }
      focusInside = false
      if (isFocusableExternalElement(target, currentEl, eventDoc)) {
        lastExternalFocus = target
      }
    }

    doc.addEventListener("focusin", handleDocumentFocusIn, true)
    return () => {
      doc.removeEventListener("focusin", handleDocumentFocusIn, true)
    }
  }

  function syncOpenTransition(open: boolean, isNativeSurface: boolean): void {
    const wasOpen = prevOpen
    prevOpen = open
    isOpen = open

    if (wasOpen && !open) {
      closeTransitionSeq += 1
      const closeSeq = closeTransitionSeq
      clearScheduledExternalFocusCleanup()

      const contentEl = config.contentRef.current
      const doc = resolveOwnerDocument(contentEl)
      const activeEl = doc?.activeElement ?? null
      const focusInsideNow =
        contentEl !== null && activeEl !== null && contentEl.contains(activeEl)
      const wasInside = focusWasInsideOnClose || focusInside || focusInsideNow
      focusWasInsideOnClose = wasInside
      focusInside = false

      if (
        !wasInside ||
        (!focusInsideNow && !isFocusDroppedToDocument(activeEl, doc))
      ) {
        lastExternalFocus = null
        return
      }

      if (!isNativeSurface) {
        // Adapted surfaces consume `lastExternalFocus` inside
        // `resolveNonModalFinalFocus`; schedule a bounded fallback cleanup in
        // case a custom `finalFocus` bypasses `nonModalFinalFocus`.
        clearExternalFocusTimer = setTimeout(() => {
          clearExternalFocusTimer = null
          lastExternalFocus = null
          focusWasInsideOnClose = false
        }, 600)
        return
      }

      const latestFinalFocus = config.finalFocus
      const readFallback = config.getFallbackElement
      const shouldDefer = config.deferNativeFocus ?? false
      const shouldPreventScroll = config.preventScroll ?? true
      const fallback = readFallback?.() ?? lastExternalFocus
      lastExternalFocus = null

      if (shouldDefer) {
        if (latestFinalFocus === false) {
          return
        }
        const resolvedTarget = resolveFinalFocusTarget(
          latestFinalFocus ?? true,
          fallback,
        )
        if (typeof resolvedTarget !== "boolean") {
          const closeDoc = doc
          queueMicrotask(() => {
            if (isDisposed || isOpen || closeTransitionSeq !== closeSeq) {
              return
            }
            const currentContentEl = config.contentRef.current
            const currentDoc =
              currentContentEl?.ownerDocument ??
              ownerDoc ??
              closeDoc ??
              resolvedTarget.ownerDocument ??
              (typeof document !== "undefined" ? document : null)
            const currentActiveEl = currentDoc?.activeElement ?? null
            const stillInsideContent =
              currentContentEl !== null &&
              currentActiveEl !== null &&
              currentContentEl.contains(currentActiveEl)
            if (
              !stillInsideContent &&
              !isFocusDroppedToDocument(currentActiveEl, currentDoc)
            ) {
              return
            }
            resolveAndFocusTarget(true, resolvedTarget, {
              preventScroll: shouldPreventScroll,
            })
          })
        }
        return
      }

      resolveAndFocusTarget(latestFinalFocus, fallback, {
        preventScroll: shouldPreventScroll,
      })
    } else if (!wasOpen && open) {
      closeTransitionSeq += 1
      clearScheduledExternalFocusCleanup()
      focusWasInsideOnClose = false
    }
  }

  function resolveNonModalFinalFocus(
    interactionType: ResponsiveOverlayFinalFocusInteractionType,
  ): ResolvedFinalFocusTarget {
    closeTransitionSeq += 1
    clearScheduledExternalFocusCleanup()
    const readFallback = config.getFallbackElement
    const readAdaptedFallback = config.resolveAdaptedFallback
    const contentEl = config.contentRef.current
    const doc = resolveOwnerDocument(contentEl)
    const activeEl = doc?.activeElement ?? null
    const focusInsideNow =
      contentEl !== null && activeEl !== null && contentEl.contains(activeEl)
    const shouldRestore =
      focusInsideNow ||
      (isFocusDroppedToDocument(activeEl, doc) &&
        (focusWasInsideOnClose || focusInside))
    focusInside = false
    focusWasInsideOnClose = false

    const capturedExternalFocus = lastExternalFocus
    lastExternalFocus = null

    if (!shouldRestore) {
      return false
    }

    const fallback =
      readFallback !== undefined ? readFallback() : capturedExternalFocus
    if (readAdaptedFallback !== undefined) {
      return resolveFinalFocusTarget(
        readAdaptedFallback(),
        fallback,
        interactionType,
      )
    }
    return fallback !== null && fallback.isConnected ? fallback : true
  }

  function dispose(): void {
    isDisposed = true
    closeTransitionSeq += 1
    clearScheduledExternalFocusCleanup()
    lastExternalFocus = null
    ownerDoc = null
    focusInside = false
    focusWasInsideOnClose = false
  }

  return {
    updateConfig,
    markMounted,
    attachOpenListener,
    syncOpenTransition,
    resolveNonModalFinalFocus,
    dispose,
  }
}

/**
 * Shared non-modal focus tracking and post-close `finalFocus` restoration for
 * inline Native Surfaces (such as `"panel"` or `"bar"`) and non-modal adapted
 * Drawers/Sheets:
 * - Tracks whether focus is inside `contentRef` and records the last focusable
 *   external element before focus enters (including across same-origin iframes).
 * - Restores focus on `open: true -> false` strictly when focus was inside
 *   `contentRef` and has not moved to another external control.
 * - Exposes a Base UI `nonModalFinalFocus` callback that returns `false` when
 *   focus is outside the popup so dismissing never steals focus from external controls.
 */
export function useNonModalFocusRestoration({
  open,
  isNativeSurface,
  contentRef,
  finalFocus,
  getFallbackElement,
  resolveAdaptedFallback,
  shouldIgnoreExternalFocus,
  deferNativeFocus = false,
  preventScroll = true,
}: UseNonModalFocusRestorationOptions): UseNonModalFocusRestorationResult {
  const [controller] = useState(() =>
    createNonModalFocusController(open, {
      contentRef,
      finalFocus,
      getFallbackElement,
      resolveAdaptedFallback,
      shouldIgnoreExternalFocus,
      deferNativeFocus,
      preventScroll,
    }),
  )

  useIsomorphicLayoutEffect(() => {
    controller.updateConfig({
      contentRef,
      finalFocus,
      getFallbackElement,
      resolveAdaptedFallback,
      shouldIgnoreExternalFocus,
      deferNativeFocus,
      preventScroll,
    })
  }, [
    contentRef,
    controller,
    deferNativeFocus,
    finalFocus,
    getFallbackElement,
    preventScroll,
    resolveAdaptedFallback,
    shouldIgnoreExternalFocus,
  ])

  useIsomorphicLayoutEffect(() => {
    controller.markMounted()
    return () => {
      controller.dispose()
    }
  }, [controller])

  useIsomorphicLayoutEffect(() => {
    if (!open) {
      return
    }
    return controller.attachOpenListener()
  }, [contentRef, controller, isNativeSurface, open])

  useIsomorphicLayoutEffect(() => {
    controller.syncOpenTransition(open, isNativeSurface)
  }, [contentRef, controller, isNativeSurface, open])

  return {
    nonModalFinalFocus: controller.resolveNonModalFinalFocus,
  }
}

export interface TrapFocusOutsideDismissRegistration {
  readonly popupRef: RefObject<HTMLElement | null>
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveOverlayChangeEventDetails,
      ) => void)
    | undefined
  readonly getTriggerElement?: (() => HTMLElement | null) | undefined
  readonly handle?:
    | Pick<ResponsiveOverlayHandle<unknown>, "getTriggerIds" | "getTrigger">
    | undefined
}

export interface TrapFocusOutsideDismissSubscription {
  readonly update: (next: TrapFocusOutsideDismissRegistration) => void
  readonly unregister: () => void
}

export interface UseTrapFocusOutsideDismissOptions extends TrapFocusOutsideDismissRegistration {
  readonly open: boolean
  readonly modal: OverlayModalMode
}

interface TrapFocusStackEntry {
  readonly order: number
  popupRef: RefObject<HTMLElement | null>
  disablePointerDismissal: boolean
  onOpenChange:
    | ((
        open: boolean,
        eventDetails: ResponsiveOverlayChangeEventDetails,
      ) => void)
    | undefined
  getTriggerElement: (() => HTMLElement | null) | undefined
  handle:
    | Pick<ResponsiveOverlayHandle<unknown>, "getTriggerIds" | "getTrigger">
    | undefined
}

interface PendingOutsidePointer {
  readonly pointerId: number
  readonly startX: number
  readonly startY: number
  readonly entry: TrapFocusStackEntry
}

interface DocumentTrapFocusStack {
  readonly doc: Document
  readonly entries: TrapFocusStackEntry[]
  nextOrder: number
  pendingPointer: PendingOutsidePointer | null
  listenersAttached: boolean
  readonly onPointerDown: (event: PointerEvent) => void
  readonly onPointerMove: (event: PointerEvent) => void
  readonly onPointerUp: (event: PointerEvent) => void
  readonly onPointerCancel: (event: PointerEvent) => void
}

const trapFocusStacksByDocument = /* @__PURE__ */ new WeakMap<
  Document,
  DocumentTrapFocusStack
>()

function isEntryTriggerInsideContainer(
  entry: TrapFocusStackEntry,
  container: HTMLElement,
  doc: Document,
): boolean {
  const inlineTrigger = entry.getTriggerElement?.() ?? null
  if (
    inlineTrigger !== null &&
    inlineTrigger.isConnected &&
    container.contains(inlineTrigger)
  ) {
    return true
  }
  if (entry.handle !== undefined) {
    for (const triggerId of entry.handle.getTriggerIds()) {
      const candidate =
        entry.handle.getTrigger(triggerId)?.element ??
        doc.getElementById(triggerId)
      if (
        candidate !== null &&
        candidate.isConnected &&
        container.contains(candidate)
      ) {
        return true
      }
    }
  }
  return false
}

function isAncestorOverlayEntry(
  candidateAncestor: TrapFocusStackEntry,
  candidateDescendant: TrapFocusStackEntry,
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
  return isEntryTriggerInsideContainer(candidateDescendant, ancestorPopup, doc)
}

function getTopmostTrapFocusEntry(
  stack: DocumentTrapFocusStack,
): TrapFocusStackEntry | null {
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

  let topmost: TrapFocusStackEntry | null = null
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
  stack: DocumentTrapFocusStack,
  topmost: TrapFocusStackEntry,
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
    const entryPortal = entryPopup.closest("[data-base-ui-portal]")
    if (entryPortal === targetPortal) {
      return true
    }
  }
  return false
}

function isTargetInEntryTriggers(
  entry: TrapFocusStackEntry,
  target: Node,
  targetDoc: Document,
): boolean {
  const triggerEl = entry.getTriggerElement?.() ?? null
  if (
    triggerEl !== null &&
    triggerEl.isConnected &&
    triggerEl.contains(target)
  ) {
    return true
  }
  if (entry.handle !== undefined) {
    for (const triggerId of entry.handle.getTriggerIds()) {
      const candidate =
        entry.handle.getTrigger(triggerId)?.element ??
        targetDoc.getElementById(triggerId)
      if (
        candidate !== null &&
        candidate.isConnected &&
        candidate.contains(target)
      ) {
        return true
      }
    }
  }
  return false
}

function isOutsideDismissiblePress(
  stack: DocumentTrapFocusStack,
  topmost: TrapFocusStackEntry,
  target: EventTarget | null,
): boolean {
  const popup = topmost.popupRef.current
  if (popup === null) {
    return false
  }
  const targetDoc = popup.ownerDocument ?? stack.doc
  if (!isNodeInDocumentRealm(target, targetDoc) || popup.contains(target)) {
    return false
  }
  const targetElement = isElementInDocumentRealm(target, targetDoc)
    ? target
    : target.parentElement
  const targetPortal = targetElement?.closest("[data-base-ui-portal]") ?? null
  const ownPortal = popup.closest("[data-base-ui-portal]")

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
  }

  if (isTargetInEntryTriggers(topmost, target, targetDoc)) {
    return false
  }

  return true
}

function dispatchOutsideDismiss(
  entry: TrapFocusStackEntry,
  event: PointerEvent,
): void {
  entry.onOpenChange?.(
    false,
    createOverlayChangeEventDetails({
      reason: "outside-press",
      event,
    }),
  )
}

function syncDocumentStackListeners(stack: DocumentTrapFocusStack): void {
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

function getOrCreateDocumentTrapFocusStack(
  doc: Document,
): DocumentTrapFocusStack {
  const existing = trapFocusStacksByDocument.get(doc)
  if (existing !== undefined) {
    return existing
  }

  const stack: DocumentTrapFocusStack = {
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

      const topmost = getTopmostTrapFocusEntry(stack)
      if (topmost === null || topmost.disablePointerDismissal) {
        return
      }

      if (isDeferredPointer) {
        if (event.button !== 0 || event.isPrimary === false) {
          return
        }
        if (isOutsideDismissiblePress(stack, topmost, event.target)) {
          stack.pendingPointer = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            entry: topmost,
          }
        }
        return
      }

      if (event.button !== 0) {
        return
      }
      if (isOutsideDismissiblePress(stack, topmost, event.target)) {
        dispatchOutsideDismiss(topmost, event)
      }
    },
    onPointerMove(event: PointerEvent) {
      const pending = stack.pendingPointer
      if (pending === null || event.pointerId !== pending.pointerId) {
        return
      }
      const dx = event.clientX - pending.startX
      const dy = event.clientY - pending.startY
      if (dx * dx + dy * dy > TOUCH_DISMISS_SLOP_SQ) {
        stack.pendingPointer = null
      }
    },
    onPointerUp(event: PointerEvent) {
      const pending = stack.pendingPointer
      if (pending === null || event.pointerId !== pending.pointerId) {
        return
      }
      stack.pendingPointer = null
      const dx = event.clientX - pending.startX
      const dy = event.clientY - pending.startY
      if (dx * dx + dy * dy > TOUCH_DISMISS_SLOP_SQ) {
        return
      }
      const topmost = getTopmostTrapFocusEntry(stack)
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

  trapFocusStacksByDocument.set(doc, stack)
  return stack
}

/**
 * Registers a `modal="trap-focus"` overlay on a per-Document LIFO stack backed
 * by a single shared set of capture-phase pointer listeners so nested
 * trap-focus dialogs dismiss one layer at a time, presses in ancestor portals
 * dismiss the child layer, descendant portals stay exempt, and touch/pen
 * outside dismissals require a clean primary tap without scroll slop.
 */
export function registerTrapFocusOutsideDismiss(
  doc: Document,
  initial: TrapFocusOutsideDismissRegistration,
): TrapFocusOutsideDismissSubscription {
  const stack = getOrCreateDocumentTrapFocusStack(doc)
  stack.nextOrder += 1
  const entry: TrapFocusStackEntry = {
    order: stack.nextOrder,
    popupRef: initial.popupRef,
    disablePointerDismissal: initial.disablePointerDismissal ?? false,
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
        trapFocusStacksByDocument.delete(doc)
      }
    },
  }
}

/**
 * Restores outside-press dismissal for stock `SheetContent` / `DialogContent`
 * when `modal="trap-focus"` hides the mounted backdrop via Option 2 CSS
 * `:has(~)` (Base UI `useDialogRoot` checks `backdrop === target` whenever
 * `backdropRef.current` is mounted, blocking outside clicks on page elements).
 * Coordinates nested overlays via a per-Document LIFO stack in capture phase on
 * `popup.ownerDocument`, dismisses immediately on primary mouse button, defers
 * touch/pen dismissal until tap `pointerup` within touch slop, and exempts
 * descendant portals and connected inline/detached handle triggers.
 */
export function useTrapFocusOutsideDismiss({
  open,
  modal,
  popupRef,
  disablePointerDismissal = false,
  onOpenChange,
  getTriggerElement,
  handle,
}: UseTrapFocusOutsideDismissOptions): void {
  const subscriptionRef = useRef<TrapFocusOutsideDismissSubscription | null>(
    null,
  )

  const latestConfigRef = useRef<TrapFocusOutsideDismissRegistration>({
    popupRef,
    disablePointerDismissal,
    onOpenChange,
    getTriggerElement,
    handle,
  })

  useIsomorphicLayoutEffect(() => {
    const nextConfig: TrapFocusOutsideDismissRegistration = {
      popupRef,
      disablePointerDismissal,
      onOpenChange,
      getTriggerElement,
      handle,
    }
    latestConfigRef.current = nextConfig
    subscriptionRef.current?.update(nextConfig)
  }, [
    disablePointerDismissal,
    getTriggerElement,
    handle,
    onOpenChange,
    popupRef,
  ])

  useEffect(() => {
    if (!open || modal !== "trap-focus") {
      return
    }
    const doc =
      popupRef.current?.ownerDocument ??
      (typeof document !== "undefined" ? document : null)
    if (doc === null) {
      return
    }

    const subscription = registerTrapFocusOutsideDismiss(
      doc,
      latestConfigRef.current,
    )
    subscriptionRef.current = subscription
    return () => {
      subscription.unregister()
      if (subscriptionRef.current === subscription) {
        subscriptionRef.current = null
      }
    }
  }, [modal, open, popupRef])
}
