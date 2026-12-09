import fs from "node:fs"
import path from "node:path"

import {
  ALLOWED_REACT_PACKAGES,
  extractImportSpecifiers,
  FORBIDDEN_PACKAGES,
  isPackageMatch,
  normalizeRegistryDependencyName,
  toPosixPath,
} from "./registry-scan.mjs"

export const ICON_LIBRARY_PACKAGES = Object.freeze([
  "lucide-react",
  "@tabler/icons-react",
  "hugeicons-react",
  "@hugeicons/react",
  "@hugeicons/core-free-icons",
  "@phosphor-icons/react",
  "react-icons",
  "remixicon",
  "@remixicon/react",
  "@heroicons/react",
])

const DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS = Object.freeze([
  "sheet",
  "sheet-surface",
  "action-sheet-sheet-surface",
  "sheet-filters-surface",
  "responsive-overlay",
  "responsive-picker-shell",
])

const OPT_IN_FACET_HOOK_FORBIDDEN_REGISTRY_DEPS = [
  "faceted-filter",
  "systheme-faceted-filter",
  "responsive-overlay",
  "systheme-popover",
  "systheme-dialog",
  "systheme-sheet",
  "responsive-action-sheet",
  "responsive-picker-frame",
  "selection-commit",
  "selection-commit-core",
  "responsive-filters-context",
  "systheme-filters",
  "responsive-engine",
  "media-query-store",
  "input-capability-context",
  "use-responsive-surface",
  "use-input-capability",
  "drawer",
  "sheet",
  "popover",
  "dialog",
]

const OPT_IN_FACET_HOOK_FORBIDDEN_PACKAGES = [
  "@base-ui/react",
  ...ICON_LIBRARY_PACKAGES,
  "@tanstack/",
  "swr",
  "cn",
  ...FORBIDDEN_PACKAGES,
]

export const TIER1_CAPABILITY_ISOLATION_RULES = {
  "runtime-primitives": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
  },
  "dom-utils": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
  },
  "roving-core": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
  },
  "responsive-config": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
  },
  "input-capability-context": {
    allowedTransitiveRegistryDeps: ["responsive-config"],
    forbidAllNonReactPackages: true,
  },
  "media-query-store": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "react-utils": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "responsive-engine": {
    allowedTransitiveRegistryDeps: ["responsive-config", "runtime-primitives"],
    forbidAllNonReactPackages: true,
  },
  "use-input-capability": {
    allowedTransitiveRegistryDeps: [
      "responsive-config",
      "input-capability-context",
      "media-query-store",
    ],
    forbidAllNonReactPackages: true,
  },
  "use-responsive-surface": {
    allowedTransitiveRegistryDeps: [
      "responsive-config",
      "input-capability-context",
      "media-query-store",
      "responsive-engine",
      "runtime-primitives",
    ],
    forbidAllNonReactPackages: true,
  },
  adaptive: {
    allowedTransitiveRegistryDeps: [
      "use-responsive-surface",
      "responsive-config",
      "input-capability-context",
      "media-query-store",
      "responsive-engine",
      "runtime-primitives",
    ],
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-overlay",
      "drawer",
      "sheet",
      "dialog",
      "popover",
    ],
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbidAllNonReactPackages: true,
  },
  "by-input": {
    allowedTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-config",
      "input-capability-context",
      "media-query-store",
    ],
    forbiddenTransitiveRegistryDeps: [
      "responsive-engine",
      "use-responsive-surface",
      "responsive-overlay",
      "drawer",
      "sheet",
      "dialog",
      "popover",
    ],
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbidAllNonReactPackages: true,
  },
  "adaptive-handle": {
    allowedTransitiveRegistryDeps: ["runtime-primitives"],
    forbiddenTransitiveRegistryTypes: ["registry:ui", "registry:hook"],
    forbidAllNonReactPackages: true,
  },
  "overlay-surface-contract": {
    allowedTransitiveRegistryDeps: [
      "responsive-config",
      "responsive-engine",
      "runtime-primitives",
    ],
    forbiddenTransitiveRegistryTypes: ["registry:ui", "registry:hook"],
    forbidAllNonReactPackages: true,
  },
  "use-adaptive-overlay": {
    allowedTransitiveRegistryDeps: [
      "overlay-surface-contract",
      "react-utils",
      "runtime-primitives",
      "responsive-config",
      "input-capability-context",
      "media-query-store",
      "responsive-engine",
      "use-responsive-surface",
    ],
    forbiddenTransitiveRegistryDeps: [
      "adaptive-handle",
      "use-input-capability",
      "responsive-overlay",
      "drawer",
      "sheet",
      "dialog",
      "popover",
    ],
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbidAllNonReactPackages: true,
  },
  "use-adaptive-selection": {
    allowedTransitiveRegistryDeps: ["react-utils"],
    forbiddenTransitiveRegistryDeps: [
      "adaptive-handle",
      "responsive-engine",
      "use-responsive-surface",
      "use-input-capability",
      "responsive-overlay",
      "tabs",
      "accordion",
    ],
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbidAllNonReactPackages: true,
  },
  "use-overlay-outside-dismiss": {
    allowedTransitiveRegistryDeps: ["react-utils"],
    forbiddenTransitiveRegistryDeps: [
      "adaptive-handle",
      "responsive-engine",
      "use-responsive-surface",
      "use-input-capability",
      "responsive-overlay",
      "dialog",
      "drawer",
      "sheet",
    ],
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbidAllNonReactPackages: true,
  },
  "drawer-keyboard-shell": {
    allowedTransitiveRegistryDeps: ["drawer", "runtime-primitives"],
    forbiddenTransitiveRegistryDeps: [
      "sheet",
      "dialog",
      "popover",
      "alert-dialog",
      "sheet-surface",
      "dialog-surface",
      "popover-surface",
      "responsive-overlay",
      "responsive-engine",
      "use-responsive-surface",
      "use-input-capability",
      "adaptive-handle",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "alert-drawer": {
    allowedTransitiveRegistryDeps: [
      "button",
      "drawer",
      "drawer-keyboard-shell",
      "react-utils",
      "runtime-primitives",
    ],
    forbiddenTransitiveRegistryDeps: [
      "sheet",
      "dialog",
      "popover",
      "alert-dialog",
      "sheet-surface",
      "dialog-surface",
      "popover-surface",
      "responsive-overlay",
      "responsive-engine",
      "use-responsive-surface",
      "use-input-capability",
      "adaptive-handle",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "drawer-surface": {
    forbiddenTransitiveRegistryDeps: [
      "sheet",
      "dialog",
      "popover",
      "alert-dialog",
      "sheet-surface",
      "dialog-surface",
      "popover-surface",
      "alert-drawer-surface",
      "responsive-overlay",
      "responsive-drilldown",
      "responsive-action-sheet",
      "adaptive-handle",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "sheet-surface": {
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "dialog",
      "popover",
      "alert-dialog",
      "drawer-surface",
      "dialog-surface",
      "popover-surface",
      "alert-drawer-surface",
      "responsive-overlay",
      "responsive-drilldown",
      "responsive-action-sheet",
      "adaptive-handle",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "dialog-surface": {
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "popover",
      "alert-dialog",
      "drawer-surface",
      "sheet-surface",
      "popover-surface",
      "alert-drawer-surface",
      "responsive-overlay",
      "responsive-drilldown",
      "responsive-action-sheet",
      "adaptive-handle",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "popover-surface": {
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "dialog",
      "alert-dialog",
      "drawer-surface",
      "sheet-surface",
      "dialog-surface",
      "alert-drawer-surface",
      "responsive-overlay",
      "responsive-drilldown",
      "responsive-action-sheet",
      "adaptive-handle",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "alert-drawer-surface": {
    forbiddenTransitiveRegistryDeps: [
      "sheet",
      "dialog",
      "popover",
      "alert-dialog",
      "drawer-surface",
      "sheet-surface",
      "dialog-surface",
      "popover-surface",
      "responsive-overlay",
      "responsive-drilldown",
      "responsive-action-sheet",
      "adaptive-handle",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "responsive-drilldown": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "responsive-overlay",
      "sheet",
      "sheet-surface",
      "separator",
      "dialog",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "action-sheet-core": {
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "dialog",
      "popover",
      "drawer-surface",
      "sheet-surface",
      "action-sheet-drawer-surface",
      "action-sheet-sheet-surface",
      "responsive-drilldown",
      "responsive-overlay",
      "separator",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "action-sheet-items": {
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "dialog",
      "popover",
      "drawer-surface",
      "sheet-surface",
      "action-sheet-drawer-surface",
      "action-sheet-sheet-surface",
      "responsive-drilldown",
      "responsive-overlay",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "action-sheet-drawer-surface": {
    forbiddenTransitiveRegistryDeps: [
      "sheet",
      "sheet-surface",
      "action-sheet-sheet-surface",
      "dialog",
      "dialog-surface",
      "responsive-drilldown",
      "responsive-overlay",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "action-sheet-sheet-surface": {
    forbiddenTransitiveRegistryDeps: [
      "drawer-surface",
      "action-sheet-drawer-surface",
      "dialog",
      "dialog-surface",
      "responsive-overlay",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "systheme-dialog": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "systheme-popover": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "systheme-sheet": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "dialog",
      "dialog-surface",
      "responsive-overlay",
      "responsive-picker-shell",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "systheme-dropdown-menu": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "context-menu",
      "responsive-drilldown",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
}

const TIER2_CAPABILITY_ISOLATION_RULES = {
  "calendar-date-helpers": {
    allowedTransitiveRegistryDeps: ["runtime-primitives"],
    forbiddenTransitiveRegistryDeps: [
      "responsive-engine",
      "use-responsive-surface",
      "responsive-overlay",
      "drawer",
      "sheet",
      "popover",
      "calendar",
      "button",
      "selection-commit",
      "date-picker-base",
      "calendar-adapter",
      "tabs",
      "picker-tabs",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      "date-fns",
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "calendar-adapter": {
    allowedTransitiveRegistryDeps: [
      "button",
      "calendar",
      "calendar-date-helpers",
      "react-utils",
      "runtime-primitives",
    ],
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "popover",
      "responsive-overlay",
      "systheme-popover",
      "responsive-picker-frame",
      "date-picker-base",
      "responsive-engine",
      "selection-commit",
      "picker-shell",
      "picker-tabs",
      "tabs",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "facet-items": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "keyboard-shortcut-store": {
    allowedTransitiveRegistryDeps: ["dom-utils", "runtime-primitives"],
    forbidAllNonReactPackages: true,
  },
  "picker-value-utils": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "picker-roving-navigation": {
    allowedTransitiveRegistryDeps: ["roving-core"],
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
  },
  "responsive-picker-frame": {
    allowedTransitiveRegistryDeps: [
      "responsive-config",
      "responsive-engine",
      "runtime-primitives",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "selection-commit": {
    allowedTransitiveRegistryDeps: [
      "button",
      "react-utils",
      "runtime-primitives",
      "selection-commit-core",
    ],
    forbiddenTransitiveRegistryDeps: [
      "responsive-engine",
      "responsive-config",
      "input-capability-context",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "picker-form-field": {
    allowedTransitiveRegistryDeps: ["input", "react-utils"],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "picker-shell": {
    allowedTransitiveRegistryDeps: [
      "button",
      "input",
      "popover",
      "picker-form-field",
      "react-utils",
      "runtime-primitives",
      "selection-commit",
      "selection-commit-core",
    ],
    forbiddenTransitiveRegistryDeps: [
      "responsive-engine",
      "responsive-config",
      "input-capability-context",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "picker-tabs": {
    allowedTransitiveRegistryDeps: ["react-utils", "tabs"],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "time-picker-base": {
    allowedTransitiveRegistryDeps: [
      "button",
      "dom-utils",
      "input",
      "input-group",
      "picker-form-field",
      "picker-roving-navigation",
      "picker-shell",
      "popover",
      "react-utils",
      "roving-core",
      "runtime-primitives",
      "selection-commit",
      "selection-commit-core",
    ],
    forbiddenTransitiveRegistryDeps: [
      "systheme-popover",
      "responsive-overlay",
      "responsive-picker-frame",
      "responsive-picker-shell",
      "responsive-engine",
      "responsive-config",
      "input-capability-context",
      "drawer",
      "sheet",
      "tabs",
      "picker-tabs",
      "calendar",
      "date-picker-base",
    ],
    forbiddenTransitivePackages: [
      "date-fns",
      "react-day-picker",
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "time-picker": {
    allowedTransitiveRegistryDeps: [
      "button",
      "dom-utils",
      "input",
      "input-group",
      "picker-form-field",
      "picker-roving-navigation",
      "picker-shell",
      "popover",
      "react-utils",
      "roving-core",
      "runtime-primitives",
      "selection-commit",
      "selection-commit-core",
      "time-picker-base",
    ],
    forbiddenTransitiveRegistryDeps: [
      "systheme-popover",
      "responsive-overlay",
      "responsive-picker-frame",
      "responsive-picker-shell",
      "responsive-engine",
      "responsive-config",
      "input-capability-context",
      "drawer",
      "sheet",
      "tabs",
      "picker-tabs",
      "calendar",
      "date-picker-base",
    ],
    forbiddenTransitivePackages: [
      "date-fns",
      "react-day-picker",
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "systheme-time-picker": {
    forbiddenTransitiveRegistryDeps: [
      "tabs",
      "picker-tabs",
      "calendar",
      "date-picker-base",
      "use-input-capability",
      "responsive-action-sheet",
      "systheme-command",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: [
      "date-fns",
      "react-day-picker",
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "time-range-picker-base": {
    allowedTransitiveRegistryDeps: [
      "button",
      "dom-utils",
      "input",
      "input-group",
      "picker-form-field",
      "picker-roving-navigation",
      "picker-shell",
      "picker-tabs",
      "popover",
      "react-utils",
      "roving-core",
      "runtime-primitives",
      "selection-commit",
      "selection-commit-core",
      "tabs",
      "time-picker-base",
    ],
    forbiddenTransitiveRegistryDeps: [
      "systheme-popover",
      "responsive-overlay",
      "responsive-picker-frame",
      "responsive-picker-shell",
      "responsive-engine",
      "responsive-config",
      "input-capability-context",
      "drawer",
      "sheet",
      "calendar",
      "date-picker-base",
    ],
    forbiddenTransitivePackages: [
      "date-fns",
      "react-day-picker",
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "time-range-picker": {
    allowedTransitiveRegistryDeps: [
      "button",
      "dom-utils",
      "input",
      "input-group",
      "picker-form-field",
      "picker-roving-navigation",
      "picker-shell",
      "picker-tabs",
      "popover",
      "react-utils",
      "roving-core",
      "runtime-primitives",
      "selection-commit",
      "selection-commit-core",
      "tabs",
      "time-picker-base",
      "time-range-picker-base",
    ],
    forbiddenTransitiveRegistryDeps: [
      "systheme-popover",
      "responsive-overlay",
      "responsive-picker-frame",
      "responsive-picker-shell",
      "responsive-engine",
      "responsive-config",
      "input-capability-context",
      "drawer",
      "sheet",
      "calendar",
      "date-picker-base",
    ],
    forbiddenTransitivePackages: [
      "date-fns",
      "react-day-picker",
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "systheme-time-range-picker": {
    forbiddenTransitiveRegistryDeps: [
      "calendar",
      "date-picker-base",
      "use-input-capability",
      "responsive-action-sheet",
      "systheme-command",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: [
      "date-fns",
      "react-day-picker",
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "date-picker-base": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "systheme-command",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "date-time-picker-base": {
    allowedTransitiveRegistryDeps: [
      "button",
      "calendar",
      "calendar-adapter",
      "calendar-date-helpers",
      "dom-utils",
      "input",
      "input-group",
      "picker-form-field",
      "picker-roving-navigation",
      "picker-shell",
      "popover",
      "react-utils",
      "roving-core",
      "runtime-primitives",
      "selection-commit",
      "selection-commit-core",
      "time-picker-base",
    ],
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "responsive-overlay",
      "systheme-popover",
      "responsive-picker-frame",
      "responsive-picker-shell",
      "responsive-engine",
      "responsive-config",
      "input-capability-context",
      "date-picker-base",
      "picker-tabs",
      "tabs",
      "use-responsive-surface",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "date-time-picker": {
    allowedTransitiveRegistryDeps: [
      "button",
      "input",
      "popover",
      "input-group",
      "calendar",
      "calendar-adapter",
      "calendar-date-helpers",
      "dom-utils",
      "picker-form-field",
      "picker-shell",
      "time-picker-base",
      "picker-roving-navigation",
      "react-utils",
      "roving-core",
      "runtime-primitives",
      "selection-commit",
      "selection-commit-core",
      "date-time-picker-base",
    ],
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "responsive-overlay",
      "systheme-popover",
      "responsive-picker-frame",
      "responsive-picker-shell",
      "responsive-engine",
      "responsive-config",
      "input-capability-context",
      "date-picker-base",
      "picker-tabs",
      "tabs",
      "use-responsive-surface",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "systheme-date-picker": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "systheme-command",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "systheme-date-range-picker": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "systheme-command",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "systheme-date-time-picker": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "systheme-command",
      "date-picker-base",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "systheme-select": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "systheme-command",
      "combobox",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "selection-commit-core": {
    allowedTransitiveRegistryDeps: ["runtime-primitives"],
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
    forbiddenTransitiveRegistryTypes: ["registry:ui", "registry:hook"],
    forbiddenTransitiveRegistryDeps: [
      "responsive-engine",
      "selection-commit",
      "button",
    ],
  },
  "responsive-filters-context": {
    forbidAllNonReactPackages: true,
    forbiddenTransitiveRegistryTypes: ["registry:ui", "registry:hook"],
    forbiddenTransitiveRegistryDeps: [
      "responsive-engine",
      "selection-commit",
      "responsive-picker-frame",
      "systheme-filters",
      "responsive-overlay",
      "drawer",
      "sheet",
      "button",
      "use-input-capability",
    ],
  },
  "faceted-filter": {
    forbiddenTransitiveRegistryDeps: [
      "responsive-engine",
      "media-query-store",
      "input-capability-context",
      "use-responsive-surface",
      "use-input-capability",
      "responsive-overlay",
      "systheme-popover",
      "responsive-picker-frame",
      "responsive-action-sheet",
      "selection-commit",
      "selection-commit-core",
      "responsive-filters-context",
      "systheme-filters",
      "systheme-faceted-filter",
      "drawer",
      "sheet",
      "use-async-facet-items",
      "use-virtual-facet-list",
    ],
    forbiddenTransitivePackages: ["@tanstack/", "swr", ...FORBIDDEN_PACKAGES],
  },
  "systheme-faceted-filter": {
    forbiddenTransitiveRegistryDeps: [
      "systheme-filters",
      "responsive-action-sheet",
      "systheme-command",
      "use-async-facet-items",
      "use-virtual-facet-list",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: ["@tanstack/", "swr", ...FORBIDDEN_PACKAGES],
  },
  "systheme-filters": {
    forbiddenTransitiveRegistryDeps: [
      "responsive-action-sheet",
      "responsive-drilldown",
      "systheme-command",
      "use-async-facet-items",
      "use-virtual-facet-list",
      "use-input-capability",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: ["@tanstack/", "swr", ...FORBIDDEN_PACKAGES],
  },
  "systheme-command": {
    allowedTransitiveRegistryDeps: [
      "dom-utils",
      "input-group",
      "kbd",
      "picker-value-utils",
      "react-utils",
      "runtime-primitives",
      "separator",
    ],
    forbiddenTransitiveRegistryDeps: [
      "breadcrumb",
      "button",
      "command",
      "dialog",
      "drawer",
      "input-capability-context",
      "keyboard-shortcut-store",
      "media-query-store",
      "systheme-command-dialog",
      "responsive-config",
      "systheme-dialog",
      "responsive-engine",
      "responsive-overlay",
      "responsive-picker-frame",
      "selection-commit",
      "selection-commit-core",
      "sheet",
      "use-input-capability",
      "use-responsive-surface",
    ],
    forbiddenTransitivePackages: ["cmdk", "@radix-ui/"],
  },
  "systheme-command-dialog": {
    forbiddenTransitiveRegistryDeps: [
      "selection-commit",
      "selection-commit-core",
      "command",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: ["cmdk", "@radix-ui/"],
  },
  "systheme-context-menu": {
    forbiddenTransitiveRegistryDeps: [
      "dropdown-menu",
      "responsive-drilldown",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
  },
  "systheme-combobox": {
    forbiddenTransitiveRegistryDeps: [
      "combobox",
      "responsive-action-sheet",
      "systheme-command",
      "use-async-facet-items",
      "use-virtual-facet-list",
      "dropdown-menu",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "use-async-facet-items": {
    forbidAllNonReactPackages: true,
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbiddenTransitiveRegistryDeps: [
      ...OPT_IN_FACET_HOOK_FORBIDDEN_REGISTRY_DEPS,
      "use-virtual-facet-list",
    ],
    forbiddenTransitivePackages: OPT_IN_FACET_HOOK_FORBIDDEN_PACKAGES,
  },
  "use-virtual-facet-list": {
    forbidAllNonReactPackages: true,
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbiddenTransitiveRegistryDeps: [
      ...OPT_IN_FACET_HOOK_FORBIDDEN_REGISTRY_DEPS,
      "use-async-facet-items",
    ],
    forbiddenTransitivePackages: OPT_IN_FACET_HOOK_FORBIDDEN_PACKAGES,
  },
}

function isInternalAliasOrRelativeSpecifier(specifier) {
  return (
    specifier.startsWith("@/") ||
    specifier.startsWith("./") ||
    specifier.startsWith("../")
  )
}

function isAllowedReactPackage(specifier) {
  return ALLOWED_REACT_PACKAGES.some((pkg) => isPackageMatch(specifier, pkg))
}

const TIER3_CAPABILITY_ISOLATION_RULES = {
  "bar-retraction-lock-context": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "use-scroll-state": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "use-nav-indicator": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "nav-indicator-classes": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
  },
  "use-virtual-keyboard": {
    allowedTransitiveRegistryDeps: ["dom-utils"],
    forbidAllNonReactPackages: true,
  },
  navbar: {
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "sidebar",
      "navigation-menu",
      "accordion",
      "responsive-overlay",
      "responsive-action-sheet",
      "systheme-navigation-menu",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "hybrid-tooltip": {
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "responsive-engine",
      "use-responsive-surface",
      "responsive-overlay",
    ],
  },
  "systheme-alert-dialog": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: ICON_LIBRARY_PACKAGES,
  },
  "systheme-hover-card": {
    forbiddenTransitiveRegistryDeps: [
      "responsive-action-sheet",
      "systheme-command",
      "tooltip",
      "dropdown-menu",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "systheme-breadcrumb": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-drilldown",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
    forbiddenDirectPackages: ICON_LIBRARY_PACKAGES,
  },
  "systheme-navigation-menu": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "navbar",
      "use-scroll-state",
      "use-virtual-keyboard",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
  },
  "systheme-menubar": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-drilldown",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
  },
  "systheme-action-bar": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "toolbar",
      "responsive-drilldown",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
      "navbar",
      "use-scroll-state",
      "bar-retraction-lock-context",
      "use-nav-indicator",
      "nav-indicator-classes",
    ],
  },
  "systheme-inspector": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      ...DEFAULT_NON_SHEET_ADAPTIVE_FORBIDDEN_DEPS,
    ],
  },
  "scroll-progress": {
    allowedTransitiveRegistryDeps: ["use-scroll-state", "button"],
    forbiddenTransitiveRegistryDeps: [
      "navbar",
      "drawer",
      "sheet",
      "responsive-engine",
      "responsive-overlay",
      "responsive-action-sheet",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
}

export const ALL_CAPABILITY_ISOLATION_RULES = {
  ...TIER1_CAPABILITY_ISOLATION_RULES,
  ...TIER2_CAPABILITY_ISOLATION_RULES,
  ...TIER3_CAPABILITY_ISOLATION_RULES,
}

function collectItemSourceSpecifiers(
  item,
  rootDir,
  specifierCache,
  parsedSourceByRelPath,
  specifiersByRelPath,
) {
  if (specifierCache?.has(item)) {
    return specifierCache.get(item)
  }
  const specifiers = new Set()
  for (const file of item.files ?? []) {
    if (typeof file.content === "string") {
      for (const spec of extractImportSpecifiers(
        file.content,
        file.path ?? "module.tsx",
      )) {
        specifiers.add(spec)
      }
      continue
    }
    if (typeof file.path === "string") {
      const filePosix = toPosixPath(file.path)
      const cachedSpecifiers = specifiersByRelPath?.get(filePosix)
      if (cachedSpecifiers !== undefined) {
        for (const spec of cachedSpecifiers) {
          specifiers.add(spec)
        }
        continue
      }
      const parsedSource = parsedSourceByRelPath?.get(filePosix)
      if (parsedSource !== undefined) {
        for (const spec of extractImportSpecifiers(parsedSource, file.path)) {
          specifiers.add(spec)
        }
        continue
      }
      if (rootDir) {
        const fullPath = path.join(rootDir, file.path)
        if (fs.existsSync(fullPath)) {
          const content = fs.readFileSync(fullPath, "utf8")
          for (const spec of extractImportSpecifiers(content, file.path)) {
            specifiers.add(spec)
          }
        }
      }
    }
  }
  specifierCache?.set(item, specifiers)
  return specifiers
}

function resolveTransitiveRegistryGraphInternal(
  itemName,
  itemsByName,
  rootDir,
  specifierCache,
  parsedSourceByRelPath,
  specifiersByRelPath,
  allowedRegistryDepUrlPrefix = null,
) {
  const rootItem = itemsByName.get(itemName)
  const visitedInternal = new Set()
  const registryDependencies = new Set()
  const directDependencies = new Set()
  const transitiveDependencies = new Set()
  const disallowedUrlRegistryDeps = []

  if (!rootItem) {
    return {
      found: false,
      visitedInternal,
      registryDependencies,
      directDependencies,
      transitiveDependencies,
      disallowedUrlRegistryDeps,
    }
  }

  const normalizedUrlPrefix =
    typeof allowedRegistryDepUrlPrefix === "string" &&
    allowedRegistryDepUrlPrefix.trim().length > 0
      ? allowedRegistryDepUrlPrefix.trim().replace(/\/+$/, "")
      : null

  const queue = [itemName]
  visitedInternal.add(itemName)

  while (queue.length > 0) {
    const currentName = queue.shift()
    const currentItem = itemsByName.get(currentName)
    if (!currentItem) {
      continue
    }

    const isRoot = currentName === itemName
    for (const depField of ["dependencies", "devDependencies"]) {
      for (const dep of currentItem[depField] ?? []) {
        if (isRoot) {
          directDependencies.add(dep)
        }
        transitiveDependencies.add(dep)
      }
    }
    for (const spec of collectItemSourceSpecifiers(
      currentItem,
      rootDir,
      specifierCache,
      parsedSourceByRelPath,
      specifiersByRelPath,
    )) {
      if (isRoot) {
        directDependencies.add(spec)
      }
      transitiveDependencies.add(spec)
    }

    for (const rawRegDep of currentItem.registryDependencies ?? []) {
      if (
        typeof rawRegDep === "string" &&
        (rawRegDep.startsWith("http://") || rawRegDep.startsWith("https://"))
      ) {
        if (
          normalizedUrlPrefix === null ||
          !rawRegDep.startsWith(`${normalizedUrlPrefix}/`)
        ) {
          disallowedUrlRegistryDeps.push({
            owner: currentName,
            dep: rawRegDep,
          })
        }
      }
      const normalized = normalizeRegistryDependencyName(rawRegDep)
      if (!normalized) {
        continue
      }
      registryDependencies.add(normalized)
      if (itemsByName.has(normalized) && !visitedInternal.has(normalized)) {
        visitedInternal.add(normalized)
        queue.push(normalized)
      }
    }
  }

  return {
    found: true,
    visitedInternal,
    registryDependencies,
    directDependencies,
    transitiveDependencies,
    disallowedUrlRegistryDeps,
  }
}

export function resolveTransitiveRegistryGraph(itemName, itemsByName, rootDir) {
  return resolveTransitiveRegistryGraphInternal(itemName, itemsByName, rootDir)
}

function toItemsMap(itemsOrMap) {
  if (itemsOrMap instanceof Map) {
    return itemsOrMap
  }
  const map = new Map()
  for (const item of itemsOrMap ?? []) {
    if (typeof item?.name === "string" && item.name.length > 0) {
      map.set(item.name, item)
    }
  }
  return map
}

export function validateCapabilityIsolation(
  itemsOrMap,
  {
    rootDir,
    rules = ALL_CAPABILITY_ISOLATION_RULES,
    strictRuleKeys = false,
    allowedRegistryDepUrlPrefix = null,
    parsedSourceByRelPath,
    specifiersByRelPath,
  } = {},
) {
  const itemsByName = toItemsMap(itemsOrMap)
  const specifierCache = new Map()
  const errors = []

  for (const [itemName, rule] of Object.entries(rules)) {
    if (!itemsByName.has(itemName)) {
      if (strictRuleKeys) {
        errors.push(
          `Capability isolation configuration error: rule targets unknown registry item "${itemName}"`,
        )
      }
      continue
    }

    const graph = resolveTransitiveRegistryGraphInternal(
      itemName,
      itemsByName,
      rootDir,
      specifierCache,
      parsedSourceByRelPath,
      specifiersByRelPath,
      allowedRegistryDepUrlPrefix,
    )

    for (const { owner, dep } of graph.disallowedUrlRegistryDeps) {
      errors.push(
        `Capability isolation violation: "${itemName}" transitively includes disallowed URL registryDependency "${dep}" on "${owner}"`,
      )
    }

    if (rule.forbidAllRegistryDeps) {
      for (const depName of graph.registryDependencies) {
        errors.push(
          `Capability isolation violation: "${itemName}" forbids all registry dependencies (found "${depName}")`,
        )
      }
    }

    if (Array.isArray(rule.allowedTransitiveRegistryDeps)) {
      const allowedDeps = new Set(rule.allowedTransitiveRegistryDeps)
      for (const depName of graph.registryDependencies) {
        if (!allowedDeps.has(depName)) {
          errors.push(
            `Capability isolation violation: "${itemName}" transitively depends on disallowed registry item "${depName}" (allowed: ${rule.allowedTransitiveRegistryDeps.length > 0 ? rule.allowedTransitiveRegistryDeps.join(", ") : "none"})`,
          )
        }
      }
    }

    if (rule.forbidAllNonReactPackages) {
      for (const dep of graph.transitiveDependencies) {
        if (
          !isInternalAliasOrRelativeSpecifier(dep) &&
          !isAllowedReactPackage(dep)
        ) {
          errors.push(
            `Capability isolation violation: "${itemName}" forbids non-React package "${dep}"`,
          )
        }
      }
    }

    for (const forbiddenRegDep of rule.forbiddenTransitiveRegistryDeps ?? []) {
      if (graph.registryDependencies.has(forbiddenRegDep)) {
        errors.push(
          `Capability isolation violation: "${itemName}" transitively depends on forbidden registry item "${forbiddenRegDep}"`,
        )
      }
    }

    for (const forbiddenType of rule.forbiddenTransitiveRegistryTypes ?? []) {
      for (const depName of graph.registryDependencies) {
        const depItem = itemsByName.get(depName)
        if (depItem && depItem.type === forbiddenType) {
          errors.push(
            `Capability isolation violation: "${itemName}" transitively depends on forbidden "${forbiddenType}" item "${depName}"`,
          )
        }
      }
    }

    for (const forbiddenPkg of rule.forbiddenTransitivePackages ?? []) {
      for (const dep of graph.transitiveDependencies) {
        if (isPackageMatch(dep, forbiddenPkg)) {
          errors.push(
            `Capability isolation violation: "${itemName}" transitively depends on forbidden package "${dep}"`,
          )
        }
      }
    }

    for (const forbiddenPkg of rule.forbiddenDirectPackages ?? []) {
      for (const dep of graph.directDependencies) {
        if (isPackageMatch(dep, forbiddenPkg)) {
          errors.push(
            `Capability isolation violation: "${itemName}" directly depends on forbidden package "${dep}"`,
          )
        }
      }
    }
  }

  return errors
}

export function loadBuiltRegistryItemsMap(builtDir) {
  const itemsByName = new Map()
  if (!fs.existsSync(builtDir)) {
    return itemsByName
  }

  for (const entry of fs.readdirSync(builtDir, { withFileTypes: true })) {
    if (
      !entry.isFile() ||
      !entry.name.endsWith(".json") ||
      entry.name === "registry.json"
    ) {
      continue
    }
    const raw = fs.readFileSync(path.join(builtDir, entry.name), "utf8")
    const parsed = JSON.parse(raw)
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      parsed.$schema === "https://ui.shadcn.com/schema/registry.json" ||
      Array.isArray(parsed.items)
    ) {
      continue
    }
    const isRegistryItemShape =
      parsed.$schema === "https://ui.shadcn.com/schema/registry-item.json" ||
      typeof parsed.type === "string" ||
      Array.isArray(parsed.files)
    if (
      !isRegistryItemShape ||
      typeof parsed.name !== "string" ||
      parsed.name.length === 0
    ) {
      continue
    }
    if (itemsByName.has(parsed.name)) {
      throw new Error(
        `Duplicate built registry item name "${parsed.name}" found in "${entry.name}"`,
      )
    }
    itemsByName.set(parsed.name, parsed)
  }

  return itemsByName
}
