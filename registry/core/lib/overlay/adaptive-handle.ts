"use client"

import { useSyncExternalStore, type ReactNode } from "react"

import { subscribeNoop, type EdgeDirection } from "@/lib/runtime-primitives"

export interface AdaptiveOverlayHandleSnapshot<Payload = unknown> {
  readonly open: boolean
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
  readonly activeSurface: string | null
  readonly activeEdge: EdgeDirection | null
  readonly triggerCount: number
}

export interface AdaptiveOverlayHandleSurfaceSnapshot {
  readonly activeSurface: string | null
  readonly activeEdge: EdgeDirection | null
}

export interface AdaptiveOverlayHandleStateSnapshot<Payload = unknown> {
  readonly open: boolean
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface AdaptiveOverlayHandleTriggerMetaSnapshot<Payload = unknown> {
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface AdaptiveOverlayTriggerEntry<Payload = unknown> {
  readonly payload: Payload | undefined
  readonly element: HTMLElement | null
}

export interface AdaptiveOverlayPendingOpenIntent<Payload = unknown> {
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
  readonly payload: Payload | undefined
}

export interface AdaptiveOverlayHandleRootBridge<Payload = unknown> {
  readonly open: (triggerId: string | null) => boolean
  readonly openWithPayload: (payload: Payload) => boolean
  readonly close: () => boolean
}

export type AdaptiveOverlayPayloadRenderFn<Payload = unknown> = (arg: {
  readonly payload: Payload | undefined
}) => ReactNode

export interface AdaptiveOverlayHandle<Payload = unknown> {
  open(triggerId: string | null): void
  openWithPayload(payload: Payload): void
  close(): void
  readonly isOpen: boolean
  subscribe(listener: () => void): () => void
  getSnapshot(): AdaptiveOverlayHandleSnapshot<Payload>
  getServerSnapshot(): AdaptiveOverlayHandleSnapshot<Payload>
  subscribeSurface(listener: () => void): () => void
  getSurfaceSnapshot(): AdaptiveOverlayHandleSurfaceSnapshot
  getServerSurfaceSnapshot(): AdaptiveOverlayHandleSurfaceSnapshot
  subscribeState(listener: () => void): () => void
  getStateSnapshot(): AdaptiveOverlayHandleStateSnapshot<Payload>
  getServerStateSnapshot(): AdaptiveOverlayHandleStateSnapshot<Payload>
  subscribeTriggerMeta(listener: () => void): () => void
  getTriggerMetaSnapshot(): AdaptiveOverlayHandleTriggerMetaSnapshot<Payload>
  getServerTriggerMetaSnapshot(): AdaptiveOverlayHandleTriggerMetaSnapshot<Payload>
  /** Lazily caches a per-Surface primitive handle so this module stays free of static Base UI imports. */
  getPrimitiveHandle<THandle>(key: string, factory: () => THandle): THandle
  setActiveSurface(surface: string | null, edge?: EdgeDirection | null): void
  syncState(
    next: Partial<
      Omit<
        AdaptiveOverlayHandleSnapshot<Payload>,
        "activeSurface" | "activeEdge" | "triggerCount"
      >
    >,
  ): void
  registerTrigger(
    triggerId: string,
    entry: Partial<AdaptiveOverlayTriggerEntry<Payload>>,
  ): () => void
  getTrigger(
    triggerId: string,
  ): AdaptiveOverlayTriggerEntry<Payload> | undefined
  getTriggerIds(): readonly string[]
  findTriggerIdByElement(element: Element | null | undefined): string | null
  /** Routes imperative `open`/`openWithPayload`/`close` through the mounted root's `onOpenChange` lifecycle. */
  attachRoot(bridge: AdaptiveOverlayHandleRootBridge<Payload>): () => void
  getPendingOpenIntent(): AdaptiveOverlayPendingOpenIntent<Payload> | undefined
}

const EMPTY_HANDLE_SNAPSHOT: AdaptiveOverlayHandleSnapshot<never> =
  Object.freeze({
    open: false,
    payload: undefined,
    activeTriggerId: null,
    openedWithoutTrigger: false,
    activeSurface: null,
    activeEdge: null,
    triggerCount: 0,
  })

const EMPTY_SURFACE_SNAPSHOT: AdaptiveOverlayHandleSurfaceSnapshot =
  Object.freeze({
    activeSurface: null,
    activeEdge: null,
  })

const EMPTY_STATE_SNAPSHOT: AdaptiveOverlayHandleStateSnapshot<never> =
  Object.freeze({
    open: false,
    payload: undefined,
    activeTriggerId: null,
    openedWithoutTrigger: false,
  })

const EMPTY_TRIGGER_META_SNAPSHOT: AdaptiveOverlayHandleTriggerMetaSnapshot<never> =
  Object.freeze({
    payload: undefined,
    activeTriggerId: null,
    openedWithoutTrigger: false,
  })

function getEmptySnapshot<Payload>(): AdaptiveOverlayHandleSnapshot<Payload> {
  return EMPTY_HANDLE_SNAPSHOT
}

function getEmptySurfaceSnapshot(): AdaptiveOverlayHandleSurfaceSnapshot {
  return EMPTY_SURFACE_SNAPSHOT
}

function getEmptyStateSnapshot<
  Payload,
>(): AdaptiveOverlayHandleStateSnapshot<Payload> {
  return EMPTY_STATE_SNAPSHOT
}

function getEmptyTriggerMetaSnapshot<
  Payload,
>(): AdaptiveOverlayHandleTriggerMetaSnapshot<Payload> {
  return EMPTY_TRIGGER_META_SNAPSHOT
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * Bounded structural equivalence check for trigger payloads so callers passing
 * inline object literals (`payload={{ id }}`) to `registerTrigger` do not
 * trigger redundant commits or update loops on parent re-renders.
 */
function arePayloadsEquivalent(a: unknown, b: unknown, depth = 0): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (depth >= 6) {
    return false
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false
    }
    for (let i = 0; i < a.length; i += 1) {
      if (!arePayloadsEquivalent(a[i], b[i], depth + 1)) {
        return false
      }
    }
    return true
  }
  if (!isPlainRecord(a) || !isPlainRecord(b)) {
    return false
  }
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) {
    return false
  }
  for (const key of keysA) {
    if (
      !Object.hasOwn(b, key) ||
      !arePayloadsEquivalent(a[key], b[key], depth + 1)
    ) {
      return false
    }
  }
  return true
}

function snapshotsEqual<Payload>(
  a: AdaptiveOverlayHandleSnapshot<Payload>,
  b: AdaptiveOverlayHandleSnapshot<Payload>,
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

export function createAdaptiveOverlayHandle<
  Payload = unknown,
>(): AdaptiveOverlayHandle<Payload> {
  const serverSnapshot: AdaptiveOverlayHandleSnapshot<Payload> =
    EMPTY_HANDLE_SNAPSHOT
  const serverSurfaceSnapshot: AdaptiveOverlayHandleSurfaceSnapshot =
    EMPTY_SURFACE_SNAPSHOT
  const serverStateSnapshot: AdaptiveOverlayHandleStateSnapshot<Payload> =
    EMPTY_STATE_SNAPSHOT
  const serverTriggerMetaSnapshot: AdaptiveOverlayHandleTriggerMetaSnapshot<Payload> =
    EMPTY_TRIGGER_META_SNAPSHOT

  let snapshot: AdaptiveOverlayHandleSnapshot<Payload> = serverSnapshot
  let surfaceSnapshot: AdaptiveOverlayHandleSurfaceSnapshot =
    serverSurfaceSnapshot
  let stateSnapshot: AdaptiveOverlayHandleStateSnapshot<Payload> =
    serverStateSnapshot
  let triggerMetaSnapshot: AdaptiveOverlayHandleTriggerMetaSnapshot<Payload> =
    serverTriggerMetaSnapshot
  const listeners = new Set<() => void>()
  const surfaceListeners = new Set<() => void>()
  const stateListeners = new Set<() => void>()
  const triggerMetaListeners = new Set<() => void>()
  const primitiveHandles = new Map<string, unknown>()
  const triggers = new Map<string, AdaptiveOverlayTriggerEntry<Payload>>()
  const attachedRoots: AdaptiveOverlayHandleRootBridge<Payload>[] = []
  let pendingOpenIntent: AdaptiveOverlayPendingOpenIntent<Payload> | undefined

  function notifyListeners(targetListeners: Set<() => void>): void {
    for (const listener of [...targetListeners]) {
      if (targetListeners.has(listener)) {
        listener()
      }
    }
  }

  function commit(
    patch: Partial<AdaptiveOverlayHandleSnapshot<Payload>>,
  ): void {
    const next: AdaptiveOverlayHandleSnapshot<Payload> = Object.freeze({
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
    AdaptiveOverlayHandleRootBridge<Payload> | undefined {
    return attachedRoots[attachedRoots.length - 1]
  }

  const handle: AdaptiveOverlayHandle<Payload> = {
    open(triggerId: string | null): void {
      const registered =
        triggerId !== null ? triggers.get(triggerId) : undefined
      const intent: AdaptiveOverlayPendingOpenIntent<Payload> = {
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
      const intent: AdaptiveOverlayPendingOpenIntent<Payload> = {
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

    getSnapshot(): AdaptiveOverlayHandleSnapshot<Payload> {
      return snapshot
    },

    getServerSnapshot(): AdaptiveOverlayHandleSnapshot<Payload> {
      return serverSnapshot
    },

    subscribeSurface(listener: () => void): () => void {
      surfaceListeners.add(listener)
      return () => {
        surfaceListeners.delete(listener)
      }
    },

    getSurfaceSnapshot(): AdaptiveOverlayHandleSurfaceSnapshot {
      return surfaceSnapshot
    },

    getServerSurfaceSnapshot(): AdaptiveOverlayHandleSurfaceSnapshot {
      return serverSurfaceSnapshot
    },

    subscribeState(listener: () => void): () => void {
      stateListeners.add(listener)
      return () => {
        stateListeners.delete(listener)
      }
    },

    getStateSnapshot(): AdaptiveOverlayHandleStateSnapshot<Payload> {
      return stateSnapshot
    },

    getServerStateSnapshot(): AdaptiveOverlayHandleStateSnapshot<Payload> {
      return serverStateSnapshot
    },

    subscribeTriggerMeta(listener: () => void): () => void {
      triggerMetaListeners.add(listener)
      return () => {
        triggerMetaListeners.delete(listener)
      }
    },

    getTriggerMetaSnapshot(): AdaptiveOverlayHandleTriggerMetaSnapshot<Payload> {
      return triggerMetaSnapshot
    },

    getServerTriggerMetaSnapshot(): AdaptiveOverlayHandleTriggerMetaSnapshot<Payload> {
      return serverTriggerMetaSnapshot
    },

    getPrimitiveHandle<THandle>(key: string, factory: () => THandle): THandle {
      if (primitiveHandles.has(key)) {
        return primitiveHandles.get(key) as THandle
      }
      const created = factory()
      if (created !== undefined) {
        primitiveHandles.set(key, created)
      }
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
          AdaptiveOverlayHandleSnapshot<Payload>,
          "activeSurface" | "activeEdge" | "triggerCount"
        >
      >,
    ): void {
      commit(next)
    },

    registerTrigger(
      triggerId: string,
      entry: Partial<AdaptiveOverlayTriggerEntry<Payload>>,
    ): () => void {
      const previous = triggers.get(triggerId)
      const record: AdaptiveOverlayTriggerEntry<Payload> = {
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
        !arePayloadsEquivalent(snapshot.payload, record.payload)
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
    ): AdaptiveOverlayTriggerEntry<Payload> | undefined {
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

    attachRoot(bridge: AdaptiveOverlayHandleRootBridge<Payload>): () => void {
      attachedRoots.push(bridge)
      return () => {
        const index = attachedRoots.lastIndexOf(bridge)
        if (index !== -1) {
          attachedRoots.splice(index, 1)
        }
      }
    },

    getPendingOpenIntent():
      AdaptiveOverlayPendingOpenIntent<Payload> | undefined {
      return pendingOpenIntent
    },
  }

  return handle
}

/**
 * Subscribes a React component to an `AdaptiveOverlayHandle` snapshot via
 * `useSyncExternalStore`. Incurs zero subscriptions or allocations when
 * `handle` is `undefined`.
 */
export function useAdaptiveOverlayHandleSnapshot<Payload = unknown>(
  handle: AdaptiveOverlayHandle<Payload> | undefined,
): AdaptiveOverlayHandleSnapshot<Payload> {
  return useSyncExternalStore(
    handle !== undefined ? handle.subscribe : subscribeNoop,
    handle !== undefined ? handle.getSnapshot : getEmptySnapshot<Payload>,
    handle !== undefined ? handle.getServerSnapshot : getEmptySnapshot<Payload>,
  )
}

/**
 * Subscribes a detached trigger to only `{ activeSurface, activeEdge }` on an
 * `AdaptiveOverlayHandle`, preventing `O(N²)` bulk mount storms and `O(N)`
 * unrelated trigger re-renders on open/close/payload updates.
 */
export function useAdaptiveOverlayHandleSurface<Payload = unknown>(
  handle: AdaptiveOverlayHandle<Payload> | undefined,
): AdaptiveOverlayHandleSurfaceSnapshot {
  return useSyncExternalStore(
    handle !== undefined ? handle.subscribeSurface : subscribeNoop,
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
export function useAdaptiveOverlayHandleState<Payload = unknown>(
  handle: AdaptiveOverlayHandle<Payload> | undefined,
): AdaptiveOverlayHandleStateSnapshot<Payload> {
  return useSyncExternalStore(
    handle !== undefined ? handle.subscribeState : subscribeNoop,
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
export function useAdaptiveOverlayHandleTriggerMeta<Payload = unknown>(
  handle: AdaptiveOverlayHandle<Payload> | undefined,
): AdaptiveOverlayHandleTriggerMetaSnapshot<Payload> {
  return useSyncExternalStore(
    handle !== undefined ? handle.subscribeTriggerMeta : subscribeNoop,
    handle !== undefined
      ? handle.getTriggerMetaSnapshot
      : getEmptyTriggerMetaSnapshot<Payload>,
    handle !== undefined
      ? handle.getServerTriggerMetaSnapshot
      : getEmptyTriggerMetaSnapshot<Payload>,
  )
}
