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

import { ResponsiveFiltersDemo } from "../../registry/base/examples/responsive-filters-demo"
import { assembleRegistryObject } from "../../scripts/build-registry.mjs"

interface DemoFilters extends Record<string, unknown> {
  readonly status: string[]
  readonly priority: string | null
  readonly minScore: number | null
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

    // On mobile fallback ("drawer"), trigger displays committed active count (2 + 1 + 1 = 4).
    const drawerHtml = renderToString(
      <ResponsiveFilters<DemoFilters>
        defaultValue={initial}
        responsive={{ base: "drawer", lg: "bar" }}
      >
        <ResponsiveFiltersTrigger />
        <ResponsiveFiltersContent>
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
  })

  it("renders ResponsiveFiltersDemo cleanly on the server", () => {
    const html = renderToString(<ResponsiveFiltersDemo />)
    expect(html).toContain("Filters")
    expect(html).toContain("Committed:")
    expect(html).toContain("Status: Todo, In Progress")
    expect(html).toContain("Priority: High")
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
