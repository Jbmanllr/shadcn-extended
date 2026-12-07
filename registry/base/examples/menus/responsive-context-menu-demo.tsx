"use client"

import { useState } from "react"
import {
  CopyIcon,
  DownloadIcon,
  PencilIcon,
  ShareIcon,
  Trash2Icon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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

export function ResponsiveContextMenuDemo() {
  const [pinned, setPinned] = useState(true)
  const [priority, setPriority] = useState("normal")

  return (
    <ResponsiveContextMenu responsive={THREE_WAY_RESPONSIVE}>
      <ResponsiveContextMenuTrigger>
        <Card size="sm" className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Invoice #2048 — Acme Corp</CardTitle>
            <CardDescription>
              Right-click for actions, or tap the menu button on touch.
            </CardDescription>
            <CardAction>
              <ResponsiveContextMenuMobileTrigger />
            </CardAction>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">Priority: {priority}</Badge>
              {pinned ? <Badge variant="secondary">Pinned</Badge> : null}
            </div>
          </CardContent>
        </Card>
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
