import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  FacetedFilter,
  FacetedFilterTrigger,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  createFacetItems,
} from "@/components/ui/shadcn-extended/faceted-filter"
import { projectFacetedFilterQuery } from "@/components/ui/shadcn-extended/faceted-filter-model"
import {
  createFacetedFilterSelectionStore,
  type FacetedFilterSelectionLimitEvent,
} from "@/components/ui/shadcn-extended/faceted-filter-selection"

describe("FacetedFilter core & trigger hardening (Slice 4A)", () => {
  const ITEMS = createFacetItems([
    { value: "a", label: "Alpha" },
    { value: "b", label: "Beta" },
    { value: "c", label: "Gamma" },
    { value: "d", label: "Delta" },
  ])

  it("omits generated aria-label on FacetedFilterTriggerClear when custom visible text children are provided (astra:F28)", () => {
    const defaultIconHtml = renderToString(
      <FacetedFilter title="Status" items={ITEMS} defaultValue={["a"]}>
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear />
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(defaultIconHtml).toContain('aria-label="Clear Status"')

    const customTextHtml = renderToString(
      <FacetedFilter title="Status" items={ITEMS} defaultValue={["a"]}>
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear>Remove filters</FacetedFilterTriggerClear>
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(customTextHtml).toContain(">Remove filters<")
    expect(customTextHtml).not.toContain('aria-label="Clear Status"')

    const explicitAriaHtml = renderToString(
      <FacetedFilter title="Status" items={ITEMS} defaultValue={["a"]}>
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear aria-label="Remove status filters">
            Remove
          </FacetedFilterTriggerClear>
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(explicitAriaHtml).toContain('aria-label="Remove status filters"')
  })

  it("forwards function-form style on FacetedFilterTrigger when custom render is provided (astra:F26)", () => {
    const html = renderToString(
      <FacetedFilter title="Status" items={ITEMS} disabled>
        <FacetedFilterTrigger
          render={<button type="button" data-custom-trigger="" />}
          style={(triggerState) => ({
            opacity: triggerState.disabled ? 0.42 : 1,
          })}
        >
          Status
        </FacetedFilterTrigger>
      </FacetedFilter>,
    )

    expect(html).toContain('data-custom-trigger=""')
    expect(html).toContain("opacity:0.42")
  })

  it("enforces single/multiple selection transitions, exact-count transient drafts, and post-transition limit/announcement ordering on the selection store", () => {
    // 1. Single mode with minSelection=1 blocks clearing and emits limit + default announcement,
    //    while switching commits the newly selected value and requests close.
    const singleOrder: string[] = []
    const singleOnChange = vi.fn((vals: string[]) => {
      singleOrder.push(`change:${vals.join(",")}`)
    })
    const singleOnClose = vi.fn(() => {
      singleOrder.push("close")
    })
    const singleOnLimit = vi.fn((ev: FacetedFilterSelectionLimitEvent) => {
      singleOrder.push(`limit:${ev.reason}:${ev.limit}:${ev.count}`)
    })
    const singleAnnounce = vi.fn<(text: string) => void>()
    const singleStore = createFacetedFilterSelectionStore(
      {
        selectionMode: "single",
        minSelection: 1,
        defaultValue: "a",
        isInline: false,
        closeOnSelect: true,
        onValueChange: singleOnChange,
        onRequestClose: singleOnClose,
        onSelectionLimit: singleOnLimit,
      },
      { announce: singleAnnounce },
    )

    singleStore.select([])
    expect(singleOnChange).not.toHaveBeenCalled()
    expect(singleOnClose).not.toHaveBeenCalled()
    expect(singleOnLimit).toHaveBeenCalledWith({
      reason: "min-blocked",
      limit: 1,
      count: 1,
      value: "a",
    })
    expect(singleAnnounce).toHaveBeenCalledWith("Select at least 1 option.")

    singleStore.select(["a", "b"])
    expect(singleStore.getSnapshot().draftValues).toEqual(["b"])
    expect(singleStore.getSnapshot().committedValues).toEqual(["b"])
    expect(singleOrder).toEqual(["limit:min-blocked:1:1", "change:b", "close"])

    // 2. Exact-count multiple (2/2): deselecting stages transient draft without commit;
    //    same-tick follow-up pick commits and fires post-transition limit + announcement in order.
    const exactOrder: string[] = []
    const exactOnChange = vi.fn((vals: string[]) => {
      exactOrder.push(`change:${vals.join(",")}`)
    })
    const exactOnLimit = vi.fn((ev: FacetedFilterSelectionLimitEvent) => {
      exactOrder.push(`limit:${ev.reason}:${ev.count}`)
    })
    const exactStore = createFacetedFilterSelectionStore(
      {
        selectionMode: "multiple",
        minSelection: 2,
        maxSelection: 2,
        defaultValue: ["a", "b"],
        isInline: true,
        closeOnSelect: false,
        onValueChange: exactOnChange,
        onSelectionLimit: exactOnLimit,
      },
      { announce: (text) => exactOrder.push(`announce:${text}`) },
    )

    exactStore.toggle("b")
    expect(exactOnChange).not.toHaveBeenCalled()
    expect(exactStore.getSnapshot().draftValues).toEqual(["a"])
    expect(exactStore.getSnapshot().committedValues).toEqual(["a", "b"])

    exactStore.toggle("c")
    expect(exactStore.getSnapshot().draftValues).toEqual(["a", "c"])
    expect(exactStore.getSnapshot().committedValues).toEqual(["a", "c"])
    expect(exactOrder).toEqual([
      "change:a,c",
      "limit:max-reached:2",
      "announce:Maximum of 2 options selected.",
    ])

    // 3. Range bounds (min=1, max=2): exceeding max blocks with custom formatter;
    //    dropping 2 -> 1 commits before firing min-reached limit + announcement.
    const rangeOrder: string[] = []
    const rangeStore = createFacetedFilterSelectionStore(
      {
        selectionMode: "multiple",
        minSelection: 1,
        maxSelection: 2,
        defaultValue: ["a", "b"],
        isInline: true,
        closeOnSelect: false,
        onValueChange: (vals) => rangeOrder.push(`change:${vals.join(",")}`),
        onSelectionLimit: (ev) =>
          rangeOrder.push(`limit:${ev.reason}:${ev.count}:${ev.value ?? ""}`),
        formatSelectionLimit: (ev) => `custom:${ev.reason}:${ev.limit}`,
      },
      { announce: (text) => rangeOrder.push(`announce:${text}`) },
    )

    rangeStore.toggle("c")
    expect(rangeOrder).toEqual([
      "limit:max-blocked:2:c",
      "announce:custom:max-blocked:2",
    ])

    rangeOrder.length = 0
    rangeStore.toggle("b")
    expect(rangeOrder).toEqual([
      "change:a",
      "limit:min-reached:1:",
      "announce:custom:min-reached:1",
    ])

    // 4. Derived selection flags retain exact isEmpty / canClear / canClearCommitted / canReset semantics.
    const clearableStore = createFacetedFilterSelectionStore({
      defaultValue: [],
      resetValue: ["a"],
    })
    expect(clearableStore.getSnapshot()).toMatchObject({
      isEmpty: true,
      canClear: false,
      canClearCommitted: false,
      canReset: true,
    })
    clearableStore.toggle("a")
    expect(clearableStore.getSnapshot()).toMatchObject({
      isEmpty: false,
      canClear: true,
      canClearCommitted: true,
      canReset: false,
    })

    const matchedRangeStore = createFacetedFilterSelectionStore({
      minSelection: 1,
      maxSelection: 2,
      defaultValue: ["a"],
      resetValue: ["a"],
    })
    expect(matchedRangeStore.getSnapshot()).toMatchObject({
      isEmpty: false,
      canClear: false,
      canClearCommitted: false,
      canReset: false,
    })

    const invalidResetRangeStore = createFacetedFilterSelectionStore({
      minSelection: 1,
      maxSelection: 2,
      defaultValue: ["a"],
      resetValue: [],
    })
    expect(invalidResetRangeStore.getSnapshot()).toMatchObject({
      isEmpty: false,
      canClear: false,
      canClearCommitted: false,
      canReset: false,
      isResetTargetValid: false,
    })
  })

  it("composes same-tick uncontrolled mutations and keeps controlled commits anchored to authoritative committedValues", () => {
    // Uncontrolled: consecutive same-tick toggles accumulate directly inside the store,
    // and same-tick clear / reset are idempotent once target state is reached.
    const uncontrolledChanges: string[][] = []
    const uncontrolled = createFacetedFilterSelectionStore({
      resetValue: ["default"],
      closeOnSelect: false,
      onValueChange: (vals) => uncontrolledChanges.push(vals),
    })

    uncontrolled.toggle("a")
    uncontrolled.toggle("b")
    expect(uncontrolledChanges).toEqual([["a"], ["a", "b"]])
    expect(uncontrolled.getSnapshot().committedValues).toEqual(["a", "b"])

    uncontrolled.clear()
    uncontrolled.clear()
    expect(uncontrolledChanges).toEqual([["a"], ["a", "b"], []])
    expect(uncontrolled.getSnapshot().committedValues).toEqual([])

    uncontrolled.reset()
    uncontrolled.reset()
    expect(uncontrolledChanges).toEqual([["a"], ["a", "b"], [], ["default"]])
    expect(uncontrolled.getSnapshot().committedValues).toEqual(["default"])

    // Controlled: committing clears transient draft, emits post-transition limit count,
    // and keeps draft anchored to committedValues until sync() delivers the parent's updated value.
    const controlledChanges: string[][] = []
    const controlledLimits: FacetedFilterSelectionLimitEvent[] = []
    const controlled = createFacetedFilterSelectionStore({
      minSelection: 2,
      maxSelection: 2,
      value: ["a", "b"],
      resetValue: ["a", "b"],
      isInline: true,
      closeOnSelect: false,
      onValueChange: (vals) => controlledChanges.push(vals),
      onSelectionLimit: (ev) => controlledLimits.push(ev),
    })

    controlled.toggle("b")
    expect(controlled.getSnapshot().draftValues).toEqual(["a"])
    expect(controlled.getSnapshot().committedValues).toEqual(["a", "b"])

    controlled.toggle("c")
    expect(controlledChanges).toEqual([["a", "c"]])
    expect(controlledLimits).toEqual([
      { reason: "max-reached", limit: 2, count: 2, value: undefined },
    ])
    expect(controlled.getSnapshot().draftValues).toEqual(["a", "b"])

    // Without a parent sync(), draft returned to committedValues ["a", "b"],
    // so toggling "d" exceeds max=2 against ["a", "b"] and blocks rather than assuming ["a", "c"].
    controlled.toggle("d")
    expect(controlledChanges).toEqual([["a", "c"]])
    expect(controlledLimits[1]).toEqual({
      reason: "max-blocked",
      limit: 2,
      count: 2,
      value: "d",
    })
  })

  it("enforces clear, clearCommitted, reset, and disabled guards through the selection store interface", () => {
    const onValueChange = vi.fn()
    const onSelectionLimit = vi.fn()
    const announce = vi.fn()
    const store = createFacetedFilterSelectionStore(
      {
        defaultValue: ["a"],
        resetValue: ["a"],
        closeOnSelect: false,
        onValueChange,
        onSelectionLimit,
      },
      { announce },
    )

    // clearCommitted() commits [] once and is idempotent on repeat.
    store.clearCommitted()
    store.clearCommitted()
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith([])
    expect(store.getSnapshot().canClear).toBe(false)
    expect(store.getSnapshot().canClearCommitted).toBe(false)

    // clear() on already-empty state is a no-op; toggling re-enables clearCommitted().
    store.clear()
    expect(onValueChange).toHaveBeenCalledTimes(1)

    store.toggle("b")
    expect(onValueChange).toHaveBeenCalledTimes(2)
    store.clearCommitted()
    expect(onValueChange).toHaveBeenCalledTimes(3)
    expect(onValueChange).toHaveBeenLastCalledWith([])

    // Tightening minSelection > 0 disables clearCommitted() even when committed is non-empty.
    store.toggle("b")
    expect(onValueChange).toHaveBeenCalledTimes(4)
    store.sync({
      minSelection: 1,
      defaultValue: ["a"],
      resetValue: ["a"],
      closeOnSelect: false,
      onValueChange,
      onSelectionLimit,
    })
    store.clearCommitted()
    expect(onValueChange).toHaveBeenCalledTimes(4)

    // Disabled config suppresses all mutation methods.
    store.sync({
      minSelection: 0,
      defaultValue: ["a"],
      resetValue: ["a"],
      disabled: true,
      closeOnSelect: false,
      onValueChange,
      onSelectionLimit,
    })
    store.select(["a"])
    store.toggle("c")
    store.clear()
    store.clearCommitted()
    store.reset()
    expect(onValueChange).toHaveBeenCalledTimes(4)
    expect(onSelectionLimit).not.toHaveBeenCalled()
    expect(announce).not.toHaveBeenCalled()
  })

  it("isolates selection store subscriber notifications, derives pure render-1 overrides, computes item locks, and reconciles cached selected metadata", () => {
    const onRequestClose = vi.fn()
    const store = createFacetedFilterSelectionStore({
      minSelection: 1,
      maxSelection: 2,
      value: ["a", "b"],
      resetValue: ["a", "b"],
      isInline: true,
      closeOnSelect: false,
      onRequestClose,
    })

    let notifications = 0
    const unsubscribe = store.subscribe(() => {
      notifications += 1
    })

    expect(store.getItemLock("a")).toBeUndefined()
    expect(store.getItemLock("c")).toBe("max")

    // Syncing an identical snapshot updates live config without notifying subscribers.
    store.sync({
      minSelection: 1,
      maxSelection: 2,
      value: ["a", "b"],
      resetValue: ["a", "b"],
      isInline: true,
      closeOnSelect: true,
      onRequestClose,
    })
    expect(notifications).toBe(0)

    // Controlled commit does not mutate store snapshot or notify subscribers until sync().
    store.toggle("b")
    expect(store.getSnapshot().draftValues).toEqual(["a", "b"])
    expect(notifications).toBe(0)

    // Pure deriveRenderState projects a Render-1 controlled update without mutating or notifying.
    const derived = store.deriveRenderState(
      {
        minSelection: 1,
        maxSelection: 2,
        value: ["a"],
        resetValue: ["a", "b"],
        isInline: true,
      },
      store.getStoreRevision(),
    )
    expect(derived.snapshot.draftValues).toEqual(["a"])
    expect(derived.renderOverride?.snapshot).toBe(derived.snapshot)
    expect(store.getItemLock("a", derived.snapshot)).toBe("min")
    expect(store.getSnapshot().draftValues).toEqual(["a", "b"])
    expect(notifications).toBe(0)

    // Syncing the controlled value commits the snapshot and notifies once.
    store.sync({
      minSelection: 1,
      maxSelection: 2,
      value: ["a"],
      resetValue: ["a", "b"],
      isInline: true,
      closeOnSelect: false,
      onRequestClose,
    })
    expect(notifications).toBe(1)
    expect(store.getItemLock("a")).toBe("min")
    expect(store.getItemLock("c")).toBeUndefined()

    // Single mode with minSelection=1 emits distinct "min-single" lock and honors synced closeOnSelect.
    store.sync({
      selectionMode: "single",
      minSelection: 1,
      value: "a",
      resetValue: "a",
      isInline: false,
      closeOnSelect: true,
      onRequestClose,
    })
    expect(store.getItemLock("a")).toBe("min-single")
    expect(store.getItemLock("b")).toBeUndefined()
    store.select(["a", "b"])
    expect(onRequestClose).toHaveBeenCalledTimes(1)
    unsubscribe()

    const initialCollection = createFacetItems([
      { value: "a", label: "Alpha" },
      { value: "b", label: "Beta" },
    ])
    const initialProjection = projectFacetedFilterQuery({
      collection: initialCollection,
      draftValues: ["a"],
      committedValues: ["a"],
      isEmptyQuery: true,
    })
    expect(initialProjection.selectedCache.get("a")?.label).toBe("Alpha")
    expect(initialProjection.selectedCache.has("b")).toBe(false)
    expect(initialProjection.resolveLabel("a")).toBe("Alpha")

    // Unchanged cache returns null nextSelectedCache (preserving referential stability).
    const stableProjection = projectFacetedFilterQuery({
      collection: initialCollection,
      prevSelectedCache: initialProjection.selectedCache,
      draftValues: ["a"],
      committedValues: ["a"],
      isEmptyQuery: true,
    })
    expect(stableProjection.nextSelectedCache).toBeNull()
    expect(stableProjection.selectedCache).toBe(initialProjection.selectedCache)

    // Deselecting evicts stale entry; selecting an updated label refreshes cached metadata.
    const refreshedProjection = projectFacetedFilterQuery({
      collection: createFacetItems([{ value: "b", label: "Beta v2" }]),
      prevSelectedCache: initialProjection.selectedCache,
      draftValues: ["b"],
      committedValues: ["b"],
      isEmptyQuery: true,
    })
    expect(refreshedProjection.nextSelectedCache?.has("a")).toBe(false)
    expect(refreshedProjection.nextSelectedCache?.get("b")?.label).toBe(
      "Beta v2",
    )
    expect(refreshedProjection.resolveItem("b")?.label).toBe("Beta v2")

    // NaN count/icon metadata remains referentially stable across repeated projections.
    const nanCollection = createFacetItems([
      { value: "bug", label: "Bug", count: Number.NaN, icon: Number.NaN },
    ])
    const nanInitial = projectFacetedFilterQuery({
      collection: nanCollection,
      draftValues: ["bug"],
      committedValues: ["bug"],
      isEmptyQuery: true,
    })
    const nanStable = projectFacetedFilterQuery({
      collection: nanCollection,
      prevSelectedCache: nanInitial.selectedCache,
      draftValues: ["bug"],
      committedValues: ["bug"],
      isEmptyQuery: true,
    })
    expect(nanStable.nextSelectedCache).toBeNull()
    expect(nanStable.selectedCache).toBe(nanInitial.selectedCache)

    const nanUpdated = projectFacetedFilterQuery({
      collection: createFacetItems([{ value: "bug", label: "Bug", count: 7 }]),
      prevSelectedCache: nanInitial.selectedCache,
      draftValues: ["bug"],
      committedValues: ["bug"],
      isEmptyQuery: true,
    })
    expect(nanUpdated.nextSelectedCache?.get("bug")?.count).toBe(7)
  })

  it("enforces selection bounds on equal-length replacements in exact-count transient drafts and out-of-bounds states", () => {
    // 1. Exact-count multiple (2/2): equal-length replacement during transient draft
    //    must remain transient instead of committing an under-min selection.
    const exactChanges: string[][] = []
    const exactLimits: FacetedFilterSelectionLimitEvent[] = []
    const exactBaseConfig = {
      selectionMode: "multiple" as const,
      minSelection: 2,
      maxSelection: 2,
      defaultValue: ["a", "b"],
      resetValue: ["a", "b"],
      open: true,
      onValueChange: (vals: string[]) => exactChanges.push(vals),
      onSelectionLimit: (ev: FacetedFilterSelectionLimitEvent) =>
        exactLimits.push(ev),
    }
    const exactStore = createFacetedFilterSelectionStore(exactBaseConfig)

    exactStore.toggle("a")
    expect(exactStore.getSnapshot().draftValues).toEqual(["b"])
    expect(exactStore.getSnapshot().committedValues).toEqual(["a", "b"])
    expect(exactChanges).toEqual([])

    exactStore.select(["c"])
    expect(exactStore.getSnapshot().draftValues).toEqual(["c"])
    expect(exactStore.getSnapshot().committedValues).toEqual(["a", "b"])
    expect(exactChanges).toEqual([])

    // Equal-length empty selection while in 0-item transient draft also remains transient.
    exactStore.toggle("c")
    expect(exactStore.getSnapshot().draftValues).toEqual([])
    exactStore.select([])
    expect(exactStore.getSnapshot().draftValues).toEqual([])
    expect(exactStore.getSnapshot().committedValues).toEqual(["a", "b"])
    expect(exactChanges).toEqual([])

    // Closing discards the transient draft and restores committedValues.
    exactStore.sync({ ...exactBaseConfig, open: false })
    expect(exactStore.getSnapshot().draftValues).toEqual(["a", "b"])
    expect(exactStore.getSnapshot().committedValues).toEqual(["a", "b"])

    // Reopening and completing a replacement from transient ["c"] commits at count 2.
    exactStore.sync({ ...exactBaseConfig, open: true })
    exactStore.toggle("a")
    exactStore.select(["c"])
    exactStore.toggle("d")
    expect(exactStore.getSnapshot().draftValues).toEqual(["c", "d"])
    expect(exactStore.getSnapshot().committedValues).toEqual(["c", "d"])
    expect(exactChanges).toEqual([["c", "d"]])
    expect(exactLimits).toEqual([
      { reason: "max-reached", limit: 2, count: 2, value: undefined },
    ])

    // In-bounds equal-length replacement (2 -> 2) commits immediately without spurious limit event.
    exactStore.select(["a", "b"])
    expect(exactStore.getSnapshot().committedValues).toEqual(["a", "b"])
    expect(exactChanges).toEqual([
      ["c", "d"],
      ["a", "b"],
    ])
    expect(exactLimits).toHaveLength(1)

    // 2. Non-exact range (min=2, max=4) starting under min: equal-length replacement blocks with min-blocked.
    const underMinChanges: string[][] = []
    const underMinLimits: FacetedFilterSelectionLimitEvent[] = []
    const underMinStore = createFacetedFilterSelectionStore({
      selectionMode: "multiple",
      minSelection: 2,
      maxSelection: 4,
      defaultValue: ["a"],
      open: true,
      onValueChange: (vals) => underMinChanges.push(vals),
      onSelectionLimit: (ev) => underMinLimits.push(ev),
    })

    underMinStore.select(["b"])
    expect(underMinStore.getSnapshot().draftValues).toEqual(["a"])
    expect(underMinStore.getSnapshot().committedValues).toEqual(["a"])
    expect(underMinChanges).toEqual([])
    expect(underMinLimits).toEqual([
      { reason: "min-blocked", limit: 2, count: 1, value: "a" },
    ])

    // 3. Range starting above max (max=2, initial 3 items): equal-length replacement blocks with max-blocked.
    const overMaxChanges: string[][] = []
    const overMaxLimits: FacetedFilterSelectionLimitEvent[] = []
    const overMaxStore = createFacetedFilterSelectionStore({
      selectionMode: "multiple",
      minSelection: 0,
      maxSelection: 2,
      defaultValue: ["a", "b", "c"],
      open: true,
      onValueChange: (vals) => overMaxChanges.push(vals),
      onSelectionLimit: (ev) => overMaxLimits.push(ev),
    })

    overMaxStore.select(["a", "b", "d"])
    expect(overMaxStore.getSnapshot().draftValues).toEqual(["a", "b", "c"])
    expect(overMaxStore.getSnapshot().committedValues).toEqual(["a", "b", "c"])
    expect(overMaxChanges).toEqual([])
    expect(overMaxLimits).toEqual([
      { reason: "max-blocked", limit: 2, count: 3, value: "d" },
    ])
  })

  it("prevents selection deadlock in multiple mode with minSelection=1 and maxSelection=1 via exact-count transient swaps", () => {
    const changes: string[][] = []
    const limits: FacetedFilterSelectionLimitEvent[] = []
    const baseConfig = {
      selectionMode: "multiple" as const,
      minSelection: 1,
      maxSelection: 1,
      defaultValue: ["a"],
      open: true,
      onValueChange: (vals: string[]) => changes.push(vals),
      onSelectionLimit: (ev: FacetedFilterSelectionLimitEvent) =>
        limits.push(ev),
    }
    const store = createFacetedFilterSelectionStore(baseConfig)

    expect(store.getSnapshot()).toMatchObject({
      minSelection: 1,
      maxSelection: 1,
      isExactCountMultiple: true,
      canClear: false,
      canClearCommitted: false,
    })
    expect(store.getItemLock("a")).toBeUndefined()
    expect(store.getItemLock("b")).toBe("max")

    // Selecting a second option while at max=1 blocks cleanly.
    store.toggle("b")
    expect(changes).toEqual([])
    expect(limits).toEqual([
      { reason: "max-blocked", limit: 1, count: 1, value: "b" },
    ])

    // Deselecting the sole selected option stages a transient empty draft and unlocks peers.
    store.toggle("a")
    expect(changes).toEqual([])
    expect(store.getSnapshot().draftValues).toEqual([])
    expect(store.getSnapshot().committedValues).toEqual(["a"])
    expect(store.getItemLock("b")).toBeUndefined()

    // Closing before completing the swap reverts draft to committedValues without emitting.
    store.sync({ ...baseConfig, open: false })
    expect(store.getSnapshot().draftValues).toEqual(["a"])
    expect(store.getSnapshot().committedValues).toEqual(["a"])
    expect(changes).toEqual([])

    // Reopening and completing the swap commits ["b"] and reports max-reached (limit 1, count 1).
    store.sync({ ...baseConfig, open: true })
    store.toggle("a")
    store.toggle("b")
    expect(store.getSnapshot().draftValues).toEqual(["b"])
    expect(store.getSnapshot().committedValues).toEqual(["b"])
    expect(changes).toEqual([["b"]])
    expect(limits.at(-1)).toEqual({
      reason: "max-reached",
      limit: 1,
      count: 1,
      value: undefined,
    })

    // Clamped min > max -> (1, 1) also resolves as exact-count multiple without deadlock.
    const clampedExactOne = createFacetedFilterSelectionStore({
      selectionMode: "multiple",
      minSelection: 3,
      maxSelection: 1,
      defaultValue: ["a"],
    })
    expect(clampedExactOne.getSnapshot().isExactCountMultiple).toBe(true)
    expect(clampedExactOne.getItemLock("a")).toBeUndefined()

    // Single mode with minSelection=1 stays distinct from exact-count multiple.
    const singleMinOne = createFacetedFilterSelectionStore({
      selectionMode: "single",
      minSelection: 1,
      defaultValue: "a",
    })
    expect(singleMinOne.getSnapshot().isExactCountMultiple).toBe(false)
    expect(singleMinOne.getItemLock("a")).toBe("min-single")
  })

  it("treats maxSelection=Infinity as unlimited without warnings while still clamping NaN, negative, -Infinity, and minSelection=Infinity to 0", () => {
    const unlimitedInput = {
      selectionMode: "multiple" as const,
      maxSelection: Number.POSITIVE_INFINITY,
    }
    const unlimitedStore = createFacetedFilterSelectionStore(unlimitedInput)
    expect(unlimitedStore.getSnapshot().maxSelection).toBeUndefined()
    expect(
      unlimitedStore.deriveRenderState(unlimitedInput, 0).boundsWarnings,
    ).toEqual([])
    expect(unlimitedStore.getItemLock("a")).toBeUndefined()
    unlimitedStore.toggle("a")
    unlimitedStore.toggle("b")
    expect(unlimitedStore.getSnapshot().draftValues).toEqual(["a", "b"])

    const minWithUnlimitedMaxInput = {
      selectionMode: "multiple" as const,
      minSelection: 2,
      maxSelection: Number.POSITIVE_INFINITY,
    }
    const minWithUnlimitedMax = createFacetedFilterSelectionStore(
      minWithUnlimitedMaxInput,
    )
    expect(minWithUnlimitedMax.getSnapshot()).toMatchObject({
      minSelection: 2,
      maxSelection: undefined,
      isExactCountMultiple: false,
    })
    expect(
      minWithUnlimitedMax.deriveRenderState(minWithUnlimitedMaxInput, 0)
        .boundsWarnings,
    ).toEqual([])

    for (const invalidMax of [Number.NEGATIVE_INFINITY, Number.NaN, -1]) {
      const invalidInput = {
        selectionMode: "multiple" as const,
        maxSelection: invalidMax,
      }
      const invalidStore = createFacetedFilterSelectionStore(invalidInput)
      expect(invalidStore.getSnapshot().maxSelection).toBe(0)
      expect(invalidStore.getItemLock("a")).toBe("max")
      expect(
        invalidStore.deriveRenderState(invalidInput, 0).boundsWarnings,
      ).toHaveLength(1)
    }

    const infiniteMinInput = {
      selectionMode: "multiple" as const,
      minSelection: Number.POSITIVE_INFINITY,
    }
    const infiniteMinStore = createFacetedFilterSelectionStore(infiniteMinInput)
    expect(infiniteMinStore.getSnapshot().minSelection).toBe(0)
    expect(
      infiniteMinStore.deriveRenderState(infiniteMinInput, 0).boundsWarnings,
    ).toHaveLength(1)
  })
})
