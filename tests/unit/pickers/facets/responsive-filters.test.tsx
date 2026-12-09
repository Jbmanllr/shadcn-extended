import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import { DrilldownProvider } from "@/components/ui/responsive-drilldown"
import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterHeader,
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
  useResponsiveFilters,
  type ResponsiveFiltersContextValue,
  type ResponsiveFiltersProps,
} from "@/components/ui/responsive-filters"
import { resolveForcedNativeNonModal } from "@/components/ui/responsive-overlay"
import type { ResponsiveModalProp } from "@/lib/responsive-engine"
import {
  deriveEmptyFilters,
  resolveSliceEmptyValue,
} from "@/lib/responsive-filters-context"

import { ResponsiveFiltersDemo } from "../../../../registry/shadcn/examples/pickers/responsive-filters-demo"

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

  it("exposes resetValue, canClear, canReset, resetFilters, discardAll, discardFilter, and registerSliceConstraint on ResponsiveFilters context", () => {
    const resetBaseline: DemoFilters = {
      status: ["todo"],
      priority: "high",
      minScore: null,
    }
    const currentValue: DemoFilters = {
      status: ["done"],
      priority: "low",
      minScore: 80,
    }
    const captured: {
      hub: ResponsiveFiltersContextValue<DemoFilters> | null
    } = { hub: null }

    function HubProbe({
      onCapture,
    }: {
      readonly onCapture: (
        hub: ResponsiveFiltersContextValue<DemoFilters>,
      ) => void
    }) {
      onCapture(useResponsiveFilters<DemoFilters>())
      return null
    }

    renderToString(
      <ResponsiveFilters<DemoFilters>
        value={currentValue}
        resetValue={resetBaseline}
        emptyValue={{ status: [], priority: null, minScore: null }}
        onValueChange={() => {}}
        responsive={{ base: "bar" }}
      >
        <HubProbe
          onCapture={(hub) => {
            captured.hub = hub
          }}
        />
      </ResponsiveFilters>,
    )

    expect(captured.hub!.state.resetValue).toEqual(resetBaseline)
    expect(captured.hub!.state.canClear).toBe(true)
    expect(captured.hub!.state.canReset).toBe(true)
    expect(captured.hub!.meta.resetFilters).toEqual(resetBaseline)
    expect(typeof captured.hub!.actions.discardAll).toBe("function")
    expect(typeof captured.hub!.actions.discardFilter).toBe("function")
    expect(typeof captured.hub!.actions.registerSliceConstraint).toBe(
      "function",
    )
  })

  it("narrows modal prop to drawer | sheet and forces bar non-modal (#211)", () => {
    expectTypeOf<ResponsiveFiltersProps["modal"]>().toEqualTypeOf<
      ResponsiveModalProp<"drawer" | "sheet"> | undefined
    >()

    expect(resolveForcedNativeNonModal(true, "bar")).toEqual({
      bar: false,
      drawer: true,
      sheet: true,
    })
    expect(resolveForcedNativeNonModal("trap-focus", "bar")).toEqual({
      bar: false,
      drawer: "trap-focus",
      sheet: "trap-focus",
    })
    expect(
      resolveForcedNativeNonModal(
        { drawer: false, sheet: "trap-focus" },
        "bar",
      ),
    ).toEqual({
      bar: false,
      drawer: false,
      sheet: "trap-focus",
    })
  })

  it("renders ResponsiveFiltersTrigger custom render, nativeButton=false, disabled, and data-filters-part=trigger (#211)", () => {
    const defaultHtml = renderToString(
      <ResponsiveFilters<DemoFilters>
        defaultValue={{ status: ["todo"], priority: null, minScore: null }}
        responsive={{ base: "drawer" }}
      >
        <ResponsiveFiltersTrigger />
      </ResponsiveFilters>,
    )
    expect(defaultHtml).toContain('data-filters-part="trigger"')

    const customHtml = renderToString(
      <ResponsiveFilters<DemoFilters>
        defaultValue={{ status: ["todo"], priority: null, minScore: null }}
        responsive={{ base: "drawer" }}
      >
        <ResponsiveFiltersTrigger
          render={<span role="button" tabIndex={0} data-custom-trigger="yes" />}
          nativeButton={false}
          disabled
        />
      </ResponsiveFilters>,
    )
    expect(customHtml).toContain('data-custom-trigger="yes"')
    expect(customHtml).toContain('data-filters-part="trigger"')
    expect(customHtml).toContain('aria-disabled="true"')
    expect(customHtml).not.toContain('type="button"')
  })

  it("omits preset-overriding rounded-sm and font-normal classes on ResponsiveFiltersCount stock Badge", () => {
    const html = renderToString(
      <ResponsiveFilters<DemoFilters>
        defaultValue={{
          status: ["todo", "done"],
          priority: "high",
          minScore: null,
        }}
        responsive={{ base: "drawer" }}
      >
        <ResponsiveFiltersTrigger />
      </ResponsiveFilters>,
    )
    const badgeTags =
      html.match(/<span[^>]*data-filters-part="count"[^>]*>/g) ?? []
    expect(badgeTags.length).toBe(1)
    expect(badgeTags[0]).not.toContain("rounded-sm")
    expect(badgeTags[0]).not.toContain("font-normal")
    expect(badgeTags[0]).toContain("tabular-nums")
  })

  it("reads active sheet drill-down state per facet via responsive-drilldown without coupling to responsive-action-sheet", () => {
    const html = renderToString(
      <ResponsiveFilters<DemoFilters>
        open
        defaultValue={{ status: ["todo"], priority: "high", minScore: null }}
        responsive={{ base: "sheet" }}
      >
        <DrilldownProvider controlledSectionId="status">
          <ResponsiveFiltersHeader className="pe-4">
            <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
          </ResponsiveFiltersHeader>
          <ResponsiveFiltersHeader>
            <ResponsiveFiltersTitle>Default clearance</ResponsiveFiltersTitle>
          </ResponsiveFiltersHeader>
          <ResponsiveFiltersItem<DemoFilters> name="status" title="Status">
            <span>Status body</span>
          </ResponsiveFiltersItem>
          <ResponsiveFiltersItem<DemoFilters> name="priority" title="Priority">
            <span>Priority body</span>
          </ResponsiveFiltersItem>
        </DrilldownProvider>
      </ResponsiveFilters>,
    )

    const statusTrigger =
      html.match(
        /<button[^>]*data-slot="responsive-filters-facet-trigger"[^>]*data-facet="status"[^>]*>/,
      )?.[0] ?? ""
    const priorityTrigger =
      html.match(
        /<button[^>]*data-slot="responsive-filters-facet-trigger"[^>]*data-facet="priority"[^>]*>/,
      )?.[0] ?? ""
    expect(statusTrigger).toContain('aria-expanded="true"')
    expect(priorityTrigger).toContain('aria-expanded="false"')

    const headerTags =
      html.match(/<div[^>]*data-filters-part="header"[^>]*>/g) ?? []
    expect(headerTags).toHaveLength(2)
    expect(headerTags[0]).toContain('data-has-close=""')
    expect(headerTags[0]).toContain("pe-4")
    expect(headerTags[0]).not.toContain("pe-12")
    expect(headerTags[1]).toContain('data-has-close=""')
    expect(headerTags[1]).toContain("pe-12")

    const standaloneFacetHtml = renderToString(
      <ResponsiveFacetedFilter
        open
        title="Status"
        items={STATUS_ITEMS}
        responsive={{ base: "sheet" }}
      >
        <ResponsiveFacetedFilterHeader>
          <span>Status</span>
        </ResponsiveFacetedFilterHeader>
      </ResponsiveFacetedFilter>,
    )
    const rffHeader =
      standaloneFacetHtml.match(
        /<div[^>]*data-faceted-filter-part="header"[^>]*>/,
      )?.[0] ?? ""
    expect(rffHeader).toBeTruthy()
    expect(rffHeader).not.toContain("pe-12")
    expect(rffHeader).not.toContain("data-has-close")
  })

  it("uses RTL logical utilities and flips hub facet trigger chevron on adapted surfaces", () => {
    const drawerHeaderHtml = renderToString(
      <ResponsiveFilters
        open
        responsive={{ base: "drawer" }}
        defaultValue={{ status: ["todo"], priority: [] }}
      >
        <ResponsiveFiltersHeader>
          <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
        </ResponsiveFiltersHeader>
      </ResponsiveFilters>,
    )
    expect(drawerHeaderHtml).toContain(
      "group-data-[swipe-axis=y]/drawer-popup:text-start",
    )
    expect(drawerHeaderHtml).not.toContain(
      "group-data-[swipe-axis=y]/drawer-popup:text-left",
    )

    const rowHtml = renderToString(
      <ResponsiveFilters
        open
        responsive={{ base: "sheet" }}
        defaultValue={{ status: ["todo"], priority: [] }}
      >
        <DrilldownProvider>
          <ResponsiveFiltersItem<DemoFilters> name="status" title="Status">
            <ResponsiveFacetedFilter title="Status" items={STATUS_ITEMS}>
              <ResponsiveFacetedFilterTrigger />
            </ResponsiveFacetedFilter>
          </ResponsiveFiltersItem>
        </DrilldownProvider>
      </ResponsiveFilters>,
    )
    expect(rowHtml).toContain("text-start")
    expect(rowHtml).toContain("ms-auto")
    expect(rowHtml).toMatch(
      /<svg[^>]*class="[^"]*lucide-chevron-right[^"]*\brtl:rotate-180\b[^"]*"/,
    )
    expect(rowHtml).not.toMatch(/\b(text-left|ml-auto)\b/)
  })

  it("skips summary evaluation on bar ResponsiveFiltersItem and uses 44x44 coarse hit pad on compact ResponsiveFiltersTrigger (#239)", () => {
    const summarySpy = vi.fn((value: number | null) =>
      value !== null ? `${value}+` : undefined,
    )

    renderToString(
      <ResponsiveFilters<DemoFilters>
        defaultValue={{ status: [], priority: null, minScore: 80 }}
        responsive={{ base: "bar" }}
      >
        <ResponsiveFiltersContent>
          <ResponsiveFiltersList>
            <ResponsiveFiltersItem<DemoFilters, "minScore">
              name="minScore"
              title="Min Score"
              emptyValue={null}
              summary={summarySpy}
            >
              <InheritedMinScoreFacetBody />
            </ResponsiveFiltersItem>
          </ResponsiveFiltersList>
        </ResponsiveFiltersContent>
      </ResponsiveFilters>,
    )

    expect(summarySpy).not.toHaveBeenCalled()

    const compactTriggerHtml = renderToString(
      <ResponsiveFilters<DemoFilters>
        defaultValue={{ status: ["todo"], priority: null, minScore: null }}
        responsive={{ base: "drawer" }}
      >
        <ResponsiveFiltersTrigger size="xs" />
      </ResponsiveFilters>,
    )
    expect(compactTriggerHtml).toContain("any-pointer-coarse:after:min-h-11")
    expect(compactTriggerHtml).toContain("any-pointer-coarse:after:min-w-11")
  })
})
