import { Field } from "@base-ui/react/field"
import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it } from "vitest"

import { Checkbox as StockCheckbox } from "@/components/ui/checkbox"
import {
  FacetedFilter,
  FacetedFilterClear,
  FacetedFilterClose,
  FacetedFilterCollection,
  FacetedFilterContent,
  FacetedFilterDescription,
  FacetedFilterEmpty,
  FacetedFilterError,
  FacetedFilterFooter,
  FacetedFilterGroup,
  FacetedFilterGroupLabel,
  FacetedFilterHeader,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterLoadMore,
  FacetedFilterLoading,
  FacetedFilterReset,
  FacetedFilterRetry,
  FacetedFilterSelectAll,
  FacetedFilterSeparator,
  FacetedFilterStatus,
  FacetedFilterTitle,
  FacetedFilterTrigger,
  FacetedFilterTriggerBadges,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  createFacetItems,
  groupFacetOptions,
  useFacetedFilter,
  type FacetGroup,
  type FacetOption,
  type FacetedFilterInlineProps,
  type FacetedFilterModeProps,
  type FacetedFilterProps,
} from "@/components/ui/shadcn-extended/faceted-filter"
import {
  areFacetStringArraysEqual,
  buildOrderedFacetData,
  createFacetedFilterSelectionStore,
  deriveFacetSelectionFlags,
  isFacetValueValidForBounds,
  normalizeFacetSelectionBounds,
  reconcileSelectedOptionsCache,
  resolveFacetSelectionTransition,
  type FacetedFilterSelectionLiveConfig,
  type FacetedFilterSelectionSnapshot,
} from "@/components/ui/shadcn-extended/faceted-filter-model"
import { FacetedFilterDemo } from "../../../../registry/shadcn/examples/pickers/faceted-filter-demo"

const STATUS_OPTIONS: readonly FacetOption[] = [
  { value: "backlog", label: "Backlog", count: 0 },
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 5 },
  { value: "done", label: "Done", count: 21 },
]

const STATUS_ITEMS = createFacetItems(STATUS_OPTIONS)

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
])

const GROUPED_ITEMS = createFacetItems([
  {
    value: "active",
    label: "Active",
    items: [
      { value: "todo", label: "Todo", count: 8 },
      { value: "in-progress", label: "In Progress", count: 5 },
    ],
  },
  {
    value: "closed",
    label: "Closed",
    items: [
      { value: "done", label: "Done", count: 21 },
      { value: "canceled", label: "Canceled", count: 0 },
    ],
  },
] satisfies readonly FacetGroup[])

function CustomTriggerProbe() {
  const { state } = useFacetedFilter()
  return (
    <FacetedFilterTrigger
      render={<button type="button" data-custom-trigger="" />}
    >
      <span>{state.title}</span>
      <FacetedFilterTriggerBadges maxBadges={1} />
    </FacetedFilterTrigger>
  )
}

describe("FacetedFilter & FacetedFilterInline SSR", () => {
  it("renders default trigger with O(1) badges, preserved host data-slots, and split-button quick clear", () => {
    const html = renderToString(
      <FacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        defaultValue={["backlog", "todo", "in-progress"]}
      >
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger maxBadges={2} />
          <FacetedFilterTriggerClear />
        </FacetedFilterTriggerGroup>
        <FacetedFilterContent>
          <FacetedFilterInput placeholder="Filter status..." />
          <FacetedFilterList>
            {(item) => (
              <FacetedFilterItem
                key={item.value}
                value={item.value}
                count={item.count}
              >
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
          <FacetedFilterEmpty>No results found.</FacetedFilterEmpty>
        </FacetedFilterContent>
      </FacetedFilter>,
    )

    expect(html).toContain("Status")
    expect(html).toContain("3 selected")
    expect(html).toContain('data-slot="popover-trigger"')
    expect(html).toContain('data-faceted-filter-part="trigger"')
    expect(html).toContain('data-slot="badge"')
    expect(html).toContain('data-faceted-filter-part="count-mobile"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain("sr-only")
    expect(html).toContain('data-slot="faceted-filter-trigger-group"')
    expect(html).toContain('data-slot="faceted-filter-trigger-clear"')
    expect(html).toContain('data-slot="faceted-filter-trigger-badges"')
    expect(html).toContain('data-icon="inline-start"')
    expect(html).not.toContain('data-slot="faceted-filter-trigger"')
  })

  it("renders FacetedFilterInline without Popover wrapper, omits Close, preserves input-group-control, and renders count={0}", () => {
    const html = renderToString(
      <FacetedFilterInline
        title="Status"
        items={STATUS_ITEMS}
        defaultValue={["backlog"]}
      >
        <FacetedFilterHeader>
          <FacetedFilterTitle>Filter by status</FacetedFilterTitle>
          <FacetedFilterDescription>
            Choose one or more statuses.
          </FacetedFilterDescription>
          <FacetedFilterClose>Close</FacetedFilterClose>
        </FacetedFilterHeader>
        <FacetedFilterInput placeholder="Search status..." />
        <FacetedFilterSelectAll />
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem
              key={item.value}
              value={item.value}
              count={item.count}
            >
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
        <FacetedFilterEmpty>No status found.</FacetedFilterEmpty>
        <FacetedFilterFooter />
      </FacetedFilterInline>,
    )

    expect(html).toContain('data-slot="faceted-filter-inline"')
    expect(html).toContain('data-slot="input-group-control"')
    expect(html).toContain('data-faceted-filter-part="input"')
    expect(html).toContain("any-pointer-coarse:[&amp;_input]:text-base")
    expect(html).toContain('data-slot="faceted-filter-list"')
    expect(html).toContain('data-slot="faceted-filter-item"')
    expect(html).toContain('data-slot="faceted-filter-select-all"')
    expect(html).toContain('data-slot="faceted-filter-clear"')
    expect(html).toContain('data-slot="faceted-filter-live-region"')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain("tabular-nums")
    expect(html).toContain(">0<")
    expect(html).not.toContain(">Close<")
    expect(html).not.toContain('data-slot="popover-trigger"')
  })

  it("renders grouped collections, presentation separators, and searchless tabIndex=0 on list", () => {
    const html = renderToString(
      <FacetedFilterInline title="Grouped" items={GROUPED_ITEMS}>
        <FacetedFilterList>
          {(group: FacetGroup, groupIndex: number) => (
            <div key={group.value}>
              {groupIndex > 0 ? <FacetedFilterSeparator /> : null}
              <FacetedFilterGroup items={group.items}>
                {group.label !== undefined ? (
                  <FacetedFilterGroupLabel>
                    {group.label}
                  </FacetedFilterGroupLabel>
                ) : null}
                <FacetedFilterCollection>
                  {(item: FacetOption) => (
                    <FacetedFilterItem
                      key={item.value}
                      value={item.value}
                      count={item.count}
                    >
                      {item.label}
                    </FacetedFilterItem>
                  )}
                </FacetedFilterCollection>
              </FacetedFilterGroup>
            </div>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )

    expect(html).toContain('data-slot="faceted-filter-group"')
    expect(html).toContain('data-slot="faceted-filter-group-label"')
    expect(html).toContain('data-slot="faceted-filter-separator"')
    expect(html).toContain('role="presentation"')
    expect(html).toContain('tabindex="0"')
    expect(html).toContain("Active")
    expect(html).toContain("Closed")
  })

  it("renders single-mode badges, hides SelectAll in single mode, and supports custom render trigger with useFacetedFilter", () => {
    const triggerHtml = renderToString(
      <FacetedFilter
        title="Priority"
        selectionMode="single"
        items={PRIORITY_ITEMS}
        defaultValue="high"
      >
        <CustomTriggerProbe />
        <FacetedFilterContent>
          <FacetedFilterList>
            {(item) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterContent>
      </FacetedFilter>,
    )

    expect(triggerHtml).toContain("data-custom-trigger")
    expect(triggerHtml).toContain("Priority")
    expect(triggerHtml).toContain("High")

    const inlineHtml = renderToString(
      <FacetedFilterInline
        title="Priority"
        selectionMode="single"
        items={PRIORITY_ITEMS}
        defaultValue="high"
      >
        <FacetedFilterSelectAll />
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(inlineHtml).not.toContain('data-slot="faceted-filter-select-all"')
  })

  it("renders sober default footer Reset when minSelection > 0 and valid reset target, and omits Reset when invalid", () => {
    const htmlWithReset = renderToString(
      <FacetedFilterInline
        title="Priority"
        selectionMode="single"
        minSelection={1}
        items={PRIORITY_ITEMS}
        defaultValue="high"
      >
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
        <FacetedFilterFooter />
      </FacetedFilterInline>,
    )
    expect(htmlWithReset).toContain('data-slot="faceted-filter-reset"')
    expect(htmlWithReset).not.toContain('data-slot="faceted-filter-clear"')

    const htmlWithoutValidReset = renderToString(
      <FacetedFilterInline
        title="Priority"
        selectionMode="single"
        minSelection={1}
        items={PRIORITY_ITEMS}
      >
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
        <FacetedFilterFooter />
      </FacetedFilterInline>,
    )
    expect(htmlWithoutValidReset).not.toContain(
      'data-slot="faceted-filter-reset"',
    )
    expect(htmlWithoutValidReset).not.toContain(
      'data-slot="faceted-filter-clear"',
    )
  })

  it("renders async loading/error/retry/status outside listbox and resolves out-of-window labels via 5-step chain", () => {
    const triggerHtml = renderToString(
      <FacetedFilter
        title="Assignees"
        filter={null}
        items={[]}
        value={["u-42", "u-99"]}
        selectedOptions={[{ value: "u-42", label: "Ada Lovelace" }]}
        formatSelectedLabel={(val) => `User ${val}`}
      >
        <FacetedFilterTrigger />
      </FacetedFilter>,
    )
    expect(triggerHtml).toContain("Ada Lovelace")
    expect(triggerHtml).toContain("User u-99")

    const inlineHtml = renderToString(
      <FacetedFilterInline
        title="Assignees"
        filter={null}
        items={[]}
        isLoading
        error={new Error("Network error")}
        onRetry={() => {}}
      >
        <FacetedFilterInput />
        <FacetedFilterLoading>Searching...</FacetedFilterLoading>
        <FacetedFilterError>
          Failed to load
          <FacetedFilterRetry />
        </FacetedFilterError>
        <FacetedFilterList>{() => null}</FacetedFilterList>
        <FacetedFilterStatus>0 loaded</FacetedFilterStatus>
        <FacetedFilterEmpty>No matches</FacetedFilterEmpty>
      </FacetedFilterInline>,
    )
    expect(inlineHtml).toContain("Searching...")
    expect(inlineHtml).toContain("Failed to load")
    expect(inlineHtml).toContain('data-slot="faceted-filter-retry"')
    expect(inlineHtml).toContain("0 loaded")
    expect(inlineHtml).not.toContain("No matches")
    const listboxIndex = inlineHtml.indexOf('role="listbox"')
    expect(listboxIndex).toBeGreaterThan(-1)
    expect(
      inlineHtml.indexOf('data-slot="faceted-filter-loading"'),
    ).toBeLessThan(listboxIndex)
    expect(inlineHtml.indexOf('data-slot="faceted-filter-error"')).toBeLessThan(
      listboxIndex,
    )
    expect(
      inlineHtml.indexOf('data-slot="faceted-filter-status"'),
    ).toBeGreaterThan(listboxIndex)
  })

  it("re-exports facet-items helpers cleanly and normalizes bounds safely", () => {
    const grouped = groupFacetOptions([
      { value: "a", label: "A", group: "One" },
      { value: "b", label: "B" },
    ])
    expect(grouped).toHaveLength(2)

    const clampedConflict = normalizeFacetSelectionBounds("multiple", 4, 2)
    expect(clampedConflict.min).toBe(2)
    expect(clampedConflict.max).toBe(2)
    expect(clampedConflict.isExactCountMultiple).toBe(true)
    expect(clampedConflict.warnings.length).toBeGreaterThan(0)

    const clampedNegative = normalizeFacetSelectionBounds("multiple", -1, 3.8)
    expect(clampedNegative.min).toBe(0)
    expect(clampedNegative.max).toBe(3)
    expect(clampedNegative.warnings).toHaveLength(2)

    const singleBounds = normalizeFacetSelectionBounds("single", 1, undefined)
    expect(singleBounds.min).toBe(1)
    expect(singleBounds.max).toBe(1)
    expect(singleBounds.isExactCountMultiple).toBe(false)
    expect(isFacetValueValidForBounds([], singleBounds)).toBe(false)
    expect(isFacetValueValidForBounds(["high"], singleBounds)).toBe(true)
  })

  it("orders flat and grouped data for pinned-on-open and pinned-unmatched including synthetic groups", () => {
    const pinnedFlat = buildOrderedFacetData({
      collection: STATUS_ITEMS,
      selectedOrder: "pinned-on-open",
      pinnedSnapshot: ["done"],
      draftValues: ["done"],
      inputValue: "",
      selectedGroupLabel: "Selected",
      resolveOptionForValue: (value) => ({ value, label: value }),
    })
    expect((pinnedFlat.data as readonly FacetOption[])[0]?.value).toBe("done")

    const pinnedUnmatchedGrouped = buildOrderedFacetData({
      collection: GROUPED_ITEMS,
      selectedOrder: "pinned-unmatched",
      pinnedSnapshot: [],
      draftValues: ["archived-1"],
      inputValue: "",
      selectedGroupLabel: "Selected",
      resolveOptionForValue: (value) => ({
        value,
        label: `Custom ${value}`,
      }),
    })
    expect(pinnedUnmatchedGrouped.isGrouped).toBe(true)
    expect(pinnedUnmatchedGrouped.pinnedOutOfWindowCount).toBe(1)
    const groups = pinnedUnmatchedGrouped.data as readonly FacetGroup[]
    expect(groups[0]?.value).toBe("__selected__")
    expect(groups[0]?.label).toBe("Selected")
    expect(groups[0]?.items[0]?.label).toBe("Custom archived-1")

    const searchingUnmatched = buildOrderedFacetData({
      collection: GROUPED_ITEMS,
      selectedOrder: "pinned-unmatched",
      pinnedSnapshot: [],
      draftValues: ["archived-1"],
      inputValue: "todo",
      selectedGroupLabel: "Selected",
      resolveOptionForValue: (value) => ({ value, label: value }),
    })
    expect(searchingUnmatched.pinnedOutOfWindowCount).toBe(0)
    expect((searchingUnmatched.data as readonly FacetGroup[])[0]?.value).toBe(
      "active",
    )
  })

  it("enforces compile-time discriminated selectionMode and overlay-only prop contracts", () => {
    const validMultiple = (
      <FacetedFilter
        items={STATUS_ITEMS}
        selectionMode="multiple"
        value={["todo"]}
        minSelection={1}
        maxSelection={3}
        onValueChange={(vals: string[]) => {
          void vals
        }}
      >
        <FacetedFilterTrigger />
      </FacetedFilter>
    )

    const validSingleOverlay = (
      <FacetedFilter
        items={PRIORITY_ITEMS}
        selectionMode="single"
        value="high"
        minSelection={1}
        closeOnSelect={false}
        onValueChange={(val: string | null) => {
          void val
        }}
      >
        <FacetedFilterTrigger />
      </FacetedFilter>
    )

    const validInline = (
      <FacetedFilterInline
        items={PRIORITY_ITEMS}
        selectionMode="single"
        value={null}
        minSelection={0}
      />
    )

    void (
      (
        // @ts-expect-error closeOnSelect is disallowed in multiple mode
        <FacetedFilter
          items={STATUS_ITEMS}
          selectionMode="multiple"
          closeOnSelect={true}
        />
      )
    )

    void (
      (
        // @ts-expect-error maxSelection is disallowed in single mode
        <FacetedFilter
          items={PRIORITY_ITEMS}
          selectionMode="single"
          maxSelection={2}
        />
      )
    )

    void (
      (
        // @ts-expect-error minSelection on single is narrowed to 0 | 1
        <FacetedFilter
          items={PRIORITY_ITEMS}
          selectionMode="single"
          minSelection={2}
        />
      )
    )

    void (
      <FacetedFilterInline
        items={STATUS_ITEMS}
        // @ts-expect-error open is an overlay-only prop disallowed on FacetedFilterInline
        open={true}
      />
    )

    void (
      <FacetedFilterInline
        items={PRIORITY_ITEMS}
        selectionMode="single"
        // @ts-expect-error closeOnSelect is disallowed on FacetedFilterInline
        closeOnSelect={true}
      />
    )

    void (
      <FacetedFilterInline
        items={STATUS_ITEMS}
        // @ts-expect-error resetInputOnClose is an overlay-only prop disallowed on FacetedFilterInline
        resetInputOnClose={false}
      />
    )

    const explicitFooter = (
      <FacetedFilterFooter>
        <FacetedFilterClear />
        <FacetedFilterReset />
      </FacetedFilterFooter>
    )

    expect(renderToString(validMultiple)).toContain("Todo")
    expect(renderToString(validSingleOverlay)).toContain("High")
    expect(renderToString(validInline)).toContain(
      'data-slot="faceted-filter-inline"',
    )
    const footer = renderToString(
      <FacetedFilterInline items={STATUS_ITEMS}>
        {explicitFooter}
      </FacetedFilterInline>,
    )
    expect(footer).toContain('data-slot="faceted-filter-clear"')
    expect(footer).toContain('data-slot="faceted-filter-reset"')
  })

  it("renders FacetedFilterDemo deterministically via SSR with split-button clear, custom trigger, searchless single-select, and embedded FacetedFilterInline", () => {
    const html = renderToString(<FacetedFilterDemo />)

    expect(html).toContain("Status")
    expect(html).toContain('data-slot="faceted-filter-trigger-group"')
    expect(html).toContain('data-slot="faceted-filter-trigger-clear"')
    expect(html).toContain("Labels")
    expect(html).toContain("Feature")
    expect(html).toContain("Priority")
    expect(html).toContain("Medium")
    expect(html).toContain("Owner")
    expect(html).toContain("Pat (Archived)")
    expect(html).toContain("Region")
    expect(html).toContain("US East")
    expect(html).toContain('data-slot="faceted-filter-inline"')
    expect(html).toContain("Embedded Environment Filter")
    expect(html).toContain('data-slot="faceted-filter-select-all"')
    expect(html).toContain('data-slot="input-group-control"')
    expect(html).toContain('data-slot="popover-trigger"')
    expect(html).toContain("Preview")
    expect(html).toContain(">0<")
    expect(html).toContain('data-slot="faceted-filter-clear"')
    expect(html).toContain('data-slot="faceted-filter-reset"')
  })

  it("compares facet string arrays as sets without false positives on asymmetric duplicates", () => {
    expect(areFacetStringArraysEqual(["a", "b"], ["b", "a"])).toBe(true)
    expect(areFacetStringArraysEqual(["a", "b"], ["a", "a"])).toBe(false)
    expect(areFacetStringArraysEqual(["a", "a"], ["a", "b"])).toBe(false)
    expect(areFacetStringArraysEqual(["a", "a"], ["a", "a"])).toBe(true)
  })

  it("preserves custom render (element and function) and function style on virtualized FacetedFilterGroupLabel", () => {
    const html = renderToString(
      <FacetedFilterInline items={STATUS_ITEMS} virtualized>
        <FacetedFilterList>
          <FacetedFilterGroupLabel
            render={<h3 data-custom-heading="element" />}
            style={() => ({ paddingLeft: 12 })}
          >
            Element Heading
          </FacetedFilterGroupLabel>
          <FacetedFilterGroupLabel
            render={(props) => <h4 {...props} data-custom-heading="fn" />}
          >
            Function Heading
          </FacetedFilterGroupLabel>
        </FacetedFilterList>
      </FacetedFilterInline>,
    )

    expect(html).toContain("<h3")
    expect(html).toContain('data-custom-heading="element"')
    expect(html).toContain('data-slot="faceted-filter-group-label"')
    expect(html).toContain("padding-left:12px")
    expect(html).toContain("<h4")
    expect(html).toContain('data-custom-heading="fn"')
  })

  it("forwards className and HTML props when FacetedFilterTrigger uses a custom render prop", () => {
    const html = renderToString(
      <FacetedFilter items={STATUS_ITEMS} title="Status">
        <FacetedFilterTrigger
          render={<button type="button" className="px-3" />}
          className="tracking-wide"
          aria-label="Filter by status"
          data-testid="custom-facet-trigger"
        />
      </FacetedFilter>,
    )

    expect(html).toContain("px-3")
    expect(html).toContain("tracking-wide")
    expect(html).toContain('aria-label="Filter by status"')
    expect(html).toContain('data-testid="custom-facet-trigger"')
    expect(html).toContain('data-faceted-filter-part="trigger"')
  })

  it("supports element-form and function-form render props on FacetedFilterTitle and FacetedFilterDescription in inline mode", () => {
    const defaultHtml = renderToString(
      <FacetedFilterInline items={STATUS_ITEMS}>
        <FacetedFilterHeader>
          <FacetedFilterTitle>Default Heading</FacetedFilterTitle>
          <FacetedFilterDescription>
            Default Description
          </FacetedFilterDescription>
        </FacetedFilterHeader>
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(defaultHtml).toMatch(
      /<h2[^>]*data-slot="faceted-filter-title"[^>]*data-faceted-filter-part="title"/,
    )
    expect(defaultHtml).toMatch(
      /<p[^>]*data-slot="faceted-filter-description"[^>]*data-faceted-filter-part="description"/,
    )

    const elementRenderHtml = renderToString(
      <FacetedFilterInline items={STATUS_ITEMS}>
        <FacetedFilterHeader>
          <FacetedFilterTitle
            render={<h4 id="custom-inline-title" className="tracking-tight" />}
            className="text-sm"
            style={() => ({ letterSpacing: "0.02em" })}
          >
            Element Heading
          </FacetedFilterTitle>
          <FacetedFilterDescription
            render={<div className="italic" />}
            className="text-xs"
            style={() => ({ opacity: 0.8 })}
          >
            Element Description
          </FacetedFilterDescription>
        </FacetedFilterHeader>
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(elementRenderHtml).toMatch(
      /<h4[^>]*data-slot="faceted-filter-title"[^>]*data-faceted-filter-part="title"/,
    )
    expect(elementRenderHtml).toContain('id="custom-inline-title"')
    expect(elementRenderHtml).toContain("tracking-tight")
    expect(elementRenderHtml).toContain("text-sm")
    expect(elementRenderHtml).toContain("letter-spacing:0.02em")
    expect(elementRenderHtml).toMatch(
      /<div[^>]*data-slot="faceted-filter-description"[^>]*data-faceted-filter-part="description"/,
    )
    expect(elementRenderHtml).toContain("italic")
    expect(elementRenderHtml).toContain("opacity:0.8")

    const fnRenderHtml = renderToString(
      <FacetedFilterInline items={STATUS_ITEMS}>
        <FacetedFilterHeader>
          <FacetedFilterTitle
            render={(props) => (
              <h3 style={{ color: "red" }} {...props} data-custom-title="fn" />
            )}
          >
            Function Heading
          </FacetedFilterTitle>
          <FacetedFilterDescription
            render={(props) => (
              <span
                style={{ color: "blue" }}
                {...props}
                data-custom-desc="fn"
              />
            )}
          >
            Function Description
          </FacetedFilterDescription>
        </FacetedFilterHeader>
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(fnRenderHtml).toMatch(/<h3[^>]*data-custom-title="fn"/)
    expect(fnRenderHtml).toContain('data-slot="faceted-filter-title"')
    expect(fnRenderHtml).toContain("color:red")
    expect(fnRenderHtml).toMatch(/<span[^>]*data-custom-desc="fn"/)
    expect(fnRenderHtml).toContain('data-slot="faceted-filter-description"')
    expect(fnRenderHtml).toContain("color:blue")
  })

  it("emits Base UI presence attributes (data-checked/data-indeterminate/data-unchecked) on FacetedFilterSelectAll instead of Radix data-state", () => {
    const uncheckedHtml = renderToString(
      <FacetedFilterInline title="Status" items={STATUS_ITEMS} value={[]}>
        <FacetedFilterSelectAll />
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(uncheckedHtml).toContain("data-unchecked=")
    expect(uncheckedHtml).not.toContain("data-checked=")
    expect(uncheckedHtml).not.toContain("data-indeterminate=")
    expect(uncheckedHtml).not.toContain("data-state=")

    const indeterminateHtml = renderToString(
      <FacetedFilterInline title="Status" items={STATUS_ITEMS} value={["todo"]}>
        <FacetedFilterSelectAll />
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(indeterminateHtml).toContain("data-indeterminate=")
    expect(indeterminateHtml).not.toContain("data-checked=")
    expect(indeterminateHtml).not.toContain("data-unchecked=")
    expect(indeterminateHtml).not.toContain("data-state=")

    const checkedHtml = renderToString(
      <FacetedFilterInline
        title="Status"
        items={STATUS_ITEMS}
        value={["backlog", "todo", "in-progress", "done"]}
      >
        <FacetedFilterSelectAll />
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(checkedHtml).toContain("data-checked=")
    expect(checkedHtml).not.toContain("data-indeterminate=")
    expect(checkedHtml).not.toContain("data-unchecked=")
    expect(checkedHtml).not.toContain("data-state=")
  })

  it("keeps root disabled authoritative over child disabled={false} across Trigger, Input, Retry, Clear, and Reset", () => {
    const triggerHtml = renderToString(
      <FacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        defaultValue={["todo"]}
        disabled
      >
        <FacetedFilterTrigger disabled={false} />
      </FacetedFilter>,
    )
    expect(triggerHtml).toMatch(
      /<button(?=[^>]*data-faceted-filter-part="trigger")(?=[^>]*\bdisabled="")[^>]*>/,
    )

    const inlineHtml = renderToString(
      <FacetedFilterInline
        title="Status"
        items={STATUS_ITEMS}
        defaultValue={["todo"]}
        resetValue={["done"]}
        error={new Error("Failed")}
        onRetry={() => {}}
        disabled
      >
        <FacetedFilterInput disabled={false} placeholder="Filter..." />
        <FacetedFilterError>
          Failed
          <FacetedFilterRetry disabled={false} />
        </FacetedFilterError>
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
        <FacetedFilterFooter>
          <FacetedFilterClear disabled={false} />
          <FacetedFilterReset disabled={false} />
        </FacetedFilterFooter>
      </FacetedFilterInline>,
    )
    expect(inlineHtml).toMatch(
      /<input(?=[^>]*data-faceted-filter-part="input")(?=[^>]*\bdisabled="")[^>]*>/,
    )
    expect(inlineHtml).toMatch(
      /<button(?=[^>]*data-slot="faceted-filter-retry")(?=[^>]*\bdisabled="")[^>]*>/,
    )
    expect(inlineHtml).toMatch(
      /<button(?=[^>]*data-slot="faceted-filter-clear")(?=[^>]*\bdisabled="")[^>]*>/,
    )
    expect(inlineHtml).toMatch(
      /<button(?=[^>]*data-slot="faceted-filter-reset")(?=[^>]*\bdisabled="")[^>]*>/,
    )
  })

  it("includes coarse-pointer 44px touch-target classes on standalone Item, SelectAll, and Retry", () => {
    const html = renderToString(
      <FacetedFilterInline
        title="Status"
        items={STATUS_ITEMS}
        error={new Error("Failed")}
        onRetry={() => {}}
      >
        <FacetedFilterSelectAll />
        <FacetedFilterError>
          Failed
          <FacetedFilterRetry />
        </FacetedFilterError>
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(html).toMatch(
      /data-slot="faceted-filter-select-all-label"[^>]*class="[^"]*any-pointer-coarse:min-h-11/,
    )
    expect(html).toMatch(
      /data-slot="faceted-filter-item"[^>]*class="[^"]*any-pointer-coarse:min-h-11/,
    )
    expect(html).toMatch(
      /data-slot="faceted-filter-retry"[^>]*class="[^"]*any-pointer-coarse:min-h-11/,
    )
    expect(html).toMatch(
      /<div(?=[^>]*data-slot="alert")(?=[^>]*role="presentation")[^>]*>/,
    )
    expect(html).toContain('data-slot="alert-description"')
  })

  it("omits rounded-sm/font-normal Badge overrides and wraps custom trigger icon with data-icon='inline-start' and aria-hidden", () => {
    const html = renderToString(
      <FacetedFilter
        title="Status"
        icon={<svg data-testid="custom-facet-svg" />}
        items={STATUS_ITEMS}
        defaultValue={["todo", "done"]}
      >
        <FacetedFilterTrigger />
      </FacetedFilter>,
    )

    expect(html).toMatch(
      /<span(?=[^>]*aria-hidden="true")(?=[^>]*data-icon="inline-start")[^>]*><svg data-testid="custom-facet-svg"/,
    )
    const badgeTags = html.match(/<span[^>]*data-slot="badge"[^>]*>/g) ?? []
    expect(badgeTags.length).toBeGreaterThan(0)
    for (const badgeTag of badgeTags) {
      expect(badgeTag).not.toContain("rounded-sm")
      expect(badgeTag).not.toContain("font-normal")
    }
  })

  it("dissociates inner Combobox.Root and SelectAll Checkbox from enclosing <form><Field.Root name> via form='' (zero Staged Draft leakage)", () => {
    const html = renderToString(
      <form>
        <Field.Root name="status">
          <FacetedFilterInline
            title="Status"
            items={STATUS_ITEMS}
            defaultValue={["todo", "done"]}
          >
            <FacetedFilterInput placeholder="Filter..." />
            <FacetedFilterSelectAll />
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterInline>
        </Field.Root>
      </form>,
    )

    const hiddenInputs = html.match(/<input[^>]*type="hidden"[^>]*>/g) ?? []
    for (const inputTag of hiddenInputs) {
      expect(inputTag).toContain('form=""')
    }
    const checkboxInputs = html.match(/<input[^>]*type="checkbox"[^>]*>/g) ?? []
    expect(checkboxInputs.length).toBeGreaterThan(0)
    for (const inputTag of checkboxInputs) {
      expect(inputTag).toContain('form=""')
    }
    expect(html).toMatch(
      /<input(?=[^>]*data-faceted-filter-part="input")(?=[^>]*form="")[^>]*>/,
    )
  })

  it("preserves className and data-faceted-filter-part='input' when FacetedFilterInput receives custom element or function render", () => {
    const elHtml = renderToString(
      <FacetedFilterInline title="Status" items={STATUS_ITEMS}>
        <FacetedFilterInput
          placeholder="Search..."
          className="tracking-wide"
          render={<input data-custom-input="el" />}
        />
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(elHtml).toMatch(
      /<input(?=[^>]*data-custom-input="el")(?=[^>]*data-faceted-filter-part="input")(?=[^>]*class="[^"]*tracking-wide)[^>]*>/,
    )

    const fnHtml = renderToString(
      <FacetedFilterInline title="Status" items={STATUS_ITEMS}>
        <FacetedFilterInput
          placeholder="Search..."
          className="font-mono"
          render={(inputProps) => (
            <input {...inputProps} data-custom-input="fn" />
          )}
        />
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(fnHtml).toMatch(
      /<input(?=[^>]*data-custom-input="fn")(?=[^>]*data-faceted-filter-part="input")(?=[^>]*class="[^"]*font-mono)[^>]*>/,
    )
  })

  it("inherits the host Checkbox styles on SelectAll, keeps item indicators neutral and renders FacetedFilterError at full contrast", () => {
    const html = renderToString(
      <FacetedFilterInline
        title="Status"
        items={STATUS_ITEMS}
        error={new Error("503 Unavailable")}
        onRetry={() => {}}
      >
        <FacetedFilterSelectAll />
        <FacetedFilterError>
          503 Unavailable
          <FacetedFilterRetry />
        </FacetedFilterError>
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )

    const selectAllTag = html.match(
      /<span[^>]*data-slot="faceted-filter-select-all"[^>]*>/,
    )?.[0]
    expect(selectAllTag).toBeDefined()
    const hostClass = renderToString(<StockCheckbox />).match(
      /class="([^"]+)"/,
    )?.[1]
    expect(hostClass).toBeTruthy()
    expect(selectAllTag).toContain(`class="${hostClass}"`)
    const itemCheckboxMatches =
      html.match(/<span aria-hidden="true" class="[^"]*border-input[^"]*">/g) ??
      []
    expect(itemCheckboxMatches.length).toBe(STATUS_OPTIONS.length)
    for (const checkboxTag of itemCheckboxMatches) {
      expect(checkboxTag).not.toContain("dark:bg-input/30")
    }
    const alertTag = html.match(/<div[^>]*data-slot="alert"[^>]*>/)?.[0]
    expect(alertTag).toBeDefined()
    expect(alertTag).not.toContain("text-destructive/90")
    const alertDescTag = html.match(
      /<div[^>]*data-slot="alert-description"[^>]*>/,
    )?.[0]
    expect(alertDescTag).toBeDefined()
    expect(alertDescTag).toMatch(/\btext-destructive(?=["\s])/)
  })

  it("enforces discriminated single vs multiple FacetedFilterModeProps unions and resolves default ARIA labels via resolveFacetContentAriaProps", () => {
    type DemoModeProps = FacetedFilterModeProps<
      { readonly label: string },
      { readonly closeOnSelect?: boolean | undefined },
      { readonly closeOnSelect?: never }
    >
    const singleDemo: DemoModeProps = {
      label: "Priority",
      selectionMode: "single",
      value: "high",
      minSelection: 1,
      closeOnSelect: false,
      onValueChange: (val) => {
        expectTypeOf(val).toEqualTypeOf<string | null>()
      },
    }
    const multiDemo: DemoModeProps = {
      label: "Status",
      value: ["todo"],
      minSelection: 0,
      maxSelection: 2,
      onValueChange: (val) => {
        expectTypeOf(val).toEqualTypeOf<string[]>()
      },
    }
    // @ts-expect-error array value is rejected in single mode
    const _invalidSingle: FacetedFilterProps = {
      selectionMode: "single",
      value: ["todo"],
    }
    const _invalidInlineClose: FacetedFilterInlineProps = {
      selectionMode: "single",
      // @ts-expect-error closeOnSelect is disallowed on FacetedFilterInline
      closeOnSelect: true,
    }
    const selected = renderToString(
      <>
        <FacetedFilter {...singleDemo} items={PRIORITY_ITEMS}>
          <FacetedFilterTrigger />
        </FacetedFilter>
        <FacetedFilter {...multiDemo} items={STATUS_ITEMS}>
          <FacetedFilterTrigger />
        </FacetedFilter>
      </>,
    )
    expect(selected).toContain("High")
    expect(selected).toContain("Todo")

    const untitledHtml = renderToString(
      <FacetedFilterInline items={STATUS_ITEMS}>
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(untitledHtml).toMatch(
      /<div(?=[^>]*data-slot="faceted-filter-inline")(?=[^>]*aria-label="Filter options")[^>]*>/,
    )
    expect(untitledHtml).toMatch(
      /<div(?=[^>]*data-slot="faceted-filter-list")(?=[^>]*aria-label="Filter options")[^>]*>/,
    )
  })

  it("uses RTL logical utilities for split trigger group, trigger clear, and item count", () => {
    const triggerHtml = renderToString(
      <FacetedFilter
        items={STATUS_ITEMS}
        value={["todo"]}
        onValueChange={() => {}}
      >
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger>Status</FacetedFilterTrigger>
          <FacetedFilterTriggerClear />
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(triggerHtml).toContain("rounded-e-none")
    expect(triggerHtml).toContain("border-e-0")
    expect(triggerHtml).toContain("rounded-s-none")
    expect(triggerHtml).not.toMatch(
      /\b(rounded-r-none|border-r-0|rounded-l-none)\b/,
    )

    const itemHtml = renderToString(
      <FacetedFilterInline items={[{ value: "todo", label: "Todo", count: 7 }]}>
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem
              key={item.value}
              value={item.value}
              count={item.count}
            >
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterInline>,
    )
    expect(itemHtml).toContain("ms-auto")
    expect(itemHtml).not.toContain("ml-auto")
  })

  it("resolves function-form className on popover FacetedFilterTitle and FacetedFilterDescription before stock cn()", () => {
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const titleClassName = () => "tracking-tight"
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const descriptionClassName = () => "italic"
    const html = renderToString(
      <FacetedFilter items={STATUS_ITEMS}>
        <FacetedFilterTitle className={titleClassName}>
          Status
        </FacetedFilterTitle>
        <FacetedFilterDescription className={descriptionClassName}>
          Filter by status
        </FacetedFilterDescription>
      </FacetedFilter>,
    )
    expect(html).toContain("tracking-tight")
    expect(html).toContain("italic")
  })

  it("uses typographic Unicode ellipsis in default search, loading, and load-more copy and keeps coarse TriggerClear hit expansion flush at inline-start", () => {
    const inlineHtml = renderToString(
      <FacetedFilterInline
        title="Status"
        items={STATUS_ITEMS}
        isLoading
        hasMore
        isLoadingMore
      >
        <FacetedFilterInput />
        <FacetedFilterLoading />
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
        <FacetedFilterLoadMore />
      </FacetedFilterInline>,
    )

    expect(inlineHtml).toContain('placeholder="Search…"')
    expect(inlineHtml).toContain("Loading…")
    expect(inlineHtml).toContain("Loading more…")
    expect(inlineHtml).not.toContain('placeholder="Search..."')
    expect(inlineHtml).not.toContain(">Loading...<")
    expect(inlineHtml).not.toContain(">Loading more...<")

    const triggerHtml = renderToString(
      <FacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        value={["todo"]}
        onValueChange={() => {}}
      >
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear />
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(triggerHtml).toContain("any-pointer-coarse:after:start-0")
    expect(triggerHtml).not.toContain("any-pointer-coarse:after:-inset-2.5")
  })

  it("links FacetedFilterSelectAll checkbox to its label span via aria-labelledby during SSR before hydration (#17a)", () => {
    const defaultHtml = renderToString(
      <FacetedFilterInline items={STATUS_ITEMS}>
        <FacetedFilterSelectAll />
      </FacetedFilterInline>,
    )

    const checkboxTag =
      defaultHtml.match(
        /<span[^>]*data-slot="faceted-filter-select-all"[^>]*>/,
      )?.[0] ?? ""
    const labelledBy = checkboxTag.match(/aria-labelledby="([^"]+)"/)?.[1]
    expect(labelledBy).toBeTruthy()
    expect(defaultHtml).toContain(
      `<span id="${labelledBy}" class="min-w-0 flex-1 truncate">Select all</span>`,
    )

    const ariaLabelHtml = renderToString(
      <FacetedFilterInline items={STATUS_ITEMS}>
        <FacetedFilterSelectAll aria-label="Choose all items" />
      </FacetedFilterInline>,
    )
    const ariaLabelCheckboxTag =
      ariaLabelHtml.match(
        /<span[^>]*data-slot="faceted-filter-select-all"[^>]*>/,
      )?.[0] ?? ""
    expect(ariaLabelCheckboxTag).toContain('aria-label="Choose all items"')
    expect(ariaLabelCheckboxTag).not.toContain("aria-labelledby=")

    const explicitLabelledByHtml = renderToString(
      <FacetedFilterInline items={STATUS_ITEMS}>
        <FacetedFilterSelectAll aria-labelledby="custom-label-id" />
      </FacetedFilterInline>,
    )
    const explicitCheckboxTag =
      explicitLabelledByHtml.match(
        /<span[^>]*data-slot="faceted-filter-select-all"[^>]*>/,
      )?.[0] ?? ""
    expect(explicitCheckboxTag).toContain('aria-labelledby="custom-label-id"')
  })
})

describe("FacetedFilter core & trigger hardening (Slice 4A)", () => {
  const ITEMS = createFacetItems([
    { value: "a", label: "Alpha" },
    { value: "b", label: "Beta" },
    { value: "c", label: "Gamma" },
    { value: "d", label: "Delta" },
  ])

  it("omits generated aria-label on FacetedFilterTriggerClear when custom visible text children are provided (astra:F28)", () => {
    const defaultIconHtml = renderToString(
      <FacetedFilter title="Status" items={ITEMS} defaultValue={["a"]}>
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear />
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(defaultIconHtml).toContain('aria-label="Clear Status"')

    const customTextHtml = renderToString(
      <FacetedFilter title="Status" items={ITEMS} defaultValue={["a"]}>
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear>Remove filters</FacetedFilterTriggerClear>
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(customTextHtml).toContain(">Remove filters<")
    expect(customTextHtml).not.toContain('aria-label="Clear Status"')

    const explicitAriaHtml = renderToString(
      <FacetedFilter title="Status" items={ITEMS} defaultValue={["a"]}>
        <FacetedFilterTriggerGroup>
          <FacetedFilterTrigger />
          <FacetedFilterTriggerClear aria-label="Remove status filters">
            Remove
          </FacetedFilterTriggerClear>
        </FacetedFilterTriggerGroup>
      </FacetedFilter>,
    )
    expect(explicitAriaHtml).toContain('aria-label="Remove status filters"')
  })

  it("forwards function-form style on FacetedFilterTrigger when custom render is provided (astra:F26)", () => {
    const html = renderToString(
      <FacetedFilter title="Status" items={ITEMS} disabled>
        <FacetedFilterTrigger
          render={<button type="button" data-custom-trigger="" />}
          style={(triggerState) => ({
            opacity: triggerState.disabled ? 0.42 : 1,
          })}
        >
          Status
        </FacetedFilterTrigger>
      </FacetedFilter>,
    )

    expect(html).toContain('data-custom-trigger=""')
    expect(html).toContain("opacity:0.42")
  })

  it("resolves single/multiple bounds, exact-count transient transitions, and derived selection flags in the pure model", () => {
    const singleBounds = normalizeFacetSelectionBounds("single", 1, undefined)
    expect(
      resolveFacetSelectionTransition({
        disabled: false,
        selectionMode: "single",
        bounds: singleBounds,
        isInline: false,
        closeOnSelect: true,
        draftValues: ["a"],
        draftValueSet: new Set(["a"]),
        rawNextValues: [],
      }),
    ).toEqual({ kind: "blocked", reason: "min-blocked", value: "a" })

    expect(
      resolveFacetSelectionTransition({
        disabled: false,
        selectionMode: "single",
        bounds: singleBounds,
        isInline: false,
        closeOnSelect: true,
        draftValues: ["a"],
        draftValueSet: new Set(["a"]),
        rawNextValues: ["a", "b"],
      }),
    ).toEqual({ kind: "commit", values: ["b"], shouldClose: true })

    const exactBounds = normalizeFacetSelectionBounds("multiple", 2, 2)
    expect(
      resolveFacetSelectionTransition({
        disabled: false,
        selectionMode: "multiple",
        bounds: exactBounds,
        isInline: true,
        closeOnSelect: false,
        draftValues: ["a", "b"],
        draftValueSet: new Set(["a", "b"]),
        rawNextValues: ["a"],
      }),
    ).toEqual({ kind: "transient", values: ["a"] })

    expect(
      resolveFacetSelectionTransition({
        disabled: false,
        selectionMode: "multiple",
        bounds: exactBounds,
        isInline: true,
        closeOnSelect: false,
        draftValues: ["a"],
        draftValueSet: new Set(["a"]),
        rawNextValues: ["a", "c"],
      }),
    ).toEqual({
      kind: "commit",
      values: ["a", "c"],
      shouldClose: false,
      limitReached: { reason: "max-reached", count: 2 },
    })

    const rangeBounds = normalizeFacetSelectionBounds("multiple", 1, 2)
    expect(
      resolveFacetSelectionTransition({
        disabled: false,
        selectionMode: "multiple",
        bounds: rangeBounds,
        isInline: true,
        closeOnSelect: false,
        draftValues: ["a", "b"],
        draftValueSet: new Set(["a", "b"]),
        rawNextValues: ["a", "b", "c"],
      }),
    ).toEqual({ kind: "blocked", reason: "max-blocked", value: "c" })

    expect(
      resolveFacetSelectionTransition({
        disabled: false,
        selectionMode: "multiple",
        bounds: rangeBounds,
        isInline: true,
        closeOnSelect: false,
        draftValues: ["a", "b"],
        draftValueSet: new Set(["a", "b"]),
        rawNextValues: ["a"],
      }),
    ).toEqual({
      kind: "commit",
      values: ["a"],
      shouldClose: false,
      limitReached: { reason: "min-reached", count: 1 },
    })

    expect(
      deriveFacetSelectionFlags({
        draftValues: [],
        committedValues: ["a"],
        bounds: normalizeFacetSelectionBounds("multiple", 0, undefined),
        resolvedResetValues: ["a"],
        isResetTargetValid: true,
      }),
    ).toEqual({
      isEmpty: true,
      canClear: false,
      canClearCommitted: true,
      canReset: true,
    })

    expect(
      deriveFacetSelectionFlags({
        draftValues: ["a"],
        committedValues: ["a"],
        bounds: rangeBounds,
        resolvedResetValues: ["a"],
        isResetTargetValid: true,
      }),
    ).toEqual({
      isEmpty: false,
      canClear: false,
      canClearCommitted: false,
      canReset: false,
    })

    expect(
      deriveFacetSelectionFlags({
        draftValues: ["a"],
        committedValues: ["a"],
        bounds: rangeBounds,
        resolvedResetValues: [],
        isResetTargetValid: false,
      }),
    ).toEqual({
      isEmpty: false,
      canClear: false,
      canClearCommitted: false,
      canReset: false,
    })
  })

  it("isolates selection store notifications, tracks same-tick live drafts, and reconciles cached selected metadata", () => {
    const bounds = normalizeFacetSelectionBounds("multiple", 1, 2)
    const draftValues = ["a", "b"]
    const draftValueSet = new Set(draftValues)
    const resolveItem = (value: string) =>
      value === "a" ? { value: "a", label: "Alpha" } : undefined
    const resolveLabel = (value: string) => resolveItem(value)?.label ?? value

    const initialSnapshot: FacetedFilterSelectionSnapshot = {
      selectionMode: "multiple",
      minSelection: bounds.min,
      maxSelection: bounds.max,
      isExactCountMultiple: bounds.isExactCountMultiple,
      draftValues,
      draftValueSet,
      committedValues: draftValues,
      isEmpty: false,
      canClear: false,
      canClearCommitted: false,
      canReset: false,
      resolveItem,
      resolveLabel,
    }
    const baseConfig: FacetedFilterSelectionLiveConfig = {
      committedValues: draftValues,
      bounds,
      resolvedResetValues: draftValues,
      isResetTargetValid: true,
      isValueControlled: false,
      disabled: false,
      isInline: true,
      closeOnSelect: false,
      selectionMode: "multiple",
      onValueChange: undefined,
      onRequestClose: undefined,
      onSelectionLimit: undefined,
      formatSelectionLimit: undefined,
    }

    const store = createFacetedFilterSelectionStore(initialSnapshot, baseConfig)
    let notifications = 0
    const unsubscribe = store.subscribe(() => {
      notifications += 1
    })

    expect(store.getItemLock("a")).toBeUndefined()
    expect(store.getItemLock("c")).toBe("max")

    // Syncing an identical snapshot updates live config without notifying subscribers.
    store.sync({ ...initialSnapshot }, { ...baseConfig, closeOnSelect: true })
    expect(notifications).toBe(0)
    expect(store.getLive().closeOnSelect).toBe(true)

    // Same-tick local draft update advances getLive() immediately without touching snapshot.
    store.applyPendingLocalDraft(["a"])
    expect(store.getLive().draftValues).toEqual(["a"])
    expect(store.getSnapshot().draftValues).toEqual(["a", "b"])
    expect(notifications).toBe(0)

    // Syncing a changed draft updates snapshot and notifies once.
    const nextDraft = ["a"]
    store.sync(
      {
        ...initialSnapshot,
        draftValues: nextDraft,
        draftValueSet: new Set(nextDraft),
        committedValues: nextDraft,
        canReset: true,
      },
      { ...baseConfig, committedValues: nextDraft },
    )
    expect(notifications).toBe(1)
    expect(store.getItemLock("a")).toBe("min")
    expect(store.getItemLock("c")).toBeUndefined()

    // Single mode with minSelection=1 emits distinct "min-single" lock directly from store.
    const singleMinBounds = normalizeFacetSelectionBounds(
      "single",
      1,
      undefined,
    )
    store.sync(
      {
        ...initialSnapshot,
        selectionMode: "single",
        minSelection: 1,
        maxSelection: 1,
        isExactCountMultiple: false,
        draftValues: nextDraft,
        draftValueSet: new Set(nextDraft),
        committedValues: nextDraft,
      },
      {
        ...baseConfig,
        selectionMode: "single",
        bounds: singleMinBounds,
        committedValues: nextDraft,
      },
    )
    expect(store.getItemLock("a")).toBe("min-single")
    expect(store.getItemLock("b")).toBeUndefined()
    unsubscribe()

    const initialCollection = createFacetItems([
      { value: "a", label: "Alpha" },
      { value: "b", label: "Beta" },
    ])
    const cache = reconcileSelectedOptionsCache({
      prevCache: null,
      draftValues: ["a"],
      committedValues: ["a"],
      resetValues: [],
      pinnedSnapshot: [],
      retainPinned: false,
      collection: initialCollection,
      selectedOptionsByValue: new Map(),
    })
    expect(cache?.get("a")?.label).toBe("Alpha")
    expect(cache?.has("b")).toBe(false)

    // Unchanged cache returns null (preserving referential stability).
    expect(
      reconcileSelectedOptionsCache({
        prevCache: cache,
        draftValues: ["a"],
        committedValues: ["a"],
        resetValues: [],
        pinnedSnapshot: [],
        retainPinned: false,
        collection: initialCollection,
        selectedOptionsByValue: new Map(),
      }),
    ).toBeNull()

    // Deselecting evicts stale entry; selecting an updated label refreshes metadata.
    const refreshed = reconcileSelectedOptionsCache({
      prevCache: cache,
      draftValues: ["b"],
      committedValues: ["b"],
      resetValues: [],
      pinnedSnapshot: [],
      retainPinned: false,
      collection: createFacetItems([{ value: "b", label: "Beta v2" }]),
      selectedOptionsByValue: new Map(),
    })
    expect(refreshed?.has("a")).toBe(false)
    expect(refreshed?.get("b")?.label).toBe("Beta v2")
  })

  it("updates live.canClearCommitted in applyPendingLocalDraft only when nextCommittedValues is provided", () => {
    const clearableBounds = normalizeFacetSelectionBounds(
      "multiple",
      0,
      undefined,
    )
    const resolveItem = () => undefined
    const resolveLabel = (value: string) => value
    const store = createFacetedFilterSelectionStore(
      {
        selectionMode: "multiple",
        minSelection: 0,
        maxSelection: undefined,
        isExactCountMultiple: false,
        draftValues: ["a"],
        draftValueSet: new Set(["a"]),
        committedValues: ["a"],
        isEmpty: false,
        canClear: true,
        canClearCommitted: true,
        canReset: true,
        resolveItem,
        resolveLabel,
      },
      {
        committedValues: ["a"],
        bounds: clearableBounds,
        resolvedResetValues: [],
        isResetTargetValid: true,
        isValueControlled: false,
        disabled: false,
        isInline: false,
        closeOnSelect: false,
        selectionMode: "multiple",
        onValueChange: undefined,
        onRequestClose: undefined,
        onSelectionLimit: undefined,
        formatSelectionLimit: undefined,
      },
    )

    // Transient draft without nextCommittedValues preserves canClearCommitted.
    store.applyPendingLocalDraft([])
    expect(store.getLive().canClear).toBe(false)
    expect(store.getLive().canClearCommitted).toBe(true)

    // Committed clear updates canClearCommitted to false immediately.
    store.applyPendingLocalDraft([], [])
    expect(store.getLive().canClearCommitted).toBe(false)

    // Committed selection updates canClearCommitted to true immediately when min === 0.
    store.applyPendingLocalDraft(["b"], ["b"])
    expect(store.getLive().canClearCommitted).toBe(true)

    // Respects bounds.min > 0 even when nextCommittedValues is non-empty.
    const minOneBounds = normalizeFacetSelectionBounds("multiple", 1, undefined)
    store.sync(
      {
        ...store.getSnapshot(),
        minSelection: 1,
        canClear: false,
        canClearCommitted: false,
      },
      {
        ...store.getLive(),
        bounds: minOneBounds,
      },
    )
    store.applyPendingLocalDraft(["b"], ["b"])
    expect(store.getLive().canClearCommitted).toBe(false)
  })
})
