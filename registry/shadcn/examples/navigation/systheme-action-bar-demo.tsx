"use client"

import { useState } from "react"
import {
  ArchiveIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  Trash2Icon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeActionBar,
  SysthemeActionBarAction,
  SysthemeActionBarClear,
  SysthemeActionBarContent,
  SysthemeActionBarCount,
  SysthemeActionBarDescription,
  SysthemeActionBarGroup,
  SysthemeActionBarInput,
  SysthemeActionBarLink,
  SysthemeActionBarOverflow,
  SysthemeActionBarOverflowCheckboxItem,
  SysthemeActionBarOverflowContent,
  SysthemeActionBarOverflowGroup,
  SysthemeActionBarOverflowHeader,
  SysthemeActionBarOverflowItem,
  SysthemeActionBarOverflowLabel,
  SysthemeActionBarOverflowRadioGroup,
  SysthemeActionBarOverflowRadioItem,
  SysthemeActionBarOverflowSeparator,
  SysthemeActionBarOverflowShortcut,
  SysthemeActionBarOverflowSub,
  SysthemeActionBarOverflowSubContent,
  SysthemeActionBarOverflowSubTrigger,
  SysthemeActionBarOverflowTitle,
  SysthemeActionBarOverflowTrigger,
  SysthemeActionBarSelection,
  SysthemeActionBarSeparator,
  SysthemeActionBarTitle,
  type SysthemeActionBarDrawerProps,
  type SysthemeActionBarSurface,
} from "@/components/ui/systheme-action-bar"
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
type BarPosition = "sticky" | "fixed"
type BarAnchor = "bottom" | "top"
type AnnouncementsMode = "on" | "off"
type PriorityValue = "Standard" | "High" | "Urgent"

function isBarPreset(value: string | undefined): value is BarPreset {
  return value === "bar" || value === "drawer" || value === "sheet"
}

function isBarPosition(value: string | undefined): value is BarPosition {
  return value === "sticky" || value === "fixed"
}

function isBarAnchor(value: string | undefined): value is BarAnchor {
  return value === "bottom" || value === "top"
}

function isAnnouncementsMode(
  value: string | undefined,
): value is AnnouncementsMode {
  return value === "on" || value === "off"
}

function isPriorityValue(value: string | undefined): value is PriorityValue {
  return value === "Standard" || value === "High" || value === "Urgent"
}

const DEFAULT_BAR_RESPONSIVE: ResponsiveInput<SysthemeActionBarSurface> = {
  base: "bar",
}
const DRAWER_PRESET_RESPONSIVE: ResponsiveInput<SysthemeActionBarSurface> = "md"
const SHEET_PRESET_RESPONSIVE: ResponsiveInput<SysthemeActionBarSurface> = {
  base: "sheet-bottom",
  lg: "bar",
}
const DRAWER_PRESET_DRAWER_PROPS: SysthemeActionBarDrawerProps = {
  snapPoints: ["168px", 0.45],
  showSwipeHandle: true,
}

export function SysthemeActionBarDemo() {
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([
    "doc-1",
    "doc-2",
  ])
  const [preset, setPreset] = useState<BarPreset>("bar")
  const [barPosition, setBarPosition] = useState<BarPosition>("sticky")
  const [barAnchor, setBarAnchor] = useState<BarAnchor>("bottom")
  const [announcementsMode, setAnnouncementsMode] =
    useState<AnnouncementsMode>("on")
  const [notifyOwners, setNotifyOwners] = useState(true)
  const [priority, setPriority] = useState<PriorityValue>("Standard")
  const [tagInput, setTagInput] = useState("")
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
      <div className="flex flex-col gap-2">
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

        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            aria-label="Action bar position"
            variant="outline"
            size="sm"
            value={[barPosition]}
            onValueChange={(nextValues) => {
              const selected = nextValues[0]
              if (isBarPosition(selected)) {
                setBarPosition(selected)
              }
            }}
          >
            <ToggleGroupItem value="sticky">Sticky</ToggleGroupItem>
            <ToggleGroupItem value="fixed">Fixed</ToggleGroupItem>
          </ToggleGroup>

          <ToggleGroup
            aria-label="Action bar anchor"
            variant="outline"
            size="sm"
            value={[barAnchor]}
            onValueChange={(nextValues) => {
              const selected = nextValues[0]
              if (isBarAnchor(selected)) {
                setBarAnchor(selected)
              }
            }}
          >
            <ToggleGroupItem value="bottom">Bottom</ToggleGroupItem>
            <ToggleGroupItem value="top">Top</ToggleGroupItem>
          </ToggleGroup>

          <ToggleGroup
            aria-label="Action bar announcements"
            variant="outline"
            size="sm"
            value={[announcementsMode]}
            onValueChange={(nextValues) => {
              const selected = nextValues[0]
              if (isAnnouncementsMode(selected)) {
                setAnnouncementsMode(selected)
              }
            }}
          >
            <ToggleGroupItem value="on">Announcements On</ToggleGroupItem>
            <ToggleGroupItem value="off">Muted</ToggleGroupItem>
          </ToggleGroup>
        </div>

        <span className="text-xs text-muted-foreground">
          Selected: {selectedCount} · Priority: {priority} · Last action:{" "}
          {lastAction}
        </span>
      </div>

      <div
        className={
          barAnchor === "top"
            ? "grid grid-cols-1 grid-rows-[8rem_1fr] gap-3 md:grid-rows-[3.5rem_1fr]"
            : "grid grid-cols-1 grid-rows-[1fr_8rem] gap-3 md:grid-rows-[1fr_3.5rem]"
        }
      >
        <ul
          aria-label="Selectable documents"
          className={
            barAnchor === "top"
              ? "col-start-1 row-start-2 flex flex-col gap-2"
              : "col-start-1 row-start-1 flex flex-col gap-2"
          }
        >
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

        {selectedCount === 0 ? (
          <p
            className={
              barAnchor === "top"
                ? "col-start-1 row-start-1 flex items-center justify-center text-xs text-muted-foreground"
                : "col-start-1 row-start-2 flex items-center justify-center text-xs text-muted-foreground"
            }
          >
            Select one or more documents to open the action bar.
          </p>
        ) : null}

        <SysthemeActionBar
          responsive={activeResponsive}
          sheetSurface={sheetSurface}
          open={selectedCount > 0}
          announcements={announcementsMode === "off" ? false : undefined}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              clearSelection()
            }
          }}
          drawerProps={
            preset === "drawer" ? DRAWER_PRESET_DRAWER_PROPS : undefined
          }
        >
          <SysthemeActionBarContent
            position={barPosition}
            anchor={barAnchor}
            className="data-[position=sticky]:col-start-1 data-[position=sticky]:row-start-1 data-[position=sticky]:row-end-3 data-[position=sticky]:data-[anchor=bottom]:self-end data-[position=sticky]:data-[anchor=top]:self-start"
          >
            <SysthemeActionBarTitle>Bulk Actions</SysthemeActionBarTitle>
            <SysthemeActionBarDescription>
              Run bulk actions on selected documents.
            </SysthemeActionBarDescription>

            <SysthemeActionBarSelection>
              <SysthemeActionBarCount>
                {selectedCount} selected
              </SysthemeActionBarCount>
              <SysthemeActionBarClear />
            </SysthemeActionBarSelection>

            <SysthemeActionBarSeparator />

            <SysthemeActionBarGroup>
              <SysthemeActionBarAction
                onClick={() =>
                  setLastAction(`Archived ${selectedCount} document(s)`)
                }
              >
                <ArchiveIcon data-icon="inline-start" aria-hidden="true" />
                Archive
              </SysthemeActionBarAction>
              <SysthemeActionBarAction
                variant="outline"
                disabled={hasLockedSelection}
                onClick={() =>
                  setLastAction(`Deleted ${selectedCount} document(s)`)
                }
              >
                <Trash2Icon data-icon="inline-start" aria-hidden="true" />
                Delete
              </SysthemeActionBarAction>

              <SysthemeActionBarOverflow>
                <SysthemeActionBarOverflowTrigger />
                <SysthemeActionBarOverflowContent>
                  <SysthemeActionBarOverflowHeader>
                    <SysthemeActionBarOverflowTitle>
                      More Actions
                    </SysthemeActionBarOverflowTitle>
                  </SysthemeActionBarOverflowHeader>
                  <SysthemeActionBarOverflowGroup>
                    <SysthemeActionBarOverflowLabel>
                      Bulk Operations
                    </SysthemeActionBarOverflowLabel>
                    <SysthemeActionBarOverflowItem
                      onClick={() =>
                        setLastAction(`Duplicated ${selectedCount} document(s)`)
                      }
                    >
                      <CopyIcon aria-hidden="true" />
                      Duplicate
                      <SysthemeActionBarOverflowShortcut>
                        ⌘D
                      </SysthemeActionBarOverflowShortcut>
                    </SysthemeActionBarOverflowItem>
                    <SysthemeActionBarOverflowItem
                      onClick={() =>
                        setLastAction(`Exported ${selectedCount} document(s)`)
                      }
                    >
                      <DownloadIcon aria-hidden="true" />
                      Export CSV
                    </SysthemeActionBarOverflowItem>
                    <SysthemeActionBarOverflowCheckboxItem
                      checked={notifyOwners}
                      onCheckedChange={(checked) => setNotifyOwners(checked)}
                    >
                      Notify document owners
                    </SysthemeActionBarOverflowCheckboxItem>
                  </SysthemeActionBarOverflowGroup>

                  <SysthemeActionBarOverflowSeparator />

                  <SysthemeActionBarOverflowGroup>
                    <SysthemeActionBarOverflowLabel>
                      Priority
                    </SysthemeActionBarOverflowLabel>
                    <SysthemeActionBarOverflowRadioGroup
                      value={priority}
                      onValueChange={(nextValue) => {
                        if (isPriorityValue(nextValue)) {
                          setPriority(nextValue)
                          setLastAction(
                            `Set priority to ${nextValue} for ${selectedCount} document(s)`,
                          )
                        }
                      }}
                    >
                      <SysthemeActionBarOverflowRadioItem value="Standard">
                        Standard priority
                      </SysthemeActionBarOverflowRadioItem>
                      <SysthemeActionBarOverflowRadioItem value="High">
                        High priority
                      </SysthemeActionBarOverflowRadioItem>
                      <SysthemeActionBarOverflowRadioItem value="Urgent">
                        Urgent priority
                      </SysthemeActionBarOverflowRadioItem>
                    </SysthemeActionBarOverflowRadioGroup>
                  </SysthemeActionBarOverflowGroup>

                  <SysthemeActionBarOverflowSeparator />

                  <SysthemeActionBarOverflowSub>
                    <SysthemeActionBarOverflowSubTrigger>
                      Move to folder
                    </SysthemeActionBarOverflowSubTrigger>
                    <SysthemeActionBarOverflowSubContent>
                      <SysthemeActionBarOverflowGroup>
                        <SysthemeActionBarOverflowItem
                          onClick={() =>
                            setLastAction(
                              `Moved ${selectedCount} document(s) to Archive`,
                            )
                          }
                        >
                          Archive
                        </SysthemeActionBarOverflowItem>
                        <SysthemeActionBarOverflowItem
                          onClick={() =>
                            setLastAction(
                              `Moved ${selectedCount} document(s) to Q1 Review`,
                            )
                          }
                        >
                          Q1 Review
                        </SysthemeActionBarOverflowItem>
                      </SysthemeActionBarOverflowGroup>
                    </SysthemeActionBarOverflowSubContent>
                  </SysthemeActionBarOverflowSub>
                </SysthemeActionBarOverflowContent>
              </SysthemeActionBarOverflow>
            </SysthemeActionBarGroup>

            <SysthemeActionBarGroup>
              <SysthemeActionBarLink
                href="#action-bar-preview"
                onClick={(event) => {
                  event.preventDefault()
                  setLastAction(`Inspected ${selectedCount} document(s)`)
                }}
              >
                <ExternalLinkIcon data-icon="inline-start" aria-hidden="true" />
                Inspect
              </SysthemeActionBarLink>
              <SysthemeActionBarInput
                aria-label="Bulk tag"
                placeholder="Add tag…"
                value={tagInput}
                onChange={(event) => setTagInput(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.nativeEvent.isComposing &&
                    event.keyCode !== 229 &&
                    tagInput.trim().length > 0
                  ) {
                    setLastAction(
                      `Tagged ${selectedCount} document(s) as ${tagInput.trim()}`,
                    )
                    setTagInput("")
                  }
                }}
                className="h-7 w-28"
              />
            </SysthemeActionBarGroup>
          </SysthemeActionBarContent>
        </SysthemeActionBar>
      </div>
    </div>
  )
}
