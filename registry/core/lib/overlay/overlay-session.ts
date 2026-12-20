"use client"

import { createRef, type MouseEvent, type RefObject } from "react"

import { isConnectedOverlayHTMLElement } from "@/lib/overlay-transfer"
import {
  createCancelableChangeDetails,
  type ChangeEventControls,
} from "@/lib/react-utils"
import type { EdgeDirection, OverlayModalMode } from "@/lib/responsive-engine"

export interface AdaptiveOverlayChangeEventDetails extends ChangeEventControls {
  readonly reason: string
  readonly event: Event
  readonly preventUnmountOnClose?: (() => void) | undefined
  readonly trigger?: Element | undefined
}

/**
 * Structural handle interfaces declared inline inside the overlay session
 * layer (zero `import` or `import type` from `@/lib/adaptive-handle`) so
 * consumers that omit `createAdaptiveOverlayHandle` bundle literal `0 B` and
 * write `0` unused handle files to disk.
 */
export interface AdaptiveOverlayHandleTriggerMetaSnapshotLike<
  Payload = unknown,
> {
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface AdaptiveOverlayHandleStateSnapshotLike<
  Payload = unknown,
> extends AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload> {
  readonly open: boolean
}

export interface AdaptiveOverlayHandleRootBridgeLike<Payload = unknown> {
  readonly open: (triggerId: string | null) => void
  readonly openWithPayload: (payload: Payload) => void
  readonly close: () => void
}

export interface AdaptiveOverlayHandleLike<Payload = unknown> {
  subscribeState(listener: () => void): () => void
  getStateSnapshot(): AdaptiveOverlayHandleStateSnapshotLike<Payload>
  getServerStateSnapshot(): AdaptiveOverlayHandleStateSnapshotLike<Payload>
  subscribeTriggerMeta(listener: () => void): () => void
  getTriggerMetaSnapshot(): AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload>
  getServerTriggerMetaSnapshot(): AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload>
  setActiveSurface(surface: string | null, edge?: EdgeDirection | null): void
  syncState(
    next: Partial<AdaptiveOverlayHandleStateSnapshotLike<Payload>>,
  ): void
  registerTrigger(
    triggerId: string,
    entry: Partial<{
      readonly payload: Payload | undefined
      readonly element: HTMLElement | null
    }>,
  ): () => void
  getTrigger(triggerId: string):
    | {
        readonly payload: Payload | undefined
        readonly element: HTMLElement | null
      }
    | undefined
  findTriggerIdByElement(element: Element | null | undefined): string | null
  attachRoot(bridge: AdaptiveOverlayHandleRootBridgeLike<Payload>): () => void
}

export interface AdaptiveOverlayPrimitiveActions {
  readonly close: () => void
  readonly unmount: () => void
}

export interface AdaptiveOverlayActions extends AdaptiveOverlayPrimitiveActions {
  readonly preventUnmountOnClose: () => void
}

/** Lifecycle phase of the active **Overlay Session**. */
export type AdaptiveOverlaySessionPhase = "ended" | "live" | "withdrawing"

/**
 * Structural descriptor for the current **Overlay Session**.
 *
 * - `id` increments only when a fresh opening is accepted and stays stable
 *   across **Surface Swaps** and close edges within the same session.
 * - `phase` is `"ended"` when closed and idle, `"withdrawing"` during a
 *   pre-paint **Surface Swap** withdrawal, and `"live"` while open or
 *   finishing exit.
 */
export interface AdaptiveOverlaySession {
  readonly id: number
  readonly phase: AdaptiveOverlaySessionPhase
}

export type OverlayOpenChangeCallback = {
  bivarianceHack(
    open: boolean,
    eventDetails: AdaptiveOverlayChangeEventDetails,
  ): void
}["bivarianceHack"]

export interface AdaptiveOverlayRootPropOverrides {
  readonly onOpenChange?: OverlayOpenChangeCallback | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly [key: string]: unknown
}

export interface AdaptiveOverlayNativeRootPropOverrides extends AdaptiveOverlayRootPropOverrides {
  /**
   * Optional slot identifier for multi-trigger native hosts (such as stock
   * `<MenubarMenu>`). When set, only the active slot opens natively while
   * adapted surfaces receive the active slot via `overlay.activeTriggerId`.
   */
  readonly slotId?: string | undefined
  /**
   * Whether the native surface is currently active. Defaults to
   * `overlay.surface === nativeSurface` (when `responsive` is configured).
   * Pass explicitly when breakpoints are driven externally without passing
   * `responsive` to `useAdaptiveOverlay()`.
   */
  readonly active?: boolean | undefined
}

export interface AdaptiveOverlayRootProps {
  readonly open: boolean
  readonly modal?: OverlayModalMode | undefined
  readonly actionsRef: RefObject<AdaptiveOverlayPrimitiveActions | null>
  readonly onOpenChange: (
    open: boolean,
    eventDetails?: AdaptiveOverlayChangeEventDetails,
  ) => void
  readonly onOpenChangeComplete: (open: boolean) => void
}

export interface AdaptiveOverlayNativeRootProps {
  readonly open: boolean
  readonly modal?: boolean | undefined
  readonly actionsRef?:
    RefObject<AdaptiveOverlayPrimitiveActions | null> | undefined
  readonly onOpenChange: (
    open: boolean,
    eventDetails?: AdaptiveOverlayChangeEventDetails,
  ) => void
  readonly onOpenChangeComplete: (open: boolean) => void
}

interface OverlayPendingTriggerClick<Payload> {
  readonly element: HTMLElement | null
  readonly id: string | undefined
  readonly payload: Payload | undefined
}

export interface OverlayRequestedTrigger<Payload> {
  readonly element: HTMLElement | null
  readonly meta: AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload>
  readonly wasOpen: boolean
}

interface OverlaySessionSink<Payload> {
  readonly setHoverOnly: (next: boolean) => void
  readonly setPreventUnmountActive: (next: boolean) => void
  readonly clearExiting: () => void
  readonly setRequestedTrigger: (
    next: OverlayRequestedTrigger<Payload> | null,
  ) => void
  readonly setInlineTriggerState: (meta: {
    readonly activeTriggerId: string | null
    readonly payload: Payload | undefined
  }) => void
  readonly setUncontrolledOpen: (next: boolean) => void
}

interface OverlaySessionCommitSnapshot<Payload> {
  readonly hostGeneration: number
  readonly transitionGeneration: number
  readonly effectiveOpen: boolean
  readonly onOpenChange: OverlayOpenChangeCallback | undefined
  readonly onOpenChangeComplete: ((open: boolean) => void) | undefined
  readonly isControlled: boolean
  readonly disabled: boolean
  readonly handle: AdaptiveOverlayHandleLike<Payload> | undefined
  readonly activeTriggerId: string | null
}

interface NativeRootBuildContext {
  readonly isDefaultNativeActive: boolean
  readonly effectiveOpen: boolean
  readonly activeTriggerId: string | null
  readonly hostGeneration: number
  readonly includeRootModal: boolean
  readonly resolvedModal: OverlayModalMode
  readonly contentRef: RefObject<HTMLElement | null>
}

type CloseObserver = (open: false) => void

type CloseObserverRegistrar = (callback: CloseObserver) => () => void

type OverlayCompleteHandler = ((open: boolean) => void) & {
  observeClose: CloseObserverRegistrar
}

interface RootSlot {
  readonly actions: RefObject<AdaptiveOverlayPrimitiveActions | null>
  complete: CloseObserver
}

interface OverlaySessionRenderPlan {
  readonly activeSlots: Map<RootSlot, CloseObserver>
  selectedNative: CloseObserver | undefined
}

const IDLE_HANDLE_STATE_SNAPSHOT: AdaptiveOverlayHandleStateSnapshotLike<never> =
  Object.freeze({
    open: false,
    payload: undefined,
    activeTriggerId: null,
    openedWithoutTrigger: false,
  })

export function getIdleHandleStateSnapshot<
  Payload,
>(): AdaptiveOverlayHandleStateSnapshotLike<Payload> {
  return IDLE_HANDLE_STATE_SNAPSHOT
}

function createSyntheticOverlayDetails(
  reason: string,
  trigger?: Element,
  onPreventUnmountOnClose?: () => void,
): AdaptiveOverlayChangeEventDetails {
  return createCancelableChangeDetails({
    reason,
    event: new Event("change"),
    trigger,
    ...(onPreventUnmountOnClose
      ? { preventUnmountOnClose: onPreventUnmountOnClose }
      : {}),
  })
}

function wrapOverlayChangeEventDetails(
  rawDetails: AdaptiveOverlayChangeEventDetails | undefined,
  onPreventUnmountOnClose: () => void,
): AdaptiveOverlayChangeEventDetails {
  if (rawDetails === undefined) {
    return createSyntheticOverlayDetails(
      "none",
      undefined,
      onPreventUnmountOnClose,
    )
  }
  return {
    get reason() {
      return rawDetails.reason
    },
    get event() {
      return rawDetails.event
    },
    get trigger() {
      return rawDetails.trigger
    },
    get isCanceled() {
      return rawDetails.isCanceled
    },
    get isPropagationAllowed() {
      return rawDetails.isPropagationAllowed
    },
    cancel() {
      rawDetails.cancel()
    },
    allowPropagation() {
      rawDetails.allowPropagation()
    },
    preventUnmountOnClose() {
      onPreventUnmountOnClose()
    },
  }
}

export function createOverlayRenderPlan(): OverlaySessionRenderPlan {
  return {
    activeSlots: new Map(),
    selectedNative: undefined,
  }
}

function resolveNativeTriggerElement(
  eventDetails?: AdaptiveOverlayChangeEventDetails,
): HTMLElement | null {
  if (isConnectedOverlayHTMLElement(eventDetails?.trigger)) {
    return eventDetails.trigger
  }
  if (
    typeof document !== "undefined" &&
    isConnectedOverlayHTMLElement(document.activeElement)
  ) {
    return document.activeElement
  }
  return null
}

/**
 * Stateful in-process coordinator owned by one `useAdaptiveOverlay` instance.
 *
 * Centralizes generation/completion tracking, persistent close observers,
 * stable keyed root-binding `actionsRef` slots, synchronous veto/trigger
 * resolution, the swap-stable `actionsRef` proxy, and persistent native-root
 * arbitration without mutating render-scoped snapshots.
 */
export function createOverlaySessionCoordinator<Payload>(
  sink: OverlaySessionSink<Payload>,
  initialOpen: boolean,
  initialTransitionGen: number,
) {
  const triggerRef: RefObject<HTMLElement | null> = createRef()
  const defaultActionsRef: RefObject<AdaptiveOverlayPrimitiveActions | null> =
    createRef()
  const closeObservers = new Set<CloseObserver>()
  const rootSlots: RootSlot[] = []

  let lastOpenTrigger: HTMLElement | null = null
  let pendingTriggerClick: OverlayPendingTriggerClick<Payload> | null = null
  let boundRoot: RootSlot | undefined = undefined
  let activeHostGen = 0
  let transitionGen = initialTransitionGen
  let completedTransitionGen = 0
  let pendingClose: { generation: number; root?: CloseObserver } | null = null
  let preventUnmountRequested = false
  let preventUnmountCommitted = false
  let effectiveOpen = initialOpen

  let onOpenChange: OverlayOpenChangeCallback | undefined = undefined
  let onOpenChangeComplete: ((open: boolean) => void) | undefined = undefined
  let isControlled = false
  let disabled = false
  let handle: AdaptiveOverlayHandleLike<Payload> | undefined = undefined
  let activeTriggerId: string | null = null

  function markPreventUnmount(): void {
    sink.setPreventUnmountActive(true)
  }

  function observeClose(callback: CloseObserver): () => void {
    closeObservers.add(callback)
    return () => {
      closeObservers.delete(callback)
    }
  }

  function notifyCloseObservers(): void {
    for (const callback of [...closeObservers]) {
      if (closeObservers.has(callback)) {
        callback(false)
      }
    }
  }

  function finishClose(complete?: CloseObserver): void {
    const closing = pendingClose
    if (!closing) return
    pendingClose = null
    completedTransitionGen = closing.generation
    preventUnmountRequested = false
    preventUnmountCommitted = false
    sink.setPreventUnmountActive(false)
    sink.clearExiting()
    notifyCloseObservers()
    ;(complete ?? closing.root)?.(false)
    onOpenChangeComplete?.(false)
  }

  function completeTransition(
    capturedHostGen: number,
    completedOpen: boolean,
    callerOnOpenChangeComplete?: (open: boolean) => void,
  ): void {
    if (capturedHostGen !== activeHostGen) {
      return
    }
    if (completedOpen !== effectiveOpen) {
      return
    }
    if (completedTransitionGen >= transitionGen) {
      return
    }
    if (!completedOpen) {
      finishClose(callerOnOpenChangeComplete)
      return
    }
    completedTransitionGen = transitionGen
    callerOnOpenChangeComplete?.(true)
    onOpenChangeComplete?.(true)
  }

  function createCompleteHandler(
    capturedHostGen: number,
    callerOnOpenChangeComplete?: (open: boolean) => void,
  ): OverlayCompleteHandler {
    function handler(open: boolean) {
      completeTransition(capturedHostGen, open, callerOnOpenChangeComplete)
    }
    handler.observeClose = observeClose
    return handler
  }

  function bindRoot(
    plan: OverlaySessionRenderPlan,
    complete: CloseObserver,
  ): RefObject<AdaptiveOverlayPrimitiveActions | null> {
    for (const slot of rootSlots) {
      const planned = plan.activeSlots.get(slot)
      if (planned === complete) {
        return slot.actions
      }
      if (planned === undefined && slot.complete === complete) {
        plan.activeSlots.set(slot, complete)
        return slot.actions
      }
    }
    for (const slot of rootSlots) {
      if (!plan.activeSlots.has(slot)) {
        plan.activeSlots.set(slot, complete)
        return slot.actions
      }
    }
    const created: RootSlot = {
      actions: createRef<AdaptiveOverlayPrimitiveActions>(),
      complete,
    }
    rootSlots.push(created)
    plan.activeSlots.set(created, complete)
    return created.actions
  }

  function commitRender(
    plan: OverlaySessionRenderPlan,
    snapshot: OverlaySessionCommitSnapshot<Payload>,
  ): void {
    for (const [slot, complete] of plan.activeSlots) {
      slot.complete = complete
    }
    activeHostGen = snapshot.hostGeneration
    onOpenChange = snapshot.onOpenChange
    onOpenChangeComplete = snapshot.onOpenChangeComplete
    isControlled = snapshot.isControlled
    disabled = snapshot.disabled
    handle = snapshot.handle
    activeTriggerId = snapshot.activeTriggerId

    const mountedRoot = rootSlots.find((slot) => slot.actions.current !== null)
    if (mountedRoot || !boundRoot?.actions.current) {
      boundRoot = mountedRoot
    }
    if (snapshot.effectiveOpen) {
      preventUnmountCommitted = false
    }
    if (transitionGen !== snapshot.transitionGeneration) {
      if (snapshot.effectiveOpen) {
        preventUnmountRequested = false
        // Reopening can interrupt a pending exit without a Surface Swap.
        finishClose()
      } else {
        pendingClose = {
          generation: snapshot.transitionGeneration,
          root: boundRoot?.complete ?? plan.selectedNative,
        }
        if (preventUnmountRequested) {
          preventUnmountRequested = false
          preventUnmountCommitted = true
          markPreventUnmount()
        }
      }
    }
    transitionGen = snapshot.transitionGeneration
    effectiveOpen = snapshot.effectiveOpen
  }

  function commitHostGeneration(nextHostGen: number): void {
    activeHostGen = nextHostGen
  }

  function attachTriggerElement(node: HTMLElement | null): () => void {
    triggerRef.current = node
    return () => {
      if (triggerRef.current === node) {
        triggerRef.current = null
      }
    }
  }

  function setLastOpenTrigger(element: HTMLElement | null): void {
    lastOpenTrigger = element
  }

  function getActiveTriggerElement(): HTMLElement | null {
    if (handle !== undefined && activeTriggerId !== null) {
      const registeredEl = handle.getTrigger(activeTriggerId)?.element
      if (isConnectedOverlayHTMLElement(registeredEl)) {
        return registeredEl
      }
    }
    return triggerRef.current
  }

  function getFinalFocusCandidates(): readonly (
    HTMLElement | null | undefined
  )[] {
    const byHandle =
      handle !== undefined && activeTriggerId !== null
        ? (handle.getTrigger(activeTriggerId)?.element ??
          (typeof document !== "undefined"
            ? document.getElementById(activeTriggerId)
            : null))
        : null
    return [byHandle, lastOpenTrigger, triggerRef.current] as const
  }

  function applyOpenChange(
    nextOpen: boolean,
    rawDetails?: AdaptiveOverlayChangeEventDetails,
    callerOnOpenChange?: OverlayOpenChangeCallback,
    triggerOverride?: AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload>,
    nativeTrigger?: HTMLElement | null,
  ): boolean {
    const pendingClick = pendingTriggerClick
    pendingTriggerClick = null
    if (disabled && nextOpen) {
      return false
    }

    let detailsPreventUnmountRequested = false
    const details = wrapOverlayChangeEventDetails(rawDetails, () => {
      detailsPreventUnmountRequested = true
    })
    callerOnOpenChange?.(nextOpen, details)
    if (!details.isCanceled) {
      onOpenChange?.(nextOpen, details)
    }
    if (details.isCanceled) {
      return false
    }

    if (
      !nextOpen &&
      effectiveOpen &&
      (detailsPreventUnmountRequested || preventUnmountRequested)
    ) {
      preventUnmountRequested = false
      preventUnmountCommitted = true
      rawDetails?.preventUnmountOnClose?.()
      markPreventUnmount()
    }

    const matchedPendingClick =
      nextOpen &&
      triggerOverride === undefined &&
      pendingClick !== null &&
      (details.trigger === undefined ||
        pendingClick.element === null ||
        details.trigger === pendingClick.element)
        ? pendingClick
        : null

    const openTriggerEl = isConnectedOverlayHTMLElement(details.trigger)
      ? details.trigger
      : matchedPendingClick !== null &&
          isConnectedOverlayHTMLElement(matchedPendingClick.element)
        ? matchedPendingClick.element
        : (nativeTrigger ?? null)

    if (nextOpen) {
      if (!effectiveOpen || details.reason !== "trigger-hover") {
        sink.setHoverOnly(details.reason === "trigger-hover")
      }
      const id =
        matchedPendingClick?.id ??
        handle?.findTriggerIdByElement(openTriggerEl) ??
        null
      const meta = triggerOverride ?? {
        activeTriggerId: id,
        openedWithoutTrigger: openTriggerEl === null && id === null,
        payload:
          matchedPendingClick?.payload ??
          (id !== null ? handle?.getTrigger(id)?.payload : undefined),
      }
      if (isControlled) {
        sink.setRequestedTrigger({
          element: openTriggerEl,
          meta,
          wasOpen: effectiveOpen,
        })
      } else {
        lastOpenTrigger = openTriggerEl
        activeTriggerId = meta.activeTriggerId
        if (handle) {
          handle.syncState({ open: true, ...meta })
        } else {
          sink.setInlineTriggerState(meta)
          sink.setUncontrolledOpen(true)
        }
      }
    } else if (!isControlled) {
      if (handle) {
        handle.syncState({ open: false })
      } else {
        sink.setUncontrolledOpen(false)
      }
    }

    if (!isControlled) {
      effectiveOpen = nextOpen
    }

    return true
  }

  function requestSyntheticClose(reason: string): void {
    applyOpenChange(false, createSyntheticOverlayDetails(reason))
  }

  function setOpen(nextOpen: boolean): void {
    if (effectiveOpen === nextOpen) {
      return
    }
    applyOpenChange(
      nextOpen,
      createSyntheticOverlayDetails("imperative-action"),
    )
  }

  function close(): void {
    setOpen(false)
  }

  function handleDefaultRootOpenChange(
    nextOpen: boolean,
    eventDetails?: AdaptiveOverlayChangeEventDetails,
  ): void {
    applyOpenChange(nextOpen, eventDetails)
  }

  function recordTriggerClick(
    event: MouseEvent<HTMLElement>,
    id: string | undefined,
    payload: Payload | undefined,
    triggerDisabled = false,
  ): void {
    if (event.defaultPrevented || disabled || triggerDisabled) {
      return
    }
    sink.setHoverOnly(false)
    pendingTriggerClick = {
      element: event.currentTarget,
      id,
      payload,
    }
  }

  function handleDefaultTriggerClick(event: MouseEvent<HTMLElement>): void {
    recordTriggerClick(event, undefined, undefined)
  }

  function getPrimitiveActions(): AdaptiveOverlayPrimitiveActions | null {
    return defaultActionsRef.current ?? boundRoot?.actions.current ?? null
  }

  const actions: AdaptiveOverlayActions = {
    close() {
      const primitive = getPrimitiveActions()
      if (primitive) {
        primitive.close()
        return
      }
      if (!effectiveOpen) {
        return
      }
      requestSyntheticClose("imperative-action")
    },
    preventUnmountOnClose() {
      if (effectiveOpen) {
        preventUnmountRequested = true
      }
    },
    unmount() {
      preventUnmountRequested = false
      preventUnmountCommitted = false
      sink.setPreventUnmountActive(false)
      getPrimitiveActions()?.unmount()
      if (!effectiveOpen) finishClose()
    },
  }

  function createHandleBridge(
    attachedHandle: AdaptiveOverlayHandleLike<Payload>,
  ): AdaptiveOverlayHandleRootBridgeLike<Payload> {
    return {
      open(nextTriggerId) {
        const registered =
          nextTriggerId !== null
            ? attachedHandle.getTrigger(nextTriggerId)
            : undefined
        applyOpenChange(
          true,
          createSyntheticOverlayDetails(
            "imperative-action",
            registered?.element ?? undefined,
          ),
          undefined,
          {
            activeTriggerId: nextTriggerId,
            openedWithoutTrigger: nextTriggerId === null,
            payload: nextTriggerId !== null ? registered?.payload : undefined,
          },
        )
      },
      openWithPayload(nextPayload) {
        applyOpenChange(
          true,
          createSyntheticOverlayDetails("imperative-action"),
          undefined,
          {
            activeTriggerId: null,
            openedWithoutTrigger: true,
            payload: nextPayload,
          },
        )
      },
      close() {
        requestSyntheticClose("imperative-action")
      },
    }
  }

  function buildNativeRootProps(
    plan: OverlaySessionRenderPlan,
    slotIdOrOverrides:
      string | AdaptiveOverlayNativeRootPropOverrides | undefined,
    ctx: NativeRootBuildContext,
  ): AdaptiveOverlayNativeRootProps {
    const overrides: AdaptiveOverlayNativeRootPropOverrides =
      typeof slotIdOrOverrides === "string"
        ? { slotId: slotIdOrOverrides }
        : (slotIdOrOverrides ?? {})
    const {
      slotId,
      active: activeOverride,
      onOpenChange: callerOnOpenChange,
      onOpenChangeComplete: callerOnOpenChangeComplete,
      open: _ignoredOpen,
      modal: _ignoredModal,
      actionsRef: _ignoredActionsRef,
      ...rest
    } = overrides as Record<string, unknown> &
      AdaptiveOverlayNativeRootPropOverrides

    const isNativeActive = activeOverride ?? ctx.isDefaultNativeActive
    const isSlotSelected =
      slotId === undefined || ctx.activeTriggerId === slotId
    const nativeOpen = isNativeActive && ctx.effectiveOpen && isSlotSelected
    if (isNativeActive && isSlotSelected && callerOnOpenChangeComplete) {
      plan.selectedNative = callerOnOpenChangeComplete
    }
    const capturedHostGen = ctx.hostGeneration

    const makeSlotOverride = () => {
      if (slotId === undefined) {
        return undefined
      }
      const registered = handle?.getTrigger(slotId)
      return {
        activeTriggerId: slotId,
        openedWithoutTrigger: false,
        payload: registered?.payload,
      }
    }

    function nativeComplete(completedOpen: boolean) {
      if (!isNativeActive) {
        return
      }
      if (slotId !== undefined && activeTriggerId !== slotId) {
        return
      }
      completeTransition(
        capturedHostGen,
        completedOpen,
        callerOnOpenChangeComplete,
      )
    }
    nativeComplete.observeClose = observeClose

    return {
      ...rest,
      open: nativeOpen,
      ...(ctx.includeRootModal ? { modal: ctx.resolvedModal === true } : {}),
      ...(nativeOpen ? { actionsRef: defaultActionsRef } : {}),
      onOpenChange(
        nextOpen: boolean,
        eventDetails?: AdaptiveOverlayChangeEventDetails,
      ) {
        if (!isNativeActive) {
          if (!nextOpen) {
            return
          }
          const triggerEl = resolveNativeTriggerElement(eventDetails)
          // The departing Menubar may request an opening as Base UI
          // restores focus to the accepted trigger after Drawer dismissal.
          if (
            eventDetails?.reason === "trigger-focus" &&
            !effectiveOpen &&
            triggerEl !== null &&
            triggerEl === lastOpenTrigger
          ) {
            eventDetails.cancel()
            return
          }
          const redirectedDetails = createSyntheticOverlayDetails(
            eventDetails?.reason ?? "trigger-press",
            triggerEl ?? undefined,
          )
          applyOpenChange(
            true,
            redirectedDetails,
            callerOnOpenChange,
            makeSlotOverride(),
          )
          eventDetails?.cancel?.()
          return
        }

        if (nextOpen) {
          applyOpenChange(
            true,
            eventDetails,
            callerOnOpenChange,
            makeSlotOverride(),
            resolveNativeTriggerElement(eventDetails),
          )
          return
        }

        if (slotId !== undefined) {
          if (
            eventDetails?.reason === "sibling-open" ||
            activeTriggerId !== slotId
          ) {
            return
          }
          // The Menubar trigger checks blur after focus can already have
          // moved into a portaled submenu outside its original popup.
          const content = ctx.contentRef.current
          if (
            eventDetails?.reason === "trigger-focus" &&
            content?.contains(content.ownerDocument.activeElement)
          ) {
            eventDetails.cancel()
            return
          }
        }
        applyOpenChange(false, eventDetails, callerOnOpenChange)
      },
      onOpenChangeComplete: nativeComplete,
    } as AdaptiveOverlayNativeRootProps
  }

  return {
    triggerRef,
    defaultActionsRef,
    actions,
    hasPreventUnmount: () => preventUnmountCommitted,
    observeClose,
    finishClose,
    completeTransition,
    createCompleteHandler,
    bindRoot,
    commitRender,
    commitHostGeneration,
    attachTriggerElement,
    setLastOpenTrigger,
    getActiveTriggerElement,
    getFinalFocusCandidates,
    applyOpenChange,
    requestSyntheticClose,
    setOpen,
    close,
    handleDefaultRootOpenChange,
    recordTriggerClick,
    handleDefaultTriggerClick,
    createHandleBridge,
    buildNativeRootProps,
  }
}
