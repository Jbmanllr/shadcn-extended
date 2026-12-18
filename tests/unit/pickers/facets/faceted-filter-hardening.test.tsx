// @vitest-environment jsdom
import {
  Profiler,
  StrictMode,
  act,
  memo,
  useLayoutEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import { renderToString } from "react-dom/server"
import { afterEach, assert, describe, expect, it, vi } from "vitest"

import {
  FacetedFilter,
  FacetedFilterClear,
  FacetedFilterContent,
  FacetedFilterDescription,
  FacetedFilterHeader,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterReset,
  FacetedFilterSelectAll,
  FacetedFilterTitle,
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
  useFacetedFilterHasInput,
  useFacetedFilterState,
  type FacetedFilterCoreProps,
  type FacetedFilterInternalActions,
} from "@/components/ui/shadcn-extended/faceted-filter-core"
import { createFacetedFilterNavigator } from "@/components/ui/shadcn-extended/faceted-filter-navigator"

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
})

describe("createFacetedFilterNavigator indexed/virtualized sync guard (astra:F13, astra:F7)", () => {
  function mountOption(
    list: HTMLDivElement,
    {
      index,
      label,
      highlighted = false,
    }: {
      readonly index?: number
      readonly label?: string
      readonly highlighted?: boolean
    } = {},
  ) {
    const option = document.createElement("div")
    option.setAttribute("role", "option")
    if (index !== undefined) {
      option.setAttribute("data-faceted-filter-index", String(index))
    }
    if (label !== undefined) {
      option.setAttribute("data-label", label)
      option.textContent = label
    }
    if (highlighted) {
      option.setAttribute("data-highlighted", "")
    }
    const moves: string[] = []
    option.addEventListener("mousemove", () => {
      moves.push("mousemove")
      option.setAttribute("data-highlighted", "")
    })
    const scrollIntoView = vi.fn()
    option.scrollIntoView = scrollIntoView
    list.append(option)
    return { option, moves, scrollIntoView }
  }

  it("never falls back to positional option 0 when virtualized or indexed options are mounted and target row has not mounted yet", () => {
    const rafCallbacks: FrameRequestCallback[] = []
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })
    vi.stubGlobal("cancelAnimationFrame", vi.fn())

    const host = document.createElement("div")
    const list = document.createElement("div")
    host.append(list)
    document.body.append(host)

    try {
      const navigator = createFacetedFilterNavigator({
        hasRegisteredInput: () => false,
      })
      navigator.attachList(list)

      const opt100 = mountOption(list, { index: 100, highlighted: true })
      mountOption(list, { index: 101 })

      // Case 1: virtual adapter attached, target index 0 not mounted yet
      const scrollToIndex = vi.fn()
      const detachVirtual = navigator.attachVirtualAdapter({
        getLeafItems: () => [],
        getLeafCount: () => 200,
        getInputValue: () => "",
        getPageSize: () => undefined,
        getEstimateItemHeight: () => 32,
        scrollToIndex,
      })
      navigator.jumpToLeafIndex(0)
      expect(scrollToIndex).toHaveBeenCalledWith(0, "auto")
      expect(opt100.moves).toEqual([])
      expect(opt100.scrollIntoView).not.toHaveBeenCalled()

      // Case 2: even without virtual adapter, indexed options disable positional fallback
      detachVirtual()
      navigator.jumpToLeafIndex(0)
      expect(opt100.moves).toEqual([])
      expect(opt100.scrollIntoView).not.toHaveBeenCalled()

      // Case 3: once target row 0 mounts, jumpToLeafIndex highlights row 0 cleanly
      const opt0 = mountOption(list, { index: 0 })
      navigator.jumpToLeafIndex(0)
      expect(opt0.moves).toEqual(["mousemove"])
      expect(opt100.moves).toEqual([])

      // Case 4: non-indexed non-virtualized custom list retains positional fallback
      list.replaceChildren()
      const plainOpt0 = mountOption(list, { label: "Alpha" })
      const plainOpt1 = mountOption(list, { label: "Beta" })
      navigator.jumpToLeafIndex(1)
      expect(plainOpt1.moves).toEqual(["mousemove"])
      expect(plainOpt1.scrollIntoView).toHaveBeenCalledTimes(1)
      navigator.jumpToLeafIndex(0)
      expect(plainOpt0.moves).toEqual(["mousemove"])
      expect(plainOpt0.scrollIntoView).toHaveBeenCalledTimes(1)
      navigator.cancelPendingJump()
    } finally {
      host.remove()
    }
  })

  it("enforces exactIndex matching and activeIndex agreement across rAF retries until Base UI emits matching highlight (astra:F7)", () => {
    const rafCallbacks: FrameRequestCallback[] = []
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })
    vi.stubGlobal("cancelAnimationFrame", vi.fn())

    const host = document.createElement("div")
    const list = document.createElement("div")
    host.append(list)
    document.body.append(host)

    try {
      const navigator = createFacetedFilterNavigator({
        hasRegisteredInput: () => false,
      })
      navigator.attachList(list)

      // Even without a virtual adapter and with non-indexed DOM options,
      // exactIndex: true must reject positional fallback.
      const plainOpt0 = mountOption(list, { highlighted: true })
      navigator.jumpToLeafIndex(0, { exactIndex: true })
      expect(plainOpt0.moves).toEqual([])
      expect(rafCallbacks.length).toBe(1)

      // When activeIndex is currently 100 and row 0 mounts with stale data-highlighted
      // (before Base UI emits highlight for index 0), exactIndex must keep retrying
      // until emitHighlight updates activeIndex to 0.
      list.replaceChildren()
      rafCallbacks.length = 0
      navigator.emitHighlight("item-100", { reason: "keyboard", index: 100 })
      const opt0 = mountOption(list, { index: 0, highlighted: true })
      navigator.jumpToLeafIndex(0, { exactIndex: true })
      expect(opt0.moves).toEqual(["mousemove"])
      expect(rafCallbacks.length).toBe(1)

      navigator.emitHighlight("item-0", { reason: "keyboard", index: 0 })
      rafCallbacks.shift()!(16)
      expect(opt0.moves).toEqual(["mousemove", "mousemove"])
      expect(rafCallbacks.length).toBe(0)
    } finally {
      host.remove()
    }
  })

  it("routes navigator-owned searchless typeahead across both DOM options and attached virtual adapters", () => {
    const host = document.createElement("div")
    const list = document.createElement("div")
    host.append(list)
    document.body.append(host)

    try {
      const navigator = createFacetedFilterNavigator({
        hasRegisteredInput: () => false,
      })
      navigator.attachList(list)

      const alpha = mountOption(list, { label: "Alpha", highlighted: true })
      const beta = mountOption(list, { label: "Beta" })
      const startsWith = (label: string, query: string) =>
        label.toLowerCase().startsWith(query.toLowerCase())

      expect(navigator.isTypeaheadActive()).toBe(false)
      expect(navigator.handleTypeaheadKey("b", startsWith)).toBe(true)
      expect(navigator.isTypeaheadActive()).toBe(true)
      expect(navigator.handleTypeaheadKey("e", startsWith)).toBe(true)
      expect(beta.moves).toEqual(["mousemove", "mousemove"])
      expect(beta.scrollIntoView).toHaveBeenCalledTimes(2)
      expect(alpha.moves).toEqual([])

      const scrollToIndex = vi.fn()
      const detach = navigator.attachVirtualAdapter({
        getLeafItems: () => [
          { value: "a", label: "Alpha" },
          { value: "g", label: "Gamma" },
        ],
        getLeafCount: () => 2,
        getInputValue: () => "",
        getPageSize: () => undefined,
        getEstimateItemHeight: () => undefined,
        scrollToIndex,
      })
      expect(navigator.isTypeaheadActive()).toBe(false)
      expect(navigator.handleTypeaheadKey("g", startsWith)).toBe(true)
      expect(navigator.handleTypeaheadKey("a", startsWith)).toBe(true)
      expect(scrollToIndex).toHaveBeenCalledWith(1, "auto")
      detach()
      expect(navigator.isTypeaheadActive()).toBe(false)
      navigator.dispose()
    } finally {
      host.remove()
    }
  })

  it("resets navigator typeahead buffer after 500ms, routes Space during active typeahead vs empty-buffer toggle, and clears timers on attachList(null) and dispose()", async () => {
    vi.useFakeTimers()
    const cancelRaf = vi.fn()
    vi.stubGlobal("requestAnimationFrame", () => 42)
    vi.stubGlobal("cancelAnimationFrame", cancelRaf)

    const host = document.createElement("div")
    const list = document.createElement("div")
    host.append(list)
    document.body.append(host)

    try {
      const navigator = createFacetedFilterNavigator({
        hasRegisteredInput: () => false,
      })
      navigator.attachList(list)

      mountOption(list, { label: "Alpha", highlighted: true })
      const beta = mountOption(list, { label: "Beta" })
      const bravo = mountOption(list, { label: "Bravo" })
      const startsWith = (label: string, query: string) =>
        label.toLowerCase().startsWith(query.toLowerCase())

      // Space with empty buffer is rejected so the list can toggle the highlighted option.
      expect(navigator.handleTypeaheadKey(" ", startsWith)).toBe(false)
      expect(navigator.isTypeaheadActive()).toBe(false)
      expect(vi.getTimerCount()).toBe(0)

      // Typing "b" starts the 500ms window and matches Beta.
      expect(navigator.handleTypeaheadKey("b", startsWith)).toBe(true)
      expect(beta.moves).toHaveLength(1)
      expect(navigator.isTypeaheadActive()).toBe(true)
      expect(vi.getTimerCount()).toBe(1)

      // 499ms later the buffer is still active; typing "r" extends buffer to "br" -> Bravo and restarts the 500ms window.
      vi.advanceTimersByTime(499)
      expect(navigator.isTypeaheadActive()).toBe(true)
      expect(navigator.handleTypeaheadKey("r", startsWith)).toBe(true)
      expect(bravo.moves).toHaveLength(1)

      // 500ms of inactivity resets the buffer cleanly.
      vi.advanceTimersByTime(500)
      expect(navigator.isTypeaheadActive()).toBe(false)
      expect(vi.getTimerCount()).toBe(0)

      // attachList(null) clears both active typeahead timer/buffer and pending jump rAF.
      expect(navigator.handleTypeaheadKey("b", startsWith)).toBe(true)
      navigator.jumpToLeafIndex(99, { exactIndex: true })
      expect(navigator.isTypeaheadActive()).toBe(true)
      expect(vi.getTimerCount()).toBe(1)
      navigator.attachList(null)
      expect(navigator.isTypeaheadActive()).toBe(false)
      expect(vi.getTimerCount()).toBe(0)
      expect(cancelRaf).toHaveBeenCalledWith(42)

      // dispose() clears both active typeahead timer/buffer and pending jump rAF.
      cancelRaf.mockClear()
      navigator.attachList(list)
      expect(navigator.handleTypeaheadKey("b", startsWith)).toBe(true)
      navigator.jumpToLeafIndex(99, { exactIndex: true })
      expect(vi.getTimerCount()).toBe(1)
      navigator.dispose()
      expect(navigator.isTypeaheadActive()).toBe(false)
      expect(vi.getTimerCount()).toBe(0)
      expect(cancelRaf).toHaveBeenCalledWith(42)
    } finally {
      host.remove()
    }

    // Mounted searchless FacetedFilterInline: Space during active typeahead extends the query
    // without toggling selection, whereas Space after the 500ms reset toggles the highlighted option.
    const onValueChange = vi.fn()
    const spaceItems = createFacetItems([
      { value: "info", label: "Info" },
      { value: "in-progress", label: "In Progress" },
    ])
    const root = createTestRoot()
    await root.render(
      <FacetedFilterInline
        title="Status"
        items={spaceItems}
        defaultValue={[]}
        onValueChange={onValueChange}
      >
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )

    const listEl = root.container.querySelector<HTMLDivElement>(
      '[data-slot="faceted-filter-list"]',
    )
    assert(listEl)

    const dispatchListKey = async (key: string) => {
      const event = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
      })
      await act(async () => {
        listEl.dispatchEvent(event)
      })
      return event
    }

    await dispatchListKey("i")
    await dispatchListKey("n")
    const spaceDuringTypeahead = await dispatchListKey(" ")
    expect(spaceDuringTypeahead.defaultPrevented).toBe(true)
    expect(onValueChange).not.toHaveBeenCalled()
    await dispatchListKey("p")

    const inProgressOption = listEl.querySelector<HTMLElement>(
      '[role="option"][data-label="In Progress"]',
    )
    expect(inProgressOption?.hasAttribute("data-highlighted")).toBe(true)

    await act(async () => {
      vi.advanceTimersByTime(500)
    })

    const spaceAfterReset = await dispatchListKey(" ")
    expect(spaceAfterReset.defaultPrevented).toBe(true)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith(["in-progress"])
  })

  it("preserves aria-labelledby across same-ID two-owner FacetedFilterTitle handovers, falls back cleanly on full unmount, and SSR-renders without title/input crashes", async () => {
    const ssrHtml = renderToString(
      <FacetedFilterInline title="Status" items={ITEMS}>
        <FacetedFilterHeader>
          <FacetedFilterTitle id="ssr-title">Filter status</FacetedFilterTitle>
        </FacetedFilterHeader>
        <FacetedFilterInput />
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(ssrHtml).toContain('id="ssr-title"')
    expect(ssrHtml).toContain('data-slot="faceted-filter-inline"')
    expect(ssrHtml).toContain('data-slot="faceted-filter-list"')

    function TitleHandoverHarness({
      showA,
      showB,
      showSecondary,
    }: {
      readonly showA: boolean
      readonly showB: boolean
      readonly showSecondary: boolean
    }) {
      return (
        <FacetedFilterInline title="Fallback Status" items={ITEMS}>
          <FacetedFilterHeader>
            {showA ? (
              <FacetedFilterTitle key="owner-a" id="shared-facet-title">
                Primary Title A
              </FacetedFilterTitle>
            ) : null}
            {showB ? (
              <FacetedFilterTitle key="owner-b" id="shared-facet-title">
                Primary Title B
              </FacetedFilterTitle>
            ) : null}
            {showSecondary ? (
              <FacetedFilterTitle key="owner-c" id="secondary-facet-title">
                Secondary Title
              </FacetedFilterTitle>
            ) : null}
          </FacetedFilterHeader>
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
      <TitleHandoverHarness showA={true} showB={false} showSecondary={false} />,
    )
    const region = root.container.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-inline"]',
    )
    assert(region)
    expect(region.getAttribute("aria-labelledby")).toBe("shared-facet-title")
    expect(region.getAttribute("aria-label")).toBeNull()

    // Owner B mounts with same ID alongside Owner A -> aria-labelledby stays wired.
    await root.render(
      <TitleHandoverHarness showA={true} showB={true} showSecondary={false} />,
    )
    expect(region.getAttribute("aria-labelledby")).toBe("shared-facet-title")

    // Owner A unmounts while Owner B remains -> ownership-scoped cleanup preserves aria-labelledby.
    await root.render(
      <TitleHandoverHarness showA={false} showB={true} showSecondary={false} />,
    )
    expect(region.getAttribute("aria-labelledby")).toBe("shared-facet-title")
    expect(region.getAttribute("aria-label")).toBeNull()

    // Secondary title mounts while Owner B stays primary, then takes over when Owner B unmounts.
    await root.render(
      <TitleHandoverHarness showA={false} showB={true} showSecondary={true} />,
    )
    expect(region.getAttribute("aria-labelledby")).toBe("shared-facet-title")

    await root.render(
      <TitleHandoverHarness showA={false} showB={false} showSecondary={true} />,
    )
    expect(region.getAttribute("aria-labelledby")).toBe("secondary-facet-title")

    // Full unmount clears aria-labelledby and restores fallback aria-label.
    await root.render(
      <TitleHandoverHarness
        showA={false}
        showB={false}
        showSecondary={false}
      />,
    )
    expect(region.getAttribute("aria-labelledby")).toBeNull()
    expect(region.getAttribute("aria-label")).toBe("Fallback Status")
  })

  it("avoids root mount cascades on title/input mount and suppresses spurious list tabIndex re-renders across 1 <-> 2 input handovers", async () => {
    let siblingRenders = 0
    let listPresenceRenders = 0

    const MemoStateSibling = memo(function MemoStateSibling() {
      useFacetedFilterState()
      useFacetedFilterActions()
      return (
        <Profiler
          id="faceted-state-sibling"
          onRender={() => {
            siblingRenders += 1
          }}
        >
          <span />
        </Profiler>
      )
    })

    const MemoListPresenceObserver = memo(function MemoListPresenceObserver() {
      const hasInput = useFacetedFilterHasInput()
      return (
        <Profiler
          id="faceted-list-presence"
          onRender={() => {
            listPresenceRenders += 1
          }}
        >
          <output data-testid="list-tab-index">{hasInput ? -1 : 0}</output>
        </Profiler>
      )
    })

    function SlotIsolationHarness({
      showTitle,
      showInputA,
      showInputB,
    }: {
      readonly showTitle: boolean
      readonly showInputA: boolean
      readonly showInputB: boolean
    }) {
      return (
        <FacetedFilterInline title="Status" items={ITEMS}>
          <MemoStateSibling />
          <MemoListPresenceObserver />
          {showTitle ? (
            <FacetedFilterHeader>
              <FacetedFilterTitle id="isolated-title">
                Status Heading
              </FacetedFilterTitle>
            </FacetedFilterHeader>
          ) : null}
          {showInputA ? (
            <FacetedFilterInput key="input-a" aria-label="Search A" />
          ) : null}
          {showInputB ? (
            <FacetedFilterInput key="input-b" aria-label="Search B" />
          ) : null}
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
      <SlotIsolationHarness
        showTitle={true}
        showInputA={true}
        showInputB={false}
      />,
    )

    const listEl = root.container.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-list"]',
    )
    assert(listEl)
    expect(listEl.getAttribute("tabindex")).toBe("-1")
    // Title and input registration must never cascade a root state-context re-render on mount.
    expect(siblingRenders).toBe(1)

    const presenceRendersAtOne = listPresenceRenders
    // 1 -> 2 inputs: list stays tabIndex=-1 with ZERO spurious input-presence notifications.
    await root.render(
      <SlotIsolationHarness
        showTitle={true}
        showInputA={true}
        showInputB={true}
      />,
    )
    expect(listEl.getAttribute("tabindex")).toBe("-1")
    expect(listPresenceRenders).toBe(presenceRendersAtOne)
    expect(siblingRenders).toBe(1)

    // Handover 2 -> 1 (Input A unmounts while Input B stays): ZERO spurious input-presence notifications.
    await root.render(
      <SlotIsolationHarness
        showTitle={true}
        showInputA={false}
        showInputB={true}
      />,
    )
    expect(listEl.getAttribute("tabindex")).toBe("-1")
    expect(listPresenceRenders).toBe(presenceRendersAtOne)
    expect(siblingRenders).toBe(1)

    // Dropping last input (1 -> 0) flips list tabIndex back to 0 in a single leaf update,
    // and unmounting title leaves the sibling state observer untouched.
    await root.render(
      <SlotIsolationHarness
        showTitle={false}
        showInputA={false}
        showInputB={false}
      />,
    )
    expect(listEl.getAttribute("tabindex")).toBe("0")
    expect(listPresenceRenders).toBe(presenceRendersAtOne + 1)
    expect(siblingRenders).toBe(1)
  })

  it("wires FacetedFilterDescription aria-describedby onto FacetedFilterInline role=region, keeps SelectAll accent contrast, and isolates resetValue from FacetedFilterStateContext", async () => {
    let stateRenders = 0
    const StateObserver = memo(function StateObserver() {
      useFacetedFilterState()
      stateRenders += 1
      return null
    })

    function Harness({
      showDescription = true,
      customRender = false,
      ariaDescribedBy,
      resetValue,
    }: {
      readonly showDescription?: boolean
      readonly customRender?: boolean
      readonly ariaDescribedBy?: string
      readonly resetValue?: readonly string[]
    }) {
      return (
        <FacetedFilterInline
          items={ITEMS}
          resetValue={resetValue}
          aria-describedby={ariaDescribedBy}
        >
          <StateObserver />
          <FacetedFilterHeader>
            <FacetedFilterTitle id="inline-status-title">
              Status
            </FacetedFilterTitle>
            {showDescription && (
              <FacetedFilterDescription
                render={
                  customRender
                    ? (props) => <p {...props} id="custom-inline-desc" />
                    : undefined
                }
              >
                Filter issues by status
              </FacetedFilterDescription>
            )}
          </FacetedFilterHeader>
          <FacetedFilterSelectAll />
        </FacetedFilterInline>
      )
    }

    const root = createTestRoot()
    await root.render(<Harness resetValue={["a"]} />)
    const region = root.container.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-inline"]',
    )!
    const desc = root.container.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-description"]',
    )!
    expect(region.getAttribute("role")).toBe("region")
    expect(region.getAttribute("aria-labelledby")).toBe("inline-status-title")
    expect(desc.id).not.toBe("")
    expect(region.getAttribute("aria-describedby")).toBe(desc.id)
    expect(
      root.container.querySelector<HTMLElement>(
        '[data-slot="faceted-filter-select-all-label"]',
      )?.className,
    ).toContain("has-focus-visible:text-accent-foreground")

    // Changing resetValue does not invalidate FacetedFilterStateContext subscribers.
    const rendersBeforeResetChange = stateRenders
    await root.render(<Harness resetValue={["b"]} />)
    expect(stateRenders).toBe(rendersBeforeResetChange)

    // Function-form render with custom DOM id syncs aria-describedby.
    await root.render(<Harness resetValue={["b"]} customRender />)
    expect(region.getAttribute("aria-describedby")).toBe("custom-inline-desc")

    // Explicit aria-describedby override takes precedence, and unmounting description clears it.
    await root.render(
      <Harness resetValue={["b"]} ariaDescribedBy="external-desc" />,
    )
    expect(region.getAttribute("aria-describedby")).toBe("external-desc")
    await root.render(<Harness resetValue={["b"]} showDescription={false} />)
    expect(region.hasAttribute("aria-describedby")).toBe(false)
  })
})
