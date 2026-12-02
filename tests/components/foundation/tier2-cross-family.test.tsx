import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  ResponsiveCommand,
  ResponsiveCommandEmpty,
  ResponsiveCommandGroup,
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
} from "@/components/ui/responsive-faceted-filter"
import {
  ResponsiveFilters,
  ResponsiveFiltersApply,
  ResponsiveFiltersCancel,
  ResponsiveFiltersContent,
  ResponsiveFiltersCount,
  ResponsiveFiltersDescription,
  ResponsiveFiltersFooter,
  ResponsiveFiltersHeader,
  ResponsiveFiltersList,
  ResponsiveFiltersTitle,
  ResponsiveFiltersTrigger,
  useResponsiveFilters,
} from "@/components/ui/responsive-filters"

import { runAxe } from "../../setup/axe"

interface TicketFilters extends Record<string, unknown> {
  readonly status: string[]
  readonly priority: string | null
}

const EMPTY_FILTERS: TicketFilters = {
  status: [],
  priority: null,
}

const STATUS_ITEMS = createFacetItems([
  { value: "backlog", label: "Backlog", count: 14 },
  { value: "todo", label: "Todo", count: 9 },
  { value: "in-progress", label: "In Progress", count: 6 },
  { value: "done", label: "Done", count: 23 },
])

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low", count: 11 },
  { value: "medium", label: "Medium", count: 18 },
  { value: "high", label: "High", count: 7 },
  { value: "urgent", label: "Urgent", count: 2 },
])

function FacetQuickJumpCommand() {
  const { state, actions } = useResponsiveFilters<TicketFilters>()

  if (state.surface === "bar") {
    return null
  }

  return (
    <div
      data-testid="filters-command-jump"
      className="border-b border-border p-2"
    >
      <ResponsiveCommand>
        <ResponsiveCommandInput placeholder="Jump to filter facet..." />
        <ResponsiveCommandList>
          <ResponsiveCommandGroup heading="Jump to facet">
            <ResponsiveCommandItem
              value="status"
              keywords={["workflow", "state"]}
              onSelect={() => actions.openFacet("status")}
            >
              <span>Status</span>
            </ResponsiveCommandItem>
            <ResponsiveCommandItem
              value="priority"
              keywords={["severity", "urgency"]}
              onSelect={() => actions.openFacet("priority")}
            >
              <span>Priority</span>
            </ResponsiveCommandItem>
          </ResponsiveCommandGroup>
        </ResponsiveCommandList>
        <ResponsiveCommandEmpty>No matching facets.</ResponsiveCommandEmpty>
      </ResponsiveCommand>
    </div>
  )
}

function FiltersWithEmbeddedCommandHarness() {
  const [filters, setFilters] = useState<TicketFilters>({
    status: ["todo"],
    priority: null,
  })

  return (
    <div className="p-4">
      <ResponsiveFilters<TicketFilters>
        value={filters}
        emptyValue={EMPTY_FILTERS}
        onValueChange={setFilters}
        responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
      >
        <ResponsiveFiltersTrigger />
        <ResponsiveFiltersContent>
          <ResponsiveFiltersHeader>
            <ResponsiveFiltersTitle>Issue Filters</ResponsiveFiltersTitle>
            <ResponsiveFiltersDescription>
              Search or pick a facet to refine issues.
            </ResponsiveFiltersDescription>
          </ResponsiveFiltersHeader>

          <FacetQuickJumpCommand />

          <ResponsiveFiltersList>
            <ResponsiveFacetedFilter
              name="status"
              title="Status"
              items={STATUS_ITEMS}
            >
              <ResponsiveFacetedFilterTrigger />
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
              <ResponsiveFacetedFilterTrigger />
              <ResponsiveFacetedFilterContent>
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
              </ResponsiveFacetedFilterContent>
            </ResponsiveFacetedFilter>
          </ResponsiveFiltersList>

          <ResponsiveFiltersFooter>
            <ResponsiveFiltersCancel />
            <ResponsiveFiltersApply>
              <span>Apply</span>
              <ResponsiveFiltersCount scope="draft" />
            </ResponsiveFiltersApply>
          </ResponsiveFiltersFooter>
        </ResponsiveFiltersContent>
      </ResponsiveFilters>

      <output data-testid="committed-filters" className="mt-3 block text-xs">
        {`status:${filters.status.join(",")}|priority:${filters.priority ?? "none"}`}
      </output>
    </div>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("Tier 2 cross-family composition: embedded ResponsiveCommand inside ResponsiveFilters", () => {
  it("jumps from embedded ResponsiveCommand into a nested Drawer facet via openFacet(name), stages edits, applies atomically, and passes axe", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(390, 844)
    const view = await render(<FiltersWithEmbeddedCommandHarness />)

    await page.getByRole("button", { name: /Filters/i }).click()
    const hubDrawer = page.getByRole("dialog", { name: "Issue Filters" })
    await expect.element(hubDrawer).toHaveAttribute("data-surface", "drawer")

    const hubAxe = await runAxe(document.body)
    expect(hubAxe.violations).toEqual([])

    // Filter inside embedded ResponsiveCommand and select "Priority" -> openFacet("priority").
    const jumpInput = page.getByPlaceholder("Jump to filter facet...")
    await jumpInput.click()
    await userEvent.type(jumpInput, "urgency")
    await page.getByRole("option", { name: "Priority" }).click()

    const priorityFacet = page.getByRole("dialog", { name: "Priority" })
    await expect.element(priorityFacet).toBeVisible()
    await expect
      .element(priorityFacet)
      .toHaveAttribute("data-filters-part", "facet-content")

    const nestedAxe = await runAxe(document.body)
    expect(nestedAxe.violations).toEqual([])

    // Stage "Urgent" inside the nested facet Drawer, return to hub, and verify committed state hasn't mutated yet.
    await priorityFacet.getByRole("option", { name: /Urgent/i }).click()
    await priorityFacet.getByRole("button", { name: "Done" }).click()
    await expect
      .poll(() => document.querySelector('[data-filters-part="facet-content"]'))
      .toBeNull()

    await expect
      .element(page.getByTestId("committed-filters"))
      .toHaveTextContent("status:todo|priority:none")

    // Apply atomically at hub level.
    await hubDrawer.getByRole("button", { name: /Apply/i }).click()
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()
    await expect
      .element(page.getByTestId("committed-filters"))
      .toHaveTextContent("status:todo|priority:urgent")

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("jumps from embedded ResponsiveCommand into a Sheet drill-down facet via openFacet(name) and passes axe", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(700, 900)
    const view = await render(<FiltersWithEmbeddedCommandHarness />)

    await page.getByRole("button", { name: /Filters/i }).click()
    const hubSheet = page.getByRole("dialog", { name: "Issue Filters" })
    await expect.element(hubSheet).toHaveAttribute("data-surface", "sheet")

    const sheetHubAxe = await runAxe(document.body)
    expect(sheetHubAxe.violations).toEqual([])

    // Filter inside embedded ResponsiveCommand and jump straight into "Status" drill-down sub-panel.
    const jumpInput = page.getByPlaceholder("Jump to filter facet...")
    await jumpInput.click()
    await userEvent.type(jumpInput, "workflow")
    await page.getByRole("option", { name: "Status" }).click()

    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .not.toBeNull()

    const drilldownAxe = await runAxe(document.body)
    expect(drilldownAxe.violations).toEqual([])

    // Select "Done" inside the drilled-in Status facet, go Back, and Apply atomically.
    await page.getByRole("option", { name: /Done/i }).click()
    await page.getByRole("button", { name: "Back" }).click()
    await expect
      .poll(() => document.querySelector('[data-filters-part="facet-content"]'))
      .toBeNull()

    await hubSheet.getByRole("button", { name: /Apply/i }).click()
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()
    await expect
      .element(page.getByTestId("committed-filters"))
      .toHaveTextContent("status:todo,done|priority:none")

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })
})
