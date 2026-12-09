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

export type ResolvedScrollContainer = Window | HTMLElement

export interface NormalizedThreshold {
  readonly enter: number
  readonly exit: number
}

export interface NormalizedRetract {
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

export const DEFAULT_PRIMARY_THRESHOLD: NormalizedThreshold = Object.freeze({
  enter: 8,
  exit: 0,
})

const DEFAULT_CSS_VARS_PREFIX = "scroll"
const DEFAULT_ROOT_MARGIN = "0px 0px 0px 0px"
const PASSED_ZONE_TOP_MARGIN_PX = 1_000_000
const SCROLL_IDLE_GAP_MS = 100
const SCROLL_BURST_FRAME_MS = 16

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
    (value as { readonly nodeType?: unknown }).nodeType === 1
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
export function resolveLandmarkObserverRoot(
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

export function nonNegative(
  value: number | undefined,
  fallback: number,
): number {
  return value !== undefined && Number.isFinite(value)
    ? Math.max(0, value)
    : fallback
}

export function normalizeThresholdConfig(
  config: ScrollThresholdConfig,
): NormalizedThreshold {
  if (typeof config === "number") {
    const bound = nonNegative(config, 0)
    return { enter: bound, exit: bound }
  }
  const enter = nonNegative(config.enter, 0)
  return { enter, exit: Math.min(enter, nonNegative(config.exit, 0)) }
}

export function normalizePrimaryThreshold(
  option: ScrollPrimaryThresholdOption | undefined,
): NormalizedThreshold | null {
  if (option === false) {
    return null
  }
  return option === undefined
    ? DEFAULT_PRIMARY_THRESHOLD
    : normalizeThresholdConfig(option)
}

export function normalizeRetractOption(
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

export function normalizeLandmarkInput(
  input: ScrollLandmarkInput | undefined,
): NormalizedLandmark {
  if (input === undefined || !isLandmarkConfig(input)) {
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

export function normalizeCssVarsConfig(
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

export function evaluateHysteresis(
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

export function computeScrollProgress(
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

export function getContainerVelocity(
  container: ResolvedScrollContainer,
): number {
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
  if (tokens.length === 1) {
    const value = tokens[0]!
    return [value, value, value, value]
  }
  if (tokens.length === 2) {
    const [vertical, horizontal] = tokens as [string, string]
    return [vertical, horizontal, vertical, horizontal]
  }
  if (tokens.length === 3) {
    const [top, horizontal, bottom] = tokens as [string, string, string]
    return [top, horizontal, bottom, horizontal]
  }
  if (tokens.length >= 4) {
    const [top, right, bottom, left] = tokens as [
      string,
      string,
      string,
      string,
    ]
    return [top, right, bottom, left]
  }
  return ["0px", "0px", "0px", "0px"]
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

function buildPassedZoneRootMargin(
  rootMargin: string,
  thresholdInit: number | number[],
): {
  readonly rootMargin: string
  readonly topMarginToken: string
  readonly topExpandPx: number
} {
  const [top, right, bottom, left] = parseRootMarginTokens(rootMargin)
  const topLower = top.trim().toLowerCase()
  const topPx = topLower.endsWith("px")
    ? Number.parseFloat(topLower.slice(0, -2))
    : 0
  const topExpandPx =
    Number.isFinite(topPx) && topPx > PASSED_ZONE_TOP_MARGIN_PX / 2
      ? Math.min(10_000_000, Math.ceil(topPx) + PASSED_ZONE_TOP_MARGIN_PX)
      : PASSED_ZONE_TOP_MARGIN_PX

  const minThreshold = Array.isArray(thresholdInit)
    ? thresholdInit.length > 0
      ? Math.min(...thresholdInit)
      : 0
    : thresholdInit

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
    const height = (root as Element).clientHeight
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

interface ObserverHostWindow extends Window {
  readonly IntersectionObserver?: typeof IntersectionObserver | undefined
  readonly ResizeObserver?: typeof ResizeObserver | undefined
  readonly MutationObserver?: typeof MutationObserver | undefined
}

function getWindowIntersectionObserver(
  win: Window | null,
): typeof IntersectionObserver | null {
  const ctor = (win as ObserverHostWindow | null)?.IntersectionObserver
  if (typeof ctor === "function") {
    return ctor
  }
  return typeof IntersectionObserver === "function"
    ? IntersectionObserver
    : null
}

function getWindowResizeObserver(
  win: Window | null,
): typeof ResizeObserver | null {
  const ctor = (win as ObserverHostWindow | null)?.ResizeObserver
  if (typeof ctor === "function") {
    return ctor
  }
  return typeof ResizeObserver === "function" ? ResizeObserver : null
}

function getWindowMutationObserver(
  win: Window | null,
): typeof MutationObserver | null {
  const ctor = (win as ObserverHostWindow | null)?.MutationObserver
  if (typeof ctor === "function") {
    return ctor
  }
  return typeof MutationObserver === "function" ? MutationObserver : null
}

export function subscribePooledLandmark(
  root: Element | Document | null,
  rootMargin: string,
  thresholdKey: string,
  thresholdInit: number | number[],
  element: Element,
  registration: LandmarkListenerRegistration,
  observerWindow?: Window | null,
): () => void {
  const rootWindow =
    observerWindow ??
    (root !== null && "defaultView" in root
      ? root.defaultView
      : root !== null && "ownerDocument" in root
        ? (root.ownerDocument?.defaultView ?? null)
        : null)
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
      pendingNotifies: Set<() => void>,
    ): void => {
      observed.lastPhase = phase
      for (const listener of [...observed.listeners]) {
        if (observed.listeners.has(listener) && listener.applyPhase(phase)) {
          pendingNotifies.add(listener.notify)
        }
      }
    }
    const observer = new ObserverCtor(
      (entries) => {
        const pendingNotifies = new Set<() => void>()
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
        for (const notify of pendingNotifies) {
          notify()
        }
      },
      { root, rootMargin, threshold: thresholdInit },
    )
    const companionObserver = new ObserverCtor(
      (entries) => {
        const pendingNotifies = new Set<() => void>()
        for (const entry of entries) {
          const observed = elements.get(entry.target)
          if (
            observed === undefined ||
            observed.lastPrimaryIntersecting === true
          ) {
            continue
          }
          const effectiveRootTop = resolveCompanionEffectiveRootTop(
            entry,
            observed,
            root,
            rootWindow,
            companionConfig.topMarginToken,
            companionConfig.topExpandPx,
          )
          let nextPhase: ScrollLandmarkPhase | null = null
          if (entry.isIntersecting) {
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
        for (const notify of pendingNotifies) {
          notify()
        }
      },
      { root, rootMargin: companionConfig.rootMargin, threshold: 0 },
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

function shallowEqualRecords<V>(
  a: Readonly<Record<string, V>>,
  b: Readonly<Record<string, V>>,
  keys: readonly string[],
): boolean {
  const prevKeys = Object.keys(a)
  if (prevKeys.length !== keys.length) {
    return false
  }
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]
    if (key === undefined || prevKeys[i] !== key || a[key] !== b[key]) {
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

function advanceDirectionalDelta(accum: number, deltaY: number): number {
  return (deltaY > 0 && accum < 0) || (deltaY < 0 && accum > 0)
    ? deltaY
    : accum + deltaY
}

export function advanceDirectionState(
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

export function advanceRetractionState(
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

export function buildNextSnapshot<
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

export class CssVarsWriter {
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
