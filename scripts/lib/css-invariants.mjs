import fs from "node:fs"
import path from "node:path"
import ts from "typescript"

import {
  collectLexicalClassBranches,
  collectLexicalClassTextNodes,
  collectSpreadObjects,
  collectStringChunks,
  extractCssRuleBlocks,
  findObjectBindingPath,
  getEffectiveClassTextForChunk,
  getLineNumber,
  getPaddingAxisSignature,
  hasAnyAncestorInSet,
  hasDocumentedOverflowReason,
  hasHorizontalPadding,
  isIdentifierShadowed,
  parseWithParents,
  resolveLexicalBindings,
  resolveLexicalPropertyName,
  resolveStaticKeyExpr,
  stripCssComments,
  unwrapTypeExpressions,
} from "./css-invariants-ast.mjs"
import {
  isRegistryPath,
  isRegistryUiPath,
  ROOT_DIR,
  toPosixPath,
} from "./registry-scan.mjs"

export { validateOverflowXAutoClearance } from "./css-invariants-overflow-x.mjs"

const OVERLAY_SHELL_TAG_EXCLUSIONS = new Set([
  "NavbarContent",
  "SysthemeSelectItemContent",
])

const STOCK_OVERLAY_SHELL_TAG_RE =
  /(?:Drawer|Sheet|Dialog|AlertDialog|Popover|HoverCard|DropdownMenu|ContextMenu|Menubar|NavigationMenu|Tooltip|Select)(?:Sub)?Content$/

const AUTHORED_OVERLAY_SHELL_TAG_RE =
  /^(?:(?:Systheme|Responsive|ActionSheet|HybridTooltip|FacetedFilter|TimePicker|TimeRangePicker|DateTimePicker|PickerShell)\w*(?:Content|Shell)|PickerShell)$/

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

const OVERFLOW_Y_AUTO_CLASS_RE =
  /(?:^|[\s:])(overflow-y-auto|overflow-y-scroll|overflow-auto)(?=$|\s)/

const OVERFLOW_Y_AUTO_COMMENT_RE = /\/\/\s*overflow-y-auto:\s*\S+/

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
  /^(?:(?:Systheme(?:Command|Combobox|Filters|Select|FacetedFilter|DatePicker|DateRangePicker)|FacetedFilter|DatePicker)\w*Footer|\w*(?:DateTime|Time)\w*Footer|\w*List)$/
const INSET_PADDING_BOTTOM_TOKEN_RE = /(?:^|:)pb-(?:\[([^\]]+)\]|\(([^)]+)\))$/
const PICKER_INSET_VALUE_RE =
  /(?:safe-area-inset-bottom|--drawer-keyboard-inset|--picker-bottom-inset)/
const PICKER_FRAME_GROUP_PB_RE = /\/picker-frame:pb-(?:\[|\()/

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

export function validateOverflowYAutoHorizontalClearance(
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
        OVERFLOW_Y_AUTO_CLASS_RE.exec(branch.text)?.[1] ?? ""
      const paddingSig = getPaddingAxisSignature(branch.text)
      const documented = branch.sources.some((srcNode) =>
        hasDocumentedOverflowReason(
          srcNode,
          sourceFile,
          lines,
          OVERFLOW_Y_AUTO_COMMENT_RE,
        ),
      )
      return `${overflowMatch}|${paddingSig}|${documented ? "1" : "0"}`
    },
  }

  function evaluateClassBranches(siteNode, branches) {
    const reportedClasses = new Set()
    for (const branch of branches) {
      const overflowMatch = OVERFLOW_Y_AUTO_CLASS_RE.exec(branch.text)
      if (!overflowMatch) {
        continue
      }
      if (hasHorizontalPadding(branch.text)) {
        continue
      }

      const documented =
        hasDocumentedOverflowReason(
          siteNode,
          sourceFile,
          lines,
          OVERFLOW_Y_AUTO_COMMENT_RE,
        ) ||
        branch.sources.some((srcNode) =>
          hasDocumentedOverflowReason(
            srcNode,
            sourceFile,
            lines,
            OVERFLOW_Y_AUTO_COMMENT_RE,
          ),
        )
      if (documented) {
        continue
      }

      const matchedClass = overflowMatch[1]
      if (reportedClasses.has(matchedClass)) {
        continue
      }
      reportedClasses.add(matchedClass)

      const line = getLineNumber(sourceFile, siteNode)
      errors.push(
        `[overflow-y-auto-horizontal-clearance] "${matchedClass}" without horizontal padding (px-* / p-*) in ${relPosix}:${line} clips descendant focus rings — add horizontal clearance (e.g. "-mx-4 px-4" or "p-1") or document caller/child padding ownership with a "// overflow-y-auto: <reason>" comment.`,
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
    if (!OVERFLOW_Y_AUTO_CLASS_RE.test(chunk.text)) {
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
    const expr = unwrapTypeExpressions(rawExpr)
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
      for (const { initializer } of resolveLexicalBindings(expr.text, expr, {
        constOnly: true,
      })) {
        if (!visitedInits.has(initializer)) {
          visitedInits.add(initializer)
          visitChildExpression(initializer)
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
  if (!isRegistryUiPath(relPosix)) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  if (relPosix === "registry/shadcn/ui/foundation/responsive-overlay.tsx") {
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
        const innerClassSources = []
        for (const attr of node.openingElement.attributes.properties) {
          if (
            ts.isJsxAttribute(attr) &&
            attr.name.getText(sourceFile) === "innerClassName" &&
            attr.initializer
          ) {
            if (ts.isStringLiteral(attr.initializer)) {
              innerClassSources.push({
                expr: attr.initializer,
                reportNode: attr,
              })
            } else if (
              ts.isJsxExpression(attr.initializer) &&
              attr.initializer.expression
            ) {
              innerClassSources.push({
                expr: attr.initializer.expression,
                reportNode: attr,
              })
            }
          } else if (ts.isJsxSpreadAttribute(attr)) {
            for (const spreadObj of collectSpreadObjects(attr.expression)) {
              for (const prop of spreadObj.properties) {
                if (
                  ts.isShorthandPropertyAssignment(prop) &&
                  prop.name.text === "innerClassName"
                ) {
                  innerClassSources.push({ expr: prop.name, reportNode: attr })
                } else if (
                  ts.isPropertyAssignment(prop) &&
                  resolveLexicalPropertyName(prop.name) === "innerClassName"
                ) {
                  innerClassSources.push({
                    expr: prop.initializer,
                    reportNode: attr,
                  })
                }
              }
            }
          }
        }
        const reportedSiteTokens = new Set()
        for (const { expr, reportNode } of innerClassSources) {
          for (const { text } of collectLexicalClassTextNodes(expr)) {
            FORBIDDEN_PICKER_INNER_PB_ZERO_RE.lastIndex = 0
            let match
            while (
              (match = FORBIDDEN_PICKER_INNER_PB_ZERO_RE.exec(text)) !== null
            ) {
              const token = match[1]
              const key = `${reportNode.pos}:${token}`
              if (reportedSiteTokens.has(key)) {
                continue
              }
              reportedSiteTokens.add(key)
              const line = getLineNumber(sourceFile, reportNode)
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

const NON_MODAL_SHEET_HAS_RULE_RE =
  /\[data-slot=["']sheet-overlay["']\]:has\(\s*~\s*\[data-slot=["']sheet-content["']\]\[data-non-modal\]\s*\)/
const NON_MODAL_DIALOG_HAS_RULE_RE =
  /\[data-slot=["']dialog-overlay["']\]:has\(\s*~\s*\[data-slot=["']dialog-content["']\]\[data-non-modal\]\s*\)/
const FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE =
  /\[data-slot=["'](?:sheet|dialog)-overlay["']\]:has\(\s*\+/
const CSS_DISPLAY_NONE_DECL_RE =
  /(?:^|;)\s*display\s*:\s*none(?:\s*!\s*important)?\s*(?:;|$)/i
const BASE_UI_DIALOG_SPECIFIER = "@base-ui/react/dialog"
const FORBIDDEN_DIALOG_JSX_PARTS = new Set(["Portal", "Popup"])
const DIALOG_MODULE_EXPORTS = new Map([
  ["Dialog", "dialog"],
  ["Portal", "Portal"],
  ["DialogPortal", "Portal"],
  ["Popup", "Popup"],
  ["DialogPopup", "Popup"],
])

function stepDialogTargets(targets, propName, visited) {
  const next = new Set()
  for (const target of targets) {
    if (typeof target === "string") {
      const stepped =
        target === "namespace"
          ? (DIALOG_MODULE_EXPORTS.get(propName) ?? null)
          : target === "dialog" && FORBIDDEN_DIALOG_JSX_PARTS.has(propName)
            ? propName
            : null
      if (stepped !== null) next.add(stepped)
      continue
    }
    if (!ts.isObjectLiteralExpression(target)) continue
    for (const prop of target.properties) {
      let resolved = null
      if (
        ts.isPropertyAssignment(prop) &&
        resolveLexicalPropertyName(prop.name) === propName
      ) {
        resolved = resolveDialogTargets(prop.initializer, visited)
      } else if (
        ts.isShorthandPropertyAssignment(prop) &&
        prop.name.text === propName
      ) {
        resolved = resolveDialogTargets(prop.name, visited)
      } else if (ts.isSpreadAssignment(prop)) {
        resolved = stepDialogTargets(
          resolveDialogTargets(prop.expression, visited),
          propName,
          visited,
        )
      }
      if (resolved) for (const r of resolved) next.add(r)
    }
  }
  return next
}

function resolveDialogVariableBinding(decl, identifierName, visited) {
  if (visited.has(decl) || !decl.initializer) return new Set()
  const nextVisited = new Set([...visited, decl])
  if (ts.isIdentifier(decl.name)) {
    return resolveDialogTargets(decl.initializer, nextVisited)
  }
  const propPath = findObjectBindingPath(decl.name, identifierName)
  if (propPath === null) return new Set()
  let current = resolveDialogTargets(decl.initializer, nextVisited)
  for (const key of propPath) {
    current = stepDialogTargets(current, key, nextVisited)
    if (current.size === 0) break
  }
  return current
}

function resolveDialogImportInStatements(statements, identifierName) {
  for (const stmt of statements) {
    const clause = ts.isImportDeclaration(stmt) ? stmt.importClause : undefined
    if (!clause || clause.isTypeOnly) continue
    if (clause.name?.text === identifierName) return new Set()
    const bindings = clause.namedBindings
    if (!bindings) continue
    const isDialogMod =
      ts.isStringLiteral(stmt.moduleSpecifier) &&
      stmt.moduleSpecifier.text === BASE_UI_DIALOG_SPECIFIER
    if (
      ts.isNamespaceImport(bindings) &&
      bindings.name.text === identifierName
    ) {
      return isDialogMod ? new Set(["namespace"]) : new Set()
    }
    if (ts.isNamedImports(bindings)) {
      const spec = bindings.elements.find(
        (s) => !s.isTypeOnly && s.name.text === identifierName,
      )
      if (!spec) continue
      if (!isDialogMod) return new Set()
      const mapped = DIALOG_MODULE_EXPORTS.get(
        (spec.propertyName ?? spec.name).text,
      )
      return mapped ? new Set([mapped]) : new Set()
    }
  }
  return null
}

function resolveDialogIdentifierInScope(identifierName, fromNode, visited) {
  const bindings = resolveLexicalBindings(identifierName, fromNode, {
    constOnly: false,
    includeDestructured: true,
  })
  if (bindings.length > 0) {
    const targets = new Set()
    for (const { decl } of bindings) {
      for (const t of resolveDialogVariableBinding(
        decl,
        identifierName,
        visited,
      )) {
        targets.add(t)
      }
    }
    return targets
  }
  if (isIdentifierShadowed(identifierName, fromNode, { ignoreImports: true })) {
    return new Set()
  }
  for (let scope = fromNode?.parent; scope; scope = scope.parent) {
    if (ts.isSourceFile(scope) || ts.isModuleBlock(scope)) {
      const imported = resolveDialogImportInStatements(
        scope.statements,
        identifierName,
      )
      if (imported !== null) {
        return imported
      }
    }
  }
  return new Set()
}

function resolveDialogTargets(rawExpr, visited = new Set()) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) return new Set()
  if (ts.isObjectLiteralExpression(expr)) return new Set([expr])
  if (ts.isIdentifier(expr)) {
    return resolveDialogIdentifierInScope(
      expr.text,
      expr,
      new Set([...visited, expr]),
    )
  }
  if (
    ts.isPropertyAccessExpression(expr) ||
    ts.isElementAccessExpression(expr)
  ) {
    const key = ts.isPropertyAccessExpression(expr)
      ? expr.name.text
      : resolveStaticKeyExpr(expr.argumentExpression)
    return key === null
      ? new Set()
      : stepDialogTargets(
          resolveDialogTargets(expr.expression, visited),
          key,
          visited,
        )
  }
  if (ts.isConditionalExpression(expr)) {
    return new Set([
      ...resolveDialogTargets(expr.whenTrue, visited),
      ...resolveDialogTargets(expr.whenFalse, visited),
    ])
  }
  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      return resolveDialogTargets(expr.right, visited)
    }
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken
    ) {
      return new Set([
        ...resolveDialogTargets(expr.left, visited),
        ...resolveDialogTargets(expr.right, visited),
      ])
    }
  }
  return new Set()
}

function findRawDialogJsxViolations(sourceFile) {
  const violations = []
  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      for (const target of resolveDialogTargets(node.tagName)) {
        if (
          typeof target === "string" &&
          FORBIDDEN_DIALOG_JSX_PARTS.has(target)
        ) {
          violations.push({
            part: target,
            tagText: node.tagName.getText(sourceFile),
            line: getLineNumber(sourceFile, node),
          })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return violations
}

export function validateNonModalHasCssSync(
  overlayManifest,
  overlaySource,
  dialogSource,
  indexCssSource,
  {
    manifestPath = "registry/shadcn/ui/foundation/responsive-overlay.manifest.json",
    overlayPath = "registry/shadcn/ui/foundation/responsive-overlay.tsx",
    dialogPath = "registry/shadcn/ui/overlays/systheme-dialog.tsx",
    indexCssPath = "src/index.css",
    parsedOverlaySource,
    parsedDialogSource,
  } = {},
) {
  const errors = []
  const cssEntries =
    overlayManifest?.css && typeof overlayManifest.css === "object"
      ? Object.entries(overlayManifest.css)
      : []

  if (cssEntries.length === 0) {
    errors.push(
      `[non-modal-has-css-sync] ${manifestPath} must define a functional "css" block hiding non-modal stock Sheet/Dialog backdrops via :has(~ ...).`,
    )
  } else {
    let hasSheetRule = false
    let hasDialogRule = false
    for (const [selector, decls] of cssEntries) {
      if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(selector)) {
        errors.push(
          `[non-modal-has-css-sync] ${manifestPath} uses adjacent sibling '+' in "${selector}" — MUST use general sibling '~' to cross Base UI FloatingFocusManager <FocusGuard> spans.`,
        )
      }
      if (decls && typeof decls === "object" && decls.display === "none") {
        if (NON_MODAL_SHEET_HAS_RULE_RE.test(selector)) hasSheetRule = true
        if (NON_MODAL_DIALOG_HAS_RULE_RE.test(selector)) hasDialogRule = true
      }
    }
    if (!hasSheetRule || !hasDialogRule) {
      errors.push(
        `[non-modal-has-css-sync] ${manifestPath} "css" must hide both [data-slot="sheet-overlay"] and [data-slot="dialog-overlay"] via :has(~ [data-slot="*-content"][data-non-modal]) { display: none }.`,
      )
    }
  }

  if (typeof indexCssSource === "string") {
    const strippedIndexCss = stripCssComments(indexCssSource)
    if (FORBIDDEN_ADJACENT_NON_MODAL_HAS_RE.test(strippedIndexCss)) {
      errors.push(
        `[non-modal-has-css-sync] ${indexCssPath} uses adjacent sibling '+' in non-modal :has() selector — MUST use general sibling '~'.`,
      )
    }
    let hasIndexSheetRule = false
    let hasIndexDialogRule = false
    for (const { prelude, directDecls, atRules } of extractCssRuleBlocks(
      strippedIndexCss,
    )) {
      if (atRules.length > 0 || !CSS_DISPLAY_NONE_DECL_RE.test(directDecls)) {
        continue
      }
      if (NON_MODAL_SHEET_HAS_RULE_RE.test(prelude)) hasIndexSheetRule = true
      if (NON_MODAL_DIALOG_HAS_RULE_RE.test(prelude)) hasIndexDialogRule = true
    }
    if (!hasIndexSheetRule || !hasIndexDialogRule) {
      errors.push(
        `[non-modal-has-css-sync] ${indexCssPath} must mirror the non-modal Sheet/Dialog :has(~ ...[data-non-modal]) { display: none } backdrop rule from ${manifestPath} outside comments.`,
      )
    }
  }

  for (const [source, relPath, stockName, preParsed] of [
    [overlaySource, overlayPath, "SheetContent", parsedOverlaySource],
    [dialogSource, dialogPath, "DialogContent", parsedDialogSource],
  ]) {
    const sf = preParsed ?? parseWithParents(source, toPosixPath(relPath))
    for (const v of findRawDialogJsxViolations(sf)) {
      errors.push(
        `[non-modal-has-css-sync] ${relPath}:${v.line} must not render raw @base-ui/react/dialog ${v.part} (<${v.tagText}>) — delegate to unmodified stock ${stockName} with data-non-modal (ADR-0015).`,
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
                const propName = resolveLexicalPropertyName(prop.name)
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
