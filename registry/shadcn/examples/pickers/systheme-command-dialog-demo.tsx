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
  SysthemeCommandEmpty,
  SysthemeCommandFooter,
  SysthemeCommandGroup,
  SysthemeCommandInput,
  SysthemeCommandItem,
  SysthemeCommandList,
  SysthemeCommandSeparator,
  SysthemeCommandShortcut,
} from "@/components/ui/systheme-command"
import {
  SysthemeCommandBreadcrumb,
  SysthemeCommandDialog,
  SysthemeCommandDialogContent,
  SysthemeCommandPage,
  SysthemeCommandPageTrigger,
  SysthemeCommandTrigger,
} from "@/components/ui/systheme-command-dialog"

type CommandDialogActions =
  NonNullable<
    ComponentProps<typeof SysthemeCommandDialog>["actionsRef"]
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

export function SysthemeCommandDialogDemo() {
  const [lastCommand, setLastCommand] = useState<string>("None")
  const [controlledPages, setControlledPages] = useState<readonly string[]>([])
  const primaryActionsRef = useRef<CommandDialogActions>(null)
  const controlledActionsRef = useRef<CommandDialogActions>(null)

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SysthemeCommandDialog
          shortcut="mod+k"
          responsive={THREE_WAY_RESPONSIVE}
          drawerProps={COMMAND_DRAWER_PROPS}
          actionsRef={primaryActionsRef}
        >
          <SysthemeCommandTrigger render={<Button variant="outline" />}>
            <SearchIcon data-icon="inline-start" />
            <span>Open Command Palette</span>
            <Kbd dir="ltr" className="[unicode-bidi:isolate]">
              <span className="text-foreground">⌘K</span>
            </Kbd>
          </SysthemeCommandTrigger>
          <SysthemeCommandDialogContent showCloseButton={false}>
            <SysthemeCommandInput placeholder="Type a command or search…" />
            <SysthemeCommandBreadcrumb aria-label="Primary palette breadcrumb" />
            <SysthemeCommandList aria-label="Primary palette commands">
              <SysthemeCommandPage>
                <SysthemeCommandGroup heading="Suggestions">
                  <SysthemeCommandItem
                    value="calendar"
                    keywords={["date", "schedule"]}
                    onSelect={() => setLastCommand("Calendar")}
                  >
                    <CalendarIcon />
                    <span>Calendar</span>
                    <SysthemeCommandShortcut>⌘C</SysthemeCommandShortcut>
                  </SysthemeCommandItem>
                  <SysthemeCommandItem
                    value="settings"
                    keywords={["preferences", "account"]}
                    onSelect={() => setLastCommand("Settings")}
                  >
                    <SettingsIcon />
                    <span>Settings</span>
                    <SysthemeCommandShortcut>⌘,</SysthemeCommandShortcut>
                  </SysthemeCommandItem>
                  <SysthemeCommandItem
                    value="billing"
                    keywords={["invoices"]}
                    disabled
                    onSelect={() => setLastCommand("Billing")}
                  >
                    <CreditCardIcon />
                    <span>Billing (Admin only)</span>
                  </SysthemeCommandItem>
                </SysthemeCommandGroup>
                <SysthemeCommandSeparator />
                <SysthemeCommandGroup heading="Workflows">
                  <SysthemeCommandPageTrigger
                    page="theme"
                    pageLabel="Theme"
                    value="change theme"
                    keywords={["dark", "light", "appearance"]}
                  >
                    <PaletteIcon />
                    <span>Change Theme</span>
                  </SysthemeCommandPageTrigger>
                  <SysthemeCommandPageTrigger
                    page="workspace"
                    pageLabel="Workspace"
                    value="switch workspace"
                    keywords={["team", "organization"]}
                  >
                    <FolderIcon />
                    <span>Switch Workspace</span>
                  </SysthemeCommandPageTrigger>
                </SysthemeCommandGroup>
              </SysthemeCommandPage>

              <SysthemeCommandPage page="theme">
                <SysthemeCommandGroup heading="Appearance">
                  <SysthemeCommandItem
                    value="light"
                    onSelect={() => setLastCommand("Theme: Light")}
                  >
                    <SunIcon />
                    <span>Light</span>
                  </SysthemeCommandItem>
                  <SysthemeCommandItem
                    value="dark"
                    onSelect={() => setLastCommand("Theme: Dark")}
                  >
                    <MoonIcon />
                    <span>Dark</span>
                  </SysthemeCommandItem>
                  <SysthemeCommandItem
                    value="system"
                    onSelect={() => setLastCommand("Theme: System")}
                  >
                    <MonitorIcon />
                    <span>System</span>
                  </SysthemeCommandItem>
                </SysthemeCommandGroup>
              </SysthemeCommandPage>

              <SysthemeCommandPage page="workspace">
                <SysthemeCommandGroup heading="Workspaces">
                  <SysthemeCommandItem
                    value="personal"
                    onSelect={() => setLastCommand("Workspace: Personal")}
                  >
                    <FolderIcon />
                    <span>Personal</span>
                  </SysthemeCommandItem>
                  <SysthemeCommandItem
                    value="acme"
                    onSelect={() => setLastCommand("Workspace: Acme Corp")}
                  >
                    <FolderIcon />
                    <span>Acme Corp</span>
                  </SysthemeCommandItem>
                </SysthemeCommandGroup>
              </SysthemeCommandPage>
            </SysthemeCommandList>
            <SysthemeCommandEmpty>No commands found.</SysthemeCommandEmpty>
            <SysthemeCommandFooter>
              <span>↑↓ Navigate</span>
              <span>↵ Select · Esc Close</span>
            </SysthemeCommandFooter>
          </SysthemeCommandDialogContent>
        </SysthemeCommandDialog>

        <SysthemeCommandDialog
          shortcut={false}
          description={null}
          pages={controlledPages}
          onPagesChange={setControlledPages}
          responsive={THREE_WAY_RESPONSIVE}
          actionsRef={controlledActionsRef}
        >
          <SysthemeCommandTrigger render={<Button variant="outline" />}>
            <RocketIcon data-icon="inline-start" />
            <span>Controlled Pages</span>
          </SysthemeCommandTrigger>
          <SysthemeCommandDialogContent showCloseButton={false}>
            <SysthemeCommandInput placeholder="Search controlled palette…" />
            <SysthemeCommandBreadcrumb aria-label="Controlled palette breadcrumb" />
            <SysthemeCommandList aria-label="Controlled palette commands">
              <SysthemeCommandPage>
                <SysthemeCommandGroup heading="Controlled Stack">
                  <SysthemeCommandPageTrigger
                    page="deployments"
                    pageLabel="Deployments"
                    value="deployments"
                    keywords={["release", "environments"]}
                  >
                    <RocketIcon />
                    <span>Deployments</span>
                  </SysthemeCommandPageTrigger>
                  <SysthemeCommandItem
                    value="close-imperative"
                    closeOnSelect={false}
                    onSelect={() => {
                      setLastCommand("Closed via actionsRef")
                      controlledActionsRef.current?.close()
                    }}
                  >
                    <SettingsIcon />
                    <span>Close via actionsRef</span>
                  </SysthemeCommandItem>
                </SysthemeCommandGroup>
              </SysthemeCommandPage>
              <SysthemeCommandPage page="deployments">
                <SysthemeCommandGroup heading="Environments">
                  <SysthemeCommandItem
                    value="staging"
                    onSelect={() => setLastCommand("Deploy: Staging")}
                  >
                    <RocketIcon />
                    <span>Staging</span>
                  </SysthemeCommandItem>
                  <SysthemeCommandItem
                    value="production"
                    onSelect={() => setLastCommand("Deploy: Production")}
                  >
                    <RocketIcon />
                    <span>Production</span>
                  </SysthemeCommandItem>
                </SysthemeCommandGroup>
              </SysthemeCommandPage>
            </SysthemeCommandList>
            <SysthemeCommandEmpty>
              No deployment commands found.
            </SysthemeCommandEmpty>
          </SysthemeCommandDialogContent>
        </SysthemeCommandDialog>
      </div>

      <p className="text-xs text-muted-foreground">
        Last command:{" "}
        <span className="font-medium text-foreground">{lastCommand}</span>
      </p>
    </div>
  )
}
