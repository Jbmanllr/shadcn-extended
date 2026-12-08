import { StrictMode, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import { Drawer } from "@/components/ui/drawer"
import {
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetHeader,
  ActionSheetItem,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetSurfaceContent,
  ActionSheetTitle,
  ResponsiveMenuProvider,
  useMenuAdaptedOpenChangeHandlers,
} from "@/components/ui/responsive-action-sheet"
import {
  DrilldownProvider,
  useDrilldownController,
  useOptionalDrilldownHost,
  useOptionalDrilldownStore,
} from "@/components/ui/responsive-drilldown"
import {
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuHeader,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuSub,
  ResponsiveDropdownMenuSubContent,
  ResponsiveDropdownMenuSubTrigger,
  ResponsiveDropdownMenuTitle,
  ResponsiveDropdownMenuTrigger,
} from "@/components/ui/responsive-dropdown-menu"
import {
  useOverlayShowCloseButton,
  useOverlaySlotActions,
  useOverlaySlotElements,
  type ResponsiveOverlayPrimitiveActions,
} from "@/components/ui/responsive-overlay"
import { Sheet } from "@/components/ui/sheet"
import { runAxe } from "../../setup/axe"
import {
  expectFocusRingUnclipped,
  nextFrames,
  parsePx,
  pressTab,
  resetEmulation,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("ActionSheet hardening (browser)", () => {
  it("forwards showCloseButton and closeIcon on Drawer, applies Header and headerless List clearance, and omits default Drawer close button", async () => {
    await page.viewport(390, 844)

    // 1. Default Drawer omits close button and headerless list has pt-2 (8px) + pb-4 (16px)
    const defaultView = await render(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSurfaceContent>
            <ActionSheetItem closeOnClick={false}>Default Item</ActionSheetItem>
          </ActionSheetSurfaceContent>
        </Drawer>
      </ResponsiveMenuProvider>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Default Item" }))
        .toBeVisible()
      expect(page.getByRole("button", { name: "Close" }).query()).toBeNull()
      const list = document.querySelector<HTMLElement>(
        '[data-slot="action-sheet-list"]',
      )!
      expect(parsePx(getComputedStyle(list).paddingTop)).toBe(8)
      expect(parsePx(getComputedStyle(list).paddingBottom)).toBe(16)
    } finally {
      await defaultView.unmount()
    }

    // 2. Headerless Drawer with showCloseButton={{ drawer: true }} + custom closeIcon applies pt-12 (48px) clearance
    const headerlessCloseView = await render(
      <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
        <Drawer open>
          <ActionSheetSurfaceContent
            showCloseButton={{ drawer: true, sheet: false }}
            closeIcon={<span data-testid="drawer-custom-x">X</span>}
          >
            <ActionSheetItem closeOnClick={false}>Cleared Item</ActionSheetItem>
          </ActionSheetSurfaceContent>
        </Drawer>
      </ResponsiveMenuProvider>,
    )
    try {
      const closeBtn = page.getByRole("button", { name: "Close" }).element()
      expect(closeBtn.getAttribute("data-slot")).toBe("drawer-close")
      const customIcon = page.getByTestId("drawer-custom-x").element()
      expect(customIcon.closest('[aria-hidden="true"]')).not.toBeNull()
      const list = document.querySelector<HTMLElement>(
        '[data-slot="action-sheet-list"]',
      )!
      expect(parsePx(getComputedStyle(list).paddingTop)).toBe(48)
      const closeRect = closeBtn.getBoundingClientRect()
      const itemRect = page
        .getByRole("menuitem", { name: "Cleared Item" })
        .element()
        .getBoundingClientRect()
      expect(itemRect.top).toBeGreaterThanOrEqual(closeRect.bottom)
      expect((await runAxe(document.body)).violations).toEqual([])
    } finally {
      await headerlessCloseView.unmount()
    }

    // 3. Drawer with ActionSheetHeader and showCloseButton={true} clears close button on bottom & left edges
    for (const edge of ["bottom", "left"] as const) {
      const headerView = await render(
        <ResponsiveMenuProvider surface="drawer" edge={edge} open>
          <Drawer open swipeDirection={edge === "left" ? "left" : "down"}>
            <ActionSheetSurfaceContent showCloseButton>
              <ActionSheetHeader data-testid={`drawer-hdr-${edge}`}>
                <ActionSheetTitle>
                  Drawer Heading That Clears Close
                </ActionSheetTitle>
              </ActionSheetHeader>
              <ActionSheetItem closeOnClick={false}>Action</ActionSheetItem>
            </ActionSheetSurfaceContent>
          </Drawer>
        </ResponsiveMenuProvider>,
      )
      try {
        const hdr = page.getByTestId(`drawer-hdr-${edge}`).element()
        const list = document.querySelector<HTMLElement>(
          '[data-slot="action-sheet-list"]',
        )!
        expect(hdr.hasAttribute("data-has-close")).toBe(true)
        const expectedPe = edge === "left" ? 56 : 48
        expect(parsePx(getComputedStyle(hdr).paddingRight)).toBe(expectedPe)
        // With a visible header, list does NOT get extra pt-12
        expect(parsePx(getComputedStyle(list).paddingTop)).toBe(8)
        expect((await runAxe(document.body)).violations).toEqual([])
      } finally {
        await headerView.unmount()
      }
    }
  })

  it("closes an open uncontrolled ActionSheetSub immediately when disabled flips true on Sheet and clears open state on Drawer so re-enabling stays closed", async () => {
    // 1. Sheet surface
    await page.viewport(768, 844)
    function SheetDisabledSubFixture({
      subDisabled,
    }: {
      readonly subDisabled: boolean
    }) {
      const drilldown = useDrilldownController()
      return (
        <ResponsiveMenuProvider
          surface="sheet"
          edge="right"
          open
          drilldownController={drilldown}
        >
          <Sheet open>
            <ActionSheetSurfaceContent>
              <ActionSheetItem closeOnClick={false}>
                Root Action
              </ActionSheetItem>
              <ActionSheetSub id="share" title="Share" disabled={subDisabled}>
                <ActionSheetSubTrigger>Share</ActionSheetSubTrigger>
                <ActionSheetSubContent>
                  <ActionSheetItem closeOnClick={false}>
                    Copy Link
                  </ActionSheetItem>
                </ActionSheetSubContent>
              </ActionSheetSub>
            </ActionSheetSurfaceContent>
          </Sheet>
        </ResponsiveMenuProvider>
      )
    }

    const sheetView = await render(
      <SheetDisabledSubFixture subDisabled={false} />,
    )
    try {
      await page.getByRole("menuitem", { name: "Share" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Copy Link" }))
        .toBeVisible()

      // Disabling open uncontrolled submenu removes it from DrilldownStore & reveals root list
      await sheetView.rerender(<SheetDisabledSubFixture subDisabled={true} />)
      await expect
        .element(page.getByRole("menuitem", { name: "Root Action" }))
        .toBeVisible()
      expect(
        page.getByRole("menuitem", { name: "Copy Link" }).query(),
      ).toBeNull()

      // Re-enabling keeps submenu closed at root
      await sheetView.rerender(<SheetDisabledSubFixture subDisabled={false} />)
      await nextFrames(2)
      await expect
        .element(page.getByRole("menuitem", { name: "Root Action" }))
        .toBeVisible()
      expect(
        page.getByRole("menuitem", { name: "Copy Link" }).query(),
      ).toBeNull()
    } finally {
      await sheetView.unmount()
    }

    // 2. Drawer surface
    await page.viewport(390, 844)
    function DrawerDisabledSubFixture({
      subDisabled,
    }: {
      readonly subDisabled: boolean
    }) {
      return (
        <ResponsiveMenuProvider surface="drawer" edge="bottom" open>
          <Drawer open>
            <ActionSheetSurfaceContent>
              <ActionSheetItem closeOnClick={false}>
                Root Action
              </ActionSheetItem>
              <ActionSheetSub id="share" title="Share" disabled={subDisabled}>
                <ActionSheetSubTrigger>Share</ActionSheetSubTrigger>
                <ActionSheetSubContent>
                  <ActionSheetItem closeOnClick={false}>
                    Copy Link
                  </ActionSheetItem>
                </ActionSheetSubContent>
              </ActionSheetSub>
            </ActionSheetSurfaceContent>
          </Drawer>
        </ResponsiveMenuProvider>
      )
    }

    const drawerView = await render(
      <DrawerDisabledSubFixture subDisabled={false} />,
    )
    try {
      await page.getByRole("menuitem", { name: "Share" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Copy Link" }))
        .toBeVisible()

      // Disabling closes the open Drawer submenu
      await drawerView.rerender(<DrawerDisabledSubFixture subDisabled={true} />)
      await expect
        .poll(() => page.getByRole("menuitem", { name: "Copy Link" }).query())
        .toBeNull()

      // Re-enabling must NEVER spontaneously reopen the Drawer submenu
      await drawerView.rerender(
        <DrawerDisabledSubFixture subDisabled={false} />,
      )
      await nextFrames(3)
      expect(
        page.getByRole("menuitem", { name: "Copy Link" }).query(),
      ).toBeNull()

      // Manual click still opens normally
      await page.getByRole("menuitem", { name: "Share" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Copy Link" }))
        .toBeVisible()
    } finally {
      await drawerView.unmount()
    }
  })

  it("renders stock Button custom renders across ActionSheetItem and ActionSheetSubTrigger with zero Base UI useButton console errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    for (const surface of ["drawer", "sheet"] as const) {
      await page.viewport(surface === "drawer" ? 390 : 768, 844)
      const view = await render(
        <ResponsiveMenuProvider
          surface={surface}
          edge={surface === "drawer" ? "bottom" : "right"}
          open
        >
          {surface === "drawer" ? (
            <Drawer open>
              <ActionSheetSurfaceContent>
                <ActionSheetItem
                  closeOnClick={false}
                  render={<Button variant="outline" />}
                >
                  Stock Button Row
                </ActionSheetItem>
                <ActionSheetSub id="more" title="More">
                  <ActionSheetSubTrigger
                    render={<Button variant="ghost" />}
                    style={{ letterSpacing: "1px" }}
                  >
                    Stock Sub Trigger
                  </ActionSheetSubTrigger>
                  <ActionSheetSubContent>
                    <ActionSheetItem closeOnClick={false}>
                      Nested Row
                    </ActionSheetItem>
                  </ActionSheetSubContent>
                </ActionSheetSub>
              </ActionSheetSurfaceContent>
            </Drawer>
          ) : (
            <Sheet open>
              <ActionSheetSurfaceContent>
                <ActionSheetItem
                  closeOnClick={false}
                  render={<Button variant="outline" />}
                >
                  Stock Button Row
                </ActionSheetItem>
                <ActionSheetSub id="more" title="More">
                  <ActionSheetSubTrigger render={<Button variant="ghost" />}>
                    Stock Sub Trigger
                  </ActionSheetSubTrigger>
                  <ActionSheetSubContent>
                    <ActionSheetItem closeOnClick={false}>
                      Nested Row
                    </ActionSheetItem>
                  </ActionSheetSubContent>
                </ActionSheetSub>
              </ActionSheetSurfaceContent>
            </Sheet>
          )}
        </ResponsiveMenuProvider>,
      )
      try {
        const subTrigger = page
          .getByRole("menuitem", { name: "Stock Sub Trigger" })
          .element()
        if (surface === "drawer") {
          expect(getComputedStyle(subTrigger).letterSpacing).toBe("1px")
        }
        await page.getByRole("menuitem", { name: "Stock Sub Trigger" }).click()
        await expect
          .element(page.getByRole("menuitem", { name: "Nested Row" }))
          .toBeVisible()
        expect(errorSpy).not.toHaveBeenCalled()
      } finally {
        await view.unmount()
      }
    }
  })

  it("eliminates the 3-commit adapted mount cascade, syncs title ARIA without extra commits, preserves Pass-1 sr-only function className clearance, and renders unclipped focus rings", async () => {
    await page.viewport(768, 844)
    const configProbeRenders = vi.fn()
    const elementsProbeRenders = vi.fn()

    function SlotConfigProbe() {
      const showClose = useOverlayShowCloseButton()
      const actions = useOverlaySlotActions()
      configProbeRenders({
        showClose,
        hasRegisterLeading: actions?.registerLeading !== undefined,
        hasRegisterTrailing: actions?.registerTrailing !== undefined,
      })
      return null
    }

    function SlotElementsProbe() {
      const elements = useOverlaySlotElements()
      elementsProbeRenders(elements?.leadingSlot !== null)
      return null
    }

    function CommittedSheetFixture({
      showTitle,
    }: {
      readonly showTitle: boolean
    }) {
      return (
        <ResponsiveMenuProvider surface="sheet" edge="right" open>
          <Sheet open>
            <ActionSheetSurfaceContent defaultAriaLabel="Fallback Actions">
              <SlotConfigProbe />
              <SlotElementsProbe />
              {showTitle ? (
                <ActionSheetHeader>
                  <ActionSheetTitle id="custom-sheet-title">
                    Document Actions
                  </ActionSheetTitle>
                </ActionSheetHeader>
              ) : null}
              <ActionSheetItem closeOnClick={false}>Rename</ActionSheetItem>
              <ActionSheetItem closeOnClick={false}>Duplicate</ActionSheetItem>
              <ActionSheetFooter>
                <Button variant="outline">Done</Button>
              </ActionSheetFooter>
            </ActionSheetSurfaceContent>
          </Sheet>
        </ResponsiveMenuProvider>
      )
    }

    const view = await render(<CommittedSheetFixture showTitle={true} />)
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Rename" }))
        .toBeVisible()
      await nextFrames(2)
      // Split OverlaySlotsProvider + CSS :has() + decoupled titleStore:
      // - config/actions subscriber renders once (never re-renders when slots attach or title registers)
      // - elements subscriber renders at most twice (mount + slot attach; zero Commit-3 cascade!)
      // - registerLeading / registerTrailing are omitted (CSS :has() replaces counter state)
      expect(configProbeRenders).toHaveBeenCalledTimes(1)
      expect(configProbeRenders).toHaveBeenCalledWith({
        showClose: true,
        hasRegisterLeading: false,
        hasRegisterTrailing: false,
      })
      expect(elementsProbeRenders.mock.calls.length).toBeLessThanOrEqual(2)

      const popup = document.querySelector<HTMLElement>(
        '[data-slot="sheet-content"]',
      )!
      const list = document.querySelector<HTMLElement>(
        '[data-slot="action-sheet-list"]',
      )!
      expect(popup.getAttribute("aria-label")).toBeNull()
      expect(list.getAttribute("aria-labelledby")).toBe("custom-sheet-title")
      expect(list.getAttribute("aria-label")).toBeNull()

      // Keyboard focus ring on ActionSheetRow is painted and unclipped
      await pressTab()
      const renameRow = page.getByRole("menuitem", { name: "Rename" }).element()
      renameRow.focus()
      await userEvent.keyboard("{ArrowDown}")
      const duplicateRow = page
        .getByRole("menuitem", { name: "Duplicate" })
        .element() as HTMLElement
      expect(document.activeElement).toBe(duplicateRow)
      expect(getComputedStyle(duplicateRow).boxShadow).not.toBe("none")
      expectFocusRingUnclipped(duplicateRow, 2)
      expect((await runAxe(document.body)).violations).toEqual([])

      // Unmounting Title restores fallback aria-label on popup and list cleanly
      await view.rerender(<CommittedSheetFixture showTitle={false} />)
      await nextFrames(2)
      expect(popup.getAttribute("aria-label")).toBe("Fallback Actions")
      expect(list.getAttribute("aria-labelledby")).toBeNull()
      expect(list.getAttribute("aria-label")).toBe("Fallback Actions")
    } finally {
      await view.unmount()
    }

    // Standalone function-form sr-only Title/Description keeps Sheet pt-12 clearance with zero warnings
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const srOnlyView = await render(
      <ResponsiveMenuProvider surface="sheet" edge="right" open>
        <Sheet open>
          <ActionSheetSurfaceContent>
            {/* Testing Pass-1 function-form sr-only className evaluation */}
            {/* eslint-disable-next-line shadcn/require-static-classes */}
            <ActionSheetTitle className={() => "sr-only"}>
              Hidden Heading
            </ActionSheetTitle>
            {/* eslint-disable-next-line shadcn/require-static-classes */}
            <ActionSheetDescription className={() => "sr-only"}>
              Hidden Summary
            </ActionSheetDescription>
            <ActionSheetItem closeOnClick={false}>First Row</ActionSheetItem>
          </ActionSheetSurfaceContent>
        </Sheet>
      </ResponsiveMenuProvider>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "First Row" }))
        .toBeVisible()
      const list = document.querySelector<HTMLElement>(
        '[data-slot="action-sheet-list"]',
      )!
      expect(parsePx(getComputedStyle(list).paddingTop)).toBe(48)
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      await srOnlyView.unmount()
    }
  })

  it("supports ActionSheetSub actionsRef.close(), onOpenChangeComplete, and explicit Sheet transition-[translate,opacity] with RTL class", async () => {
    for (const surface of ["drawer", "sheet"] as const) {
      await page.viewport(surface === "drawer" ? 390 : 768, 844)
      const completeCalls: boolean[] = []
      const subActionsRef: {
        current: ResponsiveOverlayPrimitiveActions | null
      } = { current: null }

      function SubLifecycleFixture() {
        const drilldown = useDrilldownController()
        return (
          <ResponsiveMenuProvider
            surface={surface}
            edge={surface === "drawer" ? "bottom" : "right"}
            open
            drilldownController={drilldown}
          >
            {surface === "drawer" ? (
              <Drawer open>
                <ActionSheetSurfaceContent>
                  <ActionSheetSub
                    id="share"
                    title="Share"
                    actionsRef={subActionsRef}
                    onOpenChangeComplete={(open) => completeCalls.push(open)}
                  >
                    <ActionSheetSubTrigger>Share</ActionSheetSubTrigger>
                    <ActionSheetSubContent>
                      <ActionSheetItem closeOnClick={false}>
                        Copy Link
                      </ActionSheetItem>
                    </ActionSheetSubContent>
                  </ActionSheetSub>
                </ActionSheetSurfaceContent>
              </Drawer>
            ) : (
              <Sheet open>
                <ActionSheetSurfaceContent>
                  <ActionSheetSub
                    id="share"
                    title="Share"
                    actionsRef={subActionsRef}
                    onOpenChangeComplete={(open) => completeCalls.push(open)}
                  >
                    <ActionSheetSubTrigger>Share</ActionSheetSubTrigger>
                    <ActionSheetSubContent>
                      <ActionSheetItem closeOnClick={false}>
                        Copy Link
                      </ActionSheetItem>
                    </ActionSheetSubContent>
                  </ActionSheetSub>
                </ActionSheetSurfaceContent>
              </Sheet>
            )}
          </ResponsiveMenuProvider>
        )
      }

      const view = await render(<SubLifecycleFixture />)
      try {
        await page.getByRole("menuitem", { name: "Share" }).click()
        await expect
          .element(page.getByRole("menuitem", { name: "Copy Link" }))
          .toBeVisible()

        if (surface === "sheet") {
          const subPanel = document.querySelector<HTMLElement>(
            '[data-slot="action-sheet-sub-content"][data-active]',
          )!
          expect(subPanel.className).toContain("transition-[translate,opacity]")
          expect(subPanel.className).toContain("rtl:starting:-translate-x-2")
          const transitionProp = getComputedStyle(subPanel).transitionProperty
          expect(transitionProp).toContain("translate")
          expect(transitionProp).toContain("opacity")
          expect(transitionProp).not.toBe("all")
        }

        await expect.poll(() => completeCalls.includes(true)).toBe(true)

        // Close submenu imperatively via actionsRef
        expect(subActionsRef.current).not.toBeNull()
        subActionsRef.current?.close()

        await expect
          .poll(() => page.getByRole("menuitem", { name: "Copy Link" }).query())
          .toBeNull()
        await expect
          .poll(() => completeCalls[completeCalls.length - 1])
          .toBe(false)
      } finally {
        await view.unmount()
      }
    }
  })

  it("handles React 19 StrictMode remounts for defaultOpen and controlled Sheet ActionSheetSub, standalone ActionSheetSurfaceContent, and outer DrilldownProvider isolation", async () => {
    await page.viewport(700, 844)

    // 1. StrictMode remount with defaultOpen Sheet ActionSheetSub + Escape 1-level pop + focus return
    function StrictDefaultOpenSheetFixture() {
      const [sheetOpen, setSheetOpen] = useState(true)
      const drilldown = useDrilldownController()
      const { handleSheetOpenChange } = useMenuAdaptedOpenChangeHandlers({
        disabled: false,
        drilldownController: drilldown,
        onOpenChange: (nextOpen) => setSheetOpen(nextOpen),
        isOpenControlled: true,
        open: sheetOpen,
      })

      return (
        <ResponsiveMenuProvider
          surface="sheet"
          edge="right"
          open={sheetOpen}
          drilldownController={drilldown}
          closeAll={() => setSheetOpen(false)}
        >
          <Sheet open={sheetOpen} onOpenChange={handleSheetOpenChange}>
            <ActionSheetSurfaceContent surface="sheet">
              <ActionSheetItem>Root Edit</ActionSheetItem>
              <ActionSheetSub id="share-default" title="Share" defaultOpen>
                <ActionSheetSubTrigger>Share</ActionSheetSubTrigger>
                <ActionSheetSubContent>
                  <ActionSheetItem closeOnClick={false}>
                    Copy Link
                  </ActionSheetItem>
                </ActionSheetSubContent>
              </ActionSheetSub>
            </ActionSheetSurfaceContent>
          </Sheet>
        </ResponsiveMenuProvider>
      )
    }

    const defaultOpenView = await render(
      <StrictMode>
        <StrictDefaultOpenSheetFixture />
      </StrictMode>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Copy Link" }))
        .toBeVisible()
      const drilldown = document.querySelector<HTMLElement>(
        '[data-slot="drilldown"]',
      )!
      const rootPanel = document.querySelector<HTMLElement>(
        '[data-slot="drilldown-root"]',
      )!
      const slotPanel = document.querySelector<HTMLElement>(
        '[data-slot="drilldown-slot"]',
      )!
      expect(drilldown.dataset.depth).toBe("1")
      expect(rootPanel.hidden).toBe(true)
      expect(slotPanel.hidden).toBe(false)

      // Escape pops 1 drill-down level without closing the Sheet and returns focus to Share
      await userEvent.keyboard("{Escape}")
      await expect
        .element(page.getByRole("menuitem", { name: "Root Edit" }))
        .toBeVisible()
      expect(drilldown.dataset.depth).toBe("0")
      expect(rootPanel.hidden).toBe(false)
      expect(slotPanel.hidden).toBe(true)
      await expect
        .poll(() => document.activeElement?.textContent?.trim())
        .toBe("Share")
    } finally {
      await defaultOpenView.unmount()
    }

    // 2. StrictMode remount with controlled open={true} -> false -> true on Sheet ActionSheetSub
    function StrictControlledSubFixture() {
      const [subOpen, setSubOpen] = useState(true)
      const drilldown = useDrilldownController()
      const { handleSheetOpenChange } = useMenuAdaptedOpenChangeHandlers({
        disabled: false,
        drilldownController: drilldown,
        onOpenChange: () => {},
        isOpenControlled: true,
        open: true,
      })

      return (
        <div>
          <button
            type="button"
            data-testid="toggle-controlled-sub"
            onClick={() => setSubOpen((prev) => !prev)}
          >
            Toggle Sub
          </button>
          <ResponsiveMenuProvider
            surface="sheet"
            edge="right"
            open
            drilldownController={drilldown}
          >
            <Sheet open onOpenChange={handleSheetOpenChange}>
              <ActionSheetSurfaceContent surface="sheet">
                <ActionSheetItem>Root Item</ActionSheetItem>
                <ActionSheetSub
                  id="controlled-sub"
                  title="Controlled"
                  open={subOpen}
                  onOpenChange={(next) => setSubOpen(next)}
                >
                  <ActionSheetSubTrigger>Controlled Sub</ActionSheetSubTrigger>
                  <ActionSheetSubContent>
                    <ActionSheetItem closeOnClick={false}>
                      Controlled Leaf
                    </ActionSheetItem>
                  </ActionSheetSubContent>
                </ActionSheetSub>
              </ActionSheetSurfaceContent>
            </Sheet>
          </ResponsiveMenuProvider>
        </div>
      )
    }

    const controlledView = await render(
      <StrictMode>
        <StrictControlledSubFixture />
      </StrictMode>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Controlled Leaf" }))
        .toBeVisible()
      // Back click requests close via onOpenChange(false)
      await page.getByRole("button", { name: "Back" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Root Item" }))
        .toBeVisible()
      // Reopen via trigger click (controlled onOpenChange(true))
      await page.getByRole("menuitem", { name: "Controlled Sub" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Controlled Leaf" }))
        .toBeVisible()
    } finally {
      await controlledView.unmount()
    }

    // 3. Flat & standalone ActionSheetSurfaceContent surface="sheet" without ResponsiveMenuProvider:
    // mounts passively with DrilldownHostContext and null store when no submenu is present,
    // and lazily allocates the store once an ActionSheetSub mounts.
    function SheetHostProbe() {
      const host = useOptionalDrilldownHost()
      const store = useOptionalDrilldownStore()
      return (
        <output
          data-testid="sheet-host-probe"
          data-has-host={String(host !== null)}
          data-has-store={String(store !== null)}
        />
      )
    }

    const passiveFlatView = await render(
      <StrictMode>
        <Sheet open>
          <ActionSheetSurfaceContent surface="sheet">
            <SheetHostProbe />
            <ActionSheetItem>Flat Sheet Item</ActionSheetItem>
          </ActionSheetSurfaceContent>
        </Sheet>
      </StrictMode>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Flat Sheet Item" }))
        .toBeVisible()
      const probe = document.querySelector<HTMLElement>(
        '[data-testid="sheet-host-probe"]',
      )!
      const drilldown = document.querySelector<HTMLElement>(
        '[data-slot="drilldown"]',
      )!
      const rootPanel = document.querySelector<HTMLElement>(
        '[data-slot="drilldown-root"]',
      )!
      const slotPanel = document.querySelector<HTMLElement>(
        '[data-slot="drilldown-slot"]',
      )!
      expect(probe.dataset.hasHost).toBe("true")
      expect(probe.dataset.hasStore).toBe("false")
      expect(drilldown.dataset.depth).toBe("0")
      expect(rootPanel.hidden).toBe(false)
      expect(slotPanel.hidden).toBe(true)
    } finally {
      await passiveFlatView.unmount()
    }

    const standaloneView = await render(
      <StrictMode>
        <Sheet open>
          <ActionSheetSurfaceContent surface="sheet">
            <SheetHostProbe />
            <ActionSheetItem>Standalone Root</ActionSheetItem>
            <ActionSheetSub id="standalone-more" title="More">
              <ActionSheetSubTrigger>More</ActionSheetSubTrigger>
              <ActionSheetSubContent>
                <ActionSheetItem closeOnClick={false}>Export</ActionSheetItem>
              </ActionSheetSubContent>
            </ActionSheetSub>
          </ActionSheetSurfaceContent>
        </Sheet>
      </StrictMode>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Standalone Root" }))
        .toBeVisible()
      const standaloneProbe = document.querySelector<HTMLElement>(
        '[data-testid="sheet-host-probe"]',
      )!
      expect(standaloneProbe.dataset.hasHost).toBe("true")
      expect(standaloneProbe.dataset.hasStore).toBe("true")
      await page.getByRole("menuitem", { name: "More" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Export" }))
        .toBeVisible()
      // Rendered inside Sheet drill-down slot (NOT a nested Drawer)
      expect(
        document.querySelector('[data-slot="action-sheet-sub-content"]'),
      ).not.toBeNull()
      expect(
        document.querySelector('[data-slot="action-sheet-sub-panel"]'),
      ).toBeNull()
      await page.getByRole("button", { name: "Back" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Standalone Root" }))
        .toBeVisible()
    } finally {
      await standaloneView.unmount()
    }

    // 4. Outer DrilldownProvider isolation: outer controlledSectionId & hasRootHeading={false} never bleed into nested menu Sheet
    const outerIsolationView = await render(
      <StrictMode>
        <DrilldownProvider
          controlledSectionId="outer-facet"
          hasRootHeading={false}
        >
          <ResponsiveDropdownMenu responsive={{ base: "sheet" }} defaultOpen>
            <ResponsiveDropdownMenuTrigger
              render={<Button variant="outline" />}
            >
              Inner Actions
            </ResponsiveDropdownMenuTrigger>
            <ResponsiveDropdownMenuContent>
              <ResponsiveDropdownMenuHeader>
                <ResponsiveDropdownMenuTitle>
                  Inner Menu
                </ResponsiveDropdownMenuTitle>
              </ResponsiveDropdownMenuHeader>
              <ResponsiveDropdownMenuItem>Edit</ResponsiveDropdownMenuItem>
              <ResponsiveDropdownMenuSub id="inner-sub" title="Inner Sub">
                <ResponsiveDropdownMenuSubTrigger>
                  Inner Sub
                </ResponsiveDropdownMenuSubTrigger>
                <ResponsiveDropdownMenuSubContent>
                  <ResponsiveDropdownMenuItem closeOnClick={false}>
                    Inner Leaf
                  </ResponsiveDropdownMenuItem>
                </ResponsiveDropdownMenuSubContent>
              </ResponsiveDropdownMenuSub>
            </ResponsiveDropdownMenuContent>
          </ResponsiveDropdownMenu>
        </DrilldownProvider>
      </StrictMode>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Edit" }))
        .toBeVisible()
      const innerSheet = document.querySelector<HTMLElement>(
        '[data-slot="sheet-content"]',
      )!
      const innerDrilldown = innerSheet.querySelector<HTMLElement>(
        '[data-slot="drilldown"]',
      )!
      // Not hijacked by outer controlledSectionId="outer-facet"
      expect(innerDrilldown.dataset.depth).toBe("0")

      await page.getByRole("menuitem", { name: "Inner Sub" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Inner Leaf" }))
        .toBeVisible()
      expect(innerDrilldown.dataset.depth).toBe("1")

      // Inner Sheet has its own detected root heading (<SheetTitle> h2), so DrilldownSubHeader must render <h3> (not forced to <h2> by outer hasRootHeading={false})
      const innerSubTitle = innerSheet.querySelector<HTMLElement>(
        '[data-slot="drilldown-sub-title"]',
      )!
      expect(innerSubTitle.tagName).toBe("H3")
      expect(innerSubTitle.textContent).toBe("Inner Sub")

      // Escape pops inner submenu without closing inner Sheet
      await userEvent.keyboard("{Escape}")
      await expect
        .element(page.getByRole("menuitem", { name: "Edit" }))
        .toBeVisible()
      expect(innerDrilldown.dataset.depth).toBe("0")
    } finally {
      await outerIsolationView.unmount()
    }
  })
})
