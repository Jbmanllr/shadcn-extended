import { StrictMode, useState, type ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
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
  Menubar,
  MenubarContent,
  MenubarMenu,
  MenubarTrigger,
} from "@/components/ui/menubar"
import {
  MenuCheckboxItem,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuList,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
} from "@/components/ui/shadcn-extended/menu-list"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"
import { runAxe } from "../../setup/axe"

interface SharedMenuState {
  readonly pinned: boolean
  readonly setPinned: (next: boolean) => void
  readonly density: string
  readonly setDensity: (next: string) => void
  readonly onAction: (name: string) => void
}

function buildSharedItems({
  pinned,
  setPinned,
  density,
  setDensity,
  onAction,
}: SharedMenuState): ReactNode {
  return (
    <>
      <MenuGroup>
        <MenuLabel>Document</MenuLabel>
        <MenuItem onClick={() => onAction("Rename")}>
          Rename
          <MenuShortcut>⌘R</MenuShortcut>
        </MenuItem>
        <MenuItem disabled onClick={() => onAction("Disabled")}>
          Archived action
        </MenuItem>
        <MenuItem closeOnClick={false} onClick={() => onAction("KeepOpen")}>
          Keep open action
        </MenuItem>
        <MenuSub id="share" label="Share">
          <MenuSubTrigger>Share</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem onClick={() => onAction("Copy link")}>Copy link</MenuItem>
            <MenuSub id="export" label="Export">
              <MenuSubTrigger>Export</MenuSubTrigger>
              <MenuSubContent>
                <MenuItem onClick={() => onAction("Export PDF")}>
                  Export PDF
                </MenuItem>
              </MenuSubContent>
            </MenuSub>
          </MenuSubContent>
        </MenuSub>
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup>
        <MenuLabel>Preferences</MenuLabel>
        <MenuCheckboxItem
          checked={pinned}
          onCheckedChange={(next) => setPinned(next)}
        >
          Pinned
        </MenuCheckboxItem>
        <MenuRadioGroup
          value={density}
          onValueChange={(next) => {
            if (typeof next === "string") {
              setDensity(next)
            }
          }}
        >
          <MenuRadioItem value="compact">Compact</MenuRadioItem>
          <MenuRadioItem value="comfortable">Comfortable</MenuRadioItem>
        </MenuRadioGroup>
      </MenuGroup>
      <MenuSeparator />
      <MenuItem variant="destructive" onClick={() => onAction("Delete")}>
        Delete
      </MenuItem>
    </>
  )
}

afterEach(async () => {
  document.documentElement.dir = "ltr"
  await page.viewport(1280, 900)
})

describe("MenuList browser contracts", () => {
  it("renders the shared items inside stock DropdownMenu on desktop", async () => {
    await page.viewport(1280, 900)
    const onAction = vi.fn()

    function Harness() {
      const [pinned, setPinned] = useState(false)
      const [density, setDensity] = useState("comfortable")
      const items = buildSharedItems({
        pinned,
        setPinned,
        density,
        setDensity,
        onAction,
      })

      return (
        <main className="p-6">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" />}>
              Open Dropdown
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">{items}</DropdownMenuContent>
          </DropdownMenu>
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <Harness />
      </StrictMode>,
    )

    await page.getByRole("button", { name: "Open Dropdown" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: /Rename/ }))
      .toBeVisible()

    // Checkbox toggle keeps DropdownMenu open
    const pinnedItem = page.getByRole("menuitemcheckbox", { name: "Pinned" })
    await expect.element(pinnedItem).toHaveAttribute("aria-checked", "false")
    await pinnedItem.click()
    await expect.element(pinnedItem).toHaveAttribute("aria-checked", "true")

    // Radio selection updates checked item
    const compactItem = page.getByRole("menuitemradio", { name: "Compact" })
    await expect.element(compactItem).toHaveAttribute("aria-checked", "false")
    await compactItem.click()
    await expect.element(compactItem).toHaveAttribute("aria-checked", "true")

    // Submenu opens and activates item
    await page.getByRole("menuitem", { name: "Share" }).hover()
    const copyLink = page.getByRole("menuitem", { name: "Copy link" })
    await expect.element(copyLink).toBeVisible()
    await copyLink.click()
    expect(onAction).toHaveBeenCalledWith("Copy link")

    // Reopen and click primary item
    await page.getByRole("button", { name: "Open Dropdown" }).click()
    await page.getByRole("menuitem", { name: /Rename/ }).click()
    expect(onAction).toHaveBeenCalledWith("Rename")

    await view.unmount()
  })

  it("renders the exact same shared items inside stock ContextMenu and Menubar on desktop", async () => {
    await page.viewport(1280, 900)
    const onAction = vi.fn()

    function Harness() {
      const [pinned, setPinned] = useState(true)
      const [density, setDensity] = useState("compact")
      const items = buildSharedItems({
        pinned,
        setPinned,
        density,
        setDensity,
        onAction,
      })

      return (
        <main className="flex flex-col gap-6 p-6">
          <ContextMenu>
            <ContextMenuTrigger className="flex h-24 w-64 items-center justify-center rounded-md border border-dashed">
              Right-click zone
            </ContextMenuTrigger>
            <ContextMenuContent>{items}</ContextMenuContent>
          </ContextMenu>

          <Menubar>
            <MenubarMenu>
              <MenubarTrigger>File</MenubarTrigger>
              <MenubarContent>{items}</MenubarContent>
            </MenubarMenu>
          </Menubar>
        </main>
      )
    }

    const view = await render(<Harness />)

    // ContextMenu right-click
    const zone = page.getByText("Right-click zone")
    await zone.element().dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 80,
        clientY: 80,
      }),
    )
    const renameItem = page.getByRole("menuitem", { name: /Rename/ })
    await expect.element(renameItem).toBeVisible()
    await renameItem.click()
    expect(onAction).toHaveBeenCalledWith("Rename")

    // Menubar click
    await page.getByRole("menuitem", { name: "File" }).click()
    const deleteItem = page.getByRole("menuitem", { name: "Delete" })
    await expect.element(deleteItem).toBeVisible()
    await deleteItem.click()
    expect(onAction).toHaveBeenCalledWith("Delete")

    await view.unmount()
  })

  it("supports recursive drilldown, Escape popping, roving keyboard, checkbox/radio, and onClose inside Drawer, Sheet, and Dialog", async () => {
    await page.viewport(1024, 800)
    const onAction = vi.fn()

    function MultiHostHarness() {
      const [drawerOpen, setDrawerOpen] = useState(false)
      const [sheetOpen, setSheetOpen] = useState(false)
      const [dialogOpen, setDialogOpen] = useState(false)
      const [pinned, setPinned] = useState(false)
      const [density, setDensity] = useState("comfortable")

      const drawerDrilldown = useDrilldown<string>({ defaultView: "root" })
      const sheetDrilldown = useDrilldown<string>({ defaultView: "root" })
      const dialogDrilldown = useDrilldown<string>({ defaultView: "root" })

      const items = buildSharedItems({
        pinned,
        setPinned,
        density,
        setDensity,
        onAction,
      })

      return (
        <main className="flex gap-3 p-6">
          <Drawer
            {...drawerDrilldown.bindOverlay({
              open: drawerOpen,
              onOpenChange: setDrawerOpen,
            })}
            swipeDirection="down"
          >
            <DrawerTrigger render={<Button variant="outline" />}>
              Open Drawer Menu
            </DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Drawer Menu</DrawerTitle>
                <DrawerDescription>Drawer drilldown menu</DrawerDescription>
              </DrawerHeader>
              <div className="p-3">
                <MenuList
                  subMode="drilldown"
                  drilldown={drawerDrilldown}
                  onClose={() => setDrawerOpen(false)}
                >
                  {items}
                </MenuList>
              </div>
            </DrawerContent>
          </Drawer>

          <Sheet
            {...sheetDrilldown.bindOverlay({
              open: sheetOpen,
              onOpenChange: setSheetOpen,
            })}
          >
            <SheetTrigger render={<Button variant="outline" />}>
              Open Sheet Menu
            </SheetTrigger>
            <SheetContent side="right">
              <SheetHeader>
                <SheetTitle>Sheet Menu</SheetTitle>
                <SheetDescription>Sheet drilldown menu</SheetDescription>
              </SheetHeader>
              <div className="p-3">
                <MenuList
                  subMode="drilldown"
                  drilldown={sheetDrilldown}
                  onClose={() => setSheetOpen(false)}
                >
                  {items}
                </MenuList>
              </div>
            </SheetContent>
          </Sheet>

          <Dialog
            {...dialogDrilldown.bindOverlay({
              open: dialogOpen,
              onOpenChange: setDialogOpen,
            })}
          >
            <DialogTrigger render={<Button variant="outline" />}>
              Open Dialog Menu
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Dialog Menu</DialogTitle>
                <DialogDescription>Dialog drilldown menu</DialogDescription>
              </DialogHeader>
              <MenuList
                subMode="drilldown"
                drilldown={dialogDrilldown}
                onClose={() => setDialogOpen(false)}
              >
                {items}
              </MenuList>
            </DialogContent>
          </Dialog>
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <MultiHostHarness />
      </StrictMode>,
    )

    // 1. Drawer host: 2-level drilldown + Escape popping + checkbox/radio + roving keyboard + onClose
    await page.getByRole("button", { name: "Open Drawer Menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Menu" }))
      .toBeVisible()

    // Coarse-pointer safe row height >= 44px
    const renameRow = page.getByRole("menuitem", { name: /Rename/ })
    expect(
      renameRow.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)

    // Axe accessibility check at root
    expect((await runAxe(document.body)).violations).toEqual([])

    // Keyboard roving skips disabled item and activates KeepOpen via Enter
    renameRow.element().focus()
    await userEvent.keyboard("{ArrowDown}")
    const keepOpenRow = page.getByRole("menuitem", { name: "Keep open action" })
    await expect.poll(() => document.activeElement).toBe(keepOpenRow.element())
    await userEvent.keyboard("{Enter}")
    expect(onAction).toHaveBeenCalledWith("KeepOpen")
    // closeOnClick={false} keeps Drawer open
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Menu" }))
      .toBeVisible()

    // ArrowUp returns to Rename
    await userEvent.keyboard("{ArrowUp}")
    await expect.poll(() => document.activeElement).toBe(renameRow.element())

    // Checkbox & radio toggle without closing Drawer
    const pinnedRow = page.getByRole("menuitemcheckbox", { name: "Pinned" })
    await pinnedRow.click()
    await expect.element(pinnedRow).toHaveAttribute("aria-checked", "true")
    const compactRow = page.getByRole("menuitemradio", { name: "Compact" })
    await compactRow.click()
    await expect.element(compactRow).toHaveAttribute("aria-checked", "true")

    // Push depth 0 -> 1 ("Share") -> 2 ("Export")
    await page.getByRole("menuitem", { name: "Share" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Copy link" }))
      .toBeVisible()
    const shareHeader = document.querySelector<HTMLElement>(
      '[data-slot="drilldown-header"]',
    )
    expect(shareHeader).not.toBeNull()
    expect(getComputedStyle(shareHeader!).backgroundColor).toBe(
      "rgba(0, 0, 0, 0)",
    )
    const activePanel = document.querySelector<HTMLElement>(
      "[data-drilldown-panel]",
    )
    expect(activePanel).not.toBeNull()
    expect(activePanel?.getAnimations().length ?? 0).toBeGreaterThan(0)
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.getByRole("menuitem", { name: "Export" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Export PDF" }))
      .toBeVisible()

    // Escape pops depth 2 -> 1 without closing Drawer
    await userEvent.keyboard("{Escape}")
    const exportTrigger = page.getByRole("menuitem", { name: "Export" })
    await expect.element(exportTrigger).toBeVisible()
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Menu" }))
      .toBeVisible()
    await expect
      .poll(() => document.activeElement)
      .toBe(exportTrigger.element())

    // Escape pops depth 1 -> 0 without closing Drawer
    await userEvent.keyboard("{Escape}")
    const shareTrigger = page.getByRole("menuitem", { name: "Share" })
    await expect.element(shareTrigger).toBeVisible()
    await expect.poll(() => document.activeElement).toBe(shareTrigger.element())

    // Item click fires onClick AND onClose
    await renameRow.click()
    expect(onAction).toHaveBeenCalledWith("Rename")
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Menu" }))
      .not.toBeInTheDocument()

    // 2. Sheet host: drilldown + Escape popping + close
    await page.getByRole("button", { name: "Open Sheet Menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Sheet Menu" }))
      .toBeVisible()
    await page.getByRole("menuitem", { name: "Share" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Copy link" }))
      .toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Sheet Menu" }))
      .toBeVisible()
    await page.getByRole("menuitem", { name: "Delete" }).click()
    expect(onAction).toHaveBeenCalledWith("Delete")
    await expect
      .element(page.getByRole("dialog", { name: "Sheet Menu" }))
      .not.toBeInTheDocument()

    // 3. Dialog host: drilldown + Escape popping + close
    await page.getByRole("button", { name: "Open Dialog Menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Dialog Menu" }))
      .toBeVisible()
    await page.getByRole("menuitem", { name: "Share" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Copy link" }))
      .toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Dialog Menu" }))
      .toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Dialog Menu" }))
      .not.toBeInTheDocument()

    await view.unmount()
  })

  it("opens stacked Base UI nested Drawers in subMode='nested-drawer' and closes cleanly on item click", async () => {
    await page.viewport(390, 844)
    const onAction = vi.fn()

    function NestedDrawerHarness() {
      const [open, setOpen] = useState(false)
      const [pinned, setPinned] = useState(false)
      const [density, setDensity] = useState("comfortable")
      const items = buildSharedItems({
        pinned,
        setPinned,
        density,
        setDensity,
        onAction,
      })

      return (
        <main className="p-4">
          <Drawer open={open} onOpenChange={setOpen} swipeDirection="down">
            <DrawerTrigger render={<Button variant="outline" />}>
              Open Nested Drawer Menu
            </DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Root Actions</DrawerTitle>
                <DrawerDescription>Nested drawer stack</DrawerDescription>
              </DrawerHeader>
              <div className="p-3">
                <MenuList
                  subMode="nested-drawer"
                  onClose={() => setOpen(false)}
                >
                  {items}
                </MenuList>
              </div>
            </DrawerContent>
          </Drawer>
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <NestedDrawerHarness />
      </StrictMode>,
    )

    await page.getByRole("button", { name: "Open Nested Drawer Menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Root Actions" }))
      .toBeVisible()

    // Open level-1 nested drawer ("Share")
    await page.getByRole("menuitem", { name: "Share" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Share" }))
      .toBeVisible()
    // Parent drawer receives native Base UI nested-drawer stacking marker
    const popups = document.querySelectorAll('[data-slot="drawer-popup"]')
    expect(popups.length).toBeGreaterThanOrEqual(2)
    expect(popups[0]?.hasAttribute("data-nested-drawer-open")).toBe(true)

    expect((await runAxe(document.body)).violations).toEqual([])

    // Open level-2 nested drawer ("Export") and click "Export PDF" -> closes entire stack
    await page.getByRole("menuitem", { name: "Export" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Export" }))
      .toBeVisible()
    await page.getByRole("menuitem", { name: "Export PDF" }).click()
    expect(onAction).toHaveBeenCalledWith("Export PDF")

    await expect
      .element(page.getByRole("dialog", { name: "Export" }))
      .not.toBeInTheDocument()
    await expect
      .element(page.getByRole("dialog", { name: "Root Actions" }))
      .not.toBeInTheDocument()

    await view.unmount()
  })

  it("preserves open state across live Adaptive Drawer <-> DropdownMenu Surface Swap", async () => {
    await page.viewport(390, 844)
    const onAction = vi.fn()

    function AdaptiveMenuHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dropdown",
        responsive: { base: "drawer", md: "dropdown" },
      })
      const drilldown = useDrilldown<string>({ defaultView: "root" })
      const [pinned, setPinned] = useState(false)
      const [density, setDensity] = useState("comfortable")
      const items = buildSharedItems({
        pinned,
        setPinned,
        density,
        setDensity,
        onAction,
      })

      return (
        <main className="p-6">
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
                  Adaptive Menu
                </DrawerTrigger>
                <DrawerContent {...overlay.content}>
                  <DrawerHeader>
                    <DrawerTitle>Adaptive Drawer Menu</DrawerTitle>
                    <DrawerDescription>Touch surface</DrawerDescription>
                  </DrawerHeader>
                  <div className="p-3">
                    <MenuList
                      subMode="drilldown"
                      drilldown={drilldown}
                      onClose={overlay.close}
                    >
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
                  Adaptive Menu
                </DropdownMenuTrigger>
                <DropdownMenuContent {...overlay.content} align="start">
                  {items}
                </DropdownMenuContent>
              </DropdownMenu>
            }
          />
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <AdaptiveMenuHarness />
      </StrictMode>,
    )

    // Open on mobile as Drawer
    await page.getByRole("button", { name: "Adaptive Menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Drawer Menu" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("menuitem", { name: /Rename/ }))
      .toBeVisible()

    // Live resize to desktop -> swaps to stock DropdownMenu while staying open
    await page.viewport(1024, 768)
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Drawer Menu" }))
      .not.toBeInTheDocument()
    const desktopRename = page.getByRole("menuitem", { name: /Rename/ })
    await expect.element(desktopRename).toBeVisible()
    expect(
      document.querySelector('[data-slot="dropdown-menu-content"]'),
    ).not.toBeNull()

    // Click item on incoming DropdownMenu closes cleanly
    await desktopRename.click()
    expect(onAction).toHaveBeenCalledWith("Rename")
    await expect.element(desktopRename).not.toBeInTheDocument()

    await view.unmount()
  })
})
