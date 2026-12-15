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
    const parsed = URL.parse(normalized)
    if (parsed) normalized = path.posix.basename(parsed.pathname)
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

function isDynamicImportCall(node) {
  return (
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword
  )
}

export function stringChunkContext(node) {
  for (let current = node.parent; current; current = current.parent) {
    if (
      ts.isImportDeclaration(current) ||
      ts.isExportDeclaration(current) ||
      ts.isLiteralTypeNode(current) ||
      ts.isTemplateLiteralTypeNode(current) ||
      ts.isImportTypeNode(current)
    ) {
      return "declaration"
    }
    if (isDynamicImportCall(current)) return "dynamic-import"
    if (
      ts.isExpression(current) &&
      !ts.isTemplateExpression(current) &&
      !ts.isTemplateSpan(current) &&
      !ts.isParenthesizedExpression(current)
    )
      break
  }
  return "value"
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

export function getLineNumber(sourceFile, node) {
  return (
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  )
}

function isStatementScope(node) {
  return (
    ts.isBlock(node) ||
    ts.isSourceFile(node) ||
    ts.isModuleBlock(node) ||
    ts.isCaseClause(node) ||
    ts.isDefaultClause(node)
  )
}

function isAssignmentTargetFor(target, identifierName) {
  const expr = unwrapTypeExpressions(target)
  if (!expr) {
    return false
  }
  if (ts.isIdentifier(expr)) {
    return expr.text === identifierName
  }
  if (ts.isArrayLiteralExpression(expr)) {
    return expr.elements.some((elem) => {
      if (ts.isSpreadElement(elem)) {
        return isAssignmentTargetFor(elem.expression, identifierName)
      }
      if (
        ts.isBinaryExpression(elem) &&
        elem.operatorToken.kind === ts.SyntaxKind.EqualsToken
      ) {
        return isAssignmentTargetFor(elem.left, identifierName)
      }
      return isAssignmentTargetFor(elem, identifierName)
    })
  }
  if (ts.isObjectLiteralExpression(expr)) {
    return expr.properties.some((prop) => {
      if (ts.isShorthandPropertyAssignment(prop)) {
        return prop.name.text === identifierName
      }
      if (ts.isPropertyAssignment(prop)) {
        const rhs = prop.initializer
        if (
          ts.isBinaryExpression(rhs) &&
          rhs.operatorToken.kind === ts.SyntaxKind.EqualsToken
        ) {
          return isAssignmentTargetFor(rhs.left, identifierName)
        }
        return isAssignmentTargetFor(rhs, identifierName)
      }
      if (ts.isSpreadAssignment(prop)) {
        return isAssignmentTargetFor(prop.expression, identifierName)
      }
      return false
    })
  }
  return false
}

function isImportValueBinding(stmt, identifierName) {
  const clause = ts.isImportDeclaration(stmt) ? stmt.importClause : undefined
  if (!clause || clause.isTypeOnly) {
    return false
  }
  if (clause.name?.text === identifierName) {
    return true
  }
  const bindings = clause.namedBindings
  if (!bindings) {
    return false
  }
  if (ts.isNamespaceImport(bindings)) {
    return bindings.name.text === identifierName
  }
  if (ts.isNamedImports(bindings)) {
    return bindings.elements.some(
      (elem) => !elem.isTypeOnly && elem.name.text === identifierName,
    )
  }
  return false
}

function scopeDirectlyShadows(node, identifierName, ignoreImports = false) {
  if (ts.isFunctionLike(node)) {
    if (
      node.parameters.some((param) =>
        bindingPatternContainsIdentifier(param.name, identifierName),
      )
    ) {
      return true
    }
    if (
      (ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node)) &&
      node.name?.text === identifierName
    ) {
      return true
    }
  }
  if (ts.isClassExpression(node) && node.name?.text === identifierName) {
    return true
  }
  if (
    ts.isCatchClause(node) &&
    node.variableDeclaration &&
    bindingPatternContainsIdentifier(
      node.variableDeclaration.name,
      identifierName,
    )
  ) {
    return true
  }
  if (
    (ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node)) &&
    node.initializer &&
    ts.isVariableDeclarationList(node.initializer) &&
    node.initializer.declarations.some((decl) =>
      bindingPatternContainsIdentifier(decl.name, identifierName),
    )
  ) {
    return true
  }
  if (isStatementScope(node)) {
    for (const stmt of node.statements) {
      if (
        ts.isVariableStatement(stmt) &&
        stmt.declarationList.declarations.some((decl) =>
          bindingPatternContainsIdentifier(decl.name, identifierName),
        )
      ) {
        return true
      }
      if (
        (ts.isFunctionDeclaration(stmt) ||
          ts.isClassDeclaration(stmt) ||
          ts.isEnumDeclaration(stmt)) &&
        stmt.name?.text === identifierName
      ) {
        return true
      }
      if (
        !ignoreImports &&
        (ts.isSourceFile(node) || ts.isModuleBlock(node)) &&
        isImportValueBinding(stmt, identifierName)
      ) {
        return true
      }
    }
  }
  return false
}

function hasDirectReassignment(scopeNode, identifierName) {
  let reassigned = false
  function visit(node) {
    if (reassigned) {
      return
    }
    if (node !== scopeNode && scopeDirectlyShadows(node, identifierName)) {
      return
    }
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      node.operatorToken.kind <= ts.SyntaxKind.LastAssignment &&
      isAssignmentTargetFor(node.left, identifierName)
    ) {
      reassigned = true
      return
    }
    if (
      (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
      (node.operator === ts.SyntaxKind.PlusPlusToken ||
        node.operator === ts.SyntaxKind.MinusMinusToken) &&
      isAssignmentTargetFor(node.operand, identifierName)
    ) {
      reassigned = true
      return
    }
    ts.forEachChild(node, visit)
  }
  ts.forEachChild(scopeNode, visit)
  return reassigned
}

function isHoistingBoundary(scope) {
  return (
    ts.isSourceFile(scope) ||
    ts.isModuleBlock(scope) ||
    (ts.isBlock(scope) &&
      Boolean(scope.parent && ts.isFunctionLike(scope.parent)))
  )
}

function hasNestedHoistedVar(scope, identifierName) {
  let found = false
  function visit(node) {
    if (found || ts.isFunctionLike(node)) {
      return
    }
    if (
      ts.isVariableDeclarationList(node) &&
      (node.flags & (ts.NodeFlags.Const | ts.NodeFlags.Let)) === 0 &&
      node.declarations.some((decl) =>
        bindingPatternContainsIdentifier(decl.name, identifierName),
      )
    ) {
      found = true
      return
    }
    ts.forEachChild(node, visit)
  }
  for (const stmt of scope.statements) {
    if (ts.isVariableStatement(stmt)) {
      continue
    }
    visit(stmt)
    if (found) {
      return true
    }
  }
  return false
}

function getBindingKind(declList) {
  if ((declList.flags & ts.NodeFlags.Const) !== 0) {
    return "const"
  }
  if ((declList.flags & ts.NodeFlags.Let) !== 0) {
    return "let"
  }
  return "var"
}

export function isIdentifierShadowed(
  identifierName,
  fromNode,
  { ignoreImports = false } = {},
) {
  for (let scope = fromNode?.parent; scope; scope = scope.parent) {
    if (scopeDirectlyShadows(scope, identifierName, ignoreImports)) {
      return true
    }
    if (
      isHoistingBoundary(scope) &&
      hasNestedHoistedVar(scope, identifierName)
    ) {
      return true
    }
  }
  return false
}

export function resolveLexicalBindings(
  identifierName,
  fromNode,
  { constOnly = false, includeDestructured = false } = {},
) {
  for (let scope = fromNode?.parent; scope; scope = scope.parent) {
    if (
      ts.isFunctionLike(scope) &&
      (scope.parameters.some((param) =>
        bindingPatternContainsIdentifier(param.name, identifierName),
      ) ||
        ((ts.isFunctionExpression(scope) || ts.isFunctionDeclaration(scope)) &&
          scope.name?.text === identifierName))
    ) {
      return []
    }
    if (ts.isClassExpression(scope) && scope.name?.text === identifierName) {
      return []
    }
    if (
      ts.isCatchClause(scope) &&
      scope.variableDeclaration &&
      bindingPatternContainsIdentifier(
        scope.variableDeclaration.name,
        identifierName,
      )
    ) {
      return []
    }
    if (
      (ts.isForStatement(scope) ||
        ts.isForInStatement(scope) ||
        ts.isForOfStatement(scope)) &&
      scope.initializer &&
      ts.isVariableDeclarationList(scope.initializer)
    ) {
      const bindingKind = getBindingKind(scope.initializer)
      const matched = scope.initializer.declarations.filter((decl) =>
        bindingPatternContainsIdentifier(decl.name, identifierName),
      )
      if (matched.length > 0) {
        if (!ts.isForStatement(scope) || matched.length > 1) {
          return []
        }
        const decl = matched[0]
        if (!decl.initializer || (constOnly && bindingKind !== "const")) {
          return []
        }
        if (
          bindingKind !== "const" &&
          hasDirectReassignment(scope, identifierName)
        ) {
          return []
        }
        if (ts.isIdentifier(decl.name)) {
          return [
            {
              decl,
              initializer: decl.initializer,
              bindingKind,
              propertyPath: [],
            },
          ]
        }
        if (includeDestructured) {
          const propertyPath = findObjectBindingPath(decl.name, identifierName)
          if (propertyPath !== null) {
            return [
              {
                decl,
                initializer: decl.initializer,
                bindingKind,
                propertyPath,
              },
            ]
          }
        }
        return []
      }
    }
    if (isStatementScope(scope)) {
      const results = []
      let shadowed = false
      for (const stmt of scope.statements) {
        if (ts.isVariableStatement(stmt)) {
          const bindingKind = getBindingKind(stmt.declarationList)
          for (const decl of stmt.declarationList.declarations) {
            if (!bindingPatternContainsIdentifier(decl.name, identifierName)) {
              continue
            }
            shadowed = true
            if (!decl.initializer || (constOnly && bindingKind !== "const")) {
              return []
            }
            if (
              bindingKind !== "const" &&
              hasDirectReassignment(scope, identifierName)
            ) {
              return []
            }
            if (ts.isIdentifier(decl.name)) {
              results.push({
                decl,
                initializer: decl.initializer,
                bindingKind,
                propertyPath: [],
              })
            } else if (includeDestructured) {
              const propertyPath = findObjectBindingPath(
                decl.name,
                identifierName,
              )
              if (propertyPath === null) {
                return []
              }
              results.push({
                decl,
                initializer: decl.initializer,
                bindingKind,
                propertyPath,
              })
            } else {
              return []
            }
          }
        } else if (
          (ts.isFunctionDeclaration(stmt) ||
            ts.isClassDeclaration(stmt) ||
            ts.isEnumDeclaration(stmt)) &&
          stmt.name?.text === identifierName
        ) {
          return []
        } else if (
          (ts.isSourceFile(scope) || ts.isModuleBlock(scope)) &&
          isImportValueBinding(stmt, identifierName)
        ) {
          return []
        }
      }
      if (
        isHoistingBoundary(scope) &&
        hasNestedHoistedVar(scope, identifierName)
      ) {
        return []
      }
      if (shadowed) {
        return results.length === 1 ? results : []
      }
    }
  }
  return []
}

function stepObjectLiteralProperty(rawExpr, key, visited) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return null
  }
  if (ts.isObjectLiteralExpression(expr)) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    let matched = null
    for (const prop of expr.properties) {
      if (
        ts.isPropertyAssignment(prop) &&
        resolveLexicalPropertyName(prop.name) === key
      ) {
        matched = prop.initializer
      } else if (
        ts.isShorthandPropertyAssignment(prop) &&
        prop.name.text === key
      ) {
        matched = prop.name
      } else if (ts.isSpreadAssignment(prop)) {
        const fromSpread = stepObjectLiteralProperty(
          prop.expression,
          key,
          nextVisited,
        )
        if (fromSpread !== null) {
          matched = fromSpread
        }
      }
    }
    return matched
  }
  if (ts.isIdentifier(expr)) {
    const bindings = resolveLexicalBindings(expr.text, expr, {
      constOnly: true,
      includeDestructured: true,
    })
    if (bindings.length !== 1) {
      return null
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    let current = bindings[0].initializer
    for (const part of bindings[0].propertyPath) {
      current = stepObjectLiteralProperty(current, part, nextVisited)
      if (!current) {
        return null
      }
    }
    return stepObjectLiteralProperty(current, key, nextVisited)
  }
  return null
}

export function resolveStaticKeyExpr(rawExpr, visited = new Set()) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return null
  }
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text
  }
  if (ts.isIdentifier(expr)) {
    const bindings = resolveLexicalBindings(expr.text, expr, {
      constOnly: true,
      includeDestructured: true,
    })
    if (bindings.length !== 1) {
      return null
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    let current = bindings[0].initializer
    for (const key of bindings[0].propertyPath) {
      current = stepObjectLiteralProperty(current, key, nextVisited)
      if (!current) {
        return null
      }
    }
    return resolveStaticKeyExpr(current, nextVisited)
  }
  if (
    ts.isPropertyAccessExpression(expr) ||
    ts.isElementAccessExpression(expr)
  ) {
    const key = ts.isPropertyAccessExpression(expr)
      ? expr.name.text
      : resolveStaticKeyExpr(expr.argumentExpression, visited)
    if (key === null) {
      return null
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const propExpr = stepObjectLiteralProperty(
      expr.expression,
      key,
      nextVisited,
    )
    return propExpr ? resolveStaticKeyExpr(propExpr, nextVisited) : null
  }
  return null
}

export function resolveLexicalPropertyName(nameNode) {
  return (
    getStaticPropertyName(nameNode) ??
    (ts.isComputedPropertyName(nameNode)
      ? resolveStaticKeyExpr(nameNode.expression)
      : null)
  )
}

function findObjectBindingPath(bindingName, targetName) {
  if (ts.isIdentifier(bindingName)) {
    return bindingName.text === targetName ? [] : null
  }
  if (!ts.isObjectBindingPattern(bindingName)) {
    return null
  }
  for (const elem of bindingName.elements) {
    if (!ts.isBindingElement(elem) || elem.dotDotDotToken) {
      continue
    }
    const subPath = findObjectBindingPath(elem.name, targetName)
    if (subPath === null) {
      continue
    }
    const key = elem.propertyName
      ? resolveLexicalPropertyName(elem.propertyName)
      : ts.isIdentifier(elem.name)
        ? elem.name.text
        : null
    return key === null ? null : [key, ...subPath]
  }
  return null
}

function bindingPatternContainsIdentifier(bindingName, identifierName) {
  if (ts.isIdentifier(bindingName)) {
    return bindingName.text === identifierName
  }
  if (
    ts.isObjectBindingPattern(bindingName) ||
    ts.isArrayBindingPattern(bindingName)
  ) {
    for (const element of bindingName.elements) {
      if (
        ts.isBindingElement(element) &&
        bindingPatternContainsIdentifier(element.name, identifierName)
      ) {
        return true
      }
    }
  }
  return false
}

export function collectSpreadObjects(rawExpr, visited = new Set()) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return []
  }
  if (ts.isObjectLiteralExpression(expr)) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const objs = [expr]
    for (const prop of expr.properties) {
      if (ts.isSpreadAssignment(prop)) {
        objs.push(...collectSpreadObjects(prop.expression, nextVisited))
      }
    }
    return objs
  }
  if (ts.isIdentifier(expr)) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const objs = []
    for (const { initializer } of resolveLexicalBindings(expr.text, expr)) {
      objs.push(...collectSpreadObjects(initializer, nextVisited))
    }
    return objs
  }
  if (ts.isConditionalExpression(expr)) {
    return [
      ...collectSpreadObjects(expr.whenTrue, visited),
      ...collectSpreadObjects(expr.whenFalse, visited),
    ]
  }
  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      return collectSpreadObjects(expr.right, visited)
    }
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken
    ) {
      return [
        ...collectSpreadObjects(expr.left, visited),
        ...collectSpreadObjects(expr.right, visited),
      ]
    }
  }
  return []
}

export function isStringChunkNode(node) {
  return (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node) ||
    ts.isTemplateTail(node)
  )
}
