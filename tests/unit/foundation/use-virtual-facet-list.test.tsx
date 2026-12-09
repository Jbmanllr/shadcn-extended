import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  useVirtualFacetList,
  type UseVirtualFacetListOptions,
  type UseVirtualFacetListResult,
  type VirtualFacetAlign,
  type VirtualFacetRowEntry,
} from "@/hooks/use-virtual-facet-list"
import {
  createFacetItems,
  type FacetGroup,
  type FacetOption,
} from "@/lib/facet-items"

function makeFlatOptions(count: number): readonly FacetOption<string>[] {
  return Array.from({ length: count }, (_, index) => ({
    value: `opt-${index}`,
    label: `Option ${index}`,
  }))
}

function makeGroupedOptions(
  groupCount: number,
  itemsPerGroup: number,
): readonly FacetGroup<FacetOption<string>>[] {
  return Array.from({ length: groupCount }, (_, groupIndex) => ({
    value: `group-${groupIndex}`,
    label: `Group ${groupIndex}`,
    items: Array.from({ length: itemsPerGroup }, (_, itemIndex) => {
      const flatIndex = groupIndex * itemsPerGroup + itemIndex
      return {
        value: `g${groupIndex}-item-${itemIndex}`,
        label: `Item ${flatIndex}`,
      }
    }),
  }))
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("useVirtualFacetList SSR and imperative scroll contract", () => {
  function VirtualFacetProbe({
    options,
    onResult,
  }: {
    readonly options: UseVirtualFacetListOptions<FacetOption<string>>
    readonly onResult?: (
      result: UseVirtualFacetListResult<FacetOption<string>>,
    ) => void
  }) {
    const result = useVirtualFacetList(options)
    onResult?.(result)

    return (
      <div
        data-total-size={result.totalSize}
        data-leaf-count={result.model.leafCount}
        data-row-count={result.virtualRows.length}
        data-last-leaf={result.lastRenderedLeafIndex}
        data-grouped={String(result.model.isGrouped)}
      >
        {result.virtualRows.map((entry) => (
          <div
            key={entry.key}
            data-key={entry.key}
            data-start={entry.start}
            data-size={entry.size}
          >
            {entry.row.kind === "group"
              ? String(entry.row.label ?? "")
              : entry.row.item.label}
          </div>
        ))}
      </div>
    )
  }

  it("renders deterministically during SSR without window or ResizeObserver for flat, grouped, and collection inputs", () => {
    expect(typeof window).toBe("undefined")
    expect(typeof ResizeObserver).toBe("undefined")

    const flatItems = makeFlatOptions(1_000)
    const flatHtml1 = renderToString(
      <VirtualFacetProbe
        options={{
          items: flatItems,
          getScrollElement: () => null,
          estimateItemHeight: 32,
          initialViewportHeight: 160,
        }}
      />,
    )
    const flatHtml2 = renderToString(
      <VirtualFacetProbe
        options={{
          items: flatItems,
          getScrollElement: () => null,
          estimateItemHeight: 32,
          initialViewportHeight: 160,
        }}
      />,
    )

    expect(flatHtml1).toBe(flatHtml2)
    expect(flatHtml1).toContain('data-total-size="32000"')
    expect(flatHtml1).toContain('data-leaf-count="1000"')
    expect(flatHtml1).toContain('data-row-count="13"')
    expect(flatHtml1).toContain('data-last-leaf="12"')
    expect(flatHtml1).toContain('data-grouped="false"')
    expect(flatHtml1).toContain('data-key="item:opt-0"')
    expect(flatHtml1).toContain('data-key="item:opt-12"')
    expect(flatHtml1).not.toContain('data-key="item:opt-13"')

    const groupedCollection = createFacetItems(makeGroupedOptions(50, 4))
    const groupedHtml = renderToString(
      <VirtualFacetProbe
        options={{
          items: groupedCollection,
          getScrollElement: () => null,
          estimateItemHeight: 36,
          overscan: 2,
          initialViewportHeight: 100,
        }}
      />,
    )
    expect(groupedHtml).toContain('data-total-size="8600"')
    expect(groupedHtml).toContain('data-leaf-count="200"')
    expect(groupedHtml).toContain('data-row-count="5"')
    expect(groupedHtml).toContain('data-last-leaf="3"')
    expect(groupedHtml).toContain('data-grouped="true"')
    expect(groupedHtml).toContain('data-key="group:group-0"')
    expect(groupedHtml).toContain('data-size="28"')
    expect(groupedHtml).toContain('data-size="36"')
  })

  it("handles scrollToIndex and scrollToOffset safely on null elements and clamps scrollTop on scrollable elements", () => {
    let nullResult: UseVirtualFacetListResult<FacetOption<string>> | undefined
    renderToString(
      <VirtualFacetProbe
        options={{
          items: makeFlatOptions(100),
          getScrollElement: () => null,
          estimateItemHeight: 32,
        }}
        onResult={(res) => {
          nullResult = res
        }}
      />,
    )

    expect(nullResult).toBeDefined()
    expect(() => nullResult?.scrollToOffset(500)).not.toThrow()
    expect(() => nullResult?.scrollToIndex(50, "center")).not.toThrow()
    expect(() => nullResult?.scrollToIndex(-1, "auto")).not.toThrow()

    const fakeElement = {
      scrollTop: 0,
      clientHeight: 200,
    } as unknown as HTMLElement

    let activeResult: UseVirtualFacetListResult<FacetOption<string>> | undefined
    renderToString(
      <VirtualFacetProbe
        options={{
          items: makeGroupedOptions(10, 2),
          getScrollElement: () => fakeElement,
          estimateItemHeight: 36,
          estimateGroupHeight: 28,
        }}
        onResult={(res) => {
          activeResult = res
        }}
      />,
    )

    activeResult?.scrollToIndex(10, "start")
    expect(fakeElement.scrollTop).toBe(528)

    activeResult?.scrollToIndex(10, "center")
    expect(fakeElement.scrollTop).toBe(446)

    activeResult?.scrollToIndex(10, "end")
    expect(fakeElement.scrollTop).toBe(364)

    activeResult?.scrollToIndex(10, "auto")
    expect(fakeElement.scrollTop).toBe(364)

    activeResult?.scrollToIndex(-1, "start")
    activeResult?.scrollToIndex(999, "start")
    expect(fakeElement.scrollTop).toBe(364)

    activeResult?.scrollToOffset(9999)
    expect(fakeElement.scrollTop).toBe(800)
    activeResult?.scrollToOffset(-50)
    expect(fakeElement.scrollTop).toBe(0)
    activeResult?.scrollToOffset(Number.NaN)
    expect(fakeElement.scrollTop).toBe(0)
  })

  it("falls back safely to default heights with dev warnings on non-positive or non-finite estimates", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const html = renderToString(
      <VirtualFacetProbe
        options={{
          items: makeGroupedOptions(1, 2),
          getScrollElement: () => null,
          estimateItemHeight: 0,
          estimateGroupHeight: Number.NaN,
        }}
      />,
    )

    expect(html).toContain('data-total-size="92"')
    expect(warnSpy).toHaveBeenCalledTimes(2)

    renderToString(
      <VirtualFacetProbe
        options={{
          items: makeGroupedOptions(1, 2),
          getScrollElement: () => null,
          estimateItemHeight: 0,
          estimateGroupHeight: Number.NaN,
        }}
      />,
    )
    expect(warnSpy).toHaveBeenCalledTimes(2)
  })

  it("tracks the latest scroll element through a stable getScrollElement callback when the target element swaps (astra:F14)", () => {
    const firstEl = {
      scrollTop: 0,
      clientHeight: 160,
    } as unknown as HTMLElement
    const secondEl = {
      scrollTop: 0,
      clientHeight: 160,
    } as unknown as HTMLElement
    let currentEl: HTMLElement | null = firstEl
    const stableGetScrollElement = () => currentEl

    let captured: UseVirtualFacetListResult<FacetOption<string>> | undefined
    renderToString(
      <VirtualFacetProbe
        options={{
          items: makeFlatOptions(100),
          getScrollElement: stableGetScrollElement,
          estimateItemHeight: 32,
        }}
        onResult={(res) => {
          captured = res
        }}
      />,
    )

    captured?.scrollToIndex(20, "start")
    expect(firstEl.scrollTop).toBe(640)
    expect(secondEl.scrollTop).toBe(0)

    // Swap underlying element behind the exact same getScrollElement reference
    currentEl = secondEl
    captured?.scrollToIndex(10, "start")
    expect(firstEl.scrollTop).toBe(640)
    expect(secondEl.scrollTop).toBe(320)
  })
})

export type _VirtualFacetContractSmoke = [
  VirtualFacetAlign,
  VirtualFacetRowEntry<FacetOption<string>>,
  UseVirtualFacetListOptions<FacetOption<string>>,
  UseVirtualFacetListResult<FacetOption<string>>,
  typeof renderToString,
]
