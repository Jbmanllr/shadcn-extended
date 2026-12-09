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

export interface ResponsiveOverlayHandleSurfaceSnapshot {
  readonly activeSurface: string | null
  readonly activeEdge: EdgeDirection | null
}

export interface ResponsiveOverlayHandleStateSnapshot<Payload = unknown> {
  readonly open: boolean
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface ResponsiveOverlayHandleTriggerMetaSnapshot<Payload = unknown> {
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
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
  open(triggerId: string | null): void
  openWithPayload(payload: Payload): void
  close(): void
  readonly isOpen: boolean
  subscribe(listener: () => void): () => void
  getSnapshot(): ResponsiveOverlayHandleSnapshot<Payload>
  getServerSnapshot(): ResponsiveOverlayHandleSnapshot<Payload>
  subscribeSurface(listener: () => void): () => void
  getSurfaceSnapshot(): ResponsiveOverlayHandleSurfaceSnapshot
  getServerSurfaceSnapshot(): ResponsiveOverlayHandleSurfaceSnapshot
  subscribeState(listener: () => void): () => void
  getStateSnapshot(): ResponsiveOverlayHandleStateSnapshot<Payload>
  getServerStateSnapshot(): ResponsiveOverlayHandleStateSnapshot<Payload>
  subscribeTriggerMeta(listener: () => void): () => void
  getTriggerMetaSnapshot(): ResponsiveOverlayHandleTriggerMetaSnapshot<Payload>
  getServerTriggerMetaSnapshot(): ResponsiveOverlayHandleTriggerMetaSnapshot<Payload>
  /** Lazily caches a per-Surface primitive handle so this module stays free of static Base UI imports. */
  getPrimitiveHandle<THandle>(key: string, factory: () => THandle): THandle
  setActiveSurface(surface: string | null, edge?: EdgeDirection | null): void
  syncState(
    next: Partial<
      Omit<
        ResponsiveOverlayHandleSnapshot<Payload>,
        "activeSurface" | "activeEdge" | "triggerCount"
      >
    >,
  ): void
  registerTrigger(
    triggerId: string,
    entry: Partial<ResponsiveOverlayTriggerEntry<Payload>>,
  ): () => void
  getTrigger(
    triggerId: string,
  ): ResponsiveOverlayTriggerEntry<Payload> | undefined
  getTriggerIds(): readonly string[]
  findTriggerIdByElement(element: Element | null | undefined): string | null
  /** Routes imperative `open`/`openWithPayload`/`close` through the mounted root's `onOpenChange` lifecycle. */
  attachRoot(bridge: ResponsiveOverlayHandleRootBridge<Payload>): () => void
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

const EMPTY_SURFACE_SNAPSHOT: ResponsiveOverlayHandleSurfaceSnapshot =
  Object.freeze({
    activeSurface: null,
    activeEdge: null,
  })

const EMPTY_STATE_SNAPSHOT: ResponsiveOverlayHandleStateSnapshot<never> =
  Object.freeze({
    open: false,
    payload: undefined,
    activeTriggerId: null,
    openedWithoutTrigger: false,
  })

const EMPTY_TRIGGER_META_SNAPSHOT: ResponsiveOverlayHandleTriggerMetaSnapshot<never> =
  Object.freeze({
    payload: undefined,
    activeTriggerId: null,
    openedWithoutTrigger: false,
  })

function noop(): void {}

function noopSubscribe(): () => void {
  return noop
}

function getEmptySnapshot<Payload>(): ResponsiveOverlayHandleSnapshot<Payload> {
  return EMPTY_HANDLE_SNAPSHOT
}

function getEmptySurfaceSnapshot(): ResponsiveOverlayHandleSurfaceSnapshot {
  return EMPTY_SURFACE_SNAPSHOT
}

function getEmptyStateSnapshot<
  Payload,
>(): ResponsiveOverlayHandleStateSnapshot<Payload> {
  return EMPTY_STATE_SNAPSHOT
}

function getEmptyTriggerMetaSnapshot<
  Payload,
>(): ResponsiveOverlayHandleTriggerMetaSnapshot<Payload> {
  return EMPTY_TRIGGER_META_SNAPSHOT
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

export function createResponsiveOverlayHandle<
  Payload = unknown,
>(): ResponsiveOverlayHandle<Payload> {
  const serverSnapshot: ResponsiveOverlayHandleSnapshot<Payload> =
    EMPTY_HANDLE_SNAPSHOT
  const serverSurfaceSnapshot: ResponsiveOverlayHandleSurfaceSnapshot =
    EMPTY_SURFACE_SNAPSHOT
  const serverStateSnapshot: ResponsiveOverlayHandleStateSnapshot<Payload> =
    EMPTY_STATE_SNAPSHOT
  const serverTriggerMetaSnapshot: ResponsiveOverlayHandleTriggerMetaSnapshot<Payload> =
    EMPTY_TRIGGER_META_SNAPSHOT

  let snapshot: ResponsiveOverlayHandleSnapshot<Payload> = serverSnapshot
  let surfaceSnapshot: ResponsiveOverlayHandleSurfaceSnapshot =
    serverSurfaceSnapshot
  let stateSnapshot: ResponsiveOverlayHandleStateSnapshot<Payload> =
    serverStateSnapshot
  let triggerMetaSnapshot: ResponsiveOverlayHandleTriggerMetaSnapshot<Payload> =
    serverTriggerMetaSnapshot
  const listeners = new Set<() => void>()
  const surfaceListeners = new Set<() => void>()
  const stateListeners = new Set<() => void>()
  const triggerMetaListeners = new Set<() => void>()
  const primitiveHandles = new Map<string, unknown>()
  const triggers = new Map<string, ResponsiveOverlayTriggerEntry<Payload>>()
  const attachedRoots: ResponsiveOverlayHandleRootBridge<Payload>[] = []
  let pendingOpenIntent: ResponsiveOverlayPendingOpenIntent<Payload> | undefined

  function notifyListeners(targetListeners: Set<() => void>): void {
    for (const listener of [...targetListeners]) {
      if (targetListeners.has(listener)) {
        listener()
      }
    }
  }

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

    const surfaceChanged =
      next.activeSurface !== snapshot.activeSurface ||
      next.activeEdge !== snapshot.activeEdge
    const triggerMetaChanged =
      !Object.is(next.payload, snapshot.payload) ||
      next.activeTriggerId !== snapshot.activeTriggerId ||
      next.openedWithoutTrigger !== snapshot.openedWithoutTrigger
    const stateChanged = next.open !== snapshot.open || triggerMetaChanged

    snapshot = next

    if (surfaceChanged) {
      surfaceSnapshot = Object.freeze({
        activeSurface: next.activeSurface,
        activeEdge: next.activeEdge,
      })
    }

    if (stateChanged) {
      stateSnapshot = Object.freeze({
        open: next.open,
        payload: next.payload,
        activeTriggerId: next.activeTriggerId,
        openedWithoutTrigger: next.openedWithoutTrigger,
      })
    }

    if (triggerMetaChanged) {
      triggerMetaSnapshot = Object.freeze({
        payload: next.payload,
        activeTriggerId: next.activeTriggerId,
        openedWithoutTrigger: next.openedWithoutTrigger,
      })
    }

    notifyListeners(listeners)
    if (surfaceChanged) {
      notifyListeners(surfaceListeners)
    }
    if (stateChanged) {
      notifyListeners(stateListeners)
    }
    if (triggerMetaChanged) {
      notifyListeners(triggerMetaListeners)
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

    subscribeSurface(listener: () => void): () => void {
      surfaceListeners.add(listener)
      return () => {
        surfaceListeners.delete(listener)
      }
    },

    getSurfaceSnapshot(): ResponsiveOverlayHandleSurfaceSnapshot {
      return surfaceSnapshot
    },

    getServerSurfaceSnapshot(): ResponsiveOverlayHandleSurfaceSnapshot {
      return serverSurfaceSnapshot
    },

    subscribeState(listener: () => void): () => void {
      stateListeners.add(listener)
      return () => {
        stateListeners.delete(listener)
      }
    },

    getStateSnapshot(): ResponsiveOverlayHandleStateSnapshot<Payload> {
      return stateSnapshot
    },

    getServerStateSnapshot(): ResponsiveOverlayHandleStateSnapshot<Payload> {
      return serverStateSnapshot
    },

    subscribeTriggerMeta(listener: () => void): () => void {
      triggerMetaListeners.add(listener)
      return () => {
        triggerMetaListeners.delete(listener)
      }
    },

    getTriggerMetaSnapshot(): ResponsiveOverlayHandleTriggerMetaSnapshot<Payload> {
      return triggerMetaSnapshot
    },

    getServerTriggerMetaSnapshot(): ResponsiveOverlayHandleTriggerMetaSnapshot<Payload> {
      return serverTriggerMetaSnapshot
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
      const countChanged = triggers.size !== snapshot.triggerCount
      const shouldSyncActivePayload =
        snapshot.activeTriggerId === triggerId &&
        !snapshot.openedWithoutTrigger &&
        !Object.is(snapshot.payload, record.payload)
      if (countChanged || shouldSyncActivePayload) {
        commit({
          ...(countChanged ? { triggerCount: triggers.size } : {}),
          ...(shouldSyncActivePayload ? { payload: record.payload } : {}),
        })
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

/**
 * Subscribes a detached trigger to only `{ activeSurface, activeEdge }` on a
 * `ResponsiveOverlayHandle`, preventing `O(N²)` bulk mount storms and `O(N)`
 * unrelated trigger re-renders on open/close/payload updates.
 */
export function useResponsiveOverlayHandleSurface<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
): ResponsiveOverlayHandleSurfaceSnapshot {
  return useSyncExternalStore(
    handle !== undefined ? handle.subscribeSurface : noopSubscribe,
    handle !== undefined ? handle.getSurfaceSnapshot : getEmptySurfaceSnapshot,
    handle !== undefined
      ? handle.getServerSurfaceSnapshot
      : getEmptySurfaceSnapshot,
  )
}

/**
 * Subscribes an overlay root to `{ open, payload, activeTriggerId, openedWithoutTrigger }`
 * without re-rendering on `triggerCount` or `activeSurface`/`activeEdge` updates.
 */
export function useResponsiveOverlayHandleState<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
): ResponsiveOverlayHandleStateSnapshot<Payload> {
  return useSyncExternalStore(
    handle !== undefined ? handle.subscribeState : noopSubscribe,
    handle !== undefined
      ? handle.getStateSnapshot
      : getEmptyStateSnapshot<Payload>,
    handle !== undefined
      ? handle.getServerStateSnapshot
      : getEmptyStateSnapshot<Payload>,
  )
}

/**
 * Subscribes a controlled overlay root strictly to `{ payload, activeTriggerId,
 * openedWithoutTrigger }` (excluding `open`) so echoing controlled `open` into
 * `handle.syncState({ open })` never triggers a redundant self-re-render commit.
 */
export function useResponsiveOverlayHandleTriggerMeta<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
): ResponsiveOverlayHandleTriggerMetaSnapshot<Payload> {
  return useSyncExternalStore(
    handle !== undefined ? handle.subscribeTriggerMeta : noopSubscribe,
    handle !== undefined
      ? handle.getTriggerMetaSnapshot
      : getEmptyTriggerMetaSnapshot<Payload>,
    handle !== undefined
      ? handle.getServerTriggerMetaSnapshot
      : getEmptyTriggerMetaSnapshot<Payload>,
  )
}
