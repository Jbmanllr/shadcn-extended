export const studioPresetNames = {
  "drawer-right-dialog": "Edit a project",
  "drawer-dialog": "Edit a project in two sizes",
  "drawer-sheet-dialog": "Edit a project with a Sheet",
  "drilldown-drawer-sheet-dialog": "Explore workspace settings",
  "drawer-popover": "Quick-edit a project",
  "accordion-tabs": "Browse workspace sections",
  "cards-table-split": "Compare projects",
  "alert-drawer-dialog": "Confirm project deletion",
  "menu-list-dropdown": "Share a document",
  "menu-list-context": "Open document actions",
  "menu-list-menubar": "Adjust the document view",
  "navigation-menu-overflow": "Browse overflow links",
  "breadcrumb-overflow": "Reveal parent folders",
  "nav-list-navigation": "Browse a product site",
  "action-bar-drawer": "Manage selected documents",
  "navbar-scroll-progress": "Track reading progress",
  "breadcrumb-collapse": "Open hidden breadcrumbs",
  "command-palette": "Find a command",
  "date-picker-staged": "Choose a date",
  "date-field": "Enter a date",
  "time-field": "Enter a time",
  "date-picker": "Pick a calendar date",
  "date-range-picker": "Choose a stay",
  "date-time-picker": "Schedule a meeting",
  "time-picker": "Pick a time",
  "time-range-picker": "Book a focus block",
  "faceted-filter-staged": "Filter by status",
  "combobox-inline-popup": "Find a framework",
  "by-input-capability": "Adapt to the pointer",
} as const
export type StudioPresetId = keyof typeof studioPresetNames

export const defaultStudioPreset: StudioPresetId = "drawer-right-dialog"

export function isStudioPresetId(value: string): value is StudioPresetId {
  return Object.hasOwn(studioPresetNames, value)
}
