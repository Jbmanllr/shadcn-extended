import fs from "node:fs"
import path from "node:path"

import {
  ALLOWED_REACT_PACKAGES,
  readRegistryFileSpecifiers,
  FORBIDDEN_PACKAGES,
  isPackageMatch,
  normalizeRegistryDependencyName,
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

const OPT_IN_FACET_HOOK_FORBIDDEN_REGISTRY_DEPS = [
  "faceted-filter",
  "selection-commit",
  "selection-commit-core",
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
      "drawer",
      "sheet",
      "dialog",
      "popover",
    ],
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbidAllNonReactPackages: true,
  },
  "corner-marks": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitiveRegistryDeps: [
      "patterns",
      "section",
      "container",
      "grid",
      "grid-intersections",
      "sheet",
      "drawer",
      "dialog",
      "popover",
      "responsive-engine",
      "use-responsive-surface",
      "use-input-capability",
    ],
  },
  container: {
    allowedTransitiveRegistryDeps: ["corner-marks"],
    forbidAllNonReactPackages: true,
    forbiddenTransitiveRegistryDeps: [
      "patterns",
      "section",
      "grid",
      "grid-intersections",
      "adaptive",
      "by-input",
      "responsive-engine",
      "use-responsive-surface",
      "use-input-capability",
      "drawer",
      "sheet",
      "dialog",
      "popover",
    ],
    forbiddenTransitivePackages: [
      "@base-ui/react",
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  section: {
    forbidAllRegistryDeps: true,
    allowedNonReactPackages: ["cn"],
    forbiddenTransitiveRegistryDeps: [
      "patterns",
      "corner-marks",
      "container",
      "grid",
      "grid-intersections",
      "adaptive",
      "by-input",
      "responsive-engine",
      "use-responsive-surface",
      "use-input-capability",
      "drawer",
      "sheet",
      "dialog",
      "popover",
    ],
    forbiddenTransitivePackages: [
      "@base-ui/react",
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  grid: {
    allowedTransitiveRegistryDeps: ["patterns", "corner-marks"],
    allowedNonReactPackages: ["cn"],
    forbiddenTransitiveRegistryDeps: [
      "section",
      "container",
      "grid-intersections",
      "adaptive",
      "by-input",
      "responsive-engine",
      "use-responsive-surface",
      "use-input-capability",
      "drawer",
      "sheet",
      "dialog",
      "popover",
      "button",
    ],
    forbiddenTransitivePackages: [
      "@base-ui/react",
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "grid-intersections": {
    allowedTransitiveRegistryDeps: ["grid", "patterns", "corner-marks"],
    allowedNonReactPackages: ["cn"],
    forbiddenTransitiveRegistryDeps: [
      "section",
      "container",
      "adaptive",
      "by-input",
      "responsive-engine",
      "use-responsive-surface",
      "use-input-capability",
      "drawer",
      "sheet",
      "dialog",
      "popover",
      "button",
    ],
    forbiddenTransitivePackages: [
      "@base-ui/react",
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "adaptive-handle": {
    allowedTransitiveRegistryDeps: ["runtime-primitives"],
    forbiddenTransitiveRegistryTypes: ["registry:ui", "registry:hook"],
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
  },
  "overlay-surface-contract": {
    allowedTransitiveRegistryDeps: ["runtime-primitives"],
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
      "dialog",
      "drawer",
      "sheet",
    ],
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbidAllNonReactPackages: true,
  },
  "use-drilldown": {
    allowedTransitiveRegistryDeps: ["react-utils"],
    forbiddenTransitiveRegistryDeps: [
      "adaptive-handle",
      "overlay-surface-contract",
      "responsive-engine",
      "use-responsive-surface",
      "use-adaptive-overlay",
      "use-input-capability",
      "dialog",
      "drawer",
      "sheet",
      "alert-dialog",
      "popover",
    ],
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbidAllNonReactPackages: true,
  },
  "use-breadcrumb-collapse": {
    allowedTransitiveRegistryDeps: [
      "responsive-config",
      "responsive-engine",
      "runtime-primitives",
      "use-responsive-surface",
      "media-query-store",
      "input-capability-context",
    ],
    forbiddenTransitiveRegistryDeps: [
      "adaptive",
      "adaptive-handle",
      "by-input",
      "overlay-surface-contract",
      "use-adaptive-overlay",
      "use-input-capability",
      "breadcrumb",
      "dialog",
      "drawer",
      "sheet",
      "alert-dialog",
      "popover",
      "dropdown-menu",
      "menu-list",
    ],
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbidAllNonReactPackages: true,
  },
  drilldown: {
    allowedTransitiveRegistryDeps: ["button", "react-utils", "use-drilldown"],
    forbiddenTransitiveRegistryDeps: [
      "dialog",
      "drawer",
      "sheet",
      "alert-dialog",
      "popover",
      "responsive-engine",
      "use-responsive-surface",
      "use-adaptive-overlay",
      "use-input-capability",
      "adaptive-handle",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "adaptive-overlay-css": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
    forbiddenTransitiveRegistryTypes: [
      "registry:ui",
      "registry:hook",
      "registry:lib",
      "registry:component",
    ],
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "dialog",
      "popover",
      "alert-dialog",
      "drawer-keyboard-shell",
      "alert-drawer",
    ],
  },
  patterns: {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
    forbiddenTransitiveRegistryTypes: [
      "registry:ui",
      "registry:hook",
      "registry:lib",
      "registry:component",
      "registry:style",
    ],
    forbiddenTransitiveRegistryDeps: [
      "adaptive-overlay-css",
      "drawer",
      "sheet",
      "dialog",
      "popover",
      "button",
    ],
  },
  "drawer-keyboard-shell": {
    allowedTransitiveRegistryDeps: [
      "adaptive-overlay-css",
      "drawer",
      "runtime-primitives",
    ],
    forbiddenTransitiveRegistryDeps: [
      "sheet",
      "dialog",
      "popover",
      "alert-dialog",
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
      "adaptive-overlay-css",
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
  "use-staged-value": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "extended-checkbox": {
    allowedTransitiveRegistryDeps: ["checkbox"],
  },
  "action-bar": {
    allowedTransitiveRegistryDeps: [
      "badge",
      "button",
      "dom-utils",
      "input",
      "keyboard-shortcut-store",
      "react-utils",
      "runtime-primitives",
      "use-virtual-keyboard",
    ],
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "dialog",
      "popover",
      "alert-dialog",
      "dropdown-menu",
      "menu-list",
      "drilldown",
      "use-drilldown",
      "responsive-engine",
      "use-responsive-surface",
      "use-adaptive-overlay",
      "use-input-capability",
      "adaptive-handle",
      "toolbar",
      "navbar",
      "use-scroll-state",
      "bar-retraction-lock-context",
      "use-nav-indicator",
      "nav-indicator-classes",
    ],
    forbiddenTransitivePackages: [
      "class-variance-authority",
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "menu-list": {
    allowedTransitiveRegistryDeps: [
      "button",
      "dom-utils",
      "drawer",
      "drilldown",
      "dropdown-menu",
      "react-utils",
      "roving-core",
      "separator",
      "use-drilldown",
    ],
    forbiddenTransitiveRegistryDeps: [
      "sheet",
      "dialog",
      "popover",
      "context-menu",
      "menubar",
      "navigation-menu",
      "responsive-engine",
      "use-responsive-surface",
      "use-adaptive-overlay",
      "use-input-capability",
      "adaptive-handle",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "breadcrumb-overflow-list": {
    allowedTransitiveRegistryDeps: [
      "bar-retraction-lock-context",
      "breadcrumb",
      "button",
      "dom-utils",
      "dropdown-menu",
      "overflow-list",
      "overflow-measurement",
      "react-utils",
      "runtime-primitives",
    ],
    forbiddenTransitiveRegistryDeps: ["drawer", "navigation-menu", "sheet"],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "overflow-list": {
    allowedTransitiveRegistryDeps: [
      "bar-retraction-lock-context",
      "button",
      "dom-utils",
      "dropdown-menu",
      "overflow-measurement",
      "runtime-primitives",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "nav-entries": {
    allowedTransitiveRegistryDeps: ["dom-utils", "navigation-menu"],
    forbiddenTransitiveRegistryDeps: [
      "accordion",
      "drawer",
      "sheet",
      "drilldown",
      "use-drilldown",
      "nav-list",
      "adaptive",
      "use-adaptive-overlay",
      "adaptive-handle",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "navigation-menu-overflow-list": {
    allowedTransitiveRegistryDeps: [
      "bar-retraction-lock-context",
      "button",
      "dom-utils",
      "dropdown-menu",
      "nav-entries",
      "navigation-menu",
      "overflow-list",
      "overflow-measurement",
      "react-utils",
      "runtime-primitives",
    ],
    forbiddenTransitiveRegistryDeps: [
      "breadcrumb",
      "accordion",
      "drawer",
      "sheet",
      "drilldown",
      "use-drilldown",
      "nav-list",
      "adaptive",
      "use-adaptive-overlay",
      "adaptive-handle",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "nav-list": {
    allowedTransitiveRegistryDeps: [
      "dom-utils",
      "nav-entries",
      "accordion",
      "button",
      "drawer",
      "drilldown",
      "navigation-menu",
      "react-utils",
      "use-drilldown",
    ],
    forbiddenTransitiveRegistryDeps: [
      "sheet",
      "dialog",
      "popover",
      "dropdown-menu",
      "context-menu",
      "menubar",
      "navbar",
      "use-scroll-state",
      "use-virtual-keyboard",
      "responsive-engine",
      "use-responsive-surface",
      "use-adaptive-overlay",
      "use-input-capability",
      "adaptive-handle",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
}

const SEGMENTED_FIELD_DEPS = ["temporal-segments", "input-group"]
const TEMPORAL_SHELL_DEPS = [
  "picker-shell",
  "button",
  "input",
  "popover",
  "picker-form-field",
  "react-utils",
  "runtime-primitives",
  "selection-commit",
  "selection-commit-core",
]
const TEMPORAL_PICKER_DEPS = [
  ...TEMPORAL_SHELL_DEPS,
  "temporal-picker",
  ...SEGMENTED_FIELD_DEPS,
]
const TIME_VIEW_DEPS = ["time-field", "time-picker-base"]
const DATE_VIEW_DEPS = ["date-field", "calendar-adapter"]

function temporalRule(allowed, { calendar = false } = {}) {
  return {
    allowedTransitiveRegistryDeps: allowed,
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "dialog",
      "tabs",
      "calendar",
      "responsive-engine",
      "responsive-config",
      "input-capability-context",
      "use-input-capability",
      "use-responsive-surface",
      "use-adaptive-overlay",
    ],
    forbiddenTransitivePackages: [
      "date-fns",
      "react-day-picker",
      ...FORBIDDEN_PACKAGES,
      ...(calendar ? [] : ICON_LIBRARY_PACKAGES),
    ],
  }
}

const TIER2_CAPABILITY_ISOLATION_RULES = {
  "temporal-segments": temporalRule(["input-group"]),
  "temporal-picker": temporalRule([
    ...TEMPORAL_SHELL_DEPS,
    ...SEGMENTED_FIELD_DEPS,
  ]),
  "time-field": temporalRule(SEGMENTED_FIELD_DEPS),
  "date-field": temporalRule(SEGMENTED_FIELD_DEPS),
  "calendar-adapter": temporalRule(
    ["button", "date-field", ...SEGMENTED_FIELD_DEPS],
    { calendar: true },
  ),
  "time-picker-base": temporalRule(["time-field", ...SEGMENTED_FIELD_DEPS]),
  "date-time-picker-base": {
    forbidAllRegistryDeps: true,
    forbiddenTransitivePackages: [
      ...ALLOWED_REACT_PACKAGES,
      "cn",
      "@base-ui/react",
      "react-aria-components",
      "date-fns",
      "react-day-picker",
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "date-picker": temporalRule([...TEMPORAL_PICKER_DEPS, ...DATE_VIEW_DEPS], {
    calendar: true,
  }),
  "date-range-picker": temporalRule(
    [...TEMPORAL_PICKER_DEPS, ...DATE_VIEW_DEPS],
    { calendar: true },
  ),
  "time-picker": temporalRule([...TEMPORAL_PICKER_DEPS, ...TIME_VIEW_DEPS]),
  "time-range-picker": temporalRule([
    ...TEMPORAL_PICKER_DEPS,
    ...TIME_VIEW_DEPS,
  ]),
  "date-time-picker": temporalRule(
    [
      ...TEMPORAL_PICKER_DEPS,
      ...TIME_VIEW_DEPS,
      ...DATE_VIEW_DEPS,
      "date-time-picker-base",
    ],
    { calendar: true },
  ),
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
  "faceted-filter": {
    forbiddenTransitiveRegistryDeps: [
      "responsive-engine",
      "media-query-store",
      "input-capability-context",
      "use-responsive-surface",
      "use-input-capability",
      "selection-commit",
      "selection-commit-core",
      "drawer",
      "sheet",
      "use-async-facet-items",
      "use-virtual-facet-list",
    ],
    forbiddenTransitivePackages: ["@tanstack/", "swr", ...FORBIDDEN_PACKAGES],
  },
  "command-panel": {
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
      "responsive-config",
      "responsive-engine",
      "selection-commit",
      "selection-commit-core",
      "sheet",
      "use-input-capability",
      "use-responsive-surface",
    ],
    forbiddenTransitivePackages: ["cmdk", "@radix-ui/"],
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
    allowedNonReactPackages: ["@tanstack/react-virtual"],
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbiddenTransitiveRegistryDeps: [
      ...OPT_IN_FACET_HOOK_FORBIDDEN_REGISTRY_DEPS,
      "use-async-facet-items",
    ],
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
      "nav-list",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "scroll-progress": {
    allowedTransitiveRegistryDeps: ["use-scroll-state", "button"],
    forbiddenTransitiveRegistryDeps: [
      "navbar",
      "drawer",
      "sheet",
      "responsive-engine",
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

function collectItemSourceSpecifiers(item, sources, specifierCache) {
  const cached = specifierCache?.get(item)
  if (cached !== undefined) return cached
  const specifiers = new Set()
  for (const file of item.files ?? []) {
    for (const spec of readRegistryFileSpecifiers(file, sources)) {
      specifiers.add(spec)
    }
  }
  specifierCache?.set(item, specifiers)
  return specifiers
}

function resolveTransitiveRegistryGraphInternal(
  itemName,
  itemsByName,
  sources,
  specifierCache,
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
      sources,
      specifierCache,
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
  return resolveTransitiveRegistryGraphInternal(itemName, itemsByName, {
    rootDir,
  })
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
    rules = ALL_CAPABILITY_ISOLATION_RULES,
    strictRuleKeys = false,
    allowedRegistryDepUrlPrefix = null,
    ...sources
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
      sources,
      specifierCache,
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

    if (rule.forbidAllNonReactPackages || rule.allowedNonReactPackages) {
      for (const dep of graph.transitiveDependencies) {
        if (
          !isInternalAliasOrRelativeSpecifier(dep) &&
          !isAllowedReactPackage(dep) &&
          !rule.allowedNonReactPackages?.includes(dep)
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
