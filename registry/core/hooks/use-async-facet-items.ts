"use client"

import {
  useCallback,
  useEffect,
  useEffectEvent,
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
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import { warnDevOnce } from "@/lib/runtime-primitives"

const warnedInvalidOptionKeys = new Set<string>()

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

interface AsyncFacetData<TItem extends FacetOption<string>> {
  /** Memoized O(1) indexed collection built from merged loaded pages. */
  readonly items: FacetItemCollection<TItem, string>
  /** Controlled search input value. */
  readonly inputValue: string
  /** True while a primary query request is in flight (`loading` or `refetching`). */
  readonly isLoading: boolean
  /** Primary query error, or `null` when healthy. */
  readonly error: unknown
  /** True when additional pages remain available. */
  readonly hasMore: boolean
  /** True while a subsequent page (`loadMore`) request is in flight. */
  readonly isLoadingMore: boolean
  /** Isolated pagination error that preserves loaded pages and never flips `status` to `"error"`. */
  readonly loadMoreError: unknown
  /** Optional server-reported total matching item count. */
  readonly totalCount: number | undefined
}

export interface AsyncFacetFilterProps<
  TItem extends FacetOption<string> = FacetOption<string>,
> extends AsyncFacetData<TItem> {
  /** Disables local Combobox filtering because results are filtered remotely. */
  readonly filter: null
  /** Controlled search input change handler compatible with `FacetedFilter`. */
  readonly onInputValueChange: (
    value: string,
    details?: FacetInputChangeDetails,
  ) => void
  /** Retries the active query immediately, bypassing debounce and cache TTL. */
  readonly onRetry: () => void
  /** Loads the next page idempotently when `hasMore` is true. */
  readonly onLoadMore: () => void
  /** Retries a failed `loadMore` request with the same cursor and page index. */
  readonly onRetryLoadMore: () => void
}

export interface UseAsyncFacetItemsResult<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> extends AsyncFacetData<TItem> {
  /** Discriminated lifecycle status (`idle`, `loading`, `refetching`, `success`, `empty`, `error`). */
  readonly status: AsyncFacetStatus
  /** Normalized search query (trimmed when `trimQuery` is enabled). */
  readonly query: string
  /** Updates the search input value (accepts optional `FacetInputChangeDetails`). */
  readonly setInputValue: (
    value: string,
    details?: FacetInputChangeDetails,
  ) => void
  /** True only while loading with no items to show (`status === "loading"`). */
  readonly isInitialLoading: boolean
  /** True while refetching with previous or stale items still visible (`status === "refetching"`). */
  readonly isRefetching: boolean
  /** Retries the active query immediately, bypassing debounce and cache TTL. */
  readonly retry: () => void
  /** Cursor token for the next page, or `null` when none. */
  readonly nextCursor: TCursor | null
  /** Loads the next page idempotently and merges it via `mergeFacetPages`. */
  readonly loadMore: () => void
  /** Retries a failed `loadMore` request with the same cursor and page index. */
  readonly retryLoadMore: () => void
  /** Evicts all entries from this hook instance's per-instance LRU cache. */
  readonly clearCache: () => void
  /** Memoized prop bag ready to spread onto `FacetedFilter` or `FacetedFilterInline`. */
  readonly filterProps: AsyncFacetFilterProps<TItem>
}

interface NormalizedAsyncFacetPage<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> {
  readonly items: AsyncFacetPageItems<TItem>
  readonly nextCursor: TCursor | null
  readonly hasMore: boolean
  readonly totalCount: number | undefined
}

interface AsyncFacetPages<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> {
  readonly pages: readonly AsyncFacetPageItems<TItem>[]
  readonly hasMore: boolean
  readonly nextCursor: TCursor | null
  readonly totalCount: number | undefined
}

interface AsyncFacetCacheEntry<
  TItem extends FacetOption<string>,
  TCursor,
> extends AsyncFacetPages<TItem, TCursor> {
  readonly cachedAt: number
}

interface AsyncFacetCacheOptions {
  readonly maxEntries?: number | undefined
}

interface AsyncFacetCache<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
> {
  readonly peek: (
    key: string,
  ) => AsyncFacetCacheEntry<TItem, TCursor> | undefined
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
    warnDevOnce(
      warnedInvalidOptionKeys,
      `${label}:${String(value)}`,
      `[useAsyncFacetItems] Expected non-negative finite ${label}, received ${String(value)}. Falling back to ${fallback}.`,
    )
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
    warnDevOnce(
      warnedInvalidOptionKeys,
      `cacheTtlMs:${String(value)}`,
      `[useAsyncFacetItems] Expected non-negative cacheTtlMs (or Infinity), received ${String(value)}. Falling back to ${DEFAULT_CACHE_TTL_MS}ms.`,
    )
    return DEFAULT_CACHE_TTL_MS
  }
  return value
}

function normalizeAsyncFacetQuery(rawQuery: string, trimQuery = true): string {
  return trimQuery ? rawQuery.trim() : rawQuery
}

function normalizeAsyncFacetPage<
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

function createAsyncFacetCache<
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
    peek(key) {
      if (maxEntries === 0) {
        return undefined
      }
      return entries.get(key)
    },
    get(key) {
      if (maxEntries === 0) {
        return undefined
      }
      const existing = entries.get(key)
      if (existing === undefined) {
        return undefined
      }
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

interface AsyncFacetStateBase<
  TItem extends FacetOption<string>,
  TCursor,
> extends AsyncFacetPages<TItem, TCursor> {
  readonly cacheRevision: number
  readonly activeQuery: string
  readonly activeRawQuery: string
}

type AsyncFacetState<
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

function canPaginate<TItem extends FacetOption<string>, TCursor>(
  state: AsyncFacetState<TItem, TCursor>,
) {
  return state.status === "success" || state.status === "empty"
}

function fetchPage<TItem extends FacetOption<string>, TCursor>(
  fetcher: AsyncFacetFetcher<TItem, TCursor>,
  params: AsyncFacetFetchParams<TCursor>,
) {
  try {
    return Promise.resolve(fetcher(params))
  } catch (error) {
    return Promise.reject(error)
  }
}

type AsyncFacetAction<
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
      readonly data: AsyncFacetPages<TItem, TCursor>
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
      readonly keepPreviousData: boolean
    }
  | {
      readonly type: "RESET_IDLE"
    }
  | {
      readonly type: "CACHE_INVALIDATE"
      readonly cacheRevision: number
    }

function buildFacetCollectionFromPages<TItem extends FacetOption<string>>(
  pages: readonly AsyncFacetPageItems<TItem>[],
): FacetItemCollection<TItem, string> {
  const [firstPage] = pages
  if (firstPage === undefined) {
    return EMPTY_FACET_COLLECTION as FacetItemCollection<TItem, string>
  }
  const merged = pages.length === 1 ? firstPage : mergeFacetPages<TItem>(pages)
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

function createInitialAsyncFacetState<
  TItem extends FacetOption<string> = FacetOption<string>,
  TCursor = string | number,
>(cacheRevision = 0): AsyncFacetState<TItem, TCursor> {
  return {
    cacheRevision,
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

const INITIAL_IDLE_STATE: AsyncFacetState<
  FacetOption<string>,
  unknown
> = Object.freeze(createInitialAsyncFacetState<FacetOption<string>, unknown>(0))

function pagesForQuery<TItem extends FacetOption<string>, TCursor>(
  cacheRevision: number,
  { query, rawQuery }: Pick<AsyncFacetFetchParams, "query" | "rawQuery">,
  { pages, hasMore, nextCursor, totalCount }: AsyncFacetPages<TItem, TCursor>,
): AsyncFacetStateBase<TItem, TCursor> {
  return {
    cacheRevision,
    pages,
    hasMore,
    nextCursor,
    totalCount,
    activeQuery: query,
    activeRawQuery: rawQuery,
  }
}

function pageState<TItem extends FacetOption<string>, TCursor>(
  data: AsyncFacetStateBase<TItem, TCursor>,
  status: "refetching" | "success" | "empty" = hasAnyLeafItems(data.pages)
    ? "success"
    : "empty",
): AsyncFacetState<TItem, TCursor> {
  return {
    ...data,
    status,
    error: null,
    isLoadingMore: false,
    loadMoreError: null,
  }
}

function reduceAsyncFacetState<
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
          return pageState(
            pagesForQuery(state.cacheRevision, action, stale),
            "refetching",
          )
        }
        if (hasAnyLeafItems(state.pages)) return pageState(state, "refetching")
      }
      return {
        cacheRevision: state.cacheRevision,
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
      return pageState(pagesForQuery(state.cacheRevision, action, action.data))
    }

    case "FETCH_ERROR": {
      const retainedPages = action.keepPreviousData
        ? state.pages
        : (EMPTY_PAGES as readonly AsyncFacetPageItems<TItem>[])
      return {
        cacheRevision: state.cacheRevision,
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
      if (!canPaginate(state)) {
        return state
      }
      return {
        ...state,
        isLoadingMore: true,
        loadMoreError: null,
      }
    }

    case "LOAD_MORE_SUCCESS": {
      if (!canPaginate(state)) {
        return state
      }
      return pageState({
        ...state,
        pages: Object.freeze([...state.pages, action.pageItems]),
        hasMore: action.hasMore,
        nextCursor: action.nextCursor,
        totalCount: action.totalCount ?? state.totalCount,
      })
    }

    case "LOAD_MORE_ERROR": {
      if (!canPaginate(state)) {
        return state
      }
      return {
        ...state,
        isLoadingMore: false,
        loadMoreError: action.error,
      }
    }

    case "CANCEL_LOAD_MORE":
    case "DISABLE": {
      if (action.type === "DISABLE" && state.status === "loading") {
        return createInitialAsyncFacetState<TItem, TCursor>(state.cacheRevision)
      }
      if (action.type === "DISABLE" && state.status === "refetching") {
        if (action.keepPreviousData && state.pages.length > 0) {
          return pageState(state)
        }
        return createInitialAsyncFacetState<TItem, TCursor>(state.cacheRevision)
      }
      if (canPaginate(state) && state.isLoadingMore) {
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
      return createInitialAsyncFacetState<TItem, TCursor>(state.cacheRevision)
    }

    case "CACHE_INVALIDATE": {
      if (
        state.cacheRevision === action.cacheRevision &&
        state.status === "idle" &&
        state.pages.length === 0 &&
        state.error === null &&
        state.loadMoreError === null
      ) {
        return state
      }
      return createInitialAsyncFacetState<TItem, TCursor>(action.cacheRevision)
    }

    default: {
      const _exhaustive: never = action
      return _exhaustive
    }
  }
}

type FetchTriggerMode = "debounced" | "immediate" | "force"

function isImmediateInputChangeReason(
  reason: FacetInputChangeDetails["reason"] | undefined,
): boolean {
  return (
    reason === "clear-button" || reason === "escape" || reason === "close-reset"
  )
}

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
    if (enabled || resetQueryOnDisable) {
      setTrigger((prev) => ({
        ...prev,
        inputValue: enabled ? prev.inputValue : initialQuery,
        mode: "immediate",
      }))
    }
  }

  if (!Object.is(cacheKey, prevCacheKey)) {
    setPrevCacheKey(cacheKey)
    setCacheRevision((rev) => rev + 1)
    setTrigger((prev) => ({ ...prev, mode: "immediate" }))
  }

  const [state, dispatch] = useReducer(
    reduceAsyncFacetState<TItem, TCursor>,
    0,
    createInitialAsyncFacetState<TItem, TCursor>,
  )

  // Mask stale reducer state synchronously on the first commit of a new
  // `cacheKey` (before passive `useEffect` dispatches `CACHE_INVALIDATE`) so
  // previous-tenant items, cursors, totals, and errors never flash or leak.
  const effectiveState: AsyncFacetState<TItem, TCursor> =
    state.cacheRevision === cacheRevision
      ? state
      : (INITIAL_IDLE_STATE as AsyncFacetState<TItem, TCursor>)

  const normalizedQuery = normalizeAsyncFacetQuery(
    trigger.inputValue,
    trimQuery,
  )

  const fetcherRef = useRef(fetcher)
  const latestCacheRevisionRef = useRef(cacheRevision)
  const callbackState = useMemo(
    () => ({
      enabled,
      normalizedQuery,
      resolvedMinQueryLength,
      state: effectiveState,
    }),
    [effectiveState, enabled, normalizedQuery, resolvedMinQueryLength],
  )
  const callbackStateRef = useRef(callbackState)
  const requestIdRef = useRef(0)
  const loadMoreRequestIdRef = useRef(0)
  const cacheGenerationRef = useRef(0)
  const primaryAbortRef = useRef<AbortController | null>(null)
  const loadMoreAbortRef = useRef<AbortController | null>(null)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const appliedCacheRevisionRef = useRef(0)

  useIsomorphicLayoutEffect(() => {
    fetcherRef.current = fetcher
  }, [fetcher])

  useIsomorphicLayoutEffect(() => {
    latestCacheRevisionRef.current = cacheRevision
    callbackStateRef.current = callbackState
  }, [callbackState, cacheRevision])

  const readEffectConfig = useEffectEvent(() => ({
    rawQuery: trigger.inputValue,
    debounceMs: resolvedDebounceMs,
    keepPreviousData,
    cacheTtlMs: resolvedCacheTtlMs,
    isLoadingMore: effectiveState.isLoadingMore,
  }))

  useEffect(() => {
    cache.setMaxEntries(resolvedMaxCacheEntries)
  }, [cache, resolvedMaxCacheEntries])

  useEffect(() => {
    const abortInFlightRequests = (): void => {
      if (primaryAbortRef.current !== null) {
        primaryAbortRef.current.abort()
        primaryAbortRef.current = null
      }
      if (loadMoreAbortRef.current !== null) {
        loadMoreAbortRef.current.abort()
        loadMoreAbortRef.current = null
      }
      requestIdRef.current += 1
      loadMoreRequestIdRef.current += 1
    }

    const cancelAllPending = (): void => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }
      abortInFlightRequests()
    }

    const cacheInvalidated = appliedCacheRevisionRef.current !== cacheRevision
    if (cacheInvalidated) {
      cancelAllPending()
      cacheGenerationRef.current += 1
      cache.clear()
      appliedCacheRevisionRef.current = cacheRevision
      dispatch({ type: "CACHE_INVALIDATE", cacheRevision })
    }

    if (!enabled) {
      cancelAllPending()
      dispatch({
        type: "DISABLE",
        keepPreviousData: readEffectConfig().keepPreviousData,
      })
      return cancelAllPending
    }

    if (normalizedQuery.length < resolvedMinQueryLength) {
      cancelAllPending()
      dispatch({ type: "RESET_IDLE" })
      return cancelAllPending
    }

    if (!cacheInvalidated && readEffectConfig().isLoadingMore) {
      dispatch({ type: "CANCEL_LOAD_MORE" })
    }

    const executePrimaryFetch = (): void => {
      const cfg = readEffectConfig()
      const rawQuery = cfg.rawQuery
      const isForce = trigger.mode === "force"
      const cached = cache.get(normalizedQuery)

      if (
        !isForce &&
        cached !== undefined &&
        cache.isFresh(cached, cfg.cacheTtlMs)
      ) {
        abortInFlightRequests()

        dispatch({
          type: "FETCH_SUCCESS",
          query: normalizedQuery,
          rawQuery,
          data: cached,
        })
        return
      }

      abortInFlightRequests()
      const currentRequestId = requestIdRef.current
      const startCacheGeneration = cacheGenerationRef.current
      const startCacheRevision = cacheRevision

      const controller = new AbortController()
      primaryAbortRef.current = controller

      dispatch({
        type: "FETCH_START",
        query: normalizedQuery,
        rawQuery,
        keepPreviousData: cfg.keepPreviousData,
        staleEntry: cached,
      })

      function settleRequest() {
        if (
          controller.signal.aborted ||
          requestIdRef.current !== currentRequestId ||
          latestCacheRevisionRef.current !== startCacheRevision ||
          primaryAbortRef.current !== controller
        )
          return false
        primaryAbortRef.current = null
        return true
      }
      fetchPage(fetcherRef.current, {
        query: normalizedQuery,
        rawQuery,
        signal: controller.signal,
        cursor: undefined,
        page: 0,
      }).then(
        (rawResult) => {
          if (!settleRequest()) return
          const { items, ...pagination } = normalizeAsyncFacetPage(rawResult)
          const data = { pages: Object.freeze([items]), ...pagination }
          if (cacheGenerationRef.current === startCacheGeneration) {
            cache.set(normalizedQuery, { ...data, cachedAt: Date.now() })
          }
          dispatch({
            type: "FETCH_SUCCESS",
            query: normalizedQuery,
            rawQuery,
            data,
          })
        },
        (error: unknown) => {
          if (!settleRequest()) return
          dispatch({
            type: "FETCH_ERROR",
            error,
            keepPreviousData: readEffectConfig().keepPreviousData,
          })
        },
      )
    }

    const initialCfg = readEffectConfig()
    const cachedPeek =
      trigger.mode !== "force" ? cache.peek(normalizedQuery) : undefined
    const hasFreshCacheHit =
      cachedPeek !== undefined &&
      cache.isFresh(cachedPeek, initialCfg.cacheTtlMs)

    const shouldBypassDebounce =
      trigger.mode === "immediate" ||
      trigger.mode === "force" ||
      initialCfg.debounceMs === 0 ||
      hasFreshCacheHit

    if (shouldBypassDebounce) {
      executePrimaryFetch()
    } else {
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null
        executePrimaryFetch()
      }, initialCfg.debounceMs)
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
      setTrigger((prev) => {
        if (
          prev.inputValue === nextValue &&
          details?.reason !== "clear-button"
        ) {
          return prev
        }
        const prevNormalized = normalizeAsyncFacetQuery(
          prev.inputValue,
          trimQuery,
        )
        const nextNormalized = normalizeAsyncFacetQuery(nextValue, trimQuery)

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

        const nextMode: FetchTriggerMode = isImmediateInputChangeReason(
          details?.reason,
        )
          ? "immediate"
          : "debounced"

        return {
          inputValue: nextValue,
          mode: nextMode,
          revision: prev.revision,
        }
      })
    },
    [trimQuery],
  )

  const retry = useCallback((): void => {
    const current = callbackStateRef.current
    if (
      !current.enabled ||
      current.normalizedQuery.length < current.resolvedMinQueryLength
    ) {
      return
    }
    setTrigger((prev) => ({
      inputValue: prev.inputValue,
      mode: "force",
      revision: prev.revision + 1,
    }))
  }, [])

  const loadMore = useCallback((): void => {
    const { enabled: isEnabled, state: currentState } = callbackStateRef.current
    if (
      !isEnabled ||
      loadMoreAbortRef.current !== null ||
      !currentState.hasMore ||
      !canPaginate(currentState) ||
      currentState.isLoadingMore
    ) {
      return
    }

    const primaryRequestId = requestIdRef.current
    const currentLoadMoreId = loadMoreRequestIdRef.current + 1
    loadMoreRequestIdRef.current = currentLoadMoreId
    const startCacheGeneration = cacheGenerationRef.current
    const startCacheRevision = latestCacheRevisionRef.current

    const controller = new AbortController()
    loadMoreAbortRef.current = controller

    const queryForPage = currentState.activeQuery
    const rawQueryForPage = currentState.activeRawQuery
    const cursor = currentState.nextCursor ?? undefined
    const pageIndex = currentState.pages.length
    const existingPages = currentState.pages
    const previousTotalCount = currentState.totalCount

    dispatch({ type: "LOAD_MORE_START" })

    function settleRequest() {
      if (
        controller.signal.aborted ||
        loadMoreRequestIdRef.current !== currentLoadMoreId ||
        requestIdRef.current !== primaryRequestId ||
        latestCacheRevisionRef.current !== startCacheRevision ||
        loadMoreAbortRef.current !== controller
      )
        return false
      loadMoreAbortRef.current = null
      return true
    }
    fetchPage(fetcherRef.current, {
      query: queryForPage,
      rawQuery: rawQueryForPage,
      signal: controller.signal,
      cursor,
      page: pageIndex,
    }).then(
      (rawResult) => {
        if (!settleRequest()) return
        const { items, totalCount, ...rest } =
          normalizeAsyncFacetPage(rawResult)
        const pagination = {
          ...rest,
          totalCount: totalCount ?? previousTotalCount,
        }
        if (cacheGenerationRef.current === startCacheGeneration) {
          cache.set(queryForPage, {
            pages: Object.freeze([...existingPages, items]),
            ...pagination,
            cachedAt: Date.now(),
          })
        }
        dispatch({ type: "LOAD_MORE_SUCCESS", pageItems: items, ...pagination })
      },
      (error: unknown) => {
        if (!settleRequest()) return
        dispatch({
          type: "LOAD_MORE_ERROR",
          error,
        })
      },
    )
  }, [cache])

  const retryLoadMore = loadMore

  const clearCache = useCallback((): void => {
    cacheGenerationRef.current += 1
    cache.clear()
  }, [cache])

  const items = useMemo(
    () => buildFacetCollectionFromPages(effectiveState.pages),
    [effectiveState.pages],
  )

  const isLoading =
    effectiveState.status === "loading" ||
    effectiveState.status === "refetching"
  const isInitialLoading = effectiveState.status === "loading"
  const isRefetching = effectiveState.status === "refetching"

  const filterProps = useMemo<AsyncFacetFilterProps<TItem>>(
    () => ({
      filter: null,
      items,
      inputValue: trigger.inputValue,
      onInputValueChange: setInputValue,
      isLoading,
      error: effectiveState.error,
      onRetry: retry,
      hasMore: effectiveState.hasMore,
      isLoadingMore: effectiveState.isLoadingMore,
      loadMoreError: effectiveState.loadMoreError,
      onLoadMore: loadMore,
      onRetryLoadMore: retryLoadMore,
      totalCount: effectiveState.totalCount,
    }),
    [
      items,
      trigger.inputValue,
      setInputValue,
      isLoading,
      effectiveState.error,
      retry,
      effectiveState.hasMore,
      effectiveState.isLoadingMore,
      effectiveState.loadMoreError,
      loadMore,
      retryLoadMore,
      effectiveState.totalCount,
    ],
  )

  return useMemo<UseAsyncFacetItemsResult<TItem, TCursor>>(
    () => ({
      status: effectiveState.status,
      items,
      inputValue: trigger.inputValue,
      query: normalizedQuery,
      setInputValue,
      isLoading,
      isInitialLoading,
      isRefetching,
      error: effectiveState.error,
      retry,
      hasMore: effectiveState.hasMore,
      isLoadingMore: effectiveState.isLoadingMore,
      loadMoreError: effectiveState.loadMoreError,
      totalCount: effectiveState.totalCount,
      nextCursor: effectiveState.nextCursor,
      loadMore,
      retryLoadMore,
      clearCache,
      filterProps,
    }),
    [
      effectiveState.status,
      items,
      trigger.inputValue,
      normalizedQuery,
      setInputValue,
      isLoading,
      isInitialLoading,
      isRefetching,
      effectiveState.error,
      retry,
      effectiveState.hasMore,
      effectiveState.isLoadingMore,
      effectiveState.loadMoreError,
      effectiveState.totalCount,
      effectiveState.nextCursor,
      loadMore,
      retryLoadMore,
      clearCache,
      filterProps,
    ],
  )
}
