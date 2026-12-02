import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  assembleRegistryObject,
  discoverManifestPaths,
  serializeRegistry,
} from "./build-registry.mjs"
import { validateCapabilityIsolation } from "./lib/capability-isolation.mjs"
import {
  BARREL_FILENAMES,
  extractImportSpecifiers,
  getNpmPackageName,
  INTERNAL_GITHUB_PREFIX,
  isPackageMatch,
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  walkFiles,
} from "./lib/registry-scan.mjs"

const rootDir = ROOT_DIR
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

const RESERVED_STOCK_FILENAMES = new Set(["utils.ts", "utils.tsx"])

const FORBIDDEN_REGISTRY_DEPENDENCIES = new Set(["command"])

const IMPLICIT_PEER_PACKAGES = new Set(["react", "react-dom"])

function isForbiddenSpecifier(specifier) {
  return FORBIDDEN_PACKAGES.some((pkg) => isPackageMatch(specifier, pkg))
}

function toPosixPath(filePath) {
  return filePath.split(path.sep).join("/")
}

function stripTsExtension(specifier) {
  return specifier.replace(/\.(?:tsx?|jsx?|mjs|cjs)$/, "")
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

export function validateLayerImport(
  importerRelPath,
  specifier,
  { foundationUiNames = new Set(), stockUiNames = new Set() } = {},
) {
  const relPosix = toPosixPath(importerRelPath)
  if (!relPosix.startsWith("registry/base/")) {
    return null
  }

  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    return `Relative import "${specifier}" is forbidden in registry source (use consumer-identical @/* aliases): ${relPosix}`
  }

  if (!specifier.startsWith("@/")) {
    return null
  }

  const subPath = relPosix.slice("registry/base/".length)

  if (subPath.startsWith("lib/")) {
    if (!specifier.startsWith("@/lib/")) {
      return `Layer violation: lib module ${relPosix} may only import @/lib/* (found "${specifier}")`
    }
    return null
  }

  if (subPath.startsWith("hooks/")) {
    if (!specifier.startsWith("@/lib/") && !specifier.startsWith("@/hooks/")) {
      return `Layer violation: hook module ${relPosix} may only import @/lib/* or @/hooks/* (found "${specifier}")`
    }
    return null
  }

  if (subPath.startsWith("ui/foundation/")) {
    if (specifier.startsWith("@/components/ui/")) {
      const targetName = stripTsExtension(
        specifier.slice("@/components/ui/".length),
      )
      if (!foundationUiNames.has(targetName) && !stockUiNames.has(targetName)) {
        return `Layer violation: foundation UI ${relPosix} must not depend on higher-layer UI "${specifier}"`
      }
    } else if (
      !specifier.startsWith("@/lib/") &&
      !specifier.startsWith("@/hooks/")
    ) {
      return `Layer violation: foundation UI ${relPosix} must not import "${specifier}"`
    }
    return null
  }

  if (subPath.startsWith("ui/")) {
    if (
      !specifier.startsWith("@/lib/") &&
      !specifier.startsWith("@/hooks/") &&
      !specifier.startsWith("@/components/ui/")
    ) {
      return `Layer violation: registry UI ${relPosix} must not import "${specifier}"`
    }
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

export { validateCapabilityIsolation } from "./lib/capability-isolation.mjs"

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

function filePathToConsumerAlias(fileRelPath) {
  const relPosix = toPosixPath(fileRelPath)
  const baseNoExt = stripTsExtension(path.posix.basename(relPosix))
  if (relPosix.startsWith("registry/base/lib/")) {
    return `@/lib/${baseNoExt}`
  }
  if (relPosix.startsWith("registry/base/hooks/")) {
    return `@/hooks/${baseNoExt}`
  }
  if (relPosix.startsWith("registry/base/ui/")) {
    return `@/components/ui/${baseNoExt}`
  }
  if (relPosix.startsWith("registry/base/examples/")) {
    return `@/components/${baseNoExt}`
  }
  return null
}

export function validateManifestFilesCoverage(
  manifestEntries,
  registryFiles,
  scanRootDir = rootDir,
) {
  const errors = []
  const discoveredManifestSet = new Set(
    manifestEntries.map((entry) => path.resolve(entry.fullPath)),
  )
  const claimedSourcePaths = new Set()

  for (const { fullPath } of manifestEntries) {
    const relManifest = toPosixPath(path.relative(scanRootDir, fullPath))
    const item = JSON.parse(fs.readFileSync(fullPath, "utf8"))
    for (const file of item.files ?? []) {
      if (typeof file.path !== "string") {
        continue
      }
      const absTarget = path.resolve(scanRootDir, file.path)
      claimedSourcePaths.add(absTarget)

      const filePosix = toPosixPath(file.path)
      const uiMatch = /^registry\/base\/ui\/.+\/([^/]+)$/.exec(filePosix)
      if (uiMatch) {
        const expectedTarget = `@ui/${uiMatch[1]}`
        if (file.target !== expectedTarget) {
          errors.push(
            `Manifest ${relManifest} nested UI file "${filePosix}" must declare target "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
          )
        }
      }
    }
  }

  for (const filePath of registryFiles) {
    const absPath = path.resolve(filePath)
    const relPath = toPosixPath(path.relative(scanRootDir, absPath))
    const baseName = path.basename(absPath)

    if (baseName.endsWith(".manifest.json")) {
      if (!discoveredManifestSet.has(absPath)) {
        errors.push(
          `Undiscovered manifest outside CATEGORY_ORDER directories: ${relPath}`,
        )
      }
      continue
    }

    if (
      SOURCE_EXTENSIONS_RE.test(baseName) &&
      !claimedSourcePaths.has(absPath)
    ) {
      errors.push(
        `Orphan registry source file not claimed by any manifest: ${relPath}`,
      )
    }
  }

  return errors
}

export function validateManifestDependencySync(
  items,
  { rootDir: scanRootDir = rootDir, stockUiNames = new Set() } = {},
) {
  const errors = []
  const itemByName = new Map()
  const aliasToOwner = new Map()

  for (const item of items) {
    if (typeof item?.name !== "string") {
      continue
    }
    itemByName.set(item.name, item)
    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      const alias = filePathToConsumerAlias(file.path)
      if (alias) {
        const existingOwner = aliasToOwner.get(alias)
        if (existingOwner !== undefined && existingOwner !== item.name) {
          errors.push(
            `Consumer alias "${alias}" is claimed by multiple manifests: "${existingOwner}" and "${item.name}"`,
          )
        } else {
          aliasToOwner.set(alias, item.name)
        }
      }
    }
  }

  for (const item of items) {
    if (typeof item?.name !== "string") {
      continue
    }
    const declaredInternalDeps = new Set()
    const declaredHostDeps = new Set()

    for (const regDep of item.registryDependencies ?? []) {
      if (typeof regDep !== "string") {
        continue
      }
      if (regDep.startsWith(INTERNAL_GITHUB_PREFIX)) {
        const targetName = regDep.slice(INTERNAL_GITHUB_PREFIX.length)
        if (!itemByName.has(targetName)) {
          errors.push(
            `Manifest "${item.name}" references unknown internal registryDependency "${regDep}"`,
          )
        } else {
          declaredInternalDeps.add(targetName)
        }
      } else if (itemByName.has(regDep)) {
        errors.push(
          `Manifest "${item.name}" lists internal item "${regDep}" without "${INTERNAL_GITHUB_PREFIX}" prefix`,
        )
      } else if (
        !regDep.startsWith("http://") &&
        !regDep.startsWith("https://")
      ) {
        declaredHostDeps.add(regDep)
      }
    }

    const declaredNpmDeps = new Set(
      [...(item.dependencies ?? []), ...(item.devDependencies ?? [])].map(
        (dep) => {
          // Strip version specifiers like "react-day-picker@^10.0.0" or "@scope/pkg@1.0.0"
          if (dep.startsWith("@")) {
            const atIdx = dep.indexOf("@", 1)
            return atIdx > 0 ? dep.slice(0, atIdx) : dep
          }
          const atIdx = dep.indexOf("@")
          return atIdx > 0 ? dep.slice(0, atIdx) : dep
        },
      ),
    )

    const importedHostDeps = new Set()

    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      let content = file.content
      if (typeof content !== "string") {
        const fullPath = path.join(scanRootDir, file.path)
        if (!fs.existsSync(fullPath)) {
          continue
        }
        content = fs.readFileSync(fullPath, "utf8")
      }

      const specifiers = extractImportSpecifiers(content, file.path)
      for (const spec of specifiers) {
        if (spec.startsWith("@/")) {
          const normalized = stripTsExtension(spec)
          if (normalized === "@/lib/utils") {
            continue
          }
          const owner = aliasToOwner.get(normalized)
          if (owner) {
            if (owner !== item.name && !declaredInternalDeps.has(owner)) {
              errors.push(
                `Manifest "${item.name}" imports "${spec}" (owned by "${owner}") in ${file.path} without declaring "${INTERNAL_GITHUB_PREFIX}${owner}" in registryDependencies`,
              )
            }
            continue
          }
          if (normalized.startsWith("@/components/ui/")) {
            const hostName = normalized.slice("@/components/ui/".length)
            if (stockUiNames.has(hostName)) {
              importedHostDeps.add(hostName)
              if (!declaredHostDeps.has(hostName)) {
                errors.push(
                  `Manifest "${item.name}" imports host primitive "${spec}" in ${file.path} without declaring "${hostName}" in registryDependencies`,
                )
              }
              continue
            }
          }
          errors.push(
            `Manifest "${item.name}" has unresolved internal import "${spec}" in ${file.path}`,
          )
          continue
        }

        if (
          spec.startsWith("./") ||
          spec.startsWith("../") ||
          spec.startsWith("node:")
        ) {
          continue
        }

        const pkgName = getNpmPackageName(spec)
        if (IMPLICIT_PEER_PACKAGES.has(pkgName)) {
          continue
        }
        if (!declaredNpmDeps.has(pkgName)) {
          errors.push(
            `Manifest "${item.name}" imports npm package "${pkgName}" ("${spec}") in ${file.path} without declaring it in dependencies`,
          )
        }
      }
    }

    for (const hostDep of declaredHostDeps) {
      if (stockUiNames.has(hostDep) && !importedHostDeps.has(hostDep)) {
        errors.push(
          `Manifest "${item.name}" declares unused host registryDependency "${hostDep}"`,
        )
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

  // 2. Collect stock shadcn/ui primitive basenames for collision & sync checks.
  const stockBasenames = new Set(RESERVED_STOCK_FILENAMES)
  const stockUiNames = new Set()
  if (fs.existsSync(stockUiDir)) {
    for (const entry of fs.readdirSync(stockUiDir, { withFileTypes: true })) {
      if (entry.isFile()) {
        stockBasenames.add(entry.name)
        if (SOURCE_EXTENSIONS_RE.test(entry.name)) {
          stockUiNames.add(stripTsExtension(entry.name))
        }
      }
    }
  }

  // Collect foundation UI basenames for layer boundary checks.
  const foundationUiDir = path.join(registryBaseDir, "ui", "foundation")
  const foundationUiNames = new Set()
  if (fs.existsSync(foundationUiDir)) {
    for (const entry of fs.readdirSync(foundationUiDir, {
      withFileTypes: true,
    })) {
      if (entry.isFile() && SOURCE_EXTENSIONS_RE.test(entry.name)) {
        foundationUiNames.add(stripTsExtension(entry.name))
      }
    }
  }

  // 3. Scan authored files under registry/base/.
  const registryFiles = walkFiles(registryBaseDir)
  for (const filePath of registryFiles) {
    const relPath = toPosixPath(path.relative(rootDir, filePath))
    const baseName = path.basename(filePath)

    if (BARREL_FILENAMES.has(baseName)) {
      errors.push(`Barrel file forbidden under registry/base/: ${relPath}`)
    }

    if (SOURCE_EXTENSIONS_RE.test(baseName)) {
      if (stockBasenames.has(baseName)) {
        errors.push(
          `Authored file collides with stock shadcn/ui filename "${baseName}": ${relPath}`,
        )
      }

      const content = fs.readFileSync(filePath, "utf8")
      const specifiers = extractImportSpecifiers(content, relPath)
      for (const spec of specifiers) {
        const importError = validateImportSpecifier(spec, relPath)
        if (importError !== null) {
          errors.push(importError)
        }
        const layerError = validateLayerImport(relPath, spec, {
          foundationUiNames,
          stockUiNames,
        })
        if (layerError !== null) {
          errors.push(layerError)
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
    const relManifest = toPosixPath(path.relative(rootDir, fullPath))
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

  // 4b. Backward orphan file coverage & nested UI target checks.
  errors.push(
    ...validateManifestFilesCoverage(manifestEntries, registryFiles, rootDir),
  )

  // 5. Verify root registry.json matches deterministic assembly, dependency sync, and capability isolation.
  const assembledRegistry = assembleRegistryObject()
  const itemByName = new Map(
    assembledRegistry.items.map((item) => [item.name, item]),
  )
  errors.push(
    ...validateManifestDependencySync(assembledRegistry.items, {
      rootDir,
      stockUiNames,
    }),
  )
  errors.push(...validateCapabilityIsolation(itemByName, { rootDir }))

  const expected = serializeRegistry(assembledRegistry)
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
