"use client"

import {
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type RefObject,
} from "react"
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
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  CommandPanelEmpty,
  CommandPanelFooter,
  CommandPanelGroup,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
  CommandPanelSeparator,
  CommandPanelShortcut,
} from "@/components/ui/command-panel"
import {
  AdaptiveCommandBreadcrumb,
  AdaptiveCommandDialog,
  AdaptiveCommandDialogContent,
  AdaptiveCommandPage,
  AdaptiveCommandPageTrigger,
  AdaptiveCommandTrigger,
} from "@/components/ui/adaptive-command-dialog"

type CommandDialogActions =
  NonNullable<
    ComponentProps<typeof AdaptiveCommandDialog>["actionsRef"]
  > extends RefObject<infer T>
    ? T
    : never

type CommandDialogShortcutProp = ComponentProps<
  typeof AdaptiveCommandDialog
>["shortcut"]

export interface AdaptiveCommandDialogDemoProps {
  /**
   * Optional global keyboard shortcut for the primary command palette.
   * Defaults to `"mod+k"` for standalone previews; pass a non-colliding
   * shortcut (for example `"mod+j"`) or `false` when embedded alongside
   * another document-level palette.
   */
  readonly shortcut?: CommandDialogShortcutProp | undefined
}

type ShortcutPlatform = "apple" | "other" | "ssr"

const APPLE_PLATFORM_RE = /mac|iphone|ipad|ipod/i
const subscribeNoop = () => () => {}
const getServerShortcutPlatform = (): ShortcutPlatform => "ssr"

function isAppleClientPlatform(): boolean {
  if (typeof navigator === "undefined") {
    return false
  }
  if (
    "userAgentData" in navigator &&
    typeof navigator.userAgentData === "object" &&
    navigator.userAgentData !== null &&
    "platform" in navigator.userAgentData &&
    typeof navigator.userAgentData.platform === "string" &&
    navigator.userAgentData.platform.length > 0
  ) {
    return APPLE_PLATFORM_RE.test(navigator.userAgentData.platform)
  }
  if (typeof navigator.platform === "string" && navigator.platform.length > 0) {
    return APPLE_PLATFORM_RE.test(navigator.platform)
  }
  if (typeof navigator.userAgent === "string") {
    return APPLE_PLATFORM_RE.test(navigator.userAgent)
  }
  return false
}

function getClientShortcutPlatform(): ShortcutPlatform {
  return isAppleClientPlatform() ? "apple" : "other"
}

function formatPrimaryKeyLabel(token: string): string {
  if (token === "esc" || token === "escape") {
    return "Esc"
  }
  if (token === "space" || token === "spacebar" || token === " ") {
    return "Space"
  }
  if (token === "plus") {
    return "+"
  }
  if (token.length === 1) {
    return token.toUpperCase()
  }
  return `${token[0]!.toUpperCase()}${token.slice(1)}`
}

function formatCommandShortcutLabel(
  shortcut: CommandDialogShortcutProp,
  platform: ShortcutPlatform,
): string | null {
  if (shortcut === false || shortcut === undefined) {
    return null
  }
  const rawKey =
    typeof shortcut === "string"
      ? shortcut
      : shortcut.enabled === false
        ? ""
        : shortcut.key
  const trimmed = rawKey.trim()
  if (trimmed.length === 0) {
    return null
  }

  let hasMod = false
  let hasCtrl = false
  let hasMeta = false
  let hasAlt = false
  let hasShift = false
  let primaryKey = ""

  const rawParts = trimmed.split("+")
  let hasTrailingLiteralPlus = false
  if (
    rawParts.length >= 2 &&
    rawParts[rawParts.length - 1]?.trim().length === 0 &&
    rawParts[rawParts.length - 2]?.trim().length === 0
  ) {
    rawParts.pop()
    rawParts.pop()
    hasTrailingLiteralPlus = true
  }

  for (const rawPart of rawParts) {
    const token = rawPart.trim().toLowerCase()
    if (token.length === 0) {
      continue
    }
    if (token === "mod") {
      hasMod = true
    } else if (token === "ctrl" || token === "control") {
      hasCtrl = true
    } else if (token === "meta" || token === "cmd" || token === "command") {
      hasMeta = true
    } else if (token === "alt" || token === "opt" || token === "option") {
      hasAlt = true
    } else if (token === "shift") {
      hasShift = true
    } else {
      primaryKey = token
    }
  }

  if (hasTrailingLiteralPlus) {
    primaryKey = "+"
  }
  if (primaryKey.length === 0) {
    return null
  }

  const keyLabel = formatPrimaryKeyLabel(primaryKey)

  if (platform === "apple") {
    const tokens: string[] = []
    if (hasCtrl) tokens.push("⌃")
    if (hasAlt) tokens.push("⌥")
    if (hasShift) tokens.push("⇧")
    if (hasMeta || hasMod) tokens.push("⌘")
    tokens.push(keyLabel)
    return tokens.join("")
  }

  if (platform === "other") {
    const tokens: string[] = []
    if (hasCtrl || hasMod) tokens.push("Ctrl")
    if (hasAlt) tokens.push("Alt")
    if (hasShift) tokens.push("Shift")
    if (hasMeta) tokens.push("Meta")
    tokens.push(keyLabel)
    return tokens.join("+")
  }

  if (hasMod) {
    const tokens: string[] = ["Ctrl/⌘"]
    if (hasAlt) tokens.push("Alt")
    if (hasShift) tokens.push("Shift")
    tokens.push(keyLabel)
    return tokens.join(" ")
  }

  if (hasMeta && !hasCtrl && !hasAlt && !hasShift) {
    return `⌘${keyLabel}`
  }

  const tokens: string[] = []
  if (hasCtrl) tokens.push("Ctrl")
  if (hasAlt) tokens.push("Alt")
  if (hasShift) tokens.push("Shift")
  if (hasMeta) tokens.push("Meta")
  tokens.push(keyLabel)
  return tokens.join("+")
}

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "dialog",
} as const

const COMMAND_DRAWER_PROPS = {
  showSwipeHandle: true,
} as const

export function AdaptiveCommandDialogDemo({
  shortcut = "mod+k",
}: AdaptiveCommandDialogDemoProps = {}) {
  const [lastCommand, setLastCommand] = useState<string>("None")
  const [controlledPages, setControlledPages] = useState<readonly string[]>([])
  const primaryActionsRef = useRef<CommandDialogActions>(null)
  const controlledActionsRef = useRef<CommandDialogActions>(null)
  const shortcutPlatform = useSyncExternalStore(
    subscribeNoop,
    getClientShortcutPlatform,
    getServerShortcutPlatform,
  )
  const triggerShortcutLabel = formatCommandShortcutLabel(
    shortcut,
    shortcutPlatform,
  )
  const calendarShortcutLabel = formatCommandShortcutLabel(
    "mod+c",
    shortcutPlatform,
  )
  const settingsShortcutLabel = formatCommandShortcutLabel(
    "mod+,",
    shortcutPlatform,
  )

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <AdaptiveCommandDialog
          shortcut={shortcut}
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
          drawerProps={COMMAND_DRAWER_PROPS}
          actionsRef={primaryActionsRef}
        >
          <AdaptiveCommandTrigger render={<Button variant="outline" />}>
            <SearchIcon data-icon="inline-start" />
            <span>Open Command Palette</span>
            {triggerShortcutLabel !== null ? (
              <Kbd dir="ltr" className="[unicode-bidi:isolate]">
                <span className="text-foreground">{triggerShortcutLabel}</span>
              </Kbd>
            ) : null}
          </AdaptiveCommandTrigger>
          <AdaptiveCommandDialogContent showCloseButton={false}>
            <CommandPanelInput placeholder="Type a command or search…" />
            <AdaptiveCommandBreadcrumb aria-label="Primary palette breadcrumb" />
            <CommandPanelList aria-label="Primary palette commands">
              <AdaptiveCommandPage>
                <CommandPanelGroup heading="Suggestions">
                  <CommandPanelItem
                    value="calendar"
                    keywords={["date", "schedule"]}
                    onSelect={() => setLastCommand("Calendar")}
                  >
                    <CalendarIcon />
                    <span>Calendar</span>
                    <CommandPanelShortcut>
                      {calendarShortcutLabel}
                    </CommandPanelShortcut>
                  </CommandPanelItem>
                  <CommandPanelItem
                    value="settings"
                    keywords={["preferences", "account"]}
                    onSelect={() => setLastCommand("Settings")}
                  >
                    <SettingsIcon />
                    <span>Settings</span>
                    <CommandPanelShortcut>
                      {settingsShortcutLabel}
                    </CommandPanelShortcut>
                  </CommandPanelItem>
                  <CommandPanelItem
                    value="billing"
                    keywords={["invoices"]}
                    disabled
                    onSelect={() => setLastCommand("Billing")}
                  >
                    <CreditCardIcon />
                    <span>Billing (Admin only)</span>
                  </CommandPanelItem>
                </CommandPanelGroup>
                <CommandPanelSeparator />
                <CommandPanelGroup heading="Workflows">
                  <AdaptiveCommandPageTrigger
                    page="theme"
                    pageLabel="Theme"
                    value="change theme"
                    keywords={["dark", "light", "appearance"]}
                  >
                    <PaletteIcon />
                    <span>Change Theme</span>
                  </AdaptiveCommandPageTrigger>
                  <AdaptiveCommandPageTrigger
                    page="workspace"
                    pageLabel="Workspace"
                    value="switch workspace"
                    keywords={["team", "organization"]}
                  >
                    <FolderIcon />
                    <span>Switch Workspace</span>
                  </AdaptiveCommandPageTrigger>
                </CommandPanelGroup>
              </AdaptiveCommandPage>

              <AdaptiveCommandPage page="theme">
                <CommandPanelGroup heading="Appearance">
                  <CommandPanelItem
                    value="light"
                    onSelect={() => setLastCommand("Theme: Light")}
                  >
                    <SunIcon />
                    <span>Light</span>
                  </CommandPanelItem>
                  <CommandPanelItem
                    value="dark"
                    onSelect={() => setLastCommand("Theme: Dark")}
                  >
                    <MoonIcon />
                    <span>Dark</span>
                  </CommandPanelItem>
                  <CommandPanelItem
                    value="system"
                    onSelect={() => setLastCommand("Theme: System")}
                  >
                    <MonitorIcon />
                    <span>System</span>
                  </CommandPanelItem>
                </CommandPanelGroup>
              </AdaptiveCommandPage>

              <AdaptiveCommandPage page="workspace">
                <CommandPanelGroup heading="Workspaces">
                  <CommandPanelItem
                    value="personal"
                    onSelect={() => setLastCommand("Workspace: Personal")}
                  >
                    <FolderIcon />
                    <span>Personal</span>
                  </CommandPanelItem>
                  <CommandPanelItem
                    value="acme"
                    onSelect={() => setLastCommand("Workspace: Acme Corp")}
                  >
                    <FolderIcon />
                    <span>Acme Corp</span>
                  </CommandPanelItem>
                </CommandPanelGroup>
              </AdaptiveCommandPage>
            </CommandPanelList>
            <CommandPanelEmpty>No commands found.</CommandPanelEmpty>
            <CommandPanelFooter>
              <span>↑↓ Navigate</span>
              <span>↵ Select · Esc Close</span>
            </CommandPanelFooter>
          </AdaptiveCommandDialogContent>
        </AdaptiveCommandDialog>

        <AdaptiveCommandDialog
          shortcut={false}
          description={null}
          pages={controlledPages}
          onPagesChange={setControlledPages}
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
          actionsRef={controlledActionsRef}
        >
          <AdaptiveCommandTrigger render={<Button variant="outline" />}>
            <RocketIcon data-icon="inline-start" />
            <span>Controlled Pages</span>
          </AdaptiveCommandTrigger>
          <AdaptiveCommandDialogContent showCloseButton={false}>
            <CommandPanelInput placeholder="Search controlled palette…" />
            <AdaptiveCommandBreadcrumb aria-label="Controlled palette breadcrumb" />
            <CommandPanelList aria-label="Controlled palette commands">
              <AdaptiveCommandPage>
                <CommandPanelGroup heading="Controlled Stack">
                  <AdaptiveCommandPageTrigger
                    page="deployments"
                    pageLabel="Deployments"
                    value="deployments"
                    keywords={["release", "environments"]}
                  >
                    <RocketIcon />
                    <span>Deployments</span>
                  </AdaptiveCommandPageTrigger>
                  <CommandPanelItem
                    value="close-imperative"
                    closeOnSelect={false}
                    onSelect={() => {
                      setLastCommand("Closed via actionsRef")
                      controlledActionsRef.current?.close()
                    }}
                  >
                    <SettingsIcon />
                    <span>Close via actionsRef</span>
                  </CommandPanelItem>
                </CommandPanelGroup>
              </AdaptiveCommandPage>
              <AdaptiveCommandPage page="deployments">
                <CommandPanelGroup heading="Environments">
                  <CommandPanelItem
                    value="staging"
                    onSelect={() => setLastCommand("Deploy: Staging")}
                  >
                    <RocketIcon />
                    <span>Staging</span>
                  </CommandPanelItem>
                  <CommandPanelItem
                    value="production"
                    onSelect={() => setLastCommand("Deploy: Production")}
                  >
                    <RocketIcon />
                    <span>Production</span>
                  </CommandPanelItem>
                </CommandPanelGroup>
              </AdaptiveCommandPage>
            </CommandPanelList>
            <CommandPanelEmpty>No deployment commands found.</CommandPanelEmpty>
          </AdaptiveCommandDialogContent>
        </AdaptiveCommandDialog>
      </div>

      <p className="text-xs text-muted-foreground">
        Last command:{" "}
        <span className="font-medium text-foreground">{lastCommand}</span>
      </p>
    </div>
  )
}
