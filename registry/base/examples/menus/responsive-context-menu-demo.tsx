"use client"

import { useState } from "react"
import {
  CopyIcon,
  DownloadIcon,
  PencilIcon,
  ShareIcon,
  Trash2Icon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveContextMenu,
  ResponsiveContextMenuCheckboxItem,
  ResponsiveContextMenuClose,
  ResponsiveContextMenuContent,
  ResponsiveContextMenuDescription,
  ResponsiveContextMenuFooter,
  ResponsiveContextMenuGroup,
  ResponsiveContextMenuHeader,
  ResponsiveContextMenuItem,
  ResponsiveContextMenuLabel,
  ResponsiveContextMenuMobileTrigger,
  ResponsiveContextMenuRadioGroup,
  ResponsiveContextMenuRadioItem,
  ResponsiveContextMenuSeparator,
  ResponsiveContextMenuShortcut,
  ResponsiveContextMenuSub,
  ResponsiveContextMenuSubContent,
  ResponsiveContextMenuSubTrigger,
  ResponsiveContextMenuTitle,
  ResponsiveContextMenuTrigger,
} from "@/components/ui/responsive-context-menu"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "context-menu",
} as const

/**
 * Runnable demo showcasing 2-stage `ResponsiveContextMenu` adaptation on a
 * SaaS invoice row with selectable text, universal right-click, explicit `⋮`
 * `MobileTrigger`, checkbox/radio items, and nested submenus.
 */
export function ResponsiveContextMenuDemo() {
  const [pinned, setPinned] = useState(true)
  const [priority, setPriority] = useState("normal")

  return (
    <ResponsiveContextMenu responsive={THREE_WAY_RESPONSIVE}>
      <ResponsiveContextMenuTrigger>
        <div className="flex w-full max-w-md items-center justify-between gap-4 rounded-lg border bg-card p-4 text-card-foreground">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="truncate text-sm font-medium">
              Invoice #2048 — Acme Corp
            </p>
            <p className="text-xs text-muted-foreground">
              Select text freely or right-click for actions. Priority:{" "}
              {priority}
              {pinned ? " · Pinned" : ""}
            </p>
          </div>
          <ResponsiveContextMenuMobileTrigger />
        </div>
      </ResponsiveContextMenuTrigger>
      <ResponsiveContextMenuContent>
        <ResponsiveContextMenuHeader>
          <ResponsiveContextMenuTitle>
            Invoice #2048 Actions
          </ResponsiveContextMenuTitle>
          <ResponsiveContextMenuDescription>
            Edit, export, or update row preferences.
          </ResponsiveContextMenuDescription>
        </ResponsiveContextMenuHeader>
        <ResponsiveContextMenuGroup>
          <ResponsiveContextMenuLabel>Invoice</ResponsiveContextMenuLabel>
          <ResponsiveContextMenuItem>
            <PencilIcon />
            Rename
            <ResponsiveContextMenuShortcut>⌘R</ResponsiveContextMenuShortcut>
          </ResponsiveContextMenuItem>
          <ResponsiveContextMenuItem>
            <CopyIcon />
            Duplicate
            <ResponsiveContextMenuShortcut>⌘D</ResponsiveContextMenuShortcut>
          </ResponsiveContextMenuItem>
          <ResponsiveContextMenuSub>
            <ResponsiveContextMenuSubTrigger>
              <ShareIcon />
              Export
            </ResponsiveContextMenuSubTrigger>
            <ResponsiveContextMenuSubContent>
              <ResponsiveContextMenuGroup>
                <ResponsiveContextMenuItem>
                  <CopyIcon />
                  Copy link
                </ResponsiveContextMenuItem>
                <ResponsiveContextMenuItem>
                  <DownloadIcon />
                  Download PDF
                </ResponsiveContextMenuItem>
              </ResponsiveContextMenuGroup>
            </ResponsiveContextMenuSubContent>
          </ResponsiveContextMenuSub>
        </ResponsiveContextMenuGroup>
        <ResponsiveContextMenuSeparator />
        <ResponsiveContextMenuGroup>
          <ResponsiveContextMenuLabel>Preferences</ResponsiveContextMenuLabel>
          <ResponsiveContextMenuCheckboxItem
            checked={pinned}
            onCheckedChange={(next) => setPinned(next)}
          >
            Pin to top
          </ResponsiveContextMenuCheckboxItem>
        </ResponsiveContextMenuGroup>
        <ResponsiveContextMenuSeparator />
        <ResponsiveContextMenuGroup>
          <ResponsiveContextMenuLabel>Priority</ResponsiveContextMenuLabel>
          <ResponsiveContextMenuRadioGroup
            value={priority}
            onValueChange={(next) => setPriority(next)}
          >
            <ResponsiveContextMenuRadioItem value="low">
              Low
            </ResponsiveContextMenuRadioItem>
            <ResponsiveContextMenuRadioItem value="normal">
              Normal
            </ResponsiveContextMenuRadioItem>
            <ResponsiveContextMenuRadioItem value="urgent">
              Urgent
            </ResponsiveContextMenuRadioItem>
          </ResponsiveContextMenuRadioGroup>
        </ResponsiveContextMenuGroup>
        <ResponsiveContextMenuSeparator />
        <ResponsiveContextMenuGroup>
          <ResponsiveContextMenuItem variant="destructive">
            <Trash2Icon />
            Delete
            <ResponsiveContextMenuShortcut>⌫</ResponsiveContextMenuShortcut>
          </ResponsiveContextMenuItem>
        </ResponsiveContextMenuGroup>
        <ResponsiveContextMenuFooter>
          <ResponsiveContextMenuClose render={<Button variant="outline" />}>
            Cancel
          </ResponsiveContextMenuClose>
        </ResponsiveContextMenuFooter>
      </ResponsiveContextMenuContent>
    </ResponsiveContextMenu>
  )
}
