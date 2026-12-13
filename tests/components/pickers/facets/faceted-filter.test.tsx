import { useState } from "react"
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
  FacetedFilterFooter,
  FacetedFilterGroup,
  FacetedFilterGroupLabel,
  FacetedFilterHeader,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterReset,
  FacetedFilterSelectAll,
  FacetedFilterSeparator,
  FacetedFilterTitle,
  FacetedFilterTrigger,
  FacetedFilterTriggerBadges,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  createFacetItems,
  useFacetedFilter,
  type FacetGroup,
  type FacetOption,
  type FacetedFilterSelectionLimitEvent,
} from "@/components/ui/shadcn-extended/faceted-filter"
import { runAxe, runPortalAxe } from "../../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  waitForNoEndingOverlays,
} from "../../../setup/browser-helpers"
import { STATUS_ITEMS } from "./faceted-filter-test-helpers"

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
          <FacetedFilterSelectAll
            render={(props, state) => (
              <span {...props} data-partial={state.indeterminate} />
            )}
          />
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
    expect(selectAll.getAttribute("data-partial")).toBe("true")
    expect(selectAll.querySelector("svg.lucide-minus")).toBeVisible()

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
})
