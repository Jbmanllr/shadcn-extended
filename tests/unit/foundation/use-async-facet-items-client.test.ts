// @vitest-environment jsdom
import { act } from "react"
import { expect, it, vi } from "vitest"

import {
  useAsyncFacetItems,
  type AsyncFacetFetchParams,
} from "@/hooks/use-async-facet-items"
import { renderHook } from "../../setup/react-client"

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
  await act(async () => {})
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
