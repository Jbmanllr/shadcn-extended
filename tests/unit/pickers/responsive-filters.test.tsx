import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterTrigger,
  createFacetItems,
} from "@/components/ui/responsive-faceted-filter"
import {
  ResponsiveFilters,
  ResponsiveFiltersApply,
  ResponsiveFiltersCancel,
  ResponsiveFiltersClear,
  ResponsiveFiltersContent,
  ResponsiveFiltersCount,
  ResponsiveFiltersDescription,
  ResponsiveFiltersFooter,
  ResponsiveFiltersHeader,
  ResponsiveFiltersItem,
  ResponsiveFiltersList,
  ResponsiveFiltersReset,
  ResponsiveFiltersTitle,
  ResponsiveFiltersTrigger,
  useResponsiveFilterSlice,
} from "@/components/ui/responsive-filters"
import {
  ResponsiveFiltersProvider,
  createResponsiveFiltersStore,
  deriveEmptyFilters,
  resolveSliceEmptyValue,
  type ResponsiveFiltersContextValue,
} from "@/lib/responsive-filters-context"

import { ResponsiveFiltersDemo } from "../../../registry/base/examples/pickers/responsive-filters-demo"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"

interface DemoFilters {
  readonly status: string[]
  readonly priority: string | null
  readonly minScore: number | null
}

interface PrimitiveFilters {
  readonly query: string
  readonly inStock: boolean
  readonly tags: string[]
}

const STATUS_ITEMS = createFacetItems([
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 5 },
  { value: "done", label: "Done", count: 21 },
])

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low" },
  { value: "high", label: "High" },
])

function MinScoreFacetBody() {
  const { state, actions } = useResponsiveFilterSlice<DemoFilters, "minScore">(
    "minScore",
    { emptyValue: null },
  )
  return (
    <div>
      <span>{`Score: ${state.value ?? "Any"}`}</span>
      <button type="button" onClick={() => actions.select(80)}>
        80+
      </button>
    </div>
  )
}

function InheritedMinScoreFacetBody() {
  // Zero-arg `useResponsiveFilterSlice()` inherits `name` and `emptyValue`
  // from enclosing `<ResponsiveFiltersItem>`.
  const { state } = useResponsiveFilterSlice<number | null>()
  return (
    <span data-inherited-score="">{`Inherited: ${state.value ?? "Any"}`}</span>
  )
}

describe("ResponsiveFilters SSR", () => {
  it("renders bar Native Surface and mobile Drawer trigger with committed counts deterministically on the server", () => {
    const initial: DemoFilters = {
      status: ["todo", "in-progress"],
      priority: "high",
      minScore: 80,
    }

    const barHtml = renderToString(
      <ResponsiveFilters<DemoFilters>
        defaultValue={initial}
        responsive={{ base: "bar" }}
      >
        <ResponsiveFiltersTrigger />
        <ResponsiveFiltersContent>
          <ResponsiveFiltersHeader>
            <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
            <ResponsiveFiltersDescription>
              Filter issues across facets.
            </ResponsiveFiltersDescription>
          </ResponsiveFiltersHeader>
          <ResponsiveFiltersList>
            <ResponsiveFacetedFilter
              name="status"
              title="Status"
              items={STATUS_ITEMS}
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
            <ResponsiveFiltersItem<DemoFilters, "minScore">
              name="minScore"
              title="Min Score"
              emptyValue={null}
            >
              <MinScoreFacetBody />
            </ResponsiveFiltersItem>
          </ResponsiveFiltersList>
          <ResponsiveFiltersFooter>
            <ResponsiveFiltersClear />
            <ResponsiveFiltersReset />
            <ResponsiveFiltersCancel />
            <ResponsiveFiltersApply>
              Apply <ResponsiveFiltersCount scope="draft" />
            </ResponsiveFiltersApply>
          </ResponsiveFiltersFooter>
        </ResponsiveFiltersContent>
      </ResponsiveFilters>,
    )

    expect(barHtml).toContain("Status")
    expect(barHtml).toContain("Todo")
    expect(barHtml).toContain("In Progress")
    expect(barHtml).toContain("Priority")
    expect(barHtml).toContain("High")
    expect(barHtml).toContain("Score: 80")

    // On mobile fallback ("drawer"), trigger displays committed active count (2 + 1 + 1 = 4)
    // with sr-only accessible unit, stock Badge data-slot, and data-icon="inline-start".
    const drawerHtml = renderToString(
      <ResponsiveFilters<DemoFilters>
        defaultValue={initial}
        responsive={{ base: "drawer", lg: "bar" }}
      >
        <ResponsiveFiltersTrigger />
        <ResponsiveFiltersContent initialFocus={false} showCloseButton={false}>
          <ResponsiveFiltersHeader>
            <ResponsiveFiltersTitle render={<h3 />}>
              Filters
            </ResponsiveFiltersTitle>
            <ResponsiveFiltersDescription render={<div />}>
              Narrow results
            </ResponsiveFiltersDescription>
          </ResponsiveFiltersHeader>
          <ResponsiveFiltersList>
            <ResponsiveFacetedFilter
              name="status"
              title="Status"
              items={STATUS_ITEMS}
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
          </ResponsiveFiltersList>
          <ResponsiveFiltersFooter />
        </ResponsiveFiltersContent>
      </ResponsiveFilters>,
    )

    expect(drawerHtml).toContain("Filters")
    expect(drawerHtml).toContain(">4<")
    expect(drawerHtml).toContain('<span class="sr-only"> active filters</span>')
    expect(drawerHtml).toContain('data-slot="badge"')
    expect(drawerHtml).toContain('data-filters-part="count"')
    expect(drawerHtml).toContain('data-icon="inline-start"')
    expect(drawerHtml).not.toContain("px-1.5")
    expect(drawerHtml).not.toContain("min-h-10")
  })

  it("supports ResponsiveFiltersItem zero-arg useResponsiveFilterSlice() inheritance and plain interface primitive filter models", () => {
    const inheritedHtml = renderToString(
      <ResponsiveFilters<DemoFilters>
        defaultValue={{ status: [], priority: null, minScore: 95 }}
        responsive={{ base: "bar" }}
      >
        <ResponsiveFiltersContent>
          <ResponsiveFiltersList>
            <ResponsiveFiltersItem<DemoFilters, "minScore">
              name="minScore"
              title="Min Score"
              emptyValue={null}
            >
              <InheritedMinScoreFacetBody />
            </ResponsiveFiltersItem>
          </ResponsiveFiltersList>
        </ResponsiveFiltersContent>
      </ResponsiveFilters>,
    )
    expect(inheritedHtml).toContain("Inherited: 95")

    // Verify primitive filter shapes preserve string/boolean defaults (never undefined).
    const initialPrimitives: PrimitiveFilters = {
      query: "bug",
      inStock: true,
      tags: ["urgent"],
    }
    const derived = deriveEmptyFilters(initialPrimitives)
    expect(derived).toEqual({
      query: "",
      inStock: false,
      tags: [],
    })
    expect(resolveSliceEmptyValue("bug")).toBe("")
    expect(resolveSliceEmptyValue(true)).toBe(false)

    const primitiveHtml = renderToString(
      <ResponsiveFilters<PrimitiveFilters>
        defaultValue={initialPrimitives}
        responsive={{ base: "drawer" }}
      >
        <ResponsiveFiltersTrigger />
        <ResponsiveFiltersContent>
          <ResponsiveFiltersList>
            <ResponsiveFiltersItem<PrimitiveFilters, "query">
              name="query"
              title="Search"
            >
              <span>Search body</span>
            </ResponsiveFiltersItem>
          </ResponsiveFiltersList>
        </ResponsiveFiltersContent>
      </ResponsiveFilters>,
    )
    // 1 (query) + 1 (inStock) + 1 (tags) = 3 active filters.
    expect(primitiveHtml).toContain(">3<")
  })

  it("renders ResponsiveFiltersDemo cleanly on the server", () => {
    const html = renderToString(<ResponsiveFiltersDemo />)
    expect(html).toContain("Filters")
    expect(html).toContain("Committed:")
    expect(html).toContain("Status: Todo, In Progress")
    expect(html).toContain("Priority: High")
  })

  it("isolates sibling filter slices via createResponsiveFiltersStore without changing unrelated slice snapshots", () => {
    const initialState: ResponsiveFiltersContextValue<DemoFilters>["state"] = {
      value: { status: ["todo"], priority: "high", minScore: 80 },
      committedValue: { status: ["todo"], priority: "high", minScore: 80 },
      mode: "staged",
      isDirty: false,
      isEmpty: false,
      canCommit: true,
      activeCount: 3,
      committedActiveCount: 3,
      surface: "drawer",
      edge: "bottom",
      open: true,
      activeFacet: "status",
    }

    const store = createResponsiveFiltersStore(initialState)
    const beforePriority = store.getSnapshot().value.priority
    const beforeMinScore = store.getSnapshot().value.minScore

    // Updating only the `status` slice preserves referential identity of sibling slices.
    store.setSnapshot({
      ...initialState,
      value: {
        ...initialState.value,
        status: ["todo", "done"],
      },
      isDirty: true,
      activeCount: 4,
    })

    expect(store.getSnapshot().value.status).toEqual(["todo", "done"])
    expect(Object.is(store.getSnapshot().value.priority, beforePriority)).toBe(
      true,
    )
    expect(Object.is(store.getSnapshot().value.minScore, beforeMinScore)).toBe(
      true,
    )
    expect(ResponsiveFiltersProvider).toBeDefined()
  })
})

describe("Ticket #54 registry dependency isolation", () => {
  it("declares exact dependencies for responsive-filters and responsive-filters-demo with zero motion/react and zero mandatory responsive-command", () => {
    const registry = assembleRegistryObject()
    const byName = new Map(registry.items.map((item) => [item.name, item]))

    const filtersItem = byName.get("responsive-filters")
    const demoItem = byName.get("responsive-filters-demo")

    expect(filtersItem).toBeDefined()
    expect(demoItem).toBeDefined()

    expect(filtersItem?.type).toBe("registry:ui")
    expect(filtersItem?.meta).toEqual({ base: "base", tier: 2 })
    expect(filtersItem?.dependencies).toEqual([
      "@base-ui/react",
      "cn",
      "lucide-react",
    ])
    expect(filtersItem?.registryDependencies).toEqual([
      "badge",
      "button",
      "drawer",
      "sheet",
      "separator",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-action-sheet",
      "Jbmanllr/shadcn-extended/selection-commit",
      "Jbmanllr/shadcn-extended/responsive-picker-frame",
      "Jbmanllr/shadcn-extended/responsive-filters-context",
      "Jbmanllr/shadcn-extended/responsive-engine",
    ])

    for (const item of [filtersItem, demoItem]) {
      const regDeps: readonly string[] = Array.isArray(
        item?.registryDependencies,
      )
        ? (item.registryDependencies as string[])
        : []
      const npmDeps: readonly string[] = Array.isArray(item?.dependencies)
        ? (item.dependencies as string[])
        : []
      expect(regDeps.some((dep) => dep.endsWith("responsive-command"))).toBe(
        false,
      )
      expect(npmDeps.some((dep) => dep.includes("motion"))).toBe(false)
    }

    expect(demoItem?.type).toBe("registry:component")
    expect(demoItem?.meta).toEqual({ base: "base", tier: 2 })
  })
})
