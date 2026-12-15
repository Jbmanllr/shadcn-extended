import ts from "typescript"

import { normalizeCssFragment } from "./css-syntax.mjs"
import {
  getLineNumber,
  isStringChunkNode,
  resolveLexicalBindings,
  resolveLexicalPropertyName,
  unwrapTypeExpressions,
} from "./registry-scan.mjs"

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
