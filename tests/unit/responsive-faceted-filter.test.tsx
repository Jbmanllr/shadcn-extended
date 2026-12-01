import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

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
import { createFacetItems } from "@/lib/responsive-filters-context"
import { ResponsiveFacetedFilterDemo } from "../../registry/base/examples/responsive-faceted-filter-demo"
import { assembleRegistryObject } from "../../scripts/build-registry.mjs"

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
      "Jbmanllr/shadcn-extended/responsive-popover",
      "Jbmanllr/shadcn-extended/use-input-capability",
      "Jbmanllr/shadcn-extended/selection-commit",
      "Jbmanllr/shadcn-extended/responsive-picker-frame",
      "Jbmanllr/shadcn-extended/responsive-filters-context",
    ])

    expect(demoItem?.type).toBe("registry:component")
  })
})
