import { useEffect, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { AdaptiveContextMenuDemo } from "../../../registry/shadcn/examples/menus/adaptive-context-menu-demo"
import { Button } from "@/components/ui/button"
import {
  AdaptiveContextMenu,
  AdaptiveContextMenuCheckboxItem,
  AdaptiveContextMenuClose,
  AdaptiveContextMenuContent,
  AdaptiveContextMenuDescription,
  AdaptiveContextMenuFooter,
  AdaptiveContextMenuGroup,
  AdaptiveContextMenuHeader,
  AdaptiveContextMenuItem,
  AdaptiveContextMenuLabel,
  AdaptiveContextMenuMobileTrigger,
  AdaptiveContextMenuPortal,
  AdaptiveContextMenuRadioGroup,
  AdaptiveContextMenuRadioItem,
  AdaptiveContextMenuSeparator,
  AdaptiveContextMenuShortcut,
  AdaptiveContextMenuSub,
  AdaptiveContextMenuSubContent,
  AdaptiveContextMenuSubTrigger,
  AdaptiveContextMenuTitle,
  AdaptiveContextMenuTrigger,
  type AdaptiveContextMenuActions,
  type AdaptiveContextMenuProps,
} from "@/components/ui/adaptive-context-menu"
import { useAdaptiveContextMenuInternalState } from "@/components/ui/adaptive-context-menu-core"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { runPortalAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  withHydratedRoot,
} from "../../setup/browser-helpers"
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"

async function rightClickElement(element: Element): Promise<void> {
  const rect = element.getBoundingClientRect()
  const clientX = Math.round(rect.left + rect.width / 2)
  const clientY = Math.round(rect.top + rect.height / 2)
  element.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      button: 2,
      clientX,
      clientY,
    }),
  )
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("AdaptiveContextMenu in Playwright Chromium", () => {
  it("hydrates SSR renderToString markup cleanly with zero warnings on desktop and mobile", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await emulateFineDesktop(1200, 800)

    const desktopElement = (
      <AdaptiveContextMenu>
        <AdaptiveContextMenuTrigger>
          <div>
            <span>Hydrate desktop row</span>
            <AdaptiveContextMenuMobileTrigger />
          </div>
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent>
          <AdaptiveContextMenuItem>
            Edit
            <AdaptiveContextMenuShortcut>⌘E</AdaptiveContextMenuShortcut>
          </AdaptiveContextMenuItem>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>
    )

    await withHydratedRoot(desktopElement, async ({ container }) => {
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      const desktopMobileBtn = container.querySelector<HTMLElement>(
        '[data-context-menu-part="mobile-trigger"]',
      )
      expect(desktopMobileBtn).not.toBeNull()
      expect(desktopMobileBtn?.getAttribute("data-slot")).toBe(
        "context-menu-mobile-trigger",
      )
      expect(window.getComputedStyle(desktopMobileBtn!).display).toBe("none")

      const desktopTrigger = container.querySelector<HTMLElement>(
        '[data-slot="context-menu-trigger"]',
      )
      expect(desktopTrigger).not.toBeNull()
      await rightClickElement(desktopTrigger!)
      await expect
        .element(page.getByRole("menuitem", { name: /Edit/ }))
        .toBeVisible()
    })

    await emulateCoarseTouch(390, 844)

    const mobileElement = (
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveContextMenu>
          <AdaptiveContextMenuTrigger>
            <div>
              <span>Hydrate mobile row</span>
              <AdaptiveContextMenuMobileTrigger />
            </div>
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
      </ResponsiveProvider>
    )

    await withHydratedRoot(mobileElement, async () => {
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      const mobileBtn = page.getByRole("button", { name: "Open menu" })
      await expect.element(mobileBtn).toBeVisible()
      await mobileBtn.click()
      await expect
        .element(page.getByRole("dialog", { name: "Menu" }))
        .toHaveAttribute("data-surface", "drawer")
    })
  })

  it("enforces 2-stage Breakpoint x Input Capability arbitration without downgrading Stage 1 Drawer/Sheet", async () => {
    await emulateCoarseTouch(1200, 800)
    expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)

    // Stage 1 resolves "context-menu" at 1200px, Stage 2 escalates to default "drawer" on coarse tablet.
    const defaultCoarseView = await render(
      <AdaptiveContextMenu
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveContextMenuTrigger>
          <div>
            <span>Coarse tablet target</span>
            <AdaptiveContextMenuMobileTrigger />
          </div>
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent>
          <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>,
    )

    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="context-menu-trigger"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    await page.getByRole("button", { name: "Open menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "drawer")

    await defaultCoarseView.unmount()

    // Stage 2 respects custom coarseSurface="sheet-left".
    const sheetCoarseView = await render(
      <AdaptiveContextMenu
        responsive={{ base: "drawer", lg: "context-menu" }}
        coarseSurface="sheet-left"
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveContextMenuTrigger>
          <div>
            <span>Coarse tablet sheet target</span>
            <AdaptiveContextMenuMobileTrigger />
          </div>
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent>
          <AdaptiveContextMenuItem>Archive</AdaptiveContextMenuItem>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>,
    )

    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="context-menu-trigger"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")
    expect(
      document
        .querySelector('[data-slot="context-menu-trigger"]')
        ?.getAttribute("data-edge"),
    ).toBe("left")

    await page.getByRole("button", { name: "Open menu" }).click()
    const sheetDialog = page.getByRole("dialog", { name: "Menu" })
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(sheetDialog).toHaveAttribute("data-edge", "left")

    await sheetCoarseView.unmount()

    // Stage 1 Drawer or Sheet is NEVER downgraded even if coarseSurface="context-menu".
    await emulateCoarseTouch(390, 844)
    const noDowngradeView = await render(
      <AdaptiveContextMenu
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
        coarseSurface="context-menu"
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveContextMenuTrigger>
          <div>
            <span>Never downgrade target</span>
            <AdaptiveContextMenuMobileTrigger />
          </div>
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent>
          <AdaptiveContextMenuItem>Keep</AdaptiveContextMenuItem>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>,
    )

    expect(
      document
        .querySelector('[data-slot="context-menu-trigger"]')
        ?.getAttribute("data-surface"),
    ).toBe("drawer")

    await emulateCoarseTouch(700, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="context-menu-trigger"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")

    await noDowngradeView.unmount()
  })

  it("disables long-press on context-menu (> 600ms touchstart), preserves select-auto text selection, and keeps right-click active across all 3 Surfaces", async () => {
    await emulateFineDesktop(1200, 800)

    const view = await render(
      <AdaptiveContextMenu
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
        coarseSurface="context-menu"
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveContextMenuTrigger>
          <div className="p-8">
            <p data-testid="selectable-copy">Selectable invoice text</p>
          </div>
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent>
          <AdaptiveContextMenuItem>Copy ID</AdaptiveContextMenuItem>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>,
    )

    const trigger = document.querySelector<HTMLElement>(
      '[data-slot="context-menu-trigger"]',
    )!
    expect(trigger.getAttribute("data-surface")).toBe("context-menu")
    expect(window.getComputedStyle(trigger).userSelect).toBe("auto")

    // Verify native text selection works inside Trigger.
    const copyEl = document.querySelector<HTMLElement>(
      '[data-testid="selectable-copy"]',
    )!
    const range = document.createRange()
    range.selectNodeContents(copyEl)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    expect(selection?.toString()).toBe("Selectable invoice text")
    selection?.removeAllRanges()

    // Long-press touch (> 600ms) while STAYING on "context-menu" MUST NOT open ContextMenu.
    const rect = trigger.getBoundingClientRect()
    const x = Math.round(rect.left + rect.width / 2)
    const y = Math.round(rect.top + rect.height / 2)
    const session = cdp()
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })
    await nextFrames(2)
    expect(trigger.getAttribute("data-surface")).toBe("context-menu")

    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    })
    await new Promise((resolve) => setTimeout(resolve, 650))
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    })
    await nextFrames(3)

    expect(
      document.querySelector('[data-slot="context-menu-content"]'),
    ).toBeNull()

    // Restore fine pointer and right-click on "context-menu" -> opens native menu at cursor coordinates (not (0, 0)).
    await emulateFineDesktop(1200, 800)
    await rightClickElement(trigger)
    const nativePopup = page.getByRole("menu")
    await expect.element(nativePopup).toBeVisible()
    await expect
      .poll(() => {
        const popupEl = document.querySelector<HTMLElement>(
          '[data-slot="context-menu-content"]',
        )
        if (!popupEl) {
          return 0
        }
        const popupRect = popupEl.getBoundingClientRect()
        return popupRect.left + popupRect.top
      })
      .toBeGreaterThan(20)

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="context-menu-content"]'))
      .toBeNull()

    // Right-click on "sheet" prevents default and opens Sheet Action Sheet.
    await page.viewport(700, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="context-menu-trigger"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")

    const sheetTrigger = document.querySelector<HTMLElement>(
      '[data-slot="context-menu-trigger"]',
    )!
    const sheetContextEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      button: 2,
    })
    sheetTrigger.dispatchEvent(sheetContextEvent)
    expect(sheetContextEvent.defaultPrevented).toBe(true)
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "sheet")

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .toBeNull()

    // Right-click on "drawer" prevents default and opens Drawer Action Sheet.
    await page.viewport(390, 844)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="context-menu-trigger"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    const drawerTrigger = document.querySelector<HTMLElement>(
      '[data-slot="context-menu-trigger"]',
    )!
    const drawerContextEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      button: 2,
    })
    drawerTrigger.dispatchEvent(drawerContextEvent)
    expect(drawerContextEvent.defaultPrevented).toBe(true)
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "drawer")

    await view.unmount()
  })

  it("enforces MobileTrigger >= 44x44px geometry and visibility modes (auto, always, coarse)", async () => {
    await emulateFineDesktop(1200, 800)

    const view = await render(
      <ResponsiveProvider inputCapability="fine">
        <AdaptiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <AdaptiveContextMenuTrigger>
            <AdaptiveContextMenuMobileTrigger
              data-testid="auto-btn"
              aria-label="Auto trigger"
            />
            <AdaptiveContextMenuMobileTrigger
              data-testid="always-btn"
              visibility="always"
              aria-label="Always trigger"
            />
            <AdaptiveContextMenuMobileTrigger
              data-testid="coarse-btn"
              visibility="coarse"
              aria-label="Coarse trigger"
            />
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Item</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
      </ResponsiveProvider>,
    )

    const autoBtn = document.querySelector<HTMLElement>(
      '[data-testid="auto-btn"]',
    )!
    const alwaysBtn = document.querySelector<HTMLElement>(
      '[data-testid="always-btn"]',
    )!
    const coarseBtn = document.querySelector<HTMLElement>(
      '[data-testid="coarse-btn"]',
    )!

    // Fine desktop on "context-menu": auto & coarse hidden via CSS, always visible with >= 44x44px ::after hit area.
    expect(window.getComputedStyle(autoBtn).display).toBe("none")
    expect(window.getComputedStyle(coarseBtn).display).toBe("none")
    expect(window.getComputedStyle(alwaysBtn).display).toBe("inline-flex")
    const alwaysAfter = window.getComputedStyle(alwaysBtn, "::after")
    expect(parseFloat(alwaysAfter.minWidth)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(alwaysAfter.minHeight)).toBeGreaterThanOrEqual(44)

    // Hybrid touch hardware (any-pointer: coarse in Chromium CSS while staying on "context-menu"):
    // auto & coarse become visible via CSS any-pointer-coarse:inline-flex with >= 44x44px ::after hit area.
    await emulateCoarseTouch(1200, 800)
    expect(window.matchMedia("(any-pointer: coarse)").matches).toBe(true)
    expect(autoBtn.getAttribute("data-surface")).toBe("context-menu")
    expect(window.getComputedStyle(autoBtn).display).toBe("inline-flex")
    expect(window.getComputedStyle(coarseBtn).display).toBe("inline-flex")
    const autoHybridAfter = window.getComputedStyle(autoBtn, "::after")
    expect(parseFloat(autoHybridAfter.minWidth)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(autoHybridAfter.minHeight)).toBeGreaterThanOrEqual(44)

    // Narrow fine desktop ("drawer"): auto visible (adapted Surface), coarse hidden (fine-only).
    await emulateFineDesktop(390, 844)
    await expect
      .poll(() =>
        document
          .querySelector<HTMLElement>('[data-testid="auto-btn"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")
    const drawerAutoBtn = document.querySelector<HTMLElement>(
      '[data-testid="auto-btn"]',
    )!
    const drawerCoarseBtn = document.querySelector<HTMLElement>(
      '[data-testid="coarse-btn"]',
    )!
    expect(window.getComputedStyle(drawerAutoBtn).display).toBe("inline-flex")
    expect(window.getComputedStyle(drawerCoarseBtn).display).toBe("none")
    const autoDrawerAfter = window.getComputedStyle(drawerAutoBtn, "::after")
    expect(parseFloat(autoDrawerAfter.minWidth)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(autoDrawerAfter.minHeight)).toBeGreaterThanOrEqual(44)

    await view.unmount()
  })

  it("opens non-remounting fallback Action Sheet portal on MobileTrigger or programmatic open while on context-menu, never anchoring at (0, 0), and restores finalFocus", async () => {
    await emulateCoarseTouch(1200, 800)
    expect(window.matchMedia("(any-pointer: coarse)").matches).toBe(true)

    const mountSpy = vi.fn()
    const unmountSpy = vi.fn()

    function StatefulTriggerChild() {
      const [draft, setDraft] = useState("keep-me")
      useEffect(() => {
        mountSpy()
        return () => {
          unmountSpy()
        }
      }, [])
      return (
        <div className="flex items-center gap-2">
          <input
            aria-label="Row note"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </div>
      )
    }

    function HybridHarness() {
      const [open, setOpen] = useState(false)
      const [coarseSurface, setCoarseSurface] =
        useState<AdaptiveContextMenuProps["coarseSurface"]>(undefined)
      return (
        <ResponsiveProvider inputCapability="fine">
          <div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(true)}
            >
              Programmatic Open
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCoarseSurface("context-menu")}
            >
              Use ContextMenu Coarse
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCoarseSurface("drawer-top")}
            >
              Use Top Drawer Fallback
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCoarseSurface("sheet")}
            >
              Use Sheet Fallback
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCoarseSurface("sheet-left")}
            >
              Use Left Sheet Fallback
            </Button>
            <AdaptiveContextMenu
              open={open}
              onOpenChange={(next) => setOpen(next)}
              coarseSurface={coarseSurface}
              sheetSurface={actionSheetSheetSurface}
            >
              <AdaptiveContextMenuTrigger>
                <div className="flex items-center gap-4 p-4">
                  <StatefulTriggerChild />
                  <AdaptiveContextMenuMobileTrigger />
                </div>
              </AdaptiveContextMenuTrigger>
              <AdaptiveContextMenuPortal>
                <AdaptiveContextMenuContent>
                  <AdaptiveContextMenuHeader>
                    <AdaptiveContextMenuTitle>
                      Hybrid Actions
                    </AdaptiveContextMenuTitle>
                  </AdaptiveContextMenuHeader>
                  <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
                  <AdaptiveContextMenuSub>
                    <AdaptiveContextMenuSubTrigger>
                      More
                    </AdaptiveContextMenuSubTrigger>
                    <AdaptiveContextMenuSubContent>
                      <AdaptiveContextMenuItem>
                        Duplicate
                      </AdaptiveContextMenuItem>
                    </AdaptiveContextMenuSubContent>
                  </AdaptiveContextMenuSub>
                  <AdaptiveContextMenuFooter>
                    <AdaptiveContextMenuClose
                      render={<Button variant="outline" />}
                    >
                      Dismiss Hybrid
                    </AdaptiveContextMenuClose>
                  </AdaptiveContextMenuFooter>
                </AdaptiveContextMenuContent>
              </AdaptiveContextMenuPortal>
            </AdaptiveContextMenu>
          </div>
        </ResponsiveProvider>
      )
    }

    const view = await render(<HybridHarness />)

    // Verify we stayed on "context-menu" (hybrid touch laptop: fine primary, any-pointer: coarse).
    expect(
      document
        .querySelector('[data-slot="context-menu-trigger"]')
        ?.getAttribute("data-surface"),
    ).toBe("context-menu")
    expect(mountSpy).toHaveBeenCalledTimes(1)
    expect(unmountSpy).toHaveBeenCalledTimes(0)

    const input = page.getByRole("textbox", { name: "Row note" })
    await input.fill("edited-before-open")

    // Activate MobileTrigger (visible via CSS any-pointer-coarse:inline-flex) -> opens fallback Drawer Action Sheet without remounting Trigger children.
    const mobileTrigger = page.getByRole("button", { name: "Open menu" })
    await expect.element(mobileTrigger).toBeVisible()
    await mobileTrigger.click()

    const fallbackDrawer = page.getByRole("dialog", { name: "Hybrid Actions" })
    await expect.element(fallbackDrawer).toBeVisible()
    await expect
      .element(fallbackDrawer)
      .toHaveAttribute("data-surface", "drawer")
    await expect.element(fallbackDrawer).toHaveAttribute("data-edge", "bottom")
    expect(
      document.querySelector('[data-slot="context-menu-content"]'),
    ).toBeNull()
    expect(mountSpy).toHaveBeenCalledTimes(1)
    expect(unmountSpy).toHaveBeenCalledTimes(0)
    expect(
      document.querySelector<HTMLInputElement>('input[aria-label="Row note"]')
        ?.value,
    ).toBe("edited-before-open")

    const axeHybrid = await runPortalAxe()
    expect(axeHybrid.violations).toEqual([])

    // Close renders host DrawerClose inside the MobileTrigger fallback portal.
    const hybridDrawerClose = page.getByRole("button", {
      name: "Dismiss Hybrid",
    })
    await expect.element(hybridDrawerClose).toBeVisible()
    await expect
      .element(hybridDrawerClose)
      .toHaveAttribute("data-slot", "drawer-close")

    // Dismiss via Escape -> restores finalFocus to MobileTrigger and preserves Trigger child state.
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await expect.element(input).toHaveValue("edited-before-open")
    await expect
      .poll(
        () =>
          document.activeElement ===
          document.querySelector('[data-context-menu-part="mobile-trigger"]'),
      )
      .toBe(true)

    // Right-click opens native ContextMenu, close it, then programmatic open -> must open fallback Action Sheet (never (0, 0)).
    const triggerEl = document.querySelector<HTMLElement>(
      '[data-slot="context-menu-trigger"]',
    )!
    await rightClickElement(triggerEl)
    await expect.element(page.getByRole("menu")).toBeVisible()
    // Close renders null inside native right-clicked role="menu".
    expect(
      document.querySelector('[data-slot="context-menu-content"]')?.textContent,
    ).not.toContain("Dismiss Hybrid")
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="context-menu-content"]'))
      .toBeNull()

    await page.getByRole("button", { name: "Use Sheet Fallback" }).click()
    await page.getByRole("button", { name: "Programmatic Open" }).click()
    const fallbackSheet = page.getByRole("dialog", { name: "Hybrid Actions" })
    await expect.element(fallbackSheet).toBeVisible()
    await expect.element(fallbackSheet).toHaveAttribute("data-surface", "sheet")
    await expect.element(fallbackSheet).toHaveAttribute("data-edge", "right")
    expect(
      document.querySelector('[data-slot="context-menu-content"]'),
    ).toBeNull()
    expect(mountSpy).toHaveBeenCalledTimes(1)
    expect(unmountSpy).toHaveBeenCalledTimes(0)

    const additionalFallbacks = [
      {
        button: "Use ContextMenu Coarse",
        surface: "drawer",
        edge: "bottom",
      },
      {
        button: "Use Top Drawer Fallback",
        surface: "drawer",
        edge: "top",
      },
      {
        button: "Use Left Sheet Fallback",
        surface: "sheet",
        edge: "left",
      },
    ] as const

    for (const variant of additionalFallbacks) {
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() =>
          document.querySelector(
            '[data-slot="drawer-popup"], [data-slot="sheet-content"]',
          ),
        )
        .toBeNull()
      await page.getByRole("button", { name: variant.button }).click()
      await page.getByRole("button", { name: "Programmatic Open" }).click()
      const dialog = page.getByRole("dialog", { name: "Hybrid Actions" })
      await expect.element(dialog).toBeVisible()
      await expect
        .element(dialog)
        .toHaveAttribute("data-surface", variant.surface)
      await expect.element(dialog).toHaveAttribute("data-edge", variant.edge)
    }

    expect(mountSpy).toHaveBeenCalledTimes(1)
    expect(unmountSpy).toHaveBeenCalledTimes(0)

    await view.unmount()
  })

  it("delegates CheckboxItem, RadioGroup, closeOnClick, Shortcut visibility, nested Drawer Sub stacking, and single-portal Sheet Sub drill-down with zero axe violations", async () => {
    const onStayOpenClick = vi.fn()
    const onActionClick = vi.fn()

    function FullParityHarness() {
      const [checked, setChecked] = useState(false)
      const [currency, setCurrency] = useState("usd")
      return (
        <AdaptiveContextMenu
          responsive={{
            base: "drawer-bottom",
            sm: "sheet-right",
            lg: "context-menu",
          }}
          modal="trap-focus"
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveContextMenuTrigger>
            <div className="flex items-center justify-between p-4">
              <span>Full parity row</span>
              <AdaptiveContextMenuMobileTrigger />
            </div>
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuHeader>
              <AdaptiveContextMenuTitle>Row Options</AdaptiveContextMenuTitle>
              <AdaptiveContextMenuDescription>
                Configure row preferences.
              </AdaptiveContextMenuDescription>
            </AdaptiveContextMenuHeader>
            <AdaptiveContextMenuGroup>
              <AdaptiveContextMenuLabel>General</AdaptiveContextMenuLabel>
              <AdaptiveContextMenuItem
                closeOnClick={false}
                onClick={onStayOpenClick}
              >
                Keep Open
                <AdaptiveContextMenuShortcut>⌘K</AdaptiveContextMenuShortcut>
              </AdaptiveContextMenuItem>
              <AdaptiveContextMenuItem onClick={onActionClick}>
                Run Action
              </AdaptiveContextMenuItem>
            </AdaptiveContextMenuGroup>
            <AdaptiveContextMenuSeparator />
            <AdaptiveContextMenuGroup>
              <AdaptiveContextMenuCheckboxItem
                checked={checked}
                onCheckedChange={(next) => setChecked(next)}
              >
                Starred
              </AdaptiveContextMenuCheckboxItem>
            </AdaptiveContextMenuGroup>
            <AdaptiveContextMenuSeparator />
            <AdaptiveContextMenuGroup>
              <AdaptiveContextMenuRadioGroup
                value={currency}
                onValueChange={(next) => setCurrency(next)}
              >
                <AdaptiveContextMenuRadioItem value="usd">
                  USD
                </AdaptiveContextMenuRadioItem>
                <AdaptiveContextMenuRadioItem value="eur">
                  EUR
                </AdaptiveContextMenuRadioItem>
              </AdaptiveContextMenuRadioGroup>
            </AdaptiveContextMenuGroup>
            <AdaptiveContextMenuSeparator />
            <AdaptiveContextMenuSub>
              <AdaptiveContextMenuSubTrigger>
                Export
              </AdaptiveContextMenuSubTrigger>
              <AdaptiveContextMenuSubContent>
                <AdaptiveContextMenuItem onClick={onActionClick}>
                  Export CSV
                </AdaptiveContextMenuItem>
              </AdaptiveContextMenuSubContent>
            </AdaptiveContextMenuSub>
            <AdaptiveContextMenuFooter>
              <AdaptiveContextMenuClose render={<Button variant="outline" />}>
                Cancel
              </AdaptiveContextMenuClose>
            </AdaptiveContextMenuFooter>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
      )
    }

    // 1. Native Surface ("context-menu")
    await emulateFineDesktop(1200, 800)
    const view = await render(<FullParityHarness />)

    const nativeTrigger = document.querySelector<HTMLElement>(
      '[data-slot="context-menu-trigger"]',
    )!
    await rightClickElement(nativeTrigger)
    await expect.element(page.getByRole("menu")).toBeVisible()

    // Opt-in Header/Title/Footer omitted on native Surface.
    expect(document.querySelector('[data-slot="drawer-title"]')).toBeNull()
    expect(document.querySelector('[data-slot="sheet-title"]')).toBeNull()

    // Shortcut visible on hover-capable desktop.
    const nativeShortcut = document.querySelector<HTMLElement>(
      '[data-slot="context-menu-shortcut"]',
    )!
    expect(nativeShortcut).not.toBeNull()
    expect(window.getComputedStyle(nativeShortcut).display).not.toBe("none")

    const axeNative = await runPortalAxe()
    expect(axeNative.violations).toEqual([])

    // Checkbox & Radio keep menu open (closeOnClick default false).
    await page.getByRole("menuitemcheckbox", { name: "Starred" }).click()
    await expect
      .element(page.getByRole("menuitemcheckbox", { name: "Starred" }))
      .toHaveAttribute("aria-checked", "true")
    await page.getByRole("menuitemradio", { name: "EUR" }).click()
    await expect
      .element(page.getByRole("menuitemradio", { name: "EUR" }))
      .toHaveAttribute("aria-checked", "true")

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="context-menu-content"]'))
      .toBeNull()

    // 2. Sheet Surface (700px) — single-portal ActionSheetDrilldownProvider + Escape level-pop + Shortcut CSS gating
    await page.viewport(700, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="context-menu-trigger"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")

    await page.getByRole("button", { name: "Open menu" }).click()
    const sheetDialog = page.getByRole("dialog", { name: "Row Options" })
    await expect.element(sheetDialog).toBeVisible()
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")

    // Shortcut present on Sheet when any-hover: hover, hidden via CSS when any-hover: none.
    const sheetShortcut = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-shortcut"]',
    )!
    expect(sheetShortcut).not.toBeNull()
    expect(window.getComputedStyle(sheetShortcut).display).not.toBe("none")
    await emulateCoarseTouch(700, 800)
    expect(window.matchMedia("(any-hover: none)").matches).toBe(true)
    expect(window.getComputedStyle(sheetShortcut).display).toBe("none")
    await emulateFineDesktop(700, 800)

    // Drill into Sub inside single Sheet portal (only 1 overlay).
    await page.getByRole("menuitem", { name: "Export" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Export CSV" }))
      .toBeVisible()
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)

    const axeSheet = await runPortalAxe()
    expect(axeSheet.violations).toEqual([])

    // First Escape pops one drill-down level without closing the Sheet.
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Row Options" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("menuitem", { name: "Export" }))
      .toBeVisible()

    // Second Escape closes the Sheet.
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .toBeNull()

    // 3. Drawer Surface (390px) — Shortcut omitted (null), nested Drawer Sub stacking, closeAll()
    await page.viewport(390, 844)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="context-menu-trigger"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("drawer")

    await page.getByRole("button", { name: "Open menu" }).click()
    const drawerDialog = page.getByRole("dialog", { name: "Row Options" })
    await expect.element(drawerDialog).toBeVisible()
    await expect.element(drawerDialog).toHaveAttribute("data-surface", "drawer")

    // Shortcut returns null on Drawer.
    expect(
      document.querySelector('[data-slot="action-sheet-shortcut"]'),
    ).toBeNull()
    expect(
      document.querySelector('[data-slot="context-menu-shortcut"]'),
    ).toBeNull()

    // Keep Open item respects closeOnClick={false}.
    await page.getByRole("menuitem", { name: "Keep Open" }).click()
    expect(onStayOpenClick).toHaveBeenCalledTimes(1)
    await expect.element(drawerDialog).toBeVisible()

    // CheckboxItem toggles without closing.
    await page.getByRole("menuitemcheckbox", { name: "Starred" }).click()
    await expect
      .element(page.getByRole("menuitemcheckbox", { name: "Starred" }))
      .toHaveAttribute("aria-checked", "false")

    const axeDrawer = await runPortalAxe()
    expect(axeDrawer.violations).toEqual([])

    // Nested Drawer Sub stacking -> clicking nested item invokes closeAll() and closes both Drawers.
    await page.getByRole("menuitem", { name: "Export" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Export CSV" }))
      .toBeVisible()
    expect(document.querySelectorAll('[data-slot="drawer-popup"]').length).toBe(
      2,
    )

    await page.getByRole("menuitem", { name: "Export CSV" }).click()
    expect(onActionClick).toHaveBeenCalledTimes(1)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(0)

    await view.unmount()
  })

  it("renders AdaptiveContextMenuDemo cleanly across desktop and mobile with zero axe violations", async () => {
    await emulateFineDesktop(1200, 800)

    const desktopView = await render(<AdaptiveContextMenuDemo />)
    const trigger = document.querySelector<HTMLElement>(
      '[data-slot="context-menu-trigger"]',
    )!
    await rightClickElement(trigger)
    await expect
      .element(page.getByRole("menuitem", { name: /Rename/ }))
      .toBeVisible()

    await page.getByRole("menuitemcheckbox", { name: "Pin to top" }).click()
    const axeDesktopDemo = await runPortalAxe()
    expect(axeDesktopDemo.violations).toEqual([])
    await desktopView.unmount()

    await emulateCoarseTouch(390, 844)

    const mobileView = await render(<AdaptiveContextMenuDemo />)
    const mobileBtn = page.getByRole("button", { name: "Open menu" })
    await expect.element(mobileBtn).toBeVisible()
    await mobileBtn.click()
    await expect
      .element(page.getByRole("dialog", { name: "Invoice #2048 Actions" }))
      .toBeVisible()

    const axeMobileDemo = await runPortalAxe()
    expect(axeMobileDemo.violations).toEqual([])
    await mobileView.unmount()
  })

  it("supports actionsRef.close() across surfaces without anchoring at (0, 0) on live resize", async () => {
    await emulateFineDesktop(1200, 800)

    const actionsRef: { current: AdaptiveContextMenuActions | null } = {
      current: null,
    }

    const view = await render(
      <AdaptiveContextMenu
        actionsRef={actionsRef}
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveContextMenuTrigger>
          <div className="p-6">Resize target</div>
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent>
          <AdaptiveContextMenuItem>Inspect</AdaptiveContextMenuItem>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>,
    )

    // Open on context-menu via right-click
    const trigger = document.querySelector<HTMLElement>(
      '[data-slot="context-menu-trigger"]',
    )!
    await rightClickElement(trigger)
    await expect.element(page.getByRole("menu")).toBeVisible()

    // Resize to mobile Drawer -> stays open as Drawer
    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "drawer")

    // Resize back to desktop -> stays open as fallback Action Sheet (never (0, 0) ContextMenu!)
    await page.viewport(1200, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="context-menu-trigger"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("context-menu")
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "drawer")
    expect(
      document.querySelector('[data-slot="context-menu-content"]'),
    ).toBeNull()

    // Close via actionsRef.current.close()
    actionsRef.current?.close()
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()

    await view.unmount()
  })

  it("forwards closeParentOnEsc on AdaptiveContextMenuSub without warnings or axe violations", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await emulateFineDesktop(1200, 800)

    const renderMenu = (closeParentOnEsc: boolean) => (
      <main>
        <AdaptiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <AdaptiveContextMenuTrigger>
            <div className="p-6">Context target with closeParentOnEsc</div>
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
            <AdaptiveContextMenuSub closeParentOnEsc={closeParentOnEsc}>
              <AdaptiveContextMenuSubTrigger>
                Export
              </AdaptiveContextMenuSubTrigger>
              <AdaptiveContextMenuSubContent>
                <AdaptiveContextMenuItem>CSV</AdaptiveContextMenuItem>
              </AdaptiveContextMenuSubContent>
            </AdaptiveContextMenuSub>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
      </main>
    )

    // 1. closeParentOnEsc={false}: Escape from inside the submenu closes ONLY the submenu
    const view = await render(renderMenu(false))
    const trigger = document.querySelector<HTMLElement>(
      '[data-slot="context-menu-trigger"]',
    )!
    await rightClickElement(trigger)
    await expect
      .element(page.getByRole("menuitem", { name: "Rename" }))
      .toBeVisible()
    const exportSubTrigger = page.getByRole("menuitem", { name: "Export" })
    await userEvent.hover(exportSubTrigger)
    const csvItem = page.getByRole("menuitem", { name: "CSV" })
    await expect.element(csvItem).toBeVisible()
    await userEvent.hover(csvItem)
    ;(csvItem.element() as HTMLElement).focus()

    const axe = await runPortalAxe()
    expect(axe.violations).toEqual([])

    await userEvent.keyboard("{Escape}")
    await expect.element(csvItem).not.toBeInTheDocument()
    await expect
      .element(page.getByRole("menuitem", { name: "Rename" }))
      .toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="context-menu-content"]'))
      .toBeNull()

    // 2. closeParentOnEsc={true}: single Escape from inside the submenu closes BOTH submenu and parent
    await view.rerender(renderMenu(true))
    await rightClickElement(trigger)
    await expect
      .element(page.getByRole("menuitem", { name: "Rename" }))
      .toBeVisible()
    await userEvent.hover(page.getByRole("menuitem", { name: "Export" }))
    const csvItemCloseAll = page.getByRole("menuitem", { name: "CSV" })
    await expect.element(csvItemCloseAll).toBeVisible()
    await userEvent.hover(csvItemCloseAll)
    ;(csvItemCloseAll.element() as HTMLElement).focus()

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="context-menu-content"]'))
      .toBeNull()

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("invokes cancelable onOpenChange before mutating sourceState on veto (F-04) and preserves custom render children without forcing size-11 on MobileTrigger (F-05)", async () => {
    await emulateFineDesktop()
    await page.viewport(1200, 800)

    let renderCount = 0
    let veto = true
    const reasons: string[] = []

    function ContextMenuChildProbe() {
      renderCount += 1
      return <span>Context target</span>
    }

    const view = await render(
      <AdaptiveContextMenu
        responsive={{ base: "drawer", lg: "context-menu" }}
        onOpenChange={(nextOpen, details) => {
          reasons.push(`${nextOpen}:${details.reason}`)
          if (nextOpen && veto) {
            details.cancel()
          }
        }}
      >
        <AdaptiveContextMenuTrigger data-testid="veto-ctx-trigger">
          <ContextMenuChildProbe />
          <AdaptiveContextMenuMobileTrigger
            visibility="always"
            data-testid="custom-render-mobile-trigger"
            render={<Button variant="outline">Actions</Button>}
          />
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuPortal>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenuPortal>
      </AdaptiveContextMenu>,
    )

    // F-05: Custom render with built-in text children must preserve "Actions",
    // omit fallback MoreVerticalIcon, and NOT force fixed square size-11.
    const customMobileBtn = page.getByRole("button", { name: "Actions" })
    await expect.element(customMobileBtn).toBeVisible()
    expect(customMobileBtn.element().textContent).toBe("Actions")
    expect(customMobileBtn.element().querySelector("svg")).toBeNull()
    expect(customMobileBtn.element().classList.contains("size-11")).toBe(false)
    expect(customMobileBtn.element().classList.contains("min-h-11")).toBe(false)

    // F-04: Vetoed MobileTrigger click and native right-click must cause ZERO re-renders
    const rendersBeforeVeto = renderCount
    await customMobileBtn.click()
    await nextFrames(2)
    expect(reasons).toEqual(["true:trigger-press"])
    expect(renderCount).toBe(rendersBeforeVeto)
    expect(document.querySelector('[data-slot="drawer-content"]')).toBeNull()

    const triggerEl = page.getByTestId("veto-ctx-trigger").element()
    await rightClickElement(triggerEl)
    await nextFrames(2)
    expect(reasons).toHaveLength(2)
    expect(renderCount).toBe(rendersBeforeVeto)
    expect(
      document.querySelector('[data-slot="context-menu-content"]'),
    ).toBeNull()

    // Vetoed right-click on adapted Drawer surface must also cause ZERO re-renders
    await page.viewport(390, 844)
    await nextFrames(2)
    const rendersOnDrawerBeforeVeto = renderCount
    await rightClickElement(page.getByTestId("veto-ctx-trigger").element())
    await nextFrames(2)
    expect(renderCount).toBe(rendersOnDrawerBeforeVeto)
    expect(document.querySelector('[data-slot="drawer-content"]')).toBeNull()

    // Allowing open works cleanly afterwards
    veto = false
    await customMobileBtn.click()
    await expect
      .element(page.getByRole("menuitem", { name: "Rename" }))
      .toBeVisible()

    await view.unmount()
  })

  it("hardens MobileTrigger focus fallback, custom render parity, and lazy idle fallback portal", async () => {
    await emulateFineDesktop(1200, 800)

    // 1. Lazy idle fallback mounting + rapid reopen before close animation completes
    const fallbackMountCount = { current: 0 }
    function FallbackMountProbe() {
      const state = useAdaptiveContextMenuInternalState()
      useEffect(() => {
        if (state.surface !== "context-menu" || state.fallbackOpen) {
          fallbackMountCount.current += 1
        }
      }, [state.fallbackOpen, state.surface])
      return null
    }

    const lazyView = await render(
      <AdaptiveContextMenu responsive={{ base: "drawer", lg: "context-menu" }}>
        <AdaptiveContextMenuTrigger>
          <div className="p-6">Idle desktop row</div>
          <AdaptiveContextMenuMobileTrigger visibility="always" />
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuPortal>
          <AdaptiveContextMenuContent>
            <FallbackMountProbe />
            <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenuPortal>
      </AdaptiveContextMenu>,
    )
    try {
      await nextFrames(2)
      // Idle closed row on "context-menu" must NOT mount fallback Drawer/Sheet root or providers
      expect(fallbackMountCount.current).toBe(0)

      // Open via MobileTrigger -> lazily activates fallback Action Sheet
      const mobileBtn = page.getByRole("button", { name: "Open menu" })
      const mobileBtnEl = mobileBtn.element()
      await mobileBtn.click()
      await expect
        .element(page.getByRole("menuitem", { name: "Rename" }))
        .toBeVisible()
      expect(fallbackMountCount.current).toBeGreaterThanOrEqual(1)

      // Rapid close + immediate reopen before close animation completes keeps fallback open
      await userEvent.keyboard("{Escape}")
      await mobileBtn.click()
      await nextFrames(4)
      await expect
        .element(page.getByRole("menuitem", { name: "Rename" }))
        .toBeVisible()
      expect(mobileBtnEl.getAttribute("data-popup-open")).toBe("")

      // Final close + settle
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
        .toBeNull()
    } finally {
      await lazyView.unmount()
    }

    // 2. Custom-render MobileTrigger: native <button> safe inside <form>, and nativeButton={false} keyboard/ARIA/disabled/editable parity
    let formSubmits = 0
    const customTriggerView = await render(
      <main className="p-6">
        <form
          id="ctx-mobile-form"
          onSubmit={(event) => {
            event.preventDefault()
            formSubmits += 1
          }}
        >
          <AdaptiveContextMenu
            responsive={{ base: "drawer", lg: "context-menu" }}
          >
            <AdaptiveContextMenuTrigger>
              <span>Row inside form</span>
              <AdaptiveContextMenuMobileTrigger
                visibility="always"
                render={<button form="ctx-mobile-form" />}
              >
                Native trigger
              </AdaptiveContextMenuMobileTrigger>
            </AdaptiveContextMenuTrigger>
            <AdaptiveContextMenuPortal>
              <AdaptiveContextMenuContent>
                <AdaptiveContextMenuItem>Edit</AdaptiveContextMenuItem>
              </AdaptiveContextMenuContent>
            </AdaptiveContextMenuPortal>
          </AdaptiveContextMenu>
        </form>

        <AdaptiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <AdaptiveContextMenuTrigger>
            <AdaptiveContextMenuMobileTrigger
              visibility="always"
              nativeButton={false}
              render={<div data-testid="non-native-mobile-trigger" />}
            >
              Non-native trigger
              <input aria-label="Nested inline filter" />
            </AdaptiveContextMenuMobileTrigger>
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuPortal>
            <AdaptiveContextMenuContent>
              <AdaptiveContextMenuItem>Inspect</AdaptiveContextMenuItem>
            </AdaptiveContextMenuContent>
          </AdaptiveContextMenuPortal>
        </AdaptiveContextMenu>

        <AdaptiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <AdaptiveContextMenuTrigger>
            <AdaptiveContextMenuMobileTrigger
              visibility="always"
              nativeButton={false}
              disabled
              render={<div data-testid="disabled-non-native-trigger" />}
            >
              Disabled non-native
            </AdaptiveContextMenuMobileTrigger>
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuPortal>
            <AdaptiveContextMenuContent>
              <AdaptiveContextMenuItem>Blocked</AdaptiveContextMenuItem>
            </AdaptiveContextMenuContent>
          </AdaptiveContextMenuPortal>
        </AdaptiveContextMenu>
      </main>,
    )
    try {
      const nativeBtn = page.getByRole("button", { name: "Native trigger" })
      const nativeBtnEl = nativeBtn.element()
      expect(nativeBtnEl.getAttribute("type")).toBe("button")
      await nativeBtn.click()
      expect(formSubmits).toBe(0)
      await expect
        .element(page.getByRole("menuitem", { name: "Edit" }))
        .toBeVisible()
      expect(nativeBtnEl.getAttribute("data-popup-open")).toBe("")
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
        .toBeNull()

      // Non-native trigger emits role="button", tabIndex="0", opens on Enter & Space, ignores nested input
      const nonNative = page.getByTestId("non-native-mobile-trigger")
      await expect.element(nonNative).toHaveAttribute("role", "button")
      await expect.element(nonNative).toHaveAttribute("tabindex", "0")
      expect(nonNative.element().hasAttribute("type")).toBe(false)

      const nestedInput = page.getByRole("textbox", {
        name: "Nested inline filter",
      })
      nestedInput.element().focus()
      await userEvent.keyboard(" ")
      await nextFrames(2)
      expect(document.querySelector('[data-slot="drawer-popup"]')).toBeNull()

      nonNative.element().focus()
      await userEvent.keyboard("{Enter}")
      await expect
        .element(page.getByRole("menuitem", { name: "Inspect" }))
        .toBeVisible()
      expect(nonNative.element().getAttribute("data-popup-open")).toBe("")
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
        .toBeNull()

      nonNative.element().focus()
      await userEvent.keyboard(" ")
      await expect
        .element(page.getByRole("menuitem", { name: "Inspect" }))
        .toBeVisible()
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
        .toBeNull()

      // Disabled non-native emits aria-disabled="true", data-disabled="", tabIndex="-1", never HTML disabled
      const disabledNonNative = page.getByTestId("disabled-non-native-trigger")
      await expect
        .element(disabledNonNative)
        .toHaveAttribute("aria-disabled", "true")
      await expect
        .element(disabledNonNative)
        .toHaveAttribute("data-disabled", "")
      await expect.element(disabledNonNative).toHaveAttribute("tabindex", "-1")
      expect(disabledNonNative.element().hasAttribute("disabled")).toBe(false)
    } finally {
      await customTriggerView.unmount()
    }

    // 3. Disconnecting the first MobileTrigger (focusRestoreTargetRef) while a replacement MobileTrigger is connected restores focus to the connected MobileTrigger
    function SwapMobileTriggerHarness() {
      const [swapTrigger, setSwapTrigger] = useState(false)
      return (
        <main className="p-6">
          <AdaptiveContextMenu
            responsive={{ base: "drawer", lg: "context-menu" }}
          >
            <AdaptiveContextMenuTrigger>
              {swapTrigger ? (
                <AdaptiveContextMenuMobileTrigger
                  key="second"
                  visibility="always"
                >
                  Replacement Trigger
                </AdaptiveContextMenuMobileTrigger>
              ) : (
                <AdaptiveContextMenuMobileTrigger
                  key="first"
                  visibility="always"
                >
                  Original Trigger
                </AdaptiveContextMenuMobileTrigger>
              )}
            </AdaptiveContextMenuTrigger>
            <AdaptiveContextMenuPortal>
              <AdaptiveContextMenuContent>
                <AdaptiveContextMenuItem
                  closeOnClick={false}
                  onClick={() => setSwapTrigger(true)}
                >
                  Swap Trigger
                </AdaptiveContextMenuItem>
              </AdaptiveContextMenuContent>
            </AdaptiveContextMenuPortal>
          </AdaptiveContextMenu>
        </main>
      )
    }

    const swapView = await render(<SwapMobileTriggerHarness />)
    try {
      await page.getByRole("button", { name: "Original Trigger" }).click()
      await page.getByRole("menuitem", { name: "Swap Trigger" }).click()
      await expect
        .poll(() =>
          document
            .querySelector('[data-context-menu-part="mobile-trigger"]')
            ?.textContent?.trim(),
        )
        .toBe("Replacement Trigger")
      const replacementEl = document.querySelector<HTMLElement>(
        '[data-context-menu-part="mobile-trigger"]',
      )!

      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
        .toBeNull()
      await expect.poll(() => document.activeElement).toBe(replacementEl)
    } finally {
      await swapView.unmount()
    }
  })

  it("enforces ADR-0003 touch guards, modal/style/aria parity, disabled reset, and controlled Sheet drill-down", async () => {
    await emulateFineDesktop(1200, 800)

    // 1. Native context-menu: WebkitTouchCallout="default", state.modal === true even with modal={false},
    // touch pointerType contextmenu blocked, reduced-motion + any-pointer-coarse:min-h-11 present
    function ModalProbe() {
      const state = useAdaptiveContextMenuInternalState()
      const resolvedModal =
        state.surface === "context-menu" ? true : state.fallbackModal
      return (
        <output data-testid="ctx-modal-probe">{String(resolvedModal)}</output>
      )
    }

    const nativeView = await render(
      <AdaptiveContextMenu
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
        modal={false}
        sheetSurface={actionSheetSheetSurface}
      >
        <ModalProbe />
        <AdaptiveContextMenuTrigger
          data-testid="touch-guard-trigger"
          style={(s) => ({ opacity: s.open ? 0.9 : 1 })}
        >
          <span>Touch guard target</span>
          <AdaptiveContextMenuMobileTrigger />
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent defaultAriaLabel="Row Actions">
          <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
          <AdaptiveContextMenuSub disabled>
            <AdaptiveContextMenuSubTrigger>
              Locked Sub
            </AdaptiveContextMenuSubTrigger>
            <AdaptiveContextMenuItem>
              Locked Direct Child
            </AdaptiveContextMenuItem>
          </AdaptiveContextMenuSub>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>,
    )
    try {
      expect(page.getByTestId("ctx-modal-probe").element().textContent).toBe(
        "true",
      )
      const triggerEl = page
        .getByTestId("touch-guard-trigger")
        .element() as HTMLElement
      expect(
        triggerEl.style.getPropertyValue("-webkit-touch-callout"),
      ).not.toBe("none")

      // Touch-originated contextmenu on native context-menu must NOT open
      triggerEl.dispatchEvent(
        new PointerEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          pointerType: "touch",
        }),
      )
      await nextFrames(2)
      expect(
        document.querySelector('[data-slot="context-menu-content"]'),
      ).toBeNull()

      // Fine right-click opens native context-menu with reduced-motion + any-pointer-coarse:min-h-11
      await rightClickElement(triggerEl)
      const contentEl = document.querySelector<HTMLElement>(
        '[data-slot="context-menu-content"]',
      )!
      expect(contentEl).not.toBeNull()
      expect(contentEl.className).toContain("motion-reduce:animate-none")
      expect(
        page.getByRole("menuitem", { name: "Rename" }).element().className,
      ).toContain("any-pointer-coarse:min-h-11")
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() =>
          document.querySelector('[data-slot="context-menu-content"]'),
        )
        .toBeNull()

      // Switch to adapted Sheet: modal={false} honored, touch contextmenu NOT prevented & does NOT open,
      // adapted Trigger emits data-popup-open (never data-open), function style works, defaultAriaLabel applies, Sub disabled cascades
      await page.viewport(700, 800)
      await expect
        .poll(() => page.getByTestId("ctx-modal-probe").element().textContent)
        .toBe("false")
      const adaptedTrigger = page
        .getByTestId("touch-guard-trigger")
        .element() as HTMLElement
      const touchCtxEvent = new PointerEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        pointerType: "touch",
      })
      adaptedTrigger.dispatchEvent(touchCtxEvent)
      expect(touchCtxEvent.defaultPrevented).toBe(false)
      await nextFrames(2)
      expect(document.querySelector('[data-slot="sheet-content"]')).toBeNull()

      await page.getByRole("button", { name: "Open menu" }).click()
      await expect
        .element(page.getByRole("dialog", { name: "Row Actions" }))
        .toBeVisible()
      expect(adaptedTrigger.getAttribute("data-popup-open")).toBe("")
      expect(adaptedTrigger.hasAttribute("data-open")).toBe(false)
      expect(adaptedTrigger.style.opacity).toBe("0.9")
      await expect
        .element(page.getByRole("menuitem", { name: "Locked Direct Child" }))
        .toHaveAttribute("aria-disabled", "true")
    } finally {
      await nativeView.unmount()
    }

    // 2. Disabled ghost-reopen prevention on adapted Sheet (uncontrolled open -> disabled true -> false stays closed)
    function DisabledContextHarness({
      disabled,
    }: {
      readonly disabled: boolean
    }) {
      return (
        <AdaptiveContextMenu
          responsive={{ base: "sheet" }}
          disabled={disabled}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveContextMenuTrigger>
            <AdaptiveContextMenuMobileTrigger />
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Ghost Item</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
      )
    }
    const disabledView = await render(
      <DisabledContextHarness disabled={false} />,
    )
    try {
      await page.getByRole("button", { name: "Open menu" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Ghost Item" }))
        .toBeVisible()
      await disabledView.rerender(<DisabledContextHarness disabled={true} />)
      await expect
        .poll(() => page.getByRole("menuitem", { name: "Ghost Item" }).query())
        .toBeNull()
      await disabledView.rerender(<DisabledContextHarness disabled={false} />)
      await nextFrames(3)
      expect(
        page.getByRole("menuitem", { name: "Ghost Item" }).query(),
      ).toBeNull()
    } finally {
      await disabledView.unmount()
    }

    // 3. Controlled open={true} Sheet preserves drill-down on ignored close and silently resets on open true -> false
    const onSubChange = vi.fn()
    function ControlledSheetCtx({ open }: { readonly open: boolean }) {
      return (
        <AdaptiveContextMenu
          responsive={{ base: "sheet" }}
          open={open}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveContextMenuTrigger>
            <AdaptiveContextMenuMobileTrigger />
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuSub
              id="ctx-ctrl-sub"
              onOpenChange={onSubChange}
            >
              <AdaptiveContextMenuSubTrigger>
                Export
              </AdaptiveContextMenuSubTrigger>
              <AdaptiveContextMenuSubContent>
                <AdaptiveContextMenuItem closeOnClick={false}>
                  PDF
                </AdaptiveContextMenuItem>
              </AdaptiveContextMenuSubContent>
            </AdaptiveContextMenuSub>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
      )
    }
    const ctrlView = await render(<ControlledSheetCtx open={true} />)
    try {
      await page.getByRole("menuitem", { name: "Export" }).click()
      const pdfItem = page.getByRole("menuitem", { name: "PDF" })
      await expect.element(pdfItem).toBeVisible()
      await page.getByRole("button", { name: "Close" }).click()
      await nextFrames(2)
      await expect.element(pdfItem).toBeVisible()
      expect(onSubChange).toHaveBeenCalledTimes(1)
      await ctrlView.rerender(<ControlledSheetCtx open={false} />)
      await nextFrames(2)
      expect(onSubChange).toHaveBeenCalledTimes(1)
    } finally {
      await ctrlView.unmount()
    }

    // 4. Type-level checks: modal rejects "context-menu" key and removed closeParentOnEsc prop
    const typeChecks = () => (
      <>
        <AdaptiveContextMenu
          // @ts-expect-error Base UI ContextMenu.Root is unconditionally modal
          modal={{ "context-menu": false }}
        />
        <AdaptiveContextMenu
          // @ts-expect-error closeParentOnEsc was deprecated/no-op on ContextMenu.Root
          closeParentOnEsc
        />
      </>
    )
    expect(typeof typeChecks).toBe("function")
  })
})
