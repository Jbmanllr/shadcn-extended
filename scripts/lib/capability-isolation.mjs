import fs from "node:fs"
import path from "node:path"

import {
  ALLOWED_REACT_PACKAGES,
  extractImportSpecifiers,
  FORBIDDEN_PACKAGES,
  isPackageMatch,
  normalizeRegistryDependencyName,
} from "./registry-scan.mjs"

export const ICON_LIBRARY_PACKAGES = [
  "lucide-react",
  "@tabler/icons-react",
  "hugeicons-react",
  "@hugeicons/react",
  "@phosphor-icons/react",
  "react-icons",
  "remixicon",
]

const OPT_IN_FACET_HOOK_FORBIDDEN_REGISTRY_DEPS = [
  "faceted-filter",
  "responsive-faceted-filter",
  "responsive-overlay",
  "responsive-popover",
  "responsive-dialog",
  "responsive-sheet",
  "responsive-action-sheet",
  "responsive-picker-frame",
  "selection-commit",
  "selection-commit-core",
  "responsive-filters-context",
  "responsive-filters",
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
  "input-capability-context": {
    forbidAllRegistryDeps: true,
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
    allowedTransitiveRegistryDeps: ["input-capability-context"],
    forbidAllNonReactPackages: true,
  },
  "use-input-capability": {
    allowedTransitiveRegistryDeps: [
      "input-capability-context",
      "media-query-store",
    ],
    forbidAllNonReactPackages: true,
  },
  "use-responsive-surface": {
    allowedTransitiveRegistryDeps: [
      "input-capability-context",
      "media-query-store",
      "responsive-engine",
    ],
    forbidAllNonReactPackages: true,
  },
  "responsive-overlay": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "dialog",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "responsive-action-sheet": {
    forbiddenTransitiveRegistryDeps: ["use-input-capability"],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "responsive-dialog": {
    forbiddenTransitiveRegistryDeps: ["use-input-capability"],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "responsive-popover": {
    forbiddenTransitiveRegistryDeps: ["use-input-capability"],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "responsive-sheet": {
    forbiddenTransitiveRegistryDeps: ["use-input-capability", "dialog"],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "responsive-dropdown-menu": {
    forbiddenTransitiveRegistryDeps: ["use-input-capability", "context-menu"],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
}

const TIER2_CAPABILITY_ISOLATION_RULES = {
  "datetime-helpers": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
  },
  "calendar-date-helpers": {
    allowedTransitiveRegistryDeps: ["datetime-helpers"],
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
      "datetime-helpers",
      "react-utils",
    ],
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "popover",
      "responsive-overlay",
      "responsive-popover",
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
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "picker-roving-navigation": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "time-grid": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitivePackages: [...ALLOWED_REACT_PACKAGES],
  },
  "responsive-picker-frame": {
    allowedTransitiveRegistryDeps: [
      "input-capability-context",
      "responsive-engine",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "selection-commit": {
    allowedTransitiveRegistryDeps: [
      "button",
      "input-capability-context",
      "react-utils",
      "responsive-engine",
      "selection-commit-core",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "picker-shell": {
    allowedTransitiveRegistryDeps: [
      "button",
      "popover",
      "input-capability-context",
      "react-utils",
      "responsive-engine",
      "selection-commit",
      "selection-commit-core",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "responsive-picker-shell": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "responsive-command",
      "tabs",
      "calendar",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "picker-tabs": {
    allowedTransitiveRegistryDeps: ["tabs"],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "time-picker-base": {
    allowedTransitiveRegistryDeps: [
      "button",
      "input-capability-context",
      "input-group",
      "picker-roving-navigation",
      "picker-shell",
      "popover",
      "react-utils",
      "responsive-engine",
      "selection-commit",
      "selection-commit-core",
      "time-grid",
    ],
    forbiddenTransitiveRegistryDeps: [
      "responsive-popover",
      "responsive-overlay",
      "responsive-picker-frame",
      "responsive-picker-shell",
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
      "input-capability-context",
      "input-group",
      "picker-roving-navigation",
      "picker-shell",
      "popover",
      "react-utils",
      "responsive-engine",
      "selection-commit",
      "selection-commit-core",
      "time-grid",
      "time-picker-base",
    ],
    forbiddenTransitiveRegistryDeps: [
      "responsive-popover",
      "responsive-overlay",
      "responsive-picker-frame",
      "responsive-picker-shell",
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
  "responsive-time-picker": {
    forbiddenTransitiveRegistryDeps: [
      "tabs",
      "picker-tabs",
      "calendar",
      "date-picker-base",
      "use-input-capability",
      "responsive-action-sheet",
      "responsive-command",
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
      "input-capability-context",
      "input-group",
      "picker-roving-navigation",
      "picker-shell",
      "picker-tabs",
      "popover",
      "react-utils",
      "responsive-engine",
      "selection-commit",
      "selection-commit-core",
      "tabs",
      "time-grid",
      "time-picker-base",
    ],
    forbiddenTransitiveRegistryDeps: [
      "responsive-popover",
      "responsive-overlay",
      "responsive-picker-frame",
      "responsive-picker-shell",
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
      "input-capability-context",
      "input-group",
      "picker-roving-navigation",
      "picker-shell",
      "picker-tabs",
      "popover",
      "react-utils",
      "responsive-engine",
      "selection-commit",
      "selection-commit-core",
      "tabs",
      "time-grid",
      "time-picker-base",
      "time-range-picker-base",
    ],
    forbiddenTransitiveRegistryDeps: [
      "responsive-popover",
      "responsive-overlay",
      "responsive-picker-frame",
      "responsive-picker-shell",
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
  "responsive-time-range-picker": {
    forbiddenTransitiveRegistryDeps: [
      "calendar",
      "date-picker-base",
      "use-input-capability",
      "responsive-action-sheet",
      "responsive-command",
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
      "responsive-command",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "date-time-picker-base": {
    allowedTransitiveRegistryDeps: [
      "button",
      "calendar",
      "calendar-adapter",
      "calendar-date-helpers",
      "datetime-helpers",
      "input-capability-context",
      "input-group",
      "picker-roving-navigation",
      "picker-shell",
      "popover",
      "react-utils",
      "responsive-engine",
      "selection-commit",
      "selection-commit-core",
      "time-grid",
      "time-picker-base",
    ],
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "responsive-overlay",
      "responsive-popover",
      "responsive-picker-frame",
      "responsive-picker-shell",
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
      "popover",
      "input-group",
      "calendar",
      "calendar-adapter",
      "calendar-date-helpers",
      "datetime-helpers",
      "picker-shell",
      "time-picker-base",
      "time-grid",
      "picker-roving-navigation",
      "react-utils",
      "selection-commit",
      "selection-commit-core",
      "responsive-engine",
      "input-capability-context",
      "date-time-picker-base",
    ],
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "responsive-overlay",
      "responsive-popover",
      "responsive-picker-frame",
      "responsive-picker-shell",
      "date-picker-base",
      "picker-tabs",
      "tabs",
      "use-responsive-surface",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "responsive-date-picker": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "responsive-command",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "responsive-date-range-picker": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "responsive-command",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "responsive-date-time-picker": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "responsive-command",
      "date-picker-base",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "responsive-select": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
      "responsive-command",
      "combobox",
    ],
    forbiddenTransitivePackages: FORBIDDEN_PACKAGES,
  },
  "selection-commit-core": {
    forbidAllNonReactPackages: true,
    forbiddenTransitiveRegistryTypes: ["registry:ui", "registry:hook"],
    forbiddenTransitiveRegistryDeps: ["selection-commit", "button"],
  },
  "responsive-filters-context": {
    forbidAllNonReactPackages: true,
    forbiddenTransitiveRegistryTypes: ["registry:ui", "registry:hook"],
    forbiddenTransitiveRegistryDeps: [
      "selection-commit",
      "responsive-picker-frame",
      "responsive-filters",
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
      "responsive-popover",
      "responsive-picker-frame",
      "responsive-action-sheet",
      "selection-commit",
      "selection-commit-core",
      "responsive-filters-context",
      "responsive-filters",
      "responsive-faceted-filter",
      "drawer",
      "sheet",
      "use-async-facet-items",
      "use-virtual-facet-list",
    ],
    forbiddenTransitivePackages: ["@tanstack/", "swr", ...FORBIDDEN_PACKAGES],
  },
  "responsive-faceted-filter": {
    forbiddenTransitiveRegistryDeps: [
      "responsive-filters",
      "responsive-action-sheet",
      "responsive-command",
      "use-async-facet-items",
      "use-virtual-facet-list",
    ],
    forbiddenTransitivePackages: ["@tanstack/", "swr", ...FORBIDDEN_PACKAGES],
  },
  "responsive-filters": {
    forbiddenTransitiveRegistryDeps: [
      "responsive-command",
      "use-async-facet-items",
      "use-virtual-facet-list",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: ["@tanstack/", "swr", ...FORBIDDEN_PACKAGES],
  },
  "responsive-command": {
    forbiddenTransitiveRegistryDeps: [
      "selection-commit",
      "selection-commit-core",
      "command",
    ],
    forbiddenTransitivePackages: ["cmdk", "@radix-ui/"],
  },
  "responsive-context-menu": {
    forbiddenTransitiveRegistryDeps: ["dropdown-menu"],
  },
  "responsive-combobox": {
    forbiddenTransitiveRegistryDeps: [
      "combobox",
      "responsive-action-sheet",
      "responsive-command",
      "use-async-facet-items",
      "use-virtual-facet-list",
      "dropdown-menu",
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
  "use-virtual-keyboard": {
    forbidAllRegistryDeps: true,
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
      "responsive-navigation-menu",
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
  "responsive-alert-dialog": {
    forbiddenTransitiveRegistryDeps: ["use-input-capability"],
    forbiddenTransitivePackages: ICON_LIBRARY_PACKAGES,
  },
  "responsive-hover-card": {
    forbiddenTransitiveRegistryDeps: [
      "responsive-action-sheet",
      "responsive-command",
      "tooltip",
      "dropdown-menu",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      ...FORBIDDEN_PACKAGES,
    ],
  },
  "responsive-breadcrumb": {
    forbiddenTransitiveRegistryDeps: ["use-input-capability"],
    forbiddenDirectPackages: ICON_LIBRARY_PACKAGES,
  },
  "responsive-navigation-menu": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "navbar",
      "use-scroll-state",
      "use-virtual-keyboard",
    ],
  },
  "responsive-menubar": {
    forbiddenTransitiveRegistryDeps: ["use-input-capability"],
  },
  "responsive-action-bar": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "toolbar",
      "responsive-dropdown-menu",
      "navbar",
      "use-scroll-state",
      "bar-retraction-lock-context",
      "use-nav-indicator",
    ],
  },
  "responsive-inspector": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
    ],
  },
  "scroll-progress": {
    allowedTransitiveRegistryDeps: ["use-scroll-state"],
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

function collectItemSourceSpecifiers(item, rootDir, specifierCache) {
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
    if (rootDir && typeof file.path === "string") {
      const fullPath = path.join(rootDir, file.path)
      if (fs.existsSync(fullPath)) {
        const content = fs.readFileSync(fullPath, "utf8")
        for (const spec of extractImportSpecifiers(content, file.path)) {
          specifiers.add(spec)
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
) {
  const rootItem = itemsByName.get(itemName)
  const visitedInternal = new Set()
  const registryDependencies = new Set()
  const directDependencies = new Set()
  const transitiveDependencies = new Set()

  if (!rootItem) {
    return {
      found: false,
      visitedInternal,
      registryDependencies,
      directDependencies,
      transitiveDependencies,
    }
  }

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
    )) {
      if (isRoot) {
        directDependencies.add(spec)
      }
      transitiveDependencies.add(spec)
    }

    for (const rawRegDep of currentItem.registryDependencies ?? []) {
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
    )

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
    if (!entry.isFile() || !entry.name.endsWith(".json")) {
      continue
    }
    const raw = fs.readFileSync(path.join(builtDir, entry.name), "utf8")
    const parsed = JSON.parse(raw)
    if (typeof parsed.name === "string" && parsed.name.length > 0) {
      itemsByName.set(parsed.name, parsed)
    }
  }

  return itemsByName
}
