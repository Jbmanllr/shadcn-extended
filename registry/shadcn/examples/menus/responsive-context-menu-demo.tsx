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
  type ResponsiveContextMenuActions,
  type ResponsiveContextMenuMobileTriggerVisibility,
} from "@/components/ui/responsive-context-menu"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "context-menu",
} as const

const CANCEL_CLOSE_BUTTON = <Button variant="outline" />
const CUSTOM_MOBILE_TRIGGER_BUTTON = <Button variant="outline" size="sm" />

export function ResponsiveContextMenuDemo() {
  const [pinned, setPinned] = useState(true)
  const [priority, setPriority] = useState("normal")
  const [open, setOpen] = useState(false)
  const [disabled, setDisabled] = useState(false)
  const [coarseSurface, setCoarseSurface] = useState<"drawer" | "sheet">(
    "drawer",
  )
  const [visibility, setVisibility] =
    useState<ResponsiveContextMenuMobileTriggerVisibility>("auto")
  const [archived, setArchived] = useState(false)
  const menuActionsRef = useRef<ResponsiveContextMenuActions | null>(null)

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <ResponsiveContextMenu
        responsive={THREE_WAY_RESPONSIVE}
        coarseSurface={coarseSurface}
        open={open}
        onOpenChange={(nextOpen) => setOpen(nextOpen)}
        disabled={disabled}
        actionsRef={menuActionsRef}
      >
        <ResponsiveContextMenuTrigger>
          <Card size="sm" className="w-full">
            <CardHeader>
              <CardTitle>Invoice #2048 — Acme Corp</CardTitle>
              <CardDescription>
                Right-click for actions, or tap the menu button on touch.
              </CardDescription>
              <CardAction>
                <ResponsiveContextMenuMobileTrigger visibility={visibility} />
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
            <Button
              type="button"
              variant="secondary"
              onClick={() => menuActionsRef.current?.close()}
            >
              Close via actionsRef
            </Button>
            <ResponsiveContextMenuClose render={CANCEL_CLOSE_BUTTON}>
              Cancel
            </ResponsiveContextMenuClose>
          </ResponsiveContextMenuFooter>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>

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

      <ResponsiveContextMenu
        responsive={THREE_WAY_RESPONSIVE}
        coarseSurface="sheet"
      >
        <ResponsiveContextMenuTrigger>
          <Card size="sm" className="w-full">
            <CardHeader>
              <CardTitle>Invoice #2049 — Globex Inc</CardTitle>
              <CardDescription>
                Always-visible custom-rendered trigger opening a Sheet fallback.
              </CardDescription>
              <CardAction>
                <ResponsiveContextMenuMobileTrigger
                  visibility="always"
                  render={CUSTOM_MOBILE_TRIGGER_BUTTON}
                >
                  Actions
                </ResponsiveContextMenuMobileTrigger>
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline">coarseSurface: sheet</Badge>
                {archived ? <Badge variant="secondary">Archived</Badge> : null}
              </div>
            </CardContent>
          </Card>
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuContent>
          <ResponsiveContextMenuHeader>
            <ResponsiveContextMenuTitle>
              Invoice #2049 Actions
            </ResponsiveContextMenuTitle>
            <ResponsiveContextMenuDescription>
              Custom-rendered MobileTrigger with Sheet fallback.
            </ResponsiveContextMenuDescription>
          </ResponsiveContextMenuHeader>
          <ResponsiveContextMenuGroup>
            <ResponsiveContextMenuLabel>Row</ResponsiveContextMenuLabel>
            <ResponsiveContextMenuItem>
              <EyeIcon />
              Preview
            </ResponsiveContextMenuItem>
            <ResponsiveContextMenuCheckboxItem
              checked={archived}
              onCheckedChange={(next) => setArchived(next)}
            >
              <ArchiveIcon />
              Archive invoice
            </ResponsiveContextMenuCheckboxItem>
          </ResponsiveContextMenuGroup>
          <ResponsiveContextMenuFooter>
            <ResponsiveContextMenuClose render={CANCEL_CLOSE_BUTTON}>
              Cancel
            </ResponsiveContextMenuClose>
          </ResponsiveContextMenuFooter>
        </ResponsiveContextMenuContent>
      </ResponsiveContextMenu>
    </div>
  )
}
