import { useState, type ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import {
  ResponsiveProvider,
  type ResponsiveProviderProps,
} from "@/components/ui/responsive-provider"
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

import { ResponsiveComboboxDemo } from "../registry/base/examples/responsive-combobox-demo"
import { ResponsiveCommandDemo } from "../registry/base/examples/responsive-command-demo"
import { ResponsiveContextMenuDemo } from "../registry/base/examples/responsive-context-menu-demo"
import { ResponsiveDatePickerDemo } from "../registry/base/examples/responsive-date-picker-demo"
import { ResponsiveDateRangePickerDemo } from "../registry/base/examples/responsive-date-range-picker-demo"
import { ResponsiveDialogDemo } from "../registry/base/examples/responsive-dialog-demo"
import { ResponsiveDropdownMenuDemo } from "../registry/base/examples/responsive-dropdown-menu-demo"
import { ResponsiveFacetedFilterDemo } from "../registry/base/examples/responsive-faceted-filter-demo"
import { ResponsiveFiltersDemo } from "../registry/base/examples/responsive-filters-demo"
import { ResponsivePopoverDemo } from "../registry/base/examples/responsive-popover-demo"
import { ResponsiveSelectDemo } from "../registry/base/examples/responsive-select-demo"
import { ResponsiveSheetDemo } from "../registry/base/examples/responsive-sheet-demo"

type PresetId = "default" | "top-left" | "drawer-only" | "coarse"

interface ShowcasePreset {
  readonly id: PresetId
  readonly label: string
  readonly description: string
  readonly providerProps: Omit<ResponsiveProviderProps, "children">
}

const SHOWCASE_PRESETS: readonly ShowcasePreset[] = [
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
]

const PRESET_LABELS: Record<PresetId, string> = {
  default: "Default (md, bottom / right)",
  "top-left": "Top Drawer / Left Sheet",
  "drawer-only": "Always Drawer",
  coarse: "Coarse Pointer",
}

function isPresetId(value: string | null): value is PresetId {
  return (
    value === "default" ||
    value === "top-left" ||
    value === "drawer-only" ||
    value === "coarse"
  )
}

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
  readonly children: ReactNode
}

function DemoCard({
  id,
  title,
  description,
  surfaces,
  children,
}: DemoCardProps) {
  const headingId = `${id}-heading`

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5"
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id={headingId}
            className="text-base font-semibold text-foreground"
          >
            {title}
          </h3>
          <Badge variant="outline">{surfaces}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex w-full items-center gap-2">{children}</div>
    </section>
  )
}

export function App() {
  const [presetId, setPresetId] = useState<PresetId>("default")
  const activePreset =
    SHOWCASE_PRESETS.find((preset) => preset.id === presetId) ??
    SHOWCASE_PRESETS[0]

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 p-6">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            shadcn-extended
          </h1>
          <Badge variant="secondary">Tiers 1–2 · Base UI</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Interactive development harness for responsive overlays, pickers, and
          menus across Breakpoints and ResponsiveProvider presets.
        </p>
      </header>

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

          <section
            aria-labelledby="tier1-heading"
            className="flex flex-col gap-4"
          >
            <h2
              id="tier1-heading"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Tier 1 — Core Overlays
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <DemoCard
                id="demo-responsive-dialog"
                title="ResponsiveDialog"
                description="Adapts from a bottom Drawer at base to a right Sheet at sm and a centered Dialog Native Surface at lg."
                surfaces="Dialog · Drawer · Sheet"
              >
                <ResponsiveDialogDemo />
              </DemoCard>

              <DemoCard
                id="demo-responsive-popover"
                title="ResponsivePopover"
                description="Adapts across Drawer (base), Sheet (sm), and Popover Native Surface (lg) with per-Surface modal defaults."
                surfaces="Popover · Drawer · Sheet"
              >
                <ResponsivePopoverDemo />
              </DemoCard>

              <DemoCard
                id="demo-responsive-dropdown-menu"
                title="ResponsiveDropdownMenu"
                description="Adapts across Action Sheet Drawer, Action Sheet Sheet with single-portal drill-down, and DropdownMenu Native Surface."
                surfaces="DropdownMenu · Action Sheet"
              >
                <ResponsiveDropdownMenuDemo />
              </DemoCard>

              <DemoCard
                id="demo-responsive-sheet"
                title="ResponsiveSheet"
                description="2-way overlay inheriting ResponsiveProvider defaults (bottom Drawer below md, right Sheet at md+)."
                surfaces="Sheet · Drawer"
              >
                <ResponsiveSheetDemo />
              </DemoCard>
            </div>
          </section>

          <Separator />

          <section
            aria-labelledby="tier2-heading"
            className="flex flex-col gap-4"
          >
            <h2
              id="tier2-heading"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Tier 2 — SaaS Pickers &amp; Menus
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <DemoCard
                id="demo-responsive-combobox"
                title="ResponsiveCombobox"
                description="Single and multi-select combobox on @base-ui/react/combobox with Pattern A/B triggers, Staged Draft commits, and async ergonomics."
                surfaces="Combobox · Drawer · Sheet"
              >
                <ResponsiveComboboxDemo />
              </DemoCard>

              <DemoCard
                id="demo-responsive-command"
                title="ResponsiveCommand"
                description="Embedded command core and 3-way ⌘K command dialog on @base-ui/react/autocomplete (ADR-0007) with in-place nested sub-pages."
                surfaces="Dialog · Drawer · Sheet"
              >
                <ResponsiveCommandDemo />
              </DemoCard>

              <DemoCard
                id="demo-responsive-date-picker"
                title="ResponsiveDatePicker"
                description="Single-date picker over unmodified host Calendar (react-day-picker v10) with composable presets and captionLayout dropdown."
                surfaces="Popover · Drawer · Sheet"
              >
                <ResponsiveDatePickerDemo />
              </DemoCard>

              <DemoCard
                id="demo-responsive-date-range-picker"
                title="ResponsiveDateRangePicker"
                description="Date-range picker adapting 2-to-1 months with SaaS presets, transient half-range protection, and mobile Staged Draft commits."
                surfaces="Popover · Drawer · Sheet"
              >
                <ResponsiveDateRangePickerDemo />
              </DemoCard>

              <DemoCard
                id="demo-responsive-select"
                title="ResponsiveSelect"
                description="Dual-engine select (ADR-0008) for long lists and rich rows with stateless ResponsiveSelectValue and native HTML form parity."
                surfaces="Select · Drawer · Sheet"
              >
                <ResponsiveSelectDemo />
              </DemoCard>

              <DemoCard
                id="demo-responsive-context-menu"
                title="ResponsiveContextMenu"
                description="2-stage Breakpoint and Input Capability context menu with zero long-press default, universal right-click, and explicit MobileTrigger."
                surfaces="ContextMenu · Action Sheet"
              >
                <ResponsiveContextMenuDemo />
              </DemoCard>

              <DemoCard
                id="demo-responsive-faceted-filter"
                title="ResponsiveFacetedFilter"
                description="State-agnostic standalone faceted filter with searchable multi-select, searchless single-select, and O(1) trigger badges."
                surfaces="Popover · Drawer · Sheet"
              >
                <ResponsiveFacetedFilterDemo />
              </DemoCard>

              <DemoCard
                id="demo-responsive-filters"
                title="ResponsiveFilters"
                description="Multi-facet filter hub adapting across inline bar, nested Base UI Drawers, and single-portal Sheet drill-down with atomic Staged Draft."
                surfaces="Bar · Drawer · Sheet"
              >
                <ResponsiveFiltersDemo />
              </DemoCard>
            </div>
          </section>
        </div>
      </ResponsiveProvider>
    </main>
  )
}
