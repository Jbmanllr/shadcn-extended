import ts from "typescript"

import {
  getStaticPropertyName,
  unwrapTypeExpressions,
} from "./registry-scan.mjs"

export function getLineNumber(sourceFile, node) {
  return (
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  )
}

export function unwrapEnclosingTypeWrappers(node) {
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

export function hasAnyAncestorInSet(node, nodeSet) {
  let current = node
  while (current) {
    if (nodeSet.has(current)) {
      return true
    }
    current = current.parent
  }
  return false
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

export function stringChunkContext(node) {
  let prev = node
  for (
    let current = node.parent;
    current;
    prev = current, current = current.parent
  ) {
    if (
      ts.isImportDeclaration(current) ||
      ts.isExportDeclaration(current) ||
      ts.isExternalModuleReference(current) ||
      ts.isImportEqualsDeclaration(current) ||
      ts.isLiteralTypeNode(current) ||
      ts.isTemplateLiteralTypeNode(current) ||
      ts.isImportTypeNode(current)
    ) {
      return "declaration"
    }
    if (
      ts.isCallExpression(current) &&
      current.expression.kind === ts.SyntaxKind.ImportKeyword &&
      current.arguments[0] === prev
    ) {
      return "dynamic-import"
    }
    if (
      ts.isExpression(current) &&
      !ts.isTemplateExpression(current) &&
      !ts.isTemplateSpan(current) &&
      !ts.isParenthesizedExpression(current) &&
      !ts.isAsExpression(current) &&
      !ts.isSatisfiesExpression(current) &&
      !ts.isTypeAssertionExpression(current) &&
      !ts.isNonNullExpression(current)
    ) {
      break
    }
  }
  return "value"
}

export function collectStringChunks(root) {
  const chunks = []
  function visit(node) {
    if (isStringChunkNode(node)) {
      chunks.push(node)
    }
    ts.forEachChild(node, visit)
  }
  visit(root)
  return chunks
}

function isStatementScope(node) {
  return (
    ts.isBlock(node) ||
    ts.isSourceFile(node) ||
    ts.isModuleBlock(node) ||
    ts.isCaseBlock(node)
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

const HOISTED_VARS_CACHE = new WeakMap()
const STATEMENT_SCOPE_CACHE = new WeakMap()
const FILE_IMPORTS_CACHE = new WeakMap()

function collectBindingIdentifiers(bindingName, out) {
  if (ts.isIdentifier(bindingName)) {
    out.add(bindingName.text)
    return
  }
  if (
    ts.isObjectBindingPattern(bindingName) ||
    ts.isArrayBindingPattern(bindingName)
  ) {
    for (const element of bindingName.elements) {
      if (ts.isBindingElement(element)) {
        collectBindingIdentifiers(element.name, out)
      }
    }
  }
}

function collectImportDeclarationNames(stmt, out) {
  const clause = stmt.importClause
  if (!clause || clause.isTypeOnly) {
    return
  }
  if (clause.name) {
    out.add(clause.name.text)
  }
  const bindings = clause.namedBindings
  if (bindings && ts.isNamespaceImport(bindings)) {
    out.add(bindings.name.text)
  } else if (bindings && ts.isNamedImports(bindings)) {
    for (const elem of bindings.elements) {
      if (!elem.isTypeOnly) {
        out.add(elem.name.text)
      }
    }
  }
}

function getStatementScopeIndex(scope) {
  let index = STATEMENT_SCOPE_CACHE.get(scope)
  if (index !== undefined) {
    return index
  }
  const varDeclsByName = new Map()
  const otherDecls = new Set()
  const importBindings = new Set()
  const statements = ts.isCaseBlock(scope)
    ? scope.clauses.flatMap((clause) => clause.statements)
    : scope.statements

  for (const stmt of statements) {
    if (ts.isVariableStatement(stmt)) {
      const bindingKind = getBindingKind(stmt.declarationList)
      for (const decl of stmt.declarationList.declarations) {
        const names = new Set()
        collectBindingIdentifiers(decl.name, names)
        for (const name of names) {
          let list = varDeclsByName.get(name)
          if (list === undefined) {
            list = []
            varDeclsByName.set(name, list)
          }
          list.push({ decl, bindingKind })
        }
      }
    } else if (
      (ts.isFunctionDeclaration(stmt) ||
        ts.isClassDeclaration(stmt) ||
        ts.isEnumDeclaration(stmt)) &&
      stmt.name
    ) {
      otherDecls.add(stmt.name.text)
    } else if (ts.isSourceFile(scope)) {
      if (ts.isImportEqualsDeclaration(stmt) && !stmt.isTypeOnly) {
        if (
          ts.isExternalModuleReference(stmt.moduleReference) &&
          ts.isStringLiteralLike(stmt.moduleReference.expression)
        ) {
          importBindings.add(stmt.name.text)
        } else {
          otherDecls.add(stmt.name.text)
        }
      } else if (ts.isImportDeclaration(stmt)) {
        collectImportDeclarationNames(
          stmt,
          ts.isStringLiteralLike(stmt.moduleSpecifier)
            ? importBindings
            : otherDecls,
        )
      }
    } else if (ts.isModuleBlock(scope)) {
      if (ts.isImportEqualsDeclaration(stmt) && !stmt.isTypeOnly) {
        otherDecls.add(stmt.name.text)
      } else if (ts.isImportDeclaration(stmt)) {
        collectImportDeclarationNames(stmt, otherDecls)
      }
    }
  }

  index = { varDeclsByName, otherDecls, importBindings }
  STATEMENT_SCOPE_CACHE.set(scope, index)
  return index
}

function scopeDirectlyShadows(node, identifierName) {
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
    getBindingKind(node.initializer) !== "var" &&
    node.initializer.declarations.some((decl) =>
      bindingPatternContainsIdentifier(decl.name, identifierName),
    )
  ) {
    return true
  }
  if (isStatementScope(node)) {
    const index = getStatementScopeIndex(node)
    if (
      index.otherDecls.has(identifierName) ||
      index.importBindings.has(identifierName)
    ) {
      return true
    }
    const varDecls = index.varDeclsByName.get(identifierName)
    if (isHoistingBoundary(node)) {
      if (varDecls !== undefined || hasNestedHoistedVar(node, identifierName)) {
        return true
      }
    } else if (varDecls?.some((entry) => entry.bindingKind !== "var")) {
      return true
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
    if (
      (ts.isForInStatement(node) || ts.isForOfStatement(node)) &&
      node.initializer &&
      !ts.isVariableDeclarationList(node.initializer) &&
      isAssignmentTargetFor(node.initializer, identifierName)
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
      Boolean(
        scope.parent &&
        (ts.isFunctionLike(scope.parent) ||
          ts.isClassStaticBlockDeclaration(scope.parent)),
      ))
  )
}

function findEnclosingHoistingBoundary(startScope) {
  for (let current = startScope; current; current = current.parent) {
    if (isHoistingBoundary(current)) {
      return current
    }
  }
  return startScope
}

function recordVarDeclarations(declList, totalCounts, nestedNames, isNested) {
  if ((declList.flags & (ts.NodeFlags.Const | ts.NodeFlags.Let)) !== 0) {
    return
  }
  for (const decl of declList.declarations) {
    const declNames = new Set()
    collectBindingIdentifiers(decl.name, declNames)
    for (const name of declNames) {
      totalCounts.set(name, (totalCounts.get(name) ?? 0) + 1)
      if (isNested) {
        nestedNames.add(name)
      }
    }
  }
}

function getHoistedVarSummary(scope) {
  let summary = HOISTED_VARS_CACHE.get(scope)
  if (summary === undefined) {
    const totalCounts = new Map()
    const nestedNames = new Set()
    function visit(node) {
      if (
        ts.isFunctionLike(node) ||
        ts.isClassStaticBlockDeclaration(node) ||
        ts.isModuleDeclaration(node) ||
        ts.isModuleBlock(node)
      ) {
        return
      }
      if (ts.isVariableDeclarationList(node)) {
        recordVarDeclarations(node, totalCounts, nestedNames, true)
      }
      ts.forEachChild(node, visit)
    }
    for (const stmt of scope.statements) {
      if (ts.isVariableStatement(stmt)) {
        recordVarDeclarations(
          stmt.declarationList,
          totalCounts,
          nestedNames,
          false,
        )
        continue
      }
      visit(stmt)
    }
    summary = { totalCounts, nestedNames }
    HOISTED_VARS_CACHE.set(scope, summary)
  }
  return summary
}

function hasNestedHoistedVar(scope, identifierName) {
  return getHoistedVarSummary(scope).nestedNames.has(identifierName)
}

function hasHoistedVarConflict(boundary, identifierName) {
  if (!isHoistingBoundary(boundary)) {
    return false
  }
  if (
    (getHoistedVarSummary(boundary).totalCounts.get(identifierName) ?? 0) > 1
  ) {
    return true
  }
  const boundaryIndex = getStatementScopeIndex(boundary)
  if (
    boundaryIndex.otherDecls.has(identifierName) ||
    boundaryIndex.importBindings.has(identifierName)
  ) {
    return true
  }
  const boundaryVarDecls = boundaryIndex.varDeclsByName.get(identifierName)
  if (
    boundaryVarDecls &&
    boundaryVarDecls.some((entry) => entry.bindingKind !== "var")
  ) {
    return true
  }
  if (
    ts.isBlock(boundary) &&
    boundary.parent &&
    ts.isFunctionLike(boundary.parent) &&
    boundary.parent.parameters.some((param) =>
      bindingPatternContainsIdentifier(param.name, identifierName),
    )
  ) {
    return true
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

export function collectDestructuredPaths(bindingName, prefix = []) {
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

function resolveDeclarationBinding(
  decl,
  bindingKind,
  scope,
  identifierName,
  constOnly,
  includeDestructured,
) {
  if (!decl.initializer || (constOnly && bindingKind !== "const")) {
    return { kind: "local" }
  }
  const effectiveScope =
    bindingKind === "var" ? findEnclosingHoistingBoundary(scope) : scope
  if (
    bindingKind === "var" &&
    hasHoistedVarConflict(effectiveScope, identifierName)
  ) {
    return { kind: "local" }
  }
  if (
    bindingKind !== "const" &&
    hasDirectReassignment(effectiveScope, identifierName)
  ) {
    return { kind: "local" }
  }
  if (ts.isIdentifier(decl.name)) {
    return {
      kind: "binding",
      binding: {
        decl,
        initializer: decl.initializer,
        bindingKind,
        propertyPath: [],
      },
    }
  }
  if (includeDestructured) {
    const propertyPath = findObjectBindingPath(decl.name, identifierName)
    if (propertyPath !== null) {
      return {
        kind: "binding",
        binding: {
          decl,
          initializer: decl.initializer,
          bindingKind,
          propertyPath,
        },
      }
    }
  }
  return { kind: "local" }
}

function lookupIdentifierScope(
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
      return { kind: "local" }
    }
    if (ts.isClassExpression(scope) && scope.name?.text === identifierName) {
      return { kind: "local" }
    }
    if (
      ts.isCatchClause(scope) &&
      scope.variableDeclaration &&
      bindingPatternContainsIdentifier(
        scope.variableDeclaration.name,
        identifierName,
      )
    ) {
      return { kind: "local" }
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
          return { kind: "local" }
        }
        return resolveDeclarationBinding(
          matched[0],
          bindingKind,
          scope,
          identifierName,
          constOnly,
          includeDestructured,
        )
      }
    }
    if (isStatementScope(scope)) {
      const index = getStatementScopeIndex(scope)
      if (index.otherDecls.has(identifierName)) {
        return { kind: "local" }
      }
      const varDecls = index.varDeclsByName.get(identifierName)
      if (varDecls !== undefined) {
        if (
          varDecls.length !== 1 ||
          index.importBindings.has(identifierName) ||
          (isHoistingBoundary(scope) &&
            hasNestedHoistedVar(scope, identifierName))
        ) {
          return { kind: "local" }
        }
        return resolveDeclarationBinding(
          varDecls[0].decl,
          varDecls[0].bindingKind,
          scope,
          identifierName,
          constOnly,
          includeDestructured,
        )
      }
      if (
        isHoistingBoundary(scope) &&
        hasNestedHoistedVar(scope, identifierName)
      ) {
        return { kind: "local" }
      }
      if (index.importBindings.has(identifierName)) {
        return { kind: "import" }
      }
    }
  }
  return { kind: "global" }
}

export function resolveLexicalBindings(
  identifierName,
  fromNode,
  options = undefined,
) {
  const result = lookupIdentifierScope(identifierName, fromNode, options)
  return result.kind === "binding" ? [result.binding] : []
}

function stepObjectLiteralProperty(rawExpr, key, visited, constOnly = true) {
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
          constOnly,
        )
        if (fromSpread !== null) {
          matched = fromSpread
        }
      }
    }
    return matched
  }
  if (ts.isIdentifier(expr)) {
    const lookup = lookupIdentifierScope(expr.text, expr, {
      constOnly,
      includeDestructured: true,
    })
    if (lookup.kind !== "binding") {
      return null
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    let current = lookup.binding.initializer
    for (const part of lookup.binding.propertyPath) {
      current = stepObjectLiteralProperty(current, part, nextVisited, constOnly)
      if (!current) {
        return null
      }
    }
    return stepObjectLiteralProperty(current, key, nextVisited, constOnly)
  }
  const memberKey = getMemberKey(expr, visited)
  if (memberKey !== null) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const propExpr = stepObjectLiteralProperty(
      expr.expression,
      memberKey,
      nextVisited,
      constOnly,
    )
    return propExpr
      ? stepObjectLiteralProperty(propExpr, key, nextVisited, constOnly)
      : null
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
    const lookup = lookupIdentifierScope(expr.text, expr, {
      constOnly: true,
      includeDestructured: true,
    })
    if (lookup.kind !== "binding") {
      return null
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    let current = lookup.binding.initializer
    for (const key of lookup.binding.propertyPath) {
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

export function getMemberKey(expr, visited = new Set()) {
  if (ts.isPropertyAccessExpression(expr)) {
    return expr.name.text
  }
  if (ts.isElementAccessExpression(expr)) {
    return resolveStaticKeyExpr(expr.argumentExpression, visited)
  }
  return null
}

export function collectFileImports(sourceFile) {
  const cached = FILE_IMPORTS_CACHE.get(sourceFile)
  if (cached !== undefined) {
    return cached
  }
  const imports = new Map()
  for (const stmt of sourceFile.statements) {
    if (
      ts.isImportEqualsDeclaration(stmt) &&
      !stmt.isTypeOnly &&
      ts.isExternalModuleReference(stmt.moduleReference) &&
      ts.isStringLiteralLike(stmt.moduleReference.expression)
    ) {
      imports.set(stmt.name.text, {
        kind: "import-equals",
        module: stmt.moduleReference.expression.text,
        localName: stmt.name.text,
        node: stmt,
      })
      continue
    }
    if (
      !ts.isImportDeclaration(stmt) ||
      !stmt.importClause ||
      stmt.importClause.isTypeOnly ||
      !ts.isStringLiteralLike(stmt.moduleSpecifier)
    ) {
      continue
    }
    const module = stmt.moduleSpecifier.text
    const clause = stmt.importClause
    if (clause.name) {
      imports.set(clause.name.text, {
        kind: "import-default",
        module,
        localName: clause.name.text,
        node: clause.name,
      })
    }
    const nb = clause.namedBindings
    if (!nb) {
      continue
    }
    if (ts.isNamespaceImport(nb)) {
      imports.set(nb.name.text, {
        kind: "import-namespace",
        module,
        localName: nb.name.text,
        node: nb,
      })
    } else if (ts.isNamedImports(nb)) {
      for (const elem of nb.elements) {
        if (elem.isTypeOnly) {
          continue
        }
        const importedName = elem.propertyName?.text ?? elem.name.text
        imports.set(elem.name.text, {
          kind: "import-named",
          module,
          importedName,
          localName: elem.name.text,
          node: elem,
        })
      }
    }
  }
  FILE_IMPORTS_CACHE.set(sourceFile, imports)
  return imports
}

export function resolveLexicalReference(
  rawExpr,
  imports = undefined,
  visited = new Set(),
) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr) {
    return null
  }
  if (visited.has(expr)) {
    return {
      root: { kind: "expression", node: expr },
      path: [],
      steps: [],
    }
  }

  const key = getMemberKey(expr, visited)
  if (key !== null) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const base = resolveLexicalReference(expr.expression, imports, nextVisited)
    if (!base) {
      return null
    }
    return {
      root: base.root,
      path: [...base.path, key],
      steps: base.steps,
    }
  }

  if (!ts.isIdentifier(expr)) {
    return {
      root: { kind: "expression", node: expr },
      path: [],
      steps: [],
    }
  }

  const lookup = lookupIdentifierScope(expr.text, expr, {
    constOnly: false,
    includeDestructured: true,
  })
  if (lookup.kind === "binding") {
    const { decl, initializer, propertyPath } = lookup.binding
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const base = resolveLexicalReference(initializer, imports, nextVisited)
    if (!base) {
      return null
    }
    return {
      root: base.root,
      path: [...base.path, ...propertyPath],
      steps: [{ decl, propertyPath }, ...base.steps],
    }
  }

  if (lookup.kind === "import") {
    const imported = imports?.get(expr.text)
    if (imported) {
      return {
        root: imported,
        path: [],
        steps: [],
      }
    }
    return {
      root: { kind: "local", name: expr.text, node: expr },
      path: [],
      steps: [],
    }
  }

  if (lookup.kind === "local") {
    return {
      root: { kind: "local", name: expr.text, node: expr },
      path: [],
      steps: [],
    }
  }

  return {
    root: { kind: "global", name: expr.text, node: expr },
    path: [],
    steps: [],
  }
}

function collectObjectExpressionProps(
  rawExpr,
  attrNode,
  out,
  visited = new Set(),
  isConditional = false,
) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return
  }
  if (ts.isObjectLiteralExpression(expr)) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    for (const prop of expr.properties) {
      if (ts.isSpreadAssignment(prop)) {
        collectObjectExpressionProps(
          prop.expression,
          attrNode,
          out,
          nextVisited,
          isConditional,
        )
      } else if (ts.isShorthandPropertyAssignment(prop)) {
        out.push({
          name: prop.name.text,
          value: prop.name,
          attrNode,
          propNode: prop,
          isSpread: true,
          isConditional,
        })
      } else if (ts.isPropertyAssignment(prop)) {
        const propName = resolveLexicalPropertyName(prop.name)
        if (propName !== null) {
          out.push({
            name: propName,
            value: prop.initializer,
            attrNode,
            propNode: prop,
            isSpread: true,
            isConditional,
          })
        }
      }
    }
    return
  }
  if (ts.isIdentifier(expr)) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    for (const { initializer, propertyPath } of resolveLexicalBindings(
      expr.text,
      expr,
      { includeDestructured: true },
    )) {
      let current = initializer
      for (const part of propertyPath) {
        current = stepObjectLiteralProperty(current, part, nextVisited, false)
        if (!current) {
          break
        }
      }
      if (current) {
        collectObjectExpressionProps(
          current,
          attrNode,
          out,
          nextVisited,
          isConditional,
        )
      }
    }
    return
  }
  const memberKey = getMemberKey(expr, visited)
  if (memberKey !== null) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const propExpr = stepObjectLiteralProperty(
      expr.expression,
      memberKey,
      nextVisited,
      false,
    )
    if (propExpr) {
      collectObjectExpressionProps(
        propExpr,
        attrNode,
        out,
        nextVisited,
        isConditional,
      )
    }
    return
  }
  if (ts.isConditionalExpression(expr)) {
    collectObjectExpressionProps(expr.whenTrue, attrNode, out, visited, true)
    collectObjectExpressionProps(expr.whenFalse, attrNode, out, visited, true)
    return
  }
  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      collectObjectExpressionProps(expr.right, attrNode, out, visited, true)
      return
    }
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken
    ) {
      collectObjectExpressionProps(expr.left, attrNode, out, visited, true)
      collectObjectExpressionProps(expr.right, attrNode, out, visited, true)
    }
  }
}

export function collectJsxProps(jsxElement, sourceFile) {
  const props = []
  for (const attr of jsxElement.attributes.properties) {
    if (ts.isJsxAttribute(attr)) {
      const name = attr.name.getText(sourceFile)
      let value = null
      if (attr.initializer) {
        if (ts.isStringLiteral(attr.initializer)) {
          value = attr.initializer
        } else if (ts.isJsxExpression(attr.initializer)) {
          value = attr.initializer.expression ?? null
        } else {
          value = attr.initializer
        }
      }
      props.push({
        name,
        value,
        attrNode: attr,
        propNode: attr,
        isSpread: false,
        isConditional: false,
      })
    } else if (ts.isJsxSpreadAttribute(attr)) {
      collectObjectExpressionProps(attr.expression, attr, props)
    }
  }
  return props
}

export function collectLexicalClassTextNodes(rawExpr, visited = new Set()) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return []
  }

  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return [{ text: expr.text, chunkNode: expr }]
  }

  if (ts.isTemplateExpression(expr)) {
    const entries = [{ text: expr.head.text, chunkNode: expr.head }]
    for (const span of expr.templateSpans) {
      entries.push(...collectLexicalClassTextNodes(span.expression, visited))
      entries.push({ text: span.literal.text, chunkNode: span.literal })
    }
    return entries
  }

  if (ts.isIdentifier(expr)) {
    const bindings = resolveLexicalBindings(expr.text, expr)
    if (bindings.length === 0) {
      return []
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const entries = []
    for (const { initializer } of bindings) {
      entries.push(...collectLexicalClassTextNodes(initializer, nextVisited))
    }
    return entries
  }

  if (ts.isConditionalExpression(expr)) {
    return [
      ...collectLexicalClassTextNodes(expr.whenTrue, visited),
      ...collectLexicalClassTextNodes(expr.whenFalse, visited),
    ]
  }

  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      return collectLexicalClassTextNodes(expr.right, visited)
    }
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken ||
      op === ts.SyntaxKind.PlusToken
    ) {
      return [
        ...collectLexicalClassTextNodes(expr.left, visited),
        ...collectLexicalClassTextNodes(expr.right, visited),
      ]
    }
    return []
  }

  if (ts.isArrayLiteralExpression(expr)) {
    const entries = []
    for (const elem of expr.elements) {
      entries.push(...collectLexicalClassTextNodes(elem, visited))
    }
    return entries
  }

  if (ts.isCallExpression(expr)) {
    const entries = []
    for (const arg of expr.arguments) {
      entries.push(...collectLexicalClassTextNodes(arg, visited))
    }
    return entries
  }

  if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    if (!ts.isBlock(expr.body)) {
      return collectLexicalClassTextNodes(expr.body, nextVisited)
    }
    const entries = []
    for (const retExpr of collectReturnExpressions(expr.body)) {
      entries.push(...collectLexicalClassTextNodes(retExpr, nextVisited))
    }
    return entries
  }

  if (ts.isObjectLiteralExpression(expr)) {
    const entries = []
    for (const prop of expr.properties) {
      if (ts.isPropertyAssignment(prop)) {
        const keyText = resolveLexicalPropertyName(prop.name)
        if (keyText !== null) {
          entries.push({ text: keyText, chunkNode: prop.name })
        }
      }
    }
    return entries
  }

  return []
}

const MAX_UNPROJECTED_CLASS_BRANCHES = 2048

function defaultBranchSignature(branch) {
  const tokens = branch.text.trim().split(/\s+/).filter(Boolean)
  if (tokens.length <= 1) {
    return tokens[0] ?? ""
  }
  return [...new Set(tokens)].sort().join(" ")
}

function dedupeClassBranches(branches, getSignature) {
  const seen = new Map()
  for (const branch of branches) {
    const key = getSignature
      ? getSignature(branch)
      : defaultBranchSignature(branch)
    if (!seen.has(key)) {
      seen.set(key, branch)
    }
  }
  return [...seen.values()]
}

function mergeClassBranchPair(left, right) {
  const text =
    left.text.length > 0 && right.text.length > 0
      ? `${left.text} ${right.text}`
      : left.text.length > 0
        ? left.text
        : right.text
  return {
    text,
    sources: [...left.sources, ...right.sources],
  }
}

function combineClassBranchGroups(argBranchLists, getSignature) {
  const unconditionalTexts = []
  const unconditionalSources = []
  const conditionalGroups = []

  for (const rawBranches of argBranchLists) {
    const branches = dedupeClassBranches(rawBranches, getSignature)
    if (branches.length === 1) {
      if (branches[0].text.length > 0) {
        unconditionalTexts.push(branches[0].text)
      }
      unconditionalSources.push(...branches[0].sources)
    } else if (branches.length > 1) {
      conditionalGroups.push(branches)
    }
  }

  const baseBranch = {
    text: unconditionalTexts.join(" "),
    sources: unconditionalSources,
  }
  if (conditionalGroups.length === 0) {
    return baseBranch.text.length > 0 ? [baseBranch] : []
  }

  let combined = [baseBranch]
  for (const group of conditionalGroups) {
    const next = []
    for (const acc of combined) {
      for (const branch of group) {
        next.push(mergeClassBranchPair(acc, branch))
      }
    }
    const deduped = dedupeClassBranches(next, getSignature)
    combined =
      getSignature || deduped.length <= MAX_UNPROJECTED_CLASS_BRANCHES
        ? deduped
        : deduped.slice(0, MAX_UNPROJECTED_CLASS_BRANCHES)
  }

  return combined
}

export function collectLexicalClassBranches(
  rawExpr,
  consumedConstDecls,
  visited = new Set(),
  options = undefined,
) {
  const getSignature = options?.getSignature
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return []
  }

  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return [{ text: expr.text, sources: [expr] }]
  }

  if (ts.isTemplateExpression(expr)) {
    const groups = [[{ text: expr.head.text, sources: [expr.head] }]]
    for (const span of expr.templateSpans) {
      const spanBranches = collectLexicalClassBranches(
        span.expression,
        consumedConstDecls,
        visited,
        options,
      )
      if (spanBranches.length > 0) {
        groups.push(spanBranches)
      }
      if (span.literal.text.length > 0) {
        groups.push([{ text: span.literal.text, sources: [span.literal] }])
      }
    }
    return combineClassBranchGroups(groups, getSignature)
  }

  if (ts.isIdentifier(expr)) {
    const bindings = resolveLexicalBindings(expr.text, expr, {
      constOnly: true,
    })
    if (bindings.length === 0) {
      return []
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const branches = []
    for (const { decl, initializer } of bindings) {
      consumedConstDecls?.add(decl)
      for (const branch of collectLexicalClassBranches(
        initializer,
        consumedConstDecls,
        nextVisited,
        options,
      )) {
        branches.push({
          text: branch.text,
          sources: [...branch.sources, decl],
        })
      }
    }
    return dedupeClassBranches(branches, getSignature)
  }

  if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    if (!ts.isBlock(expr.body)) {
      return collectLexicalClassBranches(
        expr.body,
        consumedConstDecls,
        nextVisited,
        options,
      )
    }
    const branches = []
    for (const retExpr of collectReturnExpressions(expr.body)) {
      branches.push(
        ...collectLexicalClassBranches(
          retExpr,
          consumedConstDecls,
          nextVisited,
          options,
        ),
      )
    }
    return dedupeClassBranches(branches, getSignature)
  }

  if (ts.isConditionalExpression(expr)) {
    const whenTrue = collectLexicalClassBranches(
      expr.whenTrue,
      consumedConstDecls,
      visited,
      options,
    )
    const whenFalse = collectLexicalClassBranches(
      expr.whenFalse,
      consumedConstDecls,
      visited,
      options,
    )
    if (whenTrue.length === 0 && whenFalse.length === 0) {
      return []
    }
    return dedupeClassBranches(
      [
        ...(whenTrue.length > 0 ? whenTrue : [{ text: "", sources: [] }]),
        ...(whenFalse.length > 0 ? whenFalse : [{ text: "", sources: [] }]),
      ],
      getSignature,
    )
  }

  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      const rightBranches = collectLexicalClassBranches(
        expr.right,
        consumedConstDecls,
        visited,
        options,
      )
      return rightBranches.length > 0
        ? dedupeClassBranches(
            [{ text: "", sources: [] }, ...rightBranches],
            getSignature,
          )
        : []
    }
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken
    ) {
      const leftBranches = collectLexicalClassBranches(
        expr.left,
        consumedConstDecls,
        visited,
        options,
      )
      const rightBranches = collectLexicalClassBranches(
        expr.right,
        consumedConstDecls,
        visited,
        options,
      )
      if (leftBranches.length === 0 && rightBranches.length === 0) {
        return []
      }
      return dedupeClassBranches(
        [
          ...(leftBranches.length > 0
            ? leftBranches
            : [{ text: "", sources: [] }]),
          ...(rightBranches.length > 0
            ? rightBranches
            : [{ text: "", sources: [] }]),
        ],
        getSignature,
      )
    }
    if (op === ts.SyntaxKind.PlusToken) {
      return combineClassBranchGroups(
        [
          collectLexicalClassBranches(
            expr.left,
            consumedConstDecls,
            visited,
            options,
          ),
          collectLexicalClassBranches(
            expr.right,
            consumedConstDecls,
            visited,
            options,
          ),
        ],
        getSignature,
      )
    }
    return []
  }

  if (ts.isArrayLiteralExpression(expr)) {
    return combineClassBranchGroups(
      expr.elements.map((elem) =>
        collectLexicalClassBranches(elem, consumedConstDecls, visited, options),
      ),
      getSignature,
    )
  }

  if (ts.isCallExpression(expr)) {
    const callee = unwrapTypeExpressions(expr.expression)
    if (ts.isPropertyAccessExpression(callee) && callee.name.text === "join") {
      return collectLexicalClassBranches(
        callee.expression,
        consumedConstDecls,
        visited,
        options,
      )
    }
    return combineClassBranchGroups(
      expr.arguments.map((arg) =>
        collectLexicalClassBranches(arg, consumedConstDecls, visited, options),
      ),
      getSignature,
    )
  }

  return []
}

function collectReturnExpressions(block) {
  const expressions = []
  function visit(node) {
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isArrowFunction(node)
    ) {
      return
    }
    if (ts.isReturnStatement(node) && node.expression) {
      expressions.push(node.expression)
      return
    }
    ts.forEachChild(node, visit)
  }
  ts.forEachChild(block, visit)
  return expressions
}
