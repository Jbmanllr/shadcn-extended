import { useEffect, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import { Drawer } from "@/components/ui/drawer"
import {
  SysthemeActionBar,
  SysthemeActionBarAction,
  SysthemeActionBarClear,
  SysthemeActionBarContent,
  SysthemeActionBarCount,
  SysthemeActionBarGroup,
  SysthemeActionBarOverflow,
  SysthemeActionBarOverflowContent,
  SysthemeActionBarOverflowItem,
  SysthemeActionBarOverflowTrigger,
  SysthemeActionBarSelection,
} from "@/components/ui/systheme-action-bar"
import {
  ActionSheetGroup,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetList,
} from "@/components/ui/action-sheet-items"
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { useDrilldownController } from "@/components/ui/responsive-drilldown"
import { sheetFiltersSurface } from "@/components/ui/sheet-filters-surface"
import {
  ActionSheetClose,
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetHeader,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetSurfaceContent,
  ActionSheetTitle,
  ResponsiveMenuProvider,
} from "../../setup/action-sheet-test-wrappers"
import {
  SysthemeDropdownMenu,
  SysthemeDropdownMenuCheckboxItem,
  SysthemeDropdownMenuContent,
  SysthemeDropdownMenuItem,
  SysthemeDropdownMenuRadioGroup,
  SysthemeDropdownMenuRadioItem,
  SysthemeDropdownMenuTrigger,
} from "@/components/ui/systheme-dropdown-menu"
import {
  SysthemeCombobox,
  SysthemeComboboxChip,
  SysthemeComboboxChips,
  SysthemeComboboxValue,
  createComboboxItems,
} from "@/components/ui/systheme-combobox"
import {
  SysthemeFacetedFilter,
  SysthemeFacetedFilterContent,
  SysthemeFacetedFilterItem,
  SysthemeFacetedFilterList,
  createFacetItems,
} from "@/components/ui/systheme-faceted-filter"
import {
  SysthemeFilters,
  SysthemeFiltersContent,
  SysthemeFiltersHeader,
  SysthemeFiltersList,
  SysthemeFiltersTitle,
  SysthemeFiltersTrigger,
} from "@/components/ui/systheme-filters"
import {
  SysthemeInspector,
  SysthemeInspectorBody,
  SysthemeInspectorContent,
  SysthemeInspectorHeader,
  SysthemeInspectorTitle,
} from "@/components/ui/systheme-inspector"
import { Sheet } from "@/components/ui/sheet"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

function midpointY(rect: DOMRect): number {
  return rect.top + rect.height / 2
}

async function waitForSettledTransform(element: HTMLElement): Promise<void> {
  await expect
    .poll(() => {
      const style = getComputedStyle(element)
      return (
        parseFloat(style.opacity) === 1 &&
        (style.transform === "none" ||
          style.transform === "matrix(1, 0, 0, 1, 0, 0)")
      )
    })
    .toBe(true)
}

describe("ActionSheet chrome", () => {
  it("hides root Sheet header/footer on drill-down, aligns SubHeader with SheetClose, and clears SheetClose", async () => {
    await page.viewport(680, 844)
    const counts = { hm: 0, hu: 0, fm: 0, fu: 0 }

    function MountProbe({ slot }: { readonly slot: "h" | "f" }) {
      useEffect(() => {
        counts[`${slot}m`] += 1
        return () => {
          counts[`${slot}u`] += 1
        }
      }, [slot])
      return null
    }

    function SheetDrilldownChromeFixture({
      showCloseButton = true,
      tick = 0,
    }: {
      readonly showCloseButton?: boolean
      readonly tick?: number
    }) {
      const [open, setOpen] = useState(true)
      const drilldown = useDrilldownController()

      return (
        <main data-tick={tick}>
          <ResponsiveMenuProvider
            surface="sheet"
            edge="right"
            open={open}
            closeAll={() => {
              drilldown.reset()
              setOpen(false)
            }}
            drilldownController={drilldown}
          >
            <Sheet
              open={open}
              onOpenChange={(nextOpen, details) => {
                drilldown.handleSheetOpenChange(nextOpen, details, setOpen)
              }}
            >
              <ActionSheetSurfaceContent showCloseButton={showCloseButton}>
                <ActionSheetHeader data-testid="root-header">
                  <MountProbe slot="h" />
                  <ActionSheetTitle data-testid="root-title">
                    Workspace Document Actions With A Very Long Heading That
                    Must Clear Close
                  </ActionSheetTitle>
                  <ActionSheetDescription>
                    Edit, share, or export this workspace document.
                  </ActionSheetDescription>
                </ActionSheetHeader>
                <ActionSheetItem closeOnClick={false}>Rename</ActionSheetItem>
                <ActionSheetSub id="share" title="Share">
                  <ActionSheetSubTrigger>Share</ActionSheetSubTrigger>
                  <ActionSheetSubContent>
                    <ActionSheetItem closeOnClick={false}>
                      Copy link
                    </ActionSheetItem>
                  </ActionSheetSubContent>
                </ActionSheetSub>
                <ActionSheetFooter data-testid="root-footer">
                  <MountProbe slot="f" />
                  <ActionSheetClose render={<Button variant="outline" />}>
                    Cancel
                  </ActionSheetClose>
                </ActionSheetFooter>
              </ActionSheetSurfaceContent>
            </Sheet>
          </ResponsiveMenuProvider>
        </main>
      )
    }

    const view = await render(<SheetDrilldownChromeFixture tick={0} />)
    try {
      await expect.element(page.getByTestId("root-header")).toBeVisible()
      await expect.element(page.getByTestId("root-footer")).toBeVisible()

      // Rerender must not remount portaled header or footer children
      await view.rerender(<SheetDrilldownChromeFixture tick={1} />)
      await nextFrames(2)
      expect([counts.hm, counts.hu, counts.fm, counts.fu]).toEqual([1, 0, 1, 0])

      // Root SheetHeader clears top-right SheetClose by >= 8px
      const closeBtn = page.getByRole("button", { name: "Close" }).element()
      const rootHeader = page.getByTestId("root-header").element()
      const rootTitle = page.getByTestId("root-title").element()
      expect(closeBtn.getAttribute("data-slot")).toBe("sheet-close")
      expect(rootHeader.hasAttribute("data-has-close")).toBe(true)
      const closeRect = closeBtn.getBoundingClientRect()
      const titleRect = rootTitle.getBoundingClientRect()
      expect(titleRect.right).toBeLessThanOrEqual(closeRect.left - 8)

      // Drill into Share submenu
      await page.getByRole("menuitem", { name: "Share" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Copy link" }))
        .toBeVisible()

      // Root header & footer are hidden during drill-down (and never unmounted)
      const rootFooter = page.getByTestId("root-footer").element()
      expect(getComputedStyle(rootHeader).display).not.toBe("none")
      expect(rootHeader.closest("[hidden]")).not.toBeNull()
      expect(rootFooter.closest("[hidden]")).not.toBeNull()
      expect(rootHeader.getBoundingClientRect().height).toBe(0)
      expect(rootFooter.getBoundingClientRect().height).toBe(0)
      expect([counts.hm, counts.hu, counts.fm, counts.fu]).toEqual([1, 0, 1, 0])

      // ActionSheetSubHeader sits at top (y = sheet top) and aligns vertically with SheetClose (<= 2px)
      const sheetContent = document.querySelector<HTMLElement>(
        '[data-slot="sheet-content"]',
      )!
      const subPanel = document.querySelector<HTMLElement>(
        '[data-slot="action-sheet-sub-content"][data-active]',
      )!
      await waitForSettledTransform(subPanel)
      const subHeader = subPanel.querySelector<HTMLElement>(
        '[data-drilldown-part="sub-header"]',
      )!
      const subBack = subHeader.querySelector<HTMLElement>(
        '[data-drilldown-part="sub-back"]',
      )!
      const subTitle = subHeader.querySelector<HTMLElement>(
        '[data-drilldown-part="sub-title"]',
      )!

      const sheetRect = sheetContent.getBoundingClientRect()
      const subHeaderRect = subHeader.getBoundingClientRect()
      const subBackRect = subBack.getBoundingClientRect()
      const subTitleRect = subTitle.getBoundingClientRect()
      const activeCloseRect = closeBtn.getBoundingClientRect()

      expect(Math.abs(subHeaderRect.top - sheetRect.top)).toBeLessThanOrEqual(1)
      expect(
        Math.abs(midpointY(subHeaderRect) - midpointY(activeCloseRect)),
      ).toBeLessThanOrEqual(2)
      expect(
        Math.abs(midpointY(subBackRect) - midpointY(activeCloseRect)),
      ).toBeLessThanOrEqual(2)
      expect(
        Math.abs(midpointY(subTitleRect) - midpointY(activeCloseRect)),
      ).toBeLessThanOrEqual(2)
      expect(subTitleRect.right).toBeLessThanOrEqual(activeCloseRect.left - 8)

      expect((await runAxe(document.body)).violations).toEqual([])

      // Escape pops 1 level back to root, revealing root header & footer without remounting
      await userEvent.keyboard("{Escape}")
      await expect
        .element(page.getByRole("menuitem", { name: "Rename" }))
        .toBeVisible()
      expect(rootHeader.getBoundingClientRect().height).toBeGreaterThan(0)
      expect(rootFooter.getBoundingClientRect().height).toBeGreaterThan(0)
      expect([counts.hm, counts.hu, counts.fm, counts.fu]).toEqual([1, 0, 1, 0])

      // When showCloseButton={false}, root header omits close clearance
      await view.rerender(
        <SheetDrilldownChromeFixture showCloseButton={false} tick={2} />,
      )
      await nextFrames(2)
      expect(rootHeader.hasAttribute("data-has-close")).toBe(false)
      expect(parseFloat(getComputedStyle(rootHeader).paddingRight)).toBe(16)
    } finally {
      await view.unmount()
    }
  })

  it("warns once for standalone visible Title/Description and stays silent for sr-only or Header-wrapped", async () => {
    await page.viewport(390, 844)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Wrapped inside ActionSheetHeader -> zero warnings
    const wrappedView = await render(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSurfaceContent>
            <ActionSheetHeader>
              <ActionSheetTitle>Wrapped Title</ActionSheetTitle>
              <ActionSheetDescription>
                Wrapped Description
              </ActionSheetDescription>
            </ActionSheetHeader>
            <ActionSheetItem>Item</ActionSheetItem>
          </ActionSheetSurfaceContent>
        </Drawer>
      </ResponsiveMenuProvider>,
    )
    await nextFrames(2)
    expect(warnSpy).not.toHaveBeenCalled()
    await wrappedView.unmount()

    // 2. Standalone sr-only Title & Description -> zero warnings
    const srOnlyView = await render(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSurfaceContent>
            <ActionSheetTitle className="sr-only">
              Hidden Title
            </ActionSheetTitle>
            <ActionSheetDescription className="sr-only">
              Hidden Description
            </ActionSheetDescription>
            <ActionSheetItem>Item</ActionSheetItem>
          </ActionSheetSurfaceContent>
        </Drawer>
      </ResponsiveMenuProvider>,
    )
    await nextFrames(2)
    expect(warnSpy).not.toHaveBeenCalled()
    await srOnlyView.unmount()

    // 3. Standalone visible Title & Description -> warns once each (deduped across mounts)
    const standaloneFirst = await render(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSurfaceContent>
            <ActionSheetTitle>Bare Title</ActionSheetTitle>
            <ActionSheetDescription>Bare Description</ActionSheetDescription>
            <ActionSheetItem>Item</ActionSheetItem>
          </ActionSheetSurfaceContent>
        </Drawer>
      </ResponsiveMenuProvider>,
    )
    await nextFrames(2)

    const titleWarnings = warnSpy.mock.calls.filter(([msg]) =>
      String(msg).includes("ActionSheetTitle"),
    )
    const descWarnings = warnSpy.mock.calls.filter(([msg]) =>
      String(msg).includes("ActionSheetDescription"),
    )
    expect(titleWarnings).toHaveLength(1)
    expect(descWarnings).toHaveLength(1)
    expect(String(titleWarnings[0]?.[0])).toContain("ActionSheetHeader")
    expect(String(descWarnings[0]?.[0])).toContain("ActionSheetHeader")
    await standaloneFirst.unmount()

    // Second mount must NOT re-emit due to warnDevOnce deduplication
    const standaloneSecond = await render(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSurfaceContent>
            <ActionSheetTitle>Second Bare Title</ActionSheetTitle>
            <ActionSheetDescription>
              Second Bare Description
            </ActionSheetDescription>
            <ActionSheetItem>Item</ActionSheetItem>
          </ActionSheetSurfaceContent>
        </Drawer>
      </ResponsiveMenuProvider>,
    )
    await nextFrames(2)
    expect(
      warnSpy.mock.calls.filter(([msg]) =>
        String(msg).includes("ActionSheetTitle"),
      ),
    ).toHaveLength(1)
    expect(
      warnSpy.mock.calls.filter(([msg]) =>
        String(msg).includes("ActionSheetDescription"),
      ),
    ).toHaveLength(1)
    await standaloneSecond.unmount()
  })

  it("gives footerless Drawer ActionSheet lists pb-4 spacing without altering Footer Drawers", async () => {
    await page.viewport(390, 844)

    // 1. Footerless root Drawer + nested Drawer submenu
    const footerlessView = await render(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSurfaceContent>
            <ActionSheetItem closeOnClick={false}>First Action</ActionSheetItem>
            <ActionSheetSub id="nested" title="More">
              <ActionSheetSubTrigger>More</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem closeOnClick={false}>
                  Nested Action
                </ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetSurfaceContent>
        </Drawer>
      </ResponsiveMenuProvider>,
    )
    try {
      const rootList = document.querySelector<HTMLElement>(
        '[data-slot="action-sheet-list"]',
      )!
      expect(parseFloat(getComputedStyle(rootList).paddingBottom)).toBe(16)

      await page.getByRole("menuitem", { name: "More" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Nested Action" }))
        .toBeVisible()
      const lists = document.querySelectorAll<HTMLElement>(
        '[data-slot="action-sheet-list"]',
      )
      const nestedList = lists[lists.length - 1]!
      expect(parseFloat(getComputedStyle(nestedList).paddingBottom)).toBe(16)
    } finally {
      await footerlessView.unmount()
    }

    // 2. Drawer with ActionSheetFooter keeps 8px (p-2) on the list so DrawerFooter owns 16px bottom spacing
    const withFooterView = await render(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSurfaceContent>
            <ActionSheetItem closeOnClick={false}>First Action</ActionSheetItem>
            <ActionSheetFooter>
              <ActionSheetClose render={<Button variant="outline" />}>
                Cancel
              </ActionSheetClose>
            </ActionSheetFooter>
          </ActionSheetSurfaceContent>
        </Drawer>
      </ResponsiveMenuProvider>,
    )
    try {
      const rootList = document.querySelector<HTMLElement>(
        '[data-slot="action-sheet-list"]',
      )!
      expect(parseFloat(getComputedStyle(rootList).paddingBottom)).toBe(8)
    } finally {
      await withFooterView.unmount()
    }
  })

  it("normalizes mobile ::after hit targets to >= 44x44px across all 6 cross-cutting controls without sibling bleed", async () => {
    const assertExpandedTarget = (
      element: Element,
      options?: { readonly expectNoHorizontalBleed?: boolean },
    ) => {
      const style = getComputedStyle(element, "::after")
      const width = parseFloat(style.width)
      const height = parseFloat(style.height)
      expect(style.display).not.toBe("none")
      expect(width).toBeGreaterThanOrEqual(44)
      expect(height).toBeGreaterThanOrEqual(44)
      if (options?.expectNoHorizontalBleed) {
        expect(width).toBeLessThanOrEqual(element.getBoundingClientRect().width)
      }
    }

    // 1. SysthemeActionBar Clear, Action, and OverflowTrigger (Drawer surface + fine bar off)
    await page.viewport(1280, 800)
    const actionBarView = await render(
      <SysthemeActionBar open responsive={{ base: "drawer", md: "bar" }}>
        <SysthemeActionBarContent>
          <SysthemeActionBarSelection>
            <SysthemeActionBarCount>2 selected</SysthemeActionBarCount>
            <SysthemeActionBarClear />
          </SysthemeActionBarSelection>
          <SysthemeActionBarGroup>
            <SysthemeActionBarAction>Archive</SysthemeActionBarAction>
            <SysthemeActionBarAction>Duplicate</SysthemeActionBarAction>
          </SysthemeActionBarGroup>
          <SysthemeActionBarOverflow>
            <SysthemeActionBarOverflowTrigger />
            <SysthemeActionBarOverflowContent>
              <SysthemeActionBarOverflowItem>
                Export
              </SysthemeActionBarOverflowItem>
            </SysthemeActionBarOverflowContent>
          </SysthemeActionBarOverflow>
        </SysthemeActionBarContent>
      </SysthemeActionBar>,
    )
    try {
      // Fine desktop bar keeps ::after inactive
      const desktopClear = page
        .getByRole("button", { name: "Clear selection" })
        .element()
      const desktopAfter = getComputedStyle(desktopClear, "::after")
      expect(
        desktopAfter.content === "none" || desktopAfter.display === "none",
      ).toBe(true)

      // Coarse desktop bar activates >= 44x44 targets without wide-button horizontal bleed
      await emulateCoarseTouch(1280, 800)
      await nextFrames(2)
      assertExpandedTarget(desktopClear)
      assertExpandedTarget(
        page.getByRole("button", { name: "Archive" }).element(),
        { expectNoHorizontalBleed: true },
      )
      assertExpandedTarget(
        page.getByRole("button", { name: "More actions" }).element(),
      )

      // Mobile Drawer surface activates >= 44x44 targets even without coarse media emulation
      await resetEmulation()
      await page.viewport(390, 844)
      await nextFrames(2)
      assertExpandedTarget(
        page.getByRole("button", { name: "Clear selection" }).element(),
      )
      assertExpandedTarget(
        page.getByRole("button", { name: "Archive" }).element(),
        { expectNoHorizontalBleed: true },
      )
      assertExpandedTarget(
        page.getByRole("button", { name: "More actions" }).element(),
      )
    } finally {
      await actionBarView.unmount()
      await resetEmulation()
    }

    // 2. SysthemeInspector Panel (coarse) and Drawer (showCloseButton) close buttons
    await emulateCoarseTouch(1280, 800)
    const inspectorView = await render(
      <SysthemeInspector open responsive={{ base: "drawer", md: "panel" }}>
        <SysthemeInspectorContent showCloseButton>
          <SysthemeInspectorHeader>
            <SysthemeInspectorTitle>Inspector</SysthemeInspectorTitle>
          </SysthemeInspectorHeader>
          <SysthemeInspectorBody>Body</SysthemeInspectorBody>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )
    try {
      await nextFrames(2)
      assertExpandedTarget(
        page.getByRole("button", { name: "Close" }).element(),
      )

      await resetEmulation()
      await page.viewport(390, 844)
      await nextFrames(2)
      assertExpandedTarget(
        page.getByRole("button", { name: "Close" }).element(),
      )
    } finally {
      await inspectorView.unmount()
      await resetEmulation()
    }

    // 3. ActionSheetSubHeader Back button (Sheet) & SysthemeFilters facet header Clear/Done buttons (Sheet)
    await page.viewport(680, 844)
    const facetOptions = createFacetItems([
      { value: "todo", label: "Todo" },
      { value: "done", label: "Done" },
    ])
    const filtersView = await render(
      <SysthemeFilters
        sheetSurface={sheetFiltersSurface}
        responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
        defaultValue={{ status: ["todo"] }}
      >
        <SysthemeFiltersTrigger>Filters</SysthemeFiltersTrigger>
        <SysthemeFiltersContent>
          <SysthemeFiltersHeader>
            <SysthemeFiltersTitle>Filters</SysthemeFiltersTitle>
          </SysthemeFiltersHeader>
          <SysthemeFiltersList>
            <SysthemeFacetedFilter
              name="status"
              title="Status"
              items={facetOptions}
            >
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
      </SysthemeFilters>,
    )
    try {
      await page.getByRole("button", { name: /Filters/ }).click()
      await page.getByRole("button", { name: /Status/ }).click()
      const backBtn = page.getByRole("button", { name: "Back" }).element()
      const clearBtn = document.querySelector<HTMLElement>(
        '[data-filters-part="facet-clear"]',
      )!
      const doneBtn = document.querySelector<HTMLElement>(
        '[data-filters-part="facet-done"]',
      )!
      assertExpandedTarget(backBtn, { expectNoHorizontalBleed: true })
      assertExpandedTarget(clearBtn, { expectNoHorizontalBleed: true })
      assertExpandedTarget(doneBtn, { expectNoHorizontalBleed: true })
    } finally {
      await filtersView.unmount()
    }

    // 4. SysthemeCombobox ChipRemove button on adapted Drawer surface & coarse desktop
    await page.viewport(390, 844)
    const comboboxItems = createComboboxItems(
      [
        { value: "vite", label: "Vite" },
        { value: "next", label: "Next.js" },
      ],
      {
        getValue: (item) => item.value,
        getLabel: (item) => item.label,
      },
    )
    const comboboxView = await render(
      <SysthemeCombobox
        multiple
        items={comboboxItems}
        defaultValue={["vite"]}
        responsive={{ base: "drawer", lg: "combobox" }}
      >
        <SysthemeComboboxChips>
          <SysthemeComboboxValue>
            {(values: readonly string[]) =>
              values.map((val) => (
                <SysthemeComboboxChip key={val}>
                  {val === "vite" ? "Vite" : "Next.js"}
                </SysthemeComboboxChip>
              ))
            }
          </SysthemeComboboxValue>
        </SysthemeComboboxChips>
      </SysthemeCombobox>,
    )
    try {
      const chipRemove = page
        .getByRole("button", { name: "Remove Vite" })
        .element()
      assertExpandedTarget(chipRemove)
    } finally {
      await comboboxView.unmount()
    }
  })

  it("retains pt-12 SheetClose clearance when ActionSheetTitle or ActionSheetDescription is standalone sr-only (zero bounding-box overlap)", async () => {
    await page.viewport(720, 800)
    const view = await render(
      <Sheet open>
        <ResponsiveMenuProvider surface="sheet" edge="right" open>
          <ActionSheetSurfaceContent surface="sheet" edge="right" open>
            <ActionSheetTitle className="sr-only">
              Hidden Sheet Actions
            </ActionSheetTitle>
            <ActionSheetDescription className="sr-only">
              Screen reader description
            </ActionSheetDescription>
            <ActionSheetItem>First action row</ActionSheetItem>
            <ActionSheetItem>Second action row</ActionSheetItem>
          </ActionSheetSurfaceContent>
        </ResponsiveMenuProvider>
      </Sheet>,
    )

    try {
      const sheetClose = document.querySelector<HTMLElement>(
        '[data-slot="sheet-close"]',
      )!
      const firstItem = page
        .getByRole("menuitem", { name: "First action row" })
        .element()
      const closeRect = sheetClose.getBoundingClientRect()
      const itemRect = firstItem.getBoundingClientRect()

      // First row must sit cleanly below the top-right SheetClose button (no vertical overlap).
      expect(itemRect.top).toBeGreaterThanOrEqual(closeRect.bottom - 1)
      expect((await runAxe(document.body)).violations).toEqual([])
    } finally {
      await view.unmount()
    }
  })

  it("microtask-batches ActionSheetList roving tabindex DOM sweeps across bulk item mount and unmount", async () => {
    let sweepCount = 0
    const origQuerySelectorAll = Element.prototype.querySelectorAll
    vi.spyOn(Element.prototype, "querySelectorAll").mockImplementation(
      function (this: Element, selector: string) {
        if (
          this.getAttribute("data-slot") === "action-sheet-list" &&
          selector.includes('role="menuitem"')
        ) {
          sweepCount += 1
        }
        return origQuerySelectorAll.call(this, selector)
      },
    )

    function BulkListHarness({ count }: { readonly count: number }) {
      return (
        <ActionSheetList aria-label="Bulk actions">
          {Array.from({ length: count }, (_, idx) => (
            <ActionSheetItem key={idx}>Row {idx + 1}</ActionSheetItem>
          ))}
        </ActionSheetList>
      )
    }

    const view = await render(<BulkListHarness count={20} />)
    try {
      await Promise.resolve()
      await nextFrames(1)
      // Bulk-mounting 20 items must coalesce to O(1) DOM sweep, never 20 sweeps.
      expect(sweepCount).toBeLessThanOrEqual(2)

      const sweepsAfterMount = sweepCount
      // Bulk-updating 20 -> 35 items (15 new items) must coalesce into 1 microtask sweep.
      await view.rerender(<BulkListHarness count={35} />)
      await Promise.resolve()
      await nextFrames(1)
      expect(sweepCount - sweepsAfterMount).toBeLessThanOrEqual(1)

      const sweepsBeforeShrink = sweepCount
      await view.rerender(<BulkListHarness count={5} />)
      await Promise.resolve()
      await nextFrames(1)
      expect(sweepCount - sweepsBeforeShrink).toBeLessThanOrEqual(1)

      // Roving tabindex still tracks the first enabled item cleanly
      const firstItem = page.getByRole("menuitem", { name: "Row 1" })
      await expect.element(firstItem).toHaveAttribute("tabindex", "0")
    } finally {
      await view.unmount()
    }
  })

  it("defaults native <button> custom renders to type='button' on adapted ActionSheetItem/CheckboxItem/RadioItem while preserving explicit type='submit'", async () => {
    for (const surface of ["drawer", "sheet"] as const) {
      await page.viewport(surface === "drawer" ? 390 : 720, 844)
      let submitCount = 0

      const view = await render(
        <main className="p-6">
          <form
            id="demo-action-sheet-form"
            onSubmit={(event) => {
              event.preventDefault()
              submitCount += 1
            }}
          />
          <SysthemeDropdownMenu
            sheetSurface={actionSheetSheetSurface}
            responsive={{ base: surface }}
            defaultOpen
          >
            <SysthemeDropdownMenuTrigger>
              Open adapted menu
            </SysthemeDropdownMenuTrigger>
            <SysthemeDropdownMenuContent aria-label="Form menu">
              <SysthemeDropdownMenuItem
                nativeButton
                closeOnClick={false}
                render={<button form="demo-action-sheet-form" />}
              >
                Safe item button
              </SysthemeDropdownMenuItem>
              <SysthemeDropdownMenuCheckboxItem
                nativeButton
                closeOnClick={false}
                render={<button form="demo-action-sheet-form" />}
              >
                Safe checkbox button
              </SysthemeDropdownMenuCheckboxItem>
              <SysthemeDropdownMenuRadioGroup defaultValue="a">
                <SysthemeDropdownMenuRadioItem
                  value="b"
                  nativeButton
                  closeOnClick={false}
                  render={<button form="demo-action-sheet-form" />}
                >
                  Safe radio button
                </SysthemeDropdownMenuRadioItem>
              </SysthemeDropdownMenuRadioGroup>
              <SysthemeDropdownMenuItem
                nativeButton
                closeOnClick={false}
                render={<button form="demo-action-sheet-form" type="submit" />}
              >
                Explicit submit button
              </SysthemeDropdownMenuItem>
            </SysthemeDropdownMenuContent>
          </SysthemeDropdownMenu>
        </main>,
      )

      try {
        await page.getByRole("menuitem", { name: "Safe item button" }).click()
        await page
          .getByRole("menuitemcheckbox", { name: "Safe checkbox button" })
          .click()
        await page
          .getByRole("menuitemradio", { name: "Safe radio button" })
          .click()
        expect(submitCount).toBe(0)

        await page
          .getByRole("menuitem", { name: "Explicit submit button" })
          .click()
        expect(submitCount).toBe(1)
      } finally {
        await view.unmount()
      }
    }
  })

  it("syncs custom-render DOM ids on ActionSheetTitle and ActionSheetLabel and isolates ARIA editable roles from roving menu keys", async () => {
    await page.viewport(720, 800)
    const view = await render(
      <Sheet open>
        <ResponsiveMenuProvider surface="sheet" edge="right" open>
          <ActionSheetSurfaceContent surface="sheet" edge="right" open>
            <ActionSheetHeader>
              <ActionSheetTitle
                render={(props) => <h4 {...props} id="custom-as-title-id" />}
              >
                Custom Sheet Title
              </ActionSheetTitle>
            </ActionSheetHeader>
            <ActionSheetGroup>
              <ActionSheetLabel
                render={(props) => <div {...props} id="custom-as-label-id" />}
              >
                Custom Group
              </ActionSheetLabel>
              <ActionSheetItem>Alpha</ActionSheetItem>
              <ActionSheetItem>Beta</ActionSheetItem>
            </ActionSheetGroup>
            <div role="textbox" tabIndex={0} aria-label="Inline ARIA textbox">
              <span data-testid="aria-textbox-child">Editable span</span>
            </div>
          </ActionSheetSurfaceContent>
        </ResponsiveMenuProvider>
      </Sheet>,
    )

    try {
      const menu = page.getByRole("menu").element()
      const group = page.getByRole("group").element()
      await expect
        .poll(() => menu.getAttribute("aria-labelledby"))
        .toBe("custom-as-title-id")
      await expect
        .poll(() => group.getAttribute("aria-labelledby"))
        .toBe("custom-as-label-id")

      // ArrowDown inside an ARIA role="textbox" descendant must NOT hijack focus onto menu items
      const ariaTextbox = page.getByRole("textbox", {
        name: "Inline ARIA textbox",
      })
      ariaTextbox.element().focus()
      await userEvent.keyboard("{ArrowDown}")
      expect(document.activeElement).toBe(ariaTextbox.element())
    } finally {
      await view.unmount()
    }
  })
})
