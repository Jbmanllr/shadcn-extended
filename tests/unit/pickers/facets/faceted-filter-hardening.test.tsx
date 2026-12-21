// @vitest-environment jsdom
import {
  StrictMode,
  act,
  useLayoutEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import { afterEach, assert, describe, expect, it, vi } from "vitest"

import {
  FacetedFilter,
  FacetedFilterClear,
  FacetedFilterContent,
  FacetedFilterDescription,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterReset,
  FacetedFilterSelectAll,
  FacetedFilterTrigger,
  FacetedFilterTriggerBadges,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  FacetedFilterViewport,
  createFacetItems,
  useFacetedFilter,
  useFacetedFilterVirtualSync,
  type FacetItemCollection,
  type FacetOption,
  type FacetedFilterContextValue,
} from "@/components/ui/shadcn-extended/faceted-filter"
import {
  FacetedFilterCore,
  useFacetedFilterActions,
  type FacetedFilterCoreProps,
  type FacetedFilterInternalActions,
} from "@/components/ui/shadcn-extended/faceted-filter-core"

import { createTestRoot } from "../../../setup/react-client"

const ITEMS = createFacetItems([
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
  { value: "c", label: "Gamma" },
  { value: "d", label: "Delta" },
])

afterEach(() => {
  // Unstub globals before restoring real timers so stubs created after
  // vi.useFakeTimers() do not restore a dead fake requestAnimationFrame.
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("FacetedFilter core & trigger hardening (Slice 4A)", () => {
  it("invalidates transient exact-count selection when controlled value or bounds change while open (astra:F13)", async () => {
    let latestCtx: FacetedFilterContextValue | null = null
    const onValueChange = vi.fn()

    function Probe() {
      latestCtx = useFacetedFilter()
      return null
    }

    function Harness({
      value,
      minSelection,
      maxSelection,
    }: {
      readonly value: readonly string[]
      readonly minSelection: number
      readonly maxSelection: number
    }) {
      return (
        <FacetedFilterCore
          selectionMode="multiple"
          items={ITEMS}
          value={value}
          onValueChange={onValueChange}
          minSelection={minSelection}
          maxSelection={maxSelection}
          open
        >
          <Probe />
        </FacetedFilterCore>
      )
    }

    const root = createTestRoot()
    await root.render(
      <Harness value={["a", "b"]} minSelection={2} maxSelection={2} />,
    )
    expect(latestCtx!.state.values).toEqual(["a", "b"])

    // Deselect "b" in exact-count (2/2) immediate mode -> transient ["a"], no commit yet
    await act(async () => {
      latestCtx!.actions.toggle("b")
    })
    expect(latestCtx!.state.values).toEqual(["a"])
    expect(onValueChange).not.toHaveBeenCalled()

    await root.render(
      <Harness value={["c", "d"]} minSelection={2} maxSelection={2} />,
    )
    expect(latestCtx!.state.values).toEqual(["c", "d"])

    // Next pick replaces against ["c", "d"], not stale transient ["a"]
    await act(async () => {
      latestCtx!.actions.toggle("d")
    })
    expect(latestCtx!.state.values).toEqual(["c"])

    // Changing bounds while transient is active must also drop stale transient selection
    await root.render(
      <Harness value={["c", "d"]} minSelection={3} maxSelection={3} />,
    )
    expect(latestCtx!.state.values).toEqual(["c", "d"])
  })

  it("composes consecutive synchronous actions.toggle calls without losing the first update (astra:F14)", async () => {
    let latestCtx: FacetedFilterContextValue | null = null
    const onValueChange = vi.fn()

    function Probe() {
      latestCtx = useFacetedFilter()
      return null
    }

    function UncontrolledHarness(
      props: Partial<FacetedFilterCoreProps> & {
        readonly children?: ReactNode
      },
    ) {
      return (
        <FacetedFilterCore
          selectionMode="multiple"
          items={ITEMS}
          defaultValue={[]}
          onValueChange={onValueChange}
          open
          {...props}
        >
          <Probe />
        </FacetedFilterCore>
      )
    }

    const root = createTestRoot()
    await root.render(<UncontrolledHarness />)

    await act(async () => {
      latestCtx!.actions.toggle("a")
      latestCtx!.actions.toggle("b")
    })
    expect(latestCtx!.state.values).toEqual(["a", "b"])
    expect(onValueChange).toHaveBeenLastCalledWith(["a", "b"])

    onValueChange.mockClear()
    await root.render(
      <UncontrolledHarness
        key="exact"
        defaultValue={["a", "b"]}
        minSelection={2}
        maxSelection={2}
      />,
    )
    await act(async () => {
      latestCtx!.actions.toggle("b")
      latestCtx!.actions.toggle("c")
    })
    expect(latestCtx!.state.values).toEqual(["a", "c"])
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith(["a", "c"])
  })

  it("keeps same-tick clearCommitted() idempotent and allows same-tick toggle() -> clearCommitted() in uncontrolled mode", async () => {
    // 1. Same-tick double click on FacetedFilterTriggerClear emits only one [] commit
    const onTriggerClearChange = vi.fn()
    const triggerRoot = createTestRoot()
    await triggerRoot.render(
      <FacetedFilter
        title="Status"
        items={ITEMS}
        defaultValue={["a"]}
        onValueChange={onTriggerClearChange}
      >
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear />
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )

    const clearBtn = triggerRoot.container.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-trigger-clear"]',
    )
    assert(clearBtn)
    await act(async () => {
      clearBtn.click()
      clearBtn.click()
    })
    expect(onTriggerClearChange).toHaveBeenCalledTimes(1)
    expect(onTriggerClearChange).toHaveBeenCalledWith([])
    expect(
      triggerRoot.container.querySelector(
        '[data-slot="faceted-filter-trigger-clear"]',
      ),
    ).toBeNull()

    // 2. Same-tick toggle("a") -> clearCommitted() in uncontrolled mode starting empty
    const onCoreChange = vi.fn()
    let latestCtx: FacetedFilterContextValue | null = null
    let latestActions: FacetedFilterInternalActions | null = null

    function CoreProbe() {
      latestCtx = useFacetedFilter()
      latestActions = useFacetedFilterActions()
      return null
    }

    const coreRoot = createTestRoot()
    await coreRoot.render(
      <FacetedFilterCore
        selectionMode="multiple"
        items={ITEMS}
        defaultValue={[]}
        onValueChange={onCoreChange}
        open
      >
        <CoreProbe />
      </FacetedFilterCore>,
    )

    expect(latestCtx!.state.committedValues).toEqual([])
    await act(async () => {
      latestCtx!.actions.toggle("a")
      latestActions!.clearCommitted()
    })
    expect(latestCtx!.state.values).toEqual([])
    expect(latestCtx!.state.committedValues).toEqual([])
    expect(onCoreChange.mock.calls).toEqual([[["a"]], [[]]])
  })

  it("prevents torn reads during Render 1 and child useLayoutEffect across async items resolution, controlled open+value, and selectionMode+value switches", async () => {
    // 1. Async items resolution: collection, resolveItem, resolveLabel, and TriggerBadges agree on Render 1 and child useLayoutEffect
    interface AsyncObs {
      readonly phase: "render" | "layout"
      readonly hasInCollection: boolean
      readonly resolvedItemLabel: string | undefined
      readonly resolvedLabel: string
      readonly badgeText: string | null
    }
    const asyncObservations: AsyncObs[] = []
    const asyncRoot = createTestRoot()

    function AsyncProbe() {
      const { meta } = useFacetedFilter()
      const hasInCollection = meta.collection?.has("u-42") ?? false
      const resolvedItemLabel = meta.resolveItem("u-42")?.label
      const resolvedLabel = meta.resolveLabel("u-42")
      asyncObservations.push({
        phase: "render",
        hasInCollection,
        resolvedItemLabel,
        resolvedLabel,
        badgeText: null,
      })
      useLayoutEffect(() => {
        const badgesEl = asyncRoot.container.querySelector(
          '[data-slot="faceted-filter-trigger-badges"]',
        )
        asyncObservations.push({
          phase: "layout",
          hasInCollection,
          resolvedItemLabel,
          resolvedLabel,
          badgeText: badgesEl?.textContent ?? null,
        })
      })
      return null
    }

    function AsyncHarness({
      items,
    }: {
      readonly items: readonly FacetOption[]
    }) {
      return (
        <FacetedFilter title="Assignees" items={items} value={["u-42"]} open>
          <FacetedFilterTrigger />
          <FacetedFilterContent>
            <AsyncProbe />
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterContent>
        </FacetedFilter>
      )
    }

    await asyncRoot.render(<AsyncHarness items={[]} />)
    asyncObservations.length = 0
    await asyncRoot.render(
      <AsyncHarness items={[{ value: "u-42", label: "Ada Lovelace" }]} />,
    )

    expect(asyncObservations.length).toBeGreaterThanOrEqual(2)
    for (const obs of asyncObservations) {
      if (obs.hasInCollection) {
        expect(obs.resolvedItemLabel).toBe("Ada Lovelace")
        expect(obs.resolvedLabel).toBe("Ada Lovelace")
        if (obs.phase === "layout") {
          expect(obs.badgeText).toBe("Ada Lovelace")
        }
      }
    }
    await asyncRoot.unmount()

    // 2. Controlled open + value simultaneous update: Render 1 & child useLayoutEffect see new values, SelectAll, Combobox selection, and TriggerBadges synchronously
    interface OpenValueObs {
      readonly phase: "render" | "layout"
      readonly open: boolean
      readonly values: readonly string[]
      readonly committedValues: readonly string[]
      readonly count: number
      readonly isEmpty: boolean
      readonly canClear: boolean
      readonly selectAllIndeterminate: boolean
      readonly itemASelected: string | null
      readonly badgeText: string | null
    }
    const openValueObservations: OpenValueObs[] = []
    const openValueRoot = createTestRoot()

    function OpenValueProbe() {
      const { state } = useFacetedFilter()
      openValueObservations.push({
        phase: "render",
        open: state.open,
        values: state.values,
        committedValues: state.committedValues,
        count: state.count,
        isEmpty: state.isEmpty,
        canClear: state.canClear,
        selectAllIndeterminate: false,
        itemASelected: null,
        badgeText: null,
      })
      useLayoutEffect(() => {
        const selectAllEl = document.querySelector(
          '[data-slot="faceted-filter-select-all"]',
        )
        const itemA = document.querySelector(
          '[role="option"][data-label="Alpha"]',
        )
        const badgesEl = openValueRoot.container.querySelector(
          '[data-slot="faceted-filter-trigger-badges"]',
        )
        openValueObservations.push({
          phase: "layout",
          open: state.open,
          values: state.values,
          committedValues: state.committedValues,
          count: state.count,
          isEmpty: state.isEmpty,
          canClear: state.canClear,
          selectAllIndeterminate:
            selectAllEl?.hasAttribute("data-indeterminate") ?? false,
          itemASelected: itemA?.getAttribute("aria-selected") ?? null,
          badgeText: badgesEl?.textContent ?? null,
        })
      })
      return null
    }

    function OpenValueHarness({
      open,
      value,
    }: {
      readonly open: boolean
      readonly value: readonly string[]
    }) {
      return (
        <FacetedFilter
          title="Status"
          items={ITEMS}
          open={open}
          value={value}
          onValueChange={() => {}}
        >
          <FacetedFilterTrigger />
          <FacetedFilterContent>
            <OpenValueProbe />
            <FacetedFilterSelectAll />
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterContent>
        </FacetedFilter>
      )
    }

    await openValueRoot.render(<OpenValueHarness open={false} value={[]} />)
    openValueObservations.length = 0
    await openValueRoot.render(<OpenValueHarness open value={["a", "b"]} />)

    const openObs = openValueObservations.filter((obs) => obs.open)
    expect(openObs.length).toBeGreaterThanOrEqual(2)
    for (const obs of openObs) {
      expect(obs.values).toEqual(["a", "b"])
      expect(obs.committedValues).toEqual(["a", "b"])
      expect(obs.count).toBe(2)
      expect(obs.isEmpty).toBe(false)
      expect(obs.canClear).toBe(true)
      if (obs.phase === "layout") {
        expect(obs.selectAllIndeterminate).toBe(true)
        expect(obs.itemASelected).toBe("true")
        expect(obs.badgeText).toBe("AlphaBeta")
      }
    }
    await openValueRoot.unmount()

    // 3. selectionMode + value + minSelection simultaneous switch:
    //    no torn reads in useFacetedFilter / TriggerBadges / SelectAll, and FacetedFilterItem never mixes new selectionMode with stale store lock
    interface ModeSwitchObs {
      readonly phase: "render" | "layout"
      readonly selectionMode: "single" | "multiple"
      readonly values: readonly string[]
      readonly committedValues: readonly string[]
      readonly badgeText: string | null
      readonly itemADataDisabled: boolean
      readonly itemAAriaDisabled: string | null
      readonly itemALocked: string | null
    }
    const modeObservations: ModeSwitchObs[] = []
    const modeRoot = createTestRoot()

    function ModeSwitchProbe() {
      const { state } = useFacetedFilter()
      modeObservations.push({
        phase: "render",
        selectionMode: state.selectionMode,
        values: state.values,
        committedValues: state.committedValues,
        badgeText: null,
        itemADataDisabled: false,
        itemAAriaDisabled: null,
        itemALocked: null,
      })
      useLayoutEffect(() => {
        const badgesEl = modeRoot.container.querySelector(
          '[data-slot="faceted-filter-trigger-badges"]',
        )
        const itemA = modeRoot.container.querySelector(
          '[role="option"][data-label="Alpha"]',
        )
        modeObservations.push({
          phase: "layout",
          selectionMode: state.selectionMode,
          values: state.values,
          committedValues: state.committedValues,
          badgeText: badgesEl?.textContent ?? null,
          itemADataDisabled: itemA?.hasAttribute("data-disabled") ?? false,
          itemAAriaDisabled: itemA?.getAttribute("aria-disabled") ?? null,
          itemALocked: itemA?.getAttribute("data-selection-locked") ?? null,
        })
      })
      return null
    }

    type ModeHarnessProps =
      | {
          readonly selectionMode: "single"
          readonly minSelection: 0 | 1
          readonly value: string | null
        }
      | {
          readonly selectionMode: "multiple"
          readonly minSelection: number
          readonly value: readonly string[]
        }

    function ModeHarness(props: ModeHarnessProps) {
      const content = (
        <>
          <FacetedFilterTriggerBadges />
          <ModeSwitchProbe />
          <FacetedFilterSelectAll />
          <FacetedFilterList>
            {(item) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </>
      )
      if (props.selectionMode === "single") {
        return (
          <FacetedFilterInline
            title="Mode"
            items={ITEMS}
            selectionMode="single"
            minSelection={props.minSelection}
            value={props.value}
            onValueChange={() => {}}
          >
            {content}
          </FacetedFilterInline>
        )
      }
      return (
        <FacetedFilterInline
          title="Mode"
          items={ITEMS}
          selectionMode="multiple"
          minSelection={props.minSelection}
          value={props.value}
          onValueChange={() => {}}
        >
          {content}
        </FacetedFilterInline>
      )
    }

    // Start in single mode min=1 value="a": DOM emits data-selection-locked="min" + aria-disabled="true" without data-disabled
    await modeRoot.render(
      <ModeHarness selectionMode="single" minSelection={1} value="a" />,
    )
    const settledSingle = modeObservations
      .filter((obs) => obs.phase === "layout")
      .at(-1)!
    expect(settledSingle.itemALocked).toBe("min")
    expect(settledSingle.itemAAriaDisabled).toBe("true")
    expect(settledSingle.itemADataDisabled).toBe(false)

    // Switch single (min=1, "a") -> multiple (min=0, ["a", "b"]):
    // "a" must NEVER flash data-disabled on Render 1, and context + badges must agree on ["a", "b"]
    modeObservations.length = 0
    await modeRoot.render(
      <ModeHarness
        selectionMode="multiple"
        minSelection={0}
        value={["a", "b"]}
      />,
    )
    expect(modeObservations.length).toBeGreaterThanOrEqual(2)
    for (const obs of modeObservations) {
      expect(obs.selectionMode).toBe("multiple")
      expect(obs.values).toEqual(["a", "b"])
      expect(obs.committedValues).toEqual(["a", "b"])
      if (obs.phase === "layout") {
        expect(obs.badgeText).toBe("AlphaBeta")
        expect(obs.itemADataDisabled).toBe(false)
      }
    }

    // Switch multiple (min=1, ["a"]) -> single (min=0, "b"):
    // "a" must NEVER emit hybrid (aria-disabled="true" without data-disabled) on Render 1,
    // and context + badges must agree on ["b"] ("Beta")
    await modeRoot.render(
      <ModeHarness selectionMode="multiple" minSelection={1} value={["a"]} />,
    )
    modeObservations.length = 0
    await modeRoot.render(
      <ModeHarness selectionMode="single" minSelection={0} value="b" />,
    )
    expect(modeObservations.length).toBeGreaterThanOrEqual(2)
    for (const obs of modeObservations) {
      expect(obs.selectionMode).toBe("single")
      expect(obs.values).toEqual(["b"])
      expect(obs.committedValues).toEqual(["b"])
      if (obs.phase === "layout") {
        expect(obs.badgeText).toBe("Beta")
        // Either still cleanly disabled from previous multiple snapshot OR completely unlocked — never single-min hybrid!
        if (obs.itemAAriaDisabled === "true") {
          expect(obs.itemADataDisabled).toBe(true)
        }
      }
    }
    // After layout sync settles, "a" is completely unlocked in single min=0 mode.
    const settledItemA = modeRoot.container.querySelector(
      '[role="option"][data-label="Alpha"]',
    )
    expect(settledItemA?.hasAttribute("data-disabled")).toBe(false)
    expect(settledItemA?.getAttribute("aria-disabled")).toBeNull()
    expect(settledItemA?.getAttribute("data-selection-locked")).toBeNull()
    await modeRoot.unmount()
  })

  it("keeps selector consumers and context readers consistent on Render 1 under StrictMode with memoized children", async () => {
    interface SelectorObs {
      readonly values: readonly string[]
      readonly triggerActive: boolean
      readonly hasTriggerClear: boolean
      readonly clearDisabled: boolean
      readonly resetDisabled: boolean
      readonly itemBLock: string | null
    }
    const observations: SelectorObs[] = []
    const root = createTestRoot()

    function LayoutObserver() {
      const { state } = useFacetedFilter()
      useLayoutEffect(() => {
        const trigger = root.container.querySelector(
          '[data-faceted-filter-part="trigger"]',
        )
        const triggerClear = root.container.querySelector(
          '[data-slot="faceted-filter-trigger-clear"]',
        )
        const clearBtn = document.querySelector<HTMLButtonElement>(
          '[data-slot="faceted-filter-clear"]',
        )
        const resetBtn = document.querySelector<HTMLButtonElement>(
          '[data-slot="faceted-filter-reset"]',
        )
        const itemB = document.querySelector(
          '[role="option"][data-label="Beta"]',
        )
        observations.push({
          values: state.values,
          triggerActive: trigger?.hasAttribute("data-active") ?? false,
          hasTriggerClear: triggerClear !== null,
          clearDisabled: clearBtn?.disabled ?? true,
          resetDisabled: resetBtn?.disabled ?? true,
          itemBLock: itemB?.getAttribute("data-selection-locked") ?? null,
        })
      })
      return null
    }

    // Static element tree ensures memoized/unchanged children only update from
    // context or store subscriptions — catching any Render-1 selector lag.
    const staticChildren = (
      <>
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear />
        </FacetedFilterTriggerGroup>
        <FacetedFilterContent>
          <LayoutObserver />
          <FacetedFilterList>
            <FacetedFilterItem value="a">Alpha</FacetedFilterItem>
            <FacetedFilterItem value="b">Beta</FacetedFilterItem>
          </FacetedFilterList>
          <FacetedFilterClear />
          <FacetedFilterReset />
        </FacetedFilterContent>
      </>
    )

    function StrictHarness({ value }: { readonly value: readonly string[] }) {
      return (
        <StrictMode>
          <FacetedFilter
            title="Status"
            items={ITEMS}
            value={value}
            resetValue={["d"]}
            maxSelection={1}
            open
            onValueChange={() => {}}
          >
            {staticChildren}
          </FacetedFilter>
        </StrictMode>
      )
    }

    await root.render(<StrictHarness value={[]} />)
    observations.length = 0
    await root.render(<StrictHarness value={["a"]} />)

    expect(observations.length).toBeGreaterThanOrEqual(1)
    for (const obs of observations) {
      expect(obs.values).toEqual(["a"])
      expect(obs.triggerActive).toBe(true)
      expect(obs.hasTriggerClear).toBe(true)
      expect(obs.clearDisabled).toBe(false)
      expect(obs.resetDisabled).toBe(false)
      expect(obs.itemBLock).toBe("max")
    }

    observations.length = 0
    await root.render(<StrictHarness value={[]} />)

    expect(observations.length).toBeGreaterThanOrEqual(1)
    for (const obs of observations) {
      expect(obs.values).toEqual([])
      expect(obs.triggerActive).toBe(false)
      expect(obs.hasTriggerClear).toBe(false)
      expect(obs.clearDisabled).toBe(true)
      expect(obs.resetDisabled).toBe(false)
      expect(obs.itemBLock).toBeNull()
    }
  })

  it("preserves Trigger and unaffected Item re-render isolation when toggling selection", async () => {
    let triggerRenders = 0
    let itemCRenders = 0
    let latestActions: FacetedFilterContextValue["actions"] | null = null

    function ActionCapture() {
      latestActions = useFacetedFilter().actions
      return null
    }

    const renderTrigger: ComponentProps<
      typeof FacetedFilterTrigger
    >["render"] = (props) => {
      triggerRenders += 1
      return <button type="button" {...props} />
    }
    const renderItemC: ComponentProps<typeof FacetedFilterItem>["render"] = (
      props,
    ) => {
      itemCRenders += 1
      return <div {...props} />
    }

    const root = createTestRoot()
    await root.render(
      <FacetedFilter title="Status" items={ITEMS} defaultValue={["a"]} open>
        <FacetedFilterTrigger render={renderTrigger}>
          <span>Status</span>
          <FacetedFilterTriggerBadges />
        </FacetedFilterTrigger>
        <FacetedFilterContent>
          <ActionCapture />
          <FacetedFilterList>
            <FacetedFilterItem value="a">Alpha</FacetedFilterItem>
            <FacetedFilterItem value="b">Beta</FacetedFilterItem>
            <FacetedFilterItem value="c" render={renderItemC}>
              Gamma
            </FacetedFilterItem>
          </FacetedFilterList>
        </FacetedFilterContent>
      </FacetedFilter>,
    )

    const triggerBefore = triggerRenders
    const itemCBefore = itemCRenders

    // Toggling "b" keeps hasCommittedSelection=true and item "c" lock=undefined
    await act(async () => {
      latestActions!.toggle("b")
    })

    expect(
      root.container.querySelector(
        '[data-slot="faceted-filter-trigger-badges"]',
      )?.textContent,
    ).toBe("AlphaBeta")
    expect(triggerRenders).toBe(triggerBefore)
    expect(itemCRenders).toBe(itemCBefore)
  })

  it("syncs custom function-form render id on FacetedFilterDescription without sticky feedback loops (astra:F27)", async () => {
    const observedPropsIds: Array<string | undefined> = []
    let setCustomIdMode: ((next: boolean) => void) | null = null

    function DescriptionHarness() {
      const [useCustomId, setUseCustomId] = useState(true)
      setCustomIdMode = setUseCustomId
      return (
        <FacetedFilter title="Status" items={ITEMS} open>
          <FacetedFilterTrigger />
          <FacetedFilterDescription
            render={(props) => {
              observedPropsIds.push(props.id)
              return (
                <p {...props} id={useCustomId ? "custom-facet-desc" : props.id}>
                  Filter description
                </p>
              )
            }}
          />
        </FacetedFilter>
      )
    }

    const root = createTestRoot()
    await root.render(<DescriptionHarness />)

    const desc = root.container.querySelector(
      '[data-faceted-filter-part="description"]',
    )
    expect(desc?.id).toBe("custom-facet-desc")
    // useSyncedRenderElementId detects the custom DOM id and triggers a sync render
    // while useSyncedFallbackRender keeps feeding fallbackId (not "custom-facet-desc")
    // back into the render function to prevent sticky feedback loops.
    expect(observedPropsIds.length).toBeGreaterThanOrEqual(2)
    const fallbackId = observedPropsIds[0]
    expect(fallbackId).toBeTruthy()
    expect(observedPropsIds.every((id) => id === fallbackId)).toBe(true)

    await act(async () => {
      setCustomIdMode?.(false)
    })
    expect(desc?.id).toBe(fallbackId)
  })

  it("applies FacetedFilterSelectAll over filtered non-disabled items while preserving out-of-filter selections and honoring minSelection/maxSelection", async () => {
    const selectAllItems = createFacetItems([
      { value: "alpha", label: "Alpha" },
      { value: "altar", label: "Altar", disabled: true },
      { value: "alpine", label: "Alpine" },
      { value: "echo", label: "Echo" },
    ])
    const onValueChange = vi.fn()

    function SelectAllHarness({
      value,
      inputValue = "al",
      minSelection,
      maxSelection,
      items = selectAllItems,
    }: {
      readonly value?: readonly string[]
      readonly inputValue?: string
      readonly minSelection?: number
      readonly maxSelection?: number
      readonly items?: FacetItemCollection<FacetOption<string>, string>
    }) {
      return (
        <FacetedFilterInline
          title="Status"
          items={items}
          defaultValue={value === undefined ? ["echo", "alpha"] : undefined}
          value={value}
          onValueChange={onValueChange}
          inputValue={inputValue}
          onInputValueChange={() => {}}
          minSelection={minSelection}
          maxSelection={maxSelection}
        >
          <FacetedFilterInput />
          <FacetedFilterSelectAll />
          <FacetedFilterList>
            {(item) => (
              <FacetedFilterItem
                key={item.value}
                value={item.value}
                disabled={item.disabled}
              >
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      )
    }

    const root = createTestRoot()
    await root.render(<SelectAllHarness />)

    const checkbox = () =>
      root.container.querySelector<HTMLElement>(
        '[data-slot="faceted-filter-select-all"]',
      )

    // Filtered items for "al" are Alpha (selected), Altar (disabled), Alpine (unselected); Echo is out-of-filter.
    expect(checkbox()?.hasAttribute("data-indeterminate")).toBe(true)
    expect(checkbox()?.hasAttribute("data-disabled")).toBe(false)

    // Clicking Select all adds only enabled filtered items and preserves out-of-filter "echo".
    await act(async () => {
      checkbox()!.click()
    })
    expect(onValueChange).toHaveBeenLastCalledWith(["echo", "alpha", "alpine"])
    expect(checkbox()?.hasAttribute("data-checked")).toBe(true)
    expect(root.container.textContent).toContain("Deselect all")

    // Clicking Deselect all removes filtered enabled items while preserving out-of-filter "echo".
    await act(async () => {
      checkbox()!.click()
    })
    expect(onValueChange).toHaveBeenLastCalledWith(["echo"])
    expect(checkbox()?.hasAttribute("data-unchecked")).toBe(true)

    // Disables when selecting all filtered items would exceed maxSelection.
    onValueChange.mockClear()
    await root.render(
      <SelectAllHarness value={["echo", "alpha"]} maxSelection={2} />,
    )
    expect(checkbox()?.hasAttribute("data-disabled")).toBe(true)
    expect(checkbox()?.getAttribute("aria-disabled")).toBe("true")
    await act(async () => {
      checkbox()!.click()
    })
    expect(onValueChange).not.toHaveBeenCalled()

    // Disables when deselecting all filtered items would drop below minSelection.
    await root.render(
      <SelectAllHarness value={["echo", "alpha", "alpine"]} minSelection={2} />,
    )
    expect(checkbox()?.hasAttribute("data-checked")).toBe(true)
    expect(checkbox()?.hasAttribute("data-disabled")).toBe(true)
    await act(async () => {
      checkbox()!.click()
    })
    expect(onValueChange).not.toHaveBeenCalled()

    // Remains enabled when preserved out-of-filter items alone satisfy minSelection.
    await root.render(
      <SelectAllHarness value={["echo", "alpha", "alpine"]} minSelection={1} />,
    )
    expect(checkbox()?.hasAttribute("data-disabled")).toBe(false)

    // Disables when all filtered items are disabled.
    const onlyDisabled = createFacetItems([
      { value: "altar", label: "Altar", disabled: true },
    ])
    await root.render(
      <SelectAllHarness items={onlyDisabled} value={[]} inputValue="" />,
    )
    expect(checkbox()?.hasAttribute("data-disabled")).toBe(true)
  })

  it("keeps FacetedFilterIndexedItem from re-rendering on queryState updates when ariaSetSize is unchanged", async () => {
    let itemARenders = 0
    const renderItemA: ComponentProps<typeof FacetedFilterItem>["render"] = (
      props,
    ) => {
      itemARenders += 1
      return <div {...props} />
    }

    const staticList = (
      <FacetedFilterList>
        <FacetedFilterItem value="a" index={0} render={renderItemA}>
          Alpha
        </FacetedFilterItem>
        <FacetedFilterItem value="b" index={1}>
          Beta
        </FacetedFilterItem>
      </FacetedFilterList>
    )

    function IndexedHarness({
      isLoadingMore,
      inputValue,
      totalCount,
    }: {
      readonly isLoadingMore: boolean
      readonly inputValue: string
      readonly totalCount: number
    }) {
      return (
        <FacetedFilterInline
          title="Status"
          items={ITEMS}
          filter={null}
          virtualized
          hasMore
          totalCount={totalCount}
          isLoadingMore={isLoadingMore}
          inputValue={inputValue}
          onInputValueChange={() => {}}
        >
          {staticList}
        </FacetedFilterInline>
      )
    }

    const root = createTestRoot()
    await root.render(
      <IndexedHarness isLoadingMore={false} inputValue="" totalCount={50} />,
    )

    const itemA = root.container.querySelector(
      '[role="option"][data-faceted-filter-index="0"]',
    )
    expect(itemA?.getAttribute("aria-posinset")).toBe("1")
    expect(itemA?.getAttribute("aria-setsize")).toBe("50")

    const rendersBefore = itemARenders

    await root.render(
      <IndexedHarness isLoadingMore inputValue="al" totalCount={50} />,
    )
    expect(itemARenders).toBe(rendersBefore)

    await root.render(
      <IndexedHarness isLoadingMore={false} inputValue="alp" totalCount={50} />,
    )
    expect(itemARenders).toBe(rendersBefore)

    // Positive control: changing ariaSetSize (50 -> 60) re-renders the indexed item with the new setsize.
    await root.render(
      <IndexedHarness isLoadingMore={false} inputValue="alp" totalCount={60} />,
    )
    expect(itemARenders).toBeGreaterThan(rendersBefore)
    expect(itemA?.getAttribute("aria-setsize")).toBe("60")
  })

  it("renders selected options with count=NaN or icon=NaN without looping and refreshes when metadata changes", async () => {
    let latestCtx: FacetedFilterContextValue | null = null

    function Probe() {
      latestCtx = useFacetedFilter()
      return null
    }

    function NanHarness({
      items,
    }: {
      readonly items: readonly FacetOption<string>[]
    }) {
      return (
        <FacetedFilterInline title="Labels" items={items} value={["bug"]}>
          <Probe />
          <FacetedFilterList>
            {(item) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      )
    }

    const root = createTestRoot()
    await root.render(
      <NanHarness
        items={[
          {
            value: "bug",
            label: "Bug",
            count: Number.NaN,
            icon: Number.NaN,
          },
        ]}
      />,
    )

    expect(latestCtx!.meta.resolveLabel("bug")).toBe("Bug")
    expect(Number.isNaN(latestCtx!.meta.resolveItem("bug")?.count)).toBe(true)

    // Updating count from NaN -> 4 refreshes cached selected option metadata cleanly.
    await root.render(
      <NanHarness items={[{ value: "bug", label: "Bug", count: 4 }]} />,
    )
    expect(latestCtx!.meta.resolveItem("bug")?.count).toBe(4)

    // Removing the live item retains the cached metadata from the last valid update.
    await root.render(<NanHarness items={[]} />)
    expect(latestCtx!.meta.resolveItem("bug")?.count).toBe(4)
  })

  it("blocks defaultOpen, closes open uncontrolled popovers without reopening, and enforces closed state while controlled open is disabled", async () => {
    let latestState: FacetedFilterContextValue["state"] | null = null
    let latestActions: FacetedFilterContextValue["actions"] | null = null
    const onOpenChange = vi.fn()

    function StateProbe() {
      const ctx = useFacetedFilter()
      latestState = ctx.state
      latestActions = ctx.actions
      return null
    }

    function PopoverHarness({
      open,
      defaultOpen,
      disabled,
      customTrigger = false,
    }: {
      readonly open?: boolean
      readonly defaultOpen?: boolean
      readonly disabled: boolean
      readonly customTrigger?: boolean
    }) {
      return (
        <FacetedFilter
          title="Status"
          items={ITEMS}
          open={open}
          defaultOpen={defaultOpen}
          disabled={disabled}
          onOpenChange={onOpenChange}
        >
          <StateProbe />
          {customTrigger ? (
            <FacetedFilterTrigger
              render={<button type="button" data-testid="raw-trigger" />}
            >
              Status
            </FacetedFilterTrigger>
          ) : (
            <FacetedFilterTrigger />
          )}
          <FacetedFilterContent>
            <FacetedFilterInput />
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterContent>
        </FacetedFilter>
      )
    }

    // 1. Uncontrolled defaultOpen=true + disabled=true starts closed and stays closed on re-enable.
    const root1 = createTestRoot()
    await root1.render(<PopoverHarness defaultOpen disabled />)
    expect(latestState!.open).toBe(false)
    expect(
      document.body.querySelector('[data-faceted-filter-part="content"]'),
    ).toBeNull()

    await root1.render(<PopoverHarness defaultOpen disabled={false} />)
    expect(latestState!.open).toBe(false)
    expect(
      document.body.querySelector('[data-faceted-filter-part="content"]'),
    ).toBeNull()
    await root1.unmount()

    // 2. Uncontrolled open popover closes when disabled becomes true, resets query, and does not reopen on re-enable.
    const root2 = createTestRoot()
    await root2.render(<PopoverHarness defaultOpen disabled={false} />)
    expect(latestState!.open).toBe(true)
    expect(
      document.body.querySelector('[data-faceted-filter-part="content"]'),
    ).not.toBeNull()

    await act(async () => {
      latestActions!.setInputValue("al")
    })
    expect(latestState!.inputValue).toBe("al")

    await root2.render(<PopoverHarness defaultOpen disabled />)
    expect(latestState!.open).toBe(false)
    expect(
      document.body.querySelector('[data-faceted-filter-part="content"]'),
    ).toBeNull()
    expect(latestState!.inputValue).toBe("")

    await root2.render(<PopoverHarness defaultOpen disabled={false} />)
    expect(latestState!.open).toBe(false)
    expect(
      document.body.querySelector('[data-faceted-filter-part="content"]'),
    ).toBeNull()
    await root2.unmount()

    // 3. Controlled open=true + disabled=true stays closed while disabled, opens when re-enabled, and closes again when disabled without spurious onOpenChange.
    onOpenChange.mockClear()
    const root3 = createTestRoot()
    await root3.render(<PopoverHarness open disabled customTrigger />)
    expect(latestState!.open).toBe(false)
    expect(
      document.body.querySelector('[data-faceted-filter-part="content"]'),
    ).toBeNull()

    // Trigger click while disabled must not open or invoke onOpenChange.
    const rawTrigger = root3.container.querySelector<HTMLButtonElement>(
      '[data-testid="raw-trigger"]',
    )
    assert(rawTrigger)
    await act(async () => {
      rawTrigger.click()
    })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(latestState!.open).toBe(false)

    await root3.render(<PopoverHarness open disabled={false} customTrigger />)
    expect(latestState!.open).toBe(true)
    expect(
      document.body.querySelector('[data-faceted-filter-part="content"]'),
    ).not.toBeNull()

    await root3.render(<PopoverHarness open disabled customTrigger />)
    expect(latestState!.open).toBe(false)
    expect(
      document.body.querySelector('[data-faceted-filter-part="content"]'),
    ).toBeNull()
    expect(onOpenChange).not.toHaveBeenCalled()
    await root3.unmount()
  })

  it("allows swapping selection and SelectAll deselection in multiple mode with minSelection=1 and maxSelection=1", async () => {
    const onValueChange = vi.fn()

    function ExactOneHarness({
      inputValue = "",
    }: {
      readonly inputValue?: string
    }) {
      return (
        <FacetedFilterInline
          title="Status"
          items={ITEMS}
          selectionMode="multiple"
          minSelection={1}
          maxSelection={1}
          defaultValue={["a"]}
          onValueChange={onValueChange}
          inputValue={inputValue}
          onInputValueChange={() => {}}
        >
          <FacetedFilterSelectAll />
          <FacetedFilterList>
            {(item) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      )
    }

    const root = createTestRoot()
    await root.render(<ExactOneHarness />)

    const option = (label: string) =>
      root.container.querySelector<HTMLElement>(
        `[role="option"][data-label="${label}"]`,
      )
    const selectAll = () =>
      root.container.querySelector<HTMLElement>(
        '[data-slot="faceted-filter-select-all"]',
      )

    expect(option("Alpha")?.getAttribute("data-selection-locked")).toBeNull()
    expect(option("Beta")?.getAttribute("data-selection-locked")).toBe("max")
    expect(selectAll()?.hasAttribute("data-disabled")).toBe(true)

    // Clicking selected "Alpha" enters transient [] and unlocks "Beta".
    await act(async () => {
      option("Alpha")!.click()
    })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(option("Beta")?.getAttribute("data-selection-locked")).toBeNull()

    // Clicking "Beta" commits ["b"].
    await act(async () => {
      option("Beta")!.click()
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith(["b"])

    // When filtered to only selected "Beta", SelectAll ("Deselect all") is enabled and stages transient [].
    await root.render(<ExactOneHarness inputValue="Beta" />)
    expect(selectAll()?.hasAttribute("data-checked")).toBe(true)
    expect(selectAll()?.hasAttribute("data-disabled")).toBe(false)
    await act(async () => {
      selectAll()!.click()
    })
    expect(selectAll()?.hasAttribute("data-unchecked")).toBe(true)
    expect(onValueChange).toHaveBeenCalledTimes(1)
  })
})

describe("FacetedFilter keyboard isolation, virtual sync & pagination hardening (Slice 4B)", () => {
  it("handles Home/End on searchless virtualized list and calls preventBaseUIHandler on virtual keydown for list and input (neon:F5, astra:F7)", async () => {
    const scrollToIndex = vi.fn()
    const keyDown =
      vi.fn<
        (event: {
          readonly key?: string
          readonly baseUIHandlerPrevented?: boolean
        }) => void
      >()

    function VirtualHarness({
      withInput,
      mountIndexZero = false,
    }: {
      readonly withInput: boolean
      readonly mountIndexZero?: boolean
    }) {
      return (
        <FacetedFilterInline title="Status" items={ITEMS} virtualized>
          <VirtualBody withInput={withInput} mountIndexZero={mountIndexZero} />
        </FacetedFilterInline>
      )
    }

    function VirtualBody({
      withInput,
      mountIndexZero,
    }: {
      readonly withInput: boolean
      readonly mountIndexZero: boolean
    }) {
      useFacetedFilterVirtualSync({
        leafCount: 100,
        scrollToIndex,
      })
      return (
        <>
          {withInput ? <FacetedFilterInput onKeyDown={keyDown} /> : null}
          <FacetedFilterList onKeyDown={keyDown}>
            {mountIndexZero ? (
              <FacetedFilterItem value="b" index={0}>
                Beta
              </FacetedFilterItem>
            ) : null}
            <FacetedFilterItem value="a" index={50}>
              Alpha
            </FacetedFilterItem>
          </FacetedFilterList>
        </>
      )
    }

    const root = createTestRoot()
    await root.render(<VirtualHarness withInput={false} />)
    const listEl = root.container.querySelector(
      '[data-slot="faceted-filter-list"]',
    )
    assert(listEl)

    async function navigate(target: Element, key: string) {
      keyDown.mockClear()
      const event = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
      })
      await act(async () => {
        target.dispatchEvent(event)
      })
      expect(event.defaultPrevented).toBe(true)
      const matchingKeyCalls = keyDown.mock.calls.filter(
        ([received]) => received.key === key,
      )
      expect(matchingKeyCalls).toHaveLength(1)
      expect(matchingKeyCalls[0]?.[0].baseUIHandlerPrevented).toBe(true)
    }

    // Target index 0 is not mounted yet: Home scrolls to 0 without falling back to row 50
    const row50 = listEl.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="50"]',
    )
    assert(row50)
    const row50Moves = vi.fn()
    row50.addEventListener("mousemove", row50Moves)
    await navigate(listEl, "Home")
    expect(scrollToIndex).toHaveBeenCalledWith(0, "start")
    expect(row50Moves).not.toHaveBeenCalled()

    // Once row 0 mounts, Home jumps and highlights exact row 0
    await root.render(<VirtualHarness withInput={false} mountIndexZero />)
    const row0 = listEl.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="0"]',
    )
    assert(row0)
    const row0Moves = vi.fn()
    row0.addEventListener("mousemove", row0Moves)
    await navigate(listEl, "Home")
    expect(scrollToIndex).toHaveBeenLastCalledWith(0, "start")
    expect(row0Moves).toHaveBeenCalledTimes(1)
    expect(row50Moves).not.toHaveBeenCalled()

    await navigate(listEl, "End")
    expect(scrollToIndex).toHaveBeenLastCalledWith(99, "end")

    await root.render(<VirtualHarness withInput />)
    const input = root.container.querySelector("input")
    assert(input)
    await navigate(input, "PageDown")
  })

  it("re-evaluates non-virtual infinite pagination when sentinel stays continuously visible across short pages (astra:F21)", async () => {
    let observerCallback:
      | ((entries: ReadonlyArray<{ readonly isIntersecting: boolean }>) => void)
      | null = null
    class FakeIntersectionObserver {
      constructor(
        cb: (
          entries: ReadonlyArray<{ readonly isIntersecting: boolean }>,
        ) => void,
      ) {
        observerCallback = cb
      }
      observe() {}
      disconnect() {
        observerCallback = null
      }
    }
    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver)

    const onLoadMore = vi.fn()
    const page1 = createFacetItems([
      { value: "a", label: "Alpha" },
      { value: "b", label: "Beta" },
    ])
    const page2 = createFacetItems([
      { value: "a", label: "Alpha" },
      { value: "b", label: "Beta" },
      { value: "c", label: "Gamma" },
    ])

    function InfiniteHarness({
      items,
      isLoadingMore,
      hasMore,
    }: {
      readonly items: FacetItemCollection<FacetOption<string>, string>
      readonly isLoadingMore: boolean
      readonly hasMore: boolean
    }) {
      return (
        <FacetedFilterInline
          title="Status"
          items={items}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          onLoadMore={onLoadMore}
        >
          <FacetedFilterViewport>
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterLoadMore mode="infinite" />
          </FacetedFilterViewport>
        </FacetedFilterInline>
      )
    }

    const root = createTestRoot()
    await root.render(<InfiniteHarness items={page1} isLoadingMore hasMore />)
    expect(observerCallback).not.toBeNull()
    await act(async () => {
      observerCallback!([{ isIntersecting: true }])
    })
    expect(onLoadMore).not.toHaveBeenCalled()

    // Page 1 finishes with short list (sentinel never leaves viewport, so no new IO event)
    await root.render(
      <InfiniteHarness items={page1} isLoadingMore={false} hasMore />,
    )
    expect(onLoadMore).toHaveBeenCalledTimes(1)

    await root.render(
      <InfiniteHarness items={page2} isLoadingMore={false} hasMore />,
    )
    expect(onLoadMore).toHaveBeenCalledTimes(2)

    // Zero-growth re-render at count 3 must still be deduplicated (no infinite loop)
    await root.render(
      <InfiniteHarness items={page2} isLoadingMore={false} hasMore />,
    )
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it("focuses FacetedFilterInput instead of tabIndex=-1 listbox when keyboard Load More finishes with no new items or !hasMore (neon:F8)", async () => {
    const onLoadMore = vi.fn()

    function LoadMoreHarness({
      hasMore,
      isLoadingMore,
    }: {
      readonly hasMore: boolean
      readonly isLoadingMore: boolean
    }) {
      return (
        <FacetedFilterInline
          title="Status"
          items={ITEMS}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          onLoadMore={onLoadMore}
        >
          <FacetedFilterInput />
          <FacetedFilterViewport>
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterLoadMore />
          </FacetedFilterViewport>
        </FacetedFilterInline>
      )
    }

    const root = createTestRoot()
    await root.render(<LoadMoreHarness hasMore isLoadingMore={false} />)

    const inputEl = root.container.querySelector(
      '[data-faceted-filter-part="input"]',
    )
    const listEl = root.container.querySelector(
      '[data-slot="faceted-filter-list"]',
    )
    const loadMoreBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-load-more-button"]',
    )
    expect(inputEl).not.toBeNull()
    expect(listEl).not.toBeNull()
    expect(loadMoreBtn).not.toBeNull()

    // Keyboard activation produces a click with detail zero.
    expect(loadMoreBtn!.disabled).toBe(false)
    await act(async () => {
      loadMoreBtn!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      )
      loadMoreBtn!.click()
    })
    expect(onLoadMore).toHaveBeenCalledTimes(1)

    await root.render(<LoadMoreHarness hasMore isLoadingMore />)
    await root.render(<LoadMoreHarness hasMore={false} isLoadingMore={false} />)

    expect(document.activeElement).toBe(inputEl)
    expect(document.activeElement).not.toBe(listEl)
  })

  it("does not steal focus when keyboard-activated Load More resolves, errors, or completes after focus moved outside the filter", async () => {
    const page1 = createFacetItems([{ value: "a", label: "Alpha" }])
    const page2 = createFacetItems([
      { value: "a", label: "Alpha" },
      { value: "b", label: "Beta" },
    ])

    const outsideBtn = document.createElement("button")
    outsideBtn.type = "button"
    outsideBtn.textContent = "Outside control"
    document.body.append(outsideBtn)

    function LoadMoreFocusHarness({
      items,
      hasMore,
      isLoadingMore,
      loadMoreError = null,
    }: {
      readonly items: FacetItemCollection<FacetOption<string>, string>
      readonly hasMore: boolean
      readonly isLoadingMore: boolean
      readonly loadMoreError?: unknown
    }) {
      return (
        <FacetedFilterInline
          title="Items"
          items={items}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          loadMoreError={loadMoreError}
          onLoadMore={() => {}}
          onRetryLoadMore={() => {}}
        >
          <FacetedFilterInput />
          <FacetedFilterViewport>
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterLoadMore />
          </FacetedFilterViewport>
        </FacetedFilterInline>
      )
    }

    const triggerKeyboardLoadMore = async (button: HTMLButtonElement) => {
      await act(async () => {
        button.focus()
        button.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        )
        button.dispatchEvent(
          new MouseEvent("click", { bubbles: true, detail: 0 }),
        )
      })
    }

    const root = createTestRoot()
    try {
      // 1. Error outcome after focus moved outside -> keeps focus on outsideBtn.
      await root.render(
        <LoadMoreFocusHarness items={page1} hasMore isLoadingMore={false} />,
      )
      const loadBtn1 = root.container.querySelector<HTMLButtonElement>(
        '[data-slot="faceted-filter-load-more-button"]',
      )
      assert(loadBtn1)
      await triggerKeyboardLoadMore(loadBtn1)
      await root.render(
        <LoadMoreFocusHarness items={page1} hasMore isLoadingMore />,
      )
      outsideBtn.focus()
      expect(document.activeElement).toBe(outsideBtn)

      await root.render(
        <LoadMoreFocusHarness
          items={page1}
          hasMore
          isLoadingMore={false}
          loadMoreError={new Error("Network error")}
        />,
      )
      expect(document.activeElement).toBe(outsideBtn)

      // 2. Positive control: keyboard Retry while focus stays inside / drops to body still focuses Retry on error.
      const retryBtn = root.container.querySelector<HTMLButtonElement>(
        '[data-slot="faceted-filter-load-more-retry"]',
      )
      assert(retryBtn)
      await triggerKeyboardLoadMore(retryBtn)
      await root.render(
        <LoadMoreFocusHarness
          items={page1}
          hasMore
          isLoadingMore
          loadMoreError={null}
        />,
      )
      await root.render(
        <LoadMoreFocusHarness
          items={page1}
          hasMore
          isLoadingMore={false}
          loadMoreError={new Error("Second error")}
        />,
      )
      expect(document.activeElement).toBe(
        root.container.querySelector(
          '[data-slot="faceted-filter-load-more-retry"]',
        ),
      )

      // 3. New-items outcome after focus moved outside -> keeps focus on outsideBtn.
      await root.render(
        <LoadMoreFocusHarness
          items={page1}
          hasMore
          isLoadingMore={false}
          loadMoreError={null}
        />,
      )
      const loadBtn2 = root.container.querySelector<HTMLButtonElement>(
        '[data-slot="faceted-filter-load-more-button"]',
      )
      assert(loadBtn2)
      await triggerKeyboardLoadMore(loadBtn2)
      await root.render(
        <LoadMoreFocusHarness items={page1} hasMore isLoadingMore />,
      )
      outsideBtn.focus()
      expect(document.activeElement).toBe(outsideBtn)

      await root.render(
        <LoadMoreFocusHarness items={page2} hasMore isLoadingMore={false} />,
      )
      expect(document.activeElement).toBe(outsideBtn)

      // 4. Exhausted (!hasMore) outcome after focus moved outside -> keeps focus on outsideBtn.
      const loadBtn3 = root.container.querySelector<HTMLButtonElement>(
        '[data-slot="faceted-filter-load-more-button"]',
      )
      assert(loadBtn3)
      await triggerKeyboardLoadMore(loadBtn3)
      await root.render(
        <LoadMoreFocusHarness items={page2} hasMore isLoadingMore />,
      )
      outsideBtn.focus()
      expect(document.activeElement).toBe(outsideBtn)

      await root.render(
        <LoadMoreFocusHarness
          items={page2}
          hasMore={false}
          isLoadingMore={false}
        />,
      )
      expect(document.activeElement).toBe(outsideBtn)
    } finally {
      outsideBtn.remove()
    }
  })

  it("clamps fractional threshold in (0, 1) to 1 for virtual infinite scroll and keyboard preload while preserving default fallback for invalid thresholds", async () => {
    const tenItems = createFacetItems(
      Array.from({ length: 10 }, (_, idx) => ({
        value: `item-${idx}`,
        label: `Item ${idx}`,
      })),
    )

    function VirtualThresholdBody({
      lastRenderedLeafIndex,
      threshold,
      loadOnKeyboardNearEnd = false,
      onCaptureList,
    }: {
      readonly lastRenderedLeafIndex: number
      readonly threshold: number
      readonly loadOnKeyboardNearEnd?: boolean
      readonly onCaptureList?: (el: HTMLDivElement | null) => void
    }) {
      useFacetedFilterVirtualSync({
        leafCount: 10,
        lastRenderedLeafIndex,
        scrollToIndex: () => {},
      })
      return (
        <FacetedFilterViewport>
          <FacetedFilterList ref={onCaptureList}>
            {tenItems.items.map((item, idx) => (
              <FacetedFilterItem
                key={item.value}
                value={item.value}
                index={idx}
              >
                {item.label}
              </FacetedFilterItem>
            ))}
          </FacetedFilterList>
          <FacetedFilterLoadMore
            mode="infinite"
            threshold={threshold}
            loadOnKeyboardNearEnd={loadOnKeyboardNearEnd}
          />
        </FacetedFilterViewport>
      )
    }

    function VirtualThresholdHarness({
      lastRenderedLeafIndex,
      threshold,
      loadOnKeyboardNearEnd = false,
      onLoadMore,
      onCaptureList,
    }: {
      readonly lastRenderedLeafIndex: number
      readonly threshold: number
      readonly loadOnKeyboardNearEnd?: boolean
      readonly onLoadMore: () => void
      readonly onCaptureList?: (el: HTMLDivElement | null) => void
    }) {
      return (
        <FacetedFilterInline
          title="Paginated"
          items={tenItems}
          virtualized
          hasMore
          onLoadMore={onLoadMore}
        >
          <VirtualThresholdBody
            lastRenderedLeafIndex={lastRenderedLeafIndex}
            threshold={threshold}
            loadOnKeyboardNearEnd={loadOnKeyboardNearEnd}
            onCaptureList={onCaptureList}
          />
        </FacetedFilterInline>
      )
    }

    // 1. Virtual scroll window: threshold=0.5 clamps to 1 -> index 8 does not trigger, index 9 triggers once.
    const onLoadMoreFrac = vi.fn()
    const fracRoot = createTestRoot()
    await fracRoot.render(
      <VirtualThresholdHarness
        lastRenderedLeafIndex={8}
        threshold={0.5}
        onLoadMore={onLoadMoreFrac}
      />,
    )
    expect(onLoadMoreFrac).not.toHaveBeenCalled()

    await fracRoot.render(
      <VirtualThresholdHarness
        lastRenderedLeafIndex={9}
        threshold={0.5}
        onLoadMore={onLoadMoreFrac}
      />,
    )
    expect(onLoadMoreFrac).toHaveBeenCalledTimes(1)
    await fracRoot.unmount()

    // 2. Keyboard preload: threshold=0.5 clamps to 1 -> highlighting index 9 via keyboard triggers loadMore.
    const onLoadMoreKb = vi.fn()
    let listEl: HTMLDivElement | null = null
    const kbRoot = createTestRoot()
    await kbRoot.render(
      <VirtualThresholdHarness
        lastRenderedLeafIndex={3}
        threshold={0.5}
        loadOnKeyboardNearEnd
        onLoadMore={onLoadMoreKb}
        onCaptureList={(el) => {
          listEl = el
        }}
      />,
    )
    assert(listEl)
    await act(async () => {
      ;(listEl as HTMLDivElement).dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "End",
          bubbles: true,
          cancelable: true,
        }),
      )
    })
    expect(onLoadMoreKb).toHaveBeenCalledTimes(1)
    await kbRoot.unmount()

    // 3. Invalid thresholds (0, NaN, Infinity) fall back to DEFAULT_LOAD_MORE_THRESHOLD (5 -> index 5 triggers).
    for (const invalidThreshold of [0, Number.NaN, Number.POSITIVE_INFINITY]) {
      const onLoadMoreInvalid = vi.fn()
      const invalidRoot = createTestRoot()
      await invalidRoot.render(
        <VirtualThresholdHarness
          lastRenderedLeafIndex={5}
          threshold={invalidThreshold}
          onLoadMore={onLoadMoreInvalid}
        />,
      )
      expect(onLoadMoreInvalid).toHaveBeenCalledTimes(1)
      await invalidRoot.unmount()
    }
  })
})
