import { useEffect, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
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
  ResponsiveFiltersFooter,
  ResponsiveFiltersHeader,
  ResponsiveFiltersItem,
  ResponsiveFiltersList,
  ResponsiveFiltersReset,
  ResponsiveFiltersTitle,
  ResponsiveFiltersTrigger,
  useResponsiveFilterSlice,
  useResponsiveFilters,
} from "@/components/ui/responsive-filters"
import type { ResponsiveOverlayInput } from "@/lib/responsive-engine"
import { runAxe } from "../../../setup/axe"
import {
  expectFocusRingUnclipped,
  nextFrames,
  parsePx,
  resetEmulation,
} from "../../../setup/browser-helpers"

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

function MinScoreInsetHubHarness({
  responsive = { base: "drawer", sm: "sheet", lg: "bar" },
  commitMode,
  listClassName,
  defaultOpen,
}: {
  readonly responsive?: ResponsiveOverlayInput<"bar">
  readonly commitMode?: "immediate" | "staged"
  readonly listClassName?: string
  readonly defaultOpen?: boolean
}) {
  const [filters, setFilters] = useState<HubFilters>({
    status: ["todo"],
    priority: null,
    minScore: null,
  })

  return (
    <main className="p-4">
      <ResponsiveFilters<HubFilters>
        value={filters}
        resetValue={EMPTY_HUB_FILTERS}
        emptyValue={EMPTY_HUB_FILTERS}
        commitMode={commitMode}
        defaultOpen={defaultOpen}
        onValueChange={setFilters}
        responsive={responsive}
      >
        <ResponsiveFiltersTrigger data-testid="hub-trigger" />
        <ResponsiveFiltersContent>
          <ResponsiveFiltersHeader>
            <ResponsiveFiltersTitle>Filter issues</ResponsiveFiltersTitle>
          </ResponsiveFiltersHeader>
          <ResponsiveFiltersList className={listClassName}>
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
          <ResponsiveFiltersFooter>
            <ResponsiveFiltersClear />
            <ResponsiveFiltersReset />
            <ResponsiveFiltersCancel />
            <ResponsiveFiltersApply />
          </ResponsiveFiltersFooter>
        </ResponsiveFiltersContent>
      </ResponsiveFilters>
    </main>
  )
}

describe("ResponsiveFilters constraints and insets", () => {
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
      const view = await render(<MinScoreInsetHubHarness />)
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
      <MinScoreInsetHubHarness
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
