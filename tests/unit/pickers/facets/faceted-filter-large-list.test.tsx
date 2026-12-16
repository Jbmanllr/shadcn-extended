import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  FacetedFilter,
  FacetedFilterContent,
  FacetedFilterGroupLabel,
  FacetedFilterInline,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterSelectAll,
  FacetedFilterTrigger,
  FacetedFilterViewport,
  createFacetItems,
  flattenFacetVirtualRows,
  useFacetedFilter,
  useFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync,
  type FacetGroup,
  type FacetOption,
} from "@/components/ui/shadcn-extended/faceted-filter"
import { useVirtualFacetList } from "@/hooks/use-virtual-facet-list"

const LARGE_OPTIONS: readonly FacetOption[] = Array.from(
  { length: 12 },
  (_, idx) => ({
    value: `opt-${idx}`,
    label: `Option ${idx}`,
  }),
)

const LARGE_ITEMS = createFacetItems(LARGE_OPTIONS)

function FacetStateProbe() {
  const { state, actions, meta } = useFacetedFilter()
  return (
    <div
      data-probe=""
      data-surface={state.surface}
      data-virtualized={String(state.virtualized)}
      data-has-more={String(state.hasMore)}
      data-is-incomplete={String(state.isIncomplete)}
      data-is-loading-more={String(state.isLoadingMore)}
      data-has-load-more-error={String(state.hasLoadMoreError)}
      data-aria-setsize={
        state.ariaSetSize === undefined ? "none" : String(state.ariaSetSize)
      }
      data-has-scroll-ref={String(
        typeof meta.scrollContainerRef === "object" &&
          meta.scrollContainerRef !== null &&
          "current" in meta.scrollContainerRef,
      )}
      data-has-load-more-action={String(typeof actions.loadMore === "function")}
      data-has-retry-load-more-action={String(
        typeof actions.retryLoadMore === "function",
      )}
    />
  )
}

describe("FacetedFilter large-list & pagination SSR contracts", () => {
  it("exposes pagination props, derived ARIA/error state, and scrollContainerRef via useFacetedFilter", () => {
    const html = renderToString(
      <FacetedFilterInline
        title="Items"
        items={LARGE_ITEMS}
        virtualized
        hasMore
        isLoadingMore
        loadMoreError={new Error("Page 2 failed")}
        onLoadMore={() => {}}
        onRetryLoadMore={() => {}}
        totalCount={250}
      >
        <FacetStateProbe />
        <FacetedFilterSelectAll />
        <FacetedFilterList>
          {LARGE_OPTIONS.slice(0, 3).map((item, idx) => (
            <FacetedFilterItem key={item.value} value={item.value} index={idx}>
              {item.label}
            </FacetedFilterItem>
          ))}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )

    expect(html).toContain('data-surface="inline"')
    expect(html).toContain('data-virtualized="true"')
    expect(html).toContain('data-has-more="true"')
    expect(html).toContain('data-is-incomplete="true"')
    expect(html).toContain('data-is-loading-more="true"')
    expect(html).toContain('data-has-load-more-error="true"')
    expect(html).toContain('data-aria-setsize="250"')
    expect(html).toContain('data-has-scroll-ref="true"')
    expect(html).toContain('data-has-load-more-action="true"')
    expect(html).toContain('data-has-retry-load-more-action="true"')
    // SelectAll is hidden when state.isIncomplete === true
    expect(html).not.toContain('data-slot="faceted-filter-select-all"')
  })

  it("emits exact aria-setsize: L for complete virtualized lists, Math.max(L, totalCount + K) with pinned out-of-window items, and -1 for unknown paginated totals", () => {
    // 1. Complete virtualized list with client-side filter query narrowing 12 items down to 3 ("Option 1", "Option 10", "Option 11")
    const filteredHtml = renderToString(
      <FacetedFilterInline
        title="Filtered"
        items={LARGE_ITEMS}
        virtualized
        inputValue="Option 1"
      >
        <FacetedFilterList>
          {[LARGE_OPTIONS[1]!, LARGE_OPTIONS[10]!, LARGE_OPTIONS[11]!].map(
            (item, idx) => (
              <FacetedFilterItem
                key={item.value}
                value={item.value}
                index={idx}
              >
                {item.label}
              </FacetedFilterItem>
            ),
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(filteredHtml).toContain('aria-setsize="3"')
    expect(filteredHtml).toContain('aria-posinset="1"')
    expect(filteredHtml).toContain('aria-posinset="3"')
    expect(filteredHtml).not.toContain("[content-visibility:auto]")

    // 2. Unknown paginated total -> aria-setsize="-1"
    const unknownTotalHtml = renderToString(
      <FacetedFilterInline title="Unknown" items={LARGE_ITEMS} hasMore>
        <FacetedFilterList>
          {LARGE_OPTIONS.slice(0, 2).map((item, idx) => (
            <FacetedFilterItem key={item.value} value={item.value} index={idx}>
              {item.label}
            </FacetedFilterItem>
          ))}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(unknownTotalHtml).toContain('aria-setsize="-1"')
    expect(unknownTotalHtml).toContain('aria-posinset="1"')
    expect(unknownTotalHtml).toContain("[content-visibility:auto]")

    // 3. Known server totalCount + K pinned out-of-window items -> Math.max(L, totalCount + K)
    const pinnedHtml = renderToString(
      <FacetedFilterInline
        title="Pinned"
        items={LARGE_ITEMS}
        filter={null}
        hasMore
        totalCount={50}
        selectedOrder="pinned-unmatched"
        value={["archived-1", "archived-2"]}
        selectedOptions={[
          { value: "archived-1", label: "Archived 1" },
          { value: "archived-2", label: "Archived 2" },
        ]}
      >
        <FacetStateProbe />
        <FacetedFilterList>
          <FacetedFilterItem value="archived-1" index={0}>
            Archived 1
          </FacetedFilterItem>
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    // totalCount (50) + K (2) = 52
    expect(pinnedHtml).toContain('data-aria-setsize="52"')
    expect(pinnedHtml).toContain('aria-setsize="52"')
    expect(pinnedHtml).toContain('aria-posinset="1"')
  })

  it("accepts pagination props on Popover FacetedFilter root as well", () => {
    const html = renderToString(
      <FacetedFilter
        title="Remote"
        items={LARGE_ITEMS}
        hasMore
        isLoadingMore={false}
        loadMoreError={null}
        onLoadMore={() => {}}
        onRetryLoadMore={() => {}}
        totalCount={100}
      >
        <FacetStateProbe />
        <FacetedFilterTrigger />
        <FacetedFilterContent>
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterContent>
      </FacetedFilter>,
    )

    expect(html).toContain('data-has-more="true"')
    expect(html).toContain('data-is-incomplete="true"')
    expect(html).toContain('data-has-load-more-error="false"')
    expect(html).toContain('data-aria-setsize="100"')
  })

  it("renders FacetedFilterViewport as a single Zone 2 scroll container without nesting on FacetedFilterList, and places FacetedFilterLoadMore outside role=listbox", () => {
    const html = renderToString(
      <FacetedFilterInline
        title="Paginated"
        items={LARGE_ITEMS}
        hasMore
        onLoadMore={() => {}}
      >
        <FacetedFilterViewport>
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
          <FacetedFilterLoadMore />
        </FacetedFilterViewport>
      </FacetedFilterInline>,
    )

    // Strictly ONE viewport scroll container (FacetedFilterList did not create a nested one)
    const viewportMatches = html.match(/data-slot="faceted-filter-viewport"/g)
    expect(viewportMatches).toHaveLength(1)

    // FacetedFilterLoadMore defaults to mode="load-more" with coarse-pointer 44px gating on Native Surface
    expect(html).toContain('data-slot="faceted-filter-load-more"')
    expect(html).toContain('data-mode="load-more"')
    expect(html).toContain('data-status="idle"')
    expect(html).not.toContain('data-state="')
    expect(html).toMatch(
      /data-slot="faceted-filter-load-more-button"[^>]*class="[^"]*any-pointer-coarse:min-h-11/,
    )
    expect(html).not.toMatch(
      /data-slot="faceted-filter-load-more-button"[^>]*class="[^"]*(?:^|\s)min-h-11(?:\s|")/,
    )
    expect(html).toContain("Load more")

    // LoadMore appears AFTER role="listbox" closes (strictly outside listbox)
    const listboxIndex = html.indexOf('role="listbox"')
    const loadMoreIndex = html.indexOf('data-slot="faceted-filter-load-more"')
    expect(listboxIndex).toBeGreaterThan(-1)
    expect(loadMoreIndex).toBeGreaterThan(listboxIndex)
  })

  it("renders FacetedFilterLoadMore loading state (disabled + aria-busy), non-destructive error + Retry, and hides when complete", () => {
    const loadingHtml = renderToString(
      <FacetedFilterInline
        title="Paginated"
        items={LARGE_ITEMS}
        hasMore
        isLoadingMore
        onLoadMore={() => {}}
      >
        <FacetedFilterViewport>
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
          <FacetedFilterLoadMore loadingLabel="Fetching next page..." />
        </FacetedFilterViewport>
      </FacetedFilterInline>,
    )
    expect(loadingHtml).toContain('data-status="loading"')
    expect(loadingHtml).toContain("data-loading=")
    expect(loadingHtml).not.toContain('data-state="')
    expect(loadingHtml).toContain("disabled")
    expect(loadingHtml).toContain('aria-busy="true"')
    expect(loadingHtml).toContain("Fetching next page...")
    // Uses stock Spinner without nested role="status" / aria-label inside <button>
    const spinnerTag = loadingHtml.match(
      /<svg[^>]*data-slot="spinner"[^>]*>/,
    )?.[0]
    expect(spinnerTag).toBeDefined()
    expect(spinnerTag).toContain('aria-hidden="true"')
    expect(spinnerTag).toContain('data-icon="inline-start"')
    expect(spinnerTag).not.toContain('role="status"')
    expect(spinnerTag).not.toContain('aria-label="Loading"')

    const errorHtml = renderToString(
      <FacetedFilterInline
        title="Paginated"
        items={LARGE_ITEMS}
        hasMore
        loadMoreError={new Error("Timeout")}
        onLoadMore={() => {}}
      >
        <FacetedFilterViewport>
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
          <FacetedFilterLoadMore
            errorLabel={(err) =>
              `Error: ${err instanceof Error ? err.message : "unknown"}`
            }
          />
        </FacetedFilterViewport>
      </FacetedFilterInline>,
    )
    expect(errorHtml).toContain("Option 0")
    expect(errorHtml).toContain('data-status="error"')
    expect(errorHtml).toContain("data-error=")
    expect(errorHtml).not.toContain('data-state="')
    expect(errorHtml).toContain('data-slot="faceted-filter-load-more-error"')
    expect(errorHtml).toContain('data-slot="faceted-filter-load-more-retry"')
    expect(errorHtml).toContain("any-pointer-coarse:min-h-11")
    expect(errorHtml).toContain('aria-live="polite"')
    expect(errorHtml).toContain("Error: Timeout")
    expect(errorHtml).toContain("Retry")

    const completeHtml = renderToString(
      <FacetedFilterInline title="Complete" items={LARGE_ITEMS} hasMore={false}>
        <FacetedFilterViewport>
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
          <FacetedFilterLoadMore />
        </FacetedFilterViewport>
      </FacetedFilterInline>,
    )
    expect(completeHtml).not.toContain('data-slot="faceted-filter-load-more"')
  })

  it("supports SSR rendering of grouped virtualized lists with useFacetedFilterFilteredItems, useVirtualFacetList, useFacetedFilterVirtualSync, and role=presentation group headers", () => {
    const groupedItems = createFacetItems<FacetOption<string>>([
      {
        value: "g1",
        label: "Group Alpha",
        items: [
          { value: "a1", label: "Alpha 1" },
          { value: "a2", label: "Alpha 2" },
        ],
      },
      {
        value: "g2",
        label: "Group Beta",
        items: [
          { value: "b1", label: "Beta 1" },
          { value: "b2", label: "Beta 2" },
        ],
      },
    ] satisfies readonly FacetGroup<FacetOption<string>>[])

    function VirtualGroupedBody() {
      const { meta } = useFacetedFilter()
      const filteredItems = useFacetedFilterFilteredItems()
      const virtual = useVirtualFacetList({
        items: filteredItems,
        getScrollElement: meta.getScrollElement,
        estimateItemHeight: 32,
        estimateGroupHeight: 28,
      })

      useFacetedFilterVirtualSync(virtual)

      const flattened = flattenFacetVirtualRows(filteredItems)
      expect(flattened.leafCount).toBe(4)

      return (
        <FacetedFilterViewport>
          <FacetedFilterList>
            <div role="presentation" style={{ height: virtual.totalSize }}>
              {virtual.virtualRows.map((entry) =>
                entry.row.kind === "group" ? (
                  <FacetedFilterGroupLabel key={entry.key}>
                    {entry.row.label}
                  </FacetedFilterGroupLabel>
                ) : (
                  <FacetedFilterItem
                    key={entry.key}
                    value={entry.row.item.value}
                    index={entry.row.leafIndex}
                  >
                    {entry.row.item.label}
                  </FacetedFilterItem>
                ),
              )}
            </div>
          </FacetedFilterList>
        </FacetedFilterViewport>
      )
    }

    const html = renderToString(
      <FacetedFilterInline
        title="Grouped Virtual"
        items={groupedItems}
        virtualized
      >
        <VirtualGroupedBody />
      </FacetedFilterInline>,
    )

    expect(html).toContain('role="presentation"')
    expect(html).toContain('data-slot="faceted-filter-group-label"')
    expect(html).toContain("Group Alpha")
    expect(html).toContain("Group Beta")
    expect(html).toContain('aria-setsize="4"')
    expect(html).toContain('aria-posinset="1"')
    expect(html).toContain('aria-posinset="4"')
    expect(html).not.toContain("[content-visibility:auto]")
  })
})
