import {
  ChevronDownIcon,
  CopyIcon,
  DownloadIcon,
  LogOutIcon,
  MailIcon,
  MousePointerClickIcon,
  RotateCcwIcon,
  SettingsIcon,
  ShareIcon,
  Trash2Icon,
  UserIcon,
  UserPlusIcon,
} from "lucide-react"
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useRef,
  useState,
} from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from "@/components/ui/menubar"

import {
  ExtendedDemoCanvas,
  FamilySection,
  FamilyShowcaseCard,
} from "../family-section"

function StockContextMenuDemo() {
  const [showGrid, setShowGrid] = useState(true)
  const [showRulers, setShowRulers] = useState(false)
  const [zoom, setZoom] = useState("100%")
  const [lastAction, setLastAction] = useState("Ready")
  const triggerRef = useRef<HTMLDivElement | null>(null)

  const openContextMenuAtTrigger = (target: HTMLElement | null) => {
    if (!target) {
      return
    }
    const rect = target.getBoundingClientRect()
    target.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
      }),
    )
  }

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === "ContextMenu" ||
      (event.shiftKey && event.key === "F10")
    ) {
      event.preventDefault()
      openContextMenuAtTrigger(event.currentTarget)
    }
  }

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <ContextMenu>
        <ContextMenuTrigger
          ref={triggerRef}
          tabIndex={0}
          onKeyDown={handleTriggerKeyDown}
          aria-label="Canvas context menu surface. Right-click or press Shift+F10 to open actions."
          className="flex h-36 w-full max-w-sm flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card px-4 text-center text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <MousePointerClickIcon
            aria-hidden="true"
            className="size-5 text-muted-foreground"
          />
          <span className="font-medium">
            Right-click or press Shift+F10 inside this frame
          </span>
          <span className="text-xs text-muted-foreground">
            Includes submenus, checkboxes, and radio zoom levels
          </span>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-52">
          <ContextMenuGroup>
            <ContextMenuLabel>Canvas</ContextMenuLabel>
            <ContextMenuItem onClick={() => setLastAction("Duplicated frame")}>
              <CopyIcon aria-hidden="true" />
              Duplicate frame
              <ContextMenuShortcut>⌘D</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuSub>
              <ContextMenuSubTrigger>
                <ShareIcon aria-hidden="true" />
                Export as
              </ContextMenuSubTrigger>
              <ContextMenuSubContent className="w-44">
                <ContextMenuGroup>
                  <ContextMenuItem
                    onClick={() => setLastAction("Exported SVG")}
                  >
                    <DownloadIcon aria-hidden="true" />
                    SVG vector
                  </ContextMenuItem>
                  <ContextMenuItem
                    onClick={() => setLastAction("Exported PNG @2x")}
                  >
                    <DownloadIcon aria-hidden="true" />
                    PNG @2x
                  </ContextMenuItem>
                </ContextMenuGroup>
              </ContextMenuSubContent>
            </ContextMenuSub>
          </ContextMenuGroup>

          <ContextMenuSeparator />

          <ContextMenuGroup>
            <ContextMenuLabel>Guides</ContextMenuLabel>
            <ContextMenuCheckboxItem
              checked={showGrid}
              onCheckedChange={(checked) => {
                setShowGrid(checked)
                setLastAction(checked ? "Grid enabled" : "Grid hidden")
              }}
            >
              Show layout grid
            </ContextMenuCheckboxItem>
            <ContextMenuCheckboxItem
              checked={showRulers}
              onCheckedChange={(checked) => {
                setShowRulers(checked)
                setLastAction(checked ? "Rulers enabled" : "Rulers hidden")
              }}
            >
              Show rulers
            </ContextMenuCheckboxItem>
          </ContextMenuGroup>

          <ContextMenuSeparator />

          <ContextMenuGroup>
            <ContextMenuLabel>Zoom</ContextMenuLabel>
            <ContextMenuRadioGroup
              value={zoom}
              onValueChange={(nextZoom) => {
                setZoom(nextZoom)
                setLastAction(`Zoom ${nextZoom}`)
              }}
            >
              <ContextMenuRadioItem value="75%">75%</ContextMenuRadioItem>
              <ContextMenuRadioItem value="100%">100%</ContextMenuRadioItem>
              <ContextMenuRadioItem value="125%">125%</ContextMenuRadioItem>
            </ContextMenuRadioGroup>
          </ContextMenuGroup>

          <ContextMenuSeparator />

          <ContextMenuGroup>
            <ContextMenuItem
              variant="destructive"
              onClick={() => {
                setShowGrid(true)
                setShowRulers(false)
                setZoom("100%")
                setLastAction("Reset canvas view")
              }}
            >
              <RotateCcwIcon aria-hidden="true" />
              Reset view
            </ContextMenuItem>
          </ContextMenuGroup>
        </ContextMenuContent>
      </ContextMenu>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => openContextMenuAtTrigger(triggerRef.current)}
      >
        Open canvas actions
      </Button>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <Badge variant="outline">Zoom: {zoom}</Badge>
        <Badge variant="secondary">{showGrid ? "Grid On" : "Grid Off"}</Badge>
        <Badge variant="outline">{lastAction}</Badge>
      </div>
    </div>
  )
}

function StockDropdownMenuDemo() {
  const [showStatusBar, setShowStatusBar] = useState(true)
  const [showActivity, setShowActivity] = useState(false)
  const [density, setDensity] = useState("default")
  const [lastAction, setLastAction] = useState("Ready")

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          Workspace Menu
          <ChevronDownIcon data-icon="inline-end" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto min-w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Workspace</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => setLastAction("Opened Profile")}>
              <UserIcon aria-hidden="true" />
              Profile
              <DropdownMenuShortcut>⇧⌘P</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setLastAction("Opened Settings")}>
              <SettingsIcon aria-hidden="true" />
              Settings
              <DropdownMenuShortcut>⌘,</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <UserPlusIcon aria-hidden="true" />
                Invite collaborators
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-auto min-w-44">
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    onClick={() => setLastAction("Copied invite link")}
                  >
                    <CopyIcon aria-hidden="true" />
                    Copy invite link
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setLastAction("Sent email invite")}
                  >
                    <MailIcon aria-hidden="true" />
                    Send email invite
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuGroup>

          <DropdownMenuSeparator />

          <DropdownMenuGroup>
            <DropdownMenuLabel>Panels</DropdownMenuLabel>
            <DropdownMenuCheckboxItem
              checked={showStatusBar}
              onCheckedChange={(checked) => {
                setShowStatusBar(checked)
                setLastAction(
                  checked ? "Status bar shown" : "Status bar hidden",
                )
              }}
            >
              Status bar
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={showActivity}
              onCheckedChange={(checked) => {
                setShowActivity(checked)
                setLastAction(checked ? "Activity shown" : "Activity hidden")
              }}
            >
              Activity feed
            </DropdownMenuCheckboxItem>
          </DropdownMenuGroup>

          <DropdownMenuSeparator />

          <DropdownMenuGroup>
            <DropdownMenuLabel>Density</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={density}
              onValueChange={(nextDensity) => {
                setDensity(nextDensity)
                setLastAction(`Density: ${nextDensity}`)
              }}
            >
              <DropdownMenuRadioItem value="compact">
                Compact
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="default">
                Default
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="comfortable">
                Comfortable
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>

          <DropdownMenuSeparator />

          <DropdownMenuGroup>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setLastAction("Signed out")}
            >
              <LogOutIcon aria-hidden="true" />
              Sign out
              <DropdownMenuShortcut>⇧⌘Q</DropdownMenuShortcut>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <Badge variant="outline">Density: {density}</Badge>
        <Badge variant="secondary">
          {showStatusBar ? "Status Bar On" : "Status Bar Off"}
        </Badge>
        <Badge variant="outline">{lastAction}</Badge>
      </div>
    </div>
  )
}

function StockMenubarDemo() {
  const [showToolbar, setShowToolbar] = useState(true)
  const [showMinimap, setShowMinimap] = useState(false)
  const [scale, setScale] = useState("balanced")
  const [lastCommand, setLastCommand] = useState("No command yet")

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <Menubar>
        <MenubarMenu>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent className="w-auto min-w-48">
            <MenubarGroup>
              <MenubarItem onClick={() => setLastCommand("New Document")}>
                New Document
                <MenubarShortcut>⌘N</MenubarShortcut>
              </MenubarItem>
              <MenubarItem onClick={() => setLastCommand("New Window")}>
                New Window
                <MenubarShortcut>⇧⌘N</MenubarShortcut>
              </MenubarItem>
              <MenubarItem disabled>New Private Window</MenubarItem>
            </MenubarGroup>
            <MenubarSeparator />
            <MenubarGroup>
              <MenubarSub>
                <MenubarSubTrigger>Share</MenubarSubTrigger>
                <MenubarSubContent className="w-auto min-w-40">
                  <MenubarGroup>
                    <MenubarItem onClick={() => setLastCommand("Shared Link")}>
                      Copy link
                    </MenubarItem>
                    <MenubarItem
                      onClick={() => setLastCommand("Exported Markdown")}
                    >
                      Export Markdown
                    </MenubarItem>
                    <MenubarItem onClick={() => setLastCommand("Exported PDF")}>
                      Export PDF
                    </MenubarItem>
                  </MenubarGroup>
                </MenubarSubContent>
              </MenubarSub>
            </MenubarGroup>
            <MenubarSeparator />
            <MenubarGroup>
              <MenubarItem onClick={() => setLastCommand("Print")}>
                Print…
                <MenubarShortcut>⌘P</MenubarShortcut>
              </MenubarItem>
            </MenubarGroup>
          </MenubarContent>
        </MenubarMenu>

        <MenubarMenu>
          <MenubarTrigger>Edit</MenubarTrigger>
          <MenubarContent className="w-auto min-w-48">
            <MenubarGroup>
              <MenubarItem onClick={() => setLastCommand("Undo")}>
                Undo
                <MenubarShortcut>⌘Z</MenubarShortcut>
              </MenubarItem>
              <MenubarItem onClick={() => setLastCommand("Redo")}>
                Redo
                <MenubarShortcut>⇧⌘Z</MenubarShortcut>
              </MenubarItem>
            </MenubarGroup>
            <MenubarSeparator />
            <MenubarGroup>
              <MenubarSub>
                <MenubarSubTrigger>Find</MenubarSubTrigger>
                <MenubarSubContent className="w-auto min-w-40">
                  <MenubarGroup>
                    <MenubarItem onClick={() => setLastCommand("Find…")}>
                      Find…
                    </MenubarItem>
                    <MenubarItem onClick={() => setLastCommand("Find Next")}>
                      Find Next
                    </MenubarItem>
                    <MenubarItem
                      onClick={() => setLastCommand("Find Previous")}
                    >
                      Find Previous
                    </MenubarItem>
                  </MenubarGroup>
                </MenubarSubContent>
              </MenubarSub>
            </MenubarGroup>
            <MenubarSeparator />
            <MenubarGroup>
              <MenubarItem onClick={() => setLastCommand("Cut")}>
                Cut
              </MenubarItem>
              <MenubarItem onClick={() => setLastCommand("Copy")}>
                Copy
              </MenubarItem>
              <MenubarItem onClick={() => setLastCommand("Paste")}>
                Paste
              </MenubarItem>
              <MenubarItem
                variant="destructive"
                onClick={() => setLastCommand("Clear Selection")}
              >
                <Trash2Icon aria-hidden="true" />
                Clear selection
              </MenubarItem>
            </MenubarGroup>
          </MenubarContent>
        </MenubarMenu>

        <MenubarMenu>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent className="w-auto min-w-52">
            <MenubarGroup>
              <MenubarCheckboxItem
                checked={showToolbar}
                onCheckedChange={(checked) => {
                  setShowToolbar(checked)
                  setLastCommand(checked ? "Toolbar shown" : "Toolbar hidden")
                }}
              >
                Always show toolbar
              </MenubarCheckboxItem>
              <MenubarCheckboxItem
                checked={showMinimap}
                onCheckedChange={(checked) => {
                  setShowMinimap(checked)
                  setLastCommand(checked ? "Minimap shown" : "Minimap hidden")
                }}
              >
                Show minimap
              </MenubarCheckboxItem>
            </MenubarGroup>
            <MenubarSeparator />
            <MenubarGroup>
              <MenubarLabel inset>Theme Scale</MenubarLabel>
              <MenubarRadioGroup
                value={scale}
                onValueChange={(nextScale) => {
                  setScale(nextScale)
                  setLastCommand(`Scale: ${nextScale}`)
                }}
              >
                <MenubarRadioItem value="compact">Compact</MenubarRadioItem>
                <MenubarRadioItem value="balanced">Balanced</MenubarRadioItem>
                <MenubarRadioItem value="relaxed">Relaxed</MenubarRadioItem>
              </MenubarRadioGroup>
            </MenubarGroup>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <Badge variant="outline">Last: {lastCommand}</Badge>
        <Badge variant="secondary">Scale: {scale}</Badge>
        <Badge variant="outline">
          Toolbar: {showToolbar ? "On" : "Off"} · Minimap:{" "}
          {showMinimap ? "On" : "Off"}
        </Badge>
      </div>
    </div>
  )
}

export default function MenusFamilyPage() {
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <FamilySection
        id="extended"
        title="Extended Components"
        count={1}
        description="Polymorphic MenuList composes a single Menu* subtree with unmodified stock DropdownMenu, ContextMenu, or Menubar on desktop and touch-safe Drawer, Sheet, or Dialog overlays via Adaptive."
      >
        <FamilyShowcaseCard slug="menu-list" fullWidth>
          <ExtendedDemoCanvas
            name="menu-list"
            className="flex-col items-stretch"
          />
          <p className="mt-3 text-xs text-muted-foreground">
            Compose one shared <code>MenuItem</code> / <code>MenuSub</code>{" "}
            subtree inside stock <code>DropdownMenu</code>,{" "}
            <code>ContextMenu</code>, or <code>Menubar</code> on desktop and
            inside <code>MenuList</code> within <code>Drawer</code>,{" "}
            <code>Sheet</code>, or <code>Dialog</code> using{" "}
            <code>Adaptive</code>.
          </p>
        </FamilyShowcaseCard>
      </FamilySection>

      <FamilySection
        id="stock"
        title="Stock shadcn/ui Components"
        count={3}
        description="Official @shadcn Base UI menu primitives rendered live with groups, checkboxes, radios, and nested submenus."
      >
        <FamilyShowcaseCard slug="context-menu">
          <StockContextMenuDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="dropdown-menu">
          <StockDropdownMenuDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="menubar" fullWidth>
          <StockMenubarDemo />
        </FamilyShowcaseCard>
      </FamilySection>
    </div>
  )
}
