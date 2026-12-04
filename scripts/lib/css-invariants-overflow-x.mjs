import ts from "typescript"

import {
  bindingPatternContainsIdentifier,
  collectReturnExpressions,
  collectStringChunks,
  getEffectiveClassTextForChunk,
  getLineNumber,
  getStaticPropertyName,
  hasDocumentedOverflowReason,
  hasHorizontalPadding,
  hasVerticalPadding,
  parseWithParents,
  unwrapTypeExpressions,
} from "./css-invariants-ast.mjs"
import { toPosixPath } from "./registry-scan.mjs"

const OVERFLOW_X_AUTO_CLASS_RE =
  /(?:^|[\s:])(overflow-x-auto|overflow-x-scroll)(?=$|\s)/

const OVERFLOW_X_AUTO_COMMENT_RE = /\/\/\s*overflow-x-auto:\s*\S+/

function resolveLexicalConstBindings(identifierName, fromNode) {
  const results = []
  let scope = fromNode?.parent
  while (scope) {
    if (
      ts.isFunctionLike(scope) &&
      scope.parameters.some((param) =>
        bindingPatternContainsIdentifier(param.name, identifierName),
      )
    ) {
      return results
    }
    if (
      ts.isCatchClause(scope) &&
      scope.variableDeclaration &&
      bindingPatternContainsIdentifier(
        scope.variableDeclaration.name,
        identifierName,
      )
    ) {
      return results
    }
    if (
      (ts.isForStatement(scope) ||
        ts.isForOfStatement(scope) ||
        ts.isForInStatement(scope)) &&
      scope.initializer &&
      ts.isVariableDeclarationList(scope.initializer) &&
      scope.initializer.declarations.some((decl) =>
        bindingPatternContainsIdentifier(decl.name, identifierName),
      )
    ) {
      return results
    }
    if (
      ts.isBlock(scope) ||
      ts.isSourceFile(scope) ||
      ts.isModuleBlock(scope) ||
      ts.isCaseClause(scope) ||
      ts.isDefaultClause(scope)
    ) {
      let shadowed = false
      for (const stmt of scope.statements) {
        if (!ts.isVariableStatement(stmt)) {
          continue
        }
        const isConst = (stmt.declarationList.flags & ts.NodeFlags.Const) !== 0
        for (const decl of stmt.declarationList.declarations) {
          if (!bindingPatternContainsIdentifier(decl.name, identifierName)) {
            continue
          }
          shadowed = true
          if (isConst && ts.isIdentifier(decl.name) && decl.initializer) {
            results.push({ decl, initializer: decl.initializer })
          } else {
            return []
          }
        }
      }
      if (shadowed) {
        return results
      }
    }
    scope = scope.parent
  }
  return results
}

function combineClassBranchGroups(argBranchLists) {
  const unconditionalTexts = []
  const unconditionalSources = []
  const conditionalGroups = []

  for (const branches of argBranchLists) {
    if (branches.length === 1) {
      if (branches[0].text.length > 0) {
        unconditionalTexts.push(branches[0].text)
      }
      unconditionalSources.push(...branches[0].sources)
    } else if (branches.length > 1) {
      conditionalGroups.push(branches)
    }
  }

  const baseText = unconditionalTexts.join(" ")
  if (conditionalGroups.length === 0) {
    return baseText.length > 0
      ? [{ text: baseText, sources: unconditionalSources }]
      : []
  }

  const combined = []
  for (const group of conditionalGroups) {
    for (const branch of group) {
      const text =
        baseText.length > 0 && branch.text.length > 0
          ? `${baseText} ${branch.text}`
          : baseText.length > 0
            ? baseText
            : branch.text
      combined.push({
        text,
        sources: [...unconditionalSources, ...branch.sources],
      })
    }
  }
  return combined
}

function collectLexicalClassBranches(
  rawExpr,
  consumedConstDecls,
  visited = new Set(),
) {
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
      )
      if (spanBranches.length > 0) {
        groups.push(spanBranches)
      }
      if (span.literal.text.length > 0) {
        groups.push([{ text: span.literal.text, sources: [span.literal] }])
      }
    }
    return combineClassBranchGroups(groups)
  }

  if (ts.isIdentifier(expr)) {
    const bindings = resolveLexicalConstBindings(expr.text, expr)
    if (bindings.length === 0) {
      return []
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const branches = []
    for (const { decl, initializer } of bindings) {
      consumedConstDecls.add(decl)
      for (const branch of collectLexicalClassBranches(
        initializer,
        consumedConstDecls,
        nextVisited,
      )) {
        branches.push({
          text: branch.text,
          sources: [...branch.sources, decl],
        })
      }
    }
    return branches
  }

  if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    if (!ts.isBlock(expr.body)) {
      return collectLexicalClassBranches(
        expr.body,
        consumedConstDecls,
        nextVisited,
      )
    }
    const branches = []
    for (const retExpr of collectReturnExpressions(expr.body)) {
      branches.push(
        ...collectLexicalClassBranches(
          retExpr,
          consumedConstDecls,
          nextVisited,
        ),
      )
    }
    return branches
  }

  if (ts.isConditionalExpression(expr)) {
    return [
      ...collectLexicalClassBranches(
        expr.whenTrue,
        consumedConstDecls,
        visited,
      ),
      ...collectLexicalClassBranches(
        expr.whenFalse,
        consumedConstDecls,
        visited,
      ),
    ]
  }

  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      const rightBranches = collectLexicalClassBranches(
        expr.right,
        consumedConstDecls,
        visited,
      )
      return rightBranches.length > 0
        ? [{ text: "", sources: [] }, ...rightBranches]
        : []
    }
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken
    ) {
      return [
        ...collectLexicalClassBranches(expr.left, consumedConstDecls, visited),
        ...collectLexicalClassBranches(expr.right, consumedConstDecls, visited),
      ]
    }
    if (op === ts.SyntaxKind.PlusToken) {
      return combineClassBranchGroups([
        collectLexicalClassBranches(expr.left, consumedConstDecls, visited),
        collectLexicalClassBranches(expr.right, consumedConstDecls, visited),
      ])
    }
    return []
  }

  if (ts.isArrayLiteralExpression(expr)) {
    return combineClassBranchGroups(
      expr.elements.map((elem) =>
        collectLexicalClassBranches(elem, consumedConstDecls, visited),
      ),
    )
  }

  if (ts.isCallExpression(expr)) {
    const callee = unwrapTypeExpressions(expr.expression)
    if (ts.isPropertyAccessExpression(callee) && callee.name.text === "join") {
      return collectLexicalClassBranches(
        callee.expression,
        consumedConstDecls,
        visited,
      )
    }
    return combineClassBranchGroups(
      expr.arguments.map((arg) =>
        collectLexicalClassBranches(arg, consumedConstDecls, visited),
      ),
    )
  }

  return []
}

function hasAnyAncestorInSet(node, nodeSet) {
  let current = node
  while (current) {
    if (nodeSet.has(current)) {
      return true
    }
    current = current.parent
  }
  return false
}

export function validateOverflowXAutoClearance(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!relPosix.startsWith("registry/base/ui/")) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const lines = source.split(/\r?\n/)
  const errors = []
  const inspectedRoots = new Set()
  const consumedConstDecls = new Set()

  function evaluateClassBranches(siteNode, branches) {
    const reportedKeys = new Set()
    for (const branch of branches) {
      const overflowMatch = OVERFLOW_X_AUTO_CLASS_RE.exec(branch.text)
      if (!overflowMatch) {
        continue
      }

      const missingHorizontal = !hasHorizontalPadding(branch.text)
      const missingVertical = !hasVerticalPadding(branch.text)
      if (!missingHorizontal && !missingVertical) {
        continue
      }

      const documented =
        hasDocumentedOverflowReason(
          siteNode,
          sourceFile,
          lines,
          OVERFLOW_X_AUTO_COMMENT_RE,
        ) ||
        branch.sources.some((srcNode) =>
          hasDocumentedOverflowReason(
            srcNode,
            sourceFile,
            lines,
            OVERFLOW_X_AUTO_COMMENT_RE,
          ),
        )
      if (documented) {
        continue
      }

      const matchedClass = overflowMatch[1]
      const missingDesc =
        missingHorizontal && missingVertical
          ? "vertical (py-* / p-*) and horizontal (px-* / p-*) padding"
          : missingVertical
            ? "vertical padding (py-* / p-*)"
            : "horizontal padding (px-* / p-*)"
      const reportKey = `${matchedClass}:${missingDesc}`
      if (reportedKeys.has(reportKey)) {
        continue
      }
      reportedKeys.add(reportKey)

      const line = getLineNumber(sourceFile, siteNode)
      errors.push(
        `[overflow-x-auto-clearance] "${matchedClass}" without ${missingDesc} in ${relPosix}:${line} clips descendant focus rings (overflow-x: auto forces overflow-y: auto) — add both vertical and horizontal clearance (e.g. "-mx-1 -my-1 px-1 py-1" or "p-1") or document caller/child padding ownership with a "// overflow-x-auto: <reason>" comment.`,
      )
    }
  }

  function visitClassSites(node) {
    if (
      ts.isJsxAttribute(node) &&
      node.name.getText(sourceFile) === "className" &&
      node.initializer
    ) {
      inspectedRoots.add(node)
      if (ts.isStringLiteral(node.initializer)) {
        evaluateClassBranches(node, [
          { text: node.initializer.text, sources: [node.initializer] },
        ])
      } else if (
        ts.isJsxExpression(node.initializer) &&
        node.initializer.expression
      ) {
        evaluateClassBranches(
          node,
          collectLexicalClassBranches(
            node.initializer.expression,
            consumedConstDecls,
          ),
        )
      }
    } else if (
      ts.isPropertyAssignment(node) &&
      getStaticPropertyName(node.name) === "className"
    ) {
      inspectedRoots.add(node)
      evaluateClassBranches(
        node,
        collectLexicalClassBranches(node.initializer, consumedConstDecls),
      )
    } else if (
      ts.isShorthandPropertyAssignment(node) &&
      node.name.text === "className"
    ) {
      inspectedRoots.add(node)
      evaluateClassBranches(
        node,
        collectLexicalClassBranches(node.name, consumedConstDecls),
      )
    }
    ts.forEachChild(node, visitClassSites)
  }

  visitClassSites(sourceFile)

  for (const chunk of collectStringChunks(sourceFile)) {
    if (!OVERFLOW_X_AUTO_CLASS_RE.test(chunk.text)) {
      continue
    }
    if (
      hasAnyAncestorInSet(chunk, inspectedRoots) ||
      hasAnyAncestorInSet(chunk, consumedConstDecls)
    ) {
      continue
    }

    const effectiveClassText = getEffectiveClassTextForChunk(chunk)
    evaluateClassBranches(chunk, [
      { text: effectiveClassText, sources: [chunk] },
    ])
  }

  return errors
}
