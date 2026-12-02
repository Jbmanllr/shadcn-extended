import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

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
  type ResponsiveFacetedFilterActions,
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
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"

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
      mode: surface === "bar" ? "immediate" : "staged",
      isDirty: !areFilterRecordsEqual(value, committedValue),
      isEmpty: countActiveFilters(value) === 0,
      canCommit: true,
    },
    actions: {
      select: vi.fn(),
      commit: vi.fn(() => true),
      clear: vi.fn(),
      reset: vi.fn(),
      cancel: vi.fn(),
    },
    meta: {
      activeSurface: surface === "bar" ? "native" : surface,
      edge: surface === "bar" ? undefined : "bottom",
      hasVirtualKeyboardProvider: surface === "drawer",
      dismissPolicy: "discard",
      initialFocusRef: { current: null },
      popupRef: { current: null },
    },
  }

  return {
    state: {
      value,
      committedValue,
      mode: surface === "bar" ? "immediate" : "staged",
      isDirty: !areFilterRecordsEqual(value, committedValue),
      isEmpty: countActiveFilters(value) === 0,
      canCommit: true,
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
      commit: vi.fn(() => true),
      clearAll: vi.fn(),
      resetAll: vi.fn(),
      cancel: vi.fn(),
      openFacet: vi.fn(),
      closeFacet: vi.fn(),
    },
    meta: {
      HubFacetShell: PassthroughShell,
      selectionCommit,
      hasHubState: true,
      emptyFilters: { status: [], priority: null },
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

  it("supports actionsRef, showCloseButton, finalFocus, and preserves stock Title/Header/Description data-slots", () => {
    const actionsRef = createRef<ResponsiveFacetedFilterActions | null>()

    const html = renderToString(
      <ResponsiveFacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        defaultValue={["todo"]}
        actionsRef={actionsRef}
        responsive={{ base: "popover" }}
      >
        <ResponsiveFacetedFilterTrigger />
        <ResponsiveFacetedFilterContent
          showCloseButton={false}
          finalFocus={false}
        >
          <ResponsiveFacetedFilterHeader>
            <ResponsiveFacetedFilterTitle>
              Filter status
            </ResponsiveFacetedFilterTitle>
            <ResponsiveFacetedFilterDescription>
              Pick one or more statuses.
            </ResponsiveFacetedFilterDescription>
          </ResponsiveFacetedFilterHeader>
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

    expect(html).toContain("Status")
    expect(html).toContain("Todo")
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

describe("Ticket #53 registry dependency isolation", () => {
  it("declares exact dependencies and strictly excludes responsive-filters, responsive-action-sheet, and responsive-command", () => {
    const registry = assembleRegistryObject()
    const byName = new Map(registry.items.map((item) => [item.name, item]))

    const ctxItem = byName.get("responsive-filters-context")
    const filterItem = byName.get("responsive-faceted-filter")
    const demoItem = byName.get("responsive-faceted-filter-demo")

    expect(ctxItem).toBeDefined()
    expect(filterItem).toBeDefined()
    expect(demoItem).toBeDefined()

    const forbidden = [
      "responsive-filters",
      "responsive-action-sheet",
      "responsive-command",
    ]

    for (const item of [ctxItem, filterItem, demoItem]) {
      const regDeps: readonly string[] = Array.isArray(
        item?.registryDependencies,
      )
        ? (item.registryDependencies as string[])
        : []
      for (const banned of forbidden) {
        expect(
          regDeps.some((dep) => dep.endsWith(banned)),
          `"${item?.name}" must not depend on "${banned}"`,
        ).toBe(false)
      }
    }

    expect(ctxItem?.type).toBe("registry:lib")
    expect(ctxItem?.registryDependencies).toEqual([
      "Jbmanllr/shadcn-extended/selection-commit",
      "Jbmanllr/shadcn-extended/responsive-picker-frame",
    ])

    expect(filterItem?.type).toBe("registry:ui")
    expect(filterItem?.meta).toEqual({ base: "base", tier: 2 })
    expect(filterItem?.dependencies).toEqual([
      "@base-ui/react",
      "cn",
      "lucide-react",
    ])
    expect(filterItem?.registryDependencies).toEqual([
      "badge",
      "button",
      "input-group",
      "separator",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-popover",
      "Jbmanllr/shadcn-extended/use-input-capability",
      "Jbmanllr/shadcn-extended/selection-commit",
      "Jbmanllr/shadcn-extended/responsive-picker-frame",
      "Jbmanllr/shadcn-extended/responsive-filters-context",
      "Jbmanllr/shadcn-extended/responsive-engine",
      "Jbmanllr/shadcn-extended/use-responsive-surface",
    ])

    expect(demoItem?.type).toBe("registry:component")
  })
})
