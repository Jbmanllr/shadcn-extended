import { createElement, forwardRef, memo } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  FILTER_HUB_BOUNDARY,
  FILTER_SLICE_CONSTRAINT_EXTRACTOR,
  ResponsiveFilterSliceItemProvider,
  ResponsiveFiltersContext,
  ResponsiveFiltersProvider,
  areFilterRecordsEqual,
  areFilterSliceValuesEqual,
  countActiveFilters,
  countFilterSlice,
  createResponsiveFiltersStore,
  deriveEmptyFilters,
  extractDeclarativeSliceConstraints,
  reconcileDerivedEmptyFilters,
  resolveSliceEmptyValue,
  useHasResponsiveFiltersHub,
  useOptionalResponsiveFiltersMeta,
  useResponsiveFilterSlice,
  useResponsiveFilters,
  useResponsiveFiltersActions,
  useResponsiveFiltersMeta,
  useResponsiveFiltersSelector,
  type ExtractedFilterSliceConstraint,
  type FilterRecord,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
} from "@/lib/responsive-filters-context"
import type { SelectionCommitContextValue } from "@/components/ui/selection-commit"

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
    expect(slice.meta).toEqual({ activeSurface: "drawer", edge: "bottom" })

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

  it("deeply compares nested plain objects, collections, and cyclic objects in areFilterSliceValuesEqual", () => {
    const d1 = new Date("2026-06-01T00:00:00.000Z")
    const d2 = new Date("2026-06-10T00:00:00.000Z")

    const nestedA = {
      tags: ["urgent", "backend"],
      window: { from: new Date(d1.getTime()), to: new Date(d2.getTime()) },
      meta: {
        owners: new Set(["ada", "grace"]),
        bounds: [{ min: 10 }, { min: 20 }],
        optional: undefined,
      },
    }
    const nestedB = {
      tags: ["backend", "urgent"],
      window: { from: d1, to: d2 },
      meta: {
        owners: new Set(["grace", "ada"]),
        bounds: [{ min: 20 }, { min: 10 }],
      },
    }
    const nestedDiff = {
      tags: ["backend", "urgent"],
      window: { from: d1, to: new Date("2026-06-11T00:00:00.000Z") },
      meta: {
        owners: new Set(["grace", "ada"]),
        bounds: [{ min: 20 }, { min: 10 }],
      },
    }

    expect(areFilterSliceValuesEqual(nestedA, nestedB)).toBe(true)
    expect(areFilterSliceValuesEqual(nestedA, nestedDiff)).toBe(false)
    expect(
      areFilterRecordsEqual({ complex: nestedA }, { complex: nestedB }),
    ).toBe(true)
    expect(
      areFilterRecordsEqual({ complex: nestedA }, { complex: nestedDiff }),
    ).toBe(false)

    // Cycle-safe comparison and counting for self-referential plain objects
    const cyclicA: Record<string, unknown> = { label: "ops" }
    cyclicA.self = cyclicA
    const cyclicB: Record<string, unknown> = { label: "ops" }
    cyclicB.self = cyclicB
    const cyclicDiff: Record<string, unknown> = { label: "other" }
    cyclicDiff.self = cyclicDiff

    expect(areFilterSliceValuesEqual(cyclicA, cyclicB)).toBe(true)
    expect(areFilterSliceValuesEqual(cyclicA, cyclicDiff)).toBe(false)
    expect(countFilterSlice(cyclicA)).toBe(1)

    const emptyCyclic: Record<string, unknown> = {}
    emptyCyclic.self = emptyCyclic
    expect(countFilterSlice(emptyCyclic)).toBe(0)
  })

  it("aligns whitespace-only string equality with countFilterSlice without collapsing non-empty strings", () => {
    expect(countFilterSlice("   ")).toBe(0)
    expect(countFilterSlice("")).toBe(0)
    expect(areFilterSliceValuesEqual("   ", "")).toBe(true)
    expect(areFilterSliceValuesEqual("\t\n ", "  ")).toBe(true)
    expect(areFilterRecordsEqual({ query: "   " }, { query: "" })).toBe(true)
    expect(areFilterSliceValuesEqual("   ", "bug")).toBe(false)
    expect(areFilterSliceValuesEqual("bug ", "bug")).toBe(false)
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
    let hasHubOutside: boolean | null = null
    let hasHubInside: boolean | null = null

    function StandaloneProbe() {
      hasHubOutside = useHasResponsiveFiltersHub()
      return null
    }

    function InheritedSliceProbe() {
      hasHubInside = useHasResponsiveFiltersHub()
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
    expect(hasHubOutside).toBe(false)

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
    expect(hasHubInside).toBe(true)
    expect(inheritedValue).toBe(80)
    expect(inheritedIsDirty).toBe(true)
    expect(selectedSurface).toBe("drawer")
    expect(actionsMatched).toBe(true)
    expect(metaMatched).toBe(true)
    expect(spies.clearFilter).toHaveBeenCalledWith("minScore", null)
  })

  it("keeps ResponsiveFiltersContext strictly for useResponsiveFilters() without raw-context slice fallbacks", () => {
    const { hub } = makeHub(
      { status: ["todo", "done"], minScore: null },
      { status: ["todo"], minScore: null },
    )

    let hubFromRawContext: ResponsiveFiltersContextValue<HubModel> | null = null
    let hasHubFromRaw: boolean | null = null
    let optionalMetaFromRaw: unknown = "unset"

    function RawContextProbe() {
      hubFromRawContext = useResponsiveFilters<HubModel>()
      hasHubFromRaw = useHasResponsiveFiltersHub()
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
    expect(hasHubFromRaw).toBe(false)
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
      ).toThrow(/SysthemeFilters hub/)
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
    ).toThrow(/SysthemeFiltersItem/)
  })

  it("returns referentially stable frozen defaults from resolveSliceEmptyValue for arrays, sets, and date ranges", () => {
    const arrA = resolveSliceEmptyValue(["todo"])
    const arrB = resolveSliceEmptyValue(["done"])
    expect(arrA).toBe(arrB)
    expect(arrA).toEqual([])
    expect(Object.isFrozen(arrA)).toBe(true)

    const setA = resolveSliceEmptyValue(new Set(["todo"]))
    const setB = resolveSliceEmptyValue(new Set(["done"]))
    expect(setA).toBe(setB)
    expect(setA).toBeInstanceOf(Set)
    expect((setA as ReadonlySet<unknown>).size).toBe(0)

    const rangeA = resolveSliceEmptyValue({ from: new Date(2026, 0, 1) })
    const rangeB = resolveSliceEmptyValue({ to: new Date(2026, 0, 2) })
    expect(rangeA).toBe(rangeB)
    expect(rangeA).toEqual({ from: undefined, to: undefined })
    expect(Object.isFrozen(rangeA)).toBe(true)
  })

  it("reuses an explicitly provided store in ResponsiveFiltersProvider without reading stale snapshots", () => {
    const { hub } = makeHub(
      { status: ["todo"], minScore: 40 },
      { status: ["todo"], minScore: null },
    )
    const externalStore = createResponsiveFiltersStore(hub.state)
    let observedActiveCount: number | null = null

    function StoreProbe() {
      observedActiveCount = useResponsiveFiltersSelector<HubModel, number>(
        (state) => state.activeCount,
      )
      return null
    }

    renderToString(
      createElement(
        ResponsiveFiltersProvider<HubModel>,
        { value: hub, store: externalStore },
        createElement(StoreProbe),
      ),
    )

    expect(observedActiveCount).toBe(2)
  })
})

describe("responsive-filters-context hardening (F1, F7-F11)", () => {
  it("isolates failed speculative pairs during unordered array/Set structural comparison while preserving cycle termination (astra:F1)", () => {
    const x = { value: "one" }
    const y = { value: "two" }

    // Failed speculative pair (x, y) must not poison later slots
    expect(areFilterSliceValuesEqual([x, x], [y, x])).toBe(false)
    expect(areFilterSliceValuesEqual([y, x], [x, x])).toBe(false)
    expect(
      areFilterSliceValuesEqual(
        [{ value: "two" }, { value: "one" }],
        [{ value: "one" }, { value: "one" }],
      ),
    ).toBe(false)
    expect(areFilterRecordsEqual({ items: [x, x] }, { items: [y, x] })).toBe(
      false,
    )

    // Set wrappers with distinct object instances having unequal values
    const s1 = new Set([{ value: "two" }, { value: "one" }])
    const s2 = new Set([{ value: "one" }, { value: "one" }])
    expect(areFilterSliceValuesEqual(s1, s2)).toBe(false)

    // Valid unordered object arrays and Sets remain equal
    expect(
      areFilterSliceValuesEqual(
        [{ value: "two" }, { value: "one" }],
        [{ value: "one" }, { value: "two" }],
      ),
    ).toBe(true)
    expect(
      areFilterSliceValuesEqual(
        new Set([{ value: "two" }, { value: "one" }]),
        new Set([{ value: "one" }, { value: "two" }]),
      ),
    ).toBe(true)

    // True cyclic graphs still terminate accurately in both equal and unequal array arrangements
    const cycA: Record<string, unknown> = { id: "a" }
    cycA.self = cycA
    const cycACopy: Record<string, unknown> = { id: "a" }
    cycACopy.self = cycACopy
    const cycB: Record<string, unknown> = { id: "b" }
    cycB.self = cycB

    expect(areFilterSliceValuesEqual([cycA, cycB], [cycB, cycACopy])).toBe(true)
    expect(areFilterSliceValuesEqual([cycA, cycA], [cycB, cycA])).toBe(false)
  })

  it("enforces hook-local isDraftValid in slice state and commit/clear/reset actions and forwards onCommitted (astra:F7, astra:F8)", () => {
    interface SliceModel {
      readonly status: readonly string[]
    }
    const StubShell = (_props: HubFacetShellProps) => null

    function makeSliceHub(overrides?: {
      readonly value?: SliceModel
      readonly committedValue?: SliceModel
      readonly resetValue?: SliceModel
      readonly canCommit?: boolean
      readonly commitImpl?: (
        onCommitted?: (value: SliceModel) => void,
      ) => boolean
    }) {
      const value = overrides?.value ?? { status: ["todo"] }
      const committedValue = overrides?.committedValue ?? { status: [] }
      const resetValue = overrides?.resetValue ?? { status: [] }
      const clearFilter = vi.fn()
      const resetFilter = vi.fn()
      const commit = vi.fn(
        overrides?.commitImpl ??
          ((onCommitted?: (val: SliceModel) => void) => {
            onCommitted?.(value)
            return true
          }),
      )

      const hub: ResponsiveFiltersContextValue<SliceModel> = {
        state: {
          value,
          committedValue,
          resetValue,
          mode: "staged",
          isDirty: !areFilterRecordsEqual(value, committedValue),
          isEmpty: countActiveFilters(value) === 0,
          canCommit: overrides?.canCommit ?? true,
          canClear: countActiveFilters(value) > 0,
          canReset: !areFilterRecordsEqual(value, resetValue),
          activeCount: countActiveFilters(value),
          committedActiveCount: countActiveFilters(committedValue),
          surface: "drawer",
          edge: "bottom",
          open: true,
          activeFacet: "status",
        },
        actions: {
          setFilter: vi.fn(),
          clearFilter,
          resetFilter,
          discardFilter: vi.fn(),
          commit,
          clearAll: vi.fn(),
          resetAll: vi.fn(),
          discardAll: vi.fn(),
          cancel: vi.fn(),
          openFacet: vi.fn(),
          closeFacet: vi.fn(),
          registerSliceConstraint: vi.fn(() => () => {}),
        },
        meta: {
          HubFacetShell: StubShell,
          hasHubState: true,
          emptyFilters: { status: [] },
          resetFilters: resetValue,
          dismissPolicy: "discard",
        },
      }
      return { hub, spies: { clearFilter, resetFilter, commit } }
    }

    // 1. Invalid empty/reset values are blocked in clear()/reset(); valid value respects hubCanCommit=false
    const { hub: hubBlocked, spies: blockedSpies } = makeSliceHub({
      value: { status: ["todo"] },
      resetValue: { status: [] },
      canCommit: false,
    })
    let sliceWhenHubBlocked: SelectionCommitContextValue<
      readonly string[]
    > | null = null

    function BlockedHubProbe() {
      sliceWhenHubBlocked = useResponsiveFilterSlice<SliceModel, "status">(
        "status",
        {
          emptyValue: [] as readonly string[],
          isDraftValid: (next) => next.length >= 1,
        },
      )
      return null
    }

    renderToString(
      createElement(
        ResponsiveFiltersProvider<SliceModel>,
        { value: hubBlocked },
        createElement(BlockedHubProbe),
      ),
    )

    expect(sliceWhenHubBlocked!.state.canCommit).toBe(false)
    expect(sliceWhenHubBlocked!.state.canClear).toBe(false)
    expect(sliceWhenHubBlocked!.state.canReset).toBe(false)

    sliceWhenHubBlocked!.actions.clear()
    sliceWhenHubBlocked!.actions.reset()
    expect(blockedSpies.clearFilter).not.toHaveBeenCalled()
    expect(blockedSpies.resetFilter).not.toHaveBeenCalled()

    // 2. Live store draft failing hook-local isDraftValid aborts commit() and skips onCommitted
    const { hub: liveHub, spies: liveSpies } = makeSliceHub({
      value: { status: ["todo"] },
      committedValue: { status: ["backlog"] },
      resetValue: { status: ["backlog"] },
      canCommit: true,
    })
    const externalStore = createResponsiveFiltersStore(liveHub.state)
    let liveSlice: SelectionCommitContextValue<readonly string[]> | null = null

    function LiveSliceProbe() {
      liveSlice = useResponsiveFilterSlice<SliceModel, "status">("status", {
        emptyValue: [] as readonly string[],
        isDraftValid: (next) => next.length >= 1,
      })
      return null
    }

    renderToString(
      createElement(
        ResponsiveFiltersProvider<SliceModel>,
        { value: liveHub, store: externalStore },
        createElement(LiveSliceProbe),
      ),
    )

    // Mutate live store snapshot to invalid empty slice; commit must abort using live snapshot
    externalStore.setSnapshot({
      ...liveHub.state,
      value: { status: [] },
    })
    const vetoedCb = vi.fn()
    expect(liveSlice!.actions.commit(vetoedCb)).toBe(false)
    expect(liveSpies.commit).not.toHaveBeenCalled()
    expect(vetoedCb).not.toHaveBeenCalled()

    // Valid live slice commits and projects slice value to onCommitted
    externalStore.setSnapshot({
      ...liveHub.state,
      value: { status: ["todo", "done"] },
    })
    liveSpies.commit.mockImplementationOnce((cb) => {
      cb?.({ status: ["todo", "done"] })
      return true
    })
    const dirtyCb = vi.fn()
    expect(liveSlice!.actions.commit(dirtyCb)).toBe(true)
    expect(liveSpies.commit).toHaveBeenCalledTimes(1)
    expect(dirtyCb).toHaveBeenCalledWith(["todo", "done"])

    // Clean commit where hub commit does not invoke callback must not invoke onCommitted
    liveSpies.commit.mockImplementationOnce(() => false)
    const cleanCb = vi.fn()
    expect(liveSlice!.actions.commit(cleanCb)).toBe(false)
    expect(cleanCb).not.toHaveBeenCalled()

    // Undefined slice field on committed hub record falls back to resolvedEmptyValue
    liveSpies.commit.mockImplementationOnce((cb) => {
      cb?.({} as SliceModel)
      return true
    })
    const fallbackCb = vi.fn()
    expect(liveSlice!.actions.commit(fallbackCb)).toBe(true)
    expect(fallbackCb).toHaveBeenCalledWith([])
  })

  it("stops declarative constraint extraction at FILTER_HUB_BOUNDARY hubs including ResponsiveFiltersProvider, memo, and forwardRef (astra:F9)", () => {
    function MockFacet(_props: {
      readonly name: string
      readonly minSelection?: number
    }) {
      return null
    }
    Object.defineProperty(MockFacet, FILTER_SLICE_CONSTRAINT_EXTRACTOR, {
      value: (
        props: Record<string, unknown>,
      ): ExtractedFilterSliceConstraint | null => {
        if (typeof props.name !== "string" || props.minSelection !== 1) {
          return null
        }
        return {
          name: props.name,
          signature: `${props.name}:multiple:1:`,
          constraint: {
            isValid: (v) => Array.isArray(v) && v.length >= 1,
            canClearEmpty: false,
          },
        }
      },
    })

    function CustomHub({ children }: { readonly children?: React.ReactNode }) {
      return createElement("div", null, children)
    }
    Object.defineProperty(CustomHub, FILTER_HUB_BOUNDARY, { value: true })

    const MemoHub = memo(CustomHub)
    const ForwardedHub = forwardRef<
      HTMLDivElement,
      { readonly children?: React.ReactNode }
    >(function ForwardedHub({ children }, _ref) {
      return createElement("div", null, children)
    })
    Object.defineProperty(ForwardedHub, FILTER_HUB_BOUNDARY, { value: true })
    const MemoForwardedHub = memo(ForwardedHub)

    expect(Reflect.get(ResponsiveFiltersProvider, FILTER_HUB_BOUNDARY)).toBe(
      true,
    )

    const tree = createElement(
      "div",
      null,
      createElement(MockFacet, { name: "outerStatus", minSelection: 1 }),
      createElement(
        ResponsiveFiltersProvider,
        {
          value: {} as ResponsiveFiltersContextValue<FilterRecord>,
        },
        createElement(MockFacet, {
          name: "innerProviderFacet",
          minSelection: 1,
        }),
      ),
      createElement(
        CustomHub,
        null,
        createElement(MockFacet, { name: "innerCustomFacet", minSelection: 1 }),
      ),
      createElement(
        MemoHub,
        null,
        createElement(MockFacet, { name: "innerMemoFacet", minSelection: 1 }),
      ),
      createElement(
        MemoForwardedHub,
        null,
        createElement(MockFacet, {
          name: "innerMemoForwardFacet",
          minSelection: 1,
        }),
      ),
    )

    const extracted = extractDeclarativeSliceConstraints(tree)
    expect([...extracted.constraints.keys()]).toEqual(["outerStatus"])
  })

  it("serializes declarative constraint signatures unambiguously to prevent delimiter collisions (astra:F10)", () => {
    function MockFacet(_props: {
      readonly name: string
      readonly signature: string
    }) {
      return null
    }
    Object.defineProperty(MockFacet, FILTER_SLICE_CONSTRAINT_EXTRACTOR, {
      value: (
        props: Record<string, unknown>,
      ): ExtractedFilterSliceConstraint | null => {
        if (
          typeof props.name !== "string" ||
          typeof props.signature !== "string"
        ) {
          return null
        }
        return {
          name: props.name,
          signature: props.signature,
          constraint: {
            isValid: () => true,
            canClearEmpty: true,
          },
        }
      },
    })

    const twoFacets = extractDeclarativeSliceConstraints(
      createElement(
        "div",
        null,
        createElement(MockFacet, {
          name: "a",
          signature: "a:multiple:1:",
        }),
        createElement(MockFacet, {
          name: "b",
          signature: "b:multiple:1:",
        }),
      ),
    )
    const collidingSingleFacet = extractDeclarativeSliceConstraints(
      createElement(
        "div",
        null,
        createElement(MockFacet, {
          name: "a:multiple:1:|b",
          signature: "a:multiple:1:|b:multiple:1:",
        }),
      ),
    )

    expect(twoFacets.signature).not.toBe(collidingSingleFacet.signature)
  })

  it("handles enumerable symbol-keyed filter slices across equality, counting, and empty derivation (astra:F11)", () => {
    const TAGS = Symbol("tags")
    const HIDDEN = Symbol("hidden")

    const recA: Record<PropertyKey, unknown> = {
      status: ["todo"],
      [TAGS]: ["p1"],
    }
    const recB: Record<PropertyKey, unknown> = {
      status: ["todo"],
      [TAGS]: ["p1"],
    }
    const recDiff: Record<PropertyKey, unknown> = {
      status: ["todo"],
      [TAGS]: ["p2"],
    }
    Object.defineProperty(recA, HIDDEN, {
      value: "secret-a",
      enumerable: false,
    })
    Object.defineProperty(recB, HIDDEN, {
      value: "secret-b",
      enumerable: false,
    })

    // Equality includes enumerable symbol keys and ignores non-enumerable symbols
    expect(areFilterRecordsEqual(recA, recB)).toBe(true)
    expect(areFilterRecordsEqual(recA, recDiff)).toBe(false)
    expect(areFilterRecordsEqual({ status: ["todo"] }, recA)).toBe(false)

    // Nested plain objects with symbol keys
    expect(
      areFilterSliceValuesEqual({ [TAGS]: ["a"] }, { [TAGS]: ["b"] }),
    ).toBe(false)
    expect(
      areFilterSliceValuesEqual({ [TAGS]: ["a", "b"] }, { [TAGS]: ["b", "a"] }),
    ).toBe(true)

    // Counting includes enumerable symbol keys (both values & facets modes)
    expect(countActiveFilters(recA)).toBe(2)
    expect(countActiveFilters(recA, { mode: "facets" })).toBe(2)
    expect(countFilterSlice({ [TAGS]: ["p1"] })).toBe(1)

    // Empty derivation preserves enumerable symbol keys and skips non-enumerable ones
    const empty = deriveEmptyFilters(recA)
    expect(Reflect.get(empty, "status")).toEqual([])
    expect(Reflect.get(empty, TAGS)).toEqual([])
    expect(Object.hasOwn(empty, HIDDEN)).toBe(false)
    expect(countActiveFilters(empty)).toBe(0)
  })

  it("excludes slices equal to configured emptyValue (including numeric 0 and default arrays) from countActiveFilters (astra:F22)", () => {
    const TAG = Symbol("tag")
    const emptyValue = {
      minScore: 0,
      status: "all",
      tags: ["default"],
      [TAG]: 0,
    }
    const cleared = {
      minScore: 0,
      status: "all",
      tags: ["default"],
      [TAG]: 0,
    }
    const partial = {
      minScore: 0,
      status: "open",
      tags: ["a", "b"],
      [TAG]: 5,
    }

    expect(countActiveFilters(cleared, { emptyValue })).toBe(0)
    expect(countActiveFilters(cleared, { mode: "facets", emptyValue })).toBe(0)
    expect(countActiveFilters(partial, { emptyValue })).toBe(4)
    expect(countActiveFilters(partial, { mode: "facets", emptyValue })).toBe(3)
    // Order-insensitive array match against configured emptyValue
    expect(
      countActiveFilters(
        { minScore: 0, tags: ["b", "a"] },
        { emptyValue: { minScore: 0, tags: ["a", "b"] } },
      ),
    ).toBe(0)
    // Explicit undefined slice when emptyValue is numeric 0 still counts as 0
    expect(countActiveFilters({ minScore: undefined }, { emptyValue })).toBe(0)
  })

  it("reconciles derived empty filters without corrupting nullable slices or colliding on delimiter keys (neon:F4, astra:F23)", () => {
    const SYM = Symbol("sym")
    // Nullable initial record transitions to non-null values without losing null empty values
    const initial = reconcileDerivedEmptyFilters(undefined, {
      priority: null as string | null,
      minScore: null as number | null,
      status: [] as string[],
      [SYM]: null as string | null,
    })
    expect(initial).toEqual({
      priority: null,
      minScore: null,
      status: [],
      [SYM]: null,
    })

    const afterSelection = reconcileDerivedEmptyFilters(initial, {
      priority: "high",
      minScore: 80,
      status: ["todo"],
      [SYM]: "tagged",
    })
    expect(afterSelection).toBe(initial)
    expect(afterSelection.priority).toBeNull()
    expect(afterSelection.minScore).toBeNull()
    expect(afterSelection.status).toEqual([])
    expect(Reflect.get(afterSelection, SYM)).toBeNull()

    // Non-null initial value consults baseline (defaultValue / resetValue) for null empty value
    const withBaseline = reconcileDerivedEmptyFilters(
      undefined,
      { priority: "high", minScore: 80 },
      [undefined, { priority: null, minScore: null }],
    )
    expect(withBaseline).toEqual({ priority: null, minScore: null })

    // Delimiter-containing keys never collide and removed keys are pruned
    const delimA = reconcileDerivedEmptyFilters(undefined, {
      "a:string|b": "x",
    })
    const delimB = reconcileDerivedEmptyFilters(delimA, {
      a: "x",
      b: "y",
    })
    expect(delimB).not.toBe(delimA)
    expect(Object.keys(delimB)).toEqual(["a", "b"])
    expect(Object.hasOwn(delimB, "a:string|b")).toBe(false)

    // Non-null string transitioning to null learns nullability and keeps it
    const learnedNull = reconcileDerivedEmptyFilters(
      reconcileDerivedEmptyFilters(undefined, { priority: "high" }),
      { priority: null },
    )
    expect(learnedNull).toEqual({ priority: null })
    expect(reconcileDerivedEmptyFilters(learnedNull, { priority: "low" })).toBe(
      learnedNull,
    )
  })
})
