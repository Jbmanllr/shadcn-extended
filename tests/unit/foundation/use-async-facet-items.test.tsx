import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  createAsyncFacetCache,
  createInitialAsyncFacetState,
  isAsyncFacetAbortError,
  normalizeAsyncFacetPage,
  normalizeAsyncFacetQuery,
  reduceAsyncFacetState,
  useAsyncFacetItems,
  type AsyncFacetFetchParams,
  type AsyncFacetFetcher,
  type AsyncFacetFilterProps,
  type AsyncFacetPage,
  type AsyncFacetStatus,
  type UseAsyncFacetItemsOptions,
  type UseAsyncFacetItemsResult,
} from "@/hooks/use-async-facet-items"
import type { FacetGroup, FacetOption } from "@/lib/facet-items"

function makeOption(id: string): FacetOption<string> {
  return { value: id, label: `Label ${id}` }
}

function makeGroupedPage(
  groupValue: string,
  ids: readonly string[],
  nextCursor?: string | null,
): AsyncFacetPage<FacetOption<string>, string> {
  const groups: readonly FacetGroup<FacetOption<string>>[] = [
    {
      value: groupValue,
      label: `Group ${groupValue}`,
      items: ids.map(makeOption),
    },
  ]
  return {
    items: groups,
    nextCursor: nextCursor ?? null,
    hasMore: nextCursor != null,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("normalizeAsyncFacetQuery & isAsyncFacetAbortError", () => {
  it("trims whitespace when trimQuery is true (default) and preserves raw input when false", () => {
    expect(normalizeAsyncFacetQuery("  react  ")).toBe("react")
    expect(normalizeAsyncFacetQuery("   ")).toBe("")
    expect(normalizeAsyncFacetQuery("  react  ", true)).toBe("react")
    expect(normalizeAsyncFacetQuery("  react  ", false)).toBe("  react  ")
  })

  it("identifies DOMException and Error AbortError instances while rejecting non-abort errors", () => {
    expect(
      isAsyncFacetAbortError(new DOMException("Aborted", "AbortError")),
    ).toBe(true)

    const customAbort = new Error("Request cancelled")
    customAbort.name = "AbortError"
    expect(isAsyncFacetAbortError(customAbort)).toBe(true)
    expect(isAsyncFacetAbortError({ name: "AbortError" })).toBe(true)

    expect(isAsyncFacetAbortError(new Error("Network down"))).toBe(false)
    expect(isAsyncFacetAbortError(new TypeError("Failed to fetch"))).toBe(false)
    expect(isAsyncFacetAbortError("AbortError")).toBe(false)
    expect(isAsyncFacetAbortError(null)).toBe(false)
    expect(isAsyncFacetAbortError(undefined)).toBe(false)
  })
})

describe("normalizeAsyncFacetPage", () => {
  it("normalizes AsyncFacetPage objects and plain flat/grouped arrays consistently", () => {
    const pageObj = normalizeAsyncFacetPage<FacetOption<string>, string>({
      items: [makeOption("a"), makeOption("b")],
      nextCursor: "cursor-2",
      totalCount: 42,
    })
    expect(pageObj.items).toHaveLength(2)
    expect(pageObj.nextCursor).toBe("cursor-2")
    expect(pageObj.hasMore).toBe(true)
    expect(pageObj.totalCount).toBe(42)

    const explicitNoMore = normalizeAsyncFacetPage<FacetOption<string>, string>(
      {
        items: [makeOption("a")],
        nextCursor: "ignored-cursor",
        hasMore: false,
      },
    )
    expect(explicitNoMore.hasMore).toBe(false)
    expect(explicitNoMore.nextCursor).toBe("ignored-cursor")

    const pageOnlyPagination = normalizeAsyncFacetPage<
      FacetOption<string>,
      number
    >({
      items: [makeOption("a")],
      hasMore: true,
    })
    expect(pageOnlyPagination.hasMore).toBe(true)
    expect(pageOnlyPagination.nextCursor).toBeNull()

    const flatArray = normalizeAsyncFacetPage<FacetOption<string>, string>([
      makeOption("x"),
    ])
    expect(flatArray.items).toHaveLength(1)
    expect(flatArray.hasMore).toBe(false)
    expect(flatArray.nextCursor).toBeNull()
    expect(flatArray.totalCount).toBeUndefined()

    const groupedArray = normalizeAsyncFacetPage<FacetOption<string>, string>([
      { value: "g1", label: "G1", items: [makeOption("g1-a")] },
    ])
    expect(groupedArray.items).toHaveLength(1)
    expect(groupedArray.hasMore).toBe(false)
  })
})

describe("createAsyncFacetCache (per-instance LRU eviction & TTL)", () => {
  it("evicts least-recently-used entries, promotes hits, and supports clear and zero capacity", () => {
    const cache = createAsyncFacetCache<FacetOption<string>, string>({
      maxEntries: 2,
    })
    const entryA = {
      pages: [[makeOption("a")]] as const,
      hasMore: false,
      nextCursor: null,
      totalCount: 1,
      cachedAt: 1_000,
    }
    const entryB = {
      pages: [[makeOption("b")]] as const,
      hasMore: false,
      nextCursor: null,
      totalCount: 1,
      cachedAt: 1_100,
    }
    const entryC = {
      pages: [[makeOption("c")]] as const,
      hasMore: false,
      nextCursor: null,
      totalCount: 1,
      cachedAt: 1_200,
    }

    cache.set("a", entryA)
    cache.set("b", entryB)
    expect(cache.size()).toBe(2)

    // Reading "a" promotes it to MRU so "b" is evicted next
    expect(cache.get("a")).toBe(entryA)
    cache.set("c", entryC)

    expect(cache.size()).toBe(2)
    expect(cache.get("b")).toBeUndefined()
    expect(cache.get("a")).toBe(entryA)
    expect(cache.get("c")).toBe(entryC)

    // Shrinking maxEntries trims oldest entries
    cache.setMaxEntries(1)
    expect(cache.size()).toBe(1)
    expect(cache.get("a")).toBeUndefined()
    expect(cache.get("c")).toBe(entryC)

    cache.clear()
    expect(cache.size()).toBe(0)
    expect(cache.get("c")).toBeUndefined()

    // Zero capacity disables caching
    const disabledCache = createAsyncFacetCache<FacetOption<string>, string>({
      maxEntries: 0,
    })
    disabledCache.set("a", entryA)
    expect(disabledCache.size()).toBe(0)
    expect(disabledCache.get("a")).toBeUndefined()
  })

  it("evaluates TTL freshness boundaries accurately and isolates separate cache instances", () => {
    const cache1 = createAsyncFacetCache<FacetOption<string>, string>({
      maxEntries: 10,
    })
    const cache2 = createAsyncFacetCache<FacetOption<string>, string>({
      maxEntries: 10,
    })

    const entry = {
      pages: [[makeOption("a")]] as const,
      hasMore: false,
      nextCursor: null,
      totalCount: 1,
      cachedAt: 10_000,
    }
    cache1.set("alpha", entry)

    expect(cache1.get("alpha")).toBe(entry)
    expect(cache2.get("alpha")).toBeUndefined()

    expect(cache1.isFresh(entry, 30_000, 10_000)).toBe(true)
    expect(cache1.isFresh(entry, 30_000, 39_999)).toBe(true)
    expect(cache1.isFresh(entry, 30_000, 40_000)).toBe(false)
    expect(cache1.isFresh(entry, 0, 10_000)).toBe(false)
    expect(cache1.isFresh(entry, Number.POSITIVE_INFINITY, 999_999_999)).toBe(
      true,
    )
  })
})

describe("reduceAsyncFacetState (discriminated state transitions)", () => {
  it("transitions cleanly across idle, loading, success, refetching, empty, error, and isolated loadMoreError", () => {
    const initial = createInitialAsyncFacetState<FacetOption<string>, string>()
    expect(initial.status).toBe("idle")
    expect(initial.pages).toEqual([])
    expect(initial.error).toBeNull()
    expect(initial.loadMoreError).toBeNull()

    // Initial primary fetch -> loading
    const loading = reduceAsyncFacetState(initial, {
      type: "FETCH_START",
      query: "re",
      rawQuery: "re",
      keepPreviousData: true,
    })
    expect(loading.status).toBe("loading")
    expect(loading.pages).toEqual([])

    // Page 0 success with hasMore
    const loaded = reduceAsyncFacetState(loading, {
      type: "FETCH_SUCCESS",
      query: "re",
      rawQuery: "re",
      pages: [[makeOption("a"), makeOption("b")]],
      itemCount: 2,
      hasMore: true,
      nextCursor: "c2",
      totalCount: 5,
    })
    expect(loaded.status).toBe("success")
    expect(loaded.hasMore).toBe(true)
    expect(loaded.nextCursor).toBe("c2")
    expect(loaded.totalCount).toBe(5)

    // Subsequent fetch with keepPreviousData=true -> refetching preserving pages
    const refetching = reduceAsyncFacetState(loaded, {
      type: "FETCH_START",
      query: "rea",
      rawQuery: "rea",
      keepPreviousData: true,
    })
    expect(refetching.status).toBe("refetching")
    expect(refetching.pages).toBe(loaded.pages)
    expect(refetching.isLoadingMore).toBe(false)
    expect(refetching.loadMoreError).toBeNull()

    // Refetch error with keepPreviousData=true -> non-destructive error preserving pages
    const networkErr = new Error("503")
    const nonDestructiveErr = reduceAsyncFacetState(refetching, {
      type: "FETCH_ERROR",
      error: networkErr,
      keepPreviousData: true,
    })
    expect(nonDestructiveErr.status).toBe("error")
    expect(nonDestructiveErr.error).toBe(networkErr)
    expect(nonDestructiveErr.pages).toBe(loaded.pages)

    // Refetch with keepPreviousData=false -> loading with empty pages
    const cleanLoading = reduceAsyncFacetState(loaded, {
      type: "FETCH_START",
      query: "zzz",
      rawQuery: "zzz",
      keepPreviousData: false,
    })
    expect(cleanLoading.status).toBe("loading")
    expect(cleanLoading.pages).toEqual([])

    // Empty result -> status "empty"
    const emptyState = reduceAsyncFacetState(cleanLoading, {
      type: "FETCH_SUCCESS",
      query: "zzz",
      rawQuery: "zzz",
      pages: [[]],
      itemCount: 0,
      hasMore: false,
      nextCursor: null,
      totalCount: 0,
    })
    expect(emptyState.status).toBe("empty")
    expect(emptyState.totalCount).toBe(0)

    // Load more start -> status stays "success"
    const loadingMore = reduceAsyncFacetState(loaded, {
      type: "LOAD_MORE_START",
    })
    expect(loadingMore.status).toBe("success")
    expect(loadingMore.isLoadingMore).toBe(true)
    expect(loadingMore.loadMoreError).toBeNull()
    expect(loadingMore.pages).toBe(loaded.pages)

    // Load more failure -> isolated loadMoreError, status stays "success", pages intact, cursor preserved
    const page2Err = new Error("Page 2 timeout")
    const loadMoreFailed = reduceAsyncFacetState(loadingMore, {
      type: "LOAD_MORE_ERROR",
      error: page2Err,
    })
    expect(loadMoreFailed.status).toBe("success")
    expect(loadMoreFailed.error).toBeNull()
    expect(loadMoreFailed.isLoadingMore).toBe(false)
    expect(loadMoreFailed.loadMoreError).toBe(page2Err)
    expect(loadMoreFailed.pages).toBe(loaded.pages)
    expect(loadMoreFailed.hasMore).toBe(true)
    expect(loadMoreFailed.nextCursor).toBe("c2")

    // Load more retry success -> appends page 1 and clears loadMoreError
    const page2Loaded = reduceAsyncFacetState(loadMoreFailed, {
      type: "LOAD_MORE_SUCCESS",
      pageItems: [makeOption("c")],
      hasMore: false,
      nextCursor: null,
      totalCount: 3,
      totalItemCount: 3,
    })
    expect(page2Loaded.status).toBe("success")
    expect(page2Loaded.isLoadingMore).toBe(false)
    expect(page2Loaded.loadMoreError).toBeNull()
    expect(page2Loaded.pages).toHaveLength(2)
    expect(page2Loaded.hasMore).toBe(false)
    expect(page2Loaded.nextCursor).toBeNull()
    expect(page2Loaded.totalCount).toBe(3)

    // Disabling while refetching restores stable status without wiping pages
    const settledDisabled = reduceAsyncFacetState(refetching, {
      type: "DISABLE",
    })
    expect(settledDisabled.status).toBe("success")
    expect(settledDisabled.pages).toBe(loaded.pages)
    expect(settledDisabled.isLoadingMore).toBe(false)

    // Resetting to idle (e.g. below minQueryLength) clears pages
    const resetIdle = reduceAsyncFacetState(page2Loaded, {
      type: "RESET_IDLE",
    })
    expect(resetIdle.status).toBe("idle")
    expect(resetIdle.pages).toEqual([])
    expect(resetIdle.hasMore).toBe(false)
  })
})

function AsyncFacetSsrProbe({
  options,
  onResult,
}: {
  readonly options: UseAsyncFacetItemsOptions<FacetOption<string>, string>
  readonly onResult?: (
    result: UseAsyncFacetItemsResult<FacetOption<string>, string>,
  ) => void
}) {
  const result = useAsyncFacetItems(options)
  onResult?.(result)

  return (
    <div
      data-status={result.status}
      data-size={result.items.size}
      data-query={result.query}
      data-input={result.inputValue}
      data-loading={String(result.isLoading)}
      data-has-more={String(result.hasMore)}
      data-filter-null={String(result.filterProps.filter === null)}
    />
  )
}

describe("useAsyncFacetItems SSR safety (zero server fetches & zero shared state)", () => {
  it("renders deterministically on the server with zero fetcher calls and isolated instances", () => {
    const fetcher = vi.fn<AsyncFacetFetcher<FacetOption<string>, string>>(
      async () => makeGroupedPage("g1", ["a", "b"], "c2"),
    )

    let firstResult:
      UseAsyncFacetItemsResult<FacetOption<string>, string> | undefined
    const html1 = renderToString(
      <AsyncFacetSsrProbe
        options={{
          fetcher,
          enabled: true,
          initialQuery: "  hello  ",
          trimQuery: true,
        }}
        onResult={(res) => {
          firstResult = res
        }}
      />,
    )

    let secondResult:
      UseAsyncFacetItemsResult<FacetOption<string>, string> | undefined
    const html2 = renderToString(
      <AsyncFacetSsrProbe
        options={{
          fetcher,
          enabled: true,
          initialQuery: "  hello  ",
          trimQuery: true,
        }}
        onResult={(res) => {
          secondResult = res
        }}
      />,
    )

    expect(fetcher).not.toHaveBeenCalled()
    expect(html1).toBe(html2)
    expect(html1).toContain('data-status="idle"')
    expect(html1).toContain('data-size="0"')
    expect(html1).toContain('data-query="hello"')
    expect(html1).toContain('data-input="  hello  "')
    expect(html1).toContain('data-loading="false"')
    expect(html1).toContain('data-has-more="false"')
    expect(html1).toContain('data-filter-null="true"')

    expect(firstResult).toBeDefined()
    expect(secondResult).toBeDefined()
    expect(firstResult?.filterProps.items.size).toBe(0)
    expect(firstResult?.filterProps.error).toBeNull()
    expect(firstResult?.filterProps.loadMoreError).toBeNull()
    expect(firstResult?.filterProps.totalCount).toBeUndefined()
    expect(firstResult?.nextCursor).toBeNull()
  })

  it("clamps invalid negative or non-finite tuning options safely with dev warnings", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const fetcher = vi.fn<AsyncFacetFetcher<FacetOption<string>, string>>(
      async () => [],
    )

    const html = renderToString(
      <AsyncFacetSsrProbe
        options={{
          fetcher,
          debounceMs: -50,
          minQueryLength: Number.NaN,
          maxCacheEntries: -3,
          cacheTtlMs: -100,
        }}
      />,
    )

    expect(html).toContain('data-status="idle"')
    expect(fetcher).not.toHaveBeenCalled()
    expect(warnSpy).toHaveBeenCalledTimes(4)
  })
})

export type _AsyncFacetContractSmoke = [
  AsyncFacetPage<FacetOption<string>, string>,
  AsyncFacetFetchParams<string>,
  AsyncFacetFetcher<FacetOption<string>, string>,
  AsyncFacetStatus,
  UseAsyncFacetItemsOptions<FacetOption<string>, string>,
  UseAsyncFacetItemsResult<FacetOption<string>, string>,
  AsyncFacetFilterProps<FacetOption<string>>,
]
