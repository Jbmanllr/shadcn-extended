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
    <ResponsiveMenubar
      responsive={{ base: "drawer", sm: "sheet", lg: "menubar" }}
    >
      <ResponsiveMenubarHeader>
        <ResponsiveMenubarTitle>Application Menu</ResponsiveMenubarTitle>
        <ResponsiveMenubarDescription>
          File, edit, and view commands.
        </ResponsiveMenubarDescription>
      </ResponsiveMenubarHeader>

      <ResponsiveMenubarMenu>
        <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
        <ResponsiveMenubarContent>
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
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarSub>
            <ResponsiveMenubarSubTrigger>Share</ResponsiveMenubarSubTrigger>
            <ResponsiveMenubarSubContent>
              <ResponsiveMenubarItem>Email link</ResponsiveMenubarItem>
              <ResponsiveMenubarItem>Messages</ResponsiveMenubarItem>
              <ResponsiveMenubarItem>Notes</ResponsiveMenubarItem>
            </ResponsiveMenubarSubContent>
          </ResponsiveMenubarSub>
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarItem>
            Print...
            <ResponsiveMenubarShortcut>⌘P</ResponsiveMenubarShortcut>
          </ResponsiveMenubarItem>
        </ResponsiveMenubarContent>
      </ResponsiveMenubarMenu>

      <ResponsiveMenubarMenu>
        <ResponsiveMenubarTrigger>Edit</ResponsiveMenubarTrigger>
        <ResponsiveMenubarContent>
          <ResponsiveMenubarItem>
            Undo
            <ResponsiveMenubarShortcut>⌘Z</ResponsiveMenubarShortcut>
          </ResponsiveMenubarItem>
          <ResponsiveMenubarItem>
            Redo
            <ResponsiveMenubarShortcut>⇧⌘Z</ResponsiveMenubarShortcut>
          </ResponsiveMenubarItem>
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarSub>
            <ResponsiveMenubarSubTrigger>Find</ResponsiveMenubarSubTrigger>
            <ResponsiveMenubarSubContent>
              <ResponsiveMenubarItem>Search the web</ResponsiveMenubarItem>
              <ResponsiveMenubarSeparator />
              <ResponsiveMenubarItem>Find...</ResponsiveMenubarItem>
              <ResponsiveMenubarItem>Find Next</ResponsiveMenubarItem>
              <ResponsiveMenubarItem>Find Previous</ResponsiveMenubarItem>
            </ResponsiveMenubarSubContent>
          </ResponsiveMenubarSub>
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarItem>Cut</ResponsiveMenubarItem>
          <ResponsiveMenubarItem>Copy</ResponsiveMenubarItem>
          <ResponsiveMenubarItem>Paste</ResponsiveMenubarItem>
        </ResponsiveMenubarContent>
      </ResponsiveMenubarMenu>

      <ResponsiveMenubarMenu>
        <ResponsiveMenubarTrigger>View</ResponsiveMenubarTrigger>
        <ResponsiveMenubarContent>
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
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarItem inset>
            Reload
            <ResponsiveMenubarShortcut>⌘R</ResponsiveMenubarShortcut>
          </ResponsiveMenubarItem>
          <ResponsiveMenubarItem inset disabled>
            Force Reload
            <ResponsiveMenubarShortcut>⇧⌘R</ResponsiveMenubarShortcut>
          </ResponsiveMenubarItem>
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
