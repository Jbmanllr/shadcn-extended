import {
  CssVarsWriter,
  DEFAULT_PRIMARY_THRESHOLD,
  advanceDirectionState,
  advanceRetractionState,
  buildNextSnapshot,
  computeScrollProgress,
  evaluateHysteresis,
  getContainerVelocity,
  isWindowScrollContainer,
  nonNegative,
  noop,
  normalizeCssVarsConfig,
  normalizeLandmarkInput,
  normalizePrimaryThreshold,
  normalizeRetractOption,
  normalizeThresholdConfig,
  readClampedPosition,
  resolveLandmarkObserverRoot,
  resolveScrollContainer,
  subscribeContainerDiscrete,
  subscribeContainerProgress,
  subscribePooledLandmark,
  type ContainerFrameReading,
  type DiscreteSubscriberEntry,
  type NormalizedRetract,
  type NormalizedThreshold,
  type ProgressSubscriberEntry,
  type ResolvedScrollContainer,
  type ScrollContainerInput,
  type ScrollCssVarsConfig,
  type ScrollDirection,
  type ScrollLandmarkInput,
  type ScrollLandmarkPhase,
  type ScrollPrimaryThresholdOption,
  type ScrollRange,
  type ScrollRetractOption,
  type ScrollStateSnapshot,
  type ScrollThresholdConfig,
} from "@/lib/scroll-state-runtime"

export { isWindowScrollContainer, resolveScrollContainer }

export type {
  ResolvedScrollContainer,
  ScrollContainerInput,
  ScrollCssVarsConfig,
  ScrollDirection,
  ScrollElementRef,
  ScrollLandmarkConfig,
  ScrollLandmarkElementInput,
  ScrollLandmarkInput,
  ScrollLandmarkPhase,
  ScrollPrimaryThresholdOption,
  ScrollRange,
  ScrollRetractConfig,
  ScrollRetractOption,
  ScrollStateSnapshot,
  ScrollThresholdConfig,
  ScrollThresholdHysteresis,
} from "@/lib/scroll-state-runtime"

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

interface ActiveLandmarkBinding {
  readonly element: Element
  readonly root: Element | Document | null
  readonly rootMargin: string
  readonly thresholdKey: string
  readonly unsubscribe: () => void
}

const DEFAULT_DIRECTION_DEADBAND = 8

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

type NormalizedCssVarsConfig = ReturnType<typeof normalizeCssVarsConfig>

function normalizedThresholdEqual(
  a: NormalizedThreshold | null,
  b: NormalizedThreshold | null,
): boolean {
  if (a === b) {
    return true
  }
  return a !== null && b !== null && a.enter === b.enter && a.exit === b.exit
}

function normalizedRetractEqual(
  a: NormalizedRetract | null,
  b: NormalizedRetract | null,
): boolean {
  if (a === b) {
    return true
  }
  return (
    a !== null &&
    b !== null &&
    a.threshold === b.threshold &&
    a.revealAtTop === b.revealAtTop &&
    a.hideDelta === b.hideDelta &&
    a.showDelta === b.showDelta &&
    a.minVelocity === b.minVelocity &&
    a.showOnScrollUp === b.showOnScrollUp
  )
}

function normalizedCssVarsEqual(
  a: NormalizedCssVarsConfig,
  b: NormalizedCssVarsConfig,
): boolean {
  if (a === b) {
    return true
  }
  return (
    a !== null &&
    b !== null &&
    a.element === b.element &&
    a.yProp === b.yProp &&
    a.progressProp === b.progressProp &&
    a.writeY === b.writeY &&
    a.writeProgress === b.writeProgress
  )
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
  private activeCssVars: NormalizedCssVarsConfig = null

  private primaryThreshold: NormalizedThreshold | null =
    DEFAULT_PRIMARY_THRESHOLD
  private thresholdKeys: readonly TThresholds[]
  private namedThresholds: Readonly<Record<string, NormalizedThreshold>> = {}
  private landmarkKeys: readonly TLandmarks[]
  private trackDirection = false
  private directionDeadband = DEFAULT_DIRECTION_DEADBAND
  private retractConfig: NormalizedRetract | null = null
  private locked = false
  private rangeStart: number | undefined = undefined
  private rangeEnd: number | undefined = undefined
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
    const nextPrimaryThreshold = normalizePrimaryThreshold(options.threshold)
    const nextTrackDirection = options.trackDirection === true
    const nextDirectionDeadband = nonNegative(
      options.directionDeadband,
      DEFAULT_DIRECTION_DEADBAND,
    )
    const nextRetract = normalizeRetractOption(options.retract)
    const nextLocked = options.locked === true
    const nextRangeStart = options.range?.start
    const nextRangeEnd = options.range?.end
    const nextCssVars =
      enabled && resolvedContainer !== null
        ? normalizeCssVarsConfig(options.cssVars)
        : null

    if (
      this.hasSyncedOnce &&
      this.enabled === enabled &&
      this.activeContainer === resolvedContainer &&
      normalizedThresholdEqual(this.primaryThreshold, nextPrimaryThreshold) &&
      this.trackDirection === nextTrackDirection &&
      this.directionDeadband === nextDirectionDeadband &&
      normalizedRetractEqual(this.retractConfig, nextRetract) &&
      this.locked === nextLocked &&
      Object.is(this.rangeStart, nextRangeStart) &&
      Object.is(this.rangeEnd, nextRangeEnd) &&
      normalizedCssVarsEqual(this.activeCssVars, nextCssVars) &&
      this.onProgressCallback === options.onProgress &&
      this.thresholdsUnchanged(options.thresholds) &&
      this.landmarksUnchanged(resolvedContainer, options.landmarks)
    ) {
      return
    }
    this.hasSyncedOnce = true
    this.enabled = enabled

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
      !Object.is(this.rangeStart, nextRangeStart) ||
      !Object.is(this.rangeEnd, nextRangeEnd)
    const cssVarsChanged = this.cssVarsWriter.reconcile(nextCssVars)
    const hadOnProgress = this.onProgressCallback !== undefined

    this.primaryThreshold = nextPrimaryThreshold
    this.thresholdKeys = nextThresholdKeys
    this.namedThresholds = nextNamedThresholds
    this.landmarkKeys = nextLandmarkKeys
    this.trackDirection = nextTrackDirection
    this.directionDeadband = nextDirectionDeadband
    this.retractConfig = nextRetract
    this.rangeStart = nextRangeStart
    this.rangeEnd = nextRangeEnd
    this.rangeConfig =
      nextRangeStart !== undefined || nextRangeEnd !== undefined
        ? { start: nextRangeStart, end: nextRangeEnd }
        : undefined
    this.activeCssVars = nextCssVars
    this.onProgressCallback = options.onProgress

    this.reconcileKeyedStates()
    this.enforceConfigInvariants(nextLocked)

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
    this.activeCssVars = null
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
      this.unsubDiscrete = subscribeContainerDiscrete(
        container,
        this.discreteEntry,
      )
    } else if (!needsDiscrete && this.unsubDiscrete !== null) {
      this.unsubDiscrete()
      this.unsubDiscrete = null
    }

    if (needsProgress && this.unsubProgress === null) {
      this.unsubProgress = subscribeContainerProgress(
        container,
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

  private thresholdsUnchanged(
    rawThresholds:
      Readonly<Record<TThresholds, ScrollThresholdConfig>> | undefined,
  ): boolean {
    if (rawThresholds === undefined) {
      return this.thresholdKeys.length === 0
    }
    const rawKeys = Object.keys(rawThresholds)
    if (rawKeys.length !== this.thresholdKeys.length) {
      return false
    }
    for (let i = 0; i < rawKeys.length; i += 1) {
      const key = rawKeys[i]
      if (key === undefined || key !== this.thresholdKeys[i]) {
        return false
      }
      const rawCfg = rawThresholds[key as TThresholds]
      if (rawCfg === undefined) {
        return false
      }
      const normalized = normalizeThresholdConfig(rawCfg)
      const existing = this.namedThresholds[key]
      if (!normalizedThresholdEqual(existing ?? null, normalized)) {
        return false
      }
    }
    return true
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
    const ioRoot = resolveLandmarkObserverRoot(resolvedContainer)
    for (const key of this.landmarkKeys) {
      const normalized = normalizeLandmarkInput(rawLandmarks[key])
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
    const ioRoot = resolveLandmarkObserverRoot(resolvedContainer)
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
      const normalized = normalizeLandmarkInput(rawLandmarks[key])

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
        if (
          existing.element !== normalized.element ||
          existing.root !== ioRoot
        ) {
          this.landmarkState[key] = "upcoming"
        }
      }

      if (normalized.element === null) {
        this.landmarkState[key] = "upcoming"
        continue
      }

      const landmarkKey = key
      const observerWindow = isWindowScrollContainer(resolvedContainer)
        ? resolvedContainer
        : (resolvedContainer.ownerDocument?.defaultView ?? null)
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
        observerWindow,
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
