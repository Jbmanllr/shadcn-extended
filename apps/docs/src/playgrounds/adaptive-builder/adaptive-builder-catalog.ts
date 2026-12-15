import type { StudioPresetId } from "../../lib/studio-presets"
import type { Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"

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

export const INITIAL_PROJECT = {
  projectName: "shadcn-extended Studio",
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
    id: "shadcn-extended-core",
    name: "shadcn-extended Core",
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

export const STATUS_OPTIONS = [
  { value: "backlog", label: "Backlog", count: 14 },
  { value: "todo", label: "Todo", count: 9 },
  { value: "in-progress", label: "In Progress", count: 6 },
  { value: "done", label: "Done", count: 23 },
]

export const FRAMEWORK_OPTIONS: readonly string[] = [
  "React Router",
  "Next.js",
  "TanStack Start",
  "Astro",
  "Vite SPA",
] as const

export type BuilderOverrideBreakpoint = Exclude<Breakpoint, "base">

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

export const BUILDER_CONTENT_CATEGORIES = [
  { id: "flows", label: "Overlays & Flows" },
  { id: "pickers", label: "Pickers & Filters" },
  { id: "menus-nav", label: "Menus & Navigation" },
  { id: "sections", label: "Sections & Views" },
  { id: "chrome", label: "Page Chrome & Input" },
] as const
export type BuilderContentCategory =
  (typeof BUILDER_CONTENT_CATEGORIES)[number]["id"]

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
  | "date-field"
  | "time-field"
  | "date-picker"
  | "date-range-picker"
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

export const SECONDARY_MENUS = [
  { id: "edit", label: "Edit", items: ["Undo", "Redo"] },
  { id: "view", label: "View", items: ["Zoom in", "Reset zoom"] },
] as const

export type StagedStateKey =
  | "faceted-filter"
  | "framework"
  | "calendar"
  | "calendar-range"
  | "date-picker"
  | "date-range-picker"
  | "time-picker"
  | "time-range-picker"
  | "date-time-picker"

export const CONTENT_STATE_KEY: Readonly<
  Partial<Record<BuilderContentId, StagedStateKey>>
> = Object.freeze({
  "faceted-filter": "faceted-filter",
  combobox: "framework",
  select: "framework",
  calendar: "calendar",
  "calendar-range": "calendar-range",
  "date-field": "date-picker",
  "time-field": "time-picker",
  "date-picker": "date-picker",
  "date-range-picker": "date-range-picker",
  "time-picker": "time-picker",
  "time-range-picker": "time-range-picker",
  "date-time-picker": "date-time-picker",
})

export const STUDIO_SEEDS = Object.freeze({
  "faceted-filter": Object.freeze(["todo"] as readonly string[]),
  framework: "React Router",
  calendar: "2026-06-15T12:00:00.000Z",
  "calendar-range": Object.freeze({
    from: "2026-06-15T12:00:00.000Z",
    to: "2026-06-19T12:00:00.000Z",
  }),
  "date-picker": [2026, 6, 15] as const,
  "date-range-picker": Object.freeze({
    start: [2026, 6, 15] as const,
    end: [2026, 6, 19] as const,
  }),
  "time-picker": [9, 30] as const,
  "time-range-picker": Object.freeze({
    start: [9] as const,
    end: [10, 30] as const,
  }),
  "date-time-picker": "2026-06-15T10:30[America/New_York]",
} satisfies Record<StagedStateKey, unknown>)

export type BuilderPopoverAlign = "start" | "center" | "end"
export type BuilderTabsOrientation = "horizontal" | "vertical"
export type BuilderMenuSubMode = "drilldown" | "nested-drawer"
export type BuilderNavMode = "accordion" | "drilldown" | "nested-drawer"
export type BuilderActionBarPosition = "bottom" | "top"
export type BuilderActionBarAnchor = "center" | "start" | "end"

interface SurfaceSettings {
  readonly edge: EdgeDirection | undefined
  readonly align: BuilderPopoverAlign | undefined
  readonly showSwipeHandle: boolean | undefined
  readonly showCloseButton: boolean | undefined
  readonly showFooterClose: boolean | undefined
  readonly actionBarPosition: BuilderActionBarPosition | undefined
  readonly actionBarAnchor: BuilderActionBarAnchor | undefined
}

/** Only inapplicable settings are undefined after resolution. */
export interface EffectiveSurfaceSettings extends SurfaceSettings {
  readonly id: BuilderContainerId
}

export interface BuilderContainerAssignment extends Partial<SurfaceSettings> {
  readonly id: BuilderContainerId
  /** Per-container Selection Commit policy (applies when resolved Content supports staging). */
  readonly staged?: boolean | undefined
}

export function isPanel({ id }: BuilderContainerAssignment) {
  return id === "drawer" || id === "drawer-keyboard-shell" || id === "sheet"
}

// A layout is a single choice. Its presentations are part of the recipe.
export const STUDIO_LAYOUTS = {
  "accordion-tabs": { base: "accordion", md: "tabs" },
  "cards-table-split": {
    base: "card-list",
    md: "data-table",
    xl: "split-workbench",
  },
  "navbar-scroll-progress": { base: "navbar", lg: "scroll-progress" },
} as const satisfies Partial<
  Record<
    StudioPresetId,
    { base: BuilderContentId } & Partial<Record<Breakpoint, BuilderContentId>>
  >
>

export type StudioLayoutId = keyof typeof STUDIO_LAYOUTS
export type StudioContentId = BuilderContentId | StudioLayoutId

export interface BuilderContentAssignment<
  T extends StudioContentId = BuilderContentId,
> {
  readonly id: T
  readonly orientation?: BuilderTabsOrientation | undefined
  readonly menuSubMode?: BuilderMenuSubMode | undefined
  readonly navMode?: BuilderNavMode | undefined
  readonly scrollProgressEdge?: EdgeDirection | undefined
  readonly breadcrumbMaxItems?: number | undefined
}

export interface AdaptiveBuilderConfig {
  readonly overflowWidth?: number
  readonly content: BuilderContentAssignment<StudioContentId>
  readonly surfaces: { readonly base: BuilderContainerAssignment } & Partial<
    Readonly<Record<BuilderOverrideBreakpoint, BuilderContainerAssignment>>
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
  /** A setting is available on this Surface exactly when it has a default. */
  readonly defaults: Partial<SurfaceSettings>
  readonly hasPresentationSettings: boolean
  readonly supportsStaged: boolean
  readonly canonicalContent: BuilderContentId
}

export interface BuilderContentOverlayCopy {
  readonly triggerLabel: string
  readonly title: string
  readonly description: string
}

export interface BuilderContentMeta {
  readonly id: BuilderContentId
  readonly label: string
  readonly shortLabel: string
  readonly category: BuilderContentCategory
  readonly description: string
  readonly overlay: BuilderContentOverlayCopy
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
}

export interface AdaptiveBuilderPreset {
  readonly id: StudioPresetId
  readonly label: string
  readonly surface: string
  readonly summary: string
  readonly config: AdaptiveBuilderConfig
}

export interface ResolvedBuilderAxis<T> {
  readonly value: T
  readonly sourceBreakpoint: Breakpoint
  readonly isExplicit: boolean
}

export interface EffectiveBuilderPair {
  readonly container: EffectiveSurfaceSettings
  readonly customized: boolean
  readonly content: BuilderContentAssignment
  /** Resolved staged flag: explicit `container.staged` when both axes support staging, else `false`. */
  readonly staged: boolean
  /** True when `(popover, picker)` renders the Content's Native Surface popup directly. */
  readonly usesNativePopup: boolean
}

export interface ResolvedBuilderTier {
  readonly breakpoint: Breakpoint
  readonly container: ResolvedBuilderAxis<BuilderContainerAssignment>
  /** The surface, content or one of its settings changes here. */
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
}

type ContainerOptionalKey =
  "shortLabel" | "isOverlay" | "usesOverlayHook" | "defaults" | "supportsStaged"

type ContainerSpec = Omit<
  BuilderContainerMeta,
  "id" | "hasPresentationSettings" | ContainerOptionalKey
> &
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
      defaults: {},
      hasPresentationSettings: spec.defaults !== undefined,
      supportsStaged: false,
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
  defaults: {
    edge: "bottom",
    showSwipeHandle: true,
    showCloseButton: false,
    showFooterClose: true,
  } as const,
  supportsStaged: true,
}

const CONTAINER_REGISTRY = buildContainerCatalog({
  drawer: {
    ...DRAWER_SHARED,
    label: "Drawer",
    description: "Swipeable stock Drawer anchored to any Edge Direction.",
  },
  "drawer-keyboard-shell": {
    ...DRAWER_SHARED,
    label: "Drawer + KeyboardShell",
    shortLabel: "Drawer (KB)",
    description: "Virtual-keyboard safe Drawer wrapping DrawerKeyboardShell.",
    canonicalContent: "command-panel",
  },
  sheet: {
    ...OVERLAY_BASE,
    label: "Sheet",
    description: "Edge-anchored stock Sheet without swipe-to-dismiss gestures.",
    defaults: { edge: "right", showCloseButton: true, showFooterClose: true },
    supportsStaged: true,
  },
  dialog: {
    ...OVERLAY_BASE,
    label: "Dialog",
    description: "Centered stock modal Dialog.",
    defaults: { showCloseButton: true, showFooterClose: true },
    supportsStaged: true,
  },
  popover: {
    ...OVERLAY_BASE,
    label: "Popover",
    description:
      "Trigger-anchored Popover—or Native Surface popup for pickers.",
    defaults: { edge: "bottom", align: "start", showFooterClose: true },
    supportsStaged: true,
  },
  "hover-card": {
    ...OVERLAY_BASE,
    label: "HoverCard",
    description: "Pointer-hover preview card using stock HoverCard.",
    defaults: { edge: "bottom", align: "start" },
  },
  "alert-drawer": {
    label: "AlertDrawer",
    category: "specialized",
    description: "Non-dismissible alert Drawer with Cancel-first focus.",
    isOverlay: true,
    usesOverlayHook: true,
    defaults: { edge: "bottom" },
    canonicalContent: "alert-confirm",
  },
  "alert-dialog": {
    label: "AlertDialog",
    category: "specialized",
    description: "Non-dismissible stock confirmation modal.",
    isOverlay: true,
    usesOverlayHook: true,
    canonicalContent: "alert-confirm",
  },
  "dropdown-menu": {
    label: "DropdownMenu",
    shortLabel: "Dropdown",
    category: "specialized",
    description: "Stock DropdownMenu hosting MenuList or collapsed crumbs.",
    isOverlay: true,
    usesOverlayHook: true,
    canonicalContent: "menu-list",
  },
  "context-menu": {
    label: "ContextMenu",
    category: "specialized",
    description: "Right-click stock ContextMenu sharing MenuList items.",
    isOverlay: true,
    canonicalContent: "menu-list",
  },
  menubar: {
    label: "Menubar",
    category: "specialized",
    description: "Desktop Menubar (File, Edit, View) sharing MenuList items.",
    canonicalContent: "menu-list",
  },
  "navigation-menu": {
    label: "NavigationMenu",
    shortLabel: "NavMenu",
    category: "specialized",
    description: "Stock NavigationMenu sharing NavSection & NavLink items.",
    canonicalContent: "nav-list",
  },
  "action-bar": {
    label: "ActionBar",
    category: "specialized",
    description: "Floating selection toolbar with top/bottom & anchor layout.",
    defaults: { actionBarPosition: "bottom", actionBarAnchor: "center" },
    canonicalContent: "bulk-actions",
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

type ContentSpec = Omit<
  BuilderContentMeta,
  "id" | "overlay" | ContentOptionalKey
> &
  Partial<Pick<BuilderContentMeta, ContentOptionalKey>> & {
    readonly triggerLabel: string
    readonly title?: string
  }

function buildContentCatalog(
  entries: Readonly<Record<BuilderContentId, ContentSpec>>,
): {
  readonly byId: Readonly<Record<BuilderContentId, BuilderContentMeta>>
  readonly catalog: readonly BuilderContentMeta[]
} {
  const byId = {} as Record<BuilderContentId, BuilderContentMeta>
  const catalog: BuilderContentMeta[] = []
  for (const id of Object.keys(entries) as BuilderContentId[]) {
    const { triggerLabel, title, ...spec } = entries[id]
    const meta: BuilderContentMeta = Object.freeze({
      supportsStaged: false,
      supportsNativePopup: false,
      supportsTabsOrientation: false,
      supportsMenuSubMode: false,
      supportsNavMode: false,
      supportsScrollProgressEdge: false,
      supportsBreadcrumbMaxItems: false,
      ...spec,
      id,
      shortLabel: spec.shortLabel ?? spec.label,
      overlay: Object.freeze({
        triggerLabel,
        title: title ?? triggerLabel,
        description: spec.description,
      }),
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
    label: "Project Form",
    shortLabel: "Form",
    category: "flows",
    triggerLabel: "Edit project",
    description: "Update the project name and your role.",
    recommendedContainers: FLOW_RECOMMENDED,
    compatibleContainers: GENERAL_WITH_HOVER,
    defaultDesktopContainer: "dialog",
  },
  drilldown: {
    label: "Drilldown (3-Level Stack)",
    shortLabel: "Drilldown",
    category: "flows",
    triggerLabel: "Workspace settings",
    description: "Drilldown stack persists across breakpoints.",
    recommendedContainers: FLOW_RECOMMENDED,
    compatibleContainers: GENERAL_COMPATIBLE,
    defaultDesktopContainer: "dialog",
  },
  "command-panel": {
    label: "CommandPanel",
    category: "flows",
    triggerLabel: "Command palette",
    description: "Search workspace actions.",
    recommendedContainers: [
      "drawer-keyboard-shell",
      "dialog",
      "drawer",
      "sheet",
      "popover",
    ],
    compatibleContainers: GENERAL_COMPATIBLE,
    defaultDesktopContainer: "dialog",
  },
  "alert-confirm": {
    label: "Destructive Confirmation",
    shortLabel: "Confirmation",
    category: "flows",
    triggerLabel: "Delete project",
    title: "Delete project?",
    description: "This action cannot be undone.",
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
    triggerLabel: "Filter status",
    description: "Choose matching statuses.",
    supportsNativePopup: true,
  },
  combobox: {
    ...PICKER_BASE,
    label: "Combobox",
    triggerLabel: "Select framework",
    description: "Search and select a framework.",
    supportsNativePopup: true,
    recommendedContainers: [
      "drawer-keyboard-shell",
      "popover",
      "drawer",
      "sheet",
      "dialog",
    ],
  },
  select: {
    ...PICKER_BASE,
    label: "Select",
    triggerLabel: "Choose framework",
    description: "Pick one framework.",
    supportsNativePopup: true,
  },
  calendar: {
    ...PICKER_BASE,
    label: "Calendar (Single Date)",
    shortLabel: "Calendar",
    triggerLabel: "Pick a date",
    description: "Choose a calendar date.",
  },
  "calendar-range": {
    ...PICKER_BASE,
    label: "Calendar (Date Range)",
    shortLabel: "Date Range",
    triggerLabel: "Pick date range",
    description: "Choose start and end dates.",
  },
  "date-field": {
    ...PICKER_BASE,
    label: "DateField",
    triggerLabel: "Enter a date",
    description: "Use the arrow keys to edit each segment.",
  },
  "time-field": {
    ...PICKER_BASE,
    label: "TimeField",
    triggerLabel: "Enter a time",
    description: "Use the arrow keys to edit each segment.",
  },
  "date-picker": {
    ...PICKER_BASE,
    label: "DatePicker",
    triggerLabel: "Pick a date",
    title: "Choose a date",
    description: "Select a value.",
    supportsNativePopup: true,
  },
  "date-range-picker": {
    ...PICKER_BASE,
    label: "DateRangePicker",
    shortLabel: "DateRange",
    triggerLabel: "Pick a date range",
    title: "Choose a stay",
    description: "Select a value.",
    supportsNativePopup: true,
  },
  "time-picker": {
    ...PICKER_BASE,
    label: "TimePicker",
    triggerLabel: "Pick time",
    title: "Meeting time",
    description: "Select a value.",
    supportsNativePopup: true,
  },
  "time-range-picker": {
    ...PICKER_BASE,
    label: "TimeRangePicker",
    shortLabel: "TimeRange",
    triggerLabel: "Pick time range",
    title: "Focus block",
    description: "Select a start and end time.",
    supportsNativePopup: true,
  },
  "date-time-picker": {
    ...PICKER_BASE,
    label: "DateTimePicker",
    shortLabel: "DateTime",
    triggerLabel: "Pick date & time",
    title: "Schedule event",
    description: "Select a value.",
    supportsNativePopup: true,
  },
  "menu-list": {
    label: "MenuList",
    category: "menus-nav",
    triggerLabel: "Document actions",
    description: "Choose a document action.",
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
  },
  "nav-list": {
    label: "NavList",
    category: "menus-nav",
    triggerLabel: "Navigation menu",
    title: "Workspace navigation",
    description: "Browse sections.",
    supportsNavMode: true,
    recommendedContainers: ["drawer", "sheet", "navigation-menu"],
    compatibleContainers: ["navigation-menu", ...GENERAL_WITH_HOVER],
    defaultDesktopContainer: "navigation-menu",
  },
  breadcrumb: {
    label: "Breadcrumb Trail",
    shortLabel: "Breadcrumb",
    category: "menus-nav",
    triggerLabel: "Show collapsed breadcrumbs",
    title: "Navigate to",
    description: "Choose a collapsed breadcrumb level.",
    supportsBreadcrumbMaxItems: true,
    recommendedContainers: ["drawer", "dropdown-menu", "inline"],
    compatibleContainers: ["dropdown-menu", ...GENERAL_COMPATIBLE],
    defaultDesktopContainer: "dropdown-menu",
  },
  "bulk-actions": {
    label: "Bulk Actions",
    category: "menus-nav",
    triggerLabel: "Bulk actions",
    description: "Act on the selected documents.",
    recommendedContainers: ["drawer", "action-bar"],
    compatibleContainers: ["action-bar", ...GENERAL_COMPATIBLE],
    defaultDesktopContainer: "action-bar",
  },
  accordion: {
    ...INLINE_FIRST,
    label: "Accordion",
    category: "sections",
    triggerLabel: "Workspace sections",
    description: "Switch between workspace sections.",
    compatibleContainers: SECTION_COMPATIBLE,
  },
  tabs: {
    ...INLINE_FIRST,
    label: "Tabs",
    category: "sections",
    triggerLabel: "Workspace tabs",
    description: "Switch between workspace tabs.",
    supportsTabsOrientation: true,
    compatibleContainers: SECTION_COMPATIBLE,
  },
  "card-list": {
    ...INLINE_FIRST,
    label: "Card List",
    shortLabel: "Cards",
    category: "sections",
    triggerLabel: "View projects",
    title: "Projects",
    description: "Select a workspace project.",
    compatibleContainers: [...SECTION_COMPATIBLE, "hover-card"],
  },
  "data-table": {
    ...INLINE_FIRST,
    label: "Data Table",
    shortLabel: "Table",
    category: "sections",
    triggerLabel: "Project table",
    title: "Projects table",
    description: "Select a workspace project.",
    compatibleContainers: ["inline", "dialog", "sheet", "none"],
  },
  "split-workbench": {
    ...INLINE_FIRST,
    label: "Split Workbench",
    shortLabel: "Split View",
    category: "sections",
    triggerLabel: "Project workbench",
    title: "Split workbench",
    description: "Inspect and update the selected project.",
    compatibleContainers: ["inline", "dialog", "none"],
  },
  navbar: {
    ...INLINE_FIRST,
    label: "Navbar",
    category: "chrome",
    triggerLabel: "Navbar preview",
    description: "Scroll to inspect the sticky navigation bar.",
    compatibleContainers: ["inline", "none"],
  },
  "scroll-progress": {
    ...INLINE_FIRST,
    label: "ScrollProgress",
    shortLabel: "ScrollProg",
    category: "chrome",
    triggerLabel: "Scroll progress",
    description: "Scroll to inspect reading progress.",
    supportsScrollProgressEdge: true,
    compatibleContainers: ["inline", "none"],
  },
  "by-input": {
    ...INLINE_FIRST,
    label: "ByInput (Fine / Coarse)",
    shortLabel: "ByInput",
    category: "chrome",
    triggerLabel: "Input controls",
    title: "Input capability",
    description: "Branch controls by pointer capability.",
    compatibleContainers: [
      "inline",
      "drawer",
      "sheet",
      "dialog",
      "popover",
      "none",
    ],
  },
})

export const BUILDER_CONTENT_BY_ID = CONTENT_REGISTRY.byId
export const BUILDER_CONTENT_CATALOG = CONTENT_REGISTRY.catalog
