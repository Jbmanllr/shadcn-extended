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
} from "@/components/ui/shadcn-extended/responsive-provider"
import { ScrollProgressBar } from "@/components/ui/shadcn-extended/scroll-progress"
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

import { ExtendedCheckboxDemo } from "../../../registry/shadcn/examples/controls/extended-checkbox-demo"
import { AdaptiveDemo } from "../../../registry/shadcn/examples/layout/adaptive-demo"
import { ByInputDemo } from "../../../registry/shadcn/examples/layout/by-input-demo"
import { ContainerDemo } from "../../../registry/shadcn/examples/layout/container-demo"
import { CornerMarksDemo } from "../../../registry/shadcn/examples/layout/corner-marks-demo"
import { GridDemo } from "../../../registry/shadcn/examples/layout/grid-demo"
import { GridIntersectionsDemo } from "../../../registry/shadcn/examples/layout/grid-intersections-demo"
import { SectionDemo } from "../../../registry/shadcn/examples/layout/section-demo"
import { MenuListDemo } from "../../../registry/shadcn/examples/menus/menu-list-demo"
import { ActionBarDemo } from "../../../registry/shadcn/examples/navigation/action-bar-demo"
import { BreadcrumbOverflowListDemo } from "../../../registry/shadcn/examples/navigation/breadcrumb-overflow-list-demo"
import { NavEntriesDemo } from "../../../registry/shadcn/examples/navigation/nav-entries-demo"
import { NavigationMenuOverflowListDemo } from "../../../registry/shadcn/examples/navigation/navigation-menu-overflow-list-demo"
import { NavListDemo } from "../../../registry/shadcn/examples/navigation/nav-list-demo"
import { NavbarDemo } from "../../../registry/shadcn/examples/navigation/navbar-demo"
import { ScrollProgressDemo } from "../../../registry/shadcn/examples/navigation/scroll-progress-demo"
import { AlertDrawerDemo } from "../../../registry/shadcn/examples/overlays/alert-drawer-demo"
import { DrawerKeyboardShellDemo } from "../../../registry/shadcn/examples/overlays/drawer-keyboard-shell-demo"
import { DrilldownDemo } from "../../../registry/shadcn/examples/overlays/drilldown-demo"
import { CommandPanelDemo } from "../../../registry/shadcn/examples/pickers/command-panel-demo"
import { DateFieldDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-field-demo"
import { TimeFieldDemo } from "../../../registry/shadcn/examples/pickers/time/time-field-demo"
import { DatePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-picker-demo"
import { DateRangePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-range-picker-demo"
import { DateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-time-picker-demo"
import { FacetedFilterDemo } from "../../../registry/shadcn/examples/pickers/faceted-filter-demo"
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
    heading: "Tier 1 — Core Layout & Overlays",
    demos: [
      {
        id: "demo-adaptive",
        title: "Adaptive",
        description:
          "Stateless Breakpoint layout switcher following mobile-first Resolution Cascade with explicit null hiding and useBreakpointValue.",
        surfaces: "Breakpoint · Layout",
        fullWidth: true,
        Demo: AdaptiveDemo,
      },
      {
        id: "demo-by-input",
        title: "ByInput",
        description:
          "Orthogonal Input Capability branch switcher rendering fine-pointer or coarse-touch controls with zero Breakpoint engine dependencies.",
        surfaces: "Fine · Coarse",
        fullWidth: true,
        Demo: ByInputDemo,
      },
      {
        id: "demo-container",
        title: "Container",
        description:
          "Centered layout container capped at the host max-width token with a typed native element selector, optional CSS Frame Rails, and shared corner marks.",
        surfaces: "Layout · Rails",
        fullWidth: true,
        Demo: ContainerDemo,
      },
      {
        id: "demo-corner-marks",
        title: "CornerMarks",
        description:
          "Decorative corner marks for any positioned button, link, or panel with five finishes, logical RTL corner suppression, and zero client JavaScript.",
        surfaces: "CSS · Layout",
        fullWidth: true,
        Demo: CornerMarksDemo,
      },
      {
        id: "demo-grid",
        title: "Grid",
        description:
          "Native CSS Grid layout with polymorphic GridCell hosts, independent CSS perimeter frame, continuous interior guides, cell patterns, and shared corner marks.",
        surfaces: "Layout · Guides",
        fullWidth: true,
        Demo: GridDemo,
      },
      {
        id: "demo-grid-intersections",
        title: "GridIntersections",
        description:
          "Experimental client-only automatic intersection detector for Grid marking visible crossings, T-junctions, and corners while preserving authored marks.",
        surfaces: "Experimental · Layout",
        fullWidth: true,
        Demo: GridIntersectionsDemo,
      },
      {
        id: "demo-section",
        title: "Section",
        description:
          "Full-width page band grouping related content with a typed native element selector and optional CSS horizontal rules.",
        surfaces: "Layout · Rules",
        fullWidth: true,
        Demo: SectionDemo,
      },
      {
        id: "demo-extended-checkbox",
        title: "Checkbox",
        description:
          "Toggle all reports or choose a subset to see the partial selection indicator.",
        surfaces: "Checkbox",
        Demo: ExtendedCheckboxDemo,
      },
      {
        id: "demo-drawer-keyboard-shell",
        title: "DrawerKeyboardShell",
        description:
          "Additive stock Drawer shell wrapping DrawerContent inside VirtualKeyboardProvider with CSS-gated keyboard/safe-area inset clearance and Chromium #12665 parity.",
        surfaces: "Drawer · Keyboard",
        Demo: DrawerKeyboardShellDemo,
      },
      {
        id: "demo-alert-drawer",
        title: "AlertDrawer",
        description:
          "Non-dismissible stock Drawer confirmation surface blocking swipe, outside-press, and focus-out across all 4 edges with role=alertdialog and Cancel-first focus.",
        surfaces: "Drawer · AlertDialog",
        Demo: AlertDrawerDemo,
      },
      {
        id: "demo-drilldown",
        title: "Drilldown",
        description:
          "Overlay-agnostic multi-level navigation stack composing inside Dialog, Sheet, Drawer, Adaptive, or inline cards with level-by-level Escape popping and focus restoration.",
        surfaces: "Dialog · Sheet · Drawer",
        Demo: DrilldownDemo,
      },
      {
        id: "demo-menu-list",
        title: "MenuList",
        description:
          "Overlay-agnostic touch-friendly menu list with polymorphic Menu* items adapting seamlessly between stock DropdownMenu/ContextMenu/Menubar and Drawer, Sheet, or Dialog.",
        surfaces: "DropdownMenu · Drawer · Dialog",
        Demo: MenuListDemo,
      },
      {
        id: "demo-breadcrumb-overflow-list",
        title: "Breadcrumb Overflow List",
        description:
          "Keep Settings visible and open the menu to reach hidden ancestors.",
        surfaces: "Breadcrumb · DropdownMenu",
        Demo: BreadcrumbOverflowListDemo,
      },
      {
        id: "demo-nav-entries",
        title: "Nav Entries",
        description:
          "Direct links and nested sections in the stock navigation menu.",
        surfaces: "NavigationMenu",
        Demo: NavEntriesDemo,
      },
      {
        id: "demo-navigation-menu-overflow-list",
        title: "Navigation Menu Overflow List",
        description: "Move trailing links into a dropdown as the bar narrows.",
        surfaces: "NavigationMenu, DropdownMenu",
        Demo: NavigationMenuOverflowListDemo,
      },
      {
        id: "demo-nav-list",
        title: "NavList",
        description:
          "Overlay-agnostic adaptive navigation list with polymorphic NavSection and NavLink items adapting across NavigationMenu, Accordion, Drilldown, and Nested Drawer.",
        surfaces: "NavigationMenu · Accordion · Drilldown",
        fullWidth: true,
        Demo: NavListDemo,
      },
    ],
  },
  {
    id: "tier2-heading",
    heading: "Tier 2 — Pickers & Filters",
    demos: [
      {
        id: "demo-command-panel",
        title: "CommandPanel",
        description:
          "Standalone embedded command list built on Base UI Autocomplete with accent-insensitive filtering, virtualized items support, and zero overlay dependencies.",
        surfaces: "Embedded",
        Demo: CommandPanelDemo,
      },
      {
        id: "demo-date-field",
        title: "DateField",
        description: "Edit a date one segment at a time.",
        surfaces: "Inline · Form",
        fullWidth: true,
        Demo: DateFieldDemo,
      },
      {
        id: "demo-time-field",
        title: "TimeField",
        description:
          "Enter a time using the locale and hour cycle of the form.",
        surfaces: "Inline · Form",
        fullWidth: true,
        Demo: TimeFieldDemo,
      },
      {
        id: "demo-date-picker",
        title: "DatePicker",
        description: "Type a date or choose a day on the calendar.",
        surfaces: "Inline · Form",
        fullWidth: true,
        Demo: DatePickerDemo,
      },
      {
        id: "demo-date-range-picker",
        title: "DateRangePicker",
        description: "Select a range of dates or edit either endpoint.",
        surfaces: "Inline · Form",
        fullWidth: true,
        Demo: DateRangePickerDemo,
      },
      {
        id: "demo-time-picker",
        title: "TimePicker",
        description:
          "Choose an appointment from a list or edit the hour and minute segments.",
        surfaces: "Popover · Inline · Input",
        fullWidth: true,
        Demo: TimePickerDemo,
      },
      {
        id: "demo-time-range-picker",
        title: "TimeRangePicker",
        description: "Set working hours or schedule a shift across midnight.",
        surfaces: "Inline · Form",
        fullWidth: true,
        Demo: TimeRangePickerDemo,
      },
      {
        id: "demo-date-time-picker",
        title: "DateTimePicker",
        description:
          "Select a date and time in an IANA zone and resolve a repeated hour.",
        surfaces: "Popover · Inline · Form",
        fullWidth: true,
        Demo: DateTimePickerDemo,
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
    ],
  },
  {
    id: "tier3-heading",
    heading: "Tier 3 — Navigation & Contextual Bars",
    demos: [
      {
        id: "demo-action-bar",
        title: "ActionBar",
        description:
          "Overlay-free floating selection toolbar with roving keyboard navigation, LIFO Escape dismissal, and composable Adaptive overflow menus.",
        surfaces: "Toolbar · Composable",
        fullWidth: true,
        Demo: ActionBarDemo,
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
      <Badge variant="secondary" data-testid="showcase-default-surface">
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
            Stock base-nova root smoke fixture across all 23 registry demos.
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

describe("Root 28-demo showcase smoke fixture", () => {
  it("mounts all 28 demos on desktop with zero console/fetch errors, passes axe, and opens key overlays", async () => {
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
    ).toHaveLength(28)

    const baseAxe = await runAxe(document.body)
    expect(baseAxe.violations).toEqual([])

    const alertDrawerSection = page.getByRole("region", {
      name: "AlertDrawer",
      exact: true,
    })
    await alertDrawerSection
      .getByRole("button", { name: "Revoke signing key" })
      .click()
    await expect
      .element(page.getByRole("alertdialog", { name: "Revoke signing key?" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect
      .element(page.getByRole("alertdialog", { name: "Revoke signing key?" }))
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

    const actionBarSection = page.getByRole("region", {
      name: "ActionBar",
      exact: true,
    })
    await expect
      .element(actionBarSection.getByText("Q4 Launch Plan"))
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
    await expect
      .element(page.getByTestId("showcase-default-surface"))
      .toHaveTextContent("Inherited default: sheet (left)")

    await page.viewport(390, 844)
    await expect
      .element(page.getByTestId("showcase-breakpoint"))
      .toHaveTextContent("Breakpoint: base")
    await expect
      .element(page.getByTestId("showcase-default-surface"))
      .toHaveTextContent("Inherited default: drawer (top)")

    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])

    await page
      .getByRole("combobox", { name: "ResponsiveProvider preset" })
      .click()
    await page.getByRole("option", { name: "Coarse Pointer" }).click()
    await expect
      .element(page.getByTestId("showcase-input-capability"))
      .toHaveTextContent("Input Capability: coarse")

    const byInputSection = page.getByRole("region", {
      name: "ByInput",
      exact: true,
    })
    await expect
      .element(
        byInputSection.getByRole("button", { name: "Tap to save draft" }),
      )
      .toBeVisible()

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("renders all 23 DemoCards at 390x844 without clipped badges, narrow descriptions, or overflowing controls", async () => {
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
      .element(page.getByTestId("showcase-default-surface"))
      .toHaveTextContent("Inherited default: sheet (right)")

    const commandCard = document.querySelector(
      'section[aria-labelledby="demo-command-panel-heading"]',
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
        .element(page.getByTestId("showcase-default-surface"))
        .toHaveTextContent("Inherited default: sheet (left)")

      expect(
        document.querySelector(
          'section[aria-labelledby="demo-command-panel-heading"]',
        ),
      ).toBe(commandCard)
      expect(commandCardMutations).toBe(0)

      await page
        .getByRole("combobox", { name: "ResponsiveProvider preset" })
        .click()
      await page.getByRole("option", { name: "Always Drawer" }).click()
      await expect
        .element(page.getByTestId("showcase-default-surface"))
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
