import fs from "node:fs"
import path from "node:path"
import ts from "typescript"

import { flattenManifestCss } from "../../../../scripts/lib/css-syntax.mjs"
import { validateManifestCssMirrorSync } from "../../../../scripts/lib/invariants/manifest-css-governance.mjs"
import {
  getStaticPropertyName,
  toPosixPath,
  unwrapTypeExpressions,
  walkFiles,
  type RegistryCatalog,
  type RegistryCatalogEntry,
  type RegistryItemLike,
} from "../../../../scripts/lib/registry-scan.mjs"
import {
  extractFencedCodeBlocks,
  type ExtractedCodeBlock,
} from "./mdx-examples"
import {
  isAstNode,
  parseMdxDocumentWithHeadings,
  readJsxStringAttr,
  type AstNode,
} from "./mdx-links"

export const JS_IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/

export type ReferenceCoverageDiagnosticKind =
  | "missing-doc"
  | "missing-source"
  | "missing-heading"
  | "heading-slug-mismatch"
  | "missing-signature"
  | "stale-export-heading"
  | "duplicate-home"
  | "missing-reexport-link"
  | "stale-reexport-config"
  | "stale-plumbing-export"
  | "unused-plumbing-export"
  | "invalid-type-table-path"
  | "missing-type-table-symbol"
  | "style-css-drift"
  | "undocumented-css-token"
  | "stale-css-token"
  | "undocumented-data-attribute"
  | "stale-data-attribute"
  | "stale-internal-allowlist"

export interface ReferenceCoverageDiagnostic {
  readonly kind: ReferenceCoverageDiagnosticKind
  readonly docPath?: string | undefined
  readonly sourcePath?: string | undefined
  readonly symbol?: string | undefined
  readonly line?: number | undefined
  readonly message: string
}

export interface ParsedHeadingNode {
  readonly depth: number
  readonly line: number
  readonly slug: string
  readonly plainText: string
  readonly inlineCodeOnly: string | null
  readonly h2Title: string
  readonly h2Code: string | null
}

export interface ParsedAutoTypeTable {
  readonly pathAttr: string
  readonly nameAttr: string
  readonly line: number
  readonly h2Title: string
  readonly h2Code: string | null
  readonly h3Symbol: string | null
}

export interface ParsedInstallTabs {
  readonly nameAttr: string
  readonly line: number
  readonly h2Code: string | null
}

export interface ParsedReferenceDoc {
  readonly docPath: string
  readonly content: string
  readonly headings: readonly ParsedHeadingNode[]
  readonly symbolHeadings: readonly (ParsedHeadingNode & {
    readonly symbol: string
  })[]
  readonly codeBlocks: readonly ExtractedCodeBlock[]
  readonly autoTypeTables: readonly ParsedAutoTypeTable[]
  readonly installTabs: readonly ParsedInstallTabs[]
  readonly linkUrls: ReadonlySet<string>
  readonly inlineCssTokens: ReadonlySet<string>
  readonly inlineDataAttrs: ReadonlySet<string>
  readonly tableCssTokens: readonly {
    readonly token: string
    readonly line: number
  }[]
  readonly tableDataAttrs: readonly {
    readonly attr: string
    readonly line: number
  }[]
}

const UPSTREAM_THEME_CSS_VARS: ReadonlySet<string> = new Set([
  "--available-height",
  "--border",
  "--container-7xl",
  "--drawer-snap-point-offset",
  "--drawer-swipe-movement-y",
  "--foreground",
  "--nested-drawers",
  "--popover",
  "--radius-lg",
  "--radius-xl",
  "--spacing",
  "--text-base",
  "--text-sm",
  "--text-xs",
])

const INTERNAL_CSS_VARS_BY_ITEM: ReadonlyMap<
  string,
  ReadonlySet<string>
> = new Map([
  ["calendar-adapter", new Set(["--calendar-nav-target"])],
  ["date-time-picker", new Set(["--occurrence-target"])],
  [
    "drawer-keyboard-shell",
    new Set([
      "--responsive-overlay-default-bottom-inset",
      "--responsive-overlay-resolved-bottom-inset",
    ]),
  ],
  ["drilldown", new Set(["--drilldown-reduced-motion"])],
  [
    "navbar",
    new Set([
      "--navbar-brand-height",
      "--navbar-control-h",
      "--navbar-control-px",
      "--navbar-edge-offset",
      "--navbar-gap",
      "--navbar-icon-size",
      "--navbar-parent-offset",
      "--navbar-pill-content-gutter",
      "--navbar-px",
      "--navbar-scrollport-height",
      "--navbar-slot-max-width",
      "--navbar-text",
      "--navbar-track-height",
      "--navbar-track-width",
    ]),
  ],
  ["overflow-list", new Set(["--overflow-trigger-width"])],
])

const SHARED_CROSS_COMPONENT_DATA_ATTRS: ReadonlySet<string> = new Set([
  "data-adaptive-defer",
  "data-adaptive-deferred",
  "data-adaptive-focus",
  "data-adaptive-inline",
  "data-adaptive-scroll",
  "data-adaptive-swapped",
  "data-base-ui-portal",
  "data-base-ui-swipe-ignore",
  "data-ending-style",
  "data-non-modal",
  "data-starting-style",
])

const UPSTREAM_HOST_DATA_ATTRS: ReadonlySet<string> = new Set([
  "data-checked",
  "data-closed",
  "data-disabled",
  "data-highlighted",
  "data-icon",
  "data-indeterminate",
  "data-index",
  "data-open",
  "data-popup-open",
  "data-unchecked",
])

const INTERNAL_DATA_ATTRS_BY_ITEM: ReadonlyMap<
  string,
  ReadonlySet<string>
> = new Map([
  [
    "faceted-filter",
    new Set([
      "data-announcement-seq",
      "data-faceted-filter-index",
      "data-label",
    ]),
  ],
  [
    "grid",
    new Set([
      "data-flow",
      "data-grid-corner-gate",
      "data-grid-gutter",
      "data-grid-mark-probe",
      "data-grid-mark-sized",
      "data-line",
      "data-seg-end",
      "data-seg-start",
    ]),
  ],
  [
    "grid-intersections",
    new Set([
      "data-grid-frame-probe",
      "data-grid-gap-probe",
      "data-grid-inset-box",
      "data-grid-inset-probe",
      "data-grid-probes",
      "data-grid-vis-probe",
    ]),
  ],
])

function expandBracePattern(pattern: string): string[] {
  const match = /\{([^{}]+)\}/.exec(pattern)
  if (!match) {
    return [pattern]
  }
  const prefix = pattern.slice(0, match.index)
  const suffix = pattern.slice(match.index + match[0].length)
  const expanded: string[] = []
  for (const alt of (match[1] ?? "").split(",")) {
    expanded.push(...expandBracePattern(`${prefix}${alt.trim()}${suffix}`))
  }
  return expanded
}

function collectPlainText(node: AstNode): string {
  if (typeof node.value === "string") {
    return node.value
  }
  if (!Array.isArray(node.children)) {
    return ""
  }
  return node.children
    .filter(isAstNode)
    .map((child) => collectPlainText(child))
    .join("")
}

function extractPureInlineCode(node: AstNode): string | null {
  if (!Array.isArray(node.children)) {
    return null
  }
  const meaningful = node.children.filter((child): child is AstNode => {
    if (!isAstNode(child)) {
      return false
    }
    return !(
      child.type === "text" &&
      typeof child.value === "string" &&
      child.value.trim().length === 0
    )
  })
  if (
    meaningful.length === 1 &&
    meaningful[0]?.type === "inlineCode" &&
    typeof meaningful[0].value === "string"
  ) {
    return meaningful[0].value.trim()
  }
  return null
}

function stripFencedBlocksForInlineScan(content: string): string {
  const lines = content.replaceAll("\r\n", "\n").split("\n")
  const out: string[] = []
  let inFence = false
  let fenceChar = ""
  let fenceLen = 0

  for (const line of lines) {
    const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (match) {
      const marker = match[1] ?? ""
      const trailing = match[2] ?? ""
      if (!inFence) {
        if (marker[0] !== "`" || !trailing.includes("`")) {
          inFence = true
          fenceChar = marker[0] ?? "`"
          fenceLen = marker.length
          out.push("")
          continue
        }
      } else if (
        marker[0] === fenceChar &&
        marker.length >= fenceLen &&
        trailing.trim().length === 0
      ) {
        inFence = false
        fenceChar = ""
        fenceLen = 0
        out.push("")
        continue
      }
    }
    out.push(inFence ? "" : line)
  }

  return out.join("\n")
}

function scanInlineTokensOnSlice(
  text: string,
  onCssToken: (token: string) => void,
  onDataAttr: (attr: string) => void,
): void {
  for (const span of text.matchAll(/`([^`\n]+)`/g)) {
    const inner = span[1] ?? ""
    for (const m of inner.matchAll(
      /(?<![a-zA-Z0-9_-])(--[a-z0-9_{},-]+)(?![a-zA-Z0-9_-])/g,
    )) {
      const raw = m[1] ?? ""
      if (raw.endsWith("-") || raw.endsWith("-*")) {
        continue
      }
      for (const item of raw.includes("{") ? expandBracePattern(raw) : [raw]) {
        onCssToken(item)
      }
    }
    for (const m of inner.matchAll(
      /(?<![a-zA-Z0-9_-])(data-[a-z0-9_{},-]+)(?![a-zA-Z0-9_-])/g,
    )) {
      const raw = m[1] ?? ""
      if (raw.endsWith("-") || raw.endsWith("-*")) {
        continue
      }
      for (const item of raw.includes("{") ? expandBracePattern(raw) : [raw]) {
        onDataAttr(item)
      }
    }
  }
}

function extractInlineTokensAndAttrs(content: string): {
  readonly inlineCssTokens: ReadonlySet<string>
  readonly inlineDataAttrs: ReadonlySet<string>
  readonly tableCssTokens: readonly {
    readonly token: string
    readonly line: number
  }[]
  readonly tableDataAttrs: readonly {
    readonly attr: string
    readonly line: number
  }[]
} {
  const stripped = stripFencedBlocksForInlineScan(content)
  const inlineCssTokens = new Set<string>()
  const inlineDataAttrs = new Set<string>()
  const tableCssTokens: Array<{
    readonly token: string
    readonly line: number
  }> = []
  const tableDataAttrs: Array<{
    readonly attr: string
    readonly line: number
  }> = []

  const lines = stripped.split("\n")
  let inContractSection = false
  let inTokenSubsection = false

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? ""
    const lineNum = i + 1

    if (/^## /.test(line)) {
      inContractSection = /CSS|Token|Data Attr/i.test(line)
      inTokenSubsection = false
    } else if (/^### /.test(line)) {
      inTokenSubsection = /Token/i.test(line)
    }

    scanInlineTokensOnSlice(
      line,
      (token) => inlineCssTokens.add(token),
      (attr) => inlineDataAttrs.add(attr),
    )

    if (
      (inContractSection || inTokenSubsection) &&
      line.trim().startsWith("|")
    ) {
      const firstCell = line.split("|")[1] ?? ""
      scanInlineTokensOnSlice(
        firstCell,
        (token) => tableCssTokens.push({ token, line: lineNum }),
        (attr) => tableDataAttrs.push({ attr, line: lineNum }),
      )
    }
  }

  return { inlineCssTokens, inlineDataAttrs, tableCssTokens, tableDataAttrs }
}

export function parseReferenceDoc(
  docPath: string,
  content: string,
): ParsedReferenceDoc {
  const { tree, lineOffset } = parseMdxDocumentWithHeadings(content)
  const codeBlocks = extractFencedCodeBlocks(docPath, content)

  const headings: ParsedHeadingNode[] = []
  const symbolHeadings: Array<ParsedHeadingNode & { readonly symbol: string }> =
    []
  const autoTypeTables: ParsedAutoTypeTable[] = []
  const installTabs: ParsedInstallTabs[] = []
  const linkUrls = new Set<string>()
  const definitions = new Map<string, string>()

  const collectDefinitions = (node: AstNode) => {
    if (
      node.type === "definition" &&
      typeof node.identifier === "string" &&
      typeof node.url === "string"
    ) {
      definitions.set(node.identifier.toLowerCase(), node.url)
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        if (isAstNode(child)) {
          collectDefinitions(child)
        }
      }
    }
  }
  collectDefinitions(tree)

  let currentH2Title = ""
  let currentH2Code: string | null = null
  let currentH3Symbol: string | null = null

  const visit = (node: AstNode) => {
    const startLine = (node.position?.start?.line ?? 1) + lineOffset

    if (node.type === "heading" && typeof node.depth === "number") {
      const slugVal = node.data?.hProperties?.id
      const slug = typeof slugVal === "string" ? slugVal : ""
      const plainText = collectPlainText(node).trim()
      const inlineCodeOnly = extractPureInlineCode(node)

      if (node.depth === 2) {
        currentH2Title = plainText
        currentH2Code = inlineCodeOnly
        currentH3Symbol = null
      } else if (
        (node.depth === 3 || node.depth === 4) &&
        inlineCodeOnly !== null &&
        JS_IDENTIFIER_RE.test(inlineCodeOnly)
      ) {
        currentH3Symbol = inlineCodeOnly
      } else if (node.depth === 3) {
        currentH3Symbol = null
      }

      const headingEntry: ParsedHeadingNode = {
        depth: node.depth,
        line: startLine,
        slug,
        plainText,
        inlineCodeOnly,
        h2Title: currentH2Title,
        h2Code: currentH2Code,
      }
      headings.push(headingEntry)

      if (
        (node.depth === 3 || node.depth === 4) &&
        inlineCodeOnly !== null &&
        JS_IDENTIFIER_RE.test(inlineCodeOnly)
      ) {
        symbolHeadings.push({ ...headingEntry, symbol: inlineCodeOnly })
      }
    } else if (
      (node.type === "mdxJsxFlowElement" ||
        node.type === "mdxJsxTextElement") &&
      node.name === "auto-type-table"
    ) {
      autoTypeTables.push({
        pathAttr: readJsxStringAttr(node, "path") ?? "",
        nameAttr: readJsxStringAttr(node, "name") ?? "",
        line: startLine,
        h2Title: currentH2Title,
        h2Code: currentH2Code,
        h3Symbol: currentH3Symbol,
      })
    } else if (
      (node.type === "mdxJsxFlowElement" ||
        node.type === "mdxJsxTextElement") &&
      node.name === "InstallTabs"
    ) {
      const nameAttr = readJsxStringAttr(node, "name")
      if (nameAttr !== null) {
        installTabs.push({ nameAttr, line: startLine, h2Code: currentH2Code })
      }
    } else if (node.type === "link" && typeof node.url === "string") {
      linkUrls.add(node.url.trim())
    } else if (
      node.type === "linkReference" &&
      typeof node.identifier === "string"
    ) {
      const resolved = definitions.get(node.identifier.toLowerCase())
      if (resolved !== undefined) {
        linkUrls.add(resolved.trim())
      }
    } else if (
      (node.type === "mdxJsxFlowElement" ||
        node.type === "mdxJsxTextElement") &&
      node.name === "a"
    ) {
      const href = readJsxStringAttr(node, "href")
      if (href !== null) {
        linkUrls.add(href.trim())
      }
    }

    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        if (isAstNode(child)) {
          visit(child)
        }
      }
    }
  }
  visit(tree)

  const { inlineCssTokens, inlineDataAttrs, tableCssTokens, tableDataAttrs } =
    extractInlineTokensAndAttrs(content)

  return {
    docPath,
    content,
    headings,
    symbolHeadings,
    codeBlocks,
    autoTypeTables,
    installTabs,
    linkUrls,
    inlineCssTokens,
    inlineDataAttrs,
    tableCssTokens,
    tableDataAttrs,
  }
}

function collectStyleSectionRange(
  doc: ParsedReferenceDoc,
  styleName: string,
): { readonly heading: ParsedHeadingNode; readonly endLine: number } | null {
  const headingIndex = doc.headings.findIndex(
    (h) => h.depth === 2 && h.inlineCodeOnly === styleName,
  )
  if (headingIndex < 0) {
    return null
  }
  const heading = doc.headings[headingIndex]!
  let endLine = Number.POSITIVE_INFINITY
  for (let i = headingIndex + 1; i < doc.headings.length; i += 1) {
    const next = doc.headings[i]!
    if (next.depth <= 2) {
      endLine = next.line
      break
    }
  }
  return { heading, endLine }
}

function resolveStaticStringExpression(
  expr: ts.Expression | undefined,
  checker: ts.TypeChecker,
  seen = new Set<ts.Symbol>(),
): string | null {
  const unwrapped = unwrapTypeExpressions(expr)
  if (!unwrapped) {
    return null
  }
  if (ts.isStringLiteralLike(unwrapped)) {
    return unwrapped.text
  }
  if (ts.isIdentifier(unwrapped)) {
    const sym = checker.getSymbolAtLocation(unwrapped)
    if (!sym || seen.has(sym)) {
      return null
    }
    const decl = sym.valueDeclaration
    if (
      decl &&
      ts.isVariableDeclaration(decl) &&
      ts.isVariableDeclarationList(decl.parent) &&
      (decl.parent.flags & ts.NodeFlags.Const) !== 0 &&
      decl.initializer
    ) {
      seen.add(sym)
      return resolveStaticStringExpression(decl.initializer, checker, seen)
    }
  }
  return null
}

function resolvePropertyKeyString(
  name: ts.PropertyName,
  checker: ts.TypeChecker,
): string | null {
  const staticName = getStaticPropertyName(name)
  if (staticName !== null) {
    return staticName
  }
  if (ts.isComputedPropertyName(name)) {
    return resolveStaticStringExpression(name.expression, checker)
  }
  return null
}

function extractCssVarsFromSourceFile(sf: ts.SourceFile): ReadonlySet<string> {
  const vars = new Set<string>()
  const scan = (text: string) => {
    for (const match of text.matchAll(
      /(?<![a-zA-Z0-9_-])(--[a-z][a-z0-9-]+)(?![a-zA-Z0-9_-])/g,
    )) {
      const token = match[1] ?? ""
      if (!token.endsWith("-")) {
        vars.add(token)
      }
    }
  }
  const visit = (node: ts.Node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      scan(node.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return vars
}

function extractDataAttrsFromSourceFile(
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
): ReadonlySet<string> {
  const attrs = new Set<string>()
  const recordIfDataAttr = (name: string | null) => {
    if (name !== null && name.startsWith("data-") && !name.endsWith("-")) {
      attrs.add(name)
    }
  }

  const visit = (node: ts.Node) => {
    if (ts.isJsxAttribute(node)) {
      recordIfDataAttr(node.name.getText(sf))
    } else if (ts.isPropertyAssignment(node)) {
      recordIfDataAttr(resolvePropertyKeyString(node.name, checker))
    } else if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      (node.expression.name.text === "setAttribute" ||
        node.expression.name.text === "removeAttribute") &&
      node.arguments.length >= 1
    ) {
      recordIfDataAttr(
        resolveStaticStringExpression(node.arguments[0], checker),
      )
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return attrs
}

function extractCssVarsFromManifestCss(cssObj: unknown): ReadonlySet<string> {
  const vars = new Set<string>()
  if (!cssObj || typeof cssObj !== "object") {
    return vars
  }
  for (const rule of flattenManifestCss(cssObj)) {
    for (const [prop, val] of rule.declarations) {
      if (prop.startsWith("--") && !prop.endsWith("-")) {
        vars.add(prop)
      }
      for (const match of val.matchAll(/var\(\s*(--[a-z][a-z0-9-]*)/g)) {
        const token = match[1] ?? ""
        if (!token.endsWith("-")) {
          vars.add(token)
        }
      }
    }
  }
  return vars
}

function extractUtilityClassesFromManifestCss(
  cssObj: unknown,
): ReadonlySet<string> {
  const classes = new Set<string>()
  if (!cssObj || typeof cssObj !== "object") {
    return classes
  }
  for (const rule of flattenManifestCss(cssObj)) {
    for (const match of rule.rawSelector.matchAll(
      /(?<![a-zA-Z0-9_-])(\.[a-z][a-z0-9-]+)/g,
    )) {
      classes.add(match[1] ?? "")
    }
  }
  return classes
}

function buildCodeCorpusForReverseCheck(
  rootDir: string,
  program: ts.Program,
  items: readonly RegistryItemLike[],
): string {
  const parts: string[] = []
  const registryPrefix = `${toPosixPath(path.normalize(path.join(rootDir, "registry")))}/`
  for (const sf of program.getSourceFiles()) {
    if (toPosixPath(path.normalize(sf.fileName)).startsWith(registryPrefix)) {
      parts.push(sf.getFullText())
    }
  }
  for (const item of items) {
    if (item.css) {
      parts.push(JSON.stringify(item.css))
    }
  }
  const srcDir = path.join(rootDir, "src")
  for (const filePath of walkFiles(srcDir)) {
    if (/\.(ts|tsx|css)$/.test(filePath)) {
      parts.push(fs.readFileSync(filePath, "utf8"))
    }
  }
  return parts.join("\n")
}

export interface ValidateNonExportContractsResult {
  readonly styleManifestsChecked: readonly string[]
  readonly publicCssTokensChecked: number
  readonly publicDataAttributesChecked: number
}

export function validateNonExportContracts(options: {
  readonly rootDir: string
  readonly catalog: RegistryCatalog<RegistryItemLike>
  readonly items: readonly RegistryItemLike[]
  readonly program: ts.Program
  readonly checker: ts.TypeChecker
  readonly parsedDocs: ReadonlyMap<string, ParsedReferenceDoc>
  readonly hooksDocPath: string
  readonly stylesDocPath: string
  readonly diagnostics: ReferenceCoverageDiagnostic[]
}): ValidateNonExportContractsResult {
  const {
    rootDir,
    catalog,
    items,
    program,
    checker,
    parsedDocs,
    hooksDocPath,
    stylesDocPath,
    diagnostics,
  } = options

  // 1. Validate BOTH registry:style manifests against stylesDocPath
  const stylesDoc = parsedDocs.get(stylesDocPath)
  const stylesProse = stylesDoc
    ? stripFencedBlocksForInlineScan(stylesDoc.content)
    : ""
  const styleManifestsChecked: string[] = []
  for (const styleEntry of catalog.byKind["style"]) {
    styleManifestsChecked.push(styleEntry.name)
    if (!stylesDoc) {
      continue
    }
    const section = collectStyleSectionRange(stylesDoc, styleEntry.name)
    if (!section) {
      diagnostics.push({
        kind: "style-css-drift",
        docPath: stylesDocPath,
        symbol: styleEntry.name,
        message: `Styles Reference page "${stylesDocPath}" is missing a \`## \`${styleEntry.name}\`\` section.`,
      })
      continue
    }

    const hasInstallTabs = stylesDoc.installTabs.some(
      (tab) =>
        tab.nameAttr === styleEntry.name &&
        tab.line > section.heading.line &&
        tab.line < section.endLine,
    )
    if (!hasInstallTabs) {
      diagnostics.push({
        kind: "style-css-drift",
        docPath: stylesDocPath,
        symbol: styleEntry.name,
        line: section.heading.line,
        message: `Section \`## \`${styleEntry.name}\`\` in "${stylesDocPath}" is missing \`<InstallTabs name="${styleEntry.name}" />\`.`,
      })
    }

    const sectionCssBlocks = stylesDoc.codeBlocks.filter(
      (block) =>
        block.classification.kind === "non-ts" &&
        block.classification.lang === "css" &&
        block.fenceStartLine > section.heading.line &&
        block.fenceStartLine < section.endLine,
    )
    const combinedSectionCss = sectionCssBlocks.map((b) => b.code).join("\n\n")
    const manifestRelPath = `registry/shadcn/styles/${styleEntry.name}.manifest.json`
    const mirrorErrors = validateManifestCssMirrorSync(
      [
        {
          relPath: manifestRelPath,
          item: {
            name: styleEntry.name,
            css: styleEntry.item.css ? { ...styleEntry.item.css } : undefined,
          },
        },
      ],
      combinedSectionCss,
      { indexCssPath: stylesDocPath },
    )
    for (const err of mirrorErrors) {
      diagnostics.push({
        kind: "style-css-drift",
        docPath: stylesDocPath,
        sourcePath: manifestRelPath,
        symbol: styleEntry.name,
        line: section.heading.line,
        message: `Style manifest "${styleEntry.name}" drifted from "${stylesDocPath}": ${err}`,
      })
    }

    for (const utilityClass of extractUtilityClassesFromManifestCss(
      styleEntry.item.css,
    )) {
      const strippedClass = utilityClass.slice(1)
      if (
        !stylesProse.includes(utilityClass) &&
        !stylesProse.includes(`\`${strippedClass}\``)
      ) {
        diagnostics.push({
          kind: "style-css-drift",
          docPath: stylesDocPath,
          sourcePath: manifestRelPath,
          symbol: utilityClass,
          line: section.heading.line,
          message: `Utility class "${utilityClass}" from "${manifestRelPath}" is not documented in "${stylesDocPath}".`,
        })
      }
    }
  }

  // 2. Forward CSS custom-property & data-* parity across public registry entries
  const allDocCssTokens = new Set<string>()
  const allDocDataAttrs = new Set<string>()
  for (const doc of parsedDocs.values()) {
    for (const token of doc.inlineCssTokens) {
      allDocCssTokens.add(token)
    }
    for (const attr of doc.inlineDataAttrs) {
      allDocDataAttrs.add(attr)
    }
  }

  const publicCssTokensChecked = new Set<string>()
  const publicDataAttrsChecked = new Set<string>()
  const observedCssVarsByItem = new Map<string, Set<string>>()
  const observedDataAttrsByItem = new Map<string, Set<string>>()

  const recordObserved = (
    map: Map<string, Set<string>>,
    itemName: string,
    value: string,
  ) => {
    let set = map.get(itemName)
    if (!set) {
      set = new Set<string>()
      map.set(itemName, set)
    }
    set.add(value)
  }

  const checkCatalogEntry = (entry: RegistryCatalogEntry) => {
    if (entry.kind === "demo") {
      return
    }
    const internalVars = INTERNAL_CSS_VARS_BY_ITEM.get(entry.name)
    const internalAttrs = INTERNAL_DATA_ATTRS_BY_ITEM.get(entry.name)
    const itemCssVars = new Set<string>()
    const itemDataAttrs = new Set<string>()

    for (const token of extractCssVarsFromManifestCss(entry.item.css)) {
      itemCssVars.add(token)
      recordObserved(observedCssVarsByItem, entry.name, token)
    }
    for (const file of entry.files) {
      if (!/\.(ts|tsx)$/.test(file.sourcePath)) {
        continue
      }
      const sf = program.getSourceFile(
        toPosixPath(path.normalize(path.join(rootDir, file.sourcePath))),
      )
      if (!sf) {
        continue
      }
      for (const token of extractCssVarsFromSourceFile(sf)) {
        itemCssVars.add(token)
        recordObserved(observedCssVarsByItem, entry.name, token)
      }
      if (entry.kind === "public-ui" || entry.kind === "hook") {
        for (const attr of extractDataAttrsFromSourceFile(sf, checker)) {
          itemDataAttrs.add(attr)
          recordObserved(observedDataAttrsByItem, entry.name, attr)
        }
      }
    }

    const owningDocPath =
      entry.kind === "public-ui"
        ? `docs/components/${entry.name}.mdx`
        : entry.kind === "style"
          ? stylesDocPath
          : hooksDocPath

    for (const token of [...itemCssVars].sort((a, b) =>
      a.localeCompare(b, "en"),
    )) {
      if (
        token.startsWith("--_") ||
        UPSTREAM_THEME_CSS_VARS.has(token) ||
        internalVars?.has(token)
      ) {
        continue
      }
      publicCssTokensChecked.add(token)
      if (!allDocCssTokens.has(token)) {
        diagnostics.push({
          kind: "undocumented-css-token",
          docPath: owningDocPath,
          symbol: token,
          message: `Public CSS custom property "${token}" used by registry item "${entry.name}" has no documented Reference entry (expected in "${owningDocPath}" or shared tokens table).`,
        })
      }
    }

    const owningDoc = parsedDocs.get(owningDocPath)
    for (const attr of [...itemDataAttrs].sort((a, b) =>
      a.localeCompare(b, "en"),
    )) {
      if (internalAttrs?.has(attr) || UPSTREAM_HOST_DATA_ATTRS.has(attr)) {
        continue
      }
      publicDataAttrsChecked.add(attr)
      if (SHARED_CROSS_COMPONENT_DATA_ATTRS.has(attr)) {
        if (!allDocDataAttrs.has(attr)) {
          diagnostics.push({
            kind: "undocumented-data-attribute",
            docPath: owningDocPath,
            symbol: attr,
            message: `Shared public attribute "${attr}" emitted by "${entry.name}" is not documented in any Reference page.`,
          })
        }
      } else if (
        entry.kind === "public-ui" &&
        owningDoc &&
        !owningDoc.inlineDataAttrs.has(attr)
      ) {
        diagnostics.push({
          kind: "undocumented-data-attribute",
          docPath: owningDocPath,
          symbol: attr,
          message: `Public state attribute "${attr}" emitted by "${entry.name}" is not documented in "${owningDocPath}".`,
        })
      } else if (entry.kind === "hook" && !allDocDataAttrs.has(attr)) {
        diagnostics.push({
          kind: "undocumented-data-attribute",
          docPath: hooksDocPath,
          symbol: attr,
          message: `Public state attribute "${attr}" emitted by hook "${entry.name}" is not documented in "${hooksDocPath}" or any Reference page.`,
        })
      }
    }
  }

  for (const entry of catalog.entries) {
    checkCatalogEntry(entry)
  }

  // 3. Verify zero dead entries in internal allowlists
  for (const [itemName, allowedVars] of INTERNAL_CSS_VARS_BY_ITEM) {
    const observed = observedCssVarsByItem.get(itemName)
    for (const token of allowedVars) {
      if (!observed?.has(token)) {
        diagnostics.push({
          kind: "stale-internal-allowlist",
          symbol: token,
          message: `Internal CSS custom property "${token}" allowlisted for "${itemName}" no longer exists in that item's source/manifest.`,
        })
      }
    }
  }
  for (const [itemName, allowedAttrs] of INTERNAL_DATA_ATTRS_BY_ITEM) {
    const observed = observedDataAttrsByItem.get(itemName)
    for (const attr of allowedAttrs) {
      if (!observed?.has(attr)) {
        diagnostics.push({
          kind: "stale-internal-allowlist",
          symbol: attr,
          message: `Internal data attribute "${attr}" allowlisted for "${itemName}" no longer exists in that item's source.`,
        })
      }
    }
  }

  // 4. Reverse check on contract tables
  const codeCorpus = buildCodeCorpusForReverseCheck(rootDir, program, items)
  for (const [docPath, doc] of parsedDocs) {
    for (const { token, line } of doc.tableCssTokens) {
      if (!UPSTREAM_THEME_CSS_VARS.has(token) && !codeCorpus.includes(token)) {
        diagnostics.push({
          kind: "stale-css-token",
          docPath,
          symbol: token,
          line,
          message: `Documented CSS custom property "${token}" in "${docPath}" was not found in registry/ or src/.`,
        })
      }
    }
    for (const { attr, line } of doc.tableDataAttrs) {
      if (!UPSTREAM_HOST_DATA_ATTRS.has(attr) && !codeCorpus.includes(attr)) {
        diagnostics.push({
          kind: "stale-data-attribute",
          docPath,
          symbol: attr,
          line,
          message: `Documented attribute "${attr}" in "${docPath}" was not found in registry/ or src/.`,
        })
      }
    }
  }

  return {
    styleManifestsChecked: styleManifestsChecked.sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
    publicCssTokensChecked: publicCssTokensChecked.size,
    publicDataAttributesChecked: publicDataAttrsChecked.size,
  }
}
