import type { StudioPresetId } from "../../lib/studio-presets"
import type { Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"

export const INITIAL_PROJECT = {
  projectName: "Systheme Studio",
  projectRole: "Design Systems Lead",
} as const

export const WORKSPACE_SECTIONS = [
  ["overview", "Overview", "Workspace settings, shared projects and access."],
  [
    "members",
    "Members",
    "Clara Moreau, Nadia Benali, and Liam Chen have maintain access.",
  ],
  ["billing", "Billing", "The workspace is on the free plan."],
] as const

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

export const FRAMEWORK_OPTIONS: readonly string[] = [
  "React Router",
  "Next.js",
  "TanStack Start",
  "Astro",
  "Vite SPA",
] as const

export const BUILDER_BREAKPOINTS = [
  "base",
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
] as const satisfies readonly Breakpoint[]

export type BuilderOverrideBreakpoint = Exclude<Breakpoint, "base">

export const BUILDER_OVERRIDE_BREAKPOINTS = [
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
] as const satisfies readonly BuilderOverrideBreakpoint[]

export const BREAKPOINT_MIN_WIDTH_PX: Readonly<Record<Breakpoint, number>> =
  Object.freeze({ base: 0, sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 })

export const DEFAULT_BREADCRUMB_MAX_ITEMS: Readonly<
  Record<Breakpoint, number>
> = Object.freeze({
  base: 2,
  sm: 3,
  md: 4,
  lg: Infinity,
  xl: Infinity,
  "2xl": Infinity,
})

export type BuilderContainerCategory = "overlay" | "specialized" | "flow"

export type BuilderContainerId =
  | "drawer"
  | "drawer-keyboard-shell"
  | "sheet"
  | "dialog"
  | "popover"
  | "hover-card"
  | "alert-drawer"
  | "alert-dialog"
  | "dropdown-menu"
  | "context-menu"
  | "menubar"
  | "navigation-menu"
  | "action-bar"
  | "inline"
  | "none"

export type BuilderContentCategory =
  "flows" | "pickers" | "menus-nav" | "sections" | "chrome"

export type BuilderContentId =
  | "form"
  | "drilldown"
  | "command-panel"
  | "alert-confirm"
  | "faceted-filter"
  | "combobox"
  | "select"
  | "calendar"
  | "calendar-range"
  | "time-picker"
  | "time-range-picker"
  | "date-time-picker"
  | "menu-list"
  | "nav-list"
  | "breadcrumb"
  | "bulk-actions"
  | "accordion"
  | "tabs"
  | "card-list"
  | "data-table"
  | "split-workbench"
  | "navbar"
  | "scroll-progress"
  | "by-input"

export type BuilderPopoverAlign = "start" | "center" | "end"
export type BuilderTabsOrientation = "horizontal" | "vertical"
export type BuilderMenuSubMode = "drilldown" | "nested-drawer"
export type BuilderNavMode = "accordion" | "drilldown" | "nested-drawer"
export type BuilderActionBarPosition = "bottom" | "top"
export type BuilderActionBarAnchor = "center" | "start" | "end"
export type BuilderPresetCategory =
  "overlays" | "menus-nav" | "pickers" | "layout"
export type BuilderContainerCompatibility =
  "recommended" | "compatible" | "switches-content"

export interface BuilderContainerAssignment {
  readonly id: BuilderContainerId
  readonly edge?: EdgeDirection | undefined
  readonly align?: BuilderPopoverAlign | undefined
  readonly showSwipeHandle?: boolean | undefined
  readonly showCloseButton?: boolean | undefined
  readonly showFooterClose?: boolean | undefined
  readonly actionBarPosition?: BuilderActionBarPosition | undefined
  readonly actionBarAnchor?: BuilderActionBarAnchor | undefined
  /** Per-container Selection Commit policy (applies when resolved Content supports staging). */
  readonly staged?: boolean | undefined
}

export interface BuilderContentAssignment {
  readonly id: BuilderContentId
  readonly orientation?: BuilderTabsOrientation | undefined
  readonly menuSubMode?: BuilderMenuSubMode | undefined
  readonly navMode?: BuilderNavMode | undefined
  readonly scrollProgressEdge?: EdgeDirection | undefined
  readonly breadcrumbMaxItems?: number | undefined
}

export interface BuilderBaseTierSlot {
  readonly container: BuilderContainerAssignment
  readonly content: BuilderContentAssignment
}

export interface BuilderOverrideTierSlot {
  readonly container?: BuilderContainerAssignment | null | undefined
  readonly content?: BuilderContentAssignment | null | undefined
}

export interface AdaptiveBuilderConfig {
  readonly tiers: { readonly base: BuilderBaseTierSlot } & Readonly<
    Record<BuilderOverrideBreakpoint, BuilderOverrideTierSlot>
  >
  readonly includeOverlaySync: boolean
  /** Incremented ONLY on preset selection / Reset so live stage remounts cleanly. */
  readonly sessionNonce?: number | undefined
}

export interface BuilderContainerMeta {
  readonly id: BuilderContainerId
  readonly label: string
  readonly shortLabel: string
  readonly category: BuilderContainerCategory
  readonly description: string
  readonly isOverlay: boolean
  readonly usesOverlayHook: boolean
  readonly supportsEdge: boolean
  readonly defaultEdge?: EdgeDirection | undefined
  readonly supportsAlign: boolean
  readonly supportsSwipeHandle: boolean
  readonly supportsCloseButton: boolean
  readonly defaultShowCloseButton?: boolean | undefined
  readonly supportsFooterClose: boolean
  readonly supportsActionBarLayout: boolean
  readonly supportsStaged: boolean
  readonly canonicalContent: BuilderContentId
  readonly installPackages: readonly string[]
}

export interface BuilderContentMeta {
  readonly id: BuilderContentId
  readonly label: string
  readonly shortLabel: string
  readonly category: BuilderContentCategory
  readonly description: string
  readonly supportsStaged: boolean
  readonly supportsNativePopup: boolean
  readonly supportsTabsOrientation: boolean
  readonly supportsMenuSubMode: boolean
  readonly supportsNavMode: boolean
  readonly supportsScrollProgressEdge: boolean
  readonly supportsBreadcrumbMaxItems: boolean
  readonly recommendedContainers: readonly [
    BuilderContainerId,
    ...BuilderContainerId[],
  ]
  readonly compatibleContainers: readonly BuilderContainerId[]
  readonly defaultDesktopContainer: BuilderContainerId
  readonly installPackages: readonly string[]
}

export interface AdaptiveBuilderPreset {
  readonly id: StudioPresetId
  readonly label: string
  readonly category: BuilderPresetCategory
  readonly summary: string
  readonly config: AdaptiveBuilderConfig
}

export interface ResolvedBuilderAxis<T> {
  readonly value: T
  readonly sourceBreakpoint: Breakpoint
  readonly isExplicit: boolean
}

export interface EffectiveBuilderPair {
  readonly container: BuilderContainerAssignment
  readonly content: BuilderContentAssignment
  /** Resolved staged flag: explicit `container.staged` when both axes support staging, else `false`. */
  readonly staged: boolean
  /** True when `(popover, picker)` renders the Content's Native Surface popup directly. */
  readonly usesNativePopup: boolean
}

export interface ResolvedBuilderTier {
  readonly breakpoint: Breakpoint
  readonly container: ResolvedBuilderAxis<BuilderContainerAssignment>
  readonly content: ResolvedBuilderAxis<BuilderContentAssignment>
  readonly hasExplicitChange: boolean
  /** True iff `<Adaptive>` must emit this tier (`base` or effective pair/settings changed vs previous tier). */
  readonly isTransition: boolean
  /** `null` when `container.value.id === "none"`. */
  readonly effectivePair: EffectiveBuilderPair | null
}

export interface BuilderReconcileResult {
  readonly config: AdaptiveBuilderConfig
  readonly notice: string | null
}

export interface GroupedBuilderContainers {
  readonly recommended: readonly BuilderContainerMeta[]
  readonly compatible: readonly BuilderContainerMeta[]
  readonly switchesContent: readonly BuilderContainerMeta[]
}

export const BUILDER_CONTENT_CATEGORY_LABELS: Readonly<
  Record<BuilderContentCategory, string>
> = Object.freeze({
  flows: "Overlays & Flows",
  pickers: "Pickers & Filters",
  "menus-nav": "Menus & Navigation",
  sections: "Sections & Views",
  chrome: "Page Chrome & Input",
})

export const BUILDER_CONTENT_CATEGORIES: readonly {
  readonly id: BuilderContentCategory
  readonly label: string
}[] = Object.freeze(
  (
    [
      "flows",
      "pickers",
      "menus-nav",
      "sections",
      "chrome",
    ] as const satisfies readonly BuilderContentCategory[]
  ).map((id) => ({ id, label: BUILDER_CONTENT_CATEGORY_LABELS[id] })),
)

export const ADAPTIVE_BUILDER_PRESET_CATEGORIES: readonly {
  readonly id: BuilderPresetCategory
  readonly label: string
}[] = Object.freeze([
  { id: "overlays", label: "Edit and confirm" },
  { id: "menus-nav", label: "Run actions and navigate" },
  { id: "pickers", label: "Choose a value" },
  { id: "layout", label: "Compare layouts" },
])

type ContainerOptionalKey =
  | "shortLabel"
  | "isOverlay"
  | "usesOverlayHook"
  | "supportsEdge"
  | "supportsAlign"
  | "supportsSwipeHandle"
  | "supportsCloseButton"
  | "supportsFooterClose"
  | "supportsActionBarLayout"
  | "supportsStaged"
  | "installPackages"

type ContainerSpec = Omit<BuilderContainerMeta, "id" | ContainerOptionalKey> &
  Partial<Pick<BuilderContainerMeta, ContainerOptionalKey>>

function buildContainerCatalog(
  entries: Readonly<Record<BuilderContainerId, ContainerSpec>>,
): {
  readonly byId: Readonly<Record<BuilderContainerId, BuilderContainerMeta>>
  readonly catalog: readonly BuilderContainerMeta[]
} {
  const byId = {} as Record<BuilderContainerId, BuilderContainerMeta>
  const catalog: BuilderContainerMeta[] = []
  for (const id of Object.keys(entries) as BuilderContainerId[]) {
    const spec = entries[id]
    const meta: BuilderContainerMeta = Object.freeze({
      isOverlay: false,
      usesOverlayHook: false,
      supportsEdge: false,
      supportsAlign: false,
      supportsSwipeHandle: false,
      supportsCloseButton: false,
      supportsFooterClose: false,
      supportsActionBarLayout: false,
      supportsStaged: false,
      installPackages: [],
      ...spec,
      id,
      shortLabel: spec.shortLabel ?? spec.label,
    })
    byId[id] = meta
    catalog.push(meta)
  }
  return { byId: Object.freeze(byId), catalog: Object.freeze(catalog) }
}

const OVERLAY_BASE = {
  category: "overlay" as const,
  isOverlay: true,
  usesOverlayHook: true,
  canonicalContent: "form" as const,
}

const DRAWER_SHARED = {
  ...OVERLAY_BASE,
  supportsEdge: true,
  defaultEdge: "bottom" as const,
  supportsSwipeHandle: true,
  supportsCloseButton: true,
  defaultShowCloseButton: false,
  supportsFooterClose: true,
  supportsStaged: true,
}

const CONTAINER_REGISTRY = buildContainerCatalog({
  drawer: {
    ...DRAWER_SHARED,
    label: "Drawer",
    description: "Swipeable stock Drawer anchored to any Edge Direction.",
    installPackages: ["drawer", "button"],
  },
  "drawer-keyboard-shell": {
    ...DRAWER_SHARED,
    label: "Drawer + KeyboardShell",
    shortLabel: "Drawer (KB)",
    description: "Virtual-keyboard safe Drawer wrapping DrawerKeyboardShell.",
    canonicalContent: "command-panel",
    installPackages: ["drawer", "@systheme/drawer-keyboard-shell", "button"],
  },
  sheet: {
    ...OVERLAY_BASE,
    label: "Sheet",
    description: "Edge-anchored stock Sheet without swipe-to-dismiss gestures.",
    supportsEdge: true,
    defaultEdge: "right",
    supportsCloseButton: true,
    defaultShowCloseButton: true,
    supportsFooterClose: true,
    supportsStaged: true,
    installPackages: ["sheet", "button"],
  },
  dialog: {
    ...OVERLAY_BASE,
    label: "Dialog",
    description: "Centered stock modal Dialog.",
    supportsCloseButton: true,
    defaultShowCloseButton: true,
    supportsFooterClose: true,
    supportsStaged: true,
    installPackages: ["dialog", "button"],
  },
  popover: {
    ...OVERLAY_BASE,
    label: "Popover",
    description:
      "Trigger-anchored Popover—or Native Surface popup for pickers.",
    supportsEdge: true,
    defaultEdge: "bottom",
    supportsAlign: true,
    supportsFooterClose: true,
    supportsStaged: true,
    installPackages: ["popover", "button"],
  },
  "hover-card": {
    ...OVERLAY_BASE,
    label: "HoverCard",
    description: "Pointer-hover preview card using stock HoverCard.",
    supportsEdge: true,
    defaultEdge: "bottom",
    supportsAlign: true,
    installPackages: ["hover-card", "button"],
  },
  "alert-drawer": {
    label: "AlertDrawer",
    category: "specialized",
    description: "Non-dismissible alert Drawer with Cancel-first focus.",
    isOverlay: true,
    usesOverlayHook: true,
    supportsEdge: true,
    defaultEdge: "bottom",
    canonicalContent: "alert-confirm",
    installPackages: ["@systheme/alert-drawer", "button"],
  },
  "alert-dialog": {
    label: "AlertDialog",
    category: "specialized",
    description: "Non-dismissible stock confirmation modal.",
    isOverlay: true,
    usesOverlayHook: true,
    canonicalContent: "alert-confirm",
    installPackages: ["alert-dialog", "button"],
  },
  "dropdown-menu": {
    label: "DropdownMenu",
    shortLabel: "Dropdown",
    category: "specialized",
    description: "Stock DropdownMenu hosting MenuList or collapsed crumbs.",
    isOverlay: true,
    usesOverlayHook: true,
    canonicalContent: "menu-list",
    installPackages: ["dropdown-menu", "button"],
  },
  "context-menu": {
    label: "ContextMenu",
    category: "specialized",
    description: "Right-click stock ContextMenu sharing MenuList items.",
    isOverlay: true,
    canonicalContent: "menu-list",
    installPackages: ["context-menu"],
  },
  menubar: {
    label: "Menubar",
    category: "specialized",
    description: "Desktop Menubar (File, Edit, View) sharing MenuList items.",
    canonicalContent: "menu-list",
    installPackages: ["menubar"],
  },
  "navigation-menu": {
    label: "NavigationMenu",
    shortLabel: "NavMenu",
    category: "specialized",
    description: "Stock NavigationMenu sharing NavSection & NavLink items.",
    canonicalContent: "nav-list",
    installPackages: ["navigation-menu"],
  },
  "action-bar": {
    label: "ActionBar",
    category: "specialized",
    description: "Floating selection toolbar with top/bottom & anchor layout.",
    supportsActionBarLayout: true,
    canonicalContent: "bulk-actions",
    installPackages: ["@systheme/action-bar", "button"],
  },
  inline: {
    label: "Inline",
    category: "flow",
    description: "Unwrapped document flow with zero overlay chrome.",
    canonicalContent: "form",
  },
  none: {
    label: "Hidden (null)",
    shortLabel: "Hidden",
    category: "flow",
    description: "Explicitly renders null from this Breakpoint upward.",
    canonicalContent: "form",
  },
})

export const BUILDER_CONTAINER_BY_ID = CONTAINER_REGISTRY.byId
export const BUILDER_CONTAINER_CATALOG = CONTAINER_REGISTRY.catalog

type ContentOptionalKey =
  | "shortLabel"
  | "supportsStaged"
  | "supportsNativePopup"
  | "supportsTabsOrientation"
  | "supportsMenuSubMode"
  | "supportsNavMode"
  | "supportsScrollProgressEdge"
  | "supportsBreadcrumbMaxItems"
  | "installPackages"

type ContentSpec = Omit<BuilderContentMeta, "id" | ContentOptionalKey> &
  Partial<Pick<BuilderContentMeta, ContentOptionalKey>>

function buildContentCatalog(
  entries: Readonly<Record<BuilderContentId, ContentSpec>>,
): {
  readonly byId: Readonly<Record<BuilderContentId, BuilderContentMeta>>
  readonly catalog: readonly BuilderContentMeta[]
} {
  const byId = {} as Record<BuilderContentId, BuilderContentMeta>
  const catalog: BuilderContentMeta[] = []
  for (const id of Object.keys(entries) as BuilderContentId[]) {
    const spec = entries[id]
    const meta: BuilderContentMeta = Object.freeze({
      supportsStaged: false,
      supportsNativePopup: false,
      supportsTabsOrientation: false,
      supportsMenuSubMode: false,
      supportsNavMode: false,
      supportsScrollProgressEdge: false,
      supportsBreadcrumbMaxItems: false,
      installPackages: [],
      ...spec,
      id,
      shortLabel: spec.shortLabel ?? spec.label,
    })
    byId[id] = meta
    catalog.push(meta)
  }
  return { byId: Object.freeze(byId), catalog: Object.freeze(catalog) }
}

const GENERAL_COMPATIBLE: readonly BuilderContainerId[] = [
  "drawer",
  "drawer-keyboard-shell",
  "sheet",
  "dialog",
  "popover",
  "inline",
  "none",
]

const GENERAL_WITH_HOVER: readonly BuilderContainerId[] = [
  ...GENERAL_COMPATIBLE,
  "hover-card",
]

const FLOW_RECOMMENDED: readonly [BuilderContainerId, ...BuilderContainerId[]] =
  ["drawer", "sheet", "dialog", "popover", "drawer-keyboard-shell"]

const PICKER_BASE = {
  category: "pickers" as const,
  supportsStaged: true,
  recommendedContainers: [
    "drawer",
    "popover",
    "drawer-keyboard-shell",
    "sheet",
    "dialog",
  ] as readonly [BuilderContainerId, ...BuilderContainerId[]],
  compatibleContainers: GENERAL_COMPATIBLE,
  defaultDesktopContainer: "popover" as const,
}

const INLINE_FIRST = {
  recommendedContainers: ["inline"] as readonly [
    BuilderContainerId,
    ...BuilderContainerId[],
  ],
  defaultDesktopContainer: "inline" as const,
}

const SECTION_COMPATIBLE: readonly BuilderContainerId[] = [
  "inline",
  "drawer",
  "drawer-keyboard-shell",
  "sheet",
  "dialog",
  "popover",
  "none",
]

const CONTENT_REGISTRY = buildContentCatalog({
  form: {
    label: "Profile Form",
    installPackages: ["input", "label"],
    shortLabel: "Form",
    category: "flows",
    description: "Editable Name & Role form preserving state across swaps.",
    recommendedContainers: FLOW_RECOMMENDED,
    compatibleContainers: GENERAL_WITH_HOVER,
    defaultDesktopContainer: "dialog",
  },
  drilldown: {
    label: "Drilldown (3-Level Stack)",
    shortLabel: "Drilldown",
    category: "flows",
    description: "Multi-view useDrilldown() stack: Settings → Security → 2FA.",
    recommendedContainers: FLOW_RECOMMENDED,
    compatibleContainers: GENERAL_COMPATIBLE,
    defaultDesktopContainer: "dialog",
    installPackages: ["@systheme/drilldown"],
  },
  "command-panel": {
    label: "CommandPanel",
    category: "flows",
    description: "Searchable CommandPanel inside overlays or Inline flow.",
    recommendedContainers: [
      "drawer-keyboard-shell",
      "dialog",
      "drawer",
      "sheet",
      "popover",
    ],
    compatibleContainers: GENERAL_COMPATIBLE,
    defaultDesktopContainer: "dialog",
    installPackages: ["@systheme/command-panel"],
  },
  "alert-confirm": {
    label: "Destructive Confirmation",
    shortLabel: "Confirmation",
    category: "flows",
    description: "Non-dismissible delete confirmation for alert surfaces.",
    recommendedContainers: ["alert-drawer", "alert-dialog"],
    compatibleContainers: [
      "alert-drawer",
      "alert-dialog",
      ...GENERAL_COMPATIBLE,
    ],
    defaultDesktopContainer: "alert-dialog",
  },
  "faceted-filter": {
    ...PICKER_BASE,
    label: "FacetedFilter",
    shortLabel: "FacetFilter",
    description: "Multi-select FacetedFilter: native Popover or inline panel.",
    supportsNativePopup: true,
    installPackages: ["@systheme/faceted-filter"],
  },
  combobox: {
    ...PICKER_BASE,
    label: "Combobox",
    description: "Searchable Base UI Combobox: native popup or inline list.",
    supportsNativePopup: true,
    recommendedContainers: [
      "drawer-keyboard-shell",
      "popover",
      "drawer",
      "sheet",
      "dialog",
    ],
    installPackages: ["combobox"],
  },
  select: {
    ...PICKER_BASE,
    label: "Select",
    description: "Single-choice Select sharing framework state with Combobox.",
    supportsNativePopup: true,
    installPackages: ["select"],
  },
  calendar: {
    ...PICKER_BASE,
    label: "Calendar (Single Date)",
    shortLabel: "Calendar",
    description: "Stock Calendar single-date picker with optional staging.",
    installPackages: ["calendar"],
  },
  "calendar-range": {
    ...PICKER_BASE,
    label: "Calendar (Date Range)",
    shortLabel: "Date Range",
    description: "Stock Calendar date-range picker with optional staging.",
    installPackages: ["calendar"],
  },
  "time-picker": {
    ...PICKER_BASE,
    label: "TimePicker",
    description: "TimePicker: native Popover columns or TimePickerPanel.",
    supportsNativePopup: true,
    installPackages: ["@systheme/time-picker"],
  },
  "time-range-picker": {
    ...PICKER_BASE,
    label: "TimeRangePicker",
    shortLabel: "TimeRange",
    description: "TimeRangePicker with paired bounds & duration badge.",
    supportsNativePopup: true,
    installPackages: ["@systheme/time-range-picker"],
  },
  "date-time-picker": {
    ...PICKER_BASE,
    label: "DateTimePicker",
    shortLabel: "DateTime",
    description: "DateTimePicker pairing Calendar and TimeColumns.",
    supportsNativePopup: true,
    installPackages: ["@systheme/date-time-picker"],
  },
  "menu-list": {
    label: "MenuList",
    category: "menus-nav",
    description: "Polymorphic MenuList synced across menus and Action Sheets.",
    supportsMenuSubMode: true,
    recommendedContainers: [
      "drawer",
      "dropdown-menu",
      "context-menu",
      "menubar",
    ],
    compatibleContainers: [
      "dropdown-menu",
      "context-menu",
      "menubar",
      ...GENERAL_WITH_HOVER,
    ],
    defaultDesktopContainer: "dropdown-menu",
    installPackages: ["@systheme/menu-list"],
  },
  "nav-list": {
    label: "NavList",
    category: "menus-nav",
    description: "Polymorphic NavList synced with desktop NavigationMenu.",
    supportsNavMode: true,
    recommendedContainers: ["drawer", "sheet", "navigation-menu"],
    compatibleContainers: ["navigation-menu", ...GENERAL_WITH_HOVER],
    defaultDesktopContainer: "navigation-menu",
    installPackages: ["@systheme/nav-list"],
  },
  breadcrumb: {
    label: "Breadcrumb Trail",
    shortLabel: "Breadcrumb",
    category: "menus-nav",
    description: "Stock Breadcrumb + useBreadcrumbCollapse() overflow host.",
    supportsBreadcrumbMaxItems: true,
    recommendedContainers: ["drawer", "dropdown-menu", "inline"],
    compatibleContainers: ["dropdown-menu", ...GENERAL_COMPATIBLE],
    defaultDesktopContainer: "dropdown-menu",
    installPackages: ["breadcrumb", "@systheme/use-breadcrumb-collapse"],
  },
  "bulk-actions": {
    label: "Bulk Actions",
    category: "menus-nav",
    description: "Selectable document rows paired with Drawer or ActionBar.",
    recommendedContainers: ["drawer", "action-bar"],
    compatibleContainers: ["action-bar", ...GENERAL_COMPATIBLE],
    defaultDesktopContainer: "action-bar",
    installPackages: ["checkbox", "label"],
  },
  accordion: {
    ...INLINE_FIRST,
    label: "Accordion",
    category: "sections",
    description: "Stock Accordion synced via useAdaptiveSelection().",
    compatibleContainers: SECTION_COMPATIBLE,
    installPackages: ["accordion", "button"],
  },
  tabs: {
    ...INLINE_FIRST,
    label: "Tabs",
    category: "sections",
    description: "Stock Tabs with orientation synced via selection hook.",
    supportsTabsOrientation: true,
    compatibleContainers: SECTION_COMPATIBLE,
    installPackages: ["tabs", "button"],
  },
  "card-list": {
    ...INLINE_FIRST,
    label: "Card List",
    shortLabel: "Cards",
    category: "sections",
    description: "Stacked summary cards sharing selected project state.",
    compatibleContainers: [...SECTION_COMPATIBLE, "hover-card"],
    installPackages: ["card", "badge", "button"],
  },
  "data-table": {
    ...INLINE_FIRST,
    label: "Data Table",
    shortLabel: "Table",
    category: "sections",
    description: "Dense tabular grid sharing selected project state.",
    compatibleContainers: ["inline", "dialog", "sheet", "none"],
    installPackages: ["table", "badge", "button"],
  },
  "split-workbench": {
    ...INLINE_FIRST,
    label: "Split Workbench",
    shortLabel: "Split View",
    category: "sections",
    description: "Two-pane master/detail layout sharing selected project.",
    compatibleContainers: ["inline", "dialog", "none"],
    installPackages: ["card", "badge", "button"],
  },
  navbar: {
    ...INLINE_FIRST,
    label: "Navbar",
    category: "chrome",
    description: "Scroll-reactive sticky/floating Navbar preview.",
    compatibleContainers: ["inline", "none"],
    installPackages: ["@systheme/navbar", "badge", "button"],
  },
  "scroll-progress": {
    ...INLINE_FIRST,
    label: "ScrollProgress",
    shortLabel: "ScrollProg",
    category: "chrome",
    description: "Synchronized scroll progress bar, ring, and chapters.",
    supportsScrollProgressEdge: true,
    compatibleContainers: ["inline", "none"],
    installPackages: ["@systheme/scroll-progress"],
  },
  "by-input": {
    ...INLINE_FIRST,
    label: "ByInput (Fine / Coarse)",
    shortLabel: "ByInput",
    category: "chrome",
    description: "Branches strictly by Input Capability (fine vs coarse).",
    compatibleContainers: [
      "inline",
      "drawer",
      "sheet",
      "dialog",
      "popover",
      "none",
    ],
    installPackages: ["@systheme/by-input", "badge", "button", "kbd"],
  },
})

export const BUILDER_CONTENT_BY_ID = CONTENT_REGISTRY.byId
export const BUILDER_CONTENT_CATALOG = CONTENT_REGISTRY.catalog

export const BUILDER_EMPTY_OVERRIDE_TIERS: Readonly<
  Record<BuilderOverrideBreakpoint, BuilderOverrideTierSlot>
> = Object.freeze({
  sm: Object.freeze({}),
  md: Object.freeze({}),
  lg: Object.freeze({}),
  xl: Object.freeze({}),
  "2xl": Object.freeze({}),
})
