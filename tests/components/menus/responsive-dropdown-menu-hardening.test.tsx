import { StrictMode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveActionBar,
  ResponsiveActionBarContent,
  ResponsiveActionBarOverflow,
  ResponsiveActionBarOverflowContent,
  ResponsiveActionBarOverflowItem,
  ResponsiveActionBarOverflowTrigger,
} from "@/components/ui/responsive-action-bar"
import {
  ResponsiveContextMenu,
  ResponsiveContextMenuContent,
  ResponsiveContextMenuItem,
  ResponsiveContextMenuMobileTrigger,
  ResponsiveContextMenuTrigger,
} from "@/components/ui/responsive-context-menu"
import {
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuHeader,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuPortal,
  ResponsiveDropdownMenuSub,
  ResponsiveDropdownMenuSubContent,
  ResponsiveDropdownMenuSubTrigger,
  ResponsiveDropdownMenuTitle,
  ResponsiveDropdownMenuTrigger,
} from "@/components/ui/responsive-dropdown-menu"
import {
  ResponsiveMenubar,
  ResponsiveMenubarContent,
  ResponsiveMenubarItem,
  ResponsiveMenubarMenu,
  ResponsiveMenubarSub,
  ResponsiveMenubarSubContent,
  ResponsiveMenubarSubTrigger,
  ResponsiveMenubarTrigger,
} from "@/components/ui/responsive-menubar"
import type { ResponsiveOverlayPrimitiveActions } from "@/components/ui/responsive-overlay"
import { runAxe } from "../../setup/axe"
import { nextFrames, resetEmulation } from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  document.documentElement.dir = "ltr"
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("ResponsiveDropdownMenu & sibling menu hardening (browser)", () => {
  it("harmonizes showCloseButton map and closeIcon on ResponsiveDropdownMenu while keeping Drawer default false across sibling menus", async () => {
    await page.viewport(390, 844)

    // 1. ResponsiveDropdownMenu with showCloseButton map { drawer: true, sheet: false } + closeIcon
    const responsive = { base: "drawer", sm: "sheet" } as const
    const dropdownView = await render(
      <ResponsiveDropdownMenu responsive={responsive} defaultOpen>
        <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Actions
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenuContent
          showCloseButton={{ drawer: true, sheet: false }}
          closeIcon={<span data-testid="menu-custom-x">X</span>}
        >
          <ResponsiveDropdownMenuHeader>
            <ResponsiveDropdownMenuTitle>
              Document Actions
            </ResponsiveDropdownMenuTitle>
          </ResponsiveDropdownMenuHeader>
          <ResponsiveDropdownMenuItem>Rename</ResponsiveDropdownMenuItem>
        </ResponsiveDropdownMenuContent>
      </ResponsiveDropdownMenu>,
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
      <ResponsiveContextMenu responsive={{ base: "drawer" }} open>
        <ResponsiveContextMenuTrigger>
          <div>Target</div>
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuContent>
          <ResponsiveContextMenuItem>Inspect</ResponsiveContextMenuItem>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>,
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
      <ResponsiveMenubar responsive={{ base: "drawer" }} defaultOpen>
        <ResponsiveMenubarMenu>
          <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
          <ResponsiveMenubarContent>
            <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
          </ResponsiveMenubarContent>
        </ResponsiveMenubarMenu>
      </ResponsiveMenubar>,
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
      <ResponsiveActionBar open responsive={{ base: "drawer" }}>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarOverflow defaultOpen>
            <ResponsiveActionBarOverflowTrigger />
            <ResponsiveActionBarOverflowContent>
              <ResponsiveActionBarOverflowItem>
                Export
              </ResponsiveActionBarOverflowItem>
            </ResponsiveActionBarOverflowContent>
          </ResponsiveActionBarOverflow>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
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
      <ResponsiveDropdownMenu responsive={{ base: "dropdown" }} defaultOpen>
        <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Open Menu
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenuPortal>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Alpha</ResponsiveDropdownMenuItem>
            <ResponsiveDropdownMenuSub defaultOpen>
              <ResponsiveDropdownMenuSubTrigger>
                More Options
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuItem>
                  Nested Action
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenuPortal>
      </ResponsiveDropdownMenu>,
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
        <ResponsiveDropdownMenu responsive={responsive}>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Menu Trigger
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Root Row</ResponsiveDropdownMenuItem>
            <ResponsiveDropdownMenuSub>
              <ResponsiveDropdownMenuSubTrigger>
                Submenu
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuItem>
                  Child Row
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>,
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
        <ResponsiveDropdownMenu responsive={responsive} closeParentOnEsc>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Stack Trigger
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Root Row</ResponsiveDropdownMenuItem>
            <ResponsiveDropdownMenuSub>
              <ResponsiveDropdownMenuSubTrigger>
                Submenu
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuItem>
                  Child Row
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>,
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
        current: ResponsiveOverlayPrimitiveActions | null
      } = { current: null }

      function SubForwardFixture() {
        return (
          <ResponsiveDropdownMenu responsive={{ base: surface }} defaultOpen>
            <ResponsiveDropdownMenuTrigger
              render={<Button variant="outline" />}
            >
              Open
            </ResponsiveDropdownMenuTrigger>
            <ResponsiveDropdownMenuContent>
              <ResponsiveDropdownMenuItem
                closeOnClick={false}
                render={<Button variant="ghost" />}
              >
                Button Menu Item
              </ResponsiveDropdownMenuItem>
              <ResponsiveDropdownMenuSub
                actionsRef={subActionsRef}
                onOpenChangeComplete={(open) => completed.push(open)}
              >
                <ResponsiveDropdownMenuSubTrigger
                  render={<Button variant="ghost" />}
                >
                  Button Sub
                </ResponsiveDropdownMenuSubTrigger>
                <ResponsiveDropdownMenuSubContent>
                  <ResponsiveDropdownMenuItem closeOnClick={false}>
                    Sub Leaf
                  </ResponsiveDropdownMenuItem>
                </ResponsiveDropdownMenuSubContent>
              </ResponsiveDropdownMenuSub>
            </ResponsiveDropdownMenuContent>
          </ResponsiveDropdownMenu>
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

    // Stock Button render on ResponsiveContextMenuMobileTrigger produces zero console.error
    await page.viewport(390, 844)
    const mobileTriggerView = await render(
      <ResponsiveContextMenu responsive={{ base: "drawer" }}>
        <ResponsiveContextMenuTrigger>
          <div>
            Card
            <ResponsiveContextMenuMobileTrigger
              visibility="always"
              render={<Button variant="outline" size="sm" />}
            >
              More Options
            </ResponsiveContextMenuMobileTrigger>
          </div>
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuContent>
          <ResponsiveContextMenuItem>Share</ResponsiveContextMenuItem>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>,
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

    // 1. Two-level ResponsiveMenubar Sheet drill-down (Root -> Menu -> Sub) under StrictMode
    const menubarView = await render(
      <StrictMode>
        <ResponsiveMenubar responsive={{ base: "sheet" }} defaultOpen>
          <ResponsiveMenubarMenu id="file-menu" title="File">
            <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
            <ResponsiveMenubarContent>
              <ResponsiveMenubarItem>New Tab</ResponsiveMenubarItem>
              <ResponsiveMenubarSub id="export-sub" title="Export">
                <ResponsiveMenubarSubTrigger>
                  Export
                </ResponsiveMenubarSubTrigger>
                <ResponsiveMenubarSubContent>
                  <ResponsiveMenubarItem closeOnClick={false}>
                    PDF Document
                  </ResponsiveMenubarItem>
                </ResponsiveMenubarSubContent>
              </ResponsiveMenubarSub>
            </ResponsiveMenubarContent>
          </ResponsiveMenubarMenu>
        </ResponsiveMenubar>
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
        <ResponsiveDropdownMenu
          responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
          defaultOpen
        >
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Menu
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Rename</ResponsiveDropdownMenuItem>
            <ResponsiveDropdownMenuSub id="swap-share" title="Share">
              <ResponsiveDropdownMenuSubTrigger>
                Share
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuItem closeOnClick={false}>
                  Email Link
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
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
