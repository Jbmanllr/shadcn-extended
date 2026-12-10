import { responsiveBreakpoints, type Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"

export const BUILDER_BREAKPOINTS = [
  "base",
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
] as const satisfies readonly Breakpoint[]

export const BREAKPOINT_MIN_WIDTH_PX: Readonly<Record<Breakpoint, number>> =
  Object.freeze({
    base: 0,
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1280,
    "2xl": 1536,
  })

export const BREAKPOINT_PREVIEW_WIDTH_PX: Readonly<Record<Breakpoint, number>> =
  Object.freeze({
    base: 390,
    sm: 660,
    md: 820,
    lg: 1060,
    xl: 1320,
    "2xl": 1560,
  })

export type BuilderComponentCategory =
  | "overlay"
  | "menus"
  | "navigation"
  | "pickers"
  | "selection"
  | "layout"
  | "special"

export type BuilderComponentId =
  | "drawer"
  | "drawer-keyboard-shell"
  | "sheet"
  | "dialog"
  | "popover"
  | "hover-card"
  | "alert-dialog"
  | "alert-drawer"
  | "dropdown-menu"
  | "context-menu"
  | "menubar"
  | "navigation-menu"
  | "breadcrumb"
  | "action-bar"
  | "navbar"
  | "scroll-progress"
  | "combobox"
  | "select"
  | "calendar"
  | "time-picker"
  | "time-range-picker"
  | "date-time-picker"
  | "faceted-filter"
  | "accordion"
  | "tabs"
  | "card-list"
  | "data-table"
  | "split-workbench"
  | "inline-panel"
  | "command-panel"
  | "by-input"
  | "none"

export type BuilderOverlayContentId =
  | "form"
  | "drilldown"
  | "menu-list"
  | "nav-list"
  | "command-panel"
  | "calendar"
  | "calendar-range"
  | "time-picker"
  | "time-range-picker"
  | "date-time-picker"
  | "faceted-filter"
  | "combobox-inline"
  | "bulk-actions"
  | "breadcrumb-trail"

export type BuilderPopoverAlign = "start" | "center" | "end"
export type BuilderTabsOrientation = "horizontal" | "vertical"
export type BuilderActionBarPosition = "bottom" | "top"
export type BuilderActionBarAnchor = "center" | "start" | "end"
export type BuilderMenuSubMode = "drilldown" | "nested-drawer"
export type BuilderNavMode = "accordion" | "drilldown" | "nested-drawer"
export type BuilderPresetCategory =
  "all" | "overlays" | "menus-nav" | "pickers" | "layout"

export interface BuilderSlotAssignment {
  readonly component: BuilderComponentId
  readonly edge?: EdgeDirection | undefined
  readonly align?: BuilderPopoverAlign | undefined
  readonly showSwipeHandle?: boolean | undefined
  readonly showCloseButton?: boolean | undefined
  readonly showFooterClose?: boolean | undefined
  readonly orientation?: BuilderTabsOrientation | undefined
  readonly actionBarPosition?: BuilderActionBarPosition | undefined
  readonly actionBarAnchor?: BuilderActionBarAnchor | undefined
}

export type BuilderTierEntry = BuilderSlotAssignment | null

export interface AdaptiveBuilderConfig {
  readonly tiers: Readonly<Record<Breakpoint, BuilderTierEntry>>
  readonly includeOverlaySync: boolean
  readonly includeDrilldown?: boolean | undefined
  readonly overlayContent?: BuilderOverlayContentId | undefined
  readonly includeStagedValue?: boolean | undefined
  readonly menuSubMode?: BuilderMenuSubMode | undefined
  readonly navMode?: BuilderNavMode | undefined
}

export interface BuilderComponentMeta {
  readonly id: BuilderComponentId
  readonly label: string
  readonly shortLabel: string
  readonly category: BuilderComponentCategory
  readonly description: string
  readonly supportsEdge: boolean
  readonly defaultEdge?: EdgeDirection | undefined
  readonly supportsAlign?: boolean | undefined
  readonly supportsSwipeHandle?: boolean | undefined
  readonly supportsCloseButton?: boolean | undefined
  readonly defaultShowCloseButton?: boolean | undefined
  readonly supportsFooterClose?: boolean | undefined
  readonly supportsOrientation?: boolean | undefined
  readonly supportsActionBarPlacement?: boolean | undefined
  readonly installPackages: readonly string[]
}

export interface BuilderOverlayContentMeta {
  readonly id: BuilderOverlayContentId
  readonly label: string
  readonly shortLabel: string
  readonly description: string
  readonly supportsStagedValue: boolean
  readonly installPackages: readonly string[]
}

export const BUILDER_COMPONENT_CATALOG: readonly BuilderComponentMeta[] = [
  // Overlays (8)
  {
    id: "drawer",
    label: "Drawer",
    shortLabel: "Drawer",
    category: "overlay",
    description: "Swipeable stock shadcn Drawer anchored to any viewport edge.",
    supportsEdge: true,
    defaultEdge: "bottom",
    supportsSwipeHandle: true,
    supportsCloseButton: true,
    defaultShowCloseButton: false,
    supportsFooterClose: true,
    installPackages: ["drawer", "button"],
  },
  {
    id: "drawer-keyboard-shell",
    label: "Drawer + KeyboardShell",
    shortLabel: "Drawer (KB)",
    category: "overlay",
    description:
      "Virtual-keyboard safe Drawer wrapping DrawerContent with DrawerKeyboardShell.",
    supportsEdge: true,
    defaultEdge: "bottom",
    supportsSwipeHandle: true,
    supportsCloseButton: true,
    defaultShowCloseButton: false,
    supportsFooterClose: true,
    installPackages: ["drawer", "@systheme/drawer-keyboard-shell", "button"],
  },
  {
    id: "sheet",
    label: "Sheet",
    shortLabel: "Sheet",
    category: "overlay",
    description: "Side or edge panel using stock shadcn Sheet.",
    supportsEdge: true,
    defaultEdge: "right",
    supportsCloseButton: true,
    supportsFooterClose: true,
    installPackages: ["sheet", "button"],
  },
  {
    id: "dialog",
    label: "Dialog",
    shortLabel: "Dialog",
    category: "overlay",
    description: "Centered stock shadcn modal Dialog.",
    supportsEdge: false,
    supportsCloseButton: true,
    supportsFooterClose: true,
    installPackages: ["dialog", "button"],
  },
  {
    id: "popover",
    label: "Popover",
    shortLabel: "Popover",
    category: "overlay",
    description: "Trigger-anchored stock shadcn Popover with side & align.",
    supportsEdge: true,
    defaultEdge: "bottom",
    supportsAlign: true,
    supportsFooterClose: true,
    installPackages: ["popover", "button"],
  },
  {
    id: "hover-card",
    label: "HoverCard",
    shortLabel: "HoverCard",
    category: "overlay",
    description: "Pointer-hover preview card using stock shadcn HoverCard.",
    supportsEdge: true,
    defaultEdge: "bottom",
    supportsAlign: true,
    installPackages: ["hover-card", "button"],
  },
  {
    id: "alert-dialog",
    label: "AlertDialog",
    shortLabel: "AlertDialog",
    category: "overlay",
    description: "Non-dismissible stock shadcn confirmation modal.",
    supportsEdge: false,
    installPackages: ["alert-dialog", "button"],
  },
  {
    id: "alert-drawer",
    label: "AlertDrawer",
    shortLabel: "AlertDrawer",
    category: "overlay",
    description: "Non-dismissible alert Drawer with Cancel-first focus.",
    supportsEdge: true,
    defaultEdge: "bottom",
    installPackages: ["@systheme/alert-drawer", "button"],
  },

  // Menus (3)
  {
    id: "dropdown-menu",
    label: "DropdownMenu",
    shortLabel: "Dropdown",
    category: "menus",
    description:
      "Stock shadcn DropdownMenu hosting shared polymorphic MenuList items.",
    supportsEdge: false,
    installPackages: ["dropdown-menu", "@systheme/menu-list", "button"],
  },
  {
    id: "context-menu",
    label: "ContextMenu",
    shortLabel: "ContextMenu",
    category: "menus",
    description:
      "Right-click stock shadcn ContextMenu sharing the exact same MenuList subtree.",
    supportsEdge: false,
    installPackages: ["context-menu", "@systheme/menu-list"],
  },
  {
    id: "menubar",
    label: "Menubar",
    shortLabel: "Menubar",
    category: "menus",
    description:
      "Desktop application Menubar (File, Edit, View) sharing polymorphic MenuList items.",
    supportsEdge: false,
    installPackages: ["menubar", "@systheme/menu-list"],
  },

  // Navigation (5)
  {
    id: "breadcrumb",
    label: "Breadcrumb (Collapse)",
    shortLabel: "Breadcrumb",
    category: "navigation",
    description:
      "Stock Breadcrumb using useBreadcrumbCollapse() to collapse middle segments dynamically across breakpoints.",
    supportsEdge: false,
    installPackages: ["breadcrumb", "@systheme/use-breadcrumb-collapse"],
  },
  {
    id: "navigation-menu",
    label: "NavigationMenu",
    shortLabel: "NavMenu",
    category: "navigation",
    description:
      "Stock shadcn NavigationMenu sharing NavSection & NavLink items with NavList.",
    supportsEdge: false,
    installPackages: ["navigation-menu", "@systheme/nav-list"],
  },
  {
    id: "action-bar",
    label: "ActionBar",
    shortLabel: "ActionBar",
    category: "navigation",
    description:
      "Floating selection toolbar with top/bottom position and start/center/end anchor.",
    supportsEdge: false,
    supportsActionBarPlacement: true,
    installPackages: ["@systheme/action-bar", "checkbox", "label", "button"],
  },
  {
    id: "navbar",
    label: "Navbar",
    shortLabel: "Navbar",
    category: "navigation",
    description:
      "Scroll-reactive sticky/floating Navbar inside a scrollable preview viewport.",
    supportsEdge: false,
    installPackages: ["@systheme/navbar", "badge", "button"],
  },
  {
    id: "scroll-progress",
    label: "ScrollProgress",
    shortLabel: "ScrollProg",
    category: "navigation",
    description:
      "Synchronized scroll progress bar, ring, and chapter segments for a scrollable container.",
    supportsEdge: true,
    defaultEdge: "top",
    installPackages: ["@systheme/scroll-progress"],
  },

  // Pickers & Inputs (7)
  {
    id: "combobox",
    label: "Combobox",
    shortLabel: "Combobox",
    category: "pickers",
    description:
      "Stock Base UI searchable Combobox popup sharing state with combobox-inline.",
    supportsEdge: false,
    installPackages: ["combobox"],
  },
  {
    id: "select",
    label: "Select",
    shortLabel: "Select",
    category: "pickers",
    description:
      "Stock shadcn Select dropdown sharing the same framework selection state.",
    supportsEdge: false,
    installPackages: ["select"],
  },
  {
    id: "calendar",
    label: "Calendar",
    shortLabel: "Calendar",
    category: "pickers",
    description:
      "Stock shadcn inline Calendar for single or range date picking.",
    supportsEdge: false,
    installPackages: ["calendar"],
  },
  {
    id: "time-picker",
    label: "TimePicker",
    shortLabel: "TimePicker",
    category: "pickers",
    description:
      "Standalone Systheme TimePicker with popover columns & presets.",
    supportsEdge: false,
    installPackages: ["@systheme/time-picker"],
  },
  {
    id: "time-range-picker",
    label: "TimeRangePicker",
    shortLabel: "TimeRange",
    category: "pickers",
    description:
      "Standalone Systheme TimeRangePicker with paired bounds & duration badge.",
    supportsEdge: false,
    installPackages: ["@systheme/time-range-picker"],
  },
  {
    id: "date-time-picker",
    label: "DateTimePicker",
    shortLabel: "DateTime",
    category: "pickers",
    description:
      "Standalone Systheme DateTimePicker pairing Calendar and TimeColumns.",
    supportsEdge: false,
    installPackages: ["@systheme/date-time-picker"],
  },
  {
    id: "faceted-filter",
    label: "FacetedFilter",
    shortLabel: "FacetFilter",
    category: "pickers",
    description:
      "Standalone Systheme searchable multi-select FacetedFilter popover.",
    supportsEdge: false,
    installPackages: ["@systheme/faceted-filter"],
  },

  // Selection (2)
  {
    id: "accordion",
    label: "Accordion",
    shortLabel: "Accordion",
    category: "selection",
    description:
      "Collapsible stock shadcn Accordion synced via selection hook.",
    supportsEdge: false,
    installPackages: ["accordion"],
  },
  {
    id: "tabs",
    label: "Tabs",
    shortLabel: "Tabs",
    category: "selection",
    description: "Stock shadcn Tabs with horizontal or vertical orientation.",
    supportsEdge: false,
    supportsOrientation: true,
    installPackages: ["tabs"],
  },

  // Layout (5)
  {
    id: "card-list",
    label: "Card List",
    shortLabel: "Cards",
    category: "layout",
    description: "Stacked mobile-friendly summary cards (0 B overlay).",
    supportsEdge: false,
    installPackages: ["card", "badge"],
  },
  {
    id: "data-table",
    label: "Data Table",
    shortLabel: "Table",
    category: "layout",
    description: "Dense tabular grid for medium and wide viewports.",
    supportsEdge: false,
    installPackages: ["badge"],
  },
  {
    id: "split-workbench",
    label: "Split Workbench",
    shortLabel: "Split View",
    category: "layout",
    description: "Two-pane master/detail layout for desktop screens.",
    supportsEdge: false,
    installPackages: ["card", "badge"],
  },
  {
    id: "inline-panel",
    label: "Inline Panel",
    shortLabel: "Inline Panel",
    category: "layout",
    description: "Embedded inline settings card with zero overlay chrome.",
    supportsEdge: false,
    installPackages: ["card", "button"],
  },
  {
    id: "command-panel",
    label: "CommandPanel",
    shortLabel: "CommandPanel",
    category: "layout",
    description: "Standalone searchable command list (0 B overlay).",
    supportsEdge: false,
    installPackages: ["@systheme/command-panel"],
  },

  // Special (2)
  {
    id: "by-input",
    label: "ByInput (Fine / Coarse)",
    shortLabel: "ByInput",
    category: "special",
    description:
      "Branches strictly by Input Capability (fine pointer vs coarse touch).",
    supportsEdge: false,
    installPackages: ["@systheme/by-input", "badge", "button", "kbd"],
  },
  {
    id: "none",
    label: "Hidden (null)",
    shortLabel: "Hidden",
    category: "special",
    description: "Explicitly renders null from this breakpoint upward.",
    supportsEdge: false,
    installPackages: [],
  },
] as const

export const BUILDER_COMPONENT_BY_ID: Readonly<
  Record<BuilderComponentId, BuilderComponentMeta>
> = Object.fromEntries(
  BUILDER_COMPONENT_CATALOG.map((meta) => [meta.id, meta]),
) as Record<BuilderComponentId, BuilderComponentMeta>

export const BUILDER_OVERLAY_CONTENT_CATALOG: readonly BuilderOverlayContentMeta[] =
  [
    {
      id: "form",
      label: "Profile Form",
      shortLabel: "Form",
      description: "Editable Name & Role form with live state preservation.",
      supportsStagedValue: false,
      installPackages: [],
    },
    {
      id: "drilldown",
      label: "Drilldown (3-Level Stack)",
      shortLabel: "Drilldown",
      description:
        "Multi-view useDrilldown() stack: Settings → Notifications / Security → 2FA.",
      supportsStagedValue: false,
      installPackages: ["@systheme/drilldown"],
    },
    {
      id: "menu-list",
      label: "MenuList (Polymorphic Menu)",
      shortLabel: "MenuList",
      description:
        "MenuList with MenuSub, MenuCheckboxItem, and MenuRadioGroup synced with desktop menus.",
      supportsStagedValue: false,
      installPackages: ["@systheme/menu-list"],
    },
    {
      id: "nav-list",
      label: "NavList (Polymorphic Nav)",
      shortLabel: "NavList",
      description:
        "NavList with NavSection & NavLink synced with desktop NavigationMenu.",
      supportsStagedValue: false,
      installPackages: ["@systheme/nav-list"],
    },
    {
      id: "command-panel",
      label: "CommandPanel (Palette)",
      shortLabel: "CommandPanel",
      description:
        "Searchable CommandPanel embedded inside any overlay surface.",
      supportsStagedValue: false,
      installPackages: ["@systheme/command-panel"],
    },
    {
      id: "calendar",
      label: "Calendar (Single Date)",
      shortLabel: "Calendar",
      description:
        "Stock Calendar single-date picker with optional staged draft.",
      supportsStagedValue: true,
      installPackages: ["calendar"],
    },
    {
      id: "calendar-range",
      label: "Calendar (Date Range)",
      shortLabel: "Date Range",
      description:
        "Stock Calendar date-range picker with optional staged draft.",
      supportsStagedValue: true,
      installPackages: ["calendar"],
    },
    {
      id: "time-picker",
      label: "TimePicker (Inline Panel)",
      shortLabel: "TimePicker",
      description:
        "Inline TimePickerPanel with slots and optional staged draft.",
      supportsStagedValue: true,
      installPackages: ["@systheme/time-picker"],
    },
    {
      id: "time-range-picker",
      label: "TimeRangePicker (Inline Panel)",
      shortLabel: "TimeRange",
      description:
        "Inline TimeRangePickerPanel with 2-click slots and optional staged draft.",
      supportsStagedValue: true,
      installPackages: ["@systheme/time-range-picker"],
    },
    {
      id: "date-time-picker",
      label: "DateTimePicker (Inline Panel)",
      shortLabel: "DateTime",
      description:
        "Inline DateTimePickerPanel combining Calendar + TimeSlots with staged draft.",
      supportsStagedValue: true,
      installPackages: ["@systheme/date-time-picker"],
    },
    {
      id: "faceted-filter",
      label: "FacetedFilterInline",
      shortLabel: "FacetFilter",
      description:
        "Embedded multi-select FacetedFilterInline with optional staged draft.",
      supportsStagedValue: true,
      installPackages: ["@systheme/faceted-filter"],
    },
    {
      id: "combobox-inline",
      label: "Combobox (Inline List)",
      shortLabel: "Combobox",
      description:
        "Stock Base UI inline Combobox sharing selected value with desktop Combobox/Select.",
      supportsStagedValue: true,
      installPackages: ["combobox"],
    },
    {
      id: "bulk-actions",
      label: "Bulk Actions (Selection)",
      shortLabel: "Bulk Actions",
      description:
        "Bulk selection actions pairing mobile Drawer with desktop floating ActionBar.",
      supportsStagedValue: false,
      installPackages: ["checkbox", "label"],
    },
    {
      id: "breadcrumb-trail",
      label: "Breadcrumb Trail (useBreadcrumbCollapse)",
      shortLabel: "Breadcrumb Trail",
      description:
        "Live stock Breadcrumb whose … ellipsis opens collapsed middle segments inside the active overlay or menu.",
      supportsStagedValue: false,
      installPackages: [
        "breadcrumb",
        "@systheme/use-breadcrumb-collapse",
        "@systheme/menu-list",
      ],
    },
  ] as const

export const BUILDER_OVERLAY_CONTENT_BY_ID: Readonly<
  Record<BuilderOverlayContentId, BuilderOverlayContentMeta>
> = Object.fromEntries(
  BUILDER_OVERLAY_CONTENT_CATALOG.map((meta) => [meta.id, meta]),
) as Record<BuilderOverlayContentId, BuilderOverlayContentMeta>

export interface AdaptiveBuilderPreset {
  readonly id: string
  readonly label: string
  readonly category: Exclude<BuilderPresetCategory, "all">
  readonly summary: string
  readonly config: AdaptiveBuilderConfig
}

const EMPTY_TIERS: Readonly<Record<Breakpoint, BuilderTierEntry>> = {
  base: null,
  sm: null,
  md: null,
  lg: null,
  xl: null,
  "2xl": null,
}

export function createDefaultAssignment(
  component: BuilderComponentId,
): BuilderSlotAssignment {
  const meta = BUILDER_COMPONENT_BY_ID[component]
  return {
    component,
    ...(meta.defaultEdge !== undefined ? { edge: meta.defaultEdge } : {}),
    ...(meta.supportsAlign ? { align: "start" as const } : {}),
    ...(meta.supportsSwipeHandle ? { showSwipeHandle: true } : {}),
    ...(meta.supportsCloseButton
      ? { showCloseButton: meta.defaultShowCloseButton ?? true }
      : {}),
    ...(meta.supportsFooterClose ? { showFooterClose: true } : {}),
    ...(meta.supportsOrientation ? { orientation: "horizontal" as const } : {}),
    ...(meta.supportsActionBarPlacement
      ? {
          actionBarPosition: "bottom" as const,
          actionBarAnchor: "center" as const,
        }
      : {}),
  }
}

export const ADAPTIVE_BUILDER_PRESETS: readonly AdaptiveBuilderPreset[] = [
  // Existing 7 presets (kept in original order so ADAPTIVE_BUILDER_PRESETS[1] remains drawer-sheet-dialog)
  {
    id: "drawer-dialog",
    label: "Drawer → Dialog",
    category: "overlays",
    summary: "Bottom Drawer on phones, centered Dialog from md.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "dialog" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "drawer-sheet-dialog",
    label: "Drawer → Sheet → Dialog",
    category: "overlays",
    summary: "3-way progressive overlay: bottom Drawer, right Sheet, Dialog.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        sm: { component: "sheet", edge: "right" },
        lg: { component: "dialog" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "drilldown-drawer-sheet-dialog",
    label: "Drilldown (Drawer → Sheet → Dialog)",
    category: "overlays",
    summary:
      "Multi-view useDrilldown() stack preserved across bottom Drawer, right Sheet, and Dialog.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        sm: { component: "sheet", edge: "right" },
        lg: { component: "dialog" },
      },
      includeOverlaySync: true,
      includeDrilldown: true,
      overlayContent: "drilldown",
    },
  },
  {
    id: "drawer-popover",
    label: "Drawer → Popover",
    category: "overlays",
    summary: "Bottom Drawer on phones, trigger-anchored Popover from md.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "popover", edge: "bottom", align: "start" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "accordion-tabs",
    label: "Accordion → Tabs",
    category: "layout",
    summary: "Synced stock Accordion on mobile, stock Tabs from md.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "accordion" },
        md: { component: "tabs", orientation: "horizontal" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "cards-table-split",
    label: "Cards → Table → Split",
    category: "layout",
    summary: "Pure stateless layout switching (0 B overlay).",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "card-list" },
        md: { component: "data-table" },
        xl: { component: "split-workbench" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "alert-drawer-dialog",
    label: "AlertDrawer → AlertDialog",
    category: "overlays",
    summary: "Non-dismissible mobile AlertDrawer to desktop AlertDialog.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "alert-drawer", edge: "bottom" },
        md: { component: "alert-dialog" },
      },
      includeOverlaySync: true,
    },
  },

  // Menus & Navigation presets
  {
    id: "menu-list-dropdown",
    label: "MenuList → Dropdown",
    category: "menus-nav",
    summary: "Shared MenuList in mobile Drawer adapting to stock DropdownMenu.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "dropdown-menu" },
      },
      includeOverlaySync: true,
      overlayContent: "menu-list",
      menuSubMode: "drilldown",
    },
  },
  {
    id: "menu-list-context",
    label: "MenuList → ContextMenu",
    category: "menus-nav",
    summary:
      "Touch Drawer MenuList adapting to right-click ContextMenu from md.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "context-menu" },
      },
      includeOverlaySync: true,
      overlayContent: "menu-list",
      menuSubMode: "drilldown",
    },
  },
  {
    id: "menu-list-menubar",
    label: "MenuList → Menubar",
    category: "menus-nav",
    summary: "Mobile Drawer MenuList adapting to desktop Menubar from md.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "menubar" },
      },
      includeOverlaySync: true,
      overlayContent: "menu-list",
      menuSubMode: "drilldown",
    },
  },
  {
    id: "nav-list-navigation",
    label: "NavList → NavigationMenu",
    category: "menus-nav",
    summary:
      "Polymorphic NavList in mobile Drawer adapting to desktop NavigationMenu.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "navigation-menu" },
      },
      includeOverlaySync: true,
      overlayContent: "nav-list",
      navMode: "drilldown",
    },
  },
  {
    id: "action-bar-drawer",
    label: "Drawer → ActionBar",
    category: "menus-nav",
    summary:
      "Bulk selection Drawer on mobile adapting to floating ActionBar on desktop.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: {
          component: "action-bar",
          actionBarPosition: "bottom",
          actionBarAnchor: "center",
        },
      },
      includeOverlaySync: true,
      overlayContent: "bulk-actions",
    },
  },
  {
    id: "navbar-scroll-progress",
    label: "Navbar → ScrollProgress",
    category: "menus-nav",
    summary:
      "Scroll-reactive Navbar preview adapting to synchronized ScrollProgress on wide viewports.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "navbar" },
        lg: { component: "scroll-progress", edge: "top" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "breadcrumb-collapse",
    label: "Breadcrumb Collapse (Drawer → Dropdown)",
    category: "menus-nav",
    summary:
      "Stock Breadcrumb + useBreadcrumbCollapse: … opens bottom Drawer on mobile, DropdownMenu on md, expands fully on lg.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "dropdown-menu" },
        lg: { component: "breadcrumb" },
      },
      includeOverlaySync: true,
      overlayContent: "breadcrumb-trail",
    },
  },

  // Overlay + Command Palette + Pickers presets
  {
    id: "command-palette",
    label: "Command Palette (KB Drawer → Dialog)",
    category: "overlays",
    summary:
      "Virtual-keyboard safe DrawerKeyboardShell hosting CommandPanel to desktop Dialog.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: {
          component: "drawer-keyboard-shell",
          edge: "bottom",
          showSwipeHandle: true,
        },
        md: { component: "dialog" },
      },
      includeOverlaySync: true,
      overlayContent: "command-panel",
    },
  },
  {
    id: "date-picker-staged",
    label: "Date Picker (Staged)",
    category: "pickers",
    summary:
      "Calendar with useStagedValue() Apply/Cancel in mobile Drawer to desktop Popover.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "popover", edge: "bottom", align: "start" },
      },
      includeOverlaySync: true,
      overlayContent: "calendar",
      includeStagedValue: true,
    },
  },
  {
    id: "date-time-picker",
    label: "DateTimePicker (Staged)",
    category: "pickers",
    summary:
      "Staged DateTimePicker in mobile Drawer adapting to standalone DateTimePicker.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "date-time-picker" },
      },
      includeOverlaySync: true,
      overlayContent: "date-time-picker",
      includeStagedValue: true,
    },
  },
  {
    id: "time-range-picker",
    label: "TimeRangePicker (Staged)",
    category: "pickers",
    summary:
      "Staged TimeRangePicker in mobile Drawer adapting to standalone TimeRangePicker.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "time-range-picker" },
      },
      includeOverlaySync: true,
      overlayContent: "time-range-picker",
      includeStagedValue: true,
    },
  },
  {
    id: "faceted-filter-staged",
    label: "FacetedFilter (Staged)",
    category: "pickers",
    summary:
      "Staged FacetedFilterInline in mobile Drawer adapting to FacetedFilter popover.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "faceted-filter" },
      },
      includeOverlaySync: true,
      overlayContent: "faceted-filter",
      includeStagedValue: true,
    },
  },
  {
    id: "combobox-inline-popup",
    label: "Combobox Inline → Popup",
    category: "pickers",
    summary:
      "Staged inline Combobox in DrawerKeyboardShell adapting to desktop Combobox popup.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: {
          component: "drawer-keyboard-shell",
          edge: "bottom",
          showSwipeHandle: true,
        },
        md: { component: "combobox" },
      },
      includeOverlaySync: true,
      overlayContent: "combobox-inline",
      includeStagedValue: true,
    },
  },

  // Input Capability preset
  {
    id: "by-input-capability",
    label: "ByInput (Fine ↔ Coarse)",
    category: "layout",
    summary:
      "Pointer-aware fine vs coarse branching driven by Input Capability override.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "by-input" },
      },
      includeOverlaySync: false,
    },
  },
] as const

export const INITIAL_ADAPTIVE_BUILDER_CONFIG: AdaptiveBuilderConfig =
  ADAPTIVE_BUILDER_PRESETS[1]!.config

export interface ResolvedBuilderTier {
  readonly breakpoint: Breakpoint
  readonly assignment: BuilderSlotAssignment | null
  readonly sourceBreakpoint: Breakpoint | null
  readonly isExplicit: boolean
}

export function resolveBuilderCascade(
  config: AdaptiveBuilderConfig,
): Readonly<Record<Breakpoint, ResolvedBuilderTier>> {
  let active: BuilderSlotAssignment | null = null
  let activeSource: Breakpoint | null = null
  const result = {} as Record<Breakpoint, ResolvedBuilderTier>

  for (const bp of BUILDER_BREAKPOINTS) {
    const explicit = config.tiers[bp]
    if (explicit !== null) {
      active = explicit
      activeSource = bp
    }
    result[bp] = {
      breakpoint: bp,
      assignment: active,
      sourceBreakpoint: activeSource,
      isExplicit: explicit !== null,
    }
  }

  return result
}

export function widthPxToBreakpoint(widthPx: number): Breakpoint {
  let matched: Breakpoint = "base"
  for (const bp of BUILDER_BREAKPOINTS) {
    if (widthPx >= BREAKPOINT_MIN_WIDTH_PX[bp]) {
      matched = bp
    }
  }
  return matched
}

export function buildSimulatedBreakpoints(
  activeBreakpoint: Breakpoint,
): Readonly<Record<Exclude<Breakpoint, "base">, string>> {
  const activeIdx = BUILDER_BREAKPOINTS.indexOf(activeBreakpoint)
  return Object.freeze({
    sm: activeIdx >= 1 ? "1px" : "99991px",
    md: activeIdx >= 2 ? "2px" : "99992px",
    lg: activeIdx >= 3 ? "3px" : "99993px",
    xl: activeIdx >= 4 ? "4px" : "99994px",
    "2xl": activeIdx >= 5 ? "5px" : "99995px",
  })
}

export function getRealBreakpoints(): typeof responsiveBreakpoints {
  return responsiveBreakpoints
}

export function edgeToSwipeDirection(
  edge: EdgeDirection = "bottom",
): "down" | "up" | "left" | "right" {
  switch (edge) {
    case "bottom":
      return "down"
    case "top":
      return "up"
    case "left":
      return "left"
    case "right":
      return "right"
  }
}

export function resolveOverlayContent(
  config: AdaptiveBuilderConfig,
): BuilderOverlayContentId {
  if (config.overlayContent !== undefined) {
    return config.overlayContent
  }
  if (config.includeDrilldown) {
    return "drilldown"
  }
  return "form"
}

export function componentSupportsOverlayContent(
  component: BuilderComponentId,
): boolean {
  return (
    component === "drawer" ||
    component === "drawer-keyboard-shell" ||
    component === "sheet" ||
    component === "dialog" ||
    component === "popover" ||
    component === "hover-card"
  )
}

export function componentSupportsDrilldown(
  component: BuilderComponentId,
): boolean {
  return (
    component === "drawer" ||
    component === "drawer-keyboard-shell" ||
    component === "sheet" ||
    component === "dialog"
  )
}

export function configSupportsOverlayContent(
  config: AdaptiveBuilderConfig,
): boolean {
  return BUILDER_BREAKPOINTS.some((bp) => {
    const entry = config.tiers[bp]
    return entry !== null && componentSupportsOverlayContent(entry.component)
  })
}

export function configSupportsDrilldown(
  config: AdaptiveBuilderConfig,
): boolean {
  return BUILDER_BREAKPOINTS.some((bp) => {
    const entry = config.tiers[bp]
    return entry !== null && componentSupportsDrilldown(entry.component)
  })
}

export function configUsesDrilldown(config: AdaptiveBuilderConfig): boolean {
  if (!configSupportsDrilldown(config)) {
    return false
  }
  const content = resolveOverlayContent(config)
  if (content === "drilldown") {
    return true
  }
  if (content === "menu-list") {
    return (config.menuSubMode ?? "drilldown") === "drilldown"
  }
  if (content === "nav-list") {
    return (config.navMode ?? "drilldown") === "drilldown"
  }
  return false
}

export function overlayContentSupportsStagedValue(
  content: BuilderOverlayContentId,
): boolean {
  return BUILDER_OVERLAY_CONTENT_BY_ID[content].supportsStagedValue
}

export function configUsesStagedValue(config: AdaptiveBuilderConfig): boolean {
  if (!configSupportsOverlayContent(config) || !config.includeStagedValue) {
    return false
  }
  return overlayContentSupportsStagedValue(resolveOverlayContent(config))
}

export function configUsesOverlay(config: AdaptiveBuilderConfig): boolean {
  return BUILDER_BREAKPOINTS.some((bp) => {
    const entry = config.tiers[bp]
    return (
      entry !== null &&
      BUILDER_COMPONENT_BY_ID[entry.component].category === "overlay"
    )
  })
}

export function componentSupportsBreadcrumbTrail(
  component: BuilderComponentId,
): boolean {
  return (
    component === "drawer" ||
    component === "drawer-keyboard-shell" ||
    component === "sheet" ||
    component === "dialog" ||
    component === "popover" ||
    component === "dropdown-menu"
  )
}

export function configUsesBreadcrumbCollapse(
  config: AdaptiveBuilderConfig,
): boolean {
  if (
    BUILDER_BREAKPOINTS.some(
      (bp) => config.tiers[bp]?.component === "breadcrumb",
    )
  ) {
    return true
  }
  if (resolveOverlayContent(config) !== "breadcrumb-trail") {
    return false
  }
  return BUILDER_BREAKPOINTS.some((bp) => {
    const entry = config.tiers[bp]
    return entry !== null && componentSupportsBreadcrumbTrail(entry.component)
  })
}

export function configUsesSelection(config: AdaptiveBuilderConfig): boolean {
  return BUILDER_BREAKPOINTS.some((bp) => {
    const entry = config.tiers[bp]
    return (
      entry !== null &&
      BUILDER_COMPONENT_BY_ID[entry.component].category === "selection"
    )
  })
}

export function formatAssignmentSummary(
  assignment: BuilderSlotAssignment | null,
): string {
  if (assignment === null) {
    return "Empty"
  }
  const meta = BUILDER_COMPONENT_BY_ID[assignment.component]
  if (
    assignment.component === "popover" ||
    assignment.component === "hover-card"
  ) {
    const side = assignment.edge ?? "bottom"
    const align = assignment.align ?? "start"
    return `${meta.shortLabel} (${side}/${align})`
  }
  if (assignment.component === "action-bar") {
    const position = assignment.actionBarPosition ?? "bottom"
    const anchor = assignment.actionBarAnchor ?? "center"
    return `${meta.shortLabel} (${position}/${anchor})`
  }
  if (meta.supportsEdge && assignment.edge !== undefined) {
    return `${meta.shortLabel} (${assignment.edge})`
  }
  if (meta.supportsOrientation && assignment.orientation !== undefined) {
    return `${meta.shortLabel} (${assignment.orientation})`
  }
  return meta.shortLabel
}

export function generateInstallCommand(config: AdaptiveBuilderConfig): string {
  const pkgs = new Set<string>(["@systheme/adaptive"])
  if (configUsesOverlay(config) && config.includeOverlaySync) {
    pkgs.add("@systheme/use-adaptive-overlay")
  }
  if (configUsesDrilldown(config)) {
    pkgs.add("@systheme/drilldown")
  }
  if (configUsesStagedValue(config)) {
    pkgs.add("@systheme/use-staged-value")
  }
  if (configUsesSelection(config)) {
    pkgs.add("@systheme/use-adaptive-selection")
  }
  if (configUsesBreadcrumbCollapse(config)) {
    pkgs.add("breadcrumb")
    pkgs.add("@systheme/use-breadcrumb-collapse")
  }
  for (const bp of BUILDER_BREAKPOINTS) {
    const entry = config.tiers[bp]
    if (entry === null) {
      continue
    }
    for (const pkg of BUILDER_COMPONENT_BY_ID[entry.component]
      .installPackages) {
      pkgs.add(pkg)
    }
  }
  if (configSupportsOverlayContent(config)) {
    const contentMeta =
      BUILDER_OVERLAY_CONTENT_BY_ID[resolveOverlayContent(config)]
    for (const pkg of contentMeta.installPackages) {
      pkgs.add(pkg)
    }
  }
  return `pnpm dlx shadcn@latest add ${[...pkgs].join(" ")}`
}

export { generateAdaptiveRuntimeCode } from "./adaptive-builder-codegen"
