import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { Adaptive } from "@/components/ui/adaptive"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  MenuCheckboxItem,
  MenuItem,
  MenuList,
  MenuRadioGroup,
  MenuRadioItem,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
} from "@/components/ui/menu-list"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveActionBar,
  AdaptiveActionBarAction,
  AdaptiveActionBarContent,
  AdaptiveActionBarDescription,
  AdaptiveActionBarTitle,
} from "@/components/ui/adaptive-action-bar"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"
import { runPortalAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  emulateSafeAreaInsets,
  nextFrames,
  parsePx,
  resetEmulation,
  supportsCdp,
  waitForSettledOpacity,
} from "../../setup/browser-helpers"

afterEach(async () => {
  document.documentElement.dir = "ltr"
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("Residual P2 accessibility & layout hardening (#203)", () => {
  it("keeps desktop DropdownMenu items compact, expands MenuList items inside Adaptive Drawer to >= 44px, and hides shortcuts under any-hover:none", async () => {
    function AdaptiveMenuListFixture() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dropdown",
        responsive: { base: "drawer", md: "dropdown" },
        defaultOpen: true,
      })
      const drilldown = useDrilldown<string>({ defaultView: "root" })

      const items = (
        <>
          <MenuItem>
            Edit
            <MenuShortcut data-testid="p2-menu-shortcut">⌘E</MenuShortcut>
          </MenuItem>
          <MenuCheckboxItem defaultChecked>Pin item</MenuCheckboxItem>
          <MenuRadioGroup defaultValue="a">
            <MenuRadioItem value="a">Alpha</MenuRadioItem>
          </MenuRadioGroup>
          <MenuSub id="share" label="Share">
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Copy link</MenuItem>
            </MenuSubContent>
          </MenuSub>
        </>
      )

      return (
        <div className="p-8">
          <Adaptive
            overlay={overlay}
            base={
              <Drawer
                {...drilldown.bindOverlay(overlay.root)}
                swipeDirection={overlay.drawerSwipeDirection}
              >
                <DrawerTrigger
                  {...overlay.trigger}
                  render={<Button variant="outline" />}
                >
                  Menu
                </DrawerTrigger>
                <DrawerContent {...overlay.content}>
                  <DrawerHeader>
                    <DrawerTitle>Menu Actions</DrawerTitle>
                  </DrawerHeader>
                  <div className="p-3 pt-2">
                    <MenuList drilldown={drilldown} onClose={overlay.close}>
                      {items}
                    </MenuList>
                  </div>
                </DrawerContent>
              </Drawer>
            }
            md={
              <DropdownMenu {...overlay.root} modal={overlay.modal === true}>
                <DropdownMenuTrigger
                  {...overlay.trigger}
                  render={<Button variant="outline" />}
                >
                  Menu
                </DropdownMenuTrigger>
                <DropdownMenuContent {...overlay.content}>
                  {items}
                </DropdownMenuContent>
              </DropdownMenu>
            }
          />
        </div>
      )
    }

    // 1. Desktop fine pointer (1200x800): compact DropdownMenu item heights (< 44px)
    await emulateFineDesktop(1200, 800)
    const view = await render(<AdaptiveMenuListFixture />)

    await expect
      .element(page.getByRole("menuitem", { name: /Edit/ }))
      .toBeVisible()

    const desktopEdit = page
      .getByRole("menuitem", { name: /Edit/ })
      .element() as HTMLElement
    const desktopCheckbox = page
      .getByRole("menuitemcheckbox", { name: "Pin item" })
      .element() as HTMLElement
    const desktopRadio = page
      .getByRole("menuitemradio", { name: "Alpha" })
      .element() as HTMLElement
    const desktopSub = page
      .getByRole("menuitem", { name: "Share" })
      .element() as HTMLElement

    expect(desktopEdit.getBoundingClientRect().height).toBeLessThan(44)
    expect(desktopCheckbox.getBoundingClientRect().height).toBeLessThan(44)
    expect(desktopRadio.getBoundingClientRect().height).toBeLessThan(44)
    expect(desktopSub.getBoundingClientRect().height).toBeLessThan(44)

    // 2. Mobile coarse touch (390x844): Adaptive swaps to Drawer + MenuList with >= 44px rows and hidden shortcut on any-hover:none
    if (supportsCdp()) {
      await emulateCoarseTouch(390, 844)
    } else {
      await page.viewport(390, 844)
    }

    await expect
      .element(page.getByRole("dialog", { name: "Menu Actions" }))
      .toBeVisible()

    const mobileEdit = page
      .getByRole("menuitem", { name: /Edit/ })
      .element() as HTMLElement
    const mobileCheckbox = page
      .getByRole("menuitemcheckbox", { name: "Pin item" })
      .element() as HTMLElement
    const mobileRadio = page
      .getByRole("menuitemradio", { name: "Alpha" })
      .element() as HTMLElement
    const mobileSub = page
      .getByRole("menuitem", { name: "Share" })
      .element() as HTMLElement

    expect(mobileEdit.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(
      mobileCheckbox.getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)
    expect(mobileRadio.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44,
    )
    expect(mobileSub.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    if (supportsCdp()) {
      const shortcutEl = page
        .getByTestId("p2-menu-shortcut")
        .element() as HTMLElement
      expect(getComputedStyle(shortcutEl).display).toBe("none")
    }

    expect((await runPortalAxe(document.body)).violations).toEqual([])
    await view.unmount()
  })

  it("preserves lateral Drawer bottom safe-area inset and Sheet pe-12 clearance in LTR and RTL for ActionBar", async () => {
    // 1. Lateral Drawers (left & right): ResponsiveDrawerContentShell owns bottom safe-area inset
    if (supportsCdp()) {
      await page.viewport(390, 844)
      await emulateSafeAreaInsets({ bottom: 34 })

      for (const edge of ["left", "right"] as const) {
        const drawerView = await render(
          <AdaptiveActionBar open responsive={{ base: `drawer-${edge}` }}>
            <AdaptiveActionBarContent>
              <AdaptiveActionBarTitle>Actions</AdaptiveActionBarTitle>
              <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
            </AdaptiveActionBarContent>
          </AdaptiveActionBar>,
        )
        await nextFrames(4)
        const inner = document.querySelector<HTMLElement>(
          '[data-slot="adaptive-action-bar-inner"]',
        )!
        expect(
          parsePx(getComputedStyle(inner).paddingBottom),
        ).toBeGreaterThanOrEqual(34)
        await drawerView.unmount()
      }
      await resetEmulation()
    }

    // 2. Sheet pe-12 clearance (titled & title-less, modal & non-modal, LTR & dir="rtl")
    await page.viewport(1024, 768)
    for (const dir of ["ltr", "rtl"] as const) {
      document.documentElement.dir = dir
      for (const modal of [true, false] as const) {
        for (const titled of [false, true] as const) {
          const onLastAction = vi.fn()
          const view = await render(
            <AdaptiveActionBar
              defaultOpen
              modal={modal}
              responsive={{ base: "sheet-bottom" }}
              sheetSurface={sheetSurface}
            >
              <AdaptiveActionBarContent showCloseButton>
                {titled ? (
                  <>
                    <AdaptiveActionBarTitle>
                      {dir === "rtl"
                        ? "إجراءات التحديد المتعددة"
                        : "Bulk Selection Actions"}
                    </AdaptiveActionBarTitle>
                    <AdaptiveActionBarDescription>
                      {dir === "rtl"
                        ? "تعديل العناصر المحددة"
                        : "Modify selected rows"}
                    </AdaptiveActionBarDescription>
                  </>
                ) : null}
                <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
                <AdaptiveActionBarAction
                  className="ms-auto"
                  onClick={onLastAction}
                >
                  Delete
                </AdaptiveActionBarAction>
              </AdaptiveActionBarContent>
            </AdaptiveActionBar>,
          )

          await waitForSettledOpacity('[data-slot="sheet-content"]')
          const sheetEl = document.querySelector<HTMLElement>(
            '[data-slot="sheet-content"]',
          )!
          const closeBtn = sheetEl.querySelector<HTMLElement>(
            ':scope > [data-slot="sheet-close"]',
          )!
          const closeRect = closeBtn.getBoundingClientRect()

          if (titled) {
            const headerEl = sheetEl.querySelector<HTMLElement>(
              '[data-slot="sheet-header"]',
            )!
            const titleEl = sheetEl.querySelector<HTMLElement>(
              '[data-slot="sheet-title"]',
            )!
            const titleRect = titleEl.getBoundingClientRect()
            // Unmodified host SheetHeader vertical spacing preserved (gap-0.5 = 2px)
            expect(parsePx(getComputedStyle(headerEl).rowGap)).toBe(2)
            if (dir === "ltr") {
              expect(parsePx(getComputedStyle(headerEl).paddingRight)).toBe(48)
              expect(titleRect.right).toBeLessThanOrEqual(closeRect.left + 1)
            } else {
              expect(parsePx(getComputedStyle(headerEl).paddingLeft)).toBe(48)
              expect(titleRect.left).toBeGreaterThanOrEqual(closeRect.right - 1)
            }
          } else {
            const toolbarEl = sheetEl.querySelector<HTMLElement>(
              '[data-slot="adaptive-action-bar-toolbar"]',
            )!
            const lastBtn = page
              .getByRole("button", { name: "Delete" })
              .element() as HTMLElement
            const lastRect = lastBtn.getBoundingClientRect()
            if (dir === "ltr") {
              expect(parsePx(getComputedStyle(toolbarEl).paddingRight)).toBe(48)
              expect(lastRect.right).toBeLessThanOrEqual(closeRect.left + 1)
            } else {
              expect(parsePx(getComputedStyle(toolbarEl).paddingLeft)).toBe(48)
              expect(lastRect.left).toBeGreaterThanOrEqual(closeRect.right - 1)
            }
          }

          // Last toolbar action is clickable and not obscured by corner close button
          await page.getByRole("button", { name: "Delete" }).click()
          expect(onLastAction).toHaveBeenCalledTimes(1)
          expect((await runPortalAxe(document.body)).violations).toEqual([])

          // Corner close button dismisses Sheet
          await closeBtn.click()
          await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
          await view.unmount()
        }
      }
    }
  })
})
