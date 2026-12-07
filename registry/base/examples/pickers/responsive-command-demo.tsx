"use client"

import { useState } from "react"
import { CalendarIcon, FolderIcon, SettingsIcon, UserIcon } from "lucide-react"

import {
  ResponsiveCommand,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
} from "@/components/ui/responsive-command"

export function ResponsiveCommandDemo() {
  const [lastCommand, setLastCommand] = useState<string>("None")

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <div className="rounded-xl border border-border">
        <ResponsiveCommand>
          <ResponsiveCommandInput placeholder="Filter inline commands..." />
          <ResponsiveCommandList>
            <ResponsiveCommandGroup heading="Quick Actions">
              <ResponsiveCommandItem
                value="inline-calendar"
                keywords={["schedule", "events"]}
                onSelect={() => setLastCommand("Calendar")}
              >
                <CalendarIcon />
                <span>Calendar</span>
                <ResponsiveCommandShortcut>⌘C</ResponsiveCommandShortcut>
              </ResponsiveCommandItem>
              <ResponsiveCommandItem
                value="inline-settings"
                keywords={["config", "preferences"]}
                onSelect={() => setLastCommand("Settings")}
              >
                <SettingsIcon />
                <span>Settings</span>
                <ResponsiveCommandShortcut>⌘,</ResponsiveCommandShortcut>
              </ResponsiveCommandItem>
            </ResponsiveCommandGroup>
            <ResponsiveCommandSeparator />
            <ResponsiveCommandGroup heading="Workspace">
              <ResponsiveCommandItem
                value="inline-projects"
                keywords={["folders", "repositories"]}
                onSelect={() => setLastCommand("Projects")}
              >
                <FolderIcon />
                <span>Projects</span>
              </ResponsiveCommandItem>
              <ResponsiveCommandItem
                value="inline-profile"
                keywords={["account", "team"]}
                onSelect={() => setLastCommand("Profile")}
              >
                <UserIcon />
                <span>Profile</span>
              </ResponsiveCommandItem>
            </ResponsiveCommandGroup>
          </ResponsiveCommandList>
          <ResponsiveCommandEmpty>No results found.</ResponsiveCommandEmpty>
          <ResponsiveCommandFooter>
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
          </ResponsiveCommandFooter>
        </ResponsiveCommand>
      </div>

      <p className="text-xs text-muted-foreground">
        Last command:{" "}
        <span className="font-medium text-foreground">{lastCommand}</span>
      </p>
    </div>
  )
}
