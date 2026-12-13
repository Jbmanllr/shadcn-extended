import { StrictMode, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { ActionBarDemo } from "../../../registry/shadcn/examples/navigation/action-bar-demo"

import {
  ActionBar,
  ActionBarAction,
  ActionBarClear,
  ActionBarContent,
  ActionBarCount,
  ActionBarGroup,
  ActionBarInput,
  ActionBarLink,
  ActionBarSeparator,
  useActionBarActions,
  useActionBarOpen,
  type ActionBarChangeEventDetails,
} from "@/components/ui/shadcn-extended/action-bar"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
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
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuList,
} from "@/components/ui/shadcn-extended/menu-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { runAxe, runPortalAxe } from "../../setup/axe"

afterEach(async () => {
  await page.viewport(1280, 900)
})

describe("ActionBar browser contracts", () => {
  it("toggles open/closed on interactive selection, updates live region count, and passes axe", async () => {
    await page.viewport(1280, 900)

    function SelectionHarness() {
      const [count, setCount] = useState(0)
      return (
        <main className="p-4">
          <div className="flex gap-2">
            <Button type="button" onClick={() => setCount((n) => n + 1)}>
              Add item
            </Button>
            <Button type="button" onClick={() => setCount(0)}>
              Reset
            </Button>
          </div>
          <ActionBar
            open={count > 0}
            onOpenChange={(next) => {
              if (!next) setCount(0)
            }}
            announcements={{
              opened: "Bulk actions ready",
              closed: "Selection emptied",
              countChanged: (n) => `${n} items chosen`,
            }}
          >
            <ActionBarContent aria-label="Bulk selection actions">
              <ActionBarCount count={count}>{count} selected</ActionBarCount>
              <ActionBarSeparator />
              <ActionBarGroup>
                <ActionBarAction>Archive</ActionBarAction>
                <ActionBarLink href="#export">Export</ActionBarLink>
              </ActionBarGroup>
              <ActionBarClear />
            </ActionBarContent>
          </ActionBar>
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <SelectionHarness />
      </StrictMode>,
    )

    const contentEl = document.querySelector(
      '[data-slot="action-bar-content"]',
    ) as HTMLElement
    const liveRegion = document.querySelector(
      '[data-slot="action-bar-live-region"]',
    ) as HTMLElement

    expect(contentEl).not.toBeNull()
    expect(contentEl.hasAttribute("data-closed")).toBe(true)
    expect(contentEl.hasAttribute("data-open")).toBe(false)

    // Selecting first item opens the bar and announces opened message once
    await page.getByRole("button", { name: "Add item" }).click()
    await expect
      .element(page.getByRole("toolbar", { name: "Bulk selection actions" }))
      .toBeVisible()
    expect(contentEl.hasAttribute("data-open")).toBe(true)
    await expect.poll(() => liveRegion.textContent).toBe("Bulk actions ready")

    // Incrementing selection while open announces formatted countChanged message
    await page.getByRole("button", { name: "Add item" }).click()
    await expect.poll(() => liveRegion.textContent).toBe("2 items chosen")

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    // Clicking ActionBarClear closes the bar and announces closed message
    await page.getByRole("button", { name: "Clear selection" }).click()
    await expect.poll(() => contentEl.hasAttribute("data-closed")).toBe(true)
    await expect.poll(() => liveRegion.textContent).toBe("Selection emptied")

    await view.unmount()
  })

  it("supports Toolbar arrow-key roving focus, focusableWhenDisabled, and Escape dismissal with focus restoration", async () => {
    await page.viewport(1280, 900)
    const reasons: string[] = []

    function RovingHarness() {
      const [open, setOpen] = useState(false)
      const externalRef = useRef<HTMLButtonElement | null>(null)
      return (
        <main className="p-4">
          <div className="flex gap-2">
            <Button
              ref={externalRef}
              type="button"
              onClick={() => setOpen(true)}
            >
              Open bar
            </Button>
            <input aria-label="Page search" type="text" />
          </div>
          <ActionBar
            open={open}
            onOpenChange={(next, details) => {
              reasons.push(details.reason)
              setOpen(next)
            }}
          >
            <ActionBarContent aria-label="Roving actions">
              <ActionBarGroup>
                <ActionBarAction>Archive</ActionBarAction>
                <ActionBarAction disabled>Locked</ActionBarAction>
                <ActionBarLink href="#share">Share</ActionBarLink>
              </ActionBarGroup>
              <ActionBarInput aria-label="Quick tag" />
              <ActionBarClear />
            </ActionBarContent>
          </ActionBar>
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <RovingHarness />
      </StrictMode>,
    )

    const openBtn = page.getByRole("button", { name: "Open bar" })
    await openBtn.click()
    await expect
      .element(page.getByRole("toolbar", { name: "Roving actions" }))
      .toBeVisible()

    // Pressing Escape while focused in an external page input must NOT dismiss the bar
    const externalInput = page.getByRole("textbox", { name: "Page search" })
    await externalInput.click()
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("toolbar", { name: "Roving actions" }))
      .toBeVisible()
    expect(reasons).toEqual([])

    // Focus the external button, then move focus into the toolbar and rove with ArrowRight
    ;(openBtn.element() as HTMLButtonElement).focus()
    const archiveBtn = page.getByRole("button", { name: "Archive" })
    ;(archiveBtn.element() as HTMLButtonElement).focus()
    expect(document.activeElement).toBe(archiveBtn.element())

    // ArrowRight moves to disabled button because focusableWhenDisabled defaults to true
    await userEvent.keyboard("{ArrowRight}")
    const lockedBtn = page.getByRole("button", { name: "Locked" })
    await expect.poll(() => document.activeElement).toBe(lockedBtn.element())

    // ArrowRight moves to ActionBarLink
    await userEvent.keyboard("{ArrowRight}")
    const shareLink = page.getByRole("link", { name: "Share" })
    await expect.poll(() => document.activeElement).toBe(shareLink.element())

    // Pressing Escape inside the bar dismisses with escape-key and restores focus to Open bar
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="action-bar-content"]')
          ?.hasAttribute("data-closed"),
      )
      .toBe(true)
    expect(reasons).toEqual(["escape-key"])
    await expect.poll(() => document.activeElement).toBe(openBtn.element())

    await view.unmount()
  })

  it("supports uncontrolled open/dismiss, cancelable veto, clear-button event.preventDefault, and closeOnEscape={false}", async () => {
    await page.viewport(1280, 900)
    const onOpenChange = vi.fn(
      (_open: boolean, details: ActionBarChangeEventDetails) => {
        if (vetoNext) {
          vetoNext = false
          details.cancel()
        }
      },
    )
    let vetoNext = true

    function Controls() {
      const open = useActionBarOpen()
      const { setOpen, dismiss } = useActionBarActions()
      return (
        <div className="flex gap-2">
          <span data-status="state">{open ? "open" : "closed"}</span>
          <Button type="button" onClick={() => setOpen(true)}>
            Imperative open
          </Button>
          <Button type="button" onClick={() => dismiss()}>
            Imperative dismiss
          </Button>
        </div>
      )
    }

    const view = await render(
      <StrictMode>
        <ActionBar
          defaultOpen
          closeOnEscape={false}
          onOpenChange={onOpenChange}
        >
          <Controls />
          <ActionBarContent aria-label="Uncontrolled bar">
            <ActionBarClear
              onClick={(event) => {
                if (preventClear) {
                  preventClear = false
                  event.preventDefault()
                }
              }}
            >
              Clear all
            </ActionBarClear>
          </ActionBarContent>
        </ActionBar>
      </StrictMode>,
    )

    let preventClear = true

    // closeOnEscape={false} ignores Escape
    await userEvent.keyboard("{Escape}")
    expect(onOpenChange).not.toHaveBeenCalled()

    // event.preventDefault() on ActionBarClear prevents dismissal
    const clearBtn = page.getByRole("button", { name: "Clear all" })
    await clearBtn.click()
    expect(onOpenChange).not.toHaveBeenCalled()

    // Next clear click invokes onOpenChange, which vetoes via details.cancel()
    await clearBtn.click()
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false)
    expect(onOpenChange.mock.calls[0]?.[1].reason).toBe("clear-button")
    await expect
      .element(page.getByRole("toolbar", { name: "Uncontrolled bar" }))
      .toBeVisible()

    // Imperative dismiss succeeds once veto is cleared
    await page.getByRole("button", { name: "Imperative dismiss" }).click()
    expect(onOpenChange).toHaveBeenCalledTimes(2)
    expect(onOpenChange.mock.calls[1]?.[1].reason).toBe("imperative-action")
    await expect
      .poll(() => document.querySelector('[data-status="state"]')?.textContent)
      .toBe("closed")

    // Imperative setOpen(true) re-opens uncontrolled ActionBar
    await page.getByRole("button", { name: "Imperative open" }).click()
    await expect
      .element(page.getByRole("toolbar", { name: "Uncontrolled bar" }))
      .toBeVisible()

    await view.unmount()
  })

  it("composes an Adaptive DropdownMenu/Drawer + MenuList overflow inside ActionBarGroup without Escape leaking to ActionBar", async () => {
    await page.viewport(1280, 900)
    const onMenuAction = vi.fn()

    function ComposableOverflowHarness() {
      const [barOpen, setBarOpen] = useState(true)
      const overflow = useAdaptiveOverlay({
        nativeSurface: "dropdown",
        responsive: { base: "drawer", md: "dropdown" },
      })

      const menuItems = (
        <MenuGroup>
          <MenuLabel>Extra actions</MenuLabel>
          <MenuItem onClick={() => onMenuAction("duplicate")}>
            Duplicate
          </MenuItem>
          <MenuItem onClick={() => onMenuAction("export")}>Export CSV</MenuItem>
        </MenuGroup>
      )

      return (
        <main className="p-4">
          <ActionBar open={barOpen} onOpenChange={setBarOpen}>
            <ActionBarContent aria-label="Overflow toolbar">
              <ActionBarCount count={2}>2 selected</ActionBarCount>
              <ActionBarGroup>
                <ActionBarAction>Archive</ActionBarAction>
                <Adaptive
                  overlay={overflow}
                  base={
                    <Drawer
                      {...overflow.root}
                      swipeDirection={overflow.drawerSwipeDirection}
                    >
                      <ActionBarAction
                        render={<DrawerTrigger {...overflow.trigger} />}
                      >
                        More
                      </ActionBarAction>
                      <DrawerContent {...overflow.content}>
                        <DrawerHeader>
                          <DrawerTitle>Extra actions</DrawerTitle>
                          <DrawerDescription>Overflow menu</DrawerDescription>
                        </DrawerHeader>
                        <div className="p-3">
                          <MenuList onClose={overflow.close}>
                            {menuItems}
                          </MenuList>
                        </div>
                      </DrawerContent>
                    </Drawer>
                  }
                  md={
                    <DropdownMenu
                      {...overflow.root}
                      modal={overflow.modal === true}
                    >
                      <ActionBarAction
                        render={<DropdownMenuTrigger {...overflow.trigger} />}
                      >
                        More
                      </ActionBarAction>
                      <DropdownMenuContent {...overflow.content} side="top">
                        {menuItems}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  }
                />
              </ActionBarGroup>
              <ActionBarClear />
            </ActionBarContent>
          </ActionBar>
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <ComposableOverflowHarness />
      </StrictMode>,
    )

    // Open composable DropdownMenu inside ActionBarGroup on desktop
    await page.getByRole("button", { name: "More" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Duplicate" }))
      .toBeVisible()

    const axeResults = await runPortalAxe(document.body)
    expect(axeResults.violations).toEqual([])

    // Escape closes ONLY the DropdownMenu, leaving ActionBar open
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("menuitem", { name: "Duplicate" }))
      .not.toBeInTheDocument()
    await expect
      .element(page.getByRole("toolbar", { name: "Overflow toolbar" }))
      .toBeVisible()

    // Re-open and invoke menu item
    await page.getByRole("button", { name: "More" }).click()
    await page.getByRole("menuitem", { name: "Export CSV" }).click()
    expect(onMenuAction).toHaveBeenCalledWith("export")

    // On mobile viewport, overflow adapts to Drawer + MenuList
    await page.viewport(390, 844)
    await page.getByRole("button", { name: "More" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Extra actions" }))
      .toBeVisible()
    await page.getByRole("menuitem", { name: "Duplicate" }).click()
    expect(onMenuAction).toHaveBeenCalledWith("duplicate")
    await expect
      .element(page.getByRole("dialog", { name: "Extra actions" }))
      .not.toBeInTheDocument()

    await view.unmount()
  })

  it("renders ActionBarDemo across desktop ActionBar and mobile Drawer with zero axe violations", async () => {
    await page.viewport(1280, 900)
    const view = await render(
      <main className="p-4">
        <ActionBarDemo />
      </main>,
    )

    // Desktop: selecting an item opens floating ActionBar
    await page.getByText("Q4 Launch Plan").click()
    await expect
      .element(
        page.getByRole("toolbar", { name: "Document selection actions" }),
      )
      .toBeVisible()

    const barAxe = await runAxe(document.body)
    expect(barAxe.violations).toEqual([])

    // Open overflow menu inside ActionBarGroup
    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Duplicate" }))
      .toBeVisible()

    const desktopAxe = await runPortalAxe(document.body)
    expect(desktopAxe.violations).toEqual([])

    // Close overflow via Duplicate action
    await page.getByRole("menuitem", { name: "Duplicate" }).click()
    await expect.element(page.getByText(/Duplicated \(1\)/)).toBeVisible()

    // Mobile: Adaptive composes compact bottom Drawer
    await page.viewport(390, 844)
    await page.getByText("Design Tokens Spec").click()
    await expect
      .element(page.getByRole("dialog", { name: "1 selected" }))
      .toBeVisible()

    const mobileAxe = await runPortalAxe(document.body)
    expect(mobileAxe.violations).toEqual([])

    await page.getByRole("button", { name: "Archive" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "1 selected" }))
      .not.toBeInTheDocument()
    await expect.element(page.getByText(/Archived \(1\)/)).toBeVisible()

    await view.unmount()
  })
})
