import {
  Profiler,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  FacetedFilter,
  FacetedFilterContent,
  FacetedFilterFooter,
  FacetedFilterHeader,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterTitle,
  FacetedFilterTrigger,
  FacetedFilterViewport,
  createFacetItems,
  useFacetedFilter,
  useFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync,
  type FacetOption,
} from "@/components/ui/faceted-filter"
import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterFooter,
  ResponsiveFacetedFilterHeader,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterTitle,
  ResponsiveFacetedFilterTrigger,
} from "@/components/ui/responsive-faceted-filter"
import { useVirtualFacetList } from "@/hooks/use-virtual-facet-list"
import { FacetedFilterShowcase } from "../../../../dev/faceted-filter-showcase"
import { runAxe } from "../../../setup/axe"
import {
  dispatchTouchDrag,
  dispatchVerticalSwipeDismiss,
  emulateCoarseTouch,
  nextFrames,
  resetEmulation,
} from "../../../setup/browser-helpers"

function buildFlatOptions(
  count: number,
  offset = 0,
): readonly FacetOption<string>[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = offset + idx
    return {
      value: `opt-${n}`,
      label: `Option ${String(n).padStart(4, "0")}`,
      count: n % 10,
    }
  })
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
  window.scrollTo(0, 0)
})

describe("FacetedFilter large-list adapted & performance", () => {
  it("Scenario 4: mobile Drawer ResponsiveFacetedFilter virtualized + paginated single scroll, swipe-dismiss, sticky footer, and axe", async () => {
    await emulateCoarseTouch(390, 844)
    const onValueChange = vi.fn()
    const openReasons: string[] = []
    let capturedScrollElement: HTMLDivElement | null = null

    function DrawerVirtualBody() {
      const { meta } = useFacetedFilter()
      const filteredItems = useFacetedFilterFilteredItems()
      const virtual = useVirtualFacetList({
        items: filteredItems,
        getScrollElement: () => {
          const el = meta.getScrollElement()
          capturedScrollElement = el
          return el
        },
        estimateItemHeight: 44,
        overscan: 6,
      })

      useFacetedFilterVirtualSync({
        ...virtual,
        estimateItemHeight: 44,
      })

      return (
        <FacetedFilterViewport data-testid="drawer-virtual-viewport">
          <FacetedFilterList
            data-testid="drawer-virtual-list"
            className="block p-0"
          >
            <div
              role="presentation"
              className="relative w-full"
              style={{ height: virtual.totalSize }}
            >
              {virtual.virtualRows.map((entry) =>
                entry.row.kind === "item" ? (
                  <div
                    key={entry.key}
                    role="presentation"
                    className="absolute inset-x-0 top-0 px-1"
                    style={{
                      transform: `translateY(${entry.start}px)`,
                      height: entry.size,
                    }}
                  >
                    <FacetedFilterItem
                      value={entry.row.item.value}
                      index={entry.row.leafIndex}
                      count={entry.row.item.count}
                    >
                      {entry.row.item.label}
                    </FacetedFilterItem>
                  </div>
                ) : null,
              )}
            </div>
          </FacetedFilterList>
          <FacetedFilterLoadMore mode="load-more" />
        </FacetedFilterViewport>
      )
    }

    function MobileDrawerLargeListHarness() {
      const [items, setItems] = useState<readonly FacetOption[]>(() =>
        buildFlatOptions(1000, 0),
      )
      const [hasMore, setHasMore] = useState(true)
      const [selected, setSelected] = useState<string[]>(["opt-0"])

      const handleLoadMore = useCallback(() => {
        setItems((prev) => [...prev, ...buildFlatOptions(50, prev.length)])
        setHasMore(false)
      }, [])

      return (
        <main className="p-4">
          <ResponsiveFacetedFilter
            title="Catalog"
            items={items}
            filter={null}
            value={selected}
            onValueChange={(next) => {
              setSelected(next)
              onValueChange(next)
            }}
            onOpenChange={(nextOpen, details) => {
              if (!nextOpen) {
                openReasons.push(details.reason)
              }
            }}
            virtualized
            totalCount={1050}
            hasMore={hasMore}
            onLoadMore={handleLoadMore}
            responsive={{
              base: { surface: "drawer", edge: "bottom" },
              lg: "popover",
            }}
          >
            <ResponsiveFacetedFilterTrigger data-testid="drawer-large-trigger" />
            <ResponsiveFacetedFilterContent>
              <ResponsiveFacetedFilterHeader>
                <ResponsiveFacetedFilterTitle>
                  Catalog items
                </ResponsiveFacetedFilterTitle>
              </ResponsiveFacetedFilterHeader>
              <ResponsiveFacetedFilterInput placeholder="Filter 1,000+ items..." />
              <DrawerVirtualBody />
              <ResponsiveFacetedFilterFooter />
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
          <output data-testid="drawer-large-output">
            {selected.join(",")}
          </output>
        </main>
      )
    }

    const view = await render(<MobileDrawerLargeListHarness />)
    await userEvent.click(view.getByTestId("drawer-large-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")
    await nextFrames(5)

    // 1. Single Zone 2 scroll container: ResponsivePickerScrollBody wired to FacetedFilterViewport.
    const viewports = document.querySelectorAll<HTMLElement>(
      '[data-slot="faceted-filter-viewport"]',
    )
    expect(viewports.length).toBe(1)
    const viewport = viewports[0]!
    expect(viewport.hasAttribute("data-responsive-overlay-body")).toBe(true)
    expect(viewport.getAttribute("data-picker-zone")).toBe("body")
    expect(capturedScrollElement).toBe(viewport)

    // 2. Bounded virtual DOM (< 40 options mounted out of 1,000) & accurate totalCount aria-setsize="1050".
    const list = document.querySelector<HTMLElement>(
      '[data-testid="drawer-virtual-list"]',
    )!
    const mountedOptions = list.querySelectorAll<HTMLElement>('[role="option"]')
    expect(mountedOptions.length).toBeGreaterThan(3)
    expect(mountedOptions.length).toBeLessThan(40)
    expect(mountedOptions[0]?.getAttribute("aria-setsize")).toBe("1050")
    expect(mountedOptions[0]?.getAttribute("aria-posinset")).toBe("1")

    // 3. Sticky Zone 3 SelectionCommitFooter settles anchored inside viewport and stays fixed when scrolled deep!
    const footer = document.querySelector<HTMLElement>(
      '[data-slot="responsive-faceted-filter-footer"]',
    )!
    await expect
      .poll(() => footer.getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(845)
    const footerRectInitial = footer.getBoundingClientRect()
    expect(footerRectInitial.top).toBeGreaterThan(400)

    // Zero axe violations in open mobile Drawer virtualized + paginated state!
    expect((await runAxe(document.body)).violations).toEqual([])

    // 4. Scroll down into the virtualized list (scrollTop > 0) -> downward touch drag MUST NOT dismiss Drawer!
    viewport.scrollTop = 12000
    viewport.dispatchEvent(new Event("scroll"))
    await nextFrames(4)
    expect(viewport.scrollTop).toBeGreaterThan(5000)
    const footerRectDeep = footer.getBoundingClientRect()
    expect(
      Math.abs(footerRectDeep.bottom - footerRectInitial.bottom),
    ).toBeLessThanOrEqual(2)

    // eslint-disable-next-line no-restricted-syntax -- intentional fixed-distance non-dismissal drag while scrolled down
    await dispatchTouchDrag(viewport, 0, 360, { maxStartYOffset: 32 })
    await nextFrames(5)
    expect(
      document.querySelector('[data-faceted-filter-part="content"]'),
    ).not.toBeNull()
    expect(openReasons).not.toContain("swipe")

    // 5. Paginate inside Drawer via Load more (appends 50 more items -> 1,050 total, scrollHeight grows).
    viewport.scrollTop = viewport.scrollHeight
    viewport.dispatchEvent(new Event("scroll"))
    await nextFrames(4)
    const loadMoreBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-load-more-button"]',
    )!
    expect(loadMoreBtn).not.toBeNull()
    await userEvent.click(loadMoreBtn)
    await vi.waitFor(() => {
      expect(
        document.querySelector('[data-slot="faceted-filter-load-more"]'),
      ).toBeNull()
    })
    await nextFrames(4)
    expect(viewport.scrollHeight).toBeGreaterThan(1050 * 44 - 50)

    // 6. Scroll back to top, toggle an option in Staged Draft, and commit atomically via sticky Apply!
    viewport.scrollTop = 0
    viewport.dispatchEvent(new Event("scroll"))
    await nextFrames(4)
    const secondOption = list.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="1"]',
    )!
    expect(secondOption).not.toBeNull()
    await userEvent.click(secondOption)
    expect(onValueChange).not.toHaveBeenCalled()
    expect(view.getByTestId("drawer-large-output").element().textContent).toBe(
      "opt-0",
    )

    await userEvent.click(view.getByRole("button", { name: "Apply" }))
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["opt-0", "opt-1"])
    expect(view.getByTestId("drawer-large-output").element().textContent).toBe(
      "opt-0,opt-1",
    )

    // 7. Reopen Drawer at scrollTop === 0 -> downward swipe drag dismisses the Drawer cleanly!
    await userEvent.click(view.getByTestId("drawer-large-trigger"))
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .not.toBeNull()
    const reopenedFooter = document.querySelector<HTMLElement>(
      '[data-slot="responsive-faceted-filter-footer"]',
    )!
    await expect
      .poll(() => reopenedFooter.getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(845)
    await nextFrames(4)

    const reopenedViewport = document.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-viewport"]',
    )!
    expect(reopenedViewport.scrollTop).toBe(0)
    await dispatchVerticalSwipeDismiss(reopenedViewport, {
      maxStartYOffset: 32,
    })
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()
    expect(openReasons).toContain("swipe")

    await view.unmount()
  })

  it("Scenario 5: coarse-pointer virtualized keyboard nav, typeahead, and LoadMore highlight sync keep touch hover off", async () => {
    await emulateCoarseTouch(1024, 800)

    const alphaItems: readonly FacetOption<string>[] = Array.from(
      { length: 60 },
      (_, idx) => ({
        value: `item-${idx}`,
        label:
          idx === 35
            ? "Zebra Target"
            : `Option ${String(idx).padStart(3, "0")}`,
      }),
    )

    function CoarseKeyboardVirtualBody({
      searchless = false,
      showLoadMore = false,
    }: {
      readonly searchless?: boolean
      readonly showLoadMore?: boolean
    }) {
      const { meta } = useFacetedFilter()
      const filteredItems = useFacetedFilterFilteredItems()
      const virtual = useVirtualFacetList({
        items: filteredItems,
        getScrollElement: meta.getScrollElement,
        estimateItemHeight: 44,
        overscan: 6,
      })

      useFacetedFilterVirtualSync({
        ...virtual,
        estimateItemHeight: 44,
        pageSize: 10,
      })

      return (
        <>
          {!searchless ? (
            <ResponsiveFacetedFilterInput placeholder="Search coarse..." />
          ) : null}
          <FacetedFilterViewport
            data-testid="coarse-kb-viewport"
            className="h-64"
          >
            <FacetedFilterList
              data-testid="coarse-kb-list"
              className="block p-0"
            >
              <div
                role="presentation"
                className="relative w-full"
                style={{ height: virtual.totalSize }}
              >
                {virtual.virtualRows.map((entry) =>
                  entry.row.kind === "item" ? (
                    <div
                      key={entry.key}
                      role="presentation"
                      className="absolute inset-x-0 top-0 px-1"
                      style={{
                        transform: `translateY(${entry.start}px)`,
                        height: entry.size,
                      }}
                    >
                      <FacetedFilterItem
                        value={entry.row.item.value}
                        index={entry.row.leafIndex}
                      >
                        {entry.row.item.label}
                      </FacetedFilterItem>
                    </div>
                  ) : null,
                )}
              </div>
            </FacetedFilterList>
            {showLoadMore ? <FacetedFilterLoadMore mode="load-more" /> : null}
          </FacetedFilterViewport>
        </>
      )
    }

    function CoarseKeyboardHarness() {
      const [items, setItems] = useState<readonly FacetOption<string>[]>(
        () => alphaItems,
      )
      const [hasMore, setHasMore] = useState(true)
      const handleLoadMore = useCallback(() => {
        setItems((prev) => [
          ...prev,
          ...Array.from({ length: 10 }, (_, idx) => ({
            value: `item-${prev.length + idx}`,
            label: `Appended ${prev.length + idx}`,
          })),
        ])
        setHasMore(false)
      }, [])

      return (
        <main className="p-4">
          <ResponsiveFacetedFilter
            title="Coarse KB"
            responsive={{ base: "popover" }}
            items={items}
            virtualized
            hasMore={hasMore}
            onLoadMore={handleLoadMore}
            defaultOpen
          >
            <ResponsiveFacetedFilterTrigger data-testid="coarse-kb-trigger" />
            <ResponsiveFacetedFilterContent className="w-80">
              <CoarseKeyboardVirtualBody showLoadMore />
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
        </main>
      )
    }

    const view = await render(<CoarseKeyboardHarness />)
    await nextFrames(4)

    const input = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    expect(input).not.toBeNull()
    input.focus()
    await nextFrames(2)

    // 1. Real hover on coarse pointer MUST stay suppressed (option-3 must NOT highlight)
    const option3 = document.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="3"]',
    )!
    expect(option3).not.toBeNull()
    option3.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true, cancelable: true }),
    )
    await nextFrames(2)
    expect(option3.hasAttribute("data-highlighted")).toBe(false)

    // 2. Hardware keyboard PageDown -> End -> Home -> PageUp highlight target options
    await userEvent.keyboard("{PageDown}")
    await expect
      .poll(() =>
        document
          .querySelector('[role="option"][data-highlighted]')
          ?.getAttribute("data-faceted-filter-index"),
      )
      .toBe("10")

    await userEvent.keyboard("{End}")
    await expect
      .poll(() =>
        document
          .querySelector('[role="option"][data-highlighted]')
          ?.getAttribute("data-faceted-filter-index"),
      )
      .toBe("59")

    await userEvent.keyboard("{Home}")
    await expect
      .poll(() =>
        document
          .querySelector('[role="option"][data-highlighted]')
          ?.getAttribute("data-faceted-filter-index"),
      )
      .toBe("0")

    await userEvent.keyboard("{PageDown}")
    await expect
      .poll(() =>
        document
          .querySelector('[role="option"][data-highlighted]')
          ?.getAttribute("data-faceted-filter-index"),
      )
      .toBe("10")
    await userEvent.keyboard("{PageUp}")
    await expect
      .poll(() =>
        document
          .querySelector('[role="option"][data-highlighted]')
          ?.getAttribute("data-faceted-filter-index"),
      )
      .toBe("0")

    // 3. Post-LoadMore keyboard activation transfers highlight to first new item (index 60)
    const loadMoreBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-load-more-button"]',
    )!
    loadMoreBtn.focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(() =>
        document
          .querySelector('[role="option"][data-highlighted]')
          ?.getAttribute("data-faceted-filter-index"),
      )
      .toBe("60")

    await view.unmount()

    // 4. Searchless coarse-pointer virtualized typeahead highlights target option ("Zebra Target" at index 35)
    const searchlessView = await render(
      <main className="p-4">
        <ResponsiveFacetedFilter
          title="Coarse Searchless"
          responsive={{ base: "popover" }}
          items={alphaItems}
          virtualized
          defaultOpen
        >
          <ResponsiveFacetedFilterTrigger />
          <ResponsiveFacetedFilterContent className="w-80">
            <CoarseKeyboardVirtualBody searchless />
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </main>,
    )
    await nextFrames(4)
    const list = document.querySelector<HTMLElement>(
      '[data-testid="coarse-kb-list"]',
    )!
    list.focus()
    await nextFrames(2)
    await userEvent.keyboard("z")
    await expect
      .poll(() =>
        document
          .querySelector('[role="option"][data-highlighted]')
          ?.getAttribute("data-faceted-filter-index"),
      )
      .toBe("35")

    await searchlessView.unmount()
  })

  it("Scenario 6: checkbox toggles keep filteredItems/virtual layout stable and typing, clicking, or live-region announcements do not re-render unrelated Trigger/Header/Footer", async () => {
    const items = createFacetItems(buildFlatOptions(200, 0))
    const seenFilteredRefs = new Set<unknown>()
    let triggerRenders = 0
    let headerRenders = 0
    let footerRenders = 0

    function VirtualStabilityProbe() {
      const { meta } = useFacetedFilter()
      const filteredItems = useFacetedFilterFilteredItems()
      useEffect(() => {
        seenFilteredRefs.add(filteredItems)
      }, [filteredItems])

      const virtual = useVirtualFacetList({
        items: filteredItems,
        getScrollElement: meta.getScrollElement,
        estimateItemHeight: 32,
        overscan: 4,
      })
      useFacetedFilterVirtualSync({ ...virtual, estimateItemHeight: 32 })

      return (
        <FacetedFilterViewport className="h-48">
          <FacetedFilterList className="block p-0">
            <div
              role="presentation"
              className="relative w-full"
              style={{ height: virtual.totalSize }}
            >
              {virtual.virtualRows.map((entry) =>
                entry.row.kind === "item" ? (
                  <div
                    key={entry.key}
                    role="presentation"
                    className="absolute inset-x-0 top-0 px-1"
                    style={{
                      transform: `translateY(${entry.start}px)`,
                      height: entry.size,
                    }}
                  >
                    <FacetedFilterItem
                      value={entry.row.item.value}
                      index={entry.row.leafIndex}
                    >
                      {entry.row.item.label}
                    </FacetedFilterItem>
                  </div>
                ) : null,
              )}
            </div>
          </FacetedFilterList>
        </FacetedFilterViewport>
      )
    }

    const view = await render(
      <main className="p-4">
        <FacetedFilter
          title="Perf"
          items={items}
          virtualized
          maxSelection={1}
          defaultOpen
        >
          <Profiler
            id="trigger"
            onRender={() => {
              triggerRenders += 1
            }}
          >
            <FacetedFilterTrigger />
          </Profiler>
          <FacetedFilterContent className="w-72">
            <Profiler
              id="header"
              onRender={() => {
                headerRenders += 1
              }}
            >
              <FacetedFilterHeader>
                <FacetedFilterTitle>Perf Header</FacetedFilterTitle>
              </FacetedFilterHeader>
            </Profiler>
            <FacetedFilterInput placeholder="Filter perf..." />
            <VirtualStabilityProbe />
            <Profiler
              id="footer"
              onRender={() => {
                footerRenders += 1
              }}
            >
              <FacetedFilterFooter>
                <span data-testid="static-footer-note">Static footer</span>
              </FacetedFilterFooter>
            </Profiler>
          </FacetedFilterContent>
        </FacetedFilter>
      </main>,
    )
    await nextFrames(4)

    const initialFilteredRefCount = seenFilteredRefs.size
    const triggerAfterMount = triggerRenders
    const headerAfterMount = headerRenders
    const footerAfterMount = footerRenders

    // 1. Typing in search input MUST NOT re-render Trigger, Header, or custom Footer
    const input = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    await userEvent.type(input, "Option 00")
    await nextFrames(2)
    expect(triggerRenders).toBe(triggerAfterMount)
    expect(headerRenders).toBe(headerAfterMount)
    expect(footerRenders).toBe(footerAfterMount)

    // Clear query back to empty so all items are visible
    await userEvent.clear(input)
    await nextFrames(2)
    const filteredRefsBeforeClick = seenFilteredRefs.size
    const headerBeforeClick = headerRenders
    const footerBeforeClick = footerRenders

    // 2. Clicking a checkbox MUST NOT rebuild comboboxItems/filteredItems or re-render Header/custom Footer
    const firstOption = document.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="0"]',
    )!
    await userEvent.click(firstOption)
    await nextFrames(2)
    expect(seenFilteredRefs.size).toBe(filteredRefsBeforeClick)
    expect(headerRenders).toBe(headerBeforeClick)
    expect(footerRenders).toBe(footerBeforeClick)

    // 3. Triggering a live-region selection-limit announcement (clicking 2nd option at maxSelection=1)
    // MUST NOT re-render Trigger, Header, or Footer while updating the sr-only live region
    const triggerBeforeAnnounce = triggerRenders
    const headerBeforeAnnounce = headerRenders
    const footerBeforeAnnounce = footerRenders
    const secondOption = document.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="1"]',
    )!
    secondOption.click()
    await nextFrames(2)
    expect(
      document.querySelector('[data-slot="faceted-filter-live-region"]')
        ?.textContent,
    ).toContain("at most 1")
    expect(triggerRenders).toBe(triggerBeforeAnnounce)
    expect(headerRenders).toBe(headerBeforeAnnounce)
    expect(footerRenders).toBe(footerBeforeAnnounce)
    expect(seenFilteredRefs.size).toBe(filteredRefsBeforeClick)
    expect(initialFilteredRefCount).toBeGreaterThanOrEqual(1)

    await view.unmount()
  })

  it("skips React re-renders on sub-row 1px scroll deltas in useVirtualFacetList until [startIndex, endIndex] changes", async () => {
    const items = buildFlatOptions(500)
    let renderCount = 0

    function SubRowScrollHarness() {
      const scrollRef = useRef<HTMLDivElement | null>(null)
      const getScrollElement = useCallback(() => scrollRef.current, [])
      const virtual = useVirtualFacetList({
        items,
        getScrollElement,
        estimateItemHeight: 32,
        overscan: 2,
        initialViewportHeight: 160,
      })

      const first = virtual.virtualRows[0]?.index ?? -1
      const last = virtual.virtualRows.at(-1)?.index ?? -1

      return (
        <div
          ref={scrollRef}
          data-testid="virtual-subrow-scroller"
          data-first-index={first}
          data-last-index={last}
          style={{ height: 160, overflowY: "auto" }}
        >
          <div style={{ height: virtual.totalSize, position: "relative" }}>
            {virtual.virtualRows.map((entry) => (
              <div
                key={entry.key}
                style={{
                  position: "absolute",
                  top: 0,
                  transform: `translateY(${entry.start}px)`,
                  height: entry.size,
                }}
              >
                {entry.row.kind === "item" ? entry.row.item.label : null}
              </div>
            ))}
          </div>
        </div>
      )
    }

    const view = await render(
      <Profiler
        id="virtual-subrow"
        onRender={() => {
          renderCount += 1
        }}
      >
        <SubRowScrollHarness />
      </Profiler>,
    )
    await nextFrames(3)

    const scroller = view.container.querySelector<HTMLDivElement>(
      '[data-testid="virtual-subrow-scroller"]',
    )!

    // Move into mid-row window (scrollTop = 10 -> bounds [0, 7]) and let it settle.
    scroller.scrollTop = 10
    scroller.dispatchEvent(new Event("scroll"))
    await nextFrames(2)
    expect(scroller.getAttribute("data-first-index")).toBe("0")
    expect(scroller.getAttribute("data-last-index")).toBe("7")
    const settledRenderCount = renderCount

    // 20 consecutive 1px scroll events inside the exact same [0, 7] window must trigger 0 renders.
    for (let offset = 11; offset <= 31; offset += 1) {
      scroller.scrollTop = offset
      scroller.dispatchEvent(new Event("scroll"))
    }
    await nextFrames(3)
    expect(renderCount).toBe(settledRenderCount)
    expect(scroller.getAttribute("data-first-index")).toBe("0")
    expect(scroller.getAttribute("data-last-index")).toBe("7")

    // Crossing row boundaries updates [startIndex, endIndex] cleanly.
    scroller.scrollTop = 160
    scroller.dispatchEvent(new Event("scroll"))
    await nextFrames(2)
    expect(renderCount).toBe(settledRenderCount + 1)
    expect(Number(scroller.getAttribute("data-first-index"))).toBeGreaterThan(0)
    expect(Number(scroller.getAttribute("data-last-index"))).toBeGreaterThan(7)

    await view.unmount()
  })

  it("measures scroll container height pre-paint and resets hasMeasuredDomHeight on detach so updated initialViewportHeight applies", async () => {
    const items = buildFlatOptions(100)
    const phases: string[] = []

    function PrePaintAndDetachHarness({
      attached,
      fallbackHeight,
    }: {
      readonly attached: boolean
      readonly fallbackHeight: number
    }) {
      const scrollRef = useRef<HTMLDivElement | null>(null)
      const getScrollElement = useCallback(() => {
        const el = attached ? scrollRef.current : null
        if (el !== null && !phases.includes("measure")) {
          phases.push("measure")
        }
        return el
      }, [attached])

      const virtual = useVirtualFacetList({
        items,
        getScrollElement,
        estimateItemHeight: 32,
        overscan: 0,
        initialViewportHeight: fallbackHeight,
      })

      useLayoutEffect(() => {
        phases.push("layout")
      }, [])

      useEffect(() => {
        phases.push("effect")
      }, [])

      return (
        <div>
          <div
            data-testid="prepaint-probe"
            data-row-count={virtual.virtualRows.length}
          />
          {attached ? (
            <div ref={scrollRef} style={{ height: 320, overflowY: "auto" }}>
              <div
                style={{ height: virtual.totalSize, position: "relative" }}
              />
            </div>
          ) : null}
        </div>
      )
    }

    const host = document.createElement("div")
    document.body.appendChild(host)
    const root = createRoot(host)
    try {
      // Pre-paint useIsomorphicLayoutEffect attaches & flushes 320px (10 rows) synchronously before paint
      flushSync(() => {
        root.render(<PrePaintAndDetachHarness attached fallbackHeight={96} />)
      })
      const probe = host.querySelector<HTMLElement>(
        '[data-testid="prepaint-probe"]',
      )!
      expect(phases.slice(0, 2)).toEqual(["measure", "layout"])
      expect(probe.getAttribute("data-row-count")).toBe("10")

      // Detaching resets hasMeasuredDomHeight so the new initialViewportHeight (256px = 8 rows) applies
      flushSync(() => {
        root.render(
          <PrePaintAndDetachHarness attached={false} fallbackHeight={256} />,
        )
      })
      expect(probe.getAttribute("data-row-count")).toBe("8")
    } finally {
      flushSync(() => {
        root.unmount()
      })
      host.remove()
    }
  })

  it("prevents coarse-pointer popover row overlap both when estimateItemHeight is omitted and in FacetedFilterShowcase", async () => {
    await emulateCoarseTouch()
    await page.viewport(1280, 800)

    const items = createFacetItems(buildFlatOptions(120))

    function AutoMeasuredVirtualBody() {
      const { meta } = useFacetedFilter()
      const filteredItems = useFacetedFilterFilteredItems()
      const virtual = useVirtualFacetList({
        items: filteredItems,
        getScrollElement: meta.getScrollElement,
        overscan: 4,
      })
      useFacetedFilterVirtualSync(virtual)

      return (
        <FacetedFilterViewport className="h-64 max-h-64">
          <FacetedFilterList
            data-testid="coarse-auto-list"
            className="block p-0"
          >
            <div
              role="presentation"
              className="relative w-full"
              style={{ height: virtual.totalSize }}
            >
              {virtual.virtualRows.map((entry) =>
                entry.row.kind === "item" ? (
                  <div
                    key={entry.key}
                    role="presentation"
                    className="absolute inset-x-0 top-0 px-1"
                    style={{
                      transform: `translateY(${entry.start}px)`,
                      height: entry.size,
                    }}
                  >
                    <FacetedFilterItem
                      value={entry.row.item.value}
                      index={entry.row.leafIndex}
                    >
                      {entry.row.item.label}
                    </FacetedFilterItem>
                  </div>
                ) : null,
              )}
            </div>
          </FacetedFilterList>
        </FacetedFilterViewport>
      )
    }

    const assertNonOverlappingCoarseOptions = async (root: ParentNode) => {
      await vi.waitFor(() => {
        const options = Array.from(
          root.querySelectorAll<HTMLElement>('[role="option"]'),
        )
        expect(options.length).toBeGreaterThanOrEqual(4)
        for (const el of options) {
          expect(el.offsetHeight).toBeGreaterThanOrEqual(44)
        }
        const rects = options.map((el) => el.getBoundingClientRect())
        for (const rect of rects) {
          expect(rect.height).toBeGreaterThanOrEqual(43.5)
        }
        for (let i = 0; i < rects.length - 1; i += 1) {
          expect(rects[i]!.bottom).toBeLessThanOrEqual(rects[i + 1]!.top + 0.5)
        }
      })
    }

    // 1. Default omitted estimateItemHeight on coarse-pointer "popover" Surface
    const autoView = await render(
      <main className="p-4">
        <ResponsiveFacetedFilter
          title="Coarse Auto Popover"
          responsive={{ base: "popover" }}
          items={items}
          virtualized
          defaultOpen
        >
          <ResponsiveFacetedFilterTrigger />
          <ResponsiveFacetedFilterContent className="w-72">
            <AutoMeasuredVirtualBody />
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </main>,
    )
    await nextFrames(4)
    const autoList = document.querySelector<HTMLElement>(
      '[data-testid="coarse-auto-list"]',
    )!
    expect(autoList).not.toBeNull()
    await assertNonOverlappingCoarseOptions(autoList)
    await autoView.unmount()

    // 2. FacetedFilterShowcase VirtualFacetBody on coarse-pointer "popover" Surface (standalone + responsive)
    const showcaseView = await render(
      <main className="p-4">
        <FacetedFilterShowcase />
      </main>,
    )
    await nextFrames(3)
    for (const triggerLabel of ["Virtual (Popover)", "Virtual (Responsive)"]) {
      const triggerBtn = Array.from(
        showcaseView.container.querySelectorAll<HTMLButtonElement>("button"),
      ).find((btn) => btn.textContent?.includes(triggerLabel))
      expect(triggerBtn).toBeDefined()
      await userEvent.click(triggerBtn!)
      await nextFrames(4)
      const showcaseContent = document.querySelector<HTMLElement>(
        '[data-faceted-filter-part="content"]',
      )!
      expect(showcaseContent).not.toBeNull()
      await assertNonOverlappingCoarseOptions(showcaseContent)
      await userEvent.keyboard("{Escape}")
      await nextFrames(3)
    }
    await showcaseView.unmount()
  })
})
