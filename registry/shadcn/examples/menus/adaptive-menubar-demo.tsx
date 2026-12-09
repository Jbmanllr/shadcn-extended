"use client"

import { useState } from "react"

import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { Button } from "@/components/ui/button"
import {
  AdaptiveMenubar,
  AdaptiveMenubarCheckboxItem,
  AdaptiveMenubarClose,
  AdaptiveMenubarContent,
  AdaptiveMenubarDescription,
  AdaptiveMenubarFooter,
  AdaptiveMenubarGroup,
  AdaptiveMenubarHeader,
  AdaptiveMenubarItem,
  AdaptiveMenubarLabel,
  AdaptiveMenubarMenu,
  AdaptiveMenubarMobileTrigger,
  AdaptiveMenubarRadioGroup,
  AdaptiveMenubarRadioItem,
  AdaptiveMenubarSeparator,
  AdaptiveMenubarShortcut,
  AdaptiveMenubarSub,
  AdaptiveMenubarSubContent,
  AdaptiveMenubarSubTrigger,
  AdaptiveMenubarTitle,
  AdaptiveMenubarTrigger,
} from "@/components/ui/adaptive-menubar"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "menubar",
} as const

export function AdaptiveMenubarDemo() {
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
        <AdaptiveMenubar
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveMenubarHeader>
            <AdaptiveMenubarTitle>Application Menu</AdaptiveMenubarTitle>
            <AdaptiveMenubarDescription>
              File, edit, and view commands.
            </AdaptiveMenubarDescription>
          </AdaptiveMenubarHeader>

          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>File</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent side="bottom" className="lg:w-56">
              <AdaptiveMenubarGroup>
                <AdaptiveMenubarItem>
                  New Tab
                  <AdaptiveMenubarShortcut>⌘T</AdaptiveMenubarShortcut>
                </AdaptiveMenubarItem>
                <AdaptiveMenubarItem>
                  New Window
                  <AdaptiveMenubarShortcut>⌘N</AdaptiveMenubarShortcut>
                </AdaptiveMenubarItem>
                <AdaptiveMenubarItem disabled>
                  New Incognito Window
                </AdaptiveMenubarItem>
              </AdaptiveMenubarGroup>
              <AdaptiveMenubarSeparator />
              <AdaptiveMenubarGroup>
                <AdaptiveMenubarSub>
                  <AdaptiveMenubarSubTrigger>Share</AdaptiveMenubarSubTrigger>
                  <AdaptiveMenubarSubContent>
                    <AdaptiveMenubarGroup>
                      <AdaptiveMenubarItem>Email link</AdaptiveMenubarItem>
                      <AdaptiveMenubarItem>Messages</AdaptiveMenubarItem>
                      <AdaptiveMenubarItem>Notes</AdaptiveMenubarItem>
                    </AdaptiveMenubarGroup>
                  </AdaptiveMenubarSubContent>
                </AdaptiveMenubarSub>
              </AdaptiveMenubarGroup>
              <AdaptiveMenubarSeparator />
              <AdaptiveMenubarGroup>
                <AdaptiveMenubarItem>
                  Print…
                  <AdaptiveMenubarShortcut>⌘P</AdaptiveMenubarShortcut>
                </AdaptiveMenubarItem>
              </AdaptiveMenubarGroup>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>

          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>Edit</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarGroup>
                <AdaptiveMenubarItem>
                  Undo
                  <AdaptiveMenubarShortcut>⌘Z</AdaptiveMenubarShortcut>
                </AdaptiveMenubarItem>
                <AdaptiveMenubarItem>
                  Redo
                  <AdaptiveMenubarShortcut>⇧⌘Z</AdaptiveMenubarShortcut>
                </AdaptiveMenubarItem>
              </AdaptiveMenubarGroup>
              <AdaptiveMenubarSeparator />
              <AdaptiveMenubarGroup>
                <AdaptiveMenubarSub>
                  <AdaptiveMenubarSubTrigger>Find</AdaptiveMenubarSubTrigger>
                  <AdaptiveMenubarSubContent>
                    <AdaptiveMenubarGroup>
                      <AdaptiveMenubarItem>Search the web</AdaptiveMenubarItem>
                    </AdaptiveMenubarGroup>
                    <AdaptiveMenubarSeparator />
                    <AdaptiveMenubarGroup>
                      <AdaptiveMenubarItem>Find…</AdaptiveMenubarItem>
                      <AdaptiveMenubarItem>Find Next</AdaptiveMenubarItem>
                      <AdaptiveMenubarItem>Find Previous</AdaptiveMenubarItem>
                    </AdaptiveMenubarGroup>
                  </AdaptiveMenubarSubContent>
                </AdaptiveMenubarSub>
              </AdaptiveMenubarGroup>
              <AdaptiveMenubarSeparator />
              <AdaptiveMenubarGroup>
                <AdaptiveMenubarItem>Cut</AdaptiveMenubarItem>
                <AdaptiveMenubarItem>Copy</AdaptiveMenubarItem>
                <AdaptiveMenubarItem>Paste</AdaptiveMenubarItem>
              </AdaptiveMenubarGroup>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>

          <AdaptiveMenubarMenu>
            <AdaptiveMenubarTrigger>View</AdaptiveMenubarTrigger>
            <AdaptiveMenubarContent>
              <AdaptiveMenubarGroup>
                <AdaptiveMenubarCheckboxItem
                  checked={showBookmarksBar}
                  onCheckedChange={(next) => setShowBookmarksBar(next)}
                >
                  Always Show Bookmarks Bar
                </AdaptiveMenubarCheckboxItem>
                <AdaptiveMenubarCheckboxItem
                  checked={showFullUrls}
                  onCheckedChange={(next) => setShowFullUrls(next)}
                >
                  Always Show Full URLs
                </AdaptiveMenubarCheckboxItem>
              </AdaptiveMenubarGroup>
              <AdaptiveMenubarSeparator />
              <AdaptiveMenubarGroup>
                <AdaptiveMenubarItem inset>
                  Reload
                  <AdaptiveMenubarShortcut>⌘R</AdaptiveMenubarShortcut>
                </AdaptiveMenubarItem>
                <AdaptiveMenubarItem inset disabled>
                  Force Reload
                  <AdaptiveMenubarShortcut>⇧⌘R</AdaptiveMenubarShortcut>
                </AdaptiveMenubarItem>
              </AdaptiveMenubarGroup>
              <AdaptiveMenubarSeparator />
              <AdaptiveMenubarGroup>
                <AdaptiveMenubarLabel inset>Layout</AdaptiveMenubarLabel>
                <AdaptiveMenubarRadioGroup
                  value={layout}
                  onValueChange={(next) => setLayout(next)}
                >
                  <AdaptiveMenubarRadioItem value="compact">
                    Compact
                  </AdaptiveMenubarRadioItem>
                  <AdaptiveMenubarRadioItem value="comfortable">
                    Comfortable
                  </AdaptiveMenubarRadioItem>
                  <AdaptiveMenubarRadioItem value="spacious">
                    Spacious
                  </AdaptiveMenubarRadioItem>
                </AdaptiveMenubarRadioGroup>
              </AdaptiveMenubarGroup>
            </AdaptiveMenubarContent>
          </AdaptiveMenubarMenu>

          <AdaptiveMenubarFooter>
            <AdaptiveMenubarClose render={<Button variant="outline" />}>
              Close
            </AdaptiveMenubarClose>
          </AdaptiveMenubarFooter>
        </AdaptiveMenubar>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            Custom mobile trigger
          </p>
          <AdaptiveMenubar
            responsive={THREE_WAY_RESPONSIVE}
            sheetSurface={actionSheetSheetSurface}
          >
            <AdaptiveMenubarMobileTrigger
              render={<Button variant="secondary" size="sm" />}
            >
              Workspace Commands
            </AdaptiveMenubarMobileTrigger>
            <AdaptiveMenubarHeader>
              <AdaptiveMenubarTitle>Workspace Commands</AdaptiveMenubarTitle>
              <AdaptiveMenubarDescription>
                Quick tools and help shortcuts.
              </AdaptiveMenubarDescription>
            </AdaptiveMenubarHeader>
            <AdaptiveMenubarMenu>
              <AdaptiveMenubarTrigger>Tools</AdaptiveMenubarTrigger>
              <AdaptiveMenubarContent>
                <AdaptiveMenubarItem>Command Palette</AdaptiveMenubarItem>
                <AdaptiveMenubarItem>Inspect Layout</AdaptiveMenubarItem>
              </AdaptiveMenubarContent>
            </AdaptiveMenubarMenu>
            <AdaptiveMenubarMenu>
              <AdaptiveMenubarTrigger>Help</AdaptiveMenubarTrigger>
              <AdaptiveMenubarContent>
                <AdaptiveMenubarItem>Keyboard Shortcuts</AdaptiveMenubarItem>
                <AdaptiveMenubarItem>Release Notes</AdaptiveMenubarItem>
              </AdaptiveMenubarContent>
            </AdaptiveMenubarMenu>
            <AdaptiveMenubarFooter>
              <AdaptiveMenubarClose render={<Button variant="outline" />}>
                Done
              </AdaptiveMenubarClose>
            </AdaptiveMenubarFooter>
          </AdaptiveMenubar>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            Icon-only trigger (<code>menuLabel=&quot;&quot;</code>)
          </p>
          <AdaptiveMenubar
            responsive={THREE_WAY_RESPONSIVE}
            sheetSurface={actionSheetSheetSurface}
            menuLabel=""
            aria-label="Quick actions"
          >
            <AdaptiveMenubarHeader>
              <AdaptiveMenubarTitle>Quick Actions</AdaptiveMenubarTitle>
            </AdaptiveMenubarHeader>
            <AdaptiveMenubarMenu>
              <AdaptiveMenubarTrigger>Actions</AdaptiveMenubarTrigger>
              <AdaptiveMenubarContent>
                <AdaptiveMenubarItem>Duplicate</AdaptiveMenubarItem>
                <AdaptiveMenubarItem>Export…</AdaptiveMenubarItem>
              </AdaptiveMenubarContent>
            </AdaptiveMenubarMenu>
          </AdaptiveMenubar>
        </div>
      </div>
    </div>
  )
}
