import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import {
  FacetedFilterDescription,
  FacetedFilterFooter,
  FacetedFilterHeader,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterTitle,
  FacetedFilterTrigger,
  FacetedFilterViewport,
} from "@/components/ui/faceted-filter"
import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterDescription,
  ResponsiveFacetedFilterEmpty,
  ResponsiveFacetedFilterFooter,
  ResponsiveFacetedFilterHeader,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterTitle,
  ResponsiveFacetedFilterTrigger,
  ResponsiveFacetedFilterTriggerClear,
  ResponsiveFacetedFilterTriggerGroup,
  createFacetItems,
  type ResponsiveFacetedFilterContentProps,
  type ResponsiveFacetedFilterProps,
} from "@/components/ui/responsive-faceted-filter"
import {
  resolveOverlayShowCloseButton,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  ResponsiveFiltersProvider,
  areFilterRecordsEqual,
  countActiveFilters,
  createResponsiveFiltersStore,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"
import { ResponsiveFacetedFilterDemo } from "../../../../registry/shadcn/examples/pickers/responsive-faceted-filter-demo"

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
      hasHubState: true,
      emptyFilters: { status: [], priority: null },
      resetFilters: resetValue,
      dismissPolicy: "discard",
    },
  }
}

describe("ResponsiveFacetedFilter SSR", () => {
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

  it("supports custom TBreakpoint generic maps and discriminated narrowed onCancel types (#210)", () => {
    type CustomBreakpoint = "base" | "tablet" | "desktop"

    const customResponsive = (
      <ResponsiveFacetedFilter<
        { readonly value: string; readonly label: string },
        CustomBreakpoint
      >
        title="Status"
        items={STATUS_ITEMS}
        responsive={{ base: "drawer", tablet: "sheet", desktop: "popover" }}
        onCancel={(draft) => {
          expectTypeOf(draft).toEqualTypeOf<string[]>()
        }}
      >
        <ResponsiveFacetedFilterTrigger />
      </ResponsiveFacetedFilter>
    )

    const singleCancel = (
      <ResponsiveFacetedFilter
        title="Priority"
        selectionMode="single"
        items={PRIORITY_ITEMS}
        onCancel={(draft) => {
          expectTypeOf(draft).toEqualTypeOf<string | null>()
        }}
      >
        <ResponsiveFacetedFilterTrigger />
      </ResponsiveFacetedFilter>
    )

    const html = renderToString(
      <ResponsiveProvider
        breakpoints={{ tablet: "40rem", desktop: "64rem" } as const}
        defaultResponsive="tablet"
        ssrBreakpoint="tablet"
      >
        {customResponsive}
        {singleCancel}
      </ResponsiveProvider>,
    )

    expect(html).toContain("Status")
    expect(html).toContain("Priority")
  })

  it("resolves harmonized ResponsiveShowCloseButton defaults across Drawer and Sheet (#210)", () => {
    expectTypeOf<
      ResponsiveFacetedFilterContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()

    const optInDrawer: ResponsiveShowCloseButton<"drawer" | "sheet"> = {
      drawer: true,
    }
    expect(resolveOverlayShowCloseButton(undefined, "sheet")).toBe(true)
    expect(resolveOverlayShowCloseButton(undefined, "drawer")).toBe(false)
    expect(resolveOverlayShowCloseButton(optInDrawer, "drawer")).toBe(true)
    expect(resolveOverlayShowCloseButton(optInDrawer, "sheet")).toBe(true)
    expect(resolveOverlayShowCloseButton(false, "sheet")).toBe(false)
    expect(resolveOverlayShowCloseButton({ sheet: false }, "sheet")).toBe(false)
  })

  it("delegates Header, Title, and Description through FacetedFilterRenderAdapter across standalone and hub-adapted modes", () => {
    expect(ResponsiveFacetedFilterHeader).toBe(FacetedFilterHeader)
    expect(ResponsiveFacetedFilterTitle).toBe(FacetedFilterTitle)
    expect(ResponsiveFacetedFilterDescription).toBe(FacetedFilterDescription)

    const hub = createMockHub({ surface: "drawer", open: true })
    const adaptedHtml = renderToString(
      <ResponsiveFiltersProvider value={hub}>
        <ResponsiveFacetedFilter
          name="status"
          title="Status"
          items={STATUS_ITEMS}
        >
          <ResponsiveFacetedFilterTrigger />
          <ResponsiveFacetedFilterContent>
            <ResponsiveFacetedFilterHeader>
              <ResponsiveFacetedFilterTitle>
                Hidden in hub
              </ResponsiveFacetedFilterTitle>
              <ResponsiveFacetedFilterDescription>
                Hidden description
              </ResponsiveFacetedFilterDescription>
            </ResponsiveFacetedFilterHeader>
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
    expect(adaptedHtml).not.toContain("Hidden in hub")
    expect(adaptedHtml).not.toContain("Hidden description")
    expect(adaptedHtml).toContain('data-mock-shell=""')

    // Discriminated single vs multiple union type checks on ResponsiveFacetedFilterProps
    const _validSingle: ResponsiveFacetedFilterProps = {
      selectionMode: "single",
      value: "high",
      onValueChange: (val) => {
        expectTypeOf(val).toEqualTypeOf<string | null>()
      },
      onCancel: (draft) => {
        expectTypeOf(draft).toEqualTypeOf<string | null>()
      },
      minSelection: 1,
      closeOnSelect: false,
    }
    const _validMultiple: ResponsiveFacetedFilterProps = {
      value: ["todo"],
      onValueChange: (val) => {
        expectTypeOf(val).toEqualTypeOf<string[]>()
      },
      onCancel: (draft) => {
        expectTypeOf(draft).toEqualTypeOf<string[]>()
      },
      minSelection: 1,
      maxSelection: 3,
    }
    // @ts-expect-error maxSelection is disallowed in single mode
    const _invalidSingleMax: ResponsiveFacetedFilterProps = {
      selectionMode: "single",
      maxSelection: 2,
    }
    // @ts-expect-error closeOnSelect is disallowed in multiple mode
    const _invalidMultipleCloseOnSelect: ResponsiveFacetedFilterProps = {
      selectionMode: "multiple",
      closeOnSelect: true,
    }
    expect(_validSingle.selectionMode).toBe("single")
    expect(_validMultiple.maxSelection).toBe(3)
    expect(_invalidSingleMax.selectionMode).toBe("single")
    expect(_invalidMultipleCloseOnSelect.selectionMode).toBe("multiple")
  })

  it("uses logical me-auto on default footer clear and reset actions", () => {
    const clearHtml = renderToString(
      <ResponsiveFacetedFilter
        open
        items={createFacetItems([{ value: "todo", label: "Todo" }])}
        defaultValue={["todo"]}
        responsive={{ base: "sheet" }}
      >
        <ResponsiveFacetedFilterFooter />
      </ResponsiveFacetedFilter>,
    )
    const resetHtml = renderToString(
      <ResponsiveFacetedFilter
        open
        items={createFacetItems([
          { value: "todo", label: "Todo" },
          { value: "done", label: "Done" },
        ])}
        minSelection={1}
        defaultValue={["todo"]}
        resetValue={["done"]}
        responsive={{ base: "sheet" }}
      >
        <ResponsiveFacetedFilterFooter />
      </ResponsiveFacetedFilter>,
    )
    expect(clearHtml).toContain("me-auto")
    expect(clearHtml).not.toContain("mr-auto")
    expect(resetHtml).toContain("me-auto")
    expect(resetHtml).not.toContain("mr-auto")
  })

  it("omits hub-committing Apply from ResponsiveFacetedFilterFooter visibility='always' inside a hub and forwards hub adapted content props (#239)", () => {
    const capturedShellProps: HubFacetShellProps[] = []
    const hub = createMockHub({
      surface: "drawer",
      open: true,
      activeFacet: "status",
      onShellRender: (shellProps) => {
        capturedShellProps.push(shellProps)
      },
    })

    const html = renderToString(
      <ResponsiveFiltersProvider value={hub}>
        <ResponsiveFacetedFilter
          name="status"
          title="Status"
          items={STATUS_ITEMS}
          disabled
        >
          <ResponsiveFacetedFilterContent
            className="max-w-md"
            initialFocus={false}
            aria-label="Custom Status Panel"
            data-custom-hub="yes"
          >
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
            <ResponsiveFacetedFilterFooter visibility="always" />
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </ResponsiveFiltersProvider>,
    )

    expect(html).not.toContain('data-slot="responsive-faceted-filter-apply"')
    expect(capturedShellProps).toHaveLength(1)
    expect(capturedShellProps[0]?.disabled).toBe(true)
    expect(capturedShellProps[0]?.contentClassName).toBe("max-w-md")
    expect(capturedShellProps[0]?.initialFocus).toBe(false)
    expect(capturedShellProps[0]?.contentAriaLabel).toBe("Custom Status Panel")
    expect(capturedShellProps[0]?.contentProps).toMatchObject({
      "data-custom-hub": "yes",
    })
  })
})
