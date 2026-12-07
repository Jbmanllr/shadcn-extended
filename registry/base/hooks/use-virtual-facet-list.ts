"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react"

import {
  flattenFacetVirtualRows,
  type FacetGroup,
  type FacetItemCollection,
  type FacetOption,
  type FacetVirtualModel,
  type FacetVirtualRow,
} from "@/lib/facet-items"
import { warnDevOnce } from "@/lib/runtime-primitives"

const DEFAULT_ITEM_HEIGHT = 32
const DEFAULT_GROUP_HEIGHT = 28
const DEFAULT_OVERSCAN = 8
const DEFAULT_VIEWPORT_HEIGHT = 320

const EMPTY_VIRTUAL_ROWS: readonly VirtualFacetRowEntry<never>[] =
  Object.freeze([])

export type VirtualFacetAlign = "auto" | "start" | "center" | "end"

export interface VirtualFacetRowEntry<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  /** Stable React key (`row.key`, prefixed with `group:` or `item:`). */
  readonly key: string
  /** Zero-based row position inside `model.rows` (mirrors `@tanstack/react-virtual` `VirtualItem.index`). */
  readonly index: number
  /** Top pixel offset from the prefix-sum height table. */
  readonly start: number
  /** Estimated row height in pixels. */
  readonly size: number
  /** Bottom pixel offset (`start + size`). */
  readonly end: number
  /** Flattened virtual row payload (`kind: "group"` or `kind: "item"`). */
  readonly row: FacetVirtualRow<TItem>
}

export interface UseVirtualFacetListOptions<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  /** Flat options, grouped `FacetGroup[]`, or pre-indexed `FacetItemCollection`. */
  readonly items:
    | readonly TItem[]
    | readonly FacetGroup<TItem>[]
    | FacetItemCollection<TItem, string>
  /** Returns the single scrolling container element (matches `@tanstack/react-virtual`). */
  readonly getScrollElement: () => HTMLElement | null
  /** Estimated leaf option row height in pixels. Defaults to `32`. */
  readonly estimateItemHeight?: number | undefined
  /** Estimated group header row height in pixels. Defaults to `28`. */
  readonly estimateGroupHeight?: number | undefined
  /** Number of extra rows rendered above and below the visible viewport. Defaults to `8`. */
  readonly overscan?: number | undefined
  /** Fallback viewport height in pixels used during SSR and before initial DOM measurement. Defaults to `320`. */
  readonly initialViewportHeight?: number | undefined
}

export interface UseVirtualFacetListResult<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  /** Visible virtual rows (including bounded overscan) positioned via `start` and `size`. */
  readonly virtualRows: readonly VirtualFacetRowEntry<TItem>[]
  /** Total virtual canvas height in pixels from the prefix-sum height table. */
  readonly totalSize: number
  /** Immutable flattened virtual row model (`rows`, `leafCount`, `leafToRow`, `isGrouped`). */
  readonly model: FacetVirtualModel<TItem>
  /** Scrolls the container so the leaf option at `leafIndex` is visible according to `align` (default `"auto"`). */
  readonly scrollToIndex: (leafIndex: number, align?: VirtualFacetAlign) => void
  /** Scrolls the container to a pixel offset clamped to `[0, maxScrollOffset]`. */
  readonly scrollToOffset: (offset: number) => void
  /** Highest `leafIndex` among currently rendered `virtualRows`, or `-1` when no leaf row is rendered. */
  readonly lastRenderedLeafIndex: number
}

interface VirtualFacetLayoutOptions {
  readonly estimateItemHeight?: number | undefined
  readonly estimateGroupHeight?: number | undefined
}

interface VirtualFacetLayout {
  readonly offsets: Float64Array
  readonly rowCount: number
  readonly totalSize: number
}

const warnedInvalidOptionKeys = new Set<string>()

function normalizePositiveHeight(
  value: number | undefined,
  fallback: number,
  label: string,
): number {
  if (value === undefined) {
    return fallback
  }
  if (!Number.isFinite(value) || value <= 0) {
    warnDevOnce(
      warnedInvalidOptionKeys,
      `${label}:${String(value)}`,
      `[useVirtualFacetList] Expected positive finite ${label}, received ${String(value)}. Falling back to ${fallback}px.`,
    )
    return fallback
  }
  return value
}

function createVirtualFacetLayout<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  model: FacetVirtualModel<TItem>,
  options?: VirtualFacetLayoutOptions,
): VirtualFacetLayout {
  const itemHeight = normalizePositiveHeight(
    options?.estimateItemHeight,
    DEFAULT_ITEM_HEIGHT,
    "estimateItemHeight",
  )
  const groupHeight = normalizePositiveHeight(
    options?.estimateGroupHeight,
    DEFAULT_GROUP_HEIGHT,
    "estimateGroupHeight",
  )

  const rowCount = model.rows.length
  const offsets = new Float64Array(rowCount + 1)
  let runningOffset = 0

  let index = 0
  for (const row of model.rows) {
    offsets[index] = runningOffset
    runningOffset += row.kind === "group" ? groupHeight : itemHeight
    index += 1
  }
  offsets[rowCount] = runningOffset

  return Object.freeze({
    offsets,
    rowCount,
    totalSize: runningOffset,
  })
}

function normalizeOverscan(overscan: number | undefined): number {
  if (overscan === undefined) {
    return DEFAULT_OVERSCAN
  }
  if (!Number.isFinite(overscan)) {
    return DEFAULT_OVERSCAN
  }
  return Math.max(0, Math.floor(overscan))
}

function clampScrollOffset(
  scrollOffset: number,
  totalSize: number,
  viewportHeight: number,
): number {
  if (!Number.isFinite(scrollOffset) || scrollOffset <= 0) {
    return 0
  }
  const maxScrollOffset = Math.max(0, totalSize - Math.max(0, viewportHeight))
  return Math.min(scrollOffset, maxScrollOffset)
}

/**
 * O(log N) binary search for the smallest row index whose bottom edge (`offsets[i + 1]`)
 * is strictly greater than `targetOffset`.
 */
function findFirstVisibleRowIndex(
  offsets: Float64Array,
  rowCount: number,
  targetOffset: number,
): number {
  let low = 0
  let high = rowCount - 1
  while (low < high) {
    const mid = (low + high) >>> 1
    if ((offsets[mid + 1] ?? 0) <= targetOffset) {
      low = mid + 1
    } else {
      high = mid
    }
  }
  return low
}

/**
 * O(log N) binary search for the largest row index whose top edge (`offsets[i]`)
 * is strictly less than `visibleBottom`.
 */
function findLastVisibleRowIndex(
  offsets: Float64Array,
  rowCount: number,
  visibleBottom: number,
): number {
  let low = 0
  let high = rowCount - 1
  while (low < high) {
    const mid = (low + high + 1) >>> 1
    if ((offsets[mid] ?? 0) < visibleBottom) {
      low = mid
    } else {
      high = mid - 1
    }
  }
  return low
}

function computeVisibleRowBounds(
  layout: VirtualFacetLayout,
  scrollOffset: number,
  viewportHeight: number,
  overscan: number,
): { readonly startIndex: number; readonly endIndex: number } {
  if (
    layout.rowCount === 0 ||
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0
  ) {
    return { startIndex: 0, endIndex: -1 }
  }

  const effectiveScroll = clampScrollOffset(
    scrollOffset,
    layout.totalSize,
    viewportHeight,
  )
  const visibleBottom = effectiveScroll + viewportHeight

  const visibleStart = findFirstVisibleRowIndex(
    layout.offsets,
    layout.rowCount,
    effectiveScroll,
  )
  const visibleEnd = findLastVisibleRowIndex(
    layout.offsets,
    layout.rowCount,
    visibleBottom,
  )

  return {
    startIndex: Math.max(0, visibleStart - overscan),
    endIndex: Math.min(layout.rowCount - 1, visibleEnd + overscan),
  }
}

function buildVirtualRowSlice<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  model: FacetVirtualModel<TItem>,
  layout: VirtualFacetLayout,
  startIndex: number,
  endIndex: number,
): {
  readonly virtualRows: readonly VirtualFacetRowEntry<TItem>[]
  readonly lastRenderedLeafIndex: number
} {
  if (endIndex < startIndex || layout.rowCount === 0) {
    return {
      virtualRows: EMPTY_VIRTUAL_ROWS,
      lastRenderedLeafIndex: -1,
    }
  }

  const virtualRows: VirtualFacetRowEntry<TItem>[] = []
  let lastRenderedLeafIndex = -1

  for (let index = startIndex; index <= endIndex; index += 1) {
    const row = model.rows[index]
    if (row === undefined) {
      continue
    }
    const start = layout.offsets[index] ?? 0
    const end = layout.offsets[index + 1] ?? start
    virtualRows.push(
      Object.freeze({
        key: row.key,
        index,
        start,
        size: end - start,
        end,
        row,
      }),
    )
    if (row.kind === "item") {
      lastRenderedLeafIndex = row.leafIndex
    }
  }

  return {
    virtualRows: Object.freeze(virtualRows),
    lastRenderedLeafIndex,
  }
}

interface ResolveVirtualFacetScrollOptions {
  readonly leafIndex: number
  readonly align?: VirtualFacetAlign | undefined
  readonly currentScrollOffset: number
  readonly viewportHeight: number
}

function resolveVirtualFacetScrollOffset<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  model: FacetVirtualModel<TItem>,
  layout: VirtualFacetLayout,
  options: ResolveVirtualFacetScrollOptions,
): number | null {
  const {
    leafIndex,
    align = "auto",
    currentScrollOffset,
    viewportHeight,
  } = options

  if (
    model.leafCount === 0 ||
    !Number.isFinite(leafIndex) ||
    leafIndex < 0 ||
    leafIndex >= model.leafCount
  ) {
    return null
  }

  const rowIndex = model.leafToRow[Math.trunc(leafIndex)]
  if (rowIndex === undefined || rowIndex < 0 || rowIndex >= layout.rowCount) {
    return null
  }

  const safeViewport = Number.isFinite(viewportHeight)
    ? Math.max(0, viewportHeight)
    : 0
  const safeCurrent = clampScrollOffset(
    currentScrollOffset,
    layout.totalSize,
    safeViewport,
  )
  const rowStart = layout.offsets[rowIndex] ?? 0
  const rowEnd = layout.offsets[rowIndex + 1] ?? rowStart
  const rowSize = rowEnd - rowStart

  let targetOffset: number
  switch (align) {
    case "start":
      targetOffset = rowStart
      break
    case "end":
      targetOffset = rowEnd - safeViewport
      break
    case "center":
      targetOffset = rowStart - (safeViewport - rowSize) / 2
      break
    case "auto":
      if (rowStart < safeCurrent) {
        targetOffset = rowStart
      } else if (rowEnd > safeCurrent + safeViewport) {
        targetOffset = Math.min(rowStart, rowEnd - safeViewport)
      } else {
        targetOffset = safeCurrent
      }
      break
    default: {
      const _exhaustive: never = align
      return _exhaustive
    }
  }

  return clampScrollOffset(targetOffset, layout.totalSize, safeViewport)
}

interface VirtualViewportSnapshot {
  readonly scrollOffset: number
  readonly viewportHeight: number
}

interface VisibleRowBounds {
  readonly startIndex: number
  readonly endIndex: number
}

interface VirtualScrollStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => VirtualViewportSnapshot
  readonly getServerSnapshot: () => VirtualViewportSnapshot
  readonly getElement: () => HTMLElement | null
  readonly attach: (element: HTMLElement | null) => void
  readonly detach: () => void
  readonly setFallbackViewportHeight: (height: number) => void
  readonly syncFromProgrammaticScroll: (
    scrollOffset: number,
    viewportHeight: number,
  ) => void
}

function createVirtualScrollStore(
  initialViewportHeight: number,
): VirtualScrollStore {
  let fallbackViewportHeight = initialViewportHeight
  let hasMeasuredDomHeight = false
  let snapshot: VirtualViewportSnapshot = Object.freeze({
    scrollOffset: 0,
    viewportHeight: initialViewportHeight,
  })
  let serverSnapshot: VirtualViewportSnapshot = snapshot
  const listeners = new Set<() => void>()
  let attachedElement: HTMLElement | null = null
  let detachActive: (() => void) | null = null

  const notify = (): void => {
    for (const listener of listeners) {
      listener()
    }
  }

  const updateSnapshot = (
    nextScrollOffset: number,
    nextViewportHeight: number,
  ): void => {
    const safeScroll = Number.isFinite(nextScrollOffset)
      ? Math.max(0, nextScrollOffset)
      : snapshot.scrollOffset
    const safeHeight =
      Number.isFinite(nextViewportHeight) && nextViewportHeight > 0
        ? nextViewportHeight
        : snapshot.viewportHeight

    if (
      snapshot.scrollOffset === safeScroll &&
      snapshot.viewportHeight === safeHeight
    ) {
      return
    }

    snapshot = Object.freeze({
      scrollOffset: safeScroll,
      viewportHeight: safeHeight,
    })
    notify()
  }

  const detach = (): void => {
    if (detachActive !== null) {
      detachActive()
      detachActive = null
    }
    attachedElement = null
  }

  const attach = (element: HTMLElement | null): void => {
    if (element === attachedElement) {
      return
    }

    detach()

    if (element === null) {
      return
    }

    attachedElement = element

    const handleScroll = (): void => {
      updateSnapshot(element.scrollTop, snapshot.viewportHeight)
    }

    element.addEventListener("scroll", handleScroll, { passive: true })

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver === "function") {
      observer = new ResizeObserver((entries) => {
        const entry = entries[0]
        const measuredHeight =
          element.clientHeight > 0
            ? element.clientHeight
            : entry !== undefined && entry.contentRect.height > 0
              ? entry.contentRect.height
              : 0
        if (measuredHeight > 0) {
          hasMeasuredDomHeight = true
          updateSnapshot(element.scrollTop, measuredHeight)
        }
      })
      observer.observe(element)
    }

    detachActive = () => {
      element.removeEventListener("scroll", handleScroll)
      if (observer !== null) {
        observer.disconnect()
        observer = null
      }
    }

    const initialMeasuredHeight = element.clientHeight
    if (initialMeasuredHeight > 0) {
      hasMeasuredDomHeight = true
      updateSnapshot(element.scrollTop, initialMeasuredHeight)
    } else {
      updateSnapshot(element.scrollTop, snapshot.viewportHeight)
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return snapshot
    },
    getServerSnapshot() {
      return serverSnapshot
    },
    getElement() {
      return attachedElement
    },
    attach,
    detach,
    setFallbackViewportHeight(height) {
      if (height === fallbackViewportHeight) {
        return
      }
      fallbackViewportHeight = height
      serverSnapshot = Object.freeze({
        scrollOffset: 0,
        viewportHeight: height,
      })
      if (!hasMeasuredDomHeight) {
        updateSnapshot(snapshot.scrollOffset, height)
      }
    },
    syncFromProgrammaticScroll(scrollOffset, viewportHeight) {
      updateSnapshot(scrollOffset, viewportHeight)
    },
  }
}

function readCachedBoundsSnapshot(
  viewport: VirtualViewportSnapshot,
  layout: VirtualFacetLayout,
  overscan: number,
  cacheRef: RefObject<VisibleRowBounds | null>,
): VisibleRowBounds {
  const next = computeVisibleRowBounds(
    layout,
    viewport.scrollOffset,
    viewport.viewportHeight,
    overscan,
  )
  const prev = cacheRef.current
  if (
    prev !== null &&
    prev.startIndex === next.startIndex &&
    prev.endIndex === next.endIndex
  ) {
    return prev
  }
  const frozen = Object.freeze(next)
  cacheRef.current = frozen
  return frozen
}

/**
 * Zero-dependency opt-in virtualization hook for large flat or grouped facet lists
 * (1,000–50,000+ options) with prefix-sum heights, O(log N) binary search, bounded
 * overscan, `ResizeObserver` + passive scroll listeners, deterministic SSR, and
 * `@tanstack/react-virtual`-compatible ergonomics.
 */
export function useVirtualFacetList<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  options: UseVirtualFacetListOptions<TItem>,
): UseVirtualFacetListResult<TItem> {
  const {
    items,
    getScrollElement,
    estimateItemHeight,
    estimateGroupHeight,
    overscan,
    initialViewportHeight,
  } = options

  const resolvedInitialViewportHeight = normalizePositiveHeight(
    initialViewportHeight,
    DEFAULT_VIEWPORT_HEIGHT,
    "initialViewportHeight",
  )
  const resolvedOverscan = normalizeOverscan(overscan)

  const [store] = useState<VirtualScrollStore>(() =>
    createVirtualScrollStore(resolvedInitialViewportHeight),
  )
  const getScrollElementRef = useRef(getScrollElement)

  const model = useMemo(() => flattenFacetVirtualRows(items), [items])

  const layout = useMemo(
    () =>
      createVirtualFacetLayout(model, {
        estimateItemHeight,
        estimateGroupHeight,
      }),
    [model, estimateItemHeight, estimateGroupHeight],
  )

  const cachedBoundsRef = useRef<VisibleRowBounds | null>(null)
  const cachedServerBoundsRef = useRef<VisibleRowBounds | null>(null)

  const getBoundsSnapshot = useCallback(
    (): VisibleRowBounds =>
      readCachedBoundsSnapshot(
        store.getSnapshot(),
        layout,
        resolvedOverscan,
        cachedBoundsRef,
      ),
    [layout, resolvedOverscan, store],
  )

  const getServerBoundsSnapshot = useCallback(
    (): VisibleRowBounds =>
      readCachedBoundsSnapshot(
        store.getServerSnapshot(),
        layout,
        resolvedOverscan,
        cachedServerBoundsRef,
      ),
    [layout, resolvedOverscan, store],
  )

  const { startIndex, endIndex } = useSyncExternalStore(
    store.subscribe,
    getBoundsSnapshot,
    getServerBoundsSnapshot,
  )

  useEffect(() => {
    store.setFallbackViewportHeight(resolvedInitialViewportHeight)
  }, [store, resolvedInitialViewportHeight])

  useEffect(() => {
    getScrollElementRef.current = getScrollElement
    const element = getScrollElement()
    if (element !== store.getElement()) {
      store.attach(element)
    }
  })

  useEffect(() => {
    return () => {
      store.detach()
    }
  }, [store])

  const { virtualRows, lastRenderedLeafIndex } = useMemo(
    () => buildVirtualRowSlice(model, layout, startIndex, endIndex),
    [model, layout, startIndex, endIndex],
  )

  const scrollToOffset = useCallback(
    (offset: number): void => {
      if (!Number.isFinite(offset)) {
        return
      }
      const element = getScrollElementRef.current() ?? store.getElement()
      if (element === null) {
        return
      }
      const liveViewportHeight =
        element.clientHeight > 0
          ? element.clientHeight
          : store.getSnapshot().viewportHeight
      const clamped = clampScrollOffset(
        offset,
        layout.totalSize,
        liveViewportHeight,
      )
      if (element.scrollTop !== clamped) {
        element.scrollTop = clamped
      }
      store.syncFromProgrammaticScroll(clamped, liveViewportHeight)
    },
    [layout.totalSize, store],
  )

  const scrollToIndex = useCallback(
    (leafIndex: number, align: VirtualFacetAlign = "auto"): void => {
      const element = getScrollElementRef.current() ?? store.getElement()
      if (element === null) {
        return
      }
      const liveViewportHeight =
        element.clientHeight > 0
          ? element.clientHeight
          : store.getSnapshot().viewportHeight
      const liveScrollOffset = Math.max(0, element.scrollTop)
      const targetOffset = resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex,
        align,
        currentScrollOffset: liveScrollOffset,
        viewportHeight: liveViewportHeight,
      })
      if (targetOffset === null) {
        return
      }
      if (element.scrollTop !== targetOffset) {
        element.scrollTop = targetOffset
      }
      store.syncFromProgrammaticScroll(targetOffset, liveViewportHeight)
    },
    [layout, model, store],
  )

  return useMemo(
    () => ({
      virtualRows,
      totalSize: layout.totalSize,
      model,
      scrollToIndex,
      scrollToOffset,
      lastRenderedLeafIndex,
    }),
    [
      virtualRows,
      layout.totalSize,
      model,
      scrollToIndex,
      scrollToOffset,
      lastRenderedLeafIndex,
    ],
  )
}
