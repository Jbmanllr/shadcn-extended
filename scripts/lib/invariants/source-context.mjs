import ts from "typescript"

import {
  moduleReference,
  parseWithParents,
  toPosixPath,
} from "../registry-scan.mjs"
import {
  collectFileImports,
  collectJsxProps,
  isStringChunkNode,
} from "./ast-inspector.mjs"

const CONTEXT_BY_HANDLE = new WeakMap()

export function attachSourceContext(handle, ctx) {
  CONTEXT_BY_HANDLE.set(handle, ctx)
  return handle
}

export function getAttachedSourceContext(value) {
  return value && typeof value === "object"
    ? CONTEXT_BY_HANDLE.get(value)
    : undefined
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

function buildAstIndex(sourceFile) {
  const sites = []
  const moduleLiterals = new Set()
  const jsxElements = []
  const stringChunks = []
  const calls = []
  const objectDestructuringDecls = []
  const identifierVarDecls = []
  const memberAccesses = []
  const typeAssertions = []
  const propertyNodes = []
  const assignments = []

  function visit(node) {
    const site = moduleReference(node)
    if (site) {
      sites.push(site)
      moduleLiterals.add(site.node)
    }
    if (isStringChunkNode(node)) {
      stringChunks.push(node)
    } else if (
      ts.isJsxOpeningElement(node) ||
      ts.isJsxSelfClosingElement(node)
    ) {
      jsxElements.push(node)
    } else if (ts.isCallExpression(node)) {
      calls.push(node)
    } else if (ts.isVariableDeclaration(node) && node.initializer) {
      if (ts.isObjectBindingPattern(node.name)) {
        objectDestructuringDecls.push(node)
      } else if (ts.isIdentifier(node.name)) {
        identifierVarDecls.push(node)
      }
    } else if (
      ts.isPropertyAccessExpression(node) ||
      ts.isElementAccessExpression(node)
    ) {
      memberAccesses.push(node)
    } else if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
      typeAssertions.push(node)
    } else if (
      ts.isJsxAttribute(node) ||
      ts.isPropertyAssignment(node) ||
      ts.isShorthandPropertyAssignment(node)
    ) {
      propertyNodes.push(node)
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    ) {
      assignments.push(node)
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return {
    sites,
    moduleLiterals,
    jsxElements,
    stringChunks,
    calls,
    objectDestructuringDecls,
    identifierVarDecls,
    memberAccesses,
    typeAssertions,
    propertyNodes,
    assignments,
  }
}

export function createSourceInspectionContext(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const jsxPropsCache = new Map()
  let astIndex = null
  let importsCache = null
  let linesCache = null
  const getAstIndex = () => (astIndex ??= buildAstIndex(sourceFile))

  return {
    source,
    relPath,
    relPosix,
    sourceFile,
    hasUseClient: hasUseClientDirective(sourceFile),
    get imports() {
      return (importsCache ??= collectFileImports(sourceFile))
    },
    get lines() {
      return (linesCache ??= source.split(/\r?\n/))
    },
    get sites() {
      return getAstIndex().sites
    },
    get moduleLiterals() {
      return getAstIndex().moduleLiterals
    },
    get jsxElements() {
      return getAstIndex().jsxElements
    },
    get stringChunks() {
      return getAstIndex().stringChunks
    },
    get calls() {
      return getAstIndex().calls
    },
    get objectDestructuringDecls() {
      return getAstIndex().objectDestructuringDecls
    },
    get identifierVarDecls() {
      return getAstIndex().identifierVarDecls
    },
    get memberAccesses() {
      return getAstIndex().memberAccesses
    },
    get typeAssertions() {
      return getAstIndex().typeAssertions
    },
    get propertyNodes() {
      return getAstIndex().propertyNodes
    },
    get assignments() {
      return getAstIndex().assignments
    },
    getJsxProps(jsxElement) {
      let props = jsxPropsCache.get(jsxElement)
      if (props === undefined) {
        props = collectJsxProps(jsxElement, sourceFile)
        jsxPropsCache.set(jsxElement, props)
      }
      return props
    },
  }
}
