import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  assembleRegistryObject,
  discoverManifestPaths,
  validateRegistryJsonFreshness,
} from "./build-registry.mjs"
import { validateCapabilityIsolation } from "./lib/capability-isolation.mjs"
import {
  validateCoreManifestPurity,
  validateCoreTargetAgnosticPurity,
  validateCrossTargetIsolation,
} from "./lib/core-purity-invariants.mjs"
import {
  findForbiddenThemeSelectorsInManifestCss,
  findForbiddenThemeTokensInManifestCss,
} from "./lib/css-invariants-ast.mjs"
import {
  ADR_0012_BAR_INDICATOR_FILES,
  isOverlayShellTagName,
  validateBarAndIndicatorCssInvariants,
  validateNoBaseUiDataSelectedVariant,
  validateNoMergePropsUndefinedKeys,
  validateNoOverlayShellDataSlotOverride,
  validateOverflowXAutoClearance,
  validateOverflowYAutoHorizontalClearance,
  validatePickerZoneNoInsetOverride,
  validateSplitSurfaceCssGovernance,
  validateVerticalSeparatorAlignment,
} from "./lib/css-invariants.mjs"
import {
  hasUseClientDirective,
  validateManifestCssMirrorSync,
  validateManifestDepSpecifierConsistency,
  validateNoAsNever,
  validateNoDirectMatchMedia,
  validateNoStaticJsxInspection,
  validateNoTestId,
  validateRscBoundaryPurity,
  validateStockFirstZeroRestyle,
  validateTimePackagePurity,
  validateTimePackageSubpathIsolation,
} from "./lib/governance-invariants.mjs"
import {
  ALLOWED_REACT_PACKAGES,
  BARREL_FILENAMES,
  extractImportSpecifiers,
  FORBIDDEN_PACKAGES,
  getNpmPackageName,
  getRegistryLayerRoot,
  INTERNAL_GITHUB_PREFIX,
  isPackageMatch,
  isRegistryExamplePath,
  isRegistryUiPath,
  parseSourceFile,
  REGISTRY_CORE_DIR,
  REGISTRY_DIR,
  REGISTRY_SHADCN_DIR,
  registryPathToConsumerAlias,
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  stripSourceExtension,
  toPosixPath,
  VALID_SHADCN_TARGET_ALIASES,
  walkFiles,
} from "./lib/registry-scan.mjs"

export {
  ADR_0012_BAR_INDICATOR_FILES,
  isOverlayShellTagName,
  validateBarAndIndicatorCssInvariants,
  validateCoreManifestPurity,
  validateCoreTargetAgnosticPurity,
  validateCrossTargetIsolation,
  validateNoAsNever,
  validateNoBaseUiDataSelectedVariant,
  validateNoDirectMatchMedia,
  validateNoMergePropsUndefinedKeys,
  validateNoOverlayShellDataSlotOverride,
  validateNoStaticJsxInspection,
  validateNoTestId,
  validateOverflowXAutoClearance,
  validateOverflowYAutoHorizontalClearance,
  validatePickerZoneNoInsetOverride,
  validateRegistryJsonFreshness,
  validateSplitSurfaceCssGovernance,
  validateVerticalSeparatorAlignment,
}

const rootDir = ROOT_DIR
const registryDir = REGISTRY_DIR
const registryCoreDir = REGISTRY_CORE_DIR
const registryShadcnDir = REGISTRY_SHADCN_DIR
const playgroundsDir = path.join(rootDir, "apps", "docs", "src", "playgrounds")
const testsDir = path.join(rootDir, "tests")
const timePackageSrcDir = path.join(rootDir, "packages", "time", "src")
const stockUiDir = path.join(rootDir, "src", "components", "ui")
const stockHooksDir = path.join(rootDir, "src", "hooks")
const lockfilePath = path.join(rootDir, "pnpm-lock.yaml")

const RESERVED_STOCK_FILENAMES = new Set(["utils.ts", "utils.tsx"])

const FORBIDDEN_REGISTRY_DEPENDENCIES = new Set(["command"])

const IMPLICIT_PEER_PACKAGES = new Set(ALLOWED_REACT_PACKAGES)

const VALID_MANIFEST_ITEM_TYPES = new Set([
  "registry:lib",
  "registry:hook",
  "registry:ui",
  "registry:component",
  "registry:style",
])

const VALID_MANIFEST_TIERS = new Set([1, 2, 3])

const SHARED_INTERNAL_UI_ALLOWLIST = new Set([])

const INTERNAL_SPLIT_UI_MODULE_RE =
  /-(?:core|parts|content|controls|root|items)$/

function parseWithParents(source, relPosix) {
  return parseSourceFile(source, relPosix, true)
}

function isForbiddenSpecifier(specifier) {
  return FORBIDDEN_PACKAGES.some((pkg) => isPackageMatch(specifier, pkg))
}

function stripYamlInlineComment(line) {
  let inSingle = false
  let inDouble = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (inSingle) {
      if (ch === "'") {
        if (line[i + 1] === "'") {
          i += 1
        } else {
          inSingle = false
        }
      }
      continue
    }
    if (inDouble) {
      if (ch === "\\") {
        i += 1
      } else if (ch === '"') {
        inDouble = false
      }
      continue
    }
    if (ch === "'") {
      inSingle = true
    } else if (ch === '"') {
      inDouble = true
    } else if (ch === "#" && (i === 0 || /\s/.test(line[i - 1] ?? ""))) {
      return line.slice(0, i)
    }
  }
  return line
}

function unquoteYamlScalar(value) {
  const trimmed = value.trim()
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'")
  }
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed
      .slice(1, -1)
      .replace(
        /\\(?:u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|(.))/g,
        (_, u, x, ch) => {
          if (u) return String.fromCharCode(Number.parseInt(u, 16))
          if (x) return String.fromCharCode(Number.parseInt(x, 16))
          if (ch === "n") return "\n"
          if (ch === "r") return "\r"
          if (ch === "t") return "\t"
          if (ch === "0") return "\0"
          return ch
        },
      )
  }
  return trimmed
}

function parseYamlFlowSequenceItems(inner) {
  const items = []
  let current = ""
  let inSingle = false
  let inDouble = false
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i]
    if (inSingle) {
      current += ch
      if (ch === "'") {
        if (inner[i + 1] === "'") {
          current += inner[i + 1]
          i += 1
        } else {
          inSingle = false
        }
      }
      continue
    }
    if (inDouble) {
      current += ch
      if (ch === "\\" && i + 1 < inner.length) {
        current += inner[i + 1]
        i += 1
      } else if (ch === '"') {
        inDouble = false
      }
      continue
    }
    if (ch === "'") {
      inSingle = true
      current += ch
    } else if (ch === '"') {
      inDouble = true
      current += ch
    } else if (ch === ",") {
      const value = unquoteYamlScalar(current).trim()
      if (value.length > 0) {
        items.push(value)
      }
      current = ""
    } else {
      current += ch
    }
  }
  const tail = unquoteYamlScalar(current).trim()
  if (tail.length > 0) {
    items.push(tail)
  }
  return items
}

function findUnquotedClosingBracket(text) {
  let inSingle = false
  let inDouble = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inSingle) {
      if (ch === "'") {
        if (text[i + 1] === "'") {
          i += 1
        } else {
          inSingle = false
        }
      }
      continue
    }
    if (inDouble) {
      if (ch === "\\") {
        i += 1
      } else if (ch === '"') {
        inDouble = false
      }
      continue
    }
    if (ch === "'") {
      inSingle = true
    } else if (ch === '"') {
      inDouble = true
    } else if (ch === "]") {
      return i
    }
  }
  return -1
}

function parseWorkspacePackageGlobs(workspaceYamlContent) {
  const patterns = []
  let inPackages = false
  let flowBuffer = null
  for (const line of workspaceYamlContent.split(/\r?\n/)) {
    const code = stripYamlInlineComment(line)
    if (flowBuffer !== null) {
      flowBuffer += ` ${code}`
      const closeIdx = findUnquotedClosingBracket(flowBuffer)
      if (closeIdx >= 0) {
        patterns.push(
          ...parseYamlFlowSequenceItems(flowBuffer.slice(0, closeIdx)),
        )
        flowBuffer = null
        inPackages = false
      }
      continue
    }
    if (/^[A-Za-z0-9_-]+:/.test(line)) {
      if (line.startsWith("packages:")) {
        const rest = code.slice("packages:".length).trim()
        if (rest.startsWith("[")) {
          const afterOpen = rest.slice(1)
          const closeIdx = findUnquotedClosingBracket(afterOpen)
          if (closeIdx >= 0) {
            patterns.push(
              ...parseYamlFlowSequenceItems(afterOpen.slice(0, closeIdx)),
            )
            inPackages = false
          } else {
            flowBuffer = afterOpen
            inPackages = true
          }
        } else {
          inPackages = true
        }
      } else {
        inPackages = false
      }
      continue
    }
    if (!inPackages) {
      continue
    }
    const trimmed = code.trim()
    if (!trimmed) {
      continue
    }
    if (trimmed.startsWith("-")) {
      const unquoted = unquoteYamlScalar(trimmed.slice(1)).trim()
      if (unquoted.length > 0) {
        patterns.push(unquoted)
      }
    }
  }
  return patterns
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

export function discoverWorkspacePackageJsonPaths(scanRootDir = rootDir) {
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
    ? parseWorkspacePackageGlobs(fs.readFileSync(workspaceFile, "utf8"))
    : ["packages/*", "apps/*"]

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

export function validateWorkspaceManifests(scanRootDir = rootDir) {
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

export function extractLockfileResolvedPackageKeys(lockfileContent) {
  const keys = []
  let section = ""
  for (const line of lockfileContent.split(/\r?\n/)) {
    if (/^[A-Za-z0-9_-]+:/.test(line)) {
      section = line.slice(0, line.indexOf(":"))
      continue
    }
    if (
      (section !== "packages" && section !== "snapshots") ||
      !/^ {2}\S/.test(line)
    ) {
      continue
    }
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) {
      continue
    }
    const match = /^(['"])(.+?)\1\s*:|^([^:\s]+)\s*:/.exec(trimmed)
    const rawKey = match ? (match[2] ?? match[3]) : null
    if (rawKey) {
      keys.push({ section, rawKey })
    }
  }
  return keys
}

export function validateLockfileForbiddenPackages(
  targetLockfilePath = lockfilePath,
) {
  if (!fs.existsSync(targetLockfilePath)) {
    return [`Missing pnpm-lock.yaml at ${targetLockfilePath}`]
  }
  const content = fs.readFileSync(targetLockfilePath, "utf8")
  const entries = extractLockfileResolvedPackageKeys(content)
  const errors = []
  const seenKeys = new Set()

  for (const { section, rawKey } of entries) {
    if (seenKeys.has(rawKey)) {
      continue
    }
    const candidate = rawKey.startsWith("/") ? rawKey.slice(1) : rawKey
    const npmAliasIdx = candidate.indexOf("@npm:")
    const aliasedTarget =
      npmAliasIdx >= 0 ? candidate.slice(npmAliasIdx + "@npm:".length) : null

    if (
      isForbiddenSpecifier(candidate) ||
      (aliasedTarget !== null && isForbiddenSpecifier(aliasedTarget))
    ) {
      seenKeys.add(rawKey)
      errors.push(
        `Forbidden resolved package "${rawKey}" in pnpm-lock.yaml (${section})`,
      )
    }
  }

  return errors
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
  {
    foundationUiNames = new Set(),
    coreProviderNames = new Set(),
    stockUiNames = new Set(),
  } = {},
) {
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

  if (subPath.startsWith("ui/foundation/")) {
    if (specifier.startsWith("@/components/ui/")) {
      const targetName = stripSourceExtension(
        specifier.slice("@/components/ui/".length),
      )
      if (
        !foundationUiNames.has(targetName) &&
        !coreProviderNames.has(targetName) &&
        !stockUiNames.has(targetName)
      ) {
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
    if (specifier.startsWith("@/components/ui/")) {
      const targetName = stripSourceExtension(
        specifier.slice("@/components/ui/".length),
      )
      if (INTERNAL_SPLIT_UI_MODULE_RE.test(targetName)) {
        return `Layer violation: registry example ${relPosix} must not import internal split module "${specifier}" (use the public barrel-free component entry point instead)`
      }
    }
  }

  return null
}

export function validateManifestRegistryDependency(regDep, relManifest) {
  if (regDep.startsWith("./") || regDep.startsWith("../")) {
    return `Relative registryDependency "${regDep}" is forbidden in ${relManifest}`
  }
  if (regDep.startsWith("http://") || regDep.startsWith("https://")) {
    return `External URL registryDependency "${regDep}" is forbidden in checked-in source manifest ${relManifest} (use bare host names or "${INTERNAL_GITHUB_PREFIX}<item>")`
  }
  if (FORBIDDEN_REGISTRY_DEPENDENCIES.has(regDep)) {
    return `Forbidden host registryDependency "${regDep}" (pulls cmdk / @radix-ui/*) in ${relManifest}`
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

  if (
    typeof item.type !== "string" ||
    !VALID_MANIFEST_ITEM_TYPES.has(item.type)
  ) {
    errors.push(
      `Manifest "${item.name}" has invalid "type" (${JSON.stringify(item.type)}; expected one of ${[...VALID_MANIFEST_ITEM_TYPES].join(", ")}): ${relManifest}`,
    )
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
    !VALID_MANIFEST_TIERS.has(item.meta.tier)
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
    if (
      (Array.isArray(item.dependencies) && item.dependencies.length > 0) ||
      (Array.isArray(item.devDependencies) && item.devDependencies.length > 0)
    ) {
      errors.push(
        `Manifest "${item.name}" of type "registry:style" must not declare npm dependencies: ${relManifest}`,
      )
    }
  }

  return errors
}

export function collectFoundationUiNames(
  foundationUiDir = path.join(registryShadcnDir, "ui", "foundation"),
) {
  const names = new Set()
  for (const filePath of walkFiles(foundationUiDir)) {
    const baseName = path.basename(filePath)
    if (SOURCE_EXTENSIONS_RE.test(baseName)) {
      names.add(stripSourceExtension(baseName))
    }
  }
  return names
}

export function collectCoreProviderNames(
  coreProvidersDir = path.join(registryCoreDir, "providers"),
) {
  const names = new Set()
  for (const filePath of walkFiles(coreProvidersDir)) {
    const baseName = path.basename(filePath)
    if (SOURCE_EXTENSIONS_RE.test(baseName)) {
      names.add(stripSourceExtension(baseName))
    }
  }
  return names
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

      const uiMatch =
        /^registry\/(?!core\/|base\/)[^/]+\/ui\/(?:(.+)\/)?([^/]+)$/.exec(
          filePosix,
        )
      if (uiMatch) {
        const expectedTarget = `@ui/${uiMatch[2]}`
        if (uiMatch[1] !== undefined) {
          if (file.target !== expectedTarget) {
            errors.push(
              `Manifest ${relManifest} nested UI file "${filePosix}" must declare target "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
            )
          }
        } else if (
          file.target !== undefined &&
          file.target !== expectedTarget
        ) {
          errors.push(
            `Manifest ${relManifest} UI file "${filePosix}" must omit target or declare "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
          )
        }
      }

      const providerMatch =
        /^registry\/core\/providers\/(?:.+\/)?([^/]+)$/.exec(filePosix)
      if (providerMatch) {
        const expectedTarget = `@ui/${providerMatch[1]}`
        if (file.target !== expectedTarget) {
          errors.push(
            `Manifest ${relManifest} core provider file "${filePosix}" must declare target "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
          )
        }
      }

      const libMatch = /^registry\/core\/lib\/(?:(.+)\/)?([^/]+)$/.exec(
        filePosix,
      )
      if (libMatch) {
        const expectedTarget = `@lib/${libMatch[2]}`
        if (libMatch[1] !== undefined) {
          if (file.target !== expectedTarget) {
            errors.push(
              `Manifest ${relManifest} nested lib file "${filePosix}" must declare target "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
            )
          }
        } else if (
          file.target !== undefined &&
          file.target !== expectedTarget
        ) {
          errors.push(
            `Manifest ${relManifest} lib file "${filePosix}" must omit target or declare "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
          )
        }
      }

      const hookMatch = /^registry\/core\/hooks\/(?:(.+)\/)?([^/]+)$/.exec(
        filePosix,
      )
      if (hookMatch) {
        const expectedTarget = `@hooks/${hookMatch[2]}`
        if (hookMatch[1] !== undefined) {
          if (file.target !== expectedTarget) {
            errors.push(
              `Manifest ${relManifest} nested hook file "${filePosix}" must declare target "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
            )
          }
        } else if (
          file.target !== undefined &&
          file.target !== expectedTarget
        ) {
          errors.push(
            `Manifest ${relManifest} hook file "${filePosix}" must omit target or declare "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
          )
        }
      }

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
          `Undiscovered manifest outside MANIFEST_CATEGORY_DIRS directories: ${relPath}`,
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

function collectNonEntryUiAliases(items) {
  const nonEntryUiAliases = new Map()
  for (const item of items) {
    if (typeof item?.name !== "string") {
      continue
    }
    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      const filePosix = toPosixPath(file.path)
      if (
        isRegistryUiPath(filePosix) ||
        filePosix.startsWith("registry/core/providers/") ||
        file.type === "registry:ui"
      ) {
        const baseName = stripSourceExtension(path.posix.basename(filePosix))
        if (baseName !== item.name && baseName !== "responsive-provider") {
          nonEntryUiAliases.set(`@/components/ui/${baseName}`, {
            owner: item.name,
            baseName,
          })
        }
      }
    }
  }
  return nonEntryUiAliases
}

const AUTHORED_DOCS_SRC_SUBDIRS = [
  "playgrounds",
  "families",
  "components",
  "routes",
  "lib",
  "build",
]

const SKIPPED_DOCS_SRC_SEGMENTS = new Set(["styled-ui", ".generated"])

export function validateDocsNonEntryUiImports(
  scanRootDir = rootDir,
  { items, nonEntryUiAliases, specifiersByRelPath } = {},
) {
  const aliases =
    nonEntryUiAliases ??
    collectNonEntryUiAliases(items ?? assembleRegistryObject().items)
  const errors = []
  const docsSrcDir = path.join(scanRootDir, "apps", "docs", "src")

  for (const subdir of AUTHORED_DOCS_SRC_SUBDIRS) {
    const targetDir = path.join(docsSrcDir, subdir)
    if (!fs.existsSync(targetDir)) {
      continue
    }
    for (const filePath of walkFiles(targetDir)) {
      const baseName = path.basename(filePath)
      if (!SOURCE_EXTENSIONS_RE.test(baseName)) {
        continue
      }
      const relPath = toPosixPath(path.relative(scanRootDir, filePath))
      if (
        relPath
          .split("/")
          .some((segment) => SKIPPED_DOCS_SRC_SEGMENTS.has(segment))
      ) {
        continue
      }

      let specifiers = specifiersByRelPath?.get(relPath)
      if (specifiers === undefined) {
        const content = fs.readFileSync(filePath, "utf8")
        specifiers = extractImportSpecifiers(parseWithParents(content, relPath))
      }

      for (const spec of specifiers) {
        if (spec.startsWith("@/components/ui/")) {
          const normalized = stripSourceExtension(spec)
          const nonEntry = aliases.get(normalized)
          if (nonEntry) {
            errors.push(
              `Layer violation: docs module ${relPath} must not import non-entry internal UI module "${spec}" (import "@/components/ui/${nonEntry.owner}" instead)`,
            )
          }
        }
      }
    }
  }

  return errors
}

function detectInternalDependencyCycles(internalDepsGraph) {
  const errors = []
  const state = new Map()
  const stack = []
  const reportedCycles = new Set()

  function dfs(node) {
    state.set(node, 1)
    stack.push(node)

    for (const dep of internalDepsGraph.get(node) ?? []) {
      const depState = state.get(dep) ?? 0
      if (depState === 1) {
        const startIdx = stack.indexOf(dep)
        const cycleNodes = [...stack.slice(startIdx), dep]
        const cycleKey = [...cycleNodes.slice(0, -1)].sort().join("->")
        if (!reportedCycles.has(cycleKey)) {
          reportedCycles.add(cycleKey)
          errors.push(
            `Cycle detected in internal registryDependencies: ${cycleNodes.join(" -> ")}`,
          )
        }
      } else if (depState === 0) {
        dfs(dep)
      }
    }

    stack.pop()
    state.set(node, 2)
  }

  for (const node of internalDepsGraph.keys()) {
    if ((state.get(node) ?? 0) === 0) {
      dfs(node)
    }
  }

  return errors
}

export function validateManifestDependencySync(
  items,
  {
    rootDir: scanRootDir = rootDir,
    stockUiNames = new Set(),
    parsedSourceByRelPath,
    specifiersByRelPath,
  } = {},
) {
  const errors = []
  const itemByName = new Map()
  const aliasToOwner = new Map()
  const nonEntryUiAliases = collectNonEntryUiAliases(items)
  const internalDepsGraph = new Map()

  for (const item of items) {
    if (typeof item?.name !== "string") {
      continue
    }
    itemByName.set(item.name, item)
    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      const alias = registryPathToConsumerAlias(file.path)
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
        regDep.startsWith("http://") ||
        regDep.startsWith("https://")
      ) {
        errors.push(
          `Manifest "${item.name}" declares external URL registryDependency "${regDep}" (checked-in source manifests must use bare host names or "${INTERNAL_GITHUB_PREFIX}<item>")`,
        )
      } else {
        declaredHostDeps.add(regDep)
      }
    }

    internalDepsGraph.set(item.name, [...declaredInternalDeps])

    if (item.type === "registry:lib") {
      for (const internalDep of declaredInternalDeps) {
        const depItem = itemByName.get(internalDep)
        if (
          depItem?.type === "registry:ui" ||
          depItem?.type === "registry:hook" ||
          depItem?.type === "registry:component" ||
          depItem?.type === "registry:style"
        ) {
          errors.push(
            `Layer violation: registry:lib manifest "${item.name}" must not declare ${depItem.type} dependency "${INTERNAL_GITHUB_PREFIX}${internalDep}"`,
          )
        }
      }
      for (const hostDep of declaredHostDeps) {
        if (stockUiNames.has(hostDep)) {
          errors.push(
            `Layer violation: registry:lib manifest "${item.name}" must not declare stock host UI dependency "${hostDep}"`,
          )
        }
      }
    } else if (item.type === "registry:hook") {
      for (const internalDep of declaredInternalDeps) {
        const depItem = itemByName.get(internalDep)
        if (
          depItem?.type === "registry:ui" ||
          depItem?.type === "registry:component" ||
          depItem?.type === "registry:style"
        ) {
          errors.push(
            `Layer violation: registry:hook manifest "${item.name}" must not declare ${depItem.type} dependency "${INTERNAL_GITHUB_PREFIX}${internalDep}"`,
          )
        }
      }
      for (const hostDep of declaredHostDeps) {
        if (stockUiNames.has(hostDep)) {
          errors.push(
            `Layer violation: registry:hook manifest "${item.name}" must not declare stock host UI dependency "${hostDep}"`,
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
    }

    const declaredNpmDeps = new Set(
      [...(item.dependencies ?? []), ...(item.devDependencies ?? [])].map(
        getNpmPackageName,
      ),
    )

    const importedInternalDeps = new Set()
    const importedHostDeps = new Set()
    const importedNpmDeps = new Set()

    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      const filePosix = toPosixPath(file.path)
      const isExampleFile = isRegistryExamplePath(filePosix)
      let specifiers
      if (typeof file.content === "string") {
        specifiers = extractImportSpecifiers(file.content, file.path)
      } else {
        const cachedSpecifiers = specifiersByRelPath?.get(filePosix)
        if (cachedSpecifiers !== undefined) {
          specifiers = cachedSpecifiers
        } else {
          const parsedSource = parsedSourceByRelPath?.get(filePosix)
          if (parsedSource !== undefined) {
            specifiers = extractImportSpecifiers(parsedSource, file.path)
          } else {
            const fullPath = path.join(scanRootDir, file.path)
            if (!fs.existsSync(fullPath)) {
              continue
            }
            const content = fs.readFileSync(fullPath, "utf8")
            specifiers = extractImportSpecifiers(content, file.path)
          }
        }
      }
      for (const spec of specifiers) {
        if (spec.startsWith("@/")) {
          const normalized = stripSourceExtension(spec)
          const owner = aliasToOwner.get(normalized)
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
                const isAllowedShared =
                  !isExampleFile &&
                  SHARED_INTERNAL_UI_ALLOWLIST.has(nonEntry.baseName)
                if (!isAllowedShared) {
                  errors.push(
                    `Manifest "${item.name}" imports non-entry internal UI module "${spec}" (owned by "${owner}") in ${file.path} — import the public entry point "@/components/ui/${owner}" instead`,
                  )
                }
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
      if (!stockUiNames.has(hostDep)) {
        errors.push(
          `Manifest "${item.name}" declares unknown host registryDependency "${hostDep}" (not found in src/components/ui/)`,
        )
      } else if (!importedHostDeps.has(hostDep)) {
        errors.push(
          `Manifest "${item.name}" declares unused host registryDependency "${hostDep}"`,
        )
      }
    }
  }

  errors.push(...detectInternalDependencyCycles(internalDepsGraph))

  return errors
}

export function runRegistryInvariants() {
  const errors = []

  errors.push(...validateWorkspaceManifests(rootDir))
  errors.push(...validateLockfileForbiddenPackages(lockfilePath))

  const stockBasenames = new Set(RESERVED_STOCK_FILENAMES)
  const stockUiNames = new Set()
  const stockClientAliases = new Set()
  if (fs.existsSync(stockUiDir)) {
    for (const entry of fs.readdirSync(stockUiDir, { withFileTypes: true })) {
      if (entry.isFile()) {
        stockBasenames.add(entry.name)
        if (SOURCE_EXTENSIONS_RE.test(entry.name)) {
          const uiName = stripSourceExtension(entry.name)
          stockUiNames.add(uiName)
          const stockFullPath = path.join(stockUiDir, entry.name)
          const stockSource = fs.readFileSync(stockFullPath, "utf8")
          if (
            stockSource.includes("use client") &&
            hasUseClientDirective(
              parseSourceFile(
                stockSource,
                toPosixPath(path.relative(rootDir, stockFullPath)),
                false,
              ),
            )
          ) {
            stockClientAliases.add(`@/components/ui/${uiName}`)
          }
        }
      }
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

  const foundationUiNames = collectFoundationUiNames(
    path.join(registryShadcnDir, "ui", "foundation"),
  )
  const coreProviderNames = collectCoreProviderNames(
    path.join(registryCoreDir, "providers"),
  )

  const registryFiles = walkFiles(registryDir)
  const rscSourceEntries = []
  const registrySourceByRelPath = new Map()
  const parsedSourceByRelPath = new Map()
  const specifiersByRelPath = new Map()
  for (const filePath of registryFiles) {
    const relPath = toPosixPath(path.relative(rootDir, filePath))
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
      if (stockBasenames.has(baseName)) {
        errors.push(
          `Authored file collides with stock shadcn/ui filename "${baseName}": ${relPath}`,
        )
      }

      const content = fs.readFileSync(filePath, "utf8")
      registrySourceByRelPath.set(relPath, content)
      const parsedSource = parseWithParents(content, relPath)
      parsedSourceByRelPath.set(relPath, parsedSource)
      rscSourceEntries.push({
        relPath,
        source: content,
        parsedSourceFile: parsedSource,
      })
      const specifiers = extractImportSpecifiers(parsedSource)
      specifiersByRelPath.set(relPath, specifiers)
      for (const spec of specifiers) {
        const importError = validateImportSpecifier(spec, relPath)
        if (importError !== null) {
          errors.push(importError)
        }
        const layerError = validateLayerImport(relPath, spec, {
          foundationUiNames,
          coreProviderNames,
          stockUiNames,
        })
        if (layerError !== null) {
          errors.push(layerError)
        }
      }

      errors.push(
        ...validateTimePackageSubpathIsolation(content, relPath, parsedSource),
      )
      errors.push(
        ...validateCoreTargetAgnosticPurity(content, relPath, parsedSource),
      )
      errors.push(
        ...validateStockFirstZeroRestyle(content, relPath, parsedSource),
      )
      errors.push(
        ...validateNoBaseUiDataSelectedVariant(content, relPath, parsedSource),
      )
      errors.push(
        ...validateNoOverlayShellDataSlotOverride(
          content,
          relPath,
          parsedSource,
        ),
      )
      errors.push(
        ...validateVerticalSeparatorAlignment(content, relPath, parsedSource),
      )
      errors.push(
        ...validateOverflowYAutoHorizontalClearance(
          content,
          relPath,
          parsedSource,
        ),
      )
      errors.push(
        ...validateOverflowXAutoClearance(content, relPath, parsedSource),
      )
      errors.push(
        ...validateBarAndIndicatorCssInvariants(content, relPath, parsedSource),
      )
      errors.push(
        ...validateNoStaticJsxInspection(content, relPath, parsedSource),
      )
      errors.push(
        ...validatePickerZoneNoInsetOverride(content, relPath, parsedSource),
      )
      errors.push(...validateNoDirectMatchMedia(content, relPath, parsedSource))
      errors.push(...validateNoAsNever(content, relPath, parsedSource))
      errors.push(...validateNoTestId(content, relPath, parsedSource))
      errors.push(
        ...validateNoMergePropsUndefinedKeys(content, relPath, parsedSource),
      )
    }
  }

  errors.push(
    ...validateRscBoundaryPurity(rscSourceEntries, { stockClientAliases }),
  )

  for (const filePath of walkFiles(timePackageSrcDir)) {
    if (!SOURCE_EXTENSIONS_RE.test(path.basename(filePath))) {
      continue
    }
    const relPath = toPosixPath(path.relative(rootDir, filePath))
    const content = fs.readFileSync(filePath, "utf8")
    errors.push(...validateTimePackagePurity(content, relPath))
  }

  const indexCssPath = path.join(rootDir, "src", "index.css")
  const indexCssSource = fs.existsSync(indexCssPath)
    ? fs.readFileSync(indexCssPath, "utf8")
    : undefined

  const manifestEntries = discoverManifestPaths()
  if (manifestEntries.length === 0) {
    errors.push("No per-item *.manifest.json files found under registry/")
  }

  const loadedManifestEntries = []
  const loadedManifestByRelPath = new Map()
  for (const { category, fullPath } of manifestEntries) {
    const relManifest = toPosixPath(path.relative(rootDir, fullPath))
    const item = JSON.parse(fs.readFileSync(fullPath, "utf8"))
    loadedManifestEntries.push({
      category,
      fullPath,
      relPath: relManifest,
      item,
    })
    loadedManifestByRelPath.set(relManifest, item)

    if (item.type === "registry:example") {
      errors.push(
        `Manifest "${item.name}" uses forbidden type "registry:example" (use "registry:component"): ${relManifest}`,
      )
    }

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
      if (stockBasenames.has(fileBase)) {
        errors.push(
          `Manifest ${relManifest} collides with stock primitive filename "${fileBase}": ${file.path}`,
        )
      }
    }
  }

  errors.push(
    ...validateSplitSurfaceCssGovernance({
      adaptiveOverlayCssManifest: loadedManifestByRelPath.get(
        "registry/shadcn/styles/adaptive-overlay-css.manifest.json",
      ),
      drawerKeyboardShellManifest: loadedManifestByRelPath.get(
        "registry/shadcn/ui/overlays/drawer-keyboard-shell.manifest.json",
      ),
      alertDrawerOverlayManifest: loadedManifestByRelPath.get(
        "registry/shadcn/ui/overlays/alert-drawer.manifest.json",
      ),
      indexCssSource,
    }),
  )

  errors.push(
    ...validateCrossTargetIsolation(loadedManifestEntries, {
      rootDir,
      parsedSourceByRelPath,
      specifiersByRelPath,
    }),
  )

  errors.push(
    ...validateManifestFilesCoverage(
      loadedManifestEntries,
      registryFiles,
      rootDir,
    ),
  )
  errors.push(...validateManifestDepSpecifierConsistency(loadedManifestEntries))
  if (typeof indexCssSource === "string") {
    errors.push(
      ...validateManifestCssMirrorSync(loadedManifestEntries, indexCssSource),
    )
  } else {
    errors.push(
      `[non-modal-has-css-sync] Missing required stylesheet src/index.css for manifest CSS mirror sync.`,
    )
  }

  const assembledRegistry = assembleRegistryObject({
    manifestEntries: loadedManifestEntries,
  })
  const itemByName = new Map(
    assembledRegistry.items.map((item) => [item.name, item]),
  )
  const nonEntryUiAliases = collectNonEntryUiAliases(assembledRegistry.items)

  const playgroundSpecifiersByRelPath = new Map()
  const playgroundFiles = walkFiles(playgroundsDir)
  for (const filePath of playgroundFiles) {
    const baseName = path.basename(filePath)
    if (!SOURCE_EXTENSIONS_RE.test(baseName)) {
      continue
    }
    const relPath = toPosixPath(path.relative(rootDir, filePath))
    const content = fs.readFileSync(filePath, "utf8")
    const parsedSource = parseWithParents(content, relPath)
    const specifiers = extractImportSpecifiers(parsedSource)
    playgroundSpecifiersByRelPath.set(relPath, specifiers)
    for (const spec of specifiers) {
      const importError = validateImportSpecifier(spec, relPath)
      if (importError !== null) {
        errors.push(importError)
      }
      if (
        spec === "react-router" ||
        spec.startsWith("react-router/") ||
        spec === "fumadocs-core" ||
        spec.startsWith("fumadocs-core/") ||
        spec === "fumadocs-ui" ||
        spec.startsWith("fumadocs-ui/") ||
        spec.startsWith("@fumadocs/")
      ) {
        errors.push(
          `Layer violation: pure playground module ${relPath} must not import router/docs package "${spec}"`,
        )
      }
    }
    errors.push(
      ...validateTimePackageSubpathIsolation(content, relPath, parsedSource),
    )
    errors.push(
      ...validateVerticalSeparatorAlignment(content, relPath, parsedSource),
    )
    errors.push(
      ...validateNoOverlayShellDataSlotOverride(content, relPath, parsedSource),
    )
    errors.push(
      ...validateNoBaseUiDataSelectedVariant(content, relPath, parsedSource),
    )
  }

  errors.push(
    ...validateDocsNonEntryUiImports(rootDir, {
      nonEntryUiAliases,
      specifiersByRelPath: playgroundSpecifiersByRelPath,
    }),
  )

  for (const filePath of walkFiles(testsDir)) {
    if (!SOURCE_EXTENSIONS_RE.test(path.basename(filePath))) {
      continue
    }
    const content = fs.readFileSync(filePath, "utf8")
    if (content.includes("@systheme/time")) {
      const relPath = toPosixPath(path.relative(rootDir, filePath))
      errors.push(...validateTimePackageSubpathIsolation(content, relPath))
    }
  }
  errors.push(
    ...validateManifestDependencySync(assembledRegistry.items, {
      rootDir,
      stockUiNames,
      parsedSourceByRelPath,
      specifiersByRelPath,
    }),
  )
  errors.push(
    ...validateCapabilityIsolation(itemByName, {
      rootDir,
      strictRuleKeys: true,
      parsedSourceByRelPath,
      specifiersByRelPath,
    }),
  )

  errors.push(...validateRegistryJsonFreshness(rootDir, { assembledRegistry }))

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
      process.exit(1)
    }
  }

  if (freshnessOnly) {
    const freshnessErrors = validateRegistryJsonFreshness()
    if (freshnessErrors.length > 0) {
      console.error("Registry freshness check failed:\n")
      for (const err of freshnessErrors) {
        console.error(`  - ${err}`)
      }
      process.exit(1)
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
    process.exit(1)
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
