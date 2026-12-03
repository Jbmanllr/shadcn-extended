import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"

import {
  assembleRegistryObject,
  discoverManifestPaths,
  serializeRegistry,
} from "./build-registry.mjs"
import { validateCapabilityIsolation } from "./lib/capability-isolation.mjs"
import {
  ALLOWED_REACT_PACKAGES,
  BARREL_FILENAMES,
  extractImportSpecifiers,
  FORBIDDEN_PACKAGES,
  getNpmPackageName,
  INTERNAL_GITHUB_PREFIX,
  isPackageMatch,
  parseSourceFile,
  REGISTRY_BASE_DIR,
  ROOT_DIR,
  ROOT_REGISTRY_PATH,
  SOURCE_EXTENSIONS_RE,
  walkFiles,
} from "./lib/registry-scan.mjs"

const rootDir = ROOT_DIR
const registryBaseDir = REGISTRY_BASE_DIR
const devDir = path.join(rootDir, "dev")
const stockUiDir = path.join(rootDir, "src", "components", "ui")
const rootRegistryPath = ROOT_REGISTRY_PATH
const packageJsonPath = path.join(rootDir, "package.json")

const RESERVED_STOCK_FILENAMES = new Set(["utils.ts", "utils.tsx"])

const FORBIDDEN_REGISTRY_DEPENDENCIES = new Set(["command"])

const IMPLICIT_PEER_PACKAGES = new Set(ALLOWED_REACT_PACKAGES)

const OVERLAY_SHELL_TAG_NAMES = new Set([
  "DrawerContent",
  "SheetContent",
  "DialogContent",
  "AlertDialogContent",
  "PopoverContent",
  "HoverCardContent",
  "DropdownMenuContent",
  "ContextMenuContent",
  "MenubarContent",
  "NavigationMenuContent",
  "ResponsiveDrawerContentShell",
  "ResponsiveSheetContentShell",
  "ResponsiveNonModalSheetContent",
  "ResponsivePopoverContent",
  "ResponsiveDialogContent",
  "ResponsiveAlertDialogContent",
  "ResponsiveSheetContent",
])

const ADR_0010_FORBIDDEN_CSS_RE = /\b(?:transition-all|scaleX|scaleY)\b/g
const INTERNAL_SPLIT_UI_MODULE_RE = /-(?:core|parts|root|items)$/

const BASE_UI_DATA_SELECTED_VARIANT_RE =
  /(?:^|[\s:])((?:(?:group|peer|in|has)-)?(?:not-)?data-selected(?:\/[^\s:]+)?):/g

const FIXED_HEIGHT_CLASS_RE =
  /(?:^|[\s:])h-(?:\d+(?:\.\d+)?|\[[^\]]+\])(?=$|\s)/

const VERTICAL_SEPARATOR_CENTER_RE =
  /(?:^|\s)(?:data-vertical:self-center|(?:data-vertical:)?my-auto)(?=$|\s)/

const OVERFLOW_Y_AUTO_CLASS_RE = /(?:^|[\s:])overflow-y-auto(?=$|\s)/

const NON_ZERO_SPACE_VALUE =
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

const OVERFLOW_Y_AUTO_COMMENT_RE = /\/\/\s*overflow-y-auto:\s*\S+/

function parseWithParents(source, relPosix) {
  return parseSourceFile(source, relPosix, true)
}

function getLineNumber(sourceFile, node) {
  return (
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  )
}

function collectStringChunks(root) {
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

function unwrapParens(node) {
  let current = node
  while (current && ts.isParenthesizedExpression(current)) {
    current = current.expression
  }
  return current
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

function collectClassBranches(rawExpr) {
  const expr = unwrapParens(rawExpr)
  if (!expr) {
    return []
  }

  const staticText = extractStaticTemplateText(expr)
  if (staticText !== null) {
    return [staticText]
  }

  if (ts.isConditionalExpression(expr)) {
    return [
      ...collectClassBranches(expr.whenTrue),
      ...collectClassBranches(expr.whenFalse),
    ]
  }

  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      return collectClassBranches(expr.right)
    }
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken
    ) {
      return [
        ...collectClassBranches(expr.left),
        ...collectClassBranches(expr.right),
      ]
    }
    return []
  }

  if (ts.isCallExpression(expr)) {
    const unconditional = []
    const conditionalGroups = []
    for (const arg of expr.arguments) {
      const branches = collectClassBranches(arg)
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

function hasHorizontalPadding(classText) {
  if (HORIZONTAL_PADDING_SHORTHAND_RE.test(classText)) {
    return true
  }
  return PADDING_LEFT_RE.test(classText) && PADDING_RIGHT_RE.test(classText)
}

function hasOverflowCommentNearLine(lines, oneBasedLine) {
  const idx = oneBasedLine - 1
  if (idx < 0 || idx >= lines.length) {
    return false
  }
  if (OVERFLOW_Y_AUTO_COMMENT_RE.test(lines[idx])) {
    return true
  }
  for (let i = idx - 1; i >= 0; i -= 1) {
    const trimmed = lines[i].trim()
    if (OVERFLOW_Y_AUTO_COMMENT_RE.test(trimmed)) {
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

function hasDocumentedOverflowReason(node, sourceFile, lines) {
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
    if (hasOverflowCommentNearLine(lines, line)) {
      return true
    }
  }
  return false
}

function getEffectiveClassTextForChunk(chunk) {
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

export function validateNoBaseUiDataSelectedVariant(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (
    (!relPosix.startsWith("registry/base/ui/") &&
      !relPosix.startsWith("registry/base/lib/")) ||
    // react-day-picker emits data-selected="true" (matching shadcn/tailwind.css), unlike Base UI's empty data-selected="".
    path.posix.basename(relPosix) === "date-picker-base.tsx"
  ) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  for (const chunk of collectStringChunks(sourceFile)) {
    BASE_UI_DATA_SELECTED_VARIANT_RE.lastIndex = 0
    let match
    while (
      (match = BASE_UI_DATA_SELECTED_VARIANT_RE.exec(chunk.text)) !== null
    ) {
      const variant = match[1]
      const line = getLineNumber(sourceFile, chunk)
      errors.push(
        `[no-base-ui-data-selected-variant] Forbidden Tailwind variant "${variant}:" in ${relPosix}:${line} — shadcn/tailwind.css only matches [data-selected="true"], whereas @base-ui/react emits empty data-selected="". Use aria-selected: or data-[selected]: instead.`,
      )
    }
  }

  return errors
}

export function validateNoOverlayShellDataSlotOverride(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!relPosix.startsWith("registry/base/")) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tagName = node.tagName.getText(sourceFile)
      if (OVERLAY_SHELL_TAG_NAMES.has(tagName)) {
        for (const attr of node.attributes.properties) {
          if (
            ts.isJsxAttribute(attr) &&
            attr.name.getText(sourceFile) === "data-slot"
          ) {
            const line = getLineNumber(sourceFile, attr)
            errors.push(
              `[no-overlay-shell-data-slot-override] Passing data-slot directly on <${tagName}> is forbidden in ${relPosix}:${line} — it overwrites host data-slot="drawer-popup" and breaks [data-ending-style] close animations (shadcn-ui/ui#12665). Use data-<feature>-part="..." instead.`,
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
      if (tagName === "Separator") {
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
                `[vertical-separator-alignment] Vertical <Separator> with fixed height in ${relPosix}:${line} must include "data-vertical:self-center" or "my-auto" to prevent stock "data-vertical:self-stretch" from pinning it to the top edge.`,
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
    if (!OVERFLOW_Y_AUTO_CLASS_RE.test(chunk.text)) {
      continue
    }

    const effectiveClassText = getEffectiveClassTextForChunk(chunk)
    if (hasHorizontalPadding(effectiveClassText)) {
      continue
    }

    if (hasDocumentedOverflowReason(chunk, sourceFile, lines)) {
      continue
    }

    const line = getLineNumber(sourceFile, chunk)
    errors.push(
      `[overflow-y-auto-horizontal-clearance] "overflow-y-auto" without horizontal padding (px-* / p-*) in ${relPosix}:${line} clips descendant focus rings — add horizontal clearance (e.g. "-mx-4 px-4" or "p-1") or document caller/child padding ownership with a "// overflow-y-auto: <reason>" comment.`,
    )
  }

  return errors
}

const ADR_0010_HEADER_INDICATOR_FILES = new Set([
  "registry/base/ui/navigation/responsive-header.tsx",
  "registry/base/ui/navigation/responsive-header-core.tsx",
  "registry/base/lib/navigation/responsive-header-engine.ts",
  "registry/base/ui/navigation/navbar.tsx",
  "registry/base/ui/navigation/navbar-core.tsx",
  "registry/base/ui/navigation/navbar-parts.tsx",
  "registry/base/lib/navigation/bar-axis-engine.ts",
  "registry/base/lib/navigation/bar-backdrop.ts",
  "registry/base/lib/navigation/bar-hiding.ts",
  "registry/base/lib/navigation/bar-scroll-padding.ts",
  "registry/base/lib/navigation/navbar-handle.ts",
  "registry/base/lib/navigation/nav-indicator-engine.ts",
])

export function validateHeaderAndIndicatorCssInvariants(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  if (!ADR_0010_HEADER_INDICATOR_FILES.has(relPosix)) {
    return []
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const errors = []

  for (const chunk of collectStringChunks(sourceFile)) {
    ADR_0010_FORBIDDEN_CSS_RE.lastIndex = 0
    let match
    while ((match = ADR_0010_FORBIDDEN_CSS_RE.exec(chunk.text)) !== null) {
      const token = match[0]
      const line = getLineNumber(sourceFile, chunk)
      errors.push(
        `[adr-0010-header-css] Forbidden CSS token "${token}" in ${relPosix}:${line} — ADR-0010 requires explicit transition property lists (never transition-all) and true pixel width/height geometry (never scaleX/scaleY).`,
      )
    }
  }

  return errors
}

function isForbiddenSpecifier(specifier) {
  return FORBIDDEN_PACKAGES.some((pkg) => isPackageMatch(specifier, pkg))
}

function toPosixPath(filePath) {
  return filePath.split(path.sep).join("/")
}

function stripTsExtension(specifier) {
  return specifier.replace(SOURCE_EXTENSIONS_RE, "")
}

export function validateImportSpecifier(specifier, relPath) {
  if (isForbiddenSpecifier(specifier)) {
    return `Forbidden import "${specifier}" in ${relPath}`
  }
  if (specifier === "@base-ui/react") {
    return `Root "@base-ui/react" barrel import forbidden (use subpath imports like "@base-ui/react/dialog"): ${relPath}`
  }
  if (specifier === "date-fns") {
    return `Root "date-fns" barrel import forbidden (use subpath imports like "date-fns/startOfMonth"): ${relPath}`
  }
  return null
}

export function validateLayerImport(
  importerRelPath,
  specifier,
  { foundationUiNames = new Set(), stockUiNames = new Set() } = {},
) {
  const relPosix = toPosixPath(importerRelPath)
  if (!relPosix.startsWith("registry/base/")) {
    return null
  }

  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    return `Relative import "${specifier}" is forbidden in registry source (use consumer-identical @/* aliases): ${relPosix}`
  }

  if (!specifier.startsWith("@/")) {
    return null
  }

  const subPath = relPosix.slice("registry/base/".length)

  if (subPath.startsWith("lib/")) {
    if (!specifier.startsWith("@/lib/")) {
      return `Layer violation: lib module ${relPosix} may only import @/lib/* (found "${specifier}")`
    }
    return null
  }

  if (subPath.startsWith("hooks/")) {
    if (!specifier.startsWith("@/lib/") && !specifier.startsWith("@/hooks/")) {
      return `Layer violation: hook module ${relPosix} may only import @/lib/* or @/hooks/* (found "${specifier}")`
    }
    return null
  }

  if (subPath.startsWith("ui/foundation/")) {
    if (specifier.startsWith("@/components/ui/")) {
      const targetName = stripTsExtension(
        specifier.slice("@/components/ui/".length),
      )
      if (!foundationUiNames.has(targetName) && !stockUiNames.has(targetName)) {
        return `Layer violation: foundation UI ${relPosix} must not depend on higher-layer UI "${specifier}"`
      }
    } else if (
      !specifier.startsWith("@/lib/") &&
      !specifier.startsWith("@/hooks/")
    ) {
      return `Layer violation: foundation UI ${relPosix} must not import "${specifier}"`
    }
    return null
  }

  if (subPath.startsWith("ui/")) {
    if (
      !specifier.startsWith("@/lib/") &&
      !specifier.startsWith("@/hooks/") &&
      !specifier.startsWith("@/components/ui/")
    ) {
      return `Layer violation: registry UI ${relPosix} must not import "${specifier}"`
    }
    return null
  }

  if (subPath.startsWith("examples/")) {
    if (
      !specifier.startsWith("@/lib/") &&
      !specifier.startsWith("@/hooks/") &&
      !specifier.startsWith("@/components/ui/") &&
      !specifier.startsWith("@/components/")
    ) {
      return `Layer violation: registry example ${relPosix} must not import "${specifier}"`
    }
    if (specifier.startsWith("@/components/ui/")) {
      const targetName = stripTsExtension(
        specifier.slice("@/components/ui/".length),
      )
      if (INTERNAL_SPLIT_UI_MODULE_RE.test(targetName)) {
        return `Layer violation: registry example ${relPosix} must not import internal split module "${specifier}" (use the public barrel-free component entry point instead)`
      }
    }
  }

  return null
}

export function validateManifestRegistryDependency(regDep, relManifest) {
  if (regDep.startsWith("./") || regDep.startsWith("../")) {
    return `Relative registryDependency "${regDep}" is forbidden in ${relManifest}`
  }
  if (FORBIDDEN_REGISTRY_DEPENDENCIES.has(regDep)) {
    return `Forbidden host registryDependency "${regDep}" (pulls cmdk / @radix-ui/*) in ${relManifest}`
  }
  return null
}

const FORBIDDEN_CSS_VARS_KEYS = new Set(["light", "dark", ":root", ".dark"])

export function validateManifestItemMetadata(item, relManifest) {
  const errors = []

  if (typeof item.title !== "string" || item.title.trim().length === 0) {
    errors.push(
      `Manifest "${item.name}" missing non-empty "title": ${relManifest}`,
    )
  }

  if (
    typeof item.description !== "string" ||
    item.description.trim().length === 0
  ) {
    errors.push(
      `Manifest "${item.name}" missing non-empty "description": ${relManifest}`,
    )
  }

  if (
    !Array.isArray(item.categories) ||
    item.categories.length === 0 ||
    item.categories.some(
      (cat) => typeof cat !== "string" || cat.trim().length === 0,
    )
  ) {
    errors.push(
      `Manifest "${item.name}" missing non-empty string array "categories": ${relManifest}`,
    )
  }

  if (typeof item.docs !== "string" || item.docs.trim().length === 0) {
    errors.push(
      `Manifest "${item.name}" missing non-empty "docs": ${relManifest}`,
    )
  } else if (!/base-\*/i.test(item.docs) || !/Base UI/i.test(item.docs)) {
    errors.push(
      `Manifest "${item.name}" "docs" must state the Base UI (\`base-*\`) requirement: ${relManifest}`,
    )
  }

  if (
    typeof item.meta !== "object" ||
    item.meta === null ||
    Array.isArray(item.meta) ||
    item.meta.base !== "base" ||
    typeof item.meta.tier !== "number"
  ) {
    errors.push(
      `Manifest "${item.name}" missing valid "meta" ({ base: "base", tier: number }): ${relManifest}`,
    )
  }

  if (item.cssVars !== undefined) {
    if (typeof item.cssVars !== "object" || item.cssVars === null) {
      errors.push(
        `Manifest "${item.name}" has invalid "cssVars": ${relManifest}`,
      )
    } else {
      for (const [key, value] of Object.entries(item.cssVars)) {
        if (
          FORBIDDEN_CSS_VARS_KEYS.has(key) &&
          value !== undefined &&
          value !== null &&
          Object.keys(value).length > 0
        ) {
          errors.push(
            `Manifest "${item.name}" must not define :root/.dark "cssVars.${key}": ${relManifest}`,
          )
        }
      }
    }
  }

  return errors
}

function filePathToConsumerAlias(fileRelPath) {
  const relPosix = toPosixPath(fileRelPath)
  const baseNoExt = stripTsExtension(path.posix.basename(relPosix))
  if (relPosix.startsWith("registry/base/lib/")) {
    return `@/lib/${baseNoExt}`
  }
  if (relPosix.startsWith("registry/base/hooks/")) {
    return `@/hooks/${baseNoExt}`
  }
  if (relPosix.startsWith("registry/base/ui/")) {
    return `@/components/ui/${baseNoExt}`
  }
  if (relPosix.startsWith("registry/base/examples/")) {
    return `@/components/${baseNoExt}`
  }
  return null
}

export function validateManifestFilesCoverage(
  manifestEntries,
  registryFiles,
  scanRootDir = rootDir,
) {
  const errors = []
  const discoveredManifestSet = new Set(
    manifestEntries.map((entry) => path.resolve(entry.fullPath)),
  )
  const claimedSourcePaths = new Set()

  for (const { fullPath } of manifestEntries) {
    const relManifest = toPosixPath(path.relative(scanRootDir, fullPath))
    const item = JSON.parse(fs.readFileSync(fullPath, "utf8"))
    for (const file of item.files ?? []) {
      if (typeof file.path !== "string") {
        continue
      }
      const absTarget = path.resolve(scanRootDir, file.path)
      claimedSourcePaths.add(absTarget)

      const filePosix = toPosixPath(file.path)
      const uiMatch = /^registry\/base\/ui\/.+\/([^/]+)$/.exec(filePosix)
      if (uiMatch) {
        const expectedTarget = `@ui/${uiMatch[1]}`
        if (file.target !== expectedTarget) {
          errors.push(
            `Manifest ${relManifest} nested UI file "${filePosix}" must declare target "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
          )
        }
      }

      const libMatch = /^registry\/base\/lib\/.+\/([^/]+)$/.exec(filePosix)
      if (libMatch) {
        const expectedTarget = `@lib/${libMatch[1]}`
        if (file.target !== expectedTarget) {
          errors.push(
            `Manifest ${relManifest} nested lib file "${filePosix}" must declare target "${expectedTarget}" (got ${JSON.stringify(file.target)})`,
          )
        }
      }
    }
  }

  for (const filePath of registryFiles) {
    const absPath = path.resolve(filePath)
    const relPath = toPosixPath(path.relative(scanRootDir, absPath))
    const baseName = path.basename(absPath)

    if (baseName.endsWith(".manifest.json")) {
      if (!discoveredManifestSet.has(absPath)) {
        errors.push(
          `Undiscovered manifest outside CATEGORY_ORDER directories: ${relPath}`,
        )
      }
      continue
    }

    if (
      SOURCE_EXTENSIONS_RE.test(baseName) &&
      !claimedSourcePaths.has(absPath)
    ) {
      errors.push(
        `Orphan registry source file not claimed by any manifest: ${relPath}`,
      )
    }
  }

  return errors
}

export function validateManifestDependencySync(
  items,
  { rootDir: scanRootDir = rootDir, stockUiNames = new Set() } = {},
) {
  const errors = []
  const itemByName = new Map()
  const aliasToOwner = new Map()

  for (const item of items) {
    if (typeof item?.name !== "string") {
      continue
    }
    itemByName.set(item.name, item)
    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      const alias = filePathToConsumerAlias(file.path)
      if (alias) {
        const existingOwner = aliasToOwner.get(alias)
        if (existingOwner !== undefined && existingOwner !== item.name) {
          errors.push(
            `Consumer alias "${alias}" is claimed by multiple manifests: "${existingOwner}" and "${item.name}"`,
          )
        } else {
          aliasToOwner.set(alias, item.name)
        }
      }
    }
  }

  for (const item of items) {
    if (typeof item?.name !== "string") {
      continue
    }
    const declaredInternalDeps = new Set()
    const declaredHostDeps = new Set()

    for (const regDep of item.registryDependencies ?? []) {
      if (typeof regDep !== "string") {
        continue
      }
      if (regDep.startsWith(INTERNAL_GITHUB_PREFIX)) {
        const targetName = regDep.slice(INTERNAL_GITHUB_PREFIX.length)
        if (!itemByName.has(targetName)) {
          errors.push(
            `Manifest "${item.name}" references unknown internal registryDependency "${regDep}"`,
          )
        } else {
          declaredInternalDeps.add(targetName)
        }
      } else if (itemByName.has(regDep)) {
        errors.push(
          `Manifest "${item.name}" lists internal item "${regDep}" without "${INTERNAL_GITHUB_PREFIX}" prefix`,
        )
      } else if (
        !regDep.startsWith("http://") &&
        !regDep.startsWith("https://")
      ) {
        declaredHostDeps.add(regDep)
      }
    }

    const declaredNpmDeps = new Set(
      [...(item.dependencies ?? []), ...(item.devDependencies ?? [])].map(
        getNpmPackageName,
      ),
    )

    const importedInternalDeps = new Set()
    const importedHostDeps = new Set()
    const importedNpmDeps = new Set()

    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      let content = file.content
      if (typeof content !== "string") {
        const fullPath = path.join(scanRootDir, file.path)
        if (!fs.existsSync(fullPath)) {
          continue
        }
        content = fs.readFileSync(fullPath, "utf8")
      }

      const specifiers = extractImportSpecifiers(content, file.path)
      for (const spec of specifiers) {
        if (spec.startsWith("@/")) {
          const normalized = stripTsExtension(spec)
          const owner = aliasToOwner.get(normalized)
          if (owner) {
            if (owner !== item.name) {
              importedInternalDeps.add(owner)
              if (!declaredInternalDeps.has(owner)) {
                errors.push(
                  `Manifest "${item.name}" imports "${spec}" (owned by "${owner}") in ${file.path} without declaring "${INTERNAL_GITHUB_PREFIX}${owner}" in registryDependencies`,
                )
              }
            }
            continue
          }
          if (normalized.startsWith("@/components/ui/")) {
            const hostName = normalized.slice("@/components/ui/".length)
            if (stockUiNames.has(hostName)) {
              importedHostDeps.add(hostName)
              if (!declaredHostDeps.has(hostName)) {
                errors.push(
                  `Manifest "${item.name}" imports host primitive "${spec}" in ${file.path} without declaring "${hostName}" in registryDependencies`,
                )
              }
              continue
            }
          }
          errors.push(
            `Manifest "${item.name}" has unresolved internal import "${spec}" in ${file.path}`,
          )
          continue
        }

        if (
          spec.startsWith("./") ||
          spec.startsWith("../") ||
          spec.startsWith("node:")
        ) {
          continue
        }

        const pkgName = getNpmPackageName(spec)
        if (IMPLICIT_PEER_PACKAGES.has(pkgName)) {
          continue
        }
        importedNpmDeps.add(pkgName)
        if (!declaredNpmDeps.has(pkgName)) {
          errors.push(
            `Manifest "${item.name}" imports npm package "${pkgName}" ("${spec}") in ${file.path} without declaring it in dependencies`,
          )
        }
      }
    }

    for (const npmDep of declaredNpmDeps) {
      if (!IMPLICIT_PEER_PACKAGES.has(npmDep) && !importedNpmDeps.has(npmDep)) {
        errors.push(
          `Manifest "${item.name}" declares unused npm dependency "${npmDep}"`,
        )
      }
    }

    for (const internalDep of declaredInternalDeps) {
      if (!importedInternalDeps.has(internalDep)) {
        errors.push(
          `Manifest "${item.name}" declares unused internal registryDependency "${INTERNAL_GITHUB_PREFIX}${internalDep}"`,
        )
      }
    }

    for (const hostDep of declaredHostDeps) {
      if (stockUiNames.has(hostDep) && !importedHostDeps.has(hostDep)) {
        errors.push(
          `Manifest "${item.name}" declares unused host registryDependency "${hostDep}"`,
        )
      }
    }
  }

  return errors
}

function main() {
  const errors = []

  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"))
  for (const section of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
  ]) {
    const deps = pkg[section] ?? {}
    for (const depName of Object.keys(deps)) {
      if (isForbiddenSpecifier(depName)) {
        errors.push(
          `Forbidden dependency "${depName}" in package.json (${section})`,
        )
      }
    }
  }

  const stockBasenames = new Set(RESERVED_STOCK_FILENAMES)
  const stockUiNames = new Set()
  if (fs.existsSync(stockUiDir)) {
    for (const entry of fs.readdirSync(stockUiDir, { withFileTypes: true })) {
      if (entry.isFile()) {
        stockBasenames.add(entry.name)
        if (SOURCE_EXTENSIONS_RE.test(entry.name)) {
          stockUiNames.add(stripTsExtension(entry.name))
        }
      }
    }
  }

  const foundationUiDir = path.join(registryBaseDir, "ui", "foundation")
  const foundationUiNames = new Set()
  if (fs.existsSync(foundationUiDir)) {
    for (const entry of fs.readdirSync(foundationUiDir, {
      withFileTypes: true,
    })) {
      if (entry.isFile() && SOURCE_EXTENSIONS_RE.test(entry.name)) {
        foundationUiNames.add(stripTsExtension(entry.name))
      }
    }
  }

  const registryFiles = walkFiles(registryBaseDir)
  for (const filePath of registryFiles) {
    const relPath = toPosixPath(path.relative(rootDir, filePath))
    const baseName = path.basename(filePath)

    if (BARREL_FILENAMES.has(baseName)) {
      errors.push(`Barrel file forbidden under registry/base/: ${relPath}`)
    }

    if (SOURCE_EXTENSIONS_RE.test(baseName)) {
      if (stockBasenames.has(baseName)) {
        errors.push(
          `Authored file collides with stock shadcn/ui filename "${baseName}": ${relPath}`,
        )
      }

      const content = fs.readFileSync(filePath, "utf8")
      const parsedSource = parseWithParents(content, relPath)
      const specifiers = extractImportSpecifiers(parsedSource)
      for (const spec of specifiers) {
        const importError = validateImportSpecifier(spec, relPath)
        if (importError !== null) {
          errors.push(importError)
        }
        const layerError = validateLayerImport(relPath, spec, {
          foundationUiNames,
          stockUiNames,
        })
        if (layerError !== null) {
          errors.push(layerError)
        }
      }

      errors.push(
        ...validateNoBaseUiDataSelectedVariant(content, relPath, parsedSource),
      )
      errors.push(
        ...validateNoOverlayShellDataSlotOverride(
          content,
          relPath,
          parsedSource,
        ),
      )
      errors.push(
        ...validateVerticalSeparatorAlignment(content, relPath, parsedSource),
      )
      errors.push(
        ...validateOverflowYAutoHorizontalClearance(
          content,
          relPath,
          parsedSource,
        ),
      )
      errors.push(
        ...validateHeaderAndIndicatorCssInvariants(
          content,
          relPath,
          parsedSource,
        ),
      )
    }
  }

  const devFiles = walkFiles(devDir)
  for (const filePath of devFiles) {
    const baseName = path.basename(filePath)
    if (!SOURCE_EXTENSIONS_RE.test(baseName)) {
      continue
    }
    const relPath = toPosixPath(path.relative(rootDir, filePath))
    const content = fs.readFileSync(filePath, "utf8")
    errors.push(...validateVerticalSeparatorAlignment(content, relPath))
  }

  const manifestEntries = discoverManifestPaths()
  if (manifestEntries.length === 0) {
    errors.push("No per-item *.manifest.json files found under registry/base/")
  }

  for (const { fullPath } of manifestEntries) {
    const relManifest = toPosixPath(path.relative(rootDir, fullPath))
    const item = JSON.parse(fs.readFileSync(fullPath, "utf8"))

    if (item.type === "registry:example") {
      errors.push(
        `Manifest "${item.name}" uses forbidden type "registry:example" (use "registry:component"): ${relManifest}`,
      )
    }

    errors.push(...validateManifestItemMetadata(item, relManifest))

    for (const depField of ["dependencies", "devDependencies"]) {
      for (const dep of item[depField] ?? []) {
        if (isForbiddenSpecifier(dep)) {
          errors.push(
            `Forbidden package "${dep}" in ${relManifest} (${depField})`,
          )
        }
      }
    }

    for (const regDep of item.registryDependencies ?? []) {
      const regDepError = validateManifestRegistryDependency(
        regDep,
        relManifest,
      )
      if (regDepError !== null) {
        errors.push(regDepError)
      }
    }

    for (const file of item.files ?? []) {
      const targetFullPath = path.join(rootDir, file.path)
      if (!fs.existsSync(targetFullPath)) {
        errors.push(
          `Manifest ${relManifest} references missing file: ${file.path}`,
        )
      }

      if (SOURCE_EXTENSIONS_RE.test(file.path)) {
        if (file.type === "registry:file" || file.type === "registry:item") {
          errors.push(
            `Forbidden type "${file.type}" on TypeScript/React file "${file.path}" in ${relManifest}`,
          )
        }
      }

      const fileBase = path.basename(file.path)
      if (BARREL_FILENAMES.has(fileBase)) {
        errors.push(
          `Manifest ${relManifest} emits forbidden barrel file: ${file.path}`,
        )
      }
      if (stockBasenames.has(fileBase)) {
        errors.push(
          `Manifest ${relManifest} collides with stock primitive filename "${fileBase}": ${file.path}`,
        )
      }
    }
  }

  errors.push(
    ...validateManifestFilesCoverage(manifestEntries, registryFiles, rootDir),
  )

  const assembledRegistry = assembleRegistryObject()
  const itemByName = new Map(
    assembledRegistry.items.map((item) => [item.name, item]),
  )
  errors.push(
    ...validateManifestDependencySync(assembledRegistry.items, {
      rootDir,
      stockUiNames,
    }),
  )
  errors.push(
    ...validateCapabilityIsolation(itemByName, {
      rootDir,
      strictRuleKeys: true,
    }),
  )

  const expected = serializeRegistry(assembledRegistry)
  if (!fs.existsSync(rootRegistryPath)) {
    errors.push(
      "Missing root registry.json (run `pnpm registry:sync` to generate)",
    )
  } else {
    const actual = fs.readFileSync(rootRegistryPath, "utf8")
    if (actual !== expected) {
      errors.push(
        "Root registry.json is out of sync with per-item manifests (run `pnpm registry:sync`)",
      )
    }
  }

  if (errors.length > 0) {
    console.error("Registry invariant check failed:\n")
    for (const err of errors) {
      console.error(`  - ${err}`)
    }
    process.exit(1)
  }

  console.log(
    `Registry invariants passed (${manifestEntries.length} item manifest(s) verified).`,
  )
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main()
}
