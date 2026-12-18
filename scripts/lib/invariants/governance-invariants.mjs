import path from "node:path"
import ts from "typescript"

import {
  getNpmPackageName,
  isPackageMatch,
  isRegistryExamplePath,
  isRegistryPath,
  isRegistryUiPath,
  moduleReference,
  registryPathToConsumerAlias,
  SOURCE_EXTENSIONS_RE,
  stripSourceExtension,
  toPosixPath,
  unwrapTypeExpressions,
} from "../registry-scan.mjs"
import {
  collectDestructuredPaths,
  getLineNumber,
  getMemberKey,
  resolveLexicalPropertyName,
  resolveLexicalReference,
  resolveStaticKeyExpr,
  stringChunkContext,
  unwrapEnclosingTypeWrappers,
} from "./ast-inspector.mjs"
import {
  createSourceInspectionContext,
  getAttachedSourceContext,
} from "./source-context.mjs"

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

function finalizeOrderedErrors(entries) {
  if (entries.length <= 1) {
    return entries.map((entry) => entry.message)
  }
  entries.sort((a, b) => a.pos - b.pos)
  return entries.map((entry) => entry.message)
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

function bindingStepKey(decl, propertyPath) {
  return propertyPath.length === 0
    ? `${decl.pos}:*`
    : `${decl.pos}:${propertyPath.join(".")}`
}

function inspectLexicalApiUsage(ctx, spec) {
  const { imports } = ctx
  const invokedKeys = new Set()
  const uninvokedCandidates = []
  const immediateErrors = []

  for (const decl of ctx.objectDestructuringDecls) {
    const initRef = resolveLexicalReference(decl.initializer, imports)
    if (!initRef) {
      continue
    }
    for (const { path: propPath, node: elemNode } of collectDestructuredPaths(
      decl.name,
    )) {
      const message = spec.matchDestructured(initRef, propPath, elemNode)
      if (message !== null) {
        uninvokedCandidates.push({
          key: bindingStepKey(decl, propPath),
          pos: elemNode.pos,
          message,
        })
      }
    }
  }

  if (spec.matchMemberAccess) {
    for (const node of ctx.memberAccesses) {
      if (getEnclosingCallCalleeParent(node)) {
        continue
      }
      const match = spec.matchMemberAccess(node, imports)
      if (!match) {
        continue
      }
      if (match.deferredDecl) {
        uninvokedCandidates.push({
          key: bindingStepKey(match.deferredDecl, []),
          pos: node.pos,
          message: match.message,
        })
      } else {
        immediateErrors.push({ pos: node.pos, message: match.message })
      }
    }
  }

  for (const node of ctx.calls) {
    const direct = spec.matchCallDirect?.(node)
    if (direct !== undefined) {
      if (direct !== null) {
        immediateErrors.push({ pos: node.pos, message: direct })
      }
      continue
    }
    const ref = resolveLexicalReference(node.expression, imports)
    const message = ref ? spec.matchCallRef(ref, node) : null
    if (message !== null) {
      for (const step of ref.steps) {
        invokedKeys.add(bindingStepKey(step.decl, step.propertyPath))
      }
      immediateErrors.push({ pos: node.pos, message })
    }
  }

  const errors = finalizeOrderedErrors(immediateErrors)
  const deferredErrors = []
  for (const candidate of uninvokedCandidates) {
    if (!invokedKeys.has(candidate.key)) {
      deferredErrors.push(candidate)
    }
  }
  errors.push(...finalizeOrderedErrors(deferredErrors))

  return errors
}

function resolveClientApiCall(ref, usedImports) {
  const { root, path: propPath, steps } = ref
  if (propPath.length === 0) {
    if (
      root.kind === "import-named" &&
      (root.module === "react" || root.module === "react-dom") &&
      isClientApiForNamespace(root.module, root.importedName)
    ) {
      usedImports.add(root.localName)
      return root.importedName
    }
    return null
  }
  if (propPath.length === 1) {
    const nsKind = getReactNamespaceKindForRoot(root)
    if (nsKind !== null && isClientApiForNamespace(nsKind, propPath[0])) {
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
) {
  if (isBaseUiSpecifier(specifier)) {
    const line = getLineNumber(sourceFile, node)
    return `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — ${verb} "@base-ui/react" module "${specifier}" (use "import type" if only types are needed).`
  }
  if (!specifier.startsWith("@/")) {
    return null
  }
  const normalized = stripSourceExtension(specifier)
  const targetRel = clientAliases.get(normalized)
  if (targetRel !== undefined) {
    const line = getLineNumber(sourceFile, node)
    return `[rsc-boundary-purity] Non-"use client" module ${relPosix}:${line} ${verb} "use client" module "${specifier}" (${targetRel}) — add "use client" at top of file or switch to "import type".`
  }
  if (stockClientAliases.has(normalized)) {
    const line = getLineNumber(sourceFile, node)
    return `[rsc-boundary-purity] Non-"use client" module ${relPosix}:${line} ${verb} stock "use client" module "${specifier}" — add "use client" at top of file or switch to "import type".`
  }
  return null
}

export function validateRscBoundaryPurity(
  entries,
  { stockClientAliases = new Set() } = {},
) {
  const errors = []
  const clientAliases = new Map()
  const normalizedEntries = []

  for (const entry of entries) {
    const attachedCtx = getAttachedSourceContext(entry)
    const relPosix = attachedCtx
      ? attachedCtx.relPosix
      : toPosixPath(entry.relPath)
    if (!isRegistryPath(relPosix) || !REGISTRY_TS_FILE_RE.test(relPosix)) {
      continue
    }
    const ctx =
      attachedCtx ??
      createSourceInspectionContext(
        entry.source,
        relPosix,
        entry.parsedSourceFile,
      )
    const isClient = ctx.hasUseClient
    if (isClient) {
      const alias = registryPathToConsumerAlias(relPosix)
      if (alias !== null) {
        clientAliases.set(alias, relPosix)
      }
    }
    normalizedEntries.push({ ctx, isClient })
  }

  for (const { ctx, isClient } of normalizedEntries) {
    if (isClient) {
      continue
    }

    const { relPosix, sourceFile, imports } = ctx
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
        const importError = checkClientModuleSpecifier(
          spec,
          stmt,
          sourceFile,
          relPosix,
          clientAliases,
          stockClientAliases,
          "value-imports",
        )
        if (importError !== null) {
          errors.push(importError)
        }
      } else if (ts.isExportDeclaration(stmt)) {
        const exportError = checkClientModuleSpecifier(
          spec,
          stmt,
          sourceFile,
          relPosix,
          clientAliases,
          stockClientAliases,
          "value-re-exports",
        )
        if (exportError !== null) {
          errors.push(exportError)
        }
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

    errors.push(
      ...inspectLexicalApiUsage(ctx, {
        matchDestructured(initRef, propPath, elemNode) {
          if (initRef.path.length !== 0 || propPath.length !== 1) {
            return null
          }
          const nsKind = getReactNamespaceKindForRoot(initRef.root)
          if (
            nsKind === null ||
            !isClientApiForNamespace(nsKind, propPath[0])
          ) {
            return null
          }
          const nsLabel = nsKind === "react" ? "React" : "ReactDOM"
          const line = getLineNumber(sourceFile, elemNode)
          return `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — destructures client React API "${nsLabel}.${propPath[0]}".`
        },
        matchMemberAccess(node, fileImports) {
          const memberKey = getMemberKey(node)
          if (memberKey === null) {
            return null
          }
          const nsKind = resolveNamespaceKind(node.expression, fileImports)
          if (nsKind === null || !isClientApiForNamespace(nsKind, memberKey)) {
            return null
          }
          const nsLabel = nsKind === "react" ? "React" : "ReactDOM"
          const apiName = `${nsLabel}.${memberKey}`
          const line = getLineNumber(sourceFile, node)
          return {
            deferredDecl: getEnclosingVarDeclInitializer(node),
            message: `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — references client React API "${apiName}".`,
          }
        },
        matchCallDirect(node) {
          const site = moduleReference(node)
          if (!site) {
            return undefined
          }
          return checkClientModuleSpecifier(
            site.specifier,
            node,
            sourceFile,
            relPosix,
            clientAliases,
            stockClientAliases,
            "dynamically imports",
          )
        },
        matchCallRef(ref, node) {
          const apiName = resolveClientApiCall(ref, usedImports)
          if (apiName === null) {
            return null
          }
          const line = getLineNumber(sourceFile, node)
          return `[rsc-boundary-purity] Missing top-level "use client" directive in ${relPosix}:${line} — calls client React API "${apiName}()".`
        },
      }),
    )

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

export function checkDateTimePurity(ctx) {
  const { relPosix, sourceFile } = ctx
  if (
    relPosix !== "registry/shadcn/ui/pickers/datetime/date-time-picker-base.ts"
  ) {
    return []
  }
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

  for (const { specifier, node } of ctx.sites) {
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

export function checkStockFirstZeroRestyle(ctx) {
  const { relPosix, sourceFile } = ctx
  if (
    (!isRegistryUiPath(relPosix) && !isRegistryExamplePath(relPosix)) ||
    !REGISTRY_TS_FILE_RE.test(relPosix)
  ) {
    return []
  }

  const orderedErrors = []

  for (const node of ctx.jsxElements) {
    if (!ts.isIdentifier(node.tagName)) {
      continue
    }
    const replacement = FORBIDDEN_RAW_JSX_TAGS.get(node.tagName.text)
    if (replacement !== undefined) {
      const line = getLineNumber(sourceFile, node)
      orderedErrors.push({
        pos: node.pos,
        message: `[stock-first-zero-restyle] Forbidden raw <${node.tagName.text}> element in ${relPosix}:${line} — compose ${replacement} instead (ADR-0015).`,
      })
    }
  }

  for (const node of ctx.stringChunks) {
    if (stringChunkContext(node) === "declaration") {
      continue
    }
    const line = getLineNumber(sourceFile, node)
    for (const rawToken of node.text.split(/\s+/)) {
      if (rawToken.length === 0) {
        continue
      }
      if (ANIMATE_SPIN_TOKEN_RE.test(rawToken)) {
        orderedErrors.push({
          pos: node.pos,
          message: `[stock-first-zero-restyle] Forbidden "${rawToken}" spinner class in ${relPosix}:${line} — use stock <Spinner> (@/components/ui/spinner) instead (ADR-0015).`,
        })
      }
      if (DARK_VARIANT_RE.test(rawToken)) {
        const utility = getFinalTailwindUtility(rawToken)
        if (DARK_COLOR_UTILITY_RE.test(utility)) {
          orderedErrors.push({
            pos: node.pos,
            message: `[stock-first-zero-restyle] Forbidden manual dark: color override "${rawToken}" in ${relPosix}:${line} — rely on semantic theme tokens inherited from the host preset (ADR-0015).`,
          })
        }
      }
      const baseNovaMatch = HARDCODED_BASE_NOVA_TOKEN_RE.exec(rawToken)
      if (baseNovaMatch) {
        orderedErrors.push({
          pos: node.pos,
          message: `[stock-first-zero-restyle] Forbidden hardcoded base-nova token "${baseNovaMatch[1]}" in ${relPosix}:${line} — inherit host preset styling instead (ADR-0015).`,
        })
      }
      if (DESTRUCTIVE_SLOT_REACH_RE.test(rawToken)) {
        orderedErrors.push({
          pos: node.pos,
          message: `[stock-first-zero-restyle] Forbidden destructive slot-reach selector "${rawToken}" in ${relPosix}:${line} — pass variant/size props directly to stock <Button> instead (ADR-0015).`,
        })
      }
    }
  }

  return finalizeOrderedErrors(orderedErrors)
}

export function checkTemporalImports(ctx) {
  const { relPosix, sourceFile } = ctx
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

  const errors = []
  for (const { specifier, node } of ctx.sites) {
    const retired =
      isPackageMatch(specifier, "@shadcn-extended/time") ||
      (specifier.startsWith(".") &&
        path.posix
          .join(path.posix.dirname(relPosix), specifier.replaceAll("\\", "/"))
          .startsWith("packages/time/"))
    const outsidePicker =
      (isPackageMatch(specifier, "react-aria-components") ||
        isPackageMatch(specifier, "@internationalized/date")) &&
      isRegistryPath(relPosix) &&
      !/^registry\/shadcn\/(ui|examples)\/pickers\/(shared|time|datetime)\//.test(
        relPosix,
      )
    if (retired || outsidePicker) {
      errors.push(
        `[temporal-imports] Disallowed "${specifier}" in ${relPosix}:${getLineNumber(sourceFile, node)}. ${retired ? "The time workspace has been removed." : "React Aria and @internationalized/date are reserved for date and time controls."}`,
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

export function checkNoStaticJsxInspection(ctx) {
  const { relPosix, sourceFile, imports } = ctx
  if (!isRegistryUiPath(relPosix)) {
    return []
  }

  const errors = []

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

  errors.push(
    ...inspectLexicalApiUsage(ctx, {
      matchDestructured(initRef, propPath, elemNode) {
        const isChildrenExtract =
          isReactNamespaceRef(initRef) &&
          propPath[0] === "Children" &&
          (propPath.length === 1 ||
            (propPath.length === 2 &&
              FORBIDDEN_CHILDREN_METHODS.has(propPath[1])))
        const isMethodExtract =
          isReactChildrenRef(initRef) &&
          propPath.length === 1 &&
          FORBIDDEN_CHILDREN_METHODS.has(propPath[0])
        if (!isChildrenExtract && !isMethodExtract) {
          return null
        }
        const label =
          propPath[0] === "Children"
            ? `React.${propPath.join(".")}`
            : `Children.${propPath[0]}`
        const line = getLineNumber(sourceFile, elemNode)
        return `[no-static-jsx-inspection] Forbidden destructured "${label}" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`
      },
      matchCallDirect(node) {
        const expr = unwrapTypeExpressions(node.expression)
        if (
          expr &&
          ts.isIdentifier(expr) &&
          FORBIDDEN_STATIC_JSX_HELPERS.has(expr.text)
        ) {
          const line = getLineNumber(sourceFile, node)
          return `[no-static-jsx-inspection] Forbidden static JSX inspection call "${expr.text}()" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`
        }
        const memberKey = expr ? getMemberKey(expr) : null
        if (memberKey !== null && FORBIDDEN_STATIC_JSX_HELPERS.has(memberKey)) {
          const line = getLineNumber(sourceFile, node)
          return `[no-static-jsx-inspection] Forbidden static JSX inspection call "${memberKey}()" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`
        }
        return undefined
      },
      matchCallRef(ref, node) {
        const methodName = resolveForbiddenChildrenMethod(ref)
        if (methodName === null) {
          return null
        }
        const line = getLineNumber(sourceFile, node)
        return `[no-static-jsx-inspection] Forbidden static JSX inspection call "Children.${methodName}()" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`
      },
    }),
  )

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

export function checkNoDirectMatchMedia(ctx) {
  const { relPosix, sourceFile } = ctx
  if (
    !isRegistryPath(relPosix) ||
    path.posix.basename(relPosix) === "media-query-store.ts"
  ) {
    return []
  }

  return inspectLexicalApiUsage(ctx, {
    matchDestructured(initRef, propPath, elemNode) {
      if (!isGlobalWindowRef(initRef) || !isGlobalMatchMediaPath(propPath)) {
        return null
      }
      const line = getLineNumber(sourceFile, elemNode)
      return `[no-direct-match-media] Destructuring "matchMedia" from global window/globalThis/self is forbidden in ${relPosix}:${line} — subscribe through "@/lib/media-query-store" instead.`
    },
    matchCallRef(ref, node) {
      if (!isGlobalMatchMediaRef(ref)) {
        return null
      }
      const line = getLineNumber(sourceFile, node)
      const calleeText = node.expression.getText(sourceFile)
      return `[no-direct-match-media] Direct "${calleeText}()" call is forbidden in ${relPosix}:${line} — subscribe through "@/lib/media-query-store" instead.`
    },
  })
}

export function checkNoAsNever(ctx) {
  const { relPosix, sourceFile } = ctx
  if (!isRegistryPath(relPosix)) {
    return []
  }

  const errors = []
  for (const node of ctx.typeAssertions) {
    if (node.type.kind === ts.SyntaxKind.NeverKeyword) {
      const form = ts.isAsExpression(node) ? "as never" : "<never>"
      const line = getLineNumber(sourceFile, node)
      errors.push(
        `[no-as-never] Forbidden "${form}" type cast in ${relPosix}:${line} — model the interface or narrow safely without bypassing type checking.`,
      )
    }
  }

  return errors
}

export function checkNoTestId(ctx) {
  const { relPosix, sourceFile } = ctx
  if (!isRegistryPath(relPosix)) {
    return []
  }

  const orderedErrors = []

  function pushTestIdError(node) {
    const line = getLineNumber(sourceFile, node)
    orderedErrors.push({
      pos: node.pos,
      message: `[no-testid] Forbidden "data-testid" attribute in shipped registry source ${relPosix}:${line} — query semantic ARIA roles/labels/text in tests instead of shipping test seams.`,
    })
  }

  for (const node of ctx.propertyNodes) {
    if (
      (ts.isJsxAttribute(node) &&
        node.name.getText(sourceFile) === "data-testid") ||
      (ts.isPropertyAssignment(node) &&
        resolveLexicalPropertyName(node.name) === "data-testid")
    ) {
      pushTestIdError(node)
    }
  }

  for (const node of ctx.calls) {
    if (node.arguments.length < 1) {
      continue
    }
    const callee = unwrapTypeExpressions(node.expression)
    if (callee && getMemberKey(callee) === "setAttribute") {
      const attrName = resolveStaticKeyExpr(node.arguments[0])
      if (attrName !== null && attrName.toLowerCase() === "data-testid") {
        pushTestIdError(node)
      }
    }
  }

  for (const node of ctx.assignments) {
    const lhs = unwrapTypeExpressions(node.left)
    if (
      lhs &&
      getMemberKey(lhs) === "testid" &&
      resolveLexicalReference(lhs.expression)?.path.at(-1) === "dataset"
    ) {
      pushTestIdError(node)
    }
  }

  return finalizeOrderedErrors(orderedErrors)
}

function isUseLayoutEffectRef(ref) {
  if (!ref) {
    return false
  }
  const { root, path: propPath } = ref
  if (propPath.length === 0) {
    return (
      root.kind === "import-named" &&
      root.module === "react" &&
      root.importedName === "useLayoutEffect"
    )
  }
  return (
    propPath.length === 1 &&
    propPath[0] === "useLayoutEffect" &&
    getReactNamespaceKindForRoot(root) === "react"
  )
}

export function checkNoRawUseLayoutEffect(ctx) {
  const { relPosix, sourceFile, imports } = ctx
  if (!isRegistryPath(relPosix) || !REGISTRY_TS_FILE_RE.test(relPosix)) {
    return []
  }

  const orderedErrors = []
  for (const node of ctx.calls) {
    const ref = resolveLexicalReference(node.expression, imports)
    if (!isUseLayoutEffectRef(ref)) {
      continue
    }
    const line = getLineNumber(sourceFile, node)
    const calleeText = node.expression.getText(sourceFile)
    orderedErrors.push({
      pos: node.pos,
      message: `[no-raw-use-layout-effect] Direct "${calleeText}()" call is forbidden in ${relPosix}:${line} — use useIsomorphicLayoutEffect from "@/lib/react-utils" (or the SSR-safe typeof window !== "undefined" ? useLayoutEffect : useEffect shim in zero-dep leaves).`,
    })
  }

  return finalizeOrderedErrors(orderedErrors)
}
