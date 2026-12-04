import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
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

    renderToString(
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
