import ts from "typescript"

import { parseSourceFile } from "./registry-scan.mjs"

const ZERO_CSS_LENGTH_RE =
  /^[+-]?(?:0+(?:\.0+)?|\.0+)(?:px|rem|em|ex|ch|lh|rlh|vw|vh|vmin|vmax|vi|vb|svw|svh|lvw|lvh|dvw|dvh|cqw|cqh|cqi|cqb|cqmin|cqmax|cm|mm|q|in|pt|pc|%)?$/i

const PADDING_TOKEN_RE = /^(p|px|py|pl|pr|ps|pe|pt|pb)-(.+)$/

function isNonZeroSpaceTokenValue(value) {
  if (!value) {
    return false
  }
  if (value === "px") {
    return true
  }
  if (/^(?:[1-9]\d*(?:\.\d+)?|0\.[1-9]\d*)$/.test(value)) {
    return true
  }
  if (value.startsWith("[") && value.endsWith("]")) {
    const inner = value.slice(1, -1).trim()
    if (inner.length === 0 || ZERO_CSS_LENGTH_RE.test(inner)) {
      return false
    }
    if (/^[a-z-]+:/i.test(inner)) {
      const afterType = inner.slice(inner.indexOf(":") + 1).trim()
      if (ZERO_CSS_LENGTH_RE.test(afterType)) {
        return false
      }
    }
    return true
  }
  if (value.startsWith("(") && value.endsWith(")")) {
    return value.slice(1, -1).trim().length > 0
  }
  return false
}

export function getPaddingAxisSignature(classText) {
  let h = 0
  let v = 0
  let l = 0
  let r = 0
  let s = 0
  let e = 0
  let t = 0
  let b = 0
  for (const token of classText.split(/\s+/)) {
    const match = PADDING_TOKEN_RE.exec(token)
    if (!match || !isNonZeroSpaceTokenValue(match[2])) {
      continue
    }
    switch (match[1]) {
      case "p":
        h = 1
        v = 1
        break
      case "px":
        h = 1
        break
      case "py":
        v = 1
        break
      case "pl":
        l = 1
        break
      case "pr":
        r = 1
        break
      case "ps":
        s = 1
        break
      case "pe":
        e = 1
        break
      case "pt":
        t = 1
        break
      case "pb":
        b = 1
        break
    }
  }
  return `${h}${l}${r}${s}${e}:${v}${t}${b}`
}

export function parseWithParents(source, relPosix) {
  return parseSourceFile(source, relPosix, true)
}

export function getLineNumber(sourceFile, node) {
  return (
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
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

function extractStaticTemplateText(expr) {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text
  }
  if (ts.isTemplateExpression(expr)) {
    return [
      expr.head.text,
      ...expr.templateSpans.map((span) => span.literal.text),
    ].join(" ")
  }
  return null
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

function getStaticPropertyName(nameNode) {
  if (ts.isIdentifier(nameNode)) {
    return nameNode.text
  }
  if (
    ts.isStringLiteral(nameNode) ||
    ts.isNoSubstitutionTemplateLiteral(nameNode)
  ) {
    return nameNode.text
  }
  if (ts.isComputedPropertyName(nameNode)) {
    const inner = unwrapTypeExpressions(nameNode.expression)
    if (
      ts.isStringLiteral(inner) ||
      ts.isNoSubstitutionTemplateLiteral(inner)
    ) {
      return inner.text
    }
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

export function hasHorizontalPadding(classText) {
  const [horiz] = getPaddingAxisSignature(classText).split(":")
  return (
    horiz[0] === "1" ||
    (horiz[1] === "1" && horiz[2] === "1") ||
    (horiz[3] === "1" && horiz[4] === "1")
  )
}

export function hasVerticalPadding(classText) {
  const [, vert] = getPaddingAxisSignature(classText).split(":")
  return vert[0] === "1" || (vert[1] === "1" && vert[2] === "1")
}

function hasOverflowCommentNearLine(lines, oneBasedLine, commentRe) {
  const idx = oneBasedLine - 1
  if (idx < 0 || idx >= lines.length) {
    return false
  }
  if (commentRe.test(lines[idx])) {
    return true
  }
  for (let i = idx - 1; i >= 0; i -= 1) {
    const trimmed = lines[i].trim()
    if (commentRe.test(trimmed)) {
      return true
    }
    if (
      !trimmed.startsWith("//") &&
      !trimmed.startsWith("/*") &&
      !trimmed.startsWith("*")
    ) {
      break
    }
  }
  return false
}

export function hasDocumentedOverflowReason(
  node,
  sourceFile,
  lines,
  commentRe,
) {
  const candidateLines = new Set([getLineNumber(sourceFile, node)])
  let current = node.parent
  while (current) {
    if (
      ts.isJsxAttribute(current) ||
      ts.isJsxOpeningElement(current) ||
      ts.isJsxSelfClosingElement(current) ||
      ts.isVariableStatement(current) ||
      ts.isPropertyAssignment(current)
    ) {
      candidateLines.add(getLineNumber(sourceFile, current))
      if (ts.isVariableStatement(current)) {
        break
      }
    }
    current = current.parent
  }

  for (const line of candidateLines) {
    if (hasOverflowCommentNearLine(lines, line, commentRe)) {
      return true
    }
  }
  return false
}

export function getEffectiveClassTextForChunk(chunk) {
  let expr = chunk
  if (
    (ts.isTemplateHead(chunk) ||
      ts.isTemplateMiddle(chunk) ||
      ts.isTemplateTail(chunk)) &&
    chunk.parent
  ) {
    expr = ts.isTemplateSpan(chunk.parent) ? chunk.parent.parent : chunk.parent
  }

  const baseText = extractStaticTemplateText(expr) ?? chunk.text

  let argNode = expr
  while (
    argNode.parent &&
    (ts.isParenthesizedExpression(argNode.parent) ||
      ts.isAsExpression(argNode.parent) ||
      ts.isSatisfiesExpression(argNode.parent) ||
      ts.isTypeAssertionExpression(argNode.parent) ||
      ts.isNonNullExpression(argNode.parent))
  ) {
    argNode = argNode.parent
  }

  if (
    argNode.parent &&
    ts.isCallExpression(argNode.parent) &&
    ts.isIdentifier(argNode.parent.expression) &&
    argNode.parent.expression.text === "cn"
  ) {
    const parts = [baseText]
    for (const sibling of argNode.parent.arguments) {
      if (sibling === argNode) {
        continue
      }
      const staticSibling = extractStaticTemplateText(
        unwrapTypeExpressions(sibling),
      )
      if (staticSibling !== null) {
        parts.push(staticSibling)
      }
    }
    return parts.join(" ")
  }

  return baseText
}

function skipCssString(text, start) {
  const quote = text[start]
  let i = start + 1
  while (i < text.length && text[i] !== quote) {
    i += text[i] === "\\" ? 2 : 1
  }
  return i
}

export function stripCssComments(cssSource) {
  return cssSource.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\//g,
    (match) => (match.startsWith("/*") ? " " : match),
  )
}

export function normalizeCssFragment(fragment) {
  let sentinel = "__CSSSTR"
  while (fragment.includes(sentinel)) {
    sentinel += "X"
  }
  const strings = []
  const placeholder = fragment.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,
    (match) => {
      const idx = strings.length
      strings.push(match)
      return `${sentinel}_${idx}__`
    },
  )
  const normalized = placeholder
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s*([>+~])\s*/g, " $1 ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\[\s+/g, "[")
    .replace(/\s+\]/g, "]")
    .replace(/\s*:\s*(?=\S)/g, (m, offset, str) => {
      // Keep space after ':' only inside at-rule media/supports features like "(any-pointer: coarse)".
      const before = str.slice(0, offset)
      const openParens = (before.match(/\(/g) ?? []).length
      const closeParens = (before.match(/\)/g) ?? []).length
      if (str.startsWith("@") && openParens > closeParens) {
        return ": "
      }
      return m
    })
  return normalized.replace(
    new RegExp(`${sentinel}_(\\d+)__`, "g"),
    (_, idx) => strings[Number(idx)],
  )
}

export function splitTopLevelCssSelectors(selectorList) {
  const parts = []
  let start = 0
  let parenDepth = 0
  let bracketDepth = 0
  for (let i = 0; i < selectorList.length; i += 1) {
    const ch = selectorList[i]
    if (ch === '"' || ch === "'") {
      i = skipCssString(selectorList, i)
    } else if (ch === "(") {
      parenDepth += 1
    } else if (ch === ")" && parenDepth > 0) {
      parenDepth -= 1
    } else if (ch === "[") {
      bracketDepth += 1
    } else if (ch === "]" && bracketDepth > 0) {
      bracketDepth -= 1
    } else if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      const part = selectorList.slice(start, i).trim()
      if (part.length > 0) {
        parts.push(part)
      }
      start = i + 1
    }
  }
  const tail = selectorList.slice(start).trim()
  if (tail.length > 0) {
    parts.push(tail)
  }
  return parts
}

export function normalizeCssDeclarationValue(value) {
  return normalizeCssFragment(String(value)).replace(
    /\s*!\s*important$/i,
    " !important",
  )
}

export function parseCssDeclarationMap(directDecls) {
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
      i = skipCssString(directDecls, i)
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

export function extractCssRuleBlocks(strippedCss, atRules = []) {
  const rules = []
  let headerStart = 0
  for (let i = 0; i < strippedCss.length; i += 1) {
    const ch = strippedCss[i]
    if (ch === '"' || ch === "'") {
      i = skipCssString(strippedCss, i)
    } else if (ch === ";") {
      headerStart = i + 1
    } else if (ch === "{") {
      const prelude = strippedCss.slice(headerStart, i).trim()
      const bodyStart = i + 1
      let depth = 1
      let directDecls = ""
      while (depth > 0 && ++i < strippedCss.length) {
        const c = strippedCss[i]
        if (c === '"' || c === "'") {
          const end = skipCssString(strippedCss, i)
          if (depth === 1) {
            directDecls += strippedCss.slice(i, end + 1)
          }
          i = end
        } else if (c === "{") {
          depth += 1
        } else if (c === "}") {
          if (--depth === 1) {
            directDecls += ";"
          }
        } else if (depth === 1) {
          directDecls += c
        }
      }
      if (depth === 0) {
        const inner = strippedCss.slice(bodyStart, i)
        if (/^@(?:layer|media|supports|container)\b/i.test(prelude)) {
          rules.push(
            ...extractCssRuleBlocks(inner, [
              ...atRules,
              normalizeCssFragment(prelude),
            ]),
          )
        } else if (!prelude.startsWith("@")) {
          rules.push({ prelude, directDecls, atRules })
        }
      }
      headerStart = i + 1
    }
  }
  return rules
}

const FORBIDDEN_THEME_SELECTOR_RE =
  /((?:(?<=^|[\s,>+~(]):root)|(?:(?<!\\)\.dark))(?![\w-])/g

const FORBIDDEN_THEME_AT_RULE_RE = /^@(?:theme\b|custom-variant\s+dark\b)/i

const FORBIDDEN_THEME_TOKEN_NAMES = new Set([
  "--background",
  "--foreground",
  "--card",
  "--card-foreground",
  "--popover",
  "--popover-foreground",
  "--primary",
  "--primary-foreground",
  "--secondary",
  "--secondary-foreground",
  "--muted",
  "--muted-foreground",
  "--accent",
  "--accent-foreground",
  "--destructive",
  "--destructive-foreground",
  "--border",
  "--input",
  "--ring",
  "--radius",
  "--sidebar",
  "--spacing",
])

const FORBIDDEN_THEME_TOKEN_PREFIX_RE =
  /^--(?:color|radius|font|chart|sidebar|text|leading|tracking|font-weight|spacing|rounded)-/i

function isForbiddenThemeTokenProp(propName) {
  const normalized = propName.trim().toLowerCase()
  return (
    FORBIDDEN_THEME_TOKEN_NAMES.has(normalized) ||
    FORBIDDEN_THEME_TOKEN_PREFIX_RE.test(normalized)
  )
}

export function findForbiddenThemeSelectorsInManifestCss(cssObj, atRules = []) {
  if (!cssObj || typeof cssObj !== "object" || Array.isArray(cssObj)) {
    return []
  }
  const hits = []
  for (const [key, value] of Object.entries(cssObj)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      continue
    }
    const trimmed = key.trim()
    if (trimmed.startsWith("@")) {
      hits.push(
        ...findForbiddenThemeSelectorsInManifestCss(value, [
          ...atRules,
          normalizeCssFragment(trimmed),
        ]),
      )
      continue
    }
    const unquoted = trimmed.replace(
      /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,
      '""',
    )
    FORBIDDEN_THEME_SELECTOR_RE.lastIndex = 0
    let match
    while ((match = FORBIDDEN_THEME_SELECTOR_RE.exec(unquoted)) !== null) {
      hits.push({ token: match[1], selector: trimmed, atRules })
    }
    hits.push(...findForbiddenThemeSelectorsInManifestCss(value, atRules))
  }
  return hits
}

export function findForbiddenThemeTokensInManifestCss(
  cssObj,
  atRules = [],
  parentSelector = "",
) {
  if (!cssObj || typeof cssObj !== "object" || Array.isArray(cssObj)) {
    return []
  }
  const hits = []
  for (const [key, value] of Object.entries(cssObj)) {
    const trimmed = key.trim()
    if (value && typeof value === "object" && !Array.isArray(value)) {
      if (trimmed.startsWith("@")) {
        if (FORBIDDEN_THEME_AT_RULE_RE.test(trimmed)) {
          hits.push({
            kind: "at-rule",
            token: trimmed,
            selector: trimmed,
            atRules,
          })
        }
        hits.push(
          ...findForbiddenThemeTokensInManifestCss(
            value,
            [...atRules, normalizeCssFragment(trimmed)],
            trimmed,
          ),
        )
        continue
      }
      hits.push(
        ...findForbiddenThemeTokensInManifestCss(value, atRules, trimmed),
      )
      continue
    }
    if (
      (typeof value === "string" || typeof value === "number") &&
      isForbiddenThemeTokenProp(trimmed)
    ) {
      hits.push({
        kind: "token",
        token: trimmed.toLowerCase(),
        selector: parentSelector || trimmed,
        atRules,
      })
    }
  }
  return hits
}
