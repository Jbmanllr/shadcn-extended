// Shared layout classes for Studio previews and emitted recipes.
const surfaceClasses = {
  // The overlay restores the scroll offset across a change of surface.
  projectForm:
    "-mx-1 flex max-h-[45dvh] min-h-0 flex-col gap-3 scroll-py-1 overflow-y-auto overscroll-contain p-1 [overflow-anchor:none]",
  tabsRoot: "group/tabs flex gap-2 data-horizontal:flex-col",
  tabsHorizontal: "w-full group-data-horizontal/tabs:h-auto",
  tabsVertical: "min-w-24",
  tab: "min-h-11 min-w-0 wrap-anywhere whitespace-normal",
  comboboxInput: "min-h-11 w-full [&_input]:min-h-11",
  comboboxList: "min-h-0 max-h-[min(14.25rem,45dvh)]",
} as const

export interface SelectableDoc {
  readonly id: string
  readonly name: string
  readonly owner: string
}

export const SELECTABLE_DOCS: readonly SelectableDoc[] = Object.freeze([
  { id: "doc-1", name: "Q4 Launch Plan", owner: "Ada" },
  { id: "doc-2", name: "Design Tokens Spec", owner: "Grace" },
  { id: "doc-3", name: "Accessibility Audit", owner: "Linus" },
])

export interface StudioBreadcrumbSegment {
  readonly id: string
  readonly label: string
  readonly href: string
}

export const STUDIO_BREADCRUMB_ITEMS: readonly StudioBreadcrumbSegment[] =
  Object.freeze([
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
  ])

export interface DrilldownToggleSpec {
  readonly codegenKey: "push" | "quiet" | "twoFactor"
  readonly liveKey: "pushEnabled" | "quietEnabled" | "twoFactorEnabled"
  readonly liveInputId: string
  readonly label: string
}

export interface DrilldownViewSpec {
  readonly id: "notifications" | "quiet-hours" | "security" | "two-factor"
  readonly title: string
  readonly description: string
  readonly backLabel: string
  readonly toggle?: DrilldownToggleSpec | undefined
  readonly trigger?:
    | {
        readonly to: "quiet-hours" | "two-factor"
        readonly label: string
      }
    | undefined
}

/**
 * Single source of truth for payload copy, labels, ARIA attributes, and shared
 * layout classes consumed by both live Studio payloads and emitted recipes.
 */
export const PROJECT_FORM_SPEC = Object.freeze({
  scrollAttr: "project",
  className: surfaceClasses.projectForm,
  fields: Object.freeze([
    { suffix: "-name", label: "Project name", name: "projectName" },
    { suffix: "-role", label: "Owner role", name: "projectRole" },
  ] as const),
  idleHint: "Press Enter to save changes.",
  saveLabel: "Save changes",
  resetLabel: "Reset",
  inlineTitle: "Inline workspace settings",
})

export const DRILLDOWN_SPEC = Object.freeze({
  rootTriggers: Object.freeze([
    { to: "notifications", label: "Notifications" },
    { to: "security", label: "Security" },
  ] as const),
  views: Object.freeze([
    {
      id: "notifications",
      title: "Notifications",
      description: "Configure alert channels.",
      backLabel: "Edit project",
      toggle: {
        codegenKey: "push",
        liveKey: "pushEnabled",
        liveInputId: "adaptive-builder-push-alerts",
        label: "Push alerts",
      },
      trigger: { to: "quiet-hours", label: "Quiet hours" },
    },
    {
      id: "quiet-hours",
      title: "Quiet hours",
      description: "Silence non-urgent alerts overnight.",
      backLabel: "Notifications",
      toggle: {
        codegenKey: "quiet",
        liveKey: "quietEnabled",
        liveInputId: "adaptive-builder-quiet-hours",
        label: "Mute after 22:00",
      },
    },
    {
      id: "security",
      title: "Security",
      description: "Workspace authentication policies.",
      backLabel: "Edit project",
      trigger: { to: "two-factor", label: "Two-factor authentication" },
    },
    {
      id: "two-factor",
      title: "Two-factor auth",
      description: "Require TOTP codes for maintainers.",
      backLabel: "Security",
      toggle: {
        codegenKey: "twoFactor",
        liveKey: "twoFactorEnabled",
        liveInputId: "adaptive-builder-2fa",
        label: "Enforce 2FA",
      },
    },
  ] satisfies readonly DrilldownViewSpec[]),
})

export const COMMAND_PANEL_SPEC = Object.freeze({
  inputFocusKey: "command-search",
  inputAriaLabel: "Search workspace commands",
  inputPlaceholder: "Search workspace commands...",
  listClassName: "max-h-44",
  emptyText: "No matching command.",
})

export const FACETED_FILTER_SPEC = Object.freeze({
  title: "Status",
  searchFocusKey: "status-search",
  searchPlaceholder: "Filter status…",
  emptyText: "No matching status.",
  popupContentClassName: "w-64",
})

export const FRAMEWORK_PICKER_SPEC = Object.freeze({
  ariaLabel: "Target framework",
  focusKey: "framework",
  searchPlaceholder: "Search frameworks…",
  emptyText: "No frameworks found.",
  emptyClassName: "flex empty:hidden",
  selectPlaceholder: "Choose framework",
  inlineInputClassName: "w-full",
  panelInputClassName: surfaceClasses.comboboxInput,
  inlineListClassName: "max-h-40",
  panelListClassName: surfaceClasses.comboboxList,
  panelItemClassName: "min-h-11",
  inlineRadioLabelClassName: "cursor-pointer",
  panelRadioLabelClassName: "min-h-11 w-full cursor-pointer",
})

export const TEMPORAL_FIELD_SPECS = Object.freeze({
  dateFieldAriaLabel: "Date",
  timeFieldAriaLabel: "Time",
  dateRangeStartAriaLabel: "Check-in",
  dateRangeEndAriaLabel: "Check-out",
  timePickerFieldAriaLabel: "Meeting time",
  timePickerSlotsAriaLabel: "Available times",
  timePickerSlotsClassName: "grid-cols-3",
  timeRangeTriggerPlaceholder: "Pick range",
  timeRangeBounds: Object.freeze([
    {
      bound: "start",
      fieldAriaLabel: "Start time",
      slotsAriaLabel: "Start options",
    },
    {
      bound: "end",
      fieldAriaLabel: "End time",
      slotsAriaLabel: "End options",
    },
  ] as const),
  timeRangeSlotsClassName: "max-h-36 grid-cols-3",
  dateTimeFieldAriaLabel: "Meeting time",
  dateTimeSlotsAriaLabel: "Available times",
})

export const BULK_ACTIONS_SPEC = Object.freeze({
  overlayGridClassName:
    "grid grid-cols-2 gap-2 *:min-h-11 @max-[15rem]:grid-cols-1 @min-[31rem]:grid-cols-4",
  clearLabel: "Clear",
  selectAllLabel: "Select all",
  clearAllLabel: "Clear all",
  actions: Object.freeze([
    { label: "Archive", result: "Archived", variant: "outline" },
    { label: "Export", result: "Exported", variant: "outline" },
    { label: "Delete", result: "Deleted", variant: "destructive" },
  ] as const),
})

export const SECTION_VIEWS_SPEC = Object.freeze({
  panelTargetClassName: "min-h-11",
  tabsRootClassName: surfaceClasses.tabsRoot,
  tabsHorizontalClassName: surfaceClasses.tabsHorizontal,
  tabsVerticalClassName: surfaceClasses.tabsVertical,
  tabClassName: surfaceClasses.tab,
  advanceLabel: Object.freeze({
    accordion: "Next section",
    tabs: "Next tab",
  }),
})

export const PROJECT_VIEWS_SPEC = Object.freeze({
  tableHeaders: Object.freeze([
    "Project",
    "Owner",
    "Status",
    "Updated",
  ] as const),
  overlayCellClassName: "@max-[26rem]:whitespace-normal",
  overlayActionClassName:
    "min-h-11 @max-[26rem]:h-auto @max-[26rem]:whitespace-normal",
  splitGridClassName: "grid w-full grid-cols-1 gap-3 @min-[32rem]:grid-cols-12",
})

export const BY_INPUT_SPEC = Object.freeze({
  fineActionLabel: "Save draft",
  coarseActionLabel: "Tap to save draft",
  coarseButtonClassName: "min-h-11 w-full",
})

export const SCROLL_PROGRESS_SPEC = Object.freeze({
  regionAriaLabel: "Scrollable studio reading preview",
  regionClassName: "relative h-48 overflow-y-auto",
})
