import { describe, expect, it, vi } from "vitest"

import {
  areFilterRecordsEqual,
  countActiveFilters,
  createFacetItems,
  createFilterSliceAdapter,
  isFacetItemCollection,
  type FacetOption,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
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

describe("createFilterSliceAdapter", () => {
  interface DemoFilters extends Record<string, unknown> {
    readonly status: readonly string[]
    readonly priority: string | null
  }

  function makeStubHub(overrides?: {
    value?: DemoFilters
    committedValue?: DemoFilters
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

    const setFilter = vi.fn()
    const clearFilter = vi.fn()
    const resetFilter = vi.fn()
    const commit = vi.fn(() => true)
    const clearAll = vi.fn()
    const resetAll = vi.fn()
    const cancel = vi.fn()
    const openFacet = vi.fn()
    const closeFacet = vi.fn()

    const initialFocusRef = { current: null }
    const popupRef = { current: null }

    const selectionCommit: SelectionCommitContextValue<DemoFilters> = {
      state: {
        value,
        committedValue,
        mode: overrides?.mode ?? STAGED_ADAPTED_COMMIT_DEFAULTS.drawer,
        isDirty: !areFilterRecordsEqual(value, committedValue),
        isEmpty: countActiveFilters(value) === 0,
        canCommit: true,
      },
      actions: {
        select: vi.fn(),
        commit,
        clear: clearAll,
        reset: resetAll,
        cancel,
      },
      meta: {
        activeSurface: overrides?.surface === "bar" ? "native" : "drawer",
        edge: overrides?.surface === "bar" ? undefined : "bottom",
        hasVirtualKeyboardProvider: overrides?.surface !== "bar",
        dismissPolicy: "discard",
        initialFocusRef,
        popupRef,
      },
    }

    const StubShell = (_props: HubFacetShellProps) => null

    const hub: ResponsiveFiltersContextValue<DemoFilters> = {
      state: {
        value,
        committedValue,
        mode: overrides?.mode ?? "staged",
        isDirty: !areFilterRecordsEqual(value, committedValue),
        isEmpty: countActiveFilters(value) === 0,
        canCommit: true,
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
        commit,
        clearAll,
        resetAll,
        cancel,
        openFacet,
        closeFacet,
      },
      meta: {
        HubFacetShell: StubShell,
        selectionCommit,
        hasHubState: true,
        emptyFilters: { status: [], priority: null },
        dismissPolicy: "discard",
      },
    }

    return {
      hub,
      spies: {
        setFilter,
        clearFilter,
        resetFilter,
        commit,
        cancel,
      },
    }
  }

  it("reads slice draft/committed state and delegates select, clear, reset, commit, and cancel", () => {
    const { hub, spies } = makeStubHub()
    const slice = createFilterSliceAdapter(hub, "status", {
      emptyValue: [] as readonly string[],
    })

    expect(slice.state.value).toEqual(["todo", "in-progress"])
    expect(slice.state.committedValue).toEqual(["todo"])
    expect(slice.state.mode).toBe("staged")
    expect(slice.state.isDirty).toBe(true)
    expect(slice.state.isEmpty).toBe(false)
    expect(slice.state.canCommit).toBe(true)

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
    const statusSlice = createFilterSliceAdapter(hub, "status", {
      emptyValue: [] as readonly string[],
    })
    const prioritySlice = createFilterSliceAdapter(hub, "priority", {
      emptyValue: null as string | null,
    })

    expect(statusSlice.state.isDirty).toBe(false)
    expect(statusSlice.state.isEmpty).toBe(false)
    expect(prioritySlice.state.isDirty).toBe(true)
    expect(prioritySlice.state.isEmpty).toBe(false)
  })
})
