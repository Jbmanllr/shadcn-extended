import { StrictMode, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"

import {
  useAsyncFacetItems,
  type AsyncFacetFetchParams,
  type AsyncFacetFetchResult,
  type AsyncFacetFetcher,
  type AsyncFacetFilterProps,
  type UseAsyncFacetItemsOptions,
  type UseAsyncFacetItemsResult,
} from "@/hooks/use-async-facet-items"
import type { FacetGroup, FacetOption } from "@/lib/facet-items"
import { waitMs } from "../../setup/browser-helpers"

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

interface HarnessProps {
  readonly options: UseAsyncFacetItemsOptions<FacetOption<string>, string>
  readonly onSnapshot?: (
    result: UseAsyncFacetItemsResult<FacetOption<string>, string>,
  ) => void
  readonly testId?: string
}

function AsyncFacetHarness({
  options,
  onSnapshot,
  testId = "async-facet",
}: HarnessProps) {
  const result = useAsyncFacetItems(options)
  onSnapshot?.(result)

  const itemValues = result.items.values.join(",")
  const errorText =
    result.error instanceof Error
      ? result.error.message
      : result.error != null
        ? String(result.error)
        : ""
  const loadMoreErrorText =
    result.loadMoreError instanceof Error
      ? result.loadMoreError.message
      : result.loadMoreError != null
        ? String(result.loadMoreError)
        : ""

  return (
    <div
      data-testid={testId}
      data-status={result.status}
      data-items={itemValues}
      data-size={String(result.items.size)}
      data-grouped={String(result.items.isGrouped)}
      data-input={result.inputValue}
      data-query={result.query}
      data-loading={String(result.isLoading)}
      data-initial-loading={String(result.isInitialLoading)}
      data-refetching={String(result.isRefetching)}
      data-error={errorText}
      data-has-more={String(result.hasMore)}
      data-loading-more={String(result.isLoadingMore)}
      data-load-more-error={loadMoreErrorText}
      data-next-cursor={result.nextCursor ?? ""}
      data-total-count={
        result.totalCount !== undefined ? String(result.totalCount) : ""
      }
    >
      <input
        aria-label="Search options"
        value={result.filterProps.inputValue}
        onChange={(event) =>
          result.filterProps.onInputValueChange(event.target.value, {
            reason: "input-change",
          })
        }
      />
      <button
        type="button"
        data-testid={`${testId}-clear`}
        onClick={() =>
          result.filterProps.onInputValueChange("", { reason: "clear-button" })
        }
      >
        Clear
      </button>
      <button
        type="button"
        data-testid={`${testId}-escape`}
        onClick={() =>
          result.filterProps.onInputValueChange("", { reason: "escape" })
        }
      >
        Escape Clear
      </button>
      <button
        type="button"
        data-testid={`${testId}-close-reset`}
        onClick={() =>
          result.filterProps.onInputValueChange("", { reason: "close-reset" })
        }
      >
        Close Reset
      </button>
      <button
        type="button"
        data-testid={`${testId}-retry`}
        onClick={() => result.filterProps.onRetry()}
      >
        Retry
      </button>
      <button
        type="button"
        data-testid={`${testId}-load-more`}
        onClick={() => result.filterProps.onLoadMore()}
      >
        Load More
      </button>
      <button
        type="button"
        data-testid={`${testId}-load-more-double`}
        onClick={() => {
          result.filterProps.onLoadMore()
          result.filterProps.onLoadMore()
        }}
      >
        Double Load More
      </button>
      <button
        type="button"
        data-testid={`${testId}-retry-load-more`}
        onClick={() => result.filterProps.onRetryLoadMore()}
      >
        Retry Load More
      </button>
      <button
        type="button"
        data-testid={`${testId}-clear-cache`}
        onClick={() => result.clearCache()}
      >
        Clear Cache
      </button>
    </div>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("useAsyncFacetItems (<StrictMode> Chromium lifecycle)", () => {
  it("survives StrictMode initial open, debounces typing, ignores whitespace-only edits, and bypasses debounce on clear-button and retry", async () => {
    const calls: AsyncFacetFetchParams<string>[] = []
    const fetcher: AsyncFacetFetcher<FacetOption<string>, string> = async (
      params,
    ) => {
      calls.push(params)
      await waitMs(10)
      return {
        items: [makeOption(`${params.query || "all"}-1`)],
        hasMore: false,
      }
    }

    const screen = await render(
      <StrictMode>
        <AsyncFacetHarness
          options={{
            fetcher,
            debounceMs: 80,
            maxCacheEntries: 0,
            trimQuery: true,
          }}
        />
      </StrictMode>,
    )

    const root = screen.getByTestId("async-facet")

    // Initial open bypasses debounce and settles cleanly under StrictMode
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "all-1")

    const initialCallCount = calls.length
    expect(initialCallCount).toBeGreaterThanOrEqual(1)

    // Typing coalesces within debounceMs: "r" then "re" -> only fetches "re"
    const input = screen.getByRole("textbox", { name: "Search options" })
    await input.fill("r")
    await waitMs(25)
    await input.fill("re")
    // Still inside debounce window -> no new fetch yet
    expect(calls.length).toBe(initialCallCount)

    await expect.element(root).toHaveAttribute("data-items", "re-1")
    expect(calls.length).toBe(initialCallCount + 1)
    expect(calls.at(-1)?.query).toBe("re")

    // Adding trailing spaces with trimQuery=true must not retrigger fetch
    const afterReCalls = calls.length
    await input.fill("  re  ")
    await waitMs(110)
    expect(calls.length).toBe(afterReCalls)
    await expect.element(root).toHaveAttribute("data-query", "re")

    // Clear button bypasses debounceMs (maxCacheEntries: 0 ensures network call)
    const callsBeforeClear = calls.length
    await screen.getByTestId("async-facet-clear").click()
    await waitMs(30) // well below 80ms debounce
    expect(calls.length).toBe(callsBeforeClear + 1)
    expect(calls.at(-1)?.query).toBe("")
    await expect.element(root).toHaveAttribute("data-items", "all-1")

    // Retry bypasses debounceMs
    const callsBeforeRetry = calls.length
    await screen.getByTestId("async-facet-retry").click()
    await waitMs(30)
    expect(calls.length).toBe(callsBeforeRetry + 1)
    await expect.element(root).toHaveAttribute("data-status", "success")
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

    const screen = await render(
      <StrictMode>
        <AsyncFacetHarness
          options={{
            fetcher,
            debounceMs: 0,
            maxCacheEntries: 0,
          }}
        />
      </StrictMode>,
    )

    const root = screen.getByTestId("async-facet")
    await expect.element(root).toHaveAttribute("data-status", "loading")

    // Resolve the active (non-aborted) initial StrictMode mount request
    const initialRequests = deferredByQuery.get("") ?? []
    expect(initialRequests.length).toBeGreaterThanOrEqual(2)
    expect(signals.length).toBeGreaterThanOrEqual(2)
    expect(signals[0]?.aborted).toBe(true)
    initialRequests[0]?.reject(new DOMException("Aborted", "AbortError"))
    initialRequests.at(-1)?.resolve({ items: [makeOption("init")] })
    await expect.element(root).toHaveAttribute("data-items", "init")

    // Launch slow query "slow" then fast query "fast"
    const input = screen.getByRole("textbox", { name: "Search options" })
    await input.fill("slow")
    await expect.element(root).toHaveAttribute("data-status", "refetching")
    const slowDeferred = deferredByQuery.get("slow")?.at(-1)
    const slowSignal = signals.at(-1)
    expect(slowDeferred).toBeDefined()

    await input.fill("fast")
    expect(slowSignal?.aborted).toBe(true)
    const fastDeferred = deferredByQuery.get("fast")?.at(-1)
    expect(fastDeferred).toBeDefined()

    // Fast finishes first
    fastDeferred?.resolve({ items: [makeOption("fast-item")] })
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "fast-item")

    // Slow resolves LATE ignoring AbortSignal -> must be dropped
    slowDeferred?.resolve({ items: [makeOption("stale-slow-item")] })
    await waitMs(20)
    await expect.element(root).toHaveAttribute("data-items", "fast-item")
    await expect.element(root).toHaveAttribute("data-status", "success")

    // Another slow request rejects LATE with a non-abort error after a newer request succeeds -> must be dropped
    await input.fill("slow-err")
    const slowErrDeferred = deferredByQuery.get("slow-err")?.at(-1)
    await input.fill("fast-2")
    const fast2Deferred = deferredByQuery.get("fast-2")?.at(-1)
    fast2Deferred?.resolve({ items: [makeOption("fast-2-item")] })
    await expect.element(root).toHaveAttribute("data-items", "fast-2-item")

    slowErrDeferred?.reject(new Error("Stale late failure"))
    await waitMs(20)
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-error", "")
    await expect.element(root).toHaveAttribute("data-items", "fast-2-item")

    // Active non-aborted request rejecting with its own AbortError (e.g. AbortSignal.timeout())
    // MUST transition to "error" and allow retry() to recover cleanly.
    await input.fill("aborted-req")
    const abortDeferred = deferredByQuery.get("aborted-req")?.at(-1)
    const abortSignal = signals.at(-1)
    expect(abortSignal?.aborted).toBe(false)
    abortDeferred?.reject(new DOMException("Request timed out", "AbortError"))
    await expect.element(root).toHaveAttribute("data-status", "error")
    await expect
      .element(root)
      .toHaveAttribute("data-error", "Request timed out")

    await screen.getByTestId("async-facet-retry").click()
    const retryDeferred = deferredByQuery.get("aborted-req")?.at(-1)
    expect(retryDeferred).not.toBe(abortDeferred)
    retryDeferred?.resolve({ items: [makeOption("recovered-after-abort")] })
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-error", "")
    await expect
      .element(root)
      .toHaveAttribute("data-items", "recovered-after-abort")
  })

  it("keeps inline fetcher closures stable and preserves filterProps reference across unrelated parent re-renders", async () => {
    const fetchSpy = vi.fn(async (query: string) => [
      makeOption(`${query || "root"}-1`),
    ])
    const capturedFilterProps: AsyncFacetFilterProps<FacetOption<string>>[] = []

    function InlineParent() {
      const [tick, setTick] = useState(0)
      return (
        <div>
          <button
            type="button"
            data-testid="bump-parent"
            onClick={() => setTick((n) => n + 1)}
          >
            Tick {tick}
          </button>
          <AsyncFacetHarness
            options={{
              // Brand-new inline arrow closure on every render
              fetcher: ({ query }) => fetchSpy(query),
              debounceMs: 0,
            }}
            onSnapshot={(res) => {
              capturedFilterProps.push(res.filterProps)
            }}
          />
        </div>
      )
    }

    const screen = await render(<InlineParent />)
    const root = screen.getByTestId("async-facet")

    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "root-1")
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    const settledPropsRef = capturedFilterProps.at(-1)
    expect(settledPropsRef).toBeDefined()

    await screen.getByTestId("bump-parent").click()
    await screen.getByTestId("bump-parent").click()
    await waitMs(20)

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
      if (shouldFail) {
        return Promise.reject(new Error("Upstream 503"))
      }
      const d =
        createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
      pendingByQuery.set(query, d)
      return d.promise
    }

    const screen = await render(
      <AsyncFacetHarness
        options={{
          fetcher,
          debounceMs: 0,
          keepPreviousData: true,
          maxCacheEntries: 0,
        }}
      />,
    )

    const root = screen.getByTestId("async-facet")
    await expect.element(root).toHaveAttribute("data-status", "loading")
    await expect.element(root).toHaveAttribute("data-initial-loading", "true")

    pendingByQuery.get("")?.resolve({ items: [makeOption("alpha")] })
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "alpha")

    // Next query enters refetching and keeps "alpha" visible
    const input = screen.getByRole("textbox", { name: "Search options" })
    await input.fill("beta")
    await expect.element(root).toHaveAttribute("data-status", "refetching")
    await expect.element(root).toHaveAttribute("data-refetching", "true")
    await expect.element(root).toHaveAttribute("data-initial-loading", "false")
    await expect.element(root).toHaveAttribute("data-items", "alpha")

    // Empty response transitions to status="empty"
    pendingByQuery.get("beta")?.resolve({ items: [] })
    await expect.element(root).toHaveAttribute("data-status", "empty")
    await expect.element(root).toHaveAttribute("data-size", "0")

    // Load items again then fail next query -> non-destructive error preserves prior items
    await input.fill("gamma")
    pendingByQuery.get("gamma")?.resolve({ items: [makeOption("gamma-1")] })
    await expect.element(root).toHaveAttribute("data-status", "success")

    shouldFail = true
    await input.fill("broken")
    await expect.element(root).toHaveAttribute("data-status", "error")
    await expect.element(root).toHaveAttribute("data-error", "Upstream 503")
    await expect.element(root).toHaveAttribute("data-items", "gamma-1")

    // Retry recovers cleanly
    shouldFail = false
    await screen.getByTestId("async-facet-retry").click()
    await expect.element(root).toHaveAttribute("data-status", "refetching")
    pendingByQuery.get("broken")?.resolve({ items: [makeOption("fixed-1")] })
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "fixed-1")
    await expect.element(root).toHaveAttribute("data-error", "")

    // With keepPreviousData=false, refetching clears items into "loading" immediately
    const noSwrPending = new Map<
      string,
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>>
    >()
    const noSwrScreen = await render(
      <AsyncFacetHarness
        testId="no-swr"
        options={{
          debounceMs: 0,
          keepPreviousData: false,
          maxCacheEntries: 0,
          fetcher: ({ query }) => {
            const d =
              createDeferred<
                AsyncFacetFetchResult<FacetOption<string>, string>
              >()
            noSwrPending.set(query, d)
            return d.promise
          },
        }}
      />,
    )
    const noSwrRoot = noSwrScreen.getByTestId("no-swr")
    noSwrPending.get("")?.resolve({ items: [makeOption("first")] })
    await expect.element(noSwrRoot).toHaveAttribute("data-items", "first")

    const noSwrInput = noSwrRoot.getByRole("textbox", {
      name: "Search options",
    })
    await noSwrInput.fill("next")
    await expect.element(noSwrRoot).toHaveAttribute("data-status", "loading")
    await expect.element(noSwrRoot).toHaveAttribute("data-size", "0")
    noSwrPending.get("next")?.reject(new Error("Hard fail"))
    await expect.element(noSwrRoot).toHaveAttribute("data-status", "error")
    await expect.element(noSwrRoot).toHaveAttribute("data-size", "0")
  })

  it("serves fresh per-instance LRU cache hits, revalidates after TTL, invalidates on cacheKey/clearCache, and isolates instances", async () => {
    let callCountA = 0
    let callCountB = 0

    function CacheTestApp() {
      const [cacheKey, setCacheKey] = useState("org-1")
      return (
        <div>
          <button
            type="button"
            data-testid="switch-org"
            onClick={() => setCacheKey("org-2")}
          >
            Switch org
          </button>
          <AsyncFacetHarness
            testId="facet-a"
            options={{
              cacheKey,
              debounceMs: 0,
              cacheTtlMs: 90,
              fetcher: async ({ query }) => {
                callCountA += 1
                return [
                  makeOption(`${cacheKey}-${query || "all"}-${callCountA}`),
                ]
              },
            }}
          />
          <AsyncFacetHarness
            testId="facet-b"
            options={{
              debounceMs: 0,
              cacheTtlMs: 30_000,
              fetcher: async ({ query }) => {
                callCountB += 1
                return [makeOption(`b-${query || "all"}-${callCountB}`)]
              },
            }}
          />
        </div>
      )
    }

    const screen = await render(<CacheTestApp />)
    const facetA = screen.getByTestId("facet-a")
    const facetB = screen.getByTestId("facet-b")

    await expect.element(facetA).toHaveAttribute("data-items", "org-1-all-1")
    await expect.element(facetB).toHaveAttribute("data-items", "b-all-1")
    expect(callCountA).toBe(1)
    expect(callCountB).toBe(1)

    // Switch query to "x" and back to "" within TTL -> cache hit, zero extra fetch for ""
    const inputs = screen.getByRole("textbox", { name: "Search options" })
    const inputA = inputs.nth(0)
    await inputA.fill("x")
    await expect.element(facetA).toHaveAttribute("data-items", "org-1-x-2")
    expect(callCountA).toBe(2)

    await screen.getByTestId("facet-a-clear").click()
    await expect.element(facetA).toHaveAttribute("data-items", "org-1-all-1")
    expect(callCountA).toBe(2) // served from fresh LRU cache

    // Wait past TTL (90ms) -> revalidates on next query return
    await waitMs(110)
    await inputA.fill("x")
    await expect.element(facetA).toHaveAttribute("data-items", "org-1-x-3")
    expect(callCountA).toBe(3)

    // Changing cacheKey clears cache and refetches immediately (isolated from facetB)
    await screen.getByTestId("switch-org").click()
    await expect.element(facetA).toHaveAttribute("data-items", "org-2-x-4")
    expect(callCountA).toBe(4)
    expect(callCountB).toBe(1)

    // clearCache() evicts entries so subsequent clear-button fetches fresh data
    await screen.getByTestId("facet-a-clear").click()
    await expect.element(facetA).toHaveAttribute("data-items", "org-2-all-5")
    await screen.getByTestId("facet-a-clear-cache").click()
    await inputA.fill("x")
    await expect.element(facetA).toHaveAttribute("data-items", "org-2-x-6")
  })

  it("handles lazy open/close, minQueryLength, resetQueryOnDisable, and aborts in-flight requests on disable/unmount", async () => {
    const signals: AbortSignal[] = []
    const pending: Deferred<
      AsyncFacetFetchResult<FacetOption<string>, string>
    >[] = []
    const queries: string[] = []

    function LazyApp() {
      const [open, setOpen] = useState(false)
      const [mounted, setMounted] = useState(true)
      return (
        <div>
          <button
            type="button"
            data-testid="toggle-open"
            onClick={() => setOpen((v) => !v)}
          >
            Toggle Open
          </button>
          <button
            type="button"
            data-testid="unmount-btn"
            onClick={() => setMounted(false)}
          >
            Unmount
          </button>
          {mounted ? (
            <AsyncFacetHarness
              options={{
                enabled: open,
                minQueryLength: 2,
                resetQueryOnDisable: true,
                debounceMs: 80,
                fetcher: ({ query, signal }) => {
                  queries.push(query)
                  signals.push(signal)
                  const d =
                    createDeferred<
                      AsyncFacetFetchResult<FacetOption<string>, string>
                    >()
                  pending.push(d)
                  return d.promise
                },
              }}
            />
          ) : null}
        </div>
      )
    }

    const screen = await render(<LazyApp />)
    const root = screen.getByTestId("async-facet")

    // Disabled initially -> 0 fetches
    await expect.element(root).toHaveAttribute("data-status", "idle")
    expect(queries).toEqual([])

    // Enable with empty query (< minQueryLength 2) -> still 0 fetches
    await screen.getByTestId("toggle-open").click()
    await waitMs(20)
    expect(queries).toEqual([])
    await expect.element(root).toHaveAttribute("data-status", "idle")

    // 1 character (< minQueryLength 2) -> still idle
    const input = screen.getByRole("textbox", { name: "Search options" })
    await input.fill("a")
    await waitMs(100)
    expect(queries).toEqual([])

    // 2 characters -> triggers fetch after debounce
    await input.fill("ab")
    await expect.element(root).toHaveAttribute("data-status", "loading")
    expect(queries).toEqual(["ab"])

    // Disabling while in-flight aborts signal, resets input (resetQueryOnDisable), settles to idle
    await screen.getByTestId("toggle-open").click()
    expect(signals[0]?.aborted).toBe(true)
    await expect.element(root).toHaveAttribute("data-input", "")
    await expect.element(root).toHaveAttribute("data-status", "idle")

    // Re-open, type "cd", start fetch, then unmount -> aborts signal cleanly
    await screen.getByTestId("toggle-open").click()
    await input.fill("cd")
    await expect.element(root).toHaveAttribute("data-status", "loading")
    expect(queries).toEqual(["ab", "cd"])

    await screen.getByTestId("unmount-btn").click()
    expect(signals[1]?.aborted).toBe(true)

    // Lazy open with enabled: false -> true bypasses debounceMs immediately
    const lazyOpenCalls: string[] = []
    function LazyOpenImmediateApp() {
      const [open, setOpen] = useState(false)
      return (
        <div>
          <button
            type="button"
            data-testid="open-lazy-immediate"
            onClick={() => setOpen(true)}
          >
            Open
          </button>
          <AsyncFacetHarness
            testId="lazy-immediate"
            options={{
              enabled: open,
              debounceMs: 250,
              fetcher: async ({ query }) => {
                lazyOpenCalls.push(query)
                return [makeOption("opened")]
              },
            }}
          />
        </div>
      )
    }

    const lazyScreen = await render(<LazyOpenImmediateApp />)
    expect(lazyOpenCalls).toEqual([])
    await lazyScreen.getByTestId("open-lazy-immediate").click()
    await waitMs(40) // far below 250ms debounce
    expect(lazyOpenCalls).toEqual([""])
    await expect
      .element(lazyScreen.getByTestId("lazy-immediate"))
      .toHaveAttribute("data-items", "opened")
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
            {
              value: "g-new",
              label: "New",
              items: [makeOption("new-1")],
            },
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
        await waitMs(15)
        if (failPage1) {
          throw new Error("Page 1 network timeout")
        }
        return {
          items: [
            {
              value: "g1",
              label: "Group 1",
              // "b" duplicates page 0 and must be deduplicated via mergeFacetPages
              items: [makeOption("b"), makeOption("c")],
            },
            {
              value: "g2",
              label: "Group 2",
              items: [makeOption("d")],
            },
          ] as readonly FacetGroup<FacetOption<string>>[],
          nextCursor: "cursor-p2",
          hasMore: true,
          totalCount: 5,
        }
      }

      // Page 2 stays pending so we can race it against a new search query
      const deferred =
        createDeferred<AsyncFacetFetchResult<FacetOption<string>, string>>()
      page2Deferreds.push(deferred)
      return deferred.promise
    }

    const screen = await render(
      <StrictMode>
        <AsyncFacetHarness
          options={{
            fetcher,
            debounceMs: 0,
            maxCacheEntries: 0,
          }}
        />
      </StrictMode>,
    )

    const root = screen.getByTestId("async-facet")

    // Page 0 loaded
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-grouped", "true")
    await expect.element(root).toHaveAttribute("data-items", "a,b")
    await expect.element(root).toHaveAttribute("data-has-more", "true")
    await expect.element(root).toHaveAttribute("data-next-cursor", "cursor-p1")
    await expect.element(root).toHaveAttribute("data-total-count", "5")

    // Calling loadMore twice synchronously in one click must be idempotent (only 1 fetch)
    const callsBeforeLoadMore = pageCalls.length
    await screen.getByTestId("async-facet-load-more-double").click()

    // Page 1 fails -> isolated loadMoreError, status stays "success", pages [a,b] preserved!
    await expect
      .element(root)
      .toHaveAttribute("data-load-more-error", "Page 1 network timeout")
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-error", "")
    await expect.element(root).toHaveAttribute("data-items", "a,b")
    await expect.element(root).toHaveAttribute("data-has-more", "true")
    await expect.element(root).toHaveAttribute("data-next-cursor", "cursor-p1")
    await expect.element(root).toHaveAttribute("data-loading-more", "false")
    expect(pageCalls.length).toBe(callsBeforeLoadMore + 1)
    expect(pageCalls.at(-1)).toEqual({
      query: "",
      cursor: "cursor-p1",
      page: 1,
    })

    // retryLoadMore() resends same cursor + page 1 and merges grouped pages cleanly
    failPage1 = false
    await screen.getByTestId("async-facet-retry-load-more").click()
    await expect.element(root).toHaveAttribute("data-items", "a,b,c,d")
    await expect.element(root).toHaveAttribute("data-size", "4")
    await expect.element(root).toHaveAttribute("data-load-more-error", "")
    await expect.element(root).toHaveAttribute("data-next-cursor", "cursor-p2")
    await expect.element(root).toHaveAttribute("data-has-more", "true")
    expect(pageCalls.at(-1)).toEqual({
      query: "",
      cursor: "cursor-p1",
      page: 1,
    })

    // Start page 2 loadMore, then type new query "new" while page 2 is still in flight
    await screen.getByTestId("async-facet-load-more").click()
    await expect.element(root).toHaveAttribute("data-loading-more", "true")
    const page2Signal = pageSignals.at(-1)
    const activePage2Deferred = page2Deferreds.at(-1)
    expect(activePage2Deferred).toBeDefined()

    const input = screen.getByRole("textbox", { name: "Search options" })
    await input.fill("new")

    // New query aborts in-flight page 2 and resolves with ["new-1"]
    expect(page2Signal?.aborted).toBe(true)
    await expect.element(root).toHaveAttribute("data-items", "new-1")
    await expect.element(root).toHaveAttribute("data-has-more", "false")
    await expect.element(root).toHaveAttribute("data-loading-more", "false")

    // Even if page 2 resolves late ignoring signal, it must never merge into "new"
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
    await waitMs(20)
    await expect.element(root).toHaveAttribute("data-items", "new-1")
    await expect.element(root).toHaveAttribute("data-size", "1")

    // Calling loadMore when hasMore=false is a complete no-op
    const callsWhenExhausted = pageCalls.length
    await screen.getByTestId("async-facet-load-more").click()
    await waitMs(20)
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
      await waitMs(10)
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

    const screen = await render(
      <AsyncFacetHarness
        testId="load-more-abort"
        options={{
          fetcher,
          debounceMs: 0,
          maxCacheEntries: 0,
        }}
      />,
    )

    const root = screen.getByTestId("load-more-abort")
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "p0-a,p0-b")

    await screen.getByTestId("load-more-abort-load-more").click()
    await expect
      .element(root)
      .toHaveAttribute("data-load-more-error", "Pagination timed out")
    await expect.element(root).toHaveAttribute("data-loading-more", "false")
    await expect.element(root).toHaveAttribute("data-status", "success")

    await screen.getByTestId("load-more-abort-retry-load-more").click()
    await expect.element(root).toHaveAttribute("data-items", "p0-a,p0-b,p1-c")
    await expect.element(root).toHaveAttribute("data-load-more-error", "")
    await expect.element(root).toHaveAttribute("data-has-more", "false")
    expect(page1Attempts).toBe(2)
  })

  it("clears previous pages on cacheKey changes (both enabled with keepPreviousData and disabled) without cross-tenant leakage", async () => {
    const pendingByKey = new Map<
      string,
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>>[]
    >()

    function TenantSwitchApp() {
      const [cacheKey, setCacheKey] = useState("org-1")
      const [enabled, setEnabled] = useState(true)
      return (
        <div>
          <button
            type="button"
            data-testid="tenant-org-2"
            onClick={() => setCacheKey("org-2")}
          >
            Org 2
          </button>
          <button
            type="button"
            data-testid="tenant-org-3"
            onClick={() => setCacheKey("org-3")}
          >
            Org 3
          </button>
          <button
            type="button"
            data-testid="tenant-toggle-enabled"
            onClick={() => setEnabled((v) => !v)}
          >
            Toggle Enabled
          </button>
          <AsyncFacetHarness
            testId="tenant-facet"
            options={{
              cacheKey,
              enabled,
              debounceMs: 0,
              keepPreviousData: true,
              fetcher: ({ query }) => {
                const key = `${cacheKey}:${query}`
                const deferred =
                  createDeferred<
                    AsyncFacetFetchResult<FacetOption<string>, string>
                  >()
                const list = pendingByKey.get(key) ?? []
                list.push(deferred)
                pendingByKey.set(key, list)
                return deferred.promise
              },
            }}
          />
        </div>
      )
    }

    const screen = await render(<TenantSwitchApp />)
    const root = screen.getByTestId("tenant-facet")

    await expect.element(root).toHaveAttribute("data-status", "loading")
    pendingByKey
      .get("org-1:")
      ?.at(-1)
      ?.resolve({
        items: [makeOption("org-1-secret")],
        nextCursor: "org1-c1",
        hasMore: true,
        totalCount: 10,
      })
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "org-1-secret")
    await expect.element(root).toHaveAttribute("data-has-more", "true")
    await expect.element(root).toHaveAttribute("data-next-cursor", "org1-c1")
    await expect.element(root).toHaveAttribute("data-total-count", "10")

    // 1. Switch cacheKey while enabled with keepPreviousData=true: must enter "loading"
    //    with zero org-1 items (never "refetching" with stale cross-tenant pages).
    await screen.getByTestId("tenant-org-2").click()
    await expect.element(root).toHaveAttribute("data-status", "loading")
    await expect.element(root).toHaveAttribute("data-initial-loading", "true")
    await expect.element(root).toHaveAttribute("data-refetching", "false")
    await expect.element(root).toHaveAttribute("data-items", "")
    await expect.element(root).toHaveAttribute("data-size", "0")
    await expect.element(root).toHaveAttribute("data-has-more", "false")
    await expect.element(root).toHaveAttribute("data-next-cursor", "")
    await expect.element(root).toHaveAttribute("data-total-count", "")

    // Even if org-2 fails with keepPreviousData=true, org-1 pages must stay cleared.
    pendingByKey
      .get("org-2:")
      ?.at(-1)
      ?.reject(new Error("Org 2 temporary outage"))
    await expect.element(root).toHaveAttribute("data-status", "error")
    await expect.element(root).toHaveAttribute("data-items", "")
    await expect.element(root).toHaveAttribute("data-size", "0")

    // Retry recovers org-2 cleanly.
    await screen.getByTestId("tenant-facet-retry").click()
    pendingByKey
      .get("org-2:")
      ?.at(-1)
      ?.resolve({
        items: [makeOption("org-2-secret")],
        nextCursor: "org2-c1",
        hasMore: true,
        totalCount: 4,
      })
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "org-2-secret")

    // 2. Disable (close overlay), then switch cacheKey to org-3 while disabled:
    //    must invalidate immediately to "idle" with zero org-2 items/cursors.
    await screen.getByTestId("tenant-toggle-enabled").click()
    await expect.element(root).toHaveAttribute("data-status", "success")
    await screen.getByTestId("tenant-org-3").click()
    await expect.element(root).toHaveAttribute("data-status", "idle")
    await expect.element(root).toHaveAttribute("data-items", "")
    await expect.element(root).toHaveAttribute("data-size", "0")
    await expect.element(root).toHaveAttribute("data-has-more", "false")
    await expect.element(root).toHaveAttribute("data-next-cursor", "")
    await expect.element(root).toHaveAttribute("data-total-count", "")

    // Re-enabling starts cleanly in "loading" for org-3 without showing org-2 data.
    await screen.getByTestId("tenant-toggle-enabled").click()
    await expect.element(root).toHaveAttribute("data-status", "loading")
    await expect.element(root).toHaveAttribute("data-items", "")
    pendingByKey
      .get("org-3:")
      ?.at(-1)
      ?.resolve({
        items: [makeOption("org-3-item")],
      })
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "org-3-item")
  })

  it("preserves previously loaded pages when disabled mid-refetch with keepPreviousData=true while still resetting loading/keepPreviousData=false to idle", async () => {
    const pendingByQuery = new Map<
      string,
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>>[]
    >()
    const signalsByQuery = new Map<string, AbortSignal[]>()

    function DisableRefetchApp() {
      const [enabled, setEnabled] = useState(true)
      return (
        <div>
          <button
            type="button"
            data-testid="toggle-refetch-enabled"
            onClick={() => setEnabled((v) => !v)}
          >
            Toggle Enabled
          </button>
          <AsyncFacetHarness
            testId="refetch-disable"
            options={{
              enabled,
              debounceMs: 0,
              keepPreviousData: true,
              maxCacheEntries: 0,
              fetcher: ({ query, signal }) => {
                const sigs = signalsByQuery.get(query) ?? []
                sigs.push(signal)
                signalsByQuery.set(query, sigs)
                const deferred =
                  createDeferred<
                    AsyncFacetFetchResult<FacetOption<string>, string>
                  >()
                const list = pendingByQuery.get(query) ?? []
                list.push(deferred)
                pendingByQuery.set(query, list)
                return deferred.promise
              },
            }}
          />
        </div>
      )
    }

    const screen = await render(<DisableRefetchApp />)
    const root = screen.getByTestId("refetch-disable")

    pendingByQuery
      .get("")
      ?.at(-1)
      ?.resolve({
        items: [makeOption("root-a")],
        nextCursor: "root-c1",
        hasMore: true,
        totalCount: 20,
      })
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "root-a")
    await expect.element(root).toHaveAttribute("data-next-cursor", "root-c1")

    // Start a new query -> enters "refetching" with prior pages visible while "xyz" is in flight.
    const input = root.getByRole("textbox", { name: "Search options" })
    await input.fill("xyz")
    await expect.element(root).toHaveAttribute("data-status", "refetching")
    await expect.element(root).toHaveAttribute("data-items", "root-a")

    // Disable before "xyz" resolves: aborts in-flight refetch and settles cleanly to "success"
    // while preserving previously loaded pages and pagination metadata.
    await screen.getByTestId("toggle-refetch-enabled").click()
    expect(signalsByQuery.get("xyz")?.at(-1)?.aborted).toBe(true)
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-loading", "false")
    await expect.element(root).toHaveAttribute("data-refetching", "false")
    await expect.element(root).toHaveAttribute("data-items", "root-a")
    await expect.element(root).toHaveAttribute("data-size", "1")
    await expect.element(root).toHaveAttribute("data-has-more", "true")
    await expect.element(root).toHaveAttribute("data-next-cursor", "root-c1")
    await expect.element(root).toHaveAttribute("data-total-count", "20")

    // Late resolution of aborted "xyz" request must be ignored.
    pendingByQuery
      .get("xyz")
      ?.at(-1)
      ?.resolve({ items: [makeOption("aborted-late")] })
    await waitMs(20)
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "root-a")

    // Re-enabling enters "refetching" (keeping prior items visible) and resolves to "xyz-fresh".
    await screen.getByTestId("toggle-refetch-enabled").click()
    await expect.element(root).toHaveAttribute("data-status", "refetching")
    await expect.element(root).toHaveAttribute("data-items", "root-a")
    pendingByQuery
      .get("xyz")
      ?.at(-1)
      ?.resolve({ items: [makeOption("xyz-fresh")] })
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "xyz-fresh")
  })

  it("bypasses debounceMs on escape, close-reset, and fresh LRU cache hits while still debouncing stale revalidations", async () => {
    const uncachedCalls: string[] = []
    const uncachedScreen = await render(
      <AsyncFacetHarness
        testId="immediate-reasons"
        options={{
          debounceMs: 200,
          maxCacheEntries: 0,
          fetcher: async ({ query }) => {
            uncachedCalls.push(query)
            return [makeOption(`${query || "root"}-${uncachedCalls.length}`)]
          },
        }}
      />,
    )
    const uncachedRoot = uncachedScreen.getByTestId("immediate-reasons")
    await expect.element(uncachedRoot).toHaveAttribute("data-items", "root-1")

    const uncachedInput = uncachedRoot.getByRole("textbox", {
      name: "Search options",
    })
    await uncachedInput.fill("foo")
    await expect.element(uncachedRoot).toHaveAttribute("data-items", "foo-2")

    // "escape" reason bypasses 200ms debounce immediately
    const callsBeforeEscape = uncachedCalls.length
    await uncachedScreen.getByTestId("immediate-reasons-escape").click()
    await waitMs(40)
    expect(uncachedCalls.length).toBe(callsBeforeEscape + 1)
    expect(uncachedCalls.at(-1)).toBe("")
    await expect.element(uncachedRoot).toHaveAttribute("data-items", "root-3")

    await uncachedInput.fill("bar")
    await expect.element(uncachedRoot).toHaveAttribute("data-items", "bar-4")

    // "close-reset" reason bypasses 200ms debounce immediately
    const callsBeforeCloseReset = uncachedCalls.length
    await uncachedScreen.getByTestId("immediate-reasons-close-reset").click()
    await waitMs(40)
    expect(uncachedCalls.length).toBe(callsBeforeCloseReset + 1)
    expect(uncachedCalls.at(-1)).toBe("")
    await expect.element(uncachedRoot).toHaveAttribute("data-items", "root-5")

    // Fresh LRU cache hits resolve immediately without waiting for debounceMs (200ms),
    // while expired entries still wait for debounceMs before revalidating.
    const cachedCalls: string[] = []
    const cachedScreen = await render(
      <AsyncFacetHarness
        testId="cached-immediate"
        options={{
          debounceMs: 200,
          cacheTtlMs: 300,
          fetcher: async ({ query }) => {
            cachedCalls.push(query)
            return [makeOption(`${query || "all"}-${cachedCalls.length}`)]
          },
        }}
      />,
    )
    const cachedRoot = cachedScreen.getByTestId("cached-immediate")
    await expect.element(cachedRoot).toHaveAttribute("data-items", "all-1")

    const cachedInput = cachedRoot.getByRole("textbox", {
      name: "Search options",
    })
    await cachedInput.fill("alpha")
    await expect.element(cachedRoot).toHaveAttribute("data-items", "alpha-2")
    expect(cachedCalls).toEqual(["", "alpha"])

    // Backspace/change back to fresh cached "" via normal input-change -> immediate (< 50ms), zero network call!
    await cachedInput.fill("")
    await waitMs(40)
    await expect.element(cachedRoot).toHaveAttribute("data-items", "all-1")
    expect(cachedCalls).toEqual(["", "alpha"])

    // Wait past TTL (300ms) -> "alpha" is now stale, so typing "alpha" must debounce (no immediate fetch at 40ms)
    await waitMs(330)
    await cachedInput.fill("alpha")
    await waitMs(40)
    expect(cachedCalls).toEqual(["", "alpha"])
    await expect.element(cachedRoot).toHaveAttribute("data-items", "alpha-3")
    expect(cachedCalls).toEqual(["", "alpha", "alpha"])
  })

  it("prevents an in-flight loadMore response from repopulating the LRU cache after clearCache()", async () => {
    const fetchCalls: { query: string; page: number }[] = []
    let page1Deferred:
      Deferred<AsyncFacetFetchResult<FacetOption<string>, string>> | undefined

    const screen = await render(
      <AsyncFacetHarness
        testId="clear-cache-race"
        options={{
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
              createDeferred<
                AsyncFacetFetchResult<FacetOption<string>, string>
              >()
            return page1Deferred.promise
          },
        }}
      />,
    )

    const root = screen.getByTestId("clear-cache-race")
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "p0-1")

    // Start loadMore (page 1 in flight), then call clearCache() before it resolves
    await screen.getByTestId("clear-cache-race-load-more").click()
    await expect.element(root).toHaveAttribute("data-loading-more", "true")
    expect(page1Deferred).toBeDefined()

    await screen.getByTestId("clear-cache-race-clear-cache").click()

    // Resolve page 1 -> updates active UI cleanly, but MUST NOT repopulate the cleared cache
    page1Deferred?.resolve({
      items: [makeOption("p1-late")],
      nextCursor: null,
      hasMore: false,
    })
    await expect.element(root).toHaveAttribute("data-items", "p0-1,p1-late")
    await expect.element(root).toHaveAttribute("data-loading-more", "false")

    // Navigate away to "other" and back to "" -> must fetch "" fresh instead of hitting stale cache
    const input = root.getByRole("textbox", { name: "Search options" })
    await input.fill("other")
    await expect.element(root).toHaveAttribute("data-items", "other-1")

    const callsBeforeReturn = fetchCalls.length
    await screen.getByTestId("clear-cache-race-clear").click()
    await expect
      .element(root)
      .toHaveAttribute("data-items", `p0-${callsBeforeReturn + 1}`)
    expect(fetchCalls.length).toBe(callsBeforeReturn + 1)
  })

  it("preserves stable retry, loadMore, and retryLoadMore callback identities across query, pagination, error, and enabled transitions", async () => {
    let shouldFail = false
    const snapshots: UseAsyncFacetItemsResult<FacetOption<string>, string>[] =
      []

    function StabilityWrapper() {
      const [enabled, setEnabled] = useState(true)
      return (
        <StrictMode>
          <div>
            <button
              type="button"
              data-testid="toggle-enabled"
              onClick={() => setEnabled((prev) => !prev)}
            >
              Toggle
            </button>
            <AsyncFacetHarness
              testId="stable-callbacks"
              onSnapshot={(res) => snapshots.push(res)}
              options={{
                enabled,
                debounceMs: 0,
                fetcher: async ({ query, page }) => {
                  if (shouldFail) {
                    throw new Error("boom")
                  }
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
              }}
            />
          </div>
        </StrictMode>
      )
    }

    const screen = await render(<StabilityWrapper />)
    const root = screen.getByTestId("stable-callbacks")
    await expect.element(root).toHaveAttribute("data-status", "success")

    const initialSnapshot = snapshots[0]
    expect(initialSnapshot).toBeDefined()

    // Trigger loadMore -> state transitions (isLoadingMore, pages, hasMore)
    await screen.getByTestId("stable-callbacks-load-more").click()
    await expect.element(root).toHaveAttribute("data-items", "root-p0,root-p1")

    // Trigger query change into error -> retry
    shouldFail = true
    const input = root.getByRole("textbox", { name: "Search options" })
    await input.fill("alpha")
    await expect.element(root).toHaveAttribute("data-status", "error")

    shouldFail = false
    await screen.getByTestId("stable-callbacks-retry").click()
    await expect.element(root).toHaveAttribute("data-status", "success")
    await expect.element(root).toHaveAttribute("data-items", "alpha-p0")

    // Toggle enabled off and back on
    await screen.getByTestId("toggle-enabled").click()
    await screen.getByTestId("toggle-enabled").click()
    await expect.element(root).toHaveAttribute("data-status", "success")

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
