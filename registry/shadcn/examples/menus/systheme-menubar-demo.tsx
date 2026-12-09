"use client"

import { useState } from "react"

import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { Button } from "@/components/ui/button"
import {
  SysthemeMenubar,
  SysthemeMenubarCheckboxItem,
  SysthemeMenubarClose,
  SysthemeMenubarContent,
  SysthemeMenubarDescription,
  SysthemeMenubarFooter,
  SysthemeMenubarGroup,
  SysthemeMenubarHeader,
  SysthemeMenubarItem,
  SysthemeMenubarLabel,
  SysthemeMenubarMenu,
  SysthemeMenubarMobileTrigger,
  SysthemeMenubarRadioGroup,
  SysthemeMenubarRadioItem,
  SysthemeMenubarSeparator,
  SysthemeMenubarShortcut,
  SysthemeMenubarSub,
  SysthemeMenubarSubContent,
  SysthemeMenubarSubTrigger,
  SysthemeMenubarTitle,
  SysthemeMenubarTrigger,
} from "@/components/ui/systheme-menubar"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "menubar",
} as const

export function SysthemeMenubarDemo() {
  const [showBookmarksBar, setShowBookmarksBar] = useState(true)
  const [showFullUrls, setShowFullUrls] = useState(false)
  const [layout, setLayout] = useState("comfortable")

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Default mobile trigger with adapted Header, Description, and Footer
          chrome
        </p>
        <SysthemeMenubar
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={actionSheetSheetSurface}
        >
          <SysthemeMenubarHeader>
            <SysthemeMenubarTitle>Application Menu</SysthemeMenubarTitle>
            <SysthemeMenubarDescription>
              File, edit, and view commands.
            </SysthemeMenubarDescription>
          </SysthemeMenubarHeader>

          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>File</SysthemeMenubarTrigger>
            <SysthemeMenubarContent side="bottom" className="lg:w-56">
              <SysthemeMenubarGroup>
                <SysthemeMenubarItem>
                  New Tab
                  <SysthemeMenubarShortcut>⌘T</SysthemeMenubarShortcut>
                </SysthemeMenubarItem>
                <SysthemeMenubarItem>
                  New Window
                  <SysthemeMenubarShortcut>⌘N</SysthemeMenubarShortcut>
                </SysthemeMenubarItem>
                <SysthemeMenubarItem disabled>
                  New Incognito Window
                </SysthemeMenubarItem>
              </SysthemeMenubarGroup>
              <SysthemeMenubarSeparator />
              <SysthemeMenubarGroup>
                <SysthemeMenubarSub>
                  <SysthemeMenubarSubTrigger>Share</SysthemeMenubarSubTrigger>
                  <SysthemeMenubarSubContent>
                    <SysthemeMenubarGroup>
                      <SysthemeMenubarItem>Email link</SysthemeMenubarItem>
                      <SysthemeMenubarItem>Messages</SysthemeMenubarItem>
                      <SysthemeMenubarItem>Notes</SysthemeMenubarItem>
                    </SysthemeMenubarGroup>
                  </SysthemeMenubarSubContent>
                </SysthemeMenubarSub>
              </SysthemeMenubarGroup>
              <SysthemeMenubarSeparator />
              <SysthemeMenubarGroup>
                <SysthemeMenubarItem>
                  Print…
                  <SysthemeMenubarShortcut>⌘P</SysthemeMenubarShortcut>
                </SysthemeMenubarItem>
              </SysthemeMenubarGroup>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>

          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>Edit</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarGroup>
                <SysthemeMenubarItem>
                  Undo
                  <SysthemeMenubarShortcut>⌘Z</SysthemeMenubarShortcut>
                </SysthemeMenubarItem>
                <SysthemeMenubarItem>
                  Redo
                  <SysthemeMenubarShortcut>⇧⌘Z</SysthemeMenubarShortcut>
                </SysthemeMenubarItem>
              </SysthemeMenubarGroup>
              <SysthemeMenubarSeparator />
              <SysthemeMenubarGroup>
                <SysthemeMenubarSub>
                  <SysthemeMenubarSubTrigger>Find</SysthemeMenubarSubTrigger>
                  <SysthemeMenubarSubContent>
                    <SysthemeMenubarGroup>
                      <SysthemeMenubarItem>Search the web</SysthemeMenubarItem>
                    </SysthemeMenubarGroup>
                    <SysthemeMenubarSeparator />
                    <SysthemeMenubarGroup>
                      <SysthemeMenubarItem>Find…</SysthemeMenubarItem>
                      <SysthemeMenubarItem>Find Next</SysthemeMenubarItem>
                      <SysthemeMenubarItem>Find Previous</SysthemeMenubarItem>
                    </SysthemeMenubarGroup>
                  </SysthemeMenubarSubContent>
                </SysthemeMenubarSub>
              </SysthemeMenubarGroup>
              <SysthemeMenubarSeparator />
              <SysthemeMenubarGroup>
                <SysthemeMenubarItem>Cut</SysthemeMenubarItem>
                <SysthemeMenubarItem>Copy</SysthemeMenubarItem>
                <SysthemeMenubarItem>Paste</SysthemeMenubarItem>
              </SysthemeMenubarGroup>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>

          <SysthemeMenubarMenu>
            <SysthemeMenubarTrigger>View</SysthemeMenubarTrigger>
            <SysthemeMenubarContent>
              <SysthemeMenubarGroup>
                <SysthemeMenubarCheckboxItem
                  checked={showBookmarksBar}
                  onCheckedChange={(next) => setShowBookmarksBar(next)}
                >
                  Always Show Bookmarks Bar
                </SysthemeMenubarCheckboxItem>
                <SysthemeMenubarCheckboxItem
                  checked={showFullUrls}
                  onCheckedChange={(next) => setShowFullUrls(next)}
                >
                  Always Show Full URLs
                </SysthemeMenubarCheckboxItem>
              </SysthemeMenubarGroup>
              <SysthemeMenubarSeparator />
              <SysthemeMenubarGroup>
                <SysthemeMenubarItem inset>
                  Reload
                  <SysthemeMenubarShortcut>⌘R</SysthemeMenubarShortcut>
                </SysthemeMenubarItem>
                <SysthemeMenubarItem inset disabled>
                  Force Reload
                  <SysthemeMenubarShortcut>⇧⌘R</SysthemeMenubarShortcut>
                </SysthemeMenubarItem>
              </SysthemeMenubarGroup>
              <SysthemeMenubarSeparator />
              <SysthemeMenubarGroup>
                <SysthemeMenubarLabel inset>Layout</SysthemeMenubarLabel>
                <SysthemeMenubarRadioGroup
                  value={layout}
                  onValueChange={(next) => setLayout(next)}
                >
                  <SysthemeMenubarRadioItem value="compact">
                    Compact
                  </SysthemeMenubarRadioItem>
                  <SysthemeMenubarRadioItem value="comfortable">
                    Comfortable
                  </SysthemeMenubarRadioItem>
                  <SysthemeMenubarRadioItem value="spacious">
                    Spacious
                  </SysthemeMenubarRadioItem>
                </SysthemeMenubarRadioGroup>
              </SysthemeMenubarGroup>
            </SysthemeMenubarContent>
          </SysthemeMenubarMenu>

          <SysthemeMenubarFooter>
            <SysthemeMenubarClose render={<Button variant="outline" />}>
              Close
            </SysthemeMenubarClose>
          </SysthemeMenubarFooter>
        </SysthemeMenubar>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            Custom mobile trigger
          </p>
          <SysthemeMenubar
            responsive={THREE_WAY_RESPONSIVE}
            sheetSurface={actionSheetSheetSurface}
          >
            <SysthemeMenubarMobileTrigger
              render={<Button variant="secondary" size="sm" />}
            >
              Workspace Commands
            </SysthemeMenubarMobileTrigger>
            <SysthemeMenubarHeader>
              <SysthemeMenubarTitle>Workspace Commands</SysthemeMenubarTitle>
              <SysthemeMenubarDescription>
                Quick tools and help shortcuts.
              </SysthemeMenubarDescription>
            </SysthemeMenubarHeader>
            <SysthemeMenubarMenu>
              <SysthemeMenubarTrigger>Tools</SysthemeMenubarTrigger>
              <SysthemeMenubarContent>
                <SysthemeMenubarItem>Command Palette</SysthemeMenubarItem>
                <SysthemeMenubarItem>Inspect Layout</SysthemeMenubarItem>
              </SysthemeMenubarContent>
            </SysthemeMenubarMenu>
            <SysthemeMenubarMenu>
              <SysthemeMenubarTrigger>Help</SysthemeMenubarTrigger>
              <SysthemeMenubarContent>
                <SysthemeMenubarItem>Keyboard Shortcuts</SysthemeMenubarItem>
                <SysthemeMenubarItem>Release Notes</SysthemeMenubarItem>
              </SysthemeMenubarContent>
            </SysthemeMenubarMenu>
            <SysthemeMenubarFooter>
              <SysthemeMenubarClose render={<Button variant="outline" />}>
                Done
              </SysthemeMenubarClose>
            </SysthemeMenubarFooter>
          </SysthemeMenubar>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            Icon-only trigger (<code>menuLabel=&quot;&quot;</code>)
          </p>
          <SysthemeMenubar
            responsive={THREE_WAY_RESPONSIVE}
            sheetSurface={actionSheetSheetSurface}
            menuLabel=""
            aria-label="Quick actions"
          >
            <SysthemeMenubarHeader>
              <SysthemeMenubarTitle>Quick Actions</SysthemeMenubarTitle>
            </SysthemeMenubarHeader>
            <SysthemeMenubarMenu>
              <SysthemeMenubarTrigger>Actions</SysthemeMenubarTrigger>
              <SysthemeMenubarContent>
                <SysthemeMenubarItem>Duplicate</SysthemeMenubarItem>
                <SysthemeMenubarItem>Export…</SysthemeMenubarItem>
              </SysthemeMenubarContent>
            </SysthemeMenubarMenu>
          </SysthemeMenubar>
        </div>
      </div>
    </div>
  )
}
