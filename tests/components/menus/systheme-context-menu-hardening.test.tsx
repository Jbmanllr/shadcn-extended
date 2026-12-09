import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { SysthemeContextMenuDemo } from "../../../registry/shadcn/examples/menus/systheme-context-menu-demo"
import { Button } from "@/components/ui/button"
import { useActionSheetMenu } from "@/components/ui/action-sheet-core"
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import {
  SysthemeContextMenu,
  SysthemeContextMenuContent,
  SysthemeContextMenuItem,
  SysthemeContextMenuMobileTrigger,
  SysthemeContextMenuSub,
  SysthemeContextMenuSubContent,
  SysthemeContextMenuSubTrigger,
  SysthemeContextMenuTrigger,
} from "@/components/ui/systheme-context-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { runPortalAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("SysthemeContextMenu hardening (#237)", () => {
  it("forwards isOpenControlled into desktop fallback Action Sheet root and nested submenus when opened via MobileTrigger", async () => {
    await emulateFineDesktop(1200, 800)

    function ControlledFallbackProbe({ testId }: { readonly testId: string }) {
      const { state } = useActionSheetMenu()
      return (
        <output
          data-testid={testId}
          data-controlled={String(state.isOpenControlled)}
          data-submenu={String(state.isSubmenu)}
        />
      )
    }

    function ControlledDesktopFallbackHarness() {
      const [open, setOpen] = useState(false)
      return (
        <ResponsiveProvider inputCapability="fine">
          <SysthemeContextMenu
            sheetSurface={actionSheetSheetSurface}
            responsive={{ base: "drawer", lg: "context-menu" }}
            coarseSurface="sheet"
            open={open}
            onOpenChange={(nextOpen) => {
              // Accept open, ignore close requests to prove controlled submenu retention.
              if (nextOpen) {
                setOpen(true)
              }
            }}
          >
            <SysthemeContextMenuTrigger>
              <div className="p-4">
                <span>Desktop controlled row</span>
                <SysthemeContextMenuMobileTrigger visibility="always" />
              </div>
            </SysthemeContextMenuTrigger>
            <SysthemeContextMenuContent>
              <ControlledFallbackProbe testId="fallback-root-probe" />
              <SysthemeContextMenuSub id="fallback-sub">
                <SysthemeContextMenuSubTrigger>
                  More
                </SysthemeContextMenuSubTrigger>
                <SysthemeContextMenuSubContent>
                  <ControlledFallbackProbe testId="fallback-sub-probe" />
                  <SysthemeContextMenuItem>
                    Nested Action
                  </SysthemeContextMenuItem>
                </SysthemeContextMenuSubContent>
              </SysthemeContextMenuSub>
            </SysthemeContextMenuContent>
          </SysthemeContextMenu>
        </ResponsiveProvider>
      )
    }

    const view = await render(<ControlledDesktopFallbackHarness />)
    try {
      await page.getByRole("button", { name: "Open menu" }).click()
      await expect
        .element(page.getByRole("dialog", { name: "Menu" }))
        .toHaveAttribute("data-surface", "sheet")

      await expect
        .element(page.getByTestId("fallback-root-probe"))
        .toHaveAttribute("data-controlled", "true")

      await page.getByRole("menuitem", { name: "More" }).click()
      const nestedAction = page.getByRole("menuitem", { name: "Nested Action" })
      await expect.element(nestedAction).toBeVisible()
      await expect
        .element(page.getByTestId("fallback-sub-probe"))
        .toHaveAttribute("data-controlled", "true")
      await expect
        .element(page.getByTestId("fallback-sub-probe"))
        .toHaveAttribute("data-submenu", "true")

      // Clicking a nested item invokes closeAll(); because isOpenControlled is true
      // and the controlled parent keeps open={true}, the Sheet drill-down stays open.
      await nestedAction.click()
      await nextFrames(2)
      await expect.element(nestedAction).toBeVisible()
    } finally {
      await view.unmount()
    }
  })

  it("enforces data-slot and >= 44x44px coarse hit targets on both default and custom-render MobileTrigger while preserving compact fine-pointer geometry", async () => {
    await emulateFineDesktop(1200, 800)

    const view = await render(
      <ResponsiveProvider inputCapability="fine">
        <SysthemeContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <SysthemeContextMenuTrigger>
            <div className="flex items-center gap-4 p-4">
              <SysthemeContextMenuMobileTrigger
                data-testid="default-mobile-trigger"
                visibility="always"
                aria-label="Default actions"
              />
              <SysthemeContextMenuMobileTrigger
                data-testid="custom-mobile-trigger"
                visibility="always"
                render={<Button variant="outline" size="xs" />}
              >
                Actions
              </SysthemeContextMenuMobileTrigger>
            </div>
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuContent>
            <SysthemeContextMenuItem>Rename</SysthemeContextMenuItem>
          </SysthemeContextMenuContent>
        </SysthemeContextMenu>
      </ResponsiveProvider>,
    )

    try {
      const defaultEl = page
        .getByTestId("default-mobile-trigger")
        .element() as HTMLElement
      const customEl = page
        .getByTestId("custom-mobile-trigger")
        .element() as HTMLElement

      expect(defaultEl.getAttribute("data-slot")).toBe(
        "context-menu-mobile-trigger",
      )
      expect(customEl.getAttribute("data-slot")).toBe(
        "context-menu-mobile-trigger",
      )

      // Fine desktop: visual sizes stay compact (default icon = 32x32, custom xs = 24px tall)
      const fineDefaultRect = defaultEl.getBoundingClientRect()
      expect(fineDefaultRect.width).toBeLessThan(44)
      expect(fineDefaultRect.height).toBeLessThan(44)
      expect(customEl.getBoundingClientRect().height).toBeLessThan(44)

      // Coarse touch emulation: BOTH default and custom-render buttons expand to >= 44x44px
      await emulateCoarseTouch(390, 844)
      await nextFrames(2)

      // Re-query because breakpoint swap from "context-menu" -> "drawer" remounts Trigger
      const coarseDefaultEl = page
        .getByTestId("default-mobile-trigger")
        .element() as HTMLElement
      const coarseCustomEl = page
        .getByTestId("custom-mobile-trigger")
        .element() as HTMLElement

      expect(coarseDefaultEl.getAttribute("data-slot")).toBe(
        "context-menu-mobile-trigger",
      )
      expect(coarseCustomEl.getAttribute("data-slot")).toBe(
        "context-menu-mobile-trigger",
      )

      const coarseDefaultRect = coarseDefaultEl.getBoundingClientRect()
      expect(coarseDefaultRect.width).toBeGreaterThanOrEqual(44)
      expect(coarseDefaultRect.height).toBeGreaterThanOrEqual(44)

      const coarseCustomRect = coarseCustomEl.getBoundingClientRect()
      expect(coarseCustomRect.width).toBeGreaterThanOrEqual(44)
      expect(coarseCustomRect.height).toBeGreaterThanOrEqual(44)

      const coarseCustomAfter = window.getComputedStyle(
        coarseCustomEl,
        "::after",
      )
      expect(parseFloat(coarseCustomAfter.minWidth)).toBeGreaterThanOrEqual(44)
      expect(parseFloat(coarseCustomAfter.minHeight)).toBeGreaterThanOrEqual(44)
    } finally {
      await view.unmount()
    }
  })

  it("expands native context-menu items to >= 44px on hybrid touch laptops via any-pointer-coarse:min-h-11 without altering fine-only desktop heights", async () => {
    await emulateFineDesktop(1200, 800)

    const view = await render(
      <ResponsiveProvider inputCapability="fine">
        <SysthemeContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <SysthemeContextMenuTrigger data-testid="hybrid-native-trigger">
            <div className="p-8">Hybrid native row</div>
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuContent>
            <SysthemeContextMenuItem>Rename</SysthemeContextMenuItem>
          </SysthemeContextMenuContent>
        </SysthemeContextMenu>
      </ResponsiveProvider>,
    )

    try {
      const triggerEl = page
        .getByTestId("hybrid-native-trigger")
        .element() as HTMLElement
      const rect = triggerEl.getBoundingClientRect()
      triggerEl.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          button: 2,
          clientX: Math.round(rect.left + rect.width / 2),
          clientY: Math.round(rect.top + rect.height / 2),
        }),
      )

      const renameItem = page.getByRole("menuitem", { name: "Rename" })
      await expect.element(renameItem).toBeVisible()
      expect(renameItem.element().className).toContain(
        "any-pointer-coarse:min-h-11",
      )
      expect(renameItem.element().getBoundingClientRect().height).toBeLessThan(
        44,
      )

      // Hybrid touch hardware: fine primary inputCapability keeps "context-menu",
      // while CSS (any-pointer: coarse) expands native menu items to >= 44px.
      await emulateCoarseTouch(1200, 800)
      await expect
        .poll(() => renameItem.element().getBoundingClientRect().height)
        .toBeGreaterThanOrEqual(44)
    } finally {
      await view.unmount()
    }
  })

  it("forwards highlightItemOnHover and onItemHighlighted on adapted Sheet and desktop fallback Action Sheet surfaces", async () => {
    await emulateFineDesktop(700, 800)

    const events: Array<{
      readonly label: string | undefined
      readonly reason: string
      readonly hasEl: boolean
    }> = []

    const renderHarness = (highlightItemOnHover: boolean) => (
      <SysthemeContextMenu
        sheetSurface={actionSheetSheetSurface}
        responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
        highlightItemOnHover={highlightItemOnHover}
        onItemHighlighted={(item, details) => {
          events.push({
            label: details.label,
            reason: details.reason,
            hasEl: item instanceof HTMLElement,
          })
        }}
      >
        <SysthemeContextMenuTrigger>
          <div className="p-4">
            <SysthemeContextMenuMobileTrigger visibility="always" />
          </div>
        </SysthemeContextMenuTrigger>
        <SysthemeContextMenuContent>
          <SysthemeContextMenuItem>Rename</SysthemeContextMenuItem>
          <SysthemeContextMenuItem>Duplicate</SysthemeContextMenuItem>
        </SysthemeContextMenuContent>
      </SysthemeContextMenu>
    )

    const view = await render(renderHarness(true))
    try {
      await page.getByRole("button", { name: "Open menu" }).click()
      const rename = page.getByRole("menuitem", { name: "Rename" })
      const duplicate = page.getByRole("menuitem", { name: "Duplicate" })
      await expect.element(rename).toBeVisible()
      events.length = 0

      // Pointer hover emits reason: "pointer" when highlightItemOnHover is true
      await userEvent.hover(duplicate)
      expect(events).toContainEqual({
        label: "Duplicate",
        reason: "pointer",
        hasEl: true,
      })

      // Keyboard navigation emits reason: "keyboard"
      events.length = 0
      ;(rename.element() as HTMLElement).focus()
      await userEvent.keyboard("{ArrowDown}")
      expect(events).toContainEqual({
        label: "Duplicate",
        reason: "keyboard",
        hasEl: true,
      })

      // Disabling highlightItemOnHover suppresses pointer highlights while preserving keyboard highlights
      await view.rerender(renderHarness(false))
      const sheetContent = document.querySelector<HTMLElement>(
        '[data-slot="sheet-content"]',
      )
      expect(sheetContent?.getAttribute("data-highlight-on-hover")).toBe(
        "false",
      )

      events.length = 0
      await userEvent.hover(rename)
      expect(events.some((e) => e.reason === "pointer")).toBe(false)

      await userEvent.keyboard("{ArrowUp}")
      expect(events).toContainEqual({
        label: "Rename",
        reason: "keyboard",
        hasEl: true,
      })

      // Closing clears highlight with item === undefined and reason === "none"
      events.length = 0
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.querySelector('[data-slot="sheet-content"]'))
        .toBeNull()
      expect(events).toContainEqual({
        label: undefined,
        reason: "none",
        hasEl: false,
      })

      // Also verify desktop fallback Action Sheet (opened via MobileTrigger on "context-menu")
      await emulateFineDesktop(1200, 800)
      await view.rerender(renderHarness(true))
      await page.getByRole("button", { name: "Open menu" }).click()
      const fallbackDuplicate = page.getByRole("menuitem", {
        name: "Duplicate",
      })
      await expect.element(fallbackDuplicate).toBeVisible()
      events.length = 0
      await userEvent.hover(fallbackDuplicate)
      expect(events).toContainEqual({
        label: "Duplicate",
        reason: "pointer",
        hasEl: true,
      })
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
        .toBeNull()
    } finally {
      await view.unmount()
    }
  })

  it("exercises expanded SysthemeContextMenuDemo controls (coarseSurface, visibility, custom-render MobileTrigger, controlled open, disabled, actionsRef) with zero axe violations", async () => {
    await emulateFineDesktop(1200, 800)

    const view = await render(
      <main>
        <SysthemeContextMenuDemo />
      </main>,
    )

    try {
      const axeIdle = await runPortalAxe()
      expect(axeIdle.violations).toEqual([])

      // Switch coarseSurface to "sheet" and open programmatically via controlled open
      await page.getByRole("button", { name: "Coarse: sheet" }).click()
      await page.getByRole("button", { name: "Open controlled" }).click()
      const controlledDialog = page.getByRole("dialog", {
        name: "Invoice #2048 Actions",
      })
      await expect.element(controlledDialog).toBeVisible()
      await expect
        .element(controlledDialog)
        .toHaveAttribute("data-surface", "sheet")

      const axeOpen = await runPortalAxe()
      expect(axeOpen.violations).toEqual([])

      // Close via actionsRef button inside footer
      await page.getByRole("button", { name: "Close via actionsRef" }).click()
      await expect
        .poll(() => document.querySelector('[data-slot="sheet-content"]'))
        .toBeNull()

      // Toggle visibility="always" on primary card and verify primary MobileTrigger becomes visible on fine desktop
      await page.getByRole("button", { name: "Visibility: always" }).click()
      const primaryMobileBtn = page.getByRole("button", { name: "Open menu" })
      await expect.element(primaryMobileBtn).toBeVisible()

      // Toggle disabled on -> primary MobileTrigger is disabled and does not open
      await page.getByRole("button", { name: "Disable menu" }).click()
      await expect.element(primaryMobileBtn).toBeDisabled()
      await page.getByRole("button", { name: "Enable menu" }).click()
      await expect.element(primaryMobileBtn).toBeEnabled()

      // Secondary card custom-render MobileTrigger ("Actions") opens Sheet fallback cleanly
      const customActionsBtn = page.getByRole("button", { name: "Actions" })
      await expect
        .element(customActionsBtn)
        .toHaveAttribute("data-slot", "context-menu-mobile-trigger")
      await customActionsBtn.click()
      const secondaryDialog = page.getByRole("dialog", {
        name: "Invoice #2049 Actions",
      })
      await expect.element(secondaryDialog).toBeVisible()
      await expect
        .element(secondaryDialog)
        .toHaveAttribute("data-surface", "sheet")

      const axeSecondary = await runPortalAxe()
      expect(axeSecondary.violations).toEqual([])
      await userEvent.keyboard("{Escape}")
    } finally {
      await view.unmount()
    }
  })

  it("clears stale keyboard highlight attribution on pointer activity and emits horizontal-orientation warnings in useEffect", async () => {
    await emulateFineDesktop(640, 800)

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const events: {
      readonly label: string | undefined
      readonly reason: string
    }[] = []

    const view = await render(
      <ResponsiveProvider>
        <SysthemeContextMenu
          defaultOpen
          orientation="horizontal"
          responsive={{ base: "drawer" }}
          onItemHighlighted={(_item, details) => {
            events.push({ label: details.label, reason: details.reason })
          }}
        >
          <SysthemeContextMenuTrigger>
            <div>Card</div>
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuContent>
            <SysthemeContextMenuItem>Rename</SysthemeContextMenuItem>
            <SysthemeContextMenuItem>Archive</SysthemeContextMenuItem>
          </SysthemeContextMenuContent>
        </SysthemeContextMenu>
      </ResponsiveProvider>,
    )

    try {
      await expect
        .poll(() =>
          warnSpy.mock.calls.some((call) =>
            String(call[0]).includes('orientation="horizontal"'),
          ),
        )
        .toBe(true)

      const renameItem = page.getByRole("menuitem", { name: "Rename" })
      const archiveItem = page.getByRole("menuitem", { name: "Archive" })
      await expect.element(renameItem).toBeVisible()
      await expect.element(archiveItem).toBeVisible()

      // Dispatch a non-focus-moving keydown inside the adapted menu, then move pointer before focusing Archive
      const renameEl = renameItem.element() as HTMLElement
      const archiveEl = archiveItem.element() as HTMLElement
      renameEl.focus()
      await nextFrames(1)
      events.length = 0

      renameEl.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Shift", bubbles: true }),
      )
      archiveEl.dispatchEvent(
        new PointerEvent("pointerdown", {
          pointerType: "mouse",
          bubbles: true,
        }),
      )
      archiveEl.focus()
      await nextFrames(1)

      expect(events.some((entry) => entry.reason === "keyboard")).toBe(false)
      expect(events).toContainEqual({ label: "Archive", reason: "none" })
    } finally {
      await view.unmount()
    }
  })
})
