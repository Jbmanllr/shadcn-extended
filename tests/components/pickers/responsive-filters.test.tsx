import { useEffect, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveCommand,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
} from "@/components/ui/responsive-command"
import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterEmpty,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterTrigger,
  createFacetItems,
  type FacetOption,
} from "@/components/ui/responsive-faceted-filter"
import {
  ResponsiveFilters,
  ResponsiveFiltersApply,
  ResponsiveFiltersCancel,
  ResponsiveFiltersClear,
  ResponsiveFiltersContent,
  ResponsiveFiltersCount,
  ResponsiveFiltersDescription,
  ResponsiveFiltersFooter,
  ResponsiveFiltersHeader,
  ResponsiveFiltersItem,
  ResponsiveFiltersList,
  ResponsiveFiltersReset,
  ResponsiveFiltersTitle,
  ResponsiveFiltersTrigger,
  useResponsiveFilterSlice,
  useResponsiveFilters,
  type ResponsiveFiltersSurface,
} from "@/components/ui/responsive-filters"
import type { StagedDismissPolicy } from "@/components/ui/selection-commit"
import type { ResponsiveOverlayInput } from "@/lib/responsive-engine"
import { ResponsiveFiltersDemo } from "../../../registry/base/examples/pickers/responsive-filters-demo"
import { runAxe } from "../../setup/axe"
import {
  dispatchTouchTap,
  expectFocusRingUnclipped,
  nextFrames,
  parsePx,
  resetEmulation,
} from "../../setup/browser-helpers"

interface HubFilters extends Record<string, unknown> {
  readonly status: string[]
  readonly priority: string | null
  readonly minScore: number | null
}

const EMPTY_HUB_FILTERS: HubFilters = {
  status: [],
  priority: null,
  minScore: null,
}

const STATUS_ITEMS = createFacetItems<FacetOption<string>>([
  { value: "backlog", label: "Backlog", count: 14 },
  { value: "todo", label: "Todo", count: 9 },
  { value: "in-progress", label: "In Progress", count: 6 },
  { value: "done", label: "Done", count: 23 },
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

function MinScoreCustomFacet() {
  const { state, actions } = useResponsiveFilterSlice<HubFilters, "minScore">(
    "minScore",
    { emptyValue: null },
  )

  return (
    <div
      data-testid="min-score-control"
      className="flex flex-wrap items-center gap-2"
    >
      {[50, 80, 95].map((threshold) => {
        const active = state.value === threshold
        return (
          <Button
            key={threshold}
            type="button"
            size="sm"
            variant={active ? "default" : "outline"}
            aria-pressed={active}
            onClick={() => actions.select(active ? null : threshold)}
          >
            {`${threshold}+`}
          </Button>
        )
      })}
    </div>
  )
}

function HubProgrammaticNavControls() {
  const { state, actions } = useResponsiveFilters<HubFilters>()
  return (
    <div className="flex items-center gap-2 px-3 py-2">
      <output data-testid="active-facet-state">
        {state.activeFacet ?? "root"}
      </output>
      <Button
        type="button"
        size="sm"
        variant="outline"
        data-testid="prog-open-priority"
        onClick={() => actions.openFacet("priority")}
      >
        Jump to Priority
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        data-testid="prog-close-facet"
        onClick={() => actions.closeFacet()}
      >
        Close Facet
      </Button>
    </div>
  )
}

function CommandQuickJump() {
  const { state, actions } = useResponsiveFilters<HubFilters>()
  if (state.surface === "bar") {
    return null
  }
  return (
    <div data-testid="hub-command-jump" className="border-b border-border p-2">
      <ResponsiveCommand>
        <ResponsiveCommandInput placeholder="Jump to facet..." />
        <ResponsiveCommandList>
          <ResponsiveCommandItem
            value="status"
            onSelect={() => actions.openFacet("status")}
          >
            Jump: Status
          </ResponsiveCommandItem>
          <ResponsiveCommandItem
            value="priority"
            onSelect={() => actions.openFacet("priority")}
          >
            Jump: Priority
          </ResponsiveCommandItem>
        </ResponsiveCommandList>
      </ResponsiveCommand>
    </div>
  )
}

function MultiFacetHubHarness({
  initialFilters = { status: ["todo"], priority: null, minScore: null },
  resetValue,
  responsive = { base: "drawer", sm: "sheet", lg: "bar" },
  commitMode,
  listClassName,
  defaultOpen,
  dismissPolicy = "discard",
  showProgrammaticNav = false,
  showCommandJump = false,
  onValueChange,
  onCancel,
  onDirtyDismissAttempt,
}: {
  readonly initialFilters?: HubFilters
  readonly resetValue?: HubFilters
  readonly responsive?: ResponsiveOverlayInput<"bar">
  readonly commitMode?: "immediate" | "staged"
  readonly listClassName?: string
  readonly defaultOpen?: boolean
  readonly dismissPolicy?: StagedDismissPolicy
  readonly showProgrammaticNav?: boolean
  readonly showCommandJump?: boolean
  readonly onValueChange?: (next: HubFilters) => void
  readonly onCancel?: (draft: HubFilters) => void
  readonly onDirtyDismissAttempt?: () => void
}) {
  const [filters, setFilters] = useState<HubFilters>(initialFilters)

  return (
    <main className="p-4">
      <ResponsiveFilters<HubFilters>
        value={filters}
        resetValue={resetValue ?? initialFilters}
        emptyValue={EMPTY_HUB_FILTERS}
        commitMode={commitMode}
        defaultOpen={defaultOpen}
        onValueChange={(next) => {
          setFilters(next)
          onValueChange?.(next)
        }}
        responsive={responsive}
        dismissPolicy={dismissPolicy}
        onCancel={(draft) => onCancel?.(draft)}
        onDirtyDismissAttempt={() => onDirtyDismissAttempt?.()}
      >
        <ResponsiveFiltersTrigger data-testid="hub-trigger" />
        <ResponsiveFiltersContent>
          <ResponsiveFiltersHeader>
            <ResponsiveFiltersTitle>Filter issues</ResponsiveFiltersTitle>
            <ResponsiveFiltersDescription>
              Combine status, priority, and score filters.
            </ResponsiveFiltersDescription>
          </ResponsiveFiltersHeader>
          {showProgrammaticNav ? <HubProgrammaticNavControls /> : null}
          {showCommandJump ? <CommandQuickJump /> : null}
          <ResponsiveFiltersList className={listClassName}>
            <ResponsiveFacetedFilter
              name="status"
              title="Status"
              items={STATUS_ITEMS}
            >
              <ResponsiveFacetedFilterTrigger data-testid="bar-status-trigger" />
              <ResponsiveFacetedFilterContent>
                <ResponsiveFacetedFilterInput placeholder="Filter status..." />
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
              </ResponsiveFacetedFilterContent>
            </ResponsiveFacetedFilter>

            <ResponsiveFacetedFilter
              name="priority"
              title="Priority"
              selectionMode="single"
              items={PRIORITY_ITEMS}
            >
              <ResponsiveFacetedFilterTrigger data-testid="bar-priority-trigger" />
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

            <ResponsiveFiltersItem<HubFilters, "minScore">
              name="minScore"
              title="Min Score"
              emptyValue={null}
              summary={(val) => (val !== null ? `${val}+` : undefined)}
            >
              <MinScoreCustomFacet />
            </ResponsiveFiltersItem>
          </ResponsiveFiltersList>
          <ResponsiveFiltersFooter>
            <ResponsiveFiltersClear />
            <ResponsiveFiltersReset />
            <ResponsiveFiltersCancel />
            <ResponsiveFiltersApply data-testid="hub-apply">
              Apply <ResponsiveFiltersCount scope="draft" />
            </ResponsiveFiltersApply>
          </ResponsiveFiltersFooter>
        </ResponsiveFiltersContent>
      </ResponsiveFilters>
      <output data-testid="committed-json">{JSON.stringify(filters)}</output>
    </main>
  )
}

function rectsOverlap(a: DOMRect, b: DOMRect): boolean {
  return !(
    a.right <= b.left ||
    a.left >= b.right ||
    a.bottom <= b.top ||
    a.top >= b.bottom
  )
}

describe("ResponsiveFilters bar & Staged Draft", () => {
  it("renders inline locked popovers on 'bar' with immediate commits and zero axe violations", async () => {
    await page.viewport(1280, 800)
    const onValueChange = vi.fn()

    const view = await render(
      <MultiFacetHubHarness onValueChange={onValueChange} />,
    )

    // Hub mobile trigger returns null on "bar"; inline footer auto-hides in immediate mode.
    expect(
      document.querySelector('[data-slot="responsive-filters-trigger"]'),
    ).toBeNull()
    expect(
      document.querySelector('[data-slot="responsive-filters-footer"]'),
    ).toBeNull()
    expect(
      document
        .querySelector("[data-filters-content]")
        ?.getAttribute("data-surface"),
    ).toBe("bar")

    const initialAxe = await runAxe(document.body)
    expect(initialAxe.violations).toEqual([])

    // Status facet opens as locked "popover" and commits immediately.
    await userEvent.click(view.getByTestId("bar-status-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector('[data-faceted-filter-part="content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("popover")

    await userEvent.click(view.getByRole("option", { name: /Done/ }))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith({
      status: ["todo", "done"],
      priority: null,
      minScore: null,
    })

    // Custom ResponsiveFiltersItem edits commit immediately on "bar".
    await userEvent.click(view.getByRole("button", { name: "80+" }))
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith({
      status: ["todo", "done"],
      priority: null,
      minScore: 80,
    })

    await view.unmount()
  })

  it("stages edits atomically across 2+ ResponsiveFacetedFilters and a custom ResponsiveFiltersItem on Drawer, supports Clear/Reset/Cancel/Apply/dismissPolicy='prevent', and passes axe", async () => {
    await page.viewport(375, 812)
    const onValueChange = vi.fn()
    const onCancel = vi.fn()

    const view = await render(
      <MultiFacetHubHarness
        onValueChange={onValueChange}
        onCancel={onCancel}
      />,
    )

    const hubTrigger = view.getByTestId("hub-trigger")
    // Page trigger displays committed count = 1 ("todo").
    expect(hubTrigger.element().textContent).toContain("1")

    await userEvent.click(hubTrigger)
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    const hubOpenAxe = await runAxe(document.body)
    expect(hubOpenAxe.violations).toEqual([])

    // 1. Edit Status facet inside nested Drawer.
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="status"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()

    await userEvent.click(view.getByRole("option", { name: /Done/ }))
    // Zero onValueChange and zero page trigger count flicker before Apply!
    expect(onValueChange).not.toHaveBeenCalled()
    expect(hubTrigger.element().textContent).toContain("1")
    expect(hubTrigger.element().textContent).not.toContain("2")

    // Go back via Back button.
    await userEvent.click(
      document.querySelector(
        '[data-action-sheet-part="sub-back"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .toBeNull()

    // Status row shows live draft count = 2 (preserving stock badge data-slot + sr-only label), and Apply (scope="draft") shows 2.
    const statusFacetCount = document.querySelector(
      '[data-slot="responsive-filters-facet-trigger"][data-facet="status"] [data-filters-part="facet-count"]',
    )
    expect(statusFacetCount?.getAttribute("data-slot")).toBe("badge")
    expect(statusFacetCount?.textContent?.trim()).toBe("2 selected")
    expect(view.getByTestId("hub-apply").element().textContent).toContain("2")

    // 2. Edit Priority facet.
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="priority"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="priority"]',
        ),
      )
      .not.toBeNull()

    await userEvent.click(view.getByRole("option", { name: "High" }))
    await userEvent.click(
      document.querySelector('[data-filters-part="facet-done"]') as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="priority"]',
        ),
      )
      .toBeNull()

    // 3. Edit custom ResponsiveFiltersItem ("Min Score").
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="minScore"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="minScore"]',
        ),
      )
      .not.toBeNull()

    await userEvent.click(view.getByRole("button", { name: "80+" }))
    await userEvent.click(
      document.querySelector(
        '[data-action-sheet-part="sub-back"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="minScore"]',
        ),
      )
      .toBeNull()

    // Hub draft now has 2 + 1 + 1 = 4 active values, committed still 1!
    expect(view.getByTestId("hub-apply").element().textContent).toContain("4")
    expect(hubTrigger.element().textContent).toContain("1")
    expect(onValueChange).not.toHaveBeenCalled()

    // Clear empties draft WITHOUT closing hub.
    await userEvent.click(view.getByRole("button", { name: "Clear" }))
    expect(document.querySelector("[data-filters-content]")).not.toBeNull()
    expect(
      document.querySelector('[data-filters-part="facet-count"]'),
    ).toBeNull()
    expect(onValueChange).not.toHaveBeenCalled()

    // Reset restores configured resetValue (status: ["todo"], count = 1) WITHOUT closing hub.
    await userEvent.click(view.getByRole("button", { name: "Reset" }))
    expect(document.querySelector("[data-filters-content]")).not.toBeNull()
    expect(view.getByTestId("hub-apply").element().textContent).toContain("1")

    // Make dirty edit and click Cancel -> discards draft, calls onCancel, closes Drawer.
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="minScore"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="minScore"]',
        ),
      )
      .not.toBeNull()
    await userEvent.click(view.getByRole("button", { name: "95+" }))
    await userEvent.click(
      document.querySelector(
        '[data-action-sheet-part="sub-back"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="minScore"]',
        ),
      )
      .toBeNull()

    await userEvent.click(view.getByRole("button", { name: "Cancel" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalledTimes(1)
    await expect
      .poll(() => document.querySelector("[data-filters-content]"))
      .toBeNull()

    // Verify clean body scroll-lock release and finalFocus restoration to hub trigger.
    await expect
      .poll(() => getComputedStyle(document.body).overflow)
      .not.toBe("hidden")
    await expect.poll(() => document.activeElement).toBe(hubTrigger.element())

    // Reopen, edit Status + Priority + Min Score, and Apply once atomically.
    await userEvent.click(hubTrigger)
    await expect
      .poll(() => document.querySelector("[data-filters-content]"))
      .not.toBeNull()

    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="status"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()
    await userEvent.click(view.getByRole("option", { name: /In Progress/ }))
    await userEvent.click(
      document.querySelector(
        '[data-action-sheet-part="sub-back"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .toBeNull()

    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="minScore"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="minScore"]',
        ),
      )
      .not.toBeNull()
    await userEvent.click(view.getByRole("button", { name: "80+" }))
    await userEvent.click(
      document.querySelector('[data-filters-part="facet-done"]') as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="minScore"]',
        ),
      )
      .toBeNull()

    await userEvent.click(view.getByTestId("hub-apply"))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith({
      status: ["todo", "in-progress"],
      priority: null,
      minScore: 80,
    })

    await expect
      .poll(() => document.querySelector("[data-filters-content]"))
      .toBeNull()
    expect(hubTrigger.element().textContent).toContain("3")
    await expect
      .poll(() => getComputedStyle(document.body).overflow)
      .not.toBe("hidden")
    await expect.poll(() => document.activeElement).toBe(hubTrigger.element())

    await view.unmount()
  })

  it("guards dirty dismissal when dismissPolicy='prevent' while still allowing explicit Cancel", async () => {
    await page.viewport(375, 812)
    const onValueChange = vi.fn()
    const onDirtyDismissAttempt = vi.fn()

    const view = await render(
      <MultiFacetHubHarness
        dismissPolicy="prevent"
        onValueChange={onValueChange}
        onDirtyDismissAttempt={onDirtyDismissAttempt}
      />,
    )

    await userEvent.click(view.getByTestId("hub-trigger"))
    await expect
      .poll(() => document.querySelector("[data-filters-content]"))
      .not.toBeNull()

    // Make draft dirty via Min Score facet.
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="minScore"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="minScore"]',
        ),
      )
      .not.toBeNull()
    await userEvent.click(view.getByRole("button", { name: "80+" }))
    await userEvent.click(
      document.querySelector(
        '[data-action-sheet-part="sub-back"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="minScore"]',
        ),
      )
      .toBeNull()

    // Pressing Escape on dirty hub with dismissPolicy="prevent" is canceled.
    await userEvent.keyboard("{Escape}")
    await nextFrames(4)
    expect(onDirtyDismissAttempt).toHaveBeenCalledTimes(1)
    expect(document.querySelector("[data-filters-content]")).not.toBeNull()
    expect(onValueChange).not.toHaveBeenCalled()

    // Explicit Cancel still closes cleanly.
    await userEvent.click(view.getByRole("button", { name: "Cancel" }))
    await expect
      .poll(() => document.querySelector("[data-filters-content]"))
      .toBeNull()

    await view.unmount()
  })
})

describe("ResponsiveFilters nested Drawer", () => {
  it("opens React-tree-nested Base UI Drawer inheriting Edge Direction, sets --nested-drawers and isTopmost isolation, enforces >=44px Back header and facet-local Clear, and passes axe", async () => {
    await page.viewport(375, 812)

    const view = await render(
      <MultiFacetHubHarness
        responsive={{
          base: { surface: "drawer", edge: "right" },
          lg: "bar",
        }}
      />,
    )

    await userEvent.click(view.getByTestId("hub-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-edge"),
      )
      .toBe("right")

    const statusRow = document.querySelector(
      '[data-slot="responsive-filters-facet-trigger"][data-facet="status"]',
    ) as HTMLElement
    expect(statusRow.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    await userEvent.click(statusRow)

    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()

    // Nested Drawer inherits parent's "right" Edge Direction and preserves host data-slot="drawer-popup"!
    const nestedPopup = document.querySelector(
      '[data-filters-part="facet-content"][data-facet="status"]',
    ) as HTMLElement
    expect(nestedPopup.getAttribute("data-slot")).toBe("drawer-popup")
    expect(nestedPopup.getAttribute("data-edge")).toBe("right")
    expect(nestedPopup.getAttribute("data-swipe-direction")).toBe("right")

    // Parent Drawer preserves host data-slot="drawer-popup" and gets Base UI native nested stacking attributes & --nested-drawers!
    const parentPopup = document.querySelector(
      "[data-filters-content]",
    ) as HTMLElement
    expect(parentPopup.getAttribute("data-slot")).toBe("drawer-popup")
    await expect
      .poll(() => parentPopup.hasAttribute("data-nested-drawer-open"))
      .toBe(true)
    expect(
      getComputedStyle(parentPopup).getPropertyValue("--nested-drawers").trim(),
    ).toBe("1")

    // Back header button exposes >= 44px touch hit target via ::after expansion (stock Button size="lg" 36px + after:-inset-1.5).
    const backButton = document.querySelector(
      '[data-action-sheet-part="sub-back"]',
    ) as HTMLElement
    expect(backButton.getBoundingClientRect().height).toBeGreaterThanOrEqual(36)
    const backAfterStyle = getComputedStyle(backButton, "::after")
    expect(parseFloat(backAfterStyle.height)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(backAfterStyle.width)).toBeGreaterThanOrEqual(44)

    // Facet-local Clear clears ONLY the status slice without closing the nested Drawer.
    const facetClear = document.querySelector(
      '[data-filters-part="facet-clear"]',
    ) as HTMLElement
    expect(facetClear).not.toBeNull()
    await userEvent.click(facetClear)
    expect(
      document.querySelector(
        '[data-filters-part="facet-content"][data-facet="status"]',
      ),
    ).not.toBeNull()

    // Select "Backlog" and verify axe passes on nested Drawer.
    await userEvent.click(view.getByRole("option", { name: /Backlog/ }))
    const nestedAxe = await runAxe(document.body)
    expect(nestedAxe.violations).toEqual([])

    // isTopmost isolation: Escape closes ONLY the nested facet Drawer, NOT the parent hub Drawer!
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .toBeNull()
    expect(document.querySelector("[data-filters-content]")).not.toBeNull()

    // Hub draft still contains "Backlog" after nested Escape!
    expect(
      document
        .querySelector(
          '[data-slot="responsive-filters-facet-trigger"][data-facet="status"] [data-slot="responsive-filters-facet-summary"]',
        )
        ?.textContent?.trim(),
    ).toBe("Backlog")

    await view.unmount()
  })
})

describe("ResponsiveFilters Sheet drill-down", () => {
  it("drills down in single Sheet portal, pops Escape one level restoring focus without losing edits, honors initialFocus, and passes axe", async () => {
    await page.viewport(700, 812) // sm -> sheet
    const onValueChange = vi.fn()

    const view = await render(
      <MultiFacetHubHarness
        dismissPolicy="prevent"
        onValueChange={onValueChange}
      />,
    )

    await userEvent.click(view.getByTestId("hub-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")

    const rootSheetAxe = await runAxe(document.body)
    expect(rootSheetAxe.violations).toEqual([])

    const statusRow = document.querySelector(
      '[data-slot="responsive-filters-facet-trigger"][data-facet="status"]',
    ) as HTMLElement
    // Keyboard/mouse click -> focuses search input via createTouchSafeInitialFocus.
    await userEvent.click(statusRow)

    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()

    // Single Sheet portal, host data-slot="sheet-content" preserved, & ZERO double backdrops!
    expect(
      document
        .querySelector("[data-filters-content]")
        ?.getAttribute("data-slot"),
    ).toBe("sheet-content")
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    expect(document.querySelectorAll("[data-filters-content]").length).toBe(1)

    // Root facet list stays mounted with `hidden`.
    const drilldownRoot = document.querySelector(
      '[data-slot="action-sheet-drilldown-root"]',
    ) as HTMLElement
    expect(drilldownRoot.hidden).toBe(true)

    // Mouse/keyboard drill-in focused the search input (preserving stock input-group-control data-slot).
    await expect
      .poll(() =>
        document.activeElement?.getAttribute("data-faceted-filter-part"),
      )
      .toBe("input")
    expect(document.activeElement?.getAttribute("data-slot")).toBe(
      "input-group-control",
    )

    // Back header exposes >= 44px touch hit target via ::after expansion and clears SheetContent's close button without overlap.
    const sheetCloseBtn = document.querySelector(
      '[data-slot="sheet-close"]',
    ) as HTMLElement
    const facetDoneBtn = document.querySelector(
      '[data-filters-part="facet-done"]',
    ) as HTMLElement
    const facetBackBtn = document.querySelector(
      '[data-action-sheet-part="sub-back"]',
    ) as HTMLElement
    expect(facetBackBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      36,
    )
    const facetBackAfterStyle = getComputedStyle(facetBackBtn, "::after")
    expect(parseFloat(facetBackAfterStyle.height)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(facetBackAfterStyle.width)).toBeGreaterThanOrEqual(44)
    expect(
      rectsOverlap(
        facetDoneBtn.getBoundingClientRect(),
        sheetCloseBtn.getBoundingClientRect(),
      ),
    ).toBe(false)

    // Select an option in draft.
    await userEvent.click(view.getByRole("option", { name: /Done/ }))
    expect(onValueChange).not.toHaveBeenCalled()

    const drilledAxe = await runAxe(document.body)
    expect(drilledAxe.violations).toEqual([])

    // Press Escape -> MUST pop 1 level (NOT close Sheet, NOT trigger dismissPolicy="prevent") and restore focus to statusRow!
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .toBeNull()
    expect(document.querySelector("[data-filters-content]")).not.toBeNull()
    expect(drilldownRoot.hidden).toBe(false)

    // Focus restored to originating Status facet row AND draft edits preserved!
    await expect.poll(() => document.activeElement).toBe(statusRow)
    expect(
      statusRow
        .querySelector('[data-filters-part="facet-count"]')
        ?.textContent?.trim(),
    ).toBe("2 selected")

    // Touch tap on Status row -> focuses Back button, NOT the search input (prevents mobile keyboard auto-open).
    await dispatchTouchTap(statusRow)
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()
    await nextFrames(3)
    expect(document.activeElement?.getAttribute("data-action-sheet-part")).toBe(
      "sub-back",
    )

    // Click Done, then Apply -> single atomic commit and Sheet closes cleanly.
    await userEvent.click(
      document.querySelector('[data-filters-part="facet-done"]') as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .toBeNull()

    await userEvent.click(view.getByTestId("hub-apply"))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith({
      status: ["todo", "done"],
      priority: null,
      minScore: null,
    })

    await view.unmount()
  })
})

describe("ResponsiveFilters resize & navigation", () => {
  it("resets open facet on live Drawer -> Sheet resize keeping dirty draft intact, and latches inline ResponsiveFiltersFooter on Sheet -> Bar resize", async () => {
    await page.viewport(375, 812) // drawer
    const onValueChange = vi.fn()

    const view = await render(
      <MultiFacetHubHarness onValueChange={onValueChange} />,
    )

    // Open hub on Drawer, drill into Status, make dirty edit.
    await userEvent.click(view.getByTestId("hub-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="status"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()

    await userEvent.click(view.getByRole("option", { name: /Done/ }))
    expect(onValueChange).not.toHaveBeenCalled()

    // Live resize Drawer -> Sheet while facet is open and draft is dirty!
    await page.viewport(700, 812)
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")

    // Open facet sub-panel reset cleanly to root list, hub stays open, dirty draft (2) preserved!
    expect(
      document.querySelector('[data-filters-part="facet-content"]'),
    ).toBeNull()
    expect(
      document
        .querySelector(
          '[data-slot="responsive-filters-facet-trigger"][data-facet="status"] [data-filters-part="facet-count"]',
        )
        ?.textContent?.trim(),
    ).toBe("2 selected")
    expect(onValueChange).not.toHaveBeenCalled()

    // Drill into Priority on Sheet, make another dirty edit, then resize Sheet -> Bar!
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="priority"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="priority"]',
        ),
      )
      .not.toBeNull()
    await userEvent.click(view.getByRole("option", { name: "Urgent" }))
    expect(onValueChange).not.toHaveBeenCalled()

    // Live resize Sheet -> Bar while dirty & drilled in!
    await page.viewport(1280, 800)
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("bar")

    // Open facet sub-panel is gone, mode latched to "staged", inline footer rendered in bar!
    expect(
      document.querySelector('[data-filters-part="facet-content"]'),
    ).toBeNull()
    expect(
      document
        .querySelector("[data-filters-content]")
        ?.getAttribute("data-mode"),
    ).toBe("staged")
    expect(
      document.querySelector('[data-slot="responsive-filters-footer"]'),
    ).not.toBeNull()
    expect(view.getByTestId("hub-apply").element().textContent).toContain("3")
    expect(onValueChange).not.toHaveBeenCalled()

    // Clicking Apply on the inline bar footer commits all staged edits once and unlatches to immediate!
    await userEvent.click(view.getByTestId("hub-apply"))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith({
      status: ["todo", "done"],
      priority: "urgent",
      minScore: null,
    })
    await expect
      .poll(() =>
        document.querySelector('[data-slot="responsive-filters-footer"]'),
      )
      .toBeNull()

    await view.unmount()
  })

  it("supports programmatic openFacet(name) and closeFacet() plus optional ResponsiveCommand composition", async () => {
    await page.viewport(700, 812) // sheet

    const view = await render(
      <MultiFacetHubHarness showProgrammaticNav showCommandJump />,
    )

    await userEvent.click(view.getByTestId("hub-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")

    expect(view.getByTestId("active-facet-state").element().textContent).toBe(
      "root",
    )

    // Programmatic openFacet via button.
    await userEvent.click(view.getByTestId("prog-open-priority"))
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="priority"]',
        ),
      )
      .not.toBeNull()

    // Close via Escape.
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="priority"]',
        ),
      )
      .toBeNull()

    // Optional embedded ResponsiveCommand calling openFacet("status").
    await userEvent.click(view.getByRole("option", { name: "Jump: Status" }))
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()

    await view.unmount()
  })

  it("hydrates SSR output in Chromium with zero React hydration warnings", async () => {
    await page.viewport(1280, 800)
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    function HydrationFixture() {
      const responsive: ResponsiveOverlayInput<ResponsiveFiltersSurface> = {
        base: "bar",
      }
      return (
        <ResponsiveFilters<HubFilters>
          defaultValue={{ status: ["todo"], priority: "high", minScore: 80 }}
          responsive={responsive}
        >
          <ResponsiveFiltersTrigger />
          <ResponsiveFiltersContent>
            <ResponsiveFiltersList>
              <ResponsiveFacetedFilter
                name="status"
                title="Status"
                items={STATUS_ITEMS}
              >
                <ResponsiveFacetedFilterTrigger />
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
              <ResponsiveFiltersItem<HubFilters, "minScore">
                name="minScore"
                title="Min Score"
                emptyValue={null}
              >
                <MinScoreCustomFacet />
              </ResponsiveFiltersItem>
            </ResponsiveFiltersList>
            <ResponsiveFiltersFooter />
          </ResponsiveFiltersContent>
        </ResponsiveFilters>
      )
    }

    const ssrHtml = renderToString(<HydrationFixture />)
    const container = document.createElement("div")
    container.innerHTML = ssrHtml
    document.body.appendChild(container)

    const root = hydrateRoot(container, <HydrationFixture />)
    await nextFrames(4)

    expect(errorSpy).not.toHaveBeenCalled()

    root.unmount()
    container.remove()
  })

  it("renders ResponsiveFiltersDemo cleanly across desktop bar and phone drawer with zero console errors or axe violations", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    await page.viewport(1280, 800)
    const desktopView = await render(
      <main>
        <ResponsiveFiltersDemo />
      </main>,
    )
    expect(
      document
        .querySelector("[data-filters-content]")
        ?.getAttribute("data-surface"),
    ).toBe("bar")
    await expect.element(page.getByText("Min score")).toBeVisible()
    const desktopAxe = await runAxe(document.body)
    expect(desktopAxe.violations).toEqual([])
    await desktopView.unmount()

    await page.viewport(375, 812)
    const mobileView = await render(
      <main>
        <ResponsiveFiltersDemo />
      </main>,
    )
    const trigger = document.querySelector(
      '[data-slot="responsive-filters-trigger"]',
    ) as HTMLElement
    expect(trigger).not.toBeNull()
    expect(trigger.textContent).toContain("3")

    await userEvent.click(trigger)
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")
    await page.getByRole("button", { name: /Min Score/i }).click()
    const scoreButtons = page.getByRole("button", { name: /^(50|80|95)\+$/ })
    await expect.element(scoreButtons.first()).toBeVisible()
    expect(
      scoreButtons.first().element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)
    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])

    expect(errorSpy).not.toHaveBeenCalled()
    await mobileView.unmount()
  })

  it("names adapted Drawer and Sheet dialogs from mounted ResponsiveFiltersTitle instead of fallback 'Filters' (SPEC-1)", async () => {
    await page.viewport(375, 812)
    const view = await render(<MultiFacetHubHarness />)

    await userEvent.click(view.getByTestId("hub-trigger"))
    const drawerDialog = page.getByRole("dialog", { name: "Filter issues" })
    await expect.element(drawerDialog).toHaveAttribute("data-surface", "drawer")
    expect(drawerDialog.element().hasAttribute("aria-label")).toBe(false)
    expect(drawerDialog.element().getAttribute("aria-labelledby")).toBeTruthy()

    // Resize to Sheet and verify title naming persists cleanly.
    await page.viewport(700, 900)
    const sheetDialog = page.getByRole("dialog", { name: "Filter issues" })
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    expect(sheetDialog.element().hasAttribute("aria-label")).toBe(false)
    expect(sheetDialog.element().getAttribute("aria-labelledby")).toBeTruthy()

    await view.unmount()
  })

  it("does not resurrect a closed facet across a drawer -> sheet -> drawer round-trip resize (SPEC-3)", async () => {
    await page.viewport(375, 812)
    const view = await render(<MultiFacetHubHarness showProgrammaticNav />)

    await userEvent.click(view.getByTestId("hub-trigger"))
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    // Open the Status nested Drawer facet.
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="status"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()
    expect(view.getByTestId("active-facet-state").element().textContent).toBe(
      "status",
    )

    // Resize to Sheet: open facet resets to hub root.
    await page.viewport(700, 900)
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")
    await expect
      .poll(() => document.querySelector('[data-filters-part="facet-content"]'))
      .toBeNull()
    expect(view.getByTestId("active-facet-state").element().textContent).toBe(
      "root",
    )

    // Resize back to Drawer: previously closed facet must stay closed (never resurrect).
    await page.viewport(375, 812)
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")
    await nextFrames(4)
    expect(
      document.querySelector('[data-filters-part="facet-content"]'),
    ).toBeNull()
    expect(view.getByTestId("active-facet-state").element().textContent).toBe(
      "root",
    )

    await view.unmount()
  })

  it("fires onOpenChange(true, { reason: 'imperative-action' }) and opens the requested facet when openFacet(name) is called on a closed controlled hub across Drawer and Sheet", async () => {
    const onOpenChangeSpy = vi.fn()
    const onValueChangeSpy = vi.fn()
    const onActiveFacetChangeSpy = vi.fn()

    function ExternalFacetJumpButton() {
      const { state, actions } = useResponsiveFilters<HubFilters>()
      return (
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="external-open-priority"
            onClick={() => actions.openFacet("priority")}
          >
            Jump to Priority
          </Button>
          <span data-testid="controlled-active-facet">
            {state.activeFacet ?? "none"}
          </span>
        </>
      )
    }

    function ControlledHubHarness({
      vetoOpen = false,
    }: {
      readonly vetoOpen?: boolean
    }) {
      const [open, setOpen] = useState(false)
      const [filters, setFilters] = useState<HubFilters>({
        status: ["todo"],
        priority: null,
        minScore: null,
      })

      return (
        <main className="p-4">
          <ResponsiveFilters<HubFilters>
            open={open}
            onOpenChange={(nextOpen, details) => {
              onOpenChangeSpy(nextOpen, details.reason)
              if (nextOpen && vetoOpen) {
                details.cancel()
                return
              }
              if (!details.isCanceled) {
                setOpen(nextOpen)
              }
            }}
            onActiveFacetChange={onActiveFacetChangeSpy}
            value={filters}
            emptyValue={EMPTY_HUB_FILTERS}
            onValueChange={(next) => {
              setFilters(next)
              onValueChangeSpy(next)
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
          >
            <div className="flex items-center gap-2">
              <ResponsiveFiltersTrigger data-testid="controlled-hub-trigger" />
              <ExternalFacetJumpButton />
            </div>
            <ResponsiveFiltersContent>
              <ResponsiveFiltersHeader>
                <ResponsiveFiltersTitle>
                  Controlled filters
                </ResponsiveFiltersTitle>
              </ResponsiveFiltersHeader>
              <ResponsiveFiltersList>
                <ResponsiveFacetedFilter
                  name="status"
                  title="Status"
                  items={STATUS_ITEMS}
                >
                  <ResponsiveFacetedFilterTrigger />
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
                <ResponsiveFacetedFilter
                  name="priority"
                  title="Priority"
                  selectionMode="single"
                  items={PRIORITY_ITEMS}
                >
                  <ResponsiveFacetedFilterTrigger />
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
              </ResponsiveFiltersList>
              <ResponsiveFiltersFooter>
                <ResponsiveFiltersCancel />
                <ResponsiveFiltersApply data-testid="controlled-hub-apply" />
              </ResponsiveFiltersFooter>
            </ResponsiveFiltersContent>
          </ResponsiveFilters>
        </main>
      )
    }

    // 1. Controlled closed hub on Drawer (375x812)
    await page.viewport(375, 812)
    const drawerView = await render(<ControlledHubHarness />)

    expect(document.querySelector("[data-filters-content]")).toBeNull()
    await userEvent.click(drawerView.getByTestId("external-open-priority"))

    expect(onOpenChangeSpy).toHaveBeenCalledWith(true, "imperative-action")
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="priority"]',
        ),
      )
      .not.toBeNull()

    await userEvent.click(drawerView.getByRole("option", { name: "High" }))
    await userEvent.click(
      document.querySelector('[data-filters-part="facet-done"]') as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="priority"]',
        ),
      )
      .toBeNull()
    await userEvent.click(drawerView.getByTestId("controlled-hub-apply"))
    expect(onValueChangeSpy).toHaveBeenCalledWith({
      status: ["todo"],
      priority: "high",
      minScore: null,
    })
    await expect
      .poll(() => document.querySelector("[data-filters-content]"))
      .toBeNull()
    await drawerView.unmount()

    // 2. Controlled closed hub on Sheet (700x812)
    onOpenChangeSpy.mockClear()
    await page.viewport(700, 812)
    const sheetView = await render(<ControlledHubHarness />)

    expect(document.querySelector("[data-filters-content]")).toBeNull()
    await userEvent.click(sheetView.getByTestId("external-open-priority"))

    expect(onOpenChangeSpy).toHaveBeenCalledWith(true, "imperative-action")
    await expect
      .poll(() =>
        document
          .querySelector("[data-filters-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="priority"]',
        ),
      )
      .not.toBeNull()

    const sheetAxe = await runAxe(document.body)
    expect(sheetAxe.violations).toEqual([])
    await sheetView.unmount()

    // 3. Controlled hub vetoing openFacet(name) via details.cancel() stays closed,
    //    leaves activeFacet untouched, and never fires onActiveFacetChange
    onOpenChangeSpy.mockClear()
    onActiveFacetChangeSpy.mockClear()
    await page.viewport(375, 812)
    const vetoView = await render(<ControlledHubHarness vetoOpen />)

    await userEvent.click(vetoView.getByTestId("external-open-priority"))
    await nextFrames(4)
    expect(onOpenChangeSpy).toHaveBeenCalledWith(true, "imperative-action")
    expect(onActiveFacetChangeSpy).not.toHaveBeenCalled()
    expect(
      vetoView.getByTestId("controlled-active-facet").element().textContent,
    ).toBe("none")
    expect(document.querySelector("[data-filters-content]")).toBeNull()
    await vetoView.unmount()
  })

  it("aggregates registered slice constraints into hub canCommit, canClear, and HubFacetShell canClear, and distinguishes resetFilter/resetAll from discardFilter/discardAll", async () => {
    await page.viewport(375, 812)
    const onValueChange = vi.fn()
    const resetBaseline: HubFilters = {
      status: ["todo"],
      priority: "high",
      minScore: 80,
    }

    function ConstrainedMinScoreFacet() {
      const { state, actions } = useResponsiveFilterSlice<number | null>()
      const { registerSliceConstraint } =
        useResponsiveFilters<HubFilters>().actions

      useEffect(() => {
        return registerSliceConstraint("minScore", {
          isValid: (val) => typeof val === "number" && val >= 50,
          canClearEmpty: false,
        })
      }, [registerSliceConstraint])

      return (
        <div className="flex gap-2">
          <button
            type="button"
            data-testid="score-invalid"
            onClick={() => actions.select(10)}
          >
            Invalid 10
          </button>
          <button
            type="button"
            data-testid="score-95"
            onClick={() => actions.select(95)}
          >
            Valid 95
          </button>
          <output data-testid="score-slice-can-clear">
            {String(state.canClear)}
          </output>
        </div>
      )
    }

    function HubConstraintActions() {
      const { state, actions } = useResponsiveFilters<HubFilters>()
      return (
        <div
          data-testid="hub-constraint-telemetry"
          data-can-commit={String(state.canCommit)}
          data-can-clear={String(state.canClear)}
          data-can-reset={String(state.canReset)}
          data-status={state.value.status.join(",")}
          data-score={String(state.value.minScore)}
        >
          <button
            type="button"
            data-testid="btn-reset-status"
            onClick={() => actions.resetFilter("status")}
          >
            Reset status
          </button>
          <button
            type="button"
            data-testid="btn-discard-status"
            onClick={() => actions.discardFilter("status")}
          >
            Discard status
          </button>
          <button
            type="button"
            data-testid="btn-discard-all"
            onClick={() => actions.discardAll()}
          >
            Discard all
          </button>
        </div>
      )
    }

    function ConstrainedHubHarness() {
      const [filters, setFilters] = useState<HubFilters>({
        status: ["done"],
        priority: "low",
        minScore: 95,
      })

      return (
        <main className="p-4">
          <ResponsiveFilters<HubFilters>
            value={filters}
            resetValue={resetBaseline}
            emptyValue={EMPTY_HUB_FILTERS}
            onValueChange={(next) => {
              setFilters(next)
              onValueChange(next)
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
          >
            <ResponsiveFiltersTrigger data-testid="constrained-trigger" />
            <ResponsiveFiltersContent>
              <ResponsiveFiltersHeader>
                <ResponsiveFiltersTitle>
                  Constrained filters
                </ResponsiveFiltersTitle>
              </ResponsiveFiltersHeader>
              <HubConstraintActions />
              <ResponsiveFiltersList>
                <ResponsiveFacetedFilter
                  name="status"
                  title="Status"
                  items={STATUS_ITEMS}
                >
                  <ResponsiveFacetedFilterTrigger />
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
                <ResponsiveFiltersItem<HubFilters, "minScore">
                  name="minScore"
                  title="Min Score"
                  emptyValue={null}
                >
                  <ConstrainedMinScoreFacet />
                </ResponsiveFiltersItem>
              </ResponsiveFiltersList>
              <ResponsiveFiltersFooter>
                <ResponsiveFiltersClear />
                <ResponsiveFiltersReset />
                <ResponsiveFiltersCancel />
                <ResponsiveFiltersApply data-testid="constrained-apply" />
              </ResponsiveFiltersFooter>
            </ResponsiveFiltersContent>
          </ResponsiveFilters>
        </main>
      )
    }

    const view = await render(<ConstrainedHubHarness />)
    await userEvent.click(view.getByTestId("constrained-trigger"))
    await expect
      .poll(() => document.querySelector("[data-filters-content]"))
      .not.toBeNull()

    // Open Min Score sub-panel so ConstrainedMinScoreFacet mounts and registers its constraint!
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="minScore"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="minScore"]',
        ),
      )
      .not.toBeNull()

    // HubFacetShell's Clear button MUST be disabled because minScore has canClearEmpty: false!
    const facetClearBtn = document.querySelector<HTMLButtonElement>(
      '[data-filters-part="facet-clear"]',
    )!
    await expect.poll(() => facetClearBtn.disabled).toBe(true)

    // Hub-level Clear MUST also be disabled while minScore's constraint is registered!
    const telemetry = view.getByTestId("hub-constraint-telemetry")
    await expect.element(telemetry).toHaveAttribute("data-can-clear", "false")
    await expect.element(telemetry).toHaveAttribute("data-can-commit", "true")
    await expect.element(telemetry).toHaveAttribute("data-can-reset", "true")

    // Selecting invalid score (10 < 50) disables hub canCommit!
    await userEvent.click(view.getByTestId("score-invalid"))
    await expect.element(telemetry).toHaveAttribute("data-can-commit", "false")
    const applyBtn = view
      .getByTestId("constrained-apply")
      .element() as HTMLButtonElement
    expect(applyBtn.disabled).toBe(true)

    // Back to valid score (95) re-enables hub canCommit.
    await userEvent.click(view.getByTestId("score-95"))
    await expect.element(telemetry).toHaveAttribute("data-can-commit", "true")
    expect(applyBtn.disabled).toBe(false)

    // Close Min Score sub-panel to test resetFilter vs discardFilter vs resetAll vs discardAll.
    await userEvent.click(
      document.querySelector(
        '[data-action-sheet-part="sub-back"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="minScore"]',
        ),
      )
      .toBeNull()

    // resetFilter("status") restores resetBaseline.status ("todo"), NOT committedValue ("done")!
    await userEvent.click(view.getByTestId("btn-reset-status"))
    await expect.element(telemetry).toHaveAttribute("data-status", "todo")
    expect(onValueChange).not.toHaveBeenCalled()

    // discardFilter("status") reverts Staged Draft status back to committedValue ("done") without closing!
    await userEvent.click(view.getByTestId("btn-discard-status"))
    await expect.element(telemetry).toHaveAttribute("data-status", "done")
    expect(document.querySelector("[data-filters-content]")).not.toBeNull()

    // Reset button (resetAll) restores full resetBaseline (status="todo", score="80") in Staged Draft.
    await userEvent.click(view.getByRole("button", { name: "Reset" }))
    await expect.element(telemetry).toHaveAttribute("data-status", "todo")
    await expect.element(telemetry).toHaveAttribute("data-score", "80")

    // discardAll() reverts entire Staged Draft back to committedValue (status="done", score="95") without closing.
    await userEvent.click(view.getByTestId("btn-discard-all"))
    await expect.element(telemetry).toHaveAttribute("data-status", "done")
    await expect.element(telemetry).toHaveAttribute("data-score", "95")
    expect(document.querySelector("[data-filters-content]")).not.toBeNull()

    await view.unmount()
  })

  it("aggregates nested facet minSelection/maxSelection constraints into HubFacetShell, Clear, and Apply, and resolves summaries", async () => {
    await page.viewport(375, 812)
    const onValueChange = vi.fn()

    interface BoundedHubFilters {
      readonly status: readonly string[]
      readonly priority: string | null
    }

    function BoundedFacetHubHarness({
      initialStatus,
    }: {
      readonly initialStatus: readonly string[]
    }) {
      const [filters, setFilters] = useState<BoundedHubFilters>({
        status: initialStatus,
        priority: "high",
      })

      return (
        <main className="p-4">
          <ResponsiveFilters<BoundedHubFilters>
            value={filters}
            resetValue={{ status: ["todo"], priority: "high" }}
            emptyValue={{ status: [], priority: null }}
            onValueChange={(next) => {
              setFilters(next)
              onValueChange(next)
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
          >
            <ResponsiveFiltersTrigger data-testid="bounded-hub-trigger" />
            <ResponsiveFiltersContent>
              <ResponsiveFiltersHeader>
                <ResponsiveFiltersTitle>Bounded facets</ResponsiveFiltersTitle>
              </ResponsiveFiltersHeader>
              <ResponsiveFiltersList>
                <ResponsiveFacetedFilter
                  name="status"
                  title="Status"
                  items={STATUS_ITEMS}
                  selectedOptions={[
                    { value: "archived-sprint", label: "Archived Sprint" },
                  ]}
                  minSelection={1}
                  maxSelection={2}
                >
                  <ResponsiveFacetedFilterTrigger />
                  <ResponsiveFacetedFilterContent>
                    <ResponsiveFacetedFilterInput placeholder="Filter status..." />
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
                <ResponsiveFacetedFilter
                  name="priority"
                  title="Priority"
                  selectionMode="single"
                  items={PRIORITY_ITEMS}
                >
                  <ResponsiveFacetedFilterTrigger />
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
              </ResponsiveFiltersList>
              <ResponsiveFiltersFooter>
                <ResponsiveFiltersClear data-testid="bounded-hub-clear" />
                <ResponsiveFiltersReset data-testid="bounded-hub-reset" />
                <ResponsiveFiltersApply data-testid="bounded-hub-apply" />
              </ResponsiveFiltersFooter>
            </ResponsiveFiltersContent>
          </ResponsiveFilters>
        </main>
      )
    }

    // 1. Out-of-window selected option ("archived-sprint") resolves label in HubFacetShell summary,
    //    and minSelection=1 disables BOTH Hub Clear and HubFacetShell Clear!
    const validView = await render(
      <BoundedFacetHubHarness initialStatus={["archived-sprint"]} />,
    )
    await userEvent.click(validView.getByTestId("bounded-hub-trigger"))
    await expect
      .poll(() => document.querySelector("[data-filters-content]"))
      .not.toBeNull()

    const statusRowSummary = document.querySelector(
      '[data-slot="responsive-filters-facet-trigger"][data-facet="status"] [data-slot="responsive-filters-facet-summary"]',
    )
    expect(statusRowSummary?.textContent?.trim()).toBe("Archived Sprint")

    const hubClearBtn = validView
      .getByTestId("bounded-hub-clear")
      .element() as HTMLButtonElement
    await expect.poll(() => hubClearBtn.disabled).toBe(true)

    // Drill into Status sub-panel: HubFacetShell Clear is also disabled!
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="status"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()
    const facetClearBtn = document.querySelector<HTMLButtonElement>(
      '[data-filters-part="facet-clear"]',
    )!
    await expect.poll(() => facetClearBtn.disabled).toBe(true)
    expect((await runAxe(document.body)).violations).toEqual([])
    await validView.unmount()

    // 2. Out-of-bounds initial status ([], violating minSelection=1) gates ResponsiveFiltersApply!
    const invalidView = await render(
      <BoundedFacetHubHarness initialStatus={[]} />,
    )
    await userEvent.click(invalidView.getByTestId("bounded-hub-trigger"))
    await expect
      .poll(() => document.querySelector("[data-filters-content]"))
      .not.toBeNull()

    const applyBtn = invalidView
      .getByTestId("bounded-hub-apply")
      .element() as HTMLButtonElement
    await expect.poll(() => applyBtn.disabled).toBe(true)

    // Open Status, select "Todo" -> satisfies minSelection=1 -> Apply re-enables and commits!
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="status"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()
    await userEvent.click(invalidView.getByRole("option", { name: /Todo/ }))
    await userEvent.click(
      document.querySelector(
        '[data-action-sheet-part="sub-back"]',
      ) as HTMLElement,
    )
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .toBeNull()

    await expect.poll(() => applyBtn.disabled).toBe(false)
    await userEvent.click(applyBtn)
    expect(onValueChange).toHaveBeenLastCalledWith({
      status: ["todo"],
      priority: "high",
    })
    await invalidView.unmount()
  })

  it("preserves Min Score bottom padding and unclipped focus rings across Drawer (390x844, 375x667) and Sheet (640x844), plus immediate ResponsiveFiltersList clearance", async () => {
    const qs = (sel: string) => document.querySelector<HTMLElement>(sel)!
    const pb = (el: Element) => parsePx(getComputedStyle(el).paddingBottom)
    const contentSel =
      '[data-filters-part="facet-content"][data-facet="minScore"]'
    const triggerSel =
      '[data-slot="responsive-filters-facet-trigger"][data-facet="minScore"]'
    const cases = [
      [390, 844, "drawer", contentSel],
      [375, 667, "drawer", contentSel],
      [640, 844, "sheet", '[data-slot="sheet-content"]'],
    ] as const

    for (const [w, h, surface, popupSel] of cases) {
      await page.viewport(w, h)
      const view = await render(<MultiFacetHubHarness />)
      await userEvent.click(view.getByTestId("hub-trigger"))
      await expect
        .poll(() => qs("[data-filters-content]")?.getAttribute("data-surface"))
        .toBe(surface)
      await userEvent.click(qs(triggerSel))
      await expect.poll(() => document.querySelector(contentSel)).not.toBeNull()
      await nextFrames(4)
      const body = qs('[data-slot="responsive-filters-item-body"]')
      const btns = Array.from(
        body.querySelectorAll<HTMLButtonElement>("button"),
      )
      expect(pb(body)).toBeGreaterThanOrEqual(16)
      const lastBottom = btns.at(-1)!.getBoundingClientRect().bottom
      expect(
        qs(popupSel).getBoundingClientRect().bottom - lastBottom,
      ).toBeGreaterThanOrEqual(16)
      btns[0]!.focus()
      await nextFrames(2)
      expectFocusRingUnclipped(btns[0]!, 3)
      await view.unmount()
    }

    await page.viewport(390, 844)
    const immView = await render(
      <MultiFacetHubHarness
        commitMode="immediate"
        defaultOpen
        listClassName="p-4"
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
      />,
    )
    const listSel = '[data-slot="responsive-filters-list"]'
    await expect.poll(() => document.querySelector(listSel)).not.toBeNull()
    await nextFrames(4)
    const drawer = qs('[data-slot="drawer-popup"]')
    drawer.style.setProperty("--drawer-keyboard-inset", "220px")
    await nextFrames(2)
    expect(pb(qs(listSel))).toBe(16)
    expect(pb(qs('[data-slot="responsive-filters-frame"]'))).toBe(220)
    await immView.unmount()
  })
})
