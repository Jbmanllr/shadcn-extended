"use client"

import { Fragment, useRef, useState, type ReactNode } from "react"
import { cn } from "cn"
import {
  ArchiveIcon,
  CheckCircle2Icon,
  DownloadIcon,
  LayersIcon,
  MousePointerIcon,
  ShieldAlertIcon,
  SmartphoneIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react"
import type { DateRange } from "react-day-picker"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  ScrollProgress,
  ScrollProgressBar,
  ScrollProgressRing,
  ScrollProgressSegments,
  ScrollProgressValue,
} from "@/components/ui/scroll-progress"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
import type { useAdaptiveSelection } from "@/hooks/use-adaptive-selection"
import { useBreadcrumbCollapse } from "@/hooks/use-breadcrumb-collapse"
import type { UseDrilldownResult } from "@/hooks/use-drilldown"
import type { UseStagedValueResult } from "@/hooks/use-staged-value"
import type { Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"
import type { TimeValue } from "@systheme/time/format"
import type { CompleteTimeRange } from "@systheme/time/range"

import {
  BUILDER_CONTENT_BY_ID,
  type BuilderContentId,
  type EffectiveBuilderPair,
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

export const FRAMEWORK_SELECT_ITEMS: Readonly<Record<string, string>> =
  Object.freeze(Object.fromEntries(FRAMEWORK_OPTIONS.map((o) => [o, o])))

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

export type PayloadContentId = Exclude<
  BuilderContentId,
  "card-list" | "data-table" | "split-workbench"
>

export interface StagedDraftSummary {
  readonly isDirty: boolean
  readonly draftLabel: string
  readonly committedLabel: string
}

export interface StudioStagedControllers {
  readonly date: UseStagedValueResult<Date | undefined>
  readonly dateRange: UseStagedValueResult<DateRange | undefined>
  readonly time: UseStagedValueResult<TimeValue>
  readonly timeRange: UseStagedValueResult<CompleteTimeRange | null>
  readonly dateTime: UseStagedValueResult<Date | undefined>
  readonly facets: UseStagedValueResult<readonly string[]>
  readonly framework: UseStagedValueResult<string | null>
}

export interface StudioDomainState {
  readonly projectName: string
  readonly projectRole: string
  readonly savedCount: number
  readonly confirmedCount: number
  readonly pushEnabled: boolean
  readonly quietEnabled: boolean
  readonly twoFactorEnabled: boolean
  readonly selectedProject: string
  readonly lastCommand: string | null
  readonly byInputCount: number
  readonly showGrid: boolean
  readonly density: string
  readonly lastMenuAction: string
  readonly activeRoute: string
  readonly activeBreadcrumbId: string
  readonly selectedDocIds: readonly string[]
  readonly lastBulkAction: string
}

export const INITIAL_STUDIO_DOMAIN_STATE: StudioDomainState = Object.freeze({
  projectName: "Systheme Studio",
  projectRole: "Design Systems Lead",
  savedCount: 0,
  confirmedCount: 0,
  pushEnabled: true,
  quietEnabled: true,
  twoFactorEnabled: true,
  selectedProject: "systheme-core",
  lastCommand: null,
  byInputCount: 0,
  showGrid: true,
  density: "comfortable",
  lastMenuAction: "None",
  activeRoute: "#analytics",
  activeBreadcrumbId: "breadcrumb",
  selectedDocIds: ["doc-1", "doc-2"],
  lastBulkAction: "None",
})

export type StudioDomainPatch =
  | Partial<StudioDomainState>
  | ((prev: StudioDomainState) => Partial<StudioDomainState>)

export interface StudioContentContext {
  readonly syncOverlay: boolean
  readonly onCloseOverlay: () => void
  readonly state: StudioDomainState
  readonly patch: (update: StudioDomainPatch) => void
  readonly drilldown: UseDrilldownResult<BuilderDrilldownView>
  readonly menuDrilldown: UseDrilldownResult<string>
  readonly navDrilldown: UseDrilldownResult<string>
  readonly breadcrumbCollapseMap: Partial<Record<Breakpoint, number>>
  readonly staged: StudioStagedControllers
  readonly section: ReturnType<typeof useAdaptiveSelection<string>>
  readonly activeBreakpoint: Breakpoint
  readonly transitionBreakpoints: readonly Breakpoint[]
  readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
}

const DATE_SHORT_FMT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" })
const MONTH_DAY_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
})
const DATE_TIME_SHORT_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

export function formatDateShort(date: Date | undefined): string {
  return date === undefined ? "None" : DATE_SHORT_FMT.format(date)
}

export function formatDateRangeShort(range: DateRange | undefined): string {
  if (range?.from === undefined) return "None"
  if (range.to === undefined) return MONTH_DAY_FMT.format(range.from)
  return `${MONTH_DAY_FMT.format(range.from)} – ${MONTH_DAY_FMT.format(range.to)}`
}

export function formatTimeRangeShort(range: CompleteTimeRange | null): string {
  return range === null ? "None" : `${range.from} – ${range.to}`
}

export function formatDateTimeShort(date: Date | undefined): string {
  return date === undefined ? "None" : DATE_TIME_SHORT_FMT.format(date)
}

function summarizeStaged<T>(
  ctrl: UseStagedValueResult<T>,
  fmt: (value: T) => string,
): StagedDraftSummary {
  return {
    isDirty: ctrl.isDirty,
    draftLabel: fmt(ctrl.draft),
    committedLabel: fmt(ctrl.committed),
  }
}

export function getStagedSummaryForContent(
  contentId: BuilderContentId,
  staged: StudioStagedControllers,
): StagedDraftSummary | null {
  switch (contentId) {
    case "calendar":
      return summarizeStaged(staged.date, formatDateShort)
    case "calendar-range":
      return summarizeStaged(staged.dateRange, formatDateRangeShort)
    case "time-picker":
      return summarizeStaged(staged.time, (v) => v ?? "None")
    case "time-range-picker":
      return summarizeStaged(staged.timeRange, formatTimeRangeShort)
    case "date-time-picker":
      return summarizeStaged(staged.dateTime, formatDateTimeShort)
    case "faceted-filter":
      return summarizeStaged(staged.facets, (v) => v.join(", ") || "None")
    case "combobox":
    case "select":
      return summarizeStaged(staged.framework, (v) => v ?? "None")
    default:
      return null
  }
}

export interface ContentHeaderCopy {
  readonly triggerLabel: string
  readonly title: string
  readonly description: string
}

const CONTENT_TITLES: Readonly<
  Record<BuilderContentId, readonly [triggerLabel: string, title: string]>
> = Object.freeze({
  form: ["Edit project", "Edit project"],
  drilldown: ["Workspace settings", "Workspace settings"],
  "command-panel": ["Open command palette", "Command palette"],
  "alert-confirm": ["Delete project", "Delete project?"],
  "faceted-filter": ["Filter status", "Filter by status"],
  combobox: ["Choose framework", "Target framework"],
  select: ["Choose framework", "Target framework"],
  calendar: ["Pick date", "Select launch date"],
  "calendar-range": ["Pick date range", "Select sprint window"],
  "time-picker": ["Pick time", "Meeting time"],
  "time-range-picker": ["Pick time range", "Book focus block"],
  "date-time-picker": ["Pick date & time", "Schedule kickoff"],
  "menu-list": ["Document actions", "Document actions"],
  "nav-list": ["Navigation menu", "Workspace navigation"],
  breadcrumb: ["Show collapsed breadcrumbs", "Navigate to"],
  "bulk-actions": ["Bulk actions", "Selected documents"],
  accordion: ["Workspace sections", "Workspace sections"],
  tabs: ["Workspace tabs", "Workspace tabs"],
  "card-list": ["View projects", "Projects"],
  "data-table": ["Project table", "Projects table"],
  "split-workbench": ["Project workbench", "Split workbench"],
  navbar: ["Navbar preview", "Navbar preview"],
  "scroll-progress": ["Scroll progress", "Scroll progress"],
  "by-input": ["Input controls", "Input capability"],
})

export function getContentHeaderCopy(
  contentId: BuilderContentId,
): ContentHeaderCopy {
  const [triggerLabel, title] = CONTENT_TITLES[contentId]
  return {
    triggerLabel,
    title,
    description: BUILDER_CONTENT_BY_ID[contentId].description,
  }
}

export function BreakpointSwapper({
  ctx,
  label,
}: {
  readonly ctx: StudioContentContext
  readonly label?: string | undefined
}) {
  const {
    onSwitchBreakpoint,
    transitionBreakpoints,
    syncOverlay,
    activeBreakpoint,
  } = ctx
  if (onSwitchBreakpoint === undefined || transitionBreakpoints.length <= 1) {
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
        {transitionBreakpoints.map((bp) => (
          <Button
            key={bp}
            size="xs"
            variant={bp === activeBreakpoint ? "default" : "outline"}
            onClick={() => onSwitchBreakpoint(bp)}
          >
            {bp}
          </Button>
        ))}
      </div>
    </div>
  )
}

export function SharedMenuItems({
  ctx,
}: {
  readonly ctx: StudioContentContext
}) {
  const onAction = (action: string) => ctx.patch({ lastMenuAction: action })
  return (
    <>
      <MenuGroup>
        <MenuLabel>Document</MenuLabel>
        <MenuItem onClick={() => onAction("Rename")}>
          Rename
          <MenuShortcut>⌘R</MenuShortcut>
        </MenuItem>
        <MenuItem onClick={() => onAction("Duplicate")}>
          Duplicate
          <MenuShortcut>⌘D</MenuShortcut>
        </MenuItem>
        <MenuSub id="share" label="Share">
          <MenuSubTrigger>Share</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem onClick={() => onAction("Copy link")}>Copy link</MenuItem>
            <MenuSub id="export" label="Export">
              <MenuSubTrigger>Export</MenuSubTrigger>
              <MenuSubContent>
                <MenuItem onClick={() => onAction("Export PDF")}>
                  Export PDF
                </MenuItem>
                <MenuItem onClick={() => onAction("Export Markdown")}>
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
          checked={ctx.state.showGrid}
          onCheckedChange={(next) => ctx.patch({ showGrid: next })}
        >
          Show grid
        </MenuCheckboxItem>
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup>
        <MenuLabel>Density</MenuLabel>
        <MenuRadioGroup
          value={ctx.state.density}
          onValueChange={(next) => {
            if (typeof next === "string") ctx.patch({ density: next })
          }}
        >
          <MenuRadioItem value="compact">Compact</MenuRadioItem>
          <MenuRadioItem value="comfortable">Comfortable</MenuRadioItem>
        </MenuRadioGroup>
      </MenuGroup>
      <MenuSeparator />
      <MenuItem variant="destructive" onClick={() => onAction("Delete")}>
        Delete
        <MenuShortcut>⌫</MenuShortcut>
      </MenuItem>
    </>
  )
}

export function SharedNavItems({
  ctx,
}: {
  readonly ctx: StudioContentContext
}) {
  const link = (href: string, label: string) => (
    <NavLink
      href={href}
      active={ctx.state.activeRoute === href}
      onClick={(event) => {
        event.preventDefault()
        ctx.patch({ activeRoute: href })
      }}
    >
      {label}
    </NavLink>
  )
  return (
    <>
      <NavSection
        value="products"
        title="Products"
        description="Analytics dashboards and developer SDKs."
      >
        {link("#analytics", "Analytics")}
        <NavSection
          value="developer-sdks"
          title="Developer SDKs"
          description="Client libraries and command-line tooling."
        >
          {link("#react-sdk", "React SDK")}
          {link("#cli-tools", "CLI Tools")}
        </NavSection>
      </NavSection>
      {link("#pricing", "Pricing")}
    </>
  )
}

export function StudioSelectableRows({
  ctx,
}: {
  readonly ctx: StudioContentContext
}) {
  const { selectedDocIds, lastBulkAction } = ctx.state
  const allSelected = selectedDocIds.length === SELECTABLE_DOCS.length
  return (
    <div className="flex w-full max-w-md flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={() =>
            ctx.patch((prev) => ({
              selectedDocIds:
                prev.selectedDocIds.length === SELECTABLE_DOCS.length
                  ? []
                  : SELECTABLE_DOCS.map((doc) => doc.id),
            }))
          }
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
          const checkboxId = `adaptive-studio-doc-${doc.id}`
          return (
            <li
              key={doc.id}
              className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-muted/50"
            >
              <div className="flex items-center gap-2.5">
                <Checkbox
                  id={checkboxId}
                  checked={selectedDocIds.includes(doc.id)}
                  onCheckedChange={() =>
                    ctx.patch((prev) => ({
                      selectedDocIds: prev.selectedDocIds.includes(doc.id)
                        ? prev.selectedDocIds.filter((item) => item !== doc.id)
                        : [...prev.selectedDocIds, doc.id],
                    }))
                  }
                />
                <Label htmlFor={checkboxId}>{doc.name}</Label>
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
      className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs"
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
  readonly ctx: StudioContentContext
}) {
  return (
    <div className="flex flex-col gap-3 py-2">
      {(
        [
          ["adaptive-builder-project-name", "Project name", "projectName"],
          ["adaptive-builder-project-role", "Owner role", "projectRole"],
        ] as const
      ).map(([id, label, key]) => (
        <div key={id} className="flex flex-col gap-1.5">
          <Label htmlFor={id}>{label}</Label>
          <Input
            id={id}
            value={ctx.state[key]}
            onChange={(event) => ctx.patch({ [key]: event.target.value })}
          />
        </div>
      ))}
      <BreakpointSwapper ctx={ctx} />
      <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <span>
          {ctx.syncOverlay
            ? "Synced with useAdaptiveOverlay()"
            : "Stateless (no overlay hook)"}
        </span>
        {ctx.state.savedCount > 0 ? (
          <span className="inline-flex items-center gap-1 font-medium text-foreground">
            <CheckCircle2Icon aria-hidden="true" className="size-3.5" />
            Saved ({ctx.state.savedCount})
          </span>
        ) : (
          <Button
            size="xs"
            variant="secondary"
            onClick={() =>
              ctx.patch((prev) => ({ savedCount: prev.savedCount + 1 }))
            }
          >
            Save draft
          </Button>
        )}
      </div>
    </div>
  )
}

export function StudioCollapsedBreadcrumbMenuList({
  collapsed,
  ctx,
  swapper,
}: {
  readonly collapsed: readonly StudioBreadcrumbSegment[]
  readonly ctx: StudioContentContext
  readonly swapper?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2.5 py-1">
      <MenuList onClose={ctx.onCloseOverlay}>
        {collapsed.map((item) => (
          <MenuItem
            key={item.id}
            onClick={() => ctx.patch({ activeBreadcrumbId: item.id })}
          >
            <span>{item.label}</span>
            {item.id === ctx.state.activeBreadcrumbId ? (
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

export function StudioBreadcrumbTrailHost({
  ctx,
  renderEllipsisOverlay,
}: {
  readonly ctx: StudioContentContext
  readonly renderEllipsisOverlay?:
    ((collapsed: readonly StudioBreadcrumbSegment[]) => ReactNode) | undefined
}) {
  const { head, collapsed, tail, isCollapsed } = useBreadcrumbCollapse(
    STUDIO_BREADCRUMB_ITEMS,
    ctx.breadcrumbCollapseMap,
  )
  const activeId = ctx.state.activeBreadcrumbId
  const activeItem =
    STUDIO_BREADCRUMB_ITEMS.find((item) => item.id === activeId) ??
    STUDIO_BREADCRUMB_ITEMS[STUDIO_BREADCRUMB_ITEMS.length - 1]!
  const activeBadgeText = `Active: ${activeItem.label} (${activeItem.href})`

  const renderSegment = (item: StudioBreadcrumbSegment) =>
    item.id === activeId ? (
      <BreadcrumbPage>{item.label}</BreadcrumbPage>
    ) : (
      <BreadcrumbLink
        href={item.href}
        onClick={(event) => {
          event.preventDefault()
          ctx.patch({ activeBreadcrumbId: item.id })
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
      className="flex w-full max-w-xl min-w-0 flex-col items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-3.5"
    >
      <Breadcrumb aria-label="Studio breadcrumb trail">
        <BreadcrumbList>
          {head.map((item, idx) => (
            <Fragment key={item.id}>
              <BreadcrumbItem>{renderSegment(item)}</BreadcrumbItem>
              {isCollapsed || idx < head.length - 1 ? (
                <BreadcrumbSeparator />
              ) : null}
            </Fragment>
          ))}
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
          {tail.map((item, idx) => (
            <Fragment key={item.id}>
              <BreadcrumbItem>{renderSegment(item)}</BreadcrumbItem>
              {idx < tail.length - 1 ? <BreadcrumbSeparator /> : null}
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex w-full max-w-full min-w-0 flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
        <Badge
          variant="outline"
          title={activeBadgeText}
          className="max-w-full min-w-0 shrink"
        >
          <span className="min-w-0 truncate">{activeBadgeText}</span>
        </Badge>
        <span>
          {isCollapsed
            ? `${collapsed.length} segment${collapsed.length === 1 ? "" : "s"} collapsed in …`
            : `All ${STUDIO_BREADCRUMB_ITEMS.length} segments visible — resize or lower Max items to collapse into …`}
        </span>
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

function PreviewChapterCards({ muted = false }: { readonly muted?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-3 p-4", muted ? "pb-28" : "pb-40")}>
      {PREVIEW_CHAPTERS.map((ch) => (
        <div
          key={ch.id}
          className={cn(
            "rounded-lg border p-3",
            muted
              ? "border-border/70 bg-muted/30"
              : "border-border bg-background",
          )}
        >
          <p className="text-xs font-semibold text-foreground">{ch.title}</p>
          <p className="mt-1 text-xs text-muted-foreground">{ch.body}</p>
        </div>
      ))}
    </div>
  )
}

function NavbarMiniPreview() {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<"sticky" | "floating" | "hide-on-scroll">(
    "hide-on-scroll",
  )
  const [activeChapter, setActiveChapter] = useState("overview")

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
              onClick={() => setMode(item)}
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
          behavior={mode === "hide-on-scroll" ? "retractable" : "pinned"}
          chrome={mode === "floating" ? "pill" : "full"}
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
              <PreviewChapterCards />
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </div>
    </div>
  )
}

function ScrollProgressMiniPreview({ edge }: { readonly edge: EdgeDirection }) {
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
                edge === "left" ? "start-0" : "end-0",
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
            <PreviewChapterCards muted />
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

function StudioSectionsView({
  mode,
  orientation,
  ctx,
  isInline,
  swapper,
}: {
  readonly mode: "accordion" | "tabs"
  readonly orientation: "horizontal" | "vertical"
  readonly ctx: StudioContentContext
  readonly isInline: boolean
  readonly swapper: ReactNode
}) {
  const { section } = ctx
  const items = [
    [
      "overview",
      "Overview",
      `Workspace ${ctx.state.projectName} ships 15 adaptive components with 0 B unused overlay defaults.`,
    ],
    [
      "members",
      "Members",
      "Clara Moreau, Nadia Benali, and Liam Chen have maintain access.",
    ],
    [
      "billing",
      "Billing",
      "Open-source workspace — active selection syncs across Accordion and Tabs.",
    ],
  ] as const
  const advance = () =>
    section.setValue(
      section.value === "overview"
        ? "members"
        : section.value === "members"
          ? "billing"
          : "overview",
    )
  const inner = (
    <>
      {mode === "accordion" ? (
        <Accordion {...section.accordion}>
          {items.map(([value, label, body]) => (
            <AccordionItem key={value} value={value}>
              <AccordionTrigger>{label}</AccordionTrigger>
              <AccordionContent>{body}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      ) : (
        <Tabs {...section.tabs} orientation={orientation}>
          <TabsList>
            {items.map(([value, label]) => (
              <TabsTrigger key={value} value={value}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {items.map(([value, , body]) => (
            <TabsContent key={value} value={value}>
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
                {body}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      )}
      <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
        <span>
          Active:{" "}
          <strong className="text-foreground">{String(section.value)}</strong>
        </span>
        <Button size="xs" variant="outline" onClick={advance}>
          {mode === "accordion" ? "Next section" : "Next tab"}
        </Button>
      </div>
    </>
  )
  return isInline ? (
    <div
      className={cn(
        "w-full rounded-xl border border-border bg-card",
        mode === "accordion" ? "max-w-md p-3" : "max-w-lg p-4",
      )}
    >
      {inner}
    </div>
  ) : (
    <div className="flex flex-col gap-2.5 py-1">
      {inner}
      {swapper}
    </div>
  )
}

function StudioDrilldownStack({ ctx }: { readonly ctx: StudioContentContext }) {
  const depthSwapper = (
    <BreakpointSwapper
      ctx={ctx}
      label={
        ctx.syncOverlay
          ? "Swap breakpoint (preserves drilldown depth):"
          : "Swap breakpoint while open:"
      }
    />
  )
  const toggleRow = (
    id: string,
    label: string,
    key: "pushEnabled" | "quietEnabled" | "twoFactorEnabled",
  ) => (
    <div className="flex min-h-11 items-center justify-between gap-3 px-2">
      <Label htmlFor={id}>{label}</Label>
      <Switch
        id={id}
        checked={ctx.state[key]}
        onCheckedChange={(checked) => ctx.patch({ [key]: checked })}
      />
    </div>
  )
  return (
    <Drilldown controller={ctx.drilldown}>
      <DrilldownView id="root">
        <StudioFormBody ctx={ctx} />
        <div className="flex flex-col gap-1 border-t border-border pt-2">
          <DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>
          <DrilldownTrigger to="security">Security</DrilldownTrigger>
        </div>
      </DrilldownView>
      <DrilldownView
        id="notifications"
        title="Notifications"
        description="Configure alert channels."
        backLabel="Edit project"
      >
        <div className="flex flex-col gap-2 py-1">
          {toggleRow(
            "adaptive-builder-push-alerts",
            "Push alerts",
            "pushEnabled",
          )}
          <DrilldownTrigger to="quiet-hours">Quiet hours</DrilldownTrigger>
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
      {(
        [
          [
            "quiet-hours",
            "Quiet hours",
            "Silence non-urgent alerts overnight.",
            "Notifications",
            "adaptive-builder-quiet-hours",
            "Mute after 22:00",
            "quietEnabled",
          ],
          [
            "two-factor",
            "Two-factor auth",
            "Require TOTP codes for maintainers.",
            "Security",
            "adaptive-builder-2fa",
            "Enforce 2FA",
            "twoFactorEnabled",
          ],
        ] as const
      ).map(([id, title, description, backLabel, inputId, label, key]) => (
        <DrilldownView
          key={id}
          id={id}
          title={title}
          description={description}
          backLabel={backLabel}
        >
          <div className="flex flex-col gap-2 py-1">
            {toggleRow(inputId, label, key)}
            {depthSwapper}
          </div>
        </DrilldownView>
      ))}
    </Drilldown>
  )
}

function StudioBulkActionButtons({
  ctx,
  closeAfterAction,
}: {
  readonly ctx: StudioContentContext
  readonly closeAfterAction: boolean
}) {
  const disabled = ctx.state.selectedDocIds.length === 0
  const run = (label: string) => {
    ctx.patch((prev) => ({
      lastBulkAction: `${label} (${prev.selectedDocIds.length})`,
      selectedDocIds: [],
    }))
    if (closeAfterAction) ctx.onCloseOverlay()
  }
  const actions = [
    ["Archive", "Archived", "outline", ArchiveIcon],
    ["Export", "Exported", "outline", DownloadIcon],
    ["Delete", "Deleted", "destructive", Trash2Icon],
  ] as const
  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map(([label, result, variant, Icon]) => (
        <Button
          key={label}
          type="button"
          size="sm"
          variant={variant}
          disabled={disabled}
          onClick={() => run(result)}
        >
          <Icon aria-hidden="true" data-icon="inline-start" />
          {label}
        </Button>
      ))}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => ctx.patch({ selectedDocIds: [] })}
      >
        Clear
      </Button>
    </div>
  )
}

function InlineMeta({
  label,
  value,
  mono = false,
}: {
  readonly label: string
  readonly value: string
  readonly mono?: boolean
}) {
  return (
    <p className={cn("text-xs text-muted-foreground", mono ? "font-mono" : "")}>
      {label}: <span className="font-medium text-foreground">{value}</span>
    </p>
  )
}

function bindStaged<T>(
  ctrl: UseStagedValueResult<T>,
  staged: boolean,
): readonly [T, (next: T) => void] {
  return staged
    ? [ctrl.draft, (next) => ctrl.setDraft(next)]
    : [ctrl.committed, (next) => ctrl.commit(next)]
}

export function renderPayloadContentBody({
  contentId,
  pair,
  ctx,
  presentation,
  supportsDrilldown,
}: {
  readonly contentId: PayloadContentId
  readonly pair: EffectiveBuilderPair
  readonly ctx: StudioContentContext
  readonly presentation: "overlay" | "inline"
  readonly supportsDrilldown: boolean
}): ReactNode {
  const isInline = presentation === "inline"
  const stagedSummary = pair.staged
    ? getStagedSummaryForContent(contentId, ctx.staged)
    : null
  const stagedBanner =
    stagedSummary !== null ? (
      <StagedDraftBanner summary={stagedSummary} />
    ) : null
  const swapper = isInline ? null : <BreakpointSwapper ctx={ctx} />
  const frame = (
    inlineClassName: string,
    label: string,
    metaValue: string,
    node: ReactNode,
    mono = false,
  ) => (
    <div
      className={cn(
        "flex flex-col gap-2.5",
        isInline ? inlineClassName : "py-1",
      )}
    >
      {stagedBanner}
      {node}
      {isInline ? (
        <InlineMeta label={label} value={metaValue} mono={mono} />
      ) : (
        swapper
      )}
    </div>
  )

  switch (contentId) {
    case "form":
      return isInline ? (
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
            <StudioFormBody ctx={ctx} />
          </CardContent>
          <CardFooter>
            <div className="flex w-full items-center justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => ctx.patch({ projectName: "Systheme Studio" })}
              >
                Reset
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  ctx.patch((p) => ({ savedCount: p.savedCount + 1 }))
                }
              >
                Save changes
              </Button>
            </div>
          </CardFooter>
        </Card>
      ) : (
        <StudioFormBody ctx={ctx} />
      )

    case "drilldown":
      return isInline ? (
        <Card size="sm" className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Workspace settings</CardTitle>
            <CardDescription>
              Multi-view useDrilldown() stack in inline flow.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StudioDrilldownStack ctx={ctx} />
          </CardContent>
        </Card>
      ) : (
        <StudioDrilldownStack ctx={ctx} />
      )

    case "command-panel":
      return (
        <div
          className={cn(
            "flex flex-col gap-2.5",
            isInline ? "w-full max-w-md" : "py-1",
          )}
        >
          <div
            className={cn(
              "overflow-hidden border border-border bg-card",
              isInline ? "rounded-xl shadow-2xs" : "rounded-lg",
            )}
          >
            <CommandPanel
              items={COMMAND_ITEMS}
              itemToStringValue={(i) => i.label}
            >
              <CommandPanelInput placeholder="Search workspace commands..." />
              <CommandPanelList className="max-h-44">
                <CommandPanelEmpty>No matching command.</CommandPanelEmpty>
                <CommandPanelCollection>
                  {(item: CommandActionItem) => (
                    <CommandPanelItem
                      key={item.value}
                      value={item}
                      onClick={() => ctx.patch({ lastCommand: item.label })}
                    >
                      <span>{item.label}</span>
                      <span className="ms-auto text-xs text-muted-foreground">
                        {item.hint}
                      </span>
                    </CommandPanelItem>
                  )}
                </CommandPanelCollection>
              </CommandPanelList>
            </CommandPanel>
            {isInline ? (
              <div className="flex items-center justify-between border-t border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
                <span>{COMMAND_ITEMS.length} commands</span>
                <span className="font-mono">↑↓ · ↵</span>
              </div>
            ) : null}
          </div>
          {ctx.state.lastCommand !== null ? (
            <InlineMeta label="Last command" value={ctx.state.lastCommand} />
          ) : null}
          {isInline ? null : swapper}
        </div>
      )

    case "alert-confirm":
      return isInline ? (
        <Card size="sm" className="w-full max-w-md">
          <CardHeader>
            <CardTitle>
              <span className="inline-flex items-center gap-1.5">
                <ShieldAlertIcon
                  aria-hidden="true"
                  className="size-4 text-destructive"
                />
                Delete &ldquo;{ctx.state.projectName}&rdquo;?
              </span>
            </CardTitle>
            <CardDescription>
              This permanently removes the project and its deployments.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {ctx.state.confirmedCount > 0
                  ? `Confirmed (${ctx.state.confirmedCount})`
                  : "Inline destructive confirmation"}
              </span>
              <Button
                size="sm"
                variant="destructive"
                onClick={() =>
                  ctx.patch((p) => ({ confirmedCount: p.confirmedCount + 1 }))
                }
              >
                Delete
              </Button>
            </div>
          </CardFooter>
        </Card>
      ) : (
        <div className="flex flex-col gap-3 py-1">
          <p className="text-sm text-muted-foreground">
            This permanently removes{" "}
            <strong className="font-medium text-foreground">
              {ctx.state.projectName}
            </strong>{" "}
            and all associated deployments.
          </p>
          {ctx.state.confirmedCount > 0 ? (
            <Badge variant="outline">
              Confirmed {ctx.state.confirmedCount} time
              {ctx.state.confirmedCount === 1 ? "" : "s"}
            </Badge>
          ) : null}
          {swapper}
        </div>
      )

    case "faceted-filter": {
      const [value, onChange] = bindStaged(ctx.staged.facets, pair.staged)
      return frame(
        "w-full max-w-sm",
        "Active",
        ctx.staged.facets.committed.join(", ") || "None",
        <FacetedFilterInline
          title="Status"
          items={FACET_ITEMS}
          value={value}
          onValueChange={onChange}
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
        </FacetedFilterInline>,
      )
    }

    case "combobox": {
      const [value, onChange] = bindStaged(ctx.staged.framework, pair.staged)
      return frame(
        "w-full max-w-xs",
        "Selected",
        ctx.staged.framework.committed ?? "None",
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-2">
          <Combobox
            inline
            open
            items={FRAMEWORK_OPTIONS}
            value={value}
            onValueChange={(next) =>
              onChange(typeof next === "string" ? next : null)
            }
          >
            <ComboboxInput
              placeholder="Search frameworks…"
              showTrigger={false}
              className="w-full"
            />
            <ComboboxEmpty className="flex">No frameworks found.</ComboboxEmpty>
            <ComboboxList className="max-h-40">
              {(item: string) => (
                <ComboboxItem key={item} value={item}>
                  {item}
                </ComboboxItem>
              )}
            </ComboboxList>
          </Combobox>
        </div>,
      )
    }

    case "select": {
      const [activeValue, onChange] = bindStaged(
        ctx.staged.framework,
        pair.staged,
      )
      return frame(
        "w-full max-w-xs",
        "Selected",
        ctx.staged.framework.committed ?? "None",
        <div className="rounded-lg border border-border bg-card p-2.5">
          <RadioGroup
            aria-label="Target framework"
            value={activeValue ?? FRAMEWORK_OPTIONS[0]!}
            onValueChange={(next) => {
              if (typeof next !== "string") return
              onChange(next)
              if (!pair.staged && !isInline) ctx.onCloseOverlay()
            }}
          >
            {FRAMEWORK_OPTIONS.map((option) => {
              const itemId = `adaptive-studio-framework-${option.toLowerCase().replace(/\W+/g, "-")}`
              return (
                <div key={option} className="flex items-center gap-2.5 py-0.5">
                  <RadioGroupItem id={itemId} value={option} />
                  <Label htmlFor={itemId}>{option}</Label>
                </div>
              )
            })}
          </RadioGroup>
        </div>,
      )
    }

    case "calendar":
    case "calendar-range": {
      const isRange = contentId === "calendar-range"
      const [singleDate, setSingleDate] = bindStaged(
        ctx.staged.date,
        pair.staged,
      )
      const [rangeDate, setRangeDate] = bindStaged(
        ctx.staged.dateRange,
        pair.staged,
      )
      return frame(
        "items-center",
        "Selected",
        isRange
          ? formatDateRangeShort(ctx.staged.dateRange.committed)
          : formatDateShort(ctx.staged.date.committed),
        <div
          data-slot="card-content"
          className={cn(
            "flex flex-col items-center",
            isInline ? "rounded-xl border border-border bg-card p-1" : "",
          )}
        >
          {isRange ? (
            <Calendar
              mode="range"
              selected={rangeDate}
              onSelect={setRangeDate}
              className="mx-auto w-fit"
            />
          ) : (
            <Calendar
              mode="single"
              selected={singleDate}
              onSelect={(next) => {
                setSingleDate(next)
                if (!pair.staged && !isInline) ctx.onCloseOverlay()
              }}
              className="mx-auto w-fit"
            />
          )}
        </div>,
      )
    }

    case "time-picker": {
      const [value, onChange] = bindStaged(ctx.staged.time, pair.staged)
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        ctx.staged.time.committed ?? "None",
        <TimePicker
          value={value}
          onValueChange={onChange}
          min="09:00"
          max="14:30"
          minuteStep={30}
        >
          <TimePickerPanel className="w-full">
            <TimePickerSlots
              aria-label="Studio time slots"
              className="grid-cols-3"
            />
            <TimePickerFooter visibility="always">
              <TimePickerNow className="me-auto" />
              <span className="text-xs text-muted-foreground tabular-nums">
                {value ?? "None"}
              </span>
            </TimePickerFooter>
          </TimePickerPanel>
        </TimePicker>,
        true,
      )
    }

    case "time-range-picker": {
      const [value, onChange] = bindStaged(ctx.staged.timeRange, pair.staged)
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        formatTimeRangeShort(ctx.staged.timeRange.committed),
        <TimeRangePicker
          value={value}
          onValueChange={onChange}
          min="09:00"
          max="14:30"
          minuteStep={30}
        >
          <TimeRangePickerPanel className="w-full">
            <TimeRangePickerSlots
              aria-label="Studio time range slots"
              className="grid-cols-3"
            />
            <TimeRangePickerFooter visibility="always">
              <span className="me-auto text-xs text-muted-foreground tabular-nums">
                {formatTimeRangeShort(value)}
              </span>
              <TimeRangePickerDuration />
            </TimeRangePickerFooter>
          </TimeRangePickerPanel>
        </TimeRangePicker>,
        true,
      )
    }

    case "date-time-picker": {
      const [value, onChange] = bindStaged(ctx.staged.dateTime, pair.staged)
      return frame(
        "w-full max-w-lg items-center",
        "Committed",
        formatDateTimeShort(ctx.staged.dateTime.committed),
        <DateTimePicker
          value={value}
          onValueChange={onChange}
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
                  aria-label="Studio date-time slots"
                  className="grid-cols-2"
                />
              </div>
            </div>
            <DateTimePickerFooter visibility="always">
              <DateTimePickerNow className="me-auto" />
            </DateTimePickerFooter>
          </DateTimePickerPanel>
        </DateTimePicker>,
        true,
      )
    }

    case "menu-list":
    case "nav-list": {
      const isMenu = contentId === "menu-list"
      const list = isMenu ? (
        <MenuList
          subMode={pair.content.menuSubMode ?? "drilldown"}
          drilldown={
            (pair.content.menuSubMode ?? "drilldown") === "drilldown" &&
            supportsDrilldown
              ? ctx.menuDrilldown
              : undefined
          }
          onClose={isInline ? undefined : ctx.onCloseOverlay}
        >
          <SharedMenuItems ctx={ctx} />
        </MenuList>
      ) : (
        <NavList
          mode={pair.content.navMode ?? "drilldown"}
          drilldown={
            (pair.content.navMode ?? "drilldown") === "drilldown" &&
            supportsDrilldown
              ? ctx.navDrilldown
              : undefined
          }
          onNavigate={isInline ? undefined : ctx.onCloseOverlay}
        >
          <SharedNavItems ctx={ctx} />
        </NavList>
      )
      return isInline ? (
        <div className="flex w-full max-w-xs flex-col items-center gap-2.5">
          <div className="w-full rounded-xl border border-border bg-card p-2">
            {list}
          </div>
          <Badge variant="outline">
            {isMenu
              ? `Last: ${ctx.state.lastMenuAction} · ${ctx.state.density}${ctx.state.showGrid ? " · grid" : ""}`
              : `Active route: ${ctx.state.activeRoute}`}
          </Badge>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 py-1">
          {list}
          {swapper}
        </div>
      )
    }

    case "breadcrumb":
      return isInline ? (
        <StudioBreadcrumbTrailHost ctx={ctx} />
      ) : (
        <StudioCollapsedBreadcrumbMenuList
          collapsed={STUDIO_BREADCRUMB_ITEMS}
          ctx={ctx}
          swapper={swapper}
        />
      )

    case "bulk-actions":
      return isInline ? (
        <div className="flex w-full flex-col items-center gap-3">
          <StudioSelectableRows ctx={ctx} />
          <div className="flex w-full max-w-md flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <span className="text-xs font-medium text-muted-foreground">
              {ctx.state.selectedDocIds.length} selected
            </span>
            <StudioBulkActionButtons ctx={ctx} closeAfterAction={false} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 py-1">
          <p className="text-xs text-muted-foreground">
            {ctx.state.selectedDocIds.length} document
            {ctx.state.selectedDocIds.length === 1 ? "" : "s"} selected. Actions
            sync with desktop ActionBar.
          </p>
          <StudioBulkActionButtons ctx={ctx} closeAfterAction />
          {swapper}
        </div>
      )

    case "accordion":
    case "tabs":
      return (
        <StudioSectionsView
          mode={contentId}
          orientation={
            contentId === "tabs"
              ? (pair.content.orientation ?? "horizontal")
              : "horizontal"
          }
          ctx={ctx}
          isInline={isInline}
          swapper={swapper}
        />
      )

    case "navbar":
      return <NavbarMiniPreview />

    case "scroll-progress":
      return (
        <ScrollProgressMiniPreview
          edge={pair.content.scrollProgressEdge ?? "top"}
        />
      )

    case "by-input":
      return (
        <div
          className={cn(
            "flex w-full flex-col gap-3",
            isInline
              ? "max-w-md rounded-xl border border-border bg-card p-4"
              : "py-1",
          )}
        >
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
                  onClick={() =>
                    ctx.patch((p) => ({ byInputCount: p.byInputCount + 1 }))
                  }
                >
                  Save
                  <Kbd className="ms-1">⌘S</Kbd>
                </Button>
              </div>
            }
            coarse={
              <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                <span>Touch-optimized button with zero hover traps</span>
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  onClick={() =>
                    ctx.patch((p) => ({ byInputCount: p.byInputCount + 1 }))
                  }
                >
                  Tap to save draft
                </Button>
              </div>
            }
          />
          <p className="text-xs text-muted-foreground">
            {ctx.state.byInputCount > 0
              ? `Saved ${ctx.state.byInputCount} time${ctx.state.byInputCount === 1 ? "" : "s"}.`
              : "Toggle Input Capability in the preview toolbar to switch live."}
          </p>
          {swapper}
        </div>
      )

    default: {
      const _exhaustive: never = contentId
      return _exhaustive
    }
  }
}
