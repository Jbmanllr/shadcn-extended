import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page } from "vitest/browser"

import { sheetSurface } from "@/components/ui/sheet-surface"
import { Button } from "@/components/ui/button"
import {
  AdaptiveAlertDialog,
  AdaptiveAlertDialogAction,
  AdaptiveAlertDialogCancel,
  AdaptiveAlertDialogContent,
  AdaptiveAlertDialogDescription,
  AdaptiveAlertDialogFooter,
  AdaptiveAlertDialogHeader,
  AdaptiveAlertDialogTitle,
} from "@/components/ui/adaptive-alert-dialog"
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
  AdaptiveDialog,
  AdaptiveDialogContent,
  AdaptiveDialogDescription,
  AdaptiveDialogFooter,
  AdaptiveDialogHeader,
  AdaptiveDialogTitle,
} from "@/components/ui/adaptive-dialog"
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
import {
  AdaptiveHoverCard,
  AdaptiveHoverCardContent,
  AdaptiveHoverCardHeader,
  AdaptiveHoverCardTitle,
  AdaptiveHoverCardTrigger,
} from "@/components/ui/adaptive-hover-card"
import {
  AdaptiveInspector,
  AdaptiveInspectorBody,
  AdaptiveInspectorContent,
  AdaptiveInspectorHeader,
  AdaptiveInspectorTitle,
} from "@/components/ui/adaptive-inspector"
import {
  AdaptivePopover,
  AdaptivePopoverBody,
  AdaptivePopoverContent,
  AdaptivePopoverHeader,
  AdaptivePopoverTitle,
  AdaptivePopoverTrigger,
} from "@/components/ui/adaptive-popover"
import {
  AdaptiveSheet,
  AdaptiveSheetBody,
  AdaptiveSheetContent,
  AdaptiveSheetFooter,
  AdaptiveSheetHeader,
  AdaptiveSheetTitle,
} from "@/components/ui/adaptive-sheet"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  nextFrames,
  parsePx,
  resetEmulation,
  supportsCdp,
  waitForSettledOpacity,
} from "../../setup/browser-helpers"
import { sheetFiltersSurface } from "@/components/ui/sheet-filters-surface"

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
  it("resolves showCloseButton matrix (undefined, false, true, per-Surface map) across overlays and mounts opt-in Drawer close outside inner container", async () => {
    // 1. Omitted showCloseButton keeps Drawer close off on Popover, HoverCard, Filters, FacetedFilter, and CommandDialog (default false)
    await page.viewport(390, 844)

    const popoverDefault = await render(
      <AdaptivePopover
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet" }}
      >
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Open Popover
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent aria-label="Default popover drawer">
          <p>Popover body</p>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )
    await waitForDrawerPopupSettled()
    expect(document.querySelector('[data-slot="drawer-close"]')).toBeNull()
    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Default popover drawer" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(document.querySelector('[data-slot="sheet-close"]')).not.toBeNull()
    await popoverDefault.unmount()

    await page.viewport(390, 844)
    const hoverCardDefault = await render(
      <AdaptiveHoverCard
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet" }}
      >
        <AdaptiveHoverCardTrigger>Hover trigger</AdaptiveHoverCardTrigger>
        <AdaptiveHoverCardContent>
          <AdaptiveHoverCardHeader>
            <AdaptiveHoverCardTitle>Hover details</AdaptiveHoverCardTitle>
          </AdaptiveHoverCardHeader>
          <p>Hover card body</p>
        </AdaptiveHoverCardContent>
      </AdaptiveHoverCard>,
    )
    await waitForDrawerPopupSettled()
    expect(document.querySelector('[data-slot="drawer-close"]')).toBeNull()
    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Hover details" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(document.querySelector('[data-slot="sheet-close"]')).not.toBeNull()
    await hoverCardDefault.unmount()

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

    // CommandDialog keeps intentional showCloseButton=false default across all Surfaces,
    // and supports opt-in map + closeIcon.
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

    // 2. Opt-in { drawer: true } renders DrawerClose as a direct sibling of inner shell (never inside inner)
    await page.viewport(390, 844)
    const optInDialog = await render(
      <AdaptiveDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <AdaptiveDialogContent showCloseButton={{ drawer: true, sheet: false }}>
          <AdaptiveDialogHeader>
            <AdaptiveDialogTitle>Opt-in Drawer Close</AdaptiveDialogTitle>
          </AdaptiveDialogHeader>
          <p data-body-item="">Content paragraph</p>
        </AdaptiveDialogContent>
      </AdaptiveDialog>,
    )

    const drawerPopup = await waitForDrawerPopupSettled()
    const drawerInner = drawerPopup.querySelector<HTMLElement>(
      '[data-slot="adaptive-dialog-inner"]',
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

    // Omitted dialog key defaults true; explicit sheet: false hides on Sheet
    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Opt-in Drawer Close" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(document.querySelector('[data-slot="sheet-close"]')).toBeNull()

    await page.viewport(1200, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Opt-in Drawer Close" }))
      .toHaveAttribute("data-surface", "dialog")
    expect(document.querySelector('[data-slot="dialog-close"]')).not.toBeNull()

    await page.viewport(390, 844)
    await waitForDrawerPopupSettled()
    await page.getByRole("button", { name: "Close" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Opt-in Drawer Close" }))
      .not.toBeInTheDocument()
    await optInDialog.unmount()

    // 3. AdaptiveSheet per-Surface map { sheet: false, drawer: true } and sibling placement
    await page.viewport(390, 844)
    const optInSheet = await render(
      <AdaptiveSheet defaultOpen responsive={{ base: "drawer", md: "sheet" }}>
        <AdaptiveSheetContent showCloseButton={{ drawer: true, sheet: false }}>
          <AdaptiveSheetHeader>
            <AdaptiveSheetTitle>Mapped Sheet</AdaptiveSheetTitle>
          </AdaptiveSheetHeader>
          <p>Sheet content</p>
        </AdaptiveSheetContent>
      </AdaptiveSheet>,
    )
    const sheetDrawerPopup = await waitForDrawerPopupSettled()
    const sheetDrawerInner = sheetDrawerPopup.querySelector<HTMLElement>(
      '[data-slot="adaptive-sheet-inner"]',
    )!
    const sheetDrawerClose = sheetDrawerPopup.querySelector<HTMLElement>(
      '[data-slot="drawer-close"]',
    )!
    expect(sheetDrawerClose.parentElement).toBe(sheetDrawerInner.parentElement)
    expect(sheetDrawerInner.contains(sheetDrawerClose)).toBe(false)

    await page.viewport(1024, 768)
    await expect
      .element(page.getByRole("dialog", { name: "Mapped Sheet" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(document.querySelector('[data-slot="sheet-close"]')).toBeNull()
    await optInSheet.unmount()

    // 4. Scalar showCloseButton={false} hides close chrome on Drawer and Sheet
    await page.viewport(390, 844)
    const scalarFalse = await render(
      <AdaptivePopover
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet" }}
      >
        <AdaptivePopoverContent
          showCloseButton={false}
          aria-label="No close popover"
        >
          <p>No close</p>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )
    await waitForDrawerPopupSettled()
    expect(document.querySelector('[data-slot="drawer-close"]')).toBeNull()
    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "No close popover" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(document.querySelector('[data-slot="sheet-close"]')).toBeNull()
    await scalarFalse.unmount()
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

    // Non-modal Sheet ResponsiveOverlayCloseButton gates ::after strictly on pointer-coarse
    await page.viewport(1024, 768)
    const sheetView = await render(
      <AdaptiveSheet defaultOpen modal={false} responsive={{ base: "sheet" }}>
        <AdaptiveSheetContent>
          <AdaptiveSheetHeader>
            <AdaptiveSheetTitle>Coarse gated sheet</AdaptiveSheetTitle>
          </AdaptiveSheetHeader>
          <p>Sheet content</p>
        </AdaptiveSheetContent>
      </AdaptiveSheet>,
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

  it("aligns close controls to inline-end in dir='rtl' across Sheet, Drawer, Dialog, and Inspector", async () => {
    document.documentElement.dir = "rtl"

    // 1. Modal Sheet (stock SheetContent + preset-aware RTL flip) & footer close preserved
    await page.viewport(1024, 768)
    const modalSheetView = await render(
      <AdaptiveDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "sheet" }}
      >
        <AdaptiveDialogContent>
          <AdaptiveDialogHeader className="pe-12">
            <AdaptiveDialogTitle>
              عنوان اللوحة الجانبية الطويل جداً
            </AdaptiveDialogTitle>
          </AdaptiveDialogHeader>
          <AdaptiveDialogFooter showCloseButton />
        </AdaptiveDialogContent>
      </AdaptiveDialog>,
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

    // 2. Non-modal Sheet (authored ResponsiveOverlayCloseButton with end-3)
    const nonModalSheetView = await render(
      <AdaptiveSheet defaultOpen modal={false} responsive={{ base: "sheet" }}>
        <AdaptiveSheetContent>
          <AdaptiveSheetHeader className="pe-12">
            <AdaptiveSheetTitle>لوحة غير مشروطة</AdaptiveSheetTitle>
          </AdaptiveSheetHeader>
          <p>محتوى</p>
        </AdaptiveSheetContent>
      </AdaptiveSheet>,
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
      <AdaptiveSheet defaultOpen responsive={{ base: "drawer-left" }}>
        <AdaptiveSheetContent showCloseButton={{ drawer: true }}>
          <AdaptiveSheetHeader className="pe-12">
            <AdaptiveSheetTitle>درج جانبي</AdaptiveSheetTitle>
          </AdaptiveSheetHeader>
          <p>محتوى</p>
        </AdaptiveSheetContent>
      </AdaptiveSheet>,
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

    // 4. AdaptiveDialog Native Surface ("dialog"): stock DialogContent RTL flip + custom closeIcon RTL end-2
    await page.viewport(1200, 800)
    const stockDialogRtl = await render(
      <AdaptiveDialog defaultOpen responsive={{ base: "dialog" }}>
        <AdaptiveDialogContent>
          <AdaptiveDialogHeader className="pe-8">
            <AdaptiveDialogTitle>تعديل الملف الشخصي</AdaptiveDialogTitle>
            <AdaptiveDialogDescription>
              قم بتحديث بياناتك.
            </AdaptiveDialogDescription>
          </AdaptiveDialogHeader>
          <AdaptiveDialogFooter showCloseButton />
        </AdaptiveDialogContent>
      </AdaptiveDialog>,
    )
    await waitForSettledOpacity('[data-slot="dialog-content"]')
    const dialogEl = document.querySelector<HTMLElement>(
      '[data-slot="dialog-content"]',
    )!
    const dialogClose = dialogEl.querySelector<HTMLElement>(
      ':scope > [data-slot="dialog-close"]',
    )!
    const dialogFooterClose = dialogEl.querySelector<HTMLElement>(
      '[data-slot="dialog-footer"] button',
    )!
    const dialogTitle = dialogEl.querySelector<HTMLElement>(
      '[data-slot="dialog-title"]',
    )!
    expect(
      dialogClose.getBoundingClientRect().left -
        dialogEl.getBoundingClientRect().left,
    ).toBeLessThanOrEqual(14)
    expect(dialogTitle.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      dialogClose.getBoundingClientRect().right,
    )
    expect(dialogFooterClose.getBoundingClientRect().top).toBeGreaterThan(
      dialogTitle.getBoundingClientRect().bottom,
    )
    expect((await runAxe(document.body)).violations).toEqual([])
    await dialogClose.click()
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await stockDialogRtl.unmount()

    const customDialogRtl = await render(
      <AdaptiveDialog defaultOpen responsive={{ base: "dialog" }}>
        <AdaptiveDialogContent
          closeIcon={<span data-custom-dialog-close-icon="">✕</span>}
        >
          <AdaptiveDialogHeader className="pe-8">
            <AdaptiveDialogTitle>حوار مخصص</AdaptiveDialogTitle>
          </AdaptiveDialogHeader>
        </AdaptiveDialogContent>
      </AdaptiveDialog>,
    )
    await waitForSettledOpacity('[data-slot="dialog-content"]')
    const customDialogEl = document.querySelector<HTMLElement>(
      '[data-slot="dialog-content"]',
    )!
    const customDialogClose = customDialogEl.querySelector<HTMLElement>(
      ':scope > [data-slot="dialog-close"]',
    )!
    expect(
      customDialogClose.querySelector("[data-custom-dialog-close-icon]"),
    ).not.toBeNull()
    expect(
      customDialogClose.getBoundingClientRect().left -
        customDialogEl.getBoundingClientRect().left,
    ).toBeLessThanOrEqual(14)
    await customDialogClose.click()
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await customDialogRtl.unmount()

    // 5. AdaptiveInspector "panel" in RTL
    const inspectorRtl = await render(
      <AdaptiveInspector defaultOpen responsive={{ base: "panel" }}>
        <AdaptiveInspectorContent>
          <AdaptiveInspectorHeader>
            <AdaptiveInspectorTitle>تفاصيل العنصر</AdaptiveInspectorTitle>
          </AdaptiveInspectorHeader>
          <AdaptiveInspectorBody>
            <p>بيانات العنصر</p>
          </AdaptiveInspectorBody>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )
    const panelEl = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-inspector-panel"]',
    )!
    const panelClose = panelEl.querySelector<HTMLElement>(
      '[data-slot="adaptive-inspector-close"]',
    )!
    const panelTitle = panelEl.querySelector<HTMLElement>(
      '[data-slot="adaptive-inspector-title"]',
    )!
    expect(
      panelClose.getBoundingClientRect().left -
        panelEl.getBoundingClientRect().left,
    ).toBeLessThanOrEqual(20)
    expect(panelTitle.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      panelClose.getBoundingClientRect().right,
    )
    expect((await runAxe(document.body)).violations).toEqual([])
    await panelClose.click()
    await expect
      .element(page.getByRole("complementary"))
      .not.toBeInTheDocument()
    await inspectorRtl.unmount()
  })

  it("applies custom closeIcon, innerClassName, unstructured Drawer gap-4, Sheet PopoverBody, and Drawer FiltersHeader clearance", async () => {
    const customIcon = <span data-custom-close-icon="">×</span>

    // 1. Custom closeIcon across AdaptiveDialog (dialog, drawer, sheet) and AdaptiveInspector (panel, drawer, sheet)
    await page.viewport(1200, 800)
    const dialogIconView = await render(
      <AdaptiveDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <AdaptiveDialogContent
          showCloseButton={{ dialog: true, drawer: true, sheet: true }}
          closeIcon={customIcon}
        >
          <AdaptiveDialogHeader>
            <AdaptiveDialogTitle>Custom icon dialog</AdaptiveDialogTitle>
          </AdaptiveDialogHeader>
        </AdaptiveDialogContent>
      </AdaptiveDialog>,
    )
    expect(
      document.querySelector(
        '[data-slot="dialog-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()

    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Custom icon dialog" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(
      document.querySelector(
        '[data-slot="sheet-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()

    await page.viewport(390, 844)
    await waitForDrawerPopupSettled()
    expect(
      document.querySelector(
        '[data-slot="drawer-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()
    await dialogIconView.unmount()

    await page.viewport(1200, 800)
    const inspectorIconView = await render(
      <AdaptiveInspector
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "panel" }}
        sheetSurface={sheetSurface}
      >
        <AdaptiveInspectorContent
          showCloseButton={{ panel: true, drawer: true, sheet: true }}
          closeIcon={customIcon}
        >
          <AdaptiveInspectorHeader>
            <AdaptiveInspectorTitle>
              Custom icon inspector
            </AdaptiveInspectorTitle>
          </AdaptiveInspectorHeader>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )
    expect(
      document.querySelector(
        '[data-slot="adaptive-inspector-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()

    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Custom icon inspector" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(
      document.querySelector(
        '[data-slot="sheet-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()

    await page.viewport(390, 844)
    await waitForDrawerPopupSettled()
    expect(
      document.querySelector(
        '[data-slot="drawer-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()
    await inspectorIconView.unmount()

    // 2. innerClassName cascade overrides on AdaptiveAlertDialog (Drawer + Sheet, ignored on alert-dialog)
    await page.viewport(390, 844)
    const alertInnerView = await render(
      <AdaptiveAlertDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "alert-dialog" }}
      >
        <AdaptiveAlertDialogContent innerClassName="gap-8 px-6">
          <AdaptiveAlertDialogHeader>
            <AdaptiveAlertDialogTitle>
              Alert innerClassName
            </AdaptiveAlertDialogTitle>
            <AdaptiveAlertDialogDescription>
              Verifies innerClassName forwarding.
            </AdaptiveAlertDialogDescription>
          </AdaptiveAlertDialogHeader>
          <AdaptiveAlertDialogFooter>
            <AdaptiveAlertDialogCancel>Cancel</AdaptiveAlertDialogCancel>
            <AdaptiveAlertDialogAction>Confirm</AdaptiveAlertDialogAction>
          </AdaptiveAlertDialogFooter>
        </AdaptiveAlertDialogContent>
      </AdaptiveAlertDialog>,
    )
    await waitForDrawerPopupSettled()
    const alertDrawerInner = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-alert-dialog-inner"]',
    )!
    expect(parsePx(getComputedStyle(alertDrawerInner).rowGap)).toBe(32)
    expect(parsePx(getComputedStyle(alertDrawerInner).paddingLeft)).toBe(24)

    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("alertdialog", { name: "Alert innerClassName" }))
      .toHaveAttribute("data-surface", "sheet")
    const alertSheetInner = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-alert-dialog-inner"]',
    )!
    expect(parsePx(getComputedStyle(alertSheetInner).rowGap)).toBe(32)
    expect(parsePx(getComputedStyle(alertSheetInner).paddingLeft)).toBe(24)

    await page.viewport(1200, 800)
    const alertNative = page.getByRole("alertdialog", {
      name: "Alert innerClassName",
    })
    await expect
      .element(alertNative)
      .toHaveAttribute("data-surface", "alert-dialog")
    expect(
      document.querySelector('[data-slot="adaptive-alert-dialog-inner"]'),
    ).toBeNull()
    await alertInnerView.unmount()

    // 3. AdaptiveSheet unstructured Drawer 16px gap, innerClassName="gap-0" override, and unchanged structured Body spacing
    await page.viewport(390, 844)
    const sheetUnstructured = await render(
      <AdaptiveSheet defaultOpen responsive={{ base: "drawer" }}>
        <AdaptiveSheetContent aria-label="Unstructured sheet drawer">
          <div>Row A</div>
          <div>Row B</div>
        </AdaptiveSheetContent>
      </AdaptiveSheet>,
    )
    await waitForDrawerPopupSettled()
    const unstructuredInner = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-sheet-inner"]',
    )!
    expect(parsePx(getComputedStyle(unstructuredInner).rowGap)).toBe(16)
    await sheetUnstructured.unmount()

    const sheetUnstructuredOverride = await render(
      <AdaptiveSheet defaultOpen responsive={{ base: "drawer" }}>
        <AdaptiveSheetContent
          aria-label="Unstructured sheet drawer override"
          innerClassName="gap-0"
        >
          <div>Row A</div>
          <div>Row B</div>
        </AdaptiveSheetContent>
      </AdaptiveSheet>,
    )
    await waitForDrawerPopupSettled()
    const overriddenInner = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-sheet-inner"]',
    )!
    expect(parsePx(getComputedStyle(overriddenInner).rowGap)).toBe(0)
    await sheetUnstructuredOverride.unmount()

    const sheetStructured = await render(
      <AdaptiveSheet defaultOpen responsive={{ base: "drawer" }}>
        <AdaptiveSheetContent>
          <AdaptiveSheetHeader>
            <AdaptiveSheetTitle>Structured sheet drawer</AdaptiveSheetTitle>
          </AdaptiveSheetHeader>
          <AdaptiveSheetBody>
            <p>Structured body</p>
          </AdaptiveSheetBody>
          <AdaptiveSheetFooter>
            <Button type="button">Done</Button>
          </AdaptiveSheetFooter>
        </AdaptiveSheetContent>
      </AdaptiveSheet>,
    )
    await waitForDrawerPopupSettled()
    const structuredInner = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-sheet-inner"]',
    )!
    // Structured AdaptiveSheetBody turns off the :not(:has([data-responsive-overlay-body])) gap-4 fallback
    expect(getComputedStyle(structuredInner).rowGap).toBe("normal")
    const structuredHeader = structuredInner.querySelector<HTMLElement>(
      '[data-slot="drawer-header"]',
    )!
    const structuredBody = structuredInner.querySelector<HTMLElement>(
      '[data-slot="adaptive-sheet-body"]',
    )!
    const structuredBodyText = structuredBody.querySelector("p")!
    // Unchanged 16px header-to-body spacing (DrawerHeader pb-0/p-4 + AdaptiveSheetBody py-4)
    expect(
      Math.round(
        structuredBodyText.getBoundingClientRect().top -
          structuredHeader.getBoundingClientRect().bottom,
      ),
    ).toBe(16)
    await sheetStructured.unmount()

    // 4. Adapted Sheet AdaptivePopoverBody geometry vs Drawer px-4 py-4
    await page.viewport(720, 800)
    const popoverBodyView = await render(
      <AdaptivePopover
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet" }}
      >
        <AdaptivePopoverContent closeIcon={customIcon}>
          <AdaptivePopoverHeader>
            <AdaptivePopoverTitle>Popover body spacing</AdaptivePopoverTitle>
          </AdaptivePopoverHeader>
          <AdaptivePopoverBody>
            <p>Aligned body</p>
          </AdaptivePopoverBody>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )
    await waitForSettledOpacity('[data-slot="sheet-content"]')
    const popoverSheetInner = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-popover-inner"]',
    )!
    const popoverSheetBody = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-popover-body"]',
    )!
    expect(parsePx(getComputedStyle(popoverSheetInner).rowGap)).toBe(16)
    // Matches AdaptiveDialogBody & AdaptiveSheetBody on Sheet:
    // -my-1 px-4 py-1 first:mt-0 first:pt-4 last:mb-0 last:pb-4 (here header precedes, body is last-child)
    const sheetBodyStyle = getComputedStyle(popoverSheetBody)
    expect(parsePx(sheetBodyStyle.marginTop)).toBe(-4)
    expect(parsePx(sheetBodyStyle.paddingTop)).toBe(4)
    expect(parsePx(sheetBodyStyle.marginBottom)).toBe(0)
    expect(parsePx(sheetBodyStyle.paddingBottom)).toBe(16)
    expect(
      document.querySelector(
        '[data-slot="sheet-close"] [data-custom-close-icon]',
      ),
    ).not.toBeNull()

    await page.viewport(390, 844)
    await waitForDrawerPopupSettled()
    const popoverDrawerBody = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-popover-body"]',
    )!
    const drawerBodyStyle = getComputedStyle(popoverDrawerBody)
    expect(parsePx(drawerBodyStyle.paddingTop)).toBe(16)
    expect(parsePx(drawerBodyStyle.paddingBottom)).toBe(16)
    expect(parsePx(drawerBodyStyle.paddingLeft)).toBe(16)
    await popoverBodyView.unmount()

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
