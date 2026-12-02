"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveMenubar,
  ResponsiveMenubarCheckboxItem,
  ResponsiveMenubarClose,
  ResponsiveMenubarContent,
  ResponsiveMenubarDescription,
  ResponsiveMenubarFooter,
  ResponsiveMenubarGroup,
  ResponsiveMenubarHeader,
  ResponsiveMenubarItem,
  ResponsiveMenubarLabel,
  ResponsiveMenubarMenu,
  ResponsiveMenubarRadioGroup,
  ResponsiveMenubarRadioItem,
  ResponsiveMenubarSeparator,
  ResponsiveMenubarShortcut,
  ResponsiveMenubarSub,
  ResponsiveMenubarSubContent,
  ResponsiveMenubarSubTrigger,
  ResponsiveMenubarTitle,
  ResponsiveMenubarTrigger,
} from "@/components/ui/responsive-menubar"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "menubar",
} as const

/**
 * Runnable demo showcasing 3-way `ResponsiveMenubar` adaptation across Action
 * Sheet Drawer (`< sm`), Action Sheet Sheet (`sm` to `< lg`), and `Menubar`
 * Native Surface (`>= lg`) with File/Edit/View application menus, checkboxes,
 * radio groups, nested submenus, CSS-gated shortcuts, and disabled items.
 */
export function ResponsiveMenubarDemo() {
  const [showBookmarksBar, setShowBookmarksBar] = useState(true)
  const [showFullUrls, setShowFullUrls] = useState(false)
  const [layout, setLayout] = useState("comfortable")

  return (
    <ResponsiveMenubar responsive={THREE_WAY_RESPONSIVE}>
      <ResponsiveMenubarHeader>
        <ResponsiveMenubarTitle>Application Menu</ResponsiveMenubarTitle>
        <ResponsiveMenubarDescription>
          File, edit, and view commands.
        </ResponsiveMenubarDescription>
      </ResponsiveMenubarHeader>

      <ResponsiveMenubarMenu>
        <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
        <ResponsiveMenubarContent>
          <ResponsiveMenubarGroup>
            <ResponsiveMenubarItem>
              New Tab
              <ResponsiveMenubarShortcut>⌘T</ResponsiveMenubarShortcut>
            </ResponsiveMenubarItem>
            <ResponsiveMenubarItem>
              New Window
              <ResponsiveMenubarShortcut>⌘N</ResponsiveMenubarShortcut>
            </ResponsiveMenubarItem>
            <ResponsiveMenubarItem disabled>
              New Incognito Window
            </ResponsiveMenubarItem>
          </ResponsiveMenubarGroup>
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarGroup>
            <ResponsiveMenubarSub>
              <ResponsiveMenubarSubTrigger>Share</ResponsiveMenubarSubTrigger>
              <ResponsiveMenubarSubContent>
                <ResponsiveMenubarGroup>
                  <ResponsiveMenubarItem>Email link</ResponsiveMenubarItem>
                  <ResponsiveMenubarItem>Messages</ResponsiveMenubarItem>
                  <ResponsiveMenubarItem>Notes</ResponsiveMenubarItem>
                </ResponsiveMenubarGroup>
              </ResponsiveMenubarSubContent>
            </ResponsiveMenubarSub>
          </ResponsiveMenubarGroup>
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarGroup>
            <ResponsiveMenubarItem>
              Print...
              <ResponsiveMenubarShortcut>⌘P</ResponsiveMenubarShortcut>
            </ResponsiveMenubarItem>
          </ResponsiveMenubarGroup>
        </ResponsiveMenubarContent>
      </ResponsiveMenubarMenu>

      <ResponsiveMenubarMenu>
        <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
        <ResponsiveMenubarContent>
          <ResponsiveMenubarGroup>
            <ResponsiveMenubarItem>
              Undo
              <ResponsiveMenubarShortcut>⌘Z</ResponsiveMenubarShortcut>
            </ResponsiveMenubarItem>
            <ResponsiveMenubarItem>
              Redo
              <ResponsiveMenubarShortcut>⇧⌘Z</ResponsiveMenubarShortcut>
            </ResponsiveMenubarItem>
          </ResponsiveMenubarGroup>
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarGroup>
            <ResponsiveMenubarSub>
              <ResponsiveMenubarSubTrigger>Find</ResponsiveMenubarSubTrigger>
              <ResponsiveMenubarSubContent>
                <ResponsiveMenubarGroup>
                  <ResponsiveMenubarItem>Search the web</ResponsiveMenubarItem>
                </ResponsiveMenubarGroup>
                <ResponsiveMenubarSeparator />
                <ResponsiveMenubarGroup>
                  <ResponsiveMenubarItem>Find...</ResponsiveMenubarItem>
                  <ResponsiveMenubarItem>Find Next</ResponsiveMenubarItem>
                  <ResponsiveMenubarItem>Find Previous</ResponsiveMenubarItem>
                </ResponsiveMenubarGroup>
              </ResponsiveMenubarSubContent>
            </ResponsiveMenubarSub>
          </ResponsiveMenubarGroup>
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarGroup>
            <ResponsiveMenubarItem>Cut</ResponsiveMenubarItem>
            <ResponsiveMenubarItem>Copy</ResponsiveMenubarItem>
            <ResponsiveMenubarItem>Paste</ResponsiveMenubarItem>
          </ResponsiveMenubarGroup>
        </ResponsiveMenubarContent>
      </ResponsiveMenubarMenu>

      <ResponsiveMenubarMenu>
        <ResponsiveMenubarTrigger>View</ResponsiveMenubarTrigger>
        <ResponsiveMenubarContent>
          <ResponsiveMenubarGroup>
            <ResponsiveMenubarCheckboxItem
              checked={showBookmarksBar}
              onCheckedChange={(next) => setShowBookmarksBar(next)}
            >
              Always Show Bookmarks Bar
            </ResponsiveMenubarCheckboxItem>
            <ResponsiveMenubarCheckboxItem
              checked={showFullUrls}
              onCheckedChange={(next) => setShowFullUrls(next)}
            >
              Always Show Full URLs
            </ResponsiveMenubarCheckboxItem>
          </ResponsiveMenubarGroup>
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarGroup>
            <ResponsiveMenubarItem inset>
              Reload
              <ResponsiveMenubarShortcut>⌘R</ResponsiveMenubarShortcut>
            </ResponsiveMenubarItem>
            <ResponsiveMenubarItem inset disabled>
              Force Reload
              <ResponsiveMenubarShortcut>⇧⌘R</ResponsiveMenubarShortcut>
            </ResponsiveMenubarItem>
          </ResponsiveMenubarGroup>
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarGroup>
            <ResponsiveMenubarLabel inset>Layout</ResponsiveMenubarLabel>
            <ResponsiveMenubarRadioGroup
              value={layout}
              onValueChange={(next) => setLayout(next)}
            >
              <ResponsiveMenubarRadioItem value="compact">
                Compact
              </ResponsiveMenubarRadioItem>
              <ResponsiveMenubarRadioItem value="comfortable">
                Comfortable
              </ResponsiveMenubarRadioItem>
              <ResponsiveMenubarRadioItem value="spacious">
                Spacious
              </ResponsiveMenubarRadioItem>
            </ResponsiveMenubarRadioGroup>
          </ResponsiveMenubarGroup>
        </ResponsiveMenubarContent>
      </ResponsiveMenubarMenu>

      <ResponsiveMenubarFooter>
        <ResponsiveMenubarClose render={<Button variant="outline" />}>
          Close
        </ResponsiveMenubarClose>
      </ResponsiveMenubarFooter>
    </ResponsiveMenubar>
  )
}
