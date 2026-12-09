import ts from "typescript"

import {
  collectLexicalClassBranches,
  collectStringChunks,
  getEffectiveClassTextForChunk,
  getLineNumber,
  getPaddingAxisSignature,
  hasAnyAncestorInSet,
  hasDocumentedOverflowReason,
  hasHorizontalPadding,
  hasVerticalPadding,
  parseWithParents,
  resolveLexicalPropertyName,
} from "./css-invariants-ast.mjs"
import { isRegistryUiPath, toPosixPath } from "./registry-scan.mjs"

const OVERFLOW_X_AUTO_CLASS_RE =
  /(?:^|[\s:])(overflow-x-auto|overflow-x-scroll)(?=$|\s)/

const OVERFLOW_X_AUTO_COMMENT_RE = /\/\/\s*overflow-x-auto:\s*\S+/

export function validateOverflowXAutoClearance(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!isRegistryUiPath(relPosix)) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const lines = source.split(/\r?\n/)
  const errors = []
  const inspectedRoots = new Set()
  const consumedConstDecls = new Set()

  const branchOptions = {
    getSignature(branch) {
      const overflowMatch =
        OVERFLOW_X_AUTO_CLASS_RE.exec(branch.text)?.[1] ?? ""
      const paddingSig = getPaddingAxisSignature(branch.text)
      const documented = branch.sources.some((srcNode) =>
        hasDocumentedOverflowReason(
          srcNode,
          sourceFile,
          lines,
          OVERFLOW_X_AUTO_COMMENT_RE,
        ),
      )
      return `${overflowMatch}|${paddingSig}|${documented ? "1" : "0"}`
    },
  }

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
            new Set(),
            branchOptions,
          ),
        )
      }
    } else if (
      ts.isPropertyAssignment(node) &&
      resolveLexicalPropertyName(node.name) === "className"
    ) {
      inspectedRoots.add(node)
      evaluateClassBranches(
        node,
        collectLexicalClassBranches(
          node.initializer,
          consumedConstDecls,
          new Set(),
          branchOptions,
        ),
      )
    } else if (
      ts.isShorthandPropertyAssignment(node) &&
      node.name.text === "className"
    ) {
      inspectedRoots.add(node)
      evaluateClassBranches(
        node,
        collectLexicalClassBranches(
          node.name,
          consumedConstDecls,
          new Set(),
          branchOptions,
        ),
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
