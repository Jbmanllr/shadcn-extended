import ts from "typescript"

import { parseSourceFile } from "./registry-scan.mjs"

export const NON_ZERO_SPACE_VALUE =
  "(?:[1-9]\\d*(?:\\.\\d+)?|0\\.[1-9]\\d*|\\[[^\\]]+\\]|\\([^)]+\\))"

const HORIZONTAL_PADDING_SHORTHAND_RE = new RegExp(
  `(?:^|\\s)(?:px|p)-${NON_ZERO_SPACE_VALUE}(?=$|\\s)`,
)
const PADDING_LEFT_RE = new RegExp(
  `(?:^|\\s)pl-${NON_ZERO_SPACE_VALUE}(?=$|\\s)`,
)
const PADDING_RIGHT_RE = new RegExp(
  `(?:^|\\s)pr-${NON_ZERO_SPACE_VALUE}(?=$|\\s)`,
)
const PADDING_START_RE = new RegExp(
  `(?:^|\\s)ps-${NON_ZERO_SPACE_VALUE}(?=$|\\s)`,
)
const PADDING_END_RE = new RegExp(
  `(?:^|\\s)pe-${NON_ZERO_SPACE_VALUE}(?=$|\\s)`,
)
const VERTICAL_PADDING_SHORTHAND_RE = new RegExp(
  `(?:^|\\s)(?:py|p)-${NON_ZERO_SPACE_VALUE}(?=$|\\s)`,
)
const PADDING_TOP_RE = new RegExp(
  `(?:^|\\s)pt-${NON_ZERO_SPACE_VALUE}(?=$|\\s)`,
)
const PADDING_BOTTOM_RE = new RegExp(
  `(?:^|\\s)pb-${NON_ZERO_SPACE_VALUE}(?=$|\\s)`,
)

export function parseWithParents(source, relPosix) {
  return parseSourceFile(source, relPosix, true)
}

export function getLineNumber(sourceFile, node) {
  return (
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  )
}

export function unwrapParens(node) {
  let current = node
  while (current && ts.isParenthesizedExpression(current)) {
    current = current.expression
  }
  return current
}

export function unwrapTypeExpressions(expr) {
  let current = expr
  while (current) {
    if (
      ts.isParenthesizedExpression(current) ||
      ts.isAsExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isTypeAssertionExpression(current)
    ) {
      current = current.expression
      continue
    }
    break
  }
  return current
}

export function extractStaticTemplateText(expr) {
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
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      chunks.push(node)
    }
    ts.forEachChild(node, visit)
  }
  visit(root)
  return chunks
}

export function collectReturnExpressions(block) {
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

export function getStaticPropertyName(nameNode) {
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

export function bindingPatternContainsIdentifier(bindingName, identifierName) {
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
  if (HORIZONTAL_PADDING_SHORTHAND_RE.test(classText)) {
    return true
  }
  return (
    (PADDING_LEFT_RE.test(classText) && PADDING_RIGHT_RE.test(classText)) ||
    (PADDING_START_RE.test(classText) && PADDING_END_RE.test(classText))
  )
}

export function hasVerticalPadding(classText) {
  if (VERTICAL_PADDING_SHORTHAND_RE.test(classText)) {
    return true
  }
  return PADDING_TOP_RE.test(classText) && PADDING_BOTTOM_RE.test(classText)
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
  while (argNode.parent && ts.isParenthesizedExpression(argNode.parent)) {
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
      const staticSibling = extractStaticTemplateText(unwrapParens(sibling))
      if (staticSibling !== null) {
        parts.push(staticSibling)
      }
    }
    return parts.join(" ")
  }

  return baseText
}
