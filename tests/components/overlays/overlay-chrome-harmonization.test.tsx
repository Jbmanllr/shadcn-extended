import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page } from "vitest/browser"

import { sheetSurface } from "@/components/ui/sheet-surface"
import { Button } from "@/components/ui/button"
import {
  SysthemeAlertDialog,
  SysthemeAlertDialogAction,
  SysthemeAlertDialogCancel,
  SysthemeAlertDialogContent,
  SysthemeAlertDialogDescription,
  SysthemeAlertDialogFooter,
  SysthemeAlertDialogHeader,
  SysthemeAlertDialogTitle,
} from "@/components/ui/systheme-alert-dialog"
import {
  SysthemeCommandInput,
  SysthemeCommandItem,
  SysthemeCommandList,
} from "@/components/ui/systheme-command"
import {
  SysthemeCommandDialog,
  SysthemeCommandDialogContent,
} from "@/components/ui/systheme-command-dialog"
import {
  SysthemeDialog,
  SysthemeDialogContent,
  SysthemeDialogDescription,
  SysthemeDialogFooter,
  SysthemeDialogHeader,
  SysthemeDialogTitle,
} from "@/components/ui/systheme-dialog"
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
  SysthemeFiltersContent,
  SysthemeFiltersHeader,
  SysthemeFiltersItem,
  SysthemeFiltersList,
  SysthemeFiltersTitle,
} from "@/components/ui/systheme-filters"
import {
  SysthemeHoverCard,
  SysthemeHoverCardContent,
  SysthemeHoverCardHeader,
  SysthemeHoverCardTitle,
  SysthemeHoverCardTrigger,
} from "@/components/ui/systheme-hover-card"
import {
  SysthemeInspector,
  SysthemeInspectorBody,
  SysthemeInspectorContent,
  SysthemeInspectorHeader,
  SysthemeInspectorTitle,
} from "@/components/ui/systheme-inspector"
import {
  SysthemePopover,
  SysthemePopoverBody,
  SysthemePopoverContent,
  SysthemePopoverHeader,
  SysthemePopoverTitle,
  SysthemePopoverTrigger,
} from "@/components/ui/systheme-popover"
import {
  SysthemeSheet,
  SysthemeSheetBody,
  SysthemeSheetContent,
  SysthemeSheetFooter,
  SysthemeSheetHeader,
  SysthemeSheetTitle,
} from "@/components/ui/systheme-sheet"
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
      <SysthemePopover
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet" }}
      >
        <SysthemePopoverTrigger render={<Button variant="outline" />}>
          Open Popover
        </SysthemePopoverTrigger>
        <SysthemePopoverContent aria-label="Default popover drawer">
          <p>Popover body</p>
        </SysthemePopoverContent>
      </SysthemePopover>,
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
      <SysthemeHoverCard
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet" }}
      >
        <SysthemeHoverCardTrigger>Hover trigger</SysthemeHoverCardTrigger>
        <SysthemeHoverCardContent>
          <SysthemeHoverCardHeader>
            <SysthemeHoverCardTitle>Hover details</SysthemeHoverCardTitle>
          </SysthemeHoverCardHeader>
          <p>Hover card body</p>
        </SysthemeHoverCardContent>
      </SysthemeHoverCard>,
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
      <SysthemeFacetedFilter
        defaultOpen
        title="Status"
        items={FACET_ITEMS}
        responsive={{ base: "drawer", sm: "sheet" }}
        sheetSurface={sheetSurface}
      >
        <SysthemeFacetedFilterTrigger />
        <SysthemeFacetedFilterContent>
          <SysthemeFacetedFilterList>
            {(item) => (
              <SysthemeFacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </SysthemeFacetedFilterItem>
            )}
          </SysthemeFacetedFilterList>
        </SysthemeFacetedFilterContent>
      </SysthemeFacetedFilter>,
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
      <SysthemeCommandDialog
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
        sheetSurface={sheetSurface}
      >
        <SysthemeCommandDialogContent>
          <SysthemeCommandInput placeholder="Search..." />
          <SysthemeCommandList>
            <SysthemeCommandItem value="open">Open</SysthemeCommandItem>
          </SysthemeCommandList>
        </SysthemeCommandDialogContent>
      </SysthemeCommandDialog>,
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
      <SysthemeDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <SysthemeDialogContent showCloseButton={{ drawer: true, sheet: false }}>
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>Opt-in Drawer Close</SysthemeDialogTitle>
          </SysthemeDialogHeader>
          <p data-body-item="">Content paragraph</p>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    const drawerPopup = await waitForDrawerPopupSettled()
    const drawerInner = drawerPopup.querySelector<HTMLElement>(
      '[data-slot="systheme-dialog-inner"]',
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

    // 3. SysthemeSheet per-Surface map { sheet: false, drawer: true } and sibling placement
    await page.viewport(390, 844)
    const optInSheet = await render(
      <SysthemeSheet defaultOpen responsive={{ base: "drawer", md: "sheet" }}>
        <SysthemeSheetContent showCloseButton={{ drawer: true, sheet: false }}>
          <SysthemeSheetHeader>
            <SysthemeSheetTitle>Mapped Sheet</SysthemeSheetTitle>
          </SysthemeSheetHeader>
          <p>Sheet content</p>
        </SysthemeSheetContent>
      </SysthemeSheet>,
    )
    const sheetDrawerPopup = await waitForDrawerPopupSettled()
    const sheetDrawerInner = sheetDrawerPopup.querySelector<HTMLElement>(
      '[data-slot="systheme-sheet-inner"]',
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
      <SysthemePopover
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet" }}
      >
        <SysthemePopoverContent
          showCloseButton={false}
          aria-label="No close popover"
        >
          <p>No close</p>
        </SysthemePopoverContent>
      </SysthemePopover>,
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
        <SysthemeFilters<SimpleFilters>
          open={open}
          onOpenChange={setOpen}
          defaultValue={{ status: [] }}
          responsive={{ base: "drawer", lg: "bar" }}
        >
          <SysthemeFiltersContent showCloseButton={{ drawer: true }}>
            <SysthemeFiltersHeader>
              <div className="flex items-center justify-between gap-2">
                <SysthemeFiltersTitle>Filters</SysthemeFiltersTitle>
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
            </SysthemeFiltersHeader>
            <SysthemeFiltersList>
              <SysthemeFiltersItem<SimpleFilters, "status">
                name="status"
                title="Status"
              >
                <span>Status options</span>
              </SysthemeFiltersItem>
            </SysthemeFiltersList>
          </SysthemeFiltersContent>
        </SysthemeFilters>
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
      <SysthemeSheet defaultOpen modal={false} responsive={{ base: "sheet" }}>
        <SysthemeSheetContent>
          <SysthemeSheetHeader>
            <SysthemeSheetTitle>Coarse gated sheet</SysthemeSheetTitle>
          </SysthemeSheetHeader>
          <p>Sheet content</p>
        </SysthemeSheetContent>
      </SysthemeSheet>,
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
      <SysthemeDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "sheet" }}
      >
        <SysthemeDialogContent>
          <SysthemeDialogHeader className="pe-12">
            <SysthemeDialogTitle>
              عنوان اللوحة الجانبية الطويل جداً
            </SysthemeDialogTitle>
          </SysthemeDialogHeader>
          <SysthemeDialogFooter showCloseButton />
        </SysthemeDialogContent>
      </SysthemeDialog>,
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
      <SysthemeSheet defaultOpen modal={false} responsive={{ base: "sheet" }}>
        <SysthemeSheetContent>
          <SysthemeSheetHeader className="pe-12">
            <SysthemeSheetTitle>لوحة غير مشروطة</SysthemeSheetTitle>
          </SysthemeSheetHeader>
          <p>محتوى</p>
        </SysthemeSheetContent>
      </SysthemeSheet>,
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
      <SysthemeFilters<SimpleFilters>
        defaultOpen
        defaultValue={{ status: [] }}
        responsive={{ base: "drawer-bottom" }}
      >
        <SysthemeFiltersContent showCloseButton={{ drawer: true }}>
          <SysthemeFiltersHeader>
            <SysthemeFiltersTitle>عوامل التصفية</SysthemeFiltersTitle>
          </SysthemeFiltersHeader>
          <SysthemeFiltersList>
            <SysthemeFiltersItem<SimpleFilters, "status">
              name="status"
              title="الحالة"
            >
              <span>خيارات</span>
            </SysthemeFiltersItem>
          </SysthemeFiltersList>
        </SysthemeFiltersContent>
      </SysthemeFilters>,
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
      <SysthemeSheet defaultOpen responsive={{ base: "drawer-left" }}>
        <SysthemeSheetContent showCloseButton={{ drawer: true }}>
          <SysthemeSheetHeader className="pe-12">
            <SysthemeSheetTitle>درج جانبي</SysthemeSheetTitle>
          </SysthemeSheetHeader>
          <p>محتوى</p>
        </SysthemeSheetContent>
      </SysthemeSheet>,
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

    // 4. SysthemeDialog Native Surface ("dialog"): stock DialogContent RTL flip + custom closeIcon RTL end-2
    await page.viewport(1200, 800)
    const stockDialogRtl = await render(
      <SysthemeDialog defaultOpen responsive={{ base: "dialog" }}>
        <SysthemeDialogContent>
          <SysthemeDialogHeader className="pe-8">
            <SysthemeDialogTitle>تعديل الملف الشخصي</SysthemeDialogTitle>
            <SysthemeDialogDescription>
              قم بتحديث بياناتك.
            </SysthemeDialogDescription>
          </SysthemeDialogHeader>
          <SysthemeDialogFooter showCloseButton />
        </SysthemeDialogContent>
      </SysthemeDialog>,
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
      <SysthemeDialog defaultOpen responsive={{ base: "dialog" }}>
        <SysthemeDialogContent
          closeIcon={<span data-custom-dialog-close-icon="">✕</span>}
        >
          <SysthemeDialogHeader className="pe-8">
            <SysthemeDialogTitle>حوار مخصص</SysthemeDialogTitle>
          </SysthemeDialogHeader>
        </SysthemeDialogContent>
      </SysthemeDialog>,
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

    // 5. SysthemeInspector "panel" in RTL
    const inspectorRtl = await render(
      <SysthemeInspector defaultOpen responsive={{ base: "panel" }}>
        <SysthemeInspectorContent>
          <SysthemeInspectorHeader>
            <SysthemeInspectorTitle>تفاصيل العنصر</SysthemeInspectorTitle>
          </SysthemeInspectorHeader>
          <SysthemeInspectorBody>
            <p>بيانات العنصر</p>
          </SysthemeInspectorBody>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )
    const panelEl = document.querySelector<HTMLElement>(
      '[data-slot="systheme-inspector-panel"]',
    )!
    const panelClose = panelEl.querySelector<HTMLElement>(
      '[data-slot="systheme-inspector-close"]',
    )!
    const panelTitle = panelEl.querySelector<HTMLElement>(
      '[data-slot="systheme-inspector-title"]',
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

    // 1. Custom closeIcon across SysthemeDialog (dialog, drawer, sheet) and SysthemeInspector (panel, drawer, sheet)
    await page.viewport(1200, 800)
    const dialogIconView = await render(
      <SysthemeDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <SysthemeDialogContent
          showCloseButton={{ dialog: true, drawer: true, sheet: true }}
          closeIcon={customIcon}
        >
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>Custom icon dialog</SysthemeDialogTitle>
          </SysthemeDialogHeader>
        </SysthemeDialogContent>
      </SysthemeDialog>,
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
      <SysthemeInspector
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "panel" }}
        sheetSurface={sheetSurface}
      >
        <SysthemeInspectorContent
          showCloseButton={{ panel: true, drawer: true, sheet: true }}
          closeIcon={customIcon}
        >
          <SysthemeInspectorHeader>
            <SysthemeInspectorTitle>
              Custom icon inspector
            </SysthemeInspectorTitle>
          </SysthemeInspectorHeader>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )
    expect(
      document.querySelector(
        '[data-slot="systheme-inspector-close"] [data-custom-close-icon]',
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

    // 2. innerClassName cascade overrides on SysthemeAlertDialog (Drawer + Sheet, ignored on alert-dialog)
    await page.viewport(390, 844)
    const alertInnerView = await render(
      <SysthemeAlertDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "alert-dialog" }}
      >
        <SysthemeAlertDialogContent innerClassName="gap-8 px-6">
          <SysthemeAlertDialogHeader>
            <SysthemeAlertDialogTitle>
              Alert innerClassName
            </SysthemeAlertDialogTitle>
            <SysthemeAlertDialogDescription>
              Verifies innerClassName forwarding.
            </SysthemeAlertDialogDescription>
          </SysthemeAlertDialogHeader>
          <SysthemeAlertDialogFooter>
            <SysthemeAlertDialogCancel>Cancel</SysthemeAlertDialogCancel>
            <SysthemeAlertDialogAction>Confirm</SysthemeAlertDialogAction>
          </SysthemeAlertDialogFooter>
        </SysthemeAlertDialogContent>
      </SysthemeAlertDialog>,
    )
    await waitForDrawerPopupSettled()
    const alertDrawerInner = document.querySelector<HTMLElement>(
      '[data-slot="systheme-alert-dialog-inner"]',
    )!
    expect(parsePx(getComputedStyle(alertDrawerInner).rowGap)).toBe(32)
    expect(parsePx(getComputedStyle(alertDrawerInner).paddingLeft)).toBe(24)

    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("alertdialog", { name: "Alert innerClassName" }))
      .toHaveAttribute("data-surface", "sheet")
    const alertSheetInner = document.querySelector<HTMLElement>(
      '[data-slot="systheme-alert-dialog-inner"]',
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
      document.querySelector('[data-slot="systheme-alert-dialog-inner"]'),
    ).toBeNull()
    await alertInnerView.unmount()

    // 3. SysthemeSheet unstructured Drawer 16px gap, innerClassName="gap-0" override, and unchanged structured Body spacing
    await page.viewport(390, 844)
    const sheetUnstructured = await render(
      <SysthemeSheet defaultOpen responsive={{ base: "drawer" }}>
        <SysthemeSheetContent aria-label="Unstructured sheet drawer">
          <div>Row A</div>
          <div>Row B</div>
        </SysthemeSheetContent>
      </SysthemeSheet>,
    )
    await waitForDrawerPopupSettled()
    const unstructuredInner = document.querySelector<HTMLElement>(
      '[data-slot="systheme-sheet-inner"]',
    )!
    expect(parsePx(getComputedStyle(unstructuredInner).rowGap)).toBe(16)
    await sheetUnstructured.unmount()

    const sheetUnstructuredOverride = await render(
      <SysthemeSheet defaultOpen responsive={{ base: "drawer" }}>
        <SysthemeSheetContent
          aria-label="Unstructured sheet drawer override"
          innerClassName="gap-0"
        >
          <div>Row A</div>
          <div>Row B</div>
        </SysthemeSheetContent>
      </SysthemeSheet>,
    )
    await waitForDrawerPopupSettled()
    const overriddenInner = document.querySelector<HTMLElement>(
      '[data-slot="systheme-sheet-inner"]',
    )!
    expect(parsePx(getComputedStyle(overriddenInner).rowGap)).toBe(0)
    await sheetUnstructuredOverride.unmount()

    const sheetStructured = await render(
      <SysthemeSheet defaultOpen responsive={{ base: "drawer" }}>
        <SysthemeSheetContent>
          <SysthemeSheetHeader>
            <SysthemeSheetTitle>Structured sheet drawer</SysthemeSheetTitle>
          </SysthemeSheetHeader>
          <SysthemeSheetBody>
            <p>Structured body</p>
          </SysthemeSheetBody>
          <SysthemeSheetFooter>
            <Button type="button">Done</Button>
          </SysthemeSheetFooter>
        </SysthemeSheetContent>
      </SysthemeSheet>,
    )
    await waitForDrawerPopupSettled()
    const structuredInner = document.querySelector<HTMLElement>(
      '[data-slot="systheme-sheet-inner"]',
    )!
    // Structured SysthemeSheetBody turns off the :not(:has([data-responsive-overlay-body])) gap-4 fallback
    expect(getComputedStyle(structuredInner).rowGap).toBe("normal")
    const structuredHeader = structuredInner.querySelector<HTMLElement>(
      '[data-slot="drawer-header"]',
    )!
    const structuredBody = structuredInner.querySelector<HTMLElement>(
      '[data-slot="systheme-sheet-body"]',
    )!
    const structuredBodyText = structuredBody.querySelector("p")!
    // Unchanged 16px header-to-body spacing (DrawerHeader pb-0/p-4 + SysthemeSheetBody py-4)
    expect(
      Math.round(
        structuredBodyText.getBoundingClientRect().top -
          structuredHeader.getBoundingClientRect().bottom,
      ),
    ).toBe(16)
    await sheetStructured.unmount()

    // 4. Adapted Sheet SysthemePopoverBody geometry vs Drawer px-4 py-4
    await page.viewport(720, 800)
    const popoverBodyView = await render(
      <SysthemePopover
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet" }}
      >
        <SysthemePopoverContent closeIcon={customIcon}>
          <SysthemePopoverHeader>
            <SysthemePopoverTitle>Popover body spacing</SysthemePopoverTitle>
          </SysthemePopoverHeader>
          <SysthemePopoverBody>
            <p>Aligned body</p>
          </SysthemePopoverBody>
        </SysthemePopoverContent>
      </SysthemePopover>,
    )
    await waitForSettledOpacity('[data-slot="sheet-content"]')
    const popoverSheetInner = document.querySelector<HTMLElement>(
      '[data-slot="systheme-popover-inner"]',
    )!
    const popoverSheetBody = document.querySelector<HTMLElement>(
      '[data-slot="systheme-popover-body"]',
    )!
    expect(parsePx(getComputedStyle(popoverSheetInner).rowGap)).toBe(16)
    // Matches SysthemeDialogBody & SysthemeSheetBody on Sheet:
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
      '[data-slot="systheme-popover-body"]',
    )!
    const drawerBodyStyle = getComputedStyle(popoverDrawerBody)
    expect(parsePx(drawerBodyStyle.paddingTop)).toBe(16)
    expect(parsePx(drawerBodyStyle.paddingBottom)).toBe(16)
    expect(parsePx(drawerBodyStyle.paddingLeft)).toBe(16)
    await popoverBodyView.unmount()

    // 5. SysthemeFiltersHeader pe-12 clearance on opt-in Drawer + innerClassName forwarding + omitted default
    await page.viewport(390, 844)
    const filtersDefault = await render(
      <SysthemeFilters<SimpleFilters>
        defaultOpen
        defaultValue={{ status: [] }}
        responsive={{ base: "drawer", lg: "bar" }}
      >
        <SysthemeFiltersContent innerClassName="px-2">
          <SysthemeFiltersHeader>
            <SysthemeFiltersTitle>Default Filters</SysthemeFiltersTitle>
          </SysthemeFiltersHeader>
          <SysthemeFiltersList>
            <SysthemeFiltersItem<SimpleFilters, "status">
              name="status"
              title="Status"
            >
              <span>Status body</span>
            </SysthemeFiltersItem>
          </SysthemeFiltersList>
        </SysthemeFiltersContent>
      </SysthemeFilters>,
    )
    await waitForDrawerPopupSettled()
    const defaultFiltersInner = document.querySelector<HTMLElement>(
      '[data-slot="systheme-filters-inner"]',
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
      <SysthemeFilters<SimpleFilters>
        defaultOpen
        defaultValue={{ status: [] }}
        responsive={{ base: "drawer", lg: "bar" }}
      >
        <SysthemeFiltersContent
          showCloseButton={{ drawer: true }}
          closeIcon={customIcon}
        >
          <SysthemeFiltersHeader>
            <SysthemeFiltersTitle>Opt-in Filters</SysthemeFiltersTitle>
          </SysthemeFiltersHeader>
          <SysthemeFiltersList>
            <SysthemeFiltersItem<SimpleFilters, "status">
              name="status"
              title="Status"
            >
              <span>Status body</span>
            </SysthemeFiltersItem>
          </SysthemeFiltersList>
        </SysthemeFiltersContent>
      </SysthemeFilters>,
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

    // Consumer className="pe-4" overrides SysthemeFiltersHeader's pe-12 via cn() on both opt-in Drawer and Sheet
    for (const surface of ["drawer", "sheet"] as const) {
      const overrideView = await render(
        <SysthemeFilters<SimpleFilters>
          defaultOpen
          defaultValue={{ status: [] }}
          responsive={{ base: surface, lg: "bar" }}
          sheetSurface={sheetFiltersSurface}
        >
          <SysthemeFiltersContent
            showCloseButton={surface === "drawer" ? { drawer: true } : true}
          >
            <SysthemeFiltersHeader className="pe-4">
              <SysthemeFiltersTitle>Custom Padding</SysthemeFiltersTitle>
            </SysthemeFiltersHeader>
            <SysthemeFiltersList>
              <SysthemeFiltersItem<SimpleFilters, "status">
                name="status"
                title="Status"
              >
                <span>Status body</span>
              </SysthemeFiltersItem>
            </SysthemeFiltersList>
          </SysthemeFiltersContent>
        </SysthemeFilters>,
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
