import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest"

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
  function renderVirtualFacetSsr(
    options: UseVirtualFacetListOptions<FacetOption<string>>,
  ): {
    readonly html: string
    readonly result: UseVirtualFacetListResult<FacetOption<string>>
  } {
    let captured: UseVirtualFacetListResult<FacetOption<string>> | undefined
    function VirtualFacetProbe() {
      const result = useVirtualFacetList(options)
      expectTypeOf(result.virtualRows).items.toEqualTypeOf<
        VirtualFacetRowEntry<FacetOption<string>>
      >()
      expectTypeOf(result.scrollToIndex)
        .parameter(1)
        .toEqualTypeOf<VirtualFacetAlign | undefined>()
      captured = result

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
    const html = renderToString(<VirtualFacetProbe />)
    return { html, result: captured! }
  }

  it("renders deterministically during SSR without window or ResizeObserver for flat, grouped, and collection inputs", () => {
    expect(typeof window).toBe("undefined")
    expect(typeof ResizeObserver).toBe("undefined")

    const flatItems = makeFlatOptions(1_000)
    const { html: flatHtml1 } = renderVirtualFacetSsr({
      items: flatItems,
      getScrollElement: () => null,
      estimateItemHeight: 32,
      initialViewportHeight: 160,
    })
    const { html: flatHtml2 } = renderVirtualFacetSsr({
      items: flatItems,
      getScrollElement: () => null,
      estimateItemHeight: 32,
      initialViewportHeight: 160,
    })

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
    const { html: groupedHtml } = renderVirtualFacetSsr({
      items: groupedCollection,
      getScrollElement: () => null,
      estimateItemHeight: 36,
      overscan: 2,
      initialViewportHeight: 100,
    })
    expect(groupedHtml).toContain('data-total-size="8600"')
    expect(groupedHtml).toContain('data-leaf-count="200"')
    expect(groupedHtml).toContain('data-row-count="5"')
    expect(groupedHtml).toContain('data-last-leaf="3"')
    expect(groupedHtml).toContain('data-grouped="true"')
    expect(groupedHtml).toContain('data-key="group:group-0"')
    expect(groupedHtml).toContain('data-size="28"')
    expect(groupedHtml).toContain('data-size="36"')
  })

  it("ignores scroll commands when there is no viewport during SSR", () => {
    const { result: nullResult } = renderVirtualFacetSsr({
      items: makeFlatOptions(100),
      getScrollElement: () => null,
      estimateItemHeight: 32,
    })

    expect(nullResult).toBeDefined()
    expect(nullResult?.totalSize).toBe(3200)
    expect(nullResult?.model.leafCount).toBe(100)
    expect(nullResult?.model.isGrouped).toBe(false)
    const initialKeys = nullResult?.virtualRows.map((row) => row.key)
    expect(initialKeys?.length).toBeGreaterThan(0)
    expect(() => nullResult?.scrollToOffset(500)).not.toThrow()
    expect(() => nullResult?.scrollToIndex(50, "center")).not.toThrow()
    expect(() => nullResult?.scrollToIndex(-1, "auto")).not.toThrow()
    expect(nullResult?.virtualRows.map((row) => row.key)).toEqual(initialKeys)
  })

  it("falls back safely to default heights with dev warnings on non-positive or non-finite estimates", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const { html } = renderVirtualFacetSsr({
      items: makeGroupedOptions(1, 2),
      getScrollElement: () => null,
      estimateItemHeight: 0,
      estimateGroupHeight: Number.NaN,
    })

    expect(html).toContain('data-total-size="92"')
    expect(warnSpy).toHaveBeenCalledTimes(2)

    renderVirtualFacetSsr({
      items: makeGroupedOptions(1, 2),
      getScrollElement: () => null,
      estimateItemHeight: 0,
      estimateGroupHeight: Number.NaN,
    })
    expect(warnSpy).toHaveBeenCalledTimes(2)
  })
})
