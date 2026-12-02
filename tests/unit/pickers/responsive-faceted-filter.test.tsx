import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterEmpty,
  ResponsiveFacetedFilterFooter,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterTrigger,
} from "@/components/ui/responsive-faceted-filter"
import type { SelectionCommitContextValue } from "@/components/ui/selection-commit"
import {
  ResponsiveFiltersProvider,
  areFilterRecordsEqual,
  countActiveFilters,
  createFacetItems,
  createResponsiveFiltersStore,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"
import { ResponsiveFacetedFilterDemo } from "../../../registry/base/examples/pickers/responsive-faceted-filter-demo"

const STATUS_ITEMS = createFacetItems([
  { value: "backlog", label: "Backlog", count: 12 },
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 5 },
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
}): ResponsiveFiltersContextValue<HubDemoFilters> {
  const surface = options?.surface ?? "drawer"
  const value: HubDemoFilters = options?.value ?? {
    status: ["todo"],
    priority: "high",
  }
  const committedValue: HubDemoFilters = options?.committedValue ?? value

  const PassthroughShell = ({ children, title }: HubFacetShellProps) => (
    <section data-mock-shell="">
      <h3>{title}</h3>
      {children}
    </section>
  )

  const selectionCommit: SelectionCommitContextValue<HubDemoFilters> = {
    state: {
      value,
      committedValue,
      resetValue: { status: [], priority: null },
      mode: surface === "bar" ? "immediate" : "staged",
      isDirty: !areFilterRecordsEqual(value, committedValue),
      isEmpty: countActiveFilters(value) === 0,
      canCommit: true,
      canClear: countActiveFilters(value) > 0,
      canReset: !areFilterRecordsEqual(value, { status: [], priority: null }),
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
      resetValue: { status: [], priority: null },
      mode: surface === "bar" ? "immediate" : "staged",
      isDirty: !areFilterRecordsEqual(value, committedValue),
      isEmpty: countActiveFilters(value) === 0,
      canCommit: true,
      canClear: countActiveFilters(value) > 0,
      canReset: !areFilterRecordsEqual(value, { status: [], priority: null }),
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
      resetFilters: { status: [], priority: null },
      dismissPolicy: "discard",
    },
  }
}

describe("ResponsiveFacetedFilter SSR", () => {
  it("renders searchable multiple-select trigger badges deterministically via O(1) collection on the server", () => {
    const html = renderToString(
      <ResponsiveFacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        defaultValue={["todo", "in-progress"]}
      >
        <ResponsiveFacetedFilterTrigger />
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
    expect(htmlMulti).toContain('<span class="sr-only"> selected</span>')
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

  it("preserves InputGroupInput data-slot='input-group-control', disables clear button when disabled, and sets tabIndex='0' on searchless Combobox.List", () => {
    const hub = createMockHub({
      surface: "drawer",
      open: true,
      activeFacet: "status",
    })
    const store = createResponsiveFiltersStore(hub.state)

    const searchableHtml = renderToString(
      <ResponsiveFiltersProvider value={hub} store={store}>
        <ResponsiveFacetedFilter
          name="status"
          title="Status"
          items={STATUS_ITEMS}
          defaultInputValue="todo"
          disabled
        >
          <ResponsiveFacetedFilterTrigger />
          <ResponsiveFacetedFilterContent>
            <ResponsiveFacetedFilterInput placeholder="Filter status..." />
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

    // CRITICAL: InputGroupInput keeps stock data-slot="input-group-control" so InputGroup focus ring works!
    expect(searchableHtml).toContain('data-slot="input-group-control"')
    expect(searchableHtml).toContain('data-faceted-filter-part="input"')
    expect(searchableHtml).not.toContain(
      'data-slot="responsive-faceted-filter-input"',
    )
    expect(searchableHtml).not.toContain("any-pointer-coarse:text-base")
    // Clear search button receives disabled state and expanded >= 44px touch hit target.
    expect(searchableHtml).toContain('aria-label="Clear search"')
    expect(searchableHtml).toContain("disabled")
    expect(searchableHtml).toContain("after:-inset-2.5")
    // Dead data-selected-value attribute is removed.
    expect(searchableHtml).not.toContain("data-selected-value")

    // Searchless facet exposes tabIndex="0" on Combobox.List for Tab/Shift+Tab keyboard reachability.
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

    expect(searchlessHtml).toContain(
      'data-slot="responsive-faceted-filter-list"',
    )
    expect(searchlessHtml).toContain('tabindex="0"')
  })

  it("renders ResponsiveFacetedFilterDemo cleanly on the server", () => {
    const html = renderToString(<ResponsiveFacetedFilterDemo />)
    expect(html).toContain("Status")
    expect(html).toContain("Todo")
    expect(html).toContain("In Progress")
    expect(html).toContain("Priority")
    expect(html).toContain("High")
  })
})
