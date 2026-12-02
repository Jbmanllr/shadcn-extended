"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react"

import {
  createFacetItems,
  isGroupedFacetItems,
  mergeFacetPages,
  type FacetGroup,
  type FacetInputChangeDetails,
  type FacetItemCollection,
  type FacetOption,
} from "@/lib/facet-items"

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

const DEFAULT_DEBOUNCE_MS = 250
const DEFAULT_MIN_QUERY_LENGTH = 0
const DEFAULT_MAX_CACHE_ENTRIES = 50
const DEFAULT_CACHE_TTL_MS = 30_000

const EMPTY_FACET_COLLECTION: FacetItemCollection<
  FacetOption<string>,
  string
> = createFacetItems([])
const EMPTY_PAGES: readonly (readonly FacetOption<string>[])[] = Object.freeze(
  [],
)

export type AsyncFacetPageItems<
  TItem extends FacetOption<string> = FacetOption<string>,
> = readonly TItem[] | readonly FacetGroup<TItem>[]

export interface AsyncFacetPage<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> {
  /** Flat options or grouped `FacetGroup[]` returned for this page. */
  readonly items: AsyncFacetPageItems<TItem>
  /** Cursor token for fetching the next page, or `null`/`undefined` when exhausted. */
  readonly nextCursor?: TCursor | null | undefined
  /** Explicit flag indicating whether more pages remain. Defaults to `nextCursor != null`. */
  readonly hasMore?: boolean | undefined
  /** Optional total matching item count reported by the server. */
  readonly totalCount?: number | undefined
}

export type AsyncFacetFetchResult<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> = AsyncFacetPage<TItem, TCursor> | AsyncFacetPageItems<TItem>

export interface AsyncFacetFetchParams<TCursor = string | number> {
  /** Normalized query string (trimmed when `trimQuery` is enabled). */
  readonly query: string
  /** Raw search input value prior to trimming. */
  readonly rawQuery: string
  /** AbortSignal cancelled when superseded, disabled, reset, or unmounted. */
  readonly signal: AbortSignal
  /** Cursor token from the previous page, or `undefined` for the initial page. */
  readonly cursor: TCursor | undefined
  /** Zero-based page index (`0` for the first page, `1` for the first `loadMore()`, etc.). */
  readonly page: number
}

export type AsyncFacetFetcher<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> = (
  params: AsyncFacetFetchParams<TCursor>,
) =>
  | Promise<AsyncFacetFetchResult<TItem, TCursor>>
  | AsyncFacetFetchResult<TItem, TCursor>

export type AsyncFacetStatus =
  "idle" | "loading" | "refetching" | "success" | "empty" | "error"

export type AsyncFacetCacheKey = string | number | boolean | null | undefined

export interface UseAsyncFacetItemsOptions<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> {
  /**
   * Async (or sync) loader returning an `AsyncFacetPage` or a flat/grouped option array.
   * Stored in a ref internally so inline closures never retrigger fetches.
   */
  readonly fetcher: AsyncFacetFetcher<TItem, TCursor>
  /** Enables or pauses fetching (e.g. bind to overlay `open` for lazy loading). Defaults to `true`. */
  readonly enabled?: boolean | undefined
  /** Initial search input value. Defaults to `""`. */
  readonly initialQuery?: string | undefined
  /** Debounce delay in milliseconds for typing updates. Defaults to `250`. */
  readonly debounceMs?: number | undefined
  /** Minimum normalized query length required before fetching. Defaults to `0`. */
  readonly minQueryLength?: number | undefined
  /** Trims leading/trailing whitespace before querying and caching. Defaults to `true`. */
  readonly trimQuery?: boolean | undefined
  /** Keeps previously loaded items visible during refetching and non-destructive errors (SWR). Defaults to `true`. */
  readonly keepPreviousData?: boolean | undefined
  /** Resets `inputValue` back to `initialQuery` when `enabled` transitions to `false`. Defaults to `false`. */
  readonly resetQueryOnDisable?: boolean | undefined
  /** Maximum entries retained in the per-instance LRU cache (`0` disables caching). Defaults to `50`. */
  readonly maxCacheEntries?: number | undefined
  /** Cache freshness TTL in milliseconds (`0` always revalidates; `Infinity` never expires). Defaults to `30_000`. */
  readonly cacheTtlMs?: number | undefined
  /** Primitive invalidation key; changing it clears the per-instance cache and refetches immediately when enabled. */
  readonly cacheKey?: AsyncFacetCacheKey
}

export interface AsyncFacetFilterProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  /** Disables local Combobox filtering because results are filtered remotely. */
  readonly filter: null
  /** Memoized O(1) indexed collection built from merged loaded pages. */
  readonly items: FacetItemCollection<TItem, string>
  /** Controlled search input value. */
  readonly inputValue: string
  /** Controlled search input change handler compatible with `FacetedFilter`. */
  readonly onInputValueChange: (
    value: string,
    details?: FacetInputChangeDetails,
  ) => void
  /** True while a primary query request is in flight (`loading` or `refetching`). */
  readonly isLoading: boolean
  /** Primary query error, or `null` when healthy. */
  readonly error: unknown
  /** Retries the active query immediately, bypassing debounce and cache TTL. */
  readonly onRetry: () => void
  /** True when additional pages remain available. */
  readonly hasMore: boolean
  /** True while a subsequent page (`loadMore`) request is in flight. */
  readonly isLoadingMore: boolean
  /** Isolated pagination error that preserves loaded pages and never flips `status` to `"error"`. */
  readonly loadMoreError: unknown
  /** Loads the next page idempotently when `hasMore` is true. */
  readonly onLoadMore: () => void
  /** Retries a failed `loadMore` request with the same cursor and page index. */
  readonly onRetryLoadMore: () => void
  /** Optional server-reported total matching item count. */
  readonly totalCount: number | undefined
}

export interface UseAsyncFacetItemsResult<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> {
  /** Discriminated lifecycle status (`idle`, `loading`, `refetching`, `success`, `empty`, `error`). */
  readonly status: AsyncFacetStatus
  /** Memoized O(1) indexed collection built from merged loaded pages. */
  readonly items: FacetItemCollection<TItem, string>
  /** Raw controlled search input value. */
  readonly inputValue: string
  /** Normalized search query (trimmed when `trimQuery` is enabled). */
  readonly query: string
  /** Updates the search input value (accepts optional `FacetInputChangeDetails`). */
  readonly setInputValue: (
    value: string,
    details?: FacetInputChangeDetails,
  ) => void
  /** True while a primary query request is in flight (`status === "loading" || status === "refetching"`). */
  readonly isLoading: boolean
  /** True only while loading with no items to show (`status === "loading"`). */
  readonly isInitialLoading: boolean
  /** True while refetching with previous or stale items still visible (`status === "refetching"`). */
  readonly isRefetching: boolean
  /** Primary query error, or `null` when healthy. */
  readonly error: unknown
  /** Retries the active query immediately, bypassing debounce and cache TTL. */
  readonly retry: () => void
  /** True when additional pages remain available. */
  readonly hasMore: boolean
  /** True while a subsequent page (`loadMore`) request is in flight. */
  readonly isLoadingMore: boolean
  /** Isolated pagination error that preserves loaded pages and never flips `status` to `"error"`. */
  readonly loadMoreError: unknown
  /** Optional server-reported total matching item count. */
  readonly totalCount: number | undefined
  /** Cursor token for the next page, or `null` when none. */
  readonly nextCursor: TCursor | null
  /** Loads the next page idempotently and merges it via `mergeFacetPages`. */
  readonly loadMore: () => void
  /** Retries a failed `loadMore` request with the same cursor and page index. */
  readonly retryLoadMore: () => void
  /** Evicts all entries from this hook instance's per-instance LRU cache. */
  readonly clearCache: () => void
  /** Memoized prop bag ready to spread onto `FacetedFilter`, `FacetedFilterInline`, or `ResponsiveFacetedFilter`. */
  readonly filterProps: AsyncFacetFilterProps<TItem>
}

export interface NormalizedAsyncFacetPage<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> {
  readonly items: AsyncFacetPageItems<TItem>
  readonly nextCursor: TCursor | null
  readonly hasMore: boolean
  readonly totalCount: number | undefined
}

export interface AsyncFacetCacheEntry<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> {
  readonly pages: readonly AsyncFacetPageItems<TItem>[]
  readonly hasMore: boolean
  readonly nextCursor: TCursor | null
  readonly totalCount: number | undefined
  readonly cachedAt: number
}

export interface AsyncFacetCacheOptions {
  readonly maxEntries?: number | undefined
}

export interface AsyncFacetCache<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> {
  readonly get: (
    key: string,
  ) => AsyncFacetCacheEntry<TItem, TCursor> | undefined
  readonly set: (
    key: string,
    entry: AsyncFacetCacheEntry<TItem, TCursor>,
  ) => void
  readonly clear: () => void
  readonly size: () => number
  readonly setMaxEntries: (maxEntries: number) => void
  readonly isFresh: (
    entry: AsyncFacetCacheEntry<TItem, TCursor>,
    ttlMs: number,
    now?: number,
  ) => boolean
}

function normalizeNonNegativeInt(
  value: number | undefined,
  fallback: number,
  label: string,
): number {
  if (value === undefined) {
    return fallback
  }
  if (!Number.isFinite(value) || value < 0) {
    if (isDevEnvironment()) {
      console.warn(
        `[useAsyncFacetItems] Expected non-negative finite ${label}, received ${String(value)}. Falling back to ${fallback}.`,
      )
    }
    return fallback
  }
  return Math.floor(value)
}

function normalizeCacheTtlMs(value: number | undefined): number {
  if (value === undefined) {
    return DEFAULT_CACHE_TTL_MS
  }
  if (value === Number.POSITIVE_INFINITY) {
    return Number.POSITIVE_INFINITY
  }
  if (!Number.isFinite(value) || value < 0) {
    if (isDevEnvironment()) {
      console.warn(
        `[useAsyncFacetItems] Expected non-negative cacheTtlMs (or Infinity), received ${String(value)}. Falling back to ${DEFAULT_CACHE_TTL_MS}ms.`,
      )
    }
    return DEFAULT_CACHE_TTL_MS
  }
  return value
}

/**
 * Normalizes a raw search string according to `trimQuery` (defaults to `true`).
 */
export function normalizeAsyncFacetQuery(
  rawQuery: string,
  trimQuery = true,
): string {
  return trimQuery ? rawQuery.trim() : rawQuery
}

/**
 * Returns `true` when `error` represents an `AbortError` (`DOMException`,
 * `Error`, or error-like object with `name === "AbortError"`).
 */
export function isAsyncFacetAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  )
}

/**
 * Normalizes a fetcher return value (either an `AsyncFacetPage` object or a
 * plain flat/grouped option array) into a canonical page structure.
 */
export function normalizeAsyncFacetPage<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
>(
  result: AsyncFacetFetchResult<TItem, TCursor>,
): NormalizedAsyncFacetPage<TItem, TCursor> {
  if (Array.isArray(result)) {
    return {
      items: result,
      nextCursor: null,
      hasMore: false,
      totalCount: undefined,
    }
  }

  const page = result as AsyncFacetPage<TItem, TCursor>
  const nextCursor = page.nextCursor ?? null
  const hasMore =
    page.hasMore !== undefined ? Boolean(page.hasMore) : nextCursor !== null

  return {
    items: page.items,
    nextCursor,
    hasMore,
    totalCount: page.totalCount,
  }
}

/**
 * Creates a per-instance SSR-safe LRU cache with TTL freshness checks.
 * Maintains zero module-level mutable state.
 */
export function createAsyncFacetCache<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
>(options?: AsyncFacetCacheOptions): AsyncFacetCache<TItem, TCursor> {
  const entries = new Map<string, AsyncFacetCacheEntry<TItem, TCursor>>()
  let maxEntries = normalizeNonNegativeInt(
    options?.maxEntries,
    DEFAULT_MAX_CACHE_ENTRIES,
    "maxCacheEntries",
  )

  const trimToCapacity = (): void => {
    while (entries.size > maxEntries) {
      const oldestKey = entries.keys().next().value
      if (oldestKey === undefined) {
        break
      }
      entries.delete(oldestKey)
    }
  }

  return {
    get(key) {
      if (maxEntries === 0) {
        return undefined
      }
      const existing = entries.get(key)
      if (existing === undefined) {
        return undefined
      }
      // Refresh LRU recency
      entries.delete(key)
      entries.set(key, existing)
      return existing
    },
    set(key, entry) {
      if (maxEntries === 0) {
        return
      }
      if (entries.has(key)) {
        entries.delete(key)
      }
      entries.set(key, entry)
      trimToCapacity()
    },
    clear() {
      entries.clear()
    },
    size() {
      return entries.size
    },
    setMaxEntries(nextMax) {
      maxEntries = normalizeNonNegativeInt(
        nextMax,
        DEFAULT_MAX_CACHE_ENTRIES,
        "maxCacheEntries",
      )
      trimToCapacity()
    },
    isFresh(entry, ttlMs, now = Date.now()) {
      if (ttlMs === Number.POSITIVE_INFINITY) {
        return true
      }
      if (ttlMs <= 0) {
        return false
      }
      return now - entry.cachedAt < ttlMs
    },
  }
}

interface AsyncFacetStateBase<TItem extends FacetOption<string>, TCursor> {
  readonly pages: readonly AsyncFacetPageItems<TItem>[]
  readonly hasMore: boolean
  readonly nextCursor: TCursor | null
  readonly totalCount: number | undefined
  readonly activeQuery: string
  readonly activeRawQuery: string
}

export type AsyncFacetState<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> =
  | (AsyncFacetStateBase<TItem, TCursor> & {
      readonly status: "idle"
      readonly error: null
      readonly hasMore: false
      readonly nextCursor: null
      readonly totalCount: undefined
      readonly isLoadingMore: false
      readonly loadMoreError: null
    })
  | (AsyncFacetStateBase<TItem, TCursor> & {
      readonly status: "loading"
      readonly error: null
      readonly hasMore: false
      readonly nextCursor: null
      readonly totalCount: undefined
      readonly isLoadingMore: false
      readonly loadMoreError: null
    })
  | (AsyncFacetStateBase<TItem, TCursor> & {
      readonly status: "refetching"
      readonly error: null
      readonly isLoadingMore: false
      readonly loadMoreError: null
    })
  | (AsyncFacetStateBase<TItem, TCursor> & {
      readonly status: "success"
      readonly error: null
      readonly isLoadingMore: boolean
      readonly loadMoreError: unknown
    })
  | (AsyncFacetStateBase<TItem, TCursor> & {
      readonly status: "empty"
      readonly error: null
      readonly isLoadingMore: boolean
      readonly loadMoreError: unknown
    })
  | (AsyncFacetStateBase<TItem, TCursor> & {
      readonly status: "error"
      readonly error: unknown
      readonly isLoadingMore: false
      readonly loadMoreError: null
    })

export type AsyncFacetAction<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> =
  | {
      readonly type: "FETCH_START"
      readonly query: string
      readonly rawQuery: string
      readonly keepPreviousData: boolean
      readonly staleEntry?: AsyncFacetCacheEntry<TItem, TCursor> | undefined
    }
  | {
      readonly type: "FETCH_SUCCESS"
      readonly query: string
      readonly rawQuery: string
      readonly pages: readonly AsyncFacetPageItems<TItem>[]
      readonly itemCount?: number | undefined
      readonly hasMore: boolean
      readonly nextCursor: TCursor | null
      readonly totalCount: number | undefined
    }
  | {
      readonly type: "FETCH_ERROR"
      readonly error: unknown
      readonly keepPreviousData: boolean
    }
  | {
      readonly type: "LOAD_MORE_START"
    }
  | {
      readonly type: "LOAD_MORE_SUCCESS"
      readonly pageItems: AsyncFacetPageItems<TItem>
      readonly hasMore: boolean
      readonly nextCursor: TCursor | null
      readonly totalCount: number | undefined
      readonly totalItemCount?: number | undefined
    }
  | {
      readonly type: "LOAD_MORE_ERROR"
      readonly error: unknown
    }
  | {
      readonly type: "CANCEL_LOAD_MORE"
    }
  | {
      readonly type: "DISABLE"
    }
  | {
      readonly type: "RESET_IDLE"
    }

function buildFacetCollectionFromPages<TItem extends FacetOption<string>>(
  pages: readonly AsyncFacetPageItems<TItem>[],
): FacetItemCollection<TItem, string> {
  if (pages.length === 0) {
    return EMPTY_FACET_COLLECTION as FacetItemCollection<TItem, string>
  }
  const merged = pages.length === 1 ? pages[0]! : mergeFacetPages<TItem>(pages)
  if (merged.length === 0) {
    return EMPTY_FACET_COLLECTION as FacetItemCollection<TItem, string>
  }
  return createFacetItems<TItem, string>(merged)
}

function hasAnyLeafItems<TItem extends FacetOption<string>>(
  pages: readonly AsyncFacetPageItems<TItem>[],
): boolean {
  for (const page of pages) {
    if (page.length === 0) {
      continue
    }
    if (isGroupedFacetItems(page)) {
      for (const group of page) {
        if (group.items.length > 0) {
          return true
        }
      }
    } else {
      return true
    }
  }
  return false
}

export function createInitialAsyncFacetState<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
>(): AsyncFacetState<TItem, TCursor> {
  return {
    status: "idle",
    pages: EMPTY_PAGES as readonly AsyncFacetPageItems<TItem>[],
    error: null,
    hasMore: false,
    nextCursor: null,
    totalCount: undefined,
    isLoadingMore: false,
    loadMoreError: null,
    activeQuery: "",
    activeRawQuery: "",
  }
}

export function reduceAsyncFacetState<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
>(
  state: AsyncFacetState<TItem, TCursor>,
  action: AsyncFacetAction<TItem, TCursor>,
): AsyncFacetState<TItem, TCursor> {
  switch (action.type) {
    case "FETCH_START": {
      if (action.keepPreviousData) {
        const stale = action.staleEntry
        if (stale !== undefined && hasAnyLeafItems(stale.pages)) {
          return {
            status: "refetching",
            pages: stale.pages,
            error: null,
            hasMore: stale.hasMore,
            nextCursor: stale.nextCursor,
            totalCount: stale.totalCount,
            isLoadingMore: false,
            loadMoreError: null,
            activeQuery: action.query,
            activeRawQuery: action.rawQuery,
          }
        }
        if (hasAnyLeafItems(state.pages)) {
          return {
            status: "refetching",
            pages: state.pages,
            error: null,
            hasMore: state.hasMore,
            nextCursor: state.nextCursor,
            totalCount: state.totalCount,
            isLoadingMore: false,
            loadMoreError: null,
            activeQuery: action.query,
            activeRawQuery: action.rawQuery,
          }
        }
      }
      return {
        status: "loading",
        pages: EMPTY_PAGES as readonly AsyncFacetPageItems<TItem>[],
        error: null,
        hasMore: false,
        nextCursor: null,
        totalCount: undefined,
        isLoadingMore: false,
        loadMoreError: null,
        activeQuery: action.query,
        activeRawQuery: action.rawQuery,
      }
    }

    case "FETCH_SUCCESS": {
      const hasItems =
        action.itemCount !== undefined
          ? action.itemCount > 0
          : hasAnyLeafItems(action.pages)
      return {
        status: hasItems ? "success" : "empty",
        pages: action.pages,
        error: null,
        hasMore: action.hasMore,
        nextCursor: action.nextCursor,
        totalCount: action.totalCount,
        isLoadingMore: false,
        loadMoreError: null,
        activeQuery: action.query,
        activeRawQuery: action.rawQuery,
      }
    }

    case "FETCH_ERROR": {
      const retainedPages = action.keepPreviousData
        ? state.pages
        : (EMPTY_PAGES as readonly AsyncFacetPageItems<TItem>[])
      return {
        status: "error",
        pages: retainedPages,
        error: action.error,
        hasMore: action.keepPreviousData ? state.hasMore : false,
        nextCursor: action.keepPreviousData ? state.nextCursor : null,
        totalCount: action.keepPreviousData ? state.totalCount : undefined,
        isLoadingMore: false,
        loadMoreError: null,
        activeQuery: state.activeQuery,
        activeRawQuery: state.activeRawQuery,
      }
    }

    case "LOAD_MORE_START": {
      if (state.status !== "success" && state.status !== "empty") {
        return state
      }
      return {
        ...state,
        isLoadingMore: true,
        loadMoreError: null,
      }
    }

    case "LOAD_MORE_SUCCESS": {
      if (state.status !== "success" && state.status !== "empty") {
        return state
      }
      const nextPages = Object.freeze([...state.pages, action.pageItems])
      const hasItems =
        action.totalItemCount !== undefined
          ? action.totalItemCount > 0
          : hasAnyLeafItems(nextPages)
      return {
        status: hasItems ? "success" : "empty",
        pages: nextPages,
        error: null,
        hasMore: action.hasMore,
        nextCursor: action.nextCursor,
        totalCount: action.totalCount ?? state.totalCount,
        isLoadingMore: false,
        loadMoreError: null,
        activeQuery: state.activeQuery,
        activeRawQuery: state.activeRawQuery,
      }
    }

    case "LOAD_MORE_ERROR": {
      if (state.status !== "success" && state.status !== "empty") {
        return state
      }
      // Preserves `status`, `pages`, `hasMore`, `nextCursor`, and `totalCount`
      return {
        ...state,
        isLoadingMore: false,
        loadMoreError: action.error,
      }
    }

    case "CANCEL_LOAD_MORE": {
      if (
        (state.status !== "success" && state.status !== "empty") ||
        !state.isLoadingMore
      ) {
        return state
      }
      return {
        ...state,
        isLoadingMore: false,
      }
    }

    case "DISABLE": {
      if (state.status === "loading") {
        return createInitialAsyncFacetState<TItem, TCursor>()
      }
      if (state.status === "refetching") {
        return {
          status: hasAnyLeafItems(state.pages) ? "success" : "empty",
          pages: state.pages,
          error: null,
          hasMore: state.hasMore,
          nextCursor: state.nextCursor,
          totalCount: state.totalCount,
          isLoadingMore: false,
          loadMoreError: null,
          activeQuery: state.activeQuery,
          activeRawQuery: state.activeRawQuery,
        }
      }
      if (
        (state.status === "success" || state.status === "empty") &&
        state.isLoadingMore
      ) {
        return {
          ...state,
          isLoadingMore: false,
        }
      }
      return state
    }

    case "RESET_IDLE": {
      if (state.status === "idle" && state.pages.length === 0) {
        return state
      }
      return createInitialAsyncFacetState<TItem, TCursor>()
    }

    default: {
      const _exhaustive: never = action
      return _exhaustive
    }
  }
}

type FetchTriggerMode = "debounced" | "immediate" | "force"

interface QueryTriggerState {
  readonly inputValue: string
  readonly mode: FetchTriggerMode
  readonly revision: number
}

/**
 * Zero-dependency opt-in hook for debounced remote faceted search, race-safe
 * cancellation (`AbortController` + monotonic request ID), per-instance
 * SSR-safe LRU caching, stale-while-revalidate, lazy open loading, and
 * cursor/page pagination returning a memoized `filterProps` spread.
 */
export function useAsyncFacetItems<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
>(
  options: UseAsyncFacetItemsOptions<TItem, TCursor>,
): UseAsyncFacetItemsResult<TItem, TCursor> {
  const {
    fetcher,
    enabled = true,
    initialQuery = "",
    debounceMs,
    minQueryLength,
    trimQuery = true,
    keepPreviousData = true,
    resetQueryOnDisable = false,
    maxCacheEntries,
    cacheTtlMs,
    cacheKey,
  } = options

  const resolvedDebounceMs = normalizeNonNegativeInt(
    debounceMs,
    DEFAULT_DEBOUNCE_MS,
    "debounceMs",
  )
  const resolvedMinQueryLength = normalizeNonNegativeInt(
    minQueryLength,
    DEFAULT_MIN_QUERY_LENGTH,
    "minQueryLength",
  )
  const resolvedMaxCacheEntries = normalizeNonNegativeInt(
    maxCacheEntries,
    DEFAULT_MAX_CACHE_ENTRIES,
    "maxCacheEntries",
  )
  const resolvedCacheTtlMs = normalizeCacheTtlMs(cacheTtlMs)

  const [cache] = useState<AsyncFacetCache<TItem, TCursor>>(() =>
    createAsyncFacetCache<TItem, TCursor>({
      maxEntries: resolvedMaxCacheEntries,
    }),
  )

  const [trigger, setTrigger] = useState<QueryTriggerState>(() => ({
    inputValue: initialQuery,
    mode: "immediate",
    revision: 0,
  }))
  const [prevEnabled, setPrevEnabled] = useState(enabled)
  const [prevCacheKey, setPrevCacheKey] = useState<AsyncFacetCacheKey>(cacheKey)
  const [cacheRevision, setCacheRevision] = useState(0)

  if (enabled !== prevEnabled) {
    setPrevEnabled(enabled)
    if (enabled) {
      // Lazy open bypasses debounce
      setTrigger((prev) => ({
        inputValue: prev.inputValue,
        mode: "immediate",
        revision: prev.revision,
      }))
    } else if (resetQueryOnDisable) {
      setTrigger((prev) => ({
        inputValue: initialQuery,
        mode: "immediate",
        revision: prev.revision,
      }))
    }
  }

  if (!Object.is(cacheKey, prevCacheKey)) {
    setPrevCacheKey(cacheKey)
    setCacheRevision((rev) => rev + 1)
    setTrigger((prev) => ({
      inputValue: prev.inputValue,
      mode: "immediate",
      revision: prev.revision,
    }))
  }

  const [state, dispatch] = useReducer(
    reduceAsyncFacetState<TItem, TCursor>,
    undefined,
    createInitialAsyncFacetState<TItem, TCursor>,
  )

  const normalizedQuery = normalizeAsyncFacetQuery(
    trigger.inputValue,
    trimQuery,
  )

  const latestRef = useRef({
    fetcher,
    enabled,
    trimQuery,
    debounceMs: resolvedDebounceMs,
    minQueryLength: resolvedMinQueryLength,
    keepPreviousData,
    cacheTtlMs: resolvedCacheTtlMs,
    inputValue: trigger.inputValue,
    normalizedQuery,
    state,
  })

  const requestIdRef = useRef(0)
  const loadMoreRequestIdRef = useRef(0)
  const primaryAbortRef = useRef<AbortController | null>(null)
  const loadMoreAbortRef = useRef<AbortController | null>(null)
  const loadMoreInFlightRef = useRef(false)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const appliedCacheRevisionRef = useRef(0)

  // Always sync latest callbacks/config before downstream effects run
  useEffect(() => {
    latestRef.current = {
      fetcher,
      enabled,
      trimQuery,
      debounceMs: resolvedDebounceMs,
      minQueryLength: resolvedMinQueryLength,
      keepPreviousData,
      cacheTtlMs: resolvedCacheTtlMs,
      inputValue: trigger.inputValue,
      normalizedQuery,
      state,
    }
  })

  useEffect(() => {
    cache.setMaxEntries(resolvedMaxCacheEntries)
  }, [cache, resolvedMaxCacheEntries])

  // Primary query synchronization effect (debounced, cached, race-guarded)
  useEffect(() => {
    const cancelAllPending = (): void => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }
      if (primaryAbortRef.current !== null) {
        primaryAbortRef.current.abort()
        primaryAbortRef.current = null
      }
      if (loadMoreAbortRef.current !== null) {
        loadMoreAbortRef.current.abort()
        loadMoreAbortRef.current = null
      }
      loadMoreInFlightRef.current = false
      requestIdRef.current += 1
      loadMoreRequestIdRef.current += 1
    }

    if (appliedCacheRevisionRef.current !== cacheRevision) {
      cache.clear()
      appliedCacheRevisionRef.current = cacheRevision
    }

    if (!enabled) {
      cancelAllPending()
      dispatch({ type: "DISABLE" })
      return cancelAllPending
    }

    if (normalizedQuery.length < resolvedMinQueryLength) {
      cancelAllPending()
      dispatch({ type: "RESET_IDLE" })
      return cancelAllPending
    }

    if (latestRef.current.state.isLoadingMore) {
      dispatch({ type: "CANCEL_LOAD_MORE" })
    }

    const executePrimaryFetch = (): void => {
      const cfg = latestRef.current
      const rawQuery = cfg.inputValue
      const isForce = trigger.mode === "force"
      const cached = cache.get(normalizedQuery)

      if (
        !isForce &&
        cached !== undefined &&
        cache.isFresh(cached, cfg.cacheTtlMs)
      ) {
        if (primaryAbortRef.current !== null) {
          primaryAbortRef.current.abort()
          primaryAbortRef.current = null
        }
        if (loadMoreAbortRef.current !== null) {
          loadMoreAbortRef.current.abort()
          loadMoreAbortRef.current = null
        }
        loadMoreInFlightRef.current = false
        requestIdRef.current += 1
        loadMoreRequestIdRef.current += 1

        dispatch({
          type: "FETCH_SUCCESS",
          query: normalizedQuery,
          rawQuery,
          pages: cached.pages,
          hasMore: cached.hasMore,
          nextCursor: cached.nextCursor,
          totalCount: cached.totalCount,
        })
        return
      }

      if (primaryAbortRef.current !== null) {
        primaryAbortRef.current.abort()
      }
      if (loadMoreAbortRef.current !== null) {
        loadMoreAbortRef.current.abort()
        loadMoreAbortRef.current = null
      }
      loadMoreInFlightRef.current = false

      const currentRequestId = requestIdRef.current + 1
      requestIdRef.current = currentRequestId
      loadMoreRequestIdRef.current += 1

      const controller = new AbortController()
      primaryAbortRef.current = controller

      dispatch({
        type: "FETCH_START",
        query: normalizedQuery,
        rawQuery,
        keepPreviousData: cfg.keepPreviousData,
        staleEntry: cached,
      })

      let pending: Promise<AsyncFacetFetchResult<TItem, TCursor>>
      try {
        pending = Promise.resolve(
          cfg.fetcher({
            query: normalizedQuery,
            rawQuery,
            signal: controller.signal,
            cursor: undefined,
            page: 0,
          }),
        )
      } catch (syncError) {
        pending = Promise.reject(syncError)
      }

      pending.then(
        (rawResult) => {
          if (
            controller.signal.aborted ||
            requestIdRef.current !== currentRequestId
          ) {
            return
          }
          if (primaryAbortRef.current === controller) {
            primaryAbortRef.current = null
          }

          const normalizedPage = normalizeAsyncFacetPage(rawResult)
          const nextPages = Object.freeze([normalizedPage.items])

          cache.set(normalizedQuery, {
            pages: nextPages,
            hasMore: normalizedPage.hasMore,
            nextCursor: normalizedPage.nextCursor,
            totalCount: normalizedPage.totalCount,
            cachedAt: Date.now(),
          })

          dispatch({
            type: "FETCH_SUCCESS",
            query: normalizedQuery,
            rawQuery,
            pages: nextPages,
            hasMore: normalizedPage.hasMore,
            nextCursor: normalizedPage.nextCursor,
            totalCount: normalizedPage.totalCount,
          })
        },
        (error: unknown) => {
          if (
            controller.signal.aborted ||
            requestIdRef.current !== currentRequestId ||
            isAsyncFacetAbortError(error)
          ) {
            return
          }
          if (primaryAbortRef.current === controller) {
            primaryAbortRef.current = null
          }

          dispatch({
            type: "FETCH_ERROR",
            error,
            keepPreviousData: latestRef.current.keepPreviousData,
          })
        },
      )
    }

    const shouldBypassDebounce =
      trigger.mode === "immediate" ||
      trigger.mode === "force" ||
      latestRef.current.debounceMs === 0

    if (shouldBypassDebounce) {
      executePrimaryFetch()
    } else {
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null
        executePrimaryFetch()
      }, latestRef.current.debounceMs)
    }

    return cancelAllPending
  }, [
    enabled,
    normalizedQuery,
    resolvedMinQueryLength,
    trigger.mode,
    trigger.revision,
    cacheRevision,
    cache,
  ])

  const setInputValue = useCallback(
    (nextValue: string, details?: FacetInputChangeDetails): void => {
      const shouldTrim = latestRef.current.trimQuery
      setTrigger((prev) => {
        if (
          prev.inputValue === nextValue &&
          details?.reason !== "clear-button"
        ) {
          return prev
        }
        const prevNormalized = normalizeAsyncFacetQuery(
          prev.inputValue,
          shouldTrim,
        )
        const nextNormalized = normalizeAsyncFacetQuery(nextValue, shouldTrim)

        if (prevNormalized === nextNormalized) {
          if (prev.inputValue === nextValue) {
            return prev
          }
          // Preserve trigger mode when whitespace-only edits do not change normalized query
          return {
            inputValue: nextValue,
            mode: prev.mode,
            revision: prev.revision,
          }
        }

        const nextMode: FetchTriggerMode =
          details?.reason === "clear-button" ? "immediate" : "debounced"

        return {
          inputValue: nextValue,
          mode: nextMode,
          revision: prev.revision,
        }
      })
    },
    [],
  )

  const retry = useCallback((): void => {
    const cfg = latestRef.current
    if (!cfg.enabled || cfg.normalizedQuery.length < cfg.minQueryLength) {
      return
    }
    setTrigger((prev) => ({
      inputValue: prev.inputValue,
      mode: "force",
      revision: prev.revision + 1,
    }))
  }, [])

  const loadMore = useCallback((): void => {
    const cfg = latestRef.current
    const currentState = cfg.state
    if (
      !cfg.enabled ||
      loadMoreInFlightRef.current ||
      !currentState.hasMore ||
      (currentState.status !== "success" && currentState.status !== "empty") ||
      currentState.isLoadingMore
    ) {
      return
    }

    const primaryRequestId = requestIdRef.current
    const currentLoadMoreId = loadMoreRequestIdRef.current + 1
    loadMoreRequestIdRef.current = currentLoadMoreId
    loadMoreInFlightRef.current = true

    const controller = new AbortController()
    loadMoreAbortRef.current = controller

    const queryForPage = currentState.activeQuery
    const rawQueryForPage = currentState.activeRawQuery
    const cursor = currentState.nextCursor ?? undefined
    const pageIndex = currentState.pages.length
    const existingPages = currentState.pages
    const previousTotalCount = currentState.totalCount

    dispatch({ type: "LOAD_MORE_START" })

    let pending: Promise<AsyncFacetFetchResult<TItem, TCursor>>
    try {
      pending = Promise.resolve(
        cfg.fetcher({
          query: queryForPage,
          rawQuery: rawQueryForPage,
          signal: controller.signal,
          cursor,
          page: pageIndex,
        }),
      )
    } catch (syncError) {
      pending = Promise.reject(syncError)
    }

    pending.then(
      (rawResult) => {
        if (
          controller.signal.aborted ||
          loadMoreRequestIdRef.current !== currentLoadMoreId ||
          requestIdRef.current !== primaryRequestId
        ) {
          return
        }
        loadMoreInFlightRef.current = false
        if (loadMoreAbortRef.current === controller) {
          loadMoreAbortRef.current = null
        }

        const normalizedPage = normalizeAsyncFacetPage(rawResult)
        const nextPages = Object.freeze([
          ...existingPages,
          normalizedPage.items,
        ])
        const nextTotalCount = normalizedPage.totalCount ?? previousTotalCount

        cache.set(queryForPage, {
          pages: nextPages,
          hasMore: normalizedPage.hasMore,
          nextCursor: normalizedPage.nextCursor,
          totalCount: nextTotalCount,
          cachedAt: Date.now(),
        })

        dispatch({
          type: "LOAD_MORE_SUCCESS",
          pageItems: normalizedPage.items,
          hasMore: normalizedPage.hasMore,
          nextCursor: normalizedPage.nextCursor,
          totalCount: nextTotalCount,
        })
      },
      (error: unknown) => {
        if (
          controller.signal.aborted ||
          loadMoreRequestIdRef.current !== currentLoadMoreId ||
          requestIdRef.current !== primaryRequestId ||
          isAsyncFacetAbortError(error)
        ) {
          return
        }
        loadMoreInFlightRef.current = false
        if (loadMoreAbortRef.current === controller) {
          loadMoreAbortRef.current = null
        }

        dispatch({
          type: "LOAD_MORE_ERROR",
          error,
        })
      },
    )
  }, [cache])

  const retryLoadMore = useCallback((): void => {
    loadMore()
  }, [loadMore])

  const clearCache = useCallback((): void => {
    cache.clear()
  }, [cache])

  const items = useMemo(
    () => buildFacetCollectionFromPages(state.pages),
    [state.pages],
  )

  const isLoading = state.status === "loading" || state.status === "refetching"
  const isInitialLoading = state.status === "loading"
  const isRefetching = state.status === "refetching"

  const filterProps = useMemo<AsyncFacetFilterProps<TItem>>(
    () => ({
      filter: null,
      items,
      inputValue: trigger.inputValue,
      onInputValueChange: setInputValue,
      isLoading,
      error: state.error,
      onRetry: retry,
      hasMore: state.hasMore,
      isLoadingMore: state.isLoadingMore,
      loadMoreError: state.loadMoreError,
      onLoadMore: loadMore,
      onRetryLoadMore: retryLoadMore,
      totalCount: state.totalCount,
    }),
    [
      items,
      trigger.inputValue,
      setInputValue,
      isLoading,
      state.error,
      retry,
      state.hasMore,
      state.isLoadingMore,
      state.loadMoreError,
      loadMore,
      retryLoadMore,
      state.totalCount,
    ],
  )

  return useMemo<UseAsyncFacetItemsResult<TItem, TCursor>>(
    () => ({
      status: state.status,
      items,
      inputValue: trigger.inputValue,
      query: normalizedQuery,
      setInputValue,
      isLoading,
      isInitialLoading,
      isRefetching,
      error: state.error,
      retry,
      hasMore: state.hasMore,
      isLoadingMore: state.isLoadingMore,
      loadMoreError: state.loadMoreError,
      totalCount: state.totalCount,
      nextCursor: state.nextCursor,
      loadMore,
      retryLoadMore,
      clearCache,
      filterProps,
    }),
    [
      state.status,
      items,
      trigger.inputValue,
      normalizedQuery,
      setInputValue,
      isLoading,
      isInitialLoading,
      isRefetching,
      state.error,
      retry,
      state.hasMore,
      state.isLoadingMore,
      state.loadMoreError,
      state.totalCount,
      state.nextCursor,
      loadMore,
      retryLoadMore,
      clearCache,
      filterProps,
    ],
  )
}
