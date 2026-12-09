import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import { DrilldownProvider } from "@/components/ui/responsive-drilldown"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { sheetFiltersSurface } from "@/components/ui/sheet-filters-surface"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveFacetedFilter,
  AdaptiveFacetedFilterContent,
  AdaptiveFacetedFilterHeader,
  AdaptiveFacetedFilterInput,
  AdaptiveFacetedFilterItem,
  AdaptiveFacetedFilterList,
  AdaptiveFacetedFilterTrigger,
  createFacetItems,
} from "@/components/ui/adaptive-faceted-filter"
import {
  AdaptiveFilters,
  AdaptiveFiltersApply,
  AdaptiveFiltersCancel,
  AdaptiveFiltersClear,
  AdaptiveFiltersContent,
  AdaptiveFiltersCount,
  AdaptiveFiltersDescription,
  AdaptiveFiltersFooter,
  AdaptiveFiltersHeader,
  AdaptiveFiltersItem,
  AdaptiveFiltersList,
  AdaptiveFiltersReset,
  AdaptiveFiltersTitle,
  AdaptiveFiltersTrigger,
  useResponsiveFilterSlice,
  useResponsiveFilters,
  type ResponsiveFiltersContextValue,
  type AdaptiveFiltersProps,
  type AdaptiveFiltersSheetSurfaceAdapter,
} from "@/components/ui/adaptive-filters"
import type { ResponsiveModalProp } from "@/lib/responsive-engine"
import {
  FILTER_HUB_BOUNDARY,
  deriveEmptyFilters,
  extractDeclarativeSliceConstraints,
  resolveSliceEmptyValue,
} from "@/lib/responsive-filters-context"

import { AdaptiveFiltersDemo } from "../../../../registry/shadcn/examples/pickers/adaptive-filters-demo"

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
  // from enclosing `<AdaptiveFiltersItem>`.
  const { state } = useResponsiveFilterSlice<number | null>()
  return (
    <span data-inherited-score="">{`Inherited: ${state.value ?? "Any"}`}</span>
  )
}

describe("AdaptiveFilters SSR", () => {
  it("renders bar Native Surface and mobile Drawer trigger with committed counts deterministically on the server", () => {
    const initial: DemoFilters = {
      status: ["todo", "in-progress"],
      priority: "high",
      minScore: 80,
    }

    const barHtml = renderToString(
      <AdaptiveFilters<DemoFilters>
        defaultValue={initial}
        responsive={{ base: "bar" }}
      >
        <AdaptiveFiltersTrigger />
        <AdaptiveFiltersContent>
          <AdaptiveFiltersHeader>
            <AdaptiveFiltersTitle>Filters</AdaptiveFiltersTitle>
            <AdaptiveFiltersDescription>
              Filter issues across facets.
            </AdaptiveFiltersDescription>
          </AdaptiveFiltersHeader>
          <AdaptiveFiltersList>
            <AdaptiveFacetedFilter
              name="status"
              title="Status"
              items={STATUS_ITEMS}
            >
              <AdaptiveFacetedFilterTrigger />
              <AdaptiveFacetedFilterContent>
                <AdaptiveFacetedFilterInput placeholder="Filter status..." />
                <AdaptiveFacetedFilterList>
                  {(item) => (
                    <AdaptiveFacetedFilterItem
                      key={item.value}
                      value={item.value}
                    >
                      {item.label}
                    </AdaptiveFacetedFilterItem>
                  )}
                </AdaptiveFacetedFilterList>
              </AdaptiveFacetedFilterContent>
            </AdaptiveFacetedFilter>
            <AdaptiveFacetedFilter
              name="priority"
              title="Priority"
              selectionMode="single"
              items={PRIORITY_ITEMS}
            >
              <AdaptiveFacetedFilterTrigger />
              <AdaptiveFacetedFilterContent>
                <AdaptiveFacetedFilterList>
                  {(item) => (
                    <AdaptiveFacetedFilterItem
                      key={item.value}
                      value={item.value}
                    >
                      {item.label}
                    </AdaptiveFacetedFilterItem>
                  )}
                </AdaptiveFacetedFilterList>
              </AdaptiveFacetedFilterContent>
            </AdaptiveFacetedFilter>
            <AdaptiveFiltersItem<DemoFilters, "minScore">
              name="minScore"
              title="Min Score"
              emptyValue={null}
            >
              <MinScoreFacetBody />
            </AdaptiveFiltersItem>
          </AdaptiveFiltersList>
          <AdaptiveFiltersFooter>
            <AdaptiveFiltersClear />
            <AdaptiveFiltersReset />
            <AdaptiveFiltersCancel />
            <AdaptiveFiltersApply>
              Apply <AdaptiveFiltersCount scope="draft" />
            </AdaptiveFiltersApply>
          </AdaptiveFiltersFooter>
        </AdaptiveFiltersContent>
      </AdaptiveFilters>,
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
      <AdaptiveFilters<DemoFilters>
        defaultValue={initial}
        responsive={{ base: "drawer", lg: "bar" }}
      >
        <AdaptiveFiltersTrigger />
        <AdaptiveFiltersContent initialFocus={false} showCloseButton={false}>
          <AdaptiveFiltersHeader>
            <AdaptiveFiltersTitle render={<h3 />}>Filters</AdaptiveFiltersTitle>
            <AdaptiveFiltersDescription render={<div />}>
              Narrow results
            </AdaptiveFiltersDescription>
          </AdaptiveFiltersHeader>
          <AdaptiveFiltersList>
            <AdaptiveFacetedFilter
              name="status"
              title="Status"
              items={STATUS_ITEMS}
            >
              <AdaptiveFacetedFilterTrigger />
              <AdaptiveFacetedFilterContent>
                <AdaptiveFacetedFilterList>
                  {(item) => (
                    <AdaptiveFacetedFilterItem
                      key={item.value}
                      value={item.value}
                    >
                      {item.label}
                    </AdaptiveFacetedFilterItem>
                  )}
                </AdaptiveFacetedFilterList>
              </AdaptiveFacetedFilterContent>
            </AdaptiveFacetedFilter>
          </AdaptiveFiltersList>
          <AdaptiveFiltersFooter />
        </AdaptiveFiltersContent>
      </AdaptiveFilters>,
    )

    expect(drawerHtml).toContain("Filters")
    expect(drawerHtml).toContain(">4<")
    expect(drawerHtml).toContain('<span class="sr-only"> active filters</span>')
    expect(drawerHtml).toContain('data-slot="badge"')
    expect(drawerHtml).toContain('data-filters-part="count"')
    expect(drawerHtml).toContain('data-icon="inline-start"')
  })

  it("supports AdaptiveFiltersItem zero-arg useResponsiveFilterSlice() inheritance and plain interface primitive filter models", () => {
    const inheritedHtml = renderToString(
      <AdaptiveFilters<DemoFilters>
        defaultValue={{ status: [], priority: null, minScore: 95 }}
        responsive={{ base: "bar" }}
      >
        <AdaptiveFiltersContent>
          <AdaptiveFiltersList>
            <AdaptiveFiltersItem<DemoFilters, "minScore">
              name="minScore"
              title="Min Score"
              emptyValue={null}
            >
              <InheritedMinScoreFacetBody />
            </AdaptiveFiltersItem>
          </AdaptiveFiltersList>
        </AdaptiveFiltersContent>
      </AdaptiveFilters>,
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
      <AdaptiveFilters<PrimitiveFilters>
        defaultValue={initialPrimitives}
        responsive={{ base: "drawer" }}
      >
        <AdaptiveFiltersTrigger />
        <AdaptiveFiltersContent>
          <AdaptiveFiltersList>
            <AdaptiveFiltersItem<PrimitiveFilters, "query">
              name="query"
              title="Search"
            >
              <span>Search body</span>
            </AdaptiveFiltersItem>
          </AdaptiveFiltersList>
        </AdaptiveFiltersContent>
      </AdaptiveFilters>,
    )
    // 1 (query) + 1 (inStock) + 1 (tags) = 3 active filters.
    expect(primitiveHtml).toContain(">3<")
  })

  it("renders AdaptiveFiltersDemo cleanly on the server", () => {
    const html = renderToString(<AdaptiveFiltersDemo />)
    expect(html).toContain("Filters")
    expect(html).toContain("Committed:")
    expect(html).toContain("Status: Todo, In Progress")
    expect(html).toContain("Priority: High")
  })

  it("exposes resetValue, canClear, canReset, resetFilters, discardAll, discardFilter, and registerSliceConstraint on AdaptiveFilters context", () => {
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
      <AdaptiveFilters<DemoFilters>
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
      </AdaptiveFilters>,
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
    expectTypeOf<AdaptiveFiltersProps["modal"]>().toEqualTypeOf<
      ResponsiveModalProp<"drawer" | "sheet"> | undefined
    >()

    const barWithTrueModalHtml = renderToString(
      <AdaptiveFilters<DemoFilters>
        defaultValue={{ status: ["todo"], priority: null, minScore: null }}
        modal={true}
        responsive={{ base: "bar" }}
      >
        <AdaptiveFiltersContent>
          <AdaptiveFiltersList />
        </AdaptiveFiltersContent>
      </AdaptiveFilters>,
    )
    expect(barWithTrueModalHtml).toContain('data-surface="bar"')
    expect(barWithTrueModalHtml).not.toContain("data-non-modal")
  })

  it("renders AdaptiveFiltersTrigger custom render, nativeButton=false, disabled, and data-filters-part=trigger (#211)", () => {
    const defaultHtml = renderToString(
      <AdaptiveFilters<DemoFilters>
        defaultValue={{ status: ["todo"], priority: null, minScore: null }}
        responsive={{ base: "drawer" }}
      >
        <AdaptiveFiltersTrigger />
      </AdaptiveFilters>,
    )
    expect(defaultHtml).toContain('data-filters-part="trigger"')

    const customHtml = renderToString(
      <AdaptiveFilters<DemoFilters>
        defaultValue={{ status: ["todo"], priority: null, minScore: null }}
        responsive={{ base: "drawer" }}
      >
        <AdaptiveFiltersTrigger
          render={<span role="button" tabIndex={0} data-custom-trigger="yes" />}
          nativeButton={false}
          disabled
        />
      </AdaptiveFilters>,
    )
    expect(customHtml).toContain('data-custom-trigger="yes"')
    expect(customHtml).toContain('data-filters-part="trigger"')
    expect(customHtml).toContain('aria-disabled="true"')
    expect(customHtml).not.toContain('type="button"')
  })

  it("omits preset-overriding rounded-sm and font-normal classes on AdaptiveFiltersCount stock Badge", () => {
    const html = renderToString(
      <AdaptiveFilters<DemoFilters>
        defaultValue={{
          status: ["todo", "done"],
          priority: "high",
          minScore: null,
        }}
        responsive={{ base: "drawer" }}
      >
        <AdaptiveFiltersTrigger />
      </AdaptiveFilters>,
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
      <AdaptiveFilters<DemoFilters>
        open
        defaultValue={{ status: ["todo"], priority: "high", minScore: null }}
        responsive={{ base: "sheet" }}
        sheetSurface={sheetFiltersSurface}
      >
        <DrilldownProvider controlledSectionId="status">
          <AdaptiveFiltersHeader className="pe-4">
            <AdaptiveFiltersTitle>Filters</AdaptiveFiltersTitle>
          </AdaptiveFiltersHeader>
          <AdaptiveFiltersHeader>
            <AdaptiveFiltersTitle>Default clearance</AdaptiveFiltersTitle>
          </AdaptiveFiltersHeader>
          <AdaptiveFiltersItem<DemoFilters> name="status" title="Status">
            <span>Status body</span>
          </AdaptiveFiltersItem>
          <AdaptiveFiltersItem<DemoFilters> name="priority" title="Priority">
            <span>Priority body</span>
          </AdaptiveFiltersItem>
        </DrilldownProvider>
      </AdaptiveFilters>,
    )

    const statusTrigger =
      html.match(
        /<button[^>]*data-slot="adaptive-filters-facet-trigger"[^>]*data-facet="status"[^>]*>/,
      )?.[0] ?? ""
    const priorityTrigger =
      html.match(
        /<button[^>]*data-slot="adaptive-filters-facet-trigger"[^>]*data-facet="priority"[^>]*>/,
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
      <AdaptiveFacetedFilter
        open
        title="Status"
        items={STATUS_ITEMS}
        responsive={{ base: "sheet" }}
        sheetSurface={sheetSurface}
      >
        <AdaptiveFacetedFilterHeader>
          <span>Status</span>
        </AdaptiveFacetedFilterHeader>
      </AdaptiveFacetedFilter>,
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
      <AdaptiveFilters
        open
        responsive={{ base: "drawer" }}
        defaultValue={{ status: ["todo"], priority: [] }}
      >
        <AdaptiveFiltersHeader>
          <AdaptiveFiltersTitle>Filters</AdaptiveFiltersTitle>
        </AdaptiveFiltersHeader>
      </AdaptiveFilters>,
    )
    expect(drawerHeaderHtml).toContain(
      "group-data-[swipe-axis=y]/drawer-popup:text-start",
    )
    expect(drawerHeaderHtml).not.toContain(
      "group-data-[swipe-axis=y]/drawer-popup:text-left",
    )

    const rowHtml = renderToString(
      <AdaptiveFilters
        open
        responsive={{ base: "sheet" }}
        sheetSurface={sheetFiltersSurface}
        defaultValue={{ status: ["todo"], priority: [] }}
      >
        <DrilldownProvider>
          <AdaptiveFiltersItem<DemoFilters> name="status" title="Status">
            <AdaptiveFacetedFilter title="Status" items={STATUS_ITEMS}>
              <AdaptiveFacetedFilterTrigger />
            </AdaptiveFacetedFilter>
          </AdaptiveFiltersItem>
        </DrilldownProvider>
      </AdaptiveFilters>,
    )
    expect(rowHtml).toContain("text-start")
    expect(rowHtml).toContain("ms-auto")
    expect(rowHtml).toMatch(
      /<svg[^>]*class="[^"]*lucide-chevron-right[^"]*\brtl:rotate-180\b[^"]*"/,
    )
    expect(rowHtml).not.toMatch(/\b(text-left|ml-auto)\b/)
  })

  it("skips summary evaluation on bar AdaptiveFiltersItem and uses 44x44 coarse hit pad on compact AdaptiveFiltersTrigger (#239)", () => {
    const summarySpy = vi.fn((value: number | null) =>
      value !== null ? `${value}+` : undefined,
    )

    renderToString(
      <AdaptiveFilters<DemoFilters>
        defaultValue={{ status: [], priority: null, minScore: 80 }}
        responsive={{ base: "bar" }}
      >
        <AdaptiveFiltersContent>
          <AdaptiveFiltersList>
            <AdaptiveFiltersItem<DemoFilters, "minScore">
              name="minScore"
              title="Min Score"
              emptyValue={null}
              summary={summarySpy}
            >
              <InheritedMinScoreFacetBody />
            </AdaptiveFiltersItem>
          </AdaptiveFiltersList>
        </AdaptiveFiltersContent>
      </AdaptiveFilters>,
    )

    expect(summarySpy).not.toHaveBeenCalled()

    const compactTriggerHtml = renderToString(
      <AdaptiveFilters<DemoFilters>
        defaultValue={{ status: ["todo"], priority: null, minScore: null }}
        responsive={{ base: "drawer" }}
      >
        <AdaptiveFiltersTrigger size="xs" />
      </AdaptiveFilters>,
    )
    expect(compactTriggerHtml).toContain("any-pointer-coarse:after:min-h-11")
    expect(compactTriggerHtml).toContain("any-pointer-coarse:after:min-w-11")
  })

  it("tags AdaptiveFilters with FILTER_HUB_BOUNDARY so nested hubs isolate outer declarative slice constraints", () => {
    expect(Reflect.get(AdaptiveFilters, FILTER_HUB_BOUNDARY)).toBe(true)

    const extracted = extractDeclarativeSliceConstraints(
      <div>
        <AdaptiveFacetedFilter
          name="outerStatus"
          title="Outer Status"
          items={STATUS_ITEMS}
          minSelection={1}
        />
        <AdaptiveFilters<DemoFilters>
          defaultValue={{ status: ["todo"], priority: null, minScore: null }}
          responsive={{ base: "bar" }}
        >
          <AdaptiveFacetedFilter
            name="innerStatus"
            title="Inner Status"
            items={STATUS_ITEMS}
            minSelection={1}
          />
        </AdaptiveFilters>
      </div>,
    )

    expect(extracted.constraints.has("outerStatus")).toBe(true)
    expect(extracted.constraints.has("innerStatus")).toBe(false)
  })

  it("narrows sheetSurface at compile time, falls back to Drawer at runtime without sheetSurface, and isolates default manifest from Sheet and drill-down (#358)", () => {
    expectTypeOf(
      sheetFiltersSurface,
    ).toExtend<AdaptiveFiltersSheetSurfaceAdapter>()

    const validDefaultProps: AdaptiveFiltersProps<DemoFilters> = {
      responsive: { base: "drawer", lg: "bar" },
    }
    const validOptInSheetProps: AdaptiveFiltersProps<DemoFilters> = {
      sheetSurface: sheetFiltersSurface,
      responsive: { base: "drawer", sm: "sheet", lg: "bar" },
      sheetProps: { disablePointerDismissal: true },
    }
    // @ts-expect-error `"sheet"` requires opt-in `sheetSurface={sheetFiltersSurface}`
    const invalidSheetWithoutAdapter: AdaptiveFiltersProps<DemoFilters> = {
      responsive: { base: "sheet" },
    }
    // @ts-expect-error `sheetProps` requires opt-in `sheetSurface={sheetFiltersSurface}`
    const invalidSheetPropsWithoutAdapter: AdaptiveFiltersProps<DemoFilters> = {
      sheetProps: { disablePointerDismissal: true },
    }
    expect([
      validDefaultProps,
      validOptInSheetProps,
      invalidSheetWithoutAdapter,
      invalidSheetPropsWithoutAdapter,
    ]).toHaveLength(4)

    // Runtime fallback guard: global ResponsiveProvider resolving `"sheet"` without
    // `sheetSurface` downgrades cleanly to the Default Fallback Surface ("drawer").
    const fallbackHtml = renderToString(
      <ResponsiveProvider defaultResponsive={{ base: "sheet" }}>
        <AdaptiveFilters<DemoFilters>
          defaultValue={{ status: ["todo"], priority: null, minScore: null }}
        >
          <AdaptiveFiltersTrigger />
        </AdaptiveFilters>
      </ResponsiveProvider>,
    )
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).not.toContain('data-surface="sheet"')

    // Default adaptive-filters manifest carries zero Sheet, drill-down, or monolithic overlay deps.
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/shadcn/ui/pickers/facets/adaptive-filters.manifest.json",
    )
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly registryDependencies: readonly string[]
      readonly files: ReadonlyArray<{ readonly path: string }>
    }
    const deps = new Set(manifest.registryDependencies)
    expect(deps.has("sheet")).toBe(false)
    expect(deps.has("Jbmanllr/systheme/sheet-surface")).toBe(false)
    expect(deps.has("Jbmanllr/systheme/sheet-filters-surface")).toBe(false)
    expect(deps.has("Jbmanllr/systheme/responsive-drilldown")).toBe(false)
    expect(deps.has("Jbmanllr/systheme/responsive-overlay")).toBe(false)
    expect(deps.has("Jbmanllr/systheme/use-adaptive-overlay")).toBe(true)
    expect(deps.has("Jbmanllr/systheme/drawer-surface")).toBe(true)
    expect(
      manifest.files.some((f) => f.path.endsWith("drawer-filters-surface.tsx")),
    ).toBe(true)
    expect(
      manifest.files.some((f) => f.path.endsWith("sheet-filters-surface.tsx")),
    ).toBe(false)
  })
})
