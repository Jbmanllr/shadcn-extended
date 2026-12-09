import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"

export const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
)

export const REGISTRY_DIR = path.join(ROOT_DIR, "registry")
export const REGISTRY_CORE_DIR = path.join(REGISTRY_DIR, "core")
export const REGISTRY_SHADCN_DIR = path.join(REGISTRY_DIR, "shadcn")
export const ROOT_REGISTRY_PATH = path.join(ROOT_DIR, "registry.json")

export const INTERNAL_GITHUB_PREFIX = "Jbmanllr/systheme/"

export const ALLOWED_REACT_PACKAGES = Object.freeze(["react", "react-dom"])

export const INTERNAL_UI_ITEMS = new Set([
  "responsive-overlay",
  "drawer-surface",
  "sheet-surface",
  "dialog-surface",
  "popover-surface",
  "alert-drawer-surface",
  "action-sheet-core",
  "action-sheet-items",
  "action-sheet-drawer-surface",
  "action-sheet-sheet-surface",
  "responsive-drilldown",
  "responsive-action-sheet",
  "responsive-picker-frame",
  "selection-commit",
  "picker-form-field",
  "picker-shell",
  "responsive-picker-shell",
  "picker-tabs",
  "calendar-adapter",
  "time-picker-base",
  "time-range-picker-base",
  "date-picker-base",
  "date-time-picker-base",
  "sheet-filters-surface",
  "nav-indicator-classes",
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

export function isRegistryCorePath(filePath) {
  return toPosixPath(filePath).startsWith("registry/core/")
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

export function registryPathToConsumerAlias(fileRelPath) {
  const relPosix = toPosixPath(fileRelPath)
  const baseNoExt = stripSourceExtension(path.posix.basename(relPosix))
  if (relPosix.startsWith("registry/core/lib/")) {
    return `@/lib/${baseNoExt}`
  }
  if (relPosix.startsWith("registry/core/hooks/")) {
    return `@/hooks/${baseNoExt}`
  }
  if (relPosix.startsWith("registry/core/providers/")) {
    return `@/components/ui/${baseNoExt}`
  }
  if (REGISTRY_TARGET_UI_PATH_RE.test(relPosix)) {
    return `@/components/ui/${baseNoExt}`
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

export function normalizeRegistryDependencyName(dep) {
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
      // Malformed URL strings fall back to raw basename normalization below.
    }
  } else if (normalized.includes("/")) {
    normalized = path.posix.basename(normalized)
  }

  if (normalized.endsWith(".json")) {
    normalized = normalized.slice(0, -".json".length)
  }
  return normalized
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

export function extractImportSpecifiers(sourceOrFile, fileName = "module.tsx") {
  const sourceFile =
    typeof sourceOrFile === "string"
      ? parseSourceFile(sourceOrFile, fileName, false)
      : sourceOrFile
  const specifiers = []

  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      specifiers.push(node.moduleSpecifier.text)
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length > 0 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      specifiers.push(node.arguments[0].text)
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      specifiers.push(node.argument.literal.text)
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return specifiers
}
