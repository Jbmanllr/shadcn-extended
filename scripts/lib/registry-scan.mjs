import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import picomatch from "picomatch"
import ts from "typescript"

import { FORBIDDEN_PACKAGES } from "./invariants/core-purity-policy.mjs"
import {
  classifyRegistryDependency,
  INTERNAL_GITHUB_PREFIX,
  LEGACY_GITHUB_PREFIX,
  normalizeRegistryDependencyName,
  resolvePublishedRegistryDependencyName,
  sameRegistryDependencyName,
  toPosixPath,
} from "./registry-addressing.mjs"

export {
  classifyRegistryDependency,
  FORBIDDEN_PACKAGES,
  INTERNAL_GITHUB_PREFIX,
  LEGACY_GITHUB_PREFIX,
  normalizeRegistryDependencyName,
  resolvePublishedRegistryDependencyName,
  sameRegistryDependencyName,
  toPosixPath,
}

export const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
)

export const REGISTRY_DIR = path.join(ROOT_DIR, "registry")
export const REGISTRY_CORE_DIR = path.join(REGISTRY_DIR, "core")
export const REGISTRY_SHADCN_DIR = path.join(REGISTRY_DIR, "shadcn")
export const ROOT_REGISTRY_PATH = path.join(ROOT_DIR, "registry.json")
export const SHADCN_REGISTRY_SCHEMA =
  "https://ui.shadcn.com/schema/registry.json"
const SHADCN_REGISTRY_ITEM_SCHEMA =
  "https://ui.shadcn.com/schema/registry-item.json"

export const ALLOWED_REACT_PACKAGES = Object.freeze(["react", "react-dom"])

export const INTERNAL_UI_ITEMS = new Set([
  "calendar-adapter",
  "overflow-list",
  "temporal-picker",
  "temporal-segments",
  "time-picker-base",
])

export const EXTENDED_UI_ALIAS_PREFIX = "@/components/ui/shadcn-extended/"

export const VALID_MANIFEST_ITEM_TYPES = new Set([
  "registry:lib",
  "registry:hook",
  "registry:ui",
  "registry:component",
  "registry:style",
])

export const REGISTRY_TIER_ORDER = Object.freeze([1, 2, 3])
export const VALID_REGISTRY_TIERS = new Set(REGISTRY_TIER_ORDER)
export const DEFAULT_REGISTRY_TIER = 1

export const VALID_SHADCN_TARGET_ALIASES = new Set([
  "ui",
  "lib",
  "hooks",
  "components",
])

export const BARREL_FILENAMES = new Set([
  "index.ts",
  "index.tsx",
  "index.js",
  "index.jsx",
  "index.mjs",
  "index.cjs",
])

export const SOURCE_EXTENSIONS_RE = /\.(ts|tsx|js|jsx|mts|mjs|cts|cjs)$/

function stripNpmVersion(dep) {
  if (dep.startsWith("@")) {
    const atIdx = dep.indexOf("@", 1)
    return atIdx > 0 ? dep.slice(0, atIdx) : dep
  }
  const atIdx = dep.indexOf("@")
  return atIdx > 0 ? dep.slice(0, atIdx) : dep
}

export function isPackageMatch(specifier, packagePattern) {
  const normalized = stripNpmVersion(specifier)
  if (packagePattern.endsWith("/")) {
    return normalized.startsWith(packagePattern)
  }
  return (
    normalized === packagePattern || normalized.startsWith(`${packagePattern}/`)
  )
}

export function getNpmPackageName(specifier) {
  const normalized = stripNpmVersion(specifier)
  if (normalized.startsWith("@")) {
    const parts = normalized.split("/")
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : normalized
  }
  return normalized.split("/")[0] ?? normalized
}

export function stripSourceExtension(specifier) {
  return specifier.replace(SOURCE_EXTENSIONS_RE, "")
}

const REGISTRY_LAYER_ROOT_RE = /^registry\/([^/]+)\//
const REGISTRY_SOURCE_PATH_RE = /^registry\/(?!base\/)[^/]+\//
const REGISTRY_TARGET_UI_PATH_RE = /^registry\/(?!core\/|base\/)[^/]+\/ui\//
const REGISTRY_TARGET_EXAMPLE_PATH_RE =
  /^registry\/(?!core\/|base\/)[^/]+\/examples\//
const DOCS_PLAYGROUND_OR_RECIPE_PATH_RE =
  /^apps\/docs\/src\/(?:playgrounds|recipes)\//

export function getRegistryLayerRoot(filePath) {
  const relPosix = toPosixPath(filePath)
  return REGISTRY_LAYER_ROOT_RE.exec(relPosix)?.[1] ?? null
}

export function isRegistryPath(filePath) {
  return REGISTRY_SOURCE_PATH_RE.test(toPosixPath(filePath))
}

export function isRegistryUiPath(filePath) {
  return REGISTRY_TARGET_UI_PATH_RE.test(toPosixPath(filePath))
}

export function isRegistryExamplePath(filePath) {
  return REGISTRY_TARGET_EXAMPLE_PATH_RE.test(toPosixPath(filePath))
}

export function isDocsPlaygroundOrRecipePath(filePath) {
  return DOCS_PLAYGROUND_OR_RECIPE_PATH_RE.test(toPosixPath(filePath))
}

// Keep the installer slug distinct from the host checkbox dependency.
export function registryUiEntryName(itemName) {
  return itemName === "extended-checkbox" ? "checkbox" : itemName
}

export function registryPathToConsumerAlias(fileRelPath) {
  const relPosix = toPosixPath(fileRelPath)
  const baseNoExt = stripSourceExtension(path.posix.basename(relPosix))
  if (relPosix.startsWith("registry/core/lib/")) {
    return `@/lib/${baseNoExt}`
  }
  if (relPosix.startsWith("registry/core/hooks/")) {
    return `@/hooks/${baseNoExt}`
  }
  if (
    relPosix.startsWith("registry/core/providers/") ||
    isRegistryUiPath(relPosix)
  ) {
    return `${EXTENDED_UI_ALIAS_PREFIX}${baseNoExt}`
  }
  if (REGISTRY_TARGET_EXAMPLE_PATH_RE.test(relPosix)) {
    return `@/components/${baseNoExt}`
  }
  return null
}

function registryFileToDestination(file) {
  if (typeof file?.target === "string" && file.target.trim().length > 0) {
    return toPosixPath(file.target.trim())
  }
  if (typeof file?.path !== "string") {
    return null
  }
  const relPosix = toPosixPath(file.path)
  const baseName = path.posix.basename(relPosix)
  if (relPosix.startsWith("registry/core/lib/")) {
    return `@lib/${baseName}`
  }
  if (relPosix.startsWith("registry/core/hooks/")) {
    return `@hooks/${baseName}`
  }
  if (
    relPosix.startsWith("registry/core/providers/") ||
    isRegistryUiPath(relPosix)
  ) {
    return `@ui/shadcn-extended/${baseName}`
  }
  if (REGISTRY_TARGET_EXAMPLE_PATH_RE.test(relPosix)) {
    return `@components/${baseName}`
  }
  return null
}

export function classifyRegistryItemKind(item) {
  const name = typeof item?.name === "string" ? item.name : ""
  const type = item?.type
  if (type === undefined) {
    return { kind: null, error: null }
  }
  if (typeof type !== "string" || !VALID_MANIFEST_ITEM_TYPES.has(type)) {
    return {
      kind: null,
      error: `Manifest "${name}" has invalid "type" (${JSON.stringify(type)}; expected one of ${[...VALID_MANIFEST_ITEM_TYPES].join(", ")})`,
    }
  }
  const hasDemoSuffix = name.endsWith("-demo")
  if (type === "registry:component") {
    if (!hasDemoSuffix) {
      return {
        kind: null,
        error: `Manifest "${name}" of type "registry:component" must end with "-demo"`,
      }
    }
    return { kind: "demo", error: null }
  }
  if (hasDemoSuffix) {
    return {
      kind: null,
      error: `Manifest "${name}" ends with "-demo" and must use type "registry:component" (got "${type}")`,
    }
  }
  if (type === "registry:ui") {
    return {
      kind: INTERNAL_UI_ITEMS.has(name) ? "internal-ui" : "public-ui",
      error: null,
    }
  }
  if (type === "registry:hook") {
    return { kind: "hook", error: null }
  }
  if (type === "registry:style") {
    return { kind: "style", error: null }
  }
  return { kind: "lib", error: null }
}

function validateRegistryItemTier(item) {
  const rawTier = item?.meta?.tier
  if (VALID_REGISTRY_TIERS.has(rawTier)) {
    return { tier: rawTier, effectiveTier: rawTier, error: null }
  }
  if (rawTier === undefined) {
    return { tier: null, effectiveTier: DEFAULT_REGISTRY_TIER, error: null }
  }
  return {
    tier: null,
    effectiveTier: DEFAULT_REGISTRY_TIER,
    error: `Manifest "${item.name}" has invalid meta.tier (${JSON.stringify(rawTier)}; expected 1, 2, or 3)`,
  }
}

function derivePrimaryEntryFile(item, kind) {
  const files = Array.isArray(item.files) ? item.files : []
  if (kind === "public-ui" || kind === "internal-ui") {
    const expectedSuffix = `/${registryUiEntryName(item.name)}.tsx`
    const matches = files.filter(
      (file) =>
        typeof file?.path === "string" &&
        toPosixPath(file.path).endsWith(expectedSuffix),
    )
    if (matches.length === 1) {
      return {
        entryFilePath: toPosixPath(matches[0].path),
        entryFileError: null,
      }
    }
    if (matches.length > 1) {
      return {
        entryFilePath: null,
        entryFileError: `UI item "${item.name}" has ambiguous entry files ending in "${expectedSuffix}": ${matches.map((file) => toPosixPath(file.path)).join(", ")}.`,
      }
    }
    return {
      entryFilePath: null,
      entryFileError: `Public UI item "${item.name}" is missing an entry file ending in "${expectedSuffix}".`,
    }
  }
  if (kind === "hook") {
    const expectedSuffix = `/${item.name}.ts`
    const matches = files.filter(
      (file) =>
        file?.type === "registry:hook" &&
        typeof file?.path === "string" &&
        toPosixPath(file.path).endsWith(expectedSuffix),
    )
    if (matches.length === 1) {
      return {
        entryFilePath: toPosixPath(matches[0].path),
        entryFileError: null,
      }
    }
    if (matches.length > 1) {
      return {
        entryFilePath: null,
        entryFileError: `Hook "${item.name}" has ambiguous registry:hook entry files ending in "${expectedSuffix}": ${matches.map((file) => toPosixPath(file.path)).join(", ")}.`,
      }
    }
    return {
      entryFilePath: null,
      entryFileError: `Hook "${item.name}" is missing a registry:hook entry file ending in "${expectedSuffix}".`,
    }
  }
  if (kind === "demo") {
    const expectedSuffix = `/${item.name}.tsx`
    const matches = files.filter(
      (file) =>
        typeof file?.path === "string" &&
        toPosixPath(file.path).endsWith(expectedSuffix),
    )
    if (matches.length === 1) {
      return {
        entryFilePath: toPosixPath(matches[0].path),
        entryFileError: null,
      }
    }
    if (matches.length > 1) {
      return {
        entryFilePath: null,
        entryFileError: `Demo "${item.name}" has ambiguous entry files ending in "${expectedSuffix}": ${matches.map((file) => toPosixPath(file.path)).join(", ")}.`,
      }
    }
    const fallback = files.find((file) => typeof file?.path === "string")
    if (fallback) {
      return { entryFilePath: toPosixPath(fallback.path), entryFileError: null }
    }
    return {
      entryFilePath: null,
      entryFileError: `Demo "${item.name}" is missing a source file path.`,
    }
  }
  if (kind === "lib") {
    const expectedSuffix = `/${item.name}.ts`
    const matches = files.filter(
      (file) =>
        typeof file?.path === "string" &&
        toPosixPath(file.path).endsWith(expectedSuffix),
    )
    if (matches.length === 1) {
      return {
        entryFilePath: toPosixPath(matches[0].path),
        entryFileError: null,
      }
    }
    return { entryFilePath: null, entryFileError: null }
  }
  return { entryFilePath: null, entryFileError: null }
}

function toOrderedItems(itemsOrMap) {
  if (itemsOrMap instanceof Map) {
    return [...itemsOrMap.values()]
  }
  if (Array.isArray(itemsOrMap)) {
    return itemsOrMap
  }
  return Array.isArray(itemsOrMap?.items) ? itemsOrMap.items : []
}

export function buildRegistryCatalog(
  itemsOrMap,
  { manifestRelPathByName } = {},
) {
  const rawItems = toOrderedItems(itemsOrMap)
  const validationErrors = []
  const ownershipErrors = []
  const uniqueItems = []
  const seenNames = new Set()

  for (const item of rawItems) {
    if (typeof item?.name !== "string" || item.name.length === 0) {
      continue
    }
    if (seenNames.has(item.name)) {
      validationErrors.push(`Duplicate registry item name "${item.name}"`)
      continue
    }
    seenNames.add(item.name)
    uniqueItems.push(item)
  }

  uniqueItems.sort((a, b) => a.name.localeCompare(b.name, "en"))

  const entries = []
  const entriesByName = new Map()
  const itemsByName = new Map()
  const byKind = {
    "public-ui": [],
    "internal-ui": [],
    hook: [],
    style: [],
    lib: [],
    demo: [],
  }
  const aliasToOwner = new Map()
  const destinationToOwner = new Map()
  const ownerLayersByAlias = new Map()
  const ownerLayerByItemName = new Map()
  const nonEntryUiAliases = new Map()
  const nonEntryCoreAliases = new Map()
  const reportedCollisionPairs = new Set()
  const publicCoreHelperAllowlist = new Set(["scroll-state-store"])

  for (const item of uniqueItems) {
    const { kind, error: kindError } = classifyRegistryItemKind(item)
    if (kindError !== null) {
      validationErrors.push(kindError)
    }
    const {
      tier,
      effectiveTier,
      error: tierError,
    } = validateRegistryItemTier(item)
    if (tierError !== null) {
      validationErrors.push(tierError)
    }
    const { entryFilePath, entryFileError } = derivePrimaryEntryFile(item, kind)
    const importPath =
      entryFilePath !== null ? registryPathToConsumerAlias(entryFilePath) : null

    const manifestRel = manifestRelPathByName?.get(item.name)
    const layer =
      typeof manifestRel === "string" ? getRegistryLayerRoot(manifestRel) : null
    if (layer !== null && layer !== "base") {
      ownerLayerByItemName.set(item.name, layer)
    }

    const ownedFiles = []
    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      const sourcePath = toPosixPath(file.path)
      const alias = registryPathToConsumerAlias(sourcePath)
      const destination = registryFileToDestination(file)
      const fileLayer = getRegistryLayerRoot(sourcePath)
      const ownership = {
        owner: item.name,
        sourcePath,
        alias,
        destination,
        layer: fileLayer,
        type: typeof file.type === "string" ? file.type : null,
      }
      ownedFiles.push(ownership)

      if (alias && fileLayer !== null && fileLayer !== "base") {
        let layers = ownerLayersByAlias.get(alias)
        if (layers === undefined) {
          layers = new Set()
          ownerLayersByAlias.set(alias, layers)
        }
        layers.add(fileLayer)
      }

      if (
        isRegistryUiPath(sourcePath) ||
        sourcePath.startsWith("registry/core/providers/") ||
        file.type === "registry:ui"
      ) {
        const baseName = stripSourceExtension(path.posix.basename(sourcePath))
        if (
          baseName !== registryUiEntryName(item.name) &&
          baseName !== "responsive-provider"
        ) {
          nonEntryUiAliases.set(EXTENDED_UI_ALIAS_PREFIX + baseName, {
            owner: item.name,
            baseName,
            sourcePath,
          })
        }
      } else if (
        alias !== null &&
        (item.files?.length ?? 0) > 1 &&
        (sourcePath.startsWith("registry/core/lib/") ||
          sourcePath.startsWith("registry/core/hooks/"))
      ) {
        const baseName = stripSourceExtension(path.posix.basename(sourcePath))
        if (
          baseName !== item.name &&
          !publicCoreHelperAllowlist.has(baseName)
        ) {
          const entryAlias =
            importPath ??
            (kind === "hook"
              ? `@/hooks/${item.name}`
              : kind === "lib"
                ? `@/lib/${item.name}`
                : `${EXTENDED_UI_ALIAS_PREFIX}${registryUiEntryName(item.name)}`)
          nonEntryCoreAliases.set(alias, {
            owner: item.name,
            baseName,
            sourcePath,
            entryAlias,
          })
        }
      }

      if (alias) {
        const existing = aliasToOwner.get(alias)
        if (existing !== undefined) {
          const pairKey = `${existing.owner}\0${existing.sourcePath}\0${item.name}\0${sourcePath}`
          reportedCollisionPairs.add(pairKey)
          if (existing.owner !== item.name) {
            ownershipErrors.push(
              `Consumer alias "${alias}" is claimed by multiple manifests: "${existing.owner}" and "${item.name}"`,
            )
          } else {
            const destSuffix = destination
              ? ` (destination "${destination}")`
              : ""
            ownershipErrors.push(
              `Manifest "${item.name}" claims consumer alias "${alias}"${destSuffix} from multiple source files: "${existing.sourcePath}" and "${sourcePath}"`,
            )
          }
        } else {
          aliasToOwner.set(alias, ownership)
        }
      }

      if (destination) {
        const existingDest = destinationToOwner.get(destination)
        if (existingDest !== undefined) {
          const pairKey = `${existingDest.owner}\0${existingDest.sourcePath}\0${item.name}\0${sourcePath}`
          if (!reportedCollisionPairs.has(pairKey)) {
            reportedCollisionPairs.add(pairKey)
            if (existingDest.owner !== item.name) {
              ownershipErrors.push(
                `Installed destination "${destination}" is claimed by multiple manifests: "${existingDest.owner}" ("${existingDest.sourcePath}") and "${item.name}" ("${sourcePath}")`,
              )
            } else {
              ownershipErrors.push(
                `Manifest "${item.name}" installs multiple source files to destination "${destination}": "${existingDest.sourcePath}" and "${sourcePath}"`,
              )
            }
          }
        } else {
          destinationToOwner.set(destination, ownership)
        }
      }
    }

    const catalogEntry = {
      name: item.name,
      type: typeof item.type === "string" ? item.type : "",
      kind,
      tier,
      effectiveTier,
      isInternal: kind === "internal-ui",
      entryFilePath,
      entryFileError,
      importPath,
      layer,
      files: ownedFiles,
      item,
    }
    entries.push(catalogEntry)
    entriesByName.set(item.name, catalogEntry)
    itemsByName.set(item.name, item)
    if (kind !== null) {
      byKind[kind].push(catalogEntry)
    }
  }

  return {
    entries,
    entriesByName,
    itemsByName,
    byKind,
    aliasToOwner,
    destinationToOwner,
    ownerLayersByAlias,
    ownerLayerByItemName,
    nonEntryUiAliases,
    nonEntryCoreAliases,
    ownershipErrors,
    validationErrors,
  }
}

export function walkFiles(dir) {
  if (!fs.existsSync(dir)) {
    return []
  }
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath))
    } else if (entry.isFile()) {
      results.push(fullPath)
    }
  }
  return results
}

function getScriptKind(fileName) {
  if (fileName.endsWith(".tsx")) {
    return ts.ScriptKind.TSX
  }
  if (fileName.endsWith(".jsx")) {
    return ts.ScriptKind.JSX
  }
  if (
    fileName.endsWith(".js") ||
    fileName.endsWith(".mjs") ||
    fileName.endsWith(".cjs")
  ) {
    return ts.ScriptKind.JS
  }
  return ts.ScriptKind.TS
}

export function toRegistryItemsMap(itemsOrMap) {
  if (itemsOrMap instanceof Map) {
    return itemsOrMap
  }
  const items = Array.isArray(itemsOrMap) ? itemsOrMap : itemsOrMap?.items
  const map = new Map()
  for (const item of items ?? []) {
    if (typeof item?.name === "string" && item.name.length > 0) {
      map.set(item.name, item)
    }
  }
  return map
}

export function parseSourceFile(
  source,
  fileName = "module.tsx",
  setParentNodes = false,
) {
  return ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    setParentNodes,
    getScriptKind(fileName),
  )
}

export function unwrapTypeExpressions(expr) {
  let current = expr
  while (current) {
    if (
      ts.isParenthesizedExpression(current) ||
      ts.isAsExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isTypeAssertionExpression(current) ||
      ts.isNonNullExpression(current)
    ) {
      current = current.expression
      continue
    }
    break
  }
  return current
}

export function getStaticPropertyName(name) {
  if (ts.isIdentifier(name)) return name.text
  const literal = ts.isComputedPropertyName(name)
    ? unwrapTypeExpressions(name.expression)
    : name
  return ts.isStringLiteralLike(literal) ? literal.text : null
}

function isDynamicImportCall(node) {
  return (
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword
  )
}

export function moduleReference(node) {
  let literal
  let isTypeOnly = false
  let isDynamicImport = false
  if (ts.isImportDeclaration(node)) {
    literal = node.moduleSpecifier
    const clause = node.importClause
    const bindings = clause?.namedBindings
    isTypeOnly =
      !!clause?.isTypeOnly ||
      (!clause?.name &&
        !!bindings &&
        ts.isNamedImports(bindings) &&
        bindings.elements.length > 0 &&
        bindings.elements.every((item) => item.isTypeOnly))
  } else if (ts.isExportDeclaration(node)) {
    literal = node.moduleSpecifier
    const bindings = node.exportClause
    isTypeOnly =
      node.isTypeOnly ||
      (!!bindings &&
        ts.isNamedExports(bindings) &&
        bindings.elements.length > 0 &&
        bindings.elements.every((item) => item.isTypeOnly))
  } else if (
    ts.isImportEqualsDeclaration(node) &&
    ts.isExternalModuleReference(node.moduleReference)
  ) {
    literal = node.moduleReference.expression
    isTypeOnly = node.isTypeOnly
  } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    literal = node.argument.literal
    isTypeOnly = true
  } else if (isDynamicImportCall(node)) {
    literal = unwrapTypeExpressions(node.arguments[0])
    isDynamicImport = true
  }
  if (!literal || !ts.isStringLiteralLike(literal)) return null
  return { specifier: literal.text, node: literal, isTypeOnly, isDynamicImport }
}

// Vite matches the Object.keys( prefix, including a qualified Object.
function objectKeysArgument(call) {
  const callee = call.expression
  if (
    callee.name.text !== "keys" ||
    callee.questionDotToken ||
    call.questionDotToken
  ) {
    return
  }
  const receiver = unwrapTypeExpressions(callee.expression)
  const name = ts.isPropertyAccessExpression(receiver)
    ? receiver.name
    : receiver
  if (!ts.isIdentifier(name) || name.text !== "Object") return

  return unwrapTypeExpressions(call.arguments[0])
}

// Vite glob expansion depends on the workspace file inventory. Other checks
// only need ordinary module names and must not treat a pattern as a package.
export function collectModuleSpecifierSites(sourceFile, onGlob) {
  const sites = []
  const keysOnlyStarts = onGlob && new Set()
  function visit(node) {
    const site = moduleReference(node)
    if (site) sites.push(site)
    // A type assertion around the leading call can add parentheses that
    // disappear before Vite sees it. Keep grouping around other expressions.
    if (ts.isParenthesizedExpression(node) && keysOnlyStarts?.has(node.pos)) {
      const inner = unwrapTypeExpressions(node)
      if (ts.isCallExpression(inner)) keysOnlyStarts.add(inner.pos)
    }
    if (
      onGlob &&
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    ) {
      const callee = node.expression
      const argument = objectKeysArgument(node)
      if (argument) {
        // Only a glob starting the argument loses its imports, even before ??.
        keysOnlyStarts.add(argument.pos)
      } else if (
        callee.name.text === "glob" &&
        ts.isMetaProperty(callee.expression) &&
        callee.expression.keywordToken === ts.SyntaxKind.ImportKeyword &&
        callee.expression.name.text === "meta" &&
        !keysOnlyStarts.has(node.pos)
      ) {
        onGlob(node.arguments)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return sites
}

export function extractImportSpecifiers(sourceOrFile, fileName = "module.tsx") {
  const sourceFile =
    typeof sourceOrFile === "string"
      ? parseSourceFile(sourceOrFile, fileName, false)
      : sourceOrFile
  return collectModuleSpecifierSites(sourceFile).map((site) => site.specifier)
}

function getObjectLiteralOption(object, key) {
  if (!object || !ts.isObjectLiteralExpression(object)) return undefined
  const property = object.properties.findLast(
    (entry) =>
      ts.isPropertyAssignment(entry) &&
      getStaticPropertyName(entry.name) === key,
  )
  return unwrapTypeExpressions(property?.initializer)
}

// Raw source and URL views read assets. An eager glob or an "import" option
// still executes the module and can close a cycle or reach private UI.
function isAssetGlobOptions(options) {
  const query =
    getObjectLiteralOption(options, "query") ??
    getObjectLiteralOption(options, "as")
  if (!query) return false
  if (ts.isStringLiteralLike(query)) {
    return /(?:^|[?&])(?:raw|url)(?:&|$)/.test(query.text)
  }
  // Vite encodes empty strings as bare flags, other values as key=value.
  return (
    getObjectLiteralOption(query, "raw")?.text === "" ||
    getObjectLiteralOption(query, "url")?.text === ""
  )
}

export function expandExecutableGlobImports(files, importer, args) {
  const [pattern, options] = [...args].map(unwrapTypeExpressions)
  if (!pattern || isAssetGlobOptions(options)) return []
  const root = importer.startsWith("apps/docs/") ? "apps/docs" : "."
  const resolve = (dir, spec) =>
    spec.startsWith("/")
      ? path.posix.join(root, spec)
      : path.posix.join(dir, spec)
  const base = getObjectLiteralOption(options, "base")
  const dir = resolve(path.posix.dirname(importer), base?.text ?? ".")
  const patterns = ts.isArrayLiteralExpression(pattern)
    ? pattern.elements
    : [pattern]
  const includePaths = []
  const excludePaths = []
  const includeAliases = []
  const excludeAliases = []
  const escapedAliases = []

  for (const element of patterns) {
    const literal = unwrapTypeExpressions(element)
    if (!ts.isStringLiteralLike(literal)) continue
    const negative = literal.text.startsWith("!")
    const raw = negative ? literal.text.slice(1) : literal.text
    if (raw.startsWith("@/")) {
      if (!negative && raw.split(/[\\/]/).includes("..")) {
        escapedAliases.push(raw)
        continue
      }
      if (negative) excludeAliases.push(raw)
      else includeAliases.push(raw)
      continue
    }
    const target = resolve(dir, raw)
    if (negative) excludePaths.push(target)
    else includePaths.push(target)
  }

  // Match Vite's glob options against the workspace inventory, without crawling the disk.
  const exhaustive =
    getObjectLiteralOption(options, "exhaustive")?.kind ===
    ts.SyntaxKind.TrueKeyword
  if (!exhaustive) excludePaths.push("**/node_modules/**")
  const matchOptions = {
    dot: exhaustive,
    nocase:
      getObjectLiteralOption(options, "caseSensitive")?.kind ===
      ts.SyntaxKind.FalseKeyword,
    noextglob: true,
    posix: true,
    windows: false,
  }

  const matched = [...escapedAliases]
  const matchesPath =
    includePaths.length > 0 ? picomatch(includePaths, matchOptions) : null
  const ignoresPath = picomatch(excludePaths, matchOptions)
  const matchesAlias =
    includeAliases.length > 0 ? picomatch(includeAliases, matchOptions) : null
  const ignoresAlias =
    excludeAliases.length > 0 ? picomatch(excludeAliases, matchOptions) : null

  for (const file of files) {
    if (file === importer) continue
    if (matchesPath && matchesPath(file) && !ignoresPath(file)) {
      matched.push(file)
      continue
    }
    if (matchesAlias) {
      const alias = registryPathToConsumerAlias(file)
      if (!alias) continue
      const aliasWithExt = `${alias}${path.posix.extname(file)}`
      const isIncluded = matchesAlias(aliasWithExt) || matchesAlias(alias)
      const isIgnored =
        ignoresAlias !== null &&
        (ignoresAlias(aliasWithExt) || ignoresAlias(alias))
      if (isIncluded && !isIgnored) {
        matched.push(file)
      }
    }
  }

  return matched
}

export function collectExecutableGlobImports(sourceFile, importer, files) {
  const globs = []
  collectModuleSpecifierSites(sourceFile, (args) => {
    globs.push(...expandExecutableGlobImports(files, importer, args))
  })
  return globs
}

// A built item carries its own source. In checkout scans, an empty import
// list is a cache hit and a missing root means the caller allows no file IO.
export function readRegistryFileSpecifiers(
  file,
  { rootDir, parsedSourceByRelPath, specifiersByRelPath },
) {
  if (typeof file.content === "string") {
    return extractImportSpecifiers(file.content, file.path ?? "module.tsx")
  }
  if (typeof file.path !== "string") return []

  const key = toPosixPath(file.path)
  const cached = specifiersByRelPath?.get(key)
  if (cached !== undefined) return cached
  const parsed = parsedSourceByRelPath?.get(key)
  if (parsed !== undefined) return extractImportSpecifiers(parsed, file.path)

  if (!rootDir) return []
  const fullPath = path.join(rootDir, file.path)
  if (!fs.existsSync(fullPath)) return []
  return extractImportSpecifiers(fs.readFileSync(fullPath, "utf8"), file.path)
}

export function detectDependencyCycles(graph, label) {
  const errors = []
  const state = new Map()
  const stack = []
  const reportedCycles = new Set()

  function dfs(node) {
    state.set(node, 1)
    stack.push(node)

    for (const dep of graph.get(node) ?? []) {
      const depState = state.get(dep) ?? 0
      if (depState === 1) {
        const startIdx = stack.indexOf(dep)
        const cycleNodes = [...stack.slice(startIdx), dep]
        const cycleKey = [...cycleNodes.slice(0, -1)].sort().join("->")
        if (!reportedCycles.has(cycleKey)) {
          reportedCycles.add(cycleKey)
          errors.push(`Cycle detected in ${label}: ${cycleNodes.join(" -> ")}`)
        }
      } else if (depState === 0) {
        dfs(dep)
      }
    }

    stack.pop()
    state.set(node, 2)
  }

  for (const node of graph.keys()) {
    if ((state.get(node) ?? 0) === 0) {
      dfs(node)
    }
  }

  return errors
}

export function parseWithParents(source, relPosix) {
  return parseSourceFile(source, relPosix, true)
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

function compareNamesEn(a, b) {
  return a.localeCompare(b, "en")
}

export function resolveTransitiveRegistryGraph(
  roots,
  itemsOrMap,
  rootDirOrOptions,
) {
  const itemsByName = toRegistryItemsMap(itemsOrMap)
  const rootNames = typeof roots === "string" ? [roots] : [...roots]
  const rootSet = new Set(rootNames)
  const options =
    typeof rootDirOrOptions === "string"
      ? { rootDir: rootDirOrOptions }
      : (rootDirOrOptions ?? {})
  const {
    rootDir,
    parsedSourceByRelPath,
    specifiersByRelPath,
    specifierCache,
    includeSourceSpecifiers = true,
    allowedRegistryDepUrlPrefix = null,
    excludeNames,
    publishedSite,
  } = options
  const sources = { rootDir, parsedSourceByRelPath, specifiersByRelPath }

  const visitedInternal = new Set()
  const orderedInternal = []
  const internalDependencies = []
  const registryDependencies = new Set()
  const hostDepSet = new Set()
  const npmDepSet = new Set()
  const directDependencies = new Set()
  const transitiveDependencies = new Set()
  const disallowedUrlRegistryDeps = []

  const normalizedUrlPrefix =
    typeof allowedRegistryDepUrlPrefix === "string" &&
    allowedRegistryDepUrlPrefix.trim().length > 0
      ? allowedRegistryDepUrlPrefix.trim().replace(/\/+$/, "")
      : null

  function visit(currentName) {
    if (excludeNames?.has(currentName) || visitedInternal.has(currentName)) {
      return
    }
    const currentItem = itemsByName.get(currentName)
    if (!currentItem) {
      return
    }
    visitedInternal.add(currentName)

    const isRoot = rootSet.has(currentName)
    for (const dep of currentItem.dependencies ?? []) {
      if (typeof dep === "string" && dep.length > 0) {
        npmDepSet.add(dep)
      }
      if (isRoot) {
        directDependencies.add(dep)
      }
      transitiveDependencies.add(dep)
    }
    for (const dep of currentItem.devDependencies ?? []) {
      if (isRoot) {
        directDependencies.add(dep)
      }
      transitiveDependencies.add(dep)
    }
    if (includeSourceSpecifiers) {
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
    }

    const nextTargets = []
    for (const rawRegDep of currentItem.registryDependencies ?? []) {
      const classified = classifyRegistryDependency(rawRegDep)
      if (classified.kind === "invalid") {
        continue
      }
      if (classified.kind === "url") {
        if (
          normalizedUrlPrefix === null ||
          !classified.raw.startsWith(`${normalizedUrlPrefix}/`)
        ) {
          disallowedUrlRegistryDeps.push({
            owner: currentName,
            dep: rawRegDep,
          })
        }
      }
      if (classified.name) {
        registryDependencies.add(classified.name)
      }

      if (publishedSite) {
        const slug = resolvePublishedRegistryDependencyName(
          rawRegDep,
          publishedSite,
        )
        if (slug && itemsByName.has(slug)) {
          nextTargets.push(slug)
        } else if (itemsByName.has(classified.raw)) {
          nextTargets.push(classified.raw)
        } else if (classified.kind === "bare") {
          hostDepSet.add(classified.raw)
        }
      } else if (classified.name && itemsByName.has(classified.name)) {
        nextTargets.push(classified.name)
      } else if (classified.kind === "bare") {
        hostDepSet.add(classified.raw)
      }
    }

    for (const target of nextTargets) {
      visit(target)
    }

    orderedInternal.push(currentName)
    if (!isRoot) {
      internalDependencies.push(currentName)
    }
  }

  for (const rootName of rootNames) {
    visit(rootName)
  }

  return {
    found: visitedInternal.size > 0,
    visitedInternal,
    orderedInternal,
    internalDependencies,
    hostDependencies: [...hostDepSet].sort(compareNamesEn),
    npmDependencies: [...npmDepSet].sort(compareNamesEn),
    registryDependencies,
    directDependencies,
    transitiveDependencies,
    disallowedUrlRegistryDeps,
  }
}

export function isShadcnRegistrySchema(parsed) {
  return (
    typeof parsed === "object" &&
    parsed !== null &&
    !Array.isArray(parsed) &&
    (parsed.$schema === SHADCN_REGISTRY_SCHEMA ||
      parsed.$schema === SHADCN_REGISTRY_ITEM_SCHEMA)
  )
}

function isBuiltRegistryItemObject(parsed, { requireSchema = false } = {}) {
  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    parsed.$schema === SHADCN_REGISTRY_SCHEMA ||
    Array.isArray(parsed.items)
  ) {
    return false
  }
  const hasShape = requireSchema
    ? parsed.$schema === SHADCN_REGISTRY_ITEM_SCHEMA
    : parsed.$schema === SHADCN_REGISTRY_ITEM_SCHEMA ||
      typeof parsed.type === "string" ||
      Array.isArray(parsed.files)
  return hasShape && typeof parsed.name === "string" && parsed.name.length > 0
}

export function loadBuiltRegistryDirectory(
  builtDir,
  { ignoreInvalidJson = false, requireSchema = false } = {},
) {
  const itemsByName = new Map()
  const files = []
  let registryIndex = null
  if (!fs.existsSync(builtDir)) {
    return { itemsByName, registryIndex, files }
  }

  for (const entry of fs.readdirSync(builtDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) {
      continue
    }
    const filePath = path.join(builtDir, entry.name)
    let parsed
    try {
      parsed = JSON.parse(fs.readFileSync(filePath, "utf8"))
    } catch (error) {
      if (ignoreInvalidJson) continue
      throw error
    }
    if (requireSchema && !isShadcnRegistrySchema(parsed)) {
      continue
    }
    files.push({ fileName: entry.name, filePath, parsed })
    if (
      entry.name === "registry.json" ||
      parsed?.$schema === SHADCN_REGISTRY_SCHEMA ||
      Array.isArray(parsed?.items)
    ) {
      if (entry.name === "registry.json") {
        registryIndex = parsed
      }
      continue
    }
    if (!isBuiltRegistryItemObject(parsed, { requireSchema })) {
      continue
    }
    if (itemsByName.has(parsed.name)) {
      throw new Error(
        `Duplicate built registry item name "${parsed.name}" found in "${entry.name}"`,
      )
    }
    itemsByName.set(parsed.name, parsed)
  }

  return { itemsByName, registryIndex, files }
}

export function loadBuiltRegistryItemsMap(builtDir) {
  return loadBuiltRegistryDirectory(builtDir).itemsByName
}
