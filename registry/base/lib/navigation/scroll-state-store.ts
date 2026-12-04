export type ScrollDirection = "idle" | "up" | "down"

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

export interface ScrollThresholdHysteresis {
  /** Scroll offset (px) at or above which the threshold enters `true`. */
  readonly enter: number
  /** Scroll offset (px) at or below which the threshold exits `false`. */
  readonly exit: number
}

export type ScrollThresholdConfig = number | ScrollThresholdHysteresis

export type ScrollPrimaryThresholdOption = ScrollThresholdConfig | false

export interface ScrollRetractConfig {
  /** Minimum scroll offset (px) before retraction may activate. Defaults to `80`. */
  readonly threshold?: number | undefined
  /** Scroll offset (px) at or below which retraction always reveals. Defaults to `threshold`. */
  readonly revealAtTop?: number | undefined
  /** Cumulative downward scroll delta (px) required to retract. Defaults to `12`. */
  readonly hideDelta?: number | undefined
  /** Cumulative upward scroll delta (px) required to reveal when `showOnScrollUp` is true. Defaults to `8`. */
  readonly showDelta?: number | undefined
  /** Minimum scroll speed (`px / ms`, monotonic `DOMHighResTimeStamp`) required to retract. Defaults to `0`. */
  readonly minVelocity?: number | undefined
  /** Whether upward scroll reveals a retracted state. Defaults to `true`. */
  readonly showOnScrollUp?: boolean | undefined
}

export type ScrollRetractOption = boolean | ScrollRetractConfig

export type ScrollLandmarkElementInput =
  Element | ScrollElementRef<Element> | null

export interface ScrollLandmarkConfig {
  readonly element: ScrollLandmarkElementInput
  /** Explicit `IntersectionObserver` `rootMargin`. Takes precedence over `offset`. */
  readonly rootMargin?: string | undefined
  /** Convenience top offset in pixels applied as `-${offset}px 0px 0px 0px` when `rootMargin` is omitted. */
  readonly offset?: number | undefined
  /** `IntersectionObserver` threshold (`number | readonly number[]`). Defaults to `0`. */
  readonly threshold?: number | readonly number[] | undefined
}

export type ScrollLandmarkInput =
  ScrollLandmarkElementInput | ScrollLandmarkConfig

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

export interface ScrollCssVarsConfig {
  /** DOM element or ref receiving `--<prefix>-y` and `--<prefix>-progress`. */
  readonly element: HTMLElement | ScrollElementRef<HTMLElement> | null
  /** CSS custom property prefix without leading `--`. Defaults to `"scroll"`. */
  readonly prefix?: string | undefined
  /** Whether to write `--<prefix>-y` (in `px`). Defaults to `true`. */
  readonly writeY?: boolean | undefined
  /** Whether to write `--<prefix>-progress` (unitless `0..1`). Defaults to `true`. */
  readonly writeProgress?: boolean | undefined
}

export interface ScrollStateSnapshot<
  TThresholds extends string = string,
  TLandmarks extends string = string,
> {
  readonly scrolled: boolean
  readonly retracted: boolean
  readonly direction: ScrollDirection
  readonly thresholds: Readonly<Record<TThresholds, boolean>>
  readonly landmarks: Readonly<Record<TLandmarks, ScrollLandmarkPhase>>
  readonly passedLandmarks: readonly TLandmarks[]
  readonly activeLandmark: TLandmarks | null
  /** Imperatively reveals a retracted state (`retracted: false`) and clears accumulated retraction delta. */
  readonly reveal: () => void
  /** Imperatively retracts (`retracted: true`) when enabled, attached, unlocked, and retraction is configured. */
  readonly retract: () => void
}

export interface UseScrollStateOptions<
  TThresholds extends string = string,
  TLandmarks extends string = string,
> {
  /** Scroll container (`undefined` -> `window`, `null` or `.current === null` -> idle). */
  readonly container?: ScrollContainerInput
  /** Enables or disables scroll and Scroll Landmark observation. Defaults to `true`. */
  readonly enabled?: boolean | undefined
  /** Primary scrolled threshold (`number | { enter, exit } | false`). Defaults to `{ enter: 8, exit: 0 }`. */
  readonly threshold?: ScrollPrimaryThresholdOption | undefined
  /** Optional named pixel thresholds with optional hysteresis. */
  readonly thresholds?:
    Readonly<Record<TThresholds, ScrollThresholdConfig>> | undefined
  /** Optional named Scroll Landmarks observed via pooled `IntersectionObserver` instances. */
  readonly landmarks?:
    Readonly<Record<TLandmarks, ScrollLandmarkInput>> | undefined
  /** Whether to track scroll `direction` (`"idle" | "up" | "down"`). Defaults to `false`. */
  readonly trackDirection?: boolean | undefined
  /** Cumulative pixel deadband required before `direction` transitions. Defaults to `8`. */
  readonly directionDeadband?: number | undefined
  /** Retraction state machine configuration (`false` disables retraction). Defaults to `false`. */
  readonly retract?: ScrollRetractOption | undefined
  /** Retraction lock: forces `retracted: false` and resets retraction accumulators. Defaults to `false`. */
  readonly locked?: boolean | undefined
  /** Continuous progress range `{ start?, end? }` used by `cssVars` and `onProgress`. */
  readonly range?: ScrollRange | undefined
  /** Opt-in imperative CSS custom properties (`--<prefix>-y`, `--<prefix>-progress`). */
  readonly cssVars?: ScrollCssVarsConfig | undefined
  /** Opt-in imperative progress callback invoked inside the store rAF pipeline without causing React re-renders. */
  readonly onProgress?: ((metrics: ScrollMetrics) => void) | undefined
}

export interface ScrollProgressSubscriptionOptions {
  readonly container?: ScrollContainerInput
  readonly range?: ScrollRange | undefined
  /** When `true`, invokes `onProgress` immediately with current metrics on subscribe. Defaults to `false`. */
  readonly immediate?: boolean | undefined
}

export type ResolvedScrollContainer = Window | HTMLElement

interface ScrollStateController<
  TThresholds extends string = string,
  TLandmarks extends string = string,
> {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => ScrollStateSnapshot<TThresholds, TLandmarks>
  readonly sync: (
    options: UseScrollStateOptions<TThresholds, TLandmarks>,
  ) => void
  readonly dispose: () => void
}

interface NormalizedThreshold {
  readonly enter: number
  readonly exit: number
}

interface NormalizedRetract {
  readonly threshold: number
  readonly revealAtTop: number
  readonly hideDelta: number
  readonly showDelta: number
  readonly minVelocity: number
  readonly showOnScrollUp: boolean
}

interface NormalizedLandmark {
  readonly element: Element | null
  readonly rootMargin: string
  readonly thresholdKey: string
  readonly thresholdInit: number | number[]
}

interface NormalizedCssVars {
  readonly element: HTMLElement
  readonly yProp: string
  readonly progressProp: string
  readonly writeY: boolean
  readonly writeProgress: boolean
}

interface ActiveLandmarkBinding {
  readonly element: Element
  readonly root: Element | null
  readonly rootMargin: string
  readonly thresholdKey: string
  readonly unsubscribe: () => void
}

interface ContainerFrameReading {
  readonly y: number
  readonly maxScroll: number
  readonly deltaY: number
  readonly dt: number
  readonly velocity: number
}

interface DiscreteSubscriberEntry {
  readonly compute: (reading: ContainerFrameReading) => boolean
  readonly notify: () => void
}

interface ProgressSubscriberEntry {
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
}

interface PooledLandmarkObserver {
  readonly observer: IntersectionObserver
  readonly elements: Map<Element, ObservedLandmarkElement>
}

const DEFAULT_PRIMARY_THRESHOLD: NormalizedThreshold = Object.freeze({
  enter: 8,
  exit: 0,
})

const DEFAULT_DIRECTION_DEADBAND = 8
const DEFAULT_CSS_VARS_PREFIX = "scroll"
const DEFAULT_ROOT_MARGIN = "0px 0px 0px 0px"

const ZERO_METRICS: ScrollMetrics = Object.freeze({
  y: 0,
  progress: 0,
  maxScroll: 0,
  velocity: 0,
})

const EMPTY_RECORD: Readonly<Record<string, never>> = Object.freeze({})
const EMPTY_ARRAY: readonly never[] = Object.freeze([])

const DEFAULT_SNAPSHOT: ScrollStateSnapshot<string, string> = Object.freeze({
  scrolled: false,
  retracted: false,
  direction: "idle",
  thresholds: EMPTY_RECORD,
  landmarks: EMPTY_RECORD,
  passedLandmarks: EMPTY_ARRAY,
  activeLandmark: null,
  reveal: noop,
  retract: noop,
})

let containerStores: WeakMap<EventTarget, ContainerScrollStore> | null = null
let viewportLandmarkPools: Map<string, PooledLandmarkObserver> | null = null
let elementLandmarkPools: WeakMap<
  Element,
  Map<string, PooledLandmarkObserver>
> | null = null

function noop(): void {}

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

/**
 * Returns `true` when `input` targets viewport (`window`) scrolling —
 * including `undefined` (SSR-safe default) and `window` on the client.
 * Acts as a `Window` type guard when given an already-resolved container.
 */
export function isWindowScrollContainer(
  input: ResolvedScrollContainer,
): input is Window
export function isWindowScrollContainer(input: ScrollContainerInput): boolean
export function isWindowScrollContainer(input: ScrollContainerInput): boolean {
  return (
    input === undefined || (typeof window !== "undefined" && input === window)
  )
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

function resolveElementInput<T extends Element>(
  input: T | ScrollElementRef<T> | null | undefined,
): T | null {
  if (input === null || input === undefined) {
    return null
  }
  return isScrollElementRef<T>(input) ? (input.current ?? null) : input
}

function isLandmarkConfig(
  input: ScrollLandmarkInput,
): input is ScrollLandmarkConfig {
  return (
    typeof input === "object" &&
    input !== null &&
    "element" in input &&
    !("nodeType" in input)
  )
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min
  }
  return Math.min(max, Math.max(min, value))
}

function nonNegative(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value)
    ? Math.max(0, value)
    : fallback
}

function normalizeThresholdConfig(
  config: ScrollThresholdConfig,
): NormalizedThreshold {
  if (typeof config === "number") {
    const bound = nonNegative(config, 0)
    return { enter: bound, exit: bound }
  }
  const enter = nonNegative(config.enter, 0)
  return { enter, exit: Math.min(enter, nonNegative(config.exit, 0)) }
}

function normalizePrimaryThreshold(
  option: ScrollPrimaryThresholdOption | undefined,
): NormalizedThreshold | null {
  if (option === false) {
    return null
  }
  return option === undefined
    ? DEFAULT_PRIMARY_THRESHOLD
    : normalizeThresholdConfig(option)
}

function normalizeRetractOption(
  option: ScrollRetractOption | undefined,
): NormalizedRetract | null {
  if (option === false || option === undefined) {
    return null
  }
  const cfg = option === true ? undefined : option
  const threshold = nonNegative(cfg?.threshold, 80)
  return {
    threshold,
    revealAtTop: nonNegative(cfg?.revealAtTop, threshold),
    hideDelta: nonNegative(cfg?.hideDelta, 12),
    showDelta: nonNegative(cfg?.showDelta, 8),
    minVelocity: nonNegative(cfg?.minVelocity, 0),
    showOnScrollUp: cfg?.showOnScrollUp ?? true,
  }
}

function normalizeLandmarkInput(
  input: ScrollLandmarkInput,
): NormalizedLandmark {
  if (!isLandmarkConfig(input)) {
    return {
      element: resolveElementInput<Element>(input),
      rootMargin: DEFAULT_ROOT_MARGIN,
      thresholdKey: "0",
      thresholdInit: 0,
    }
  }

  const element = resolveElementInput<Element>(input.element)
  let rootMargin = DEFAULT_ROOT_MARGIN
  if (input.rootMargin !== undefined) {
    rootMargin = input.rootMargin
  } else if (
    input.offset !== undefined &&
    Number.isFinite(input.offset) &&
    input.offset !== 0
  ) {
    rootMargin = `${-input.offset}px 0px 0px 0px`
  }

  const rawThreshold = input.threshold ?? 0
  if (Array.isArray(rawThreshold)) {
    const normalized = rawThreshold.map((value) => clamp(value, 0, 1))
    return {
      element,
      rootMargin,
      thresholdKey: normalized.join(","),
      thresholdInit: normalized,
    }
  }

  const single = clamp(
    typeof rawThreshold === "number" ? rawThreshold : 0,
    0,
    1,
  )
  return {
    element,
    rootMargin,
    thresholdKey: String(single),
    thresholdInit: single,
  }
}

function normalizeCssVarsConfig(
  config: ScrollCssVarsConfig | undefined,
): NormalizedCssVars | null {
  if (config === undefined) {
    return null
  }
  const writeY = config.writeY ?? true
  const writeProgress = config.writeProgress ?? true
  if (!writeY && !writeProgress) {
    return null
  }
  const element = resolveElementInput<HTMLElement>(config.element)
  if (element === null) {
    return null
  }
  const rawPrefix = config.prefix?.trim()
  const prefix =
    rawPrefix !== undefined && rawPrefix.length > 0
      ? rawPrefix.replace(/^--+/, "")
      : DEFAULT_CSS_VARS_PREFIX

  return {
    element,
    yProp: `--${prefix}-y`,
    progressProp: `--${prefix}-progress`,
    writeY,
    writeProgress,
  }
}

function evaluateHysteresis(
  current: boolean,
  y: number,
  bounds: NormalizedThreshold,
): boolean {
  if (bounds.enter === bounds.exit) {
    return bounds.enter === 0 ? y > 0 : y >= bounds.enter
  }
  return current ? y > bounds.exit : y >= bounds.enter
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

function computeScrollProgress(
  y: number,
  maxScroll: number,
  range?: ScrollRange,
): number {
  const start = nonNegative(range?.start, 0)
  const end = nonNegative(range?.end, maxScroll)
  const span = end - start
  if (span <= 0) {
    return end > 0 && y >= end ? 1 : 0
  }
  return clamp((y - start) / span, 0, 1)
}

function readClampedPosition(container: ResolvedScrollContainer): {
  readonly y: number
  readonly maxScroll: number
} {
  if (isWindowScrollContainer(container)) {
    const docEl =
      typeof document !== "undefined" ? document.documentElement : null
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

function getLandmarkPoolMap(
  root: Element | null,
): Map<string, PooledLandmarkObserver> {
  if (root === null) {
    if (viewportLandmarkPools === null) {
      viewportLandmarkPools = new Map()
    }
    return viewportLandmarkPools
  }

  if (elementLandmarkPools === null) {
    elementLandmarkPools = new WeakMap()
  }
  let map = elementLandmarkPools.get(root)
  if (map === undefined) {
    map = new Map()
    elementLandmarkPools.set(root, map)
  }
  return map
}

function subscribePooledLandmark(
  root: Element | null,
  rootMargin: string,
  thresholdKey: string,
  thresholdInit: number | number[],
  element: Element,
  registration: LandmarkListenerRegistration,
): () => void {
  if (typeof IntersectionObserver !== "function") {
    return noop
  }

  const poolKey = `${rootMargin}|${thresholdKey}`
  const poolMap = getLandmarkPoolMap(root)
  let pool = poolMap.get(poolKey)

  if (pool === undefined) {
    const elements = new Map<Element, ObservedLandmarkElement>()
    const observer = new IntersectionObserver(
      (entries) => {
        const pendingNotifies = new Set<() => void>()
        for (const entry of entries) {
          const observed = elements.get(entry.target)
          if (observed === undefined) {
            continue
          }
          const phase = classifyIntersectionEntry(entry)
          observed.lastPhase = phase
          for (const listener of [...observed.listeners]) {
            if (
              observed.listeners.has(listener) &&
              listener.applyPhase(phase)
            ) {
              pendingNotifies.add(listener.notify)
            }
          }
        }
        for (const notify of pendingNotifies) {
          notify()
        }
      },
      { root, rootMargin, threshold: thresholdInit },
    )
    pool = { observer, elements }
    poolMap.set(poolKey, pool)
  }

  let observed = pool.elements.get(element)
  let isNewElement = false
  if (observed === undefined) {
    observed = { listeners: new Set(), lastPhase: null }
    pool.elements.set(element, observed)
    isNewElement = true
  }

  observed.listeners.add(registration)

  if (isNewElement) {
    pool.observer.observe(element)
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
    activePool.elements.delete(element)
    if (activePool.elements.size > 0) {
      return
    }

    activePool.observer.disconnect()
    if (poolMap.get(poolKey) === activePool) {
      poolMap.delete(poolKey)
    }
    if (root === null && viewportLandmarkPools?.size === 0) {
      viewportLandmarkPools = null
    } else if (root !== null && poolMap.size === 0) {
      elementLandmarkPools?.delete(root)
    }
  }
}

function syncStoreProgressResizeObserver(store: ContainerScrollStore): void {
  if (store.progressSubscribers.size > 0) {
    if (store.resizeCleanup !== null) {
      return
    }
    const cleanups: Array<() => void> = []
    if (isWindowScrollContainer(store.container)) {
      store.container.addEventListener("resize", store.handleScroll, {
        passive: true,
      })
      cleanups.push(() => {
        store.container.removeEventListener("resize", store.handleScroll)
      })
      if (
        typeof ResizeObserver === "function" &&
        store.container.document?.documentElement !== undefined
      ) {
        const ro = new ResizeObserver(store.handleScroll)
        ro.observe(store.container.document.documentElement)
        cleanups.push(() => ro.disconnect())
      }
    } else if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(store.handleScroll)
      ro.observe(store.container)
      if (store.container.children !== undefined) {
        for (const child of store.container.children) {
          ro.observe(child)
        }
      } else if (store.container.firstElementChild !== null) {
        ro.observe(store.container.firstElementChild)
      }
      cleanups.push(() => ro.disconnect())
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
  const dt =
    store.lastTimestamp !== null
      ? Math.max(0, timestamp - store.lastTimestamp)
      : 0
  const velocity = dt > 0 && deltaY !== 0 ? deltaY / dt : 0

  store.lastY = y
  store.maxScroll = maxScroll
  store.velocity = velocity
  store.lastTimestamp = timestamp

  const reading: ContainerFrameReading = { y, maxScroll, deltaY, dt, velocity }

  const pendingNotifications: Array<() => void> = []
  for (const subscriber of [...store.discreteSubscribers]) {
    if (
      store.discreteSubscribers.has(subscriber) &&
      subscriber.compute(reading)
    ) {
      pendingNotifications.push(subscriber.notify)
    }
  }

  for (const subscriber of [...store.progressSubscribers]) {
    if (store.progressSubscribers.has(subscriber)) {
      subscriber.onFrame(reading)
    }
  }

  for (const notify of pendingNotifications) {
    notify()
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

function subscribeToContainerSet<TEntry>(
  container: ResolvedScrollContainer,
  getSet: (store: ContainerScrollStore) => Set<TEntry>,
  entry: TEntry,
): () => void {
  const store = acquireContainerStore(container)
  const subscribers = getSet(store)
  subscribers.add(entry)
  syncStoreProgressResizeObserver(store)
  let unsubscribed = false

  return () => {
    if (unsubscribed) {
      return
    }
    unsubscribed = true
    subscribers.delete(entry)
    maybeReleaseContainerStore(store)
  }
}

function buildKeyedRecord<V>(
  keys: readonly string[],
  getValue: (key: string) => V,
): Record<string, V> {
  const record: Record<string, V> = {}
  for (const key of keys) {
    record[key] = getValue(key)
  }
  return record
}

function shallowEqualRecords<V>(
  a: Readonly<Record<string, V>>,
  b: Readonly<Record<string, V>>,
  keys: readonly string[],
): boolean {
  if (Object.keys(a).length !== keys.length) {
    return false
  }
  for (const key of keys) {
    if (a[key] !== b[key]) {
      return false
    }
  }
  return true
}

function shallowEqualArrays<T>(a: readonly T[], b: readonly T[]): boolean {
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

function normalizedThresholdEqual(
  a: NormalizedThreshold | null,
  b: NormalizedThreshold | null,
): boolean {
  if (a === b) {
    return true
  }
  return a !== null && b !== null && a.enter === b.enter && a.exit === b.exit
}

function namedThresholdsEqual(
  a: Readonly<Record<string, NormalizedThreshold>>,
  b: Readonly<Record<string, NormalizedThreshold>>,
  nextKeys: readonly string[],
): boolean {
  if (Object.keys(a).length !== nextKeys.length) {
    return false
  }
  for (const key of nextKeys) {
    if (!normalizedThresholdEqual(a[key] ?? null, b[key] ?? null)) {
      return false
    }
  }
  return true
}

function advanceDirectionalDelta(accum: number, deltaY: number): number {
  return (deltaY > 0 && accum < 0) || (deltaY < 0 && accum > 0)
    ? deltaY
    : accum + deltaY
}

function advanceDirectionState(
  current: ScrollDirection,
  accum: number,
  y: number,
  deltaY: number,
  deadband: number,
): { readonly direction: ScrollDirection; readonly accum: number } {
  if (y <= 0) {
    return { direction: "idle", accum: 0 }
  }
  if (deltaY === 0) {
    return { direction: current, accum }
  }
  const nextAccum = advanceDirectionalDelta(accum, deltaY)
  if (deadband === 0 ? nextAccum > 0 : nextAccum >= deadband) {
    return { direction: "down", accum: 0 }
  }
  if (deadband === 0 ? nextAccum < 0 : -nextAccum >= deadband) {
    return { direction: "up", accum: 0 }
  }
  return { direction: current, accum: nextAccum }
}

function advanceRetractionState(
  current: boolean,
  accum: number,
  reading: ContainerFrameReading,
  config: NormalizedRetract,
): { readonly retracted: boolean; readonly accum: number } {
  const { y, deltaY, dt } = reading
  if (y <= config.revealAtTop) {
    return { retracted: false, accum: 0 }
  }
  if (deltaY === 0) {
    return { retracted: current, accum }
  }

  const nextAccum = advanceDirectionalDelta(accum, deltaY)
  if (!current && deltaY > 0) {
    const crossedHide =
      config.hideDelta === 0 ? nextAccum > 0 : nextAccum >= config.hideDelta
    if (y >= config.threshold && crossedHide) {
      const speed = dt > 0 ? Math.abs(deltaY) / dt : 0
      if (config.minVelocity === 0 || speed >= config.minVelocity) {
        return { retracted: true, accum: 0 }
      }
    }
  } else if (current && deltaY < 0 && config.showOnScrollUp) {
    const crossedShow =
      config.showDelta === 0 ? nextAccum < 0 : -nextAccum >= config.showDelta
    if (crossedShow) {
      return { retracted: false, accum: 0 }
    }
  }

  return { retracted: current, accum: nextAccum }
}

function buildNextSnapshot<
  TThresholds extends string,
  TLandmarks extends string,
>(
  prev: ScrollStateSnapshot<TThresholds, TLandmarks>,
  scrolled: boolean,
  retracted: boolean,
  direction: ScrollDirection,
  thresholdKeys: readonly TThresholds[],
  thresholdState: Readonly<Record<string, boolean>>,
  landmarkKeys: readonly TLandmarks[],
  landmarkState: Readonly<Record<string, ScrollLandmarkPhase>>,
): ScrollStateSnapshot<TThresholds, TLandmarks> | null {
  const nextThresholds = shallowEqualRecords(
    prev.thresholds,
    thresholdState,
    thresholdKeys,
  )
    ? prev.thresholds
    : (Object.freeze({ ...thresholdState }) as Readonly<
        Record<TThresholds, boolean>
      >)

  const nextLandmarks = shallowEqualRecords(
    prev.landmarks,
    landmarkState,
    landmarkKeys,
  )
    ? prev.landmarks
    : (Object.freeze({ ...landmarkState }) as Readonly<
        Record<TLandmarks, ScrollLandmarkPhase>
      >)

  const passed: TLandmarks[] = []
  let firstVisible: TLandmarks | null = null
  let lastPassed: TLandmarks | null = null
  for (const key of landmarkKeys) {
    const phase = landmarkState[key] ?? "upcoming"
    if (phase === "visible" && firstVisible === null) {
      firstVisible = key
    } else if (phase === "passed") {
      passed.push(key)
      lastPassed = key
    }
  }

  const nextPassed = shallowEqualArrays(prev.passedLandmarks, passed)
    ? prev.passedLandmarks
    : Object.freeze(passed)
  const nextActive = firstVisible ?? lastPassed

  if (
    prev.scrolled === scrolled &&
    prev.retracted === retracted &&
    prev.direction === direction &&
    prev.thresholds === nextThresholds &&
    prev.landmarks === nextLandmarks &&
    prev.passedLandmarks === nextPassed &&
    prev.activeLandmark === nextActive
  ) {
    return null
  }

  return Object.freeze({
    scrolled,
    retracted,
    direction,
    thresholds: nextThresholds,
    landmarks: nextLandmarks,
    passedLandmarks: nextPassed,
    activeLandmark: nextActive,
    reveal: prev.reveal,
    retract: prev.retract,
  })
}

class CssVarSlot {
  private host: HTMLElement | null = null
  private prop: string | null = null
  private lastValue: string | null = null

  reconcile(nextHost: HTMLElement | null, nextProp: string | null): boolean {
    if (
      this.host !== null &&
      (nextHost !== this.host || nextProp !== this.prop)
    ) {
      this.clear()
      return true
    }
    return false
  }

  write(host: HTMLElement, prop: string, value: string): void {
    if (this.host !== host || this.prop !== prop || this.lastValue !== value) {
      host.style.setProperty(prop, value)
      this.host = host
      this.prop = prop
      this.lastValue = value
    }
  }

  clear(): void {
    if (this.host !== null && this.prop !== null) {
      this.host.style.removeProperty(this.prop)
    }
    this.host = null
    this.prop = null
    this.lastValue = null
  }
}

class CssVarsWriter {
  private config: NormalizedCssVars | null = null
  private readonly ySlot = new CssVarSlot()
  private readonly progressSlot = new CssVarSlot()

  get isActive(): boolean {
    return this.config !== null
  }

  reconcile(next: NormalizedCssVars | null): boolean {
    const yCleared = this.ySlot.reconcile(
      next !== null && next.writeY ? next.element : null,
      next !== null && next.writeY ? next.yProp : null,
    )
    const progressCleared = this.progressSlot.reconcile(
      next !== null && next.writeProgress ? next.element : null,
      next !== null && next.writeProgress ? next.progressProp : null,
    )

    const prev = this.config
    const configChanged =
      prev?.element !== next?.element ||
      prev?.yProp !== next?.yProp ||
      prev?.progressProp !== next?.progressProp ||
      prev?.writeY !== next?.writeY ||
      prev?.writeProgress !== next?.writeProgress

    this.config = next
    return yCleared || progressCleared || configChanged
  }

  write(y: number, progress: number): void {
    const cfg = this.config
    if (cfg === null) {
      return
    }
    if (cfg.writeY) {
      this.ySlot.write(cfg.element, cfg.yProp, `${y}px`)
    }
    if (cfg.writeProgress) {
      this.progressSlot.write(cfg.element, cfg.progressProp, String(progress))
    }
  }

  clear(): void {
    this.ySlot.clear()
    this.progressSlot.clear()
    this.config = null
  }
}

class ScrollStateControllerImpl<
  TThresholds extends string,
  TLandmarks extends string,
> implements ScrollStateController<TThresholds, TLandmarks> {
  private snapshot: ScrollStateSnapshot<TThresholds, TLandmarks>
  private readonly reactListeners = new Set<() => void>()
  private readonly landmarkBindings = new Map<string, ActiveLandmarkBinding>()
  private readonly cssVarsWriter = new CssVarsWriter()

  private activeContainer: ResolvedScrollContainer | null = null
  private unsubDiscrete: (() => void) | null = null
  private unsubProgress: (() => void) | null = null
  private isSyncing = false
  private enabled = true
  private hasSyncedOnce = false
  private lastRawOptions: {
    readonly enabled: boolean
    readonly resolvedContainer: ResolvedScrollContainer | null
    readonly threshold: ScrollPrimaryThresholdOption | undefined
    readonly thresholds:
      Readonly<Record<string, ScrollThresholdConfig>> | undefined
    readonly landmarks:
      Readonly<Record<string, ScrollLandmarkInput>> | undefined
    readonly trackDirection: boolean | undefined
    readonly directionDeadband: number | undefined
    readonly retract: ScrollRetractOption | undefined
    readonly locked: boolean | undefined
    readonly rangeStart: number | undefined
    readonly rangeEnd: number | undefined
    readonly cssVars: ScrollCssVarsConfig | undefined
    readonly cssVarsElement: HTMLElement | null
    readonly onProgress: ((metrics: ScrollMetrics) => void) | undefined
  } | null = null

  private primaryThreshold: NormalizedThreshold | null =
    DEFAULT_PRIMARY_THRESHOLD
  private thresholdKeys: readonly TThresholds[]
  private namedThresholds: Readonly<Record<string, NormalizedThreshold>> = {}
  private landmarkKeys: readonly TLandmarks[]
  private trackDirection = false
  private directionDeadband = DEFAULT_DIRECTION_DEADBAND
  private retractConfig: NormalizedRetract | null = null
  private locked = false
  private rangeConfig: ScrollRange | undefined = undefined
  private onProgressCallback: ((metrics: ScrollMetrics) => void) | undefined =
    undefined

  private scrolled: boolean
  private retracted: boolean
  private direction: ScrollDirection
  private thresholdState: Record<string, boolean>
  private landmarkState: Record<string, ScrollLandmarkPhase>
  private directionAccum = 0
  private retractAccum = 0

  private readonly discreteEntry: DiscreteSubscriberEntry
  private readonly progressEntry: ProgressSubscriberEntry

  private readonly reveal = (): void => {
    this.retractAccum = 0
    if (!this.retracted) {
      return
    }
    this.retracted = false
    if (this.commitSnapshotIfChanged()) {
      this.notifyReact()
    }
  }

  private readonly retract = (): void => {
    if (
      !this.enabled ||
      this.activeContainer === null ||
      this.locked ||
      this.retractConfig === null
    ) {
      return
    }
    this.retractAccum = 0
    if (this.retracted) {
      return
    }
    this.retracted = true
    if (this.commitSnapshotIfChanged()) {
      this.notifyReact()
    }
  }

  constructor(initialSnapshot: ScrollStateSnapshot<TThresholds, TLandmarks>) {
    this.snapshot = Object.freeze({
      ...initialSnapshot,
      reveal: this.reveal,
      retract: this.retract,
    })
    this.thresholdKeys = Object.keys(
      initialSnapshot.thresholds,
    ) as TThresholds[]
    this.landmarkKeys = Object.keys(initialSnapshot.landmarks) as TLandmarks[]
    this.scrolled = initialSnapshot.scrolled
    this.retracted = initialSnapshot.retracted
    this.direction = initialSnapshot.direction
    this.thresholdState = { ...initialSnapshot.thresholds }
    this.landmarkState = { ...initialSnapshot.landmarks }

    this.discreteEntry = {
      compute: (reading) => this.computeDiscreteFrame(reading),
      notify: this.notifyReact,
    }
    this.progressEntry = {
      onFrame: (reading) => this.handleProgressFrame(reading),
    }
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.reactListeners.add(listener)
    return () => {
      this.reactListeners.delete(listener)
    }
  }

  readonly getSnapshot = (): ScrollStateSnapshot<TThresholds, TLandmarks> =>
    this.snapshot

  readonly sync = (
    options: UseScrollStateOptions<TThresholds, TLandmarks>,
  ): void => {
    const enabled = options.enabled ?? true
    const resolvedContainer = enabled
      ? resolveScrollContainer(options.container)
      : null
    const cssVarsEl = resolveElementInput(options.cssVars?.element)

    const prev = this.lastRawOptions
    if (
      this.hasSyncedOnce &&
      prev !== null &&
      prev.enabled === enabled &&
      prev.resolvedContainer === resolvedContainer &&
      prev.threshold === options.threshold &&
      prev.thresholds === options.thresholds &&
      prev.landmarks === options.landmarks &&
      prev.trackDirection === options.trackDirection &&
      prev.directionDeadband === options.directionDeadband &&
      prev.retract === options.retract &&
      prev.locked === options.locked &&
      prev.rangeStart === options.range?.start &&
      prev.rangeEnd === options.range?.end &&
      prev.cssVars === options.cssVars &&
      prev.cssVarsElement === cssVarsEl &&
      prev.onProgress === options.onProgress &&
      this.landmarksUnchanged(resolvedContainer, options.landmarks)
    ) {
      return
    }
    this.hasSyncedOnce = true
    this.lastRawOptions = {
      enabled,
      resolvedContainer,
      threshold: options.threshold,
      thresholds: options.thresholds,
      landmarks: options.landmarks,
      trackDirection: options.trackDirection,
      directionDeadband: options.directionDeadband,
      retract: options.retract,
      locked: options.locked,
      rangeStart: options.range?.start,
      rangeEnd: options.range?.end,
      cssVars: options.cssVars,
      cssVarsElement: cssVarsEl,
      onProgress: options.onProgress,
    }

    this.enabled = enabled

    const nextPrimaryThreshold = normalizePrimaryThreshold(options.threshold)
    const nextThresholdKeys = (
      options.thresholds !== undefined ? Object.keys(options.thresholds) : []
    ) as TThresholds[]
    const nextNamedThresholds: Record<string, NormalizedThreshold> = {}
    if (options.thresholds !== undefined) {
      for (const key of nextThresholdKeys) {
        const cfg = options.thresholds[key]
        if (cfg !== undefined) {
          nextNamedThresholds[key] = normalizeThresholdConfig(cfg)
        }
      }
    }

    const nextLandmarkKeys = (
      options.landmarks !== undefined ? Object.keys(options.landmarks) : []
    ) as TLandmarks[]

    const thresholdsConfigChanged =
      !normalizedThresholdEqual(this.primaryThreshold, nextPrimaryThreshold) ||
      !namedThresholdsEqual(
        this.namedThresholds,
        nextNamedThresholds,
        nextThresholdKeys,
      )
    const rangeChanged =
      this.rangeConfig?.start !== options.range?.start ||
      this.rangeConfig?.end !== options.range?.end
    const nextCssVars =
      enabled && resolvedContainer !== null
        ? normalizeCssVarsConfig(options.cssVars)
        : null
    const cssVarsChanged = this.cssVarsWriter.reconcile(nextCssVars)
    const hadOnProgress = this.onProgressCallback !== undefined

    this.primaryThreshold = nextPrimaryThreshold
    this.thresholdKeys = nextThresholdKeys
    this.namedThresholds = nextNamedThresholds
    this.landmarkKeys = nextLandmarkKeys
    this.trackDirection = options.trackDirection === true
    this.directionDeadband = nonNegative(
      options.directionDeadband,
      DEFAULT_DIRECTION_DEADBAND,
    )
    this.retractConfig = normalizeRetractOption(options.retract)
    this.rangeConfig = options.range
    this.onProgressCallback = options.onProgress

    this.reconcileKeyedStates()
    this.enforceConfigInvariants(options.locked === true)

    if (!enabled || resolvedContainer === null) {
      this.detachScroll()
      this.detachAllLandmarks()
      this.cssVarsWriter.clear()
      this.resetDiscreteState()
      if (this.commitSnapshotIfChanged()) {
        this.notifyReact()
      }
      return
    }

    const needsDiscreteScroll =
      this.primaryThreshold !== null ||
      this.thresholdKeys.length > 0 ||
      this.trackDirection ||
      this.retractConfig !== null
    const needsProgressScroll =
      this.cssVarsWriter.isActive || this.onProgressCallback !== undefined

    const containerChanged = this.activeContainer !== resolvedContainer
    if (containerChanged) {
      this.detachScroll()
      this.activeContainer = resolvedContainer
      this.retracted = false
      this.direction = "idle"
      this.directionAccum = 0
      this.retractAccum = 0
    }

    const hadDiscreteSub = this.unsubDiscrete !== null
    const hadProgressSub = this.unsubProgress !== null
    const addedOnProgress =
      !hadOnProgress && this.onProgressCallback !== undefined
    this.syncScrollSubscriptions(
      resolvedContainer,
      needsDiscreteScroll,
      needsProgressScroll,
    )
    this.isSyncing = true
    try {
      this.reconcileLandmarks(resolvedContainer, options.landmarks)
    } finally {
      this.isSyncing = false
    }

    // Initial attachment / scrollRestoration sync: updates scrolled, thresholds,
    // and opt-in cssVars/onProgress while keeping retracted = false and direction = "idle".
    const shouldSyncDiscrete =
      needsDiscreteScroll &&
      (containerChanged || !hadDiscreteSub || thresholdsConfigChanged)
    const shouldSyncProgress =
      needsProgressScroll &&
      (containerChanged ||
        !hadProgressSub ||
        cssVarsChanged ||
        rangeChanged ||
        addedOnProgress)

    if (shouldSyncDiscrete || shouldSyncProgress) {
      const { y, maxScroll } = readClampedPosition(resolvedContainer)
      if (shouldSyncDiscrete) {
        this.applyPositionThresholds(y)
      }
      if (shouldSyncProgress) {
        const progress = computeScrollProgress(y, maxScroll, this.rangeConfig)
        this.cssVarsWriter.write(y, progress)
        if (
          this.onProgressCallback !== undefined &&
          (containerChanged || !hadOnProgress || rangeChanged)
        ) {
          this.onProgressCallback(
            Object.freeze({ y, progress, maxScroll, velocity: 0 }),
          )
        }
      }
    }

    if (this.commitSnapshotIfChanged()) {
      this.notifyReact()
    }
  }

  /**
   * Detaches scroll/landmark observers and clears written CSS variables while
   * intentionally preserving `reactListeners` so React 19 StrictMode
   * `dispose() -> sync()` remount cycles keep `useSyncExternalStore` wired.
   */
  readonly dispose = (): void => {
    this.hasSyncedOnce = false
    this.lastRawOptions = null
    this.detachScroll()
    this.detachAllLandmarks()
    this.cssVarsWriter.clear()
  }

  private readonly notifyReact = (): void => {
    for (const listener of [...this.reactListeners]) {
      if (this.reactListeners.has(listener)) {
        listener()
      }
    }
  }

  private commitSnapshotIfChanged(): boolean {
    const next = buildNextSnapshot(
      this.snapshot,
      this.scrolled,
      this.retracted,
      this.direction,
      this.thresholdKeys,
      this.thresholdState,
      this.landmarkKeys,
      this.landmarkState,
    )
    if (next === null) {
      return false
    }
    this.snapshot = next
    return true
  }

  private reconcileKeyedStates(): void {
    this.thresholdState = buildKeyedRecord(
      this.thresholdKeys,
      (key) => this.thresholdState[key] ?? false,
    )
    this.landmarkState = buildKeyedRecord(
      this.landmarkKeys,
      (key) => this.landmarkState[key] ?? "upcoming",
    )
  }

  private enforceConfigInvariants(nextLocked: boolean): void {
    if (nextLocked !== this.locked) {
      this.locked = nextLocked
      this.retractAccum = 0
      if (this.locked) {
        this.retracted = false
      }
    }
    if (this.retractConfig === null) {
      this.retracted = false
      this.retractAccum = 0
    }
    if (!this.trackDirection) {
      this.direction = "idle"
      this.directionAccum = 0
    }
    if (this.primaryThreshold === null) {
      this.scrolled = false
    }
  }

  private syncScrollSubscriptions(
    container: ResolvedScrollContainer,
    needsDiscrete: boolean,
    needsProgress: boolean,
  ): void {
    if (needsDiscrete && this.unsubDiscrete === null) {
      this.unsubDiscrete = subscribeToContainerSet(
        container,
        (store) => store.discreteSubscribers,
        this.discreteEntry,
      )
    } else if (!needsDiscrete && this.unsubDiscrete !== null) {
      this.unsubDiscrete()
      this.unsubDiscrete = null
    }

    if (needsProgress && this.unsubProgress === null) {
      this.unsubProgress = subscribeToContainerSet(
        container,
        (store) => store.progressSubscribers,
        this.progressEntry,
      )
    } else if (!needsProgress && this.unsubProgress !== null) {
      this.unsubProgress()
      this.unsubProgress = null
    }
  }

  private applyPositionThresholds(y: number): void {
    this.scrolled =
      this.primaryThreshold !== null
        ? evaluateHysteresis(this.scrolled, y, this.primaryThreshold)
        : false

    for (const key of this.thresholdKeys) {
      const bounds = this.namedThresholds[key]
      if (bounds !== undefined) {
        this.thresholdState[key] = evaluateHysteresis(
          this.thresholdState[key] ?? false,
          y,
          bounds,
        )
      }
    }
  }

  private computeDiscreteFrame(reading: ContainerFrameReading): boolean {
    this.applyPositionThresholds(reading.y)

    if (this.trackDirection) {
      const dir = advanceDirectionState(
        this.direction,
        this.directionAccum,
        reading.y,
        reading.deltaY,
        this.directionDeadband,
      )
      this.direction = dir.direction
      this.directionAccum = dir.accum
    } else {
      this.direction = "idle"
      this.directionAccum = 0
    }

    if (this.retractConfig === null || this.locked) {
      this.retracted = false
      this.retractAccum = 0
    } else {
      const ret = advanceRetractionState(
        this.retracted,
        this.retractAccum,
        reading,
        this.retractConfig,
      )
      this.retracted = ret.retracted
      this.retractAccum = ret.accum
    }

    return this.commitSnapshotIfChanged()
  }

  private handleProgressFrame(reading: ContainerFrameReading): void {
    const progress = computeScrollProgress(
      reading.y,
      reading.maxScroll,
      this.rangeConfig,
    )
    this.cssVarsWriter.write(reading.y, progress)
    if (this.onProgressCallback !== undefined) {
      this.onProgressCallback(
        Object.freeze({
          y: reading.y,
          progress,
          maxScroll: reading.maxScroll,
          velocity: reading.velocity,
        }),
      )
    }
  }

  private landmarksUnchanged(
    resolvedContainer: ResolvedScrollContainer | null,
    rawLandmarks: Readonly<Record<TLandmarks, ScrollLandmarkInput>> | undefined,
  ): boolean {
    if (rawLandmarks === undefined) {
      return this.landmarkKeys.length === 0 && this.landmarkBindings.size === 0
    }
    const rawKeys = Object.keys(rawLandmarks)
    if (rawKeys.length !== this.landmarkKeys.length) {
      return false
    }
    for (let i = 0; i < rawKeys.length; i += 1) {
      if (rawKeys[i] !== this.landmarkKeys[i]) {
        return false
      }
    }
    if (resolvedContainer === null) {
      return this.landmarkBindings.size === 0
    }
    const ioRoot: Element | null = isWindowScrollContainer(resolvedContainer)
      ? null
      : resolvedContainer
    for (const key of this.landmarkKeys) {
      const rawInput = rawLandmarks[key]
      const normalized =
        rawInput !== undefined
          ? normalizeLandmarkInput(rawInput)
          : {
              element: null,
              rootMargin: DEFAULT_ROOT_MARGIN,
              thresholdKey: "0",
              thresholdInit: 0,
            }
      const existing = this.landmarkBindings.get(key)
      if (normalized.element === null) {
        if (existing !== undefined) {
          return false
        }
        continue
      }
      if (
        existing === undefined ||
        existing.element !== normalized.element ||
        existing.root !== ioRoot ||
        existing.rootMargin !== normalized.rootMargin ||
        existing.thresholdKey !== normalized.thresholdKey
      ) {
        return false
      }
    }
    return true
  }

  private reconcileLandmarks(
    resolvedContainer: ResolvedScrollContainer,
    rawLandmarks: Readonly<Record<TLandmarks, ScrollLandmarkInput>> | undefined,
  ): void {
    const ioRoot: Element | null = isWindowScrollContainer(resolvedContainer)
      ? null
      : resolvedContainer
    const activeKeySet = new Set<string>(this.landmarkKeys)

    for (const [key, binding] of [...this.landmarkBindings.entries()]) {
      if (!activeKeySet.has(key)) {
        binding.unsubscribe()
        this.landmarkBindings.delete(key)
      }
    }

    if (rawLandmarks === undefined) {
      return
    }

    for (const key of this.landmarkKeys) {
      const rawInput = rawLandmarks[key]
      const normalized =
        rawInput !== undefined
          ? normalizeLandmarkInput(rawInput)
          : {
              element: null,
              rootMargin: DEFAULT_ROOT_MARGIN,
              thresholdKey: "0",
              thresholdInit: 0,
            }

      const existing = this.landmarkBindings.get(key)
      if (
        normalized.element !== null &&
        existing !== undefined &&
        existing.element === normalized.element &&
        existing.root === ioRoot &&
        existing.rootMargin === normalized.rootMargin &&
        existing.thresholdKey === normalized.thresholdKey
      ) {
        continue
      }

      if (existing !== undefined) {
        existing.unsubscribe()
        this.landmarkBindings.delete(key)
      }

      if (normalized.element === null) {
        this.landmarkState[key] = "upcoming"
        continue
      }

      const landmarkKey = key
      const unsubscribe = subscribePooledLandmark(
        ioRoot,
        normalized.rootMargin,
        normalized.thresholdKey,
        normalized.thresholdInit,
        normalized.element,
        {
          applyPhase: (phase) => {
            if (this.landmarkState[landmarkKey] === phase) {
              return false
            }
            this.landmarkState[landmarkKey] = phase
            if (this.isSyncing) {
              return false
            }
            return this.commitSnapshotIfChanged()
          },
          notify: this.notifyReact,
        },
      )

      this.landmarkBindings.set(key, {
        element: normalized.element,
        root: ioRoot,
        rootMargin: normalized.rootMargin,
        thresholdKey: normalized.thresholdKey,
        unsubscribe,
      })
    }
  }

  private detachScroll(): void {
    if (this.unsubDiscrete !== null) {
      this.unsubDiscrete()
      this.unsubDiscrete = null
    }
    if (this.unsubProgress !== null) {
      this.unsubProgress()
      this.unsubProgress = null
    }
    this.activeContainer = null
  }

  private detachAllLandmarks(): void {
    for (const binding of this.landmarkBindings.values()) {
      binding.unsubscribe()
    }
    this.landmarkBindings.clear()
  }

  private resetDiscreteState(): void {
    this.scrolled = false
    this.retracted = false
    this.direction = "idle"
    this.directionAccum = 0
    this.retractAccum = 0
    this.thresholdState = buildKeyedRecord(this.thresholdKeys, () => false)
    this.landmarkState = buildKeyedRecord(this.landmarkKeys, () => "upcoming")
  }
}

/**
 * Builds a deterministic, deeply frozen initial top-of-page snapshot for SSR
 * and pre-hydration rendering with zero module-level mutable server state.
 */
export function createInitialScrollSnapshot<
  TThresholds extends string = string,
  TLandmarks extends string = string,
>(
  thresholdKeys: readonly TThresholds[],
  landmarkKeys: readonly TLandmarks[],
): ScrollStateSnapshot<TThresholds, TLandmarks> {
  if (thresholdKeys.length === 0 && landmarkKeys.length === 0) {
    return DEFAULT_SNAPSHOT as unknown as ScrollStateSnapshot<
      TThresholds,
      TLandmarks
    >
  }

  const thresholds = buildKeyedRecord(thresholdKeys, () => false)
  const landmarks = buildKeyedRecord(landmarkKeys, () => "upcoming" as const)

  return Object.freeze({
    scrolled: false,
    retracted: false,
    direction: "idle" as const,
    thresholds: Object.freeze(thresholds) as Readonly<
      Record<TThresholds, boolean>
    >,
    landmarks: Object.freeze(landmarks) as Readonly<
      Record<TLandmarks, ScrollLandmarkPhase>
    >,
    passedLandmarks: EMPTY_ARRAY as readonly TLandmarks[],
    activeLandmark: null,
    reveal: noop,
    retract: noop,
  })
}

/**
 * Creates an imperative per-hook scroll controller that manages shared container
 * subscriptions, pooled `IntersectionObserver` Scroll Landmarks, deduplicated
 * CSS custom property writes, discrete state transitions, and snapshot stability.
 */
export function createScrollStateController<
  TThresholds extends string = string,
  TLandmarks extends string = string,
>(
  initialSnapshot: ScrollStateSnapshot<TThresholds, TLandmarks>,
): ScrollStateController<TThresholds, TLandmarks> {
  return new ScrollStateControllerImpl(initialSnapshot)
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
  const existingStore = containerStores?.get(resolved)
  const velocity = existingStore !== undefined ? existingStore.velocity : 0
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

  const unsubscribe = subscribeToContainerSet(
    resolved,
    (store) => store.progressSubscribers,
    entry,
  )

  if (options?.immediate === true) {
    onProgress(readScrollMetrics(resolved, range))
  }

  return unsubscribe
}
