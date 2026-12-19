import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse as parseYaml } from "yaml"

import {
  assembleRegistryObject,
  discoverManifestPaths,
  validateRegistryJsonFreshness,
} from "./build-registry.mjs"
import {
  buildInstallationGraph,
  stockUiInventory,
} from "./dependency-graph.mjs"
import { validateCapabilityIsolation } from "./lib/capability-isolation.mjs"
import {
  findForbiddenThemeSelectorsInManifestCss,
  findForbiddenThemeTokensInManifestCss,
  indexStylesheetRules,
} from "./lib/css-syntax.mjs"
import {
  validateCoreManifestPurity,
  validateCrossTargetIsolation,
} from "./lib/invariants/core-purity-invariants.mjs"
import { collectAdr0012BarIndicatorFiles } from "./lib/invariants/css-invariants.mjs"
import {
  validateManifestDepSpecifierConsistency,
  validateRscBoundaryPurity,
} from "./lib/invariants/governance-invariants.mjs"
import {
  readOverlayManifests,
  validateManifestCssMirrors,
  validateSplitSurfaceCssGovernance,
} from "./lib/invariants/manifest-css-governance.mjs"
import { hasUseClientDirective } from "./lib/invariants/source-context.mjs"
import {
  inspectPlaygroundSourceFile,
  inspectRegistrySourceFile,
} from "./lib/invariants/source-inspection.mjs"
import {
  ALLOWED_REACT_PACKAGES,
  BARREL_FILENAMES,
  buildRegistryCatalog,
  classifyRegistryItemKind,
  EXTENDED_UI_ALIAS_PREFIX,
  FORBIDDEN_PACKAGES,
  getNpmPackageName,
  getRegistryLayerRoot,
  INTERNAL_GITHUB_PREFIX,
  INTERNAL_UI_ITEMS,
  isPackageMatch,
  isRegistryExamplePath,
  isRegistryPath,
  isRegistryUiPath,
  parseSourceFile,
  readRegistryFileSpecifiers,
  registryPathToConsumerAlias,
  registryUiEntryName,
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  stripSourceExtension,
  toPosixPath,
  VALID_MANIFEST_ITEM_TYPES,
  VALID_REGISTRY_TIERS,
  VALID_SHADCN_TARGET_ALIASES,
  walkFiles,
} from "./lib/registry-scan.mjs"

const RESERVED_STOCK_FILENAMES = new Set(["utils.ts", "utils.tsx"])

const IMPLICIT_PEER_PACKAGES = new Set(ALLOWED_REACT_PACKAGES)

function isForbiddenSpecifier(specifier) {
  return FORBIDDEN_PACKAGES.some((pkg) => isPackageMatch(specifier, pkg))
}

function readPnpmYaml(file) {
  const content = fs.readFileSync(file, "utf8")
  try {
    const data = parseYaml(content, { stringKeys: true, mapAsMap: true })
    if (!(data instanceof Map)) throw new Error("Expected a YAML mapping")
    return data
  } catch (cause) {
    throw new Error(`Invalid YAML in ${file}: ${cause.message}`, { cause })
  }
}

function readWorkspacePackageGlobs(file) {
  const packages = readPnpmYaml(file).get("packages") ?? []
  if (!Array.isArray(packages) || packages.some((p) => typeof p !== "string")) {
    throw new Error(`Invalid packages in ${file}: expected a list of strings`)
  }
  return packages.map((pattern) => pattern.trim()).filter(Boolean)
}

function expandWorkspacePattern(scanRootDir, pattern) {
  const clean = pattern.replace(/^\.\//, "").replace(/\/+$/, "")
  if (clean.length === 0) {
    return []
  }
  const globPattern = clean === "." ? "package.json" : `${clean}/package.json`
  const matches = fs.globSync(globPattern, {
    cwd: scanRootDir,
    exclude: (entry) => {
      const segs = toPosixPath(String(entry)).split("/")
      return segs.includes("node_modules") || segs.includes(".git")
    },
  })
  const results = []
  for (const relMatch of matches) {
    const posixRel = toPosixPath(String(relMatch))
    const segs = posixRel.split("/")
    if (segs.includes("node_modules") || segs.includes(".git")) {
      continue
    }
    const fullPath = path.resolve(scanRootDir, String(relMatch))
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      results.push(fullPath)
    }
  }
  return results
}

function discoverWorkspacePackageJsonPaths(scanRootDir = ROOT_DIR) {
  const found = new Set()
  const workspaceMembers = new Set()
  const rootPkg = path.join(scanRootDir, "package.json")
  const resolvedRootPkg =
    fs.existsSync(rootPkg) && fs.statSync(rootPkg).isFile()
      ? path.resolve(rootPkg)
      : null
  if (resolvedRootPkg !== null) {
    found.add(resolvedRootPkg)
  }

  const workspaceFile = path.join(scanRootDir, "pnpm-workspace.yaml")
  const hasWorkspaceFile = fs.existsSync(workspaceFile)
  const patterns = hasWorkspaceFile
    ? readWorkspacePackageGlobs(workspaceFile)
    : ["apps/*"]

  const excluded = new Set()
  for (const pattern of patterns) {
    if (pattern.startsWith("!")) {
      for (const p of expandWorkspacePattern(scanRootDir, pattern.slice(1))) {
        excluded.add(path.resolve(p))
      }
      continue
    }
    for (const p of expandWorkspacePattern(scanRootDir, pattern)) {
      const resolved = path.resolve(p)
      found.add(resolved)
      if (
        resolved !== resolvedRootPkg ||
        pattern.replace(/^\.\//, "") === "."
      ) {
        workspaceMembers.add(resolved)
      }
    }
  }

  if (hasWorkspaceFile) {
    const activeMembers = [...workspaceMembers].filter((p) => !excluded.has(p))
    if (activeMembers.length === 0) {
      throw new Error(
        `pnpm-workspace.yaml at "${workspaceFile}" yielded zero workspace packages (parsed patterns: ${JSON.stringify(patterns)}).`,
      )
    }
  }

  return [...found]
    .filter((p) => !excluded.has(p))
    .sort((a, b) => a.localeCompare(b, "en"))
}

function validateWorkspaceManifests(scanRootDir = ROOT_DIR) {
  const errors = []
  const pkgPaths = discoverWorkspacePackageJsonPaths(scanRootDir)
  for (const pkgPath of pkgPaths) {
    const relPkg = toPosixPath(path.relative(scanRootDir, pkgPath))
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"))
    for (const section of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      const deps = pkg[section] ?? {}
      for (const [depName, depSpec] of Object.entries(deps)) {
        if (isForbiddenSpecifier(depName)) {
          errors.push(
            `Forbidden dependency "${depName}" in ${relPkg} (${section})`,
          )
        }
        if (typeof depSpec === "string") {
          const trimmedSpec = depSpec.trim()
          if (trimmedSpec.startsWith("npm:")) {
            const aliasedTarget = trimmedSpec.slice("npm:".length)
            if (isForbiddenSpecifier(aliasedTarget)) {
              errors.push(
                `Forbidden aliased dependency "${depName}" -> "${trimmedSpec}" in ${relPkg} (${section})`,
              )
            }
          }
        }
      }
    }
  }
  return errors
}

function isForbiddenResolution(rawKey) {
  const candidate = rawKey.startsWith("/") ? rawKey.slice(1) : rawKey
  const npmAliasIdx = candidate.indexOf("@npm:")
  return (
    isForbiddenSpecifier(candidate) ||
    (npmAliasIdx >= 0 &&
      isForbiddenSpecifier(candidate.slice(npmAliasIdx + "@npm:".length)))
  )
}

function validateLockfileForbiddenPackages(targetLockfilePath) {
  if (!fs.existsSync(targetLockfilePath)) {
    return [`Missing pnpm-lock.yaml at ${targetLockfilePath}`]
  }
  let lockfile
  try {
    lockfile = readPnpmYaml(targetLockfilePath)
  } catch (error) {
    return [error.message]
  }

  const errors = []
  const seenKeys = new Set()
  for (const [section, entries] of lockfile) {
    if (section !== "packages" && section !== "snapshots") continue
    if (!(entries instanceof Map)) {
      errors.push(
        `Invalid ${section} in ${targetLockfilePath}: expected a mapping`,
      )
      continue
    }
    for (const rawKey of entries.keys()) {
      if (seenKeys.has(rawKey)) continue
      seenKeys.add(rawKey)
      if (isForbiddenResolution(rawKey)) {
        errors.push(
          `Forbidden resolved package "${rawKey}" in pnpm-lock.yaml (${section})`,
        )
      }
    }
  }

  return errors
}

function validateConsumerAlias(specifier, relPath) {
  if (specifier.startsWith("@/") && specifier.split(/[\\/]/).includes("..")) {
    return `Layer violation: consumer alias "${specifier}" must not traverse parent directories in ${relPath}`
  }
  return null
}

export function validateImportSpecifier(specifier, relPath) {
  const aliasError = validateConsumerAlias(specifier, relPath)
  if (aliasError) return aliasError
  if (isForbiddenSpecifier(specifier)) {
    return `Forbidden import "${specifier}" in ${relPath}`
  }
  if (specifier === "@base-ui/react") {
    return `Root "@base-ui/react" barrel import forbidden (use subpath imports like "@base-ui/react/dialog"): ${relPath}`
  }
  if (specifier === "date-fns") {
    return `Root "date-fns" barrel import forbidden (use subpath imports like "date-fns/startOfMonth"): ${relPath}`
  }
  if (
    toPosixPath(relPath).startsWith("apps/docs/src/playgrounds/") &&
    (specifier === "react-router" ||
      specifier.startsWith("react-router/") ||
      specifier.startsWith("fumadocs-") ||
      specifier.startsWith("@fumadocs/"))
  ) {
    return `Layer violation: pure playground module ${relPath} must not import router/docs package "${specifier}"`
  }
  return null
}

// A foundation can have an installable entry of its own without being public.
function validatePublicUiImport(
  relPath,
  specifier,
  nonEntryUiAliases,
  nonEntryCoreAliases,
) {
  const target = specifier.split("?")[0]
  const alias = target.startsWith(".")
    ? registryPathToConsumerAlias(
        path.posix.join(path.posix.dirname(relPath), target),
      )
    : isRegistryPath(target)
      ? registryPathToConsumerAlias(target)
      : target
  if (!alias) return null

  const normalizedAlias = stripSourceExtension(alias)
  const nonEntryCore = nonEntryCoreAliases?.get(normalizedAlias)
  if (nonEntryCore) {
    return `Layer violation: docs module ${relPath} must not import non-entry internal core module "${specifier}" (import "${nonEntryCore.entryAlias ?? nonEntryCore.owner}" instead)`
  }
  if (!alias.startsWith(EXTENDED_UI_ALIAS_PREFIX)) return null

  const name = stripSourceExtension(path.posix.basename(alias))
  const split = nonEntryUiAliases?.get(EXTENDED_UI_ALIAS_PREFIX + name)
  if (INTERNAL_UI_ITEMS.has(split?.owner ?? name)) {
    return `Layer violation: ${relPath} must not import internal UI item "${specifier}" (use a public component instead)`
  }
  if (split) {
    return `Layer violation: docs module ${relPath} must not import non-entry internal UI module "${specifier}" (import "${EXTENDED_UI_ALIAS_PREFIX}${registryUiEntryName(split.owner)}" instead)`
  }
  return null
}

export function validateLayerImport(importerRelPath, specifier) {
  const relPosix = toPosixPath(importerRelPath)
  const layerRoot = getRegistryLayerRoot(relPosix)
  if (layerRoot === null || layerRoot === "base") {
    return null
  }

  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    return `Relative import "${specifier}" is forbidden in registry source (use consumer-identical @/* aliases): ${relPosix}`
  }

  if (!specifier.startsWith("@/")) {
    return null
  }

  const subPath = relPosix.slice(`registry/${layerRoot}/`.length)

  if (layerRoot === "core") {
    if (subPath.startsWith("lib/")) {
      if (!specifier.startsWith("@/lib/")) {
        return `Layer violation: lib module ${relPosix} may only import @/lib/* (found "${specifier}")`
      }
      return null
    }

    if (subPath.startsWith("hooks/")) {
      if (
        !specifier.startsWith("@/lib/") &&
        !specifier.startsWith("@/hooks/")
      ) {
        return `Layer violation: hook module ${relPosix} may only import @/lib/* or @/hooks/* (found "${specifier}")`
      }
      return null
    }

    if (subPath.startsWith("providers/")) {
      if (
        !specifier.startsWith("@/lib/") &&
        !specifier.startsWith("@/hooks/")
      ) {
        return `Layer violation: core provider ${relPosix} may only import @/lib/* or @/hooks/* (found "${specifier}")`
      }
      return null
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
    return null
  }

  if (subPath.startsWith("examples/")) {
    if (
      !specifier.startsWith("@/lib/") &&
      !specifier.startsWith("@/hooks/") &&
      !specifier.startsWith("@/components/ui/") &&
      !specifier.startsWith("@/components/")
    ) {
      return `Layer violation: registry example ${relPosix} must not import "${specifier}"`
    }
    return validatePublicUiImport(relPosix, specifier)
  }

  return null
}

const FORBIDDEN_CSS_VARS_KEYS = new Set(["light", "dark", ":root", ".dark"])

export function validateManifestItemMetadata(item, relManifest) {
  const errors = []

  const manifestFileName = path.posix.basename(toPosixPath(relManifest))
  if (manifestFileName.endsWith(".manifest.json")) {
    const expectedName = manifestFileName.slice(0, -".manifest.json".length)
    if (item.name !== expectedName) {
      errors.push(
        `Manifest "${item.name}" name does not match manifest filename "${expectedName}": ${relManifest}`,
      )
    }
  }

  if (item.type === "registry:example") {
    errors.push(
      `Manifest "${item.name}" uses forbidden type "registry:example" (use "registry:component"): ${relManifest}`,
    )
  } else if (
    typeof item.type !== "string" ||
    !VALID_MANIFEST_ITEM_TYPES.has(item.type)
  ) {
    errors.push(
      `Manifest "${item.name}" has invalid "type" (${JSON.stringify(item.type)}; expected one of ${[...VALID_MANIFEST_ITEM_TYPES].join(", ")}): ${relManifest}`,
    )
  } else {
    const { error: kindError } = classifyRegistryItemKind(item)
    if (kindError !== null) {
      errors.push(`${kindError}: ${relManifest}`)
    }
  }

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
    !VALID_REGISTRY_TIERS.has(item.meta.tier)
  ) {
    errors.push(
      `Manifest "${item.name}" missing valid "meta" ({ base: "base", tier: 1 | 2 | 3 }): ${relManifest}`,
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

  if (item.type === "registry:style") {
    if (
      item.files !== undefined &&
      (!Array.isArray(item.files) || item.files.length > 0)
    ) {
      errors.push(
        `Manifest "${item.name}" of type "registry:style" must not declare "files" (functional CSS-only): ${relManifest}`,
      )
    }
    if (
      !item.css ||
      typeof item.css !== "object" ||
      Array.isArray(item.css) ||
      Object.keys(item.css).length === 0
    ) {
      errors.push(
        `Manifest "${item.name}" of type "registry:style" must declare a non-empty "css" object: ${relManifest}`,
      )
    } else {
      for (const hit of findForbiddenThemeSelectorsInManifestCss(item.css)) {
        errors.push(
          `Manifest "${item.name}" of type "registry:style" must not define theme selector "${hit.token}" ("${hit.selector}"): ${relManifest}`,
        )
      }
      for (const hit of findForbiddenThemeTokensInManifestCss(item.css)) {
        errors.push(
          `Manifest "${item.name}" of type "registry:style" must not define non-functional theme ${hit.kind} "${hit.token}" ("${hit.selector}"): ${relManifest}`,
        )
      }
    }
  }

  return errors
}

const CORE_SCOPED_TARGET_RULES = [
  {
    kind: "lib",
    pattern: /^registry\/core\/lib\/(?:(.+)\/)?([^/]+)$/,
    targetAlias: "@lib",
  },
  {
    kind: "hook",
    pattern: /^registry\/core\/hooks\/(?:(.+)\/)?([^/]+)$/,
    targetAlias: "@hooks",
  },
]

function validateCoreScopedFileTarget(file, filePosix, relManifest, errors) {
  for (const { kind, pattern, targetAlias } of CORE_SCOPED_TARGET_RULES) {
    const match = pattern.exec(filePosix)
    if (!match) continue
    const expectedTarget = `${targetAlias}/${match[2]}`
    if (match[1] !== undefined) {
      if (file.target !== expectedTarget) {
        errors.push(
          `Manifest ${relManifest} nested ${kind} file "${filePosix}" must declare target "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
        )
      }
    } else if (file.target !== undefined && file.target !== expectedTarget) {
      errors.push(
        `Manifest ${relManifest} ${kind} file "${filePosix}" must omit target or declare "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
      )
    }
    return
  }
}

export function validateManifestFilesCoverage(
  manifestEntries,
  registryFiles,
  scanRootDir = ROOT_DIR,
) {
  const errors = []
  const discoveredManifestSet = new Set(
    manifestEntries.map((entry) => path.resolve(entry.fullPath)),
  )
  const claimedSourcePaths = new Set()

  for (const entry of manifestEntries) {
    const { fullPath } = entry
    const relManifest = toPosixPath(path.relative(scanRootDir, fullPath))
    const item =
      entry.item !== undefined
        ? entry.item
        : JSON.parse(fs.readFileSync(fullPath, "utf8"))
    let hasExampleFile = false
    for (const file of item.files ?? []) {
      if (typeof file.path !== "string") {
        continue
      }
      const absTarget = path.resolve(scanRootDir, file.path)
      claimedSourcePaths.add(absTarget)

      const filePosix = toPosixPath(file.path)
      if (typeof file.target === "string") {
        const aliasMatch = /^@([^/]+)\//.exec(file.target)
        if (aliasMatch && !VALID_SHADCN_TARGET_ALIASES.has(aliasMatch[1])) {
          errors.push(
            `Manifest ${relManifest} file "${filePosix}" declares unknown shadcn target alias "@${aliasMatch[1]}/" (valid: ${[...VALID_SHADCN_TARGET_ALIASES].map((alias) => `@${alias}/`).join(", ")})`,
          )
        }
      }

      if (
        isRegistryUiPath(filePosix) ||
        filePosix.startsWith("registry/core/providers/")
      ) {
        const expectedTarget = `@ui/shadcn-extended/${path.posix.basename(filePosix)}`
        if (file.target !== expectedTarget) {
          errors.push(
            `Manifest ${relManifest} UI file "${filePosix}" must declare target "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
          )
        }
      }

      validateCoreScopedFileTarget(file, filePosix, relManifest, errors)

      if (isRegistryExamplePath(filePosix)) {
        hasExampleFile = true
        const expectedTarget = `@components/${path.posix.basename(filePosix)}`
        if (file.target !== undefined && file.target !== expectedTarget) {
          errors.push(
            `Manifest ${relManifest} example file "${filePosix}" must omit target or declare "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
          )
        }
      }
    }

    if (
      hasExampleFile &&
      (!Array.isArray(item.categories) || !item.categories.includes("demo"))
    ) {
      errors.push(
        `Manifest ${relManifest} owns example file(s) and must include "demo" in categories`,
      )
    }
  }

  for (const filePath of registryFiles) {
    const absPath = path.resolve(filePath)
    const relPath = toPosixPath(path.relative(scanRootDir, absPath))
    const baseName = path.basename(absPath)

    if (baseName.endsWith(".manifest.json")) {
      if (!discoveredManifestSet.has(absPath)) {
        errors.push(
          `Undiscovered manifest outside MANIFEST_CATEGORY_SUBDIRS directories: ${relPath}`,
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

function collectConsumerGlobInventory(
  scanRootDir,
  catalog,
  consumerSourceFiles,
) {
  const files = new Set()
  for (const dir of ["registry", "src"]) {
    for (const filePath of walkFiles(path.join(scanRootDir, dir))) {
      if (SOURCE_EXTENSIONS_RE.test(filePath)) {
        files.add(toPosixPath(path.relative(scanRootDir, filePath)))
      }
    }
  }
  for (const { relPath } of consumerSourceFiles) {
    files.add(relPath)
  }
  for (const entry of catalog.entries) {
    for (const file of entry.files) {
      files.add(file.sourcePath)
    }
  }
  return [...files].sort()
}

export function validateWorkspaceConsumers(
  scanRootDir = ROOT_DIR,
  items = assembleRegistryObject({ rootDir: scanRootDir }).items,
  { catalog = buildRegistryCatalog(items) } = {},
) {
  const aliases = catalog.nonEntryUiAliases
  const coreAliases = catalog.nonEntryCoreAliases
  const roots = ["apps/docs/src", "tests", "apps/docs/tests"]
  const consumerSourceFiles = []
  for (const dir of roots) {
    for (const filePath of walkFiles(path.join(scanRootDir, dir))) {
      if (!SOURCE_EXTENSIONS_RE.test(filePath)) continue
      consumerSourceFiles.push({
        filePath,
        relPath: toPosixPath(path.relative(scanRootDir, filePath)),
      })
    }
  }
  const workspaceFiles = collectConsumerGlobInventory(
    scanRootDir,
    catalog,
    consumerSourceFiles,
  )
  const errors = []
  for (const { filePath, relPath } of consumerSourceFiles) {
    const docs = relPath.startsWith("apps/docs/src/")
    if (docs && relPath.split("/").includes(".generated")) continue

    const content = fs.readFileSync(filePath, "utf8")
    const { specifiers, errors: sourceErrors } = inspectPlaygroundSourceFile(
      content,
      relPath,
      { workspaceFiles },
    )
    for (const spec of specifiers) {
      // Tests exercise internal UI directly but share the alias and time boundaries.
      const error = docs
        ? (validateImportSpecifier(spec, relPath) ??
          validatePublicUiImport(relPath, spec, aliases, coreAliases))
        : validateConsumerAlias(spec, relPath)
      if (error) errors.push(error)
    }
    errors.push(...sourceErrors)
  }

  return errors
}

export function validateManifestDependencySync(
  items,
  {
    rootDir: scanRootDir = ROOT_DIR,
    stockUiNames = new Set(),
    catalog,
    ...cache
  } = {},
) {
  const sources = { rootDir: scanRootDir || ".", ...cache }
  const { itemByName, edges, errors } = buildInstallationGraph(
    items,
    stockUiNames,
  )
  const {
    aliasToOwner,
    nonEntryUiAliases,
    nonEntryCoreAliases,
    ownershipErrors,
  } = catalog ?? buildRegistryCatalog([...itemByName.values()])
  errors.push(...ownershipErrors)

  for (const item of itemByName.values()) {
    const {
      internal: declaredInternalDeps,
      host: declaredHostDeps,
      packages: declaredNpmDeps,
    } = edges.get(item.name)
    if (item.type === "registry:lib" || item.type === "registry:hook") {
      for (const internalDep of declaredInternalDeps) {
        const dependency = itemByName.get(internalDep)
        if (
          dependency.type === "registry:ui" ||
          dependency.type === "registry:component" ||
          dependency.type === "registry:style" ||
          (dependency.type === "registry:hook" && item.type === "registry:lib")
        ) {
          errors.push(
            `Layer violation: ${item.type} manifest "${item.name}" must not declare ${dependency.type} dependency "${INTERNAL_GITHUB_PREFIX}${internalDep}"`,
          )
        }
      }
      for (const hostDep of declaredHostDeps) {
        if (stockUiNames.has(hostDep)) {
          errors.push(
            `Layer violation: ${item.type} manifest "${item.name}" must not declare stock host UI dependency "${hostDep}"`,
          )
        }
      }
    } else if (item.type === "registry:style") {
      for (const internalDep of declaredInternalDeps) {
        const depItem = itemByName.get(internalDep)
        if (depItem && depItem.type !== "registry:style") {
          errors.push(
            `Layer violation: registry:style manifest "${item.name}" must not declare ${depItem.type} dependency "${INTERNAL_GITHUB_PREFIX}${internalDep}"`,
          )
        }
      }
      for (const hostDep of declaredHostDeps) {
        errors.push(
          `Layer violation: registry:style manifest "${item.name}" must not declare host UI dependency "${hostDep}"`,
        )
      }
      for (const depField of ["dependencies", "devDependencies"]) {
        for (const dep of item[depField] ?? []) {
          errors.push(
            `Layer violation: registry:style manifest "${item.name}" must not declare npm dependency "${dep}"`,
          )
        }
      }
      continue
    }

    const importedInternalDeps = new Set()
    const importedHostDeps = new Set()
    const importedNpmDeps = new Set()

    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      for (const spec of readRegistryFileSpecifiers(file, sources)) {
        if (spec.startsWith("@/")) {
          const normalized = stripSourceExtension(spec)
          const owner = aliasToOwner.get(normalized)?.owner
          if (owner) {
            if (owner !== item.name) {
              importedInternalDeps.add(owner)
              if (!declaredInternalDeps.has(owner)) {
                errors.push(
                  `Manifest "${item.name}" imports "${spec}" (owned by "${owner}") in ${file.path} without declaring "${INTERNAL_GITHUB_PREFIX}${owner}" in registryDependencies`,
                )
              }
              const nonEntry = nonEntryUiAliases.get(normalized)
              if (nonEntry) {
                errors.push(
                  `Manifest "${item.name}" imports non-entry internal UI module "${spec}" (owned by "${owner}") in ${file.path} — import the public entry point "${EXTENDED_UI_ALIAS_PREFIX}${registryUiEntryName(owner)}" instead`,
                )
              }
              const nonEntryCore = nonEntryCoreAliases.get(normalized)
              if (nonEntryCore) {
                errors.push(
                  `Manifest "${item.name}" imports non-entry internal core module "${spec}" (owned by "${owner}") in ${file.path} — import the public entry point "${nonEntryCore.entryAlias ?? owner}" instead`,
                )
              }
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
        importedNpmDeps.add(pkgName)
        if (!declaredNpmDeps.has(pkgName)) {
          errors.push(
            `Manifest "${item.name}" imports npm package "${pkgName}" ("${spec}") in ${file.path} without declaring it in dependencies`,
          )
        }
      }
    }

    for (const npmDep of declaredNpmDeps) {
      if (!IMPLICIT_PEER_PACKAGES.has(npmDep) && !importedNpmDeps.has(npmDep)) {
        errors.push(
          `Manifest "${item.name}" declares unused npm dependency "${npmDep}"`,
        )
      }
    }

    for (const internalDep of declaredInternalDeps) {
      if (itemByName.get(internalDep)?.type === "registry:style") {
        continue
      }
      if (!importedInternalDeps.has(internalDep)) {
        errors.push(
          `Manifest "${item.name}" declares unused internal registryDependency "${INTERNAL_GITHUB_PREFIX}${internalDep}"`,
        )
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

export function runRegistryInvariants({
  rootDir: scanRootDir = ROOT_DIR,
  strictRuleKeys = true,
} = {}) {
  const registryDir = path.join(scanRootDir, "registry")
  const stockHooksDir = path.join(scanRootDir, "src", "hooks")
  const lockfilePath = path.join(scanRootDir, "pnpm-lock.yaml")
  const errors = []

  errors.push(...validateWorkspaceManifests(scanRootDir))
  errors.push(...validateLockfileForbiddenPackages(lockfilePath))

  const {
    basenames,
    stockUiNames,
    sources: stockSources,
  } = stockUiInventory(scanRootDir)
  const stockBasenames = new Set([...RESERVED_STOCK_FILENAMES, ...basenames])
  const stockClientAliases = new Set()
  for (const { fullPath, uiName } of stockSources) {
    const source = fs.readFileSync(fullPath, "utf8")
    if (
      source.includes("use client") &&
      hasUseClientDirective(
        parseSourceFile(
          source,
          toPosixPath(path.relative(scanRootDir, fullPath)),
        ),
      )
    ) {
      stockClientAliases.add(`@/components/ui/${uiName}`)
    }
  }
  if (fs.existsSync(stockHooksDir)) {
    for (const entry of fs.readdirSync(stockHooksDir, {
      withFileTypes: true,
    })) {
      if (entry.isFile()) {
        stockBasenames.add(entry.name)
      }
    }
  }

  const manifestEntries = discoverManifestPaths(scanRootDir)
  if (manifestEntries.length === 0) {
    errors.push("No per-item *.manifest.json files found under registry/")
  }

  const loadedManifestEntries = []
  const loadedManifestByRelPath = new Map()
  for (const { category, fullPath } of manifestEntries) {
    const relManifest = toPosixPath(path.relative(scanRootDir, fullPath))
    const item = JSON.parse(fs.readFileSync(fullPath, "utf8"))
    loadedManifestEntries.push({
      category,
      fullPath,
      relPath: relManifest,
      item,
    })
    loadedManifestByRelPath.set(relManifest, item)
  }

  const barIndicatorFiles = collectAdr0012BarIndicatorFiles(
    loadedManifestByRelPath,
  )

  const registryFiles = walkFiles(registryDir)
  const inspectedRegistryFiles = []
  const specifiersByRelPath = new Map()
  for (const filePath of registryFiles) {
    const relPath = toPosixPath(path.relative(scanRootDir, filePath))
    const baseName = path.basename(filePath)

    if (relPath.startsWith("registry/base/")) {
      errors.push(
        `Legacy "registry/base/" directory is retired — move files into registry/core/ or registry/shadcn/: ${relPath}`,
      )
    }

    if (BARREL_FILENAMES.has(baseName)) {
      errors.push(`Barrel file forbidden under registry/: ${relPath}`)
    }

    if (SOURCE_EXTENSIONS_RE.test(baseName)) {
      if (stockBasenames.has(baseName) && !isRegistryUiPath(relPath)) {
        errors.push(
          `Authored file collides with stock shadcn/ui filename "${baseName}": ${relPath}`,
        )
      }

      const content = fs.readFileSync(filePath, "utf8")
      const inspected = inspectRegistrySourceFile(content, relPath, {
        barIndicatorFiles,
      })
      inspectedRegistryFiles.push(inspected)
      specifiersByRelPath.set(relPath, inspected.specifiers)
      for (const spec of inspected.specifiers) {
        const importError = validateImportSpecifier(spec, relPath)
        if (importError !== null) {
          errors.push(importError)
        }
        const layerError = validateLayerImport(relPath, spec)
        if (layerError !== null) {
          errors.push(layerError)
        }
      }

      errors.push(...inspected.errors)
    }
  }

  errors.push(
    ...validateRscBoundaryPurity(inspectedRegistryFiles, {
      stockClientAliases,
    }),
  )

  const indexCssPath = path.join(scanRootDir, "src", "index.css")
  const indexCssSource = fs.existsSync(indexCssPath)
    ? fs.readFileSync(indexCssPath, "utf8")
    : undefined

  for (const { relPath: relManifest, item } of loadedManifestEntries) {
    errors.push(...validateManifestItemMetadata(item, relManifest))
    errors.push(...validateCoreManifestPurity(item, relManifest))

    for (const depField of ["dependencies", "devDependencies"]) {
      for (const dep of item[depField] ?? []) {
        if (isForbiddenSpecifier(dep)) {
          errors.push(
            `Forbidden package "${dep}" in ${relManifest} (${depField})`,
          )
        }
      }
    }

    for (const file of item.files ?? []) {
      const targetFullPath = path.join(scanRootDir, file.path)
      if (!fs.existsSync(targetFullPath)) {
        errors.push(
          `Manifest ${relManifest} references missing file: ${file.path}`,
        )
      }

      if (SOURCE_EXTENSIONS_RE.test(file.path)) {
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
      if (
        stockBasenames.has(fileBase) &&
        !(
          isRegistryUiPath(file.path) &&
          file.target === `@ui/shadcn-extended/${fileBase}`
        )
      ) {
        errors.push(
          `Manifest ${relManifest} collides with stock primitive filename "${fileBase}": ${file.path}`,
        )
      }
    }
  }

  const indexedIndexCss =
    typeof indexCssSource === "string"
      ? indexStylesheetRules(indexCssSource, { matchMode: "strict" })
      : undefined

  errors.push(
    ...validateSplitSurfaceCssGovernance({
      ...readOverlayManifests((relPath) =>
        loadedManifestByRelPath.get(relPath),
      ),
      indexCssSource: indexedIndexCss,
    }),
  )

  const assembledRegistry = assembleRegistryObject({
    rootDir: scanRootDir,
    manifestEntries: loadedManifestEntries,
  })
  const manifestRelPathByName = new Map()
  for (const entry of loadedManifestEntries) {
    if (typeof entry.item?.name === "string") {
      manifestRelPathByName.set(entry.item.name, entry.relPath)
    }
  }
  const sharedCatalog = buildRegistryCatalog(assembledRegistry.items, {
    manifestRelPathByName,
  })

  const sources = { rootDir: scanRootDir, specifiersByRelPath }
  errors.push(
    ...validateCrossTargetIsolation(loadedManifestEntries, {
      ...sources,
      catalog: sharedCatalog,
    }),
  )

  errors.push(
    ...validateManifestFilesCoverage(
      loadedManifestEntries,
      registryFiles,
      scanRootDir,
    ),
  )
  errors.push(...validateManifestDepSpecifierConsistency(loadedManifestEntries))
  const cssMirrorTargets = []
  if (indexedIndexCss !== undefined) {
    cssMirrorTargets.push({
      source: indexedIndexCss,
      indexCssPath: "src/index.css",
    })
  } else {
    errors.push(
      `[non-modal-has-css-sync] Missing required stylesheet src/index.css for manifest CSS mirror sync.`,
    )
  }
  const docsAppCssPath = path.join(
    scanRootDir,
    "apps",
    "docs",
    "src",
    "app.css",
  )
  if (fs.existsSync(docsAppCssPath)) {
    cssMirrorTargets.push({
      source: fs.readFileSync(docsAppCssPath, "utf8"),
      indexCssPath: "apps/docs/src/app.css",
    })
  }
  if (cssMirrorTargets.length > 0) {
    errors.push(
      ...validateManifestCssMirrors(loadedManifestEntries, cssMirrorTargets),
    )
  }

  errors.push(
    ...validateWorkspaceConsumers(scanRootDir, assembledRegistry.items, {
      catalog: sharedCatalog,
    }),
  )

  errors.push(
    ...validateManifestDependencySync(assembledRegistry.items, {
      ...sources,
      stockUiNames,
      catalog: sharedCatalog,
    }),
  )
  errors.push(
    ...validateCapabilityIsolation(sharedCatalog.itemsByName, {
      ...sources,
      strictRuleKeys,
    }),
  )

  errors.push(
    ...validateRegistryJsonFreshness(scanRootDir, { assembledRegistry }),
  )

  return {
    errors,
    manifestCount: manifestEntries.length,
  }
}

function main() {
  const argv = process.argv.slice(2)
  let freshnessOnly = false
  for (const arg of argv) {
    if (arg === "--freshness-only") {
      freshnessOnly = true
    } else {
      console.error(`Unknown check-registry-invariants flag: "${arg}"`)
      process.exitCode = 1
      return
    }
  }

  if (freshnessOnly) {
    const freshnessErrors = validateRegistryJsonFreshness()
    if (freshnessErrors.length > 0) {
      console.error("Registry freshness check failed:\n")
      for (const err of freshnessErrors) {
        console.error(`  - ${err}`)
      }
      process.exitCode = 1
      return
    }
    console.log(
      "Registry freshness passed (registry.json matches per-item manifests).",
    )
    return
  }

  const { errors, manifestCount } = runRegistryInvariants()

  if (errors.length > 0) {
    console.error("Registry invariant check failed:\n")
    for (const err of errors) {
      console.error(`  - ${err}`)
    }
    process.exitCode = 1
    return
  }

  console.log(
    `Registry invariants passed (${manifestCount} item manifest(s) verified).`,
  )
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main()
}
