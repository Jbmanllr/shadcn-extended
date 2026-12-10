import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page } from "vitest/browser"

import { Adaptive } from "@/components/ui/adaptive"
import {
  AlertDrawer,
  AlertDrawerAction,
  AlertDrawerCancel,
  AlertDrawerContent,
  AlertDrawerDescription,
  AlertDrawerFooter,
  AlertDrawerHeader,
  AlertDrawerTitle,
} from "@/components/ui/alert-drawer"
import { Button } from "@/components/ui/button"
import {
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
} from "@/components/ui/command-panel"
import {
  AdaptiveCommandDialog,
  AdaptiveCommandDialogContent,
} from "@/components/ui/adaptive-command-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import {
  DrawerSurfaceBody,
  DrawerSurfaceContent,
  DrawerSurfaceFooter,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
} from "@/components/ui/drawer-surface"
import {
  AdaptiveFacetedFilter,
  AdaptiveFacetedFilterContent,
  AdaptiveFacetedFilterItem,
  AdaptiveFacetedFilterList,
  AdaptiveFacetedFilterTrigger,
  createFacetItems,
} from "@/components/ui/adaptive-faceted-filter"
import {
  AdaptiveFilters,
  AdaptiveFiltersContent,
  AdaptiveFiltersHeader,
  AdaptiveFiltersItem,
  AdaptiveFiltersList,
  AdaptiveFiltersTitle,
} from "@/components/ui/adaptive-filters"
import { sheetFiltersSurface } from "@/components/ui/sheet-filters-surface"
import {
  sheetSurface,
  SheetSurfaceBody,
  SheetSurfaceContent,
  SheetSurfaceFooter,
  SheetSurfaceHeader,
  SheetSurfaceRoot,
  SheetSurfaceTitle,
} from "@/components/ui/sheet-surface"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  nextFrames,
  parsePx,
  resetEmulation,
  supportsCdp,
  waitForSettledOpacity,
} from "../../setup/browser-helpers"

const FACET_ITEMS = createFacetItems([
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
])

interface SimpleFilters {
  readonly status: string[]
}

function getFrameViewportOffset(): { readonly x: number; readonly y: number } {
  const frameRect = window.frameElement?.getBoundingClientRect()
  return {
    x: frameRect?.left ?? 0,
    y: frameRect?.top ?? 0,
  }
}

async function clickAtViewportPoint(x: number, y: number): Promise<void> {
  if (!supportsCdp()) {
    const target = document.elementFromPoint(x, y)
    if (target instanceof HTMLElement) {
      target.click()
    }
    return
  }
  const offset = getFrameViewportOffset()
  const session = cdp()
  const vx = Math.round(offset.x + x)
  const vy = Math.round(offset.y + y)
  await session.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: vx,
    y: vy,
    button: "left",
    buttons: 1,
    clickCount: 1,
  })
  await session.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: vx,
    y: vy,
    button: "left",
    buttons: 0,
    clickCount: 1,
  })
}

async function waitForDrawerPopupSettled(): Promise<HTMLElement> {
  let settled: HTMLElement | null = null
  await expect
    .poll(() => {
      const popup = document.querySelector<HTMLElement>(
        '[data-slot="drawer-popup"]',
      )
      if (
        !popup ||
        popup.hasAttribute("data-starting-style") ||
        popup.hasAttribute("data-ending-style")
      ) {
        return false
      }
      settled = popup
      return true
    })
    .toBe(true)
  await nextFrames(2)
  return settled!
}

afterEach(async () => {
  document.documentElement.dir = "ltr"
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("Overlay chrome harmonization (#200)", () => {
  it("resolves showCloseButton matrix across kept overlays/surfaces, mounts opt-in Drawer close outside inner container, and swaps stock Drawer/Dialog via Adaptive overlay", async () => {
    // 1. Omitted showCloseButton keeps Drawer close off on FacetedFilter and CommandDialog (default false)
    await page.viewport(390, 844)
    const facetedDefault = await render(
      <AdaptiveFacetedFilter
        defaultOpen
        title="Status"
        items={FACET_ITEMS}
        responsive={{ base: "drawer", sm: "sheet" }}
        sheetSurface={sheetSurface}
      >
        <AdaptiveFacetedFilterTrigger />
        <AdaptiveFacetedFilterContent>
          <AdaptiveFacetedFilterList>
            {(item) => (
              <AdaptiveFacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </AdaptiveFacetedFilterItem>
            )}
          </AdaptiveFacetedFilterList>
        </AdaptiveFacetedFilterContent>
      </AdaptiveFacetedFilter>,
    )
    await waitForDrawerPopupSettled()
    expect(document.querySelector('[data-slot="drawer-close"]')).toBeNull()
    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Status" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(document.querySelector('[data-slot="sheet-close"]')).not.toBeNull()
    await facetedDefault.unmount()

    // CommandDialog keeps intentional showCloseButton=false default across all Surfaces.
    await page.viewport(1200, 800)
    const commandDefault = await render(
      <AdaptiveCommandDialog
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
        sheetSurface={sheetSurface}
      >
        <AdaptiveCommandDialogContent>
          <CommandPanelInput placeholder="Search..." />
          <CommandPanelList>
            <CommandPanelItem value="open">Open</CommandPanelItem>
          </CommandPanelList>
        </AdaptiveCommandDialogContent>
      </AdaptiveCommandDialog>,
    )
    await expect
      .element(page.getByRole("dialog", { name: "Command Palette" }))
      .toHaveAttribute("data-surface", "dialog")
    expect(document.querySelector('[data-slot="dialog-close"]')).toBeNull()
    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Command Palette" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(document.querySelector('[data-slot="sheet-close"]')).toBeNull()
    await commandDefault.unmount()

    // 2. Opt-in DrawerSurface showCloseButton renders DrawerClose as a direct sibling of inner shell (never inside inner)
    await page.viewport(390, 844)
    const optInDrawer = await render(
      <DrawerSurfaceRoot defaultOpen edge="bottom">
        <DrawerSurfaceContent edge="bottom" showCloseButton>
          <DrawerSurfaceHeader edge="bottom">
            <DrawerSurfaceTitle edge="bottom">
              Opt-in Drawer Close
            </DrawerSurfaceTitle>
          </DrawerSurfaceHeader>
          <p data-body-item="">Content paragraph</p>
        </DrawerSurfaceContent>
      </DrawerSurfaceRoot>,
    )

    const drawerPopup = await waitForDrawerPopupSettled()
    const drawerInner = drawerPopup.querySelector<HTMLElement>(
      '[data-slot="drawer-surface-inner"]',
    )!
    const drawerClose = drawerPopup.querySelector<HTMLElement>(
      '[data-slot="drawer-close"]',
    )!
    expect(drawerClose).not.toBeNull()
    expect(drawerClose.parentElement).toBe(drawerInner.parentElement)
    expect(drawerInner.contains(drawerClose)).toBe(false)
    expect(drawerInner.lastElementChild?.hasAttribute("data-body-item")).toBe(
      true,
    )
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.getByRole("button", { name: "Close" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Opt-in Drawer Close" }))
      .not.toBeInTheDocument()
    await optInDrawer.unmount()

    // 3. SheetSurface showCloseButton={false} hides close chrome
    await page.viewport(1024, 768)
    const noCloseSheet = await render(
      <SheetSurfaceRoot defaultOpen>
        <SheetSurfaceContent edge="right" showCloseButton={false}>
          <SheetSurfaceHeader edge="right">
            <SheetSurfaceTitle edge="right">No close sheet</SheetSurfaceTitle>
          </SheetSurfaceHeader>
          <p>Sheet content</p>
        </SheetSurfaceContent>
      </SheetSurfaceRoot>,
    )
    await waitForSettledOpacity('[data-slot="sheet-content"]')
    expect(document.querySelector('[data-slot="sheet-close"]')).toBeNull()
    await noCloseSheet.unmount()

    // 4. <Adaptive overlay={overlay}> composing stock Drawer (mobile) and stock Dialog (desktop)
    function StockAdaptiveDrawerDialog() {
      const overlay = useAdaptiveOverlay({ defaultOpen: true })
      const rootProps = overlay.getRootProps()
      const contentProps = overlay.getContentProps()

      return (
        <Adaptive
          overlay={overlay}
          base={
            <Drawer {...rootProps} swipeDirection="down">
              <DrawerContent {...contentProps}>
                <DrawerHeader>
                  <DrawerTitle>Adaptive Stock Overlay</DrawerTitle>
                  <DrawerDescription>
                    Composed with stock Drawer on small viewports.
                  </DrawerDescription>
                </DrawerHeader>
                <p className="p-4">Overlay body</p>
              </DrawerContent>
            </Drawer>
          }
          md={
            <Dialog {...rootProps}>
              <DialogContent {...contentProps}>
                <DialogHeader>
                  <DialogTitle>Adaptive Stock Overlay</DialogTitle>
                  <DialogDescription>
                    Composed with stock Dialog on desktop viewports.
                  </DialogDescription>
                </DialogHeader>
                <p>Overlay body</p>
              </DialogContent>
            </Dialog>
          }
        />
      )
    }

    await page.viewport(390, 844)
    const adaptiveView = await render(<StockAdaptiveDrawerDialog />)
    await waitForDrawerPopupSettled()
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Stock Overlay" }))
      .toHaveAttribute("data-slot", "drawer-popup")
    expect(document.querySelector('[data-slot="drawer-close"]')).toBeNull()

    await page.viewport(1200, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Stock Overlay" }))
      .toHaveAttribute("data-slot", "dialog-content")
    expect(document.querySelector('[data-slot="dialog-close"]')).not.toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.getByRole("button", { name: "Close" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Stock Overlay" }))
      .not.toBeInTheDocument()
    await adaptiveView.unmount()
  })

  it("expands Drawer close button hit area to >= 44x44px via ::after without overlapping adjacent header actions and gates Sheet ::after on coarse pointer", async () => {
    await page.viewport(390, 844)
    let actionClicks = 0

    function DrawerHitAreaHarness() {
      const [open, setOpen] = useState(true)
      return (
        <AdaptiveFilters<SimpleFilters>
          open={open}
          onOpenChange={setOpen}
          defaultValue={{ status: [] }}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <AdaptiveFiltersContent showCloseButton={{ drawer: true }}>
            <AdaptiveFiltersHeader>
              <div className="flex items-center justify-between gap-2">
                <AdaptiveFiltersTitle>Filters</AdaptiveFiltersTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    actionClicks += 1
                  }}
                >
                  Reset view
                </Button>
              </div>
            </AdaptiveFiltersHeader>
            <AdaptiveFiltersList>
              <AdaptiveFiltersItem<SimpleFilters, "status">
                name="status"
                title="Status"
              >
                <span>Status options</span>
              </AdaptiveFiltersItem>
            </AdaptiveFiltersList>
          </AdaptiveFiltersContent>
        </AdaptiveFilters>
      )
    }

    const view = await render(<DrawerHitAreaHarness />)
    const popup = await waitForDrawerPopupSettled()
    const closeBtn = popup.querySelector<HTMLElement>(
      '[data-slot="drawer-close"]',
    )!
    const actionBtn = page
      .getByRole("button", { name: "Reset view" })
      .element() as HTMLElement

    // Visual button remains compact (icon-sm = 28px), while ::after expands to >= 44x44px
    const visualRect = closeBtn.getBoundingClientRect()
    expect(visualRect.width).toBeLessThan(36)
    expect(visualRect.height).toBeLessThan(36)

    const afterStyle = getComputedStyle(closeBtn, "::after")
    expect(afterStyle.content).not.toBe("none")
    expect(parsePx(afterStyle.width)).toBeGreaterThanOrEqual(44)
    expect(parsePx(afterStyle.height)).toBeGreaterThanOrEqual(44)

    // Expanded 44x44 hit box does not overlap adjacent header action cleared by pe-12
    const expandedLeft =
      visualRect.left + visualRect.width / 2 - parsePx(afterStyle.width) / 2
    const actionRect = actionBtn.getBoundingClientRect()
    expect(actionRect.right).toBeLessThanOrEqual(expandedLeft + 1)

    // Clicking header action fires actionClicks without closing the Drawer
    await page.getByRole("button", { name: "Reset view" }).click()
    expect(actionClicks).toBe(1)
    await expect
      .element(page.getByRole("dialog", { name: "Filters" }))
      .toBeVisible()

    // Clicking 6px outside the visual button's bottom edge (inside the 44px ::after band) closes the Drawer
    const expandedPointX = visualRect.left + visualRect.width / 2
    const expandedPointY = visualRect.bottom + 5
    expect(expandedPointY).toBeGreaterThan(visualRect.bottom)
    expect(document.elementFromPoint(expandedPointX, expandedPointY)).toBe(
      closeBtn,
    )

    await clickAtViewportPoint(expandedPointX, expandedPointY)
    await expect
      .element(page.getByRole("dialog", { name: "Filters" }))
      .not.toBeInTheDocument()
    await view.unmount()

    // Non-modal SheetSurface gates ::after strictly on pointer-coarse
    await page.viewport(1024, 768)
    const sheetView = await render(
      <SheetSurfaceRoot defaultOpen modal={false}>
        <SheetSurfaceContent edge="right" open modal={false}>
          <SheetSurfaceHeader edge="right">
            <SheetSurfaceTitle edge="right">
              Coarse gated sheet
            </SheetSurfaceTitle>
          </SheetSurfaceHeader>
          <p>Sheet content</p>
        </SheetSurfaceContent>
      </SheetSurfaceRoot>,
    )
    await waitForSettledOpacity('[data-slot="sheet-content"]')
    const sheetClose = document.querySelector<HTMLElement>(
      '[data-slot="sheet-close"]',
    )!
    expect(getComputedStyle(sheetClose, "::after").content).toBe("none")

    if (supportsCdp()) {
      await emulateCoarseTouch(1024, 768)
      const coarseAfter = getComputedStyle(sheetClose, "::after")
      expect(coarseAfter.content).not.toBe("none")
      expect(parsePx(coarseAfter.width)).toBeGreaterThanOrEqual(44)
      expect(parsePx(coarseAfter.height)).toBeGreaterThanOrEqual(44)
    }
    await sheetView.unmount()
  })

  it("aligns close controls to inline-end in dir='rtl' across SheetSurface and Drawer surfaces", async () => {
    document.documentElement.dir = "rtl"

    // 1. Modal SheetSurface (stock SheetContent + preset-aware RTL flip) & footer close preserved
    await page.viewport(1024, 768)
    const modalSheetView = await render(
      <SheetSurfaceRoot defaultOpen>
        <SheetSurfaceContent edge="right">
          <SheetSurfaceHeader edge="right" className="pe-12">
            <SheetSurfaceTitle edge="right">
              عنوان اللوحة الجانبية الطويل جداً
            </SheetSurfaceTitle>
          </SheetSurfaceHeader>
          <SheetSurfaceFooter edge="right" showCloseButton />
        </SheetSurfaceContent>
      </SheetSurfaceRoot>,
    )
    await waitForSettledOpacity('[data-slot="sheet-content"]')
    const modalSheetEl = document.querySelector<HTMLElement>(
      '[data-slot="sheet-content"]',
    )!
    const modalSheetClose = modalSheetEl.querySelector<HTMLElement>(
      ':scope > [data-slot="sheet-close"]',
    )!
    const modalSheetFooterClose = modalSheetEl.querySelector<HTMLElement>(
      '[data-slot="sheet-footer"] [data-slot="sheet-close"]',
    )!
    const modalSheetHeader = modalSheetEl.querySelector<HTMLElement>(
      '[data-slot="sheet-header"]',
    )!
    const modalSheetTitle = modalSheetEl.querySelector<HTMLElement>(
      '[data-slot="sheet-title"]',
    )!

    const modalSheetRect = modalSheetEl.getBoundingClientRect()
    const modalCloseRect = modalSheetClose.getBoundingClientRect()
    const modalTitleRect = modalSheetTitle.getBoundingClientRect()
    const modalFooterCloseRect = modalSheetFooterClose.getBoundingClientRect()

    // Corner close flips to physical left edge (inline-end in RTL): ~12px (left-3)
    expect(modalCloseRect.left - modalSheetRect.left).toBeLessThanOrEqual(20)
    expect(modalSheetRect.right - modalCloseRect.right).toBeGreaterThan(100)
    // Logical pe-12 maps to padding-left: 48px in RTL, preventing title overlap
    expect(parsePx(getComputedStyle(modalSheetHeader).paddingLeft)).toBe(48)
    expect(modalTitleRect.left).toBeGreaterThanOrEqual(modalCloseRect.right)
    // Footer close button is NOT pulled to top-left by direct-child flip
    expect(modalFooterCloseRect.top).toBeGreaterThan(modalTitleRect.bottom)
    expect((await runAxe(document.body)).violations).toEqual([])

    await modalSheetClose.click()
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await modalSheetView.unmount()

    // 2. Non-modal SheetSurface with custom closeIcon (authored close button with end-3)
    const nonModalSheetView = await render(
      <SheetSurfaceRoot defaultOpen modal={false}>
        <SheetSurfaceContent
          edge="right"
          open
          modal={false}
          closeIcon={<span data-custom-sheet-close-icon="">✕</span>}
        >
          <SheetSurfaceHeader edge="right" className="pe-12">
            <SheetSurfaceTitle edge="right">لوحة غير مشروطة</SheetSurfaceTitle>
          </SheetSurfaceHeader>
          <p>محتوى</p>
        </SheetSurfaceContent>
      </SheetSurfaceRoot>,
    )
    await waitForSettledOpacity('[data-slot="sheet-content"]')
    const nonModalSheetEl = document.querySelector<HTMLElement>(
      '[data-slot="sheet-content"]',
    )!
    const nonModalClose = nonModalSheetEl.querySelector<HTMLElement>(
      '[data-slot="sheet-close"]',
    )!
    const nonModalTitle = nonModalSheetEl.querySelector<HTMLElement>(
      '[data-slot="sheet-title"]',
    )!
    expect(
      nonModalClose.getBoundingClientRect().left -
        nonModalSheetEl.getBoundingClientRect().left,
    ).toBeLessThanOrEqual(20)
    expect(nonModalTitle.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      nonModalClose.getBoundingClientRect().right,
    )
    await nonModalClose.click()
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await nonModalSheetView.unmount()

    // 3. Opt-in Drawer (bottom edge AND left edge with swipe-direction="left" end-5 clearance)
    await page.viewport(390, 844)
    const bottomDrawerRtl = await render(
      <AdaptiveFilters<SimpleFilters>
        defaultOpen
        defaultValue={{ status: [] }}
        responsive={{ base: "drawer-bottom" }}
      >
        <AdaptiveFiltersContent showCloseButton={{ drawer: true }}>
          <AdaptiveFiltersHeader>
            <AdaptiveFiltersTitle>عوامل التصفية</AdaptiveFiltersTitle>
          </AdaptiveFiltersHeader>
          <AdaptiveFiltersList>
            <AdaptiveFiltersItem<SimpleFilters, "status">
              name="status"
              title="الحالة"
            >
              <span>خيارات</span>
            </AdaptiveFiltersItem>
          </AdaptiveFiltersList>
        </AdaptiveFiltersContent>
      </AdaptiveFilters>,
    )
    const bottomDrawerEl = await waitForDrawerPopupSettled()
    const bottomDrawerClose = bottomDrawerEl.querySelector<HTMLElement>(
      '[data-slot="drawer-close"]',
    )!
    const bottomDrawerHeader = bottomDrawerEl.querySelector<HTMLElement>(
      '[data-filters-part="header"]',
    )!
    const bottomDrawerTitle = bottomDrawerEl.querySelector<HTMLElement>(
      '[data-slot="drawer-title"]',
    )!
    expect(bottomDrawerHeader.hasAttribute("data-has-close")).toBe(true)
    expect(parsePx(getComputedStyle(bottomDrawerHeader).paddingLeft)).toBe(48)
    expect(
      bottomDrawerClose.getBoundingClientRect().left -
        bottomDrawerEl.getBoundingClientRect().left,
    ).toBeLessThanOrEqual(20)
    expect(
      bottomDrawerTitle.getBoundingClientRect().left,
    ).toBeGreaterThanOrEqual(bottomDrawerClose.getBoundingClientRect().right)
    expect((await runAxe(document.body)).violations).toEqual([])
    await bottomDrawerClose.click()
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await bottomDrawerRtl.unmount()

    const leftDrawerRtl = await render(
      <DrawerSurfaceRoot defaultOpen edge="left">
        <DrawerSurfaceContent edge="left" showCloseButton>
          <DrawerSurfaceHeader edge="left" className="pe-12">
            <DrawerSurfaceTitle edge="left">درج جانبي</DrawerSurfaceTitle>
          </DrawerSurfaceHeader>
          <p>محتوى</p>
        </DrawerSurfaceContent>
      </DrawerSurfaceRoot>,
    )
    const leftDrawerEl = await waitForDrawerPopupSettled()
    expect(leftDrawerEl.getAttribute("data-swipe-direction")).toBe("left")
    const leftDrawerClose = leftDrawerEl.querySelector<HTMLElement>(
      '[data-slot="drawer-close"]',
    )!
    const leftInset =
      leftDrawerClose.getBoundingClientRect().left -
      leftDrawerEl.getBoundingClientRect().left
    // end-5 = 20px inset from physical left edge in RTL
    expect(leftInset).toBeGreaterThanOrEqual(18)
    expect(leftInset).toBeLessThanOrEqual(24)
    await leftDrawerClose.click()
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await leftDrawerRtl.unmount()
  })

  it("applies custom closeIcon, innerClassName, unstructured Drawer gap-4, SheetSurfaceBody geometry, and Drawer FiltersHeader clearance", async () => {
    const customIcon = <span data-custom-close-icon="">×</span>

    // 1. Custom closeIcon across DrawerSurface and SheetSurface
    await page.viewport(390, 844)
    const drawerIconView = await render(
      <DrawerSurfaceRoot defaultOpen edge="bottom">
        <DrawerSurfaceContent
          edge="bottom"
          showCloseButton
          closeIcon={customIcon}
        >
          <DrawerSurfaceHeader edge="bottom">
            <DrawerSurfaceTitle edge="bottom">
              Custom icon drawer
            </DrawerSurfaceTitle>
          </DrawerSurfaceHeader>
        </DrawerSurfaceContent>
      </DrawerSurfaceRoot>,
    )
    await waitForDrawerPopupSettled()
    expect(
      document.querySelector(
        '[data-slot="drawer-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()
    await drawerIconView.unmount()

    await page.viewport(720, 800)
    const sheetIconView = await render(
      <SheetSurfaceRoot defaultOpen>
        <SheetSurfaceContent
          edge="right"
          showCloseButton
          closeIcon={customIcon}
        >
          <SheetSurfaceHeader edge="right">
            <SheetSurfaceTitle edge="right">
              Custom icon sheet
            </SheetSurfaceTitle>
          </SheetSurfaceHeader>
        </SheetSurfaceContent>
      </SheetSurfaceRoot>,
    )
    await expect
      .element(page.getByRole("dialog", { name: "Custom icon sheet" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(
      document.querySelector(
        '[data-slot="sheet-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()
    await sheetIconView.unmount()

    // 2. innerClassName cascade overrides on AlertDrawer (DrawerKeyboardShell)
    await page.viewport(390, 844)
    const alertInnerView = await render(
      <AlertDrawer defaultOpen edge="bottom">
        <AlertDrawerContent innerClassName="gap-8 px-6">
          <AlertDrawerHeader>
            <AlertDrawerTitle>Alert innerClassName</AlertDrawerTitle>
            <AlertDrawerDescription>
              Verifies innerClassName forwarding.
            </AlertDrawerDescription>
          </AlertDrawerHeader>
          <AlertDrawerFooter>
            <AlertDrawerCancel>Cancel</AlertDrawerCancel>
            <AlertDrawerAction>Confirm</AlertDrawerAction>
          </AlertDrawerFooter>
        </AlertDrawerContent>
      </AlertDrawer>,
    )
    await waitForDrawerPopupSettled()
    const alertDrawerInner = document.querySelector<HTMLElement>(
      '[data-slot="alert-drawer-inner"]',
    )!
    expect(parsePx(getComputedStyle(alertDrawerInner).rowGap)).toBe(32)
    expect(parsePx(getComputedStyle(alertDrawerInner).paddingLeft)).toBe(24)
    await alertInnerView.unmount()

    // 3. DrawerSurface unstructured 16px gap, innerClassName="gap-0" override, and structured Body spacing
    await page.viewport(390, 844)
    const drawerUnstructured = await render(
      <DrawerSurfaceRoot defaultOpen edge="bottom">
        <DrawerSurfaceContent
          edge="bottom"
          padUnstructured
          aria-label="Unstructured drawer"
        >
          <div>Row A</div>
          <div>Row B</div>
        </DrawerSurfaceContent>
      </DrawerSurfaceRoot>,
    )
    await waitForDrawerPopupSettled()
    const unstructuredInner = document.querySelector<HTMLElement>(
      '[data-slot="drawer-surface-inner"]',
    )!
    expect(parsePx(getComputedStyle(unstructuredInner).rowGap)).toBe(16)
    await drawerUnstructured.unmount()

    const drawerUnstructuredOverride = await render(
      <DrawerSurfaceRoot defaultOpen edge="bottom">
        <DrawerSurfaceContent
          edge="bottom"
          padUnstructured
          aria-label="Unstructured drawer override"
          innerClassName="gap-0"
        >
          <div>Row A</div>
          <div>Row B</div>
        </DrawerSurfaceContent>
      </DrawerSurfaceRoot>,
    )
    await waitForDrawerPopupSettled()
    const overriddenInner = document.querySelector<HTMLElement>(
      '[data-slot="drawer-surface-inner"]',
    )!
    expect(parsePx(getComputedStyle(overriddenInner).rowGap)).toBe(0)
    await drawerUnstructuredOverride.unmount()

    const drawerStructured = await render(
      <DrawerSurfaceRoot defaultOpen edge="bottom">
        <DrawerSurfaceContent edge="bottom" padUnstructured>
          <DrawerSurfaceHeader edge="bottom">
            <DrawerSurfaceTitle edge="bottom">
              Structured drawer
            </DrawerSurfaceTitle>
          </DrawerSurfaceHeader>
          <DrawerSurfaceBody edge="bottom">
            <p>Structured body</p>
          </DrawerSurfaceBody>
          <DrawerSurfaceFooter edge="bottom">
            <Button type="button">Done</Button>
          </DrawerSurfaceFooter>
        </DrawerSurfaceContent>
      </DrawerSurfaceRoot>,
    )
    await waitForDrawerPopupSettled()
    const structuredInner = document.querySelector<HTMLElement>(
      '[data-slot="drawer-surface-inner"]',
    )!
    // Structured DrawerSurfaceBody turns off the :not(:has([data-responsive-overlay-body])) gap-4 fallback
    expect(getComputedStyle(structuredInner).rowGap).toBe("normal")
    const structuredHeader = structuredInner.querySelector<HTMLElement>(
      '[data-slot="drawer-header"]',
    )!
    const structuredBody = structuredInner.querySelector<HTMLElement>(
      '[data-slot="drawer-surface-body"]',
    )!
    const structuredBodyText = structuredBody.querySelector("p")!
    // Unchanged 16px header-to-body spacing (DrawerHeader pb-0/p-4 + DrawerSurfaceBody py-4)
    expect(
      Math.round(
        structuredBodyText.getBoundingClientRect().top -
          structuredHeader.getBoundingClientRect().bottom,
      ),
    ).toBe(16)
    const drawerBodyStyle = getComputedStyle(structuredBody)
    expect(parsePx(drawerBodyStyle.paddingTop)).toBe(16)
    expect(parsePx(drawerBodyStyle.paddingBottom)).toBe(16)
    expect(parsePx(drawerBodyStyle.paddingLeft)).toBe(16)
    await drawerStructured.unmount()

    // 4. SheetSurfaceBody geometry (-my-1 px-4 py-1 first:mt-0 first:pt-4 last:mb-0 last:pb-4)
    await page.viewport(720, 800)
    const sheetBodyView = await render(
      <SheetSurfaceRoot defaultOpen>
        <SheetSurfaceContent edge="right" closeIcon={customIcon}>
          <SheetSurfaceHeader edge="right">
            <SheetSurfaceTitle edge="right">
              Sheet body spacing
            </SheetSurfaceTitle>
          </SheetSurfaceHeader>
          <SheetSurfaceBody edge="right">
            <p>Aligned body</p>
          </SheetSurfaceBody>
        </SheetSurfaceContent>
      </SheetSurfaceRoot>,
    )
    await waitForSettledOpacity('[data-slot="sheet-content"]')
    const sheetBodyInner = document.querySelector<HTMLElement>(
      '[data-slot="sheet-surface-inner"]',
    )!
    const sheetBody = document.querySelector<HTMLElement>(
      '[data-slot="sheet-surface-body"]',
    )!
    expect(parsePx(getComputedStyle(sheetBodyInner).rowGap)).toBe(16)
    const sheetBodyStyle = getComputedStyle(sheetBody)
    expect(parsePx(sheetBodyStyle.marginTop)).toBe(-4)
    expect(parsePx(sheetBodyStyle.paddingTop)).toBe(4)
    expect(parsePx(sheetBodyStyle.marginBottom)).toBe(0)
    expect(parsePx(sheetBodyStyle.paddingBottom)).toBe(16)
    expect(
      document.querySelector(
        '[data-slot="sheet-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()
    await sheetBodyView.unmount()

    // 5. AdaptiveFiltersHeader pe-12 clearance on opt-in Drawer + innerClassName forwarding + omitted default
    await page.viewport(390, 844)
    const filtersDefault = await render(
      <AdaptiveFilters<SimpleFilters>
        defaultOpen
        defaultValue={{ status: [] }}
        responsive={{ base: "drawer", lg: "bar" }}
      >
        <AdaptiveFiltersContent innerClassName="px-2">
          <AdaptiveFiltersHeader>
            <AdaptiveFiltersTitle>Default Filters</AdaptiveFiltersTitle>
          </AdaptiveFiltersHeader>
          <AdaptiveFiltersList>
            <AdaptiveFiltersItem<SimpleFilters, "status">
              name="status"
              title="Status"
            >
              <span>Status body</span>
            </AdaptiveFiltersItem>
          </AdaptiveFiltersList>
        </AdaptiveFiltersContent>
      </AdaptiveFilters>,
    )
    await waitForDrawerPopupSettled()
    const defaultFiltersInner = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-filters-inner"]',
    )!
    const defaultFiltersHeader = document.querySelector<HTMLElement>(
      '[data-filters-part="header"]',
    )!
    expect(parsePx(getComputedStyle(defaultFiltersInner).paddingLeft)).toBe(8)
    expect(document.querySelector('[data-slot="drawer-close"]')).toBeNull()
    expect(defaultFiltersHeader.hasAttribute("data-has-close")).toBe(false)
    expect(parsePx(getComputedStyle(defaultFiltersHeader).paddingRight)).toBe(
      16,
    )
    await filtersDefault.unmount()

    const filtersOptIn = await render(
      <AdaptiveFilters<SimpleFilters>
        defaultOpen
        defaultValue={{ status: [] }}
        responsive={{ base: "drawer", lg: "bar" }}
      >
        <AdaptiveFiltersContent
          showCloseButton={{ drawer: true }}
          closeIcon={customIcon}
        >
          <AdaptiveFiltersHeader>
            <AdaptiveFiltersTitle>Opt-in Filters</AdaptiveFiltersTitle>
          </AdaptiveFiltersHeader>
          <AdaptiveFiltersList>
            <AdaptiveFiltersItem<SimpleFilters, "status">
              name="status"
              title="Status"
            >
              <span>Status body</span>
            </AdaptiveFiltersItem>
          </AdaptiveFiltersList>
        </AdaptiveFiltersContent>
      </AdaptiveFilters>,
    )
    await waitForDrawerPopupSettled()
    const optInFiltersHeader = document.querySelector<HTMLElement>(
      '[data-filters-part="header"]',
    )!
    expect(optInFiltersHeader.hasAttribute("data-has-close")).toBe(true)
    expect(parsePx(getComputedStyle(optInFiltersHeader).paddingRight)).toBe(48)
    expect(
      document.querySelector(
        '[data-slot="drawer-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()
    await filtersOptIn.unmount()

    // Consumer className="pe-4" overrides AdaptiveFiltersHeader's pe-12 via cn() on both opt-in Drawer and Sheet
    for (const surface of ["drawer", "sheet"] as const) {
      const overrideView = await render(
        <AdaptiveFilters<SimpleFilters>
          defaultOpen
          defaultValue={{ status: [] }}
          responsive={{ base: surface, lg: "bar" }}
          sheetSurface={sheetFiltersSurface}
        >
          <AdaptiveFiltersContent
            showCloseButton={surface === "drawer" ? { drawer: true } : true}
          >
            <AdaptiveFiltersHeader className="pe-4">
              <AdaptiveFiltersTitle>Custom Padding</AdaptiveFiltersTitle>
            </AdaptiveFiltersHeader>
            <AdaptiveFiltersList>
              <AdaptiveFiltersItem<SimpleFilters, "status">
                name="status"
                title="Status"
              >
                <span>Status body</span>
              </AdaptiveFiltersItem>
            </AdaptiveFiltersList>
          </AdaptiveFiltersContent>
        </AdaptiveFilters>,
      )
      if (surface === "drawer") {
        await waitForDrawerPopupSettled()
      } else {
        await expect.element(page.getByRole("dialog")).toBeVisible()
      }
      const overrideHeader = document.querySelector<HTMLElement>(
        '[data-filters-part="header"]',
      )!
      expect(overrideHeader.hasAttribute("data-has-close")).toBe(true)
      expect(parsePx(getComputedStyle(overrideHeader).paddingRight)).toBe(16)
      await overrideView.unmount()
    }
  })
})
