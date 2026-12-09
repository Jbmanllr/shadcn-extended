import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { sheetFiltersSurface } from "@/components/ui/sheet-filters-surface"
import {
  SysthemeCommand,
  SysthemeCommandEmpty,
  SysthemeCommandGroup,
  SysthemeCommandInput,
  SysthemeCommandItem,
  SysthemeCommandList,
} from "@/components/ui/systheme-command"
import {
  SysthemeFacetedFilter,
  SysthemeFacetedFilterContent,
  SysthemeFacetedFilterEmpty,
  SysthemeFacetedFilterInput,
  SysthemeFacetedFilterItem,
  SysthemeFacetedFilterList,
  SysthemeFacetedFilterTrigger,
  createFacetItems,
} from "@/components/ui/systheme-faceted-filter"
import {
  SysthemeFilters,
  SysthemeFiltersApply,
  SysthemeFiltersCancel,
  SysthemeFiltersContent,
  SysthemeFiltersCount,
  SysthemeFiltersDescription,
  SysthemeFiltersFooter,
  SysthemeFiltersHeader,
  SysthemeFiltersList,
  SysthemeFiltersTitle,
  SysthemeFiltersTrigger,
  useResponsiveFilters,
} from "@/components/ui/systheme-filters"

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
      <SysthemeCommand>
        <SysthemeCommandInput placeholder="Jump to filter facet..." />
        <SysthemeCommandList>
          <SysthemeCommandGroup heading="Jump to facet">
            <SysthemeCommandItem
              value="status"
              keywords={["workflow", "state"]}
              onSelect={() => actions.openFacet("status")}
            >
              <span>Status</span>
            </SysthemeCommandItem>
            <SysthemeCommandItem
              value="priority"
              keywords={["severity", "urgency"]}
              onSelect={() => actions.openFacet("priority")}
            >
              <span>Priority</span>
            </SysthemeCommandItem>
          </SysthemeCommandGroup>
        </SysthemeCommandList>
        <SysthemeCommandEmpty>No matching facets.</SysthemeCommandEmpty>
      </SysthemeCommand>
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
      <SysthemeFilters<TicketFilters>
        value={filters}
        emptyValue={EMPTY_FILTERS}
        onValueChange={setFilters}
        responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
        sheetSurface={sheetFiltersSurface}
      >
        <SysthemeFiltersTrigger />
        <SysthemeFiltersContent>
          <SysthemeFiltersHeader>
            <SysthemeFiltersTitle>Issue Filters</SysthemeFiltersTitle>
            <SysthemeFiltersDescription>
              Search or pick a facet to refine issues.
            </SysthemeFiltersDescription>
          </SysthemeFiltersHeader>

          <FacetQuickJumpCommand />

          <SysthemeFiltersList>
            <SysthemeFacetedFilter
              name="status"
              title="Status"
              items={STATUS_ITEMS}
            >
              <SysthemeFacetedFilterTrigger />
              <SysthemeFacetedFilterContent>
                <SysthemeFacetedFilterInput placeholder="Filter status..." />
                <SysthemeFacetedFilterList>
                  {(item) => (
                    <SysthemeFacetedFilterItem
                      key={item.value}
                      value={item.value}
                      count={item.count}
                    >
                      {item.label}
                    </SysthemeFacetedFilterItem>
                  )}
                </SysthemeFacetedFilterList>
                <SysthemeFacetedFilterEmpty>
                  No matching statuses.
                </SysthemeFacetedFilterEmpty>
              </SysthemeFacetedFilterContent>
            </SysthemeFacetedFilter>

            <SysthemeFacetedFilter
              name="priority"
              title="Priority"
              selectionMode="single"
              items={PRIORITY_ITEMS}
            >
              <SysthemeFacetedFilterTrigger />
              <SysthemeFacetedFilterContent>
                <SysthemeFacetedFilterList>
                  {(item) => (
                    <SysthemeFacetedFilterItem
                      key={item.value}
                      value={item.value}
                      count={item.count}
                    >
                      {item.label}
                    </SysthemeFacetedFilterItem>
                  )}
                </SysthemeFacetedFilterList>
              </SysthemeFacetedFilterContent>
            </SysthemeFacetedFilter>
          </SysthemeFiltersList>

          <SysthemeFiltersFooter>
            <SysthemeFiltersCancel />
            <SysthemeFiltersApply>
              <span>Apply</span>
              <SysthemeFiltersCount scope="draft" />
            </SysthemeFiltersApply>
          </SysthemeFiltersFooter>
        </SysthemeFiltersContent>
      </SysthemeFilters>

      <output data-testid="committed-filters" className="mt-3 block text-xs">
        {`status:${filters.status.join(",")}|priority:${filters.priority ?? "none"}`}
      </output>
    </div>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("Tier 2: Command inside SysthemeFilters", () => {
  it("jumps from embedded SysthemeCommand into a nested Drawer facet via openFacet(name), stages edits, applies atomically, and passes axe", async () => {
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

    // Filter inside embedded SysthemeCommand and select "Priority" -> openFacet("priority").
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

  it("jumps from embedded SysthemeCommand into a Sheet drill-down facet via openFacet(name) and passes axe", async () => {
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

    // Filter inside embedded SysthemeCommand and jump straight into "Status" drill-down sub-panel.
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
