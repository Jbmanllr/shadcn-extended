import {
  Fragment,
  memo,
  startTransition,
  useState,
  type ComponentType,
} from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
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

import { ResponsiveDropdownMenuDemo } from "../../../registry/shadcn/examples/menus/responsive-dropdown-menu-demo"
import { ResponsiveContextMenuDemo } from "../../../registry/shadcn/examples/menus/responsive-context-menu-demo"
import { ResponsiveMenubarDemo } from "../../../registry/shadcn/examples/menus/responsive-menubar-demo"
import { NavbarDemo } from "../../../registry/shadcn/examples/navigation/navbar-demo"
import { ResponsiveActionBarDemo } from "../../../registry/shadcn/examples/navigation/responsive-action-bar-demo"
import { ResponsiveBreadcrumbDemo } from "../../../registry/shadcn/examples/navigation/responsive-breadcrumb-demo"
import { ResponsiveInspectorDemo } from "../../../registry/shadcn/examples/navigation/responsive-inspector-demo"
import { ResponsiveNavigationMenuDemo } from "../../../registry/shadcn/examples/navigation/responsive-navigation-menu-demo"
import { ScrollProgressDemo } from "../../../registry/shadcn/examples/navigation/scroll-progress-demo"
import { HybridTooltipDemo } from "../../../registry/shadcn/examples/overlays/hybrid-tooltip-demo"
import { ResponsiveAlertDialogDemo } from "../../../registry/shadcn/examples/overlays/responsive-alert-dialog-demo"
import { ResponsiveDialogDemo } from "../../../registry/shadcn/examples/overlays/responsive-dialog-demo"
import { ResponsiveHoverCardDemo } from "../../../registry/shadcn/examples/overlays/responsive-hover-card-demo"
import { ResponsivePopoverDemo } from "../../../registry/shadcn/examples/overlays/responsive-popover-demo"
import { ResponsiveSheetDemo } from "../../../registry/shadcn/examples/overlays/responsive-sheet-demo"
import { DateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-time-picker-demo"
import { ResponsiveDateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/responsive-date-time-picker-demo"
import { FacetedFilterDemo } from "../../../registry/shadcn/examples/pickers/faceted-filter-demo"
import { ResponsiveComboboxDemo } from "../../../registry/shadcn/examples/pickers/responsive-combobox-demo"
import { ResponsiveCommandDemo } from "../../../registry/shadcn/examples/pickers/responsive-command-demo"
import { ResponsiveCommandDialogDemo } from "../../../registry/shadcn/examples/pickers/responsive-command-dialog-demo"
import { ResponsiveDatePickerDemo } from "../../../registry/shadcn/examples/pickers/responsive-date-picker-demo"
import { ResponsiveDateRangePickerDemo } from "../../../registry/shadcn/examples/pickers/responsive-date-range-picker-demo"
import { ResponsiveFacetedFilterDemo } from "../../../registry/shadcn/examples/pickers/responsive-faceted-filter-demo"
import { ResponsiveFiltersDemo } from "../../../registry/shadcn/examples/pickers/responsive-filters-demo"
import { ResponsiveSelectDemo } from "../../../registry/shadcn/examples/pickers/responsive-select-demo"
import { ResponsiveTimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/responsive-time-picker-demo"
import { ResponsiveTimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/responsive-time-range-picker-demo"
import { TimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-picker-demo"
import { TimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-range-picker-demo"
import { runAxe } from "../../setup/axe"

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
  readonly Demo: ComponentType
}

interface DemoTierSection {
  readonly id: string
  readonly heading: string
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
          "Standalone Wall Time picker with scrollable Columns Popover, 2D Slots inline TimePickerPanel, List view, tolerant external Input, Presets, and Now.",
        surfaces: "Popover · Inline · Input",
        fullWidth: true,
        Demo: TimePickerDemo,
      },
      {
        id: "demo-responsive-time-picker",
        title: "ResponsiveTimePicker",
        description:
          "3-Surface Wall Time picker adapting across Popover, Drawer, and Sheet with touch-safe focus, swipe-protected staged Columns, Presets, and Now.",
        surfaces: "Popover · Drawer · Sheet",
        fullWidth: true,
        Demo: ResponsiveTimePickerDemo,
      },
      {
        id: "demo-time-range-picker",
        title: "TimeRangePicker",
        description:
          "Standalone Wall Time range picker with dual external Inputs, Sticky Duration, DurationPreset, tabbed List Popover, and inline 2-click Slots.",
        surfaces: "Popover · Inline · Tabs · Input",
        fullWidth: true,
        Demo: TimeRangePickerDemo,
      },
      {
        id: "demo-responsive-time-range-picker",
        title: "ResponsiveTimeRangePicker",
        description:
          "3-Surface Wall Time range picker adapting across Popover, Drawer, and Sheet with 44 px PickerTabs, List duration hints, and allowOvernight +1d.",
        surfaces: "Popover · Drawer · Sheet · Tabs",
        fullWidth: true,
        Demo: ResponsiveTimeRangePickerDemo,
      },
      {
        id: "demo-date-time-picker",
        title: "DateTimePicker",
        description:
          "Standalone date-and-time picker pairing Calendar with all four Time views across Popover and inline DateTimePickerPanel with DST Disambiguation.",
        surfaces: "Popover · Inline · Form",
        fullWidth: true,
        Demo: DateTimePickerDemo,
      },
      {
        id: "demo-responsive-date-time-picker",
        title: "ResponsiveDateTimePicker",
        description:
          "3-Surface Date & Time picker with pure-CSS 0 px ResponsiveDateTimePickerTabs, America/New_York DST disambiguation, and min/max bounds.",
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
          "Standalone Popover and inline faceted filters with grouped options, selection bounds, and single- or multi-select controls.",
        surfaces: "Popover · Inline",
        fullWidth: true,
        Demo: FacetedFilterDemo,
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

const ALL_DEMO_REGIONS = SHOWCASE_TIERS.flatMap((tier) =>
  tier.demos.map((demo) => demo.title),
)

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

function ShowcaseStatusBar() {
  const breakpoint = useCompiledBreakpointValue(BREAKPOINT_TABLE)
  const sheetResolved = useResponsiveSurface(undefined, "sheet")
  const inputCapability = useInputCapability()

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3 text-sm">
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
    </div>
  )
}

const DemoCard = memo(function DemoCard({
  id,
  title,
  description,
  surfaces,
  fullWidth = false,
  Demo,
}: DemoCatalogEntry) {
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
              <Badge variant="outline">{surfaces}</Badge>
            </div>
            <CardDescription>{description}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div
            className={cn("w-full", !fullWidth && "flex items-center gap-2")}
          >
            <Demo />
          </div>
        </CardContent>
      </Card>
    </section>
  )
})

const ShowcaseCatalog = memo(function ShowcaseCatalog() {
  return (
    <>
      {SHOWCASE_TIERS.map((tier, index) => (
        <Fragment key={tier.id}>
          {index > 0 ? <Separator /> : null}
          <section aria-labelledby={tier.id} className="flex flex-col gap-4">
            <h2
              id={tier.id}
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              {tier.heading}
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {tier.demos.map((entry) => (
                <DemoCard
                  key={entry.id}
                  id={entry.id}
                  title={entry.title}
                  description={entry.description}
                  surfaces={entry.surfaces}
                  fullWidth={entry.fullWidth}
                  Demo={entry.Demo}
                />
              ))}
            </div>
          </section>
        </Fragment>
      ))}
    </>
  )
})

function ShowcaseSmokeApp() {
  const [presetId, setPresetId] = useState<PresetId>("default")
  const activePreset = PRESET_BY_ID.get(presetId) ?? SHOWCASE_PRESETS[0]

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <ScrollProgressBar
        edge="top"
        position="sticky"
        role="presentation"
        aria-hidden="true"
      />
      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            shadcn-extended
          </h1>
          <p className="text-sm text-muted-foreground">
            Stock base-nova root smoke fixture across all 30 registry demos.
          </p>
        </header>

        <main className="flex flex-col gap-6">
          <section
            aria-labelledby="provider-presets-heading"
            className="flex flex-wrap items-center justify-between gap-3"
          >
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
                  startTransition(() => {
                    setPresetId(next)
                  })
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
          </section>

          <Separator />

          <ResponsiveProvider {...activePreset.providerProps}>
            <div className="flex flex-col gap-6">
              <ShowcaseStatusBar />
              <ShowcaseCatalog />
            </div>
          </ResponsiveProvider>
        </main>
      </div>
    </div>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  document.documentElement.dir = ""
})

describe("Root 30-demo showcase smoke fixture", () => {
  it("mounts all 30 demos on desktop with zero console/fetch errors, passes axe, and opens key overlays", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    await page.viewport(1280, 900)
    const view = await render(<ShowcaseSmokeApp />)

    await expect
      .element(page.getByRole("heading", { name: "shadcn-extended" }))
      .toBeVisible()

    for (const regionName of ALL_DEMO_REGIONS) {
      await expect
        .element(page.getByRole("region", { name: regionName, exact: true }))
        .toBeVisible()
    }
    expect(
      document.querySelectorAll('section[aria-labelledby^="demo-"]'),
    ).toHaveLength(30)

    const baseAxe = await runAxe(document.body)
    expect(baseAxe.violations).toEqual([])

    const dialogSection = page.getByRole("region", { name: "ResponsiveDialog" })
    await dialogSection.getByRole("button", { name: "Edit Profile" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Edit Profile" }))
      .toHaveAttribute("data-surface", "dialog")
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Edit Profile" }))
      .not.toBeInTheDocument()

    const commandSection = page.getByRole("region", {
      name: "ResponsiveCommandDialog",
      exact: true,
    })
    await commandSection
      .getByRole("button", { name: /Open Command Palette/i })
      .click()
    await expect
      .element(page.getByRole("dialog", { name: "Command Palette" }))
      .toHaveAttribute("data-surface", "dialog")
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Command Palette" }))
      .not.toBeInTheDocument()

    const facetedFilterSection = page.getByRole("region", {
      name: "FacetedFilter",
    })
    await facetedFilterSection.getByRole("button", { name: /^Status/i }).click()
    await expect
      .element(page.getByRole("heading", { name: "Filter by status" }))
      .toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("heading", { name: "Filter by status" }))
      .not.toBeInTheDocument()

    const filtersSection = page.getByRole("region", {
      name: "ResponsiveFilters",
    })
    await expect
      .element(filtersSection.getByRole("button", { name: /Status/i }))
      .toBeVisible()

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("adapts demos across Breakpoints and ResponsiveProvider presets on phone width", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    await page.viewport(1280, 900)
    const view = await render(<ShowcaseSmokeApp />)

    await page
      .getByRole("combobox", { name: "ResponsiveProvider preset" })
      .click()
    await page.getByRole("option", { name: "Top Drawer / Left Sheet" }).click()

    const sheetSection = page.getByRole("region", { name: "ResponsiveSheet" })
    await sheetSection.getByRole("button", { name: "Edit Profile" }).click()
    const leftSheet = page.getByRole("dialog", { name: "Edit Profile" })
    await expect.element(leftSheet).toHaveAttribute("data-surface", "sheet")
    await expect.element(leftSheet).toHaveAttribute("data-edge", "left")
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(leftSheet).not.toBeInTheDocument()

    await page.viewport(390, 844)
    await sheetSection.getByRole("button", { name: "Edit Profile" }).click()
    const topDrawer = page.getByRole("dialog", { name: "Edit Profile" })
    await expect.element(topDrawer).toHaveAttribute("data-surface", "drawer")
    await expect.element(topDrawer).toHaveAttribute("data-edge", "top")

    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])

    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(topDrawer).not.toBeInTheDocument()

    const filtersSection = page.getByRole("region", {
      name: "ResponsiveFilters",
    })
    await filtersSection.getByRole("button", { name: /^Filters\b/i }).click()
    const filtersDrawer = page.getByRole("dialog", { name: "Filters" })
    await expect
      .element(filtersDrawer)
      .toHaveAttribute("data-surface", "drawer")
    await filtersDrawer.getByRole("button", { name: "Cancel" }).click()
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()

    await page
      .getByRole("combobox", { name: "ResponsiveProvider preset" })
      .click()
    await page.getByRole("option", { name: "Coarse Pointer" }).click()
    await expect
      .element(page.getByTestId("showcase-input-capability"))
      .toHaveTextContent("Input Capability: coarse")

    const hybridTooltipSection = page.getByRole("region", {
      name: "HybridTooltip",
    })
    await hybridTooltipSection
      .getByRole("button", { name: "Billing cycle details" })
      .click()
    await expect
      .poll(() =>
        document
          .querySelector(
            '[data-slot="popover-content"][data-surface="popover"]',
          )
          ?.getAttribute("data-surface"),
      )
      .toBe("popover")
    await userEvent.keyboard("{Escape}")

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("renders all 30 DemoCards at 390x844 without clipped badges, narrow descriptions, or overflowing controls", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(390, 844)
    const view = await render(<ShowcaseSmokeApp />)

    await expect
      .element(page.getByTestId("showcase-breakpoint"))
      .toHaveTextContent("Breakpoint: base")
    await expect
      .element(page.getByTestId("showcase-input-capability"))
      .toBeVisible()

    const demoSections = Array.from(
      document.querySelectorAll<HTMLElement>(
        'section[aria-labelledby^="demo-"]',
      ),
    )
    expect(demoSections).toHaveLength(ALL_DEMO_REGIONS.length)

    const clippedBadges: string[] = []
    const narrowDescriptions: string[] = []
    const overflowingControls: string[] = []

    for (const section of demoSections) {
      const heading = section.querySelector("h3")?.textContent ?? "unknown"
      const card = section.querySelector<HTMLElement>('[data-slot="card"]')
      expect(card).not.toBeNull()
      const cardRect = card!.getBoundingClientRect()

      const header = section.querySelector<HTMLElement>(
        '[data-slot="card-header"]',
      )
      const headerBadges = Array.from(
        header?.querySelectorAll<HTMLElement>('[data-slot="badge"]') ?? [],
      )
      for (const badge of headerBadges) {
        const rect = badge.getBoundingClientRect()
        if (rect.right > cardRect.right + 1) {
          clippedBadges.push(
            `${heading}: badge right ${Math.round(rect.right)} > card right ${Math.round(cardRect.right)}`,
          )
        }
      }

      const description = header?.querySelector<HTMLElement>(
        '[data-slot="card-description"]',
      )
      expect(description).not.toBeNull()
      const descWidth = description!.getBoundingClientRect().width
      if (descWidth < 240) {
        narrowDescriptions.push(`${heading}: width ${Math.round(descWidth)}px`)
      }

      const toggleGroups = Array.from(
        section.querySelectorAll<HTMLElement>('[data-slot="toggle-group"]'),
      )
      for (const group of toggleGroups) {
        const rect = group.getBoundingClientRect()
        if (
          group.scrollWidth > group.clientWidth + 1 ||
          rect.right > cardRect.right + 1
        ) {
          overflowingControls.push(
            `${heading} (${group.getAttribute("aria-label") ?? "group"}): scrollWidth=${group.scrollWidth} clientWidth=${group.clientWidth} right=${Math.round(rect.right)} cardRight=${Math.round(cardRect.right)}`,
          )
        }
      }
    }

    expect(clippedBadges).toEqual([])
    expect(narrowDescriptions).toEqual([])
    expect(overflowingControls).toEqual([])

    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("maintains zero horizontal overflow in LTR and RTL across 1280px, 768px, and 390px viewports", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(1280, 900)
    const view = await render(<ShowcaseSmokeApp />)

    await expect
      .element(page.getByRole("heading", { name: "shadcn-extended" }))
      .toBeVisible()

    const viewports = [
      { label: "desktop", width: 1280, height: 900 },
      { label: "tablet", width: 768, height: 1024 },
      { label: "mobile", width: 390, height: 844 },
    ] as const

    for (const dir of ["ltr", "rtl"] as const) {
      document.documentElement.dir = dir
      for (const vp of viewports) {
        await page.viewport(vp.width, vp.height)
        await new Promise((resolve) => requestAnimationFrame(resolve))
        await new Promise((resolve) => requestAnimationFrame(resolve))

        const { scrollWidth, clientWidth } = document.documentElement
        const offenders: string[] = []
        if (scrollWidth > clientWidth) {
          for (const el of document.querySelectorAll<HTMLElement>("*")) {
            const rect = el.getBoundingClientRect()
            if (rect.width === 0 || rect.height === 0) {
              continue
            }
            if (rect.left < -0.5 || rect.right > clientWidth + 0.5) {
              offenders.push(
                `${el.tagName.toLowerCase()}[data-slot=${el.dataset.slot ?? ""}]#${el.id || "-"} left=${rect.left.toFixed(1)} right=${rect.right.toFixed(1)} clientWidth=${clientWidth}`,
              )
              if (offenders.length >= 10) {
                break
              }
            }
          }
        }
        expect(
          scrollWidth,
          `${dir} ${vp.label} (${vp.width}px) overflow: scrollWidth=${scrollWidth} > clientWidth=${clientWidth}; offenders=${offenders.join("; ")}`,
        ).toBeLessThanOrEqual(clientWidth)
      }
    }

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("keeps static DemoCard shells memoized across ResponsiveProvider preset switches", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(1280, 900)
    const view = await render(<ShowcaseSmokeApp />)

    await expect
      .element(page.getByTestId("showcase-sheet-surface"))
      .toHaveTextContent("Inherited default: sheet (right)")

    const commandCard = document.querySelector(
      'section[aria-labelledby="demo-responsive-command-heading"]',
    )
    expect(commandCard).not.toBeNull()
    let commandCardMutations = 0
    const cardObserver = new MutationObserver((records) => {
      commandCardMutations += records.length
    })
    cardObserver.observe(commandCard!, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    })

    try {
      await page
        .getByRole("combobox", { name: "ResponsiveProvider preset" })
        .click()
      await page
        .getByRole("option", { name: "Top Drawer / Left Sheet" })
        .click()
      await expect
        .element(page.getByTestId("showcase-sheet-surface"))
        .toHaveTextContent("Inherited default: sheet (left)")

      expect(
        document.querySelector(
          'section[aria-labelledby="demo-responsive-command-heading"]',
        ),
      ).toBe(commandCard)
      expect(commandCardMutations).toBe(0)

      await page
        .getByRole("combobox", { name: "ResponsiveProvider preset" })
        .click()
      await page.getByRole("option", { name: "Always Drawer" }).click()
      await expect
        .element(page.getByTestId("showcase-sheet-surface"))
        .toHaveTextContent("Inherited default: drawer (bottom)")
      expect(commandCardMutations).toBe(0)

      await page
        .getByRole("combobox", { name: "ResponsiveProvider preset" })
        .click()
      await page.getByRole("option", { name: "Coarse Pointer" }).click()
      await expect
        .element(page.getByTestId("showcase-input-capability"))
        .toHaveTextContent("Input Capability: coarse")
      expect(commandCardMutations).toBe(0)
    } finally {
      cardObserver.disconnect()
    }

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })
})
