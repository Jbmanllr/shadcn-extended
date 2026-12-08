import { memo, Profiler, useEffect, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  useFacetedFilterActions,
  useFacetedFilterMeta,
} from "@/components/ui/faceted-filter-core"
import {
  FacetedFilterClear,
  FacetedFilterCollection,
  FacetedFilterEmpty,
  FacetedFilterFooter,
  FacetedFilterGroup,
  FacetedFilterGroupLabel,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterReset,
  FacetedFilterSelectAll,
  FacetedFilterSeparator,
  FacetedFilterTrigger,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  FacetedFilterViewport,
} from "@/components/ui/faceted-filter"
import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterApply,
  ResponsiveFacetedFilterCancel,
  ResponsiveFacetedFilterClear,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterDescription,
  ResponsiveFacetedFilterEmpty,
  ResponsiveFacetedFilterFooter,
  ResponsiveFacetedFilterHeader,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterLoading,
  ResponsiveFacetedFilterReset,
  ResponsiveFacetedFilterStatus,
  ResponsiveFacetedFilterTitle,
  ResponsiveFacetedFilterTrigger,
  ResponsiveFacetedFilterTriggerClear,
  ResponsiveFacetedFilterTriggerGroup,
  createFacetItems,
  type FacetGroup,
  type FacetInputChangeDetails,
  type FacetOption,
} from "@/components/ui/responsive-faceted-filter"
import {
  ResponsiveFiltersProvider,
  areFilterRecordsEqual,
  countActiveFilters,
  type HubFacetShellProps,
  type ResponsiveFiltersContextValue,
  type ResponsiveFiltersSurface,
} from "@/lib/responsive-filters-context"
import type { StagedDismissPolicy } from "@/components/ui/selection-commit"
import { FacetedFilterShowcase } from "../../../../apps/docs/src/playgrounds/faceted-filter-showcase"
import { ResponsiveFacetedFilterDemo } from "../../../../registry/base/examples/pickers/responsive-faceted-filter-demo"
import { runAxe } from "../../../setup/axe"
import {
  dispatchTouchTap,
  expectCenteredVerticalSeparator,
  expectVisuallyChecked,
  nextFrames,
  resetEmulation,
} from "../../../setup/browser-helpers"

const STATUS_ITEMS = createFacetItems<FacetOption<string>>([
  { value: "backlog", label: "Backlog", count: 14 },
  { value: "todo", label: "Todo", count: 9 },
  { value: "in-progress", label: "In Progress", count: 6 },
  { value: "done", label: "Done", count: 23 },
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

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

function StandaloneFacetHarness({
  initialValue = ["todo"],
  resetValue,
  dismissPolicy = "discard",
  showAllFooterActions = false,
  showLoadingAndStatus = false,
  onValueChange,
  onCancel,
  onDirtyDismissAttempt,
}: {
  readonly initialValue?: string[]
  readonly resetValue?: string[]
  readonly dismissPolicy?: StagedDismissPolicy
  readonly showAllFooterActions?: boolean
  readonly showLoadingAndStatus?: boolean
  readonly onValueChange?: (next: string[]) => void
  readonly onCancel?: (draft: unknown) => void
  readonly onDirtyDismissAttempt?: () => void
}) {
  const [value, setValue] = useState<string[]>(initialValue)

  return (
    <div className="p-4">
      <ResponsiveFacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        value={value}
        resetValue={resetValue ?? initialValue}
        onValueChange={(next) => {
          setValue(next)
          onValueChange?.(next)
        }}
        responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
        dismissPolicy={dismissPolicy}
        onCancel={(draft) => onCancel?.(draft)}
        onDirtyDismissAttempt={() => onDirtyDismissAttempt?.()}
      >
        <ResponsiveFacetedFilterTrigger data-testid="status-trigger" />
        <ResponsiveFacetedFilterContent>
          <ResponsiveFacetedFilterHeader>
            <ResponsiveFacetedFilterTitle>
              Filter status
            </ResponsiveFacetedFilterTitle>
            <ResponsiveFacetedFilterDescription>
              Choose one or more statuses.
            </ResponsiveFacetedFilterDescription>
          </ResponsiveFacetedFilterHeader>
          <ResponsiveFacetedFilterInput placeholder="Filter status..." />
          {showLoadingAndStatus ? (
            <>
              <ResponsiveFacetedFilterLoading>
                Loading options...
              </ResponsiveFacetedFilterLoading>
              <ResponsiveFacetedFilterStatus>
                5 statuses available
              </ResponsiveFacetedFilterStatus>
            </>
          ) : null}
          <ResponsiveFacetedFilterList>
            {(item) => (
              <ResponsiveFacetedFilterItem
                key={item.value}
                value={item.value}
                count={item.count}
              >
                {item.label}
              </ResponsiveFacetedFilterItem>
            )}
          </ResponsiveFacetedFilterList>
          <ResponsiveFacetedFilterEmpty>
            No matching statuses.
          </ResponsiveFacetedFilterEmpty>
          {showAllFooterActions ? (
            <ResponsiveFacetedFilterFooter>
              <ResponsiveFacetedFilterClear />
              <ResponsiveFacetedFilterReset />
              <ResponsiveFacetedFilterCancel />
              <ResponsiveFacetedFilterApply />
            </ResponsiveFacetedFilterFooter>
          ) : (
            <ResponsiveFacetedFilterFooter />
          )}
        </ResponsiveFacetedFilterContent>
      </ResponsiveFacetedFilter>
      <output data-testid="committed-output">{value.join(",")}</output>
    </div>
  )
}

describe("ResponsiveFacetedFilter standalone popover (immediate)", () => {
  it("commits selections immediately, filters accent- and keyword-insensitively, renders inline Empty/Loading/Status outside listbox, and passes axe", async () => {
    await page.viewport(1280, 800)
    const onValueChange = vi.fn()

    const view = await render(
      <StandaloneFacetHarness
        initialValue={["todo"]}
        showLoadingAndStatus
        onValueChange={onValueChange}
      />,
    )

    const trigger = view.getByTestId("status-trigger")
    expect(trigger.element().textContent).toContain("Todo")

    const closedAxe = await runAxe(document.body)
    expect(closedAxe.violations).toEqual([])

    await userEvent.click(trigger)

    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("popover")

    // Staged footer auto-hides in immediate mode.
    expect(
      document.querySelector('[data-slot="responsive-faceted-filter-footer"]'),
    ).toBeNull()

    // Inline Loading & Status render outside role="listbox".
    const listbox = document.querySelector('[role="listbox"]')
    const loadingEl = document.querySelector(
      '[data-slot="faceted-filter-loading"]',
    )
    const statusEl = document.querySelector(
      '[data-slot="faceted-filter-status"]',
    )
    const emptyEl = document.querySelector('[data-slot="faceted-filter-empty"]')
    expect(listbox).not.toBeNull()
    expect(loadingEl).not.toBeNull()
    expect(statusEl).not.toBeNull()
    expect(emptyEl).not.toBeNull()
    expect(listbox?.contains(loadingEl)).toBe(false)
    expect(listbox?.contains(statusEl)).toBe(false)
    expect(listbox?.contains(emptyEl)).toBe(false)

    // Clicking "Done" commits immediately and updates trigger badge.
    await userEvent.click(view.getByRole("option", { name: /Done/ }))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["todo", "done"])
    expect(trigger.element().textContent).toContain("Done")

    // Accent-insensitive filtering: "cafe" matches "Café Review".
    const input = view.getByPlaceholder("Filter status...")
    await userEvent.fill(input, "cafe")
    await expect
      .poll(() => document.querySelectorAll('[role="option"]').length)
      .toBe(1)
    expect(document.querySelector('[role="option"]')?.textContent).toContain(
      "Café Review",
    )

    // Keyword filtering: "coffee" matches "Café Review".
    await userEvent.fill(input, "coffee")
    await expect
      .poll(() => document.querySelectorAll('[role="option"]').length)
      .toBe(1)

    // Unmatched query displays inline Empty state cleanly.
    await userEvent.fill(input, "zzzz-no-match")
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="faceted-filter-empty"]')
          ?.textContent?.trim(),
      )
      .toBe("No matching statuses.")

    const emptyAxe = await runAxe(document.body)
    expect(emptyAxe.violations).toEqual([])

    await view.unmount()
  })
})

describe("ResponsiveFacetedFilter standalone drawer and sheet (staged)", () => {
  it("stages edits on Drawer without flickering trigger badges, supports Clear/Reset/Cancel/Apply, and passes axe", async () => {
    await page.viewport(375, 812)
    const onValueChange = vi.fn()
    const onCancel = vi.fn()

    const view = await render(
      <StandaloneFacetHarness
        initialValue={["todo"]}
        showAllFooterActions
        onValueChange={onValueChange}
        onCancel={onCancel}
      />,
    )

    const trigger = view.getByTestId("status-trigger")
    const committedOutput = view.getByTestId("committed-output")
    expect(committedOutput.element().textContent).toBe("todo")

    await userEvent.click(trigger)
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    // Select "Backlog" and "Done" in draft — committed value and trigger must NOT change yet.
    await userEvent.click(view.getByRole("option", { name: /Backlog/ }))
    await userEvent.click(view.getByRole("option", { name: /Done/ }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(committedOutput.element().textContent).toBe("todo")
    expect(trigger.element().textContent).toContain("Todo")
    expect(trigger.element().textContent).not.toContain("Backlog")

    // Clear empties the Staged Draft without closing Drawer.
    await userEvent.click(view.getByRole("button", { name: "Clear" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(
      document.querySelector('[data-faceted-filter-part="content"]'),
    ).not.toBeNull()

    // Reset restores configured resetValue ("todo") without closing Drawer.
    await userEvent.click(view.getByRole("button", { name: "Reset" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(
      view
        .getByRole("option", { name: /Todo/ })
        .element()
        .getAttribute("aria-selected"),
    ).toBe("true")

    // Make a dirty edit and Cancel — discards draft and closes Drawer.
    await userEvent.click(view.getByRole("option", { name: /In Progress/ }))
    await userEvent.click(view.getByRole("button", { name: "Cancel" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalledTimes(1)
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()

    // Reopen, edit, and Apply — commits once and updates trigger badge.
    await userEvent.click(trigger)
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    await userEvent.click(view.getByRole("option", { name: /In Progress/ }))
    const openAxe = await runAxe(document.body)
    expect(openAxe.violations).toEqual([])

    await userEvent.click(view.getByRole("button", { name: "Apply" }))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["todo", "in-progress"])
    expect(committedOutput.element().textContent).toBe("todo,in-progress")
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()

    await view.unmount()
  })

  it("enforces dismissPolicy ('prevent' and 'commit') and works on Sheet with axe compliance", async () => {
    await page.viewport(700, 812) // sm -> sheet
    const onValueChange = vi.fn()
    const onDirtyDismissAttempt = vi.fn()

    const view = await render(
      <StandaloneFacetHarness
        initialValue={["todo"]}
        dismissPolicy="prevent"
        showAllFooterActions
        onValueChange={onValueChange}
        onDirtyDismissAttempt={onDirtyDismissAttempt}
      />,
    )

    await userEvent.click(view.getByTestId("status-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")

    const sheetAxe = await runAxe(document.body)
    expect(sheetAxe.violations).toEqual([])

    // Make draft dirty and press Escape -> prevented!
    await userEvent.click(view.getByRole("option", { name: /Done/ }))
    await userEvent.keyboard("{Escape}")
    await nextFrames(4)
    expect(onDirtyDismissAttempt).toHaveBeenCalledTimes(1)
    expect(
      document.querySelector('[data-faceted-filter-part="content"]'),
    ).not.toBeNull()
    expect(onValueChange).not.toHaveBeenCalled()

    // Explicit Cancel still closes cleanly.
    await userEvent.click(view.getByRole("button", { name: "Cancel" }))
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()

    await view.unmount()

    // Now test dismissPolicy="commit".
    const onCommitDismiss = vi.fn()
    const commitView = await render(
      <StandaloneFacetHarness
        initialValue={["todo"]}
        dismissPolicy="commit"
        onValueChange={onCommitDismiss}
      />,
    )

    await userEvent.click(commitView.getByTestId("status-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")

    await userEvent.click(commitView.getByRole("option", { name: /Backlog/ }))
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()
    expect(onCommitDismiss).toHaveBeenCalledTimes(1)
    expect(onCommitDismiss).toHaveBeenLastCalledWith(["todo", "backlog"])

    await commitView.unmount()
  })

  it("latches staged mode across live Drawer -> Popover resize when holding dirty edits", async () => {
    await page.viewport(375, 812)
    const onValueChange = vi.fn()

    const view = await render(
      <StandaloneFacetHarness
        initialValue={["todo"]}
        onValueChange={onValueChange}
      />,
    )

    await userEvent.click(view.getByTestId("status-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    await userEvent.click(view.getByRole("option", { name: /Backlog/ }))
    expect(onValueChange).not.toHaveBeenCalled()

    // Live resize to desktop popover breakpoint while dirty.
    await page.viewport(1280, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("popover")

    // Latched staged footer stays mounted and uncommitted until Apply.
    expect(
      document.querySelector('[data-slot="responsive-faceted-filter-footer"]'),
    ).not.toBeNull()
    expect(onValueChange).not.toHaveBeenCalled()

    await userEvent.click(view.getByRole("button", { name: "Apply" }))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["todo", "backlog"])

    await view.unmount()
  })
})

describe("ResponsiveFacetedFilter touch-safe initialFocus, searchless navigation, and single selectionMode", () => {
  it("focuses search input on keyboard open and popup (not input) on touch open", async () => {
    await page.viewport(375, 812)

    const view = await render(<StandaloneFacetHarness />)
    const triggerEl = view
      .getByTestId("status-trigger")
      .element() as HTMLElement

    // Keyboard open -> focuses input (preserving stock input-group-control data-slot for InputGroup focus ring).
    triggerEl.focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(() =>
        document.activeElement?.getAttribute("data-faceted-filter-part"),
      )
      .toBe("input")
    expect(document.activeElement?.getAttribute("data-slot")).toBe(
      "input-group-control",
    )

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()

    // Touch open -> focuses popup, NOT input (prevents auto-opening mobile keyboard).
    await dispatchTouchTap(triggerEl)
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .not.toBeNull()
    await nextFrames(4)
    expect(document.activeElement?.tagName.toLowerCase()).not.toBe("input")

    await view.unmount()
  })

  it("supports searchless facet keyboard navigation (falling back to listRef) and single selectionMode", async () => {
    await page.viewport(1280, 800)
    const onValueChange = vi.fn()

    function SearchlessSingleHarness() {
      const [priority, setPriority] = useState<string | null>(null)
      return (
        <div className="p-4">
          <ResponsiveFacetedFilter
            title="Priority"
            selectionMode="single"
            items={PRIORITY_ITEMS}
            value={priority}
            onValueChange={(next) => {
              setPriority(next)
              onValueChange(next)
            }}
            responsive={{ base: "drawer", lg: "popover" }}
          >
            <ResponsiveFacetedFilterTrigger data-testid="priority-trigger" />
            <ResponsiveFacetedFilterContent>
              <ResponsiveFacetedFilterList>
                {(item) => (
                  <ResponsiveFacetedFilterItem
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </ResponsiveFacetedFilterItem>
                )}
              </ResponsiveFacetedFilterList>
              <ResponsiveFacetedFilterFooter />
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
          <output data-testid="priority-output">{priority ?? "none"}</output>
        </div>
      )
    }

    const view = await render(<SearchlessSingleHarness />)
    const triggerEl = view
      .getByTestId("priority-trigger")
      .element() as HTMLElement

    // Keyboard open without ResponsiveFacetedFilterInput -> focuses listbox.
    triggerEl.focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(() => document.activeElement?.getAttribute("data-slot"))
      .toBe("faceted-filter-list")

    // Navigate with ArrowDown twice (null -> "low" -> "medium") and select via Enter in single mode (auto-commits & closes).
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}")
    await expect
      .poll(() => view.getByTestId("priority-output").element().textContent)
      .toBe("medium")
    expect(onValueChange).toHaveBeenLastCalledWith("medium")
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()

    // Reopen and click the already-selected option ("Medium") -> toggles off to null.
    await userEvent.click(view.getByTestId("priority-trigger"))
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .not.toBeNull()
    await userEvent.click(view.getByRole("option", { name: "Medium" }))
    await expect
      .poll(() => view.getByTestId("priority-output").element().textContent)
      .toBe("none")
    expect(onValueChange).toHaveBeenLastCalledWith(null)

    // Switch to mobile Drawer (staged default) -> selecting options stays staged until Apply.
    await page.viewport(375, 812)
    await userEvent.click(view.getByTestId("priority-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    onValueChange.mockClear()
    await userEvent.click(view.getByRole("option", { name: "High" }))
    await userEvent.click(view.getByRole("option", { name: "Urgent" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(view.getByTestId("priority-output").element().textContent).toBe(
      "none",
    )

    await userEvent.click(view.getByRole("button", { name: "Apply" }))
    await expect
      .poll(() => view.getByTestId("priority-output").element().textContent)
      .toBe("urgent")
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith("urgent")

    await view.unmount()
  })
})

describe("ResponsiveFacetedFilter in hub", () => {
  function createMockHub(options: {
    surface: ResponsiveFiltersSurface
    hasHubState: boolean
    value?: Record<string, unknown>
    committedValue?: Record<string, unknown>
    onSetFilter?: (name: string, next: unknown) => void
    onClearFilter?: (name: string, emptyValue?: unknown) => void
  }): ResponsiveFiltersContextValue {
    const value = options.value ?? { status: ["todo"] }
    const committedValue = options.committedValue ?? { status: ["todo"] }

    const StubHubFacetShell = ({
      name,
      title,
      activeCount,
      summary,
      canClear,
      onClear,
      children,
    }: HubFacetShellProps) => (
      <section
        data-testid={`hub-shell-${name}`}
        data-active-count={String(activeCount)}
        data-summary={typeof summary === "string" ? summary : ""}
      >
        <div>
          <span>{title}</span>
          {canClear ? (
            <button
              type="button"
              data-testid="hub-shell-clear"
              onClick={onClear}
            >
              Clear facet
            </button>
          ) : null}
        </div>
        {children}
      </section>
    )

    const emptyFilters: Record<string, unknown> = { status: [] }
    const isEmpty = countActiveFilters(value) === 0

    return {
      state: {
        value,
        committedValue,
        resetValue: emptyFilters,
        mode: options.surface === "bar" ? "immediate" : "staged",
        isDirty: !areFilterRecordsEqual(value, committedValue),
        isEmpty,
        canCommit: true,
        canClear: !isEmpty,
        canReset: !areFilterRecordsEqual(value, emptyFilters),
        activeCount: countActiveFilters(value),
        committedActiveCount: countActiveFilters(committedValue),
        surface: options.surface,
        edge: options.surface === "bar" ? undefined : "bottom",
        open: true,
        activeFacet: "status",
      },
      actions: {
        setFilter: (name, next) => {
          const prev = value[name]
          const resolved =
            typeof next === "function"
              ? (next as (p: unknown) => unknown)(prev)
              : next
          options.onSetFilter?.(String(name), resolved)
        },
        clearFilter: (name, emptyValue) => {
          options.onClearFilter?.(String(name), emptyValue)
        },
        resetFilter: vi.fn(),
        discardFilter: vi.fn(),
        commit: vi.fn(() => true),
        clearAll: vi.fn(),
        resetAll: vi.fn(),
        discardAll: vi.fn(),
        cancel: vi.fn(),
        openFacet: vi.fn(),
        closeFacet: vi.fn(),
        registerSliceConstraint: vi.fn(() => () => {}),
      },
      meta: {
        HubFacetShell: StubHubFacetShell,
        hasHubState: options.hasHubState,
        emptyFilters,
        resetFilters: emptyFilters,
        dismissPolicy: "discard",
      },
    }
  }

  it("locks to popover on 'bar', delegates to HubFacetShell on 'drawer', and emits dev-only hub-conflict warning when per-facet value/onValueChange is passed without hub-level state", async () => {
    // Even on phone viewport, hub surface="bar" locks facet to "popover".
    await page.viewport(375, 812)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const setFilterSpy = vi.fn()
    const clearFilterSpy = vi.fn()

    const barHub = createMockHub({
      surface: "bar",
      hasHubState: true,
      value: { status: ["todo"] },
      committedValue: { status: ["todo"] },
      onSetFilter: setFilterSpy,
    })

    const barView = await render(
      <ResponsiveFiltersProvider value={barHub}>
        <ResponsiveFacetedFilter
          name="status"
          title="Status"
          items={STATUS_ITEMS}
          responsive={{ base: "drawer", lg: "popover" }}
        >
          <ResponsiveFacetedFilterTrigger data-testid="hub-bar-trigger" />
          <ResponsiveFacetedFilterContent>
            <ResponsiveFacetedFilterList>
              {(item) => (
                <ResponsiveFacetedFilterItem
                  key={item.value}
                  value={item.value}
                >
                  {item.label}
                </ResponsiveFacetedFilterItem>
              )}
            </ResponsiveFacetedFilterList>
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </ResponsiveFiltersProvider>,
    )

    expect(warnSpy).not.toHaveBeenCalled()
    await userEvent.click(barView.getByTestId("hub-bar-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("popover")

    await userEvent.click(barView.getByRole("option", { name: /Backlog/ }))
    expect(setFilterSpy).toHaveBeenCalledWith("status", ["todo", "backlog"])
    await barView.unmount()

    // On hub surface="drawer", trigger returns null and Content delegates to HubFacetShell.
    const drawerHub = createMockHub({
      surface: "drawer",
      hasHubState: false,
      value: { status: ["todo", "done"] },
      committedValue: { status: ["todo"] },
      onClearFilter: clearFilterSpy,
    })

    const drawerView = await render(
      <ResponsiveFiltersProvider value={drawerHub}>
        <ResponsiveFacetedFilter
          name="status"
          title="Status"
          items={STATUS_ITEMS}
          value={["backlog"]}
          onValueChange={vi.fn()}
        >
          <ResponsiveFacetedFilterTrigger data-testid="hub-drawer-trigger" />
          <ResponsiveFacetedFilterContent>
            <ResponsiveFacetedFilterList>
              {(item) => (
                <ResponsiveFacetedFilterItem
                  key={item.value}
                  value={item.value}
                >
                  {item.label}
                </ResponsiveFacetedFilterItem>
              )}
            </ResponsiveFacetedFilterList>
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </ResponsiveFiltersProvider>,
    )

    // Trigger is hidden on hub drawer; HubFacetShell renders with live draft count & summary.
    expect(
      document.querySelector('[data-testid="hub-drawer-trigger"]'),
    ).toBeNull()
    const shell = drawerView.getByTestId("hub-shell-status").element()
    expect(shell.getAttribute("data-active-count")).toBe("2")
    expect(shell.getAttribute("data-summary")).toBe("Todo, Done")

    await userEvent.click(drawerView.getByTestId("hub-shell-clear"))
    expect(clearFilterSpy).toHaveBeenCalledWith("status", [])

    // Dev-only hub-conflict warning emitted for per-facet value/onValueChange without hub-level state.
    await expect
      .poll(() =>
        warnSpy.mock.calls.some((args) =>
          String(args[0]).includes("without hub-level state"),
        ),
      )
      .toBe(true)

    await drawerView.unmount()
  })
})

describe("ResponsiveFacetedFilterDemo hydration and interactive smoke", () => {
  it("hydrates SSR HTML with zero React warnings and renders cleanly across surfaces", async () => {
    await page.viewport(1280, 800)
    const errorSpy = vi.spyOn(console, "error")

    const ssrHtml = renderToString(<ResponsiveFacetedFilterDemo />)
    const container = document.createElement("div")
    container.innerHTML = ssrHtml
    document.body.appendChild(container)

    const root = hydrateRoot(container, <ResponsiveFacetedFilterDemo />)
    await nextFrames(4)

    expect(errorSpy).not.toHaveBeenCalled()

    const demoAxe = await runAxe(container)
    expect(demoAxe.violations).toEqual([])

    root.unmount()
    container.remove()
  })

  it("names standalone dialog surfaces from mounted ResponsiveFacetedFilterTitle instead of fallback title (SPEC-1)", async () => {
    function TitledStandaloneFacet() {
      return (
        <div className="p-4">
          <ResponsiveFacetedFilter
            title="Status"
            items={STATUS_ITEMS}
            responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
          >
            <ResponsiveFacetedFilterTrigger data-testid="titled-trigger" />
            <ResponsiveFacetedFilterContent>
              <ResponsiveFacetedFilterHeader>
                <ResponsiveFacetedFilterTitle>
                  Choose issue status
                </ResponsiveFacetedFilterTitle>
                <ResponsiveFacetedFilterDescription>
                  Select one or more statuses.
                </ResponsiveFacetedFilterDescription>
              </ResponsiveFacetedFilterHeader>
              <ResponsiveFacetedFilterList>
                {(item) => (
                  <ResponsiveFacetedFilterItem
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </ResponsiveFacetedFilterItem>
                )}
              </ResponsiveFacetedFilterList>
              <ResponsiveFacetedFilterFooter />
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
        </div>
      )
    }

    await page.viewport(375, 812)
    const view = await render(<TitledStandaloneFacet />)

    await userEvent.click(view.getByTestId("titled-trigger"))
    const drawerDialog = page.getByRole("dialog", {
      name: "Choose issue status",
    })
    await expect.element(drawerDialog).toHaveAttribute("data-surface", "drawer")
    expect(drawerDialog.element().hasAttribute("aria-label")).toBe(false)
    expect(drawerDialog.element().getAttribute("aria-labelledby")).toBeTruthy()

    await page.viewport(700, 900)
    const sheetDialog = page.getByRole("dialog", {
      name: "Choose issue status",
    })
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    expect(sheetDialog.element().hasAttribute("aria-label")).toBe(false)
    expect(sheetDialog.element().getAttribute("aria-labelledby")).toBeTruthy()

    await page.viewport(1280, 800)
    const popoverDialog = page.getByRole("dialog", {
      name: "Choose issue status",
    })
    await expect
      .element(popoverDialog)
      .toHaveAttribute("data-surface", "popover")
    expect(popoverDialog.element().hasAttribute("aria-label")).toBe(false)
    expect(popoverDialog.element().getAttribute("aria-labelledby")).toBeTruthy()

    await view.unmount()
  })

  it("applies bottom safe-area and --drawer-keyboard-inset clearance once via ResponsivePickerFrame on standalone bottom Drawer and bottom Sheet", async () => {
    // 1. Bottom Drawer with staged footer + --drawer-keyboard-inset: 160px
    await page.viewport(390, 844)
    const stagedView = await render(
      <ResponsiveFacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        defaultOpen
        defaultValue={["todo"]}
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: { surface: "sheet", edge: "bottom" },
          lg: "popover",
        }}
      >
        <ResponsiveFacetedFilterTrigger />
        <ResponsiveFacetedFilterContent>
          <ResponsiveFacetedFilterHeader>
            <ResponsiveFacetedFilterTitle>
              Bottom clearance
            </ResponsiveFacetedFilterTitle>
          </ResponsiveFacetedFilterHeader>
          <ResponsiveFacetedFilterInput placeholder="Filter status..." />
          <ResponsiveFacetedFilterList>
            {(item) => (
              <ResponsiveFacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </ResponsiveFacetedFilterItem>
            )}
          </ResponsiveFacetedFilterList>
          <ResponsiveFacetedFilterFooter />
        </ResponsiveFacetedFilterContent>
      </ResponsiveFacetedFilter>,
    )

    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")
    await nextFrames(4)

    const drawerPopup = document.querySelector<HTMLElement>(
      '[data-faceted-filter-part="content"]',
    )!
    const drawerInner = document.querySelector<HTMLElement>(
      '[data-slot="responsive-popover-inner"]',
    )!
    const drawerFrame = document.querySelector<HTMLElement>(
      "[data-responsive-picker-frame]",
    )!
    const drawerScrollBody = document.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-viewport"]',
    )!
    const drawerFooter = document.querySelector<HTMLElement>(
      '[data-slot="responsive-faceted-filter-footer"]',
    )!

    const baseFooterPadding = Number.parseFloat(
      getComputedStyle(drawerFooter).paddingBottom,
    )
    drawerPopup.style.setProperty("--drawer-keyboard-inset", "160px")
    await nextFrames(2)

    expect(getComputedStyle(drawerInner).paddingBottom).toBe("0px")
    expect(
      Number.parseFloat(getComputedStyle(drawerFrame).paddingBottom),
    ).toBeCloseTo(160, 1)
    expect(
      Number.parseFloat(getComputedStyle(drawerFooter).paddingBottom),
    ).toBeCloseTo(baseFooterPadding, 1)
    expect(
      Number.parseFloat(getComputedStyle(drawerScrollBody).paddingBottom),
    ).toBeLessThan(20)

    const drawerAxe = await runAxe(document.body)
    expect(drawerAxe.violations).toEqual([])

    // 2. Live resize to bottom Sheet (800x800): outer popover-inner neutralizes bottom padding via data-[edge=bottom]:pb-0
    await page.viewport(800, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")
    await nextFrames(4)

    const sheetInner = document.querySelector<HTMLElement>(
      '[data-slot="responsive-popover-inner"]',
    )!
    expect(sheetInner.getAttribute("data-edge")).toBe("bottom")
    expect(getComputedStyle(sheetInner).paddingBottom).toBe("0px")

    const sheetAxe = await runAxe(document.body)
    expect(sheetAxe.violations).toEqual([])
    await stagedView.unmount()

    // 3. Bottom Drawer without footer (immediate mode): frame owns --drawer-keyboard-inset while FacetedFilterList preserves Drawer p-2 (8px) design padding
    await page.viewport(390, 844)
    const immediateView = await render(
      <ResponsiveFacetedFilter
        title="Priority"
        selectionMode="single"
        commitMode="immediate"
        items={PRIORITY_ITEMS}
        defaultOpen
        defaultValue="high"
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
      >
        <ResponsiveFacetedFilterTrigger />
        <ResponsiveFacetedFilterContent>
          <ResponsiveFacetedFilterHeader>
            <ResponsiveFacetedFilterTitle>
              Immediate mode
            </ResponsiveFacetedFilterTitle>
          </ResponsiveFacetedFilterHeader>
          <ResponsiveFacetedFilterList>
            {(item) => (
              <ResponsiveFacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </ResponsiveFacetedFilterItem>
            )}
          </ResponsiveFacetedFilterList>
        </ResponsiveFacetedFilterContent>
      </ResponsiveFacetedFilter>,
    )

    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")
    await nextFrames(4)

    const immDrawerPopup = document.querySelector<HTMLElement>(
      '[data-faceted-filter-part="content"]',
    )!
    const immDrawerInner = document.querySelector<HTMLElement>(
      '[data-slot="responsive-popover-inner"]',
    )!
    const immDrawerFrame = document.querySelector<HTMLElement>(
      "[data-responsive-picker-frame]",
    )!
    const immScrollBody = document.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-viewport"]',
    )!
    const immList = document.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-list"]',
    )!

    immDrawerPopup.style.setProperty("--drawer-keyboard-inset", "160px")
    await nextFrames(2)

    expect(getComputedStyle(immDrawerInner).paddingBottom).toBe("0px")
    expect(getComputedStyle(immDrawerFrame).paddingBottom).toBe("160px")
    expect(getComputedStyle(immScrollBody).paddingBottom).toBe("0px")
    expect(getComputedStyle(immList).paddingBottom).toBe("8px")

    await immediateView.unmount()
  })

  it("vertically centers the vertical Separator inside ResponsiveFacetedFilterTrigger when selections are active", async () => {
    await page.viewport(1200, 800)

    const view = await render(
      <ResponsiveFacetedFilter
        items={STATUS_ITEMS}
        defaultValue={["todo", "in-progress"]}
        title="Status"
      >
        <ResponsiveFacetedFilterTrigger />
        <ResponsiveFacetedFilterContent>
          <ResponsiveFacetedFilterList>
            {(item) => (
              <ResponsiveFacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </ResponsiveFacetedFilterItem>
            )}
          </ResponsiveFacetedFilterList>
        </ResponsiveFacetedFilterContent>
      </ResponsiveFacetedFilter>,
    )

    const trigger = document.querySelector<HTMLElement>(
      '[data-faceted-filter-part="trigger"]',
    )!
    const separator = trigger.querySelector<HTMLElement>(
      '[data-slot="separator"]',
    )!

    expect(separator).toBeTruthy()
    expectCenteredVerticalSeparator(separator)

    await view.unmount()
  })

  it("renders a filled checkbox indicator background for selected multiple-mode items and toggles on click", async () => {
    await page.viewport(1200, 800)

    const view = await render(
      <ResponsiveFacetedFilter
        items={STATUS_ITEMS}
        defaultValue={["todo"]}
        defaultOpen
        title="Status"
      >
        <ResponsiveFacetedFilterTrigger />
        <ResponsiveFacetedFilterContent>
          <ResponsiveFacetedFilterList>
            {(item) => (
              <ResponsiveFacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </ResponsiveFacetedFilterItem>
            )}
          </ResponsiveFacetedFilterList>
        </ResponsiveFacetedFilterContent>
      </ResponsiveFacetedFilter>,
    )

    await expect
      .element(page.getByRole("option", { name: /Todo/ }))
      .toBeVisible()

    const getCheckboxIndicator = (label: string) => {
      const options = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[data-slot="faceted-filter-item"]',
        ),
      )
      const option = options.find((el) => el.textContent?.includes(label))!
      return option.querySelector<HTMLElement>("span")!
    }

    expectVisuallyChecked(getCheckboxIndicator("Todo"), true)
    expectVisuallyChecked(getCheckboxIndicator("Backlog"), false)

    await page.getByRole("option", { name: /Backlog/ }).click()
    await vi.waitFor(() => {
      expectVisuallyChecked(getCheckboxIndicator("Backlog"), true)
    })

    await page.getByRole("option", { name: /Todo/ }).click()
    await vi.waitFor(() => {
      expectVisuallyChecked(getCheckboxIndicator("Todo"), false)
    })

    await view.unmount()
  })
})

const GROUPED_ITEMS = createFacetItems<FacetOption<string>>([
  {
    value: "active",
    label: "Active",
    items: [
      { value: "todo", label: "Todo", count: 8 },
      { value: "in-progress", label: "In Progress", count: 0 },
    ],
  },
  {
    value: "closed",
    label: "Closed",
    items: [{ value: "done", label: "Done", count: 21 }],
  },
] satisfies readonly FacetGroup<FacetOption<string>>[])

describe("ResponsiveFacetedFilter interop & bounds", () => {
  it("interoperates seamlessly with FacetedFilter* sub-modules (split-button quick clear, SelectAll, grouped collections, Separator, Clear/Reset) with zero axe violations", async () => {
    await page.viewport(1280, 800)
    const onValueChange = vi.fn()

    function InteropHarness() {
      const [value, setValue] = useState<string[]>(["todo"])
      return (
        <main className="p-4">
          <ResponsiveFacetedFilter
            title="Status"
            items={GROUPED_ITEMS}
            value={value}
            resetValue={["todo"]}
            onValueChange={(next) => {
              setValue(next)
              onValueChange(next)
            }}
            responsive={{ base: "drawer", lg: "popover" }}
          >
            <FacetedFilterTriggerGroup>
              <FacetedFilterTrigger data-testid="interop-trigger" />
              <FacetedFilterTriggerClear data-testid="interop-quick-clear" />
            </FacetedFilterTriggerGroup>
            <ResponsiveFacetedFilterContent>
              <ResponsiveFacetedFilterHeader>
                <ResponsiveFacetedFilterTitle>
                  Grouped status
                </ResponsiveFacetedFilterTitle>
              </ResponsiveFacetedFilterHeader>
              <FacetedFilterInput placeholder="Filter groups..." />
              <FacetedFilterSelectAll data-testid="interop-select-all" />
              <FacetedFilterViewport>
                <FacetedFilterList>
                  {(group: FacetGroup<FacetOption<string>>, idx: number) => (
                    <FacetedFilterGroup key={group.value} items={group.items}>
                      {idx > 0 ? <FacetedFilterSeparator /> : null}
                      <FacetedFilterGroupLabel>
                        {group.label}
                      </FacetedFilterGroupLabel>
                      <FacetedFilterCollection>
                        {(item: FacetOption<string>) => (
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
                  )}
                </FacetedFilterList>
              </FacetedFilterViewport>
              <FacetedFilterEmpty>No grouped matches.</FacetedFilterEmpty>
              <ResponsiveFacetedFilterFooter visibility="always">
                <FacetedFilterClear />
                <FacetedFilterReset />
                <ResponsiveFacetedFilterApply />
              </ResponsiveFacetedFilterFooter>
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
          <output data-testid="interop-output">{value.join(",")}</output>
        </main>
      )
    }

    const view = await render(<InteropHarness />)
    expect(view.getByTestId("interop-output").element().textContent).toBe(
      "todo",
    )

    // Split-button quick clear empties selection without opening Popover.
    expect((await runAxe(document.body)).violations).toEqual([])
    await userEvent.click(view.getByTestId("interop-quick-clear"))
    expect(view.getByTestId("interop-output").element().textContent).toBe("")
    expect(
      document.querySelector('[data-faceted-filter-part="content"]'),
    ).toBeNull()
    expect(
      document.querySelector('[data-testid="interop-quick-clear"]'),
    ).toBeNull()

    // Open Popover, verify single viewport, grouped separator role="presentation", count={0}, SelectAll, and axe!
    await userEvent.click(view.getByTestId("interop-trigger"))
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .not.toBeNull()
    expect(
      document.querySelectorAll('[data-slot="faceted-filter-viewport"]').length,
    ).toBe(1)
    expect(
      document
        .querySelector('[data-slot="faceted-filter-separator"]')
        ?.getAttribute("role"),
    ).toBe("presentation")
    expect(
      view.getByRole("option", { name: /In Progress/ }).element().textContent,
    ).toContain("0")

    await userEvent.click(view.getByTestId("interop-select-all"))
    expect(onValueChange).toHaveBeenLastCalledWith([
      "todo",
      "in-progress",
      "done",
    ])

    // Filter hides empty groups cleanly and passes axe.
    await userEvent.fill(view.getByPlaceholder("Filter groups..."), "Done")
    await expect
      .poll(
        () =>
          document.querySelectorAll('[data-slot="faceted-filter-group"]')
            .length,
      )
      .toBe(1)
    expect((await runAxe(document.body)).violations).toEqual([])

    await view.unmount()
  })

  it("enforces Staged Draft bounds (minSelection === maxSelection deadlock prevention, dismissPolicy='commit' blocked out of bounds, sober Reset default footer)", async () => {
    await page.viewport(390, 844)
    const onValueChange = vi.fn()
    const onCancel = vi.fn()

    function ExactBoundsDrawerHarness() {
      const [value, setValue] = useState<string[]>(["backlog", "todo"])
      return (
        <main className="p-4">
          <ResponsiveFacetedFilter
            title="Exact Two"
            items={STATUS_ITEMS}
            value={value}
            resetValue={["backlog", "todo"]}
            minSelection={2}
            maxSelection={2}
            dismissPolicy="commit"
            onValueChange={(next) => {
              setValue(next)
              onValueChange(next)
            }}
            onCancel={(draft) => onCancel(draft)}
            responsive={{ base: "drawer", lg: "popover" }}
          >
            <ResponsiveFacetedFilterTrigger data-testid="exact-trigger" />
            <ResponsiveFacetedFilterContent>
              <ResponsiveFacetedFilterHeader>
                <ResponsiveFacetedFilterTitle>
                  Pick exactly two
                </ResponsiveFacetedFilterTitle>
              </ResponsiveFacetedFilterHeader>
              <ResponsiveFacetedFilterList>
                {(item) => (
                  <ResponsiveFacetedFilterItem
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </ResponsiveFacetedFilterItem>
                )}
              </ResponsiveFacetedFilterList>
              <ResponsiveFacetedFilterFooter />
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
          <output data-testid="exact-output">{value.join(",")}</output>
        </main>
      )
    }

    const view = await render(<ExactBoundsDrawerHarness />)
    await userEvent.click(view.getByTestId("exact-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    // Sober default footer renders Reset (not Clear) because minSelection > 0 and resetValue is valid.
    expect(
      document.querySelector('[data-slot="faceted-filter-reset"]'),
    ).not.toBeNull()
    expect(
      document.querySelector('[data-slot="faceted-filter-clear"]'),
    ).toBeNull()

    // Deselect "Backlog" -> draft becomes ["todo"] (out of bounds, zero deadlock!). Apply disables!
    await userEvent.click(view.getByRole("option", { name: /Backlog/ }))
    const applyBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="responsive-faceted-filter-apply"]',
    )!
    await expect.poll(() => applyBtn.disabled).toBe(true)

    // Dismissing with dismissPolicy="commit" while out of bounds MUST NOT commit invalid draft!
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(view.getByTestId("exact-output").element().textContent).toBe(
      "backlog,todo",
    )

    // Reopen, deselect "Backlog", select "Done" -> valid ["todo", "done"] -> Apply re-enables and commits!
    await userEvent.click(view.getByTestId("exact-trigger"))
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .not.toBeNull()
    await userEvent.click(view.getByRole("option", { name: /Backlog/ }))
    await userEvent.click(view.getByRole("option", { name: /Done/ }))
    const applyBtn2 = document.querySelector<HTMLButtonElement>(
      '[data-slot="responsive-faceted-filter-apply"]',
    )!
    await expect.poll(() => applyBtn2.disabled).toBe(false)
    await userEvent.click(applyBtn2)
    await expect
      .poll(() => view.getByTestId("exact-output").element().textContent)
      .toBe("todo,done")
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["todo", "done"])

    await view.unmount()
  })

  it("defers resetInputOnClose until onOpenChangeComplete(false) on Drawer and resets immediately on Popover", async () => {
    const events: string[] = []

    function DeferredResetHarness() {
      const [query, setQuery] = useState("")
      return (
        <main className="p-4">
          <ResponsiveFacetedFilter
            title="Status"
            items={STATUS_ITEMS}
            inputValue={query}
            onInputValueChange={(next, details: FacetInputChangeDetails) => {
              setQuery(next)
              events.push(`input:${next}:${details.reason}`)
            }}
            onOpenChange={(nextOpen) => {
              events.push(`open:${String(nextOpen)}`)
            }}
            onOpenChangeComplete={(nextOpen) => {
              events.push(`complete:${String(nextOpen)}`)
            }}
            responsive={{ base: "drawer", lg: "popover" }}
          >
            <ResponsiveFacetedFilterTrigger data-testid="defer-trigger" />
            <ResponsiveFacetedFilterContent>
              <ResponsiveFacetedFilterInput placeholder="Search..." />
              <ResponsiveFacetedFilterList>
                {(item) => (
                  <ResponsiveFacetedFilterItem
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </ResponsiveFacetedFilterItem>
                )}
              </ResponsiveFacetedFilterList>
              <ResponsiveFacetedFilterFooter>
                <ResponsiveFacetedFilterCancel />
                <ResponsiveFacetedFilterApply />
              </ResponsiveFacetedFilterFooter>
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
        </main>
      )
    }

    // 1. Mobile Drawer: close-reset fires on onOpenChangeComplete(false), NOT before open:false finishes!
    await page.viewport(390, 844)
    const drawerView = await render(<DeferredResetHarness />)
    await userEvent.click(drawerView.getByTestId("defer-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    await userEvent.fill(drawerView.getByPlaceholder("Search..."), "cafe")
    events.length = 0

    await userEvent.click(drawerView.getByRole("button", { name: "Cancel" }))
    await expect.poll(() => events.includes("complete:false")).toBe(true)

    const closeResetIdx = events.indexOf("input::close-reset")
    const openFalseIdx = events.indexOf("open:false")
    const completeFalseIdx = events.indexOf("complete:false")
    expect(closeResetIdx).toBeGreaterThan(-1)
    expect(openFalseIdx).toBeGreaterThan(-1)
    expect(closeResetIdx).toBeGreaterThan(openFalseIdx)
    expect(closeResetIdx).toBeLessThanOrEqual(completeFalseIdx)
    await drawerView.unmount()

    // 2. Desktop Popover: close-reset fires immediately when open flips false.
    events.length = 0
    await page.viewport(1280, 800)
    const popoverView = await render(<DeferredResetHarness />)
    await userEvent.click(popoverView.getByTestId("defer-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("popover")

    await userEvent.fill(popoverView.getByPlaceholder("Search..."), "cafe")
    events.length = 0
    // Click trigger to close Popover while query is non-empty.
    await userEvent.click(popoverView.getByTestId("defer-trigger"))
    await expect.poll(() => events.includes("input::close-reset")).toBe(true)
    await popoverView.unmount()
  })

  it("preserves host data-slot=drawer-popup with data-faceted-filter-part=content (S3) and stamps custom render triggers inside TriggerGroup (P2d)", async () => {
    await page.viewport(1280, 800)

    function DrawerSlotAndCustomTriggerHarness() {
      const [value, setValue] = useState<string[]>(["todo"])
      return (
        <main className="p-4">
          <ResponsiveFacetedFilter
            title="Status"
            items={STATUS_ITEMS}
            value={value}
            onValueChange={setValue}
            responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
          >
            <ResponsiveFacetedFilterTriggerGroup>
              <ResponsiveFacetedFilterTrigger
                render={
                  <button
                    type="button"
                    data-testid="responsive-custom-split-trigger"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-sm"
                  />
                }
              >
                <span>Status</span>
              </ResponsiveFacetedFilterTrigger>
              <ResponsiveFacetedFilterTriggerClear data-testid="responsive-custom-split-clear" />
            </ResponsiveFacetedFilterTriggerGroup>
            <ResponsiveFacetedFilterContent>
              <ResponsiveFacetedFilterHeader>
                <ResponsiveFacetedFilterTitle>
                  Status
                </ResponsiveFacetedFilterTitle>
              </ResponsiveFacetedFilterHeader>
              <ResponsiveFacetedFilterList>
                {(item: FacetOption<string>) => (
                  <ResponsiveFacetedFilterItem
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </ResponsiveFacetedFilterItem>
                )}
              </ResponsiveFacetedFilterList>
              <ResponsiveFacetedFilterFooter />
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
        </main>
      )
    }

    const view = await render(<DrawerSlotAndCustomTriggerHarness />)
    const customTrigger = view
      .getByTestId("responsive-custom-split-trigger")
      .element() as HTMLButtonElement
    const clearButton = view
      .getByTestId("responsive-custom-split-clear")
      .element() as HTMLButtonElement

    // P2d: custom render trigger inside TriggerGroup gets part + active attrs and receives focus on clear.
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

    // S3: DrawerContent preserves host data-slot="drawer-popup" AND exposes data-faceted-filter-part="content".
    await page.viewport(390, 844)
    await nextFrames(2)
    await userEvent.click(view.getByTestId("responsive-custom-split-trigger"))
    await expect
      .poll(
        () =>
          document
            .querySelector('[data-faceted-filter-part="content"]')
            ?.getAttribute("data-surface"),
        { timeout: 1500 },
      )
      .toBe("drawer")

    const content = document.querySelector<HTMLElement>(
      '[data-faceted-filter-part="content"]',
    )!
    expect(content.getAttribute("data-slot")).toBe("drawer-popup")
    expect(content.getAttribute("data-faceted-filter-part")).toBe("content")
    expect(
      document.querySelector('[data-slot="responsive-faceted-filter-content"]'),
    ).toBeNull()
  })

  it("preserves non-zero bottom padding on FacetedFilterFooter inside an adapted bottom Drawer", async () => {
    await page.viewport(390, 844)
    const view = await render(
      <div className="p-4">
        <ResponsiveFacetedFilter
          title="Status"
          items={STATUS_ITEMS}
          defaultValue={["todo"]}
          responsive={{ base: "drawer", lg: "popover" }}
        >
          <ResponsiveFacetedFilterTrigger data-testid="footer-pad-trigger" />
          <ResponsiveFacetedFilterContent>
            <ResponsiveFacetedFilterList>
              {(item) => (
                <ResponsiveFacetedFilterItem
                  key={item.value}
                  value={item.value}
                >
                  {item.label}
                </ResponsiveFacetedFilterItem>
              )}
            </ResponsiveFacetedFilterList>
            <FacetedFilterFooter data-testid="adapted-faceted-footer" />
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </div>,
    )

    await userEvent.click(view.getByTestId("footer-pad-trigger"))
    await expect
      .element(page.getByTestId("adapted-faceted-footer"))
      .toBeVisible()
    const footerEl = page
      .getByTestId("adapted-faceted-footer")
      .element() as HTMLElement
    expect(
      Number.parseFloat(getComputedStyle(footerEl).paddingBottom),
    ).toBeGreaterThanOrEqual(4)
  })

  it("keeps FacetedFilterActionsContext and FacetedFilterMetaContext stable across selection clicks", async () => {
    await page.viewport(390, 844)
    let probeRenderCount = 0
    const capturedActions: unknown[] = []
    const capturedMeta: unknown[] = []

    const StableContextProbe = memo(function StableContextProbe() {
      const actions = useFacetedFilterActions()
      const meta = useFacetedFilterMeta()
      useEffect(() => {
        capturedActions.push(actions)
        capturedMeta.push(meta)
      })
      return (
        <button
          type="button"
          data-testid="probe-toggle-done"
          onClick={() => actions.toggleValue("done")}
        >
          Toggle Done
        </button>
      )
    })

    const view = await render(
      <div className="p-4">
        <ResponsiveFacetedFilter
          title="Status"
          items={STATUS_ITEMS}
          defaultValue={["todo"]}
          responsive={{ base: "drawer", lg: "popover" }}
        >
          <ResponsiveFacetedFilterTrigger data-testid="ctx-iso-trigger" />
          <ResponsiveFacetedFilterContent>
            <Profiler
              id="stable-context-probe"
              onRender={() => {
                probeRenderCount += 1
              }}
            >
              <StableContextProbe />
            </Profiler>
            <ResponsiveFacetedFilterList>
              {(item) => (
                <ResponsiveFacetedFilterItem
                  key={item.value}
                  value={item.value}
                >
                  {item.label}
                </ResponsiveFacetedFilterItem>
              )}
            </ResponsiveFacetedFilterList>
            <ResponsiveFacetedFilterFooter />
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </div>,
    )

    await userEvent.click(view.getByTestId("ctx-iso-trigger"))
    await expect
      .element(page.getByRole("option", { name: "Backlog" }))
      .toBeVisible()
    await nextFrames(2)

    const rendersAfterOpen = probeRenderCount
    const actionsAfterOpen = capturedActions.at(-1)
    const metaAfterOpen = capturedMeta.at(-1)

    // Multiple selection clicks must not invalidate Actions or Meta contexts.
    await userEvent.click(page.getByRole("option", { name: "Backlog" }))
    await nextFrames(2)
    await userEvent.click(page.getByRole("option", { name: "In Progress" }))
    await nextFrames(2)
    await userEvent.click(page.getByTestId("probe-toggle-done"))
    await nextFrames(2)

    expect(probeRenderCount).toBe(rendersAfterOpen)
    expect(capturedActions.at(-1)).toBe(actionsAfterOpen)
    expect(capturedMeta.at(-1)).toBe(metaAfterOpen)

    // Verify stable action closure saw latest selection state (todo + backlog + in-progress + done).
    await expect
      .element(page.getByRole("option", { name: "Done" }))
      .toHaveAttribute("aria-selected", "true")
  })

  it("clamps Popover height to --available-height so tall lists stay inside short 375x667 viewports", async () => {
    await page.viewport(375, 667)
    const manyItems = createFacetItems<FacetOption<string>>(
      Array.from({ length: 24 }, (_, idx) => ({
        value: `item-${idx}`,
        label: `Option ${idx + 1}`,
      })),
    )

    const view = await render(
      <div className="pt-[315px] px-4">
        <ResponsiveFacetedFilter
          title="Many Options"
          items={manyItems}
          responsive={{ base: "popover" }}
        >
          <ResponsiveFacetedFilterTrigger data-testid="short-vp-resp-trigger" />
          <ResponsiveFacetedFilterContent side="bottom" sideOffset={6}>
            <ResponsiveFacetedFilterHeader>
              <ResponsiveFacetedFilterTitle>
                Many Options
              </ResponsiveFacetedFilterTitle>
            </ResponsiveFacetedFilterHeader>
            <ResponsiveFacetedFilterInput placeholder="Filter..." />
            <ResponsiveFacetedFilterList>
              {(item) => (
                <ResponsiveFacetedFilterItem
                  key={item.value}
                  value={item.value}
                >
                  {item.label}
                </ResponsiveFacetedFilterItem>
              )}
            </ResponsiveFacetedFilterList>
            <ResponsiveFacetedFilterFooter visibility="always" />
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </div>,
    )

    await userEvent.click(view.getByTestId("short-vp-resp-trigger"))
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

  it("renders Virtual (Responsive) in FacetedFilterShowcase with zero row overlap across Drawer, Sheet, and Popover surfaces", async () => {
    const surfaceCases = [
      { width: 390, height: 844, surface: "drawer", minRowHeight: 44 },
      { width: 375, height: 667, surface: "drawer", minRowHeight: 44 },
      { width: 640, height: 844, surface: "sheet", minRowHeight: 44 },
      { width: 1280, height: 800, surface: "popover", minRowHeight: 32 },
    ] as const

    for (const { width, height, surface, minRowHeight } of surfaceCases) {
      await page.viewport(width, height)
      const view = await render(<FacetedFilterShowcase />)
      const trigger = page.getByRole("button", {
        name: /Virtual \(Responsive\)/i,
      })
      await userEvent.click(trigger)
      await expect
        .poll(() =>
          document
            .querySelector('[data-faceted-filter-part="content"]')
            ?.getAttribute("data-surface"),
        )
        .toBe(surface)
      await nextFrames(4)

      const content = document.querySelector<HTMLElement>(
        '[data-faceted-filter-part="content"]',
      )!
      const options = Array.from(
        content.querySelectorAll<HTMLElement>('[role="option"]'),
      )
      expect(options.length).toBeGreaterThanOrEqual(4)

      for (const option of options) {
        expect(option.getBoundingClientRect().height).toBeGreaterThanOrEqual(
          minRowHeight - 0.5,
        )
      }

      for (let i = 1; i < options.length; i += 1) {
        const prevRect = options[i - 1]!.getBoundingClientRect()
        const currRect = options[i]!.getBoundingClientRect()
        expect(
          currRect.top,
          `${surface} (${width}x${height}) row ${i} overlapped row ${i - 1}`,
        ).toBeGreaterThanOrEqual(prevRect.bottom - 0.5)
      }

      await view.unmount()
    }
  })
})
