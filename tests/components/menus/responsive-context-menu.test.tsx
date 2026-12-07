import { useEffect, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { ResponsiveContextMenuDemo } from "../../../registry/base/examples/menus/responsive-context-menu-demo"
import { Button } from "@/components/ui/button"
import {
  ResponsiveContextMenu,
  ResponsiveContextMenuCheckboxItem,
  ResponsiveContextMenuClose,
  ResponsiveContextMenuContent,
  ResponsiveContextMenuDescription,
  ResponsiveContextMenuFooter,
  ResponsiveContextMenuGroup,
  ResponsiveContextMenuHeader,
  ResponsiveContextMenuItem,
  ResponsiveContextMenuLabel,
  ResponsiveContextMenuMobileTrigger,
  ResponsiveContextMenuPortal,
  ResponsiveContextMenuRadioGroup,
  ResponsiveContextMenuRadioItem,
  ResponsiveContextMenuSeparator,
  ResponsiveContextMenuShortcut,
  ResponsiveContextMenuSub,
  ResponsiveContextMenuSubContent,
  ResponsiveContextMenuSubTrigger,
  ResponsiveContextMenuTitle,
  ResponsiveContextMenuTrigger,
  type ResponsiveContextMenuActions,
  type ResponsiveContextMenuProps,
} from "@/components/ui/responsive-context-menu"
import { useResponsiveOverlay } from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { runPortalAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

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

describe("ResponsiveContextMenu in Playwright Chromium", () => {
  it("hydrates SSR renderToString markup cleanly with zero warnings on desktop and mobile", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await emulateFineDesktop(1200, 800)

    const desktopElement = (
      <ResponsiveContextMenu>
        <ResponsiveContextMenuTrigger>
          <div>
            <span>Hydrate desktop row</span>
            <ResponsiveContextMenuMobileTrigger />
          </div>
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuContent>
          <ResponsiveContextMenuItem>
            Edit
            <ResponsiveContextMenuShortcut>⌘E</ResponsiveContextMenuShortcut>
          </ResponsiveContextMenuItem>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>
    )

    const desktopContainer = document.createElement("div")
    desktopContainer.innerHTML = renderToString(desktopElement)
    document.body.appendChild(desktopContainer)
    const desktopRoot = hydrateRoot(desktopContainer, desktopElement)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    const desktopMobileBtn = desktopContainer.querySelector<HTMLElement>(
      '[data-context-menu-part="mobile-trigger"]',
    )
    expect(desktopMobileBtn).not.toBeNull()
    expect(desktopMobileBtn?.getAttribute("data-slot")).toBe(
      "context-menu-mobile-trigger",
    )
    expect(window.getComputedStyle(desktopMobileBtn!).display).toBe("none")

    const desktopTrigger = desktopContainer.querySelector<HTMLElement>(
      '[data-slot="context-menu-trigger"]',
    )
    expect(desktopTrigger).not.toBeNull()
    await rightClickElement(desktopTrigger!)
    await expect
      .element(page.getByRole("menuitem", { name: /Edit/ }))
      .toBeVisible()

    desktopRoot.unmount()
    desktopContainer.remove()

    await emulateCoarseTouch(390, 844)

    const mobileElement = (
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveContextMenu>
          <ResponsiveContextMenuTrigger>
            <div>
              <span>Hydrate mobile row</span>
              <ResponsiveContextMenuMobileTrigger />
            </div>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>
    )

    const mobileContainer = document.createElement("div")
    mobileContainer.innerHTML = renderToString(mobileElement)
    document.body.appendChild(mobileContainer)
    const mobileRoot = hydrateRoot(mobileContainer, mobileElement)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    const mobileBtn = page.getByRole("button", { name: "Open menu" })
    await expect.element(mobileBtn).toBeVisible()
    await mobileBtn.click()
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "drawer")

    mobileRoot.unmount()
    mobileContainer.remove()
  })

  it("enforces 2-stage Breakpoint x Input Capability arbitration without downgrading Stage 1 Drawer/Sheet", async () => {
    await emulateCoarseTouch(1200, 800)
    expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)

    // Stage 1 resolves "context-menu" at 1200px, Stage 2 escalates to default "drawer" on coarse tablet.
    const defaultCoarseView = await render(
      <ResponsiveContextMenu
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
      >
        <ResponsiveContextMenuTrigger>
          <div>
            <span>Coarse tablet target</span>
            <ResponsiveContextMenuMobileTrigger />
          </div>
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuContent>
          <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>,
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

    // Stage 2 respects custom coarseSurface={{ surface: "sheet", edge: "left" }}.
    const sheetCoarseView = await render(
      <ResponsiveContextMenu
        responsive={{ base: "drawer", lg: "context-menu" }}
        coarseSurface={{ surface: "sheet", edge: "left" }}
      >
        <ResponsiveContextMenuTrigger>
          <div>
            <span>Coarse tablet sheet target</span>
            <ResponsiveContextMenuMobileTrigger />
          </div>
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuContent>
          <ResponsiveContextMenuItem>Archive</ResponsiveContextMenuItem>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>,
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
      <ResponsiveContextMenu
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
        coarseSurface="context-menu"
      >
        <ResponsiveContextMenuTrigger>
          <div>
            <span>Never downgrade target</span>
            <ResponsiveContextMenuMobileTrigger />
          </div>
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuContent>
          <ResponsiveContextMenuItem>Keep</ResponsiveContextMenuItem>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>,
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
      <ResponsiveContextMenu
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
        coarseSurface="context-menu"
      >
        <ResponsiveContextMenuTrigger>
          <div className="p-8">
            <p data-testid="selectable-copy">Selectable invoice text</p>
          </div>
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuContent>
          <ResponsiveContextMenuItem>Copy ID</ResponsiveContextMenuItem>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>,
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
        <ResponsiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <ResponsiveContextMenuTrigger>
            <ResponsiveContextMenuMobileTrigger
              data-testid="auto-btn"
              aria-label="Auto trigger"
            />
            <ResponsiveContextMenuMobileTrigger
              data-testid="always-btn"
              visibility="always"
              aria-label="Always trigger"
            />
            <ResponsiveContextMenuMobileTrigger
              data-testid="coarse-btn"
              visibility="coarse"
              aria-label="Coarse trigger"
            />
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Item</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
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
        useState<ResponsiveContextMenuProps["coarseSurface"]>(undefined)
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
              onClick={() =>
                setCoarseSurface({ surface: "drawer", edge: "top" })
              }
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
              onClick={() =>
                setCoarseSurface({ surface: "sheet", edge: "left" })
              }
            >
              Use Left Sheet Fallback
            </Button>
            <ResponsiveContextMenu
              open={open}
              onOpenChange={(next) => setOpen(next)}
              coarseSurface={coarseSurface}
            >
              <ResponsiveContextMenuTrigger>
                <div className="flex items-center gap-4 p-4">
                  <StatefulTriggerChild />
                  <ResponsiveContextMenuMobileTrigger />
                </div>
              </ResponsiveContextMenuTrigger>
              <ResponsiveContextMenuPortal>
                <ResponsiveContextMenuContent>
                  <ResponsiveContextMenuHeader>
                    <ResponsiveContextMenuTitle>
                      Hybrid Actions
                    </ResponsiveContextMenuTitle>
                  </ResponsiveContextMenuHeader>
                  <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
                  <ResponsiveContextMenuSub>
                    <ResponsiveContextMenuSubTrigger>
                      More
                    </ResponsiveContextMenuSubTrigger>
                    <ResponsiveContextMenuSubContent>
                      <ResponsiveContextMenuItem>
                        Duplicate
                      </ResponsiveContextMenuItem>
                    </ResponsiveContextMenuSubContent>
                  </ResponsiveContextMenuSub>
                  <ResponsiveContextMenuFooter>
                    <ResponsiveContextMenuClose
                      render={<Button variant="outline" />}
                    >
                      Dismiss Hybrid
                    </ResponsiveContextMenuClose>
                  </ResponsiveContextMenuFooter>
                </ResponsiveContextMenuContent>
              </ResponsiveContextMenuPortal>
            </ResponsiveContextMenu>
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
        <ResponsiveContextMenu
          responsive={{
            base: { surface: "drawer", edge: "bottom" },
            sm: { surface: "sheet", edge: "right" },
            lg: "context-menu",
          }}
          modal="trap-focus"
        >
          <ResponsiveContextMenuTrigger>
            <div className="flex items-center justify-between p-4">
              <span>Full parity row</span>
              <ResponsiveContextMenuMobileTrigger />
            </div>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuHeader>
              <ResponsiveContextMenuTitle>
                Row Options
              </ResponsiveContextMenuTitle>
              <ResponsiveContextMenuDescription>
                Configure row preferences.
              </ResponsiveContextMenuDescription>
            </ResponsiveContextMenuHeader>
            <ResponsiveContextMenuGroup>
              <ResponsiveContextMenuLabel>General</ResponsiveContextMenuLabel>
              <ResponsiveContextMenuItem
                closeOnClick={false}
                onClick={onStayOpenClick}
              >
                Keep Open
                <ResponsiveContextMenuShortcut>
                  ⌘K
                </ResponsiveContextMenuShortcut>
              </ResponsiveContextMenuItem>
              <ResponsiveContextMenuItem onClick={onActionClick}>
                Run Action
              </ResponsiveContextMenuItem>
            </ResponsiveContextMenuGroup>
            <ResponsiveContextMenuSeparator />
            <ResponsiveContextMenuGroup>
              <ResponsiveContextMenuCheckboxItem
                checked={checked}
                onCheckedChange={(next) => setChecked(next)}
              >
                Starred
              </ResponsiveContextMenuCheckboxItem>
            </ResponsiveContextMenuGroup>
            <ResponsiveContextMenuSeparator />
            <ResponsiveContextMenuGroup>
              <ResponsiveContextMenuRadioGroup
                value={currency}
                onValueChange={(next) => setCurrency(next)}
              >
                <ResponsiveContextMenuRadioItem value="usd">
                  USD
                </ResponsiveContextMenuRadioItem>
                <ResponsiveContextMenuRadioItem value="eur">
                  EUR
                </ResponsiveContextMenuRadioItem>
              </ResponsiveContextMenuRadioGroup>
            </ResponsiveContextMenuGroup>
            <ResponsiveContextMenuSeparator />
            <ResponsiveContextMenuSub>
              <ResponsiveContextMenuSubTrigger>
                Export
              </ResponsiveContextMenuSubTrigger>
              <ResponsiveContextMenuSubContent>
                <ResponsiveContextMenuItem onClick={onActionClick}>
                  Export CSV
                </ResponsiveContextMenuItem>
              </ResponsiveContextMenuSubContent>
            </ResponsiveContextMenuSub>
            <ResponsiveContextMenuFooter>
              <ResponsiveContextMenuClose render={<Button variant="outline" />}>
                Cancel
              </ResponsiveContextMenuClose>
            </ResponsiveContextMenuFooter>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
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

  it("renders ResponsiveContextMenuDemo cleanly across desktop and mobile with zero axe violations", async () => {
    await emulateFineDesktop(1200, 800)

    const desktopView = await render(<ResponsiveContextMenuDemo />)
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

    const mobileView = await render(<ResponsiveContextMenuDemo />)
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

    const actionsRef: { current: ResponsiveContextMenuActions | null } = {
      current: null,
    }

    const view = await render(
      <ResponsiveContextMenu
        actionsRef={actionsRef}
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
      >
        <ResponsiveContextMenuTrigger>
          <div className="p-6">Resize target</div>
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuContent>
          <ResponsiveContextMenuItem>Inspect</ResponsiveContextMenuItem>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>,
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

  it("forwards closeParentOnEsc on ResponsiveContextMenuSub without warnings or axe violations", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await emulateFineDesktop(1200, 800)

    const renderMenu = (closeParentOnEsc: boolean) => (
      <main>
        <ResponsiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <ResponsiveContextMenuTrigger>
            <div className="p-6">Context target with closeParentOnEsc</div>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
            <ResponsiveContextMenuSub closeParentOnEsc={closeParentOnEsc}>
              <ResponsiveContextMenuSubTrigger>
                Export
              </ResponsiveContextMenuSubTrigger>
              <ResponsiveContextMenuSubContent>
                <ResponsiveContextMenuItem>CSV</ResponsiveContextMenuItem>
              </ResponsiveContextMenuSubContent>
            </ResponsiveContextMenuSub>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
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
      <ResponsiveContextMenu
        responsive={{ base: "drawer", lg: "context-menu" }}
        onOpenChange={(nextOpen, details) => {
          reasons.push(`${nextOpen}:${details.reason}`)
          if (nextOpen && veto) {
            details.cancel()
          }
        }}
      >
        <ResponsiveContextMenuTrigger data-testid="veto-ctx-trigger">
          <ContextMenuChildProbe />
          <ResponsiveContextMenuMobileTrigger
            visibility="always"
            data-testid="custom-render-mobile-trigger"
            render={<Button variant="outline">Actions</Button>}
          />
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuPortal>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenuPortal>
      </ResponsiveContextMenu>,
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
      const { state } = useResponsiveOverlay()
      useEffect(() => {
        if (state.surface !== "context-menu") {
          fallbackMountCount.current += 1
        }
      }, [state.surface])
      return null
    }

    const lazyView = await render(
      <ResponsiveContextMenu
        responsive={{ base: "drawer", lg: "context-menu" }}
      >
        <ResponsiveContextMenuTrigger>
          <div className="p-6">Idle desktop row</div>
          <ResponsiveContextMenuMobileTrigger visibility="always" />
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuPortal>
          <ResponsiveContextMenuContent>
            <FallbackMountProbe />
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenuPortal>
      </ResponsiveContextMenu>,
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
          <ResponsiveContextMenu
            responsive={{ base: "drawer", lg: "context-menu" }}
          >
            <ResponsiveContextMenuTrigger>
              <span>Row inside form</span>
              <ResponsiveContextMenuMobileTrigger
                visibility="always"
                render={<button form="ctx-mobile-form" />}
              >
                Native trigger
              </ResponsiveContextMenuMobileTrigger>
            </ResponsiveContextMenuTrigger>
            <ResponsiveContextMenuPortal>
              <ResponsiveContextMenuContent>
                <ResponsiveContextMenuItem>Edit</ResponsiveContextMenuItem>
              </ResponsiveContextMenuContent>
            </ResponsiveContextMenuPortal>
          </ResponsiveContextMenu>
        </form>

        <ResponsiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <ResponsiveContextMenuTrigger>
            <ResponsiveContextMenuMobileTrigger
              visibility="always"
              nativeButton={false}
              render={<div data-testid="non-native-mobile-trigger" />}
            >
              Non-native trigger
              <input aria-label="Nested inline filter" />
            </ResponsiveContextMenuMobileTrigger>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuPortal>
            <ResponsiveContextMenuContent>
              <ResponsiveContextMenuItem>Inspect</ResponsiveContextMenuItem>
            </ResponsiveContextMenuContent>
          </ResponsiveContextMenuPortal>
        </ResponsiveContextMenu>

        <ResponsiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <ResponsiveContextMenuTrigger>
            <ResponsiveContextMenuMobileTrigger
              visibility="always"
              nativeButton={false}
              disabled
              render={<div data-testid="disabled-non-native-trigger" />}
            >
              Disabled non-native
            </ResponsiveContextMenuMobileTrigger>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuPortal>
            <ResponsiveContextMenuContent>
              <ResponsiveContextMenuItem>Blocked</ResponsiveContextMenuItem>
            </ResponsiveContextMenuContent>
          </ResponsiveContextMenuPortal>
        </ResponsiveContextMenu>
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
          <ResponsiveContextMenu
            responsive={{ base: "drawer", lg: "context-menu" }}
          >
            <ResponsiveContextMenuTrigger>
              {swapTrigger ? (
                <ResponsiveContextMenuMobileTrigger
                  key="second"
                  visibility="always"
                >
                  Replacement Trigger
                </ResponsiveContextMenuMobileTrigger>
              ) : (
                <ResponsiveContextMenuMobileTrigger
                  key="first"
                  visibility="always"
                >
                  Original Trigger
                </ResponsiveContextMenuMobileTrigger>
              )}
            </ResponsiveContextMenuTrigger>
            <ResponsiveContextMenuPortal>
              <ResponsiveContextMenuContent>
                <ResponsiveContextMenuItem
                  closeOnClick={false}
                  onClick={() => setSwapTrigger(true)}
                >
                  Swap Trigger
                </ResponsiveContextMenuItem>
              </ResponsiveContextMenuContent>
            </ResponsiveContextMenuPortal>
          </ResponsiveContextMenu>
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
      const { state } = useResponsiveOverlay()
      return (
        <output data-testid="ctx-modal-probe">{String(state.modal)}</output>
      )
    }

    const nativeView = await render(
      <ResponsiveContextMenu
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
        modal={false}
      >
        <ModalProbe />
        <ResponsiveContextMenuTrigger
          data-testid="touch-guard-trigger"
          style={(s) => ({ opacity: s.open ? 0.9 : 1 })}
        >
          <span>Touch guard target</span>
          <ResponsiveContextMenuMobileTrigger />
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuContent defaultAriaLabel="Row Actions">
          <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          <ResponsiveContextMenuSub disabled>
            <ResponsiveContextMenuSubTrigger>
              Locked Sub
            </ResponsiveContextMenuSubTrigger>
            <ResponsiveContextMenuItem>
              Locked Direct Child
            </ResponsiveContextMenuItem>
          </ResponsiveContextMenuSub>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>,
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
        <ResponsiveContextMenu
          responsive={{ base: "sheet" }}
          disabled={disabled}
        >
          <ResponsiveContextMenuTrigger>
            <ResponsiveContextMenuMobileTrigger />
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Ghost Item</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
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
        <ResponsiveContextMenu responsive={{ base: "sheet" }} open={open}>
          <ResponsiveContextMenuTrigger>
            <ResponsiveContextMenuMobileTrigger />
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuSub
              id="ctx-ctrl-sub"
              onOpenChange={onSubChange}
            >
              <ResponsiveContextMenuSubTrigger>
                Export
              </ResponsiveContextMenuSubTrigger>
              <ResponsiveContextMenuSubContent>
                <ResponsiveContextMenuItem closeOnClick={false}>
                  PDF
                </ResponsiveContextMenuItem>
              </ResponsiveContextMenuSubContent>
            </ResponsiveContextMenuSub>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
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
        <ResponsiveContextMenu
          // @ts-expect-error Base UI ContextMenu.Root is unconditionally modal
          modal={{ "context-menu": false }}
        />
        <ResponsiveContextMenu
          // @ts-expect-error closeParentOnEsc was deprecated/no-op on ContextMenu.Root
          closeParentOnEsc
        />
      </>
    )
    expect(typeof typeChecks).toBe("function")
  })
})
