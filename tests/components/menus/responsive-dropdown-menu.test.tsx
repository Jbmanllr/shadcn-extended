import { useRef, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { ResponsiveDropdownMenuDemo } from "../../../registry/base/examples/menus/responsive-dropdown-menu-demo"
import { Button } from "@/components/ui/button"
import {
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuCheckboxItem,
  ResponsiveDropdownMenuClose,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuDescription,
  ResponsiveDropdownMenuFooter,
  ResponsiveDropdownMenuGroup,
  ResponsiveDropdownMenuHeader,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuLabel,
  ResponsiveDropdownMenuPortal,
  ResponsiveDropdownMenuRadioGroup,
  ResponsiveDropdownMenuRadioItem,
  ResponsiveDropdownMenuSeparator,
  ResponsiveDropdownMenuShortcut,
  ResponsiveDropdownMenuSub,
  ResponsiveDropdownMenuSubContent,
  ResponsiveDropdownMenuSubTrigger,
  ResponsiveDropdownMenuTitle,
  ResponsiveDropdownMenuTrigger,
} from "@/components/ui/responsive-dropdown-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import { runAxe, runPortalAxe } from "../../setup/axe"
import {
  dispatchVerticalSwipeDismiss,
  emulateCoarseTouch,
  nextFrames,
  resetEmulation,
  waitForSettledOpacity,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("ResponsiveDropdownMenu in Playwright Chromium", () => {
  it("hydrates SSR renderToString markup cleanly with zero warnings on desktop and mobile", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await page.viewport(1200, 800)
    const desktopElement = (
      <ResponsiveDropdownMenu>
        <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Hydrate desktop
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenuContent>
          <ResponsiveDropdownMenuGroup>
            <ResponsiveDropdownMenuLabel>Actions</ResponsiveDropdownMenuLabel>
            <ResponsiveDropdownMenuItem>
              Edit
              <ResponsiveDropdownMenuShortcut>
                ⌘E
              </ResponsiveDropdownMenuShortcut>
            </ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuGroup>
        </ResponsiveDropdownMenuContent>
      </ResponsiveDropdownMenu>
    )

    const desktopContainer = document.createElement("div")
    desktopContainer.innerHTML = renderToString(desktopElement)
    document.body.appendChild(desktopContainer)
    const desktopRoot = hydrateRoot(desktopContainer, desktopElement)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    await page.getByRole("button", { name: "Hydrate desktop" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: /Edit/ }))
      .toBeVisible()

    desktopRoot.unmount()
    desktopContainer.remove()

    await page.viewport(390, 844)
    const mobileElement = (
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveDropdownMenu>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Hydrate mobile
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Rename</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>
    )

    const mobileContainer = document.createElement("div")
    mobileContainer.innerHTML = renderToString(mobileElement)
    document.body.appendChild(mobileContainer)
    const mobileRoot = hydrateRoot(mobileContainer, mobileElement)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    await page.getByRole("button", { name: "Hydrate mobile" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "drawer")

    mobileRoot.unmount()
    mobileContainer.remove()
  })

  it("supports all 15 drop-in parts and 5 opt-in helpers across dropdown, Drawer, and Sheet with zero axe violations", async () => {
    const onLinkClick = vi.fn((event: React.MouseEvent) => {
      event.preventDefault()
    })
    const onDisabledClick = vi.fn()
    const onStayOpenClick = vi.fn()

    function FullParityHarness() {
      const [controlledChecked, setControlledChecked] = useState(false)
      const [controlledDensity, setControlledDensity] = useState("compact")

      return (
        <ResponsiveDropdownMenu
          responsive={{
            base: { surface: "drawer", edge: "bottom" },
            sm: { surface: "sheet", edge: "right" },
            lg: "dropdown",
          }}
          modal="trap-focus"
        >
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Full menu
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuPortal>
            <ResponsiveDropdownMenuContent
              side="left"
              align="start"
              sideOffset={6}
              alignOffset={2}
            >
              <ResponsiveDropdownMenuHeader>
                <ResponsiveDropdownMenuTitle>
                  Workspace Actions
                </ResponsiveDropdownMenuTitle>
                <ResponsiveDropdownMenuDescription>
                  Manage view and document settings.
                </ResponsiveDropdownMenuDescription>
              </ResponsiveDropdownMenuHeader>
              <ResponsiveDropdownMenuGroup>
                <ResponsiveDropdownMenuLabel>
                  Document
                </ResponsiveDropdownMenuLabel>
                <ResponsiveDropdownMenuItem
                  render={<a href="#profile" onClick={onLinkClick} />}
                >
                  Open Link
                </ResponsiveDropdownMenuItem>
                <ResponsiveDropdownMenuItem
                  inset
                  closeOnClick={false}
                  onClick={onStayOpenClick}
                >
                  Keep Open
                </ResponsiveDropdownMenuItem>
                <ResponsiveDropdownMenuItem
                  variant="destructive"
                  disabled
                  onClick={onDisabledClick}
                >
                  Delete Permanently
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuGroup>
              <ResponsiveDropdownMenuSeparator />
              <ResponsiveDropdownMenuGroup>
                <ResponsiveDropdownMenuCheckboxItem
                  checked={controlledChecked}
                  onCheckedChange={(next) => setControlledChecked(next)}
                >
                  Show Grid
                </ResponsiveDropdownMenuCheckboxItem>
                <ResponsiveDropdownMenuCheckboxItem defaultChecked={false}>
                  Auto Save
                </ResponsiveDropdownMenuCheckboxItem>
              </ResponsiveDropdownMenuGroup>
              <ResponsiveDropdownMenuSeparator />
              <ResponsiveDropdownMenuRadioGroup
                value={controlledDensity}
                onValueChange={(next) => setControlledDensity(next)}
              >
                <ResponsiveDropdownMenuRadioItem value="compact">
                  Compact
                </ResponsiveDropdownMenuRadioItem>
                <ResponsiveDropdownMenuRadioItem value="comfortable">
                  Comfortable
                </ResponsiveDropdownMenuRadioItem>
              </ResponsiveDropdownMenuRadioGroup>
              <ResponsiveDropdownMenuFooter>
                <ResponsiveDropdownMenuClose
                  render={<Button variant="outline" />}
                >
                  Cancel
                </ResponsiveDropdownMenuClose>
              </ResponsiveDropdownMenuFooter>
            </ResponsiveDropdownMenuContent>
          </ResponsiveDropdownMenuPortal>
        </ResponsiveDropdownMenu>
      )
    }

    // 1. Desktop "dropdown" Surface (>= lg)
    await page.viewport(1200, 800)
    const view = await render(
      <main className="flex min-h-80 items-center justify-center">
        <FullParityHarness />
      </main>,
    )

    const trigger = page.getByRole("button", { name: "Full menu" })
    await expect
      .element(trigger)
      .toHaveAttribute("data-slot", "dropdown-menu-trigger")
    await expect.element(trigger).toHaveAttribute("data-surface", "dropdown")

    await trigger.click()
    const dropdownPopup = document.querySelector<HTMLElement>(
      '[data-slot="dropdown-menu-content"]',
    )
    expect(dropdownPopup).not.toBeNull()
    expect(dropdownPopup?.getAttribute("data-surface")).toBe("dropdown")
    expect(dropdownPopup?.getAttribute("data-side")).toBe("left")

    // Header/Title/Description/Footer render null on "dropdown"
    expect(document.querySelector('[data-slot="drawer-header"]')).toBeNull()
    expect(document.querySelector('[data-slot="sheet-header"]')).toBeNull()
    expect(document.querySelector('[data-slot="drawer-footer"]')).toBeNull()
    expect(document.querySelector('[data-slot="sheet-footer"]')).toBeNull()

    // CheckboxItem & RadioItem default closeOnClick=false (menu stays open)
    const showGrid = page.getByRole("menuitemcheckbox", { name: "Show Grid" })
    await showGrid.click()
    await expect.element(showGrid).toHaveAttribute("aria-checked", "true")

    const comfortable = page.getByRole("menuitemradio", {
      name: "Comfortable",
    })
    await comfortable.click()
    await expect.element(comfortable).toHaveAttribute("aria-checked", "true")

    // Keep Open item does not close menu; Link item uses render=<a> and closes
    const keepOpen = page.getByRole("menuitem", { name: "Keep Open" })
    await expect.element(keepOpen).toHaveAttribute("data-inset", "true")
    await keepOpen.click()
    expect(onStayOpenClick).toHaveBeenCalledTimes(1)
    await expect.element(keepOpen).toBeVisible()

    const deleteItem = page.getByRole("menuitem", {
      name: "Delete Permanently",
    })
    await expect
      .element(deleteItem)
      .toHaveAttribute("data-variant", "destructive")
    await expect.element(deleteItem).toHaveAttribute("aria-disabled", "true")

    expect((await runPortalAxe()).violations).toEqual([])

    // 2. Tablet "sheet" Surface (sm..lg) — side="left" from Content MUST NOT override Sheet's right Edge Direction
    await page.viewport(720, 800)
    const sheetDialog = page.getByRole("dialog", { name: "Workspace Actions" })
    await expect
      .element(sheetDialog)
      .toHaveAttribute("data-slot", "sheet-content")
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(sheetDialog).toHaveAttribute("data-edge", "right")
    await expect.element(sheetDialog).toHaveAttribute("data-side", "right")
    expect(document.querySelector('[data-slot="sheet-header"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="sheet-footer"]')).not.toBeNull()

    // Controlled state persisted across Surface swap
    await expect
      .element(page.getByRole("menuitemcheckbox", { name: "Show Grid" }))
      .toHaveAttribute("aria-checked", "true")
    await expect
      .element(page.getByRole("menuitemradio", { name: "Comfortable" }))
      .toHaveAttribute("aria-checked", "true")

    // Link item renders <a> via use-render
    const sheetLinkItem = page.getByRole("menuitem", { name: "Open Link" })
    expect(sheetLinkItem.element().tagName).toBe("A")
    expect((await runAxe(document.body)).violations).toEqual([])

    // 3. Mobile "drawer" Surface (< sm)
    await page.viewport(390, 844)
    const drawerDialog = page.getByRole("dialog", { name: "Workspace Actions" })
    await expect
      .element(drawerDialog)
      .toHaveAttribute("data-slot", "drawer-popup")
    await expect.element(drawerDialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(drawerDialog).toHaveAttribute("data-edge", "bottom")
    expect(document.querySelector('[data-slot="drawer-header"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="drawer-footer"]')).not.toBeNull()
    expect(drawerDialog.element().hasAttribute("side")).toBe(false)
    expect(drawerDialog.element().hasAttribute("align")).toBe(false)
    expect((await runAxe(document.body)).violations).toEqual([])

    // Link item closes Drawer on click (default closeOnClick=true)
    await page.getByRole("menuitem", { name: "Open Link" }).click()
    expect(onLinkClick).toHaveBeenCalledTimes(1)
    await expect.element(drawerDialog).not.toBeInTheDocument()
    await view.unmount()

    // 4. ResponsiveDropdownMenuClose returns null inside native role="menu" on "dropdown"
    await page.viewport(1200, 800)
    const controlledView = await render(
      <ResponsiveDropdownMenu responsive="md" defaultOpen>
        <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Native dropdown
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenuContent>
          <ResponsiveDropdownMenuItem closeOnClick={false}>
            Stay
          </ResponsiveDropdownMenuItem>
          <ResponsiveDropdownMenuClose render={<Button variant="outline" />}>
            Dismiss Menu
          </ResponsiveDropdownMenuClose>
        </ResponsiveDropdownMenuContent>
      </ResponsiveDropdownMenu>,
    )

    await expect
      .element(page.getByRole("menuitem", { name: "Stay" }))
      .toBeVisible()
    expect(
      document.querySelector('[data-slot="responsive-dropdown-menu-close"]'),
    ).toBeNull()
    expect(
      document.querySelector('[data-slot="dropdown-menu-content"]')
        ?.textContent,
    ).not.toContain("Dismiss Menu")
    const nativeCloseAxe = await runPortalAxe()
    expect(nativeCloseAxe.violations).toEqual([])
    await controlledView.unmount()
  })

  it("gates Shortcut via CSS @media (any-hover: none) on dropdown/Sheet, omits on Drawer, and applies default Menu aria-label superseded by Title", async () => {
    const session = cdp()

    await page.viewport(1200, 800)
    const view = await render(
      <main>
        <ResponsiveDropdownMenu
          responsive={{
            base: "drawer",
            sm: "sheet",
            lg: "dropdown",
          }}
          defaultOpen
        >
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Shortcut menu
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>
              Save
              <ResponsiveDropdownMenuShortcut data-testid="shortcut-hint">
                ⌘S
              </ResponsiveDropdownMenuShortcut>
            </ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </main>,
    )

    // 1. Desktop "dropdown": hybrid desktop touch + hover (any-hover: hover) keeps Shortcut visible
    await session.send("Emulation.setEmitTouchEventsForMouse", {
      enabled: true,
      configuration: "desktop",
    })
    await nextFrames(2)
    const dropdownShortcut = page.getByTestId("shortcut-hint")
    expect(window.matchMedia("(any-hover: hover)").matches).toBe(true)
    expect(getComputedStyle(dropdownShortcut.element()).display).not.toBe(
      "none",
    )

    // Pure touch at desktop width (mobile + touch -> pointer: coarse + any-hover: none) hides Shortcut via CSS
    await emulateCoarseTouch(1200, 800, { setViewport: false })
    expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)
    expect(window.matchMedia("(any-hover: none)").matches).toBe(true)
    expect(getComputedStyle(dropdownShortcut.element()).display).toBe("none")

    // 2. Tablet "sheet": default aria-label="Menu" applies, Shortcut hides under any-hover: none and shows under hybrid
    await emulateCoarseTouch(720, 800, { settleFrames: 3 })
    const sheetDialog = page.getByRole("dialog", { name: "Menu" })
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(sheetDialog).toHaveAttribute("aria-label", "Menu")
    expect((await runAxe(document.body)).violations).toEqual([])

    const sheetShortcut = page.getByTestId("shortcut-hint")
    expect(getComputedStyle(sheetShortcut.element()).display).toBe("none")

    await resetEmulation()
    await page.viewport(720, 800)
    await session.send("Emulation.setEmitTouchEventsForMouse", {
      enabled: true,
      configuration: "desktop",
    })
    await nextFrames(2)
    expect(window.matchMedia("(any-hover: hover)").matches).toBe(true)
    expect(getComputedStyle(sheetShortcut.element()).display).not.toBe("none")

    // 3. Mobile "drawer": Shortcut renders null (omitted from DOM), default aria-label="Menu" applies
    await resetEmulation()
    await page.viewport(390, 844)
    const drawerDialog = page.getByRole("dialog", { name: "Menu" })
    await expect.element(drawerDialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(drawerDialog).toHaveAttribute("aria-label", "Menu")
    expect(document.querySelector('[data-testid="shortcut-hint"]')).toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])
    await view.unmount()

    // 4. Mounting ResponsiveDropdownMenuTitle supersedes default aria-label="Menu" via WAI-ARIA AccName
    await page.viewport(390, 844)
    const titledView = await render(
      <main>
        <ResponsiveDropdownMenu responsive="md" defaultOpen>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Titled menu
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuTitle>
              Document Options
            </ResponsiveDropdownMenuTitle>
            <ResponsiveDropdownMenuItem>Duplicate</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </main>,
    )

    const titledDialog = page.getByRole("dialog", { name: "Document Options" })
    await expect.element(titledDialog).toBeVisible()
    expect(titledDialog.element().getAttribute("aria-labelledby")).toBeTruthy()
    expect((await runAxe(document.body)).violations).toEqual([])
    await titledView.unmount()
  })

  it("supports drawerProps, sheetProps, and detached handle safety across all 3 Surfaces and live resizes", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Vertical-only snapPoints guard: warns when no Breakpoint resolves to vertical Drawer
    await page.viewport(390, 844)
    const horizontalSnapView = await render(
      <ResponsiveDropdownMenu
        responsive={{
          base: { surface: "drawer", edge: "left" },
          lg: "dropdown",
        }}
        drawerProps={{
          showSwipeHandle: true,
          snapPoints: [0.5, 1],
        }}
        defaultOpen
      >
        <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Horizontal drawer
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenuContent>
          <ResponsiveDropdownMenuItem>Action</ResponsiveDropdownMenuItem>
        </ResponsiveDropdownMenuContent>
      </ResponsiveDropdownMenu>,
    )

    await nextFrames(2)
    expect(
      document.querySelector('[data-slot="drawer-swipe-handle"]'),
    ).not.toBeNull()
    expect(
      document
        .querySelector('[data-slot="drawer-popup"]')
        ?.hasAttribute("data-snap-points"),
    ).toBe(false)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain("snapPoints")
    await horizontalSnapView.unmount()

    // 2. Vertical Drawer snapPoints active without warning + Sheet sheetProps forwarding
    warnSpy.mockClear()
    const verticalSnapView = await render(
      <ResponsiveDropdownMenu
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          sm: "sheet",
          lg: "dropdown",
        }}
        drawerProps={{ snapPoints: [0.5, 1] }}
        sheetProps={{ disablePointerDismissal: true }}
        defaultOpen
      >
        <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Vertical snap drawer
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenuContent>
          <ResponsiveDropdownMenuItem>Snap Action</ResponsiveDropdownMenuItem>
        </ResponsiveDropdownMenuContent>
      </ResponsiveDropdownMenu>,
    )
    await nextFrames(2)
    expect(
      document
        .querySelector('[data-slot="drawer-popup"]')
        ?.hasAttribute("data-snap-points"),
    ).toBe(true)
    expect(warnSpy).not.toHaveBeenCalled()

    // Resize to Sheet and verify sheetProps.disablePointerDismissal keeps Sheet open on backdrop click
    await page.viewport(720, 800)
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .not.toBeNull()
    const sheetOverlay = document.querySelector<HTMLElement>(
      '[data-slot="sheet-overlay"]',
    )
    expect(sheetOverlay).not.toBeNull()
    sheetOverlay!.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, cancelable: true }),
    )
    sheetOverlay!.click()
    await nextFrames(2)
    expect(document.querySelector('[data-slot="sheet-content"]')).not.toBeNull()
    await verticalSnapView.unmount()

    // 3. Multi-trigger detached handle across Dropdown -> Sheet -> Drawer -> Dropdown + unanchored guard
    warnSpy.mockClear()
    await page.viewport(1200, 800)
    const multiHandle = createResponsiveOverlayHandle<{
      readonly label: string
    }>()

    const multiView = await render(
      <div className="flex gap-4 p-8">
        <ResponsiveDropdownMenuTrigger
          handle={multiHandle}
          id="row-alpha"
          payload={{ label: "Alpha" }}
          render={<Button variant="outline" />}
        >
          Row Alpha
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenuTrigger
          handle={multiHandle}
          id="row-beta"
          payload={{ label: "Beta" }}
          render={<Button variant="outline" />}
        >
          Row Beta
        </ResponsiveDropdownMenuTrigger>
        <Button onClick={() => multiHandle.open("row-beta")}>
          Open Beta Imperatively
        </Button>
        <Button
          onClick={() => multiHandle.openWithPayload({ label: "Unanchored" })}
        >
          Open Unanchored
        </Button>
        <ResponsiveDropdownMenu
          handle={multiHandle}
          responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
        >
          {({ payload }) => (
            <ResponsiveDropdownMenuContent>
              <ResponsiveDropdownMenuItem>
                Edit {payload?.label ?? "Empty"}
              </ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuContent>
          )}
        </ResponsiveDropdownMenu>
      </div>,
    )

    await page.getByRole("button", { name: "Open Beta Imperatively" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Edit Beta" }))
      .toBeVisible()
    expect(
      document
        .querySelector('[data-slot="dropdown-menu-content"]')
        ?.getAttribute("data-surface"),
    ).toBe("dropdown")

    // Resize to Sheet and Drawer while open -> stays open with payload preserved
    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "sheet")
    await expect
      .element(page.getByRole("menuitem", { name: "Edit Beta" }))
      .toBeVisible()

    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByRole("menuitem", { name: "Edit Beta" }))
      .toBeVisible()

    // Resize back to Dropdown and wait for dropdown popup to mount before Escape -> focus returns to row-beta
    await page.viewport(1200, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="dropdown-menu-content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("dropdown")
    await nextFrames(2)
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("menuitem", { name: "Edit Beta" }))
      .not.toBeInTheDocument()
    await expect
      .element(page.getByRole("button", { name: "Row Beta" }))
      .toHaveFocus()

    // Unanchored openWithPayload on Drawer succeeds, then resizing to Dropdown with 2 triggers closes gracefully with dev warning
    await page.viewport(390, 844)
    await page.getByRole("button", { name: "Open Unanchored" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Edit Unanchored" }))
      .toBeVisible()

    await page.viewport(1200, 800)
    await nextFrames(3)
    expect(multiHandle.isOpen).toBe(false)
    expect(warnSpy).toHaveBeenCalled()

    // Missing trigger id on Dropdown closes gracefully without throwing
    warnSpy.mockClear()
    expect(() => multiHandle.open("missing-trigger")).not.toThrow()
    await nextFrames(2)
    expect(multiHandle.isOpen).toBe(false)
    expect(warnSpy).toHaveBeenCalled()
    await multiView.unmount()

    // 4. Unanchored openWithPayload WITH a lone mounted inline trigger falls back safely across Drawer -> Dropdown with zero warnings
    warnSpy.mockClear()
    await page.viewport(390, 844)
    const loneHandle = createResponsiveOverlayHandle<{
      readonly summary: string
    }>()

    const loneView = await render(
      <div className="p-8">
        <Button
          onClick={() =>
            loneHandle.openWithPayload({ summary: "Lone fallback" })
          }
        >
          Open Lone Payload
        </Button>
        <ResponsiveDropdownMenu handle={loneHandle} responsive="md">
          {({ payload }) => (
            <>
              <ResponsiveDropdownMenuTrigger
                render={<Button variant="outline" />}
              >
                Lone inline trigger
              </ResponsiveDropdownMenuTrigger>
              <ResponsiveDropdownMenuContent>
                <ResponsiveDropdownMenuItem>
                  Inspect {payload?.summary ?? "None"}
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuContent>
            </>
          )}
        </ResponsiveDropdownMenu>
      </div>,
    )

    await page.getByRole("button", { name: "Open Lone Payload" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Inspect Lone fallback" }))
      .toBeVisible()

    await page.viewport(1200, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="dropdown-menu-content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("dropdown")
    await expect
      .element(page.getByRole("menuitem", { name: "Inspect Lone fallback" }))
      .toBeVisible()
    expect(warnSpy).not.toHaveBeenCalled()
    await loneView.unmount()
  })

  it("satisfies ADR-0006 Invariants 1 & 2: nested Drawer stacking, Back/Escape/swipe focus return, and multi-level closeAll cleanup", async () => {
    await page.viewport(390, 844)
    const onLeafClick = vi.fn()
    const onOutsideClick = vi.fn()

    const view = await render(
      <main className="p-4">
        <Button variant="outline" onClick={onOutsideClick}>
          Sibling Button
        </Button>
        <ResponsiveDropdownMenu responsive="md">
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Root Menu Trigger
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuHeader>
              <ResponsiveDropdownMenuTitle>
                Document Actions
              </ResponsiveDropdownMenuTitle>
            </ResponsiveDropdownMenuHeader>
            <ResponsiveDropdownMenuItem closeOnClick={false}>
              Quick Preview
            </ResponsiveDropdownMenuItem>
            <ResponsiveDropdownMenuSub>
              <ResponsiveDropdownMenuSubTrigger>
                Share Options
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                {Array.from({ length: 12 }, (_, index) => (
                  <ResponsiveDropdownMenuItem key={index} closeOnClick={false}>
                    Scrollable Share Item {index + 1}
                  </ResponsiveDropdownMenuItem>
                ))}
                <ResponsiveDropdownMenuSub title="Advanced Export">
                  <ResponsiveDropdownMenuSubTrigger>
                    Export
                  </ResponsiveDropdownMenuSubTrigger>
                  <ResponsiveDropdownMenuSubContent>
                    <ResponsiveDropdownMenuItem onClick={onLeafClick}>
                      Download JSON
                    </ResponsiveDropdownMenuItem>
                  </ResponsiveDropdownMenuSubContent>
                </ResponsiveDropdownMenuSub>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </main>,
    )

    const rootTrigger = page.getByRole("button", { name: "Root Menu Trigger" })
    await rootTrigger.click()

    const shareSubTrigger = page.getByRole("menuitem", {
      name: "Share Options",
    })
    await expect.element(shareSubTrigger).toBeVisible()
    await shareSubTrigger.click()

    const firstShareItem = page.getByRole("menuitem", {
      name: "Scrollable Share Item 1",
    })
    const backBtn = page.getByRole("button", { name: "Back" })
    await expect.element(firstShareItem).toBeVisible()
    await expect.element(backBtn).toBeVisible()

    // Invariant 1: observable Base UI nested Drawer stacking state on parent popup
    await nextFrames(4)
    const popups = Array.from(
      document.querySelectorAll<HTMLElement>('[data-slot="drawer-popup"]'),
    )
    expect(popups.length).toBe(2)
    const parentPopup = popups[0]!
    const nestedPopup = popups[1]!
    expect(parentPopup.hasAttribute("data-nested-drawer-open")).toBe(true)
    expect(parentPopup.style.getPropertyValue("--nested-drawers").trim()).toBe(
      "1",
    )
    expect(
      parentPopup.style.getPropertyValue("--drawer-frontmost-height").trim(),
    ).toMatch(/^\d+(\.\d+)?px$/)
    const stackScaleVar = getComputedStyle(parentPopup)
      .getPropertyValue("--stack-scale")
      .trim()
    expect(stackScaleVar.length).toBeGreaterThan(0)
    await expect
      .poll(() => {
        const matrix = new DOMMatrixReadOnly(
          getComputedStyle(parentPopup).transform,
        )
        return matrix.a
      })
      .toBeLessThan(1)
    expect(nestedPopup.getAttribute("data-swipe-direction")).toBe("down")

    // Zero axe violations while nested Drawer is open
    expect((await runAxe(document.body)).violations).toEqual([])

    // Back button dismisses ONLY nested Drawer and returns focus to SubTrigger
    await backBtn.click()
    await expect.element(firstShareItem).not.toBeInTheDocument()
    await expect.element(shareSubTrigger).toBeVisible()
    expect(parentPopup.hasAttribute("data-nested-drawer-open")).toBe(false)
    await expect
      .poll(() => document.activeElement)
      .toBe(shareSubTrigger.element())

    // Escape dismisses ONLY nested Drawer and returns focus to SubTrigger
    await shareSubTrigger.click()
    await expect.element(firstShareItem).toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect.element(firstShareItem).not.toBeInTheDocument()
    await expect.element(shareSubTrigger).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(shareSubTrigger.element())

    // Swipe dismissal dismisses ONLY nested Drawer and returns focus to SubTrigger
    await shareSubTrigger.click()
    await expect.element(firstShareItem).toBeVisible()
    await nextFrames(4)
    const swipeHeader = page.getByRole("heading", { name: "Share Options" })
    await dispatchVerticalSwipeDismiss(swipeHeader.element() as HTMLElement)
    await expect.element(firstShareItem).not.toBeInTheDocument()
    await expect.element(shareSubTrigger).toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(shareSubTrigger.element())

    // Invariant 2: multi-level closeAll() from nested Sub Item closes all Drawers, releases scroll lock, leaves zero inert/pointer-events locks, and restores finalFocus to rootTrigger
    await shareSubTrigger.click()
    const exportSubTrigger = page.getByRole("menuitem", { name: "Export" })
    await expect.element(exportSubTrigger).toBeVisible()
    await exportSubTrigger.click()

    const downloadJson = page.getByRole("menuitem", { name: "Download JSON" })
    await expect.element(downloadJson).toBeVisible()
    await downloadJson.click()

    expect(onLeafClick).toHaveBeenCalledTimes(1)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(0)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-overlay"]').length,
      )
      .toBe(0)

    // Scroll lock & pointer-events / inert cleanly released
    await expect
      .poll(() => getComputedStyle(document.body).overflow)
      .not.toBe("hidden")
    await expect
      .poll(() => getComputedStyle(document.documentElement).overflow)
      .not.toBe("hidden")
    expect(getComputedStyle(document.body).pointerEvents).not.toBe("none")
    expect(document.querySelectorAll("[inert]").length).toBe(0)

    // finalFocus restored to root trigger (not unmounting SubTrigger)
    await expect.poll(() => document.activeElement).toBe(rootTrigger.element())

    // Sibling button remains fully clickable (no orphan pointer-events lock)
    await page.getByRole("button", { name: "Sibling Button" }).click()
    expect(onOutsideClick).toHaveBeenCalledTimes(1)
    await view.unmount()
  })

  it("satisfies ADR-0006 Invariant 3: live Breakpoint Surface swap while Sub is open resets Sub and keeps root open cleanly", async () => {
    await page.viewport(390, 844)

    const view = await render(
      <main className="p-8">
        <ResponsiveDropdownMenu
          responsive={{
            base: "drawer",
            sm: "sheet",
            lg: "dropdown",
          }}
        >
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Resize Menu Trigger
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem closeOnClick={false}>
              Root Item
            </ResponsiveDropdownMenuItem>
            <ResponsiveDropdownMenuSub id="share-sub">
              <ResponsiveDropdownMenuSubTrigger>
                Share Sub
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuItem>
                  Copy URL
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </main>,
    )

    const rootTrigger = page.getByRole("button", {
      name: "Resize Menu Trigger",
    })
    await rootTrigger.click()

    // 1. Open nested Sub Drawer on mobile, then resize -> Sheet
    await page.getByRole("menuitem", { name: "Share Sub" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Copy URL" }))
      .toBeVisible()

    await page.viewport(720, 800)
    await nextFrames(4)
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "sheet")
    await expect
      .element(page.getByRole("menuitem", { name: "Root Item" }))
      .toBeVisible()
    expect(
      document.querySelectorAll('[data-slot="drawer-overlay"]').length,
    ).toBe(0)
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    expect(
      document
        .querySelector('[data-slot="drilldown"]')
        ?.getAttribute("data-depth"),
    ).toBe("0")

    // 2. Drill into Sheet Sub, then resize -> desktop "dropdown"
    await page.getByRole("menuitem", { name: "Share Sub" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Copy URL" }))
      .toBeVisible()

    await page.viewport(1200, 800)
    await nextFrames(4)
    const dropdownContent = document.querySelector<HTMLElement>(
      '[data-slot="dropdown-menu-content"]',
    )
    expect(dropdownContent).not.toBeNull()
    expect(dropdownContent?.getAttribute("data-surface")).toBe("dropdown")
    const rect = dropdownContent!.getBoundingClientRect()
    expect(rect.width).toBeGreaterThan(0)
    expect(rect.height).toBeGreaterThan(0)
    await expect
      .element(page.getByRole("menuitem", { name: "Root Item" }))
      .toBeVisible()
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(0)
    expect(
      document.querySelector('[data-slot="dropdown-menu-sub-content"]'),
    ).toBeNull()

    // 3. Open dropdown Sub, then resize -> Drawer
    await page.getByRole("menuitem", { name: "Share Sub" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Copy URL" }))
      .toBeVisible()

    await page.viewport(390, 844)
    await nextFrames(4)
    await expect
      .element(page.getByRole("dialog", { name: "Menu" }))
      .toHaveAttribute("data-surface", "drawer")
    expect(document.querySelectorAll('[data-slot="drawer-popup"]').length).toBe(
      1,
    )
    await expect
      .element(page.getByRole("menuitem", { name: "Root Item" }))
      .toBeVisible()

    // 4. Close via Escape -> clean teardown, zero scroll locks, focus restored to root trigger
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(0)
    await expect
      .poll(() => getComputedStyle(document.body).overflow)
      .not.toBe("hidden")
    await expect.poll(() => document.activeElement).toBe(rootTrigger.element())

    // Trigger remains alive and re-openable
    await rootTrigger.click()
    await expect
      .element(page.getByRole("menuitem", { name: "Root Item" }))
      .toBeVisible()
    await view.unmount()
  })

  it("satisfies ADR-0006 Invariant 4: in-Sheet multi-level drill-down intercepts Escape one level at a time and preserves parent state", async () => {
    await page.viewport(720, 800)
    const onDeepLeafClick = vi.fn()

    const view = await render(
      <main>
        <ResponsiveDropdownMenu
          responsive={{
            base: "drawer",
            sm: "sheet",
            lg: "dropdown",
          }}
        >
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open Sheet Menu
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuHeader>
              <ResponsiveDropdownMenuTitle>
                Sheet Menu
              </ResponsiveDropdownMenuTitle>
            </ResponsiveDropdownMenuHeader>
            <ResponsiveDropdownMenuCheckboxItem defaultChecked={false}>
              Root Pin
            </ResponsiveDropdownMenuCheckboxItem>
            <ResponsiveDropdownMenuRadioGroup defaultValue="asc">
              <ResponsiveDropdownMenuRadioItem value="asc">
                Ascending
              </ResponsiveDropdownMenuRadioItem>
              <ResponsiveDropdownMenuRadioItem value="desc">
                Descending
              </ResponsiveDropdownMenuRadioItem>
            </ResponsiveDropdownMenuRadioGroup>
            <ResponsiveDropdownMenuSub id="level-1">
              <ResponsiveDropdownMenuSubTrigger>
                More Options
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuCheckboxItem defaultChecked={false}>
                  Level 1 Notify
                </ResponsiveDropdownMenuCheckboxItem>
                <ResponsiveDropdownMenuSub id="level-2">
                  <ResponsiveDropdownMenuSubTrigger>
                    Deep Settings
                  </ResponsiveDropdownMenuSubTrigger>
                  <ResponsiveDropdownMenuSubContent>
                    <ResponsiveDropdownMenuItem onClick={onDeepLeafClick}>
                      Apply Deep Action
                    </ResponsiveDropdownMenuItem>
                  </ResponsiveDropdownMenuSubContent>
                </ResponsiveDropdownMenuSub>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
            <ResponsiveDropdownMenuFooter>
              <ResponsiveDropdownMenuClose
                render={<Button variant="outline" />}
              >
                Cancel
              </ResponsiveDropdownMenuClose>
            </ResponsiveDropdownMenuFooter>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </main>,
    )

    const rootTrigger = page.getByRole("button", { name: "Open Sheet Menu" })
    await rootTrigger.click()

    const rootPin = page.getByRole("menuitemcheckbox", { name: "Root Pin" })
    const descRadio = page.getByRole("menuitemradio", { name: "Descending" })
    await expect.element(rootPin).toBeVisible()

    // Root SheetHeader clears top-right SheetClose
    const sheetClose = page.getByRole("button", { name: "Close" }).element()
    const rootHeader = document.querySelector<HTMLElement>(
      '[data-slot="sheet-header"]',
    )!
    const rootTitle = document.querySelector<HTMLElement>(
      '[data-slot="sheet-title"]',
    )!
    const rootFooter = document.querySelector<HTMLElement>(
      '[data-slot="sheet-footer"]',
    )!
    expect(rootTitle.getBoundingClientRect().right).toBeLessThanOrEqual(
      sheetClose.getBoundingClientRect().left - 8,
    )

    // Mutate uncontrolled root checkbox + radio state
    await rootPin.click()
    await descRadio.click()
    await expect.element(rootPin).toHaveAttribute("aria-checked", "true")
    await expect.element(descRadio).toHaveAttribute("aria-checked", "true")

    // Drill into Level 1 -> root SheetHeader & SheetFooter hide; SubHeader sits at top aligned with SheetClose
    const level1Trigger = page.getByRole("menuitem", { name: "More Options" })
    await level1Trigger.click()
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)
    expect(rootHeader.getBoundingClientRect().height).toBe(0)
    expect(rootFooter.getBoundingClientRect().height).toBe(0)

    const sheetContentEl = document.querySelector<HTMLElement>(
      '[data-slot="sheet-content"]',
    )!
    const subHeaderEl = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-sub-content"][data-active] [data-drilldown-part="sub-header"]',
    )!
    const subHeaderRect = subHeaderEl.getBoundingClientRect()
    const closeRect = sheetClose.getBoundingClientRect()
    expect(
      Math.abs(subHeaderRect.top - sheetContentEl.getBoundingClientRect().top),
    ).toBeLessThanOrEqual(1)
    expect(
      Math.abs(
        subHeaderRect.top +
          subHeaderRect.height / 2 -
          (closeRect.top + closeRect.height / 2),
      ),
    ).toBeLessThanOrEqual(2)

    const level1Notify = page.getByRole("menuitemcheckbox", {
      name: "Level 1 Notify",
    })
    await expect.element(level1Notify).toBeVisible()
    await level1Notify.click()
    await expect.element(level1Notify).toHaveAttribute("aria-checked", "true")

    // Drill into Level 2 (Sub inside Sub)
    const level2Trigger = page.getByRole("menuitem", { name: "Deep Settings" })
    await level2Trigger.click()
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)
    await expect
      .element(page.getByRole("menuitem", { name: "Apply Deep Action" }))
      .toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])

    // Escape at depth 2 -> pops ONLY to depth 1 (Sheet stays open), preserves Level 1 checkbox, restores focus to level2Trigger
    await userEvent.keyboard("{Escape}")
    await expect.element(level1Notify).toBeVisible()
    await expect.element(level1Notify).toHaveAttribute("aria-checked", "true")
    await expect
      .poll(() => document.activeElement)
      .toBe(level2Trigger.element())
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)

    // Escape at depth 1 -> pops ONLY to depth 0 (Sheet stays open), preserves root checkbox & radio, restores focus to level1Trigger
    await userEvent.keyboard("{Escape}")
    await expect.element(rootPin).toBeVisible()
    await expect.element(rootPin).toHaveAttribute("aria-checked", "true")
    await expect.element(descRadio).toHaveAttribute("aria-checked", "true")
    await expect
      .poll(() => document.activeElement)
      .toBe(level1Trigger.element())
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)

    // Escape at depth 0 -> closes Sheet cleanly and returns focus to root trigger
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="sheet-content"]').length,
      )
      .toBe(0)
    await expect.poll(() => document.activeElement).toBe(rootTrigger.element())
    await view.unmount()
  })

  it("renders runnable ResponsiveDropdownMenuDemo across desktop, tablet, and mobile with zero axe violations", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await page.viewport(1440, 900)
    const view = await render(
      <main className="p-8">
        <ResponsiveDropdownMenuDemo />
      </main>,
    )

    const trigger = page.getByRole("button", { name: "Actions" })
    await trigger.click()
    await waitForSettledOpacity('[data-slot="dropdown-menu-content"]')
    expect(
      document
        .querySelector('[data-slot="dropdown-menu-content"]')
        ?.getAttribute("data-surface"),
    ).toBe("dropdown")
    expect((await runPortalAxe()).violations).toEqual([])

    await page.viewport(768, 800)
    const sheetDialog = page.getByRole("dialog", { name: "Document Actions" })
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    await waitForSettledOpacity('[data-slot="sheet-content"]')
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.viewport(390, 844)
    const drawerDialog = page.getByRole("dialog", { name: "Document Actions" })
    await expect.element(drawerDialog).toHaveAttribute("data-surface", "drawer")
    await waitForSettledOpacity('[data-slot="drawer-popup"]')
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(drawerDialog).not.toBeInTheDocument()
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("cleans up detached trigger registrations after re-renders and unmount (F1 regression)", async () => {
    await page.viewport(1440, 900)
    const handle = createResponsiveOverlayHandle<{ readonly id: string }>()
    const stablePayload = { id: "stable-row" }

    function DetachedMenuHarness() {
      const [mounted, setMounted] = useState(true)
      const [count, setCount] = useState(0)

      return (
        <div>
          <Button type="button" onClick={() => setCount((n) => n + 1)}>
            Rerender menu ({count})
          </Button>
          <Button type="button" onClick={() => setMounted(false)}>
            Unmount menu trigger
          </Button>
          {mounted ? (
            <ResponsiveDropdownMenuTrigger
              id="detached-menu-trigger"
              handle={handle}
              payload={stablePayload}
              render={<Button variant="outline" />}
            >
              Detached menu ({count})
            </ResponsiveDropdownMenuTrigger>
          ) : null}
          <ResponsiveDropdownMenu handle={handle}>
            <ResponsiveDropdownMenuContent>
              <ResponsiveDropdownMenuItem>Edit</ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuContent>
          </ResponsiveDropdownMenu>
        </div>
      )
    }

    const view = await render(<DetachedMenuHarness />)
    expect(handle.getTriggerIds()).toEqual(["detached-menu-trigger"])

    await page.getByRole("button", { name: "Rerender menu (0)" }).click()
    await page.getByRole("button", { name: "Rerender menu (1)" }).click()
    expect(handle.getTriggerIds()).toEqual(["detached-menu-trigger"])

    await page.getByRole("button", { name: "Unmount menu trigger" }).click()
    await expect.poll(() => handle.getTriggerIds()).toEqual([])
    expect(handle.getTrigger("detached-menu-trigger")).toBeUndefined()

    await view.unmount()
  })

  it("forwards ref on ResponsiveDropdownMenuSubContent to the submenu list element on Drawer and Sheet (F2 regression)", async () => {
    const captured: { current: HTMLDivElement | null } = { current: null }
    const readCaptured = (): HTMLDivElement | null => captured.current

    function SubContentRefHarness() {
      const localRef = useRef<HTMLDivElement | null>(null)
      return (
        <ResponsiveDropdownMenu
          defaultOpen
          responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
        >
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Menu with sub ref
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuSub>
              <ResponsiveDropdownMenuSubTrigger>
                Share
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent
                ref={(node) => {
                  localRef.current = node
                  captured.current = node
                }}
              >
                <ResponsiveDropdownMenuItem>
                  Copy link
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      )
    }

    // Drawer surface
    await page.viewport(390, 844)
    const drawerView = await render(<SubContentRefHarness />)
    await page.getByRole("menuitem", { name: "Share" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Copy link" }))
      .toBeVisible()
    const drawerSubEl = readCaptured()
    expect(drawerSubEl).toBeInstanceOf(HTMLDivElement)
    expect(drawerSubEl?.getAttribute("role")).toBe("menu")
    expect(drawerSubEl?.getAttribute("data-surface")).toBe("drawer")
    await drawerView.unmount()

    // Sheet surface
    captured.current = null
    await page.viewport(768, 800)
    const sheetView = await render(<SubContentRefHarness />)
    await page.getByRole("menuitem", { name: "Share" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Copy link" }))
      .toBeVisible()
    const sheetSubEl = readCaptured()
    expect(sheetSubEl).toBeInstanceOf(HTMLDivElement)
    expect(sheetSubEl?.getAttribute("role")).toBe("menu")
    expect(sheetSubEl?.getAttribute("data-surface")).toBe("sheet")
    await sheetView.unmount()
  })

  it("preserves nested submenus when details.cancel() vetoes closeAll() and supports controlled dismissal on Drawer and Sheet (F10 regression)", async () => {
    for (const { label, width } of [
      { label: "drawer", width: 390 },
      { label: "sheet", width: 768 },
    ] as const) {
      await page.viewport(width, 844)
      let allowClose = false
      const reasons: string[] = []

      function ControlledVetoMenu() {
        const [open, setOpen] = useState(true)
        return (
          <div>
            <output data-testid={`menu-open-${label}`}>{String(open)}</output>
            <ResponsiveDropdownMenu
              open={open}
              responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
              onOpenChange={(nextOpen, details) => {
                if (!nextOpen) {
                  reasons.push(details.reason)
                  if (!allowClose) {
                    details.cancel()
                    return
                  }
                }
                setOpen(nextOpen)
              }}
            >
              <ResponsiveDropdownMenuTrigger
                render={<Button variant="outline" />}
              >
                Open {label}
              </ResponsiveDropdownMenuTrigger>
              <ResponsiveDropdownMenuContent>
                <ResponsiveDropdownMenuSub>
                  <ResponsiveDropdownMenuSubTrigger>
                    Share
                  </ResponsiveDropdownMenuSubTrigger>
                  <ResponsiveDropdownMenuSubContent>
                    <ResponsiveDropdownMenuItem>
                      Copy link
                    </ResponsiveDropdownMenuItem>
                  </ResponsiveDropdownMenuSubContent>
                </ResponsiveDropdownMenuSub>
              </ResponsiveDropdownMenuContent>
            </ResponsiveDropdownMenu>
          </div>
        )
      }

      const view = await render(<ControlledVetoMenu />)
      await page.getByRole("menuitem", { name: "Share" }).click()
      const copyLink = page.getByRole("menuitem", { name: "Copy link" })
      await expect.element(copyLink).toBeVisible()

      // Vetoed closeAll() -> root AND nested submenu must stay open!
      await copyLink.click()
      expect(reasons).toEqual(["imperative-action"])
      await expect.element(copyLink).toBeVisible()
      await expect
        .element(page.getByTestId(`menu-open-${label}`))
        .toHaveTextContent("true")

      // Now allow dismissal -> controlled menu closes cleanly
      allowClose = true
      await copyLink.click()
      expect(reasons).toEqual(["imperative-action", "imperative-action"])
      await expect
        .element(page.getByTestId(`menu-open-${label}`))
        .toHaveTextContent("false")
      await expect.element(copyLink).not.toBeInTheDocument()

      await view.unmount()
    }

    // Controlled + handle unanchored guard on "dropdown" notifies onOpenChange(false, details)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await page.viewport(1440, 900)
    const handle = createResponsiveOverlayHandle<string>()
    const unanchoredCalls: Array<{
      readonly open: boolean
      readonly reason: string
    }> = []

    function ControlledUnanchoredDropdown() {
      const [open, setOpen] = useState(true)
      return (
        <div>
          <output data-testid="dropdown-unanchored-open">{String(open)}</output>
          <ResponsiveDropdownMenu
            handle={handle}
            open={open}
            onOpenChange={(nextOpen, details) => {
              unanchoredCalls.push({ open: nextOpen, reason: details.reason })
              setOpen(nextOpen)
            }}
          >
            <ResponsiveDropdownMenuContent>
              <ResponsiveDropdownMenuItem>Edit</ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuContent>
          </ResponsiveDropdownMenu>
        </div>
      )
    }

    const unanchoredView = await render(<ControlledUnanchoredDropdown />)
    await expect
      .element(page.getByTestId("dropdown-unanchored-open"))
      .toHaveTextContent("false")
    expect(unanchoredCalls).toEqual([
      { open: false, reason: "imperative-action" },
    ])
    expect(handle.isOpen).toBe(false)
    expect(warnSpy).toHaveBeenCalled()
    await unanchoredView.unmount()
  })

  it("preserves defaultOpen and controlled open={true} submenus when resizing an open menu into Sheet and resets drill-down cleanly on unmount", async () => {
    // 1. defaultOpen submenu survives live Drawer -> Sheet resize, and uncontrolled submenu resets when leaving Sheet
    await page.viewport(390, 844)
    const defaultOpenView = await render(
      <ResponsiveDropdownMenu
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
      >
        <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Open menu
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenuContent>
          <ResponsiveDropdownMenuItem closeOnClick={false}>
            Rename
          </ResponsiveDropdownMenuItem>
          <ResponsiveDropdownMenuSub id="export-sub" title="Export" defaultOpen>
            <ResponsiveDropdownMenuSubTrigger>
              Export
            </ResponsiveDropdownMenuSubTrigger>
            <ResponsiveDropdownMenuSubContent>
              <ResponsiveDropdownMenuItem closeOnClick={false}>
                Export PDF
              </ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuSubContent>
          </ResponsiveDropdownMenuSub>
          <ResponsiveDropdownMenuSub id="more-sub" title="More">
            <ResponsiveDropdownMenuSubTrigger>
              More
            </ResponsiveDropdownMenuSubTrigger>
            <ResponsiveDropdownMenuSubContent>
              <ResponsiveDropdownMenuItem closeOnClick={false}>
                Archive
              </ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuSubContent>
          </ResponsiveDropdownMenuSub>
        </ResponsiveDropdownMenuContent>
      </ResponsiveDropdownMenu>,
    )

    await expect
      .element(page.getByRole("menuitem", { name: "Export PDF" }))
      .toBeVisible()

    // Resize open menu from Drawer into Sheet -> defaultOpen submenu must stay open
    await page.viewport(768, 844)
    await expect
      .element(
        page.getByRole("dialog").filter({ has: page.getByText("Export") }),
      )
      .toBeVisible()
    await vi.waitFor(() => {
      expect(document.querySelector('[data-slot="drilldown"]')).not.toBeNull()
    })
    await expect
      .element(page.getByRole("menuitem", { name: "Export PDF" }))
      .toBeVisible()

    // Navigate Back to root, open uncontrolled non-defaultOpen submenu, then leave Sheet and return
    await page.getByRole("button", { name: "Back" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Rename" }))
      .toBeVisible()
    await page.getByRole("menuitem", { name: "More" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Archive" }))
      .toBeVisible()

    // Leave Sheet -> Drawer (unmounts ActionSheetDrilldownProvider) -> re-enter Sheet
    await page.viewport(390, 844)
    await expect
      .poll(() => document.querySelector('[data-slot="drilldown"]'))
      .toBeNull()
    await expect
      .element(page.getByRole("menuitem", { name: "Export PDF" }))
      .toBeVisible()
    await page.viewport(768, 844)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="drilldown"]')
          ?.getAttribute("data-depth"),
      )
      .toBe("1")
    await expect
      .element(page.getByRole("menuitem", { name: "Export PDF" }))
      .toBeVisible()
    await defaultOpenView.unmount()

    // 2. Controlled open={true} submenu survives live Drawer -> Sheet resize without spurious close callback
    await page.viewport(390, 844)
    const onSubOpenChange = vi.fn()
    function ControlledSubResizeMenu() {
      const [subOpen, setSubOpen] = useState(true)
      return (
        <ResponsiveDropdownMenu
          defaultOpen
          responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
        >
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open controlled sub
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem closeOnClick={false}>
              Edit
            </ResponsiveDropdownMenuItem>
            <ResponsiveDropdownMenuSub
              id="controlled-share"
              title="Share"
              open={subOpen}
              onOpenChange={(next) => {
                onSubOpenChange(next)
                setSubOpen(next)
              }}
            >
              <ResponsiveDropdownMenuSubTrigger>
                Share
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuItem closeOnClick={false}>
                  Copy URL
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      )
    }

    const controlledView = await render(<ControlledSubResizeMenu />)
    await expect
      .element(page.getByRole("menuitem", { name: "Copy URL" }))
      .toBeVisible()

    await page.viewport(768, 844)
    await vi.waitFor(() => {
      expect(document.querySelector('[data-slot="drilldown"]')).not.toBeNull()
    })
    await expect
      .element(page.getByRole("menuitem", { name: "Copy URL" }))
      .toBeVisible()
    expect(onSubOpenChange).not.toHaveBeenCalled()

    await controlledView.unmount()
  })

  it("supports host-derived render, orientation, OffsetFunction, Object.is radio values, and cancelable ChangeEventDetails across dropdown, Drawer, and Sheet", async () => {
    const objectRadioValue = { tier: "enterprise" }

    for (const { surface, width } of [
      { surface: "dropdown", width: 1200 },
      { surface: "drawer", width: 390 },
      { surface: "sheet", width: 768 },
    ] as const) {
      await page.viewport(width, 844)
      let cancelCheck = true
      let cancelRadio = true
      const checkReasons: string[] = []
      const radioReasons: string[] = []
      const radioSelected: unknown[] = []

      const view = await render(
        <ResponsiveDropdownMenu
          defaultOpen
          responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
        >
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Host Parity {surface}
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuGroup
              render={<section data-testid={`custom-group-${surface}`} />}
            >
              <ResponsiveDropdownMenuLabel
                render={<div data-testid={`custom-label-${surface}`} />}
              >
                Options
              </ResponsiveDropdownMenuLabel>
              <ResponsiveDropdownMenuCheckboxItem
                defaultChecked={false}
                onCheckedChange={(_checked, details) => {
                  checkReasons.push(details.reason)
                  if (cancelCheck) {
                    details.cancel()
                  }
                }}
              >
                Auto Save
              </ResponsiveDropdownMenuCheckboxItem>
            </ResponsiveDropdownMenuGroup>
            <ResponsiveDropdownMenuSeparator
              orientation="vertical"
              render={<div data-testid={`custom-sep-${surface}`} />}
            />
            <ResponsiveDropdownMenuRadioGroup
              defaultValue={1}
              render={<div data-testid={`custom-rg-${surface}`} />}
              onValueChange={(nextValue, details) => {
                radioSelected.push(nextValue)
                radioReasons.push(details.reason)
                if (cancelRadio) {
                  details.cancel()
                }
              }}
            >
              <ResponsiveDropdownMenuRadioItem value={1}>
                Starter
              </ResponsiveDropdownMenuRadioItem>
              <ResponsiveDropdownMenuRadioItem value={objectRadioValue}>
                Enterprise
              </ResponsiveDropdownMenuRadioItem>
            </ResponsiveDropdownMenuRadioGroup>
            <ResponsiveDropdownMenuSub title="Advanced">
              <ResponsiveDropdownMenuSubTrigger>
                Advanced
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent
                alignOffset={({ anchor }) => Math.min(anchor.height, 4)}
                sideOffset={() => 2}
                render={<div data-testid={`custom-sub-${surface}`} />}
              >
                <ResponsiveDropdownMenuItem closeOnClick={false}>
                  Inspect
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>,
      )

      // Custom render targets mounted without DOM `render` leakage
      const groupEl = document.querySelector<HTMLElement>(
        `[data-testid="custom-group-${surface}"]`,
      )!
      const labelEl = document.querySelector<HTMLElement>(
        `[data-testid="custom-label-${surface}"]`,
      )!
      const sepEl = document.querySelector<HTMLElement>(
        `[data-testid="custom-sep-${surface}"]`,
      )!
      const rgEl = document.querySelector<HTMLElement>(
        `[data-testid="custom-rg-${surface}"]`,
      )!
      expect(groupEl.tagName).toBe("SECTION")
      expect(groupEl.hasAttribute("render")).toBe(false)
      expect(labelEl.hasAttribute("render")).toBe(false)
      expect(sepEl.getAttribute("aria-orientation")).toBe("vertical")
      expect(rgEl.hasAttribute("render")).toBe(false)

      // Cancelable checkbox & non-string radio across all 3 Surfaces
      const checkItem = page.getByRole("menuitemcheckbox", {
        name: "Auto Save",
      })
      await expect.element(checkItem).toHaveAttribute("aria-checked", "false")
      await checkItem.click()
      expect(checkReasons).toEqual(["item-press"])
      await expect.element(checkItem).toHaveAttribute("aria-checked", "false")
      cancelCheck = false
      await checkItem.click()
      await expect.element(checkItem).toHaveAttribute("aria-checked", "true")

      const radioStarter = page.getByRole("menuitemradio", { name: "Starter" })
      const radioEnterprise = page.getByRole("menuitemradio", {
        name: "Enterprise",
      })
      await expect.element(radioStarter).toHaveAttribute("aria-checked", "true")
      await radioEnterprise.click()
      expect(radioReasons).toEqual(["item-press"])
      expect(radioSelected).toEqual([objectRadioValue])
      await expect
        .element(radioEnterprise)
        .toHaveAttribute("aria-checked", "false")
      cancelRadio = false
      await radioEnterprise.click()
      await expect
        .element(radioEnterprise)
        .toHaveAttribute("aria-checked", "true")

      // SubContent render + OffsetFunction across all 3 Surfaces
      await page.getByRole("menuitem", { name: "Advanced" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Inspect" }))
        .toBeVisible()
      const subEl = document.querySelector<HTMLElement>(
        `[data-testid="custom-sub-${surface}"]`,
      )!
      expect(subEl).not.toBeNull()
      expect(subEl.hasAttribute("render")).toBe(false)

      const axeResult = await runPortalAxe()
      expect(axeResult.violations).toEqual([])

      await view.unmount()
    }
  })

  it("enforces disabled parity on dropdown, drawer, and sheet separately for controlled open, uncontrolled defaultOpen, and imperative open", async () => {
    for (const surface of ["dropdown", "drawer", "sheet"] as const) {
      await page.viewport(
        surface === "dropdown" ? 1280 : surface === "sheet" ? 768 : 390,
        844,
      )
      const responsive = { base: surface } as const

      // 1. Controlled open={true} while disabled={true} never opens popup
      const controlledView = await render(
        <ResponsiveDropdownMenu responsive={responsive} open disabled>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Controlled disabled
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Secret Item</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>,
      )
      try {
        await nextFrames(2)
        expect(
          document.querySelector('[data-slot="dropdown-menu-content"]'),
        ).toBeNull()
        expect(document.querySelector('[data-slot="drawer-popup"]')).toBeNull()
        expect(document.querySelector('[data-slot="sheet-content"]')).toBeNull()
        expect(
          page.getByRole("menuitem", { name: "Secret Item" }).query(),
        ).toBeNull()
      } finally {
        await controlledView.unmount()
      }

      // 2. Uncontrolled defaultOpen={true} while disabled={true} stays closed even after disabled flips false
      const defaultOpenView = await render(
        <ResponsiveDropdownMenu responsive={responsive} defaultOpen disabled>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            DefaultOpen disabled
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>
              DefaultOpen Secret
            </ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>,
      )
      try {
        await nextFrames(2)
        expect(
          page.getByRole("menuitem", { name: "DefaultOpen Secret" }).query(),
        ).toBeNull()
        await defaultOpenView.rerender(
          <ResponsiveDropdownMenu
            responsive={responsive}
            defaultOpen
            disabled={false}
          >
            <ResponsiveDropdownMenuTrigger
              render={<Button variant="outline" />}
            >
              DefaultOpen disabled
            </ResponsiveDropdownMenuTrigger>
            <ResponsiveDropdownMenuContent>
              <ResponsiveDropdownMenuItem>
                DefaultOpen Secret
              </ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuContent>
          </ResponsiveDropdownMenu>,
        )
        await nextFrames(2)
        expect(
          page.getByRole("menuitem", { name: "DefaultOpen Secret" }).query(),
        ).toBeNull()
      } finally {
        await defaultOpenView.unmount()
      }

      // 3. Imperative open via handle.open(...) while disabled={true} is canceled and stays closed
      const impHandle = createResponsiveOverlayHandle<string>()
      const onOpenChangeSpy = vi.fn()
      const impView = await render(
        <div>
          <ResponsiveDropdownMenuTrigger
            id={`imp-trigger-${surface}`}
            handle={impHandle}
            render={<Button variant="outline" />}
          >
            Imperative trigger
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenu
            responsive={responsive}
            handle={impHandle}
            disabled
            onOpenChange={onOpenChangeSpy}
          >
            <ResponsiveDropdownMenuContent>
              <ResponsiveDropdownMenuItem>
                Imperative Secret
              </ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuContent>
          </ResponsiveDropdownMenu>
        </div>,
      )
      try {
        impHandle.open(`imp-trigger-${surface}`)
        await nextFrames(2)
        expect(
          page.getByRole("menuitem", { name: "Imperative Secret" }).query(),
        ).toBeNull()
        expect(onOpenChangeSpy).not.toHaveBeenCalled()
      } finally {
        await impView.unmount()
      }

      // 4. Toggling disabled false -> true -> false on an open uncontrolled menu resets open state
      function ToggleDisabledHarness({
        disabled,
      }: {
        readonly disabled: boolean
      }) {
        return (
          <ResponsiveDropdownMenu responsive={responsive} disabled={disabled}>
            <ResponsiveDropdownMenuTrigger
              render={<Button variant="outline" />}
            >
              Re-enable trigger
            </ResponsiveDropdownMenuTrigger>
            <ResponsiveDropdownMenuContent>
              <ResponsiveDropdownMenuItem>
                Re-enable Secret
              </ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuContent>
          </ResponsiveDropdownMenu>
        )
      }

      const toggleView = await render(
        <ToggleDisabledHarness disabled={false} />,
      )
      try {
        await page.getByRole("button", { name: "Re-enable trigger" }).click()
        await expect
          .element(page.getByRole("menuitem", { name: "Re-enable Secret" }))
          .toBeVisible()

        await toggleView.rerender(<ToggleDisabledHarness disabled={true} />)
        await expect
          .poll(() =>
            page.getByRole("menuitem", { name: "Re-enable Secret" }).query(),
          )
          .toBeNull()

        // Re-enabling must keep the menu closed (not spontaneously pop back open)
        await toggleView.rerender(<ToggleDisabledHarness disabled={false} />)
        await nextFrames(3)
        expect(
          page.getByRole("menuitem", { name: "Re-enable Secret" }).query(),
        ).toBeNull()

        // Manual click opens normally again
        await page.getByRole("button", { name: "Re-enable trigger" }).click()
        await expect
          .element(page.getByRole("menuitem", { name: "Re-enable Secret" }))
          .toBeVisible()
      } finally {
        await toggleView.unmount()
      }
    }
  })

  it("preserves Sheet drill-down on ignored controlled close, silently resets on open true->false, and cascades Sub disabled", async () => {
    await page.viewport(768, 844)
    const onSubChange = vi.fn()
    function ControlledSheetHarness({ open }: { readonly open: boolean }) {
      return (
        <ResponsiveDropdownMenu responsive={{ base: "sheet" }} open={open}>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Controlled Sheet
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuSub id="ctrl-sub" onOpenChange={onSubChange}>
              <ResponsiveDropdownMenuSubTrigger>
                More
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuItem closeOnClick={false}>
                  Sub Leaf
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
            <ResponsiveDropdownMenuSub disabled>
              <ResponsiveDropdownMenuSubTrigger>
                Locked Sub
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuItem>
                Locked Direct Child
              </ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      )
    }
    const view = await render(<ControlledSheetHarness open={true} />)
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Locked Direct Child" }))
        .toHaveAttribute("aria-disabled", "true")
      await page.getByRole("menuitem", { name: "More" }).click()
      const subLeaf = page.getByRole("menuitem", { name: "Sub Leaf" })
      await expect.element(subLeaf).toBeVisible()
      // Ignored close (parent keeps open={true}) preserves drill-down without spurious Sub onOpenChange(false)
      await page.getByRole("button", { name: "Close" }).click()
      await nextFrames(2)
      await expect.element(subLeaf).toBeVisible()
      expect(onSubChange).toHaveBeenCalledTimes(1)
      // External open true -> false silently resets without firing Sub onOpenChange(false)
      await view.rerender(<ControlledSheetHarness open={false} />)
      await nextFrames(2)
      expect(onSubChange).toHaveBeenCalledTimes(1)
      await view.rerender(<ControlledSheetHarness open={true} />)
      await expect
        .element(page.getByRole("menuitem", { name: "More" }))
        .toBeVisible()
    } finally {
      await view.unmount()
    }
  })
})
