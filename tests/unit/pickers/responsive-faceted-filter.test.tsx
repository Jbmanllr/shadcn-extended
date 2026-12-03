import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  FacetedFilterClear,
  FacetedFilterCollection,
  FacetedFilterEmpty,
  FacetedFilterError,
  FacetedFilterFooter,
  FacetedFilterGroup,
  FacetedFilterGroupLabel,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterLoading,
  FacetedFilterReset,
  FacetedFilterRetry,
  FacetedFilterSelectAll,
  FacetedFilterSeparator,
  FacetedFilterStatus,
  FacetedFilterTrigger,
  FacetedFilterTriggerBadges,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  FacetedFilterViewport,
  flattenFacetVirtualRows as facetedFlattenFacetVirtualRows,
  groupFacetOptions as facetedGroupFacetOptions,
  isFacetItemCollection as facetedIsFacetItemCollection,
  isGroupedFacetItems as facetedIsGroupedFacetItems,
  mergeFacetPages as facetedMergeFacetPages,
  useFacetedFilter as facetedUseFacetedFilter,
  useFacetedFilterFilteredItems as facetedUseFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync as facetedUseFacetedFilterVirtualSync,
} from "@/components/ui/faceted-filter"
import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterClear,
  ResponsiveFacetedFilterCollection,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterEmpty,
  ResponsiveFacetedFilterError,
  ResponsiveFacetedFilterFooter,
  ResponsiveFacetedFilterGroup,
  ResponsiveFacetedFilterGroupLabel,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterLoadMore,
  ResponsiveFacetedFilterLoading,
  ResponsiveFacetedFilterReset,
  ResponsiveFacetedFilterRetry,
  ResponsiveFacetedFilterSelectAll,
  ResponsiveFacetedFilterSeparator,
  ResponsiveFacetedFilterStatus,
  ResponsiveFacetedFilterTrigger,
  ResponsiveFacetedFilterTriggerBadges,
  ResponsiveFacetedFilterTriggerClear,
  ResponsiveFacetedFilterTriggerGroup,
  ResponsiveFacetedFilterViewport,
  createFacetItems,
  flattenFacetVirtualRows,
  groupFacetOptions,
  isFacetItemCollection,
  isGroupedFacetItems,
  mergeFacetPages,
  useFacetedFilter,
  useFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync,
} from "@/components/ui/responsive-faceted-filter"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import type { SelectionCommitContextValue } from "@/components/ui/selection-commit"
import {
  ResponsiveFiltersProvider,
  areFilterRecordsEqual,
  countActiveFilters,
  createResponsiveFiltersStore,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"
import { ResponsiveFacetedFilterDemo } from "../../../registry/base/examples/pickers/responsive-faceted-filter-demo"

const STATUS_ITEMS = createFacetItems([
  { value: "backlog", label: "Backlog", count: 12 },
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 0 },
  { value: "done", label: "Done", count: 21 },
])

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
])

interface HubDemoFilters {
  readonly status: readonly string[]
  readonly priority: string | null
}

function createMockHub(options?: {
  readonly surface?: ResponsiveFiltersSurface
  readonly open?: boolean
  readonly activeFacet?: string | null
  readonly value?: HubDemoFilters
  readonly committedValue?: HubDemoFilters
  readonly resetValue?: HubDemoFilters
  readonly onShellRender?: (props: HubFacetShellProps) => void
}): ResponsiveFiltersContextValue<HubDemoFilters> {
  const surface = options?.surface ?? "drawer"
  const value: HubDemoFilters = options?.value ?? {
    status: ["todo"],
    priority: "high",
  }
  const committedValue: HubDemoFilters = options?.committedValue ?? value
  const resetValue: HubDemoFilters = options?.resetValue ?? {
    status: [],
    priority: null,
  }

  const PassthroughShell = (shellProps: HubFacetShellProps) => {
    options?.onShellRender?.(shellProps)
    return (
      <section
        data-mock-shell=""
        data-summary={
          typeof shellProps.summary === "string" ? shellProps.summary : ""
        }
        data-can-clear={String(Boolean(shellProps.canClear))}
      >
        <h3>{shellProps.title}</h3>
        {shellProps.children}
      </section>
    )
  }

  const selectionCommit: SelectionCommitContextValue<HubDemoFilters> = {
    state: {
      value,
      committedValue,
      resetValue,
      mode: surface === "bar" ? "immediate" : "staged",
      isDirty: !areFilterRecordsEqual(value, committedValue),
      isEmpty: countActiveFilters(value) === 0,
      canCommit: true,
      canClear: countActiveFilters(value) > 0,
      canReset: !areFilterRecordsEqual(value, resetValue),
    },
    actions: {
      select: vi.fn(),
      commit: vi.fn(() => true),
      clear: vi.fn(),
      reset: vi.fn(),
      discard: vi.fn(),
      cancel: vi.fn(),
    },
    meta: {
      activeSurface: surface === "bar" ? "native" : surface,
      edge: surface === "bar" ? undefined : "bottom",
    },
  }

  return {
    state: {
      value,
      committedValue,
      resetValue,
      mode: surface === "bar" ? "immediate" : "staged",
      isDirty: !areFilterRecordsEqual(value, committedValue),
      isEmpty: countActiveFilters(value) === 0,
      canCommit: true,
      canClear: countActiveFilters(value) > 0,
      canReset: !areFilterRecordsEqual(value, resetValue),
      activeCount: countActiveFilters(value),
      committedActiveCount: countActiveFilters(committedValue),
      surface,
      edge: surface === "bar" ? undefined : "bottom",
      open: options?.open ?? true,
      activeFacet: options?.activeFacet ?? "status",
    },
    actions: {
      setFilter: vi.fn(),
      clearFilter: vi.fn(),
      resetFilter: vi.fn(),
      discardFilter: vi.fn(),
      commit: vi.fn(() => true),
      clearAll: vi.fn(),
      resetAll: vi.fn(),
      discardAll: vi.fn(),
      cancel: vi.fn(),
      openFacet: vi.fn(),
      closeFacet: vi.fn(),
      registerSliceConstraint: vi.fn(() => () => {}),
    },
    meta: {
      HubFacetShell: PassthroughShell,
      selectionCommit,
      hasHubState: true,
      emptyFilters: { status: [], priority: null },
      resetFilters: resetValue,
      dismissPolicy: "discard",
    },
  }
}

describe("ResponsiveFacetedFilter DRY exports & SSR", () => {
  it("directly aliases all shared FacetedFilter sub-modules, hooks, and facet-items helpers", () => {
    expect(ResponsiveFacetedFilterTrigger).toBe(FacetedFilterTrigger)
    expect(ResponsiveFacetedFilterTriggerGroup).toBe(FacetedFilterTriggerGroup)
    expect(ResponsiveFacetedFilterTriggerClear).toBe(FacetedFilterTriggerClear)
    expect(ResponsiveFacetedFilterTriggerBadges).toBe(
      FacetedFilterTriggerBadges,
    )
    expect(ResponsiveFacetedFilterInput).toBe(FacetedFilterInput)
    expect(ResponsiveFacetedFilterViewport).toBe(FacetedFilterViewport)
    expect(ResponsiveFacetedFilterList).toBe(FacetedFilterList)
    expect(ResponsiveFacetedFilterItem).toBe(FacetedFilterItem)
    expect(ResponsiveFacetedFilterGroup).toBe(FacetedFilterGroup)
    expect(ResponsiveFacetedFilterGroupLabel).toBe(FacetedFilterGroupLabel)
    expect(ResponsiveFacetedFilterCollection).toBe(FacetedFilterCollection)
    expect(ResponsiveFacetedFilterSeparator).toBe(FacetedFilterSeparator)
    expect(ResponsiveFacetedFilterEmpty).toBe(FacetedFilterEmpty)
    expect(ResponsiveFacetedFilterLoading).toBe(FacetedFilterLoading)
    expect(ResponsiveFacetedFilterStatus).toBe(FacetedFilterStatus)
    expect(ResponsiveFacetedFilterError).toBe(FacetedFilterError)
    expect(ResponsiveFacetedFilterRetry).toBe(FacetedFilterRetry)
    expect(ResponsiveFacetedFilterSelectAll).toBe(FacetedFilterSelectAll)
    expect(ResponsiveFacetedFilterLoadMore).toBe(FacetedFilterLoadMore)
    expect(ResponsiveFacetedFilterClear).toBe(FacetedFilterClear)
    expect(ResponsiveFacetedFilterReset).toBe(FacetedFilterReset)

    expect(useFacetedFilter).toBe(facetedUseFacetedFilter)
    expect(useFacetedFilterFilteredItems).toBe(
      facetedUseFacetedFilterFilteredItems,
    )
    expect(useFacetedFilterVirtualSync).toBe(facetedUseFacetedFilterVirtualSync)
    expect(groupFacetOptions).toBe(facetedGroupFacetOptions)
    expect(mergeFacetPages).toBe(facetedMergeFacetPages)
    expect(flattenFacetVirtualRows).toBe(facetedFlattenFacetVirtualRows)
    expect(isFacetItemCollection).toBe(facetedIsFacetItemCollection)
    expect(isGroupedFacetItems).toBe(facetedIsGroupedFacetItems)
  })

  it("renders searchable multiple-select trigger badges & split-button quick clear deterministically via O(1) collection on the server", () => {
    const html = renderToString(
      <ResponsiveFacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        defaultValue={["todo", "in-progress"]}
      >
        <ResponsiveFacetedFilterTriggerGroup>
          <ResponsiveFacetedFilterTrigger />
          <ResponsiveFacetedFilterTriggerClear />
        </ResponsiveFacetedFilterTriggerGroup>
        <ResponsiveFacetedFilterContent>
          <ResponsiveFacetedFilterInput placeholder="Filter status..." />
          <ResponsiveFacetedFilterList>
            {(item) => (
              <ResponsiveFacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </ResponsiveFacetedFilterItem>
            )}
          </ResponsiveFacetedFilterList>
          <ResponsiveFacetedFilterEmpty>
            No results found.
          </ResponsiveFacetedFilterEmpty>
          <ResponsiveFacetedFilterFooter />
        </ResponsiveFacetedFilterContent>
      </ResponsiveFacetedFilter>,
    )

    expect(html).toContain("Status")
    expect(html).toContain("Todo")
    expect(html).toContain("In Progress")
    expect(html).toContain('data-slot="faceted-filter-trigger-group"')
    expect(html).toContain('data-slot="faceted-filter-trigger-clear"')
    expect(html).toContain('data-slot="faceted-filter-trigger-badges"')
  })

  it("renders count badge when more than maxBadges items are committed and supports searchless single-select SSR", () => {
    const htmlMulti = renderToString(
      <ResponsiveFacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        defaultValue={["backlog", "todo", "in-progress"]}
      >
        <ResponsiveFacetedFilterTrigger maxBadges={2} />
        <ResponsiveFacetedFilterContent>
          <ResponsiveFacetedFilterList>
            {(item) => (
              <ResponsiveFacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </ResponsiveFacetedFilterItem>
            )}
          </ResponsiveFacetedFilterList>
        </ResponsiveFacetedFilterContent>
      </ResponsiveFacetedFilter>,
    )
    expect(htmlMulti).toContain("3 selected")
    // Preserves stock Trigger & Badge data-slots and provides sr-only unit on numeric mobile badge.
    expect(htmlMulti).toContain('data-slot="popover-trigger"')
    expect(htmlMulti).not.toContain(
      'data-slot="responsive-faceted-filter-trigger"',
    )
    expect(htmlMulti).toContain('data-faceted-filter-part="trigger"')
    expect(htmlMulti).toContain('data-slot="badge"')
    expect(htmlMulti).toContain('data-faceted-filter-part="count-mobile"')
    expect(htmlMulti).toContain('<span class="sr-only">3 selected</span>')
    expect(htmlMulti).toContain('data-icon="inline-start"')
    expect(htmlMulti).toContain('aria-hidden="true"')
    expect(htmlMulti).not.toMatch(/<svg[^>]*size-3\.5/)

    const htmlSingle = renderToString(
      <ResponsiveFacetedFilter
        title="Priority"
        selectionMode="single"
        items={PRIORITY_ITEMS}
        defaultValue="high"
      >
        <ResponsiveFacetedFilterTrigger />
        <ResponsiveFacetedFilterContent>
          <ResponsiveFacetedFilterList>
            {(item) => (
              <ResponsiveFacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </ResponsiveFacetedFilterItem>
            )}
          </ResponsiveFacetedFilterList>
        </ResponsiveFacetedFilterContent>
      </ResponsiveFacetedFilter>,
    )
    expect(htmlSingle).toContain("Priority")
    expect(htmlSingle).toContain("High")
  })

  it("preserves InputGroupInput data-slot='input-group-control', supports interchangeable FacetedFilter* parts, passes resolveLabel summaries & bounds-aware canClear to HubFacetShell, and sets tabIndex='0' on searchless Combobox.List", () => {
    const hub = createMockHub({
      surface: "drawer",
      open: true,
      activeFacet: "status",
      value: { status: ["out-of-window-id"], priority: "high" },
    })
    const store = createResponsiveFiltersStore(hub.state)

    const searchableHtml = renderToString(
      <ResponsiveFiltersProvider value={hub} store={store}>
        <ResponsiveFacetedFilter
          name="status"
          title="Status"
          items={STATUS_ITEMS}
          selectedOptions={[
            { value: "out-of-window-id", label: "Archived Sprint" },
          ]}
          minSelection={1}
          defaultInputValue="todo"
          disabled
        >
          <FacetedFilterTrigger />
          <ResponsiveFacetedFilterContent>
            <FacetedFilterInput placeholder="Filter status..." />
            <FacetedFilterViewport>
              <FacetedFilterList>
                {(item) => (
                  <FacetedFilterItem
                    key={item.value}
                    value={item.value}
                    count={item.count}
                  >
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
            </FacetedFilterViewport>
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </ResponsiveFiltersProvider>,
    )

    // CRITICAL: InputGroupInput keeps stock data-slot="input-group-control" so InputGroup focus ring works!
    expect(searchableHtml).toContain('data-slot="input-group-control"')
    expect(searchableHtml).toContain('data-faceted-filter-part="input"')
    expect(searchableHtml).toContain('data-slot="faceted-filter-input-wrapper"')
    expect(searchableHtml).toContain('data-picker-zone="header"')
    expect(searchableHtml).toContain('data-slot="faceted-filter-viewport"')
    expect(searchableHtml).toContain('data-responsive-overlay-body=""')
    expect(searchableHtml).toContain(
      'data-slot="responsive-faceted-filter-frame"',
    )
    expect(searchableHtml).not.toContain(
      'data-slot="responsive-faceted-filter-input"',
    )
    expect(searchableHtml).not.toContain("any-pointer-coarse:text-base")
    // Clear search button receives disabled state and expanded >= 44px touch hit target.
    expect(searchableHtml).toContain('aria-label="Clear search"')
    expect(searchableHtml).toContain("disabled")
    expect(searchableHtml).toContain("after:-inset-2.5")
    // HubFacetShell receives resolveLabel-based summary and bounds-aware canClear=false!
    expect(searchableHtml).toContain('data-summary="Archived Sprint"')
    expect(searchableHtml).toContain('data-can-clear="false"')
    // Dead data-selected-value attribute is removed.
    expect(searchableHtml).not.toContain("data-selected-value")

    // Searchless facet exposes canonical data-slot="faceted-filter-list" and tabIndex="0".
    const searchlessHtml = renderToString(
      <ResponsiveFiltersProvider value={hub} store={store}>
        <ResponsiveFacetedFilter
          name="priority"
          title="Priority"
          selectionMode="single"
          items={PRIORITY_ITEMS}
        >
          <ResponsiveFacetedFilterTrigger />
          <ResponsiveFacetedFilterContent>
            <ResponsiveFacetedFilterList>
              {(item) => (
                <ResponsiveFacetedFilterItem
                  key={item.value}
                  value={item.value}
                >
                  {item.label}
                </ResponsiveFacetedFilterItem>
              )}
            </ResponsiveFacetedFilterList>
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </ResponsiveFiltersProvider>,
    )

    expect(searchlessHtml).toContain('data-slot="faceted-filter-list"')
    expect(searchlessHtml).toContain('tabindex="0"')
  })

  it("enforces discriminated selectionMode type contracts at compile time", () => {
    const _validMultiple = (
      <ResponsiveFacetedFilter
        selectionMode="multiple"
        items={STATUS_ITEMS}
        minSelection={1}
        maxSelection={3}
        selectedOrder="pinned-on-open"
        hasMore
      />
    )
    const _validSingle = (
      <ResponsiveFacetedFilter
        selectionMode="single"
        items={PRIORITY_ITEMS}
        minSelection={1}
        closeOnSelect={false}
      />
    )
    const _invalidMultipleCloseOnSelect = (
      // @ts-expect-error closeOnSelect is disallowed on multiple selectionMode
      <ResponsiveFacetedFilter
        selectionMode="multiple"
        items={STATUS_ITEMS}
        closeOnSelect={true}
      />
    )
    const _invalidSingleMax = (
      // @ts-expect-error maxSelection is disallowed on single selectionMode
      <ResponsiveFacetedFilter
        selectionMode="single"
        items={PRIORITY_ITEMS}
        maxSelection={2}
      />
    )
    const _invalidSingleMin = (
      // @ts-expect-error single selectionMode only allows minSelection 0 | 1
      <ResponsiveFacetedFilter
        selectionMode="single"
        items={PRIORITY_ITEMS}
        minSelection={2}
      />
    )
    expect([
      _validMultiple,
      _validSingle,
      _invalidMultipleCloseOnSelect,
      _invalidSingleMax,
      _invalidSingleMin,
    ]).toHaveLength(5)
  })

  it("renders ResponsiveFacetedFilterDemo cleanly on the server", () => {
    const html = renderToString(<ResponsiveFacetedFilterDemo />)
    expect(html).toContain("Status")
    expect(html).toContain("Todo")
    expect(html).toContain("In Progress")
    expect(html).toContain("Priority")
    expect(html).toContain("High")
  })

  it("forwards className and props on custom-render ResponsiveFacetedFilterTrigger and stamps data-picker-zone=footer on FacetedFilterFooter in adapted Drawer", () => {
    const triggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveFacetedFilter items={STATUS_ITEMS} title="Status">
          <ResponsiveFacetedFilterTrigger
            render={<button type="button" className="px-4" />}
            className="uppercase"
            aria-label="Responsive status filter"
            data-testid="rff-custom-trigger"
          />
        </ResponsiveFacetedFilter>
      </ResponsiveProvider>,
    )

    expect(triggerHtml).toContain("px-4")
    expect(triggerHtml).toContain("uppercase")
    expect(triggerHtml).toContain('aria-label="Responsive status filter"')
    expect(triggerHtml).toContain('data-testid="rff-custom-trigger"')

    const hub = createMockHub({
      surface: "drawer",
      activeFacet: "status",
    })
    const footerHtml = renderToString(
      <ResponsiveFiltersProvider value={hub}>
        <ResponsiveFacetedFilter
          name="status"
          title="Status"
          items={STATUS_ITEMS}
        >
          <ResponsiveFacetedFilterContent>
            <ResponsiveFacetedFilterList>
              {(item) => (
                <ResponsiveFacetedFilterItem
                  key={item.value}
                  value={item.value}
                >
                  {item.label}
                </ResponsiveFacetedFilterItem>
              )}
            </ResponsiveFacetedFilterList>
            <FacetedFilterFooter />
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </ResponsiveFiltersProvider>,
    )

    expect(footerHtml).toContain('data-slot="faceted-filter-footer"')
    expect(footerHtml).toContain('data-picker-zone="footer"')
  })
})
