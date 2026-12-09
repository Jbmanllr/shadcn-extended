"use client"

import {
  cloneElement,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Context,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react"
import { createPortal } from "react-dom"

/**
 * SSR-safe `useLayoutEffect` that falls back to `useEffect` in non-DOM
 * environments to avoid React SSR warnings.
 */
export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

/**
 * Merges multiple React 19 callback or object refs into a single callback ref
 * that preserves React 19 callback ref cleanup return values (falling back to
 * calling `ref(null)` when a callback ref returns no cleanup function).
 */
export function mergeRefs<T>(
  ...refs: ReadonlyArray<Ref<T> | undefined>
): (value: T | null) => () => void {
  return (value: T | null) => {
    const cleanups: Array<() => void> = []

    for (const ref of refs) {
      if (ref == null) {
        continue
      }
      if (typeof ref === "function") {
        const cleanup = ref(value)
        if (typeof cleanup === "function") {
          cleanups.push(cleanup)
        } else if (value !== null) {
          cleanups.push(() => {
            ref(null)
          })
        }
      } else {
        ref.current = value
        if (value !== null) {
          cleanups.push(() => {
            ref.current = null
          })
        }
      }
    }

    return () => {
      for (const cleanup of cleanups) {
        cleanup()
      }
    }
  }
}

/**
 * Memoized React 19 ref merger so JSX call sites avoid detaching and
 * re-attaching refs on every render while preserving callback ref cleanups.
 */
export function useMergedRefs<T>(
  refA: Ref<T> | undefined,
  refB?: Ref<T> | undefined,
  refC?: Ref<T> | undefined,
  refD?: Ref<T> | undefined,
): (value: T | null) => () => void {
  return useMemo(
    () => mergeRefs(refA, refB, refC, refD),
    [refA, refB, refC, refD],
  )
}

/**
 * Extracts a non-empty static `id` prop from an element-form Base UI `render`
 * prop, or returns `undefined` for function-form / absent `render` values.
 */
export function getRenderElementId(render: unknown): string | undefined {
  if (
    isValidElement<{ readonly id?: unknown }>(render) &&
    typeof render.props.id === "string" &&
    render.props.id.length > 0
  ) {
    return render.props.id
  }
  return undefined
}

export interface UseSyncedRenderElementIdOptions<
  TElement extends HTMLElement = HTMLElement,
> {
  readonly render?: unknown
  readonly id?: string | undefined
  readonly fallbackId?: string | undefined
  readonly ref?: Ref<TElement> | undefined
  /**
   * Optional readiness flag for Pass-2 slot-portal consumers whose DOM element
   * mounts after the portal target attaches. Defaults to `true`.
   */
  readonly ready?: boolean | undefined
}

export interface SyncedRenderElementIdResult<
  TElement extends HTMLElement = HTMLElement,
> {
  /**
   * Static fallback ID to pass into the rendered element's `id` prop. Never
   * reflects the mounted DOM `id` derived from a custom `render` override so
   * changing or removing `render` cannot create a sticky feedback loop.
   */
  readonly fallbackId: string
  /**
   * Effective mounted DOM `id` for `aria-labelledby`, `aria-describedby`, or
   * `aria-controls` consumers (tracks custom `render` DOM `id` overrides once
   * mounted, falling back immediately to `fallbackId` when `render` changes or
   * is removed).
   */
  readonly syncedId: string
  /** Merged ref combining internal DOM measurement with the caller's `ref`. */
  readonly ref: (node: TElement | null) => () => void
}

function noopCleanup(): void {}

/**
 * Observes `id` attribute mutations on `element` via a lightweight
 * `MutationObserver` (preferring the element's own `ownerDocument.defaultView`
 * constructor for same-origin iframe parity) and returns an idempotent
 * disconnect cleanup.
 */
export function observeElementIdAttribute(
  element: Element | null,
  onIdChange: (nextId: string) => void,
): () => void {
  if (element === null) {
    return noopCleanup
  }
  const ObserverCtor =
    element.ownerDocument?.defaultView?.MutationObserver ??
    (typeof MutationObserver === "function" ? MutationObserver : undefined)
  if (ObserverCtor === undefined) {
    return noopCleanup
  }
  let disconnected = false
  let observer: MutationObserver
  try {
    observer = new ObserverCtor(() => {
      if (!disconnected) {
        onIdChange(element.id)
      }
    })
    observer.observe(element, {
      attributes: true,
      attributeFilter: ["id"],
    })
  } catch {
    return noopCleanup
  }
  return () => {
    if (disconnected) {
      return
    }
    disconnected = true
    observer.disconnect()
  }
}

/**
 * Synchronizes a custom `render` element's mounted DOM `id` (both element-form
 * and function-form, including post-mount DOM `id` mutations or node swaps
 * driven by internal custom-component state) without feeding the derived DOM
 * `id` back into the rendered element's `id` prop (`Coding Standards` §4).
 */
export function useSyncedRenderElementId<
  TElement extends HTMLElement = HTMLElement,
>({
  render,
  id: idProp,
  fallbackId: fallbackIdProp,
  ref,
  ready = true,
}: UseSyncedRenderElementIdOptions<TElement> = {}): SyncedRenderElementIdResult<TElement> {
  const generatedId = useId()
  const fallbackId =
    getRenderElementId(render) ?? idProp ?? fallbackIdProp ?? generatedId
  const elementRef = useRef<TElement | null>(null)
  const observedElementRef = useRef<TElement | null>(null)
  const disconnectObserverRef = useRef<(() => void) | null>(null)
  const layoutMountedRef = useRef(false)
  const renderKind: "none" | "function" | "element" =
    render === undefined
      ? "none"
      : typeof render === "function"
        ? "function"
        : "element"
  const renderElementType = isValidElement(render) ? render.type : null
  const syncConfigRef = useRef<{
    readonly fallbackId: string
    readonly ready: boolean
    readonly renderElementType: unknown
    readonly renderKind: "none" | "function" | "element"
  }>({
    fallbackId,
    ready,
    renderElementType,
    renderKind,
  })
  const [mountedIdState, setMountedIdState] = useState<{
    readonly renderKind: "function" | "element"
    readonly renderElementType: unknown
    readonly fallbackId: string
    readonly id: string
  } | null>(null)

  const activeMountedId =
    renderKind !== "none" &&
    ready &&
    mountedIdState !== null &&
    mountedIdState.renderKind === renderKind &&
    mountedIdState.renderElementType === renderElementType &&
    mountedIdState.fallbackId === fallbackId
      ? mountedIdState.id
      : null

  const disconnectObserver = useCallback(() => {
    disconnectObserverRef.current?.()
    disconnectObserverRef.current = null
    observedElementRef.current = null
  }, [])

  const syncMountedId = useCallback((domId: string | undefined) => {
    const config = syncConfigRef.current
    if (!config.ready || config.renderKind === "none") {
      setMountedIdState((prev) => (prev === null ? prev : null))
      return
    }
    const activeRenderKind = config.renderKind
    const nextMountedId =
      domId !== undefined && domId.length > 0 && domId !== config.fallbackId
        ? domId
        : null
    setMountedIdState((prev) => {
      if (nextMountedId === null) {
        return prev === null ? prev : null
      }
      if (
        prev !== null &&
        prev.renderKind === activeRenderKind &&
        prev.renderElementType === config.renderElementType &&
        prev.fallbackId === config.fallbackId &&
        prev.id === nextMountedId
      ) {
        return prev
      }
      return {
        renderKind: activeRenderKind,
        renderElementType: config.renderElementType,
        fallbackId: config.fallbackId,
        id: nextMountedId,
      }
    })
  }, [])

  const syncObserverAndId = useCallback(() => {
    const config = syncConfigRef.current
    const element = elementRef.current
    if (!config.ready || config.renderKind === "none" || element === null) {
      disconnectObserver()
      setMountedIdState((prev) => (prev === null ? prev : null))
      return
    }
    if (observedElementRef.current !== element) {
      disconnectObserver()
      observedElementRef.current = element
      disconnectObserverRef.current = observeElementIdAttribute(
        element,
        (nextId) => {
          syncMountedId(nextId)
        },
      )
    }
    syncMountedId(element.id)
  }, [disconnectObserver, syncMountedId])

  const attachElementRef = useCallback(
    (node: TElement | null) => {
      elementRef.current = node
      if (layoutMountedRef.current) {
        syncObserverAndId()
      }
      return () => {
        if (elementRef.current === node) {
          elementRef.current = null
        }
        if (layoutMountedRef.current) {
          syncObserverAndId()
        }
      }
    },
    [syncObserverAndId],
  )

  const mergedRef = useMergedRefs<TElement>(attachElementRef, ref)

  useIsomorphicLayoutEffect(() => {
    layoutMountedRef.current = true
    return () => {
      layoutMountedRef.current = false
      disconnectObserver()
    }
  }, [disconnectObserver])

  useIsomorphicLayoutEffect(() => {
    syncConfigRef.current = {
      fallbackId,
      ready,
      renderElementType,
      renderKind,
    }
    syncObserverAndId()
  }, [
    fallbackId,
    ready,
    render,
    renderElementType,
    renderKind,
    syncObserverAndId,
  ])

  return {
    fallbackId,
    syncedId: activeMountedId ?? fallbackId,
    ref: mergedRef,
  }
}

/**
 * Wraps a Base UI element-form or function-form `render` prop so it keeps
 * receiving `fallbackId` whenever a mounted DOM `id` override diverges
 * (`syncedId !== fallbackId`), preventing sticky `id` feedback loops across
 * custom renderers (`Coding Standards` §4).
 */
export function useSyncedFallbackRender<TRender>(
  render: TRender,
  fallbackId: string,
  syncedId: string,
): TRender {
  return useMemo<TRender>(() => {
    if (syncedId === fallbackId) {
      return render
    }
    if (typeof render === "function") {
      return ((renderProps: Record<string, unknown>, state: unknown) =>
        (render as (p: Record<string, unknown>, s: unknown) => ReactNode)(
          { ...renderProps, id: fallbackId },
          state,
        )) as TRender
    }
    if (isValidElement(render)) {
      return cloneElement(
        render as ReactElement<{ readonly id?: string | undefined }>,
        { id: fallbackId },
      ) as TRender
    }
    return render
  }, [fallbackId, render, syncedId])
}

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

export interface TitleRegistryResult extends TitleRegistrySnapshot {
  /**
   * Stable callback (identity never churns when titles register or unregister).
   * Pass an element `id` for `aria-labelledby` wiring, or omit it to track
   * mounted-title presence only. Returns an ownership-scoped, idempotent
   * cleanup function safe under same-ID two-owner handover.
   */
  readonly registerTitle: (id?: string) => () => void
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
 * Subscribes a leaf component to a `TitleRegistryStore`'s full snapshot.
 */
export function useTitleRegistrySnapshot(
  store: TitleRegistryStore,
): TitleRegistrySnapshot {
  return useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  )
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

/**
 * Tracks mounted overlay titles and explicit title IDs with a referentially
 * stable `registerTitle` callback and per-registration ownership so same-ID
 * two-owner handovers never lose registration or trigger redundant re-renders
 * when the departing owner unmounts.
 */
export function useTitleRegistry(): TitleRegistryResult {
  const store = useTitleRegistryStore()
  const snapshot = useTitleRegistrySnapshot(store)

  return useMemo<TitleRegistryResult>(
    () => ({
      titleIds: snapshot.titleIds,
      titleId: snapshot.titleId,
      hasMountedTitle: snapshot.hasMountedTitle,
      registerTitle: store.registerTitle,
    }),
    [snapshot, store.registerTitle],
  )
}

/**
 * Renders `content` into an optional host portal slot when `needsSlotPortal` is
 * `true`. Returns `content` directly during SSR or when no slot host is active,
 * and returns `null` on client Pass 1 before `targetSlot` mounts so callers
 * avoid an inline-mount -> portal-remount flicker.
 */
export function renderInOptionalSlot(
  content: ReactNode,
  needsSlotPortal: boolean,
  targetSlot: Element | DocumentFragment | null | undefined,
): ReactNode {
  if (!needsSlotPortal) {
    return content
  }
  if (targetSlot !== null && targetSlot !== undefined) {
    return createPortal(content, targetSlot)
  }
  return typeof document === "undefined" ? content : null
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

export interface SlotRegistrationCounterResult {
  /** Presence-scoped count (`0` when empty, `1` when one or more owners are registered). */
  readonly count: number
  /** Whether at least one slot owner is currently registered. */
  readonly hasRegistered: boolean
  readonly register: () => () => void
}

/**
 * Presence-scoped, reference-counted slot registration helper backed by
 * `SlotRegistrationStore`. Preserves exact internal reference counting across
 * concurrent handovers and StrictMode while notifying only on `0 <-> >0`
 * transitions and returning a memoized result object.
 */
export function useSlotRegistrationCounter(): SlotRegistrationCounterResult {
  const store = useSlotRegistrationStore()
  const hasRegistered = useSlotPresence(store)
  const count = hasRegistered ? 1 : 0
  return useMemo<SlotRegistrationCounterResult>(
    () => ({
      count,
      hasRegistered,
      register: store.register,
    }),
    [count, hasRegistered, store.register],
  )
}

/**
 * Reads a nullable React context via React 19 `use()` and throws a clear
 * diagnostic error naming `componentName` (and optional provider name) when
 * rendered outside its provider.
 */
export function useRequiredContext<T>(
  context: Context<T | null>,
  componentName: string,
  providerName?: string,
): T {
  const value = use(context)
  if (value === null) {
    const owner =
      providerName ??
      (typeof context.displayName === "string" && context.displayName.length > 0
        ? context.displayName
        : "its required provider")
    throw new Error(`${componentName} must be used within ${owner}.`)
  }
  return value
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

/**
 * Schedules `callback` after two `requestAnimationFrame` ticks (or after the
 * first tick when `shouldStopAfterFirstFrame?.()` returns `true`), allowing
 * React 19 `startTransition` updates to settle without `setTimeout` polling.
 * Falls back to `queueMicrotask` when `requestAnimationFrame` is unavailable.
 * Returns a cancellation function that clears any queued frame or microtask.
 */
export function scheduleDoubleAnimationFrame(
  callback: () => void,
  shouldStopAfterFirstFrame?: () => boolean,
): () => void {
  let cancelled = false
  let firstFrameId: number | null = null
  let secondFrameId: number | null = null

  if (typeof requestAnimationFrame === "function") {
    firstFrameId = requestAnimationFrame(() => {
      firstFrameId = null
      if (cancelled) {
        return
      }
      if (shouldStopAfterFirstFrame?.()) {
        callback()
        return
      }
      secondFrameId = requestAnimationFrame(() => {
        secondFrameId = null
        if (!cancelled) {
          callback()
        }
      })
    })
  } else {
    queueMicrotask(() => {
      if (!cancelled) {
        callback()
      }
    })
  }

  return () => {
    cancelled = true
    if (typeof cancelAnimationFrame === "function") {
      if (firstFrameId !== null) {
        cancelAnimationFrame(firstFrameId)
      }
      if (secondFrameId !== null) {
        cancelAnimationFrame(secondFrameId)
      }
    }
    firstFrameId = null
    secondFrameId = null
  }
}
