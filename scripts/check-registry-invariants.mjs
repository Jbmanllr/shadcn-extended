import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  assembleRegistryObject,
  discoverManifestPaths,
  serializeRegistry,
} from "./build-registry.mjs"
import { extractImportSpecifiers, walkFiles } from "./lib/registry-scan.mjs"

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const registryBaseDir = path.join(rootDir, "registry", "base")
const stockUiDir = path.join(rootDir, "src", "components", "ui")
const rootRegistryPath = path.join(rootDir, "registry.json")
const packageJsonPath = path.join(rootDir, "package.json")

const FORBIDDEN_PACKAGES = [
  "@radix-ui/",
  "vaul",
  "motion/react",
  "motion",
  "framer-motion",
  "cmdk",
]

const BARREL_FILENAMES = new Set([
  "index.ts",
  "index.tsx",
  "index.js",
  "index.jsx",
  "index.mjs",
  "index.cjs",
])

const RESERVED_STOCK_FILENAMES = new Set(["utils.ts", "utils.tsx"])

const FORBIDDEN_REGISTRY_DEPENDENCIES = new Set(["command"])

function isForbiddenSpecifier(specifier) {
  return FORBIDDEN_PACKAGES.some((pkg) =>
    pkg.endsWith("/")
      ? specifier.startsWith(pkg)
      : specifier === pkg || specifier.startsWith(`${pkg}/`),
  )
}

export function validateImportSpecifier(specifier, relPath) {
  if (isForbiddenSpecifier(specifier)) {
    return `Forbidden import "${specifier}" in ${relPath}`
  }
  if (specifier === "@base-ui/react") {
    return `Root "@base-ui/react" barrel import forbidden (use subpath imports like "@base-ui/react/dialog"): ${relPath}`
  }
  if (specifier === "date-fns") {
    return `Root "date-fns" barrel import forbidden (use subpath imports like "date-fns/startOfMonth"): ${relPath}`
  }
  return null
}

export function validateManifestRegistryDependency(regDep, relManifest) {
  if (regDep.startsWith("./") || regDep.startsWith("../")) {
    return `Relative registryDependency "${regDep}" is forbidden in ${relManifest}`
  }
  if (FORBIDDEN_REGISTRY_DEPENDENCIES.has(regDep)) {
    return `Forbidden host registryDependency "${regDep}" (pulls cmdk / @radix-ui/*) in ${relManifest}`
  }
  return null
}

const FORBIDDEN_CSS_VARS_KEYS = new Set(["light", "dark", ":root", ".dark"])

const CAPABILITY_ISOLATION_RULES = [
  {
    root: "responsive-faceted-filter",
    forbiddenRegistryDeps: [
      "responsive-filters",
      "responsive-action-sheet",
      "responsive-command",
    ],
    forbiddenPackages: [],
  },
  {
    root: "responsive-command",
    forbiddenRegistryDeps: ["selection-commit", "command"],
    forbiddenPackages: ["cmdk", "@radix-ui/"],
  },
  {
    root: "responsive-context-menu",
    forbiddenRegistryDeps: ["dropdown-menu"],
    forbiddenPackages: [],
  },
]

function normalizeRegistryDepName(regDep) {
  if (typeof regDep !== "string") {
    return ""
  }
  const trimmed = regDep.trim()
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const parsed = new URL(trimmed)
      const base = path.posix.basename(parsed.pathname)
      return base.endsWith(".json") ? base.slice(0, -".json".length) : base
    } catch {
      return trimmed
    }
  }
  if (trimmed.includes("/")) {
    const base = trimmed.slice(trimmed.lastIndexOf("/") + 1)
    return base.endsWith(".json") ? base.slice(0, -".json".length) : base
  }
  return trimmed
}

function matchesPackagePattern(specifier, pattern) {
  if (pattern.endsWith("/")) {
    return specifier.startsWith(pattern)
  }
  return specifier === pattern || specifier.startsWith(`${pattern}/`)
}

export function validateCapabilityIsolation(items) {
  const errors = []
  const itemByName = new Map()
  for (const item of items ?? []) {
    if (typeof item?.name === "string" && item.name.length > 0) {
      itemByName.set(item.name, item)
    }
  }

  for (const rule of CAPABILITY_ISOLATION_RULES) {
    const rootItem = itemByName.get(rule.root)
    if (!rootItem) {
      continue
    }

    const forbiddenRegDepSet = new Set(rule.forbiddenRegistryDeps)
    const visited = new Set([rule.root])
    const queue = [rootItem]

    while (queue.length > 0) {
      const current = queue.shift()

      for (const depField of ["dependencies", "devDependencies"]) {
        for (const dep of current[depField] ?? []) {
          for (const forbiddenPkg of rule.forbiddenPackages) {
            if (matchesPackagePattern(dep, forbiddenPkg)) {
              errors.push(
                `Capability isolation violation: "${rule.root}" pulls forbidden package "${dep}" (matching "${forbiddenPkg}") via "${current.name}" (${depField})`,
              )
            }
          }
        }
      }

      for (const file of current.files ?? []) {
        if (typeof file?.content !== "string") {
          continue
        }
        for (const spec of extractImportSpecifiers(file.content)) {
          for (const forbiddenPkg of rule.forbiddenPackages) {
            if (matchesPackagePattern(spec, forbiddenPkg)) {
              errors.push(
                `Capability isolation violation: "${rule.root}" imports forbidden package "${spec}" (matching "${forbiddenPkg}") in "${current.name}" (${file.path ?? "file"})`,
              )
            }
          }
        }
      }

      for (const rawRegDep of current.registryDependencies ?? []) {
        const depName = normalizeRegistryDepName(rawRegDep)
        if (forbiddenRegDepSet.has(depName)) {
          errors.push(
            `Capability isolation violation: "${rule.root}" transitively depends on forbidden registry item "${depName}" via "${current.name}"`,
          )
        }
        if (depName && !visited.has(depName)) {
          visited.add(depName)
          const nextItem = itemByName.get(depName)
          if (nextItem) {
            queue.push(nextItem)
          }
        }
      }
    }
  }

  return errors
}

export function validateManifestItemMetadata(item, relManifest) {
  const errors = []

  if (typeof item.title !== "string" || item.title.trim().length === 0) {
    errors.push(
      `Manifest "${item.name}" missing non-empty "title": ${relManifest}`,
    )
  }

  if (
    typeof item.description !== "string" ||
    item.description.trim().length === 0
  ) {
    errors.push(
      `Manifest "${item.name}" missing non-empty "description": ${relManifest}`,
    )
  }

  if (
    !Array.isArray(item.categories) ||
    item.categories.length === 0 ||
    item.categories.some(
      (cat) => typeof cat !== "string" || cat.trim().length === 0,
    )
  ) {
    errors.push(
      `Manifest "${item.name}" missing non-empty string array "categories": ${relManifest}`,
    )
  }

  if (typeof item.docs !== "string" || item.docs.trim().length === 0) {
    errors.push(
      `Manifest "${item.name}" missing non-empty "docs": ${relManifest}`,
    )
  } else if (!/base-\*/i.test(item.docs) || !/Base UI/i.test(item.docs)) {
    errors.push(
      `Manifest "${item.name}" "docs" must state the Base UI (\`base-*\`) requirement: ${relManifest}`,
    )
  }

  if (
    typeof item.meta !== "object" ||
    item.meta === null ||
    Array.isArray(item.meta) ||
    item.meta.base !== "base" ||
    typeof item.meta.tier !== "number"
  ) {
    errors.push(
      `Manifest "${item.name}" missing valid "meta" ({ base: "base", tier: number }): ${relManifest}`,
    )
  }

  if (item.cssVars !== undefined) {
    if (typeof item.cssVars !== "object" || item.cssVars === null) {
      errors.push(
        `Manifest "${item.name}" has invalid "cssVars": ${relManifest}`,
      )
    } else {
      for (const [key, value] of Object.entries(item.cssVars)) {
        if (
          FORBIDDEN_CSS_VARS_KEYS.has(key) &&
          value !== undefined &&
          value !== null &&
          Object.keys(value).length > 0
        ) {
          errors.push(
            `Manifest "${item.name}" must not define :root/.dark "cssVars.${key}": ${relManifest}`,
          )
        }
      }
    }
  }

  return errors
}

function main() {
  const errors = []

  // 1. Check root package.json for forbidden dependencies.
  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"))
  for (const section of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
  ]) {
    const deps = pkg[section] ?? {}
    for (const depName of Object.keys(deps)) {
      if (isForbiddenSpecifier(depName)) {
        errors.push(
          `Forbidden dependency "${depName}" in package.json (${section})`,
        )
      }
    }
  }

  // 2. Collect stock shadcn/ui primitive basenames for collision checks.
  const stockBasenames = new Set(RESERVED_STOCK_FILENAMES)
  if (fs.existsSync(stockUiDir)) {
    for (const entry of fs.readdirSync(stockUiDir, { withFileTypes: true })) {
      if (entry.isFile()) {
        stockBasenames.add(entry.name)
      }
    }
  }

  // 3. Scan authored files under registry/base/.
  const registryFiles = walkFiles(registryBaseDir)
  for (const filePath of registryFiles) {
    const relPath = path.relative(rootDir, filePath)
    const baseName = path.basename(filePath)

    if (BARREL_FILENAMES.has(baseName)) {
      errors.push(`Barrel file forbidden under registry/base/: ${relPath}`)
    }

    if (/\.(ts|tsx|js|jsx|mjs)$/.test(baseName)) {
      if (stockBasenames.has(baseName)) {
        errors.push(
          `Authored file collides with stock shadcn/ui filename "${baseName}": ${relPath}`,
        )
      }

      const content = fs.readFileSync(filePath, "utf8")
      const specifiers = extractImportSpecifiers(content)
      for (const spec of specifiers) {
        const importError = validateImportSpecifier(spec, relPath)
        if (importError !== null) {
          errors.push(importError)
        }
      }
    }
  }

  // 4. Validate per-item manifests.
  const manifestEntries = discoverManifestPaths()
  if (manifestEntries.length === 0) {
    errors.push("No per-item *.manifest.json files found under registry/base/")
  }

  for (const { fullPath } of manifestEntries) {
    const relManifest = path.relative(rootDir, fullPath)
    const item = JSON.parse(fs.readFileSync(fullPath, "utf8"))

    if (item.type === "registry:example") {
      errors.push(
        `Manifest "${item.name}" uses forbidden type "registry:example" (use "registry:component"): ${relManifest}`,
      )
    }

    errors.push(...validateManifestItemMetadata(item, relManifest))

    for (const depField of ["dependencies", "devDependencies"]) {
      for (const dep of item[depField] ?? []) {
        if (isForbiddenSpecifier(dep)) {
          errors.push(
            `Forbidden package "${dep}" in ${relManifest} (${depField})`,
          )
        }
      }
    }

    for (const regDep of item.registryDependencies ?? []) {
      const regDepError = validateManifestRegistryDependency(
        regDep,
        relManifest,
      )
      if (regDepError !== null) {
        errors.push(regDepError)
      }
    }

    for (const file of item.files ?? []) {
      const targetFullPath = path.join(rootDir, file.path)
      if (!fs.existsSync(targetFullPath)) {
        errors.push(
          `Manifest ${relManifest} references missing file: ${file.path}`,
        )
      }

      if (/\.(ts|tsx)$/.test(file.path)) {
        if (file.type === "registry:file" || file.type === "registry:item") {
          errors.push(
            `Forbidden type "${file.type}" on TypeScript/React file "${file.path}" in ${relManifest}`,
          )
        }
      }

      const fileBase = path.basename(file.path)
      if (BARREL_FILENAMES.has(fileBase)) {
        errors.push(
          `Manifest ${relManifest} emits forbidden barrel file: ${file.path}`,
        )
      }
      if (stockBasenames.has(fileBase)) {
        errors.push(
          `Manifest ${relManifest} collides with stock primitive filename "${fileBase}": ${file.path}`,
        )
      }
    }
  }

  // 5. Verify root registry.json matches deterministic assembly and capability isolation.
  const assembled = assembleRegistryObject()
  errors.push(...validateCapabilityIsolation(assembled.items))

  const expected = serializeRegistry(assembled)
  if (!fs.existsSync(rootRegistryPath)) {
    errors.push(
      "Missing root registry.json (run `pnpm registry:sync` to generate)",
    )
  } else {
    const actual = fs.readFileSync(rootRegistryPath, "utf8")
    if (actual !== expected) {
      errors.push(
        "Root registry.json is out of sync with per-item manifests (run `pnpm registry:sync`)",
      )
    }
  }

  if (errors.length > 0) {
    console.error("Registry invariant check failed:\n")
    for (const err of errors) {
      console.error(`  - ${err}`)
    }
    process.exit(1)
  }

  console.log(
    `Registry invariants passed (${manifestEntries.length} item manifest(s) verified).`,
  )
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main()
}
