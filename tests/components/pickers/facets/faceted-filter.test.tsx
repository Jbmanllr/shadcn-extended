import { useRef, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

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
  FacetedFilterTitle,
  FacetedFilterTrigger,
  FacetedFilterTriggerBadges,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  FacetedFilterViewport,
  createFacetItems,
  useFacetedFilter,
  type FacetGroup,
  type FacetInputChangeDetails,
  type FacetOption,
  type FacetedFilterSelectionLimitEvent,
} from "@/components/ui/faceted-filter"
import { runAxe, runPortalAxe } from "../../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  waitForNoEndingOverlays,
} from "../../../setup/browser-helpers"

const STATUS_ITEMS = createFacetItems<FacetOption<string>>([
  { value: "backlog", label: "Backlog", count: 0 },
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 5 },
  { value: "done", label: "Done", count: 21 },
  {
    value: "cafe-review",
    label: "Café Review",
    count: 2,
    keywords: ["coffee", "triage"],
  },
])

const PRIORITY_ITEMS = createFacetItems<FacetOption<string>>([
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
])

const GROUPED_ITEMS = createFacetItems<FacetOption<string>>([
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
] satisfies readonly FacetGroup<FacetOption<string>>[])

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
})

function CustomTriggerButton() {
  const { state, actions } = useFacetedFilter()
  return (
    <div className="inline-flex items-center gap-2">
      <FacetedFilterTrigger
        render={
          <button
            type="button"
            data-testid="custom-render-trigger"
            className="rounded-md border border-border px-3 py-1.5 text-sm"
          />
        }
      >
        <span>{state.title}</span>
        <FacetedFilterTriggerBadges maxBadges={1} />
      </FacetedFilterTrigger>
      <button
        type="button"
        data-testid="hook-clear-btn"
        disabled={!state.canClear}
        onClick={actions.clear}
      >
        External clear ({state.count})
      </button>
    </div>
  )
}

describe("FacetedFilter & FacetedFilterInline", () => {
  it("hydrates SSR markup without errors, toggles multi-select keeping query & popover open, and passes axe-core", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})

    const element = (
      <main className="p-6">
        <FacetedFilter
          title="Status"
          items={STATUS_ITEMS}
          defaultValue={["todo"]}
        >
          <FacetedFilterTriggerGroup>
            <FacetedFilterTrigger data-testid="status-trigger" />
            <FacetedFilterTriggerClear data-testid="status-quick-clear" />
          </FacetedFilterTriggerGroup>
          <FacetedFilterContent>
            <FacetedFilterHeader>
              <FacetedFilterTitle>Filter status</FacetedFilterTitle>
              <FacetedFilterDescription>
                Pick one or more statuses.
              </FacetedFilterDescription>
            </FacetedFilterHeader>
            <FacetedFilterInput placeholder="Filter status..." />
            <FacetedFilterList>
              {(item: FacetOption) => (
                <FacetedFilterItem
                  key={item.value}
                  value={item.value}
                  count={item.count}
                >
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterEmpty>No statuses found.</FacetedFilterEmpty>
            <FacetedFilterFooter />
          </FacetedFilterContent>
        </FacetedFilter>
      </main>
    )

    const host = document.createElement("div")
    host.innerHTML = renderToString(element)
    document.body.appendChild(host)

    const root = hydrateRoot(host, element)
    await nextFrames(3)

    try {
      expect(consoleError).not.toHaveBeenCalled()

      // Closed state axe audit (split-button trigger group has zero nested-interactive).
      const closedAxe = await runAxe(host)
      expect(closedAxe.violations).toEqual([])

      // Fine pointer split-button clear target >= 24x24px.
      const quickClearBtn = host.querySelector<HTMLElement>(
        '[data-testid="status-quick-clear"]',
      )
      expect(quickClearBtn).not.toBeNull()
      const fineRect = quickClearBtn!.getBoundingClientRect()
      expect(fineRect.width).toBeGreaterThanOrEqual(24)
      expect(fineRect.height).toBeGreaterThanOrEqual(24)

      // Open popover, filter by keyword, select option: popover stays open & query stays intact!
      const trigger = host.querySelector<HTMLElement>(
        '[data-testid="status-trigger"]',
      )!
      await userEvent.click(trigger)
      await nextFrames(3)

      const input = document.querySelector<HTMLInputElement>(
        '[data-faceted-filter-part="input"]',
      )!
      expect(document.activeElement).toBe(input)
      await userEvent.type(input, "coffee")
      await nextFrames(2)

      const cafeOption = document.querySelector<HTMLElement>(
        '[role="option"][data-label="Café Review"]',
      )!
      expect(cafeOption).not.toBeNull()
      await userEvent.click(cafeOption)
      await nextFrames(2)

      // Popover stayed open and search query remained intact.
      expect(input.isConnected).toBe(true)
      expect(input.value).toBe("coffee")
      expect(cafeOption.getAttribute("aria-selected")).toBe("true")

      // Open popover passes portal axe audit with zero violations.
      const popup = document.querySelector<HTMLElement>(
        '[data-faceted-filter-part="content"]',
      )!
      const openAxe = await runPortalAxe(popup)
      expect(openAxe.violations).toEqual([])

      // 2-step Escape: first clears non-empty query and keeps popover open; second closes popover.
      await userEvent.keyboard("{Escape}")
      await nextFrames(2)
      expect(input.isConnected).toBe(true)
      expect(input.value).toBe("")
      expect(document.activeElement).toBe(input)

      await userEvent.keyboard("{Escape}")
      await waitForNoEndingOverlays()
      expect(
        document.querySelector('[data-faceted-filter-part="content"]'),
      ).toBeNull()

      // Split-button quick clear empties selection without opening popover and returns focus to trigger.
      quickClearBtn!.focus()
      await userEvent.click(quickClearBtn!)
      await nextFrames(2)
      expect(
        document.querySelector('[data-faceted-filter-part="content"]'),
      ).toBeNull()
      expect(
        host.querySelector('[data-testid="status-quick-clear"]'),
      ).toBeNull()
      expect(document.activeElement).toBe(trigger)
    } finally {
      root.unmount()
      host.remove()
    }
  })

  it("meets >= 44x44px coarse touch target on split-button clear and supports custom render trigger with useFacetedFilter", async () => {
    await emulateCoarseTouch(390, 844)
    await nextFrames(2)

    const screen = await render(
      <main className="p-6">
        <FacetedFilter
          title="Status"
          items={STATUS_ITEMS}
          defaultValue={["backlog", "todo", "in-progress"]}
        >
          <FacetedFilterTriggerGroup>
            <FacetedFilterTrigger maxBadges={2} />
            <FacetedFilterTriggerClear data-testid="coarse-clear" />
          </FacetedFilterTriggerGroup>
          <FacetedFilterContent>
            <FacetedFilterList>
              {(item: FacetOption) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterContent>
        </FacetedFilter>
      </main>,
    )

    const clearBtn = screen.getByTestId("coarse-clear").element() as HTMLElement
    const rect = clearBtn.getBoundingClientRect()
    const afterStyle = window.getComputedStyle(clearBtn, "::after")
    // Expanded coarse hit area via ::after (-inset-2 = +16px on each axis).
    const afterWidth = Number.parseFloat(afterStyle.width)
    const afterHeight = Number.parseFloat(afterStyle.height)
    expect(Math.max(rect.width, afterWidth)).toBeGreaterThanOrEqual(44)
    expect(Math.max(rect.height, afterHeight)).toBeGreaterThanOrEqual(44)

    // < lg mobile count badge keeps visible number aria-hidden and provides sr-only text.
    const mobileBadge = document.querySelector<HTMLElement>(
      '[data-faceted-filter-part="count-mobile"]',
    )!
    expect(mobileBadge.querySelector('[aria-hidden="true"]')?.textContent).toBe(
      "3",
    )
    expect(mobileBadge.querySelector(".sr-only")?.textContent).toBe(
      "3 selected",
    )

    await emulateFineDesktop(1280, 800)

    const customScreen = await render(
      <main className="p-6">
        <FacetedFilter
          title="Priority"
          items={PRIORITY_ITEMS}
          defaultValue={["high", "urgent"]}
        >
          <CustomTriggerButton />
          <FacetedFilterContent>
            <FacetedFilterList>
              {(item: FacetOption) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterContent>
        </FacetedFilter>
      </main>,
    )

    expect(
      customScreen.getByTestId("custom-render-trigger").element().textContent,
    ).toContain("2 selected")
    await userEvent.click(customScreen.getByTestId("hook-clear-btn").element())
    await nextFrames(2)
    expect(
      customScreen.getByTestId("hook-clear-btn").element().textContent,
    ).toContain("External clear (0)")
  })

  it("auto-hides empty groups on filter, renders presentation separators with zero axe violations, and renders count={0}", async () => {
    const screen = await render(
      <main className="p-6">
        <FacetedFilterInline title="Grouped Status" items={GROUPED_ITEMS}>
          <FacetedFilterInput placeholder="Filter groups..." />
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
          <FacetedFilterEmpty>No matching items.</FacetedFilterEmpty>
        </FacetedFilterInline>
      </main>,
    )

    await nextFrames(2)
    const initialAxe = await runAxe(screen.container)
    expect(initialAxe.violations).toEqual([])

    // Separator uses role="presentation" inside listbox.
    const separator = screen.container.querySelector(
      '[data-slot="faceted-filter-separator"]',
    )
    expect(separator?.getAttribute("role")).toBe("presentation")

    // count={0} is rendered on Canceled.
    const canceledOption = screen.container.querySelector(
      '[role="option"][data-label="Canceled"]',
    )
    expect(canceledOption?.textContent).toContain("0")

    // Filtering to "Todo" hides the "Closed" group automatically.
    const input = screen.container.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    await userEvent.type(input, "Todo")
    await nextFrames(2)

    const groupLabels = Array.from(
      screen.container.querySelectorAll(
        '[data-slot="faceted-filter-group-label"]',
      ),
    ).map((el) => el.textContent)
    expect(groupLabels).toEqual(["Active"])

    // In inline mode, Escape clears query first and second Escape NEVER clears selection.
    const todoOption = screen.container.querySelector<HTMLElement>(
      '[role="option"][data-label="Todo"]',
    )!
    await userEvent.click(todoOption)
    await nextFrames(2)
    expect(todoOption.getAttribute("aria-selected")).toBe("true")

    input.focus()
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(input.value).toBe("")
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(
      screen.container
        .querySelector('[role="option"][data-label="Todo"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true")
  })

  it("enforces single-mode closeOnSelect and atomic 1->1 replacement with minSelection={1}", async () => {
    const onValueChange = vi.fn()
    const onSelectionLimit = vi.fn()

    function SingleHarness() {
      const [val, setVal] = useState<string | null>("high")
      return (
        <main className="p-6">
          <FacetedFilter
            title="Priority"
            selectionMode="single"
            minSelection={1}
            closeOnSelect={false}
            items={PRIORITY_ITEMS}
            value={val}
            onValueChange={(next) => {
              onValueChange(next)
              setVal(next)
            }}
            onSelectionLimit={onSelectionLimit}
          >
            <FacetedFilterTrigger data-testid="priority-trigger" />
            <FacetedFilterContent>
              <FacetedFilterSelectAll />
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
              <FacetedFilterClose data-testid="close-btn">
                Done
              </FacetedFilterClose>
              <FacetedFilterFooter />
            </FacetedFilterContent>
          </FacetedFilter>
        </main>
      )
    }

    const screen = await render(<SingleHarness />)
    await userEvent.click(
      screen.getByTestId("priority-trigger").element() as HTMLElement,
    )
    await nextFrames(3)

    // SelectAll returns null in single mode.
    expect(
      document.querySelector('[data-slot="faceted-filter-select-all"]'),
    ).toBeNull()

    // Live region is empty on initial mount (no spontaneous mount announcement).
    const liveRegion = document.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-live-region"]',
    )!
    expect(liveRegion.textContent).toBe("")

    // Currently selected option has data-selection-locked="min" + aria-disabled="true" without dimmed data-disabled.
    const highOption = document.querySelector<HTMLElement>(
      '[role="option"][data-label="High"]',
    )!
    expect(highOption.getAttribute("data-selection-locked")).toBe("min")
    expect(highOption.getAttribute("aria-disabled")).toBe("true")
    expect(highOption.hasAttribute("data-disabled")).toBe(false)

    // Clicking selected option is blocked and announces politely.
    await userEvent.click(highOption, { force: true })
    await nextFrames(2)
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onSelectionLimit).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "min-blocked", limit: 1 }),
    )
    expect(liveRegion.textContent).toContain("Select at least 1 option")

    // Clicking another option performs atomic 1 -> 1 replacement (never passing through null).
    const lowOption = document.querySelector<HTMLElement>(
      '[role="option"][data-label="Low"]',
    )!
    await userEvent.click(lowOption)
    await nextFrames(2)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith("low")
    // closeOnSelect={false} keeps popover open.
    expect(
      document.querySelector('[data-faceted-filter-part="content"]'),
    ).not.toBeNull()
  })

  it("enforces maxSelection locks, exact-count deadlock prevention with premature close revert, and out-of-bounds initial values", async () => {
    const limitEvents: FacetedFilterSelectionLimitEvent[] = []
    const onExactChange = vi.fn()
    const onOutOfBoundsChange = vi.fn()

    // 1. Exact-count minSelection === maxSelection === 2 (deadlock prevention + revert on premature close)
    function ExactCountHarness() {
      const [values, setValues] = useState<string[]>(["backlog", "todo"])
      return (
        <main className="p-6">
          <FacetedFilter
            title="Exact Two"
            items={STATUS_ITEMS}
            value={values}
            onValueChange={(next) => {
              onExactChange(next)
              setValues(next)
            }}
            minSelection={2}
            maxSelection={2}
            onSelectionLimit={(ev) => limitEvents.push(ev)}
          >
            <FacetedFilterTrigger data-testid="exact-trigger" />
            <FacetedFilterContent>
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
            </FacetedFilterContent>
          </FacetedFilter>
        </main>
      )
    }

    const screen = await render(<ExactCountHarness />)
    await userEvent.click(
      screen.getByTestId("exact-trigger").element() as HTMLElement,
    )
    await nextFrames(3)

    // At max (2), unselected items are locked with aria-disabled="true" + data-disabled + data-selection-locked="max".
    const doneOption = document.querySelector<HTMLElement>(
      '[role="option"][data-label="Done"]',
    )!
    expect(doneOption.getAttribute("aria-disabled")).toBe("true")
    expect(doneOption.hasAttribute("data-disabled")).toBe(true)
    expect(doneOption.getAttribute("data-selection-locked")).toBe("max")

    // Clicking locked option emits max-blocked and announces politely.
    await userEvent.click(doneOption, { force: true })
    await nextFrames(2)
    expect(limitEvents.at(-1)?.reason).toBe("max-blocked")
    expect(
      document.querySelector('[data-slot="faceted-filter-live-region"]')
        ?.textContent,
    ).toContain("at most 2")

    // Deselect "Todo" -> enters transient uncommitted state (does NOT fire onValueChange yet!) and unlocks "Done".
    const todoOption = document.querySelector<HTMLElement>(
      '[role="option"][data-label="Todo"]',
    )!
    await userEvent.click(todoOption)
    await nextFrames(2)
    expect(onExactChange).not.toHaveBeenCalled()
    expect(doneOption.getAttribute("data-selection-locked")).toBeNull()

    // Closing prematurely while in transient state reverts cleanly back to ["backlog", "todo"].
    await userEvent.keyboard("{Escape}")
    await waitForNoEndingOverlays()
    expect(onExactChange).not.toHaveBeenCalled()

    // Reopen, deselect "Todo", then pick "Done" -> commits ["backlog", "done"] cleanly!
    await userEvent.click(
      screen.getByTestId("exact-trigger").element() as HTMLElement,
    )
    await nextFrames(3)
    expect(
      document
        .querySelector('[role="option"][data-label="Todo"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true")
    await userEvent.click(
      document.querySelector<HTMLElement>(
        '[role="option"][data-label="Todo"]',
      )!,
    )
    await nextFrames(2)
    await userEvent.click(
      document.querySelector<HTMLElement>(
        '[role="option"][data-label="Done"]',
      )!,
    )
    await nextFrames(2)
    expect(onExactChange).toHaveBeenCalledTimes(1)
    expect(onExactChange).toHaveBeenCalledWith(["backlog", "done"])

    // 2. Out-of-bounds initial value (3 items with maxSelection=2) never mutates spontaneously, allows converging.
    const oobScreen = await render(
      <main className="p-6">
        <FacetedFilterInline
          title="OOB"
          items={STATUS_ITEMS}
          defaultValue={["backlog", "todo", "done"]}
          maxSelection={2}
          onValueChange={onOutOfBoundsChange}
        >
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      </main>,
    )
    await nextFrames(2)
    expect(onOutOfBoundsChange).not.toHaveBeenCalled()
    // Deselecting "Done" converges 3 -> 2 cleanly.
    await userEvent.click(
      oobScreen.container.querySelector<HTMLElement>(
        '[role="option"][data-label="Done"]',
      )!,
    )
    await nextFrames(2)
    expect(onOutOfBoundsChange).toHaveBeenCalledWith(["backlog", "todo"])
  })

  it("supports tri-state SelectAll on filtered non-disabled items, preserves out-of-filter selections, and never hijacks Cmd/Ctrl+A", async () => {
    const itemsWithDisabled = createFacetItems<FacetOption<string>>([
      { value: "alpha", label: "Alpha" },
      { value: "apricot", label: "Apricot" },
      { value: "avocado", label: "Avocado", disabled: true },
      { value: "banana", label: "Banana" },
    ])

    const onValueChange = vi.fn()

    const screen = await render(
      <main className="p-6">
        <FacetedFilterInline
          title="Fruits"
          items={itemsWithDisabled}
          defaultValue={["banana"]}
          onValueChange={onValueChange}
        >
          <FacetedFilterInput placeholder="Filter fruits..." />
          <FacetedFilterSelectAll />
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem
                key={item.value}
                value={item.value}
                disabled={item.disabled}
              >
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      </main>,
    )

    await nextFrames(2)

    // SelectAll lives strictly outside role="listbox".
    const listbox = screen.container.querySelector('[role="listbox"]')!
    const selectAll = screen.container.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-select-all"]',
    )!
    expect(listbox.contains(selectAll)).toBe(false)
    expect(selectAll.getAttribute("role")).toBe("checkbox")
    expect(selectAll.getAttribute("aria-checked")).toBe("mixed")

    // Filter to "a" -> matches Alpha, Apricot, Avocado (disabled), Banana (contains 'a'). Filter to "ap" -> only Apricot!
    const input = screen.container.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    await userEvent.type(input, "al")
    await nextFrames(2)
    expect(selectAll.getAttribute("aria-checked")).toBe("false")

    // Clicking SelectAll selects "alpha" while preserving out-of-filter "banana"!
    await userEvent.click(selectAll)
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["banana", "alpha"])
    expect(selectAll.getAttribute("aria-checked")).toBe("true")

    // Clicking SelectAll again deselects "alpha" while STILL preserving "banana"!
    await userEvent.click(selectAll)
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["banana"])
    expect(selectAll.getAttribute("aria-checked")).toBe("false")

    // Genuine WAI-ARIA checkbox semantics: Space toggles, Enter does not; enclosing Label toggles too.
    selectAll.focus()
    await userEvent.keyboard("{Enter}")
    await nextFrames(1)
    expect(selectAll.getAttribute("aria-checked")).toBe("false")
    await userEvent.keyboard(" ")
    await nextFrames(2)
    expect(selectAll.getAttribute("aria-checked")).toBe("true")
    await userEvent.click(
      screen.container.querySelector<HTMLLabelElement>(
        '[data-slot="faceted-filter-select-all-label"]',
      )!,
    )
    await nextFrames(2)
    expect(selectAll.getAttribute("aria-checked")).toBe("false")

    // Clearing filter and selecting all skips disabled "avocado".
    await userEvent.clear(input)
    await nextFrames(2)
    await userEvent.click(selectAll)
    await nextFrames(2)
    const lastValues = onValueChange.mock.calls.at(-1)?.[0] as string[]
    expect(lastValues).toContain("alpha")
    expect(lastValues).toContain("apricot")
    expect(lastValues).toContain("banana")
    expect(lastValues).not.toContain("avocado")

    // Ctrl+A / Meta+A in search input is never intercepted by SelectAll.
    await userEvent.type(input, "alp")
    const beforeCalls = onValueChange.mock.calls.length
    await userEvent.keyboard("{Control>}a{/Control}")
    await nextFrames(1)
    expect(onValueChange.mock.calls.length).toBe(beforeCalls)
  })

  it("distinguishes Clear vs Reset and returns focus synchronously to input or list", async () => {
    const onValueChange = vi.fn()

    const screen = await render(
      <main className="p-6">
        <FacetedFilterInline
          title="Status"
          items={STATUS_ITEMS}
          defaultValue={["todo"]}
          resetValue={["backlog"]}
          onValueChange={onValueChange}
        >
          <FacetedFilterInput placeholder="Search..." />
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
          <FacetedFilterFooter>
            <FacetedFilterClear />
            <FacetedFilterReset />
          </FacetedFilterFooter>
        </FacetedFilterInline>
      </main>,
    )

    const input = screen.container.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    const clearBtn = screen.container.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-clear"]',
    )!
    const resetBtn = screen.container.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-reset"]',
    )!

    expect(clearBtn.disabled).toBe(false)
    expect(resetBtn.disabled).toBe(false)

    // Activate Reset while focused -> restores resetValue ["backlog"], disables Reset, returns focus to input!
    resetBtn.focus()
    await userEvent.click(resetBtn)
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["backlog"])
    expect(resetBtn.disabled).toBe(true)
    expect(document.activeElement).toBe(input)

    // Activate Clear while focused -> empties selection [], disables Clear, enables Reset, returns focus to input!
    clearBtn.focus()
    await userEvent.click(clearBtn)
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith([])
    expect(clearBtn.disabled).toBe(true)
    expect(resetBtn.disabled).toBe(false)
    expect(document.activeElement).toBe(input)
  })

  it("supports searchless keyboard navigation (Arrow/Home/End/Space) and 500ms Intl.Collator prefix typeahead", async () => {
    const onValueChange = vi.fn()

    const screen = await render(
      <main className="p-6">
        <FacetedFilterInline
          title="Searchless"
          items={STATUS_ITEMS}
          onValueChange={onValueChange}
        >
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
          <FacetedFilterFooter />
        </FacetedFilterInline>
      </main>,
    )

    const listbox = screen.container.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-list"]',
    )!
    expect(listbox.getAttribute("tabindex")).toBe("0")

    listbox.focus()
    await nextFrames(2)

    // Type "caf" -> matches "Café Review" diacritic-insensitively via Intl.Collator!
    await userEvent.keyboard("caf")
    await nextFrames(2)
    const highlighted = listbox.querySelector<HTMLElement>(
      '[role="option"][data-highlighted]',
    )
    expect(highlighted?.getAttribute("data-label")).toBe("Café Review")

    // Wait > 500ms for typeahead buffer to reset, then press Space to toggle selection.
    await new Promise((resolve) => setTimeout(resolve, 550))
    await userEvent.keyboard(" ")
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["cafe-review"])

    // Home jumps to first item ("Backlog"); End jumps to last item ("Café Review").
    await userEvent.keyboard("{Home}")
    await nextFrames(2)
    expect(
      listbox
        .querySelector('[role="option"][data-highlighted]')
        ?.getAttribute("data-label"),
    ).toBe("Backlog")

    // Clear in searchless mode returns focus synchronously to listbox!
    const clearBtn = screen.container.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-clear"]',
    )!
    clearBtn.focus()
    await userEvent.click(clearBtn)
    await nextFrames(2)
    expect(document.activeElement).toBe(listbox)
  })

  it("supports selectedOrder='pinned-on-open' without mid-click row jumping and controlled async search with Error/Retry and out-of-window label persistence", async () => {
    // 1. pinned-on-open snapshot stability
    const pinScreen = await render(
      <main className="p-6">
        <FacetedFilter
          title="Pinned"
          items={STATUS_ITEMS}
          defaultValue={["done"]}
          selectedOrder="pinned-on-open"
        >
          <FacetedFilterTrigger data-testid="pinned-trigger" />
          <FacetedFilterContent>
            <FacetedFilterList>
              {(item: FacetOption) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterContent>
        </FacetedFilter>
      </main>,
    )

    await userEvent.click(
      pinScreen.getByTestId("pinned-trigger").element() as HTMLElement,
    )
    await nextFrames(3)

    const getOrder = () =>
      Array.from(document.querySelectorAll('[role="option"]')).map((el) =>
        el.getAttribute("data-label"),
      )

    expect(getOrder()[0]).toBe("Done")

    // Clicking "In Progress" while open MUST NOT jump it to the top mid-click.
    await userEvent.click(
      document.querySelector<HTMLElement>(
        '[role="option"][data-label="In Progress"]',
      )!,
    )
    await nextFrames(2)
    expect(getOrder()[0]).toBe("Done")
    expect(getOrder()[1]).toBe("Backlog")

    // Close and reopen -> snapshot updates to include both "In Progress" and "Done" pinned at top.
    await userEvent.keyboard("{Escape}")
    await waitForNoEndingOverlays()
    await userEvent.click(
      pinScreen.getByTestId("pinned-trigger").element() as HTMLElement,
    )
    await nextFrames(3)
    expect(getOrder().slice(0, 2)).toEqual(["In Progress", "Done"])
    await userEvent.keyboard("{Escape}")
    await waitForNoEndingOverlays()

    // 2. Controlled async search (single mode filter={null} bypass protection, input stays enabled while loading, Empty guarded, Error/Retry outside listbox, out-of-window label persistence).
    const inputDetailsLog: FacetInputChangeDetails[] = []
    const onRetry = vi.fn()

    function AsyncSingleHarness() {
      const [open, setOpen] = useState(false)
      const [query, setQuery] = useState("")
      const [selected, setSelected] = useState<string | null>("u-1")
      const [isLoading, setIsLoading] = useState(true)
      const [error, setError] = useState<Error | null>(null)
      const [remoteItems, setRemoteItems] = useState<readonly FacetOption[]>([
        { value: "u-1", label: "Ada Lovelace" },
      ])

      return (
        <main className="p-6">
          <button
            type="button"
            data-testid="simulate-window-change"
            onClick={() => {
              setIsLoading(false)
              setError(null)
              setRemoteItems([{ value: "u-2", label: "Grace Hopper" }])
              setOpen(true)
            }}
          >
            Change window
          </button>
          <button
            type="button"
            data-testid="simulate-error"
            onClick={() => {
              setIsLoading(false)
              setError(new Error("503 Unavailable"))
              setOpen(true)
            }}
          >
            Trigger error
          </button>
          <button
            type="button"
            data-testid="simulate-empty"
            onClick={() => {
              setIsLoading(false)
              setError(null)
              setRemoteItems([])
              setOpen(true)
            }}
          >
            Trigger empty
          </button>

          <FacetedFilter
            title="Assignee"
            selectionMode="single"
            closeOnSelect={false}
            open={open}
            onOpenChange={(nextOpen, details) => {
              if (
                details.reason === "outside-press" ||
                details.reason === "focus-out"
              ) {
                return
              }
              setOpen(nextOpen)
            }}
            filter={null}
            items={remoteItems}
            value={selected}
            onValueChange={setSelected}
            inputValue={query}
            onInputValueChange={(next, details) => {
              inputDetailsLog.push(details)
              setQuery(next)
            }}
            isLoading={isLoading}
            error={error}
            onRetry={onRetry}
          >
            <FacetedFilterTrigger data-testid="async-trigger" />
            <FacetedFilterContent>
              <FacetedFilterInput placeholder="Search users..." />
              <FacetedFilterLoading>Searching users...</FacetedFilterLoading>
              <FacetedFilterError>
                {(err) => (
                  <>
                    <span>{err instanceof Error ? err.message : "Error"}</span>
                    <FacetedFilterRetry />
                  </>
                )}
              </FacetedFilterError>
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
              <FacetedFilterEmpty>
                {({ inputValue, isEmptyQuery }) =>
                  isEmptyQuery
                    ? "No users available."
                    : `No match for "${inputValue}".`
                }
              </FacetedFilterEmpty>
            </FacetedFilterContent>
          </FacetedFilter>
        </main>
      )
    }

    const asyncScreen = await render(<AsyncSingleHarness />)
    const trigger = asyncScreen
      .getByTestId("async-trigger")
      .element() as HTMLElement
    expect(trigger.textContent).toContain("Ada Lovelace")

    await userEvent.click(trigger)
    await nextFrames(3)

    // Input stays enabled during isLoading, and Empty is suppressed while loading!
    const input = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    expect(input.disabled).toBe(false)
    expect(
      document.querySelector('[data-slot="faceted-filter-loading"]')
        ?.textContent,
    ).toContain("Searching users...")
    expect(
      document.querySelector('[data-slot="faceted-filter-empty"]')?.textContent,
    ).toBe("")

    // Change remote window so u-1 falls out of current items -> trigger STILL displays cached "Ada Lovelace"!
    // AND single mode filter={null} renders strictly the remote window ("Grace Hopper"), never bypassing external filter!
    await userEvent.click(
      asyncScreen.getByTestId("simulate-window-change").element(),
    )
    await nextFrames(2)
    expect(trigger.textContent).toContain("Ada Lovelace")
    const visibleOptions = Array.from(
      document.querySelectorAll('[role="option"]'),
    ).map((el) => el.getAttribute("data-label"))
    expect(visibleOptions).toEqual(["Grace Hopper"])

    // Trigger non-destructive error: stale option stays visible, error + Retry live outside listbox, Empty suppressed!
    await userEvent.click(asyncScreen.getByTestId("simulate-error").element())
    await nextFrames(2)
    const listbox = document.querySelector('[role="listbox"]')!
    const errorBanner = document.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-error"]',
    )!
    const retryBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-retry"]',
    )!
    expect(listbox.contains(errorBanner)).toBe(false)
    expect(errorBanner.textContent).toContain("503 Unavailable")
    const alertBox = errorBanner.querySelector('[data-slot="alert"]')
    expect(alertBox?.getAttribute("role")).toBe("presentation")
    expect(
      errorBanner.querySelector('[data-slot="alert-description"]')?.textContent,
    ).toContain("503 Unavailable")
    expect(
      document.querySelector('[data-slot="faceted-filter-empty"]')?.textContent,
    ).toBe("")
    await userEvent.click(retryBtn)
    expect(onRetry).toHaveBeenCalledTimes(1)

    const errorAxe = await runPortalAxe(
      document.querySelector<HTMLElement>(
        '[data-faceted-filter-part="content"]',
      )!,
    )
    expect(errorAxe.violations).toEqual([])

    // Clear error + empty list -> Empty render function renders query-aware text.
    await userEvent.click(asyncScreen.getByTestId("simulate-empty").element())
    await nextFrames(2)
    expect(
      document.querySelector('[data-slot="faceted-filter-empty"]')?.textContent,
    ).toBe("No users available.")
    const activeInput = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    await userEvent.type(activeInput, "zzz")
    await nextFrames(2)
    expect(
      document.querySelector('[data-slot="faceted-filter-empty"]')?.textContent,
    ).toBe('No match for "zzz".')
    expect(inputDetailsLog.some((d) => d.reason === "input-change")).toBe(true)

    // Closing overlay emits close-reset on controlled input when resetInputOnClose is true.
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(inputDetailsLog.some((d) => d.reason === "escape")).toBe(true)
    await userEvent.type(activeInput, "abc")
    await nextFrames(2)
    await userEvent.click(trigger)
    await waitForNoEndingOverlays()
    expect(inputDetailsLog.some((d) => d.reason === "close-reset")).toBe(true)
  })

  it("does not re-emit close-reset or wipe subsequent queries when using an inline onInputValueChange callback (S1/P1)", async () => {
    const events: Array<{ query: string; reason: string }> = []

    function InlineCallbackHarness() {
      const [values, setValues] = useState<string[]>([])
      const [query, setQuery] = useState("")
      return (
        <main className="p-6">
          <FacetedFilter
            title="Status"
            items={STATUS_ITEMS}
            value={values}
            onValueChange={setValues}
            inputValue={query}
            onInputValueChange={(nextQuery, details) => {
              events.push({ query: nextQuery, reason: details.reason })
              setQuery(nextQuery)
            }}
            resetInputOnClose
          >
            <FacetedFilterTrigger data-testid="inline-cb-trigger" />
            <FacetedFilterContent>
              <FacetedFilterInput placeholder="Search statuses..." />
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
            </FacetedFilterContent>
          </FacetedFilter>
          <output data-testid="controlled-query">{query}</output>
        </main>
      )
    }

    const screen = await render(<InlineCallbackHarness />)
    const trigger = screen
      .getByTestId("inline-cb-trigger")
      .element() as HTMLElement

    // Open, type a query, then close -> emits close-reset exactly once.
    await userEvent.click(trigger)
    await nextFrames(3)
    const firstInput = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    await userEvent.type(firstInput, "todo")
    await nextFrames(2)
    expect(screen.getByTestId("controlled-query").element().textContent).toBe(
      "todo",
    )

    await userEvent.click(trigger)
    await waitForNoEndingOverlays()
    expect(events.filter((e) => e.reason === "close-reset")).toHaveLength(1)
    expect(screen.getByTestId("controlled-query").element().textContent).toBe(
      "",
    )

    // Reopen and type a new query -> MUST NOT wipe query or re-emit close-reset!
    await userEvent.click(trigger)
    await nextFrames(3)
    const secondInput = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    await userEvent.type(secondInput, "done")
    await nextFrames(3)

    expect(secondInput.value).toBe("done")
    expect(screen.getByTestId("controlled-query").element().textContent).toBe(
      "done",
    )
    expect(events.filter((e) => e.reason === "close-reset")).toHaveLength(1)
  })

  it("reports exact post-transition count for max-reached and min-reached selection limit events (S2/P2a)", async () => {
    const limitEvents: FacetedFilterSelectionLimitEvent[] = []

    function BoundsReachedHarness() {
      const [values, setValues] = useState<string[]>(["backlog"])
      return (
        <main className="p-6">
          <FacetedFilter
            title="Status"
            items={STATUS_ITEMS}
            value={values}
            onValueChange={setValues}
            minSelection={1}
            maxSelection={2}
            onSelectionLimit={(event) => limitEvents.push(event)}
          >
            <FacetedFilterTrigger data-testid="bounds-reached-trigger" />
            <FacetedFilterContent>
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
            </FacetedFilterContent>
          </FacetedFilter>
        </main>
      )
    }

    const screen = await render(<BoundsReachedHarness />)
    await userEvent.click(
      screen.getByTestId("bounds-reached-trigger").element() as HTMLElement,
    )
    await nextFrames(3)

    // 1 -> 2 reaches maxSelection={2}: must report count: 2 (not pre-transition 1).
    await userEvent.click(
      document.querySelector<HTMLElement>(
        '[role="option"][data-label="Todo"]',
      )!,
    )
    await nextFrames(2)
    expect(limitEvents).toContainEqual({
      reason: "max-reached",
      limit: 2,
      count: 2,
      value: undefined,
    })

    // 2 -> 1 reaches minSelection={1}: must report count: 1 (not pre-transition 2).
    await userEvent.click(
      document.querySelector<HTMLElement>(
        '[role="option"][data-label="Todo"]',
      )!,
    )
    await nextFrames(2)
    expect(limitEvents).toContainEqual({
      reason: "min-reached",
      limit: 1,
      count: 1,
      value: undefined,
    })
  })

  it("stamps data-faceted-filter-part=trigger and data-active on custom render triggers in FacetedFilterTriggerGroup and returns focus on clear (P2d)", async () => {
    function CustomRenderSplitHarness() {
      const [values, setValues] = useState<string[]>(["todo"])
      return (
        <main className="p-6">
          <FacetedFilter
            title="Status"
            items={STATUS_ITEMS}
            value={values}
            onValueChange={setValues}
          >
            <FacetedFilterTriggerGroup>
              <FacetedFilterTrigger
                render={
                  <button
                    type="button"
                    data-testid="custom-split-trigger"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-sm"
                  />
                }
              >
                <span>Status</span>
                <FacetedFilterTriggerBadges />
              </FacetedFilterTrigger>
              <FacetedFilterTriggerClear data-testid="custom-split-clear" />
            </FacetedFilterTriggerGroup>
            <FacetedFilterContent>
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
            </FacetedFilterContent>
          </FacetedFilter>
        </main>
      )
    }

    const screen = await render(<CustomRenderSplitHarness />)
    const customTrigger = screen
      .getByTestId("custom-split-trigger")
      .element() as HTMLButtonElement
    const clearButton = screen
      .getByTestId("custom-split-clear")
      .element() as HTMLButtonElement

    expect(customTrigger.getAttribute("data-faceted-filter-part")).toBe(
      "trigger",
    )
    expect(customTrigger.hasAttribute("data-active")).toBe(true)

    clearButton.focus()
    expect(document.activeElement).toBe(clearButton)
    await userEvent.click(clearButton)
    await nextFrames(2)

    expect(document.activeElement).toBe(customTrigger)
    expect(customTrigger.hasAttribute("data-active")).toBe(false)
  })

  it("preserves pinned-on-open out-of-window labels after immediate uncheck while open and honors cancelable onOpenChange on single closeOnSelect", async () => {
    const pageOneItems = createFacetItems([
      { value: "alpha", label: "Alpha Option" },
      { value: "beta", label: "Beta Option" },
    ])
    const outOfWindowSelected = [
      { value: "remote-1", label: "Remote Pinned Label" },
    ]

    function PinnedAndVetoHarness() {
      const [multiVal, setMultiVal] = useState<string[]>(["remote-1"])
      const [singleVal, setSingleVal] = useState<string | null>(null)
      const [vetoCount, setVetoCount] = useState(0)

      return (
        <main className="flex gap-4 p-6">
          <FacetedFilter
            title="Remote"
            items={pageOneItems}
            selectedOptions={
              multiVal.includes("remote-1") ? outOfWindowSelected : []
            }
            value={multiVal}
            onValueChange={setMultiVal}
            selectedOrder="pinned-on-open"
          >
            <FacetedFilterTrigger data-testid="pinned-trigger" />
            <FacetedFilterContent>
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
            </FacetedFilterContent>
          </FacetedFilter>

          <FacetedFilter
            title="Veto"
            selectionMode="single"
            closeOnSelect
            items={pageOneItems}
            value={singleVal}
            onValueChange={setSingleVal}
            onOpenChange={(nextOpen, details) => {
              if (!nextOpen) {
                details.cancel()
                setVetoCount((c) => c + 1)
              }
            }}
          >
            <FacetedFilterTrigger data-testid="veto-trigger" />
            <FacetedFilterContent>
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
            </FacetedFilterContent>
          </FacetedFilter>
          <output data-testid="veto-count">{vetoCount}</output>
        </main>
      )
    }

    const screen = await render(<PinnedAndVetoHarness />)

    // 1. Open pinned-on-open filter with out-of-window item, uncheck it -> label stays "Remote Pinned Label" while open.
    await userEvent.click(screen.getByTestId("pinned-trigger"))
    await expect
      .element(page.getByRole("option", { name: "Remote Pinned Label" }))
      .toBeVisible()
    await userEvent.click(
      page.getByRole("option", { name: "Remote Pinned Label" }),
    )
    await nextFrames(2)
    await expect
      .element(page.getByRole("option", { name: "Remote Pinned Label" }))
      .toBeVisible()
    await userEvent.keyboard("{Escape}")
    await waitForNoEndingOverlays()

    // 2. Single-mode closeOnSelect respects cancelable onOpenChange on uncontrolled open state.
    await userEvent.click(screen.getByTestId("veto-trigger"))
    await expect
      .element(page.getByRole("option", { name: "Alpha Option" }))
      .toBeVisible()
    await userEvent.click(page.getByRole("option", { name: "Alpha Option" }))
    await nextFrames(3)
    expect(
      Number(screen.getByTestId("veto-count").element().textContent),
    ).toBeGreaterThanOrEqual(1)
    await expect
      .element(page.getByRole("option", { name: "Alpha Option" }))
      .toBeVisible()
  })

  it("preserves pinned out-of-window selected options on empty query when a custom filter is provided", async () => {
    const windowItems: FacetOption[] = [
      { value: "alpha", label: "Alpha Option" },
      { value: "beta", label: "Beta Option" },
    ]
    const pinnedSelected: FacetOption[] = [
      { value: "remote-1", label: "Remote Pinned Option" },
    ]

    const screen = await render(
      <main className="p-6">
        <FacetedFilterInline
          title="Status"
          items={windowItems}
          defaultValue={["remote-1"]}
          selectedOptions={pinnedSelected}
          selectedOrder="pinned-unmatched"
          filter={(item, query) =>
            item.label.toLowerCase().includes(query.toLowerCase())
          }
        >
          <FacetedFilterInput
            data-testid="custom-filter-input"
            placeholder="Filter..."
          />
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      </main>,
    )

    // On empty query, pinned out-of-window option remains visible alongside window options.
    await expect
      .element(page.getByRole("option", { name: "Remote Pinned Option" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("option", { name: "Alpha Option" }))
      .toBeVisible()

    // Typing a query applies the custom filter to window options.
    await userEvent.type(screen.getByTestId("custom-filter-input"), "beta")
    await nextFrames(2)
    await expect
      .element(page.getByRole("option", { name: "Beta Option" }))
      .toBeVisible()
    expect(document.querySelectorAll('[role="option"]').length).toBe(1)
  })

  it("supports element and function render on Title/Description across inline and popover with ref/style merge and aria-labelledby sync", async () => {
    await page.viewport(1024, 768)
    let outerTitleEl: HTMLHeadingElement | null = null
    let innerTitleEl: HTMLHeadingElement | null = null
    let outerClicks = 0
    let innerClicks = 0

    function RenderTitleHarness() {
      const outerRef = useRef<HTMLHeadingElement | null>(null)
      const innerRef = useRef<HTMLHeadingElement | null>(null)

      return (
        <main className="flex flex-col gap-4 p-6">
          <h1>Workspace</h1>
          <h2>Filters</h2>
          <section>
            <h3>Inline Filter Section</h3>
            <FacetedFilterInline items={STATUS_ITEMS}>
              <FacetedFilterHeader>
                <FacetedFilterTitle
                  ref={(node) => {
                    outerRef.current = node
                    outerTitleEl = node
                  }}
                  onClick={() => {
                    outerClicks += 1
                  }}
                  render={
                    <h4
                      id="inline-custom-heading-id"
                      ref={(node) => {
                        innerRef.current = node
                        innerTitleEl = node
                      }}
                      onClick={() => {
                        innerClicks += 1
                      }}
                    />
                  }
                >
                  Environment Outline Title
                </FacetedFilterTitle>
                <FacetedFilterDescription
                  render={(props) => (
                    <div {...props} data-custom-inline-desc="" />
                  )}
                >
                  Inline description via function render.
                </FacetedFilterDescription>
              </FacetedFilterHeader>
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
            </FacetedFilterInline>
            <h4>Following Subsection</h4>
          </section>

          <FacetedFilter title="Popover Render" items={STATUS_ITEMS}>
            <FacetedFilterTrigger data-testid="popover-render-trigger" />
            <FacetedFilterContent>
              <FacetedFilterHeader>
                <FacetedFilterTitle
                  render={(props) => (
                    <h3
                      {...props}
                      id="popover-fn-heading-id"
                      data-custom-popover-title=""
                    />
                  )}
                >
                  Popover Heading
                </FacetedFilterTitle>
                <FacetedFilterDescription
                  render={<div data-custom-popover-desc="" />}
                >
                  Popover description via element render.
                </FacetedFilterDescription>
              </FacetedFilterHeader>
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
            </FacetedFilterContent>
          </FacetedFilter>
        </main>
      )
    }

    const screen = await render(<RenderTitleHarness />)
    await nextFrames(2)

    const inlineHeading = page
      .getByRole("heading", { level: 4, name: "Environment Outline Title" })
      .element() as HTMLElement
    expect(inlineHeading.id).toBe("inline-custom-heading-id")
    expect(inlineHeading.getAttribute("data-slot")).toBe("faceted-filter-title")
    expect(inlineHeading.getAttribute("data-faceted-filter-part")).toBe("title")
    expect(outerTitleEl).toBe(inlineHeading)
    expect(innerTitleEl).toBe(inlineHeading)

    const inlineRegion = page
      .getByRole("region", { name: "Environment Outline Title" })
      .element() as HTMLElement
    expect(inlineRegion.getAttribute("aria-labelledby")).toBe(
      "inline-custom-heading-id",
    )

    await userEvent.click(inlineHeading)
    expect(outerClicks).toBe(1)
    expect(innerClicks).toBe(1)

    const inlineDesc = document.querySelector<HTMLElement>(
      '[data-custom-inline-desc=""]',
    )
    expect(inlineDesc).not.toBeNull()
    expect(inlineDesc?.getAttribute("data-slot")).toBe(
      "faceted-filter-description",
    )
    expect(inlineDesc?.getAttribute("data-faceted-filter-part")).toBe(
      "description",
    )

    expect((await runAxe(document.body)).violations).toEqual([])

    // Popover mode also forwards render on Title & Description
    await userEvent.click(screen.getByTestId("popover-render-trigger"))
    await nextFrames(3)

    const popoverHeading = document.querySelector<HTMLElement>(
      '[data-custom-popover-title=""]',
    )
    expect(popoverHeading?.tagName).toBe("H3")
    expect(popoverHeading?.id).toBe("popover-fn-heading-id")
    expect(popoverHeading?.getAttribute("data-faceted-filter-part")).toBe(
      "title",
    )
    const popoverDialog = page
      .getByRole("dialog", { name: "Popover Heading" })
      .element() as HTMLElement
    expect(popoverDialog.getAttribute("aria-labelledby")).toBe(
      "popover-fn-heading-id",
    )
    const popoverDesc = document.querySelector<HTMLElement>(
      '[data-custom-popover-desc=""]',
    )
    expect(popoverDesc?.tagName).toBe("DIV")
    expect(popoverDesc?.getAttribute("data-faceted-filter-part")).toBe(
      "description",
    )
    expect((await runPortalAxe()).violations).toEqual([])
  })

  it("clamps Popover height to --available-height so tall lists stay inside short 375x667 viewports", async () => {
    await page.viewport(375, 667)
    const manyItems = createFacetItems<FacetOption<string>>(
      Array.from({ length: 24 }, (_, idx) => ({
        value: `item-${idx}`,
        label: `Option ${idx + 1}`,
      })),
    )

    const screen = await render(
      <div className="pt-[315px] px-4">
        <FacetedFilter title="Many Options" items={manyItems}>
          <FacetedFilterTrigger data-testid="short-vp-trigger" />
          <FacetedFilterContent side="bottom" sideOffset={6}>
            <FacetedFilterHeader>
              <FacetedFilterTitle>Many Options</FacetedFilterTitle>
            </FacetedFilterHeader>
            <FacetedFilterInput placeholder="Filter..." />
            <FacetedFilterList>
              {(item: FacetOption) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterFooter>
              <FacetedFilterClear />
            </FacetedFilterFooter>
          </FacetedFilterContent>
        </FacetedFilter>
      </div>,
    )

    await userEvent.click(screen.getByTestId("short-vp-trigger"))
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .not.toBeNull()
    await nextFrames(4)

    const popup = document.querySelector<HTMLElement>(
      '[data-faceted-filter-part="content"]',
    )!
    const popupRect = popup.getBoundingClientRect()
    expect(popupRect.top).toBeGreaterThanOrEqual(0)
    expect(popupRect.bottom).toBeLessThanOrEqual(window.innerHeight)

    const viewport = popup.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-viewport"]',
    )!
    expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight)
  })

  it("does not scroll the host window when FacetedFilterInline mounts below the fold with pre-selected items, while still scrolling its own viewport", async () => {
    await page.viewport(1280, 800)
    window.scrollTo(0, 0)

    // 1. Unbounded below-the-fold FacetedFilterInline with pre-selected item must leave window.scrollY at 0.
    const unboundedView = await render(
      <main className="p-4">
        <div className="h-[1600px]" aria-hidden="true" />
        <FacetedFilterInline
          title="Environment"
          items={STATUS_ITEMS}
          defaultValue={["backlog"]}
        >
          <FacetedFilterInput placeholder="Filter environment..." />
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      </main>,
    )

    await nextFrames(6)
    expect(window.scrollY).toBe(0)
    await unboundedView.unmount()

    // 2. Scrollable below-the-fold FacetedFilterInline with a deep pre-selected item scrolls only its internal viewport, never window.
    window.scrollTo(0, 0)
    const manyItems = createFacetItems<FacetOption<string>>(
      Array.from({ length: 24 }, (_, idx) => ({
        value: `env-${idx}`,
        label: `Environment ${idx + 1}`,
      })),
    )

    const boundedView = await render(
      <main className="p-4">
        <div className="h-[1600px]" aria-hidden="true" />
        <FacetedFilterInline
          title="Environments"
          className="max-h-56"
          items={manyItems}
          defaultValue={["env-18"]}
        >
          <FacetedFilterInput placeholder="Filter environments..." />
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      </main>,
    )

    await nextFrames(6)
    expect(window.scrollY).toBe(0)

    const viewport = boundedView.container.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-viewport"]',
    )!
    expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight)
    expect(viewport.scrollTop).toBeGreaterThan(0)

    const selectedOption = boundedView.container.querySelector<HTMLElement>(
      '[role="option"][aria-selected="true"]',
    )!
    const vpRect = viewport.getBoundingClientRect()
    const optRect = selectedOption.getBoundingClientRect()
    expect(optRect.top).toBeGreaterThanOrEqual(vpRect.top - 1)
    expect(optRect.bottom).toBeLessThanOrEqual(vpRect.bottom + 1)

    // 3. Active keyboard navigation inside the bounded inline list keeps scrolling only the internal viewport.
    const input = boundedView.container.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    input.focus({ preventScroll: true })
    const scrollYBeforeNav = window.scrollY
    await userEvent.keyboard("{Home}")
    await nextFrames(4)
    expect(viewport.scrollTop).toBeLessThanOrEqual(8)
    expect(window.scrollY).toBe(scrollYBeforeNav)

    await userEvent.keyboard("{End}")
    await nextFrames(4)
    expect(viewport.scrollTop).toBeGreaterThan(0)
    expect(window.scrollY).toBe(scrollYBeforeNav)
    await boundedView.unmount()
  })

  it("guards IME Escape, preserves search on ignored controlled close, resets once on close, and enforces 44px coarse targets", async () => {
    const controlledReasons: FacetInputChangeDetails["reason"][] = []

    function ControlledIgnoreThenExternalHarness() {
      const [open, setOpen] = useState(true)
      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="outside-btn"
            onClick={() => setOpen(false)}
          >
            Force Close
          </button>
          <button
            type="button"
            data-testid="reopen-btn"
            onClick={() => setOpen(true)}
          >
            Reopen
          </button>
          <FacetedFilter
            title="Controlled"
            items={STATUS_ITEMS}
            open={open}
            onOpenChange={() => {
              // Deliberately ignore close requests while keeping open={true}
            }}
            onInputValueChange={(_val, details) => {
              controlledReasons.push(details.reason)
            }}
          >
            <FacetedFilterTrigger />
            <FacetedFilterContent>
              <FacetedFilterInput placeholder="Search controlled..." />
              <FacetedFilterList>
                {(item: FacetOption) => (
                  <FacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
            </FacetedFilterContent>
          </FacetedFilter>
        </main>
      )
    }

    const controlledView = await render(<ControlledIgnoreThenExternalHarness />)
    await nextFrames(3)
    const controlledInput = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    await userEvent.type(controlledInput, "done")
    expect(controlledInput.value).toBe("done")

    // 1. IME Escape (isComposing=true and keyCode=229) MUST NOT clear query
    const composingEsc = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(composingEsc, "isComposing", { value: true })
    controlledInput.dispatchEvent(composingEsc)
    await nextFrames(2)
    expect(controlledInput.value).toBe("done")

    const keyCode229Esc = new KeyboardEvent("keydown", {
      key: "Escape",
      keyCode: 229,
      bubbles: true,
      cancelable: true,
    })
    controlledInput.dispatchEvent(keyCode229Esc)
    await nextFrames(2)
    expect(controlledInput.value).toBe("done")

    // 2. Ignored controlled close (open stays true) MUST preserve search & NOT emit close-reset
    controlledReasons.length = 0
    document.body.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, cancelable: true }),
    )
    await nextFrames(3)
    expect(controlledInput.value).toBe("done")
    expect(controlledReasons).not.toContain("close-reset")

    // 3. External controlled open: true -> false resets search ONCE cleanly
    await userEvent.click(controlledView.getByTestId("outside-btn"))
    await waitForNoEndingOverlays()
    expect(controlledReasons.filter((r) => r === "close-reset")).toHaveLength(1)

    await userEvent.click(controlledView.getByTestId("reopen-btn"))
    await nextFrames(3)
    const reopenedInput = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    expect(reopenedInput.value).toBe("")
    await controlledView.unmount()

    // 4. Uncontrolled close batches input reset synchronously in close handler (no double close-reset)
    const uncontrolledReasons: FacetInputChangeDetails["reason"][] = []
    const uncontrolledView = await render(
      <main className="p-4">
        <FacetedFilter
          title="Uncontrolled"
          items={STATUS_ITEMS}
          defaultOpen
          onInputValueChange={(_val, details) => {
            uncontrolledReasons.push(details.reason)
          }}
        >
          <FacetedFilterTrigger />
          <FacetedFilterContent>
            <FacetedFilterInput placeholder="Search uncontrolled..." />
            <FacetedFilterList>
              {(item: FacetOption) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterContent>
        </FacetedFilter>
      </main>,
    )
    await nextFrames(3)
    const uncInput = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    await userEvent.type(uncInput, "todo")
    uncontrolledReasons.length = 0
    await userEvent.click(document.body)
    await nextFrames(3)
    expect(uncontrolledReasons.filter((r) => r === "close-reset")).toHaveLength(
      1,
    )
    await uncontrolledView.unmount()

    // 5. Coarse-pointer 44x44px ergonomics geometry on Retry, LoadMore Retry, standalone Item & SelectAll
    await emulateCoarseTouch(390, 844)
    const coarseView = await render(
      <main className="p-4">
        <FacetedFilterInline
          title="Coarse Ergonomics"
          items={STATUS_ITEMS}
          error={new Error("Primary failure")}
          onRetry={() => {}}
          hasMore
          loadMoreError={new Error("Page 2 failure")}
          onRetryLoadMore={() => {}}
        >
          <FacetedFilterError>
            Failed
            <FacetedFilterRetry />
          </FacetedFilterError>
          <FacetedFilterViewport className="max-h-64">
            <FacetedFilterList>
              {(item: FacetOption) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterLoadMore />
          </FacetedFilterViewport>
        </FacetedFilterInline>
        <FacetedFilterInline title="Coarse Select All" items={STATUS_ITEMS}>
          <FacetedFilterSelectAll />
          <FacetedFilterList>
            {(item: FacetOption) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      </main>,
    )
    await nextFrames(3)

    const retryRect = coarseView.container
      .querySelector<HTMLElement>('[data-slot="faceted-filter-retry"]')!
      .getBoundingClientRect()
    expect(retryRect.height).toBeGreaterThanOrEqual(44)
    expect(retryRect.width).toBeGreaterThanOrEqual(44)

    const loadMoreRetryRect = coarseView.container
      .querySelector<HTMLElement>(
        '[data-slot="faceted-filter-load-more-retry"]',
      )!
      .getBoundingClientRect()
    expect(loadMoreRetryRect.height).toBeGreaterThanOrEqual(44)
    expect(loadMoreRetryRect.width).toBeGreaterThanOrEqual(44)

    const itemRect = coarseView.container
      .querySelector<HTMLElement>('[data-slot="faceted-filter-item"]')!
      .getBoundingClientRect()
    expect(itemRect.height).toBeGreaterThanOrEqual(44)

    const selectAllLabel = coarseView.container.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-select-all-label"]',
    )!
    expect(
      selectAllLabel.getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)
    const selectAllEl = coarseView.container.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-select-all"]',
    )!
    expect(selectAllEl.hasAttribute("data-unchecked")).toBe(true)
    expect(selectAllEl.hasAttribute("data-state")).toBe(false)

    await coarseView.unmount()
  })
})
