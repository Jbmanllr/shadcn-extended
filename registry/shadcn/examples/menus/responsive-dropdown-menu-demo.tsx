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
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuCheckboxItem,
  ResponsiveDropdownMenuClose,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuDescription,
  ResponsiveDropdownMenuFooter,
  ResponsiveDropdownMenuGroup,
  ResponsiveDropdownMenuHeader,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuLabel,
  ResponsiveDropdownMenuRadioGroup,
  ResponsiveDropdownMenuRadioItem,
  ResponsiveDropdownMenuSeparator,
  ResponsiveDropdownMenuShortcut,
  ResponsiveDropdownMenuSub,
  ResponsiveDropdownMenuSubContent,
  ResponsiveDropdownMenuSubTrigger,
  ResponsiveDropdownMenuTitle,
  ResponsiveDropdownMenuTrigger,
} from "@/components/ui/responsive-dropdown-menu"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "dropdown",
} as const

export function ResponsiveDropdownMenuDemo() {
  const [showStatusBar, setShowStatusBar] = useState(true)
  const [density, setDensity] = useState("comfortable")

  return (
    <ResponsiveDropdownMenu responsive={THREE_WAY_RESPONSIVE}>
      <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
        Actions
      </ResponsiveDropdownMenuTrigger>
      <ResponsiveDropdownMenuContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="lg:w-56"
      >
        <ResponsiveDropdownMenuHeader>
          <ResponsiveDropdownMenuTitle>
            Document Actions
          </ResponsiveDropdownMenuTitle>
          <ResponsiveDropdownMenuDescription>
            Edit, share, or adjust display preferences.
          </ResponsiveDropdownMenuDescription>
        </ResponsiveDropdownMenuHeader>
        <ResponsiveDropdownMenuGroup>
          <ResponsiveDropdownMenuLabel>Document</ResponsiveDropdownMenuLabel>
          <ResponsiveDropdownMenuItem>
            <PencilIcon />
            Rename
            <ResponsiveDropdownMenuShortcut>⌘R</ResponsiveDropdownMenuShortcut>
          </ResponsiveDropdownMenuItem>
          <ResponsiveDropdownMenuItem>
            <CopyIcon />
            Duplicate
            <ResponsiveDropdownMenuShortcut>⌘D</ResponsiveDropdownMenuShortcut>
          </ResponsiveDropdownMenuItem>
          <ResponsiveDropdownMenuSub>
            <ResponsiveDropdownMenuSubTrigger>
              <ShareIcon />
              Share
            </ResponsiveDropdownMenuSubTrigger>
            <ResponsiveDropdownMenuSubContent>
              <ResponsiveDropdownMenuGroup>
                <ResponsiveDropdownMenuItem>
                  <CopyIcon />
                  Copy link
                </ResponsiveDropdownMenuItem>
                <ResponsiveDropdownMenuItem>
                  <DownloadIcon />
                  Export PDF
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuGroup>
            </ResponsiveDropdownMenuSubContent>
          </ResponsiveDropdownMenuSub>
        </ResponsiveDropdownMenuGroup>
        <ResponsiveDropdownMenuSeparator />
        <ResponsiveDropdownMenuGroup>
          <ResponsiveDropdownMenuLabel>View</ResponsiveDropdownMenuLabel>
          <ResponsiveDropdownMenuCheckboxItem
            checked={showStatusBar}
            onCheckedChange={(next) => setShowStatusBar(next)}
          >
            Status bar
          </ResponsiveDropdownMenuCheckboxItem>
        </ResponsiveDropdownMenuGroup>
        <ResponsiveDropdownMenuSeparator />
        <ResponsiveDropdownMenuGroup>
          <ResponsiveDropdownMenuLabel>Density</ResponsiveDropdownMenuLabel>
          <ResponsiveDropdownMenuRadioGroup
            value={density}
            onValueChange={(next) => setDensity(next)}
          >
            <ResponsiveDropdownMenuRadioItem value="compact">
              Compact
            </ResponsiveDropdownMenuRadioItem>
            <ResponsiveDropdownMenuRadioItem value="comfortable">
              Comfortable
            </ResponsiveDropdownMenuRadioItem>
          </ResponsiveDropdownMenuRadioGroup>
        </ResponsiveDropdownMenuGroup>
        <ResponsiveDropdownMenuSeparator />
        <ResponsiveDropdownMenuGroup>
          <ResponsiveDropdownMenuItem variant="destructive">
            <Trash2Icon />
            Delete
            <ResponsiveDropdownMenuShortcut>⌫</ResponsiveDropdownMenuShortcut>
          </ResponsiveDropdownMenuItem>
        </ResponsiveDropdownMenuGroup>
        <ResponsiveDropdownMenuFooter>
          <ResponsiveDropdownMenuClose render={<Button variant="outline" />}>
            Cancel
          </ResponsiveDropdownMenuClose>
        </ResponsiveDropdownMenuFooter>
      </ResponsiveDropdownMenuContent>
    </ResponsiveDropdownMenu>
  )
}
