import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import * as facetItemsModule from "@/lib/facet-items"
import * as filtersContextModule from "@/lib/responsive-filters-context"
import {
  ResponsiveFilterSliceItemContext,
  ResponsiveFilterSliceItemProvider,
  ResponsiveFiltersActionsContext,
  ResponsiveFiltersContext,
  ResponsiveFiltersMetaContext,
  ResponsiveFiltersProvider,
  ResponsiveFiltersStoreContext,
  areFilterRecordsEqual,
  areFilterSliceValuesEqual,
  countActiveFilters,
  countFilterSlice,
  createFacetItems,
  createResponsiveFiltersStore,
  deriveEmptyFilters,
  isFacetItemCollection,
  resolveSliceEmptyValue,
  useOptionalResponsiveFilterSlice,
  useOptionalResponsiveFiltersMeta,
  useOptionalResponsiveFiltersSelector,
  useResponsiveFilterSlice,
  useResponsiveFilters,
  useResponsiveFiltersActions,
  useResponsiveFiltersMeta,
  useResponsiveFiltersSelector,
  type FacetOption,
  type FilterRecord,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
  type UseResponsiveFilterSliceOptions,
} from "@/lib/responsive-filters-context"
import {
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  type SelectionCommitContextValue,
} from "@/components/ui/selection-commit"

const STATUS_OPTIONS: readonly FacetOption<string>[] = [
  { value: "backlog", label: "Backlog", count: 12 },
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 5 },
  { value: "done", label: "Done", count: 21 },
]

describe("createFacetItems", () => {
  it("pre-indexes facet items into O(1) Maps with deterministic label fallbacks", () => {
    const collection = createFacetItems(STATUS_OPTIONS)

    expect(isFacetItemCollection(collection)).toBe(true)
    expect(isFacetItemCollection(STATUS_OPTIONS)).toBe(false)
    expect(collection.size).toBe(4)
    expect(collection.items).toEqual(STATUS_OPTIONS)
    expect(collection.values).toEqual([
      "backlog",
      "todo",
      "in-progress",
      "done",
    ])
    expect(collection.byValue.get("in-progress")).toEqual(STATUS_OPTIONS[2])
    expect(collection.labelByValue.get("in-progress")).toBe("In Progress")
    expect(collection.getItem("todo")).toEqual(STATUS_OPTIONS[1])
    expect(collection.getItem("unknown")).toBeUndefined()
    expect(collection.getLabel("backlog")).toBe("Backlog")
    expect(collection.getLabel("unknown-status")).toBe("unknown-status")
    expect(collection.has("done")).toBe(true)
    expect(collection.has("archived")).toBe(false)
  })

  it("keeps first occurrence on duplicate values and supports custom accessors", () => {
    const deduped = createFacetItems([
      { value: "open", label: "Open (Primary)" },
      { value: "open", label: "Open (Duplicate)" },
    ])
    expect(deduped.size).toBe(1)
    expect(deduped.getLabel("open")).toBe("Open (Primary)")

    interface CustomTag {
      readonly id: string
      readonly name: string
    }
    const tags: readonly CustomTag[] = [
      { id: "bug", name: "Bug" },
      { id: "feat", name: "Feature" },
    ]
    const indexed = createFacetItems(tags, {
      getValue: (tag) => tag.id,
      getLabel: (tag) => tag.name,
    })
    expect(indexed.size).toBe(2)
    expect(indexed.getLabel("bug")).toBe("Bug")
    expect(indexed.getItem("feat")).toEqual({
      value: "feat",
      label: "Feature",
    })
  })

  it("re-exports all shared facet-items runtime helpers directly from @/lib/facet-items", () => {
    expect(filtersContextModule.createFacetItems).toBe(
      facetItemsModule.createFacetItems,
    )
    expect(filtersContextModule.isFacetItemCollection).toBe(
      facetItemsModule.isFacetItemCollection,
    )
    expect(filtersContextModule.isGroupedFacetItems).toBe(
      facetItemsModule.isGroupedFacetItems,
    )
    expect(filtersContextModule.groupFacetOptions).toBe(
      facetItemsModule.groupFacetOptions,
    )
    expect(filtersContextModule.mergeFacetPages).toBe(
      facetItemsModule.mergeFacetPages,
    )
    expect(filtersContextModule.flattenFacetVirtualRows).toBe(
      facetItemsModule.flattenFacetVirtualRows,
    )
  })
})

describe("areFilterRecordsEqual", () => {
  it("compares records in O(k + n) across arrays, dates, date ranges, scalars, and undefined keys", () => {
    const d1 = new Date("2026-06-01T00:00:00.000Z")
    const d2 = new Date("2026-06-10T00:00:00.000Z")

    expect(
      areFilterRecordsEqual(
        {
          status: ["todo", "in-progress"],
          priority: "high",
          createdAt: new Date(d1.getTime()),
          range: { from: new Date(d1.getTime()), to: new Date(d2.getTime()) },
          extra: undefined,
        },
        {
          status: ["in-progress", "todo"],
          priority: "high",
          createdAt: d1,
          range: { from: d1, to: d2 },
        },
      ),
    ).toBe(true)

    expect(
      areFilterRecordsEqual(
        { status: ["todo", "in-progress"] },
        { status: ["todo"] },
      ),
    ).toBe(false)

    expect(
      areFilterRecordsEqual(
        { status: ["todo", "done"] },
        { status: ["todo", "backlog"] },
      ),
    ).toBe(false)

    expect(
      areFilterRecordsEqual(
        { range: { from: d1, to: d2 } },
        { range: { from: d1, to: undefined } },
      ),
    ).toBe(false)

    expect(areFilterRecordsEqual({ status: [] }, {})).toBe(false)
  })
})

describe("countActiveFilters", () => {
  it("counts active values by default and active facets when mode is 'facets'", () => {
    const filters = {
      status: ["backlog", "in-progress"],
      priority: "urgent",
      assignee: null,
      emptyList: [],
      search: "  ",
      onlyMine: true,
      archived: false,
      dateRange: { from: new Date("2026-05-01T00:00:00.000Z"), to: undefined },
      emptyRange: { from: undefined, to: undefined },
    }

    // 2 (status) + 1 (priority) + 1 (onlyMine) + 1 (dateRange) = 5
    expect(countActiveFilters(filters)).toBe(5)
    // status, priority, onlyMine, dateRange = 4 active facets
    expect(countActiveFilters(filters, { mode: "facets" })).toBe(4)
  })
})

describe("useResponsiveFilterSlice via ResponsiveFiltersProvider", () => {
  interface DemoFilters extends Record<string, unknown> {
    readonly status: readonly string[]
    readonly priority: string | null
  }

  function makeStubHub(overrides?: {
    value?: DemoFilters
    committedValue?: DemoFilters
    resetValue?: DemoFilters
    mode?: "immediate" | "staged"
    surface?: "bar" | "drawer" | "sheet"
  }) {
    const committedValue: DemoFilters = overrides?.committedValue ?? {
      status: ["todo"],
      priority: null,
    }
    const value: DemoFilters = overrides?.value ?? {
      status: ["todo", "in-progress"],
      priority: "high",
    }
    const resetValue: DemoFilters = overrides?.resetValue ?? {
      status: ["todo"],
      priority: null,
    }

    const setFilter = vi.fn()
    const clearFilter = vi.fn()
    const resetFilter = vi.fn()
    const discardFilter = vi.fn()
    const commit = vi.fn(() => true)
    const clearAll = vi.fn()
    const resetAll = vi.fn()
    const discardAll = vi.fn()
    const cancel = vi.fn()
    const openFacet = vi.fn()
    const closeFacet = vi.fn()
    const registerSliceConstraint = vi.fn(() => () => {})

    const isEmpty = countActiveFilters(value) === 0
    const selectionCommit: SelectionCommitContextValue<DemoFilters> = {
      state: {
        value,
        committedValue,
        resetValue,
        mode: overrides?.mode ?? STAGED_ADAPTED_COMMIT_DEFAULTS.drawer,
        isDirty: !areFilterRecordsEqual(value, committedValue),
        isEmpty,
        canCommit: true,
        canClear: !isEmpty,
        canReset: !areFilterRecordsEqual(value, resetValue),
      },
      actions: {
        select: vi.fn(),
        commit,
        clear: clearAll,
        reset: resetAll,
        discard: discardAll,
        cancel,
      },
      meta: {
        activeSurface: overrides?.surface === "bar" ? "native" : "drawer",
        edge: overrides?.surface === "bar" ? undefined : "bottom",
      },
    }

    const StubShell = (_props: HubFacetShellProps) => null

    const hub: ResponsiveFiltersContextValue<DemoFilters> = {
      state: {
        value,
        committedValue,
        resetValue,
        mode: overrides?.mode ?? "staged",
        isDirty: !areFilterRecordsEqual(value, committedValue),
        isEmpty,
        canCommit: true,
        canClear: !isEmpty,
        canReset: !areFilterRecordsEqual(value, resetValue),
        activeCount: countActiveFilters(value),
        committedActiveCount: countActiveFilters(committedValue),
        surface: overrides?.surface ?? "drawer",
        edge: overrides?.surface === "bar" ? undefined : "bottom",
        open: true,
        activeFacet: "status",
      },
      actions: {
        setFilter,
        clearFilter,
        resetFilter,
        discardFilter,
        commit,
        clearAll,
        resetAll,
        discardAll,
        cancel,
        openFacet,
        closeFacet,
        registerSliceConstraint,
      },
      meta: {
        HubFacetShell: StubShell,
        selectionCommit,
        hasHubState: true,
        emptyFilters: { status: [], priority: null },
        resetFilters: resetValue,
        dismissPolicy: "discard",
      },
    }

    return {
      hub,
      spies: {
        setFilter,
        clearFilter,
        resetFilter,
        discardFilter,
        commit,
        cancel,
        discardAll,
        registerSliceConstraint,
      },
    }
  }

  it("reads slice draft/committed state and delegates select, clear, reset, commit, and cancel", () => {
    const { hub, spies } = makeStubHub()
    let capturedSlice: SelectionCommitContextValue<readonly string[]> | null =
      null

    function SliceProbe() {
      capturedSlice = useResponsiveFilterSlice<DemoFilters, "status">(
        "status",
        {
          emptyValue: [] as readonly string[],
        },
      )
      return null
    }

    renderToString(
      createElement(
        ResponsiveFiltersProvider<DemoFilters>,
        { value: hub },
        createElement(SliceProbe),
      ),
    )

    expect(capturedSlice).not.toBeNull()
    const slice = capturedSlice!

    expect(slice.state.value).toEqual(["todo", "in-progress"])
    expect(slice.state.committedValue).toEqual(["todo"])
    expect(slice.state.resetValue).toEqual(["todo"])
    expect(slice.state.mode).toBe("staged")
    expect(slice.state.isDirty).toBe(true)
    expect(slice.state.isEmpty).toBe(false)
    expect(slice.state.canCommit).toBe(true)
    expect(slice.state.canClear).toBe(true)
    expect(slice.state.canReset).toBe(true)
    expect(Object.keys(slice.meta).sort()).toEqual(["activeSurface", "edge"])
    expect(slice.meta).toEqual({ activeSurface: "drawer", edge: "bottom" })

    const invalidSliceOptions: UseResponsiveFilterSliceOptions<
      readonly string[]
    > = {
      emptyValue: [],
      // @ts-expect-error filter-slice options no longer accept initialFocusRef or popupRef
      initialFocusRef: { current: null },
    }
    expect(invalidSliceOptions.emptyValue).toEqual([])

    slice.actions.select(["done"])
    expect(spies.setFilter).toHaveBeenCalledTimes(1)
    const [keyArg, updaterArg] = spies.setFilter.mock.calls[0] as [
      string,
      (prev: readonly string[]) => readonly string[],
    ]
    expect(keyArg).toBe("status")
    expect(updaterArg(["todo"])).toEqual(["done"])

    slice.actions.select((prev) => [...prev, "backlog"])
    const [, fnUpdater] = spies.setFilter.mock.calls[1] as [
      string,
      (prev: readonly string[]) => readonly string[],
    ]
    expect(fnUpdater(["todo"])).toEqual(["todo", "backlog"])

    slice.actions.clear()
    expect(spies.clearFilter).toHaveBeenCalledWith("status", [])

    slice.actions.reset()
    expect(spies.resetFilter).toHaveBeenCalledWith("status")

    slice.actions.discard()
    expect(spies.discardFilter).toHaveBeenCalledWith("status")

    expect(slice.actions.commit()).toBe(true)
    expect(spies.commit).toHaveBeenCalledTimes(1)

    slice.actions.cancel()
    expect(spies.cancel).toHaveBeenCalledTimes(1)
  })

  it("derives clean isDirty=false when slice matches committed value even if another facet is dirty", () => {
    const { hub } = makeStubHub({
      committedValue: { status: ["todo"], priority: null },
      value: { status: ["todo"], priority: "urgent" },
    })

    let statusSlice: SelectionCommitContextValue<readonly string[]> | null =
      null
    let prioritySlice: SelectionCommitContextValue<string | null> | null = null

    function DualSliceProbe() {
      statusSlice = useResponsiveFilterSlice<DemoFilters, "status">("status", {
        emptyValue: [] as readonly string[],
      })
      prioritySlice = useResponsiveFilterSlice<DemoFilters, "priority">(
        "priority",
        {
          emptyValue: null as string | null,
        },
      )
      return null
    }

    renderToString(
      createElement(
        ResponsiveFiltersProvider<DemoFilters>,
        { value: hub },
        createElement(DualSliceProbe),
      ),
    )

    expect(statusSlice!.state.isDirty).toBe(false)
    expect(statusSlice!.state.isEmpty).toBe(false)
    expect(prioritySlice!.state.isDirty).toBe(true)
    expect(prioritySlice!.state.isEmpty).toBe(false)
  })
})

describe("FilterRecord interface compatibility, isDateRangeLike, and empty value derivation", () => {
  interface PlainInterfaceFilters {
    readonly status: readonly string[]
    readonly query: string
    readonly inStock: boolean
    readonly minPrice: number | null
    readonly range: { readonly from?: Date; readonly to?: Date }
  }

  it("accepts plain TypeScript interface filter models without Record<string, unknown> index signatures", () => {
    const a: PlainInterfaceFilters = {
      status: ["todo", "done"],
      query: "bug",
      inStock: true,
      minPrice: 50,
      range: { from: new Date("2026-06-01T00:00:00.000Z"), to: undefined },
    }
    const b: PlainInterfaceFilters = {
      status: ["done", "todo"],
      query: "bug",
      inStock: true,
      minPrice: 50,
      range: { from: new Date("2026-06-01T00:00:00.000Z"), to: undefined },
    }

    expect(areFilterRecordsEqual(a, b)).toBe(true)
    expect(countActiveFilters(a)).toBe(6)
    expect(countActiveFilters(a, { mode: "facets" })).toBe(5)
  })

  it("does not misclassify plain objects with extra keys alongside from/to as DateRange", () => {
    const filterA = { from: undefined, minPrice: 100 }
    const filterB = { from: undefined, minPrice: 200 }

    expect(countFilterSlice(filterA)).toBe(1)
    expect(areFilterSliceValuesEqual(filterA, filterB)).toBe(false)
    expect(
      areFilterRecordsEqual({ custom: filterA }, { custom: filterB }),
    ).toBe(false)
  })

  it("resolveSliceEmptyValue and deriveEmptyFilters preserve primitive and container types safely", () => {
    expect(resolveSliceEmptyValue("search")).toBe("")
    expect(resolveSliceEmptyValue(true)).toBe(false)
    expect(resolveSliceEmptyValue(["a", "b"])).toEqual([])
    const emptySet = resolveSliceEmptyValue(new Set(["a"]))
    expect(emptySet).toBeInstanceOf(Set)
    expect((emptySet as Set<unknown>).size).toBe(0)
    expect(
      resolveSliceEmptyValue({
        from: new Date("2026-06-01T00:00:00.000Z"),
        to: undefined,
      }),
    ).toEqual({ from: undefined, to: undefined })
    expect(resolveSliceEmptyValue(null)).toBeNull()
    expect(resolveSliceEmptyValue(undefined)).toBeUndefined()
    expect(resolveSliceEmptyValue(42)).toBeUndefined()
    expect(resolveSliceEmptyValue(42, 0)).toBe(0)
    expect(resolveSliceEmptyValue(42, null)).toBeNull()
    expect(
      resolveSliceEmptyValue(new Date("2026-06-01T00:00:00.000Z")),
    ).toBeUndefined()

    expect(deriveEmptyFilters(undefined)).toEqual({})

    const derived = deriveEmptyFilters({
      status: ["todo"],
      tags: new Set(["p1"]),
      query: "urgent",
      onlyMine: true,
      minPrice: 100,
      assignee: null,
      dateRange: {
        from: new Date("2026-06-01T00:00:00.000Z"),
        to: new Date("2026-06-10T00:00:00.000Z"),
      },
    })

    expect(derived.status).toEqual([])
    expect(derived.tags).toBeInstanceOf(Set)
    expect((derived.tags as Set<unknown>).size).toBe(0)
    expect(derived.query).toBe("")
    expect(derived.onlyMine).toBe(false)
    expect(derived.minPrice).toBeUndefined()
    expect(derived.assignee).toBeNull()
    expect(derived.dateRange).toEqual({ from: undefined, to: undefined })
    expect(countActiveFilters(derived)).toBe(0)
  })
})

describe("ResponsiveFiltersProvider, split contexts, store selectors, and ResponsiveFilterSliceItemContext", () => {
  interface HubModel {
    readonly status: readonly string[]
    readonly minScore: number | null
  }

  function makeHub(value: HubModel, committedValue: HubModel) {
    const setFilter = vi.fn()
    const clearFilter = vi.fn()
    const resetFilter = vi.fn()
    const discardFilter = vi.fn()
    const commit = vi.fn(() => true)
    const clearAll = vi.fn()
    const resetAll = vi.fn()
    const discardAll = vi.fn()
    const cancel = vi.fn()
    const openFacet = vi.fn()
    const closeFacet = vi.fn()
    const registerSliceConstraint = vi.fn(() => () => {})
    const StubShell = (_props: HubFacetShellProps) => null
    const emptyFilters: HubModel = { status: [], minScore: null }
    const isEmpty = countActiveFilters(value) === 0

    const selectionCommit: SelectionCommitContextValue<HubModel> = {
      state: {
        value,
        committedValue,
        resetValue: emptyFilters,
        mode: "staged",
        isDirty: !areFilterRecordsEqual(value, committedValue),
        isEmpty,
        canCommit: true,
        canClear: !isEmpty,
        canReset: !areFilterRecordsEqual(value, emptyFilters),
      },
      actions: {
        select: vi.fn(),
        commit,
        clear: clearAll,
        reset: resetAll,
        discard: discardAll,
        cancel,
      },
      meta: {
        activeSurface: "drawer",
        edge: "bottom",
      },
    }

    const hub: ResponsiveFiltersContextValue<HubModel> = {
      state: {
        value,
        committedValue,
        resetValue: emptyFilters,
        mode: "staged",
        isDirty: !areFilterRecordsEqual(value, committedValue),
        isEmpty,
        canCommit: true,
        canClear: !isEmpty,
        canReset: !areFilterRecordsEqual(value, emptyFilters),
        activeCount: countActiveFilters(value),
        committedActiveCount: countActiveFilters(committedValue),
        surface: "drawer",
        edge: "bottom",
        open: true,
        activeFacet: "minScore",
      },
      actions: {
        setFilter,
        clearFilter,
        resetFilter,
        discardFilter,
        commit,
        clearAll,
        resetAll,
        discardAll,
        cancel,
        openFacet,
        closeFacet,
        registerSliceConstraint,
      },
      meta: {
        HubFacetShell: StubShell,
        selectionCommit,
        hasHubState: true,
        emptyFilters,
        resetFilters: emptyFilters,
        dismissPolicy: "discard",
      },
    }

    return {
      hub,
      spies: { setFilter, clearFilter, resetFilter, discardFilter },
    }
  }

  it("createResponsiveFiltersStore notifies subscribers only when snapshot reference changes", () => {
    const { hub } = makeHub(
      { status: ["todo"], minScore: 80 },
      { status: ["todo"], minScore: null },
    )
    const store = createResponsiveFiltersStore(hub.state)
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)

    expect(store.getSnapshot()).toBe(hub.state)
    expect(store.getServerSnapshot()).toBe(hub.state)

    store.setSnapshot(hub.state)
    expect(listener).not.toHaveBeenCalled()

    const nextState = { ...hub.state, activeCount: 5 }
    store.setSnapshot(nextState)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot()).toBe(nextState)

    unsubscribe()
    store.setSnapshot({ ...hub.state, activeCount: 6 })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it("supports inheriting name & emptyValue via ResponsiveFilterSliceItemProvider and exposes split contexts", () => {
    const { hub, spies } = makeHub(
      { status: ["todo"], minScore: 80 },
      { status: ["todo"], minScore: null },
    )

    let inheritedValue: number | null = null
    let inheritedIsDirty = false
    let selectedSurface = ""
    let actionsMatched = false
    let metaMatched = false
    let optionalOutside: unknown = "unset"

    function StandaloneProbe() {
      optionalOutside = useOptionalResponsiveFilterSlice("status")
      return null
    }

    function InheritedSliceProbe() {
      const slice = useResponsiveFilterSlice<number | null>()
      const surface = useResponsiveFiltersSelector<HubModel, string>(
        (state) => state.surface,
      )
      const actions = useResponsiveFiltersActions<HubModel>()
      const meta = useResponsiveFiltersMeta<HubModel>()

      inheritedValue = slice.state.value
      inheritedIsDirty = slice.state.isDirty
      selectedSurface = surface
      actionsMatched = actions.clearFilter === hub.actions.clearFilter
      metaMatched = meta.dismissPolicy === hub.meta.dismissPolicy

      slice.actions.clear()
      return createElement("span", null, String(slice.state.value))
    }

    renderToString(createElement(StandaloneProbe))
    expect(optionalOutside).toBeNull()

    const html = renderToString(
      createElement(
        ResponsiveFiltersProvider<HubModel>,
        { value: hub },
        createElement(
          ResponsiveFilterSliceItemProvider<number | null>,
          { name: "minScore", emptyValue: null },
          createElement(InheritedSliceProbe),
        ),
      ),
    )

    expect(html).toContain("80")
    expect(inheritedValue).toBe(80)
    expect(inheritedIsDirty).toBe(true)
    expect(selectedSurface).toBe("drawer")
    expect(actionsMatched).toBe(true)
    expect(metaMatched).toBe(true)
    expect(spies.clearFilter).toHaveBeenCalledWith("minScore", null)
    expect(ResponsiveFilterSliceItemContext).toBeDefined()
    expect(ResponsiveFiltersActionsContext).toBeDefined()
    expect(ResponsiveFiltersMetaContext).toBeDefined()
    expect(ResponsiveFiltersStoreContext).toBeDefined()
  })

  it("removes createFilterSliceAdapter and legacyHub raw-context fallbacks while keeping ResponsiveFiltersContext strictly for useResponsiveFilters()", () => {
    expect("createFilterSliceAdapter" in filtersContextModule).toBe(false)

    const { hub } = makeHub(
      { status: ["todo", "done"], minScore: null },
      { status: ["todo"], minScore: null },
    )

    let hubFromRawContext: ResponsiveFiltersContextValue<HubModel> | null = null
    let optionalSliceFromRaw: unknown = "unset"
    let optionalSelectorFromRaw: unknown = "unset"
    let optionalMetaFromRaw: unknown = "unset"

    function RawContextProbe() {
      hubFromRawContext = useResponsiveFilters<HubModel>()
      optionalSliceFromRaw = useOptionalResponsiveFilterSlice<
        HubModel,
        "status"
      >("status")
      optionalSelectorFromRaw = useOptionalResponsiveFiltersSelector<
        HubModel,
        string
      >((state) => state.surface)
      optionalMetaFromRaw = useOptionalResponsiveFiltersMeta<HubModel>()
      return null
    }

    renderToString(
      createElement(
        ResponsiveFiltersContext,
        {
          value: hub as unknown as ResponsiveFiltersContextValue<FilterRecord>,
        },
        createElement(RawContextProbe),
      ),
    )

    expect(hubFromRawContext).toBe(hub)
    expect(optionalSliceFromRaw).toBeNull()
    expect(optionalSelectorFromRaw).toBeNull()
    expect(optionalMetaFromRaw).toBeNull()

    function RequiredSliceFromRawProbe() {
      useResponsiveFilterSlice<HubModel, "status">("status")
      return null
    }
    function RequiredSelectorFromRawProbe() {
      useResponsiveFiltersSelector<HubModel, string>((state) => state.surface)
      return null
    }
    function RequiredActionsFromRawProbe() {
      useResponsiveFiltersActions<HubModel>()
      return null
    }
    function RequiredMetaFromRawProbe() {
      useResponsiveFiltersMeta<HubModel>()
      return null
    }

    for (const Probe of [
      RequiredSliceFromRawProbe,
      RequiredSelectorFromRawProbe,
      RequiredActionsFromRawProbe,
      RequiredMetaFromRawProbe,
    ]) {
      expect(() =>
        renderToString(
          createElement(
            ResponsiveFiltersContext,
            {
              value:
                hub as unknown as ResponsiveFiltersContextValue<FilterRecord>,
            },
            createElement(Probe),
          ),
        ),
      ).toThrow(/ResponsiveFilters hub/)
    }

    function MissingItemContextProbe() {
      useResponsiveFilterSlice<number | null>()
      return null
    }

    expect(() =>
      renderToString(
        createElement(
          ResponsiveFiltersProvider<HubModel>,
          { value: hub },
          createElement(MissingItemContextProbe),
        ),
      ),
    ).toThrow(/ResponsiveFiltersItem/)
  })

  it("returns referentially stable frozen defaults from resolveSliceEmptyValue for arrays and date ranges", () => {
    const arrA = resolveSliceEmptyValue(["todo"])
    const arrB = resolveSliceEmptyValue(["done"])
    expect(arrA).toBe(arrB)
    expect(arrA).toEqual([])
    expect(Object.isFrozen(arrA)).toBe(true)

    const rangeA = resolveSliceEmptyValue({ from: new Date(2026, 0, 1) })
    const rangeB = resolveSliceEmptyValue({ to: new Date(2026, 0, 2) })
    expect(rangeA).toBe(rangeB)
    expect(rangeA).toEqual({ from: undefined, to: undefined })
    expect(Object.isFrozen(rangeA)).toBe(true)
  })
})
