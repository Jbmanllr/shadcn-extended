"use client"

import { useState } from "react"
import {
  CalendarIcon,
  FolderIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  SearchIcon,
  SettingsIcon,
  SunIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveCommand,
  ResponsiveCommandBreadcrumb,
  ResponsiveCommandDialog,
  ResponsiveCommandDialogContent,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandPage,
  ResponsiveCommandPageTrigger,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
  ResponsiveCommandTrigger,
} from "@/components/ui/responsive-command"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "dialog",
} as const

const COMMAND_DRAWER_PROPS = {
  showSwipeHandle: true,
} as const

/**
 * Runnable demo showcasing both embedded `ResponsiveCommand` and 3-way `⌘K`
 * `ResponsiveCommandDialog` with in-place nested sub-pages across Dialog,
 * Sheet, and Drawer Surfaces.
 */
export function ResponsiveCommandDemo() {
  const [lastCommand, setLastCommand] = useState<string>("None")

  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ResponsiveCommandDialog
          shortcut="mod+k"
          responsive={THREE_WAY_RESPONSIVE}
          drawerProps={COMMAND_DRAWER_PROPS}
        >
          <ResponsiveCommandTrigger render={<Button variant="outline" />}>
            <SearchIcon data-icon="inline-start" />
            <span>Open Command Palette</span>
            <kbd className="font-sans text-xs">⌘K</kbd>
          </ResponsiveCommandTrigger>
          <ResponsiveCommandDialogContent>
            <ResponsiveCommandInput placeholder="Type a command or search..." />
            <ResponsiveCommandBreadcrumb />
            <ResponsiveCommandList>
              <ResponsiveCommandPage>
                <ResponsiveCommandGroup heading="Suggestions">
                  <ResponsiveCommandItem
                    value="calendar"
                    keywords={["date", "schedule"]}
                    onSelect={() => setLastCommand("Calendar")}
                  >
                    <CalendarIcon />
                    <span>Calendar</span>
                    <ResponsiveCommandShortcut>⌘C</ResponsiveCommandShortcut>
                  </ResponsiveCommandItem>
                  <ResponsiveCommandItem
                    value="settings"
                    keywords={["preferences", "account"]}
                    onSelect={() => setLastCommand("Settings")}
                  >
                    <SettingsIcon />
                    <span>Settings</span>
                    <ResponsiveCommandShortcut>⌘,</ResponsiveCommandShortcut>
                  </ResponsiveCommandItem>
                </ResponsiveCommandGroup>
                <ResponsiveCommandSeparator />
                <ResponsiveCommandGroup heading="Workflows">
                  <ResponsiveCommandPageTrigger
                    page="theme"
                    pageLabel="Theme"
                    value="change theme"
                    keywords={["dark", "light", "appearance"]}
                  >
                    <PaletteIcon />
                    <span>Change Theme</span>
                  </ResponsiveCommandPageTrigger>
                  <ResponsiveCommandPageTrigger
                    page="workspace"
                    pageLabel="Workspace"
                    value="switch workspace"
                    keywords={["team", "organization"]}
                  >
                    <FolderIcon />
                    <span>Switch Workspace</span>
                  </ResponsiveCommandPageTrigger>
                </ResponsiveCommandGroup>
              </ResponsiveCommandPage>

              <ResponsiveCommandPage page="theme">
                <ResponsiveCommandGroup heading="Appearance">
                  <ResponsiveCommandItem
                    value="light"
                    onSelect={() => setLastCommand("Theme: Light")}
                  >
                    <SunIcon />
                    <span>Light</span>
                  </ResponsiveCommandItem>
                  <ResponsiveCommandItem
                    value="dark"
                    onSelect={() => setLastCommand("Theme: Dark")}
                  >
                    <MoonIcon />
                    <span>Dark</span>
                  </ResponsiveCommandItem>
                  <ResponsiveCommandItem
                    value="system"
                    onSelect={() => setLastCommand("Theme: System")}
                  >
                    <MonitorIcon />
                    <span>System</span>
                  </ResponsiveCommandItem>
                </ResponsiveCommandGroup>
              </ResponsiveCommandPage>

              <ResponsiveCommandPage page="workspace">
                <ResponsiveCommandGroup heading="Workspaces">
                  <ResponsiveCommandItem
                    value="personal"
                    onSelect={() => setLastCommand("Workspace: Personal")}
                  >
                    <FolderIcon />
                    <span>Personal</span>
                  </ResponsiveCommandItem>
                  <ResponsiveCommandItem
                    value="acme"
                    onSelect={() => setLastCommand("Workspace: Acme Corp")}
                  >
                    <FolderIcon />
                    <span>Acme Corp</span>
                  </ResponsiveCommandItem>
                </ResponsiveCommandGroup>
              </ResponsiveCommandPage>
            </ResponsiveCommandList>
            <ResponsiveCommandEmpty>No commands found.</ResponsiveCommandEmpty>
            <ResponsiveCommandFooter>
              <span>↑↓ Navigate</span>
              <span>↵ Select · Esc Close</span>
            </ResponsiveCommandFooter>
          </ResponsiveCommandDialogContent>
        </ResponsiveCommandDialog>

        <p className="text-xs text-muted-foreground">
          Last command:{" "}
          <span className="font-medium text-foreground">{lastCommand}</span>
        </p>
      </div>

      <div className="rounded-xl border border-border">
        <ResponsiveCommand>
          <ResponsiveCommandInput placeholder="Filter inline commands..." />
          <ResponsiveCommandList>
            <ResponsiveCommandGroup heading="Quick Actions">
              <ResponsiveCommandItem
                value="inline-calendar"
                keywords={["schedule", "events"]}
                onSelect={() => setLastCommand("Inline: Calendar")}
              >
                <CalendarIcon />
                <span>Calendar</span>
                <ResponsiveCommandShortcut>⌘C</ResponsiveCommandShortcut>
              </ResponsiveCommandItem>
              <ResponsiveCommandItem
                value="inline-settings"
                keywords={["config", "preferences"]}
                onSelect={() => setLastCommand("Inline: Settings")}
              >
                <SettingsIcon />
                <span>Settings</span>
                <ResponsiveCommandShortcut>⌘,</ResponsiveCommandShortcut>
              </ResponsiveCommandItem>
            </ResponsiveCommandGroup>
          </ResponsiveCommandList>
          <ResponsiveCommandEmpty>No results found.</ResponsiveCommandEmpty>
        </ResponsiveCommand>
      </div>
    </div>
  )
}
