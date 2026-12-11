import fs from "node:fs"
import path from "node:path"
import ts from "typescript"

import { ICON_LIBRARY_PACKAGES } from "./capability-isolation.mjs"
import {
  collectSpreadObjects,
  getLineNumber,
  parseWithParents,
  resolveLexicalBindings,
  resolveLexicalPropertyName,
  resolveStaticKeyExpr,
  unwrapTypeExpressions,
} from "./css-invariants-ast.mjs"
import {
  extractImportSpecifiers,
  FORBIDDEN_PACKAGES,
  getRegistryLayerRoot,
  INTERNAL_GITHUB_PREFIX,
  isPackageMatch,
  registryPathToConsumerAlias,
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  stripSourceExtension,
  toPosixPath,
} from "./registry-scan.mjs"

export const CORE_STYLE_HELPER_PACKAGES = Object.freeze([
  "cn",
  "clsx",
  "tailwind-merge",
  "class-variance-authority",
  "tailwindcss",
  "tw-animate-css",
])

export const CORE_FORBIDDEN_STYLE_ALIASES = Object.freeze(["@/lib/utils"])

export const CORE_ALWAYS_FORBIDDEN_PACKAGES = Object.freeze([
  ...CORE_STYLE_HELPER_PACKAGES,
  ...ICON_LIBRARY_PACKAGES,
  ...FORBIDDEN_PACKAGES,
])

export const CORE_FORBIDDEN_ROOT_BARRELS = Object.freeze(
  new Set(["@base-ui/react", "date-fns", "@systheme/time"]),
)

const STYLESHEET_IMPORT_RE = /\.(?:css|scss|sass|less|styl)(?:\?.*)?$/i

// Variant-colon matcher requires a utility token immediately after `:` so CSS
// media queries like `(hover: hover)` and `(any-hover: hover)` never trigger.
const CORE_TAILWIND_VARIANT_RE =
  /(?:^|\s)(?:before|after|hover|focus|focus-visible|dark|motion-safe|motion-reduce|contrast-more|forced-colors):[a-zA-Z[!]|(?:data|aria|has|group|peer)-\[[^\]]+\]:|\*\*:|\[:where\(&/

const CORE_TAILWIND_SINGLE_TOKEN_RE =
  /(?:^|\s)(?:backdrop-blur-[a-z0-9[\]-]+|pointer-events-none|grid-cols-\[[^\]]+\]|\[transform:translate3d\([^)]+\)\]|h-dvh)(?=$|\s)/

const CORE_TAILWIND_MULTI_UTILITY_RE =
  /(?:^|\s)(?:bg-[a-z]|border-[a-z]|shadow-[a-z]|rounded-[a-z]|px-\d|py-\d|w-full)/

const CORE_TAILWIND_EXACT_UTILITY_RE =
  /^(?:bg-[a-z][a-z0-9/-]*|border(?:-[trblxyse])?-[a-z0-9/-]+|shadow-(?:2xs|xs|sm|md|lg|xl|2xl|none)|rounded(?:-[trblse]{1,2})?-(?:none|xs|sm|md|lg|xl|2xl|3xl|full)|-?(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(?:\d+(?:\.\d+)?|px|auto|\[[^\]]+\])|(?:items|content|justify|justify-items|justify-self|self|place-items|place-content|place-self)-(?:start|end|center|between|around|evenly|stretch|baseline|auto)|flex-(?:row|col|row-reverse|col-reverse|wrap|nowrap|wrap-reverse|1|auto|initial|none|grow|shrink)|grid-(?:cols|rows)-(?:\d+|none|subgrid|\[[^\]]+\])|(?:col|row)-span-(?:\d+|full)|(?:w|h|size|min-w|max-w|min-h|max-h)-(?:\d+(?:\.\d+)?|px|full|screen|dvh|svh|lvh|fit|min|max|auto|xs|sm|md|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|none|\[[^\]]+\])|-?(?:inset|inset-x|inset-y|top|right|bottom|left|start|end)-(?:\d+(?:\.\d+)?|px|full|auto|\[[^\]]+\])|z-(?:\d+|auto|\[[^\]]+\])|overflow(?:-[xy])?-(?:auto|hidden|clip|visible|scroll)|text-(?:2xs|xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl|left|center|right|justify|start|end|wrap|nowrap|balance|pretty|foreground|muted-foreground|primary|secondary|destructive|accent-foreground|card-foreground|popover-foreground)|font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black|sans|serif|mono)|leading-(?:none|tight|snug|normal|relaxed|loose|\d+)|tracking-(?:tighter|tight|normal|wide|wider|widest)|whitespace-(?:normal|nowrap|pre|pre-line|pre-wrap|break-spaces)|opacity-\d+|shrink-0|grow-0|sr-only|truncate|cursor-(?:pointer|default|not-allowed|grab|grabbing)|select-(?:none|text|all|auto))$/

const CORE_TAILWIND_BARE_LAYOUT_TOKENS = new Set([
  "flex",
  "inline-flex",
  "grid",
  "inline-grid",
  "block",
  "inline-block",
  "hidden",
  "relative",
  "absolute",
  "fixed",
  "sticky",
  "static",
  "border",
  "rounded",
  "shadow",
  "grow",
  "shrink",
  "underline",
  "italic",
  "uppercase",
  "lowercase",
  "capitalize",
  "antialiased",
])

const STITCH_FORBIDDEN_PREFIX_RE =
  /^--(?:color|font|text|leading|tracking|font-weight|radius|spacing|rounded)-/

const STITCH_FORBIDDEN_CSS_DECL_RE =
  /(?:^|[\s;{])(?:--(?:color|font|text|leading|tracking|font-weight|radius|spacing|rounded)-[a-z0-9-]+|--spacing)\s*:/i

const BARE_SPACING_VAR_RE = /var\(\s*--spacing\s*\)/g

const DIAGNOSTIC_CALL_NAMES = new Set(["warnDevOnce"])
const DIAGNOSTIC_CONSOLE_METHODS = new Set(["warn", "error"])
const DIAGNOSTIC_ERROR_CTORS = new Set(["Error", "TypeError", "RangeError"])

function getCoreModuleKind(relPosix) {
  if (!SOURCE_EXTENSIONS_RE.test(relPosix)) {
    return null
  }
  if (relPosix.startsWith("registry/core/lib/")) {
    return "lib"
  }
  if (relPosix.startsWith("registry/core/hooks/")) {
    return "hooks"
  }
  if (relPosix.startsWith("registry/core/providers/")) {
    return "providers"
  }
  return null
}

function isTypeOnlyImportDeclaration(stmt) {
  const clause = stmt.importClause
  if (!clause) {
    return false
  }
  if (clause.isTypeOnly) {
    return true
  }
  if (clause.name) {
    return false
  }
  const nb = clause.namedBindings
  if (!nb) {
    return false
  }
  if (ts.isNamespaceImport(nb)) {
    return false
  }
  if (ts.isNamedImports(nb)) {
    return (
      nb.elements.length > 0 && nb.elements.every((elem) => elem.isTypeOnly)
    )
  }
  return false
}

function isTypeOnlyExportDeclaration(stmt) {
  if (stmt.isTypeOnly) {
    return true
  }
  const clause = stmt.exportClause
  if (!clause || ts.isNamespaceExport(clause)) {
    return false
  }
  if (ts.isNamedExports(clause)) {
    return (
      clause.elements.length > 0 &&
      clause.elements.every((elem) => elem.isTypeOnly)
    )
  }
  return false
}

function isStringChunkNode(node) {
  return (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node) ||
    ts.isTemplateTail(node)
  )
}

function isTypeOrModuleSpecifierContext(node) {
  let current = node.parent
  while (current) {
    if (
      ts.isImportDeclaration(current) ||
      ts.isExportDeclaration(current) ||
      ts.isLiteralTypeNode(current) ||
      ts.isTemplateLiteralTypeNode(current) ||
      ts.isImportTypeNode(current)
    ) {
      return true
    }
    if (
      ts.isCallExpression(current) &&
      current.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      return true
    }
    if (
      ts.isExpression(current) &&
      !ts.isTemplateExpression(current) &&
      !ts.isTemplateSpan(current) &&
      !ts.isParenthesizedExpression(current)
    ) {
      return false
    }
    current = current.parent
  }
  return false
}

function isInsideDiagnosticMessage(node) {
  let current = node.parent
  while (current) {
    if (ts.isCallExpression(current)) {
      const callee = unwrapTypeExpressions(current.expression)
      if (callee && ts.isIdentifier(callee)) {
        if (DIAGNOSTIC_CALL_NAMES.has(callee.text)) {
          return true
        }
      } else if (
        callee &&
        ts.isPropertyAccessExpression(callee) &&
        ts.isIdentifier(callee.expression) &&
        callee.expression.text === "console" &&
        DIAGNOSTIC_CONSOLE_METHODS.has(callee.name.text)
      ) {
        return true
      }
    } else if (ts.isNewExpression(current)) {
      const ctor = unwrapTypeExpressions(current.expression)
      if (
        ctor &&
        ts.isIdentifier(ctor) &&
        DIAGNOSTIC_ERROR_CTORS.has(ctor.text)
      ) {
        return true
      }
    }
    current = current.parent
  }
  return false
}

function isSetPropertyCallee(rawExpr) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr) {
    return false
  }
  if (ts.isPropertyAccessExpression(expr)) {
    return expr.name.text === "setProperty"
  }
  if (ts.isElementAccessExpression(expr)) {
    return resolveStaticKeyExpr(expr.argumentExpression) === "setProperty"
  }
  return false
}

function resolveStaticStringNodes(rawExpr, visited = new Set()) {
  const expr = unwrapTypeExpressions(rawExpr)
  if (!expr || visited.has(expr)) {
    return []
  }
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return [{ text: expr.text, chunkNode: expr }]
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
    const results = []
    for (const { initializer } of bindings) {
      results.push(...resolveStaticStringNodes(initializer, nextVisited))
    }
    return results
  }
  if (ts.isConditionalExpression(expr)) {
    return [
      ...resolveStaticStringNodes(expr.whenTrue, visited),
      ...resolveStaticStringNodes(expr.whenFalse, visited),
    ]
  }
  return []
}

function validateCoreSpecifier(spec, isTypeOnly, node, sourceFile, relPosix) {
  const line = getLineNumber(sourceFile, node)
  const alwaysForbiddenPkg = CORE_ALWAYS_FORBIDDEN_PACKAGES.find((pkg) =>
    isPackageMatch(spec, pkg),
  )
  if (alwaysForbiddenPkg !== undefined) {
    return `[core-purity-c1] Forbidden style/UI/icon package "${spec}" in core module ${relPosix}:${line}.`
  }
  if (STYLESHEET_IMPORT_RE.test(spec)) {
    return `[core-purity-c1] Forbidden stylesheet import "${spec}" in core module ${relPosix}:${line}.`
  }
  const normalizedSpec = stripSourceExtension(spec)
  const forbiddenStyleAlias = CORE_FORBIDDEN_STYLE_ALIASES.find(
    (alias) => normalizedSpec === alias || spec.startsWith(`${alias}/`),
  )
  if (forbiddenStyleAlias !== undefined) {
    return `[core-purity-c1] Forbidden style-helper alias import "${spec}" in core module ${relPosix}:${line}.`
  }
  if (spec.startsWith("@/components/ui/") || spec.startsWith("@/components/")) {
    return `[core-purity-c1] Forbidden UI/component alias import "${spec}" in core module ${relPosix}:${line}.`
  }
  if (CORE_FORBIDDEN_ROOT_BARRELS.has(spec)) {
    return `[core-purity-c1] Forbidden root barrel import "${spec}" in core module ${relPosix}:${line}.`
  }
  if (spec.startsWith("@base-ui/react/") && !isTypeOnly) {
    return `[core-purity-c1] Forbidden runtime "@base-ui/react/*" import "${spec}" in core module ${relPosix}:${line} — use "import type" only.`
  }
  return null
}

function hasForbiddenTailwindString(text) {
  if (CORE_TAILWIND_VARIANT_RE.test(text)) {
    return true
  }
  if (CORE_TAILWIND_SINGLE_TOKEN_RE.test(text)) {
    return true
  }
  const trimmed = text.trim()
  if (trimmed.length === 0) {
    return false
  }
  if (CORE_TAILWIND_EXACT_UTILITY_RE.test(trimmed)) {
    return true
  }
  if (!/\s/.test(trimmed)) {
    return false
  }
  if (CORE_TAILWIND_MULTI_UTILITY_RE.test(text)) {
    return true
  }
  // Ignore CSS queries/selectors/declarations (parentheses, brackets with attrs, braces, semicolons, colons without variant prefix).
  if (/[();{}]/.test(trimmed)) {
    return false
  }
  const tokens = trimmed.split(/\s+/)
  let recognizedCount = 0
  let unambiguousCount = 0
  for (const token of tokens) {
    if (CORE_TAILWIND_EXACT_UTILITY_RE.test(token)) {
      recognizedCount += 1
      unambiguousCount += 1
    } else if (CORE_TAILWIND_BARE_LAYOUT_TOKENS.has(token)) {
      recognizedCount += 1
    }
  }
  return recognizedCount >= 2 || unambiguousCount >= 1
}

function isStitchTokenName(name) {
  return name === "--spacing" || STITCH_FORBIDDEN_PREFIX_RE.test(name)
}

export function validateCoreTargetAgnosticPurity(
  source,
  relPath,
  parsedSourceFile,
) {
  const relPosix = toPosixPath(relPath)
  const coreKind = getCoreModuleKind(relPosix)
  if (coreKind === null) {
    return []
  }

  const errors = []
  if (
    (coreKind === "lib" || coreKind === "hooks") &&
    !relPosix.endsWith(".ts")
  ) {
    errors.push(
      `[core-purity-c1] Core ${coreKind} module ${relPosix} must use a .ts extension (JSX/JS files are forbidden in style-agnostic core).`,
    )
  } else if (
    coreKind === "providers" &&
    !relPosix.endsWith(".ts") &&
    !relPosix.endsWith(".tsx")
  ) {
    errors.push(
      `[core-purity-c1] Core provider module ${relPosix} must use a .ts or .tsx extension.`,
    )
  }

  const sourceFile = parsedSourceFile ?? parseWithParents(source, relPosix)
  const reportedStitchChunks = new Set()
  const stringChunks = []

  function visit(node) {
    // Rule C1: Import/export/dynamic-import specifiers
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      const err = validateCoreSpecifier(
        node.moduleSpecifier.text,
        isTypeOnlyImportDeclaration(node),
        node.moduleSpecifier,
        sourceFile,
        relPosix,
      )
      if (err !== null) {
        errors.push(err)
      }
      return
    }
    if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      const err = validateCoreSpecifier(
        node.moduleSpecifier.text,
        isTypeOnlyExportDeclaration(node),
        node.moduleSpecifier,
        sourceFile,
        relPosix,
      )
      if (err !== null) {
        errors.push(err)
      }
      return
    }
    if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      const err = validateCoreSpecifier(
        node.argument.literal.text,
        true,
        node.argument.literal,
        sourceFile,
        relPosix,
      )
      if (err !== null) {
        errors.push(err)
      }
      return
    }

    // Rule C1 (dynamic import) & Rule C3 (style.setProperty Stitch prefix check)
    if (ts.isCallExpression(node)) {
      if (
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments.length > 0 &&
        ts.isStringLiteralLike(node.arguments[0])
      ) {
        const err = validateCoreSpecifier(
          node.arguments[0].text,
          false,
          node.arguments[0],
          sourceFile,
          relPosix,
        )
        if (err !== null) {
          errors.push(err)
        }
      } else if (
        node.arguments.length >= 2 &&
        isSetPropertyCallee(node.expression)
      ) {
        for (const { text, chunkNode } of resolveStaticStringNodes(
          node.arguments[0],
        )) {
          const trimmed = text.trim()
          if (isStitchTokenName(trimmed)) {
            reportedStitchChunks.add(chunkNode)
            const line = getLineNumber(sourceFile, node)
            errors.push(
              `[core-purity-c3] Forbidden Google Stitch @theme token declaration "${trimmed}" via setProperty() in core module ${relPosix}:${line}.`,
            )
          }
        }
      }
    }

    // Rule C2 (JSX in headless core providers): forbid intrinsic tags and className/style props
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const isIntrinsicTag =
        (ts.isIdentifier(node.tagName) && /^[a-z]/.test(node.tagName.text)) ||
        ts.isJsxNamespacedName(node.tagName)
      if (isIntrinsicTag) {
        const tagName = node.tagName.getText(sourceFile)
        const line = getLineNumber(sourceFile, node)
        errors.push(
          `[core-purity-c2] Forbidden intrinsic DOM/SVG JSX element <${tagName}> in headless core module ${relPosix}:${line}.`,
        )
      }
      for (const attr of node.attributes.properties) {
        if (ts.isJsxAttribute(attr)) {
          const attrName = attr.name.getText(sourceFile)
          if (attrName === "className" || attrName === "style") {
            const line = getLineNumber(sourceFile, attr)
            errors.push(
              `[core-purity-c2] Forbidden JSX "${attrName}" attribute in headless core module ${relPosix}:${line}.`,
            )
          }
        } else if (ts.isJsxSpreadAttribute(attr)) {
          for (const spreadObj of collectSpreadObjects(attr.expression)) {
            for (const prop of spreadObj.properties) {
              const propName = ts.isShorthandPropertyAssignment(prop)
                ? prop.name.text
                : ts.isPropertyAssignment(prop)
                  ? resolveLexicalPropertyName(prop.name)
                  : null
              if (propName === "className" || propName === "style") {
                const line = getLineNumber(sourceFile, attr)
                errors.push(
                  `[core-purity-c2] Forbidden spread JSX "${propName}" attribute in headless core module ${relPosix}:${line}.`,
                )
              }
            }
          }
        }
      }
    }

    if (isStringChunkNode(node)) {
      stringChunks.push(node)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  for (const chunk of stringChunks) {
    if (
      isTypeOrModuleSpecifierContext(chunk) ||
      isInsideDiagnosticMessage(chunk)
    ) {
      continue
    }

    const text = chunk.text
    const line = getLineNumber(sourceFile, chunk)

    // Rule C2: Tailwind utility strings
    if (hasForbiddenTailwindString(text)) {
      errors.push(
        `[core-purity-c2] Forbidden Tailwind utility/variant string in core module ${relPosix}:${line} ("${text.slice(0, 80)}").`,
      )
    }

    // Rule C3: Google Stitch @theme prefix literals/declarations (skipping chunks already reported via setProperty)
    if (!reportedStitchChunks.has(chunk)) {
      const trimmed = text.trim()
      if (
        STITCH_FORBIDDEN_PREFIX_RE.test(trimmed) ||
        STITCH_FORBIDDEN_CSS_DECL_RE.test(text)
      ) {
        errors.push(
          `[core-purity-c3] Forbidden Google Stitch @theme token prefix in core module ${relPosix}:${line} ("${trimmed.slice(0, 80)}").`,
        )
      }
    }

    // Rule C3: Bare var(--spacing) without fallback
    BARE_SPACING_VAR_RE.lastIndex = 0
    while (BARE_SPACING_VAR_RE.exec(text) !== null) {
      errors.push(
        `[core-purity-c3] Bare "var(--spacing)" without fallback in core module ${relPosix}:${line} — emit "var(--spacing, 0.25rem)" for plain-CSS Style Target compatibility.`,
      )
    }
  }

  return errors
}

export function validateCoreManifestPurity(item, relManifest) {
  const relPosix = toPosixPath(relManifest)
  const manifestLayer = getRegistryLayerRoot(relPosix)
  if (manifestLayer === null || manifestLayer === "base") {
    return []
  }

  const errors = []
  const itemName = typeof item?.name === "string" ? item.name : relPosix

  if (manifestLayer === "core") {
    if (item?.type === "registry:style") {
      errors.push(
        `[core-purity-c3] Core manifest "${itemName}" (${relPosix}) must not use type "registry:style" (style manifests belong under a Style Target such as registry/shadcn/styles/).`,
      )
    }
    for (const file of item?.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      const filePosix = toPosixPath(file.path)
      if (!filePosix.startsWith("registry/core/")) {
        errors.push(
          `[core-purity-c3] Core manifest "${itemName}" (${relPosix}) must not claim non-core target file "${filePosix}".`,
        )
      }
    }
    if (item?.css !== undefined) {
      errors.push(
        `[core-purity-c3] Core manifest "${itemName}" (${relPosix}) must not declare a "css" block.`,
      )
    }
    if (item?.cssVars !== undefined) {
      errors.push(
        `[core-purity-c3] Core manifest "${itemName}" (${relPosix}) must not declare a "cssVars" block.`,
      )
    }
    return errors
  }

  for (const file of item?.files ?? []) {
    if (typeof file?.path !== "string") {
      continue
    }
    const filePosix = toPosixPath(file.path)
    const fileLayer = getRegistryLayerRoot(filePosix)
    if (
      fileLayer !== null &&
      fileLayer !== "core" &&
      fileLayer !== manifestLayer
    ) {
      errors.push(
        `[core-purity-c3] Cross-target isolation violation: "${manifestLayer}" manifest "${itemName}" (${relPosix}) must not claim file "${filePosix}" from sibling target "${fileLayer}".`,
      )
    }
  }

  return errors
}

export function validateCrossTargetIsolation(
  manifestEntries,
  { rootDir = ROOT_DIR, parsedSourceByRelPath, specifiersByRelPath } = {},
) {
  const errors = []
  const ownerLayerByItemName = new Map()
  const ownerLayersByAlias = new Map()

  for (const entry of manifestEntries) {
    const relPosix = toPosixPath(entry.relPath)
    const layer = getRegistryLayerRoot(relPosix)
    const item = entry.item
    if (layer === null || layer === "base" || typeof item?.name !== "string") {
      continue
    }
    ownerLayerByItemName.set(item.name, layer)
    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      const alias = registryPathToConsumerAlias(file.path)
      const fileLayer = getRegistryLayerRoot(file.path)
      if (alias && fileLayer !== null && fileLayer !== "base") {
        let owners = ownerLayersByAlias.get(alias)
        if (owners === undefined) {
          owners = new Set()
          ownerLayersByAlias.set(alias, owners)
        }
        owners.add(fileLayer)
      }
    }
  }

  for (const entry of manifestEntries) {
    const relPosix = toPosixPath(entry.relPath)
    const manifestLayer = getRegistryLayerRoot(relPosix)
    const item = entry.item
    if (
      manifestLayer === null ||
      manifestLayer === "base" ||
      typeof item?.name !== "string"
    ) {
      continue
    }

    for (const regDep of item.registryDependencies ?? []) {
      if (typeof regDep !== "string") {
        continue
      }
      if (regDep.startsWith(INTERNAL_GITHUB_PREFIX)) {
        const depName = regDep.slice(INTERNAL_GITHUB_PREFIX.length)
        const depLayer = ownerLayerByItemName.get(depName)
        if (depLayer === undefined) {
          continue
        }
        if (manifestLayer === "core" && depLayer !== "core") {
          errors.push(
            `[core-purity-c3] Core manifest "${item.name}" (${relPosix}) must not depend on "${depLayer}" target item "${regDep}".`,
          )
        } else if (
          manifestLayer !== "core" &&
          depLayer !== "core" &&
          depLayer !== manifestLayer
        ) {
          errors.push(
            `[core-purity-c3] Cross-target isolation violation: "${manifestLayer}" manifest "${item.name}" (${relPosix}) must not depend on "${depLayer}" target item "${regDep}".`,
          )
        }
      } else if (
        regDep.startsWith("http://") ||
        regDep.startsWith("https://")
      ) {
        errors.push(
          `[core-purity-c3] Manifest "${item.name}" (${relPosix}) must not declare external URL registryDependency "${regDep}".`,
        )
      } else if (manifestLayer === "core") {
        errors.push(
          `[core-purity-c3] Core manifest "${item.name}" (${relPosix}) must not depend on host UI target item "${regDep}".`,
        )
      }
    }

    if (manifestLayer === "core") {
      continue
    }

    for (const file of item.files ?? []) {
      if (typeof file?.path !== "string") {
        continue
      }
      const filePosix = toPosixPath(file.path)
      let specifiers
      if (typeof file.content === "string") {
        specifiers = extractImportSpecifiers(file.content, file.path)
      } else {
        const cachedSpecifiers = specifiersByRelPath?.get(filePosix)
        if (cachedSpecifiers !== undefined) {
          specifiers = cachedSpecifiers
        } else {
          const parsedSource = parsedSourceByRelPath?.get(filePosix)
          if (parsedSource !== undefined) {
            specifiers = extractImportSpecifiers(parsedSource, file.path)
          } else {
            const fullPath = path.join(rootDir, file.path)
            if (!fs.existsSync(fullPath)) {
              continue
            }
            specifiers = extractImportSpecifiers(
              fs.readFileSync(fullPath, "utf8"),
              file.path,
            )
          }
        }
      }

      for (const spec of specifiers) {
        if (!spec.startsWith("@/")) {
          continue
        }
        const normalized = stripSourceExtension(spec)
        const owners = ownerLayersByAlias.get(normalized)
        if (
          owners !== undefined &&
          !owners.has("core") &&
          !owners.has(manifestLayer)
        ) {
          const siblingTargets = [...owners].sort()
          const targetDesc =
            siblingTargets.length === 1
              ? `sibling target "${siblingTargets[0]}"`
              : `sibling targets ${siblingTargets.map((target) => `"${target}"`).join(", ")}`
          errors.push(
            `[core-purity-c3] Cross-target isolation violation: "${manifestLayer}" module "${filePosix}" must not import "${spec}" owned by ${targetDesc}.`,
          )
        }
      }
    }
  }

  return errors
}
