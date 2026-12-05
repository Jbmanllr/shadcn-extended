export interface ActiveOptionStore {
  readonly getActiveId: () => string | null
  readonly setActiveId: (id: string | null) => void
  readonly subscribe: (listener: () => void) => () => void
}

export interface ResolveLinearRovingOptions {
  readonly pageStep?: number | undefined
  readonly loop?: boolean | undefined
}

export interface RovingItemRect {
  readonly top: number
  readonly left: number
  readonly width: number
  readonly height: number
}

export interface ResolveGridRovingOptions {
  readonly loop?: boolean | undefined
  readonly dir?: "ltr" | "rtl" | undefined
}

const DEFAULT_PAGE_STEP = 10

/**
 * External store tracking the currently active option ID for roving `tabindex`
 * containers. Compatible with React's `useSyncExternalStore`.
 */
export function createActiveOptionStore(
  initialActiveId: string | null = null,
): ActiveOptionStore {
  let activeId: string | null = initialActiveId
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
      for (const listener of Array.from(listeners)) {
        listener()
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

function normalizeIndex(index: number, length: number): number {
  if (!Number.isInteger(index) || index < 0 || index >= length) {
    return -1
  }
  return index
}

/**
 * Resolves the next active index for 1D vertical roving navigation
 * (`ArrowDown`, `ArrowUp`, `Home`, `End`, `PageDown`, `PageUp`).
 * Returns `null` when `length <= 0` or `key` is not a 1D roving key.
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

  const index = normalizeIndex(currentIndex, length)

  switch (key) {
    case "ArrowDown": {
      if (index === -1) {
        return 0
      }
      if (loop) {
        return (index + 1) % length
      }
      return Math.min(index + 1, length - 1)
    }
    case "ArrowUp": {
      if (index === -1) {
        return length - 1
      }
      if (loop) {
        return (index - 1 + length) % length
      }
      return Math.max(index - 1, 0)
    }
    case "Home":
      return 0
    case "End":
      return length - 1
    case "PageDown": {
      const base = index === -1 ? 0 : index
      return Math.min(base + pageStep, length - 1)
    }
    case "PageUp": {
      const base = index === -1 ? 0 : index
      return Math.max(base - pageStep, 0)
    }
    default:
      return null
  }
}

interface SpatialRow {
  readonly anchorCenterY: number
  readonly anchorHeight: number
  readonly indices: number[]
}

function groupSpatialRows(rects: readonly RovingItemRect[]): SpatialRow[] {
  const rows: SpatialRow[] = []

  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i]
    if (rect === undefined) {
      continue
    }
    const centerY = rect.top + rect.height / 2
    let matchedRow: SpatialRow | undefined

    for (let r = rows.length - 1; r >= 0; r -= 1) {
      const candidate = rows[r]
      if (candidate === undefined) {
        continue
      }
      const tolerance = Math.max(
        4,
        Math.min(candidate.anchorHeight, rect.height) * 0.4,
      )
      if (Math.abs(candidate.anchorCenterY - centerY) <= tolerance) {
        matchedRow = candidate
        break
      }
    }

    if (matchedRow !== undefined) {
      matchedRow.indices.push(i)
    } else {
      rows.push({
        anchorCenterY: centerY,
        anchorHeight: rect.height,
        indices: [i],
      })
    }
  }

  rows.sort((a, b) => a.anchorCenterY - b.anchorCenterY)
  return rows
}

/**
 * Resolves the next active index for 2D spatial grid roving navigation
 * (`ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Home`, `End`) using
 * measured item rectangles. Returns `null` when `rects` is empty or `key` is
 * not a grid navigation key.
 */
export function resolveGridRovingIndex(
  rects: readonly RovingItemRect[],
  currentIndex: number,
  key: string,
  options?: ResolveGridRovingOptions,
): number | null {
  const count = rects.length
  if (count === 0) {
    return null
  }

  if (
    key !== "ArrowLeft" &&
    key !== "ArrowRight" &&
    key !== "ArrowUp" &&
    key !== "ArrowDown" &&
    key !== "Home" &&
    key !== "End"
  ) {
    return null
  }

  const loop = options?.loop === true
  const isRtl = options?.dir === "rtl"
  const index = normalizeIndex(currentIndex, count)

  if (key === "Home") {
    return 0
  }
  if (key === "End") {
    return count - 1
  }

  if (key === "ArrowRight" || key === "ArrowLeft") {
    const step = (key === "ArrowRight" ? 1 : -1) * (isRtl ? -1 : 1)
    if (index === -1) {
      return step > 0 ? 0 : count - 1
    }
    const candidate = index + step
    if (loop) {
      return (candidate + count) % count
    }
    return Math.max(0, Math.min(count - 1, candidate))
  }

  if (index === -1) {
    return key === "ArrowDown" ? 0 : count - 1
  }

  const currentRect = rects[index]
  if (currentRect === undefined) {
    return null
  }

  const rows = groupSpatialRows(rects)
  const rowIdx = rows.findIndex((row) => row.indices.includes(index))
  if (rowIdx === -1) {
    return index
  }

  let nextRowIdx: number
  if (key === "ArrowDown") {
    nextRowIdx = loop
      ? (rowIdx + 1) % rows.length
      : Math.min(rows.length - 1, rowIdx + 1)
  } else {
    nextRowIdx = loop
      ? (rowIdx - 1 + rows.length) % rows.length
      : Math.max(0, rowIdx - 1)
  }

  if (nextRowIdx === rowIdx) {
    return index
  }

  const targetRow = rows[nextRowIdx]
  if (targetRow === undefined || targetRow.indices.length === 0) {
    return index
  }

  const currentCenterX = currentRect.left + currentRect.width / 2
  let bestIndex = targetRow.indices[0] ?? index
  let bestDx = Number.POSITIVE_INFINITY

  for (const candidateIdx of targetRow.indices) {
    const candidateRect = rects[candidateIdx]
    if (candidateRect === undefined) {
      continue
    }
    const dx = Math.abs(
      candidateRect.left + candidateRect.width / 2 - currentCenterX,
    )
    if (dx < bestDx) {
      bestDx = dx
      bestIndex = candidateIdx
    }
  }

  return bestIndex
}

export type TypeaheadMode = "text" | "numeric" | "period"

export interface CreateTypeaheadMatcherOptions {
  readonly mode?: TypeaheadMode | undefined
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
  readonly getBuffer: () => string
  readonly reset: () => void
}

const DEFAULT_TEXT_TYPEAHEAD_TIMEOUT_MS = 500
const DEFAULT_NUMERIC_TYPEAHEAD_TIMEOUT_MS = 700
const MAX_COLLATOR_CACHE_SIZE = 32
const MAX_WARNED_LOCALES = 256
const COLLATOR_CACHE = new Map<string, Intl.Collator>()
const WARNED_INVALID_LOCALES = new Set<string>()

declare const process: {
  readonly env: {
    readonly NODE_ENV?: string
  }
}

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

function warnDevOnce(key: string, message: string): void {
  if (!isDevEnvironment() || WARNED_INVALID_LOCALES.has(key)) {
    return
  }
  if (WARNED_INVALID_LOCALES.size >= MAX_WARNED_LOCALES) {
    const oldestKey = WARNED_INVALID_LOCALES.keys().next().value
    if (oldestKey !== undefined) {
      WARNED_INVALID_LOCALES.delete(oldestKey)
    }
  }
  WARNED_INVALID_LOCALES.add(key)
  console.warn(message)
}

function normalizeCollatorLocale(
  locale: string | undefined,
): string | undefined {
  if (locale === undefined || locale.length === 0) {
    return undefined
  }
  const trimmed = locale.trim()
  if (trimmed.length === 0) {
    warnDevOnce(
      `invalid-collator-locale:${locale}`,
      `[shadcn-extended] Invalid locale ${JSON.stringify(locale)} for Intl.Collator; falling back to host locale.`,
    )
    return undefined
  }
  return trimmed
}

/**
 * Returns a cached `Intl.Collator` configured for accent- and case-insensitive
 * prefix search (`{ usage: "search", sensitivity: "base" }`). Built once per
 * locale rather than per option or keypress, with safe host-locale fallback
 * for malformed locale tags.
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
      warnDevOnce(
        `invalid-collator-locale:${normalized}`,
        `[shadcn-extended] Invalid locale ${JSON.stringify(normalized)} for Intl.Collator; falling back to host locale.`,
      )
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

function normalizeAsciiDigit(char: string): string | null {
  if (char.length !== 1) {
    return null
  }
  const code = char.charCodeAt(0)
  if (code >= 0x30 && code <= 0x39) {
    return char
  }
  if (code >= 0x0660 && code <= 0x0669) {
    return String(code - 0x0660)
  }
  if (code >= 0x06f0 && code <= 0x06f9) {
    return String(code - 0x06f0)
  }
  return null
}

function extractNormalizedDigits(label: string): string {
  let digits = ""
  for (let i = 0; i < label.length; i += 1) {
    const d = normalizeAsciiDigit(label[i] ?? "")
    if (d !== null) {
      digits += d
    }
  }
  return digits
}

function findNumericMatchIndex(
  labels: readonly string[],
  queryDigits: string,
): number {
  const padded = queryDigits.padStart(2, "0")
  const numericValue = Number.parseInt(queryDigits, 10)

  let exactUnpaddedIdx = -1
  let prefixIdx = -1

  for (let i = 0; i < labels.length; i += 1) {
    const raw = labels[i]
    if (raw === undefined) {
      continue
    }
    const labelDigits = extractNormalizedDigits(raw)
    if (labelDigits.length === 0) {
      continue
    }
    if (labelDigits === padded) {
      return i
    }
    if (
      exactUnpaddedIdx === -1 &&
      (labelDigits === queryDigits ||
        Number.parseInt(labelDigits, 10) === numericValue)
    ) {
      exactUnpaddedIdx = i
    }
    if (prefixIdx === -1 && labelDigits.startsWith(queryDigits)) {
      prefixIdx = i
    }
  }

  if (exactUnpaddedIdx !== -1) {
    return exactUnpaddedIdx
  }
  return prefixIdx
}

function findCyclicalCollatorMatch(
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

const UNCONSUMED_RESULT: TypeaheadMatchResult = Object.freeze({
  matchedIndex: -1,
  consumed: false,
  query: "",
})

/**
 * Creates a stateful typeahead matcher supporting:
 * - `"text"`: 500 ms buffer, NFC + `Intl.Collator` prefix match, repeated-char
 *   cycling, and mid-query `Space`.
 * - `"numeric"`: 500–1000 ms (700 ms default) 2-digit numeric entry with
 *   prefix fallback (e.g. `"3"` matching `"30"`).
 * - `"period"`: localized single-character AM/PM matching with cycling when
 *   period labels share an initial character.
 */
export function createTypeaheadMatcher(
  options?: CreateTypeaheadMatcherOptions,
): TypeaheadMatcher {
  const mode: TypeaheadMode = options?.mode ?? "text"
  const collator = getTypeaheadCollator(options?.locale)
  const defaultTimeout =
    mode === "numeric"
      ? DEFAULT_NUMERIC_TYPEAHEAD_TIMEOUT_MS
      : DEFAULT_TEXT_TYPEAHEAD_TIMEOUT_MS
  const rawTimeout = options?.timeoutMs
  const timeoutMs =
    rawTimeout !== undefined && Number.isFinite(rawTimeout) && rawTimeout > 0
      ? rawTimeout
      : defaultTimeout
  const now = options?.now ?? Date.now

  let buffer = ""
  let lastTimestamp = Number.NEGATIVE_INFINITY

  function readActiveBuffer(timestamp: number): string {
    if (buffer.length > 0 && timestamp - lastTimestamp >= timeoutMs) {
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
      return UNCONSUMED_RESULT
    }

    const timestamp = now()
    const prevBuffer = readActiveBuffer(timestamp)
    const safeIndex = normalizeIndex(currentIndex, labels.length)

    if (mode === "period") {
      if (key === " ") {
        return UNCONSUMED_RESULT
      }
      const startIndex = safeIndex >= 0 ? (safeIndex + 1) % labels.length : 0
      const matchedIndex = findCyclicalCollatorMatch(
        labels,
        key,
        startIndex,
        collator,
      )
      if (matchedIndex === -1) {
        return UNCONSUMED_RESULT
      }
      buffer = key
      lastTimestamp = timestamp
      return { matchedIndex, consumed: true, query: key }
    }

    if (mode === "numeric") {
      const digit = normalizeAsciiDigit(key)
      if (digit === null) {
        return UNCONSUMED_RESULT
      }
      const candidateQuery =
        prevBuffer.length === 1 ? prevBuffer + digit : digit
      const directIdx = findNumericMatchIndex(labels, candidateQuery)
      if (directIdx !== -1) {
        buffer = candidateQuery
        lastTimestamp = timestamp
        return {
          matchedIndex: directIdx,
          consumed: true,
          query: candidateQuery,
        }
      }
      if (candidateQuery.length > 1) {
        const fallbackIdx = findNumericMatchIndex(labels, digit)
        buffer = digit
        lastTimestamp = timestamp
        return { matchedIndex: fallbackIdx, consumed: true, query: digit }
      }
      buffer = digit
      lastTimestamp = timestamp
      return { matchedIndex: -1, consumed: true, query: digit }
    }

    // Text mode: mid-query Space keeps buffer alive only if an option matches
    if (key === " ") {
      if (prevBuffer.length === 0) {
        return UNCONSUMED_RESULT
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
      return UNCONSUMED_RESULT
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
    getBuffer() {
      return readActiveBuffer(now())
    },
    reset,
  }
}

export const DEFAULT_OPTION_SELECTOR =
  '[role="option"]:not([aria-disabled="true"])'
export const ENABLED_SLOT_BUTTON_SELECTOR =
  'button[aria-pressed]:not(:disabled):not([aria-disabled="true"])'
export const FOCUSABLE_SLOT_BUTTON_SELECTOR =
  "button[aria-pressed]:not(:disabled)"

export interface RovingItemElementLike {
  readonly id: string
  readonly textContent: string | null
  readonly offsetTop?: number | undefined
  readonly offsetHeight?: number | undefined
  readonly disabled?: boolean | undefined
  readonly getAttribute: (name: string) => string | null
  readonly focus: (options?: FocusOptions) => void
  readonly click?: (() => void) | undefined
  readonly scrollIntoView?:
    ((arg?: boolean | ScrollIntoViewOptions) => void) | undefined
  readonly getBoundingClientRect?: (() => RovingItemRect) | undefined
}

export interface ScrollOverflowContainerLike {
  readonly scrollTop: number
  readonly scrollHeight: number
  readonly clientHeight: number
  readonly toggleAttribute?:
    ((qualifiedName: string, force?: boolean) => boolean) | undefined
  readonly setAttribute?:
    ((qualifiedName: string, value: string) => void) | undefined
  readonly removeAttribute?: ((qualifiedName: string) => void) | undefined
}

export interface RovingContainerElementLike {
  readonly querySelectorAll: (selector: string) => ArrayLike<unknown>
  readonly scrollTop?: number | undefined
  readonly scrollHeight?: number | undefined
  readonly clientHeight?: number | undefined
  readonly scrollTo?: ((options: ScrollToOptions) => void) | undefined
  readonly toggleAttribute?:
    ((qualifiedName: string, force?: boolean) => boolean) | undefined
  readonly setAttribute?:
    ((qualifiedName: string, value: string) => void) | undefined
  readonly removeAttribute?: ((qualifiedName: string) => void) | undefined
}

export interface RovingKeyboardEventLike {
  readonly key: string
  readonly ctrlKey?: boolean | undefined
  readonly metaKey?: boolean | undefined
  readonly altKey?: boolean | undefined
  readonly defaultPrevented?: boolean | undefined
  readonly preventDefault: () => void
}

export interface ScrollOverflowState {
  readonly overflowStart: boolean
  readonly overflowEnd: boolean
}

export type RovingMoveReason = "linear" | "grid" | "typeahead" | "popup-entry"

export interface RovingFocusContext {
  readonly container: RovingContainerElementLike | null
  readonly index: number
  readonly reason: RovingMoveReason
}

export type RovingFocusStrategy<
  TItem extends RovingItemElementLike = RovingItemElementLike,
> = (item: TItem, context: RovingFocusContext) => void

export interface CenteredOffsetTopFocusOptions {
  readonly behavior?: ScrollBehavior | undefined
  readonly prefersReducedMotion?: boolean | (() => boolean) | undefined
  readonly syncOverflow?: boolean | undefined
  readonly overflowThreshold?: number | undefined
}

export interface ActivatePreferredOptionOptions<
  TItem extends RovingItemElementLike = RovingItemElementLike,
> {
  readonly isPreferred?: ((item: TItem) => boolean) | undefined
}

export interface EnsureValidActiveOptionOptions<
  TItem extends RovingItemElementLike = RovingItemElementLike,
> extends ActivatePreferredOptionOptions<TItem> {
  readonly itemSelector?: string | undefined
  readonly disabledBehavior?: "skip" | "focusable" | undefined
  readonly reason?: "unmount" | "disabled" | undefined
}

export type HorizontalKeyBehavior = "ignore" | "callback"

export interface HandleRovingKeyDownOptions<
  TItem extends RovingItemElementLike = RovingItemElementLike,
> {
  readonly container: RovingContainerElementLike | null
  readonly store?: ActiveOptionStore | undefined
  readonly mode?: "linear" | "grid" | undefined
  readonly itemSelector?: string | undefined
  readonly loop?: boolean | undefined
  readonly pageStep?: number | undefined
  readonly dir?: "ltr" | "rtl" | undefined
  readonly horizontalKeys?: HorizontalKeyBehavior | undefined
  readonly onHorizontalNavigate?: ((direction: -1 | 1) => void) | undefined
  readonly typeahead?: TypeaheadMatcher | null | undefined
  readonly labelAttribute?: string | undefined
  readonly getItemLabel?: ((item: TItem) => string) | undefined
  readonly getItemRect?: ((item: TItem) => RovingItemRect) | undefined
  readonly getActiveElement?: (() => unknown) | undefined
  readonly fallbackToStoreActiveId?: boolean | undefined
  readonly focusItem?: RovingFocusStrategy<TItem> | undefined
  readonly activateOnEnter?: boolean | undefined
  readonly activateOnSpace?: boolean | undefined
  readonly allowDisabledActivation?: boolean | undefined
  readonly onMove?:
    ((item: TItem, index: number, reason: RovingMoveReason) => void) | undefined
  readonly onActivate?:
    ((item: TItem, index: number, key: "Enter" | " ") => void) | undefined
}

export interface HandleRovingKeyDownResult<
  TItem extends RovingItemElementLike = RovingItemElementLike,
> {
  readonly handled: boolean
  readonly kind:
    "navigate" | "horizontal" | "typeahead" | "activate" | "ignored"
  readonly item: TItem | null
  readonly index: number
}

export interface HandlePopupEntryKeyDownOptions<
  TItem extends RovingItemElementLike = RovingItemElementLike,
> extends ActivatePreferredOptionOptions<TItem> {
  readonly container: RovingContainerElementLike | null
  readonly store?: ActiveOptionStore | undefined
  readonly itemSelector?: string | undefined
  readonly focusItem?: RovingFocusStrategy<TItem> | undefined
  readonly onMove?:
    ((item: TItem, index: number, reason: RovingMoveReason) => void) | undefined
}

const ZERO_RECT: RovingItemRect = Object.freeze({
  top: 0,
  left: 0,
  width: 0,
  height: 0,
})

function isRovingItemElementLike(
  value: unknown,
): value is RovingItemElementLike {
  if (typeof value !== "object" || value === null) {
    return false
  }
  const candidate = value as Partial<RovingItemElementLike>
  return (
    typeof candidate.getAttribute === "function" &&
    typeof candidate.focus === "function" &&
    typeof candidate.id === "string"
  )
}

function isScrollOverflowContainerLike(
  value: unknown,
): value is ScrollOverflowContainerLike {
  if (typeof value !== "object" || value === null) {
    return false
  }
  const candidate = value as Partial<ScrollOverflowContainerLike>
  return (
    typeof candidate.scrollTop === "number" &&
    typeof candidate.scrollHeight === "number" &&
    typeof candidate.clientHeight === "number"
  )
}

function setPresenceAttribute(
  container: ScrollOverflowContainerLike,
  name: string,
  present: boolean,
): void {
  if (typeof container.toggleAttribute === "function") {
    container.toggleAttribute(name, present)
    return
  }
  if (present) {
    container.setAttribute?.(name, "")
  } else {
    container.removeAttribute?.(name)
  }
}

/**
 * Updates `data-overflow-start` and `data-overflow-end` directly on a scroll
 * container with zero React re-renders per scroll frame.
 */
export function syncScrollOverflowAttributes(
  container: ScrollOverflowContainerLike | null | undefined,
  threshold = 1,
): ScrollOverflowState {
  if (container == null) {
    return { overflowStart: false, overflowEnd: false }
  }
  const safeThreshold =
    Number.isFinite(threshold) && threshold >= 0 ? threshold : 1
  const maxScroll = container.scrollHeight - container.clientHeight
  const hasOverflow = maxScroll > safeThreshold
  const overflowStart = hasOverflow && container.scrollTop > safeThreshold
  const overflowEnd =
    hasOverflow && container.scrollTop < maxScroll - safeThreshold

  setPresenceAttribute(container, "data-overflow-start", overflowStart)
  setPresenceAttribute(container, "data-overflow-end", overflowEnd)

  return { overflowStart, overflowEnd }
}

/**
 * Queries roving items from a container using duck-typed DOM checks (zero
 * `instanceof Element` calls) and a configurable CSS selector.
 */
export function getRovingItems<
  TItem extends RovingItemElementLike = RovingItemElementLike,
>(
  container: RovingContainerElementLike | null | undefined,
  selector: string = DEFAULT_OPTION_SELECTOR,
): TItem[] {
  if (container == null) {
    return []
  }
  const raw = container.querySelectorAll(selector)
  const items: TItem[] = []
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i]
    if (isRovingItemElementLike(entry)) {
      items.push(entry as TItem)
    }
  }
  return items
}

/**
 * Returns whether an item is marked disabled via `aria-disabled="true"` or
 * `disabled`.
 */
export function isRovingItemDisabled(item: RovingItemElementLike): boolean {
  return (
    item.disabled === true ||
    item.getAttribute("aria-disabled") === "true" ||
    item.getAttribute("disabled") !== null
  )
}

/**
 * Resolves an item's typeahead label with strict `data-select-label`
 * precedence — an explicit empty `data-select-label=""` returns `""` instead
 * of falling back to `textContent`.
 */
export function getRovingItemLabel(
  item: RovingItemElementLike,
  labelAttribute = "data-select-label",
): string {
  const explicit = item.getAttribute(labelAttribute)
  if (explicit !== null) {
    return explicit.trim()
  }
  return (item.textContent ?? "").trim()
}

function defaultIsPreferredItem(item: RovingItemElementLike): boolean {
  return (
    item.getAttribute("aria-selected") === "true" ||
    item.getAttribute("aria-pressed") === "true"
  )
}

/**
 * Selects the preferred active option (`aria-selected="true"`,
 * `aria-pressed="true"`, custom predicate, or first item) and updates the
 * `ActiveOptionStore`.
 */
export function activatePreferredOption<
  TItem extends RovingItemElementLike = RovingItemElementLike,
>(
  store: ActiveOptionStore,
  items: readonly TItem[],
  options?: ActivatePreferredOptionOptions<TItem>,
): TItem | null {
  if (items.length === 0) {
    store.setActiveId(null)
    return null
  }
  const isPreferred = options?.isPreferred ?? defaultIsPreferredItem
  const target = items.find(isPreferred) ?? items[0] ?? null
  store.setActiveId(target !== null && target.id.length > 0 ? target.id : null)
  return target
}

/**
 * Re-validates the active roving option when an item unmounts or becomes
 * disabled. In `"focusable"` mode (e.g. `Slots` with
 * `disabledBehavior="focusable"`), disabling a mounted item keeps it active
 * while unmounting promotes the next preferred item.
 */
export function ensureValidActiveOption<
  TItem extends RovingItemElementLike = RovingItemElementLike,
>(
  store: ActiveOptionStore,
  container: RovingContainerElementLike | null | undefined,
  invalidId: string,
  options?: EnsureValidActiveOptionOptions<TItem>,
): TItem | null {
  if (store.getActiveId() !== invalidId) {
    return null
  }
  const selector = options?.itemSelector ?? DEFAULT_OPTION_SELECTOR
  const items = getRovingItems<TItem>(container, selector)

  if (
    options?.disabledBehavior === "focusable" &&
    options.reason === "disabled"
  ) {
    const existing = items.find((item) => item.id === invalidId)
    if (existing !== undefined) {
      return existing
    }
  }

  const remaining = items.filter((item) => item.id !== invalidId)
  return activatePreferredOption(store, remaining, options)
}

/**
 * Computes the clamped `scrollTop` that vertically centers `item` inside
 * `container` using `offsetTop` and `offsetHeight`.
 */
export function computeCenterScrollTop(
  container: Pick<ScrollOverflowContainerLike, "scrollHeight" | "clientHeight">,
  item: Pick<RovingItemElementLike, "offsetTop" | "offsetHeight">,
): number {
  const offsetTop = item.offsetTop ?? 0
  const offsetHeight = item.offsetHeight ?? 0
  const raw = offsetTop - container.clientHeight / 2 + offsetHeight / 2
  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight)
  return Math.max(0, Math.min(maxScroll, raw))
}

/**
 * Focus strategy calling `item.focus()` followed by
 * `item.scrollIntoView(scrollOptions)` (used by `ResponsiveSelect`).
 */
export function createScrollIntoViewFocusStrategy<
  TItem extends RovingItemElementLike = RovingItemElementLike,
>(
  scrollOptions: ScrollIntoViewOptions = { block: "nearest" },
): RovingFocusStrategy<TItem> {
  return (item) => {
    item.focus()
    if (typeof item.scrollIntoView === "function") {
      item.scrollIntoView(scrollOptions)
    }
  }
}

/**
 * Focus strategy calling `item.focus({ preventScroll: true })` and centering
 * via `offsetTop` with `prefers-reduced-motion`-safe `scrollTo` behavior (used
 * by `TimePicker` `Columns` and `List`).
 */
export function createCenteredOffsetTopFocusStrategy<
  TItem extends RovingItemElementLike = RovingItemElementLike,
>(options?: CenteredOffsetTopFocusOptions): RovingFocusStrategy<TItem> {
  const requestedBehavior: ScrollBehavior = options?.behavior ?? "auto"
  const reducedMotionInput = options?.prefersReducedMotion ?? false
  const syncOverflow = options?.syncOverflow !== false
  const overflowThreshold = options?.overflowThreshold ?? 1

  return (item, { container }) => {
    item.focus({ preventScroll: true })
    if (
      container !== null &&
      typeof container.scrollTo === "function" &&
      isScrollOverflowContainerLike(container)
    ) {
      const reduced =
        typeof reducedMotionInput === "function"
          ? reducedMotionInput()
          : reducedMotionInput
      const behavior: ScrollBehavior = reduced ? "auto" : requestedBehavior
      const top = computeCenterScrollTop(container, item)
      container.scrollTo({ top, behavior })
      if (syncOverflow) {
        syncScrollOverflowAttributes(container, overflowThreshold)
      }
    }
  }
}

/**
 * Focus strategy calling `item.focus()` without explicit scroll positioning
 * (used by `TimePicker` `Slots`).
 */
export function createPlainFocusStrategy<
  TItem extends RovingItemElementLike = RovingItemElementLike,
>(): RovingFocusStrategy<TItem> {
  return (item) => {
    item.focus()
  }
}

const DEFAULT_FOCUS_STRATEGY = createScrollIntoViewFocusStrategy({
  block: "nearest",
})

function applyRovingFocus<TItem extends RovingItemElementLike>(
  item: TItem,
  index: number,
  reason: RovingMoveReason,
  container: RovingContainerElementLike | null,
  store: ActiveOptionStore | undefined,
  focusItem: RovingFocusStrategy<TItem>,
  onMove:
    | ((item: TItem, index: number, reason: RovingMoveReason) => void)
    | undefined,
): void {
  if (store !== undefined && item.id.length > 0) {
    store.setActiveId(item.id)
  }
  focusItem(item, { container, index, reason })
  onMove?.(item, index, reason)
}

function getDefaultActiveElement(): unknown {
  return typeof document !== "undefined" ? document.activeElement : null
}

function resolveCurrentItemIndex<TItem extends RovingItemElementLike>(
  items: readonly TItem[],
  getActiveElement: () => unknown,
  store: ActiveOptionStore | undefined,
  fallbackToStoreActiveId: boolean,
): number {
  const activeElement = getActiveElement()
  if (activeElement != null) {
    const activeIdx = items.indexOf(activeElement as TItem)
    if (activeIdx !== -1) {
      return activeIdx
    }
  }
  if (fallbackToStoreActiveId && store !== undefined) {
    const activeId = store.getActiveId()
    if (activeId !== null) {
      return items.findIndex((item) => item.id === activeId)
    }
  }
  return -1
}

const IGNORED_KEY_RESULT: HandleRovingKeyDownResult<never> = Object.freeze({
  handled: false,
  kind: "ignored",
  item: null,
  index: -1,
})

function isHandledRovingKey<TItem extends RovingItemElementLike>(
  key: string,
  mode: "linear" | "grid",
  options: HandleRovingKeyDownOptions<TItem>,
): boolean {
  if (
    key === "ArrowUp" ||
    key === "ArrowDown" ||
    key === "Home" ||
    key === "End"
  ) {
    return true
  }
  if (key === "ArrowLeft" || key === "ArrowRight") {
    return (
      mode === "grid" ||
      (options.horizontalKeys === "callback" &&
        options.onHorizontalNavigate !== undefined)
    )
  }
  if (key === "PageUp" || key === "PageDown") {
    return mode === "linear"
  }
  if (key === "Enter") {
    return options.activateOnEnter !== false
  }
  if (key === " ") {
    return options.activateOnSpace !== false || options.typeahead != null
  }
  return options.typeahead != null && key.length === 1
}

function resolveGridNonVerticalIndex(
  key: string,
  currentIndex: number,
  count: number,
  options?: ResolveGridRovingOptions,
): number | null {
  if (count <= 0) {
    return null
  }
  if (key === "Home") {
    return 0
  }
  if (key === "End") {
    return count - 1
  }
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const loop = options?.loop === true
    const isRtl = options?.dir === "rtl"
    const index = normalizeIndex(currentIndex, count)
    const step = (key === "ArrowRight" ? 1 : -1) * (isRtl ? -1 : 1)
    if (index === -1) {
      return step > 0 ? 0 : count - 1
    }
    const candidate = index + step
    if (loop) {
      return (candidate + count) % count
    }
    return Math.max(0, Math.min(count - 1, candidate))
  }
  return null
}

/**
 * Duck-typed keyboard roving handler unifying 1D linear roving, 2D spatial
 * grid roving, horizontal key policies, activation (`Enter`/`Space`), and
 * stateful typeahead while leaving portal/editable target guards to callers.
 */
export function handleRovingKeyDown<
  TItem extends RovingItemElementLike = RovingItemElementLike,
>(
  event: RovingKeyboardEventLike,
  options: HandleRovingKeyDownOptions<TItem>,
): HandleRovingKeyDownResult<TItem> {
  if (
    event.defaultPrevented === true ||
    event.ctrlKey === true ||
    event.metaKey === true ||
    event.altKey === true
  ) {
    return IGNORED_KEY_RESULT
  }

  const mode = options.mode ?? "linear"
  if (!isHandledRovingKey(event.key, mode, options)) {
    return IGNORED_KEY_RESULT
  }

  const items = getRovingItems<TItem>(
    options.container,
    options.itemSelector ?? DEFAULT_OPTION_SELECTOR,
  )
  if (items.length === 0) {
    return IGNORED_KEY_RESULT
  }

  const dir = options.dir ?? "ltr"
  const focusItem =
    options.focusItem ?? (DEFAULT_FOCUS_STRATEGY as RovingFocusStrategy<TItem>)
  const getActiveElement = options.getActiveElement ?? getDefaultActiveElement
  const currentIndex = resolveCurrentItemIndex(
    items,
    getActiveElement,
    options.store,
    options.fallbackToStoreActiveId === true,
  )

  if (mode === "grid") {
    let nextIndex = resolveGridNonVerticalIndex(
      event.key,
      currentIndex,
      items.length,
      { loop: options.loop, dir },
    )
    if (
      nextIndex === null &&
      (event.key === "ArrowUp" || event.key === "ArrowDown")
    ) {
      const getRect =
        options.getItemRect ??
        ((item: TItem) => item.getBoundingClientRect?.() ?? ZERO_RECT)
      const rects = items.map(getRect)
      nextIndex = resolveGridRovingIndex(rects, currentIndex, event.key, {
        loop: options.loop,
        dir,
      })
    }
    if (nextIndex !== null) {
      const nextItem = items[nextIndex]
      if (nextItem !== undefined) {
        event.preventDefault()
        applyRovingFocus(
          nextItem,
          nextIndex,
          "grid",
          options.container,
          options.store,
          focusItem,
          options.onMove,
        )
        return {
          handled: true,
          kind: "navigate",
          item: nextItem,
          index: nextIndex,
        }
      }
    }
  } else {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      if (
        options.horizontalKeys === "callback" &&
        options.onHorizontalNavigate !== undefined
      ) {
        event.preventDefault()
        const rawDir = event.key === "ArrowRight" ? 1 : -1
        const resolvedDir: -1 | 1 =
          dir === "rtl" ? (rawDir === 1 ? -1 : 1) : rawDir
        options.onHorizontalNavigate(resolvedDir)
        return {
          handled: true,
          kind: "horizontal",
          item: currentIndex !== -1 ? (items[currentIndex] ?? null) : null,
          index: currentIndex,
        }
      }
      return IGNORED_KEY_RESULT
    }

    const nextIndex = resolveLinearRovingIndex(
      event.key,
      currentIndex,
      items.length,
      {
        pageStep: options.pageStep,
        loop: options.loop,
      },
    )
    if (nextIndex !== null) {
      const nextItem = items[nextIndex]
      if (nextItem !== undefined) {
        event.preventDefault()
        applyRovingFocus(
          nextItem,
          nextIndex,
          "linear",
          options.container,
          options.store,
          focusItem,
          options.onMove,
        )
        return {
          handled: true,
          kind: "navigate",
          item: nextItem,
          index: nextIndex,
        }
      }
    }
  }

  const labelAttribute = options.labelAttribute ?? "data-select-label"
  const resolveLabels = () => {
    const getLabel =
      options.getItemLabel ??
      ((item: TItem) => getRovingItemLabel(item, labelAttribute))
    return items.map(getLabel)
  }

  if (event.key === "Enter") {
    if (options.activateOnEnter !== false && currentIndex !== -1) {
      const activeItem = items[currentIndex]
      if (
        activeItem !== undefined &&
        (options.allowDisabledActivation === true ||
          !isRovingItemDisabled(activeItem))
      ) {
        event.preventDefault()
        if (options.onActivate !== undefined) {
          options.onActivate(activeItem, currentIndex, "Enter")
        } else {
          activeItem.click?.()
        }
        return {
          handled: true,
          kind: "activate",
          item: activeItem,
          index: currentIndex,
        }
      }
    }
    return IGNORED_KEY_RESULT
  }

  if (event.key === " ") {
    if (options.typeahead != null) {
      const match = options.typeahead.match(" ", resolveLabels(), currentIndex)
      if (match.consumed) {
        event.preventDefault()
        const matchedItem =
          match.matchedIndex !== -1 ? (items[match.matchedIndex] ?? null) : null
        if (matchedItem !== null) {
          applyRovingFocus(
            matchedItem,
            match.matchedIndex,
            "typeahead",
            options.container,
            options.store,
            focusItem,
            options.onMove,
          )
        }
        return {
          handled: true,
          kind: "typeahead",
          item: matchedItem,
          index: match.matchedIndex,
        }
      }
    }

    if (options.activateOnSpace !== false && currentIndex !== -1) {
      const activeItem = items[currentIndex]
      if (
        activeItem !== undefined &&
        (options.allowDisabledActivation === true ||
          !isRovingItemDisabled(activeItem))
      ) {
        event.preventDefault()
        if (options.onActivate !== undefined) {
          options.onActivate(activeItem, currentIndex, " ")
        } else {
          activeItem.click?.()
        }
        return {
          handled: true,
          kind: "activate",
          item: activeItem,
          index: currentIndex,
        }
      }
    }
    return IGNORED_KEY_RESULT
  }

  if (options.typeahead != null && event.key.length === 1) {
    const match = options.typeahead.match(
      event.key,
      resolveLabels(),
      currentIndex,
    )
    if (match.consumed) {
      event.preventDefault()
      const matchedItem =
        match.matchedIndex !== -1 ? (items[match.matchedIndex] ?? null) : null
      if (matchedItem !== null) {
        applyRovingFocus(
          matchedItem,
          match.matchedIndex,
          "typeahead",
          options.container,
          options.store,
          focusItem,
          options.onMove,
        )
      }
      return {
        handled: true,
        kind: "typeahead",
        item: matchedItem,
        index: match.matchedIndex,
      }
    }
  }

  return IGNORED_KEY_RESULT
}

/**
 * Handles popup-level entry keys (`ArrowDown`, `ArrowUp`, `Home`, `End`) when
 * focus rests on the popup container itself before entering the roving list.
 */
export function handlePopupEntryKeyDown<
  TItem extends RovingItemElementLike = RovingItemElementLike,
>(
  event: RovingKeyboardEventLike,
  options: HandlePopupEntryKeyDownOptions<TItem>,
): TItem | null {
  if (
    event.defaultPrevented === true ||
    event.ctrlKey === true ||
    event.metaKey === true ||
    event.altKey === true
  ) {
    return null
  }
  if (
    event.key !== "ArrowDown" &&
    event.key !== "ArrowUp" &&
    event.key !== "Home" &&
    event.key !== "End"
  ) {
    return null
  }

  const items = getRovingItems<TItem>(
    options.container,
    options.itemSelector ?? DEFAULT_OPTION_SELECTOR,
  )
  if (items.length === 0) {
    return null
  }

  event.preventDefault()
  const focusItem =
    options.focusItem ?? (DEFAULT_FOCUS_STRATEGY as RovingFocusStrategy<TItem>)

  let targetIndex: number

  if (event.key === "ArrowUp" || event.key === "End") {
    targetIndex = items.length - 1
  } else if (event.key === "Home") {
    targetIndex = 0
  } else {
    const isPreferred = options.isPreferred ?? defaultIsPreferredItem
    const preferredIdx = items.findIndex(isPreferred)
    targetIndex = preferredIdx !== -1 ? preferredIdx : 0
  }

  const target = items[targetIndex] ?? null

  if (target !== null) {
    applyRovingFocus(
      target,
      targetIndex,
      "popup-entry",
      options.container,
      options.store,
      focusItem,
      options.onMove,
    )
  }

  return target
}
