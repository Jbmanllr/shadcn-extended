import path from "node:path"
import ts from "typescript"

import {
  collectDestructuredPaths,
  collectFileImports,
  findForbiddenThemeSelectorsInManifestCss,
  findForbiddenThemeTokensInManifestCss,
  getLineNumber,
  getMemberKey,
  isStringChunkNode,
  resolveLexicalPropertyName,
  resolveLexicalReference,
  resolveStaticKeyExpr,
  stringChunkContext,
  unwrapEnclosingTypeWrappers,
} from "./ast-inspector.mjs"
import {
  extractCssRuleBlocks,
  normalizeCssDeclarationValue,
  normalizeCssFragment,
  parseCssDeclarationMap,
  splitTopLevelCssSelectors,
  stripCssComments,
} from "./css-syntax.mjs"
import {
  collectModuleSpecifierSites,
  getNpmPackageName,
  isPackageMatch,
  isRegistryExamplePath,
  isRegistryPath,
  isRegistryUiPath,
  moduleReference,
  parseWithParents,
  registryPathToConsumerAlias,
  SOURCE_EXTENSIONS_RE,
  stripSourceExtension,
  toPosixPath,
  unwrapTypeExpressions,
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

const REGISTRY_TS_FILE_RE = /\.(ts|tsx)$/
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

function isBaseUiSpecifier(specifier) {
  return (
    specifier === "@base-ui/react" || specifier.startsWith("@base-ui/react/")
  )
}

function getReactNamespaceKindForRoot(root) {
  if (
    root.kind === "import-namespace" ||
    root.kind === "import-default" ||
    root.kind === "import-equals"
  ) {
    if (root.module === "react") return "react"
    if (root.module === "react-dom") return "react-dom"
    return null
  }
  if (root.kind === "global") {
    if (root.name === "React") return "react"
    if (root.name === "ReactDOM") return "react-dom"
  }
  return null
}

function resolveNamespaceKind(rawExpr, imports) {
  const ref = resolveLexicalReference(rawExpr, imports)
  if (!ref || ref.path.length !== 0) {
    return null
  }
  return getReactNamespaceKindForRoot(ref.root)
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

function resolveClientApiCall(rawExpr, imports, usedImports, invokedKeys) {
  const ref = resolveLexicalReference(rawExpr, imports)
  if (!ref) {
    return null
  }
  const { root, path: propPath, steps } = ref
  if (propPath.length === 0) {
    if (
      root.kind === "import-named" &&
      (root.module === "react" || root.module === "react-dom") &&
      isClientApiForNamespace(root.module, root.importedName)
    ) {
      usedImports.add(root.localName)
      for (const step of steps) {
        if (step.propertyPath.length === 0) {
          invokedKeys.add(`${step.decl.pos}:*`)
        }
      }
      return root.importedName
    }
    return null
  }
  if (propPath.length === 1) {
    const nsKind = getReactNamespaceKindForRoot(root)
    if (nsKind !== null && isClientApiForNamespace(nsKind, propPath[0])) {
      for (const step of steps) {
        if (step.propertyPath.length === 0) {
          invokedKeys.add(`${step.decl.pos}:*`)
        } else if (step.propertyPath.length === 1) {
          invokedKeys.add(`${step.decl.pos}:${step.propertyPath[0]}`)
        }
      }
      return steps.some((step) => step.propertyPath.length === 1)
        ? propPath[0]
        : `${nsKind === "react" ? "React" : "ReactDOM"}.${propPath[0]}`
    }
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

    const imports = collectFileImports(sourceFile)
    const namedClientImports = new Map()
    for (const binding of imports.values()) {
      if (
        binding.kind === "import-named" &&
        (binding.module === "react" || binding.module === "react-dom") &&
        isClientApiForNamespace(binding.module, binding.importedName)
      ) {
        namedClientImports.set(binding.localName, {
          apiName: binding.importedName,
          specNode: binding.node,
          moduleSpec: binding.module,
        })
      }
    }
    const usedImports = new Set()

    for (const stmt of sourceFile.statements) {
      const site = moduleReference(stmt)
      if (!site || site.isTypeOnly) continue
      const spec = site.specifier
      if (ts.isImportDeclaration(stmt) || ts.isImportEqualsDeclaration(stmt)) {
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
      } else if (ts.isExportDeclaration(stmt)) {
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
        const nsKind = resolveNamespaceKind(node.initializer, imports)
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
          const nsKind = resolveNamespaceKind(node.expression, imports)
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
        const site = moduleReference(node)
        if (site) {
          checkClientModuleSpecifier(
            site.specifier,
            node,
            sourceFile,
            relPosix,
            clientAliases,
            stockClientAliases,
            "dynamically imports",
            errors,
          )
        } else {
          const apiName = resolveClientApiCall(
            node.expression,
            imports,
            usedImports,
            invokedKeys,
          )
          if (apiName !== null) {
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

export function validateDateTimePurity(source, relPath, parsedSourceFile) {
  const relPosix = toPosixPath(relPath)
  if (
    relPosix !== "registry/shadcn/ui/pickers/datetime/date-time-picker-base.ts"
  )
    return []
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
        `[rsc-boundary-purity] Forbidden "use client" directive in the pure date-time resolver ${relPosix}:${line}.`,
      )
    }
  }

  for (const { specifier, node } of collectModuleSpecifierSites(sourceFile)) {
    if (specifier !== "@internationalized/date") {
      const line = getLineNumber(sourceFile, node)
      errors.push(
        `[rsc-boundary-purity] Only @internationalized/date is allowed in the date-time resolver, found "${specifier}" at ${relPosix}:${line}.`,
      )
    }
  }

  return errors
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
      stringChunkContext(node) !== "declaration"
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
  const indexRuleCounts = new Map()

  for (const { prelude, directDecls, atRules } of indexBlocks) {
    const parsedDecls = parseCssDeclarationMap(directDecls)
    const atKey = atRules.join(" | ")
    for (const sel of splitTopLevelCssSelectors(prelude)) {
      const ruleKey = `${atKey} :: ${normalizeCssFragment(sel)}`
      indexRuleCounts.set(ruleKey, (indexRuleCounts.get(ruleKey) ?? 0) + 1)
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
      const copyCount = indexRuleCounts.get(ruleKey) ?? 0
      if (copyCount > 1) {
        errors.push(
          `[non-modal-has-css-sync] ${indexCssPath} contains duplicate rule (${copyCount} copies) for manifest CSS selector "${rule.rawSelector}"${contextLabel} from ${relPosix}.`,
        )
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

export function validateTemporalImports(
  source,
  relPath,
  parsedSourceFile,
  sites,
) {
  const relPosix = toPosixPath(relPath)
  const test =
    relPosix.startsWith("tests/") || relPosix.startsWith("apps/docs/tests/")
  if (
    (!relPosix.startsWith("registry/") &&
      !relPosix.startsWith("apps/docs/src/") &&
      !test) ||
    !SOURCE_EXTENSIONS_RE.test(relPosix)
  ) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []
  for (const { specifier, node } of sites ??
    collectModuleSpecifierSites(sourceFile)) {
    const retired =
      isPackageMatch(specifier, "@shadcn-extended/time") ||
      (specifier.startsWith(".") &&
        path.posix
          .join(path.posix.dirname(relPosix), specifier.replaceAll("\\", "/"))
          .startsWith("packages/time/"))
    const outsidePicker =
      isPackageMatch(specifier, "react-aria-components") &&
      isRegistryPath(relPosix) &&
      !/^registry\/shadcn\/(ui|examples)\/pickers\/(shared|time|datetime)\//.test(
        relPosix,
      )
    if (retired || outsidePicker) {
      errors.push(
        `[temporal-imports] Disallowed "${specifier}" in ${relPosix}:${getLineNumber(sourceFile, node)}. ${retired ? "The time workspace has been removed." : "React Aria is reserved for date and time controls."}`,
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

function isReactNamespaceRef(ref) {
  return Boolean(
    ref &&
    ref.path.length === 0 &&
    getReactNamespaceKindForRoot(ref.root) === "react",
  )
}

function isReactChildrenRef(ref) {
  if (!ref) {
    return false
  }
  const { root, path: propPath } = ref
  if (propPath.length === 0) {
    return (
      (root.kind === "import-named" &&
        root.module === "react" &&
        root.importedName === "Children") ||
      (root.kind === "global" && root.name === "Children")
    )
  }
  return (
    propPath.length === 1 &&
    propPath[0] === "Children" &&
    getReactNamespaceKindForRoot(root) === "react"
  )
}

function resolveForbiddenChildrenMethod(ref) {
  if (!ref || ref.path.length === 0) {
    return null
  }
  const method = ref.path[ref.path.length - 1]
  if (!FORBIDDEN_CHILDREN_METHODS.has(method)) {
    return null
  }
  return isReactChildrenRef({
    root: ref.root,
    path: ref.path.slice(0, -1),
    steps: ref.steps,
  })
    ? method
    : null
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
  const imports = collectFileImports(sourceFile)
  const errors = []
  const invokedDecls = new Set()
  const destructuredCandidates = []

  for (const binding of imports.values()) {
    if (binding.kind !== "import-named") {
      continue
    }
    if (FORBIDDEN_STATIC_JSX_HELPERS.has(binding.importedName)) {
      const line = getLineNumber(sourceFile, binding.node)
      errors.push(
        `[no-static-jsx-inspection] Forbidden static JSX inspection import "${binding.importedName}" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
      )
    } else if (
      binding.module === "react" &&
      binding.importedName === "Children"
    ) {
      const line = getLineNumber(sourceFile, binding.node)
      errors.push(
        `[no-static-jsx-inspection] Forbidden React.Children import in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
      )
    }
  }

  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isObjectBindingPattern(node.name) &&
      node.initializer
    ) {
      const initRef = resolveLexicalReference(node.initializer, imports)
      const isReactNs = isReactNamespaceRef(initRef)
      const isReactChildren = isReactChildrenRef(initRef)
      for (const { path: propPath, node: elemNode } of collectDestructuredPaths(
        node.name,
      )) {
        const isChildrenExtract =
          isReactNs &&
          propPath[0] === "Children" &&
          (propPath.length === 1 ||
            (propPath.length === 2 &&
              FORBIDDEN_CHILDREN_METHODS.has(propPath[1])))
        const isMethodExtract =
          isReactChildren &&
          propPath.length === 1 &&
          FORBIDDEN_CHILDREN_METHODS.has(propPath[0])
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
        const ref = resolveLexicalReference(expr, imports)
        const methodName = resolveForbiddenChildrenMethod(ref)
        if (methodName !== null) {
          for (const step of ref.steps) {
            invokedDecls.add(step.decl)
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

function isGlobalWindowRef(ref) {
  return Boolean(
    ref &&
    ref.root.kind === "global" &&
    GLOBAL_WINDOW_NAMES.has(ref.root.name) &&
    ref.path.every((part) => GLOBAL_WINDOW_NAMES.has(part)),
  )
}

function isGlobalMatchMediaPath(propPath) {
  return (
    propPath.length >= 1 &&
    propPath[propPath.length - 1] === "matchMedia" &&
    propPath.slice(0, -1).every((part) => GLOBAL_WINDOW_NAMES.has(part))
  )
}

function isGlobalMatchMediaRef(ref) {
  if (!ref || ref.root.kind !== "global") {
    return false
  }
  if (ref.root.name === "matchMedia" && ref.path.length === 0) {
    return true
  }
  return (
    GLOBAL_WINDOW_NAMES.has(ref.root.name) && isGlobalMatchMediaPath(ref.path)
  )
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
  const imports = collectFileImports(sourceFile)
  const errors = []
  const invokedDecls = new Set()
  const destructuredCandidates = []

  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isObjectBindingPattern(node.name) &&
      node.initializer &&
      isGlobalWindowRef(resolveLexicalReference(node.initializer, imports))
    ) {
      for (const { path: propPath, node: elemNode } of collectDestructuredPaths(
        node.name,
      )) {
        if (isGlobalMatchMediaPath(propPath)) {
          destructuredCandidates.push({ decl: node, node: elemNode })
        }
      }
    } else if (ts.isCallExpression(node)) {
      const ref = resolveLexicalReference(node.expression, imports)
      if (isGlobalMatchMediaRef(ref)) {
        for (const step of ref.steps) {
          invokedDecls.add(step.decl)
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
        resolveLexicalReference(lhs.expression)?.path.at(-1) === "dataset"
      ) {
        pushTestIdError(node)
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}
