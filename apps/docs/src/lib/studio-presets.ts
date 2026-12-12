export const studioPresetNames = {
  "drawer-dialog": "Drawer → Dialog",
  "drawer-sheet-dialog": "Drawer → Sheet → Dialog",
  "drilldown-drawer-sheet-dialog": "Drilldown (Drawer → Sheet → Dialog)",
  "drawer-popover": "Drawer → Popover",
  "accordion-tabs": "Accordion → Tabs",
  "cards-table-split": "Cards → Table → Split",
  "alert-drawer-dialog": "Alert Drawer → Alert Dialog",
  "menu-list-dropdown": "Menu List → Dropdown Menu",
  "menu-list-context": "Menu List → Context Menu",
  "menu-list-menubar": "Menu List → Menubar",
  "navigation-menu-overflow": "Navigation Menu overflow",
  "breadcrumb-overflow": "Breadcrumb overflow by width",
  "nav-list-navigation": "Nav List → Navigation Menu",
  "action-bar-drawer": "Drawer → Action Bar",
  "navbar-scroll-progress": "Navbar → Scroll Progress",
  "breadcrumb-collapse": "Breadcrumb Collapse (Drawer → Dropdown Menu)",
  "command-palette": "Command Palette (Drawer → Dialog)",
  "date-picker-staged": "Date Picker",
  "date-time-picker": "Date & Time Picker",
  "time-picker": "Time Picker",
  "time-range-picker": "Time Range Picker",
  "faceted-filter-staged": "Faceted Filter",
  "combobox-inline-popup": "Combobox Inline → Popup",
  "by-input-capability": "Pointer type",
} as const
export type StudioPresetId = keyof typeof studioPresetNames

export const defaultStudioPreset: StudioPresetId = "drawer-sheet-dialog"

export function isStudioPresetId(value: string): value is StudioPresetId {
  return Object.hasOwn(studioPresetNames, value)
}
