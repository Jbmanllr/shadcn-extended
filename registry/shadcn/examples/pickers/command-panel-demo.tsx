"use client"

import { useMemo, useState } from "react"
import {
  CalendarIcon,
  CreditCardIcon,
  FolderIcon,
  RocketIcon,
  SettingsIcon,
  UserIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  CommandPanel,
  CommandPanelCollection,
  CommandPanelEmpty,
  CommandPanelFooter,
  CommandPanelGroup,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
  CommandPanelLoading,
  CommandPanelSeparator,
  CommandPanelShortcut,
  type CommandPanelFilter,
} from "@/components/ui/shadcn-extended/command-panel"

interface CatalogAction {
  readonly id: string
  readonly label: string
  readonly keywords: readonly string[]
}

const CATALOG_ACTIONS: readonly CatalogAction[] = [
  {
    id: "deploy-prod",
    label: "Deploy Production",
    keywords: ["release", "ship"],
  },
  {
    id: "inspect-logs",
    label: "Inspect Logs",
    keywords: ["debug", "telemetry"],
  },
  {
    id: "rollback-release",
    label: "Rollback Release",
    keywords: ["revert", "undo"],
  },
  {
    id: "rotate-keys",
    label: "Rotate API Keys",
    keywords: ["security", "tokens"],
  },
]

const PREFIX_FILTER: CommandPanelFilter = (value, search) =>
  value.toLowerCase().startsWith(search.toLowerCase())

const getCatalogLabel = (item: CatalogAction): string => item.label

type DemoLoadingMode = "idle" | "indeterminate" | "determinate"

export function CommandPanelDemo() {
  const [lastCommand, setLastCommand] = useState<string>("None")
  const [loopFocus, setLoopFocus] = useState<boolean>(true)
  const [usePrefixFilter, setUsePrefixFilter] = useState<boolean>(false)
  const [loadingMode, setLoadingMode] = useState<DemoLoadingMode>("idle")
  const [externalFilter, setExternalFilter] = useState<boolean>(false)
  const [catalogQuery, setCatalogQuery] = useState<string>("")

  const externallyFilteredCatalog = useMemo(() => {
    const query = catalogQuery.trim().toLowerCase()
    if (query.length === 0) {
      return CATALOG_ACTIONS
    }
    return CATALOG_ACTIONS.filter(
      (item) =>
        item.label.toLowerCase().includes(query) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(query)),
    )
  }, [catalogQuery])

  const cycleLoadingMode = () => {
    setLoadingMode((prev) =>
      prev === "idle"
        ? "indeterminate"
        : prev === "indeterminate"
          ? "determinate"
          : "idle",
    )
  }

  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-medium text-muted-foreground">
            Declarative commands
          </h4>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setLoopFocus((prev) => !prev)}
            >
              Loop: {loopFocus ? "On" : "Off"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setUsePrefixFilter((prev) => !prev)}
            >
              Filter: {usePrefixFilter ? "Prefix" : "Collator"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={cycleLoadingMode}
            >
              Loading: {loadingMode}
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-border">
          <CommandPanel
            loopFocus={loopFocus}
            filter={usePrefixFilter ? PREFIX_FILTER : undefined}
          >
            <CommandPanelInput placeholder="Filter inline commands…" />
            <CommandPanelList aria-label="Inline commands">
              <CommandPanelGroup heading="Quick Actions">
                <CommandPanelItem
                  value="inline-calendar"
                  keywords={["schedule", "events"]}
                  onSelect={() => setLastCommand("Calendar")}
                >
                  <CalendarIcon />
                  <span>Calendar</span>
                  <CommandPanelShortcut>⌘C</CommandPanelShortcut>
                </CommandPanelItem>
                <CommandPanelItem
                  value="inline-settings"
                  keywords={["config", "preferences"]}
                  onSelect={() => setLastCommand("Settings")}
                >
                  <SettingsIcon />
                  <span>Settings</span>
                  <CommandPanelShortcut>⌘,</CommandPanelShortcut>
                </CommandPanelItem>
                <CommandPanelItem
                  value="inline-billing"
                  keywords={["invoices", "subscription"]}
                  disabled
                  onSelect={() => setLastCommand("Billing")}
                >
                  <CreditCardIcon />
                  <span>Billing (Admin only)</span>
                </CommandPanelItem>
              </CommandPanelGroup>
              <CommandPanelSeparator />
              <CommandPanelGroup heading="Workspace">
                <CommandPanelItem
                  value="inline-projects"
                  keywords={["folders", "repositories"]}
                  onSelect={() => setLastCommand("Projects")}
                >
                  <FolderIcon />
                  <span>Projects</span>
                </CommandPanelItem>
                <CommandPanelItem
                  value="inline-profile"
                  keywords={["account", "team"]}
                  onSelect={() => setLastCommand("Profile")}
                >
                  <UserIcon />
                  <span>Profile</span>
                </CommandPanelItem>
              </CommandPanelGroup>
            </CommandPanelList>
            <CommandPanelEmpty>No results found.</CommandPanelEmpty>
            {loadingMode === "indeterminate" ? (
              <CommandPanelLoading label="Loading inline commands">
                Loading commands…
              </CommandPanelLoading>
            ) : loadingMode === "determinate" ? (
              <CommandPanelLoading
                progress={65}
                label="Indexing inline commands"
              >
                Indexing workspace (65%)…
              </CommandPanelLoading>
            ) : null}
            <CommandPanelFooter>
              <span>↑↓ Navigate</span>
              <span>↵ Select</span>
            </CommandPanelFooter>
          </CommandPanel>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-medium text-muted-foreground">
            Virtualized collection &amp; external filter
          </h4>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setExternalFilter((prev) => !prev)}
          >
            Mode: {externalFilter ? "filteredItems" : "items"}
          </Button>
        </div>

        <div className="rounded-xl border border-border">
          <CommandPanel<CatalogAction>
            virtualized
            items={CATALOG_ACTIONS}
            filteredItems={
              externalFilter ? externallyFilteredCatalog : undefined
            }
            shouldFilter={!externalFilter}
            itemToStringValue={getCatalogLabel}
            value={catalogQuery}
            onValueChange={setCatalogQuery}
          >
            <CommandPanelInput placeholder="Filter catalog actions…" />
            <CommandPanelList aria-label="Catalog commands">
              <CommandPanelCollection>
                {(item: CatalogAction, index: number) => (
                  <CommandPanelItem<CatalogAction>
                    key={item.id}
                    value={item}
                    index={index}
                    keywords={item.keywords}
                    onSelect={(selected) => setLastCommand(selected.label)}
                  >
                    <RocketIcon />
                    <span>{item.label}</span>
                  </CommandPanelItem>
                )}
              </CommandPanelCollection>
            </CommandPanelList>
            <CommandPanelEmpty>No catalog commands found.</CommandPanelEmpty>
          </CommandPanel>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Last command:{" "}
        <span className="font-medium text-foreground">{lastCommand}</span>
      </p>
    </div>
  )
}
