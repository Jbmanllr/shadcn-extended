import path from "node:path"
import ts from "typescript"

import {
  extractCssRuleBlocks,
  findForbiddenThemeSelectorsInManifestCss,
  findForbiddenThemeTokensInManifestCss,
  getLineNumber,
  isIdentifierShadowed,
  normalizeCssFragment,
  parseWithParents,
  resolveLexicalBindings,
  resolveLexicalPropertyName,
  resolveStaticKeyExpr,
  splitTopLevelCssSelectors,
  stripCssComments,
  unwrapTypeExpressions,
} from "./css-invariants-ast.mjs"
import {
  getNpmPackageName,
  isPackageMatch,
  isRegistryExamplePath,
  isRegistryPath,
  isRegistryUiPath,
  registryPathToConsumerAlias,
  SOURCE_EXTENSIONS_RE,
  stripSourceExtension,
  toPosixPath,
} from "./registry-scan.mjs"

const REACT_CLIENT_HOOKS_AND_CONTEXT = new Set([
  "useState",
  "useEffect",
  "useLayoutEffect",
  "useInsertionEffect",
  "useRef",
  "useMemo",
  "useCallback",
  "useContext",
  "useId",
  "useSyncExternalStore",
  "useEffectEvent",
  "useTransition",
  "useDeferredValue",
  "useReducer",
  "useImperativeHandle",
  "useActionState",
  "useOptimistic",
  "useDebugValue",
  "use",
  "createContext",
])

const REACT_DOM_CLIENT_APIS = new Set([
  "createPortal",
  "flushSync",
  "requestFormReset",
  "unstable_batchedUpdates",
  "useFormState",
  "useFormStatus",
])

const FORBIDDEN_TIME_PACKAGE_DEPS = Object.freeze([
  "react",
  "react-dom",
  "@base-ui/react",
  "date-fns",
])

const REGISTRY_TS_FILE_RE = /\.(ts|tsx)$/
const TIME_SRC_TS_FILE_RE = /\.(ts|tsx|mts|cts)$/

const FORBIDDEN_RAW_JSX_TAGS = new Map([
  ["button", "stock <Button> (@/components/ui/button)"],
  ["label", "stock <Label> (@/components/ui/label) or <FieldLabel>"],
  ["hr", "stock <Separator> (@/components/ui/separator)"],
])

const ANIMATE_SPIN_TOKEN_RE = /(?:^|:)animate-spin$/
const DARK_VARIANT_RE = /(?:^|:)dark:/
const DARK_COLOR_UTILITY_RE =
  /^(?:bg|text|border|ring|outline|fill|stroke|from|via|to|accent|caret|decoration|divide|shadow|placeholder)-/
const HARDCODED_BASE_NOVA_TOKEN_RE =
  /(?:^|:)(bg-input\/30|border-input\/30|rounded-\[min\(var\(--radius-md\),10px\)\])$/
const DESTRUCTIVE_SLOT_REACH_RE = /(?:^|:)\*\*:data-\[slot=button\](?:$|:)/

const TIME_PACKAGE_NAME = "@systheme/time"
const ALLOWED_TIME_PACKAGE_SPECIFIERS = new Set([
  "@systheme/time/dst",
  "@systheme/time/format",
  "@systheme/time/grid",
  "@systheme/time/range",
])
const ALLOWED_TIME_RANGE_DEMOS = new Set([
  "registry/shadcn/examples/pickers/time/time-range-picker-demo.tsx",
])
const TIME_RANGE_MODULE_BASENAME_RE = /^time-range-picker(?:-|\.)/

function getMemberKey(expr) {
  if (ts.isPropertyAccessExpression(expr)) {
    return expr.name.text
  }
  if (ts.isElementAccessExpression(expr)) {
    return resolveStaticKeyExpr(expr.argumentExpression)
  }
  return null
}

export function hasUseClientDirective(sourceFile) {
  for (const stmt of sourceFile.statements) {
    if (ts.isExpressionStatement(stmt) && ts.isStringLiteral(stmt.expression)) {
      if (stmt.expression.text === "use client") {
        return true
      }
      continue
    }
    break
  }
  return false
}

function isValueImportDeclaration(stmt) {
  const clause = stmt.importClause
  if (!clause) {
    return true
  }
  if (clause.isTypeOnly) {
    return false
  }
  if (clause.name) {
    return true
  }
  const nb = clause.namedBindings
  if (!nb) {
    return false
  }
  if (ts.isNamespaceImport(nb)) {
    return true
  }
  if (ts.isNamedImports(nb)) {
    return nb.elements.some((elem) => !elem.isTypeOnly)
  }
  return false
}

function isValueExportDeclaration(stmt) {
  if (stmt.isTypeOnly || !stmt.moduleSpecifier) {
    return false
  }
  const clause = stmt.exportClause
  if (!clause || ts.isNamespaceExport(clause)) {
    return true
  }
  if (ts.isNamedExports(clause)) {
    return clause.elements.some((elem) => !elem.isTypeOnly)
  }
  return false
}

function isBaseUiSpecifier(specifier) {
  return (
    specifier === "@base-ui/react" || specifier.startsWith("@base-ui/react/")
  )
}

function resolveNamespaceKind(
  rawExpr,
  reactNamespaces,
  reactDomNamespaces,
  visited = new Set(),
) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr) || !ts.isIdentifier(expr)) {
    return null
  }
  const bindings = resolveLexicalBindings(expr.text, expr, {
    constOnly: false,
    includeDestructured: true,
  })
  if (bindings.length === 1) {
    const { initializer, propertyPath } = bindings[0]
    if (propertyPath.length !== 0) {
      return null
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    return resolveNamespaceKind(
      initializer,
      reactNamespaces,
      reactDomNamespaces,
      nextVisited,
    )
  }
  if (isIdentifierShadowed(expr.text, expr, { ignoreImports: true })) {
    return null
  }
  if (reactNamespaces.has(expr.text)) {
    return "react"
  }
  if (reactDomNamespaces.has(expr.text)) {
    return "react-dom"
  }
  if (expr.text === "React" && !isIdentifierShadowed("React", expr)) {
    return "react"
  }
  if (expr.text === "ReactDOM" && !isIdentifierShadowed("ReactDOM", expr)) {
    return "react-dom"
  }
  return null
}

function isClientApiForNamespace(nsKind, memberName) {
  if (nsKind === "react") {
    return REACT_CLIENT_HOOKS_AND_CONTEXT.has(memberName)
  }
  if (nsKind === "react-dom") {
    return REACT_DOM_CLIENT_APIS.has(memberName)
  }
  return false
}

function unwrapEnclosingTypeWrappers(node) {
  let current = node
  while (
    current.parent &&
    (ts.isParenthesizedExpression(current.parent) ||
      ts.isAsExpression(current.parent) ||
      ts.isSatisfiesExpression(current.parent) ||
      ts.isTypeAssertionExpression(current.parent) ||
      ts.isNonNullExpression(current.parent))
  ) {
    current = current.parent
  }
  return current
}

function getEnclosingCallCalleeParent(node) {
  const outer = unwrapEnclosingTypeWrappers(node)
  return outer.parent &&
    ts.isCallExpression(outer.parent) &&
    outer.parent.expression === outer
    ? outer.parent
    : null
}

function getEnclosingVarDeclInitializer(node) {
  const outer = unwrapEnclosingTypeWrappers(node)
  return outer.parent &&
    ts.isVariableDeclaration(outer.parent) &&
    ts.isIdentifier(outer.parent.name) &&
    outer.parent.initializer === outer
    ? outer.parent
    : null
}

function resolveClientApiCall(
  rawExpr,
  { reactNamespaces, reactDomNamespaces, namedClientImports, usedImports },
  visited = new Set(),
  touchedKeys,
) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return null
  }
  const memberKey = getMemberKey(expr)
  if (memberKey !== null) {
    const nsKind = resolveNamespaceKind(
      expr.expression,
      reactNamespaces,
      reactDomNamespaces,
      visited,
    )
    if (nsKind !== null && isClientApiForNamespace(nsKind, memberKey)) {
      return `${nsKind === "react" ? "React" : "ReactDOM"}.${memberKey}`
    }
    return null
  }
  if (!ts.isIdentifier(expr)) {
    return null
  }
  const bindings = resolveLexicalBindings(expr.text, expr, {
    constOnly: false,
    includeDestructured: true,
  })
  if (bindings.length === 1) {
    const { decl, initializer, propertyPath } = bindings[0]
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    if (propertyPath.length === 0) {
      const resolved = resolveClientApiCall(
        initializer,
        {
          reactNamespaces,
          reactDomNamespaces,
          namedClientImports,
          usedImports,
        },
        nextVisited,
        touchedKeys,
      )
      if (resolved !== null) {
        touchedKeys?.add(`${decl.pos}:*`)
      }
      return resolved
    }
    if (propertyPath.length === 1) {
      const nsKind = resolveNamespaceKind(
        initializer,
        reactNamespaces,
        reactDomNamespaces,
        nextVisited,
      )
      if (nsKind !== null && isClientApiForNamespace(nsKind, propertyPath[0])) {
        touchedKeys?.add(`${decl.pos}:${propertyPath[0]}`)
        return propertyPath[0]
      }
    }
    return null
  }
  if (isIdentifierShadowed(expr.text, expr, { ignoreImports: true })) {
    return null
  }
  const imported = namedClientImports.get(expr.text)
  if (imported) {
    usedImports.add(expr.text)
    return imported.apiName
  }
  return null
}

function checkClientModuleSpecifier(
  specifier,
  node,
  sourceFile,
  relPosix,
  clientAliases,
  stockClientAliases,
  verb,
  errors,
) {
  if (isBaseUiSpecifier(specifier)) {
    const line = getLineNumber(sourceFile, node)
    errors.push(
      `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — ${verb} "@base-ui/react" module "${specifier}" (use "import type" if only types are needed).`,
    )
    return
  }
  if (!specifier.startsWith("@/")) {
    return
  }
  const normalized = stripSourceExtension(specifier)
  const targetRel = clientAliases.get(normalized)
  if (targetRel !== undefined) {
    const line = getLineNumber(sourceFile, node)
    errors.push(
      `[rsc-boundary-purity] Non-"use client" module ${relPosix}:${line} ${verb} "use client" module "${specifier}" (${targetRel}) — add "use client" at top of file or switch to "import type".`,
    )
    return
  }
  if (stockClientAliases.has(normalized)) {
    const line = getLineNumber(sourceFile, node)
    errors.push(
      `[rsc-boundary-purity] Non-"use client" module ${relPosix}:${line} ${verb} stock "use client" module "${specifier}" — add "use client" at top of file or switch to "import type".`,
    )
  }
}

export function validateRscBoundaryPurity(
  entries,
  { stockClientAliases = new Set() } = {},
) {
  const errors = []
  const clientAliases = new Map()
  const normalizedEntries = []

  for (const entry of entries) {
    const relPosix = toPosixPath(entry.relPath)
    if (!isRegistryPath(relPosix) || !REGISTRY_TS_FILE_RE.test(relPosix)) {
      continue
    }
    const sourceFile =
      entry.parsedSourceFile ?? parseWithParents(entry.source, relPosix)
    const isClient = hasUseClientDirective(sourceFile)
    if (isClient) {
      const alias = registryPathToConsumerAlias(relPosix)
      if (alias !== null) {
        clientAliases.set(alias, relPosix)
      }
    }
    normalizedEntries.push({ relPosix, sourceFile, isClient })
  }

  for (const { relPosix, sourceFile, isClient } of normalizedEntries) {
    if (isClient) {
      continue
    }

    const reactNamespaces = new Set()
    const reactDomNamespaces = new Set()
    const namedClientImports = new Map()
    const usedImports = new Set()

    for (const stmt of sourceFile.statements) {
      if (
        ts.isImportDeclaration(stmt) &&
        ts.isStringLiteralLike(stmt.moduleSpecifier)
      ) {
        if (!isValueImportDeclaration(stmt)) {
          continue
        }
        const spec = stmt.moduleSpecifier.text
        checkClientModuleSpecifier(
          spec,
          stmt,
          sourceFile,
          relPosix,
          clientAliases,
          stockClientAliases,
          "value-imports",
          errors,
        )
        const clause = stmt.importClause
        if (!clause || (spec !== "react" && spec !== "react-dom")) {
          continue
        }
        const nsSet = spec === "react" ? reactNamespaces : reactDomNamespaces
        const apiSet =
          spec === "react"
            ? REACT_CLIENT_HOOKS_AND_CONTEXT
            : REACT_DOM_CLIENT_APIS
        if (clause.name) {
          nsSet.add(clause.name.text)
        }
        const nb = clause.namedBindings
        if (nb && ts.isNamespaceImport(nb)) {
          nsSet.add(nb.name.text)
        } else if (nb && ts.isNamedImports(nb)) {
          for (const elem of nb.elements) {
            if (elem.isTypeOnly) {
              continue
            }
            const importedName = elem.propertyName?.text ?? elem.name.text
            if (apiSet.has(importedName)) {
              namedClientImports.set(elem.name.text, {
                apiName: importedName,
                specNode: elem,
                moduleSpec: spec,
              })
            }
          }
        }
      } else if (
        ts.isExportDeclaration(stmt) &&
        stmt.moduleSpecifier &&
        ts.isStringLiteralLike(stmt.moduleSpecifier)
      ) {
        if (!isValueExportDeclaration(stmt)) {
          continue
        }
        const spec = stmt.moduleSpecifier.text
        checkClientModuleSpecifier(
          spec,
          stmt,
          sourceFile,
          relPosix,
          clientAliases,
          stockClientAliases,
          "value-re-exports",
          errors,
        )
        if (spec === "react" || spec === "react-dom") {
          if (!stmt.exportClause || ts.isNamespaceExport(stmt.exportClause)) {
            const line = getLineNumber(sourceFile, stmt)
            const exportForm = stmt.exportClause
              ? `namespace re-exports "${stmt.exportClause.name.text}"`
              : "wildcard re-exports"
            errors.push(
              `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — ${exportForm} from "${spec}" (re-exports client React APIs).`,
            )
          } else if (ts.isNamedExports(stmt.exportClause)) {
            const apiSet =
              spec === "react"
                ? REACT_CLIENT_HOOKS_AND_CONTEXT
                : REACT_DOM_CLIENT_APIS
            for (const elem of stmt.exportClause.elements) {
              if (elem.isTypeOnly) {
                continue
              }
              const exportedName = elem.propertyName?.text ?? elem.name.text
              if (apiSet.has(exportedName)) {
                const line = getLineNumber(sourceFile, elem)
                errors.push(
                  `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — re-exports client React API "${exportedName}" from "${spec}".`,
                )
              }
            }
          }
        }
      }
    }

    const invokedKeys = new Set()
    const uninvokedCandidates = []

    function visit(node) {
      if (
        ts.isVariableDeclaration(node) &&
        ts.isObjectBindingPattern(node.name) &&
        node.initializer
      ) {
        const nsKind = resolveNamespaceKind(
          node.initializer,
          reactNamespaces,
          reactDomNamespaces,
        )
        if (nsKind !== null) {
          const nsLabel = nsKind === "react" ? "React" : "ReactDOM"
          for (const {
            path: propPath,
            node: elemNode,
          } of collectDestructuredPaths(node.name)) {
            if (
              propPath.length === 1 &&
              isClientApiForNamespace(nsKind, propPath[0])
            ) {
              uninvokedCandidates.push({
                key: `${node.pos}:${propPath[0]}`,
                node: elemNode,
                apiName: `${nsLabel}.${propPath[0]}`,
                verb: "destructures",
              })
            }
          }
        }
      } else if (
        (ts.isPropertyAccessExpression(node) ||
          ts.isElementAccessExpression(node)) &&
        !getEnclosingCallCalleeParent(node)
      ) {
        const memberKey = getMemberKey(node)
        if (memberKey !== null) {
          const nsKind = resolveNamespaceKind(
            node.expression,
            reactNamespaces,
            reactDomNamespaces,
          )
          if (nsKind !== null && isClientApiForNamespace(nsKind, memberKey)) {
            const nsLabel = nsKind === "react" ? "React" : "ReactDOM"
            const apiName = `${nsLabel}.${memberKey}`
            const varDecl = getEnclosingVarDeclInitializer(node)
            if (varDecl) {
              uninvokedCandidates.push({
                key: `${varDecl.pos}:*`,
                node,
                apiName,
                verb: "references",
              })
            } else {
              const line = getLineNumber(sourceFile, node)
              errors.push(
                `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — references client React API "${apiName}".`,
              )
            }
          }
        }
      } else if (ts.isCallExpression(node)) {
        if (
          node.expression.kind === ts.SyntaxKind.ImportKeyword &&
          node.arguments.length > 0 &&
          ts.isStringLiteralLike(node.arguments[0])
        ) {
          checkClientModuleSpecifier(
            node.arguments[0].text,
            node,
            sourceFile,
            relPosix,
            clientAliases,
            stockClientAliases,
            "dynamically imports",
            errors,
          )
        } else {
          const touchedKeys = new Set()
          const apiName = resolveClientApiCall(
            node.expression,
            {
              reactNamespaces,
              reactDomNamespaces,
              namedClientImports,
              usedImports,
            },
            new Set(),
            touchedKeys,
          )
          if (apiName !== null) {
            for (const key of touchedKeys) {
              invokedKeys.add(key)
            }
            const line = getLineNumber(sourceFile, node)
            errors.push(
              `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — calls client React API "${apiName}()".`,
            )
          }
        }
      }
      ts.forEachChild(node, visit)
    }

    visit(sourceFile)

    for (const candidate of uninvokedCandidates) {
      if (invokedKeys.has(candidate.key)) {
        continue
      }
      const line = getLineNumber(sourceFile, candidate.node)
      errors.push(
        `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — ${candidate.verb} client React API "${candidate.apiName}".`,
      )
    }

    for (const [localName, info] of namedClientImports) {
      if (usedImports.has(localName)) {
        continue
      }
      const line = getLineNumber(sourceFile, info.specNode)
      errors.push(
        `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — value-imports client React API "${info.apiName}" from "${info.moduleSpec}".`,
      )
    }
  }

  return errors
}

function collectModuleSpecifierSites(sourceFile) {
  const sites = []
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      sites.push({
        specifier: node.moduleSpecifier.text,
        node: node.moduleSpecifier,
        isDynamicImport: false,
      })
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length > 0 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      sites.push({
        specifier: node.arguments[0].text,
        node: node.arguments[0],
        isDynamicImport: true,
      })
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      sites.push({
        specifier: node.argument.literal.text,
        node: node.argument.literal,
        isDynamicImport: false,
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return sites
}

export function validateTimePackagePurity(source, relPath, parsedSourceFile) {
  const relPosix = toPosixPath(relPath)
  if (
    !relPosix.startsWith("packages/time/src/") ||
    !TIME_SRC_TS_FILE_RE.test(relPosix)
  ) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  for (const stmt of sourceFile.statements) {
    if (
      ts.isExpressionStatement(stmt) &&
      ts.isStringLiteral(stmt.expression) &&
      stmt.expression.text === "use client"
    ) {
      const line = getLineNumber(sourceFile, stmt)
      errors.push(
        `[rsc-boundary-purity] Forbidden "use client" directive in pure zero-dependency package file ${relPosix}:${line}.`,
      )
    }
  }

  for (const { specifier, node } of collectModuleSpecifierSites(sourceFile)) {
    const matchedForbidden = FORBIDDEN_TIME_PACKAGE_DEPS.find((pkg) =>
      isPackageMatch(specifier, pkg),
    )
    if (matchedForbidden) {
      const line = getLineNumber(sourceFile, node)
      errors.push(
        `[rsc-boundary-purity] Forbidden "${matchedForbidden}" import "${specifier}" in pure @systheme/time source ${relPosix}:${line}.`,
      )
    } else if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
      const line = getLineNumber(sourceFile, node)
      errors.push(
        `[rsc-boundary-purity] Forbidden external import "${specifier}" in zero-dependency @systheme/time source ${relPosix}:${line}.`,
      )
    }
  }

  return errors
}

function isTypeOrModuleSpecifierString(node) {
  let current = node.parent
  while (current) {
    if (
      ts.isImportDeclaration(current) ||
      ts.isExportDeclaration(current) ||
      ts.isLiteralTypeNode(current) ||
      ts.isTemplateLiteralTypeNode(current) ||
      ts.isImportTypeNode(current)
    ) {
      return true
    }
    if (
      ts.isExpression(current) &&
      !ts.isTemplateExpression(current) &&
      !ts.isParenthesizedExpression(current)
    ) {
      return false
    }
    current = current.parent
  }
  return false
}

function getFinalTailwindUtility(token) {
  let bracketDepth = 0
  let parenDepth = 0
  let lastColon = -1
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i]
    if (ch === "[") bracketDepth += 1
    else if (ch === "]" && bracketDepth > 0) bracketDepth -= 1
    else if (ch === "(") parenDepth += 1
    else if (ch === ")" && parenDepth > 0) parenDepth -= 1
    else if (ch === ":" && bracketDepth === 0 && parenDepth === 0) {
      lastColon = i
    }
  }
  return lastColon >= 0 ? token.slice(lastColon + 1) : token
}

function isStringChunkNode(node) {
  return (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node) ||
    ts.isTemplateTail(node)
  )
}

export function validateStockFirstZeroRestyle(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (
    (!isRegistryUiPath(relPosix) && !isRegistryExamplePath(relPosix)) ||
    !REGISTRY_TS_FILE_RE.test(relPosix)
  ) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  function visit(node) {
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      ts.isIdentifier(node.tagName)
    ) {
      const replacement = FORBIDDEN_RAW_JSX_TAGS.get(node.tagName.text)
      if (replacement !== undefined) {
        const line = getLineNumber(sourceFile, node)
        errors.push(
          `[stock-first-zero-restyle] Forbidden raw <${node.tagName.text}> element in ${relPosix}:${line} — compose ${replacement} instead (ADR-0015).`,
        )
      }
    } else if (
      isStringChunkNode(node) &&
      !isTypeOrModuleSpecifierString(node)
    ) {
      const line = getLineNumber(sourceFile, node)
      for (const rawToken of node.text.split(/\s+/)) {
        if (rawToken.length === 0) {
          continue
        }
        if (ANIMATE_SPIN_TOKEN_RE.test(rawToken)) {
          errors.push(
            `[stock-first-zero-restyle] Forbidden "${rawToken}" spinner class in ${relPosix}:${line} — use stock <Spinner> (@/components/ui/spinner) instead (ADR-0015).`,
          )
        }
        if (DARK_VARIANT_RE.test(rawToken)) {
          const utility = getFinalTailwindUtility(rawToken)
          if (DARK_COLOR_UTILITY_RE.test(utility)) {
            errors.push(
              `[stock-first-zero-restyle] Forbidden manual dark: color override "${rawToken}" in ${relPosix}:${line} — rely on semantic theme tokens inherited from the host preset (ADR-0015).`,
            )
          }
        }
        const baseNovaMatch = HARDCODED_BASE_NOVA_TOKEN_RE.exec(rawToken)
        if (baseNovaMatch) {
          errors.push(
            `[stock-first-zero-restyle] Forbidden hardcoded base-nova token "${baseNovaMatch[1]}" in ${relPosix}:${line} — inherit host preset styling instead (ADR-0015).`,
          )
        }
        if (DESTRUCTIVE_SLOT_REACH_RE.test(rawToken)) {
          errors.push(
            `[stock-first-zero-restyle] Forbidden destructive slot-reach selector "${rawToken}" in ${relPosix}:${line} — pass variant/size props directly to stock <Button> instead (ADR-0015).`,
          )
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}

function normalizeCssDeclarationValue(value) {
  return normalizeCssFragment(String(value)).replace(
    /\s*!\s*important$/i,
    " !important",
  )
}

function parseCssDeclarationMap(directDecls) {
  const decls = new Map()
  let start = 0
  let parenDepth = 0
  let bracketDepth = 0
  function commit(segment) {
    const trimmed = segment.trim()
    if (trimmed.length === 0) {
      return
    }
    const colonIdx = trimmed.indexOf(":")
    if (colonIdx <= 0) {
      return
    }
    const prop = trimmed.slice(0, colonIdx).trim().toLowerCase()
    const rawVal = trimmed.slice(colonIdx + 1).trim()
    if (prop.length > 0 && rawVal.length > 0) {
      decls.set(prop, normalizeCssDeclarationValue(rawVal))
    }
  }
  for (let i = 0; i < directDecls.length; i += 1) {
    const ch = directDecls[i]
    if (ch === '"' || ch === "'") {
      const quote = ch
      i += 1
      while (i < directDecls.length && directDecls[i] !== quote) {
        i += directDecls[i] === "\\" ? 2 : 1
      }
    } else if (ch === "(") {
      parenDepth += 1
    } else if (ch === ")" && parenDepth > 0) {
      parenDepth -= 1
    } else if (ch === "[") {
      bracketDepth += 1
    } else if (ch === "]" && bracketDepth > 0) {
      bracketDepth -= 1
    } else if (ch === ";" && parenDepth === 0 && bracketDepth === 0) {
      commit(directDecls.slice(start, i))
      start = i + 1
    }
  }
  commit(directDecls.slice(start))
  return decls
}

function flattenManifestCssRules(cssObj, atRules = []) {
  if (!cssObj || typeof cssObj !== "object" || Array.isArray(cssObj)) {
    return []
  }
  const rules = []
  for (const [key, value] of Object.entries(cssObj)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      continue
    }
    const trimmedKey = key.trim()
    if (trimmedKey.startsWith("@")) {
      rules.push(
        ...flattenManifestCssRules(value, [
          ...atRules,
          normalizeCssFragment(trimmedKey),
        ]),
      )
      continue
    }
    const directDecls = []
    const nestedEntries = {}
    let hasNested = false
    for (const [prop, propVal] of Object.entries(value)) {
      if (propVal && typeof propVal === "object" && !Array.isArray(propVal)) {
        nestedEntries[prop] = propVal
        hasNested = true
      } else if (typeof propVal === "string" || typeof propVal === "number") {
        directDecls.push([
          prop.trim().toLowerCase(),
          normalizeCssDeclarationValue(propVal),
        ])
      }
    }
    if (directDecls.length > 0) {
      for (const selector of splitTopLevelCssSelectors(trimmedKey)) {
        rules.push({
          atRules,
          rawSelector: selector,
          normalizedSelector: normalizeCssFragment(selector),
          declarations: directDecls,
        })
      }
    }
    if (hasNested) {
      rules.push(...flattenManifestCssRules(nestedEntries, atRules))
    }
  }
  return rules
}

export function validateManifestCssMirrorSync(
  manifestEntries,
  indexCssSource,
  { indexCssPath = "src/index.css" } = {},
) {
  const errors = []
  const strippedIndexCss = stripCssComments(indexCssSource)
  const indexBlocks = extractCssRuleBlocks(strippedIndexCss)
  const indexDeclsByKey = new Map()

  for (const { prelude, directDecls, atRules } of indexBlocks) {
    const parsedDecls = parseCssDeclarationMap(directDecls)
    const atKey = atRules.join(" | ")
    for (const sel of splitTopLevelCssSelectors(prelude)) {
      const ruleKey = `${atKey} :: ${normalizeCssFragment(sel)}`
      let merged = indexDeclsByKey.get(ruleKey)
      if (!merged) {
        merged = new Map()
        indexDeclsByKey.set(ruleKey, merged)
      }
      for (const [prop, val] of parsedDecls) {
        merged.set(prop, val)
      }
    }
  }

  for (const { relPath, item } of manifestEntries) {
    const relPosix = toPosixPath(relPath)
    const cssObj = item?.css
    if (!cssObj || typeof cssObj !== "object" || Array.isArray(cssObj)) {
      continue
    }

    for (const hit of findForbiddenThemeSelectorsInManifestCss(cssObj)) {
      errors.push(
        `[non-modal-has-css-sync] ${relPosix} "css" must not define theme selector "${hit.token}" ("${hit.selector}") — keep manifest CSS strictly functional (ADR-0015).`,
      )
    }

    for (const hit of findForbiddenThemeTokensInManifestCss(cssObj)) {
      errors.push(
        `[non-modal-has-css-sync] ${relPosix} "css" must not define non-functional theme ${hit.kind} "${hit.token}" ("${hit.selector}") — keep manifest CSS strictly functional (ADR-0015).`,
      )
    }

    for (const rule of flattenManifestCssRules(cssObj)) {
      const atKey = rule.atRules.join(" | ")
      const ruleKey = `${atKey} :: ${rule.normalizedSelector}`
      const contextLabel =
        rule.atRules.length > 0 ? ` inside ${rule.atRules.join(" > ")}` : ""
      const mirroredDecls = indexDeclsByKey.get(ruleKey)
      if (!mirroredDecls) {
        errors.push(
          `[non-modal-has-css-sync] ${indexCssPath} is missing manifest CSS selector "${rule.rawSelector}"${contextLabel} from ${relPosix} (outside comments).`,
        )
        continue
      }
      for (const [prop, expectedVal] of rule.declarations) {
        const actualVal = mirroredDecls.get(prop)
        if (actualVal !== expectedVal) {
          errors.push(
            `[non-modal-has-css-sync] ${indexCssPath} declaration "${prop}" on "${rule.rawSelector}"${contextLabel} drifted from ${relPosix} (expected "${expectedVal}", got ${actualVal === undefined ? "missing" : `"${actualVal}"`}).`,
          )
        }
      }
    }
  }

  return errors
}

function isAllowedTimeRangeRegistryFile(relPosix) {
  if (isRegistryExamplePath(relPosix)) {
    return ALLOWED_TIME_RANGE_DEMOS.has(relPosix)
  }
  const baseName = path.posix.basename(relPosix)
  return TIME_RANGE_MODULE_BASENAME_RE.test(baseName)
}

export function validateTimePackageSubpathIsolation(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (
    (!relPosix.startsWith("registry/") &&
      !relPosix.startsWith("apps/docs/src/playgrounds/") &&
      !relPosix.startsWith("tests/")) ||
    !SOURCE_EXTENSIONS_RE.test(relPosix)
  ) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []
  const allowsNegativeDynamicCheck =
    relPosix.startsWith("tests/") &&
    source.includes("ERR_PACKAGE_PATH_NOT_EXPORTED")

  for (const {
    specifier,
    node,
    isDynamicImport,
  } of collectModuleSpecifierSites(sourceFile)) {
    if (
      specifier !== TIME_PACKAGE_NAME &&
      !specifier.startsWith(`${TIME_PACKAGE_NAME}/`)
    ) {
      continue
    }
    if (!ALLOWED_TIME_PACKAGE_SPECIFIERS.has(specifier)) {
      if (isDynamicImport && allowsNegativeDynamicCheck) {
        continue
      }
      const line = getLineNumber(sourceFile, node)
      errors.push(
        `[time-package-subpath-isolation] Disallowed "${specifier}" import in ${relPosix}:${line} — import strictly from @systheme/time/{dst,format,grid,range} (no bare root or internal subpath imports).`,
      )
      continue
    }
    if (
      specifier === `${TIME_PACKAGE_NAME}/range` &&
      isRegistryPath(relPosix) &&
      !isAllowedTimeRangeRegistryFile(relPosix)
    ) {
      const line = getLineNumber(sourceFile, node)
      errors.push(
        `[time-package-subpath-isolation] Disallowed "@systheme/time/range" import in ${relPosix}:${line} — only time-range-picker* modules and time-range-picker-demo.tsx may import /range.`,
      )
    }
  }

  return errors
}

export function validateManifestDepSpecifierConsistency(manifestEntries) {
  const byPackage = new Map()

  for (const { relPath, item } of manifestEntries) {
    const relPosix = toPosixPath(relPath)
    for (const field of ["dependencies", "devDependencies"]) {
      const deps = item?.[field]
      if (!Array.isArray(deps)) {
        continue
      }
      for (const rawDep of deps) {
        if (typeof rawDep !== "string") {
          continue
        }
        const trimmed = rawDep.trim()
        if (trimmed.length === 0) {
          continue
        }
        const pkgName = getNpmPackageName(trimmed)
        let bySpecifier = byPackage.get(pkgName)
        if (!bySpecifier) {
          bySpecifier = new Map()
          byPackage.set(pkgName, bySpecifier)
        }
        let owners = bySpecifier.get(trimmed)
        if (!owners) {
          owners = []
          bySpecifier.set(trimmed, owners)
        }
        owners.push(relPosix)
      }
    }
  }

  const errors = []
  const sortedPackages = [...byPackage.keys()].sort()
  for (const pkgName of sortedPackages) {
    const bySpecifier = byPackage.get(pkgName)
    if (bySpecifier.size <= 1) {
      continue
    }
    const variants = [...bySpecifier.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        ([spec, owners]) =>
          `"${spec}" (${[...new Set(owners)].sort().join(", ")})`,
      )
    errors.push(
      `[manifest-dep-specifier-consistency] Inconsistent npm dependency specifiers for "${pkgName}": ${variants.join(" vs ")} — normalize every manifest to one identical specifier string.`,
    )
  }

  return errors
}

const FORBIDDEN_STATIC_JSX_HELPERS = new Set([
  "containsElementOfType",
  "partitionElementChildren",
])

const FORBIDDEN_CHILDREN_METHODS = new Set([
  "forEach",
  "map",
  "toArray",
  "only",
  "count",
])

const GLOBAL_WINDOW_NAMES = new Set(["window", "globalThis", "self"])

function collectDestructuredPaths(bindingName, prefix = []) {
  if (!ts.isObjectBindingPattern(bindingName)) {
    return []
  }
  const paths = []
  for (const elem of bindingName.elements) {
    if (!ts.isBindingElement(elem) || elem.dotDotDotToken) {
      continue
    }
    const key = elem.propertyName
      ? resolveLexicalPropertyName(elem.propertyName)
      : ts.isIdentifier(elem.name)
        ? elem.name.text
        : null
    if (key === null) {
      continue
    }
    const nextPath = [...prefix, key]
    if (ts.isIdentifier(elem.name)) {
      paths.push({ path: nextPath, node: elem })
    } else if (ts.isObjectBindingPattern(elem.name)) {
      paths.push(...collectDestructuredPaths(elem.name, nextPath))
    }
  }
  return paths
}

export function validateNoStaticJsxInspection(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!isRegistryUiPath(relPosix)) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []
  const reactNamespaceBindings = new Set()
  const reactChildrenBindings = new Set()
  const invokedDecls = new Set()
  const destructuredCandidates = []

  for (const stmt of sourceFile.statements) {
    if (
      !ts.isImportDeclaration(stmt) ||
      !stmt.importClause ||
      stmt.importClause.isTypeOnly ||
      !ts.isStringLiteralLike(stmt.moduleSpecifier)
    ) {
      continue
    }
    const moduleSpec = stmt.moduleSpecifier.text
    if (moduleSpec === "react" && stmt.importClause.name) {
      reactNamespaceBindings.add(stmt.importClause.name.text)
    }
    const nb = stmt.importClause.namedBindings
    if (!nb) {
      continue
    }
    if (moduleSpec === "react" && ts.isNamespaceImport(nb)) {
      reactNamespaceBindings.add(nb.name.text)
    } else if (ts.isNamedImports(nb)) {
      for (const spec of nb.elements) {
        if (spec.isTypeOnly) {
          continue
        }
        const importedName = spec.propertyName?.text ?? spec.name.text
        if (FORBIDDEN_STATIC_JSX_HELPERS.has(importedName)) {
          const line = getLineNumber(sourceFile, spec)
          errors.push(
            `[no-static-jsx-inspection] Forbidden static JSX inspection import "${importedName}" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
          )
        } else if (moduleSpec === "react" && importedName === "Children") {
          reactChildrenBindings.add(spec.name.text)
          const line = getLineNumber(sourceFile, spec)
          errors.push(
            `[no-static-jsx-inspection] Forbidden React.Children import in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
          )
        }
      }
    }
  }

  function isReactNamespaceExpr(rawExpr, visited = new Set()) {
    const expr = unwrapTypeExpressions(rawExpr)
    if (!expr || visited.has(expr) || !ts.isIdentifier(expr)) {
      return false
    }
    const bindings = resolveLexicalBindings(expr.text, expr, {
      constOnly: false,
      includeDestructured: true,
    })
    if (bindings.length === 1) {
      const nextVisited = new Set(visited)
      nextVisited.add(expr)
      return (
        bindings[0].propertyPath.length === 0 &&
        isReactNamespaceExpr(bindings[0].initializer, nextVisited)
      )
    }
    if (isIdentifierShadowed(expr.text, expr, { ignoreImports: true })) {
      return false
    }
    if (reactNamespaceBindings.has(expr.text)) {
      return true
    }
    return expr.text === "React" && !isIdentifierShadowed("React", expr)
  }

  function isReactChildrenExpr(rawExpr, visited = new Set(), touchedDecls) {
    const expr = unwrapTypeExpressions(rawExpr)
    if (!expr || visited.has(expr)) {
      return false
    }
    const key = getMemberKey(expr)
    if (key !== null) {
      return (
        key === "Children" && isReactNamespaceExpr(expr.expression, visited)
      )
    }
    if (!ts.isIdentifier(expr)) {
      return false
    }
    const bindings = resolveLexicalBindings(expr.text, expr, {
      constOnly: false,
      includeDestructured: true,
    })
    if (bindings.length === 1) {
      const { decl, initializer, propertyPath } = bindings[0]
      const nextVisited = new Set(visited)
      nextVisited.add(expr)
      const matched =
        (propertyPath.length === 0 &&
          isReactChildrenExpr(initializer, nextVisited, touchedDecls)) ||
        (propertyPath.length === 1 &&
          propertyPath[0] === "Children" &&
          isReactNamespaceExpr(initializer, nextVisited))
      if (matched) {
        touchedDecls?.add(decl)
      }
      return matched
    }
    if (isIdentifierShadowed(expr.text, expr, { ignoreImports: true })) {
      return false
    }
    if (reactChildrenBindings.has(expr.text)) {
      return true
    }
    return expr.text === "Children" && !isIdentifierShadowed("Children", expr)
  }

  function resolveForbiddenChildrenMethod(
    rawExpr,
    visited = new Set(),
    touchedDecls,
  ) {
    const expr = unwrapTypeExpressions(rawExpr)
    if (!expr || visited.has(expr)) {
      return null
    }
    const key = getMemberKey(expr)
    if (key !== null) {
      return FORBIDDEN_CHILDREN_METHODS.has(key) &&
        isReactChildrenExpr(expr.expression, visited, touchedDecls)
        ? key
        : null
    }
    if (!ts.isIdentifier(expr)) {
      return null
    }
    const bindings = resolveLexicalBindings(expr.text, expr, {
      constOnly: false,
      includeDestructured: true,
    })
    if (bindings.length !== 1) {
      return null
    }
    const { decl, initializer, propertyPath } = bindings[0]
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    if (propertyPath.length === 0) {
      const resolved = resolveForbiddenChildrenMethod(
        initializer,
        nextVisited,
        touchedDecls,
      )
      if (resolved) {
        touchedDecls?.add(decl)
      }
      return resolved
    }
    if (
      propertyPath.length === 1 &&
      FORBIDDEN_CHILDREN_METHODS.has(propertyPath[0]) &&
      isReactChildrenExpr(initializer, nextVisited, touchedDecls)
    ) {
      touchedDecls?.add(decl)
      return propertyPath[0]
    }
    if (
      propertyPath.length === 2 &&
      propertyPath[0] === "Children" &&
      FORBIDDEN_CHILDREN_METHODS.has(propertyPath[1]) &&
      isReactNamespaceExpr(initializer, nextVisited)
    ) {
      touchedDecls?.add(decl)
      return propertyPath[1]
    }
    return null
  }

  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isObjectBindingPattern(node.name) &&
      node.initializer
    ) {
      const paths = collectDestructuredPaths(node.name)
      for (const { path: propPath, node: elemNode } of paths) {
        const isChildrenExtract =
          propPath[0] === "Children" &&
          (propPath.length === 1 ||
            (propPath.length === 2 &&
              FORBIDDEN_CHILDREN_METHODS.has(propPath[1]))) &&
          isReactNamespaceExpr(node.initializer)
        const isMethodExtract =
          propPath.length === 1 &&
          FORBIDDEN_CHILDREN_METHODS.has(propPath[0]) &&
          isReactChildrenExpr(node.initializer)
        if (isChildrenExtract || isMethodExtract) {
          destructuredCandidates.push({
            decl: node,
            node: elemNode,
            label:
              propPath[0] === "Children"
                ? `React.${propPath.join(".")}`
                : `Children.${propPath[0]}`,
          })
        }
      }
    } else if (ts.isCallExpression(node)) {
      const expr = unwrapTypeExpressions(node.expression)
      if (
        ts.isIdentifier(expr) &&
        FORBIDDEN_STATIC_JSX_HELPERS.has(expr.text)
      ) {
        const line = getLineNumber(sourceFile, node)
        errors.push(
          `[no-static-jsx-inspection] Forbidden static JSX inspection call "${expr.text}()" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
        )
      } else if (
        ts.isPropertyAccessExpression(expr) &&
        FORBIDDEN_STATIC_JSX_HELPERS.has(expr.name.text)
      ) {
        const line = getLineNumber(sourceFile, node)
        errors.push(
          `[no-static-jsx-inspection] Forbidden static JSX inspection call "${expr.name.text}()" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
        )
      } else {
        const touchedDecls = new Set()
        const methodName = resolveForbiddenChildrenMethod(
          expr,
          new Set(),
          touchedDecls,
        )
        if (methodName !== null) {
          for (const d of touchedDecls) {
            invokedDecls.add(d)
          }
          const line = getLineNumber(sourceFile, node)
          errors.push(
            `[no-static-jsx-inspection] Forbidden static JSX inspection call "Children.${methodName}()" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
          )
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  for (const candidate of destructuredCandidates) {
    if (invokedDecls.has(candidate.decl)) {
      continue
    }
    const line = getLineNumber(sourceFile, candidate.node)
    errors.push(
      `[no-static-jsx-inspection] Forbidden destructured "${candidate.label}" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
    )
  }

  return errors
}

function isGlobalWindowExpr(rawExpr, visited = new Set()) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return false
  }
  const key = getMemberKey(expr)
  if (key !== null) {
    return (
      GLOBAL_WINDOW_NAMES.has(key) &&
      isGlobalWindowExpr(expr.expression, visited)
    )
  }
  if (!ts.isIdentifier(expr)) {
    return false
  }
  const bindings = resolveLexicalBindings(expr.text, expr, {
    constOnly: false,
    includeDestructured: true,
  })
  if (bindings.length === 1) {
    const { initializer, propertyPath } = bindings[0]
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    return (
      propertyPath.every((part) => GLOBAL_WINDOW_NAMES.has(part)) &&
      isGlobalWindowExpr(initializer, nextVisited)
    )
  }
  return (
    GLOBAL_WINDOW_NAMES.has(expr.text) && !isIdentifierShadowed(expr.text, expr)
  )
}

function isGlobalMatchMediaPath(propPath) {
  return (
    propPath.length >= 1 &&
    propPath[propPath.length - 1] === "matchMedia" &&
    propPath.slice(0, -1).every((part) => GLOBAL_WINDOW_NAMES.has(part))
  )
}

function isGlobalMatchMediaExpr(rawExpr, visited = new Set(), touchedDecls) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return false
  }
  const key = getMemberKey(expr)
  if (key !== null) {
    return key === "matchMedia" && isGlobalWindowExpr(expr.expression, visited)
  }
  if (!ts.isIdentifier(expr)) {
    return false
  }
  const bindings = resolveLexicalBindings(expr.text, expr, {
    constOnly: false,
    includeDestructured: true,
  })
  if (bindings.length === 1) {
    const { decl, initializer, propertyPath } = bindings[0]
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const matched =
      (propertyPath.length === 0 &&
        isGlobalMatchMediaExpr(initializer, nextVisited, touchedDecls)) ||
      (isGlobalMatchMediaPath(propertyPath) &&
        isGlobalWindowExpr(initializer, nextVisited))
    if (matched) {
      touchedDecls?.add(decl)
    }
    return matched
  }
  return expr.text === "matchMedia" && !isIdentifierShadowed("matchMedia", expr)
}

export function validateNoDirectMatchMedia(source, relPath, parsedSourceFile) {
  const relPosix = toPosixPath(relPath)
  if (
    !isRegistryPath(relPosix) ||
    path.posix.basename(relPosix) === "media-query-store.ts"
  ) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []
  const invokedDecls = new Set()
  const destructuredCandidates = []

  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isObjectBindingPattern(node.name) &&
      node.initializer &&
      isGlobalWindowExpr(node.initializer)
    ) {
      for (const { path: propPath, node: elemNode } of collectDestructuredPaths(
        node.name,
      )) {
        if (isGlobalMatchMediaPath(propPath)) {
          destructuredCandidates.push({ decl: node, node: elemNode })
        }
      }
    } else if (ts.isCallExpression(node)) {
      const touchedDecls = new Set()
      if (isGlobalMatchMediaExpr(node.expression, new Set(), touchedDecls)) {
        for (const d of touchedDecls) {
          invokedDecls.add(d)
        }
        const line = getLineNumber(sourceFile, node)
        const calleeText = node.expression.getText(sourceFile)
        errors.push(
          `[no-direct-match-media] Direct "${calleeText}()" call is forbidden in ${relPosix}:${line} — subscribe through "@/lib/media-query-store" instead.`,
        )
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  for (const candidate of destructuredCandidates) {
    if (invokedDecls.has(candidate.decl)) {
      continue
    }
    const line = getLineNumber(sourceFile, candidate.node)
    errors.push(
      `[no-direct-match-media] Destructuring "matchMedia" from global window/globalThis/self is forbidden in ${relPosix}:${line} — subscribe through "@/lib/media-query-store" instead.`,
    )
  }

  return errors
}

export function validateNoAsNever(source, relPath, parsedSourceFile) {
  const relPosix = toPosixPath(relPath)
  if (!isRegistryPath(relPosix)) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  function visit(node) {
    if (
      (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) &&
      node.type.kind === ts.SyntaxKind.NeverKeyword
    ) {
      const form = ts.isAsExpression(node) ? "as never" : "<never>"
      const line = getLineNumber(sourceFile, node)
      errors.push(
        `[no-as-never] Forbidden "${form}" type cast in ${relPosix}:${line} — model the interface or narrow safely without bypassing type checking.`,
      )
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}

function isDatasetExpr(rawExpr, visited = new Set()) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return false
  }
  const key = getMemberKey(expr)
  if (key !== null) {
    return key === "dataset"
  }
  if (!ts.isIdentifier(expr)) {
    return false
  }
  const bindings = resolveLexicalBindings(expr.text, expr, {
    constOnly: false,
    includeDestructured: true,
  })
  if (bindings.length !== 1) {
    return false
  }
  const { initializer, propertyPath } = bindings[0]
  if (propertyPath.length > 0) {
    return propertyPath[propertyPath.length - 1] === "dataset"
  }
  const nextVisited = new Set(visited)
  nextVisited.add(expr)
  return isDatasetExpr(initializer, nextVisited)
}

export function validateNoTestId(source, relPath, parsedSourceFile) {
  const relPosix = toPosixPath(relPath)
  if (!isRegistryPath(relPosix)) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  function pushTestIdError(node) {
    const line = getLineNumber(sourceFile, node)
    errors.push(
      `[no-testid] Forbidden "data-testid" attribute in shipped registry source ${relPosix}:${line} — query semantic ARIA roles/labels/text in tests instead of shipping test seams.`,
    )
  }

  function visit(node) {
    if (
      (ts.isJsxAttribute(node) &&
        node.name.getText(sourceFile) === "data-testid") ||
      (ts.isPropertyAssignment(node) &&
        resolveLexicalPropertyName(node.name) === "data-testid")
    ) {
      pushTestIdError(node)
    } else if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const callee = unwrapTypeExpressions(node.expression)
      if (callee && getMemberKey(callee) === "setAttribute") {
        const attrName = resolveStaticKeyExpr(node.arguments[0])
        if (attrName !== null && attrName.toLowerCase() === "data-testid") {
          pushTestIdError(node)
        }
      }
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    ) {
      const lhs = unwrapTypeExpressions(node.left)
      if (
        lhs &&
        getMemberKey(lhs) === "testid" &&
        isDatasetExpr(lhs.expression)
      ) {
        pushTestIdError(node)
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}
