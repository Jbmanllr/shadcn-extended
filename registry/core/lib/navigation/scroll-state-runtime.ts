export type ScrollLandmarkPhase = "upcoming" | "visible" | "passed"

export interface ScrollElementRef<T extends Element = HTMLElement> {
  readonly current: T | null
}

/**
 * Scroll container source:
 * - `undefined`: defaults to `window` (viewport scrolling)
 * - `null`: explicitly idle (never falls back to `window`)
 * - `Window | HTMLElement`: direct scroll container
 * - `ScrollElementRef<HTMLElement>`: ref whose `.current === null` stays safely idle
 */
export type ScrollContainerInput =
  Window | HTMLElement | ScrollElementRef<HTMLElement> | null | undefined

export type ResolvedScrollContainer = Window | HTMLElement

export interface ScrollRange {
  /** Scroll offset in pixels where `progress` equals `0`. Defaults to `0`. */
  readonly start?: number | undefined
  /** Scroll offset in pixels where `progress` equals `1`. Defaults to `maxScroll`. */
  readonly end?: number | undefined
}

export interface ScrollMetrics {
  /** Clamped vertical scroll offset (`0 <= y <= maxScroll`). */
  readonly y: number
  /** Clamped continuous progress in `[0, 1]` over the configured `range`. */
  readonly progress: number
  /** Maximum scrollable vertical distance in pixels (`>= 0`). */
  readonly maxScroll: number
  /** Signed vertical scroll velocity in `px / ms` using monotonic timestamps (`+` down, `-` up). */
  readonly velocity: number
}

export interface ScrollProgressSubscriptionOptions {
  readonly container?: ScrollContainerInput
  readonly range?: ScrollRange | undefined
  /** When `true`, invokes `onProgress` immediately with current metrics on subscribe. Defaults to `false`. */
  readonly immediate?: boolean | undefined
}

export interface ContainerFrameReading {
  readonly y: number
  readonly maxScroll: number
  readonly deltaY: number
  readonly dt: number
  readonly velocity: number
}

export interface DiscreteSubscriberEntry {
  readonly compute: (reading: ContainerFrameReading) => boolean
  readonly notify: () => void
}

export interface ProgressSubscriberEntry {
  readonly onFrame: (reading: ContainerFrameReading) => void
}

interface ContainerScrollStore {
  readonly container: ResolvedScrollContainer
  readonly discreteSubscribers: Set<DiscreteSubscriberEntry>
  readonly progressSubscribers: Set<ProgressSubscriberEntry>
  readonly handleScroll: () => void
  resizeCleanup: (() => void) | null
  rafId: number | null
  lastY: number
  maxScroll: number
  velocity: number
  lastTimestamp: DOMHighResTimeStamp | null
}

interface LandmarkListenerRegistration {
  readonly applyPhase: (phase: ScrollLandmarkPhase) => boolean
  readonly notify: () => void
}

interface ObservedLandmarkElement {
  readonly listeners: Set<LandmarkListenerRegistration>
  lastPhase: ScrollLandmarkPhase | null
  lastPrimaryIntersecting: boolean | null
  lastPrimaryRootTop: number | null
  lastPrimaryRootHeight: number | null
}

interface PooledLandmarkObserver {
  readonly observer: IntersectionObserver
  readonly companionObserver: IntersectionObserver
  readonly elements: Map<Element, ObservedLandmarkElement>
}

interface ObserverHostWindow extends Window {
  readonly IntersectionObserver?: typeof IntersectionObserver | undefined
  readonly ResizeObserver?: typeof ResizeObserver | undefined
  readonly MutationObserver?: typeof MutationObserver | undefined
}

const PASSED_ZONE_TOP_MARGIN_PX = 1_000_000
const SCROLL_IDLE_GAP_MS = 100
const SCROLL_BURST_FRAME_MS = 16

const ZERO_METRICS: ScrollMetrics = Object.freeze({
  y: 0,
  progress: 0,
  maxScroll: 0,
  velocity: 0,
})

let containerStores: WeakMap<EventTarget, ContainerScrollStore> | null = null
let viewportLandmarkPools: Map<string, PooledLandmarkObserver> | null = null
let rootLandmarkPools: WeakMap<
  Element | Document,
  Map<string, PooledLandmarkObserver>
> | null = null

export function noop(): void {}

function isClientEnvironment(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.addEventListener === "function" &&
    typeof window.removeEventListener === "function"
  )
}

function isScrollElementRef<T extends Element = HTMLElement>(
  value: unknown,
): value is ScrollElementRef<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    "current" in value &&
    !("nodeType" in value) &&
    !("addEventListener" in value)
  )
}

function isWindowObject(value: unknown): value is Window {
  if (typeof value !== "object" || value === null) {
    return false
  }
  if (typeof window !== "undefined" && value === window) {
    return true
  }
  if ("nodeType" in value) {
    return false
  }
  const candidate = value as {
    readonly window?: unknown
    readonly document?: unknown
  }
  return (
    candidate.window === value &&
    typeof candidate.document === "object" &&
    candidate.document !== null
  )
}

function isElementLikeNode(value: unknown): value is Element {
  return (
    typeof value === "object" &&
    value !== null &&
    "nodeType" in value &&
    value.nodeType === 1
  )
}

/**
 * Returns `true` when `input` targets viewport (`window`) scrolling —
 * including `undefined` (SSR-safe default), the host `window`, and
 * cross-realm same-origin iframe `Window` instances.
 * Acts as a `Window` type guard when given an already-resolved container.
 */
export function isWindowScrollContainer(
  input: ResolvedScrollContainer,
): input is Window
export function isWindowScrollContainer(input: ScrollContainerInput): boolean
export function isWindowScrollContainer(input: ScrollContainerInput): boolean {
  return input === undefined || isWindowObject(input)
}

/**
 * Resolves the `IntersectionObserverInit.root` for a scroll container:
 * - host `window` -> `null` (implicit viewport root)
 * - cross-realm iframe `Window` -> `container.document` (iframe viewport root)
 * - `HTMLElement` -> `container`
 */
function resolveLandmarkObserverRoot(
  container: ResolvedScrollContainer,
): Element | Document | null {
  if (!isWindowScrollContainer(container)) {
    return container
  }
  if (typeof window !== "undefined" && container === window) {
    return null
  }
  return container.document ?? null
}

function resolveContainerWindow(
  container: ResolvedScrollContainer,
): Window | null {
  if (isWindowScrollContainer(container)) {
    return container
  }
  return container.ownerDocument?.defaultView ?? null
}

/**
 * Resolves a `ScrollContainerInput` (`undefined` -> `window`, `null` or
 * unmounted ref -> `null`, direct element/ref -> `Window | HTMLElement`) on
 * the client, returning `null` during SSR.
 */
export function resolveScrollContainer(
  input: ScrollContainerInput,
): ResolvedScrollContainer | null {
  if (!isClientEnvironment()) {
    return null
  }
  if (input === undefined) {
    return window
  }
  if (input === null) {
    return null
  }
  if (isScrollElementRef<HTMLElement>(input)) {
    return input.current ?? null
  }
  return input
}

export function resolveElementInput<T extends Element>(
  input: T | ScrollElementRef<T> | null | undefined,
): T | null {
  if (input === null || input === undefined) {
    return null
  }
  return isScrollElementRef<T>(input) ? (input.current ?? null) : input
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min
  }
  return Math.min(max, Math.max(min, value))
}

export function nonNegative(
  value: number | undefined,
  fallback: number,
): number {
  return value !== undefined && Number.isFinite(value)
    ? Math.max(0, value)
    : fallback
}

function classifyIntersectionEntry(
  entry: IntersectionObserverEntry,
): ScrollLandmarkPhase {
  if (entry.isIntersecting) {
    return "visible"
  }
  const rootTop = entry.rootBounds !== null ? entry.rootBounds.top : 0
  return entry.boundingClientRect.top < rootTop ||
    entry.boundingClientRect.bottom < rootTop
    ? "passed"
    : "upcoming"
}

export function computeScrollProgress(
  y: number,
  maxScroll: number,
  range?: ScrollRange,
): number {
  const start = nonNegative(range?.start, 0)
  const end = nonNegative(range?.end, nonNegative(maxScroll, 0))
  const span = end - start
  if (span <= 0) {
    return Number.isFinite(y) && start > 0 && y >= start ? 1 : 0
  }
  return clamp((y - start) / span, 0, 1)
}

export function readClampedPosition(container: ResolvedScrollContainer): {
  readonly y: number
  readonly maxScroll: number
} {
  if (isWindowScrollContainer(container)) {
    const ownerDoc =
      container.document ??
      (typeof window !== "undefined" &&
      container === window &&
      typeof document !== "undefined"
        ? document
        : null)
    const docEl = ownerDoc?.documentElement ?? null
    const scrollHeight = docEl?.scrollHeight ?? 0
    const viewportHeight = Number.isFinite(container.innerHeight)
      ? container.innerHeight
      : (docEl?.clientHeight ?? 0)
    const maxScroll = Math.max(0, scrollHeight - viewportHeight)
    const rawY = Number.isFinite(container.scrollY)
      ? container.scrollY
      : (docEl?.scrollTop ?? 0)
    return { y: clamp(rawY, 0, maxScroll), maxScroll }
  }

  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight)
  const rawY = Number.isFinite(container.scrollTop) ? container.scrollTop : 0
  return { y: clamp(rawY, 0, maxScroll), maxScroll }
}

function getMonotonicNow(): DOMHighResTimeStamp {
  return typeof performance !== "undefined" &&
    typeof performance.now === "function"
    ? performance.now()
    : 0
}

function scheduleAnimationFrame(callback: FrameRequestCallback): number | null {
  if (typeof requestAnimationFrame === "function") {
    return requestAnimationFrame(callback)
  }
  if (
    typeof window !== "undefined" &&
    typeof window.requestAnimationFrame === "function"
  ) {
    return window.requestAnimationFrame(callback)
  }
  callback(getMonotonicNow())
  return null
}

function cancelScheduledFrame(id: number): void {
  if (typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(id)
  } else if (
    typeof window !== "undefined" &&
    typeof window.cancelAnimationFrame === "function"
  ) {
    window.cancelAnimationFrame(id)
  }
}

function getContainerStores(): WeakMap<EventTarget, ContainerScrollStore> {
  if (containerStores === null) {
    containerStores = new WeakMap()
  }
  return containerStores
}

function getContainerVelocity(container: ResolvedScrollContainer): number {
  const existingStore = containerStores?.get(container)
  return existingStore !== undefined ? existingStore.velocity : 0
}

function getLandmarkPoolMap(
  root: Element | Document | null,
): Map<string, PooledLandmarkObserver> {
  if (root === null) {
    if (viewportLandmarkPools === null) {
      viewportLandmarkPools = new Map()
    }
    return viewportLandmarkPools
  }

  if (rootLandmarkPools === null) {
    rootLandmarkPools = new WeakMap()
  }
  let map = rootLandmarkPools.get(root)
  if (map === undefined) {
    map = new Map()
    rootLandmarkPools.set(root, map)
  }
  return map
}

function parseRootMarginTokens(
  rootMargin: string,
): readonly [string, string, string, string] {
  const tokens = rootMargin
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0)
  const [top = "0px", right = top, bottom = top, left = right] = tokens
  return [top, right, bottom, left]
}

function parseMarginToPx(token: string, referenceHeight: number): number {
  const trimmed = token.trim().toLowerCase()
  if (trimmed.endsWith("px")) {
    const value = Number.parseFloat(trimmed.slice(0, -2))
    return Number.isFinite(value) ? value : 0
  }
  if (trimmed.endsWith("%")) {
    const value = Number.parseFloat(trimmed.slice(0, -1))
    return Number.isFinite(value) ? (value / 100) * referenceHeight : 0
  }
  return 0
}

type PassedZoneCompanionConfig =
  | {
      readonly mode: "above"
      readonly rootMargin: string
      readonly topMarginToken: string
      readonly topExpandPx: number
    }
  | {
      readonly mode: "below"
      readonly rootMargin: string
      readonly topMarginToken: string
      readonly topExpandPx: 0
    }

function expandSentinelMarginPx(token: string): number {
  const lower = token.trim().toLowerCase()
  const px = lower.endsWith("px") ? Number.parseFloat(lower.slice(0, -2)) : 0
  return Number.isFinite(px) && px > PASSED_ZONE_TOP_MARGIN_PX / 2
    ? Math.min(10_000_000, Math.ceil(px) + PASSED_ZONE_TOP_MARGIN_PX)
    : PASSED_ZONE_TOP_MARGIN_PX
}

function buildPassedZoneRootMargin(
  rootMargin: string,
  thresholdInit: number | number[],
): PassedZoneCompanionConfig {
  const [top, right, bottom, left] = parseRootMarginTokens(rootMargin)
  const topLower = top.trim().toLowerCase()
  const topPx = topLower.endsWith("px")
    ? Number.parseFloat(topLower.slice(0, -2))
    : 0
  const minThreshold = Array.isArray(thresholdInit)
    ? thresholdInit.length > 0
      ? Math.min(...thresholdInit)
      : 0
    : thresholdInit

  // IntersectionObserver rootMargin only permits px or % tokens (no calc()), so
  // when threshold > 0 and top is a non-zero pixel offset, observe the
  // complement [effectiveRootTop, +inf) half-plane instead of [-inf, 0].
  if (
    minThreshold > 0 &&
    topLower.endsWith("px") &&
    Number.isFinite(topPx) &&
    topPx !== 0
  ) {
    const bottomExpandPx = expandSentinelMarginPx(bottom)
    return {
      mode: "below",
      rootMargin: `${top} ${expandSentinelMarginPx(right)}px ${bottomExpandPx}px ${expandSentinelMarginPx(left)}px`,
      topMarginToken: top,
      topExpandPx: 0,
    }
  }

  const topExpandPx = expandSentinelMarginPx(top)
  let companionBottom = bottom
  if (minThreshold > 0) {
    if (topLower.endsWith("%")) {
      const pct = Number.parseFloat(topLower.slice(0, -1))
      companionBottom = Number.isFinite(pct) ? `${-100 - pct}%` : "-100%"
    } else {
      companionBottom = "-100%"
    }
  }

  return {
    mode: "above",
    rootMargin: `${topExpandPx}px ${right} ${companionBottom} ${left}`,
    topMarginToken: top,
    topExpandPx,
  }
}

function resolveRootViewportHeight(
  root: Element | Document | null,
  ownerWindow: Window | null,
): number {
  if (root !== null && "clientHeight" in root) {
    const height = root.clientHeight
    if (Number.isFinite(height) && height > 0) {
      return height
    }
  }
  const win = ownerWindow ?? (typeof window !== "undefined" ? window : null)
  if (win !== null && Number.isFinite(win.innerHeight) && win.innerHeight > 0) {
    return win.innerHeight
  }
  return 0
}

function resolveCompanionEffectiveRootTop(
  entry: IntersectionObserverEntry,
  observed: ObservedLandmarkElement,
  root: Element | Document | null,
  ownerWindow: Window | null,
  topMarginToken: string,
  topExpandPx: number,
): number {
  const liveHeight = resolveRootViewportHeight(root, ownerWindow)
  const refHeight =
    liveHeight > 0 ? liveHeight : (observed.lastPrimaryRootHeight ?? 0)
  if (entry.rootBounds !== null && entry.rootBounds.top <= -(topExpandPx / 2)) {
    const liveBaseTop = entry.rootBounds.top + topExpandPx
    return liveBaseTop - parseMarginToPx(topMarginToken, refHeight)
  }
  if (observed.lastPrimaryRootTop !== null) {
    return observed.lastPrimaryRootTop
  }
  const baseTop =
    root !== null &&
    "getBoundingClientRect" in root &&
    typeof root.getBoundingClientRect === "function"
      ? root.getBoundingClientRect().top
      : 0
  return baseTop - parseMarginToPx(topMarginToken, refHeight)
}

function getWindowObserver<K extends keyof ObserverHostWindow>(
  win: Window | null,
  key: K,
  fallback: ObserverHostWindow[K],
): NonNullable<ObserverHostWindow[K]> | null {
  const ctor = (win as ObserverHostWindow | null)?.[key]
  if (typeof ctor === "function") {
    return ctor
  }
  return typeof fallback === "function" ? fallback : null
}

function getWindowIntersectionObserver(
  win: Window | null,
): typeof IntersectionObserver | null {
  return getWindowObserver(
    win,
    "IntersectionObserver",
    typeof IntersectionObserver === "function"
      ? IntersectionObserver
      : undefined,
  )
}

function getWindowResizeObserver(
  win: Window | null,
): typeof ResizeObserver | null {
  return getWindowObserver(
    win,
    "ResizeObserver",
    typeof ResizeObserver === "function" ? ResizeObserver : undefined,
  )
}

function getWindowMutationObserver(
  win: Window | null,
): typeof MutationObserver | null {
  return getWindowObserver(
    win,
    "MutationObserver",
    typeof MutationObserver === "function" ? MutationObserver : undefined,
  )
}

interface PendingLandmarkNotification {
  readonly observed: ObservedLandmarkElement
  readonly listener: LandmarkListenerRegistration
}

function flushLandmarkNotifications(
  pending: readonly PendingLandmarkNotification[],
): void {
  const notified = new Set<() => void>()
  for (const item of pending) {
    if (
      !item.observed.listeners.has(item.listener) ||
      notified.has(item.listener.notify)
    ) {
      continue
    }
    notified.add(item.listener.notify)
    item.listener.notify()
  }
}

export function subscribePooledLandmark(
  container: ResolvedScrollContainer,
  rootMargin: string,
  thresholdKey: string,
  thresholdInit: number | number[],
  element: Element,
  registration: LandmarkListenerRegistration,
): () => void {
  const root = resolveLandmarkObserverRoot(container)
  const rootWindow = resolveContainerWindow(container)
  const ObserverCtor = getWindowIntersectionObserver(rootWindow)
  if (ObserverCtor === null) {
    return noop
  }

  const poolKey = `${rootMargin}|${thresholdKey}`
  const poolMap = getLandmarkPoolMap(root)
  let pool = poolMap.get(poolKey)

  if (pool === undefined) {
    const elements = new Map<Element, ObservedLandmarkElement>()
    const companionConfig = buildPassedZoneRootMargin(rootMargin, thresholdInit)
    const notifyPhase = (
      observed: ObservedLandmarkElement,
      phase: ScrollLandmarkPhase,
      pendingNotifies: PendingLandmarkNotification[],
    ): void => {
      observed.lastPhase = phase
      for (const listener of [...observed.listeners]) {
        if (observed.listeners.has(listener) && listener.applyPhase(phase)) {
          pendingNotifies.push({ observed, listener })
        }
      }
    }
    const observer = new ObserverCtor(
      (entries) => {
        const pendingNotifies: PendingLandmarkNotification[] = []
        for (const entry of entries) {
          const observed = elements.get(entry.target)
          if (observed === undefined) {
            continue
          }
          observed.lastPrimaryIntersecting = entry.isIntersecting
          observed.lastPrimaryRootTop =
            entry.rootBounds !== null ? entry.rootBounds.top : 0
          if (entry.rootBounds !== null) {
            const rootHeight = entry.rootBounds.bottom - entry.rootBounds.top
            if (Number.isFinite(rootHeight) && rootHeight > 0) {
              observed.lastPrimaryRootHeight = rootHeight
            }
          }
          notifyPhase(
            observed,
            classifyIntersectionEntry(entry),
            pendingNotifies,
          )
        }
        flushLandmarkNotifications(pendingNotifies)
      },
      { root, rootMargin, threshold: thresholdInit },
    )
    const companionObserver = new ObserverCtor(
      (entries) => {
        const pendingNotifies: PendingLandmarkNotification[] = []
        for (const entry of entries) {
          const observed = elements.get(entry.target)
          if (
            observed === undefined ||
            observed.lastPrimaryIntersecting === true
          ) {
            continue
          }
          const effectiveRootTop =
            companionConfig.mode === "below" && entry.rootBounds !== null
              ? entry.rootBounds.top
              : resolveCompanionEffectiveRootTop(
                  entry,
                  observed,
                  root,
                  rootWindow,
                  companionConfig.topMarginToken,
                  companionConfig.topExpandPx,
                )
          const inPassedZone =
            companionConfig.mode === "below"
              ? !entry.isIntersecting
              : entry.isIntersecting
          let nextPhase: ScrollLandmarkPhase | null = null
          if (inPassedZone) {
            if (
              entry.boundingClientRect.top < effectiveRootTop &&
              entry.boundingClientRect.bottom <= effectiveRootTop
            ) {
              nextPhase = "passed"
            }
          } else if (
            entry.boundingClientRect.top >= effectiveRootTop &&
            entry.boundingClientRect.bottom >= effectiveRootTop
          ) {
            nextPhase = "upcoming"
          }
          if (nextPhase === null || observed.lastPhase === nextPhase) {
            continue
          }
          notifyPhase(observed, nextPhase, pendingNotifies)
        }
        flushLandmarkNotifications(pendingNotifies)
      },
      {
        root,
        rootMargin: companionConfig.rootMargin,
        threshold: companionConfig.mode === "below" ? [0, 1] : 0,
      },
    )
    pool = { observer, companionObserver, elements }
    poolMap.set(poolKey, pool)
  }

  let observed = pool.elements.get(element)
  let isNewElement = false
  if (observed === undefined) {
    observed = {
      listeners: new Set(),
      lastPhase: null,
      lastPrimaryIntersecting: null,
      lastPrimaryRootTop: null,
      lastPrimaryRootHeight: null,
    }
    pool.elements.set(element, observed)
    isNewElement = true
  }

  observed.listeners.add(registration)

  if (isNewElement) {
    pool.observer.observe(element)
    pool.companionObserver.observe(element)
  } else if (
    observed.lastPhase !== null &&
    registration.applyPhase(observed.lastPhase)
  ) {
    registration.notify()
  }

  const activePool = pool
  const activeObserved = observed
  let unsubscribed = false

  return () => {
    if (unsubscribed) {
      return
    }
    unsubscribed = true

    activeObserved.listeners.delete(registration)
    if (activeObserved.listeners.size > 0) {
      return
    }

    activePool.observer.unobserve(element)
    activePool.companionObserver.unobserve(element)
    activePool.elements.delete(element)
    if (activePool.elements.size > 0) {
      return
    }

    activePool.observer.disconnect()
    activePool.companionObserver.disconnect()
    if (poolMap.get(poolKey) === activePool) {
      poolMap.delete(poolKey)
    }
    if (root === null && viewportLandmarkPools?.size === 0) {
      viewportLandmarkPools = null
    } else if (root !== null && poolMap.size === 0) {
      rootLandmarkPools?.delete(root)
    }
  }
}

function syncStoreProgressResizeObserver(store: ContainerScrollStore): void {
  if (store.progressSubscribers.size > 0) {
    if (store.resizeCleanup !== null) {
      return
    }
    const cleanups: Array<() => void> = []
    const handleLayoutChange = () => {
      const { y, maxScroll } = readClampedPosition(store.container)
      if (y === store.lastY && maxScroll === store.maxScroll) {
        return
      }
      store.handleScroll()
    }
    const ownerWin = resolveContainerWindow(store.container)
    const ResizeObserverCtor = getWindowResizeObserver(ownerWin)
    const MutationObserverCtor = getWindowMutationObserver(ownerWin)
    if (isWindowScrollContainer(store.container)) {
      store.container.addEventListener("resize", handleLayoutChange, {
        passive: true,
      })
      cleanups.push(() => {
        store.container.removeEventListener("resize", handleLayoutChange)
      })
      if (ResizeObserverCtor !== null) {
        const doc = store.container.document
        const docEl = doc?.documentElement ?? null
        const body = doc?.body ?? null
        if (docEl !== null || body !== null) {
          const ro = new ResizeObserverCtor(handleLayoutChange)
          if (docEl !== null) {
            ro.observe(docEl)
          }
          if (body !== null && body !== docEl) {
            ro.observe(body)
          }
          cleanups.push(() => ro.disconnect())
        }
      }
    } else if (ResizeObserverCtor !== null) {
      const ro = new ResizeObserverCtor(handleLayoutChange)
      ro.observe(store.container)
      if (store.container.children !== undefined) {
        for (const child of store.container.children) {
          ro.observe(child)
        }
      } else if (store.container.firstElementChild !== null) {
        ro.observe(store.container.firstElementChild)
      }
      cleanups.push(() => ro.disconnect())
      if (MutationObserverCtor !== null && isElementLikeNode(store.container)) {
        const mo = new MutationObserverCtor((records) => {
          for (const record of records) {
            for (const removed of record.removedNodes) {
              if (isElementLikeNode(removed)) {
                ro.unobserve(removed)
              }
            }
            for (const added of record.addedNodes) {
              if (isElementLikeNode(added)) {
                ro.observe(added)
              }
            }
          }
          handleLayoutChange()
        })
        mo.observe(store.container, { childList: true })
        cleanups.push(() => mo.disconnect())
      }
    }
    store.resizeCleanup = () => {
      for (const fn of cleanups) {
        fn()
      }
    }
    return
  }

  if (store.resizeCleanup !== null) {
    store.resizeCleanup()
    store.resizeCleanup = null
  }
}

function flushContainerStore(
  store: ContainerScrollStore,
  timestamp: DOMHighResTimeStamp,
): void {
  store.rafId = null

  const { y, maxScroll } = readClampedPosition(store.container)
  const deltaY = y - store.lastY
  const rawDt =
    store.lastTimestamp !== null
      ? Math.max(0, timestamp - store.lastTimestamp)
      : null
  const dt =
    deltaY === 0
      ? (rawDt ?? 0)
      : rawDt === null || rawDt > SCROLL_IDLE_GAP_MS
        ? SCROLL_BURST_FRAME_MS
        : rawDt
  const velocity = dt > 0 && deltaY !== 0 ? deltaY / dt : 0

  store.lastY = y
  store.maxScroll = maxScroll
  store.velocity = velocity
  store.lastTimestamp = timestamp

  const reading: ContainerFrameReading = { y, maxScroll, deltaY, dt, velocity }

  const pendingSubscribers: DiscreteSubscriberEntry[] = []
  for (const subscriber of [...store.discreteSubscribers]) {
    if (
      store.discreteSubscribers.has(subscriber) &&
      subscriber.compute(reading)
    ) {
      pendingSubscribers.push(subscriber)
    }
  }

  for (const subscriber of [...store.progressSubscribers]) {
    if (store.progressSubscribers.has(subscriber)) {
      subscriber.onFrame(reading)
    }
  }

  for (const subscriber of pendingSubscribers) {
    if (store.discreteSubscribers.has(subscriber)) {
      subscriber.notify()
    }
  }
}

function acquireContainerStore(
  container: ResolvedScrollContainer,
): ContainerScrollStore {
  const stores = getContainerStores()
  const existing = stores.get(container)
  if (existing !== undefined) {
    return existing
  }

  const initial = readClampedPosition(container)
  const store: ContainerScrollStore = {
    container,
    discreteSubscribers: new Set(),
    progressSubscribers: new Set(),
    handleScroll: () => {
      if (store.rafId !== null) {
        return
      }
      store.rafId = scheduleAnimationFrame((frameTimestamp) => {
        flushContainerStore(store, frameTimestamp)
      })
    },
    resizeCleanup: null,
    rafId: null,
    lastY: initial.y,
    maxScroll: initial.maxScroll,
    velocity: 0,
    lastTimestamp: null,
  }

  container.addEventListener("scroll", store.handleScroll, { passive: true })
  stores.set(container, store)
  return store
}

function maybeReleaseContainerStore(store: ContainerScrollStore): void {
  syncStoreProgressResizeObserver(store)
  if (
    store.discreteSubscribers.size > 0 ||
    store.progressSubscribers.size > 0
  ) {
    return
  }

  store.container.removeEventListener("scroll", store.handleScroll)
  if (store.resizeCleanup !== null) {
    store.resizeCleanup()
    store.resizeCleanup = null
  }
  if (store.rafId !== null) {
    cancelScheduledFrame(store.rafId)
    store.rafId = null
  }
  if (containerStores?.get(store.container) === store) {
    containerStores.delete(store.container)
  }
}

export function subscribeContainerDiscrete(
  container: ResolvedScrollContainer,
  entry: DiscreteSubscriberEntry,
): () => void {
  const store = acquireContainerStore(container)
  store.discreteSubscribers.add(entry)
  let unsubscribed = false

  return () => {
    if (unsubscribed) {
      return
    }
    unsubscribed = true
    store.discreteSubscribers.delete(entry)
    maybeReleaseContainerStore(store)
  }
}

export function subscribeContainerProgress(
  container: ResolvedScrollContainer,
  entry: ProgressSubscriberEntry,
  immediate = false,
): () => void {
  const wasExisting = getContainerStores().has(container)
  const store = acquireContainerStore(container)
  const hadProgressSubscribers = store.progressSubscribers.size > 0
  store.progressSubscribers.add(entry)
  syncStoreProgressResizeObserver(store)

  if (immediate) {
    let y = store.lastY
    let maxScroll = store.maxScroll
    if (wasExisting && !hadProgressSubscribers) {
      const current = readClampedPosition(container)
      y = current.y
      maxScroll = current.maxScroll
    }
    entry.onFrame({
      y,
      maxScroll,
      deltaY: 0,
      dt: 0,
      velocity: store.velocity,
    })
  }

  let unsubscribed = false
  return () => {
    if (unsubscribed) {
      return
    }
    unsubscribed = true
    store.progressSubscribers.delete(entry)
    maybeReleaseContainerStore(store)
  }
}

/**
 * Reads current clamped scroll metrics (`y`, `progress`, `maxScroll`, `velocity`)
 * for `container` (defaults to `window`; `null` or unmounted ref returns zeroed metrics).
 * Safe during SSR with zero server-side mutable state.
 */
export function readScrollMetrics(
  container?: ScrollContainerInput,
  range?: ScrollRange,
): ScrollMetrics {
  const resolved = resolveScrollContainer(container)
  if (resolved === null) {
    return ZERO_METRICS
  }

  const { y, maxScroll } = readClampedPosition(resolved)
  const velocity = getContainerVelocity(resolved)
  const progress = computeScrollProgress(y, maxScroll, range)

  return Object.freeze({ y, progress, maxScroll, velocity })
}

/**
 * Imperatively subscribes to continuous scroll metrics inside the shared
 * passive-scroll + single-rAF container store pipeline (zero React re-renders).
 */
export function subscribeScrollProgress(
  onProgress: (metrics: ScrollMetrics) => void,
  options?: ScrollProgressSubscriptionOptions,
): () => void {
  const resolved = resolveScrollContainer(options?.container)
  if (resolved === null) {
    return noop
  }

  const range = options?.range
  const entry: ProgressSubscriberEntry = {
    onFrame: (reading) => {
      const progress = computeScrollProgress(
        reading.y,
        reading.maxScroll,
        range,
      )
      onProgress(
        Object.freeze({
          y: reading.y,
          progress,
          maxScroll: reading.maxScroll,
          velocity: reading.velocity,
        }),
      )
    },
  }

  return subscribeContainerProgress(
    resolved,
    entry,
    options?.immediate === true,
  )
}
