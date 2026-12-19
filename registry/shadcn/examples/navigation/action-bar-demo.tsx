"use client"

import { useId, useState } from "react"
import {
  ArchiveIcon,
  CopyIcon,
  DownloadIcon,
  MoreHorizontalIcon,
  Trash2Icon,
} from "lucide-react"

import {
  ActionBar,
  ActionBarAction,
  ActionBarClear,
  ActionBarContent,
  ActionBarCount,
  ActionBarGroup,
  ActionBarSeparator,
} from "@/components/ui/shadcn-extended/action-bar"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import { Label } from "@/components/ui/label"
import {
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuList,
  MenuSeparator,
} from "@/components/ui/shadcn-extended/menu-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

interface DemoItem {
  readonly id: string
  readonly name: string
  readonly owner: string
}

const DEMO_ITEMS: readonly DemoItem[] = [
  { id: "doc-1", name: "Q4 Launch Plan", owner: "Ada" },
  { id: "doc-2", name: "Design Tokens Spec", owner: "Grace" },
  { id: "doc-3", name: "Accessibility Audit", owner: "Linus" },
  { id: "doc-4", name: "Billing Migration", owner: "Margaret" },
]

export function ActionBarDemo() {
  const idPrefix = useId()
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([])
  const [lastAction, setLastAction] = useState("None")

  const overflowOverlay = useAdaptiveOverlay({
    nativeSurface: "dropdown",
    responsive: { base: "drawer", md: "dropdown" },
  })

  const selectedCount = selectedIds.length
  const hasSelection = selectedCount > 0

  function toggleItem(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  function clearSelection() {
    setSelectedIds([])
  }

  function runBulkAction(action: string) {
    setLastAction(`${action} (${selectedCount})`)
    setSelectedIds([])
  }

  const overflowItems = (
    <>
      <MenuGroup>
        <MenuLabel>More actions</MenuLabel>
        <MenuItem onClick={() => runBulkAction("Duplicated")}>
          <CopyIcon aria-hidden="true" />
          Duplicate
        </MenuItem>
        <MenuItem onClick={() => runBulkAction("Exported")}>
          <DownloadIcon aria-hidden="true" />
          Export CSV
        </MenuItem>
      </MenuGroup>
      <MenuSeparator />
      <MenuItem variant="destructive" onClick={() => runBulkAction("Deleted")}>
        <Trash2Icon aria-hidden="true" />
        Delete permanently
      </MenuItem>
    </>
  )

  const overflowMenu = (
    <Adaptive
      overlay={overflowOverlay}
      base={
        <Drawer
          {...overflowOverlay.root}
          swipeDirection={overflowOverlay.drawerSwipeDirection}
          showSwipeHandle
        >
          <DrawerTrigger
            {...overflowOverlay.trigger}
            aria-label="More actions"
            render={<Button type="button" size="icon-sm" variant="outline" />}
          >
            <MoreHorizontalIcon aria-hidden="true" />
          </DrawerTrigger>
          <DrawerContent {...overflowOverlay.content}>
            <DrawerHeader>
              <DrawerTitle>More actions</DrawerTitle>
              <DrawerDescription>
                Additional actions for {selectedCount} selected items.
              </DrawerDescription>
            </DrawerHeader>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pt-2">
              <MenuList onClose={overflowOverlay.close}>
                {overflowItems}
              </MenuList>
            </div>
          </DrawerContent>
        </Drawer>
      }
      md={
        <DropdownMenu
          {...overflowOverlay.root}
          modal={overflowOverlay.modal === true}
        >
          <ActionBarAction
            aria-label="More actions"
            size="icon-sm"
            render={<DropdownMenuTrigger {...overflowOverlay.trigger} />}
          >
            <MoreHorizontalIcon aria-hidden="true" />
          </ActionBarAction>
          <DropdownMenuContent
            {...overflowOverlay.content}
            side="top"
            align="end"
            className="w-48"
          >
            {overflowItems}
          </DropdownMenuContent>
        </DropdownMenu>
      }
    />
  )

  return (
    <section
      aria-label="Action bar interactive demo"
      className="flex w-full max-w-lg flex-col items-start gap-3"
    >
      <div className="flex flex-col gap-0.5">
        <h4 className="text-sm font-medium text-foreground">
          Floating selection action bar
        </h4>
        <p className="text-xs text-muted-foreground">
          Select items to reveal a floating ActionBar on desktop (with a
          composable MenuList overflow) or a compact bottom Drawer on mobile via
          Adaptive.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            setSelectedIds(
              selectedCount === DEMO_ITEMS.length
                ? []
                : DEMO_ITEMS.map((item) => item.id),
            )
          }
        >
          {selectedCount === DEMO_ITEMS.length ? "Clear all" : "Select all"}
        </Button>
        <Badge variant="outline">
          {selectedCount} selected · Last: {lastAction}
        </Badge>
      </div>

      <ul
        aria-label="Selectable documents"
        className="flex w-full flex-col divide-y rounded-lg border bg-card"
      >
        {DEMO_ITEMS.map((item) => {
          const checked = selectedIds.includes(item.id)
          const checkboxId = `${idPrefix}-${item.id}`
          return (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-muted/50"
            >
              <div className="flex items-center gap-2.5">
                <Checkbox
                  id={checkboxId}
                  checked={checked}
                  onCheckedChange={() => toggleItem(item.id)}
                />
                <Label htmlFor={checkboxId} className="cursor-pointer">
                  {item.name}
                </Label>
              </div>
              <span className="text-xs text-muted-foreground">
                {item.owner}
              </span>
            </li>
          )
        })}
      </ul>

      <Adaptive
        base={
          <Drawer
            open={hasSelection}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) clearSelection()
            }}
            modal={false}
            showSwipeHandle
          >
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>{selectedCount} selected</DrawerTitle>
                <DrawerDescription>
                  Run bulk actions on the selected documents.
                </DrawerDescription>
              </DrawerHeader>
              <div className="flex flex-wrap items-center gap-2 p-4 pt-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => runBulkAction("Archived")}
                >
                  <ArchiveIcon aria-hidden="true" />
                  Archive
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => runBulkAction("Deleted")}
                >
                  <Trash2Icon aria-hidden="true" />
                  Delete
                </Button>
                {overflowMenu}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={clearSelection}
                >
                  Clear
                </Button>
              </div>
            </DrawerContent>
          </Drawer>
        }
        md={
          <ActionBar
            open={hasSelection}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) clearSelection()
            }}
            announcements={{
              countChanged: (count) => `${count} documents selected`,
            }}
          >
            <ActionBarContent aria-label="Document selection actions">
              <ActionBarCount count={selectedCount}>
                {selectedCount} selected
              </ActionBarCount>
              <ActionBarSeparator />
              <ActionBarGroup>
                <ActionBarAction onClick={() => runBulkAction("Archived")}>
                  <ArchiveIcon aria-hidden="true" />
                  Archive
                </ActionBarAction>
                <ActionBarAction onClick={() => runBulkAction("Deleted")}>
                  <Trash2Icon aria-hidden="true" />
                  Delete
                </ActionBarAction>
                {overflowMenu}
              </ActionBarGroup>
              <ActionBarSeparator />
              <ActionBarClear />
            </ActionBarContent>
          </ActionBar>
        }
      />
    </section>
  )
}
