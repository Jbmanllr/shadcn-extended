import { StrictMode, useState } from "react"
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
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import {
  MenuItem,
  MenuList,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  useMenuListSession,
} from "@/components/ui/shadcn-extended/menu-list"
import {
  Menubar,
  MenubarContent,
  MenubarMenu,
  MenubarTrigger,
} from "@/components/ui/menubar"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { runAxe } from "../../../setup/axe"

afterEach(async () => {
  await page.viewport(1280, 900)
})

describe("useAdaptiveOverlay.getNativeRootProps persistent stock triggers", () => {
  it("keeps a focused submenu open when the File trigger's blur arrives late", async () => {
    await page.viewport(1120, 844)
    const exportDocument = vi.fn()
    const onOpenChange = vi.fn()

    function FileMenu() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "menubar",
        onOpenChange,
      })
      const menu = useMenuListSession(
        overlay,
        <MenuSub id="export" label="Export">
          <MenuSubTrigger>Export</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem onClick={exportDocument}>Export PDF</MenuItem>
          </MenuSubContent>
        </MenuSub>,
      )
      return (
        <Menubar>
          <MenubarMenu {...overlay.getNativeRootProps("file")}>
            <MenubarTrigger>File</MenubarTrigger>
            <MenubarContent {...menu.nativeContent}>
              {menu.nativeItems}
            </MenubarContent>
          </MenubarMenu>
        </Menubar>
      )
    }

    await render(<FileMenu />)
    const file = page.getByRole("menuitem", { name: "File" })
    const submenu = page.getByRole("menuitem", { name: "Export", exact: true })
    const command = page.getByRole("menuitem", { name: "Export PDF" })
    file.element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(submenu).toHaveFocus()
    await userEvent.keyboard("{ArrowRight}")
    await expect.element(command).toHaveFocus()

    onOpenChange.mockClear()
    // Replay the File → Export blur once focus is in the portaled submenu.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    try {
      file.element().dispatchEvent(
        new FocusEvent("focusout", {
          bubbles: true,
          relatedTarget: submenu.element(),
        }),
      )
      await vi.advanceTimersByTimeAsync(0)
    } finally {
      vi.useRealTimers()
    }

    expect(onOpenChange).not.toHaveBeenCalled()
    await userEvent.keyboard("{Enter}")
    expect(exportDocument).toHaveBeenCalledTimes(1)
    await expect.element(command).not.toBeInTheDocument()
    await expect.element(file).toHaveFocus()
  })

  it("keeps stock Menubar visible on mobile, opens per-slot Drawer on base, swaps live to MenubarContent on md, and restores focus", async () => {
    await page.viewport(390, 844)
    const onAction = vi.fn()

    let rejectEdit = false
    const veto = vi.fn()

    function PersistentMenubarHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "menubar",
        responsive: { base: "drawer", md: "menubar" },
      })

      const fileItems = (
        <>
          <MenuItem onClick={() => onAction("Rename")}>Rename</MenuItem>
          <MenuItem onClick={() => onAction("Duplicate")}>Duplicate</MenuItem>
        </>
      )
      const editItems = (
        <>
          <MenuItem onClick={() => onAction("Undo")}>Undo</MenuItem>
          <MenuItem onClick={() => onAction("Redo")}>Redo</MenuItem>
        </>
      )

      const activeSlot = overlay.activeTriggerId === "edit" ? "edit" : "file"

      return (
        <main
          className="p-6"
          data-open={String(overlay.open)}
          data-surface={overlay.surface}
          data-slot-id={overlay.activeTriggerId ?? ""}
        >
          <Menubar>
            <MenubarMenu {...overlay.getNativeRootProps("file")}>
              <MenubarTrigger>File</MenubarTrigger>
              <Adaptive
                overlay={overlay}
                base={null}
                md={
                  <MenubarContent {...overlay.content}>
                    {fileItems}
                  </MenubarContent>
                }
              />
            </MenubarMenu>
            <MenubarMenu
              {...overlay.getNativeRootProps({
                slotId: "edit",
                onOpenChange(next, details) {
                  if (next && rejectEdit) {
                    veto()
                    details.cancel()
                  }
                },
              })}
            >
              <MenubarTrigger>Edit</MenubarTrigger>
              <Adaptive
                overlay={overlay}
                base={null}
                md={
                  <MenubarContent {...overlay.content}>
                    {editItems}
                  </MenubarContent>
                }
              />
            </MenubarMenu>
          </Menubar>

          <Adaptive
            overlay={overlay}
            base={
              <Drawer
                {...overlay.root}
                swipeDirection={overlay.drawerSwipeDirection}
              >
                <DrawerContent {...overlay.content}>
                  <DrawerHeader>
                    <DrawerTitle>
                      {activeSlot === "edit" ? "Edit" : "File"}
                    </DrawerTitle>
                    <DrawerDescription>Menubar mobile drawer</DrawerDescription>
                  </DrawerHeader>
                  <div className="p-3 pt-2">
                    <MenuList onClose={overlay.close}>
                      {activeSlot === "edit" ? editItems : fileItems}
                    </MenuList>
                  </div>
                </DrawerContent>
              </Drawer>
            }
            md={null}
          />
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <PersistentMenubarHarness />
      </StrictMode>,
    )

    // Stock Menubar is visible on mobile (base)
    const menubarEl = document.querySelector<HTMLElement>(
      '[data-slot="menubar"]',
    )
    expect(menubarEl).not.toBeNull()
    const fileTrigger = page.getByRole("menuitem", { name: "File" })
    const editTrigger = page.getByRole("menuitem", { name: "Edit" })
    await expect.element(fileTrigger).toBeVisible()
    await expect.element(editTrigger).toBeVisible()

    // Click Edit on mobile -> opens Drawer with Edit items (not MenubarContent)
    await editTrigger.click()
    await expect
      .element(page.getByRole("dialog", { name: "Edit" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("menuitem", { name: "Undo" }))
      .toBeVisible()
    expect(document.querySelector('[data-slot="menubar-content"]')).toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    // Escape closes Drawer and restores focus to stock Edit MenubarTrigger
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Edit" }))
      .not.toBeInTheDocument()
    await expect.poll(() => document.activeElement).toBe(editTrigger.element())

    // Open File on mobile, then resize live to md (1024px) -> Surface Swap Drawer -> MenubarContent
    await fileTrigger.click()
    await expect
      .element(page.getByRole("dialog", { name: "File" }))
      .toBeVisible()

    await page.viewport(1024, 768)
    await expect
      .element(page.getByRole("dialog", { name: "File" }))
      .not.toBeInTheDocument()
    await expect
      .element(page.getByRole("menuitem", { name: "Rename" }))
      .toBeVisible()
    expect(
      document.querySelector('[data-slot="menubar-content"]'),
    ).not.toBeNull()
    // Same stock Menubar DOM node stayed mounted across the swap
    expect(document.querySelector('[data-slot="menubar"]')).toBe(menubarEl)

    // Switch sibling menu to Edit on desktop via Menubar hover, then swap back live to mobile Drawer
    await editTrigger.hover()
    await expect
      .element(page.getByRole("menuitem", { name: "Undo" }))
      .toBeVisible()
    await expect
      .poll(() => document.querySelector("main")?.getAttribute("data-slot-id"))
      .toBe("edit")
    await page.viewport(390, 844)
    await expect
      .poll(() => document.querySelector("main")?.getAttribute("data-surface"))
      .toBe("drawer")
    expect(document.querySelector("main")?.getAttribute("data-open")).toBe(
      "true",
    )
    expect(document.querySelector("main")?.getAttribute("data-slot-id")).toBe(
      "edit",
    )
    await expect
      .element(page.getByRole("dialog", { name: "Edit" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("menuitem", { name: "Undo" }))
      .toBeVisible()

    // Activating item fires handler and closes Drawer
    await page.getByRole("menuitem", { name: "Undo" }).click()
    expect(onAction).toHaveBeenCalledWith("Undo")
    await expect
      .element(page.getByRole("dialog", { name: "Edit" }))
      .not.toBeInTheDocument()

    await view.unmount()
    for (const cancel of [false, true]) {
      await page.viewport(1150, 844)
      const desktop = await render(
        <StrictMode>
          <PersistentMenubarHarness />
        </StrictMode>,
      )
      fileTrigger.element().focus()
      await userEvent.keyboard("{Enter}")
      await expect
        .element(page.getByRole("menuitem", { name: "Rename" }))
        .toBeVisible()
      await expect
        .element(page.getByRole("menuitem", { name: "Rename" }))
        .toHaveFocus()
      if (cancel) {
        await new Promise(requestAnimationFrame)
        rejectEdit = true
        await userEvent.keyboard("{ArrowRight}")
        await expect.poll(() => veto.mock.calls.length).toBeGreaterThan(0)
      }
      await page.viewport(390, 844)
      const drawer = page.getByRole("dialog", { name: "File" })
      await expect.element(drawer).toBeVisible()
      await userEvent.keyboard("{Escape}")
      await expect.element(drawer).not.toBeInTheDocument()
      await expect.element(fileTrigger).toHaveFocus()
      await new Promise(requestAnimationFrame)
      expect(document.querySelector("main")).toHaveAttribute(
        "data-open",
        "false",
      )

      await userEvent.keyboard("{Enter}")
      await expect.element(drawer).toBeVisible()
      await userEvent.keyboard("{Escape}")
      await expect.element(drawer).not.toBeInTheDocument()
      await desktop.unmount()
    }
  })

  it("keeps stock ContextMenuTrigger mounted on mobile and redirects contextmenu to Drawer on base and ContextMenuContent on md", async () => {
    await page.viewport(390, 844)
    const onAction = vi.fn()

    function PersistentContextMenuHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "context-menu",
        responsive: { base: "drawer", md: "context-menu" },
      })

      const items = (
        <>
          <MenuItem onClick={() => onAction("Rename")}>Rename</MenuItem>
          <MenuItem variant="destructive" onClick={() => onAction("Delete")}>
            Delete
          </MenuItem>
        </>
      )

      return (
        <main
          className="p-6"
          data-open={String(overlay.open)}
          data-surface={overlay.surface}
          data-slot-id={overlay.activeTriggerId ?? ""}
        >
          <ContextMenu {...overlay.getNativeRootProps()}>
            <ContextMenuTrigger className="flex h-24 w-64 items-center justify-center rounded-lg border border-dashed">
              Document card
            </ContextMenuTrigger>
            <Adaptive
              overlay={overlay}
              base={null}
              md={
                <ContextMenuContent {...overlay.content}>
                  {items}
                </ContextMenuContent>
              }
            />
          </ContextMenu>

          <Adaptive
            overlay={overlay}
            base={
              <Drawer
                {...overlay.root}
                swipeDirection={overlay.drawerSwipeDirection}
              >
                <DrawerContent {...overlay.content}>
                  <DrawerHeader>
                    <DrawerTitle>Card actions</DrawerTitle>
                    <DrawerDescription>Context actions</DrawerDescription>
                  </DrawerHeader>
                  <div className="p-3 pt-2">
                    <MenuList onClose={overlay.close}>{items}</MenuList>
                  </div>
                </DrawerContent>
              </Drawer>
            }
            md={null}
          />
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <PersistentContextMenuHarness />
      </StrictMode>,
    )

    const card = page.getByText("Document card")
    await expect.element(card).toBeVisible()

    // On mobile (base), contextmenu on the stock ContextMenuTrigger opens Drawer (not ContextMenuContent)
    card.element().dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 100,
        clientY: 100,
      }),
    )
    await expect
      .element(page.getByRole("dialog", { name: "Card actions" }))
      .toBeVisible()
    expect(
      document.querySelector('[data-slot="context-menu-content"]'),
    ).toBeNull()
    await page.getByRole("menuitem", { name: "Rename" }).click()
    expect(onAction).toHaveBeenCalledWith("Rename")
    await expect
      .element(page.getByRole("dialog", { name: "Card actions" }))
      .not.toBeInTheDocument()

    // On desktop (md), contextmenu on the same stock ContextMenuTrigger opens native ContextMenuContent
    await page.viewport(1024, 768)
    card.element().dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 100,
        clientY: 100,
      }),
    )
    const deleteItem = page.getByRole("menuitem", { name: "Delete" })
    await expect.element(deleteItem).toBeVisible()
    expect(
      document.querySelector('[data-slot="context-menu-content"]'),
    ).not.toBeNull()
    await deleteItem.click()
    expect(onAction).toHaveBeenCalledWith("Delete")

    await view.unmount()
  })

  it("keeps stock SelectTrigger visible on mobile, opens Drawer on base, and swaps live to SelectContent on md", async () => {
    await page.viewport(390, 844)
    const OPTIONS = ["React Router", "Next.js", "Astro"] as const
    const ITEMS = Object.fromEntries(OPTIONS.map((o) => [o, o]))

    function PersistentSelectHarness() {
      const [value, setValue] = useState<string>("React Router")
      const overlay = useAdaptiveOverlay({
        nativeSurface: "select",
        responsive: { base: "drawer", md: "select" },
      })

      return (
        <main
          className="p-6"
          data-open={String(overlay.open)}
          data-surface={overlay.surface}
          data-slot-id={overlay.activeTriggerId ?? ""}
        >
          <Select
            items={ITEMS}
            value={value}
            onValueChange={(next) => {
              if (typeof next === "string") setValue(next)
            }}
            {...overlay.getNativeRootProps()}
          >
            <SelectTrigger aria-label="Framework" className="w-48">
              <SelectValue placeholder="Choose framework" />
            </SelectTrigger>
            <Adaptive
              overlay={overlay}
              base={null}
              md={
                <SelectContent {...overlay.content}>
                  <SelectGroup>
                    {OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              }
            />
          </Select>

          <Adaptive
            overlay={overlay}
            base={
              <Drawer
                {...overlay.root}
                swipeDirection={overlay.drawerSwipeDirection}
              >
                <DrawerContent {...overlay.content}>
                  <DrawerHeader>
                    <DrawerTitle>Choose framework</DrawerTitle>
                    <DrawerDescription>Pick target framework</DrawerDescription>
                  </DrawerHeader>
                  <div className="flex flex-col gap-1 p-4 pt-2">
                    {OPTIONS.map((opt) => (
                      <Button
                        key={opt}
                        type="button"
                        variant={value === opt ? "secondary" : "ghost"}
                        className="min-h-11 justify-start"
                        onClick={() => {
                          setValue(opt)
                          overlay.close()
                        }}
                      >
                        {opt}
                      </Button>
                    ))}
                  </div>
                </DrawerContent>
              </Drawer>
            }
            md={null}
          />
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <PersistentSelectHarness />
      </StrictMode>,
    )

    // Real stock SelectTrigger is visible on mobile showing "React Router"
    const trigger = page.getByRole("combobox", { name: "Framework" })
    await expect.element(trigger).toBeVisible()
    await expect
      .poll(() => trigger.element().textContent)
      .toContain("React Router")

    // Click stock SelectTrigger on mobile -> opens Drawer (not SelectContent)
    await trigger.click()
    await expect
      .element(page.getByRole("dialog", { name: "Choose framework" }))
      .toBeVisible()
    expect(document.querySelector('[data-slot="select-content"]')).toBeNull()

    // Select "Next.js" in Drawer -> updates SelectTrigger value, closes Drawer, restores focus
    await page.getByRole("button", { name: "Next.js" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Choose framework" }))
      .not.toBeInTheDocument()
    await expect.poll(() => trigger.element().textContent).toContain("Next.js")
    await expect.poll(() => document.activeElement).toBe(trigger.element())

    // Open on mobile with the keyboard and live-swap to desktop SelectContent
    await userEvent.keyboard("{Enter}")
    await expect
      .element(page.getByRole("dialog", { name: "Choose framework" }))
      .toBeVisible()
    await page.viewport(1024, 768)
    await expect
      .element(page.getByRole("dialog", { name: "Choose framework" }))
      .not.toBeInTheDocument()
    const astroOption = page.getByRole("option", { name: "Astro" })
    await expect.element(astroOption).toBeVisible()
    expect(
      document.querySelector('[data-slot="select-content"]'),
    ).not.toBeNull()
    await astroOption.click()
    await expect.poll(() => trigger.element().textContent).toContain("Astro")

    await view.unmount()
  })
})
