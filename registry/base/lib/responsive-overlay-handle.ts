"use client"

import { useSyncExternalStore, type ReactNode } from "react"

import type { EdgeDirection } from "@/lib/responsive-engine"

export interface ResponsiveOverlayHandleSnapshot<Payload = unknown> {
  readonly open: boolean
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
  readonly activeSurface: string | null
  readonly activeEdge: EdgeDirection | null
  readonly triggerCount: number
}

export interface ResponsiveOverlayTriggerEntry<Payload = unknown> {
  readonly payload: Payload | undefined
  readonly element: HTMLElement | null
}

export interface ResponsiveOverlayPendingOpenIntent<Payload = unknown> {
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
  readonly payload: Payload | undefined
}

export interface ResponsiveOverlayHandleRootBridge<Payload = unknown> {
  readonly open: (triggerId: string | null) => boolean
  readonly openWithPayload: (payload: Payload) => boolean
  readonly close: () => boolean
}

export type ResponsiveOverlayPayloadRenderFn<Payload = unknown> = (arg: {
  readonly payload: Payload | undefined
}) => ReactNode

export interface ResponsiveOverlayHandle<Payload = unknown> {
  /**
   * Opens the overlay, optionally associating it with a detached trigger id
   * (or `null` to open without a trigger).
   */
  open(triggerId: string | null): void
  /**
   * Opens the overlay with a typed payload without associating a trigger.
   */
  openWithPayload(payload: Payload): void
  /**
   * Closes the overlay.
   */
  close(): void
  /**
   * Whether the overlay is currently open.
   */
  readonly isOpen: boolean
  /**
   * Subscribes to store snapshot updates (`useSyncExternalStore` compatible).
   */
  subscribe(listener: () => void): () => void
  /**
   * Returns the current frozen client snapshot.
   */
  getSnapshot(): ResponsiveOverlayHandleSnapshot<Payload>
  /**
   * Returns the deterministic closed SSR snapshot.
   */
  getServerSnapshot(): ResponsiveOverlayHandleSnapshot<Payload>
  /**
   * Lazily allocates and caches a private per-Surface primitive handle via a
   * caller-supplied factory, keeping this module free of static Base UI imports.
   */
  getPrimitiveHandle<THandle>(key: string, factory: () => THandle): THandle
  /**
   * Records the currently mounted Surface key (and optional Edge Direction)
   * so detached triggers stay in sync.
   */
  setActiveSurface(surface: string | null, edge?: EdgeDirection | null): void
  /**
   * Synchronizes state transitions initiated by the mounted overlay root.
   */
  syncState(
    next: Partial<
      Omit<
        ResponsiveOverlayHandleSnapshot<Payload>,
        "activeSurface" | "activeEdge" | "triggerCount"
      >
    >,
  ): void
  /**
   * Registers a detached trigger's payload and DOM element by trigger id.
   * Returns an idempotent cleanup function safe across remounts.
   */
  registerTrigger(
    triggerId: string,
    entry: Partial<ResponsiveOverlayTriggerEntry<Payload>>,
  ): () => void
  /**
   * Looks up a registered detached trigger entry by id.
   */
  getTrigger(
    triggerId: string,
  ): ResponsiveOverlayTriggerEntry<Payload> | undefined
  /**
   * Lists currently registered detached trigger ids.
   */
  getTriggerIds(): readonly string[]
  /**
   * Resolves a registered trigger id from a DOM element reference.
   */
  findTriggerIdByElement(element: Element | null | undefined): string | null
  /**
   * Attaches the mounted overlay root's imperative bridge so `open`,
   * `openWithPayload`, and `close` flow through the active primitive's
   * `onOpenChange` / `details.cancel()` lifecycle.
   */
  attachRoot(bridge: ResponsiveOverlayHandleRootBridge<Payload>): () => void
  /**
   * Reads the transient pending imperative intent (if an imperative `open` or
   * `openWithPayload` call is currently executing).
   */
  getPendingOpenIntent():
    ResponsiveOverlayPendingOpenIntent<Payload> | undefined
}

const EMPTY_HANDLE_SNAPSHOT: ResponsiveOverlayHandleSnapshot<never> =
  Object.freeze({
    open: false,
    payload: undefined,
    activeTriggerId: null,
    openedWithoutTrigger: false,
    activeSurface: null,
    activeEdge: null,
    triggerCount: 0,
  })

function noop(): void {}

function noopSubscribe(): () => void {
  return noop
}

function getEmptySnapshot<Payload>(): ResponsiveOverlayHandleSnapshot<Payload> {
  return EMPTY_HANDLE_SNAPSHOT
}

function snapshotsEqual<Payload>(
  a: ResponsiveOverlayHandleSnapshot<Payload>,
  b: ResponsiveOverlayHandleSnapshot<Payload>,
): boolean {
  return (
    a.open === b.open &&
    Object.is(a.payload, b.payload) &&
    a.activeTriggerId === b.activeTriggerId &&
    a.openedWithoutTrigger === b.openedWithoutTrigger &&
    a.activeSurface === b.activeSurface &&
    a.activeEdge === b.activeEdge &&
    a.triggerCount === b.triggerCount
  )
}

/**
 * Creates a lightweight external store coordinating detached triggers, typed
 * payloads, and lazy per-Surface Base UI primitive handles across live
 * Breakpoint Surface swaps with zero overhead when unused.
 */
export function createResponsiveOverlayHandle<
  Payload = unknown,
>(): ResponsiveOverlayHandle<Payload> {
  const serverSnapshot: ResponsiveOverlayHandleSnapshot<Payload> =
    Object.freeze({
      open: false,
      payload: undefined,
      activeTriggerId: null,
      openedWithoutTrigger: false,
      activeSurface: null,
      activeEdge: null,
      triggerCount: 0,
    })

  let snapshot: ResponsiveOverlayHandleSnapshot<Payload> = serverSnapshot
  const listeners = new Set<() => void>()
  const primitiveHandles = new Map<string, unknown>()
  const triggers = new Map<string, ResponsiveOverlayTriggerEntry<Payload>>()
  const attachedRoots: ResponsiveOverlayHandleRootBridge<Payload>[] = []
  let pendingOpenIntent: ResponsiveOverlayPendingOpenIntent<Payload> | undefined

  function commit(
    patch: Partial<ResponsiveOverlayHandleSnapshot<Payload>>,
  ): void {
    const next: ResponsiveOverlayHandleSnapshot<Payload> = Object.freeze({
      open: patch.open !== undefined ? patch.open : snapshot.open,
      payload: "payload" in patch ? patch.payload : snapshot.payload,
      activeTriggerId:
        patch.activeTriggerId !== undefined
          ? patch.activeTriggerId
          : snapshot.activeTriggerId,
      openedWithoutTrigger:
        patch.openedWithoutTrigger !== undefined
          ? patch.openedWithoutTrigger
          : snapshot.openedWithoutTrigger,
      activeSurface:
        patch.activeSurface !== undefined
          ? patch.activeSurface
          : snapshot.activeSurface,
      activeEdge:
        patch.activeEdge !== undefined ? patch.activeEdge : snapshot.activeEdge,
      triggerCount:
        patch.triggerCount !== undefined
          ? patch.triggerCount
          : snapshot.triggerCount,
    })

    if (snapshotsEqual(snapshot, next)) {
      return
    }

    snapshot = next
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  function getActiveRootBridge():
    ResponsiveOverlayHandleRootBridge<Payload> | undefined {
    return attachedRoots[attachedRoots.length - 1]
  }

  const handle: ResponsiveOverlayHandle<Payload> = {
    open(triggerId: string | null): void {
      const registered =
        triggerId !== null ? triggers.get(triggerId) : undefined
      const intent: ResponsiveOverlayPendingOpenIntent<Payload> = {
        activeTriggerId: triggerId,
        openedWithoutTrigger: triggerId === null,
        payload: triggerId !== null ? registered?.payload : undefined,
      }

      const bridge = getActiveRootBridge()
      if (bridge !== undefined) {
        pendingOpenIntent = intent
        try {
          if (bridge.open(triggerId)) {
            return
          }
        } finally {
          pendingOpenIntent = undefined
        }
      }

      commit({
        open: true,
        activeTriggerId: intent.activeTriggerId,
        openedWithoutTrigger: intent.openedWithoutTrigger,
        payload: intent.payload,
      })
    },

    openWithPayload(payload: Payload): void {
      const intent: ResponsiveOverlayPendingOpenIntent<Payload> = {
        activeTriggerId: null,
        openedWithoutTrigger: true,
        payload,
      }

      const bridge = getActiveRootBridge()
      if (bridge !== undefined) {
        pendingOpenIntent = intent
        try {
          if (bridge.openWithPayload(payload)) {
            return
          }
        } finally {
          pendingOpenIntent = undefined
        }
      }

      commit({
        open: true,
        activeTriggerId: null,
        openedWithoutTrigger: true,
        payload,
      })
    },

    close(): void {
      const bridge = getActiveRootBridge()
      if (bridge !== undefined) {
        if (bridge.close()) {
          return
        }
      }

      commit({
        open: false,
      })
    },

    get isOpen(): boolean {
      return snapshot.open
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    getSnapshot(): ResponsiveOverlayHandleSnapshot<Payload> {
      return snapshot
    },

    getServerSnapshot(): ResponsiveOverlayHandleSnapshot<Payload> {
      return serverSnapshot
    },

    getPrimitiveHandle<THandle>(key: string, factory: () => THandle): THandle {
      if (primitiveHandles.has(key)) {
        return primitiveHandles.get(key) as THandle
      }
      const created = factory()
      primitiveHandles.set(key, created)
      return created
    },

    setActiveSurface(
      surface: string | null,
      edge: EdgeDirection | null = null,
    ): void {
      commit({
        activeSurface: surface,
        activeEdge: surface === null ? null : edge,
      })
    },

    syncState(
      next: Partial<
        Omit<
          ResponsiveOverlayHandleSnapshot<Payload>,
          "activeSurface" | "activeEdge" | "triggerCount"
        >
      >,
    ): void {
      commit(next)
    },

    registerTrigger(
      triggerId: string,
      entry: Partial<ResponsiveOverlayTriggerEntry<Payload>>,
    ): () => void {
      const previous = triggers.get(triggerId)
      const record: ResponsiveOverlayTriggerEntry<Payload> = {
        payload: "payload" in entry ? entry.payload : previous?.payload,
        element:
          "element" in entry
            ? (entry.element ?? null)
            : (previous?.element ?? null),
      }
      triggers.set(triggerId, record)
      if (triggers.size !== snapshot.triggerCount) {
        commit({ triggerCount: triggers.size })
      }

      return () => {
        if (triggers.get(triggerId) === record) {
          triggers.delete(triggerId)
          if (triggers.size !== snapshot.triggerCount) {
            commit({ triggerCount: triggers.size })
          }
        }
      }
    },

    getTrigger(
      triggerId: string,
    ): ResponsiveOverlayTriggerEntry<Payload> | undefined {
      return triggers.get(triggerId)
    },

    getTriggerIds(): readonly string[] {
      return Array.from(triggers.keys())
    },

    findTriggerIdByElement(element: Element | null | undefined): string | null {
      if (element == null) {
        return null
      }
      for (const [id, entry] of triggers) {
        if (entry.element === element) {
          return id
        }
      }
      if (element.id.length > 0 && triggers.has(element.id)) {
        return element.id
      }
      return null
    },

    attachRoot(bridge: ResponsiveOverlayHandleRootBridge<Payload>): () => void {
      attachedRoots.push(bridge)
      return () => {
        const index = attachedRoots.lastIndexOf(bridge)
        if (index !== -1) {
          attachedRoots.splice(index, 1)
        }
      }
    },

    getPendingOpenIntent():
      ResponsiveOverlayPendingOpenIntent<Payload> | undefined {
      return pendingOpenIntent
    },
  }

  return handle
}

/**
 * Subscribes a React component to a `ResponsiveOverlayHandle` snapshot via
 * `useSyncExternalStore`. Incurs zero subscriptions or allocations when
 * `handle` is `undefined`.
 */
export function useResponsiveOverlayHandleSnapshot<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
): ResponsiveOverlayHandleSnapshot<Payload> {
  return useSyncExternalStore(
    handle !== undefined ? handle.subscribe : noopSubscribe,
    handle !== undefined ? handle.getSnapshot : getEmptySnapshot<Payload>,
    handle !== undefined ? handle.getServerSnapshot : getEmptySnapshot<Payload>,
  )
}
