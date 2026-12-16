"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { observeElementRect, useVirtualizer } from "@tanstack/react-virtual"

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

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

export type VirtualFacetAlign = "auto" | "start" | "center" | "end"

export interface VirtualFacetRowEntry<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  /** Stable React key (`row.key`, prefixed with `group:` or `item:`). */
  readonly key: string
  /** Zero-based row position inside `model.rows` (mirrors `@tanstack/react-virtual` `VirtualItem.index`). */
  readonly index: number
  /** Top pixel offset in the virtual canvas. */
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
  /** Shared option height. When omitted, measure the first mounted option, starting at `32` px. */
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
  /** Total virtual canvas height in pixels. */
  readonly totalSize: number
  /** Immutable flattened virtual row model (`rows`, `leafCount`, `leafToRow`, `isGrouped`). */
  readonly model: FacetVirtualModel<TItem>
  /** Shared option height, also used to infer Page Up / Page Down distance. */
  readonly estimateItemHeight: number
  /** Scrolls the container so the leaf option at `leafIndex` is visible according to `align` (default `"auto"`). */
  readonly scrollToIndex: (leafIndex: number, align?: VirtualFacetAlign) => void
  /** Scrolls the container to a pixel offset clamped to `[0, maxScrollOffset]`. */
  readonly scrollToOffset: (offset: number) => void
  /** Highest `leafIndex` among currently rendered `virtualRows`, or `-1` when no leaf row is rendered. */
  readonly lastRenderedLeafIndex: number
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

function normalizeOverscan(overscan: number | undefined): number {
  if (overscan === undefined) {
    return DEFAULT_OVERSCAN
  }
  if (!Number.isFinite(overscan)) {
    return DEFAULT_OVERSCAN
  }
  return Math.max(0, Math.floor(overscan))
}

function observeOptionSampleHeight(
  option: HTMLElement,
  initialHeight: number,
  onHeightChange: (nextHeight: number) => void,
): ResizeObserver | undefined {
  let measured = initialHeight
  const measure = () => {
    const size = option.offsetHeight
    if (size > 0 && size !== measured) {
      measured = size
      onHeightChange(size)
    }
  }
  const observer =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(measure)
  measure()
  observer?.observe(option)
  return observer
}

// Facet options share a height. Measure a single option so touch targets are
// reflected in the whole list, including rows that have never been mounted.
function useOptionHeight(
  viewport: HTMLElement | null,
  estimate: number | undefined,
) {
  const [height, setHeight] = useState(DEFAULT_ITEM_HEIGHT)
  const sample = useRef<{
    option: HTMLElement
    observer: ResizeObserver | undefined
  } | null>(null)
  useIsomorphicLayoutEffect(() => {
    return () => {
      sample.current?.observer?.disconnect()
      sample.current = null
    }
  }, [estimate, viewport])
  // A scroll or filter can unmount the sample without replacing the viewport.
  // Keep the observer while its option is mounted, then sample a visible row.
  useIsomorphicLayoutEffect(() => {
    if (!viewport || estimate !== undefined) return
    if (sample.current && viewport.contains(sample.current.option)) return
    sample.current?.observer?.disconnect()
    sample.current = null
    const option = viewport.querySelector<HTMLElement>('[role="option"]')
    if (!option) return
    const observer = observeOptionSampleHeight(option, height, setHeight)
    sample.current = { option, observer }
  })
  return normalizePositiveHeight(estimate, height, "estimateItemHeight")
}

/** TanStack Virtual adapter for flat and grouped facet options. */
export function useVirtualFacetList<
  TItem extends FacetOption<string> = FacetOption<string>,
>({
  items,
  getScrollElement,
  estimateItemHeight,
  estimateGroupHeight,
  initialViewportHeight,
  overscan,
}: UseVirtualFacetListOptions<TItem>): UseVirtualFacetListResult<TItem> {
  const model = useMemo(() => flattenFacetVirtualRows(items), [items])
  const [viewport, setViewport] = useState<HTMLElement | null>(null)
  const itemHeight = useOptionHeight(viewport, estimateItemHeight)
  const groupHeight = normalizePositiveHeight(
    estimateGroupHeight,
    DEFAULT_GROUP_HEIGHT,
    "estimateGroupHeight",
  )
  const height = normalizePositiveHeight(
    initialViewportHeight,
    DEFAULT_VIEWPORT_HEIGHT,
    "initialViewportHeight",
  )
  const layout = useMemo(
    () => ({
      getItemKey: (index: number) => model.rows[index]!.key,
      estimateSize: (index: number) =>
        model.rows[index]!.kind === "group" ? groupHeight : itemHeight,
    }),
    [model, itemHeight, groupHeight],
  )

  const virtualizer = useVirtualizer({
    ...layout,
    count: model.rows.length,
    // React can detach a scrolling popup while committing the next surface.
    useFlushSync: false,
    getScrollElement,
    initialRect: { width: 0, height },
    overscan: normalizeOverscan(overscan),
    observeElementRect(instance, notify) {
      setViewport(instance.scrollElement)
      const stop = observeElementRect(instance, notify)
      return () => {
        stop?.()
        setViewport(null)
        // When the surface detaches, use the same fallback as on the server.
        notify(instance.options.initialRect)
      }
    },
  })
  const scrollToIndex = useCallback(
    (leafIndex: number, align: VirtualFacetAlign = "auto") => {
      const index = model.leafToRow[leafIndex]
      if (index !== undefined && virtualizer.scrollElement) {
        virtualizer.scrollToIndex(index, { align })
      }
    },
    [model, virtualizer],
  )
  const scrollToOffset = useCallback(
    (offset: number) => {
      if (Number.isFinite(offset) && virtualizer.scrollElement) {
        virtualizer.scrollToOffset(offset)
      }
    },
    [virtualizer],
  )

  const windowRows = virtualizer.getVirtualItems()
  const totalSize = virtualizer.getTotalSize()
  return useMemo(() => {
    let lastRenderedLeafIndex = -1
    const virtualRows = windowRows.map(({ index, start, size, end }) => {
      const row = model.rows[index]!
      if (row.kind === "item") lastRenderedLeafIndex = row.leafIndex
      return { key: row.key, index, start, size, end, row }
    })
    return {
      virtualRows,
      totalSize,
      model,
      estimateItemHeight: itemHeight,
      scrollToIndex,
      scrollToOffset,
      lastRenderedLeafIndex,
    }
  }, [itemHeight, model, scrollToIndex, scrollToOffset, totalSize, windowRows])
}
