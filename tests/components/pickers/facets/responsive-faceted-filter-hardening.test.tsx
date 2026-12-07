import { memo, Profiler, useRef, useState } from "react"
import { Field } from "@base-ui/react/field"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterSelectAll,
} from "@/components/ui/faceted-filter"
import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterApply,
  ResponsiveFacetedFilterCancel,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterDescription,
  ResponsiveFacetedFilterFooter,
  ResponsiveFacetedFilterHeader,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterSelectAll,
  ResponsiveFacetedFilterTitle,
  ResponsiveFacetedFilterTrigger,
  createFacetItems,
  useFacetedFilter,
  type ResponsiveFacetedFilterActions,
} from "@/components/ui/responsive-faceted-filter"
import {
  ResponsiveFilters,
  ResponsiveFiltersContent,
  ResponsiveFiltersHeader,
  ResponsiveFiltersList,
  ResponsiveFiltersTitle,
  ResponsiveFiltersTrigger,
} from "@/components/ui/responsive-filters"
import { runAxe } from "../../../setup/axe"
import { nextFrames, resetEmulation } from "../../../setup/browser-helpers"

afterEach(async () => {
  document.documentElement.dir = "ltr"
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
})

const STATUS_ITEMS = createFacetItems([
  { value: "backlog", label: "Backlog" },
  { value: "todo", label: "Todo" },
  { value: "in-progress", label: "In Progress" },
  { value: "done", label: "Done" },
])

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
])

describe("ResponsiveFacetedFilter hardening (#210)", () => {
  it("routes hub close and single closeOnSelect to closeFacet", async () => {
    for (const { width, surface } of [
      { width: 390, surface: "drawer" },
      { width: 700, surface: "sheet" },
    ] as const) {
      await page.viewport(width, 844)

      function FacetCloseButton() {
        const { actions } = useFacetedFilter()
        return (
          <button
            type="button"
            data-testid={`programmatic-close-${surface}`}
            onClick={() => actions.close()}
          >
            Done with facet
          </button>
        )
      }

      const view = await render(
        <main className="p-4">
          <ResponsiveFilters
            responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
            commitMode="immediate"
            defaultValue={{
              status: [] as string[],
              priority: null as string | null,
            }}
          >
            <ResponsiveFiltersTrigger data-testid={`hub-trigger-${surface}`} />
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
                    <FacetCloseButton />
                  </ResponsiveFacetedFilterContent>
                </ResponsiveFacetedFilter>
                <ResponsiveFacetedFilter
                  name="priority"
                  title="Priority"
                  selectionMode="single"
                  closeOnSelect={true}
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

      // Open hub
      await userEvent.click(page.getByTestId(`hub-trigger-${surface}`))
      await expect
        .element(page.getByRole("heading", { name: "Filters" }))
        .toBeVisible()

      // Drill into Status -> click programmatic actions.close() -> returns to hub root (hub stays open!)
      await userEvent.click(page.getByRole("button", { name: /Status/i }))
      await expect
        .element(page.getByTestId(`programmatic-close-${surface}`))
        .toBeVisible()
      await userEvent.click(page.getByTestId(`programmatic-close-${surface}`))
      await expect
        .poll(() =>
          document.querySelector(
            `[data-testid="programmatic-close-${surface}"]`,
          ),
        )
        .toBeNull()
      // Hub itself MUST remain open!
      await expect
        .element(page.getByRole("heading", { name: "Filters" }))
        .toBeVisible()

      // Drill into single-select Priority (closeOnSelect=true, immediate) -> selecting High closes facet back to hub root!
      await userEvent.click(page.getByRole("button", { name: /Priority/i }))
      await expect
        .element(page.getByRole("option", { name: "High" }))
        .toBeVisible()
      await userEvent.click(page.getByRole("option", { name: "High" }))
      await expect
        .poll(() => document.querySelector('[role="option"]'))
        .toBeNull()
      // Hub itself MUST remain open and show "High" summary!
      await expect
        .element(page.getByRole("heading", { name: "Filters" }))
        .toBeVisible()
      await expect
        .poll(
          () =>
            page.getByRole("button", { name: /Priority/i }).element()
              .textContent,
        )
        .toContain("High")

      await view.unmount()
    }
  })

  it("preserves draft on ignored controlled close and discards externally", async () => {
    await page.viewport(390, 844)
    const onCancel = vi.fn()
    const onValueChange = vi.fn()
    const onOpenChange = vi.fn()

    function ControlledHarness() {
      const [open, setOpen] = useState(true)
      const actionsRef = useRef<ResponsiveFacetedFilterActions | null>(null)
      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="rff-imp-close"
            onClick={() => actionsRef.current?.close()}
          >
            Imperative close
          </button>
          <button
            type="button"
            data-testid="rff-ext-close"
            onClick={() => setOpen(false)}
          >
            Ext close
          </button>
          <button
            type="button"
            data-testid="rff-ext-open"
            onClick={() => setOpen(true)}
          >
            Ext open
          </button>
          <ResponsiveFacetedFilter
            title="Status"
            items={STATUS_ITEMS}
            open={open}
            actionsRef={actionsRef}
            onOpenChange={(nextOpen, details) => {
              onOpenChange(nextOpen, details)
              // Ignore close requests while open={true}
            }}
            dismissPolicy="commit"
            defaultValue={["backlog"]}
            onValueChange={onValueChange}
            onCancel={onCancel}
            responsive={{ base: "drawer", lg: "popover" }}
          >
            <ResponsiveFacetedFilterTrigger />
            <ResponsiveFacetedFilterContent>
              <ResponsiveFacetedFilterHeader>
                <ResponsiveFacetedFilterTitle>
                  Status
                </ResponsiveFacetedFilterTitle>
              </ResponsiveFacetedFilterHeader>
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
              <ResponsiveFacetedFilterFooter>
                <ResponsiveFacetedFilterCancel />
                <ResponsiveFacetedFilterApply />
              </ResponsiveFacetedFilterFooter>
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
        </main>
      )
    }

    const view = await render(<ControlledHarness />)
    const input = page.getByPlaceholder("Filter status...")
    await expect.element(input).toBeVisible()

    // Type search and stage "Todo"
    await userEvent.fill(input, "to")
    await userEvent.click(page.getByRole("option", { name: "Todo" }))
    expect(
      page
        .getByRole("option", { name: "Todo" })
        .element()
        .getAttribute("aria-selected"),
    ).toBe("true")

    // Ignored controlled close attempts (imperative close + Escape on non-input element)
    // -> Staged Draft AND search stay intact, zero onCancel / onValueChange
    ;(page.getByTestId("rff-imp-close").element() as HTMLButtonElement).click()
    await nextFrames(4)
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
    expect(onCancel).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()
    expect((input.element() as HTMLInputElement).value).toBe("to")
    expect(
      page
        .getByRole("option", { name: "Todo" })
        .element()
        .getAttribute("aria-selected"),
    ).toBe("true")

    // External open: true -> false -> discards draft & resets search once silently
    ;(page.getByTestId("rff-ext-close").element() as HTMLButtonElement).click()
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()
    expect(onCancel).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()

    // Reopen -> search empty and only committed "Backlog" selected
    ;(page.getByTestId("rff-ext-open").element() as HTMLButtonElement).click()
    await expect
      .element(page.getByPlaceholder("Filter status..."))
      .toBeVisible()
    expect(
      (page.getByPlaceholder("Filter status...").element() as HTMLInputElement)
        .value,
    ).toBe("")
    expect(
      page
        .getByRole("option", { name: "Todo" })
        .element()
        .getAttribute("aria-selected"),
    ).toBe("false")

    await view.unmount()
  })

  it("clears long-title close overlap in LTR and RTL across surfaces", async () => {
    for (const dir of ["ltr", "rtl"] as const) {
      document.documentElement.dir = dir

      // 1. Default Sheet (close visible) + opt-in Drawer ({ drawer: true })
      for (const entry of [
        { width: 700, surface: "sheet" as const, showCloseButton: undefined },
        {
          width: 390,
          surface: "drawer" as const,
          showCloseButton: { drawer: true } as const,
        },
      ]) {
        await page.viewport(entry.width, 844)
        const view = await render(
          <main className="p-4">
            <ResponsiveFacetedFilter
              title="Status"
              items={STATUS_ITEMS}
              defaultOpen
              responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
            >
              <ResponsiveFacetedFilterTrigger />
              <ResponsiveFacetedFilterContent
                showCloseButton={entry.showCloseButton}
              >
                <ResponsiveFacetedFilterHeader data-testid="rff-hdr">
                  <ResponsiveFacetedFilterTitle data-testid="rff-ttl">
                    Very long responsive faceted filter heading that must never
                    collide with the close icon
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
              </ResponsiveFacetedFilterContent>
            </ResponsiveFacetedFilter>
          </main>,
        )

        const headerEl = page.getByTestId("rff-hdr").element() as HTMLElement
        const titleEl = page.getByTestId("rff-ttl").element() as HTMLElement
        const closeBtn = document.querySelector<HTMLButtonElement>(
          '[data-slot="sheet-close"], [data-slot="drawer-close"]',
        )!
        expect(closeBtn).not.toBeNull()
        await nextFrames(4)

        const headerStyle = getComputedStyle(headerEl)
        expect(
          dir === "ltr"
            ? Number.parseFloat(headerStyle.paddingRight)
            : Number.parseFloat(headerStyle.paddingLeft),
        ).toBeGreaterThanOrEqual(48)

        const titleRect = titleEl.getBoundingClientRect()
        const closeRect = closeBtn.getBoundingClientRect()
        if (dir === "ltr") {
          expect(titleRect.right).toBeLessThanOrEqual(closeRect.left + 1)
        } else {
          expect(titleRect.left).toBeGreaterThanOrEqual(closeRect.right - 1)
        }

        await view.unmount()
      }

      // 2. showCloseButton={false} reclaims full width & consumer pe-4 override wins
      await page.viewport(700, 844)
      const overrideView = await render(
        <main className="p-4">
          <ResponsiveFacetedFilter
            title="Status"
            items={STATUS_ITEMS}
            defaultOpen
            responsive={{ base: "sheet" }}
          >
            <ResponsiveFacetedFilterTrigger />
            <ResponsiveFacetedFilterContent showCloseButton={false}>
              <ResponsiveFacetedFilterHeader data-testid="rff-hdr-no-close">
                <ResponsiveFacetedFilterTitle>
                  Full width title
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
            </ResponsiveFacetedFilterContent>
          </ResponsiveFacetedFilter>
        </main>,
      )
      const noCloseHdr = page
        .getByTestId("rff-hdr-no-close")
        .element() as HTMLElement
      const noCloseStyle = getComputedStyle(noCloseHdr)
      expect(
        dir === "ltr"
          ? Number.parseFloat(noCloseStyle.paddingRight)
          : Number.parseFloat(noCloseStyle.paddingLeft),
      ).toBeLessThan(24)
      await overrideView.unmount()
    }
  })

  it("syncs Title render IDs and keeps static chrome quiet on updates", async () => {
    // 1. Custom render Title ID sync across all 3 Surfaces
    for (const { width, surface } of [
      { width: 1280, surface: "popover" },
      { width: 700, surface: "sheet" },
      { width: 390, surface: "drawer" },
    ] as const) {
      await page.viewport(width, 844)

      function TitleHarness() {
        const [mode, setMode] = useState<"element" | "fn" | "default">(
          "element",
        )
        return (
          <main className="p-4">
            <button
              type="button"
              data-testid={`title-fn-${surface}`}
              onClick={() => setMode("fn")}
            >
              Fn
            </button>
            <button
              type="button"
              data-testid={`title-def-${surface}`}
              onClick={() => setMode("default")}
            >
              Def
            </button>
            <ResponsiveFacetedFilter
              title="Status"
              items={STATUS_ITEMS}
              defaultOpen
              responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
            >
              <ResponsiveFacetedFilterTrigger />
              <ResponsiveFacetedFilterContent>
                <ResponsiveFacetedFilterHeader>
                  <ResponsiveFacetedFilterTitle
                    render={
                      mode === "element" ? (
                        <h2 id={`elem-rff-title-${surface}`} />
                      ) : mode === "fn" ? (
                        (props) => (
                          <h2 {...props} id={`fn-rff-title-${surface}`} />
                        )
                      ) : undefined
                    }
                  >
                    Filter status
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
              </ResponsiveFacetedFilterContent>
            </ResponsiveFacetedFilter>
          </main>
        )
      }

      const view = await render(<TitleHarness />)
      const contentEl = document.querySelector<HTMLElement>(
        '[data-faceted-filter-part="content"]',
      )!
      expect(contentEl).not.toBeNull()
      await expect
        .poll(() => contentEl.getAttribute("aria-labelledby"))
        .toBe(`elem-rff-title-${surface}`)

      ;(
        page.getByTestId(`title-fn-${surface}`).element() as HTMLButtonElement
      ).click()
      await expect
        .poll(() => contentEl.getAttribute("aria-labelledby"))
        .toBe(`fn-rff-title-${surface}`)

      ;(
        page.getByTestId(`title-def-${surface}`).element() as HTMLButtonElement
      ).click()
      await expect
        .poll(() => contentEl.getAttribute("aria-labelledby"))
        .not.toBe(`fn-rff-title-${surface}`)
      const defaultId = contentEl.getAttribute("aria-labelledby")
      expect(defaultId).toBeTruthy()
      expect(document.getElementById(defaultId!)).not.toBeNull()

      const axe =
        surface === "popover"
          ? await runAxe(document.body, {
              rules: { region: { enabled: false } },
            })
          : await runAxe(document.body)
      expect(axe.violations).toEqual([])
      await view.unmount()
    }

    // 2. Zero Header/Title/Description/custom-Footer re-renders during typing, clicking, and announcements
    await page.viewport(390, 844)
    let headerRenders = 0
    let titleRenders = 0
    let descRenders = 0
    let footerRenders = 0

    const StaticHeader = memo(function StaticHeader() {
      return (
        <Profiler
          id="rff-hdr"
          onRender={() => {
            headerRenders += 1
          }}
        >
          <ResponsiveFacetedFilterHeader>
            <Profiler
              id="rff-ttl"
              onRender={() => {
                titleRenders += 1
              }}
            >
              <ResponsiveFacetedFilterTitle>
                Status
              </ResponsiveFacetedFilterTitle>
            </Profiler>
            <Profiler
              id="rff-desc"
              onRender={() => {
                descRenders += 1
              }}
            >
              <ResponsiveFacetedFilterDescription>
                Pick statuses
              </ResponsiveFacetedFilterDescription>
            </Profiler>
          </ResponsiveFacetedFilterHeader>
        </Profiler>
      )
    })

    const StaticCustomFooter = memo(function StaticCustomFooter() {
      return (
        <Profiler
          id="rff-ftr"
          onRender={() => {
            footerRenders += 1
          }}
        >
          <ResponsiveFacetedFilterFooter visibility="always">
            <span>Custom footer</span>
          </ResponsiveFacetedFilterFooter>
        </Profiler>
      )
    })

    const perfView = await render(
      <main className="p-4">
        <ResponsiveFacetedFilter
          title="Status"
          items={STATUS_ITEMS}
          maxSelection={1}
          defaultOpen
          responsive={{ base: "drawer", lg: "popover" }}
        >
          <ResponsiveFacetedFilterTrigger />
          <ResponsiveFacetedFilterContent>
            <StaticHeader />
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
            <StaticCustomFooter />
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </main>,
    )

    const inputEl = page.getByPlaceholder("Search...")
    await expect.element(inputEl).toBeVisible()
    await nextFrames(2)

    const hdrBefore = headerRenders
    const ttlBefore = titleRenders
    const descBefore = descRenders
    const ftrBefore = footerRenders

    // Type search query -> 0 chrome re-renders
    await userEvent.fill(inputEl, "o")
    await nextFrames(2)
    // Click option -> 0 chrome re-renders
    await userEvent.click(page.getByRole("option", { name: "Todo" }))
    await nextFrames(2)
    // Click locked option (triggers maxSelection live-region announcement) -> 0 chrome re-renders
    ;(
      page.getByRole("option", { name: "Done" }).element() as HTMLElement
    ).click()
    await nextFrames(2)

    expect(headerRenders).toBe(hdrBefore)
    expect(titleRenders).toBe(ttlBefore)
    expect(descRenders).toBe(descBefore)
    expect(footerRenders).toBe(ftrBefore)

    await perfView.unmount()
  })

  it("normalizes standalone onCancel drafts for multiple and single modes", async () => {
    await page.viewport(390, 844)
    const multiCancel = vi.fn<(draft: string[]) => void>()
    const singleCancel = vi.fn<(draft: string | null) => void>()

    const multiView = await render(
      <main className="p-4">
        <ResponsiveFacetedFilter
          title="Status"
          items={STATUS_ITEMS}
          defaultValue={["backlog"]}
          defaultOpen
          onCancel={multiCancel}
          responsive={{ base: "drawer", lg: "popover" }}
        >
          <ResponsiveFacetedFilterTrigger />
          <ResponsiveFacetedFilterContent>
            <ResponsiveFacetedFilterHeader>
              <ResponsiveFacetedFilterTitle>
                Status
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
            <ResponsiveFacetedFilterFooter>
              <ResponsiveFacetedFilterCancel />
              <ResponsiveFacetedFilterApply />
            </ResponsiveFacetedFilterFooter>
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </main>,
    )

    // Deselect "Backlog" so Staged Draft becomes empty (frozen internal sentinel) while dirty, then Cancel
    await userEvent.click(page.getByRole("option", { name: "Backlog" }))
    await userEvent.click(page.getByRole("button", { name: "Cancel" }))
    await expect.poll(() => multiCancel.mock.calls.length).toBe(1)
    const emptyDraft = multiCancel.mock.calls[0]?.[0]
    expect(emptyDraft).toEqual([])
    expect(Object.isFrozen(emptyDraft)).toBe(false)
    await multiView.unmount()

    const singleView = await render(
      <main className="p-4">
        <ResponsiveFacetedFilter
          title="Priority"
          selectionMode="single"
          items={PRIORITY_ITEMS}
          defaultOpen
          onCancel={singleCancel}
          responsive={{ base: "drawer", lg: "popover" }}
        >
          <ResponsiveFacetedFilterTrigger />
          <ResponsiveFacetedFilterContent>
            <ResponsiveFacetedFilterHeader>
              <ResponsiveFacetedFilterTitle>
                Priority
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
            <ResponsiveFacetedFilterFooter>
              <ResponsiveFacetedFilterCancel />
              <ResponsiveFacetedFilterApply />
            </ResponsiveFacetedFilterFooter>
          </ResponsiveFacetedFilterContent>
        </ResponsiveFacetedFilter>
      </main>,
    )

    await userEvent.click(page.getByRole("option", { name: "High" }))
    await userEvent.click(page.getByRole("button", { name: "Cancel" }))
    await expect.poll(() => singleCancel.mock.calls.length).toBe(1)
    expect(singleCancel.mock.calls[0]?.[0]).toBe("high")
    await singleView.unmount()
  })

  it("never leaks uncommitted Staged Drafts into <form><Field.Root name> FormData", async () => {
    await page.viewport(390, 844)

    const drawerView = await render(
      <main className="p-4">
        <form data-testid="staged-drawer-form">
          <Field.Root name="status">
            <ResponsiveFacetedFilter
              title="Status"
              items={STATUS_ITEMS}
              defaultValue={[]}
              defaultOpen
              responsive={{ base: "drawer", lg: "popover" }}
            >
              <ResponsiveFacetedFilterTrigger />
              <ResponsiveFacetedFilterContent>
                <ResponsiveFacetedFilterHeader>
                  <ResponsiveFacetedFilterTitle>
                    Status
                  </ResponsiveFacetedFilterTitle>
                </ResponsiveFacetedFilterHeader>
                <ResponsiveFacetedFilterInput placeholder="Filter status..." />
                <ResponsiveFacetedFilterSelectAll />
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
          </Field.Root>
        </form>
      </main>,
    )

    // Stage uncommitted draft items without clicking Apply
    await userEvent.click(page.getByRole("option", { name: "Todo" }))
    await userEvent.click(page.getByRole("option", { name: "Done" }))
    await nextFrames(2)

    const drawerForm = drawerView.container.querySelector<HTMLFormElement>(
      '[data-testid="staged-drawer-form"]',
    )!
    expect(Array.from(new FormData(drawerForm).entries())).toEqual([])
    expect(drawerForm.checkValidity()).toBe(true)
    await drawerView.unmount()

    const inlineView = await render(
      <main className="p-4">
        <form data-testid="inline-transient-form">
          <Field.Root name="status">
            <FacetedFilterInline
              title="Exact Two"
              items={STATUS_ITEMS}
              defaultValue={["backlog", "todo"]}
              minSelection={2}
              maxSelection={2}
            >
              <FacetedFilterInput placeholder="Filter exact..." />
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
        </form>
      </main>,
    )

    // Deselect one item so exact-count inline filter holds an uncommitted transient draft
    await userEvent.click(page.getByRole("option", { name: "Todo" }))
    await nextFrames(2)

    const inlineForm = inlineView.container.querySelector<HTMLFormElement>(
      '[data-testid="inline-transient-form"]',
    )!
    expect(Array.from(new FormData(inlineForm).entries())).toEqual([])
    expect(inlineForm.checkValidity()).toBe(true)
    await inlineView.unmount()
  })
})
