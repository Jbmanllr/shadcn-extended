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

export const INTERNAL_GITHUB_PREFIX = "Jbmanllr/shadcn-extended/"

export const ALLOWED_REACT_PACKAGES = Object.freeze(["react", "react-dom"])

export const INTERNAL_UI_ITEMS = new Set([
  "calendar-adapter",
  "date-time-picker-base",
  "nav-indicator-classes",
  "overflow-list",
  "picker-form-field",
  "picker-shell",
  "selection-commit",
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

// Keep syntax recognition independent of the policies that consume an edge.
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
  } else if (
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword
  ) {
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
