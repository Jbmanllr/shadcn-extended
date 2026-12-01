"use client"

import { useState } from "react"
import { ArchiveIcon, CopyIcon, DownloadIcon, Trash2Icon } from "lucide-react"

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
  type ResponsiveActionBarSurface,
} from "@/components/ui/responsive-action-bar"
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

const DRAWER_PRESET_RESPONSIVE: ResponsiveInput<ResponsiveActionBarSurface> =
  "md"
const SHEET_PRESET_RESPONSIVE: ResponsiveInput<ResponsiveActionBarSurface> = {
  base: { surface: "sheet", edge: "bottom" },
  lg: "bar",
}

/**
 * Runnable demo showcasing a selectable data table driving `ResponsiveActionBar`
 * with primary actions, a disabled action (`focusableWhenDisabled`), a responsive
 * `Overflow` menu with nested `Sub` and `CheckboxItem`, and opt-in non-modal
 * Drawer / Sheet presets.
 */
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={preset === "bar" ? "default" : "outline"}
            size="sm"
            onClick={() => setPreset("bar")}
          >
            Floating Bar
          </Button>
          <Button
            variant={preset === "drawer" ? "default" : "outline"}
            size="sm"
            onClick={() => setPreset("drawer")}
          >
            Non-Modal Drawer
          </Button>
          <Button
            variant={preset === "sheet" ? "default" : "outline"}
            size="sm"
            onClick={() => setPreset("sheet")}
          >
            Non-Modal Sheet
          </Button>
        </div>
        <span className="text-xs text-muted-foreground">
          Selected: {selectedCount} · Last action: {lastAction}
        </span>
      </div>

      <div className="overflow-hidden rounded-lg border">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2">
                <span className="sr-only">Select</span>
              </th>
              <th className="px-3 py-2 font-medium">Document</th>
              <th className="px-3 py-2 font-medium">Owner</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {DEMO_ITEMS.map((item) => {
              const checked = selectedIds.includes(item.id)
              return (
                <tr key={item.id} className="border-b last:border-b-0">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Select ${item.name}`}
                      checked={checked}
                      onChange={() => toggleRow(item.id)}
                    />
                  </td>
                  <td className="px-3 py-2 font-medium">{item.name}</td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {item.owner}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {item.status}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <ResponsiveActionBar
        responsive={activeResponsive}
        open={selectedCount > 0}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            clearSelection()
          }
        }}
        drawerProps={
          preset === "drawer"
            ? {
                snapPoints: ["96px", 0.45],
                showSwipeHandle: true,
              }
            : undefined
        }
      >
        <ResponsiveActionBarContent position="sticky" anchor="bottom">
          <ResponsiveActionBarTitle>Bulk Actions</ResponsiveActionBarTitle>
          <ResponsiveActionBarDescription>
            Apply an action to the selected documents while continuing to edit
            your selection.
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
              variant="destructive"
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
                <ResponsiveActionBarOverflowTitle>
                  More Actions
                </ResponsiveActionBarOverflowTitle>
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
