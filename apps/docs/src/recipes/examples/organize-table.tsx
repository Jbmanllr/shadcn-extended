// #fold
"use client"
import { useState } from "react"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import {
  Menubar,
  MenubarTrigger,
  MenubarContent,
  MenubarMenu,
} from "@/components/ui/menubar"
import {
  MenuList,
  MenuItem,
  MenuCheckboxItem,
  MenuSub,
  MenuSubTrigger,
  MenuSubContent,
  MenuShortcut,
  useMenuListSession,
} from "@/components/ui/shadcn-extended/menu-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
// #endfold

export function OrganizeTable({ label = "Table" }: { label?: string }) {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "menubar",
    responsive: { base: "drawer", md: "menubar" },
  })
  const [locked, setLocked] = useState(true)
  const [density, setDensity] = useState("Normal")
  const [refused, setRefused] = useState(false)
  const [grid, setGrid] = useState(false)
  const showGrid = (
    <MenuCheckboxItem
      data-adaptive-focus="grid"
      checked={grid}
      onCheckedChange={setGrid}
    >
      Show grid
    </MenuCheckboxItem>
  )
  const view = overlay.activeTriggerId === "view"
  const table = (
    <>
      <MenuCheckboxItem
        data-adaptive-focus="lock"
        checked={locked}
        closeOnClick={false}
        onCheckedChange={setLocked}
      >
        Lock layout<MenuShortcut>Alt+L</MenuShortcut>
      </MenuCheckboxItem>
      <MenuSub id="density" label="Density">
        <MenuSubTrigger>Density</MenuSubTrigger>
        <MenuSubContent>
          <MenuItem
            data-adaptive-focus="first"
            onClick={() => setDensity("Compact")}
          >
            Compact
          </MenuItem>
          <MenuItem
            data-adaptive-focus="second"
            onClick={() => setDensity("Spacious")}
          >
            Spacious
          </MenuItem>
        </MenuSubContent>
      </MenuSub>
      <MenuItem disabled>Export</MenuItem>
      <MenuItem
        data-adaptive-focus="reset"
        onClick={(event) => {
          if (locked) {
            event.preventDefault()
            setRefused(true)
          } else setDensity("Normal")
        }}
      >
        <span aria-live="polite">
          {locked && refused ? "Unlock to reset" : "Reset"}
        </span>
      </MenuItem>
    </>
  )
  const menu = useMenuListSession(overlay, view ? showGrid : table)
  return (
    <section
      className="flex flex-wrap items-center gap-4"
      aria-label={label}
      data-surface={overlay.surface}
      onKeyDown={(event) => {
        if (event.defaultPrevented) return
        if (event.altKey && event.code === "KeyL" && !event.repeat) {
          event.preventDefault()
          setLocked((current) => !current)
        }
      }}
    >
      <Menubar className="h-auto">
        <MenubarMenu {...overlay.getNativeRootProps("table")}>
          <MenubarTrigger className="min-h-11">{label}</MenubarTrigger>
          <Adaptive
            overlay={overlay}
            base={null}
            md={
              <MenubarContent {...menu.nativeContent} className="w-56">
                {menu.nativeItems}
              </MenubarContent>
            }
          />
        </MenubarMenu>
        <MenubarMenu {...overlay.getNativeRootProps("view")}>
          <MenubarTrigger className="min-h-11">View</MenubarTrigger>
          <Adaptive
            overlay={overlay}
            base={null}
            md={
              <MenubarContent {...overlay.content}>{showGrid}</MenubarContent>
            }
          />
        </MenubarMenu>
      </Menubar>
      <Adaptive
        overlay={overlay}
        base={
          <Drawer
            {...menu.root}
            swipeDirection={overlay.drawerSwipeDirection}
            showSwipeHandle
          >
            <DrawerContent {...menu.content}>
              <DrawerHeader>
                <DrawerTitle>{view ? "View" : label}</DrawerTitle>
              </DrawerHeader>
              <div
                data-adaptive-scroll="commands"
                className="min-h-0 overflow-auto p-3"
              >
                <MenuList {...menu.list} />
              </div>
            </DrawerContent>
          </Drawer>
        }
        md={null}
      />
      <output className="text-sm">
        {density}
        {locked ? " · Locked" : ""}
        {grid ? " · Grid" : ""}
      </output>
    </section>
  )
}
