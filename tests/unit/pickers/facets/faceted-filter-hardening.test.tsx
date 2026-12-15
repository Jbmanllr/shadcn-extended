// @vitest-environment jsdom
import { act, useState, type ReactNode } from "react"
import { afterEach, assert, describe, expect, it, vi } from "vitest"

import {
  FacetedFilter,
  FacetedFilterDescription,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterTrigger,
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
  type FacetedFilterCoreProps,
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
  vi.unstubAllGlobals()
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

  it("routes searchless typeahead across both DOM options and attached virtual adapters", () => {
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

      expect(navigator.handleSearchlessTypeahead("be", startsWith)).toBe(true)
      expect(beta.moves).toEqual(["mousemove"])
      expect(beta.scrollIntoView).toHaveBeenCalledTimes(1)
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
        getEstimateItemHeight: () => 32,
        scrollToIndex,
      })
      expect(navigator.handleSearchlessTypeahead("ga", startsWith)).toBe(true)
      expect(scrollToIndex).toHaveBeenCalledWith(1, "auto")
      detach()
    } finally {
      host.remove()
    }
  })
})
