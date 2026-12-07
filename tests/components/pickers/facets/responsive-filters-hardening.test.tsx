import { StrictMode, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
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
  ResponsiveFiltersFooter,
  ResponsiveFiltersHeader,
  ResponsiveFiltersList,
  ResponsiveFiltersTitle,
  ResponsiveFiltersTrigger,
  useResponsiveFilters,
  type ResponsiveFiltersActions,
} from "@/components/ui/responsive-filters"
import { runAxe } from "../../../setup/axe"
import { nextFrames, resetEmulation } from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
})

interface HubFilters extends Record<string, unknown> {
  readonly status: string[]
  readonly priority: string | null
}

const EMPTY_FILTERS: HubFilters = { status: [], priority: null }

const STATUS_ITEMS = createFacetItems([
  { value: "backlog", label: "Backlog" },
  { value: "todo", label: "Todo" },
  { value: "done", label: "Done" },
])

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low" },
  { value: "high", label: "High" },
])

function OpenFacetButton({
  facet,
  testId,
}: {
  readonly facet: string
  readonly testId: string
}) {
  const { actions } = useResponsiveFilters<HubFilters>()
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={() => actions.openFacet(facet)}
    >
      Jump to {facet}
    </button>
  )
}

describe("ResponsiveFilters hardening (#211)", () => {
  it("handles refused and external controlled open transitions cleanly", async () => {
    for (const surface of ["drawer", "sheet"] as const) {
      await page.viewport(surface === "drawer" ? 390 : 700, 844)
      const onActiveFacetChange = vi.fn<(facetId: string | null) => void>()
      const onCancel = vi.fn()
      const onValueChange = vi.fn()
      const onOpenChange = vi.fn()

      function ControlledHub() {
        const [open, setOpen] = useState(true)
        const [acceptOpen, setAcceptOpen] = useState(false)
        const actionsRef = useRef<ResponsiveFiltersActions | null>(null)

        return (
          <main className="p-4">
            <button
              type="button"
              data-testid={`imp-close-${surface}`}
              onClick={() => actionsRef.current?.close()}
            >
              Imperative close
            </button>
            <button
              type="button"
              data-testid={`ext-close-${surface}`}
              onClick={() => setOpen(false)}
            >
              External close
            </button>
            <button
              type="button"
              data-testid={`ext-open-${surface}`}
              onClick={() => setOpen(true)}
            >
              External open
            </button>
            <button
              type="button"
              data-testid={`enable-open-${surface}`}
              onClick={() => setAcceptOpen(true)}
            >
              Accept open
            </button>
            <ResponsiveFilters<HubFilters>
              open={open}
              onOpenChange={(nextOpen, details) => {
                onOpenChange(nextOpen, details)
                if (nextOpen && acceptOpen) {
                  setOpen(true)
                }
              }}
              actionsRef={actionsRef}
              defaultValue={{ status: ["backlog"], priority: null }}
              emptyValue={EMPTY_FILTERS}
              dismissPolicy="commit"
              onValueChange={onValueChange}
              onCancel={onCancel}
              onActiveFacetChange={onActiveFacetChange}
              responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
            >
              <OpenFacetButton
                facet="status"
                testId={`jump-status-${surface}`}
              />
              <ResponsiveFiltersTrigger />
              <ResponsiveFiltersContent>
                <ResponsiveFiltersHeader>
                  <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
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
                </ResponsiveFiltersList>
                <ResponsiveFiltersFooter>
                  <ResponsiveFiltersCancel />
                  <ResponsiveFiltersApply />
                </ResponsiveFiltersFooter>
              </ResponsiveFiltersContent>
            </ResponsiveFilters>
          </main>
        )
      }

      const view = await render(<ControlledHub />)
      await expect
        .element(page.getByRole("heading", { name: "Filters" }))
        .toBeVisible()

      // Drill into Status and stage "Todo"
      await userEvent.click(page.getByRole("button", { name: /Status/i }))
      await expect
        .element(page.getByRole("option", { name: "Todo" }))
        .toBeVisible()
      await userEvent.click(page.getByRole("option", { name: "Todo" }))
      expect(
        page
          .getByRole("option", { name: "Todo" })
          .element()
          .getAttribute("aria-selected"),
      ).toBe("true")
      expect(onActiveFacetChange).toHaveBeenLastCalledWith("status")
      onActiveFacetChange.mockClear()

      // 1. Refused controlled close (open stays true) preserves BOTH activeFacet and Staged Draft
      ;(
        page.getByTestId(`imp-close-${surface}`).element() as HTMLButtonElement
      ).click()
      await nextFrames(4)
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
      expect(onActiveFacetChange).not.toHaveBeenCalled()
      expect(onCancel).not.toHaveBeenCalled()
      expect(onValueChange).not.toHaveBeenCalled()
      await expect
        .element(page.getByRole("option", { name: "Todo" }))
        .toBeVisible()
      expect(
        page
          .getByRole("option", { name: "Todo" })
          .element()
          .getAttribute("aria-selected"),
      ).toBe("true")

      if (surface === "sheet") {
        // After a refused controlled Sheet close, Back and Escape must still pop cleanly!
        await userEvent.click(page.getByRole("button", { name: "Back" }))
        await expect
          .poll(() =>
            document.querySelector('[data-filters-part="facet-content"]'),
          )
          .toBeNull()
        await expect
          .element(page.getByRole("heading", { name: "Filters" }))
          .toBeVisible()

        // Re-drill into Status, trigger another refused controlled close, then press Escape to pop back
        await userEvent.click(page.getByRole("button", { name: /Status/i }))
        await expect
          .element(page.getByRole("option", { name: "Todo" }))
          .toBeVisible()
        ;(
          page
            .getByTestId(`imp-close-${surface}`)
            .element() as HTMLButtonElement
        ).click()
        await nextFrames(4)
        await userEvent.keyboard("{Escape}")
        await expect
          .poll(() =>
            document.querySelector('[data-filters-part="facet-content"]'),
          )
          .toBeNull()
        await expect
          .element(page.getByRole("heading", { name: "Filters" }))
          .toBeVisible()

        // Re-drill into Status for step 2 (external close)
        await userEvent.click(page.getByRole("button", { name: /Status/i }))
        await expect
          .element(page.getByRole("option", { name: "Todo" }))
          .toBeVisible()
        onActiveFacetChange.mockClear()
      }

      // 2. External open: true -> false clears activeFacet once, notifies onActiveFacetChange(null) ONCE, discards draft silently
      ;(
        page.getByTestId(`ext-close-${surface}`).element() as HTMLButtonElement
      ).click()
      await expect
        .poll(() =>
          document.querySelector('[data-filters-part="facet-content"]'),
        )
        .toBeNull()
      await expect.poll(() => onActiveFacetChange.mock.calls.length).toBe(1)
      expect(onActiveFacetChange).toHaveBeenCalledWith(null)
      expect(onCancel).not.toHaveBeenCalled()
      expect(onValueChange).not.toHaveBeenCalled()

      // 3. Re-opening externally opens on hub root (NOT stale facet) with discarded draft
      ;(
        page.getByTestId(`ext-open-${surface}`).element() as HTMLButtonElement
      ).click()
      await expect
        .element(page.getByRole("heading", { name: "Filters" }))
        .toBeVisible()
      expect(
        document.querySelector('[data-filters-part="facet-content"]'),
      ).toBeNull()
      await expect
        .poll(
          () =>
            page.getByRole("button", { name: /Status/i }).element().textContent,
        )
        .not.toContain("Todo")

      // 4. Close again, then call openFacet("status") on closed controlled hub (false -> true) -> opens directly into Status!
      ;(
        page.getByTestId(`ext-close-${surface}`).element() as HTMLButtonElement
      ).click()
      await expect
        .poll(() => document.querySelector("[data-filters-content]"))
        .toBeNull()
      await userEvent.click(page.getByTestId(`enable-open-${surface}`))
      await userEvent.click(page.getByTestId(`jump-status-${surface}`))
      await expect
        .element(page.getByRole("option", { name: "Todo" }))
        .toBeVisible()

      await view.unmount()
    }
  })

  it("forwards resolved modal and disablePointerDismissal to nested Drawer", async () => {
    await page.viewport(390, 844)

    // 1. modal={false} -> neither root hub nor nested facet Drawer mounts a modal backdrop
    const nonModalView = await render(
      <main className="p-4">
        <ResponsiveFilters<HubFilters>
          defaultOpen
          modal={false}
          defaultValue={EMPTY_FILTERS}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <ResponsiveFiltersTrigger />
          <ResponsiveFiltersContent>
            <ResponsiveFiltersHeader>
              <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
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
            </ResponsiveFiltersList>
          </ResponsiveFiltersContent>
        </ResponsiveFilters>
      </main>,
    )

    await userEvent.click(page.getByRole("button", { name: /Status/i }))
    await expect
      .element(page.getByRole("option", { name: "Todo" }))
      .toBeVisible()
    expect(
      document.querySelectorAll('[data-slot="drawer-overlay"]').length,
    ).toBe(0)
    const nonModalFacetViewport = document
      .querySelector('[data-filters-part="facet-content"]')
      ?.closest('[data-slot="drawer-viewport"]')
    expect(nonModalFacetViewport?.getAttribute("data-modal")).toBe("false")
    await nonModalView.unmount()

    // 2. modal={{ drawer: "trap-focus" }} + drawerProps={{ disablePointerDismissal: true }}
    //    resolves surface map cleanly ("trap-focus", never "[object Object]" or "true") and blocks outside pointer dismissal on nested Drawer
    const lockedView = await render(
      <main className="p-4">
        <button type="button" data-testid="outside-target">
          Outside target
        </button>
        <ResponsiveFilters<HubFilters>
          defaultOpen
          modal={{ drawer: "trap-focus" }}
          drawerProps={{ disablePointerDismissal: true }}
          defaultValue={EMPTY_FILTERS}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <ResponsiveFiltersTrigger />
          <ResponsiveFiltersContent>
            <ResponsiveFiltersHeader>
              <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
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
            </ResponsiveFiltersList>
          </ResponsiveFiltersContent>
        </ResponsiveFilters>
      </main>,
    )

    await userEvent.click(page.getByRole("button", { name: /Status/i }))
    await expect
      .element(page.getByRole("option", { name: "Todo" }))
      .toBeVisible()
    expect(
      document.querySelectorAll('[data-slot="drawer-overlay"]').length,
    ).toBe(0)
    const trapFocusFacetViewport = document
      .querySelector('[data-filters-part="facet-content"]')
      ?.closest('[data-slot="drawer-viewport"]')
    expect(trapFocusFacetViewport?.getAttribute("data-modal")).toBe(
      "trap-focus",
    )

    // Pointer press outside nested facet Drawer must NOT dismiss it
    await userEvent.click(page.getByTestId("outside-target"))
    await nextFrames(4)
    await expect
      .element(page.getByRole("option", { name: "Todo" }))
      .toBeVisible()
    await lockedView.unmount()
  })

  it("names nested Drawer facets via DrawerTitle without duplicate aria-label", async () => {
    await page.viewport(390, 844)

    const view = await render(
      <main className="p-4">
        <ResponsiveFilters<HubFilters>
          defaultOpen
          defaultValue={EMPTY_FILTERS}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <ResponsiveFiltersTrigger />
          <ResponsiveFiltersContent>
            <ResponsiveFiltersHeader>
              <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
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
                title={<span>Custom Priority Heading</span>}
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
          </ResponsiveFiltersContent>
        </ResponsiveFilters>
      </main>,
    )

    // 1. Default string title
    await userEvent.click(page.getByRole("button", { name: /Status/i }))
    await expect
      .element(page.getByRole("option", { name: "Todo" }))
      .toBeVisible()

    const statusPopup = document.querySelector<HTMLElement>(
      '[data-filters-part="facet-content"][data-facet="status"]',
    )!
    expect(statusPopup).not.toBeNull()
    expect(statusPopup.hasAttribute("aria-label")).toBe(false)
    const statusLabelId = statusPopup.getAttribute("aria-labelledby")
    expect(statusLabelId).toBeTruthy()
    expect(document.getElementById(statusLabelId!)?.textContent).toBe("Status")
    expect((await runAxe(document.body)).violations).toEqual([])

    await userEvent.click(page.getByRole("button", { name: "Done" }))
    await expect
      .poll(() =>
        document.querySelector(
          '[data-filters-part="facet-content"][data-facet="status"]',
        ),
      )
      .toBeNull()

    // 2. Custom JSX title
    await userEvent.click(
      page.getByRole("button", { name: /Custom Priority Heading/i }),
    )
    await expect
      .element(page.getByRole("option", { name: "High" }))
      .toBeVisible()

    const priorityPopup = document.querySelector<HTMLElement>(
      '[data-filters-part="facet-content"][data-facet="priority"]',
    )!
    expect(priorityPopup).not.toBeNull()
    expect(priorityPopup.hasAttribute("aria-label")).toBe(false)
    const priorityLabelId = priorityPopup.getAttribute("aria-labelledby")
    expect(priorityLabelId).toBeTruthy()
    expect(document.getElementById(priorityLabelId!)?.textContent).toBe(
      "Custom Priority Heading",
    )
    expect((await runAxe(document.body)).violations).toEqual([])

    await view.unmount()
  })

  it("supports custom render, nativeButton=false, and disabled on Trigger", async () => {
    await page.viewport(390, 844)

    const view = await render(
      <main className="p-4">
        <ResponsiveFilters<HubFilters>
          defaultValue={EMPTY_FILTERS}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <ResponsiveFiltersTrigger
            render={
              <span
                role="button"
                tabIndex={0}
                data-testid="custom-filters-trigger"
              />
            }
            nativeButton={false}
          >
            Open Filters
          </ResponsiveFiltersTrigger>
          <ResponsiveFiltersContent>
            <ResponsiveFiltersHeader>
              <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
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
            </ResponsiveFiltersList>
          </ResponsiveFiltersContent>
        </ResponsiveFilters>
      </main>,
    )

    const customTrigger = page
      .getByTestId("custom-filters-trigger")
      .element() as HTMLElement
    expect(customTrigger.tagName).toBe("SPAN")
    expect(customTrigger.hasAttribute("type")).toBe(false)
    expect(customTrigger.getAttribute("data-filters-part")).toBe("trigger")
    expect((await runAxe(document.body)).violations).toEqual([])

    // Keyboard activation (Enter) opens Drawer hub cleanly
    customTrigger.focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .element(page.getByRole("heading", { name: "Filters" }))
      .toBeVisible()
    await view.unmount()

    // Disabled custom trigger blocks activation and exposes aria-disabled
    const disabledView = await render(
      <main className="p-4">
        <ResponsiveFilters<HubFilters>
          defaultValue={EMPTY_FILTERS}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <ResponsiveFiltersTrigger
            render={
              <span
                role="button"
                tabIndex={0}
                data-testid="disabled-filters-trigger"
              />
            }
            nativeButton={false}
            disabled
          >
            Locked Filters
          </ResponsiveFiltersTrigger>
          <ResponsiveFiltersContent>
            <ResponsiveFiltersHeader>
              <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
            </ResponsiveFiltersHeader>
          </ResponsiveFiltersContent>
        </ResponsiveFilters>
      </main>,
    )

    const disabledTrigger = page
      .getByTestId("disabled-filters-trigger")
      .element() as HTMLElement
    expect(disabledTrigger.getAttribute("aria-disabled")).toBe("true")
    expect(disabledTrigger.hasAttribute("type")).toBe(false)
    disabledTrigger.focus()
    await userEvent.keyboard("{Enter}")
    await nextFrames(3)
    expect(document.querySelector("[data-filters-content]")).toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])
    await disabledView.unmount()
  })

  it("resets activeFacet cleanly when the active facet unmounts on Sheet and Drawer (StrictMode-safe) and uses stock Button hub trigger rows", async () => {
    for (const surface of ["sheet", "drawer"] as const) {
      await page.viewport(surface === "drawer" ? 390 : 700, 844)
      const onActiveFacetChange = vi.fn<(facetId: string | null) => void>()

      function DynamicFacetHub() {
        const [showStatus, setShowStatus] = useState(true)
        return (
          <StrictMode>
            <main className="p-4">
              <button
                type="button"
                data-testid={`remove-status-${surface}`}
                onClick={() => setShowStatus(false)}
              >
                Remove Status Facet
              </button>
              <ResponsiveFilters<HubFilters>
                defaultOpen
                defaultValue={{ status: ["backlog"], priority: null }}
                emptyValue={EMPTY_FILTERS}
                onActiveFacetChange={onActiveFacetChange}
                responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
              >
                <ResponsiveFiltersTrigger />
                <ResponsiveFiltersContent>
                  <ResponsiveFiltersHeader>
                    <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
                  </ResponsiveFiltersHeader>
                  <ResponsiveFiltersList>
                    {showStatus ? (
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
                    ) : null}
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
                </ResponsiveFiltersContent>
              </ResponsiveFilters>
            </main>
          </StrictMode>
        )
      }

      const view = await render(<DynamicFacetHub />)
      await nextFrames(3)

      // Hub facet trigger row uses stock Button (ghost) & stock Badge (no rounded-sm/font-normal).
      const statusRow = document.querySelector<HTMLButtonElement>(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="status"]',
      )!
      expect(statusRow).not.toBeNull()
      expect(statusRow.className).toContain("hover:bg-muted")
      expect(statusRow.className).toContain("min-h-11")
      const countBadge = statusRow.querySelector(
        '[data-filters-part="facet-count"]',
      )!
      expect(countBadge.className).not.toContain("rounded-sm")
      expect(countBadge.className).not.toContain("font-normal")

      // Drill into Status facet -> stays open under StrictMode.
      await userEvent.click(statusRow)
      await expect
        .element(page.getByRole("option", { name: "Todo" }))
        .toBeVisible()
      expect(onActiveFacetChange).toHaveBeenLastCalledWith("status")

      // Conditionally unmount the active Status facet while hub remains open!
      const removeBtn = view.container.querySelector<HTMLButtonElement>(
        `[data-testid="remove-status-${surface}"]`,
      )!
      removeBtn.click()

      // Must reset activeFacet to null (notifying once) and return cleanly to root hub list!
      await expect
        .poll(() => onActiveFacetChange.mock.calls.at(-1)?.[0])
        .toBeNull()
      expect(
        onActiveFacetChange.mock.calls.filter(([id]) => id === null),
      ).toHaveLength(1)

      const priorityRow = document.querySelector<HTMLButtonElement>(
        '[data-slot="responsive-filters-facet-trigger"][data-facet="priority"]',
      )!
      expect(priorityRow).not.toBeNull()
      await expect.poll(() => priorityRow.closest("[hidden]")).toBeNull()

      // Sibling Priority facet remains drillable with zero axe violations.
      await userEvent.click(priorityRow)
      await expect
        .element(page.getByRole("option", { name: "High" }))
        .toBeVisible()
      expect((await runAxe(document.body)).violations).toEqual([])

      await view.unmount()
    }
  })
})
