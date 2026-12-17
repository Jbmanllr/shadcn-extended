import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"

import {
  classifyRegistryDependency,
  INTERNAL_GITHUB_PREFIX,
  normalizeRegistryDependencyName,
  resolvePublishedRegistryDependencyName,
  sameRegistryDependencyName,
} from "./registry-addressing.mjs"

export {
  classifyRegistryDependency,
  INTERNAL_GITHUB_PREFIX,
  normalizeRegistryDependencyName,
  resolvePublishedRegistryDependencyName,
  sameRegistryDependencyName,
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
export const SHADCN_REGISTRY_ITEM_SCHEMA =
  "https://ui.shadcn.com/schema/registry-item.json"

export const ALLOWED_REACT_PACKAGES = Object.freeze(["react", "react-dom"])

export const INTERNAL_UI_ITEMS = new Set([
  "calendar-adapter",
  "nav-indicator-classes",
  "overflow-list",
  "temporal-picker",
  "temporal-segments",
  "time-picker-base",
])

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

export const FORBIDDEN_PACKAGES = Object.freeze([
  "@radix-ui/",
  "vaul",
  "motion/react",
  "motion",
  "framer-motion",
  "cmdk",
])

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

export function toPosixPath(filePath) {
  return filePath.split(path.sep).join("/")
}

export function stripSourceExtension(specifier) {
  return specifier.replace(SOURCE_EXTENSIONS_RE, "")
}

const REGISTRY_LAYER_ROOT_RE = /^registry\/([^/]+)\//
const REGISTRY_SOURCE_PATH_RE = /^registry\/(?!base\/)[^/]+\//
const REGISTRY_TARGET_UI_PATH_RE = /^registry\/(?!core\/|base\/)[^/]+\/ui\//
const REGISTRY_TARGET_EXAMPLE_PATH_RE =
  /^registry\/(?!core\/|base\/)[^/]+\/examples\//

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
    return `@/components/ui/shadcn-extended/${baseNoExt}`
  }
  if (REGISTRY_TARGET_EXAMPLE_PATH_RE.test(relPosix)) {
    return `@/components/${baseNoExt}`
  }
  return null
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

export function isBuiltRegistryItemObject(
  parsed,
  { requireSchema = false } = {},
) {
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
