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
  FacetedFilterEmpty,
  FacetedFilterFooter,
  FacetedFilterGroupLabel,
  FacetedFilterHeader,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterSelectAll,
  FacetedFilterTitle,
  FacetedFilterTrigger,
  FacetedFilterViewport,
  createFacetItems,
  mergeFacetPages,
  useFacetedFilter,
  useFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync,
  type FacetGroup,
  type FacetHighlightDetails,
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
import { runAxe, runPortalAxe } from "../../../setup/axe"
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

function buildGroupedOptions(
  groupCount: number,
  itemsPerGroup: number,
): readonly FacetGroup<FacetOption<string>>[] {
  return Array.from({ length: groupCount }, (_, gIdx) => {
    const isLastGroup = gIdx === groupCount - 1
    return {
      value: `group-${gIdx}`,
      label: isLastGroup
        ? "Zulu Group"
        : `Group ${String(gIdx).padStart(2, "0")}`,
      items: Array.from({ length: itemsPerGroup }, (_, iIdx) => {
        const globalIdx = gIdx * itemsPerGroup + iIdx
        const isZuluTarget = isLastGroup && iIdx === itemsPerGroup - 2
        return {
          value: isZuluTarget ? "zulu-target" : `g${gIdx}-opt-${globalIdx}`,
          label: isZuluTarget
            ? "Zulu Target"
            : `Item ${String(globalIdx).padStart(4, "0")}`,
        }
      }),
    }
  })
}

const FLAT_1200 = createFacetItems(buildFlatOptions(1200))
const GROUPED_1000 = createFacetItems(buildGroupedOptions(20, 50))

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
  window.scrollTo(0, 0)
})

function VirtualListBody({
  estimateItemHeight = 32,
  estimateGroupHeight = 28,
  pageSize,
  loadMoreMode,
  loadMoreThreshold = 5,
}: {
  readonly estimateItemHeight?: number
  readonly estimateGroupHeight?: number
  readonly pageSize?: number
  readonly loadMoreMode?: "load-more" | "infinite"
  readonly loadMoreThreshold?: number
}) {
  const { meta } = useFacetedFilter()
  const filteredItems = useFacetedFilterFilteredItems()
  const virtual = useVirtualFacetList({
    items: filteredItems,
    getScrollElement: meta.getScrollElement,
    estimateItemHeight,
    estimateGroupHeight,
    overscan: 6,
  })

  useFacetedFilterVirtualSync({
    ...virtual,
    pageSize,
    estimateItemHeight,
  })

  return (
    <FacetedFilterViewport
      data-testid="virtual-viewport"
      className="h-64 max-h-64"
    >
      <FacetedFilterList data-testid="virtual-list" className="block p-0">
        <div
          role="presentation"
          className="relative w-full"
          style={{ height: virtual.totalSize }}
        >
          {virtual.virtualRows.map((entry) =>
            entry.row.kind === "group" ? (
              <div
                key={entry.key}
                role="presentation"
                className="absolute inset-x-0 top-0"
                style={{
                  transform: `translateY(${entry.start}px)`,
                  height: entry.size,
                }}
              >
                <FacetedFilterGroupLabel>
                  {entry.row.label}
                </FacetedFilterGroupLabel>
              </div>
            ) : (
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
            ),
          )}
        </div>
      </FacetedFilterList>
      {loadMoreMode !== undefined ? (
        <FacetedFilterLoadMore
          mode={loadMoreMode}
          threshold={loadMoreThreshold}
        />
      ) : null}
    </FacetedFilterViewport>
  )
}

describe("FacetedFilter large-list", () => {
  it("Scenario 1a: virtualizes 1,200 flat items with keyboard nav, query reset, dynamic aria-setsize, and zero axe violations", async () => {
    const highlights: Array<{
      readonly value: string | undefined
      readonly details: FacetHighlightDetails
    }> = []
    const onValueChange = vi.fn()

    function Harness() {
      const [selected, setSelected] = useState<string[]>([])
      return (
        <main className="min-h-[2000px] p-6">
          <FacetedFilter
            title="Large Flat"
            items={FLAT_1200}
            value={selected}
            onValueChange={(next) => {
              setSelected(next)
              onValueChange(next)
            }}
            virtualized
            onItemHighlighted={(val, details) => {
              highlights.push({ value: val, details })
            }}
          >
            <FacetedFilterTrigger data-testid="flat-trigger" />
            <FacetedFilterContent className="w-72">
              <FacetedFilterInput
                data-testid="flat-input"
                placeholder="Search 1,200 options..."
              />
              <VirtualListBody pageSize={10} />
              <FacetedFilterEmpty>No matching option.</FacetedFilterEmpty>
            </FacetedFilterContent>
          </FacetedFilter>
        </main>
      )
    }

    await render(<Harness />)
    await userEvent.click(page.getByTestId("flat-trigger"))
    await nextFrames(4)

    const viewport = document.querySelector<HTMLElement>(
      '[data-testid="virtual-viewport"]',
    )!
    const list = document.querySelector<HTMLElement>(
      '[data-testid="virtual-list"]',
    )!
    const input = document.querySelector<HTMLInputElement>(
      '[data-testid="flat-input"]',
    )!

    // Single scroll container (no nested viewport inside listbox).
    expect(
      document.querySelectorAll('[data-slot="faceted-filter-viewport"]').length,
    ).toBe(1)

    // Bounded DOM count (far fewer than 1,200 items mounted) and accurate ARIA.
    const initialOptions = list.querySelectorAll<HTMLElement>('[role="option"]')
    expect(initialOptions.length).toBeGreaterThan(5)
    expect(initialOptions.length).toBeLessThan(40)
    expect(initialOptions[0]?.getAttribute("aria-setsize")).toBe("1200")
    expect(initialOptions[0]?.getAttribute("aria-posinset")).toBe("1")
    expect(getComputedStyle(initialOptions[0]!).contentVisibility).not.toBe(
      "auto",
    )

    // Portal axe audit in open virtualized state.
    const openAxe = await runPortalAxe(
      document.querySelector('[data-faceted-filter-part="content"]')!,
    )
    expect(openAxe.violations).toEqual([])

    // Pointer hover must NOT trigger programmatic scroll.
    const scrollBeforeHover = viewport.scrollTop
    const thirdOption = initialOptions[2]!
    await userEvent.hover(thirdOption)
    await nextFrames(3)
    expect(viewport.scrollTop).toBe(scrollBeforeHover)

    // Focus input, press End (empty query) -> jumps off-window to index 1199, mounts & selects on Enter.
    input.focus()
    await nextFrames(2)
    await userEvent.keyboard("{End}")
    await nextFrames(5)

    expect(viewport.scrollTop).toBeGreaterThan(20000)
    const lastOption = list.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="1199"]',
    )
    expect(lastOption).not.toBeNull()
    expect(lastOption?.hasAttribute("data-highlighted")).toBe(true)

    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["opt-1199"])

    // Home jumps back to index 0.
    await userEvent.keyboard("{Home}")
    await nextFrames(5)
    expect(viewport.scrollTop).toBe(0)
    const firstOption = list.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="0"]',
    )
    expect(firstOption).not.toBeNull()
    expect(firstOption?.hasAttribute("data-highlighted")).toBe(true)

    // ArrowUp wrap-around from 0 jumps to 1199 and mounts it.
    await userEvent.keyboard("{ArrowUp}")
    await nextFrames(5)
    expect(viewport.scrollTop).toBeGreaterThan(20000)
    const wrappedLast = list.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="1199"]',
    )
    expect(wrappedLast).not.toBeNull()
    expect(wrappedLast?.hasAttribute("data-highlighted")).toBe(true)

    // Jump back to 0 and test PageDown / PageUp without scrolling host window!
    await userEvent.keyboard("{Home}")
    await nextFrames(5)
    expect(window.scrollY).toBe(0)

    await userEvent.keyboard("{PageDown}")
    await nextFrames(5)
    expect(window.scrollY).toBe(0)
    const pagedOption = list.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="10"]',
    )
    expect(pagedOption).not.toBeNull()
    expect(pagedOption?.hasAttribute("data-highlighted")).toBe(true)

    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["opt-1199", "opt-10"])

    await userEvent.keyboard("{PageUp}")
    await nextFrames(5)
    expect(window.scrollY).toBe(0)
    const pagedBackOption = list.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="0"]',
    )
    expect(pagedBackOption?.hasAttribute("data-highlighted")).toBe(true)

    // Scroll deep, then type a query -> scrollTop resets to 0 & aria-setsize updates to filtered count (10)!
    await userEvent.keyboard("{End}")
    await nextFrames(5)
    expect(viewport.scrollTop).toBeGreaterThan(20000)

    await userEvent.type(input, "Option 099")
    await nextFrames(5)
    expect(viewport.scrollTop).toBe(0)

    const filteredOptions =
      list.querySelectorAll<HTMLElement>('[role="option"]')
    expect(filteredOptions.length).toBe(10)
    expect(filteredOptions[0]?.getAttribute("aria-setsize")).toBe("10")
    expect(filteredOptions[0]?.getAttribute("aria-posinset")).toBe("1")
  })

  it("Scenario 1b: virtualizes 1,000 grouped items with role=presentation headers, flat leafIndex, searchless virtualized typeahead, and zero axe violations", async () => {
    const onValueChange = vi.fn()

    function GroupedHarness() {
      const [selected, setSelected] = useState<string[]>([])
      return (
        <main className="min-h-[2000px] p-6">
          <FacetedFilterInline
            title="Large Grouped"
            items={GROUPED_1000}
            value={selected}
            onValueChange={(next) => {
              setSelected(next)
              onValueChange(next)
            }}
            virtualized
            className="w-72"
          >
            <VirtualListBody
              estimateItemHeight={32}
              estimateGroupHeight={28}
              pageSize={12}
            />
          </FacetedFilterInline>
        </main>
      )
    }

    const { container } = await render(<GroupedHarness />)
    await nextFrames(4)

    const viewport = container.querySelector<HTMLElement>(
      '[data-testid="virtual-viewport"]',
    )!
    const list = container.querySelector<HTMLElement>(
      '[data-testid="virtual-list"]',
    )!

    // Searchless listbox is focusable (tabIndex=0) and group labels have role="presentation".
    expect(list.getAttribute("tabindex")).toBe("0")
    const groupLabels = list.querySelectorAll<HTMLElement>(
      '[data-slot="faceted-filter-group-label"]',
    )
    expect(groupLabels.length).toBeGreaterThan(0)
    for (const label of groupLabels) {
      expect(label.getAttribute("role")).toBe("presentation")
    }

    // First leaf option has flat index 0 and aria-setsize="1000".
    const firstOpt = list.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="0"]',
    )
    expect(firstOpt?.getAttribute("aria-setsize")).toBe("1000")
    expect(firstOpt?.getAttribute("aria-posinset")).toBe("1")

    // Zero axe violations on grouped virtualized listbox!
    const axeResult = await runAxe(container)
    expect(axeResult.violations).toEqual([])

    // Focus searchless listbox and use off-window virtualized typeahead ("zulu")!
    list.focus()
    await nextFrames(2)
    await userEvent.keyboard("zulu")
    await nextFrames(6)

    // Zulu Target is leaf index 998 (second to last item in 20th group), far off-window!
    expect(viewport.scrollTop).toBeGreaterThan(15000)
    const zuluOption = list.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="998"]',
    )
    expect(zuluOption).not.toBeNull()
    expect(zuluOption?.textContent).toContain("Zulu Target")
    expect(zuluOption?.hasAttribute("data-highlighted")).toBe(true)

    // Pressing Enter immediately toggles the off-window typeahead match!
    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["zulu-target"])

    // Home & PageDown in searchless mode without scrolling host page.
    await userEvent.keyboard("{Home}")
    await nextFrames(5)
    // Leaf 0 sits immediately below Group 00's 28px header row.
    expect(viewport.scrollTop).toBeLessThanOrEqual(28)
    const homeOpt = list.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="0"]',
    )
    expect(homeOpt?.hasAttribute("data-highlighted")).toBe(true)
    await userEvent.keyboard("{PageDown}")
    await nextFrames(5)
    expect(window.scrollY).toBe(0)
    const pageDownOpt = list.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="12"]',
    )
    expect(pageDownOpt?.hasAttribute("data-highlighted")).toBe(true)
  })

  it("Scenario 2: mode='load-more' focus transfer, touch target, SelectAll hiding, pointer non-stealing, and axe", async () => {
    const onValueChange = vi.fn()

    const loadGate: { hold: boolean; resolve: (() => void) | null } = {
      hold: false,
      resolve: null,
    }

    function LoadMoreHarness({
      emptyFinalPage = false,
    }: {
      readonly emptyFinalPage?: boolean
    }) {
      const [pages, setPages] = useState<readonly (readonly FacetOption[])[]>(
        () => [buildFlatOptions(25, 0)],
      )
      const [hasMore, setHasMore] = useState(true)
      const [isLoadingMore, setIsLoadingMore] = useState(false)
      const [selected, setSelected] = useState<string[]>([])

      const merged = mergeFacetPages(pages)

      const handleLoadMore = useCallback(() => {
        setIsLoadingMore(true)
        const finishLoad = () => {
          setPages((prev) => {
            if (emptyFinalPage && prev.length >= 2) {
              setHasMore(false)
              setIsLoadingMore(false)
              return prev
            }
            const nextOffset = prev.length * 25
            const next = [...prev, buildFlatOptions(25, nextOffset)]
            if (!emptyFinalPage && next.length >= 3) {
              setHasMore(false)
            }
            setIsLoadingMore(false)
            return next
          })
        }
        if (loadGate.hold) {
          loadGate.resolve = () => {
            loadGate.resolve = null
            finishLoad()
          }
          return
        }
        setTimeout(finishLoad, 0)
      }, [emptyFinalPage])

      return (
        <main className="p-6">
          <FacetedFilterInline
            title="Paginated"
            items={merged}
            filter={null}
            value={selected}
            onValueChange={(next) => {
              setSelected(next)
              onValueChange(next)
            }}
            hasMore={hasMore}
            isLoadingMore={isLoadingMore}
            onLoadMore={handleLoadMore}
            className="w-72"
          >
            <FacetedFilterInput data-testid="lm-input" />
            <FacetedFilterSelectAll data-testid="lm-select-all" />
            <FacetedFilterViewport className="max-h-60">
              <FacetedFilterList data-testid="lm-list">
                {merged.map((item, idx) => (
                  <FacetedFilterItem
                    key={item.value}
                    value={item.value}
                    index={idx}
                  >
                    {item.label}
                  </FacetedFilterItem>
                ))}
              </FacetedFilterList>
              <FacetedFilterLoadMore />
            </FacetedFilterViewport>
          </FacetedFilterInline>
        </main>
      )
    }

    const { container, rerender } = await render(
      <LoadMoreHarness emptyFinalPage={false} />,
    )
    await nextFrames(3)

    // SelectAll is hidden while hasMore === true.
    expect(container.querySelector('[data-testid="lm-select-all"]')).toBeNull()

    // Single viewport container and LoadMore strictly outside role="listbox".
    expect(
      container.querySelectorAll('[data-slot="faceted-filter-viewport"]')
        .length,
    ).toBe(1)
    const listbox = container.querySelector('[role="listbox"]')!
    const loadMoreContainer = container.querySelector(
      '[data-slot="faceted-filter-load-more"]',
    )!
    expect(listbox.contains(loadMoreContainer)).toBe(false)

    // LoadMore button gates 44px touch target to coarse pointer / adapted Surfaces (not desktop fine pointer).
    const loadMoreBtn = container.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-load-more-button"]',
    )!
    expect(loadMoreBtn.className).toContain("any-pointer-coarse:min-h-11")
    expect(loadMoreBtn.className.split(/\s+/)).not.toContain("min-h-11")

    // Axe audit before loading.
    expect((await runAxe(container)).violations).toEqual([])

    // Keyboard activation on Load more button!
    loadGate.hold = true
    loadMoreBtn.focus()
    expect(document.activeElement).toBe(loadMoreBtn)
    await userEvent.keyboard("{Enter}")
    await vi.waitFor(() => {
      expect(loadGate.resolve).not.toBeNull()
    })
    await nextFrames(1)

    // Remains mounted, disabled, and aria-busy="true" with stock Spinner (no nested role="status") while loading.
    expect(loadMoreBtn.isConnected).toBe(true)
    expect(loadMoreBtn.disabled).toBe(true)
    expect(loadMoreBtn.getAttribute("aria-busy")).toBe("true")
    const loadMoreSpinner = loadMoreBtn.querySelector('[data-slot="spinner"]')
    expect(loadMoreSpinner).not.toBeNull()
    expect(loadMoreSpinner?.getAttribute("role")).toBeNull()
    expect(loadMoreSpinner?.getAttribute("aria-hidden")).toBe("true")

    loadGate.hold = false
    loadGate.resolve?.()

    // Wait for page 2 arrival (options 25..49).
    await vi.waitFor(() => {
      expect(container.querySelectorAll('[role="option"]').length).toBe(50)
    })
    await nextFrames(5)

    // Focus transferred to combobox input and active highlight moved to firstNewIndex (25)!
    const input = container.querySelector<HTMLInputElement>(
      '[data-testid="lm-input"]',
    )!
    expect(document.activeElement).toBe(input)
    const firstNewOption = container.querySelector<HTMLElement>(
      '[role="option"][data-faceted-filter-index="25"]',
    )
    const activeHighlighted = container.querySelector<HTMLElement>(
      '[role="option"][data-highlighted]',
    )
    expect({
      activedescendant: input.getAttribute("aria-activedescendant"),
      highlightedIndex: activeHighlighted?.getAttribute(
        "data-faceted-filter-index",
      ),
      firstNewHighlighted: firstNewOption?.hasAttribute("data-highlighted"),
    }).toEqual({
      activedescendant: firstNewOption?.id,
      highlightedIndex: "25",
      firstNewHighlighted: true,
    })

    // Pressing Enter selects option 25 immediately!
    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["opt-25"])

    // Pointer click on Load more MUST NOT steal focus to input/list!
    const loadMoreBtnPage2 = container.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-load-more-button"]',
    )!
    await userEvent.click(loadMoreBtnPage2)
    await vi.waitFor(() => {
      expect(container.querySelectorAll('[role="option"]').length).toBe(75)
    })
    await nextFrames(4)
    expect(document.activeElement).not.toBe(input)
    // SelectAll now appears once hasMore === false!
    expect(
      container.querySelector('[data-testid="lm-select-all"]'),
    ).not.toBeNull()
    expect((await runAxe(container)).violations).toEqual([])

    // Verify empty last-page fallback: focus moves to listRef ?? inputRef, NEVER document.body!
    await rerender(<LoadMoreHarness key="empty-last" emptyFinalPage={true} />)
    await nextFrames(3)

    // Load page 2 via pointer first so we're at 2 pages (50 items), then keyboard-trigger empty final page.
    await userEvent.click(
      container.querySelector<HTMLButtonElement>(
        '[data-slot="faceted-filter-load-more-button"]',
      )!,
    )
    await vi.waitFor(() => {
      expect(container.querySelectorAll('[role="option"]').length).toBe(50)
    })
    await nextFrames(3)

    const finalBtn = container.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-load-more-button"]',
    )!
    finalBtn.focus()
    await userEvent.keyboard("{Enter}")
    await vi.waitFor(() => {
      expect(
        container.querySelector('[data-slot="faceted-filter-load-more"]'),
      ).toBeNull()
    })
    await nextFrames(3)
    const fallbackList = container.querySelector('[data-testid="lm-list"]')
    const fallbackInput = container.querySelector('[data-testid="lm-input"]')
    expect(document.activeElement).not.toBe(document.body)
    expect(
      document.activeElement === fallbackList ||
        document.activeElement === fallbackInput,
    ).toBe(true)
  })

  it("Scenario 3a: non-virtualized infinite pagination auto-loads, enforces anti-loop lock, handles missing viewport, and recovers via Retry", async () => {
    const onLoadMoreSpy = vi.fn()
    const onRetryLoadMoreSpy = vi.fn()
    const onValueChange = vi.fn()

    function InfiniteNonVirtualHarness({
      failPage2Once = true,
      stallWithoutNewItems = false,
    }: {
      readonly failPage2Once?: boolean
      readonly stallWithoutNewItems?: boolean
    }) {
      const [items, setItems] = useState<readonly FacetOption[]>(() =>
        buildFlatOptions(25, 0),
      )
      const [hasMore, setHasMore] = useState(true)
      const [isLoadingMore, setIsLoadingMore] = useState(false)
      const [loadMoreError, setLoadMoreError] = useState<Error | null>(null)
      const [failedOnce, setFailedOnce] = useState(false)
      const [selected, setSelected] = useState<string[]>([])

      const loadNext = useCallback(
        (isRetry: boolean) => {
          if (isRetry) {
            onRetryLoadMoreSpy()
          } else {
            onLoadMoreSpy()
          }
          setIsLoadingMore(true)
          setLoadMoreError(null)
          setTimeout(() => {
            if (failPage2Once && !failedOnce && !isRetry) {
              setFailedOnce(true)
              setLoadMoreError(new Error("Page 2 network error"))
              setIsLoadingMore(false)
              return
            }
            if (stallWithoutNewItems) {
              setIsLoadingMore(false)
              return
            }
            setItems((prev) => [...prev, ...buildFlatOptions(25, prev.length)])
            setHasMore(false)
            setIsLoadingMore(false)
          }, 30)
        },
        [failPage2Once, failedOnce, stallWithoutNewItems],
      )

      return (
        <main className="p-6">
          <FacetedFilterInline
            title="Infinite List"
            items={items}
            filter={null}
            value={selected}
            onValueChange={(next) => {
              setSelected(next)
              onValueChange(next)
            }}
            hasMore={hasMore}
            isLoadingMore={isLoadingMore}
            loadMoreError={loadMoreError}
            onLoadMore={() => loadNext(false)}
            onRetryLoadMore={() => loadNext(true)}
            className="w-72"
          >
            <FacetedFilterViewport
              data-testid="inf-viewport"
              className="h-52 max-h-52"
            >
              <FacetedFilterList>
                {items.map((item, idx) => (
                  <FacetedFilterItem
                    key={item.value}
                    value={item.value}
                    index={idx}
                  >
                    {item.label}
                  </FacetedFilterItem>
                ))}
              </FacetedFilterList>
              <FacetedFilterLoadMore mode="infinite" rootMargin="40px 0px" />
            </FacetedFilterViewport>
          </FacetedFilterInline>
        </main>
      )
    }

    const { container, rerender } = await render(
      <InfiniteNonVirtualHarness failPage2Once={true} />,
    )
    await nextFrames(4)

    const viewport = container.querySelector<HTMLElement>(
      '[data-testid="inf-viewport"]',
    )!
    expect(onLoadMoreSpy).toHaveBeenCalledTimes(0)

    // Scroll to bottom -> IntersectionObserver triggers page 2 (which fails once).
    viewport.scrollTop = viewport.scrollHeight
    await vi.waitFor(() => {
      expect(
        container.querySelector('[data-slot="faceted-filter-load-more-error"]'),
      ).not.toBeNull()
    })
    expect(onLoadMoreSpy).toHaveBeenCalledTimes(1)

    // Non-destructive: all 25 page-1 options stay mounted and selectable!
    expect(container.querySelectorAll('[role="option"]').length).toBe(25)
    await userEvent.click(container.querySelectorAll('[role="option"]')[0]!)
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["opt-0"])

    // Polite aria-live announcement present once (core live region only, no duplicate role="status" on error <p>) & axe-clean in error state!
    const loadMoreErrorEl = container.querySelector(
      '[data-slot="faceted-filter-load-more-error"]',
    )
    expect(loadMoreErrorEl?.getAttribute("role")).toBeNull()
    expect(loadMoreErrorEl?.getAttribute("aria-live")).toBeNull()
    const liveRegion = container.querySelector(
      '[data-slot="faceted-filter-live-region"]',
    )
    expect(liveRegion?.textContent).toContain("Failed to load more options")
    expect((await runAxe(container)).violations).toEqual([])

    // Scrolling again while loadMoreError is active MUST NOT auto-trigger!
    viewport.scrollTop = 0
    await nextFrames(3)
    viewport.scrollTop = viewport.scrollHeight
    await nextFrames(5)
    expect(onLoadMoreSpy).toHaveBeenCalledTimes(1)

    // Clicking Retry invokes onRetryLoadMore and loads page 2 (50 items total)!
    const retryBtn = container.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-load-more-retry"]',
    )!
    await userEvent.click(retryBtn)
    await vi.waitFor(() => {
      expect(container.querySelectorAll('[role="option"]').length).toBe(50)
    })
    expect(onRetryLoadMoreSpy).toHaveBeenCalledTimes(1)
    expect((await runAxe(container)).violations).toEqual([])

    // Anti-loop lock test: server returns 0 new items with hasMore=true -> only 1 call!
    onLoadMoreSpy.mockClear()
    await rerender(
      <InfiniteNonVirtualHarness
        key="anti-loop"
        failPage2Once={false}
        stallWithoutNewItems={true}
      />,
    )
    await nextFrames(4)
    const loopViewport = container.querySelector<HTMLElement>(
      '[data-testid="inf-viewport"]',
    )!
    loopViewport.scrollTop = loopViewport.scrollHeight
    await vi.waitFor(() => {
      expect(onLoadMoreSpy).toHaveBeenCalledTimes(1)
    })
    await expect
      .poll(() =>
        container
          .querySelector('[data-slot="faceted-filter-load-more"]')
          ?.getAttribute("data-status"),
      )
      .toBe("idle")
    await nextFrames(2)
    // Scroll away and back to bottom with same (loadedCount=25, inputValue="") -> MUST NOT re-trigger!
    loopViewport.scrollTop = 0
    await nextFrames(3)
    loopViewport.scrollTop = loopViewport.scrollHeight
    await nextFrames(5)
    expect(onLoadMoreSpy).toHaveBeenCalledTimes(1)

    // Missing FacetedFilterViewport fallback + dev warning test!
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const missingVpLoadMore = vi.fn()
    await rerender(
      <main className="p-6">
        <FacetedFilterInline
          title="Missing Viewport"
          items={buildFlatOptions(10, 0)}
          hasMore
          onLoadMore={missingVpLoadMore}
          className="w-72"
        >
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
          <FacetedFilterLoadMore mode="infinite" />
        </FacetedFilterInline>
      </main>,
    )
    await nextFrames(3)

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("FacetedFilterViewport"),
    )
    const fallbackEl = container.querySelector(
      '[data-slot="faceted-filter-load-more"]',
    )
    expect(fallbackEl?.getAttribute("data-mode")).toBe("load-more")
    expect(missingVpLoadMore).not.toHaveBeenCalled()
    expect((await runAxe(container)).violations).toEqual([])
  })

  it("Scenario 3b: virtualized mode='infinite' triggers via virtual index threshold, enforces anti-loop lock, suspends on page-2 error, and recovers via Retry", async () => {
    const onLoadMoreSpy = vi.fn()

    function InfiniteVirtualHarness() {
      const [items, setItems] = useState<readonly FacetOption[]>(() =>
        buildFlatOptions(50, 0),
      )
      const [isLoadingMore, setIsLoadingMore] = useState(false)
      const [loadMoreError, setLoadMoreError] = useState<Error | null>(null)
      const [, setAttemptCount] = useState(0)

      const loadNext = useCallback(() => {
        onLoadMoreSpy()
        setIsLoadingMore(true)
        setLoadMoreError(null)
        setAttemptCount((prev) => {
          const nextAttempt = prev + 1
          setTimeout(() => {
            if (nextAttempt === 1) {
              // Page 2 fails once to prove error suspension + non-destructive Retry
              setLoadMoreError(new Error("Virtual page 2 failed"))
              setIsLoadingMore(false)
              return
            }
            if (nextAttempt === 2) {
              // Retry succeeds -> 100 items total
              setItems((current) => [
                ...current,
                ...buildFlatOptions(50, current.length),
              ])
              setIsLoadingMore(false)
              return
            }
            // Attempt 3: simulate buggy backend returning 0 new items with hasMore=true (anti-loop lock!)
            setIsLoadingMore(false)
          }, 30)
          return nextAttempt
        })
      }, [])

      return (
        <main className="p-6">
          <FacetedFilterInline
            title="Virtual Infinite"
            items={items}
            filter={null}
            virtualized
            hasMore
            isLoadingMore={isLoadingMore}
            loadMoreError={loadMoreError}
            onLoadMore={loadNext}
            className="w-72"
          >
            <VirtualListBody loadMoreMode="infinite" loadMoreThreshold={5} />
          </FacetedFilterInline>
        </main>
      )
    }

    const { container } = await render(<InfiniteVirtualHarness />)
    await nextFrames(4)

    const viewport = container.querySelector<HTMLElement>(
      '[data-testid="virtual-viewport"]',
    )!
    expect(onLoadMoreSpy).toHaveBeenCalledTimes(0)

    // Scroll near end of first 50 items (50 * 32 = 1600px, viewport 256px) -> crosses threshold!
    viewport.scrollTop = 1350
    viewport.dispatchEvent(new Event("scroll"))
    await vi.waitFor(() => {
      expect(
        container.querySelector('[data-slot="faceted-filter-load-more-error"]'),
      ).not.toBeNull()
    })
    expect(onLoadMoreSpy).toHaveBeenCalledTimes(1)

    // Auto-trigger stays suspended on further scroll while loadMoreError is set.
    viewport.scrollTop = 1400
    viewport.dispatchEvent(new Event("scroll"))
    await nextFrames(4)
    expect(onLoadMoreSpy).toHaveBeenCalledTimes(1)

    // Click Retry -> appends 50 more items (100 total, aria-setsize="-1" since totalCount unknown).
    await userEvent.click(
      container.querySelector<HTMLButtonElement>(
        '[data-slot="faceted-filter-load-more-retry"]',
      )!,
    )
    await vi.waitFor(() => {
      expect(viewport.scrollHeight).toBeGreaterThan(3000)
    })
    expect(onLoadMoreSpy).toHaveBeenCalledTimes(2)

    // Scroll to end of 100 items -> triggers attempt 3 which adds 0 items while hasMore=true.
    viewport.scrollTop = 3000
    viewport.dispatchEvent(new Event("scroll"))
    await vi.waitFor(() => {
      expect(onLoadMoreSpy).toHaveBeenCalledTimes(3)
    })
    await expect
      .poll(() =>
        container
          .querySelector('[data-slot="faceted-filter-load-more"]')
          ?.getAttribute("data-status"),
      )
      .toBe("idle")
    await nextFrames(2)

    // Scrolling again with same (loadedCount=100, inputValue="") MUST NOT loop!
    viewport.scrollTop = 2800
    viewport.dispatchEvent(new Event("scroll"))
    await nextFrames(3)
    viewport.scrollTop = 3050
    viewport.dispatchEvent(new Event("scroll"))
    await nextFrames(5)
    expect(onLoadMoreSpy).toHaveBeenCalledTimes(3)

    expect((await runAxe(container)).violations).toEqual([])
  })

  it("Scenario 3c: mode='infinite' with loadOnKeyboardNearEnd preloads when keyboard navigation nears the end", async () => {
    const onLoadMoreSpy = vi.fn()

    function KeyboardNearEndHarness() {
      const [items, setItems] = useState<readonly FacetOption[]>(() =>
        buildFlatOptions(8, 0),
      )
      const [hasMore, setHasMore] = useState(true)

      const loadNext = useCallback(() => {
        onLoadMoreSpy()
        setItems((prev) => [...prev, ...buildFlatOptions(8, prev.length)])
        setHasMore(false)
      }, [])

      return (
        <main className="p-6">
          <FacetedFilterInline
            title="Keyboard Preload"
            items={items}
            filter={null}
            hasMore={hasMore}
            onLoadMore={loadNext}
            className="w-72"
          >
            <FacetedFilterInput data-testid="kb-input" />
            <FacetedFilterViewport className="max-h-64">
              <FacetedFilterList>
                {items.map((item, idx) => (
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
                threshold={3}
                loadOnKeyboardNearEnd
              />
            </FacetedFilterViewport>
          </FacetedFilterInline>
        </main>
      )
    }

    const { container } = await render(<KeyboardNearEndHarness />)
    await nextFrames(3)

    const input = container.querySelector<HTMLInputElement>(
      '[data-testid="kb-input"]',
    )!
    input.focus()
    await nextFrames(2)

    // Move keyboard highlight from index 0 down to index 5 (8 - 3 = 5 -> crosses threshold!).
    for (let step = 0; step < 6; step += 1) {
      await userEvent.keyboard("{ArrowDown}")
    }
    await vi.waitFor(() => {
      expect(onLoadMoreSpy).toHaveBeenCalledTimes(1)
      expect(container.querySelectorAll('[role="option"]').length).toBe(16)
    })
  })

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
