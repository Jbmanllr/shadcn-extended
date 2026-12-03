import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"

export const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
)

export const INTERNAL_GITHUB_PREFIX = "Jbmanllr/shadcn-extended/"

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

export function getScriptKind(fileName) {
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

export function extractImportSpecifiers(source, fileName = "module.tsx") {
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    false,
    getScriptKind(fileName),
  )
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
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return specifiers
}
