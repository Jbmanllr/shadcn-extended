import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  computeVirtualFacetWindow,
  createVirtualFacetLayout,
  resolveVirtualFacetScrollOffset,
  useVirtualFacetList,
  type UseVirtualFacetListOptions,
  type UseVirtualFacetListResult,
  type VirtualFacetAlign,
  type VirtualFacetRowEntry,
} from "@/hooks/use-virtual-facet-list"
import {
  createFacetItems,
  flattenFacetVirtualRows,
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

describe("createVirtualFacetLayout (prefix-sum height table)", () => {
  it("builds exact prefix sums for empty, uniform flat, and grouped distinct heights", () => {
    const emptyModel = flattenFacetVirtualRows([])
    const emptyLayout = createVirtualFacetLayout(emptyModel)
    expect(emptyLayout.rowCount).toBe(0)
    expect(emptyLayout.totalSize).toBe(0)
    expect(Array.from(emptyLayout.offsets)).toEqual([0])

    const flatModel = flattenFacetVirtualRows(makeFlatOptions(4))
    const flatLayout = createVirtualFacetLayout(flatModel, {
      estimateItemHeight: 36,
    })
    expect(flatLayout.rowCount).toBe(4)
    expect(flatLayout.totalSize).toBe(144)
    expect(Array.from(flatLayout.offsets)).toEqual([0, 36, 72, 108, 144])

    // 2 groups x (1 header @ 28 default + 2 items @ 40) = [0, 28, 68, 108, 136, 176, 216]
    const groupedModel = flattenFacetVirtualRows(makeGroupedOptions(2, 2))
    const groupedDefaultHeaderLayout = createVirtualFacetLayout(groupedModel, {
      estimateItemHeight: 40,
    })
    expect(groupedDefaultHeaderLayout.rowCount).toBe(6)
    expect(groupedDefaultHeaderLayout.totalSize).toBe(216)
    expect(Array.from(groupedDefaultHeaderLayout.offsets)).toEqual([
      0, 28, 68, 108, 136, 176, 216,
    ])

    // Custom group height (30) + custom item height (44)
    const customGroupedLayout = createVirtualFacetLayout(groupedModel, {
      estimateItemHeight: 44,
      estimateGroupHeight: 30,
    })
    expect(customGroupedLayout.totalSize).toBe(236)
    expect(Array.from(customGroupedLayout.offsets)).toEqual([
      0, 30, 74, 118, 148, 192, 236,
    ])

    // Unlabeled ungrouped section contributes zero group header row
    const mixedGroups: readonly FacetGroup<FacetOption<string>>[] = [
      {
        value: "__ungrouped__",
        items: [{ value: "a", label: "A" }],
      },
      {
        value: "named",
        label: "Named",
        items: [{ value: "b", label: "B" }],
      },
    ]
    const mixedLayout = createVirtualFacetLayout(
      flattenFacetVirtualRows(createFacetItems(mixedGroups)),
      { estimateItemHeight: 32 },
    )
    expect(Array.from(mixedLayout.offsets)).toEqual([0, 32, 60, 92])
    expect(mixedLayout.totalSize).toBe(92)
  })

  it("clamps non-positive or non-finite height estimates safely to defaults", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const groupedModel = flattenFacetVirtualRows(makeGroupedOptions(1, 2))

    const layout = createVirtualFacetLayout(groupedModel, {
      estimateItemHeight: 0,
      estimateGroupHeight: -10,
    })
    // Default item height = 32, default group height = 28 -> 28 + 32 + 32 = 92
    expect(Array.from(layout.offsets)).toEqual([0, 28, 60, 92])
    expect(layout.totalSize).toBe(92)
    expect(warnSpy).toHaveBeenCalled()

    const nanLayout = createVirtualFacetLayout(groupedModel, {
      estimateItemHeight: Number.NaN,
      estimateGroupHeight: Number.POSITIVE_INFINITY,
    })
    expect(Array.from(nanLayout.offsets)).toEqual([0, 28, 60, 92])
  })
})

describe("computeVirtualFacetWindow (O(log N) binary search, overscan, lastRenderedLeafIndex)", () => {
  it("handles empty lists and lists shorter than the viewport", () => {
    const emptyModel = flattenFacetVirtualRows([])
    const emptyLayout = createVirtualFacetLayout(emptyModel)
    const emptyWindow = computeVirtualFacetWindow(emptyModel, emptyLayout, {
      scrollOffset: 0,
      viewportHeight: 320,
      overscan: 8,
    })
    expect(emptyWindow.virtualRows).toEqual([])
    expect(emptyWindow.lastRenderedLeafIndex).toBe(-1)

    // 3 items @ 32px = 96px total < 320px viewport
    const shortModel = flattenFacetVirtualRows(makeFlatOptions(3))
    const shortLayout = createVirtualFacetLayout(shortModel, {
      estimateItemHeight: 32,
    })
    const shortWindow = computeVirtualFacetWindow(shortModel, shortLayout, {
      scrollOffset: 0,
      viewportHeight: 320,
      overscan: 8,
    })
    expect(shortWindow.virtualRows.map((entry) => entry.index)).toEqual([
      0, 1, 2,
    ])
    expect(shortWindow.virtualRows[0]).toMatchObject({
      key: "item:opt-0",
      index: 0,
      start: 0,
      size: 32,
      end: 32,
    })
    expect(shortWindow.virtualRows[2]).toMatchObject({
      key: "item:opt-2",
      index: 2,
      start: 64,
      size: 32,
      end: 96,
    })
    expect(shortWindow.lastRenderedLeafIndex).toBe(2)
  })

  it("computes exact pixel-boundary visible ranges and bounded overscan at top, middle, and bottom of a 50,000-row list", () => {
    const model = flattenFacetVirtualRows(makeFlatOptions(50_000))
    const layout = createVirtualFacetLayout(model, { estimateItemHeight: 32 })

    // Exact boundary: viewport 64px @ scrollOffset 0 -> rows 0, 1 visible; overscan 0
    const exactTop = computeVirtualFacetWindow(model, layout, {
      scrollOffset: 0,
      viewportHeight: 64,
      overscan: 0,
    })
    expect(exactTop.virtualRows.map((entry) => entry.index)).toEqual([0, 1])
    expect(exactTop.lastRenderedLeafIndex).toBe(1)

    // 1px past boundary: viewport 65px @ scrollOffset 0 -> row 2 enters by 1px
    const onePxPast = computeVirtualFacetWindow(model, layout, {
      scrollOffset: 0,
      viewportHeight: 65,
      overscan: 0,
    })
    expect(onePxPast.virtualRows.map((entry) => entry.index)).toEqual([0, 1, 2])

    // scrollOffset 31 -> row 0 still has 1px visible; scrollOffset 32 -> row 0 exits
    const at31 = computeVirtualFacetWindow(model, layout, {
      scrollOffset: 31,
      viewportHeight: 64,
      overscan: 0,
    })
    expect(at31.virtualRows.map((entry) => entry.index)).toEqual([0, 1, 2])

    const at32 = computeVirtualFacetWindow(model, layout, {
      scrollOffset: 32,
      viewportHeight: 64,
      overscan: 0,
    })
    expect(at32.virtualRows.map((entry) => entry.index)).toEqual([1, 2])

    // Default overscan (8) at top clamps start to 0 and extends end by +8
    const topDefaultOverscan = computeVirtualFacetWindow(model, layout, {
      scrollOffset: 0,
      viewportHeight: 160, // 5 rows: 0..4
    })
    expect(topDefaultOverscan.virtualRows[0]?.index).toBe(0)
    expect(topDefaultOverscan.virtualRows.at(-1)?.index).toBe(12) // 4 + 8
    expect(topDefaultOverscan.virtualRows).toHaveLength(13)
    expect(topDefaultOverscan.lastRenderedLeafIndex).toBe(12)

    // Middle of 50,000 rows: scrollOffset = 25_000 * 32 = 800_000, viewport = 160 (rows 25000..25004), overscan = 3
    const middle = computeVirtualFacetWindow(model, layout, {
      scrollOffset: 25_000 * 32,
      viewportHeight: 160,
      overscan: 3,
    })
    expect(middle.virtualRows[0]?.index).toBe(24_997)
    expect(middle.virtualRows.at(-1)?.index).toBe(25_007)
    expect(middle.virtualRows[0]?.start).toBe(24_997 * 32)
    expect(middle.lastRenderedLeafIndex).toBe(25_007)

    // Bottom: scrollOffset = totalSize - 160 -> rows 49995..49999, overscan 8 clamps end to 49999
    const bottom = computeVirtualFacetWindow(model, layout, {
      scrollOffset: layout.totalSize - 160,
      viewportHeight: 160,
      overscan: 8,
    })
    expect(bottom.virtualRows[0]?.index).toBe(49_987)
    expect(bottom.virtualRows.at(-1)?.index).toBe(49_999)
    expect(bottom.lastRenderedLeafIndex).toBe(49_999)

    // Negative / rubber-band overscroll clamps safely to [0, maxScrollOffset]
    const negativeScroll = computeVirtualFacetWindow(model, layout, {
      scrollOffset: -120,
      viewportHeight: 64,
      overscan: 0,
    })
    expect(negativeScroll.virtualRows.map((entry) => entry.index)).toEqual([
      0, 1,
    ])

    const pastBottomScroll = computeVirtualFacetWindow(model, layout, {
      scrollOffset: layout.totalSize + 500,
      viewportHeight: 64,
      overscan: 0,
    })
    expect(pastBottomScroll.virtualRows.map((entry) => entry.index)).toEqual([
      49_998, 49_999,
    ])

    // Negative overscan clamps to 0; non-finite falls back to default 8
    const negOverscan = computeVirtualFacetWindow(model, layout, {
      scrollOffset: 320,
      viewportHeight: 64,
      overscan: -5,
    })
    expect(negOverscan.virtualRows.map((entry) => entry.index)).toEqual([
      10, 11,
    ])

    const infOverscan = computeVirtualFacetWindow(model, layout, {
      scrollOffset: 320,
      viewportHeight: 64,
      overscan: Number.POSITIVE_INFINITY,
    })
    expect(infOverscan.virtualRows[0]?.index).toBe(2) // 10 - 8
    expect(infOverscan.virtualRows.at(-1)?.index).toBe(19) // 11 + 8
  })

  it("handles grouped mixed heights and computes lastRenderedLeafIndex even when the last rendered row is a group header", () => {
    // 3 groups x 2 items:
    // row 0: group-0 [0, 28)
    // row 1: leaf 0  [28, 64)
    // row 2: leaf 1  [64, 100)
    // row 3: group-1 [100, 128)
    // row 4: leaf 2  [128, 164)
    // row 5: leaf 3  [164, 200)
    // row 6: group-2 [200, 228)
    // row 7: leaf 4  [228, 264)
    // row 8: leaf 5  [264, 300)
    const model = flattenFacetVirtualRows(makeGroupedOptions(3, 2))
    const layout = createVirtualFacetLayout(model, {
      estimateItemHeight: 36,
      estimateGroupHeight: 28,
    })

    // Viewport [0, 110) with overscan 0 includes rows 0, 1, 2, 3 (last row is group-1 header!)
    const endsOnGroupHeader = computeVirtualFacetWindow(model, layout, {
      scrollOffset: 0,
      viewportHeight: 110,
      overscan: 0,
    })
    expect(endsOnGroupHeader.virtualRows.map((entry) => entry.index)).toEqual([
      0, 1, 2, 3,
    ])
    expect(endsOnGroupHeader.virtualRows.at(-1)?.row.kind).toBe("group")
    expect(endsOnGroupHeader.lastRenderedLeafIndex).toBe(1)

    // Viewport [0, 20) with overscan 0 includes ONLY row 0 (group-0 header) -> no leaf rendered
    const onlyGroupHeader = computeVirtualFacetWindow(model, layout, {
      scrollOffset: 0,
      viewportHeight: 20,
      overscan: 0,
    })
    expect(onlyGroupHeader.virtualRows.map((entry) => entry.index)).toEqual([0])
    expect(onlyGroupHeader.lastRenderedLeafIndex).toBe(-1)
  })
})

describe("resolveVirtualFacetScrollOffset (scrollToIndex alignments & bounds)", () => {
  it("resolves start, center, end, and auto alignments clamped to [0, maxScrollOffset]", () => {
    // 20 items @ 32px = 640px total; viewport = 160px; maxScrollOffset = 480px
    const model = flattenFacetVirtualRows(makeFlatOptions(20))
    const layout = createVirtualFacetLayout(model, { estimateItemHeight: 32 })

    // Item 10 occupies [320, 352)
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 10,
        align: "start",
        currentScrollOffset: 0,
        viewportHeight: 160,
      }),
    ).toBe(320)

    // center: 320 - (160 - 32) / 2 = 320 - 64 = 256
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 10,
        align: "center",
        currentScrollOffset: 0,
        viewportHeight: 160,
      }),
    ).toBe(256)

    // end: 352 - 160 = 192
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 10,
        align: "end",
        currentScrollOffset: 0,
        viewportHeight: 160,
      }),
    ).toBe(192)

    // auto: below viewport (scroll 0..160, item [320, 352)) -> aligns end (192)
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 10,
        align: "auto",
        currentScrollOffset: 0,
        viewportHeight: 160,
      }),
    ).toBe(192)

    // auto: already fully visible (scroll 200..360, item [320, 352)) -> stays at 200
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 10,
        align: "auto",
        currentScrollOffset: 200,
        viewportHeight: 160,
      }),
    ).toBe(200)

    // auto: above viewport (scroll 400..560, item [320, 352)) -> aligns start (320)
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 10,
        align: "auto",
        currentScrollOffset: 400,
        viewportHeight: 160,
      }),
    ).toBe(320)

    // auto: partially clipped at top (scroll 330, item [320, 352)) -> aligns start (320)
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 10,
        align: "auto",
        currentScrollOffset: 330,
        viewportHeight: 160,
      }),
    ).toBe(320)

    // Clamping near top and bottom
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 0,
        align: "center",
        currentScrollOffset: 200,
        viewportHeight: 160,
      }),
    ).toBe(0)

    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 19,
        align: "start",
        currentScrollOffset: 0,
        viewportHeight: 160,
      }),
    ).toBe(480) // clamped from 608 to maxScrollOffset (640 - 160)

    // Oversized row taller than viewport aligns to rowStart instead of hiding top
    const oversizedLayout = createVirtualFacetLayout(model, {
      estimateItemHeight: 200,
    })
    expect(
      resolveVirtualFacetScrollOffset(model, oversizedLayout, {
        leafIndex: 2, // [400, 600)
        align: "auto",
        currentScrollOffset: 0,
        viewportHeight: 120,
      }),
    ).toBe(400)
  })

  it("maps grouped leafIndex via model.leafToRow and returns null for out-of-bounds leaf indices", () => {
    // 4 groups x 3 items:
    // group-0 @ 0 [0,28), leaves 0..2 @ [28..136)
    // group-1 @ 4 [136,164), leaves 3..5 @ [164..272)
    // group-2 @ 8 [272,300), leaves 6..8 @ [300..408)
    // group-3 @ 12 [408,436), leaves 9..11 @ [436..544)
    const model = flattenFacetVirtualRows(makeGroupedOptions(4, 3))
    const layout = createVirtualFacetLayout(model, {
      estimateItemHeight: 36,
      estimateGroupHeight: 28,
    })

    // leafIndex 6 is at rowIndex 9, offset = 300, end = 336
    expect(model.leafToRow[6]).toBe(9)
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 6,
        align: "start",
        currentScrollOffset: 0,
        viewportHeight: 160,
      }),
    ).toBe(300)

    // Out-of-bounds / empty / non-finite indices return null
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: -1,
        align: "auto",
        currentScrollOffset: 0,
        viewportHeight: 160,
      }),
    ).toBeNull()
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: 12,
        align: "auto",
        currentScrollOffset: 0,
        viewportHeight: 160,
      }),
    ).toBeNull()
    expect(
      resolveVirtualFacetScrollOffset(model, layout, {
        leafIndex: Number.NaN,
        align: "auto",
        currentScrollOffset: 0,
        viewportHeight: 160,
      }),
    ).toBeNull()

    const emptyModel = flattenFacetVirtualRows([])
    const emptyLayout = createVirtualFacetLayout(emptyModel)
    expect(
      resolveVirtualFacetScrollOffset(emptyModel, emptyLayout, {
        leafIndex: 0,
        align: "start",
        currentScrollOffset: 0,
        viewportHeight: 160,
      }),
    ).toBeNull()
  })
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
          initialViewportHeight: 160, // 5 visible + 8 overscan = 13 rows (0..12)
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

    // Grouped FacetItemCollection input with distinct group header (28px default) and item (36px) heights
    const groupedCollection = createFacetItems(makeGroupedOptions(50, 4))
    const groupedHtml = renderToString(
      <VirtualFacetProbe
        options={{
          items: groupedCollection,
          getScrollElement: () => null,
          estimateItemHeight: 36,
          overscan: 2,
          initialViewportHeight: 100, // row 0 [0,28), row 1 [28,64), row 2 [64,100) + 2 overscan = rows 0..4
        }}
      />,
    )
    // 50 * (28 + 4 * 36) = 50 * 172 = 8600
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

    // Grouped list with fake scrollable element: 10 groups x 2 items
    // Each group = 28 + 2 * 36 = 100px; totalSize = 1000px; clientHeight = 200px; maxScrollOffset = 800px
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

    // leafIndex 10 is in group-5: 5 * 100 + 28 = 528..564
    activeResult?.scrollToIndex(10, "start")
    expect(fakeElement.scrollTop).toBe(528)

    // center: 528 - (200 - 36) / 2 = 528 - 82 = 446
    activeResult?.scrollToIndex(10, "center")
    expect(fakeElement.scrollTop).toBe(446)

    // end: 564 - 200 = 364
    activeResult?.scrollToIndex(10, "end")
    expect(fakeElement.scrollTop).toBe(364)

    // auto when already visible (scrollTop = 364..564, item = 528..564) -> stays at 364
    activeResult?.scrollToIndex(10, "auto")
    expect(fakeElement.scrollTop).toBe(364)

    // Out-of-bounds leafIndex leaves scrollTop untouched
    activeResult?.scrollToIndex(-1, "start")
    activeResult?.scrollToIndex(999, "start")
    expect(fakeElement.scrollTop).toBe(364)

    // scrollToOffset clamps to [0, 800] and ignores NaN
    activeResult?.scrollToOffset(9999)
    expect(fakeElement.scrollTop).toBe(800)
    activeResult?.scrollToOffset(-50)
    expect(fakeElement.scrollTop).toBe(0)
    activeResult?.scrollToOffset(Number.NaN)
    expect(fakeElement.scrollTop).toBe(0)
  })
})

// Type contract smoke references (kept alive for compile-time verification)
export type _VirtualFacetContractSmoke = [
  VirtualFacetAlign,
  VirtualFacetRowEntry<FacetOption<string>>,
  UseVirtualFacetListOptions<FacetOption<string>>,
  UseVirtualFacetListResult<FacetOption<string>>,
  typeof renderToString,
]
