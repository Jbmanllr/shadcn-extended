"use client"

import { useState } from "react"
import {
  CopyIcon,
  DownloadIcon,
  PencilIcon,
  ShareIcon,
  Trash2Icon,
} from "lucide-react"

import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { Button } from "@/components/ui/button"
import {
  SysthemeDropdownMenu,
  SysthemeDropdownMenuCheckboxItem,
  SysthemeDropdownMenuClose,
  SysthemeDropdownMenuContent,
  SysthemeDropdownMenuDescription,
  SysthemeDropdownMenuFooter,
  SysthemeDropdownMenuGroup,
  SysthemeDropdownMenuHeader,
  SysthemeDropdownMenuItem,
  SysthemeDropdownMenuLabel,
  SysthemeDropdownMenuRadioGroup,
  SysthemeDropdownMenuRadioItem,
  SysthemeDropdownMenuSeparator,
  SysthemeDropdownMenuShortcut,
  SysthemeDropdownMenuSub,
  SysthemeDropdownMenuSubContent,
  SysthemeDropdownMenuSubTrigger,
  SysthemeDropdownMenuTitle,
  SysthemeDropdownMenuTrigger,
} from "@/components/ui/systheme-dropdown-menu"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "dropdown",
} as const

export function SysthemeDropdownMenuDemo() {
  const [showStatusBar, setShowStatusBar] = useState(true)
  const [density, setDensity] = useState("comfortable")

  return (
    <SysthemeDropdownMenu
      responsive={THREE_WAY_RESPONSIVE}
      sheetSurface={actionSheetSheetSurface}
    >
      <SysthemeDropdownMenuTrigger render={<Button variant="outline" />}>
        Actions
      </SysthemeDropdownMenuTrigger>
      <SysthemeDropdownMenuContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="lg:w-56"
      >
        <SysthemeDropdownMenuHeader>
          <SysthemeDropdownMenuTitle>
            Document Actions
          </SysthemeDropdownMenuTitle>
          <SysthemeDropdownMenuDescription>
            Edit, share, or adjust display preferences.
          </SysthemeDropdownMenuDescription>
        </SysthemeDropdownMenuHeader>
        <SysthemeDropdownMenuGroup>
          <SysthemeDropdownMenuLabel>Document</SysthemeDropdownMenuLabel>
          <SysthemeDropdownMenuItem>
            <PencilIcon />
            Rename
            <SysthemeDropdownMenuShortcut>⌘R</SysthemeDropdownMenuShortcut>
          </SysthemeDropdownMenuItem>
          <SysthemeDropdownMenuItem>
            <CopyIcon />
            Duplicate
            <SysthemeDropdownMenuShortcut>⌘D</SysthemeDropdownMenuShortcut>
          </SysthemeDropdownMenuItem>
          <SysthemeDropdownMenuSub>
            <SysthemeDropdownMenuSubTrigger>
              <ShareIcon />
              Share
            </SysthemeDropdownMenuSubTrigger>
            <SysthemeDropdownMenuSubContent>
              <SysthemeDropdownMenuGroup>
                <SysthemeDropdownMenuItem>
                  <CopyIcon />
                  Copy link
                </SysthemeDropdownMenuItem>
                <SysthemeDropdownMenuItem>
                  <DownloadIcon />
                  Export PDF
                </SysthemeDropdownMenuItem>
              </SysthemeDropdownMenuGroup>
            </SysthemeDropdownMenuSubContent>
          </SysthemeDropdownMenuSub>
        </SysthemeDropdownMenuGroup>
        <SysthemeDropdownMenuSeparator />
        <SysthemeDropdownMenuGroup>
          <SysthemeDropdownMenuLabel>View</SysthemeDropdownMenuLabel>
          <SysthemeDropdownMenuCheckboxItem
            checked={showStatusBar}
            onCheckedChange={(next) => setShowStatusBar(next)}
          >
            Status bar
          </SysthemeDropdownMenuCheckboxItem>
        </SysthemeDropdownMenuGroup>
        <SysthemeDropdownMenuSeparator />
        <SysthemeDropdownMenuGroup>
          <SysthemeDropdownMenuLabel>Density</SysthemeDropdownMenuLabel>
          <SysthemeDropdownMenuRadioGroup
            value={density}
            onValueChange={(next) => setDensity(next)}
          >
            <SysthemeDropdownMenuRadioItem value="compact">
              Compact
            </SysthemeDropdownMenuRadioItem>
            <SysthemeDropdownMenuRadioItem value="comfortable">
              Comfortable
            </SysthemeDropdownMenuRadioItem>
          </SysthemeDropdownMenuRadioGroup>
        </SysthemeDropdownMenuGroup>
        <SysthemeDropdownMenuSeparator />
        <SysthemeDropdownMenuGroup>
          <SysthemeDropdownMenuItem variant="destructive">
            <Trash2Icon />
            Delete
            <SysthemeDropdownMenuShortcut>⌫</SysthemeDropdownMenuShortcut>
          </SysthemeDropdownMenuItem>
        </SysthemeDropdownMenuGroup>
        <SysthemeDropdownMenuFooter>
          <SysthemeDropdownMenuClose render={<Button variant="outline" />}>
            Cancel
          </SysthemeDropdownMenuClose>
        </SysthemeDropdownMenuFooter>
      </SysthemeDropdownMenuContent>
    </SysthemeDropdownMenu>
  )
}
