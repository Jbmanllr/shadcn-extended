import type { EdgeDirection } from "@/lib/runtime-primitives"

export interface AdaptiveOverlayHandleSurfaceSnapshot {
  readonly activeSurface: string | null
  readonly activeEdge: EdgeDirection | null
}

export interface AdaptiveOverlayHandleTriggerMetaSnapshot<Payload = unknown> {
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface AdaptiveOverlayHandleStateSnapshot<
  Payload = unknown,
> extends AdaptiveOverlayHandleTriggerMetaSnapshot<Payload> {
  readonly open: boolean
}

export interface AdaptiveOverlayHandleSnapshot<Payload = unknown>
  extends
    AdaptiveOverlayHandleStateSnapshot<Payload>,
    AdaptiveOverlayHandleSurfaceSnapshot {
  readonly triggerCount: number
}

export interface AdaptiveOverlayTriggerEntry<Payload = unknown> {
  readonly payload: Payload | undefined
  readonly element: HTMLElement | null
}

export interface AdaptiveOverlayHandleRootBridge<Payload = unknown> {
  readonly open: (triggerId: string | null) => void
  readonly openWithPayload: (payload: Payload) => void
  readonly close: () => void
}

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

interface SnapshotSlice<T> {
  readonly get: () => T
  readonly getServer: () => T
  readonly subscribe: (listener: () => void) => () => void
  readonly set: (next: T) => void
  readonly notify: () => void
}

function createSnapshotSlice<T>(initial: T): SnapshotSlice<T> {
  let current = initial
  const listeners = new Set<() => void>()

  return {
    get: () => current,
    getServer: () => initial,
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set(next: T): void {
      current = next
    },
    notify(): void {
      for (const listener of [...listeners]) {
        if (listeners.has(listener)) {
          listener()
        }
      }
    },
  }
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
  const fullSlice = createSnapshotSlice<AdaptiveOverlayHandleSnapshot<Payload>>(
    EMPTY_HANDLE_SNAPSHOT,
  )
  const surfaceSlice =
    createSnapshotSlice<AdaptiveOverlayHandleSurfaceSnapshot>(
      EMPTY_SURFACE_SNAPSHOT,
    )
  const stateSlice =
    createSnapshotSlice<AdaptiveOverlayHandleStateSnapshot<Payload>>(
      EMPTY_STATE_SNAPSHOT,
    )
  const triggerMetaSlice = createSnapshotSlice<
    AdaptiveOverlayHandleTriggerMetaSnapshot<Payload>
  >(EMPTY_TRIGGER_META_SNAPSHOT)

  const triggers = new Map<string, AdaptiveOverlayTriggerEntry<Payload>>()
  const attachedRoots: AdaptiveOverlayHandleRootBridge<Payload>[] = []

  function commit(
    patch: Partial<AdaptiveOverlayHandleSnapshot<Payload>>,
  ): void {
    const prev = fullSlice.get()
    const next: AdaptiveOverlayHandleSnapshot<Payload> = Object.freeze({
      open: patch.open !== undefined ? patch.open : prev.open,
      payload: "payload" in patch ? patch.payload : prev.payload,
      activeTriggerId:
        patch.activeTriggerId !== undefined
          ? patch.activeTriggerId
          : prev.activeTriggerId,
      openedWithoutTrigger:
        patch.openedWithoutTrigger !== undefined
          ? patch.openedWithoutTrigger
          : prev.openedWithoutTrigger,
      activeSurface:
        patch.activeSurface !== undefined
          ? patch.activeSurface
          : prev.activeSurface,
      activeEdge:
        patch.activeEdge !== undefined ? patch.activeEdge : prev.activeEdge,
      triggerCount:
        patch.triggerCount !== undefined
          ? patch.triggerCount
          : prev.triggerCount,
    })

    if (snapshotsEqual(prev, next)) {
      return
    }

    const surfaceChanged =
      next.activeSurface !== prev.activeSurface ||
      next.activeEdge !== prev.activeEdge
    const triggerMetaChanged =
      !Object.is(next.payload, prev.payload) ||
      next.activeTriggerId !== prev.activeTriggerId ||
      next.openedWithoutTrigger !== prev.openedWithoutTrigger
    const stateChanged = next.open !== prev.open || triggerMetaChanged

    // Update all changed slices before notifying any slice so every listener
    // reads mutually consistent snapshots across all four selectors.
    fullSlice.set(next)
    if (surfaceChanged) {
      surfaceSlice.set(
        Object.freeze({
          activeSurface: next.activeSurface,
          activeEdge: next.activeEdge,
        }),
      )
    }
    if (stateChanged) {
      stateSlice.set(
        Object.freeze({
          open: next.open,
          payload: next.payload,
          activeTriggerId: next.activeTriggerId,
          openedWithoutTrigger: next.openedWithoutTrigger,
        }),
      )
    }
    if (triggerMetaChanged) {
      triggerMetaSlice.set(
        Object.freeze({
          payload: next.payload,
          activeTriggerId: next.activeTriggerId,
          openedWithoutTrigger: next.openedWithoutTrigger,
        }),
      )
    }

    fullSlice.notify()
    if (surfaceChanged) {
      surfaceSlice.notify()
    }
    if (stateChanged) {
      stateSlice.notify()
    }
    if (triggerMetaChanged) {
      triggerMetaSlice.notify()
    }
  }

  function getActiveRootBridge():
    AdaptiveOverlayHandleRootBridge<Payload> | undefined {
    return attachedRoots[attachedRoots.length - 1]
  }

  const handle: AdaptiveOverlayHandle<Payload> = {
    open(triggerId: string | null): void {
      const bridge = getActiveRootBridge()
      if (bridge !== undefined) {
        bridge.open(triggerId)
        return
      }
      const registered =
        triggerId !== null ? triggers.get(triggerId) : undefined
      commit({
        open: true,
        activeTriggerId: triggerId,
        openedWithoutTrigger: triggerId === null,
        payload: triggerId !== null ? registered?.payload : undefined,
      })
    },

    openWithPayload(payload: Payload): void {
      const bridge = getActiveRootBridge()
      if (bridge !== undefined) {
        bridge.openWithPayload(payload)
        return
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
        bridge.close()
        return
      }
      commit({
        open: false,
      })
    },

    get isOpen(): boolean {
      return fullSlice.get().open
    },

    subscribe: fullSlice.subscribe,
    getSnapshot: fullSlice.get,
    getServerSnapshot: fullSlice.getServer,

    subscribeSurface: surfaceSlice.subscribe,
    getSurfaceSnapshot: surfaceSlice.get,
    getServerSurfaceSnapshot: surfaceSlice.getServer,

    subscribeState: stateSlice.subscribe,
    getStateSnapshot: stateSlice.get,
    getServerStateSnapshot: stateSlice.getServer,

    subscribeTriggerMeta: triggerMetaSlice.subscribe,
    getTriggerMetaSnapshot: triggerMetaSlice.get,
    getServerTriggerMetaSnapshot: triggerMetaSlice.getServer,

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
      const current = fullSlice.get()
      const countChanged = triggers.size !== current.triggerCount
      const shouldSyncActivePayload =
        current.activeTriggerId === triggerId &&
        !current.openedWithoutTrigger &&
        !arePayloadsEquivalent(current.payload, record.payload)
      if (countChanged || shouldSyncActivePayload) {
        commit({
          ...(countChanged ? { triggerCount: triggers.size } : {}),
          ...(shouldSyncActivePayload ? { payload: record.payload } : {}),
        })
      }

      return () => {
        if (triggers.get(triggerId) === record) {
          triggers.delete(triggerId)
          if (triggers.size !== fullSlice.get().triggerCount) {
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
  }

  return handle
}
