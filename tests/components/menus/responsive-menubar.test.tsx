import { Profiler, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { ResponsiveMenubarDemo } from "../../../registry/base/examples/menus/responsive-menubar-demo"
import { Button } from "@/components/ui/button"
import {
  ResponsiveMenubar,
  ResponsiveMenubarCheckboxItem,
  ResponsiveMenubarClose,
  ResponsiveMenubarContent,
  ResponsiveMenubarDescription,
  ResponsiveMenubarFooter,
  ResponsiveMenubarGroup,
  ResponsiveMenubarHeader,
  ResponsiveMenubarItem,
  ResponsiveMenubarLabel,
  ResponsiveMenubarMenu,
  ResponsiveMenubarMobileTrigger,
  ResponsiveMenubarPortal,
  ResponsiveMenubarRadioGroup,
  ResponsiveMenubarRadioItem,
  ResponsiveMenubarSeparator,
  ResponsiveMenubarShortcut,
  ResponsiveMenubarSub,
  ResponsiveMenubarSubContent,
  ResponsiveMenubarSubTrigger,
  ResponsiveMenubarTitle,
  ResponsiveMenubarTrigger,
} from "@/components/ui/responsive-menubar"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { runPortalAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  expectFocusRingUnclipped,
  isScrollUnlocked,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("ResponsiveMenubar", () => {
  it("hydrates SSR renderToString markup cleanly with zero warnings on desktop and mobile", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // Desktop "menubar" Surface
    await page.viewport(1200, 800)
    const desktopElement = (
      <ResponsiveMenubar>
        <ResponsiveMenubarMenu>
          <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
          <ResponsiveMenubarContent>
            <ResponsiveMenubarItem>
              New Tab
              <ResponsiveMenubarShortcut>⌘T</ResponsiveMenubarShortcut>
            </ResponsiveMenubarItem>
          </ResponsiveMenubarContent>
        </ResponsiveMenubarMenu>
      </ResponsiveMenubar>
    )

    const desktopContainer = document.createElement("div")
    desktopContainer.innerHTML = renderToString(desktopElement)
    document.body.appendChild(desktopContainer)
    const desktopRoot = hydrateRoot(desktopContainer, desktopElement)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    await page.getByRole("menuitem", { name: "File" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: /New Tab/ }))
      .toBeVisible()

    desktopRoot.unmount()
    desktopContainer.remove()

    // Mobile "drawer" Surface
    await page.viewport(390, 844)
    const mobileElement = (
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveMenubar>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </ResponsiveProvider>
    )

    const mobileContainer = document.createElement("div")
    mobileContainer.innerHTML = renderToString(mobileElement)
    document.body.appendChild(mobileContainer)
    const mobileRoot = hydrateRoot(mobileContainer, mobileElement)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    await page.getByRole("button", { name: "Menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "drawer")

    mobileRoot.unmount()
    mobileContainer.remove()
  })

  it("isolates menu/menubar primitives, supports compact & mobile triggers, menuLabel/Title AccName, overlayClassName, and axe", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    const responsive = {
      base: { surface: "drawer", edge: "bottom" },
      sm: { surface: "sheet", edge: "right" },
      lg: "menubar",
    } as const

    // 1. Desktop "menubar" Surface with modal="trap-focus" (narrows to true, zero nested-menu warnings)
    await page.viewport(1200, 800)
    const desktopView = await render(
      <main>
        <ResponsiveMenubar
          responsive={responsive}
          modal="trap-focus"
          className="ring-1"
          overlayClassName="shadow-xl"
        >
          <ResponsiveMenubarHeader>
            <ResponsiveMenubarTitle>Workspace Commands</ResponsiveMenubarTitle>
            <ResponsiveMenubarDescription>
              Application actions
            </ResponsiveMenubarDescription>
          </ResponsiveMenubarHeader>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarPortal>
              <ResponsiveMenubarContent>
                <ResponsiveMenubarGroup>
                  <ResponsiveMenubarLabel>Document</ResponsiveMenubarLabel>
                  <ResponsiveMenubarItem>
                    New Tab
                    <ResponsiveMenubarShortcut>⌘T</ResponsiveMenubarShortcut>
                  </ResponsiveMenubarItem>
                </ResponsiveMenubarGroup>
                <ResponsiveMenubarSeparator />
                <ResponsiveMenubarItem>Print</ResponsiveMenubarItem>
              </ResponsiveMenubarContent>
            </ResponsiveMenubarPortal>
          </ResponsiveMenubarMenu>
          <ResponsiveMenubarFooter>
            <ResponsiveMenubarClose render={<Button variant="outline" />}>
              Close
            </ResponsiveMenubarClose>
          </ResponsiveMenubarFooter>
        </ResponsiveMenubar>
      </main>,
    )

    const menubarEl = document.querySelector<HTMLElement>(
      '[data-slot="menubar"]',
    )
    expect(menubarEl).not.toBeNull()
    expect(menubarEl?.getAttribute("data-surface")).toBe("menubar")
    expect(menubarEl?.classList.contains("ring-1")).toBe(true)
    expect(menubarEl?.classList.contains("shadow-xl")).toBe(false)
    // Opt-in Action Sheet helpers return null on "menubar"
    expect(document.body.textContent).not.toContain("Workspace Commands")
    expect(document.querySelector('[data-slot="drawer-trigger"]')).toBeNull()
    expect(document.querySelector('[data-slot="sheet-trigger"]')).toBeNull()

    await page.getByRole("menuitem", { name: "File" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: /New Tab/ }))
      .toBeVisible()
    expect(warnSpy).not.toHaveBeenCalled()
    expect(errorSpy).not.toHaveBeenCalled()

    const menubarAxe = await runPortalAxe()
    expect(menubarAxe.violations).toEqual([])
    await desktopView.unmount()

    // 2. Drawer Surface without Title -> menuLabel provides button text AND root dialog aria-label
    await page.viewport(390, 844)
    const drawerFallbackView = await render(
      <main>
        <ResponsiveMenubar
          responsive={responsive}
          menuLabel="App Menu"
          className="ring-1"
          overlayClassName="shadow-xl"
        >
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarPortal>
              <ResponsiveMenubarContent>
                <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
              </ResponsiveMenubarContent>
            </ResponsiveMenubarPortal>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </main>,
    )

    // Zero @base-ui/react/menu or menubar DOM outside "menubar"
    expect(document.querySelector('[role="menubar"]')).toBeNull()
    expect(document.querySelector('[data-slot="menubar"]')).toBeNull()
    expect(document.querySelector('[data-slot="menubar-trigger"]')).toBeNull()
    expect(document.querySelector('[data-slot="menubar-content"]')).toBeNull()

    const wrapper = document.querySelector<HTMLElement>(
      '[data-slot="responsive-menubar"]',
    )
    expect(wrapper?.classList.contains("ring-1")).toBe(true)
    expect(wrapper?.classList.contains("shadow-xl")).toBe(false)

    const defaultBtn = page.getByRole("button", { name: "App Menu" })
    await expect.element(defaultBtn).toBeVisible()
    expect(defaultBtn.element().querySelector("svg")).not.toBeNull()
    // Fine pointer does not stamp an unsolicited 44px ::after hit-pad; coarse pointer expands ::after to >= 44x44px
    const fineBtnAfter = getComputedStyle(defaultBtn.element(), "::after")
    expect(fineBtnAfter.content).toBe("none")
    if (await emulateCoarseTouch(375, 812)) {
      const coarseBtnAfter = getComputedStyle(defaultBtn.element(), "::after")
      expect(parseFloat(coarseBtnAfter.minHeight)).toBeGreaterThanOrEqual(44)
      expect(parseFloat(coarseBtnAfter.minWidth)).toBeGreaterThanOrEqual(44)
      await resetEmulation()
      await page.viewport(375, 812)
      await nextFrames(2)
    }

    await defaultBtn.click()
    const drawerDialog = page.getByRole("dialog", { name: "App Menu" })
    await expect.element(drawerDialog).toBeVisible()
    expect(drawerDialog.element().getAttribute("aria-label")).toBe("App Menu")
    expect(drawerDialog.element().classList.contains("shadow-xl")).toBe(true)
    expect(document.querySelector('[data-slot="menubar-content"]')).toBeNull()

    const drawerFallbackAxe = await runPortalAxe()
    expect(drawerFallbackAxe.violations).toEqual([])
    await drawerFallbackView.unmount()

    // 3. Sheet Surface with Title (supersedes menuLabel aria-label) + composable ResponsiveMenubarMobileTrigger + Close
    await page.viewport(700, 800)
    const sheetCustomView = await render(
      <main>
        <ResponsiveMenubar
          responsive={responsive}
          menuLabel="Fallback Label"
          className="ring-1"
          overlayClassName="shadow-xl"
        >
          <ResponsiveMenubarMobileTrigger
            render={<Button variant="secondary" />}
          >
            Open Commands
          </ResponsiveMenubarMobileTrigger>
          <ResponsiveMenubarHeader>
            <ResponsiveMenubarTitle>Editor Commands</ResponsiveMenubarTitle>
            <ResponsiveMenubarDescription>
              Choose a category
            </ResponsiveMenubarDescription>
          </ResponsiveMenubarHeader>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
            <ResponsiveMenubarPortal>
              <ResponsiveMenubarContent>
                <ResponsiveMenubarItem>Undo</ResponsiveMenubarItem>
              </ResponsiveMenubarContent>
            </ResponsiveMenubarPortal>
          </ResponsiveMenubarMenu>
          <ResponsiveMenubarFooter>
            <ResponsiveMenubarClose render={<Button variant="outline" />}>
              Dismiss Menu
            </ResponsiveMenubarClose>
          </ResponsiveMenubarFooter>
        </ResponsiveMenubar>
      </main>,
    )

    expect(document.querySelector('[role="menubar"]')).toBeNull()
    expect(document.querySelector('[data-slot="menubar"]')).toBeNull()

    const customTrigger = page.getByRole("button", { name: "Open Commands" })
    await expect.element(customTrigger).toBeVisible()
    expect(customTrigger.element().getAttribute("data-slot")).toBe(
      "sheet-trigger",
    )
    expect(customTrigger.element().getAttribute("data-menubar-part")).toBe(
      "mobile-trigger",
    )
    await customTrigger.click()

    const sheetDialog = page.getByRole("dialog", { name: "Editor Commands" })
    await expect.element(sheetDialog).toBeVisible()
    // Title supersedes menuLabel aria-label fallback
    expect(sheetDialog.element().getAttribute("aria-label")).toBeNull()
    expect(sheetDialog.element().getAttribute("aria-labelledby")).toBeTruthy()
    expect(sheetDialog.element().classList.contains("shadow-xl")).toBe(true)

    const sheetAxe = await runPortalAxe()
    expect(sheetAxe.violations).toEqual([])

    await page.getByRole("button", { name: "Dismiss Menu" }).click()
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)
    await expect
      .poll(() => document.activeElement)
      .toBe(customTrigger.element())
    await sheetCustomView.unmount()
  })

  it("supports 2-level Root -> Menu -> Sub drill-down on Drawer with single-level Back/Escape focus return and depth-2 closeAll cleanup", async () => {
    const onEmailLink = vi.fn()
    await page.viewport(390, 844)

    const view = await render(
      <main className="min-h-[2000px]">
        <ResponsiveMenubar responsive="lg">
          <ResponsiveMenubarHeader>
            <ResponsiveMenubarTitle>App Menu</ResponsiveMenubarTitle>
          </ResponsiveMenubarHeader>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
              <ResponsiveMenubarSub>
                <ResponsiveMenubarSubTrigger>Share</ResponsiveMenubarSubTrigger>
                <ResponsiveMenubarSubContent>
                  <ResponsiveMenubarItem onClick={onEmailLink}>
                    Email link
                  </ResponsiveMenubarItem>
                  <ResponsiveMenubarItem>Messages</ResponsiveMenubarItem>
                </ResponsiveMenubarSubContent>
              </ResponsiveMenubarSub>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Undo</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </main>,
    )

    // Open Root Drawer (depth 0)
    const launcher = page.getByRole("button", { name: "Menu" })
    await launcher.click()
    const fileTrigger = page.getByRole("menuitem", { name: "File" })
    await expect.element(fileTrigger).toBeVisible()
    expect(document.querySelectorAll('[data-slot="drawer-popup"]').length).toBe(
      1,
    )

    // Drill into Depth 1 (File)
    await fileTrigger.click()
    const shareTrigger = page.getByRole("menuitem", { name: "Share" })
    await expect.element(shareTrigger).toBeVisible()
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(2)

    // Parent Drawer gets Base UI nested-drawer indicator
    await expect
      .poll(() =>
        document
          .querySelectorAll('[data-slot="drawer-popup"]')[0]
          ?.hasAttribute("data-nested-drawer-open"),
      )
      .toBe(true)

    const depth1Axe = await runPortalAxe()
    expect(depth1Axe.violations).toEqual([])

    // Drill into Depth 2 (Share)
    await shareTrigger.click()
    const emailLink = page.getByRole("menuitem", { name: "Email link" })
    await expect.element(emailLink).toBeVisible()
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(3)

    const depth2Axe = await runPortalAxe()
    expect(depth2Axe.violations).toEqual([])

    // Back button at Depth 2 pops ONLY Depth 2 and restores focus to Share trigger
    const popupsAtDepth2 = document.querySelectorAll<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )
    const depth2Back = popupsAtDepth2[2]!.querySelector<HTMLButtonElement>(
      '[data-slot="drawer-close"]',
    )!
    depth2Back.click()

    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(2)
    await expect.element(shareTrigger).toBeVisible()
    await expect.poll(() => document.activeElement).toBe(shareTrigger.element())

    // Re-enter Depth 2, then press Escape -> pops ONLY Depth 2 and restores focus to Share trigger
    await shareTrigger.click()
    await expect.element(emailLink).toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(2)
    await expect.poll(() => document.activeElement).toBe(shareTrigger.element())

    // Press Escape at Depth 1 -> pops ONLY Depth 1 and restores focus to File trigger
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(1)
    await expect.poll(() => document.activeElement).toBe(fileTrigger.element())

    // Re-enter Depth 1 -> Depth 2 -> click leaf Item -> closeAll closes all 3 Drawers, unlocks scroll, restores focus to launcher
    await fileTrigger.click()
    await expect.element(shareTrigger).toBeVisible()
    await shareTrigger.click()
    await expect.element(emailLink).toBeVisible()
    await emailLink.click()

    expect(onEmailLink).toHaveBeenCalledTimes(1)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(0)
    await expect.poll(() => isScrollUnlocked()).toBe(true)
    await expect.poll(() => document.activeElement).toBe(launcher.element())

    await view.unmount()
  })

  it("supports 2-level Root -> Menu -> Sub drill-down on Sheet via single-portal ActionSheetDrilldownProvider, Escape details.cancel() + pop(), and depth-2 closeAll cleanup", async () => {
    const onEmailLink = vi.fn()
    await page.viewport(700, 800)

    const view = await render(
      <main className="min-h-[2000px]">
        <ResponsiveMenubar
          responsive={{ base: "drawer", sm: "sheet", lg: "menubar" }}
        >
          <ResponsiveMenubarHeader>
            <ResponsiveMenubarTitle>App Menu</ResponsiveMenubarTitle>
          </ResponsiveMenubarHeader>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
              <ResponsiveMenubarSub>
                <ResponsiveMenubarSubTrigger>Share</ResponsiveMenubarSubTrigger>
                <ResponsiveMenubarSubContent>
                  <ResponsiveMenubarItem onClick={onEmailLink}>
                    Email link
                  </ResponsiveMenubarItem>
                </ResponsiveMenubarSubContent>
              </ResponsiveMenubarSub>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Undo</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </main>,
    )

    // Open Root Sheet (depth 0)
    const launcher = page.getByRole("button", { name: "Menu" })
    await launcher.click()
    const fileTrigger = page.getByRole("menuitem", { name: "File" })
    await expect.element(fileTrigger).toBeVisible()
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)

    // Drill into Depth 1 (File)
    await fileTrigger.click()
    const shareTrigger = page.getByRole("menuitem", { name: "Share" })
    await expect.element(shareTrigger).toBeVisible()
    // Single portal, zero double backdrops
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)
    expect(
      document.querySelector<HTMLElement>('[data-slot="drilldown-root"]')
        ?.hidden,
    ).toBe(true)

    const depth1Axe = await runPortalAxe()
    expect(depth1Axe.violations).toEqual([])

    // Drill into Depth 2 (Share)
    await shareTrigger.click()
    const emailLink = page.getByRole("menuitem", { name: "Email link" })
    await expect.element(emailLink).toBeVisible()
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)
    const subPanels = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-slot="action-sheet-sub-content"]',
      ),
    )
    expect(subPanels.length).toBe(2)
    expect(subPanels[0]!.hidden).toBe(true)
    expect(subPanels[1]!.hidden).toBe(false)

    const depth2Axe = await runPortalAxe()
    expect(depth2Axe.violations).toEqual([])

    // Escape at Depth 2 pops ONLY to Depth 1 via Sheet onOpenChange details.cancel() + pop()
    await userEvent.keyboard("{Escape}")
    await expect.element(shareTrigger).toBeVisible()
    await expect.poll(() => document.activeElement).toBe(shareTrigger.element())
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)

    // Back button at Depth 1 pops to Depth 0 and restores focus to File trigger
    const depth1Back = page.getByRole("button", { name: "Back" })
    await depth1Back.click()
    await expect.element(fileTrigger).toBeVisible()
    await expect.poll(() => document.activeElement).toBe(fileTrigger.element())

    // Drill Depth 0 -> Depth 1 -> Depth 2 and click leaf Item -> closeAll closes Sheet, unlocks scroll, restores focus
    await fileTrigger.click()
    await expect.element(shareTrigger).toBeVisible()
    await shareTrigger.click()
    await expect.element(emailLink).toBeVisible()
    await emailLink.click()

    expect(onEmailLink).toHaveBeenCalledTimes(1)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)
    await expect.poll(() => isScrollUnlocked()).toBe(true)
    await expect.poll(() => document.activeElement).toBe(launcher.element())

    // Open again and verify Escape at depth 0 closes Sheet cleanly
    await launcher.click()
    await expect.element(fileTrigger).toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)
    await expect.poll(() => document.activeElement).toBe(launcher.element())

    await view.unmount()
  })

  it("defaults CheckboxItem and RadioItem closeOnClick=false, preserves state across in-Sheet drill-in/back transitions, and honors explicit closeOnClick={true}", async () => {
    function StatefulMenubarHarness() {
      const [bookmarks, setBookmarks] = useState(false)
      const [layout, setLayout] = useState("compact")

      return (
        <ResponsiveMenubar
          responsive={{ base: "drawer", sm: "sheet", lg: "menubar" }}
        >
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>View</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarCheckboxItem
                checked={bookmarks}
                onCheckedChange={(next) => setBookmarks(next)}
              >
                Show Bookmarks
              </ResponsiveMenubarCheckboxItem>
              <ResponsiveMenubarCheckboxItem defaultChecked={false}>
                Uncontrolled Grid
              </ResponsiveMenubarCheckboxItem>
              <ResponsiveMenubarCheckboxItem
                defaultChecked={false}
                closeOnClick
              >
                Toggle And Close
              </ResponsiveMenubarCheckboxItem>
              <ResponsiveMenubarRadioGroup
                value={layout}
                onValueChange={(next) => setLayout(next)}
              >
                <ResponsiveMenubarRadioItem value="compact">
                  Compact
                </ResponsiveMenubarRadioItem>
                <ResponsiveMenubarRadioItem value="comfortable">
                  Comfortable
                </ResponsiveMenubarRadioItem>
                <ResponsiveMenubarRadioItem value="spacious" closeOnClick>
                  Spacious Close
                </ResponsiveMenubarRadioItem>
              </ResponsiveMenubarRadioGroup>
              <ResponsiveMenubarRadioGroup defaultValue="light">
                <ResponsiveMenubarRadioItem value="light">
                  Light Theme
                </ResponsiveMenubarRadioItem>
                <ResponsiveMenubarRadioItem value="dark">
                  Dark Theme
                </ResponsiveMenubarRadioItem>
              </ResponsiveMenubarRadioGroup>
              <ResponsiveMenubarSub>
                <ResponsiveMenubarSubTrigger>Zoom</ResponsiveMenubarSubTrigger>
                <ResponsiveMenubarSubContent>
                  <ResponsiveMenubarItem>Zoom In</ResponsiveMenubarItem>
                </ResponsiveMenubarSubContent>
              </ResponsiveMenubarSub>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      )
    }

    // 1. Sheet Surface: closeOnClick=false default + uncontrolled child drill-in survival + controlled sibling menu survival + closeOnClick={true}
    await page.viewport(700, 800)
    const sheetView = await render(<StatefulMenubarHarness />)

    const launcher = page.getByRole("button", { name: "Menu" })
    await launcher.click()
    await page.getByRole("menuitem", { name: "View" }).click()

    const bookmarksItem = page.getByRole("menuitemcheckbox", {
      name: "Show Bookmarks",
    })
    const uncontrolledGrid = page.getByRole("menuitemcheckbox", {
      name: "Uncontrolled Grid",
    })
    const comfortableRadio = page.getByRole("menuitemradio", {
      name: "Comfortable",
    })
    const darkThemeRadio = page.getByRole("menuitemradio", {
      name: "Dark Theme",
    })

    // Toggle checkboxes and radios -> Sheet stays open (closeOnClick = false default)
    await bookmarksItem.click()
    await uncontrolledGrid.click()
    await comfortableRadio.click()
    await darkThemeRadio.click()

    await expect.element(bookmarksItem).toHaveAttribute("aria-checked", "true")
    await expect
      .element(uncontrolledGrid)
      .toHaveAttribute("aria-checked", "true")
    await expect
      .element(comfortableRadio)
      .toHaveAttribute("aria-checked", "true")
    await expect.element(darkThemeRadio).toHaveAttribute("aria-checked", "true")
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)

    // Drill into child Sub ("Zoom") and Back -> BOTH uncontrolled and controlled state survive!
    await page.getByRole("menuitem", { name: "Zoom" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Zoom In" }))
      .toBeVisible()
    await userEvent.keyboard("{Escape}")

    await expect.element(bookmarksItem).toHaveAttribute("aria-checked", "true")
    await expect
      .element(uncontrolledGrid)
      .toHaveAttribute("aria-checked", "true")
    await expect
      .element(comfortableRadio)
      .toHaveAttribute("aria-checked", "true")
    await expect.element(darkThemeRadio).toHaveAttribute("aria-checked", "true")

    // Go Back to Root -> visit sibling menu ("File") -> Back -> return to "View" -> controlled state survives!
    await userEvent.keyboard("{Escape}")
    await page.getByRole("menuitem", { name: "File" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "New Tab" }))
      .toBeVisible()
    await userEvent.keyboard("{Escape}")
    await page.getByRole("menuitem", { name: "View" }).click()

    await expect.element(bookmarksItem).toHaveAttribute("aria-checked", "true")
    await expect
      .element(comfortableRadio)
      .toHaveAttribute("aria-checked", "true")

    // Explicit closeOnClick={true} on CheckboxItem closes Sheet
    await page
      .getByRole("menuitemcheckbox", { name: "Toggle And Close" })
      .click()
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)

    // Reopen and verify explicit closeOnClick={true} on RadioItem closes Sheet
    await launcher.click()
    await page.getByRole("menuitem", { name: "View" }).click()
    await page.getByRole("menuitemradio", { name: "Spacious Close" }).click()
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)

    await sheetView.unmount()

    // 2. Desktop "menubar" Surface: verify closeOnClick=false default and closeOnClick={true} override
    await page.viewport(1200, 800)
    const desktopView = await render(<StatefulMenubarHarness />)
    await page.getByRole("menuitem", { name: "View" }).click()

    const desktopBookmarks = page.getByRole("menuitemcheckbox", {
      name: "Show Bookmarks",
    })
    const desktopComfortable = page.getByRole("menuitemradio", {
      name: "Comfortable",
    })

    await desktopBookmarks.click()
    await expect
      .element(desktopBookmarks)
      .toHaveAttribute("aria-checked", "true")
    await desktopComfortable.click()
    await expect
      .element(desktopComfortable)
      .toHaveAttribute("aria-checked", "true")

    // Explicit closeOnClick={true} closes menu on "menubar"
    await page.getByRole("menuitemradio", { name: "Spacious Close" }).click()
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="menubar-content"]').length,
      )
      .toBe(0)

    await desktopView.unmount()
  })

  it("adapts Shortcut and touch target heights strictly via pure CSS across pure-touch, hybrid iPad + Magic Keyboard, and Drawer", async () => {
    const responsive = {
      base: "drawer",
      sm: "sheet",
      lg: "menubar",
    } as const

    function InputCapabilityHarness() {
      return (
        <ResponsiveMenubar responsive={responsive}>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>
                New Tab
                <ResponsiveMenubarShortcut>⌘T</ResponsiveMenubarShortcut>
              </ResponsiveMenubarItem>
              <ResponsiveMenubarCheckboxItem defaultChecked>
                Auto Save
              </ResponsiveMenubarCheckboxItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      )
    }

    const session = cdp()

    // 1. Pure touch (pointer: coarse + any-hover: none) on "menubar" -> Shortcut hidden, rows >= 44px
    await emulateCoarseTouch(1200, 800, { settleFrames: 0 })
    const pureTouchMenubarView = await render(<InputCapabilityHarness />)
    await nextFrames(2)

    expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)
    expect(window.matchMedia("(any-hover: none)").matches).toBe(true)

    const fileTrigger = page.getByRole("menuitem", { name: "File" })
    expect(
      fileTrigger.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)
    await fileTrigger.click()

    const newTabItem = page.getByRole("menuitem", { name: /New Tab/ })
    await expect.element(newTabItem).toBeVisible()
    await expect
      .poll(() => newTabItem.element().getBoundingClientRect().height)
      .toBeGreaterThanOrEqual(44)
    const autoSaveItem = page.getByRole("menuitemcheckbox", {
      name: "Auto Save",
    })
    await expect
      .poll(() => autoSaveItem.element().getBoundingClientRect().height)
      .toBeGreaterThanOrEqual(44)
    const menubarShortcut = document.querySelector<HTMLElement>(
      '[data-slot="menubar-shortcut"]',
    )
    expect(menubarShortcut).not.toBeNull()
    expect(getComputedStyle(menubarShortcut!).display).toBe("none")

    // 2. Hybrid touch + hover (any-hover: hover, e.g. iPad + Magic Keyboard) on "menubar" -> Shortcut VISIBLE!
    await resetEmulation()
    await page.viewport(1200, 800)
    await session.send("Emulation.setEmitTouchEventsForMouse", {
      enabled: true,
      configuration: "desktop",
    })
    await nextFrames(2)
    expect(window.matchMedia("(any-hover: hover)").matches).toBe(true)
    expect(getComputedStyle(menubarShortcut!).display).not.toBe("none")
    await pureTouchMenubarView.unmount()

    // 3. Sheet Surface: pure touch hides Shortcut, hybrid keeps Shortcut visible, rows >= 44px
    await resetEmulation()
    await emulateCoarseTouch(700, 800, { settleFrames: 0 })
    const sheetView = await render(<InputCapabilityHarness />)
    await nextFrames(2)
    expect(window.matchMedia("(any-hover: none)").matches).toBe(true)

    await page.getByRole("button", { name: "Menu" }).click()
    await page.getByRole("menuitem", { name: "File" }).click()

    const sheetNewTab = page.getByRole("menuitem", { name: /New Tab/ })
    await expect.element(sheetNewTab).toBeVisible()
    expect(
      sheetNewTab.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)
    const sheetShortcut = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-shortcut"]',
    )
    expect(sheetShortcut).not.toBeNull()
    expect(getComputedStyle(sheetShortcut!).display).toBe("none")

    await resetEmulation()
    await page.viewport(700, 800)
    await session.send("Emulation.setEmitTouchEventsForMouse", {
      enabled: true,
      configuration: "desktop",
    })
    await nextFrames(2)
    expect(window.matchMedia("(any-hover: hover)").matches).toBe(true)
    expect(getComputedStyle(sheetShortcut!).display).not.toBe("none")
    expect(
      sheetNewTab.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)
    await sheetView.unmount()

    // 4. Drawer Surface: omits Shortcut (null) and enforces >= 44px rows
    await resetEmulation()
    await page.viewport(390, 844)
    const drawerView = await render(<InputCapabilityHarness />)
    await page.getByRole("button", { name: "Menu" }).click()
    await page.getByRole("menuitem", { name: "File" }).click()

    const drawerNewTab = page.getByRole("menuitem", { name: "New Tab" })
    await expect.element(drawerNewTab).toBeVisible()
    expect(
      drawerNewTab.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)
    expect(
      document.querySelector('[data-slot="action-sheet-shortcut"]'),
    ).toBeNull()
    expect(document.querySelector('[data-slot="menubar-shortcut"]')).toBeNull()
    await drawerView.unmount()
  })

  it("cascades disabled from root and per-menu across all 3 Surfaces and forwards loopFocus cleanly", async () => {
    const responsive = {
      base: "drawer",
      sm: "sheet",
      lg: "menubar",
    } as const

    // 1. Root disabled on "menubar", "drawer", and "sheet"
    for (const { width, isNative } of [
      { width: 1200, isNative: true },
      { width: 390, isNative: false },
      { width: 700, isNative: false },
    ]) {
      await page.viewport(width, 800)
      const view = await render(
        <ResponsiveMenubar responsive={responsive} disabled>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>,
      )

      if (isNative) {
        const trigger = page.getByRole("menuitem", { name: "File" })
        expect(trigger.element().hasAttribute("data-disabled")).toBe(true)
      } else {
        const launcher = page.getByRole("button", { name: "Menu" })
        await expect.element(launcher).toBeDisabled()
      }
      await view.unmount()
    }

    // 2. Per-menu disabled cascade + loopFocus={false} on Sheet & Drawer
    await page.viewport(700, 800)
    const perMenuView = await render(
      <ResponsiveMenubar responsive={responsive} loopFocus={false}>
        <ResponsiveMenubarMenu disabled>
          <ResponsiveMenubarTrigger>Locked</ResponsiveMenubarTrigger>
          <ResponsiveMenubarContent>
            <ResponsiveMenubarItem>Secret</ResponsiveMenubarItem>
          </ResponsiveMenubarContent>
        </ResponsiveMenubarMenu>
        <ResponsiveMenubarMenu>
          <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
          <ResponsiveMenubarContent>
            <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            <ResponsiveMenubarItem>Print</ResponsiveMenubarItem>
          </ResponsiveMenubarContent>
        </ResponsiveMenubarMenu>
        <ResponsiveMenubarMenu>
          <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
          <ResponsiveMenubarContent>
            <ResponsiveMenubarItem>Undo</ResponsiveMenubarItem>
          </ResponsiveMenubarContent>
        </ResponsiveMenubarMenu>
      </ResponsiveMenubar>,
    )

    await page.getByRole("button", { name: "Menu" }).click()
    const lockedTrigger = page.getByRole("menuitem", { name: "Locked" })
    const fileTrigger = page.getByRole("menuitem", { name: "File" })
    const editTrigger = page.getByRole("menuitem", { name: "Edit" })

    await expect.element(lockedTrigger).toBeDisabled()
    await expect.element(fileTrigger).toBeEnabled()

    // Focus File (first enabled item), ArrowUp does NOT wrap when loopFocus={false}
    fileTrigger.element().focus()
    await userEvent.keyboard("{ArrowUp}")
    expect(document.activeElement).toBe(fileTrigger.element())

    // ArrowDown moves to Edit (last enabled item), another ArrowDown does NOT wrap
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(editTrigger.element())
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(editTrigger.element())

    await perMenuView.unmount()

    // 3. Per-menu disabled on "menubar"
    await page.viewport(1200, 800)
    const desktopPerMenuView = await render(
      <ResponsiveMenubar responsive={responsive}>
        <ResponsiveMenubarMenu disabled>
          <ResponsiveMenubarTrigger>Locked</ResponsiveMenubarTrigger>
          <ResponsiveMenubarContent>
            <ResponsiveMenubarItem>Secret</ResponsiveMenubarItem>
          </ResponsiveMenubarContent>
        </ResponsiveMenubarMenu>
        <ResponsiveMenubarMenu>
          <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
          <ResponsiveMenubarContent>
            <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
          </ResponsiveMenubarContent>
        </ResponsiveMenubarMenu>
      </ResponsiveMenubar>,
    )

    const desktopLocked = page.getByRole("menuitem", { name: "Locked" })
    expect(desktopLocked.element().hasAttribute("data-disabled")).toBe(true)
    await page.getByRole("menuitem", { name: "File" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "New Tab" }))
      .toBeVisible()

    await desktopPerMenuView.unmount()
  })

  it("handles live 'menubar' <-> 'drawer' <-> 'sheet' swaps and zero-unmount Drawer <-> Drawer edge morphs cleanly", async () => {
    // 1. Live Drawer <-> Sheet (keeps root open, resets drill-down depth) and Drawer/Sheet -> menubar (releases scroll locks, no ghost reopen)
    await page.viewport(390, 844)
    const swapView = await render(
      <main className="min-h-[2000px]">
        <ResponsiveMenubar
          responsive={{ base: "drawer", sm: "sheet", lg: "menubar" }}
        >
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Undo</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </main>,
    )

    // Open Drawer and drill into File (depth 1)
    await page.getByRole("button", { name: "Menu" }).click()
    await page.getByRole("menuitem", { name: "File" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "New Tab" }))
      .toBeVisible()

    // Resize live Drawer -> Sheet -> Sheet stays open at root (depth 0)!
    await page.viewport(700, 800)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(1)
    await expect
      .element(page.getByRole("menuitem", { name: "File" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("menuitem", { name: "Edit" }))
      .toBeVisible()

    // Drill into File on Sheet (depth 1), then resize live Sheet -> Drawer -> Drawer stays open at depth 0!
    await page.getByRole("menuitem", { name: "File" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "New Tab" }))
      .toBeVisible()

    await page.viewport(390, 844)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(1)
    await expect
      .element(page.getByRole("menuitem", { name: "File" }))
      .toBeVisible()

    // Resize live Drawer -> "menubar" -> Menubar renders, Drawer unmounts, scroll locks released!
    await page.viewport(1200, 800)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(0)
    await expect
      .element(page.getByRole("menuitem", { name: "File" }))
      .toBeVisible()
    expect(document.querySelector('[role="menubar"]')).not.toBeNull()
    await expect.poll(() => isScrollUnlocked()).toBe(true)

    // Resize back "menubar" -> Drawer -> does NOT ghost-reopen Drawer!
    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("button", { name: "Menu" }))
      .toBeVisible()
    expect(document.querySelectorAll('[data-slot="drawer-popup"]').length).toBe(
      0,
    )

    await swapView.unmount()

    // 2. Zero-unmount Drawer <-> Drawer edge morph (bottom <-> right)
    await page.viewport(390, 844)
    const morphView = await render(
      <ResponsiveMenubar
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          sm: { surface: "drawer", edge: "right" },
          lg: "menubar",
        }}
      >
        <ResponsiveMenubarMenu>
          <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
          <ResponsiveMenubarContent>
            <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
          </ResponsiveMenubarContent>
        </ResponsiveMenubarMenu>
      </ResponsiveMenubar>,
    )

    await page.getByRole("button", { name: "Menu" }).click()
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(1)

    const popupBefore = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )!
    expect(popupBefore.getAttribute("data-edge")).toBe("bottom")

    // Resize to sm (right Drawer edge) -> exact same DOM node stays mounted!
    await page.viewport(700, 800)
    await expect.poll(() => popupBefore.getAttribute("data-edge")).toBe("right")
    const popupAfter = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )
    expect(popupAfter).toBe(popupBefore)

    await morphView.unmount()
  })

  it("renders ResponsiveMenubarDemo cleanly across Drawer, Sheet, and Menubar with zero axe violations", async () => {
    // 1. Desktop "menubar"
    await page.viewport(1200, 800)
    const view = await render(
      <main>
        <ResponsiveMenubarDemo />
      </main>,
    )

    await expect
      .element(page.getByRole("menuitem", { name: "File" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("menuitem", { name: "Edit" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("menuitem", { name: "View" }))
      .toBeVisible()

    await page.getByRole("menuitem", { name: "View" }).click()
    const bookmarksCheckbox = page.getByRole("menuitemcheckbox", {
      name: "Always Show Bookmarks Bar",
    })
    await expect
      .element(bookmarksCheckbox)
      .toHaveAttribute("aria-checked", "true")
    await bookmarksCheckbox.click()
    await expect
      .element(bookmarksCheckbox)
      .toHaveAttribute("aria-checked", "false")

    const desktopAxe = await runPortalAxe()
    expect(desktopAxe.violations).toEqual([])

    // 2. Tablet "sheet"
    await page.viewport(700, 800)
    await page.getByRole("button", { name: "Menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Application Menu" }))
      .toBeVisible()
    const sheetAxe = await runPortalAxe()
    expect(sheetAxe.violations).toEqual([])
    await page.getByRole("button", { name: "Close" }).first().click()
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)

    // 3. Mobile "drawer"
    await page.viewport(390, 844)
    await page.getByRole("button", { name: "Menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Application Menu" }))
      .toBeVisible()
    const drawerAxe = await runPortalAxe()
    expect(drawerAxe.violations).toEqual([])

    await view.unmount()
  })

  it("supports composable ResponsiveMenubarMobileTrigger (null on menubar, render, disabled, showCloseButton, finalFocus) and host parity", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const responsive = {
      base: { surface: "drawer", edge: "bottom" },
      sm: { surface: "sheet", edge: "right" },
      lg: "menubar",
    } as const

    // 1. Desktop "menubar": MobileTrigger returns null; host-derived render and <button> attributes work
    await page.viewport(1200, 800)
    const parityView = await render(
      <main>
        <ResponsiveMenubar
          responsive={responsive}
          showCloseButton={false}
          render={<div data-custom-menubar="true" aria-label="Workspace" />}
        >
          <ResponsiveMenubarMobileTrigger
            render={(props, state) => (
              <Button
                {...props}
                variant="secondary"
                data-mobile-open={String(state.open)}
              >
                Workspace Menu
              </Button>
            )}
          />
          <ResponsiveMenubarHeader>
            <ResponsiveMenubarTitle>Workspace Menu</ResponsiveMenubarTitle>
          </ResponsiveMenubarHeader>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger
              type="button"
              name="file-menu"
              value="file"
              form="workspace-form"
            >
              File
            </ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent
              sideOffset={() => 10}
              render={<ul data-custom-content="true" />}
            >
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </main>,
    )

    const nativeNav = document.querySelector<HTMLElement>(
      'div[data-custom-menubar="true"]',
    )
    expect(nativeNav).not.toBeNull()
    expect(nativeNav?.getAttribute("role")).toBe("menubar")
    expect(
      document.querySelector('[data-menubar-part="mobile-trigger"]'),
    ).toBeNull()

    const nativeFileTrigger = page.getByRole("menuitem", { name: "File" })
    expect(nativeFileTrigger.element().getAttribute("type")).toBe("button")
    expect(nativeFileTrigger.element().getAttribute("name")).toBe("file-menu")
    expect(nativeFileTrigger.element().getAttribute("value")).toBe("file")
    expect(nativeFileTrigger.element().getAttribute("form")).toBe(
      "workspace-form",
    )

    await nativeFileTrigger.click()
    await expect
      .element(page.getByRole("menuitem", { name: "New Tab" }))
      .toBeVisible()
    expect(
      document.querySelector('ul[data-custom-content="true"]'),
    ).not.toBeNull()
    await userEvent.keyboard("{Escape}")

    // 2. Mobile "drawer": MobileTrigger renders host DrawerTrigger outside ActionSheetSurfaceContent,
    // render does NOT leak onto raw wrapper, and Content render works on Drawer
    await page.viewport(390, 844)
    const mobileLauncher = page.getByRole("button", { name: "Workspace Menu" })
    await expect.element(mobileLauncher).toBeVisible()
    expect(mobileLauncher.element().getAttribute("data-slot")).toBe(
      "drawer-trigger",
    )
    const adaptedWrapper = document.querySelector<HTMLElement>(
      '[data-slot="responsive-menubar"]',
    )
    expect(adaptedWrapper).not.toBeNull()
    expect(adaptedWrapper?.tagName).toBe("DIV")
    expect(adaptedWrapper?.hasAttribute("render")).toBe(false)
    expect(adaptedWrapper?.getAttribute("data-custom-menubar")).toBe("true")
    expect(adaptedWrapper?.getAttribute("aria-label")).toBe("Workspace")

    await mobileLauncher.click()
    const drawerFileTrigger = page.getByRole("menuitem", { name: "File" })
    await expect.element(drawerFileTrigger).toBeVisible()
    expect(drawerFileTrigger.element().getAttribute("name")).toBe("file-menu")
    expect(drawerFileTrigger.element().getAttribute("value")).toBe("file")
    expect(drawerFileTrigger.element().getAttribute("form")).toBe(
      "workspace-form",
    )

    await drawerFileTrigger.click()
    await expect
      .element(page.getByRole("menuitem", { name: "New Tab" }))
      .toBeVisible()
    expect(
      document.querySelector('ul[data-custom-content="true"]'),
    ).not.toBeNull()
    expect(document.querySelector('[data-slot="menubar-content"]')).toBeNull()

    const drawerAxe = await runPortalAxe()
    expect(drawerAxe.violations).toEqual([])

    // 3. Live Drawer -> Sheet swap while open: root showCloseButton={false} honored,
    // and closing restores finalFocus to the Sheet MobileTrigger
    await page.viewport(700, 800)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(1)
    expect(document.querySelector('[data-slot="sheet-close"]')).toBeNull()

    const sheetLauncher = document.querySelector<HTMLElement>(
      '[data-menubar-part="mobile-trigger"]',
    )
    expect(sheetLauncher?.getAttribute("data-slot")).toBe("sheet-trigger")

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)
    await expect.poll(() => document.activeElement).toBe(sheetLauncher)

    await parityView.unmount()

    // 4. Root disabled cascades into custom ResponsiveMenubarMobileTrigger
    await page.viewport(390, 844)
    const disabledView = await render(
      <main>
        <ResponsiveMenubar responsive={responsive} disabled>
          <ResponsiveMenubarMobileTrigger>
            Locked Launcher
          </ResponsiveMenubarMobileTrigger>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </main>,
    )

    const lockedLauncher = page.getByRole("button", { name: "Locked Launcher" })
    await expect.element(lockedLauncher).toBeDisabled()
    await disabledView.unmount()

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("supports wrapped custom ResponsiveMenubarMobileTrigger without static JSX inspection across SSR, hydration, Drawer, Sheet, and nativeButton/style parity (F-02, F-05)", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    function WrappedMobileLauncher() {
      return (
        <span data-testid="wrapped-launcher-shell">
          <ResponsiveMenubarMobileTrigger
            render={<Button variant="secondary" />}
          >
            Wrapped Launcher
          </ResponsiveMenubarMobileTrigger>
        </span>
      )
    }

    const responsive = {
      base: { surface: "drawer", edge: "bottom" },
      sm: { surface: "sheet", edge: "right" },
      lg: "menubar",
    } as const

    const buildTree = () => (
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveMenubar
          responsive={responsive}
          render={<nav data-testid="adapted-nav-root" />}
          style={(state) => ({
            opacity: state.hasSubmenuOpen ? 1 : 0.85,
          })}
        >
          <WrappedMobileLauncher />
          <ResponsiveMenubarHeader>
            <ResponsiveMenubarTitle>Wrapped Commands</ResponsiveMenubarTitle>
          </ResponsiveMenubarHeader>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger render={<div />} nativeButton={false}>
              File
            </ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New File</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Undo</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
          <ResponsiveMenubarFooter>
            <ResponsiveMenubarClose render={<Button variant="outline" />}>
              Close Menu
            </ResponsiveMenubarClose>
          </ResponsiveMenubarFooter>
        </ResponsiveMenubar>
      </ResponsiveProvider>
    )

    // 1. SSR + CSS check BEFORE hydration: wrapped trigger is visible, fallback trigger is hidden by CSS (zero duplicate visible buttons)
    await page.viewport(390, 844)
    const ssrHtml = renderToString(buildTree())
    const container = document.createElement("div")
    container.innerHTML = ssrHtml
    document.body.appendChild(container)

    const ssrVisibleTriggers = Array.from(
      container.querySelectorAll<HTMLElement>(
        '[data-menubar-part="mobile-trigger"]',
      ),
    ).filter((el) => getComputedStyle(el).display !== "none")
    expect(ssrVisibleTriggers).toHaveLength(1)
    expect(ssrVisibleTriggers[0]?.textContent).toContain("Wrapped Launcher")

    // 2. Hydrate cleanly with zero hydration warnings; client effect unmounts fallback trigger completely
    const root = hydrateRoot(container, buildTree())
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    expect(
      container.querySelectorAll('[data-menubar-part="mobile-trigger"]'),
    ).toHaveLength(1)

    // F-05: Custom render & function-form style work on adapted container
    const navRoot = page.getByTestId("adapted-nav-root")
    await expect.element(navRoot).toBeVisible()
    expect(navRoot.element().tagName).toBe("NAV")
    expect(navRoot.element().style.opacity).toBe("0.85")

    // 3. Click wrapped launcher -> Drawer opens with header, menus, keyboard roving nav, and function style updates
    await page.getByRole("button", { name: "Wrapped Launcher" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Wrapped Commands" }))
      .toBeVisible()
    expect(navRoot.element().style.opacity).toBe("1")

    const fileItem = page.getByRole("menuitem", { name: "File" })
    const editItem = page.getByRole("menuitem", { name: "Edit" })
    await expect.element(fileItem).toBeVisible()
    await expect.element(editItem).toBeVisible()
    // Non-native DrawerTrigger must emit zero Base UI warnings
    expect(warnSpy).not.toHaveBeenCalled()
    expect(errorSpy).not.toHaveBeenCalled()

    // ArrowDown roving focus works across portaled ResponsiveMenubarMenu items
    ;(fileItem.element() as HTMLElement).focus()
    await userEvent.keyboard("{ArrowDown}")
    await expect.element(editItem).toHaveFocus()

    // Click File -> opens nested Drawer submenu
    await fileItem.click()
    await expect
      .element(page.getByRole("menuitem", { name: "New File" }))
      .toBeVisible()

    // 4. Swap live to Sheet -> root header clears SheetClose; drill-down hides root header/footer & aligns SubHeader
    await page.viewport(700, 800)
    const sheetFileItem = page.getByRole("menuitem", { name: "File" })
    await expect.element(sheetFileItem).toBeVisible()
    expect(sheetFileItem.element().hasAttribute("nativebutton")).toBe(false)

    const sheetCloseBtn = page.getByRole("button", { name: "Close" }).element()
    const sheetRootHeader = document.querySelector<HTMLElement>(
      '[data-slot="sheet-header"]',
    )!
    const sheetRootTitle = document.querySelector<HTMLElement>(
      '[data-slot="sheet-title"]',
    )!
    const sheetRootFooter = document.querySelector<HTMLElement>(
      '[data-slot="sheet-footer"]',
    )!
    expect(sheetRootTitle.getBoundingClientRect().right).toBeLessThanOrEqual(
      sheetCloseBtn.getBoundingClientRect().left - 8,
    )

    await sheetFileItem.click()
    await expect
      .element(page.getByRole("menuitem", { name: "New File" }))
      .toBeVisible()
    expect(sheetRootHeader.getBoundingClientRect().height).toBe(0)
    expect(sheetRootFooter.getBoundingClientRect().height).toBe(0)

    const subHeader = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-sub-content"][data-active] [data-drilldown-part="sub-header"]',
    )!
    const subHeaderRect = subHeader.getBoundingClientRect()
    const closeRect = sheetCloseBtn.getBoundingClientRect()
    expect(
      Math.abs(
        subHeaderRect.top +
          subHeaderRect.height / 2 -
          (closeRect.top + closeRect.height / 2),
      ),
    ).toBeLessThanOrEqual(2)

    // Escape unwinds 1 drill-down level back to root, restoring root footer ("Close Menu")
    await userEvent.keyboard("{Escape}")
    await expect.element(sheetFileItem).toBeVisible()
    await page.getByRole("button", { name: "Close Menu" }).click()
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)

    root.unmount()
    container.remove()
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("preserves custom trigger focus return across controlled open={true} menubar->drawer/sheet resize and isolates consumer onFocus/onKeyDown from portaled submenu and chrome interactions", async () => {
    const onContainerFocus = vi.fn()
    const onContainerKeyDown = vi.fn()

    function WrappedTrigger() {
      return (
        <span data-testid="wrapped-custom-host">
          <ResponsiveMenubarMobileTrigger render={<Button variant="outline" />}>
            Custom Launcher
          </ResponsiveMenubarMobileTrigger>
        </span>
      )
    }

    function ControlledMenubarProbe() {
      const [open, setOpen] = useState(true)
      return (
        <main>
          <ResponsiveMenubar
            responsive={{ base: "drawer", sm: "sheet", lg: "menubar" }}
            open={open}
            onOpenChange={(nextOpen) => setOpen(nextOpen)}
            onFocus={onContainerFocus}
            onKeyDown={onContainerKeyDown}
          >
            <WrappedTrigger />
            <ResponsiveMenubarHeader>
              <ResponsiveMenubarTitle>Portal Guard</ResponsiveMenubarTitle>
              <button type="button" data-testid="header-portal-btn">
                Header Action
              </button>
            </ResponsiveMenubarHeader>
            <ResponsiveMenubarMenu>
              <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
              <ResponsiveMenubarContent>
                <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
                <ResponsiveMenubarItem>Save</ResponsiveMenubarItem>
              </ResponsiveMenubarContent>
            </ResponsiveMenubarMenu>
            <ResponsiveMenubarFooter>
              <ResponsiveMenubarClose render={<Button variant="outline" />}>
                Dismiss
              </ResponsiveMenubarClose>
            </ResponsiveMenubarFooter>
          </ResponsiveMenubar>
        </main>
      )
    }

    // 1. Mount on desktop "menubar" with open={true}, then resize live to "sheet"
    await page.viewport(1200, 800)
    const view = await render(<ControlledMenubarProbe />)
    await page.viewport(700, 800)

    await expect
      .element(page.getByRole("dialog", { name: "Portal Guard" }))
      .toHaveAttribute("data-surface", "sheet")
    const fileTrigger = page.getByRole("menuitem", { name: "File" })
    await expect.element(fileTrigger).toBeVisible()
    // Custom launcher is mounted in DOM (inert while modal Sheet is open) and fallback is unmounted
    expect(
      document.querySelectorAll('[data-menubar-part="mobile-trigger"]'),
    ).toHaveLength(1)

    // 2. Portaled header & footer chrome interactions must NOT leak into consumer onFocus/onKeyDown
    onContainerFocus.mockClear()
    onContainerKeyDown.mockClear()
    const headerBtn = page.getByTestId("header-portal-btn")
    ;(headerBtn.element() as HTMLElement).focus()
    await userEvent.keyboard("a")
    const dismissBtn = page.getByRole("button", { name: "Dismiss" })
    ;(dismissBtn.element() as HTMLElement).focus()
    await userEvent.keyboard("b")
    expect(onContainerFocus).not.toHaveBeenCalled()
    expect(onContainerKeyDown).not.toHaveBeenCalled()

    // 3. Portaled Depth-1 submenu interactions must NOT leak into consumer onFocus/onKeyDown
    await fileTrigger.click()
    const newTabItem = page.getByRole("menuitem", { name: "New Tab" })
    await expect.element(newTabItem).toBeVisible()
    onContainerFocus.mockClear()
    onContainerKeyDown.mockClear()
    ;(newTabItem.element() as HTMLElement).focus()
    await userEvent.keyboard("{ArrowDown}")
    await expect
      .element(page.getByRole("menuitem", { name: "Save" }))
      .toHaveFocus()
    expect(onContainerFocus).not.toHaveBeenCalled()
    expect(onContainerKeyDown).not.toHaveBeenCalled()

    // Pop Depth 1 -> Depth 0 via Escape, then close Root Sheet via Escape:
    // focus MUST restore to the wrapped custom launcher (fallback unmount must not have clobbered triggerRef!)
    await userEvent.keyboard("{Escape}")
    await expect.element(fileTrigger).toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)
    const customLauncher = page.getByRole("button", { name: "Custom Launcher" })
    await expect.element(customLauncher).toHaveFocus()

    // 4. Real DOM descendants inside the adapted container STILL fire consumer onFocus/onKeyDown
    onContainerFocus.mockClear()
    onContainerKeyDown.mockClear()
    ;(customLauncher.element() as HTMLElement).blur()
    ;(customLauncher.element() as HTMLElement).focus()
    await userEvent.keyboard("x")
    expect(onContainerFocus).toHaveBeenCalledTimes(1)
    expect(onContainerKeyDown).toHaveBeenCalledTimes(1)

    await view.unmount()

    // 5. Repeat controlled open={true} menubar -> drawer resize to verify Drawer focus return too
    await page.viewport(1200, 800)
    const drawerView = await render(<ControlledMenubarProbe />)
    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Portal Guard" }))
      .toHaveAttribute("data-surface", "drawer")
    expect(
      document.querySelectorAll('[data-menubar-part="mobile-trigger"]'),
    ).toHaveLength(1)

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(0)
    await expect
      .element(page.getByRole("button", { name: "Custom Launcher" }))
      .toHaveFocus()
    await drawerView.unmount()
  })

  it("handles blank menuLabel icon-only button, deterministic menu order on conditional mount/reorder, controlled Sheet drill-down, disabled ghost-reopen, and native reduced motion", async () => {
    // 1. Blank menuLabel renders icon-only stock button with fallback aria-label and zero axe violations
    await page.viewport(390, 844)
    const blankLabelView = await render(
      <main>
        <ResponsiveMenubar responsive={{ base: "drawer" }} menuLabel="   ">
          <ResponsiveMenubarHeader>
            <ResponsiveMenubarTitle>Main Navigation</ResponsiveMenubarTitle>
          </ResponsiveMenubarHeader>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      </main>,
    )
    try {
      const iconLauncher = page.getByRole("button", { name: "Menu" })
      await expect.element(iconLauncher).toBeVisible()
      expect(iconLauncher.element().querySelector("span")).toBeNull()
      expect(
        iconLauncher.element().querySelector('[data-icon="inline-start"]'),
      ).toBeNull()
      expect(iconLauncher.element().querySelector("svg")).not.toBeNull()
      expect((await runPortalAxe()).violations).toEqual([])
    } finally {
      await blankLabelView.unmount()
    }

    // 2. Deterministic DOM & keyboard order on conditional mount and keyed reorder on Sheet
    await page.viewport(700, 800)
    function DynamicOrderMenubar() {
      const [showEdit, setShowEdit] = useState(false)
      const [keys, setKeys] = useState<readonly string[]>([
        "Alpha",
        "Beta",
        "Gamma",
      ])
      return (
        <div>
          <button
            type="button"
            data-testid="toggle-edit-menu"
            onClick={() => setShowEdit((prev) => !prev)}
          >
            Toggle Edit
          </button>
          <button
            type="button"
            data-testid="reorder-menus"
            onClick={() => setKeys(["Gamma", "Alpha", "Beta"])}
          >
            Reorder
          </button>
          <ResponsiveMenubar
            responsive={{ base: "sheet" }}
            defaultOpen
            modal={false}
          >
            <ResponsiveMenubarMenu>
              <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
              <ResponsiveMenubarContent>
                <ResponsiveMenubarItem>New</ResponsiveMenubarItem>
              </ResponsiveMenubarContent>
            </ResponsiveMenubarMenu>
            {showEdit ? (
              <ResponsiveMenubarMenu>
                <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
                <ResponsiveMenubarContent>
                  <ResponsiveMenubarItem>Undo</ResponsiveMenubarItem>
                </ResponsiveMenubarContent>
              </ResponsiveMenubarMenu>
            ) : null}
            <ResponsiveMenubarMenu>
              <ResponsiveMenubarTrigger>View</ResponsiveMenubarTrigger>
              <ResponsiveMenubarContent>
                <ResponsiveMenubarItem>Zoom</ResponsiveMenubarItem>
              </ResponsiveMenubarContent>
            </ResponsiveMenubarMenu>
            {keys.map((label) => (
              <ResponsiveMenubarMenu key={label}>
                <ResponsiveMenubarTrigger>{label}</ResponsiveMenubarTrigger>
                <ResponsiveMenubarContent>
                  <ResponsiveMenubarItem>{label} Item</ResponsiveMenubarItem>
                </ResponsiveMenubarContent>
              </ResponsiveMenubarMenu>
            ))}
          </ResponsiveMenubar>
        </div>
      )
    }

    const orderView = await render(<DynamicOrderMenubar />)
    try {
      const readLabels = () =>
        Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-slot="action-sheet-list"] [role="menuitem"]',
          ),
        ).map((el) => el.textContent?.trim())

      await expect
        .poll(readLabels)
        .toEqual(["File", "View", "Alpha", "Beta", "Gamma"])

      // Conditionally mount Edit between File and View -> exact order [File, Edit, View, ...]
      ;(
        page.getByTestId("toggle-edit-menu").element() as HTMLButtonElement
      ).click()
      await expect
        .poll(readLabels)
        .toEqual(["File", "Edit", "View", "Alpha", "Beta", "Gamma"])

      // Verify ArrowDown follows exact visual/DOM order File -> Edit
      const fileItem = page.getByRole("menuitem", { name: "File" })
      ;(fileItem.element() as HTMLElement).focus()
      await userEvent.keyboard("{ArrowDown}")
      await expect
        .element(page.getByRole("menuitem", { name: "Edit" }))
        .toHaveFocus()

      // Reorder keyed menus [Alpha, Beta, Gamma] -> [Gamma, Alpha, Beta]
      ;(
        page.getByTestId("reorder-menus").element() as HTMLButtonElement
      ).click()
      await expect
        .poll(readLabels)
        .toEqual(["File", "Edit", "View", "Gamma", "Alpha", "Beta"])
    } finally {
      await orderView.unmount()
    }

    // 3. Controlled open={true} Sheet preserves drill-down on ignored close and silently resets on open true -> false
    const onMenuChange = vi.fn()
    function ControlledMenubarSheet({ open }: { readonly open: boolean }) {
      return (
        <ResponsiveMenubar responsive={{ base: "sheet" }} open={open}>
          <ResponsiveMenubarMenu onOpenChange={onMenuChange}>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem closeOnClick={false}>
                New Tab
              </ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      )
    }
    const ctrlView = await render(<ControlledMenubarSheet open={true} />)
    try {
      await page.getByRole("menuitem", { name: "File" }).click()
      const newTab = page.getByRole("menuitem", { name: "New Tab" })
      await expect.element(newTab).toBeVisible()
      await page.getByRole("button", { name: "Close" }).click()
      await nextFrames(2)
      await expect.element(newTab).toBeVisible()
      expect(onMenuChange).toHaveBeenCalledTimes(1)
      await ctrlView.rerender(<ControlledMenubarSheet open={false} />)
      await nextFrames(2)
      expect(onMenuChange).toHaveBeenCalledTimes(1)
    } finally {
      await ctrlView.unmount()
    }

    // 4. Disabled ghost-reopen prevention on adapted Sheet
    function DisabledMenubarHarness({
      disabled,
    }: {
      readonly disabled: boolean
    }) {
      return (
        <ResponsiveMenubar responsive={{ base: "sheet" }} disabled={disabled}>
          <ResponsiveMenubarMenu>
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>Ghost</ResponsiveMenubarItem>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
      )
    }
    const disabledView = await render(
      <DisabledMenubarHarness disabled={false} />,
    )
    try {
      await page.getByRole("button", { name: "Menu" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "File" }))
        .toBeVisible()
      await disabledView.rerender(<DisabledMenubarHarness disabled={true} />)
      await expect
        .poll(() => document.querySelector('[data-slot="sheet-content"]'))
        .toBeNull()
      await disabledView.rerender(<DisabledMenubarHarness disabled={false} />)
      await nextFrames(3)
      expect(document.querySelector('[data-slot="sheet-content"]')).toBeNull()
    } finally {
      await disabledView.unmount()
    }

    // 5. Native MenubarContent & MenubarSubContent include motion-reduce:animate-none
    await page.viewport(1200, 800)
    const nativeMotionView = await render(
      <ResponsiveMenubar responsive={{ base: "menubar" }}>
        <ResponsiveMenubarMenu>
          <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
          <ResponsiveMenubarContent>
            <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
            <ResponsiveMenubarSub>
              <ResponsiveMenubarSubTrigger>Share</ResponsiveMenubarSubTrigger>
              <ResponsiveMenubarSubContent>
                <ResponsiveMenubarItem>Link</ResponsiveMenubarItem>
              </ResponsiveMenubarSubContent>
            </ResponsiveMenubarSub>
          </ResponsiveMenubarContent>
        </ResponsiveMenubarMenu>
      </ResponsiveMenubar>,
    )
    try {
      await page.getByRole("menuitem", { name: "File" }).click()
      const contentEl = document.querySelector<HTMLElement>(
        '[data-slot="menubar-content"]',
      )!
      expect(contentEl).not.toBeNull()
      expect(contentEl.className).toContain("motion-reduce:animate-none")
      await userEvent.hover(page.getByRole("menuitem", { name: "Share" }))
      await expect
        .element(page.getByRole("menuitem", { name: "Link" }))
        .toBeVisible()
      const subContentEl = document.querySelector<HTMLElement>(
        '[data-slot="menubar-sub-content"]',
      )!
      expect(subContentEl.className).toContain("motion-reduce:animate-none")
    } finally {
      await nativeMotionView.unmount()
    }
  })

  it("avoids parent bridge setState mount cascade on adapted Sheet and keeps DrilldownSubHeader Back focus ring unclipped with >= 44px hit target", async () => {
    await page.viewport(700, 800)
    const rootPhases: string[] = []
    const view = await render(
      <main>
        <Profiler
          id="menubar-sheet-bridge"
          onRender={(_id, phase) => {
            rootPhases.push(phase)
          }}
        >
          <ResponsiveMenubar
            responsive={{ base: "drawer", sm: "sheet", lg: "menubar" }}
            menuLabel="Commands"
          >
            <ResponsiveMenubarMenu>
              <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
              <ResponsiveMenubarContent>
                <ResponsiveMenubarItem>Print…</ResponsiveMenubarItem>
              </ResponsiveMenubarContent>
            </ResponsiveMenubarMenu>
          </ResponsiveMenubar>
        </Profiler>
      </main>,
    )
    try {
      await page.getByRole("button", { name: "Commands" }).click()
      await page.getByRole("menuitem", { name: "File" }).click()
      const backBtn = page.getByRole("button", { name: "Back" })
      await expect.element(backBtn).toBeVisible()
      await nextFrames(4)
      const backEl = backBtn.element() as HTMLElement
      const subHeader = backEl.closest<HTMLElement>(
        '[data-drilldown-part="sub-header"]',
      )!
      const titleEl = subHeader.querySelector<HTMLElement>(
        '[data-drilldown-part="sub-title"]',
      )!
      const closeBtn = document.querySelector<HTMLElement>(
        '[data-slot="sheet-close"]',
      )!
      const backRect = backEl.getBoundingClientRect()
      const headerRect = subHeader.getBoundingClientRect()
      const titleRect = titleEl.getBoundingClientRect()
      expect(backRect.left - headerRect.left).toBeGreaterThanOrEqual(11)
      expect(backRect.top - headerRect.top).toBeGreaterThanOrEqual(7)
      expect(titleRect.left - backRect.right).toBeGreaterThanOrEqual(7)
      expect(titleRect.right).toBeLessThanOrEqual(
        closeBtn.getBoundingClientRect().left + 1,
      )
      expectFocusRingUnclipped(backEl, 3)
      const backAfter = getComputedStyle(backEl, "::after")
      expect(parseFloat(backAfter.minHeight)).toBeGreaterThanOrEqual(44)
      expect(parseFloat(backAfter.minWidth)).toBeGreaterThanOrEqual(44)
      expect(rootPhases.filter((p) => p === "mount")).toHaveLength(1)
    } finally {
      await view.unmount()
    }
  })
})
