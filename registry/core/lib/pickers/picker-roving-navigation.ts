import {
  createActiveOptionStore,
  createTextTypeaheadMatcher,
  findCyclicalCollatorMatch,
  getTypeaheadCollator,
  resolveLinearRovingIndex,
  startsWithCollator,
  type ActiveOptionStore,
  type CreateTextTypeaheadMatcherOptions,
  type TypeaheadMatcher,
  type TypeaheadMatchResult,
} from "@/lib/roving-core"

export {
  createActiveOptionStore,
  createTextTypeaheadMatcher,
  getTypeaheadCollator,
  resolveLinearRovingIndex,
  startsWithCollator,
  type ActiveOptionStore,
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

function normalizeIndex(index: number, length: number): number {
  if (!Number.isInteger(index) || index < 0 || index >= length) {
    return -1
  }
  return index
}

interface SpatialRow {
  readonly anchorCenterY: number
  readonly anchorHeight: number
  readonly indices: number[]
}

interface SpatialEntry {
  readonly index: number
  readonly centerY: number
  readonly height: number
}

function groupSpatialRows(rects: readonly RovingItemRect[]): SpatialRow[] {
  const entries: SpatialEntry[] = []
  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i]
    if (rect !== undefined) {
      entries.push({
        index: i,
        centerY: rect.top + rect.height / 2,
        height: rect.height,
      })
    }
  }
  entries.sort((a, b) => a.centerY - b.centerY || a.index - b.index)

  const rows: SpatialRow[] = []
  let currentRow: SpatialRow | null = null

  for (const entry of entries) {
    if (currentRow !== null) {
      const tolerance = Math.max(
        4,
        Math.min(currentRow.anchorHeight, entry.height) * 0.4,
      )
      if (Math.abs(entry.centerY - currentRow.anchorCenterY) <= tolerance) {
        currentRow.indices.push(entry.index)
        continue
      }
    }
    currentRow = {
      anchorCenterY: entry.centerY,
      anchorHeight: entry.height,
      indices: [entry.index],
    }
    rows.push(currentRow)
  }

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

export interface CreateTypeaheadMatcherOptions extends CreateTextTypeaheadMatcherOptions {
  readonly mode?: TypeaheadMode | undefined
}

const DEFAULT_PERIOD_TYPEAHEAD_TIMEOUT_MS = 500
const DEFAULT_NUMERIC_TYPEAHEAD_TIMEOUT_MS = 700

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

const UNCONSUMED_RESULT: TypeaheadMatchResult = Object.freeze({
  matchedIndex: -1,
  consumed: false,
  query: "",
})

function matchPeriodTypeahead(
  key: string,
  labels: readonly string[],
  safeIndex: number,
  collator: Intl.Collator,
): TypeaheadMatchResult | null {
  if (key === " ") {
    return null
  }
  const startIndex = safeIndex >= 0 ? (safeIndex + 1) % labels.length : 0
  const matchedIndex = findCyclicalCollatorMatch(
    labels,
    key,
    startIndex,
    collator,
  )
  if (matchedIndex === -1) {
    return null
  }
  return { matchedIndex, consumed: true, query: key }
}

function matchNumericTypeahead(
  digit: string,
  prevBuffer: string,
  labels: readonly string[],
): { readonly result: TypeaheadMatchResult; readonly nextBuffer: string } {
  const candidateQuery = prevBuffer.length === 1 ? prevBuffer + digit : digit
  const directIdx = findNumericMatchIndex(labels, candidateQuery)
  if (directIdx !== -1) {
    return {
      result: {
        matchedIndex: directIdx,
        consumed: true,
        query: candidateQuery,
      },
      nextBuffer: candidateQuery,
    }
  }
  if (candidateQuery.length > 1) {
    const fallbackIdx = findNumericMatchIndex(labels, digit)
    return {
      result: { matchedIndex: fallbackIdx, consumed: true, query: digit },
      nextBuffer: digit,
    }
  }
  return {
    result: { matchedIndex: -1, consumed: true, query: digit },
    nextBuffer: digit,
  }
}

/**
 * Creates a stateful typeahead matcher supporting:
 * - `"text"`: delegates to `createTextTypeaheadMatcher` (`roving-core`).
 * - `"numeric"`: 500–1000 ms (700 ms default) 2-digit numeric entry with
 *   prefix fallback (e.g. `"3"` matching `"30"`).
 * - `"period"`: localized single-character AM/PM matching with cycling when
 *   period labels share an initial character.
 */
export function createTypeaheadMatcher(
  options?: CreateTypeaheadMatcherOptions,
): TypeaheadMatcher {
  const mode: TypeaheadMode = options?.mode ?? "text"
  if (mode === "text") {
    return createTextTypeaheadMatcher(options)
  }

  const collator = getTypeaheadCollator(options?.locale)
  const defaultTimeout =
    mode === "numeric"
      ? DEFAULT_NUMERIC_TYPEAHEAD_TIMEOUT_MS
      : DEFAULT_PERIOD_TYPEAHEAD_TIMEOUT_MS
  const rawTimeout = options?.timeoutMs
  const timeoutMs =
    rawTimeout !== undefined && Number.isFinite(rawTimeout) && rawTimeout > 0
      ? rawTimeout
      : defaultTimeout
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
      return UNCONSUMED_RESULT
    }

    const timestamp = now()
    const prevBuffer = readActiveBuffer(timestamp)
    const safeIndex = normalizeIndex(currentIndex, labels.length)

    if (mode === "period") {
      const periodMatch = matchPeriodTypeahead(key, labels, safeIndex, collator)
      if (periodMatch === null) {
        return UNCONSUMED_RESULT
      }
      buffer = key
      lastTimestamp = timestamp
      return periodMatch
    }

    const digit = normalizeAsciiDigit(key)
    if (digit === null) {
      return UNCONSUMED_RESULT
    }
    const { result, nextBuffer } = matchNumericTypeahead(
      digit,
      prevBuffer,
      labels,
    )
    buffer = nextBuffer
    lastTimestamp = timestamp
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
  readonly isComposing?: boolean | undefined
  readonly keyCode?: number | undefined
  readonly nativeEvent?:
    | {
        readonly isComposing?: boolean | undefined
        readonly keyCode?: number | undefined
      }
    | undefined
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
function isRovingItemDisabled(item: RovingItemElementLike): boolean {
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

export interface BatchedScrollContainerLike extends ScrollOverflowContainerLike {
  readonly isConnected?: boolean | undefined
  readonly scrollTo?: ((options: ScrollToOptions) => void) | undefined
}

export type BatchedScrollTargetLike = Pick<
  RovingItemElementLike,
  "offsetTop" | "offsetHeight"
>

export interface ScheduleCenteredScrollOptions {
  readonly getTarget?: (() => BatchedScrollTargetLike | null) | undefined
  readonly onlyIfScrollable?: boolean | undefined
  readonly syncOverflow?: boolean | undefined
  readonly overflowThreshold?: number | undefined
}

export interface CenteredScrollBatcher {
  readonly schedule: (
    container: BatchedScrollContainerLike,
    options?: ScheduleCenteredScrollOptions,
  ) => () => void
  readonly flush: () => void
}

interface PendingCenteredScrollTask {
  readonly getTarget?: (() => BatchedScrollTargetLike | null) | undefined
  readonly onlyIfScrollable: boolean
  readonly syncOverflow: boolean
  readonly overflowThreshold: number
}

interface MeasuredCenteredScrollWrite {
  readonly container: BatchedScrollContainerLike
  readonly nextScrollTop: number | null
  readonly syncOverflow: boolean
  readonly overflowStart: boolean
  readonly overflowEnd: boolean
}

function measureCenteredScrollWrite(
  container: BatchedScrollContainerLike,
  task: PendingCenteredScrollTask,
): MeasuredCenteredScrollWrite | null {
  if ("isConnected" in container && container.isConnected === false) {
    return null
  }
  const target = task.getTarget?.() ?? null
  const scrollHeight = container.scrollHeight
  const clientHeight = container.clientHeight
  const currentScrollTop = container.scrollTop
  const canScroll = scrollHeight > clientHeight
  let nextScrollTop: number | null = null
  if (target !== null && (!task.onlyIfScrollable || canScroll)) {
    nextScrollTop = computeCenterScrollTop(
      { scrollHeight, clientHeight },
      {
        offsetTop: target.offsetTop ?? 0,
        offsetHeight: target.offsetHeight ?? 0,
      },
    )
  }
  const safeThreshold =
    Number.isFinite(task.overflowThreshold) && task.overflowThreshold >= 0
      ? task.overflowThreshold
      : 1
  const maxScroll = scrollHeight - clientHeight
  const hasOverflow = maxScroll > safeThreshold
  const effectiveScrollTop = nextScrollTop ?? currentScrollTop
  return {
    container,
    nextScrollTop,
    syncOverflow: task.syncOverflow,
    overflowStart: hasOverflow && effectiveScrollTop > safeThreshold,
    overflowEnd: hasOverflow && effectiveScrollTop < maxScroll - safeThreshold,
  }
}

function applyCenteredScrollWrite(write: MeasuredCenteredScrollWrite): void {
  if (
    write.nextScrollTop !== null &&
    typeof write.container.scrollTo === "function"
  ) {
    write.container.scrollTo({ top: write.nextScrollTop, behavior: "auto" })
  }
  if (write.syncOverflow) {
    setPresenceAttribute(
      write.container,
      "data-overflow-start",
      write.overflowStart,
    )
    setPresenceAttribute(
      write.container,
      "data-overflow-end",
      write.overflowEnd,
    )
  }
}

function mergePendingCenteredScrollTask(
  existing: PendingCenteredScrollTask | undefined,
  options: ScheduleCenteredScrollOptions | undefined,
): PendingCenteredScrollTask {
  return {
    getTarget: options?.getTarget ?? existing?.getTarget,
    onlyIfScrollable:
      options?.getTarget !== undefined
        ? options.onlyIfScrollable === true
        : (existing?.onlyIfScrollable ?? options?.onlyIfScrollable === true),
    syncOverflow:
      options?.syncOverflow !== false || existing?.syncOverflow === true,
    overflowThreshold:
      options?.overflowThreshold ?? existing?.overflowThreshold ?? 1,
  }
}

/**
 * Creates a two-phase read-then-write scroll-centering batcher that groups all
 * pending initial geometry reads across sibling columns, lists, and slots into
 * Phase 1 before applying any `scrollTo` or `data-overflow-*` writes in Phase 2,
 * flushing in a microtask before the first painted frame.
 */
export function createCenteredScrollBatcher(): CenteredScrollBatcher {
  const pending = new Map<
    BatchedScrollContainerLike,
    PendingCenteredScrollTask
  >()
  let scheduled = false

  const flush = (): void => {
    scheduled = false
    if (pending.size === 0) {
      return
    }
    const entries = Array.from(pending.entries())
    pending.clear()

    // Phase 1: measure all pending containers and targets with zero DOM writes
    const writes: MeasuredCenteredScrollWrite[] = []
    for (const [container, task] of entries) {
      const measured = measureCenteredScrollWrite(container, task)
      if (measured !== null) {
        writes.push(measured)
      }
    }

    // Phase 2: apply all scrollTo and data-overflow-* writes with zero reads
    for (const write of writes) {
      applyCenteredScrollWrite(write)
    }
  }

  const schedule = (
    container: BatchedScrollContainerLike,
    options?: ScheduleCenteredScrollOptions,
  ): (() => void) => {
    const nextTask = mergePendingCenteredScrollTask(
      pending.get(container),
      options,
    )
    pending.set(container, nextTask)

    if (!scheduled) {
      scheduled = true
      queueMicrotask(flush)
    }

    return () => {
      if (pending.get(container) === nextTask) {
        pending.delete(container)
      }
    }
  }

  return { schedule, flush }
}

const DEFAULT_CENTERED_SCROLL_BATCHER = createCenteredScrollBatcher()

/**
 * Schedules a container for the shared microtask read-then-write scroll
 * centering and overflow attribute pass. Returns a cancellation callback.
 */
export function scheduleCenteredScrollBatch(
  container: BatchedScrollContainerLike,
  options?: ScheduleCenteredScrollOptions,
): () => void {
  return DEFAULT_CENTERED_SCROLL_BATCHER.schedule(container, options)
}

/**
 * Focus strategy calling `item.focus()` followed by
 * `item.scrollIntoView(scrollOptions)` (used by `SysthemeSelect`).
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

let typeaheadGraphemeSegmenter: Intl.Segmenter | null | undefined

function getTypeaheadGraphemeSegmenter(): Intl.Segmenter | null {
  if (typeaheadGraphemeSegmenter === undefined) {
    typeaheadGraphemeSegmenter =
      typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
        ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
        : null
  }
  return typeaheadGraphemeSegmenter
}

function isControlOrSurrogateCodePoint(codePoint: number): boolean {
  return (
    codePoint < 0x20 ||
    (codePoint >= 0x7f && codePoint <= 0x9f) ||
    (codePoint >= 0xd800 && codePoint <= 0xdfff)
  )
}

function isPrintableTypeaheadKey(key: string): boolean {
  if (key.length === 0) {
    return false
  }
  const firstCodePoint = key.codePointAt(0)
  if (
    firstCodePoint === undefined ||
    isControlOrSurrogateCodePoint(firstCodePoint)
  ) {
    return false
  }
  const firstUnitLength = firstCodePoint > 0xffff ? 2 : 1
  if (key.length === firstUnitLength) {
    return true
  }
  // Named DOM keys (e.g. "Enter", "ArrowDown", "F1", "Dead") are multi-ASCII.
  if (firstCodePoint < 0x80 && key.charCodeAt(1) < 0x80) {
    return false
  }
  const segmenter = getTypeaheadGraphemeSegmenter()
  if (segmenter === null) {
    return false
  }
  let graphemeCount = 0
  for (const _segment of segmenter.segment(key)) {
    graphemeCount += 1
    if (graphemeCount > 1) {
      return false
    }
  }
  return graphemeCount === 1
}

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
  return options.typeahead != null && isPrintableTypeaheadKey(key)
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

function isImeComposingEvent(event: RovingKeyboardEventLike): boolean {
  return (
    event.isComposing === true ||
    event.nativeEvent?.isComposing === true ||
    event.keyCode === 229 ||
    event.nativeEvent?.keyCode === 229
  )
}

function isModifiedOrComposingKeyEvent(
  event: RovingKeyboardEventLike,
): boolean {
  return (
    event.defaultPrevented === true ||
    event.ctrlKey === true ||
    event.metaKey === true ||
    event.altKey === true ||
    isImeComposingEvent(event)
  )
}

function resolveRovingLabels<TItem extends RovingItemElementLike>(
  items: readonly TItem[],
  options: HandleRovingKeyDownOptions<TItem>,
): string[] {
  const labelAttribute = options.labelAttribute ?? "data-select-label"
  const getLabel =
    options.getItemLabel ??
    ((item: TItem) => getRovingItemLabel(item, labelAttribute))
  return items.map(getLabel)
}

function handleGridKeyMove<TItem extends RovingItemElementLike>(
  event: RovingKeyboardEventLike,
  items: readonly TItem[],
  currentIndex: number,
  dir: "ltr" | "rtl",
  focusItem: RovingFocusStrategy<TItem>,
  options: HandleRovingKeyDownOptions<TItem>,
): HandleRovingKeyDownResult<TItem> | null {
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
  if (nextIndex === null) {
    return null
  }
  const nextItem = items[nextIndex]
  if (nextItem === undefined) {
    return null
  }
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

function handleLinearKeyMove<TItem extends RovingItemElementLike>(
  event: RovingKeyboardEventLike,
  items: readonly TItem[],
  currentIndex: number,
  dir: "ltr" | "rtl",
  focusItem: RovingFocusStrategy<TItem>,
  options: HandleRovingKeyDownOptions<TItem>,
): HandleRovingKeyDownResult<TItem> | null {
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
  if (nextIndex === null) {
    return null
  }
  const nextItem = items[nextIndex]
  if (nextItem === undefined) {
    return null
  }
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

function tryActivateRovingItem<TItem extends RovingItemElementLike>(
  event: RovingKeyboardEventLike,
  key: "Enter" | " ",
  items: readonly TItem[],
  currentIndex: number,
  options: HandleRovingKeyDownOptions<TItem>,
): HandleRovingKeyDownResult<TItem> {
  if (currentIndex === -1) {
    return IGNORED_KEY_RESULT
  }
  const activeItem = items[currentIndex]
  if (
    activeItem === undefined ||
    (options.allowDisabledActivation !== true &&
      isRovingItemDisabled(activeItem))
  ) {
    return IGNORED_KEY_RESULT
  }
  event.preventDefault()
  if (options.onActivate !== undefined) {
    options.onActivate(activeItem, currentIndex, key)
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

function tryMatchTypeaheadItem<TItem extends RovingItemElementLike>(
  event: RovingKeyboardEventLike,
  key: string,
  items: readonly TItem[],
  currentIndex: number,
  focusItem: RovingFocusStrategy<TItem>,
  options: HandleRovingKeyDownOptions<TItem>,
): HandleRovingKeyDownResult<TItem> | null {
  if (options.typeahead == null) {
    return null
  }
  const match = options.typeahead.match(
    key,
    resolveRovingLabels(items, options),
    currentIndex,
  )
  if (!match.consumed) {
    return null
  }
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
  if (isModifiedOrComposingKeyEvent(event)) {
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
    const gridMove = handleGridKeyMove(
      event,
      items,
      currentIndex,
      dir,
      focusItem,
      options,
    )
    if (gridMove !== null) {
      return gridMove
    }
  } else {
    const linearMove = handleLinearKeyMove(
      event,
      items,
      currentIndex,
      dir,
      focusItem,
      options,
    )
    if (linearMove !== null) {
      return linearMove
    }
  }

  if (event.key === "Enter") {
    return options.activateOnEnter !== false
      ? tryActivateRovingItem(event, "Enter", items, currentIndex, options)
      : IGNORED_KEY_RESULT
  }

  if (event.key === " ") {
    const spaceMatch = tryMatchTypeaheadItem(
      event,
      " ",
      items,
      currentIndex,
      focusItem,
      options,
    )
    if (spaceMatch !== null) {
      return spaceMatch
    }
    return options.activateOnSpace !== false
      ? tryActivateRovingItem(event, " ", items, currentIndex, options)
      : IGNORED_KEY_RESULT
  }

  if (isPrintableTypeaheadKey(event.key)) {
    const charMatch = tryMatchTypeaheadItem(
      event,
      event.key,
      items,
      currentIndex,
      focusItem,
      options,
    )
    if (charMatch !== null) {
      return charMatch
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
  if (isModifiedOrComposingKeyEvent(event)) {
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
