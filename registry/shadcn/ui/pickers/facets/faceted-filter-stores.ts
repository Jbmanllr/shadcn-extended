"use client"

import { useCallback, useRef, useState, useSyncExternalStore } from "react"

export interface TitleRegistrySnapshot {
  /** Ordered deduplicated list of registered explicit title element IDs. */
  readonly titleIds: readonly string[]
  /** Primary (first) registered explicit title ID, or `null` when none is registered. */
  readonly titleId: string | null
  /** Whether at least one title (with or without an explicit ID) is currently mounted. */
  readonly hasMountedTitle: boolean
}

export interface TitleRegistryStore {
  /**
   * Stable callback (identity never churns when titles register or unregister).
   * Pass an element `id` for `aria-labelledby` wiring, or omit it to track
   * mounted-title presence only. Returns an ownership-scoped, idempotent
   * cleanup function safe under same-ID two-owner handover.
   */
  readonly registerTitle: (id?: string) => () => void
  /** Subscribes to meaningful snapshot transitions (`hasMountedTitle` or deduplicated `titleIds` changes). */
  readonly subscribe: (listener: () => void) => () => void
  /** Returns the current frozen snapshot (referentially stable when unchanged). */
  readonly getSnapshot: () => TitleRegistrySnapshot
  /** Deterministic empty SSR snapshot. */
  readonly getServerSnapshot: () => TitleRegistrySnapshot
}

interface TitleRegistrationEntry {
  readonly id: string | undefined
}

const EMPTY_TITLE_IDS: readonly string[] = Object.freeze([])
const EMPTY_TITLE_REGISTRY_SNAPSHOT: TitleRegistrySnapshot = Object.freeze({
  titleIds: EMPTY_TITLE_IDS,
  titleId: null,
  hasMountedTitle: false,
})

function areStringArraysEqual(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}

/**
 * Creates a lightweight external store tracking mounted overlay titles and
 * explicit title IDs. Subscribers are notified only when `hasMountedTitle` or
 * the ordered deduplicated `titleIds` list changes, eliminating redundant
 * commits on same-ID handovers or duplicate anonymous registrations.
 */
export function createTitleRegistryStore(): TitleRegistryStore {
  const entries: TitleRegistrationEntry[] = []
  const listeners = new Set<() => void>()
  let snapshot: TitleRegistrySnapshot = EMPTY_TITLE_REGISTRY_SNAPSHOT

  function notify(): void {
    for (const listener of listeners) {
      listener()
    }
  }

  function recomputeSnapshot(): boolean {
    const hasMountedTitle = entries.length > 0
    if (!hasMountedTitle) {
      if (snapshot === EMPTY_TITLE_REGISTRY_SNAPSHOT) {
        return false
      }
      snapshot = EMPTY_TITLE_REGISTRY_SNAPSHOT
      return true
    }

    const ids: string[] = []
    const seen = new Set<string>()
    for (const entry of entries) {
      if (entry.id !== undefined && !seen.has(entry.id)) {
        seen.add(entry.id)
        ids.push(entry.id)
      }
    }

    if (
      snapshot.hasMountedTitle &&
      areStringArraysEqual(snapshot.titleIds, ids)
    ) {
      return false
    }

    const nextTitleIds = ids.length === 0 ? EMPTY_TITLE_IDS : Object.freeze(ids)
    snapshot = Object.freeze({
      titleIds: nextTitleIds,
      titleId: nextTitleIds[0] ?? null,
      hasMountedTitle: true,
    })
    return true
  }

  function registerTitle(id?: string): () => void {
    const entry: TitleRegistrationEntry = { id }
    entries.push(entry)
    if (recomputeSnapshot()) {
      notify()
    }

    let unregistered = false
    return () => {
      if (unregistered) {
        return
      }
      unregistered = true
      const index = entries.indexOf(entry)
      if (index === -1) {
        return
      }
      entries.splice(index, 1)
      if (recomputeSnapshot()) {
        notify()
      }
    }
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  function getSnapshot(): TitleRegistrySnapshot {
    return snapshot
  }

  function getServerSnapshot(): TitleRegistrySnapshot {
    return EMPTY_TITLE_REGISTRY_SNAPSHOT
  }

  return Object.freeze({
    registerTitle,
    subscribe,
    getSnapshot,
    getServerSnapshot,
  })
}

/**
 * Instantiates a referentially stable `TitleRegistryStore` without subscribing
 * the owning component, enabling zero-cascade root registration passing.
 */
export function useTitleRegistryStore(): TitleRegistryStore {
  const [store] = useState(createTitleRegistryStore)
  return store
}

/**
 * Subscribes a leaf component to a selected slice of a `TitleRegistryStore`
 * (for example `(s) => s.hasMountedTitle` or `(s) => s.titleId`).
 */
export function useTitleRegistrySelector<TSelected>(
  store: TitleRegistryStore,
  selector: (snapshot: TitleRegistrySnapshot) => TSelected,
  isEqual?: (a: TSelected, b: TSelected) => boolean,
): TSelected {
  return useCachedStoreSelector(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
    selector,
    isEqual,
  )
}

export interface SlotRegistrationStore {
  /** Registers an active slot owner and returns an idempotent cleanup function. */
  readonly register: () => () => void
  /** Subscribes strictly to boolean presence transitions (`0 <-> >0`), ignoring `1 <-> 2+` churn. */
  readonly subscribePresence: (listener: () => void) => () => void
  /** Returns `true` when at least one slot owner is currently registered. */
  readonly getHasRegistered: () => boolean
  /** Deterministic SSR snapshot (`false`). */
  readonly getServerHasRegistered: () => boolean
}

function getServerFalse(): boolean {
  return false
}

/**
 * Creates a lightweight reference-counted slot-registration store that notifies
 * subscribers strictly on boolean presence transitions (`0 <-> >0`), avoiding
 * wasted renders on count-above-one (`1 -> 2 -> 1`) handovers.
 */
export function createSlotRegistrationStore(): SlotRegistrationStore {
  let count = 0
  const listeners = new Set<() => void>()

  function notify(): void {
    for (const listener of listeners) {
      listener()
    }
  }

  function register(): () => void {
    const wasEmpty = count === 0
    count += 1
    if (wasEmpty) {
      notify()
    }

    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      count = Math.max(0, count - 1)
      if (count === 0) {
        notify()
      }
    }
  }

  function subscribePresence(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  function getHasRegistered(): boolean {
    return count > 0
  }

  return Object.freeze({
    register,
    subscribePresence,
    getHasRegistered,
    getServerHasRegistered: getServerFalse,
  })
}

/**
 * Instantiates a referentially stable `SlotRegistrationStore` without
 * subscribing the owning component, eliminating mount-time root state cascades.
 */
export function useSlotRegistrationStore(): SlotRegistrationStore {
  const [store] = useState(createSlotRegistrationStore)
  return store
}

/**
 * Subscribes a leaf component strictly to boolean presence (`0 <-> >0`) of a
 * `SlotRegistrationStore`.
 */
export function useSlotPresence(store: SlotRegistrationStore): boolean {
  return useSyncExternalStore(
    store.subscribePresence,
    store.getHasRegistered,
    store.getServerHasRegistered,
  )
}

interface CachedSelectorEntry<TSnapshot, TSelected> {
  initialized: boolean
  snapshot: TSnapshot | undefined
  selector: ((snapshot: TSnapshot) => TSelected) | undefined
  isEqual: ((a: TSelected, b: TSelected) => boolean) | undefined
  retainedByIsEqual: boolean
  selected: TSelected | undefined
}

function selectCachedSnapshot<TSnapshot, TSelected>(
  cache: CachedSelectorEntry<TSnapshot, TSelected>,
  nextSnapshot: TSnapshot,
  selector: (snapshot: TSnapshot) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean,
): TSelected {
  if (
    cache.initialized &&
    Object.is(cache.snapshot, nextSnapshot) &&
    Object.is(cache.selector, selector) &&
    (!cache.retainedByIsEqual || Object.is(cache.isEqual, isEqual))
  ) {
    return cache.selected as TSelected
  }
  const nextSelected = selector(nextSnapshot)
  if (cache.initialized && isEqual(cache.selected as TSelected, nextSelected)) {
    cache.snapshot = nextSnapshot
    cache.selector = selector
    cache.isEqual = isEqual
    cache.retainedByIsEqual = !Object.is(cache.selected, nextSelected)
    return cache.selected as TSelected
  }
  cache.initialized = true
  cache.snapshot = nextSnapshot
  cache.selector = selector
  cache.isEqual = isEqual
  cache.retainedByIsEqual = false
  cache.selected = nextSelected
  return nextSelected
}

/**
 * Subscribes to a selected slice of an external store via
 * `useSyncExternalStore` with separate ref-backed client and server caches.
 * Changing `selector` or `isEqual` identity never resets the cache: it
 * recomputes against the new selector closure (so updated props take effect
 * even when snapshot identity is unchanged) and preserves the prior selected
 * reference whenever `isEqual(prevSelected, nextSelected)` returns `true`.
 */
export function useCachedStoreSelector<TSnapshot, TSelected>(
  subscribe: (listener: () => void) => () => void,
  getSnapshot: () => TSnapshot,
  getServerSnapshot: () => TSnapshot,
  selector: (snapshot: TSnapshot) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean = Object.is,
): TSelected {
  const clientCacheRef = useRef<CachedSelectorEntry<TSnapshot, TSelected>>({
    initialized: false,
    snapshot: undefined,
    selector: undefined,
    isEqual: undefined,
    retainedByIsEqual: false,
    selected: undefined,
  })
  const serverCacheRef = useRef<CachedSelectorEntry<TSnapshot, TSelected>>({
    initialized: false,
    snapshot: undefined,
    selector: undefined,
    isEqual: undefined,
    retainedByIsEqual: false,
    selected: undefined,
  })

  const getCachedClientSnapshot = useCallback(
    () =>
      selectCachedSnapshot(
        clientCacheRef.current,
        getSnapshot(),
        selector,
        isEqual,
      ),
    [getSnapshot, isEqual, selector],
  )

  const getCachedServerSnapshot = useCallback(
    () =>
      selectCachedSnapshot(
        serverCacheRef.current,
        getServerSnapshot(),
        selector,
        isEqual,
      ),
    [getServerSnapshot, isEqual, selector],
  )

  return useSyncExternalStore(
    subscribe,
    getCachedClientSnapshot,
    getCachedServerSnapshot,
  )
}
