import fs from "node:fs"
import path from "node:path"
import ts from "typescript"

import {
  collectLexicalClassBranches,
  collectLexicalClassTextNodes,
  collectSpreadObjects,
  collectStringChunks,
  getEffectiveClassTextForChunk,
  getLineNumber,
  getPaddingAxisSignature,
  hasAnyAncestorInSet,
  hasDocumentedOverflowReason,
  hasHorizontalPadding,
  hasVerticalPadding,
  isIdentifierShadowed,
  isStringChunkNode,
  parseWithParents,
  resolveLexicalBindings,
  resolveLexicalPropertyName,
  resolveStaticKeyExpr,
  unwrapTypeExpressions,
} from "./css-invariants-ast.mjs"
import {
  isRegistryPath,
  isRegistryUiPath,
  ROOT_DIR,
  toPosixPath,
} from "./registry-scan.mjs"

export { validateSplitSurfaceCssGovernance } from "./css-invariants-surfaces.mjs"

const OVERLAY_SHELL_TAG_EXCLUSIONS = new Set(["NavbarContent"])

const STOCK_OVERLAY_SHELL_TAG_RE =
  /(?:Drawer|Sheet|Dialog|AlertDialog|Popover|HoverCard|DropdownMenu|ContextMenu|Menubar|NavigationMenu|Tooltip|Select)(?:Sub)?Content$/

const AUTHORED_OVERLAY_SHELL_TAG_RE =
  /^(?:(?:FacetedFilter|TimePicker|TimeRangePicker|DateTimePicker|PickerShell|AlertDrawer|DrawerKeyboard)\w*(?:Content|Shell)|PickerShell)$/

const VERTICAL_SEPARATOR_TAG_NAMES = new Set([
  "Separator",
  "SeparatorPrimitive",
  "NavbarSeparator",
])

const ADR_0012_FORBIDDEN_CSS_RE = /\b(?:transition-all|scaleX|scaleY)\b/g
const NAVIGATION_FORBIDDEN_TRANSITION_RE = /\btransition-all\b/g
const NAVIGATION_SOURCE_RE =
  /^registry\/(?:core\/(?:lib|hooks)|(?!(?:core|base)\/)[^/]+\/ui)\/navigation\//

const BASE_UI_DATA_SELECTED_VARIANT_RE =
  /(?:^|[\s:])((?:(?:group|peer|in|has)-)?(?:not-)?data-selected(?:\/[^\s:]+)?):/g

const FIXED_HEIGHT_CLASS_RE =
  /(?:^|[\s:])h-(?:\d+(?:\.\d+)?|\[[^\]]+\])(?=$|\s)/

const VERTICAL_SEPARATOR_CENTER_RE =
  /(?:^|\s)(?:data-vertical:self-center|(?:data-vertical:)?my-auto)(?=$|\s)/

const OVERFLOW_X_AUTO_CLASS_RE =
  /(?:^|[\s:])(overflow-x-auto|overflow-x-scroll)(?=$|\s)/

const OVERFLOW_X_AUTO_COMMENT_RE = /\/\/\s*overflow-x-auto:\s*\S+/

const OVERFLOW_Y_AUTO_CLASS_RE =
  /(?:^|[\s:])(overflow-y-auto|overflow-y-scroll|overflow-auto)(?=$|\s)/

const OVERFLOW_Y_AUTO_COMMENT_RE = /\/\/\s*overflow-y-auto:\s*\S+/

const PICKER_ZONE_CLASS_CONST_RE = /^PICKER_\w*CLASS$/
const PICKER_ZONE_TAG_NAMES = new Set(["SelectionCommitFooter", "PickerFooter"])
const PICKER_FOOTER_OR_LIST_TAG_RE =
  /^(?:(?:CommandPanel|FacetedFilter)\w*Footer|\w*(?:DateTime|Time)\w*Footer|\w*List)$/
const INSET_PADDING_BOTTOM_TOKEN_RE = /(?:^|:)pb-(?:\[([^\]]+)\]|\(([^)]+)\))$/
const PICKER_INSET_VALUE_RE =
  /(?:safe-area-inset-bottom|--drawer-keyboard-inset|--picker-bottom-inset)/

const ADR_0012_BAR_INDICATOR_MANIFESTS = [
  "registry/shadcn/ui/navigation/navbar/navbar.manifest.json",
  "registry/shadcn/ui/navigation/nav-indicator-classes.manifest.json",
  "registry/core/hooks/navigation/use-nav-indicator.manifest.json",
]

function loadAdr0012BarIndicatorFiles() {
  const files = new Set()
  for (const relManifest of ADR_0012_BAR_INDICATOR_MANIFESTS) {
    const absPath = path.join(ROOT_DIR, relManifest)
    if (!fs.existsSync(absPath)) {
      continue
    }
    const manifest = JSON.parse(fs.readFileSync(absPath, "utf8"))
    for (const entry of manifest.files ?? []) {
      if (typeof entry?.path === "string") {
        files.add(toPosixPath(entry.path))
      }
    }
  }
  return files
}

export const ADR_0012_BAR_INDICATOR_FILES = loadAdr0012BarIndicatorFiles()

export function isOverlayShellTagName(tagName) {
  if (OVERLAY_SHELL_TAG_EXCLUSIONS.has(tagName)) {
    return false
  }
  return (
    STOCK_OVERLAY_SHELL_TAG_RE.test(tagName) ||
    AUTHORED_OVERLAY_SHELL_TAG_RE.test(tagName)
  )
}

export function validateNoBaseUiDataSelectedVariant(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (
    (!isRegistryPath(relPosix) &&
      !relPosix.startsWith("apps/docs/src/playgrounds/")) ||
    // react-day-picker emits data-selected="true" (matching shadcn/tailwind.css), unlike Base UI's empty data-selected="".
    path.posix.basename(relPosix) === "calendar-adapter.tsx"
  ) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []
  const reportedSiteVariants = new Set()
  const reportedChunks = new Set()
  const allStringChunks = []

  function markChunkReported(chunkNode) {
    reportedChunks.add(chunkNode)
    if (ts.isComputedPropertyName(chunkNode)) {
      const inner = unwrapTypeExpressions(chunkNode.expression)
      if (inner) {
        reportedChunks.add(inner)
      }
    }
  }

  function inspectDataSelectedText(text, reportNode, chunkNode) {
    BASE_UI_DATA_SELECTED_VARIANT_RE.lastIndex = 0
    let match
    while ((match = BASE_UI_DATA_SELECTED_VARIANT_RE.exec(text)) !== null) {
      const variant = match[1]
      const siteKey = `${reportNode.pos}:${variant}`
      if (reportedSiteVariants.has(siteKey)) {
        continue
      }
      reportedSiteVariants.add(siteKey)
      markChunkReported(chunkNode)
      const line = getLineNumber(sourceFile, reportNode)
      errors.push(
        `[no-base-ui-data-selected-variant] Forbidden Tailwind variant "${variant}:" in ${relPosix}:${line} — shadcn/tailwind.css only matches [data-selected="true"], whereas @base-ui/react emits empty data-selected="". Use aria-selected: or data-[selected]: instead.`,
      )
    }
  }

  function inspectClassExpr(expr, reportNode) {
    for (const { text, chunkNode } of collectLexicalClassTextNodes(expr)) {
      inspectDataSelectedText(text, reportNode, chunkNode)
    }
  }

  function visit(node) {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      allStringChunks.push(node)
    } else if (
      ts.isJsxOpeningElement(node) ||
      ts.isJsxSelfClosingElement(node)
    ) {
      for (const attr of node.attributes.properties) {
        if (ts.isJsxAttribute(attr)) {
          if (
            attr.name.getText(sourceFile) === "className" &&
            attr.initializer
          ) {
            if (ts.isStringLiteral(attr.initializer)) {
              inspectClassExpr(attr.initializer, attr)
            } else if (
              ts.isJsxExpression(attr.initializer) &&
              attr.initializer.expression
            ) {
              inspectClassExpr(attr.initializer.expression, attr)
            }
          }
        } else if (ts.isJsxSpreadAttribute(attr)) {
          for (const spreadObj of collectSpreadObjects(attr.expression)) {
            for (const prop of spreadObj.properties) {
              if (
                ts.isShorthandPropertyAssignment(prop) &&
                prop.name.text === "className"
              ) {
                inspectClassExpr(prop.name, attr)
              } else if (
                ts.isPropertyAssignment(prop) &&
                resolveLexicalPropertyName(prop.name) === "className"
              ) {
                inspectClassExpr(prop.initializer, attr)
              }
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  for (const chunk of allStringChunks) {
    if (reportedChunks.has(chunk)) {
      continue
    }
    inspectDataSelectedText(chunk.text, chunk, chunk)
  }

  return errors
}

export function validateNoOverlayShellDataSlotOverride(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (
    !isRegistryPath(relPosix) &&
    !relPosix.startsWith("apps/docs/src/playgrounds/")
  ) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tagName = node.tagName.getText(sourceFile)
      if (isOverlayShellTagName(tagName)) {
        for (const attr of node.attributes.properties) {
          if (
            ts.isJsxAttribute(attr) &&
            attr.name.getText(sourceFile) === "data-slot"
          ) {
            const line = getLineNumber(sourceFile, attr)
            errors.push(
              `[no-overlay-shell-data-slot-override] Passing data-slot directly on <${tagName}> is forbidden in ${relPosix}:${line} — it overwrites host data-slot="drawer-popup" and breaks [data-ending-style] close animations (shadcn-ui/ui#12665). Use data-<feature>-part="..." instead.`,
            )
          } else if (ts.isJsxSpreadAttribute(attr)) {
            let spreadReported = false
            for (const spreadObj of collectSpreadObjects(attr.expression)) {
              for (const prop of spreadObj.properties) {
                if (
                  ts.isPropertyAssignment(prop) &&
                  resolveLexicalPropertyName(prop.name) === "data-slot"
                ) {
                  if (!spreadReported) {
                    spreadReported = true
                    const line = getLineNumber(sourceFile, attr)
                    errors.push(
                      `[no-overlay-shell-data-slot-override] Passing data-slot via spread on <${tagName}> is forbidden in ${relPosix}:${line} — it overwrites host data-slot="drawer-popup" and breaks [data-ending-style] close animations (shadcn-ui/ui#12665). Use data-<feature>-part="..." instead.`,
                    )
                  }
                }
              }
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}

function isStaticallyHorizontalOrientation(rawExpr) {
  if (!rawExpr) {
    return false
  }
  const branches = collectLexicalClassBranches(rawExpr)
  return (
    branches.length > 0 &&
    branches.every((branch) => branch.text.trim() === "horizontal")
  )
}

export function validateVerticalSeparatorAlignment(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (
    !isRegistryPath(relPosix) &&
    !relPosix.startsWith("apps/docs/src/playgrounds/")
  ) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []
  const branchOptions = {
    getSignature(branch) {
      const hasFixedH = FIXED_HEIGHT_CLASS_RE.test(branch.text) ? "1" : "0"
      const hasCenter = VERTICAL_SEPARATOR_CENTER_RE.test(branch.text)
        ? "1"
        : "0"
      return `${hasFixedH}:${hasCenter}`
    },
  }

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tagName = node.tagName.getText(sourceFile)
      if (VERTICAL_SEPARATOR_TAG_NAMES.has(tagName)) {
        let hasOrientation = false
        let orientationExpr = null
        let classNameExpr = null

        for (const attr of node.attributes.properties) {
          if (ts.isJsxAttribute(attr)) {
            const attrName = attr.name.getText(sourceFile)
            if (attrName === "orientation") {
              hasOrientation = true
              if (attr.initializer) {
                if (ts.isStringLiteral(attr.initializer)) {
                  orientationExpr = attr.initializer
                } else if (
                  ts.isJsxExpression(attr.initializer) &&
                  attr.initializer.expression
                ) {
                  orientationExpr = attr.initializer.expression
                } else {
                  orientationExpr = null
                }
              } else {
                orientationExpr = null
              }
            } else if (attrName === "className" && attr.initializer) {
              if (ts.isStringLiteral(attr.initializer)) {
                classNameExpr = attr.initializer
              } else if (
                ts.isJsxExpression(attr.initializer) &&
                attr.initializer.expression
              ) {
                classNameExpr = attr.initializer.expression
              }
            }
          } else if (ts.isJsxSpreadAttribute(attr)) {
            for (const spreadObj of collectSpreadObjects(attr.expression)) {
              for (const prop of spreadObj.properties) {
                if (ts.isShorthandPropertyAssignment(prop)) {
                  if (prop.name.text === "orientation") {
                    hasOrientation = true
                    orientationExpr = prop.name
                  } else if (prop.name.text === "className") {
                    classNameExpr = prop.name
                  }
                } else if (ts.isPropertyAssignment(prop)) {
                  const propName = resolveLexicalPropertyName(prop.name)
                  if (propName === "orientation") {
                    hasOrientation = true
                    orientationExpr = prop.initializer
                  } else if (propName === "className") {
                    classNameExpr = prop.initializer
                  }
                }
              }
            }
          }
        }

        if (
          hasOrientation &&
          classNameExpr &&
          !isStaticallyHorizontalOrientation(orientationExpr)
        ) {
          const branches = collectLexicalClassBranches(
            classNameExpr,
            undefined,
            new Set(),
            branchOptions,
          )
          const hasUnalignedFixedHeight = branches.some(
            (branch) =>
              FIXED_HEIGHT_CLASS_RE.test(branch.text) &&
              !VERTICAL_SEPARATOR_CENTER_RE.test(branch.text),
          )

          if (hasUnalignedFixedHeight) {
            const line = getLineNumber(sourceFile, node)
            errors.push(
              `[vertical-separator-alignment] Vertical <${tagName}> with fixed height in ${relPosix}:${line} must include "data-vertical:self-center" or "my-auto" to prevent stock "data-vertical:self-stretch" from pinning it to the top edge.`,
            )
          }
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}

function verticalOverflowError(text, matchedClass, location) {
  if (hasHorizontalPadding(text)) return null
  return `[overflow-y-auto-horizontal-clearance] "${matchedClass}" without horizontal padding (px-* / p-*) in ${location} clips descendant focus rings — add horizontal clearance (e.g. "-mx-4 px-4" or "p-1") or document caller/child padding ownership with a "// overflow-y-auto: <reason>" comment.`
}

function horizontalOverflowError(text, matchedClass, location) {
  const missingHorizontal = !hasHorizontalPadding(text)
  const missingVertical = !hasVerticalPadding(text)
  if (!missingHorizontal && !missingVertical) return null
  const missingDesc =
    missingHorizontal && missingVertical
      ? "vertical (py-* / p-*) and horizontal (px-* / p-*) padding"
      : missingVertical
        ? "vertical padding (py-* / p-*)"
        : "horizontal padding (px-* / p-*)"
  return `[overflow-x-auto-clearance] "${matchedClass}" without ${missingDesc} in ${location} clips descendant focus rings (overflow-x: auto forces overflow-y: auto) — add both vertical and horizontal clearance (e.g. "-mx-1 -my-1 px-1 py-1" or "p-1") or document caller/child padding ownership with a "// overflow-x-auto: <reason>" comment.`
}

export function validateOverflowClearance(source, relPath, parsedSourceFile) {
  const relPosix = toPosixPath(relPath)
  if (!isRegistryUiPath(relPosix)) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const lines = source.split(/\r?\n/)
  const classSites = new Map()
  const chunks = []

  function visit(node) {
    if (
      ts.isJsxAttribute(node) &&
      node.name.getText(sourceFile) === "className" &&
      node.initializer
    ) {
      const value = node.initializer
      classSites.set(node, ts.isJsxExpression(value) ? value.expression : value)
    } else if (
      ts.isPropertyAssignment(node) &&
      resolveLexicalPropertyName(node.name) === "className"
    ) {
      classSites.set(node, node.initializer)
    } else if (
      ts.isShorthandPropertyAssignment(node) &&
      node.name.text === "className"
    ) {
      classSites.set(node, node.name)
    } else if (isStringChunkNode(node)) {
      chunks.push(node)
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)

  // A conditional on one axis must not turn an unconditional class on the
  // other axis into a conditional one. Project lexical branches separately.
  function checkAxis(classPattern, commentPattern, clearanceError) {
    const errors = []
    const consumedConstDecls = new Set()
    const documented = (node) =>
      hasDocumentedOverflowReason(node, sourceFile, lines, commentPattern)
    const branchOptions = {
      getSignature({ text, sources }) {
        const match = classPattern.exec(text)?.[1] ?? ""
        return `${match}|${getPaddingAxisSignature(text)}|${sources.some(documented)}`
      },
    }

    function evaluate(site, branches) {
      const reported = new Set()
      for (const { text, sources } of branches) {
        const matchedClass = classPattern.exec(text)?.[1]
        if (!matchedClass || documented(site) || sources.some(documented))
          continue
        const location = `${relPosix}:${getLineNumber(sourceFile, site)}`
        const error = clearanceError(text, matchedClass, location)
        if (error) reported.add(error)
      }
      errors.push(...reported)
    }

    for (const [site, expression] of classSites) {
      if (!expression) continue
      evaluate(
        site,
        collectLexicalClassBranches(
          expression,
          consumedConstDecls,
          new Set(),
          branchOptions,
        ),
      )
    }

    // Standalone strings can share sibling padding, but each owns its reason.
    for (const chunk of chunks) {
      if (
        !classPattern.test(chunk.text) ||
        hasAnyAncestorInSet(chunk, classSites) ||
        hasAnyAncestorInSet(chunk, consumedConstDecls)
      )
        continue
      evaluate(chunk, [
        { text: getEffectiveClassTextForChunk(chunk), sources: [chunk] },
      ])
    }
    return errors
  }

  return [
    ...checkAxis(
      OVERFLOW_Y_AUTO_CLASS_RE,
      OVERFLOW_Y_AUTO_COMMENT_RE,
      verticalOverflowError,
    ),
    ...checkAxis(
      OVERFLOW_X_AUTO_CLASS_RE,
      OVERFLOW_X_AUTO_COMMENT_RE,
      horizontalOverflowError,
    ),
  ]
}

export function validateBarAndIndicatorCssInvariants(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  const isBarOrIndicatorFile = ADR_0012_BAR_INDICATOR_FILES.has(relPosix)
  const isNavigationFile = NAVIGATION_SOURCE_RE.test(relPosix)
  if (!isBarOrIndicatorFile && !isNavigationFile) {
    return []
  }

  const pattern = isBarOrIndicatorFile
    ? ADR_0012_FORBIDDEN_CSS_RE
    : NAVIGATION_FORBIDDEN_TRANSITION_RE

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  for (const chunk of collectStringChunks(sourceFile)) {
    pattern.lastIndex = 0
    let match
    while ((match = pattern.exec(chunk.text)) !== null) {
      const token = match[0]
      const line = getLineNumber(sourceFile, chunk)
      errors.push(
        `[adr-0012-bar-css] Forbidden CSS token "${token}" in ${relPosix}:${line} — ADR-0012 requires explicit transition property lists (never transition-all) and true pixel width/height geometry (never scaleX/scaleY).`,
      )
    }
  }

  return errors
}

const GUARDED_MERGE_PROPS_ARIA_RE = /^aria-[a-z][a-z0-9-]*$/

function isGuardedMergePropsKey(name) {
  return (
    name === "style" ||
    name === "href" ||
    GUARDED_MERGE_PROPS_ARIA_RE.test(name)
  )
}

function isDefinitelyDefinedStyleExpr(rawExpr, seenIdentifiers = new Set()) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr) {
    return false
  }
  if (ts.isObjectLiteralExpression(expr)) {
    return true
  }
  if (ts.isConditionalExpression(expr)) {
    return (
      isDefinitelyDefinedStyleExpr(expr.whenTrue, seenIdentifiers) &&
      isDefinitelyDefinedStyleExpr(expr.whenFalse, seenIdentifiers)
    )
  }
  if (
    ts.isBinaryExpression(expr) &&
    expr.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken
  ) {
    return isDefinitelyDefinedStyleExpr(expr.right, seenIdentifiers)
  }
  if (
    ts.isIdentifier(expr) &&
    expr.text !== "undefined" &&
    !seenIdentifiers.has(expr)
  ) {
    const bindings = resolveLexicalBindings(expr.text, expr, {
      constOnly: true,
    })
    if (bindings.length === 0) {
      return false
    }
    const nextSeen = new Set(seenIdentifiers)
    nextSeen.add(expr)
    return bindings.every(({ initializer }) =>
      isDefinitelyDefinedStyleExpr(initializer, nextSeen),
    )
  }
  return false
}

const ALWAYS_DEFINED_BINARY_OPERATORS = new Set([
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.InKeyword,
  ts.SyntaxKind.InstanceOfKeyword,
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.MinusToken,
  ts.SyntaxKind.AsteriskToken,
  ts.SyntaxKind.SlashToken,
  ts.SyntaxKind.PercentToken,
])

function isDefinitelyDefinedScalarExpr(rawExpr, seenIdentifiers = new Set()) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr) {
    return false
  }
  if (
    ts.isStringLiteral(expr) ||
    ts.isNoSubstitutionTemplateLiteral(expr) ||
    ts.isTemplateExpression(expr) ||
    ts.isNumericLiteral(expr) ||
    expr.kind === ts.SyntaxKind.TrueKeyword ||
    expr.kind === ts.SyntaxKind.FalseKeyword
  ) {
    return true
  }
  if (
    ts.isPrefixUnaryExpression(expr) &&
    (expr.operator === ts.SyntaxKind.ExclamationToken ||
      expr.operator === ts.SyntaxKind.PlusToken ||
      expr.operator === ts.SyntaxKind.MinusToken)
  ) {
    return true
  }
  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (ALWAYS_DEFINED_BINARY_OPERATORS.has(op)) {
      return true
    }
    if (
      op === ts.SyntaxKind.QuestionQuestionToken ||
      op === ts.SyntaxKind.BarBarToken
    ) {
      return isDefinitelyDefinedScalarExpr(expr.right, seenIdentifiers)
    }
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      return (
        isDefinitelyDefinedScalarExpr(expr.left, seenIdentifiers) &&
        isDefinitelyDefinedScalarExpr(expr.right, seenIdentifiers)
      )
    }
    return false
  }
  if (ts.isConditionalExpression(expr)) {
    return (
      isDefinitelyDefinedScalarExpr(expr.whenTrue, seenIdentifiers) &&
      isDefinitelyDefinedScalarExpr(expr.whenFalse, seenIdentifiers)
    )
  }
  if (ts.isCallExpression(expr) && !expr.questionDotToken) {
    if (
      ts.isIdentifier(expr.expression) &&
      (expr.expression.text === "Boolean" || expr.expression.text === "String")
    ) {
      return true
    }
    if (
      ts.isPropertyAccessExpression(expr.expression) &&
      !expr.expression.questionDotToken &&
      ALWAYS_DEFINED_STRING_METHODS.has(expr.expression.name.text)
    ) {
      return true
    }
  }
  if (
    ts.isIdentifier(expr) &&
    expr.text !== "undefined" &&
    !seenIdentifiers.has(expr)
  ) {
    const bindings = resolveLexicalBindings(expr.text, expr, {
      constOnly: true,
    })
    if (bindings.length === 0) {
      return false
    }
    const nextSeen = new Set(seenIdentifiers)
    nextSeen.add(expr)
    return bindings.every(({ initializer }) =>
      isDefinitelyDefinedScalarExpr(initializer, nextSeen),
    )
  }
  return false
}

const ALWAYS_DEFINED_STRING_METHODS = new Set([
  "join",
  "trim",
  "toString",
  "toLowerCase",
  "toUpperCase",
])

function isUndefinedOrNullLiteral(rawExpr) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr) {
    return false
  }
  return (
    expr.kind === ts.SyntaxKind.NullKeyword ||
    (ts.isIdentifier(expr) && expr.text === "undefined")
  )
}

function extractTypeofTargetName(rawExpr) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (expr && ts.isTypeOfExpression(expr)) {
    const operand = unwrapTypeExpressions(expr.expression)
    if (operand && ts.isIdentifier(operand)) {
      return operand.text
    }
  }
  return null
}

function collectDefinedGuardedIdentifiers(
  rawCond,
  branchIsTruthy,
  out = new Set(),
) {
  const cond = unwrapTypeExpressions(rawCond)
  if (!cond) {
    return out
  }
  if (
    ts.isPrefixUnaryExpression(cond) &&
    cond.operator === ts.SyntaxKind.ExclamationToken
  ) {
    return collectDefinedGuardedIdentifiers(cond.operand, !branchIsTruthy, out)
  }
  if (ts.isIdentifier(cond)) {
    if (branchIsTruthy && cond.text !== "undefined") {
      out.add(cond.text)
    }
    return out
  }
  if (ts.isBinaryExpression(cond)) {
    const op = cond.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken && branchIsTruthy) {
      collectDefinedGuardedIdentifiers(cond.left, true, out)
      collectDefinedGuardedIdentifiers(cond.right, true, out)
      return out
    }
    if (op === ts.SyntaxKind.BarBarToken && !branchIsTruthy) {
      collectDefinedGuardedIdentifiers(cond.left, false, out)
      collectDefinedGuardedIdentifiers(cond.right, false, out)
      return out
    }
    const isNotEq =
      op === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
      op === ts.SyntaxKind.ExclamationEqualsToken
    const isEq =
      op === ts.SyntaxKind.EqualsEqualsEqualsToken ||
      op === ts.SyntaxKind.EqualsEqualsToken
    if ((isNotEq && branchIsTruthy) || (isEq && !branchIsTruthy)) {
      const left = unwrapTypeExpressions(cond.left)
      const right = unwrapTypeExpressions(cond.right)
      if (left && ts.isIdentifier(left) && isUndefinedOrNullLiteral(right)) {
        out.add(left.text)
      } else if (
        right &&
        ts.isIdentifier(right) &&
        isUndefinedOrNullLiteral(left)
      ) {
        out.add(right.text)
      } else {
        const leftTypeof = extractTypeofTargetName(left)
        const rightTypeof = extractTypeofTargetName(right)
        if (
          leftTypeof !== null &&
          right &&
          ts.isStringLiteral(right) &&
          right.text === "undefined"
        ) {
          out.add(leftTypeof)
        } else if (
          rightTypeof !== null &&
          left &&
          ts.isStringLiteral(left) &&
          left.text === "undefined"
        ) {
          out.add(rightTypeof)
        }
      }
    }
  }
  return out
}

function isGuardedByCondition(rawExpr, guardedIdentifiers) {
  const expr = unwrapTypeExpressions(rawExpr)
  return Boolean(
    expr && ts.isIdentifier(expr) && guardedIdentifiers.has(expr.text),
  )
}

function collectMergePropsImportBindings(sourceFile) {
  const mergePropsNames = new Set(["mergeProps"])
  const mergePropsNNames = new Set(["mergePropsN"])
  const mergePropsNamespaces = new Set()

  for (const stmt of sourceFile.statements) {
    if (
      !ts.isImportDeclaration(stmt) ||
      !ts.isStringLiteralLike(stmt.moduleSpecifier) ||
      stmt.moduleSpecifier.text !== "@base-ui/react/merge-props"
    ) {
      continue
    }
    const clause = stmt.importClause
    if (!clause || clause.isTypeOnly || !clause.namedBindings) {
      continue
    }
    if (ts.isNamespaceImport(clause.namedBindings)) {
      mergePropsNamespaces.add(clause.namedBindings.name.text)
    } else if (ts.isNamedImports(clause.namedBindings)) {
      for (const spec of clause.namedBindings.elements) {
        if (spec.isTypeOnly) {
          continue
        }
        const importedName = spec.propertyName
          ? spec.propertyName.text
          : spec.name.text
        if (importedName === "mergeProps") {
          mergePropsNames.add(spec.name.text)
        } else if (importedName === "mergePropsN") {
          mergePropsNNames.add(spec.name.text)
        }
      }
    }
  }

  return { mergePropsNames, mergePropsNNames, mergePropsNamespaces }
}

function classifyMergePropsCallee(rawCallee, bindings) {
  const callee = unwrapTypeExpressions(rawCallee)
  if (!callee) {
    return null
  }
  if (ts.isIdentifier(callee)) {
    if (isIdentifierShadowed(callee.text, callee, { ignoreImports: true })) {
      return null
    }
    if (bindings.mergePropsNames.has(callee.text)) {
      return "mergeProps"
    }
    if (bindings.mergePropsNNames.has(callee.text)) {
      return "mergePropsN"
    }
    return null
  }
  if (ts.isPropertyAccessExpression(callee)) {
    const obj = unwrapTypeExpressions(callee.expression)
    if (
      obj &&
      ts.isIdentifier(obj) &&
      bindings.mergePropsNamespaces.has(obj.text) &&
      !isIdentifierShadowed(obj.text, obj, { ignoreImports: true })
    ) {
      if (callee.name.text === "mergeProps") {
        return "mergeProps"
      }
      if (callee.name.text === "mergePropsN") {
        return "mergePropsN"
      }
    }
    return null
  }
  if (ts.isElementAccessExpression(callee)) {
    const obj = unwrapTypeExpressions(callee.expression)
    const prop = resolveStaticKeyExpr(callee.argumentExpression)
    if (
      obj &&
      ts.isIdentifier(obj) &&
      bindings.mergePropsNamespaces.has(obj.text) &&
      !isIdentifierShadowed(obj.text, obj, { ignoreImports: true }) &&
      (prop === "mergeProps" || prop === "mergePropsN")
    ) {
      return prop
    }
  }
  return null
}

export function validateNoMergePropsUndefinedKeys(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!isRegistryPath(relPosix)) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const bindings = collectMergePropsImportBindings(sourceFile)
  const reportedProps = new Set()
  const errors = []

  function inspectMergePropsObject(
    objLiteral,
    guardedIdentifiers,
    seenIdentifiers,
  ) {
    for (const prop of objLiteral.properties) {
      if (ts.isSpreadAssignment(prop)) {
        inspectMergePropsExpr(
          prop.expression,
          guardedIdentifiers,
          seenIdentifiers,
        )
        continue
      }
      if (ts.isShorthandPropertyAssignment(prop)) {
        const keyName = prop.name.text
        if (!isGuardedMergePropsKey(keyName) || reportedProps.has(prop)) {
          continue
        }
        const isSafe =
          guardedIdentifiers.has(keyName) ||
          (keyName === "style"
            ? isDefinitelyDefinedStyleExpr(prop.name)
            : isDefinitelyDefinedScalarExpr(prop.name))
        if (!isSafe) {
          reportedProps.add(prop)
          const line = getLineNumber(sourceFile, prop)
          errors.push(
            `[no-merge-props-undefined-keys] Bare shorthand "${keyName}" in mergeProps(...) argument at ${relPosix}:${line} may emit { "${keyName}": undefined } and clobber inner render props — guard with ...(${keyName} !== undefined ? { ${keyName} } : {}).`,
          )
        }
        continue
      }
      if (ts.isPropertyAssignment(prop)) {
        const keyName = resolveLexicalPropertyName(prop.name)
        if (
          keyName === null ||
          !isGuardedMergePropsKey(keyName) ||
          reportedProps.has(prop)
        ) {
          continue
        }
        const isSafe =
          isGuardedByCondition(prop.initializer, guardedIdentifiers) ||
          (keyName === "style"
            ? isDefinitelyDefinedStyleExpr(prop.initializer)
            : isDefinitelyDefinedScalarExpr(prop.initializer))
        if (!isSafe) {
          reportedProps.add(prop)
          const line = getLineNumber(sourceFile, prop)
          errors.push(
            `[no-merge-props-undefined-keys] Unconditional "${keyName}" key in mergeProps(...) argument at ${relPosix}:${line} may emit { "${keyName}": undefined } and wipe inner render props — guard with ...(value !== undefined ? { "${keyName}": value } : {}).`,
          )
        }
      }
    }
  }

  function inspectMergePropsExpr(
    rawExpr,
    guardedIdentifiers = new Set(),
    seenIdentifiers = new Set(),
  ) {
    const expr = unwrapTypeExpressions(rawExpr)
    if (!expr) {
      return
    }
    if (ts.isObjectLiteralExpression(expr)) {
      inspectMergePropsObject(expr, guardedIdentifiers, seenIdentifiers)
      return
    }
    if (ts.isConditionalExpression(expr)) {
      const trueGuards = collectDefinedGuardedIdentifiers(
        expr.condition,
        true,
        new Set(guardedIdentifiers),
      )
      const falseGuards = collectDefinedGuardedIdentifiers(
        expr.condition,
        false,
        new Set(guardedIdentifiers),
      )
      inspectMergePropsExpr(expr.whenTrue, trueGuards, seenIdentifiers)
      inspectMergePropsExpr(expr.whenFalse, falseGuards, seenIdentifiers)
      return
    }
    if (ts.isBinaryExpression(expr)) {
      const op = expr.operatorToken.kind
      if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
        const rightGuards = collectDefinedGuardedIdentifiers(
          expr.left,
          true,
          new Set(guardedIdentifiers),
        )
        inspectMergePropsExpr(expr.right, rightGuards, seenIdentifiers)
        return
      }
      if (
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.QuestionQuestionToken
      ) {
        inspectMergePropsExpr(expr.left, guardedIdentifiers, seenIdentifiers)
        inspectMergePropsExpr(expr.right, guardedIdentifiers, seenIdentifiers)
        return
      }
    }
    if (ts.isIdentifier(expr) && !seenIdentifiers.has(expr)) {
      const nextSeen = new Set(seenIdentifiers)
      nextSeen.add(expr)
      for (const { initializer } of resolveLexicalBindings(expr.text, expr)) {
        inspectMergePropsExpr(initializer, guardedIdentifiers, nextSeen)
      }
    }
  }

  function visit(node) {
    if (ts.isCallExpression(node)) {
      const kind = classifyMergePropsCallee(node.expression, bindings)
      if (kind === "mergeProps") {
        for (const arg of node.arguments) {
          inspectMergePropsExpr(arg)
        }
      } else if (kind === "mergePropsN" && node.arguments.length > 0) {
        const firstArg = unwrapTypeExpressions(node.arguments[0])
        if (ts.isArrayLiteralExpression(firstArg)) {
          for (const elem of firstArg.elements) {
            inspectMergePropsExpr(elem)
          }
        } else if (ts.isIdentifier(firstArg)) {
          for (const { initializer } of resolveLexicalBindings(
            firstArg.text,
            firstArg,
          )) {
            const unwrappedInit = unwrapTypeExpressions(initializer)
            if (ts.isArrayLiteralExpression(unwrappedInit)) {
              for (const elem of unwrappedInit.elements) {
                inspectMergePropsExpr(elem)
              }
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}

function isInsetPaddingBottomToken(token) {
  const match = INSET_PADDING_BOTTOM_TOKEN_RE.exec(token)
  if (!match) {
    return false
  }
  const value = match[1] ?? match[2] ?? ""
  return PICKER_INSET_VALUE_RE.test(value)
}

export function validatePickerZoneNoInsetOverride(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!isRegistryUiPath(relPosix)) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []
  const reportedSiteTokens = new Set()

  function inspectClassExpr(expr, reportNode, contextLabel) {
    for (const { text } of collectLexicalClassTextNodes(expr)) {
      for (const token of text.split(/\s+/)) {
        if (token.length === 0 || !isInsetPaddingBottomToken(token)) {
          continue
        }
        const siteKey = `${reportNode.pos}:${token}`
        if (reportedSiteTokens.has(siteKey)) {
          continue
        }
        reportedSiteTokens.add(siteKey)
        const line = getLineNumber(sourceFile, reportNode)
        errors.push(
          `[picker-zone-no-inset-override] Forbidden bottom inset override "${token}" on ${contextLabel} in ${relPosix}:${line} — overlay shells own bottom safe-area and --drawer-keyboard-inset padding so inner picker zones retain design padding and cn() cascade precedence.`,
        )
      }
    }
  }

  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      PICKER_ZONE_CLASS_CONST_RE.test(node.name.text) &&
      node.initializer
    ) {
      inspectClassExpr(node.initializer, node, `constant ${node.name.text}`)
    } else if (
      ts.isJsxOpeningElement(node) ||
      ts.isJsxSelfClosingElement(node)
    ) {
      const tagName = node.tagName.getText(sourceFile)
      let isPickerZone =
        PICKER_ZONE_TAG_NAMES.has(tagName) ||
        PICKER_FOOTER_OR_LIST_TAG_RE.test(tagName)
      const classSources = []

      for (const attr of node.attributes.properties) {
        if (ts.isJsxAttribute(attr)) {
          const attrName = attr.name.getText(sourceFile)
          if (attrName === "data-picker-zone") {
            isPickerZone = true
          } else if (attrName === "className" && attr.initializer) {
            if (ts.isStringLiteral(attr.initializer)) {
              classSources.push({ expr: attr.initializer, reportNode: attr })
            } else if (
              ts.isJsxExpression(attr.initializer) &&
              attr.initializer.expression
            ) {
              classSources.push({
                expr: attr.initializer.expression,
                reportNode: attr,
              })
            }
          }
        } else if (ts.isJsxSpreadAttribute(attr)) {
          for (const spreadObj of collectSpreadObjects(attr.expression)) {
            for (const prop of spreadObj.properties) {
              if (ts.isShorthandPropertyAssignment(prop)) {
                if (prop.name.text === "className") {
                  classSources.push({ expr: prop.name, reportNode: attr })
                }
              } else if (ts.isPropertyAssignment(prop)) {
                const propName = resolveLexicalPropertyName(prop.name)
                if (propName === "data-picker-zone") {
                  isPickerZone = true
                } else if (propName === "className") {
                  classSources.push({
                    expr: prop.initializer,
                    reportNode: attr,
                  })
                }
              }
            }
          }
        }
      }

      if (isPickerZone) {
        const label = `picker zone <${tagName}>`
        for (const { expr, reportNode } of classSources) {
          inspectClassExpr(expr, reportNode, label)
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return errors
}
