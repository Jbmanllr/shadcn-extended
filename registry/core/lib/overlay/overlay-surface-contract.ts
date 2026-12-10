import type { RefObject } from "react"

import type {
  DrawerSwipeDirection,
  EdgeDirection,
} from "@/lib/responsive-engine"

export interface OverlaySurfaceChangeEventDetails {
  readonly reason: string
  readonly event: Event
  cancel(): void
  allowPropagation(): void
  readonly isCanceled: boolean
  readonly isPropagationAllowed: boolean
  readonly preventUnmountOnClose?: (() => void) | undefined
  readonly trigger?: Element | undefined
}

export interface SyntheticOverlayChangeEventDetails<
  TReason extends string = "none",
  TEvent extends Event = Event,
> extends OverlaySurfaceChangeEventDetails {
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
  readonly onPreventUnmountOnClose?: (() => void) | undefined
}

/**
 * Canonical synthetic Base UI `ChangeEventDetails` factory shared across
 * imperative close, keyboard shortcuts, drill-down, and custom-surface dismiss paths.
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
  const onPreventUnmountOnClose = options?.onPreventUnmountOnClose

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
    preventUnmountOnClose() {
      onPreventUnmountOnClose?.()
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

export interface AdaptiveOverlaySurfaceSnapshot {
  readonly activeSurface: string | null
  readonly activeEdge: EdgeDirection | null
}

/**
 * Structural handle interfaces declared inline inside `overlay-surface-contract.ts`
 * (zero `import` or `import type` from `@/lib/adaptive-handle`) so consumers
 * that omit `createAdaptiveOverlayHandle` bundle literal `0 B` and write `0`
 * unused handle files to disk.
 */
export interface AdaptiveOverlayHandleStateSnapshotLike<Payload = unknown> {
  readonly open: boolean
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface AdaptiveOverlayHandleTriggerMetaSnapshotLike<
  Payload = unknown,
> {
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface AdaptiveOverlayHandleRootBridgeLike<Payload = unknown> {
  readonly open: (triggerId: string | null) => boolean
  readonly openWithPayload: (payload: Payload) => boolean
  readonly close: () => boolean
}

export interface AdaptiveOverlayHandleLike<Payload = unknown> {
  open(triggerId: string | null): void
  openWithPayload(payload: Payload): void
  close(): void
  readonly isOpen: boolean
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
  getTriggerIds(): readonly string[]
  findTriggerIdByElement(element: Element | null | undefined): string | null
  attachRoot(bridge: AdaptiveOverlayHandleRootBridgeLike<Payload>): () => void
  getPendingOpenIntent():
    | {
        readonly activeTriggerId: string | null
        readonly openedWithoutTrigger: boolean
        readonly payload: Payload | undefined
      }
    | undefined
}

export interface AdaptiveOverlaySurfaceHandleLike<
  Payload = unknown,
> extends AdaptiveOverlayHandleLike<Payload> {
  readonly subscribeSurface?: ((listener: () => void) => () => void) | undefined
  readonly getSurfaceSnapshot?:
    (() => AdaptiveOverlaySurfaceSnapshot) | undefined
  readonly getServerSurfaceSnapshot?:
    (() => AdaptiveOverlaySurfaceSnapshot) | undefined
  readonly getPrimitiveHandle?:
    (<THandle>(key: string, factory: () => THandle) => THandle) | undefined
}

export type OverlaySurfaceFinalFocusInteractionType =
  "mouse" | "touch" | "pen" | "keyboard" | ""

export type OverlaySurfaceFinalFocus =
  | boolean
  | RefObject<HTMLElement | null>
  | ((
      closeType: OverlaySurfaceFinalFocusInteractionType,
    ) => boolean | HTMLElement | null | void)
  | undefined

/**
 * Maps a domain Edge Direction (`"bottom" | "top" | "left" | "right"`) to
 * Base UI stock `Drawer`'s `swipeDirection` (`"down" | "up" | "left" | "right"`).
 */
export function edgeToDrawerSwipeDirection(
  edge: EdgeDirection | undefined,
): DrawerSwipeDirection {
  switch (edge) {
    case "top":
      return "up"
    case "left":
      return "left"
    case "right":
      return "right"
    default:
      return "down"
  }
}

export function isVerticalEdge(edge: EdgeDirection | undefined): boolean {
  return edge === "bottom" || edge === "top"
}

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

export function resolveOverlayFinalFocusTarget(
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
