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
  AdaptiveContextMenu,
  AdaptiveContextMenuCheckboxItem,
  AdaptiveContextMenuClose,
  AdaptiveContextMenuContent,
  AdaptiveContextMenuDescription,
  AdaptiveContextMenuFooter,
  AdaptiveContextMenuGroup,
  AdaptiveContextMenuHeader,
  AdaptiveContextMenuItem,
  AdaptiveContextMenuLabel,
  AdaptiveContextMenuMobileTrigger,
  AdaptiveContextMenuRadioGroup,
  AdaptiveContextMenuRadioItem,
  AdaptiveContextMenuSeparator,
  AdaptiveContextMenuShortcut,
  AdaptiveContextMenuSub,
  AdaptiveContextMenuSubContent,
  AdaptiveContextMenuSubTrigger,
  AdaptiveContextMenuTitle,
  AdaptiveContextMenuTrigger,
  type AdaptiveContextMenuActions,
  type AdaptiveContextMenuMobileTriggerVisibility,
} from "@/components/ui/adaptive-context-menu"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "context-menu",
} as const

const CANCEL_CLOSE_BUTTON = <Button variant="outline" />
const CUSTOM_MOBILE_TRIGGER_BUTTON = <Button variant="outline" size="sm" />

export function AdaptiveContextMenuDemo() {
  const [pinned, setPinned] = useState(true)
  const [priority, setPriority] = useState("normal")
  const [open, setOpen] = useState(false)
  const [disabled, setDisabled] = useState(false)
  const [coarseSurface, setCoarseSurface] = useState<"drawer" | "sheet">(
    "drawer",
  )
  const [visibility, setVisibility] =
    useState<AdaptiveContextMenuMobileTriggerVisibility>("auto")
  const [archived, setArchived] = useState(false)
  const menuActionsRef = useRef<AdaptiveContextMenuActions | null>(null)

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <AdaptiveContextMenu
        responsive={THREE_WAY_RESPONSIVE}
        coarseSurface={coarseSurface}
        sheetSurface={actionSheetSheetSurface}
        open={open}
        onOpenChange={(nextOpen) => setOpen(nextOpen)}
        disabled={disabled}
        actionsRef={menuActionsRef}
      >
        <AdaptiveContextMenuTrigger>
          <Card size="sm" className="w-full">
            <CardHeader>
              <CardTitle>Invoice #2048 — Acme Corp</CardTitle>
              <CardDescription>
                Right-click for actions, or tap the menu button on touch.
              </CardDescription>
              <CardAction>
                <AdaptiveContextMenuMobileTrigger visibility={visibility} />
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
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent>
          <AdaptiveContextMenuHeader>
            <AdaptiveContextMenuTitle>
              Invoice #2048 Actions
            </AdaptiveContextMenuTitle>
            <AdaptiveContextMenuDescription>
              Edit, export, or update row preferences.
            </AdaptiveContextMenuDescription>
          </AdaptiveContextMenuHeader>
          <AdaptiveContextMenuGroup>
            <AdaptiveContextMenuLabel>Invoice</AdaptiveContextMenuLabel>
            <AdaptiveContextMenuItem>
              <PencilIcon />
              Rename
              <AdaptiveContextMenuShortcut>⌘R</AdaptiveContextMenuShortcut>
            </AdaptiveContextMenuItem>
            <AdaptiveContextMenuItem>
              <CopyIcon />
              Duplicate
              <AdaptiveContextMenuShortcut>⌘D</AdaptiveContextMenuShortcut>
            </AdaptiveContextMenuItem>
            <AdaptiveContextMenuSub>
              <AdaptiveContextMenuSubTrigger>
                <ShareIcon />
                Export
              </AdaptiveContextMenuSubTrigger>
              <AdaptiveContextMenuSubContent>
                <AdaptiveContextMenuGroup>
                  <AdaptiveContextMenuItem>
                    <CopyIcon />
                    Copy link
                  </AdaptiveContextMenuItem>
                  <AdaptiveContextMenuItem>
                    <DownloadIcon />
                    Download PDF
                  </AdaptiveContextMenuItem>
                </AdaptiveContextMenuGroup>
              </AdaptiveContextMenuSubContent>
            </AdaptiveContextMenuSub>
          </AdaptiveContextMenuGroup>
          <AdaptiveContextMenuSeparator />
          <AdaptiveContextMenuGroup>
            <AdaptiveContextMenuLabel>Preferences</AdaptiveContextMenuLabel>
            <AdaptiveContextMenuCheckboxItem
              checked={pinned}
              onCheckedChange={(next) => setPinned(next)}
            >
              Pin to top
            </AdaptiveContextMenuCheckboxItem>
          </AdaptiveContextMenuGroup>
          <AdaptiveContextMenuSeparator />
          <AdaptiveContextMenuGroup>
            <AdaptiveContextMenuLabel>Priority</AdaptiveContextMenuLabel>
            <AdaptiveContextMenuRadioGroup
              value={priority}
              onValueChange={(next) => setPriority(next)}
            >
              <AdaptiveContextMenuRadioItem value="low">
                Low
              </AdaptiveContextMenuRadioItem>
              <AdaptiveContextMenuRadioItem value="normal">
                Normal
              </AdaptiveContextMenuRadioItem>
              <AdaptiveContextMenuRadioItem value="urgent">
                Urgent
              </AdaptiveContextMenuRadioItem>
            </AdaptiveContextMenuRadioGroup>
          </AdaptiveContextMenuGroup>
          <AdaptiveContextMenuSeparator />
          <AdaptiveContextMenuGroup>
            <AdaptiveContextMenuItem variant="destructive">
              <Trash2Icon />
              Delete
              <AdaptiveContextMenuShortcut>⌫</AdaptiveContextMenuShortcut>
            </AdaptiveContextMenuItem>
          </AdaptiveContextMenuGroup>
          <AdaptiveContextMenuFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => menuActionsRef.current?.close()}
            >
              Close via actionsRef
            </Button>
            <AdaptiveContextMenuClose render={CANCEL_CLOSE_BUTTON}>
              Cancel
            </AdaptiveContextMenuClose>
          </AdaptiveContextMenuFooter>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>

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

      <AdaptiveContextMenu
        responsive={THREE_WAY_RESPONSIVE}
        coarseSurface="sheet"
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveContextMenuTrigger>
          <Card size="sm" className="w-full">
            <CardHeader>
              <CardTitle>Invoice #2049 — Globex Inc</CardTitle>
              <CardDescription>
                Always-visible custom-rendered trigger opening a Sheet fallback.
              </CardDescription>
              <CardAction>
                <AdaptiveContextMenuMobileTrigger
                  visibility="always"
                  render={CUSTOM_MOBILE_TRIGGER_BUTTON}
                >
                  Actions
                </AdaptiveContextMenuMobileTrigger>
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline">coarseSurface: sheet</Badge>
                {archived ? <Badge variant="secondary">Archived</Badge> : null}
              </div>
            </CardContent>
          </Card>
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuContent>
          <AdaptiveContextMenuHeader>
            <AdaptiveContextMenuTitle>
              Invoice #2049 Actions
            </AdaptiveContextMenuTitle>
            <AdaptiveContextMenuDescription>
              Custom-rendered MobileTrigger with Sheet fallback.
            </AdaptiveContextMenuDescription>
          </AdaptiveContextMenuHeader>
          <AdaptiveContextMenuGroup>
            <AdaptiveContextMenuLabel>Row</AdaptiveContextMenuLabel>
            <AdaptiveContextMenuItem>
              <EyeIcon />
              Preview
            </AdaptiveContextMenuItem>
            <AdaptiveContextMenuCheckboxItem
              checked={archived}
              onCheckedChange={(next) => setArchived(next)}
            >
              <ArchiveIcon />
              Archive invoice
            </AdaptiveContextMenuCheckboxItem>
          </AdaptiveContextMenuGroup>
          <AdaptiveContextMenuFooter>
            <AdaptiveContextMenuClose render={CANCEL_CLOSE_BUTTON}>
              Cancel
            </AdaptiveContextMenuClose>
          </AdaptiveContextMenuFooter>
        </AdaptiveContextMenuContent>
      </AdaptiveContextMenu>
    </div>
  )
}
