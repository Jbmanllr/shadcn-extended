"use client"

import { useState } from "react"
import { ArchiveIcon, CopyIcon, DownloadIcon, Trash2Icon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarClear,
  ResponsiveActionBarContent,
  ResponsiveActionBarCount,
  ResponsiveActionBarDescription,
  ResponsiveActionBarGroup,
  ResponsiveActionBarOverflow,
  ResponsiveActionBarOverflowCheckboxItem,
  ResponsiveActionBarOverflowContent,
  ResponsiveActionBarOverflowGroup,
  ResponsiveActionBarOverflowHeader,
  ResponsiveActionBarOverflowItem,
  ResponsiveActionBarOverflowLabel,
  ResponsiveActionBarOverflowSeparator,
  ResponsiveActionBarOverflowShortcut,
  ResponsiveActionBarOverflowSub,
  ResponsiveActionBarOverflowSubContent,
  ResponsiveActionBarOverflowSubTrigger,
  ResponsiveActionBarOverflowTitle,
  ResponsiveActionBarOverflowTrigger,
  ResponsiveActionBarSelection,
  ResponsiveActionBarSeparator,
  ResponsiveActionBarTitle,
  type ResponsiveActionBarDrawerProps,
  type ResponsiveActionBarSurface,
} from "@/components/ui/responsive-action-bar"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import type { ResponsiveInput } from "@/lib/responsive-engine"

interface DemoItem {
  readonly id: string
  readonly name: string
  readonly owner: string
  readonly status: "Active" | "Draft" | "Locked"
}

const DEMO_ITEMS: readonly DemoItem[] = [
  { id: "doc-1", name: "Q4 Launch Plan", owner: "Ada", status: "Active" },
  { id: "doc-2", name: "Design Tokens Spec", owner: "Grace", status: "Draft" },
  {
    id: "doc-3",
    name: "Accessibility Audit",
    owner: "Linus",
    status: "Active",
  },
  {
    id: "doc-4",
    name: "Billing Migration",
    owner: "Margaret",
    status: "Locked",
  },
]

type BarPreset = "bar" | "drawer" | "sheet"

function isBarPreset(value: string | undefined): value is BarPreset {
  return value === "bar" || value === "drawer" || value === "sheet"
}

const DEFAULT_BAR_RESPONSIVE: ResponsiveInput<ResponsiveActionBarSurface> = {
  base: "bar",
}
const DRAWER_PRESET_RESPONSIVE: ResponsiveInput<ResponsiveActionBarSurface> =
  "md"
const SHEET_PRESET_RESPONSIVE: ResponsiveInput<ResponsiveActionBarSurface> = {
  base: { surface: "sheet", edge: "bottom" },
  lg: "bar",
}
const DRAWER_PRESET_DRAWER_PROPS: ResponsiveActionBarDrawerProps = {
  snapPoints: ["168px", 0.45],
  showSwipeHandle: true,
}

export function ResponsiveActionBarDemo() {
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([
    "doc-1",
    "doc-2",
  ])
  const [preset, setPreset] = useState<BarPreset>("bar")
  const [notifyOwners, setNotifyOwners] = useState(true)
  const [lastAction, setLastAction] = useState<string>("Ready")

  const selectedCount = selectedIds.length
  const hasLockedSelection = selectedIds.some(
    (id) => DEMO_ITEMS.find((item) => item.id === id)?.status === "Locked",
  )

  const toggleRow = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  const clearSelection = () => {
    setSelectedIds([])
    setLastAction("Cleared selection")
  }

  const activeResponsive =
    preset === "drawer"
      ? DRAWER_PRESET_RESPONSIVE
      : preset === "sheet"
        ? SHEET_PRESET_RESPONSIVE
        : undefined
  const resolvedSurface = useResponsiveSurface(
    activeResponsive ?? DEFAULT_BAR_RESPONSIVE,
    "bar",
  )
  const desktopPresetHint =
    resolvedSurface.surface === "bar" && preset === "drawer"
      ? "Drawer activates below md"
      : resolvedSurface.surface === "bar" && preset === "sheet"
        ? "Sheet activates below lg"
        : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            aria-label="Action bar surface preset"
            variant="outline"
            size="sm"
            className="max-w-full flex-wrap"
            value={[preset]}
            onValueChange={(nextValues) => {
              const selected = nextValues[0]
              if (isBarPreset(selected)) {
                setPreset(selected)
              }
            }}
          >
            <ToggleGroupItem value="bar">Floating Bar</ToggleGroupItem>
            <ToggleGroupItem value="drawer">Non-Modal Drawer</ToggleGroupItem>
            <ToggleGroupItem value="sheet">Non-Modal Sheet</ToggleGroupItem>
          </ToggleGroup>
          <Badge variant="secondary">Surface: {resolvedSurface.surface}</Badge>
          {desktopPresetHint !== null ? (
            <span className="text-xs text-muted-foreground">
              {desktopPresetHint}
            </span>
          ) : null}
        </div>
        <span className="text-xs text-muted-foreground">
          Selected: {selectedCount} · Last action: {lastAction}
        </span>
      </div>

      <ul aria-label="Selectable documents" className="flex flex-col gap-2">
        {DEMO_ITEMS.map((item) => {
          const selected = selectedIds.includes(item.id)
          return (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
            >
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium text-foreground">
                  {item.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {item.owner} · {item.status}
                </span>
              </div>
              <Button
                variant={selected ? "secondary" : "outline"}
                size="sm"
                onClick={() => toggleRow(item.id)}
              >
                {selected ? "Deselect" : "Select"}
                <span className="sr-only"> {item.name}</span>
              </Button>
            </li>
          )
        })}
      </ul>

      <ResponsiveActionBar
        responsive={activeResponsive}
        open={selectedCount > 0}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            clearSelection()
          }
        }}
        drawerProps={
          preset === "drawer" ? DRAWER_PRESET_DRAWER_PROPS : undefined
        }
      >
        <ResponsiveActionBarContent position="sticky" anchor="bottom">
          <ResponsiveActionBarTitle>Bulk Actions</ResponsiveActionBarTitle>
          <ResponsiveActionBarDescription>
            Run bulk actions on selected documents.
          </ResponsiveActionBarDescription>

          <ResponsiveActionBarSelection>
            <ResponsiveActionBarCount>
              {selectedCount} selected
            </ResponsiveActionBarCount>
            <ResponsiveActionBarClear />
          </ResponsiveActionBarSelection>

          <ResponsiveActionBarSeparator />

          <ResponsiveActionBarGroup>
            <ResponsiveActionBarAction
              onClick={() =>
                setLastAction(`Archived ${selectedCount} document(s)`)
              }
            >
              <ArchiveIcon data-icon="inline-start" />
              Archive
            </ResponsiveActionBarAction>
            <ResponsiveActionBarAction
              variant="outline"
              disabled={hasLockedSelection}
              onClick={() =>
                setLastAction(`Deleted ${selectedCount} document(s)`)
              }
            >
              <Trash2Icon data-icon="inline-start" />
              Delete
            </ResponsiveActionBarAction>

            <ResponsiveActionBarOverflow>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowHeader>
                  <ResponsiveActionBarOverflowTitle>
                    More Actions
                  </ResponsiveActionBarOverflowTitle>
                </ResponsiveActionBarOverflowHeader>
                <ResponsiveActionBarOverflowGroup>
                  <ResponsiveActionBarOverflowLabel>
                    Bulk Operations
                  </ResponsiveActionBarOverflowLabel>
                  <ResponsiveActionBarOverflowItem
                    onClick={() =>
                      setLastAction(`Duplicated ${selectedCount} document(s)`)
                    }
                  >
                    <CopyIcon />
                    Duplicate
                    <ResponsiveActionBarOverflowShortcut>
                      ⌘D
                    </ResponsiveActionBarOverflowShortcut>
                  </ResponsiveActionBarOverflowItem>
                  <ResponsiveActionBarOverflowItem
                    onClick={() =>
                      setLastAction(`Exported ${selectedCount} document(s)`)
                    }
                  >
                    <DownloadIcon />
                    Export CSV
                  </ResponsiveActionBarOverflowItem>
                  <ResponsiveActionBarOverflowCheckboxItem
                    checked={notifyOwners}
                    onCheckedChange={(checked) => setNotifyOwners(checked)}
                  >
                    Notify document owners
                  </ResponsiveActionBarOverflowCheckboxItem>
                </ResponsiveActionBarOverflowGroup>

                <ResponsiveActionBarOverflowSeparator />

                <ResponsiveActionBarOverflowSub>
                  <ResponsiveActionBarOverflowSubTrigger>
                    Move to folder
                  </ResponsiveActionBarOverflowSubTrigger>
                  <ResponsiveActionBarOverflowSubContent>
                    <ResponsiveActionBarOverflowGroup>
                      <ResponsiveActionBarOverflowItem
                        onClick={() =>
                          setLastAction(
                            `Moved ${selectedCount} document(s) to Archive`,
                          )
                        }
                      >
                        Archive
                      </ResponsiveActionBarOverflowItem>
                      <ResponsiveActionBarOverflowItem
                        onClick={() =>
                          setLastAction(
                            `Moved ${selectedCount} document(s) to Q1 Review`,
                          )
                        }
                      >
                        Q1 Review
                      </ResponsiveActionBarOverflowItem>
                    </ResponsiveActionBarOverflowGroup>
                  </ResponsiveActionBarOverflowSubContent>
                </ResponsiveActionBarOverflowSub>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarGroup>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>
    </div>
  )
}
