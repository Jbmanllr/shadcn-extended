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
  AdaptiveDropdownMenu,
  AdaptiveDropdownMenuCheckboxItem,
  AdaptiveDropdownMenuClose,
  AdaptiveDropdownMenuContent,
  AdaptiveDropdownMenuDescription,
  AdaptiveDropdownMenuFooter,
  AdaptiveDropdownMenuGroup,
  AdaptiveDropdownMenuHeader,
  AdaptiveDropdownMenuItem,
  AdaptiveDropdownMenuLabel,
  AdaptiveDropdownMenuRadioGroup,
  AdaptiveDropdownMenuRadioItem,
  AdaptiveDropdownMenuSeparator,
  AdaptiveDropdownMenuShortcut,
  AdaptiveDropdownMenuSub,
  AdaptiveDropdownMenuSubContent,
  AdaptiveDropdownMenuSubTrigger,
  AdaptiveDropdownMenuTitle,
  AdaptiveDropdownMenuTrigger,
} from "@/components/ui/adaptive-dropdown-menu"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "dropdown",
} as const

export function AdaptiveDropdownMenuDemo() {
  const [showStatusBar, setShowStatusBar] = useState(true)
  const [density, setDensity] = useState("comfortable")

  return (
    <AdaptiveDropdownMenu
      responsive={THREE_WAY_RESPONSIVE}
      sheetSurface={actionSheetSheetSurface}
    >
      <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
        Actions
      </AdaptiveDropdownMenuTrigger>
      <AdaptiveDropdownMenuContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="lg:w-56"
      >
        <AdaptiveDropdownMenuHeader>
          <AdaptiveDropdownMenuTitle>
            Document Actions
          </AdaptiveDropdownMenuTitle>
          <AdaptiveDropdownMenuDescription>
            Edit, share, or adjust display preferences.
          </AdaptiveDropdownMenuDescription>
        </AdaptiveDropdownMenuHeader>
        <AdaptiveDropdownMenuGroup>
          <AdaptiveDropdownMenuLabel>Document</AdaptiveDropdownMenuLabel>
          <AdaptiveDropdownMenuItem>
            <PencilIcon />
            Rename
            <AdaptiveDropdownMenuShortcut>⌘R</AdaptiveDropdownMenuShortcut>
          </AdaptiveDropdownMenuItem>
          <AdaptiveDropdownMenuItem>
            <CopyIcon />
            Duplicate
            <AdaptiveDropdownMenuShortcut>⌘D</AdaptiveDropdownMenuShortcut>
          </AdaptiveDropdownMenuItem>
          <AdaptiveDropdownMenuSub>
            <AdaptiveDropdownMenuSubTrigger>
              <ShareIcon />
              Share
            </AdaptiveDropdownMenuSubTrigger>
            <AdaptiveDropdownMenuSubContent>
              <AdaptiveDropdownMenuGroup>
                <AdaptiveDropdownMenuItem>
                  <CopyIcon />
                  Copy link
                </AdaptiveDropdownMenuItem>
                <AdaptiveDropdownMenuItem>
                  <DownloadIcon />
                  Export PDF
                </AdaptiveDropdownMenuItem>
              </AdaptiveDropdownMenuGroup>
            </AdaptiveDropdownMenuSubContent>
          </AdaptiveDropdownMenuSub>
        </AdaptiveDropdownMenuGroup>
        <AdaptiveDropdownMenuSeparator />
        <AdaptiveDropdownMenuGroup>
          <AdaptiveDropdownMenuLabel>View</AdaptiveDropdownMenuLabel>
          <AdaptiveDropdownMenuCheckboxItem
            checked={showStatusBar}
            onCheckedChange={(next) => setShowStatusBar(next)}
          >
            Status bar
          </AdaptiveDropdownMenuCheckboxItem>
        </AdaptiveDropdownMenuGroup>
        <AdaptiveDropdownMenuSeparator />
        <AdaptiveDropdownMenuGroup>
          <AdaptiveDropdownMenuLabel>Density</AdaptiveDropdownMenuLabel>
          <AdaptiveDropdownMenuRadioGroup
            value={density}
            onValueChange={(next) => setDensity(next)}
          >
            <AdaptiveDropdownMenuRadioItem value="compact">
              Compact
            </AdaptiveDropdownMenuRadioItem>
            <AdaptiveDropdownMenuRadioItem value="comfortable">
              Comfortable
            </AdaptiveDropdownMenuRadioItem>
          </AdaptiveDropdownMenuRadioGroup>
        </AdaptiveDropdownMenuGroup>
        <AdaptiveDropdownMenuSeparator />
        <AdaptiveDropdownMenuGroup>
          <AdaptiveDropdownMenuItem variant="destructive">
            <Trash2Icon />
            Delete
            <AdaptiveDropdownMenuShortcut>⌫</AdaptiveDropdownMenuShortcut>
          </AdaptiveDropdownMenuItem>
        </AdaptiveDropdownMenuGroup>
        <AdaptiveDropdownMenuFooter>
          <AdaptiveDropdownMenuClose render={<Button variant="outline" />}>
            Cancel
          </AdaptiveDropdownMenuClose>
        </AdaptiveDropdownMenuFooter>
      </AdaptiveDropdownMenuContent>
    </AdaptiveDropdownMenu>
  )
}
