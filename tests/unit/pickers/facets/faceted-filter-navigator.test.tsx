// @vitest-environment jsdom
import { Profiler, act, memo } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, assert, describe, expect, it, vi } from "vitest"

import {
  FacetedFilterDescription,
  FacetedFilterHeader,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterSelectAll,
  FacetedFilterTitle,
  createFacetItems,
  useFacetedFilterVirtualSync,
} from "@/components/ui/shadcn-extended/faceted-filter"
import {
  useFacetedFilterActions,
  useFacetedFilterHasInput,
  useFacetedFilterState,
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
      navigator.dispose()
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

  it("clamps fractional pageSize in (0, 1) to 1 and falls back cleanly on non-finite pageSize for virtual PageUp/PageDown", async () => {
    const scrolled: Array<{ readonly index: number; readonly align?: string }> =
      []
    const nav = createFacetedFilterNavigator({
      hasRegisteredInput: () => false,
    })

    let pageSize: number | undefined = 0.5
    const detach = nav.attachVirtualAdapter({
      getLeafItems: () => [],
      getLeafCount: () => 20,
      getInputValue: () => "",
      getPageSize: () => pageSize,
      getEstimateItemHeight: () => 32,
      scrollToIndex: (index, align) => {
        scrolled.push({ index, align })
      },
    })

    try {
      // 1. Fractional pageSize in (0, 1) clamps to step 1 (never freezes at 5).
      nav.emitHighlight("v5", { reason: "keyboard", index: 5 })
      scrolled.length = 0
      expect(
        nav.handleKeyDown(
          new KeyboardEvent("keydown", { key: "PageDown" }),
          "list",
        ),
      ).toBe(true)
      expect(scrolled.at(-1)).toEqual({ index: 6, align: "end" })

      expect(
        nav.handleKeyDown(
          new KeyboardEvent("keydown", { key: "PageUp" }),
          "list",
        ),
      ).toBe(true)
      expect(scrolled.at(-1)).toEqual({ index: 4, align: "start" })

      // 2. Positive fractional pageSize > 1 floors cleanly (2.9 -> 2).
      pageSize = 2.9
      scrolled.length = 0
      nav.handleKeyDown(
        new KeyboardEvent("keydown", { key: "PageDown" }),
        "list",
      )
      expect(scrolled.at(-1)).toEqual({ index: 7, align: "end" })

      // 3. pageSize = Infinity falls back to default step (10) when viewport height is 0 (not jumping straight to 19).
      pageSize = Number.POSITIVE_INFINITY
      scrolled.length = 0
      nav.handleKeyDown(
        new KeyboardEvent("keydown", { key: "PageDown" }),
        "list",
      )
      expect(scrolled.at(-1)).toEqual({ index: 15, align: "end" })

      // 4. With measured scroll viewport (160px / 32px = 5), Infinity / NaN / negative fall back to viewport step 5.
      const scrollEl = document.createElement("div")
      Object.defineProperty(scrollEl, "clientHeight", {
        value: 160,
        configurable: true,
      })
      nav.attachScrollContainer(scrollEl)

      for (const nonFiniteOrInvalid of [
        Number.POSITIVE_INFINITY,
        Number.NaN,
        -2,
      ]) {
        pageSize = nonFiniteOrInvalid
        scrolled.length = 0
        nav.handleKeyDown(
          new KeyboardEvent("keydown", { key: "PageDown" }),
          "list",
        )
        expect(scrolled.at(-1)).toEqual({ index: 10, align: "end" })
        nav.handleKeyDown(
          new KeyboardEvent("keydown", { key: "PageUp" }),
          "list",
        )
        expect(scrolled.at(-1)).toEqual({ index: 0, align: "start" })
      }
    } finally {
      detach()
      nav.dispose()
    }

    // 5. Public useFacetedFilterVirtualSync seam with pageSize=0.5 advances instead of stalling.
    const publicScrollToIndex = vi.fn()
    const twentyItems = createFacetItems(
      Array.from({ length: 20 }, (_, idx) => ({
        value: `v${idx}`,
        label: `Option ${idx}`,
      })),
    )

    function VirtualPageBody() {
      useFacetedFilterVirtualSync({
        leafCount: 20,
        pageSize: 0.5,
        scrollToIndex: publicScrollToIndex,
      })
      return (
        <FacetedFilterList>
          {twentyItems.items.map((item, idx) => (
            <FacetedFilterItem key={item.value} value={item.value} index={idx}>
              {item.label}
            </FacetedFilterItem>
          ))}
        </FacetedFilterList>
      )
    }

    const root = createTestRoot()
    await root.render(
      <FacetedFilterInline title="Virtual" items={twentyItems} virtualized>
        <VirtualPageBody />
      </FacetedFilterInline>,
    )
    const listEl = root.container.querySelector<HTMLDivElement>(
      '[data-slot="faceted-filter-list"]',
    )
    assert(listEl)
    await act(async () => {
      listEl.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "PageDown",
          bubbles: true,
          cancelable: true,
        }),
      )
    })
    expect(publicScrollToIndex).toHaveBeenCalledWith(1, "end")
  })
})
