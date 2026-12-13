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
} from "@/components/ui/shadcn-extended/faceted-filter"
import { useVirtualFacetList } from "@/hooks/use-virtual-facet-list"
import { FacetedFilterShowcase } from "../../../../apps/docs/src/playgrounds/faceted-filter-showcase"
import {
  emulateCoarseTouch,
  nextFrames,
  resetEmulation,
} from "../../../setup/browser-helpers"
import { buildFlatOptions } from "./faceted-filter-test-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
  window.scrollTo(0, 0)
})

describe("FacetedFilter large-list adapted", () => {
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
            <FacetedFilterInput placeholder="Search coarse..." />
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
          <FacetedFilter
            title="Coarse KB"
            items={items}
            virtualized
            highlightItemOnHover={false}
            hasMore={hasMore}
            onLoadMore={handleLoadMore}
            defaultOpen
          >
            <FacetedFilterTrigger data-testid="coarse-kb-trigger" />
            <FacetedFilterContent className="w-80">
              <CoarseKeyboardVirtualBody showLoadMore />
            </FacetedFilterContent>
          </FacetedFilter>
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
        <FacetedFilter
          title="Coarse Searchless"
          items={alphaItems}
          virtualized
          defaultOpen
        >
          <FacetedFilterTrigger />
          <FacetedFilterContent className="w-80">
            <CoarseKeyboardVirtualBody searchless />
          </FacetedFilterContent>
        </FacetedFilter>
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

  it("Scenario 6: checkbox toggles keep filteredItems/virtual layout stable without re-rendering unrelated Trigger/Header/Footer", async () => {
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

  it("remeasures options after scrolling and filtering replace the measured row", async () => {
    const items = buildFlatOptions(200)
    const filtered = items.slice(100)
    function ResizableList({
      height,
      search = false,
    }: {
      height: number
      search?: boolean
    }) {
      const viewport = useRef<HTMLDivElement>(null)
      const virtual = useVirtualFacetList({
        items: search ? filtered : items,
        getScrollElement: () => viewport.current,
        overscan: 1,
      })
      return (
        <div
          ref={viewport}
          role="listbox"
          aria-label="Options"
          style={{ height: 160, overflowY: "auto" }}
        >
          <div style={{ position: "relative", height: virtual.totalSize }}>
            {virtual.virtualRows.map(({ row, start, key }) =>
              row.kind === "item" ? (
                <div
                  key={key}
                  role="option"
                  aria-selected={false}
                  style={{ position: "absolute", top: start, height }}
                >
                  {row.item.label}
                </div>
              ) : null,
            )}
          </div>
        </div>
      )
    }
    const view = await render(<ResizableList height={32} />)
    const viewport = view.getByRole("listbox").element()
    const first = viewport.querySelector('[role="option"]')!
    expect(viewport.scrollHeight).toBe(6400)
    viewport.scrollTop = 1600
    await expect.poll(() => first.isConnected).toBe(false)
    // Keep the viewport, replace desktop options with taller touch targets.
    await view.rerender(<ResizableList height={44} />)
    await expect.poll(() => viewport.scrollHeight).toBe(8800)
    const beforeSearch = viewport.querySelector('[role="option"]')!
    await view.rerender(<ResizableList search height={44} />)
    expect(beforeSearch.isConnected).toBe(false)
    await view.rerender(<ResizableList search height={32} />)
    await expect.poll(() => viewport.scrollHeight).toBe(3200)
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
        expect(options.length).toBeLessThan(30)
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
        <FacetedFilter
          title="Coarse Auto Popover"
          items={items}
          virtualized
          defaultOpen
        >
          <FacetedFilterTrigger />
          <FacetedFilterContent className="w-72">
            <AutoMeasuredVirtualBody />
          </FacetedFilterContent>
        </FacetedFilter>
      </main>,
    )
    await nextFrames(4)
    const autoList = document.querySelector<HTMLElement>(
      '[data-testid="coarse-auto-list"]',
    )!
    expect(autoList).not.toBeNull()
    await assertNonOverlappingCoarseOptions(autoList)
    // Five 44px options fit in 256px. Keyboard paging must use the measured
    // option height too, even when no estimate was passed to either hook.
    autoList.focus()
    await userEvent.keyboard("{Home}{PageDown}")
    await expect
      .poll(() =>
        autoList
          .querySelector('[role="option"][data-highlighted]')
          ?.getAttribute("data-faceted-filter-index"),
      )
      .toBe("5")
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
        '[data-faceted-filter-part="content"], [data-slot="faceted-filter-inline"]',
      )!
      expect(showcaseContent).not.toBeNull()
      await assertNonOverlappingCoarseOptions(showcaseContent)
      await userEvent.keyboard("{Escape}")
      await nextFrames(3)
    }
    await showcaseView.unmount()
  })
})
