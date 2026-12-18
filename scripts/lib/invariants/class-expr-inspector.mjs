import ts from "typescript"

import { unwrapTypeExpressions } from "../registry-scan.mjs"
import {
  resolveLexicalBindings,
  resolveLexicalPropertyName,
} from "./ast-inspector.mjs"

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
