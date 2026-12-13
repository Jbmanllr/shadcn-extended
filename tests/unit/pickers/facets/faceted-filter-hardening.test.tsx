// @vitest-environment jsdom
import { act, useState, type ReactNode } from "react"
import { afterEach, onTestFinished, describe, expect, it, vi } from "vitest"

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
  useFacetedFilterBridge,
  type FacetedFilterCoreProps,
} from "@/components/ui/shadcn-extended/faceted-filter-core"
import type { FacetedFilterInternalBridge } from "@/lib/faceted-filter-helpers"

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

    // Parent externally replaces controlled value with ["c", "d"] while inline stays open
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

    // Two synchronous toggles in the same event tick must compose to ["a", "b"]
    await act(async () => {
      latestCtx!.actions.toggle("a")
      latestCtx!.actions.toggle("b")
    })
    expect(latestCtx!.state.values).toEqual(["a", "b"])
    expect(onValueChange).toHaveBeenLastCalledWith(["a", "b"])

    // Exact-count (2/2) synchronous transient replace in one tick: toggle("b") -> ["a"], toggle("c") -> commits ["a", "c"]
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
  it("isolates portaled and editable descendant Enter events on FacetedFilterList via preventBaseUIHandler without preventDefault (astra:F8)", async () => {
    let capturedListOnKeyDown:
      ((event: Record<string, unknown>) => void) | null = null

    const root = createTestRoot()
    await root.render(
      <FacetedFilterInline title="Status" items={ITEMS}>
        <FacetedFilterList
          render={(props) => {
            capturedListOnKeyDown = props.onKeyDown as unknown as (
              event: Record<string, unknown>,
            ) => void
            return <div {...props} />
          }}
        >
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )

    const listEl = root.container.querySelector(
      '[data-slot="faceted-filter-list"]',
    )
    expect(listEl).not.toBeNull()
    expect(capturedListOnKeyDown).toBeTypeOf("function")

    // 1. Portaled target outside listEl DOM containment
    const portaledBtn = document.createElement("button")
    document.body.appendChild(portaledBtn)
    onTestFinished(() => portaledBtn.remove())
    const portalEvent: Record<string, unknown> = {
      key: "Enter",
      keyCode: 13,
      target: portaledBtn,
      currentTarget: listEl,
      defaultPrevented: false,
      nativeEvent: { isComposing: false, keyCode: 13 },
      preventDefault() {
        portalEvent.defaultPrevented = true
      },
      stopPropagation() {},
    }
    capturedListOnKeyDown!(portalEvent)
    expect(portalEvent.baseUIHandlerPrevented).toBe(true)
    expect(portalEvent.defaultPrevented).toBe(false)

    // 2. Editable descendant inside listEl DOM containment
    const nestedInput = document.createElement("input")
    listEl!.appendChild(nestedInput)
    const editableEvent: Record<string, unknown> = {
      key: "Enter",
      keyCode: 13,
      target: nestedInput,
      currentTarget: listEl,
      defaultPrevented: false,
      nativeEvent: { isComposing: false, keyCode: 13 },
      preventDefault() {
        editableEvent.defaultPrevented = true
      },
      stopPropagation() {},
    }
    capturedListOnKeyDown!(editableEvent)
    expect(editableEvent.baseUIHandlerPrevented).toBe(true)
    expect(editableEvent.defaultPrevented).toBe(false)
  })

  it("handles Home/End on searchless virtualized list and calls preventBaseUIHandler on virtual keydown for list and input (neon:F5, astra:F7)", async () => {
    const scrollToIndex = vi.fn()
    let capturedListOnKeyDown:
      ((event: Record<string, unknown>) => void) | null = null
    let capturedInputOnKeyDown:
      ((event: Record<string, unknown>) => void) | null = null
    let capturedBridge: FacetedFilterInternalBridge | null = null

    function VirtualHarness({ withInput }: { readonly withInput: boolean }) {
      return (
        <FacetedFilterInline title="Status" items={ITEMS} virtualized>
          <VirtualBody withInput={withInput} />
        </FacetedFilterInline>
      )
    }

    function VirtualBody({ withInput }: { readonly withInput: boolean }) {
      capturedBridge = useFacetedFilterBridge()
      useFacetedFilterVirtualSync({
        leafCount: 100,
        scrollToIndex,
      })
      return (
        <>
          {withInput ? (
            <FacetedFilterInput
              render={(props) => {
                capturedInputOnKeyDown = props.onKeyDown as unknown as (
                  event: Record<string, unknown>,
                ) => void
                return <input {...props} />
              }}
            />
          ) : null}
          <FacetedFilterList
            render={(props) => {
              capturedListOnKeyDown = props.onKeyDown as unknown as (
                event: Record<string, unknown>,
              ) => void
              return <div {...props} />
            }}
          >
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
    expect(listEl).not.toBeNull()
    const syncSpy = vi.spyOn(capturedBridge!, "syncActiveIndex")

    // Searchless Home on listbox must jump to leaf index 0 and call preventBaseUIHandler()
    const homeNative = {
      type: "keydown",
      key: "Home",
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      isComposing: false,
      keyCode: 36,
    }
    const homeEvent: Record<string, unknown> = {
      key: "Home",
      keyCode: 36,
      target: listEl,
      currentTarget: listEl,
      defaultPrevented: false,
      nativeEvent: homeNative,
      preventDefault() {
        homeEvent.defaultPrevented = true
      },
      stopPropagation() {},
    }
    capturedListOnKeyDown!(homeEvent)
    expect(scrollToIndex).toHaveBeenCalledWith(0, "start")
    expect(homeEvent.defaultPrevented).toBe(true)
    expect(homeEvent.baseUIHandlerPrevented).toBe(true)
    // Also verifies astra:F7: jumpToLeafIndex passes exactIndex: true to syncActiveIndex
    expect(syncSpy).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ exactIndex: true }),
    )

    // Searchless End on listbox must jump to leaf index 99
    const endNative = {
      type: "keydown",
      key: "End",
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      isComposing: false,
      keyCode: 35,
    }
    const endEvent: Record<string, unknown> = {
      key: "End",
      keyCode: 35,
      target: listEl,
      currentTarget: listEl,
      defaultPrevented: false,
      nativeEvent: endNative,
      preventDefault() {
        endEvent.defaultPrevented = true
      },
      stopPropagation() {},
    }
    capturedListOnKeyDown!(endEvent)
    expect(scrollToIndex).toHaveBeenCalledWith(99, "end")
    expect(endEvent.baseUIHandlerPrevented).toBe(true)

    // Input virtual keydown (PageDown) must also call preventBaseUIHandler()
    await root.render(<VirtualHarness withInput />)
    const inputEl = root.container.querySelector("input")
    const pageDownNative = {
      type: "keydown",
      key: "PageDown",
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      isComposing: false,
      keyCode: 34,
    }
    const pageDownEvent: Record<string, unknown> = {
      key: "PageDown",
      keyCode: 34,
      target: inputEl,
      currentTarget: inputEl,
      defaultPrevented: false,
      nativeEvent: pageDownNative,
      preventDefault() {
        pageDownEvent.defaultPrevented = true
      },
      stopPropagation() {},
    }
    capturedInputOnKeyDown!(pageDownEvent)
    expect(pageDownEvent.defaultPrevented).toBe(true)
    expect(pageDownEvent.baseUIHandlerPrevented).toBe(true)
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
    // Mount while already loading page 1; sentinel enters view during load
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

    // Page 2 arrives (count grows 2 -> 3) while sentinel stays continuously visible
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

    // Pagination starts loading, then completes with 0 new items and hasMore=false
    await root.render(<LoadMoreHarness hasMore isLoadingMore />)
    await root.render(<LoadMoreHarness hasMore={false} isLoadingMore={false} />)

    expect(document.activeElement).toBe(inputEl)
    expect(document.activeElement).not.toBe(listEl)
  })
})
