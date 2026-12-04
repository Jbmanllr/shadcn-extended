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
  CardAction,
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
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"

import { HybridTooltipDemo } from "../registry/base/examples/overlays/hybrid-tooltip-demo"
import { NavbarDemo } from "../registry/base/examples/navigation/navbar-demo"
import { ResponsiveActionBarDemo } from "../registry/base/examples/navigation/responsive-action-bar-demo"
import { ResponsiveAlertDialogDemo } from "../registry/base/examples/overlays/responsive-alert-dialog-demo"
import { ResponsiveBreadcrumbDemo } from "../registry/base/examples/navigation/responsive-breadcrumb-demo"
import { ResponsiveComboboxDemo } from "../registry/base/examples/pickers/responsive-combobox-demo"
import { ResponsiveCommandDemo } from "../registry/base/examples/pickers/responsive-command-demo"
import { ResponsiveContextMenuDemo } from "../registry/base/examples/menus/responsive-context-menu-demo"
import { ResponsiveDatePickerDemo } from "../registry/base/examples/pickers/responsive-date-picker-demo"
import { ResponsiveDateRangePickerDemo } from "../registry/base/examples/pickers/responsive-date-range-picker-demo"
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
import { FacetedFilterShowcase } from "./faceted-filter-showcase"

const NavbarPlayground = lazy(() =>
  import("./navbar-playground").then((module) => ({
    default: module.NavbarPlayground,
  })),
)

type ShowcaseRoute = "showcase" | "playground-navbar"

const NAVBAR_PLAYGROUND_HASH = "#playground/navbar"

function getShowcaseRouteSnapshot(): ShowcaseRoute {
  if (typeof window === "undefined") {
    return "showcase"
  }
  return window.location.hash === NAVBAR_PLAYGROUND_HASH
    ? "playground-navbar"
    : "showcase"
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
          "Adapts from a bottom Drawer at base to a right Sheet at sm and a centered Dialog Native Surface at lg.",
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
          "Adapts across Action Sheet Drawer, Action Sheet Sheet with single-portal drill-down, and DropdownMenu Native Surface.",
        surfaces: "DropdownMenu · Action Sheet",
        Demo: ResponsiveDropdownMenuDemo,
      },
      {
        id: "demo-responsive-sheet",
        title: "ResponsiveSheet",
        description:
          "2-way overlay inheriting ResponsiveProvider defaults (bottom Drawer below md, right Sheet at md+).",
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
          "Single and multi-select combobox on @base-ui/react/combobox with Pattern A/B triggers, Staged Draft commits, and async ergonomics.",
        surfaces: "Combobox · Drawer · Sheet",
        Demo: ResponsiveComboboxDemo,
      },
      {
        id: "demo-responsive-command",
        title: "ResponsiveCommand",
        description:
          "Embedded command core and 3-way ⌘K command dialog on @base-ui/react/autocomplete (ADR-0007) with in-place nested sub-pages.",
        surfaces: "Dialog · Drawer · Sheet",
        Demo: ResponsiveCommandDemo,
      },
      {
        id: "demo-responsive-date-picker",
        title: "ResponsiveDatePicker",
        description:
          "Single-date picker over unmodified host Calendar (react-day-picker v10) with composable presets and captionLayout dropdown.",
        surfaces: "Popover · Drawer · Sheet",
        Demo: ResponsiveDatePickerDemo,
      },
      {
        id: "demo-responsive-date-range-picker",
        title: "ResponsiveDateRangePicker",
        description:
          "Date-range picker adapting 2-to-1 months with SaaS presets, transient half-range protection, and mobile Staged Draft commits.",
        surfaces: "Popover · Drawer · Sheet",
        Demo: ResponsiveDateRangePickerDemo,
      },
      {
        id: "demo-responsive-select",
        title: "ResponsiveSelect",
        description:
          "Dual-engine select (ADR-0008) for long lists and rich rows with stateless ResponsiveSelectValue and native HTML form parity.",
        surfaces: "Select · Drawer · Sheet",
        Demo: ResponsiveSelectDemo,
      },
      {
        id: "demo-responsive-context-menu",
        title: "ResponsiveContextMenu",
        description:
          "2-stage Breakpoint and Input Capability context menu with zero long-press default, universal right-click, and explicit MobileTrigger.",
        surfaces: "ContextMenu · Action Sheet",
        Demo: ResponsiveContextMenuDemo,
      },
      {
        id: "demo-faceted-filter",
        title: "FacetedFilter",
        description:
          "Standalone non-responsive Popover and FacetedFilterInline with grouped collections, split-button clear, SelectAll, bounds, live dummyjson.com async search & pagination, and 1,000+ item virtualization.",
        surfaces: "Popover · Inline · Async · Virtual",
        fullWidth: true,
        Demo: FacetedFilterShowcase,
      },
      {
        id: "demo-responsive-faceted-filter",
        title: "ResponsiveFacetedFilter",
        description:
          "State-agnostic standalone faceted filter with searchable multi-select, searchless single-select, and O(1) trigger badges.",
        surfaces: "Popover · Drawer · Sheet",
        Demo: ResponsiveFacetedFilterDemo,
      },
      {
        id: "demo-responsive-filters",
        title: "ResponsiveFilters",
        description:
          "Multi-facet filter hub adapting across inline bar, nested Base UI Drawers, and single-portal Sheet drill-down with atomic Staged Draft.",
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
          "Strict Input Capability Hybrid Component switching infotips between Tooltip and dual-modality Popover while keeping HybridActionTooltip tap-safe.",
        surfaces: "Tooltip · Popover",
        Demo: HybridTooltipDemo,
      },
      {
        id: "demo-responsive-hover-card",
        title: "ResponsiveHoverCard",
        description:
          "2-axis Breakpoint × Input Capability card separating entity cards from native-touch link previews via ResponsivePopover delegation.",
        surfaces: "HoverCard · Popover · Drawer · Sheet",
        Demo: ResponsiveHoverCardDemo,
      },
      {
        id: "demo-responsive-menubar",
        title: "ResponsiveMenubar",
        description:
          "3-way application menubar adapting across Menubar Native Surface, Action Sheet Drawer, and Action Sheet Sheet with pure-CSS Input Capability rules.",
        surfaces: "Menubar · Action Sheet",
        Demo: ResponsiveMenubarDemo,
      },
      {
        id: "demo-responsive-breadcrumb",
        title: "ResponsiveBreadcrumb",
        description:
          "Composes host Breadcrumb with ResponsiveDropdownMenu and opt-in Breakpoint collapsing while preserving router Link render parity.",
        surfaces: "Breadcrumb · Dropdown · Action Sheet",
        Demo: ResponsiveBreadcrumbDemo,
      },
      {
        id: "demo-responsive-alert-dialog",
        title: "ResponsiveAlertDialog",
        description:
          "Strict-lock 3-way confirmation overlay blocking swipe/backdrop dismissal with role='alertdialog', WAI-ARIA Cancel initialFocus, and detached handles.",
        surfaces: "AlertDialog · Drawer · Sheet",
        fullWidth: true,
        Demo: ResponsiveAlertDialogDemo,
      },
      {
        id: "demo-responsive-navigation-menu",
        title: "ResponsiveNavigationMenu",
        description:
          "3-way navigation menu with decoupled Accordion and Drilldown roots, nested mega-menus, and zero NavigationMenu.Viewport mounts on Drawer/Sheet.",
        surfaces: "NavigationMenu · Accordion · Drilldown",
        fullWidth: true,
        Demo: ResponsiveNavigationMenuDemo,
      },
      {
        id: "demo-responsive-action-bar",
        title: "ResponsiveActionBar",
        description:
          "Bulk-selection bar encapsulating @base-ui/react/toolbar with hoisted zero-listener bar default, responsive Overflow, and opt-in non-modal Drawer/Sheet.",
        surfaces: "Bar · Drawer · Sheet · Overflow",
        fullWidth: true,
        Demo: ResponsiveActionBarDemo,
      },
      {
        id: "demo-responsive-inspector",
        title: "ResponsiveInspector",
        description:
          "Persistent companion workspace adapting across inline docked aside panel, non-modal snap-point Drawer, and zero-backdrop Sheet with detached handles.",
        surfaces: "Panel · Drawer · Sheet",
        fullWidth: true,
        Demo: ResponsiveInspectorDemo,
      },
      {
        id: "demo-navbar",
        title: "Navbar",
        description:
          "Unified 4-edge navigation bar across top, bottom, left, and right with 6 presets, single-tree Breakpoint transitions, minimizable & toggleable lifecycles, Navigation Rails, 2D Nav Indicator, and detached handles.",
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
          "Standalone zero-re-render scroll progress primitives sharing a single rAF store across 4-edge linear bars, circular SVG rings, stepped segmented tracks, and live percentage readouts.",
        surfaces: "Bar · Ring · Segments · Value",
        fullWidth: true,
        Demo: ScrollProgressDemo,
      },
    ],
  },
]

const THREE_WAY_DEMO_MAP = {
  base: "drawer",
  sm: "sheet",
  lg: "dialog",
} as const

function ShowcaseStatusBar() {
  const sheetResolved = useResponsiveSurface(undefined, "sheet")
  const threeWayResolved = useResponsiveSurface(THREE_WAY_DEMO_MAP, "dialog")
  const inputCapability = useInputCapability()

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3 text-sm">
      <span className="text-muted-foreground">Active resolution:</span>
      <Badge variant="secondary" data-testid="showcase-sheet-surface">
        Sheet default: {sheetResolved.surface}
        {"edge" in sheetResolved ? ` (${sheetResolved.edge})` : ""}
      </Badge>
      <Badge variant="secondary" data-testid="showcase-three-way-surface">
        3-way demo: {threeWayResolved.surface}
        {"edge" in threeWayResolved ? ` (${threeWayResolved.edge})` : ""}
      </Badge>
      <Badge variant="outline" data-testid="showcase-input-capability">
        Input Capability: {inputCapability}
      </Badge>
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
          <CardTitle>
            <h3 id={headingId}>{title}</h3>
          </CardTitle>
          <CardAction>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {action}
              <Badge variant="outline">{surfaces}</Badge>
            </div>
          </CardAction>
          <CardDescription>{description}</CardDescription>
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
