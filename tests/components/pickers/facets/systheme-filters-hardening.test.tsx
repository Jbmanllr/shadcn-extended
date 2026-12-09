import { memo, Profiler, StrictMode, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  SysthemeFacetedFilter,
  SysthemeFacetedFilterContent,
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
  SysthemeFiltersFooter,
  SysthemeFiltersHeader,
  SysthemeFiltersItem,
  SysthemeFiltersList,
  SysthemeFiltersTitle,
  SysthemeFiltersTrigger,
  useResponsiveFilterSlice,
  useResponsiveFilters,
  type SysthemeFiltersActions,
} from "@/components/ui/systheme-filters"
import { SysthemeFiltersDemo } from "../../../../registry/shadcn/examples/pickers/systheme-filters-demo"
import { runAxe } from "../../../setup/axe"
import {
  emulateCoarseTouch,
  nextFrames,
  parsePx,
  resetEmulation,
} from "../../../setup/browser-helpers"
import { sheetFiltersSurface } from "@/components/ui/sheet-filters-surface"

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

describe("SysthemeFilters hardening (#211)", () => {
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
        const actionsRef = useRef<SysthemeFiltersActions | null>(null)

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
            <SysthemeFilters<HubFilters>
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
              sheetSurface={sheetFiltersSurface}
            >
              <OpenFacetButton
                facet="status"
                testId={`jump-status-${surface}`}
              />
              <SysthemeFiltersTrigger />
              <SysthemeFiltersContent>
                <SysthemeFiltersHeader>
                  <SysthemeFiltersTitle>Filters</SysthemeFiltersTitle>
                </SysthemeFiltersHeader>
                <SysthemeFiltersList>
                  <SysthemeFacetedFilter
                    name="status"
                    title="Status"
                    items={STATUS_ITEMS}
                  >
                    <SysthemeFacetedFilterTrigger />
                    <SysthemeFacetedFilterContent>
                      <SysthemeFacetedFilterList>
                        {(item) => (
                          <SysthemeFacetedFilterItem
                            key={item.value}
                            value={item.value}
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
                  <SysthemeFiltersApply />
                </SysthemeFiltersFooter>
              </SysthemeFiltersContent>
            </SysthemeFilters>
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
        <SysthemeFilters<HubFilters>
          defaultOpen
          modal={false}
          defaultValue={EMPTY_FILTERS}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <SysthemeFiltersTrigger />
          <SysthemeFiltersContent>
            <SysthemeFiltersHeader>
              <SysthemeFiltersTitle>Filters</SysthemeFiltersTitle>
            </SysthemeFiltersHeader>
            <SysthemeFiltersList>
              <SysthemeFacetedFilter
                name="status"
                title="Status"
                items={STATUS_ITEMS}
              >
                <SysthemeFacetedFilterTrigger />
                <SysthemeFacetedFilterContent>
                  <SysthemeFacetedFilterList>
                    {(item) => (
                      <SysthemeFacetedFilterItem
                        key={item.value}
                        value={item.value}
                      >
                        {item.label}
                      </SysthemeFacetedFilterItem>
                    )}
                  </SysthemeFacetedFilterList>
                </SysthemeFacetedFilterContent>
              </SysthemeFacetedFilter>
            </SysthemeFiltersList>
          </SysthemeFiltersContent>
        </SysthemeFilters>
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
        <SysthemeFilters<HubFilters>
          defaultOpen
          modal={{ drawer: "trap-focus" }}
          drawerProps={{ disablePointerDismissal: true }}
          defaultValue={EMPTY_FILTERS}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <SysthemeFiltersTrigger />
          <SysthemeFiltersContent>
            <SysthemeFiltersHeader>
              <SysthemeFiltersTitle>Filters</SysthemeFiltersTitle>
            </SysthemeFiltersHeader>
            <SysthemeFiltersList>
              <SysthemeFacetedFilter
                name="status"
                title="Status"
                items={STATUS_ITEMS}
              >
                <SysthemeFacetedFilterTrigger />
                <SysthemeFacetedFilterContent>
                  <SysthemeFacetedFilterList>
                    {(item) => (
                      <SysthemeFacetedFilterItem
                        key={item.value}
                        value={item.value}
                      >
                        {item.label}
                      </SysthemeFacetedFilterItem>
                    )}
                  </SysthemeFacetedFilterList>
                </SysthemeFacetedFilterContent>
              </SysthemeFacetedFilter>
            </SysthemeFiltersList>
          </SysthemeFiltersContent>
        </SysthemeFilters>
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
        <SysthemeFilters<HubFilters>
          defaultOpen
          defaultValue={EMPTY_FILTERS}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <SysthemeFiltersTrigger />
          <SysthemeFiltersContent>
            <SysthemeFiltersHeader>
              <SysthemeFiltersTitle>Filters</SysthemeFiltersTitle>
            </SysthemeFiltersHeader>
            <SysthemeFiltersList>
              <SysthemeFacetedFilter
                name="status"
                title="Status"
                items={STATUS_ITEMS}
              >
                <SysthemeFacetedFilterTrigger />
                <SysthemeFacetedFilterContent>
                  <SysthemeFacetedFilterList>
                    {(item) => (
                      <SysthemeFacetedFilterItem
                        key={item.value}
                        value={item.value}
                      >
                        {item.label}
                      </SysthemeFacetedFilterItem>
                    )}
                  </SysthemeFacetedFilterList>
                </SysthemeFacetedFilterContent>
              </SysthemeFacetedFilter>
              <SysthemeFacetedFilter
                name="priority"
                title={<span>Custom Priority Heading</span>}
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
                      >
                        {item.label}
                      </SysthemeFacetedFilterItem>
                    )}
                  </SysthemeFacetedFilterList>
                </SysthemeFacetedFilterContent>
              </SysthemeFacetedFilter>
            </SysthemeFiltersList>
          </SysthemeFiltersContent>
        </SysthemeFilters>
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
        <SysthemeFilters<HubFilters>
          defaultValue={EMPTY_FILTERS}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <SysthemeFiltersTrigger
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
          </SysthemeFiltersTrigger>
          <SysthemeFiltersContent>
            <SysthemeFiltersHeader>
              <SysthemeFiltersTitle>Filters</SysthemeFiltersTitle>
            </SysthemeFiltersHeader>
            <SysthemeFiltersList>
              <SysthemeFacetedFilter
                name="status"
                title="Status"
                items={STATUS_ITEMS}
              >
                <SysthemeFacetedFilterTrigger />
                <SysthemeFacetedFilterContent>
                  <SysthemeFacetedFilterList>
                    {(item) => (
                      <SysthemeFacetedFilterItem
                        key={item.value}
                        value={item.value}
                      >
                        {item.label}
                      </SysthemeFacetedFilterItem>
                    )}
                  </SysthemeFacetedFilterList>
                </SysthemeFacetedFilterContent>
              </SysthemeFacetedFilter>
            </SysthemeFiltersList>
          </SysthemeFiltersContent>
        </SysthemeFilters>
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
        <SysthemeFilters<HubFilters>
          defaultValue={EMPTY_FILTERS}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <SysthemeFiltersTrigger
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
          </SysthemeFiltersTrigger>
          <SysthemeFiltersContent>
            <SysthemeFiltersHeader>
              <SysthemeFiltersTitle>Filters</SysthemeFiltersTitle>
            </SysthemeFiltersHeader>
          </SysthemeFiltersContent>
        </SysthemeFilters>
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
              <SysthemeFilters<HubFilters>
                defaultOpen
                defaultValue={{ status: ["backlog"], priority: null }}
                emptyValue={EMPTY_FILTERS}
                onActiveFacetChange={onActiveFacetChange}
                responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
                sheetSurface={sheetFiltersSurface}
              >
                <SysthemeFiltersTrigger />
                <SysthemeFiltersContent>
                  <SysthemeFiltersHeader>
                    <SysthemeFiltersTitle>Filters</SysthemeFiltersTitle>
                  </SysthemeFiltersHeader>
                  <SysthemeFiltersList>
                    {showStatus ? (
                      <SysthemeFacetedFilter
                        name="status"
                        title="Status"
                        items={STATUS_ITEMS}
                      >
                        <SysthemeFacetedFilterTrigger />
                        <SysthemeFacetedFilterContent>
                          <SysthemeFacetedFilterList>
                            {(item) => (
                              <SysthemeFacetedFilterItem
                                key={item.value}
                                value={item.value}
                              >
                                {item.label}
                              </SysthemeFacetedFilterItem>
                            )}
                          </SysthemeFacetedFilterList>
                        </SysthemeFacetedFilterContent>
                      </SysthemeFacetedFilter>
                    ) : null}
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
                            >
                              {item.label}
                            </SysthemeFacetedFilterItem>
                          )}
                        </SysthemeFacetedFilterList>
                      </SysthemeFacetedFilterContent>
                    </SysthemeFacetedFilter>
                  </SysthemeFiltersList>
                </SysthemeFiltersContent>
              </SysthemeFilters>
            </main>
          </StrictMode>
        )
      }

      const view = await render(<DynamicFacetHub />)
      await nextFrames(3)

      // Hub facet trigger row uses stock Button (ghost) & stock Badge (no rounded-sm/font-normal).
      const statusRow = document.querySelector<HTMLButtonElement>(
        '[data-slot="systheme-filters-facet-trigger"][data-facet="status"]',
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
        '[data-slot="systheme-filters-facet-trigger"][data-facet="priority"]',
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

  it("syncs SysthemeFiltersTitle function-form render custom ID to dialog aria-labelledby and recovers to default without sticky loop (#239)", async () => {
    for (const { width, surface } of [
      { width: 390, surface: "drawer" },
      { width: 700, surface: "sheet" },
    ] as const) {
      await page.viewport(width, 844)

      function TitleSyncHarness() {
        const [mode, setMode] = useState<
          "element" | "fn-custom" | "fn-plain" | "default"
        >("element")

        return (
          <main className="p-4">
            <button
              type="button"
              data-testid={`rf-title-fn-custom-${surface}`}
              onClick={() => setMode("fn-custom")}
            >
              Fn custom
            </button>
            <button
              type="button"
              data-testid={`rf-title-fn-plain-${surface}`}
              onClick={() => setMode("fn-plain")}
            >
              Fn plain
            </button>
            <button
              type="button"
              data-testid={`rf-title-default-${surface}`}
              onClick={() => setMode("default")}
            >
              Default
            </button>
            <SysthemeFilters<HubFilters>
              defaultOpen
              defaultValue={EMPTY_FILTERS}
              responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
              sheetSurface={sheetFiltersSurface}
            >
              <SysthemeFiltersTrigger />
              <SysthemeFiltersContent>
                <SysthemeFiltersHeader>
                  <SysthemeFiltersTitle
                    render={
                      mode === "element" ? (
                        <h2 id={`rf-elem-id-${surface}`} />
                      ) : mode === "fn-custom" ? (
                        (props) => (
                          <h2 {...props} id={`rf-fn-custom-id-${surface}`} />
                        )
                      ) : mode === "fn-plain" ? (
                        (props) => <h2 {...props} />
                      ) : undefined
                    }
                  >
                    Filter Controls
                  </SysthemeFiltersTitle>
                </SysthemeFiltersHeader>
                <SysthemeFiltersList>
                  <SysthemeFacetedFilter
                    name="status"
                    title="Status"
                    items={STATUS_ITEMS}
                  >
                    <SysthemeFacetedFilterTrigger />
                    <SysthemeFacetedFilterContent>
                      <SysthemeFacetedFilterList>
                        {(item) => (
                          <SysthemeFacetedFilterItem
                            key={item.value}
                            value={item.value}
                          >
                            {item.label}
                          </SysthemeFacetedFilterItem>
                        )}
                      </SysthemeFacetedFilterList>
                    </SysthemeFacetedFilterContent>
                  </SysthemeFacetedFilter>
                </SysthemeFiltersList>
              </SysthemeFiltersContent>
            </SysthemeFilters>
          </main>
        )
      }

      const view = await render(<TitleSyncHarness />)
      const dialogEl = document.querySelector<HTMLElement>(
        "[data-filters-content]",
      )!
      expect(dialogEl).not.toBeNull()

      await expect
        .poll(() => dialogEl.getAttribute("aria-labelledby"))
        .toBe(`rf-elem-id-${surface}`)
      expect(dialogEl.hasAttribute("aria-label")).toBe(false)

      // Switch to function-form render supplying custom ID
      ;(
        page
          .getByTestId(`rf-title-fn-custom-${surface}`)
          .element() as HTMLButtonElement
      ).click()
      await expect
        .poll(() => dialogEl.getAttribute("aria-labelledby"))
        .toBe(`rf-fn-custom-id-${surface}`)
      expect(
        document.getElementById(`rf-fn-custom-id-${surface}`),
      ).not.toBeNull()

      // Switch to function-form render WITHOUT custom ID -> zero sticky ID loop!
      ;(
        page
          .getByTestId(`rf-title-fn-plain-${surface}`)
          .element() as HTMLButtonElement
      ).click()
      await expect
        .poll(() => dialogEl.getAttribute("aria-labelledby"))
        .not.toBe(`rf-fn-custom-id-${surface}`)
      const plainId = dialogEl.getAttribute("aria-labelledby")
      expect(plainId).toBeTruthy()
      expect(document.getElementById(plainId!)).not.toBeNull()

      // Switch back to function-form custom ID, then default render -> recovers cleanly!
      ;(
        page
          .getByTestId(`rf-title-fn-custom-${surface}`)
          .element() as HTMLButtonElement
      ).click()
      await expect
        .poll(() => dialogEl.getAttribute("aria-labelledby"))
        .toBe(`rf-fn-custom-id-${surface}`)
      ;(
        page
          .getByTestId(`rf-title-default-${surface}`)
          .element() as HTMLButtonElement
      ).click()
      await expect
        .poll(() => dialogEl.getAttribute("aria-labelledby"))
        .not.toBe(`rf-fn-custom-id-${surface}`)
      const defaultId = dialogEl.getAttribute("aria-labelledby")
      expect(defaultId).toBeTruthy()
      expect(document.getElementById(defaultId!)).not.toBeNull()
      expect((await runAxe(document.body)).violations).toEqual([])

      await view.unmount()
    }
  })

  it("skips slice subscription and summary on bar SysthemeFiltersItem and exposes >= 44x44px coarse hit boxes on sm/xs SysthemeFiltersTrigger (#239)", async () => {
    // 1. On "bar" surface, editing a slice inside SysthemeFiltersItem does NOT re-render the wrapper or call summary()
    await page.viewport(1280, 800)
    const summarySpy = vi.fn((val: number | null) =>
      val !== null ? `${val}+` : undefined,
    )
    let itemWrapperRenders = 0

    interface BarFilters {
      readonly minScore: number | null
    }

    const ScoreEditor = memo(function ScoreEditor() {
      const { state, actions } = useResponsiveFilterSlice<
        BarFilters,
        "minScore"
      >("minScore", { emptyValue: null })
      return (
        <div>
          <output data-testid="bar-score-output">
            {String(state.value ?? "any")}
          </output>
          <button
            type="button"
            data-testid="bar-score-bump"
            onClick={() => actions.select((state.value ?? 0) + 10)}
          >
            Bump score
          </button>
        </div>
      )
    })

    const StaticBarItem = memo(function StaticBarItem() {
      return (
        <Profiler
          id="bar-filters-item"
          onRender={() => {
            itemWrapperRenders += 1
          }}
        >
          <SysthemeFiltersItem<BarFilters, "minScore">
            name="minScore"
            title="Min Score"
            emptyValue={null}
            summary={summarySpy}
          >
            <span>Static bar item body</span>
          </SysthemeFiltersItem>
        </Profiler>
      )
    })

    const barView = await render(
      <main className="p-4">
        <SysthemeFilters<BarFilters>
          defaultValue={{ minScore: null }}
          emptyValue={{ minScore: null }}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <ScoreEditor />
          <SysthemeFiltersContent>
            <SysthemeFiltersList>
              <StaticBarItem />
            </SysthemeFiltersList>
          </SysthemeFiltersContent>
        </SysthemeFilters>
      </main>,
    )

    await expect
      .element(page.getByTestId("bar-score-output"))
      .toHaveTextContent("any")
    await nextFrames(2)
    const rendersBefore = itemWrapperRenders

    await userEvent.click(page.getByTestId("bar-score-bump"))
    await expect
      .element(page.getByTestId("bar-score-output"))
      .toHaveTextContent("10")
    await userEvent.click(page.getByTestId("bar-score-bump"))
    await expect
      .element(page.getByTestId("bar-score-output"))
      .toHaveTextContent("20")
    await nextFrames(2)

    expect(summarySpy).not.toHaveBeenCalled()
    expect(itemWrapperRenders).toBe(rendersBefore)
    await barView.unmount()

    // 2. Compact SysthemeFiltersTrigger size="sm" and "xs" expose >= 44x44px coarse hit boxes
    await page.viewport(390, 844)
    await emulateCoarseTouch()

    for (const size of ["sm", "xs"] as const) {
      const triggerView = await render(
        <main className="p-4">
          <SysthemeFilters<HubFilters>
            defaultValue={EMPTY_FILTERS}
            responsive={{ base: "drawer", lg: "bar" }}
          >
            <SysthemeFiltersTrigger
              size={size}
              data-testid={`compact-trigger-${size}`}
            >
              F
            </SysthemeFiltersTrigger>
            <SysthemeFiltersContent>
              <SysthemeFiltersHeader>
                <SysthemeFiltersTitle>Filters</SysthemeFiltersTitle>
              </SysthemeFiltersHeader>
            </SysthemeFiltersContent>
          </SysthemeFilters>
        </main>,
      )

      await nextFrames(2)
      const triggerEl = page
        .getByTestId(`compact-trigger-${size}`)
        .element() as HTMLElement
      const afterStyle = getComputedStyle(triggerEl, "::after")
      expect(afterStyle.content).not.toBe("none")
      expect(parsePx(afterStyle.height)).toBeGreaterThanOrEqual(44)
      expect(parsePx(afterStyle.width)).toBeGreaterThanOrEqual(44)
      await triggerView.unmount()
    }
  })

  it("renders a leading icon on Status aligned with Priority and Min Score in SysthemeFiltersDemo (#239)", async () => {
    await page.viewport(390, 844)
    const view = await render(
      <main className="p-4">
        <SysthemeFiltersDemo />
      </main>,
    )
    const trigger = document.querySelector<HTMLElement>(
      '[data-slot="systheme-filters-trigger"]',
    )!
    expect(trigger).not.toBeNull()
    await userEvent.click(trigger)
    await expect
      .poll(() =>
        document.querySelector(
          '[data-slot="systheme-filters-facet-trigger"][data-facet="status"]',
        ),
      )
      .not.toBeNull()

    const statusRow = document.querySelector<HTMLElement>(
      '[data-slot="systheme-filters-facet-trigger"][data-facet="status"]',
    )!
    const priorityRow = document.querySelector<HTMLElement>(
      '[data-slot="systheme-filters-facet-trigger"][data-facet="priority"]',
    )!
    const minScoreRow = document.querySelector<HTMLElement>(
      '[data-slot="systheme-filters-facet-trigger"][data-facet="minScore"]',
    )!

    // Every hub row has a leading icon SVG + trailing chevron SVG (2 SVGs) and aligned label starts!
    expect(statusRow.querySelectorAll("svg").length).toBe(2)
    expect(priorityRow.querySelectorAll("svg").length).toBe(2)
    expect(minScoreRow.querySelectorAll("svg").length).toBe(2)

    const statusTitleLeft = statusRow
      .querySelector("span.truncate")!
      .getBoundingClientRect().left
    const priorityTitleLeft = priorityRow
      .querySelector("span.truncate")!
      .getBoundingClientRect().left
    const minScoreTitleLeft = minScoreRow
      .querySelector("span.truncate")!
      .getBoundingClientRect().left

    expect(Math.abs(statusTitleLeft - priorityTitleLeft)).toBeLessThanOrEqual(1)
    expect(Math.abs(statusTitleLeft - minScoreTitleLeft)).toBeLessThanOrEqual(1)
    expect((await runAxe(document.body)).violations).toEqual([])
    await view.unmount()
  })

  it("isolates nested SysthemeFilters constraints and handles symbol filter keys cleanly", async () => {
    await page.viewport(1200, 800)
    const SYM_A = Symbol("status")
    const SYM_B = Symbol("status")
    type SymbolFilters = {
      [key: string]: unknown
      [SYM_A]?: string[] | null
      [SYM_B]?: string[] | null
    }

    // 1. Nested <SysthemeFilters> isolation + symbol-key derivedEmptyCache invalidation on actions.clearAll()
    function NestedOuterProbe() {
      const { state, actions } = useResponsiveFilters<SymbolFilters>()
      return (
        <div>
          <span data-testid="nested-outer-can-clear">
            {String(state.canClear)}
          </span>
          <span data-testid="nested-outer-has-sym-a">
            {String(Object.hasOwn(state.committedValue, SYM_A))}
          </span>
          <span data-testid="nested-outer-sym-b">
            {JSON.stringify(state.committedValue[SYM_B] ?? null)}
          </span>
          <button
            type="button"
            data-testid="nested-outer-clear-all"
            onClick={() => actions.clearAll()}
          >
            Clear all
          </button>
        </div>
      )
    }

    function NestedAndDerivedEmptyHarness() {
      const [phase, setPhase] = useState<"a" | "b">("a")
      const [filters, setFilters] = useState<SymbolFilters>(() => ({
        [SYM_A]: ["todo"],
      }))

      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="switch-sym-b"
            onClick={() => {
              setPhase("b")
              setFilters({ [SYM_B]: ["done"] })
            }}
          >
            Switch symbol key
          </button>
          <SysthemeFilters<SymbolFilters>
            value={filters}
            onValueChange={setFilters}
            responsive={{ base: "bar" }}
          >
            <NestedOuterProbe />
            {/* Nested SysthemeFilters hub with a required facet must NOT bleed into outer hub */}
            <SysthemeFilters<HubFilters>
              defaultValue={{ status: ["todo"], priority: null }}
              responsive={{ base: "bar" }}
            >
              <SysthemeFacetedFilter
                name="nestedOnly"
                title="Nested Only"
                items={STATUS_ITEMS}
                minSelection={1}
              >
                <SysthemeFacetedFilterTrigger />
              </SysthemeFacetedFilter>
            </SysthemeFilters>
            <span data-testid="phase-marker">{phase}</span>
          </SysthemeFilters>
        </main>
      )
    }

    const nestedView = await render(<NestedAndDerivedEmptyHarness />)
    await nextFrames(2)

    // Outer hub has no required facet of its own, so nested required facet must NOT block outer canClear
    await expect
      .element(page.getByTestId("nested-outer-can-clear"))
      .toHaveTextContent("true")

    // Switch controlled value from SYM_A to distinct SYM_B (same description "status")
    await page.getByTestId("switch-sym-b").click()
    await expect
      .element(page.getByTestId("phase-marker"))
      .toHaveTextContent("b")

    // actions.clearAll() applies derivedEmptyCache.value -> must clear SYM_B to [] (and drop stale SYM_A)
    await page.getByTestId("nested-outer-clear-all").click()
    await expect
      .element(page.getByTestId("nested-outer-sym-b"))
      .toHaveTextContent("[]")
    await expect
      .element(page.getByTestId("nested-outer-has-sym-a"))
      .toHaveTextContent("false")
    await nestedView.unmount()

    // 2. Symbol-keyed clearFilter/resetFilter must NOT collide with a string-keyed "Symbol(status)" required constraint
    function CollisionProbe() {
      const { state, actions } = useResponsiveFilters<SymbolFilters>()
      return (
        <div>
          <span data-testid="collision-sym-a">
            {JSON.stringify(state.committedValue[SYM_A] ?? null)}
          </span>
          <span data-testid="collision-sym-b">
            {JSON.stringify(state.committedValue[SYM_B] ?? null)}
          </span>
          <span data-testid="collision-str-sym">
            {JSON.stringify(state.committedValue[String(SYM_A)] ?? null)}
          </span>
          <button
            type="button"
            data-testid="clear-sym-a"
            onClick={() => actions.clearFilter(SYM_A)}
          >
            Clear SYM_A
          </button>
          <button
            type="button"
            data-testid="reset-sym-b"
            onClick={() => actions.resetFilter(SYM_B)}
          >
            Reset SYM_B
          </button>
          <button
            type="button"
            data-testid="clear-str-sym"
            onClick={() => actions.clearFilter(String(SYM_A))}
          >
            Clear String(SYM_A)
          </button>
          <button
            type="button"
            data-testid="reset-str-sym"
            onClick={() => actions.resetFilter(String(SYM_A))}
          >
            Reset String(SYM_A)
          </button>
        </div>
      )
    }

    function CollisionHarness() {
      const [filters, setFilters] = useState<SymbolFilters>(() => ({
        [SYM_A]: ["todo"],
        [SYM_B]: ["done"],
        [String(SYM_A)]: ["backlog"],
      }))

      return (
        <main className="p-4">
          <SysthemeFilters<SymbolFilters>
            value={filters}
            resetValue={{
              [SYM_A]: [],
              [SYM_B]: [],
              [String(SYM_A)]: [],
            }}
            onValueChange={setFilters}
            responsive={{ base: "bar" }}
          >
            <CollisionProbe />
            <SysthemeFacetedFilter
              name={String(SYM_A)}
              title="String Collision"
              items={STATUS_ITEMS}
              minSelection={1}
            >
              <SysthemeFacetedFilterTrigger />
              <SysthemeFacetedFilterContent>
                <SysthemeFacetedFilterList>
                  {(item) => (
                    <SysthemeFacetedFilterItem
                      key={item.value}
                      value={item.value}
                    >
                      {item.label}
                    </SysthemeFacetedFilterItem>
                  )}
                </SysthemeFacetedFilterList>
              </SysthemeFacetedFilterContent>
            </SysthemeFacetedFilter>
          </SysthemeFilters>
        </main>
      )
    }

    const collisionView = await render(<CollisionHarness />)
    await nextFrames(2)

    await page.getByTestId("clear-sym-a").click()
    await expect
      .element(page.getByTestId("collision-sym-a"))
      .toHaveTextContent("[]")

    await page.getByTestId("reset-sym-b").click()
    await expect
      .element(page.getByTestId("collision-sym-b"))
      .toHaveTextContent("[]")

    // String-keyed "Symbol(status)" required facet IS still blocked from clearing/resetting to empty.
    await page.getByTestId("clear-str-sym").click()
    await page.getByTestId("reset-str-sym").click()
    await nextFrames(2)
    await expect
      .element(page.getByTestId("collision-str-sym"))
      .toHaveTextContent('["backlog"]')

    await collisionView.unmount()
  })
})
