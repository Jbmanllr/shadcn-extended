import { StrictMode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  AdaptiveActionBar,
  AdaptiveActionBarContent,
  AdaptiveActionBarOverflow,
  AdaptiveActionBarOverflowContent,
  AdaptiveActionBarOverflowItem,
  AdaptiveActionBarOverflowTrigger,
} from "@/components/ui/adaptive-action-bar"
import {
  AdaptiveContextMenu,
  AdaptiveContextMenuContent,
  AdaptiveContextMenuItem,
  AdaptiveContextMenuMobileTrigger,
  AdaptiveContextMenuTrigger,
} from "@/components/ui/adaptive-context-menu"
import {
  AdaptiveDropdownMenu,
  AdaptiveDropdownMenuContent,
  AdaptiveDropdownMenuHeader,
  AdaptiveDropdownMenuItem,
  AdaptiveDropdownMenuPortal,
  AdaptiveDropdownMenuSub,
  AdaptiveDropdownMenuSubContent,
  AdaptiveDropdownMenuSubTrigger,
  AdaptiveDropdownMenuTitle,
  AdaptiveDropdownMenuTrigger,
} from "@/components/ui/adaptive-dropdown-menu"
import {
  AdaptiveMenubar,
  AdaptiveMenubarContent,
  AdaptiveMenubarItem,
  AdaptiveMenubarMenu,
  AdaptiveMenubarSub,
  AdaptiveMenubarSubContent,
  AdaptiveMenubarSubTrigger,
  AdaptiveMenubarTrigger,
} from "@/components/ui/adaptive-menubar"
import type { OverlaySurfacePrimitiveActions } from "@/lib/overlay-surface-contract"
import { runAxe } from "../../setup/axe"
import { nextFrames, resetEmulation } from "../../setup/browser-helpers"
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"

afterEach(async () => {
  vi.restoreAllMocks()
  document.documentElement.dir = "ltr"
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("AdaptiveDropdownMenu & sibling menu hardening (browser)", () => {
  it("harmonizes showCloseButton map and closeIcon on AdaptiveDropdownMenu while keeping Drawer default false across sibling menus", async () => {
    await page.viewport(390, 844)

    // 1. AdaptiveDropdownMenu with showCloseButton map { drawer: true, sheet: false } + closeIcon
    const responsive = { base: "drawer", sm: "sheet" } as const
    const dropdownView = await render(
      <AdaptiveDropdownMenu
        responsive={responsive}
        defaultOpen
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Actions
        </AdaptiveDropdownMenuTrigger>
        <AdaptiveDropdownMenuContent
          showCloseButton={{ drawer: true, sheet: false }}
          closeIcon={<span data-testid="menu-custom-x">X</span>}
        >
          <AdaptiveDropdownMenuHeader>
            <AdaptiveDropdownMenuTitle>
              Document Actions
            </AdaptiveDropdownMenuTitle>
          </AdaptiveDropdownMenuHeader>
          <AdaptiveDropdownMenuItem>Rename</AdaptiveDropdownMenuItem>
        </AdaptiveDropdownMenuContent>
      </AdaptiveDropdownMenu>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Rename" }))
        .toBeVisible()
      expect(
        page
          .getByRole("button", { name: "Close" })
          .element()
          .getAttribute("data-slot"),
      ).toBe("drawer-close")
      expect(page.getByTestId("menu-custom-x").element()).not.toBeNull()
      expect((await runAxe(document.body)).violations).toEqual([])

      // Resize to sm -> Sheet where sheet: false hides the close button
      await page.viewport(768, 844)
      await nextFrames(3)
      await expect
        .element(page.getByRole("menuitem", { name: "Rename" }))
        .toBeVisible()
      expect(page.getByRole("button", { name: "Close" }).query()).toBeNull()
    } finally {
      await dropdownView.unmount()
    }

    // 2. Sibling callers (ContextMenu, Menubar, ActionBar overflow) keep Drawer default showCloseButton=false
    await page.viewport(390, 844)
    const contextView = await render(
      <AdaptiveContextMenu responsive={{ base: "drawer" }} open>
        <AdaptiveContextMenuTrigger>
          <div>Target</div>
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent>
          <AdaptiveContextMenuItem>Inspect</AdaptiveContextMenuItem>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Inspect" }))
        .toBeVisible()
      expect(page.getByRole("button", { name: "Close" }).query()).toBeNull()
    } finally {
      await contextView.unmount()
    }

    const menubarView = await render(
      <AdaptiveMenubar responsive={{ base: "drawer" }} defaultOpen>
        <AdaptiveMenubarMenu>
          <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
          <AdaptiveMenubarContent>
            <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
          </AdaptiveMenubarContent>
        </AdaptiveMenubarMenu>
      </AdaptiveMenubar>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "File" }))
        .toBeVisible()
      expect(page.getByRole("button", { name: "Close" }).query()).toBeNull()
    } finally {
      await menubarView.unmount()
    }

    const actionBarView = await render(
      <AdaptiveActionBar open responsive={{ base: "drawer" }}>
        <AdaptiveActionBarContent>
          <AdaptiveActionBarOverflow defaultOpen>
            <AdaptiveActionBarOverflowTrigger />
            <AdaptiveActionBarOverflowContent>
              <AdaptiveActionBarOverflowItem>
                Export
              </AdaptiveActionBarOverflowItem>
            </AdaptiveActionBarOverflowContent>
          </AdaptiveActionBarOverflow>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "Export" }))
        .toBeVisible()
      expect(page.getByRole("button", { name: "Close" }).query()).toBeNull()
    } finally {
      await actionBarView.unmount()
    }
  })

  it("applies overscroll-contain on native content, prevents double-portaling on Native Surface, and defaults native SubContent to logical inline-end", async () => {
    await page.viewport(1280, 800)

    const view = await render(
      <AdaptiveDropdownMenu responsive={{ base: "dropdown" }} defaultOpen>
        <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Open Menu
        </AdaptiveDropdownMenuTrigger>
        <AdaptiveDropdownMenuPortal>
          <AdaptiveDropdownMenuContent>
            <AdaptiveDropdownMenuItem>Alpha</AdaptiveDropdownMenuItem>
            <AdaptiveDropdownMenuSub defaultOpen>
              <AdaptiveDropdownMenuSubTrigger>
                More Options
              </AdaptiveDropdownMenuSubTrigger>
              <AdaptiveDropdownMenuSubContent>
                <AdaptiveDropdownMenuItem>
                  Nested Action
                </AdaptiveDropdownMenuItem>
              </AdaptiveDropdownMenuSubContent>
            </AdaptiveDropdownMenuSub>
          </AdaptiveDropdownMenuContent>
        </AdaptiveDropdownMenuPortal>
      </AdaptiveDropdownMenu>,
    )
    try {
      const content = document.querySelector<HTMLElement>(
        '[data-slot="dropdown-menu-content"]',
      )!
      expect(content).not.toBeNull()
      expect(getComputedStyle(content).overscrollBehaviorY).toBe("contain")

      // No double-portal: content sits inside a single [data-base-ui-portal] ancestor
      let portalAncestors = 0
      let node: HTMLElement | null = content.parentElement
      while (node !== null) {
        if (node.hasAttribute("data-base-ui-portal")) {
          portalAncestors += 1
        }
        node = node.parentElement
      }
      expect(portalAncestors).toBe(1)

      // Native SubContent defaults to logical inline-end
      const subContent = document.querySelector<HTMLElement>(
        '[data-slot="dropdown-menu-sub-content"]',
      )!
      expect(subContent.getAttribute("data-side")).toBe("inline-end")
    } finally {
      await view.unmount()
    }
  })

  it("honors closeParentOnEsc={true} vs single-level unwind across Native Surface, Drawer, and Sheet", async () => {
    for (const surface of ["dropdown", "drawer", "sheet"] as const) {
      await page.viewport(
        surface === "dropdown" ? 1280 : surface === "sheet" ? 768 : 390,
        844,
      )
      const responsive = { base: surface } as const

      // 1. Default (closeParentOnEsc omitted / false): Escape unwinds submenu only, root stays open
      const unwindView = await render(
        <AdaptiveDropdownMenu
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Menu Trigger
          </AdaptiveDropdownMenuTrigger>
          <AdaptiveDropdownMenuContent>
            <AdaptiveDropdownMenuItem>Root Row</AdaptiveDropdownMenuItem>
            <AdaptiveDropdownMenuSub>
              <AdaptiveDropdownMenuSubTrigger>
                Submenu
              </AdaptiveDropdownMenuSubTrigger>
              <AdaptiveDropdownMenuSubContent>
                <AdaptiveDropdownMenuItem>Child Row</AdaptiveDropdownMenuItem>
              </AdaptiveDropdownMenuSubContent>
            </AdaptiveDropdownMenuSub>
          </AdaptiveDropdownMenuContent>
        </AdaptiveDropdownMenu>,
      )
      try {
        await page.getByRole("button", { name: "Menu Trigger" }).click()
        await expect
          .element(page.getByRole("menuitem", { name: "Submenu" }))
          .toBeVisible()
        await page.getByRole("menuitem", { name: "Submenu" }).click()
        await expect
          .element(page.getByRole("menuitem", { name: "Child Row" }))
          .toBeVisible()

        await userEvent.keyboard("{Escape}")
        await expect
          .poll(() => page.getByRole("menuitem", { name: "Child Row" }).query())
          .toBeNull()
        await expect
          .element(page.getByRole("menuitem", { name: "Root Row" }))
          .toBeVisible()
      } finally {
        await unwindView.unmount()
      }

      // 2. closeParentOnEsc={true}: Escape closes the entire menu stack
      const closeAllView = await render(
        <AdaptiveDropdownMenu
          responsive={responsive}
          closeParentOnEsc
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Stack Trigger
          </AdaptiveDropdownMenuTrigger>
          <AdaptiveDropdownMenuContent>
            <AdaptiveDropdownMenuItem>Root Row</AdaptiveDropdownMenuItem>
            <AdaptiveDropdownMenuSub>
              <AdaptiveDropdownMenuSubTrigger>
                Submenu
              </AdaptiveDropdownMenuSubTrigger>
              <AdaptiveDropdownMenuSubContent>
                <AdaptiveDropdownMenuItem>Child Row</AdaptiveDropdownMenuItem>
              </AdaptiveDropdownMenuSubContent>
            </AdaptiveDropdownMenuSub>
          </AdaptiveDropdownMenuContent>
        </AdaptiveDropdownMenu>,
      )
      try {
        await page.getByRole("button", { name: "Stack Trigger" }).click()
        await expect
          .element(page.getByRole("menuitem", { name: "Submenu" }))
          .toBeVisible()
        await page.getByRole("menuitem", { name: "Submenu" }).click()
        await expect
          .element(page.getByRole("menuitem", { name: "Child Row" }))
          .toBeVisible()

        await userEvent.keyboard("{Escape}")
        await expect
          .poll(() => page.getByRole("menuitem", { name: "Child Row" }).query())
          .toBeNull()
        await expect
          .poll(() => page.getByRole("menuitem", { name: "Root Row" }).query())
          .toBeNull()
      } finally {
        await closeAllView.unmount()
      }
    }
  })

  it("forwards Sub actionsRef and onOpenChangeComplete on Drawer and Sheet, and renders stock Button custom renders with zero console.error", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    for (const surface of ["drawer", "sheet"] as const) {
      await page.viewport(surface === "drawer" ? 390 : 768, 844)
      const completed: boolean[] = []
      const subActionsRef: {
        current: OverlaySurfacePrimitiveActions | null
      } = { current: null }

      function SubForwardFixture() {
        return (
          <AdaptiveDropdownMenu
            responsive={{ base: surface }}
            defaultOpen
            sheetSurface={actionSheetSheetSurface}
          >
            <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
              Open
            </AdaptiveDropdownMenuTrigger>
            <AdaptiveDropdownMenuContent>
              <AdaptiveDropdownMenuItem
                closeOnClick={false}
                render={<Button variant="ghost" />}
              >
                Button Menu Item
              </AdaptiveDropdownMenuItem>
              <AdaptiveDropdownMenuSub
                actionsRef={subActionsRef}
                onOpenChangeComplete={(open) => completed.push(open)}
              >
                <AdaptiveDropdownMenuSubTrigger
                  render={<Button variant="ghost" />}
                >
                  Button Sub
                </AdaptiveDropdownMenuSubTrigger>
                <AdaptiveDropdownMenuSubContent>
                  <AdaptiveDropdownMenuItem closeOnClick={false}>
                    Sub Leaf
                  </AdaptiveDropdownMenuItem>
                </AdaptiveDropdownMenuSubContent>
              </AdaptiveDropdownMenuSub>
            </AdaptiveDropdownMenuContent>
          </AdaptiveDropdownMenu>
        )
      }

      const view = await render(<SubForwardFixture />)
      try {
        await page.getByRole("menuitem", { name: "Button Sub" }).click()
        await expect
          .element(page.getByRole("menuitem", { name: "Sub Leaf" }))
          .toBeVisible()
        await expect.poll(() => completed.includes(true)).toBe(true)

        expect(subActionsRef.current).not.toBeNull()
        subActionsRef.current?.close()

        await expect
          .poll(() => page.getByRole("menuitem", { name: "Sub Leaf" }).query())
          .toBeNull()
        await expect.poll(() => completed[completed.length - 1]).toBe(false)
        expect(errorSpy).not.toHaveBeenCalled()
        expect((await runAxe(document.body)).violations).toEqual([])
      } finally {
        await view.unmount()
      }
    }

    // Stock Button render on AdaptiveContextMenuMobileTrigger produces zero console.error
    await page.viewport(390, 844)
    const mobileTriggerView = await render(
      <AdaptiveContextMenu responsive={{ base: "drawer" }}>
        <AdaptiveContextMenuTrigger>
          <div>
            Card
            <AdaptiveContextMenuMobileTrigger
              visibility="always"
              render={<Button variant="outline" size="sm" />}
            >
              More Options
            </AdaptiveContextMenuMobileTrigger>
          </div>
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent>
          <AdaptiveContextMenuItem>Share</AdaptiveContextMenuItem>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>,
    )
    try {
      await page.getByRole("button", { name: "More Options" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Share" }))
        .toBeVisible()
      expect(errorSpy).not.toHaveBeenCalled()
    } finally {
      await mobileTriggerView.unmount()
    }
  })

  it("preserves two-level Menubar Sheet drill-down and live Breakpoint Surface swap under React 19 StrictMode", async () => {
    await page.viewport(700, 844)

    // 1. Two-level AdaptiveMenubar Sheet drill-down (Root -> Menu -> Sub) under StrictMode
    const menubarView = await render(
      <StrictMode>
        <AdaptiveMenubar
          responsive={{ base: "sheet" }}
          defaultOpen
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveMenubarMenu id="file-menu" title="File">
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarItem>New Tab</AdaptiveMenubarItem>
              <AdaptiveMenubarSub id="export-sub" title="Export">
                <AdaptiveMenubarSubTrigger>Export</AdaptiveMenubarSubTrigger>
                <AdaptiveMenubarSubContent>
                  <AdaptiveMenubarItem closeOnClick={false}>
                    PDF Document
                  </AdaptiveMenubarItem>
                </AdaptiveMenubarSubContent>
              </AdaptiveMenubarSub>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>
        </AdaptiveMenubar>
      </StrictMode>,
    )
    try {
      await expect
        .element(page.getByRole("menuitem", { name: "File" }))
        .toBeVisible()

      // Level 1: Root -> File
      await page.getByRole("menuitem", { name: "File" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Export" }))
        .toBeVisible()
      expect(
        document.querySelector<HTMLElement>('[data-slot="drilldown"]')?.dataset
          .depth,
      ).toBe("1")

      // Level 2: File -> Export
      await page.getByRole("menuitem", { name: "Export" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "PDF Document" }))
        .toBeVisible()
      expect(
        document.querySelector<HTMLElement>('[data-slot="drilldown"]')?.dataset
          .depth,
      ).toBe("2")

      // Escape #1 pops Export -> File (depth 1) and returns focus to Export
      await userEvent.keyboard("{Escape}")
      await expect
        .element(page.getByRole("menuitem", { name: "Export" }))
        .toBeVisible()
      expect(
        document.querySelector<HTMLElement>('[data-slot="drilldown"]')?.dataset
          .depth,
      ).toBe("1")
      await expect
        .poll(() => document.activeElement?.textContent?.trim())
        .toBe("Export")

      // Escape #2 pops File -> Root (depth 0) and returns focus to File
      await userEvent.keyboard("{Escape}")
      await expect
        .element(page.getByRole("menuitem", { name: "File" }))
        .toBeVisible()
      expect(
        document.querySelector<HTMLElement>('[data-slot="drilldown"]')?.dataset
          .depth,
      ).toBe("0")
      await expect
        .poll(() => document.activeElement?.textContent?.trim())
        .toBe("File")

      // Escape #3 dismisses the Menubar Sheet cleanly
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => page.getByRole("menuitem", { name: "File" }).query())
        .toBeNull()
    } finally {
      await menubarView.unmount()
    }

    // 2. Live Breakpoint Surface swap (Sheet -> Drawer -> Sheet) with open submenu under StrictMode
    await page.viewport(700, 844)
    const swapView = await render(
      <StrictMode>
        <AdaptiveDropdownMenu
          responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
          defaultOpen
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Menu
          </AdaptiveDropdownMenuTrigger>
          <AdaptiveDropdownMenuContent>
            <AdaptiveDropdownMenuItem>Rename</AdaptiveDropdownMenuItem>
            <AdaptiveDropdownMenuSub id="swap-share" title="Share">
              <AdaptiveDropdownMenuSubTrigger>
                Share
              </AdaptiveDropdownMenuSubTrigger>
              <AdaptiveDropdownMenuSubContent>
                <AdaptiveDropdownMenuItem closeOnClick={false}>
                  Email Link
                </AdaptiveDropdownMenuItem>
              </AdaptiveDropdownMenuSubContent>
            </AdaptiveDropdownMenuSub>
          </AdaptiveDropdownMenuContent>
        </AdaptiveDropdownMenu>
      </StrictMode>,
    )
    try {
      // Starts on Sheet (700px >= sm 640px): drill down into Share
      await expect
        .element(page.getByRole("menuitem", { name: "Share" }))
        .toBeVisible()
      await page.getByRole("menuitem", { name: "Share" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Email Link" }))
        .toBeVisible()

      // Swap to Drawer (390px < sm 640px): root stays open, submenu resets cleanly
      await page.viewport(390, 844)
      await nextFrames(3)
      await expect
        .element(page.getByRole("menuitem", { name: "Rename" }))
        .toBeVisible()
      expect(
        document.querySelector('[data-slot="drawer-content"]'),
      ).not.toBeNull()

      // Open nested Drawer submenu after swap
      await page.getByRole("menuitem", { name: "Share" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Email Link" }))
        .toBeVisible()

      // Swap back to Sheet (700px): passive host re-activates cleanly on demand
      await page.viewport(700, 844)
      await nextFrames(3)
      await expect
        .element(page.getByRole("menuitem", { name: "Rename" }))
        .toBeVisible()
      await page.getByRole("menuitem", { name: "Share" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Email Link" }))
        .toBeVisible()
      expect(
        document.querySelector<HTMLElement>('[data-slot="drilldown"]')?.dataset
          .depth,
      ).toBe("1")
    } finally {
      await swapView.unmount()
    }
  })
})
