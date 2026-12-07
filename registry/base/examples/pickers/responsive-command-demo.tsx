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
  ResponsiveCommand,
  ResponsiveCommandCollection,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandLoading,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
  type ResponsiveCommandFilter,
} from "@/components/ui/responsive-command"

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

const PREFIX_FILTER: ResponsiveCommandFilter = (value, search) =>
  value.toLowerCase().startsWith(search.toLowerCase())

const getCatalogLabel = (item: CatalogAction): string => item.label

type DemoLoadingMode = "idle" | "indeterminate" | "determinate"

export function ResponsiveCommandDemo() {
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
          <ResponsiveCommand
            loopFocus={loopFocus}
            filter={usePrefixFilter ? PREFIX_FILTER : undefined}
          >
            <ResponsiveCommandInput placeholder="Filter inline commands…" />
            <ResponsiveCommandList aria-label="Inline commands">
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
                <ResponsiveCommandItem
                  value="inline-billing"
                  keywords={["invoices", "subscription"]}
                  disabled
                  onSelect={() => setLastCommand("Billing")}
                >
                  <CreditCardIcon />
                  <span>Billing (Admin only)</span>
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
            {loadingMode === "indeterminate" ? (
              <ResponsiveCommandLoading label="Loading inline commands">
                Loading commands…
              </ResponsiveCommandLoading>
            ) : loadingMode === "determinate" ? (
              <ResponsiveCommandLoading
                progress={65}
                label="Indexing inline commands"
              >
                Indexing workspace (65%)…
              </ResponsiveCommandLoading>
            ) : null}
            <ResponsiveCommandFooter>
              <span>↑↓ Navigate</span>
              <span>↵ Select</span>
            </ResponsiveCommandFooter>
          </ResponsiveCommand>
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
          <ResponsiveCommand<CatalogAction>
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
            <ResponsiveCommandInput placeholder="Filter catalog actions…" />
            <ResponsiveCommandList aria-label="Catalog commands">
              <ResponsiveCommandCollection>
                {(item: CatalogAction, index: number) => (
                  <ResponsiveCommandItem<CatalogAction>
                    key={item.id}
                    value={item}
                    index={index}
                    keywords={item.keywords}
                    onSelect={(selected) => setLastCommand(selected.label)}
                  >
                    <RocketIcon />
                    <span>{item.label}</span>
                  </ResponsiveCommandItem>
                )}
              </ResponsiveCommandCollection>
            </ResponsiveCommandList>
            <ResponsiveCommandEmpty>
              No catalog commands found.
            </ResponsiveCommandEmpty>
          </ResponsiveCommand>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Last command:{" "}
        <span className="font-medium text-foreground">{lastCommand}</span>
      </p>
    </div>
  )
}
