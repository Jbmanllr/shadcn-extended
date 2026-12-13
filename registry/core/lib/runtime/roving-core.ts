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

/** Use -1 for no active item, including stale indices after the list shrinks. */
export function normalizeRovingIndex(index: number, length: number): number {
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
let graphemeSegmenter: Intl.Segmenter | null | undefined

function getGraphemeSegmenter(): Intl.Segmenter | null {
  if (graphemeSegmenter !== undefined) {
    return graphemeSegmenter
  }
  graphemeSegmenter =
    typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
      : null
  return graphemeSegmenter
}

function isDisallowedTypeaheadCodePoint(codePoint: number): boolean {
  return (
    codePoint <= 0x1f ||
    (codePoint >= 0x7f && codePoint <= 0x9f) ||
    (codePoint >= 0xd800 && codePoint <= 0xdfff)
  )
}

function hasDisallowedTypeaheadCodePoint(value: string): boolean {
  for (let i = 0; i < value.length;) {
    const codePoint = value.codePointAt(i)
    if (codePoint === undefined || isDisallowedTypeaheadCodePoint(codePoint)) {
      return true
    }
    i += codePoint > 0xffff ? 2 : 1
  }
  return false
}

/**
 * Returns whether `key` represents a single printable Unicode character or
 * grapheme cluster suitable for roving typeahead (supporting non-BMP surrogate
 * pairs while rejecting named keys, control characters, and lone surrogates).
 */
export function isPrintableTypeaheadKey(key: string): boolean {
  if (key.length === 0) {
    return false
  }
  const firstCodePoint = key.codePointAt(0)
  if (firstCodePoint === undefined) {
    return false
  }
  const firstLength = firstCodePoint > 0xffff ? 2 : 1
  if (firstLength === key.length) {
    return !isDisallowedTypeaheadCodePoint(firstCodePoint)
  }
  if (hasDisallowedTypeaheadCodePoint(key)) {
    return false
  }
  const segmenter = getGraphemeSegmenter()
  if (segmenter === null) {
    return false
  }
  let count = 0
  for (const _segment of segmenter.segment(key)) {
    count += 1
    if (count > 1) {
      return false
    }
  }
  return count === 1
}

function isSafeFastPathBoundary(text: string, index: number): boolean {
  if (index === text.length) {
    return true
  }
  const nextCode = text.charCodeAt(index)
  if (
    (nextCode >= 0xdc00 && nextCode <= 0xdfff) ||
    nextCode === 0x200d ||
    (nextCode >= 0xfe00 && nextCode <= 0xfe0f) ||
    (nextCode >= 0x0300 && nextCode <= 0x036f)
  ) {
    return false
  }
  if (index > 0 && text.charCodeAt(index - 1) === 0x200d) {
    return false
  }
  return true
}

function countTypeaheadUnits(
  value: string,
  segmenter: Intl.Segmenter | null,
): number {
  let count = 0
  if (segmenter !== null) {
    for (const _segment of segmenter.segment(value)) {
      count += 1
    }
    return count
  }
  for (let i = 0; i < value.length;) {
    const codePoint = value.codePointAt(i)
    i += codePoint !== undefined && codePoint > 0xffff ? 2 : 1
    count += 1
  }
  return count
}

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
 * `Intl.Collator` search comparison, preserving surrogate-pair/grapheme
 * boundaries and handling collator expansions where prefix lengths differ
 * (such as `"Straße"` vs `"Strasse"`).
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
  if (normalizedLabel.length === 0) {
    return false
  }

  let fastPathCheckedEnd = -1
  if (
    normalizedLabel.length >= normalizedQuery.length &&
    isSafeFastPathBoundary(normalizedLabel, normalizedQuery.length)
  ) {
    fastPathCheckedEnd = normalizedQuery.length
    if (
      collator.compare(
        normalizedLabel.slice(0, normalizedQuery.length),
        normalizedQuery,
      ) === 0
    ) {
      return true
    }
  }

  const segmenter = getGraphemeSegmenter()
  const queryUnits = countTypeaheadUnits(normalizedQuery, segmenter)
  const minUnits = Math.max(1, Math.ceil(queryUnits / 3))
  const maxUnits = queryUnits * 3 + 2

  if (segmenter !== null) {
    let unitCount = 0
    for (const { index, segment } of segmenter.segment(normalizedLabel)) {
      unitCount += 1
      if (unitCount > maxUnits) {
        break
      }
      if (unitCount < minUnits) {
        continue
      }
      const endOffset = index + segment.length
      if (endOffset === fastPathCheckedEnd) {
        continue
      }
      if (
        collator.compare(
          normalizedLabel.slice(0, endOffset),
          normalizedQuery,
        ) === 0
      ) {
        return true
      }
    }
    return false
  }

  let unitCount = 0
  for (let i = 0; i < normalizedLabel.length;) {
    const codePoint = normalizedLabel.codePointAt(i)
    i += codePoint !== undefined && codePoint > 0xffff ? 2 : 1
    unitCount += 1
    if (unitCount > maxUnits) {
      break
    }
    if (unitCount < minUnits || i === fastPathCheckedEnd) {
      continue
    }
    if (collator.compare(normalizedLabel.slice(0, i), normalizedQuery) === 0) {
      return true
    }
  }
  return false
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
 * Owns the clock and query for a single matcher. A policy can ignore a key
 * (null), consume it and save its query, or reject it and clear the query.
 */
export function createBufferedTypeaheadMatcher(
  options: CreateTextTypeaheadMatcherOptions | undefined,
  defaultTimeoutMs: number,
  resolve: (input: {
    readonly key: string
    readonly labels: readonly string[]
    readonly safeIndex: number
    readonly prevBuffer: string
    readonly collator: Intl.Collator
  }) => TypeaheadMatchResult | null,
): TypeaheadMatcher {
  const collator = getTypeaheadCollator(options?.locale)
  const rawTimeout = options?.timeoutMs
  const timeoutMs =
    rawTimeout !== undefined && Number.isFinite(rawTimeout) && rawTimeout > 0
      ? rawTimeout
      : defaultTimeoutMs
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
    if (!isPrintableTypeaheadKey(key) || labels.length === 0) {
      return UNCONSUMED_TYPEAHEAD_RESULT
    }

    const timestamp = now()
    const result = resolve({
      key,
      labels,
      safeIndex: normalizeRovingIndex(currentIndex, labels.length),
      prevBuffer: readActiveBuffer(timestamp),
      collator,
    })
    if (result === null) return UNCONSUMED_TYPEAHEAD_RESULT
    if (result.consumed) {
      buffer = result.query
      lastTimestamp = timestamp
    } else {
      reset()
    }
    return result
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

/**
 * Creates a zero-timer text typeahead matcher using a cached `Intl.Collator`,
 * NFC accent-insensitive prefix matching, repeated-character cycling, and
 * mid-query `Space` handling.
 */
export function createTextTypeaheadMatcher(
  options?: CreateTextTypeaheadMatcherOptions,
): TypeaheadMatcher {
  return createBufferedTypeaheadMatcher(
    options,
    DEFAULT_TEXT_TYPEAHEAD_TIMEOUT_MS,
    ({ key, labels, safeIndex, prevBuffer, collator }) => {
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
          return { matchedIndex, consumed: true, query: candidateQuery }
        }
        return UNCONSUMED_TYPEAHEAD_RESULT
      }

      const isRepeatedSingleChar =
        prevBuffer.length > 0 &&
        prevBuffer !== " " &&
        isPrintableTypeaheadKey(prevBuffer) &&
        collator.compare(prevBuffer.normalize("NFC"), key.normalize("NFC")) ===
          0
      const query = isRepeatedSingleChar ? key : prevBuffer + key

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
    },
  )
}
