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
} from "@/components/ui/responsive-action-sheet"
import { useDrilldownController } from "@/components/ui/responsive-drilldown"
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
})
