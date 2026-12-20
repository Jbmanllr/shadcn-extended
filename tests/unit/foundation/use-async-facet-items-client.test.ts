// @vitest-environment jsdom
import {
  act,
  createElement,
  StrictMode,
  useLayoutEffect,
  useState,
} from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  useAsyncFacetItems,
  type AsyncFacetFetchParams,
  type AsyncFacetFetchResult,
  type AsyncFacetFetcher,
  type AsyncFacetFilterProps,
  type UseAsyncFacetItemsOptions,
  type UseAsyncFacetItemsResult,
} from "@/hooks/use-async-facet-items"
import type {
  FacetGroup,
  FacetInputChangeReason,
  FacetOption,
} from "@/lib/facet-items"
import { createTestRoot, renderHook } from "../../setup/react-client"

interface Deferred<T> {
  readonly promise: Promise<T>
  readonly resolve: (value: T) => void
  readonly reject: (reason?: unknown) => void
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeOption(
  value: string,
  label = `Label ${value}`,
): FacetOption<string> {
  return { value, label }
}

function formatError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message
  }
  return error != null ? String(error) : ""
}

function renderAsyncHook(
  initialOptions: UseAsyncFacetItemsOptions<FacetOption<string>, string>,
  { strict = false }: { readonly strict?: boolean } = {},
) {
  const root = createTestRoot()
  let current!: UseAsyncFacetItemsResult<FacetOption<string>, string>

  function Host({
    options,
  }: {
    readonly options: UseAsyncFacetItemsOptions<FacetOption<string>, string>
  }) {
    current = useAsyncFacetItems(options)
    return null
  }

  function rerender(
    options: UseAsyncFacetItemsOptions<FacetOption<string>, string>,
  ) {
    const node = createElement(Host, { options })
    root.render(strict ? createElement(StrictMode, null, node) : node)
  }

  rerender(initialOptions)
  return {
    get current() {
      return current
    },
    rerender,
    unmount: root.unmount,
    input(value: string, reason: FacetInputChangeReason = "input-change") {
      act(() => current.filterProps.onInputValueChange(value, { reason }))
    },
    async inputAsync(
      value: string,
      reason: FacetInputChangeReason = "input-change",
    ) {
      await act(async () =>
        current.filterProps.onInputValueChange(value, { reason }),
      )
    },
  }
}

async function flushMicrotasks(): Promise<void> {
  await act(async () => {})
}

async function advanceTimers(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it("recovers from synchronous query and pagination failures with a single retry per page", async () => {
  const initialError = new Error("Initial page failed")
  const nextError = new Error("Next page failed")
  const fetcher = vi
    .fn(({ page }: AsyncFacetFetchParams<string>) => ({
      items: [{ value: String(page), label: "Page " + page }],
      nextCursor: page === 0 ? "next" : null,
    }))
    .mockImplementationOnce(() => {
      throw initialError
    })

  const hook = renderHook(
    () => useAsyncFacetItems({ initialQuery: "Q", fetcher }),
    undefined,
  )
  await flushMicrotasks()
  expect(hook.current.status).toBe("error")
  expect(hook.current.error).toBe(initialError)
  await act(async () => hook.current.retry())
  expect(hook.current.status).toBe("success")
  expect(hook.current.error).toBeNull()
  expect(hook.current.hasMore).toBe(true)

  fetcher.mockImplementationOnce(() => {
    throw nextError
  })
  await act(async () => {
    hook.current.loadMore()
    hook.current.loadMore()
  })
  expect(hook.current.status).toBe("success")
  expect(hook.current.items.size).toBe(1)
  expect(hook.current.loadMoreError).toBe(nextError)
  expect(hook.current.isLoadingMore).toBe(false)
  await act(async () => hook.current.retryLoadMore())
  expect(hook.current.loadMoreError).toBeNull()
  expect(hook.current.hasMore).toBe(false)
  expect(hook.current.items.size).toBe(2)
  expect(
    fetcher.mock.calls.map(([{ page, cursor, query }]) => [
      page,
      cursor,
      query,
    ]),
  ).toEqual([
    [0, undefined, "Q"],
    [0, undefined, "Q"],
    [1, "next", "Q"],
    [1, "next", "Q"],
  ])
})

describe("useAsyncFacetItems (<StrictMode> client lifecycle)", () => {
  it("survives StrictMode initial open, debounces typing, ignores whitespace-only edits, and bypasses debounce on clear-button and retry", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    const calls: AsyncFacetFetchParams<string>[] = []
    const fetcher: AsyncFacetFetcher<FacetOption<string>, string> = async (
      params,
    ) => {
      calls.push(params)
      return {
        items: [makeOption(`${params.query || "all"}-1`)],
        hasMore: false,
      }
    }

    const hook = renderAsyncHook(
      { fetcher, debounceMs: 80, maxCacheEntries: 0, trimQuery: true },
      { strict: true },
    )

    await flushMicrotasks()
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.values).toEqual(["all-1"])

    const initialCallCount = calls.length
    expect(initialCallCount).toBeGreaterThanOrEqual(1)

    hook.input("r")
    await advanceTimers(25)
    hook.input("re")
    await advanceTimers(79)
    expect(calls.length).toBe(initialCallCount)

    await advanceTimers(1)
    expect(calls.length).toBe(initialCallCount + 1)
    expect(hook.current.items.values).toEqual(["re-1"])
    expect(calls.at(-1)?.query).toBe("re")

    const afterReCalls = calls.length
    hook.input("  re  ")
    await advanceTimers(80)
    expect(calls.length).toBe(afterReCalls)
    expect(hook.current.query).toBe("re")

    const callsBeforeClear = calls.length
    await hook.inputAsync("", "clear-button")
    expect(calls.length).toBe(callsBeforeClear + 1)
    expect(calls.at(-1)?.query).toBe("")
    expect(hook.current.items.values).toEqual(["all-1"])

    const callsBeforeRetry = calls.length
    await act(async () => hook.current.filterProps.onRetry())
    expect(calls.length).toBe(callsBeforeRetry + 1)
    expect(hook.current.status).toBe("success")
  })

  it("drops stale out-of-order responses and hook-aborted AbortError silently, while surfacing active non-aborted AbortError and recovering via retry()", async () => {
    const deferredByQuery = new Map<
      string,
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>>[]
    >()
    const signals: AbortSignal[] = []

    const fetcher: AsyncFacetFetcher<FacetOption<string>, string> = (
      params,
    ) => {
      signals.push(params.signal)
      const deferred =
        createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
      const queue = deferredByQuery.get(params.query) ?? []
      queue.push(deferred)
      deferredByQuery.set(params.query, queue)
      return deferred.promise
    }

    const hook = renderAsyncHook(
      { fetcher, debounceMs: 0, maxCacheEntries: 0 },
      { strict: true },
    )

    expect(hook.current.status).toBe("loading")
    const initialRequests = deferredByQuery.get("") ?? []
    expect(initialRequests.length).toBeGreaterThanOrEqual(2)
    expect(signals.length).toBeGreaterThanOrEqual(2)
    expect(signals[0]?.aborted).toBe(true)

    await act(async () => {
      initialRequests[0]?.reject(new DOMException("Aborted", "AbortError"))
      initialRequests.at(-1)?.resolve({ items: [makeOption("init")] })
    })
    expect(hook.current.items.values).toEqual(["init"])

    hook.input("slow")
    expect(hook.current.status).toBe("refetching")
    const slowDeferred = deferredByQuery.get("slow")?.at(-1)
    const slowSignal = signals.at(-1)
    expect(slowDeferred).toBeDefined()

    hook.input("fast")
    expect(slowSignal?.aborted).toBe(true)
    const fastDeferred = deferredByQuery.get("fast")?.at(-1)
    expect(fastDeferred).toBeDefined()

    await act(async () =>
      fastDeferred?.resolve({ items: [makeOption("fast-item")] }),
    )
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.values).toEqual(["fast-item"])

    await act(async () =>
      slowDeferred?.resolve({ items: [makeOption("stale-slow-item")] }),
    )
    expect(hook.current.items.values).toEqual(["fast-item"])
    expect(hook.current.status).toBe("success")

    hook.input("slow-err")
    const slowErrDeferred = deferredByQuery.get("slow-err")?.at(-1)
    expect(slowErrDeferred).toBeDefined()

    hook.input("fast-2")
    const fast2Deferred = deferredByQuery.get("fast-2")?.at(-1)
    await act(async () =>
      fast2Deferred?.resolve({ items: [makeOption("fast-2-item")] }),
    )
    expect(hook.current.items.values).toEqual(["fast-2-item"])

    await act(async () =>
      slowErrDeferred?.reject(new Error("Stale late failure")),
    )
    expect(hook.current.status).toBe("success")
    expect(formatError(hook.current.error)).toBe("")
    expect(hook.current.items.values).toEqual(["fast-2-item"])

    // Active non-aborted request rejecting with its own AbortError (e.g. AbortSignal.timeout())
    // must transition to "error" and allow retry() to recover cleanly.
    hook.input("aborted-req")
    const abortDeferred = deferredByQuery.get("aborted-req")?.at(-1)
    const abortSignal = signals.at(-1)
    expect(abortSignal?.aborted).toBe(false)
    await act(async () =>
      abortDeferred?.reject(
        new DOMException("Request timed out", "AbortError"),
      ),
    )
    expect(hook.current.status).toBe("error")
    expect(formatError(hook.current.error)).toBe("Request timed out")

    act(() => hook.current.filterProps.onRetry())
    const retryDeferred = deferredByQuery.get("aborted-req")?.at(-1)
    expect(retryDeferred).not.toBe(abortDeferred)
    await act(async () =>
      retryDeferred?.resolve({ items: [makeOption("recovered-after-abort")] }),
    )
    expect(hook.current.status).toBe("success")
    expect(formatError(hook.current.error)).toBe("")
    expect(hook.current.items.values).toEqual(["recovered-after-abort"])
  })

  it("keeps inline fetcher closures stable and preserves filterProps reference across unrelated parent re-renders", async () => {
    const fetchSpy = vi.fn(async (query: string) => [
      makeOption(`${query || "root"}-1`),
    ])
    const capturedFilterProps: AsyncFacetFilterProps<FacetOption<string>>[] = []
    let latestResult!: UseAsyncFacetItemsResult<FacetOption<string>, string>
    let bumpTick!: () => void
    let renderedTick = 0

    function InlineParent() {
      const [tick, setTick] = useState(0)
      renderedTick = tick
      bumpTick = () => setTick((n) => n + 1)
      const result = useAsyncFacetItems<FacetOption<string>, string>({
        fetcher: ({ query }) => fetchSpy(query),
        debounceMs: 0,
      })
      latestResult = result
      capturedFilterProps.push(result.filterProps)
      return null
    }

    const root = createTestRoot()
    root.render(createElement(InlineParent))
    await flushMicrotasks()

    expect(latestResult.status).toBe("success")
    expect(latestResult.items.values).toEqual(["root-1"])
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    const settledPropsRef = capturedFilterProps.at(-1)
    expect(settledPropsRef).toBeDefined()

    act(() => bumpTick())
    act(() => bumpTick())
    expect(renderedTick).toBe(2)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(capturedFilterProps.at(-1)).toBe(settledPropsRef)
  })

  it("supports SWR keepPreviousData (refetching + non-destructive error) vs keepPreviousData=false and empty status", async () => {
    let shouldFail = false
    const pendingByQuery = new Map<
      string,
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>>
    >()

    const fetcher: AsyncFacetFetcher<FacetOption<string>, string> = ({
      query,
    }) => {
      if (shouldFail) return Promise.reject(new Error("Upstream 503"))
      const d =
        createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
      pendingByQuery.set(query, d)
      return d.promise
    }

    const swrHook = renderAsyncHook({
      fetcher,
      debounceMs: 0,
      keepPreviousData: true,
      maxCacheEntries: 0,
    })

    expect(swrHook.current.status).toBe("loading")
    expect(swrHook.current.isInitialLoading).toBe(true)

    await act(async () =>
      pendingByQuery.get("")?.resolve({ items: [makeOption("alpha")] }),
    )
    expect(swrHook.current.status).toBe("success")
    expect(swrHook.current.items.values).toEqual(["alpha"])

    swrHook.input("beta")
    expect(swrHook.current.status).toBe("refetching")
    expect(swrHook.current.isRefetching).toBe(true)
    expect(swrHook.current.isInitialLoading).toBe(false)
    expect(swrHook.current.items.values).toEqual(["alpha"])

    await act(async () => pendingByQuery.get("beta")?.resolve({ items: [] }))
    expect(swrHook.current.status).toBe("empty")
    expect(swrHook.current.items.size).toBe(0)

    swrHook.input("gamma")
    await act(async () =>
      pendingByQuery.get("gamma")?.resolve({ items: [makeOption("gamma-1")] }),
    )
    expect(swrHook.current.status).toBe("success")

    shouldFail = true
    await swrHook.inputAsync("broken")
    expect(swrHook.current.status).toBe("error")
    expect(formatError(swrHook.current.error)).toBe("Upstream 503")
    expect(swrHook.current.items.values).toEqual(["gamma-1"])

    shouldFail = false
    act(() => swrHook.current.filterProps.onRetry())
    expect(swrHook.current.status).toBe("refetching")
    await act(async () =>
      pendingByQuery.get("broken")?.resolve({ items: [makeOption("fixed-1")] }),
    )
    expect(swrHook.current.status).toBe("success")
    expect(swrHook.current.items.values).toEqual(["fixed-1"])
    expect(formatError(swrHook.current.error)).toBe("")

    const noSwrPending = new Map<
      string,
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>>
    >()
    const noSwrHook = renderAsyncHook({
      debounceMs: 0,
      keepPreviousData: false,
      maxCacheEntries: 0,
      fetcher: ({ query }) => {
        const d =
          createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
        noSwrPending.set(query, d)
        return d.promise
      },
    })

    await act(async () =>
      noSwrPending.get("")?.resolve({ items: [makeOption("first")] }),
    )
    expect(noSwrHook.current.items.values).toEqual(["first"])

    noSwrHook.input("next")
    expect(noSwrHook.current.status).toBe("loading")
    expect(noSwrHook.current.items.size).toBe(0)

    await act(async () =>
      noSwrPending.get("next")?.reject(new Error("Hard fail")),
    )
    expect(noSwrHook.current.status).toBe("error")
    expect(noSwrHook.current.items.size).toBe(0)
  })

  it("serves fresh per-instance LRU cache hits, revalidates after TTL, invalidates on cacheKey/clearCache, and isolates instances", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    let callCountA = 0
    let callCountB = 0
    let facetA!: UseAsyncFacetItemsResult<FacetOption<string>, string>
    let facetB!: UseAsyncFacetItemsResult<FacetOption<string>, string>
    let switchOrg!: () => void

    function CacheTestApp() {
      const [cacheKey, setCacheKey] = useState("org-1")
      switchOrg = () => setCacheKey("org-2")
      facetA = useAsyncFacetItems({
        cacheKey,
        debounceMs: 0,
        cacheTtlMs: 90,
        fetcher: async ({ query }) => {
          callCountA += 1
          return [makeOption(`${cacheKey}-${query || "all"}-${callCountA}`)]
        },
      })
      facetB = useAsyncFacetItems({
        debounceMs: 0,
        cacheTtlMs: 30_000,
        fetcher: async ({ query }) => {
          callCountB += 1
          return [makeOption(`b-${query || "all"}-${callCountB}`)]
        },
      })
      return null
    }

    const root = createTestRoot()
    root.render(createElement(CacheTestApp))
    await flushMicrotasks()

    expect(facetA.items.values).toEqual(["org-1-all-1"])
    expect(facetB.items.values).toEqual(["b-all-1"])
    expect(callCountA).toBe(1)
    expect(callCountB).toBe(1)

    await act(async () =>
      facetA.filterProps.onInputValueChange("x", { reason: "input-change" }),
    )
    expect(facetA.items.values).toEqual(["org-1-x-2"])
    expect(callCountA).toBe(2)

    await act(async () =>
      facetA.filterProps.onInputValueChange("", { reason: "clear-button" }),
    )
    expect(facetA.items.values).toEqual(["org-1-all-1"])
    expect(callCountA).toBe(2)

    vi.advanceTimersByTime(90)
    await act(async () =>
      facetA.filterProps.onInputValueChange("x", { reason: "input-change" }),
    )
    expect(facetA.items.values).toEqual(["org-1-x-3"])
    expect(callCountA).toBe(3)

    await act(async () => switchOrg())
    expect(facetA.items.values).toEqual(["org-2-x-4"])
    expect(callCountA).toBe(4)
    expect(callCountB).toBe(1)

    await act(async () =>
      facetA.filterProps.onInputValueChange("", { reason: "clear-button" }),
    )
    expect(facetA.items.values).toEqual(["org-2-all-5"])

    act(() => facetA.clearCache())
    await act(async () =>
      facetA.filterProps.onInputValueChange("x", { reason: "input-change" }),
    )
    expect(facetA.items.values).toEqual(["org-2-x-6"])
  })

  it("handles lazy open/close, minQueryLength, resetQueryOnDisable, and aborts in-flight requests on disable/unmount", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    const signals: AbortSignal[] = []
    const queries: string[] = []
    const fetcher: AsyncFacetFetcher<FacetOption<string>, string> = ({
      query,
      signal,
    }) => {
      queries.push(query)
      signals.push(signal)
      return createDeferred<
        AsyncFacetFetchResult<FacetOption<string>, string>
      >().promise
    }
    const baseOpts = {
      minQueryLength: 2,
      resetQueryOnDisable: true,
      debounceMs: 80,
      fetcher,
    }

    const hook = renderAsyncHook({ ...baseOpts, enabled: false })
    expect(hook.current.status).toBe("idle")
    expect(queries).toEqual([])

    hook.rerender({ ...baseOpts, enabled: true })
    await advanceTimers(80)
    expect(queries).toEqual([])
    expect(hook.current.status).toBe("idle")

    hook.input("a")
    await advanceTimers(80)
    expect(queries).toEqual([])

    hook.input("ab")
    await advanceTimers(80)
    expect(hook.current.status).toBe("loading")
    expect(queries).toEqual(["ab"])

    hook.rerender({ ...baseOpts, enabled: false })
    expect(signals[0]?.aborted).toBe(true)
    expect(hook.current.inputValue).toBe("")
    expect(hook.current.status).toBe("idle")

    hook.rerender({ ...baseOpts, enabled: true })
    hook.input("cd")
    await advanceTimers(80)
    expect(hook.current.status).toBe("loading")
    expect(queries).toEqual(["ab", "cd"])

    hook.unmount()
    expect(signals[1]?.aborted).toBe(true)

    const lazyOpenCalls: string[] = []
    const lazyFetcher: AsyncFacetFetcher<FacetOption<string>, string> = async ({
      query,
    }) => {
      lazyOpenCalls.push(query)
      return [makeOption("opened")]
    }
    const lazyHook = renderAsyncHook({
      enabled: false,
      debounceMs: 250,
      fetcher: lazyFetcher,
    })
    expect(lazyOpenCalls).toEqual([])

    lazyHook.rerender({
      enabled: true,
      debounceMs: 250,
      fetcher: lazyFetcher,
    })
    await flushMicrotasks()
    expect(lazyOpenCalls).toEqual([""])
    expect(lazyHook.current.items.values).toEqual(["opened"])
  })

  it("supports idempotent cursor/page pagination, grouped mergeFacetPages, isolated loadMoreError + retryLoadMore, and aborts in-flight loadMore on new query", async () => {
    const pageCalls: {
      query: string
      cursor: string | undefined
      page: number
    }[] = []
    const pageSignals: AbortSignal[] = []
    let failPage1 = true
    const page2Deferreds: Deferred<
      AsyncFacetFetchResult<FacetOption<string>, string>
    >[] = []

    const fetcher: AsyncFacetFetcher<FacetOption<string>, string> = async ({
      query,
      cursor,
      page,
      signal,
    }) => {
      pageCalls.push({ query, cursor, page })
      pageSignals.push(signal)

      if (query === "new") {
        return {
          items: [
            { value: "g-new", label: "New", items: [makeOption("new-1")] },
          ] as readonly FacetGroup<FacetOption<string>>[],
          nextCursor: null,
          hasMore: false,
          totalCount: 1,
        }
      }

      if (page === 0) {
        return {
          items: [
            {
              value: "g1",
              label: "Group 1",
              items: [makeOption("a"), makeOption("b")],
            },
          ] as readonly FacetGroup<FacetOption<string>>[],
          nextCursor: "cursor-p1",
          hasMore: true,
          totalCount: 5,
        }
      }

      if (page === 1) {
        if (failPage1) throw new Error("Page 1 network timeout")
        return {
          items: [
            {
              value: "g1",
              label: "Group 1",
              // "b" duplicates page 0 and must be deduplicated via mergeFacetPages
              items: [makeOption("b"), makeOption("c")],
            },
            { value: "g2", label: "Group 2", items: [makeOption("d")] },
          ] as readonly FacetGroup<FacetOption<string>>[],
          nextCursor: "cursor-p2",
          hasMore: true,
          totalCount: 5,
        }
      }

      const deferred =
        createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
      page2Deferreds.push(deferred)
      return deferred.promise
    }

    const hook = renderAsyncHook(
      { fetcher, debounceMs: 0, maxCacheEntries: 0 },
      { strict: true },
    )

    await flushMicrotasks()
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.isGrouped).toBe(true)
    expect(hook.current.items.values).toEqual(["a", "b"])
    expect(hook.current.hasMore).toBe(true)
    expect(hook.current.nextCursor).toBe("cursor-p1")
    expect(hook.current.totalCount).toBe(5)

    const callsBeforeLoadMore = pageCalls.length
    await act(async () => {
      hook.current.filterProps.onLoadMore()
      hook.current.filterProps.onLoadMore()
    })

    expect(formatError(hook.current.loadMoreError)).toBe(
      "Page 1 network timeout",
    )
    expect(hook.current.status).toBe("success")
    expect(formatError(hook.current.error)).toBe("")
    expect(hook.current.items.values).toEqual(["a", "b"])
    expect(hook.current.hasMore).toBe(true)
    expect(hook.current.nextCursor).toBe("cursor-p1")
    expect(hook.current.isLoadingMore).toBe(false)
    expect(pageCalls.length).toBe(callsBeforeLoadMore + 1)
    expect(pageCalls.at(-1)).toEqual({
      query: "",
      cursor: "cursor-p1",
      page: 1,
    })

    failPage1 = false
    await act(async () => hook.current.filterProps.onRetryLoadMore())
    expect(hook.current.items.values).toEqual(["a", "b", "c", "d"])
    expect(hook.current.items.size).toBe(4)
    expect(formatError(hook.current.loadMoreError)).toBe("")
    expect(hook.current.nextCursor).toBe("cursor-p2")
    expect(hook.current.hasMore).toBe(true)
    expect(pageCalls.at(-1)).toEqual({
      query: "",
      cursor: "cursor-p1",
      page: 1,
    })

    act(() => hook.current.filterProps.onLoadMore())
    expect(hook.current.isLoadingMore).toBe(true)
    const page2Signal = pageSignals.at(-1)
    const activePage2Deferred = page2Deferreds.at(-1)
    expect(activePage2Deferred).toBeDefined()

    await hook.inputAsync("new")
    expect(page2Signal?.aborted).toBe(true)
    expect(hook.current.items.values).toEqual(["new-1"])
    expect(hook.current.hasMore).toBe(false)
    expect(hook.current.isLoadingMore).toBe(false)

    // Even if page 2 resolves late ignoring signal, it must never merge into "new"
    await act(async () => {
      activePage2Deferred?.resolve({
        items: [
          {
            value: "g3",
            label: "Stale Group",
            items: [makeOption("stale-p2")],
          },
        ] as readonly FacetGroup<FacetOption<string>>[],
        hasMore: false,
      })
    })
    expect(hook.current.items.values).toEqual(["new-1"])
    expect(hook.current.items.size).toBe(1)

    const callsWhenExhausted = pageCalls.length
    act(() => hook.current.filterProps.onLoadMore())
    expect(pageCalls.length).toBe(callsWhenExhausted)
  })

  it("transitions loadMore to loadMoreError and releases in-flight lock when an active pagination request rejects with AbortError, recovering via retryLoadMore()", async () => {
    let page1Attempts = 0
    const fetcher: AsyncFacetFetcher<FacetOption<string>, string> = async ({
      page,
      signal,
    }) => {
      if (page === 0) {
        return {
          items: [makeOption("p0-a"), makeOption("p0-b")],
          nextCursor: "cursor-1",
          hasMore: true,
        }
      }
      page1Attempts += 1
      if (page1Attempts === 1) {
        expect(signal.aborted).toBe(false)
        throw new DOMException("Pagination timed out", "AbortError")
      }
      return {
        items: [makeOption("p1-c")],
        nextCursor: null,
        hasMore: false,
      }
    }

    const hook = renderAsyncHook({
      fetcher,
      debounceMs: 0,
      maxCacheEntries: 0,
    })

    await flushMicrotasks()
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.values).toEqual(["p0-a", "p0-b"])

    await act(async () => hook.current.filterProps.onLoadMore())
    expect(formatError(hook.current.loadMoreError)).toBe("Pagination timed out")
    expect(hook.current.isLoadingMore).toBe(false)
    expect(hook.current.status).toBe("success")

    await act(async () => hook.current.filterProps.onRetryLoadMore())
    expect(hook.current.items.values).toEqual(["p0-a", "p0-b", "p1-c"])
    expect(formatError(hook.current.loadMoreError)).toBe("")
    expect(hook.current.hasMore).toBe(false)
    expect(page1Attempts).toBe(2)
  })

  it("clears previous pages on cacheKey changes (both enabled with keepPreviousData and disabled) without cross-tenant leakage", async () => {
    const pendingByKey = new Map<
      string,
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>>[]
    >()
    const makeOpts = (cacheKey: string, enabled: boolean) => ({
      cacheKey,
      enabled,
      debounceMs: 0,
      keepPreviousData: true,
      fetcher: ({ query }: AsyncFacetFetchParams<string>) => {
        const key = `${cacheKey}:${query}`
        const deferred =
          createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
        const list = pendingByKey.get(key) ?? []
        list.push(deferred)
        pendingByKey.set(key, list)
        return deferred.promise
      },
    })

    const hook = renderAsyncHook(makeOpts("org-1", true))

    expect(hook.current.status).toBe("loading")
    await act(async () => {
      pendingByKey
        .get("org-1:")
        ?.at(-1)
        ?.resolve({
          items: [makeOption("org-1-secret")],
          nextCursor: "org1-c1",
          hasMore: true,
          totalCount: 10,
        })
    })
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.values).toEqual(["org-1-secret"])
    expect(hook.current.hasMore).toBe(true)
    expect(hook.current.nextCursor).toBe("org1-c1")
    expect(hook.current.totalCount).toBe(10)

    // 1. Switch cacheKey while enabled with keepPreviousData=true: must enter "loading"
    //    with zero org-1 items (never "refetching" with stale cross-tenant pages).
    hook.rerender(makeOpts("org-2", true))
    expect(hook.current.status).toBe("loading")
    expect(hook.current.isInitialLoading).toBe(true)
    expect(hook.current.isRefetching).toBe(false)
    expect(hook.current.items.values).toEqual([])
    expect(hook.current.items.size).toBe(0)
    expect(hook.current.hasMore).toBe(false)
    expect(hook.current.nextCursor).toBeNull()
    expect(hook.current.totalCount).toBeUndefined()

    // Even if org-2 fails with keepPreviousData=true, org-1 pages must stay cleared.
    await act(async () =>
      pendingByKey
        .get("org-2:")
        ?.at(-1)
        ?.reject(new Error("Org 2 temporary outage")),
    )
    expect(hook.current.status).toBe("error")
    expect(hook.current.items.values).toEqual([])
    expect(hook.current.items.size).toBe(0)

    act(() => hook.current.filterProps.onRetry())
    await act(async () => {
      pendingByKey
        .get("org-2:")
        ?.at(-1)
        ?.resolve({
          items: [makeOption("org-2-secret")],
          nextCursor: "org2-c1",
          hasMore: true,
          totalCount: 4,
        })
    })
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.values).toEqual(["org-2-secret"])

    // 2. Disable (close overlay), then switch cacheKey to org-3 while disabled:
    //    must invalidate immediately to "idle" with zero org-2 items/cursors.
    hook.rerender(makeOpts("org-2", false))
    expect(hook.current.status).toBe("success")

    hook.rerender(makeOpts("org-3", false))
    expect(hook.current.status).toBe("idle")
    expect(hook.current.items.values).toEqual([])
    expect(hook.current.items.size).toBe(0)
    expect(hook.current.hasMore).toBe(false)
    expect(hook.current.nextCursor).toBeNull()
    expect(hook.current.totalCount).toBeUndefined()

    // Re-enabling starts cleanly in "loading" for org-3 without showing org-2 data.
    hook.rerender(makeOpts("org-3", true))
    expect(hook.current.status).toBe("loading")
    expect(hook.current.items.values).toEqual([])
    await act(async () =>
      pendingByKey
        .get("org-3:")
        ?.at(-1)
        ?.resolve({ items: [makeOption("org-3-item")] }),
    )
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.values).toEqual(["org-3-item"])
  })

  it("preserves previously loaded pages when disabled mid-refetch with keepPreviousData=true while still resetting loading/keepPreviousData=false to idle", async () => {
    const pendingByQuery = new Map<
      string,
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>>[]
    >()
    const signalsByQuery = new Map<string, AbortSignal[]>()

    const fetcher: AsyncFacetFetcher<FacetOption<string>, string> = ({
      query,
      signal,
    }) => {
      const sigs = signalsByQuery.get(query) ?? []
      sigs.push(signal)
      signalsByQuery.set(query, sigs)
      const deferred =
        createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
      const list = pendingByQuery.get(query) ?? []
      list.push(deferred)
      pendingByQuery.set(query, list)
      return deferred.promise
    }
    const baseOpts = { debounceMs: 0, maxCacheEntries: 0, fetcher }

    const hook = renderAsyncHook({
      ...baseOpts,
      enabled: true,
      keepPreviousData: true,
    })

    await act(async () => {
      pendingByQuery
        .get("")
        ?.at(-1)
        ?.resolve({
          items: [makeOption("root-a")],
          nextCursor: "root-c1",
          hasMore: true,
          totalCount: 20,
        })
    })
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.values).toEqual(["root-a"])
    expect(hook.current.nextCursor).toBe("root-c1")

    hook.input("xyz")
    expect(hook.current.status).toBe("refetching")
    expect(hook.current.items.values).toEqual(["root-a"])

    hook.rerender({ ...baseOpts, enabled: false, keepPreviousData: true })
    expect(signalsByQuery.get("xyz")?.at(-1)?.aborted).toBe(true)
    expect(pendingByQuery.get("xyz")?.at(-1)).toBeDefined()
    expect(hook.current.status).toBe("success")
    expect(hook.current.isLoading).toBe(false)
    expect(hook.current.isRefetching).toBe(false)
    expect(hook.current.items.values).toEqual(["root-a"])
    expect(hook.current.items.size).toBe(1)
    expect(hook.current.hasMore).toBe(true)
    expect(hook.current.nextCursor).toBe("root-c1")
    expect(hook.current.totalCount).toBe(20)

    await act(async () =>
      pendingByQuery
        .get("xyz")
        ?.at(-1)
        ?.resolve({ items: [makeOption("aborted-late")] }),
    )
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.values).toEqual(["root-a"])

    hook.rerender({ ...baseOpts, enabled: true, keepPreviousData: true })
    expect(hook.current.status).toBe("refetching")
    expect(hook.current.items.values).toEqual(["root-a"])
    await act(async () =>
      pendingByQuery
        .get("xyz")
        ?.at(-1)
        ?.resolve({ items: [makeOption("xyz-fresh")] }),
    )
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.values).toEqual(["xyz-fresh"])

    // Disabling mid-refetch with keepPreviousData=false resets cleanly to "idle".
    hook.input("drop")
    expect(hook.current.status).toBe("refetching")
    hook.rerender({ ...baseOpts, enabled: false, keepPreviousData: false })
    expect(hook.current.status).toBe("idle")
    expect(hook.current.items.size).toBe(0)
  })

  it("bypasses debounceMs on escape, close-reset, and fresh LRU cache hits while still debouncing stale revalidations", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] })
    const uncachedCalls: string[] = []
    const uncachedHook = renderAsyncHook({
      debounceMs: 200,
      maxCacheEntries: 0,
      fetcher: async ({ query }) => {
        uncachedCalls.push(query)
        return [makeOption(`${query || "root"}-${uncachedCalls.length}`)]
      },
    })

    await flushMicrotasks()
    expect(uncachedHook.current.items.values).toEqual(["root-1"])

    uncachedHook.input("foo")
    await advanceTimers(200)
    expect(uncachedHook.current.items.values).toEqual(["foo-2"])

    const callsBeforeEscape = uncachedCalls.length
    await uncachedHook.inputAsync("", "escape")
    expect(uncachedCalls.length).toBe(callsBeforeEscape + 1)
    expect(uncachedCalls.at(-1)).toBe("")
    expect(uncachedHook.current.items.values).toEqual(["root-3"])

    uncachedHook.input("bar")
    await advanceTimers(200)
    expect(uncachedHook.current.items.values).toEqual(["bar-4"])

    const callsBeforeCloseReset = uncachedCalls.length
    await uncachedHook.inputAsync("", "close-reset")
    expect(uncachedCalls.length).toBe(callsBeforeCloseReset + 1)
    expect(uncachedCalls.at(-1)).toBe("")
    expect(uncachedHook.current.items.values).toEqual(["root-5"])

    const cachedCalls: string[] = []
    const cachedHook = renderAsyncHook({
      debounceMs: 200,
      cacheTtlMs: 300,
      fetcher: async ({ query }) => {
        cachedCalls.push(query)
        return [makeOption(`${query || "all"}-${cachedCalls.length}`)]
      },
    })

    await flushMicrotasks()
    expect(cachedHook.current.items.values).toEqual(["all-1"])

    cachedHook.input("alpha")
    await advanceTimers(200)
    expect(cachedHook.current.items.values).toEqual(["alpha-2"])
    expect(cachedCalls).toEqual(["", "alpha"])

    await cachedHook.inputAsync("")
    expect(cachedHook.current.items.values).toEqual(["all-1"])
    expect(cachedCalls).toEqual(["", "alpha"])

    await advanceTimers(300)
    cachedHook.input("alpha")
    await advanceTimers(199)
    expect(cachedCalls).toEqual(["", "alpha"])
    await advanceTimers(1)
    expect(cachedHook.current.items.values).toEqual(["alpha-3"])
    expect(cachedCalls).toEqual(["", "alpha", "alpha"])
  })

  it("prevents an in-flight loadMore response from repopulating the LRU cache after clearCache()", async () => {
    const fetchCalls: { query: string; page: number }[] = []
    let page1Deferred:
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>> | undefined

    const hook = renderAsyncHook({
      debounceMs: 0,
      cacheTtlMs: 30_000,
      fetcher: ({ query, page }) => {
        fetchCalls.push({ query, page })
        if (query === "other") {
          return Promise.resolve({
            items: [makeOption("other-1")],
            hasMore: false,
          })
        }
        if (page === 0) {
          return Promise.resolve({
            items: [makeOption(`p0-${fetchCalls.length}`)],
            nextCursor: "c1",
            hasMore: true,
          })
        }
        page1Deferred =
          createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
        return page1Deferred.promise
      },
    })

    await flushMicrotasks()
    expect(hook.current.status).toBe("success")
    expect(hook.current.items.values).toEqual(["p0-1"])

    act(() => hook.current.filterProps.onLoadMore())
    expect(hook.current.isLoadingMore).toBe(true)
    expect(page1Deferred).toBeDefined()

    act(() => hook.current.clearCache())

    // Resolve page 1 -> updates active UI cleanly, but must not repopulate the cleared cache
    await act(async () => {
      page1Deferred?.resolve({
        items: [makeOption("p1-late")],
        nextCursor: null,
        hasMore: false,
      })
    })
    expect(hook.current.items.values).toEqual(["p0-1", "p1-late"])
    expect(hook.current.isLoadingMore).toBe(false)

    await hook.inputAsync("other")
    expect(hook.current.items.values).toEqual(["other-1"])

    const callsBeforeReturn = fetchCalls.length
    await hook.inputAsync("", "clear-button")
    expect(hook.current.items.values).toEqual([`p0-${callsBeforeReturn + 1}`])
    expect(fetchCalls.length).toBe(callsBeforeReturn + 1)
  })

  it("preserves stable retry, loadMore, and retryLoadMore callback identities across query, pagination, error, and enabled transitions", async () => {
    let shouldFail = false
    const snapshots: UseAsyncFacetItemsResult<FacetOption<string>, string>[] =
      []
    let latestResult!: UseAsyncFacetItemsResult<FacetOption<string>, string>
    let toggleEnabled!: () => void

    function StabilityWrapper() {
      const [enabled, setEnabled] = useState(true)
      toggleEnabled = () => setEnabled((prev) => !prev)
      const result = useAsyncFacetItems<FacetOption<string>, string>({
        enabled,
        debounceMs: 0,
        fetcher: async ({ query, page }) => {
          if (shouldFail) throw new Error("boom")
          if (page === 0) {
            return {
              items: [makeOption(`${query || "root"}-p0`)],
              nextCursor: "c1",
              hasMore: true,
            }
          }
          return {
            items: [makeOption(`${query || "root"}-p1`)],
            nextCursor: null,
            hasMore: false,
          }
        },
      })
      latestResult = result
      snapshots.push(result)
      return null
    }

    const root = createTestRoot()
    root.render(
      createElement(StrictMode, null, createElement(StabilityWrapper)),
    )
    await flushMicrotasks()
    expect(latestResult.status).toBe("success")

    const initialSnapshot = snapshots[0]
    expect(initialSnapshot).toBeDefined()

    await act(async () => latestResult.filterProps.onLoadMore())
    expect(latestResult.items.values).toEqual(["root-p0", "root-p1"])

    shouldFail = true
    await act(async () =>
      latestResult.filterProps.onInputValueChange("alpha", {
        reason: "input-change",
      }),
    )
    expect(latestResult.status).toBe("error")

    shouldFail = false
    await act(async () => latestResult.filterProps.onRetry())
    expect(latestResult.status).toBe("success")
    expect(latestResult.items.values).toEqual(["alpha-p0"])

    await act(async () => toggleEnabled())
    await act(async () => toggleEnabled())
    expect(latestResult.status).toBe("success")

    expect(snapshots.length).toBeGreaterThan(3)
    for (const snap of snapshots) {
      expect(snap.retry).toBe(initialSnapshot?.retry)
      expect(snap.loadMore).toBe(initialSnapshot?.loadMore)
      expect(snap.retryLoadMore).toBe(initialSnapshot?.retryLoadMore)
      expect(snap.filterProps.onRetry).toBe(initialSnapshot?.retry)
      expect(snap.filterProps.onLoadMore).toBe(initialSnapshot?.loadMore)
      expect(snap.filterProps.onRetryLoadMore).toBe(
        initialSnapshot?.retryLoadMore,
      )
    }
  })
})

describe("useAsyncFacetItems pagination allocation & synchronous tenant isolation", () => {
  it("constructs the frozen accepted pagination pages array once per response for cached, uncached (maxCacheEntries: 0), and clearCache-invalidated loads", async () => {
    const page0Items = [makeOption("p0-a")]
    const page1Items = [makeOption("p1-b")]

    function countFrozenPageTupleAllocations(freezeSpy: {
      readonly mock: { readonly calls: readonly unknown[][] }
    }): number {
      return freezeSpy.mock.calls.filter(
        ([value]) =>
          Array.isArray(value) &&
          value.length === 2 &&
          value[0] === page0Items &&
          value[1] === page1Items,
      ).length
    }

    function createTwoPageFetcher(
      calls: { query: string; page: number }[],
      page1Override?: () => Promise<
        AsyncFacetFetchResult<FacetOption<string>, string>
      >,
    ): AsyncFacetFetcher<FacetOption<string>, string> {
      return ({ query, page }) => {
        calls.push({ query, page })
        if (query === "other") {
          return Promise.resolve({
            items: [makeOption("other-1")],
            hasMore: false,
          })
        }
        if (page === 0) {
          return Promise.resolve({
            items: page0Items,
            nextCursor: "c1",
            hasMore: true,
            totalCount: 2,
          })
        }
        return (
          page1Override?.() ??
          Promise.resolve({
            items: page1Items,
            nextCursor: null,
            hasMore: false,
          })
        )
      }
    }

    // 1. Cached pagination (maxCacheEntries > 0): single array shared by cache & visible state.
    const cachedCalls: { query: string; page: number }[] = []
    const cachedHook = renderAsyncHook({
      debounceMs: 0,
      maxCacheEntries: 50,
      cacheTtlMs: 30_000,
      fetcher: createTwoPageFetcher(cachedCalls),
    })

    await flushMicrotasks()
    expect(cachedHook.current.items.values).toEqual(["p0-a"])

    const cachedFreezeSpy = vi.spyOn(Object, "freeze")
    await act(async () => cachedHook.current.loadMore())
    expect(cachedHook.current.items.values).toEqual(["p0-a", "p1-b"])
    expect(cachedHook.current.totalCount).toBe(2)
    expect(countFrozenPageTupleAllocations(cachedFreezeSpy)).toBe(1)
    cachedFreezeSpy.mockRestore()

    await cachedHook.inputAsync("other")
    expect(cachedHook.current.items.values).toEqual(["other-1"])
    const callsBeforeCacheHit = cachedCalls.length
    await cachedHook.inputAsync("", "clear-button")
    expect(cachedCalls.length).toBe(callsBeforeCacheHit)
    expect(cachedHook.current.items.values).toEqual(["p0-a", "p1-b"])
    expect(cachedHook.current.totalCount).toBe(2)

    // 2. Uncached pagination (maxCacheEntries: 0): single array for visible state, zero cache allocation.
    const uncachedCalls: { query: string; page: number }[] = []
    const uncachedHook = renderAsyncHook({
      debounceMs: 0,
      maxCacheEntries: 0,
      fetcher: createTwoPageFetcher(uncachedCalls),
    })

    await flushMicrotasks()
    expect(uncachedHook.current.items.values).toEqual(["p0-a"])

    const uncachedFreezeSpy = vi.spyOn(Object, "freeze")
    await act(async () => uncachedHook.current.loadMore())
    expect(uncachedHook.current.items.values).toEqual(["p0-a", "p1-b"])
    expect(uncachedHook.current.totalCount).toBe(2)
    expect(countFrozenPageTupleAllocations(uncachedFreezeSpy)).toBe(1)
    uncachedFreezeSpy.mockRestore()

    await uncachedHook.inputAsync("other")
    const uncachedCallsBeforeReturn = uncachedCalls.length
    await uncachedHook.inputAsync("", "clear-button")
    expect(uncachedCalls.length).toBe(uncachedCallsBeforeReturn + 1)
    expect(uncachedHook.current.items.values).toEqual(["p0-a"])

    // 3. clearCache() mid-pagination: single array published to UI, skipped for cache insertion.
    const clearedCalls: { query: string; page: number }[] = []
    let clearedPage1Deferred:
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>> | undefined
    const clearedHook = renderAsyncHook({
      debounceMs: 0,
      maxCacheEntries: 50,
      cacheTtlMs: 30_000,
      fetcher: createTwoPageFetcher(clearedCalls, () => {
        clearedPage1Deferred =
          createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
        return clearedPage1Deferred.promise
      }),
    })

    await flushMicrotasks()
    act(() => clearedHook.current.loadMore())
    act(() => clearedHook.current.clearCache())

    const clearedFreezeSpy = vi.spyOn(Object, "freeze")
    await act(async () => {
      clearedPage1Deferred?.resolve({
        items: page1Items,
        nextCursor: null,
        hasMore: false,
      })
    })
    expect(clearedHook.current.items.values).toEqual(["p0-a", "p1-b"])
    expect(countFrozenPageTupleAllocations(clearedFreezeSpy)).toBe(1)
    clearedFreezeSpy.mockRestore()

    await clearedHook.inputAsync("other")
    const clearedCallsBeforeReturn = clearedCalls.length
    await clearedHook.inputAsync("", "clear-button")
    expect(clearedCalls.length).toBe(clearedCallsBeforeReturn + 1)
  })

  it("isolates cacheKey transitions synchronously on the first commit with zero cross-tenant leakage", async () => {
    const pendingByKey = new Map<
      string,
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>>[]
    >()
    const renderedSnapshots: {
      readonly cacheKey: string
      readonly enabled: boolean
      readonly status: UseAsyncFacetItemsResult["status"]
      readonly values: readonly string[]
      readonly hasMore: boolean
      readonly nextCursor: string | null
      readonly totalCount: number | undefined
      readonly error: unknown
      readonly loadMoreError: unknown
    }[] = []

    let setTenantState!: (next: string) => void
    let setEnabledState!: (next: boolean) => void
    let latestResult!: UseAsyncFacetItemsResult<FacetOption<string>, string>

    function TenantProbe() {
      const [cacheKey, setCacheKey] = useState("org-1")
      const [enabled, setEnabled] = useState(true)
      setTenantState = setCacheKey
      setEnabledState = setEnabled

      const fetcher: AsyncFacetFetcher<FacetOption<string>, string> = ({
        query,
        page,
      }) => {
        const key = `${cacheKey}:${query}:${page}`
        const deferred =
          createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
        const queue = pendingByKey.get(key) ?? []
        queue.push(deferred)
        pendingByKey.set(key, queue)
        return deferred.promise
      }

      const result = useAsyncFacetItems({
        cacheKey,
        enabled,
        debounceMs: 0,
        keepPreviousData: true,
        fetcher,
      })
      latestResult = result
      renderedSnapshots.push({
        cacheKey,
        enabled,
        status: result.status,
        values: result.items.values,
        hasMore: result.hasMore,
        nextCursor: result.nextCursor,
        totalCount: result.totalCount,
        error: result.error,
        loadMoreError: result.loadMoreError,
      })
      return null
    }

    const root = createTestRoot()
    root.render(createElement(StrictMode, null, createElement(TenantProbe)))

    await act(async () => {
      pendingByKey
        .get("org-1::0")
        ?.at(-1)
        ?.resolve({
          items: [makeOption("org-1-secret")],
          nextCursor: "org1-c1",
          hasMore: true,
          totalCount: 10,
        })
    })
    expect(latestResult.status).toBe("success")
    expect(latestResult.items.values).toEqual(["org-1-secret"])

    // Start an in-flight org-1 pagination request before switching tenants.
    act(() => latestResult.loadMore())
    const staleOrg1Page1 = pendingByKey.get("org-1::1")?.at(-1)
    expect(staleOrg1Page1).toBeDefined()

    // Switch tenant while enabled with keepPreviousData: true.
    renderedSnapshots.length = 0
    act(() => setTenantState("org-2"))

    // Every render for org-2 (including the very first commit) must have zero org-1 state.
    const org2Renders = renderedSnapshots.filter(
      (snap) => snap.cacheKey === "org-2",
    )
    expect(org2Renders.length).toBeGreaterThanOrEqual(1)
    for (const snap of org2Renders) {
      expect(snap.values).toEqual([])
      expect(snap.hasMore).toBe(false)
      expect(snap.nextCursor).toBeNull()
      expect(snap.totalCount).toBeUndefined()
      expect(snap.error).toBeNull()
      expect(snap.loadMoreError).toBeNull()
      expect(snap.status).not.toBe("refetching")
      expect(snap.status).not.toBe("success")
    }
    expect(latestResult.status).toBe("loading")

    // Late resolution of org-1's aborted pagination request must be ignored.
    await act(async () => {
      staleOrg1Page1?.resolve({
        items: [makeOption("org-1-leaked-page")],
        hasMore: false,
      })
    })
    expect(latestResult.status).toBe("loading")
    expect(latestResult.items.values).toEqual([])

    // Resolve org-2, then disable and switch to org-3: zero org-2 leakage on first commit.
    await act(async () => {
      pendingByKey
        .get("org-2::0")
        ?.at(-1)
        ?.resolve({
          items: [makeOption("org-2-secret")],
          nextCursor: "org2-c1",
          hasMore: true,
          totalCount: 4,
        })
    })
    expect(latestResult.items.values).toEqual(["org-2-secret"])

    act(() => setEnabledState(false))
    renderedSnapshots.length = 0
    act(() => setTenantState("org-3"))

    const org3Renders = renderedSnapshots.filter(
      (snap) => snap.cacheKey === "org-3",
    )
    expect(org3Renders.length).toBeGreaterThanOrEqual(1)
    for (const snap of org3Renders) {
      expect(snap.status).toBe("idle")
      expect(snap.values).toEqual([])
      expect(snap.hasMore).toBe(false)
      expect(snap.nextCursor).toBeNull()
      expect(snap.totalCount).toBeUndefined()
    }
  })

  it("aborts and drops in-flight primary, loadMore, and invalidated prop fetches before passive effects so layout-to-effect microtasks never latch stale state", async () => {
    // 1. enabled: true -> false with primary resolve + reject + loadMore resolve in the layout-to-passive microtask window
    const signals: AbortSignal[] = []
    const deferreds: Deferred<
      AsyncFacetFetchResult<FacetOption<string>, string>
    >[] = []
    let onLayoutAfterSync: (() => void) | null = null
    let latest!: UseAsyncFacetItemsResult<FacetOption<string>, string>

    function LayoutRaceHost(
      props: Omit<
        UseAsyncFacetItemsOptions<FacetOption<string>, string>,
        "fetcher"
      >,
    ) {
      latest = useAsyncFacetItems({
        ...props,
        fetcher: ({ signal }) => {
          signals.push(signal)
          const d =
            createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
          deferreds.push(d)
          return d.promise
        },
      })
      useLayoutEffect(() => {
        const cb = onLayoutAfterSync
        onLayoutAfterSync = null
        cb?.()
      })
      return null
    }

    const root = createTestRoot()

    // 1a. Primary resolve settling between useLayoutEffect(syncOptions) and useEffect(flushPendingPropTransition)
    root.render(
      createElement(LayoutRaceHost, {
        enabled: true,
        debounceMs: 0,
        maxCacheEntries: 0,
        resetQueryOnDisable: true,
      }),
    )
    act(() => latest.setInputValue("ab"))
    expect(latest.status).toBe("loading")
    const abSignal = signals.at(-1)!
    const abDeferred = deferreds.at(-1)!
    let abortedInLayout = false
    onLayoutAfterSync = () => {
      abortedInLayout = abSignal.aborted
      abDeferred.resolve({ items: [makeOption("stale-ab")] })
    }
    root.render(
      createElement(LayoutRaceHost, {
        enabled: false,
        debounceMs: 0,
        maxCacheEntries: 0,
        resetQueryOnDisable: true,
      }),
    )
    await flushMicrotasks()
    expect(abortedInLayout).toBe(true)
    expect(latest.inputValue).toBe("")
    expect(latest.status).toBe("idle")
    expect(latest.items.values).toEqual([])
    expect(latest.error).toBeNull()

    // 1b. Primary rejection settling between layout and passive effects while disabling
    root.render(
      createElement(LayoutRaceHost, {
        enabled: true,
        debounceMs: 0,
        maxCacheEntries: 0,
        resetQueryOnDisable: true,
      }),
    )
    expect(latest.status).toBe("loading")
    const errSignal = signals.at(-1)!
    const errDeferred = deferreds.at(-1)!
    abortedInLayout = false
    onLayoutAfterSync = () => {
      abortedInLayout = errSignal.aborted
      errDeferred.reject(new Error("Late failure while disabling"))
    }
    root.render(
      createElement(LayoutRaceHost, {
        enabled: false,
        debounceMs: 0,
        maxCacheEntries: 0,
        resetQueryOnDisable: true,
      }),
    )
    await flushMicrotasks()
    expect(abortedInLayout).toBe(true)
    expect(latest.status).toBe("idle")
    expect(latest.error).toBeNull()

    // 1c. loadMore settling between layout and passive effects while disabling
    root.render(
      createElement(LayoutRaceHost, {
        enabled: true,
        debounceMs: 0,
        maxCacheEntries: 0,
      }),
    )
    await act(async () => {
      deferreds.at(-1)?.resolve({
        items: [makeOption("p0-a")],
        nextCursor: "c1",
        hasMore: true,
      })
    })
    expect(latest.status).toBe("success")
    act(() => latest.loadMore())
    expect(latest.isLoadingMore).toBe(true)
    const lmSignal = signals.at(-1)!
    const lmDeferred = deferreds.at(-1)!
    abortedInLayout = false
    onLayoutAfterSync = () => {
      abortedInLayout = lmSignal.aborted
      lmDeferred.resolve({
        items: [makeOption("stale-p1")],
        nextCursor: null,
        hasMore: false,
      })
    }
    root.render(
      createElement(LayoutRaceHost, {
        enabled: false,
        debounceMs: 0,
        maxCacheEntries: 0,
      }),
    )
    await flushMicrotasks()
    expect(abortedInLayout).toBe(true)
    expect(latest.status).toBe("success")
    expect(latest.isLoadingMore).toBe(false)
    expect(latest.loadMoreError).toBeNull()
    expect(latest.items.values).toEqual(["p0-a"])

    // 2. minQueryLength increasing above active query cancels in-flight fetch before passive effects
    root.render(
      createElement(LayoutRaceHost, {
        enabled: true,
        debounceMs: 0,
        maxCacheEntries: 0,
        minQueryLength: 0,
      }),
    )
    act(() => latest.setInputValue("a"))
    const shortSignal = signals.at(-1)!
    const shortDeferred = deferreds.at(-1)!
    abortedInLayout = false
    onLayoutAfterSync = () => {
      abortedInLayout = shortSignal.aborted
      shortDeferred.resolve({ items: [makeOption("stale-short")] })
    }
    root.render(
      createElement(LayoutRaceHost, {
        enabled: true,
        debounceMs: 0,
        maxCacheEntries: 0,
        minQueryLength: 2,
      }),
    )
    await flushMicrotasks()
    expect(abortedInLayout).toBe(true)
    expect(latest.status).toBe("idle")
    expect(latest.items.values).toEqual([])
  })
})
