"use client"

import { useState } from "react"

import { Adaptive } from "@/components/ui/adaptive"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
  type MenuListSubMode,
} from "@/components/ui/menu-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"

export function MenuListDemo() {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dropdown",
    responsive: { base: "drawer", md: "dropdown" },
  })
  const drilldown = useDrilldown<string>({ defaultView: "root" })
  const dialogDrilldown = useDrilldown<string>({ defaultView: "root" })

  const [subMode, setSubMode] = useState<MenuListSubMode>("drilldown")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [pinned, setPinned] = useState(true)
  const [density, setDensity] = useState("comfortable")
  const [lastAction, setLastAction] = useState("None")

  const rootProps =
    subMode === "drilldown" ? drilldown.bindOverlay(overlay.root) : overlay.root

  const items = (
    <>
      <MenuGroup>
        <MenuLabel>Document</MenuLabel>
        <MenuItem onClick={() => setLastAction("Rename")}>
          Rename
          <MenuShortcut>⌘R</MenuShortcut>
        </MenuItem>
        <MenuItem onClick={() => setLastAction("Duplicate")}>
          Duplicate
          <MenuShortcut>⌘D</MenuShortcut>
        </MenuItem>
        <MenuSub id="share" label="Share">
          <MenuSubTrigger>Share</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem onClick={() => setLastAction("Copy link")}>
              Copy link
            </MenuItem>
            <MenuSub id="export" label="Export">
              <MenuSubTrigger>Export</MenuSubTrigger>
              <MenuSubContent>
                <MenuItem onClick={() => setLastAction("Export PDF")}>
                  Export PDF
                </MenuItem>
                <MenuItem onClick={() => setLastAction("Export Markdown")}>
                  Export Markdown
                </MenuItem>
              </MenuSubContent>
            </MenuSub>
          </MenuSubContent>
        </MenuSub>
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup>
        <MenuLabel>View</MenuLabel>
        <MenuCheckboxItem
          checked={pinned}
          onCheckedChange={(next) => setPinned(next)}
        >
          Pin to sidebar
        </MenuCheckboxItem>
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup>
        <MenuLabel>Density</MenuLabel>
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
      <MenuItem variant="destructive" onClick={() => setLastAction("Delete")}>
        Delete
        <MenuShortcut>⌫</MenuShortcut>
      </MenuItem>
    </>
  )

  return (
    <section
      aria-label="Menu list interactive demo"
      className="flex flex-col items-start gap-4"
    >
      <div className="flex flex-col gap-0.5">
        <h4 className="text-sm font-medium text-foreground">
          Adaptive polymorphic menu list
        </h4>
        <p className="text-xs text-muted-foreground">
          One shared menu subtree renders natively inside DropdownMenu on
          desktop and inside MenuList within Drawer or Dialog on touch surfaces.
        </p>
      </div>

      <div
        role="group"
        aria-label="Menu list submenu presentation"
        className="flex flex-wrap items-center gap-2"
      >
        <Button
          type="button"
          size="sm"
          variant={subMode === "drilldown" ? "secondary" : "outline"}
          aria-pressed={subMode === "drilldown"}
          onClick={() => {
            drilldown.reset()
            setSubMode("drilldown")
          }}
        >
          Drilldown
        </Button>
        <Button
          type="button"
          size="sm"
          variant={subMode === "nested-drawer" ? "secondary" : "outline"}
          aria-pressed={subMode === "nested-drawer"}
          onClick={() => {
            drilldown.reset()
            setSubMode("nested-drawer")
          }}
        >
          Nested drawer
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Adaptive
          overlay={overlay}
          base={
            <Drawer
              {...rootProps}
              swipeDirection={overlay.drawerSwipeDirection}
              showSwipeHandle
            >
              <DrawerTrigger
                {...overlay.trigger}
                render={<Button variant="outline" />}
              >
                Document actions
              </DrawerTrigger>
              <DrawerContent {...overlay.content}>
                <DrawerHeader>
                  <DrawerTitle>Document actions</DrawerTitle>
                  <DrawerDescription>
                    Edit, share, or adjust view settings.
                  </DrawerDescription>
                </DrawerHeader>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pt-2">
                  <MenuList
                    subMode={subMode}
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
            <DropdownMenu {...rootProps} modal={overlay.modal === true}>
              <DropdownMenuTrigger
                {...overlay.trigger}
                render={<Button variant="outline" />}
              >
                Document actions
              </DropdownMenuTrigger>
              <DropdownMenuContent
                {...overlay.content}
                align="start"
                className="w-56"
              >
                {items}
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />

        <Dialog
          {...dialogDrilldown.bindOverlay({
            open: dialogOpen,
            onOpenChange: setDialogOpen,
          })}
        >
          <DialogTrigger render={<Button variant="outline" />}>
            Open in dialog
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Dialog menu list</DialogTitle>
              <DialogDescription>
                MenuList drilldown navigation inside a stock Dialog.
              </DialogDescription>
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

        <Badge variant="outline">
          {overlay.surface} · {lastAction} · {density}
          {pinned ? " · pinned" : ""}
        </Badge>
      </div>
    </section>
  )
}
