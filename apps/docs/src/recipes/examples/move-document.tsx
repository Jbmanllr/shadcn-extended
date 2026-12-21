// #fold
"use client"
import { useState } from "react"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
} from "@/components/ui/dropdown-menu"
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

export function MoveDocument({
  label = "Document actions",
}: {
  label?: string
}) {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dropdown",
    responsive: { base: "drawer", md: "dropdown" },
  })
  const [pinned, setPinned] = useState(true)
  const [folder, setFolder] = useState("Inbox")
  const [refused, setRefused] = useState(false)
  const commands = (
    <>
      <MenuCheckboxItem
        data-adaptive-focus="lock"
        checked={pinned}
        closeOnClick={false}
        onCheckedChange={setPinned}
      >
        Pin document<MenuShortcut>Alt+P</MenuShortcut>
      </MenuCheckboxItem>
      <MenuSub id="folder" label="Move to">
        <MenuSubTrigger>Move to</MenuSubTrigger>
        <MenuSubContent>
          <MenuItem
            data-adaptive-focus="first"
            onClick={() => setFolder("Projects")}
          >
            Projects
          </MenuItem>
          <MenuItem
            data-adaptive-focus="second"
            onClick={() => setFolder("Archive")}
          >
            Archive
          </MenuItem>
        </MenuSubContent>
      </MenuSub>
      <MenuItem disabled>Publish</MenuItem>
      <MenuItem
        data-adaptive-focus="reset"
        onClick={(event) => {
          if (pinned) {
            event.preventDefault()
            setRefused(true)
          } else setFolder("Removed")
        }}
      >
        <span aria-live="polite">
          {pinned && refused ? "Unpin to remove" : "Remove"}
        </span>
      </MenuItem>
    </>
  )
  const menu = useMenuListSession(overlay, commands)
  const button = (
    <Button type="button" className="min-h-11">
      {label}
    </Button>
  )
  return (
    <section
      className="flex flex-wrap items-center gap-4"
      aria-label={label}
      data-surface={overlay.surface}
      onKeyDown={(event) => {
        if (event.defaultPrevented) return
        if (event.altKey && event.code === "KeyP" && !event.repeat) {
          event.preventDefault()
          setPinned((current) => !current)
        }
      }}
    >
      <Adaptive
        overlay={overlay}
        base={
          <Drawer
            {...menu.root}
            swipeDirection={overlay.drawerSwipeDirection}
            showSwipeHandle
          >
            <DrawerTrigger {...overlay.trigger} render={button} />
            <DrawerContent {...menu.content}>
              <DrawerHeader>
                <DrawerTitle>{label}</DrawerTitle>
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
        md={
          <DropdownMenu {...overlay.root} modal={overlay.modal === true}>
            <DropdownMenuTrigger {...overlay.trigger} render={button} />
            <DropdownMenuContent {...menu.nativeContent} className="w-56">
              {menu.nativeItems}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <output className="text-sm">
        {folder}
        {pinned ? " · Pinned" : ""}
      </output>
    </section>
  )
}
