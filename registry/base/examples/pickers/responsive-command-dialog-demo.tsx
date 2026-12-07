"use client"

import { useRef, useState, type ComponentProps, type RefObject } from "react"
import {
  CalendarIcon,
  CreditCardIcon,
  FolderIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  RocketIcon,
  SearchIcon,
  SettingsIcon,
  SunIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import {
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
} from "@/components/ui/responsive-command"
import {
  ResponsiveCommandBreadcrumb,
  ResponsiveCommandDialog,
  ResponsiveCommandDialogContent,
  ResponsiveCommandPage,
  ResponsiveCommandPageTrigger,
  ResponsiveCommandTrigger,
} from "@/components/ui/responsive-command-dialog"

type CommandDialogActions =
  NonNullable<
    ComponentProps<typeof ResponsiveCommandDialog>["actionsRef"]
  > extends RefObject<infer T>
    ? T
    : never

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "dialog",
} as const

const COMMAND_DRAWER_PROPS = {
  showSwipeHandle: true,
} as const

export function ResponsiveCommandDialogDemo() {
  const [lastCommand, setLastCommand] = useState<string>("None")
  const [controlledPages, setControlledPages] = useState<readonly string[]>([])
  const primaryActionsRef = useRef<CommandDialogActions>(null)
  const controlledActionsRef = useRef<CommandDialogActions>(null)

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ResponsiveCommandDialog
          shortcut="mod+k"
          responsive={THREE_WAY_RESPONSIVE}
          drawerProps={COMMAND_DRAWER_PROPS}
          actionsRef={primaryActionsRef}
        >
          <ResponsiveCommandTrigger render={<Button variant="outline" />}>
            <SearchIcon data-icon="inline-start" />
            <span>Open Command Palette</span>
            <Kbd dir="ltr" className="[unicode-bidi:isolate]">
              <span className="text-foreground">⌘K</span>
            </Kbd>
          </ResponsiveCommandTrigger>
          <ResponsiveCommandDialogContent showCloseButton={false}>
            <ResponsiveCommandInput placeholder="Type a command or search…" />
            <ResponsiveCommandBreadcrumb aria-label="Primary palette breadcrumb" />
            <ResponsiveCommandList aria-label="Primary palette commands">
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
                  <ResponsiveCommandItem
                    value="billing"
                    keywords={["invoices"]}
                    disabled
                    onSelect={() => setLastCommand("Billing")}
                  >
                    <CreditCardIcon />
                    <span>Billing (Admin only)</span>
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

        <ResponsiveCommandDialog
          shortcut={false}
          description={null}
          pages={controlledPages}
          onPagesChange={setControlledPages}
          responsive={THREE_WAY_RESPONSIVE}
          actionsRef={controlledActionsRef}
        >
          <ResponsiveCommandTrigger render={<Button variant="outline" />}>
            <RocketIcon data-icon="inline-start" />
            <span>Controlled Pages</span>
          </ResponsiveCommandTrigger>
          <ResponsiveCommandDialogContent showCloseButton={false}>
            <ResponsiveCommandInput placeholder="Search controlled palette…" />
            <ResponsiveCommandBreadcrumb aria-label="Controlled palette breadcrumb" />
            <ResponsiveCommandList aria-label="Controlled palette commands">
              <ResponsiveCommandPage>
                <ResponsiveCommandGroup heading="Controlled Stack">
                  <ResponsiveCommandPageTrigger
                    page="deployments"
                    pageLabel="Deployments"
                    value="deployments"
                    keywords={["release", "environments"]}
                  >
                    <RocketIcon />
                    <span>Deployments</span>
                  </ResponsiveCommandPageTrigger>
                  <ResponsiveCommandItem
                    value="close-imperative"
                    closeOnSelect={false}
                    onSelect={() => {
                      setLastCommand("Closed via actionsRef")
                      controlledActionsRef.current?.close()
                    }}
                  >
                    <SettingsIcon />
                    <span>Close via actionsRef</span>
                  </ResponsiveCommandItem>
                </ResponsiveCommandGroup>
              </ResponsiveCommandPage>
              <ResponsiveCommandPage page="deployments">
                <ResponsiveCommandGroup heading="Environments">
                  <ResponsiveCommandItem
                    value="staging"
                    onSelect={() => setLastCommand("Deploy: Staging")}
                  >
                    <RocketIcon />
                    <span>Staging</span>
                  </ResponsiveCommandItem>
                  <ResponsiveCommandItem
                    value="production"
                    onSelect={() => setLastCommand("Deploy: Production")}
                  >
                    <RocketIcon />
                    <span>Production</span>
                  </ResponsiveCommandItem>
                </ResponsiveCommandGroup>
              </ResponsiveCommandPage>
            </ResponsiveCommandList>
            <ResponsiveCommandEmpty>
              No deployment commands found.
            </ResponsiveCommandEmpty>
          </ResponsiveCommandDialogContent>
        </ResponsiveCommandDialog>
      </div>

      <p className="text-xs text-muted-foreground">
        Last command:{" "}
        <span className="font-medium text-foreground">{lastCommand}</span>
      </p>
    </div>
  )
}
