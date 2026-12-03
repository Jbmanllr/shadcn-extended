import fs from "node:fs"
import path from "node:path"

import {
  extractImportSpecifiers,
  INTERNAL_GITHUB_PREFIX,
  isPackageMatch,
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
  "cmdk",
  "@radix-ui/",
  "vaul",
  "motion",
  "framer-motion",
]

const TIER2_CAPABILITY_ISOLATION_RULES = {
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
      "responsive-filters-context",
      "responsive-filters",
      "responsive-faceted-filter",
      "drawer",
      "sheet",
      "use-async-facet-items",
      "use-virtual-facet-list",
    ],
    forbiddenTransitivePackages: [
      "@tanstack/",
      "swr",
      "@radix-ui/",
      "vaul",
      "motion/react",
      "motion",
      "framer-motion",
      "cmdk",
    ],
  },
  "responsive-faceted-filter": {
    forbiddenTransitiveRegistryDeps: [
      "responsive-filters",
      "responsive-action-sheet",
      "responsive-command",
      "use-async-facet-items",
      "use-virtual-facet-list",
    ],
  },
  "responsive-command": {
    forbiddenTransitiveRegistryDeps: ["selection-commit", "command"],
    forbiddenTransitivePackages: ["cmdk", "@radix-ui/"],
  },
  "responsive-context-menu": {
    forbiddenTransitiveRegistryDeps: ["dropdown-menu"],
  },
  "use-async-facet-items": {
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbiddenTransitiveRegistryDeps: [
      ...OPT_IN_FACET_HOOK_FORBIDDEN_REGISTRY_DEPS,
      "use-virtual-facet-list",
    ],
    forbiddenTransitivePackages: OPT_IN_FACET_HOOK_FORBIDDEN_PACKAGES,
  },
  "use-virtual-facet-list": {
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbiddenTransitiveRegistryDeps: [
      ...OPT_IN_FACET_HOOK_FORBIDDEN_REGISTRY_DEPS,
      "use-async-facet-items",
    ],
    forbiddenTransitivePackages: OPT_IN_FACET_HOOK_FORBIDDEN_PACKAGES,
  },
}

const ALLOWED_REACT_PACKAGES = ["react", "react-dom"]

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
  "header-retraction-lock-context": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
  },
  "use-scroll-state": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbiddenTransitiveRegistryDeps: [
      ...OPT_IN_FACET_HOOK_FORBIDDEN_REGISTRY_DEPS,
      "navigation-menu",
      "responsive-navigation-menu",
      "responsive-header",
      "use-nav-indicator",
      "header-retraction-lock-context",
    ],
    forbiddenTransitivePackages: OPT_IN_FACET_HOOK_FORBIDDEN_PACKAGES,
  },
  "use-nav-indicator": {
    forbidAllRegistryDeps: true,
    forbidAllNonReactPackages: true,
    forbiddenTransitiveRegistryTypes: ["registry:ui"],
    forbiddenTransitiveRegistryDeps: [
      ...OPT_IN_FACET_HOOK_FORBIDDEN_REGISTRY_DEPS,
      "navigation-menu",
      "responsive-navigation-menu",
      "responsive-header",
      "use-scroll-state",
      "header-retraction-lock-context",
    ],
    forbiddenTransitivePackages: OPT_IN_FACET_HOOK_FORBIDDEN_PACKAGES,
  },
  "responsive-header": {
    forbiddenTransitiveRegistryDeps: [
      "drawer",
      "sheet",
      "navigation-menu",
      "responsive-overlay",
      "responsive-action-sheet",
      "responsive-navigation-menu",
      "use-input-capability",
    ],
    forbiddenTransitivePackages: [
      ...ICON_LIBRARY_PACKAGES,
      "@radix-ui/",
      "vaul",
      "cmdk",
      "motion",
      "framer-motion",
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
  "responsive-breadcrumb": {
    forbiddenTransitiveRegistryDeps: ["use-input-capability"],
    forbiddenDirectPackages: ICON_LIBRARY_PACKAGES,
  },
  "responsive-navigation-menu": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-header",
      "use-scroll-state",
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
    ],
  },
  "responsive-inspector": {
    forbiddenTransitiveRegistryDeps: [
      "use-input-capability",
      "responsive-action-sheet",
    ],
  },
}

const ALL_CAPABILITY_ISOLATION_RULES = {
  ...TIER2_CAPABILITY_ISOLATION_RULES,
  ...TIER3_CAPABILITY_ISOLATION_RULES,
}

function normalizeRegistryDependencyName(dep) {
  if (typeof dep !== "string") {
    return ""
  }
  let normalized = dep.trim()
  if (normalized.startsWith(INTERNAL_GITHUB_PREFIX)) {
    normalized = normalized.slice(INTERNAL_GITHUB_PREFIX.length)
  } else if (
    normalized.startsWith("http://") ||
    normalized.startsWith("https://")
  ) {
    try {
      const parsed = new URL(normalized)
      normalized = path.posix.basename(parsed.pathname)
    } catch {
      // Keep original string if malformed URL.
    }
  } else if (normalized.includes("/")) {
    normalized = path.posix.basename(normalized)
  }

  if (normalized.endsWith(".json")) {
    normalized = normalized.slice(0, -".json".length)
  }
  return normalized
}

function collectItemSourceSpecifiers(item, rootDir) {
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
  return specifiers
}

export function resolveTransitiveRegistryGraph(itemName, itemsByName, rootDir) {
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

  for (const depField of ["dependencies", "devDependencies"]) {
    for (const dep of rootItem[depField] ?? []) {
      directDependencies.add(dep)
      transitiveDependencies.add(dep)
    }
  }
  for (const spec of collectItemSourceSpecifiers(rootItem, rootDir)) {
    directDependencies.add(spec)
    transitiveDependencies.add(spec)
  }

  const queue = [itemName]
  visitedInternal.add(itemName)

  while (queue.length > 0) {
    const currentName = queue.shift()
    const currentItem = itemsByName.get(currentName)
    if (!currentItem) {
      continue
    }

    for (const depField of ["dependencies", "devDependencies"]) {
      for (const dep of currentItem[depField] ?? []) {
        transitiveDependencies.add(dep)
      }
    }
    for (const spec of collectItemSourceSpecifiers(currentItem, rootDir)) {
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
  { rootDir, rules = ALL_CAPABILITY_ISOLATION_RULES } = {},
) {
  const itemsByName = toItemsMap(itemsOrMap)
  const errors = []

  for (const [itemName, rule] of Object.entries(rules)) {
    if (!itemsByName.has(itemName)) {
      continue
    }

    const graph = resolveTransitiveRegistryGraph(itemName, itemsByName, rootDir)

    if (rule.forbidAllRegistryDeps) {
      for (const depName of graph.registryDependencies) {
        errors.push(
          `Capability isolation violation: "${itemName}" forbids all registry dependencies (found "${depName}")`,
        )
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
