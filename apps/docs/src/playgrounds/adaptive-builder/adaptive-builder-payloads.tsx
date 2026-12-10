"use client"

import { Fragment, useRef, useState, type ReactNode } from "react"
import { cn } from "cn"
import { format } from "date-fns/format"
import {
  ArchiveIcon,
  CheckCircle2Icon,
  DownloadIcon,
  LayersIcon,
  MousePointerIcon,
  SmartphoneIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react"
import type { DateRange } from "react-day-picker"

import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { ByInput } from "@/components/ui/by-input"
import { Calendar } from "@/components/ui/calendar"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Combobox,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  CommandPanel,
  CommandPanelCollection,
  CommandPanelEmpty,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
} from "@/components/ui/command-panel"
import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerFooter,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerTimeSlots,
} from "@/components/ui/date-time-picker"
import {
  Drilldown,
  DrilldownTrigger,
  DrilldownView,
} from "@/components/ui/drilldown"
import {
  createFacetItems,
  FacetedFilterClear,
  FacetedFilterEmpty,
  FacetedFilterFooter,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterSelectAll,
} from "@/components/ui/faceted-filter"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import { Label } from "@/components/ui/label"
import {
  MenuCheckboxItem,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuList,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
} from "@/components/ui/menu-list"
import { NavLink, NavList, NavSection } from "@/components/ui/nav-list"
import {
  Navbar,
  NavbarBrand,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
} from "@/components/ui/navbar"
import {
  ScrollProgress,
  ScrollProgressBar,
  ScrollProgressRing,
  ScrollProgressSegments,
  ScrollProgressValue,
} from "@/components/ui/scroll-progress"
import { Switch } from "@/components/ui/switch"
import {
  TimePicker,
  TimePickerFooter,
  TimePickerNow,
  TimePickerPanel,
  TimePickerSlots,
} from "@/components/ui/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerDuration,
  TimeRangePickerFooter,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
} from "@/components/ui/time-range-picker"
import { useBreadcrumbCollapse } from "@/hooks/use-breadcrumb-collapse"
import type { UseDrilldownResult } from "@/hooks/use-drilldown"
import type { Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"
import type { TimeValue } from "@systheme/time/format"
import type { CompleteTimeRange } from "@systheme/time/range"

import type {
  BuilderMenuSubMode,
  BuilderNavMode,
  BuilderOverlayContentId,
} from "./adaptive-builder-model"

export interface SampleProject {
  readonly id: string
  readonly name: string
  readonly owner: string
  readonly status: "Active" | "Review" | "Queued"
  readonly updated: string
}

export const SAMPLE_PROJECTS: readonly SampleProject[] = [
  {
    id: "systheme-core",
    name: "Systheme Core",
    owner: "Clara Moreau",
    status: "Active",
    updated: "2m ago",
  },
  {
    id: "docs-studio",
    name: "Docs Studio",
    owner: "Nadia Benali",
    status: "Review",
    updated: "18m ago",
  },
  {
    id: "picker-engine",
    name: "Temporal Pickers",
    owner: "Liam Chen",
    status: "Queued",
    updated: "1h ago",
  },
] as const

export interface CommandActionItem {
  readonly value: string
  readonly label: string
  readonly hint: string
}

export const COMMAND_ITEMS: readonly CommandActionItem[] = [
  { value: "edit-profile", label: "Edit workspace profile", hint: "Overlay" },
  { value: "invite-member", label: "Invite team member", hint: "Team" },
  { value: "switch-theme", label: "Toggle color theme", hint: "UI" },
  { value: "export-tokens", label: "Export design tokens", hint: "Build" },
] as const

export const FRAMEWORK_OPTIONS: readonly string[] = [
  "React Router",
  "Next.js",
  "TanStack Start",
  "Astro",
  "Vite SPA",
] as const

export const FACET_ITEMS = createFacetItems([
  { value: "backlog", label: "Backlog", count: 14 },
  { value: "todo", label: "Todo", count: 9 },
  { value: "in-progress", label: "In Progress", count: 6 },
  { value: "done", label: "Done", count: 23 },
])

export interface SelectableDoc {
  readonly id: string
  readonly name: string
  readonly owner: string
}

export const SELECTABLE_DOCS: readonly SelectableDoc[] = [
  { id: "doc-1", name: "Q4 Launch Plan", owner: "Ada" },
  { id: "doc-2", name: "Design Tokens Spec", owner: "Grace" },
  { id: "doc-3", name: "Accessibility Audit", owner: "Linus" },
] as const

export interface StudioBreadcrumbSegment {
  readonly id: string
  readonly label: string
  readonly href: string
}

export const STUDIO_BREADCRUMB_ITEMS: readonly StudioBreadcrumbSegment[] = [
  { id: "home", label: "Home", href: "/" },
  { id: "workspace", label: "Workspace", href: "/workspace" },
  {
    id: "design-system",
    label: "Design System",
    href: "/workspace/design-system",
  },
  {
    id: "components",
    label: "Components",
    href: "/workspace/design-system/components",
  },
  {
    id: "breadcrumb",
    label: "Breadcrumb",
    href: "/workspace/design-system/components/breadcrumb",
  },
] as const

export const STUDIO_BREADCRUMB_COLLAPSE_RULES = {
  base: 2,
  sm: 3,
  md: 4,
  lg: Infinity,
} as const

export const STUDIO_TIME_ZONE = "America/New_York"
export const INITIAL_STUDIO_DATE = new Date("2026-06-15T12:00:00.000Z")
export const INITIAL_STUDIO_DATE_RANGE: DateRange = {
  from: new Date("2026-06-15T12:00:00.000Z"),
  to: new Date("2026-06-19T12:00:00.000Z"),
}
export const INITIAL_STUDIO_TIME: TimeValue = "09:30"
export const INITIAL_STUDIO_TIME_RANGE: CompleteTimeRange = {
  from: "09:00",
  to: "10:30",
}
export const INITIAL_STUDIO_DATE_TIME = new Date("2026-06-15T14:30:00.000Z")

export type BuilderDrilldownView =
  "root" | "notifications" | "quiet-hours" | "security" | "two-factor"

export interface StagedDraftSummary {
  readonly isDirty: boolean
  readonly draftLabel: string
  readonly committedLabel: string
}

export interface StudioPayloadContext {
  readonly overlayContent: BuilderOverlayContentId
  readonly syncOverlay: boolean
  readonly useStagedFlow: boolean
  readonly stagedSummary: StagedDraftSummary | null
  readonly onCommitStaged: () => void
  readonly onDiscardStaged: () => void
  readonly onCloseOverlay: () => void

  // Form
  readonly projectName: string
  readonly onProjectNameChange: (value: string) => void
  readonly projectRole: string
  readonly onProjectRoleChange: (value: string) => void
  readonly savedCount: number
  readonly onSave: () => void

  // Drilldown
  readonly drilldown: UseDrilldownResult<BuilderDrilldownView>
  readonly menuDrilldown: UseDrilldownResult<string>
  readonly navDrilldown: UseDrilldownResult<string>
  readonly pushEnabled: boolean
  readonly onPushEnabledChange: (checked: boolean) => void
  readonly quietEnabled: boolean
  readonly onQuietEnabledChange: (checked: boolean) => void
  readonly twoFactorEnabled: boolean
  readonly onTwoFactorEnabledChange: (checked: boolean) => void

  // Menu
  readonly menuSubMode: BuilderMenuSubMode
  readonly pinned: boolean
  readonly onPinnedChange: (checked: boolean) => void
  readonly density: string
  readonly onDensityChange: (value: string) => void
  readonly lastMenuAction: string
  readonly onMenuAction: (action: string) => void

  // Nav
  readonly navMode: BuilderNavMode
  readonly activePath: string
  readonly onActivePathChange: (path: string) => void

  // Breadcrumb
  readonly activeBreadcrumbId: string
  readonly onSelectBreadcrumb: (id: string) => void

  // Command
  readonly lastCommand: string | null
  readonly onSelectCommand: (label: string) => void

  // Pickers (overlay-bound: staged draft or direct committed)
  readonly overlayDate: Date | undefined
  readonly onOverlayDateChange: (value: Date | undefined) => void
  readonly overlayDateRange: DateRange | undefined
  readonly onOverlayDateRangeChange: (value: DateRange | undefined) => void
  readonly overlayTime: TimeValue
  readonly onOverlayTimeChange: (value: TimeValue) => void
  readonly overlayTimeRange: CompleteTimeRange | null
  readonly onOverlayTimeRangeChange: (value: CompleteTimeRange | null) => void
  readonly overlayDateTime: Date | undefined
  readonly onOverlayDateTimeChange: (value: Date | undefined) => void
  readonly overlayFacets: readonly string[]
  readonly onOverlayFacetsChange: (value: readonly string[]) => void
  readonly overlayFramework: string | null
  readonly onOverlayFrameworkChange: (value: string | null) => void

  // Bulk actions
  readonly selectedDocIds: readonly string[]
  readonly onToggleDoc: (id: string) => void
  readonly onToggleAllDocs: () => void
  readonly onClearDocs: () => void
  readonly onRunBulkAction: (action: string) => void
  readonly lastBulkAction: string

  // Breakpoint swapper
  readonly activeBreakpoint: Breakpoint
  readonly explicitOverlayBreakpoints: readonly Breakpoint[]
  readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
}

export function formatDateShort(date: Date | undefined): string {
  if (date === undefined) {
    return "None"
  }
  return format(date, "MMM d, yyyy")
}

export function formatDateRangeShort(range: DateRange | undefined): string {
  if (range?.from === undefined) {
    return "None"
  }
  if (range.to === undefined) {
    return format(range.from, "MMM d")
  }
  return `${format(range.from, "MMM d")} – ${format(range.to, "MMM d")}`
}

export function formatDateTimeShort(date: Date | undefined): string {
  if (date === undefined) {
    return "None"
  }
  return format(date, "MMM d, HH:mm")
}

export interface OverlayHeaderCopy {
  readonly triggerLabel: string
  readonly title: string
  readonly description: string
}

export function getOverlayHeaderCopy(
  content: BuilderOverlayContentId,
): OverlayHeaderCopy {
  switch (content) {
    case "form":
      return {
        triggerLabel: "Edit project",
        title: "Edit project",
        description: "Changes stay synced across breakpoints.",
      }
    case "drilldown":
      return {
        triggerLabel: "Edit project",
        title: "Workspace settings",
        description: "Multi-view useDrilldown() stack preserved across tiers.",
      }
    case "menu-list":
      return {
        triggerLabel: "Document actions",
        title: "Document actions",
        description: "Polymorphic MenuList sharing items with desktop menus.",
      }
    case "nav-list":
      return {
        triggerLabel: "Navigation menu",
        title: "Workspace navigation",
        description: "Polymorphic NavList synced with desktop NavigationMenu.",
      }
    case "command-panel":
      return {
        triggerLabel: "Open command palette",
        title: "Command palette",
        description: "Searchable CommandPanel embedded inside any overlay.",
      }
    case "calendar":
      return {
        triggerLabel: "Pick date",
        title: "Select launch date",
        description: "Stock Calendar sharing selection across breakpoints.",
      }
    case "calendar-range":
      return {
        triggerLabel: "Pick date range",
        title: "Select sprint window",
        description: "Stock Calendar in range mode.",
      }
    case "time-picker":
      return {
        triggerLabel: "Pick time",
        title: "Meeting time",
        description: "Inline TimePickerPanel slots synced across tiers.",
      }
    case "time-range-picker":
      return {
        triggerLabel: "Pick time range",
        title: "Book focus block",
        description: "Inline TimeRangePickerPanel with live duration.",
      }
    case "date-time-picker":
      return {
        triggerLabel: "Pick date & time",
        title: "Schedule kickoff",
        description: "Inline DateTimePickerPanel combining date and slots.",
      }
    case "faceted-filter":
      return {
        triggerLabel: "Filter status",
        title: "Filter by status",
        description: "Embedded FacetedFilterInline synced with popover mode.",
      }
    case "combobox-inline":
      return {
        triggerLabel: "Choose framework",
        title: "Target framework",
        description: "Inline Combobox sharing value with desktop Combobox.",
      }
    case "bulk-actions":
      return {
        triggerLabel: "Bulk actions",
        title: "Selected documents",
        description: "Mobile bulk drawer synced with desktop ActionBar.",
      }
    case "breadcrumb-trail":
      return {
        triggerLabel: "Show collapsed breadcrumbs",
        title: "Navigate to",
        description: "Collapsed middle segments from useBreadcrumbCollapse().",
      }
  }
}

export function BreakpointSwapper({
  syncOverlay,
  activeBreakpoint,
  explicitOverlayBreakpoints,
  onSwitchBreakpoint,
  label,
}: {
  readonly syncOverlay: boolean
  readonly activeBreakpoint: Breakpoint
  readonly explicitOverlayBreakpoints: readonly Breakpoint[]
  readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
  readonly label?: string | undefined
}) {
  if (
    onSwitchBreakpoint === undefined ||
    explicitOverlayBreakpoints.length <= 1
  ) {
    return null
  }
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/40 p-2.5">
      <span className="text-xs font-medium text-foreground">
        {label ??
          (syncOverlay
            ? "Swap breakpoint while open (stays open):"
            : "Swap breakpoint while open (closes without hook):")}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {explicitOverlayBreakpoints.map((bp) => (
          <Button
            key={bp}
            size="xs"
            variant={bp === activeBreakpoint ? "default" : "outline"}
            onClick={() => {
              onSwitchBreakpoint(bp)
            }}
          >
            {bp}
          </Button>
        ))}
      </div>
    </div>
  )
}

export function SharedMenuItems({
  pinned,
  onPinnedChange,
  density,
  onDensityChange,
  onAction,
}: {
  readonly pinned: boolean
  readonly onPinnedChange: (checked: boolean) => void
  readonly density: string
  readonly onDensityChange: (value: string) => void
  readonly onAction: (action: string) => void
}) {
  return (
    <>
      <MenuGroup>
        <MenuLabel>Document</MenuLabel>
        <MenuItem
          onClick={() => {
            onAction("Rename")
          }}
        >
          Rename
          <MenuShortcut>⌘R</MenuShortcut>
        </MenuItem>
        <MenuItem
          onClick={() => {
            onAction("Duplicate")
          }}
        >
          Duplicate
          <MenuShortcut>⌘D</MenuShortcut>
        </MenuItem>
        <MenuSub id="share" label="Share">
          <MenuSubTrigger>Share</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem
              onClick={() => {
                onAction("Copy link")
              }}
            >
              Copy link
            </MenuItem>
            <MenuSub id="export" label="Export">
              <MenuSubTrigger>Export</MenuSubTrigger>
              <MenuSubContent>
                <MenuItem
                  onClick={() => {
                    onAction("Export PDF")
                  }}
                >
                  Export PDF
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    onAction("Export Markdown")
                  }}
                >
                  Export Markdown
                </MenuItem>
              </MenuSubContent>
            </MenuSub>
          </MenuSubContent>
        </MenuSub>
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup>
        <MenuLabel>View</MenuLabel>
        <MenuCheckboxItem
          checked={pinned}
          onCheckedChange={(next) => {
            onPinnedChange(next)
          }}
        >
          Pin to sidebar
        </MenuCheckboxItem>
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup>
        <MenuLabel>Density</MenuLabel>
        <MenuRadioGroup
          value={density}
          onValueChange={(next) => {
            if (typeof next === "string") {
              onDensityChange(next)
            }
          }}
        >
          <MenuRadioItem value="compact">Compact</MenuRadioItem>
          <MenuRadioItem value="comfortable">Comfortable</MenuRadioItem>
        </MenuRadioGroup>
      </MenuGroup>
      <MenuSeparator />
      <MenuItem
        variant="destructive"
        onClick={() => {
          onAction("Delete")
        }}
      >
        Delete
        <MenuShortcut>⌫</MenuShortcut>
      </MenuItem>
    </>
  )
}

export function SharedNavItems({
  activePath,
  onSelectPath,
}: {
  readonly activePath: string
  readonly onSelectPath: (path: string) => void
}) {
  return (
    <>
      <NavSection
        value="products"
        title="Products"
        description="Analytics dashboards and developer SDKs."
      >
        <NavLink
          href="#analytics"
          active={activePath === "#analytics"}
          onClick={(event) => {
            event.preventDefault()
            onSelectPath("#analytics")
          }}
        >
          Analytics
        </NavLink>
        <NavSection
          value="developer-sdks"
          title="Developer SDKs"
          description="Client libraries and command-line tooling."
        >
          <NavLink
            href="#react-sdk"
            active={activePath === "#react-sdk"}
            onClick={(event) => {
              event.preventDefault()
              onSelectPath("#react-sdk")
            }}
          >
            React SDK
          </NavLink>
          <NavLink
            href="#cli-tools"
            active={activePath === "#cli-tools"}
            onClick={(event) => {
              event.preventDefault()
              onSelectPath("#cli-tools")
            }}
          >
            CLI Tools
          </NavLink>
        </NavSection>
      </NavSection>
      <NavLink
        href="#pricing"
        active={activePath === "#pricing"}
        onClick={(event) => {
          event.preventDefault()
          onSelectPath("#pricing")
        }}
      >
        Pricing
      </NavLink>
    </>
  )
}

export function StudioSelectableRows({
  selectedDocIds,
  onToggleDoc,
  onToggleAllDocs,
  lastBulkAction,
}: {
  readonly selectedDocIds: readonly string[]
  readonly onToggleDoc: (id: string) => void
  readonly onToggleAllDocs: () => void
  readonly lastBulkAction: string
}) {
  const allSelected = selectedDocIds.length === SELECTABLE_DOCS.length
  return (
    <div className="flex w-full max-w-md flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={onToggleAllDocs}
        >
          {allSelected ? "Clear all" : "Select all"}
        </Button>
        <Badge variant="outline">
          {selectedDocIds.length} selected · Last: {lastBulkAction}
        </Badge>
      </div>
      <ul
        aria-label="Selectable studio documents"
        className="flex w-full flex-col divide-y divide-border rounded-lg border border-border bg-card"
      >
        {SELECTABLE_DOCS.map((doc) => {
          const checked = selectedDocIds.includes(doc.id)
          const checkboxId = `adaptive-studio-doc-${doc.id}`
          return (
            <li
              key={doc.id}
              className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-muted/50"
            >
              <div className="flex items-center gap-2.5">
                <Checkbox
                  id={checkboxId}
                  checked={checked}
                  onCheckedChange={() => {
                    onToggleDoc(doc.id)
                  }}
                />
                <Label htmlFor={checkboxId} className="cursor-pointer">
                  {doc.name}
                </Label>
              </div>
              <span className="text-xs text-muted-foreground">{doc.owner}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function StagedDraftBanner({
  summary,
}: {
  readonly summary: StagedDraftSummary
}) {
  return (
    <div
      data-testid="adaptive-builder-staged-banner"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={summary.isDirty ? "default" : "secondary"}>
          {summary.isDirty ? "Draft (unsaved)" : "Synced"}
        </Badge>
        <span className="font-mono text-foreground">{summary.draftLabel}</span>
      </div>
      <span className="text-muted-foreground">
        Committed:{" "}
        <span className="font-mono text-foreground">
          {summary.committedLabel}
        </span>
      </span>
    </div>
  )
}

export function StudioFormBody({
  ctx,
}: {
  readonly ctx: StudioPayloadContext
}): ReactNode {
  return (
    <div className="flex flex-col gap-3 py-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="adaptive-builder-project-name">Project name</Label>
        <Input
          id="adaptive-builder-project-name"
          value={ctx.projectName}
          onChange={(event) => {
            ctx.onProjectNameChange(event.target.value)
          }}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="adaptive-builder-project-role">Owner role</Label>
        <Input
          id="adaptive-builder-project-role"
          value={ctx.projectRole}
          onChange={(event) => {
            ctx.onProjectRoleChange(event.target.value)
          }}
        />
      </div>

      <BreakpointSwapper
        syncOverlay={ctx.syncOverlay}
        activeBreakpoint={ctx.activeBreakpoint}
        explicitOverlayBreakpoints={ctx.explicitOverlayBreakpoints}
        onSwitchBreakpoint={ctx.onSwitchBreakpoint}
      />

      <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <span>
          {ctx.syncOverlay
            ? "Synced with useAdaptiveOverlay()"
            : "Stateless (no overlay hook)"}
        </span>
        {ctx.savedCount > 0 ? (
          <span className="inline-flex items-center gap-1 font-medium text-foreground">
            <CheckCircle2Icon aria-hidden="true" className="size-3.5" />
            Saved ({ctx.savedCount})
          </span>
        ) : (
          <Button size="xs" variant="secondary" onClick={ctx.onSave}>
            Save draft
          </Button>
        )}
      </div>
    </div>
  )
}

export function StudioOverlayPayloadBody({
  ctx,
  supportsDrilldown,
}: {
  readonly ctx: StudioPayloadContext
  readonly supportsDrilldown: boolean
}): ReactNode {
  const stagedBanner =
    ctx.useStagedFlow && ctx.stagedSummary !== null ? (
      <StagedDraftBanner summary={ctx.stagedSummary} />
    ) : null

  const swapper = (
    <BreakpointSwapper
      syncOverlay={ctx.syncOverlay}
      activeBreakpoint={ctx.activeBreakpoint}
      explicitOverlayBreakpoints={ctx.explicitOverlayBreakpoints}
      onSwitchBreakpoint={ctx.onSwitchBreakpoint}
    />
  )

  switch (ctx.overlayContent) {
    case "form":
      return <StudioFormBody ctx={ctx} />

    case "drilldown": {
      if (!supportsDrilldown) {
        return <StudioFormBody ctx={ctx} />
      }
      const depthSwapper = (
        <BreakpointSwapper
          syncOverlay={ctx.syncOverlay}
          activeBreakpoint={ctx.activeBreakpoint}
          explicitOverlayBreakpoints={ctx.explicitOverlayBreakpoints}
          onSwitchBreakpoint={ctx.onSwitchBreakpoint}
          label={
            ctx.syncOverlay
              ? "Swap breakpoint (preserves drilldown depth):"
              : "Swap breakpoint while open:"
          }
        />
      )
      return (
        <Drilldown controller={ctx.drilldown}>
          <DrilldownView id="root">
            <StudioFormBody ctx={ctx} />
            <div className="flex flex-col gap-1 border-t border-border pt-2">
              <DrilldownTrigger to="notifications">
                Notifications
              </DrilldownTrigger>
              <DrilldownTrigger to="security">Security</DrilldownTrigger>
            </div>
          </DrilldownView>

          <DrilldownView
            id="notifications"
            title="Notifications"
            description="Configure alert channels for this project."
            backLabel="Edit project"
          >
            <div className="flex flex-col gap-2 py-1">
              <div className="flex min-h-11 items-center justify-between gap-3 px-2">
                <Label htmlFor="adaptive-builder-push-alerts">
                  Push alerts
                </Label>
                <Switch
                  id="adaptive-builder-push-alerts"
                  checked={ctx.pushEnabled}
                  onCheckedChange={ctx.onPushEnabledChange}
                />
              </div>
              <DrilldownTrigger to="quiet-hours">Quiet hours</DrilldownTrigger>
              {depthSwapper}
            </div>
          </DrilldownView>

          <DrilldownView
            id="quiet-hours"
            title="Quiet hours"
            description="Silence non-urgent alerts overnight."
            backLabel="Notifications"
          >
            <div className="flex flex-col gap-2 py-1">
              <div className="flex min-h-11 items-center justify-between gap-3 px-2">
                <Label htmlFor="adaptive-builder-quiet-hours">
                  Mute after 22:00
                </Label>
                <Switch
                  id="adaptive-builder-quiet-hours"
                  checked={ctx.quietEnabled}
                  onCheckedChange={ctx.onQuietEnabledChange}
                />
              </div>
              {depthSwapper}
            </div>
          </DrilldownView>

          <DrilldownView
            id="security"
            title="Security"
            description="Workspace authentication policies."
            backLabel="Edit project"
          >
            <div className="flex flex-col gap-2 py-1">
              <DrilldownTrigger to="two-factor">
                Two-factor authentication
              </DrilldownTrigger>
              {depthSwapper}
            </div>
          </DrilldownView>

          <DrilldownView
            id="two-factor"
            title="Two-factor auth"
            description="Require TOTP codes for maintainers."
            backLabel="Security"
          >
            <div className="flex flex-col gap-2 py-1">
              <div className="flex min-h-11 items-center justify-between gap-3 px-2">
                <Label htmlFor="adaptive-builder-2fa">Enforce 2FA</Label>
                <Switch
                  id="adaptive-builder-2fa"
                  checked={ctx.twoFactorEnabled}
                  onCheckedChange={ctx.onTwoFactorEnabledChange}
                />
              </div>
              {depthSwapper}
            </div>
          </DrilldownView>
        </Drilldown>
      )
    }

    case "menu-list":
      return (
        <div className="flex flex-col gap-2.5 py-1">
          <MenuList
            subMode={ctx.menuSubMode}
            drilldown={
              ctx.menuSubMode === "drilldown" && supportsDrilldown
                ? ctx.menuDrilldown
                : undefined
            }
            onClose={ctx.onCloseOverlay}
          >
            <SharedMenuItems
              pinned={ctx.pinned}
              onPinnedChange={ctx.onPinnedChange}
              density={ctx.density}
              onDensityChange={ctx.onDensityChange}
              onAction={ctx.onMenuAction}
            />
          </MenuList>
          {swapper}
        </div>
      )

    case "nav-list":
      return (
        <div className="flex flex-col gap-2.5 py-1">
          <NavList
            mode={ctx.navMode}
            drilldown={
              ctx.navMode === "drilldown" && supportsDrilldown
                ? ctx.navDrilldown
                : undefined
            }
            onNavigate={ctx.onCloseOverlay}
          >
            <SharedNavItems
              activePath={ctx.activePath}
              onSelectPath={ctx.onActivePathChange}
            />
          </NavList>
          {swapper}
        </div>
      )

    case "command-panel":
      return (
        <div className="flex flex-col gap-2.5 py-1">
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <CommandPanel
              items={COMMAND_ITEMS}
              itemToStringValue={(item) => item.label}
            >
              <CommandPanelInput placeholder="Search workspace commands..." />
              <CommandPanelList className="max-h-44">
                <CommandPanelEmpty>No matching command.</CommandPanelEmpty>
                <CommandPanelCollection>
                  {(item: CommandActionItem) => (
                    <CommandPanelItem
                      key={item.value}
                      value={item}
                      onClick={() => {
                        ctx.onSelectCommand(item.label)
                      }}
                    >
                      <span>{item.label}</span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {item.hint}
                      </span>
                    </CommandPanelItem>
                  )}
                </CommandPanelCollection>
              </CommandPanelList>
            </CommandPanel>
          </div>
          {ctx.lastCommand !== null ? (
            <p className="text-xs text-muted-foreground">
              Last command:{" "}
              <span className="font-medium text-foreground">
                {ctx.lastCommand}
              </span>
            </p>
          ) : null}
          {swapper}
        </div>
      )

    case "calendar":
      return (
        <div
          data-slot="card-content"
          className="flex flex-col items-center gap-2.5 py-1"
        >
          {stagedBanner}
          <Calendar
            mode="single"
            selected={ctx.overlayDate}
            onSelect={ctx.onOverlayDateChange}
            className="mx-auto w-fit"
          />
          {swapper}
        </div>
      )

    case "calendar-range":
      return (
        <div
          data-slot="card-content"
          className="flex flex-col items-center gap-2.5 py-1"
        >
          {stagedBanner}
          <Calendar
            mode="range"
            selected={ctx.overlayDateRange}
            onSelect={ctx.onOverlayDateRangeChange}
            className="mx-auto w-fit"
          />
          {swapper}
        </div>
      )

    case "time-picker":
      return (
        <div className="flex flex-col gap-2.5 py-1">
          {stagedBanner}
          <TimePicker
            value={ctx.overlayTime}
            onValueChange={ctx.onOverlayTimeChange}
            min="09:00"
            max="14:30"
            minuteStep={30}
          >
            <TimePickerPanel className="w-full">
              <TimePickerSlots
                aria-label="Overlay time slots"
                className="grid-cols-3"
              />
              <TimePickerFooter visibility="always">
                <TimePickerNow className="me-auto" />
                <span className="text-xs text-muted-foreground tabular-nums">
                  {ctx.overlayTime ?? "None"}
                </span>
              </TimePickerFooter>
            </TimePickerPanel>
          </TimePicker>
          {swapper}
        </div>
      )

    case "time-range-picker":
      return (
        <div className="flex flex-col gap-2.5 py-1">
          {stagedBanner}
          <TimeRangePicker
            value={ctx.overlayTimeRange}
            onValueChange={ctx.onOverlayTimeRangeChange}
            min="09:00"
            max="14:30"
            minuteStep={30}
          >
            <TimeRangePickerPanel className="w-full">
              <TimeRangePickerSlots
                aria-label="Overlay time range slots"
                className="grid-cols-3"
              />
              <TimeRangePickerFooter visibility="always">
                <span className="me-auto text-xs text-muted-foreground tabular-nums">
                  {ctx.overlayTimeRange !== null
                    ? `${ctx.overlayTimeRange.from} – ${ctx.overlayTimeRange.to}`
                    : "None"}
                </span>
                <TimeRangePickerDuration />
              </TimeRangePickerFooter>
            </TimeRangePickerPanel>
          </TimeRangePicker>
          {swapper}
        </div>
      )

    case "date-time-picker":
      return (
        <div className="flex flex-col gap-2.5 py-1">
          {stagedBanner}
          <DateTimePicker
            value={ctx.overlayDateTime}
            onValueChange={ctx.onOverlayDateTimeChange}
            timeZone={STUDIO_TIME_ZONE}
            locale="en-US"
            hourCycle={24}
            minTime="09:00"
            maxTime="12:30"
            minuteStep={30}
          >
            <DateTimePickerPanel className="w-full overflow-hidden">
              <div className="flex flex-col sm:flex-row">
                <DateTimePickerCalendar className="mx-auto sm:mx-0" />
                <div className="flex min-w-0 flex-1 flex-col gap-2 border-t border-border p-2 sm:border-t-0 sm:border-s">
                  <DateTimePickerTimeSlots
                    aria-label="Overlay date-time slots"
                    className="grid-cols-2"
                  />
                </div>
              </div>
              <DateTimePickerFooter visibility="always">
                <DateTimePickerNow className="me-auto" />
              </DateTimePickerFooter>
            </DateTimePickerPanel>
          </DateTimePicker>
          {swapper}
        </div>
      )

    case "faceted-filter":
      return (
        <div className="flex flex-col gap-2.5 py-1">
          {stagedBanner}
          <FacetedFilterInline
            title="Status"
            items={FACET_ITEMS}
            value={ctx.overlayFacets}
            onValueChange={ctx.onOverlayFacetsChange}
          >
            <FacetedFilterInput placeholder="Filter status…" />
            <FacetedFilterSelectAll />
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem
                  key={item.value}
                  value={item.value}
                  count={item.count}
                >
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterEmpty>No matching status.</FacetedFilterEmpty>
            <FacetedFilterFooter>
              <FacetedFilterClear />
            </FacetedFilterFooter>
          </FacetedFilterInline>
          {swapper}
        </div>
      )

    case "combobox-inline":
      return (
        <div className="flex flex-col gap-2.5 py-1">
          {stagedBanner}
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-2">
            <Combobox
              inline
              open
              items={FRAMEWORK_OPTIONS}
              value={ctx.overlayFramework}
              onValueChange={(next) => {
                ctx.onOverlayFrameworkChange(
                  typeof next === "string" ? next : null,
                )
              }}
            >
              <ComboboxInput
                placeholder="Search frameworks…"
                showTrigger={false}
                className="w-full"
              />
              <ComboboxEmpty>No framework found.</ComboboxEmpty>
              <ComboboxList className="max-h-40">
                {(item: string) => (
                  <ComboboxItem key={item} value={item}>
                    {item}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </Combobox>
          </div>
          {swapper}
        </div>
      )

    case "bulk-actions":
      return (
        <div className="flex flex-col gap-3 py-1">
          <p className="text-xs text-muted-foreground">
            {ctx.selectedDocIds.length} document
            {ctx.selectedDocIds.length === 1 ? "" : "s"} selected. Actions sync
            with desktop ActionBar.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={ctx.selectedDocIds.length === 0}
              onClick={() => {
                ctx.onRunBulkAction("Archived")
                ctx.onCloseOverlay()
              }}
            >
              <ArchiveIcon aria-hidden="true" data-icon="inline-start" />
              Archive
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={ctx.selectedDocIds.length === 0}
              onClick={() => {
                ctx.onRunBulkAction("Exported")
                ctx.onCloseOverlay()
              }}
            >
              <DownloadIcon aria-hidden="true" data-icon="inline-start" />
              Export
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={ctx.selectedDocIds.length === 0}
              onClick={() => {
                ctx.onRunBulkAction("Deleted")
                ctx.onCloseOverlay()
              }}
            >
              <Trash2Icon aria-hidden="true" data-icon="inline-start" />
              Delete
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={ctx.selectedDocIds.length === 0}
              onClick={ctx.onClearDocs}
            >
              Clear
            </Button>
          </div>
          {swapper}
        </div>
      )

    case "breadcrumb-trail":
      return (
        <StudioCollapsedBreadcrumbOverlayBody ctx={ctx} swapper={swapper} />
      )
  }
}

export function StudioCollapsedBreadcrumbMenuList({
  collapsed,
  activeId,
  onSelectSegment,
  onCloseOverlay,
  swapper,
}: {
  readonly collapsed: readonly StudioBreadcrumbSegment[]
  readonly activeId: string
  readonly onSelectSegment: (id: string) => void
  readonly onCloseOverlay: () => void
  readonly swapper?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2.5 py-1">
      <MenuList onClose={onCloseOverlay}>
        {collapsed.map((item) => (
          <MenuItem
            key={item.id}
            onClick={() => {
              onSelectSegment(item.id)
            }}
          >
            <span>{item.label}</span>
            {item.id === activeId ? (
              <Badge variant="secondary" className="ms-auto">
                Current
              </Badge>
            ) : null}
          </MenuItem>
        ))}
      </MenuList>
      {swapper}
    </div>
  )
}

function StudioCollapsedBreadcrumbOverlayBody({
  ctx,
  swapper,
}: {
  readonly ctx: StudioPayloadContext
  readonly swapper: ReactNode
}) {
  const { collapsed } = useBreadcrumbCollapse(
    STUDIO_BREADCRUMB_ITEMS,
    STUDIO_BREADCRUMB_COLLAPSE_RULES,
  )
  const items = collapsed.length > 0 ? collapsed : STUDIO_BREADCRUMB_ITEMS
  return (
    <StudioCollapsedBreadcrumbMenuList
      collapsed={items}
      activeId={ctx.activeBreadcrumbId}
      onSelectSegment={ctx.onSelectBreadcrumb}
      onCloseOverlay={ctx.onCloseOverlay}
      swapper={swapper}
    />
  )
}

export function StudioBreadcrumbTrailHost({
  activeId,
  onSelectSegment,
  renderEllipsisOverlay,
}: {
  readonly activeId: string
  readonly onSelectSegment: (id: string) => void
  readonly renderEllipsisOverlay?:
    ((collapsed: readonly StudioBreadcrumbSegment[]) => ReactNode) | undefined
}) {
  const { head, collapsed, tail, isCollapsed } = useBreadcrumbCollapse(
    STUDIO_BREADCRUMB_ITEMS,
    STUDIO_BREADCRUMB_COLLAPSE_RULES,
  )
  const activeItem =
    STUDIO_BREADCRUMB_ITEMS.find((item) => item.id === activeId) ??
    STUDIO_BREADCRUMB_ITEMS[STUDIO_BREADCRUMB_ITEMS.length - 1]!

  const renderSegment = (item: StudioBreadcrumbSegment) =>
    item.id === activeId ? (
      <BreadcrumbPage>{item.label}</BreadcrumbPage>
    ) : (
      <BreadcrumbLink
        href={item.href}
        onClick={(event) => {
          event.preventDefault()
          onSelectSegment(item.id)
        }}
      >
        {item.label}
      </BreadcrumbLink>
    )

  return (
    <div
      data-testid="studio-breadcrumb-trail"
      data-collapsed={String(isCollapsed)}
      data-collapsed-count={String(collapsed.length)}
      className="flex w-full max-w-xl flex-col items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-3.5"
    >
      <Breadcrumb aria-label="Studio breadcrumb trail">
        <BreadcrumbList>
          {head.map((item, idx) => {
            const isLast = !isCollapsed && idx === head.length - 1
            return (
              <Fragment key={item.id}>
                <BreadcrumbItem>{renderSegment(item)}</BreadcrumbItem>
                {!isLast ? <BreadcrumbSeparator /> : null}
              </Fragment>
            )
          })}

          {isCollapsed ? (
            <>
              <BreadcrumbItem>
                {renderEllipsisOverlay !== undefined ? (
                  renderEllipsisOverlay(collapsed)
                ) : (
                  <BreadcrumbEllipsis />
                )}
              </BreadcrumbItem>
              {tail.length > 0 ? <BreadcrumbSeparator /> : null}
            </>
          ) : null}

          {tail.map((item, idx) => {
            const isLast = idx === tail.length - 1
            return (
              <Fragment key={item.id}>
                <BreadcrumbItem>{renderSegment(item)}</BreadcrumbItem>
                {!isLast ? <BreadcrumbSeparator /> : null}
              </Fragment>
            )
          })}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline">
          Active: {activeItem.label} ({activeItem.href})
        </Badge>
        {isCollapsed ? (
          <span>
            {collapsed.length} segment{collapsed.length === 1 ? "" : "s"}{" "}
            collapsed in …
          </span>
        ) : (
          <span>
            All 5 segments fit at lg — resize to md/sm/base to collapse middle
            items into …
          </span>
        )}
      </div>
    </div>
  )
}

const PREVIEW_CHAPTERS = [
  {
    id: "overview",
    title: "1. Responsive Adaptation",
    body: "Scroll this preview container to test sticky, floating pill, or hide-on-scroll Navbar and ScrollProgress tracking.",
  },
  {
    id: "overlays",
    title: "2. Unified Overlay Runtime",
    body: "Drawer, Sheet, Dialog, Popover, and HoverCard share open state and focus restoration via useAdaptiveOverlay().",
  },
  {
    id: "pickers",
    title: "3. Staged Draft Commits",
    body: "Use useStagedValue() to buffer mobile edits with Apply/Cancel and discard drafts on dismiss.",
  },
  {
    id: "menus",
    title: "4. Polymorphic Menus & Nav",
    body: "One MenuItem or NavSection subtree renders inside Drawer lists on phones and native menus on desktop.",
  },
] as const

type NavbarPreviewMode = "sticky" | "floating" | "hide-on-scroll"

export function NavbarMiniPreview() {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<NavbarPreviewMode>("hide-on-scroll")
  const [activeChapter, setActiveChapter] = useState("overview")

  const behavior = mode === "hide-on-scroll" ? "retractable" : "pinned"
  const chrome = mode === "floating" ? "pill" : "full"

  return (
    <div className="flex w-full max-w-xl flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          Scroll inside preview ({mode})
        </span>
        <div
          role="group"
          aria-label="Navbar preview mode"
          className="flex items-center gap-1"
        >
          {(["sticky", "floating", "hide-on-scroll"] as const).map((item) => (
            <Button
              key={item}
              type="button"
              size="xs"
              variant={mode === item ? "default" : "outline"}
              onClick={() => {
                setMode(item)
              }}
            >
              {item}
            </Button>
          ))}
        </div>
      </div>

      <div
        ref={scrollRef}
        className="relative h-56 w-full overflow-y-auto rounded-xl border border-border bg-card"
      >
        <NavbarProvider
          container={scrollRef}
          edge="top"
          behavior={behavior}
          chrome={chrome}
          preset="glass"
          landmark="none"
        >
          <NavbarLayout>
            <Navbar aria-label="Adaptive studio preview navbar">
              <NavbarContent>
                <NavbarBrand>
                  <LayersIcon aria-hidden="true" className="size-4" />
                  <NavbarLabel>Systheme</NavbarLabel>
                </NavbarBrand>
                <NavbarNav aria-label="Studio navbar sections">
                  <NavbarList>
                    {PREVIEW_CHAPTERS.slice(0, 3).map((ch) => (
                      <NavbarItem key={ch.id}>
                        <NavbarLink
                          active={activeChapter === ch.id}
                          href={`#studio-${ch.id}`}
                          onClick={(event) => {
                            event.preventDefault()
                            setActiveChapter(ch.id)
                          }}
                        >
                          <NavbarLabel>{ch.id}</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    ))}
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <div className="flex flex-col gap-3 p-4 pb-40">
                {PREVIEW_CHAPTERS.map((chapter) => (
                  <div
                    key={chapter.id}
                    className="rounded-lg border border-border bg-background p-3"
                  >
                    <p className="text-xs font-semibold text-foreground">
                      {chapter.title}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {chapter.body}
                    </p>
                  </div>
                ))}
              </div>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </div>
    </div>
  )
}

export function ScrollProgressMiniPreview({
  edge,
}: {
  readonly edge: EdgeDirection
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const isVertical = edge === "left" || edge === "right"

  return (
    <ScrollProgress container={scrollRef}>
      <div className="flex w-full max-w-xl flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Scroll container ({edge} edge)
          </span>
          <ScrollProgressRing size="sm" aria-label="Studio scroll ring">
            <ScrollProgressValue />
          </ScrollProgressRing>
        </div>

        <ScrollProgressSegments
          segments={PREVIEW_CHAPTERS.length}
          position="static"
          size="sm"
          aria-label="Studio chapter progress"
        />

        <div className="relative overflow-hidden rounded-xl border border-border bg-card">
          {isVertical ? (
            <ScrollProgressBar
              edge={edge}
              position="static"
              size="sm"
              aria-label="Studio vertical scroll progress"
              className={cn(
                "absolute inset-y-0 z-10",
                edge === "left" ? "left-0" : "right-0",
              )}
            />
          ) : null}

          <div
            ref={scrollRef}
            role="region"
            tabIndex={0}
            aria-label="Scrollable studio reading preview"
            className="relative h-48 overflow-y-auto"
          >
            {edge === "top" ? (
              <ScrollProgressBar
                edge="top"
                position="sticky"
                size="sm"
                aria-label="Studio top scroll progress"
              />
            ) : null}

            <div className="flex flex-col gap-3 p-4 pb-28">
              {PREVIEW_CHAPTERS.map((chapter) => (
                <div
                  key={chapter.id}
                  className="rounded-lg border border-border/70 bg-muted/30 p-3"
                >
                  <p className="text-xs font-semibold text-foreground">
                    {chapter.title}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {chapter.body}
                  </p>
                </div>
              ))}
            </div>

            {edge === "bottom" ? (
              <ScrollProgressBar
                edge="bottom"
                position="sticky"
                size="sm"
                aria-label="Studio bottom scroll progress"
              />
            ) : null}
          </div>
        </div>
      </div>
    </ScrollProgress>
  )
}

export function StudioLayoutView({
  kind,
  payload,
  selectedProject,
  onSelectProject,
  byInputCount,
  onByInputSave,
}: {
  readonly kind:
    | "card-list"
    | "data-table"
    | "split-workbench"
    | "inline-panel"
    | "command-panel"
    | "by-input"
  readonly payload: StudioPayloadContext
  readonly selectedProject: string
  readonly onSelectProject: (id: string) => void
  readonly byInputCount: number
  readonly onByInputSave: () => void
}): ReactNode {
  switch (kind) {
    case "card-list":
      return (
        <div className="grid w-full max-w-md gap-2.5">
          {SAMPLE_PROJECTS.map((project) => (
            <Card key={project.id} size="sm">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{project.name}</CardTitle>
                  <Badge variant="secondary">{project.status}</Badge>
                </div>
                <CardDescription>{project.owner}</CardDescription>
              </CardHeader>
              <CardFooter>
                <div className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>Updated {project.updated}</span>
                  <Button size="xs" variant="ghost" onClick={payload.onSave}>
                    Open
                  </Button>
                </div>
              </CardFooter>
            </Card>
          ))}
        </div>
      )

    case "data-table":
      return (
        <div className="w-full overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Project</th>
                <th className="px-3 py-2 font-medium">Owner</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {SAMPLE_PROJECTS.map((project) => (
                <tr key={project.id} className="hover:bg-muted/20">
                  <td className="px-3 py-2 font-medium text-foreground">
                    {project.name}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {project.owner}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant="secondary">{project.status}</Badge>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {project.updated}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-muted/30 text-xs text-muted-foreground">
                <td colSpan={4} className="px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span>Showing {SAMPLE_PROJECTS.length} projects</span>
                    <span>Synced live</span>
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )

    case "split-workbench": {
      const active =
        SAMPLE_PROJECTS.find((item) => item.id === selectedProject) ??
        SAMPLE_PROJECTS[0]!
      return (
        <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="flex flex-col gap-1 rounded-xl border border-border bg-card p-2 sm:col-span-5">
            {SAMPLE_PROJECTS.map((project) => {
              const isSelected = project.id === active.id
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    onSelectProject(project.id)
                  }}
                  className={cn(
                    "flex flex-col items-start rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                    isSelected
                      ? "bg-accent font-medium text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <span>{project.name}</span>
                  <span className="text-xs opacity-75">{project.status}</span>
                </button>
              )
            })}
          </div>
          <div className="sm:col-span-7">
            <Card size="sm">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{active.name}</CardTitle>
                  <Badge variant="outline">{active.status}</Badge>
                </div>
                <CardDescription>
                  Owned by {active.owner} · Updated {active.updated}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Two-pane desktop workbench rendered only on wide breakpoints.
                </p>
              </CardContent>
              <CardFooter>
                <div className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>Updated {active.updated}</span>
                  <Button size="xs" variant="outline" onClick={payload.onSave}>
                    Save changes
                  </Button>
                </div>
              </CardFooter>
            </Card>
          </div>
        </div>
      )
    }

    case "inline-panel":
      return (
        <Card size="sm" className="w-full max-w-md">
          <CardHeader>
            <CardTitle>
              <span className="inline-flex items-center gap-1.5">
                <SparklesIcon aria-hidden="true" className="size-4" />
                Inline workspace settings
              </span>
            </CardTitle>
            <CardDescription>
              Embedded directly in layout with 0 B overlay overhead.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StudioFormBody ctx={payload} />
          </CardContent>
          <CardFooter>
            <div className="flex w-full items-center justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  payload.onProjectNameChange("Systheme Studio")
                }}
              >
                Reset
              </Button>
              <Button size="sm" onClick={payload.onSave}>
                Save changes
              </Button>
            </div>
          </CardFooter>
        </Card>
      )

    case "command-panel":
      return (
        <div className="flex w-full max-w-md flex-col gap-2">
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
            <CommandPanel
              items={COMMAND_ITEMS}
              itemToStringValue={(item) => item.label}
            >
              <CommandPanelInput placeholder="Search workspace actions..." />
              <CommandPanelList className="max-h-44">
                <CommandPanelEmpty>No matching action.</CommandPanelEmpty>
                <CommandPanelCollection>
                  {(item: CommandActionItem) => (
                    <CommandPanelItem
                      key={item.value}
                      value={item}
                      onClick={() => {
                        payload.onSelectCommand(item.label)
                      }}
                    >
                      <span>{item.label}</span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {item.hint}
                      </span>
                    </CommandPanelItem>
                  )}
                </CommandPanelCollection>
              </CommandPanelList>
            </CommandPanel>
            <div className="flex items-center justify-between border-t border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
              <span>{COMMAND_ITEMS.length} commands</span>
              <span className="font-mono">↑↓ · ↵</span>
            </div>
          </div>
          {payload.lastCommand !== null ? (
            <p className="text-xs text-muted-foreground">
              Last action:{" "}
              <span className="font-medium text-foreground">
                {payload.lastCommand}
              </span>
            </p>
          ) : null}
        </div>
      )

    case "by-input":
      return (
        <div className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground">
              Input Capability Branch
            </span>
            <ByInput
              fine={
                <Badge variant="outline">
                  <MousePointerIcon
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  Fine pointer
                </Badge>
              }
              coarse={
                <Badge variant="secondary">
                  <SmartphoneIcon data-icon="inline-start" aria-hidden="true" />
                  Coarse pointer
                </Badge>
              }
            />
          </div>
          <ByInput
            fine={
              <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                <span>Compact desktop toolbar + keyboard shortcut</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onByInputSave}
                >
                  Save
                  <Kbd className="ms-1">⌘S</Kbd>
                </Button>
              </div>
            }
            coarse={
              <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                <span>Touch-optimized 44px button with zero hover traps</span>
                <Button
                  type="button"
                  className="min-h-11 w-full"
                  onClick={onByInputSave}
                >
                  Tap to save draft
                </Button>
              </div>
            }
          />
          <p className="text-xs text-muted-foreground">
            {byInputCount > 0
              ? `Saved ${byInputCount} time${byInputCount === 1 ? "" : "s"}.`
              : "Toggle Input Capability in the preview toolbar to switch live."}
          </p>
        </div>
      )
  }
}
