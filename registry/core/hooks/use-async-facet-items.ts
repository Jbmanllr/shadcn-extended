"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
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
const EMPTY_PAGES: readonly never[] = Object.freeze([])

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
   * Stored internally so inline closures never retrigger fetches.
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

interface AsyncFacetPages<TItem extends FacetOption<string>, TCursor> {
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

type FetchTriggerMode = "debounced" | "immediate" | "force"

type ResolvedConfig<TItem extends FacetOption<string>, TCursor> = ReturnType<
  typeof resolveConfig<TItem, TCursor>
>

interface SnapshotBase<
  TItem extends FacetOption<string>,
  TCursor,
> extends AsyncFacetPages<TItem, TCursor> {
  readonly inputValue: string
  readonly activeQuery: string
  readonly activeRawQuery: string
}

type PaginatableSnapshot<
  TItem extends FacetOption<string>,
  TCursor,
> = SnapshotBase<TItem, TCursor> & {
  readonly status: "success" | "empty"
  readonly error: null
  readonly isLoadingMore: boolean
  readonly loadMoreError: unknown
}

type InactiveSnapshot<
  TItem extends FacetOption<string>,
  TCursor,
  TStatus extends "idle" | "loading" | "refetching" | "error",
  TError = null,
> = SnapshotBase<TItem, TCursor> & {
  readonly status: TStatus
  readonly error: TError
  readonly isLoadingMore: false
  readonly loadMoreError: null
}

type AsyncFacetSnapshot<TItem extends FacetOption<string>, TCursor> =
  | (InactiveSnapshot<TItem, TCursor, "idle" | "loading"> & {
      readonly hasMore: false
      readonly nextCursor: null
      readonly totalCount: undefined
    })
  | InactiveSnapshot<TItem, TCursor, "refetching">
  | PaginatableSnapshot<TItem, TCursor>
  | InactiveSnapshot<TItem, TCursor, "error", unknown>

function normalizeNonNegativeInt(
  value: number | undefined,
  fallback: number,
  label: string,
): number {
  if (value === undefined) return fallback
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
  if (value === undefined) return DEFAULT_CACHE_TTL_MS
  if (value === Number.POSITIVE_INFINITY) return Number.POSITIVE_INFINITY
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

function resolveConfig<TItem extends FacetOption<string>, TCursor>(
  options: UseAsyncFacetItemsOptions<TItem, TCursor>,
) {
  return {
    fetcher: options.fetcher,
    enabled: options.enabled ?? true,
    initialQuery: options.initialQuery ?? "",
    debounceMs: normalizeNonNegativeInt(
      options.debounceMs,
      DEFAULT_DEBOUNCE_MS,
      "debounceMs",
    ),
    minQueryLength: normalizeNonNegativeInt(
      options.minQueryLength,
      DEFAULT_MIN_QUERY_LENGTH,
      "minQueryLength",
    ),
    trimQuery: options.trimQuery ?? true,
    keepPreviousData: options.keepPreviousData ?? true,
    resetQueryOnDisable: options.resetQueryOnDisable ?? false,
    maxCacheEntries: normalizeNonNegativeInt(
      options.maxCacheEntries,
      DEFAULT_MAX_CACHE_ENTRIES,
      "maxCacheEntries",
    ),
    cacheTtlMs: normalizeCacheTtlMs(options.cacheTtlMs),
    cacheKey: options.cacheKey,
  }
}

function isAsyncFacetPage<TItem extends FacetOption<string>, TCursor>(
  result: AsyncFacetFetchResult<TItem, TCursor>,
): result is AsyncFacetPage<TItem, TCursor> {
  return !Array.isArray(result)
}

function normalizePage<TItem extends FacetOption<string>, TCursor>(
  result: AsyncFacetFetchResult<TItem, TCursor>,
): {
  readonly items: AsyncFacetPageItems<TItem>
  readonly nextCursor: TCursor | null
  readonly hasMore: boolean
  readonly totalCount: number | undefined
} {
  if (!isAsyncFacetPage(result)) {
    return {
      items: result,
      nextCursor: null,
      hasMore: false,
      totalCount: undefined,
    }
  }
  const nextCursor = result.nextCursor ?? null
  return {
    items: result.items,
    nextCursor,
    hasMore:
      result.hasMore !== undefined
        ? Boolean(result.hasMore)
        : nextCursor !== null,
    totalCount: result.totalCount,
  }
}

function createAsyncFacetCache<TItem extends FacetOption<string>, TCursor>(
  initialMaxEntries: number,
) {
  const entries = new Map<string, AsyncFacetCacheEntry<TItem, TCursor>>()
  let maxEntries = initialMaxEntries
  const trim = (): void => {
    while (entries.size > maxEntries) {
      const oldestKey = entries.keys().next().value
      if (oldestKey === undefined) break
      entries.delete(oldestKey)
    }
  }

  return {
    peek: (key: string) => (maxEntries === 0 ? undefined : entries.get(key)),
    get(key: string) {
      if (maxEntries === 0) return undefined
      const existing = entries.get(key)
      if (existing === undefined) return undefined
      entries.delete(key)
      entries.set(key, existing)
      return existing
    },
    set(key: string, entry: AsyncFacetCacheEntry<TItem, TCursor>) {
      if (maxEntries === 0) return
      entries.delete(key)
      entries.set(key, entry)
      trim()
    },
    clear: () => entries.clear(),
    hasCapacity: () => maxEntries > 0,
    setMaxEntries(nextMax: number) {
      maxEntries = nextMax
      trim()
    },
    isFresh(entry: AsyncFacetCacheEntry<TItem, TCursor>, ttlMs: number) {
      if (ttlMs === Number.POSITIVE_INFINITY) return true
      return ttlMs > 0 && Date.now() - entry.cachedAt < ttlMs
    },
  }
}

function createRequestSlot() {
  let requestId = 0
  let activeController: AbortController | null = null

  const cancel = (): void => {
    if (activeController !== null) {
      activeController.abort()
      activeController = null
    }
    requestId += 1
  }

  return {
    isInFlight: () => activeController !== null,
    getRequestId: () => requestId,
    start(isStillValid?: () => boolean) {
      cancel()
      const currentRequestId = requestId
      const controller = new AbortController()
      activeController = controller
      return {
        signal: controller.signal,
        settle(): boolean {
          if (
            controller.signal.aborted ||
            requestId !== currentRequestId ||
            activeController !== controller ||
            (isStillValid !== undefined && !isStillValid())
          ) {
            return false
          }
          activeController = null
          return true
        },
      }
    },
    cancel,
  }
}

function canPaginate<TItem extends FacetOption<string>, TCursor>(
  snapshot: AsyncFacetSnapshot<TItem, TCursor>,
): snapshot is PaginatableSnapshot<TItem, TCursor> {
  return snapshot.status === "success" || snapshot.status === "empty"
}

function buildFacetCollectionFromPages<TItem extends FacetOption<string>>(
  pages: readonly AsyncFacetPageItems<TItem>[],
): FacetItemCollection<TItem, string> {
  const [firstPage] = pages
  if (firstPage === undefined) {
    return EMPTY_FACET_COLLECTION as FacetItemCollection<TItem, string>
  }
  const merged = pages.length === 1 ? firstPage : mergeFacetPages<TItem>(pages)
  return merged.length === 0
    ? (EMPTY_FACET_COLLECTION as FacetItemCollection<TItem, string>)
    : createFacetItems<TItem, string>(merged)
}

function hasAnyLeafItems<TItem extends FacetOption<string>>(
  pages: readonly AsyncFacetPageItems<TItem>[],
): boolean {
  for (const page of pages) {
    if (page.length === 0) continue
    if (!isGroupedFacetItems(page)) return true
    if (page.some((group) => group.items.length > 0)) return true
  }
  return false
}

function createAsyncFacetStore<TItem extends FacetOption<string>, TCursor>(
  initialConfig: ResolvedConfig<TItem, TCursor>,
) {
  let config = initialConfig
  const cache = createAsyncFacetCache<TItem, TCursor>(
    initialConfig.maxCacheEntries,
  )
  const primarySlot = createRequestSlot()
  const loadMoreSlot = createRequestSlot()
  const listeners = new Set<() => void>()
  const emptyPages: readonly AsyncFacetPageItems<TItem>[] = EMPTY_PAGES

  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let cacheGeneration = 0
  let mounted = false
  let committedCacheKey: AsyncFacetCacheKey = initialConfig.cacheKey
  let lastTriggerMode: FetchTriggerMode = "immediate"
  let pendingPropTransition: FetchTriggerMode | null = null

  const normalizeQuery = (raw: string, trim = config.trimQuery) =>
    trim ? raw.trim() : raw

  const makeEmpty = (
    status: "idle" | "loading",
    inputValue: string,
    activeQuery = "",
    activeRawQuery = "",
  ): AsyncFacetSnapshot<TItem, TCursor> => ({
    inputValue,
    status,
    pages: emptyPages,
    error: null,
    hasMore: false,
    nextCursor: null,
    totalCount: undefined,
    isLoadingMore: false,
    loadMoreError: null,
    activeQuery,
    activeRawQuery,
  })

  const makePage = (
    inputValue: string,
    activeQuery: string,
    activeRawQuery: string,
    data: AsyncFacetPages<TItem, TCursor>,
    status: "refetching" | "success" | "empty" = hasAnyLeafItems(data.pages)
      ? "success"
      : "empty",
  ): AsyncFacetSnapshot<TItem, TCursor> => ({
    inputValue,
    activeQuery,
    activeRawQuery,
    pages: data.pages,
    hasMore: data.hasMore,
    nextCursor: data.nextCursor,
    totalCount: data.totalCount,
    status,
    error: null,
    isLoadingMore: false,
    loadMoreError: null,
  })

  const isCleanIdle = (snap: AsyncFacetSnapshot<TItem, TCursor>) =>
    snap.status === "idle" &&
    snap.pages.length === 0 &&
    snap.error === null &&
    snap.loadMoreError === null

  const initialServerSnapshot = makeEmpty("idle", initialConfig.initialQuery)
  let snapshot: AsyncFacetSnapshot<TItem, TCursor> = initialServerSnapshot
  let tenantResetSnapshot: AsyncFacetSnapshot<TItem, TCursor> | null = null

  const notify = (): void => {
    for (const listener of listeners) listener()
  }

  const publish = (next: AsyncFacetSnapshot<TItem, TCursor>): void => {
    if (Object.is(snapshot, next)) return
    snapshot = next
    notify()
  }

  const cancelAllPending = (): void => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }
    primarySlot.cancel()
    loadMoreSlot.cancel()
  }

  const getTenantResetSnapshot = (): AsyncFacetSnapshot<TItem, TCursor> => {
    if (isCleanIdle(snapshot)) return snapshot
    if (tenantResetSnapshot?.inputValue !== snapshot.inputValue) {
      tenantResetSnapshot = makeEmpty("idle", snapshot.inputValue)
    }
    return tenantResetSnapshot
  }

  const dispatchSlotFetch = (
    request: ReturnType<ReturnType<typeof createRequestSlot>["start"]>,
    params: Omit<AsyncFacetFetchParams<TCursor>, "signal">,
    onResolve: (page: ReturnType<typeof normalizePage<TItem, TCursor>>) => void,
    onReject: (error: unknown) => void,
  ): void => {
    let promise: Promise<AsyncFacetFetchResult<TItem, TCursor>>
    try {
      promise = Promise.resolve(
        config.fetcher({ ...params, signal: request.signal }),
      )
    } catch (error) {
      promise = Promise.reject(error)
    }
    void promise.then(
      (raw) => {
        if (request.settle()) onResolve(normalizePage(raw))
      },
      (error: unknown) => {
        if (request.settle()) onReject(error)
      },
    )
  }

  const commitAcceptedPages = (
    query: string,
    rawQuery: string,
    acceptedData: AsyncFacetPages<TItem, TCursor>,
    startCacheGeneration: number,
  ): void => {
    if (cacheGeneration === startCacheGeneration && cache.hasCapacity()) {
      cache.set(query, { ...acceptedData, cachedAt: Date.now() })
    }
    publish(makePage(snapshot.inputValue, query, rawQuery, acceptedData))
  }

  const executePrimaryFetch = (force: boolean): void => {
    const rawQuery = snapshot.inputValue
    const query = normalizeQuery(rawQuery)
    const cached = cache.get(query)

    if (
      !force &&
      cached !== undefined &&
      cache.isFresh(cached, config.cacheTtlMs)
    ) {
      primarySlot.cancel()
      loadMoreSlot.cancel()
      publish(makePage(rawQuery, query, rawQuery, cached))
      return
    }

    loadMoreSlot.cancel()
    const startCacheGeneration = cacheGeneration
    const request = primarySlot.start(() => config.enabled)
    publish(
      config.keepPreviousData &&
        cached !== undefined &&
        hasAnyLeafItems(cached.pages)
        ? makePage(rawQuery, query, rawQuery, cached, "refetching")
        : config.keepPreviousData && hasAnyLeafItems(snapshot.pages)
          ? makePage(
              rawQuery,
              snapshot.activeQuery,
              snapshot.activeRawQuery,
              snapshot,
              "refetching",
            )
          : makeEmpty("loading", rawQuery, query, rawQuery),
    )

    dispatchSlotFetch(
      request,
      { query, rawQuery, cursor: undefined, page: 0 },
      ({ items, hasMore, nextCursor, totalCount }) => {
        commitAcceptedPages(
          query,
          rawQuery,
          { pages: Object.freeze([items]), hasMore, nextCursor, totalCount },
          startCacheGeneration,
        )
      },
      (error) => {
        const base = config.keepPreviousData
          ? snapshot
          : makeEmpty(
              "idle",
              snapshot.inputValue,
              snapshot.activeQuery,
              snapshot.activeRawQuery,
            )
        publish({
          ...base,
          status: "error",
          error,
          isLoadingMore: false,
          loadMoreError: null,
        })
      },
    )
  }

  const settleDisabledSnapshot = (
    inputValue: string,
  ): AsyncFacetSnapshot<TItem, TCursor> => {
    if (snapshot.status === "loading") {
      return makeEmpty("idle", inputValue)
    }
    if (snapshot.status === "refetching") {
      return config.keepPreviousData && snapshot.pages.length > 0
        ? makePage(
            inputValue,
            snapshot.activeQuery,
            snapshot.activeRawQuery,
            snapshot,
          )
        : makeEmpty("idle", inputValue)
    }
    if (canPaginate(snapshot) && snapshot.isLoadingMore) {
      return { ...snapshot, inputValue, isLoadingMore: false }
    }
    return inputValue !== snapshot.inputValue
      ? { ...snapshot, inputValue }
      : snapshot
  }

  const schedulePrimaryFetch = (mode: FetchTriggerMode): void => {
    cancelAllPending()

    if (!config.enabled) {
      publish(settleDisabledSnapshot(snapshot.inputValue))
      return
    }

    const query = normalizeQuery(snapshot.inputValue)
    if (query.length < config.minQueryLength) {
      if (!isCleanIdle(snapshot))
        publish(makeEmpty("idle", snapshot.inputValue))
      return
    }

    const cachedPeek = mode !== "force" ? cache.peek(query) : undefined
    const hasFreshHit =
      cachedPeek !== undefined && cache.isFresh(cachedPeek, config.cacheTtlMs)

    if (mode !== "debounced" || config.debounceMs === 0 || hasFreshHit) {
      executePrimaryFetch(mode === "force")
      return
    }

    if (canPaginate(snapshot) && snapshot.isLoadingMore) {
      publish({ ...snapshot, isLoadingMore: false })
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null
      executePrimaryFetch(false)
    }, config.debounceMs)
  }

  const syncOptions = (nextConfig: ResolvedConfig<TItem, TCursor>): void => {
    const prevConfig = config
    config = nextConfig
    if (nextConfig.maxCacheEntries !== prevConfig.maxCacheEntries) {
      cache.setMaxEntries(nextConfig.maxCacheEntries)
    }

    const cacheKeyChanged = !Object.is(nextConfig.cacheKey, committedCacheKey)
    const enabledChanged = nextConfig.enabled !== prevConfig.enabled
    const minQueryChanged =
      nextConfig.minQueryLength !== prevConfig.minQueryLength
    const normalizedQueryChanged =
      nextConfig.trimQuery !== prevConfig.trimQuery &&
      normalizeQuery(snapshot.inputValue, prevConfig.trimQuery) !==
        normalizeQuery(snapshot.inputValue, nextConfig.trimQuery)
    const belowMinQuery =
      normalizeQuery(snapshot.inputValue).length < nextConfig.minQueryLength

    if (cacheKeyChanged) {
      cancelAllPending()
      cacheGeneration += 1
      cache.clear()
      committedCacheKey = nextConfig.cacheKey
      const nextInput =
        enabledChanged && !nextConfig.enabled && nextConfig.resetQueryOnDisable
          ? nextConfig.initialQuery
          : snapshot.inputValue
      const resetSnap =
        nextInput === snapshot.inputValue
          ? getTenantResetSnapshot()
          : makeEmpty("idle", nextInput)
      tenantResetSnapshot = null
      publish(resetSnap)
    } else if (enabledChanged && !nextConfig.enabled) {
      cancelAllPending()
      const nextInput = nextConfig.resetQueryOnDisable
        ? nextConfig.initialQuery
        : snapshot.inputValue
      publish(settleDisabledSnapshot(nextInput))
    } else if (
      nextConfig.enabled &&
      (normalizedQueryChanged || (minQueryChanged && belowMinQuery))
    ) {
      cancelAllPending()
      if (belowMinQuery && !isCleanIdle(snapshot)) {
        publish(makeEmpty("idle", snapshot.inputValue))
      }
    }

    if (!nextConfig.enabled) {
      if (cacheKeyChanged || enabledChanged) {
        lastTriggerMode = "immediate"
      }
      pendingPropTransition = null
    } else if (cacheKeyChanged || enabledChanged) {
      lastTriggerMode = "immediate"
      pendingPropTransition = "immediate"
    } else if (minQueryChanged || normalizedQueryChanged) {
      pendingPropTransition = belowMinQuery ? null : lastTriggerMode
    }
  }

  const setInputValue = (
    nextValue: string,
    details?: FacetInputChangeDetails,
  ): void => {
    if (snapshot.inputValue === nextValue) return
    if (normalizeQuery(snapshot.inputValue) === normalizeQuery(nextValue)) {
      publish({ ...snapshot, inputValue: nextValue })
      return
    }

    const reason = details?.reason
    const nextMode: FetchTriggerMode =
      reason === "clear-button" ||
      reason === "escape" ||
      reason === "close-reset"
        ? "immediate"
        : "debounced"
    lastTriggerMode = nextMode
    const updated: AsyncFacetSnapshot<TItem, TCursor> = {
      ...snapshot,
      inputValue: nextValue,
    }
    snapshot = updated
    if (mounted) schedulePrimaryFetch(nextMode)
    if (snapshot === updated) notify()
  }

  const retry = (): void => {
    if (
      !mounted ||
      !config.enabled ||
      normalizeQuery(snapshot.inputValue).length < config.minQueryLength
    ) {
      return
    }
    lastTriggerMode = "force"
    schedulePrimaryFetch("force")
  }

  const loadMore = (): void => {
    if (
      !mounted ||
      !config.enabled ||
      loadMoreSlot.isInFlight() ||
      !snapshot.hasMore ||
      !canPaginate(snapshot) ||
      snapshot.isLoadingMore
    ) {
      return
    }

    const primaryRequestId = primarySlot.getRequestId()
    const startCacheGeneration = cacheGeneration
    const {
      activeQuery,
      activeRawQuery,
      nextCursor,
      pages: existingPages,
      totalCount: previousTotalCount,
    } = snapshot
    const request = loadMoreSlot.start(
      () => config.enabled && primarySlot.getRequestId() === primaryRequestId,
    )
    publish({ ...snapshot, isLoadingMore: true, loadMoreError: null })

    dispatchSlotFetch(
      request,
      {
        query: activeQuery,
        rawQuery: activeRawQuery,
        cursor: nextCursor ?? undefined,
        page: existingPages.length,
      },
      ({ items, hasMore, nextCursor: resolvedCursor, totalCount }) => {
        if (!canPaginate(snapshot)) return
        commitAcceptedPages(
          activeQuery,
          activeRawQuery,
          {
            pages: Object.freeze([...existingPages, items]),
            hasMore,
            nextCursor: resolvedCursor,
            totalCount: totalCount ?? previousTotalCount,
          },
          startCacheGeneration,
        )
      },
      (error) => {
        if (!canPaginate(snapshot)) return
        publish({ ...snapshot, isLoadingMore: false, loadMoreError: error })
      },
    )
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: (requestedCacheKey: AsyncFacetCacheKey) =>
      Object.is(requestedCacheKey, committedCacheKey)
        ? snapshot
        : getTenantResetSnapshot(),
    getServerSnapshot: () => initialServerSnapshot,
    syncOptions,
    mount() {
      mounted = true
      pendingPropTransition = null
      schedulePrimaryFetch("immediate")
      return () => {
        mounted = false
        cancelAllPending()
      }
    },
    flushPendingPropTransition() {
      if (!mounted || pendingPropTransition === null) return
      const mode = pendingPropTransition
      pendingPropTransition = null
      schedulePrimaryFetch(mode)
    },
    setInputValue,
    retry,
    loadMore,
    retryLoadMore: loadMore,
    clearCache: () => {
      cacheGeneration += 1
      cache.clear()
    },
  }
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
  const config = resolveConfig(options)
  const [store] = useState(() => createAsyncFacetStore<TItem, TCursor>(config))

  const getSnapshot = useCallback(
    () => store.getSnapshot(config.cacheKey),
    [store, config.cacheKey],
  )
  const snapshot = useSyncExternalStore(
    store.subscribe,
    getSnapshot,
    store.getServerSnapshot,
  )

  useIsomorphicLayoutEffect(() => {
    store.syncOptions(config)
  })

  useEffect(() => store.mount(), [store])

  useEffect(() => {
    store.flushPendingPropTransition()
  }, [
    store,
    config.enabled,
    config.cacheKey,
    config.minQueryLength,
    config.trimQuery,
  ])

  const query = config.trimQuery
    ? snapshot.inputValue.trim()
    : snapshot.inputValue
  const items = useMemo(
    () => buildFacetCollectionFromPages(snapshot.pages),
    [snapshot.pages],
  )
  const data = useMemo<AsyncFacetData<TItem>>(
    () => ({
      items,
      inputValue: snapshot.inputValue,
      isLoading:
        snapshot.status === "loading" || snapshot.status === "refetching",
      error: snapshot.error,
      hasMore: snapshot.hasMore,
      isLoadingMore: snapshot.isLoadingMore,
      loadMoreError: snapshot.loadMoreError,
      totalCount: snapshot.totalCount,
    }),
    [items, snapshot],
  )

  const filterProps = useMemo<AsyncFacetFilterProps<TItem>>(
    () => ({
      filter: null,
      ...data,
      onInputValueChange: store.setInputValue,
      onRetry: store.retry,
      onLoadMore: store.loadMore,
      onRetryLoadMore: store.retryLoadMore,
    }),
    [store, data],
  )

  return useMemo<UseAsyncFacetItemsResult<TItem, TCursor>>(
    () => ({
      status: snapshot.status,
      ...data,
      query,
      setInputValue: store.setInputValue,
      isInitialLoading: snapshot.status === "loading",
      isRefetching: snapshot.status === "refetching",
      retry: store.retry,
      nextCursor: snapshot.nextCursor,
      loadMore: store.loadMore,
      retryLoadMore: store.retryLoadMore,
      clearCache: store.clearCache,
      filterProps,
    }),
    [store, snapshot, data, query, filterProps],
  )
}
