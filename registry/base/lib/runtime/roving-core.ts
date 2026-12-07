export interface ActiveOptionStore {
  readonly getActiveId: () => string | null
  readonly setActiveId: (id: string | null) => void
  readonly subscribe: (listener: () => void) => () => void
  readonly requestSync: () => void
  readonly bindSync: (syncFn: (() => void) | null) => void
}

/**
 * External store tracking the currently active option ID for roving `tabindex`
 * containers, with optional microtask-batched sync coalescing compatible with
 * React's `useSyncExternalStore` and StrictMode mount/unmount cycles.
 */
export function createActiveOptionStore(
  initialActiveId: string | null = null,
): ActiveOptionStore {
  let activeId: string | null = initialActiveId
  let syncFn: (() => void) | null = null
  let syncScheduled = false
  let syncGeneration = 0
  const listeners = new Set<() => void>()

  return {
    getActiveId() {
      return activeId
    },
    setActiveId(nextId) {
      if (Object.is(activeId, nextId)) {
        return
      }
      activeId = nextId
      for (const listener of [...listeners]) {
        if (listeners.has(listener)) {
          listener()
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    requestSync() {
      if (syncFn === null || syncScheduled) {
        return
      }
      syncScheduled = true
      const scheduledGeneration = syncGeneration
      queueMicrotask(() => {
        if (scheduledGeneration !== syncGeneration || syncFn === null) {
          return
        }
        syncScheduled = false
        syncFn()
      })
    },
    bindSync(nextSyncFn) {
      syncFn = nextSyncFn
      if (nextSyncFn === null) {
        syncGeneration += 1
        syncScheduled = false
      }
    },
  }
}

export interface ResolveLinearRovingOptions {
  /** Number of items skipped by `PageDown` / `PageUp`. Defaults to `10`. */
  readonly pageStep?: number | undefined
  /** Wraps past the first/last item on `ArrowUp` / `ArrowDown`. */
  readonly loop?: boolean | undefined
}

const DEFAULT_PAGE_STEP = 10

function normalizeRovingIndex(index: number, length: number): number {
  if (!Number.isInteger(index) || index < 0 || index >= length) {
    return -1
  }
  return index
}

/**
 * Resolves the next active index for vertical 1D roving navigation
 * (`ArrowDown`, `ArrowUp`, `Home`, `End`, `PageDown`, `PageUp`) with optional
 * `loop` wrapping and `pageStep`. Returns `null` when `length <= 0` or `key` is
 * unhandled.
 */
export function resolveLinearRovingIndex(
  key: string,
  currentIndex: number,
  length: number,
  options?: ResolveLinearRovingOptions,
): number | null {
  if (!Number.isInteger(length) || length <= 0) {
    return null
  }

  const loop = options?.loop === true
  const rawStep = options?.pageStep
  const pageStep =
    rawStep !== undefined && Number.isFinite(rawStep) && rawStep >= 1
      ? Math.floor(rawStep)
      : DEFAULT_PAGE_STEP
  const index = normalizeRovingIndex(currentIndex, length)

  if (key === "ArrowDown" || key === "ArrowUp") {
    const arrowStep = key === "ArrowDown" ? 1 : -1
    if (index === -1) {
      return arrowStep > 0 ? 0 : length - 1
    }
    if (loop) {
      return (index + arrowStep + length) % length
    }
    return Math.max(0, Math.min(length - 1, index + arrowStep))
  }

  if (key === "Home") {
    return 0
  }
  if (key === "End") {
    return length - 1
  }
  if (key === "PageDown" || key === "PageUp") {
    const base = index === -1 ? 0 : index
    return key === "PageDown"
      ? Math.min(base + pageStep, length - 1)
      : Math.max(base - pageStep, 0)
  }

  return null
}

export interface CreateTextTypeaheadMatcherOptions {
  readonly locale?: string | undefined
  readonly timeoutMs?: number | undefined
  readonly now?: (() => number) | undefined
}

export interface TypeaheadMatchResult {
  readonly matchedIndex: number
  readonly consumed: boolean
  readonly query: string
}

export interface TypeaheadMatcher {
  readonly collator: Intl.Collator
  readonly match: (
    key: string,
    labels: readonly string[],
    currentIndex: number,
  ) => TypeaheadMatchResult
  readonly isActive: (now?: number) => boolean
  readonly getBuffer: () => string
  readonly reset: () => void
}

const DEFAULT_TEXT_TYPEAHEAD_TIMEOUT_MS = 500
const MAX_COLLATOR_CACHE_SIZE = 32
const MAX_WARNED_LOCALES = 256
const COLLATOR_CACHE = new Map<string, Intl.Collator>()
const WARNED_INVALID_LOCALES = new Set<string>()

const UNCONSUMED_TYPEAHEAD_RESULT: TypeaheadMatchResult = Object.freeze({
  matchedIndex: -1,
  consumed: false,
  query: "",
})

declare const process: { readonly env: { readonly NODE_ENV?: string } }

function warnInvalidLocaleOnce(locale: string): void {
  let isDev: boolean
  try {
    isDev = process.env.NODE_ENV !== "production"
  } catch {
    return
  }
  const key = `invalid-collator-locale:${locale}`
  if (!isDev || WARNED_INVALID_LOCALES.has(key)) {
    return
  }
  if (WARNED_INVALID_LOCALES.size >= MAX_WARNED_LOCALES) {
    const oldestKey = WARNED_INVALID_LOCALES.keys().next().value
    if (oldestKey !== undefined) {
      WARNED_INVALID_LOCALES.delete(oldestKey)
    }
  }
  WARNED_INVALID_LOCALES.add(key)
  console.warn(
    `[shadcn-extended] Invalid locale ${JSON.stringify(locale)} for Intl.Collator; falling back to host locale.`,
  )
}

function normalizeCollatorLocale(
  locale: string | undefined,
): string | undefined {
  if (locale === undefined || locale.length === 0) {
    return undefined
  }
  const trimmed = locale.trim()
  if (trimmed.length === 0) {
    warnInvalidLocaleOnce(locale)
    return undefined
  }
  return trimmed
}

/**
 * Returns a cached `Intl.Collator` for accent- and case-insensitive prefix
 * search (`{ usage: "search", sensitivity: "base" }`), falling back to the
 * host locale on malformed tags.
 */
export function getTypeaheadCollator(locale?: string): Intl.Collator {
  const normalized = normalizeCollatorLocale(locale)
  const key = normalized ?? ""
  const cached = COLLATOR_CACHE.get(key)
  if (cached !== undefined) {
    return cached
  }
  let collator: Intl.Collator
  try {
    collator = new Intl.Collator(normalized, {
      usage: "search",
      sensitivity: "base",
    })
  } catch {
    if (normalized !== undefined) {
      warnInvalidLocaleOnce(normalized)
    }
    const fallbackCached = COLLATOR_CACHE.get("")
    if (fallbackCached !== undefined) {
      collator = fallbackCached
    } else {
      collator = new Intl.Collator(undefined, {
        usage: "search",
        sensitivity: "base",
      })
      COLLATOR_CACHE.set("", collator)
    }
  }
  if (COLLATOR_CACHE.size >= MAX_COLLATOR_CACHE_SIZE) {
    const oldestKey = COLLATOR_CACHE.keys().next().value
    if (oldestKey !== undefined) {
      COLLATOR_CACHE.delete(oldestKey)
    }
  }
  COLLATOR_CACHE.set(key, collator)
  return collator
}

/**
 * Checks whether `label` starts with `query` using NFC normalization and
 * `Intl.Collator` search comparison.
 */
export function startsWithCollator(
  label: string,
  query: string,
  collator: Intl.Collator = getTypeaheadCollator(),
): boolean {
  const normalizedQuery = query.normalize("NFC")
  if (normalizedQuery.length === 0) {
    return true
  }
  const normalizedLabel = label.normalize("NFC")
  if (normalizedLabel.length < normalizedQuery.length) {
    return false
  }
  return (
    collator.compare(
      normalizedLabel.slice(0, normalizedQuery.length),
      normalizedQuery,
    ) === 0
  )
}

export function findCyclicalCollatorMatch(
  labels: readonly string[],
  query: string,
  startIndex: number,
  collator: Intl.Collator,
): number {
  const count = labels.length
  if (count === 0) {
    return -1
  }
  for (let offset = 0; offset < count; offset += 1) {
    const idx = (startIndex + offset) % count
    const candidate = labels[idx]
    if (
      candidate !== undefined &&
      startsWithCollator(candidate, query, collator)
    ) {
      return idx
    }
  }
  return -1
}

/**
 * Creates a zero-timer text typeahead matcher using a cached `Intl.Collator`,
 * NFC accent-insensitive prefix matching, repeated-character cycling, and
 * mid-query `Space` handling.
 */
export function createTextTypeaheadMatcher(
  options?: CreateTextTypeaheadMatcherOptions,
): TypeaheadMatcher {
  const collator = getTypeaheadCollator(options?.locale)
  const rawTimeout = options?.timeoutMs
  const timeoutMs =
    rawTimeout !== undefined && Number.isFinite(rawTimeout) && rawTimeout > 0
      ? rawTimeout
      : DEFAULT_TEXT_TYPEAHEAD_TIMEOUT_MS
  const now = options?.now ?? Date.now

  let buffer = ""
  let lastTimestamp = Number.NEGATIVE_INFINITY

  function isWithinTimeout(timestamp: number): boolean {
    return buffer.length > 0 && timestamp - lastTimestamp < timeoutMs
  }

  function readActiveBuffer(timestamp: number): string {
    if (buffer.length > 0 && !isWithinTimeout(timestamp)) {
      buffer = ""
    }
    return buffer
  }

  function reset(): void {
    buffer = ""
    lastTimestamp = Number.NEGATIVE_INFINITY
  }

  function match(
    key: string,
    labels: readonly string[],
    currentIndex: number,
  ): TypeaheadMatchResult {
    if (key.length !== 1 || labels.length === 0) {
      return UNCONSUMED_TYPEAHEAD_RESULT
    }

    const timestamp = now()
    const prevBuffer = readActiveBuffer(timestamp)
    const safeIndex = normalizeRovingIndex(currentIndex, labels.length)

    if (key === " ") {
      if (prevBuffer.length === 0) {
        return UNCONSUMED_TYPEAHEAD_RESULT
      }
      const candidateQuery = `${prevBuffer} `
      const startIndex = safeIndex >= 0 ? safeIndex : 0
      const matchedIndex = findCyclicalCollatorMatch(
        labels,
        candidateQuery,
        startIndex,
        collator,
      )
      if (matchedIndex !== -1) {
        buffer = candidateQuery
        lastTimestamp = timestamp
        return { matchedIndex, consumed: true, query: candidateQuery }
      }
      reset()
      return UNCONSUMED_TYPEAHEAD_RESULT
    }

    const isRepeatedSingleChar =
      prevBuffer.length === 1 &&
      collator.compare(prevBuffer.normalize("NFC"), key.normalize("NFC")) === 0
    const query = isRepeatedSingleChar ? key : prevBuffer + key
    buffer = query
    lastTimestamp = timestamp

    let startIndex = 0
    if (safeIndex !== -1) {
      startIndex = isRepeatedSingleChar
        ? (safeIndex + 1) % labels.length
        : safeIndex
    }

    const matchedIndex = findCyclicalCollatorMatch(
      labels,
      query,
      startIndex,
      collator,
    )
    return { matchedIndex, consumed: true, query }
  }

  return {
    collator,
    match,
    isActive(timestamp?: number) {
      return isWithinTimeout(timestamp ?? now())
    },
    getBuffer() {
      return readActiveBuffer(now())
    },
    reset,
  }
}
