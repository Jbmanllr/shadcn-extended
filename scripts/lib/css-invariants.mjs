import fs from "node:fs"
import path from "node:path"
import ts from "typescript"

import {
  bindingPatternContainsIdentifier,
  collectReturnExpressions,
  collectStringChunks,
  extractStaticTemplateText,
  getEffectiveClassTextForChunk,
  getLineNumber,
  getStaticPropertyName,
  hasDocumentedOverflowReason,
  hasHorizontalPadding,
  parseWithParents,
  unwrapParens,
  unwrapTypeExpressions,
} from "./css-invariants-ast.mjs"
import { ROOT_DIR, toPosixPath } from "./registry-scan.mjs"

export { validateOverflowXAutoClearance } from "./css-invariants-overflow-x.mjs"

const OVERLAY_SHELL_TAG_EXCLUSIONS = new Set([
  "NavbarContent",
  "ResponsiveSelectItemContent",
])

const STOCK_OVERLAY_SHELL_TAG_RE =
  /(?:Drawer|Sheet|Dialog|AlertDialog|Popover|HoverCard|DropdownMenu|ContextMenu|Menubar|NavigationMenu|Tooltip|Select)(?:Sub)?Content$/

const AUTHORED_OVERLAY_SHELL_TAG_RE =
  /^(?:(?:Responsive|ActionSheet|HybridTooltip|FacetedFilter|TimePicker|TimeRangePicker|DateTimePicker|PickerShell)\w*(?:Content|Shell)|PickerShell)$/

const VERTICAL_SEPARATOR_TAG_NAMES = new Set([
  "Separator",
  "SeparatorPrimitive",
  "NavbarSeparator",
])

const ADR_0012_FORBIDDEN_CSS_RE = /\b(?:transition-all|scaleX|scaleY)\b/g
const NAVIGATION_FORBIDDEN_TRANSITION_RE = /\btransition-all\b/g
const NAVIGATION_SOURCE_RE = /^registry\/base\/(?:ui|lib|hooks)\/navigation\//

const BASE_UI_DATA_SELECTED_VARIANT_RE =
  /(?:^|[\s:])((?:(?:group|peer|in|has)-)?(?:not-)?data-selected(?:\/[^\s:]+)?):/g

const FIXED_HEIGHT_CLASS_RE =
  /(?:^|[\s:])h-(?:\d+(?:\.\d+)?|\[[^\]]+\])(?=$|\s)/

const VERTICAL_SEPARATOR_CENTER_RE =
  /(?:^|\s)(?:data-vertical:self-center|(?:data-vertical:)?my-auto)(?=$|\s)/

const OVERFLOW_Y_AUTO_CLASS_RE =
  /(?:^|[\s:])(overflow-y-auto|overflow-y-scroll|overflow-auto)(?=$|\s)/

const OVERFLOW_Y_AUTO_COMMENT_RE = /\/\/\s*overflow-y-auto:\s*\S+/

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

const REQUIRED_PICKER_INSET_CSS_TOKEN =
  "[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]"

const FORBIDDEN_PICKER_INNER_PB_ZERO_RE = /(?:^|\s)((?:[^\s]*:)?pb-0)(?=$|\s)/g

const PICKER_ZONE_CLASS_CONST_RE = /^PICKER_\w*CLASS$/
const PICKER_FRAME_CLASS_CONST_RE = /^PICKER_FRAME(?:_|$)/
const PICKER_ZONE_TAG_NAMES = new Set([
  "ResponsivePickerHeader",
  "ResponsivePickerScrollBody",
  "ResponsivePickerFooter",
  "SelectionCommitFooter",
  "PickerFooter",
])
const PICKER_FOOTER_OR_LIST_TAG_RE =
  /^(?:(?:Responsive(?:Command|Combobox|Filters|Select|FacetedFilter|DatePicker|DateRangePicker)|FacetedFilter|DatePicker)\w*Footer|\w*(?:DateTime|Time)\w*Footer|\w*List)$/
const INSET_PADDING_BOTTOM_TOKEN_RE = /(?:^|:)pb-(?:\[([^\]]+)\]|\(([^)]+)\))$/
const PICKER_INSET_VALUE_RE =
  /(?:safe-area-inset-bottom|--drawer-keyboard-inset|--picker-bottom-inset)/
const PICKER_FRAME_GROUP_PB_RE = /\/picker-frame:pb-(?:\[|\()/

const ADR_0012_BAR_INDICATOR_MANIFESTS = [
  "registry/base/ui/navigation/navbar.manifest.json",
  "registry/base/hooks/use-nav-indicator.manifest.json",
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

function resolveConstInitializersInScope(identifierName, fromNode) {
  const results = []
  let scope = fromNode?.parent
  while (scope) {
    if (
      ts.isBlock(scope) ||
      ts.isSourceFile(scope) ||
      ts.isModuleBlock(scope) ||
      ts.isCaseClause(scope) ||
      ts.isDefaultClause(scope)
    ) {
      for (const stmt of scope.statements) {
        if (
          ts.isVariableStatement(stmt) &&
          (stmt.declarationList.flags & ts.NodeFlags.Const) !== 0
        ) {
          for (const decl of stmt.declarationList.declarations) {
            if (
              ts.isIdentifier(decl.name) &&
              decl.name.text === identifierName &&
              decl.initializer
            ) {
              results.push(decl.initializer)
            }
          }
        }
      }
      if (results.length > 0) {
        return results
      }
    }
    scope = scope.parent
  }
  return results
}

function collectClassBranches(rawExpr, visited = new Set()) {
  const expr = unwrapParens(rawExpr)
  if (!expr || visited.has(expr)) {
    return []
  }

  const staticText = extractStaticTemplateText(expr)
  if (staticText !== null) {
    return [staticText]
  }

  if (ts.isIdentifier(expr)) {
    const initializers = resolveConstInitializersInScope(expr.text, expr)
    if (initializers.length === 0) {
      return []
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const branches = []
    for (const init of initializers) {
      branches.push(...collectClassBranches(init, nextVisited))
    }
    return branches
  }

  if (ts.isArrowFunction(expr)) {
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    if (!ts.isBlock(expr.body)) {
      return collectClassBranches(expr.body, nextVisited)
    }
    const branches = []
    for (const retExpr of collectReturnExpressions(expr.body)) {
      branches.push(...collectClassBranches(retExpr, nextVisited))
    }
    return branches
  }

  if (ts.isConditionalExpression(expr)) {
    return [
      ...collectClassBranches(expr.whenTrue, visited),
      ...collectClassBranches(expr.whenFalse, visited),
    ]
  }

  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      return collectClassBranches(expr.right, visited)
    }
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken
    ) {
      return [
        ...collectClassBranches(expr.left, visited),
        ...collectClassBranches(expr.right, visited),
      ]
    }
    return []
  }

  if (ts.isCallExpression(expr)) {
    const unconditional = []
    const conditionalGroups = []
    for (const arg of expr.arguments) {
      const branches = collectClassBranches(arg, visited)
      if (branches.length === 1) {
        unconditional.push(branches[0])
      } else if (branches.length > 1) {
        conditionalGroups.push(branches)
      }
    }
    const base = unconditional.join(" ")
    if (conditionalGroups.length === 0) {
      return base.length > 0 ? [base] : []
    }
    const combined = []
    for (const group of conditionalGroups) {
      for (const branch of group) {
        combined.push(base.length > 0 ? `${base} ${branch}` : branch)
      }
    }
    return combined
  }

  return []
}

export function validateNoBaseUiDataSelectedVariant(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (
    (!relPosix.startsWith("registry/base/ui/") &&
      !relPosix.startsWith("registry/base/lib/") &&
      !relPosix.startsWith("dev/")) ||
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
                getStaticPropertyName(prop.name) === "className"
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
  if (!relPosix.startsWith("registry/base/") && !relPosix.startsWith("dev/")) {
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
                  getStaticPropertyName(prop.name) === "data-slot"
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

export function validateVerticalSeparatorAlignment(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!relPosix.startsWith("registry/base/") && !relPosix.startsWith("dev/")) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tagName = node.tagName.getText(sourceFile)
      if (VERTICAL_SEPARATOR_TAG_NAMES.has(tagName)) {
        let orientationAttr = null
        let classNameAttr = null
        for (const attr of node.attributes.properties) {
          if (!ts.isJsxAttribute(attr)) {
            continue
          }
          const attrName = attr.name.getText(sourceFile)
          if (attrName === "orientation") {
            orientationAttr = attr
          } else if (attrName === "className") {
            classNameAttr = attr
          }
        }

        if (orientationAttr && classNameAttr && classNameAttr.initializer) {
          let isStaticallyHorizontal = false
          if (orientationAttr.initializer) {
            if (
              ts.isStringLiteral(orientationAttr.initializer) &&
              orientationAttr.initializer.text === "horizontal"
            ) {
              isStaticallyHorizontal = true
            } else if (
              ts.isJsxExpression(orientationAttr.initializer) &&
              orientationAttr.initializer.expression
            ) {
              const staticOrientation = extractStaticTemplateText(
                unwrapParens(orientationAttr.initializer.expression),
              )
              if (staticOrientation === "horizontal") {
                isStaticallyHorizontal = true
              }
            }
          }

          if (!isStaticallyHorizontal) {
            let branches = []
            if (ts.isStringLiteral(classNameAttr.initializer)) {
              branches = [classNameAttr.initializer.text]
            } else if (
              ts.isJsxExpression(classNameAttr.initializer) &&
              classNameAttr.initializer.expression
            ) {
              branches = collectClassBranches(
                classNameAttr.initializer.expression,
              )
            }

            const hasUnalignedFixedHeight = branches.some(
              (branch) =>
                FIXED_HEIGHT_CLASS_RE.test(branch) &&
                !VERTICAL_SEPARATOR_CENTER_RE.test(branch),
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
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}

export function validateOverflowYAutoHorizontalClearance(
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

  for (const chunk of collectStringChunks(sourceFile)) {
    const overflowMatch = OVERFLOW_Y_AUTO_CLASS_RE.exec(chunk.text)
    if (!overflowMatch) {
      continue
    }

    const effectiveClassText = getEffectiveClassTextForChunk(chunk)
    if (hasHorizontalPadding(effectiveClassText)) {
      continue
    }

    if (
      hasDocumentedOverflowReason(
        chunk,
        sourceFile,
        lines,
        OVERFLOW_Y_AUTO_COMMENT_RE,
      )
    ) {
      continue
    }

    const matchedClass = overflowMatch[1]
    const line = getLineNumber(sourceFile, chunk)
    errors.push(
      `[overflow-y-auto-horizontal-clearance] "${matchedClass}" without horizontal padding (px-* / p-*) in ${relPosix}:${line} clips descendant focus rings — add horizontal clearance (e.g. "-mx-4 px-4" or "p-1") or document caller/child padding ownership with a "// overflow-y-auto: <reason>" comment.`,
    )
  }

  return errors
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

export function validateNoStaticJsxInspection(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!relPosix.startsWith("registry/base/ui/")) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  function visit(node) {
    if (
      ts.isImportDeclaration(node) &&
      node.importClause?.namedBindings &&
      ts.isNamedImports(node.importClause.namedBindings)
    ) {
      const moduleSpec = ts.isStringLiteralLike(node.moduleSpecifier)
        ? node.moduleSpecifier.text
        : ""
      for (const spec of node.importClause.namedBindings.elements) {
        const importedName = spec.propertyName?.text ?? spec.name.text
        if (FORBIDDEN_STATIC_JSX_HELPERS.has(importedName)) {
          const line = getLineNumber(sourceFile, spec)
          errors.push(
            `[no-static-jsx-inspection] Forbidden static JSX inspection import "${importedName}" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
          )
        } else if (moduleSpec === "react" && importedName === "Children") {
          const line = getLineNumber(sourceFile, spec)
          errors.push(
            `[no-static-jsx-inspection] Forbidden React.Children import in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
          )
        }
      }
    } else if (ts.isCallExpression(node)) {
      const expr = unwrapParens(node.expression)
      if (
        ts.isIdentifier(expr) &&
        FORBIDDEN_STATIC_JSX_HELPERS.has(expr.text)
      ) {
        const line = getLineNumber(sourceFile, node)
        errors.push(
          `[no-static-jsx-inspection] Forbidden static JSX inspection call "${expr.text}()" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
        )
      } else if (ts.isPropertyAccessExpression(expr)) {
        const memberName = expr.name.text
        if (FORBIDDEN_STATIC_JSX_HELPERS.has(memberName)) {
          const line = getLineNumber(sourceFile, node)
          errors.push(
            `[no-static-jsx-inspection] Forbidden static JSX inspection call "${memberName}()" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
          )
        } else if (FORBIDDEN_CHILDREN_METHODS.has(memberName)) {
          const receiver = unwrapParens(expr.expression)
          const isChildrenReceiver =
            (ts.isIdentifier(receiver) && receiver.text === "Children") ||
            (ts.isPropertyAccessExpression(receiver) &&
              receiver.name.text === "Children")
          if (isChildrenReceiver) {
            const line = getLineNumber(sourceFile, node)
            errors.push(
              `[no-static-jsx-inspection] Forbidden static JSX inspection call "Children.${memberName}()" in ${relPosix}:${line} — coordinate compound components through context or registration instead.`,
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

function findNamedFunctionNode(sourceFile, name) {
  let found = null
  function visit(node) {
    if (found) {
      return
    }
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) {
      found = node
      return
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === name &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) ||
        ts.isFunctionExpression(node.initializer))
    ) {
      found = node.initializer
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return found
}

function hasDescendantJsxTag(rootNode, targetTagName, sourceFile) {
  let found = false
  const visitedInits = new Set()

  function visitJsxNode(node) {
    if (found || !node) {
      return
    }
    if (ts.isJsxSelfClosingElement(node)) {
      if (node.tagName.getText(sourceFile) === targetTagName) {
        found = true
      }
      return
    }
    if (ts.isJsxElement(node)) {
      if (node.openingElement.tagName.getText(sourceFile) === targetTagName) {
        found = true
        return
      }
      for (const child of node.children) {
        visitJsxNode(child)
        if (found) {
          return
        }
      }
      return
    }
    if (ts.isJsxFragment(node)) {
      for (const child of node.children) {
        visitJsxNode(child)
        if (found) {
          return
        }
      }
      return
    }
    if (ts.isJsxExpression(node) && node.expression) {
      visitChildExpression(node.expression)
    }
  }

  function visitChildExpression(rawExpr) {
    if (found) {
      return
    }
    const expr = unwrapParens(rawExpr)
    if (!expr) {
      return
    }
    if (
      ts.isJsxElement(expr) ||
      ts.isJsxSelfClosingElement(expr) ||
      ts.isJsxFragment(expr)
    ) {
      visitJsxNode(expr)
      return
    }
    if (ts.isIdentifier(expr)) {
      for (const init of resolveConstInitializersInScope(expr.text, expr)) {
        if (!visitedInits.has(init)) {
          visitedInits.add(init)
          visitChildExpression(init)
          if (found) {
            return
          }
        }
      }
      return
    }
    if (ts.isConditionalExpression(expr)) {
      visitChildExpression(expr.whenTrue)
      visitChildExpression(expr.whenFalse)
      return
    }
    if (ts.isBinaryExpression(expr)) {
      visitChildExpression(expr.left)
      visitChildExpression(expr.right)
      return
    }
    if (ts.isArrayLiteralExpression(expr)) {
      for (const elem of expr.elements) {
        visitChildExpression(elem)
        if (found) {
          return
        }
      }
    }
  }

  for (const child of rootNode.children ?? []) {
    visitJsxNode(child)
    if (found) {
      break
    }
  }
  return found
}

export function validateSingleInsetPaddingOwner(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!relPosix.startsWith("registry/base/ui/")) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  if (relPosix === "registry/base/ui/foundation/responsive-overlay.tsx") {
    for (const shellName of [
      "ResponsiveDrawerContentShell",
      "ResponsiveSheetContentShell",
    ]) {
      const shellNode = findNamedFunctionNode(sourceFile, shellName)
      const hasInsetGate =
        shellNode !== null &&
        collectStringChunks(shellNode).some((chunk) =>
          chunk.text.includes(REQUIRED_PICKER_INSET_CSS_TOKEN),
        )
      if (!hasInsetGate) {
        errors.push(
          `[single-inset-padding-owner] ${shellName} in ${relPosix} must preserve "${REQUIRED_PICKER_INSET_CSS_TOKEN}" so ResponsivePickerFrame remains the single bottom inset owner.`,
        )
      }
    }
  }

  function visit(node) {
    if (ts.isJsxElement(node)) {
      const tagName = node.openingElement.tagName.getText(sourceFile)
      if (
        isOverlayShellTagName(tagName) &&
        hasDescendantJsxTag(node, "ResponsivePickerFrame", sourceFile)
      ) {
        for (const attr of node.openingElement.attributes.properties) {
          if (
            !ts.isJsxAttribute(attr) ||
            attr.name.getText(sourceFile) !== "innerClassName" ||
            !attr.initializer
          ) {
            continue
          }
          for (const chunk of collectStringChunks(attr.initializer)) {
            FORBIDDEN_PICKER_INNER_PB_ZERO_RE.lastIndex = 0
            let match
            while (
              (match = FORBIDDEN_PICKER_INNER_PB_ZERO_RE.exec(chunk.text)) !==
              null
            ) {
              const token = match[1]
              const line = getLineNumber(sourceFile, chunk)
              errors.push(
                `[single-inset-padding-owner] Forbidden "${token}" in innerClassName on <${tagName}> wrapping <ResponsivePickerFrame> in ${relPosix}:${line} — overlay shells zero bottom inset automatically via CSS :has([data-responsive-picker-frame]).`,
              )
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

export function validateNoDirectMatchMedia(source, relPath, parsedSourceFile) {
  const relPosix = toPosixPath(relPath)
  if (
    !relPosix.startsWith("registry/base/") ||
    path.posix.basename(relPosix) === "media-query-store.ts"
  ) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  function visit(node) {
    if (ts.isCallExpression(node)) {
      const expr = unwrapParens(node.expression)
      if (
        ts.isPropertyAccessExpression(expr) &&
        expr.name.text === "matchMedia"
      ) {
        const target = unwrapParens(expr.expression)
        if (
          ts.isIdentifier(target) &&
          (target.text === "window" || target.text === "globalThis")
        ) {
          const line = getLineNumber(sourceFile, node)
          errors.push(
            `[no-direct-match-media] Direct "${target.text}.matchMedia()" call is forbidden in ${relPosix}:${line} — subscribe through "@/lib/media-query-store" instead.`,
          )
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}

export function validateNoAsNever(source, relPath, parsedSourceFile) {
  const relPosix = toPosixPath(relPath)
  if (!relPosix.startsWith("registry/base/")) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  function visit(node) {
    if (
      ts.isAsExpression(node) &&
      node.type.kind === ts.SyntaxKind.NeverKeyword
    ) {
      const line = getLineNumber(sourceFile, node)
      errors.push(
        `[no-as-never] Forbidden "as never" type cast in ${relPosix}:${line} — model the interface or narrow safely without bypassing type checking.`,
      )
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}

function isStaticTestIdPropertyName(nameNode) {
  if (
    ts.isStringLiteral(nameNode) ||
    ts.isNoSubstitutionTemplateLiteral(nameNode)
  ) {
    return nameNode.text === "data-testid"
  }
  if (ts.isComputedPropertyName(nameNode)) {
    const inner = unwrapParens(nameNode.expression)
    return (
      (ts.isStringLiteral(inner) ||
        ts.isNoSubstitutionTemplateLiteral(inner)) &&
      inner.text === "data-testid"
    )
  }
  return false
}

export function validateNoTestId(source, relPath, parsedSourceFile) {
  const relPosix = toPosixPath(relPath)
  if (!relPosix.startsWith("registry/base/")) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  function visit(node) {
    if (
      (ts.isJsxAttribute(node) &&
        node.name.getText(sourceFile) === "data-testid") ||
      (ts.isPropertyAssignment(node) && isStaticTestIdPropertyName(node.name))
    ) {
      const line = getLineNumber(sourceFile, node)
      errors.push(
        `[no-testid] Forbidden "data-testid" attribute in shipped registry source ${relPosix}:${line} — query semantic ARIA roles/labels/text in tests instead of shipping test seams.`,
      )
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return errors
}

function extractConstStringInitializer(sourceFile, varName) {
  let value = null
  function visit(node) {
    if (value !== null) {
      return
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === varName &&
      node.initializer
    ) {
      const init = unwrapParens(node.initializer)
      if (
        ts.isStringLiteral(init) ||
        ts.isNoSubstitutionTemplateLiteral(init)
      ) {
        value = init.text
      }
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return value
}

function extractJsxElementStaticClass(rootNode, tagName, sourceFile) {
  let literal = null
  function visit(node) {
    if (literal !== null) {
      return
    }
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      node.tagName.getText(sourceFile) === tagName
    ) {
      for (const attr of node.attributes.properties) {
        if (
          !ts.isJsxAttribute(attr) ||
          attr.name.getText(sourceFile) !== "className" ||
          !attr.initializer
        ) {
          continue
        }
        if (ts.isStringLiteral(attr.initializer)) {
          literal = attr.initializer.text
          return
        }
        if (
          ts.isJsxExpression(attr.initializer) &&
          attr.initializer.expression
        ) {
          const expr = unwrapParens(attr.initializer.expression)
          if (
            ts.isStringLiteral(expr) ||
            ts.isNoSubstitutionTemplateLiteral(expr)
          ) {
            literal = expr.text
            return
          }
          if (
            ts.isCallExpression(expr) &&
            ts.isIdentifier(expr.expression) &&
            expr.expression.text === "cn" &&
            expr.arguments.length > 0
          ) {
            const firstArg = unwrapParens(expr.arguments[0])
            if (
              ts.isStringLiteral(firstArg) ||
              ts.isNoSubstitutionTemplateLiteral(firstArg)
            ) {
              literal = firstArg.text
              return
            }
          }
        }
      }
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(rootNode)
  return literal
}

export function validateActionSheetRowClassSync(
  coreSource,
  sheetSource,
  {
    corePath = "registry/base/ui/foundation/responsive-action-sheet-core.tsx",
    sheetPath = "registry/base/ui/foundation/responsive-action-sheet.tsx",
  } = {},
) {
  const coreFile = parseWithParents(coreSource, toPosixPath(corePath))
  const sheetFile = parseWithParents(sheetSource, toPosixPath(sheetPath))

  const coreClass = extractConstStringInitializer(
    coreFile,
    "ACTION_SHEET_ROW_BASE_CLASS",
  )
  if (coreClass === null) {
    return [
      `[action-sheet-row-class-sync] Could not extract static string literal ACTION_SHEET_ROW_BASE_CLASS from ${corePath}.`,
    ]
  }

  const subTriggerNode = findNamedFunctionNode(
    sheetFile,
    "ActionSheetSubTrigger",
  )
  if (subTriggerNode === null) {
    return [
      `[action-sheet-row-class-sync] Could not find ActionSheetSubTrigger in ${sheetPath}.`,
    ]
  }

  const triggerClass = extractJsxElementStaticClass(
    subTriggerNode,
    "DrawerTrigger",
    sheetFile,
  )
  if (triggerClass === null) {
    return [
      `[action-sheet-row-class-sync] Could not extract static className literal on <DrawerTrigger> in ActionSheetSubTrigger (${sheetPath}).`,
    ]
  }

  if (triggerClass !== coreClass) {
    return [
      `[action-sheet-row-class-sync] <DrawerTrigger> static className literal in ActionSheetSubTrigger (${sheetPath}) drifted from ACTION_SHEET_ROW_BASE_CLASS (${corePath}). Keep them verbatim identical.`,
    ]
  }

  return []
}

const NON_MODAL_SHEET_ALLOWED_EXTRA_TOKENS = new Set([
  "motion-reduce:transition-none",
  "motion-reduce:duration-0",
  "motion-reduce:animate-none",
])

export function validateNonModalSheetClassSync(
  stockSheetSource,
  overlaySource,
  {
    stockSheetPath = "src/components/ui/sheet.tsx",
    overlayPath = "registry/base/ui/foundation/responsive-overlay.tsx",
  } = {},
) {
  const stockSheetFile = parseWithParents(
    stockSheetSource,
    toPosixPath(stockSheetPath),
  )
  const overlayFile = parseWithParents(overlaySource, toPosixPath(overlayPath))

  const stockSheetNode = findNamedFunctionNode(stockSheetFile, "SheetContent")
  if (stockSheetNode === null) {
    return [
      `[non-modal-sheet-class-sync] Could not find SheetContent in ${stockSheetPath}.`,
    ]
  }

  const stockClass = extractJsxElementStaticClass(
    stockSheetNode,
    "SheetPrimitive.Popup",
    stockSheetFile,
  )
  if (stockClass === null) {
    return [
      `[non-modal-sheet-class-sync] Could not extract static base className literal on <SheetPrimitive.Popup> in SheetContent (${stockSheetPath}).`,
    ]
  }

  const nonModalSheetNode = findNamedFunctionNode(
    overlayFile,
    "ResponsiveNonModalSheetContent",
  )
  if (nonModalSheetNode === null) {
    return [
      `[non-modal-sheet-class-sync] Could not find ResponsiveNonModalSheetContent in ${overlayPath}.`,
    ]
  }

  const nonModalClass = extractJsxElementStaticClass(
    nonModalSheetNode,
    "DialogPrimitive.Popup",
    overlayFile,
  )
  if (nonModalClass === null) {
    return [
      `[non-modal-sheet-class-sync] Could not extract static base className literal on <DialogPrimitive.Popup> in ResponsiveNonModalSheetContent (${overlayPath}).`,
    ]
  }

  const stockTokens = stockClass.trim().split(/\s+/).filter(Boolean)
  const nonModalTokens = nonModalClass.trim().split(/\s+/).filter(Boolean)
  const stockTokenSet = new Set(stockTokens)

  const filteredNonModalTokens = nonModalTokens.filter(
    (token) =>
      !NON_MODAL_SHEET_ALLOWED_EXTRA_TOKENS.has(token) ||
      stockTokenSet.has(token),
  )

  const filteredSet = new Set(filteredNonModalTokens)
  const missingTokens = stockTokens.filter((token) => !filteredSet.has(token))
  const extraTokens = filteredNonModalTokens.filter(
    (token) => !stockTokenSet.has(token),
  )

  if (
    missingTokens.length > 0 ||
    extraTokens.length > 0 ||
    filteredNonModalTokens.length !== stockTokens.length ||
    filteredNonModalTokens.some((token, index) => token !== stockTokens[index])
  ) {
    const details = []
    if (missingTokens.length > 0) {
      details.push(`missing stock tokens: ${missingTokens.join(", ")}`)
    }
    if (extraTokens.length > 0) {
      details.push(`unexpected extra tokens: ${extraTokens.join(", ")}`)
    }
    if (details.length === 0) {
      details.push("base token sequence drifted from stock SheetContent")
    }
    return [
      `[non-modal-sheet-class-sync] <DialogPrimitive.Popup> base className in ResponsiveNonModalSheetContent (${overlayPath}) drifted from stock SheetContent (${stockSheetPath}) — ${details.join("; ")}. Keep stock base tokens identical (only documented motion-reduce:* utilities may be appended).`,
    ]
  }

  return []
}

const GUARDED_MERGE_PROPS_ARIA_RE = /^aria-[a-z][a-z0-9-]*$/

function isGuardedMergePropsKey(name) {
  return (
    name === "style" ||
    name === "href" ||
    GUARDED_MERGE_PROPS_ARIA_RE.test(name)
  )
}

function resolveLexicalInitializersInScope(
  identifierName,
  fromNode,
  { constOnly = false } = {},
) {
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
      ts.isBlock(scope) ||
      ts.isSourceFile(scope) ||
      ts.isModuleBlock(scope) ||
      ts.isCaseClause(scope) ||
      ts.isDefaultClause(scope)
    ) {
      for (const stmt of scope.statements) {
        if (ts.isVariableStatement(stmt)) {
          const isConst =
            (stmt.declarationList.flags & ts.NodeFlags.Const) !== 0
          for (const decl of stmt.declarationList.declarations) {
            if (bindingPatternContainsIdentifier(decl.name, identifierName)) {
              if (
                ts.isIdentifier(decl.name) &&
                decl.initializer &&
                (!constOnly || isConst)
              ) {
                results.push(decl.initializer)
              } else {
                return results
              }
            }
          }
        }
      }
      if (results.length > 0) {
        return results
      }
    }
    scope = scope.parent
  }
  return results
}

function resolveMergePropsPropertyName(nameNode) {
  const direct = getStaticPropertyName(nameNode)
  if (direct !== null) {
    return direct
  }
  if (ts.isComputedPropertyName(nameNode)) {
    const inner = unwrapTypeExpressions(nameNode.expression)
    if (ts.isIdentifier(inner)) {
      const inits = resolveLexicalInitializersInScope(inner.text, inner, {
        constOnly: true,
      })
      if (inits.length === 1) {
        const unwrapped = unwrapTypeExpressions(inits[0])
        if (
          ts.isStringLiteral(unwrapped) ||
          ts.isNoSubstitutionTemplateLiteral(unwrapped)
        ) {
          return unwrapped.text
        }
      }
    }
  }
  return null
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
    const inits = resolveLexicalInitializersInScope(expr.text, expr, {
      constOnly: true,
    })
    if (inits.length === 0) {
      return false
    }
    const nextSeen = new Set(seenIdentifiers)
    nextSeen.add(expr)
    return inits.every((init) => isDefinitelyDefinedStyleExpr(init, nextSeen))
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
  if (
    ts.isCallExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    (expr.expression.text === "Boolean" || expr.expression.text === "String")
  ) {
    return true
  }
  if (
    ts.isIdentifier(expr) &&
    expr.text !== "undefined" &&
    !seenIdentifiers.has(expr)
  ) {
    const inits = resolveLexicalInitializersInScope(expr.text, expr, {
      constOnly: true,
    })
    if (inits.length === 0) {
      return false
    }
    const nextSeen = new Set(seenIdentifiers)
    nextSeen.add(expr)
    return inits.every((init) => isDefinitelyDefinedScalarExpr(init, nextSeen))
  }
  return false
}

function checkMergePropsObjectForGuardedKeys(
  objLiteral,
  sourceFile,
  relPosix,
  visitedObjects,
  errors,
) {
  if (visitedObjects.has(objLiteral)) {
    return
  }
  visitedObjects.add(objLiteral)
  for (const prop of objLiteral.properties) {
    if (ts.isShorthandPropertyAssignment(prop)) {
      const keyName = prop.name.text
      if (!isGuardedMergePropsKey(keyName)) {
        continue
      }
      const isSafe =
        keyName === "style"
          ? isDefinitelyDefinedStyleExpr(prop.name)
          : isDefinitelyDefinedScalarExpr(prop.name)
      if (!isSafe) {
        const line = getLineNumber(sourceFile, prop)
        errors.push(
          `[no-merge-props-undefined-keys] Bare shorthand "${keyName}" in mergeProps(...) argument at ${relPosix}:${line} may emit { "${keyName}": undefined } and clobber inner render props — guard with ...(${keyName} !== undefined ? { ${keyName} } : {}).`,
        )
      }
      continue
    }
    if (ts.isPropertyAssignment(prop)) {
      const keyName = resolveMergePropsPropertyName(prop.name)
      if (keyName === null || !isGuardedMergePropsKey(keyName)) {
        continue
      }
      const isSafe =
        keyName === "style"
          ? isDefinitelyDefinedStyleExpr(prop.initializer)
          : isDefinitelyDefinedScalarExpr(prop.initializer)
      if (!isSafe) {
        const line = getLineNumber(sourceFile, prop)
        errors.push(
          `[no-merge-props-undefined-keys] Unconditional "${keyName}" key in mergeProps(...) argument at ${relPosix}:${line} may emit { "${keyName}": undefined } and wipe inner render props — guard with ...(value !== undefined ? { "${keyName}": value } : {}).`,
        )
      }
    }
  }
}

export function validateNoMergePropsUndefinedKeys(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!relPosix.startsWith("registry/base/")) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const visitedObjects = new Set()
  const errors = []

  function inspectMergePropsExpr(rawExpr, seenIdentifiers = new Set()) {
    const expr = unwrapTypeExpressions(rawExpr)
    if (!expr) {
      return
    }
    if (ts.isObjectLiteralExpression(expr)) {
      checkMergePropsObjectForGuardedKeys(
        expr,
        sourceFile,
        relPosix,
        visitedObjects,
        errors,
      )
      return
    }
    if (ts.isIdentifier(expr) && !seenIdentifiers.has(expr)) {
      const nextSeen = new Set(seenIdentifiers)
      nextSeen.add(expr)
      for (const init of resolveLexicalInitializersInScope(expr.text, expr)) {
        inspectMergePropsExpr(init, nextSeen)
      }
    }
  }

  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      if (node.expression.text === "mergeProps") {
        for (const arg of node.arguments) {
          inspectMergePropsExpr(arg)
        }
      } else if (
        node.expression.text === "mergePropsN" &&
        node.arguments.length > 0
      ) {
        const firstArg = unwrapTypeExpressions(node.arguments[0])
        if (ts.isArrayLiteralExpression(firstArg)) {
          for (const elem of firstArg.elements) {
            inspectMergePropsExpr(elem)
          }
        } else if (ts.isIdentifier(firstArg)) {
          for (const init of resolveLexicalInitializersInScope(
            firstArg.text,
            firstArg,
          )) {
            const unwrappedInit = unwrapTypeExpressions(init)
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

function isInsetPaddingBottomToken(token, { requireVariant = false } = {}) {
  const match = INSET_PADDING_BOTTOM_TOKEN_RE.exec(token)
  if (!match) {
    return false
  }
  if (requireVariant && !match[0].startsWith(":")) {
    return false
  }
  const value = match[1] ?? match[2] ?? ""
  return PICKER_INSET_VALUE_RE.test(value)
}

function collectLexicalClassTextNodes(rawExpr, visited = new Set()) {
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
    const initializers = resolveLexicalInitializersInScope(expr.text, expr)
    if (initializers.length === 0) {
      return []
    }
    const nextVisited = new Set(visited)
    nextVisited.add(expr)
    const entries = []
    for (const init of initializers) {
      entries.push(...collectLexicalClassTextNodes(init, nextVisited))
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
        const keyText = getStaticPropertyName(prop.name)
        if (keyText !== null) {
          entries.push({ text: keyText, chunkNode: prop.name })
        }
      }
    }
    return entries
  }

  return []
}

function collectSpreadObjects(rawExpr, visited = new Set()) {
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
    for (const init of resolveLexicalInitializersInScope(expr.text, expr)) {
      objs.push(...collectSpreadObjects(init, nextVisited))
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

export function validatePickerZoneNoInsetOverride(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!relPosix.startsWith("registry/base/ui/")) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []
  const reportedSiteTokens = new Set()
  const reportedChunks = new Set()

  function inspectClassExpr(
    expr,
    reportNode,
    contextLabel,
    { requireVariant = false } = {},
  ) {
    for (const { text, chunkNode } of collectLexicalClassTextNodes(expr)) {
      for (const token of text.split(/\s+/)) {
        if (
          token.length === 0 ||
          !isInsetPaddingBottomToken(token, { requireVariant })
        ) {
          continue
        }
        const siteKey = `${reportNode.pos}:${token}`
        if (reportedSiteTokens.has(siteKey)) {
          continue
        }
        reportedSiteTokens.add(siteKey)
        reportedChunks.add(chunkNode)
        const line = getLineNumber(sourceFile, reportNode)
        errors.push(
          `[picker-zone-no-inset-override] Forbidden bottom inset override "${token}" on ${contextLabel} in ${relPosix}:${line} — ResponsivePickerFrame owns bottom safe-area and --drawer-keyboard-inset padding via --picker-bottom-inset so inner zones retain design padding and cn() cascade precedence.`,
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
      const requireVariant = PICKER_FRAME_CLASS_CONST_RE.test(node.name.text)
      inspectClassExpr(node.initializer, node, `constant ${node.name.text}`, {
        requireVariant,
      })
    } else if (
      ts.isJsxOpeningElement(node) ||
      ts.isJsxSelfClosingElement(node)
    ) {
      const tagName = node.tagName.getText(sourceFile)
      let isPickerFrame = tagName === "ResponsivePickerFrame"
      let isPickerZone =
        PICKER_ZONE_TAG_NAMES.has(tagName) ||
        PICKER_FOOTER_OR_LIST_TAG_RE.test(tagName)
      const classSources = []

      for (const attr of node.attributes.properties) {
        if (ts.isJsxAttribute(attr)) {
          const attrName = attr.name.getText(sourceFile)
          if (attrName === "data-picker-zone") {
            isPickerZone = true
          } else if (attrName === "data-responsive-picker-frame") {
            isPickerFrame = true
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
                const propName = getStaticPropertyName(prop.name)
                if (propName === "data-picker-zone") {
                  isPickerZone = true
                } else if (propName === "data-responsive-picker-frame") {
                  isPickerFrame = true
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

      if (isPickerZone || isPickerFrame) {
        const requireVariant = isPickerFrame && !isPickerZone
        const label = isPickerZone ? `picker zone <${tagName}>` : `<${tagName}>`
        for (const { expr, reportNode } of classSources) {
          inspectClassExpr(expr, reportNode, label, { requireVariant })
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  for (const chunk of collectStringChunks(sourceFile)) {
    if (reportedChunks.has(chunk)) {
      continue
    }
    for (const token of chunk.text.split(/\s+/)) {
      if (
        PICKER_FRAME_GROUP_PB_RE.test(token) &&
        isInsetPaddingBottomToken(token, { requireVariant: true })
      ) {
        const line = getLineNumber(sourceFile, chunk)
        errors.push(
          `[picker-zone-no-inset-override] Forbidden picker-frame group inset override "${token}" in ${relPosix}:${line} — ResponsivePickerFrame owns bottom safe-area and --drawer-keyboard-inset padding via --picker-bottom-inset.`,
        )
      }
    }
  }

  return errors
}
