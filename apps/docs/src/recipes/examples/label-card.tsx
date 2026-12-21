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
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
} from "@/components/ui/context-menu"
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

export function LabelCard({ label = "Project card" }: { label?: string }) {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "context-menu",
    responsive: { base: "drawer", md: "context-menu" },
  })
  const [locked, setLocked] = useState(true)
  const [tag, setTag] = useState("Planning")
  const [refused, setRefused] = useState(false)
  const commands = (
    <>
      <MenuCheckboxItem
        data-adaptive-focus="lock"
        checked={locked}
        closeOnClick={false}
        onCheckedChange={setLocked}
      >
        Lock label<MenuShortcut>Alt+L</MenuShortcut>
      </MenuCheckboxItem>
      <MenuSub id="tag" label="Label">
        <MenuSubTrigger>Label</MenuSubTrigger>
        <MenuSubContent>
          <MenuItem
            data-adaptive-focus="first"
            onClick={() => setTag("Research")}
          >
            Research
          </MenuItem>
          <MenuItem
            data-adaptive-focus="second"
            onClick={() => setTag("Design")}
          >
            Design
          </MenuItem>
        </MenuSubContent>
      </MenuSub>
      <MenuItem disabled>Assign</MenuItem>
      <MenuItem
        data-adaptive-focus="reset"
        onClick={(event) => {
          if (locked) {
            event.preventDefault()
            setRefused(true)
          } else setTag("Unlabeled")
        }}
      >
        <span aria-live="polite">
          {locked && refused ? "Unlock to clear" : "Clear label"}
        </span>
      </MenuItem>
    </>
  )
  const menu = useMenuListSession(overlay, commands)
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
      <ContextMenu {...overlay.getNativeRootProps()}>
        <ContextMenuTrigger
          tabIndex={0}
          role="group"
          aria-label={label}
          className="grid min-h-24 min-w-48 place-content-center rounded-lg border border-dashed p-4 text-center"
        >
          <strong>{label}</strong>
          <span className="text-sm text-muted-foreground">
            Right-click or long press
          </span>
        </ContextMenuTrigger>
        <Adaptive
          overlay={overlay}
          base={null}
          md={
            <ContextMenuContent {...menu.nativeContent} className="w-56">
              {menu.nativeItems}
            </ContextMenuContent>
          }
        />
      </ContextMenu>
      <Adaptive
        overlay={overlay}
        base={
          <Drawer
            {...menu.root}
            swipeDirection={overlay.drawerSwipeDirection}
            showSwipeHandle
          >
            <DrawerTrigger
              {...overlay.trigger}
              render={
                <Button type="button" className="min-h-11">
                  Card actions
                </Button>
              }
            />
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
        md={null}
      />
      <output className="text-sm">
        {tag}
        {locked ? " · Locked" : ""}
      </output>
    </section>
  )
}
