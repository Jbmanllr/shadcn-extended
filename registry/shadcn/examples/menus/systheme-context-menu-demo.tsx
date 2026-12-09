"use client"

import { useRef, useState } from "react"
import {
  ArchiveIcon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  PencilIcon,
  ShareIcon,
  Trash2Icon,
} from "lucide-react"

import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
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
  SysthemeContextMenu,
  SysthemeContextMenuCheckboxItem,
  SysthemeContextMenuClose,
  SysthemeContextMenuContent,
  SysthemeContextMenuDescription,
  SysthemeContextMenuFooter,
  SysthemeContextMenuGroup,
  SysthemeContextMenuHeader,
  SysthemeContextMenuItem,
  SysthemeContextMenuLabel,
  SysthemeContextMenuMobileTrigger,
  SysthemeContextMenuRadioGroup,
  SysthemeContextMenuRadioItem,
  SysthemeContextMenuSeparator,
  SysthemeContextMenuShortcut,
  SysthemeContextMenuSub,
  SysthemeContextMenuSubContent,
  SysthemeContextMenuSubTrigger,
  SysthemeContextMenuTitle,
  SysthemeContextMenuTrigger,
  type SysthemeContextMenuActions,
  type SysthemeContextMenuMobileTriggerVisibility,
} from "@/components/ui/systheme-context-menu"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "context-menu",
} as const

const CANCEL_CLOSE_BUTTON = <Button variant="outline" />
const CUSTOM_MOBILE_TRIGGER_BUTTON = <Button variant="outline" size="sm" />

export function SysthemeContextMenuDemo() {
  const [pinned, setPinned] = useState(true)
  const [priority, setPriority] = useState("normal")
  const [open, setOpen] = useState(false)
  const [disabled, setDisabled] = useState(false)
  const [coarseSurface, setCoarseSurface] = useState<"drawer" | "sheet">(
    "drawer",
  )
  const [visibility, setVisibility] =
    useState<SysthemeContextMenuMobileTriggerVisibility>("auto")
  const [archived, setArchived] = useState(false)
  const menuActionsRef = useRef<SysthemeContextMenuActions | null>(null)

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <SysthemeContextMenu
        responsive={THREE_WAY_RESPONSIVE}
        coarseSurface={coarseSurface}
        sheetSurface={actionSheetSheetSurface}
        open={open}
        onOpenChange={(nextOpen) => setOpen(nextOpen)}
        disabled={disabled}
        actionsRef={menuActionsRef}
      >
        <SysthemeContextMenuTrigger>
          <Card size="sm" className="w-full">
            <CardHeader>
              <CardTitle>Invoice #2048 — Acme Corp</CardTitle>
              <CardDescription>
                Right-click for actions, or tap the menu button on touch.
              </CardDescription>
              <CardAction>
                <SysthemeContextMenuMobileTrigger visibility={visibility} />
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline">Priority: {priority}</Badge>
                {pinned ? <Badge variant="secondary">Pinned</Badge> : null}
                {disabled ? (
                  <Badge variant="destructive">Disabled</Badge>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </SysthemeContextMenuTrigger>
        <SysthemeContextMenuContent>
          <SysthemeContextMenuHeader>
            <SysthemeContextMenuTitle>
              Invoice #2048 Actions
            </SysthemeContextMenuTitle>
            <SysthemeContextMenuDescription>
              Edit, export, or update row preferences.
            </SysthemeContextMenuDescription>
          </SysthemeContextMenuHeader>
          <SysthemeContextMenuGroup>
            <SysthemeContextMenuLabel>Invoice</SysthemeContextMenuLabel>
            <SysthemeContextMenuItem>
              <PencilIcon />
              Rename
              <SysthemeContextMenuShortcut>⌘R</SysthemeContextMenuShortcut>
            </SysthemeContextMenuItem>
            <SysthemeContextMenuItem>
              <CopyIcon />
              Duplicate
              <SysthemeContextMenuShortcut>⌘D</SysthemeContextMenuShortcut>
            </SysthemeContextMenuItem>
            <SysthemeContextMenuSub>
              <SysthemeContextMenuSubTrigger>
                <ShareIcon />
                Export
              </SysthemeContextMenuSubTrigger>
              <SysthemeContextMenuSubContent>
                <SysthemeContextMenuGroup>
                  <SysthemeContextMenuItem>
                    <CopyIcon />
                    Copy link
                  </SysthemeContextMenuItem>
                  <SysthemeContextMenuItem>
                    <DownloadIcon />
                    Download PDF
                  </SysthemeContextMenuItem>
                </SysthemeContextMenuGroup>
              </SysthemeContextMenuSubContent>
            </SysthemeContextMenuSub>
          </SysthemeContextMenuGroup>
          <SysthemeContextMenuSeparator />
          <SysthemeContextMenuGroup>
            <SysthemeContextMenuLabel>Preferences</SysthemeContextMenuLabel>
            <SysthemeContextMenuCheckboxItem
              checked={pinned}
              onCheckedChange={(next) => setPinned(next)}
            >
              Pin to top
            </SysthemeContextMenuCheckboxItem>
          </SysthemeContextMenuGroup>
          <SysthemeContextMenuSeparator />
          <SysthemeContextMenuGroup>
            <SysthemeContextMenuLabel>Priority</SysthemeContextMenuLabel>
            <SysthemeContextMenuRadioGroup
              value={priority}
              onValueChange={(next) => setPriority(next)}
            >
              <SysthemeContextMenuRadioItem value="low">
                Low
              </SysthemeContextMenuRadioItem>
              <SysthemeContextMenuRadioItem value="normal">
                Normal
              </SysthemeContextMenuRadioItem>
              <SysthemeContextMenuRadioItem value="urgent">
                Urgent
              </SysthemeContextMenuRadioItem>
            </SysthemeContextMenuRadioGroup>
          </SysthemeContextMenuGroup>
          <SysthemeContextMenuSeparator />
          <SysthemeContextMenuGroup>
            <SysthemeContextMenuItem variant="destructive">
              <Trash2Icon />
              Delete
              <SysthemeContextMenuShortcut>⌫</SysthemeContextMenuShortcut>
            </SysthemeContextMenuItem>
          </SysthemeContextMenuGroup>
          <SysthemeContextMenuFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => menuActionsRef.current?.close()}
            >
              Close via actionsRef
            </Button>
            <SysthemeContextMenuClose render={CANCEL_CLOSE_BUTTON}>
              Cancel
            </SysthemeContextMenuClose>
          </SysthemeContextMenuFooter>
        </SysthemeContextMenuContent>
      </SysthemeContextMenu>

      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          Open controlled
        </Button>
        <Button
          type="button"
          size="xs"
          variant={disabled ? "secondary" : "outline"}
          aria-pressed={disabled}
          onClick={() => setDisabled((prev) => !prev)}
        >
          {disabled ? "Enable menu" : "Disable menu"}
        </Button>
        <Button
          type="button"
          size="xs"
          variant={coarseSurface === "drawer" ? "secondary" : "outline"}
          aria-pressed={coarseSurface === "drawer"}
          onClick={() => setCoarseSurface("drawer")}
        >
          Coarse: drawer
        </Button>
        <Button
          type="button"
          size="xs"
          variant={coarseSurface === "sheet" ? "secondary" : "outline"}
          aria-pressed={coarseSurface === "sheet"}
          onClick={() => setCoarseSurface("sheet")}
        >
          Coarse: sheet
        </Button>
        <Button
          type="button"
          size="xs"
          variant={visibility === "auto" ? "secondary" : "outline"}
          aria-pressed={visibility === "auto"}
          onClick={() => setVisibility("auto")}
        >
          Visibility: auto
        </Button>
        <Button
          type="button"
          size="xs"
          variant={visibility === "always" ? "secondary" : "outline"}
          aria-pressed={visibility === "always"}
          onClick={() => setVisibility("always")}
        >
          Visibility: always
        </Button>
        <Button
          type="button"
          size="xs"
          variant={visibility === "coarse" ? "secondary" : "outline"}
          aria-pressed={visibility === "coarse"}
          onClick={() => setVisibility("coarse")}
        >
          Visibility: coarse
        </Button>
      </div>

      <SysthemeContextMenu
        responsive={THREE_WAY_RESPONSIVE}
        coarseSurface="sheet"
        sheetSurface={actionSheetSheetSurface}
      >
        <SysthemeContextMenuTrigger>
          <Card size="sm" className="w-full">
            <CardHeader>
              <CardTitle>Invoice #2049 — Globex Inc</CardTitle>
              <CardDescription>
                Always-visible custom-rendered trigger opening a Sheet fallback.
              </CardDescription>
              <CardAction>
                <SysthemeContextMenuMobileTrigger
                  visibility="always"
                  render={CUSTOM_MOBILE_TRIGGER_BUTTON}
                >
                  Actions
                </SysthemeContextMenuMobileTrigger>
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline">coarseSurface: sheet</Badge>
                {archived ? <Badge variant="secondary">Archived</Badge> : null}
              </div>
            </CardContent>
          </Card>
        </SysthemeContextMenuTrigger>
        <SysthemeContextMenuContent>
          <SysthemeContextMenuHeader>
            <SysthemeContextMenuTitle>
              Invoice #2049 Actions
            </SysthemeContextMenuTitle>
            <SysthemeContextMenuDescription>
              Custom-rendered MobileTrigger with Sheet fallback.
            </SysthemeContextMenuDescription>
          </SysthemeContextMenuHeader>
          <SysthemeContextMenuGroup>
            <SysthemeContextMenuLabel>Row</SysthemeContextMenuLabel>
            <SysthemeContextMenuItem>
              <EyeIcon />
              Preview
            </SysthemeContextMenuItem>
            <SysthemeContextMenuCheckboxItem
              checked={archived}
              onCheckedChange={(next) => setArchived(next)}
            >
              <ArchiveIcon />
              Archive invoice
            </SysthemeContextMenuCheckboxItem>
          </SysthemeContextMenuGroup>
          <SysthemeContextMenuFooter>
            <SysthemeContextMenuClose render={CANCEL_CLOSE_BUTTON}>
              Cancel
            </SysthemeContextMenuClose>
          </SysthemeContextMenuFooter>
        </SysthemeContextMenuContent>
      </SysthemeContextMenu>
    </div>
  )
}
