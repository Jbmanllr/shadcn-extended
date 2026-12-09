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
  SysthemeCommand,
  SysthemeCommandCollection,
  SysthemeCommandEmpty,
  SysthemeCommandFooter,
  SysthemeCommandGroup,
  SysthemeCommandInput,
  SysthemeCommandItem,
  SysthemeCommandList,
  SysthemeCommandLoading,
  SysthemeCommandSeparator,
  SysthemeCommandShortcut,
  type SysthemeCommandFilter,
} from "@/components/ui/systheme-command"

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

const PREFIX_FILTER: SysthemeCommandFilter = (value, search) =>
  value.toLowerCase().startsWith(search.toLowerCase())

const getCatalogLabel = (item: CatalogAction): string => item.label

type DemoLoadingMode = "idle" | "indeterminate" | "determinate"

export function SysthemeCommandDemo() {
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
          <SysthemeCommand
            loopFocus={loopFocus}
            filter={usePrefixFilter ? PREFIX_FILTER : undefined}
          >
            <SysthemeCommandInput placeholder="Filter inline commands…" />
            <SysthemeCommandList aria-label="Inline commands">
              <SysthemeCommandGroup heading="Quick Actions">
                <SysthemeCommandItem
                  value="inline-calendar"
                  keywords={["schedule", "events"]}
                  onSelect={() => setLastCommand("Calendar")}
                >
                  <CalendarIcon />
                  <span>Calendar</span>
                  <SysthemeCommandShortcut>⌘C</SysthemeCommandShortcut>
                </SysthemeCommandItem>
                <SysthemeCommandItem
                  value="inline-settings"
                  keywords={["config", "preferences"]}
                  onSelect={() => setLastCommand("Settings")}
                >
                  <SettingsIcon />
                  <span>Settings</span>
                  <SysthemeCommandShortcut>⌘,</SysthemeCommandShortcut>
                </SysthemeCommandItem>
                <SysthemeCommandItem
                  value="inline-billing"
                  keywords={["invoices", "subscription"]}
                  disabled
                  onSelect={() => setLastCommand("Billing")}
                >
                  <CreditCardIcon />
                  <span>Billing (Admin only)</span>
                </SysthemeCommandItem>
              </SysthemeCommandGroup>
              <SysthemeCommandSeparator />
              <SysthemeCommandGroup heading="Workspace">
                <SysthemeCommandItem
                  value="inline-projects"
                  keywords={["folders", "repositories"]}
                  onSelect={() => setLastCommand("Projects")}
                >
                  <FolderIcon />
                  <span>Projects</span>
                </SysthemeCommandItem>
                <SysthemeCommandItem
                  value="inline-profile"
                  keywords={["account", "team"]}
                  onSelect={() => setLastCommand("Profile")}
                >
                  <UserIcon />
                  <span>Profile</span>
                </SysthemeCommandItem>
              </SysthemeCommandGroup>
            </SysthemeCommandList>
            <SysthemeCommandEmpty>No results found.</SysthemeCommandEmpty>
            {loadingMode === "indeterminate" ? (
              <SysthemeCommandLoading label="Loading inline commands">
                Loading commands…
              </SysthemeCommandLoading>
            ) : loadingMode === "determinate" ? (
              <SysthemeCommandLoading
                progress={65}
                label="Indexing inline commands"
              >
                Indexing workspace (65%)…
              </SysthemeCommandLoading>
            ) : null}
            <SysthemeCommandFooter>
              <span>↑↓ Navigate</span>
              <span>↵ Select</span>
            </SysthemeCommandFooter>
          </SysthemeCommand>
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
          <SysthemeCommand<CatalogAction>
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
            <SysthemeCommandInput placeholder="Filter catalog actions…" />
            <SysthemeCommandList aria-label="Catalog commands">
              <SysthemeCommandCollection>
                {(item: CatalogAction, index: number) => (
                  <SysthemeCommandItem<CatalogAction>
                    key={item.id}
                    value={item}
                    index={index}
                    keywords={item.keywords}
                    onSelect={(selected) => setLastCommand(selected.label)}
                  >
                    <RocketIcon />
                    <span>{item.label}</span>
                  </SysthemeCommandItem>
                )}
              </SysthemeCommandCollection>
            </SysthemeCommandList>
            <SysthemeCommandEmpty>
              No catalog commands found.
            </SysthemeCommandEmpty>
          </SysthemeCommand>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Last command:{" "}
        <span className="font-medium text-foreground">{lastCommand}</span>
      </p>
    </div>
  )
}
