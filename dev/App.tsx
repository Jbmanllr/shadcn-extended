import {
  Fragment,
  Suspense,
  lazy,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react"

import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ResponsiveProvider,
  type ResponsiveProviderProps,
} from "@/components/ui/responsive-provider"
import { ScrollProgressBar } from "@/components/ui/scroll-progress"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  useCompiledBreakpointValue,
  useResponsiveSurface,
} from "@/hooks/use-responsive-surface"
import type {
  Breakpoint,
  CompiledBreakpointTable,
} from "@/lib/responsive-engine"

import { HybridTooltipDemo } from "../registry/base/examples/overlays/hybrid-tooltip-demo"
import { NavbarDemo } from "../registry/base/examples/navigation/navbar-demo"
import { ResponsiveActionBarDemo } from "../registry/base/examples/navigation/responsive-action-bar-demo"
import { ResponsiveAlertDialogDemo } from "../registry/base/examples/overlays/responsive-alert-dialog-demo"
import { ResponsiveBreadcrumbDemo } from "../registry/base/examples/navigation/responsive-breadcrumb-demo"
import { ResponsiveComboboxDemo } from "../registry/base/examples/pickers/responsive-combobox-demo"
import { ResponsiveCommandDemo } from "../registry/base/examples/pickers/responsive-command-demo"
import { ResponsiveCommandDialogDemo } from "../registry/base/examples/pickers/responsive-command-dialog-demo"
import { ResponsiveContextMenuDemo } from "../registry/base/examples/menus/responsive-context-menu-demo"
import { ResponsiveDatePickerDemo } from "../registry/base/examples/pickers/responsive-date-picker-demo"
import { ResponsiveDateRangePickerDemo } from "../registry/base/examples/pickers/responsive-date-range-picker-demo"
import { ResponsiveDateTimePickerDemo } from "../registry/base/examples/pickers/datetime/responsive-date-time-picker-demo"
import { ResponsiveDialogDemo } from "../registry/base/examples/overlays/responsive-dialog-demo"
import { ResponsiveDropdownMenuDemo } from "../registry/base/examples/menus/responsive-dropdown-menu-demo"
import { ResponsiveFacetedFilterDemo } from "../registry/base/examples/pickers/responsive-faceted-filter-demo"
import { ResponsiveFiltersDemo } from "../registry/base/examples/pickers/responsive-filters-demo"
import { ResponsiveHoverCardDemo } from "../registry/base/examples/overlays/responsive-hover-card-demo"
import { ResponsiveInspectorDemo } from "../registry/base/examples/navigation/responsive-inspector-demo"
import { ResponsiveMenubarDemo } from "../registry/base/examples/menus/responsive-menubar-demo"
import { ResponsiveNavigationMenuDemo } from "../registry/base/examples/navigation/responsive-navigation-menu-demo"
import { ResponsivePopoverDemo } from "../registry/base/examples/overlays/responsive-popover-demo"
import { ResponsiveSelectDemo } from "../registry/base/examples/pickers/responsive-select-demo"
import { ResponsiveSheetDemo } from "../registry/base/examples/overlays/responsive-sheet-demo"
import { ScrollProgressDemo } from "../registry/base/examples/navigation/scroll-progress-demo"
import { DateTimePickerDemo } from "../registry/base/examples/pickers/datetime/date-time-picker-demo"
import { ResponsiveTimePickerDemo } from "../registry/base/examples/pickers/time/responsive-time-picker-demo"
import { ResponsiveTimeRangePickerDemo } from "../registry/base/examples/pickers/time/responsive-time-range-picker-demo"
import { TimePickerDemo } from "../registry/base/examples/pickers/time/time-picker-demo"
import { TimeRangePickerDemo } from "../registry/base/examples/pickers/time/time-range-picker-demo"
import { FacetedFilterShowcase } from "./faceted-filter-showcase"

const NavbarPlayground = lazy(() =>
  import("./navbar-playground").then((module) => ({
    default: module.NavbarPlayground,
  })),
)

const TimePickersPlayground = lazy(() =>
  import("./time-pickers-playground").then((module) => ({
    default: module.TimePickersPlayground,
  })),
)

type ShowcaseRoute =
  "showcase" | "playground-navbar" | "playground-time-pickers"

const NAVBAR_PLAYGROUND_HASH = "#playground/navbar"
const TIME_PICKERS_PLAYGROUND_HASH = "#playground/time-pickers"

function getShowcaseRouteSnapshot(): ShowcaseRoute {
  if (typeof window === "undefined") {
    return "showcase"
  }
  if (window.location.hash === NAVBAR_PLAYGROUND_HASH) {
    return "playground-navbar"
  }
  if (window.location.hash === TIME_PICKERS_PLAYGROUND_HASH) {
    return "playground-time-pickers"
  }
  return "showcase"
}

function getShowcaseRouteServerSnapshot(): ShowcaseRoute {
  return "showcase"
}

function subscribeShowcaseRoute(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {}
  }
  window.addEventListener("hashchange", onStoreChange)
  return () => {
    window.removeEventListener("hashchange", onStoreChange)
  }
}

function setShowcaseHash(hash: string): void {
  if (typeof window === "undefined") {
    return
  }
  if (window.location.hash !== hash) {
    window.location.hash = hash
  }
}

interface ShowcasePreset<TId extends string = string> {
  readonly id: TId
  readonly label: string
  readonly description: string
  readonly providerProps: Omit<ResponsiveProviderProps, "children">
}

const SHOWCASE_PRESETS = [
  {
    id: "default",
    label: "Default (md, bottom / right)",
    description:
      "Default Breakpoint md with bottom Drawer and right Sheet Edge Directions.",
    providerProps: {
      defaultResponsive: "md",
      defaultEdge: { drawer: "bottom", sheet: "right" },
    },
  },
  {
    id: "top-left",
    label: "Top Drawer / Left Sheet",
    description:
      "Overrides default Edge Directions to top for Drawer and left for Sheet.",
    providerProps: {
      defaultResponsive: "md",
      defaultEdge: { drawer: "top", sheet: "left" },
    },
  },
  {
    id: "drawer-only",
    label: "Always Drawer",
    description:
      "Forces the Default Fallback Surface (Drawer) across all Breakpoints for inherited defaults.",
    providerProps: {
      defaultResponsive: { base: "drawer" },
      defaultEdge: { drawer: "bottom", sheet: "right" },
    },
  },
  {
    id: "coarse",
    label: "Coarse Pointer",
    description:
      "Overrides Input Capability to coarse touch pointer via ResponsiveProvider.",
    providerProps: {
      defaultResponsive: "md",
      defaultEdge: { drawer: "bottom", sheet: "right" },
      inputCapability: "coarse",
    },
  },
] as const satisfies readonly ShowcasePreset[]

type PresetId = (typeof SHOWCASE_PRESETS)[number]["id"]

const PRESET_BY_ID: ReadonlyMap<string, (typeof SHOWCASE_PRESETS)[number]> =
  new Map(SHOWCASE_PRESETS.map((preset) => [preset.id, preset]))

const PRESET_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  SHOWCASE_PRESETS.map((preset) => [preset.id, preset.label]),
)

function isPresetId(value: string | null): value is PresetId {
  return value !== null && PRESET_BY_ID.has(value)
}

interface DemoCatalogEntry {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly surfaces: string
  readonly fullWidth?: boolean
  readonly action?: ReactNode
  readonly Demo: ComponentType
}

interface DemoTierSection {
  readonly id: string
  readonly heading: string
  readonly subtitle?: string
  readonly demos: readonly DemoCatalogEntry[]
}

const SHOWCASE_TIERS: readonly DemoTierSection[] = [
  {
    id: "tier1-heading",
    heading: "Tier 1 — Core Overlays",
    demos: [
      {
        id: "demo-responsive-dialog",
        title: "ResponsiveDialog",
        description:
          "Adapts from a Drawer on phones to a Sheet on tablets and a centered Dialog Native Surface on desktop.",
        surfaces: "Dialog · Drawer · Sheet",
        Demo: ResponsiveDialogDemo,
      },
      {
        id: "demo-responsive-popover",
        title: "ResponsivePopover",
        description:
          "Adapts across Drawer (base), Sheet (sm), and Popover Native Surface (lg) with per-Surface modal defaults.",
        surfaces: "Popover · Drawer · Sheet",
        Demo: ResponsivePopoverDemo,
      },
      {
        id: "demo-responsive-dropdown-menu",
        title: "ResponsiveDropdownMenu",
        description:
          "Adapts across Drawer Action Sheet, Sheet Action Sheet with single-portal drill-down, and DropdownMenu Native Surface.",
        surfaces: "DropdownMenu · Action Sheet",
        Demo: ResponsiveDropdownMenuDemo,
      },
      {
        id: "demo-responsive-sheet",
        title: "ResponsiveSheet",
        description:
          "2-way overlay inheriting ResponsiveProvider defaults (Drawer below md, Sheet at md+).",
        surfaces: "Sheet · Drawer",
        Demo: ResponsiveSheetDemo,
      },
    ],
  },
  {
    id: "tier2-heading",
    heading: "Tier 2 — SaaS Pickers & Menus",
    demos: [
      {
        id: "demo-responsive-combobox",
        title: "ResponsiveCombobox",
        description:
          "Single- and multi-select combobox with inline input or button triggers, Staged Draft commits, and filtered remote-style lists.",
        surfaces: "Combobox · Drawer · Sheet",
        Demo: ResponsiveComboboxDemo,
      },
      {
        id: "demo-responsive-command",
        title: "ResponsiveCommand",
        description:
          "Standalone embedded command list built on Base UI Autocomplete with accent-insensitive filtering, virtualized items support, and zero overlay dependencies.",
        surfaces: "Embedded",
        Demo: ResponsiveCommandDemo,
      },
      {
        id: "demo-responsive-command-dialog",
        title: "ResponsiveCommandDialog",
        description:
          "3-way ⌘K command palette overlay with deduplicated keyboard shortcuts and in-place nested sub-pages across Dialog, Drawer, and Sheet.",
        surfaces: "Dialog · Drawer · Sheet",
        Demo: ResponsiveCommandDialogDemo,
      },
      {
        id: "demo-responsive-date-picker",
        title: "ResponsiveDatePicker",
        description:
          "Single-date picker with quick presets and month/year dropdown navigation across Popover, Drawer, and Sheet.",
        surfaces: "Popover · Drawer · Sheet",
        Demo: ResponsiveDatePickerDemo,
      },
      {
        id: "demo-responsive-date-range-picker",
        title: "ResponsiveDateRangePicker",
        description:
          "Date-range picker adapting 2-to-1 months with presets, half-range protection, and mobile Staged Draft commits.",
        surfaces: "Popover · Drawer · Sheet",
        Demo: ResponsiveDateRangePickerDemo,
      },
      {
        id: "demo-time-picker",
        title: "TimePicker",
        description:
          "Standalone Wall Time picker with scrollable Columns Popover, 2D Slots inline TimePickerPanel, List view, tolerant external Input with native HTML form submission/reset, Presets, and Now.",
        surfaces: "Popover · Inline · Input",
        fullWidth: true,
        Demo: TimePickerDemo,
      },
      {
        id: "demo-responsive-time-picker",
        title: "ResponsiveTimePicker",
        description:
          "3-Surface Wall Time picker adapting across Popover, Drawer, and Sheet with touch-safe focus, swipe-protected staged Columns, Presets, Now, and immediate 15-minute List.",
        surfaces: "Popover · Drawer · Sheet",
        fullWidth: true,
        action: (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setShowcaseHash(TIME_PICKERS_PLAYGROUND_HASH)
            }}
          >
            Open Playground
          </Button>
        ),
        Demo: ResponsiveTimePickerDemo,
      },
      {
        id: "demo-time-range-picker",
        title: "TimeRangePicker",
        description:
          "Standalone Wall Time range picker with dual external Inputs, Sticky Duration, DurationPreset, tabbed List Popover, dual HTML form submission/reset, and inline 2-click Slots.",
        surfaces: "Popover · Inline · Tabs · Input",
        fullWidth: true,
        Demo: TimeRangePickerDemo,
      },
      {
        id: "demo-responsive-time-range-picker",
        title: "ResponsiveTimeRangePicker",
        description:
          "3-Surface Wall Time range picker adapting across Popover, Drawer, and Sheet with STAGED_ADAPTED_COMMIT_DEFAULTS, 44 px PickerTabs, 48 px List duration hints, Presets rail, multi-trigger coordination, and allowOvernight +1d.",
        surfaces: "Popover · Drawer · Sheet · Tabs",
        fullWidth: true,
        Demo: ResponsiveTimeRangePickerDemo,
      },
      {
        id: "demo-date-time-picker",
        title: "DateTimePicker",
        description:
          "Standalone date-and-time picker pairing Calendar with all four Time* views across side-by-side Popover and inline DateTimePickerPanel, pure resolveOnSelect presets, DST Disambiguation, and native iso-utc form submission.",
        surfaces: "Popover · Inline · Form",
        fullWidth: true,
        Demo: DateTimePickerDemo,
      },
      {
        id: "demo-responsive-date-time-picker",
        title: "ResponsiveDateTimePicker",
        description:
          "3-Surface Date & Time picker with pure-CSS 0 px ResponsiveDateTimePickerTabs, America/New_York DST disambiguation, min/max bounds, and STAGED_ADAPTED_COMMIT_DEFAULTS.",
        surfaces: "Popover · Drawer · Sheet",
        fullWidth: true,
        Demo: ResponsiveDateTimePickerDemo,
      },
      {
        id: "demo-responsive-select",
        title: "ResponsiveSelect",
        description:
          "Adaptive select for long lists and rich option rows with native HTML form submission across Select, Drawer, and Sheet.",
        surfaces: "Select · Drawer · Sheet",
        Demo: ResponsiveSelectDemo,
      },
      {
        id: "demo-responsive-context-menu",
        title: "ResponsiveContextMenu",
        description:
          "Right-click context menu on fine pointers with an explicit touch trigger button on coarse pointers and small Breakpoints.",
        surfaces: "ContextMenu · Action Sheet",
        Demo: ResponsiveContextMenuDemo,
      },
      {
        id: "demo-faceted-filter",
        title: "FacetedFilter",
        description:
          "Standalone Popover and inline faceted filters with grouped options, selection bounds, async search & pagination, and 1,000+ item virtualization.",
        surfaces: "Popover · Inline · Async · Virtual",
        fullWidth: true,
        Demo: FacetedFilterShowcase,
      },
      {
        id: "demo-responsive-faceted-filter",
        title: "ResponsiveFacetedFilter",
        description:
          "Standalone faceted filter with searchable multi-select, single-select, and compact trigger count badges across Popover, Drawer, and Sheet.",
        surfaces: "Popover · Drawer · Sheet",
        Demo: ResponsiveFacetedFilterDemo,
      },
      {
        id: "demo-responsive-filters",
        title: "ResponsiveFilters",
        description:
          "Multi-facet filter hub adapting across an inline bar, nested mobile Drawers, and Sheet drill-down with atomic Staged Draft commits.",
        surfaces: "Bar · Drawer · Sheet",
        Demo: ResponsiveFiltersDemo,
      },
    ],
  },
  {
    id: "tier3-heading",
    heading: "Tier 3 — Specialized, Contextual & Hybrid Touch Components",
    subtitle:
      "Input Capability hybrids, strict-lock confirmation, navigation, menubars, bulk-selection action bars, and companion inspectors.",
    demos: [
      {
        id: "demo-hybrid-tooltip",
        title: "HybridTooltip",
        description:
          "Switches dedicated infotips from Tooltip to a tap-friendly Popover on coarse touch pointers while keeping action buttons and links tap-safe.",
        surfaces: "Tooltip · Popover",
        Demo: HybridTooltipDemo,
      },
      {
        id: "demo-responsive-hover-card",
        title: "ResponsiveHoverCard",
        description:
          "Adapts across HoverCard, dual-modality Popover, Drawer, and Sheet—keeping entity cards interactive on touch while letting link previews stay native.",
        surfaces: "HoverCard · Popover · Drawer · Sheet",
        Demo: ResponsiveHoverCardDemo,
      },
      {
        id: "demo-responsive-menubar",
        title: "ResponsiveMenubar",
        description:
          "Application menubar adapting across Menubar Native Surface and Drawer or Sheet Action Sheet, hiding keyboard shortcuts on touch-only devices.",
        surfaces: "Menubar · Action Sheet",
        Demo: ResponsiveMenubarDemo,
      },
      {
        id: "demo-responsive-breadcrumb",
        title: "ResponsiveBreadcrumb",
        description:
          "Breadcrumb trail with Breakpoint-driven collapsing and adaptive ellipsis menus across Dropdown, Drawer, and Sheet.",
        surfaces: "Breadcrumb · Dropdown · Action Sheet",
        Demo: ResponsiveBreadcrumbDemo,
      },
      {
        id: "demo-responsive-alert-dialog",
        title: "ResponsiveAlertDialog",
        description:
          "Strict-lock confirmation overlay blocking swipe and backdrop dismissal across AlertDialog, Drawer, and Sheet, with Cancel focused by default.",
        surfaces: "AlertDialog · Drawer · Sheet",
        fullWidth: true,
        Demo: ResponsiveAlertDialogDemo,
      },
      {
        id: "demo-responsive-navigation-menu",
        title: "ResponsiveNavigationMenu",
        description:
          "Adaptive navigation menu with Accordion and multi-level Drilldown panels across NavigationMenu, Drawer, and Sheet.",
        surfaces: "NavigationMenu · Accordion · Drilldown",
        fullWidth: true,
        Demo: ResponsiveNavigationMenuDemo,
      },
      {
        id: "demo-responsive-action-bar",
        title: "ResponsiveActionBar",
        description:
          "Bulk-selection toolbar with an adaptive Overflow menu and opt-in non-modal Drawer or Sheet presets on smaller Breakpoints.",
        surfaces: "Bar · Drawer · Sheet · Overflow",
        fullWidth: true,
        Demo: ResponsiveActionBarDemo,
      },
      {
        id: "demo-responsive-inspector",
        title: "ResponsiveInspector",
        description:
          "Persistent companion workspace adapting across a docked Panel, non-modal snap-point Drawer, and zero-backdrop Sheet without blocking canvas clicks.",
        surfaces: "Panel · Drawer · Sheet",
        fullWidth: true,
        Demo: ResponsiveInspectorDemo,
      },
      {
        id: "demo-navbar",
        title: "Navbar",
        description:
          "Unified 4-edge navigation bar across top, bottom, left, and right with presets, Breakpoint edge transitions, Navigation Rails, and a 2D Nav Indicator.",
        surfaces: "4-Edge · Presets · Rail · Pill",
        fullWidth: true,
        action: (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setShowcaseHash(NAVBAR_PLAYGROUND_HASH)
            }}
          >
            Open Fullscreen Playground
          </Button>
        ),
        Demo: NavbarDemo,
      },
      {
        id: "demo-scroll-progress",
        title: "ScrollProgress",
        description:
          "Scroll progress primitives sharing one scroll tracker across 4-edge linear bars, circular rings, segmented tracks, and percentage readouts.",
        surfaces: "Bar · Ring · Segments · Value",
        fullWidth: true,
        Demo: ScrollProgressDemo,
      },
    ],
  },
]

const BREAKPOINT_TABLE: CompiledBreakpointTable<Breakpoint> = {
  table: {
    base: "base",
    sm: "sm",
    md: "md",
    lg: "lg",
    xl: "xl",
    "2xl": "2xl",
  },
  transitions: ["sm", "md", "lg", "xl", "2xl"],
}

const THREE_WAY_DEMO_MAP = {
  base: "drawer",
  sm: "sheet",
  lg: "dialog",
} as const

function ShowcaseStatusBar() {
  const breakpoint = useCompiledBreakpointValue(BREAKPOINT_TABLE)
  const sheetResolved = useResponsiveSurface(undefined, "sheet")
  const threeWayResolved = useResponsiveSurface(THREE_WAY_DEMO_MAP, "dialog")
  const inputCapability = useInputCapability()

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">Active resolution:</span>
        <Badge variant="outline" data-testid="showcase-breakpoint">
          Breakpoint: {breakpoint}
        </Badge>
        <Badge variant="outline" data-testid="showcase-input-capability">
          Input Capability: {inputCapability}
        </Badge>
        <Badge variant="secondary" data-testid="showcase-sheet-surface">
          Inherited default: {sheetResolved.surface}
          {"edge" in sheetResolved ? ` (${sheetResolved.edge})` : ""}
        </Badge>
        <Badge variant="secondary" data-testid="showcase-three-way-surface">
          3-way demo: {threeWayResolved.surface}
          {"edge" in threeWayResolved ? ` (${threeWayResolved.edge})` : ""}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        Provider defaultResponsive applies to demos that inherit defaults
        (ResponsiveSheet, ResponsiveHoverCard, ResponsiveInspector); explicit
        3-way demos follow base/sm/lg Breakpoints while inheriting defaultEdge.
      </p>
    </div>
  )
}

interface DemoCardProps {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly surfaces: string
  readonly fullWidth?: boolean
  readonly action?: ReactNode
  readonly children: ReactNode
}

function DemoCard({
  id,
  title,
  description,
  surfaces,
  fullWidth = false,
  action,
  children,
}: DemoCardProps) {
  const headingId = `${id}-heading`

  return (
    <section
      aria-labelledby={headingId}
      className={cn(fullWidth && "md:col-span-2")}
    >
      <Card className="h-full justify-between">
        <CardHeader>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <CardTitle>
                <h3 id={headingId}>{title}</h3>
              </CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                {action}
                <Badge variant="outline">{surfaces}</Badge>
              </div>
            </div>
            <CardDescription>{description}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div
            className={cn("w-full", !fullWidth && "flex items-center gap-2")}
          >
            {children}
          </div>
        </CardContent>
      </Card>
    </section>
  )
}

export function App() {
  const route = useSyncExternalStore(
    subscribeShowcaseRoute,
    getShowcaseRouteSnapshot,
    getShowcaseRouteServerSnapshot,
  )
  const [presetId, setPresetId] = useState<PresetId>("default")
  const activePreset = PRESET_BY_ID.get(presetId) ?? SHOWCASE_PRESETS[0]

  if (route === "playground-navbar") {
    return (
      <ResponsiveProvider {...activePreset.providerProps}>
        <Suspense fallback={null}>
          <NavbarPlayground
            onBackToShowcase={() => {
              setShowcaseHash("#showcase")
            }}
          />
        </Suspense>
      </ResponsiveProvider>
    )
  }

  if (route === "playground-time-pickers") {
    return (
      <ResponsiveProvider {...activePreset.providerProps}>
        <Suspense fallback={null}>
          <TimePickersPlayground
            onBackToShowcase={() => {
              setShowcaseHash("#showcase")
            }}
          />
        </Suspense>
      </ResponsiveProvider>
    )
  }

  return (
    <div className="min-h-dvh">
      <ScrollProgressBar
        edge="top"
        position="sticky"
        role="presentation"
        aria-hidden="true"
        data-testid="site-scroll-progress"
      />
      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
        <header className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              shadcn-extended
            </h1>
            <Badge variant="secondary">Tiers 1–3 · Base UI</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Interactive development harness for responsive overlays, pickers,
            menus, hybrid touch components, navigation, and companion workspaces
            across Breakpoints and ResponsiveProvider presets.
          </p>
        </header>

        <main className="flex flex-col gap-6">
          <section
            aria-labelledby="provider-presets-heading"
            className="flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2
                  id="provider-presets-heading"
                  className="text-sm font-medium text-foreground"
                >
                  ResponsiveProvider Presets
                </h2>
                <p className="text-xs text-muted-foreground">
                  {activePreset.description}
                </p>
              </div>
              <Select
                value={presetId}
                items={PRESET_LABELS}
                onValueChange={(next) => {
                  if (isPresetId(next)) {
                    setPresetId(next)
                  }
                }}
              >
                <SelectTrigger aria-label="ResponsiveProvider preset">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {SHOWCASE_PRESETS.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        {preset.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </section>

          <Separator />

          <ResponsiveProvider {...activePreset.providerProps}>
            <div className="flex flex-col gap-6">
              <ShowcaseStatusBar />

              {SHOWCASE_TIERS.map((tier, index) => (
                <Fragment key={tier.id}>
                  {index > 0 ? <Separator /> : null}
                  <section
                    aria-labelledby={tier.id}
                    className="flex flex-col gap-4"
                  >
                    <div className="flex flex-col gap-1">
                      <h2
                        id={tier.id}
                        className="text-lg font-semibold tracking-tight text-foreground"
                      >
                        {tier.heading}
                      </h2>
                      {tier.subtitle !== undefined ? (
                        <p className="text-xs text-muted-foreground">
                          {tier.subtitle}
                        </p>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {tier.demos.map(
                        ({
                          id,
                          title,
                          description,
                          surfaces,
                          fullWidth,
                          action,
                          Demo,
                        }) => (
                          <DemoCard
                            key={id}
                            id={id}
                            title={title}
                            description={description}
                            surfaces={surfaces}
                            fullWidth={fullWidth}
                            action={action}
                          >
                            <Demo />
                          </DemoCard>
                        ),
                      )}
                    </div>
                  </section>
                </Fragment>
              ))}
            </div>
          </ResponsiveProvider>
        </main>
      </div>
    </div>
  )
}
